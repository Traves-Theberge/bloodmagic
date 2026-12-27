// SPDX-License-Identifier: MIT
// Study 10 — Mycelial Dial v4 (3-stratum parallax bio-reef, neural pulse trunks & kinetic Vernier chronometer).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=coral_glow, p1=warp_detail, p2=dial_brightness, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash22(p: vec2<f32>) -> vec2<f32> {
  let q = vec2<f32>(dot(p, vec2<f32>(127.1, 311.7)), dot(p, vec2<f32>(269.5, 183.3)));
  return fract(sin(q) * 43758.5453);
}

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(123.34, 456.21));
  q = q + dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2<f32>(1.0, 0.0)), sm.x),
    mix(hash21(i + vec2<f32>(0.0, 1.0)), hash21(i + vec2<f32>(1.0, 1.0)), sm.x),
    sm.y
  );
}

fn fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(7.1, 13.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn voro_ridge(p: vec2<f32>, t: f32) -> f32 {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let rnd = hash22(i + g);
      let o = 0.5 + 0.42 * sin(t * 0.25 + TAU * rnd);
      let d = length(g + o - f);
      if (d < f1) { f2 = f1; f1 = d; }
      else if (d < f2) { f2 = d; }
    }
  }
  return 1.0 - smoothstep(0.0, 0.28, f2 - f1);
}

