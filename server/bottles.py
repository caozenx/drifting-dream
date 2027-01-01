#!/usr/bin/env python3
"""河上的来往：漂流瓶（一串音）、纸船里的信、回信，还有此刻谁在河上。数据都在 river.db（SQLite）。
认人：浏览器自己抽一张随机“船票”，放在 Authorization: Boat … 里；这里只存它的散列，不知道是谁，也不存来访地址。
GET  …/api/bottle|letter   随手捞几只（没人捞过的先来）
POST …/api/bottle {"n":[[音,毫秒],…]}   POST …/api/letter {"t":信,"n":署名,"p":第几处}   → {"i":编号}
     竹筒随时能放，一人留十只在漂，多了自动撤掉自己最早放的；信最多三封在漂，再放就是 403 {"e":"three"}；422 {"e":"word"|"link","f":"t"|"n"} 是不收的话
POST …/api/pick   {"i":编号}  捞起来了
POST …/api/reply  {"i":编号,"t":信,"n":署名}  捞到的人回一封，每只一次
GET  …/api/mail → {"m":[回信…],"f":还在漂的}   POST …/api/mail {"r":[编号…]}  看过了
POST …/api/river  {"i":随机号,"g":0|1} → {"w":有没有人作伴,"y":对方为你亮过几次灯,"c":另外还有几只船}，只在内存里
POST …/api/room   {"c":同游号,"i":随机号,"q":听到第几件,"p":[位置…]|null,"e":[[什么,值,毫秒]…],"w":[时辰,季节,天气]} → 同伴的船和他们弹的音，只在内存里
在服务器上看信、撤信（要带上 STATE_DIRECTORY）：python3 bottles.py list [词]；python3 bottles.py drop 编号"""
import hashlib, json, os, random, re, secrets, sqlite3, sys, threading, time, unicodedata
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LETTERS = os.environ.get('LETTERS') == '1'  # 写信默认关着：不收也不发，旧信留在库里
PORT = int(os.environ.get('PORT', 8097)); FILE = os.path.join(os.environ.get('STATE_DIRECTORY', '.'), 'bottles.jsonl')
ORIGIN = set(os.environ.get('ORIGIN', '').split()); KEEP = 20000; THREE = 3; TEN = 10
lock = threading.Lock(); used = defaultdict(deque)

here = {}; polls = defaultdict(deque)
def river(i, glow, now):
    """两两作伴：谁走了，另一个就再等下一位"""
    for k in [k for k, v in here.items() if now - v['t'] > 45]:
        m = here.pop(k).get('m')
        if m in here: here[m]['m'] = None
    me = here.get(i)
    if not me:
        if len(here) >= 2000: return {'w': 0, 'y': 0, 'c': len(here)}
        me = here[i] = {'t': now, 'm': None, 'y': 0, 'g': 0.0}
    me['t'] = now
    if not me['m']:
        free = [k for k, v in here.items() if k != i and not v['m']]
        if free: k = random.choice(free); me['m'] = k; here[k]['m'] = i
    if glow and me['m'] and now - me['g'] > 0.8: me['g'] = now; here[me['m']]['y'] += 1
    return {'w': 1 if me['m'] else 0, 'y': me['y'], 'c': len(here) - 1}

rooms = {}
def nums(v, n, lo, hi): return isinstance(v, list) and len(v) == n and all(type(x) in (int, float) and lo <= x <= hi for x in v)
def room(q, now):
    """同游：最多四只船一队。二十秒没消息就当离开，人散了房间也没了"""
    for k in [k for k, r in rooms.items() if now - r['t'] > 25]: del rooms[k]
    c, i, r = q['c'], q['i'], rooms.get(q['c'])
    if q.get('x') == 1:
        if r: r['m'].pop(i, None)
        return 200, {}
    if not r:
        if len(rooms) >= 500: return 409, {}
        r = rooms[c] = {'t': now, 'm': {}, 'e': deque(maxlen=200), 'q': 0, 'n': 0}
    M = r['m']; r['t'] = now
    for k in [k for k, v in M.items() if now - v['t'] > 20]: del M[k]
    if i not in M:
        if len(M) >= 4: return 409, {}
        r['n'] += 1; M[i] = {'n': r['n'], 'p': None, 'w': None}
    me = M[i]; me['t'] = now; p, w = q.get('p'), q.get('w')
    me['p'] = p if nums(p, 5, -10000, 10000) else None; me['w'] = w if nums(w, 3, -2, 30) else None
    for e in (q.get('e') if isinstance(q.get('e'), list) else [])[:40]:
        if nums(e, 3, 0, 1e8): r['q'] += 1; r['e'].append((r['q'], me['n'], e[0], e[1], e[2]))
    since = q.get('q') if type(q.get('q')) is int else -1; lead = min(M.values(), key=lambda v: v['n'])
    return 200, {'n': me['n'], 'l': lead['n'], 'w': lead['w'], 'q': r['q'], 'm': [[v['n'], *v['p']] for k, v in M.items() if k != i and v['p']], 'e': [list(x[1:]) for x in r['e'] if x[0] > since and x[1] != me['n']] if since >= 0 else []}
