// The session title, or a picker when several sessions are open, and the reload button.
import { IconButton, Row, Select, Text } from 'orca'
import type { Current } from '../protocol'
import { choose, loadCurrent, sessionId } from './state'

export function header(state: Current) {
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
