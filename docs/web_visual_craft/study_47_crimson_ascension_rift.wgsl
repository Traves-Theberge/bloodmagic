// SPDX-License-Identifier: MIT
// Study 47 — crimson_ascension_rift baseline HDR stub (hdr-stdlib v4).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let wisp = bm_ridge3_spatial(vec3<f32>(p * (2.6 * detail), t * 0.22));
  let ring_r = 0.28 + 0.016 * sin(t * 1.3 + ang * 4.0) + 0.018 * (wisp - 0.5);
  let ring = exp(-bm_pow_safe(abs(r - ring_r) * 38.0, 1.75));
  let core = exp(-bm_sq(r) * 14.0) * (0.62 + 0.38 * sin(t * 1.7 + wisp * 2.0));
  let void_bg = vec3<f32>(0.0005, 0.0006, 0.0012);
  let col = void_bg + (bm_crimson_ruby_ramp(clamp(ring * 0.72 + core * 0.55, 0.0, 1.0))) * intensity;
  let bloom_a = clamp(ring * 0.9 + core * 0.3, 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}
