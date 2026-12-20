// Runs src/worker/worker.ts's activate(orca) over a mock host and the made-up sessions in src/fixture.ts.
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { ANSWER, FIRST, OLDER, SESSION, workspaceResults, writeFixture } from '../fixture'
import * as main from './worker'

process.env.CLAUDE_CONFIG_DIR = writeFixture()

test('picks the session whose title matches an open tab, even when another changed later', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: workspaceResults(['zsh', '✳ Other work']) }) })
  const current = await worker.request('current.get')
  assert.equal(current.session?.id, OLDER)
  assert.deepEqual(
    current.open.map((s) => s.id),
    [OLDER]
  )
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('falls back to the newest sessions of the workspace when no tab title matches', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: workspaceResults(['zsh']) }) })
  const current = await worker.request('current.get')
  assert.equal(current.session?.id, SESSION)
  assert.deepEqual(
    current.open.map((s) => s.id),
    [SESSION, OLDER]
  )
  await worker.deactivate()
})

/** Orca's agent list: Claude in tab t0 runs OLDER and is working, tab t1 runs SESSION and is done. */
const agents = {
  agents: [
    { terminalId: 't1', title: 'Retry helper', agent: 'claude', state: 'done' as const, stateStartedAt: 5, sessionId: SESSION },
    { terminalId: 't0', title: 'Other work', agent: 'claude', state: 'working' as const, stateStartedAt: 3, sessionId: OLDER },
    { terminalId: 't2', title: 'zsh', agent: null, state: 'done' as const, stateStartedAt: 1, sessionId: null }
  ]
}

test('shows the Claude tab that is working, by the session Orca reports for it', async () => {
  const results = { ...workspaceResults(['renamed by hand', 'also renamed']), 'agents.list': agents }
  const worker = await mountWorker(main, { host: mockHost({ results }) })
  const current = await worker.request('current.get')
  assert.deepEqual(
    current.open.map((s) => [s.id, s.terminalId, s.state, s.turns]),
    [
      [OLDER, 't0', 'working', 1],
      [SESSION, 't1', 'done', 2]
    ]
  )
  await worker.deactivate()
})

test('follows the tab you send a message in', async () => {
  const results = { ...workspaceResults([]), 'agents.list': agents }
  const worker = await mountWorker(main, { host: mockHost({ results }) })
  await worker.request('current.get')
  await worker.emit('agent.status.changed', { workspaceId: 'w1', paneKey: 'p1', terminalId: 't1', state: 'working', receivedAt: Date.now() })
  const posted = worker.posts.filter((p) => p.event === 'current.changed').at(-1)
  assert.equal((posted?.payload as { session: { id: string } }).session.id, SESSION)
  await worker.deactivate()
})

/**
 * A stand-in for Claude Code's screen: the prompt, the transcript, or its search. Keys move it
 * like Claude Code 2.1.353 does; a key that reaches the prompt is recorded as typed there.
 */
function claudeScreen(start: 'prompt' | 'transcript' | 'search' = 'prompt') {
  let mode = start
  const prompt: string[] = []
  return {
    prompt,
    results: {
      'terminal.focus': { focused: true },
      'terminal.read': () => ({
        lines: [mode === 'prompt' ? '❯ ' : mode === 'transcript' ? '  Showing detailed transcript · ctrl+o to toggle' : '  ⌕ Search transcript…'],
        truncated: false
      }),
      'terminal.sendText': ({ text }: { text: string }) => {
        if (text === '\x0f') mode = mode === 'prompt' ? 'transcript' : 'prompt'
        else if (text === '\x1b' && mode === 'search') mode = 'transcript'
        else if (text === '/' && mode === 'transcript') mode = 'search'
        else if (mode === 'prompt') prompt.push(text)
        return { accepted: true }
      }
    }
  }
}

const sent = (host: ReturnType<typeof mockHost>) => host.callsOf('terminal.sendText').map((c) => (c as { text: string }).text)

test('searches the transcript from the prompt: Ctrl+O, / and the text, never Enter', async () => {
  const screen = claudeScreen('prompt')
  const host = mockHost({ results: { ...workspaceResults([]), 'agents.list': agents, ...screen.results } })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('message.jump', { sessionId: SESSION, uuid: FIRST }), { searched: true, text: 'How do I add retries' })
  assert.deepEqual(host.callsOf('terminal.focus'), [{ terminalId: 't1' }])
  assert.deepEqual(sent(host), ['\x0f', '/', 'How do I add retries'])
  assert.ok(host.callsOf('terminal.sendText').every((c) => !(c as { enter?: boolean }).enter))
  assert.deepEqual(screen.prompt, [])
  await worker.deactivate()
})

