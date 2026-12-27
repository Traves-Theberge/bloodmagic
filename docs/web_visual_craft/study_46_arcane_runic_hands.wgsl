// SPDX-License-Identifier: MIT
// Study 46 — Arcane Runic Hands (CD-46, study_id 45, hdr-stdlib v5).
// Sculpted pale hand with four antique bronze-gold phalanx rings, wild feathered obsidian hair,
// nine curved calligraphic amethyst rune ribbons, orbiting filament rings, sheer silk veils, and MRT bloom.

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
const LOOP_S: f32 = 5.40;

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

fn qbez_pt(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, s: f32) -> vec2<f32> {
  let inv = 1.0 - s;
  return inv * inv * p0 + 2.0 * inv * s * p1 + s * s * p2;
}

fn qbez_tang(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, s: f32) -> vec2<f32> {
  return bm_safe_norm(vec3<f32>(2.0 * (1.0 - s) * (p1 - p0) + 2.0 * s * (p2 - p1), 0.0)).xy;
}

fn silk_ridge2(p: vec3<f32>) -> f32 {
  let r0 = 1.0 - abs(bm_vnoise3(p) * 2.0 - 1.0);
  let q = vec3<f32>(p.x * 1.94 + 3.7, p.y * 2.18 + 9.1, p.z * 1.46 + 2.3);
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
    if (h4 > 0.60) {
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

  if (h2 < 0.74) {
    let slant = (h3 - 0.5) * 0.14;
    d = min(d, seg_dist(p, vec2<f32>(-0.48, -slant), vec2<f32>(0.48, slant)));
  }
  if (h2 > 0.30 && h5 > 0.25) {
    let bx = (h0 - 0.5) * 0.36;
    let bh = mix(0.20, 0.40, h3);
    d = min(d, seg_dist(p, vec2<f32>(bx, -bh), vec2<f32>(bx, bh)));
  }
  if (h3 > 0.48) {
    let sx = (h4 - 0.5) * 0.42;
    let sy = select(-1.0, 1.0, h2 > 0.5);
    d = min(d, seg_dist(p, vec2<f32>(sx - 0.14, sy * 0.08), vec2<f32>(sx + 0.12, sy * 0.36)));
  }
  if (h5 > 0.55) {
    let dx = (h3 - 0.5) * 0.66;
    let dy = select(-0.27, 0.27, h4 > 0.5);
    d = min(d, abs(length(p - vec2<f32>(dx, dy)) - 0.056));
  } else {
    let dx = (h2 - 0.5) * 0.64;
    let dy = (h4 - 0.5) * 0.60;
    d = min(d, length(p - vec2<f32>(dx, dy)) - 0.026);
  }

  let lw = 0.0175;
  let aa = clamp(aa_cell * 1.15, 0.010, 0.036);
  let crisp = stroke_aa(d, lw, aa);
  let halo = exp(-max(d - lw * 0.25, 0.0) * 20.0);
  return vec2<f32>(crisp, halo);
}

// Curved radiating rune filament backed by bm_calligraphy_ribbon + gossamer silk veil.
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
  dim_mul: f32,
) -> vec3<f32> {
  let ba = b - a;
  let seg_len = max(length(ba), 1e-5);
  let dir = ba / seg_len;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let pa = q - a;
  let s_lin = dot(pa, dir);
  if (s_lin < -0.05 || s_lin > seg_len + 0.06) {
    return vec3<f32>(0.0);
  }
  let sn = clamp(s_lin / seg_len, 0.0, 1.0);
  let bow = sin(sn * BM_PI) * bow_amp + sin(sn * BM_TAU + phase * 1.2 + seed) * 0.0032;
  let d = dot(pa, nrm) - bow;
  let ad = abs(d);
  if (ad > half_w * 4.2) {
    return vec3<f32>(0.0);
  }

  let end_fade = smoothstep(-0.03, 0.04, s_lin) * (1.0 - smoothstep(seg_len - 0.02, seg_len + 0.05, s_lin));
  let vw = half_w * (2.65 + 1.05 * sin(sn * 4.8 + seed * 2.3 + phase * 0.7));
  let ridge = silk_ridge2(vec3<f32>(s_lin * (5.2 * detail) - t_flow * 0.42, d * (28.0 * detail) + seed * 7.3, phase * 0.22));
  let veil_env = exp(-bm_sq(d / max(vw, 1e-4))) * end_fade;
  let veil_fold = exp(-bm_sq((ad - half_w * (1.15 + 1.25 * ridge)) / max(half_w * 0.24, 1e-4))) * end_fade;
  let veil = (veil_env * (0.08 + 0.34 * bm_pow_safe(ridge, 2.0)) + veil_fold * 0.40 * ridge) * dim_mul;

  if (ad > half_w * 1.48) {
    return vec3<f32>(0.0, 0.0, veil);
  }

  let mid_ctrl = (a + b) * 0.5 + nrm * (bow_amp * 1.25 + sin(phase + seed) * 0.0035);
  let cal = bm_calligraphy_ribbon(q, a, mid_ctrl, b, half_w * 0.38, half_w * 0.26, 0.55 + 0.25 * sin(phase + seed));
  let spine = (exp(-ad / max(half_w * 0.09, 1e-4)) * 0.14 + cal.x * 0.18) * end_fade;

  let cell_sz = half_w * 2.32;
  let sc = (s_lin - t_flow * 0.040) / cell_sz;
  let cid = floor(sc);
  let local = vec2<f32>(fract(sc) - 0.5, d / max(half_w * 2.0, 1e-4));
  let g = eval_rune_glyph(local, cid + seed * 31.7, px / max(half_w * 2.0, 1e-4));

  let pulse = 0.68 + 0.32 * sin(s_lin * 11.0 - phase * 2.0 + seed * 4.3);
  let travel = bm_pow_safe(0.5 + 0.5 * sin(s_lin * 5.2 - phase * 2.0 + seed * 1.9), 4.2);
  let gain = (pulse + travel * 0.95) * end_fade * dim_mul;
  return vec3<f32>(g.x * gain, (g.y * 0.44 + spine) * gain, veil);
}

