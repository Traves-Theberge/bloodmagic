# Visual Craft HDR Pipeline & Capability Roadmap

BloodMagic's procedural studies in `bm_visual_craft` (`docs/web_visual_craft/`) originally rendered exclusively through single-threaded scalar CPU WASM (`f64` loops writing directly to clamped `u8` sRGB). That design keeps the standalone WASM kernel tiny and dependency-free (`caps: []`, `0` imports), but it imposes a hard optical ceiling:

- **No linear HDR accumulation:** overlapping additive energy clips at `255` instead of blooming into incandescent white.
- **No multi-scale optical post-FX:** missing soft-knee Karis prefilter, dual-Kawase mip bloom, radial spectral chromatic aberration, AgX filmic tonemapping, and film grain.
- **Tight live pixel budgets:** `216×384`–`360×360` live buffers with integer-stepped lines cannot match `2× DPR` anti-aliased optical clarity.
- **Approximated physics:** CPU loops cannot sustain persistent Navier-Stokes ink fields, 100k+ GPU particle advection, or raymarched volumetric caustics at 60 FPS.

## Tier 1 — Blood WASM + WebGPU Linear HDR Stage (Shipped)

The reusable optical stage splits responsibility cleanly between deterministic Blood WASM state and parallel WebGPU shading:

- **Blood WASM (`caps: []`, `0` imports):** owns study parameters, sanitization, and 64-byte WebGPU-aligned uniform packing (`bm_visual_craft.pack_gpu_uniforms` / WASM export `vc_pack_gpu_uniforms` + `vc_gpu_uniforms_ptr`).
- **Reusable stage (`docs/components/hdr-stage.js` + `docs/components/hdr-postfx.wgsl`):**
  1. Scene pass renders into an offscreen `rgba16float` linear HDR buffer (`sceneTex`).
  2. Karis-averaged soft-knee prefilter suppresses sub-pixel fireflies.
  3. Five-level `rgba16float` dual-Kawase bloom pyramid (13-tap Jimenez downsample, 9-tap additive tent upsample).
  4. Composite pass applies radial spectral chromatic aberration, adds weighted bloom, scales exposure, maps HDR through **AgX filmic tonemapping** (inset matrix, log2 curve, 6th-order sigmoid, outset matrix), adds subtle Interleaved Gradient Noise (IGN) grain and highlight-attenuated phosphor aperture modulation, then encodes linear to sRGB.
  5. Automatic fallback to pure-Blood CPU WASM rendering when WebGPU is unavailable or disabled.
- **Deterministic readback:** an offscreen `rgba8unorm` presentation texture (`COPY_SRC`) supports exact 256-byte-aligned `readbackRgba()` capture for headless PNG/MP4 exports and quantitative evaluation via Blood's `vc_eval_diff`.

## Tier 2 — Study-by-Study GPU Physics Rebuild Queue

| Study | Target Optical / Physics Model | Status |
| --- | --- | --- |
| `08` Chromatic Caustic Knot | Instanced 3D Hopf/Lissajous pinched-torus ribbons (8,064 AA segments) + spectral RGB dispersion + bokeh bead trails accumulating in `rgba16float` HDR + AgX | **Shipped** (`study_08_chromatic_knot.wgsl`) |
| `04` Crimson Vortex Astrolabe | Ping-pong Navier-Stokes curl-noise ink advection + emissive double ring + SDF rune sigils | Queued |
| `02` Chromatic Filament Torus | Compute micro-filament hair field + GPU bitonic/radix pixel-sorting tails | Queued |
| `06` Singularity Plume | Kerr-style gravitational lensing raymarch + dense accretion particles + anamorphic flare | Queued |
| `01` Thermal Topographic Bezel | Raymarched anodized chamfer bezel, glass refraction, and multi-radius thermal isoline bloom | Queued |
| `07` Gyro Armillary | Analytical SDF / 8× MSAA hidden-line wireframe tubes with depth-cued specular edges | Queued |
| `03` Gravity Dot Field | Instanced HDR specular perspective lattice with animated normal-slope caustics | Queued |
| `05` Op-Art Perspective Corridor | Analytical supersampled perspective bands with bank/glide optical parallax and fog | Queued |

## Tier 3 — Lower-Level Blood & Engine Capability Roadmap

1. **Shared `bm_postfx` GPU/CPU Parity Contract:** unify AgX, dual-Kawase bloom, spectral chromatic aberration, and blue-noise grain parameters across live WebGPU studios and headless Metal / `bm_code_video` MP4 renders.
2. **Typed Blood-to-WGSL/Metal Shader Pipeline:** lower pure-Blood GPU kernels directly through `bnaga` (`libs/gpu/bm_platform_gpu`) so fragment and compute shaders stay single-source across Metal, Vulkan, DX12, and WebGPU.
3. **WASM SIMD (`v128` / `f32x4`) & Native SIMD Intrinsics:** accelerate pure-CPU fallback and offline software rendering by `4×–8×` when no GPU adapter is present.
4. **Perceptual Visual Critique Harness:** pair multi-scale SSIM, HDR bloom-energy ratios, and spatial frequency-spectrum checks with mandatory side-by-side inspection of `[REFERENCE | RENDER | 2.4x DIFF]` plates (never gating on `MAE%` alone on dark renders).

## Further Reading

- Back to [Guides](./index.html) · [Visual Craft Studio](../web_visual_craft/) · [Single-Source WGSL via bnaga](./single-source-wgsl-bnaga.md) · [Storybook](../storybook/index.html)
