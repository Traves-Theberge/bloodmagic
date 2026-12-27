// SPDX-License-Identifier: MIT
// Study 10 — Mycelial Dial v2 (Organic branching frosted-coral reef + delicate hairline chronometer bezel).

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
  return 1.0 - smoothstep(0.0, 0.30, f2 - f1);
}

fn coral_height(p: vec2<f32>, t: f32, warp_d: f32) -> f32 {
  let r = length(p);
  let ang = atan2(p.y, p.x);
  // Organic circular cauliflower silhouette (zero pentagram lobes!).
  let warp = vec2<f32>(
    fbm(p * 3.4 + vec2<f32>(2.1, t * 0.02)),
    fbm(p * 3.4 + vec2<f32>(7.4, -t * 0.02))
  ) - vec2<f32>(0.5);
  let pw = p + warp * 0.16 * warp_d;
  let edge_n = fbm(vec2<f32>(cos(ang) * 2.4 + 3.1, sin(ang) * 2.4 + 1.7));
  let reef_rad = 0.52 + 0.18 * edge_n + 0.06 * sin(ang * 2.0 + 0.9) - 0.08 * smoothstep(-0.2, 0.9, sin(ang - 0.4));
  // Slight opening toward bottom for the nested rosette sub-dial.
  let env = smoothstep(0.145, 0.225, r) * smoothstep(reef_rad + 0.14, reef_rad - 0.09, r);

  // Branching trunks fanning radially outward into dense frothy cauliflower clusters.
  let trunk_ang = ang + 0.35 * (fbm(p * 3.5) - 0.5);
  let trunks = pow(abs(cos(trunk_ang * 5.5 + r * 3.2)), 1.6) * smoothstep(0.16, 0.26, r) * smoothstep(0.48, 0.26, r);
  let v1 = voro_ridge(pw * 7.4, t);
  let v2 = voro_ridge(pw * 15.8 + vec2<f32>(3.1, 1.7), t * 0.7);
  let v3 = voro_ridge(pw * 31.0 - vec2<f32>(2.4, 5.2), t * 0.4);
  let lace = max(v1 * 0.85, max(v2 * 0.74, v3 * 0.54));
  let clusters = smoothstep(0.28, 0.82, fbm(pw * 12.5)) * smoothstep(0.28, 0.52, r);
  let fine = smoothstep(0.35, 0.90, fbm(pw * 28.0)) * 0.42;
  return (trunks * 0.65 + lace * 0.78 + clusters * 0.58 + fine) * env;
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

  // Finite-difference surface normal for crisp sunlit frosted coral relief.
  let e = 0.0045;
  let h = coral_height(p, t, warp_d);
  let hx = coral_height(p + vec2<f32>(e, 0.0), t, warp_d);
  let hy = coral_height(p + vec2<f32>(0.0, e), t, warp_d);
  let n_w = normalize(vec3<f32>((h - hx) * 18.0, (h - hy) * 18.0, 1.0));
  let key_l = max(dot(n_w, normalize(vec3<f32>(0.38, -0.58, 0.72))), 0.0);
  let rim_l = max(dot(n_w, normalize(vec3<f32>(-0.55, 0.35, 0.75))), 0.0);

  // Pure obsidian void background.
  var col = vec3<f32>(0.0005, 0.0008, 0.0014);

  // Deep teal recesses -> glacial sky blue mid -> blazing pearl-white frosted tips (HDR 3.2 under AgX).
  let body = smoothstep(0.18, 0.56, h);
  let ice_c = mix(vec3<f32>(0.025, 0.10, 0.15), vec3<f32>(0.24, 0.52, 0.66), smoothstep(0.24, 0.76, h));
  let crest = vec3<f32>(2.4, 2.55, 2.75) * pow(smoothstep(0.38, 1.05, h), 1.6) * (0.38 + 0.85 * key_l);
  let rim = vec3<f32>(0.16, 0.44, 0.62) * rim_l * 0.45;
  let spore_glow = exp(-pow((r - 0.17) / 0.08, 2.0)) * vec3<f32>(0.24, 0.20, 0.14) * body * 0.45;
  col = col + (ice_c * (0.20 + 0.85 * key_l) + crest + rim + spore_glow) * body * glow;

  // Pitch-black abyssal core aperture.
  col = col * smoothstep(0.135, 0.185, r);

  // Ultra-delicate hairline chronometer bezel rings (refined, not chunky neon!).
  var dial = 0.0;
  dial = max(dial, exp(-pow((r - 0.945) / 0.0018, 2.0)) * 0.46);
  dial = max(dial, exp(-pow((r - 0.865) / 0.0012, 2.0)) * 0.26);
  dial = max(dial, exp(-pow((r - 0.790) / 0.0012, 2.0)) * 0.28);
  dial = max(dial, exp(-pow((r - 0.735) / 0.0010, 2.0)) * 0.18);

  // Asymmetric delicate arc brackets and ultra-fine degree ticks.
  let seg_m = step(0.45, hash21(vec2<f32>(floor((ang + PI) / TAU * 24.0), 5.0)));
  let t1 = step(0.90, fract((ang + PI) / TAU * 180.0)) * smoothstep(0.022, 0.002, abs(r - 0.762)) * 0.28;
  let t2 = step(0.94, fract((ang + PI) / TAU * 72.0)) * smoothstep(0.032, 0.002, abs(r - 0.835)) * seg_m * 0.34;
  let rot_a = fract((ang + PI + t * 0.06) / TAU);
  let sweep_arc = exp(-pow((r - 0.91) / 0.0014, 2.0)) * step(0.62, fract(rot_a * 6.0)) * 0.36;
  dial = max(dial, max(max(t1, t2), sweep_arc));
  col = col + vec3<f32>(0.68, 0.74, 0.78) * dial * dial_b;

  // Delicate warm brass-gold micro-bar histograms along bottom-left/bottom-right bezel skirts.
  let bar_zone = smoothstep(0.69, 0.72, r) * smoothstep(0.89, 0.84, r) * smoothstep(0.18, 0.62, p.y);
  let bars = step(0.76, fract((ang + PI) / TAU * 120.0)) * step(0.42, hash21(vec2<f32>(floor((ang + PI) / TAU * 120.0), 9.0)));
  col = col + vec3<f32>(0.44, 0.32, 0.18) * bar_zone * bars * 0.32 * dial_b;

  // Delicate lower nested rosette sub-dial centered at (0.03, 0.56).
  let sp = p - vec2<f32>(0.03, 0.56);
  let sr = length(sp);
  let sang = atan2(sp.y, sp.x) + t * 0.10;
  if (sr < 0.22) {
    let dark_pad = smoothstep(0.165, 0.12, sr);
    col = mix(col, vec3<f32>(0.004, 0.007, 0.011), dark_pad * 0.72);
    let sub_ring = exp(-pow((sr - 0.165) / 0.0022, 2.0)) * 0.55 + exp(-pow((sr - 0.095) / 0.0018, 2.0)) * 0.38;
    let petal = pow(abs(cos(sang * 12.0 + sr * 26.0)), 8.0) * smoothstep(0.19, 0.025, sr) * 0.42;
    let spokes = pow(abs(sin(sang * 6.0)), 24.0) * smoothstep(0.165, 0.04, sr) * 0.30;
    col = col + vec3<f32>(0.85, 0.90, 0.94) * (sub_ring + petal + spokes) * dial_b;
  }

  return vec4<f32>(col, 1.0);
}
