// SPDX-License-Identifier: MIT
// Study 46 — Arcane Runic Hands (CD-46, study_id 45).
// Sculpted cel-shaded pale hand laced with four cylindrical antique gold rings, billowing wild
// obsidian hair wisps, nine razor-thin esoteric amethyst rune ribbons, sheer silk veils, and MRT bloom.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (intensity), p2 (detail), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FsOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
};

const REF_ASP: f32 = 1.4891304;
const LOOP_S: f32 = 4.80;

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn rp(ux: f32, uy: f32) -> vec2<f32> {
  return vec2<f32>(ux - 0.5, (uy - 0.5) * REF_ASP);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn seg_dist(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h);
}

fn stroke_aa(d: f32, w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(w - aa, w + aa, d);
}

fn arc_dist(p: vec2<f32>, r: f32, a_center: f32, half_span: f32) -> f32 {
  let ang = atan2(p.y, p.x);
  var da = ang - a_center;
  da = da - BM_TAU * floor((da + BM_PI) / BM_TAU);
  if (abs(da) <= half_span) {
    return abs(length(p) - r);
  }
  let e0 = vec2<f32>(cos(a_center - half_span), sin(a_center - half_span)) * r;
  let e1 = vec2<f32>(cos(a_center + half_span), sin(a_center + half_span)) * r;
  return min(length(p - e0), length(p - e1));
}

fn silk_ridge2(p: vec3<f32>) -> f32 {
  let r0 = 1.0 - abs(bm_vnoise3(p) * 2.0 - 1.0);
  let q = vec3<f32>(p.x * 1.92 + 3.7, p.y * 2.15 + 9.1, p.z * 1.48 + 2.3);
  let r1 = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
  return r0 * r0 * 0.65 + r1 * r1 * 0.35;
}

// Delicate razor-thin esoteric glyph SDF in cell coords [-0.5, 0.5]^2.
fn eval_rune_glyph(cell_uv: vec2<f32>, seed: f32, aa_cell: f32) -> vec2<f32> {
  let h0 = bm_hash21(vec2<f32>(seed, 1.37));
  let h1 = bm_hash21(vec2<f32>(seed, 4.91));
  let h2 = bm_hash21(vec2<f32>(seed, 9.13));
  let h3 = bm_hash21(vec2<f32>(seed, 14.7));
  let h4 = bm_hash21(vec2<f32>(seed, 21.4));
  let h5 = bm_hash21(vec2<f32>(seed, 27.9));

  var d = 1e4;
  let p = cell_uv;
  let r_main = mix(0.18, 0.33, h0);

  if (h1 < 0.30) {
    let shift = (h5 - 0.5) * 0.14;
    d = min(d, abs(length(p - vec2<f32>(shift, 0.0)) - r_main));
    if (h4 > 0.62) {
      d = min(d, length(p - vec2<f32>(shift, 0.0)) - 0.025);
    }
  } else if (h1 < 0.58) {
    let ang_c = floor(h4 * 4.0) * (BM_PI * 0.5) + (h5 - 0.5) * 0.5;
    d = min(d, arc_dist(p, r_main, ang_c, mix(0.95, 2.05, h2)));
  } else if (h1 < 0.76) {
    let q = rot2(p, select(0.0, 0.7854, h4 > 0.45));
    let dm = abs(q.x) + abs(q.y);
    d = min(d, abs(dm - r_main * 1.15) * 0.7071);
  } else if (h1 < 0.90) {
    let s = select(-1.0, 1.0, h4 > 0.5);
    d = min(d, seg_dist(p, vec2<f32>(-0.30, s * 0.27), vec2<f32>(0.32, 0.0)));
    d = min(d, seg_dist(p, vec2<f32>(-0.30, -s * 0.27), vec2<f32>(0.32, 0.0)));
    d = min(d, seg_dist(p, vec2<f32>(-0.20, -0.32), vec2<f32>(-0.20, 0.32)));
  } else {
    d = min(d, seg_dist(p, vec2<f32>(-0.34, -0.25), vec2<f32>(0.18, 0.28)));
    d = min(d, seg_dist(p, vec2<f32>(0.22, -0.30), vec2<f32>(-0.14, 0.30)));
  }

  if (h2 < 0.72) {
    let slant = (h3 - 0.5) * 0.14;
    d = min(d, seg_dist(p, vec2<f32>(-0.48, -slant), vec2<f32>(0.48, slant)));
  }
  if (h2 > 0.32 && h5 > 0.26) {
    let bx = (h0 - 0.5) * 0.36;
    let bh = mix(0.20, 0.40, h3);
    d = min(d, seg_dist(p, vec2<f32>(bx, -bh), vec2<f32>(bx, bh)));
  }
  if (h3 > 0.50) {
    let sx = (h4 - 0.5) * 0.42;
    let sy = select(-1.0, 1.0, h2 > 0.5);
    d = min(d, seg_dist(p, vec2<f32>(sx - 0.14, sy * 0.08), vec2<f32>(sx + 0.12, sy * 0.36)));
  }
  if (h5 > 0.55) {
    let dx = (h3 - 0.5) * 0.66;
    let dy = select(-0.27, 0.27, h4 > 0.5);
    d = min(d, abs(length(p - vec2<f32>(dx, dy)) - 0.058));
  } else {
    let dx = (h2 - 0.5) * 0.64;
    let dy = (h4 - 0.5) * 0.60;
    d = min(d, length(p - vec2<f32>(dx, dy)) - 0.028);
  }

  let lw = 0.0185;
  let aa = clamp(aa_cell * 1.15, 0.011, 0.036);
  let crisp = stroke_aa(d, lw, aa);
  let halo = exp(-max(d - lw * 0.25, 0.0) * 19.5);
  return vec2<f32>(crisp, halo);
}

