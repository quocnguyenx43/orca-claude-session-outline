// Bookmarks made in sessions other than the one shown.
import { Button, Code, Collapsible, List, ListItem, Markdown, read, Row, Stack, Text } from 'orca'
import { when } from './format'
import { bookmarks, remove, select, selected, sessionId } from './state'

export function otherBookmarks() {
  const id = sessionId()
  const others = read(bookmarks).filter((b) => b.sessionId !== id)
  if (others.length === 0) return null
  const key = read(selected)
  const open = key?.startsWith('other:') ? others.find((b) => `other:${b.id}` === key) : undefined
  return (
    <Collapsible title={`Other sessions (${others.length})`} defaultOpen={false}>
      <Stack gap="sm">
        <List label="Bookmarks in other sessions">
          {others.map((b) => (
            <ListItem
              key={b.id}
              icon="star"
              title={b.label}
              description={`${b.sessionTitle} · ${when(b.at)}`}
              current={open?.id === b.id}
              onPress={() => select(`other:${b.id}`)}
            />
          ))}
        </List>
        {open ? (
          <Stack gap="sm">
            <Markdown content={open.preview} />
            <Text muted size="xs">Resume that session in a terminal:</Text>
            <Code block>{`claude --resume ${open.sessionId}`}</Code>
            <Row>
              <Button size="sm" variant="outline" tone="danger" icon="delete" onPress={() => remove(open.id)}>Remove</Button>
            </Row>
          </Stack>
        ) : null}
      </Stack>
    </Collapsible>
  )
}
