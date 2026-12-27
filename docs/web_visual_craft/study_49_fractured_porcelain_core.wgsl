// SPDX-License-Identifier: MIT
// Study 49 — Fractured Porcelain Core (hdr-stdlib v5 painterly sculpted edition).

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

const REF_H_OVER_W: f32 = 1.217;

fn g2p(uv: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(uv.x - 0.5, (uv.y - 0.5) * REF_H_OVER_W);
}

// Positive tilt aligns ellipse local +X toward screen up-right (+Y points down).
fn to_local(p: vec2<f32>, c: vec2<f32>, tilt_ccw: f32) -> vec2<f32> {
  let d = p - c;
  let cs = cos(tilt_ccw);
  let sn = sin(tilt_ccw);
  return vec2<f32>(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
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

fn sd_qchain_step(p: vec2<f32>, a: vec2<f32>, ctrl: vec2<f32>, b: vec2<f32>, d_in: f32, s_in: f32) -> vec2<f32> {
  var r = vec2<f32>(d_in, s_in);
  var prev = a;
  for (var i = 1; i <= 5; i = i + 1) {
    let t = f32(i) * 0.2;
    let it = 1.0 - t;
    let curr = it * it * a + 2.0 * it * t * ctrl + t * t * b;
    r = sd_poly_step(p, prev, curr, r.x, r.y);
    prev = curr;
  }
  return r;
}

fn sd_mask_uv(uv: vec2<f32>) -> f32 {
  if (uv.x < 0.01 || uv.x > 0.54 || uv.y < 0.01 || uv.y > 0.59) {
    return 0.15;
  }
  let p = g2p(uv);
  var r = vec2<f32>(1e6, 1.0);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.365, 0.068)), g2p(vec2<f32>(0.268, 0.025)), g2p(vec2<f32>(0.172, 0.080)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.172, 0.080)), g2p(vec2<f32>(0.088, 0.130)), g2p(vec2<f32>(0.062, 0.215)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.062, 0.215)), g2p(vec2<f32>(0.048, 0.280)), g2p(vec2<f32>(0.072, 0.335)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.072, 0.335)), g2p(vec2<f32>(0.080, 0.395)), g2p(vec2<f32>(0.095, 0.442)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.095, 0.442)), g2p(vec2<f32>(0.128, 0.495)), g2p(vec2<f32>(0.188, 0.522)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.188, 0.522)), g2p(vec2<f32>(0.226, 0.538)), g2p(vec2<f32>(0.256, 0.532)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.256, 0.532)), g2p(vec2<f32>(0.268, 0.468)), g2p(vec2<f32>(0.312, 0.456)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.312, 0.456)), g2p(vec2<f32>(0.352, 0.456)), g2p(vec2<f32>(0.382, 0.478)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.382, 0.478)), g2p(vec2<f32>(0.422, 0.380)), g2p(vec2<f32>(0.462, 0.306)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.462, 0.306)), g2p(vec2<f32>(0.492, 0.242)), g2p(vec2<f32>(0.432, 0.194)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.432, 0.194)), g2p(vec2<f32>(0.394, 0.174)), g2p(vec2<f32>(0.368, 0.156)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.368, 0.156)), g2p(vec2<f32>(0.362, 0.105)), g2p(vec2<f32>(0.365, 0.068)), r.x, r.y);
  return r.y * sqrt(r.x);
}

fn sd_shell_uv(uv: vec2<f32>) -> f32 {
  if (uv.x < 0.30 || uv.y < 0.17) {
    return 0.15;
  }
  let p = g2p(uv);
  var r = vec2<f32>(1e6, 1.0);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.628, 0.214)), g2p(vec2<f32>(0.715, 0.245)), g2p(vec2<f32>(0.798, 0.320)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.798, 0.320)), g2p(vec2<f32>(0.840, 0.368)), g2p(vec2<f32>(0.858, 0.415)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.858, 0.415)), g2p(vec2<f32>(0.865, 0.478)), g2p(vec2<f32>(0.892, 0.538)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.892, 0.538)), g2p(vec2<f32>(0.878, 0.618)), g2p(vec2<f32>(0.904, 0.692)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.904, 0.692)), g2p(vec2<f32>(0.945, 0.775)), g2p(vec2<f32>(0.935, 0.872)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.935, 0.872)), g2p(vec2<f32>(0.916, 0.948)), g2p(vec2<f32>(0.888, 0.985)), r.x, r.y);
  r = sd_poly_step(p, g2p(vec2<f32>(0.888, 0.985)), g2p(vec2<f32>(0.835, 0.982)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.835, 0.982)), g2p(vec2<f32>(0.735, 0.900)), g2p(vec2<f32>(0.665, 0.842)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.665, 0.842)), g2p(vec2<f32>(0.555, 0.808)), g2p(vec2<f32>(0.478, 0.768)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.478, 0.768)), g2p(vec2<f32>(0.412, 0.720)), g2p(vec2<f32>(0.360, 0.642)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.360, 0.642)), g2p(vec2<f32>(0.352, 0.612)), g2p(vec2<f32>(0.376, 0.598)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.376, 0.598)), g2p(vec2<f32>(0.422, 0.665)), g2p(vec2<f32>(0.500, 0.708)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.500, 0.708)), g2p(vec2<f32>(0.585, 0.694)), g2p(vec2<f32>(0.648, 0.640)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.648, 0.640)), g2p(vec2<f32>(0.706, 0.560)), g2p(vec2<f32>(0.742, 0.462)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.742, 0.462)), g2p(vec2<f32>(0.752, 0.398)), g2p(vec2<f32>(0.695, 0.320)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.695, 0.320)), g2p(vec2<f32>(0.642, 0.258)), g2p(vec2<f32>(0.628, 0.214)), r.x, r.y);
  return r.y * sqrt(r.x);
}

fn sd_ear_uv(uv: vec2<f32>) -> f32 {
  if (uv.x < 0.80 || uv.y < 0.35 || uv.y > 0.60) {
    return 0.15;
  }
  let p = g2p(uv);
  var r = vec2<f32>(1e6, 1.0);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.855, 0.425)), g2p(vec2<f32>(0.905, 0.365)), g2p(vec2<f32>(0.952, 0.392)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.952, 0.392)), g2p(vec2<f32>(0.976, 0.432)), g2p(vec2<f32>(0.956, 0.494)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.956, 0.494)), g2p(vec2<f32>(0.938, 0.544)), g2p(vec2<f32>(0.888, 0.546)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.888, 0.546)), g2p(vec2<f32>(0.848, 0.538)), g2p(vec2<f32>(0.855, 0.425)), r.x, r.y);
  return r.y * sqrt(r.x);
}

