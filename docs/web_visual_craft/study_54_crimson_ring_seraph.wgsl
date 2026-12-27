// SPDX-License-Identifier: MIT
// Study 54 — Crimson Ring Seraph (hdr-stdlib v5 volumetric plasma, sculpted ink armor & serrated wings).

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

// AgX Punchy (exposure=1.04, look=1) inverted linear palette matching ref swatches.
const VOID_BG: vec3<f32> = vec3<f32>(0.0002, 0.0001, 0.0001);
const INK_BLACK: vec3<f32> = vec3<f32>(0.0012, 0.0002, 0.0002);
const CRIMSON_DEEP: vec3<f32> = vec3<f32>(0.1550, 0.0250, 0.0220);
// Tighter crimson-halo silhouette + slightly brighter scarlet punch matching ref luminance.
const CRIMSON_SHAD: vec3<f32> = vec3<f32>(0.4200, 0.0600, 0.0500);
const CRIMSON_MAIN: vec3<f32> = vec3<f32>(0.8650, 0.0850, 0.0680);
const CRIMSON_HI: vec3<f32> = vec3<f32>(1.1400, 0.1250, 0.0740);
const CRIMSON_GLOW: vec3<f32> = vec3<f32>(0.1800, 0.0330, 0.0270);
const CRIMSON_FAINT: vec3<f32> = vec3<f32>(0.0580, 0.0165, 0.0145);
const RING_RED: vec3<f32> = vec3<f32>(0.9900, 0.0780, 0.0520);
const RING_ORANGE: vec3<f32> = vec3<f32>(2.1500, 0.2950, 0.0480);
const RING_GOLD: vec3<f32> = vec3<f32>(8.2000, 0.8600, 0.0250);
const RING_CORE: vec3<f32> = vec3<f32>(17.6000, 2.9500, 0.1750);
const EYE_CORE: vec3<f32> = vec3<f32>(11.5000, 3.4000, 0.8500);

// Tightened tilted ellipse in aspect-corrected p-space (u-0.5, (v-0.5)*asp).
const HALO_C: vec2<f32> = vec2<f32>(-0.0055, -0.3510);
const HALO_AB: vec2<f32> = vec2<f32>(0.4930, 0.1895);
const HALO_TH: f32 = -0.1700;

fn uv_p(uv: vec2<f32>, asp: f32) -> vec2<f32> {
  return (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, asp);
}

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

fn sd_ellipse_2d(p: vec2<f32>, ab: vec2<f32>) -> f32 {
  let k0 = length(p / ab);
  let k1 = length(p / (ab * ab));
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

// Quadratic Bezier organic limb hull with sculpted start/mid/end radius.
fn sd_qlimb(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, r0: f32, r1: f32, r2: f32) -> f32 {
  var dmin = 1e6;
  var prev = a;
  var rp = r0;
  for (var k = 1; k <= 8; k = k + 1) {
    let s = f32(k) / 8.0;
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let rc = inv * inv * r0 + 2.0 * inv * s * r1 + s * s * r2;
    let pa = p - prev;
    let ba = curr - prev;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
    dmin = min(dmin, length(pa - ba * h) - mix(rp, rc, h));
    prev = curr;
    rp = rc;
  }
  return dmin;
}

// Solid sharp-tipped curved flight feather blade (zero wireframe outlines).
fn sd_blade_feather(p: vec2<f32>, root: vec2<f32>, tip: vec2<f32>, w_mid: f32, bend: f32) -> vec2<f32> {
  let d = tip - root;
  let len = max(length(d), 1e-4);
  let dir = d / len;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let q = p - root;
  let s = dot(q, dir) / len;
  let sc = clamp(s, 0.0, 1.0);
  let arch = bend * 4.0 * sc * (1.0 - sc);
  let across = dot(q, nrm) - arch;
  // Asymmetric sharp raptor blade: sleek straight leading edge, fuller scalloped trailing edge.
  let lead_w = w_mid * (0.34 + 0.58 * sin(bm_pow_safe(sc, 0.65) * BM_PI * 0.94));
  let trail_w = w_mid * (0.28 + 1.02 * sin(bm_pow_safe(sc, 0.56) * BM_PI * 0.96));
  let w = select(trail_w, lead_w, across >= 0.0) * (1.0 - smoothstep(0.82, 1.0, sc) * 0.94);
  let d_side = abs(across) - w;
  let d_end = max(-s, s - 1.0) * len;
  let dist = select(length(vec2<f32>(max(d_side, 0.0), max(d_end, 0.0))), max(d_side, d_end), d_side <= 0.0 && d_end <= 0.0);
  return vec2<f32>(dist, sc);
}

// Dynamic tapered calligraphy/manga ink stroke pinching cleanly to razor points at ends.
fn ink_stroke(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w0: f32, w1: f32) -> f32 {
  let res = bm_sd_taper_qbez(p, a, b, c, w0, w1);
  let taper = smoothstep(0.0, 0.09, res.y) * smoothstep(1.0, 0.89, res.y);
  let w = max(mix(w0, w1, res.y) * (0.35 + 0.85 * taper), 0.00025);
  return 1.0 - smoothstep(-0.0005, 0.0006, res.x + max(mix(w0, w1, res.y) - w, 0.0));
}

fn fill_aa(d: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(-aa, aa, d);
}

fn stroke_aa(d: f32, hw: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(hw - aa, hw + aa, abs(d));
}

fn rseg(uv: vec2<f32>, a: vec2<f32>, b: vec2<f32>, w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(w - aa, w + aa, sd_seg(uv, a, b));
}

// Blocky rectangular/stepped seraphic cyber-runes matching the reference's crisp glyph rhythm.
fn seraph_rune(uv_in: vec2<f32>, cid: f32, w: f32, aa: f32) -> f32 {
  let h0 = bm_hash21(vec2<f32>(cid, 13.1));
  let h1 = bm_hash21(vec2<f32>(cid, 29.7));
  let h2 = bm_hash21(vec2<f32>(cid, 47.3));
  let h3 = bm_hash21(vec2<f32>(cid, 71.9));
  let h4 = bm_hash21(vec2<f32>(cid, 97.5));
  var uv = uv_in;
  if (h4 > 0.50) {
    uv.x = -uv.x;
  }
  let x = 0.27 + 0.09 * h1;
  let y = 0.62;
  var g = 0.0;
  let kind = i32(floor(h0 * 8.0));
  if (kind == 0) {
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(-x, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(x, -y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(x, -y), vec2<f32>(x, 0.08), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x, 0.12), vec2<f32>(x * 0.72, 0.12), w * 0.9, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.2, y), vec2<f32>(x, y), w * 0.92, aa));
  } else if (kind == 1) {
    g = max(g, rseg(uv, vec2<f32>(-x * 0.9, -y), vec2<f32>(x * 0.9, -y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(0.0, -y), vec2<f32>(0.0, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, y), vec2<f32>(x * 0.85, y), w * 0.95, aa));
    g = max(g, rseg(uv, vec2<f32>(0.0, -0.08), vec2<f32>(x * 0.85, -0.32), w * 0.85, aa));
  } else if (kind == 2) {
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(-x, y * 0.95), w, aa));
    g = max(g, rseg(uv, vec2<f32>(x, -y * 0.9), vec2<f32>(x, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x, -0.58), vec2<f32>(x * 0.55, -0.15), w * 0.88, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.5, y * 0.82), vec2<f32>(x, y * 0.82), w * 0.9, aa));
  } else if (kind == 3) {
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, -y), vec2<f32>(x * 0.85, -y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, -y), vec2<f32>(-x * 0.85, 0.05), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, 0.05), vec2<f32>(x * 0.85, 0.05), w, aa));
    g = max(g, rseg(uv, vec2<f32>(x * 0.85, 0.05), vec2<f32>(x * 0.85, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, y), vec2<f32>(x * 0.85, y), w * 0.9, aa));
  } else if (kind == 4) {
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(x, -y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.72, -y), vec2<f32>(x * 0.88, y), w * 0.96, aa));
    g = max(g, rseg(uv, vec2<f32>(x * 0.78, -y * 0.15), vec2<f32>(-x * 0.78, y), w * 0.9, aa));
  } else if (kind == 5) {
    g = max(g, rseg(uv, vec2<f32>(-x * 0.88, -y), vec2<f32>(-x * 0.88, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.88, y * 0.25), vec2<f32>(x * 0.85, -y * 0.85), w * 0.92, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.88, -0.05), vec2<f32>(x * 0.88, y * 0.85), w * 0.9, aa));
  } else if (kind == 6) {
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(x * 0.85, -y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x, -y), vec2<f32>(-x, y), w * 0.95, aa));
    g = max(g, rseg(uv, vec2<f32>(-x, y), vec2<f32>(x * 0.85, y), w * 0.95, aa));
    g = max(g, rseg(uv, vec2<f32>(x * 0.85, -y), vec2<f32>(x * 0.85, y), w * 0.85, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.4, 0.0), vec2<f32>(x * 0.4, 0.0), w * 0.78, aa));
  } else {
    g = max(g, rseg(uv, vec2<f32>(-x * 0.85, -y), vec2<f32>(-x * 0.1, 0.0), w, aa));
    g = max(g, rseg(uv, vec2<f32>(x * 0.85, -y), vec2<f32>(x * 0.1, 0.0), w, aa));
    g = max(g, rseg(uv, vec2<f32>(0.0, 0.0), vec2<f32>(0.0, y), w, aa));
    g = max(g, rseg(uv, vec2<f32>(-x * 0.75, y), vec2<f32>(x * 0.75, y), w * 0.88, aa));
  }
  if (h3 > 0.44) {
    let sy = mix(-y * 0.58, y * 0.58, h2);
    g = max(g, rseg(uv, vec2<f32>(-x * 0.95, sy), vec2<f32>(-x * 0.48, sy), w * 0.72, aa));
  }
  return g;
}