def often(who, now, most=90):
    d = polls[who]
    while d and now - d[0] > 60: d.popleft()
    if len(polls) > 5000:
        for k in [k for k, q in polls.items() if not q or now - q[-1] > 60]: del polls[k]
    if len(d) >= most: return False
    d.append(now); return True

def clean(n):
    """只收 4–48 个音；音高 -5…30（五声音级）或 100…159（十二律），间隔 0…4000 毫秒，合计不过 60 秒"""
    if not isinstance(n, list) or not 4 <= len(n) <= 48: return None
    out = []
    for q in n:
        if not isinstance(q, list) or len(q) != 2 or any(type(v) is not int for v in q): return None
        if not ((-5 <= q[0] <= 30 or 100 <= q[0] <= 159) and 0 <= q[1] <= 4000): return None
        out.append([q[0], q[1]])
    return out if sum(q[1] for q in out) <= 60000 else None

def allow(what, who, most, everyone, now, span=3600):
    """每个来处、所有人合起来，一小时各不过多少次"""
    a, b = used[what, who], used[what, '']
    for d in (a, b):
        while d and now - d[0] > span: d.popleft()
    if len(used) > 8000:
        for k in [k for k, d in used.items() if not d or now - d[-1] > span]: del used[k]
    if len(a) >= most or len(b) >= everyone: return False
    a.append(now); b.append(now); return True

# —— 纸船里的信 ——
def words():
    sec, W = None, {'zh': [], 'en': [], 'ok': [], 'trad': []}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'words.txt'), encoding='utf-8') as f:
        for l in f:
            l = l.strip()
            if l.startswith('[') and l.endswith(']'): sec = l[1:-1]
            elif l and not l.startswith('#') and sec in W: W[sec] += l.lower().split()
    return W
W = words(); TRAD = str.maketrans({p[0]: p[1] for p in W['trad'] if len(p) == 2}); ENW = set(W['en']); ZHW = [w for w in W['zh'] if len(w) > 1]
LEET = str.maketrans('013457@$!', 'oieastasi'); HAN = '\u3400-\u9fff'
LINK = re.compile(r'https?:|www\.|[\w.+-]+@[\w-]+\.\w|\b[\w-]{2,}\.(?:com|net|org|cn|cc|io|xyz|top|vip|me|co|tv|info|link|shop|site|club|app)\b|(?:\d[\s\-.()]*){7,}|(?<![a-z])(?:vx|v信|qq|tg)[号:：\s]*[a-z0-9_-]{4,}')

def bad(raw):
    """有不收的话就说是哪一类：word 或 link"""
    s = unicodedata.normalize('NFKC', raw).lower().translate(TRAD); s = ''.join(c for c in s if unicodedata.category(c) not in ('Cf', 'Mn'))
    if LINK.search(s): return 'link'
    z = re.sub(f'[^{HAN}a-z0-9]', '', s)
    for w in W['ok']: z = z.replace(w, '·')
    if any(w in z for w in ZHW): return 'word'
    for q in (s, s.translate(LEET)):
        T = re.findall(r'[a-z]+', q)
        if any(t in ENW or re.sub(r'(.)\1+', r'\1', t) in ENW and len(t) > 4 for t in T): return 'word'
        if any(m.replace(' ', '') in ENW for m in re.findall(r'(?<![a-z])[a-z](?: [a-z]){2,}(?![a-z])', re.sub(r'[^a-z]+', ' ', q))): return 'word'  # f.u.c.k
        if any(re.sub(r'[*_.\-]', '', m) in ENW for m in re.findall(r'[a-z]+(?:[*_.\-]+[a-z]+)+', q)): return 'word'
    return None