fn sd_cavity_uv(uv: vec2<f32>) -> f32 {
  if (uv.x < 0.21 || uv.x > 0.78 || uv.y < 0.16 || uv.y > 0.75) {
    return 0.15;
  }
  let p = g2p(uv);
  var r = vec2<f32>(1e6, 1.0);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.440, 0.210)), g2p(vec2<f32>(0.542, 0.184)), g2p(vec2<f32>(0.635, 0.212)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.635, 0.212)), g2p(vec2<f32>(0.708, 0.305)), g2p(vec2<f32>(0.748, 0.415)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.748, 0.415)), g2p(vec2<f32>(0.728, 0.528)), g2p(vec2<f32>(0.652, 0.638)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.652, 0.638)), g2p(vec2<f32>(0.562, 0.715)), g2p(vec2<f32>(0.482, 0.706)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.482, 0.706)), g2p(vec2<f32>(0.398, 0.648)), g2p(vec2<f32>(0.358, 0.588)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.358, 0.588)), g2p(vec2<f32>(0.278, 0.552)), g2p(vec2<f32>(0.248, 0.495)), r.x, r.y);
  r = sd_qchain_step(p, g2p(vec2<f32>(0.248, 0.495)), g2p(vec2<f32>(0.325, 0.432)), g2p(vec2<f32>(0.440, 0.210)), r.x, r.y);
  return r.y * sqrt(r.x);
}

fn sd_nasal_cavity(p: vec2<f32>) -> f32 {
  var r = vec2<f32>(1e6, 1.0);
  let a = g2p(vec2<f32>(0.492, 0.492));
  let b = g2p(vec2<f32>(0.538, 0.568));
  let c = g2p(vec2<f32>(0.460, 0.576));
  r = sd_poly_step(p, a, b, r.x, r.y);
  r = sd_poly_step(p, b, c, r.x, r.y);
  r = sd_poly_step(p, c, a, r.x, r.y);
  return r.y * sqrt(r.x);
}

fn mask_height(uv: vec2<f32>) -> f32 {
  let p = g2p(uv);
  let cranium = 0.170 * exp(-bm_sq(length((p - g2p(vec2<f32>(0.258, 0.160))) * vec2<f32>(1.18, 0.85)) * 2.45));
  let forehead = 0.094 * exp(-bm_sq(length((p - g2p(vec2<f32>(0.282, 0.105))) * vec2<f32>(1.20, 1.32)) * 3.35));
  let zygoma_r = 0.118 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.344, 0.328)), 0.38) * vec2<f32>(1.30, 1.15)) * 4.2));
  let cheek_l = 0.070 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.142, 0.412)), 0.38) * vec2<f32>(1.45, 1.25)) * 4.8));

  // Chiseled aquiline nose ridge & bulb + sharp nostril undercut plane
  let n_top = 0.056 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.218, 0.256)), -1.42) * vec2<f32>(1.05, 2.75)) * 12.6));
  let n_mid = 0.098 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.205, 0.308)), -1.45) * vec2<f32>(0.92, 2.85)) * 14.2));
  let n_tip = 0.125 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.206, 0.346)), 0.35) * vec2<f32>(1.08, 1.36)) * 17.2));
  let ala_l = 0.052 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.168, 0.356)), 0.35) * vec2<f32>(1.24, 1.44)) * 22.5));
  let ala_r = 0.058 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.264, 0.362)), 0.35) * vec2<f32>(1.20, 1.44)) * 20.5));
  let nose_under = 0.105 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.228, 0.394)), 0.16) * vec2<f32>(0.88, 2.25)) * 20.0));
  let nos_l = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.206, 0.376)), 0.45) * vec2<f32>(1.25, 2.1)) * 42.0));
  let nos_r = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.252, 0.376)), -0.35) * vec2<f32>(1.18, 2.2)) * 40.0));

  // Crisp brow shelf, deeply carved orbital bowls & sculpted upper-lid rim
  let orb_r = 0.124 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.342, 0.246)), 0.40) * vec2<f32>(0.88, 1.30)) * 9.8));
  let brow_r = 0.078 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.332, 0.172)), 0.32) * vec2<f32>(0.76, 3.05)) * 12.6));
  let lid_r = 0.062 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.336, 0.212)), 0.44) * vec2<f32>(0.90, 3.55)) * 19.0));
  let eye_r_hole = 0.095 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.340, 0.232)), 0.48) * vec2<f32>(0.82, 1.92)) * 21.0));

  let orb_l = 0.112 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.125, 0.312)), 0.36) * vec2<f32>(0.94, 1.34)) * 11.0));
  let brow_l = 0.060 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.120, 0.254)), 0.30) * vec2<f32>(0.86, 3.00)) * 15.0));
  let lid_l = 0.044 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.124, 0.294)), 0.36) * vec2<f32>(0.96, 3.40)) * 20.5));
  let eye_l_hole = 0.078 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.124, 0.316)), 0.38) * vec2<f32>(0.92, 2.0)) * 24.5));

  let philtrum = 0.056 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.262, 0.422)), 0.34) * vec2<f32>(2.4, 1.30)) * 23.0));
  let lip_ridge = 0.068 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.290, 0.446)), 0.22) * vec2<f32>(1.15, 3.25)) * 23.0));

  let micro = (bm_vnoise(p * 18.0) - 0.5) * 0.0018;
  return cranium + forehead + zygoma_r + cheek_l + n_top + n_mid + n_tip + ala_l + ala_r
    + brow_r + lid_r + brow_l + lid_l + lip_ridge
    - orb_r - eye_r_hole - orb_l - eye_l_hole - nose_under - 0.048 * (nos_l + nos_r) - philtrum
    + micro;
}