// Evaluates one taut radiating esoteric rune filament + gossamer organza veil.
fn eval_rune_ray(
  q: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  half_w: f32,
  seed: f32,
  bow_amp: f32,
  phase: f32,
  px: f32,
  detail: f32,
  t_flow: f32,
) -> vec3<f32> {
  let ba = b - a;
  let seg_len = max(length(ba), 1e-5);
  let dir = ba / seg_len;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let pa = q - a;
  let s_lin = dot(pa, dir);
  if (s_lin < -0.04 || s_lin > seg_len + 0.05) {
    return vec3<f32>(0.0);
  }
  let sn = clamp(s_lin / seg_len, 0.0, 1.0);
  let bow = sin(sn * BM_PI) * bow_amp + sin(sn * BM_TAU + phase) * 0.0018;
  let d = dot(pa, nrm) - bow;
  let ad = abs(d);
  if (ad > half_w * 3.6) {
    return vec3<f32>(0.0);
  }

  let end_fade = smoothstep(-0.03, 0.035, s_lin) * (1.0 - smoothstep(seg_len - 0.02, seg_len + 0.04, s_lin));

  let vw = half_w * (2.4 + 0.9 * sin(sn * 5.2 + seed * 2.7 + phase * 0.5));
  let ridge = silk_ridge2(vec3<f32>(s_lin * (5.6 * detail) - t_flow * 0.30, d * (32.0 * detail) + seed * 7.3, phase * 0.16));
  let veil_env = exp(-bm_sq(d / max(vw, 1e-4))) * end_fade;
  let veil_fold = exp(-bm_sq((ad - half_w * (1.1 + 1.05 * ridge)) / max(half_w * 0.22, 1e-4))) * end_fade;
  let veil = veil_env * (0.07 + 0.34 * bm_pow_safe(ridge, 2.1)) + veil_fold * 0.44 * ridge;

  if (ad > half_w * 1.40) {
    return vec3<f32>(0.0, 0.0, veil);
  }

  let spine = exp(-ad / max(half_w * 0.08, 1e-4)) * 0.13 * end_fade;
  let cell_sz = half_w * 2.38;
  let sc = s_lin / cell_sz;
  let cid = floor(sc);
  let local = vec2<f32>(fract(sc) - 0.5, d / max(half_w * 2.0, 1e-4));
  let g = eval_rune_glyph(local, cid + seed * 31.7, px / max(half_w * 2.0, 1e-4));

  let pulse = 0.72 + 0.28 * sin(s_lin * 10.0 - phase * 2.0 + seed * 4.3);
  let travel = bm_pow_safe(0.5 + 0.5 * sin(s_lin * 4.8 - phase * 2.0 + seed * 1.9), 4.8);
  let gain = (pulse + travel * 0.75) * end_fade;
  return vec3<f32>(g.x * gain, (g.y * 0.46 + spine) * gain, veil);
}

// Graceful slender curved finger with subtle joint swell & nail highlight.
fn eval_finger(
  q: vec2<f32>,
  p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>,
  p3: vec2<f32>, p4: vec2<f32>,
  r0: f32, r1: f32, r2: f32,
  nail_dir: vec2<f32>,
) -> vec4<f32> {
  let b0 = bm_sd_taper_qbez(q, p0, p1, p2, r0, r1);
  let b1 = bm_sd_taper_qbez(q, p2, p3, p4, r1, r2);
  let d_kn = length(q - p2) - (r1 * 1.03);
  let d = bm_smin_poly(bm_smin_poly(b0.x, b1.x, 0.009), d_kn, 0.011);
  let use_d = select(0.0, 1.0, b1.x < b0.x);
  let t_al = mix(b0.y * 0.5, 0.5 + b1.y * 0.5, use_d);
  let across = mix(b0.z, b1.z, use_d);
  let np = q - (p4 - nail_dir * (r2 * 0.36));
  let na = dot(np, nail_dir);
  let nb = dot(np, vec2<f32>(-nail_dir.y, nail_dir.x));
  let d_nail = length(vec2<f32>(na / max(r2 * 0.85, 1e-4), (nb - r2 * 0.25) / max(r2 * 0.58, 1e-4))) - 1.0;
  let nail = 1.0 - smoothstep(-0.18, 0.14, d_nail);
  return vec4<f32>(d, t_al, across, nail * smoothstep(0.80, 0.92, t_al));
}

// Evaluate point & normalized tangent on a quadratic Bezier at parameter s.
fn qbez_pt(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, s: f32) -> vec2<f32> {
  let inv = 1.0 - s;
  return inv * inv * p0 + 2.0 * inv * s * p1 + s * s * p2;
}

fn qbez_tang(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, s: f32) -> vec2<f32> {
  return normalize(2.0 * (1.0 - s) * (p1 - p0) + 2.0 * s * (p2 - p1));
}

