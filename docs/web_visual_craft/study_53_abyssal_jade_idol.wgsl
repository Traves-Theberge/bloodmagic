// SPDX-License-Identifier: MIT
// Study 53 — Abyssal Jade Idol (hdr-stdlib v5 woodcut-engraved jade & antique-gold edition).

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

const HALO_C: vec2<f32> = vec2<f32>(0.0, -0.1594);
const R_HALO: f32 = 0.3253;

// Exact AgX Punchy (agxLook=1, exposure=1.04) inverted linear palette matching ref sRGB swatches.
const ABYSS_BG: vec3<f32> = vec3<f32>(0.0167, 0.0370, 0.0440);
const ABYSS_INK: vec3<f32> = vec3<f32>(0.0085, 0.0125, 0.0132);
const JADE_SPEC: vec3<f32> = vec3<f32>(0.6200, 2.5500, 1.3200);
const JADE_HI: vec3<f32> = vec3<f32>(0.3800, 1.7800, 0.8800);
const JADE_MID: vec3<f32> = vec3<f32>(0.1350, 0.4150, 0.3280);
const JADE_DARK: vec3<f32> = vec3<f32>(0.0420, 0.0920, 0.0890);
const JADE_FIN: vec3<f32> = vec3<f32>(0.0580, 0.1380, 0.1220);
const JADE_SSS: vec3<f32> = vec3<f32>(0.2200, 1.0500, 0.6400);
const GOLD_DISC_HOT: vec3<f32> = vec3<f32>(4.9500, 2.3800, 0.3600);
const GOLD_BRIGHT: vec3<f32> = vec3<f32>(1.9500, 0.7800, 0.1950);
const GOLD_MID: vec3<f32> = vec3<f32>(0.6800, 0.3100, 0.1200);
const GOLD_DARK: vec3<f32> = vec3<f32>(0.1850, 0.0980, 0.0520);
const EYE_CORE: vec3<f32> = vec3<f32>(6.4000, 5.1000, 0.6500);

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let cs = cos(a);
  let sn = sin(a);
  return vec2<f32>(cs * p.x - sn * p.y, sn * p.x + cs * p.y);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_ellipse(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn sd_poly_step(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, d: f32, s: f32) -> vec2<f32> {
  let e = b - a;
  let w = p - a;
  let bp = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
  let nd = min(d, dot(bp, bp));
  let c0 = p.y >= a.y;
  let c1 = p.y < b.y;
  let c2 = e.x * w.y > e.y * w.x;
  let flip = (c0 && c1 && c2) || (!c0 && !c1 && !c2);
  return vec2<f32>(nd, select(s, -s, flip));
}

fn sd_tri(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  var r = vec2<f32>(1e6, 1.0);
  r = sd_poly_step(p, a, b, r.x, r.y);
  r = sd_poly_step(p, b, c, r.x, r.y);
  r = sd_poly_step(p, c, a, r.x, r.y);
  return r.y * sqrt(r.x);
}

fn sd_quad(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, d: vec2<f32>) -> f32 {
  var r = vec2<f32>(1e6, 1.0);
  r = sd_poly_step(p, a, b, r.x, r.y);
  r = sd_poly_step(p, b, c, r.x, r.y);
  r = sd_poly_step(p, c, d, r.x, r.y);
  r = sd_poly_step(p, d, a, r.x, r.y);
  return r.y * sqrt(r.x);
}

fn ring_cov(r: f32, r_mid: f32, half_w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(half_w - aa, half_w + aa, abs(r - r_mid));
}

fn rune_stroke(uv: vec2<f32>, a: vec2<f32>, b: vec2<f32>, w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(w - aa, w + aa, sd_seg(uv, a, b));
}

// Delicate angular eldritch glyph in cell uv in [-0.5, 0.5]^2.
fn eldritch_rune(uv_in: vec2<f32>, cell_id: f32, stroke_w: f32, aa: f32) -> f32 {
  let h0 = bm_hash21(vec2<f32>(cell_id, 13.7));
  let h1 = bm_hash21(vec2<f32>(cell_id, 29.3));
  let h2 = bm_hash21(vec2<f32>(cell_id, 47.9));
  let h3 = bm_hash21(vec2<f32>(cell_id, 67.1));
  let h4 = bm_hash21(vec2<f32>(cell_id, 91.5));
  var uv = uv_in;
  if (h4 > 0.52) {
    uv.x = -uv.x;
  }
  let top = 0.35;
  let bot = -0.35;
  let xw = 0.24 + 0.12 * h0;
  var acc = 0.0;
  let style = i32(floor(h0 * 5.0));
  if (style == 0) {
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.65, bot), vec2<f32>(-xw * 0.10, top), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.10, top), vec2<f32>(xw * 0.72, -0.02), stroke_w * 0.9, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.55, 0.08), vec2<f32>(xw * 0.45, -0.28), stroke_w * 0.85, aa));
  } else if (style == 1) {
    acc = max(acc, rune_stroke(uv, vec2<f32>(0.0, bot), vec2<f32>(0.0, top), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.78, top * 0.72), vec2<f32>(xw * 0.78, -top * 0.15), stroke_w * 0.9, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(0.0, -0.10), vec2<f32>(xw * 0.70, bot), stroke_w * 0.85, aa));
  } else if (style == 2) {
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.70, top), vec2<f32>(xw * 0.15, 0.02), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(xw * 0.15, 0.02), vec2<f32>(-xw * 0.48, bot), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(xw * 0.55, top * 0.85), vec2<f32>(xw * 0.55, bot * 0.80), stroke_w * 0.88, aa));
  } else if (style == 3) {
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.75, -0.12), vec2<f32>(0.0, top), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(0.0, top), vec2<f32>(xw * 0.75, -0.05), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.75, -0.12), vec2<f32>(xw * 0.65, -0.26), stroke_w * 0.88, aa));
  } else {
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.55, top), vec2<f32>(-xw * 0.55, bot), stroke_w, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.55, 0.16), vec2<f32>(xw * 0.72, 0.30), stroke_w * 0.9, aa));
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.55, -0.06), vec2<f32>(xw * 0.68, -0.24), stroke_w * 0.85, aa));
  }
  if (h2 > 0.55) {
    let ys = mix(-0.28, 0.24, h1);
    acc = max(acc, rune_stroke(uv, vec2<f32>(-xw * 0.4, ys), vec2<f32>(xw * 0.52, ys + (h3 - 0.5) * 0.34), stroke_w * 0.78, aa));
  }
  return acc;
}

// Ornate etched scroll wave + spiral knotwork inside ring band u_rad in [0,1].
fn filigree_scroll(ang: f32, u_rad: f32, freq: f32) -> f32 {
  let ph = ang * freq;
  let cell = fract(ph / BM_TAU) - 0.5;
  let y = u_rad - 0.5;
  let q = vec2<f32>(cell * 2.0, y * 1.15);
  let w1 = abs(y - 0.26 * sin(ph * 2.0));
  let w2 = abs(y + 0.26 * sin(ph * 2.0 + 0.55));
  let s1 = 1.0 - smoothstep(0.036, 0.082, w1);
  let s2 = 1.0 - smoothstep(0.030, 0.072, w2);
  let sp_p = q - vec2<f32>(0.0, 0.04);
  let sr = length(sp_p);
  let sa = atan2(sp_p.y, sp_p.x);
  let sp = abs(fract(sr * 3.2 - sa * (0.15915 * select(-1.0, 1.0, cell >= 0.0))) - 0.5);
  let s3 = (1.0 - smoothstep(0.22, 0.34, sp)) * (1.0 - smoothstep(0.28, 0.42, sr));
  let tick = (1.0 - smoothstep(0.025, 0.055, abs(cell + 0.5))) * smoothstep(0.32, 0.44, abs(y));
  return clamp(max(max(s1, s2 * 0.78), max(s3 * 0.85, tick * 0.65)), 0.0, 1.0);
}

