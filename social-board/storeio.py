"""The durable store: plain, append-friendly files that live in the PRIVATE store repo, and the SQLite working copy
the other scripts use. Nothing here is public; publish.py decides what leaves.

Layout (store_dir):
  messages/<chat>/<YYYY-MM>.jsonl.gz   one line per message: id, date, sender, sender_id, text, reply_to, media, is_bot,
                                       reactions, sha (sha256 of text, first 16 hex), edited (UTC, if ever edited),
                                       deleted (UTC, if Telegram no longer returns it)
  labels/<chat>/<YYYY-MM>.jsonl.gz     one line per labeled message (the labels table)
  ledger/<chat>.jsonl                  one line per edit / deletion seen: at, id, kind, old_sha, new_sha
  manifest.json                        per chat: last_id, n, per-month sha of the file contents, updated_at

A month file is rewritten only when its rows changed (the manifest sha says). A normal night touches the current
month of each active chat and the ledger; nothing else moves, so the repo history stays small and readable.

  python storeio.py load  <store_dir> <board.sqlite>     files → sqlite (fresh)
  python storeio.py dump  <store_dir> <board.sqlite>     sqlite → files (only changed months)
"""
import os, sys, json, gzip, sqlite3, hashlib, datetime

MSG_COLS = ['id', 'date', 'sender', 'sender_id', 'text', 'reply_to', 'media', 'is_bot', 'reactions', 'sha', 'edited', 'deleted']
LAB_COLS = ['id', 'kind', 'tone', 'stance', 'targets', 'topics', 'summary', 'notable', 'model', 'labeled_at', 'stances', 'to_parent', 'addresses', 'moves']

SCHEMA_EXTRA = """
CREATE TABLE IF NOT EXISTS messages (
  chat TEXT NOT NULL, id INTEGER NOT NULL, sender TEXT, date TEXT, text TEXT,
  reply_to INTEGER, media INTEGER DEFAULT 0, is_bot INTEGER DEFAULT 0, reactions TEXT,
  PRIMARY KEY (chat, id));
CREATE INDEX IF NOT EXISTS idx_msg_date ON messages(date);
CREATE INDEX IF NOT EXISTS idx_msg_sender ON messages(sender);
CREATE TABLE IF NOT EXISTS labels (
  chat TEXT NOT NULL, id INTEGER NOT NULL,
  kind TEXT, tone TEXT, stance TEXT, targets TEXT, topics TEXT, summary TEXT,
  notable INTEGER DEFAULT 0, model TEXT, labeled_at TEXT, stances TEXT, to_parent TEXT, addresses TEXT, moves TEXT,
  PRIMARY KEY (chat, id));
CREATE TABLE IF NOT EXISTS imports (file TEXT PRIMARY KEY, chat TEXT, n INTEGER, imported_at TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(text, content='messages', content_rowid='rowid');
CREATE TRIGGER IF NOT EXISTS fts_ai AFTER INSERT ON messages BEGIN INSERT INTO fts(rowid, text) VALUES (new.rowid, new.text); END;
CREATE TABLE IF NOT EXISTS ledger (chat TEXT, id INTEGER, at TEXT, kind TEXT, old_sha TEXT, new_sha TEXT);
"""

def sha(text): return hashlib.sha256((text or '').encode('utf-8')).hexdigest()[:16]

def now(): return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

def ensure_columns(con):
    con.executescript(SCHEMA_EXTRA)
    have = {r[1] for r in con.execute("PRAGMA table_info(messages)")}
    for col, typ in (('sender_id', 'INTEGER'), ('sha', 'TEXT'), ('edited', 'TEXT'), ('deleted', 'TEXT')):
        if col not in have: con.execute(f"ALTER TABLE messages ADD COLUMN {col} {typ}")
    con.execute("UPDATE messages SET sha=NULL WHERE sha=''")
    missing = con.execute("SELECT rowid, text FROM messages WHERE sha IS NULL").fetchall()
    if missing:
        con.executemany("UPDATE messages SET sha=? WHERE rowid=?", [(sha(t), r) for r, t in missing])
    con.commit()

