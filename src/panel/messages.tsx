// The Messages tab: one row per turn, oldest first: your message, Claude's answer under it, a
// star, and a button that shows the message in its Claude tab.
import { Box, EmptyState, IconButton, Input, read, set, Spinner, Stack, Text } from 'orca'
import type { Turn } from '../protocol'
import { bookmarks, filter, jump, sessionId, toggleTurn, turns } from './state'

/** Rows drawn at most, the newest ones, to stay inside Orca's render limits. The filter reaches all. */
const MAX_ROWS = 200

/** The uuids bookmarked in the session shown. */
export function marked(): Set<string> {
  const id = sessionId()
  return new Set(read(bookmarks).filter((b) => b.sessionId === id).map((b) => b.uuid))
}

/** One turn: the texts take the free width; the star and jump buttons keep theirs. */
export function turnRow(turn: Turn, n: number, stars: Set<string>) {
  const starred = stars.has(turn.you.uuid) || (turn.ai !== null && stars.has(turn.ai.uuid))
  return (
    <Box key={turn.you.uuid} direction="row" align="center" gap="xs" paddingY="xs" background={starred ? 'warning' : 'none'} radius="sm" paddingX="xs">
      <Box grow minWidth={0}>
        <Stack gap="none">
          <Text weight="medium" truncate>{`${n}. ${turn.you.text || '(message)'}`}</Text>
          <Text muted size="xs" truncate>{turn.ai ? `Claude: ${turn.ai.text || '(answer)'}` : 'No answer yet'}</Text>
        </Stack>
      </Box>
      <Box shrink={false} direction="row" gap="none">
        <IconButton
          icon="star"
          label={starred ? `Unstar message ${n}` : `Star message ${n}`}
          tooltip={starred ? 'Unstar' : 'Star'}
          variant={starred ? 'solid' : 'ghost'}
          tone={starred ? 'warning' : 'neutral'}
          size="sm"
          onPress={() => toggleTurn(turn)}
        />
        <IconButton
          icon="terminal"
          label={`Show message ${n} in the Claude tab`}
          tooltip="Show in the Claude tab"
          variant="ghost"
          size="sm"
          onPress={() => jump(turn.you.uuid)}
        />
      </Box>
    </Box>
  )
}

export function messageList() {
  const list = read(turns)
  if (list === null) return <Spinner label="Reading session" />
  if (list.length === 0) {
    return <EmptyState icon="agent" title="No messages yet" description="Send a message in Claude Code and it shows here." />
  }
  const q = read(filter).trim().toLowerCase()
  const numbered = list.map((turn, i) => ({ turn, n: i + 1 }))
  const hits = q
    ? numbered.filter(({ turn }) => turn.you.text.toLowerCase().includes(q) || (turn.ai?.text.toLowerCase().includes(q) ?? false))
    : numbered
  const stars = marked()
  return (
    <Stack gap="sm">
      <Input label="Filter messages" labelHidden type="search" placeholder="Filter messages" value={read(filter)} onChange={(v) => set(filter, v)} />
      {hits.length > MAX_ROWS ? <Text muted size="xs">{`Showing the newest ${MAX_ROWS} of ${hits.length}. Filter to find older ones.`}</Text> : null}
      {hits.length === 0 ? (
        <Text muted size="xs">{`No message matches "${q}".`}</Text>
      ) : (
        <Stack gap="xs">{hits.slice(-MAX_ROWS).map(({ turn, n }) => turnRow(turn, n, stars))}</Stack>
      )}
    </Stack>
  )
}