TAG = re.compile(r'<(?:/?[a-zA-Z!?][^<>]{0,400}>|(?=/?[a-zA-Z!?]))|&(?:#\d+|#x[0-9a-fA-F]+|lt|gt|quot|apos|amp);?')
def tidy(v, most, lines=1):
    if not isinstance(v, str): return None
    v = unicodedata.normalize('NFC', v)
    for _ in range(4): v = re.sub(r'(?i)<br\s*/?>', '\n', v); v = TAG.sub('', v)  # 网页标签不进河里；<3 这样的留着
    v = ''.join(c for c in unicodedata.normalize('NFC', v.replace('\r', '')) if c == '\n' or unicodedata.category(c) not in ('Cc', 'Cf', 'Co', 'Cs', 'Zl', 'Zp') or c == '\u200d')
    v = re.sub(r'([\u0300-\u036f\u0483-\u0489\u20d0-\u20ff]{2})[\u0300-\u036f\u0483-\u0489\u20d0-\u20ff]+', r'\1', v)  # 堆叠的怪符号
    v = '\n'.join(l.strip() for l in v.split('\n')) if lines > 1 else v.replace('\n', ' '); v = re.sub(r'\n{3,}', '\n\n', v).strip()
    return v if len(v) <= most and v.count('\n') < lines else None

def opendb():
    d = sqlite3.connect(os.path.join(os.environ.get('STATE_DIRECTORY', '.'), 'river.db'), check_same_thread=False, isolation_level=None, timeout=5)
    d.executescript("""
    CREATE TABLE IF NOT EXISTS items(i TEXT PRIMARY KEY, k TEXT NOT NULL, u TEXT NOT NULL, t TEXT NOT NULL, n TEXT NOT NULL DEFAULT '', p INTEGER NOT NULL DEFAULT 0, d TEXT NOT NULL, at INTEGER NOT NULL, c INTEGER NOT NULL DEFAULT 0, h INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS items_u ON items(u, c); CREATE INDEX IF NOT EXISTS items_k ON items(k, h);
    CREATE TABLE IF NOT EXISTS picks(i TEXT NOT NULL, u TEXT NOT NULL, a INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(i, u)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS replies(r TEXT PRIMARY KEY, i TEXT NOT NULL, u TEXT NOT NULL, t TEXT NOT NULL, n TEXT NOT NULL, d TEXT NOT NULL, s INTEGER NOT NULL DEFAULT 0, h INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS replies_u ON replies(u, h);
    DROP TABLE IF EXISTS came;""")
    if not d.execute("SELECT 1 FROM items WHERE k='b' LIMIT 1").fetchone():  # 从前放的瓶子搬进来
        try:
            with open(FILE, encoding='utf-8') as f: L = [json.loads(l) for l in f if l.strip()]
        except (OSError, ValueError): L = []
        for b in L[-3000:]:
            n = clean(b.get('n')) if isinstance(b, dict) else None
            if n: d.execute("INSERT OR IGNORE INTO items(i,k,u,t,d,at,c) VALUES(?,'b','',?,?,?,1)", (str(b.get('i'))[:16], json.dumps(n, separators=(',', ':')), day(), int(time.time())))
    return d
db = None
def day(): return time.strftime('%m-%d', time.gmtime(time.time() + 28800))

def draw(k, me):
    """别人的，没捞过的，没人捞过的在前；一只都没有时，自己一刻钟前放的也会漂回来"""
    Q = db.execute('SELECT i,t,n,p,d,u FROM items WHERE k=? AND h=0 AND u<>? AND i NOT IN (SELECT i FROM picks WHERE u=?) ORDER BY c>0, RANDOM() LIMIT 8', (k, me or '-', me)).fetchall()
    if not Q and me: Q = [(*x, me) for x in db.execute('SELECT i,t,n,p,d FROM items WHERE k=? AND h=0 AND u=? AND at<? ORDER BY RANDOM() LIMIT 3', (k, me, int(time.time()) - 900))]
    random.shuffle(Q); out = []
    for i, t, n, p, d, u in Q:
        o = {'i': i, 'd': d}; o.update({'n': json.loads(t)} if k == 'b' else {'t': t, 'n': n, 'p': p})
        if u and u == me: o['m'] = 1
        elif u and me: o['y'] = 1  # 可以回信
        out.append(o)
    return out

