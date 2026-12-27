// SPDX-License-Identifier: MIT
// Study 50 — starfield_beacon_eyes (hdr-stdlib v5).
// Painterly cosmic twilight nebula, feathered anisotropic windswept curly bob silhouette,
// flowing multi-depth diamond-dust starfield, and twin breathing glacier-white ocular beacons.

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

fn s50_ellipse(q: vec2<f32>, c: vec2<f32>, r: vec2<f32>) -> f32 {
  let d = (q - c) / max(r, vec2<f32>(1e-5));
  let k0 = length(d);
  let k1 = length(d / max(r, vec2<f32>(1e-5)));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn s50_pt(u_val: f32, v_val: f32, aspect: f32) -> vec2<f32> {
  return vec2<f32>(u_val * aspect, v_val);
}

fn s50_strand_sm(q: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, r0: f32, r1: f32, k: f32, d_acc: f32) -> f32 {
  let pad = max(r0, r1) + k + 0.006;
  let lo = min(min(a, b), c) - vec2<f32>(pad);
  let hi = max(max(a, b), c) + vec2<f32>(pad);
  if (q.x < lo.x || q.x > hi.x || q.y < lo.y || q.y > hi.y) {
    return d_acc;
  }
  return bm_smin_poly(d_acc, bm_sd_taper_qbez(q, a, b, c, r0, r1).x, k);
}

fn s50_calli_wisp(
  q: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  c: vec2<f32>,
  w0: f32,
  w1: f32,
  pressure: f32,
  cov_acc: f32,
  tan_acc: vec2<f32>,
) -> vec3<f32> {
  let pad = max(w0, w1) * 1.9 + 0.012;
  let lo = min(min(a, b), c) - vec2<f32>(pad);
  let hi = max(max(a, b), c) + vec2<f32>(pad);
  if (q.x < lo.x || q.x > hi.x || q.y < lo.y || q.y > hi.y) {
    return vec3<f32>(cov_acc, tan_acc);
  }
  let res = bm_calligraphy_ribbon(q, a, b, c, w0, w1, pressure);
  let cov = res.x;
  let new_cov = max(cov_acc, cov);
  let d_tan = normalize(c - a + vec2<f32>(1e-5, 0.0));
  let new_tan = select(tan_acc, d_tan, cov > cov_acc + 0.02);
  return vec3<f32>(new_cov, new_tan);
}

fn s50_cross4(d: vec2<f32>, core_w: f32, spike_len: f32, spike_w: f32) -> f32 {
  let r = length(d);
  let core = exp(-r * r / max(core_w * core_w, 1e-8));
  let halo = exp(-r / max(core_w * 2.1, 1e-5)) * 0.14;
  let hx = exp(-abs(d.y) / max(spike_w, 1e-5)) * exp(-abs(d.x) / max(spike_len, 1e-5));
  let hy = exp(-abs(d.x) / max(spike_w, 1e-5)) * exp(-abs(d.y) / max(spike_len, 1e-5));
  return core * 1.32 + halo + (hx + hy) * 0.85;
}

fn s50_star_grid(
  q: vec2<f32>,
  scale: f32,
  seed: vec2<f32>,
  density: f32,
  rad_min: f32,
  rad_max: f32,
  tw_time: f32,
  with_cross: bool,
) -> vec3<f32> {
  let g = q * scale;
  let id = floor(g);
  let f = fract(g) - vec2<f32>(0.5);
  let rnd = bm_hash22(id + seed);
  let rnd2 = bm_hash21(id + seed * 1.73 + vec2<f32>(19.1, 43.7));
  let alive = smoothstep(1.0 - density, 1.0 - density * 0.65, rnd2);
  if (alive <= 0.001) {
    return vec3<f32>(0.0);
  }
  let off = (rnd - vec2<f32>(0.5)) * 0.68;
  let d = f - off;
  let r = length(d);
  let rad = mix(rad_min, rad_max, bm_pow_safe(bm_hash21(id + seed + vec2<f32>(7.4, 2.9)), 2.5));
  let tw = 0.42 + 0.58 * (0.5 + 0.5 * sin(tw_time * (1.8 + 3.4 * rnd.x) + rnd.y * BM_TAU * 3.0));
  let core = exp(-bm_sq(r / max(rad, 1e-4)) * 2.6);
  var val = core * (0.58 + 0.78 * rnd.x) * tw;
  if (with_cross) {
    let cs_on = smoothstep(0.68, 0.94, rnd.y);
    let sp_l = rad * 4.1;
    let sp_w = rad * 0.27;
    let sp = (exp(-abs(d.y) / sp_w) * exp(-abs(d.x) / sp_l) + exp(-abs(d.x) / sp_w) * exp(-abs(d.y) / sp_l)) * cs_on;
    val = val + sp * 0.85 * tw;
  }
  let hue_pick = bm_hash21(id + seed + vec2<f32>(31.3, 11.7));
  var tint = vec3<f32>(0.90, 0.95, 1.00);
  if (hue_pick > 0.78) {
    tint = vec3<f32>(0.66, 0.79, 1.12);
  } else if (hue_pick < 0.14) {
    tint = vec3<f32>(1.08, 0.96, 0.86);
  }
  return tint * (val * alive);
}

fn s50_bokeh_grid(q: vec2<f32>, scale: f32, seed: vec2<f32>, density: f32, tw_time: f32) -> vec3<f32> {
  let g = q * scale;
  let id = floor(g);
  let f = fract(g) - vec2<f32>(0.5);
  let rnd = bm_hash22(id + seed);
  let gate = bm_hash21(id + seed + vec2<f32>(5.7, 29.3));
  if (gate < 1.0 - density) {
    return vec3<f32>(0.0);
  }
  let off = (rnd - vec2<f32>(0.5)) * 0.56;
  let r = length(f - off);
  let rad = mix(0.06, 0.19, rnd.x);
  let disc = (1.0 - smoothstep(rad * 0.45, rad, r)) * (0.72 + 0.28 * smoothstep(rad * 0.55, rad * 0.88, r));
  let pulse = 0.65 + 0.35 * sin(tw_time * 1.15 + gate * BM_TAU * 5.0);
  let tint = mix(vec3<f32>(0.42, 0.58, 0.72), vec3<f32>(0.62, 0.52, 0.74), rnd.y);
  return tint * (disc * pulse * 0.068);
}

fn s50_qinterp(a: f32, b: f32, c: f32, x0: f32, x1: f32, x: f32) -> f32 {
  let s = clamp((x - x0) / max(x1 - x0, 1e-4), 0.0, 1.0);
  let inv = 1.0 - s;
  return inv * inv * a + 2.0 * inv * s * b + s * s * c;
}

fn s50_body_sdf(qs: vec2<f32>, aspect: f32) -> f32 {
  let u_s = qs.x / max(aspect, 1e-4);
  let v_s = qs.y;

  let d_neck = s50_strand_sm(qs, s50_pt(0.494, 0.452, aspect), s50_pt(0.492, 0.542, aspect), s50_pt(0.496, 0.650, aspect), 0.072, 0.092, 0.018, 1.0);
  var d_body = s50_strand_sm(qs, s50_pt(0.305, 0.502, aspect), s50_pt(0.302, 0.562, aspect), s50_pt(0.298, 0.642, aspect), 0.019, 0.028, 0.018, d_neck);

  let d_lsh_main = s50_ellipse(qs, s50_pt(0.160, 0.640, aspect), vec2<f32>(0.114 * aspect, 0.082));
  let d_lsh_b1 = s50_ellipse(qs, s50_pt(0.148, 0.578, aspect), vec2<f32>(0.044 * aspect, 0.024));
  let d_lsh_b2 = s50_ellipse(qs, s50_pt(0.194, 0.575, aspect), vec2<f32>(0.030 * aspect, 0.021));
  let d_lsh = bm_smin_poly(bm_smin_poly(d_lsh_main, d_lsh_b1, 0.022), d_lsh_b2, 0.020);
  d_body = bm_smin_poly(d_body, d_lsh, 0.024);

  let d_larm = s50_strand_sm(qs, s50_pt(0.100, 0.635, aspect), s50_pt(0.175, 0.720, aspect), s50_pt(0.215, 0.995, aspect), 0.056, 0.062, 0.024, 1.0);
  d_body = bm_smin_poly(d_body, d_larm, 0.026);

  let r_top = select(
    s50_qinterp(0.515, 0.586, 0.620, 0.618, 0.805, u_s),
    s50_qinterp(0.620, 0.640, 0.692, 0.805, 0.986, u_s),
    u_s > 0.805,
  );
  let d_rdel = s50_ellipse(qs, s50_pt(0.875, 0.730, aspect), vec2<f32>(0.112 * aspect, 0.098));
  let r_out = select(
    s50_qinterp(0.946, 0.982, 0.986, 0.658, 0.745, v_s),
    mix(0.986, 0.955, smoothstep(0.745, 0.992, v_s)),
    v_s > 0.745,
  );
  let l_out = select(
    s50_qinterp(0.046, 0.088, 0.128, 0.635, 0.745, v_s),
    mix(0.128, 0.156, smoothstep(0.745, 0.992, v_s)),
    v_s > 0.745,
  );

  let dx_l = (l_out - u_s) * aspect;
  let dx_r = (u_s - r_out) * aspect;
  let dx_side = max(dx_l, dx_r);
  let dy_r_only = select(0.635 - v_s, r_top - v_s, u_s > 0.58);
  var d_torso = max(dy_r_only, dx_side);
  if (dy_r_only > 0.0 && dx_side > 0.0) {
    d_torso = length(vec2<f32>(dy_r_only, dx_side));
  }
  d_torso = bm_smin_poly(d_torso, d_rdel, 0.032);
  d_body = bm_smin_poly(d_body, d_torso, 0.022);
  let side_clip = bm_smax_poly(dx_l, dx_r, 0.008);
  d_body = bm_smax_poly(d_body, side_clip, 0.012);
  let flank_trim = smoothstep(0.61, 0.66, u_s) * smoothstep(0.58, 0.51, v_s);
  d_body = mix(d_body, max(d_body, r_top - v_s), flank_trim * 0.85);
  return d_body;
}

fn s50_head_sdf(qs: vec2<f32>, aspect: f32, t: f32) -> f32 {
  let center = s50_pt(0.506, 0.305, aspect);
  let hd = qs - center;
  let hr = length(hd);
  let hang = atan2(hd.y, hd.x);
  let side_s = sign(hd.x + 1e-4);
  // Flowing tangential wind twist so hair clumps curve naturally downward/outward, not radial spokes
  let curl_tw = (hr - 0.14) * side_s * 2.1 + sin(t * 1.35 + hd.y * 9.0) * 0.065;
  let flow_p = vec2<f32>(cos(hang + curl_tw), sin(hang + curl_tw));
  let clump_lo = bm_fbm4(flow_p * 3.8 + vec2<f32>(2.1, -3.4)) - 0.5;
  let clump_hi = bm_vnoise(flow_p * 11.5 + vec2<f32>(-5.2, 1.9)) - 0.5;
  let side_flare = smoothstep(-0.1, 0.7, abs(hd.x) / max(hr, 0.05)) * smoothstep(0.18, 0.42, qs.y);
  let bot_shag = smoothstep(0.38, 0.50, qs.y);
  let edge_n = (clump_lo * 0.044 + clump_hi * 0.020) * (0.45 + 0.85 * max(side_flare, bot_shag));
  let w_flow = vec2<f32>(sin(t * 1.45) * 0.004, cos(t * 1.15) * 0.003);
  let micro_n = (bm_fbm4(qs * 16.0 + w_flow + vec2<f32>(3.4, -2.1)) - 0.5) * 0.014;

  var d = s50_ellipse(qs, s50_pt(0.506, 0.256, aspect), vec2<f32>(0.242 * aspect, 0.144)) + edge_n * 0.45 + micro_n * 0.5;
  d = bm_smin_poly(d, s50_ellipse(qs, s50_pt(0.506, 0.352, aspect), vec2<f32>(0.308 * aspect, 0.130)) + edge_n * 0.95 + micro_n, 0.036);
  d = bm_smin_poly(d, s50_ellipse(qs, s50_pt(0.348, 0.420, aspect), vec2<f32>(0.168 * aspect, 0.080)) + edge_n * 1.05 + micro_n, 0.028);
  d = bm_smin_poly(d, s50_ellipse(qs, s50_pt(0.665, 0.418, aspect), vec2<f32>(0.176 * aspect, 0.082)) + edge_n * 1.05 + micro_n, 0.028);
  return d;
}

fn s50_hair_wisps(qs: vec2<f32>, aspect: f32, t: f32, head_d: f32) -> vec3<f32> {
  // Returns (feathered_hair_cov, tangent_x, tangent_y): wide organic anisotropic strand halo
  // plus a few asymmetrical wind-swept calligraphy curls (zero rigid antennae or saw teeth).
  let u_s = qs.x / max(aspect, 1e-4);
  let v_s = qs.y;
  if (v_s > 0.57 || v_s < 0.05) {
    return vec3<f32>(0.0, 0.0, 1.0);
  }
  let w1 = sin(t * 1.95) * 0.0095;
  let w2 = cos(t * 1.55 + 1.4) * 0.0080;
  let w3 = sin(t * 2.35 + 2.8) * 0.0072;

  var st = vec3<f32>(0.0, 0.0, 1.0);

  // Wide crisp anisotropic ink-hair fiber halo wrapping the entire shaggy bob (zero smoky blur!)
  let rad_v = qs - s50_pt(0.506, 0.285, aspect);
  let fringe_zone = smoothstep(0.085, -0.010, head_d) * smoothstep(-0.028, 0.004, head_d) * smoothstep(0.55, 0.13, v_s);
  if (fringe_zone > 0.001) {
    let rad_dir = normalize(rad_v + vec2<f32>(1e-5, 0.0));
    let side_sgn = select(-1.0, 1.0, u_s > 0.506);
    // Flowing S-curve hair tangent sweeping downward & slightly outward along bob sides
    let swirl_tan = normalize(vec2<f32>(
      rad_dir.x * 0.58 + side_sgn * (0.26 + 0.36 * smoothstep(0.22, 0.44, v_s)),
      max(rad_dir.y * 0.45 + 0.78, 0.16),
    ));
    let warp_n = bm_fbm4(qs * 7.8 + vec2<f32>(sin(t * 1.25) * 0.055, cos(t * 1.05) * 0.045)) - 0.5;
    let warp_uv = qs * 2.0 + vec2<f32>(warp_n * 0.068 + sin(t * 1.6 + v_s * 10.0) * 0.014, cos(t * 1.25 + u_s * 8.0) * 0.008);
    let crown_tuck = mix(0.46, 1.22, smoothstep(0.14, 0.34, v_s));
    let hs_a = bm_hair_strand_aniso(warp_uv, swirl_tan, vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(0.0, -0.82, 0.57), -0.14, 5.7);
    let d_norm = head_d / max(0.058 * crown_tuck, 0.018);
    let fiber_field = hs_a.x * 0.96 - d_norm * 0.58;
    let wispy_alpha = clamp(smoothstep(0.46, 0.62, fiber_field) * smoothstep(0.085, 0.010, head_d) * smoothstep(0.55, 0.46, v_s), 0.0, 1.0);
    st = vec3<f32>(wispy_alpha, swirl_tan);
  }

  // Whisper-fine sweeping calligraphy flyaway threads emerging softly from temple curls (zero crab legs!)
  if (u_s < 0.38 && v_s > 0.18) {
    st = s50_calli_wisp(qs, s50_pt(0.285, 0.215, aspect), s50_pt(0.165, 0.265 + w2 * 0.4, aspect), s50_pt(0.105, 0.342 + w1 * 0.8, aspect), 0.0042, 0.0005, 0.34, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.242, 0.278, aspect), s50_pt(0.108, 0.312, aspect), s50_pt(0.032, 0.376 + w1, aspect), 0.0046, 0.0005, 0.32, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.228, 0.328, aspect), s50_pt(0.095, 0.382, aspect), s50_pt(0.018 + w3 * 0.7, 0.448, aspect), 0.0044, 0.0005, 0.32, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.235, 0.380, aspect), s50_pt(0.125, 0.452, aspect), s50_pt(0.145 + w2 * 0.6, 0.498, aspect), 0.0038, 0.0005, 0.30, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.160, 0.345, aspect), s50_pt(0.056, 0.348 + w2, aspect), s50_pt(0.012, 0.398 + w3, aspect), 0.0028, 0.0005, 0.28, st.x, st.yz);
  }
  if (u_s > 0.62 && v_s > 0.18) {
    st = s50_calli_wisp(qs, s50_pt(0.715, 0.208, aspect), s50_pt(0.835, 0.258 + w3 * 0.4, aspect), s50_pt(0.895, 0.335 + w2 * 0.8, aspect), 0.0042, 0.0005, 0.34, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.758, 0.268, aspect), s50_pt(0.892, 0.298, aspect), s50_pt(0.962, 0.358 - w1, aspect), 0.0046, 0.0005, 0.32, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.772, 0.322, aspect), s50_pt(0.902, 0.376, aspect), s50_pt(0.972 - w3 * 0.7, 0.442, aspect), 0.0044, 0.0005, 0.32, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.768, 0.378, aspect), s50_pt(0.878, 0.452, aspect), s50_pt(0.852 - w2 * 0.6, 0.502, aspect), 0.0038, 0.0005, 0.30, st.x, st.yz);
    st = s50_calli_wisp(qs, s50_pt(0.838, 0.342, aspect), s50_pt(0.935, 0.346 - w1, aspect), s50_pt(0.978, 0.398 + w2, aspect), 0.0028, 0.0005, 0.28, st.x, st.yz);
  }

  return st;
}