struct HaloSample {
  col: vec3<f32>,
  cov: f32,
  bloom: f32,
  front_mask: f32,
  ed: f32,
};

fn eval_halo(p: vec2<f32>, t: f32, detail: f32, aa: f32) -> HaloSample {
  let e = rot2(p - HALO_C, -HALO_TH);
  let ed = sd_ellipse_2d(e, HALO_AB);
  // Slightly tighter front band so dark ink contrast around runes matches ref edge clarity.
  let front_mask = smoothstep(0.032, -0.024, e.y);
  let hw = mix(0.0210, 0.0340, smoothstep(0.18, -0.17, e.y));
  let v_band = ed / hw;
  let ang = atan2(e.y / HALO_AB.y, e.x / HALO_AB.x);

  let ang_scroll = ang + t * 0.34;
  let n_cells = 58.0;
  let cell_f = (ang_scroll + BM_PI) / BM_TAU * n_cells;
  let cid = floor(cell_f);
  let cell_u = fract(cell_f) - 0.5;

  let inside_band = 1.0 - smoothstep(0.84, 1.00, abs(v_band));
  let rune_w = mix(0.112, 0.138, front_mask);
  let r_aa = max(aa / hw * 1.25, 0.018);
  let g_main = seraph_rune(vec2<f32>(cell_u, v_band * 0.98), cid, rune_w, r_aa);
  let g_hi = seraph_rune(vec2<f32>(cell_u, v_band * 0.98), cid, rune_w * 0.42, r_aa * 0.80);
  let rune_fill = g_main * inside_band;
  let rune_hot = g_hi * inside_band;

  // Twin razor-crisp concentric rails framing dark fiery gaps between bright runes.
  let rail_out_1 = stroke_aa(abs(v_band) - 1.02, 0.072, max(r_aa * 0.8, 0.014));
  let rail_out_2 = stroke_aa(abs(v_band) - 1.24, 0.038, max(r_aa * 0.85, 0.016));
  let rail_core = stroke_aa(abs(v_band) - 1.02, 0.028, max(r_aa * 0.65, 0.012));

  let n_flow = bm_fbm4(vec2<f32>(ang_scroll * 7.2, v_band * 2.5) + vec2<f32>(t * 0.90, -t * 0.45));
  let surge = 0.80 + 0.28 * sin(ang * 3.0 - t * 2.5 + n_flow * 2.0) + 0.14 * sin(ang * 6.0 + t * 3.2);

  // Orbiting fiery embers with short sweeping glowing comet tails along both rails.
  var embers = 0.0;
  for (var i = 0; i < 12; i = i + 1) {
    let fi = f32(i);
    let dir = select(-1.0, 1.0, (i & 1) == 0);
    let spd = mix(0.62, 1.28, bm_hash21(vec2<f32>(fi, 3.1))) * dir;
    let ea = fi * (BM_TAU / 12.0) + t * spd;
    let side = select(-1.08, 1.08, (i % 3) != 0);
    let er = HALO_AB + vec2<f32>(side * hw * 1.08);
    let ep_e = vec2<f32>(cos(ea) * er.x, sin(ea) * er.y);
    let ep_t = vec2<f32>(cos(ea - dir * 0.16) * er.x, sin(ea - dir * 0.16) * er.y);
    let d_head = length(e - ep_e);
    let d_tail = sd_seg(e, ep_e, ep_t);
    let rad_em = mix(0.0042, 0.0085, bm_hash21(vec2<f32>(fi, 9.7)));
    let flick = 0.80 + 0.45 * sin(t * 5.4 + fi * 2.1);
    embers = embers + (exp(-bm_sq(d_head / rad_em)) + 0.42 * exp(-bm_sq(d_tail / (rad_em * 0.65)))) * flick;
  }

  // Deepen negative-space contrast inside the rune band so dark red cutouts separate the bright glyphs.
  let band_bed = exp(-bm_pow_safe(abs(v_band) * 1.04, 2.55)) * (0.26 + 0.18 * n_flow);
  let tight_aura = exp(-abs(ed) * 38.0) * (0.50 + 0.25 * surge);
  let wide_aura = exp(-abs(ed) * 12.5) * (0.25 + 0.12 * n_flow);

  let depth_gain = mix(0.60, 1.06, front_mask);
  let mid_val = clamp((rune_fill * 0.98 + rail_out_1 * 0.88 + rail_out_2 * 0.46 + embers * 0.62) * surge * depth_gain, 0.0, 1.6);
  let hot_val = clamp((rune_hot * 1.22 + rail_core * 0.98 + embers * 0.92) * surge * depth_gain, 0.0, 1.8);

  var col = CRIMSON_FAINT * wide_aura * (0.78 + 0.38 * surge);
  col = col + RING_RED * (tight_aura * 0.44 + band_bed * 0.35) * depth_gain;
  col = col + RING_ORANGE * (band_bed * 0.34 + mid_val * 0.48) * depth_gain;
  col = col + RING_GOLD * clamp(mid_val * 0.86 - 0.12, 0.0, 1.45);
  col = col + RING_CORE * clamp(hot_val * 0.82 - 0.15, 0.0, 1.55);

  let gr = bm_charcoal_grain(e * 2.5 + vec2<f32>(t * 0.06, 0.0), clamp(mid_val * 0.55 + band_bed * 0.35, 0.0, 1.0), 80.0 * detail);
  col = col * (0.92 + 0.16 * gr);

  // Dark translucent bedding inside the band occludes bright red wings slightly right behind front glyphs.
  let cov = clamp(max(rune_fill * 0.98, max(rail_out_1 * 0.92, rail_out_2 * 0.52)) + band_bed * 0.52 + embers * 0.55, 0.0, 1.0);
  let bloom = clamp(band_bed * 0.48 + mid_val * 0.92 + hot_val * 0.90 + embers * 0.92 + tight_aura * 0.32, 0.0, 1.0);

  var res_h: HaloSample;
  res_h.col = col;
  res_h.cov = cov;
  res_h.bloom = bloom;
  res_h.front_mask = front_mask;
  res_h.ed = ed;
  return res_h;
}

