// SPDX-License-Identifier: MIT
// Study 36 — monochrome_moon_mirror baseline HDR stub (ready for Creative Director session CD-36).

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
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let ring_r = 0.28 + 0.015 * sin(t * 1.4 + ang * 4.0);
  let ring = exp(-pow(abs(r - ring_r) * 42.0, 1.8));
  let core = exp(-r * r * 14.0) * (0.65 + 0.35 * sin(t * 1.8));
  let accent = vec3<f32>(0.820, 0.840, 0.870);
  let void_bg = vec3<f32>(0.0005, 0.0005, 0.0006);
  let col = void_bg + accent * (core * 0.72 + ring * 1.35);
  let bloom_a = clamp(ring * 0.9 + core * 0.3, 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}
