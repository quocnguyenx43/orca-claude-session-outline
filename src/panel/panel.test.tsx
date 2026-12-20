// Runs src/panel/panel.tsx with the worker stood in by plain functions: what each plugin.request answers.
import { assert, mockHost, mount, test } from 'orca/testing'
import type { Bookmark, Current, Turn } from '../protocol'
import * as panel from './panel'

const SESSION = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const session = { id: SESSION, title: 'Retry helper', project: '/tmp/demo', updatedAt: 2, turns: 2, state: 'done' as const }
const TURNS: Turn[] = [
  { you: { uuid: 'y1', at: 1, text: 'How do I add retries?' }, ai: { uuid: 'a1', at: 2, text: 'Wrap the call in a loop.' } },
  { you: { uuid: 'y2', at: 3, text: 'Now add logging' }, ai: null }
]
const FULL: Record<string, { role: 'you' | 'ai'; text: string }> = {
  y1: { role: 'you', text: 'How do I add retries?\nPlease keep it short.' },
  a1: { role: 'ai', text: 'Wrap the call in a loop.' },
  y2: { role: 'you', text: 'Now add logging' }
}

function stand(initial: Bookmark[] = [], current: Current = { session, open: [session] }) {
  let marks = initial
  return mockHost({
    requests: {
      'current.get': () => current,
      'turns.list': () => TURNS,
      'message.get': ({ uuid }) => (FULL[uuid] ? { uuid, at: 1, ...FULL[uuid] } : null),
      'bookmarks.list': () => marks,
      'bookmarks.toggle': ({ sessionId, uuid }) => {
        const id = `${sessionId}:${uuid}`
        marks = marks.some((b) => b.id === id)
          ? marks.filter((b) => b.id !== id)
          : [{ id, sessionId, uuid, role: FULL[uuid].role, label: FULL[uuid].text, preview: FULL[uuid].text, sessionTitle: 'Retry helper', project: '/tmp/demo', at: 1, addedAt: 1 }, ...marks]
        return marks
      },
      'bookmarks.remove': ({ id }) => (marks = marks.filter((b) => b.id !== id)),
      'message.jump': ({ uuid }) =>
        uuid === 'y1' ? { searched: true, text: 'How do I add retries' } : { searched: false, text: 'Now add logging', reason: 'Claude is waiting for your answer' }
    }
  })
}

type Found = { text: string }
type View = { findAll(q: { type: string }): Found[]; find(q: { label: string }): Found | null }

/** Each row as drawn: its two lines, and whether its star is on. */
function rows(view: View) {
  const texts = view.findAll({ type: 'Text' }).map((t) => t.text)
  const firsts = texts.filter((t) => /^\d+\. /.test(t))
  return firsts.map((first) => {
    const n = first.split('.')[0]
    const second = texts[texts.indexOf(first) + 1]
    return [first, second, view.find({ label: `Unstar message ${n}` }) !== null]
  })
}

test('lists each turn oldest first, your message over Claude\'s answer', async () => {
  const view = await mount(panel, { host: stand() })
  assert.ok(view.find({ text: 'Retry helper' }))
  assert.deepEqual(rows(view), [
    ['1. How do I add retries?', 'Claude: Wrap the call in a loop.', false],
    ['2. Now add logging', 'No answer yet', false]
  ])
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('stars a message from its row, lists it under Starred, and unstars it again', async () => {
  const view = await mount(panel, { host: stand() })
  await view.press({ label: 'Star message 1' })
  assert.deepEqual(rows(view).map((r) => r[2]), [true, false])
  await view.select({ type: 'Tabs' }, 'bookmarks')
  assert.deepEqual(rows(view), [['1. How do I add retries?', 'Claude: Wrap the call in a loop.', true]])
  await view.press({ label: 'Unstar message 1' })
  assert.ok(view.summary().some((line) => line.includes('No starred messages in this session')))
  await view.select({ type: 'Tabs' }, 'messages')
  assert.deepEqual(rows(view).map((r) => r[2]), [false, false])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('unstars a turn whose star is on Claude\'s answer', async () => {
  const mark: Bookmark = { id: `${SESSION}:a1`, sessionId: SESSION, uuid: 'a1', role: 'ai', label: 'w', preview: 'w', sessionTitle: 'Retry helper', project: '', at: 1, addedAt: 1 }
  const view = await mount(panel, { host: stand([mark]) })
  assert.deepEqual(rows(view).map((r) => r[2]), [true, false])
  await view.press({ label: 'Unstar message 1' })
  assert.deepEqual(rows(view).map((r) => r[2]), [false, false])
  await view.unmount()
})

test('says what the jump to the Claude tab did', async () => {
  const view = await mount(panel, { host: stand() })
  await view.press({ label: 'Show message 1 in the Claude tab' })
  assert.ok(view.find({ text: 'Searching the transcript for "How do I add retries". Press Enter to keep the match, n for the next one, Esc then q to go back to the prompt.' }))
  await view.press({ label: 'Show message 2 in the Claude tab' })
  assert.ok(view.find({ text: 'Opened the Claude tab but did not search: Claude is waiting for your answer.' }))
  await view.press({ label: 'Dismiss' })
  assert.equal(view.find({ type: 'Callout' }), null)
  await view.unmount()
})

test('filters the turns by your text or Claude\'s', async () => {
  const view = await mount(panel, { host: stand() })
  await view.type({ label: 'Filter messages' }, 'loop')
  assert.deepEqual(rows(view).map((r) => r[0]), ['1. How do I add retries?'])
  await view.type({ label: 'Filter messages' }, 'nothing like this', { replace: true })
  assert.ok(view.find({ text: 'No message matches "nothing like this".' }))
  await view.unmount()
})

test('lists bookmarks of other sessions apart, with a resume command', async () => {
  const other: Bookmark = { id: `${OTHER}:z`, sessionId: OTHER, uuid: 'z', role: 'you', label: 'Plan the release', preview: 'Plan the release', sessionTitle: 'Other work', project: '', at: 1, addedAt: 1 }
  const view = await mount(panel, { host: stand([other]) })
  await view.select({ type: 'Tabs' }, 'bookmarks')
  await view.toggle({ type: 'Collapsible' })
  assert.ok(view.find({ text: 'Other work' }))
  await view.press({ label: 'Plan the release' })
  assert.ok(view.find({ text: `claude --resume ${OTHER}` }))
  await view.press({ text: 'Remove' })
  assert.equal(view.find({ type: 'Collapsible' }), null)
  await view.unmount()
})

test('switches to another Claude tab, then follows the active tab again', async () => {
  const second = { id: OTHER, title: 'Other work', project: '/tmp/demo', updatedAt: 1, turns: 1, state: 'working' as const }
  const view = await mount(panel, { host: stand([], { session, open: [session, second] }) })
  await view.toggle({ type: 'Collapsible' })
  await view.press({ label: 'Other work' })
  assert.ok(view.find({ text: 'Working' }))
  await view.press({ text: 'Follow the active tab' })
  assert.equal(view.find({ text: 'Follow the active tab' }), null)
  assert.ok(view.find({ text: 'Finished' }))
  await view.unmount()
})

test('says so when the focused workspace has no Claude Code session', async () => {
  const view = await mount(panel, { host: stand([], { session: null, open: [] }) })
  assert.ok(view.summary().some((line) => line.includes('No Claude Code session here')))
  await view.unmount()
})

test('follows the worker when the current session changes', async () => {
  const view = await mount(panel, { host: stand() })
  await view.post('current.changed', { session: null, open: [] })
  assert.ok(view.summary().some((line) => line.includes('No Claude Code session here')))
  await view.unmount()
})