struct WingSample {
  d: f32,
  ink: f32,
  shade: f32,
};

// Curved overlapping rounded-tip bird plume SDF returning (dist, s, v_norm in [-1,1]).
fn sd_plume(p: vec2<f32>, root: vec2<f32>, tip: vec2<f32>, w_mid: f32, bend: f32) -> vec3<f32> {
  let d = tip - root;
  let len = max(length(d), 1e-4);
  let dir = d / len;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let q = p - root;
  let s = dot(q, dir) / len;
  let sc = clamp(s, 0.0, 1.0);
  let arch = bend * 4.0 * sc * (1.0 - sc);
  let across = dot(q, nrm) - arch;
  // Full rounded scalloped plume curving gracefully to a soft raptor point (no saw-tooth edge).
  let bell = sin(bm_pow_safe(sc, 0.58) * BM_PI * 0.99);
  let lead_w = w_mid * (0.48 + 0.54 * bell) * (1.0 - smoothstep(0.86, 1.0, sc) * 0.72);
  let trail_w = w_mid * (0.44 + 0.86 * bell) * (1.0 - smoothstep(0.84, 1.0, sc) * 0.78);
  let w = max(select(trail_w, lead_w, across >= 0.0), 0.002);
  let d_side = abs(across) - w;
  let d_end = max(-s, s - 1.0) * len;
  let dist = select(length(vec2<f32>(max(d_side, 0.0), max(d_end, 0.0))), max(d_side, d_end), d_side <= 0.0 && d_end <= 0.0);
  return vec3<f32>(dist, sc, clamp(across / w, -1.0, 1.0));
}

fn eval_plume_layer(
  p: vec2<f32>,
  ra: vec2<f32>,
  tb: vec2<f32>,
  w_mid: f32,
  bend: f32,
  detail: f32,
  acc_d: f32,
  acc_sh: f32,
  acc_oc: f32
) -> vec3<f32> {
  let pl = sd_plume(p, ra, tb, w_mid, bend);
  let dir = normalize(tb - ra);
  let local_uv = vec2<f32>(pl.y * 2.4, pl.z * 0.95);
  let vane = bm_painterly_brush(local_uv * 2.0, vec2<f32>(1.0, 0.14), 12.0 * detail, 0.52);
  let barb = 0.5 + 0.5 * sin((pl.y * 34.0 - abs(pl.z) * 5.2) + vane * 1.4);
  // 3D pillow dome across feather width with sunlit upper vane & subtle darker trailing overlap.
  let dome = sqrt(max(1.0 - pl.z * pl.z * 0.72, 0.08));
  let rim = smoothstep(0.45, 0.95, pl.z) * 0.16;
  let f_sh = clamp(0.42 + 0.40 * dome + 0.12 * pl.y + rim + (vane - 0.5) * 0.10 - (1.0 - barb) * 0.08, 0.24, 1.0);
  // Soft overlap shadow cast onto the lower tier underneath this plume edge.
  let cast_sh = exp(-max(pl.x, 0.0) * 115.0) * 0.44 * smoothstep(0.05, 0.45, pl.y);
  let edge_ink = (1.0 - smoothstep(0.0, 0.0028, abs(pl.x))) * smoothstep(0.20, 0.85, pl.y) * 0.52 * select(0.0, 1.0, acc_d < 0.015);
  let win = pl.x < acc_d;
  let nd = select(bm_smin_poly(acc_d, pl.x, 0.0025), pl.x, win);
  let nsh = select(mix(acc_sh, acc_sh * (1.0 - cast_sh), 0.82), f_sh, win);
  let noc = max(acc_oc * select(1.0, 0.45, win), edge_ink + (1.0 - dome) * 0.12 * select(0.0, 1.0, win) + (1.0 - dir.x * 0.0) * 0.0);
  return vec3<f32>(nd, nsh, clamp(noc, 0.0, 1.0));
}

// Layered scalloped crimson bird-of-prey plumes with true tier-over-tier depth shading.
fn eval_wing_left(p_in: vec2<f32>, asp: f32, t: f32, detail: f32) -> WingSample {
  let root = uv_p(vec2<f32>(0.455, 0.365), asp);
  let flap = 0.017 * sin(t * 1.45 - 0.5);
  let p = root + rot2(p_in - root, flap);

  let fan_mass = sd_quad(
    p,
    uv_p(vec2<f32>(0.015, -0.065), asp),
    uv_p(vec2<f32>(0.425, 0.228), asp),
    uv_p(vec2<f32>(0.478, 0.422), asp),
    uv_p(vec2<f32>(0.215, 0.360), asp)
  );
  var st = vec3<f32>(fan_mass, 0.62, 0.0);

  // Tier 1: sweeping curved primary flight feathers shooting smoothly off top-left.
  let prim_r = array<vec2<f32>, 8>(
    vec2<f32>(0.340, 0.245), vec2<f32>(0.320, 0.258), vec2<f32>(0.315, 0.282), vec2<f32>(0.325, 0.308),
    vec2<f32>(0.348, 0.336), vec2<f32>(0.372, 0.360), vec2<f32>(0.396, 0.382), vec2<f32>(0.422, 0.396)
  );
  let prim_t = array<vec2<f32>, 8>(
    vec2<f32>(0.022, -0.075), vec2<f32>(-0.048, 0.008), vec2<f32>(-0.022, 0.084), vec2<f32>(0.046, 0.150),
    vec2<f32>(0.116, 0.216), vec2<f32>(0.168, 0.284), vec2<f32>(0.194, 0.344), vec2<f32>(0.224, 0.394)
  );
  let prim_w = array<f32, 8>(0.046, 0.044, 0.040, 0.036, 0.034, 0.032, 0.030, 0.027);
  for (var i = 0; i < 8; i = i + 1) {
    let fi = f32(i);
    let sway = vec2<f32>(0.0, 0.003 * sin(t * 2.0 + fi * 0.65));
    st = eval_plume_layer(p, uv_p(prim_r[i], asp), uv_p(prim_t[i], asp) + sway, prim_w[i], 0.007 + 0.003 * sin(fi * 1.1), detail, st.x, st.y, st.z);
  }

  // Tier 2: rounded overlapping secondary plumes scalloping softly along the outer lower edge.
  let sec_r = array<vec2<f32>, 9>(
    vec2<f32>(0.342, 0.308), vec2<f32>(0.354, 0.330), vec2<f32>(0.368, 0.350), vec2<f32>(0.382, 0.368),
    vec2<f32>(0.396, 0.382), vec2<f32>(0.412, 0.392), vec2<f32>(0.428, 0.398), vec2<f32>(0.350, 0.235),
    vec2<f32>(0.392, 0.252)
  );
  let sec_t = array<vec2<f32>, 9>(
    vec2<f32>(0.184, 0.312), vec2<f32>(0.200, 0.356), vec2<f32>(0.230, 0.396), vec2<f32>(0.262, 0.422),
    vec2<f32>(0.298, 0.438), vec2<f32>(0.336, 0.448), vec2<f32>(0.376, 0.452), vec2<f32>(0.168, 0.148),
    vec2<f32>(0.230, 0.100)
  );
  for (var i = 0; i < 9; i = i + 1) {
    st = eval_plume_layer(p, uv_p(sec_r[i], asp), uv_p(sec_t[i], asp), 0.026, 0.006, detail, st.x, st.y, st.z);
  }

  // Tier 3: inner rounded covert plumes hugging the shoulder curve with soft layered shadows.
  let cov_r = array<vec2<f32>, 5>(
    vec2<f32>(0.420, 0.315), vec2<f32>(0.425, 0.342), vec2<f32>(0.432, 0.365), vec2<f32>(0.438, 0.382), vec2<f32>(0.442, 0.395)
  );
  let cov_t = array<vec2<f32>, 5>(
    vec2<f32>(0.304, 0.282), vec2<f32>(0.302, 0.332), vec2<f32>(0.320, 0.374), vec2<f32>(0.348, 0.402), vec2<f32>(0.384, 0.416)
  );
  for (var i = 0; i < 5; i = i + 1) {
    st = eval_plume_layer(p, uv_p(cov_r[i], asp), uv_p(cov_t[i], asp), 0.024, 0.005, detail, st.x, st.y, st.z);
  }

  // Soft volumetric feather drapery ripple + delicate brush sheen (zero harsh sharpie slashes).
  let rel = p - root;
  let ang = atan2(rel.y, rel.x);
  let fold_n = bm_cloth_fold_normal(rel * 1.35, normalize(vec2<f32>(-0.78, -0.62)), 10.0 * detail, 1.15, t * 0.55);
  let brush = bm_painterly_brush(rel * 2.1, normalize(vec2<f32>(cos(ang), sin(ang))), 15.0 * detail, 0.62);
  let inner_mask = smoothstep(0.001, -0.007, st.x);
  let shade = clamp(st.y + fold_n.x * 0.16 + fold_n.y * 0.10 + (brush - 0.5) * 0.10, 0.26, 1.0);
  let ink = clamp(st.z * inner_mask * 0.85, 0.0, 0.72);

  var ws: WingSample;
  ws.d = st.x;
  ws.ink = ink;
  ws.shade = shade;
  return ws;
}

