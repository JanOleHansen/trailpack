#!/usr/bin/env python3
"""Website, user accounts, SQLite storage and picture search (unofficial: reads Bing image results)."""
import hashlib, hmac, html, json, os, re, secrets, sqlite3
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote_plus, urlparse
from urllib.request import Request, urlopen
import friends
import groups
import hikes
import osm

ROOT = str(Path(__file__).parent)
# Outside the website folder, so it is never served and survives new versions of the code
DB = Path(os.environ.get("TRAILPACK_DB", Path.home() / ".trailpack" / "trailpack.db"))
PUBLIC = re.compile(r"/(|index\.html|style\.css|js/[\w-]+\.js)")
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

def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)

def download(url):
    req = Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"})
    return urlopen(req, timeout=10).read().decode("utf-8", "replace")

def search_bing(query):
    page = html.unescape(download("https://www.bing.com/images/async?count=20&q=" + quote_plus(query)))
    return re.findall(r'"turl":"(https://[^"]+)"', page)[:12]

def search_openverse(query):
    data = json.loads(download("https://api.openverse.org/v1/images/?page_size=12&q=" + quote_plus(query)))
    return [result["thumbnail"] for result in data["results"]]

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always load your latest changes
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
        row, _ = query("SELECT user_id FROM sessions WHERE token=? AND created > datetime('now','-30 days')", self.token())
        return row[0] if row else None

    def body(self):
        length = int(self.headers.get("Content-Length", 0))
        # Requiring JSON also stops other websites from posting forms to this server
        if self.headers.get("Content-Type") != "application/json" or not 0 < length <= 30_000_000:
            raise ValueError("bad request")
        return json.loads(self.rfile.read(length))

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
        self.send_header("X-Content-Type-Options", "nosniff")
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
        if self.is_hikes():
            return self.hikes_api()
        self.send_error(404)

    def do_POST(self):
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
            query("DELETE FROM sessions WHERE token=?", self.token())
            return self.reply(200, {}, cookie="")
        if path not in ("/api/login", "/api/register"):
            return self.reply(404)
        try:
            data = self.body()
            name, password = data["name"].strip().lower(), data["password"]
            if not name or len(password) < 8:
                return self.reply(400, {"error": "Enter a name and a password of at least 8 characters."})
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400, {"error": "Invalid request."})
        if path == "/api/register":
            salt = secrets.token_bytes(16)
            try:
                query("INSERT INTO users(name, salt, hash) VALUES(?,?,?)", name, salt, hash_password(password, salt))
            except sqlite3.IntegrityError:
                return self.reply(409, {"error": "That name is taken."})
        row, _ = query("SELECT id, salt, hash FROM users WHERE name=?", name)
        if not row or not hmac.compare_digest(row[2], hash_password(password, row[1])):
            return self.reply(401, {"error": "Wrong name or password."})
        token = secrets.token_urlsafe(32)
        query("INSERT INTO sessions(token, user_id) VALUES(?,?)", token, row[0])
        self.reply(200, {}, cookie=token)

    def do_PUT(self):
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
        term = parse_qs(url.query).get("q", [""])[0]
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
print("Database:", DB)
try:
    server = ThreadingHTTPServer((os.environ.get("TRAILPACK_HOST", "127.0.0.1"), 8000), Handler)
except OSError:
    raise SystemExit("Port 8000 is in use. Stop the old server (Ctrl+C in its terminal), then try again.")
print("Open http://localhost:8000")
server.serve_forever()
