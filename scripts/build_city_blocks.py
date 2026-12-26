"""Build the flat-ground Midtown massing preview from a local NYC OTI extract.

Pass the Building Footprints GeoJSON described in the sample notes and an
output file. Requires Shapely 2.1 or later. No network access.
"""
import json
import math
import struct
import sys
from pathlib import Path

from shapely import (affinity, constrained_delaunay_triangles, get_parts,
                     make_valid, orient_polygons, set_precision)
from shapely.geometry import shape


def local(geometry):
    """Fixed tangent approximation shared with the studio. Units are metres."""
    result = affinity.translate(geometry, xoff=73.9858, yoff=-40.7556)
    result = affinity.scale(result, xfact=84438, yfact=111054, origin=(0, 0))
    return affinity.rotate(result, 29, origin=(0, 0))


def ring_points(ring):
    return [(round(x * 10), round(y * 10)) for x, y in ring.coords[:-1]]


def pack(polygon, height):
    # Store roof vertices once. The same ordered contours generate the walls.
    face = orient_polygons(polygon)
    rings = [ring_points(r) for r in (face.exterior, *face.interiors)]
    points = [v for ring in rings for v in ring]
    ids = {v: i for i, v in enumerate(points)}
    triangles = list(get_parts(constrained_delaunay_triangles(face)))
    assert math.isclose(sum(t.area for t in triangles), face.area, abs_tol=.01)
    indices = [ids[v] for t in triangles for v in ring_points(t.exterior)]
    block = struct.pack("<4H", len(points), len(triangles), height, len(rings))
    block += struct.pack(f"<{len(rings)}H", *(len(r) for r in rings))
    block += b"".join(struct.pack("<hh", *p) for p in points)
    block += struct.pack(f"<{len(indices)}H", *indices)
    return block


def build(src, dest):
    blocks = []
    missing = 0
    for feature in json.loads(src.read_bytes())["features"]:
        prop = feature["properties"]
        if str(prop["feature_code"]) != "2100":
            continue
        geometry = shape(feature["geometry"])
        lon, lat = geometry.centroid.coords[0]
        if abs(lon + 73.9858) > .032 or abs(lat - 40.7556) > .025:
            continue
        projected = local(geometry)
        x, y = projected.centroid.coords[0]
        if abs(x) > 1840 or abs(y) > 1790:
            continue
        feet = float(prop["height_roof"] or 0)
        if not 0 < feet < 2500:
            missing += 1
            continue
        clean = set_precision(make_valid(projected).simplify(.65), .1)
        for polygon in get_parts(clean):
            if polygon.geom_type == "Polygon" and polygon.area >= 12:
                blocks.append(pack(polygon, max(1, round(feet * 3.048))))
    dest.write_bytes(struct.pack("<4sI", b"BM01", len(blocks)) + b"".join(blocks))
    print(len(blocks), "extrusions,", missing, "records without usable heights,",
          dest.stat().st_size, "bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
