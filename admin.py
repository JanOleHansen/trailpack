#!/usr/bin/env python3
"""For the person running the site:  python3 admin.py users | reset NAME | delete NAME | backup FOLDER"""
import os, secrets, sqlite3, sys, time
from contextlib import closing
from pathlib import Path
import auth

auth.database = Path(os.environ.get("TRAILPACK_DB", Path.home() / ".trailpack" / "trailpack.db"))
command, value = (sys.argv[1:] + ["", ""])[:2]
if not auth.database.exists():
    raise SystemExit("No database yet. Start server.py once.")
if command == "users":
    print(*(row[0] for row in auth.db_run("SELECT name FROM users ORDER BY name")), sep="\n")
elif command in ("reset", "delete"):
    rows = auth.db_run("SELECT id FROM users WHERE name=?", value.lower())
    if not rows:
        raise SystemExit("No such user.")
    if command == "reset":
        password = secrets.token_urlsafe(12)
        auth.set_password(rows[0][0], password)
        print("Temporary password (ask them to change it):", password)
    elif input(f"Delete {value} and all their data? Type the name: ") == value:
        auth.delete(rows[0][0])
        print("Deleted.")
elif command == "backup" and value:
    Path(value).mkdir(parents=True, exist_ok=True)
    target = Path(value) / f"trailpack-{time.strftime('%Y%m%d-%H%M%S')}.db"
    with closing(sqlite3.connect(auth.database)) as source, closing(sqlite3.connect(target)) as copy:
        source.backup(copy)
    os.chmod(target, 0o600)
    print("Saved", target)
else:
    print(__doc__)