fn shell_height(uv: vec2<f32>) -> f32 {
  let p = g2p(uv);
  let cranium = 0.148 * exp(-bm_sq(length((p - g2p(vec2<f32>(0.735, 0.535))) * vec2<f32>(1.12, 0.78)) * 2.35));
  let temple_facet = 0.118 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.728, 0.352)), -0.78) * vec2<f32>(1.05, 2.55)) * 5.8));
  let jaw_ridge = 0.088 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.680, 0.728)), 0.58) * vec2<f32>(1.25, 2.05)) * 5.0));
  let chin_dome = 0.095 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.562, 0.720)), 0.45) * vec2<f32>(1.12, 2.02)) * 6.6));
  let cheek_hollow = 0.072 * exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.835, 0.675)), 0.42) * vec2<f32>(1.50, 1.12)) * 6.5));
  let neck_drop = -0.084 * smoothstep(0.68, 0.98, uv.y) * smoothstep(0.55, 0.94, uv.x);
  return cranium + temple_facet + jaw_ridge + chin_dome - cheek_hollow + neck_drop;
}

fn ear_height(uv: vec2<f32>) -> f32 {
  let p = g2p(uv);
  let helix = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.862, 0.435)), g2p(vec2<f32>(0.960, 0.372)), g2p(vec2<f32>(0.942, 0.518)), 0.013, 0.012);
  let outer_rim = 0.064 * exp(-bm_sq(max(helix.x + 0.008, 0.0) * 44.0));
  let anti_d = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.885, 0.440)), g2p(vec2<f32>(0.925, 0.422)), g2p(vec2<f32>(0.905, 0.518)), 0.010, 0.008);
  let antihelix = 0.050 * exp(-bm_sq(max(anti_d.x + 0.006, 0.0) * 54.0));
  let concha = 0.080 * exp(-bm_sq(length((p - g2p(vec2<f32>(0.888, 0.478))) * vec2<f32>(1.4, 1.08)) * 22.0));
  let lobe = 0.036 * exp(-bm_sq(length((p - g2p(vec2<f32>(0.908, 0.526))) * vec2<f32>(1.3, 1.45)) * 23.0));
  return 0.024 + outer_rim + antihelix + lobe - concha;
}

