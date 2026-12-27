// SPDX-License-Identifier: MIT
// Study 35 — Abyssal Monolith Tear (CD-35)
// Monumental jagged obsidian sky-tear monolith with domain-warped shattered fracture crown hanging
// above a graceful falling human silhouette and a triad + choir of distinct, bone-articulated gothic
// hands clawing upward against churning zero-G/B pure arterial-crimson volcanic ash clouds.
// Multi-pass: half-res smoke target + full-res MRT (rgba16float + r8unorm bloom mask) + instanced ash/embers.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (aura), p2 (trim), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct ShardData {
  pos_vel: vec4<f32>, // base_x, base_y, sway_x, speed_y
  kp: vec4<f32>,      // size, angle, spin_speed, kind_and_phase (floor=0 obsidian ash, 1 crimson ember)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var smoke_tex: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> shards: array<ShardData>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
};

struct ShardVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) quad: vec2<f32>,
  @location(1) info: vec4<f32>, // kind, alpha, phase, size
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

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let kk = max(k, 1e-5);
  let h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}

fn rot2(v: vec2<f32>, ang: f32) -> vec2<f32> {
  return bm_cmul(v, vec2<f32>(cos(ang), sin(ang)));
}

fn sd_taper_cap(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn sd_ellipse_approx(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let rr = max(r, vec2<f32>(1e-5));
  let k0 = length(p / rr);
  let k1 = length(p / (rr * rr));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

// Smooth tapered quadratic curve for flowing hair wisps and dynamic limbs.
fn sd_qcurve_taper(
  p: vec2<f32>,
  a: vec2<f32>,
  ctrl: vec2<f32>,
  c: vec2<f32>,
  ra: f32,
  rc: f32,
  segs: i32
) -> f32 {
  let lo = min(a, min(ctrl, c)) - vec2<f32>(max(ra, rc) + 0.008);
  let hi = max(a, max(ctrl, c)) + vec2<f32>(max(ra, rc) + 0.008);
  if (p.x < lo.x || p.x > hi.x || p.y < lo.y || p.y > hi.y) {
    return 1.0;
  }
  var prev = a;
  var best = 1.0;
  for (var i = 1; i <= segs; i = i + 1) {
    let s = f32(i) / f32(segs);
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * ctrl + s * s * c;
    let s0 = f32(i - 1) / f32(segs);
    let d = sd_taper_cap(p, prev, curr, mix(ra, rc, s0), mix(ra, rc, s));
    best = min(best, d);
    prev = curr;
  }
  return best;
}

// Gently arched & jagged lightning fracture vein (kills ruler-straight stick silhouettes).
fn sd_fracture_arc(
  p: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  arc_bow: f32,
  ra: f32,
  rb: f32,
  amp: f32,
  seed: f32,
  segs: i32
) -> f32 {
  let pad = max(ra, rb) + abs(amp) * 1.65 + abs(arc_bow) + 0.012;
  let lo = min(a, b) - vec2<f32>(pad);
  let hi = max(a, b) + vec2<f32>(pad);
  if (p.x < lo.x || p.x > hi.x || p.y < lo.y || p.y > hi.y) {
    return 1.0;
  }
  let dir = b - a;
  let len_d = max(length(dir), 1e-5);
  let nrm = vec2<f32>(-dir.y, dir.x) / len_d;
  var prev = a;
  var best = 1.0;
  for (var i = 1; i <= segs; i = i + 1) {
    let s = f32(i) / f32(segs);
    let env = sin(s * BM_PI);
    let j1 = (bm_hash21(vec2<f32>(f32(i) * 4.71 + seed, seed * 2.37)) - 0.5) * 2.0;
    let j2 = sin(s * 18.7 + seed * 5.3) * 0.48 + cos(s * 33.1 + seed * 2.9) * 0.28;
    let curr = mix(a, b, s) + nrm * (arc_bow * env + (j1 * 0.62 + j2 * 0.54) * amp * env);
    let s_prev = f32(i - 1) / f32(segs);
    let r0 = mix(ra, rb, bm_pow_safe(s_prev, 0.70));
    let r1 = mix(ra, rb, bm_pow_safe(s, 0.70));
    let d = sd_taper_cap(p, prev, curr, r0, r1);
    best = min(best, d);
    prev = curr;
  }
  return best;
}

// Bony 3-phalanx gothic claw finger: flared MCP/PIP/DIP knuckles, hollowed waists, wicked hooked claw tip.
fn sd_gothic_finger(
  p: vec2<f32>,
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  p3: vec2<f32>,
  w_base: f32,
  w_tip: f32
) -> f32 {
  let lo = min(min(p0, p1), min(p2, p3)) - vec2<f32>(w_base * 1.45 + 0.004);
  let hi = max(max(p0, p1), max(p2, p3)) + vec2<f32>(w_base * 1.45 + 0.004);
  if (p.x < lo.x || p.x > hi.x || p.y < lo.y || p.y > hi.y) {
    return 1.0;
  }
  let w_k0 = w_base * 1.15;
  let w_m0 = w_base * 0.77;
  let w_k1 = w_base * 0.96;
  let w_m1 = w_base * 0.63;
  let w_k2 = w_base * 0.76;

  let m01 = mix(p0, p1, 0.50);
  let m12 = mix(p1, p2, 0.52);
  let s1a = sd_taper_cap(p, p0, m01, w_k0, w_m0);
  let s1b = sd_taper_cap(p, m01, p1, w_m0, w_k1);
  let s2a = sd_taper_cap(p, p1, m12, w_k1, w_m1);
  let s2b = sd_taper_cap(p, m12, p2, w_m1, w_k2);
  let s3 = sd_taper_cap(p, p2, p3, w_k2 * 0.86, w_tip);
  return smin(smin(min(s1a, s1b), min(s2a, s2b), w_base * 0.24), s3, w_base * 0.20);
}

// True spatial ridged fBM using bm_vnoise3 (no unit-circle radial collapse artifacts).
fn ridge_sp2(p_in: vec2<f32>, z: f32) -> f32 {
  var q = vec3<f32>(p_in, z);
  var acc = 0.0;
  var amp = 0.56;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * r * r;
    norm = norm + amp;
    q = vec3<f32>(
      q.x * 1.66 - q.y * 1.24 + 1.9,
      q.x * 1.24 + q.y * 1.66 - 1.1,
      q.z * 1.92 + 2.3
    );
    amp = amp * 0.50;
  }
  return acc / norm;
}

// Painterly volcanic cumulus billow noise with crisp cauliflower crests and deep dark ash troughs.
fn cloud_billow(p: vec2<f32>, t: f32) -> f32 {
  let warp1 = bm_curl2(p * 3.3 + vec2<f32>(sin(t * 0.19) * 0.14, t * 0.055));
  let warp2 = bm_curl2(p * 7.8 - vec2<f32>(t * 0.025, -t * 0.095) + warp1 * 0.30);
  let q = p + warp1 * 0.115 + warp2 * 0.042;
  let n1 = bm_fbm4(q * vec2<f32>(5.6, 4.6) + vec2<f32>(0.0, t * 0.055));
  let n2 = bm_fbm4(q * vec2<f32>(14.2, 11.4) - vec2<f32>(0.2, t * 0.088));
  let r1 = ridge_sp2(q * vec2<f32>(9.4, 7.2) + vec2<f32>(1.3, t * 0.072), t * 0.05);
  let r2 = ridge_sp2(q * vec2<f32>(21.0, 16.5) - vec2<f32>(0.9, t * 0.115), t * 0.09);
  let raw = n1 * 0.38 + n2 * 0.24 + r1 * 0.25 + r2 * 0.19;
  return clamp((raw - 0.20) * 1.62, 0.0, 1.0);
}

// Half-res churning arterial-crimson volcanic smoke canyon (strictly zero-G/B pure crimson for AgX Punchy).
@fragment
fn fs_smoke(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let b_macro = cloud_billow(p * vec2<f32>(1.12, 0.96), t);
  let b_detail = cloud_billow(p * vec2<f32>(2.55, 2.20) + vec2<f32>(3.1, -1.7), t * 1.15);
  let b_tuft = ridge_sp2(p * vec2<f32>(28.0, 22.0) + vec2<f32>(b_macro * 1.4, t * 0.14), t * 0.08);
  let b_puff = bm_fbm4(p * vec2<f32>(26.0, 21.0) + vec2<f32>(0.0, t * 0.16));

  let sway_x = 0.011 * sin(p.y * 6.0 + t * 0.22) - 0.008 * cos(p.y * 9.4);
  let ax = abs(p.x - sway_x);
  // Dramatic canyon narrows tight high under the torn monolith roots and pinches behind the lower hands.
  let canyon_half = mix(0.118, 0.154, smoothstep(-0.46, -0.02, p.y))
                  * mix(1.0, 0.78, smoothstep(0.12, 0.44, p.y));

  // Crisp painterly stepped cumulus silhouette encroaching aggressively inward from both sides.
  let edge_disp = (b_macro - 0.50) * 0.165 + (b_detail - 0.50) * 0.078 + (b_tuft - 0.50) * 0.030;
  let deck_outer = smoothstep(canyon_half - 0.044, canyon_half + 0.014, ax + edge_disp * 0.90);
  let deck_mid = smoothstep(canyon_half - 0.006, canyon_half + 0.056, ax + edge_disp * 0.78 - 0.010);
  let deck_deep = smoothstep(canyon_half + 0.036, canyon_half + 0.108, ax + edge_disp * 0.70);

  let upper_flank = smoothstep(0.085, 0.24, ax + (b_macro - 0.5) * 0.06) * smoothstep(-0.08, -0.44, p.y);
  let top_corners = smoothstep(-0.28, -0.50, p.y + (b_detail - 0.5) * 0.06) * smoothstep(0.09, 0.26, ax);
  let lower_bank = smoothstep(0.16, 0.49, p.y + (b_macro - 0.5) * 0.15);
  let floor_abyss = smoothstep(0.31, 0.50, p.y + (b_detail - 0.5) * 0.08);

  // Blazing pure arterial-crimson core behind the fissure needle & falling figure.
  let pulse = 0.94 + 0.06 * sin(t * 0.90);
  let d_heart = length((p - vec2<f32>(0.0, -0.055)) * vec2<f32>(1.30, 0.92));
  let d_upper = length((p - vec2<f32>(0.0, -0.205)) * vec2<f32>(1.68, 1.38));
  let d_hand = length((p - vec2<f32>(-0.01, 0.165)) * vec2<f32>(1.52, 1.15));
  let core_rad = (exp(-bm_sq(d_heart * 2.7)) * 0.84 + exp(-bm_sq(d_upper * 2.5)) * 0.56 + exp(-bm_sq(d_hand * 2.8)) * 0.48) * pulse;

  var r = 0.88 + core_rad * 0.72;
  r = r * (0.74 + 0.36 * b_detail + 0.16 * (b_puff - 0.5) + 0.08 * (b_tuft - 0.5));

  // Rich high-contrast painterly cloud decks with dark volcanic soot crevices.
  let d1_col = 0.22 + 0.36 * b_detail + 0.12 * b_tuft;
  let d2_col = 0.095 + 0.19 * b_detail + 0.07 * b_macro;
  let d3_col = 0.022 + 0.060 * b_detail;
  r = mix(r, d1_col, deck_outer * 0.92);
  r = mix(r, d2_col, deck_mid * 0.90);
  r = mix(r, d3_col, deck_deep * 0.94);

  // Fiery backlit crest highlighting along crisp inner cumulus rims facing the central sky inferno.
  let rim_1 = smoothstep(0.16, 0.52, deck_outer) * (1.0 - smoothstep(0.52, 0.90, deck_outer));
  let rim_2 = smoothstep(0.10, 0.50, deck_mid) * (1.0 - smoothstep(0.50, 0.88, deck_mid));
  r = r + (rim_1 * 0.40 * (0.40 + 0.60 * b_detail) + rim_2 * 0.18 * b_tuft) * (1.0 - floor_abyss * 0.86);

  // Brooding deep blood-soot corners framing the black monolith fissure crown.
  r = r * mix(1.0, 0.34, upper_flank);
  r = r * mix(1.0, 0.42, top_corners);
  r = r * mix(1.0, 0.24, lower_bank * (0.56 + 0.44 * (1.0 - b_detail)));
  r = r * mix(1.0, 0.16, floor_abyss);

  let density = clamp(deck_outer * 0.55 + deck_mid * 0.30 + lower_bank * 0.45, 0.0, 1.0);
  return vec4<f32>(bm_crimson_agx(clamp(r, 0.008, 2.30)), density);
}

// Monumental top abyssal sky-tear: slender jagged tapering obsidian fissure + lacy 3-tier upward fracture crown.
fn eval_monolith_tear(p: vec2<f32>, t: f32) -> vec2<f32> {
  if (p.y > -0.045) {
    return vec2<f32>(1.0, 0.0);
  }
  let breathe = 1.0 + 0.026 * sin(t * 0.72);
  let tremor = sin(t * 1.15 + p.y * 16.0) * 0.0008;

  // Tall continuous slender jagged dagger taper (zero kink, zero fat diamond blob, zero thin stick proboscis).
  let v = clamp((p.y + 0.52) / 0.442, 0.0, 1.0);
  let cx = 0.006 + sin(v * 8.2 + 0.5) * 0.0036 * (1.0 - v * 0.65) + tremor;
  let crag_a = (ridge_sp2(vec2<f32>(p.x * 26.0 + 1.2, p.y * 20.0), 0.7) - 0.42) * 0.022;
  let crag_b = (bm_vnoise3(vec3<f32>(p.x * 58.0, p.y * 42.0, 0.3)) - 0.5) * 0.016;
  let hw = (0.044 * bm_pow_safe(max(1.0 - v, 0.0), 1.95) + 0.0022 * (1.0 - v)) * breathe;
  let jag_w = mix(1.10, 0.28, v);
  let tip_y = -0.078 + sin(t * 0.7) * 0.0014;
  var d = max(abs(p.x - cx) - max(hw + (crag_a + crag_b) * jag_w, 0.00012), p.y - tip_y);

  // Subtle carved vertical fissures running along lower blade edge so shaft feels violently split.
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.006, -0.26), vec2<f32>(0.005, -0.074), 0.0010, 0.0044, 0.0002, 0.0022, 1.4, 5));

  // TIER 1: Organic staggered upward-fanning fracture roots fused directly into the tall jagged obsidian shaft.
  // Left primary fan (no symmetric \ | / fork!)
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.004, -0.37), vec2<f32>(-0.072, -0.520), -0.010, 0.011, 0.0018, 0.013, 4.1, 6));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.002, -0.34), vec2<f32>(-0.138, -0.518), 0.014, 0.010, 0.0014, 0.016, 5.2, 7));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.005, -0.39), vec2<f32>(-0.212, -0.512), -0.016, 0.0095, 0.0011, 0.018, 6.4, 7));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.008, -0.42), vec2<f32>(-0.278, -0.492), 0.012, 0.0082, 0.0008, 0.018, 7.3, 6));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.001, -0.39), vec2<f32>(-0.028, -0.520), 0.005, 0.013, 0.0028, 0.010, 8.1, 5));
  // Right primary fan (asymmetric heights & bow curvatures)
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.014, -0.36), vec2<f32>(0.086, -0.520), 0.011, 0.011, 0.0018, 0.013, 9.2, 6));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.016, -0.39), vec2<f32>(0.156, -0.518), -0.014, 0.010, 0.0014, 0.016, 10.5, 7));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.014, -0.33), vec2<f32>(0.228, -0.510), 0.016, 0.0095, 0.0011, 0.018, 11.7, 7));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.020, -0.41), vec2<f32>(0.286, -0.484), -0.013, 0.0082, 0.0008, 0.018, 12.4, 6));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.012, -0.38), vec2<f32>(0.042, -0.520), -0.005, 0.013, 0.0026, 0.010, 13.8, 5));

  // TIER 2: Crooked mid-scale branching obsidian veins shattering upward into the red sky corners.
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.044, -0.40), vec2<f32>(-0.172, -0.518), 0.008, 0.0058, 0.0007, 0.010, 14.3, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.068, -0.39), vec2<f32>(-0.246, -0.448), -0.010, 0.0054, 0.0005, 0.011, 15.1, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.024, -0.36), vec2<f32>(-0.106, -0.468), 0.008, 0.0066, 0.0008, 0.009, 16.2, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.008, -0.34), vec2<f32>(-0.072, -0.432), -0.006, 0.0050, 0.0005, 0.010, 17.4, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.112, -0.43), vec2<f32>(-0.282, -0.432), 0.007, 0.0044, 0.0004, 0.010, 18.6, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.132, -0.44), vec2<f32>(-0.242, -0.518), -0.006, 0.0042, 0.0004, 0.009, 19.3, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.004, -0.24), vec2<f32>(-0.044, -0.312), -0.005, 0.0042, 0.0004, 0.007, 20.1, 4));

  d = min(d, sd_fracture_arc(p, vec2<f32>(0.056, -0.40), vec2<f32>(0.186, -0.516), -0.008, 0.0058, 0.0007, 0.010, 21.5, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.080, -0.39), vec2<f32>(0.258, -0.440), 0.010, 0.0054, 0.0005, 0.011, 22.8, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.036, -0.36), vec2<f32>(0.124, -0.462), -0.008, 0.0064, 0.0008, 0.009, 23.4, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.020, -0.34), vec2<f32>(0.084, -0.428), 0.006, 0.0050, 0.0005, 0.010, 24.9, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.124, -0.43), vec2<f32>(0.288, -0.422), -0.007, 0.0044, 0.0004, 0.010, 25.6, 5));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.146, -0.44), vec2<f32>(0.252, -0.516), 0.006, 0.0042, 0.0004, 0.009, 26.7, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.016, -0.24), vec2<f32>(0.056, -0.308), 0.005, 0.0042, 0.0004, 0.007, 27.3, 4));

  // TIER 3: Hairline fractured spider-cracks webbing the upper crimson ceiling.
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.072, -0.44), vec2<f32>(-0.158, -0.362), 0.007, 0.0028, 0.0003, 0.008, 28.1, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.142, -0.46), vec2<f32>(-0.236, -0.380), -0.007, 0.0026, 0.0003, 0.008, 29.4, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.036, -0.42), vec2<f32>(-0.112, -0.518), 0.005, 0.0038, 0.0004, 0.007, 30.2, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.014, -0.36), vec2<f32>(-0.064, -0.448), -0.004, 0.0032, 0.0003, 0.007, 31.8, 3));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.098, -0.39), vec2<f32>(-0.184, -0.328), 0.006, 0.0024, 0.0003, 0.008, 32.5, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.028, -0.46), vec2<f32>(-0.078, -0.396), 0.006, 0.0052, 0.0007, 0.007, 38.2, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.195, -0.49), vec2<f32>(-0.275, -0.518), -0.005, 0.0034, 0.0004, 0.007, 40.3, 4));

  d = min(d, sd_fracture_arc(p, vec2<f32>(0.086, -0.44), vec2<f32>(0.172, -0.356), -0.007, 0.0028, 0.0003, 0.008, 33.7, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.156, -0.46), vec2<f32>(0.248, -0.372), 0.007, 0.0026, 0.0003, 0.008, 34.3, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.052, -0.42), vec2<f32>(0.126, -0.518), -0.005, 0.0038, 0.0004, 0.007, 35.1, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.024, -0.36), vec2<f32>(0.074, -0.446), 0.004, 0.0032, 0.0003, 0.007, 36.4, 3));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.110, -0.38), vec2<f32>(0.196, -0.320), -0.006, 0.0024, 0.0003, 0.008, 37.9, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.042, -0.46), vec2<f32>(0.092, -0.394), -0.006, 0.0052, 0.0007, 0.007, 39.4, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.205, -0.49), vec2<f32>(0.282, -0.518), 0.005, 0.0034, 0.0004, 0.007, 41.8, 4));

  // Minute splinter flecks clinging closely beside the lower dagger shaft.
  d = min(d, sd_ellipse_approx(p - vec2<f32>(-0.010, -0.172), vec2<f32>(0.0020, 0.0038)));
  d = min(d, sd_ellipse_approx(p - vec2<f32>(0.016, -0.150), vec2<f32>(0.0018, 0.0032)));

  let lip_stress = smoothstep(-0.38, -0.088, p.y) * (0.65 + 0.35 * sin(t * 1.4 - p.y * 16.0));
  return vec2<f32>(d, lip_stress);
}

