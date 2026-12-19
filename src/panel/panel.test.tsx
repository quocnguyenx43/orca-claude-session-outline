// Runs src/panel/panel.tsx with the worker stood in by plain functions: what each plugin.request answers.
import { assert, mockHost, mount, test } from 'orca/testing'
import type { Bookmark, Current, Turn } from '../protocol'
import * as panel from './panel'

const SESSION = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const session = { id: SESSION, title: 'Retry helper', project: '/tmp/demo', updatedAt: 2 }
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
      'bookmarks.remove': ({ id }) => (marks = marks.filter((b) => b.id !== id))
    }
  })
}

type Item = { key: string; icon?: string; children?: Item[] }
/** The Tree's items as the panel drew them: key and icon, children included. */
function treeIcons(view: { find(q: { type: string }): { props: Record<string, unknown> } | null }) {
  const items = (view.find({ type: 'Tree' })?.props.items ?? []) as Item[]
  return items.flatMap((i) => [[i.key, i.icon], ...(i.children ?? []).map((c) => [c.key, c.icon])])
}

test('shows the current session as a tree, bookmarks a message, and lists it in Bookmarks', async () => {
  const view = await mount(panel, { host: stand() })
  assert.ok(view.find({ text: 'Retry helper' }))
  assert.deepEqual(treeIcons(view), [
    ['y1', undefined],
    ['a1', 'bot'],
    ['y2', undefined]
  ])

  await view.selectItem({ type: 'Tree' }, 'a1')
  assert.ok(view.find({ text: 'Claude · ' + new Date(1).toLocaleString() }))
  assert.ok(view.find({ text: 'Wrap the call in a loop.' }))
  await view.press({ text: 'Bookmark' })
  assert.deepEqual(treeIcons(view), [
    ['y1', undefined],
    ['a1', 'star'],
    ['y2', undefined]
  ])

  await view.select({ type: 'Tabs' }, 'bookmarks')
  // The bookmarked answer, under the message it answers.
  assert.deepEqual(treeIcons(view), [
    ['y1', undefined],
    ['a1', 'star']
  ])
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('shows the full message with a search hint, and unbookmarks it', async () => {
  const mark: Bookmark = { id: `${SESSION}:y1`, sessionId: SESSION, uuid: 'y1', role: 'you', label: 'q', preview: 'q', sessionTitle: 'Retry helper', project: '', at: 1, addedAt: 1 }
  const view = await mount(panel, { host: stand([mark]) })
  await view.selectItem({ type: 'Tree' }, 'y1')
  assert.ok(view.find({ text: 'How do I add retries?\nPlease keep it short.' }))
  assert.ok(view.find({ text: 'How do I add retries?' }))
  await view.press({ text: 'Bookmarked' })
  assert.equal(treeIcons(view)[0][1], undefined)
  await view.unmount()
})

test('lists bookmarks of other sessions apart, with a resume command', async () => {
  const other: Bookmark = { id: `${OTHER}:z`, sessionId: OTHER, uuid: 'z', role: 'you', label: 'Plan the release', preview: 'Plan the release', sessionTitle: 'Other work', project: '', at: 1, addedAt: 1 }
  const view = await mount(panel, { host: stand([other]) })
  await view.select({ type: 'Tabs' }, 'bookmarks')
  await view.toggle({ type: 'Collapsible' })
  await view.press({ label: 'Plan the release' })
  assert.ok(view.find({ text: `claude --resume ${OTHER}` }))
  await view.press({ text: 'Remove' })
  assert.equal(view.find({ type: 'Collapsible' }), null)
  await view.unmount()
})

test('offers a session picker when several sessions are open in tabs', async () => {
  const second = { id: OTHER, title: 'Other work', project: '/tmp/demo', updatedAt: 1 }
  const view = await mount(panel, { host: stand([], { session, open: [session, second] }) })
  assert.equal(view.valueOf({ type: 'Select' }), SESSION)
  await view.select({ type: 'Select' }, OTHER)
  assert.equal(view.valueOf({ type: 'Select' }), OTHER)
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