// Orbiting concentric calligraphic rune-filament rings tilted in 3D perspective around the nexus.
fn eval_orbit_rings(q: vec2<f32>, center: vec2<f32>, phase: f32, px: f32) -> vec2<f32> {
  var core = 0.0;
  var glow = 0.0;
  for (var i = 0; i < 2; i = i + 1) {
    let fi = f32(i);
    let tilt = select(-0.46, 0.60, i == 1) + sin(phase + fi * 1.7) * 0.09;
    let sq_y = select(0.41, 0.35, i == 1);
    let rad = select(0.242, 0.332, i == 1);
    let p = rot2(q - center, tilt);
    let pe = vec2<f32>(p.x, p.y / sq_y);
    let d_ell = abs(length(pe) - rad) * sq_y;
    if (d_ell < 0.036) {
      let ang = atan2(pe.y, pe.x);
      let spin = select(1.0, -1.0, i == 1) * phase;
      let a_rel = ang - spin;
      let arc_mask = smoothstep(0.18, 0.80, 0.5 + 0.5 * sin(a_rel * select(2.0, 3.0, i == 1) + fi));
      let a0 = spin + fi * 2.1;
      let q_arc0 = center + rot2(vec2<f32>(cos(a0 - 0.62) * rad, sin(a0 - 0.62) * rad * sq_y), -tilt);
      let q_arc1 = center + rot2(vec2<f32>(cos(a0) * (rad * 1.035), sin(a0) * (rad * 1.035) * sq_y), -tilt);
      let q_arc2 = center + rot2(vec2<f32>(cos(a0 + 0.62) * rad, sin(a0 + 0.62) * rad * sq_y), -tilt);
      let rib = bm_calligraphy_ribbon(q, q_arc0, q_arc1, q_arc2, 0.0012, 0.0022, 0.72);
      // Pinpoint orbiting star nodes instead of thick zipper ticks.
      let node_a = floor((a_rel / BM_TAU) * 6.0 + 0.5) * (BM_TAU / 6.0) + spin;
      let node_p = center + rot2(vec2<f32>(cos(node_a) * rad, sin(node_a) * rad * sq_y), -tilt);
      let node = exp(-bm_sq(length(q - node_p) / 0.0030));
      let aa = max(px * 1.05, 0.00085);
      let line = stroke_aa(d_ell, 0.0009, aa) * (0.22 + 0.78 * arc_mask);
      let depth_fade = smoothstep(-0.35, 0.35, pe.y / max(rad, 1e-4)) * 0.48 + 0.52;
      core = core + (line * 0.52 + rib.x * 0.68 + node * 0.75) * depth_fade;
      glow = glow + (exp(-d_ell * 110.0) * (0.18 + 0.48 * arc_mask) + rib.x * 0.30 + node * 0.32) * depth_fade;
    }
  }
  return vec2<f32>(core, glow);
}

// Graceful slender curved finger with subtle joint swell & almond nail highlight.
fn eval_finger(
  q: vec2<f32>,
  p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>,
  p3: vec2<f32>, p4: vec2<f32>,
  r0: f32, r1: f32, r2: f32,
  nail_dir: vec2<f32>,
) -> vec4<f32> {
  let b0 = bm_sd_taper_qbez(q, p0, p1, p2, r0, r1);
  let b1 = bm_sd_taper_qbez(q, p2, p3, p4, r1, r2);
  let d_kn = length(q - p2) - (r1 * 1.02);
  let d = bm_smin_poly(bm_smin_poly(b0.x, b1.x, 0.013), d_kn, 0.014);
  let use_d = select(0.0, 1.0, b1.x < b0.x);
  let t_al = mix(b0.y * 0.5, 0.5 + b1.y * 0.5, use_d);
  let across = mix(b0.z, b1.z, use_d);
  let np = q - (p4 - nail_dir * (r2 * 0.38));
  let na = dot(np, nail_dir);
  let nb = dot(np, vec2<f32>(-nail_dir.y, nail_dir.x));
  let d_nail = length(vec2<f32>(na / max(r2 * 0.88, 1e-4), (nb - r2 * 0.22) / max(r2 * 0.54, 1e-4))) - 1.0;
  let nail = 1.0 - smoothstep(-0.18, 0.14, d_nail);
  return vec4<f32>(d, t_al, across, nail * smoothstep(0.78, 0.92, t_al));
}

// Moody antique bronze-gold band snugly wrapping an individual proximal phalanx cylinder.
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
  let axis_dir = vec2<f32>(-shaft_dir.y, shaft_dir.x);
  let bow_dir = -shaft_dir;
  let rel = q - center;
  let u_ax = dot(rel, axis_dir);
  let v_n = dot(rel, bow_dir);
  if (abs(u_ax) > half_len * 1.45 || abs(v_n) > half_len * 1.25) {
    return vec4<f32>(0.0);
  }
  let un = clamp(u_ax / max(half_len, 1e-4), -1.0, 1.0);
  let cyl_z = sqrt(max(1.0 - un * un * 0.95, 0.02));
  let arch = (cyl_z - 0.50) * bow_h;
  let band_w = thickness * (0.72 + 0.36 * cyl_z);
  let d_band = abs(v_n - arch) - band_w;
  // Slightly proud of cylindrical phalanx flank so ring cleanly hugs raised finger without flat cutout.
  let d_clip = max(abs(u_ax) - half_len * 1.06, d_finger - 0.0036);
  let d = max(d_band, d_clip);
  let aa = max(px * 0.95, 0.0008);
  let alpha = 1.0 - smoothstep(-aa, aa, d);

  let sh_d = max(abs(v_n - (arch + thickness * 0.95)) - thickness * 1.25, d_clip - 0.001);
  let sh_edge = max(abs(v_n - (arch - thickness * 0.88)) - thickness * 0.70, d_clip);
  let shadow = max(
    (1.0 - smoothstep(0.0, thickness * 1.65, sh_d)) * 0.78,
    (1.0 - smoothstep(0.0, thickness * 1.15, sh_edge)) * 0.44,
  );
  if (alpha <= 0.001) {
    return vec4<f32>(0.0, 0.0, 0.0, -shadow);
  }
  let bn = clamp((v_n - arch) / max(band_w, 1e-4), -1.0, 1.0);
  let occ = smoothstep(0.08, 0.66, cyl_z);
  let spec_warm = exp(-bm_sq((un - 0.14) * 4.4)) * exp(-bm_sq((bn + 0.20) * 2.2));
  let spec_pin = exp(-bm_sq((un - 0.28) * 10.0)) * exp(-bm_sq((bn + 0.30) * 3.2));
  let spec_rune = exp(-bm_sq((un + 0.42) * 4.6)) * exp(-bm_sq((bn - 0.08) * 2.3)) * (0.72 + 0.28 * sin(phase));
  let base_bronze = mix(vec3<f32>(0.008, 0.006, 0.005), vec3<f32>(0.155, 0.112, 0.056), occ);
  let rim_hi = exp(-bm_sq((bn + 0.38) * 3.4)) * cyl_z * 0.32;
  var col = base_bronze * (0.48 + 0.56 * cyl_z)
    + vec3<f32>(0.68, 0.48, 0.24) * (spec_warm * 0.85 + rim_hi)
    + vec3<f32>(1.15, 0.96, 0.66) * spec_pin * 0.72
    + vec3<f32>(0.44, 0.24, 0.86) * spec_rune * 0.42;
  let flank_dark = 1.0 - smoothstep(0.50, 0.96, abs(un));
  col = mix(col * 0.20, col, 0.16 + 0.84 * flank_dark);
  col = mix(col, col * 0.16, smoothstep(0.56, 0.96, abs(bn)) * 0.82);
  return vec4<f32>(col, alpha);
}

