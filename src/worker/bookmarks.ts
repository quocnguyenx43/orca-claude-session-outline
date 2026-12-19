// Bookmarks, kept in orca.storage (the storage:own capability) because a worker restart drops memory.
import type { OrcaWorkerApi } from 'orca/worker'
import { readSession } from '../claude/sessions'
import type { Bookmark } from '../protocol'
import { short } from './messages'

const KEY = 'bookmarks'

export async function listBookmarks(orca: OrcaWorkerApi): Promise<Bookmark[]> {
  const stored = await orca.storage.get(KEY)
  return Array.isArray(stored) ? (stored as Bookmark[]) : []
}

async function save(orca: OrcaWorkerApi, bookmarks: Bookmark[]): Promise<Bookmark[]> {
  await orca.storage.set(KEY, bookmarks)
  // Every open panel hears it, so a second panel stays in step.
  orca.panels.post('bookmarks.changed', { bookmarks })
  return bookmarks
}

/** Adds the bookmark, or removes it when it exists. */
export async function toggleBookmark(orca: OrcaWorkerApi, sessionId: string, uuid: string): Promise<Bookmark[]> {
  const id = `${sessionId}:${uuid}`
  const list = await listBookmarks(orca)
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
}

export async function removeBookmark(orca: OrcaWorkerApi, id: string): Promise<Bookmark[]> {
  return save(orca, (await listBookmarks(orca)).filter((b) => b.id !== id))
}
