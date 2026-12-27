// SPDX-License-Identifier: MIT
// Study 42 — Ritual Ring Altar (CD-42, Iter cd2).
// Pure zero-G/B arterial crimson (AgX Punchy), restrained chiaroscuro silver-gray
// pinpoint dot-matrix halftone monk, crisp needle-thin plumb threads & halos,
// invented non-linguistic geometric sigils, perspective fractured energy rings,
// and knife-sharp woodcut cross-hatched altar plinth. r8unorm MRT bloom mask keeps
// obsidian void, halftone dots, and woodcut ink lines glass-pure.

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

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: vec4<f32>,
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
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-6);
  return min(a, b) - h * h * k * 0.25;
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  return -smin(-a, -b, k);
}

fn sd_ellipse_approx(p: vec2<f32>, ab: vec2<f32>) -> f32 {
  let q = p / ab;
  let k0 = length(q);
  let k1 = length(q / ab);
  return select(-min(ab.x, ab.y), k0 * (k0 - 1.0) / max(k1, 1e-6), k0 > 1e-5);
}

fn sd_capsule(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

fn sd_capsule_taper(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn sd_box(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let d = abs(p) - b;
  return length(max(d, vec2<f32>(0.0))) + min(max(d.x, d.y), 0.0);
}

fn line_stroke(d: f32, half_w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(max(half_w - aa, 0.0), half_w + aa, abs(d));
}

fn fbm3_spatial(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.5;
  var norm = 0.0;
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    norm = norm + amp;
    q = vec3<f32>(q.x * 1.72 - q.z * 1.06, q.y * 2.01 + 3.17, q.x * 1.06 + q.z * 1.72) + vec3<f32>(1.9, 0.7, 2.3);
    amp = amp * 0.5;
  }
  return acc / norm;
}

// Sculpted seated meditating monk silhouette — dignified bald head, clear slender neck,
// calm sloping monastic robe shoulders, bent draped sleeves, cupped mudra hands on knees,
// crossed lotus legs resting grounded inside the inner ritual ring.
struct MonkSample {
  d: f32,
  tone: f32,
  crimson_bounce: f32,
  forehead_dot: f32,
};

fn monk_height_raw(p: vec2<f32>) -> f32 {
  let px_m = abs(p.x);

  // Serene bald cranium with subtle ears and tapered calm jawline
  let hd = p - vec2<f32>(0.0, 0.546);
  let jaw_t = smoothstep(-0.002, 0.030, hd.y);
  let head_rx = mix(0.0256, 0.0164, jaw_t);
  let d_head = sd_ellipse_approx(hd, vec2<f32>(head_rx, 0.030));
  let d_ears = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.0242, 0.546), vec2<f32>(0.0228, 0.558), 0.0030, 0.0022);
  let d_cranium = smin(d_head, d_ears, 0.0030);

  // Clear slender neck connecting calmly into collar
  let d_neck = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.0, 0.568), vec2<f32>(0.0, 0.598), 0.0102, 0.0132);

  // Natural gently rounded horizontal monastic robe shoulders (serene head-to-shoulder drop)
  let d_collar = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.0, 0.602), vec2<f32>(0.048, 0.616), 0.0155, 0.022);
  let d_deltoid = sd_ellipse_approx(vec2<f32>(px_m - 0.056, p.y - 0.632), vec2<f32>(0.027, 0.025));
  let d_chest = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.0, 0.624), vec2<f32>(0.0, 0.728), 0.055, 0.053);
  let d_waist = sd_ellipse_approx(vec2<f32>(px_m, p.y - 0.735), vec2<f32>(0.057, 0.030));
  let d_torso = smin(smin(smin(d_collar, d_deltoid, 0.012), d_chest, 0.015), d_waist, 0.016);

  // Soft curved loose monastic sleeves draping out to bent elbows, tapering onto outer knees
  let d_uarm = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.068, 0.630), vec2<f32>(0.088, 0.686), 0.024, 0.022);
  let d_elbow = sd_ellipse_approx(vec2<f32>(px_m - 0.088, p.y - 0.688), vec2<f32>(0.021, 0.020));
  let d_farm = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.088, 0.688), vec2<f32>(0.114, 0.740), 0.0185, 0.0125);
  let d_hand = sd_ellipse_approx(vec2<f32>(px_m - 0.123, p.y - 0.743), vec2<f32>(0.0175, 0.0105));
  let d_thumb = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.111, 0.739), vec2<f32>(0.130, 0.734), 0.0038, 0.0024);
  let d_arm = smin(smin(smin(d_uarm, d_elbow, 0.010), d_farm, 0.010), smin(d_hand, d_thumb, 0.0045), 0.006);

  // Crossed lotus thighs & knees sitting firmly grounded inside the inner ritual ring
  let d_thigh = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.006, 0.752), vec2<f32>(0.104, 0.788), 0.027, 0.022);
  let d_knee = sd_ellipse_approx(vec2<f32>(px_m - 0.112, p.y - 0.790), vec2<f32>(0.025, 0.019));
  let d_shin = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.0, 0.799), vec2<f32>(0.105, 0.808), 0.020, 0.014);
  let d_lotus = smin(smin(d_thigh, d_knee, 0.013), d_shin, 0.011);

  // Delicate small shadow notch between lower forearm and ribcage (subtle, never harsh robot slit)
  let d_gap = sd_capsule_taper(vec2<f32>(px_m, p.y), vec2<f32>(0.068, 0.706), vec2<f32>(0.075, 0.742), 0.0048, 0.0072);
  let d_arm_torso = smax(smin(d_torso, d_arm, 0.010), -d_gap, 0.005);

  var d = smin(smin(d_cranium, d_neck, 0.0038), d_arm_torso, 0.0058);
  d = smin(d, d_lotus, 0.013);
  d = smax(d, p.y - 0.819, 0.006);
  return d;
}

