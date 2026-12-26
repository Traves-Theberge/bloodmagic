#!/usr/bin/env python3
"""Rebuild the two regional samples from publisher files, entirely offline.

Install numpy, rasterio, pye57 and laspy[lazrs]. See the sample README
for sources, geographic bounds, checksums, attribution and usage.
"""
import argparse
import datetime
import json
from pathlib import Path

import laspy
import numpy as np
import pye57
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from rasterio.windows import from_bounds


def trails(path, out):
    by_id = {f["id"]: f for f in json.loads(path.read_text())["features"]}
    rows = []
    # Keep route numbers stable across different server response orders.
    for key in (14389909, 14361224, 14388348, 14389831, 14390076,
                14392663, 14423332, 14389592, 14388190):
        original = by_id[key]
        shape = original["geometry"]
        assert shape["type"] == "LineString"
        label = original["properties"]["trail_name"].title()
        coords = [[round(x, 7), round(y, 7)] for x, y in shape["coordinates"]]
        rows.append(dict(type="Feature", id=key, properties=dict(name=label),
                         geometry=dict(type="LineString", coordinates=coords)))
    assert sum(len(r["geometry"]["coordinates"]) for r in rows) == 3162
    data = dict(type="FeatureCollection", features=rows)
    (out / "trails.geojson").write_text(json.dumps(data, separators=(",", ":")) + "\n")


def surface(path, out):
    # Transform the same 16 km square for every rebuild. Store decimetres
    # in a signed 16-bit band with an explicit scale and metre units.
    grid = np.full((1600, 1600), np.nan, dtype="float32")
    frame = from_origin(552700, 5122900, 10, 10)
    with rio.open(path) as src:
        assert src.crs.to_epsg() == 4269
        area = from_bounds(-122.39, 46.08, -122.045, 46.30, src.transform)
        area = area.round_offsets().round_lengths()
        reproject(source=src.read(1, window=area), destination=grid,
                  src_transform=src.window_transform(area), src_crs=src.crs,
                  dst_crs="EPSG:32610", dst_transform=frame, src_nodata=src.nodata,
                  dst_nodata=np.nan, resampling=Resampling.bilinear)
    assert np.isfinite(grid).all() and 0 < grid.min() < grid.max() < 3000
    z = np.rint(grid * 10).astype("int16")
    with rio.open(out / "terrain.tif", "w", driver="GTiff", width=1600, height=1600,
                  dtype="int16", count=1, compress="deflate", predictor=2, tiled=True,
                  blockxsize=256, blockysize=256, transform=frame, crs="EPSG:32610+5703",
                  GEOTIFF_VERSION="1.1") as dest:
        dest.scales = (0.1,)
        dest.set_band_unit(1, "m")
        dest.update_tags(CREDIT="USGS 3DEP n47w123", VERTICAL_REFERENCE="NAVD88")
        dest.write(z, 1)


def tunnel(path, out):
    data = pye57.E57(str(path))
    meta = data.get_header(0)
    assert data.scan_count == 1 and np.array_equal(meta.rotation_matrix, np.eye(3))
    assert not meta.translation.any()
    scan = data.read_scan_raw(0, ignore_unsupported_fields=True)
    assert len(scan["cartesianX"]) == 327263
    header = laspy.LasHeader(point_format=2, version="1.2")
    header.scales = [0.0001] * 3
    header.offsets = [-300, 300, 1490]
    header.generating_software = "BloodMagic"
    header.system_identifier = "Hamdi 2026 / Bedretto / CC BY 4"
    header.creation_date = datetime.date(2026, 12, 26)
    cloud = laspy.LasData(header)
    cloud.x, cloud.y, cloud.z = (scan["cartesian" + c] for c in "XYZ")
    cloud.red, cloud.green, cloud.blue = (np.array(scan["color" + name], np.uint16) * 257
                                          for name in ("Red", "Green", "Blue"))
    cloud.number_of_returns = np.ones(len(cloud.points), np.uint8)
    cloud.return_number = np.ones(len(cloud.points), np.uint8)
    cloud.write(out / "bedretto.laz")
    assert np.array_equal(laspy.read(out / "bedretto.laz").xyz, cloud.xyz)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("trails", "dem", "scan"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1]
                        / "docs" / "web_project_studio" / "data")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    trails(args.trails, args.out)
    surface(args.dem, args.out)
    tunnel(args.scan, args.out)


if __name__ == "__main__":
    main()