// Graceful diagonal falling human silhouette (distinct head, tucked hair, reaching arm, zig-zag tumbling legs — zero bat shape!).
fn eval_falling_figure(p_in: vec2<f32>, t: f32) -> f32 {
  let drift = vec2<f32>(sin(t * 0.62) * 0.0026, sin(t * 0.85) * 0.0044);
  let ctr = vec2<f32>(0.002, -0.003) + drift;
  if (length(p_in - ctr) > 0.072) {
    return 1.0;
  }
  let p = rot2(p_in - ctr, -0.22 + sin(t * 0.52) * 0.05);

  // Compact crisp human head & slender neck thrown backward.
  let head = sd_ellipse_approx(p - vec2<f32>(-0.015, 0.008), vec2<f32>(0.0072, 0.0068));
  let neck = sd_taper_cap(p, vec2<f32>(-0.011, 0.010), vec2<f32>(-0.006, 0.012), 0.0030, 0.0034);

  // Compact swept hair curls streaming upward-right/upward from the back of the head (no wide wings!).
  let hs = sin(t * 3.1) * 0.0022;
  var hair = sd_qcurve_taper(p, vec2<f32>(-0.018, 0.005), vec2<f32>(-0.025, -0.006), vec2<f32>(-0.021 + hs, -0.019), 0.0044, 0.0005, 5);
  hair = min(hair, sd_qcurve_taper(p, vec2<f32>(-0.020, 0.008), vec2<f32>(-0.029, 0.002), vec2<f32>(-0.029 - hs * 0.5, -0.010), 0.0036, 0.0005, 5));
  hair = min(hair, sd_qcurve_taper(p, vec2<f32>(-0.014, 0.003), vec2<f32>(-0.018, -0.009), vec2<f32>(-0.013 + hs * 0.4, -0.021), 0.0032, 0.0004, 4));

  // Slender arched torso rising diagonally into hip.
  let chest = sd_taper_cap(p, vec2<f32>(-0.007, 0.011), vec2<f32>(0.004, 0.009), 0.0052, 0.0035);
  let pelvis = sd_taper_cap(p, vec2<f32>(0.004, 0.009), vec2<f32>(0.014, 0.002), 0.0035, 0.0054);
  let torso = smin(chest, pelvis, 0.004);

  // Two distinct slim arms flung upward in desperate balance (staggered heights, zero symmetry!).
  let arm_l = sd_qcurve_taper(p, vec2<f32>(-0.004, 0.008), vec2<f32>(-0.007, -0.005), vec2<f32>(0.002, -0.014), 0.0023, 0.0009, 4);
  let arm_r = sd_qcurve_taper(p, vec2<f32>(0.002, 0.008), vec2<f32>(0.006, 0.000), vec2<f32>(0.012, -0.008), 0.0020, 0.0008, 4);

  // Unmistakable bent zig-zag tumbling human legs.
  let lk = sin(t * 2.1) * 0.0014;
  let leg_u = smin(
    sd_taper_cap(p, vec2<f32>(0.011, 0.001), vec2<f32>(0.016, -0.014), 0.0042, 0.0028),
    sd_taper_cap(p, vec2<f32>(0.016, -0.014), vec2<f32>(0.028, -0.018 + lk), 0.0028, 0.0014),
    0.0020
  );
  let foot_u = sd_taper_cap(p, vec2<f32>(0.028, -0.018 + lk), vec2<f32>(0.032, -0.024 + lk), 0.0016, 0.0008);
  let leg_l = smin(
    sd_taper_cap(p, vec2<f32>(0.014, 0.004), vec2<f32>(0.027, -0.001), 0.0040, 0.0026),
    sd_taper_cap(p, vec2<f32>(0.027, -0.001), vec2<f32>(0.030, -0.011 - lk), 0.0025, 0.0014),
    0.0020
  );
  let foot_l = sd_taper_cap(p, vec2<f32>(0.030, -0.011 - lk), vec2<f32>(0.038, -0.008 - lk), 0.0016, 0.0008);

  var body = smin(smin(head, neck, 0.0022), torso, 0.0025);
  body = smin(body, min(arm_l, arm_r), 0.0018);
  body = smin(body, min(min(leg_u, foot_u), min(leg_l, foot_l)), 0.0020);
  return min(body, hair);
}