fn s50_eye_beacon(uv: vec2<f32>, eye_uv: vec2<f32>, aspect: f32, t: f32, is_right: f32) -> vec3<f32> {
  let d = (uv - eye_uv) * vec2<f32>(aspect, 1.0);
  let r = length(d);
  if (r > 0.38) {
    return vec3<f32>(0.0);
  }
  let ang = atan2(d.y, d.x);
  let pulse = 1.0 + 0.22 * sin(t * 2.2 + is_right * 0.6);

  let core = exp(-r * r * 15500.0) * 6.5 * pulse;
  let inner = exp(-r * 135.0) * 1.54 * pulse;
  let halo = exp(-r * 40.0) * 0.18 * pulse;
  let aura = exp(-r * 15.5) * 0.013 * (0.85 + 0.15 * pulse);

  let n1 = 48.0;
  let a1 = (ang / BM_TAU + 0.5 + 0.012 * sin(t * 0.8 + is_right)) * n1;
  let c1 = floor(a1);
  let h1 = bm_hash21(vec2<f32>(c1 + is_right * 53.0, 17.3));
  let h1b = bm_hash21(vec2<f32>(c1 + is_right * 53.0, 91.7));
  let perp1 = abs(fract(a1) - 0.5) * (BM_TAU / n1) * r;
  let len1 = mix(0.018, 0.068, h1 * h1) * (0.76 + 0.24 * sin(t * (3.2 + 2.8 * h1b) + c1 * 3.1));
  let needles1 = exp(-perp1 * 3900.0) * exp(-r / len1) * (0.30 + 0.92 * h1b) * smoothstep(0.001, 0.008, r);

  let n2 = 24.0;
  let a2 = (ang / BM_TAU + 0.5 - 0.018 * sin(t * 0.65 + is_right)) * n2;
  let c2 = floor(a2);
  let h2 = bm_hash21(vec2<f32>(c2 + is_right * 37.0, 41.9));
  let perp2 = abs(fract(a2) - 0.5) * (BM_TAU / n2) * r;
  let len2 = mix(0.028, 0.104, h2 * h2) * pulse;
  let needles2 = exp(-perp2 * 4500.0) * exp(-r / len2) * (0.24 + 0.88 * h2) * smoothstep(0.001, 0.008, r);

  let vert_s = exp(-abs(d.x) * 3400.0) * exp(-abs(d.y) / (0.092 * pulse)) * 1.08;
  let d45a = d.x * 0.78 - d.y * 0.62;
  let d45b = d.x * 0.78 + d.y * 0.62;
  let diag_a = exp(-abs(d45a) * 3600.0) * exp(-r / (0.090 * pulse)) * 0.82;
  let diag_b = exp(-abs(d45b) * 3600.0) * exp(-r / (0.090 * pulse)) * 0.82;

  var fan = 0.0;
  if (is_right > 0.5) {
    let f1 = d.y + d.x * 0.24;
    let f2 = d.y + d.x * 0.34;
    let f3 = d.y + d.x * 0.14;
    let rm = smoothstep(-0.015, 0.025, d.x);
    fan = fan + exp(-abs(f1) * 1650.0) * exp(-r / (0.21 * (0.9 + 0.12 * pulse))) * rm * 0.68;
    fan = fan + exp(-abs(f2) * 2150.0) * exp(-r / 0.17) * rm * 0.44;
    fan = fan + exp(-abs(f3) * 2350.0) * exp(-r / 0.15) * rm * 0.34;
  } else {
    let f1 = d.y - d.x * 0.16;
    let f2 = d.y + d.x * 0.18;
    let lm = smoothstep(-0.015, 0.025, -d.x);
    fan = fan + exp(-abs(f1) * 2100.0) * exp(-r / 0.14) * lm * 0.48;
    fan = fan + exp(-abs(f2) * 2500.0) * exp(-r / 0.11) * lm * 0.30;
  }

  let local_horiz = exp(-abs(d.y) * 2900.0) * exp(-abs(d.x) / (0.115 * pulse)) * 0.98 * pulse;
  let spikes = (needles1 * 0.72 + needles2 * 0.78 + vert_s + diag_a + diag_b + fan + local_horiz) * smoothstep(0.37, 0.0, r);

  let white_hot = vec3<f32>(1.00, 1.00, 1.02);
  let glacier = vec3<f32>(0.45, 0.80, 1.10);
  let deep_ice = vec3<f32>(0.20, 0.48, 0.82);
  return white_hot * (core + inner * 0.58) + glacier * (inner * 0.46 + halo + spikes * 0.68) + white_hot * (spikes * 0.38) + deep_ice * aura;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let uv = in.uv;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  let q = vec2<f32>(uv.x * aspect, uv.y);
  let sway = vec2<f32>(sin(t * 1.15) * 0.0042 * aspect, sin(t * 1.55) * 0.0046);
  let px_iso = 1.05 / res.y;

  // --- 1. Painterly atmospheric twilight nebula backdrop ---
  let neb_shift = vec2<f32>(t * 0.032, -t * 0.018);
  let neb_n = bm_fbm4(q * (2.6 * detail) + neb_shift);
  let neb_w = bm_fbm4(q * 4.4 - neb_shift * 0.7 + vec2<f32>(neb_n * 0.45, 2.1));
  let brush = bm_painterly_brush(q + neb_shift * 0.35, normalize(vec2<f32>(0.82, -0.57)), 4.6, 0.62);

  let c_tl = vec3<f32>(0.026, 0.033, 0.043);
  let c_tr = vec3<f32>(0.027, 0.035, 0.047);
  let c_ul = vec3<f32>(0.056, 0.077, 0.098);
  let c_ur = vec3<f32>(0.050, 0.061, 0.081);
  let c_ml = vec3<f32>(0.052, 0.065, 0.085);
  let c_mr = vec3<f32>(0.047, 0.043, 0.062);
  let c_ll = vec3<f32>(0.046, 0.037, 0.057);
  let c_bl = vec3<f32>(0.026, 0.021, 0.034);
  let c_br = vec3<f32>(0.015, 0.012, 0.016);

  let row_t = mix(c_tl, c_tr, smoothstep(0.0, 1.0, uv.x));
  let row_u = mix(c_ul, c_ur, smoothstep(0.05, 0.95, uv.x));
  let row_m = mix(c_ml, c_mr, smoothstep(0.15, 0.85, uv.x));
  let row_l = mix(c_ll, c_mr * 0.82, smoothstep(0.05, 0.95, uv.x));
  let row_b = mix(c_bl, c_br, smoothstep(0.0, 1.0, uv.x));

  var bg = mix(row_t, row_u, smoothstep(0.02, 0.24, uv.y));
  bg = mix(bg, row_m, smoothstep(0.24, 0.50, uv.y));
  bg = mix(bg, row_l, smoothstep(0.50, 0.76, uv.y));
  bg = mix(bg, row_b, smoothstep(0.76, 0.98, uv.y));

  let crown_d = (uv - vec2<f32>(0.485, 0.165)) * vec2<f32>(1.05, 1.85);
  let aura_breath = 0.90 + 0.20 * sin(t * 1.35);
  bg = bg + vec3<f32>(0.023, 0.049, 0.058) * exp(-dot(crown_d, crown_d) * 4.8) * aura_breath;

  let brush_mod = 0.86 + 0.24 * neb_w + (brush - 0.5) * 0.18;
  bg = bg * brush_mod;
  let bg_lum = dot(bg, vec3<f32>(0.2126, 0.7152, 0.0722));
  let grain_l = bm_charcoal_grain(q + vec2<f32>(t * 0.008, -t * 0.004), clamp(bg_lum * 6.0, 0.0, 1.0), 68.0);
  bg = bg * mix(1.0, 0.76 + 0.48 * grain_l, 0.20);

  // Drifting background bokeh orbs, distant stars, and crisp ivory top-left star
  let bg_drift = vec2<f32>(t * 0.011, -t * 0.0085);
  bg = bg + s50_bokeh_grid(q + bg_drift, 11.0, vec2<f32>(3.1, 7.4), 0.34, t);
  bg = bg + s50_bokeh_grid(q - bg_drift * 0.75, 22.0, vec2<f32>(14.7, 2.3), 0.26, t + 1.9) * 0.72;
  bg = bg + s50_star_grid(q + bg_drift * 0.5, 68.0, vec2<f32>(9.2, 5.1), 0.24, 0.030, 0.075, t * 1.4, false) * 0.46;
  bg = bg + s50_star_grid(q + bg_drift * 0.9, 36.0, vec2<f32>(21.5, 13.8), 0.10, 0.026, 0.055, t * 1.2, true) * 0.28;
  let top_star = s50_cross4((uv - vec2<f32>(0.342, 0.046)) * vec2<f32>(aspect, 1.0), 0.0020, 0.0075, 0.00055);
  bg = bg + vec3<f32>(0.85, 0.72, 0.64) * top_star * (0.44 + 0.24 * sin(t * 2.2));

  // --- 2. Silhouette SDF + feathered calligraphic/anisotropic hair ---
  let qs = q - sway;
  let head_d = s50_head_sdf(qs, aspect, t);
  var body_d = 1.0;
  if (qs.y > 0.44) {
    body_d = s50_body_sdf(qs, aspect);
  }
  let sil_d = bm_smin_poly(head_d, body_d, 0.008);
  let base_mask = 1.0 - smoothstep(-px_iso * 1.4, px_iso * 1.4, sil_d);

  let hair_res = s50_hair_wisps(qs, aspect, t, head_d);
  let sil_mask = max(base_mask, hair_res.x);
  var col = bg;

  // --- 3. Interior cosmic starfield + subtle anisotropic obsidian hair sheen ---
  var interior = vec3<f32>(0.00015, 0.00020, 0.00032);
  var star_bloom = 0.0;
  if (sil_mask > 0.001) {
    let drift1 = vec2<f32>(t * 0.0082, -t * 0.0132);
    let drift2 = vec2<f32>(-t * 0.0064, -t * 0.0190);

    let head_env = smoothstep(0.55, 0.43, uv.y) * smoothstep(0.10, 0.15, uv.y);
    let neck_env = exp(-bm_sq((uv.x - 0.475) / 0.145)) * smoothstep(0.42, 0.50, uv.y) * smoothstep(0.66, 0.56, uv.y);
    let chest_d = (uv - vec2<f32>(0.410, 0.680)) / vec2<f32>(0.34, 0.120);
    let chest_warp = (bm_vnoise(qs * 12.0 + vec2<f32>(4.2, 8.7) + vec2<f32>(t * 0.08, -t * 0.05)) - 0.5) * 0.28;
    let chest_env = smoothstep(1.20, 0.30, length(chest_d) + chest_warp);
    let lsh_env = smoothstep(0.80, 0.18, length((uv - vec2<f32>(0.190, 0.666)) / vec2<f32>(0.195, 0.102)));
    let env = clamp(head_env * 0.94 + neck_env * 1.05 + chest_env * 1.25 + lsh_env * 0.98, 0.0, 1.0);
    let deep_env = max(env, 0.028);

    let s_micro = s50_star_grid(qs + drift1, 236.0 * detail, vec2<f32>(1.7, 9.3), 0.85 * deep_env, 0.074, 0.178, t * 1.65, false);
    let s_fine = s50_star_grid(qs + drift1 * 1.4, 146.0 * detail, vec2<f32>(12.3, 4.9), 0.74 * env, 0.060, 0.155, t * 1.35 + 1.1, false);
    let s_mid = s50_star_grid(qs + drift2, 80.0, vec2<f32>(27.1, 18.4), 0.43 * env, 0.038, 0.106, t * 1.55 + 2.7, true);
    let s_spark = s50_star_grid(qs + drift2 * 0.6, 44.0, vec2<f32>(41.2, 33.7), 0.16 * env, 0.027, 0.058, t * 1.25 + 0.5, true);

    // Subtle interior cosmic mist drifting softly inside the constellation zone
    let neb_in = bm_fbm4(qs * 6.5 + drift1 * 2.2) * env * 0.006;
    var stars = s_micro * 1.18 + s_fine * 1.56 + s_mid * 1.68 + s_spark * 1.28 + vec3<f32>(0.32, 0.50, 0.88) * neb_in;

    // Keep outer inked wisps razor-dark against the glowing twilight nebula
    stars = stars * base_mask;

    let tw_h = 0.78 + 0.22 * sin(t * 2.8);
    let h_chest = s50_cross4((uv - vec2<f32>(0.422, 0.662)) * vec2<f32>(aspect, 1.0) - sway, 0.0018, 0.0092, 0.00040);
    let h_throat = s50_cross4((uv - vec2<f32>(0.453, 0.618)) * vec2<f32>(aspect, 1.0) - sway, 0.0015, 0.0078, 0.00038);
    let h_lcol = s50_cross4((uv - vec2<f32>(0.320, 0.658)) * vec2<f32>(aspect, 1.0) - sway, 0.0014, 0.0065, 0.00036);
    let h_lsh = s50_cross4((uv - vec2<f32>(0.242, 0.680)) * vec2<f32>(aspect, 1.0) - sway, 0.0013, 0.0060, 0.00035);
    let dv = (uv - vec2<f32>(0.520, 0.728)) * vec2<f32>(aspect, 1.0) - sway;
    let dv_rot = vec2<f32>(dv.x * 0.7071 - dv.y * 0.7071, dv.x * 0.7071 + dv.y * 0.7071);
    let h_violet = s50_cross4(dv_rot, 0.0015, 0.0078, 0.00040);

    let hero_col = vec3<f32>(0.96, 0.99, 1.04) * (h_chest * 2.3 + h_throat * 1.9 + h_lcol * 1.5 + h_lsh * 1.35) * tw_h
                 + vec3<f32>(0.58, 0.68, 1.24) * h_violet * 2.1 * (0.76 + 0.24 * sin(t * 3.1 + 1.1));
    stars = stars + hero_col * base_mask;

    // Balanced dark anisotropic teal-silver sheen catching both outer hair curves
    let hair_band = smoothstep(0.54, 0.14, uv.y) * smoothstep(0.08, 0.17, abs(uv.x - 0.506)) * (0.28 + 0.72 * hair_res.x);
    if (hair_band > 0.01) {
      let l_crown = normalize(vec3<f32>(sin(t * 0.6) * 0.16, -0.82, 0.55));
      let hs = bm_hair_strand_aniso(qs * 2.3, hair_res.yz, vec3<f32>(0.0, 0.0, 1.0), l_crown, -0.08, 3.7);
      interior = interior + vec3<f32>(0.012, 0.028, 0.042) * hs.y * hair_band;
    }

    interior = interior + stars;
    let s_lum = dot(stars, vec3<f32>(0.2126, 0.7152, 0.0722));
    star_bloom = smoothstep(1.20, 2.65, s_lum) * 0.42;
  }

  col = mix(col, interior, sil_mask);

  // --- 4. Twin breathing glacier-white ocular beacons ---
  let sway_uv = vec2<f32>(sway.x / max(aspect, 1e-4), sway.y);
  let eye_l = vec2<f32>(0.3998, 0.3529) + sway_uv;
  let eye_r = vec2<f32>(0.6149, 0.3528) + sway_uv;

  let b_l = s50_eye_beacon(uv, eye_l, aspect, t, 0.0);
  let b_r = s50_eye_beacon(uv, eye_r, aspect, t, 1.0);

  let eye_y = 0.5 * (eye_l.y + eye_r.y);
  let dy_beam = abs(uv.y - eye_y);
  let mid_x = 0.5 * (eye_l.x + eye_r.x);
  let between = smoothstep(0.16, 0.08, abs(uv.x - mid_x));
  let pulse_beam = 1.0 + 0.22 * sin(t * 2.4);
  let beam_core = exp(-dy_beam * 3400.0) * (0.10 + 0.85 * between) * pulse_beam;
  let beam_sheath = exp(-dy_beam * 780.0) * (0.015 + 0.11 * between) * pulse_beam;
  let horiz_beam = vec3<f32>(0.78, 0.92, 1.06) * beam_core + vec3<f32>(0.38, 0.68, 0.98) * beam_sheath;

  let eyes = (b_l + b_r + horiz_beam) * intensity;
  col = col + eyes;

  let eye_lum = dot(eyes, vec3<f32>(0.2126, 0.7152, 0.0722));
  let eye_bloom = smoothstep(0.75, 2.8, eye_lum);
  let top_bloom = smoothstep(0.95, 1.9, top_star) * 0.25;
  let bloom_a = clamp(max(max(eye_bloom, star_bloom * sil_mask), top_bloom), 0.0, 1.0);

  return vec4<f32>(col, bloom_a);
}
