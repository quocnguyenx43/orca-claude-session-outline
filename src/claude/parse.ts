// Turns the text of one Claude Code session file into turns and a title. No file access.
// The format is private to Claude Code: every field read here is optional and checked.

type Entry = {
  type?: string
  uuid?: string
  timestamp?: string
  isMeta?: boolean
  isSidechain?: boolean
  toolUseResult?: unknown
  aiTitle?: string
  cwd?: string
  message?: { content?: unknown }
}

export type ParsedMessage = { uuid: string; at: number; text: string }
/** One turn: what the person typed, and the last text Claude wrote before the next prompt. */
export type ParsedTurn = { you: ParsedMessage; ai: ParsedMessage | null }
export type ParsedSession = { title: string; project: string; turns: ParsedTurn[] }

// Pseudo-prompts Claude Code writes as user lines: slash commands, hooks, reminders.
const NOISE = /^<(?:local-command|command-|system-reminder|task-notification|user-prompt-submit-hook)/

function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((block) => {
      const b = block as { type?: string; text?: unknown } | null
      return b && b.type === 'text' && typeof b.text === 'string' ? b.text : ''
    })
    .join('\n')
}

/** A line the person typed: not a tool result, a meta line, a subagent line or injected markup. */
function humanText(e: Entry): string | null {
  if (e.type !== 'user' || e.isMeta || e.isSidechain || e.toolUseResult !== undefined || !e.uuid) return null
  const text = textOf(e.message?.content).trim()
  return text && !NOISE.test(text) ? text : null
}

export function parseSession(raw: string): ParsedSession {
  let aiTitle = ''
  let project = ''
  const turns: ParsedTurn[] = []
  for (const line of raw.split('\n')) {
    if (!line) continue
    let e: Entry
    try {
      e = JSON.parse(line) as Entry
    } catch {
      continue
    }
    if (e.type === 'ai-title' && e.aiTitle) aiTitle = e.aiTitle
    if (!project && typeof e.cwd === 'string') project = e.cwd
    const at = Date.parse(e.timestamp ?? '') || 0
    const typed = humanText(e)
    if (typed !== null) {
      turns.push({ you: { uuid: e.uuid as string, at, text: typed.slice(0, 8000) }, ai: null })
    } else if (e.type === 'assistant' && !e.isSidechain && e.uuid && turns.length > 0) {
      const text = textOf(e.message?.content).trim()
      // The last text Claude wrote in the turn is its final answer.
      if (text) turns[turns.length - 1].ai = { uuid: e.uuid, at, text: text.slice(0, 8000) }
    }
  }
  const first = turns[0]?.you.text.split('\n')[0].slice(0, 80)
  return { title: aiTitle || first || '(no prompts)', project, turns }
}