fn gold_material(p: vec2<f32>, bevel: f32, ang: f32, sheen_t: f32, detail: f32, boost: f32) -> vec3<f32> {
  let brush = bm_painterly_brush(p * 1.8, vec2<f32>(-sin(ang), cos(ang)), 12.0 * detail, 0.58);
  let grain = bm_charcoal_grain(p * 1.25, clamp(0.45 + boost * 0.35, 0.0, 1.0), 66.0 * detail);
  let pits = bm_micro_pits2(p, 64.0 * detail);
  let gleam = bm_pow_safe(0.5 + 0.5 * cos(ang * 2.0 - sheen_t * 0.85 + 0.6), 7.0);
  let tone = clamp(0.22 + 0.46 * bevel + 0.26 * brush + 0.22 * (grain - 0.5) - 0.24 * pits + 0.22 * gleam, 0.0, 1.35);
  var col = mix(GOLD_DARK, GOLD_MID, smoothstep(0.06, 0.58, tone));
  col = mix(col, GOLD_BRIGHT, smoothstep(0.54, 1.15, tone + boost * 0.45));
  return col;
}

// Continuous multi-segment quadratic Bezier chain SDF — zero sausage-joint seams!
struct ChainHit {
  d: f32,
  s: f32,
  u: f32,
  tan2: vec2<f32>,
  rad: f32,
};

fn sd_chain2_qbez(p: vec2<f32>, p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, p4: vec2<f32>, r0: f32, r1: f32) -> ChainHit {
  var out: ChainHit;
  var dmin = 1e6;
  var smin = 0.0;
  var across = 0.0;
  var hit_tan = vec2<f32>(0.0, 1.0);

  var prev = p0;
  for (var k = 1; k <= 10; k = k + 1) {
    let f = f32(k) * 0.1;
    let inv = 1.0 - f;
    let curr = inv * inv * p0 + 2.0 * inv * f * p1 + f * f * p2;
    let pa = p - prev;
    let ba = curr - prev;
    let ba2 = dot(ba, ba);
    let h = clamp(dot(pa, ba) / max(ba2, 1e-8), 0.0, 1.0);
    let diff = pa - ba * h;
    let d = length(diff);
    if (d < dmin) {
      dmin = d;
      smin = ((f32(k - 1) + h) * 0.1) * 0.5;
      let il = inverseSqrt(max(ba2, 1e-12));
      across = select(0.0, (ba.x * diff.y - ba.y * diff.x) * il, ba2 > 1e-10);
      hit_tan = ba * il;
    }
    prev = curr;
  }
  prev = p2;
  for (var k = 1; k <= 10; k = k + 1) {
    let f = f32(k) * 0.1;
    let inv = 1.0 - f;
    let curr = inv * inv * p2 + 2.0 * inv * f * p3 + f * f * p4;
    let pa = p - prev;
    let ba = curr - prev;
    let ba2 = dot(ba, ba);
    let h = clamp(dot(pa, ba) / max(ba2, 1e-8), 0.0, 1.0);
    let diff = pa - ba * h;
    let d = length(diff);
    if (d < dmin) {
      dmin = d;
      smin = 0.5 + ((f32(k - 1) + h) * 0.1) * 0.5;
      let il = inverseSqrt(max(ba2, 1e-12));
      across = select(0.0, (ba.x * diff.y - ba.y * diff.x) * il, ba2 > 1e-10);
      hit_tan = ba * il;
    }
    prev = curr;
  }
  let rad = max(mix(r0, r1, bm_pow_safe(smin, 0.92)), 1e-5);
  out.d = dmin - rad;
  out.s = smin;
  out.u = across / rad;
  out.tan2 = hit_tan;
  out.rad = rad;
  return out;
}

// Single-segment helper using same ChainHit interface.
fn sd_chain1_qbez(p: vec2<f32>, p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, r0: f32, r1: f32) -> ChainHit {
  var out: ChainHit;
  var dmin = 1e6;
  var smin = 0.0;
  var across = 0.0;
  var hit_tan = vec2<f32>(0.0, 1.0);
  var prev = p0;
  for (var k = 1; k <= 10; k = k + 1) {
    let f = f32(k) * 0.1;
    let inv = 1.0 - f;
    let curr = inv * inv * p0 + 2.0 * inv * f * p1 + f * f * p2;
    let pa = p - prev;
    let ba = curr - prev;
    let ba2 = dot(ba, ba);
    let h = clamp(dot(pa, ba) / max(ba2, 1e-8), 0.0, 1.0);
    let diff = pa - ba * h;
    let d = length(diff);
    if (d < dmin) {
      dmin = d;
      smin = (f32(k - 1) + h) * 0.1;
      let il = inverseSqrt(max(ba2, 1e-12));
      across = select(0.0, (ba.x * diff.y - ba.y * diff.x) * il, ba2 > 1e-10);
      hit_tan = ba * il;
    }
    prev = curr;
  }
  let rad = max(mix(r0, r1, bm_pow_safe(smin, 0.92)), 1e-5);
  out.d = dmin - rad;
  out.s = smin;
  out.u = across / rad;
  out.tan2 = hit_tan;
  out.rad = rad;
  return out;
}

// Abyssal underwater background with subtle drifting volumetric currents & caustic shafts.
fn eval_abyss_bg(c: vec2<f32>, uv: vec2<f32>, t: f32, detail: f32) -> vec3<f32> {
  let sc = clamp(detail, 0.4, 2.2);
  // Subtle organic abyssal backdrop variation (NO muddying).
  let c_far = bm_volumetric_cloud_layer(uv * (0.95 * sc) + vec2<f32>(0.2, 0.08), vec2<f32>(0.50, 0.22), 0.55, 0.42, t * 0.58);
  let c_near = bm_volumetric_cloud_layer(uv * (1.50 * sc) + vec2<f32>(2.7, 1.3), vec2<f32>(0.50, 0.18), 0.42, 0.54, -t * 0.74 + 4.1);
  let ray_x = c.x + (c.y + 0.5) * 0.30;
  let caust = bm_pow_safe(0.5 + 0.5 * sin(ray_x * 24.0 + t * 0.88 + bm_fbm4(c * 4.5 + vec2<f32>(t * 0.08, -t * 0.05)) * 2.4), 4.5) * smoothstep(0.48, -0.46, c.y);
  let grain = bm_charcoal_grain(uv, 0.20, 84.0 * sc);
  var col = ABYSS_BG * (0.94 + 0.10 * (grain - 0.5));
  col = col + vec3<f32>(0.0020, 0.0110, 0.0135) * (c_far.x * 0.26 + c_near.y * 0.18);
  col = col + vec3<f32>(0.0060, 0.0220, 0.0200) * (caust * 0.30);
  let halo_d = length(c - HALO_C);
  let aura = exp(-bm_sq(max(halo_d - R_HALO * 0.34, 0.0)) * 26.0) * 0.20;
  col = col + vec3<f32>(0.085, 0.042, 0.008) * aura;
  return col;
}

