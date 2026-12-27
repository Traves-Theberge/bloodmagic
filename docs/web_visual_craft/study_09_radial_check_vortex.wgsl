// SPDX-License-Identifier: MIT
// Study 09 — Radial Check Vortex v2 (4x RGSS scalloped polar-wave optical checkerboard illusion, true AgX B&W).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=wave_twist, p1=spin_speed, p2=sectors, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const TAU: f32 = 6.28318530718;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn eval_vortex(uv: vec2<f32>, t: f32, twist: f32, speed: f32, sec_mul: f32) -> f32 {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let p = vec2<f32>((uv.x - 0.5) * res.x / min_d, (uv.y - 0.5) * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Scalloped radial wave illusion with clean aligned spokes and tight concentric ripple cadence.
  let lr = log(max(r, 0.003));
  let n_sec = 40.0 * clamp(sec_mul, 0.5, 1.5);
  let breathe = sin(lr * 3.8 * twist - t * 0.55 * speed) * 0.22;
  let sec_phase = (ang / TAU) * n_sec + t * 0.05 * speed + 0.045 * sin(lr * 6.0 * twist);
  let sec_f = fract(sec_phase);
  // Crisp concave teardrop arch across each sector tile matches reference scallop rhythm.
  let arch = pow(abs(sec_f * 2.0 - 1.0), 1.45) * 0.48;
  let rad_phase = lr * 10.6 + breathe - arch - t * 0.40 * speed;

  let sec_i = floor(sec_phase);
  let rad_i = floor(rad_phase);
  let parity = fract((sec_i + rad_i) * 0.5);
  // High linear luminance (5.6) reaches crisp #F5F5F5 under AgX; 0.0005 holds pure #010101 black.
  let is_white = select(0.0, 1.0, parity < 0.5);
  // Subtle rounded inner bevel shadow at black/white cusp creates shimmering 3D illusion depth.
  let tile_f = fract(rad_phase);
  let edge_soft = smoothstep(0.0, 0.09, tile_f) * smoothstep(1.0, 0.91, tile_f);
  let val = is_white * (0.78 + 0.22 * edge_soft);

  let inner_fade = smoothstep(0.012, 0.058, r);
  return mix(0.18, mix(0.0005, 5.6, val), inner_fade);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let twist = clamp(u.u1.x, 0.2, 2.2);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let sec_mul = clamp(u.u1.z, 0.5, 1.5);
  let tx = 1.0 / max(u.u0.y, 1.0);
  let ty = 1.0 / max(u.u0.z, 1.0);

  let v0 = eval_vortex(in.uv + vec2<f32>(-0.375 * tx,  0.125 * ty), t, twist, speed, sec_mul);
  let v1 = eval_vortex(in.uv + vec2<f32>( 0.125 * tx,  0.375 * ty), t, twist, speed, sec_mul);
  let v2 = eval_vortex(in.uv + vec2<f32>( 0.375 * tx, -0.125 * ty), t, twist, speed, sec_mul);
  let v3 = eval_vortex(in.uv + vec2<f32>(-0.125 * tx, -0.375 * ty), t, twist, speed, sec_mul);
  let l = (v0 + v1 + v2 + v3) * 0.25;
  return vec4<f32>(vec3<f32>(l, l, l), 1.0);
}
