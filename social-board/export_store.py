"""ONE-TIME, on the maintainer's PC: turn the local board.sqlite (all history, all labels) into the v3 store files.

  python export_store.py                 → ./store/   (messages/, labels/, manifest.json)
  python export_store.py D:\\somewhere      → that folder

Then put the folder's contents into the PRIVATE store repo at social-board/store/ (website-adao-core) — zip it and hand
it over, or commit it with git. The first Render run reads it, re-reads every group with the dedicated account, and
keeps every label whose message text still matches (differences land in the ledger). Nothing else from this PC is used.

The export holds the TEXT of the public groups and every private label (tone, stance, reply moves). It belongs only in the
private repo. Never in tla-core, never on the site.
"""
import os, sys, sqlite3
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import json, storeio
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8'))
DB = os.path.join(HERE, CFG.get('db', 'board.sqlite'))
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'store'))
con = sqlite3.connect(DB); storeio.ensure_columns(con)
n, l = con.execute("SELECT COUNT(*), (SELECT COUNT(*) FROM labels) FROM messages").fetchone(); con.close()
changed = storeio.dump(out, DB)
size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(out) for f in fs) / 1e6
print(f"wrote {len(changed)} files → {out}  ({n:,} messages, {l:,} labels, {size:.0f} MB)")
print("Next: zip that folder and hand it over, or commit its contents to the private store repo at social-board/store/")
