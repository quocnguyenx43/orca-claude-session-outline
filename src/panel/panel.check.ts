// `orca plugin check` renders the panel once per scenario with the real worker. The worker reads
// the made-up folder from src/fixture.ts, never the real ~/.claude.
import { defineCheck } from 'orca/testing'
import { ANSWER, FIRST, OLDER, SESSION, workspaceResults, writeFixture } from '../fixture'

process.env.CLAUDE_CONFIG_DIR = writeFixture()

const bookmark = (uuid: string, role: 'you' | 'ai', label: string, sessionId = SESSION) => ({
  id: `${sessionId}:${uuid}`,
  sessionId,
  uuid,
  role,
  label,
  preview: label,
  sessionTitle: sessionId === SESSION ? 'Retry helper' : 'Other work',
  project: '/tmp/demo',
  at: 1_793_000_000_000,
  addedAt: 1_793_000_100_000
})

export default defineCheck({
  messages: { results: workspaceResults(['✳ Retry helper']) },
  twoTabs: { results: workspaceResults(['✳ Retry helper', '✳ Other work']) },
  bookmarked: {
    results: workspaceResults(['✳ Retry helper']),
    storage: { bookmarks: [bookmark(ANSWER, 'ai', 'Wrap the call in a loop.'), bookmark(FIRST, 'you', 'How do I add retries?')] },
    persisted: { plugin: { view: 'bookmarks' } }
  },
  otherSession: {
    results: workspaceResults(['✳ Retry helper']),
    storage: { bookmarks: [bookmark('cccccccc-0000-4000-8000-000000000001', 'you', 'Plan the release', OLDER)] },
    persisted: { plugin: { view: 'bookmarks' } }
  },
  noWorkspace: { results: { 'workspace.readContext': null } }
})
