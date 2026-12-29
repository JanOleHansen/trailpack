#!/usr/bin/env python3
"""Website, user accounts, SQLite storage and picture search (unofficial: reads Bing image results)."""
import hashlib, hmac, html, json, os, re, secrets, sqlite3
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote_plus, urlparse
from urllib.request import Request, urlopen
import auth
import friends
import groups
import hikes
import osm

ROOT = str(Path(__file__).parent)
# Outside the website folder, so it is never served and survives new versions of the code
DB = Path(os.environ.get("TRAILPACK_DB", Path.home() / ".trailpack" / "trailpack.db"))
PUBLIC = re.compile(r"/(|index\.html|privacy\.html|style\.css|mobile\.css|manifest\.webmanifest|sw\.js|icons/[\w-]+\.png|js/[\w-]+\.js)")
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt BLOB, hash BLOB);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS data(user_id INTEGER PRIMARY KEY, state TEXT, version INTEGER);
"""

SCHEMA += groups.SCHEMA + friends.SCHEMA

def query(sql, *args):
    with closing(sqlite3.connect(DB, timeout=10)) as db, db:
        cursor = db.execute(sql, args)
        return cursor.fetchone(), cursor.rowcount

def download(url):
    req = Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"})
    return urlopen(req, timeout=10).read().decode("utf-8", "replace")

def search_bing(query):
    page = html.unescape(download("https://www.bing.com/images/async?count=20&q=" + quote_plus(query)))
    return re.findall(r'"turl":"(https://[^"]+)"', page)[:12]

def search_openverse(query):
    data = json.loads(download("https://api.openverse.org/v1/images/?page_size=12&q=" + quote_plus(query)))
    return [result["thumbnail"] for result in data["results"]]

# what the page may load; anything else is blocked by the browser
CSP = ("default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
       "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; "
       "img-src 'self' data: blob: https:; connect-src 'self' https: blob:; worker-src 'self' blob:; "
       "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")

class Handler(SimpleHTTPRequestHandler):
    timeout = 30  # drop stalled connections
    server_version, sys_version = "Trailpack", ""

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "application/javascript", ".webmanifest": "application/manifest+json"}

    def client_ip(self):
        ip = self.client_address[0]
        # behind a local proxy (Tailscale, Caddy) the real address is in this header
        forwarded = self.headers.get("X-Forwarded-For", "")
        return forwarded.split(",")[-1].strip() if ip == "127.0.0.1" and forwarded else ip

    def foreign(self):
        """True when another website makes the visitor's browser send a change."""
        origin = self.headers.get("Origin")
        hosts = (self.headers.get("Host"), self.headers.get("X-Forwarded-Host"))
        return bool(origin) and urlparse(origin).netloc not in hosts

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always load your latest changes
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if self.headers.get("X-Forwarded-Proto") == "https":
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        super().end_headers()

    def reply(self, status, data=None, cookie=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        if cookie is not None:
            secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
            self.send_header("Set-Cookie", f"session={cookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age={2592000 if cookie else 0}{secure}")
        self.end_headers()
        self.wfile.write(body)

    def token(self):
        morsel = SimpleCookie(self.headers.get("Cookie", "")).get("session")
        return morsel.value if morsel else ""

    def user(self):
        return auth.user_of(self.token())

    def body(self, limit=12_000_000):
        length = int(self.headers.get("Content-Length", 0))
        # Requiring JSON also stops other websites from posting forms to this server
        if self.headers.get("Content-Type") != "application/json" or not 0 < length <= limit:
            raise ValueError("bad request")
        return json.loads(self.rfile.read(length))

    def auth_api(self, action):
        try:
            data = self.body(limit=4000)
            if action in ("login", "register", "recover"):
                status, reply, token = auth.public(action, data, self.client_ip(), INVITE)
            else:
                user = self.user()
                if not user:
                    return self.reply(401)
                status, reply, token = auth.private(action, data, user)
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400, {"error": "Invalid request."})
        self.reply(status, reply, cookie=token)

    def hikes_api(self):
        user = self.user()
        if not user:
            return self.reply(401)
        parts = urlparse(self.path).path.split("/")[2:]
        try:
            body = self.body() if self.command in ("POST", "PUT") else None
            status, data = hikes.handle(self.command, parts, user, body)
        except (ValueError, KeyError, TypeError, IndexError, AttributeError):
            return self.reply(400, {"error": "Invalid request."})
        if not isinstance(data, bytes):
            return self.reply(status, data)
        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def is_hikes(self):
        return re.match(r"/api/(hikes|photos)\b", urlparse(self.path).path)

    def friends_api(self):
        user = self.user()
        if not user:
            return self.reply(401)
        try:
            friend = parse_qs(urlparse(self.path).query).get("id", [None])[0]
            status, data = friends.handle(DB, user, self.body() if self.command == "POST" else None, friend)
        except (ValueError, KeyError, TypeError, AttributeError):
            status, data = 400, {"error": "Invalid request."}
        self.reply(status, data)

    def groups_api(self):
        user = self.user()
        if not user:
            return self.reply(401)
        try:
            status, data = groups.handle(DB, user, self.body() if self.command == "POST" else None)
        except (ValueError, KeyError, TypeError, AttributeError):
            status, data = 400, {"error": "Invalid request."}
        self.reply(status, data)

    def do_DELETE(self):
        if self.foreign():
            return self.reply(403)
        if self.is_hikes():
            return self.hikes_api()
        self.send_error(404)

    def do_POST(self):
        if self.foreign():
            return self.reply(403)
        account = re.fullmatch(r"/api/(login|register|recover|account/(?:password|recovery|export|delete))", urlparse(self.path).path)
        if account:
            return self.auth_api(account[1].split("/")[-1])
        if urlparse(self.path).path == "/api/osm":
            if not self.user():
                return self.reply(401)
            try:
                return self.reply(*osm.handle(DB.parent / "tiles", self.body()))
            except (ValueError, KeyError, TypeError, AttributeError):
                return self.reply(400, {"error": "Invalid request."})
        if urlparse(self.path).path == "/api/friends":
            return self.friends_api()
        if urlparse(self.path).path == "/api/groups":
            return self.groups_api()
        path = urlparse(self.path).path
        if self.is_hikes():
            return self.hikes_api()
        if path == "/api/logout":
            query("DELETE FROM sessions WHERE token=?", auth.digest(self.token()))
            return self.reply(200, {}, cookie="")
        self.reply(404)

    def do_PUT(self):
        if self.foreign():
            return self.reply(403)
        if self.is_hikes():
            return self.hikes_api()
        user = self.user()
        if not user or self.path != "/api/state":
            return self.reply(401)
        try:
            data = self.body()
            state, version = json.dumps(data["state"]), int(data["version"])
        except (ValueError, KeyError, TypeError):
            return self.reply(400)
        # Only overwrite the version this browser actually loaded
        if version == 0:
            _, changed = query("INSERT OR IGNORE INTO data VALUES(?,?,1)", user, state)
        else:
            _, changed = query("UPDATE data SET state=?, version=version+1 WHERE user_id=? AND version=?", state, user, version)
        self.reply(200 if changed else 409, {"version": version + 1})

    def do_HEAD(self):
        if PUBLIC.fullmatch(urlparse(self.path).path):
            return super().do_HEAD()
        self.send_error(404)

    def do_GET(self):
        if urlparse(self.path).path == "/api/friends":
            return self.friends_api()
        if urlparse(self.path).path == "/api/groups":
            return self.groups_api()
        url = urlparse(self.path)
        if self.is_hikes():
            return self.hikes_api()
        if PUBLIC.fullmatch(url.path):
            return super().do_GET()
        if url.path == "/api/users":
            user = self.user()
            if not user:
                return self.reply(401)
            if not auth.allowed(("search", user), 200):
                return self.reply(429)
            return self.reply(200, friends.search(DB, user, parse_qs(url.query).get("q", [""])[0]))
        if url.path not in ("/api/state", "/api/images"):
            return self.send_error(404)
        user = self.user()
        if not user:
            return self.reply(401)
        if url.path == "/api/state":
            row, _ = query("SELECT state, version FROM data WHERE user_id=?", user)
            account, _ = query("SELECT name FROM users WHERE id=?", user)
            return self.reply(200, {"state": json.loads(row[0]) if row else None, "version": row[1] if row else 0,
                                    "accountName": account[0] if account else ""})
        if not auth.allowed(("images", user), 60):
            return self.send_error(429)
        term = parse_qs(url.query).get("q", [""])[0][:100]
        try:
            found = search_bing(term) or search_openverse(term)
        except (OSError, ValueError) as error:
            print("Image search failed:", error)
            return self.send_error(502, str(error).encode("ascii", "replace").decode())
        body = json.dumps(found).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

DB.parent.mkdir(parents=True, exist_ok=True)
with closing(sqlite3.connect(DB)) as db:
    db.executescript(SCHEMA + hikes.SCHEMA)
hikes.database = DB
INVITE = auth.setup(DB)
print("Invite code for new accounts:", INVITE)
print("Database:", DB)
HOST = os.environ.get("TRAILPACK_HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", 8000))
try:
    server = ThreadingHTTPServer((HOST, PORT), Handler)
except OSError:
    raise SystemExit(f"Cannot listen on port {PORT}. Stop the old server (Ctrl+C in its terminal), then try again.")
print(f"Open http://localhost:{PORT}")
server.serve_forever()