// Open, splayed, bone-articulated gothic hand with 3 genuinely distinct poses (no mitten cloning!).
fn eval_claw_hand_pose(
  p_world: vec2<f32>,
  wrist: vec2<f32>,
  scale: f32,
  tilt: f32,
  mirror_x: f32,
  pose: f32,
  fore_base_w: f32,
  fore_len: f32,
  t_phase: f32
) -> f32 {
  let reach = 0.25 * scale;
  if (abs(p_world.x - wrist.x) > reach + 0.09 || p_world.y < wrist.y - reach * 1.18 || p_world.y > wrist.y + fore_len + 0.06) {
    return 1.0;
  }
  let q_raw = rot2(p_world - wrist, tilt);
  let inv_s = 1.0 / max(scale, 0.05);
  let q = vec2<f32>(q_raw.x * mirror_x, q_raw.y) * inv_s;

  // Gracefully curved & tapered forearm entering a crisp bony wrist waist before flaring wide downward.
  let f_len_l = fore_len * inv_s;
  let fore_a = sd_taper_cap(q, vec2<f32>(0.010, f_len_l), vec2<f32>(0.003, f_len_l * 0.48), fore_base_w * inv_s, fore_base_w * inv_s * 0.56);
  let fore_b = sd_taper_cap(q, vec2<f32>(0.003, f_len_l * 0.48), vec2<f32>(0.0, 0.004), fore_base_w * inv_s * 0.56, 0.023);
  let sinew = sd_taper_cap(q, vec2<f32>(-0.018, f_len_l * 0.68), vec2<f32>(-0.010, -0.002), 0.015, 0.009);
  let bone_r = sd_taper_cap(q, vec2<f32>(0.016, f_len_l * 0.62), vec2<f32>(0.011, -0.002), 0.014, 0.009);

  // Sculpted trapezoidal metacarpal palm with bony knuckle ridge.
  let p_h = sd_ellipse_approx(q - vec2<f32>(-0.002, -0.031), vec2<f32>(0.031, 0.033));
  let ray0 = sd_taper_cap(q, vec2<f32>(-0.012, -0.002), vec2<f32>(-0.036, -0.055), 0.011, 0.010);
  let ray1 = sd_taper_cap(q, vec2<f32>(-0.004, -0.004), vec2<f32>(-0.014, -0.068), 0.012, 0.011);
  let ray2 = sd_taper_cap(q, vec2<f32>(0.007, -0.004), vec2<f32>(0.009, -0.069), 0.012, 0.011);
  let ray3 = sd_taper_cap(q, vec2<f32>(0.016, -0.002), vec2<f32>(0.029, -0.055), 0.011, 0.010);
  let thenar = sd_taper_cap(q, vec2<f32>(0.014, -0.006), vec2<f32>(0.038, -0.028), 0.015, 0.012);
  let palm = smin(smin(smin(p_h, ray0, 0.009), smin(ray1, ray2, 0.008), 0.008), smin(ray3, thenar, 0.009), 0.009);

  let breath = sin(t_phase) * 0.008;
  var pk = 1.0;
  var rg = 1.0;
  var md = 1.0;
  var ix = 1.0;
  var th = 1.0;

  if (pose < 0.5) {
    // Pose 0: Iconic splayed hero hand — wide crisp arterial sky gaps between EVERY gnarled bone finger!
    pk = sd_gothic_finger(q,
      vec2<f32>(-0.036, -0.053), vec2<f32>(-0.065, -0.088),
      vec2<f32>(-0.072 + breath, -0.124), vec2<f32>(-0.058 + breath * 1.4, -0.146),
      0.0086, 0.0014);
    rg = sd_gothic_finger(q,
      vec2<f32>(-0.016, -0.067), vec2<f32>(-0.039, -0.120),
      vec2<f32>(-0.044 + breath * 0.7, -0.168), vec2<f32>(-0.032 + breath, -0.194),
      0.0096, 0.0015);
    md = sd_gothic_finger(q,
      vec2<f32>(0.008, -0.069), vec2<f32>(0.001, -0.129),
      vec2<f32>(-0.006 + breath * 0.5, -0.182), vec2<f32>(-0.014 + breath * 0.7, -0.210),
      0.0102, 0.0016);
    ix = sd_gothic_finger(q,
      vec2<f32>(0.028, -0.055), vec2<f32>(0.046, -0.104),
      vec2<f32>(0.044 - breath * 0.5, -0.146), vec2<f32>(0.028 - breath * 0.9, -0.168),
      0.0094, 0.0015);
    th = sd_gothic_finger(q,
      vec2<f32>(0.034, -0.025), vec2<f32>(0.070, -0.042),
      vec2<f32>(0.080 - breath * 0.5, -0.078), vec2<f32>(0.064 - breath * 0.8, -0.106),
      0.0110, 0.0018);
  } else if (pose < 1.5) {
    // Pose 1: Wide-open predatory talon C-claw (distinct wide-spaced sky gaps between grasping claws!).
    pk = sd_gothic_finger(q,
      vec2<f32>(-0.036, -0.054), vec2<f32>(-0.068, -0.082),
      vec2<f32>(-0.066 + breath, -0.118), vec2<f32>(-0.042 + breath * 1.1, -0.130),
      0.0082, 0.0013);
    rg = sd_gothic_finger(q,
      vec2<f32>(-0.016, -0.066), vec2<f32>(-0.038, -0.116),
      vec2<f32>(-0.022 + breath * 0.8, -0.160), vec2<f32>(0.008 + breath, -0.168),
      0.0092, 0.0014);
    md = sd_gothic_finger(q,
      vec2<f32>(0.008, -0.068), vec2<f32>(0.012, -0.128),
      vec2<f32>(0.038 + breath * 0.6, -0.168), vec2<f32>(0.068 + breath * 0.8, -0.160),
      0.0098, 0.0015);
    ix = sd_gothic_finger(q,
      vec2<f32>(0.028, -0.055), vec2<f32>(0.058, -0.094),
      vec2<f32>(0.076 - breath * 0.5, -0.122), vec2<f32>(0.092 - breath * 0.7, -0.106),
      0.0090, 0.0014);
    th = sd_gothic_finger(q,
      vec2<f32>(0.034, -0.022), vec2<f32>(0.066, -0.016),
      vec2<f32>(0.094 - breath * 0.4, -0.034), vec2<f32>(0.094 - breath * 0.6, -0.062),
      0.0108, 0.0017);
  } else {
    // Pose 2: Desperate gaunt vertical reach (choir silhouette variety).
    pk = sd_gothic_finger(q,
      vec2<f32>(-0.034, -0.054), vec2<f32>(-0.058, -0.098),
      vec2<f32>(-0.064 + breath, -0.138), vec2<f32>(-0.050 + breath, -0.162),
      0.0082, 0.0013);
    rg = sd_gothic_finger(q,
      vec2<f32>(-0.014, -0.066), vec2<f32>(-0.026, -0.122),
      vec2<f32>(-0.022 + breath * 0.6, -0.168), vec2<f32>(-0.006 + breath, -0.188),
      0.0090, 0.0014);
    md = sd_gothic_finger(q,
      vec2<f32>(0.008, -0.068), vec2<f32>(0.012, -0.128),
      vec2<f32>(0.018 + breath * 0.5, -0.178), vec2<f32>(0.008 + breath * 0.6, -0.204),
      0.0094, 0.0014);
    ix = sd_gothic_finger(q,
      vec2<f32>(0.028, -0.056), vec2<f32>(0.044, -0.106),
      vec2<f32>(0.050 - breath * 0.4, -0.146), vec2<f32>(0.040 - breath * 0.7, -0.168),
      0.0088, 0.0014);
    th = sd_gothic_finger(q,
      vec2<f32>(0.033, -0.026), vec2<f32>(0.060, -0.052),
      vec2<f32>(0.072 - breath * 0.4, -0.086), vec2<f32>(0.060 - breath * 0.6, -0.112),
      0.0102, 0.0016);
  }

  let fore = smin(fore_a, fore_b, 0.022);
  let wrist_j = smin(smin(fore, sinew, 0.012), bone_r, 0.012);
  var hand = smin(wrist_j, palm, 0.015);
  hand = smin(hand, min(min(pk, rg), min(md, ix)), 0.0052);
  hand = smin(hand, th, 0.0072);
  return hand * scale;
}

