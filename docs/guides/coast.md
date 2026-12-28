# Coast and elevation grids

[Open Coast](../web_map_studio/coast.html) · [Play the tour](../web_map_studio/coast.html?tour=1) · [Compare infrared and elevation](../web_map_studio/coast.html?scene=kauai&band=7&split=0.48&water=1&model=1) · [Generate an island](../web_map_studio/coast.html?scene=island&seed=1337)

Coast puts an elevation grid, the imagery above it and an A–B profile in one view. Start with Kauai, where the same section crosses the seabed and a mountain range. The elevations use mean high water as zero. The terrain comes from the 2012 model and the optical scene dates to 2023. Treat differences along the shore with care.

## Follow a ridge

1. Choose **Play tour** or press **T**. Space pauses, the left and right arrows step between stops, and **Explore here** or Enter keeps the current camera and selection. Escape restores the view you started from. The tour uses the active survey, including a local grid.
2. Press **D** to switch between plan and 3D. Drag to orbit in 3D or pan in plan. Shift-drag pans either view. Use the wheel, pinch or **+** and **−** to zoom. Home fits the grid. Press **F** to hide tools.
3. Move A and B on the map, or press **P** and pick two cells. Select a station on the graph to locate it in the terrain. **I** opens the sample details. **B** opens section, depth line and contour controls. A gap in a profile means elevation is missing there.
4. Choose **Analysis** and open **Layers** with **L**. Slope is in degrees. Aspect points downhill, clockwise from grid north. Flat ground has no aspect. Change the sun angle under **Settings** with **O**.
5. Choose **Imagery** and press **C** to drag a divider across the same terrain. Near infrared appears red in the colour infrared composite. Use the scene classification layer to check where the satellite saw clouds or shadow. Imagery loads on demand when you first open a spectral layer or start the Kauai tour.
6. Try **Level water** in 3D, then switch it off to inspect the seabed. Vertical exaggeration and the water surface affect the drawing only. The height threshold counts valid cell footprints at or above the chosen height. It cannot predict flood extent or sea connectivity.

Press **1**, **2** or **3** for Terrain, Analysis or Imagery. **R** resets the current survey. Use Tab and Shift-Tab to reach controls, arrows to adjust and Enter to select. Press **?** for help.

## Use your own survey

Press **G** for **Data source**, then **Open file**. The browser reads the file locally. Sharing stays off for local data. Use **Local grid** to return to it after viewing a sample or **Unload** to discard it. A failed replacement leaves the previous survey intact.

- A single-band elevation GeoTIFF needs square, north-up cells and a supported WGS 84 or NAD83 UTM zone. Projected positions are in metres. Coast converts recognised vertical foot units to metres and assumes metres if the elevation unit is absent. Reproject a latitude/longitude raster before opening it.
- An Arc/Info ASCII grid uses local metres. Supply matching `xllcorner` and `yllcorner` or `xllcenter` and `yllcenter` keys. Write the northernmost row first. The default missing value is `-9999`.
- Each side must be 2 to 4,096 cells. The grid can contain at most 2,097,152 cells, with at least one valid height. The file limit is 32 MiB before and after optional gzip decompression.
- A local grid supplies heights only. For simulated imagery, choose **Generated island**. A seed from 1 to 4,294,967,295 reproduces the 1,024 × 704 grid at 40 m spacing. The thermal and radar channels belong exclusively to that simulation.

Save this small example as `ridge.asc`. The middle row contains a missing sample.

```text
ncols 5
nrows 3
xllcorner 0
yllcorner 0
cellsize 30
NODATA_value -9999
0 12 28 15 3
1 19 -9999 17 4
2 11 24 14 2
```

## Save the result

**Export** or **E** offers a 3,840 × 2,160 PNG plate, a 16 × 9 inch PDF, section CSV and ASCII elevation grid. Projected grids also support GeoTIFF slope in degrees and height in metres where the vertical reference can be preserved. ASCII retains the origin and spacing but loses the CRS. Export the GeoTIFF to keep the projected coordinates.

The CSV includes along-section distance and the coordinates of the sampled cell centres. Missing quantities are empty. Open Kauai imagery before exporting to include reflectances and scene classes or to enable the masked land NDVI GeoTIFF. Use **Open share link in browser** for a link to a sample view with its camera, section and layer.

