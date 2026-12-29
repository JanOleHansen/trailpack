"""OpenStreetMap data through this server: two sources, a disk cache, and a proper User-Agent."""
import json, re, time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SOURCES = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
KEEP = ("highway", "waterway", "foot", "access", "surface", "sac_scale", "tracktype")
# only the waypoint search the app builds is passed on
SEARCH = re.compile(r"\[out:json\];\((nwr(\[[^\[\];]+\])+\(around:\d+(,-?[\d.]+)+\);)+\);out center 100;")

def ask(query):
    for url in SOURCES:
        try:
            req = Request(url, urlencode({"data": query}).encode(), {"User-Agent": "Trailpack/1.0 (private hiking planner)"})
            data = json.load(urlopen(req, timeout=25))
            if not data.get("remark"):  # a remark means the answer is incomplete
                return data["elements"]
        except (OSError, ValueError, KeyError) as error:
            print("Overpass failed:", url, error)

def handle(cache, data):
    if "tile" in data:
        y, x = (int(v) for v in data["tile"])
        if not (-1800 <= y < 1800 and -3600 <= x < 3600):
            return 400, {"error": "Invalid area."}
        file = Path(cache) / f"{y}_{x}.json"
        if file.exists() and time.time() - file.stat().st_mtime < 30 * 86400:
            return 200, json.loads(file.read_text())
        box = f"{y * .05:.2f},{x * .05:.2f},{(y + 1) * .05:.2f},{(x + 1) * .05:.2f}"
        found = ask(f'[out:json][timeout:25];(way[highway]({box});way[waterway~"^(river|canal|stream|fairway)$"]({box}););out tags geom;')
        if found is None:  # an old copy is better than nothing
            return (200, json.loads(file.read_text())) if file.exists() else (502, {"error": "Map data is busy."})
        ways = [{"id": w["id"], "geometry": w.get("geometry"), "tags": {k: v for k, v in w.get("tags", {}).items() if k in KEEP}} for w in found]
        file.parent.mkdir(parents=True, exist_ok=True)
        temp = file.with_suffix(f".{time.time_ns()}")
        temp.write_text(json.dumps(ways, separators=(",", ":")))
        temp.replace(file)
        return 200, ways
    if not SEARCH.fullmatch(str(data.get("query", ""))):
        return 400, {"error": "Invalid search."}
    found = ask(data["query"])
    return (502, {"error": "Map data is busy."}) if found is None else (200, found)
