"""The nightly job (Render cron `org-social-board`). Stateless: everything it needs is cloned at the start and committed at the end.

  python run.py                 nightly: read new messages + re-read the last RESCAN_DAYS, label new, build, publish, commit
  python run.py --full          re-read every group from the beginning (first run; also every FULL_WEEKDAY)
  python run.py --no-label      skip the model (ingest + build only; the public build then shows unlabeled rows as missing)
  python run.py --dry-run       do everything except commit (and tell the fetcher not to write)
  python run.py --local <dir>   use <dir> as the store instead of cloning the store repo (for testing on a machine)
  python run.py --no-fetch      skip Telegram (after an export was ingested by hand, or to re-publish)

Env (Render secrets):
  TG_API_ID TG_API_HASH TG_SESSION      the dedicated read-only Telegram account (fetch_telethon.py --login)
  ANTHROPIC_API_KEY                     labeling
  GITHUB_TOKEN                          fine-grained: contents read/write on the STORE and PUBLIC repos only
  STORE_REPO   default thealliancedao/website-adao-core   STORE_PATH  default social-board/store     (private: text + all labels)
  PUBLIC_REPO  default thealliancedao/tla-core            PUBLIC_PATH default social-board/public    (public: the gated build)
  BOARD_PASSPHRASE                      optional: if set, the private board is written encrypted into the store repo
  RESCAN_DAYS  default 30   FULL_WEEKDAY default 0 (Monday, UTC)   WORKDIR default ./work

Order: clone → load store → fetch → label → dump store → build private board → publish public → gate → commit store → commit public.
Any failure before the commits leaves both repos untouched; the public "last update" then goes stale, which is the alarm.
"""
import os, sys, json, subprocess, shutil, datetime, sqlite3, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8'))
PUB = CFG.get('publish', {})
ARGS = sys.argv[1:]
def opt(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS and ARGS.index(name) + 1 < len(ARGS) else default
ENV = os.environ
WORK = os.path.abspath(ENV.get('WORKDIR', os.path.join(HERE, 'work')))
STORE_REPO = ENV.get('STORE_REPO', 'thealliancedao/website-adao-core'); STORE_PATH = ENV.get('STORE_PATH', 'social-board/store').strip('/')
PUBLIC_REPO = ENV.get('PUBLIC_REPO', 'thealliancedao/tla-core'); PUBLIC_PATH = ENV.get('PUBLIC_PATH', PUB.get('repo_path', 'social-board').strip('/') + '/public').strip('/')
DRY = '--dry-run' in ARGS
T0 = time.time()
def log(msg): print(f"[{time.time() - T0:6.0f}s] {msg}", flush=True)

def sh(cmd, cwd=None, env=None, check=True, quiet=False):
    r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=quiet, text=True)
    if check and r.returncode != 0:
        if quiet: print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit(f"step failed ({' '.join(cmd[:3])} …) — nothing was committed")
    return r

def py(script, *args, env=None):
    log(f"python {script} {' '.join(args)}")
    sh([sys.executable, '-I', os.path.join(HERE, script), *args], cwd=HERE, env=env)

def git_auth_env():
    e = dict(os.environ)
    tok = ENV.get('GITHUB_TOKEN')
    if tok:  # token travels in a header, never in a URL or a log line
        e['GIT_CONFIG_COUNT'] = '1'; e['GIT_CONFIG_KEY_0'] = 'http.https://github.com/.extraheader'
        e['GIT_CONFIG_VALUE_0'] = 'AUTHORIZATION: basic ' + __import__('base64').b64encode(f'x-access-token:{tok}'.encode()).decode()
    e['GIT_TERMINAL_PROMPT'] = '0'
    return e

def clone(repo, dest, sparse_path=None):
    if os.path.isdir(dest): shutil.rmtree(dest)
    e = git_auth_env(); url = f"https://github.com/{repo}.git"
    if sparse_path:
        sh(['git', 'clone', '--depth', '1', '--filter=blob:none', '--sparse', url, dest], env=e, quiet=True)
        sh(['git', '-C', dest, 'sparse-checkout', 'set', sparse_path], env=e, quiet=True)
    else:
        sh(['git', 'clone', '--depth', '1', url, dest], env=e, quiet=True)
    sh(['git', '-C', dest, 'config', 'user.name', 'social-board-bot'], quiet=True)
    sh(['git', '-C', dest, 'config', 'user.email', 'social-board-bot@users.noreply.github.com'], quiet=True)
    return dest

def commit(dest, path, msg):
    e = git_auth_env()
    sh(['git', '-C', dest, 'add', '-A', '--', path], env=e, quiet=True)
    r = sh(['git', '-C', dest, 'commit', '-q', '-m', msg], env=e, check=False, quiet=True)
    if r.returncode != 0: log(f"  {dest}: nothing to commit"); return False
    if DRY: log(f"  {dest}: DRY RUN — commit made locally, not pushed"); return True
    for attempt in range(3):
        if sh(['git', '-C', dest, 'push', '-q'], env=e, check=False, quiet=True).returncode == 0: return True
        sh(['git', '-C', dest, 'pull', '-q', '--rebase'], env=e, check=False, quiet=True); time.sleep(3)
    raise SystemExit(f"git push failed three times for {dest}")