fn eval_monk(p: vec2<f32>, breath: f32) -> MonkSample {
  var out: MonkSample;
  out.d = monk_height_raw(p);
  out.tone = 0.0;
  out.crimson_bounce = 0.0;
  out.forehead_dot = 0.0;

  if (out.d > 0.012) {
    return out;
  }

  let px_m = abs(p.x);
  let eps = 0.0014;
  let depth_sdf = clamp(-out.d / 0.038, 0.0, 1.0);
  let gx = monk_height_raw(p + vec2<f32>(eps, 0.0)) - monk_height_raw(p - vec2<f32>(eps, 0.0));
  let gy = monk_height_raw(p + vec2<f32>(0.0, eps)) - monk_height_raw(p - vec2<f32>(0.0, eps));
  let grad_len = max(length(vec2<f32>(gx, gy)), 1e-6);
  let n_xy = vec2<f32>(gx, gy) / grad_len;
  let nz = sqrt(max(1.0 - min(dot(n_xy, n_xy) * (1.0 - depth_sdf * 0.48), 0.96), 0.04));
  let n = bm_safe_norm(vec3<f32>(n_xy.x * (0.95 - depth_sdf * 0.35), n_xy.y * (0.95 - depth_sdf * 0.35), nz));

  let l_top = bm_safe_norm(vec3<f32>(0.06, -0.90, 0.43));
  let rim = pow(clamp(1.0 - n.z, 0.0, 1.0), 2.35);
  let top_lit = clamp(dot(n, l_top) * 0.5 + 0.5, 0.0, 1.0);

  // Haunting restrained chiaroscuro: deep obsidian robe interior with silver-gray sculptural highlights
  var lum = 0.0;

  // Bald cranium dome (soft forehead light, deep enigmatic face cavity, subtle ear rim)
  let hd = p - vec2<f32>(0.0, 0.546);
  let head_mask = 1.0 - smoothstep(-0.002, 0.005, sd_ellipse_approx(hd, vec2<f32>(0.0268, 0.031)));
  let crown_lit = smoothstep(0.556, 0.517, p.y) * smoothstep(0.024, 0.003, px_m) * (0.85 + 0.15 * breath);
  let temple_rim = smoothstep(0.012, 0.025, px_m) * smoothstep(0.574, 0.530, p.y) * 0.36;
  let ear_hi = exp(-pow((px_m - 0.0240) / 0.004, 2.0) - pow((p.y - 0.550) / 0.007, 2.0)) * 0.22;
  let eye_socket = exp(-dot(vec2<f32>((px_m - 0.0082) * 1.4, (p.y - 0.546) * 2.2), vec2<f32>((px_m - 0.0082) * 1.4, (p.y - 0.546) * 2.2)) / 0.00010);
  let jaw_shadow = smoothstep(0.546, 0.568, p.y) * smoothstep(0.019, 0.002, px_m);
  let nose_hi = exp(-pow(p.x / 0.0022, 2.0) - pow((p.y - 0.550) / 0.006, 2.0)) * 0.15;
  let head_lum = (crown_lit * 0.48 + temple_rim * 0.42 + ear_hi + nose_hi) * (1.0 - 0.85 * eye_socket) * (1.0 - 0.82 * jaw_shadow);
  lum = mix(lum, head_lum, head_mask);

  // Subtle neck edge light
  let neck_edge = smoothstep(0.007, 0.012, px_m) * smoothstep(0.568, 0.578, p.y) * smoothstep(0.598, 0.588, p.y) * 0.12;

  // Rounded horizontal shoulder sheen + contoured sleeve edges + deep obsidian torso hollow
  let shoulder_top = exp(-pow((p.y - (0.606 + px_m * 0.18)) / 0.018, 2.0)) * smoothstep(0.014, 0.032, px_m) * smoothstep(0.105, 0.068, px_m);
  let outer_arm_lit = smoothstep(0.064, 0.095, px_m) * smoothstep(0.755, 0.615, p.y) * (0.09 + 0.30 * rim);
  let sleeve_crevice = exp(-pow((px_m - (0.060 + (p.y - 0.635) * 0.22)) / 0.0085, 2.0)) * smoothstep(0.625, 0.665, p.y) * smoothstep(0.745, 0.690, p.y);
  let torso_hollow = smoothstep(0.056, 0.014, px_m) * smoothstep(0.612, 0.652, p.y) * smoothstep(0.768, 0.718, p.y);

  // Curved diagonal kesa robe fold sweeping organically across torso
  let diag_curve = p.x - (p.y - 0.658) * 0.64 - 0.006 * sin((p.y - 0.60) * 18.0);
  let diag_seam = exp(-pow(diag_curve / 0.0062, 2.0)) * smoothstep(0.596, 0.618, p.y) * smoothstep(0.738, 0.708, p.y) * 0.28;
  let diag_fold_opp = exp(-pow(sd_capsule(p, vec2<f32>(0.042, 0.606), vec2<f32>(-0.010, 0.666), 0.002) / 0.0060, 2.0)) * 0.20;
  let left_shoulder_drape = smoothstep(-0.012, -0.058, p.x) * smoothstep(0.604, 0.635, p.y) * smoothstep(0.720, 0.662, p.y) * 0.14;

  // Soft curved cloth ripple drapery along loose sleeves
  let sleeve_fold = 0.5 + 0.5 * sin((p.y * 175.0 - px_m * 64.0) + bm_vnoise(p * 34.0) * 1.6);
  let sleeve_hi = smoothstep(0.056, 0.092, px_m) * smoothstep(0.620, 0.725, p.y) * sleeve_fold * 0.085;

  // Crossed lotus knees, subtle curved shin lap & cupped mudra hands
  let knee_mound = exp(-pow((px_m - 0.104) / 0.032, 2.0) - pow((p.y - 0.786) / 0.016, 2.0)) * 0.22;
  let lap_ridge = exp(-pow((p.y - (0.785 - px_m * 0.09)) / 0.007, 2.0)) * smoothstep(0.112, 0.020, px_m) * 0.14;
  let hand_hi = exp(-pow((px_m - 0.122) / 0.017, 2.0) - pow((p.y - 0.742) / 0.009, 2.0)) * 0.26;
  let elbow_lit = exp(-pow((px_m - 0.096) / 0.015, 2.0) - pow((p.y - 0.698) / 0.020, 2.0)) * 0.16;
  let shin_arc = exp(-pow(abs(p.y - (0.808 - px_m * 0.05)) / 0.006, 2.0)) * smoothstep(0.100, 0.018, px_m) * 0.11;

  let body_lum = (shoulder_top * 0.36 + outer_arm_lit * 0.55 + diag_seam + diag_fold_opp + left_shoulder_drape + sleeve_hi + top_lit * 0.04) * (1.0 - 0.72 * sleeve_crevice) * (1.0 - 0.80 * torso_hollow)
    + neck_edge + knee_mound + lap_ridge + hand_hi + elbow_lit + shin_arc;

  lum = max(lum, body_lum * (1.0 - head_mask * 0.92));
  lum = lum + rim * 0.12 * smoothstep(0.006, 0.0, abs(out.d));
  lum = lum * (0.95 + 0.08 * breath * smoothstep(0.75, 0.52, p.y));

  let floor_prox = smoothstep(0.708, 0.816, p.y) * smoothstep(0.028, 0.128, px_m);
  let hand_bounce = smoothstep(0.722, 0.756, p.y) * smoothstep(0.092, 0.130, px_m) * 0.52;
  out.crimson_bounce = clamp((floor_prox * 0.30 + hand_bounce) * (0.85 + 0.15 * breath), 0.0, 0.60);

  let bindi_d = length(p - vec2<f32>(0.0, 0.5335));
  out.forehead_dot = 1.0 - smoothstep(0.0012, 0.0025, bindi_d);

  out.tone = clamp(pow(max(lum, 0.0), 1.18), 0.0, 1.0);
  return out;
}

