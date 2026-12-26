# Interchange sample data

The [studio](../index.html) serves local copies of the two Midtown extracts. It makes no live requests to transit or building services. Use the [field guide](../../guides/interchange.md) for the input schema and interaction model.

## Midtown schedule

`midtown.json` contains selected records from MTA New York City Transit’s [regular subway GTFS feed](https://www.mta.info/developers). The archive was retrieved on December 26, 2026. Its feed version is `20261028-fall-2026-pick-with-long-term-supplements`, with dates November 1, 2026 through May 15, 2027. The [MTA data feed terms](https://www.mta.info/developers/terms-and-conditions) apply to these records. The studio is an independent demonstration. Use official sources for travel information.

[build_midtown.py](../../../scripts/build_midtown.py) selects the Weekday service ID and contiguous sections of routes 7, 1, E, F, R, 6 and GS. The 124 runs overlap 08:00–08:30 local schedule time on these sections. This keeps calls on either side of the window. The data includes one short turn on R. The file preserves selected stop names, coordinates, station IDs, trip and shape IDs and scheduled arrival and departure values. Each line stores the common shape once, in the order of direction 0. Stops reference exact vertices. The markers, distances and paths through time are computed by the viewer.

This slice does not represent a specific date, all service, measured vehicle positions or track depth. The simulation omits calendar overrides, disruptions, real-time changes and speed variations within a leg. Its route names use plain text. The layout and symbols are original to BloodMagic.

## Midtown buildings

`blocks.bin` is derived from NYC Office of Technology and Innovation [Building Footprints](https://data.cityofnewyork.us/City-Government/Building-Footprints/5zhs-2jue/about_data), retrieved from NYC Open Data on December 26, 2026. See the [City metadata](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md) and [NYC terms of use](https://www.nyc.gov/home/terms-of-use.page).

[build_city_blocks.py](../../../scripts/build_city_blocks.py) keeps feature code 2100, projects to a flat grid about longitude −73.9858°, latitude 40.7556° and rotates the axes by 29°. It scales longitude by 84,438 and latitude by 111,054 metres per degree. It crops by centroid, converts roof heights from feet, skips 13 records without usable heights, repairs and simplifies polygons at 0.65 m, snaps to decimetres and triangulates roofs. The file contains 9,073 polygon extrusions. One building may have multiple parts. Windows, illumination and the flat ground plane are schematic.

The binary starts with ASCII `BM01` and a little-endian 32-bit count. Each solid begins with four little-endian 16-bit unsigned values for vertex count, roof triangle count, height in decimetres and ring count. Ring lengths precede signed 16-bit XY pairs in decimetres, followed by the local 16-bit triangle indices. The first ring is the exterior. The client builds the walls from those contours.

## Rebuild the extracts

Save the following inputs outside the source tree. The upstream feeds change over time. A current download may select different runs, require new stop lists or produce different massing. The commands assume the repository root as the current directory.

```sh
out="$(mktemp -d)"
curl --fail --location --output "$out/subway.zip" \
  https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip
curl --fail --location --compressed --get \
  'https://data.cityofnewyork.us/resource/5zhs-2jue.geojson' \
  --data-urlencode '$select=the_geom,height_roof,feature_code,last_status_type' \
  --data-urlencode '$where=within_box(the_geom,40.784,-74.018,40.727,-73.950)' \
  --data-urlencode '$limit=45000' --data-urlencode '$order=doitt_id' \
  --output "$out/midtown.geojson"
python3 scripts/build_midtown.py "$out/subway.zip" "$out/midtown.json"
python3 -m venv "$out/venv"
"$out/venv/bin/python" -m pip install shapely==2.2.0
"$out/venv/bin/python" scripts/build_city_blocks.py "$out/midtown.geojson" "$out/blocks.bin"
```

The original geometry build used Shapely 2.2.0 and GEOS 3.14.1. The SHA-256 values below identify the inputs and outputs of this example.

| File | SHA-256 |
| --- | --- |
| subway.zip | `acb122715bd90aeacf61f4559722ccf0b7de9c63317200a6dd7480246488f1e6` |
| midtown.geojson | `e164bbc4f07b20fa250a9b6457d9511e2fea1622d5c865e3013678e2b17db405` |
| midtown.json | `3e142cb4c01060237bdd643f018f25fbd1df66bfca5e3a6a95e074d35c46d935` |
| blocks.bin | `12c8e0fcf5e18a9aba11a5c6b20dfc6bc0a3cd9733c7a28b0ef1d66200779b1f` |

## Parcel exchange

`parcel.json` is an original, fictional floor plan and timing example distributed under the [repository license](../../../LICENSE). It uses local metres, four routes, eighteen illustrative runs and 265 equipment and wall boxes. It contains no site survey or production telemetry.