// Antique-gold concentric runic halo, airy etched scrollwork & luminous warm cream-amber crown disc.
fn eval_gold_halo(c: vec2<f32>, t: f32, detail: f32, aa: f32) -> vec4<f32> {
  let dvec = c - HALO_C;
  let r = length(dvec);
  if (r > R_HALO * 1.03) {
    return vec4<f32>(0.0);
  }
  let rn = r / R_HALO;
  let ang = atan2(dvec.y, dvec.x);
  let r_aa = aa / R_HALO;

  // Fade halo rings gracefully down behind the cheeks/fins/tentacles (NO boxy clip!).
  let side_cut = smoothstep(0.11, -0.04, c.y);

  var col = vec3<f32>(0.0);
  var a = 0.0;

  // 1. Wide radiant luminous warm cream-gold disc filling the open crown arch (rn < 0.448).
  if (rn < 0.460) {
    let disc_cov = 1.0 - smoothstep(0.446 - r_aa, 0.446 + r_aa, rn);
    let hot_d = length((dvec - vec2<f32>(0.0, -0.095)) * vec2<f32>(0.84, 1.02)) / (R_HALO * 0.45);
    let hot = exp(-bm_sq(hot_d) * 0.92);
    let patina = bm_painterly_brush(dvec * 2.4, vec2<f32>(0.85, 0.52), 14.0 * detail, 0.56);
    let tooth = bm_charcoal_grain(dvec * 1.8, clamp(0.48 + hot * 0.5, 0.0, 1.0), 72.0 * detail);
    let fleck = bm_micro_pits2(dvec + vec2<f32>(0.17, -0.11), 84.0 * detail);
    let scratch = smoothstep(0.81, 0.94, bm_streak_ridge3(vec3<f32>(dvec * 22.0 + vec2<f32>(1.2, 4.7), 0.5)));
    let caust = bm_pow_safe(0.5 + 0.5 * sin(dvec.x * 52.0 - dvec.y * 26.0 + t * 1.10), 4.5) * 0.14;
    let radial_dim = 1.0 - smoothstep(0.32, 0.450, rn) * 0.24;
    var dcol = mix(GOLD_MID * 1.32, GOLD_BRIGHT * (1.14 + caust), smoothstep(0.02, 0.52, hot * 1.22 + patina * 0.14));
    dcol = mix(dcol, GOLD_DISC_HOT * (1.06 + caust), smoothstep(0.28, 0.86, hot * 1.26));
    dcol = dcol * radial_dim * (0.94 + 0.12 * patina + 0.10 * (tooth - 0.5));
    dcol = mix(dcol, GOLD_DARK * 0.90, clamp(fleck * 0.36 + scratch * 0.22 * smoothstep(0.20, 0.44, rn), 0.0, 0.48));
    col = mix(col, dcol, disc_cov);
    a = max(a, disc_cov);
  }

  var gold_mask = 0.0;
  var ink_mask = 0.0;
  var gold_bevel = 0.55;

  // Outer double crisp hairline borders.
  gold_mask = max(gold_mask, ring_cov(rn, 0.992, 0.0045, r_aa));
  gold_mask = max(gold_mask, ring_cov(rn, 0.976, 0.0040, r_aa));

  // Band A: Outer eldritch angular rune band (0.862 .. 0.966), crisp thin strokes on dark abyssal teal.
  if (rn > 0.858 && rn < 0.970) {
    let u_r = (rn - 0.862) / (0.966 - 0.862) - 0.5;
    let rot_a = ang + t * 0.036;
    let n_glyph = 56.0;
    let g_pos = (rot_a + BM_PI) / BM_TAU * n_glyph;
    let gid = floor(g_pos);
    let gu = fract(g_pos) - 0.5;
    let glyph = eldritch_rune(vec2<f32>(gu, u_r), gid + 3.0, 0.044, 0.024);
    gold_mask = max(gold_mask, glyph * 0.96);
    gold_bevel = mix(gold_bevel, 0.78, glyph);
  }

  // Divider borders between Band A and Band B.
  gold_mask = max(gold_mask, ring_cov(rn, 0.856, 0.0042, r_aa));
  gold_mask = max(gold_mask, ring_cov(rn, 0.822, 0.0056, r_aa));

  // Band B: Inner smaller angular eldritch script ring (0.726 .. 0.810), gentle counter-drift.
  if (rn > 0.722 && rn < 0.814) {
    let u_r = (rn - 0.726) / (0.810 - 0.726) - 0.5;
    let rot_a = ang - t * 0.044;
    let n_glyph = 72.0;
    let g_pos = (rot_a + BM_PI) / BM_TAU * n_glyph;
    let gid = floor(g_pos);
    let gu = fract(g_pos) - 0.5;
    let glyph = eldritch_rune(vec2<f32>(gu, u_r), gid + 109.0, 0.048, 0.028);
    gold_mask = max(gold_mask, glyph * 0.94);
    gold_bevel = mix(gold_bevel, 0.72, glyph);
  }

  // Airy borders flanking Band C ornate scroll filigree (0.606 .. 0.696).
  gold_mask = max(gold_mask, ring_cov(rn, 0.716, 0.0048, r_aa));
  gold_mask = max(gold_mask, ring_cov(rn, 0.700, 0.0036, r_aa));
  if (rn > 0.600 && rn < 0.700) {
    let u_r = (rn - 0.606) / (0.694 - 0.606);
    let scr = filigree_scroll(ang + t * 0.015, u_r, 34.0);
    gold_mask = max(gold_mask, scr * 0.90);
    gold_bevel = mix(gold_bevel, 0.45 + 0.40 * sin(u_r * BM_PI), scr);
  }

  // Band D: Etched stepped bronze masonry arch (0.514 .. 0.598) with crisp dark ink grooves.
  if (rn > 0.508 && rn < 0.604) {
    let u_r = (rn - 0.514) / (0.598 - 0.514);
    let base_b = ring_cov(rn, 0.556, 0.042, r_aa);
    let notch = smoothstep(0.14, 0.28, abs(fract((ang + BM_PI) / BM_TAU * 48.0) - 0.5));
    let sub_g = 1.0 - ring_cov(u_r, 0.50, 0.070, 0.03) * 0.88;
    let g2 = 1.0 - ring_cov(u_r, 0.20, 0.055, 0.03) * 0.84;
    let g3 = 1.0 - ring_cov(u_r, 0.80, 0.055, 0.03) * 0.84;
    let key_p = smoothstep(0.32, 0.60, abs(sin(ang * 24.0 + step(0.5, u_r) * 1.57)));
    let carved = clamp(base_b * (0.18 + 0.82 * notch) * sub_g * g2 * g3 * (0.40 + 0.60 * key_p), 0.0, 1.0);
    gold_mask = max(gold_mask, carved);
    ink_mask = max(ink_mask, base_b * (1.0 - carved) * 0.92);
    gold_bevel = mix(gold_bevel, 0.64 - 0.30 * abs(u_r - 0.5), base_b);
  }
  gold_mask = max(gold_mask, ring_cov(rn, 0.598, 0.0045, r_aa));
  gold_mask = max(gold_mask, ring_cov(rn, 0.512, 0.0052, r_aa));

  // Band E: Refined engraved bronze collar surrounding the wide luminous disc (0.448 .. 0.512).
  if (rn > 0.442 && rn < 0.516) {
    let u_r = (rn - 0.448) / (0.512 - 0.448);
    let base_e = ring_cov(rn, 0.480, 0.032, r_aa);
    let g_outer = 1.0 - ring_cov(u_r, 0.78, 0.06, 0.03) * 0.76;
    let g_inner = 1.0 - ring_cov(u_r, 0.24, 0.06, 0.03) * 0.78;
    let tick_b = select(1.0, smoothstep(0.14, 0.28, abs(fract((ang + BM_PI) / BM_TAU * 60.0) - 0.5)), u_r > 0.28 && u_r < 0.74);
    let carved_e = clamp(base_e * g_outer * g_inner * (0.38 + 0.62 * tick_b), 0.0, 1.0);
    gold_mask = max(gold_mask, carved_e);
    ink_mask = max(ink_mask, base_e * (1.0 - carved_e) * 0.86);
    gold_bevel = mix(gold_bevel, 0.84 - 0.30 * u_r, base_e);
  }
  gold_mask = max(gold_mask, ring_cov(rn, 0.446, 0.0075, r_aa));

  let g_col = gold_material(dvec * 1.8, gold_bevel, ang, t, detail, 0.28 * smoothstep(0.99, 0.40, rn));
  if (ink_mask > 0.001) {
    col = mix(col, ABYSS_INK * 1.15, ink_mask);
    a = max(a, ink_mask);
  }
  if (gold_mask > 0.001) {
    col = mix(col, g_col, gold_mask);
    a = max(a, gold_mask);
  }
  return vec4<f32>(col, clamp(a * side_cut, 0.0, 1.0));
}