// Cylindrical 3D antique brushed-gold band wrapped perpendicular to a proximal finger shaft.
// Clips snugly to finger SDF `d_finger`, adds recessed flank occlusion + contact shadow + rune bounce.
fn eval_gold_ring(
  q: vec2<f32>,
  center: vec2<f32>,
  shaft_dir: vec2<f32>,
  half_len: f32,
  thickness: f32,
  bow_h: f32,
  d_finger: f32,
  phase: f32,
  px: f32,
) -> vec4<f32> {
  // Perpendicular axis wraps around shaft; negative shaft_dir points back toward wrist so arch bows naturally downward.
  let axis_dir = vec2<f32>(-shaft_dir.y, shaft_dir.x);
  let bow_dir = -shaft_dir;
  let rel = q - center;
  let u_ax = dot(rel, axis_dir);
  let v_n = dot(rel, bow_dir);
  if (abs(u_ax) > half_len * 1.4 || abs(v_n) > half_len * 1.2) {
    return vec4<f32>(0.0);
  }
  let un = clamp(u_ax / max(half_len, 1e-4), -1.0, 1.0);
  // Elliptical foreshortened wrap curving around the cylindrical phalanx.
  let cyl_z = sqrt(max(1.0 - un * un * 0.94, 0.02));
  let arch = (cyl_z - 0.52) * bow_h;
  let band_w = thickness * (0.76 + 0.34 * cyl_z);
  let d_band = abs(v_n - arch) - band_w;
  // Slightly proud of the skin cylinder edge so ring genuinely encircles the finger.
  let d_clip = max(abs(u_ax) - half_len * 1.03, d_finger - 0.0022);
  let d = max(d_band, d_clip);
  let aa = max(px * 0.95, 0.00085);
  let alpha = 1.0 - smoothstep(-aa, aa, d);

  // Crisp narrow contact shadow pressed into pale skin along both wrist-side and far edge.
  let sh_d = max(abs(v_n - (arch + thickness * 0.95)) - thickness * 1.25, d_clip - 0.001);
  let sh_edge = max(abs(v_n - (arch - thickness * 0.90)) - thickness * 0.70, d_clip);
  let shadow = max(
    (1.0 - smoothstep(0.0, thickness * 1.65, sh_d)) * 0.74,
    (1.0 - smoothstep(0.0, thickness * 1.15, sh_edge)) * 0.42,
  );
  if (alpha <= 0.001) {
    return vec4<f32>(0.0, 0.0, 0.0, -shadow);
  }
  let bn = clamp((v_n - arch) / max(band_w, 1e-4), -1.0, 1.0);
  let occ = smoothstep(0.05, 0.62, cyl_z);
  // Dual metallic specular glints: warm key amber highlight on upper-right curve + cool violet rune glint left.
  let spec_warm = exp(-bm_sq((un - 0.16) * 4.2)) * exp(-bm_sq((bn + 0.18) * 2.1));
  let spec_pin = exp(-bm_sq((un - 0.32) * 9.0)) * exp(-bm_sq((bn + 0.28) * 3.0));
  let spec_rune = exp(-bm_sq((un + 0.44) * 4.4)) * exp(-bm_sq((bn - 0.08) * 2.2)) * (0.76 + 0.24 * sin(phase));
  let base_gold = mix(vec3<f32>(0.020, 0.011, 0.004), vec3<f32>(0.46, 0.29, 0.095), occ);
  let rim_hi = exp(-bm_sq((bn + 0.38) * 3.2)) * cyl_z * 0.45;
  var col = base_gold * (0.55 + 0.55 * cyl_z)
    + vec3<f32>(1.55, 1.08, 0.46) * (spec_warm * 1.15 + rim_hi)
    + vec3<f32>(2.35, 1.95, 1.25) * spec_pin * 0.95
    + vec3<f32>(0.85, 0.48, 1.55) * spec_rune * 0.58;
  // Darkened occluded back-edge bevels hugging finger sides & ring borders.
  let flank_dark = 1.0 - smoothstep(0.55, 0.98, abs(un));
  col = mix(col * 0.24, col, 0.18 + 0.82 * flank_dark);
  col = mix(col, col * 0.18, smoothstep(0.60, 0.96, abs(bn)) * 0.78);
  return vec4<f32>(col, alpha);
}

// Gossamer sheer lilac-amethyst organza silk curtains sweeping across wrist, palm, and void.
fn eval_draping_veil(q: vec2<f32>, t_flow: f32, phase: f32, detail: f32) -> f32 {
  var acc = 0.0;
  let sA = bm_sd_taper_qbez(q, rp(0.45, 0.50), rp(0.59, 0.67), rp(0.75, 0.98), 0.056, 0.150);
  if (sA.x < 0.08) {
    let u_s = sA.z;
    let r = silk_ridge2(vec3<f32>(sA.y * (4.4 * detail) - t_flow * 0.20, u_s * (4.8 * detail) + 1.3, phase * 0.16));
    let env = (1.0 - smoothstep(0.16, 1.08, abs(u_s))) * smoothstep(0.0, 0.14, sA.y);
    let fold = bm_pow_safe(0.5 + 0.5 * sin(u_s * 14.0 + r * 5.6 - phase * 0.5), 3.4);
    let rim = exp(-bm_sq((abs(u_s) - 0.70 + 0.18 * r) * 6.0));
    acc = acc + env * (0.14 * r + 0.34 * fold + 0.52 * rim * r);
  }
  let sB = bm_sd_taper_qbez(q, rp(0.68, 0.54), rp(0.44, 0.75), rp(0.16, 1.02), 0.044, 0.125);
  if (sB.x < 0.06) {
    let u_s = sB.z;
    let r = silk_ridge2(vec3<f32>(sB.y * (4.0 * detail) - t_flow * 0.16, u_s * (4.0 * detail) + 5.7, phase * 0.16 + 2.1));
    let env = (1.0 - smoothstep(0.16, 1.05, abs(u_s))) * smoothstep(0.0, 0.14, sB.y);
    let fold = bm_pow_safe(0.5 + 0.5 * sin(u_s * 11.0 + r * 4.8 + phase * 0.5), 3.6);
    let rim = exp(-bm_sq((abs(u_s) - 0.68 + 0.15 * r) * 6.5));
    acc = acc + env * (0.12 * r + 0.32 * fold + 0.34 * rim * r);
  }
  let sC = bm_sd_taper_qbez(q, rp(0.58, 0.45), rp(0.79, 0.56), rp(1.01, 0.72), 0.036, 0.095);
  if (sC.x < 0.06) {
    let u_s = sC.z;
    let r = silk_ridge2(vec3<f32>(sC.y * (4.2 * detail) - t_flow * 0.22, u_s * (3.8 * detail) + 9.2, phase * 0.16 + 4.3));
    let env = (1.0 - smoothstep(0.16, 1.05, abs(u_s))) * smoothstep(0.0, 0.14, sC.y);
    let rim = exp(-bm_sq((abs(u_s) - 0.65 + 0.16 * r) * 6.0));
    acc = acc + env * (0.16 * bm_pow_safe(r, 2.0) + 0.30 * rim * r);
  }
  let sD = bm_sd_taper_qbez(q, rp(0.46, 0.44), rp(0.40, 0.26), rp(0.24, 0.04), 0.028, 0.072);
  if (sD.x < 0.05) {
    let u_s = sD.z;
    let r = silk_ridge2(vec3<f32>(sD.y * (4.4 * detail) - t_flow * 0.18, u_s * (4.0 * detail) + 3.1, phase * 0.16 + 1.1));
    let env = (1.0 - smoothstep(0.20, 1.02, abs(u_s))) * smoothstep(0.0, 0.14, sD.y);
    acc = acc + env * (0.16 * bm_pow_safe(r, 2.1));
  }
  let sE = bm_sd_taper_qbez(q, rp(0.52, 0.64), rp(0.40, 0.80), rp(0.30, 1.02), 0.032, 0.078);
  if (sE.x < 0.05) {
    let u_s = sE.z;
    let r = silk_ridge2(vec3<f32>(sE.y * (4.5 * detail) - t_flow * 0.19, u_s * (4.2 * detail) + 7.4, phase * 0.16 + 3.0));
    let env = (1.0 - smoothstep(0.18, 1.04, abs(u_s))) * smoothstep(0.0, 0.12, sE.y);
    acc = acc + env * (0.14 * bm_pow_safe(r, 1.9));
  }
  return clamp(acc, 0.0, 1.35);
}

