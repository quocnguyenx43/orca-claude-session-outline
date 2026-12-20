// The panel's state, and every action that changes it. The views only read atoms and call these.
import { atom, plugin, read, set, type PanelContext } from 'orca'
import type { Bookmark, Current, Turn } from '../protocol'

/** Which tab is open; kept across panel runs. */
export const view = atom<'messages' | 'bookmarks'>('view', 'messages', { persist: 'plugin' })
/** null while loading. */
export const current = atom<Current | null>(null)
/** A session picked by hand; null follows the tab you last typed in. */
export const chosen = atom<string | null>(null)
/** null while loading. */
export const turns = atom<Turn[] | null>(null)
export const bookmarks = atom<Bookmark[]>([])
/** Text typed in the filter box of the Messages tab. */
export const filter = atom('')
/** What the last jump did, shown under the header; empty hides it. */
export const notice = atom('')
/** The bookmark of another session whose preview is open. */
export const openOther = atom<string | null>(null)
export const error = atom('')

export function sessionId(): string | null {
  return read(chosen) ?? read(current)?.session?.id ?? null
}

async function run<T>(job: Promise<T>, fallback: T): Promise<T> {
  try {
    return await job
  } catch (e) {
    set(error, e instanceof Error ? e.message : String(e))
    return fallback
  }
}

async function loadTurns(): Promise<void> {
  const id = sessionId()
  set(turns, id ? await run(plugin.request('turns.list', { sessionId: id }), []) : [])
}

/** Back to the list of the session shown now. */
function reset(): void {
  set(filter, '')
  set(notice, '')
  set(turns, null)
}

export async function loadCurrent(): Promise<void> {
  set(current, await run(plugin.request('current.get'), { session: null, open: [] }))
  await loadTurns()
}

export async function choose(id: string): Promise<void> {
  set(chosen, id === read(current)?.session?.id ? null : id)
  reset()
  await loadTurns()
}

/** Shows the message in its Claude tab: focuses the tab and searches the transcript for it. */
export async function jump(uuid: string): Promise<void> {
  const id = sessionId()
  if (!id) return
  set(notice, '')
  const done = await run(plugin.request('message.jump', { sessionId: id, uuid }), null)
  if (!done) return
  set(
    notice,
    done.searched
      ? `Searching the transcript for "${done.text}". Press Enter to keep the match, n for the next one, Esc then q to go back to the prompt.`
      : `Opened the Claude tab but did not search: ${done.reason ?? 'unknown reason'}.`
  )
}

export async function toggle(uuid: string): Promise<void> {
  const id = sessionId()
  if (id) set(bookmarks, await run(plugin.request('bookmarks.toggle', { sessionId: id, uuid }), read(bookmarks)))
}

/** Stars the turn by your message; unstars it whichever of its messages carries the star. */
export async function toggleTurn(turn: Turn): Promise<void> {
  const id = sessionId()
  const starred = read(bookmarks).filter((b) => b.sessionId === id && (b.uuid === turn.you.uuid || b.uuid === turn.ai?.uuid))
  if (starred.length === 0) return toggle(turn.you.uuid)
  for (const b of starred) await remove(b.id)
}

export async function remove(bookmarkId: string): Promise<void> {
  set(bookmarks, await run(plugin.request('bookmarks.remove', { id: bookmarkId }), read(bookmarks)))
  set(openOther, null)
}

function onCurrentChanged(next: Current): void {
  const before = sessionId()
  const followed = read(current)?.session?.id
  set(current, next)
  // You moved to another tab: follow it, even after picking a session by hand.
  if (next.session?.id !== followed) set(chosen, null)
  if (read(chosen) && !next.open.some((s) => s.id === read(chosen))) set(chosen, null)
  if (sessionId() !== before) {
    reset()
    void loadTurns()
  }
}

/** Runs once before the first render; what it pushes to `subscriptions` ends with the panel. */
export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    plugin.on('bookmarks.changed', (payload) => set(bookmarks, payload.bookmarks)),
    plugin.on('current.changed', onCurrentChanged),
    plugin.on('session.changed', (payload) => {
      if (payload.sessionId === sessionId()) void loadTurns()
    })
  )
  void run(plugin.request('bookmarks.list'), []).then((list) => set(bookmarks, list))
  void loadCurrent()
}