// Delicate lower antique-gold geometric astrolabe circles & central hanging plummet finial (NO rect fill!).
fn eval_lower_filigree(c: vec2<f32>, t: f32, detail: f32, aa: f32) -> vec4<f32> {
  if (c.y < 0.10) {
    return vec4<f32>(0.0);
  }
  let sc = vec2<f32>(abs(c.x), c.y);
  var m = 0.0;
  let w_hair = max(aa * 0.95, 0.0011);

  // Clean nested geometric astrolabe circles behind the lower tentacles.
  let d_c1 = length(c - vec2<f32>(0.0, 0.255));
  let d_c2 = length(c - vec2<f32>(0.0, 0.335));
  let d_c3 = length(sc - vec2<f32>(0.088, 0.305));
  let d_c4 = length(sc - vec2<f32>(0.068, 0.372));
  m = max(m, ring_cov(d_c1, 0.158, w_hair, aa) * smoothstep(0.14, 0.24, c.y));
  m = max(m, ring_cov(d_c1, 0.142, w_hair * 0.72, aa) * smoothstep(0.16, 0.25, c.y));
  m = max(m, ring_cov(d_c2, 0.088, w_hair * 0.88, aa) * smoothstep(0.24, 0.30, c.y));
  m = max(m, ring_cov(d_c2, 0.072, w_hair * 0.65, aa) * smoothstep(0.25, 0.31, c.y));
  m = max(m, ring_cov(d_c3, 0.052, w_hair * 0.72, aa) * smoothstep(0.24, 0.30, c.y));
  m = max(m, ring_cov(d_c4, 0.032, w_hair * 0.72, aa));

  // Whisper-thin symmetrical scroll arcs & gothic flourishes.
  let a1 = bm_sd_taper_qbez(sc, vec2<f32>(0.014, 0.432), vec2<f32>(0.078, 0.452), vec2<f32>(0.068, 0.376), 0.0020, 0.0009);
  m = max(m, 1.0 - smoothstep(-aa, aa, a1.x));
  let a2 = bm_sd_taper_qbez(sc, vec2<f32>(0.028, 0.390), vec2<f32>(0.118, 0.358), vec2<f32>(0.142, 0.275), 0.0018, 0.0009);
  m = max(m, 1.0 - smoothstep(-aa, aa, a2.x));
  let a3 = bm_sd_taper_qbez(sc, vec2<f32>(0.058, 0.280), vec2<f32>(0.160, 0.295), vec2<f32>(0.172, 0.215), 0.0018, 0.0009);
  m = max(m, 1.0 - smoothstep(-aa, aa, a3.x));
  let a4 = bm_sd_taper_qbez(sc, vec2<f32>(0.000, 0.345), vec2<f32>(0.040, 0.402), vec2<f32>(0.026, 0.466), 0.0016, 0.0008);
  m = max(m, 1.0 - smoothstep(-aa, aa, a4.x));
  // Subtle lower curls near y = 0.26..0.34 framing the coiled inner tips.
  let a5 = bm_sd_taper_qbez(sc, vec2<f32>(0.010, 0.268), vec2<f32>(0.072, 0.240), vec2<f32>(0.118, 0.290), 0.0022, 0.0010);
  m = max(m, (1.0 - smoothstep(-aa, aa, a5.x)) * 0.85);

  // Razor-crisp central hanging vertical spear / plummet finial pointing down along x = 0.
  let rod_cov = (1.0 - smoothstep(w_hair * 0.78, w_hair * 0.78 + aa, sc.x)) * smoothstep(0.24, 0.27, c.y) * smoothstep(0.494, 0.488, c.y);
  let collar = sd_quad(sc, vec2<f32>(0.0, 0.404), vec2<f32>(0.011, 0.419), vec2<f32>(0.006, 0.436), vec2<f32>(0.0, 0.428));
  let tip = sd_tri(sc, vec2<f32>(0.0, 0.440), vec2<f32>(0.0065, 0.478), vec2<f32>(0.0, 0.492));
  let knob = length(c - vec2<f32>(0.0, 0.376)) - 0.0060;
  let wing = bm_sd_taper_qbez(sc, vec2<f32>(0.004, 0.414), vec2<f32>(0.025, 0.412), vec2<f32>(0.018, 0.442), 0.0015, 0.0007);
  m = max(m, rod_cov * 0.94);
  m = max(m, 1.0 - smoothstep(-aa, aa, collar));
  m = max(m, 1.0 - smoothstep(-aa, aa, tip));
  m = max(m, 1.0 - smoothstep(-aa, aa, knob));
  m = max(m, (1.0 - smoothstep(-aa, aa, wing.x)) * 0.84);

  if (m <= 0.001) {
    return vec4<f32>(0.0);
  }
  let gcol = gold_material(c * 2.1, 0.42 + 0.26 * sin(c.y * 18.0 - t * 1.1), atan2(c.y, c.x), t * 0.8, detail, 0.04);
  return vec4<f32>(gcol, clamp(m * 0.92, 0.0, 1.0));
}

