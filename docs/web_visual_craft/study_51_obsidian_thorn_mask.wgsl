// SPDX-License-Identifier: MIT
// Study 51 — Obsidian Thorn Mask (hdr-stdlib v5 painterly sculptural edition).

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

const SLATE_TINT: vec3<f32> = vec3<f32>(0.79, 0.99, 1.00);
const STEEL_TINT: vec3<f32> = vec3<f32>(0.84, 0.99, 1.00);
const SHIRT_TINT: vec3<f32> = vec3<f32>(0.91, 0.98, 1.00);

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let cs = cos(a);
  let sn = sin(a);
  return vec2<f32>(cs * p.x - sn * p.y, sn * p.x + cs * p.y);
}

fn sd_box(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let d = abs(p) - b;
  return length(max(d, vec2<f32>(0.0))) + min(max(d.x, d.y), 0.0);
}

fn sd_rbox(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  return sd_box(p, b - vec2<f32>(r)) - r;
}

fn sd_ellipse_fast(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn sd_poly_step(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, d: f32, s: f32) -> vec2<f32> {
  let e = b - a;
  let w = p - a;
  let bpt = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
  let nd = min(d, dot(bpt, bpt));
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

fn quad_tan(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, s: f32) -> vec2<f32> {
  let d = 2.0 * (1.0 - s) * (b - a) + 2.0 * s * (c - b);
  return bm_safe_norm(vec3<f32>(d, 0.0)).xy;
}

struct CableHit {
  cov: f32,
  col: vec3<f32>,
  bloom: f32,
  sh: f32,
};

// Crisp armored cable / braided hose shader with linear metallic sheen & weathered rubber-steel pitting.
fn eval_cable(
  p: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  c: vec2<f32>,
  r0: f32,
  r1: f32,
  t: f32,
  seed: f32,
  layer_gain: f32,
  braid_freq: f32,
  distress: f32,
  aa: f32,
  shadow_off: vec2<f32>,
) -> CableHit {
  var out: CableHit;
  out.cov = 0.0;
  out.col = vec3<f32>(0.0);
  out.bloom = 0.0;
  out.sh = 0.0;

  let bmin = min(min(a, b), c) - vec2<f32>(max(r0, r1) + 0.036);
  let bmax = max(max(a, b), c) + vec2<f32>(max(r0, r1) + 0.036);
  if (p.x < bmin.x || p.x > bmax.x || p.y < bmin.y || p.y > bmax.y) {
    return out;
  }

  let res = bm_sd_taper_qbez(p, a, b, c, r0, r1);
  let rad = max(mix(r0, r1, res.y), 1e-4);
  let dist = res.x;

  if (shadow_off.x != 0.0 || shadow_off.y != 0.0) {
    let rs = bm_sd_taper_qbez(p - shadow_off, a, b, c, r0 * 1.12, r1 * 1.12);
    out.sh = (1.0 - smoothstep(-0.003, 0.020, rs.x)) * 0.44;
  }

  // Fine high-frequency edge chipping (no blobby sausage distortion).
  var disp = 0.0;
  if (distress > 0.02 && dist < rad * 1.1) {
    let ch = bm_vnoise(vec2<f32>(res.y * 54.0 + seed * 3.1, res.z * 5.0)) - 0.5;
    disp = ch * rad * 0.14 * distress;
  }
  let eff_d = dist + disp;
  let w_aa = max(aa * 0.9, 0.00075);
  let cov = 1.0 - smoothstep(-w_aa, w_aa, eff_d);
  if (cov <= 0.001) {
    return out;
  }

  let u_cyl = clamp(res.z, -1.0, 1.0);
  let z_cyl = sqrt(max(1.0 - u_cyl * u_cyl, 0.0));
  let tan2 = quad_tan(a, b, c, res.y);
  let perp2 = vec2<f32>(-tan2.y, tan2.x);
  let n_xy = perp2 * u_cyl;

  var rib = 0.0;
  var rib_slope = 0.0;
  if (braid_freq > 1.0) {
    let ph = res.y * braid_freq + u_cyl * 1.4 + seed * 3.7;
    rib = sin(ph);
    rib_slope = cos(ph) * select(0.055, 0.16, braid_freq > 60.0);
  }

  // High-frequency brushed metal/cracked sheath grain along conduit axis.
  let long_gr = bm_streak_ridge3(vec3<f32>(res.y * 16.0 + seed * 1.7, u_cyl * 4.5, seed * 0.3));
  let fine_gr = bm_charcoal_grain(vec2<f32>(res.y * 1.4 + seed * 0.21, u_cyl * 0.42), 0.40, 48.0);
  let crack = smoothstep(0.68, 0.90, long_gr) * distress;

  let n3 = bm_safe_norm(vec3<f32>(n_xy + tan2 * rib_slope, z_cyl + 0.04));
  let sweep = sin(t * 1.05 + seed * 2.1 + res.y * 3.6) * 0.24;
  let l_key = bm_safe_norm(vec3<f32>(0.14 + sweep, -0.84, 0.52));
  let l_rim = bm_safe_norm(vec3<f32>(-0.36 - sweep * 0.5, -0.56, 0.42));
  let v_dir = vec3<f32>(0.0, 0.0, 1.0);
  let h_key = bm_safe_norm(l_key + v_dir);
  let h_rim = bm_safe_norm(l_rim + v_dir);

  let ndl = max(dot(n3, l_key), 0.0);
  let ndl_r = max(dot(n3, l_rim), 0.0);
  let spec_k = bm_pow_safe(max(dot(n3, h_key), 0.0), mix(36.0, 22.0, distress));
  let spec_r = bm_pow_safe(max(dot(n3, h_rim), 0.0), 28.0);
  let fres = bm_pow_safe(1.0 - max(n3.z, 0.0), 3.6);

  // Subtle linear gleam pulsing down the cable over time.
  let pulse = 0.84 + 0.32 * bm_pow_safe(0.5 + 0.5 * sin(res.y * 6.2 - t * 1.75 + seed * 3.9), 3.6);
  let base_l = (0.0085 + 0.017 * ndl * (0.55 + 0.75 * fine_gr) + 0.009 * ndl_r + 0.003 * rib * (0.4 + 0.6 * ndl)) * layer_gain;
  let edge_spec = (0.088 * spec_k + 0.036 * spec_r + 0.022 * fres * (0.3 + 0.7 * ndl)) * layer_gain * pulse;
  let chip_hi = crack * 0.052 * (0.35 + 0.65 * ndl) * layer_gain;
  let pit_dark = 1.0 - smoothstep(0.62, 0.88, fine_gr) * 0.35 * distress;

  out.cov = cov;
  out.col = STEEL_TINT * max((base_l + edge_spec + chip_hi) * pit_dark, 0.004);
  out.bloom = clamp((spec_k - 0.62) * 0.65 * layer_gain, 0.0, 0.24);
  return out;
}

// Fine organic frayed thorn/filament wisp backed by bm_calligraphy_ribbon.
fn eval_wisp(
  p: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  c: vec2<f32>,
  w0: f32,
  w1: f32,
  t: f32,
  seed: f32,
  layer_gain: f32,
) -> vec4<f32> {
  let bmin = min(min(a, b), c) - vec2<f32>(max(w0, w1) + 0.018);
  let bmax = max(max(a, b), c) + vec2<f32>(max(w0, w1) + 0.018);
  if (p.x < bmin.x || p.x > bmax.x || p.y < bmin.y || p.y > bmax.y) {
    return vec4<f32>(0.0);
  }
  let pr = clamp(0.84 + 0.10 * sin(t * 0.95 + seed * 2.7), 0.70, 0.96);
  let rib = bm_calligraphy_ribbon(p, a, b, c, w0, w1, pr);
  if (rib.x <= 0.002) {
    return vec4<f32>(0.0);
  }
  let hi = exp(-bm_sq(rib.y / max(max(w0, w1) * 0.65, 0.0010))) * 0.022;
  return vec4<f32>(STEEL_TINT * (0.009 + hi) * layer_gain, rib.x * 0.92);
}

fn comp_cable(col: vec3<f32>, bloom_acc: ptr<function, f32>, ch: CableHit) -> vec3<f32> {
  if (ch.cov <= 0.001) {
    return col;
  }
  *bloom_acc = mix(*bloom_acc, ch.bloom, ch.cov);
  return mix(col, ch.col, ch.cov);
}

fn comp_wisp(col: vec3<f32>, w: vec4<f32>) -> vec3<f32> {
  return mix(col, w.rgb, w.a);
}

// High-contrast mottled slate-plaster wall with dual drifting volumetric mist layers.
fn eval_background(uv: vec2<f32>, t: f32, detail: f32) -> vec3<f32> {
  let sc = clamp(detail, 0.4, 2.2);
  let top_glow = exp(-dot((uv - vec2<f32>(0.48, 0.10)) * vec2<f32>(1.35, 1.75), (uv - vec2<f32>(0.48, 0.10)) * vec2<f32>(1.35, 1.75)));
  let ur_glow = exp(-dot((uv - vec2<f32>(0.88, 0.11)) * vec2<f32>(1.45, 1.50), (uv - vec2<f32>(0.88, 0.11)) * vec2<f32>(1.45, 1.50)));
  let ul_glow = exp(-dot((uv - vec2<f32>(0.20, 0.10)) * vec2<f32>(1.9, 1.8), (uv - vec2<f32>(0.20, 0.10)) * vec2<f32>(1.9, 1.8)));
  let ml_glow = exp(-dot((uv - vec2<f32>(0.24, 0.65)) * vec2<f32>(3.0, 3.2), (uv - vec2<f32>(0.24, 0.65)) * vec2<f32>(3.0, 3.2)));
  let bot_vig = smoothstep(0.32, 0.98, uv.y) * smoothstep(0.45, 0.0, uv.x) * 0.62
    + smoothstep(0.42, 0.98, uv.y) * smoothstep(0.55, 1.0, uv.x) * 0.44;
  let edge_vig = smoothstep(0.28, 0.76, length((uv - vec2<f32>(0.52, 0.30)) * vec2<f32>(1.05, 1.05))) * 0.38;

  let fog_far = bm_volumetric_cloud_layer(uv * (1.05 * sc) + vec2<f32>(0.15, -0.04), vec2<f32>(0.50, 0.12), 1.15, 0.44, t * 0.72);
  let fog_near = bm_volumetric_cloud_layer(uv * (1.75 * sc) + vec2<f32>(3.4, 1.9), vec2<f32>(0.50, 0.16), 0.78, 0.56, -t * 1.08 + 7.2);

  // Crisp dappled concrete/plaster patina — calibrated to match reference slate luma grid (45..75).
  let pat_lo = bm_fbm4(uv * (4.4 * sc) + vec2<f32>(1.3, 4.7));
  let pat_hi = bm_fbm4(uv * (13.5 * sc) + vec2<f32>(7.2, 2.9));
  let pat_rg = bm_ridge3_spatial(vec3<f32>(uv * (11.5 * sc), t * 0.025));
  let brush_a = bm_painterly_brush(uv, vec2<f32>(0.68, 0.73), 9.5 * sc, 0.78);
  let brush_b = bm_painterly_brush(uv + vec2<f32>(0.41, 0.17), vec2<f32>(-0.55, 0.83), 15.0 * sc, 0.72);
  let pits = bm_micro_pits2(uv, 46.0 * sc);

  let base_l = 0.048
    + 0.036 * top_glow
    + 0.048 * ur_glow
    + 0.028 * ul_glow
    + 0.012 * ml_glow
    - 0.022 * edge_vig
    - 0.022 * bot_vig;

  let plaster_mod = (pat_lo - 0.48) * 0.056
    + (pat_hi - 0.48) * 0.036
    + (pat_rg - 0.50) * 0.030
    + (brush_a - 0.50) * 0.022
    + (brush_b - 0.50) * 0.018
    - pits * 0.018;

  let mist_mod = (fog_far.x - 0.35) * 0.036 + fog_far.y * 0.020
    + (fog_near.x - 0.28) * 0.024 + fog_near.y * 0.014;

  let l_raw = clamp(base_l + plaster_mod + mist_mod, 0.014, 0.22);
  let norm_l = clamp(l_raw * 4.5, 0.0, 1.0);
  let g1 = bm_charcoal_grain(uv, norm_l, 72.0 * sc);
  let g2 = bm_charcoal_grain(uv + vec2<f32>(0.19, 0.43), norm_l, 168.0 * sc);
  let tooth = ((g1 * 0.56 + g2 * 0.44) - norm_l) * 0.054;
  let grit = (bm_vnoise(uv * 195.0 * sc) - 0.5) * 0.028;

  let col_l = clamp(l_raw + tooth + grit, 0.012, 0.24);
  let tint = mix(vec3<f32>(0.76, 0.99, 1.00), vec3<f32>(0.84, 0.99, 1.00), clamp(top_glow + fog_far.y * 0.25, 0.0, 1.0));
  return col_l * tint;
}

// Smoothly rounded cool-white dress shirt, collar, shadowed neck & satin black tie.
fn eval_bust(uv: vec2<f32>, t: f32, cable_sh: f32) -> vec4<f32> {
  if (uv.y < 0.67) {
    return vec4<f32>(0.0);
  }
  let breath = sin(t * 0.85) * 0.0020;
  let p = vec2<f32>(uv.x, uv.y + breath);

  // Exact tailored dress-shirt shoulder contour matching reference silhouette:
  // Collar (0.06, 0.720) -> (0.18, 0.760) -> (0.25, 0.790) -> (0.305, 0.820) -> (0.34, 0.850) -> vertical sleeves (0.342, 1.0).
  let sx = abs(p.x - 0.498);
  let sh_curve = 0.720
    + smoothstep(0.060, 0.180, sx) * 0.042
    + smoothstep(0.180, 0.305, sx) * 0.062
    + smoothstep(0.295, 0.345, sx) * 0.042;
  let arm_w = 0.332 + smoothstep(0.84, 1.00, p.y) * 0.014;
  let d_shirt = bm_smax_poly(sh_curve - p.y, sx - arm_w, 0.020);
  let shirt_cov = 1.0 - smoothstep(-0.003, 0.004, d_shirt);
  if (shirt_cov <= 0.001) {
    return vec4<f32>(0.0);
  }

  let nx = clamp((p.x - 0.498) / max(arm_w, 0.15), -1.0, 1.0);
  let nz = sqrt(max(1.0 - nx * nx * 0.68, 0.08));
  let fold_n = bm_cloth_fold_normal(p, vec2<f32>(nx * 0.20, 1.0), 11.0, 1.65, t * 0.55);
  let sleeve_fold = bm_cloth_fold_normal(vec2<f32>(p.x * 1.45, p.y), vec2<f32>(sign(p.x - 0.498) * 0.46, 0.89), 8.0, 1.40, -t * 0.42);
  let fold_w = smoothstep(0.16, 0.29, sx);
  let n_base = bm_safe_norm(vec3<f32>(nx * 0.48, -0.32 * (1.0 - smoothstep(0.72, 0.88, p.y)), nz));
  let n_shirt = bm_safe_norm(n_base + (mix(fold_n, sleeve_fold, fold_w) - vec3<f32>(0.0, 0.0, 1.0)) * 0.48);

  let l_key = bm_safe_norm(vec3<f32>(0.20, -0.44, 0.87));
  let ndl = clamp(dot(n_shirt, l_key), 0.0, 1.0);

  // Calibrated crisp cotton chest lobes + natural lower drapery falloff matching reference luminance.
  let chest_l = exp(-bm_sq((p.x - 0.275) / 0.118)) * exp(-bm_sq((p.y - 0.852) / 0.105));
  let chest_r = exp(-bm_sq((p.x - 0.725) / 0.128)) * exp(-bm_sq((p.y - 0.865) / 0.130));
  let sh_hi_l = exp(-bm_sq((p.x - 0.258) / 0.092)) * exp(-bm_sq((p.y - 0.822) / 0.048));
  let sh_hi_r = exp(-bm_sq((p.x - 0.735) / 0.100)) * exp(-bm_sq((p.y - 0.828) / 0.052));
  let center_dip = exp(-bm_sq((p.x - 0.498) / 0.125)) * 0.42;
  let arm_crease = exp(-bm_sq((abs(p.x - 0.498) - 0.254) / 0.018)) * smoothstep(0.79, 0.99, p.y) * 0.38;
  let edge_soot = smoothstep(0.280, 0.352, sx) * 0.62 + smoothstep(0.86, 1.01, p.y) * 0.48;
  let chin_ao = exp(-bm_sq((p.x - 0.510) / 0.155)) * exp(-bm_sq((p.y - 0.730) / 0.072));
  let bot_l_drop = smoothstep(0.88, 1.00, p.y) * (0.28 + 0.18 * smoothstep(0.55, 0.85, p.x));

  let cloth_gr = bm_charcoal_grain(p, 0.78, 108.0);
  let cloth_br = bm_painterly_brush(p, vec2<f32>(0.08, 0.99), 20.0, 0.42);
  let soot = bm_fbm4(p * vec2<f32>(9.5, 6.5) + vec2<f32>(3.2, 8.1));

  var shirt_l = 0.34 + 0.76 * ndl + 0.82 * chest_l + 1.55 * chest_r + 0.68 * sh_hi_l + 0.92 * sh_hi_r
    - 0.30 * center_dip - 0.34 * arm_crease;
  shirt_l = shirt_l * (1.0 - edge_soot * (0.44 + 0.36 * soot));
  shirt_l = shirt_l * (1.0 - chin_ao * 0.64);
  shirt_l = shirt_l * (1.0 - bot_l_drop);
  shirt_l = shirt_l * (0.90 + 0.18 * cloth_gr + 0.07 * (cloth_br - 0.5));
  let grime_r = smoothstep(0.77, 0.845, p.x) * smoothstep(0.84, 0.99, p.y) * soot;
  shirt_l = shirt_l * (1.0 - grime_r * 0.52);
  shirt_l = clamp(shirt_l, 0.042, 3.00);

  var col = SHIRT_TINT * shirt_l;

  // Tighter shadowed neck V under mask chin plate.
  let d_neck_v = sd_tri(p, vec2<f32>(0.440, 0.706), vec2<f32>(0.558, 0.706), vec2<f32>(0.498, 0.805));
  let neck_cov = 1.0 - smoothstep(-0.002, 0.003, d_neck_v);
  if (neck_cov > 0.001) {
    let n_shade = 0.022 + 0.020 * (1.0 - abs(p.x - 0.498) / 0.065) * smoothstep(0.71, 0.79, p.y);
    col = mix(col, SLATE_TINT * n_shade, neck_cov);
  }

  // Asymmetric shadowed shirt collar flaps matching reference (brighter left flap, deeply shaded right flap).
  let d_col_l = sd_quad(
    p,
    vec2<f32>(0.422, 0.696),
    vec2<f32>(0.362, 0.760),
    vec2<f32>(0.456, 0.830),
    vec2<f32>(0.472, 0.786),
  );
  let d_col_r = sd_quad(
    p,
    vec2<f32>(0.574, 0.696),
    vec2<f32>(0.634, 0.758),
    vec2<f32>(0.540, 0.832),
    vec2<f32>(0.524, 0.786),
  );
  let col_l_cov = 1.0 - smoothstep(-0.002, 0.003, d_col_l);
  let col_r_cov = 1.0 - smoothstep(-0.002, 0.003, d_col_r);
  if (col_l_cov > 0.001) {
    let sh_edge = smoothstep(0.0, 0.018, -d_col_l);
    let cl = (0.34 + 0.48 * sh_edge) * (1.0 - smoothstep(0.745, 0.692, p.y) * 0.56);
    col = mix(col * (1.0 - 0.40 * exp(-max(d_col_l, 0.0) * 78.0)), SHIRT_TINT * cl, col_l_cov);
  }
  if (col_r_cov > 0.001) {
    let sh_edge = smoothstep(0.0, 0.018, -d_col_r);
    let cr = (0.14 + 0.24 * sh_edge) * (1.0 - smoothstep(0.755, 0.692, p.y) * 0.62);
    col = mix(col * (1.0 - 0.42 * exp(-max(d_col_r, 0.0) * 78.0)), SHIRT_TINT * cr, col_r_cov);
  }

  // Glossy charcoal-black silk necktie knot & blade with visible satin center fold.
  let d_knot = sd_quad(
    p,
    vec2<f32>(0.462, 0.788),
    vec2<f32>(0.534, 0.788),
    vec2<f32>(0.520, 0.842),
    vec2<f32>(0.476, 0.842),
  );
  let d_blade = sd_quad(
    p,
    vec2<f32>(0.474, 0.836),
    vec2<f32>(0.522, 0.836),
    vec2<f32>(0.548, 1.020),
    vec2<f32>(0.448, 1.020),
  );
  let tie_d = min(d_knot, d_blade);
  let tie_cov = 1.0 - smoothstep(-0.002, 0.003, tie_d);
  col = col * (1.0 - exp(-max(tie_d, 0.0) * 56.0) * 0.48);
  if (tie_cov > 0.001) {
    let tn = bm_safe_norm(vec3<f32>((p.x - 0.498) * 18.0 + 0.15, -0.18, 0.92));
    let sheen = bm_silk_sheen_brdf(tn, vec3<f32>(0.0, 0.0, 1.0), bm_safe_norm(vec3<f32>(-0.35, -0.35, 0.88)), vec3<f32>(0.04, 0.99, 0.0), 0.34);
    let fold_mid = exp(-bm_sq((p.x - 0.486) / 0.011)) * 0.044;
    let tie_l = 0.024 + 0.018 * sheen + fold_mid + smoothstep(0.825, 0.865, p.y) * 0.018;
    col = mix(col, SLATE_TINT * tie_l, tie_cov);
  }

  // Soft cast shadows from foreground cables onto white shirt.
  col = col * (1.0 - clamp(cable_sh, 0.0, 0.64));
  return vec4<f32>(col, shirt_cov);
}

// Densely layered blackened industrial mask: wide dome, proud bolted lugs, ribbed jaws, dark aperture & grille.
fn eval_mask(uv: vec2<f32>, t: f32) -> vec4<f32> {
  if (uv.x < 0.25 || uv.x > 0.76 || uv.y < 0.22 || uv.y > 0.74) {
    return vec4<f32>(0.0);
  }
  let breath = sin(t * 0.85) * 0.0016;
  let p = vec2<f32>(uv.x, uv.y + breath);

  // Flatter, wider sculpted brow-dome & proud corner socket pods matching reference silhouette.
  let d_dome = sd_ellipse_fast(p - vec2<f32>(0.504, 0.402), vec2<f32>(0.144, 0.132));
  let d_jaw = sd_ellipse_fast(p - vec2<f32>(0.504, 0.548), vec2<f32>(0.142, 0.134));
  let d_cheek_l = sd_rbox(rot2(p - vec2<f32>(0.368, 0.478), 0.18), vec2<f32>(0.036, 0.088), 0.020);
  let d_cheek_r = sd_rbox(rot2(p - vec2<f32>(0.640, 0.475), -0.17), vec2<f32>(0.038, 0.090), 0.020);
  let d_ear_l = sd_rbox(rot2(p - vec2<f32>(0.382, 0.296), 0.34), vec2<f32>(0.044, 0.036), 0.011);
  let d_ear_r = sd_rbox(rot2(p - vec2<f32>(0.642, 0.292), -0.24), vec2<f32>(0.056, 0.040), 0.013);
  let d_brow_cap = sd_rbox(p - vec2<f32>(0.504, 0.295), vec2<f32>(0.082, 0.026), 0.014);
  let d_chin_ext = sd_rbox(p - vec2<f32>(0.504, 0.652), vec2<f32>(0.046, 0.052), 0.008);

  var d_shell = bm_smin_poly(d_dome, d_jaw, 0.034);
  d_shell = bm_smin_poly(d_shell, min(d_cheek_l, d_cheek_r), 0.020);
  d_shell = bm_smin_poly(d_shell, d_brow_cap, 0.018);
  d_shell = min(d_shell, min(d_ear_l, d_ear_r));
  d_shell = bm_smin_poly(d_shell, d_chin_ext, 0.012);

  let shell_cov = 1.0 - smoothstep(-0.002, 0.003, d_shell);
  var col = vec3<f32>(0.0);
  var mask_bloom = 0.0;

  if (shell_cov > 0.001) {
    let qd = (p - vec2<f32>(0.504, 0.398)) / vec2<f32>(0.144, 0.132);
    let qz = sqrt(max(1.0 - min(dot(qd, qd), 0.99), 0.04));
    let n_dome = bm_safe_norm(vec3<f32>(qd.x * 0.92, qd.y * 1.15 - 0.18, qz));

    let scratch = bm_painterly_brush(p, vec2<f32>(0.88, -0.47), 26.0, 0.80);
    let grain = bm_charcoal_grain(p, 0.44, 96.0);
    let pits = bm_micro_pits2(p, 58.0);
    let scuff = bm_fbm4(p * 32.0 + vec2<f32>(2.1, 6.4));

    let n_tex = bm_safe_norm(n_dome + vec3<f32>((grain - 0.5) * 0.24 + (scratch - 0.5) * 0.18, (scuff - 0.5) * 0.20 - pits * 0.26, 0.0));
    let sweep = sin(t * 0.88) * 0.22;
    let l_top = bm_safe_norm(vec3<f32>(0.06 + sweep, -0.86, 0.50));
    let l_side = bm_safe_norm(vec3<f32>(-0.62 - sweep * 0.4, -0.42, 0.62));
    let v_dir = vec3<f32>(0.0, 0.0, 1.0);
    let h_top = bm_safe_norm(l_top + v_dir);
    let h_side = bm_safe_norm(l_side + v_dir);

    let ndl = max(dot(n_tex, l_top), 0.0);
    let ndl_s = max(dot(n_tex, l_side), 0.0);
    let spec_crown = bm_pow_safe(max(dot(n_tex, h_top), 0.0), 26.0);
    let spec_pin = bm_pow_safe(max(dot(n_tex, h_top), 0.0), 92.0);
    let spec_s = bm_pow_safe(max(dot(n_tex, h_side), 0.0), 38.0);
    let fres = bm_pow_safe(1.0 - max(n_tex.z, 0.0), 3.4);

    // Tighter, crisper gunmetal specular rim cresting just above brow arch (matches ref luma peak at y~0.285 without blurry glow).
    let brow_arc_y = 0.288 + bm_sq(p.x - 0.504) * 3.2;
    let rim_band = exp(-bm_sq((p.y - brow_arc_y) / 0.011)) * exp(-bm_sq((p.x - 0.504) / 0.068));
    let dome_sheen = exp(-bm_sq((p.y - 0.340) / 0.048)) * exp(-bm_sq((p.x - 0.508) / 0.088));
    let scuff_hi = smoothstep(0.56, 0.86, scratch * 0.62 + grain * 0.38) * dome_sheen;

    // Beveled plate paneling & recessed dark grooves across cheeks & dome.
    let plate_l = 1.0 - smoothstep(0.002, 0.006, abs(sd_rbox(rot2(p - vec2<f32>(0.376, 0.448), 0.20), vec2<f32>(0.026, 0.056), 0.010)));
    let plate_r = 1.0 - smoothstep(0.002, 0.006, abs(sd_rbox(rot2(p - vec2<f32>(0.630, 0.446), -0.18), vec2<f32>(0.028, 0.058), 0.010)));
    let seam_brow = exp(-bm_sq((p.y - 0.380) / 0.0028)) * smoothstep(0.14, 0.07, abs(p.x - 0.504));
    let seam_mid = exp(-bm_sq((p.y - 0.320) / 0.0025)) * smoothstep(0.10, 0.05, abs(p.x - 0.504));

    let metal_l = 0.009
      + 0.016 * ndl * (0.58 + 0.65 * grain)
      + 0.009 * ndl_s
      + 0.058 * spec_crown * dome_sheen
      + 0.42 * rim_band * (0.70 + 0.45 * scratch)
      + 0.12 * spec_pin * dome_sheen
      + 0.044 * scuff_hi
      + 0.018 * spec_s
      + 0.024 * fres * (0.25 + 0.75 * ndl)
      + 0.022 * (plate_l + plate_r) * (0.5 + 0.5 * grain)
      - 0.010 * pits
      - 0.012 * (seam_brow + seam_mid);

    let ear_hi = smoothstep(0.010, 0.0, d_ear_l) * smoothstep(0.315, 0.268, p.y) * 0.048
      + smoothstep(0.010, 0.0, d_ear_r) * smoothstep(0.310, 0.262, p.y) * 0.044;
    col = STEEL_TINT * max(metal_l + ear_hi, 0.004);
    mask_bloom = clamp(rim_band * 0.24, 0.0, 0.24);

    // 4 subtle recessed vertical forehead cooling vents.
    if (p.y > 0.344 && p.y < 0.366 && abs(p.x - 0.504) < 0.028) {
      for (var i = 0; i < 4; i = i + 1) {
        let vx = 0.491 + f32(i) * 0.0088;
        let dv = sd_rbox(p - vec2<f32>(vx, 0.355), vec2<f32>(0.0017, 0.006), 0.0007);
        col = mix(col, vec3<f32>(0.005), (1.0 - smoothstep(-0.001, 0.0014, dv)) * 0.78);
      }
    }

    // Refined armor struts flanking outer cheeks so cheeks read as sculpted wire-cage machinery.
    let strut_l1 = eval_cable(p, vec2<f32>(0.376, 0.335), vec2<f32>(0.356, 0.440), vec2<f32>(0.378, 0.562), 0.0082, 0.0068, t, 60.0, 1.15, 42.0, 0.22, 0.0012, vec2<f32>(0.0));
    let strut_l2 = eval_cable(p, vec2<f32>(0.402, 0.320), vec2<f32>(0.390, 0.422), vec2<f32>(0.408, 0.525), 0.0062, 0.0052, t, 61.0, 1.08, 55.0, 0.18, 0.0012, vec2<f32>(0.0));
    let strut_r1 = eval_cable(p, vec2<f32>(0.628, 0.332), vec2<f32>(0.648, 0.438), vec2<f32>(0.626, 0.560), 0.0082, 0.0068, t, 62.0, 1.16, 42.0, 0.22, 0.0012, vec2<f32>(0.0));
    let strut_r2 = eval_cable(p, vec2<f32>(0.602, 0.318), vec2<f32>(0.614, 0.420), vec2<f32>(0.596, 0.525), 0.0062, 0.0052, t, 63.0, 1.10, 55.0, 0.18, 0.0012, vec2<f32>(0.0));
    col = comp_cable(col, &mask_bloom, strut_l1);
    col = comp_cable(col, &mask_bloom, strut_l2);
    col = comp_cable(col, &mask_bloom, strut_r1);
    col = comp_cable(col, &mask_bloom, strut_r2);

    // Horizontal brow visor strap + sculpted central latch buckle.
    let d_strap = sd_rbox(p - vec2<f32>(0.504, 0.432), vec2<f32>(0.104, 0.016), 0.005);
    let strap_m = 1.0 - smoothstep(-0.0015, 0.0025, d_strap);
    if (strap_m > 0.001) {
      let sy = (p.y - 0.432) / 0.016;
      let st_hi = exp(-bm_sq((sy + 0.48) * 3.0)) * 0.062 * (0.7 + 0.4 * grain);
      col = mix(col, STEEL_TINT * (0.011 + st_hi + 0.014 * (1.0 - abs(sy))), strap_m);
    }
    let d_buckle = sd_rbox(p - vec2<f32>(0.510, 0.434), vec2<f32>(0.016, 0.019), 0.004);
    let b_m = 1.0 - smoothstep(-0.001, 0.002, d_buckle);
    if (b_m > 0.001) {
      let bi = sd_rbox(p - vec2<f32>(0.510, 0.434), vec2<f32>(0.008, 0.010), 0.002);
      let rim_b = smoothstep(0.003, -0.002, d_buckle) * smoothstep(-0.002, 0.002, bi);
      col = mix(col, STEEL_TINT * (0.015 + 0.068 * rim_b + 0.032 * smoothstep(0.440, 0.418, p.y)), b_m);
    }

    // Twin upper socket ferrules where thick hero conduits bolt in.
    let f_l = eval_cable(p, vec2<f32>(0.382, 0.302), vec2<f32>(0.402, 0.286), vec2<f32>(0.424, 0.272), 0.015, 0.015, t, 1.1, 1.25, 36.0, 0.25, 0.0014, vec2<f32>(0.0));
    let f_r = eval_cable(p, vec2<f32>(0.624, 0.296), vec2<f32>(0.602, 0.282), vec2<f32>(0.580, 0.270), 0.015, 0.015, t, 2.3, 1.20, 36.0, 0.25, 0.0014, vec2<f32>(0.0));
    col = comp_cable(col, &mask_bloom, f_l);
    col = comp_cable(col, &mask_bloom, f_r);

    // Wide abyssal pitch-black face void aperture.
    let d_void = sd_rbox(p - vec2<f32>(0.502, 0.526), vec2<f32>(0.068, 0.072), 0.011);
    let void_m = 1.0 - smoothstep(-0.003, 0.005, d_void);
    let void_lip = exp(-bm_sq(max(d_void, 0.0) / 0.008)) * smoothstep(0.0, -0.004, d_shell);
    col = col * (1.0 - 0.58 * void_lip);
    let inner_rim = exp(-bm_sq((p.y - 0.456) / 0.004)) * smoothstep(0.068, 0.04, abs(p.x - 0.502)) * 0.008;
    col = mix(col, vec3<f32>(0.0005, 0.0007, 0.0008) + STEEL_TINT * inner_rim, void_m);

    // Dark vertical hanging framing filaments flanking the void (subtle glint, NOT bright striped ropes).
    for (var j = 0; j < 3; j = j + 1) {
      let fj = f32(j);
      let sw = sin(t * 0.92 + fj * 1.1) * 0.002;
      let vl = eval_cable(
        p,
        vec2<f32>(0.416 + fj * 0.0085, 0.436),
        vec2<f32>(0.422 + fj * 0.008 + sw, 0.525),
        vec2<f32>(0.440 + fj * 0.006, 0.614),
        0.0042,
        0.0036,
        t,
        14.0 + fj,
        0.86,
        0.0,
        0.10,
        0.0011,
        vec2<f32>(0.0),
      );
      let vr = eval_cable(
        p,
        vec2<f32>(0.588 - fj * 0.0085, 0.436),
        vec2<f32>(0.582 - fj * 0.008 - sw, 0.525),
        vec2<f32>(0.564 - fj * 0.006, 0.614),
        0.0042,
        0.0036,
        t,
        18.0 + fj,
        0.88,
        0.0,
        0.10,
        0.0011,
        vec2<f32>(0.0),
      );
      col = comp_cable(col, &mask_bloom, vl);
      col = comp_cable(col, &mask_bloom, vr);
    }

    // Central lower jaw ventilator grille box + 4 intake nozzle rings.
    let d_gbox = sd_rbox(p - vec2<f32>(0.504, 0.642), vec2<f32>(0.042, 0.050), 0.005);
    let g_m = 1.0 - smoothstep(-0.0015, 0.0025, d_gbox);
    if (g_m > 0.001) {
      let edge_hi = exp(-bm_sq(d_gbox / 0.0038)) * 0.044;
      let slat = bm_aa_box_periodic((p.x - 0.504) * 148.0, 0.25, 0.44);
      let in_slats = 1.0 - smoothstep(-0.001, 0.002, sd_rbox(p - vec2<f32>(0.504, 0.660), vec2<f32>(0.032, 0.026), 0.003));
      var g_l = 0.010 + edge_hi + in_slats * (0.022 * slat - 0.004);
      for (var k = 0; k < 4; k = k + 1) {
        let nx_c = 0.483 + f32(k) * 0.014;
        let dr = abs(length(p - vec2<f32>(nx_c, 0.614)) - 0.0050);
        let ring = exp(-bm_sq(dr / 0.0018));
        let hole = 1.0 - smoothstep(0.0028, 0.0042, length(p - vec2<f32>(nx_c, 0.614)));
        g_l = mix(g_l + ring * 0.052, 0.002, hole);
      }
      col = mix(col, STEEL_TINT * g_l, g_m);
    }

    // Thick separated curved mandible hose ribs sweeping in from cheeks like a skeletal cage.
    for (var i = 0; i < 5; i = i + 1) {
      let fi = f32(i);
      let sway = sin(t * 1.15 + fi * 0.7) * 0.0012;
      let hl = eval_cable(
        p,
        vec2<f32>(0.365 + fi * 0.011, 0.538 + fi * 0.024),
        vec2<f32>(0.422 + fi * 0.007 + sway, 0.580 + fi * 0.019),
        vec2<f32>(0.460 + fi * 0.004, 0.632 + fi * 0.012),
        0.0072,
        0.0058,
        t,
        5.0 + fi,
        1.10 + fi * 0.04,
        110.0,
        0.12,
        0.0012,
        vec2<f32>(0.0),
      );
      let hr = eval_cable(
        p,
        vec2<f32>(0.642 - fi * 0.011, 0.538 + fi * 0.024),
        vec2<f32>(0.586 - fi * 0.007 - sway, 0.580 + fi * 0.019),
        vec2<f32>(0.548 - fi * 0.004, 0.632 + fi * 0.012),
        0.0072,
        0.0058,
        t,
        9.0 + fi,
        1.14 + fi * 0.04,
        110.0,
        0.12,
        0.0012,
        vec2<f32>(0.0),
      );
      col = comp_cable(col, &mask_bloom, hl);
      col = comp_cable(col, &mask_bloom, hr);
    }

    // Crisp rivets/bolt heads on lugs, brow strap & cheek plates.
    let bolts = exp(-bm_sq(length(p - vec2<f32>(0.422, 0.300)) / 0.0055))
      + exp(-bm_sq(length(p - vec2<f32>(0.586, 0.296)) / 0.0055))
      + exp(-bm_sq(length(p - vec2<f32>(0.440, 0.432)) / 0.0045))
      + exp(-bm_sq(length(p - vec2<f32>(0.568, 0.432)) / 0.0045))
      + exp(-bm_sq(length(p - vec2<f32>(0.362, 0.398)) / 0.0045))
      + exp(-bm_sq(length(p - vec2<f32>(0.644, 0.396)) / 0.0045));
    col = col + STEEL_TINT * (0.048 * bolts);
  }

  // Swinging steel eyelet ring tethered to lower-right cheek by a fine dark wire.
  let ring_sw = sin(t * 1.45) * 0.003;
  let ring_c = vec2<f32>(0.716 + ring_sw, 0.582);
  let tether = eval_cable(p, vec2<f32>(0.678, 0.515), vec2<f32>(0.704 + ring_sw * 0.4, 0.544), vec2<f32>(0.716 + ring_sw, 0.571), 0.0016, 0.0016, t, 71.0, 0.95, 0.0, 0.08, 0.0010, vec2<f32>(0.0));
  var mask_out = col;
  var mask_cov = shell_cov;
  if (tether.cov > 0.001) {
    mask_out = mix(mask_out, tether.col, tether.cov);
    mask_cov = max(mask_cov, tether.cov);
  }
  let d_ring = abs(length(p - ring_c) - 0.011) - 0.0019;
  let ring_cov = 1.0 - smoothstep(-0.001, 0.0015, d_ring);
  if (ring_cov > 0.001) {
    let r_hi = 0.022 + 0.046 * smoothstep(0.592, 0.572, p.y);
    return vec4<f32>(mix(mask_out, STEEL_TINT * r_hi, ring_cov), max(mask_cov, ring_cov));
  }
  return vec4<f32>(mask_out, mask_cov);
}

// Subtle drifting monochrome ash motes suspended in the grey fog.
fn eval_ash_motes(uv: vec2<f32>, t: f32) -> f32 {
  var acc = 0.0;
  for (var i = 0; i < 18; i = i + 1) {
    let fi = f32(i);
    let h = bm_hash22(vec2<f32>(fi * 1.73, fi * 3.19));
    let speed = 0.028 + 0.036 * h.y;
    let mx = fract(h.x + t * (0.012 + 0.014 * h.y) + sin(t * 0.65 + fi) * 0.014);
    let my = fract(1.0 - (h.y + t * speed));
    let d = length(uv - vec2<f32>(mx, my));
    let sz = 0.0020 + 0.0028 * h.x;
    let alpha = smoothstep(0.0, 0.14, my) * smoothstep(1.0, 0.86, my);
    acc = acc + exp(-bm_sq(d / sz)) * alpha * (0.45 + 0.55 * sin(t * 2.1 + fi * 2.1));
  }
  return clamp(acc, 0.0, 1.0);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let uv = (in.uv - vec2<f32>(0.5)) * (res / min_d) + vec2<f32>(0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);
  let aa = max(1.10 / min_d, 0.00085);

  let sw1 = vec2<f32>(sin(t * 0.78) * 0.008, cos(t * 0.68) * 0.006);
  let sw2 = vec2<f32>(cos(t * 0.96 + 1.4) * 0.010, sin(t * 0.84 + 0.7) * 0.007);
  let sw3 = vec2<f32>(sin(t * 1.15 + 2.8) * 0.007, cos(t * 0.90 + 2.1) * 0.005);

  var bloom_a = 0.0;

  // 1. Weathered mottled slate-grey wall & dual drifting volumetric fog layers.
  var col = eval_background(uv, t, detail);

  // 2. Soft dark contact ambient occlusion behind helmet.
  let ao_mask = exp(-dot((uv - vec2<f32>(0.50, 0.44)) * vec2<f32>(3.6, 3.5), (uv - vec2<f32>(0.50, 0.44)) * vec2<f32>(3.6, 3.5)));
  col = col * (1.0 - 0.36 * ao_mask);

  // 3. Rear cable halo — aligned strictly to reference fan (no stray vertical left wires or stray lower-right diagonal).
  // Straight-up right-crown pair only (matching reference!).
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.594, 0.278), vec2<f32>(0.592, 0.13) + sw1 * 0.3, vec2<f32>(0.594, -0.03) + sw2 * 0.4, 0.0042, 0.0038, t, 3.0, 0.94, 0.0, 0.10, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.610, 0.290), vec2<f32>(0.625, 0.14) + sw2 * 0.3, vec2<f32>(0.642, -0.03) + sw1 * 0.5, 0.0036, 0.0032, t, 4.0, 0.90, 0.0, 0.08, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.606, 0.312), vec2<f32>(0.654, 0.16) - sw3 * 0.4, vec2<f32>(0.688, -0.03) + sw3 * 0.5, 0.0048, 0.0042, t, 5.0, 0.96, 0.0, 0.12, aa, vec2<f32>(0.0)));

  // Left rear diagonal fan sweeping cleanly off upper-left & mid-left edges.
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.388, 0.285), vec2<f32>(0.205, 0.125) + sw1 * 0.5, vec2<f32>(0.042, -0.03) + sw2, 0.0050, 0.0044, t, 10.0, 0.90, 0.0, 0.14, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.372, 0.320), vec2<f32>(0.180, 0.220) + sw2 * 0.5, vec2<f32>(-0.03, 0.095) + sw1, 0.0056, 0.0048, t, 11.0, 0.92, 0.0, 0.16, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.358, 0.348), vec2<f32>(0.162, 0.278) - sw3 * 0.4, vec2<f32>(-0.03, 0.185) - sw2, 0.0044, 0.0038, t, 12.0, 0.84, 0.0, 0.10, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.342, 0.398), vec2<f32>(0.145, 0.378) + sw3 * 0.4, vec2<f32>(-0.03, 0.335) + sw1, 0.0068, 0.0062, t, 13.0, 0.94, 0.0, 0.18, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.348, 0.432), vec2<f32>(0.168, 0.408) - sw1 * 0.4, vec2<f32>(-0.03, 0.382) + sw2, 0.0046, 0.0040, t, 14.0, 0.86, 0.0, 0.10, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.365, 0.468), vec2<f32>(0.198, 0.470) + sw2 * 0.4, vec2<f32>(-0.03, 0.415) - sw3, 0.0042, 0.0034, t, 15.0, 0.82, 0.0, 0.08, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.362, 0.412), vec2<f32>(0.188, 0.292) - sw2 * 0.5, vec2<f32>(-0.03, 0.055) + sw3, 0.0048, 0.0042, t, 16.0, 0.88, 0.0, 0.12, aa, vec2<f32>(0.0)));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.378, 0.488), vec2<f32>(0.21, 0.435) + sw1 * 0.4, vec2<f32>(-0.03, 0.228) + sw2, 0.0034, 0.0022, t, 6.0, 0.86));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.358, 0.542), vec2<f32>(0.175, 0.455) - sw2 * 0.4, vec2<f32>(-0.03, 0.165) + sw1, 0.0028, 0.0020, t, 7.0, 0.80));
  // Subtle stray upper-left fine hairline near top border.
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.355, 0.300), vec2<f32>(0.185, 0.155) + sw3 * 0.4, vec2<f32>(-0.03, 0.015) - sw1, 0.0024, 0.0018, t, 17.0, 0.78));

  // Right rear fan sweeping off upper-right & mid-right edges (keeps clean space beside right shoulder).
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.628, 0.328), vec2<f32>(0.780, 0.222) + sw2 * 0.5, vec2<f32>(0.882, -0.03) + sw1, 0.0048, 0.0042, t, 20.0, 0.88, 0.0, 0.12, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.642, 0.362), vec2<f32>(0.805, 0.245) - sw1 * 0.4, vec2<f32>(0.962, -0.03) + sw2, 0.0044, 0.0038, t, 21.0, 0.86, 0.0, 0.10, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.672, 0.354), vec2<f32>(0.832, 0.285) + sw3 * 0.5, vec2<f32>(1.03, -0.02) - sw1, 0.0054, 0.0048, t, 22.0, 0.92, 0.0, 0.14, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.665, 0.425), vec2<f32>(0.850, 0.355) - sw2 * 0.4, vec2<f32>(1.03, 0.115) + sw3, 0.0046, 0.0038, t, 23.0, 0.84, 0.0, 0.10, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.658, 0.456), vec2<f32>(0.860, 0.415) + sw1 * 0.4, vec2<f32>(1.03, 0.282) - sw2, 0.0050, 0.0044, t, 24.0, 0.88, 0.0, 0.12, aa, vec2<f32>(0.0)));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.625, 0.292), vec2<f32>(0.80, 0.135) - sw3 * 0.4, vec2<f32>(1.03, 0.015) + sw1, 0.0032, 0.0022, t, 8.0, 0.84));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.655, 0.478), vec2<f32>(0.852, 0.482) + sw2 * 0.4, vec2<f32>(1.03, 0.502) + sw3, 0.0040, 0.0026, t, 9.0, 0.86));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.668, 0.498), vec2<f32>(0.862, 0.548) - sw1 * 0.4, vec2<f32>(1.03, 0.618) - sw2, 0.0036, 0.0024, t, 10.0, 0.80));
  col = comp_wisp(col, eval_wisp(uv, vec2<f32>(0.665, 0.525), vec2<f32>(0.850, 0.642) + sw3 * 0.4, vec2<f32>(1.03, 0.785) + sw1, 0.0030, 0.0020, t, 11.0, 0.76));

  // Pre-evaluate foreground shirt-crossing cables so they cast crisp soft shadows onto the white shirt.
  // NOTE: left loops split into smooth U-bend returning cleanly UP into the jaw/collar (ZERO floating endpoints!).
  let sh_off = vec2<f32>(0.010, 0.014);
  let fc_l1a = eval_cable(uv, vec2<f32>(0.422, 0.625), vec2<f32>(0.322, 0.716) + sw1 * 0.3, vec2<f32>(0.292, 0.768) + sw1 * 0.25, 0.0086, 0.0082, t, 40.0, 1.28, 0.0, 0.16, aa, sh_off);
  let fc_l1b = eval_cable(uv, vec2<f32>(0.292, 0.768) + sw1 * 0.25, vec2<f32>(0.282, 0.818), vec2<f32>(0.432, 0.772), 0.0082, 0.0076, t, 40.0, 1.28, 0.0, 0.16, aa, sh_off);
  let fc_l1c = eval_cable(uv, vec2<f32>(0.435, 0.768), vec2<f32>(0.472, 0.742), vec2<f32>(0.476, 0.675), 0.0076, 0.0070, t, 40.0, 1.20, 0.0, 0.14, aa, sh_off);
  let fc_l2a = eval_cable(uv, vec2<f32>(0.438, 0.642), vec2<f32>(0.352, 0.728) + sw2 * 0.25, vec2<f32>(0.336, 0.764) + sw2 * 0.2, 0.0046, 0.0044, t, 41.0, 1.12, 0.0, 0.10, aa, sh_off);
  let fc_l2b = eval_cable(uv, vec2<f32>(0.336, 0.764) + sw2 * 0.2, vec2<f32>(0.326, 0.802), vec2<f32>(0.466, 0.750), 0.0044, 0.0040, t, 41.0, 1.12, 0.0, 0.10, aa, sh_off);
  let fc_l2c = eval_cable(uv, vec2<f32>(0.466, 0.750), vec2<f32>(0.492, 0.725), vec2<f32>(0.496, 0.670), 0.0040, 0.0038, t, 41.0, 1.08, 0.0, 0.10, aa, sh_off);

  let fc_dl1 = eval_cable(uv, vec2<f32>(0.472, 0.668), vec2<f32>(0.372, 0.840) + sw3 * 0.3, vec2<f32>(0.228, 1.030) + sw1 * 0.4, 0.0048, 0.0044, t, 42.0, 1.18, 0.0, 0.14, aa, sh_off);
  let fc_dl2 = eval_cable(uv, vec2<f32>(0.484, 0.672), vec2<f32>(0.392, 0.855) - sw2 * 0.3, vec2<f32>(0.272, 1.030) - sw3 * 0.3, 0.0034, 0.0030, t, 43.0, 1.06, 0.0, 0.10, aa, sh_off);
  let fc_c1 = eval_cable(uv, vec2<f32>(0.506, 0.674), vec2<f32>(0.468, 0.848) + sw1 * 0.25, vec2<f32>(0.428, 1.030) + sw2 * 0.3, 0.0042, 0.0038, t, 44.0, 1.14, 0.0, 0.12, aa, sh_off);
  let fc_c2 = eval_cable(uv, vec2<f32>(0.530, 0.672), vec2<f32>(0.495, 0.840) - sw3 * 0.25, vec2<f32>(0.456, 1.030) - sw1 * 0.3, 0.0040, 0.0036, t, 45.0, 1.14, 0.0, 0.12, aa, sh_off);
  let fc_c3 = eval_cable(uv, vec2<f32>(0.556, 0.650), vec2<f32>(0.526, 0.835) + sw2 * 0.25, vec2<f32>(0.506, 1.030) + sw3 * 0.3, 0.0052, 0.0048, t, 46.0, 1.20, 0.0, 0.16, aa, sh_off);
  let fc_c4 = eval_cable(uv, vec2<f32>(0.580, 0.625), vec2<f32>(0.562, 0.822) - sw1 * 0.25, vec2<f32>(0.558, 1.030) - sw2 * 0.3, 0.0046, 0.0042, t, 47.0, 1.16, 0.0, 0.12, aa, sh_off);
  let fc_c5 = eval_cable(uv, vec2<f32>(0.596, 0.608), vec2<f32>(0.594, 0.820) + sw3 * 0.25, vec2<f32>(0.616, 1.030) + sw1 * 0.3, 0.0036, 0.0032, t, 48.0, 1.08, 0.0, 0.10, aa, sh_off);
  let fc_diag = eval_cable(uv, vec2<f32>(0.586, 0.562), vec2<f32>(0.514, 0.790) - sw2 * 0.25, vec2<f32>(0.394, 1.030) + sw3 * 0.3, 0.0058, 0.0052, t, 49.0, 1.22, 0.0, 0.16, aa, sh_off);
  let fc_r1 = eval_cable(uv, vec2<f32>(0.622, 0.568), vec2<f32>(0.606, 0.808) + sw1 * 0.25, vec2<f32>(0.584, 1.030) - sw1 * 0.25, 0.0032, 0.0028, t, 50.0, 1.06, 0.0, 0.08, aa, sh_off);

  let cable_sh = clamp(
    fc_l1a.sh * 0.75 + fc_l1b.sh * 0.90 + fc_l1c.sh * 0.5 + fc_l2b.sh * 0.45
      + fc_dl1.sh * 0.65 + fc_c1.sh * 0.5 + fc_c3.sh * 0.7 + fc_c4.sh * 0.55 + fc_diag.sh * 0.8,
    0.0,
    0.66,
  );

  // 4. Crisp cool-white dress shirt, collar, shadowed neck & satin black tie.
  let bust = eval_bust(uv, t, cable_sh);
  if (bust.a > 0.001) {
    col = mix(col, bust.rgb, bust.a);
    bloom_a = mix(bloom_a, 0.0, bust.a);
  }

  // 5. Central obsidian mechanical mask / wire-cage helmet.
  let mask = eval_mask(uv, t);
  if (mask.a > 0.001) {
    col = mix(col, mask.rgb, mask.a);
  }

  // 6. Hero foreground armored conduits exploding diagonally out of helmet lugs (crisp gunmetal sheen).
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.376, 0.305), vec2<f32>(0.175, 0.165) + sw1 * 0.4, vec2<f32>(-0.025, -0.020) + sw2 * 0.7, 0.0150, 0.0180, t, 30.0, 1.44, 0.0, 0.65, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.352, 0.365), vec2<f32>(0.158, 0.326) - sw2 * 0.4, vec2<f32>(-0.03, 0.278) + sw1 * 0.6, 0.0108, 0.0132, t, 31.0, 1.38, 0.0, 0.58, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.640, 0.304), vec2<f32>(0.812, 0.170) + sw2 * 0.4, vec2<f32>(0.995, -0.025) + sw3 * 0.7, 0.0102, 0.0124, t, 32.0, 1.38, 0.0, 0.54, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.650, 0.330), vec2<f32>(0.840, 0.200) - sw1 * 0.4, vec2<f32>(1.030, 0.056) - sw2 * 0.6, 0.0118, 0.0148, t, 33.0, 1.42, 0.0, 0.60, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.660, 0.360), vec2<f32>(0.854, 0.278) + sw3 * 0.4, vec2<f32>(1.030, 0.160) + sw1 * 0.6, 0.0080, 0.0098, t, 34.0, 1.30, 0.0, 0.42, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.666, 0.382), vec2<f32>(0.858, 0.336) - sw2 * 0.4, vec2<f32>(1.030, 0.254) - sw3 * 0.6, 0.0086, 0.0102, t, 35.0, 1.32, 0.0, 0.44, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.658, 0.400), vec2<f32>(0.848, 0.386) + sw1 * 0.3, vec2<f32>(1.030, 0.346) + sw2 * 0.5, 0.0100, 0.0110, t, 36.0, 1.34, 0.0, 0.46, aa, vec2<f32>(0.0)));
  col = comp_cable(col, &bloom_a, eval_cable(uv, vec2<f32>(0.652, 0.422), vec2<f32>(0.842, 0.436) - sw3 * 0.3, vec2<f32>(1.030, 0.428) - sw1 * 0.5, 0.0060, 0.0068, t, 37.0, 1.24, 0.0, 0.26, aa, vec2<f32>(0.0)));

  // 7. Foreground shirt-draping cable loops & chin-to-bottom cords (continuous closed loops!).
  col = comp_cable(col, &bloom_a, fc_l2c);
  col = comp_cable(col, &bloom_a, fc_l2a);
  col = comp_cable(col, &bloom_a, fc_l2b);
  col = comp_cable(col, &bloom_a, fc_l1c);
  col = comp_cable(col, &bloom_a, fc_l1a);
  col = comp_cable(col, &bloom_a, fc_l1b);
  col = comp_cable(col, &bloom_a, fc_r1);
  col = comp_cable(col, &bloom_a, fc_c5);
  col = comp_cable(col, &bloom_a, fc_c4);
  col = comp_cable(col, &bloom_a, fc_c3);
  col = comp_cable(col, &bloom_a, fc_c2);
  col = comp_cable(col, &bloom_a, fc_c1);
  col = comp_cable(col, &bloom_a, fc_dl2);
  col = comp_cable(col, &bloom_a, fc_dl1);
  col = comp_cable(col, &bloom_a, fc_diag);

  // 8. Drifting foreground mist veil & monochrome ash motes.
  let fg_mist = bm_volumetric_cloud_layer(uv * 1.25 + vec2<f32>(6.1, 2.7), vec2<f32>(0.50, 0.14), 0.48, 0.50, t * 1.15);
  col = col + SLATE_TINT * (fg_mist.x * 0.014 + fg_mist.y * 0.008) * smoothstep(0.55, 0.0, length(uv - vec2<f32>(0.50, 0.48)) * 0.55);
  let motes = eval_ash_motes(uv, t);
  col = col + STEEL_TINT * (motes * 0.072);

  return vec4<f32>(max(col, vec3<f32>(0.0)) * intensity, clamp(bloom_a, 0.0, 0.35));
}
