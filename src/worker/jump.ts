// Takes you to a message in its Claude tab. Orca has no method to scroll a terminal, so this
// drives Claude Code's own transcript search: Ctrl+O opens the transcript, / opens its search,
// and the search moves to the match as the text is typed. Ctrl+O toggles, and a key that misses
// the transcript lands in Claude's prompt, so the screen is read before every key, and the jump
// stops when the expected line is not there. Enter is never sent, so nothing is ever submitted.
import type { OrcaWorkerApi } from 'orca/worker'
import { findCurrent } from './current'
import { getMessage } from './messages'

const CTRL_O = '\x0f'
const ESC = '\x1b'
/** What the bottom of Claude Code's screen shows in each mode (Claude Code 2.1.353). */
const TRANSCRIPT = 'Showing detailed transcript'
const SEARCH = '⌕'

/** Polls the screen until `wanted` appears in its last lines, for at most about 2 seconds. */
async function shows(orca: OrcaWorkerApi, terminalId: string, wanted: string): Promise<boolean> {
  for (let i = 0; i < 8; i++) {
    const { lines } = await orca.host.call('terminal.read', { terminalId, maxLines: 8 })
    if (lines.some((l) => l.includes(wanted))) return true
    await new Promise((done) => setTimeout(done, 250))
  }
  return false
}

async function bottom(orca: OrcaWorkerApi, terminalId: string): Promise<string> {
  const { lines } = await orca.host.call('terminal.read', { terminalId, maxLines: 8 })
  return lines.join('\n')
}

/**
 * The text to search for: the longest run of letters, digits and spaces in the first line, so
 * marks such as `[Image #2]` or `❯` cannot break the search. At most 40 characters.
 */
export function searchText(text: string): string {
  const first = text.split('\n').find((l) => l.trim()) ?? ''
  const runs = first.match(/[\p{L}\p{N}][\p{L}\p{N} ]*/gu) ?? []
  const longest = runs.reduce((a, b) => (b.trim().length > a.length ? b.trim() : a), '')
  return longest.slice(0, 40).trim()
}

export type Jump = { searched: boolean; text: string; reason?: string }

/** Opens the transcript of the focused tab, whatever it showed: the prompt, the transcript or its search. */
async function openTranscript(orca: OrcaWorkerApi, terminalId: string): Promise<boolean> {
  const screen = await bottom(orca, terminalId)
  if (screen.includes(SEARCH)) {
    await orca.host.call('terminal.sendText', { terminalId, text: ESC })
    return shows(orca, terminalId, TRANSCRIPT)
  }
  if (screen.includes(TRANSCRIPT)) return true
  await orca.host.call('terminal.sendText', { terminalId, text: CTRL_O })
  return shows(orca, terminalId, TRANSCRIPT)
}

export async function jumpTo(orca: OrcaWorkerApi, sessionId: string, uuid: string): Promise<Jump> {
  const { open } = await findCurrent(orca)
  const tab = open.find((s) => s.id === sessionId)
  if (!tab?.terminalId) throw new Error('This session is not open in a Claude tab of the focused workspace.')
  const message = await getMessage(sessionId, uuid)
  if (!message) throw new Error('message not found')
  const text = searchText(message.text)
  const terminalId = tab.terminalId
  await orca.host.call('terminal.focus', { terminalId })
  // While Claude asks a question, keys would answer it.
  if (tab.state === 'blocked' || tab.state === 'waiting') return { searched: false, text, reason: 'Claude is waiting for your answer' }
  if (!text) return { searched: false, text, reason: 'the message has no text to search for' }
  if (!(await openTranscript(orca, terminalId))) return { searched: false, text, reason: 'the transcript view did not open' }
  await orca.host.call('terminal.sendText', { terminalId, text: '/' })
  if (!(await shows(orca, terminalId, SEARCH))) return { searched: false, text, reason: 'the transcript search did not open' }
  await orca.host.call('terminal.sendText', { terminalId, text })
  return { searched: true, text }
}
