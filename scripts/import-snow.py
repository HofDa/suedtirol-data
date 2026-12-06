# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "rasterio", "requests", "shapely"]
# ///
"""Aggregate the original December 25 MODIS classes without cloud filling."""
import json
from pathlib import Path

import numpy as np
import requests
from rasterio.io import MemoryFile
from rasterio.mask import raster_geometry_mask
from rasterio.warp import transform_geom
from shapely.geometry import shape

DATA = Path(__file__).resolve().parents[1] / "src/data"
STAC = "https://stac.eurac.edu/collections/ALPS_SNOW_map_MODIS/items"
WFS = "https://geoservices1.civis.bz.it/geoserver/ows"


def fetch(url, **params):
    response = requests.get(url, params=params, timeout=90)
    response.raise_for_status()
    return response


def counts(dataset, geometry):
    projected = transform_geom("EPSG:4326", dataset.crs, geometry)
    outside, _, window = raster_geometry_mask(dataset, [projected], crop=True)
    pixels = dataset.read(1, window=window)[~outside]
    if not pixels.size:
        # A tiny settlement may fit between raster cell centres.
        point = shape(projected).representative_point()
        pixels = next(dataset.sample([(point.x, point.y)], indexes=1))
    snow = int(np.count_nonzero(pixels == 1))
    bare = int(np.count_nonzero(pixels == 2))
    return [snow, bare, int(pixels.size) - snow - bare]


def main():
    towns = fetch(WFS, service="WFS", version="2.0.0", request="GetFeature",
                  typeNames="p_bz-AdministrativeUnits:Places-Census", CQL_FILTER="IS_MAIN=1",
                  outputFormat="application/json", srsName="EPSG:4326").json()["features"]
    areas = {f["properties"]["id"]: f["geometry"] for f in
             json.loads((DATA / "municipalities.json").read_text())["features"]}
    centres = {str(f["properties"]["ISTAT_CODE"]).zfill(6): f for f in towns}
    if set(centres) != set(areas) or len(towns) != 116:
        raise ValueError("Incomplete municipal geography")
    places = {}
    for key, f in centres.items():
        p = f["properties"]
        places[key] = {"de": p["NAME_DE"], "it": p["NAME_IT"], "lld": (p["NAME_LD"] or "").strip(),
                       "town": [], "area": []}
    years = list(range(2002, 2026))
    items = []
    for year in years:
        date = f"{year}-12-25"
        matches = fetch(STAC, datetime=f"{date}T00:00:00Z/{date}T23:59:59Z").json()["features"]
        if len(matches) != 1:
            raise ValueError(f"Expected one daily map for {date}")
        item = matches[0]
        items.append(item["id"])
        url = item["assets"]["Snow_cover_classification_map"]["href"]
        with MemoryFile(fetch(url).content) as mem, mem.open() as dataset:
            for key, place in places.items():
                place["town"].append(counts(dataset, centres[key]["geometry"]))
                place["area"].append(counts(dataset, areas[key]))
        print(date, flush=True)
    result = {"years": years, "items": items, "places": places}
    (DATA / "snow.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