// Abstract invented geometric ritual sigils (strictly non-linguistic SDF geometry).
fn eval_sigil(p: vec2<f32>, idx: i32, sz: f32, aa: f32) -> f32 {
  let q = p / sz;
  let w = 0.056;
  let aw = max(aa / sz, 0.028);
  var d = 10.0;

  if (idx == 0) {
    let a = vec2<f32>(-0.52, -0.32);
    let b = vec2<f32>( 0.52, -0.32);
    let c = vec2<f32>( 0.00,  0.56);
    d = min(d, sd_capsule(q, a, b, 0.0));
    d = min(d, sd_capsule(q, b, c, 0.0));
    d = min(d, sd_capsule(q, c, a, 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(0.0, -0.66), vec2<f32>(0.0, 0.68), 0.0));
    let pip = length(q - vec2<f32>(0.0, -0.82)) - 0.085;
    return max(line_stroke(d, w, aw), 1.0 - smoothstep(-aw, aw, pip));
  } else if (idx == 1) {
    let n = vec2<f32>(0.0, -0.62);
    let e = vec2<f32>(0.50, 0.0);
    let s = vec2<f32>(0.0,  0.62);
    let ww = vec2<f32>(-0.50, 0.0);
    d = min(d, sd_capsule(q, n, e, 0.0));
    d = min(d, sd_capsule(q, e, s, 0.0));
    d = min(d, sd_capsule(q, s, ww, 0.0));
    d = min(d, sd_capsule(q, ww, n, 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(-0.74, 0.0), vec2<f32>(0.74, 0.0), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(-0.68, -0.38), vec2<f32>(-0.68, 0.38), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>( 0.68, -0.38), vec2<f32>( 0.68, 0.38), 0.0));
    return line_stroke(d, w, aw);
  } else if (idx == 2) {
    let arc = abs(length(q - vec2<f32>(0.0, 0.08)) - 0.52);
    if (q.y < 0.08) { d = min(d, arc); }
    d = min(d, sd_capsule(q, vec2<f32>(-0.32, -0.05), vec2<f32>(-0.32, 0.62), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>( 0.32, -0.05), vec2<f32>( 0.32, 0.62), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(-0.52, 0.24), vec2<f32>( 0.52, 0.24), 0.0));
    let pip = abs(q.x) + abs(q.y - 0.50) - 0.13;
    return max(line_stroke(d, w, aw), 1.0 - smoothstep(-aw, aw, pip));
  } else if (idx == 3) {
    d = min(d, abs(length(q) - 0.42));
    d = min(d, sd_capsule(q, vec2<f32>(-0.52, 0.34), vec2<f32>(0.0, -0.64), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>( 0.52, 0.34), vec2<f32>(0.0, -0.64), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(0.0, -0.74), vec2<f32>(0.0, 0.74), 0.0));
    return line_stroke(d, w, aw);
  } else if (idx == 4) {
    if (q.y < 0.05) {
      d = min(d, abs(length(q - vec2<f32>(0.0, 0.05)) - 0.48));
    }
    d = min(d, sd_capsule(q, vec2<f32>(-0.58, 0.05), vec2<f32>(0.58, 0.05), 0.0));
    d = min(d, sd_capsule(q, vec2<f32>(-0.44, 0.38), vec2<f32>(0.44, 0.38), 0.0));
    let p0 = length(q - vec2<f32>(-0.26, 0.60)) - 0.068;
    let p1 = length(q - vec2<f32>( 0.00, 0.60)) - 0.068;
    let p2 = length(q - vec2<f32>( 0.26, 0.60)) - 0.068;
    let pips = min(min(p0, p1), p2);
    return max(line_stroke(d, w, aw), 1.0 - smoothstep(-aw, aw, pips));
  }
  let outer_sq = abs(sd_box(q, vec2<f32>(0.54, 0.64)));
  let inner_ci = abs(length(q - vec2<f32>(0.04, 0.06)) - 0.32);
  d = min(outer_sq, inner_ci);
  d = min(d, sd_capsule(q, vec2<f32>(-0.54, -0.18), vec2<f32>(0.54, -0.32), 0.0));
  d = min(d, sd_capsule(q, vec2<f32>(-0.30, -0.64), vec2<f32>(-0.30, 0.64), 0.0));
  d = min(d, sd_capsule(q, vec2<f32>(0.32, 0.64), vec2<f32>(0.64, 0.64), 0.0));
  return line_stroke(d, w, aw);
}

