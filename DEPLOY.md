# Deploying Trailpack

## 1. Run and verify locally
1. `python3 server.py` (Python 3, no packages needed). The terminal prints the invite code.
2. Open http://localhost:8000, create an account, plan a trip.
3. DevTools → Application: **Manifest** has no errors, **Service workers** shows `sw.js` activated, **Cache storage** has `trailpack-v1` and `trailpack-data`.
4. Stop the server and reload. Your trips still show.

The server now listens on all interfaces. On a shared network, use `TRAILPACK_HOST=127.0.0.1 python3 server.py`.
A phone opening `http://192.168.x.x:8000` will not get offline support or install: that needs HTTPS.

## 2. Deploy over HTTPS (Render)
**Do not use the Free plan for real accounts.** It has no persistent disk, so the database is erased on every redeploy, restart or spin-down (after 15 idle minutes).

1. Push this folder to a **private** Git repository.
2. Render → New → Web Service → connect it. Runtime **Python 3**, build command `echo ok`, start command `python3 server.py`.
3. Choose a paid instance (Starter or higher) and add a disk (1 GB) mounted at `/var/data`.
4. Environment variables:
   - `TRAILPACK_DB=/var/data/trailpack.db`
   - `TRAILPACK_INVITE=<a long code you choose>`
5. Deploy and open the `https://….onrender.com` URL. `PORT` is set by Render.
6. Fill in the two placeholders in `privacy.html`.

Alternative without a host: run it at home and use `sudo tailscale serve --bg 8000` (see LAUNCH.md).

## 3. Test installing and offline use
- **Desktop Chrome:** install icon in the address bar; DevTools → Network → Offline, reload.
- **Android Chrome:** menu → Add to Home screen → Install. Open from the icon.
- **iPhone Safari:** Share → Add to Home Screen. Open from the icon and sign in again (it may not share Safari's sign-in).
- **Airplane Mode (both phones):** online, sign in, open the installed app, visit Group and Friends once, wait a few seconds. Turn on Airplane Mode, swipe the app away, reopen. Expect your trips, gear and food, plus the offline notice. Turn it off and check that an edit shows "Saved".

## Offline limits
- **Edits made offline are only held in memory.** They save on reconnect if the app stays open; closing it loses them.
- Map tiles, weather, routing, searches and elevation need a connection.
- Screens never opened online may be empty offline.
- A copy of the signed-in user's data stays on the device until sign-out.

## Updating
After changing any app file, raise `CACHE` in `sw.js` (`trailpack-v2`, …). Then close and reopen the app, possibly twice.

## What the server writes to disk
By default in `~/.trailpack/`, or next to `TRAILPACK_DB`:

| File | Contents |
|---|---|
| `trailpack.db` | accounts, sessions, trips, gear, food, hikes, photos, comments, friends, groups |
| `invite.txt` | invite code (not used when `TRAILPACK_INVITE` is set) |
| `tiles/` | cached OpenStreetMap path data (safe to lose) |

Sign-in rate limits live in memory and reset on restart. Back up with `python3 admin.py backup FOLDER`.
