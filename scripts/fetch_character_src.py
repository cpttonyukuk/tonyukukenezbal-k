#!/usr/bin/env python3
"""MakeHuman CC0 paketlerini indirir; katalog ya da seçilen parçaları charsrc/ altına çıkarır.

Kullanım: fetch_character_src.py            -> katalog (adlar + küçük resimler)
          fetch_character_src.py a/b c/d    -> yolu bu parçaları içeren dosyalar (dokular en çok 2048 px)
"""
import io
import os
import re
import sys
import zipfile

import requests
from PIL import Image, ImageDraw

PACKS = ["makehuman_system_assets", "bodyparts05", "hats01", "skins02", "shirts01", "pants01", "shoes01", "eyebrows01"]
S = requests.Session()
S.headers["User-Agent"] = "enez-balik-oyunu/1.0 (github.com/cpttonyukuk/tonyukukenezbal-k)"


def main():
    want = sys.argv[1:]
    os.makedirs("charsrc", exist_ok=True)
    listing, thumbs = [], []
    for pack in PACKS:
        page = S.get(f"https://static.makehumancommunity.org/assets/assetpacks/{pack}.html", timeout=60).text
        links = re.findall(r'href="?([^" >]+\.zip)', page)
        print(pack, links)
        url = next((u for u in links if "files." in u), links[0])
        z = zipfile.ZipFile(io.BytesIO(S.get(url, timeout=900).content))
        for i in z.infolist():
            n = i.filename
            if i.is_dir():
                continue
            listing.append(f"{pack}\t{i.file_size}\t{n}")
            if not want and n.endswith(".thumb") and any(k in n for k in ("clothes", "skins", "hair", "beard", "eyebrow")):
                try:
                    thumbs.append((pack, n, Image.open(io.BytesIO(z.read(n))).convert("RGB").resize((128, 128))))
                except Exception as e:
                    print("thumb", n, e)
            if want and any(w in n for w in want) and ".." not in n:
                out = os.path.join("charsrc", pack, n)
                os.makedirs(os.path.dirname(out), exist_ok=True)
                data = z.read(n)
                if n.lower().endswith((".png", ".jpg", ".jpeg", ".tif")):
                    im = Image.open(io.BytesIO(data))
                    im.thumbnail((2048, 2048), Image.LANCZOS)
                    im.save(os.path.splitext(out)[0] + ".png")
                else:
                    open(out, "wb").write(data)
    open("charsrc/liste.txt", "w", encoding="utf-8").write("\n".join(listing))
    if thumbs:
        w = 10
        sheet = Image.new("RGB", (w * 150, (len(thumbs) // w + 1) * 150), "white")
        d = ImageDraw.Draw(sheet)
        for k, (p, n, im) in enumerate(thumbs):
            x, y = k % w * 150, k // w * 150
            sheet.paste(im, (x + 10, y))
            d.text((x + 2, y + 130), f"{k} " + os.path.basename(n)[:-6][:20], fill="black")
        sheet.save("charsrc/katalog.png")
        open("charsrc/katalog.txt", "w").write("\n".join(f"{k}\t{p}\t{n}" for k, (p, n, _) in enumerate(thumbs)))


if __name__ == "__main__":
    main()
