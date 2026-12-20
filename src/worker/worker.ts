// The plugin's own worker. Orca starts it on the panel's first plugin.request. A save restarts
// it and drops its memory. This file only connects Orca's events and the panel's requests to the
// modules beside it. Session files are only read, never written.
import type { OrcaWorkerApi } from 'orca/worker'
import { SESSION_ID } from '../claude/sessions'
import { listBookmarks, removeBookmark, toggleBookmark } from './bookmarks'
import { findCurrent, lastPrompt } from './current'
import { jumpTo } from './jump'
import { getMessage, listTurns } from './messages'
import { stopWatching, watchSession } from './watcher'

function checked(sessionId: string): string {
  if (!SESSION_ID.test(sessionId)) throw new Error('not a session id')
  return sessionId
}

/** Orca awaits it before the worker stops; closes the file watch so nothing keeps running. */
export function deactivate(): void {
  stopWatching()
  lastPrompt.clear()
}

export default function activate(orca: OrcaWorkerApi): void {
  let lastPosted = ''

  async function refresh(): Promise<void> {
    const next = await findCurrent(orca)
    const key = JSON.stringify(next)
    if (key === lastPosted) return
    lastPosted = key
    orca.panels.post('current.changed', next)
  }

  orca.events.on('workspace.changed', refresh)
  orca.events.on('agent.status.changed', (e) => {
    // You sent a message in this tab, so it is the one you are working in.
    if (e.state === 'working' && e.terminalId) lastPrompt.set(e.terminalId, e.receivedAt)
    return refresh()
  })

  orca.panels.handle('current.get', async () => {
    const next = await findCurrent(orca)
    lastPosted = JSON.stringify(next)
    return next
  })

  orca.panels.handle('turns.list', async ({ sessionId }) => {
    const turns = await listTurns(checked(sessionId))
    // The panel lists the session it shows, so that is the one to watch.
    await watchSession(sessionId, () => orca.panels.post('session.changed', { sessionId }))
    return turns
  })

  orca.panels.handle('message.get', async ({ sessionId, uuid }) => getMessage(checked(sessionId), uuid))

  orca.panels.handle('message.jump', async ({ sessionId, uuid }) => jumpTo(orca, checked(sessionId), uuid))

  orca.panels.handle('bookmarks.list', () => listBookmarks(orca))
  orca.panels.handle('bookmarks.toggle', async ({ sessionId, uuid }) => toggleBookmark(orca, checked(sessionId), uuid))
  orca.panels.handle('bookmarks.remove', ({ id }) => removeBookmark(orca, id))
}