def words_ok(q):
    t, n = tidy(q.get('t'), 200, 10), tidy(q.get('n', ''), 16)
    if not t or len(t) < 2 or n is None: return (400, {}), None, None
    for k, v in (('t', t), ('n', n), ('n', n + t)):
        e = bad(v)
        if e: return (422, {'e': e, 'f': k}), None, None
    return None, t, n
def adrift(me):  # 还有几封信没人捞
    return db.execute("SELECT COUNT(*) FROM items WHERE u=? AND c=0 AND h=0 AND k='l'", (me,)).fetchone()[0]

def put(k, q, me, who, now):
    if not me: return 401, {}
    if k == 'b':
        n = clean(q.get('n'))
        if not n: return 400, {}
        t, name, p = json.dumps(n, separators=(',', ':')), '', 0
    else:
        e, t, name = words_ok(q); p = q.get('p')
        if e: return e
        if type(p) is not int or not 0 <= p <= 9: return 400, {}
    if k == 'l' and adrift(me) >= THREE: return 403, {'e': 'three'}
    if k == 'l' and db.execute("SELECT 1 FROM items WHERE k='l' AND t=? LIMIT 1", (t,)).fetchone(): return 409, {}
    if not allow('put', who, 12, 400, now): return 429, {}
    i = secrets.token_hex(5); db.execute('INSERT INTO items(i,k,u,t,n,p,d,at) VALUES(?,?,?,?,?,?,?,?)', (i, k, me, t, name, p, day(), int(time.time())))
    if k == 'b': db.execute("DELETE FROM items WHERE rowid IN (SELECT rowid FROM items WHERE u=? AND k='b' AND c=0 AND h=0 ORDER BY rowid DESC LIMIT -1 OFFSET ?)", (me, TEN))
    db.execute('DELETE FROM items WHERE rowid <= (SELECT MAX(rowid) FROM items) - ?', (KEEP,)); return 201, {'i': i, 'f': adrift(me)}

def pick(q, me, who, now):
    i = q.get('i')
    if not me: return 401, {}
    if not isinstance(i, str) or len(i) > 16: return 400, {}
    x = db.execute('SELECT u FROM items WHERE i=? AND h=0', (i,)).fetchone()
    if not x: return 404, {}
    if x[0] == me: return 200, {}  # 自己的不算
    if not allow('pick', who, 90, 6000, now): return 429, {}
    if db.execute('INSERT OR IGNORE INTO picks(i,u) VALUES(?,?)', (i, me)).rowcount: db.execute('UPDATE items SET c=c+1 WHERE i=?', (i,))
    return 200, {}

def reply(q, me, who, now):
    i = q.get('i')
    if not me: return 401, {}
    if not isinstance(i, str): return 400, {}
    x = db.execute('SELECT items.u, picks.a FROM items JOIN picks ON picks.i=items.i AND picks.u=? WHERE items.i=? AND items.h=0', (me, i)).fetchone()
    if not x or not x[0]: return 404, {}
    if x[1]: return 409, {}
    e, t, n = words_ok(q)
    if e: return e
    if not allow('reply', who, 20, 400, now): return 429, {}
    db.execute('INSERT INTO replies(r,i,u,t,n,d) VALUES(?,?,?,?,?,?)', (secrets.token_hex(5), i, x[0], t, n, day())); db.execute('UPDATE picks SET a=1 WHERE i=? AND u=?', (i, me)); return 201, {}

def mail(me):
    if not me: return {'m': [], 'f': 0}
    Q = db.execute('SELECT r.r,r.t,r.n,r.d,r.s,o.k,o.t FROM replies r LEFT JOIN items o ON o.i=r.i WHERE r.u=? AND r.h=0 ORDER BY r.rowid DESC LIMIT 40', (me,)).fetchall()
    return {'m': [{'r': r, 't': t, 'n': n, 'd': d, 's': s, 'k': k or 'l', 'o': (o or '')[:60] if k == 'l' else ''} for r, t, n, d, s, k, o in Q], 'f': adrift(me)}

