// SPDX-License-Identifier: MIT
// Study 47 — Crimson Ascension Rift (hdr-stdlib v4).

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

fn sd_poly6(p: vec2<f32>, v0: vec2<f32>, v1: vec2<f32>, v2: vec2<f32>, v3: vec2<f32>, v4: vec2<f32>, v5: vec2<f32>) -> f32 {
  var d = dot(p - v0, p - v0);
  var s = 1.0;
  let vs = array<vec2<f32>, 6>(v0, v1, v2, v3, v4, v5);
  for (var i = 0; i < 6; i = i + 1) {
    let a = vs[i];
    let b = vs[(i + 1) % 6];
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

// Delicate antique botanical scrollwork for cuffs and brocade stripes.
fn brocade_scroll(st: vec2<f32>, detail: f32) -> f32 {
  let u = st.x;
  let v = st.y * detail;
  let w1 = sin(v * 24.0) * 0.28;
  let w2 = sin(v * 24.0 + 2.4) * 0.24;
  let vine1 = 1.0 - sstep(0.030, 0.082, abs(u - w1));
  let vine2 = 1.0 - sstep(0.024, 0.070, abs(u + w2 * 0.85));
  let cy = fract(v * 3.82) - 0.5;
  let sd = select(-1.0, 1.0, sin(v * 24.0) >= 0.0);
  let cd = abs(length(vec2<f32>(u - sd * 0.22, cy * 0.72)) - 0.19);
  let curl = (1.0 - sstep(0.026, 0.078, cd)) * (1.0 - sstep(0.30, 0.48, abs(cy)));
  let bud = 1.0 - sstep(0.032, 0.082, length(vec2<f32>(u - sd * 0.10, cy * 0.85 - 0.18)));
  return clamp(max(max(vine1 * 0.90, vine2 * 0.52), max(curl, bud * 0.78)), 0.0, 1.0);
}

// Fine baroque spearhead embroidery on front skirt panel.
fn skirt_center_sigil(p: vec2<f32>, sc: vec2<f32>) -> f32 {
  let c0 = uv_p(vec2<f32>(0.456, 0.732), sc);
  let q = rot2(p - c0, -0.045);
  let sx = abs(q.x);
  var m = 0.0;
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.010), vec2<f32>(0.024, 0.020), vec2<f32>(0.052, 0.002), 0.0022, 0.0009).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.024), vec2<f32>(0.030, 0.046), vec2<f32>(0.018, 0.070), 0.0020, 0.0011).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.006, 0.046), vec2<f32>(0.034, 0.040), vec2<f32>(0.056, 0.066), 0.0016, 0.0008).x, 0.0014));
  m = max(m, aa_fill(abs(length(vec2<f32>(sx, q.y) - vec2<f32>(0.014, 0.030)) - 0.009) - 0.0011, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.004, 0.068), vec2<f32>(0.026, 0.130), vec2<f32>(0.008, 0.205), 0.0017, 0.0009).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, q.y), vec2<f32>(0.010, 0.104), vec2<f32>(0.036, 0.094), vec2<f32>(0.044, 0.142), 0.0014, 0.0008).x, 0.0014));
  m = max(m, aa_fill(sd_seg(vec2<f32>(sx, q.y), vec2<f32>(0.0, 0.014), vec2<f32>(0.0, 0.340)) - 0.0011, 0.0014));
  let ly = q.y - 0.220;
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, ly), vec2<f32>(0.0, 0.135), vec2<f32>(0.012, 0.050), vec2<f32>(0.050, 0.002), 0.0011, 0.0022).x, 0.0014));
  m = max(m, aa_fill(bm_sd_taper_qbez(vec2<f32>(sx, ly), vec2<f32>(0.0, 0.012), vec2<f32>(0.026, 0.002), vec2<f32>(0.058, -0.020), 0.0016, 0.0008).x, 0.0014));
  m = max(m, aa_fill(abs(length(vec2<f32>(sx, ly) - vec2<f32>(0.0, 0.028)) - 0.009) - 0.0011, 0.0014));
  return m;
}

// Left raised hand (viewer left, graceful upturned palm catching blazing scarlet sky rift).
fn eval_left_hand(p: vec2<f32>, sc: vec2<f32>, t: f32) -> vec3<f32> {
  let sway = vec2<f32>(sin(t * 0.9) * 0.002, cos(t * 1.15) * 0.003);
  let wrist = uv_p(vec2<f32>(0.228, 0.270), sc) + sway;
  let heel  = uv_p(vec2<f32>(0.194, 0.236), sc) + sway;
  let mid   = uv_p(vec2<f32>(0.145, 0.222), sc) + sway;
  let knuc  = uv_p(vec2<f32>(0.106, 0.208), sc) + sway;

  var d = bm_sd_taper_qbez(p, wrist, heel, mid, 0.020, 0.023).x;
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel, mid, knuc, 0.020, 0.012).x, 0.010);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel + vec2<f32>(-0.008, -0.010), uv_p(vec2<f32>(0.175, 0.195), sc) + sway, uv_p(vec2<f32>(0.194, 0.174), sc) + sway, 0.0075, 0.0034).x, 0.006);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.005, -0.006), uv_p(vec2<f32>(0.082, 0.178), sc) + sway, uv_p(vec2<f32>(0.056, 0.142), sc) + sway, 0.0060, 0.0024).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.002, 0.000), uv_p(vec2<f32>(0.072, 0.190), sc) + sway, uv_p(vec2<f32>(0.040, 0.165), sc) + sway, 0.0064, 0.0024).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.002, 0.007), uv_p(vec2<f32>(0.080, 0.212), sc) + sway, uv_p(vec2<f32>(0.056, 0.196), sc) + sway, 0.0056, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, mid + vec2<f32>(-0.015, 0.010), uv_p(vec2<f32>(0.100, 0.232), sc) + sway, uv_p(vec2<f32>(0.078, 0.218), sc) + sway, 0.0050, 0.0020).x, 0.004);

  let palm_pt = uv_p(vec2<f32>(0.172, 0.212), sc) + sway;
  let palm_up = sstep(0.022, -0.018, p.y - palm_pt.y) * exp(-dot((p - palm_pt) * vec2<f32>(0.85, 1.35), (p - palm_pt) * vec2<f32>(0.85, 1.35)) * 460.0);
  let rim_up = sstep(0.004, -0.010, d) * sstep(-0.012, -0.002, p.y - palm_pt.y + 0.03) * sstep(0.24, 0.14, p.y * 0.66 + 0.5);
  return vec3<f32>(d, clamp(palm_up * 1.55, 0.0, 1.0), clamp(rim_up, 0.0, 1.0));
}