fn coral_layer(p: vec2<f32>, t: f32, warp_d: f32, freq_mul: f32, seed_off: vec2<f32>, rad_scale: f32) -> vec2<f32> {
  // Returns (height, trunk_mask) for a single parallax bio-reef stratum.
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let warp = vec2<f32>(
    fbm(p * 3.2 + seed_off + vec2<f32>(2.1, t * 0.025)),
    fbm(p * 3.2 + seed_off + vec2<f32>(7.4, -t * 0.02))
  ) - vec2<f32>(0.5);
  let pw = p + warp * 0.16 * warp_d;
  let edge_n = fbm(vec2<f32>(cos(ang) * 2.5 + seed_off.x, sin(ang) * 2.5 + seed_off.y));
  let reef_rad = (0.52 + 0.17 * edge_n + 0.055 * sin(ang * 2.0 + 0.9) - 0.075 * smoothstep(-0.2, 0.9, sin(ang - 0.4))) * rad_scale;
  let env = smoothstep(0.140, 0.225, r) * smoothstep(reef_rad + 0.14, reef_rad - 0.08, r);

  let trunk_ang = ang + 0.38 * (fbm(p * 3.6 + seed_off) - 0.5);
  let trunks = pow(abs(cos(trunk_ang * 6.0 + r * 3.4)), 2.2) * smoothstep(0.15, 0.24, r) * smoothstep(0.50 * rad_scale, 0.24, r);
  let v1 = voro_ridge((pw + seed_off * 0.2) * 7.6 * freq_mul, t);
  let v2 = voro_ridge((pw + seed_off * 0.35) * 16.5 * freq_mul + vec2<f32>(3.1, 1.7), t * 0.65);
  let clusters = smoothstep(0.28, 0.84, fbm(pw * 12.8 * freq_mul)) * smoothstep(0.25, 0.50, r);
  let h = (trunks * 0.68 + max(v1 * 0.88, v2 * 0.72) * 0.82 + clusters * 0.54) * env;
  return vec2<f32>(h, trunks * env);
}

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

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let warp_d = clamp(u.u1.y, 0.3, 1.8);
  let dial_b = clamp(u.u1.z, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let p = vec2<f32>((in.uv.x - 0.5) * 2.0 * res.x / min_d, (in.uv.y - 0.5) * 2.0 * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Parallax orbit offset drifts strata subtly relative to each other.
  let par = vec2<f32>(cos(t * 0.22), sin(t * 0.19)) * 0.018;
  var col = vec3<f32>(0.0005, 0.0008, 0.0014);

  // Stratum 1: deep abyssal blue-teal under-canopy (soft shadow foundation).
  let s_deep = coral_layer(p - par * 1.4, t * 0.6, warp_d, 0.85, vec2<f32>(5.2, 1.9), 1.08);
  let deep_b = smoothstep(0.16, 0.62, s_deep.x);
  col = col + vec3<f32>(0.012, 0.055, 0.095) * deep_b * (0.65 + 0.55 * s_deep.x) * glow;

  // Stratum 2: dense branching mid-trunks with ambient crevice occlusion.
  let s_mid = coral_layer(p - par * 0.5, t * 0.85, warp_d, 1.0, vec2<f32>(1.1, 4.3), 1.02);
  let mid_ao = smoothstep(0.08, 0.58, s_mid.x);
  let mid_b = smoothstep(0.18, 0.54, s_mid.x);
  col = mix(col, col * (0.35 + 0.65 * mid_ao), mid_b * 0.82);
  col = col + vec3<f32>(0.06, 0.24, 0.36) * mid_b * glow;

  // Stratum 3: frosted sunlit pearl-white Voronoi lace tips with finite-difference 3D relief normals.
  let e = 0.0045;
  let top_r = coral_layer(p + par * 0.4, t, warp_d, 1.18, vec2<f32>(0.0, 0.0), 0.98);
  let hx = coral_layer(p + par * 0.4 + vec2<f32>(e, 0.0), t, warp_d, 1.18, vec2<f32>(0.0, 0.0), 0.98).x;
  let hy = coral_layer(p + par * 0.4 + vec2<f32>(0.0, e), t, warp_d, 1.18, vec2<f32>(0.0, 0.0), 0.98).x;
  let n_w = normalize(vec3<f32>((top_r.x - hx) * 20.0, (top_r.x - hy) * 20.0, 1.0));
  let key_l = max(dot(n_w, normalize(vec3<f32>(0.36, -0.58, 0.72))), 0.0);
  let rim_l = max(dot(n_w, normalize(vec3<f32>(-0.62, 0.38, 0.68))), 0.0);

  let top_b = smoothstep(0.20, 0.58, top_r.x);
  let crevice_ao = clamp(0.25 + 0.85 * top_r.x - 0.15 * s_mid.x, 0.15, 1.0);
  let ice_c = mix(vec3<f32>(0.03, 0.14, 0.22), vec3<f32>(0.34, 0.68, 0.82), smoothstep(0.24, 0.78, top_r.x));
  let crest = vec3<f32>(3.8, 4.0, 4.25) * pow(smoothstep(0.42, 1.04, top_r.x), 1.50) * (0.38 + 0.98 * key_l);
  let rim = vec3<f32>(0.18, 0.54, 0.78) * rim_l * 0.55;
  col = col + (ice_c * (0.22 + 0.85 * key_l) + crest + rim) * top_b * crevice_ao * glow;

  // Bioluminescent cyan-amber neural signal pulses propagating outward along branching trunks!
  let pulse_r = fract(t * 0.42 + hash21(vec2<f32>(floor((ang + PI) / TAU * 6.0), 1.7)) * 0.6);
  let wave_ring = exp(-pow((r - (0.16 + pulse_r * 0.48)) / 0.038, 2.0));
  let sig_mask = max(top_r.y, s_mid.y * 0.75) * wave_ring;
  let sig_col = mix(vec3<f32>(0.18, 1.65, 2.10), vec3<f32>(1.85, 1.15, 0.28), pulse_r);
  col = col + sig_col * sig_mask * 0.95 * glow;

  // Pitch-black abyssal core aperture with crisp razor edge.
  let inner_rim = exp(-pow((r - 0.172) / 0.008, 2.0)) * vec3<f32>(0.16, 0.34, 0.44) * 0.26 * glow;
  col = col * smoothstep(0.145, 0.188, r) + inner_rim * smoothstep(0.14, 0.175, r);

  // Kinetic precision Vernier chronometer bezel.
  var dial = 0.0;
  dial = max(dial, exp(-pow((r - 0.948) / 0.0018, 2.0)) * 0.48);
  dial = max(dial, exp(-pow((r - 0.872) / 0.0012, 2.0)) * 0.28);
  dial = max(dial, exp(-pow((r - 0.790) / 0.0012, 2.0)) * 0.30);
  dial = max(dial, exp(-pow((r - 0.735) / 0.0010, 2.0)) * 0.20);

  let rot_cw = (ang + PI + t * 0.065) / TAU;
  let rot_ccw = (ang + PI - t * 0.042) / TAU;
  let t1 = step(0.90, fract(rot_cw * 180.0)) * smoothstep(0.022, 0.002, abs(r - 0.762)) * 0.30;
  let vernier = step(0.92, fract(rot_ccw * 108.0)) * smoothstep(0.032, 0.002, abs(r - 0.835)) * step(0.45, sin(ang * 3.0 + t * 0.2) * 0.5 + 0.5) * 0.40;
  let sec_ang = floor(t * 2.0) * (TAU / 60.0) - PI * 0.5;
  let d_sec = abs(sin((ang - sec_ang) * 0.5));
  let sec_tick = exp(-pow(d_sec / 0.006, 2.0)) * step(0.872, r) * step(r, 0.948) * 1.6;
  let sweep_arc = exp(-pow((r - 0.912) / 0.0015, 2.0)) * step(0.64, fract(rot_cw * 6.0)) * 0.42;
  dial = max(dial, max(max(t1, vernier), sweep_arc));
  col = col + vec3<f32>(0.70, 0.76, 0.82) * dial * dial_b + vec3<f32>(1.85, 0.95, 0.28) * sec_tick * dial_b * 0.45;

  // Delicate brass-gold micro-bar histograms along lower bezel skirts.
  let bar_zone = smoothstep(0.69, 0.72, r) * smoothstep(0.89, 0.84, r) * smoothstep(0.18, 0.62, p.y);
  let bars = step(0.76, fract((ang + PI) / TAU * 120.0)) * step(0.42, hash21(vec2<f32>(floor((ang + PI) / TAU * 120.0), 9.0)));
  col = col + vec3<f32>(0.52, 0.36, 0.18) * bar_zone * bars * 0.38 * dial_b;

  // Lower nested rosette sub-dial with counter-rotating spirograph filigree rings!
  let sp = p - vec2<f32>(0.03, 0.56);
  let sr = length(sp);
  let sang = atan2(sp.y, sp.x);
  if (sr < 0.22) {
    let dark_pad = smoothstep(0.168, 0.122, sr);
    col = mix(col, vec3<f32>(0.003, 0.006, 0.010), dark_pad * 0.80);
    let sub_ring = exp(-pow((sr - 0.165) / 0.0022, 2.0)) * 0.60 + exp(-pow((sr - 0.095) / 0.0018, 2.0)) * 0.42 + exp(-pow((sr - 0.042) / 0.0015, 2.0)) * 0.35;
    let petal_a = pow(abs(cos((sang + t * 0.12) * 12.0 + sr * 28.0)), 8.0) * smoothstep(0.185, 0.025, sr) * 0.44;
    let petal_b = pow(abs(sin((sang - t * 0.18) * 10.0 - sr * 22.0)), 10.0) * smoothstep(0.165, 0.035, sr) * 0.36;
    let center_gem = exp(-pow(sr / 0.016, 2.0)) * 0.85;
    col = col + vec3<f32>(0.85, 0.92, 0.98) * (sub_ring + petal_a) * dial_b + vec3<f32>(0.42, 0.78, 0.95) * (petal_b + center_gem) * dial_b;
  }

  return vec4<f32>(col, 1.0);
}