class H(BaseHTTPRequestHandler):
    server_version = 'boat'; sys_version = ''; timeout = 10
    def log_message(self, *a): pass
    def out(self, code, o):
        b = json.dumps(o, separators=(',', ':')).encode(); self.send_response(code)
        for k, v in (('Content-Type', 'application/json'), ('Content-Length', str(len(b))), ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff')): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)
    def where(self): p = self.path.split('?')[0]; p = p[5:] if p.startswith('/boat/') else p; return p[5:] if p.startswith('/api/') else ''  # 新旧两个网址都认
    def who(self): return (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[-1].strip()
    def me(self):
        m = re.fullmatch(r'Boat ([0-9A-HJKMNP-TV-Z]{20})', self.headers.get('Authorization') or ''); return hashlib.sha256(b'boat:' + m[1].encode()).hexdigest()[:32] if m else ''
    def do_GET(self):
        w, me = self.where(), self.me()
        if w in ('letter', 'mail') and not LETTERS: return self.out(404, {})
        with lock: r = {'b': draw('b', me)} if w == 'bottle' else {'l': draw('l', me)} if w == 'letter' else mail(me) if w == 'mail' else None
        self.out(200, r) if r is not None else self.out(404, {})
    def do_POST(self):
        self.close_connection = True; w = self.where()
        if w not in ('bottle', 'letter', 'pick', 'reply', 'mail', 'river', 'room') or (w in ('letter', 'reply', 'mail') and not LETTERS): return self.out(404, {})
        if ORIGIN and self.headers.get('Origin') not in ORIGIN: return self.out(403, {})
        try: size = int(self.headers.get('Content-Length', ''))
        except ValueError: return self.out(411, {})
        if not 0 < size <= 2400: return self.out(413, {})
        try: q = json.loads(self.rfile.read(size))
        except (ValueError, RecursionError): q = None
        if not isinstance(q, dict): return self.out(400, {})
        who, me, now = self.who(), self.me(), time.monotonic()
        if w == 'river':
            i = q.get('i')
            if not isinstance(i, str) or len(i) != 16 or any(c not in '0123456789abcdef' for c in i): return self.out(400, {})
            with lock: r = river(i, q.get('g') == 1, now) if often('p' + who, now) else None
            return self.out(200, r) if r else self.out(429, {})
        if w == 'room':
            c, i = q.get('c'), q.get('i')
            if not isinstance(c, str) or not re.fullmatch('[0-9A-HJKMNP-TV-Z]{12}', c) or not isinstance(i, str) or not re.fullmatch('[0-9a-f]{16}', i): return self.out(400, {})
            with lock: r = room(q, now) if often('r' + who, now, 400) else (429, {})
            return self.out(*r)
        try:
            with lock:
                if w == 'mail':
                    L = [x for x in (q.get('r') if isinstance(q.get('r'), list) else [])[:40] if isinstance(x, str)]
                    db.executemany('UPDATE replies SET s=1 WHERE r=? AND u=?', [(x, me or '-') for x in L]); r = 200, {}
                else: r = pick(q, me, who, now) if w == 'pick' else reply(q, me, who, now) if w == 'reply' else put('b' if w == 'bottle' else 'l', q, me, who, now)
        except (sqlite3.Error, UnicodeError) as e: print('存不下:', type(e).__name__, file=sys.stderr, flush=True); return self.out(507, {})
        self.out(*r)

if __name__ == '__main__':
    db = opendb()
    if sys.argv[1:2] == ['list']:
        w = f"%{' '.join(sys.argv[2:])}%"
        for x in db.execute("SELECT i,d,n,t,'信' FROM items WHERE k='l' AND h=0 AND t||n LIKE ? UNION ALL SELECT r,d,n,t,'回信' FROM replies WHERE h=0 AND t||n LIKE ? LIMIT 400", (w, w)): print(x[0], x[1], x[4], x[2] or '（没署名）', '｜', x[3].replace('\n', ' / '))
        sys.exit()
    if sys.argv[1:2] == ['drop']: print('撤下', db.execute('UPDATE items SET h=1 WHERE i=?', (sys.argv[2],)).rowcount + db.execute('UPDATE replies SET h=1 WHERE r=?', (sys.argv[2],)).rowcount, '封'); sys.exit()
    ThreadingHTTPServer.daemon_threads = True; ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
