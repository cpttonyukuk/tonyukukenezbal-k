#!/usr/bin/env python3
"""Enez haritasını OpenStreetMap + Copernicus DEM verisinden üretir.

Kullanım (repo kökünden):
    pip install requests rasterio numpy
    python3 scripts/build_map.py

Çıktı: data/enez-map.json  (hedef: 5 MB altı)

Not: BBOX değeri yaklaşıktır. Enez ilçesinin tamamını kapsayacak şekilde
ayarlandı; gerekirse düzeltilebilir.
"""
import json
import math
import os
import sys

import numpy as np
import rasterio
import requests

# min_lon, min_lat, max_lon, max_lat (yaklaşık, doğrulanacak)
BBOX = (25.95, 40.60, 26.35, 40.85)
GRID = 512  # genel yükseklik ızgarası (yaklaşık 60 m aralık)
PATCH_GRID = 128  # konum çevresi: ince ızgara
PATCH_HALF_M = 1600  # konum merkezinden her yöne (m), yaklaşık 25 m aralık
OUT = os.path.join("data", "enez-map.json")
OVERPASS = "https://overpass-api.de/api/interpreter"
MAX_MB = 5.0


def dem_tile_url(lat0, lon0):
    """Copernicus DEM 1x1 derecelik tile adresi (sol alt köşeye göre)."""
    name = f"Copernicus_DSM_COG_10_N{lat0:02d}_00_E{lon0:03d}_00_DEM"
    return (
        "/vsicurl/https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/"
        f"{name}/{name}.tif"
    )


def fetch_dem(bbox=BBOX, size=GRID):
    lons = np.linspace(bbox[0], bbox[2], size)
    lats = np.linspace(bbox[3], bbox[1], size)  # kuzeyden güneye
    LON, LAT = np.meshgrid(lons, lats)
    grid = np.zeros((size, size), dtype=np.float64)

    for la in range(math.floor(bbox[1]), math.ceil(bbox[3])):
        for lo in range(math.floor(bbox[0]), math.ceil(bbox[2])):
            mask = (LAT >= la) & (LAT < la + 1) & (LON >= lo) & (LON < lo + 1)
            if not mask.any():
                continue
            pts = list(zip(LON[mask], LAT[mask]))
            try:
                with rasterio.open(dem_tile_url(la, lo)) as src:
                    vals = np.array([v[0] for v in src.sample(pts)], dtype=np.float64)
            except Exception as exc:  # tile yoksa (ör. deniz) 0 kabul edilir
                print(f"  UYARI: tile N{la} E{lo} okunamadı ({exc}); 0 kabul edildi")
                vals = np.zeros(mask.sum())
            grid[mask] = np.nan_to_num(vals, nan=0.0)

    grid[grid < -1000] = 0  # nodata değerleri deniz seviyesine çek
    return grid


DEFAULT_LEVEL_M = 3.0
DEFAULT_BUILDING_H = 6.0


def building_height(tags):
    """OSM etiketlerinden bina yüksekliği (m). Yoksa kat sayısından ya da varsayılandan."""
    h = tags.get("height", "")
    try:
        return round(float(h.replace("m", "").strip()), 1)
    except ValueError:
        pass
    try:
        return round(float(tags["building:levels"]) * DEFAULT_LEVEL_M, 1)
    except (KeyError, ValueError):
        return DEFAULT_BUILDING_H


def fetch_patches():
    """Dört konumun çevresi için ince yükseklik ızgaraları."""
    with open(os.path.join("data", "locations.json"), encoding="utf-8") as f:
        locs = json.load(f)["locations"]
    out = []
    for loc in locs:
        dlat = PATCH_HALF_M / 110574
        dlon = PATCH_HALF_M / (111320 * math.cos(math.radians(loc["lat"])))
        bbox = (loc["lon"] - dlon, loc["lat"] - dlat, loc["lon"] + dlon, loc["lat"] + dlat)
        dem = fetch_dem(bbox, PATCH_GRID)
        out.append({
            "id": loc["id"],
            "bbox": [round(v, 6) for v in bbox],
            "grid": PATCH_GRID,
            "dem_m": np.round(dem, 1).ravel().tolist(),
        })
    return out


