# Project Workspace

[Open the workspace](../web_project_studio/) · [Inspect a flight strip](../web_project_studio/?dataset=rim&strip=10005&at=4.375) · [Try a recording](../web_project_studio/?dataset=bench) · [Trail Survey](../web_trail_inspector/) · [Cloud Section](../web_cloud_inspector/?bookmark=3) · [Inspect a tunnel](../web_project_studio/?dataset=bedretto) · [Layer tree in Storybook](../storybook/?story=bm_map_workspace)

## Leave a note on a floor

1. Open **Cascade 17** and select **Vertical services** under Bookmarks. Drag to orbit, Shift-drag to pan and scroll to zoom. Change **Floor spread** to separate the storeys.
2. Expand **Structure** and **Storeys**. Select a floor, choose **Add annotation**, then pick a point on the floor. You can also select a device and choose **Annotate here**.
3. Give the note a label and choose **Add note**. Change the spread. The pin follows the floor and keeps the same model coordinates.
4. Choose **Save view**. Change the camera, hide a folder and recall the bookmark. The view restores the pose, layer order, opacity, visibility and selected note. Editing a note updates its text for every view. Removing a note leaves the views in place.
5. Choose **Export** and **Review package** for an editable project with a CSV and a PNG for the current view and each bookmark of the active dataset. Open the ZIP directly with **Open**.

The six-storey station and its utility network are fictional. Its terrain and returns are USGS 3DEP observations at Mount St. Helens. The orthophoto comes from NAIP. The [blueprint guide](./blueprints.md) covers the site registration and the source surveys.

## Bring a dataset

Use **New** to start a project, **Add** to include a dataset and **Open** to restore an existing workspace. Every dataset has its own view, layer stack, notes and bookmarks. Switching datasets preserves each coordinate frame and clock.

- **Blueprint** accepts calibrated `.blueprint.json` projects up to 128 MiB. Pick **Export** and **Open in Workspace** in [Blueprint Studio](../web_blueprint_studio/) to transfer a vector copy. Sheet images stay in the drawing tab. The viewer uses local metres. Exploding the floors changes only their display positions.
- **Survey** accepts timed LAS or LAZ, including gzip wrappers. Select a flight strip and move the timeline, then select a return. A note keeps the source XYZ, strip ID and elapsed seconds. The bundled USGS survey is dated 5 August 2018. Local GPS week seconds and adjusted GPS seconds keep their source convention.
- **Point cloud** opens LAS and LAZ without GPS channels or with one constant GPS time as static surveys. For a timed file, select **Inspect as a static point cloud**. Use **Manage dataset** to label local XYZ in metres or feet. Labels do not rescale coordinates. The plotted section assumes Cartesian XYZ with the same units on all axes.
- **Route** accepts GPX and line GeoJSON. Pair it with an elevation GeoTIFF to compare the path with terrain.
- **Recording** accepts Recorder NDJSON or JSONL, optionally gzip compressed. Use a stable copy of a finished recording. The [device recorder](../web_signals_studio/recorder/?view=bench) can open a selected take in a workspace. Review the location and camera options before transfer. Scan XY is in sensor metres. The third axis is elapsed seconds. A timestamp alone has no assumed sensor position. Loopback is a simulated device example.

The [Field Signals guide](./signals.md) covers row formats, sampling and clocks. The survey reader samples large files and displays up to a million points. The cloud inspector reports the input and displayed counts. Selection and section exports refer to the displayed sample. A source can be at most 2 GiB. LAZ is limited to 96 MiB and 25 million input points. Gzip input is limited to 96 MiB and expands to at most 160 MiB for surveys. Recordings have a 32 MiB limit before and after decompression.

## Trail Survey

