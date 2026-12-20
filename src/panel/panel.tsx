// No build step: Orca strips the types and compiles the JSX when the panel loads.
import { Button, Callout, EmptyState, IconButton, read, Row, set, Spinner, Stack, Tab, Tabs, Text } from 'orca'
import { bookmarkList } from './bookmarks'
import { header } from './header'
import { messageList } from './messages'
import { bookmarks, current, error, loadCurrent, notice, sessionId, view } from './state'

export { setup } from './state'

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
          description="Focus a workspace with a Claude Code tab. The panel follows the tab you last typed in."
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
      {read(notice) ? (
        <Callout tone="accent">
          <Row justify="between" align="center" gap="xs">
            <Text size="xs">{read(notice)}</Text>
            <IconButton icon="close" label="Dismiss" size="sm" variant="ghost" onPress={() => set(notice, '')} />
          </Row>
        </Callout>
      ) : null}
      <Tabs label="Views" value={t} onChange={(v) => set(view, v === 'bookmarks' ? 'bookmarks' : 'messages')}>
        <Tab value="messages" label="Messages" icon="layers">
          {t === 'messages' ? messageList() : null}
        </Tab>
        <Tab value="bookmarks" label={`Starred (${count})`} icon="star">
          {t === 'bookmarks' ? bookmarkList() : null}
        </Tab>
      </Tabs>
    </Stack>
  )
}
