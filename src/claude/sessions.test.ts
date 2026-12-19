// Reads the made-up sessions in src/fixture.ts: what counts as a turn, a final answer and a title.
import { assert, test } from 'orca/testing'
import { ANSWER, FIRST, OLDER, PROJECT, SECOND, SESSION, writeFixture } from '../fixture'
import { findSessionFile, readSession, sameTitle, sessionsIn } from './sessions'

process.env.CLAUDE_CONFIG_DIR = writeFixture()

test('pairs what the person typed with the last text Claude wrote before the next prompt', async () => {
  const session = await readSession(SESSION)
  assert.ok(session)
  assert.equal(session.title, 'Retry helper')
  assert.equal(session.project, PROJECT)
  assert.deepEqual(
    session.turns.map((t) => t.you.uuid),
    [FIRST, SECOND]
  )
  assert.equal(session.turns[0].you.text, 'How do I add retries?\nPlease keep it short.')
  assert.equal(session.turns[0].ai?.uuid, ANSWER)
  assert.equal(session.turns[0].ai?.text, 'Wrap the call in a loop.')
  // A subagent's text is not Claude's answer in this session.
  assert.equal(session.turns[1].ai, null)
})

test('lists the sessions of a project folder, newest first', async () => {
  const sessions = await sessionsIn(PROJECT)
  assert.deepEqual(
    sessions.map((s) => [s.id, s.title]),
    [
      [SESSION, 'Retry helper'],
      [OLDER, 'Other work']
    ]
  )
  assert.deepEqual(await sessionsIn('/nowhere'), [])
})

test('matches a tab title that starts with a status mark', () => {
  assert.ok(sameTitle('✳ Retry helper', 'Retry helper'))
  assert.ok(sameTitle('⠂ retry HELPER ', 'Retry helper'))
  assert.ok(!sameTitle('zsh', 'Retry helper'))
  assert.ok(!sameTitle('✳', ''))
})

test('refuses ids that are not session ids', async () => {
  assert.equal(await findSessionFile('../../etc/passwd'), null)
  assert.equal(await findSessionFile('33333333-3333-4333-8333-333333333333'), null)
  assert.equal(await readSession('nope'), null)
})
