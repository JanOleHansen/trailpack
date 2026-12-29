"""Logged hikes: storage, sharing rules, photos, cheers and comments."""
import base64, json, math, sqlite3, time
from contextlib import closing

SCHEMA = """
CREATE TABLE IF NOT EXISTS hikes(id INTEGER PRIMARY KEY, user_id INTEGER, shared INTEGER, data TEXT);
CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, hike_id INTEGER, lat REAL, lon REAL, taken TEXT, thumb TEXT, image BLOB);
CREATE TABLE IF NOT EXISTS cheers(hike_id INTEGER, user_id INTEGER, PRIMARY KEY(hike_id, user_id));
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, hike_id INTEGER, user_id INTEGER, text TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
"""
HIDE_M = 200  # "hide start and end": others see nothing this close to either end
database = None

def run(sql, *args):
    with closing(sqlite3.connect(database, timeout=10)) as db, db:
        cursor = db.execute(sql, args)
        return cursor.fetchall(), cursor.lastrowid

def number(x, low=-1e7, high=1e7):
    x = float(x)
    if not (math.isfinite(x) and low <= x <= high):
        raise ValueError("number out of range")
    return x

def place(lat, lon):
    return [number(lat, -90, 90), number(lon, -180, 180)]

def clean(d):
    """Other people see this data, so keep only known fields with the right types."""
    pins = []
    for p in d.get("pins", [])[:500]:
        lat, lon = place(p["lat"], p["lon"])
        pins.append({"lat": lat, "lon": lon, "icon": str(p["icon"])[:8], "text": str(p["text"])[:500]})
    days = [[place(p[0], p[1]) + [None if p[2] is None else number(p[2])] for p in day[:2500]] for day in d["days"][:60]]
    return {"title": str(d["title"])[:100], "date": str(d.get("date", ""))[:10], "notes": str(d.get("notes", ""))[:4000],
            "count": int(number(d["count"], 1, 60)), "km": number(d["km"], 0), "secs": number(d.get("secs") or 0, 0), "up": number(d["up"], 0),
            "hideEnds": bool(d.get("hideEnds")), "days": days, "pins": pins}

def metres(a, b):
    x = math.radians(b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2))
    return 6371000 * math.hypot(x, math.radians(b[0] - a[0]))

def hider(data, mine):
    """Returns a test for positions this viewer must not receive."""
    points = [p for day in data["days"] for p in day]
    if mine or not data["hideEnds"] or not points:
        return lambda p: False
    return lambda p: min(metres(p, points[0]), metres(p, points[-1])) < HIDE_M

def profile(user):
    rows, _ = run("SELECT u.name, d.state FROM users u LEFT JOIN data d ON d.user_id=u.id WHERE u.id=?", user)
    name, state = rows[0]
    account = json.loads(state or "{}").get("account") or {}
    photo = str(account.get("photo") or "")
    return {"author": account.get("name") or name, "avatar": photo if photo.startswith("data:image/") else ""}