// Wide billowing gossamer lilac-amethyst organza silk curtains sweeping across palm, wrist, and void.
fn eval_draping_veil(q: vec2<f32>, t_flow: f32, phase: f32, detail: f32) -> f32 {
  var acc = 0.0;
  let sway = sin(phase) * 0.012;
  let sA = bm_sd_taper_qbez(q, rp(0.44, 0.52), rp(0.58 + sway, 0.68), rp(0.78, 0.98), 0.068, 0.168);
  if (sA.x < 0.09) {
    let u_s = sA.z;
    let r = silk_ridge2(vec3<f32>(sA.y * (4.1 * detail) - t_flow * 0.24, u_s * (5.2 * detail) + 1.3, phase * 0.22));
    let env = (1.0 - smoothstep(0.14, 1.08, abs(u_s))) * smoothstep(0.0, 0.16, sA.y);
    let fold = bm_pow_safe(0.5 + 0.5 * sin(u_s * 13.0 + r * 5.8 - phase * 0.9), 3.2);
    let rim = exp(-bm_sq((abs(u_s) - 0.72 + 0.16 * r) * 5.8));
    acc = acc + env * (0.13 * r + 0.32 * fold + 0.54 * rim * r);
  }
  let sB = bm_sd_taper_qbez(q, rp(0.67, 0.56), rp(0.42 - sway, 0.74), rp(0.12, 1.02), 0.056, 0.145);
  if (sB.x < 0.08) {
    let u_s = sB.z;
    let r = silk_ridge2(vec3<f32>(sB.y * (3.9 * detail) - t_flow * 0.20, u_s * (4.2 * detail) + 5.7, phase * 0.22 + 2.1));
    let env = (1.0 - smoothstep(0.14, 1.06, abs(u_s))) * smoothstep(0.0, 0.14, sB.y);
    let fold = bm_pow_safe(0.5 + 0.5 * sin(u_s * 11.5 + r * 4.8 + phase * 0.8), 3.4);
    let rim = exp(-bm_sq((abs(u_s) - 0.68 + 0.15 * r) * 6.2));
    acc = acc + env * (0.11 * r + 0.30 * fold + 0.36 * rim * r);
  }
  let sC = bm_sd_taper_qbez(q, rp(0.56, 0.44), rp(0.80, 0.54 + sway * 0.8), rp(1.03, 0.69), 0.044, 0.112);
  if (sC.x < 0.07) {
    let u_s = sC.z;
    let r = silk_ridge2(vec3<f32>(sC.y * (4.2 * detail) - t_flow * 0.26, u_s * (4.0 * detail) + 9.2, phase * 0.22 + 4.3));
    let env = (1.0 - smoothstep(0.15, 1.05, abs(u_s))) * smoothstep(0.0, 0.14, sC.y);
    let rim = exp(-bm_sq((abs(u_s) - 0.64 + 0.16 * r) * 6.0));
    acc = acc + env * (0.15 * bm_pow_safe(r, 2.0) + 0.32 * rim * r);
  }
  let sD = bm_sd_taper_qbez(q, rp(0.46, 0.43), rp(0.38, 0.25), rp(0.20, 0.02), 0.032, 0.088);
  if (sD.x < 0.06) {
    let u_s = sD.z;
    let r = silk_ridge2(vec3<f32>(sD.y * (4.4 * detail) - t_flow * 0.22, u_s * (4.2 * detail) + 3.1, phase * 0.22 + 1.1));
    let env = (1.0 - smoothstep(0.18, 1.04, abs(u_s))) * smoothstep(0.0, 0.14, sD.y);
    acc = acc + env * (0.16 * bm_pow_safe(r, 2.0));
  }
  let sE = bm_sd_taper_qbez(q, rp(0.56, 0.62), rp(0.42, 0.80), rp(0.26, 1.02), 0.038, 0.095);
  if (sE.x < 0.06) {
    let u_s = sE.z;
    let r = silk_ridge2(vec3<f32>(sE.y * (4.6 * detail) - t_flow * 0.22, u_s * (4.5 * detail) + 7.4, phase * 0.22 + 3.0));
    let env = (1.0 - smoothstep(0.16, 1.05, abs(u_s))) * smoothstep(0.0, 0.12, sE.y);
    acc = acc + env * (0.15 * bm_pow_safe(r, 1.8));
  }
  let sF = bm_sd_taper_qbez(q, rp(0.44, 0.56), rp(0.26, 0.72), rp(0.02, 0.90), 0.042, 0.105);
  if (sF.x < 0.06) {
    let u_s = sF.z;
    let r = silk_ridge2(vec3<f32>(sF.y * (4.4 * detail) - t_flow * 0.24, u_s * (4.8 * detail) + 2.5, phase * 0.22 + 5.0));
    let env = (1.0 - smoothstep(0.16, 1.04, abs(u_s))) * smoothstep(0.0, 0.14, sF.y);
    acc = acc + env * (0.18 * bm_pow_safe(r, 1.9));
  }
  return clamp(acc, 0.0, 1.40);
}

