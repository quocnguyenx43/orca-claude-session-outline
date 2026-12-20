// The Bookmarks tab: this session's starred messages in order, then other sessions' by session.
import { Button, Code, Collapsible, EmptyState, List, ListItem, Markdown, read, Row, set, Stack, Text } from 'orca'
import { turnRow } from './messages'
import type { Bookmark } from '../protocol'
import { ago } from './format'
import { bookmarks, openOther, remove, sessionId, turns } from './state'

const who = (b: Bookmark) => (b.role === 'ai' ? 'Claude' : 'You')

function preview(b: Bookmark) {
  return (
    <Stack gap="sm">
      <Markdown content={b.preview} />
      <Text muted size="xs">Resume that session in a terminal:</Text>
      <Code block>{`claude --resume ${b.sessionId}`}</Code>
      <Row>
        <Button size="sm" variant="outline" tone="danger" icon="delete" onPress={() => remove(b.id)}>Remove</Button>
      </Row>
    </Stack>
  )
}

function otherSessions(others: Bookmark[]) {
  const groups = new Map<string, Bookmark[]>()
  for (const b of others) groups.set(b.sessionId, [...(groups.get(b.sessionId) ?? []), b])
  const shown = others.find((b) => b.id === read(openOther))
  return (
    <Collapsible title={`Other sessions (${others.length})`} defaultOpen={false}>
      <Stack gap="md">
        {[...groups.values()].map((list) => (
          <Stack key={list[0].sessionId} gap="xs">
            <Text size="xs" weight="semibold" muted>{list[0].sessionTitle}</Text>
            <List label={`Bookmarks in ${list[0].sessionTitle}`}>
              {list.map((b) => (
                <ListItem
                  key={b.id}
                  icon="star"
                  title={b.label}
                  description={`${who(b)} · ${ago(b.at)}`}
                  current={shown?.id === b.id}
                  onPress={() => set(openOther, shown?.id === b.id ? null : b.id)}
                />
              ))}
            </List>
            {shown && shown.sessionId === list[0].sessionId ? preview(shown) : null}
          </Stack>
        ))}
      </Stack>
    </Collapsible>
  )
}

export function bookmarkList() {
  const id = sessionId()
  const all = read(bookmarks)
  const others = all.filter((b) => b.sessionId !== id)
  const list = read(turns) ?? []
  const stars = new Set(all.filter((b) => b.sessionId === id).map((b) => b.uuid))
  const starred = list
    .map((turn, i) => ({ turn, n: i + 1 }))
    .filter(({ turn }) => stars.has(turn.you.uuid) || (turn.ai !== null && stars.has(turn.ai.uuid)))
  return (
    <Stack gap="md">
      {starred.length === 0 ? (
        <EmptyState icon="star" title="No starred messages in this session" description="Press the star on a message in the Messages tab." />
      ) : (
        <Stack gap="xs">{starred.map(({ turn, n }) => turnRow(turn, n, stars))}</Stack>
      )}
      {others.length > 0 ? otherSessions(others) : null}
    </Stack>
  )
}