test('does not press Ctrl+O when the tab already shows the transcript, so nothing reaches the prompt', async () => {
  for (const start of ['transcript', 'search'] as const) {
    const screen = claudeScreen(start)
    const host = mockHost({ results: { ...workspaceResults([]), 'agents.list': agents, ...screen.results } })
    const worker = await mountWorker(main, { host })
    const done = await worker.request('message.jump', { sessionId: SESSION, uuid: FIRST })
    assert.equal(done.searched, true)
    assert.deepEqual(sent(host), start === 'search' ? ['\x1b', '/', 'How do I add retries'] : ['/', 'How do I add retries'])
    assert.deepEqual(screen.prompt, [])
    await worker.deactivate()
  }
})

test('stops before typing when the transcript does not open', async () => {
  const host = mockHost({
    results: {
      ...workspaceResults([]),
      'agents.list': agents,
      'terminal.focus': { focused: true },
      'terminal.read': { lines: ['something else'], truncated: false },
      'terminal.sendText': { accepted: true }
    }
  })
  const worker = await mountWorker(main, { host })
  const done = await worker.request('message.jump', { sessionId: SESSION, uuid: FIRST })
  assert.deepEqual(done, { searched: false, text: 'How do I add retries', reason: 'the transcript view did not open' })
  assert.deepEqual(sent(host), ['\x0f'])
  await worker.deactivate()
})

test('only shows the tab while Claude waits for an answer', async () => {
  const waiting = { agents: agents.agents.map((a) => (a.terminalId === 't1' ? { ...a, state: 'waiting' as const } : a)) }
  const screen = claudeScreen('prompt')
  const host = mockHost({ results: { ...workspaceResults([]), 'agents.list': waiting, ...screen.results } })
  const worker = await mountWorker(main, { host })
  const done = await worker.request('message.jump', { sessionId: SESSION, uuid: FIRST })
  assert.equal(done.searched, false)
  assert.deepEqual(sent(host), [])
  await worker.deactivate()
})

test('answers no session when no workspace is focused', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: { 'workspace.readContext': null } }) })
  assert.deepEqual(await worker.request('current.get'), { session: null, open: [] })
  await worker.deactivate()
})

test('tells open panels when the focused workspace changes', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: workspaceResults(['✳ Retry helper']) }) })
  await worker.emit('workspace.changed', { context: { branch: 'main', displayName: 'demo', terminals: [] } })
  const posted = worker.posts.find((p) => p.event === 'current.changed')
  assert.equal((posted?.payload as { session: { id: string } }).session.id, SESSION)
  await worker.deactivate()
})

test('lists turns as short lines and gives each message in full', async () => {
  const worker = await mountWorker(main, { host: mockHost() })
  const turns = await worker.request('turns.list', { sessionId: SESSION })
  assert.equal(turns.length, 2)
  assert.deepEqual(turns[0].you.text, 'How do I add retries?')
  assert.deepEqual(turns[0].ai?.uuid, ANSWER)
  const you = await worker.request('message.get', { sessionId: SESSION, uuid: FIRST })
  assert.equal(you?.role, 'you')
  assert.equal(you?.text, 'How do I add retries?\nPlease keep it short.')
  const ai = await worker.request('message.get', { sessionId: SESSION, uuid: ANSWER })
  assert.equal(ai?.role, 'ai')
  assert.equal(await worker.request('message.get', { sessionId: SESSION, uuid: 'missing' }), null)
  await worker.deactivate()
})

test('bookmarks your message or Claude\'s answer, tells open panels, and removes it again', async () => {
  const host = mockHost()
  const worker = await mountWorker(main, { host })
  const added = await worker.request('bookmarks.toggle', { sessionId: SESSION, uuid: ANSWER })
  assert.equal(added.length, 1)
  assert.equal(added[0].role, 'ai')
  assert.equal(added[0].label, 'Wrap the call in a loop.')
  assert.equal(added[0].sessionTitle, 'Retry helper')
  assert.deepEqual(worker.posts.at(-1), { event: 'bookmarks.changed', payload: { bookmarks: added } })
  assert.deepEqual(await worker.request('bookmarks.toggle', { sessionId: SESSION, uuid: ANSWER }), [])
  await worker.request('bookmarks.toggle', { sessionId: SESSION, uuid: FIRST })
  assert.deepEqual(await worker.request('bookmarks.remove', { id: `${SESSION}:${FIRST}` }), [])
  assert.deepEqual(host.data().storage, { bookmarks: [] })
  await worker.deactivate()
})

test('refuses a bad session id and an unknown message', async () => {
  const worker = await mountWorker(main, { host: mockHost() })
  await assert.rejects(worker.request('turns.list', { sessionId: '../x' }))
  await assert.rejects(worker.request('bookmarks.toggle', { sessionId: SESSION, uuid: 'missing' }))
  await worker.deactivate()
})
