# Builds the marketplace mockups as HTML: a Claude Code terminal beside the plugin panel.
# All content is made-up sample data for a fictional project, "harbor". Regenerate the images:
#   python3 marketplace/mockups/gen.py, then render each .html at 1280x800 (2x) with headless
#   Chrome and convert it with cwebp into marketplace/.
import html, pathlib
OUT = pathlib.Path(__file__).parent

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{width:1280px;height:800px;background:#0e0e0f;font-family:-apple-system,'SF Pro Text','Inter',system-ui,sans-serif;color:#e7e5e2;overflow:hidden;-webkit-font-smoothing:antialiased}
.win{position:absolute;inset:0;display:flex;flex-direction:column;background:#151516}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#111112;border-bottom:1px solid #262628}
.dots{display:flex;gap:7px;margin-right:14px}.dots i{width:11px;height:11px;border-radius:50%;background:#3a3a3d;display:block}
.tab{height:28px;display:flex;align-items:center;gap:7px;padding:0 12px;border-radius:7px;font-size:12.5px;color:#9b9894}
.tab.on{background:#232325;color:#ecebe8}
.tab .st{color:#d9a43b}
.ws{margin-left:auto;font-size:12px;color:#7c7a76}
.main{flex:1;display:flex;min-height:0}
.term{flex:1;padding:22px 26px;font-family:'SF Mono','JetBrains Mono',Menlo,monospace;font-size:13.2px;line-height:1.62;color:#d8d6d2;position:relative;overflow:hidden}
.term .u{color:#ecebe8}.term .u b{color:#8c8a86;font-weight:400}
.term .a b{color:#ecebe8;font-weight:400}
.term .m{color:#7c7a76}
.term .g{color:#8fbf7f}
.term .hl{background:#5b4a1d;color:#ffe6a8;border-radius:2px}
.term .cur{background:#3d3a33;outline:1px solid #8a7343}
.promptbox{position:absolute;left:26px;right:26px;bottom:44px;border-top:1px solid #2c2c2e;border-bottom:1px solid #2c2c2e;padding:8px 0;color:#ecebe8}
.foot{position:absolute;left:26px;right:26px;bottom:14px;font-size:12px;color:#7c7a76;display:flex;justify-content:space-between}
.search{position:absolute;left:26px;right:26px;bottom:14px;border-top:1px solid #2c2c2e;padding-top:10px;font-size:13px;display:flex;justify-content:space-between;color:#ecebe8}
.search span:last-child{color:#7c7a76}
.side{width:372px;border-left:1px solid #262628;background:#1b1b1c;padding:18px 16px;display:flex;flex-direction:column;gap:14px;font-size:13px}
.ptitle{font-size:11px;letter-spacing:.02em;color:#8c8a86;display:flex;justify-content:space-between;align-items:center;margin-bottom:-4px}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.head h1{font-size:14px;font-weight:600;color:#f1f0ed;line-height:1.3}
.meta{display:flex;align-items:center;gap:7px;margin-top:6px;font-size:11.5px;color:#8c8a86}
.badge{font-size:11px;padding:2px 8px;border-radius:999px;background:#e9e7e3;color:#1b1b1c;font-weight:500}
.badge.idle{background:#2c2c2e;color:#cfcdc9}
.badge.warn{background:#4a3a17;color:#f2cf7c}
.icon{width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:#bdbab5;flex:none}
.icon svg{width:16px;height:16px}
.icon.on{background:#4a3a17;color:#f5c451}
.tabs{display:flex;gap:18px;border-bottom:1px solid #2a2a2c;font-size:13px;color:#9b9894}
.tabs div{padding:0 2px 9px;display:flex;gap:6px;align-items:center}
.tabs .on{color:#f1f0ed;border-bottom:2px solid #f1f0ed;margin-bottom:-1px}
.tabs svg{width:14px;height:14px}
.filter{border:1px solid #333336;border-radius:8px;padding:8px 10px;color:#77756f;font-size:12.5px;background:#202022}
.filter.typed{color:#ecebe8}
.rows{display:flex;flex-direction:column;gap:3px}
.row{display:flex;align-items:center;gap:4px;padding:5px 6px;border-radius:6px}
.row.star{background:#33290f}
.row.hot{outline:1px solid #5a5a5e}
.txt{flex:1;min-width:0}
.txt .t{font-weight:500;color:#ecebe8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.txt .s{font-size:11.5px;color:#8c8a86;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.jump{font-family:'SF Mono',Menlo,monospace;font-size:12px}
.note{border:1px solid #3a3020;background:#241f14;border-radius:8px;padding:9px 11px;font-size:12px;line-height:1.45;color:#e8dcc0;display:flex;gap:8px}
.coll{border:1px solid #2a2a2c;border-radius:8px;padding:10px 12px;display:flex;justify-content:space-between;color:#cfcdc9;font-size:12.5px}
.group{font-size:11.5px;color:#8c8a86;font-weight:600;margin:4px 0 2px 6px}
.li{display:flex;gap:9px;align-items:center;padding:7px 8px;border-radius:6px}
.li.cur{background:#262628}
.li .txt .t{font-weight:500}
"""

STAR = '<svg viewBox="0 0 24 24" fill="{f}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1 6-5.35-2.85L6.65 19.85l1-6L3.3 9.6l6-.9z"/></svg>'
REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4"/></svg>'
LAYERS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z M3 13l9 5 9-5"/></svg>'
AGENT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="7" width="14" height="11" rx="3"/><path d="M12 3v4M9.5 12h.01M14.5 12h.01"/></svg>'
CHEV = '<svg viewBox="0 0 24 24" width="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9l6 6 6-6"/></svg>'

TURNS = [
    ("Why does the sync job drop rows when the API times out?", "Claude: The retry wraps only the first page, so later pages fail silently."),
    ("Add retries with backoff to the sync job", "Claude: Added `withRetry` with 3 attempts and jittered backoff; tests pass."),
    ("Make the backoff cap configurable", "Claude: `SYNC_MAX_BACKOFF_MS` now sets the cap, default 30 s."),
    ("Log each retry with the page cursor", "Claude: Each retry logs `cursor`, `attempt` and the delay at warn level."),
    ("Write a test for a page that fails twice then works", "Claude: `sync.test.ts` covers it with a fake clock; 41 tests pass."),
    ("Is the cursor safe to log? It has a customer id", "Claude: No. I now log a hash of the cursor instead of the raw value."),
    ("Update the runbook for the new env var", "Claude: Added a Retries section to `docs/runbook.md` with the defaults."),
    ("Open a PR with all of this", "Claude: Opened #214, \"Retry failed sync pages with backoff\"."),
]

def esc(s): return html.escape(s)

def row(i, t, s, starred=False, hot=False):
    cls = "row" + (" star" if starred else "") + (" hot" if hot else "")
    star = f'<div class="icon{" on" if starred else ""}">{STAR.format(f="currentColor" if starred else "none")}</div>'
    return f'<div class="{cls}"><div class="txt"><div class="t">{i}. {esc(t)}</div><div class="s">{esc(s)}</div></div>{star}<div class="icon jump">&gt;_</div></div>'

def header(state="Working", cls="", count=8, extra=""):
    return f'''<div class="ptitle"><span>SESSION OUTLINE</span></div>
<div class="head"><div><h1>Retry failed sync pages</h1><div class="meta"><span class="badge {cls}">{state}</span><span>{count} messages · just now</span></div></div><div class="icon">{REFRESH}</div></div>{extra}'''

def tabs(active="m", starred=3):
    return f'<div class="tabs"><div class="{"on" if active=="m" else ""}">{LAYERS}Messages</div><div class="{"on" if active=="s" else ""}">{STAR.format(f="none")}Starred ({starred})</div></div>'

def window(tabs_html, term, side):
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="win">
<div class="bar"><div class="dots"><i></i><i></i><i></i></div>{tabs_html}<span class="ws">harbor · main</span></div>
<div class="main"><div class="term">{term}</div><div class="side">{side}</div></div></div></body></html>'''

TABBAR = '<div class="tab on"><span class="st">✳</span>Retry failed sync pages</div><div class="tab"><span class="st">✳</span>Billing export CSV</div><div class="tab">zsh</div>'

def chat(lines_upto=8, mark=None):
    out = []
    for i, (u, a) in enumerate(TURNS[:lines_upto], 1):
        ut = esc(u)
        if mark == i: ut = ut.replace(esc("Add retries with backoff"), '<span class="hl">Add retries with backoff</span>')
        out.append(f'<div class="u">❯ {ut}</div><div class="a">⏺ <b>{esc(a[8:])}</b></div><div class="m">✻ Worked for {7 + i * 3}s</div><br>')
    return "".join(out)

STARRED = {2, 5, 6}
SAMPLE_SESSION_ROWS = "".join(row(i, t, s, i in STARRED) for i, (t, s) in enumerate(TURNS, 1))

# 1. Messages: every turn at a glance
term1 = chat(4) + '<div class="u">❯ Write a test for a page that fails twice then works</div><div class="a">⏺ <b>Writing <span class="g">sync.test.ts</span> with a fake clock…</b></div><div class="m">✻ Thinking… (14s)</div>'
term1 += '<div class="promptbox">❯ </div><div class="foot"><span>⏵⏵ auto mode on</span><span>Opus</span></div>'
side1 = header() + tabs() + '<div class="filter">Filter messages</div><div class="rows">' + SAMPLE_SESSION_ROWS + '</div>'
(OUT / "messages.html").write_text(window(TABBAR, term1, side1))

# 2. Jump: the row's >_ opened Claude's transcript search on that message
older = "".join(f'<div class="m">❯ {esc(u)}</div><div class="m">⏺ {esc(a[8:])}</div><br>' for u, a in TURNS[:1])
term2 = older + f'<div class="u cur">❯ <span class="hl">Add retries with backoff</span> to the sync job</div><div class="a">⏺ <b>{esc(TURNS[1][1][8:])}</b></div>'
term2 += '<div class="a" style="padding-left:2ch">⎿ <b>src/sync/retry.ts</b> <span class="m">+38</span></div><div class="a" style="padding-left:2ch">⎿ <b>src/sync/job.ts</b> <span class="m">+6 −2</span></div><div class="m">✻ Worked for 13s</div><br>'
term2 += "".join(f'<div class="m">❯ {esc(u)}</div><div class="m">⏺ {esc(a[8:])}</div><br>' for u, a in TURNS[2:4])
term2 += '<div class="search"><span>⌕ Add retries with backoff</span><span>1 of 1 · enter to keep · esc to cancel</span></div>'
note = '<div class="note"><span>⌕</span><span>Searching the transcript for “Add retries with backoff”. Press Enter to keep the match, n for the next one.</span></div>'
rows2 = "".join(row(i, t, s, i in STARRED, hot=(i == 2)) for i, (t, s) in enumerate(TURNS, 1))
side2 = header(state="Finished", cls="idle") + note + tabs() + '<div class="filter">Filter messages</div><div class="rows">' + rows2 + '</div>'
(OUT / "jump.html").write_text(window(TABBAR, term2, side2))

# 3. Starred: this session in order, other sessions grouped
others = '''<div class="coll"><span>Other sessions (3)</span>''' + CHEV + '''</div>
<div class="group">Billing export CSV</div>
<div class="li"><div class="icon on">''' + STAR.format(f="currentColor") + '''</div><div class="txt"><div class="t">Export totals in the account currency</div><div class="s">Claude · 2d ago</div></div></div>
<div class="li cur"><div class="icon on">''' + STAR.format(f="currentColor") + '''</div><div class="txt"><div class="t">Why do refunds show twice?</div><div class="s">You · 3d ago</div></div></div>
<div class="note" style="flex-direction:column;background:#202022;border-color:#2c2c2e;color:#cfcdc9"><span>Resume that session in a terminal:</span><span class="jump" style="background:#151516;padding:7px 9px;border-radius:6px;color:#ecebe8">claude --resume 8f2c1e40-…</span></div>
<div class="group">Onboarding emails</div>
<div class="li"><div class="icon on">''' + STAR.format(f="currentColor") + '''</div><div class="txt"><div class="t">Send the day-3 email only to active users</div><div class="s">You · 1w ago</div></div></div>'''
side3 = header(state="Finished", cls="idle") + tabs("s") + '<div class="rows">' + "".join(row(i, t, s, True) for i, (t, s) in enumerate(TURNS, 1) if i in STARRED) + '</div>' + others
(OUT / "starred.html").write_text(window(TABBAR, chat(8), side3))

# 4. Follows the tab you type in, and lists every Claude tab in the workspace
tablist = '''<div class="coll"><span>Claude tabs in this workspace (3)</span>''' + CHEV + '''</div><div style="margin-top:-6px">
<div class="li cur"><div class="icon">''' + AGENT + '''</div><div class="txt"><div class="t">Billing export CSV</div><div class="s">Working · 14 messages · just now</div></div></div>
<div class="li"><div class="icon">''' + AGENT + '''</div><div class="txt"><div class="t">Retry failed sync pages</div><div class="s">Finished · 8 messages · 6m ago</div></div></div>
<div class="li"><div class="icon">''' + AGENT + '''</div><div class="txt"><div class="t">Onboarding emails</div><div class="s">Needs you · 5 messages · 1h ago</div></div></div></div>'''
BILL = [
    ("Export billing totals as CSV per account", "Claude: Added `/exports/billing.csv` streaming one row per account."),
    ("Use the account currency, not USD", "Claude: Totals now use `account.currency` with minor units."),
    ("Why do refunds show twice?", "Claude: The join counted refund lines once per invoice; fixed."),
    ("Add a header row with the period", "Claude: The first row now holds `period_start` and `period_end`."),
    ("Stream it so big accounts don't time out", "Claude: Working…"),
]
side4 = '''<div class="ptitle"><span>SESSION OUTLINE</span></div><div class="head"><div><h1>Billing export CSV</h1><div class="meta"><span class="badge">Working</span><span>14 messages · just now</span></div></div><div class="icon">''' + REFRESH + '</div></div>' + tablist + tabs(starred=1) + '<div class="rows">' + "".join(row(i + 10, t, s, i == 2) for i, (t, s) in enumerate(BILL)) + '</div>'
TABBAR4 = '<div class="tab"><span class="st">✳</span>Retry failed sync pages</div><div class="tab on"><span class="st">✳</span>Billing export CSV</div><div class="tab"><span class="st">✳</span>Onboarding emails</div>'
term4 = "".join(f'<div class="u">❯ {esc(u)}</div><div class="a">⏺ <b>{esc(a[8:])}</b></div><br>' for u, a in BILL[:4]) + f'<div class="u">❯ {esc(BILL[4][0])}</div><div class="m">✻ Streaming rows with a cursor… (21s)</div>'
term4 += '<div class="promptbox">❯ </div><div class="foot"><span>⏵⏵ auto mode on</span><span>Opus</span></div>'
(OUT / "follow.html").write_text(window(TABBAR4, term4, side4))

# Cover, 16:10: the name, one line, and the whole panel, inside even margins. The panel is
# drawn 1.25x so its rows stay readable where the cover is shown small.
cover = f'''<!doctype html><html><head><meta charset="utf-8"><style>{CSS}
body{{background:#121213}}
.c{{position:absolute;inset:0;display:grid;grid-template-columns:1fr auto;align-items:center;gap:56px;padding:64px 72px}}
.l h1{{font-size:68px;line-height:1.04;font-weight:700;letter-spacing:-.02em;color:#f3f1ec}}
.l h1 em{{font-style:normal;color:#f5c451}}
.l p{{margin-top:24px;font-size:22px;line-height:1.45;color:#a9a6a0;max-width:460px}}
.l .k{{margin-top:34px;display:flex;gap:10px;font-family:'SF Mono',Menlo,monospace;font-size:15px;color:#cfcdc9}}
.l .k span{{border:1px solid #333336;border-radius:7px;padding:8px 12px;background:#1b1b1c}}
.panel{{zoom:1.25;width:400px;border:1px solid #2c2c2e;border-radius:14px;background:#1b1b1c;padding:18px 16px;display:flex;flex-direction:column;gap:14px;font-size:13px;box-shadow:0 24px 60px rgba(0,0,0,.45)}}
</style></head><body><div class="c"><div class="l"><h1>Session<br>Outline <em>★</em></h1>
<p>Every message of the Claude Code session you are working in, in one list. Star what matters, and jump back to it in the terminal.</p>
<div class="k"><span>★ star</span><span>&gt;_ jump</span><span>⌕ filter</span></div></div>
<div class="panel">{header()}{tabs()}<div class="rows">{SAMPLE_SESSION_ROWS}</div></div></div></body></html>'''
(OUT / "cover.html").write_text(cover)
print("ok")