[Open Monitor Ridge](../web_trail_inspector/?section=4&distance=3000) or [start in plan](../web_trail_inspector/?section=4&distance=3000&view=plan). Trail Survey pairs nine Forest Service trail sections around Mount St. Helens with a USGS elevation grid. The same Blood view runs on desktop and in the browser. It shares a WebAssembly module with the [layer inspector](#embed-a-layer-tree).

1. Select a section in the list, click a line on the map or use **[** and **]**. Drag the profile to move the station. With the chart focused, use the arrow keys for a one percent step or add Shift for ten percent. Home and End go to the limits.
2. Drag the map to orbit. Shift-drag to pan and scroll to zoom. **P** changes between plan and oblique. **R** resets the camera. The vertical scale control exaggerates relief for inspection. The readout, profile and export keep measured heights.
3. Press **L** for layers. Use the arrows to select and expand, Space to toggle visibility and plus or minus for opacity. Shift with Up or Down reorders siblings. **Z** and **Y** undo and redo edits.
4. Use **N** to pin a field note at the current station and **B** to save a view. Enter saves and Escape cancels. A saved view restores the camera, station and layers.
5. Press **E** to export the selected section as CSV, the current screen as PNG or the whole survey as a project. A ZIP includes local source files. Sample data travels by reference. A JSON manifest holds references only. To open a local manifest, load the same originals first.

Press **O** to open a local GPX or GeoJSON. To add elevations, open the track first, then choose **Elevation grid**. Browser users can also drop one file at a time. The files stay on the device. A different grid that would invalidate a pinned height is rejected. Keep tracks under 16 MiB, GeoTIFF grids under 64 MiB and single-route packages under 96 MiB. See [route inputs and limits](#follow-a-trail) for supported coordinates and height handling. For projects that combine several datasets, use [Project Workspace](../web_project_studio/).

Place this iframe beside `docs/index.html` or prefix the source with `https://voidfab.github.io/bloodmagic/` for use on another site. The optional `section` is zero-based and `distance` is in metres from the start of that section. Links can address the bundled survey only.

```html
<iframe title="Monitor Ridge elevation survey"
  src="./web_trail_inspector/?section=4&amp;distance=3000"
  width="100%" height="740" style="display:block;border:0"></iframe>
```

From the repository root, build the desktop host and choose a workflow. The first three commands use the bundled assets. The local example expects your own track and elevation grid. On macOS you can also select files in a system dialog.

```sh
blood build project_workspace.main --release --opt 3 -o ./project_workspace
./project_workspace --trails
./project_workspace --trails --query '?section=4&distance=3000' --csv ridge.csv
./project_workspace --trails --track walk.gpx --terrain hill.tif --zip walk.zip
./project_workspace --trails --project walk.zip --png walk.png
```

Use `./project_workspace --trails --memory` for the desktop replay, including resize and replacement of a local survey. Use `bm_measure --trails` and `bm_measure --trails --memory` for the [component benchmarks](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_benchmark/README.md) on the same fixtures.

## Follow a trail

Open [Mount St. Helens](../web_project_studio/?dataset=trails). The workspace loads nine Forest Service sections with 3,162 vertices and a USGS elevation grid. **Monitor Ridge** starts with the cursor 3 km along the line. Drag across the lower plot or use **Distance**. The orange trace follows the same station in the map. Select another line in the scene or choose **Route** in the inspector. Consecutive sections with the same trail name stay independent.

Choose **Annotate**, then select the route or plot to pin the distance, longitude, latitude and height reference. Choose **Export** and **Selected route · CSV** to keep the sampled profile. A blank height indicates a missing measurement. Ground estimates derived from terrain can differ from a bridge, tunnel or actual tread. Check conditions and access with the land manager.

For your own data, use **Add**, **Local file** and one of the following inputs.

- **GeoJSON** accepts WGS 84 LineString and MultiLineString geometries in longitude, latitude order. The optional third coordinate is in metres. Points and polygons are ignored.
- **GPX** accepts track segments and routes. Each track segment with at least two positions stays separate. Waypoints, times and extensions do not contribute to the profile.
- **Elevation GeoTIFF** is optional. Choose it in the same dialog as the route. A grid replaces track heights in the displayed profile and leaves the source file intact. Use a single elevation band up to 16 megapixels with a supported reference such as EPSG 4326, 3857 or WGS 84 UTM. Declared metres, international feet and US survey feet convert to metres. An unspecified unit defaults to metres. The sampler honours the source height scale, offset and masked cells. No vertical datum transformation is applied.

The map uses a locally scaled Mercator plane. Horizontal stationing integrates short steps on the WGS 84 ellipsoid along each coordinate segment. Height does not contribute to that distance. The profile preserves all route vertices and adds terrain samples up to a total of 200,000. With partial coverage the tilted trace breaks at missing heights. Switch to **Plan** to see the full line. A route without heights has a distance axis only.

Use a regional extract up to 300 km across, 16 MiB, 256 sections, 150,000 vertices and 5,000 km total. Keep individual legs under 100 km and latitude within approximately ±85.05°. A track may cross the antimeridian. A single elevation grid must stay on one side.

## Cloud Section

[Open the tunnel survey](../web_cloud_inspector/) or [look along the cutting plane](../web_cloud_inspector/?bookmark=4). The desktop and web inspectors use the same Blood view. Both start with [Pooya Hamdi’s Bedretto survey](#inspect-a-tunnel). Select **Crown detail** for a one percent band containing 9,403 returns.

1. Drag to orbit, Shift-drag to pan and scroll to zoom. **P** switches to plan. **F** looks along the normal to the cutting plane. Press it again to return. **C** cycles the available colors and **R** resets the camera.
2. Drag **Position**, **Angle** or **Width**. The bracket keys move the plane. Focus a slider with Tab for arrow, Shift-arrow, Home and End controls. Blue and orange identify opposite sides of the midplane. A break in the chart omits empty space while preserving the same scale on both sides.
3. Pick a point in the overview to move the band to it. Pick a point in the plot to keep the plane fixed. Press **N** to pin its XYZ and the cut, or **B** to name the view. **L** opens Layers. **Z** and **Y** undo and redo.
4. Press **I** or choose **Open → Scan details**. Compare the source count with the displayed returns, check the sampling step and read the horizontal and vertical EPSG codes when declared. On a local scan, changing the unit label leaves coordinates unchanged.
5. Press **E** for a section CSV, project ZIP, snapshot PNG or JSON manifest. The CSV uses the original source grid. A ZIP carries the original local file. A manifest requires that same file to be open. The built-in example travels by reference.

Open or drop one LAS, LAZ, LAS.gz or LAZ.gz file up to 88 MiB. The decoder selects at most one million records in source order with a fixed step and excludes withheld samples. GPS time is optional. Use the [field recorder](../web_signals_studio/recorder/) for timed flight strips. A single-cloud project can be up to 96 MiB. Keep projects with multiple datasets in [Project Workspace](../web_project_studio/).

Place this iframe beside `docs/index.html` to show Crown detail. The optional `bookmark` addresses a saved example view from 1 through 5. Override its `view` with `orbit`, `plan` or `face`. The `angle` runs from 0 to 180 degrees counterclockwise from source X. The `cut` position runs from 0 to 1 and `width` from 0.0001 to 1. Both are fractions of the observed span perpendicular to the plane.

```html
<iframe title="Bedretto tunnel section"
  src="./web_cloud_inspector/?bookmark=3&amp;view=face"
  width="100%" height="740" style="display:block;border:0"></iframe>
```

Build the shared native host from the repository root. The local example uses the bundled airborne survey as a separate input.

```sh
blood build project_workspace.main --release --opt 3 -o ./project_workspace
./project_workspace --cloud
./project_workspace --cloud --query '?bookmark=3&view=face' --csv crown.csv
./project_workspace --cloud --scan docs/web_signals_studio/data/rim-passes.laz --zip rim.zip
./project_workspace --cloud --project rim.zip --png rim.png
./project_workspace --cloud --memory --alternate --frames frames.csv > footprint.csv
```

The last command alternates the two scans. Omit `--alternate` to exercise reuse of identical source bytes. The [benchmark guide](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_benchmark/README.md) covers native and WASM timings, memory checkpoints and the separately measured cost of drawing a frame.

## Inspect a tunnel

Open [Bedretto](../web_project_studio/?dataset=bedretto) for a terrestrial laser scan of a Swiss tunnel. The dataset contains all 327,263 returns in the 10 cm subsample. **Parallel passages** shows two cuts in one plane. The slashes in the plot mark omitted empty space. The axes on each side use the same scale.

1. Choose **Junction** or **Crown detail**. Slide **Section** to translate the band. **Cut angle** rotates its horizontal axis counterclockwise from source X. **Band width** sets its thickness as a percentage of the observed perpendicular span.
2. Choose **Face cut** under Orientation for a head-on view that tracks the band. The bookmark with the same name dims the surrounding cloud. Blue, cream and orange mark signed offsets across the band. Orbit to leave that view.
3. Select a point in either view. Choosing a point in the 3D overview moves the section to that return. Choosing one in the plot preserves the cut. **Annotate here** stores its original XYZ, angle, width and band position.
4. Choose **Export** and **Section points · CSV**. Each row includes the displayed index, sample stride, original XYZ, angle, station and signed offset from the centre plane. Station X′ starts at the projection of the cloud bounding-box centre. Z is the original source height. The local Swiss coordinates do not describe depth below ground or align with the Washington terrain.

The sample adapts [Pooya Hamdi's 2026 Bedretto dataset](https://doi.org/10.3929/ethz-c-000801363) from E57 to LAZ under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original RGB is uniform. Intensity and class are absent. See the [sample sources and conversion steps](../web_project_studio/data/README.md) for credits, geographic bounds and the rebuild command.

## Arrange layers

The first row draws on top. Drag a row over the upper or lower half of a sibling to place it before or after that sibling. With a row focused, press Alt and Up or Down. Moving a folder moves the entire branch. Hiding a folder preserves each child's visibility. Collapsing it changes only the list. A disabled eye indicates that the source lacks the corresponding data.

Undo and redo affect the current session. A continuous drag counts as one edit. Adding or removing a dataset starts a fresh history. Bookmarks and annotations travel with the project. The undo history stays in the tab.

## Choose what travels

| Action | Result |
| --- | --- |
| Save | A revision in this browser's IndexedDB on the current origin. Choose each local source to retain. |
| References only | A JSON manifest with layer settings, notes, bookmarks and source fingerprints. |
| Workspace | A ZIP with the manifest, all notes as CSV, a file list and any originals you select. |
| Review package | A workspace ZIP plus numbered views of the active dataset at 1600, 2400 or 3840 pixels wide. |
| Current view | A single 16:10 PNG with optional annotation labels. |
| Annotations | CSV for every dataset. Read the frame column before using the coordinates. |
| Selected route | CSV of all stations on the current line, including gaps. |
| Section points | CSV of the displayed points inside the current band. |

Use **Manage dataset** to record a local source credit for views and exports. A route and its elevation file have separate checkboxes and fingerprints. Keep either file, both files or just references. Relink the track and terrain in order if both are missing.

Local sources start as references. Their identity is the byte length and ordered SHA-256 digests of 8 MiB blocks. **Relink original** checks all blocks, so renaming a file is fine. Recompressing it changes the bytes. Use **Manage dataset** and **Download source** to keep a transferred copy. **Release file** detaches it from this tab. Save again with that original unchecked to remove a retained copy from browser storage.

A second tab cannot overwrite a newer revision. Reopen the latest save or save a copy. Browser storage can be cleared, so export a ZIP before changing devices. If storage is unavailable, use file exports. Local data stays in the browser. Public examples load from this site.

Review the names, notes, coordinates and images before sharing. A PNG may reveal a location, a measurement or a camera still even when the original file is omitted. A blueprint file you explicitly include can contain source sheets. Workspace files are unencrypted.

Version 1 supports 24 datasets, 48 bookmarks and 500 notes per dataset, with a 4 MiB manifest. Each embedded or retained original can use up to 160 MiB, with 384 MiB total. ZIP output is limited to 512 MiB. Keep larger sources as references. Reopen the original ZIP without repacking. The reader accepts the studio's stored entries and checks their paths, sizes and checksums.

## Read and save projects in Blood

Add [bm_project](../api/bm_project.html) to your package. `open` accepts a version 1 JSON manifest or a stored workspace ZIP. It verifies the document and each embedded original before returning anything. The source ranges refer to the exact input buffer. Keep it alive while using them.

This example writes a new ZIP containing the same manifest data and attached originals. It generates a fresh README and notes CSV. It leaves the images out, so a saved review cannot accidentally present obsolete views as current.

```blood
fn save_copy(bytes:[u8]) -> Vec<u8> fails {bm_project.Issue} {
    let doc=bm_project.open(bytes)?
    let out=bm_project.Review.begin(doc.project)?
    for source in doc.originals {
        out.attach(source.key,bytes[source.start..source.end])?
    }
    bm_project.Review.finish(move out)?
}
```

For a reference-only copy, skip the calls to `attach`. To send pictures, pass `Review.image` one PNG for the current view, then one per bookmark of the focused dataset, in order. Use `Review.reuse` with an empty or previously consumed `std.bytes.Bytes` buffer to avoid growing a second archive on each save. [bm_stored_zip](../api/bm_stored_zip.html) implements stored ZIP32 on both native Blood and WebAssembly.

Wrap edits with `History.begin` and `History.finish`. A drag can update the camera repeatedly inside that pair. A changed view adds one undo step and an invalid view rolls back. Call `History.travel` for undo and pass `true` for redo. Clear history when changing the set of attached datasets. Undo stores only metadata, up to 48 snapshots and 8 MiB per direction.

Run the [native and WASM benchmarks](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_benchmark/README.md) with the same trail, terrain and tunnel files to compare opening, repacking, undo and layer resolution. The `--project --memory` run separates the first export from the next one.

## Embed a layer tree

[Inspect Cascade 17](../web_layer_inspector/) or [open the lift lobby in plan](../web_layer_inspector/?tag=PTZ-203&view=plan). The six-storey demonstration building and its equipment are illustrative. The floor selector, inspector and drawing run in Blood on desktop and in WebAssembly.

Place this example beside `docs/index.html` and serve it over HTTP. To use the public version on another site, set the iframe source to `https://voidfab.github.io/bloodmagic/web_layer_inspector/` with the same optional parameters.

```html
<iframe title="Cascade 17 layers and equipment"
  src="./web_layer_inspector/?tag=CAM-201&amp;view=plan"
  width="100%" height="630" style="display:block;border:0"></iframe>
```

- Select a floor or a mark. **Plan** isolates the current floor. **Orbit** returns to the previous view. **Show all** brings the other levels back. Distances and note coordinates always use the actual building, regardless of floor spread.
- To start on a particular storey, use `?level=3&isolate=1`. Floor numbers start at 1. A recognized device tag selects its own floor. Camera sectors illustrate view direction and angle, with no visibility or occlusion analysis.
- In Layers, use Up and Down to move the selection, Left and Right to fold and expand, Space to toggle visibility, and Shift with Up or Down to move a row. Plus and minus adjust opacity. A folded folder still draws its contents.
- In the drawing, drag to orbit, Shift-drag to pan and scroll to zoom. Use the bracket keys to step through placements. P toggles plan, I isolates, L switches panels in narrow views and R resets. Z and Y undo and redo document edits.

The iframe replaces the old `<bm-layer-tree>` embed. It has no element methods or events. For a custom tree, use [bm_layer_tree](../api/bm_layer_tree.html) with [bm_project](../api/bm_project.html). `Tree.prepare` and `Tree.draw` consume the same resolved rows as [bm_blueprint_view](../api/bm_blueprint_view.html). Route pointer targets through `Tree.activate`, `Tree.opacity` and `Tree.drag`. `Change.View` updates navigation and `Change.Document` changes the stack.

[Read a drawing](../api/bm_blueprint.html) with `bm_blueprint.load(bytes)`. It consumes a version 1 vector export or its gzip representation. The model uses registration and elevation to lift the drawing into metres. It includes doors, cameras, tags and zones. Keep the exported drawing if you need its original sheet images or editor camera presets.

```sh
blood build project_workspace.main --release --opt 3 -o ./project_workspace
./project_workspace --query '?level=3&isolate=1'
./project_workspace --query '?tag=PTZ-203&view=plan' --png plan.png
./project_workspace --smoke
./project_workspace --memory > desktop-memory.csv
blood build project_workspace_surface --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o docs/web_layer_inspector/layers.wasm
blood test bm_blueprint bm_blueprint_view bm_layer_tree bm_workspace project_workspace_wasm --timeout 180
```

The browser build links a single `env.blood_present_rgba` callback. It lends the completed Blood frame to the [shared loader](../shared/blood_surface.js) for a synchronous upload. For an independent host that supplies its own output buffer, build `project_workspace_wasm` with the same flags. That module uses `frame` and has no browser imports.

Use `bm_measure --layers` and `bm_measure --layers --memory` for the [matching benchmark workloads](https://github.com/voidfab/bloodmagic/blob/main/tools/bm_benchmark/README.md). The frame measurements include the controls and drawing. Browser presentation and window management are separate costs.

The desktop `--memory` replay also exercises the window host and image upload on a 1× offscreen surface. It runs twelve edit sequences, then twelve round trips from 1440 × 886 to 1920 × 1080, 390 × 844 and back. Each CSV row includes the RGBA byte count and the highest process RSS recorded so far, when available. Add `--wait` for external sampling. The program pauses after each row until it receives one byte on standard input.

## Resolve a stack in Blood

Add [bm_map_workspace](../api/bm_map_workspace.html) to the package dependencies. Rows are in preorder. Use positive unique IDs, zero for a root parent and integer opacity from zero through 100.

```blood
let layers = [
    bm_map_workspace.Layer { id: 1, parent: 0,
        folder: true, visible: true, opacity: 80 },
    bm_map_workspace.Layer { id: 2, parent: 1,
        folder: false, visible: true, opacity: 50 }
]
let plan = [bm_map_workspace.LayerState {
    depth: 0, effective: 0.0
}; 2]
let ok = bm_map_workspace.resolve_layers(layers, mut plan)
```

When `ok` is true, the child has depth 1 and effective opacity 0.4. The resolver accepts up to 512 rows and 16 levels and leaves the output untouched on failure. `ProjectView.project` projects local XYZ into screen coordinates and signed depth. `ProjectView.anchor` inverts a picked screen point on a specified horizontal plane. An edge-on plane has no unique inverse.

## Read a route in a component

Add [bm_route_profile](../api/bm_route_profile.html) to read track bytes without a window or browser. Each GPX segment or GeoJSON line has its own distance axis. The returned sample contains a WGS 84 point and an optional height in metres. A missing elevation remains `.None`.

```blood
fn halfway(bytes:[u8]) -> Option<bm_route_profile.Sample> {
    let .Ok(routes) = try bm_route_profile.read(bytes,.GPX) else {return .None}
    let first = routes.lines[0]
    first.at(first.length()*0.5)
}
```

For a profile without a relief map, select a section and call `measure` with the GeoTIFF bytes. It reads a window around the sample positions with a margin for interpolation. Compressed tiles and strips can extend beyond that window. The example uses `trails.geojson` and `terrain.tif` from `docs/web_project_studio/data/`. Section 4 is Monitor Ridge.

```blood
fn ridge(track:[u8], grid:[u8]) -> Option<bm_route_profile.Sample> {
    let .Ok(lines) = try bm_route_profile.read(track,.GeoJSON) else {return .None}
    let .Ok(line) = try lines.section(4) else {return .None}
    let .Ok(result) = try line.measure(grid) else {return .None}
    result.routes.lines[0].at(3000.0)
}
```

For an interactive terrain panel, use [bm_section_view](../api/bm_section_view.html). The scene keeps the shaded relief alongside measured stations and their coordinate frame. Render the paths and profile from the same station. `Routes.profile` can also reuse an already opened `Terrain` for additional routes.

```blood
fn survey(track:[u8], grid:[u8]) -> Option<bm_section_view.Scene> {
    let .Ok(lines) = try bm_route_profile.read(track,.GeoJSON) else {return .None}
    let .Ok(terrain) = try bm_route_profile.Terrain.open(grid) else {return .None}
    let .Ok(scene) = try bm_section_view.Scene.survey(lines,terrain) else {return .None}
    .Some(move scene)
}
```

For a complete inspector, [bm_workspace](../api/bm_workspace.html) expects the condensed, body and monospace fonts in that order, followed by the example GeoJSON and GeoTIFF. The [Trail Survey page](../web_trail_inspector/) lists the exact paths in `data-files`. A local track can then replace the example through `Trails.upload`.

```blood
fn open_survey(move files:Vec<Vec<u8>>) -> Option<bm_workspace.Trails> {
    let .Some(app) = bm_workspace.Trails.load(move files,1440,886) else {return .None}
    let _ = app.route("?section=4&distance=3000")
    let _ = app.frame()
    .Some(move app)
}
```

## Section a cloud in Blood

Read the display attributes from compressed bytes once. The section holds the point buffer and an index into it. Call `s.update(cut)` to sweep the plane without decoding the scan again. Use `s.at(i)` for a return in the band, `s.locate(i)` for a source sample in the displayed cloud and `s.cloud.points[i].record(s.cloud.stride)` for its zero-based position in the original file, including withheld records.

```blood
fn crown(bytes:[u8]) -> Option<bm_cloud_section.Survey> {
    let .Ok(data) = try bm_point_cloud.geometry(bytes) else {return .None}
    let cut = bm_cloud_section.Cut {position:0.32,angle:105.0,width:0.01}
    let .Ok(s) = try bm_cloud_section.Survey.new(move data,cut) else {return .None}
    .Some(move s)
}
```

Use [bm_laz.Batches](../api/bm_laz.html) when you need raw LAS records one chunk at a time. Keep the byte slice intact and consume each batch before advancing. Choose [bm_point_cloud.read](../api/bm_point_cloud.html) to retain acquisition strips, return flags and GPS time. [bm_section_view](../api/bm_section_view.html) draws the projected plane and fits the linked plot.

## Verify locally

```sh
blood test bm_project bm_stored_zip bm_map_workspace --timeout 180
blood test bm_route_profile bm_section_view bm_workspace project_workspace_wasm --timeout 180
blood test bm_laz bm_point_cloud bm_point_view bm_cloud_section field_recorder_wasm --timeout 180
sh scripts/build_map_wasm.sh atlas_workspace
node --test scripts/check_workspace.mjs scripts/check_routes.mjs
python3 -m http.server 8000 --directory docs
```

With Playwright Core available, run `node scripts/check_workspace_browser.cjs http://127.0.0.1:8000/` in another terminal. The browser test covers the layer controls, note anchors, relinking, stale saves, exports and transfers from both studios. Run `node scripts/check_sections_browser.cjs http://127.0.0.1:8000/` to verify both public field samples, a local GPX, paired source relinking and software rendering.
