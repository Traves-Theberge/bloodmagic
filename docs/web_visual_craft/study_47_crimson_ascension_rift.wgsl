// SPDX-License-Identifier: MIT
// Study 47 — Crimson Ascension Rift (hdr-stdlib v5).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (motion), p1 (intensity), p2 (detail), study_id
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

fn sstep(e0: f32, e1: f32, x: f32) -> f32 {
  return smoothstep(e0, e1, x);
}

fn aa_fill(d: f32, w: f32) -> f32 {
  return 1.0 - smoothstep(-w, w, d);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_ellipse(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let q = p / max(r, vec2<f32>(1e-5));
  let k0 = length(q);
  let k1 = length(p / max(r * r, vec2<f32>(1e-8)));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

fn sd_poly4(p: vec2<f32>, v0: vec2<f32>, v1: vec2<f32>, v2: vec2<f32>, v3: vec2<f32>) -> f32 {
  var d = dot(p - v0, p - v0);
  var s = 1.0;
  let vs = array<vec2<f32>, 4>(v0, v1, v2, v3);
  for (var i = 0; i < 4; i = i + 1) {
    let a = vs[i];
    let b = vs[(i + 1) & 3];
    let e = b - a;
    let w = p - a;
    let pq = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
    d = min(d, dot(pq, pq));
    let c0 = p.y >= a.y;
    let c1 = p.y < b.y;
    let c2 = e.x * w.y > e.y * w.x;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) {
      s = -s;
    }
  }
  return s * sqrt(max(d, 0.0));
}

fn sd_poly5(p: vec2<f32>, v0: vec2<f32>, v1: vec2<f32>, v2: vec2<f32>, v3: vec2<f32>, v4: vec2<f32>) -> f32 {
  var d = dot(p - v0, p - v0);
  var s = 1.0;
  let vs = array<vec2<f32>, 5>(v0, v1, v2, v3, v4);
  for (var i = 0; i < 5; i = i + 1) {
    let a = vs[i];
    let b = vs[(i + 1) % 5];
    let e = b - a;
    let w = p - a;
    let pq = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
    d = min(d, dot(pq, pq));
    let c0 = p.y >= a.y;
    let c1 = p.y < b.y;
    let c2 = e.x * w.y > e.y * w.x;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) {
      s = -s;
    }
  }
  return s * sqrt(max(d, 0.0));
}

fn uv_p(uv: vec2<f32>, sc: vec2<f32>) -> vec2<f32> {
  return (uv - vec2<f32>(0.5)) * sc;
}

// Ornate gothic botanical scrollwork for embroidered cuffs and vertical skirt brocade.
fn brocade_scroll(st: vec2<f32>, detail: f32) -> f32 {
  let u = st.x;
  let v = st.y * detail;
  let w1 = sin(v * 20.0) * 0.30;
  let w2 = sin(v * 20.0 + 2.3) * 0.25;
  let vine1 = 1.0 - sstep(0.032, 0.095, abs(u - w1));
  let vine2 = 1.0 - sstep(0.025, 0.080, abs(u + w2 * 0.88));
  let cy = fract(v * 3.18) - 0.5;
  let sd = select(-1.0, 1.0, sin(v * 20.0) >= 0.0);
  let p_curl = vec2<f32>(u - sd * 0.22, cy * 0.72);
  let curl = (1.0 - sstep(0.032, 0.092, abs(length(p_curl) - 0.20))) * (1.0 - sstep(0.32, 0.50, abs(cy)));
  let cy2 = fract(v * 6.36 + 0.25) - 0.5;
  let leaf = 1.0 - sstep(0.038, 0.095, length(vec2<f32>((u + sd * 0.14) * 1.15, cy2 * 0.82)));
  let bud = 1.0 - sstep(0.032, 0.082, length(vec2<f32>(u - sd * 0.08, cy * 0.85 - 0.17)));
  return clamp(max(max(vine1 * 0.92, vine2 * 0.62), max(max(curl, leaf * 0.72), bud * 0.84)), 0.0, 1.0);
}

// Fine baroque spearhead & crest embroidery on front skirt panel.
fn skirt_center_sigil(p: vec2<f32>, sc: vec2<f32>) -> f32 {
  let c0 = uv_p(vec2<f32>(0.458, 0.730), sc);
  let q = rot2(p - c0, -0.04);
  let sx = abs(q.x);
  var m = 0.0;
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.008), vec2<f32>(0.025, 0.018), vec2<f32>(0.056, -0.002), 0.0026, 0.0010).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.022), vec2<f32>(0.032, 0.044), vec2<f32>(0.020, 0.068), 0.0022, 0.0011).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.006, 0.044), vec2<f32>(0.036, 0.038), vec2<f32>(0.058, 0.064), 0.0018, 0.0009).x, 0.0014));
  m = max(m, aa_fill(abs(length(vec2<f32>(sx, q.y) - vec2<f32>(0.014, 0.030)) - 0.009) - 0.0012, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.004, 0.066), vec2<f32>(0.028, 0.128), vec2<f32>(0.008, 0.205), 0.0019, 0.0010).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.010, 0.102), vec2<f32>(0.038, 0.092), vec2<f32>(0.046, 0.140), 0.0016, 0.0008).x, 0.0014));
  m = max(m, aa_fill(sd_seg(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.010), vec2<f32>(0.0, 0.345)) - 0.0013, 0.0014));
  let ly = q.y - 0.222;
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, ly), vec2<f32>(0.0, 0.132), vec2<f32>(0.013, 0.048), vec2<f32>(0.052, 0.000), 0.0012, 0.0024).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, ly), vec2<f32>(0.0, 0.012), vec2<f32>(0.028, 0.002), vec2<f32>(0.060, -0.022), 0.0017, 0.0009).x, 0.0014));
  m = max(m, aa_fill(abs(length(vec2<f32>(sx, ly) - vec2<f32>(0.0, 0.028)) - 0.009) - 0.0012, 0.0014));
  return m;
}

// Left raised hand (viewer left, graceful upturned palm catching scarlet rift).
fn eval_left_hand(p: vec2<f32>, sc: vec2<f32>, t: f32) -> vec4<f32> {
  let sway = vec2<f32>(sin(t * 0.95) * 0.0025, cos(t * 1.15) * 0.0032);
  let wrist = uv_p(vec2<f32>(0.228, 0.278), sc) + sway;
  let heel  = uv_p(vec2<f32>(0.194, 0.244), sc) + sway;
  let mid   = uv_p(vec2<f32>(0.146, 0.230), sc) + sway;
  let knuc  = uv_p(vec2<f32>(0.106, 0.214), sc) + sway;

  var d = bm_sd_taper_qbez(p, wrist, heel, mid, 0.019, 0.022).x;
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel, mid, knuc, 0.019, 0.011).x, 0.010);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel + vec2<f32>(-0.007, -0.010), uv_p(vec2<f32>(0.180, 0.205), sc) + sway, uv_p(vec2<f32>(0.202, 0.188), sc) + sway, 0.0070, 0.0030).x, 0.005);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.005, -0.005), uv_p(vec2<f32>(0.086, 0.186), sc) + sway, uv_p(vec2<f32>(0.062, 0.156), sc) + sway, 0.0058, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.001, 0.000), uv_p(vec2<f32>(0.072, 0.198), sc) + sway, uv_p(vec2<f32>(0.044, 0.174), sc) + sway, 0.0062, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.001, 0.006), uv_p(vec2<f32>(0.078, 0.214), sc) + sway, uv_p(vec2<f32>(0.056, 0.200), sc) + sway, 0.0054, 0.0020).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, mid + vec2<f32>(-0.014, 0.009), uv_p(vec2<f32>(0.098, 0.232), sc) + sway, uv_p(vec2<f32>(0.074, 0.222), sc) + sway, 0.0048, 0.0018).x, 0.004);

  let palm_pt = uv_p(vec2<f32>(0.168, 0.220), sc) + sway;
  let palm_up = sstep(0.022, -0.020, p.y - palm_pt.y) * exp(-dot((p - palm_pt) * vec2<f32>(0.85, 1.35), (p - palm_pt) * vec2<f32>(0.85, 1.35)) * 420.0);
  let ndl = clamp((palm_pt.y - p.y) * 28.0 + (p.x - palm_pt.x) * 6.0 - 0.1, -1.0, 1.0);
  let tip_dark = sstep(0.06, 0.12, length(p - palm_pt));
  return vec4<f32>(d, clamp(palm_up * 1.6, 0.0, 1.0), ndl, tip_dark);
}