def _rows_sha(lines):
    h = hashlib.sha256()
    for l in lines: h.update(l.encode('utf-8')); h.update(b'\n')
    return h.hexdigest()[:16]

def _read_jsonl(path):
    if not os.path.exists(path): return []
    with gzip.open(path, 'rt', encoding='utf-8') as f: return [json.loads(l) for l in f if l.strip()]

def _write_jsonl(path, lines):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with gzip.open(tmp, 'wt', encoding='utf-8', compresslevel=6) as f:
        for l in lines: f.write(l); f.write('\n')
    os.replace(tmp, path)

def load(store_dir, db_path, chats=None):
    """Files → a fresh SQLite working copy (the old file is replaced)."""
    if os.path.exists(db_path): os.remove(db_path)
    con = sqlite3.connect(db_path); con.executescript(SCHEMA_EXTRA); ensure_columns(con)
    n = 0
    mroot = os.path.join(store_dir, 'messages')
    for chat in sorted(os.listdir(mroot)) if os.path.isdir(mroot) else []:
        if chats and chat not in chats: continue
        for f in sorted(os.listdir(os.path.join(mroot, chat))):
            if not f.endswith('.jsonl.gz'): continue
            rows = _read_jsonl(os.path.join(mroot, chat, f))
            con.executemany("INSERT OR REPLACE INTO messages(chat,id,sender,date,text,reply_to,media,is_bot,reactions,sender_id,sha,edited,deleted) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [(chat, r['id'], r.get('sender'), r.get('date'), r.get('text') or '', r.get('reply_to'), r.get('media') or 0, r.get('is_bot') or 0,
                  r.get('reactions'), r.get('sender_id'), r.get('sha') or sha(r.get('text')), r.get('edited'), r.get('deleted')) for r in rows])
            n += len(rows)
        lroot = os.path.join(store_dir, 'labels', chat)
        for f in sorted(os.listdir(lroot)) if os.path.isdir(lroot) else []:
            rows = _read_jsonl(os.path.join(lroot, f))
            con.executemany("INSERT OR REPLACE INTO labels(chat,id,kind,tone,stance,targets,topics,summary,notable,model,labeled_at,stances,to_parent,addresses,moves) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [(chat, r['id'], r.get('kind'), r.get('tone'), r.get('stance'), r.get('targets'), r.get('topics'), r.get('summary'), r.get('notable') or 0,
                  r.get('model'), r.get('labeled_at'), r.get('stances'), r.get('to_parent'), r.get('addresses'), r.get('moves')) for r in rows])
        lp = os.path.join(store_dir, 'ledger', chat + '.jsonl')
        if os.path.exists(lp):
            with open(lp, encoding='utf-8') as f:
                con.executemany("INSERT INTO ledger(chat,id,at,kind,old_sha,new_sha) VALUES(?,?,?,?,?,?)",
                    [(chat, r['id'], r['at'], r['kind'], r.get('old_sha'), r.get('new_sha')) for r in (json.loads(l) for l in f if l.strip())])
    con.commit(); con.close()
    return n

