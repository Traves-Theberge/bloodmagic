#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "laspy==2.7.0", "lazrs==0.9.0"]
# ///
"""Extract timed flight strips from the USGS rim.laz used by build_map_sample.py.

Run uv run scripts/build_signals_flights.py /path/to/cache/rim.laz.
Keep the original records, adjusted GPS time, point source ID and WKT.
Take one in sixteen valid returns by acquisition order within each strip,
including both endpoints. Do not synthesize a platform track.
"""
import argparse
import copy
import hashlib
from pathlib import Path
import laspy
import numpy as np

OUT = Path(__file__).resolve().parents[1] / "docs/web_signals_studio/data/rim-passes.laz"
HASH = "c0c2ba91e9b58719aef9a023a317eeb10d3cc7eef9476a74b8a3c0622bea4d3d"


def extract(source):
    with source.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != HASH:
            raise ValueError("Expected USGS 10TES6215, WA_FEMAHQ_2018_D18")
    src = laspy.read(source)
    live = (src.withheld == 0) & ~np.isin(src.classification, [7, 18])
    samples = []
    for line in np.unique(src.point_source_id):
        keep = np.flatnonzero(live & (src.point_source_id == line))
        ordered = keep[np.argsort(src.gps_time[keep], kind="stable")]
        chosen = ordered[::16]
        if chosen[-1] != ordered[-1]:
            chosen = np.append(chosen, ordered[-1])
        samples.append(src.points.array[chosen])
        print(line, len(keep), len(chosen), src.gps_time[chosen[0]], src.gps_time[chosen[-1]])
    points = np.concatenate(samples)
    out = laspy.LasData(copy.deepcopy(src.header), laspy.PackedPointRecord(points, src.point_format))
    out.update_header()
    out.write(OUT)
    if not np.array_equal(laspy.read(OUT).points.array, points):
        raise ValueError("Decoded records differ from the original")
    print(f"{len(points):,} timed returns / {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    extract(parser.parse_args().source)