// Layered scalloped crimson plumes rising smoothly behind the seraph's armored helm.
fn eval_wing_right(p_in: vec2<f32>, asp: f32, t: f32, detail: f32) -> WingSample {
  let root = uv_p(vec2<f32>(0.518, 0.335), asp);
  let flap = -0.015 * sin(t * 1.45 - 0.3);
  let p = root + rot2(p_in - root, flap);

  let core = sd_quad(
    p,
    uv_p(vec2<f32>(0.478, 0.008), asp),
    uv_p(vec2<f32>(0.506, 0.008), asp),
    uv_p(vec2<f32>(0.556, 0.342), asp),
    uv_p(vec2<f32>(0.482, 0.342), asp)
  );
  var st = vec3<f32>(core, 0.66, 0.0);

  let rr = array<vec2<f32>, 6>(
    vec2<f32>(0.516, 0.336), vec2<f32>(0.498, 0.300), vec2<f32>(0.528, 0.306),
    vec2<f32>(0.490, 0.246), vec2<f32>(0.532, 0.228), vec2<f32>(0.512, 0.278)
  );
  let rt = array<vec2<f32>, 6>(
    vec2<f32>(0.486, -0.055), vec2<f32>(0.454, 0.044), vec2<f32>(0.514, -0.010),
    vec2<f32>(0.470, 0.122), vec2<f32>(0.546, 0.130), vec2<f32>(0.518, 0.175)
  );
  let rw = array<f32, 6>(0.028, 0.024, 0.024, 0.024, 0.023, 0.022);
  for (var i = 0; i < 6; i = i + 1) {
    let fi = f32(i);
    let sway = vec2<f32>(0.002 * sin(t * 2.0 + fi * 1.1), 0.0);
    st = eval_plume_layer(p, uv_p(rr[i], asp), uv_p(rt[i], asp) + sway, rw[i], 0.005, detail, st.x, st.y, st.z);
  }
  let rel = p - root;
  let fold_n = bm_cloth_fold_normal(rel * 1.7, vec2<f32>(-0.16, -0.98), 14.0 * detail, 1.10, -t * 0.48);
  let brush = bm_painterly_brush(rel * 2.2, vec2<f32>(-0.16, -0.98), 15.0 * detail, 0.62);
  let inner_mask = smoothstep(0.001, -0.006, st.x);
  let shade = clamp(st.y + fold_n.x * 0.14 + (brush - 0.5) * 0.10, 0.30, 1.0);

  var ws: WingSample;
  ws.d = st.x;
  ws.ink = clamp(st.z * inner_mask * 0.80, 0.0, 0.68);
  ws.shade = shade;
  return ws;
}