// Right raised hand (viewer right, ecstatic reach against dark storm clouds).
fn eval_right_hand(p: vec2<f32>, sc: vec2<f32>, t: f32) -> vec4<f32> {
  let sway = vec2<f32>(sin(t * 0.95 + 1.1) * 0.0025, cos(t * 1.15 + 0.7) * 0.0032);
  let wrist = uv_p(vec2<f32>(0.742, 0.176), sc) + sway;
  let heel  = uv_p(vec2<f32>(0.774, 0.140), sc) + sway;
  let mid   = uv_p(vec2<f32>(0.822, 0.118), sc) + sway;
  let knuc  = uv_p(vec2<f32>(0.862, 0.096), sc) + sway;

  var d = bm_sd_taper_qbez(p, wrist, heel, mid, 0.020, 0.022).x;
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel, mid, knuc, 0.020, 0.011).x, 0.010);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel + vec2<f32>(0.004, -0.012), uv_p(vec2<f32>(0.785, 0.096), sc) + sway, uv_p(vec2<f32>(0.776, 0.068), sc) + sway, 0.0070, 0.0030).x, 0.005);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, mid + vec2<f32>(0.004, -0.011), uv_p(vec2<f32>(0.830, 0.064), sc) + sway, uv_p(vec2<f32>(0.854, 0.028), sc) + sway, 0.0058, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.006, -0.007), uv_p(vec2<f32>(0.878, 0.056), sc) + sway, uv_p(vec2<f32>(0.908, 0.032), sc) + sway, 0.0060, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.002, -0.001), uv_p(vec2<f32>(0.900, 0.070), sc) + sway, uv_p(vec2<f32>(0.936, 0.054), sc) + sway, 0.0052, 0.0020).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.004, 0.007), uv_p(vec2<f32>(0.916, 0.092), sc) + sway, uv_p(vec2<f32>(0.952, 0.080), sc) + sway, 0.0048, 0.0018).x, 0.004);

  let palm_pt = uv_p(vec2<f32>(0.785, 0.122), sc) + sway;
  let palm_up = sstep(0.022, -0.018, p.y - palm_pt.y) * exp(-dot((p - palm_pt) * vec2<f32>(0.9, 1.4), (p - palm_pt) * vec2<f32>(0.9, 1.4)) * 340.0);
  let ndl = clamp((palm_pt.y - p.y) * 28.0 - (p.x - palm_pt.x) * 6.0 - 0.1, -1.0, 1.0);
  let tip_dark = sstep(0.06, 0.13, length(p - palm_pt));
  return vec4<f32>(d, clamp(palm_up * 1.5, 0.0, 1.0), ndl, tip_dark);
}

// Sharp gothic almond eye SDF formed by intersecting curved upper & lower eyelid arcs.
fn sd_almond_eye(ep: vec2<f32>, hw: f32, top_h: f32, bot_h: f32, tilt_up: f32) -> f32 {
  let u = ep.x / max(hw, 1e-4);
  let arch = max(1.0 - u * u, 0.0);
  let y_center = u * tilt_up;
  let y_top = y_center - top_h * bm_pow_safe(arch, 0.72);
  let y_bot = y_center + bot_h * bm_pow_safe(arch, 0.85);
  let dy = max(y_top - ep.y, ep.y - y_bot);
  return max(abs(ep.x) - hw, dy);
}

fn eval_rosary(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w: f32) -> f32 {
  let q = bm_sd_taper_qbez(p, a, b, c, w, w);
  let beads = 0.60 + 0.40 * sin(q.y * 135.0);
  return aa_fill(q.x + (1.0 - beads) * w * 0.55, 0.0012);
}

fn rain_layer(uv: vec2<f32>, cols: f32, speed: f32, slant: f32, seed: f32, t: f32, width_k: f32, len_k: f32) -> vec2<f32> {
  let rp = vec2<f32>(uv.x + uv.y * slant, uv.y);
  let cx = floor(rp.x * cols);
  let h0 = bm_hash21(vec2<f32>(cx, seed));
  let h1 = bm_hash21(vec2<f32>(cx + 19.7, seed * 1.7));
  let fx = fract(rp.x * cols) - 0.5 + (h0 - 0.5) * 0.42;
  let y_flow = fract(rp.y * (0.72 + h1 * 0.72) - t * speed * (0.72 + h0 * 0.52) + h1 * 13.7);
  let on_flag = sstep(0.46, 0.52, h0);
  let head = sstep(0.0, 0.032, y_flow) * sstep(len_k, 0.032, y_flow);
  let line = exp(-abs(fx) * width_k) * head * on_flag;
  let tip = exp(-abs(fx) * (width_k * 0.85)) * exp(-bm_sq((y_flow - 0.032) * 38.0)) * on_flag;
  return vec2<f32>(line, tip);
}

fn palm_drip(uv: vec2<f32>, sc: vec2<f32>, origin: vec2<f32>, fall_len: f32, phase: f32, t: f32, r_drop: f32) -> f32 {
  let frac = fract(t * 0.42 + phase);
  let drop_y = origin.y + frac * frac * fall_len;
  let pt = uv_p(uv, sc);
  let orig_p = uv_p(origin, sc);
  let dp = uv_p(vec2<f32>(origin.x, drop_y), sc);
  let tail_top = mix(orig_p.y, dp.y - 0.022, sstep(0.32, 0.88, frac));
  let tail_d = sd_seg(pt, vec2<f32>(orig_p.x, tail_top), dp) - r_drop * 0.24;
  let bead_d = sd_ellipse(pt - dp, vec2<f32>(r_drop, r_drop * 1.65));
  let fade = sstep(0.0, 0.06, frac) * sstep(1.0, 0.84, frac);
  return max(aa_fill(bead_d, 0.0018), aa_fill(tail_d, 0.0016) * 0.62) * fade;
}

