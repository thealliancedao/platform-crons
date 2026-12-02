# social-board — the nightly collector (Render cron `org-social-board`)

Reads the public Terra Telegram groups with the board's own read-only account, labels new messages, and publishes
the gated build to `tla-core/social-board/public/` (served at theadao.com/social/). The working store (message text and
every label) lives in the private repo `website-adao-core` under `social-board/store/`. Nothing runs on anyone's PC.

What is public and what is not is decided by `publish.py` and documented on the Method page it generates
(theadao.com/social/method.html). Read that page before changing anything here.

## Render service

| Setting | Value |
|---|---|
| Type | Cron Job |
| Name | `org-social-board` |
| Runtime | Python 3.12 |
| Root directory | `social-board` |
| Build command | `pip install -r requirements.txt` |
| Start command | `python run.py` |
| Schedule | `30 3 * * *` (03:30 UTC nightly; Monday's run re-reads the full history) |
| Instance | Starter is enough; the full re-read is the only long run (~1 h) |

Environment (all as secrets):

| Key | What |
|---|---|
| `TG_API_ID`, `TG_API_HASH` | from my.telegram.org, created while logged in as the dedicated account |
| `TG_SESSION` | printed once by `python fetch_telethon.py --login`; it is the login |
| `ANTHROPIC_API_KEY` | labeling (Haiku for posts, Sonnet for replies; see `config.json`) |
| `GITHUB_TOKEN` | fine-grained PAT, **contents: read/write on `website-adao-core` and `tla-core` only**, 1-year expiry |
| `BOARD_PASSPHRASE` | optional; if set, the private board is written encrypted into the store repo as `board.locked.html` |
| `RESCAN_DAYS` | optional, default 30 |
| `FULL_WEEKDAY` | optional, default `0` (Monday UTC); set to empty to never re-read the full history on a schedule |

No other configuration lives in Render. `config.json` (groups, models, what is public) and `context.md` (the context card)
are in this folder and versioned; their hashes appear on the Method page.

## One run, in order (`run.py`)

1. clone the store (private repo, shallow) and load it into a SQLite working copy
2. `fetch_telethon.py` — new messages after each group's last id; the last `RESCAN_DAYS` re-read for edits and deletions
   (Monday: everything); reactions refreshed; Telegram's pacing obeyed
3. `classify.py --skip-replies` then `classify.py --only-replies --model <reply model>` — only messages without a label
   (new ones, and edited ones whose old label was dropped)
4. store written back (only the month files that changed), `last-fetch.json` beside it
5. `build_board.py` → private board (encrypted into the store if `BOARD_PASSPHRASE` is set)
6. `publish.py` → `public/` — the gate inside it refuses the build if a private string or key is found
7. commit + push the store, then clone `tla-core` (sparse, `social-board/public` only), replace the folder, commit + push

A failure at any step before 7 commits nothing. The public "last update" then stops moving, which is the alarm.
`public/data/last-run.json` carries the run log (mode, counts per step, fetch errors per group).

## First run (manual, from the Render dashboard → "Trigger run")

Before it: the maintainer's one-time `export_store.py` output must be in `website-adao-core/social-board/store/`, and the
dedicated account must be a member of every group in `config.json`. Trigger with `--full` is not needed — on the first
run the store's `last_id` per group makes the fetcher read everything newer, and the next Monday re-reads all history and
reconciles it with the imported labels (edits → relabeled + ledger; deletions → ledger, row leaves the public build).

## Manual use (maintainer's machine, optional)

`fetch_telethon.py --login` once to mint `TG_SESSION`. `run.py --local <store dir> --no-fetch --dry-run` runs the whole
chain against a local store without Telegram, the model or a push — the way to check a code change before merging.
`update.py` (export-based ingest) still works for a store on a PC and is how history was built before v3.

## Rules

- Read-only account. It never posts, never DMs, never joins anything not listed in `config.json`.
- The store repo is private and stays private. `tla-core/social-board/public/` is the only public output, produced only
  by `publish.py` after its gate.
- Private strings (`private-strings.txt`) are not in this repo; the gate on Render uses the copy in the store repo if
  present, otherwise the built-in key pattern only — keep the file in the store.