// Fast geometry-only silhouette SDF for finite-difference 3D inflated surface normals.
fn eval_seraph_d(p: vec2<f32>, asp: f32) -> f32 {
  let skull = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.544, 0.306), asp), -0.22), vec2<f32>(0.044, 0.027));
  let visor = sd_qlimb(p, uv_p(vec2<f32>(0.550, 0.306), asp), uv_p(vec2<f32>(0.580, 0.312), asp), uv_p(vec2<f32>(0.600, 0.321), asp), 0.020, 0.016, 0.0085);
  let chin = sd_qlimb(p, uv_p(vec2<f32>(0.544, 0.328), asp), uv_p(vec2<f32>(0.572, 0.333), asp), uv_p(vec2<f32>(0.594, 0.326), asp), 0.014, 0.011, 0.0065);
  let fin1 = sd_qlimb(p, uv_p(vec2<f32>(0.534, 0.292), asp), uv_p(vec2<f32>(0.490, 0.282), asp), uv_p(vec2<f32>(0.444, 0.284), asp), 0.011, 0.0065, 0.0014);
  let fin2 = sd_qlimb(p, uv_p(vec2<f32>(0.526, 0.304), asp), uv_p(vec2<f32>(0.478, 0.305), asp), uv_p(vec2<f32>(0.436, 0.310), asp), 0.010, 0.0055, 0.0014);
  let fin3 = sd_qlimb(p, uv_p(vec2<f32>(0.522, 0.318), asp), uv_p(vec2<f32>(0.484, 0.326), asp), uv_p(vec2<f32>(0.454, 0.336), asp), 0.0085, 0.0048, 0.0014);
  var d = min(bm_smin_poly(bm_smin_poly(skull, visor, 0.008), chin, 0.007), min(fin1, min(fin2, fin3)));

  let neck = sd_qlimb(p, uv_p(vec2<f32>(0.542, 0.330), asp), uv_p(vec2<f32>(0.546, 0.358), asp), uv_p(vec2<f32>(0.558, 0.388), asp), 0.025, 0.029, 0.038);
  let chest = sd_qlimb(p, uv_p(vec2<f32>(0.548, 0.394), asp), uv_p(vec2<f32>(0.586, 0.432), asp), uv_p(vec2<f32>(0.576, 0.488), asp), 0.062, 0.075, 0.056);
  let pec = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.596, 0.432), asp), -0.34), vec2<f32>(0.058, 0.040));
  let waist = sd_qlimb(p, uv_p(vec2<f32>(0.574, 0.486), asp), uv_p(vec2<f32>(0.562, 0.522), asp), uv_p(vec2<f32>(0.556, 0.562), asp), 0.052, 0.046, 0.056);
  let pelvis = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.558, 0.580), asp), 0.16), vec2<f32>(0.072, 0.052));
  let hip_l = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.522, 0.592), asp), 0.32), vec2<f32>(0.046, 0.058));
  d = bm_smin_poly(d, neck, 0.007);
  d = bm_smin_poly(d, bm_smin_poly(bm_smin_poly(chest, pec, 0.014), waist, 0.018), 0.008);
  d = bm_smin_poly(d, bm_smin_poly(pelvis, hip_l, 0.018), 0.016);

  let sh_dome = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.474, 0.398), asp), 0.40), vec2<f32>(0.066, 0.045));
  let sh_lip = sd_qlimb(p, uv_p(vec2<f32>(0.416, 0.414), asp), uv_p(vec2<f32>(0.464, 0.436), asp), uv_p(vec2<f32>(0.528, 0.422), asp), 0.015, 0.022, 0.014);
  d = bm_smin_poly(d, bm_smin_poly(sh_dome, sh_lip, 0.009), 0.007);

  let r_upper = sd_qlimb(p, uv_p(vec2<f32>(0.450, 0.432), asp), uv_p(vec2<f32>(0.418, 0.470), asp), uv_p(vec2<f32>(0.392, 0.508), asp), 0.026, 0.022, 0.017);
  let r_fore = sd_qlimb(p, uv_p(vec2<f32>(0.392, 0.508), asp), uv_p(vec2<f32>(0.372, 0.542), asp), uv_p(vec2<f32>(0.360, 0.570), asp), 0.020, 0.018, 0.012);
  let r_palm = sd_qlimb(p, uv_p(vec2<f32>(0.360, 0.570), asp), uv_p(vec2<f32>(0.354, 0.588), asp), uv_p(vec2<f32>(0.364, 0.600), asp), 0.011, 0.013, 0.009);
  let r_c1 = sd_qlimb(p, uv_p(vec2<f32>(0.348, 0.584), asp), uv_p(vec2<f32>(0.338, 0.598), asp), uv_p(vec2<f32>(0.350, 0.610), asp), 0.0044, 0.0032, 0.0014);
  let r_c2 = sd_qlimb(p, uv_p(vec2<f32>(0.358, 0.592), asp), uv_p(vec2<f32>(0.354, 0.606), asp), uv_p(vec2<f32>(0.368, 0.614), asp), 0.0044, 0.0032, 0.0014);
  let r_c3 = sd_qlimb(p, uv_p(vec2<f32>(0.369, 0.592), asp), uv_p(vec2<f32>(0.378, 0.602), asp), uv_p(vec2<f32>(0.384, 0.608), asp), 0.0040, 0.0030, 0.0014);
  d = min(d, min(bm_smin_poly(bm_smin_poly(r_upper, r_fore, 0.007), r_palm, 0.005), min(r_c1, min(r_c2, r_c3))));

  let l_upper = sd_qlimb(p, uv_p(vec2<f32>(0.618, 0.422), asp), uv_p(vec2<f32>(0.654, 0.446), asp), uv_p(vec2<f32>(0.692, 0.454), asp), 0.023, 0.018, 0.014);
  let l_fore = sd_qlimb(p, uv_p(vec2<f32>(0.692, 0.454), asp), uv_p(vec2<f32>(0.748, 0.452), asp), uv_p(vec2<f32>(0.808, 0.446), asp), 0.016, 0.014, 0.009);
  let l_palm = sd_qlimb(p, uv_p(vec2<f32>(0.808, 0.446), asp), uv_p(vec2<f32>(0.836, 0.450), asp), uv_p(vec2<f32>(0.858, 0.444), asp), 0.009, 0.011, 0.007);
  let l_th = sd_qlimb(p, uv_p(vec2<f32>(0.822, 0.442), asp), uv_p(vec2<f32>(0.836, 0.428), asp), uv_p(vec2<f32>(0.854, 0.422), asp), 0.0044, 0.0032, 0.0014);
  let l_f1 = sd_qlimb(p, uv_p(vec2<f32>(0.850, 0.442), asp), uv_p(vec2<f32>(0.874, 0.430), asp), uv_p(vec2<f32>(0.892, 0.420), asp), 0.0038, 0.0028, 0.0012);
  let l_f2 = sd_qlimb(p, uv_p(vec2<f32>(0.856, 0.446), asp), uv_p(vec2<f32>(0.884, 0.440), asp), uv_p(vec2<f32>(0.904, 0.432), asp), 0.0038, 0.0028, 0.0012);
  let l_f3 = sd_qlimb(p, uv_p(vec2<f32>(0.854, 0.452), asp), uv_p(vec2<f32>(0.878, 0.452), asp), uv_p(vec2<f32>(0.896, 0.444), asp), 0.0035, 0.0025, 0.0012);
  d = bm_smin_poly(d, min(bm_smin_poly(bm_smin_poly(l_upper, l_fore, 0.007), l_palm, 0.004), min(min(l_f1, l_f2), min(l_f3, l_th))), 0.006);

  let thigh_l = sd_qlimb(p, uv_p(vec2<f32>(0.526, 0.580), asp), uv_p(vec2<f32>(0.502, 0.658), asp), uv_p(vec2<f32>(0.478, 0.734), asp), 0.046, 0.042, 0.022);
  let thigh_r = sd_qlimb(p, uv_p(vec2<f32>(0.590, 0.582), asp), uv_p(vec2<f32>(0.576, 0.658), asp), uv_p(vec2<f32>(0.538, 0.732), asp), 0.036, 0.030, 0.018);
  let kp_l = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.480, 0.742), asp), 0.34), vec2<f32>(0.021, 0.026));
  let kp_r = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.532, 0.736), asp), 0.34), vec2<f32>(0.017, 0.022));
  let calf_l = sd_qlimb(p, uv_p(vec2<f32>(0.474, 0.752), asp), uv_p(vec2<f32>(0.440, 0.824), asp), uv_p(vec2<f32>(0.416, 0.922), asp), 0.026, 0.025, 0.013);
  let calf_r = sd_qlimb(p, uv_p(vec2<f32>(0.520, 0.746), asp), uv_p(vec2<f32>(0.478, 0.816), asp), uv_p(vec2<f32>(0.440, 0.898), asp), 0.019, 0.017, 0.010);
  let heel_spur = sd_qlimb(p, uv_p(vec2<f32>(0.408, 0.916), asp), uv_p(vec2<f32>(0.402, 0.854), asp), uv_p(vec2<f32>(0.394, 0.794), asp), 0.011, 0.008, 0.0022);
  let toe_blade = sd_qlimb(p, uv_p(vec2<f32>(0.416, 0.914), asp), uv_p(vec2<f32>(0.412, 0.952), asp), uv_p(vec2<f32>(0.410, 0.988), asp), 0.017, 0.011, 0.003);
  d = bm_smin_poly(d, min(thigh_l, thigh_r), 0.010);
  d = bm_smin_poly(d, min(bm_smin_poly(calf_l, kp_l, 0.006), bm_smin_poly(calf_r, kp_r, 0.006)), 0.005);
  d = min(d, min(heel_spur, toe_blade));
  return d;
}

struct BodySample {
  d: f32,
  ink: f32,
  sh: f32,
  dome_hi: f32,
  eye: f32,
};