// High-contrast woodcut-engraved jade shading with bm_sss_wrap, deep ink cavities & warm gold halo rim.
fn shade_jade(
  n_xy: vec2<f32>,
  z_h: f32,
  p: vec2<f32>,
  sdf_d: f32,
  outline_w: f32,
  groove: f32,
  layer_gain: f32,
  t: f32,
  detail: f32,
  aa: f32,
) -> vec3<f32> {
  let n3 = bm_safe_norm(vec3<f32>(n_xy, max(z_h, 0.05)));
  let sweep = sin(t * 0.90) * 0.12;
  let l_key = bm_safe_norm(vec3<f32>(-0.16 + sweep, -0.74, 0.65));
  let l_caust = bm_safe_norm(vec3<f32>(0.34 - sweep * 0.7, -0.56, 0.75));
  let l_gold = bm_safe_norm(vec3<f32>(0.0, -0.94, 0.34));

  let brush = bm_painterly_brush(p * 3.4, vec2<f32>(0.18, 0.98), 16.0 * detail, 0.58);
  let tooth = bm_charcoal_grain(p * 2.0, 0.50, 82.0 * detail);
  let ridge = bm_ridge3_spatial(vec3<f32>(p * (28.0 * detail), 1.9));
  let micro_pore = clamp((1.0 - tooth) * 0.58 + (1.0 - brush) * 0.34, 0.0, 1.0);

  let ndl = dot(n3, l_key);
  let ndl_c = max(dot(n3, l_caust), 0.0);
  let sss = bm_sss_wrap(ndl, 0.38, JADE_SSS, micro_pore * 0.55);
  let caust_rip = bm_pow_safe(0.5 + 0.5 * sin(p.x * 48.0 + p.y * 20.0 - t * 1.25 + ridge * 2.4), 5.0) * smoothstep(0.14, -0.28, p.y);

  let v_dir = vec3<f32>(0.0, 0.0, 1.0);
  let h_key = bm_safe_norm(l_key + v_dir);
  let spec = bm_pow_safe(max(dot(n3, h_key), 0.0), 22.0);
  let fres = bm_pow_safe(1.0 - max(n3.z, 0.0), 3.2);
  let gold_rim = fres * max(dot(n3, l_gold), 0.0) * smoothstep(0.02, -0.27, p.y);

  // High-contrast carved stone jade ramp — AgX-calibrated seafoam highlights & deep teal-black crevices.
  let shade_v = clamp(sss.y * 0.92 + ndl_c * 0.24 + (brush - 0.5) * 0.14 - groove * 0.78, 0.0, 1.25);
  var col = mix(ABYSS_INK, JADE_DARK, smoothstep(0.05, 0.26, shade_v));
  col = mix(col, JADE_MID, smoothstep(0.24, 0.54, shade_v));
  col = mix(col, JADE_HI, smoothstep(0.50, 0.84, shade_v + caust_rip * 0.12));
  col = mix(col, JADE_SPEC, smoothstep(0.82, 1.12, shade_v + spec * 0.40));
  col = col + JADE_SSS * (sss.g * 0.10 * smoothstep(0.58, 0.12, shade_v) + caust_rip * 0.06);
  col = col + GOLD_BRIGHT * (gold_rim * 0.28);
  col = col * layer_gain * (0.90 + 0.18 * tooth);

  let crack = smoothstep(0.74, 0.90, ridge) * smoothstep(0.64, 0.14, shade_v);
  let hatch_v = sin((p.x * 165.0 + p.y * 92.0) + ridge * 3.0);
  let shadow_hatch = smoothstep(0.56, 0.88, hatch_v) * smoothstep(0.44, 0.12, shade_v) * 0.65;
  let edge_ink = smoothstep(-outline_w - aa, -outline_w + aa * 0.45, sdf_d);
  let ink = clamp(max(max(edge_ink * 0.96, groove * 0.88), max(crack * 0.64, shadow_hatch)), 0.0, 0.98);
  return mix(col, ABYSS_INK, ink);
}

struct TentHit {
  cov: f32,
  col: vec3<f32>,
  sh: f32,
};

// Shade a continuous ChainHit tentacle or horn with zero sausage seams, muscular fluting, suckers & ink outline.
fn shade_chain_tentacle(
  ch: ChainHit,
  c: vec2<f32>,
  t: f32,
  seed: f32,
  layer_gain: f32,
  sucker_side: f32,
  sucker_freq: f32,
  detail: f32,
  aa: f32,
  sh_raw: f32,
) -> TentHit {
  var out: TentHit;
  out.cov = 0.0;
  out.col = vec3<f32>(0.0);
  out.sh = sh_raw;

  let s = clamp(ch.s, 0.0, 1.0);
  let u_c = ch.u;
  var sucker_bump = 0.0;
  var sucker_ring = 0.0;
  if (sucker_side != 0.0 && s > 0.18 && s < 0.92) {
    let sp = s * sucker_freq + seed * 1.7;
    let sf = fract(sp) - 0.5;
    let side_match = smoothstep(0.35, 0.76, u_c * sucker_side);
    let cup_r = 0.24 + 0.08 * sin(s * BM_PI);
    let cup_d = length(vec2<f32>(sf * 1.05, (u_c * sucker_side - 0.94) * 1.55));
    let cup_fill = (1.0 - smoothstep(cup_r - 0.07, cup_r + 0.07, cup_d)) * side_match;
    let cup_rim = (1.0 - smoothstep(0.05, 0.14, abs(cup_d - cup_r * 0.68))) * side_match;
    sucker_bump = cup_fill * ch.rad * 0.30;
    sucker_ring = cup_rim * 0.88;
  }

  let eff_d = ch.d - sucker_bump;
  let cov = 1.0 - smoothstep(-aa, aa, eff_d);
  if (cov <= 0.001) {
    return out;
  }
  let perp2 = vec2<f32>(-ch.tan2.y, ch.tan2.x);
  let uc = clamp(u_c, -1.0, 1.0);
  let zc = sqrt(max(1.0 - uc * uc, 0.02));

  // Crisp curved lengthwise woodcut striations + heavy shaded underside hatching.
  let fl = abs(sin((uc * 3.8 + sin(s * 11.0 + seed) * 0.12) * BM_PI));
  let fl_groove = (1.0 - smoothstep(0.05, 0.22, fl)) * 0.72 * smoothstep(0.02, 0.14, s) * smoothstep(1.0, 0.86, s);
  let under_sh = smoothstep(0.18, 0.88, abs(uc)) * 0.38;
  let hatch = smoothstep(0.60, 0.86, sin(s * 90.0 + uc * 5.0 + seed * 3.1)) * smoothstep(0.28, 0.90, abs(uc)) * 0.56;
  let groove = clamp(max(max(fl_groove, hatch), max(sucker_ring, under_sh * 0.65)), 0.0, 1.0);

  let n_xy = perp2 * uc * 0.96 + ch.tan2 * (cos(s * 30.0 + seed) * 0.08);
  let outline_w = clamp(ch.rad * 0.24, 0.0013, 0.0036);
  out.cov = cov;
  out.col = shade_jade(n_xy, zc, c, eff_d, outline_w, groove, layer_gain, t, detail, aa);
  return out;
}

fn eval_t2(
  c: vec2<f32>,
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  p3: vec2<f32>,
  p4: vec2<f32>,
  r0: f32,
  r1: f32,
  t: f32,
  seed: f32,
  layer_gain: f32,
  sucker_side: f32,
  sucker_freq: f32,
  detail: f32,
  aa: f32,
  sh_off: vec2<f32>,
) -> TentHit {
  var empty: TentHit;
  empty.cov = 0.0;
  empty.col = vec3<f32>(0.0);
  empty.sh = 0.0;
  let bmin = min(min(min(p0, p1), p2), min(p3, p4)) - vec2<f32>(max(r0, r1) + 0.028);
  let bmax = max(max(max(p0, p1), p2), max(p3, p4)) + vec2<f32>(max(r0, r1) + 0.028);
  if (c.x < bmin.x || c.x > bmax.x || c.y < bmin.y || c.y > bmax.y) {
    return empty;
  }
  let ch = sd_chain2_qbez(c, p0, p1, p2, p3, p4, r0, r1);
  var sh_raw = 0.0;
  if (sh_off.x != 0.0 || sh_off.y != 0.0) {
    let cs = sd_chain2_qbez(c - sh_off, p0, p1, p2, p3, p4, r0 * 1.12, r1 * 1.12);
    sh_raw = (1.0 - smoothstep(-0.002, 0.015, cs.d)) * 0.62;
  }
  return shade_chain_tentacle(ch, c, t, seed, layer_gain, sucker_side, sucker_freq, detail, aa, sh_raw);
}