// Jagged side-flank gnarled dead thorn twigs curling out from smoke edges.
fn eval_side_thorns(p: vec2<f32>, t: f32) -> f32 {
  if (p.y < 0.04 || abs(p.x) < 0.165) {
    return 1.0;
  }
  let sw = sin(t * 0.62) * 0.003;
  var d = sd_fracture_arc(p, vec2<f32>(-0.295, 0.34), vec2<f32>(-0.214 + sw, 0.162), -0.010, 0.0068, 0.0005, 0.013, 41.2, 6);
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.244, 0.242), vec2<f32>(-0.194, 0.198), 0.004, 0.0032, 0.0003, 0.006, 42.5, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(-0.295, 0.42), vec2<f32>(-0.238, 0.292), -0.008, 0.0080, 0.0006, 0.010, 43.8, 5));

  d = min(d, sd_fracture_arc(p, vec2<f32>(0.295, 0.30), vec2<f32>(0.218 - sw, 0.172), 0.010, 0.0068, 0.0005, 0.013, 44.1, 6));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.252, 0.238), vec2<f32>(0.198, 0.200), -0.004, 0.0035, 0.0003, 0.006, 45.3, 4));
  d = min(d, sd_fracture_arc(p, vec2<f32>(0.295, 0.40), vec2<f32>(0.244, 0.280), 0.008, 0.0080, 0.0006, 0.010, 46.7, 5));
  return d;
}

