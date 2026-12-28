# Survey History data

## Mount St. Helens terrain

`dome.bin`, `dome.json` and `section.json` derive from J. A. Messerich, S. P. Schilling and R. A. Thompson, [USGS Open-File Report 2008–1169](https://doi.org/10.3133/ofr20081169). The [Blood builder](../../../tools/bm_history_data/src/dome.blood) extracts a 960 m square and one west–east profile from 27 digital elevation models. Heights are in metres NAVD88. The 2000 observation retains month precision. See the [survey guide](../../guides/history.md) for the date sources, masks and sampling method.

## Sentinel-2 scenes

**Contains modified Copernicus Sentinel data 2024.** The [image builder](../../../tools/bm_history_data/src/snow.blood) uses the [Element 84 Sentinel-2 Level-2A COGs](https://registry.opendata.aws/sentinel-2-l2a-cogs/) from tile 10TES. It takes a fixed window, applies a common display transform to three visible bands, aligns class labels and masks invalid samples. `snow.json` lists each Earth Search item ID, UTC time, calendar date and retained sample counts. `snow.bin` stores the compressed RGB and class bytes.

The optional Lake Powell example requests public true-colour assets directly from the provider when selected. The repository holds the scene IDs. **Contains modified Copernicus Sentinel data 2023** applies to derivatives of those images. Keep the corresponding source credit with any exported material.

## Encoding

All grids run north to south, with west to east samples on each row. The manifest origin is the centre of the northwest sample. Both binary assets are gzip streams with chronological frames. The dome uses two planes of unsigned bytes with a two-dimensional predictor. A reconstructed zero is missing. The satellite uses four byte planes with row-wise prediction and a zero class for missing data. The resolution, coordinate system and frame sequence are in the matching JSON files.

Each acquisition has one gzip member. Decompressing the complete file yields the original planes in date order. In `archive.offsets`, consecutive entries mark the first byte of a member and the first byte after it. The final offset gives the file size. Each value in `archive.checksums` is the CRC32 of one compressed member. Keep the index and its binary together when deploying.

The dome index also stores `limits` for the camera. Divide the sample grid into 23 × 23 blocks of up to 21 × 21 samples each, in row order. Each 32-bit word packs the minimum in its high half and the maximum in its low half across **all** surveys. The codes use the same centimetres above 1,900 m as the binary. A zero word marks a block without a measurement. This keeps the view fixed as the timeline loads. Only the decoded samples contribute to the measurements.