// Shade dark obsidian velvet-wool cloth with volumetric fold normals, Fresnel rim, sheen & brush texture.
fn shade_robe_cloth(
  base_uv: vec2<f32>,
  drape_dir: vec2<f32>,
  fold_freq: f32,
  crease_depth: f32,
  ao: f32,
  rim_edge: f32,
  brush_scale: f32,
  t: f32,
  intensity: f32,
) -> vec3<f32> {
  let n_fold = bm_cloth_fold_normal(base_uv, drape_dir, fold_freq, crease_depth, t * 0.9);
  let v_dir = vec3<f32>(0.0, 0.0, 1.0);
  let l_back = normalize(vec3<f32>(-0.08, 0.72, -0.68));
  let l_rift = normalize(vec3<f32>(0.02, 0.86, 0.42));
  let l_sky = normalize(vec3<f32>(-0.26, 0.56, 0.78));
  let tang = normalize(vec3<f32>(drape_dir.x, drape_dir.y, 0.08));

  let brush = bm_painterly_brush(base_uv, drape_dir, brush_scale, 0.42);
  let base_alb = mix(vec3<f32>(0.0020, 0.0020, 0.0032), vec3<f32>(0.0052, 0.0046, 0.0072), brush);

  let ndv = clamp(dot(n_fold, v_dir), 0.0, 1.0);
  let ndl_rift = max(dot(n_fold, l_rift), 0.0);
  let ndl_sky = max(dot(n_fold, l_sky), 0.0);
  let crease_shade = clamp(0.62 + 0.38 * n_fold.z, 0.0, 1.0);
  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.03, 0.02, 0.03)).x;
  let sheen_back = bm_silk_sheen_brdf(n_fold, v_dir, l_back, tang, 0.54);
  let sheen_sky = bm_silk_sheen_brdf(n_fold, v_dir, l_sky, tang, 0.68);

  let fill = vec3<f32>(0.0105, 0.0118, 0.0175) * ndl_sky * 0.72
           + vec3<f32>(0.0032, 0.0010, 0.0020) * ndl_rift * 0.38 * intensity;
  let velvet_sheen = vec3<f32>(0.015, 0.003, 0.005) * clamp(sheen_back * 0.08, 0.0, 0.24)
                   + vec3<f32>(0.011, 0.012, 0.019) * clamp(sheen_sky * 0.09, 0.0, 0.24);
  let fold_rim = bm_crimson_ruby_ramp(0.72) * fres * 0.14 * rim_edge * intensity;
  return (base_alb + fill + velvet_sheen) * crease_shade * (1.0 - ao) + fold_rim;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let sc = res / min_d;
  let uv = in.uv;
  let p = uv_p(uv, sc);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);
  let aa = max(1.2 / min_d, 0.0010);

  // ================================================================
  // 1. VOLUMETRIC CRIMSON RIFT & BACKLIT RUBY STORM CLOUDS
  // ================================================================
  let light_rift = vec2<f32>(0.55, 0.19);
  let swirl = vec2<f32>(sin(t * 0.32 + uv.y * 2.4) * 0.018, -t * 0.024);
  let vc_main = bm_volumetric_cloud_layer(uv * vec2<f32>(1.05, 1.08) + swirl, light_rift, 1.08, 0.62, t * 1.15);
  let vc_high = bm_volumetric_cloud_layer(uv * vec2<f32>(1.92, 1.85) + vec2<f32>(0.21, -0.06) - swirl * 0.6, vec2<f32>(0.53, 0.23), 0.90, 0.68, -t * 0.92);
  let sky_brush = bm_painterly_brush(uv, vec2<f32>(0.78, 0.62), 7.5 * detail, 0.36);

  let drift = vec2<f32>(t * 0.018, -t * 0.020);
  let warp_q = vec2<f32>(
    bm_vnoise(p * (3.6 * detail) + drift + vec2<f32>(1.9, 3.1)) + 0.5 * bm_vnoise(p * (7.2 * detail) + drift),
    bm_vnoise(p * (3.6 * detail) - drift * 0.7 + vec2<f32>(6.3, 2.4)) + 0.5 * bm_vnoise(p * (7.2 * detail) - drift)
  ) * 0.66 - vec2<f32>(0.5);
  let cloud_n1 = bm_fbm4(p * (4.2 * detail) + warp_q * 0.92 + drift);
  let cloud_r1 = bm_ridge3_spatial(vec3<f32>(p * (3.9 * detail) + warp_q * 0.60, t * 0.052));
  let vol_dens = clamp(vc_main.x * 0.58 + vc_high.x * 0.26 + cloud_n1 * 0.24, 0.0, 1.0);
  let vol_rim = clamp(vc_main.y * 0.62 + vc_high.y * 0.42, 0.0, 3.0);
  let billow = vol_dens * 0.62 + cloud_r1 * 0.38;

  // Sculpted primary crimson rift aligned with ref (top col 0.45..0.72, chalice flare 0.34..0.72).
  let col_d = sd_seg(uv * sc, vec2<f32>(0.598, -0.01) * sc, vec2<f32>(0.548, 0.24) * sc) - 0.128;
  let top_w = sd_ellipse((uv - vec2<f32>(0.605, 0.030)) * sc, vec2<f32>(0.132, 0.068));
  let chalice_d = sd_ellipse((uv - vec2<f32>(0.515, 0.268)) * sc, vec2<f32>(0.212, 0.120));
  let wing_l = sd_seg(uv * sc, vec2<f32>(0.345, 0.198) * sc, vec2<f32>(0.485, 0.255) * sc) - 0.028;
  let wing_ul = sd_seg(uv * sc, vec2<f32>(0.04, 0.192) * sc, vec2<f32>(0.215, 0.214) * sc) - 0.014;
  let tear_ur = sd_seg(uv * sc, vec2<f32>(0.850, 0.228) * sc, vec2<f32>(1.030, 0.188) * sc) - 0.016;
  var raw_rift = bm_smin_poly(col_d, top_w, 0.045);
  raw_rift = bm_smin_poly(raw_rift, chalice_d, 0.048);
  raw_rift = bm_smin_poly(raw_rift, wing_l, 0.036);
  let bite_r = sd_ellipse((uv - vec2<f32>(0.768, 0.122)) * sc, vec2<f32>(0.145, 0.096));
  let bite_l = sd_ellipse((uv - vec2<f32>(0.312, 0.098)) * sc, vec2<f32>(0.172, 0.138));
  let bite_r2 = sd_ellipse((uv - vec2<f32>(0.865, 0.165)) * sc, vec2<f32>(0.110, 0.072));
  raw_rift = max(raw_rift, -min(min(bite_r, bite_l), bite_r2));
  raw_rift = min(raw_rift, min(tear_ur, wing_ul));

  // Secondary storm-cloud crimson breaks softly layered behind billowing dark clouds.
  let sec_mr_d = length((uv - vec2<f32>(0.820, 0.625)) * vec2<f32>(3.6, 10.5)) - 1.0;
  let sec_ml_d = length((uv - vec2<f32>(0.060, 0.545)) * vec2<f32>(6.0, 12.0)) - 1.0;
  let sec_elb_d = length((uv - vec2<f32>(0.295, 0.665)) * vec2<f32>(6.2, 12.0)) - 1.0;
  let sec_env = clamp(max(max(sstep(0.45, -0.45, sec_mr_d), sstep(0.35, -0.40, sec_ml_d)), sstep(0.40, -0.45, sec_elb_d)), 0.0, 1.0);
  let sec_carve = sstep(0.60, 0.86, cloud_r1) * sstep(0.36, 0.74, cloud_n1);
  let sec_rim = sstep(0.50, 0.76, cloud_r1) * sstep(0.38, 0.70, vol_dens) * sec_env;
  let sec_open = sec_carve * sec_env;

  let rift_field = (-raw_rift * 5.8) + (billow - 0.49) * 1.48;
  let rift_open = sstep(0.02, 0.068, rift_field);
  let rift_rim = sstep(-0.12, 0.03, rift_field) * (1.0 - sstep(0.055, 0.19, rift_field));
  let rift_pulse = 0.94 + 0.08 * sin(t * 1.45 + cloud_r1 * 2.2);
  let main_halo_zone = sstep(0.50, 0.14, uv.y) * sstep(0.42, 0.06, abs(uv.x - 0.54));

  // Cool slate-charcoal storm clouds matched to ref UL/ML/MR luminance & chromatic balance.
  let cloud_v = sstep(0.0, 0.92, uv.y);
  let cloud_dark = mix(vec3<f32>(0.0155, 0.0132, 0.0218), vec3<f32>(0.0185, 0.0172, 0.0268), cloud_v);
  let cloud_mid  = mix(vec3<f32>(0.0345, 0.0315, 0.0455), vec3<f32>(0.0435, 0.0398, 0.0560), cloud_v);
  let cloud_lift = clamp(0.28 + 0.72 * vol_dens * (0.72 + 0.28 * sky_brush) + 0.24 * cloud_n1, 0.0, 1.0);
  var sky = mix(cloud_dark, cloud_mid, cloud_lift);
  let cloud_ridge = sstep(0.42, 0.88, cloud_r1) * (1.0 - vol_dens * 0.35) * 0.024;
  sky = sky + vec3<f32>(cloud_ridge * 0.72, cloud_ridge * 0.68, cloud_ridge * 0.92);

  // Henyey-Greenstein crimson rim backlight bleeding through billowing storm edges.
  let glow_d = length((uv - vec2<f32>(0.54, 0.21)) * vec2<f32>(1.48, 1.18));
  let hg_back = exp(-glow_d * glow_d * 11.0) * (0.14 + 0.14 * vol_rim) * intensity * rift_pulse;
  sky = sky + bm_crimson_agx(hg_back) + bm_crimson_ruby_ramp(0.64) * vol_rim * sstep(0.56, 0.12, glow_d) * 0.18 * intensity;

  let sec_col = bm_crimson_ruby_ramp(clamp(0.64 + 0.28 * cloud_r1, 0.0, 1.0)) * (0.62 * intensity * rift_pulse);
  sky = sky + bm_crimson_ruby_ramp(0.56) * sec_rim * (0.28 + 0.18 * vol_rim) * intensity;
  sky = mix(sky, sec_col, sec_open * 0.64);

  let rim_col = bm_crimson_ruby_ramp(clamp(0.55 + 0.40 * cloud_r1, 0.0, 1.0)) * (0.76 + 0.30 * vol_rim) * intensity * rift_pulse;
  let rift_core_t = clamp(0.76 + 0.22 * rift_field + 0.10 * cloud_r1, 0.0, 1.0);
  let rift_col = bm_crimson_ruby_ramp(rift_core_t) * (1.20 * intensity * rift_pulse)
               + bm_crimson_agx(0.52 * main_halo_zone * sstep(0.06, 0.48, rift_field) * intensity);

  sky = sky + rim_col * rift_rim;
  sky = mix(sky, rift_col, rift_open);

  // Striated pink-ruby low horizon cloud wisps framing pine treeline.
  let hor_band = sstep(0.76, 0.92, uv.y) * sstep(1.0, 0.89, uv.y);
  let hor_wisp = sstep(0.46, 0.78, bm_vnoise(vec2<f32>(p.x * 7.8, p.y * 22.0) + vec2<f32>(t * 0.018, 0.0)) * 0.62 + bm_vnoise(vec2<f32>(p.x * 18.0, p.y * 40.0)) * 0.38);
  let hor_sides = sstep(0.16, 0.38, abs(uv.x - 0.50));
  sky = sky + vec3<f32>(0.36, 0.048, 0.105) * hor_wisp * hor_band * hor_sides * intensity;
  sky = sky + vec3<f32>(0.056, 0.019, 0.038) * sstep(0.75, 0.99, uv.y) * hor_sides;

  var col = sky;
  var bloom_m = clamp(rift_open * (0.20 + 0.24 * main_halo_zone) + rift_rim * 0.26 + sec_open * 0.18 + sec_rim * 0.12, 0.0, 1.0);

  // Organic leafy foliage silhouette at bottom corners (isotropic cluster breakup).
  let t_env_l = sstep(0.25, 0.0, uv.x);
  let t_env_r = sstep(0.75, 1.0, uv.x);
  let t_env = max(t_env_l, t_env_r);
  let t_jag = bm_vnoise(vec2<f32>(uv.x * 42.0, 2.3)) * 0.036
            + bm_vnoise(vec2<f32>(uv.x * 104.0, 7.1)) * 0.022
            + bm_vnoise(vec2<f32>(uv.x * 210.0, 11.4)) * 0.012;
  let tree_y = 0.996 - sstep(0.02, 0.92, t_env) * (0.044 + t_jag);
  let canopy = bm_fbm4(uv * vec2<f32>(62.0, 88.0) + vec2<f32>(3.1, 7.4));
  let tree_m = sstep(tree_y - 0.014, tree_y + 0.008, uv.y + (canopy - 0.5) * 0.030) * sstep(0.05, 0.20, t_env);
  col = mix(col, vec3<f32>(0.0028, 0.0034, 0.0058), tree_m);
  bloom_m = mix(bloom_m, 0.0, tree_m);

  // Far cool storm rain & midground crimson rain sheets.
  let r_far = rain_layer(uv, 92.0, 1.85, 0.14, 11.3, t, 48.0, 0.26);
  let r_far2 = rain_layer(uv, 152.0, 2.45, 0.15, 29.1, t, 58.0, 0.20);
  col = col + vec3<f32>(0.064, 0.062, 0.078) * (r_far.x * 0.56 + r_far2.x * 0.36);

  let r_red_bg = rain_layer(uv, 32.0, 1.28, 0.12, 47.7, t, 76.0, 0.32);
  let r_red_bg_m = r_red_bg.x * (0.34 + 0.66 * sstep(0.46, 0.08, abs(uv.x - 0.50)));
  col = col + bm_crimson_ruby_ramp(0.84) * r_red_bg_m * 0.40 * intensity;
  bloom_m = max(bloom_m, clamp(r_red_bg_m * 0.52, 0.0, 1.0));

  // ================================================================
  // 2. FIGURE KINEMATICS, ANISOTROPIC BACK HAIR & SWAYING TASSEL RIBBON
  // ================================================================
  let breath = sin(t * 1.25) * 0.0024;
  let pf = p + vec2<f32>(0.0, breath);

  // Organic wind-drapery ripple softly animating robe folds & hems.
  let cloth_w = vec2<f32>(
    sin(pf.y * 12.0 + pf.x * 4.5 + t * 1.15) * 0.0052 + (bm_vnoise(pf * 7.8 + vec2<f32>(0.0, -t * 0.22)) - 0.5) * 0.0065,
    cos(pf.x * 14.0 - pf.y * 4.0 + t * 0.95) * 0.0040 + (bm_vnoise(pf * 8.4 + vec2<f32>(3.7, t * 0.18)) - 0.5) * 0.0050
  );
  let pc = pf + cloth_w;

  // Flowing dark espresso-burgundy hair veil hugging head & shoulders with anisotropic strands.
  let hc_back = uv_p(vec2<f32>(0.494, 0.340), sc);
  let hb_rel = rot2(pf - hc_back, 0.08);
  let hb_crown = sd_ellipse(hb_rel, vec2<f32>(0.104, 0.102));
  let hb_sway = sin(pf.y * 18.0 + t * 1.4) * 0.0045 * sstep(0.32, 0.48, uv.y);
  let hb_drape = sd_poly4(pf + vec2<f32>(hb_sway, 0.0),
    uv_p(vec2<f32>(0.404, 0.322), sc),
    uv_p(vec2<f32>(0.586, 0.312), sc),
    uv_p(vec2<f32>(0.612, 0.495), sc),
    uv_p(vec2<f32>(0.376, 0.492), sc)
  );
  var hair_back_all = bm_smin_poly(hb_crown, hb_drape, 0.026);
  let hw_l = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.406, 0.328), sc), uv_p(vec2<f32>(0.376, 0.398), sc), uv_p(vec2<f32>(0.362 + hb_sway * 1.4, 0.470), sc), 0.014, 0.0020).x;
  let hw_r = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.582, 0.318), sc), uv_p(vec2<f32>(0.614, 0.392), sc), uv_p(vec2<f32>(0.626 + hb_sway * 1.4, 0.472), sc), 0.014, 0.0020).x;
  hair_back_all = bm_smin_poly(hair_back_all, min(hw_l, hw_r), 0.012);
  let hair_back_m = aa_fill(hair_back_all, aa);
  let hb_tan = normalize(vec2<f32>(hb_rel.x * 0.55, 1.0));
  let h_l_dir = normalize(vec3<f32>(-0.08, 0.72, -0.62));
  let h_back_aniso = bm_hair_strand_aniso(hb_rel * 1.3, hb_tan, vec3<f32>(0.0, 0.0, 1.0), h_l_dir, 0.14, 1.7);
  let h_crown_rim = sstep(-0.007, 0.001, hair_back_all) * sstep(0.010, -0.001, hair_back_all) * sstep(0.45, 0.25, uv.y);
  let hair_back_col = vec3<f32>(0.010, 0.0045, 0.0068)
                    + vec3<f32>(0.040, 0.0065, 0.011) * h_back_aniso.x * sstep(0.46, 0.27, uv.y)
                    + bm_crimson_ruby_ramp(0.84) * (h_back_aniso.y * 0.22 * sstep(0.42, 0.27, uv.y) + h_crown_rim * 1.18);
  col = mix(col, hair_back_col, hair_back_m);
  bloom_m = mix(bloom_m, clamp(h_crown_rim * 0.72, 0.0, 1.0), hair_back_m);

  // Hanging embroidered scarf ribbon & gold diamond tassel behind right arm.
  let sway_p = sin(t * 1.65) * 0.0055;
  let rib_d = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.654, 0.486), sc), uv_p(vec2<f32>(0.666 + sway_p * 0.5, 0.556), sc), uv_p(vec2<f32>(0.660 + sway_p, 0.625), sc), 0.0052, 0.0022).x;
  let rib_edge = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.654, 0.486), sc), uv_p(vec2<f32>(0.668 + sway_p * 0.5, 0.556), sc), uv_p(vec2<f32>(0.660 + sway_p, 0.622), sc), 0.0014, 0.0010).x;
  let tas_c = uv_p(vec2<f32>(0.660 + sway_p, 0.646), sc);
  let tas_d = abs(pf.x - tas_c.x) * 1.45 + abs(pf.y - tas_c.y) - 0.011;
  let rib_m = aa_fill(min(rib_d, tas_d), aa);
  let tas_gold_m = max(aa_fill(rib_edge, aa), aa_fill(tas_d + 0.003, aa) * 0.85);
  col = mix(col, vec3<f32>(0.008, 0.005, 0.007), rib_m);
  col = mix(col, vec3<f32>(0.34, 0.16, 0.036) + bm_crimson_agx(0.14), tas_gold_m * rib_m);
  bloom_m = mix(bloom_m, 0.0, rib_m);

  // ================================================================
  // 3. LOWER SKIRT (DRAPED PLEAT NORMALS + BRUSHED GOLD BROCADE)
  // ================================================================
  let sk_sway = sin(uv.y * 8.0 - t * 1.2) * 0.004 * sstep(0.72, 1.0, uv.y);
  let skirt_d = sd_poly4(pc + vec2<f32>(sk_sway, 0.0),
    uv_p(vec2<f32>(0.348, 0.706), sc),
    uv_p(vec2<f32>(0.580, 0.706), sc),
    uv_p(vec2<f32>(0.718, 1.028), sc),
    uv_p(vec2<f32>(0.242, 1.028), sc)
  ) - 0.005;
  let skirt_m = aa_fill(skirt_d, aa);
  let sk_u = (uv.x - 0.468) / max(0.12 + (uv.y - 0.70) * 0.36, 0.08);
  let sk_cinch_ao = sstep(0.78, 0.706, uv.y) * 0.38;
  let sk_edge_band = sstep(-0.007, 0.001, skirt_d) * sstep(0.012, -0.001, skirt_d);
  let sk_rim_k = sk_edge_band * (sstep(0.50, 0.24, uv.x) * 0.60 + sstep(0.50, 0.72, uv.x) * 0.72);
  var skirt_col = shade_robe_cloth(
    pc,
    normalize(vec2<f32>((uv.x - 0.468) * 0.42, 1.0)),
    2.9 * detail,
    0.58,
    sk_cinch_ao,
    0.55,
    12.0 * detail,
    t,
    intensity,
  );
  skirt_col = skirt_col + bm_crimson_ruby_ramp(0.80) * sk_rim_k * 0.38 * intensity;

  let gilt_brush = bm_painterly_brush(pc, vec2<f32>(0.35, 0.94), 22.0 * detail, 0.48);
  let gold_base = vec3<f32>(0.15, 0.102, 0.026) * (0.78 + 0.42 * gilt_brush);
  let gold_lit  = vec3<f32>(0.38, 0.245, 0.058) * (0.82 + 0.36 * gilt_brush) + bm_crimson_agx(0.04);

  let cen_sig = skirt_center_sigil(pf + vec2<f32>(sk_sway * 0.5, 0.0), sc);
  let left_band_x = mix(0.326, 0.278, sstep(0.75, 1.00, uv.y));
  let lb_dist = abs(uv.x - left_band_x);
  let lb_env = sstep(0.75, 0.79, uv.y) * aa_fill(lb_dist - 0.015, aa);
  let lb_trim = aa_fill(abs(lb_dist - 0.0145) - 0.0014, aa) * sstep(0.75, 0.79, uv.y);
  let lb_fil = brocade_scroll(vec2<f32>((uv.x - left_band_x) / 0.015, uv.y), detail) * lb_env;

  let right_band_x = mix(0.576, 0.664, sstep(0.74, 1.00, uv.y));
  let rb_dist = abs(uv.x - right_band_x);
  let rb_env = sstep(0.73, 0.77, uv.y) * aa_fill(rb_dist - 0.026, aa);
  let rb_trim = aa_fill(abs(rb_dist - 0.025) - 0.0015, aa) * sstep(0.73, 0.77, uv.y);
  let rb_fil = brocade_scroll(vec2<f32>((uv.x - right_band_x) / 0.026, uv.y + 0.14), detail) * rb_env;

  let sk_gold = clamp(max(max(cen_sig * 0.72, max(lb_trim * 0.80, lb_fil * 0.58)), max(rb_trim * 0.82, rb_fil * 0.60)), 0.0, 1.0);
  let sk_gold_col = mix(gold_base, gold_lit, 0.25 + 0.75 * sstep(0.98, 0.74, uv.y));
  let skirt_final = mix(skirt_col, sk_gold_col * (0.50 + 0.50 * sstep(0.80, 0.0, abs(sk_u))), sk_gold * 0.76);
  col = mix(col, skirt_final, skirt_m);
  bloom_m = mix(bloom_m, 0.0, skirt_m);

  // ================================================================
  // 4. ORGANIC DRAPED BELL SLEEVES & TORSO (bm_cloth_fold_normal)
  // ================================================================
  // Measured ref left bell sleeve: tight cuff at wrist (0.228,0.278)->(0.104,0.466), hanging drape to (0.238,0.556)->(0.350,0.618).
  let lsl_top_a = uv_p(vec2<f32>(0.372, 0.452), sc);
  let lsl_top_b = uv_p(vec2<f32>(0.234, 0.268), sc);
  let lsl_bot_a = uv_p(vec2<f32>(0.104, 0.462), sc);
  let lsl_bot_b = uv_p(vec2<f32>(0.236, 0.558), sc);
  let lsl_in_a  = uv_p(vec2<f32>(0.352, 0.620), sc);
  let lsl_d_raw = sd_poly5(pc, lsl_top_a, lsl_top_b, lsl_bot_a, lsl_bot_b, lsl_in_a) - 0.011;
  let lsl_drape_arc = sd_ellipse(rot2(pc - uv_p(vec2<f32>(0.238, 0.460), sc), -0.52), vec2<f32>(0.084, 0.148));
  let lsl_d = bm_smin_poly(lsl_d_raw, lsl_drape_arc, 0.024);
  let lsl_m = aa_fill(lsl_d, aa);

  // Measured ref right bell sleeve: cuff (0.734,0.162)->(0.876,0.340), hem curving to (0.778,0.492)->(0.620,0.568).
  let rsl_top_a = uv_p(vec2<f32>(0.582, 0.426), sc);
  let rsl_top_b = uv_p(vec2<f32>(0.734, 0.162), sc);
  let rsl_bot_a = uv_p(vec2<f32>(0.876, 0.340), sc);
  let rsl_bot_b = uv_p(vec2<f32>(0.778, 0.492), sc);
  let rsl_in_a  = uv_p(vec2<f32>(0.618, 0.568), sc);
  let rsl_d_raw = sd_poly5(pc, rsl_top_a, rsl_top_b, rsl_bot_a, rsl_bot_b, rsl_in_a) - 0.011;
  let rsl_drape_arc = sd_ellipse(rot2(pc - uv_p(vec2<f32>(0.728, 0.372), sc), 0.55), vec2<f32>(0.084, 0.156));
  let rsl_d = bm_smin_poly(rsl_d_raw, rsl_drape_arc, 0.024);
  let rsl_m = aa_fill(rsl_d, aa);

  let torso_d = sd_poly4(pc,
    uv_p(vec2<f32>(0.346, 0.452), sc),
    uv_p(vec2<f32>(0.590, 0.440), sc),
    uv_p(vec2<f32>(0.580, 0.710), sc),
    uv_p(vec2<f32>(0.348, 0.710), sc)
  ) - 0.010;
  let torso_m = aa_fill(torso_d, aa);

  // Left sleeve shading with broad sculptural bm_cloth_fold_normal, crease AO & ornate brocade cuff.
  let lsl_vec = lsl_bot_a - lsl_top_b;
  let lsl_dir = normalize(lsl_vec);
  let lsl_nrm = vec2<f32>(lsl_dir.y, -lsl_dir.x);
  let lsl_in_dir = select(-lsl_nrm, lsl_nrm, dot(lsl_top_a - lsl_top_b, lsl_nrm) > 0.0);
  let lsl_rel = pc - lsl_top_b;
  let lsl_along = dot(lsl_rel, lsl_dir) / max(length(lsl_vec), 1e-4);
  let lsl_in = dot(lsl_rel, lsl_in_dir);
  let lsl_elbow_ao = exp(-dot(pf - uv_p(vec2<f32>(0.295, 0.520), sc), pf - uv_p(vec2<f32>(0.295, 0.520), sc)) * 88.0) * 0.52;
  let lsl_rim_outer = sstep(-0.007, 0.001, lsl_d) * sstep(0.011, -0.001, lsl_d) * sstep(0.49, 0.25, uv.y) * sstep(0.10, 0.26, uv.x);
  let lsl_rim_shoulder = aa_fill(sd_seg(pc, lsl_top_a, lsl_top_b) - 0.006, 0.009) * sstep(0.42, 0.24, uv.y);
  var lsl_col = shade_robe_cloth(pc, normalize(lsl_in_dir * 0.85 + lsl_dir * 0.22), 2.8 * detail, 0.62, lsl_elbow_ao, 0.65, 13.0 * detail, t, intensity);
  let lcuff_cav = aa_fill(sd_ellipse(rot2(pf - uv_p(vec2<f32>(0.214, 0.292), sc), -0.52), vec2<f32>(0.028, 0.056)), 0.011);
  lsl_col = mix(lsl_col, vec3<f32>(0.014, 0.010, 0.014), lcuff_cav * 0.52);
  let lc_w = 0.045;
  let lc_in_band = sstep(0.002, 0.005, lsl_in) * sstep(lc_w + 0.003, lc_w - 0.002, lsl_in) * sstep(-0.02, 0.04, lsl_along) * sstep(1.02, 0.96, lsl_along);
  let lc_border = max(aa_fill(abs(lsl_in - 0.006) - 0.0019, aa), aa_fill(abs(lsl_in - lc_w) - 0.0023, aa)) * sstep(-0.02, 0.04, lsl_along) * sstep(1.02, 0.96, lsl_along);
  let lc_scroll = brocade_scroll(vec2<f32>((lsl_in - lc_w * 0.54) / (lc_w * 0.50), lsl_along * 1.25), detail) * lc_in_band;
  let lc_hot = sstep(0.36, 0.02, lsl_along);
  let lc_gold_col = mix(gold_base, mix(gold_lit, bm_crimson_ruby_ramp(0.90), lc_hot * 0.38), lc_hot * 0.65 + 0.22);
  lsl_col = mix(lsl_col, lc_gold_col, clamp(max(lc_border * 0.92, lc_scroll * 0.86), 0.0, 1.0));
  let lsl_rim_k = clamp(max(lsl_rim_outer, lsl_rim_shoulder * 0.72), 0.0, 1.0);
  lsl_col = lsl_col + bm_crimson_ruby_ramp(0.90) * lsl_rim_k * 0.86 * intensity;

  // Right sleeve shading with broad sculptural bm_cloth_fold_normal, crease AO & ornate brocade cuff.
  let rsl_vec = rsl_bot_a - rsl_top_b;
  let rsl_dir = normalize(rsl_vec);
  let rsl_nrm = vec2<f32>(-rsl_dir.y, rsl_dir.x);
  let rsl_in_dir = select(-rsl_nrm, rsl_nrm, dot(rsl_top_a - rsl_top_b, rsl_nrm) > 0.0);
  let rsl_rel = pc - rsl_top_b;
  let rsl_along = dot(rsl_rel, rsl_dir) / max(length(rsl_vec), 1e-4);
  let rsl_in = dot(rsl_rel, rsl_in_dir);
  let rsl_elbow_ao = exp(-dot(pf - uv_p(vec2<f32>(0.680, 0.458), sc), pf - uv_p(vec2<f32>(0.680, 0.458), sc)) * 88.0) * 0.52;
  let rsl_rim_outer = sstep(-0.007, 0.001, rsl_d) * sstep(0.011, -0.001, rsl_d) * sstep(0.42, 0.16, uv.y) * sstep(0.88, 0.70, uv.x);
  let rsl_rim_shoulder = aa_fill(sd_seg(pc, rsl_top_a, rsl_top_b) - 0.006, 0.009) * sstep(0.36, 0.14, uv.y);
  var rsl_col = shade_robe_cloth(pc, normalize(rsl_in_dir * 0.85 + rsl_dir * 0.22), 2.7 * detail, 0.62, rsl_elbow_ao, 0.65, 13.0 * detail, t, intensity);
  let rcuff_cav = aa_fill(sd_ellipse(rot2(pf - uv_p(vec2<f32>(0.734, 0.200), sc), 0.48), vec2<f32>(0.028, 0.056)), 0.011);
  rsl_col = mix(rsl_col, vec3<f32>(0.022, 0.019, 0.024), rcuff_cav * 0.52);
  let rc_w = 0.046;
  let rc_in_band = sstep(0.002, 0.005, rsl_in) * sstep(rc_w + 0.003, rc_w - 0.002, rsl_in) * sstep(-0.02, 0.04, rsl_along) * sstep(1.02, 0.96, rsl_along);
  let rc_border = max(aa_fill(abs(rsl_in - 0.006) - 0.0019, aa), aa_fill(abs(rsl_in - rc_w) - 0.0023, aa)) * sstep(-0.02, 0.04, rsl_along) * sstep(1.02, 0.96, rsl_along);
  let rc_scroll = brocade_scroll(vec2<f32>((rsl_in - rc_w * 0.54) / (rc_w * 0.50), rsl_along * 1.25 + 0.35), detail) * rc_in_band;
  let rc_hot = sstep(0.32, 0.02, rsl_along);
  let rc_gold_col = mix(gold_base, mix(gold_lit, bm_crimson_ruby_ramp(0.88), rc_hot * 0.34), rc_hot * 0.62 + 0.24);
  rsl_col = mix(rsl_col, rc_gold_col, clamp(max(rc_border * 0.92, rc_scroll * 0.86), 0.0, 1.0));
  let rsl_rim_k = clamp(max(rsl_rim_outer, rsl_rim_shoulder * 0.74), 0.0, 1.0);
  rsl_col = rsl_col + bm_crimson_ruby_ramp(0.90) * rsl_rim_k * 0.88 * intensity;

  // Neck base tucked BEHIND torso (no floating black oval over chest stole!).
  let n_top = uv_p(vec2<f32>(0.486, 0.390), sc);
  let n_bot = uv_p(vec2<f32>(0.484, 0.478), sc);
  let n_t = clamp((pf.y - n_top.y) / max(n_bot.y - n_top.y, 1e-4), 0.0, 1.0);
  let n_cx = mix(0.488, 0.482, n_t) - 0.003 * sin(n_t * BM_PI);
  let n_hw = mix(0.032, 0.048, bm_pow_safe(n_t, 1.4));
  let neck_d = max(abs(pf.x - (n_cx - 0.5) * sc.x) - n_hw, max(n_top.y - pf.y, pf.y - n_bot.y));
  let neck_m = aa_fill(neck_d, aa);

  col = mix(col, lsl_col, lsl_m);
  bloom_m = mix(bloom_m, clamp(lsl_rim_k * 0.54, 0.0, 1.0), lsl_m);
  col = mix(col, rsl_col, rsl_m);
  bloom_m = mix(bloom_m, clamp(rsl_rim_k * 0.56, 0.0, 1.0), rsl_m);

  // Torso tunic: broad sculptural folds, dramatic crimson chest fold slash, armpit & waist AO.
  let tr_pit_l = exp(-dot(pf - uv_p(vec2<f32>(0.356, 0.525), sc), pf - uv_p(vec2<f32>(0.356, 0.525), sc)) * 125.0);
  let tr_pit_r = exp(-dot(pf - uv_p(vec2<f32>(0.585, 0.515), sc), pf - uv_p(vec2<f32>(0.585, 0.515), sc)) * 125.0);
  let tr_waist_ao = sstep(0.60, 0.702, uv.y) * 0.34;
  let tr_ao = clamp((tr_pit_l + tr_pit_r) * 0.50 + tr_waist_ao, 0.0, 0.74);
  var torso_col = shade_robe_cloth(pc, vec2<f32>(0.08, 0.996), 3.4 * detail, 0.56, tr_ao, 0.42, 13.0 * detail, t, intensity);

  let chest_c = uv_p(vec2<f32>(0.486, 0.518), sc);
  let chest_n = bm_cloth_fold_normal(pc * 1.1, vec2<f32>(0.22, 0.97), 4.6 * detail, 0.92, t * 0.9);
  let chest_env = exp(-dot((pf - chest_c) * vec2<f32>(1.55, 2.6), (pf - chest_c) * vec2<f32>(1.55, 2.6)) * 145.0)
                * sstep(0.468, 0.494, uv.y) * sstep(0.562, 0.518, uv.y);
  let chest_crease = sstep(-0.08, 0.34, chest_n.x * 0.4 + chest_n.y * 0.8 + 0.12) * sstep(0.25, 0.72, bm_fbm4(pc * 14.0));
  let chest_slash = chest_env * chest_crease;
  torso_col = torso_col + bm_crimson_ruby_ramp(0.84) * chest_slash * 0.62 * intensity;

  // Gold embroidered stole V-drapes & baroque cross/diamond pendants matching ref.
  let st_l1 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.450, 0.466), sc), uv_p(vec2<f32>(0.415, 0.532), sc), uv_p(vec2<f32>(0.386, 0.598), sc), 0.0017, 0.0011).x;
  let st_l2 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.386, 0.598), sc), uv_p(vec2<f32>(0.398, 0.545), sc), uv_p(vec2<f32>(0.418, 0.484), sc), 0.0011, 0.0016).x;
  let st_r1 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.494, 0.464), sc), uv_p(vec2<f32>(0.526, 0.526), sc), uv_p(vec2<f32>(0.556, 0.584), sc), 0.0017, 0.0011).x;
  let st_r2 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.556, 0.584), sc), uv_p(vec2<f32>(0.570, 0.525), sc), uv_p(vec2<f32>(0.578, 0.458), sc), 0.0011, 0.0016).x;
  let st_m1 = sd_seg(pf, uv_p(vec2<f32>(0.456, 0.486), sc), uv_p(vec2<f32>(0.494, 0.534), sc)) - 0.0011;
  let st_m2 = sd_seg(pf, uv_p(vec2<f32>(0.494, 0.486), sc), uv_p(vec2<f32>(0.450, 0.532), sc)) - 0.0011;
  let st_arc = abs(length(pf - uv_p(vec2<f32>(0.474, 0.514), sc)) - 0.019) - 0.0010;
  let pend_l = abs(pf.x - uv_p(vec2<f32>(0.386, 0.0), sc).x) * 1.65 + abs(pf.y - uv_p(vec2<f32>(0.0, 0.625), sc).y) - 0.008;
  let pend_r = abs(pf.x - uv_p(vec2<f32>(0.556, 0.0), sc).x) * 1.65 + abs(pf.y - uv_p(vec2<f32>(0.0, 0.610), sc).y) - 0.008;
  let st_d = min(min(min(st_l1, st_l2), min(st_r1, st_r2)), min(min(st_m1, st_m2), min(st_arc, min(pend_l, pend_r))));
  let st_m = aa_fill(st_d, aa);
  torso_col = mix(torso_col, mix(gold_base * 0.90, gold_lit * 0.98, chest_slash * 0.85 + 0.22), st_m * 0.84);

  // Dark obsidian leather waist belt (subtle top sheen, no bright red horizontal stripe!).
  let belt_y = 0.706 + 0.008 * cos((uv.x - 0.468) * 9.5);
  let belt_d = abs(uv.y - belt_y) - 0.017;
  let belt_m = aa_fill(belt_d, aa * 1.2);
  let belt_top_rim = aa_fill(abs(uv.y - (belt_y - 0.015)) - 0.0016, aa * 1.4);
  let buckle_d = max(abs(uv.x - 0.518) - 0.012, abs(uv.y - belt_y) - 0.011);
  let buckle_m = aa_fill(buckle_d, aa) * (1.0 - aa_fill(buckle_d + 0.003, aa));
  var belt_col = vec3<f32>(0.0022, 0.0018, 0.0032) + bm_crimson_ruby_ramp(0.76) * belt_top_rim * 0.14;
  belt_col = mix(belt_col, gold_lit * 0.78, buckle_m);
  torso_col = mix(torso_col, belt_col, belt_m);

  col = mix(col, torso_col, torso_m);
  bloom_m = mix(bloom_m, clamp(chest_slash * 0.14, 0.0, 1.0), torso_m);

  // ================================================================
  // 5. NECK, COLLAR, SCULPTED SSS FACE, ALMOND EYES & ECSTATIC GRIN
  // ================================================================
  let collar_top_y = 0.436 + 0.008 * cos((uv.x - 0.484) * 26.0);
  let collar_m = sstep(collar_top_y - 0.004, collar_top_y + 0.005, uv.y) * sstep(0.470, 0.452, uv.y) * neck_m;
  let neck_side_shd = sstep(0.014, n_hw, abs(pf.x - (n_cx - 0.5) * sc.x));
  let chin_cast = sstep(0.432, 0.394, uv.y);
  let neck_sss = bm_sss_wrap(0.28 - chin_cast * 0.68 - neck_side_shd * 0.35, 0.16, vec3<f32>(0.40, 0.14, 0.24), 0.10);
  let neck_skin = vec3<f32>(0.018, 0.021, 0.033) + vec3<f32>(0.042, 0.046, 0.066) * neck_sss;
  let collar_rim = sstep(0.005, 0.0, abs(uv.y - collar_top_y)) * neck_m;
  let collar_clasp = aa_fill(length(pf - uv_p(vec2<f32>(0.478, 0.452), sc)) - 0.0050, aa);
  let collar_col = vec3<f32>(0.0032, 0.0028, 0.0046) + bm_crimson_ruby_ramp(0.76) * collar_rim * 0.14 + gold_lit * collar_clasp * 0.68;
  col = mix(col, mix(neck_skin, collar_col, collar_m), neck_m * sstep(0.468, 0.448, uv.y));
  bloom_m = mix(bloom_m, 0.0, neck_m * sstep(0.468, 0.448, uv.y));

  // Soft rounded gothic anime face (cool slate-blue skin matched to ref + smooth chin curve).
  let fc = uv_p(vec2<f32>(0.494, 0.350), sc);
  let fp = rot2(pf - fc, 0.092);
  let face_upper = sd_ellipse(fp - vec2<f32>(0.0, -0.012), vec2<f32>(0.083, 0.064));
  let face_chin = sd_ellipse(fp - vec2<f32>(-0.002, 0.034), vec2<f32>(0.054, 0.036));
  let face_d = bm_smin_poly(face_upper, face_chin, 0.038);
  let face_m = aa_fill(face_d, aa);

  let skin_brush = bm_painterly_brush(fp * 2.2, vec2<f32>(0.2, 0.98), 18.0 * detail, 0.22);
  let face_ndl = clamp(0.72 - abs(fp.x) * 3.8 - sstep(0.038, 0.072, fp.y) * 0.35, -1.0, 1.0);
  let skin_sss = bm_sss_wrap(face_ndl, 0.18, vec3<f32>(0.42, 0.15, 0.24), 0.10 * (1.0 - skin_brush));
  var face_col = vec3<f32>(0.025, 0.029, 0.044) + vec3<f32>(0.064, 0.070, 0.094) * skin_sss;
  let cheek_rim = sstep(-0.006, 0.001, face_d) * sstep(0.009, -0.001, face_d) * sstep(0.032, -0.032, fp.y);
  face_col = face_col + bm_crimson_ruby_ramp(0.84) * cheek_rim * 0.22;
  let nose_shd = exp(-dot((fp - vec2<f32>(-0.002, -0.004)) * vec2<f32>(3.0, 1.5), (fp - vec2<f32>(-0.002, -0.004)) * vec2<f32>(3.0, 1.5)) * 2200.0);
  face_col = face_col * (1.0 - nose_shd * 0.16);

  // Expressive glowing crimson almond eyes positioned high on face (ref ~0.335).
  let eye_pulse = 0.94 + 0.10 * sin(t * 2.35);
  let el_c = vec2<f32>(-0.038, -0.014);
  let er_c = vec2<f32>( 0.038, -0.014);
  let el_p = fp - el_c;
  let er_p = fp - er_c;
  let el_d = sd_almond_eye(el_p, 0.029, 0.0125, 0.0095, -0.0040);
  let er_d = sd_almond_eye(er_p, 0.029, 0.0125, 0.0098,  0.0040);
  let eyes_d = min(el_d, er_d);
  let eyes_m = aa_fill(eyes_d, aa);

  // Tight ruby blush glow right under lower eyelids (preserving cool slate cheeks).
  let blush_l = exp(-dot(fp - (el_c + vec2<f32>(0.0, 0.013)), fp - (el_c + vec2<f32>(0.0, 0.013))) * 1150.0);
  let blush_r = exp(-dot(fp - (er_c + vec2<f32>(0.0, 0.013)), fp - (er_c + vec2<f32>(0.0, 0.013))) * 1150.0);
  let eye_sss = bm_sss_wrap(clamp(blush_l + blush_r, 0.0, 1.0) * 0.85 - 0.10, 0.42, vec3<f32>(1.0, 0.06, 0.12), 0.12);
  face_col = face_col + eye_sss * vec3<f32>(0.24, 0.025, 0.045) * eye_pulse * intensity;
  let lid_shd_l = aa_fill(abs(el_d - 0.0025) - 0.0012, aa * 1.4) * sstep(0.0, 0.005, el_p.y);
  let lid_shd_r = aa_fill(abs(er_d - 0.0025) - 0.0012, aa * 1.4) * sstep(0.0, 0.005, er_p.y);
  face_col = face_col * (1.0 - max(lid_shd_l, lid_shd_r) * 0.40);

  let iris_l = exp(-dot(el_p * vec2<f32>(1.20, 2.0), el_p * vec2<f32>(1.20, 2.0)) * 2800.0);
  let iris_r = exp(-dot(er_p * vec2<f32>(1.20, 2.0), er_p * vec2<f32>(1.20, 2.0)) * 2800.0);
  let iris_core = clamp(max(iris_l, iris_r), 0.0, 1.0);
  let eye_col = (bm_crimson_ruby_ramp(0.95) * 1.38 + vec3<f32>(2.3, 0.24, 0.28) * bm_pow_safe(iris_core, 2.4)) * eye_pulse * intensity;
  let lash_l = bm_sd_taper_qbez(fp, el_c + vec2<f32>(-0.034, -0.006), el_c + vec2<f32>(-0.002, -0.017), el_c + vec2<f32>(0.029, 0.002), 0.0040, 0.0015).x;
  let lash_r = bm_sd_taper_qbez(fp, er_c + vec2<f32>(-0.029, 0.002), er_c + vec2<f32>(0.002, -0.017), er_c + vec2<f32>(0.034, -0.006), 0.0015, 0.0040).x;
  let lash_m = aa_fill(min(lash_l, lash_r), aa);
  face_col = mix(face_col, eye_col, eyes_m);
  face_col = mix(face_col, vec3<f32>(0.005, 0.003, 0.005), lash_m);

  // Wide ecstatic open grin (ref ~y=0.355..0.382) with pale gleaming upper teeth arc.
  let mp = fp - vec2<f32>(-0.001, 0.016);
  let mx = mp.x / 0.048;
  let m_arch = max(1.0 - mx * mx, 0.0);
  let mouth_top_y = -0.002 - 0.014 * mx * mx;
  let mouth_bot_y =  0.026 - 0.040 * mx * mx;
  let mouth_d = max(abs(mx) - 1.0, max(mouth_top_y - mp.y, mp.y - mouth_bot_y));
  let mouth_m = aa_fill(mouth_d, aa * 1.1);
  let teeth_band = sstep(mouth_top_y + 0.0075, mouth_top_y + 0.0032, mp.y) * sstep(0.92, 0.25, abs(mx));
  let fang_notch = 1.0 - 0.14 * exp(-bm_sq(mx * 8.5));
  let mouth_col = mix(vec3<f32>(0.015, 0.003, 0.006), vec3<f32>(0.36, 0.37, 0.42) * fang_notch, teeth_band);
  let lip_shd = aa_fill(abs(mp.y - (mouth_bot_y + 0.0045)) - 0.0020, 0.003) * sstep(0.85, 0.25, abs(mx));
  face_col = mix(face_col, mouth_col, mouth_m);
  face_col = face_col * (1.0 - lip_shd * (1.0 - mouth_m) * 0.30 * m_arch);

  col = mix(col, face_col, face_m);
  bloom_m = mix(bloom_m, clamp(eyes_m * 0.94, 0.0, 1.0), face_m);

  // Layered wispy bangs & cheek-hugging frame locks with bm_hair_strand_aniso sheen.
  let bs = sin(t * 1.55) * 0.0022;
  let b0 = bm_sd_taper_qbez(fp, vec2<f32>( 0.002, -0.094), vec2<f32>(-0.056, -0.068), vec2<f32>(-0.084 + bs,  0.006), 0.020, 0.0018).x;
  let b1 = bm_sd_taper_qbez(fp, vec2<f32>(-0.010, -0.092), vec2<f32>(-0.036, -0.058), vec2<f32>(-0.052 + bs, -0.020), 0.011, 0.0010).x;
  let b2 = bm_sd_taper_qbez(fp, vec2<f32>( 0.004, -0.094), vec2<f32>(-0.006, -0.054), vec2<f32>(-0.016, -0.008), 0.010, 0.0010).x;
  let b3 = bm_sd_taper_qbez(fp, vec2<f32>( 0.016, -0.092), vec2<f32>( 0.016, -0.056), vec2<f32>( 0.008, -0.012), 0.009, 0.0010).x;
  let b4 = bm_sd_taper_qbez(fp, vec2<f32>( 0.022, -0.092), vec2<f32>( 0.050, -0.056), vec2<f32>( 0.064 - bs, -0.020), 0.011, 0.0010).x;
  let b5 = bm_sd_taper_qbez(fp, vec2<f32>( 0.010, -0.094), vec2<f32>( 0.066, -0.065), vec2<f32>( 0.092 - bs,  0.012), 0.021, 0.0018).x;
  let b6 = bm_sd_taper_qbez(fp, vec2<f32>(-0.068, -0.062), vec2<f32>(-0.094,  0.000), vec2<f32>(-0.072 + bs,  0.068), 0.016, 0.0016).x;
  let b7 = bm_sd_taper_qbez(fp, vec2<f32>( 0.070, -0.058), vec2<f32>( 0.096,  0.006), vec2<f32>( 0.074 - bs,  0.072), 0.017, 0.0016).x;
  let bangs_d = min(min(min(b0, b1), min(b2, b3)), min(min(b4, b5), min(b6, b7)));
  let bangs_m = aa_fill(bangs_d, aa);
  let bang_aniso = bm_hair_strand_aniso(fp * 2.2, normalize(vec2<f32>(fp.x * 0.72, 1.0)), vec3<f32>(0.0, 0.0, 1.0), h_l_dir, -0.10, 3.1);
  let bangs_col = vec3<f32>(0.012, 0.0052, 0.0076)
                + vec3<f32>(0.056, 0.010, 0.014) * bang_aniso.x * sstep(-0.005, -0.090, fp.y)
                + bm_crimson_ruby_ramp(0.88) * bang_aniso.y * 0.30 * sstep(-0.005, -0.085, fp.y);
  col = mix(col, bangs_col, bangs_m);
  bloom_m = mix(bloom_m, 0.0, bangs_m);

  // ================================================================
  // 6. RAISED HANDS (bm_sss_wrap), WRIST ROSARIES & FALLING BLOOD DRIPS
  // ================================================================
  let lh = eval_left_hand(p, sc, t);
  let lh_m = aa_fill(lh.x, aa);
  let lh_rim = aa_fill(abs(lh.x) - 0.0030, aa * 2.0) * sstep(0.28, 0.14, uv.y);
  let lh_sss = bm_sss_wrap(lh.z, 0.56, vec3<f32>(1.0, 0.06, 0.12), 0.16);
  let lh_base = mix(vec3<f32>(0.022, 0.018, 0.024), vec3<f32>(0.012, 0.008, 0.012), lh.w);
  let lh_glow = bm_crimson_ruby_ramp(0.96) * 1.15 + vec3<f32>(0.50, 0.08, 0.12);
  let lh_col = mix(lh_base + lh_sss * vec3<f32>(0.24, 0.03, 0.05), lh_glow, clamp(lh.y * 0.88 + lh_rim * 0.52, 0.0, 1.0));
  col = mix(col, lh_col, lh_m);
  bloom_m = mix(bloom_m, clamp(lh.y * 0.85 + lh_rim * 0.38, 0.0, 1.0), lh_m);

  let rh = eval_right_hand(p, sc, t);
  let rh_m = aa_fill(rh.x, aa);
  let rh_rim = aa_fill(abs(rh.x) - 0.0030, aa * 2.0) * sstep(0.18, 0.03, uv.y);
  let rh_sss = bm_sss_wrap(rh.z, 0.56, vec3<f32>(1.0, 0.06, 0.12), 0.16);
  let rh_base = mix(vec3<f32>(0.022, 0.018, 0.024), vec3<f32>(0.012, 0.008, 0.012), rh.w);
  let rh_glow = bm_crimson_ruby_ramp(0.96) * 1.12 + vec3<f32>(0.46, 0.08, 0.11);
  let rh_col = mix(rh_base + rh_sss * vec3<f32>(0.24, 0.03, 0.05), rh_glow, clamp(rh.y * 0.86 + rh_rim * 0.52, 0.0, 1.0));
  col = mix(col, rh_col, rh_m);
  bloom_m = mix(bloom_m, clamp(rh.y * 0.82 + rh_rim * 0.38, 0.0, 1.0), rh_m);

  let r_sw = sin(t * 1.7) * 0.0025;
  let ros_l = eval_rosary(p, uv_p(vec2<f32>(0.220, 0.264), sc), uv_p(vec2<f32>(0.194 + r_sw, 0.354), sc), uv_p(vec2<f32>(0.238, 0.280), sc), 0.0026);
  let ros_r = eval_rosary(p, uv_p(vec2<f32>(0.736, 0.170), sc), uv_p(vec2<f32>(0.780 - r_sw, 0.268), sc), uv_p(vec2<f32>(0.748, 0.188), sc), 0.0028);
  let rband_r = aa_fill(sd_seg(p, uv_p(vec2<f32>(0.720, 0.168), sc), uv_p(vec2<f32>(0.770, 0.188), sc)) - 0.0046, aa);
  let ros_m = clamp(max(max(ros_l, ros_r), rband_r), 0.0, 1.0);
  col = mix(col, vec3<f32>(0.010, 0.005, 0.008), ros_m);

  var drips = palm_drip(uv, sc, vec2<f32>(0.120, 0.240), 0.095, 0.14, t, 0.0045);
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.148, 0.248), 0.080, 0.58, t, 0.0038));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.096, 0.244), 0.062, 0.81, t, 0.0034));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.838, 0.156), 0.105, 0.28, t, 0.0048));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.870, 0.142), 0.088, 0.72, t, 0.0040));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.808, 0.162), 0.068, 0.06, t, 0.0036));
  col = col + (bm_crimson_ruby_ramp(0.98) * 1.40 + vec3<f32>(0.38, 0.03, 0.05)) * drips * intensity;
  bloom_m = max(bloom_m, clamp(drips * 0.88, 0.0, 1.0));

  // ================================================================
  // 7. HERO VERTICAL CRIMSON BEAM (ref x=0.641), FOREGROUND RAIN & EMBERS
  // ================================================================
  let beam_x = 0.641;
  let beam_dx = abs(uv.x - beam_x);
  let beam_env = sstep(0.46, 0.54, uv.y) * sstep(1.02, 0.94, uv.y);
  let beam_core = exp(-beam_dx * 980.0) * beam_env;
  let beam_halo = exp(-beam_dx * 135.0) * beam_env * 0.16;
  let beam_flare_y = fract(t * 0.36 + 0.18);
  let beam_bead = exp(-beam_dx * 460.0) * exp(-bm_sq((uv.y - (0.52 + beam_flare_y * 0.44)) * 28.0));
  let drop1 = exp(-dot((uv - vec2<f32>(0.642, 0.848)) * vec2<f32>(1.0, 0.42), (uv - vec2<f32>(0.642, 0.848)) * vec2<f32>(1.0, 0.42)) * 68000.0);
  let drop2 = exp(-dot((uv - vec2<f32>(0.644, 0.892)) * vec2<f32>(1.0, 0.42), (uv - vec2<f32>(0.644, 0.892)) * vec2<f32>(1.0, 0.42)) * 64000.0);
  let beam_val = beam_core * 1.32 + beam_halo + beam_bead * 0.88 + (drop1 + drop2) * 1.08;
  col = col + (bm_crimson_ruby_ramp(0.98) * 1.25 + vec3<f32>(0.68, 0.11, 0.10) * (beam_core + beam_bead * 0.42)) * beam_val * intensity;
  bloom_m = max(bloom_m, clamp(beam_val * 0.74, 0.0, 1.0));

  let rf1 = rain_layer(uv, 16.0, 1.28, 0.12, 83.2, t, 120.0, 0.30);
  let rf2 = rain_layer(uv, 24.0, 1.72, 0.11, 127.5, t, 145.0, 0.24);
  let rf3 = rain_layer(uv, 36.0, 2.15, 0.13, 191.3, t, 170.0, 0.19);
  let rf_sum = rf1.x * 0.70 + rf1.y * 1.02 + rf2.x * 0.50 + rf2.y * 0.78 + rf3.x * 0.34 + rf3.y * 0.52;
  col = col + (bm_crimson_ruby_ramp(0.94) * 1.18 + vec3<f32>(0.24, 0.016, 0.026)) * rf_sum * intensity;
  bloom_m = max(bloom_m, clamp(rf_sum * 0.78, 0.0, 1.0));

  // Subtle rising embers pulled upward into the rift sky (avoiding sleeve clutter).
  let ep = vec2<f32>(p.x * 20.0 + sin(t * 0.9 + p.y * 6.0) * 0.25, p.y * 20.0 + t * 1.95);
  let ei = floor(ep);
  let ef = fract(ep) - vec2<f32>(0.5);
  let eh = bm_hash22(ei);
  let er = length(ef - (eh - vec2<f32>(0.5)) * 0.52);
  let e_on = sstep(0.955, 0.985, bm_hash21(ei + vec2<f32>(3.1, 7.7))) * sstep(0.68, 0.22, uv.y);
  let spark = exp(-er * er * 560.0) * e_on * (0.55 + 0.45 * sin(t * 5.2 + eh.x * 20.0));
  col = col + bm_crimson_ruby_ramp(0.96) * spark * 1.10 * intensity;
  bloom_m = max(bloom_m, clamp(spark * 0.82, 0.0, 1.0));

  let vig = sstep(1.12, 0.28, length((uv - vec2<f32>(0.5)) * vec2<f32>(1.02, 0.84)));
  col = col * mix(0.88, 1.0, vig);

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_m, 0.0, 1.0));
}