// Wild swept obsidian raven hair mass with delicate translucent slate-violet wisps breaking up the void.
fn eval_hair(q: vec2<f32>, phase: f32, detail: f32) -> vec2<f32> {
  let h_c = q - rp(0.49, 0.36);
  let ang = atan2(h_c.y, h_c.x);
  let lobe = 0.055 * sin(ang * 2.0 + 0.6) + 0.030 * cos(ang * 5.0 - 0.9);
  let crown_e = length(vec2<f32>(h_c.x / (0.44 + lobe), h_c.y / (0.47 + lobe * 0.6))) - 1.0;
  let drape_l = bm_sd_taper_qbez(q, rp(0.24, 0.24), rp(0.10, 0.62), rp(0.14, 1.06), 0.25, 0.34).x;
  let drape_r = bm_sd_taper_qbez(q, rp(0.72, 0.22), rp(0.89, 0.58), rp(0.96, 1.06), 0.25, 0.36).x;
  let mass_raw = bm_smin_poly(crown_e * 0.40, bm_smin_poly(drape_l, drape_r, 0.14), 0.14);

  let n_lock = silk_ridge2(vec3<f32>(cos(ang) * 3.4, sin(ang) * 3.4 + length(h_c) * 2.1, phase * 0.04));
  let warp_x = q.x + sin(q.y * 5.2 + phase * 0.16) * 0.065 + cos(q.y * 2.7 - 0.5) * 0.035;
  let n_fine = silk_ridge2(vec3<f32>(warp_x * (22.0 * detail), q.y * (3.9 * detail), 1.7));
  let mass = mass_raw - (n_lock - 0.45) * 0.11 - (n_fine - 0.45) * 0.024;
  let cover = 1.0 - smoothstep(-0.020, 0.022, mass);

  // Delicate translucent hair locks curling outward around the upper edges & frame sides.
  var stray = 0.0;
  if (q.y < -0.18 && abs(q.x) > 0.14) {
    stray = max(stray, bm_ink_qstroke(q, rp(0.28, 0.14), rp(0.11, 0.08), rp(-0.01, 0.22), 0.014, 0.002, n_fine * 0.4));
    stray = max(stray, bm_ink_qstroke(q, rp(0.70, 0.14), rp(0.88, 0.09), rp(1.01, 0.22), 0.014, 0.002, n_fine * 0.4));
  }
  // Fine shimmering loose ink-strand rims behind the hand (breaks up flat obsidian void).
  var rim_wisp = bm_pow_safe(n_fine, 3.1) * smoothstep(0.08, -0.05, mass) * (0.28 + 0.72 * smoothstep(-0.66, 0.10, q.y));
  if (abs(q.x) > 0.02 || q.y < 0.06) {
    let w1 = bm_ink_qstroke(q, rp(0.32, 0.08), rp(0.14, 0.22), rp(0.05, 0.56), 0.0038, 0.0010, n_fine * 0.2);
    let w2 = bm_ink_qstroke(q, rp(0.41, 0.06), rp(0.22, 0.30), rp(0.18, 0.70), 0.0032, 0.0009, n_fine * 0.2);
    let w3 = bm_ink_qstroke(q, rp(0.62, 0.07), rp(0.80, 0.24), rp(0.92, 0.58), 0.0038, 0.0010, n_fine * 0.2);
    let w4 = bm_ink_qstroke(q, rp(0.68, 0.15), rp(0.86, 0.38), rp(0.96, 0.78), 0.0030, 0.0008, n_fine * 0.2);
    let w5 = bm_ink_qstroke(q, rp(0.24, 0.34), rp(0.16, 0.62), rp(0.08, 0.94), 0.0035, 0.0009, n_fine * 0.2);
    rim_wisp = max(rim_wisp, (w1 + w2 + w3 + w4 + w5) * 0.55);
  }
  return vec2<f32>(clamp(max(cover, stray), 0.0, 1.0), clamp(rim_wisp, 0.0, 1.2));
}

// Smooth analytic diagonal hair-shadow sweep tucking lower-right wrist seamlessly into dark void.
fn eval_fg_hair_curtain(q: vec2<f32>, phase: f32, detail: f32) -> f32 {
  if (q.y < 0.26 || q.x < 0.14) {
    return 0.0;
  }
  let edge_x = 0.73 + (q.y - 0.28) * 0.22 + sin(q.y * 10.0 + phase * 0.15) * 0.014 * clamp(detail, 0.5, 1.5);
  let sweep_r = smoothstep(edge_x - 0.055, edge_x + 0.032, q.x + 0.5);
  let fade_bot = smoothstep(0.40, 0.72, q.y) * smoothstep(0.14, 0.34, q.x);
  return clamp(max(sweep_r * smoothstep(0.30, 0.58, q.y), fade_bot * 0.94), 0.0, 1.0);
}

