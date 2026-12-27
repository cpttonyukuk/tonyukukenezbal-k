#!/usr/bin/env python3
"""Wikimedia Commons'tan serbest lisanslı balık fotoğrafı arar (katalog) ya da seçilenleri indirir.
fetch_fish_src.py                -> katalog;  fetch_fish_src.py "File:..|File:.." -> 1800 px kopyalar"""
import io, json, os, re, sys, time
import requests
from PIL import Image, ImageDraw
API = "https://commons.wikimedia.org/w/api.php"
S = requests.Session(); S.headers["User-Agent"] = "enez-balik-oyunu/1.0 (https://github.com/cpttonyukuk/tonyukukenezbal-k)"
Q = {"levrek": ["Dicentrarchus labrax", "European seabass fish"], "cipura": ["Sparus aurata", "gilthead seabream"], "kefal": ["Mugil cephalus"]}


def get(url, **kw):
    for k in range(8):
        r = S.get(url, timeout=120, **kw)
        if r.status_code == 200: return r
        print(r.status_code, url[:90], r.headers.get("retry-after")); time.sleep(min(60, int(r.headers.get("retry-after") or 5 * (k + 1))))
    r.raise_for_status()


def info(**kw):
    r = get(API, params=dict(action="query", format="json", prop="imageinfo", iiprop="url|extmetadata|size|mime", **kw)).json()
    if "error" in r or "query" not in r: print("API", kw, str(r)[:300])
    return (r.get("query") or {}).get("pages", {}).values()


def main():
    os.makedirs("charsrc", exist_ok=True); want = sys.argv[1] if len(sys.argv) > 1 else ""; meta = []; th = []
    if want:
        for p in info(titles=want, iiurlwidth=1920):
            i = p["imageinfo"][0]; b = get(i.get("thumburl") or i["url"]).content; n = re.sub(r"\W+", "_", p["title"][5:-4]) + ".png"
            Image.open(io.BytesIO(b)).convert("RGBA").save("charsrc/" + n); meta.append((n, p["title"])); time.sleep(1)
        json.dump(meta, open("charsrc/secilen.json", "w")); return
    for sp, qs in Q.items():
        seen = set()
        for q in qs:
            for p in info(generator="search", gsrsearch=q, gsrnamespace=6, gsrlimit=50, iiurlwidth=330):
                i = p["imageinfo"][0]; e = i["extmetadata"]; lic = e.get("LicenseShortName", {}).get("value", "")
                if p["title"] in seen or "image" not in i["mime"] or not re.search(r"public domain|CC0|CC BY|PD", lic, re.I) or re.search(r"NC|ND", lic): continue
                seen.add(p["title"])
                try: im = Image.open(io.BytesIO(get(i["thumburl"]).content)).convert("RGB")
                except Exception as x: print(p["title"], x); continue
                im.thumbnail((230, 170)); th.append((sp, p["title"], lic, im)); time.sleep(.5)
                meta.append(dict(k=len(th) - 1, sp=sp, t=p["title"], lic=lic, w=i["width"], h=i["height"], by=re.sub("<[^>]+>", "", e.get("Artist", {}).get("value", ""))[:80].strip()))
    for sp in Q:
        L = [(k, t) for k, t in enumerate(th) if t[0] == sp]; W = 7; sh = Image.new("RGB", (W * 240, (len(L) // W + 1) * 190), "white"); d = ImageDraw.Draw(sh)
        for n, (k, t) in enumerate(L): sh.paste(t[3], (n % W * 240, n // W * 190)); d.text((n % W * 240 + 2, n // W * 190 + 172), f"{k} {t[2]} {t[1][5:30]}", fill="black")
        sh.save(f"charsrc/{sp}.png")
    json.dump(meta, open("charsrc/katalog.json", "w"), ensure_ascii=False, indent=0)


main()