fn eval_t1(
  c: vec2<f32>,
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  r0: f32,
  r1: f32,
  t: f32,
  seed: f32,
  layer_gain: f32,
  sucker_side: f32,
  sucker_freq: f32,
  detail: f32,
  aa: f32,
  sh_off: vec2<f32>,
) -> TentHit {
  var empty: TentHit;
  empty.cov = 0.0;
  empty.col = vec3<f32>(0.0);
  empty.sh = 0.0;
  let bmin = min(min(p0, p1), p2) - vec2<f32>(max(r0, r1) + 0.028);
  let bmax = max(max(p0, p1), p2) + vec2<f32>(max(r0, r1) + 0.028);
  if (c.x < bmin.x || c.x > bmax.x || c.y < bmin.y || c.y > bmax.y) {
    return empty;
  }
  let ch = sd_chain1_qbez(c, p0, p1, p2, r0, r1);
  var sh_raw = 0.0;
  if (sh_off.x != 0.0 || sh_off.y != 0.0) {
    let cs = sd_chain1_qbez(c - sh_off, p0, p1, p2, r0 * 1.12, r1 * 1.12);
    sh_raw = (1.0 - smoothstep(-0.002, 0.015, cs.d)) * 0.56;
  }
  return shade_chain_tentacle(ch, c, t, seed, layer_gain, sucker_side, sucker_freq, detail, aa, sh_raw);
}

fn comp_tent(col: vec3<f32>, th: TentHit) -> vec3<f32> {
  if (th.cov <= 0.001) {
    return col;
  }
  return mix(col, th.col, th.cov);
}

// Organic tattered dark-teal webbed sea-frill crests tucking gracefully behind the outer curled tentacles.
fn eval_gill_fins(c: vec2<f32>, t: f32, detail: f32, aa: f32) -> vec4<f32> {
  let sc = vec2<f32>(abs(c.x), c.y);
  if (sc.x < 0.14 || sc.y < -0.05 || sc.y > 0.16) {
    return vec4<f32>(0.0);
  }
  // Organic tattered dark-teal sea-frill crests curving upward & outward behind cheeks (no ruler lines!).
  let sway = sin(t * 1.12 + sc.y * 10.0) * 0.004;
  let f1 = bm_sd_taper_qbez(sc, vec2<f32>(0.165, 0.018), vec2<f32>(0.242, 0.008), vec2<f32>(0.320 + sway, 0.044), 0.024, 0.004).x;
  let f2 = bm_sd_taper_qbez(sc, vec2<f32>(0.172, 0.048), vec2<f32>(0.248, 0.044), vec2<f32>(0.326 - sway * 0.5, 0.088), 0.022, 0.005).x;
  let f3 = bm_sd_taper_qbez(sc, vec2<f32>(0.180, 0.072), vec2<f32>(0.242, 0.088), vec2<f32>(0.296 + sway * 0.7, 0.126), 0.018, 0.004).x;
  let ser = (bm_fbm4(sc * 28.0) - 0.5) * 0.014;
  let de = bm_smin_poly(bm_smin_poly(f1, f2, 0.014), f3, 0.014) + ser;
  let cov = 1.0 - smoothstep(-aa, aa, de);
  if (cov <= 0.001) {
    return vec4<f32>(0.0);
  }
  let n_fold = bm_ridge3_spatial(vec3<f32>(sc * 34.0 + vec2<f32>(sc.y * 12.0, 0.0), 0.4));
  let ray = smoothstep(0.62, 0.90, n_fold);
  let brush = bm_painterly_brush(sc * 4.8, vec2<f32>(0.88, 0.46), 14.0 * detail, 0.60);
  let edge_ink = smoothstep(-0.0028 - aa, -0.0018 + aa, de);
  let base_c = mix(JADE_DARK * 0.85, JADE_FIN * 0.86, clamp(0.28 + 0.44 * (1.0 - ray) + 0.24 * brush, 0.0, 1.0));
  let fade_bot = smoothstep(0.150, 0.070, sc.y);
  let col = mix(base_c, ABYSS_INK, max(edge_ink * 0.94, ray * 0.56));
  return vec4<f32>(col, cov * fade_bot);
}

