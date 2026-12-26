# Project Workspace

[Open the workspace](../web_project_studio/) · [Inspect a flight strip](../web_project_studio/?dataset=rim&strip=10005&at=4.375) · [Try a recording](../web_project_studio/?dataset=bench) · [Layer tree in Storybook](../storybook/?story=bm_map_workspace)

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
- **Survey** accepts timed LAS or LAZ, including gzip wrappers. Select a flight strip and move the timeline, then select a return. A note keeps the source XYZ, strip ID and elapsed seconds. The bundled USGS survey is dated 5 August 2018. Local GPS week seconds and adjusted GPS seconds keep their source convention. For an untimed cloud, use [Map Atlas LiDAR](../web_map_studio/?mode=5).
- **Recording** accepts Recorder NDJSON or JSONL, optionally gzip compressed. Use a stable copy of a finished recording. The [device recorder](../web_signals_studio/recorder/?view=bench) can open a selected take in a workspace. Review the location and camera options before transfer. Scan XY is in sensor metres. The third axis is elapsed seconds. A timestamp alone has no assumed sensor position. Loopback is a simulated device example.

The [Field Signals guide](./signals.md) covers row formats, sampling and clocks. The survey reader samples large files and displays up to a million timed returns. A source can be at most 2 GiB. LAZ is limited to 96 MiB and 25 million input points. Gzip input is limited to 96 MiB and expands to at most 160 MiB for surveys. Recordings have a 32 MiB limit before and after decompression.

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

Local sources start as references. Their identity is the byte length and ordered SHA-256 digests of 8 MiB blocks. **Relink original** checks all blocks, so renaming a file is fine. Recompressing it changes the bytes. Use **Manage dataset** and **Download source** to keep a transferred copy. **Release file** detaches it from this tab. Save again with that original unchecked to remove a retained copy from browser storage.

A second tab cannot overwrite a newer revision. Reopen the latest save or save a copy. Browser storage can be cleared, so export a ZIP before changing devices. If storage is unavailable, use file exports. Local data stays in the browser. Public examples load from this site.

Review the names, notes, coordinates and images before sharing. A PNG may reveal a location, a measurement or a camera still even when the original file is omitted. A blueprint file you explicitly include can contain source sheets. Workspace files are unencrypted.

Version 1 supports 24 datasets, 48 bookmarks and 500 notes per dataset, with a 4 MiB manifest. Each embedded or retained original can use up to 160 MiB, with 384 MiB total. ZIP output is limited to 512 MiB. Keep larger sources as references. Reopen the original ZIP without repacking. The reader accepts the studio's stored entries and checks their paths, sizes and checksums.

## Embed a layer tree

Place the following in a page beside `docs/index.html` and serve it over HTTP. The reusable element renders a stack with two visible children. The first child starts at 40 percent effective opacity.

```html
<bm-layer-tree id="stack" aria-label="Map layers"></bm-layer-tree>
<output id="order"></output>
<script type="module">
  import "./components/project/layer-tree.js";
  import {workspaceKernel} from "./components/project/kernel.js";

  const response = await fetch("./web_map_studio/atlas_workspace.wasm");
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
  const kernel = workspaceKernel(instance.exports);
  const tree = document.getElementById("stack");

  const rows = [
    {id:1, parent:0, role:"folder", name:"Survey", visible:true, opacity:80},
    {id:2, parent:1, role:"cloud", name:"Returns", visible:true, opacity:50},
    {id:3, parent:1, role:"terrain", name:"Relief", visible:true, opacity:100}
  ];
  function render() {
    document.getElementById("order").textContent = tree.plan
      .filter(layer => layer.role !== "folder" && layer.alpha)
      .map(layer => layer.name + " " + Math.round(100 * layer.alpha) + "%")
      .join(" · ") || "No visible layers";
  }
  tree.setLayers(kernel, rows, {selected:2});
  tree.addEventListener("layerchange", render);
  render();
  window.addEventListener("pagehide", () => kernel.close(), {once:true});
</script>
```

Listen for `layerselect` to read `event.detail.id`. A `layerchange` supplies the ID, change kind and a copy of the new rows in `event.detail.layers`. Use `tree.move(-1)` to raise the selection. Call `setLayers` with updated rows to change labels or opacity from an inspector. Each instance has its own WASM arena. Call `kernel.close()` when unmounting.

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

## Verify locally

```sh
sh scripts/build_map_wasm.sh atlas_workspace
node --test scripts/check_workspace.mjs
python3 -m http.server 8000 --directory docs
```

With Playwright Core available, run `node scripts/check_workspace_browser.cjs http://127.0.0.1:8000/` in another terminal. The browser test covers the layer controls, note anchors, relinking, stale saves, exports and transfers from both studios.
