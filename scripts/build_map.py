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
GRID = 256  # yükseklik ızgarası: GRID x GRID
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


def fetch_dem():
    lons = np.linspace(BBOX[0], BBOX[2], GRID)
    lats = np.linspace(BBOX[3], BBOX[1], GRID)  # kuzeyden güneye
    LON, LAT = np.meshgrid(lons, lats)
    grid = np.zeros((GRID, GRID), dtype=np.float64)

    for la in range(math.floor(BBOX[1]), math.ceil(BBOX[3])):
        for lo in range(math.floor(BBOX[0]), math.ceil(BBOX[2])):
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


def fetch_osm():
    s, w, n, e = BBOX[1], BBOX[0], BBOX[3], BBOX[2]
    query = f"""[out:json][timeout:180];
(
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|service|track)$"]({s},{w},{n},{e});
  way["building"]({s},{w},{n},{e});
  way["natural"="coastline"]({s},{w},{n},{e});
  way["waterway"~"^(river|stream|canal)$"]({s},{w},{n},{e});
  way["natural"="water"]({s},{w},{n},{e});
);
out geom;"""
    headers = {
        "User-Agent": "enez-balik-oyunu-map-builder/1.0 (github.com/cpttonyukuk/tonyukukenezbal-k)",
        "Accept": "application/json",
    }
    r = requests.post(OVERPASS, data={"data": query}, headers=headers, timeout=300)
    r.raise_for_status()

    feats = {"roads": [], "buildings": [], "coast": [], "water": []}
    for el in r.json().get("elements", []):
        if el.get("type") != "way" or "geometry" not in el:
            continue
        pts = [[round(p["lon"], 4), round(p["lat"], 4)] for p in el["geometry"]]
        tags = el.get("tags", {})
        if "highway" in tags:
            feats["roads"].append(pts)
        elif "building" in tags:
            feats["buildings"].append(pts)
            feats.setdefault("building_h", []).append(building_height(tags))
        elif tags.get("natural") == "coastline":
            feats["coast"].append(pts)
        else:
            feats["water"].append(pts)
    return feats


def main():
    print("Yükseklik verisi (Copernicus DEM) indiriliyor...")
    dem = fetch_dem()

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