fn eval_mech_core(uv: vec2<f32>, t: f32, detail: f32) -> vec4<f32> {
  let p = g2p(uv);
  let aa = 0.0016;

  var col = vec3<f32>(0.006, 0.007, 0.003);
  var bloom = 0.0;

  let c1 = g2p(vec2<f32>(0.558, 0.392));
  let d1 = p - c1;
  let r1 = length(d1);
  let a1 = atan2(d1.y, d1.x);

  // Continuous living counter-rotation of nested cranial turbine drums
  let spin_a = t * 0.52;
  let spin_b = -t * 0.74;
  let pulse = 0.52 + 0.48 * sin(t * 2.15);

  let outer_drum = smoothstep(0.165, 0.158, r1) * smoothstep(0.118, 0.124, r1);
  let fine_grooves = 0.42 + 0.58 * sin(r1 * 360.0 * detail);
  let rad_ticks = 0.48 + 0.52 * smoothstep(-0.1, 0.4, sin((a1 + spin_a * 0.5) * 44.0));
  col = mix(col, vec3<f32>(0.024, 0.026, 0.015) * fine_grooves * (0.58 + 0.42 * rad_ticks), outer_drum * 0.90);

  let gear_ring1 = smoothstep(0.118, 0.112, r1) * smoothstep(0.084, 0.090, r1);
  let teeth1 = smoothstep(-0.15, 0.22, sin((a1 + spin_a) * 32.0));
  let spoke1 = exp(-bm_sq(sin((a1 + spin_a * 0.5) * 3.0) * r1 * 24.0));
  col = mix(col, vec3<f32>(0.040, 0.044, 0.027) * (0.5 + 0.5 * fine_grooves) + vec3<f32>(0.036, 0.032, 0.020) * teeth1, gear_ring1 * 0.90);

  let ring_mid = smoothstep(0.082, 0.078, r1) * smoothstep(0.038, 0.042, r1);
  let rad_ribs = 0.35 + 0.65 * smoothstep(-0.2, 0.4, sin((a1 + spin_b) * 20.0));
  col = mix(col, vec3<f32>(0.018, 0.020, 0.011) * rad_ribs + vec3<f32>(0.030, 0.028, 0.017) * spoke1 * 0.48, ring_mid * 0.92);

  let mring = exp(-bm_sq((r1 - 0.154) * 400.0)) * 0.72
    + exp(-bm_sq((r1 - 0.130) * 360.0)) * 0.85
    + exp(-bm_sq((r1 - 0.106) * 400.0)) * 0.95
    + exp(-bm_sq((r1 - 0.082) * 440.0)) * 0.78
    + exp(-bm_sq((r1 - 0.056) * 420.0)) * 0.85
    + exp(-bm_sq((r1 - 0.036) * 380.0)) * 0.58;
  let spec_dir = normalize(vec2<f32>(-0.72 * cos(t * 0.6), -0.69 + 0.25 * sin(t * 0.8)));
  let spec_arc = 0.30 + 0.70 * max(dot(normalize(d1 + vec2<f32>(1e-5)), spec_dir), 0.0);
  col += vec3<f32>(0.21, 0.22, 0.155) * mring * spec_arc;

  // Breathing furnace heart illuminating inner turbine bevels
  let core_glow = exp(-bm_sq(r1) * 1450.0) * (0.65 + 0.95 * pulse);
  let core_bounce = exp(-bm_sq(r1) * 135.0) * pulse;
  col += vec3<f32>(0.68, 0.22, 0.10) * core_glow * 0.65 + vec3<f32>(0.18, 0.055, 0.025) * core_bounce;
  bloom += core_glow * 0.68 + core_bounce * 0.16;

  let c2 = g2p(vec2<f32>(0.362, 0.472));
  let d2 = p - c2;
  let r2 = length(d2);
  let a2 = atan2(d2.y, d2.x);
  let l_ring = exp(-bm_sq((r2 - 0.062) * 320.0)) + 0.8 * exp(-bm_sq((r2 - 0.048) * 340.0)) + 0.6 * exp(-bm_sq((r2 - 0.032) * 360.0));
  let l_rib = 0.45 + 0.55 * sin((a2 - t * 0.46) * 16.0);
  col += vec3<f32>(0.10, 0.11, 0.072) * l_ring * l_rib * smoothstep(0.44, 0.33, uv.x);

  let arch_d = abs(length((p - g2p(vec2<f32>(0.555, 0.330))) * vec2<f32>(0.92, 1.0)) - 0.175);
  let arch_m = smoothstep(0.022, 0.010, arch_d) * smoothstep(0.28, 0.19, uv.y);
  let arch_ribs = 0.35 + 0.65 * smoothstep(-0.3, 0.3, sin(p.x * 205.0));
  col = mix(col, vec3<f32>(0.056, 0.060, 0.040) * arch_ribs, arch_m * 0.72);

  let top_arc_band = smoothstep(0.068, 0.060, abs(r1 - 0.145))
    * smoothstep(-2.35, -2.05, a1) * smoothstep(-0.82, -1.08, a1)
    * smoothstep(0.35, 0.28, uv.y);
  let cu_louver = 0.66 + 0.34 * smoothstep(-0.25, 0.45, sin((p.x * 1.1 + p.y * 0.35) * 340.0));
  let cu_plate = vec3<f32>(0.165, 0.095, 0.078) * cu_louver + vec3<f32>(0.05, 0.04, 0.032) * exp(-bm_sq((r1 - 0.115) * 180.0));
  col = mix(col, cu_plate, top_arc_band * 0.58);
  col += vec3<f32>(0.20, 0.15, 0.13) * exp(-bm_sq((r1 - 0.158) * 400.0)) * smoothstep(-2.2, -1.9, a1) * smoothstep(-0.85, -1.1, a1) * 0.62;

  let arc_band = smoothstep(0.024, 0.020, abs(r1 - 0.132)) * smoothstep(-0.18, -0.02, a1) * smoothstep(0.95, 0.78, a1);
  let flange_teeth = 0.45 + 0.55 * smoothstep(-0.12, 0.28, sin((a1 + t * 0.18) * 62.0));
  col = mix(col, vec3<f32>(0.165, 0.060, 0.036) * flange_teeth, arc_band * 0.88);
  col += vec3<f32>(0.26, 0.12, 0.075) * exp(-bm_sq((r1 - 0.112) * 460.0)) * smoothstep(-0.16, 0.0, a1) * smoothstep(0.92, 0.78, a1) * 0.85;

  let gum_l = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.422, 0.635)), g2p(vec2<f32>(0.532, 0.600)), g2p(vec2<f32>(0.652, 0.568)), 0.008, 0.011);
  let gum_m = smoothstep(aa, -aa, gum_l.x);
  let gum_seg = 0.52 + 0.48 * sin(gum_l.y * 50.0);
  col = mix(col, vec3<f32>(0.125, 0.044, 0.028) * gum_seg, gum_m * 0.90);

  let tbar_d = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.435, 0.654)), g2p(vec2<f32>(0.525, 0.630)), g2p(vec2<f32>(0.610, 0.606)), 0.012, 0.011);
  let tbar_m = smoothstep(aa, -aa, tbar_d.x);
  let tooth_gap = smoothstep(0.06, 0.24, abs(sin(tbar_d.y * 36.0)));
  let tooth_bevel = smoothstep(0.75, -0.45, tbar_d.z);
  col = mix(col, vec3<f32>(0.056, 0.060, 0.040) * (0.30 + 0.70 * tooth_bevel) * tooth_gap, tbar_m);

  let rod1 = sd_seg(p, g2p(vec2<f32>(0.440, 0.308)), g2p(vec2<f32>(0.700, 0.470))) - 0.0036;
  let rod2 = sd_seg(p, g2p(vec2<f32>(0.450, 0.298)), g2p(vec2<f32>(0.708, 0.458))) - 0.0017;
  let rod3 = sd_seg(p, g2p(vec2<f32>(0.545, 0.175)), g2p(vec2<f32>(0.436, 0.365))) - 0.0028;
  col = mix(col, vec3<f32>(0.048, 0.052, 0.035), smoothstep(aa, -aa, rod1));
  col = mix(col, vec3<f32>(0.24, 0.25, 0.18), smoothstep(aa, -aa, rod2));
  col = mix(col, vec3<f32>(0.11, 0.12, 0.085), smoothstep(aa, -aa, rod3));

  let w1 = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.305, 0.462)), g2p(vec2<f32>(0.475, 0.398)), g2p(vec2<f32>(0.652, 0.432)), 0.0011, 0.0011);
  let w2 = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.328, 0.482)), g2p(vec2<f32>(0.502, 0.418)), g2p(vec2<f32>(0.678, 0.472)), 0.0010, 0.0010);
  let w3 = bm_sd_taper_qbez(p, g2p(vec2<f32>(0.436, 0.312)), g2p(vec2<f32>(0.546, 0.452)), g2p(vec2<f32>(0.668, 0.402)), 0.0010, 0.0010);
  let wm1 = smoothstep(0.0012, 0.0, w1.x);
  let wm2 = smoothstep(0.0012, 0.0, w2.x);
  let wm3 = smoothstep(0.0012, 0.0, w3.x);
  let sp1 = exp(-bm_sq((fract(w1.y - t * 0.52) - 0.5) * 14.0));
  let sp2 = exp(-bm_sq((fract(w2.y - t * 0.42 + 0.37) - 0.5) * 14.0));
  let sp3 = exp(-bm_sq((fract(w3.y - t * 0.60 + 0.71) - 0.5) * 14.0));
  col = mix(col, vec3<f32>(0.24, 0.068, 0.042) + vec3<f32>(1.15, 0.42, 0.18) * sp1 * 0.90, wm1);
  col = mix(col, vec3<f32>(0.20, 0.060, 0.038) + vec3<f32>(1.00, 0.36, 0.15) * sp2 * 0.80, wm2);
  col = mix(col, vec3<f32>(0.22, 0.064, 0.040) + vec3<f32>(1.10, 0.40, 0.16) * sp3 * 0.85, wm3);
  bloom += (wm1 * sp1 + wm2 * sp2 + wm3 * sp3) * 0.46;

  // Seamless interlocked origami titanium maxilla skull shield with subtle brushed tooth
  var p_all = vec2<f32>(1e6, 1.0);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.398, 0.456)), g2p(vec2<f32>(0.492, 0.492)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.492, 0.492)), g2p(vec2<f32>(0.568, 0.470)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.568, 0.470)), g2p(vec2<f32>(0.658, 0.495)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.658, 0.495)), g2p(vec2<f32>(0.630, 0.562)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.630, 0.562)), g2p(vec2<f32>(0.542, 0.580)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.542, 0.580)), g2p(vec2<f32>(0.454, 0.584)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.454, 0.584)), g2p(vec2<f32>(0.382, 0.556)), p_all.x, p_all.y);
  p_all = sd_poly_step(p, g2p(vec2<f32>(0.382, 0.556)), g2p(vec2<f32>(0.398, 0.456)), p_all.x, p_all.y);
  let d_armor = p_all.y * sqrt(p_all.x);
  let m_armor = smoothstep(aa, -aa, d_armor);

  let left_split = smoothstep(0.0, 0.008, (uv.x - 0.492) + (uv.y - 0.492) * 0.36);
  let right_split = smoothstep(0.0, 0.008, (uv.x - 0.568) - (uv.y - 0.470) * 0.16);
  let brushed = bm_painterly_brush(p, vec2<f32>(0.85, -0.52), 18.0 * detail, 0.65);
  var armor_col = mix(vec3<f32>(0.088, 0.094, 0.062), vec3<f32>(0.160, 0.168, 0.122), left_split);
  armor_col = mix(armor_col, vec3<f32>(0.105, 0.112, 0.076), right_split);
  armor_col *= (0.76 + 0.38 * clamp((0.585 - uv.y) * 8.0, 0.0, 1.0)) * (0.86 + 0.24 * brushed);
  armor_col += vec3<f32>(0.035, 0.012, 0.006) * pulse * smoothstep(0.56, 0.47, uv.y);
  col = mix(col, armor_col, m_armor);

  let seam_l = sd_seg(p, g2p(vec2<f32>(0.492, 0.492)), g2p(vec2<f32>(0.458, 0.578)));
  let seam_r = sd_seg(p, g2p(vec2<f32>(0.492, 0.492)), g2p(vec2<f32>(0.538, 0.568)));
  let seam_m = sd_seg(p, g2p(vec2<f32>(0.568, 0.470)), g2p(vec2<f32>(0.582, 0.568)));
  let seam_top = sd_seg(p, g2p(vec2<f32>(0.492, 0.492)), g2p(vec2<f32>(0.568, 0.470)));
  let seam_bot = sd_seg(p, g2p(vec2<f32>(0.454, 0.584)), g2p(vec2<f32>(0.630, 0.562)));
  col = mix(col, vec3<f32>(0.008, 0.010, 0.004), exp(-bm_sq(seam_m * 480.0)) * m_armor * 0.88);
  col += vec3<f32>(0.58, 0.60, 0.46) * (exp(-bm_sq(seam_l * 520.0)) * 0.95 + exp(-bm_sq(seam_top * 480.0)) * 0.55) * m_armor;
  col += vec3<f32>(0.28, 0.30, 0.22) * (exp(-bm_sq(seam_r * 520.0)) * 0.55 + exp(-bm_sq(seam_bot * 460.0)) * 0.40) * m_armor;

  let d_nas = sd_nasal_cavity(p);
  let m_nas = smoothstep(aa, -aa, d_nas);
  let nas_ribs = 0.14 + 0.86 * smoothstep(0.05, 0.9, sin(p.x * 340.0));
  let nas_col = mix(vec3<f32>(0.004, 0.005, 0.002), vec3<f32>(0.048, 0.052, 0.032) * nas_ribs, smoothstep(0.49, 0.575, uv.y) * 0.68);
  col = mix(col, nas_col, m_nas);
  col = mix(col, vec3<f32>(0.003, 0.004, 0.002), exp(-bm_sq(d_nas * 320.0)) * 0.88);

  let grime = bm_ridge3_spatial(vec3<f32>(p * 16.0 * detail, 1.3));
  let mech_luma = clamp(dot(col, vec3<f32>(0.2126, 0.7152, 0.0722)) * 2.4, 0.0, 1.0);
  let mech_tooth = bm_charcoal_grain(p, mech_luma, 38.0 * detail);
  col *= (0.74 + 0.32 * grime) * mix(0.84, 1.06, mech_tooth);
  col *= mix(0.20, 1.0, smoothstep(0.29, 0.43, uv.x));
  return vec4<f32>(col, bloom);
}

