// The panel <-> worker contract, declared once: src/panel/panel.tsx and src/worker/worker.ts both read it.
export {}

/** What Orca reports for the agent in a tab: `blocked` and `waiting` both mean it needs you. */
export type AgentState = 'working' | 'blocked' | 'waiting' | 'done'
/**
 * A Claude Code session on disk. `project` is the full working directory. `turns` counts your
 * messages. `terminalId` and `state` are set when Orca reports the tab the session runs in.
 */
export type SessionInfo = {
  id: string
  title: string
  project: string
  updatedAt: number
  turns: number
  terminalId?: string
  state?: AgentState
}
/** The session the panel shows, and the other sessions open in the focused workspace's tabs. */
export type Current = { session: SessionInfo | null; open: SessionInfo[] }
/** One message: what you typed, or Claude's final text answer to it. `text` is one short line. */
export type Line = { uuid: string; at: number; text: string }
/** One turn of the session: your message and Claude's final answer, when it has one. */
export type Turn = { you: Line; ai: Line | null }
/** A full message, for the detail view. */
export type Message = { uuid: string; role: 'you' | 'ai'; at: number; text: string }
/** A bookmarked message, with enough copied from the session to show it if the file is gone. */
export type Bookmark = {
  id: string
  sessionId: string
  uuid: string
  /** Missing on bookmarks made by version 0.1, which could only bookmark your messages. */
  role?: 'you' | 'ai'
  label: string
  preview: string
  sessionTitle: string
  project: string
  at: number
  addedAt: number
}

declare module 'orca' {
  interface PluginRequests {
    /** The Claude session in the tab you last sent a message from, in the focused workspace. */
    'current.get': { output: Current }
    /** The turns of one session, oldest first. */
    'turns.list': { input: { sessionId: string }; output: Turn[] }
    /** One full message, or null when the session or message is gone. */
    'message.get': { input: { sessionId: string; uuid: string }; output: Message | null }
    /**
     * Shows the Claude tab of the session and searches its transcript for the message (Ctrl+O, /,
     * the text; never Enter). `searched` is false, with `reason`, when the tab did not show the
     * transcript or its search, so no key was sent past that point.
     */
    'message.jump': { input: { sessionId: string; uuid: string }; output: { searched: boolean; text: string; reason?: string } }
    'bookmarks.list': { output: Bookmark[] }
    /** Adds the bookmark, or removes it when it exists. Answers the new list. */
    'bookmarks.toggle': { input: { sessionId: string; uuid: string }; output: Bookmark[] }
    'bookmarks.remove': { input: { id: string }; output: Bookmark[] }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel after the bookmarks change. */
    'bookmarks.changed': { bookmarks: Bookmark[] }
    /** The focused workspace or its tabs changed, so the current session may have changed. */
    'current.changed': Current
    /** The file of the session the panel last listed got new lines. */
    'session.changed': { sessionId: string }
  }
}
