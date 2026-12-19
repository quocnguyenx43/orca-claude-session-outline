// No build step: Orca strips the types and compiles the JSX when the panel loads.
import { Button, Callout, EmptyState, read, Row, set, Spinner, Stack, Tab, Tabs, Text } from 'orca'
import { header } from './header'
import { messageDetail, messageTree } from './messages'
import { otherBookmarks } from './other-bookmarks'
import { bookmarks, current, error, loadCurrent, selected, sessionId, view } from './state'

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