// High-craft sculpted armored seraph: smooth visor helm, curved plate bevels, rounded knee greaves & 3D shading hooks.
fn eval_seraph_body(p: vec2<f32>, asp: f32, t: f32, detail: f32) -> BodySample {
  let d = eval_seraph_d(p, asp);
  var ink = 0.0;
  var sh = 0.0;
  var dome_hi = 0.0;
  let bm = fill_aa(d, 0.0014);

  // --- Armored Seraph Visor Helm (smooth brow ridge, upturned armored muzzle, swept curved fins, jaw shadow) ---
  let helm_mask = fill_aa(sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.548, 0.312), asp), -0.22), vec2<f32>(0.078, 0.044)), 0.003) * bm;
  // Curved brow ridge shadow & sleek visor band (not a flat bird-beak!).
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.478, 0.294), asp), uv_p(vec2<f32>(0.534, 0.298), asp), uv_p(vec2<f32>(0.588, 0.310), asp), 0.0020, 0.0006) * helm_mask * 0.85);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.536, 0.326), asp), uv_p(vec2<f32>(0.568, 0.329), asp), uv_p(vec2<f32>(0.594, 0.322), asp), 0.0020, 0.0006) * helm_mask * 0.80);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.464, 0.312), asp), uv_p(vec2<f32>(0.514, 0.314), asp), uv_p(vec2<f32>(0.544, 0.324), asp), 0.0016, 0.0005) * helm_mask * 0.72);
  let visor_recess = sd_qlimb(p, uv_p(vec2<f32>(0.548, 0.308), asp), uv_p(vec2<f32>(0.568, 0.311), asp), uv_p(vec2<f32>(0.586, 0.314), asp), 0.0046, 0.0044, 0.0024);
  sh = max(sh, fill_aa(visor_recess, 0.0025) * 0.75 * bm);
  let jaw_sh = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.540, 0.342), asp), -0.18), vec2<f32>(0.028, 0.016));
  sh = max(sh, fill_aa(jaw_sh, 0.010) * 0.58 * bm);
  let helm_hi = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.546, 0.292), asp), -0.24), vec2<f32>(0.032, 0.012));
  dome_hi = max(dome_hi, fill_aa(helm_hi, 0.009) * 0.72 * bm);

  let eye_d = sd_seg(p, uv_p(vec2<f32>(0.560, 0.309), asp), uv_p(vec2<f32>(0.576, 0.312), asp));
  let eye_pulse = 0.80 + 0.28 * sin(t * 2.8);
  let eye = exp(-bm_sq(eye_d / 0.0018)) * eye_pulse * bm;

  // --- Sculpted Armored Neck with smooth curved gorget tendons (dark under-jaw falloff) ---
  let neck_m = fill_aa(sd_qlimb(p, uv_p(vec2<f32>(0.542, 0.330), asp), uv_p(vec2<f32>(0.546, 0.358), asp), uv_p(vec2<f32>(0.558, 0.388), asp), 0.025, 0.029, 0.038), 0.0014);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.520, 0.342), asp), uv_p(vec2<f32>(0.520, 0.365), asp), uv_p(vec2<f32>(0.528, 0.386), asp), 0.0020, 0.0005) * neck_m * 0.74);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.536, 0.342), asp), uv_p(vec2<f32>(0.538, 0.366), asp), uv_p(vec2<f32>(0.548, 0.386), asp), 0.0016, 0.0005) * neck_m * 0.68);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.556, 0.344), asp), uv_p(vec2<f32>(0.562, 0.368), asp), uv_p(vec2<f32>(0.576, 0.386), asp), 0.0018, 0.0005) * neck_m * 0.68);
  sh = max(sh, fill_aa(sd_ellipse_2d(p - uv_p(vec2<f32>(0.528, 0.362), asp), vec2<f32>(0.020, 0.028)), 0.012) * 0.48 * neck_m);

  // --- Curved Torso / Rib / Pelvis Armor Plates (soft beveled curves, NO harsh chest cross-lines!) ---
  let torso_m = fill_aa(sd_qlimb(p, uv_p(vec2<f32>(0.554, 0.392), asp), uv_p(vec2<f32>(0.574, 0.490), asp), uv_p(vec2<f32>(0.556, 0.592), asp), 0.070, 0.064, 0.078), 0.004) * bm;
  // Curved collarbone gorget & rounded pectoral underside bevel.
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.520, 0.396), asp), uv_p(vec2<f32>(0.568, 0.418), asp), uv_p(vec2<f32>(0.620, 0.428), asp), 0.0020, 0.0005) * torso_m * 0.72);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.542, 0.442), asp), uv_p(vec2<f32>(0.586, 0.460), asp), uv_p(vec2<f32>(0.624, 0.456), asp), 0.0024, 0.0006) * torso_m * 0.80);
  // Subtle rounded rib/abdomen interlocking armor arcs (curved smoothly around cylinder!).
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.530, 0.474), asp), uv_p(vec2<f32>(0.564, 0.492), asp), uv_p(vec2<f32>(0.606, 0.490), asp), 0.0017, 0.0004) * torso_m * 0.62);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.532, 0.504), asp), uv_p(vec2<f32>(0.564, 0.520), asp), uv_p(vec2<f32>(0.598, 0.518), asp), 0.0016, 0.0004) * torso_m * 0.58);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.534, 0.532), asp), uv_p(vec2<f32>(0.564, 0.544), asp), uv_p(vec2<f32>(0.594, 0.542), asp), 0.0016, 0.0004) * torso_m * 0.56);
  // Swept curved sternum highlight & oblique side-torso shadow contour.
  let pec_hi = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.594, 0.426), asp), -0.32), vec2<f32>(0.036, 0.022));
  dome_hi = max(dome_hi, fill_aa(pec_hi, 0.016) * 0.68 * torso_m);
  let ab_hi = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.586, 0.502), asp), 0.14), vec2<f32>(0.022, 0.038));
  dome_hi = max(dome_hi, fill_aa(ab_hi, 0.016) * 0.42 * torso_m);
  let waist_sh = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.522, 0.504), asp), -0.10), vec2<f32>(0.026, 0.068));
  sh = max(sh, fill_aa(waist_sh, 0.018) * 0.58 * torso_m);
  // Curved iliac hip armor contour sweeping smoothly from outer flank down toward groin.
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.510, 0.548), asp), uv_p(vec2<f32>(0.546, 0.584), asp), uv_p(vec2<f32>(0.566, 0.626), asp), 0.0024, 0.0007) * torso_m * 0.80);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.620, 0.550), asp), uv_p(vec2<f32>(0.594, 0.586), asp), uv_p(vec2<f32>(0.578, 0.628), asp), 0.0022, 0.0006) * torso_m * 0.78);
  let groin_sh = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.572, 0.606), asp), 0.08), vec2<f32>(0.014, 0.026));
  sh = max(sh, fill_aa(groin_sh, 0.012) * 0.56 * torso_m);

  // --- Layered Curved Shoulder Pauldron Dome (soft crescent cast shadow, zero dangling fringe!) ---
  let pm = fill_aa(bm_smin_poly(
    sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.474, 0.398), asp), 0.40), vec2<f32>(0.066, 0.045)),
    sd_qlimb(p, uv_p(vec2<f32>(0.416, 0.414), asp), uv_p(vec2<f32>(0.464, 0.436), asp), uv_p(vec2<f32>(0.528, 0.422), asp), 0.015, 0.022, 0.014),
    0.009
  ), 0.0014);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.422, 0.418), asp), uv_p(vec2<f32>(0.472, 0.438), asp), uv_p(vec2<f32>(0.524, 0.420), asp), 0.0026, 0.0007) * pm * 0.85);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.466, 0.362), asp), uv_p(vec2<f32>(0.474, 0.396), asp), uv_p(vec2<f32>(0.492, 0.424), asp), 0.0018, 0.0005) * pm * 0.68);
  let paul_hi = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.482, 0.380), asp), 0.38), vec2<f32>(0.040, 0.018));
  dome_hi = max(dome_hi, fill_aa(paul_hi, 0.012) * 0.78 * pm);
  let paul_sh = sd_qlimb(p, uv_p(vec2<f32>(0.426, 0.432), asp), uv_p(vec2<f32>(0.468, 0.448), asp), uv_p(vec2<f32>(0.506, 0.434), asp), 0.012, 0.016, 0.010);
  sh = max(sh, fill_aa(paul_sh, 0.012) * 0.62 * bm);

  // --- Right Arm (curved muscular contour + subtle elbow cuff bevel) ---
  let r_arm_m = fill_aa(sd_qlimb(p, uv_p(vec2<f32>(0.448, 0.432), asp), uv_p(vec2<f32>(0.402, 0.504), asp), uv_p(vec2<f32>(0.360, 0.594), asp), 0.032, 0.026, 0.022), 0.003) * bm;
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.380, 0.502), asp), uv_p(vec2<f32>(0.396, 0.512), asp), uv_p(vec2<f32>(0.410, 0.506), asp), 0.0020, 0.0005) * r_arm_m * 0.76);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.422, 0.450), asp), uv_p(vec2<f32>(0.406, 0.480), asp), uv_p(vec2<f32>(0.394, 0.504), asp), 0.0015, 0.0004) * r_arm_m * 0.60);
  sh = max(sh, fill_aa(sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.398, 0.508), asp), 0.55), vec2<f32>(0.016, 0.010)), 0.008) * 0.48 * r_arm_m);

  // --- Left Arm (graceful outstretched curve + subtle joint cuff) ---
  let l_arm_m = fill_aa(sd_qlimb(p, uv_p(vec2<f32>(0.620, 0.424), asp), uv_p(vec2<f32>(0.692, 0.454), asp), uv_p(vec2<f32>(0.858, 0.446), asp), 0.026, 0.022, 0.020), 0.003) * bm;
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.684, 0.442), asp), uv_p(vec2<f32>(0.692, 0.456), asp), uv_p(vec2<f32>(0.688, 0.468), asp), 0.0018, 0.0005) * l_arm_m * 0.70);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.798, 0.438), asp), uv_p(vec2<f32>(0.806, 0.450), asp), uv_p(vec2<f32>(0.802, 0.462), asp), 0.0016, 0.0004) * l_arm_m * 0.66);

  // --- Sculpted Rounded Thighs (lush 3D thigh curve + soft inner overlap shadow) ---
  let thigh_l = sd_qlimb(p, uv_p(vec2<f32>(0.526, 0.580), asp), uv_p(vec2<f32>(0.502, 0.658), asp), uv_p(vec2<f32>(0.478, 0.734), asp), 0.046, 0.042, 0.022);
  let thigh_r = sd_qlimb(p, uv_p(vec2<f32>(0.590, 0.582), asp), uv_p(vec2<f32>(0.576, 0.658), asp), uv_p(vec2<f32>(0.538, 0.732), asp), 0.036, 0.030, 0.018);
  let thm_l = fill_aa(thigh_l, 0.0014);
  let thm_r = fill_aa(thigh_r, 0.0014);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.562, 0.596), asp), uv_p(vec2<f32>(0.542, 0.666), asp), uv_p(vec2<f32>(0.512, 0.734), asp), 0.0030, 0.0010) * max(thm_l, thm_r) * 0.85);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.512, 0.606), asp), uv_p(vec2<f32>(0.494, 0.666), asp), uv_p(vec2<f32>(0.476, 0.722), asp), 0.0016, 0.0004) * thm_l * 0.52);
  sh = max(sh, thm_r * (1.0 - thm_l) * 0.42);
  let thigh_hi = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.494, 0.648), asp), 0.28), vec2<f32>(0.016, 0.056));
  dome_hi = max(dome_hi, fill_aa(thigh_hi, 0.015) * 0.68 * thm_l);

  // --- Articulated ROUNDED Knee Greaves (patella domes inside soft curved hinge collars, ZERO black triangles!) ---
  let k_collar_l = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.480, 0.742), asp), 0.34), vec2<f32>(0.028, 0.032));
  let kp_l = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.478, 0.740), asp), 0.34), vec2<f32>(0.016, 0.021));
  let k_collar_r = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.532, 0.736), asp), 0.34), vec2<f32>(0.022, 0.028));
  let kp_r = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.530, 0.734), asp), 0.34), vec2<f32>(0.013, 0.017));
  let kl_ring = fill_aa(k_collar_l, 0.0035) * (1.0 - fill_aa(kp_l, 0.0030));
  let kr_ring = fill_aa(k_collar_r, 0.0035) * (1.0 - fill_aa(kp_r, 0.0030));
  sh = max(sh, max(kl_ring * 0.72, kr_ring * 0.66) * bm);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.460, 0.728), asp), uv_p(vec2<f32>(0.482, 0.726), asp), uv_p(vec2<f32>(0.500, 0.732), asp), 0.0018, 0.0005) * bm * 0.78);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.456, 0.752), asp), uv_p(vec2<f32>(0.478, 0.756), asp), uv_p(vec2<f32>(0.496, 0.748), asp), 0.0018, 0.0005) * bm * 0.78);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.514, 0.724), asp), uv_p(vec2<f32>(0.534, 0.722), asp), uv_p(vec2<f32>(0.548, 0.728), asp), 0.0016, 0.0004) * bm * 0.72);
  dome_hi = max(dome_hi, max(fill_aa(kp_l, 0.008) * 0.72, fill_aa(kp_r, 0.007) * 0.48) * bm);

  // --- Tapered Curved Calves / Shin Greaves + Sleek Bladed Feet ---
  let calf_l = sd_qlimb(p, uv_p(vec2<f32>(0.474, 0.752), asp), uv_p(vec2<f32>(0.440, 0.824), asp), uv_p(vec2<f32>(0.416, 0.922), asp), 0.026, 0.025, 0.013);
  let calf_r = sd_qlimb(p, uv_p(vec2<f32>(0.520, 0.746), asp), uv_p(vec2<f32>(0.478, 0.816), asp), uv_p(vec2<f32>(0.440, 0.898), asp), 0.019, 0.017, 0.010);
  let clm = fill_aa(calf_l, 0.0014);
  let crm = fill_aa(calf_r, 0.0014);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.494, 0.764), asp), uv_p(vec2<f32>(0.456, 0.834), asp), uv_p(vec2<f32>(0.428, 0.910), asp), 0.0028, 0.0009) * max(clm, crm) * 0.82);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.402, 0.850), asp), uv_p(vec2<f32>(0.408, 0.888), asp), uv_p(vec2<f32>(0.406, 0.926), asp), 0.0020, 0.0006) * bm * 0.76);
  ink = max(ink, ink_stroke(p, uv_p(vec2<f32>(0.404, 0.914), asp), uv_p(vec2<f32>(0.420, 0.922), asp), uv_p(vec2<f32>(0.438, 0.916), asp), 0.0020, 0.0006) * bm * 0.76);
  let shin_hi = sd_qlimb(p, uv_p(vec2<f32>(0.464, 0.772), asp), uv_p(vec2<f32>(0.438, 0.834), asp), uv_p(vec2<f32>(0.416, 0.914), asp), 0.007, 0.006, 0.003);
  dome_hi = max(dome_hi, fill_aa(shin_hi, 0.008) * 0.65 * clm);
  sh = max(sh, crm * (1.0 - clm) * 0.44);
  let ankle_sh = sd_ellipse_2d(rot2(p - uv_p(vec2<f32>(0.418, 0.914), asp), 0.20), vec2<f32>(0.016, 0.010));
  sh = max(sh, fill_aa(ankle_sh, 0.008) * 0.48 * bm);

  let tooth = bm_charcoal_grain(p * 2.2, 0.56, 94.0 * detail);
  dome_hi = clamp(dome_hi * (0.86 + 0.14 * tooth), 0.0, 1.0);

  var bs: BodySample;
  bs.d = d;
  bs.ink = clamp(ink, 0.0, 1.0);
  bs.sh = clamp(sh, 0.0, 1.0);
  bs.dome_hi = dome_hi;
  bs.eye = eye;
  return bs;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.y / res.x;
  let px_aa = 1.15 / max(res.x, 1.0);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  let p = uv_p(in.uv, asp);
  let float_off = vec2<f32>(0.0, 0.0075 * sin(t * 1.45));
  let pb = p - float_off;

  let halo = eval_halo(p, t, detail, px_aa);
  let wing_l = eval_wing_left(pb, asp, t, detail);
  let wing_r = eval_wing_right(pb, asp, t, detail);
  let body = eval_seraph_body(pb, asp, t, detail);

  let wing_d = min(wing_l.d, wing_r.d);
  let wing_cov = fill_aa(wing_d, px_aa);
  let wing_ink = select(wing_r.ink, wing_l.ink, wing_l.d < wing_r.d);
  let wing_sh = select(wing_r.shade, wing_l.shade, wing_l.d < wing_r.d);
  let body_cov = fill_aa(body.d, px_aa);
  let fig_d = min(wing_d, body.d);

  // Layer 0: pure black void + tight crimson aura + billowing v5 volumetric plasma smoke trails.
  var col = VOID_BG;
  let fig_aura = exp(-max(fig_d, 0.0) * 20.0) * 0.42 + exp(-max(fig_d, 0.0) * 8.0) * 0.14;
  let cloud_a = bm_volumetric_cloud_layer(in.uv * 1.50 + vec2<f32>(0.10, t * 0.105), vec2<f32>(0.50, 0.15), 0.88, 0.56, t * 1.05);
  let cloud_b = bm_volumetric_cloud_layer(in.uv * 2.35 + vec2<f32>(2.4, t * 0.160), vec2<f32>(0.50, 0.12), 0.68, 0.48, -t * 0.82 + 3.1);
  let aura_mask = clamp(exp(-abs(halo.ed) * 7.6) * 0.92 + exp(-max(wing_d, 0.0) * 9.5) * 0.52, 0.0, 1.0);
  let smoke_val = clamp((cloud_a.x * 0.56 + cloud_b.x * 0.44) * (0.48 + 0.82 * cloud_a.y), 0.0, 1.0) * aura_mask;

  let atm_gr = bm_charcoal_grain(in.uv * 1.25 + vec2<f32>(0.0, t * 0.025), clamp(fig_aura * 0.62 + smoke_val * 0.65, 0.0, 1.0), 92.0 * detail);
  col = col + CRIMSON_FAINT * (fig_aura * 0.58 + smoke_val * 0.52) * (0.88 + 0.24 * atm_gr);
  col = col + CRIMSON_GLOW * (exp(-max(fig_d, 0.0) * 36.0) * 0.48 + smoke_val * 0.30);

  // Rising incandescent ember motes drifting upward through the dark void.
  var sparks = 0.0;
  for (var s = 0; s < 22; s = s + 1) {
    let fs = f32(s);
    let sx = mix(-0.46, 0.46, bm_hash21(vec2<f32>(fs, 7.3)));
    let spd = mix(0.11, 0.30, bm_hash21(vec2<f32>(fs, 19.1)));
    let sy = 0.64 - fract(bm_hash21(vec2<f32>(fs, 31.7)) + t * spd) * 1.28;
    let drift = 0.026 * sin(t * 2.2 + fs * 3.7);
    let sp = vec2<f32>(sx + drift, sy);
    let ds = length(p - sp);
    let sr = mix(0.0020, 0.0046, bm_hash21(vec2<f32>(fs, 53.9)));
    let flick = 0.45 + 0.55 * sin(t * 6.4 + fs * 4.3);
    sparks = sparks + exp(-bm_sq(ds / sr)) * flick;
  }
  col = col + RING_ORANGE * sparks * 0.46 + RING_GOLD * clamp(sparks - 0.35, 0.0, 1.2) * 0.55;

  var bloom_a = clamp(smoke_val * 0.22 + sparks * 0.45, 0.0, 1.0);

  // Layer 1: BACK arc of tilted fiery rune halo (passes behind both wings & torso).
  let back_w = 1.0 - halo.front_mask;
  col = col + halo.col * back_w;
  bloom_a = max(bloom_a, halo.bloom * back_w);

  // Layer 2: Layered scalloped crimson feather plumes with soft tier shadow & halo under-lighting.
  let w_grain = bm_charcoal_grain(pb * 1.9, 0.58, 92.0 * detail);
  var wing_rgb = mix(CRIMSON_DEEP, CRIMSON_SHAD, smoothstep(0.18, 0.48, wing_sh));
  wing_rgb = mix(wing_rgb, CRIMSON_MAIN, smoothstep(0.38, 0.72, wing_sh));
  wing_rgb = mix(wing_rgb, CRIMSON_HI, smoothstep(0.74, 1.0, wing_sh) * 0.38);
  wing_rgb = wing_rgb * (0.98 + 0.05 * w_grain);
  let wing_heat = exp(-abs(halo.ed) * 15.0) * 0.26;
  wing_rgb = wing_rgb + RING_RED * wing_heat;
  wing_rgb = mix(wing_rgb, INK_BLACK, wing_ink);
  col = mix(col, wing_rgb, wing_cov);
  bloom_a = mix(bloom_a, clamp(0.15 + wing_heat * 0.40, 0.0, 1.0), wing_cov);

  // Layer 3: Volumetric 3D-shaded sculpted armor body (finite-difference relief normal + SSS wrap from halo).
  let b_eps = 0.0045;
  var n3 = vec3<f32>(0.0, 0.0, 1.0);
  if (body_cov > 0.001) {
    let gx = eval_seraph_d(pb + vec2<f32>(b_eps, 0.0), asp) - eval_seraph_d(pb - vec2<f32>(b_eps, 0.0), asp);
    let gy = eval_seraph_d(pb + vec2<f32>(0.0, b_eps), asp) - eval_seraph_d(pb - vec2<f32>(0.0, b_eps), asp);
    let edge_slope = smoothstep(-0.048, 0.0, body.d);
    n3 = bm_safe_norm(vec3<f32>(vec2<f32>(gx, gy) * (32.0 + 38.0 * edge_slope), 1.0));
  }
  let l_key = bm_safe_norm(vec3<f32>(0.42, -0.76, 0.50));
  let l_rim = bm_safe_norm(vec3<f32>(-0.72, -0.35, 0.60));
  let view_d = vec3<f32>(0.0, 0.0, 1.0);
  let sss = bm_sss_wrap(dot(n3, l_key), 0.36, vec3<f32>(0.96, 0.18, 0.08), 0.0);
  let rim_f = bm_pow_safe(clamp(1.0 - n3.z, 0.0, 1.0), 2.2) * max(dot(n3, l_rim), 0.0);
  let h_vec = bm_safe_norm(l_key + view_d);
  let spec = bm_pow_safe(max(dot(n3, h_vec), 0.0), 18.0) * 0.42;

  let b_grain = bm_charcoal_grain(pb * 2.1, 0.62, 102.0 * detail);
  // Bright blazing scarlet body rolling cleanly into deep carmine/obsidian shadow creases.
  let lit = clamp(0.46 + 0.56 * sss.r + 0.32 * body.dome_hi + 0.24 * rim_f - 0.54 * body.sh, 0.0, 1.25);
  var body_rgb = mix(CRIMSON_DEEP, CRIMSON_SHAD, smoothstep(0.06, 0.36, lit));
  body_rgb = mix(body_rgb, CRIMSON_MAIN, smoothstep(0.32, 0.70, lit));
  body_rgb = mix(body_rgb, CRIMSON_HI, clamp(smoothstep(0.72, 1.08, lit) * 0.55 + spec + rim_f * 0.25, 0.0, 1.0));
  body_rgb = body_rgb * (0.98 + 0.05 * b_grain);
  body_rgb = mix(body_rgb, INK_BLACK, body.ink);
  body_rgb = body_rgb + EYE_CORE * body.eye;
  col = mix(col, body_rgb, body_cov);
  bloom_a = mix(bloom_a, clamp(0.15 + body.eye * 0.78, 0.0, 1.0), body_cov);

  // Layer 4: FRONT arc of tilted fiery rune halo (blazes cleanly IN FRONT of both upper wings).
  let front_w = halo.front_mask;
  col = mix(col, max(col * 0.25, halo.col), front_w * clamp(halo.cov * 0.88, 0.0, 0.94));
  col = col + halo.col * front_w * 0.34;
  bloom_a = max(bloom_a, halo.bloom * front_w);

  // Subtle rolling foreground plasma ember curl crossing the front halo arc.
  let fg_wisp = bm_volumetric_cloud_layer(in.uv * 1.25 + vec2<f32>(4.2, -t * 0.11), vec2<f32>(0.50, 0.14), 0.45, 0.55, t * 1.15);
  let fg_mask = exp(-abs(halo.ed) * 9.5) * front_w;
  col = col + RING_ORANGE * fg_wisp.x * fg_wisp.y * fg_mask * 0.26;

  let breathe = 0.94 + 0.08 * sin(t * 1.85);
  col = col * intensity * breathe;
  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}
