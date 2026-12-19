// Finds the Claude Code session that belongs to the focused workspace.
import type { OrcaWorkerApi } from 'orca/worker'
import { sameTitle, sessionsIn } from '../claude/sessions'
import type { Current } from '../protocol'

/**
 * Orca tells plugins the focused workspace and its tab titles, but not which tab has focus.
 * Claude Code titles its tab with the session title, so the sessions open in tabs are the ones
 * whose title matches a tab; the one written to last is shown first.
 */
export async function findCurrent(orca: OrcaWorkerApi): Promise<Current> {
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