// Fiercely sculpted carved-jade Cthulhu cranium, brow plates, diamond boss, angular glowing eyes & black beak chasm.
fn eval_jade_head(c: vec2<f32>, t: f32, detail: f32, aa: f32) -> vec4<f32> {
  let sc = vec2<f32>(abs(c.x), c.y);
  if (sc.x > 0.185 || c.y < -0.295 || c.y > 0.135) {
    return vec4<f32>(0.0);
  }
  let breathe = sin(t * 1.05) * 0.0015;

  // Balanced octopus cranium dome revealing more of the blazing golden disc above & beside temples!
  let dome_top = sd_ellipse((c - vec2<f32>(0.0, -0.166 + breathe)) * vec2<f32>(0.98, 1.00), vec2<f32>(0.098, 0.092));
  let dome_mid = sd_ellipse((c - vec2<f32>(0.0, -0.124 + breathe)) * vec2<f32>(0.94, 1.0), vec2<f32>(0.106, 0.068));
  let brow_mass = sd_quad(sc, vec2<f32>(0.0, -0.106), vec2<f32>(0.122, -0.092), vec2<f32>(0.144, -0.032), vec2<f32>(0.0, -0.010));
  let cheek = sd_quad(sc, vec2<f32>(0.012, -0.030), vec2<f32>(0.148, -0.034), vec2<f32>(0.128, 0.052), vec2<f32>(0.026, 0.088));
  let spur1 = sd_tri(sc, vec2<f32>(0.114, -0.066), vec2<f32>(0.170, -0.046), vec2<f32>(0.128, -0.016));
  let spur2 = sd_tri(sc, vec2<f32>(0.118, -0.020), vec2<f32>(0.164, 0.008), vec2<f32>(0.118, 0.034));
  let rock_wobble = (bm_fbm4(c * 14.0 + vec2<f32>(2.1, 6.7)) - 0.5) * 0.010;
  var head_d = bm_smin_poly(dome_top, dome_mid, 0.024);
  head_d = bm_smin_poly(head_d, brow_mass, 0.022);
  head_d = bm_smin_poly(head_d, cheek, 0.020);
  head_d = bm_smin_poly(head_d, spur1, 0.008);
  head_d = bm_smin_poly(head_d, spur2, 0.008);
  head_d = head_d + rock_wobble * smoothstep(0.06, -0.26, c.y);

  let cov = 1.0 - smoothstep(-aa, aa, head_d);
  if (cov <= 0.001) {
    return vec4<f32>(0.0);
  }

  let dome_w = smoothstep(-0.08, -0.17, c.y);
  let dn_x = (c.x / 0.112) * mix(0.60, 0.92, dome_w) + sign(c.x) * 0.24 * (1.0 - dome_w);
  let dn_y = ((c.y + 0.172) / 0.108) * dome_w - 0.34 * smoothstep(-0.095, -0.045, c.y) + 0.22 * smoothstep(-0.045, 0.02, c.y);
  var n_xy = vec2<f32>(dn_x * 0.88, dn_y * 0.72);
  let z_h = sqrt(max(1.0 - dot(n_xy, n_xy) * 0.48, 0.14));

  // Heavy angry V-slanted brow ridge folds casting shadow over eyes.
  let br_main = bm_sd_taper_qbez(sc, vec2<f32>(0.004, -0.046), vec2<f32>(0.046, -0.086), vec2<f32>(0.114, -0.086), 0.010, 0.006);
  let br_up = bm_sd_taper_qbez(sc, vec2<f32>(0.008, -0.072), vec2<f32>(0.050, -0.114), vec2<f32>(0.118, -0.104), 0.007, 0.004);
  let br_fold = bm_sd_taper_qbez(sc, vec2<f32>(0.022, -0.118), vec2<f32>(0.070, -0.130), vec2<f32>(0.108, -0.112), 0.004, 0.002);

  // Compact carved ornate forehead boss nestled right above the brow ridges.
  let crest_d = sd_quad(sc, vec2<f32>(0.0, -0.154), vec2<f32>(0.022, -0.134), vec2<f32>(0.008, -0.118), vec2<f32>(0.0, -0.122));
  let crest_wing = bm_sd_taper_qbez(sc, vec2<f32>(0.016, -0.134), vec2<f32>(0.052, -0.138), vec2<f32>(0.078, -0.122), 0.0024, 0.0010);
  let crest_line = ring_cov(crest_d, 0.0, 0.0016, aa * 0.7) + (1.0 - smoothstep(-aa * 0.5, 0.0018, crest_wing.x)) * 0.72;

  // Delicate etched stone suture fissures across the broad dome (NO thick stripes or polka dots!).
  let crack_f = smoothstep(0.76, 0.90, bm_ridge3_spatial(vec3<f32>(c * 19.0 + vec2<f32>(1.4, 3.8), 0.9)));
  let nasal_l = bm_sd_taper_qbez(sc, vec2<f32>(0.004, -0.048), vec2<f32>(0.018, -0.020), vec2<f32>(0.032, 0.018), 0.0024, 0.0016);
  let cheek_fold = sin((sc.y + sc.x * 0.55) * 180.0 + bm_fbm4(sc * 20.0) * 3.2) * smoothstep(-0.11, 0.02, c.y) * smoothstep(0.02, 0.13, sc.x);

  // Deep shadow recess wrapping around the eyes & lower temples.
  let eye_cav_d = sd_ellipse(rot2(sc - vec2<f32>(0.054, -0.052), 0.42) * vec2<f32>(0.84, 1.24), vec2<f32>(0.044, 0.032));
  let cav_sh = (1.0 - smoothstep(-0.004, 0.024, eye_cav_d)) * 0.96;

  let groove = clamp(
    crest_line * 0.78 +
    ring_cov(br_main.x, 0.0, 0.0022, aa * 0.7) * 0.86 +
    ring_cov(br_up.x, 0.0, 0.0018, aa * 0.7) * 0.76 +
    ring_cov(br_fold.x, 0.0, 0.0016, aa * 0.7) * 0.64 +
    crack_f * mix(0.62, 0.34, dome_w) +
    (1.0 - smoothstep(-aa * 0.5, 0.0022, nasal_l.x)) * 0.88 +
    smoothstep(0.58, 0.88, cheek_fold) * (1.0 - dome_w * 0.85) * 0.76 +
    cav_sh * 0.78,
    0.0, 0.96
  );

  let bump_n = (vec2<f32>(bm_vnoise(c * 26.0 + vec2<f32>(1.0, 0.0)), bm_vnoise(c * 26.0 + vec2<f32>(0.0, 1.0))) - 0.5) * 0.28;
  n_xy = n_xy + bump_n * mix(1.0, 0.45, dome_w);

  // Calibrated mint dome vs deeply shadowed brows & cheeks!
  let head_gain = mix(0.56, 0.98, dome_w);
  var col = shade_jade(n_xy, z_h, c, head_d, 0.0032, groove, head_gain, t, detail, aa);

  let crown_rim = smoothstep(-0.008, -0.001, head_d) * smoothstep(-0.10, -0.25, c.y);
  col = col + GOLD_DISC_HOT * (crown_rim * 0.12);

  // Fierce V-slanted deep dark sockets + sharp pale-yellow almond slit eyes!
  let eye_p = rot2(sc - vec2<f32>(0.052, -0.050), 0.42);
  let sock_d = sd_ellipse(eye_p * vec2<f32>(0.82, 1.35), vec2<f32>(0.036, 0.024));
  let sock_cov = 1.0 - smoothstep(-aa, 0.008, sock_d);
  col = mix(col, ABYSS_INK, sock_cov * 0.98);

  let eye_slit = max(sd_ellipse(eye_p - vec2<f32>(0.0, -0.0048), vec2<f32>(0.015, 0.0078)), sd_ellipse(eye_p - vec2<f32>(0.0, 0.0048), vec2<f32>(0.015, 0.0078)));
  let eye_pulse = 0.92 + 0.18 * sin(t * 1.85);
  let eye_cov = 1.0 - smoothstep(-aa * 0.85, aa * 0.85, eye_slit);
  let eye_halo = exp(-max(eye_slit, 0.0) * 185.0) * 0.28 * eye_pulse;
  let eye_grad = 1.0 - clamp(length(eye_p / vec2<f32>(0.013, 0.0034)), 0.0, 1.0);
  col = col + vec3<f32>(0.85, 0.72, 0.18) * eye_halo;
  col = mix(col, EYE_CORE * (0.76 + 0.40 * eye_grad) * eye_pulse, eye_cov);

  let mouth_d = sd_tri(sc, vec2<f32>(0.0, 0.008), vec2<f32>(0.032, 0.088), vec2<f32>(0.0, 0.102));
  let mouth_cov = 1.0 - smoothstep(-aa, 0.005, mouth_d);
  col = mix(col, ABYSS_INK, mouth_cov * 0.98);

  return vec4<f32>(col, cov);
}

