"""Read the public groups with the board's own dedicated Telegram account (v3). Read-only: this never sends anything.

Env (Render secrets, or a shell for the one-time login):
  TG_API_ID, TG_API_HASH     from my.telegram.org, created while logged in as the dedicated account
  TG_SESSION                 the string session printed by --login (it IS the login — a secret, never a file in a repo)

  python fetch_telethon.py --login                 one-time: asks api id/hash, the account's phone (+888…), the code; prints TG_SESSION
  python fetch_telethon.py                         new messages since the store's last id, per chat in config.json
  python fetch_telethon.py --rescan-days 30        also re-read the last 30 days and record edits / deletions (the nightly default)
  python fetch_telethon.py --full                  re-read every group from its first message (the first run; weekly)
  python fetch_telethon.py --chat eris             one group only
  python fetch_telethon.py --dry-run               count what would change, write nothing

What it records, per message: id, date (UTC), sender display name + sender id, text, reply-to id, media flag, reactions
(emoji + count), sha of the text. An edit: text/sha updated, `edited` set, the old label dropped so it is re-labeled,
a ledger line {edited, old_sha, new_sha}. A deletion (an id we hold that Telegram no longer returns inside a re-read
window): `deleted` set, label kept but the row leaves the public build, a ledger line. Nothing is ever removed from the store.

Telegram's own pacing (FloodWait) is obeyed by sleeping; a full re-read of ~350k messages takes about an hour.
"""
import os, sys, json, sqlite3, asyncio, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8'))
DB = os.path.join(HERE, CFG.get('db', 'board.sqlite'))
ARGS = sys.argv[1:]
def opt(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS and ARGS.index(name) + 1 < len(ARGS) else default

def tme_to_entity(tme):
    part = tme.rstrip('/').split('t.me/')[-1]
    if part.startswith('c/'): return int('-100' + part.split('/')[1])
    return part.split('/')[0]

def sender_name(m):
    s = m.sender
    if s is None: return str(m.sender_id or '')
    name = ((getattr(s, 'first_name', '') or '') + ' ' + (getattr(s, 'last_name', '') or '')).strip()
    return name or getattr(s, 'title', None) or getattr(s, 'username', None) or str(m.sender_id)

def reactions_of(m):
    r = getattr(m, 'reactions', None)
    if not r or not getattr(r, 'results', None): return None
    out = []
    for rc in r.results:
        e = getattr(rc.reaction, 'emoticon', None) or ('custom:' + str(getattr(rc.reaction, 'document_id', '')))
        out.append({'e': e, 'n': rc.count, 'who': []})
    return json.dumps(out, ensure_ascii=False) if out else None

async def login():
    from telethon import TelegramClient
    from telethon.sessions import StringSession
    api_id = int(os.environ.get('TG_API_ID') or input('api_id: ').strip())
    api_hash = os.environ.get('TG_API_HASH') or input('api_hash: ').strip()
    async with TelegramClient(StringSession(), api_id, api_hash) as client:
        me = await client.get_me()
        print(f"\nlogged in as: {me.first_name or ''} {me.last_name or ''} (@{me.username}) id {me.id}")
        print("\nTG_SESSION=" + client.session.save())
        print("\nPaste that into Render as the secret TG_SESSION, then close this window. Nothing was written to disk.")

async def run():
    from telethon import TelegramClient
    from telethon.sessions import StringSession
    sys.path.insert(0, HERE); from storeio import ensure_columns, sha, now
    from ingest import is_bot
    api_id = int(os.environ['TG_API_ID']); api_hash = os.environ['TG_API_HASH']; session = os.environ['TG_SESSION']
    dry = '--dry-run' in ARGS; only = opt('--chat'); full = '--full' in ARGS
    rescan_days = int(opt('--rescan-days', 0) or 0)
    con = sqlite3.connect(DB); ensure_columns(con)
    report = {'at': now(), 'mode': 'full' if full else (f'rescan {rescan_days}d' if rescan_days else 'new only'), 'chats': {}}
    client = TelegramClient(StringSession(session), api_id, api_hash, flood_sleep_threshold=24 * 3600)
    async with client:
        me = await client.get_me()
        print(f"account: {me.first_name or ''} (@{me.username}) — read-only")
        for key, c in CFG['chats'].items():
            if only and key != only: continue
            try: entity = await client.get_entity(tme_to_entity(c['tme']))
            except Exception as e:
                print(f"{key:8s} cannot open {c['tme']}: {e}"); report['chats'][key] = {'error': str(e)}; continue
            last = con.execute("SELECT MAX(id) FROM messages WHERE chat=?", (key,)).fetchone()[0] or 0
            st = {'new': 0, 'edited': 0, 'deleted': 0, 'reactions_changed': 0, 'seen': 0, 'last_id_before': last}
            # --- window: everything (full), the last N days (rescan), or just after the last id (new only)
            if full: kw = {'min_id': 0}
            elif rescan_days:
                since = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=rescan_days)
                kw = {'offset_date': since}
            else: kw = {'min_id': last}
            seen_ids = set(); lo_seen = None
            async for m in client.iter_messages(entity, reverse=True, **kw):
                if not m.id or (not m.message and not m.media): continue
                st['seen'] += 1; seen_ids.add(m.id); lo_seen = m.id if lo_seen is None else min(lo_seen, m.id)
                text = m.message or ''; h = sha(text)
                date = m.date.astimezone(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
                rx = reactions_of(m)
                row = con.execute("SELECT text, sha, reactions, deleted FROM messages WHERE chat=? AND id=?", (key, m.id)).fetchone()
                if row is None:
                    st['new'] += 1
                    if not dry:
                        con.execute("INSERT INTO messages(chat,id,sender,sender_id,date,text,reply_to,media,is_bot,reactions,sha) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                                    (key, m.id, sender_name(m), m.sender_id, date, text, m.reply_to_msg_id, 1 if m.media else 0, is_bot(sender_name(m), text), rx, h))
                    continue
                old_text, old_sha, old_rx, was_deleted = row
                if (old_sha or sha(old_text)) != h:
                    st['edited'] += 1
                    if not dry:
                        ed = (m.edit_date or m.date).astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                        con.execute("UPDATE messages SET text=?, sha=?, edited=?, reactions=?, deleted=NULL WHERE chat=? AND id=?", (text, h, ed, rx, key, m.id))
                        con.execute("DELETE FROM labels WHERE chat=? AND id=?", (key, m.id))
                        con.execute("INSERT INTO ledger(chat,id,at,kind,old_sha,new_sha) VALUES(?,?,?,?,?,?)", (key, m.id, now(), 'edited', old_sha or sha(old_text), h))
                elif rx != old_rx:
                    st['reactions_changed'] += 1
                    if not dry: con.execute("UPDATE messages SET reactions=? WHERE chat=? AND id=?", (rx, key, m.id))
                if was_deleted and not dry: con.execute("UPDATE messages SET deleted=NULL WHERE chat=? AND id=?", (key, m.id))
            # --- deletions: ids we hold inside the re-read window that Telegram did not return
            if (full or rescan_days) and st['seen'] and lo_seen is not None:
                hi = max(seen_ids)
                for (mid, old_sha) in con.execute("SELECT id, sha FROM messages WHERE chat=? AND id BETWEEN ? AND ? AND deleted IS NULL AND id>0", (key, lo_seen, hi)).fetchall():
                    if mid not in seen_ids:
                        st['deleted'] += 1
                        if not dry:
                            con.execute("UPDATE messages SET deleted=? WHERE chat=? AND id=?", (now(), key, mid))
                            con.execute("INSERT INTO ledger(chat,id,at,kind,old_sha,new_sha) VALUES(?,?,?,?,?,?)", (key, mid, now(), 'deleted', old_sha, None))
            if not dry:
                con.execute("INSERT OR REPLACE INTO imports VALUES(?,?,?,datetime('now'))", (f"telegram:{key}:{report['at']}", key, st['new']))
                con.commit()
            st['last_id_after'] = con.execute("SELECT MAX(id) FROM messages WHERE chat=?", (key,)).fetchone()[0] or 0
            report['chats'][key] = st
            print(f"{key:8s} seen {st['seen']:7,d}  new {st['new']:6,d}  edited {st['edited']:4d}  deleted {st['deleted']:4d}  reactions {st['reactions_changed']:5d}")
    con.close()
    json.dump(report, open(os.path.join(HERE, 'fetch-report.json'), 'w'), indent=1)
    print("done." + (" (dry run — nothing written)" if dry else " Next: classify.py --skip-replies; classify.py --only-replies --model <reply model>; build_board.py; publish.py"))

if __name__ == '__main__':
    if '--login' in ARGS: asyncio.run(login())
    else:
        for v in ('TG_API_ID', 'TG_API_HASH', 'TG_SESSION'):
            if not os.environ.get(v): raise SystemExit(f"{v} is not set (see --login)")
        asyncio.run(run())
