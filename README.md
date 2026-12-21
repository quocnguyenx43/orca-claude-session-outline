# Claude Session Outline for Orca

[![Session Outline. A dark panel lists eight numbered messages of a Claude Code session, three of them starred in amber.](marketplace/cover.webp)](https://orca.dev/plugins/quocnguyenx43/orca-claude-session-outline)

A sidebar for the Claude Code session you are working in. It lists every message you typed with the start of Claude's answer under it. Star the ones that matter, and press `>_` to land on a message in Claude Code's own transcript. Built for Orca 1.4.259 or later and Claude Code.

[Install](#install) · [Screenshots](#screenshots) · [Use](#use) · [Access](#access) · [Limits](#limits) · [Develop](#develop) · [MIT license](LICENSE)

## Install

### From the Orca marketplace

1. Open [Claude Session Outline for Orca on the marketplace](https://orca.dev/plugins/quocnguyenx43/orca-claude-session-outline) and choose **Open in Orca**.
2. Check that the plugin ID is `quocnguyenx43.claude-session-outline`, then choose **Install**.
3. Review the [access](#access) it asks for. It is a community plugin with **Full access**: its worker runs with your user account's privileges. If you accept, approve and enable it.
4. Open **Claude Session Outline for Orca** in the right sidebar of a workspace with a Claude Code tab.

From a terminal:

```sh
orca plugin install quocnguyenx43.claude-session-outline --catalog community
```

Orca pauses for approval. Review the access and, if you accept, run the command it prints with its `--approve` fingerprint.

### From GitHub

```sh
orca plugin install quocnguyenx43/orca-claude-session-outline
```

Or in Orca: **Settings → Plugins → Add plugin → From a Git URL**, and paste `https://github.com/quocnguyenx43/orca-claude-session-outline`. Both install the newest `vX.Y.Z` tag.

### From a local checkout

```sh
orca plugin install .
```

The key is then `local.claude-session-outline`. After a code change, run `orca plugin update local.claude-session-outline`. Each installation key has its own storage, so stars do not move between a local and a marketplace install.

## Screenshots

### Messages

Every message of the session you are working in, oldest first, with Claude's answer under it.

![A Claude Code session about retrying failed sync pages, with the panel beside it listing each message and the start of Claude's answer. Three rows are starred.](marketplace/messages.webp)

### Jump to a message

Press `>_` to land on the message in Claude Code's transcript.

![After pressing the jump button on message 2, the Claude tab shows its transcript with that message highlighted and the search bar reading 1 of 1.](marketplace/jump.webp)

### Starred

Star what matters. Stars from other sessions stay one click away.

![The Starred tab lists three starred messages of this session, then stars from two other sessions grouped by session, with a resume command.](marketplace/starred.webp)

### Follows your tab

The panel follows the Claude tab you last typed in.

![The panel shows the Billing export CSV session, which is working, and lists the three Claude tabs of the workspace with their state.](marketplace/follow.webp)

The screenshots are mockups with made-up sample data.

## Use

1. Focus a workspace that has a Claude Code tab, then open the panel. The header shows the session title, what Claude is doing (Working, Needs you, Finished), the number of messages and when it last changed.
2. **Messages**: one row per message, oldest first. The row title is what you typed, the line under it is Claude's answer. Type in the filter box to find a message by your words or Claude's.
3. **`>_`** shows the message in its Claude tab. The panel focuses the tab, opens Claude Code's transcript (`Ctrl+O`), opens its search (`/`) and types the start of the message. In the Claude tab, press `Enter` to keep the match, `n` for the next one, and `Esc` then `q` to go back to the prompt.
4. **Star** a row to keep it; press the star again to unstar. A starred row is tinted.
5. **Starred**: this session's starred messages, with the same buttons. Stars from other sessions are under "Other sessions", grouped by session, with the command to resume that session.

When the workspace has several Claude Code tabs, "Claude tabs in this workspace" in the header lists them. Pick one to read it; "Follow the active tab" goes back to following.

## How it works

### Which session it shows

Orca tells a plugin which Claude session runs in each tab of the focused workspace (`agents.list`), and when an agent starts working (`agent.status.changed`). It does not tell which tab has focus. Claude starts working when you send it a message, so the panel shows the session of the tab you last sent a message in.

```mermaid
flowchart LR
    A["agents.list: Claude tabs and their session ids"] --> S["Sessions open in tabs"]
    E["agent.status.changed: working in tab X"] --> L["Tab X is the one you typed in last"]
    S --> P["Shown: the session of the tab typed in last"]
    L --> P
```

When Orca cannot list agents (an older Orca, or no `agent:read` access), the worker falls back to tab titles: Claude Code titles its tab with the session title. The worker watches the shown session's file, so new messages appear without a reload.

### How `>_` types safely

A key that misses the transcript lands in Claude's prompt. The worker reads the bottom of the tab before each key and stops when it does not see what it expects. It never presses `Enter`, so it cannot submit anything to Claude.

```mermaid
flowchart TD
    F["Focus the Claude tab"] --> Q{"Claude asks you a question?"}
    Q -->|yes| X["Stop: keys would answer it"]
    Q -->|no| R{"Bottom of the screen"}
    R -->|prompt| O["Ctrl+O, wait for 'Showing detailed transcript'"]
    R -->|transcript| T["Nothing to do"]
    R -->|"search open (⌕)"| C["Esc, wait for 'Showing detailed transcript'"]
    O --> S["/, wait for '⌕ Search transcript'"]
    T --> S
    C --> S
    S --> W["Type the text: the search moves to the match"]
    O -. "not seen" .-> X2["Stop and say why in the panel"]
    S -. "not seen" .-> X2
```

### Files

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
| `marketplace/` | Cover and screenshots for the listing; `mockups/gen.py` builds them |

Tests sit beside the code they cover. The panel and the worker import each other's types only through `src/protocol.ts`.

## Access

A trusted worker with six Orca capabilities:

| Capability | Used for |
|---|---|
| `storage:own` | Stars |
| `workspace:read` | Focused workspace, its tab titles, workspace paths |
| `agent:read` | Which Claude session runs in each tab, and when it starts working |
| `workspace:write` | Focusing the Claude tab of a message (`terminal.focus`) |
| `terminal:send` | Typing the transcript search into that tab (`terminal.sendText`), only when you press `>_` |
| `terminal:read` | Reading the last 8 lines of that tab before each key (`terminal.read`), only when you press `>_` |

A trusted worker runs as a Node process with your user's file access. It reads `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) and writes nothing outside its own Orca storage. No network, no agent launch.

## Limits

- Orca has no plugin method to scroll a terminal, so `>_` uses Claude Code's transcript search. It searches for the longest plain-text part of the message's first line (at most 40 characters), so two messages that start the same way can match each other; press `n` to move on.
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

To release, bump `version` in `orca-plugin.json`, merge to `main`, then tag it: `git tag vX.Y.Z && git push origin vX.Y.Z`. The marketplace lists the newest `vX.Y.Z` tag of a public repository with the `orca-plugin` topic, usually within an hour.