fn shade_porcelain(
  n_raw: vec3<f32>,
  base_albedo: vec3<f32>,
  p: vec2<f32>,
  flow_dir: vec2<f32>,
  t: f32,
  spec_scale: f32,
  ao: f32,
  detail: f32,
) -> vec4<f32> {
  // Broad creamy oil/gouache brushwork & micro-pore roughness (avoids combed-bristle streaks)
  let brush_coarse = bm_painterly_brush(p, flow_dir, 4.4 * detail, 0.36);
  let brush_fine = bm_painterly_brush(p + vec2<f32>(0.17, -0.09), flow_dir, 11.5 * detail, 0.44);
  let brush = brush_coarse * 0.65 + brush_fine * 0.35;
  let fperp = vec2<f32>(-flow_dir.y, flow_dir.x);
  let n_brush = vec3<f32>(fperp * ((brush_coarse - 0.5) * 0.075 + (brush_fine - 0.5) * 0.042), 0.0);
  let n = bm_safe_norm(n_raw + n_brush);

  let v = vec3<f32>(0.0, 0.0, 1.0);
  // Subtle roving porcelain spotlight breathes across the sculptural planes
  let key_dir = bm_safe_norm(vec3<f32>(0.18 + 0.10 * sin(t * 1.15), -0.72 + 0.08 * cos(t * 0.92), 0.67));
  let fill_dir = bm_safe_norm(vec3<f32>(-0.72, 0.25, 0.64));
  let rim_dir = bm_safe_norm(vec3<f32>(-0.80, -0.35, 0.48));

  let ndl_raw = dot(n, key_dir);
  let ndl = max(ndl_raw, 0.0);
  let fill = max(dot(n, fill_dir), 0.0);
  let h = bm_safe_norm(key_dir + v);
  let ndh = max(dot(n, h), 0.0);
  let ndv = max(dot(n, v), 0.02);

  let pits = bm_micro_pits2(p * (12.5 * detail), 1.0);
  let micro_pore = clamp(pits * 0.72 + (1.0 - brush_fine) * 0.35, 0.0, 1.0);

  // Warm-ivory / cool-jade subsurface terminator bleed across curved porcelain planes
  let sss = bm_sss_wrap(ndl_raw, 0.42, vec3<f32>(0.34, 0.39, 0.24), micro_pore);

  let shadow_tint = vec3<f32>(0.011, 0.014, 0.005);
  let mid_tint = base_albedo * vec3<f32>(0.25, 0.27, 0.21);
  let lit_tint = base_albedo * vec3<f32>(0.94, 0.96, 0.90);

  let sss_luma = dot(sss, vec3<f32>(0.299, 0.587, 0.114));
  var diff = mix(shadow_tint, mid_tint, smoothstep(0.08, 0.46, sss_luma));
  diff = mix(diff, lit_tint, smoothstep(0.42, 0.84, sss_luma));
  diff += base_albedo * (sss - vec3<f32>(sss_luma)) * 0.55;
  diff += vec3<f32>(0.014, 0.016, 0.008) * fill * 0.32;

  // Subtle painterly impasto pigment modulation + charcoal tooth biting into shadow crevices
  let impasto_val = mix(0.92, 1.07, brush);
  diff *= impasto_val;
  let pre_lum = clamp(dot(diff * ao, vec3<f32>(0.2126, 0.7152, 0.0722)) * 2.1, 0.0, 1.0);
  let tooth = bm_charcoal_grain(p, pre_lum, 36.0 * detail);
  let crevice_w = 1.0 - smoothstep(0.18, 0.78, ao);
  diff *= mix(1.0, mix(0.76, 1.12, tooth), 0.24 + 0.50 * crevice_w);

  // Micro-pore roughness modulation breaks up specular glaze sheen organically
  let rough_var = mix(0.82, 1.18, micro_pore);
  let spec_sharp = bm_pow_safe(ndh, 54.0 / rough_var) * 2.15 * spec_scale * mix(0.86, 1.12, brush_coarse);
  let spec_broad = bm_pow_safe(ndh, 14.0) * 0.28 * spec_scale;
  let sheen = bm_silk_sheen_brdf(n, v, key_dir, vec3<f32>(flow_dir, 0.0), 0.38 * rough_var) * 0.09 * spec_scale;
  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.048)).x;
  let rim = bm_pow_safe(clamp(1.0 - ndv, 0.0, 1.0), 2.8) * max(dot(n, rim_dir), 0.0) * 0.16;

  let col = (diff + vec3<f32>(1.42, 1.44, 1.38) * (spec_sharp + spec_broad + sheen)
    + vec3<f32>(0.13, 0.15, 0.08) * (fres * 0.30 + rim)) * ao;

  let lum = dot(col, vec3<f32>(0.2126, 0.7152, 0.0722));
  let bloom = clamp((lum - 1.35) * 0.32, 0.0, 0.42) * smoothstep(0.65, 1.25, spec_sharp + lum * 0.14);
  return vec4<f32>(col, bloom);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  let uv = in.uv;
  let p = g2p(uv);
  let aa = 0.0018;

  var col = vec3<f32>(0.0003, 0.0004, 0.0002);
  var bloom = 0.0;

  // Breathing float on the detached porcelain mask (zero at t=0, clearly alive over 3s)
  let breathe = sin(t * 2.094);
  let mask_shift = vec2<f32>(-0.011 * breathe, -0.0085 * breathe);
  let mask_ang = 0.022 * sin(t * 2.094 + 0.35);
  let mask_pivot = vec2<f32>(0.27, 0.28);
  let m_uv = mask_pivot + rot2((uv - mask_shift - mask_pivot) * vec2<f32>(1.0, REF_H_OVER_W), -mask_ang) / vec2<f32>(1.0, REF_H_OVER_W);

  let d_mask = sd_mask_uv(m_uv);
  let d_shell = sd_shell_uv(uv);
  let d_ear = sd_ear_uv(uv);
  let d_cav = sd_cavity_uv(uv);

  // Subtle charcoal-textured olive atmospheric halo around head silhouette
  let d_sil = min(min(d_mask, d_shell), min(d_ear, d_cav));
  let halo = exp(-max(d_sil, 0.0) * 15.0) * smoothstep(0.22, -0.02, d_sil);
  let halo_fade = 1.0 - 0.55 * smoothstep(0.6, 0.99, uv.y) * smoothstep(0.55, 0.15, uv.x);
  let halo_grain = bm_charcoal_grain(p, halo * 0.5, 24.0 * detail);
  col += vec3<f32>(0.015, 0.019, 0.0034) * halo * halo_fade * mix(0.70, 1.35, halo_grain);

  // Layer 1: Mechanical cranial core cavity
  if (d_cav < 0.012) {
    let m_cav = smoothstep(aa, -aa, d_cav);
    let mech = eval_mech_core(uv, t, detail);
    let sh_mask = smoothstep(-0.004, 0.055, d_mask);
    let sh_wall = smoothstep(0.0, 0.026, -d_cav);
    let cav_ao = mix(0.22, 1.0, sh_mask) * mix(0.42, 1.0, sh_wall);
    col = mix(col, mech.rgb * cav_ao, m_cav);
    bloom = mix(bloom, mech.a * cav_ao, m_cav);
  }

  // Layer 2: Right/lower sculpted olive-ivory porcelain shell + anatomical ear
  if (d_shell < 0.020 || d_ear < 0.020) {
    let eps = 0.0030;
    if (d_shell < 0.010) {
      let m_shell = smoothstep(aa, -aa, d_shell);
      let hc = shell_height(uv);
      let hx = shell_height(uv + vec2<f32>(eps / REF_H_OVER_W, 0.0));
      let hy = shell_height(uv + vec2<f32>(0.0, eps));
      let n = bm_safe_norm(vec3<f32>((hc - hx) * 52.0, (hc - hy) * 52.0, 1.0));

      let edge_prox = smoothstep(0.042, 0.0, -d_shell);
      let shell_flow = normalize(mix(vec2<f32>(-0.62, 0.78), vec2<f32>(-0.22, 0.97), smoothstep(0.48, 0.85, uv.y)));
      let s_brush = bm_painterly_brush(p, shell_flow, 4.8 * detail, 0.38);

      let temple_hi = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.735, 0.312)), -0.82) * vec2<f32>(0.88, 3.2)) * 7.6));
      let chin_hi = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.558, 0.728)), 0.44) * vec2<f32>(1.18, 2.55)) * 12.2));
      let jaw_rim_hi = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.685, 0.742)), 0.62) * vec2<f32>(1.05, 3.6)) * 10.5));
      let wall_rim = exp(-bm_sq((d_shell + 0.0018) * 300.0)) * smoothstep(0.45, 0.70, uv.x) * smoothstep(0.66, 0.18, uv.y);

      let jaw_sh = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.422, 0.678)), 0.55) * vec2<f32>(1.55, 1.3)) * 8.2));
      let cheek_sh = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.832, 0.688)), 0.38) * vec2<f32>(1.40, 0.85)) * 5.8));
      let under_chin_sh = exp(-bm_sq(length(to_local(p, g2p(vec2<f32>(0.625, 0.822)), 0.40) * vec2<f32>(0.90, 2.2)) * 8.5));
      let neck_fade = smoothstep(0.99, 0.68, uv.y);
      let shell_ao = clamp(mix(0.14, 1.0, neck_fade) * (1.0 - jaw_sh * 0.68 - cheek_sh * 0.44 - under_chin_sh * 0.48), 0.08, 1.0);

      let shell_alb = mix(vec3<f32>(0.34, 0.35, 0.29), vec3<f32>(0.76, 0.77, 0.72), smoothstep(0.68, 0.24, uv.y) * 0.55 + edge_prox * 0.28);
      let lit = shade_porcelain(n, shell_alb, p, shell_flow, t, 0.94, shell_ao, detail);
      let sheen_mod = 0.88 + 0.12 * sin(t * 2.094 + 0.8);
      var s_col = lit.rgb
        + vec3<f32>(2.85, 2.90, 2.78) * (temple_hi * 0.96 + wall_rim * 0.78) * mix(0.92, 1.06, s_brush) * sheen_mod
        + vec3<f32>(1.45, 1.48, 1.40) * (chin_hi * 0.72 + jaw_rim_hi * 0.42) * mix(0.92, 1.06, s_brush);

      // Calligraphic crisp porcelain lower-lip specular bevel flush on inner rim
      let lip_rib = bm_calligraphy_ribbon(p, g2p(vec2<f32>(0.538, 0.706)), g2p(vec2<f32>(0.594, 0.678)), g2p(vec2<f32>(0.648, 0.652)), 0.0044, 0.0022, 0.78);
      s_col = mix(s_col, vec3<f32>(3.60, 3.65, 3.55), lip_rib.x * 0.96);

      let craze = smoothstep(0.92, 0.985, bm_ridge3_spatial(vec3<f32>(p * 26.0 * detail, 2.7)));
      s_col *= 1.0 - craze * edge_prox * 0.30;
      s_col = mix(vec3<f32>(0.011, 0.014, 0.003), s_col, smoothstep(0.988, 0.78, uv.y));
      col = mix(col, s_col, m_shell);
      bloom = mix(bloom, max(lit.a, lip_rib.x * 0.50 + temple_hi * 0.20), m_shell);
    }

    if (d_ear < 0.010) {
      let m_ear = smoothstep(aa, -aa, d_ear);
      let hc = ear_height(uv);
      let hx = ear_height(uv + vec2<f32>(eps / REF_H_OVER_W, 0.0));
      let hy = ear_height(uv + vec2<f32>(0.0, eps));
      let n = bm_safe_norm(vec3<f32>((hc - hx) * 46.0, (hc - hy) * 46.0, 1.0));
      let concha_ao = mix(0.14, 1.0, smoothstep(0.0, 0.036, length(p - g2p(vec2<f32>(0.888, 0.478)))));
      let ear_lit = shade_porcelain(n, vec3<f32>(0.26, 0.27, 0.22), p, vec2<f32>(-0.25, 0.97), t, 0.88, concha_ao, detail);
      let glint = exp(-bm_sq(length((p - g2p(vec2<f32>(0.892, 0.486))) * vec2<f32>(2.1, 1.35)) * 90.0));
      col = mix(col, ear_lit.rgb + vec3<f32>(1.65, 1.68, 1.60) * glint * 0.72, m_ear);
      bloom = mix(bloom, ear_lit.a + glint * 0.24, m_ear);
    }
  }

  // Soft cast drop shadow from floating mask onto core & right shell
  if (d_mask > 0.0 && d_mask < 0.088) {
    let d_sh = sd_mask_uv(m_uv - vec2<f32>(0.020, 0.020));
    let drop_s = smoothstep(0.052, -0.015, d_sh) * smoothstep(-0.005, 0.005, d_mask);
    col *= 1.0 - drop_s * 0.68;
  }

  // Layer 3: Hero detached sculpted porcelain face mask (painterly brushwork + SSS + charcoal grain)
  if (d_mask < 0.010) {
    let m_mask = smoothstep(aa, -aa, d_mask);
    let eps = 0.0028;
    let hc = mask_height(m_uv);
    let hx = mask_height(m_uv + vec2<f32>(eps / REF_H_OVER_W, 0.0));
    let hy = mask_height(m_uv + vec2<f32>(0.0, eps));
    let n = bm_safe_norm(vec3<f32>((hc - hx) * 60.0, (hc - hy) * 60.0, 1.0));

    let mp = g2p(m_uv);
    let mask_flow = normalize(mix(vec2<f32>(-0.34, 0.94), vec2<f32>(-0.78, 0.62), smoothstep(0.14, 0.44, m_uv.y)));
    let m_brush = bm_painterly_brush(mp, mask_flow, 4.6 * detail, 0.38);

    // Serene arched half-lidded obsidian eyes with crisp upper-lid crease
    let er_l = to_local(mp, g2p(vec2<f32>(0.338, 0.230)), 0.44);
    let er_arch = er_l.y - 0.14 * (er_l.x * er_l.x) / 0.048;
    let eye_r_s = bm_sd_ellipsoid(vec3<f32>(er_l.x, er_arch, 0.0), vec3<f32>(0.048, 0.0175, 1.0));
    let eye_r_m = smoothstep(0.0032, -0.0026, eye_r_s);

    let el_l = to_local(mp, g2p(vec2<f32>(0.126, 0.314)), 0.34);
    let el_arch = el_l.y - 0.10 * (el_l.x * el_l.x) / 0.032;
    let eye_l_s = bm_sd_ellipsoid(vec3<f32>(el_l.x, el_arch, 0.0), vec3<f32>(0.030, 0.013, 1.0));
    let eye_l_m = smoothstep(0.0032, -0.0026, eye_l_s);

    // Soft feathered sculptural brow shadow ridges & upper-lid fold (no hard pencil lines)
    let brow_r_d = bm_sd_taper_qbez(mp, g2p(vec2<f32>(0.256, 0.214)), g2p(vec2<f32>(0.334, 0.160)), g2p(vec2<f32>(0.420, 0.178)), 0.0028, 0.0014).x;
    let brow_r_m = exp(-bm_sq(max(brow_r_d, 0.0) * 32.0)) * 0.70;
    let lid_cr_r = exp(-bm_sq(max(bm_sd_taper_qbez(mp, g2p(vec2<f32>(0.292, 0.236)), g2p(vec2<f32>(0.338, 0.200)), g2p(vec2<f32>(0.388, 0.208)), 0.0016, 0.0009).x, 0.0) * 82.0));
    let brow_l_d = bm_sd_taper_qbez(mp, g2p(vec2<f32>(0.088, 0.278)), g2p(vec2<f32>(0.126, 0.246)), g2p(vec2<f32>(0.170, 0.264)), 0.0022, 0.0012).x;
    let brow_l_m = exp(-bm_sq(max(brow_l_d, 0.0) * 36.0)) * 0.58;

    let sock_r_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.344, 0.252)), 0.42) * vec2<f32>(0.84, 1.38)) * 13.5));
    let glabella_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.262, 0.236)), -0.35) * vec2<f32>(1.55, 0.92)) * 13.5));
    let sock_l_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.126, 0.324)), 0.34) * vec2<f32>(0.94, 1.48)) * 16.0));
    let side_l_sh = smoothstep(0.19, 0.055, m_uv.x) * smoothstep(0.08, 0.40, m_uv.y);
    let under_nose_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.228, 0.388)), 0.16) * vec2<f32>(0.88, 1.92)) * 18.2));
    let lower_chk_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.165, 0.455)), 0.45) * vec2<f32>(1.05, 1.55)) * 11.2));
    let philtrum_sh = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.264, 0.424)), 0.34) * vec2<f32>(2.4, 1.2)) * 21.5));

    let nos_l = smoothstep(0.012, 0.003, length(to_local(mp, g2p(vec2<f32>(0.204, 0.376)), 0.45) * vec2<f32>(1.15, 2.0)));
    let nos_r = smoothstep(0.012, 0.003, length(to_local(mp, g2p(vec2<f32>(0.252, 0.376)), -0.35) * vec2<f32>(1.10, 2.1)));

    let mask_ao = clamp(
      1.0 - sock_r_sh * 0.72 - glabella_sh * 0.48 - sock_l_sh * 0.68 - brow_r_m * 0.68 - brow_l_m * 0.54 - lid_cr_r * 0.44
      - under_nose_sh * 0.56 - philtrum_sh * 0.42 - side_l_sh * 0.58 - lower_chk_sh * 0.32,
      0.06, 1.0
    );

    let crown_hi = exp(-bm_sq(length((mp - g2p(vec2<f32>(0.278, 0.112))) * vec2<f32>(1.12, 1.32)) * 7.8));
    let cheek_hi = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.378, 0.312)), 0.45) * vec2<f32>(1.52, 1.06)) * 11.4));
    let nose_hi = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.214, 0.314)), -1.42) * vec2<f32>(1.15, 3.15)) * 15.2));
    let lid_hi_r = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.336, 0.210)), 0.42) * vec2<f32>(0.98, 4.4)) * 22.0));
    let lip_hi = exp(-bm_sq(length(to_local(mp, g2p(vec2<f32>(0.292, 0.448)), 0.20) * vec2<f32>(1.65, 3.2)) * 22.5));

    let hi_gate = mix(0.14, 1.0, smoothstep(0.16, 0.80, mask_ao));
    let m_lit = shade_porcelain(n, vec3<f32>(0.96, 0.97, 0.92), mp, mask_flow, t, 1.18, mask_ao, detail);
    let m_sheen = 0.90 + 0.10 * cos(t * 2.094 - 0.5);
    var m_col = m_lit.rgb
      + (vec3<f32>(2.95, 2.98, 2.88) * (crown_hi * 0.96 + cheek_hi * 0.78 + nose_hi * 0.52)
      + vec3<f32>(1.75, 1.78, 1.70) * (lid_hi_r * 0.52 + lip_hi * 0.62)) * hi_gate * mix(0.92, 1.06, m_brush) * m_sheen;

    // Crisp beveled ceramic fracture thickness rim
    let frac_edge = smoothstep(0.32, 0.38, m_uv.x) + smoothstep(0.45, 0.50, m_uv.y);
    let thick_rim = exp(-bm_sq((d_mask + 0.0020) * 290.0)) * clamp(frac_edge, 0.0, 1.0);
    m_col += vec3<f32>(1.30, 1.32, 1.26) * thick_rim;

    // Deep obsidian eye interiors with sharp wet corneal glint
    let eye_glint_r = exp(-bm_sq(length(mp - g2p(vec2<f32>(0.340, 0.224))) * 225.0));
    let eye_glint_l = exp(-bm_sq(length(mp - g2p(vec2<f32>(0.128, 0.310))) * 245.0));
    m_col = mix(m_col, vec3<f32>(0.003, 0.004, 0.002) + vec3<f32>(1.55, 1.58, 1.48) * (eye_glint_r * 0.75 + eye_glint_l * 0.48), max(eye_r_m, eye_l_m));
    m_col = mix(m_col, vec3<f32>(0.005, 0.007, 0.003), max(nos_l, nos_r) * 0.96);

    let m_craze = smoothstep(0.93, 0.99, bm_ridge3_spatial(vec3<f32>(mp * 22.0 * detail, 0.4)));
    m_col *= 1.0 - m_craze * smoothstep(0.055, 0.0, -d_mask) * 0.20;

    let m_bloom = max(m_lit.a, (crown_hi * 0.26 + cheek_hi * 0.18 + lip_hi * 0.16 + eye_glint_r * 0.28) * mask_ao);
    col = mix(col, m_col, m_mask);
    bloom = mix(bloom, m_bloom, m_mask);
  }

  // Drifting porcelain dust & warm copper sparks rising smoothly out of the fracture chasm
  var motes = 0.0;
  for (var i = 0; i < 12; i = i + 1) {
    let fi = f32(i);
    let seed = bm_hash22(vec2<f32>(fi * 1.73, 4.19));
    let life = fract(seed.y + t * (0.14 + 0.08 * seed.x));
    let mx = 0.42 + (seed.x - 0.5) * 0.44 + sin(t * 1.4 + fi * 2.1) * 0.022;
    let my = 0.68 - life * 0.58;
    let md = length(p - g2p(vec2<f32>(mx, my)));
    let fade = sin(life * 3.14159265);
    motes += exp(-bm_sq(md * 265.0)) * fade * (0.40 + 0.60 * seed.x);
  }
  col += vec3<f32>(0.95, 0.64, 0.42) * motes * 0.52;
  bloom += motes * 0.45;

  return vec4<f32>(col * intensity, clamp(bloom, 0.0, 1.0));
}
