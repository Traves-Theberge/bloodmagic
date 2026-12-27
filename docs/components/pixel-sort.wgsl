// SPDX-License-Identifier: MIT
// Reusable WebGPU column pixel-sorting compute pass (odd-even span sorting inside luminance thresholds).
// Matches bm_field_ops.pixel_sort_columns_rgba8 semantics over storage rgba16float-unpacked buffers.

struct SortParams {
  dims: vec2<u32>,
  lo_thresh: f32,
  hi_thresh: f32,
  parity: u32,
  ascending: u32,
  pad0: u32,
  pad1: u32,
};

@group(0) @binding(0) var<storage, read_write> pixels: array<vec4<f32>>;
@group(0) @binding(1) var<uniform> sp: SortParams;

fn luma_709(c: vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

@compute @workgroup_size(64, 1, 1)
fn cs_sort_pass(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x;
  let pair_y = gid.y * 2u + sp.parity;
  if (x >= sp.dims.x || pair_y + 1u >= sp.dims.y) { return; }

  let ia = pair_y * sp.dims.x + x;
  let ib = (pair_y + 1u) * sp.dims.x + x;
  let ca = pixels[ia];
  let cb = pixels[ib];
  let la = luma_709(ca.rgb);
  let lb = luma_709(cb.rgb);

  let in_a = la >= sp.lo_thresh && la <= sp.hi_thresh;
  let in_b = lb >= sp.lo_thresh && lb <= sp.hi_thresh;
  if (!in_a || !in_b) { return; }

  let need_swap = select(la < lb, la > lb, sp.ascending != 0u);
  if (need_swap) {
    pixels[ia] = cb;
    pixels[ib] = ca;
  }
}