// Sculpted chiaroscuro cel-shaded skin with tendon relief, knuckle domes, & violet subsurface bounce.
fn shade_skin(
  q: vec2<f32>,
  d: f32,
  across: f32,
  t_along: f32,
  nail_m: f32,
  nexus_pt: vec2<f32>,
  ray_bounce: f32,
  ink_ao: f32,
  px: f32,
  plane_bias: f32,
  tendon_slope: f32,
  knuckle_hi: f32,
  pad_sss: f32,
  exterior_ink: f32,
) -> vec3<f32> {
  let ac = clamp(across, -0.99, 0.99);
  let nz = sqrt(max(1.0 - ac * ac, 0.05));
  let to_nex = nexus_pt - q;
  let dist_nex = max(length(to_nex), 1e-4);

  // Tendon ridges perturb the surface normal for crisp 3D sculptural shading across the back of hand.
  let n_approx = bm_safe_norm(vec3<f32>(ac * 0.74 + tendon_slope * 0.65, -0.20 + (t_along - 0.45) * 0.14, nz));
  let l_key = bm_safe_norm(vec3<f32>(0.48, -0.52, 0.70));
  let ndl = dot(n_approx, l_key) + plane_bias + knuckle_hi * 0.24 - ink_ao * 0.52;

  let s1 = smoothstep(0.06, 0.26, ndl);
  let s2 = smoothstep(0.38, 0.62, ndl);
  let s3 = smoothstep(0.68, 0.90, ndl);

  let c_shd = vec3<f32>(0.011, 0.0085, 0.019);
  let c_mid = vec3<f32>(0.048, 0.042, 0.066);
  let c_lit = vec3<f32>(0.122, 0.112, 0.150);
  let c_hi  = vec3<f32>(0.202, 0.188, 0.238);

  var col = mix(c_shd, c_mid, s1);
  col = mix(col, c_lit, s2);
  col = mix(col, c_hi, s3 * 0.62);

  // Soft anatomical shadow band at terminator + diagonal falloff into deep plum lower wrist.
  let term_wrap = exp(-bm_sq((ndl - 0.22) * 5.0));
  col = col + vec3<f32>(0.032, 0.012, 0.055) * term_wrap;
  let diag_sh = smoothstep(0.04, 0.68, q.y - q.x * 0.52);
  col = col * (1.0 - 0.72 * diag_sh);

  // Knuckle crest highlight & delicate fingernail sheen.
  col = col + vec3<f32>(0.060, 0.052, 0.082) * (knuckle_hi * 0.42 + nail_m);

  // Soft violet subsurface/rim scatter radiating from palm core across inner pads & curled fingertips.
  let prox_nex = exp(-dist_nex * 5.6);
  let rim = smoothstep(0.48, 0.98, abs(ac)) * exp(-abs(d) * 95.0);
  let sss = (prox_nex * 0.48 + pad_sss * 0.42 + ray_bounce * 0.22) * (0.28 + 0.72 * rim + 0.28 * term_wrap);
  col = col + vec3<f32>(0.42, 0.16, 1.04) * sss;
  col = col + vec3<f32>(0.82, 0.46, 1.52) * rim * (prox_nex * 0.52 + pad_sss * 0.35);

  let edge_band = (1.0 - smoothstep(0.0, max(px * 1.15, 0.0010), abs(d))) * exterior_ink;
  col = mix(col, vec3<f32>(0.004, 0.003, 0.008), edge_band * 0.72);
  return col;
}

