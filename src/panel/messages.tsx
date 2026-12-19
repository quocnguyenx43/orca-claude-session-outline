// The message tree, shared by both tabs, and the selected message in full.
import { Button, Code, EmptyState, Markdown, read, Row, Spinner, Stack, Text, Tree, update, type TreeItem } from 'orca'
import type { Turn } from '../protocol'
import { searchText, when } from './format'
import { bookmarks, collapsed, detail, select, selected, sessionId, toggle, turns } from './state'

/** The tree draws at most this many turns, the newest ones, to stay inside Orca's render limits. */
const MAX_TURNS = 500

/** Your messages as parents, Claude's final answer as each one's child; a star marks bookmarks. */
function treeItems(list: Turn[], marked: Set<string>, onlyMarked: boolean): TreeItem[] {
  const items: TreeItem[] = []
  for (const { you, ai } of list) {
    const youMarked = marked.has(you.uuid)
    const aiMarked = ai !== null && marked.has(ai.uuid)
    if (onlyMarked && !youMarked && !aiMarked) continue
    const children: TreeItem[] =
      ai && (!onlyMarked || aiMarked)
        ? [{ key: ai.uuid, label: ai.text || '(answer)', icon: aiMarked ? 'star' : 'bot' }]
        : []
    // No description: the panel is narrow, and the detail view shows the time.
    items.push({ key: you.uuid, label: you.text || '(message)', icon: youMarked ? 'star' : undefined, children })
  }
  return items
}

export function messageTree(onlyMarked: boolean) {
  const list = read(turns)
  if (list === null) return <Spinner label="Reading session" />
  const id = sessionId()
  const marked = new Set(read(bookmarks).filter((b) => b.sessionId === id).map((b) => b.uuid))
  const shown = list.slice(-MAX_TURNS)
  const items = treeItems(shown, marked, onlyMarked)
  if (items.length === 0) {
    return onlyMarked ? (
      <EmptyState icon="star" title="No bookmarks in this session" description="Select a message in the Messages tab and press Bookmark." />
    ) : (
      <Text muted size="xs">No messages yet.</Text>
    )
  }
  const closed = read(collapsed)
  const expanded = items.filter((i) => (i.children?.length ?? 0) > 0 && !closed.includes(i.key)).map((i) => i.key)
  return (
    <Stack gap="xs">
      {!onlyMarked && list.length > MAX_TURNS ? (
        <Text muted size="xs">{`Showing the last ${MAX_TURNS} of ${list.length} turns.`}</Text>
      ) : null}
      <Tree
        label={onlyMarked ? 'Bookmarked messages' : 'Messages'}
        items={items}
        selected={read(selected) ?? undefined}
        expanded={expanded}
        maxHeight="lg"
        onSelect={(item) => select(item.key)}
        onToggle={(item) =>
          update(collapsed, (keys) => (item.expanded ? keys.filter((k) => k !== item.key) : [...keys, item.key]))
        }
      />
    </Stack>
  )
}

export function messageDetail() {
  const key = read(selected)
  if (!key || key.startsWith('other:')) return null
  const message = read(detail)
  if (message === null) return <Spinner label="Reading message" />
  const id = sessionId()
  const marked = read(bookmarks).some((b) => b.sessionId === id && b.uuid === message.uuid)
  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Text weight="semibold" size="xs">{`${message.role === 'you' ? 'You' : 'Claude'} · ${when(message.at)}`}</Text>
        <Button size="sm" variant={marked ? 'solid' : 'outline'} icon="star" onPress={() => toggle(message.uuid)}>
          {marked ? 'Bookmarked' : 'Bookmark'}
        </Button>
      </Row>
      <Markdown content={message.text} />
      <Text muted size="xs">To find it in the session: press Ctrl+O, then / and type:</Text>
      <Code block>{searchText(message.text)}</Code>
    </Stack>
  )
}
