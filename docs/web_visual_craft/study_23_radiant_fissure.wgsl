// SPDX-License-Identifier: MIT
// Study 23 — Radiant Fissure: braided arterial radial fiber wreath, carved obsidian void,
// anatomical topographic-contour reaching hands, and refractive blood-ruby ocular core.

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

struct FiberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) info: vec4<f32>, // x=is_dark, y=inten, z=seed, w=alpha_mul
};

struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) info: vec4<f32>, // x=is_gap, y=inten, z=seed, w=phase
};

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash11(p_in: f32) -> f32 {
  var p = fract(p_in * 0.1031);
  p = p * (p + 33.33);
  p = p * (p + p);
  return fract(p);
}

fn hash21(p_in: vec2<f32>) -> f32 {
  var p = fract(p_in * vec2<f32>(123.34, 456.21));
  p = p + dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn hash31(p_in: vec3<f32>) -> f32 {
  var p = fract(p_in * 0.1031);
  p = p + dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, s.x);
  let nx10 = mix(n010, n110, s.x);
  let nx01 = mix(n001, n101, s.x);
  let nx11 = mix(n011, n111, s.x);
  return mix(mix(nx00, nx10, s.y), mix(nx01, nx11, s.y), s.z);
}

fn fbm3(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise3(p);
    p = p * 2.04 + vec3<f32>(13.7, 7.9, 5.3);
    amp = amp * 0.5;
  }
  return acc;
}

fn ridge3(p: vec3<f32>) -> f32 {
  return 1.0 - abs(vnoise3(p) * 2.0 - 1.0);
}

fn rot2(v: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * v.x - s * v.y, s * v.x + c * v.y);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

fn sd_capsule(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r0: f32, r1: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0.0, 1.0);
  return length(pa - ba * h) - mix(r0, r1, h);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0.0, 1.0);
  return length(pa - ba * h);
}

// Organic squircle abyssal cavity metric (0 at center, ~1 at rim).
fn cavity_metric(p: vec2<f32>) -> f32 {
  let pc = vec2<f32>(p.x / 0.378, p.y / 0.432);
  let px = pow(max(abs(pc.x), 0.0), 2.3);
  let py = pow(max(abs(pc.y), 0.0), 2.3);
  return pow(max(px + py, 1e-7), 1.0 / 2.3);
}

// Seam-free braided flowing angle warp around S^1 (ZERO atan2 seam!).
fn fiber_twist(d0: vec2<f32>, r: f32, t: f32) -> f32 {
  let sw_a = (fbm3(vec3<f32>(d0 * 3.8, r * 1.45 - t * 0.08)) - 0.5) * 0.34;
  let sw_b = (vnoise3(vec3<f32>(d0 * 8.6 + vec2<f32>(3.1, -1.7), r * 2.6 - t * 0.12)) - 0.5) * 0.16;
  // Gentle vertical hair-lock undulation at top and bottom.
  let vert = smoothstep(0.32, 0.94, abs(d0.y));
  let braid = sin(d0.x * 7.5 + r * 3.4 - t * 0.25) * 0.055 * vert;
  let part_top = smoothstep(0.40, 0.95, -d0.y) * sin((d0.x - 0.11) * 5.2) * 0.095;
  return (sw_a + sw_b + braid + part_top) * smoothstep(0.24, 0.90, r);
}

fn fiber_warp_dir(d0: vec2<f32>, r: f32, t: f32) -> vec2<f32> {
  return rot2(d0, fiber_twist(d0, r, t));
}