// Sparse pinpoint dust flecks drifting in seamless 4.8s harmonic loop.
fn eval_dust_layer(p: vec2<f32>, cell_sz: f32, loop_ang: f32, seed_off: vec2<f32>, px: f32, density: f32) -> f32 {
  let g = p / cell_sz + seed_off;
  let cell = floor(g);
  let rnd = bm_hash22(cell);
  if (bm_hash21(cell + vec2<f32>(19.3, 7.1)) < density) { return 0.0; }
  let drift = vec2<f32>(
    0.14 * sin(loop_ang + rnd.x * BM_TAU),
    0.18 * cos(loop_ang + rnd.y * BM_TAU)
  );
  let pos = 0.24 + 0.52 * rnd + drift;
  let d = length((fract(g) - pos) * cell_sz);
  let rad = (0.42 + 0.72 * bm_hash21(cell + vec2<f32>(4.7, 29.1))) * px;
  let twinkle = 0.55 + 0.45 * sin(loop_ang * 2.0 + rnd.x * 13.7);
  return (1.0 - smoothstep(rad * 0.25, rad * 1.25, d)) * twinkle;
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let px = 1.0 / res.y;
  let uv = in.uv;
  let t = u.u0.x * max(u.u1.x, 0.0);

  // Seamless 4.8s loop (60 frames * 0.08s = 4.8s)
  let loop_ang = t * (BM_TAU / 4.8);
  let breath = 0.5 + 0.5 * sin(loop_ang);

  let CX = 0.478;
  let p = vec2<f32>((uv.x - CX) * aspect, uv.y);

  // Pure obsidian black void
  var rgb = vec3<f32>(0.0);
  var bloom_m = 0.0;

  // 1. Subtle pinpoint arterial-crimson dust specks
  let dust_zone = smoothstep(0.90, 0.68, uv.y);
  let dust1 = eval_dust_layer(p, 0.072, loop_ang, vec2<f32>(1.3, 4.1), px, 0.70);
  let dust2 = eval_dust_layer(p, 0.038, -loop_ang, vec2<f32>(9.2, 2.7), px, 0.87);
  let dust = (dust1 * 0.78 + dust2 * 0.48) * dust_zone;
  rgb = rgb + bm_crimson_agx(dust * 0.76);
  bloom_m = max(bloom_m, dust * 0.14);

  // 2. Monk SDF evaluation early for behind-figure occlusion
  let monk = eval_monk(p, breath);
  let monk_aa = max(px * 0.85, 0.0004);
  let monk_occ = 1.0 - smoothstep(-monk_aa, monk_aa, monk.d);

  // 3. Razor-thin weathered upper halo arc
  let c_top = vec2<f32>(0.0, 0.000);
  let r_top = 0.1072;
  let d_top_v = p - c_top;
  let d_top = length(d_top_v) - r_top;
  let top_erode = bm_ridge3_s1(d_top_v, 0.45 + 0.16 * sin(loop_ang));
  let top_gap = smoothstep(0.30, 0.56, top_erode);
  let top_line = line_stroke(d_top, 0.36 * px, 0.62 * px) * (0.28 + 0.72 * top_gap);
  let top_halo = top_line * (0.76 + 0.14 * breath);
  rgb = rgb + bm_crimson_agx(top_halo);
  bloom_m = max(bloom_m, top_halo * 0.24);

  // 4. Razor-thin weathered mid halo ring behind monk's head
  let c_mid = vec2<f32>(0.0, 0.489);
  let r_mid = 0.0990;
  let d_mid_v = p - c_mid;
  let d_mid = length(d_mid_v) - r_mid;
  let c_rot = cos(loop_ang);
  let s_rot = sin(loop_ang);
  let mid_dir = vec2<f32>(d_mid_v.x * c_rot - d_mid_v.y * s_rot, d_mid_v.x * s_rot + d_mid_v.y * c_rot);
  let mid_erode = bm_ridge3_s1(mid_dir, 1.35 + 0.14 * c_rot);
  let mid_gap = smoothstep(0.28, 0.54, mid_erode);
  let mid_line = line_stroke(d_mid, 0.36 * px, 0.62 * px) * (0.26 + 0.74 * mid_gap);
  let mid_halo = mid_line * (1.0 - monk_occ) * (0.78 + 0.16 * breath);
  rgb = rgb + bm_crimson_agx(mid_halo);
  bloom_m = max(bloom_m, mid_halo * 0.26);

  // 5. Perspective concentric glowing arterial-crimson ritual floor rings (crisp black trenches between rings!)
  let ring_cy = 0.799;
  let dy = uv.y - ring_cy;
  let persp = 1.0 / max(1.0 + dy * 1.72, 0.34);
  let q_floor = vec2<f32>(p.x * persp, dy * persp * 3.82);
  let rr = length(q_floor);
  let q_dir = q_floor / max(rr, 1e-5);
  let floor_band = smoothstep(0.718, 0.736, uv.y) * smoothstep(0.892, 0.868, uv.y);

  // Counter-rotating S^1 angular crackle masks (zero pie-slice seam artifacts)
  let dir_cw = vec2<f32>(q_dir.x * c_rot - q_dir.y * s_rot, q_dir.x * s_rot + q_dir.y * c_rot);
  let dir_ccw = vec2<f32>(q_dir.x * c_rot + q_dir.y * s_rot, -q_dir.x * s_rot + q_dir.y * c_rot);
  let f_noise_a = bm_ridge3_s1(dir_cw, 2.2 + rr * 9.0);
  let f_noise_b = bm_ridge3_s1(dir_ccw, 5.1 + rr * 13.0);
  let spatial_crack = fbm3_spatial(vec3<f32>(q_floor * 32.0, 0.4 + 0.28 * s_rot));

  let thick_p = mix(0.66, 1.28, smoothstep(-0.075, 0.075, dy));

  // Knife-sharp outer ellipse ring
  let r_outer = exp(-pow(abs(rr - 0.268) / (0.0012 * thick_p), 1.85)) * (0.68 + 0.32 * f_noise_a);
  let r_outer_edge = line_stroke(rr - 0.268, 0.0008 * thick_p, 0.75 * px * persp * 2.4) * (0.72 + 0.28 * f_noise_b);

  // Crisp drypoint fractured lightning filaments sweeping the dark outer trough
  let crack_zone = smoothstep(0.194, 0.210, rr) * smoothstep(0.268, 0.248, rr);
  let arc_wave1 = abs(sin(rr * 96.0 + spatial_crack * 5.2 + f_noise_a * 2.8));
  let arc_wave2 = abs(sin(rr * 138.0 - spatial_crack * 4.4 + f_noise_b * 3.1));
  let cracks = (pow(clamp(1.0 - arc_wave1, 0.0, 1.0), 11.0) * smoothstep(0.40, 0.74, f_noise_b)
              + pow(clamp(1.0 - arc_wave2, 0.0, 1.0), 13.0) * smoothstep(0.46, 0.78, f_noise_a) * 0.75) * crack_zone * 1.35;

  // Hero sweeping glowing crimson ring with carved organic breaks
  let r_hero_gap = smoothstep(0.24, 0.50, f_noise_a + 0.24 * spatial_crack);
  let r_hero = exp(-pow(abs(rr - 0.214) / (0.0028 * thick_p), 1.75)) * (0.38 + 0.85 * r_hero_gap);
  let r_hero_core = exp(-pow(abs(rr - 0.214) / (0.0012 * thick_p), 2.0)) * (0.50 + 0.70 * r_hero_gap);
  let r_hero_inner = exp(-pow(abs(rr - 0.203) / (0.0009 * thick_p), 2.0)) * (0.45 * smoothstep(0.45, 0.72, f_noise_b));

  // Crisp concentric inner razor rings surrounding the crossed knees (black trenches preserved!)
  let r_mid1 = exp(-pow(abs(rr - 0.167) / (0.0012 * thick_p), 1.9)) * (0.55 + 0.45 * f_noise_b);
  let r_mid2 = exp(-pow(abs(rr - 0.153) / (0.0010 * thick_p), 1.9)) * (0.45 + 0.55 * f_noise_a);
  let r_in1 = exp(-pow(abs(rr - 0.132) / (0.0012 * thick_p), 1.9)) * (0.60 + 0.40 * f_noise_b);
  let r_in2 = exp(-pow(abs(rr - 0.119) / (0.0009 * thick_p), 1.95)) * (0.42 + 0.58 * f_noise_a);

  let r_glow_bed = exp(-pow(abs(rr - 0.214) / 0.022, 1.8)) * (0.036 + 0.020 * breath);

  // Back arcs pass behind monk; front arcs sweep across bottom hem
  let front_wrap = smoothstep(-0.006, 0.020, dy);
  let ring_occ = mix(1.0 - monk_occ * 0.97, 1.0, front_wrap * smoothstep(0.808, 0.820, uv.y));
  let floor_energy = (r_outer * 1.35 + r_outer_edge * 0.85 + r_hero * 1.55 + r_hero_core * 1.25 + r_hero_inner + r_mid1 * 1.15 + r_mid2 * 0.88 + r_in1 * 1.10 + r_in2 * 0.75 + cracks + r_glow_bed) * floor_band * ring_occ;
  let floor_pulse = 0.94 + 0.12 * breath;
  rgb = rgb + bm_crimson_agx(floor_energy * floor_pulse);
  bloom_m = max(bloom_m, clamp(floor_energy * 0.36, 0.0, 0.82));

  // 6. Knife-sharp distressed woodcut & cross-hatched crimson altar plinth (bottom band y ≈ 0.856..1.0)
  let altar_mask_y = smoothstep(0.854, 0.866, uv.y);
  if (altar_mask_y > 0.001) {
    let n_coarse = fbm3_spatial(vec3<f32>(uv.x * 26.0, uv.y * 52.0, 1.2));
    let n_fine = fbm3_spatial(vec3<f32>(uv.x * 96.0, uv.y * 145.0, 3.7));
    let n_scratch = fbm3_spatial(vec3<f32>(uv.x * 195.0, uv.y * 16.0, 2.1));

    // Inner bright scarlet sanctuary rectangle x ∈ [0.278, 0.668]
    let inner_x = smoothstep(0.274, 0.281, uv.x) * smoothstep(0.672, 0.665, uv.x);
    let inner_y = smoothstep(0.899, 0.906, uv.y);
    let rect_mask = inner_x * inner_y;

    // Luminous scarlet panel finely ruled with crisp engraved horizontal printmaking lines
    let h_scrim = bm_aa_box_periodic(uv.y * 268.0, px * 268.0 * 1.0, 0.72);
    // Sharp vertical carved flutes emerging dramatically along bottom edge
    let v_flute_zone = smoothstep(0.954, 0.968, uv.y);
    let v_flutes = bm_aa_box_periodic(p.x * 320.0, px * 320.0 * 1.0, 0.62);
    let rect_tex = mix(0.28 + 0.72 * h_scrim, 0.18 + 0.82 * v_flutes, v_flute_zone * 0.88);
    let edge_wear = smoothstep(0.12, 0.36, n_fine * 0.58 + n_coarse * 0.42);
    let center_boost = exp(-pow((uv.x - 0.472) / 0.16, 2.0)) * 0.32;
    let inner_glow = (1.12 + center_boost + 0.36 * smoothstep(0.992, 0.910, uv.y) + 0.10 * breath) * rect_tex * (0.64 + 0.36 * edge_wear);

    // Restrained dark distressed horizon lintel bar (thin broken scarlet streaks, NOT thick red slab!)
    let ledge_band = smoothstep(0.862, 0.868, uv.y) * smoothstep(0.904, 0.897, uv.y);
    let ledge_x = smoothstep(0.14, 0.25, uv.x) * smoothstep(0.86, 0.75, uv.x);
    let ledge_tear = smoothstep(0.56, 0.72, fbm3_spatial(vec3<f32>(uv.x * 40.0, uv.y * 130.0, 4.4)));
    let ledge_h = bm_aa_box_periodic(uv.y * 215.0, px * 215.0 * 1.0, 0.38);
    let ledge_center_bar = smoothstep(0.0025, 0.0005, abs(uv.y - 0.899)) * inner_x * 0.75;
    let ledge_val = ledge_band * ledge_x * ledge_tear * (0.18 + 0.82 * ledge_h) * 0.88 + ledge_center_bar * (0.55 + 0.45 * n_coarse);

    // Pitch-black woodcut flanking pillars slashed with sharp vertical scarlet fissures
    let l_pillar = smoothstep(0.194, 0.204, uv.x) * smoothstep(0.278, 0.270, uv.x) * smoothstep(0.892, 0.904, uv.y);
    let r_pillar = smoothstep(0.670, 0.678, uv.x) * smoothstep(0.768, 0.756, uv.x) * smoothstep(0.892, 0.904, uv.y);
    let v_cuts = smoothstep(0.52, 0.66, n_scratch) * bm_aa_box_periodic(p.x * 290.0, px * 290.0 * 1.0, 0.36);
    let seam_l = smoothstep(0.009, 0.001, abs(uv.x - 0.220)) * smoothstep(0.30, 0.54, n_coarse) * smoothstep(0.922, 0.960, uv.y);
    let seam_r = smoothstep(0.009, 0.001, abs(uv.x - 0.746)) * smoothstep(0.34, 0.56, n_coarse) * smoothstep(0.916, 0.958, uv.y);
    let jamb_l = smoothstep(0.004, 0.001, abs(uv.x - 0.274)) * smoothstep(0.42, 0.60, n_fine);
    let jamb_r = smoothstep(0.004, 0.001, abs(uv.x - 0.670)) * smoothstep(0.42, 0.60, n_fine);
    let pillar_val = (l_pillar + r_pillar) * v_cuts * 0.68 + (seam_l + seam_r + jamb_l + jamb_r) * smoothstep(0.896, 0.910, uv.y) * 1.02;

    // Fine outer woven cross-hatch scrim fading smoothly to obsidian corners
    let outer_x = 1.0 - smoothstep(0.184, 0.208, uv.x) * smoothstep(0.778, 0.752, uv.x);
    let hatch_x = bm_aa_box_periodic(uv.x * 240.0, px * 240.0 * 1.05, 0.20);
    let hatch_y = bm_aa_box_periodic(uv.y * 220.0, px * 220.0 * 1.05, 0.20);
    let outer_fade = smoothstep(0.02, 0.18, uv.x) * smoothstep(0.98, 0.82, uv.x) * smoothstep(0.870, 0.914, uv.y);
    let outer_hatch = outer_x * outer_fade * max(hatch_x, hatch_y) * smoothstep(0.38, 0.72, n_coarse) * 0.24;

    // Crisp floating obsidian ink flecks across the glowing scarlet face
    let fleck_g = vec2<f32>(uv.x * 40.0, (uv.y - 0.90) * 44.0 + 0.06 * sin(loop_ang));
    let fleck_c = floor(fleck_g);
    let fleck_r = bm_hash22(fleck_c + vec2<f32>(7.3, 13.9));
    let fleck_on = step(0.80, bm_hash21(fleck_c + vec2<f32>(2.1, 5.7)));
    let fleck_d = length((fract(fleck_g) - (0.25 + 0.5 * fleck_r)) * vec2<f32>(0.85, 1.6));
    let fleck_cut = fleck_on * (1.0 - smoothstep(0.055, 0.115, fleck_d));

    let top_bar_cut = 1.0 - smoothstep(0.0010, 0.0024, abs(uv.y - 0.904)) * inner_x * 0.90;

    let altar_raw = (rect_mask * inner_glow * (1.0 - fleck_cut * 0.96) * top_bar_cut) + ledge_val + pillar_val + outer_hatch;
    let altar_lum = altar_raw * altar_mask_y;
    rgb = rgb * (1.0 - altar_mask_y * 0.86) + bm_crimson_agx(altar_lum * 1.38);
    bloom_m = max(bloom_m, clamp(altar_lum * 0.25, 0.0, 0.48));
  }

  // 7. Seated meditating monk — restrained crisp pinpoint silver-gray dot-matrix halftone (ZERO bloom!)
  if (monk_occ > 0.001) {
    let pitch = 0.00270;
    let cell_uv = fract(p / pitch) - vec2<f32>(0.5);
    let dist_dot = length(cell_uv);
    let aa_dot = max(px / pitch * 0.60, 0.04);
    let dot_r = sqrt(clamp(monk.tone, 0.0, 1.0)) * 0.34;
    let dot_mask = select(0.0, 1.0 - smoothstep(max(dot_r - aa_dot, 0.0), dot_r + aa_dot, dist_dot), monk.tone > 0.02);
    let silver = vec3<f32>(0.46, 0.47, 0.49) * (0.18 + 0.82 * monk.tone);
    let bounce_red = bm_crimson_agx(0.50 * monk.tone + 0.06);
    let dot_col = mix(silver, bounce_red, monk.crimson_bounce);
    var monk_col = dot_col * dot_mask;

    if (monk.forehead_dot > 0.001) {
      let bindi_pulse = 1.25 + 0.45 * breath;
      monk_col = mix(monk_col, bm_crimson_agx(bindi_pulse), monk.forehead_dot);
      bloom_m = max(bloom_m, monk.forehead_dot * 0.62);
    }
    rgb = mix(rgb, monk_col, monk_occ);
  }

  // 8. Needle-thin vertical arterial-crimson plumb threads
  var thread_acc = 0.0;
  let thread_xs = array<f32, 6>(0.324, 0.382, 0.444, 0.504, 0.547, 0.586);
  let thread_ws = array<f32, 6>(0.26,  0.38,  0.22,  0.34,  0.38,  0.24);
  let thread_as = array<f32, 6>(0.38,  0.86,  0.18,  0.74,  0.82,  0.22);
  let thread_end = array<f32, 6>(0.84, 0.89, 0.78, 0.88, 0.89, 0.84);
  for (var i = 0; i < 6; i = i + 1) {
    let tx = (thread_xs[i] - CX) * aspect;
    let d_t = abs(p.x - tx);
    let seg_fade = smoothstep(thread_end[i] + 0.03, thread_end[i] - 0.05, uv.y);
    let pulse_y = fract((t / 4.8) + f32(i) * 0.19);
    let pulse = 0.82 + 0.46 * exp(-pow((fract(uv.y - pulse_y + 0.5) - 0.5) * 9.0, 2.0));
    let w_px = thread_ws[i] * px;
    let dry_wear = 0.76 + 0.24 * bm_vnoise(vec2<f32>(f32(i) * 11.7, uv.y * 46.0));
    let line_v = (1.0 - smoothstep(w_px * 0.25, w_px + 0.55 * px, d_t)) * thread_as[i] * seg_fade * pulse * dry_wear;
    thread_acc = max(thread_acc, line_v);
  }
  let flank_l = (1.0 - smoothstep(0.18 * px, 0.68 * px, abs(p.x - (0.203 - CX) * aspect)))
    * smoothstep(0.575, 0.618, uv.y) * smoothstep(0.875, 0.835, uv.y) * 0.66;
  let flank_r = (1.0 - smoothstep(0.18 * px, 0.68 * px, abs(p.x - (0.753 - CX) * aspect)))
    * smoothstep(0.555, 0.605, uv.y) * smoothstep(0.875, 0.835, uv.y) * 0.56;
  thread_acc = max(thread_acc, max(flank_l, flank_r));
  let thread_mod = mix(1.0, 0.42, monk_occ * smoothstep(0.50, 0.55, uv.y) * smoothstep(0.82, 0.72, uv.y));
  let thread_out = thread_acc * thread_mod;
  rgb = rgb + bm_crimson_agx(thread_out * 0.88);
  bloom_m = max(bloom_m, thread_out * 0.22);

  // 9. Crisp etched vertical column of 5 abstract geometric sigils + 1 left floating seal
  let sigil_ys = array<f32, 5>(0.082, 0.175, 0.258, 0.342, 0.452);
  let sigil_cx = (0.474 - CX) * aspect;
  var sigil_acc = 0.0;
  for (var j = 0; j < 5; j = j + 1) {
    let sp = p - vec2<f32>(sigil_cx, sigil_ys[j]);
    if (abs(sp.x) < 0.014 && abs(sp.y) < 0.016) {
      let s_wave = 0.78 + 0.48 * pow(0.5 + 0.5 * sin(loop_ang - f32(j) * 0.85), 3.0);
      let s_val = eval_sigil(sp, j, 0.0084, px * 0.68) * s_wave;
      sigil_acc = max(sigil_acc, s_val);
    }
  }
  let seal_p = p - vec2<f32>((0.246 - CX) * aspect, 0.375);
  if (abs(seal_p.x) < 0.016 && abs(seal_p.y) < 0.018) {
    let seal_wave = 0.80 + 0.32 * breath;
    let seal_val = eval_sigil(seal_p, 5, 0.0096, px * 0.68) * seal_wave;
    sigil_acc = max(sigil_acc, seal_val * 0.85);
  }
  if (sigil_acc > 0.001) {
    let sig_erode = 0.62 + 0.38 * bm_vnoise(p * 220.0);
    let sig_lum = sigil_acc * sig_erode * 0.86;
    rgb = rgb + bm_crimson_agx(sig_lum);
    bloom_m = max(bloom_m, sig_lum * 0.22);
  }

  var out: FragOut;
  out.color = vec4<f32>(max(rgb, vec3<f32>(0.0)), 1.0);
  out.mask = vec4<f32>(clamp(bloom_m, 0.0, 1.0), 0.0, 0.0, 1.0);
  return out;
}
