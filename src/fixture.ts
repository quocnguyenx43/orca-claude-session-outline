// A made-up Claude Code config folder for tests and `orca plugin check`, so neither reads
// the real ~/.claude. Point CLAUDE_CONFIG_DIR at the folder this returns.
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** The newer session: "Retry helper". */
export const SESSION = '11111111-1111-4111-8111-111111111111'
/** The older session: "Other work". */
export const OLDER = '22222222-2222-4222-8222-222222222222'
export const FIRST = 'aaaaaaaa-0000-4000-8000-000000000001'
export const SECOND = 'aaaaaaaa-0000-4000-8000-000000000002'
/** Claude's final answer to FIRST. */
export const ANSWER = 'bbbbbbbb-0000-4000-8000-000000000002'
export const PROJECT = '/tmp/demo'

const line = (entry: object) => JSON.stringify(entry)

export function writeFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'session-outline-fixture-'))
  const project = join(dir, 'projects', '-tmp-demo')
  mkdirSync(project, { recursive: true })
  const newer = [
    line({ type: 'user', uuid: FIRST, timestamp: '2026-11-01T01:00:00.000Z', cwd: PROJECT, message: { role: 'user', content: 'How do I add retries?\nPlease keep it short.' } }),
    line({ type: 'assistant', uuid: 'bbbbbbbb-0000-4000-8000-000000000001', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'hidden' }, { type: 'text', text: 'Let me look first.' }, { type: 'tool_use', name: 'Read' }] } }),
    line({ type: 'user', uuid: 't1', toolUseResult: {}, message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } }),
    line({ type: 'assistant', uuid: ANSWER, timestamp: '2026-11-01T01:01:00.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Wrap the call in a loop.' }] } }),
    line({ type: 'user', uuid: 'm1', isMeta: true, message: { role: 'user', content: 'meta line' } }),
    line({ type: 'user', uuid: 'c1', message: { role: 'user', content: '<command-name>/model</command-name>' } }),
    line({ type: 'user', uuid: SECOND, timestamp: '2026-11-01T02:00:00.000Z', message: { role: 'user', content: [{ type: 'text', text: 'Now add logging' }] } }),
    line({ type: 'assistant', uuid: 'b2', isSidechain: true, message: { content: [{ type: 'text', text: 'subagent chatter' }] } }),
    'not json',
    line({ type: 'ai-title', aiTitle: 'Retry helper' })
  ]
  const older = [
    line({ type: 'user', uuid: 'cccccccc-0000-4000-8000-000000000001', timestamp: '2026-10-01T01:00:00.000Z', cwd: PROJECT, message: { role: 'user', content: 'Plan the release' } }),
    line({ type: 'ai-title', aiTitle: 'Other work' })
  ]
  writeFileSync(join(project, `${SESSION}.jsonl`), `${newer.join('\n')}\n`)
  writeFileSync(join(project, `${OLDER}.jsonl`), `${older.join('\n')}\n`)
  const day = 86_400
  const now = Date.now() / 1000
  utimesSync(join(project, `${OLDER}.jsonl`), now - 2 * day, now - 2 * day)
  return dir
}

/** What Orca answers for a focused workspace "demo" at PROJECT whose tabs have these titles. */
export function workspaceResults(tabTitles: string[]) {
  return {
    'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: tabTitles.map((title, i) => ({ id: `t${i}`, title })) },
    'workspace.list': {
      workspaces: [{ id: 'w1', kind: 'worktree', name: 'demo', project: 'demo', path: PROJECT, branch: 'main', hostId: null }],
      truncated: false
    }
  }
}
