"""Accounts: sign-up with invite code, sign-in limits, password change and recovery, export and deletion."""
import base64, hashlib, hmac, json, os, re, secrets, sqlite3, threading, time
from contextlib import closing

MIN_PASSWORD = 10
COMMON = {"password", "passwort", "1234567890", "qwertyuiop", "qwertzuiop", "trailpack", "iloveyou12", "password123"}
database = None

def db_run(sql, *args):
    with closing(sqlite3.connect(database, timeout=10)) as db, db:
        return db.execute(sql, args).fetchall()

def setup(path):
    """Creates the database folder, upgrades old tables and returns the invite code."""
    global database
    database = path
    have = {row[1] for row in db_run("PRAGMA table_info(users)")}
    for column, kind in (("email", "TEXT"), ("recovery", "TEXT")):
        if column not in have:
            db_run(f"ALTER TABLE users ADD COLUMN {column} {kind}")
    # sessions are now stored hashed, so older plain ones are dropped (everyone signs in once more)
    db_run("DELETE FROM sessions WHERE length(token) != 64 OR created < datetime('now','-30 days')")
    file = path.parent / "invite.txt"
    if os.environ.get("TRAILPACK_INVITE"):
        return os.environ["TRAILPACK_INVITE"]
    if not file.exists():
        file.write_text(secrets.token_urlsafe(9))
    os.chmod(file, 0o600)
    os.chmod(path, 0o600)
    return file.read_text().strip()

digest = lambda text: hashlib.sha256(text.encode()).hexdigest()
hash_password = lambda password, salt: hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)

# at most `limit` attempts per key within `window` seconds (kept in memory)
attempts, lock = {}, threading.Lock()
def allowed(key, limit, window=900):
    with lock:
        now = time.time()
        recent = [t for t in attempts.get(key, []) if now - t < window]
        if len(recent) >= limit:
            attempts[key] = recent
            return False
        attempts[key] = recent + [now]
        return True

def weak(password, name):
    if not isinstance(password, str) or not MIN_PASSWORD <= len(password) <= 128:
        return f"Use a password of {MIN_PASSWORD} to 128 characters."
    low = password.lower()
    if low in COMMON or name in low or len(set(low)) < 5:
        return "That password is too easy to guess. A few unrelated words work well."

def user_of(token):
    rows = db_run("SELECT user_id FROM sessions WHERE token=? AND created > datetime('now','-30 days')", digest(token))
    return rows[0][0] if rows else None

def new_session(user):
    token = secrets.token_urlsafe(32)
    db_run("INSERT INTO sessions(token, user_id) VALUES(?,?)", digest(token), user)
    return token

def set_password(user, password):
    salt = secrets.token_bytes(16)
    db_run("UPDATE users SET salt=?, hash=? WHERE id=?", salt, hash_password(password, salt), user)
    db_run("DELETE FROM sessions WHERE user_id=?", user)  # signs out every device

def new_recovery(user):
    code = "-".join(secrets.token_hex(2) for _ in range(5))
    db_run("UPDATE users SET recovery=? WHERE id=?", digest(code), user)
    return code

def check(user, password):
    rows = db_run("SELECT salt, hash FROM users WHERE id=?", user)
    return bool(rows) and isinstance(password, str) and len(password) <= 128 and hmac.compare_digest(rows[0][1], hash_password(password, rows[0][0]))

