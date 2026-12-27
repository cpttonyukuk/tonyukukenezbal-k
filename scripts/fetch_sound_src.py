#!/usr/bin/env python3
"""Wikimedia Commons'ta serbest lisanslı doğa sesi arar ya da seçilenleri indirip kısa mono mp3'e çevirir.
Kullanım: fetch_sound_src.py            -> liste
          fetch_sound_src.py "ad=File:X.ogg@başlangıç+süre|..." -> charsrc/ad.mp3"""
import json, os, re, subprocess, sys, time
import requests
API = "https://commons.wikimedia.org/w/api.php"
S = requests.Session(); S.headers["User-Agent"] = "enez-balik-oyunu/1.0 (https://github.com/cpttonyukuk/tonyukukenezbal-k)"
Q = ["harbour sound", "harbor ambience", "seagulls sound", "herring gull call", "Larus michahellis", "yellow-legged gull", "sea waves sound", "waves beach recording", "waves pebbles", "water lapping", "boat engine sound", "fishing boat sound", "marsh birds sound", "reed warbler song", "Acrocephalus arundinaceus", "frogs croaking", "Pelophylax ridibundus", "wetland soundscape", "forest birds soundscape", "forest ambience", "cicadas sound", "wind trees sound", "nightingale song", "Fringilla coelebs song", "rope creaking", "cafe ambience", "splash water sound", "wind sound recording"]


def get(url, **kw):
    for k in range(8):
        r = S.get(url, timeout=180, **kw)
        if r.status_code == 200: return r
        time.sleep(min(60, int(r.headers.get("retry-after") or 5 * (k + 1))))
    r.raise_for_status()


def info(**kw):
    r = get(API, params=dict(action="query", format="json", prop="imageinfo", iiprop="url|extmetadata|size|mime|metadata", **kw)).json()
    return (r.get("query") or {}).get("pages", {}).values()


os.makedirs("charsrc", exist_ok=True); want = sys.argv[1] if len(sys.argv) > 1 else ""
if want:
    cred = {}
    for item in want.split("|"):
        ad, rest = item.split("=", 1); t, _, cutx = rest.partition("@"); a, d = (cutx or "0+30").split("+")
        for p in info(titles=t):
            i = p["imageinfo"][0]; e = i["extmetadata"]; open("/tmp/a", "wb").write(get(i["url"]).content)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", a, "-t", d, "-i", "/tmp/a", "-ac", "1", "-ar", "32000", "-af", "highpass=f=40,loudnorm=I=-20:TP=-2", "-b:a", "72k", f"charsrc/{ad}.mp3"], check=True)
            cred[ad] = [t, e.get("LicenseShortName", {}).get("value"), re.sub("<[^>]+>", "", e.get("Artist", {}).get("value", "")).strip()[:80]]
    json.dump(cred, open("charsrc/ses.json", "w"), ensure_ascii=False, indent=1); sys.exit()
seen = {}
for q in Q:
    for p in info(generator="search", gsrsearch=q + " filetype:audio", gsrnamespace=6, gsrlimit=20):
        i = p["imageinfo"][0]; e = i["extmetadata"]; lic = e.get("LicenseShortName", {}).get("value", "")
        if p["title"] in seen or not re.search(r"public domain|CC0|CC BY|PD", lic, re.I) or re.search("NC|ND", lic): continue
        seen[p["title"]] = f'{q} | {p["title"]} | {lic} | {i.get("duration") or 0:.0f}s | {i["size"] // 1000}kB | {re.sub("<[^>]+>", "", e.get("ImageDescription", {}).get("value", ""))[:110].strip()}'.replace("\n", " ")
    time.sleep(1)
open("charsrc/ses.txt", "w").write("\n".join(seen.values()))
