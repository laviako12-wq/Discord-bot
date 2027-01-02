#!/usr/bin/env python3
"""Public numbers of the Moo animations channel. Standard library only, no key and no sign-in.
  python3 -I stats.py            fetch, compare with the last saved snapshot, save a new one
  python3 -I stats.py --no-save  the same without saving
"""
import json, os, re, subprocess, sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

HANDLE, CHANNEL = "animations_moo", "UCRqgQVJrWrzJye9ZiOQIuSQ"
HIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "history.json")
TZ = ZoneInfo("Asia/Jerusalem")
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "m": "http://search.yahoo.com/mrss/"}


def get(url):
    r = subprocess.run(["curl", "-sSL", "--fail", "-m", "25", "-H", "Accept-Language: en", url], capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode()[:200])
    return r.stdout


def feed():
    """The channel's official feed: exact views and likes of the 15 newest videos."""
    out = {}
    for e in ET.fromstring(get(f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL}")).findall("a:entry", NS):
        st, lk = e.find(".//m:statistics", NS), e.find(".//m:starRating", NS)
        out[e.findtext("yt:videoId", namespaces=NS)] = {
            "title": e.findtext("a:title", namespaces=NS),
            "published": e.findtext("a:published", namespaces=NS),
            "short": "/shorts/" in e.find("a:link", NS).get("href"),
            "views": int(st.get("views")) if st is not None else 0,
            "likes": int(lk.get("count")) if lk is not None else 0,
        }
    return out


def older(vid):
    """A video that has left the feed: views from its own page."""
    m = re.search(rb'"viewCount":"(\d+)"', get(f"https://www.youtube.com/watch?v={vid}"))
    return int(m[1]) if m else None


def subscribers():
    m = re.search(rb'"([\d.,KM]+) subscribers?\b', get(f"https://www.youtube.com/@{HANDLE}"))
    return m[1].decode() if m else None


def main():
    now = datetime.now(timezone.utc)
    hist = json.load(open(HIST)) if os.path.exists(HIST) else {"videos": {}, "snapshots": []}
    V = feed()
    for vid, v in V.items():
        hist["videos"][vid] = {k: v[k] for k in ("title", "published", "short")}
    last = hist["snapshots"][-1] if hist["snapshots"] else None
    prev = last["videos"] if last else {}
    cur = {vid: [v["views"], v["likes"]] for vid, v in V.items()}
    for vid in hist["videos"]:
        if vid not in cur:
            try:
                n = older(vid)
            except RuntimeError:
                n = None
            if n is not None:
                cur[vid] = [n, prev.get(vid, [0, None])[1]]
            elif vid in prev:
                cur[vid] = prev[vid]
    try:
        subs = subscribers()
    except RuntimeError:
        subs = None
    print(f"{now.astimezone(TZ):%a %d %b %H:%M} Israel | subscribers {subs or '?'}"
          + (f" (was {last['subs']})" if last else "") + f" | videos {len(cur)} | views {sum(c[0] for c in cur.values()):,}"
          + (f" (+{sum(c[0] for c in cur.values()) - sum(p[0] for p in prev.values()):,} since {datetime.fromisoformat(last['at']).astimezone(TZ):%a %H:%M})" if last else ""))
    print(f"{'published':<16}{'age h':>6}{'views':>8}{'new':>7}{'likes':>7}{'per 100':>9}  title")
    slots = {}
    for vid, (views, likes) in sorted(cur.items(), key=lambda c: hist["videos"][c[0]]["published"], reverse=True):
        h = hist["videos"][vid]
        pub = datetime.fromisoformat(h["published"]).astimezone(TZ)
        age = (now - pub).total_seconds() / 3600
        new = f"+{views - prev[vid][0]}" if vid in prev else "-"
        rate = f"{100 * likes / views:.1f}" if views and likes is not None else "-"
        print(f"{pub:%a %d %b %H:%M}{age:>6.0f}{views:>8,}{new:>7}{'-' if likes is None else likes:>7}{rate:>9}  {h['title']}{'' if h['short'] else ' [LONG]'}")
        if h["short"] and age >= 24:
            slots.setdefault(f"{pub:%H}:00", []).append(views)
    if slots:
        print("shorts older than a day, by hour: " + "; ".join(f"{k} avg {sum(v) // len(v):,} ({len(v)})" for k, v in sorted(slots.items())))
    if "--no-save" not in sys.argv:
        hist["snapshots"].append({"at": now.isoformat(timespec="seconds"), "subs": subs, "videos": cur})
        json.dump(hist, open(HIST, "w"), ensure_ascii=False, indent=0)


if __name__ == "__main__":
    main()