def simplify(pts, tol_m):
    """Douglas-Peucker: tol_m metreden küçük sapmaları at, 5 haneye (~1 m) yuvarla."""
    k = 111320 * math.cos(math.radians(40.72))
    xy = [(p[0] * k, p[1] * 110574) for p in pts]
    keep = {0, len(pts) - 1}
    if len(pts) > 3 and pts[0] == pts[-1]:
        keep.add(max(range(len(xy)), key=lambda i: math.dist(xy[i], xy[0])))
    order = sorted(keep)
    stack = list(zip(order, order[1:]))
    while stack:
        a, b = stack.pop()
        ax, ay = xy[a]
        dx, dy = xy[b][0] - ax, xy[b][1] - ay
        length = math.hypot(dx, dy)
        best, bi = tol_m, None
        for i in range(a + 1, b):
            px, py = xy[i][0] - ax, xy[i][1] - ay
            d = abs(px * dy - py * dx) / length if length else math.hypot(px, py)
            if d > best:
                best, bi = d, i
        if bi is not None:
            keep.add(bi)
            stack += [(a, bi), (bi, b)]
    return [[round(pts[i][0], 5), round(pts[i][1], 5)] for i in sorted(keep)]


def fetch_osm():
    s, w, n, e = BBOX[1], BBOX[0], BBOX[3], BBOX[2]
    query = f"""[out:json][timeout:180];
(
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|service|track)$"]({s},{w},{n},{e});
  way["building"]({s},{w},{n},{e});
  way["natural"="coastline"]({s},{w},{n},{e});
  way["waterway"~"^(river|stream|canal)$"]({s},{w},{n},{e});
  way["natural"="water"]({s},{w},{n},{e});
  way["man_made"~"^(pier|breakwater|groyne|quay|lighthouse)$"]({s},{w},{n},{e});
  way["natural"~"^(beach|wood|scrub|wetland|sand)$"]({s},{w},{n},{e});
  way["landuse"~"^(forest|farmland|residential|harbour|industrial)$"]({s},{w},{n},{e});
  way["leisure"="marina"]({s},{w},{n},{e});
);
out geom;"""
    headers = {
        "User-Agent": "enez-balik-oyunu-map-builder/1.0 (github.com/cpttonyukuk/tonyukukenezbal-k)",
        "Accept": "application/json",
    }
    r = requests.post(OVERPASS, data={"data": query}, headers=headers, timeout=300)
    r.raise_for_status()

    feats = {"roads": [], "buildings": [], "coast": [], "water": [], "harbour": [], "areas": []}
    for el in r.json().get("elements", []):
        if el.get("type") != "way" or "geometry" not in el:
            continue
        pts = [[round(p["lon"], 6), round(p["lat"], 6)] for p in el["geometry"]]
        tags = el.get("tags", {})
        if "highway" in tags:
            feats["roads"].append(pts)
        elif "building" in tags:
            feats["buildings"].append(pts)
            feats.setdefault("building_h", []).append(building_height(tags))
        elif tags.get("natural") == "coastline":
            feats["coast"].append(pts)
        elif "man_made" in tags or tags.get("leisure") == "marina":
            feats["harbour"].append({"kind": tags.get("man_made", "marina"), "pts": pts})
        elif "waterway" in tags or tags.get("natural") == "water":
            feats["water"].append(pts)
        else:
            kind = tags.get("natural") or tags.get("landuse")
            feats["areas"].append({"kind": kind, "pts": pts})
    feats["roads"] = [simplify(p, 1.0) for p in feats["roads"]]
    feats["water"] = [simplify(p, 2.0) for p in feats["water"]]
    feats["areas"] = [{"kind": a["kind"], "pts": simplify(a["pts"], 6.0)} for a in feats["areas"]]
    return feats


def main():
    print("Yükseklik verisi (Copernicus DEM) indiriliyor...")
    dem = fetch_dem()
    patches = fetch_patches()

    print("Harita verisi (OpenStreetMap) indiriliyor...")
    feats = fetch_osm()
    print(
        f"  yol: {len(feats['roads'])}, bina: {len(feats['buildings'])}, "
        f"kıyı: {len(feats['coast'])}, su: {len(feats['water'])}"
    )

    out = {
        "bbox": BBOX,
        "grid": GRID,
        "dem_m": np.round(dem).astype(int).ravel().tolist(),
        "patches": patches,
        "features": {k: v for k, v in feats.items()},
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)

    size_mb = os.path.getsize(OUT) / 1e6
    print(f"Yazıldı: {OUT} ({size_mb:.2f} MB)")
    if size_mb > MAX_MB:
        print(
            f"UYARI: {MAX_MB} MB sınırı aşıldı. Bina sayısını azaltın "
            "veya koordinat hassasiyetini düşürün."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