// Multi-depth recessed choir of reaching hands with staggered organic heights.
fn eval_choir_hands(p: vec2<f32>, t: f32) -> f32 {
  if (p.y < 0.20) {
    return 1.0;
  }
  var d = 1.0;
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(-0.262, 0.448), 0.56, -0.36, 1.0, 1.0, 0.036, 0.16, t * 0.72 + 1.0));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(-0.132, 0.452), 0.48, -0.18, 1.0, 2.0, 0.030, 0.16, t * 0.65 + 2.3));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(-0.088, 0.398), 0.42, 0.08, -1.0, 0.0, 0.026, 0.22, t * 0.80 + 3.1));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(-0.056, 0.348), 0.38, 0.12, 1.0, 2.0, 0.024, 0.26, t * 0.76 + 4.2));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(0.038, 0.422), 0.44, -0.16, -1.0, 2.0, 0.028, 0.18, t * 0.68 + 5.0));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(0.078, 0.376), 0.40, 0.11, -1.0, 0.0, 0.025, 0.24, t * 0.82 + 6.4));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(0.124, 0.446), 0.49, 0.24, 1.0, 1.0, 0.032, 0.16, t * 0.70 + 7.2));
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(0.256, 0.442), 0.54, 0.38, -1.0, 1.0, 0.035, 0.16, t * 0.74 + 8.5));
  return d;
}

