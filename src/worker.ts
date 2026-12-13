// The plugin's own worker. Orca starts it on the panel's first plugin.request. A save restarts
// it and drops its memory, so bookmarks live in orca.storage (the storage:own capability).
// Session files are only read, never written.
import { watch, type FSWatcher } from 'node:fs'
import type { OrcaWorkerApi } from 'orca/worker'
import type { Bookmark, Current, Message } from './protocol'
import { findSessionFile, readSession, sameTitle, SESSION_ID, sessionsIn } from './sessions'

const KEY = 'bookmarks'
const short = (text: string) => text.split('\n').find((l) => l.trim())?.trim().slice(0, 100) ?? ''

async function load(orca: OrcaWorkerApi): Promise<Bookmark[]> {
  const stored = await orca.storage.get(KEY)
  return Array.isArray(stored) ? (stored as Bookmark[]) : []
}

async function save(orca: OrcaWorkerApi, bookmarks: Bookmark[]): Promise<Bookmark[]> {
  await orca.storage.set(KEY, bookmarks)
  // Every open panel hears it, so a second panel stays in step.
  orca.panels.post('bookmarks.changed', { bookmarks })
  return bookmarks
}

function checked(sessionId: string): string {
  if (!SESSION_ID.test(sessionId)) throw new Error('not a session id')
  return sessionId
}

/**
 * Orca tells plugins the focused workspace and its tab titles, but not which tab has focus.
 * Claude Code titles its tab with the session title, so the sessions open in tabs are the ones
 * whose title matches a tab; the one written to last is shown first.
 */
async function current(orca: OrcaWorkerApi): Promise<Current> {
  const context = await orca.host.call('workspace.readContext')
  if (!context) return { session: null, open: [] }
  const { workspaces } = await orca.host.call('workspace.list')
  const workspace =
    workspaces.find((w) => w.name === context.displayName && (w.branch ?? '') === context.branch) ??
    workspaces.find((w) => w.name === context.displayName)
  if (!workspace) return { session: null, open: [] }
  const sessions = await sessionsIn(workspace.path)
  const titles = context.terminals.map((t) => t.title ?? '')
  const open = sessions.filter((s) => titles.some((t) => sameTitle(t, s.title)))
  const list = open.length > 0 ? open : sessions.slice(0, 5)
  return { session: list[0] ?? null, open: list }
}

let watcher: FSWatcher | null = null
let watched = ''
let timer: ReturnType<typeof setTimeout> | null = null

/** Orca awaits it before the worker stops; closes the file watch so nothing keeps running. */
export function deactivate(): void {
  watcher?.close()
  watcher = null
  watched = ''
  if (timer) clearTimeout(timer)
}

export default function activate(orca: OrcaWorkerApi): void {
  let lastPosted = ''

  // Re-read the session the panel shows when Claude writes to it.
  async function watchSession(sessionId: string): Promise<void> {
    if (watched === sessionId) return
    watcher?.close()
    watcher = null
    watched = sessionId
    const file = await findSessionFile(sessionId)
    if (!file) return
    watcher = watch(file, () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => orca.panels.post('session.changed', { sessionId }), 500)
    })
  }

  orca.events.on('workspace.changed', async () => {
    const next = await current(orca)
    const key = JSON.stringify(next)
    if (key === lastPosted) return
    lastPosted = key
    orca.panels.post('current.changed', next)
  })

  orca.panels.handle('current.get', async () => {
    const next = await current(orca)
    lastPosted = JSON.stringify(next)
    return next
  })

  orca.panels.handle('turns.list', async ({ sessionId }) => {
    const session = await readSession(checked(sessionId))
    await watchSession(sessionId)
    return (session?.turns ?? []).map(({ you, ai }) => ({
      you: { uuid: you.uuid, at: you.at, text: short(you.text) },
      ai: ai ? { uuid: ai.uuid, at: ai.at, text: short(ai.text) } : null
    }))
  })

  orca.panels.handle('message.get', async ({ sessionId, uuid }) => {
    for (const { you, ai } of (await readSession(checked(sessionId)))?.turns ?? []) {
      if (you.uuid === uuid) return { uuid, role: 'you', at: you.at, text: you.text } satisfies Message
      if (ai?.uuid === uuid) return { uuid, role: 'ai', at: ai.at, text: ai.text } satisfies Message
    }
    return null
  })

  orca.panels.handle('bookmarks.list', () => load(orca))

  orca.panels.handle('bookmarks.toggle', async ({ sessionId, uuid }) => {
    const id = `${checked(sessionId)}:${uuid}`
    const list = await load(orca)
    if (list.some((b) => b.id === id)) return save(orca, list.filter((b) => b.id !== id))
    const session = await readSession(sessionId)
    const turn = session?.turns.find((t) => t.you.uuid === uuid || t.ai?.uuid === uuid)
    if (!session || !turn) throw new Error('message not found')
    const role = turn.you.uuid === uuid ? 'you' : 'ai'
    const message = role === 'you' ? turn.you : (turn.ai as NonNullable<typeof turn.ai>)
    const bookmark: Bookmark = {
      id,
      sessionId,
      uuid,
      role,
      label: short(message.text).slice(0, 60),
      preview: message.text.slice(0, 300),
      sessionTitle: session.title,
      project: session.project,
      at: message.at,
      addedAt: Date.now()
    }
    return save(orca, [bookmark, ...list])
  })

  orca.panels.handle('bookmarks.remove', async ({ id }) => save(orca, (await load(orca)).filter((b) => b.id !== id)))
}