// Right raised hand (viewer right, taller ecstatic reach against dark cloud bay).
fn eval_right_hand(p: vec2<f32>, sc: vec2<f32>, t: f32) -> vec3<f32> {
  let sway = vec2<f32>(sin(t * 0.9 + 1.2) * 0.002, cos(t * 1.15 + 0.8) * 0.003);
  let wrist = uv_p(vec2<f32>(0.742, 0.165), sc) + sway;
  let heel  = uv_p(vec2<f32>(0.774, 0.130), sc) + sway;
  let mid   = uv_p(vec2<f32>(0.822, 0.110), sc) + sway;
  let knuc  = uv_p(vec2<f32>(0.862, 0.090), sc) + sway;

  var d = bm_sd_taper_qbez(p, wrist, heel, mid, 0.021, 0.023).x;
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel, mid, knuc, 0.021, 0.012).x, 0.010);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, heel + vec2<f32>(0.004, -0.012), uv_p(vec2<f32>(0.785, 0.090), sc) + sway, uv_p(vec2<f32>(0.774, 0.062), sc) + sway, 0.0075, 0.0034).x, 0.006);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, mid + vec2<f32>(0.004, -0.012), uv_p(vec2<f32>(0.830, 0.056), sc) + sway, uv_p(vec2<f32>(0.854, 0.018), sc) + sway, 0.0062, 0.0024).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.008, -0.008), uv_p(vec2<f32>(0.875, 0.050), sc) + sway, uv_p(vec2<f32>(0.906, 0.022), sc) + sway, 0.0064, 0.0024).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(-0.002, -0.001), uv_p(vec2<f32>(0.900, 0.064), sc) + sway, uv_p(vec2<f32>(0.938, 0.044), sc) + sway, 0.0056, 0.0022).x, 0.004);
  d = bm_smin_poly(d, bm_sd_taper_qbez(p, knuc + vec2<f32>(0.004, 0.008), uv_p(vec2<f32>(0.916, 0.088), sc) + sway, uv_p(vec2<f32>(0.955, 0.072), sc) + sway, 0.0050, 0.0020).x, 0.004);

  let palm_pt = uv_p(vec2<f32>(0.785, 0.114), sc) + sway;
  let palm_up = sstep(0.022, -0.016, p.y - palm_pt.y) * exp(-dot((p - palm_pt) * vec2<f32>(0.9, 1.4), (p - palm_pt) * vec2<f32>(0.9, 1.4)) * 360.0);
  return vec3<f32>(d, clamp(palm_up * 1.45, 0.0, 1.0), 0.0);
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
  let on_flag = sstep(0.48, 0.54, h0);
  let head = sstep(0.0, 0.035, y_flow) * sstep(len_k, 0.035, y_flow);
  let line = exp(-abs(fx) * width_k) * head * on_flag;
  let tip = exp(-abs(fx) * (width_k * 0.85)) * exp(-bm_sq((y_flow - 0.035) * 38.0)) * on_flag;
  return vec2<f32>(line, tip);
}