@fragment
fn fs_main(in: VsOut) -> FsOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.y / res.x;
  let px = 1.0 / res.x;
  let q = vec2<f32>(in.uv.x - 0.5, (in.uv.y - 0.5) * asp);

  let speed = max(u.u1.x, 0.0);
  let t = u.u0.x * speed;
  let phase = BM_TAU * (t / LOOP_S);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  let breath = vec2<f32>(sin(phase) * 0.0020, cos(phase) * 0.0030);
  let qh = q - breath;

  let nexus = rp(0.490, 0.452) + vec2<f32>(sin(phase) * 0.0016, cos(phase) * 0.0016);
  let nexus_r = rp(0.588, 0.452) + breath * 0.4;

  // --- LAYER 0: Deep obsidian void + crisp cool charcoal-slate top corner haze ---
  let corner_top = smoothstep(0.26, -0.72, q.y) * (0.35 + 0.65 * smoothstep(0.04, 0.46, abs(q.x)));
  let bg_n = bm_vnoise3(vec3<f32>(q * 4.0, phase * 0.05));
  var col = vec3<f32>(0.00045, 0.00042, 0.00072)
    + vec3<f32>(0.044, 0.041, 0.049) * corner_top * (0.78 + 0.22 * bg_n);
  var bmask = 0.0;

  // --- LAYER 0.5: Wild obsidian hair mass + delicate translucent slate-violet wisps ---
  let hair = eval_hair(qh + vec2<f32>(sin(phase) * 0.0012, 0.0), phase, detail);
  let hair_lit = 0.38 + 0.85 * exp(-length(q - nexus) * 2.1);
  let hair_col = vec3<f32>(0.00024, 0.00022, 0.00040)
    + vec3<f32>(0.022, 0.017, 0.036) * hair.y * hair_lit;
  col = mix(col, hair_col, hair.x);

  // --- LAYER 1: Restrained amethyst nexus glint + 8 BACK radiating rune filaments ---
  let dn = length(q - nexus);
  let dnr = length(q - nexus_r);
  let nex_glow = exp(-dn * dn * 225.0) * (0.85 + 0.15 * sin(phase * 2.0))
               + exp(-dnr * dnr * 245.0) * 0.48;
  let soft_aura = exp(-dn * 8.2) * 0.052 + exp(-dnr * 10.0) * 0.032;
  col = col + (vec3<f32>(0.36, 0.11, 1.02) * soft_aura + vec3<f32>(1.15, 0.50, 2.40) * nex_glow) * intensity;
  bmask = max(bmask, clamp(nex_glow * 0.85, 0.0, 1.0));

  let r0 = eval_rune_ray(q, rp(0.455, 0.365), rp(0.042, -0.010), 0.0168, 1.1, 0.002, phase, px, detail, t);
  let r1 = eval_rune_ray(q, rp(0.435, 0.422), rp(-0.020, 0.195), 0.0168, 2.3, -0.002, phase + 0.9, px, detail, t);
  let r2 = eval_rune_ray(q, rp(0.410, 0.484), rp(-0.020, 0.496), 0.0164, 3.7, 0.002, phase + 1.8, px, detail, t);
  let r3 = eval_rune_ray(q, rp(0.430, 0.554), rp(-0.020, 0.782), 0.0168, 4.9, -0.002, phase + 2.7, px, detail, t);
  let r4 = eval_rune_ray(q, rp(0.455, 0.585), rp(0.165, 1.020), 0.0172, 6.2, 0.003, phase + 3.6, px, detail, t);
  let r6 = eval_rune_ray(q, rp(0.586, 0.404), rp(0.878, -0.010), 0.0172, 7.5, -0.003, phase + 4.4, px, detail, t);
  let r7 = eval_rune_ray(q, rp(0.635, 0.438), rp(1.020, 0.258), 0.0166, 8.9, 0.002, phase + 5.2, px, detail, t);
  let r8 = eval_rune_ray(q, rp(0.640, 0.468), rp(1.020, 0.578), 0.0168, 10.4, -0.002, phase + 0.5, px, detail, t);

  let b_sum = r0 + r1 + r2 + r3 + r4 + r6 + r7 + r8;
  let c_veil = vec3<f32>(0.21, 0.085, 0.52);
  let c_halo = vec3<f32>(0.50, 0.16, 1.44);
  let c_core = vec3<f32>(2.40, 1.50, 3.75);
  let back_em = c_veil * clamp(b_sum.z, 0.0, 1.25) * 0.75
              + c_halo * clamp(b_sum.y, 0.0, 1.15)
              + c_core * clamp(b_sum.x, 0.0, 1.15);
  col = col + back_em * intensity;
  bmask = max(bmask, clamp(b_sum.x * 0.94 + b_sum.y * 0.38 + b_sum.z * 0.10, 0.0, 1.0));

  let ray_bounce = clamp(b_sum.y * 0.50 + b_sum.x * 0.70 + nex_glow, 0.0, 1.2);

  // --- LAYER 2: Sculpted Cel-Shaded Pale Hand & Cylindrical Rings ---
  var hand_a = 0.0;
  var hand_col = vec3<f32>(0.0);
  var hand_bmask = 0.0;
  var f1_d = 1.0;
  var f2_d = 1.0;
  var f3_d = 1.0;
  var f4_d = 1.0;

  // Proximal Bezier control points shared between fingers & cylindrical rings for exact tangency.
  let f1_p0 = rp(0.674, 0.504); let f1_p1 = rp(0.654, 0.404); let f1_p2 = rp(0.584, 0.320);
  let f2_p0 = rp(0.598, 0.514); let f2_p1 = rp(0.538, 0.468); let f2_p2 = rp(0.468, 0.430);
  let f3_p0 = rp(0.552, 0.566); let f3_p1 = rp(0.494, 0.522); let f3_p2 = rp(0.436, 0.496);
  let f4_p0 = rp(0.514, 0.618); let f4_p1 = rp(0.464, 0.586); let f4_p2 = rp(0.415, 0.568);

  if (qh.x > -0.25 && qh.x < 0.42 && qh.y > -0.36 && qh.y < 0.78) {
    let aa_h = max(px * 1.0, 0.00095);

    let f4 = eval_finger(qh, f4_p0, f4_p1, f4_p2, rp(0.366, 0.576), rp(0.336, 0.612), 0.032, 0.026, 0.0175, normalize(vec2<f32>(-0.62, 0.78)));
    let f3 = eval_finger(qh, f3_p0, f3_p1, f3_p2, rp(0.368, 0.506), rp(0.312, 0.556), 0.037, 0.031, 0.0195, normalize(vec2<f32>(-0.74, 0.67)));
    let f2 = eval_finger(qh, f2_p0, f2_p1, f2_p2, rp(0.382, 0.416), rp(0.300, 0.448), 0.039, 0.033, 0.0205, normalize(vec2<f32>(-0.92, 0.39)));
    let f1 = eval_finger(qh, f1_p0, f1_p1, f1_p2, rp(0.528, 0.296), rp(0.476, 0.312), 0.039, 0.029, 0.0170, normalize(vec2<f32>(-0.96, 0.28)));
    f1_d = f1.x; f2_d = f2.x; f3_d = f3.x; f4_d = f4.x;

    // Flowing organic metacarpal palm & wrist S-curve (large smin radii remove straight wrist kink & thumb notch).
    let p_wrist = bm_sd_taper_qbez(qh, rp(0.805, 1.005), rp(0.740, 0.805), rp(0.668, 0.652), 0.064, 0.088);
    let p_core  = bm_sd_taper_qbez(qh, rp(0.642, 0.692), rp(0.598, 0.592), rp(0.580, 0.518), 0.098, 0.092);
    let p_ulnar = bm_sd_taper_qbez(qh, rp(0.665, 0.785), rp(0.545, 0.708), rp(0.472, 0.618), 0.068, 0.044);
    let p_rad   = bm_sd_taper_qbez(qh, rp(0.718, 0.745), rp(0.716, 0.598), rp(0.678, 0.492), 0.056, 0.041);
    let p_web   = bm_sd_taper_qbez(qh, rp(0.648, 0.514), rp(0.606, 0.468), rp(0.546, 0.452), 0.044, 0.032);
    let d_palm_base = bm_smin_poly(
      bm_smin_poly(p_wrist.x, p_core.x, 0.056),
      bm_smin_poly(bm_smin_poly(p_ulnar.x, p_rad.x, 0.052), p_web.x, 0.044),
      0.050,
    );
    let d_palm_f1 = bm_smin_poly(d_palm_base, f1.x, 0.034);

    // Sculpted extensor tendons & flanking cool grooves fanning from knuckles to wrist.
    let palm_ax = normalize(rp(0.560, 0.510) - rp(0.760, 0.920));
    let palm_nrm = vec2<f32>(-palm_ax.y, palm_ax.x);
    let palm_ac = clamp(dot(qh - rp(0.648, 0.660), palm_nrm) / 0.140, -0.98, 0.98);
    let t1_res = bm_sd_taper_qbez(qh, f1_p0, rp(0.692, 0.630), rp(0.730, 0.820), 0.008, 0.005);
    let t2_res = bm_sd_taper_qbez(qh, f2_p0, rp(0.632, 0.658), rp(0.695, 0.835), 0.008, 0.005);
    let t3_res = bm_sd_taper_qbez(qh, f3_p0, rp(0.588, 0.690), rp(0.662, 0.848), 0.007, 0.004);
    let tend_env = smoothstep(0.45, 0.55, in.uv.y) * smoothstep(0.89, 0.66, in.uv.y);
    let ridge1 = exp(-bm_sq(t1_res.x / 0.022));
    let ridge2 = exp(-bm_sq(t2_res.x / 0.022));
    let ridge3 = exp(-bm_sq(t3_res.x / 0.020));
    let grove1 = exp(-bm_sq((t1_res.x - 0.018) / 0.018)) * sign(t1_res.z);
    let grove2 = exp(-bm_sq((t2_res.x - 0.018) / 0.018)) * sign(t2_res.z);
    let tend_sh = (ridge1 * 0.28 + ridge2 * 0.30 + ridge3 * 0.20 - 0.20) * tend_env;
    let tend_slp = (grove1 * 0.24 + grove2 * 0.26 + ridge1 * 0.14 * clamp(t1_res.z, -1.0, 1.0) + ridge2 * 0.16 * clamp(t2_res.z, -1.0, 1.0)) * tend_env;

    // Knuckle domes & soft violet subsurface bounce radiating toward inner pads & fingertips.
    let kn1 = exp(-bm_sq(length(qh - f1_p2) / 0.036));
    let kn2 = exp(-bm_sq(length(qh - f2_p2) / 0.036));
    let kn3 = exp(-bm_sq(length(qh - f3_p2) / 0.034));
    let kn4 = exp(-bm_sq(length(qh - f4_p2) / 0.030));
    let sss_f4 = exp(-bm_sq(length(qh - rp(0.365, 0.590)) / 0.075)) * 0.65;
    let sss_f3 = exp(-bm_sq(length(qh - rp(0.365, 0.520)) / 0.080)) * 0.72;
    let sss_f2 = exp(-bm_sq(length(qh - rp(0.380, 0.435)) / 0.085)) * 0.80;
    let sss_f1 = exp(-bm_sq(length(qh - rp(0.515, 0.320)) / 0.075)) * 0.70;

    if (f4.x < 0.018) {
      let a = 1.0 - smoothstep(-aa_h, aa_h, f4.x);
      let ao = smoothstep(0.024, -0.002, -f3.x);
      let c = shade_skin(qh, f4.x, f4.z, f4.y, f4.w, nexus, ray_bounce, ao * 0.88, px, -0.08, 0.0, kn4, sss_f4, 1.0);
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    if (f3.x < 0.018) {
      let a = 1.0 - smoothstep(-aa_h, aa_h, f3.x);
      let ao = smoothstep(0.022, -0.002, -f2.x);
      let sh_c = (1.0 - smoothstep(-0.001, 0.009, f3.x)) * 0.56;
      hand_col = hand_col * (1.0 - sh_c * hand_a);
      let c = shade_skin(qh, f3.x, f3.z, f3.y, f3.w, nexus, ray_bounce, ao * 0.78, px, -0.02, 0.0, kn3, sss_f3, 1.0);
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    if (f2.x < 0.018) {
      let a = 1.0 - smoothstep(-aa_h, aa_h, f2.x);
      let sh_c = (1.0 - smoothstep(-0.001, 0.009, f2.x)) * 0.50;
      hand_col = hand_col * (1.0 - sh_c * hand_a);
      let c = shade_skin(qh, f2.x, f2.z, f2.y, f2.w, nexus, ray_bounce, 0.0, px, 0.12, 0.0, kn2, sss_f2, 1.0);
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    if (d_palm_f1 < 0.018) {
      let a = 1.0 - smoothstep(-aa_h, aa_h, d_palm_f1);
      let f1_w = smoothstep(0.036, -0.036, f1.x - d_palm_base);
      let ac_u = mix(palm_ac, f1.z, f1_w);
      let t_u = mix(p_core.y, f1.y, f1_w);
      let pb_u = mix(tend_sh, 0.14, f1_w);
      let slp_u = mix(tend_slp, 0.0, f1_w);
      let kh_u = mix(kn2 * 0.5 + kn3 * 0.4, kn1, f1_w);
      let sss_u = mix(exp(-bm_sq(length(qh - rp(0.495, 0.475)) / 0.11)) * 0.42, sss_f1, f1_w);
      let c = shade_skin(qh, d_palm_f1, ac_u, t_u, f1.w * f1_w, nexus, ray_bounce * 0.70, 0.0, px, pb_u, slp_u, kh_u, sss_u, 1.0);
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }

    // Glowing violet arcane rune tattoos wrapping across Fingers 2 & 3 knuckles.
    let tat_env = smoothstep(0.088, 0.014, length(qh - rp(0.474, 0.514))) * hand_a;
    if (tat_env > 0.01) {
      let tg1 = eval_rune_glyph(rot2((qh - rp(0.480, 0.482)) / 0.072, -0.58), 44.1, px / 0.072);
      let tg2 = eval_rune_glyph(rot2((qh - rp(0.470, 0.542)) / 0.070, -0.78), 51.9, px / 0.070);
      let t_pulse = 0.78 + 0.22 * sin(phase * 2.0 + 0.8);
      let t_core = (tg1.x + tg2.x) * tat_env * t_pulse;
      let t_halo = (tg1.y + tg2.y) * tat_env * t_pulse * 0.45;
      hand_col = hand_col + (c_halo * t_halo + c_core * t_core * 0.85) * intensity;
      hand_bmask = max(hand_bmask, clamp(t_core * 0.90 + t_halo * 0.28, 0.0, 1.0));
    }
  }

  if (hand_a > 0.001) {
    col = mix(col, hand_col, hand_a);
    bmask = mix(bmask, hand_bmask, hand_a);
  }

  let fg_h = eval_fg_hair_curtain(q, phase, detail);
  if (fg_h > 0.001) {
    col = mix(col, vec3<f32>(0.00028, 0.00025, 0.00048), fg_h);
    bmask = bmask * (1.0 - fg_h);
  }

  // --- LAYER 2.5: Four cylindrical antique gold bands perpendicular to actual proximal finger shafts ---
  let rg1 = eval_gold_ring(qh, qbez_pt(f1_p0, f1_p1, f1_p2, 0.28), qbez_tang(f1_p0, f1_p1, f1_p2, 0.28), 0.037, 0.0034, 0.0115, f1_d, phase, px);
  let rg2 = eval_gold_ring(qh, qbez_pt(f2_p0, f2_p1, f2_p2, 0.48), qbez_tang(f2_p0, f2_p1, f2_p2, 0.48), 0.037, 0.0033, 0.0108, f2_d, phase + 1.0, px);
  let rg3 = eval_gold_ring(qh, qbez_pt(f3_p0, f3_p1, f3_p2, 0.48), qbez_tang(f3_p0, f3_p1, f3_p2, 0.48), 0.035, 0.0032, 0.0100, f3_d, phase + 2.0, px);
  let rg4 = eval_gold_ring(qh, qbez_pt(f4_p0, f4_p1, f4_p2, 0.46), qbez_tang(f4_p0, f4_p1, f4_p2, 0.46), 0.030, 0.0030, 0.0088, f4_d, phase + 3.0, px);
  for (var ri = 0; ri < 4; ri = ri + 1) {
    var rg = rg1;
    if (ri == 1) { rg = rg2; }
    else if (ri == 2) { rg = rg3; }
    else if (ri == 3) { rg = rg4; }
    if (rg.w < 0.0) {
      col = col * (1.0 + rg.w * hand_a);
    } else if (rg.w > 0.001) {
      col = mix(col, rg.rgb, clamp(rg.w, 0.0, 1.0));
      bmask = max(bmask, clamp((rg.r + rg.g) * 0.34 - 0.34, 0.0, 0.55) * rg.w);
    }
  }

  // --- LAYER 3: Signature FRONT vertical rune ribbon passing across knuckles beside Ring 4 ---
  let r5 = eval_rune_ray(q, rp(0.476, 0.448), rp(0.422, 1.020), 0.0168, 12.7, 0.003, phase + 2.2, px, detail, t);
  let kn_soft = mix(1.0, 0.80, hand_a * smoothstep(0.08, 0.0, abs(q.y - 0.14)));
  let front_em = c_veil * clamp(r5.z, 0.0, 1.15) * 0.72
               + c_halo * clamp(r5.y, 0.0, 1.15) * kn_soft
               + c_core * clamp(r5.x, 0.0, 1.15) * kn_soft;
  col = col + front_em * intensity;
  bmask = max(bmask, clamp(r5.x * 0.94 + r5.y * 0.38 + r5.z * 0.10, 0.0, 1.0));

  let drape = eval_draping_veil(q, t, phase, detail);
  col = col + vec3<f32>(0.24, 0.11, 0.56) * drape * 0.48 * intensity;
  bmask = max(bmask, clamp(drape * 0.10, 0.0, 0.25));

  // --- LAYER 4: Subtle drifting pinpoint arcane embers (masked off flat palm center) ---
  var sparks = 0.0;
  for (var i = 0; i < 12; i = i + 1) {
    let fi = f32(i);
    let ang = bm_hash21(vec2<f32>(fi, 3.1)) * BM_TAU;
    let drift = fract(bm_hash21(vec2<f32>(fi, 7.7)) + (t / LOOP_S) * select(1.0, 2.0, (i & 1) == 0));
    let rad = 0.05 + drift * 0.46;
    let sp = nexus + vec2<f32>(cos(ang), sin(ang)) * rad + vec2<f32>(sin(phase + fi) * 0.010, cos(phase + fi * 1.3) * 0.010);
    let sd = length(q - sp);
    let sz = mix(0.0012, 0.0026, bm_hash21(vec2<f32>(fi, 11.4)));
    sparks = sparks + exp(-bm_sq(sd / max(sz, 1e-4))) * sin(drift * BM_PI);
  }
  let sp_mask = mix(1.0, 0.18, hand_a);
  col = col + vec3<f32>(2.2, 1.4, 3.7) * sparks * 0.75 * sp_mask * intensity;
  bmask = max(bmask, clamp(sparks * 0.88 * sp_mask, 0.0, 1.0));

  var out: FsOut;
  out.color = vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
  out.bloom_mask = clamp(bmask, 0.0, 1.0);
  return out;
}
