"""Friends: requests by user name. A profile is only readable once both sides agreed."""
import json, sqlite3
from contextlib import closing

SCHEMA = "CREATE TABLE IF NOT EXISTS friends(sender INTEGER, receiver INTEGER, accepted INTEGER, PRIMARY KEY(sender, receiver));"

def state_of(db, user):
    row = db.execute("SELECT state FROM data WHERE user_id=?", (user,)).fetchone()
    return json.loads(row[0]) if row else {}

def person(db, user, name):
    photo = str((state_of(db, user).get("account") or {}).get("photo") or "")
    return {"id": user, "name": name, "avatar": photo if photo.startswith("data:image/") else ""}

def profile(db, friend, name):
    state = state_of(db, friend)
    hikes = []
    for hike, shared, text in db.execute("SELECT id, shared, data FROM hikes WHERE user_id=?", (friend,)):
        d = json.loads(text)
        hikes.append({"id": hike, "shared": bool(shared), "title": d["title"], "date": d["date"], "km": d["km"], "up": d["up"], "days": d["count"]})
    planned = [{"name": t.get("name", ""), "date": t.get("date", ""), "days": len(t.get("ends") or []) + 1}
               for t in state.get("trips", []) if not t.get("done")]
    # Only what describes the gear itself; prices stay private
    gear = [{"name": x.get("name", ""), "cat": x.get("cat", ""), "photo": x.get("photo", ""),
             "g": (x.get("g") or 0) + sum((p.get("g") or 0) * (p.get("count") or 0) for p in x.get("parts") or [])}
            for x in state.get("closet", [])]
    return {**person(db, friend, name), "hikes": sorted(hikes, key=lambda h: h["date"], reverse=True), "planned": planned, "gear": gear}

def search(path, user, text):
    """Accounts whose user name or display name contains the text."""
    text = str(text).strip().lower()[:30]
    if len(text) < 2:
        return []
    like = "%" + text.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"
    with closing(sqlite3.connect(path, timeout=10)) as db:
        rows = db.execute("SELECT u.id, u.name, json_extract(d.state, '$.account.name') FROM users u LEFT JOIN data d ON d.user_id=u.id "
                          "WHERE u.id!=? AND (u.name LIKE ? ESCAPE '!' OR lower(json_extract(d.state, '$.account.name')) LIKE ? ESCAPE '!') "
                          "ORDER BY u.name LIMIT 6", (user, like, like)).fetchall()
        return [{**person(db, i, name), "display": str(display or "")[:60]} for i, name, display in rows]

def handle(path, user, data=None, friend=None):
    with closing(sqlite3.connect(path, timeout=10)) as db, db:
        rows = db.execute("SELECT u.id, u.name, f.accepted, f.sender FROM friends f JOIN users u "
                          "ON u.id = CASE WHEN f.sender=? THEN f.receiver ELSE f.sender END "
                          "WHERE ? IN (f.sender, f.receiver)", (user, user)).fetchall()
        if data is None and friend:
            match = next((r for r in rows if str(r[0]) == friend and r[2]), None)
            return (200, profile(db, match[0], match[1])) if match else (403, {"error": "You are not friends."})
        if data is None:
            return 200, [{**person(db, i, n), "status": "friend" if ok else "outgoing" if sender == user else "incoming"}
                         for i, n, ok, sender in rows]
        other = db.execute("SELECT id FROM users WHERE name=?", (str(data.get("name", "")).strip().lower(),)).fetchone()
        if not other or other[0] == user:
            return 404, {"error": "There is no other account with that user name."}
        pair = (user, other[0], other[0], user)
        where = "(sender=? AND receiver=?) OR (sender=? AND receiver=?)"
        if data.get("action") == "remove":
            db.execute(f"DELETE FROM friends WHERE {where}", pair)
        elif not db.execute(f"SELECT 1 FROM friends WHERE {where}", pair).fetchone():
            db.execute("INSERT INTO friends VALUES(?,?,0)", (user, other[0]))
        else:  # they asked first: this accepts
            db.execute("UPDATE friends SET accepted=1 WHERE sender=? AND receiver=?", (other[0], user))
        return 200, {}