def public(action, data, ip, invite):
    """Sign-in, sign-up, recovery. Returns (status, reply, session token or None)."""
    name = str(data.get("name", "")).strip().lower()
    password = data.get("password")
    if not allowed(("ip", ip), 20) or not allowed(("name", name, action), 8):
        return 429, {"error": "Too many attempts. Wait 15 minutes and try again."}, None
    rows = db_run("SELECT id, recovery FROM users WHERE name=?", name)
    if action == "login":
        # hash even for unknown names, so response time does not reveal who exists
        if not rows:
            hash_password(str(password)[:128], b"0" * 16)
        if not rows or not check(rows[0][0], password):
            return 401, {"error": "Wrong name or password."}, None
        return 200, {}, new_session(rows[0][0])
    if action == "register":
        if not hmac.compare_digest(str(data.get("invite", "")).strip().encode(), invite.encode()):
            return 403, {"error": "That invite code is not right. Ask the person who runs this site."}, None
        if not re.fullmatch(r"[a-z0-9_.-]{3,30}", name):
            return 400, {"error": "User names have 3 to 30 characters: letters, numbers, dot, dash or underscore."}, None
        email = str(data.get("email", "")).strip()[:200]
        if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            return 400, {"error": "That email address does not look right."}, None
        if weak(password, name):
            return 400, {"error": weak(password, name)}, None
        if not data.get("accept"):
            return 400, {"error": "Please accept the privacy notice."}, None
        salt = secrets.token_bytes(16)
        try:
            db_run("INSERT INTO users(name, salt, hash, email) VALUES(?,?,?,?)", name, salt, hash_password(password, salt), email)
        except sqlite3.IntegrityError:
            return 409, {"error": "That name is taken."}, None
        user = db_run("SELECT id FROM users WHERE name=?", name)[0][0]
        return 200, {"recovery": new_recovery(user)}, new_session(user)
    code = str(data.get("code", "")).strip().lower()
    if not rows or not rows[0][1] or not hmac.compare_digest(rows[0][1], digest(code)):
        return 401, {"error": "Name or recovery code is wrong."}, None
    if weak(password, name):
        return 400, {"error": weak(password, name)}, None
    user = rows[0][0]
    set_password(user, password)
    return 200, {"recovery": new_recovery(user)}, new_session(user)  # a code works only once

def private(action, data, user):
    """Actions on your own account. All of them ask for the password again."""
    if not allowed(("account", user), 10):
        return 429, {"error": "Too many attempts. Wait 15 minutes and try again."}, None
    if not check(user, data.get("password")):
        return 403, {"error": "That password is not right."}, None
    name = db_run("SELECT name FROM users WHERE id=?", user)[0][0]
    if action == "password":
        if weak(data.get("new"), name):
            return 400, {"error": weak(data.get("new"), name)}, None
        set_password(user, data["new"])
        return 200, {}, new_session(user)
    if action == "recovery":
        return 200, {"recovery": new_recovery(user)}, None
    if action == "export":
        return 200, export(user), None
    if action == "delete":
        delete(user)
        return 200, {}, ""
    return 404, {}, None

def export(user):
    """Everything stored about this account."""
    with closing(sqlite3.connect(database, timeout=10)) as db:
        db.row_factory = sqlite3.Row
        def rows(sql, *args):
            return [{k: base64.b64encode(v).decode() if isinstance(v, bytes) else v for k, v in dict(r).items()}
                    for r in db.execute(sql, args)]
        state = rows("SELECT state FROM data WHERE user_id=?", user)
        return {"account": rows("SELECT name, email FROM users WHERE id=?", user)[0],
                "data": json.loads(state[0]["state"]) if state else None,
                "hikes": rows("SELECT * FROM hikes WHERE user_id=?", user),
                "photos": rows("SELECT p.* FROM photos p JOIN hikes h ON h.id=p.hike_id WHERE h.user_id=?", user),
                "comments_written": rows("SELECT hike_id, text, created FROM comments WHERE user_id=?", user),
                "friends": rows("SELECT u.name, f.accepted FROM friends f JOIN users u ON u.id IN (f.sender, f.receiver) "
                                "WHERE ? IN (f.sender, f.receiver) AND u.id != ?", user, user),
                "groups": rows("SELECT g.name, m.status, m.pack FROM members m JOIN groups g ON g.id=m.group_id WHERE m.user_id=?", user)}

def delete(user):
    with closing(sqlite3.connect(database, timeout=10)) as db, db:
        db.execute("PRAGMA secure_delete=ON")
        for table in ("photos", "cheers", "comments"):
            db.execute(f"DELETE FROM {table} WHERE hike_id IN (SELECT id FROM hikes WHERE user_id=?)", (user,))
        db.execute("DELETE FROM members WHERE group_id IN (SELECT id FROM groups WHERE owner=?)", (user,))
        db.execute("DELETE FROM groups WHERE owner=?", (user,))
        db.execute("DELETE FROM friends WHERE ? IN (sender, receiver)", (user,))
        for table in ("hikes", "cheers", "comments", "members", "data", "sessions"):
            db.execute(f"DELETE FROM {table} WHERE user_id=?", (user,))
        db.execute("DELETE FROM users WHERE id=?", (user,))