def summary(row, user):
    hike, owner, shared, text = row
    data = json.loads(text)
    hidden = hider(data, owner == user)
    line = []
    for day in data["days"]:
        kept = [p[:2] for p in day if not hidden(p)]
        line.append(kept[::max(1, len(kept) // 150)] + kept[-1:])
    photos, _ = run("SELECT id, lat, lon FROM photos WHERE hike_id=? ORDER BY taken, id", hike)
    cover = next((i for i, lat, lon in photos if owner == user or lat is None or not hidden([lat, lon])), None)
    cheers, _ = run("SELECT user_id FROM cheers WHERE hike_id=?", hike)
    return {**{k: data[k] for k in ("title", "date", "count", "km", "up")}, "id": hike, "mine": owner == user,
            "shared": bool(shared), **profile(owner), "line": line,
            "secs": data.get("secs", 0), "posted": data.get("posted", 0), "cover": cover, "cheers": len(cheers), "cheered": (user,) in cheers}

def visible(hike, user):
    rows, _ = run("SELECT id, user_id, shared, data FROM hikes WHERE id=? AND (shared=1 OR user_id=?)", hike, user)
    return rows[0] if rows else None

def detail(row, user):
    hike, owner, _, text = row
    data = json.loads(text)
    hidden = hider(data, owner == user)
    photos, _ = run("SELECT id, lat, lon, taken, thumb FROM photos WHERE hike_id=? ORDER BY taken, id", hike)
    photos = [dict(zip(("id", "lat", "lon", "taken", "thumb"), p)) for p in photos]
    comments, _ = run("SELECT user_id, text, created FROM comments WHERE hike_id=? ORDER BY id", hike)
    data["days"] = [[p for p in day if not hidden(p)] for day in data["days"]]
    data["pins"] = [p for p in data["pins"] if not hidden([p["lat"], p["lon"]])]
    return {**summary(row, user), "data": data,
            "photos": [p for p in photos if owner == user or p["lat"] is None or not hidden([p["lat"], p["lon"]])],
            "comments": [{"author": profile(u)["author"], "text": t, "created": c} for u, t, c in comments]}

def handle(method, parts, user, body):
    """parts is the path after /api/. Returns (status, JSON data) or (200, image bytes)."""
    kind, key, sub = (parts + [None, None])[:3]
    if kind == "photos" and key:
        rows, _ = run("SELECT p.image, h.user_id, h.id, p.lat, p.lon FROM photos p JOIN hikes h ON h.id=p.hike_id WHERE p.id=?", int(key))
        if not rows:
            return 404, {}
        image, owner, hike, lat, lon = rows[0]
        row = visible(hike, user)
        if not row or lat is not None and hider(json.loads(row[3]), owner == user)([lat, lon]):
            return 404, {}
        if method == "GET":
            return 200, bytes(image)
        if owner != user:
            return 403, {}
        if method == "DELETE":
            run("DELETE FROM photos WHERE id=?", int(key))
        else:  # PUT moves a photo on the map
            run("UPDATE photos SET lat=?, lon=? WHERE id=?", *place(body["lat"], body["lon"]), int(key))
        return 200, {}
    if kind != "hikes":
        return 404, {}
    if not key:
        if method == "POST":
            if run("SELECT COUNT(*) FROM hikes WHERE user_id=?", user)[0][0][0] >= 500:
                return 400, {"error": "Too many hikes."}
            data = clean(body["data"])
            if body["shared"]:
                data["posted"] = time.time()
            _, new = run("INSERT INTO hikes(user_id, shared, data) VALUES(?,?,?)", user, bool(body["shared"]), json.dumps(data))
            return 200, {"id": new}
        rows, _ = run("SELECT id, user_id, shared, data FROM hikes WHERE shared=1 OR user_id=?", user)
        return 200, sorted((summary(r, user) for r in rows), key=lambda h: (h["date"], h["id"]), reverse=True)
    row = visible(int(key), user)
    if not row:
        return 404, {}
    hike, mine = row[0], row[1] == user
    if method == "GET":
        return 200, detail(row, user)
    if sub == "cheer":
        if (user,) in run("SELECT user_id FROM cheers WHERE hike_id=?", hike)[0]:
            run("DELETE FROM cheers WHERE hike_id=? AND user_id=?", hike, user)
        else:
            run("INSERT OR IGNORE INTO cheers VALUES(?,?)", hike, user)
    elif sub == "comments":
        text = str(body["text"]).strip()[:500]
        if text:
            run("INSERT INTO comments(hike_id, user_id, text) VALUES(?,?,?)", hike, user, text)
    elif not mine:
        return 403, {}
    elif sub == "photos":
        if run("SELECT COUNT(*) FROM photos p JOIN hikes h ON h.id=p.hike_id WHERE h.user_id=?", user)[0][0][0] >= 600:
            return 400, {"error": "Photo limit reached."}
        image = base64.b64decode(body["image"], validate=True)
        thumb = str(body["thumb"])
        base64.b64decode(thumb.removeprefix("data:image/jpeg;base64,"), validate=True)
        if not image.startswith(b"\xff\xd8") or not thumb.startswith("data:image/jpeg;base64,") or len(image) > 3_000_000:
            return 400, {}
        spot = (None, None) if body.get("lat") is None else place(body["lat"], body["lon"])
        run("INSERT INTO photos(hike_id, lat, lon, taken, thumb, image) VALUES(?,?,?,?,?,?)", hike, *spot, str(body.get("taken", ""))[:30], thumb, image)
    elif method == "DELETE":
        for table in ("photos", "cheers", "comments"):
            run(f"DELETE FROM {table} WHERE hike_id=?", hike)
        run("DELETE FROM hikes WHERE id=?", hike)
    elif method == "PUT":
        data = clean(body["data"])
        posted = json.loads(row[3]).get("posted") or (time.time() if body["shared"] else 0)
        if posted:
            data["posted"] = posted  # editing never moves a hike up the feed
        run("UPDATE hikes SET shared=?, data=? WHERE id=?", bool(body["shared"]), json.dumps(data), hike)
    return 200, {}