// Shared jagged inner tear profile locking background & instanced filaments seamlessly.
fn cavity_tear(d0: vec2<f32>, t: f32) -> f32 {
  let b1 = ridge3(vec3<f32>(d0 * 6.0, 0.35 + t * 0.02));
  let b2 = ridge3(vec3<f32>(d0 * 15.0 + vec2<f32>(2.4, -4.1), 0.7));
  let b3 = ridge3(vec3<f32>(d0 * 34.0 + vec2<f32>(-5.2, 1.9), 1.3));
  let b4 = vnoise3(vec3<f32>(d0 * 64.0, 2.2));
  let breath = sin(t * 1.15) * 0.012;
  let side_tuck = smoothstep(0.58, 0.98, abs(d0.x)) * 0.045;
  return 0.135 * (b1 - 0.45) + 0.110 * (b2 - 0.50) + 0.075 * (b3 - 0.50) + 0.040 * (b4 - 0.50) + breath + side_tuck;
}

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_fibers_bg(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let r = length(p);
  let d0 = normalize(p + vec2<f32>(1e-6, 0.0));
  let dw = fiber_warp_dir(d0, r, t);
  let d_cav = cavity_metric(p);
  let tear = cavity_tear(d0, t);
  let edge_d = d_cav - (1.01 + tear);

  // Uniform-control-flow footprint for Nyquist-safe fine hair ridges.
  // True Nyquist limit for ridge3(dw * K) is K * px_ang ~ 0.85..1.0 (NOT 0.032!).
  let px_ang = max(length(fwidth(dw)), 0.00045);

  // Continuous 360-deg dense braided locks with ~24 razor-thin meandering dark fissures & zero pie-slice cutouts!
  let crack_w = (fbm3(vec3<f32>(d0 * 4.6, r * 5.2 - t * 0.05)) - 0.5) * 0.16;
  let hair_crack_1 = exp(-pow(max(abs(dw.x - (0.14 + crack_w)), 0.0) * 95.0, 1.5)) * smoothstep(-0.38, -0.80, dw.y) * smoothstep(0.42, 0.66, r);
  let hair_crack_2 = exp(-pow(max(abs(dw.x - (0.48 + crack_w * 0.85)), 0.0) * 110.0, 1.5)) * smoothstep(-0.26, -0.74, dw.y) * smoothstep(0.46, 0.72, r);
  let crack_cut = 1.0 - clamp(hair_crack_1 * 0.92 + hair_crack_2 * 0.76, 0.0, 0.95);

  // Multi-tier engraved arterial strands painted on PITCH-BLACK obsidian (high-contrast scratchboard!).
  let lock_macro = ridge3(vec3<f32>(dw * 8.5, r * 0.78 - t * 0.05));
  let lock_lo = ridge3(vec3<f32>(dw * 18.0 + vec2<f32>(1.4, -3.2), r * 1.02 - t * 0.07));
  let lock_mid = ridge3(vec3<f32>(dw * 38.0 + vec2<f32>(-2.1, 4.7), r * 1.25 - t * 0.10));
  let nyq_hi = 1.0 - smoothstep(0.42, 0.92, px_ang * 74.0);
  let lock_hi = mix(0.48, ridge3(vec3<f32>(dw * 74.0 + vec2<f32>(5.3, -3.2), r * 1.55 - t * 0.15)), nyq_hi);
  let nyq_mic = 1.0 - smoothstep(0.48, 1.05, px_ang * 138.0);
  let lock_mic = mix(0.48, ridge3(vec3<f32>(dw * 138.0 + vec2<f32>(-7.4, 2.9), r * 1.90 - t * 0.19)), nyq_mic);

  // Carve DEEP pitch-black obsidian valleys between sculpted braided locks (~45% pure velvet black!).
  let valley_macro = smoothstep(0.24, 0.78, lock_macro);
  let valley_lo = smoothstep(0.28, 0.80, lock_lo);
  let valley_mid = smoothstep(0.32, 0.86, lock_mid);

  let strand_a = pow(max(lock_lo, 0.0), 2.1);
  let strand_b = pow(max(lock_mid, 0.0), 2.6);
  let strand_c = pow(max(lock_hi, 0.0), 2.8);
  let strand_d = pow(max(lock_mic, 0.0), 2.4);

  // Subtle wavy longitudinal texture breaks & drifting arterial breath pulse.
  let axial = fbm3(vec3<f32>(dw * 28.0, r * 6.4 - t * 0.12));
  let pulse_w = 0.86 + 0.22 * (sin(r * 7.6 - t * 1.85 + lock_macro * 2.5) * 0.5 + 0.5);

  // Razor-spiked feathered mouth transition (long needle tips plunging out of pure pitch black!).
  let spike_cut = pow(max(lock_lo * 0.45 + lock_mid * 0.35 + lock_hi * 0.20, 0.0), 1.45);
  let mouth_m = smoothstep(-0.04, 0.17, edge_d + (spike_cut - 0.5) * 0.18);
  let len_fade = smoothstep(0.0, 0.48, edge_d);
  let far_lift = smoothstep(0.14, 0.88, edge_d);
  let outer_vig = 1.0 - 0.20 * smoothstep(0.76, 1.24, r);

  // Crisp tiny scattered soot flecks embedded inside the arterial curtains.
  let speck = hash21(floor(p * 124.0 + vec2<f32>(4.1, 8.7)));
  let speck_m = select(1.0, 0.03, speck > 0.9955 && edge_d > 0.14);

  // ZERO flat red base floor: deep black valleys frame vivid arterial crimson ridges (strictly zero G/B!).
  let carve = (0.14 + 0.86 * valley_macro) * (0.12 + 0.88 * valley_lo) * (0.18 + 0.82 * valley_mid);
  let hairs = (0.24 * strand_a + 0.46 * strand_b + 0.58 * strand_c + 0.36 * strand_d) * mix(0.62, 1.26, axial);
  let energy = mouth_m * crack_cut * outer_vig * speck_m * pulse_w * (0.18 + 0.82 * len_fade) * carve * hairs * (0.76 + 0.36 * far_lift);

  // Subtle dark crimson tooth highlight right where needles tear from pitch obsidian.
  let rim_tooth = exp(-pow(max(edge_d - 0.03, 0.0) * 18.0, 2.0)) * smoothstep(-0.04, 0.04, edge_d) * strand_c * valley_lo * 0.14;

  let void_bg = vec3<f32>(0.0002, 0.0001, 0.00015);
  let col = void_bg + vec3<f32>(energy + rim_tooth, 0.0, 0.0);

  // Selective bloom alpha strictly 0.0 inside obsidian void & deep engraved black valleys!
  let bloom_a = clamp(smoothstep(0.42, 0.96, energy) * mouth_m * 0.32, 0.0, 0.32);
  return vec4<f32>(col, bloom_a);
}

