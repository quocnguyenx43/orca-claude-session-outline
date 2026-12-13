# Orca Claude Session Outline

An Orca plugin that shows the current Claude Code session as a tree: each message you typed, with Claude's final answer under it. Bookmark any message, and the Bookmarks tab lists only the bookmarked ones.

Needs Orca 1.4.246 or later (`engines.orca` in `orca-plugin.json`) and Claude Code.

## Install

```sh
orca plugin install .
```

Orca prints the access it asks for and a fingerprint; run the same command with `--approve <fingerprint>` to install. Orca copies the folder, so after a code change run `orca plugin update local.orca-claude-session-outline` (or install again). For live reload while you edit, use `orca plugin dev load .` instead.

## Use

1. Focus a workspace that has a Claude Code tab, then open Orca Claude Session Outline in the right sidebar.
2. Messages tab: select a message to read it in full below the tree, then press Bookmark. A star replaces its icon in the tree.
3. Bookmarks tab: the same tree, with only the bookmarked messages (an answer shows under the message it answers). Bookmarks from other sessions are under "Other sessions".
4. To reach the message in the terminal: press `Ctrl+O` in the Claude Code tab, then `/`, and type the text the panel shows.

When the workspace has several Claude Code tabs, a picker in the header switches between their sessions.

## How it finds the current session

Orca 1.4.258 tells a plugin the focused workspace and its tab titles, but not which tab has focus, and not which Claude session runs in a tab. Claude Code titles its tab with the session title, so the worker matches tab titles against session titles.

```mermaid
flowchart LR
    C["workspace.readContext: name, branch, tab titles"] --> M["Match workspace.list entry, get its path"]
    M --> D["~/.claude/projects/&lt;path with - &gt;/*.jsonl"]
    D --> T["Sessions whose title matches a tab"]
    T --> S["Newest of them is shown"]
```

The worker re-checks on every `workspace.changed` event and watches the shown session's file, so new messages appear without a reload.

## Files

| File | Role |
|---|---|
| `src/protocol.ts` | Types and requests shared by panel and worker |
| `src/sessions.ts` | Reads session files: turns (your message and Claude's last text before your next message), titles, project folder |
| `src/worker.ts` | Finds the current session, watches its file, answers the panel, stores bookmarks in `orca.storage` |
| `src/panel.tsx` | Components panel: header, Messages and Bookmarks tabs, message detail |
| `src/fixture.ts` | Made-up sessions and workspace answers, so tests and `plugin check` never read your real data |

## Access

Trusted worker with two Orca capabilities: `storage:own` (bookmarks) and `workspace:read` (focused workspace, its tab titles, workspace paths). A trusted worker runs as a Node process with your user's file access. It reads `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) and writes nothing outside its own Orca storage. No network, no terminal input, no agent launch.

## Limits

- Selecting a message does not scroll the terminal. Orca 1.4.258 has no plugin method to scroll a terminal, so the panel shows the message and the text to search for in Claude Code.
- A tab renamed by hand no longer matches its session. The panel then shows the newest sessions of the workspace instead.
- The tree draws the last 500 turns. Files above 50 MB are not read.
- Claude Code only. Session files are a private format, so a Claude Code update can break parsing.

## Develop

```sh
orca plugin test .
orca plugin check .
orca plugin validate .
orca plugin dev load . --approve <fingerprint>   # Orca prints the fingerprint
```
