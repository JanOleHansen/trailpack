# Running Trailpack for friends and family

- Start `python3 server.py`. It prints the invite code (also in `~/.trailpack/invite.txt`). To change it, delete that file.
- Keep it behind HTTPS and do not forward port 8000 in your router. Easiest: `sudo tailscale serve --bg 8000`.
- Backups, daily by cron: `0 3 * * * cd /path/to/trailpack && python3 admin.py backup ~/trailpack-backups`. Copy them to a second device and try a restore once.
- Forgotten password without recovery code: `python3 admin.py reset NAME`.
- Fill in the two placeholders in `privacy.html`.
- Before opening it to the public: replace `http.server` with a real application server, add email verification, self-host fonts and libraries, remove the Bing picture search, check map service terms, add an Impressum.