// 10,800 razor-thin braided crimson hairs & sharp obsidian shadow-cleft strands across full 360 deg.
@vertex
fn vs_fiber(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FiberOut {
  var out: FiberOut;
  let fid = f32(iid);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let s0 = hash11(fid * 1.137 + 3.1);
  let s1 = hash11(fid * 2.719 + 11.7);
  let s2 = hash11(fid * 4.391 + 29.3);
  let s3 = hash11(fid * 6.823 + 47.9);
  let s4 = hash11(fid * 9.107 + 71.2);

  var u_t = 0.0;
  var v_t = -1.0;
  if (vid == 1u) { u_t = 1.0; v_t = -1.0; }
  else if (vid == 2u) { u_t = 0.0; v_t = 1.0; }
  else if (vid == 3u) { u_t = 0.0; v_t = 1.0; }
  else if (vid == 4u) { u_t = 1.0; v_t = -1.0; }
  else if (vid == 5u) { u_t = 1.0; v_t = 1.0; }

  let raw_a = s0 * TAU;
  let d0 = vec2<f32>(cos(raw_a), sin(raw_a));

  let inv_rx = d0.x / 0.378;
  let inv_ry = d0.y / 0.432;
  let cav_r = 1.0 / pow(max(pow(max(abs(inv_rx), 0.0), 2.3) + pow(max(abs(inv_ry), 0.0), 2.3), 1e-6), 1.0 / 2.3);

  let tear = cavity_tear(d0, t);
  let r_start = cav_r * (0.93 + tear + (s1 - 0.38) * 0.16);
  let span = 0.24 + s2 * 0.64;
  let r_end = r_start + span;

  // Match braided organic flow curvature of background locks!
  let sway = sin(t * (0.85 + s3 * 0.65) + s4 * TAU) * 0.014;
  let tw_mid = fiber_twist(d0, r_start + span * 0.48, t) * 0.48;
  let tw_end = fiber_twist(d0, r_end, t) * 0.62;
  let bend = (s3 - 0.5) * 0.09 + sway;

  let p0 = d0 * r_start;
  let p1 = rot2(d0, bend * 0.52 - tw_mid) * (r_start + span * 0.50);
  let p2 = rot2(d0, bend - tw_end) * r_end;

  let iv = 1.0 - u_t;
  let center = iv * iv * p0 + 2.0 * iv * u_t * p1 + u_t * u_t * p2;
  let tang = normalize(2.0 * iv * (p1 - p0) + 2.0 * u_t * (p2 - p1) + vec2<f32>(1e-6, 0.0));
  let norm = vec2<f32>(-tang.y, tang.x);

  // Nearly half obsidian-black razor hair cuts carve crisp engraved crevices through overlapping locks!
  let is_dark = select(0.0, 1.0, s4 > 0.52);
  let base_w = select(0.00038 + s2 * 0.00072, 0.00072 + s2 * 0.00145, is_dark > 0.5);
  let taper = mix(0.14, 1.0, smoothstep(0.0, 0.16, u_t)) * mix(1.0, 0.14, smoothstep(0.68, 1.0, u_t));
  let min_px_w = 0.85 / min_d;
  let half_w = max(base_w * taper, min_px_w);

  let wp = center + norm * (v_t * half_w);
  let uv_out = wp * (min_d / res) + vec2<f32>(0.5);
  out.pos = vec4<f32>(uv_out.x * 2.0 - 1.0, (1.0 - uv_out.y) * 2.0 - 1.0, 0.0, 1.0);
  out.local = vec2<f32>(u_t, v_t);

  let pulse = 0.72 + 0.44 * pow(max(sin(u_t * 4.4 - t * (1.35 + s1 * 0.6) + s4 * TAU) * 0.5 + 0.5, 0.0), 3.0);
  let inten = mix(0.18, 0.92, s1 * s1) * pulse;
  let alpha_mul = select(0.24, 0.92, is_dark > 0.5);
  out.info = vec4<f32>(is_dark, inten, s4, alpha_mul);
  return out;
}

@fragment
fn fs_fiber(in: FiberOut) -> @location(0) vec4<f32> {
  let u_t = in.local.x;
  let v_t = abs(in.local.y);
  let is_dark = in.info.x;
  let inten = in.info.y;

  let body = pow(max(1.0 - smoothstep(0.04, 0.86, v_t), 0.0), 1.85);
  let tip_fade = smoothstep(0.0, 0.14, u_t) * (1.0 - smoothstep(0.72, 1.0, u_t));
  let alpha = body * tip_fade * in.info.w;

  if (is_dark > 0.5) {
    let dark_c = vec3<f32>(0.0002, 0.0001, 0.00015);
    return vec4<f32>(dark_c * alpha, 0.0);
  }
  let crim = vec3<f32>(inten, 0.0, 0.0);
  return vec4<f32>(crim * alpha, alpha * smoothstep(0.55, 0.95, inten) * 0.22);
}

// Anatomical sculpted SDF for the TOP reaching gothic skeletal hand.
// Smoothly arched curved wrist + back of hand + curved opposable thumb + 4 individually spread, bent fingers!
fn sd_hand_top(q_in: vec2<f32>, t: f32) -> vec3<f32> {
  let curl = sin(t * 1.15) * 0.0065;
  let q = q_in + vec2<f32>(0.0, sin(t * 1.15) * 0.0038);

  // Graceful curved forearm/wrist tapering upward into open void (no blocky wrench bar!).
  let wr0 = sd_capsule(q, vec2<f32>(-0.072, -0.415), vec2<f32>(-0.056, -0.352), 0.025, 0.026);
  // Gently arching dorsal bridge curving organically down-right into the knuckle mound.
  let b_arc1 = sd_capsule(q, vec2<f32>(-0.056, -0.352), vec2<f32>(-0.002, -0.326), 0.026, 0.029);
  let b_arc2 = sd_capsule(q, vec2<f32>(-0.002, -0.326), vec2<f32>(0.048, -0.286), 0.029, 0.028);
  let b_knuk = sd_capsule(q, vec2<f32>(0.048, -0.286), vec2<f32>(0.064, -0.222), 0.026, 0.022);
  let b_heel = sd_capsule(q, vec2<f32>(-0.048, -0.340), vec2<f32>(0.022, -0.288), 0.022, 0.020);

  // Organic opposable thumb curving outward-left with soft IP joint waist & inward-curled pad!
  let th0 = sd_capsule(q, vec2<f32>(-0.068, -0.352), vec2<f32>(-0.114, -0.304), 0.022, 0.0175);
  let th1 = sd_capsule(q, vec2<f32>(-0.114, -0.304), vec2<f32>(-0.130 - curl * 0.3, -0.264), 0.017, 0.0145);
  // Gently curve the distal phalanx tips inward slightly for organic clutching tension.
  let th2 = sd_capsule(q, vec2<f32>(-0.130 - curl * 0.3, -0.264), vec2<f32>(-0.112 - curl * 0.4, -0.224 + curl * 0.25), 0.0145, 0.0122);

  // 4 individually spread, gently arched grasping fingers (distinct joint bend + delicate rounded tips!).
  let f1 = smin(
    sd_capsule(q, vec2<f32>(0.018, -0.266), vec2<f32>(-0.004, -0.238), 0.0115, 0.0092),
    sd_capsule(q, vec2<f32>(-0.004, -0.238), vec2<f32>(-0.024 - curl * 0.8, -0.214 + curl * 0.6), 0.0090, 0.0068),
    0.006
  );
  let f2 = smin(
    sd_capsule(q, vec2<f32>(0.036, -0.246), vec2<f32>(0.012, -0.204), 0.0115, 0.0092),
    sd_capsule(q, vec2<f32>(0.012, -0.204), vec2<f32>(-0.016 - curl, -0.172 + curl * 0.9), 0.0090, 0.0068),
    0.006
  );
  let f3 = smin(
    sd_capsule(q, vec2<f32>(0.052, -0.226), vec2<f32>(0.032, -0.176), 0.011, 0.0090),
    sd_capsule(q, vec2<f32>(0.032, -0.176), vec2<f32>(0.004 - curl * 0.8, -0.136 + curl * 1.1), 0.0088, 0.0065),
    0.006
  );
  // Longest reaching finger gracefully hovering above-right of the blood-ruby eye with crisp black tension gap!
  let f4 = smin(
    sd_capsule(q, vec2<f32>(0.064, -0.210), vec2<f32>(0.058, -0.148), 0.0115, 0.0092),
    sd_capsule(q, vec2<f32>(0.058, -0.148), vec2<f32>(0.026 - curl * 0.6, -0.098 + curl * 1.2), 0.0090, 0.0066),
    0.006
  );

  var d_palm = smin(wr0, b_arc1, 0.022);
  d_palm = smin(d_palm, b_arc2, 0.024);
  d_palm = smin(d_palm, b_knuk, 0.018);
  d_palm = smin(d_palm, b_heel, 0.020);
  let d_thumb = smin(smin(th0, th1, 0.011), th2, 0.009);
  d_palm = smin(d_palm, d_thumb, 0.018);

  let d_fingers = min(min(f1, f2), min(f3, f4));
  var d_body = smin(d_palm, d_fingers, 0.006);

  // Subtle natural organic bone curvature perturbation.
  let bone_wob = (fbm3(vec3<f32>(q * 24.0, 0.4)) - 0.5) * 0.0028;
  d_body = d_body + bone_wob;
  let wrist_cut = -0.398 - q.y;
  d_body = max(d_body, wrist_cut);

  // Organic tendon flow warp so topographic isolines swirl like carved anatomy!
  let tendon = fbm3(vec3<f32>(q * 32.0 + vec2<f32>(1.2, 4.4), 1.9));
  let swirl = vnoise3(vec3<f32>(q * 18.0 + vec2<f32>(-2.0, 1.5), 0.8));
  let h_elev = sqrt(max(-d_body * 22.0, 0.0)) + tendon * 0.28 + swirl * 0.14;
  let h_fing = sqrt(max(-d_fingers * 52.0, 0.0)) + tendon * 0.16;
  let use_f = select(0.0, 1.0, d_fingers < d_palm + 0.002);
  return vec3<f32>(d_body, mix(h_elev, h_fing * 0.72, use_f), use_f);
}

// Delicate gothic barb spines projecting cleanly off knuckle crests.
fn hand_thorns(q: vec2<f32>) -> f32 {
  let s1 = sd_seg(q, vec2<f32>(0.056, -0.280), vec2<f32>(0.092, -0.290));
  let s2 = sd_seg(q, vec2<f32>(0.068, -0.246), vec2<f32>(0.096, -0.238));
  let s3 = sd_seg(q, vec2<f32>(0.060, -0.150), vec2<f32>(0.086, -0.156));
  let s4 = sd_seg(q, vec2<f32>(-0.128, -0.278), vec2<f32>(-0.152, -0.282));
  let s5 = sd_seg(q, vec2<f32>(-0.122, -0.248), vec2<f32>(-0.142, -0.244));
  let s6 = sd_seg(q, vec2<f32>(0.004, -0.324), vec2<f32>(0.012, -0.352));
  return min(min(min(s1, s2), min(s3, s4)), min(s5, s6));
}

fn aa_iso_line(val: f32, fw_val: f32, half_px_frac: f32) -> f32 {
  let dist_zero = abs(fract(val + 0.5) - 0.5);
  let w = max(fw_val * half_px_frac, 0.010);
  let aa = max(fw_val * 0.72, 0.009);
  return 1.0 - smoothstep(w, w + aa, dist_zero);
}

fn eval_hand_layer(p_hand: vec2<f32>, t: f32, fw_px: f32, seed_off: f32) -> vec3<f32> {
  let res_h = sd_hand_top(p_hand, t);
  let d = res_h.x;
  let h = res_h.y;
  let is_f = res_h.z;
  let th_d = hand_thorns(p_hand);

  let h_freq = mix(4.6, 3.0, is_f);
  let val = h * h_freq + seed_off;
  let fw_v = clamp(fwidth(val), 0.008, 0.25);

  let aa = max(fw_px * 0.85, 0.00085);
  let inside = 1.0 - smoothstep(-aa * 0.5, aa, d);

  // Softly open the wrist top cutoff so contour lines vanish gracefully upward instead of closing a boxy bar!
  let cuff_fade = smoothstep(-0.402, -0.376, p_hand.y);
  let rim = (1.0 - smoothstep(0.00035, 0.00115 + aa * 0.6, abs(d))) * cuff_fade;

  let iso_main = aa_iso_line(val, fw_v, 0.54) * smoothstep(-0.002, -0.006, d) * cuff_fade;
  let iso_sub = aa_iso_line(val * 2.0 + 0.37, clamp(fw_v * 2.0, 0.016, 0.35), 0.36) * smoothstep(-0.006, -0.014, d) * (1.0 - is_f) * 0.42 * cuff_fade;

  // Delicate curved thumbnail oval contour & fingertip pad ring.
  let nail_d = abs(length((p_hand - vec2<f32>(-0.118, -0.236)) * vec2<f32>(1.15, 0.80)) - 0.0085);
  let nail_ring = (1.0 - smoothstep(0.00025, 0.00095 + aa * 0.6, nail_d)) * inside * 0.82;
  let thorns = (1.0 - smoothstep(0.0002, 0.00085 + aa * 0.5, th_d)) * 0.72 * cuff_fade;

  let pulse = 0.88 + 0.20 * sin(t * 2.1 - p_hand.y * 14.0 + seed_off);
  let tip_heat = smoothstep(-0.34, -0.09, p_hand.y);

  let line_e = (rim * 1.12 + inside * (iso_main * 0.88 + iso_sub * 0.46 + nail_ring * 0.78) + thorns * 0.78) * pulse * (0.86 + 0.24 * tip_heat);
  let alpha_cov = clamp(max(inside * 0.96 * cuff_fade, max(rim, thorns)), 0.0, 1.0);
  let bloom_a = clamp(smoothstep(0.75, 1.35, line_e) * 0.34, 0.0, 0.34);
  return vec3<f32>(line_e, alpha_cov, bloom_a);
}

@fragment
fn fs_center(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let fw_p = max(length(fwidth(p)), 0.0008);

  let top_h = eval_hand_layer(p, t, fw_p, 0.0);
  let bot_h = eval_hand_layer(-p, t + 1.35, fw_p, 0.43);

  var col = vec3<f32>(0.0);
  var out_a = 0.0;
  var bloom_a = 0.0;

  let h_cov = clamp(max(top_h.y, bot_h.y), 0.0, 1.0);
  let h_red = max(top_h.x, bot_h.x);
  if (h_cov > 0.001) {
    col = vec3<f32>(h_red, 0.0, 0.0) + vec3<f32>(0.0002, 0.0001, 0.00015) * (1.0 - clamp(h_red, 0.0, 1.0));
    out_a = h_cov;
    bloom_a = max(top_h.z, bot_h.z);
  }

  // Central 3D Refractive Blood-Ruby Ocular Core (tight crisp jewel, fierce backlit lower crescent).
  let r_eye = 0.079;
  let re = length(p);
  let en = re / r_eye;
  let eye_dir = normalize(p + vec2<f32>(1e-6, 0.0));
  let fw_ed = max(length(fwidth(eye_dir)), 0.001);

  let halo = exp(-pow(max(en - 0.96, 0.0) * 14.0, 1.8)) * 0.28 * smoothstep(1.42, 0.92, en);

  if (en < 1.5) {
    let nz = sqrt(max(1.0 - min(en * en, 1.0), 0.0));
    let iris_p = p * (1.0 - 0.14 * nz);
    let ir_n = length(iris_p) / r_eye;
    let idir = normalize(iris_p + vec2<f32>(1e-6, 0.0));

    let ir_f1 = ridge3(vec3<f32>(idir * 19.0, ir_n * 2.4 - t * 0.08));
    let ir_f2 = ridge3(vec3<f32>(idir * 46.0 + vec2<f32>(2.7, -1.3), ir_n * 3.4 - t * 0.12));
    let nyq_ir = 1.0 - smoothstep(0.02, 0.05, fw_ed * 46.0);
    let iris_fib = pow(max(ir_f1 * 0.58 + mix(0.5, ir_f2, nyq_ir) * 0.52, 0.0), 2.3);

    let pupil_r = 0.36 + 0.024 * sin(t * 1.15);
    let pupil_jag = (vnoise3(vec3<f32>(idir * 11.0, 0.2)) - 0.5) * 0.045;
    let pupil_m = smoothstep(pupil_r - 0.038, pupil_r + 0.048, ir_n + pupil_jag);
    let collarette = 0.72 + 0.36 * exp(-pow((ir_n - 0.54) * 9.0, 2.0));
    let limbus = 1.0 - smoothstep(0.84, 1.00, en) * 0.78;

    // Dramatic lower-hemisphere backlit blood-ruby crescent + deep brooding upper shadow.
    let back_lobe = 0.24 + 1.08 * smoothstep(-0.32, 0.78, dot(eye_dir, normalize(vec2<f32>(0.18, 0.92))));
    let rim_lit = pow(max(1.0 - nz, 0.0), 3.0) * 0.58;
    let eye_pulse = 0.92 + 0.12 * sin(t * 1.15 + 0.4);

    let iris_red = pupil_m * limbus * collarette * eye_pulse * (
      (0.14 + 1.08 * iris_fib) * back_lobe + rim_lit
    );

    // Ultra-crisp pinprick curved glass cornea glints.
    let glint_uv = p - vec2<f32>(-0.033, -0.023);
    let g_core = exp(-dot(glint_uv, glint_uv) * 72000.0) * 5.2;
    let g_star = (exp(-abs(glint_uv.x) * 640.0) * exp(-abs(glint_uv.y) * 155.0) +
                  exp(-abs(glint_uv.y) * 640.0) * exp(-abs(glint_uv.x) * 155.0)) * 0.85;
    let g2 = exp(-dot(p - vec2<f32>(-0.020, -0.036), p - vec2<f32>(-0.020, -0.036)) * 96000.0) * 3.4;
    let g3 = exp(-dot(p - vec2<f32>(0.045, 0.015), p - vec2<f32>(0.045, 0.015)) * 102000.0) * 2.8;
    let g4 = exp(-dot(p - vec2<f32>(0.037, 0.031), p - vec2<f32>(0.037, 0.031)) * 125000.0) * 2.2;
    let g5 = exp(-dot(p - vec2<f32>(-0.044, -0.008), p - vec2<f32>(-0.044, -0.008)) * 125000.0) * 2.1;
    let g6 = exp(-dot(p - vec2<f32>(0.023, -0.042), p - vec2<f32>(0.023, -0.042)) * 135000.0) * 1.9;
    let g7 = exp(-dot(p - vec2<f32>(0.052, -0.002), p - vec2<f32>(0.052, -0.002)) * 145000.0) * 1.7;
    let spec_w = (g_core + g_star + g2 + g3 + g4 + g5 + g6 + g7) * (0.86 + 0.14 * sin(t * 3.7 + 0.8));

    let sphere_mask = 1.0 - smoothstep(0.955, 1.01, en);
    let eye_col = vec3<f32>(iris_red, 0.0, 0.0) * sphere_mask
                + vec3<f32>(halo * (1.0 - sphere_mask), 0.0, 0.0)
                + vec3<f32>(spec_w, spec_w * 0.84, spec_w * 0.84) * sphere_mask;

    let eye_a = clamp(sphere_mask + halo * 0.28, 0.0, 1.0);
    col = col * (1.0 - eye_a) + eye_col;
    out_a = max(out_a, eye_a);
    let eye_bloom = clamp((smoothstep(0.58, 1.25, iris_red) * 0.42 + clamp(spec_w * 0.25, 0.0, 0.85)) * sphere_mask + halo * 0.10, 0.0, 0.85);
    bloom_a = max(bloom_a, eye_bloom);
  }

  return vec4<f32>(col, clamp(out_a * bloom_a, 0.0, 1.0));
}

// Sparse outward-streaming crimson ash streaks + microscopic fingertip/eye tension sparks.
@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  var out: EmberOut;
  let fid = f32(iid);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let s0 = hash11(fid * 1.913 + 7.3);
  let s1 = hash11(fid * 3.471 + 19.1);
  let s2 = hash11(fid * 5.623 + 37.7);
  let s3 = hash11(fid * 8.117 + 53.9);

  var lx = -1.0;
  var ly = -1.0;
  if (vid == 1u) { lx = 1.0; ly = -1.0; }
  else if (vid == 2u) { lx = -1.0; ly = 1.0; }
  else if (vid == 3u) { lx = -1.0; ly = 1.0; }
  else if (vid == 4u) { lx = 1.0; ly = -1.0; }
  else if (vid == 5u) { lx = 1.0; ly = 1.0; }

  let is_gap = select(0.0, 1.0, iid >= 180u);
  var center = vec2<f32>(0.0);
  var dir = vec2<f32>(1.0, 0.0);
  var len = 0.008;
  var wid = 0.0014;
  var inten = 0.9;
  var phase = 1.0;

  if (is_gap < 0.5) {
    let ang = s0 * TAU;
    dir = vec2<f32>(cos(ang), sin(ang));
    let life = fract(s1 + t * (0.14 + s2 * 0.22));
    let r = 0.39 + life * 0.65;
    center = rot2(dir, sin(t * 0.9 + s3 * TAU) * 0.03) * r;
    len = 0.005 + s2 * 0.011;
    wid = 0.0011 + s3 * 0.0010;
    phase = sin(life * PI);
    inten = 0.55 + s2 * 0.95;
  } else {
    let ang = s0 * TAU + t * (0.28 + s2 * 0.30) * select(-1.0, 1.0, s3 > 0.5);
    let r = 0.086 + s1 * 0.068;
    center = vec2<f32>(cos(ang) * r, sin(ang) * r * 1.12);
    dir = normalize(vec2<f32>(-sin(ang), cos(ang)));
    len = 0.0017 + s2 * 0.0013;
    wid = len;
    phase = 0.40 + 0.60 * sin(t * 4.2 + s3 * TAU);
    inten = 0.78 + s2 * 1.35;
  }

  let tang = dir;
  let norm = vec2<f32>(-tang.y, tang.x);
  let wp = center + tang * (lx * len) + norm * (ly * wid);
  let uv_out = wp * (min_d / res) + vec2<f32>(0.5);
  out.pos = vec4<f32>(uv_out.x * 2.0 - 1.0, (1.0 - uv_out.y) * 2.0 - 1.0, 0.0, 1.0);
  out.local = vec2<f32>(lx, ly);
  out.info = vec4<f32>(is_gap, inten, s3, phase);
  return out;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.local, in.local);
  let core = exp(-d2 * 5.2) * in.info.w;
  let is_gap = in.info.x;
  let e = core * in.info.y;
  let col = select(vec3<f32>(e, 0.0, 0.0), vec3<f32>(e, e * 0.16, e * 0.16), is_gap > 0.5);
  return vec4<f32>(col, clamp(core * 0.28, 0.0, 0.28));
}
