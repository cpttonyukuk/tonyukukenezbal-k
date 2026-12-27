#!/usr/bin/env python3
"""Poly Haven'dan (CC0) doku ve gökyüzü indirir, WebP'ye sıkıştırıp assets/ altına yazar.

Her yuva için tercih sırasıyla kimlikler denenir; ilk bulunan kullanılır.
"""
import io
import json
import os

import requests
from PIL import Image

API = "https://api.polyhaven.com"
S = requests.Session()
S.headers["User-Agent"] = "enez-balik-oyunu/1.0 (github.com/cpttonyukuk/tonyukukenezbal-k)"
TEX = {
    "concrete": ["concrete_floor_worn_001", "concrete_floor_02", "concrete_floor_01"],
    "asphalt": ["asphalt_02", "asphalt_04", "asphalt_01"],
    "sand": ["coast_sand_01", "sand_01", "aerial_beach_01"],
    "grass": ["sparse_grass", "aerial_grass_rock", "leafy_grass"],
    "rock": ["rock_boulder_dry", "rock_face_03", "rock_06"],
    "plaster": ["white_plaster_02", "painted_plaster_wall", "beige_wall_001"],
    "tiles": ["clay_roof_tiles_02", "roof_09", "clay_roof_tiles"],
    "planks": ["weathered_brown_planks", "wood_planks_grey", "old_planks_02"],
    "metal": ["corrugated_iron_02", "corrugated_iron", "box_profile_metal_sheet"],
}
SKY = ["kloofendal_48d_partly_cloudy_puresky", "kloofendal_43d_clear_puresky", "syferfontein_18d_clear_puresky"]


def get(url):
    r = S.get(url, timeout=120)
    r.raise_for_status()
    return r


def main():
    os.makedirs("assets", exist_ok=True)
    names = get(f"{API}/assets?t=textures").json()
    keys = ("concrete", "asphalt", "sand", "grass", "rock", "plaster", "roof", "plank", "corrugated", "metal", "beach", "coast")
    print("LISTE", " ".join(sorted(n for n in names if any(k in n for k in keys))))
    credits = {}
    for slot, ids in TEX.items():
        aid = next((i for i in ids if i in names), None)
        if not aid:
            print("YOK", slot)
            continue
        f = get(f"{API}/files/{aid}").json()
        for out, key, size, q in (("diff", "Diffuse", 1024, 80), ("nor", "nor_gl", 1024, 86), ("rough", "Rough", 512, 78)):
            if key not in f:
                print("  eksik harita", aid, key)
                continue
            im = Image.open(io.BytesIO(get(f[key]["1k"]["jpg"]["url"]).content)).convert("RGB")
            if im.width > size:
                im = im.resize((size, size), Image.LANCZOS)
            path = f"assets/{slot}_{out}.webp"
            im.save(path, quality=q, method=6)
            print("  ", path, os.path.getsize(path) // 1024, "KB", aid)
        credits[slot] = aid
    skies = get(f"{API}/assets?t=hdris").json()
    aid = next(i for i in SKY if i in skies)
    f = get(f"{API}/files/{aid}").json()
    with open("assets/sky.hdr", "wb") as o:
        o.write(get(f["hdri"]["1k"]["hdr"]["url"]).content)
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(io.BytesIO(get(f["tonemapped"]["url"]).content)).convert("RGB").resize((4096, 2048), Image.LANCZOS)
    im.save("assets/sky.webp", quality=82, method=6)
    credits["sky"] = aid
    with open("assets/CREDITS.json", "w", encoding="utf-8") as o:
        json.dump({"kaynak": "https://polyhaven.com", "lisans": "CC0", "dosyalar": credits}, o, indent=2)
    print("TOPLAM KB", sum(os.path.getsize(f"assets/{n}") for n in os.listdir("assets")) // 1024)


if __name__ == "__main__":
    main()
