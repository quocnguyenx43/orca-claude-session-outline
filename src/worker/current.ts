// Finds the Claude Code session you are working in, in the focused workspace.
import type { OrcaWorkerApi } from 'orca/worker'
import { SESSION_ID, sameTitle, sessionInfo, sessionsIn } from '../claude/sessions'
import type { AgentState, Current, SessionInfo } from '../protocol'

/**
 * When you last sent a message in each terminal, from `agent.status.changed`. Orca does not tell
 * plugins which tab has focus, so the tab you typed in last stands in for the active tab.
 */
export const lastPrompt = new Map<string, number>()

type Agent = { terminalId: string | null; agent: string | null; state: AgentState; stateStartedAt: number; sessionId?: string | null }

/** Claude agents in the focused workspace with their session, or null when Orca cannot list them. */
async function claudeAgents(orca: OrcaWorkerApi): Promise<Agent[] | null> {
  try {
    const { agents } = await orca.host.call('agents.list')
    return agents.filter((a) => a.agent === 'claude' && typeof a.sessionId === 'string' && SESSION_ID.test(a.sessionId))
  } catch {
    // Older Orca, or the agent:read capability is not granted.
    return null
  }
}

/** Last message sent in the tab; a tab working now counts from when it started. */
function lastActive(s: SessionInfo, startedAt: number): number {
  return (s.terminalId && lastPrompt.get(s.terminalId)) || (s.state === 'working' ? startedAt : 0)
}

async function fromAgents(agents: Agent[]): Promise<SessionInfo[]> {
  const open: { info: SessionInfo; active: number }[] = []
  for (const a of agents) {
    const info = await sessionInfo(a.sessionId as string)
    if (!info || open.some((o) => o.info.id === info.id)) continue
    const tab = { ...info, terminalId: a.terminalId ?? undefined, state: a.state }
    open.push({ info: tab, active: lastActive(tab, a.stateStartedAt) })
  }
  open.sort((x, y) => y.active - x.active || y.info.updatedAt - x.info.updatedAt)
  return open.map((o) => o.info)
}

/** Without agent data: Claude Code titles its tab with the session title, so match the titles. */
async function fromTitles(orca: OrcaWorkerApi, titles: string[]): Promise<SessionInfo[]> {
  const context = await orca.host.call('workspace.readContext')
  if (!context) return []
  const { workspaces } = await orca.host.call('workspace.list')
  const workspace =
    workspaces.find((w) => w.name === context.displayName && (w.branch ?? '') === context.branch) ??
    workspaces.find((w) => w.name === context.displayName)
  if (!workspace) return []
  const sessions = await sessionsIn(workspace.path)
  const open = sessions.filter((s) => titles.some((t) => sameTitle(t, s.title)))
  return open.length > 0 ? open : sessions.slice(0, 5)
}

export async function findCurrent(orca: OrcaWorkerApi): Promise<Current> {
  const context = await orca.host.call('workspace.readContext')
  if (!context) return { session: null, open: [] }
  const agents = await claudeAgents(orca)
  const list =
    agents && agents.length > 0 ? await fromAgents(agents) : await fromTitles(orca, context.terminals.map((t) => t.title ?? ''))
  return { session: list[0] ?? null, open: list }
}