// Wild feathered obsidian hair mass with calligraphic stray locks & painterly ink-strand texture.
fn eval_hair(q: vec2<f32>, phase: f32, detail: f32) -> vec2<f32> {
  let h_c = q - rp(0.50, 0.39);
  let ang = atan2(h_c.y, h_c.x);
  let lobe = 0.042 * sin(ang * 2.0 + 0.5) + 0.020 * cos(ang * 4.0 - 0.8);
  let crown_e = length(vec2<f32>(h_c.x / (0.41 + lobe), h_c.y / (0.44 + lobe * 0.55))) - 1.0;
  let drape_l = bm_sd_taper_qbez(q, rp(0.24, 0.25), rp(0.10, 0.62), rp(0.12, 1.06), 0.24, 0.34).x;
  let drape_r = bm_sd_taper_qbez(q, rp(0.73, 0.23), rp(0.89, 0.58), rp(0.95, 1.06), 0.24, 0.36).x;
  let mass_raw = bm_smin_poly(crown_e * 0.40, bm_smin_poly(drape_l, drape_r, 0.14), 0.14);

  let warp_x = q.x + sin(q.y * 5.6 + phase * 0.45) * 0.055 + cos(q.y * 3.1 - 0.4) * 0.030;
  let flow_dir = bm_safe_norm(vec3<f32>(cos(q.y * 3.8 + 0.4) * 0.32, 1.0, 0.0)).xy;
  let brush = bm_painterly_brush(vec2<f32>(warp_x, q.y), flow_dir, 14.0 * detail, 0.72);
  let n_fine = silk_ridge2(vec3<f32>(warp_x * (24.0 * detail), q.y * (4.1 * detail), 1.7 + sin(phase) * 0.18));
  let mass = mass_raw - (brush - 0.46) * 0.048 - (n_fine - 0.46) * 0.038;
  let cover = 1.0 - smoothstep(-0.028, 0.044, mass);

  var stray = 0.0;
  let sw = sin(phase) * 0.008;
  if (q.y < -0.08) {
    stray = max(stray, bm_calligraphy_ribbon(q, rp(0.32, 0.09), rp(0.18, 0.07 + sw), rp(0.02, 0.20), 0.0024, 0.0007, 0.34).x * 0.42);
    stray = max(stray, bm_calligraphy_ribbon(q, rp(0.26, 0.16), rp(0.12, 0.19 - sw), rp(0.01, 0.33), 0.0020, 0.0006, 0.30).x * 0.38);
    stray = max(stray, bm_calligraphy_ribbon(q, rp(0.68, 0.08), rp(0.82, 0.07 - sw), rp(0.98, 0.20), 0.0024, 0.0007, 0.34).x * 0.42);
    stray = max(stray, bm_calligraphy_ribbon(q, rp(0.73, 0.16), rp(0.87, 0.21 + sw), rp(0.99, 0.34), 0.0020, 0.0006, 0.30).x * 0.38);
  }
  var rim_wisp = (bm_pow_safe(n_fine, 2.8) * 0.65 + brush * 0.35) * smoothstep(0.12, -0.06, mass) * (0.28 + 0.72 * smoothstep(-0.70, 0.14, q.y));
  if (abs(q.x) > 0.01 || q.y < 0.08) {
    let w1 = bm_calligraphy_ribbon(q, rp(0.30, 0.06), rp(0.13 + sw, 0.24), rp(0.03, 0.58), 0.0030, 0.0009, 0.34).x;
    let w2 = bm_calligraphy_ribbon(q, rp(0.40, 0.05), rp(0.20 - sw, 0.32), rp(0.14, 0.72), 0.0028, 0.0008, 0.32).x;
    let w3 = bm_calligraphy_ribbon(q, rp(0.62, 0.06), rp(0.82 + sw, 0.25), rp(0.95, 0.60), 0.0030, 0.0009, 0.34).x;
    let w4 = bm_calligraphy_ribbon(q, rp(0.70, 0.14), rp(0.88 - sw, 0.40), rp(0.98, 0.80), 0.0028, 0.0008, 0.32).x;
    let w5 = bm_calligraphy_ribbon(q, rp(0.22, 0.36), rp(0.14 + sw, 0.64), rp(0.06, 0.96), 0.0032, 0.0009, 0.34).x;
    rim_wisp = max(rim_wisp, (w1 + w2 + w3 + w4 + w5) * 0.52);
  }
  return vec2<f32>(clamp(max(cover, stray), 0.0, 1.0), clamp(max(rim_wisp, stray * 0.65), 0.0, 1.25));
}

// Draped obsidian sleeve & foreground hair curtain tucking the lower wrist seamlessly into shadow.
fn eval_fg_sleeve(q: vec2<f32>, phase: f32, detail: f32) -> vec2<f32> {
  let sway = sin(phase * 0.85) * 0.006;
  let d_r = bm_sd_taper_qbez(q, rp(0.96, 0.58), rp(0.81 + sway, 0.76), rp(0.65, 1.04), 0.08, 0.24).x;
  let d_l = bm_sd_taper_qbez(q, rp(0.42, 0.98), rp(0.54, 0.88), rp(0.69, 0.98), 0.12, 0.16).x;
  let edge = smoothstep(0.030, -0.024, d_r) * smoothstep(0.16, 0.40, q.y);
  let wrist_tuck = smoothstep(0.055, -0.035, d_l) * smoothstep(0.42, 0.56, q.y);
  let mask = clamp(max(edge, wrist_tuck * 0.92), 0.0, 1.0);
  if (mask <= 0.001) {
    return vec2<f32>(0.0);
  }
  let dir = bm_safe_norm(vec3<f32>(-0.48, 0.88, 0.0)).xy;
  let brush = bm_painterly_brush(q, dir, 16.0 * detail, 0.68);
  let sheen = bm_pow_safe(brush, 1.6) * (0.45 + 0.55 * smoothstep(0.68, 0.28, q.y));
  return vec2<f32>(mask, sheen);
}

