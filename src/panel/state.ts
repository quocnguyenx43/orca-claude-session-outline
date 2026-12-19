// The panel's state, and every action that changes it. The views only read atoms and call these.
import { atom, plugin, read, set, type PanelContext } from 'orca'
import type { Bookmark, Current, Message, Turn } from '../protocol'

/** Which tab is open; kept across panel runs. */
export const view = atom<'messages' | 'bookmarks'>('view', 'messages', { persist: 'plugin' })
/** null while loading. */
export const current = atom<Current | null>(null)
/** A session picked in the header; null follows the current one. */
export const chosen = atom<string | null>(null)
/** null while loading. */
export const turns = atom<Turn[] | null>(null)
export const bookmarks = atom<Bookmark[]>([])
/** The selected tree key: a message uuid, or `other:<bookmark id>` for another session's bookmark. */
export const selected = atom<string | null>(null)
/** The selected message in full; null while loading. */
export const detail = atom<Message | null>(null)
/** Turns the person closed; every turn starts open. */
export const collapsed = atom<string[]>([])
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

export async function loadCurrent(): Promise<void> {
  set(current, await run(plugin.request('current.get'), { session: null, open: [] }))
  await loadTurns()
}

export async function choose(id: string): Promise<void> {
  set(chosen, id === read(current)?.session?.id ? null : id)
  set(selected, null)
  set(turns, null)
  await loadTurns()
}

export async function select(key: string): Promise<void> {
  set(selected, key)
  set(detail, null)
  const id = sessionId()
  if (!id || key.startsWith('other:')) return
  set(detail, await run(plugin.request('message.get', { sessionId: id, uuid: key }), null))
}

export async function toggle(uuid: string): Promise<void> {
  const id = sessionId()
  if (id) set(bookmarks, await run(plugin.request('bookmarks.toggle', { sessionId: id, uuid }), read(bookmarks)))
}

export async function remove(bookmarkId: string): Promise<void> {
  set(bookmarks, await run(plugin.request('bookmarks.remove', { id: bookmarkId }), read(bookmarks)))
  set(selected, null)
}

function onCurrentChanged(next: Current): void {
  const before = sessionId()
  set(current, next)
  if (read(chosen) && !next.open.some((s) => s.id === read(chosen))) set(chosen, null)
  if (sessionId() !== before) {
    set(selected, null)
    set(turns, null)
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
