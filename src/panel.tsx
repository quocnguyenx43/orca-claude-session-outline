// No build step: Orca strips the types and compiles the JSX when the panel loads.
import {
  atom,
  Button,
  Callout,
  Code,
  Collapsible,
  EmptyState,
  IconButton,
  List,
  ListItem,
  Markdown,
  plugin,
  read,
  Row,
  Select,
  set,
  Spinner,
  Stack,
  Tab,
  Tabs,
  Text,
  Tree,
  update,
  type PanelContext,
  type TreeItem
} from 'orca'
import type { Bookmark, Current, Message, Turn } from './protocol'

/** The tree draws at most this many turns, the newest ones, to stay inside Orca's render limits. */
const MAX_TURNS = 500

/** Which tab is open; kept across panel runs. */
const view = atom<'messages' | 'bookmarks'>('view', 'messages', { persist: 'plugin' })
/** null while loading. */
const current = atom<Current | null>(null)
/** A session picked in the header; null follows the current one. */
const chosen = atom<string | null>(null)
/** null while loading. */
const turns = atom<Turn[] | null>(null)
const bookmarks = atom<Bookmark[]>([])
/** The selected tree key: a message uuid, or `other:<bookmark id>` for another session's bookmark. */
const selected = atom<string | null>(null)
/** The selected message in full; null while loading. */
const detail = atom<Message | null>(null)
/** Turns the person closed; every turn starts open. */
const collapsed = atom<string[]>([])
const error = atom('')

const when = (ms: number) => (ms ? new Date(ms).toLocaleString() : 'unknown time')
/** A short piece of the message to type into Claude Code's transcript search. */
const searchText = (text: string) => (text.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 40)

function sessionId(): string | null {
  return read(chosen) ?? read(current)?.session?.id ?? null
}

async function run<T>(job: Promise<T>, fallback: T): Promise<T> {
  try {
    return await job
  } catch (e) {
    set(error, e instanceof Error ? e.message : String(e))
    return fallback
  }
}

async function loadTurns(): Promise<void> {
  const id = sessionId()
  set(turns, id ? await run(plugin.request('turns.list', { sessionId: id }), []) : [])
}

async function loadCurrent(): Promise<void> {
  set(current, await run(plugin.request('current.get'), { session: null, open: [] }))
  await loadTurns()
}

async function choose(id: string): Promise<void> {
  set(chosen, id === read(current)?.session?.id ? null : id)
  set(selected, null)
  set(turns, null)
  await loadTurns()
}

async function select(key: string): Promise<void> {
  set(selected, key)
  set(detail, null)
  const id = sessionId()
  if (!id || key.startsWith('other:')) return
  set(detail, await run(plugin.request('message.get', { sessionId: id, uuid: key }), null))
}

async function toggle(uuid: string): Promise<void> {
  const id = sessionId()
  if (id) set(bookmarks, await run(plugin.request('bookmarks.toggle', { sessionId: id, uuid }), read(bookmarks)))
}

async function remove(bookmarkId: string): Promise<void> {
  set(bookmarks, await run(plugin.request('bookmarks.remove', { id: bookmarkId }), read(bookmarks)))
  set(selected, null)
}

function onCurrentChanged(next: Current): void {
  const before = sessionId()
  set(current, next)
  if (read(chosen) && !next.open.some((s) => s.id === read(chosen))) set(chosen, null)
  if (sessionId() !== before) {
    set(selected, null)
    set(turns, null)
    void loadTurns()
  }
}

/** Runs once before the first render; what it pushes to `subscriptions` ends with the panel. */
export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    plugin.on('bookmarks.changed', (payload) => set(bookmarks, payload.bookmarks)),
    plugin.on('current.changed', onCurrentChanged),
    plugin.on('session.changed', (payload) => {
      if (payload.sessionId === sessionId()) void loadTurns()
    })
  )
  void run(plugin.request('bookmarks.list'), []).then((list) => set(bookmarks, list))
  void loadCurrent()
}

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

function messageTree(onlyMarked: boolean) {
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

function messageDetail() {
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

function otherBookmarks() {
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

function header(state: Current) {
  const id = sessionId()
  const session = state.open.find((s) => s.id === id) ?? state.session
  return (
    <Row gap="xs" align="center" justify="between">
      {state.open.length > 1 ? (
        <Select
          label="Session"
          labelHidden
          value={id ?? undefined}
          options={state.open.map((s) => ({ value: s.id, label: s.title }))}
          onChange={choose}
        />
      ) : (
        <Text weight="medium" truncate>{session?.title ?? ''}</Text>
      )}
      <IconButton icon="refresh" label="Reload" tooltip="Reload the session" size="sm" variant="ghost" onPress={loadCurrent} />
    </Row>
  )
}

export default function Panel() {
  const state = read(current)
  const err = read(error)
  const callout = err ? (
    <Callout tone="danger" title="Something went wrong">
      <Row justify="between" align="center">
        <Text size="xs">{err}</Text>
        <Button variant="ghost" size="sm" onPress={() => set(error, '')}>Dismiss</Button>
      </Row>
    </Callout>
  ) : null

  if (state === null) return <Spinner label="Finding the current session" />
  if (!state.session) {
    return (
      <Stack gap="md">
        {callout}
        <EmptyState
          icon="agent"
          title="No Claude Code session here"
          description="Focus a workspace with a Claude Code tab. The panel follows the focused workspace."
        />
        <Row>
          <Button size="sm" variant="outline" icon="refresh" onPress={loadCurrent}>Reload</Button>
        </Row>
      </Stack>
    )
  }

  const t = read(view)
  const id = sessionId()
  const count = read(bookmarks).filter((b) => b.sessionId === id).length
  return (
    <Stack gap="md">
      {callout}
      {header(state)}
      <Tabs label="Views" value={t} onChange={(v) => { set(view, v === 'bookmarks' ? 'bookmarks' : 'messages'); set(selected, null) }}>
        <Tab value="messages" label="Messages" icon="layers">
          {t === 'messages' ? messageTree(false) : null}
        </Tab>
        <Tab value="bookmarks" label={`Bookmarks (${count})`} icon="star">
          {t === 'bookmarks' ? (
            <Stack gap="md">
              {messageTree(true)}
              {otherBookmarks()}
            </Stack>
          ) : null}
        </Tab>
      </Tabs>
      {messageDetail()}
    </Stack>
  )
}
