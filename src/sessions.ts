// Reads Claude Code session files (~/.claude/projects/<project>/<session-id>.jsonl), read-only.
// The format is private to Claude Code: every field read here is optional and checked.
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { SessionInfo } from './protocol'

export const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Files above this size are not parsed. */
const MAX_BYTES = 50_000_000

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

export function projectsDir(): string {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')
}

/** Claude Code names a project's folder after its path, with every other character as `-`. */
export function projectDirFor(path: string): string {
  return join(projectsDir(), path.replace(/[^A-Za-z0-9]/g, '-'))
}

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

const cache = new Map<string, { mtime: number; parsed: ParsedSession }>()

async function parseFile(file: string): Promise<ParsedSession | null> {
  const s = await stat(file).catch(() => null)
  if (!s?.isFile()) return null
  const hit = cache.get(file)
  if (hit && hit.mtime === s.mtimeMs) return hit.parsed
  const parsed =
    s.size > MAX_BYTES
      ? { title: '(session too large to read)', project: '', turns: [] }
      : parseSession(await readFile(file, 'utf8'))
  cache.set(file, { mtime: s.mtimeMs, parsed })
  return parsed
}

export async function findSessionFile(id: string): Promise<string | null> {
  if (!SESSION_ID.test(id)) return null
  const root = projectsDir()
  for (const dir of await readdir(root).catch(() => [])) {
    const file = join(root, dir, `${id}.jsonl`)
    if (await stat(file).then((s) => s.isFile(), () => false)) return file
  }
  return null
}

export async function readSession(id: string): Promise<ParsedSession | null> {
  const file = await findSessionFile(id)
  return file ? parseFile(file) : null
}

/** Sessions started in `path`, newest change first, at most `limit`. */
export async function sessionsIn(path: string, limit = 20): Promise<SessionInfo[]> {
  const dir = projectDirFor(path)
  const files: { file: string; id: string; mtime: number }[] = []
  for (const name of await readdir(dir).catch(() => [])) {
    const id = name.slice(0, -'.jsonl'.length)
    if (!name.endsWith('.jsonl') || !SESSION_ID.test(id)) continue
    const s = await stat(join(dir, name)).catch(() => null)
    if (s?.isFile()) files.push({ file: join(dir, name), id, mtime: s.mtimeMs })
  }
  files.sort((a, b) => b.mtime - a.mtime)
  const out: SessionInfo[] = []
  for (const f of files.slice(0, limit)) {
    const parsed = await parseFile(f.file)
    if (parsed && parsed.turns.length > 0) out.push({ id: f.id, title: parsed.title, project: parsed.project, updatedAt: f.mtime })
  }
  return out
}

/** Tab titles carry Claude's session title after a status mark such as `✳` or a spinner. */
export function sameTitle(tabTitle: string, sessionTitle: string): boolean {
  const clean = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase()
  return clean(tabTitle) !== '' && clean(tabTitle) === clean(sessionTitle)
}