// Chiaroscuro pale hand shading using bm_sss_wrap for warm-lilac translucent subsurface lighting.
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
  detail: f32,
  edge_ink: f32,
) -> vec3<f32> {
  let ac = clamp(across, -0.99, 0.99);
  let nz = sqrt(max(1.0 - ac * ac, 0.06));
  let dist_nex = max(length(nexus_pt - q), 1e-4);

  let n_approx = bm_safe_norm(vec3<f32>(ac * 0.72 + tendon_slope * 0.68, -0.26 + (t_along - 0.45) * 0.16, nz));
  let l_key = bm_safe_norm(vec3<f32>(0.36, -0.62, 0.70));
  let ndl = clamp(dot(n_approx, l_key) + plane_bias + knuckle_hi * 0.28 - ink_ao * 0.58, -1.0, 1.0);

  let pore = bm_vnoise(q * (120.0 * detail)) * 0.35 + bm_vnoise(q * (48.0 * detail)) * 0.25;
  let brush_sk = bm_painterly_brush(q, bm_safe_norm(vec3<f32>(0.42, -0.90, 0.0)).xy, 18.0 * detail, 0.38);
  let sss_warm = bm_sss_wrap(ndl, 0.56, vec3<f32>(0.78, 0.42, 0.68), pore);

  // Subtle cel-like sculpted band separation matching reference chiaroscuro.
  let c_shd = vec3<f32>(0.0072, 0.0058, 0.0135);
  let c_mid = vec3<f32>(0.026, 0.022, 0.039);
  let c_lit = vec3<f32>(0.078, 0.070, 0.104);
  let c_hi  = vec3<f32>(0.155, 0.138, 0.194);

  let b1 = smoothstep(0.10, 0.30, sss_warm.x);
  let b2 = smoothstep(0.38, 0.64, sss_warm.x);
  let b3 = smoothstep(0.66, 0.88, sss_warm.x);
  var col = mix(c_shd, c_mid, b1);
  col = mix(col, c_lit, b2);
  col = mix(col, c_hi, b3 * 0.72);

  // Subtle warm-lilac subsurface terminator bleed & silky painterly micro-variation.
  let sss_tint = max(sss_warm - vec3<f32>(sss_warm.y), vec3<f32>(0.0));
  col = col + sss_tint * vec3<f32>(0.18, 0.07, 0.19) + vec3<f32>(0.016, 0.008, 0.032) * exp(-bm_sq((ndl - 0.18) * 4.5));
  col = col * mix(0.95, 1.04, brush_sk);

  // Strong diagonal chiaroscuro shadow across lower palm & wrist matching ref values.
  let diag_sh = smoothstep(-0.04, 0.38, q.y - q.x * 0.38);
  col = col * (1.0 - 0.68 * diag_sh);
  let wrist_drop = smoothstep(0.22, 0.54, q.y);
  col = col * (1.0 - 0.42 * wrist_drop);

  // Crisp knuckle crest & pale almond nail highlight.
  col = col + vec3<f32>(0.048, 0.042, 0.068) * (knuckle_hi * 0.38 + nail_m * 0.92);

  // Amethyst translucent subsurface rim scatter from arcane nexus & inner pads.
  let prox_nex = exp(-dist_nex * 5.8);
  let rim = smoothstep(0.46, 0.98, abs(ac)) * exp(-abs(d) * 90.0);
  let sss_arc = (prox_nex * 0.44 + pad_sss * 0.36 + ray_bounce * 0.22) * (0.24 + 0.76 * rim);
  col = col + vec3<f32>(0.36, 0.14, 0.88) * sss_arc;
  col = col + vec3<f32>(0.68, 0.38, 1.32) * rim * (prox_nex * 0.46 + pad_sss * 0.30);

  let edge_band = (1.0 - smoothstep(0.0, max(px * 1.15, 0.0010), abs(d))) * edge_ink;
  col = mix(col, vec3<f32>(0.004, 0.003, 0.008), edge_band * 0.78);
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

  let breath = vec2<f32>(sin(phase) * 0.0028, cos(phase) * 0.0042);
  let qh = q - breath;

  let nexus = rp(0.490, 0.455) + vec2<f32>(sin(phase) * 0.0025, cos(phase) * 0.0025);
  let nexus_r = rp(0.588, 0.450) + breath * 0.45;

  // --- LAYER 0: Deep obsidian void + cool slate-violet top corner haze with subtle painterly sweep ---
  let corner_top = smoothstep(0.38, -0.74, q.y) * (0.44 + 0.56 * smoothstep(0.02, 0.44, abs(q.x)));
  let aura_sweep = 0.78 + 0.22 * sin(q.x * 3.8 + q.y * 2.2 - phase);
  let bg_brush = bm_painterly_brush(q, bm_safe_norm(vec3<f32>(0.65, 0.76, 0.0)).xy, 8.0 * detail, 0.45);
  var col = vec3<f32>(0.0005, 0.00045, 0.00085)
    + vec3<f32>(0.048, 0.032, 0.094) * corner_top * mix(0.80, 1.12, bg_brush) * aura_sweep;
  var bmask = 0.0;

  // --- LAYER 0.5: Feathered wild obsidian hair mass + calligraphic ink wisps ---
  let hair = eval_hair(qh + vec2<f32>(sin(phase * 0.9) * 0.0018, 0.0), phase, detail);
  let hair_lit = 0.42 + 0.95 * exp(-length(q - nexus) * 2.0) * (0.85 + 0.15 * sin(phase));
  let hair_col = vec3<f32>(0.00035, 0.00032, 0.00062)
    + vec3<f32>(0.028, 0.020, 0.046) * hair.y * hair_lit;
  col = mix(col, hair_col, hair.x);

  // --- LAYER 1: Amethyst nexus glow + orbiting concentric filament rings + 8 BACK rune ribbons ---
  let dn = length(q - nexus);
  let dnr = length(q - nexus_r);
  let nex_glow = exp(-dn * dn * 195.0) * (0.80 + 0.20 * sin(phase * 2.0))
               + exp(-dnr * dnr * 220.0) * 0.42;
  let soft_aura = exp(-dn * 6.8) * 0.068 * aura_sweep + exp(-dnr * 9.0) * 0.036;
  col = col + (vec3<f32>(0.36, 0.12, 0.98) * soft_aura + vec3<f32>(1.08, 0.48, 2.28) * nex_glow) * intensity;
  bmask = max(bmask, clamp(nex_glow * 0.86, 0.0, 1.0));

  let orb = eval_orbit_rings(q, nexus, phase, px);
  col = col + (vec3<f32>(0.42, 0.16, 1.12) * orb.y * 0.28 + vec3<f32>(1.55, 0.98, 2.75) * orb.x * 0.28) * intensity;
  bmask = max(bmask, clamp(orb.x * 0.30 + orb.y * 0.16, 0.0, 0.70));

  // Calibrated trajectories matching reference border crossings exactly.
  let r0 = eval_rune_ray(q, rp(0.460, 0.382), rp(0.036, -0.015), 0.0158, 1.1, 0.004, phase, px, detail, t, 1.0);
  let r1 = eval_rune_ray(q, rp(0.435, 0.428), rp(-0.020, 0.254), 0.0156, 2.3, -0.005, phase + 0.9, px, detail, t, 0.98);
  let r2 = eval_rune_ray(q, rp(0.418, 0.478), rp(-0.020, 0.468), 0.0154, 3.7, 0.003, phase + 1.8, px, detail, t, 0.96);
  let r3 = eval_rune_ray(q, rp(0.436, 0.548), rp(-0.020, 0.872), 0.0158, 4.9, -0.004, phase + 2.7, px, detail, t, 0.98);
  let r4 = eval_rune_ray(q, rp(0.456, 0.592), rp(0.058, 1.020), 0.0148, 6.2, 0.006, phase + 3.6, px, detail, t, 0.46);
  let r6 = eval_rune_ray(q, rp(0.586, 0.400), rp(0.985, -0.010), 0.0160, 7.5, -0.005, phase + 4.4, px, detail, t, 1.02);
  let r7 = eval_rune_ray(q, rp(0.620, 0.434), rp(1.020, 0.365), 0.0158, 8.9, 0.004, phase + 5.2, px, detail, t, 0.96);
  let r8 = eval_rune_ray(q, rp(0.625, 0.482), rp(1.020, 0.610), 0.0158, 10.4, -0.004, phase + 0.5, px, detail, t, 0.98);

  let b_sum = r0 + r1 + r2 + r3 + r4 + r6 + r7 + r8;
  let c_veil = vec3<f32>(0.22, 0.095, 0.54);
  let c_halo = vec3<f32>(0.50, 0.17, 1.40);
  let c_core = vec3<f32>(2.15, 1.38, 3.45);
  let back_em = c_veil * clamp(b_sum.z, 0.0, 1.35) * 0.80
              + c_halo * clamp(b_sum.y, 0.0, 1.15)
              + c_core * clamp(b_sum.x, 0.0, 1.15);
  col = col + back_em * intensity;
  bmask = max(bmask, clamp(b_sum.x * 0.90 + b_sum.y * 0.36 + b_sum.z * 0.10, 0.0, 1.0));

  let ray_bounce = clamp(b_sum.y * 0.50 + b_sum.x * 0.68 + nex_glow, 0.0, 1.2);

  // --- LAYER 2: Sculpted Pale Hand with anatomically aligned fingers & antique bronze rings ---
  var hand_a = 0.0;
  var hand_col = vec3<f32>(0.0);
  var hand_bmask = 0.0;
  var f1_d = 1.0;
  var f2_d = 1.0;
  var f3_d = 1.0;
  var f4_d = 1.0;

  let artic = sin(phase) * 0.0022;
  // Shared proximal Bezier curves matching reference finger poses and ring mounts.
  let f1_p0 = rp(0.654, 0.456); let f1_p1 = rp(0.620, 0.376); let f1_p2 = rp(0.576, 0.326);
  let f2_p0 = rp(0.584, 0.494); let f2_p1 = rp(0.514, 0.448); let f2_p2 = rp(0.436, 0.428);
  let f3_p0 = rp(0.530, 0.548); let f3_p1 = rp(0.474, 0.508); let f3_p2 = rp(0.416, 0.498);
  let f4_p0 = rp(0.486, 0.600); let f4_p1 = rp(0.442, 0.568); let f4_p2 = rp(0.402, 0.562);

  if (qh.x > -0.26 && qh.x < 0.40 && qh.y > -0.36 && qh.y < 0.66) {
    let aa_h = max(px * 1.0, 0.00095);

    let f4 = eval_finger(qh, f4_p0, f4_p1, f4_p2, rp(0.368, 0.578 + artic), rp(0.348, 0.608 + artic), 0.028, 0.022, 0.0150, bm_safe_norm(vec3<f32>(-0.56, 0.83, 0.0)).xy);
    let f3 = eval_finger(qh, f3_p0, f3_p1, f3_p2, rp(0.358, 0.510 + artic), rp(0.318, 0.548 + artic), 0.033, 0.027, 0.0170, bm_safe_norm(vec3<f32>(-0.74, 0.67, 0.0)).xy);
    let f2 = eval_finger(qh, f2_p0, f2_p1, f2_p2, rp(0.366, 0.422 + artic), rp(0.298, 0.444 + artic), 0.036, 0.030, 0.0185, bm_safe_norm(vec3<f32>(-0.92, 0.39, 0.0)).xy);
    let f1 = eval_finger(qh, f1_p0, f1_p1, f1_p2, rp(0.526, 0.296 - artic), rp(0.478, 0.288 - artic), 0.033, 0.024, 0.0148, bm_safe_norm(vec3<f32>(-0.98, 0.16, 0.0)).xy);
    f1_d = f1.x; f2_d = f2.x; f3_d = f3.x; f4_d = f4.x;

    // Tapered organic palm & wrist tucked neatly into lower obsidian sleeve around y=0.84.
    let p_wrist = bm_sd_taper_qbez(qh, rp(0.715, 0.885), rp(0.708, 0.755), rp(0.668, 0.640), 0.056, 0.092);
    let p_core  = bm_sd_taper_qbez(qh, rp(0.642, 0.684), rp(0.614, 0.592), rp(0.602, 0.520), 0.092, 0.082);
    let p_ulnar = bm_sd_taper_qbez(qh, rp(0.638, 0.768), rp(0.556, 0.700), rp(0.486, 0.616), 0.064, 0.038);
    let p_rad   = bm_sd_taper_qbez(qh, rp(0.735, 0.725), rp(0.718, 0.582), rp(0.672, 0.478), 0.056, 0.039);
    let p_web   = bm_sd_taper_qbez(qh, rp(0.644, 0.502), rp(0.614, 0.468), rp(0.576, 0.466), 0.036, 0.024);
    let d_palm_base = bm_smin_poly(
      bm_smin_poly(p_wrist.x, p_core.x, 0.054),
      bm_smin_poly(bm_smin_poly(p_ulnar.x, p_rad.x, 0.048), p_web.x, 0.042),
      0.046,
    );
    let d_palm_f1 = bm_smin_poly(d_palm_base, f1.x, 0.030);

    let palm_ax = bm_safe_norm(vec3<f32>(rp(0.562, 0.498) - rp(0.715, 0.860), 0.0)).xy;
    let palm_nrm = vec2<f32>(-palm_ax.y, palm_ax.x);
    let palm_ac = clamp(dot(qh - rp(0.642, 0.640), palm_nrm) / 0.132, -0.98, 0.98);
    let t1_res = bm_sd_taper_qbez(qh, f1_p0, rp(0.692, 0.618), rp(0.715, 0.790), 0.009, 0.005);
    let t2_res = bm_sd_taper_qbez(qh, f2_p0, rp(0.628, 0.646), rp(0.675, 0.805), 0.009, 0.005);
    let t3_res = bm_sd_taper_qbez(qh, f3_p0, rp(0.580, 0.676), rp(0.635, 0.818), 0.008, 0.004);
    let tend_env = smoothstep(0.45, 0.56, in.uv.y) * smoothstep(0.86, 0.62, in.uv.y);
    let ridge1 = exp(-bm_sq(t1_res.x / 0.022));
    let ridge2 = exp(-bm_sq(t2_res.x / 0.022));
    let ridge3 = exp(-bm_sq(t3_res.x / 0.020));
    let grove1 = exp(-bm_sq((t1_res.x - 0.017) / 0.017)) * sign(t1_res.z);
    let grove2 = exp(-bm_sq((t2_res.x - 0.017) / 0.017)) * sign(t2_res.z);
    let tend_sh = (ridge1 * 0.30 + ridge2 * 0.32 + ridge3 * 0.18 - 0.24) * tend_env;
    let tend_slp = (grove1 * 0.26 + grove2 * 0.28 + ridge1 * 0.16 * clamp(t1_res.z, -1.0, 1.0) + ridge2 * 0.18 * clamp(t2_res.z, -1.0, 1.0)) * tend_env;

    let kn1 = exp(-bm_sq(length(qh - f1_p2) / 0.036));
    let kn2 = exp(-bm_sq(length(qh - f2_p2) / 0.036));
    let kn3 = exp(-bm_sq(length(qh - f3_p2) / 0.034));
    let kn4 = exp(-bm_sq(length(qh - f4_p2) / 0.030));
    let sss_f4 = exp(-bm_sq(length(qh - rp(0.370, 0.586)) / 0.070)) * 0.62;
    let sss_f3 = exp(-bm_sq(length(qh - rp(0.365, 0.518)) / 0.078)) * 0.68;
    let sss_f2 = exp(-bm_sq(length(qh - rp(0.378, 0.432)) / 0.082)) * 0.78;
    let sss_f1 = exp(-bm_sq(length(qh - rp(0.540, 0.325)) / 0.078)) * 0.72;

    if (d_palm_f1 < 0.018) {
      let a = 1.0 - smoothstep(-aa_h, aa_h, d_palm_f1);
      let f1_w = smoothstep(0.036, -0.036, f1.x - d_palm_base);
      let ac_u = mix(palm_ac, f1.z, f1_w);
      let t_u = mix(p_core.y, f1.y, f1_w);
      let pb_u = mix(tend_sh, 0.28, f1_w);
      let slp_u = mix(tend_slp, 0.0, f1_w);
      let kh_u = mix(kn2 * 0.45 + kn3 * 0.35, kn1 * 1.15, f1_w);
      let sss_u = mix(exp(-bm_sq(length(qh - rp(0.495, 0.475)) / 0.10)) * 0.36, sss_f1, f1_w);
      let sh_seam = (1.0 - smoothstep(-0.002, 0.014, f1.x - d_palm_base)) * (1.0 - smoothstep(0.0, 0.018, f2.x));
      let c = shade_skin(qh, d_palm_f1, ac_u, t_u, f1.w * f1_w, nexus, ray_bounce * 0.65, sh_seam * 0.42, px, pb_u, slp_u, kh_u, sss_u, detail, 1.0);
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    // Seamlessly melt finger roots (p0) into palm while keeping outer silhouette & inter-finger ink crisp.
    if (f4.x < 0.018) {
      let ext4 = smoothstep(0.002, 0.18, f4.y);
      let out4 = smoothstep(-0.002, 0.012, d_palm_f1);
      let a = (1.0 - smoothstep(-aa_h, aa_h, f4.x)) * max(ext4, out4);
      let ao = smoothstep(0.024, -0.002, -f3.x);
      let c = shade_skin(qh, f4.x, f4.z, f4.y, f4.w, nexus, ray_bounce, ao * 0.82, px, -0.10, 0.0, kn4, sss_f4, detail, max(out4, smoothstep(0.18, 0.32, f4.y)));
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    if (f3.x < 0.018) {
      let ext3 = smoothstep(0.002, 0.18, f3.y);
      let out3 = smoothstep(-0.002, 0.012, d_palm_f1);
      let a = (1.0 - smoothstep(-aa_h, aa_h, f3.x)) * max(ext3, out3);
      let ao = smoothstep(0.022, -0.002, -f2.x);
      let sh_c = (1.0 - smoothstep(-0.001, 0.009, f3.x)) * 0.56 * smoothstep(0.14, 0.28, f3.y);
      hand_col = hand_col * (1.0 - sh_c * hand_a);
      let c = shade_skin(qh, f3.x, f3.z, f3.y, f3.w, nexus, ray_bounce, ao * 0.74, px, -0.02, 0.0, kn3, sss_f3, detail, max(out3, smoothstep(0.18, 0.32, f3.y)));
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }
    if (f2.x < 0.018) {
      let ext2 = smoothstep(0.002, 0.18, f2.y);
      let out2 = smoothstep(-0.002, 0.012, d_palm_f1);
      let a = (1.0 - smoothstep(-aa_h, aa_h, f2.x)) * max(ext2, out2);
      let sh_c = (1.0 - smoothstep(-0.001, 0.009, f2.x)) * 0.50 * smoothstep(0.14, 0.28, f2.y);
      hand_col = hand_col * (1.0 - sh_c * hand_a);
      let c = shade_skin(qh, f2.x, f2.z, f2.y, f2.w, nexus, ray_bounce, 0.0, px, 0.16, 0.0, kn2, sss_f2, detail, max(out2, smoothstep(0.18, 0.32, f2.y)));
      hand_col = mix(hand_col, c, a);
      hand_a = max(hand_a, a);
    }

    // Glowing amethyst arcane rune tattoos across Fingers 2 & 3 knuckles.
    let tat_env = smoothstep(0.095, 0.014, length(qh - rp(0.472, 0.506))) * hand_a;
    if (tat_env > 0.01) {
      let tg1 = eval_rune_glyph(rot2((qh - rp(0.476, 0.472)) / 0.072, -0.52), 44.1, px / 0.072);
      let tg2 = eval_rune_glyph(rot2((qh - rp(0.466, 0.538)) / 0.068, -0.74), 51.9, px / 0.068);
      let t_pulse = 0.76 + 0.24 * sin(phase * 2.0 + 0.8);
      let t_core = (tg1.x + tg2.x) * tat_env * t_pulse;
      let t_halo = (tg1.y + tg2.y) * tat_env * t_pulse * 0.46;
      hand_col = hand_col + (c_halo * t_halo + c_core * t_core * 0.88) * intensity;
      hand_bmask = max(hand_bmask, clamp(t_core * 0.90 + t_halo * 0.28, 0.0, 1.0));
    }
  }

  if (hand_a > 0.001) {
    col = mix(col, hand_col, hand_a);
    bmask = mix(bmask, hand_bmask, hand_a);
  }

  // Draped obsidian sleeve & foreground hair curtain seamlessly tucking bottom wrist.
  let fg_sl = eval_fg_sleeve(q, phase, detail);
  if (fg_sl.x > 0.001) {
    let sl_col = vec3<f32>(0.0005, 0.00045, 0.00095) + vec3<f32>(0.018, 0.013, 0.032) * fg_sl.y;
    col = mix(col, sl_col, fg_sl.x);
    bmask = bmask * (1.0 - fg_sl.x);
  }

  // --- LAYER 2.5: Four antique bronze-gold bands wrapped snugly on actual proximal finger shafts ---
  let rg1 = eval_gold_ring(qh, qbez_pt(f1_p0, f1_p1, f1_p2, 0.30), qbez_tang(f1_p0, f1_p1, f1_p2, 0.30), 0.033, 0.0030, 0.0096, f1_d, phase, px);
  let rg2 = eval_gold_ring(qh, qbez_pt(f2_p0, f2_p1, f2_p2, 0.40), qbez_tang(f2_p0, f2_p1, f2_p2, 0.40), 0.035, 0.0029, 0.0090, f2_d, phase + 1.0, px);
  let rg3 = eval_gold_ring(qh, qbez_pt(f3_p0, f3_p1, f3_p2, 0.42), qbez_tang(f3_p0, f3_p1, f3_p2, 0.42), 0.032, 0.0028, 0.0084, f3_d, phase + 2.0, px);
  let rg4 = eval_gold_ring(qh, qbez_pt(f4_p0, f4_p1, f4_p2, 0.42), qbez_tang(f4_p0, f4_p1, f4_p2, 0.42), 0.027, 0.0026, 0.0074, f4_d, phase + 3.0, px);
  let ring_mask = 1.0 - fg_sl.x;
  for (var ri = 0; ri < 4; ri = ri + 1) {
    var rg = rg1;
    if (ri == 1) { rg = rg2; }
    else if (ri == 2) { rg = rg3; }
    else if (ri == 3) { rg = rg4; }
    if (rg.w < 0.0) {
      col = col * (1.0 + rg.w * hand_a * ring_mask);
    } else if (rg.w > 0.001) {
      let rw = clamp(rg.w * ring_mask, 0.0, 1.0);
      col = mix(col, rg.rgb, rw);
      bmask = max(bmask, clamp((rg.r + rg.g) * 0.25 - 0.22, 0.0, 0.35) * rw);
    }
  }

  // --- LAYER 3: Signature FRONT vertical rune ribbon bowed gently down across knuckles ---
  let r5 = eval_rune_ray(q, rp(0.484, 0.456), rp(0.478, 1.020), 0.0160, 12.7, -0.012, phase + 2.2, px, detail, t, 1.0);
  let kn_soft = mix(1.0, 0.84, hand_a * smoothstep(0.09, 0.0, abs(q.y - 0.14)));
  let front_em = c_veil * clamp(r5.z, 0.0, 1.25) * 0.78
               + c_halo * clamp(r5.y, 0.0, 1.15) * kn_soft
               + c_core * clamp(r5.x, 0.0, 1.15) * kn_soft;
  col = col + front_em * intensity;
  bmask = max(bmask, clamp(r5.x * 0.90 + r5.y * 0.36 + r5.z * 0.10, 0.0, 1.0));

  let drape = eval_draping_veil(q, t, phase, detail);
  col = col + vec3<f32>(0.24, 0.11, 0.56) * drape * 0.38 * intensity;
  bmask = max(bmask, clamp(drape * 0.09, 0.0, 0.24));

  // --- LAYER 4: Drifting pinpoint arcane ether motes ---
  var sparks = 0.0;
  for (var i = 0; i < 20; i = i + 1) {
    let fi = f32(i);
    let ang = bm_hash21(vec2<f32>(fi, 3.1)) * BM_TAU + sin(phase + fi) * 0.16;
    let drift = fract(bm_hash21(vec2<f32>(fi, 7.7)) + (t / LOOP_S) * select(1.0, 2.0, (i & 1) == 0));
    let rad = 0.05 + drift * 0.52;
    let sp = nexus + vec2<f32>(cos(ang), sin(ang)) * rad + vec2<f32>(sin(phase + fi * 1.4) * 0.016, cos(phase * 1.2 + fi * 1.1) * 0.018);
    let sd = length(q - sp);
    let sz = mix(0.0014, 0.0032, bm_hash21(vec2<f32>(fi, 11.4)));
    let twinkle = 0.55 + 0.45 * sin(phase * 3.0 + fi * 2.3);
    sparks = sparks + exp(-bm_sq(sd / max(sz, 1e-4))) * sin(drift * BM_PI) * twinkle;
  }
  let sp_mask = mix(1.0, 0.22, hand_a);
  col = col + vec3<f32>(2.1, 1.35, 3.55) * sparks * 0.85 * sp_mask * intensity;
  bmask = max(bmask, clamp(sparks * 0.90 * sp_mask, 0.0, 1.0));

  // --- LAYER 5: Subtle bm_charcoal_grain mineral/ink tooth (zero midtone crush, HDR preserved) ---
  let luma_in = dot(col, vec3<f32>(0.2126, 0.7152, 0.0722));
  let base_01 = clamp(luma_in, 0.0, 1.0);
  let tooth = bm_charcoal_grain(q * 0.95, base_01, 46.0 * detail) - base_01;
  let grain_w = mix(0.022, 0.055, hand_a) * (1.0 - smoothstep(0.28, 0.85, base_01));
  col = max(col + vec3<f32>(0.88, 0.82, 1.0) * tooth * grain_w, vec3<f32>(0.0));

  var out: FsOut;
  out.color = vec4<f32>(col, 1.0);
  out.bloom_mask = clamp(bmask, 0.0, 1.0);
  return out;
}