// Sparse delicate bioluminescent plankton specks (kept tiny so dark teal margins stay clean).
fn eval_spores(c: vec2<f32>, t: f32) -> vec3<f32> {
  let g1 = c * 18.0 + vec2<f32>(t * 0.14, t * 0.18);
  let id1 = floor(g1);
  let f1 = fract(g1) - 0.5;
  let r1 = bm_hash22(id1 + vec2<f32>(5.3, 9.1));
  let off1 = (r1 - 0.5) * 0.65 + 0.08 * vec2<f32>(sin(t * 0.85 + r1.x * 11.0), cos(t * 1.05 + r1.y * 8.0));
  let d1 = length(f1 - off1);
  let on1 = step(0.935, r1.y);
  let tw1 = 0.35 + 0.65 * sin(t * 2.1 + r1.x * 19.0);
  let col1 = mix(vec3<f32>(0.18, 0.85, 0.68), vec3<f32>(0.96, 0.78, 0.28), step(0.58, r1.x));
  return col1 * (exp(-d1 * d1 * 520.0) * tw1 * on1 * 0.28);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let c = vec2<f32>((in.uv.x - 0.5) * asp, in.uv.y - 0.5);
  let sc = vec2<f32>(abs(c.x), c.y);
  let aa = max(1.0 / res.y, 0.0008);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  // Graceful continuous underwater undulation sway anchored at head roots (0 displacement at s=0!).
  let sw1 = vec2<f32>(sin(t * 1.15 + 0.4), cos(t * 0.92 + 1.1)) * 0.0062;
  let sw2 = vec2<f32>(cos(t * 1.32 + 2.3), sin(t * 1.04 + 0.7)) * 0.0052;
  let sw3 = vec2<f32>(sin(t * 0.98 + 3.8), cos(t * 1.24 + 2.6)) * 0.0044;
  let asym = sign(c.x) * 0.0035;

  // 0. Deep abyssal teal underwater backdrop + volumetric currents + caustic rays.
  var col = eval_abyss_bg(c, in.uv, t, detail);
  var bloom_a = 0.0;

  // 1. Delicate lower antique-gold geometric astrolabe circles & plummet finial.
  let low_g = eval_lower_filigree(c, t, detail, aa);
  if (low_g.a > 0.001) {
    col = mix(col, low_g.rgb, low_g.a);
    bloom_a = max(bloom_a, low_g.a * 0.12);
  }

  // 2. Concentric antique-gold runic halo & glowing cream-amber crown disc (masked inside mouth chasm!).
  let halo = eval_gold_halo(c, t, detail, aa);
  if (halo.a > 0.001) {
    col = mix(col, halo.rgb, halo.a);
    let hl = dot(halo.rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
    bloom_a = max(bloom_a, smoothstep(1.35, 2.20, hl) * 0.08 * halo.a);
  }
  // Occlude gold rings strictly behind the narrow beak opening so lower jaw tentacles stay bright!
  let mouth_occ = 1.0 - smoothstep(-aa, 0.010, sd_tri(sc, vec2<f32>(0.0, -0.004), vec2<f32>(0.046, 0.095), vec2<f32>(0.0, 0.106)));
  col = mix(col, ABYSS_INK, mouth_occ * 0.96);

  // 3. Organic tattered dark-teal webbed gill crests tucking behind cheeks & outer coils.
  let fins = eval_gill_fins(c, t, detail, aa);
  if (fins.a > 0.001) {
    col = mix(col, fins.rgb, fins.a);
  }

  // 4. Continuous seam-free swept temple horns & curving whisker tendrils framing the crown!
  let sh_off = vec2<f32>(0.0, 0.007);
  let horn_main = eval_t2(sc, vec2<f32>(0.095, -0.092), vec2<f32>(0.178, -0.132) + sw2 * 0.25, vec2<f32>(0.165, -0.238) + sw2 * 0.55, vec2<f32>(0.150, -0.320) + sw1 * 0.55, vec2<f32>(0.092, -0.302) + sw2 * 0.85, 0.019, 0.0032, t, 1.3, 0.78, 0.0, 0.0, detail, aa, sh_off);
  let horn_sub = eval_t1(sc, vec2<f32>(0.106, -0.068), vec2<f32>(0.188, -0.086) + sw3 * 0.3, vec2<f32>(0.204, -0.168) + sw3 * 0.65, 0.010, 0.0034, t, 3.1, 0.68, 0.0, 0.0, detail, aa, sh_off);
  let whisker = eval_t1(sc, vec2<f32>(0.120, -0.036), vec2<f32>(0.212, -0.025) + sw1 * 0.25, vec2<f32>(0.252, -0.088) + sw1 * 0.6, 0.0072, 0.0020, t, 4.7, 0.66, 0.0, 0.0, detail, aa, sh_off);

  col = col * (1.0 - horn_main.sh * 0.42);
  col = comp_tent(col, whisker);
  col = comp_tent(col, horn_sub);
  col = comp_tent(col, horn_main);

  // 5. Deep dark background tentacles tucked behind main braided coils (dense sculpted depth!).
  let tb1 = eval_t2(sc, vec2<f32>(0.090, 0.020), vec2<f32>(0.222, 0.068) + sw2 * 0.3, vec2<f32>(0.210, 0.140) + sw3 * 0.5, vec2<f32>(0.194, 0.208) + sw2 * 0.6, vec2<f32>(0.145, 0.192) + sw1 * 0.8, 0.016, 0.0042, t, 7.1, 0.44, 1.0, 14.0, detail, aa, sh_off);
  let tb2 = eval_t2(sc, vec2<f32>(0.064, 0.044), vec2<f32>(0.160, 0.135) + sw3 * 0.3, vec2<f32>(0.142, 0.220) + sw1 * 0.5, vec2<f32>(0.114, 0.285) + sw2 * 0.6, vec2<f32>(0.076, 0.246) + sw3 * 0.8, 0.015, 0.0044, t, 8.9, 0.42, -1.0, 12.0, detail, aa, sh_off);
  let tb3 = eval_t1(sc, vec2<f32>(0.052, 0.052), vec2<f32>(0.098, 0.140) + sw1 * 0.25, vec2<f32>(0.072, 0.238) + sw2 * 0.5, 0.014, 0.0050, t, 10.4, 0.40, 1.0, 11.0, detail, aa, sh_off);
  col = comp_tent(col, tb1);
  col = comp_tent(col, tb2);
  col = comp_tent(col, tb3);

  // 6. Sculpted fierce jade cranium, furrowed angry brows, diamond boss, slit eyes & wide black beak chasm.
  let head = eval_jade_head(c, t, detail, aa);
  if (head.a > 0.001) {
    col = mix(col, head.rgb, head.a);
    let eb = smoothstep(2.6, 4.8, dot(head.rgb, vec3<f32>(0.2126, 0.7152, 0.0722)));
    bloom_a = max(bloom_a, eb * 0.36 * head.a);
  }

  // 7. Continuous seam-free hero baroque coiled tentacles framing the menacing black beak chasm!
  let ta = eval_t2(sc, vec2<f32>(0.098, 0.018), vec2<f32>(0.278, 0.056) + sw1 * 0.25, vec2<f32>(0.280, 0.144) + sw1 * 0.55, vec2<f32>(0.282, 0.218) + sw2 * 0.65, vec2<f32>(0.205, 0.174) + sw1 * 0.85, 0.022, 0.0040, t, 20.1, 0.72, 1.0, 18.0, detail, aa, sh_off);
  let tb = eval_t2(sc, vec2<f32>(0.088, 0.038), vec2<f32>(0.246, 0.142) + sw2 * 0.3, vec2<f32>(0.244, 0.236) + sw2 * 0.55, vec2<f32>(0.236, 0.320) + sw3 * 0.65, vec2<f32>(0.162, 0.268) + sw2 * 0.85, 0.021, 0.0038, t, 23.3, 0.76, -1.0, 20.0, detail, aa, sh_off);
  let tc = eval_t2(sc, vec2<f32>(0.072, 0.034), vec2<f32>(0.176, 0.128) + sw3 * 0.25, vec2<f32>(0.156, 0.230) + sw1 * 0.5, vec2<f32>(0.132, 0.312) + sw2 * 0.65, vec2<f32>(0.072, 0.252) + sw1 * 0.85, 0.021, 0.0038, t, 26.2, 0.80, 1.0, 18.0, detail, aa, sh_off);
  let td = eval_t2(sc, vec2<f32>(0.042, 0.012), vec2<f32>(0.092, 0.102) + sw1 * 0.22, vec2<f32>(0.048, 0.208) + sw3 * 0.45, vec2<f32>(0.012 + asym, 0.285) + sw1 * 0.6, vec2<f32>(0.052, 0.320) + sw3 * 0.8, 0.024, 0.0042, t, 29.4, 0.96, -1.0, 16.0, detail, aa, sh_off);
  let te = eval_t1(sc, vec2<f32>(0.028, -0.006), vec2<f32>(0.056, 0.068) + asym * 0.25, vec2<f32>(0.038, 0.165) + sw2 * 0.35, 0.016, 0.0055, t, 33.7, 0.98, 0.0, 0.0, detail, aa, sh_off);

  let tent_sh = clamp(ta.sh * 0.55 + tb.sh * 0.62 + tc.sh * 0.65 + td.sh * 0.72, 0.0, 0.58);
  col = col * (1.0 - tent_sh * 0.38);

  col = comp_tent(col, tb);
  col = comp_tent(col, ta);
  col = comp_tent(col, tc);
  col = comp_tent(col, td);
  col = comp_tent(col, te);

  // 8. Tiny sparse drifting bioluminescent spores & soft foreground underwater caustic shimmer.
  col = col + eval_spores(c, t);
  let fg_caust = bm_volumetric_cloud_layer(in.uv * 1.15 + vec2<f32>(4.2, 2.1), vec2<f32>(0.50, 0.16), 0.32, 0.52, t * 0.92);
  col = col + vec3<f32>(0.0025, 0.014, 0.014) * (fg_caust.y * 0.16) * smoothstep(0.46, -0.35, c.y);

  return vec4<f32>(max(col, vec3<f32>(0.0)) * intensity, clamp(bloom_a, 0.0, 0.42));
}