## Run in Blood

From the repository root, try these commands with the checked-in sample data.

```sh
blood run coast_studio.main -- --tour
blood run coast_studio.main -- --query '?scene=kauai&band=8&split=0.45' --plate coast.png
blood run coast_studio.main -- --query '?scene=island&seed=1701' --section island.csv
blood run coast_studio.main -- --grid ridge.asc --query '?model=1&band=3' --png ridge.png
blood run coast_studio.main -- --profile
blood run bm_wasm_build.main -- coast_surface
blood test libs/maps/bm_coast libs/ui/bm_coast_view tools/bm_coast_data examples/coast_studio web/coast_wasm
```

`--png` captures the interface. Use `--plate`, `--pdf`, `--section`, `--ascii`, `--dem`, `--slope` or `--ndvi` for an export. The native file dialogues use macOS. For scripted use, pass input and output paths explicitly.

[**bm_coast**](../api/bm_coast.html) supplies the grid, surface gradients, section samples and file formats. [**bm_coast_view**](../api/bm_coast_view.html) supplies the CPU renderer, map picking, shared controls and tour. The native host and the browser run the same Blood code. Both use the source grid for measurements even when the renderer reduces detail during motion.

## Where the sample comes from

Both sources use a common grid of 1,024 × 832 cells in WGS 84 / UTM zone 4N (EPSG 32604). The northwest outer corner is 414,000 m east and 2,463,720 m north. Cell centres are 60 m apart, with the first centre 30 m inside both edges.

**Terrain.** The [NOAA NCEI Kauai coastal elevation model](https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ngdc.mgg.dem%3A3550) combines topography and bathymetry relative to mean high water. The 2012 model has a one-third arc-second grid. The sample takes every third source row and column, bilinearly samples that subset at each UTM cell centre and rounds to 0.25 m for storage. This precision describes the encoding. Actual survey accuracy varies. Do not use this sample for navigation.

**Optical.** Contains modified Copernicus Sentinel data 2023. See the [13 January Sentinel-2B acquisition](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/S2B_T04QDK_20230113T211912_L2A) and [Sentinel data notice](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice). The pack stores rounded mean digital numbers (DN) across each footprint. B04, B03, B02 and B08 average 6 × 6 samples. B11 averages 3 × 3. Missing input masks the corresponding output band. For this scene, surface reflectance is `(DN - 1000) / 10000`.

**Masks.** Each cell records its central scene classification (SCL) and the set of all nine underlying classes. A clear footprint permits vegetation, bare ground and water only. Land NDVI excludes every footprint containing water. It uses `(B08 - B04) / (B08 + B04)` on reflectances, with both bands nonnegative and a positive denominator. The sample has 378,816 valid land NDVI cells.

## Rebuild the sample

The studio needs only the two packed files. To reproduce them, download the source subsets and the six full optical files (about 521 MB together) into a scratch directory outside the repository. Run the following from the repository root in a POSIX shell. The reducer verifies input lengths, hashes and registration before writing. If a server truncates a response, download the named input again.

```sh
work="$(mktemp -d)"
cache="$work/input"
out="$work/output"
mkdir -p "$cache" "$out"
dem=https://www.ngdc.noaa.gov/thredds/dodsC/regional/kauai_13_mhw_2012.nc
for i in 0 1 2 3 4 5 6 7
do
  start=$((2304 + 768 * i))
  stop=$((start + 765))
  curl --disable --globoff -fsSL --retry 3 \
    "${dem}.dods?Band1[${start}:3:${stop}][5760:3:13056]" \
    -o "$cache/row-$stop.dods" || exit 1
done
scene=https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/4/Q/DK/2023/1/S2B_T04QDK_20230113T211912_L2A/
for band in B04 B03 B02 B08 B11 SCL
do
  curl --disable -fsSL --retry 3 "${scene}${band}.tif" \
    -o "$cache/kauai-$band.tif" || exit 1
done
blood run bm_coast_data.main -- all "$cache" "$out"
cmp "$out/kauai-height.gz" docs/web_map_studio/data/coast/kauai-height.gz
cmp "$out/kauai-optical.gz" docs/web_map_studio/data/coast/kauai-optical.gz
```

Use `terrain` or `optics` in place of `all` to rebuild just one file. Keep the original downloads in the scratch directory.
