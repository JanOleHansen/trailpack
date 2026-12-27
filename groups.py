"""Planning a trip with friends: invitations, shared gear list and pack comparison."""
import json, re, secrets, sqlite3
from contextlib import closing
from friends import person

SCHEMA = """
CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY, owner INTEGER, name TEXT, snapshot TEXT, items TEXT);
CREATE TABLE IF NOT EXISTS members(group_id TEXT, user_id INTEGER, status TEXT, pack TEXT, PRIMARY KEY(group_id, user_id));
"""
DEFAULT_ITEMS = [("Tent", "tent, zelt, tarp"), ("Stove", "stove, kocher"), ("Gas canister", "gas, canister, kartusche"),
                 ("Pot", "pot, topf"), ("Camp lamp", "lamp, lantern, laterne"), ("Water filter", "filter"),
                 ("First aid kit", "first aid, erste hilfe"), ("Repair kit", "repair, reparatur")]

def clean(value, key=""):
    """A route from another user ends up in the page: keep identifiers and links harmless."""
    if isinstance(value, dict):
        return {re.sub(r"\W", "", k): clean(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [clean(v, key) for v in value]
    if isinstance(value, str) and key in ("id", "sel", "type"):
        return re.sub(r"[^\w-]", "", value)
    if isinstance(value, str) and key == "url" and not value.startswith(("http://", "https://")):
        return ""
    return value

def handle(path, user, data=None):
    """Returns (status, reply). data is None for reading."""
    with closing(sqlite3.connect(path, timeout=10)) as db, db:
        one = lambda sql, *a: db.execute(sql, a).fetchone()
        if data is None:
            result = []
            for gid, owner, name, snapshot, items, status in db.execute(
                    "SELECT g.id, g.owner, g.name, g.snapshot, g.items, m.status FROM groups g "
                    "JOIN members m ON m.group_id=g.id WHERE m.user_id=? AND m.status!='declined'", (user,)).fetchall():
                joined = status == "joined"
                members = [{"name": n, "status": s, "me": uid == user, "organiser": uid == owner,
                            "avatar": person(db, uid, n)["avatar"] if joined and s == "joined" else "",
                            "pack": json.loads(p) if joined and p and s == "joined" else None}
                           for n, s, p, uid in db.execute("SELECT u.name, m.status, m.pack, u.id FROM members m "
                                                          "JOIN users u ON u.id=m.user_id WHERE m.group_id=?", (gid,))]
                result.append({"id": gid, "owner": owner == user, "name": name, "status": status, "members": members,
                               "items": json.loads(items), "snapshot": json.loads(snapshot) if joined else None})
            return 200, result
        action = data.get("action")
        if action == "create":
            gid = secrets.token_hex(8)
            items = [{"name": n, "keywords": k} for n, k in DEFAULT_ITEMS]
            db.execute("INSERT INTO groups VALUES(?,?,?,?,?)", (gid, user, str(data["name"])[:100],
                       json.dumps(clean(data["snapshot"])), json.dumps(items)))
            db.execute("INSERT INTO members VALUES(?,?,'joined',NULL)", (gid, user))
            return 200, {"id": gid}
        gid = str(data.get("id"))
        me = one("SELECT m.status, g.owner FROM members m JOIN groups g ON g.id=m.group_id WHERE g.id=? AND m.user_id=?", gid, user)
        if not me:
            return 404, {"error": "This group no longer exists."}
        status, owner = me
        if action == "respond" and status == "pending":
            db.execute("UPDATE members SET status=? WHERE group_id=? AND user_id=?",
                       ("joined" if data.get("accept") else "declined", gid, user))
        elif action == "leave":
            if owner == user:
                db.execute("DELETE FROM members WHERE group_id=?", (gid,))
                db.execute("DELETE FROM groups WHERE id=?", (gid,))
            else:
                db.execute("DELETE FROM members WHERE group_id=? AND user_id=?", (gid, user))
        elif status != "joined":
            return 403, {"error": "Join the trip first."}
        elif action == "remove":
            if owner != user:
                return 403, {"error": "Only the organiser can remove people."}
            db.execute("DELETE FROM members WHERE group_id=? AND user_id!=? AND user_id IN (SELECT id FROM users WHERE name=?)",
                       (gid, owner, str(data.get("name", ""))))
        elif action == "invite":
            friend = one("SELECT id FROM users WHERE name=?", str(data.get("name", "")).strip().lower())
            if not friend:
                return 404, {"error": "There is no account with that user name."}
            db.execute("INSERT INTO members VALUES(?,?,'pending',NULL) ON CONFLICT(group_id, user_id) "
                       "DO UPDATE SET status='pending' WHERE status='declined'", (gid, friend[0]))
        elif action == "sync":
            db.execute("UPDATE members SET pack=? WHERE group_id=? AND user_id=?", (json.dumps(data["pack"]), gid, user))
            if owner == user:
                db.execute("UPDATE groups SET name=?, snapshot=? WHERE id=?",
                           (str(data["name"])[:100], json.dumps(clean(data["snapshot"])), gid))
        elif action == "items":
            items = [{"name": str(i["name"])[:60], "keywords": str(i["keywords"])[:200]} for i in data["items"]][:50]
            db.execute("UPDATE groups SET items=? WHERE id=?", (json.dumps(items), gid))
        else:
            return 400, {"error": "Unknown action."}
        return 200, {}
