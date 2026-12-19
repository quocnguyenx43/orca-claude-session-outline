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
