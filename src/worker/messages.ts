// What the panel reads from one session: its turns as short lines, and single messages in full.
import { readSession } from '../claude/sessions'
import type { Message, Turn } from '../protocol'

/** The first line with text, cut to fit one row. */
export const short = (text: string) => text.split('\n').find((l) => l.trim())?.trim().slice(0, 100) ?? ''

export async function listTurns(sessionId: string): Promise<Turn[]> {
  const session = await readSession(sessionId)
  return (session?.turns ?? []).map(({ you, ai }) => ({
    you: { uuid: you.uuid, at: you.at, text: short(you.text) },
    ai: ai ? { uuid: ai.uuid, at: ai.at, text: short(ai.text) } : null
  }))
}

export async function getMessage(sessionId: string, uuid: string): Promise<Message | null> {
  for (const { you, ai } of (await readSession(sessionId))?.turns ?? []) {
    if (you.uuid === uuid) return { uuid, role: 'you', at: you.at, text: you.text }
    if (ai?.uuid === uuid) return { uuid, role: 'ai', at: ai.at, text: ai.text }
  }
  return null
}
