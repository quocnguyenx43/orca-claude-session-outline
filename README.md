# Orca Claude Session Outline

An Orca plugin that lists the messages of the Claude Code session you are working in: each message you typed, with the start of Claude's final answer under it. One button takes you to the message in its Claude tab; another stars it.

Needs Orca 1.4.259 or later (`engines.orca` in `orca-plugin.json`) and Claude Code.

## Install

```sh
orca plugin install .
```

Orca prints the access it asks for and a fingerprint; run the same command with `--approve <fingerprint>` to install. Orca copies the folder, so after a code change run `orca plugin update local.claude-session-outline` (or install again). For live reload while you edit, use `orca plugin dev load .` instead.

## Use

1. Focus a workspace that has a Claude Code tab, then open Orca Claude Session Outline in the right sidebar. The header shows the session title, what Claude is doing (Working, Needs you, Idle), the number of messages and when it last changed.
2. Messages tab: one row per message, oldest first. The row title is what you typed, the line under it is Claude's answer. Type in the filter box to find a message by your words or Claude's.
3. The `>_` button on a row shows the message in its Claude tab: the panel focuses the tab, opens Claude Code's transcript (`Ctrl+O`), opens its search (`/`) and types the start of the message. The search moves to the match as it types. Press `Enter` to keep the match, `n` for the next one, `Esc` then `q` to go back to the prompt. The panel reads the screen before each key and stops when the transcript or its search is not showing, and it never presses `Enter`, so it cannot send anything to Claude. While Claude asks you a question, it only focuses the tab.
4. The star button on a row stars the message; press it again to unstar. A starred row is tinted.
5. Starred tab: this session's starred messages, with the same buttons. Stars from other sessions are under "Other sessions", grouped by session, with the command to resume that session.

When the workspace has several Claude Code tabs, "Claude tabs in this workspace" in the header lists them. Pick one to read it; "Follow the active tab" goes back to following.

## How it finds the current session

Orca tells a plugin which Claude session runs in each tab of the focused workspace (`agents.list`), and when an agent starts working (`agent.status.changed`). It does not tell which tab has focus. Claude starts working when you send it a message, so the panel shows the session of the tab you last sent a message in.

```mermaid
flowchart LR
    A["agents.list: Claude tabs and their session ids"] --> S["Sessions open in tabs"]
    E["agent.status.changed: working in tab X"] --> L["Tab X is the one you typed in last"]
    S --> P["Shown: the session of the tab typed in last"]
    L --> P
```

When Orca cannot list agents (an older Orca, or no `agent:read` access), the worker falls back to tab titles: Claude Code titles its tab with the session title. The worker also watches the shown session's file, so new messages appear without a reload.

## Files

```mermaid
flowchart LR
    P["src/panel: what you see"] <-->|"src/protocol.ts"| W["src/worker: answers the panel"]
    W --> C["src/claude: reads session files"]
```

| Path | Role |
|---|---|
| `src/protocol.ts` | Types and requests shared by panel and worker |
| `src/claude/parse.ts` | Text of a session file to turns (your message and Claude's last text before your next message) and title |
| `src/claude/sessions.ts` | Finds and reads session files, matches tab titles |
| `src/worker/worker.ts` | Worker entry: connects requests and events to the modules beside it |
| `src/worker/current.ts`, `messages.ts`, `bookmarks.ts`, `jump.ts`, `watcher.ts` | Current session, turns and full messages, stars in `orca.storage`, jump to a message in its tab, file watch |
| `src/panel/panel.tsx` | Panel entry: layout and tabs |
| `src/panel/state.ts` | Panel state and the actions that change it |
| `src/panel/header.tsx`, `messages.tsx`, `bookmarks.tsx`, `format.ts` | Header and session list, message rows, Starred tab, text formatting |
| `src/fixture.ts` | Made-up sessions and workspace answers, so tests and `plugin check` never read your real data |

Tests sit beside the code they cover. The panel and the worker import each other's types only through `src/protocol.ts`.

## Access

Trusted worker with six Orca capabilities:

| Capability | Used for |
|---|---|
| `storage:own` | Stars |
| `workspace:read` | Focused workspace, its tab titles, workspace paths |
| `agent:read` | Which Claude session runs in each tab, and when it starts working |
| `workspace:write` | Focusing the Claude tab of a message (`terminal.focus`) |
| `terminal:send` | Typing the transcript search into that tab (`terminal.sendText`), only when you press `>_` |
| `terminal:read` | Checking the bottom lines of that tab before each key (`terminal.read`) |

A trusted worker runs as a Node process with your user's file access. It reads `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) and writes nothing outside its own Orca storage. No network, no agent launch.

## Limits

- Orca 1.4.313 has no plugin method to scroll a terminal, so `>_` uses Claude Code's transcript search. It searches for the longest plain-text part of the message's first line (at most 40 characters), so two messages that start the same way can match each other; press `n` to move on.
- The screen checks look for `Showing detailed transcript` and `⌕`, the text Claude Code 2.1.353 shows. If a Claude Code update changes it, `>_` stops after focusing the tab and says why.
- Orca does not tell plugins which tab has focus. Moving to a tab without sending a message does not change the shown session; pick it in the header.
- The list draws the newest 200 messages; the filter searches all of them. Files above 50 MB are not read.
- Claude Code only. Session files are a private format, so a Claude Code update can break parsing.

## Develop

```sh
orca plugin test .
orca plugin check .
orca plugin validate .
orca plugin dev load . --approve <fingerprint>   # Orca prints the fingerprint
```