def dump(store_dir, db_path):
    """SQLite → files. Only months whose contents changed are rewritten; the manifest records every month's sha."""
    con = sqlite3.connect(db_path); ensure_columns(con)
    mpath = os.path.join(store_dir, 'manifest.json')
    man = json.load(open(mpath)) if os.path.exists(mpath) else {'schema': 1, 'chats': {}}
    changed = []
    for (chat,) in con.execute("SELECT DISTINCT chat FROM messages ORDER BY chat"):
        cm = man['chats'].setdefault(chat, {'months': {}, 'label_months': {}})
        months = [r[0] for r in con.execute("SELECT DISTINCT substr(date,1,7) FROM messages WHERE chat=? ORDER BY 1", (chat,))]
        for mo in months:
            rows = con.execute(f"SELECT {','.join(MSG_COLS)} FROM messages WHERE chat=? AND substr(date,1,7)=? ORDER BY id", (chat, mo)).fetchall()
            lines = [json.dumps({k: v for k, v in zip(MSG_COLS, r) if v is not None and v != 0 or k in ('id', 'date', 'text')}, ensure_ascii=False, separators=(',', ':')) for r in rows]
            h = _rows_sha(lines)
            if cm['months'].get(mo, {}).get('sha') != h:
                _write_jsonl(os.path.join(store_dir, 'messages', chat, mo + '.jsonl.gz'), lines)
                cm['months'][mo] = {'n': len(rows), 'sha': h}; changed.append(f"{chat}/{mo}")
        lmonths = [r[0] for r in con.execute("SELECT DISTINCT substr(m.date,1,7) FROM labels l JOIN messages m ON m.chat=l.chat AND m.id=l.id WHERE l.chat=? ORDER BY 1", (chat,))]
        for mo in lmonths:
            rows = con.execute(f"SELECT {','.join('l.' + c for c in LAB_COLS)} FROM labels l JOIN messages m ON m.chat=l.chat AND m.id=l.id WHERE l.chat=? AND substr(m.date,1,7)=? ORDER BY l.id", (chat, mo)).fetchall()
            lines = [json.dumps({k: v for k, v in zip(LAB_COLS, r) if v is not None and v != 0 or k == 'id'}, ensure_ascii=False, separators=(',', ':')) for r in rows]
            h = _rows_sha(lines)
            if cm['label_months'].get(mo, {}).get('sha') != h:
                _write_jsonl(os.path.join(store_dir, 'labels', chat, mo + '.jsonl.gz'), lines)
                cm['label_months'][mo] = {'n': len(rows), 'sha': h}; changed.append(f"labels/{chat}/{mo}")
        led = con.execute("SELECT id,at,kind,old_sha,new_sha FROM ledger WHERE chat=? ORDER BY at, id", (chat,)).fetchall()
        if led:
            lp = os.path.join(store_dir, 'ledger', chat + '.jsonl'); os.makedirs(os.path.dirname(lp), exist_ok=True)
            txt = ''.join(json.dumps({'id': i, 'at': a, 'kind': k, 'old_sha': o, 'new_sha': nw}, separators=(',', ':')) + '\n' for i, a, k, o, nw in led)
            if not os.path.exists(lp) or open(lp, encoding='utf-8').read() != txt:
                open(lp, 'w', encoding='utf-8').write(txt); changed.append(f"ledger/{chat}")
        last, n, lab = con.execute("SELECT MAX(id), COUNT(*), (SELECT COUNT(*) FROM labels WHERE chat=?) FROM messages WHERE chat=?", (chat, chat)).fetchone()
        cm.update({'last_id': last, 'n': n, 'labeled': lab, 'first': con.execute("SELECT MIN(date) FROM messages WHERE chat=?", (chat,)).fetchone()[0],
                   'last': con.execute("SELECT MAX(date) FROM messages WHERE chat=? AND deleted IS NULL", (chat,)).fetchone()[0]})
    man['updated_at'] = now()
    os.makedirs(store_dir, exist_ok=True)
    json.dump(man, open(mpath, 'w', encoding='utf-8'), indent=1)
    con.close()
    return changed

if __name__ == '__main__':
    if len(sys.argv) < 4 or sys.argv[1] not in ('load', 'dump'): raise SystemExit(__doc__)
    if sys.argv[1] == 'load': print('loaded', load(sys.argv[2], sys.argv[3]), 'messages')
    else:
        ch = dump(sys.argv[2], sys.argv[3]); print('wrote', len(ch), 'file(s):', ', '.join(ch[:12]) + (' …' if len(ch) > 12 else ''))