def main():
    import storeio
    os.makedirs(WORK, exist_ok=True)
    today = datetime.datetime.now(datetime.timezone.utc)
    full = '--full' in ARGS or (ENV.get('FULL_WEEKDAY') != '' and today.weekday() == int(ENV.get('FULL_WEEKDAY', '0')) and '--nightly-only' not in ARGS)
    rescan = ENV.get('RESCAN_DAYS', str(PUB.get('collector', {}).get('rescan_days', 30)))
    db = os.path.join(HERE, CFG.get('db', 'board.sqlite'))
    run_log = {'started': today.strftime('%Y-%m-%dT%H:%M:%SZ'), 'mode': 'full' if full else f'nightly (rescan {rescan}d)', 'steps': []}

    # 1. store
    local = opt('--local')
    if local: store_dir = os.path.abspath(local); log(f"store: local {store_dir}")
    else:
        store_root = clone(STORE_REPO, os.path.join(WORK, 'store-repo')); store_dir = os.path.join(store_root, STORE_PATH); log(f"store: {STORE_REPO}/{STORE_PATH}")
    n = storeio.load(store_dir, db); log(f"loaded {n:,} messages into the working copy"); run_log['steps'].append({'load': n})
    ps = os.path.join(store_dir, 'private-strings.txt')          # the gate's list lives in the PRIVATE store, never in the code repo
    if os.path.exists(ps): shutil.copy(ps, os.path.join(HERE, 'private-strings.txt')); log("gate: private-strings.txt taken from the store")
    else: log("gate: no private-strings.txt in the store — only the key pattern will be checked")

    # 2. fetch
    fargs = ['--full'] if full else ['--rescan-days', rescan]
    if DRY: fargs.append('--dry-run')
    if '--no-fetch' in ARGS: log("fetch skipped (--no-fetch)"); rep = {}
    else:
        py('fetch_telethon.py', *fargs)
        rep = json.load(open(os.path.join(HERE, 'fetch-report.json'))) if os.path.exists(os.path.join(HERE, 'fetch-report.json')) else {}
    tot = {k: sum(c.get(k, 0) for c in rep.get('chats', {}).values() if isinstance(c, dict)) for k in ('new', 'edited', 'deleted', 'reactions_changed')}
    errs = {k: c['error'] for k, c in rep.get('chats', {}).items() if 'error' in c}
    run_log['steps'].append({'fetch': tot, 'errors': errs}); log(f"fetch: {tot}" + (f"  errors: {errs}" if errs else ''))

    # 3. label (only what is new or re-opened by an edit)
    if '--no-label' not in ARGS and not DRY:
        if not ENV.get('ANTHROPIC_API_KEY'): raise SystemExit("ANTHROPIC_API_KEY not set — refusing to publish a build with unlabeled rows")
        py('classify.py', '--skip-replies')
        py('classify.py', '--only-replies', '--model', CFG.get('reply_model', 'claude-sonnet-5-5'))
    con = sqlite3.connect(db)
    run_log['steps'].append({'labeled_total': con.execute("SELECT COUNT(*) FROM labels").fetchone()[0], 'messages_total': con.execute("SELECT COUNT(*) FROM messages").fetchone()[0]}); con.close()

    # 4. store back
    changed = storeio.dump(store_dir, db); log(f"store: {len(changed)} file(s) changed"); run_log['steps'].append({'store_files_changed': len(changed)})
    if os.path.exists(os.path.join(HERE, 'fetch-report.json')): shutil.copy(os.path.join(HERE, 'fetch-report.json'), os.path.join(store_dir, 'last-fetch.json'))

    # 5. private board → encrypted into the store (optional)
    py('build_board.py')
    if ENV.get('BOARD_PASSPHRASE'):
        py('encrypt_board.py'); shutil.copy(os.path.join(HERE, 'board.locked.html'), os.path.join(store_dir, 'board.locked.html')); log("private board: encrypted copy in the store")

    # 6. public build + gate (publish.py refuses on private strings; make_public_repo is not needed — the code lives in its own repo)
    py('publish.py')
    out = os.path.join(HERE, PUB.get('out_dir', 'public'))
    run_log['finished'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); run_log['ok'] = True
    json.dump(run_log, open(os.path.join(out, 'data', 'last-run.json'), 'w'), indent=1)

    # 7. commits — store first (so a public build never refers to a store state that was not saved), then public
    stamp = today.strftime('%Y-%m-%d'); summary = f"new {tot.get('new', 0):,} · edited {tot.get('edited', 0):,} · deleted {tot.get('deleted', 0):,}"
    if not local: commit(store_root, STORE_PATH, f"social-board store {stamp} ({summary})")
    pub_root = clone(PUBLIC_REPO, os.path.join(WORK, 'public-repo'), sparse_path=PUBLIC_PATH)
    dst = os.path.join(pub_root, PUBLIC_PATH)
    if os.path.isdir(dst): shutil.rmtree(dst)
    shutil.copytree(out, dst)
    commit(pub_root, PUBLIC_PATH, f"social-board: {'full re-read' if full else 'nightly'} {stamp} ({summary})")
    log(f"done — {summary}")

if __name__ == '__main__':
    main()