// Foreground monumental hero triad with organic wrist taper & flared charred obsidian base.
fn eval_hero_hands(p: vec2<f32>, t: f32) -> f32 {
  if (p.y < 0.04) {
    return 1.0;
  }
  // Towering center splayed hero hand reaching straight up to the falling soul.
  var d = eval_claw_hand_pose(p, vec2<f32>(-0.014, 0.278), 0.96, 0.06, 1.0, 0.0, 0.076, 0.30, t * 0.88);
  // Hero flanking left wide-open predatory C-claw angled violently right-upward!
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(-0.188, 0.368), 0.80, -0.32, 1.0, 1.0, 0.056, 0.23, t * 0.94 + 1.8));
  // Hero flanking right wide-open predatory C-claw angled violently left-upward!
  d = min(d, eval_claw_hand_pose(p, vec2<f32>(0.178, 0.366), 0.81, 0.26, -1.0, 1.0, 0.058, 0.23, t * 0.91 + 3.4));
  // Jagged low charred obsidian ridge hugging the very bottom edge (no boxy plateau around hero wrist).
  let crag = (ridge_sp2(vec2<f32>(p.x * 16.0, 0.6), 0.4) - 0.35) * 0.046;
  let hill = (bm_fbm4(vec2<f32>(p.x * 9.0, 1.4)) - 0.45) * 0.028;
  let floor_d = (0.494 - crag - hill) - p.y;
  return min(d, floor_d);
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let px_aa = 1.0 / max(res.y, 1.0);
  let aura = max(u.u1.y, 0.2);

  // Subtle heat-ripple distortion beneath the abyssal sky-tear tip.
  let rift_d = length((p - vec2<f32>(0.005, -0.15)) * vec2<f32>(2.5, 1.15));
  let heat_off = bm_curl2(p * 12.0 + vec2<f32>(0.0, t * 0.55)) * 0.0024 * exp(-bm_sq(rift_d * 2.0));
  let smoke_s = textureSampleLevel(smoke_tex, u_samp, clamp(in.uv + heat_off, vec2<f32>(0.001), vec2<f32>(0.999)), 0.0);

  // Pure arterial-crimson sky background (zero G/B prevents AgX salmon wash).
  var col = smoke_s.rgb;
  let smoke_den = smoke_s.a;
  var bloom_m = 0.0;

  // Atmospheric volumetric shaft pouring down behind the falling soul from the sky-tear needle.
  let shaft_x = exp(-bm_sq((p.x - 0.004) * 9.8));
  let shaft_y = smoothstep(-0.26, -0.04, p.y) * exp(-max(p.y + 0.04, 0.0) * 4.4);
  col = col + bm_crimson_agx(shaft_x * shaft_y * (0.26 + 0.05 * sin(t * 1.15)) * aura);

  // 1. Recessed choir of reaching gothic arms veiled in arterial smoke haze.
  let d_choir = eval_choir_hands(p, t);
  let cov_choir = 1.0 - smoothstep(-px_aa, px_aa, d_choir);
  if (cov_choir > 0.001) {
    let vein_c = bm_vnoise3(vec3<f32>(p * 30.0, 0.4));
    let depth_fade = smoothstep(0.49, 0.26, p.y);
    let haze_col = bm_crimson_agx(mix(0.008, 0.052, smoke_den * 0.55 + depth_fade * 0.45) + 0.012 * vein_c);
    col = mix(col, haze_col, cov_choir);
  }

  // 2. Jagged side thorns framing the turbulent flanking clouds.
  let d_thorn = eval_side_thorns(p, t);
  let cov_thorn = 1.0 - smoothstep(-px_aa, px_aa, d_thorn);
  if (cov_thorn > 0.001) {
    col = mix(col, bm_crimson_agx(0.0010), cov_thorn);
  }

  // 3. Monumental jagged sky-tear fissure + razor ember lip tension (strictly exterior to obsidian void!).
  let tear_res = eval_monolith_tear(p, t);
  let d_tear = tear_res.x;
  let lip_stress = tear_res.y;
  let cov_tear = 1.0 - smoothstep(-px_aa * 0.9, px_aa * 0.9, d_tear);

  let outer_lip = exp(-max(d_tear, 0.0) * 215.0) * smoothstep(-px_aa, 0.0025, d_tear) * lip_stress;
  let wide_halo = exp(-max(d_tear, 0.0) * 48.0) * (1.0 - cov_tear) * lip_stress * 0.36;
  col = col + bm_crimson_agx((outer_lip * 1.72 + wide_halo * 0.34) * aura);
  bloom_m = max(bloom_m, clamp(outer_lip * 0.92 + wide_halo * 0.22, 0.0, 1.0));

  if (cov_tear > 0.001) {
    let ch_tex = ridge_sp2(vec2<f32>(p.x * 42.0, p.y * 24.0), t * 0.04);
    let inner_crag = smoothstep(-0.010, -0.0008, d_tear) * ch_tex * 0.024 * smoothstep(-0.46, -0.14, p.y);
    col = mix(col, vec3<f32>(0.00030 + inner_crag, 0.00003, 0.00003), cov_tear);
    bloom_m = bloom_m * (1.0 - cov_tear);
  }

  // 4. Haunting falling human silhouette suspended beneath the needle tip.
  let d_fig = eval_falling_figure(p, t);
  let cov_fig = 1.0 - smoothstep(-px_aa * 0.85, px_aa * 0.85, d_fig);
  let fig_rim = exp(-max(d_fig, 0.0) * 290.0) * smoothstep(-px_aa, 0.002, d_fig) * 0.56;
  col = col + bm_crimson_agx(fig_rim * 0.46);
  if (cov_fig > 0.001) {
    col = mix(col, vec3<f32>(0.00028, 0.00003, 0.00003), cov_fig);
    bloom_m = bloom_m * (1.0 - cov_fig);
  }

  // 5. Monumental foreground hero hands (pitch-black obsidian core + sculptural arterial knuckle sheen).
  let d_hero = eval_hero_hands(p, t);
  let cov_hero = 1.0 - smoothstep(-px_aa * 0.9, px_aa * 0.9, d_hero);
  if (cov_hero > 0.001) {
    let e = 0.0025;
    let gx = eval_hero_hands(p + vec2<f32>(e, 0.0), t) - eval_hero_hands(p - vec2<f32>(e, 0.0), t);
    let gy = eval_hero_hands(p + vec2<f32>(0.0, e), t) - eval_hero_hands(p - vec2<f32>(0.0, e), t);
    let n2 = normalize(vec2<f32>(gx, gy) + vec2<f32>(1e-6));
    let up_lit = clamp(dot(n2, normalize(vec2<f32>(0.05, -1.0))), 0.0, 1.0);
    let edge_band = smoothstep(-0.0062, -0.0004, d_hero);
    let tendon_n = bm_vnoise3(vec3<f32>(p * vec2<f32>(44.0, 15.0), 0.8));
    let rim_col = bm_crimson_agx(edge_band * bm_pow_safe(up_lit, 1.55) * (0.28 + 0.16 * tendon_n) * smoothstep(0.46, 0.11, p.y));
    let skin_deep = bm_crimson_agx(0.011 * tendon_n * smoothstep(0.48, 0.22, p.y));
    let obsidian = vec3<f32>(0.00030, 0.00003, 0.00003) + skin_deep + rim_col;
    col = mix(col, obsidian, cov_hero);
    bloom_m = bloom_m * (1.0 - cov_hero);
  }

  // Subtle creeping foreground arterial smoke veil hugging bottom edge so arms emerge from darkness.
  let fg_wisp = bm_fbm4(p * vec2<f32>(12.0, 8.0) + vec2<f32>(sin(t * 0.25) * 0.2, -t * 0.06));
  let fg_veil = smoothstep(0.36, 0.52, p.y + (fg_wisp - 0.5) * 0.075);
  col = mix(col, bm_crimson_agx(0.018 + 0.044 * fg_wisp), fg_veil * 0.36);

  // Brooding outer gothic vignette locking eyes to the vertical rift-soul-hand axis.
  let vig = smoothstep(0.30, 0.70, length((p - vec2<f32>(0.0, -0.02)) * vec2<f32>(1.42, 0.96)));
  col = col * (1.0 - vig * 0.34);

  var out: FragOut;
  out.color = vec4<f32>(max(col, vec3<f32>(0.00028)), clamp(bloom_m, 0.0, 1.0));
  out.bloom_mask = clamp(bloom_m, 0.0, 1.0);
  return out;
}

