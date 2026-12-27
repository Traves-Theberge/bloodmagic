# Spatial Console Architecture (`bm_spatial_console`)

Interactive Blood windows mounted inside a 3D environment require portable scheduling, geometry, camera ergonomics, and cross-panel messaging contracts that stay independent of any single windowing or GPU backend. `libs/ui/bm_spatial_console` (`caps: []`, `test_caps: []`) implements the pure-Blood core for Layers 3–6 on top of `bm_scene3d` and `bm_agent_control`.

## 8-Layer Architecture

| Layer | Responsibility | Status |
| --- | --- | --- |
| **L1** | Native raster, depth/stencil, blit mipmaps, `16x` anisotropic sampling, and `CAMetalLayer` swapchain | Phase B (native Metal extension) |
| **L2** | Native OS windowing, vsync pacing, raw pointer-lock deltas, keyboard/IME events, or multi-panel host ABI | Phase B (window adapter / host ABI v6) |
| **L3** | Offscreen `PanelSurfacePool`, damage unioning, idle `0 Hz` sleep, frustum sleep, and VRAM budget caps | **Shipped (`bm_spatial_console`)** + GPU raster in Phase A |
| **L4** | `PlanarQuad` and `CylindricalArc` 3D mounts, analytic ray-to-UV picking, pointer capture, scroll/key/IME arbitration | **Shipped (`bm_spatial_console`)** |
| **L5** | Seated `SwivelChairRig`, neck envelope clamps, critically damped transitions, `InspectDetent` framing, glare fade | **Shipped (`bm_spatial_console`)** |
| **L6** | Cycle-guarded `SpatialIntentBus` unifying human panel clicks and `bm_agent_control` commands | **Shipped (`bm_spatial_console`)** |
| **L7** | Zero-copy external media and window surface ingestion (`importExternalTexture` / `IOSurfaceRef` NV12) | Phase A (WebGPU) / Phase B (native Metal) |
| **L8** | Split UI-legibility vs. diegetic 3D shading (`16x` anisotropy, selective bloom mask, glare fade) | Phase A (WebGPU HDR stage) |

## What `bm_spatial_console` Ships Today (L3–L6)

- **Layer 3 — `PanelSurfacePool`:** Validates dimensions (`1..4096`), DPR (`0.25..4.0`), cadence, and resident RGBA8 + mip-chain VRAM estimates. `plan_frame` guarantees `0` repaints for idle `EventDriven` panels, preserves `dirty = true` while off-frustum so re-entry catches up immediately, prevents starvation once `age_ticks >= STARVATION_AGE_THRESHOLD`, and enforces both `max_repaints_per_frame` and hard `total_vram_budget` caps.
- **Layer 4 — `SpatialPanel` & `SpatialInputRouter`:** Supports `PlanarQuad` and concave/convex `CylindricalArc` geometries with `+X` right, `+Y` up, `-Z` forward local coordinates. `raycast_panels` transforms rays in `f64`, rejects backfaces and grazing rays (`|dot| < 1e-6`), and breaks near ties by smallest `panel_id`. `SpatialInputRouter` captures pointers on press, projects dragged moves clamped to `[0, logical_w/h]` even off the bezel, arbitrates scrollable hovers vs. camera scroll, and enforces `Esc` releasing `PanelFocused` before requesting `InspectDetent` exit.
- **Layer 5 — `SwivelChairRig`:** Clamps seated head angles to `yaw ∈ [-120°, +120°]` and `pitch ∈ [-42°, +38°]`, advances an analytical critically damped spring (`dt_s <= 0.1`, zero overshoot), computes exact `max(d_h, d_w)` framing in `compute_inspect_distance`, fades `glass_glare_factor` from `1.0` to `0.15` in `InspectDetent`, and records non-hijacking `AlertHint` cues without stealing focus.
- **Layer 6 — `SpatialIntentBus`:** Bounded FIFO ring (`cap <= 256`) with drop-oldest overflow accounting, monotonic `seq` IDs, deterministic ascending `panel_id` fan-out, cycle guard (`hop_depth <= 4` and `(seq, source_panel)` deduplication), strict escaped JSON codec, and direct mapping to `bm_agent_control.AgentAction` and `parse_action_command` strings.

## Phase A vs. Phase B Delivery

- **Phase A (WebGPU + Zero-Import Blood WASM):** Proves the 5-panel curved console in browsers where WebGPU already provides raster pipelines, `depth32float`, mip generation, `maxAnisotropy: 16`, selective bloom masks, and `importExternalTexture`. The Blood core compiles unchanged alongside a WebGPU panel rasterizer and composite stage.
- **Phase B (Native Metal + OS Windowing + Host Bridge):** Swaps native raster/depth/blit/anisotropy pipelines, zero-copy `IOSurfaceRef` NV12 video planes, standalone macOS window/pointer-lock event loops, and multi-panel host ABI v6 underneath the exact same `bm_spatial_console` APIs.

## API Example

```blood
let pool = bm_spatial_console.PanelSurfacePool.new()
let _ = pool.register(bm_spatial_console.PanelSurfaceDesc {
    id: 0u32,
    title: "Blueprint",
    logical_w: 1024u32,
    logical_h: 640u32,
    dpr: 1.5f32,
    cadence: .EventDriven,
    max_vram_bytes: 0u64,
    mipmapped: true,
})

let _ = pool.mark_full_dirty(0u32)
let jobs = pool.plan_frame(16u64, [0u32], 3u32, bm_spatial_console.DEFAULT_TOTAL_VRAM_BUDGET)

let panel = bm_spatial_console.SpatialPanel.new(
    0u32,
    0u32,
    bm_scene3d.Mat4.identity(),
    .CylindricalArc { radius_m: 2.0f32, arc_rad: 1.2f32, height_m: 1.1f32, concave: true },
    0.02f32,
    true,
)

let bus = bm_spatial_console.SpatialIntentBus.new()
bus.subscribe(1u32, .FocusEntity)
let _seq = bus.emit(0u32, .None, .FocusEntity, "DOOR-B2", "", 2u8)
let deliveries = bus.drain()
```

## Further Reading

- Back to [Guides](./index.html) · [API Reference](../api/bm_spatial_console.html) · [Visual Craft HDR Pipeline](./visual-craft-hdr-pipeline.md) · [Zero-Import WASM](./zero-import-wasm.md)
