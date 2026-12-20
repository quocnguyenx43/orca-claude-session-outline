// Finds and reads Claude Code session files (~/.claude/projects/<project>/<session-id>.jsonl), read-only.
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { SessionInfo } from '../protocol'
import { parseSession, type ParsedSession } from './parse'

export const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Files above this size are not parsed. */
const MAX_BYTES = 50_000_000

export function projectsDir(): string {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')
}

/** Claude Code names a project's folder after its path, with every other character as `-`. */
export function projectDirFor(path: string): string {
  return join(projectsDir(), path.replace(/[^A-Za-z0-9]/g, '-'))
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

/** One session by id, wherever its project folder is; null when its file is gone. */
export async function sessionInfo(id: string): Promise<SessionInfo | null> {
  const file = await findSessionFile(id)
  const s = file ? await stat(file).catch(() => null) : null
  const parsed = file ? await parseFile(file) : null
  if (!s || !parsed) return null
  return { id, title: parsed.title, project: parsed.project, updatedAt: s.mtimeMs, turns: parsed.turns.length }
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
    if (parsed && parsed.turns.length > 0) {
      out.push({ id: f.id, title: parsed.title, project: parsed.project, updatedAt: f.mtime, turns: parsed.turns.length })
    }
  }
  return out
}

/** Tab titles carry Claude's session title after a status mark such as `✳` or a spinner. */
export function sameTitle(tabTitle: string, sessionTitle: string): boolean {
  const clean = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase()
  return clean(tabTitle) !== '' && clean(tabTitle) === clean(sessionTitle)
}