// Instanced pass: tiny jagged obsidian ash flecks falling beside the tear + micro crimson embers rising.
@vertex
fn vs_shard(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> ShardVsOut {
  let sd = shards[iid];
  let kind = floor(sd.kp.w);
  let phase = fract(sd.kp.w);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);

  var px = sd.pos_vel.x + sin(t * 0.72 + phase * BM_TAU) * sd.pos_vel.z;
  var py = sd.pos_vel.y;
  if (kind < 0.5) {
    py = fract(sd.pos_vel.y + 0.5 + t * sd.pos_vel.w * 0.042) - 0.5;
  } else {
    py = fract(sd.pos_vel.y + 0.5 - t * sd.pos_vel.w * 0.068) - 0.5;
  }

  let idx_x = array<f32, 6>(-1.0, 1.0, -1.0, 1.0, 1.0, -1.0);
  let idx_y = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0);
  let q = vec2<f32>(idx_x[vid], idx_y[vid]);
  let ang = sd.kp.y + t * sd.kp.z;
  let stretch = select(vec2<f32>(0.48, 1.45), vec2<f32>(0.90, 0.90), kind > 0.5);
  let local = rot2(q * sd.kp.x * stretch, ang);

  let wp = vec2<f32>(px, py) + local;
  let ndc = vec2<f32>((wp.x / aspect) * 2.0, -wp.y * 2.0);

  let fig_clear = smoothstep(0.052, 0.095, length(vec2<f32>(px - 0.002, py + 0.003)));
  let v_fade = smoothstep(-0.50, -0.42, py) * smoothstep(0.50, 0.34, py);

  var out: ShardVsOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.quad = q;
  out.info = vec4<f32>(kind, fig_clear * v_fade, phase, sd.kp.x);
  return out;
}

@fragment
fn fs_shard(in: ShardVsOut) -> FragOut {
  let kind = in.info.x;
  let vis = in.info.y;
  let phase = in.info.z;
  let q = in.quad;

  var out: FragOut;
  if (kind < 0.5) {
    let edge = abs(q.x) * 0.90 + abs(q.y) * 0.62 + 0.24 * sin(atan2(q.y, q.x) * 3.0 + phase * BM_TAU);
    let cov = (1.0 - smoothstep(0.54, 0.80, edge)) * vis;
    if (cov < 0.03) {
      discard;
    }
    out.color = vec4<f32>(0.00032, 0.00003, 0.00003, cov);
    out.bloom_mask = 0.0;
    return out;
  }

  let d = length(q);
  let flicker = 0.66 + 0.34 * sin(u.u0.x * 5.8 + phase * BM_TAU);
  let core = exp(-bm_sq(d * 2.7)) * vis * flicker;
  if (core < 0.02) {
    discard;
  }
  out.color = vec4<f32>(bm_crimson_agx(core * 3.65), core);
  out.bloom_mask = clamp(core * 0.98, 0.0, 1.0);
  return out;
}
