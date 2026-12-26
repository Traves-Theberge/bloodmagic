"""Extract aligned weekday segments from a local MTA regular subway GTFS.

The output is a selection of trips with the Weekday service ID. It retains
the published times, coordinates and identifiers, including short turns.
"""
import csv
import io
import json
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

# Ordered as direction_id 0 in this feed. Keep short services if their
# stops and geometry form a contiguous subsequence of the common trace.
LINES = {
    "7": "726 725 724 723",
    "1": "130 129 128 127 126 125",
    "E": "A30 A28 A27 A25 D14 F12 F11",
    "F": "D18 D17 D16 D15 F12 F11",
    "R": "R19 R18 R17 R16 R15 R14 R13 R11",
    "6": "634 633 632 631 630 629",
    "GS": "901 902",
}
LO, HI = "08:00:00", "08:30:00"


def rows(archive, name):
    with archive.open(name + ".txt") as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))


def position(row, key):
    return [float(row[key + "_lon"]), float(row[key + "_lat"])]


def extract(archive):
    feed = next(rows(archive, "feed_info"))
    stops = {r["stop_id"]: r for r in rows(archive, "stops")}
    paths = defaultdict(list)
    for r in rows(archive, "shapes"):
        paths[r["shape_id"]].append((int(r["shape_pt_sequence"]), position(r, "shape_pt")))
    lines = {k: v.split() for k, v in LINES.items()}
    trips = {r["trip_id"]: r for r in rows(archive, "trips")
             if r["service_id"] == "Weekday" and r["route_id"] in lines}
    visits = defaultdict(list)
    for r in rows(archive, "stop_times"):
        key = r["trip_id"]
        if key in trips:
            parent = stops[r["stop_id"]]["parent_station"]
            if parent in lines[trips[key]["route_id"]]:
                visits[key].append((int(r["stop_sequence"]), parent,
                                    r["arrival_time"], r["departure_time"]))

    result = []
    for code, ids in lines.items():
        runs = []
        geometry = {}
        for key, calls in visits.items():
            trip = trips[key]
            if trip["route_id"] != code:
                continue
            calls.sort()
            if len(calls) < 2 or calls[-1][-1] < LO or calls[0][-2] > HI:
                continue
            reverse = trip["direction_id"] == "1"
            order = [c[1] for c in (calls[::-1] if reverse else calls)]
            start = ids.index(order[0])
            assert order == ids[start:start + len(order)], (key, order)
            path = [p for i, p in sorted(paths[trip["shape_id"]])]
            if reverse:
                path.reverse()
            index = [path.index(position(stops[id_], "stop")) for id_ in order]
            for i, (a, b) in enumerate(zip(index, index[1:])):
                assert a < b
                segment = path[a:b + 1]
                assert geometry.setdefault(start + i, segment) == segment, key
            runs.append({"id": key, "shape": trip["shape_id"], "reverse": reverse,
                         "first": ids.index(calls[0][1]),
                         "times": [[a, b] for _, _, a, b in calls]})

        points, markers = [], []
        for i, id_ in enumerate(ids):
            markers.append({"id": id_, "name": stops[id_]["stop_name"], "vertex": len(points)})
            if i + 1 < len(ids):
                points.extend(geometry[i][:-1])
        points.append(position(stops[ids[-1]], "stop"))
        for marker in markers:
            assert points[marker["vertex"]] == position(stops[marker["id"]], "stop")
        runs.sort(key=lambda r: (r["times"][0][0], r["id"]))
        result.append({"id": code, "points": points, "stops": markers, "runs": runs})
        print(code, len(points), len(markers), len(runs),
              sum(len(r["times"]) < len(ids) for r in runs), "short")
    return {"version": 1, "name": "Midtown Manhattan",
            "source": feed["feed_publisher_name"], "edition": feed["feed_version"],
            "coordinates": "WGS84", "window": [LO, HI], "lines": result}


if __name__ == "__main__":
    with ZipFile(sys.argv[1]) as input_feed:
        data = extract(input_feed)
    Path(sys.argv[2]).write_text(json.dumps(data, separators=(",", ":")) + "\n")
