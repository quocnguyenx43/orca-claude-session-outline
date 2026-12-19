// Watches the file of the one session the panel shows.
import { watch, type FSWatcher } from 'node:fs'
import { findSessionFile } from '../claude/sessions'

let watcher: FSWatcher | null = null
let watched = ''
let timer: ReturnType<typeof setTimeout> | null = null

/** Calls `onChange` when Claude writes to the session's file. Replaces the watch before it. */
export async function watchSession(sessionId: string, onChange: () => void): Promise<void> {
  if (watched === sessionId) return
  watcher?.close()
  watcher = null
  watched = sessionId
  const file = await findSessionFile(sessionId)
  if (!file) return
  watcher = watch(file, () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(onChange, 500)
  })
}

export function stopWatching(): void {
  watcher?.close()
  watcher = null
  watched = ''
  if (timer) clearTimeout(timer)
}
