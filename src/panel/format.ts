/** "just now", "5m ago", "3h ago", "2d ago": short enough for a narrow row. */
export function ago(ms: number, now = Date.now()): string {
  if (!ms) return ''
  const min = Math.floor((now - ms) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  if (min < 24 * 60) return `${Math.floor(min / 60)}h ago`
  return `${Math.floor(min / (24 * 60))}d ago`
}

/** What Orca reports for the agent, in words. */
export const STATE_LABEL = { working: 'Working', blocked: 'Needs you', waiting: 'Needs you', done: 'Finished' } as const