fn palm_drip(uv: vec2<f32>, sc: vec2<f32>, origin: vec2<f32>, fall_len: f32, phase: f32, t: f32, r_drop: f32) -> f32 {
  let frac = fract(t * 0.36 + phase);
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
  // 1. RAZOR-SCULPTED CRIMSON RIFT & COOL INDIGO-SLATE STORM CLOUDS
  // ================================================================
  let drift = vec2<f32>(t * 0.015, -t * 0.022);
  let warp_q = vec2<f32>(
    bm_vnoise(p * (3.6 * detail) + drift + vec2<f32>(1.9, 3.1)) + 0.5 * bm_vnoise(p * (7.2 * detail) + drift),
    bm_vnoise(p * (3.6 * detail) - drift * 0.7 + vec2<f32>(6.3, 2.4)) + 0.5 * bm_vnoise(p * (7.2 * detail) - drift)
  ) * 0.66 - vec2<f32>(0.5);
  let cloud_n1 = bm_fbm4(p * (4.0 * detail) + warp_q * 0.88 + drift);
  let cloud_r1 = bm_ridge3_spatial(vec3<f32>(p * (3.8 * detail) + warp_q * 0.58, t * 0.048));
  let billow = cloud_n1 * 0.58 + cloud_r1 * 0.42;

  let col_d = sd_seg(uv * sc, vec2<f32>(0.610, -0.02) * sc, vec2<f32>(0.540, 0.27) * sc) - 0.150;
  let chalice_d = sd_ellipse((uv - vec2<f32>(0.515, 0.274)) * sc, vec2<f32>(0.215, 0.128));
  let wing_l = sd_seg(uv * sc, vec2<f32>(0.33, 0.200) * sc, vec2<f32>(0.48, 0.255) * sc) - 0.028;
  let tear_r = sd_seg(uv * sc, vec2<f32>(0.85, 0.255) * sc, vec2<f32>(1.03, 0.205) * sc) - 0.030;
  var raw_rift = bm_smin_poly(col_d, chalice_d, 0.055);
  raw_rift = bm_smin_poly(raw_rift, wing_l, 0.038);
  let bite_r = sd_ellipse((uv - vec2<f32>(0.840, 0.145)) * sc, vec2<f32>(0.158, 0.102));
  let bite_l = sd_ellipse((uv - vec2<f32>(0.305, 0.095)) * sc, vec2<f32>(0.175, 0.145));
  raw_rift = max(raw_rift, -min(bite_r, bite_l));
  raw_rift = min(raw_rift, tear_r);

  let rift_field = (-raw_rift * 4.8) + (billow - 0.48) * 1.48;
  let rift_open = sstep(0.02, 0.075, rift_field);
  let rift_rim = sstep(-0.10, 0.03, rift_field) * (1.0 - sstep(0.05, 0.18, rift_field));
  let rift_pulse = 0.96 + 0.06 * sin(t * 1.3 + cloud_r1 * 2.0);
  let main_halo_zone = sstep(0.54, 0.16, uv.y) * sstep(0.42, 0.08, abs(uv.x - 0.53));

  let cloud_v = sstep(0.0, 0.90, uv.y);
  let cloud_base = mix(vec3<f32>(0.029, 0.024, 0.032), vec3<f32>(0.036, 0.026, 0.036), cloud_v);
  let cloud_tex = 0.56 + 0.94 * clamp(cloud_n1, 0.0, 1.0);
  let cloud_ridge = sstep(0.38, 0.86, cloud_r1) * 0.020;
  var sky = cloud_base * cloud_tex + vec3<f32>(cloud_ridge * 0.72, cloud_ridge * 0.46, cloud_ridge * 0.80);

  let glow_d = length((uv - vec2<f32>(0.54, 0.21)) * vec2<f32>(1.50, 1.12));
  sky = sky + bm_crimson_agx(exp(-glow_d * glow_d * 13.5) * 0.17 * intensity * rift_pulse);

  let sec_zone_r = sstep(0.50, 0.64, uv.y) * sstep(0.75, 0.64, uv.y) * sstep(0.60, 0.76, uv.x);
  let sec_zone_l = sstep(0.36, 0.46, uv.y) * sstep(0.58, 0.49, uv.y) * sstep(0.28, 0.12, uv.x);
  let sec_rim = sstep(0.60, 0.80, cloud_r1) * sstep(0.46, 0.68, cloud_n1) * max(sec_zone_r, sec_zone_l * 0.78);
  sky = sky + bm_crimson_ruby_ramp(clamp(0.58 + 0.34 * cloud_r1, 0.0, 1.0)) * sec_rim * 0.44 * intensity;

  let rim_col = bm_crimson_ruby_ramp(clamp(0.50 + 0.44 * cloud_r1, 0.0, 1.0)) * (0.76 * intensity * rift_pulse);
  let rift_core_t = clamp(0.72 + 0.24 * rift_field + 0.12 * cloud_r1, 0.0, 1.0);
  let rift_col = bm_crimson_ruby_ramp(rift_core_t) * (1.20 * intensity * rift_pulse)
               + bm_crimson_agx(0.66 * main_halo_zone * sstep(0.06, 0.50, rift_field) * intensity);

  sky = sky + rim_col * rift_rim;
  sky = mix(sky, rift_col, rift_open);

  let hor_band = sstep(0.76, 0.94, uv.y) * sstep(1.0, 0.88, uv.y);
  let hor_wisp = sstep(0.52, 0.80, bm_vnoise(vec2<f32>(p.x * 7.0, p.y * 19.0) + vec2<f32>(t * 0.012, 0.0)) * 0.65 + bm_vnoise(vec2<f32>(p.x * 16.0, p.y * 36.0)) * 0.35);
  let hor_sides = sstep(0.15, 0.42, abs(uv.x - 0.50));
  sky = sky + vec3<f32>(0.38, 0.036, 0.068) * hor_wisp * hor_band * hor_sides * intensity;
  sky = sky + vec3<f32>(0.056, 0.015, 0.028) * sstep(0.75, 0.99, uv.y) * hor_sides;

  var col = sky;
  var bloom_m = clamp(rift_open * (0.24 + 0.22 * main_halo_zone) + rift_rim * 0.30 + sec_rim * 0.16, 0.0, 1.0);

  let t_env_l = sstep(0.24, 0.0, uv.x);
  let t_env_r = sstep(0.76, 1.0, uv.x);
  let t_env = max(t_env_l, t_env_r);
  let t_jag = bm_vnoise(vec2<f32>(uv.x * 52.0, 2.3)) * 0.022 + bm_vnoise(vec2<f32>(uv.x * 132.0, 7.1)) * 0.014;
  let tree_y = 0.996 - sstep(0.0, 0.90, t_env) * (0.032 + t_jag);
  let tree_m = sstep(tree_y - aa, tree_y + aa, uv.y) * sstep(0.05, 0.22, t_env);
  col = mix(col, vec3<f32>(0.003, 0.0035, 0.006), tree_m);
  bloom_m = mix(bloom_m, 0.0, tree_m);

  let r_far = rain_layer(uv, 88.0, 1.75, 0.15, 11.3, t, 48.0, 0.26);
  let r_far2 = rain_layer(uv, 144.0, 2.35, 0.16, 29.1, t, 58.0, 0.20);
  col = col + vec3<f32>(0.068, 0.065, 0.080) * (r_far.x * 0.55 + r_far2.x * 0.35);

  let r_red_bg = rain_layer(uv, 30.0, 1.18, 0.12, 47.7, t, 76.0, 0.32);
  let r_red_bg_m = r_red_bg.x * (0.30 + 0.70 * sstep(0.46, 0.08, abs(uv.x - 0.48)));
  col = col + bm_crimson_ruby_ramp(0.84) * r_red_bg_m * 0.36 * intensity;
  bloom_m = max(bloom_m, clamp(r_red_bg_m * 0.50, 0.0, 1.0));

  // ================================================================
  // 2. FIGURE KINEMATICS, LAYERED BACK HAIR & DRAPED VEIL PENDANT
  // ================================================================
  let breath = sin(t * 1.15) * 0.0022;
  let pf = p + vec2<f32>(0.0, breath);

  // Subtle organic cloth-breeze warp softening straight polygon edges across robe & sleeves
  let cloth_w = vec2<f32>(
    sin(pf.y * 14.0 + pf.x * 5.0 + t * 0.7) * 0.0042 + (bm_vnoise(pf * 8.5 + vec2<f32>(0.0, -t * 0.12)) - 0.5) * 0.006,
    cos(pf.x * 16.0 - pf.y * 4.0 + t * 0.6) * 0.0038 + (bm_vnoise(pf * 9.0 + vec2<f32>(3.7, t * 0.10)) - 0.5) * 0.005
  );
  let pc = pf + cloth_w;

  // Sleek layered gothic hair veil attached firmly to head crown (zero detached halo arcs or scalloped bumps!)
  let hc_back = uv_p(vec2<f32>(0.496, 0.344), sc);
  let hb_rel = rot2(pf - hc_back, -0.09);
  let hb_ang = atan2(hb_rel.y, hb_rel.x);
  let hb_crown = sd_ellipse(hb_rel, vec2<f32>(0.112, 0.112));
  let hb_drape = sd_poly4(pf + vec2<f32>(sin(pf.y * 20.0 + t * 0.9) * 0.0025, 0.0),
    uv_p(vec2<f32>(0.398, 0.326), sc),
    uv_p(vec2<f32>(0.598, 0.326), sc),
    uv_p(vec2<f32>(0.632, 0.508), sc),
    uv_p(vec2<f32>(0.362, 0.500), sc)
  );
  var hair_back_all = bm_smin_poly(hb_crown, hb_drape, 0.028);
  // Subtle attached swept cheek/shoulder wisps flowing smoothly off the temples
  let hw3 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.402, 0.335), sc), uv_p(vec2<f32>(0.368, 0.408), sc), uv_p(vec2<f32>(0.354, 0.482), sc), 0.015, 0.0018).x;
  let hw4 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.592, 0.328), sc), uv_p(vec2<f32>(0.626, 0.408), sc), uv_p(vec2<f32>(0.642, 0.492), sc), 0.015, 0.0018).x;
  hair_back_all = bm_smin_poly(hair_back_all, min(hw3, hw4), 0.012);
  let hair_back_m = aa_fill(hair_back_all, aa);
  let hair_strand_tex = 0.5 + 0.5 * sin(hb_ang * 24.0 + hb_rel.y * 16.0);
  // Razor ruby backlight rim strictly on outer sky-facing crown & cheek silhouette
  let hair_rim = sstep(-0.006, 0.001, hair_back_all) * sstep(0.009, -0.001, hair_back_all) * sstep(0.47, 0.25, uv.y);
  let hair_base = vec3<f32>(0.014, 0.006, 0.008) + vec3<f32>(0.016, 0.003, 0.004) * hair_strand_tex * sstep(0.44, 0.26, uv.y);
  col = mix(col, hair_base + bm_crimson_ruby_ramp(0.94) * hair_rim * 1.15, hair_back_m);
  bloom_m = mix(bloom_m, clamp(hair_rim * 0.70, 0.0, 1.0), hair_back_m);

  let sway_p = sin(t * 1.45) * 0.0035;
  let rib_d = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.662, 0.495), sc), uv_p(vec2<f32>(0.675 + sway_p * 0.5, 0.562), sc), uv_p(vec2<f32>(0.668 + sway_p, 0.635), sc), 0.0055, 0.0025).x;
  let rib_edge = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.662, 0.495), sc), uv_p(vec2<f32>(0.678 + sway_p * 0.5, 0.562), sc), uv_p(vec2<f32>(0.668 + sway_p, 0.632), sc), 0.0014, 0.0010).x;
  let tas_c = uv_p(vec2<f32>(0.668 + sway_p, 0.655), sc);
  let tas_d = abs(pf.x - tas_c.x) * 1.45 + abs(pf.y - tas_c.y) - 0.012;
  let rib_m = aa_fill(min(rib_d, tas_d), aa);
  let tas_gold_m = max(aa_fill(rib_edge, aa), aa_fill(tas_d + 0.003, aa) * 0.85);
  col = mix(col, vec3<f32>(0.010, 0.006, 0.008), rib_m);
  col = mix(col, vec3<f32>(0.36, 0.16, 0.035) + bm_crimson_agx(0.16), tas_gold_m * rib_m);
  bloom_m = mix(bloom_m, 0.0, rib_m);

  // ================================================================
  // 3. LOWER ROBE / SKIRT (DRAPED PLEATS + ANTIQUE GOLD BROCADE)
  // ================================================================
  let skirt_d = sd_poly4(pc,
    uv_p(vec2<f32>(0.340, 0.708), sc),
    uv_p(vec2<f32>(0.598, 0.706), sc),
    uv_p(vec2<f32>(0.768, 1.030), sc),
    uv_p(vec2<f32>(0.242, 1.030), sc)
  ) - 0.004;
  let skirt_m = aa_fill(skirt_d, aa);
  let sk_u = (uv.x - 0.470) / max(0.13 + (uv.y - 0.70) * 0.40, 0.08);
  let pleat = 0.5 + 0.5 * cos(sk_u * 14.5 + sin(uv.y * 5.0) * 0.4);
  let pleat2 = 0.5 + 0.5 * cos(sk_u * 29.0 + 1.2 + cloth_w.x * 16.0);
  let cinch_shd = sstep(0.77, 0.705, uv.y) * (0.45 + 0.55 * (1.0 - pleat));
  let sk_rim_l = aa_fill(abs(skirt_d + 0.002) - 0.003, 0.005) * sstep(0.50, 0.28, uv.x);
  let sk_rim_r = aa_fill(abs(skirt_d + 0.002) - 0.003, 0.005) * sstep(0.52, 0.74, uv.x) * 0.55;
  let skirt_col = (vec3<f32>(0.0048, 0.0040, 0.0066)
                + vec3<f32>(0.011, 0.0068, 0.011) * (pleat * 0.72 + pleat2 * 0.28) * sstep(0.70, 0.96, uv.y))
                * (1.0 - cinch_shd * 0.45)
                + bm_crimson_ruby_ramp(0.78) * (sk_rim_l * 0.42 + sk_rim_r * 0.25);

  let gold_base = vec3<f32>(0.19, 0.118, 0.025);
  let gold_lit  = vec3<f32>(0.42, 0.245, 0.052) + bm_crimson_agx(0.10);

  let cen_sig = skirt_center_sigil(pf, sc);
  let left_band_x = mix(0.320, 0.275, sstep(0.76, 1.00, uv.y));
  let lb_dist = abs(uv.x - left_band_x);
  let lb_env = sstep(0.76, 0.80, uv.y) * aa_fill(lb_dist - 0.015, aa);
  let lb_trim = aa_fill(abs(lb_dist - 0.0145) - 0.0013, aa) * sstep(0.76, 0.80, uv.y);
  let lb_fil = brocade_scroll(vec2<f32>((uv.x - left_band_x) / 0.015, uv.y), detail) * lb_env;

  let right_band_x = mix(0.592, 0.684, sstep(0.75, 1.00, uv.y));
  let rb_dist = abs(uv.x - right_band_x);
  let rb_env = sstep(0.74, 0.78, uv.y) * aa_fill(rb_dist - 0.026, aa);
  let rb_trim = aa_fill(abs(rb_dist - 0.025) - 0.0014, aa) * sstep(0.74, 0.78, uv.y);
  let rb_fil = brocade_scroll(vec2<f32>((uv.x - right_band_x) / 0.026, uv.y + 0.15), detail) * rb_env;

  let sk_gold = clamp(max(max(cen_sig * 0.68, max(lb_trim * 0.78, lb_fil * 0.56)), max(rb_trim * 0.78, rb_fil * 0.58)), 0.0, 1.0);
  let sk_gold_col = mix(gold_base, gold_lit, 0.25 + 0.75 * sstep(0.98, 0.74, uv.y));
  let skirt_final = mix(skirt_col, sk_gold_col * (0.48 + 0.52 * sstep(0.75, 0.0, abs(sk_u))), sk_gold * 0.72);
  col = mix(col, skirt_final, skirt_m);
  bloom_m = mix(bloom_m, 0.0, skirt_m);

  // ================================================================
  // 4. ORGANIC DRAPED BELL SLEEVES, TORSO FOLDS & RUBY BACKLIGHT RIM
  // ================================================================
  let lsl_top_a = uv_p(vec2<f32>(0.375, 0.455), sc);
  let lsl_top_b = uv_p(vec2<f32>(0.242, 0.252), sc);
  let lsl_bot_a = uv_p(vec2<f32>(0.100, 0.495), sc);
  let lsl_bot_b = uv_p(vec2<f32>(0.212, 0.625), sc);
  let lsl_in_a  = uv_p(vec2<f32>(0.335, 0.682), sc);
  let lsl_in_b  = uv_p(vec2<f32>(0.375, 0.655), sc);
  // Soft rounded bell silhouette warped subtly by storm wind drapery
  let lsl_d = sd_poly6(pc, lsl_top_a, lsl_top_b, lsl_bot_a, lsl_bot_b, lsl_in_a, lsl_in_b) - 0.008;
  let lsl_m = aa_fill(lsl_d, aa);

  let rsl_top_a = uv_p(vec2<f32>(0.592, 0.422), sc);
  let rsl_top_b = uv_p(vec2<f32>(0.738, 0.145), sc);
  let rsl_bot_a = uv_p(vec2<f32>(0.950, 0.398), sc);
  let rsl_bot_b = uv_p(vec2<f32>(0.840, 0.560), sc);
  let rsl_in_a  = uv_p(vec2<f32>(0.655, 0.585), sc);
  let rsl_in_b  = uv_p(vec2<f32>(0.598, 0.585), sc);
  let rsl_d = sd_poly6(pc, rsl_top_a, rsl_top_b, rsl_bot_a, rsl_bot_b, rsl_in_a, rsl_in_b) - 0.008;
  let rsl_m = aa_fill(rsl_d, aa);

  let torso_d = sd_poly4(pc,
    uv_p(vec2<f32>(0.320, 0.460), sc),
    uv_p(vec2<f32>(0.635, 0.442), sc),
    uv_p(vec2<f32>(0.602, 0.712), sc),
    uv_p(vec2<f32>(0.340, 0.712), sc)
  ) - 0.006;
  let torso_m = aa_fill(torso_d, aa);

  // Left sleeve sculptural radial cloth folds + crisp ruby outer backlight rim
  let lsl_vec = lsl_bot_a - lsl_top_b;
  let lsl_dir = normalize(lsl_vec);
  let lsl_nrm = vec2<f32>(lsl_dir.y, -lsl_dir.x);
  let lsl_in_dir = select(-lsl_nrm, lsl_nrm, dot(lsl_top_a - lsl_top_b, lsl_nrm) > 0.0);
  let lsl_rel = pc - lsl_top_b;
  let lsl_along = dot(lsl_rel, lsl_dir) / max(length(lsl_vec), 1e-4);
  let lsl_in = dot(lsl_rel, lsl_in_dir);
  let lsl_fold = 0.5 + 0.5 * cos(lsl_along * 15.0 + lsl_in * 9.0 + sin(lsl_in * 12.0) * 0.6);
  let lsl_elbow_ao = exp(-dot(pf - uv_p(vec2<f32>(0.295, 0.575), sc), pf - uv_p(vec2<f32>(0.295, 0.575), sc)) * 85.0);
  let lsl_rim_outer = sstep(-0.006, 0.001, lsl_d) * sstep(0.011, -0.001, lsl_d) * sstep(0.56, 0.24, uv.y) * sstep(0.08, 0.26, uv.x);
  let lsl_rim_shoulder = aa_fill(sd_seg(pc, lsl_top_a, lsl_top_b) - 0.006, 0.008) * sstep(0.42, 0.22, uv.y);
  var lsl_col = vec3<f32>(0.0036, 0.0030, 0.0052) + vec3<f32>(0.014, 0.008, 0.013) * lsl_fold * sstep(0.04, 0.22, lsl_in);
  lsl_col = lsl_col * (1.0 - lsl_elbow_ao * 0.68);
  let lcuff_cav = aa_fill(sd_ellipse(rot2(pf - uv_p(vec2<f32>(0.225, 0.286), sc), -0.46), vec2<f32>(0.032, 0.062)), 0.012);
  lsl_col = mix(lsl_col, vec3<f32>(0.022, 0.016, 0.018), lcuff_cav * 0.55);
  let lc_w = 0.048;
  let lc_in_band = sstep(0.002, 0.005, lsl_in) * sstep(lc_w + 0.003, lc_w - 0.002, lsl_in) * sstep(-0.02, 0.04, lsl_along) * sstep(1.02, 0.96, lsl_along);
  let lc_border = max(aa_fill(abs(lsl_in - 0.006) - 0.0018, aa), aa_fill(abs(lsl_in - lc_w) - 0.0022, aa)) * sstep(-0.02, 0.04, lsl_along) * sstep(1.02, 0.96, lsl_along);
  let lc_scroll = brocade_scroll(vec2<f32>((lsl_in - lc_w * 0.54) / (lc_w * 0.50), lsl_along * 1.25), detail) * lc_in_band;
  let lc_hot = sstep(0.42, 0.04, lsl_along);
  let lc_gold_col = mix(gold_base, mix(gold_lit * 1.12, bm_crimson_ruby_ramp(0.92), lc_hot * 0.56), lc_hot * 0.72 + 0.18);
  lsl_col = mix(lsl_col, lc_gold_col, clamp(max(lc_border * 0.90, lc_scroll * 0.84), 0.0, 1.0));
  let lsl_rim_k = clamp(max(lsl_rim_outer, lsl_rim_shoulder * 0.75), 0.0, 1.0);
  lsl_col = lsl_col + bm_crimson_ruby_ramp(0.92) * lsl_rim_k * 0.88;

  // Right sleeve sculptural radial cloth folds + crisp ruby outer backlight rim
  let rsl_vec = rsl_bot_a - rsl_top_b;
  let rsl_dir = normalize(rsl_vec);
  let rsl_nrm = vec2<f32>(-rsl_dir.y, rsl_dir.x);
  let rsl_in_dir = select(-rsl_nrm, rsl_nrm, dot(rsl_top_a - rsl_top_b, rsl_nrm) > 0.0);
  let rsl_rel = pc - rsl_top_b;
  let rsl_along = dot(rsl_rel, rsl_dir) / max(length(rsl_vec), 1e-4);
  let rsl_in = dot(rsl_rel, rsl_in_dir);
  let rsl_fold = 0.5 + 0.5 * cos(rsl_along * 13.5 + rsl_in * 8.5 + sin(rsl_in * 11.0) * 0.6);
  let rsl_elbow_ao = exp(-dot(pf - uv_p(vec2<f32>(0.680, 0.515), sc), pf - uv_p(vec2<f32>(0.680, 0.515), sc)) * 85.0);
  let rsl_rim_outer = sstep(-0.006, 0.001, rsl_d) * sstep(0.011, -0.001, rsl_d) * sstep(0.48, 0.14, uv.y) * sstep(0.92, 0.72, uv.x);
  let rsl_rim_shoulder = aa_fill(sd_seg(pc, rsl_top_a, rsl_top_b) - 0.006, 0.008) * sstep(0.38, 0.12, uv.y);
  var rsl_col = vec3<f32>(0.0036, 0.0030, 0.0052) + vec3<f32>(0.014, 0.008, 0.013) * rsl_fold * sstep(0.04, 0.24, rsl_in);
  rsl_col = rsl_col * (1.0 - rsl_elbow_ao * 0.68);
  let rcuff_cav = aa_fill(sd_ellipse(rot2(pf - uv_p(vec2<f32>(0.742, 0.195), sc), 0.45), vec2<f32>(0.032, 0.064)), 0.012);
  rsl_col = mix(rsl_col, vec3<f32>(0.032, 0.028, 0.030), rcuff_cav * 0.58);
  let rc_w = 0.050;
  let rc_in_band = sstep(0.002, 0.005, rsl_in) * sstep(rc_w + 0.003, rc_w - 0.002, rsl_in) * sstep(-0.02, 0.04, rsl_along) * sstep(1.02, 0.96, rsl_along);
  let rc_border = max(aa_fill(abs(rsl_in - 0.006) - 0.0018, aa), aa_fill(abs(rsl_in - rc_w) - 0.0022, aa)) * sstep(-0.02, 0.04, rsl_along) * sstep(1.02, 0.96, rsl_along);
  let rc_scroll = brocade_scroll(vec2<f32>((rsl_in - rc_w * 0.54) / (rc_w * 0.50), rsl_along * 1.25 + 0.35), detail) * rc_in_band;
  let rc_hot = sstep(0.36, 0.02, rsl_along);
  let rc_gold_col = mix(gold_base, mix(gold_lit * 1.10, bm_crimson_ruby_ramp(0.90), rc_hot * 0.50), rc_hot * 0.68 + 0.22);
  rsl_col = mix(rsl_col, rc_gold_col, clamp(max(rc_border * 0.90, rc_scroll * 0.84), 0.0, 1.0));
  let rsl_rim_k = clamp(max(rsl_rim_outer, rsl_rim_shoulder * 0.78), 0.0, 1.0);
  rsl_col = rsl_col + bm_crimson_ruby_ramp(0.92) * rsl_rim_k * 0.92;

  col = mix(col, lsl_col, lsl_m);
  bloom_m = mix(bloom_m, clamp(lsl_rim_k * 0.55, 0.0, 1.0), lsl_m);
  col = mix(col, rsl_col, rsl_m);
  bloom_m = mix(bloom_m, clamp(rsl_rim_k * 0.58, 0.0, 1.0), rsl_m);

  // Torso tunic shading with armpit/waist fold valleys & chest V-pleats (no overlapping seam box rim!)
  let tr_fold = 0.5 + 0.5 * cos((uv.x - 0.475) * 34.0 + (uv.y - 0.58) * 12.0 + sin(uv.y * 18.0) * 0.4);
  let tr_pit_l = exp(-dot(pf - uv_p(vec2<f32>(0.345, 0.540), sc), pf - uv_p(vec2<f32>(0.345, 0.540), sc)) * 120.0);
  let tr_pit_r = exp(-dot(pf - uv_p(vec2<f32>(0.608, 0.525), sc), pf - uv_p(vec2<f32>(0.608, 0.525), sc)) * 120.0);
  let tr_waist_ao = sstep(0.60, 0.695, uv.y) * (0.45 + 0.55 * (1.0 - tr_fold));
  let chest_c = uv_p(vec2<f32>(0.482, 0.535), sc);
  let chest_slash = exp(-dot((pf - chest_c) * vec2<f32>(1.25, 2.5), (pf - chest_c) * vec2<f32>(1.25, 2.5)) * 165.0)
                  * (0.28 + 0.72 * tr_fold) * sstep(0.47, 0.51, uv.y) * sstep(0.60, 0.52, uv.y);
  var torso_col = (vec3<f32>(0.0038, 0.0032, 0.0056) + vec3<f32>(0.011, 0.0052, 0.0085) * tr_fold)
                * (1.0 - clamp(tr_pit_l + tr_pit_r, 0.0, 1.0) * 0.62 - tr_waist_ao * 0.40)
                + bm_crimson_ruby_ramp(0.76) * chest_slash * 0.36;

  let st_l1 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.440, 0.482), sc), uv_p(vec2<f32>(0.410, 0.548), sc), uv_p(vec2<f32>(0.382, 0.612), sc), 0.0015, 0.0010).x;
  let st_l2 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.382, 0.612), sc), uv_p(vec2<f32>(0.394, 0.558), sc), uv_p(vec2<f32>(0.412, 0.498), sc), 0.0010, 0.0014).x;
  let st_r1 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.502, 0.478), sc), uv_p(vec2<f32>(0.532, 0.542), sc), uv_p(vec2<f32>(0.562, 0.596), sc), 0.0015, 0.0010).x;
  let st_r2 = bm_sd_taper_qbez(pf, uv_p(vec2<f32>(0.562, 0.596), sc), uv_p(vec2<f32>(0.578, 0.540), sc), uv_p(vec2<f32>(0.584, 0.470), sc), 0.0010, 0.0014).x;
  let st_m1 = sd_seg(pf, uv_p(vec2<f32>(0.455, 0.500), sc), uv_p(vec2<f32>(0.492, 0.550), sc)) - 0.0010;
  let st_m2 = sd_seg(pf, uv_p(vec2<f32>(0.492, 0.500), sc), uv_p(vec2<f32>(0.448, 0.548), sc)) - 0.0010;
  let st_arc = abs(length(pf - uv_p(vec2<f32>(0.472, 0.530), sc)) - 0.020) - 0.0009;
  let pend_l = abs(pf.x - uv_p(vec2<f32>(0.382, 0.0), sc).x) * 1.6 + abs(pf.y - uv_p(vec2<f32>(0.0, 0.642), sc).y) - 0.008;
  let pend_r = abs(pf.x - uv_p(vec2<f32>(0.562, 0.0), sc).x) * 1.6 + abs(pf.y - uv_p(vec2<f32>(0.0, 0.625), sc).y) - 0.008;
  let st_d = min(min(min(st_l1, st_l2), min(st_r1, st_r2)), min(min(st_m1, st_m2), min(st_arc, min(pend_l, pend_r))));
  let st_m = aa_fill(st_d, aa);
  torso_col = mix(torso_col, mix(gold_base * 0.85, gold_lit * 0.92, chest_slash * 0.85 + 0.20), st_m * 0.80);

  let belt_y = 0.706 + 0.009 * cos((uv.x - 0.475) * 9.5);
  let belt_d = abs(uv.y - belt_y) - 0.018;
  let belt_m = aa_fill(belt_d, aa * 1.2);
  let belt_top_rim = aa_fill(abs(uv.y - (belt_y - 0.016)) - 0.0020, aa * 1.4);
  let buckle_d = max(abs(uv.x - 0.525) - 0.012, abs(uv.y - belt_y) - 0.012);
  let buckle_m = aa_fill(buckle_d, aa) * (1.0 - aa_fill(buckle_d + 0.003, aa));
  var belt_col = vec3<f32>(0.0025, 0.002, 0.0035) + bm_crimson_ruby_ramp(0.86) * belt_top_rim * 0.30;
  belt_col = mix(belt_col, gold_lit * 0.75, buckle_m);
  torso_col = mix(torso_col, belt_col, belt_m);

  col = mix(col, torso_col, torso_m);
  bloom_m = mix(bloom_m, clamp(chest_slash * 0.06, 0.0, 1.0), torso_m);

  // ================================================================
  // 5. SLENDER BLENDED NECK, COLLARBONE, FACE, ALMOND EYES & GRIN
  // ================================================================
  // Curved slender neck blending continuously from jaw into high arched collar (zero trapezoid cut!)
  let n_top = uv_p(vec2<f32>(0.488, 0.398), sc);
  let n_bot = uv_p(vec2<f32>(0.486, 0.506), sc);
  let n_t = clamp((pf.y - n_top.y) / max(n_bot.y - n_top.y, 1e-4), 0.0, 1.0);
  let n_cx = mix(0.490, 0.484, n_t) - 0.004 * sin(n_t * BM_PI);
  let n_hw = mix(0.036, 0.056, bm_pow_safe(n_t, 1.6)) + 0.006 * sstep(0.65, 1.0, n_t);
  let neck_d = max(abs(pf.x - (n_cx - 0.5) * sc.x) - n_hw, max(n_top.y - pf.y, pf.y - n_bot.y));
  let clav_d = sd_ellipse(pf - uv_p(vec2<f32>(0.484, 0.496), sc), vec2<f32>(0.118, 0.032));
  let neck_blend_d = bm_smin_poly(neck_d, clav_d, 0.024);
  let neck_m = aa_fill(neck_blend_d, aa);

  // High arched ceremonial turtleneck collar tucked cleanly beneath chin shadow
  let collar_top_y = 0.448 + 0.010 * cos((uv.x - 0.484) * 26.0);
  let collar_m = sstep(collar_top_y - 0.004, collar_top_y + 0.005, uv.y) * neck_m;
  let neck_side_shd = sstep(0.016, n_hw, abs(pf.x - (n_cx - 0.5) * sc.x));
  let chin_cast = sstep(0.446, 0.400, uv.y);
  let neck_skin = mix(vec3<f32>(0.032, 0.034, 0.048), vec3<f32>(0.010, 0.010, 0.018), clamp(chin_cast * 0.80 + neck_side_shd * 0.62, 0.0, 1.0));
  let collar_rim = sstep(0.005, 0.0, abs(uv.y - collar_top_y)) * neck_m;
  let collar_col = vec3<f32>(0.0038, 0.0030, 0.0054) + bm_crimson_ruby_ramp(0.76) * collar_rim * 0.16;
  col = mix(col, mix(neck_skin, collar_col, collar_m), neck_m);
  bloom_m = mix(bloom_m, 0.0, neck_m);

  // Organic tilted sculpted face with slender tapered V-jaw
  let fc = uv_p(vec2<f32>(0.494, 0.358), sc);
  let fp = rot2(pf - fc, -0.105);
  let jaw_taper = mix(0.082, 0.036, bm_pow_safe(sstep(-0.022, 0.072, fp.y), 1.35));
  let face_upper = sd_ellipse(fp - vec2<f32>(0.0, -0.012), vec2<f32>(0.079, 0.068));
  let face_chin = sd_ellipse(fp - vec2<f32>(-0.004, 0.048), vec2<f32>(0.038, 0.034));
  let face_d = bm_smin_poly(face_upper, face_chin, 0.032);
  let face_d_sl = max(face_d, abs(fp.x) - jaw_taper - 0.012);
  let face_m = aa_fill(face_d_sl, aa);

  let skin_lit = vec3<f32>(0.088, 0.098, 0.128);
  let skin_shd = vec3<f32>(0.026, 0.025, 0.038);
  let face_grad = sstep(-0.078, 0.012, fp.y) * sstep(0.094, 0.020, fp.y);
  let cheek_rim = sstep(-0.006, 0.001, face_d_sl) * sstep(0.009, -0.001, face_d_sl) * sstep(0.055, -0.035, fp.y);
  var face_col = mix(skin_shd, skin_lit, face_grad * (1.0 - sstep(0.046, 0.082, abs(fp.x)) * 0.45));
  face_col = face_col * (0.82 + 0.18 * sstep(0.082, 0.035, fp.y));
  face_col = face_col + bm_crimson_ruby_ramp(0.84) * cheek_rim * 0.34;
  // Subtle sculpted nose bridge shadow/highlight flick
  let nose_shd = exp(-dot((fp - vec2<f32>(-0.002, 0.004)) * vec2<f32>(3.0, 1.4), (fp - vec2<f32>(-0.002, 0.004)) * vec2<f32>(3.0, 1.4)) * 2200.0);
  face_col = face_col * (1.0 - nose_shd * 0.24);

  // Menacing slender almond-shaped glowing crimson eyes (narrower aperture + intense pinpoint core!)
  let eye_pulse = 0.95 + 0.08 * sin(t * 2.1);
  let el_c = vec2<f32>(-0.036, -0.014);
  let er_c = vec2<f32>( 0.036, -0.014);
  let el_p = fp - el_c;
  let er_p = fp - er_c;
  let el_d = sd_almond_eye(el_p, 0.027, 0.0095, 0.0072, -0.0055);
  let er_d = sd_almond_eye(er_p, 0.028, 0.0100, 0.0076,  0.0055);
  let eyes_d = min(el_d, er_d);
  let eyes_m = aa_fill(eyes_d, aa);

  // Soft crimson glow reflecting on cheekbones + subtle dark lower-lid shadow crease
  let blush_l = exp(-dot(fp - (el_c + vec2<f32>(0.0, 0.015)), fp - (el_c + vec2<f32>(0.0, 0.015))) * 920.0);
  let blush_r = exp(-dot(fp - (er_c + vec2<f32>(0.0, 0.015)), fp - (er_c + vec2<f32>(0.0, 0.015))) * 880.0);
  let lid_shd_l = aa_fill(abs(el_d - 0.0025) - 0.0012, aa * 1.4) * sstep(0.0, 0.005, el_p.y);
  let lid_shd_r = aa_fill(abs(er_d - 0.0025) - 0.0012, aa * 1.4) * sstep(0.0, 0.005, er_p.y);
  face_col = face_col + bm_crimson_ruby_ramp(0.78) * clamp(blush_l + blush_r, 0.0, 1.0) * 0.24;
  face_col = face_col * (1.0 - max(lid_shd_l, lid_shd_r) * 0.45);

  let iris_l = exp(-dot(el_p * vec2<f32>(1.25, 2.2), el_p * vec2<f32>(1.25, 2.2)) * 3400.0);
  let iris_r = exp(-dot(er_p * vec2<f32>(1.20, 2.1), er_p * vec2<f32>(1.20, 2.1)) * 3200.0);
  let iris_core = clamp(max(iris_l, iris_r), 0.0, 1.0);
  let eye_col = (bm_crimson_ruby_ramp(0.95) * 1.42 + vec3<f32>(2.4, 0.22, 0.26) * bm_pow_safe(iris_core, 2.8)) * eye_pulse * intensity;
  // Razor winged dark upper eyelashes + menacing subtle angled brow line
  let lash_l = bm_sd_taper_qbez(fp, el_c + vec2<f32>(-0.032, -0.008), el_c + vec2<f32>(-0.002, -0.015), el_c + vec2<f32>(0.028, 0.004), 0.0038, 0.0014).x;
  let lash_r = bm_sd_taper_qbez(fp, er_c + vec2<f32>(-0.028, 0.004), er_c + vec2<f32>(0.002, -0.016), er_c + vec2<f32>(0.033, -0.008), 0.0014, 0.0038).x;
  let lash_m = aa_fill(min(lash_l, lash_r), aa);
  face_col = mix(face_col, eye_col, eyes_m);
  face_col = mix(face_col, vec3<f32>(0.006, 0.003, 0.005), lash_m);

  // Sinister upturned crescent grin with razor corners & slender gleaming teeth highlight
  let mp = fp - vec2<f32>(-0.002, 0.025);
  let mx = mp.x / 0.045;
  let m_arch = max(1.0 - mx * mx, 0.0);
  let mouth_top_y =  0.002 - 0.014 * mx * mx;
  let mouth_bot_y =  0.024 - 0.036 * mx * mx;
  let mouth_d = max(abs(mx) - 1.0, max(mouth_top_y - mp.y, mp.y - mouth_bot_y));
  let mouth_m = aa_fill(mouth_d, aa * 1.1);
  let teeth_band = sstep(mouth_top_y + 0.0065, mouth_top_y + 0.0032, mp.y) * sstep(0.92, 0.35, abs(mx));
  let fang_notch = 1.0 - 0.16 * exp(-bm_sq(mx * 9.0));
  let mouth_col = mix(vec3<f32>(0.012, 0.002, 0.005), vec3<f32>(0.34, 0.35, 0.40) * fang_notch, teeth_band);
  // Subtle lower-lip cast shadow & outer smirk corner creases
  let lip_shd = aa_fill(abs(mp.y - (mouth_bot_y + 0.0045)) - 0.0022, 0.003) * sstep(0.85, 0.25, abs(mx));
  face_col = mix(face_col, mouth_col, mouth_m);
  face_col = face_col * (1.0 - lip_shd * (1.0 - mouth_m) * 0.32 * m_arch);

  col = mix(col, face_col, face_m);
  bloom_m = mix(bloom_m, clamp(eyes_m * 0.94, 0.0, 1.0), face_m);

  // Layered organic curved bangs & cheek-hugging frame locks (no straight triangle spikes!)
  let b0 = bm_sd_taper_qbez(fp, vec2<f32>( 0.002, -0.098), vec2<f32>(-0.056, -0.068), vec2<f32>(-0.082,  0.006), 0.020, 0.0018).x;
  let b1 = bm_sd_taper_qbez(fp, vec2<f32>(-0.008, -0.096), vec2<f32>(-0.036, -0.056), vec2<f32>(-0.054, -0.012), 0.010, 0.0010).x;
  let b2 = bm_sd_taper_qbez(fp, vec2<f32>( 0.004, -0.098), vec2<f32>(-0.006, -0.050), vec2<f32>(-0.018, -0.002), 0.010, 0.0010).x;
  let b3 = bm_sd_taper_qbez(fp, vec2<f32>( 0.014, -0.096), vec2<f32>( 0.018, -0.052), vec2<f32>( 0.008, -0.008), 0.009, 0.0010).x;
  let b4 = bm_sd_taper_qbez(fp, vec2<f32>( 0.020, -0.096), vec2<f32>( 0.048, -0.054), vec2<f32>( 0.062, -0.012), 0.010, 0.0010).x;
  let b5 = bm_sd_taper_qbez(fp, vec2<f32>( 0.010, -0.098), vec2<f32>( 0.066, -0.065), vec2<f32>( 0.092,  0.012), 0.021, 0.0018).x;
  let b6 = bm_sd_taper_qbez(fp, vec2<f32>(-0.068, -0.066), vec2<f32>(-0.094,  0.002), vec2<f32>(-0.072,  0.076), 0.016, 0.0016).x;
  let b7 = bm_sd_taper_qbez(fp, vec2<f32>( 0.070, -0.062), vec2<f32>( 0.098,  0.008), vec2<f32>( 0.076,  0.082), 0.017, 0.0016).x;
  let bangs_d = min(min(min(b0, b1), min(b2, b3)), min(min(b4, b5), min(b6, b7)));
  let bangs_m = aa_fill(bangs_d, aa);
  let bang_strands = 0.5 + 0.5 * sin(fp.x * 165.0 + fp.y * 45.0);
  let bangs_col = vec3<f32>(0.013, 0.006, 0.008) + vec3<f32>(0.016, 0.003, 0.004) * bang_strands * sstep(-0.01, -0.085, fp.y);
  col = mix(col, bangs_col, bangs_m);
  bloom_m = mix(bloom_m, 0.0, bangs_m);

  // ================================================================
  // 6. RAISED HANDS, BACKLIT PALMS, WRIST ROSARIES & BLOOD DRIPS
  // ================================================================
  let lh = eval_left_hand(p, sc, t);
  let lh_m = aa_fill(lh.x, aa);
  let lh_rim = aa_fill(abs(lh.x) - 0.0028, aa * 2.0) * sstep(0.26, 0.14, uv.y);
  let lh_col = mix(vec3<f32>(0.026, 0.022, 0.028), bm_crimson_ruby_ramp(0.96) * 1.18 + vec3<f32>(0.54, 0.09, 0.14), clamp(lh.y * 0.90 + lh_rim * 0.52, 0.0, 1.0));
  col = mix(col, lh_col, lh_m);
  bloom_m = mix(bloom_m, clamp(lh.y * 0.85 + lh_rim * 0.38, 0.0, 1.0), lh_m);

  let rh = eval_right_hand(p, sc, t);
  let rh_m = aa_fill(rh.x, aa);
  let rh_rim = aa_fill(abs(rh.x) - 0.0028, aa * 2.0) * sstep(0.17, 0.03, uv.y);
  let rh_col = mix(vec3<f32>(0.026, 0.022, 0.028), bm_crimson_ruby_ramp(0.96) * 1.12 + vec3<f32>(0.48, 0.08, 0.11), clamp(rh.y * 0.88 + rh_rim * 0.52, 0.0, 1.0));
  col = mix(col, rh_col, rh_m);
  bloom_m = mix(bloom_m, clamp(rh.y * 0.82 + rh_rim * 0.38, 0.0, 1.0), rh_m);

  let ros_l = eval_rosary(p, uv_p(vec2<f32>(0.220, 0.256), sc), uv_p(vec2<f32>(0.192, 0.348), sc), uv_p(vec2<f32>(0.238, 0.272), sc), 0.0026);
  let ros_r = eval_rosary(p, uv_p(vec2<f32>(0.738, 0.160), sc), uv_p(vec2<f32>(0.782, 0.262), sc), uv_p(vec2<f32>(0.750, 0.178), sc), 0.0028);
  let rband_r = aa_fill(sd_seg(p, uv_p(vec2<f32>(0.722, 0.156), sc), uv_p(vec2<f32>(0.772, 0.178), sc)) - 0.0048, aa);
  let ros_m = clamp(max(max(ros_l, ros_r), rband_r), 0.0, 1.0);
  col = mix(col, vec3<f32>(0.012, 0.006, 0.010), ros_m);

  var drips = palm_drip(uv, sc, vec2<f32>(0.120, 0.232), 0.095, 0.14, t, 0.0045);
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.148, 0.240), 0.080, 0.58, t, 0.0038));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.096, 0.236), 0.062, 0.81, t, 0.0034));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.838, 0.146), 0.105, 0.28, t, 0.0048));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.870, 0.132), 0.088, 0.72, t, 0.0040));
  drips = max(drips, palm_drip(uv, sc, vec2<f32>(0.808, 0.152), 0.068, 0.06, t, 0.0036));
  col = col + (bm_crimson_ruby_ramp(0.98) * 1.40 + vec3<f32>(0.38, 0.03, 0.05)) * drips * intensity;
  bloom_m = max(bloom_m, clamp(drips * 0.88, 0.0, 1.0));

  // ================================================================
  // 7. RAZOR FOREGROUND CRIMSON RAIN SLASHES & HERO VERTICAL BEAM
  // ================================================================
  let beam_x = 0.614;
  let beam_dx = abs(uv.x - beam_x);
  let beam_env = sstep(0.46, 0.54, uv.y) * sstep(1.02, 0.94, uv.y);
  let beam_core = exp(-beam_dx * 980.0) * beam_env;
  let beam_halo = exp(-beam_dx * 135.0) * beam_env * 0.16;
  let beam_flare_y = fract(t * 0.30 + 0.18);
  let beam_bead = exp(-beam_dx * 460.0) * exp(-bm_sq((uv.y - (0.52 + beam_flare_y * 0.44)) * 28.0));
  let drop1 = exp(-dot((uv - vec2<f32>(0.642, 0.848)) * vec2<f32>(1.0, 0.42), (uv - vec2<f32>(0.642, 0.848)) * vec2<f32>(1.0, 0.42)) * 68000.0);
  let drop2 = exp(-dot((uv - vec2<f32>(0.644, 0.892)) * vec2<f32>(1.0, 0.42), (uv - vec2<f32>(0.644, 0.892)) * vec2<f32>(1.0, 0.42)) * 64000.0);
  let beam_val = beam_core * 1.32 + beam_halo + beam_bead * 0.82 + (drop1 + drop2) * 1.08;
  col = col + (bm_crimson_ruby_ramp(0.98) * 1.25 + vec3<f32>(0.68, 0.11, 0.10) * (beam_core + beam_bead * 0.4)) * beam_val * intensity;
  bloom_m = max(bloom_m, clamp(beam_val * 0.74, 0.0, 1.0));

  let rf1 = rain_layer(uv, 16.0, 1.08, 0.12, 83.2, t, 125.0, 0.28);
  let rf2 = rain_layer(uv, 24.0, 1.52, 0.11, 127.5, t, 150.0, 0.22);
  let rf_sum = rf1.x * 0.65 + rf1.y * 0.95 + rf2.x * 0.44 + rf2.y * 0.72;
  col = col + (bm_crimson_ruby_ramp(0.94) * 1.15 + vec3<f32>(0.22, 0.015, 0.025)) * rf_sum * intensity;
  bloom_m = max(bloom_m, clamp(rf_sum * 0.76, 0.0, 1.0));

  let ep = vec2<f32>(p.x * 18.0, p.y * 18.0 + t * 1.35);
  let ei = floor(ep);
  let ef = fract(ep) - vec2<f32>(0.5);
  let eh = bm_hash22(ei);
  let er = length(ef - (eh - vec2<f32>(0.5)) * 0.55);
  let e_on = sstep(0.92, 0.97, bm_hash21(ei + vec2<f32>(3.1, 7.7)));
  let spark = exp(-er * er * 280.0) * e_on * (0.55 + 0.45 * sin(t * 4.5 + eh.x * 20.0));
  col = col + bm_crimson_ruby_ramp(0.96) * spark * 1.15 * intensity;
  bloom_m = max(bloom_m, clamp(spark * 0.85, 0.0, 1.0));

  let vig = sstep(1.12, 0.28, length((uv - vec2<f32>(0.5)) * vec2<f32>(1.02, 0.84)));
  col = col * mix(0.88, 1.0, vig);

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_m, 0.0, 1.0));
}
