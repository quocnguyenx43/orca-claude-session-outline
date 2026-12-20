// The session shown: its title and state, the other Claude tabs, and the reload button.
import { Badge, Button, Collapsible, IconButton, List, ListItem, read, Row, Stack, Text } from 'orca'
import type { Current, SessionInfo } from '../protocol'
import { ago, STATE_LABEL } from './format'
import { choose, chosen, loadCurrent, sessionId } from './state'

const TONE = { working: 'accent', blocked: 'warning', waiting: 'warning', done: 'neutral' } as const

const facts = (s: SessionInfo) => [`${s.turns} message${s.turns === 1 ? '' : 's'}`, ago(s.updatedAt)].filter(Boolean).join(' · ')

export function header(state: Current) {
  const id = sessionId()
  const session = state.open.find((s) => s.id === id) ?? state.session
  if (!session) return null
  const followed = state.session
  return (
    <Stack gap="sm">
      <Row justify="between" align="start" gap="xs">
        <Stack gap="xs">
          <Text weight="semibold">{session.title}</Text>
          <Row gap="xs" align="center">
            {session.state ? <Badge tone={TONE[session.state]}>{STATE_LABEL[session.state]}</Badge> : null}
            <Text muted size="xs">{facts(session)}</Text>
          </Row>
        </Stack>
        <IconButton icon="refresh" label="Reload" tooltip="Reload the session" size="sm" variant="ghost" onPress={loadCurrent} />
      </Row>
      {read(chosen) && followed ? (
        <Row>
          <Button size="sm" variant="outline" onPress={() => choose(followed.id)}>Follow the active tab</Button>
        </Row>
      ) : null}
      {state.open.length > 1 ? (
        <Collapsible title={`Claude tabs in this workspace (${state.open.length})`} defaultOpen={false}>
          <List label="Claude sessions in this workspace">
            {state.open.map((s) => (
              <ListItem
                key={s.id}
                icon="agent"
                title={s.title}
                description={[s.state ? STATE_LABEL[s.state] : '', facts(s)].filter(Boolean).join(' · ')}
                current={s.id === session.id}
                onPress={() => choose(s.id)}
              />
            ))}
          </List>
        </Collapsible>
      ) : null}
    </Stack>
  )
}
