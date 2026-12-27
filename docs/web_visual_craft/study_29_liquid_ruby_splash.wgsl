// SPDX-License-Identifier: MIT
// Study 29 — Liquid Ruby Splash (Linear HDR WebGPU raymarched refractive glass-ruby ribbon & mirror pool).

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

const POOL_Y: f32 = -0.92;
const TOP_Y: f32 = 1.24;
const SPLASH_H: f32 = 2.16;
const LOOP_S: f32 = 4.80;
const VOID_BG: vec3<f32> = vec3<f32>(0.00022, 0.00012, 0.00022);

fn sq(x: f32) -> f32 {
  return x * x;
}

fn gauss(x: f32, mu: f32, w: f32) -> f32 {
  let d = (x - mu) / max(w, 1e-4);
  return exp(-d * d);
}

fn safe_norm(v: vec3<f32>) -> vec3<f32> {
  let l2 = dot(v, v);
  if (!(l2 > 1e-14)) { return vec3<f32>(0.0, 1.0, 0.0); }
  return v * inverseSqrt(l2);
}

fn smin_poly(a: f32, b: f32, k: f32) -> f32 {
  let kk = max(k, 1e-5);
  let h = max(kk - abs(a - b), 0.0) / kk;
  return min(a, b) - h * h * kk * 0.25;
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

// Sculptural ascending S-spine matching blown Venetian glass poise with subtle seamless undulation.
fn spine_xz(s: f32, lp: f32) -> vec2<f32> {
  let root_fade = smoothstep(0.0, 0.08, s);
  let motion_amp = smoothstep(0.02, 0.18, s) * (1.0 - 0.25 * smoothstep(0.85, 1.0, s));
  let wave_x = (sin(lp - s * 5.0) * 0.014 + sin(lp * 2.0 - s * 8.0) * 0.004) * motion_amp;
  let wave_z = cos(lp - s * 4.2) * 0.014 * motion_amp;

  // Poised asymmetric belly right -> sharp pinched elbow left -> taut slender filament -> slightly-left crown.
  let belly_r = 0.108 * gauss(s, 0.21, 0.13);
  let hip_l = -0.024 * gauss(s, 0.08, 0.065);
  let elbow_l = -0.140 * gauss(s, 0.49, 0.125);
  let neck_drift = -0.036 * smoothstep(0.32, 0.62, s);
  let neck_s = 0.036 * gauss(s, 0.72, 0.145) - 0.022 * smoothstep(0.84, 0.98, s);

  let sx = (hip_l + belly_r + elbow_l + neck_drift + neck_s + wave_x) * root_fade;
  let sz = (0.045 * sin(s * 5.4) - 0.022 * sin(s * 9.5) + wave_z) * root_fade;
  return vec2<f32>(sx, sz);
}

// Sleek glossy pendant crown droplet with fuller dome top & smooth surface-tension taper.
fn sd_crown_drop(p: vec3<f32>, r: f32, stretch: f32) -> f32 {
  let h_span = max(r * stretch, 1e-4);
  let sy = p.y / h_span;
  let u_h = clamp((sy + 1.0) * 0.5, 0.0, 1.0);
  let d_sph = 2.0 * u_h - 1.0;
  let dome = sqrt(max(1.0 - d_sph * d_sph, 0.0));
  let neck_taper = mix(0.36, 1.04, smoothstep(0.0, 0.68, u_h));
  let r_prof = r * dome * neck_taper + r * 0.14 * (1.0 - smoothstep(0.0, 0.36, u_h));
  let py = clamp(p.y, -h_span * 1.04, h_span * 0.96);
  let d_v = abs(p.y - py);
  let d_r = length(p.xz) - r_prof;
  return (length(vec2<f32>(max(d_r, 0.0), d_v)) + min(max(d_r, d_v), 0.0)) * 0.68;
}

// Glossy surface-tension micro-pearl ellipsoid tilted slightly along its arc trajectory.
fn sd_pearl(p: vec3<f32>, r: f32, tilt: f32, elong: f32) -> f32 {
  let pr = vec3<f32>(rot2(p.xy, tilt), p.z);
  let q = vec3<f32>(pr.x, pr.y / elong, pr.z);
  return (length(q) - r) * min(1.0, elong) * 0.9;
}

// 6 delicate orbiting/floating ruby micro-pearls flanking the twisted elbow, belly rim & crown.
fn droplet_spec(idx: i32, lp: f32) -> vec4<f32> {
  if (idx == 0) {
    return vec4<f32>(-0.228 + 0.014 * sin(lp + 0.4), -0.02 + 0.028 * cos(lp + 0.4), 0.09 + 0.018 * sin(lp), 0.0145);
  }
  if (idx == 1) {
    return vec4<f32>(0.218 + 0.015 * cos(lp + 1.6), -0.26 + 0.024 * sin(lp + 1.6), 0.08 + 0.016 * cos(lp + 0.7), 0.0115);
  }
  if (idx == 2) {
    return vec4<f32>(0.105 + 0.011 * sin(lp + 2.8), 0.56 + 0.026 * cos(lp + 2.8), -0.05 + 0.014 * sin(lp + 1.2), 0.0095);
  }
  if (idx == 3) {
    return vec4<f32>(-0.155 + 0.012 * cos(lp + 3.7), 0.94 + 0.020 * sin(lp + 3.7), 0.05 + 0.012 * cos(lp + 2.0), 0.010);
  }
  if (idx == 4) {
    return vec4<f32>(0.292 + 0.012 * sin(lp + 4.9), -0.46 + 0.018 * cos(lp + 4.9), -0.04 + 0.015 * sin(lp + 2.9), 0.0085);
  }
  return vec4<f32>(-0.268 + 0.010 * cos(lp + 5.5), 0.24 + 0.022 * sin(lp + 5.5), -0.06 + 0.014 * cos(lp + 3.8), 0.0072);
}

fn sd_ruby_splash(p: vec3<f32>, lp: f32) -> f32 {
  let s_raw = (p.y - POOL_Y) / SPLASH_H;
  let s = clamp(s_raw, 0.0, 1.0);
  let sp = spine_xz(s, lp);
  let rel = p.xz - sp;

  // Dramatic helical twist rotating the broad fluted lower ribbon into a sharp edge-on waist elbow.
  let twist = -0.34 + 2.35 * smoothstep(0.06, 0.72, s) + 0.16 * sin(lp);
  let loc = rot2(rel, twist);

  let belly_env = gauss(s, 0.20, 0.145);
  let waist_env = gauss(s, 0.48, 0.105);
  let upper_env = smoothstep(0.46, 0.68, s);

  // Delicate upward-travelling Rayleigh-Plateau capillary beads along the slender pulled glass filament.
  let cap_mask = smoothstep(0.48, 0.64, s) * (1.0 - smoothstep(0.88, 0.96, s));
  let cap_wave = 1.0
    + 0.20 * sin(s * 62.0 - lp * 2.0) * cap_mask
    + 0.10 * sin(s * 118.0 - lp * 3.0 + 1.1) * cap_mask;

  // Sleek sculpted glass proportions: broad thin fluted belly, knife-thin waist, gossamer filament neck.
  let rx = mix(0.056, 0.0135, upper_env) + belly_env * 0.094 + waist_env * 0.012;
  let rz = mix(0.036, 0.0115, upper_env) + belly_env * 0.008 + waist_env * 0.004;

  let rad_x = max(rx * cap_wave, 0.0075);
  let rad_z = max(rz * cap_wave, 0.0075);

  // Steep concave glass meniscus foot joining cleanly to the mirror ripples.
  let flare = exp(-s * 24.0);
  let flare_r = 0.132 * flare;
  let rx_f = rad_x + flare_r;
  let rz_f = rad_z + flare_r;

  // Deep sculptural blown-glass longitudinal flutes curving gracefully along the lower translucent sheet!
  let flute_env = gauss(s, 0.20, 0.15) * smoothstep(0.03, 0.10, s);
  let u_edge = clamp(abs(loc.x) / max(rx_f, 1e-4), 0.0, 1.0);
  let flute_mask = flute_env * (1.0 - smoothstep(0.58, 0.98, u_edge));
  let flute = (sin(loc.x * 68.0 + s * 14.0 - lp * 0.9) * 0.68 + sin(loc.x * 124.0 - s * 16.0 + lp * 1.1) * 0.32) * 0.016 * flute_mask;

  let q2 = vec2<f32>(loc.x / rx_f, loc.y / rz_f);
  let k0 = length(q2);
  let grad_len = max(length(vec2<f32>(loc.x / (rx_f * rx_f), loc.y / (rz_f * rz_f))), 1e-5);
  var d_body = (k0 * (k0 - 1.0)) / grad_len - flute;

  if (s_raw < 0.0) {
    let dy = POOL_Y - p.y;
    d_body = length(vec2<f32>(max(d_body, 0.0), dy)) + min(max(d_body, dy), 0.0);
  } else if (s_raw > 0.95) {
    let dy = p.y - (POOL_Y + SPLASH_H * 0.95);
    d_body = length(vec2<f32>(max(d_body, 0.0), dy)) + min(max(d_body, dy), 0.0);
  }

  // Secondary razor-thin glass wing ribbon peeling slightly off the lower-right back flank for 3D overlap.
  if (s_raw > 0.04 && s_raw < 0.44) {
    let s_w = clamp((s_raw - 0.04) / 0.40, 0.0, 1.0);
    let wing_ang = 0.65 + s_w * 2.2 + 0.14 * sin(lp);
    let wing_off = vec2<f32>(cos(wing_ang), sin(wing_ang)) * (0.072 * sin(s_w * BM_PI));
    let wp = rot2(p.xz - (sp + wing_off), -wing_ang * 0.8);
    let w_env = sin(s_w * BM_PI);
    let wrx = max(0.042 * w_env + 0.007, 0.006);
    let wrz = max(0.010 * w_env + 0.0035, 0.0035);
    let wq = vec2<f32>(wp.x / wrx, wp.y / wrz);
    let wk = length(wq);
    let wg = max(length(vec2<f32>(wp.x / (wrx * wrx), wp.y / (wrz * wrz))), 1e-5);
    let dw = (wk * (wk - 1.0)) / wg;
    let w_cap = max(max(POOL_Y + SPLASH_H * 0.04 - p.y, p.y - (POOL_Y + SPLASH_H * 0.44)), 0.0);
    let d_wing = length(vec2<f32>(max(dw, 0.0), w_cap)) + min(max(dw, w_cap), 0.0);
    d_body = smin_poly(d_body, d_wing, 0.036);
  }

  // Crisp sharp sculptural elbow crease right at the dramatic left bend (s ~ 0.50).
  let sp_e = spine_xz(0.505, lp);
  let el_p = p - vec3<f32>(sp_e.x - 0.010, POOL_Y + SPLASH_H * 0.505, sp_e.y + 0.008);
  let d_elbow = length(el_p * vec3<f32>(1.25, 0.56, 1.38)) - 0.025;
  d_body = smin_poly(d_body, d_elbow, 0.028);

  // Voluptuous sleek ruby crown pendant orb fused gracefully onto the tall slender neck apex.
  let sp_c = spine_xz(0.962, lp);
  let crown_p = p - vec3<f32>(sp_c.x - 0.004, POOL_Y + SPLASH_H * 0.962, sp_c.y);
  let d_crown = sd_crown_drop(crown_p, 0.062, 1.30);
  var d = smin_poly(d_body, d_crown, 0.042);

  d = d * 0.54;

  // Suspended surface-tension satellite ruby micro-pearls.
  for (var i = 0; i < 6; i = i + 1) {
    let dc = droplet_spec(i, lp);
    let tilt = select(-0.35, 0.35, (i % 2) == 0);
    let elong = 1.15 + 0.12 * sin(lp + f32(i) * 1.3);
    d = min(d, sd_pearl(p - dc.xyz, dc.w, tilt, elong));
  }

  return d;
}

fn splash_normal(p: vec3<f32>, lp: f32) -> vec3<f32> {
  let k = vec2<f32>(1.0, -1.0);
  let h = 0.0009;
  return safe_norm(
    k.xyy * sd_ruby_splash(p + k.xyy * h, lp) +
    k.yyx * sd_ruby_splash(p + k.yyx * h, lp) +
    k.yxy * sd_ruby_splash(p + k.yxy * h, lp) +
    k.xxx * sd_ruby_splash(p + k.xxx * h, lp)
  );
}

// High-contrast studio lighting dome: dark obsidian surround, razor-thin silver softboxes & pure crimson backlight.
fn sample_studio_env(dir: vec3<f32>, lp: f32, for_transmission: f32) -> vec3<f32> {
  var c = VOID_BG;
  let dx = dir.x;
  let dy = dir.y;
  let dz = dir.z;

  // Crisp left vertical studio strip creating the razor white-glass crescent on crown, elbow & belly!
  let left_slit = exp(-sq((dx + 0.64) * 24.0))
    * smoothstep(-0.50, 0.04, dy) * (1.0 - smoothstep(0.58, 0.96, dy))
    * (1.0 - smoothstep(-0.25, 0.52, dz));
  // Subtle ultra-thin right rim slit tracing the fluted sweeping curve.
  let right_slit = exp(-sq((dx - 0.72) * 30.0))
    * smoothstep(-0.44, 0.06, dy) * (1.0 - smoothstep(0.45, 0.92, dy))
    * (1.0 - smoothstep(-0.35, 0.45, dz));
  // High overhead arc strip catching the top curve of the ruby orb & elbow bevel.
  let top_arc = exp(-sq((dy - 0.76) * 20.0)) * exp(-dx * dx * 6.5) * (1.0 - smoothstep(-0.55, 0.35, dz));
  // Front-left narrow reflection key for crisp dark-mirror specular contour lines.
  let key_slit = exp(-sq((dx + 0.42) * 34.0)) * exp(-sq((dy - 0.25) * 3.8)) * smoothstep(-0.1, 0.85, dz);
  c = c + vec3<f32>(5.2, 5.1, 5.25) * (left_slit * 1.05 + right_slit * 0.52 + top_arc * 0.68 + key_slit * 0.48);

  // Strict zero-G/B crimson studio backlight box feeding translucent ruby transmission.
  let pulse = 0.94 + 0.06 * sin(lp);
  let back_panel = exp(-sq(dx * 2.2)) * exp(-sq((dy + 0.02) * 1.85)) * smoothstep(0.32, -0.45, dz);
  let back_hot = exp(-sq((dx - 0.10) * 4.8)) * exp(-sq((dy + 0.22) * 4.2)) * smoothstep(0.20, -0.58, dz);
  let back_crown = exp(-sq(dx * 5.0)) * exp(-sq((dy - 0.42) * 5.2)) * smoothstep(0.25, -0.50, dz);
  let back_boost = mix(0.08, 1.0, for_transmission);
  c = c + vec3<f32>(2.40 * back_panel + 3.40 * back_hot + 1.85 * back_crown, 0.0, 0.0) * back_boost * pulse;

  return c;
}

// Smooth hypnotic concentric ripples radiating continuously outward from the splash base.
fn pool_height(xz: vec2<f32>, lp: f32) -> f32 {
  let r = length(xz);
  if (r > 3.2) { return 0.0; }
  let ang = atan2(xz.y, xz.x);
  let wob = 0.055 * sin(ang * 2.0 + r * 3.0 - lp) + 0.032 * cos(ang * 3.0 - r * 4.0 + lp);

  let env = exp(-r * 0.62) * smoothstep(0.055, 0.14, r);
  let primary = sin((r + wob * 0.18) * 30.0 - lp * 2.0) * 0.0165 * env;
  let secondary = sin((r - wob * 0.12) * 58.0 - lp * 4.0 + 0.8) * 0.0048 * exp(-r * 1.05) * smoothstep(0.10, 0.22, r);
  let collar = exp(-sq((r - 0.135) / 0.048)) * 0.019;
  return primary + secondary + collar;
}

fn pool_normal(xz: vec2<f32>, lp: f32) -> vec3<f32> {
  let e = 0.0045;
  let hc = pool_height(xz, lp);
  let hx = pool_height(xz + vec2<f32>(e, 0.0), lp);
  let hz = pool_height(xz + vec2<f32>(0.0, e), lp);
  return safe_norm(vec3<f32>(hc - hx, e, hc - hz));
}

fn trace_splash(ro: vec3<f32>, rd: vec3<f32>, lp: f32, max_t: f32) -> f32 {
  let a = rd.x * rd.x + rd.z * rd.z;
  let r_bnd = 0.40;
  var t0 = 0.0;
  var t1 = max_t;
  if (a > 1e-6) {
    let b = ro.x * rd.x + ro.z * rd.z;
    let c = ro.x * ro.x + ro.z * ro.z - r_bnd * r_bnd;
    let disc = b * b - a * c;
    if (disc < 0.0) { return -1.0; }
    let sqr = sqrt(max(disc, 0.0));
    t0 = max(0.0, (-b - sqr) / a);
    t1 = min(max_t, (-b + sqr) / a);
    if (t0 >= t1) { return -1.0; }
  } else if (ro.x * ro.x + ro.z * ro.z > r_bnd * r_bnd) {
    return -1.0;
  }

  if (abs(rd.y) > 1e-5) {
    let ty0 = (POOL_Y - 0.04 - ro.y) / rd.y;
    let ty1 = (TOP_Y + 0.14 - ro.y) / rd.y;
    t0 = max(t0, min(ty0, ty1));
    t1 = min(t1, max(ty0, ty1));
    if (t0 >= t1) { return -1.0; }
  } else if (ro.y < POOL_Y - 0.04 || ro.y > TOP_Y + 0.14) {
    return -1.0;
  }

  var t = t0;
  for (var i = 0; i < 68; i = i + 1) {
    let p = ro + rd * t;
    let d = sd_ruby_splash(p, lp);
    if (d < 0.00050) { return t; }
    t = t + max(d * 0.88, 0.0016);
    if (t > t1) { break; }
  }
  return -1.0;
}

// Crisp mirror reflection raymarch of the ascending dark-ruby splash across the concentric ripples.
fn trace_splash_refl(ro: vec3<f32>, rd: vec3<f32>, lp: f32) -> vec4<f32> {
  if (rd.y <= 0.02 || abs(ro.x) > 0.65) { return vec4<f32>(0.0); }
  let a = rd.x * rd.x + rd.z * rd.z;
  if (a < 1e-5) { return vec4<f32>(0.0); }
  let b = ro.x * rd.x + ro.z * rd.z;
  let c = ro.x * ro.x + ro.z * ro.z - 0.40 * 0.40;
  let disc = b * b - a * c;
  if (disc < 0.0) { return vec4<f32>(0.0); }
  let sqr = sqrt(max(disc, 0.0));
  let t0 = max(0.0, (-b - sqr) / a);
  let t1 = (-b + sqr) / a;
  if (t1 <= 0.0) { return vec4<f32>(0.0); }

  var t = t0;
  for (var i = 0; i < 24; i = i + 1) {
    let p = ro + rd * t;
    if (p.y > TOP_Y + 0.12) { break; }
    let d = sd_ruby_splash(p, lp);
    if (d < 0.0020) {
      let n = splash_normal(p, lp);
      let ndv = clamp(dot(n, -rd), 0.0, 1.0);
      let rim = pow(max(1.0 - ndv, 0.0), 2.8);
      let base_fade = exp(-max(p.y - POOL_Y, 0.0) * 1.15);
      // Deep obsidian core reflection bordered by jewel crimson rim & ultra-thin silver glint.
      let col = vec3<f32>(0.08, 0.0, 0.0) * base_fade
              + vec3<f32>(1.15, 0.0, 0.0) * rim * 0.72 * base_fade
              + vec3<f32>(2.8, 2.7, 2.85) * pow(max(1.0 - ndv, 0.0), 12.0) * 0.28 * base_fade;
      return vec4<f32>(col, 0.42 + rim * 0.28);
    }
    t = t + max(d * 0.90, 0.008);
    if (t > t1) { break; }
  }
  return vec4<f32>(0.0);
}

// Physically grounded lead-ruby glass shading: real interior refracted chord Beer-Lambert + razor Fresnel softboxes.
fn shade_ruby_glass(p: vec3<f32>, rd: vec3<f32>, lp: f32) -> vec4<f32> {
  let n = splash_normal(p, lp);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.048)).r;

  // True refractive ray inside liquid ruby (IOR ~ 1.54).
  let r_raw = refract(rd, n, 1.0 / 1.54);
  let rd_in = select(reflect(rd, n), safe_norm(r_raw), dot(r_raw, r_raw) > 1e-4);

  // Measure real optical thickness through fluted sheet, twisted elbow, slender stem & crown orb.
  var thick = 0.0;
  var p_exit = p - n * 0.004;
  for (var i = 0; i < 10; i = i + 1) {
    let dt = 0.011 + f32(i) * 0.007;
    let pt = p_exit + rd_in * dt;
    let di = sd_ruby_splash(pt, lp);
    if (di > 0.0) {
      thick = thick + dt * 0.55;
      p_exit = pt;
      break;
    }
    thick = thick + dt;
    p_exit = pt;
  }
  thick = clamp(thick, 0.004, 0.34);

  let n_exit = splash_normal(p_exit, lp);
  let r_out_raw = refract(rd_in, -n_exit, 1.54);
  let rd_out = select(rd_in, safe_norm(r_out_raw), dot(r_out_raw, r_out_raw) > 1e-4);
  let env_trans = sample_studio_env(rd_out, lp, 1.0);

  // Beer-Lambert ruby wine absorption: zero G/B prevents salmon wash under AgX Punchy!
  // High absorption plunges thick cores & grazing silhouettes into dark obsidian wine, while
  // thin flute valleys, backlit crown heart & slender filament center glow incandescent ruby!
  let sigma_r = 28.0;
  let trans_r = exp(-sigma_r * thick);
  let s = clamp((p.y - POOL_Y) / SPLASH_H, 0.0, 1.0);
  let belly_lit = gauss(s, 0.22, 0.145) * smoothstep(0.05, 0.14, s);
  let crown_lit = smoothstep(0.89, 0.96, s);
  let base_dark = smoothstep(0.0, 0.095, s);

  // Subtle droplet detection (small chord thickness in open void away from main spine).
  let sp_here = spine_xz(s, lp);
  let is_pearl = smoothstep(0.11, 0.18, length(p.xz - sp_here));

  // Internal glass flute lensing strictly inside facing thin sheets (zero bright outer edge wash!).
  let view_core = pow(max(ndv, 0.0), 1.35);
  let flute_lensing = pow(max(1.0 - abs(n.x), 0.0), 2.8) * smoothstep(-0.08, 0.78, n.z);
  let back_l = safe_norm(vec3<f32>(0.08, 0.04, -1.0));
  let sss_back = pow(max(dot(v, -back_l), 0.0), 2.2);

  let crown_heart = crown_lit * pow(max(ndv, 0.0), 2.5) * smoothstep(-0.35, 0.55, n.z);
  let filament_core = smoothstep(0.46, 0.72, s) * (1.0 - crown_lit) * pow(max(ndv, 0.0), 2.8);
  let pearl_heart = is_pearl * pow(max(ndv, 0.0), 1.6);

  // Deep obsidian-oxblood base glass + jewel-ruby backlit veins (strictly zero G/B!).
  let dark_edge = mix(0.12, 1.0, pow(max(ndv, 0.0), 0.85));
  var col = vec3<f32>(0.0025, 0.0, 0.0);
  col = col + vec3<f32>(trans_r * dark_edge * base_dark * (env_trans.r * 0.48 + 0.03 + 1.35 * belly_lit * (0.18 + 0.92 * flute_lensing)), 0.0, 0.0);
  col = col + vec3<f32>(2.10, 0.0, 0.0) * (crown_heart * 0.92 * sss_back + filament_core * 0.72 + pearl_heart * 0.85);
  col = col + vec3<f32>(1.15, 0.0, 0.0) * flute_lensing * belly_lit * view_core * trans_r * 0.85;
  // Tiny subtle crimson meniscus rim right against the dark pool mirror.
  col = col + vec3<f32>(0.045, 0.0, 0.0) * (1.0 - base_dark) * view_core;

  // Crisp studio softbox Fresnel reflection wrapping pitch-black obsidian glass edges cleanly.
  let rdir = reflect(rd, n);
  let refl = sample_studio_env(rdir, lp, 0.0);
  col = mix(col, refl, clamp(fres * 1.48 + 0.01, 0.0, 0.94));

  // Ultra-sharp silver-white specular ribbons carving the crown dome, bent elbow, neck beads & flutes!
  let l1 = safe_norm(vec3<f32>(-0.82, 0.42, 0.39));
  let l2 = safe_norm(vec3<f32>(0.78, 0.24, 0.58));
  let l3 = safe_norm(vec3<f32>(-0.34, 0.74, 0.58));
  let spec1 = pow(max(dot(n, safe_norm(l1 + v)), 0.0), 460.0);
  let spec2 = pow(max(dot(n, safe_norm(l2 + v)), 0.0), 380.0);
  let spec3 = pow(max(dot(n, safe_norm(l3 + v)), 0.0), 320.0) * smoothstep(0.84, 0.98, s);
  let razor_edge = pow(max(1.0 - ndv, 0.0), 9.5) * smoothstep(0.36, 0.84, -n.x) * smoothstep(0.08, 0.97, s);
  let pearl_spec = pow(max(dot(n, safe_norm(l3 + v)), 0.0), 160.0) * is_pearl;
  col = col + vec3<f32>(5.4, 5.3, 5.45) * (spec1 * 1.05 + spec2 * 0.44 + spec3 * 0.98 + razor_edge * 0.88 + pearl_spec * 0.90);

  let core_glow = max(trans_r * belly_lit * flute_lensing, max(crown_heart * 0.85, max(filament_core * 0.55, pearl_heart * 0.65)));
  let bloom_a = clamp(smoothstep(0.14, 0.72, core_glow) * 0.72 + spec1 * 0.26 + spec3 * 0.38 + razor_edge * 0.32 + pearl_spec * 0.45, 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}

fn trace_pool(ro: vec3<f32>, rd: vec3<f32>, lp: f32) -> f32 {
  if (rd.y >= -0.002) { return -1.0; }
  let t_hi = max(0.0, (POOL_Y + 0.055 - ro.y) / rd.y);
  let t_lo = (POOL_Y - 0.045 - ro.y) / rd.y;
  let t_mid = (POOL_Y - ro.y) / rd.y;
  if (t_lo <= 0.0) { return -1.0; }

  let mid_xz = (ro + rd * t_mid).xz;
  if (length(mid_xz) > 2.6) { return t_mid; }

  var t = t_hi;
  let steps = 18;
  let dt = (t_lo - t_hi) / f32(steps);
  var prev_t = t;
  for (var i = 1; i <= steps; i = i + 1) {
    t = t_hi + dt * f32(i);
    let p = ro + rd * t;
    let diff = p.y - (POOL_Y + pool_height(p.xz, lp));
    if (diff <= 0.0) {
      var a = prev_t;
      var b = t;
      for (var k = 0; k < 4; k = k + 1) {
        let m = 0.5 * (a + b);
        let pm = ro + rd * m;
        if (pm.y - (POOL_Y + pool_height(pm.xz, lp)) <= 0.0) { b = m; } else { a = m; }
      }
      return 0.5 * (a + b);
    }
    prev_t = t;
  }
  return t_mid;
}

// Glossy dark obsidian mirror pool catching crisp splash reflection & hypnotic jewel-crimson caustic rings.
fn shade_pool(p: vec3<f32>, rd: vec3<f32>, lp: f32) -> vec4<f32> {
  let n = pool_normal(p.xz, lp);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let r = length(p.xz);
  let h = p.y - POOL_Y;

  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.056)).r;
  let refl_dir = reflect(rd, n);
  let slope = clamp(1.0 - n.y, 0.0, 1.0);
  let fade_r = exp(-r * r * 0.34);

  let env_r = sample_studio_env(refl_dir, lp, 0.52);
  let splash_refl = trace_splash_refl(p + vec3<f32>(0.0, 0.004, 0.0), refl_dir, lp);

  // Camera-facing ripple walls blaze crisp jewel-crimson separated by pitch-black glossy troughs!
  let facing_wall = smoothstep(0.014, 0.14, slope) * smoothstep(-0.04, 0.62, n.z);
  let outer_ring = smoothstep(0.16, 0.34, r) * exp(-r * r * 0.28);
  let caustic_arc = facing_wall * outer_ring * (0.60 + 0.40 * sin(r * 30.0 - lp * 2.0 + 0.6));

  // Fine razor white-glass specular arcs along the steepest inner ripple crests.
  let l_key = safe_norm(vec3<f32>(-0.34, 0.46, 0.82));
  let l_rim = safe_norm(vec3<f32>(0.26, 0.44, -0.86));
  let spec_k = pow(max(dot(n, safe_norm(l_key + v)), 0.0), 420.0) * smoothstep(0.03, 0.18, slope);
  let spec_r = pow(max(dot(n, safe_norm(l_rim + v)), 0.0), 460.0) * smoothstep(0.03, 0.18, slope);

  var col = VOID_BG + vec3<f32>(0.004, 0.0, 0.0) * exp(-r * r * 1.35) * fade_r;
  col = col + env_r * fres * 0.18 * fade_r;
  col = col + splash_refl.rgb * clamp(fres * 1.15 + 0.42, 0.0, 1.0);
  col = col + vec3<f32>(1.65, 0.0, 0.0) * caustic_arc * (0.72 + 1.05 * exp(-r * r * 0.82));
  col = col + vec3<f32>(0.18, 0.0, 0.0) * smoothstep(0.010, 0.028, h) * smoothstep(0.16, 0.28, r) * exp(-r * r * 1.5);
  col = col + vec3<f32>(4.4, 4.3, 4.45) * (spec_k * 0.62 + spec_r * 0.42) * fade_r;

  let bloom_a = clamp(caustic_arc * 0.78 + splash_refl.a * 0.20 + spec_k * 0.28 + spec_r * 0.20, 0.0, 1.0) * fade_r;
  return vec4<f32>(col, bloom_a);
}

fn render_sample(uv: vec2<f32>, res: vec2<f32>, lp: f32) -> vec4<f32> {
  let aspect = res.x / res.y;
  let sc = vec2<f32>((uv.x - 0.5) * aspect, 0.5 - uv.y);

  // Low-angle macro portrait lens framing ripple rings in bottom ~17% and tall glass spire up to top ~10%.
  let ro = vec3<f32>(0.022 * sin(lp), -0.68 + 0.010 * cos(lp), 3.82);
  let ta = vec3<f32>(0.0, 0.14, 0.0);
  let fwd = safe_norm(ta - ro);
  let right = safe_norm(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = cross(right, fwd);
  let fov_scale = 0.68;
  let rd = safe_norm(fwd + right * (sc.x * fov_scale) + up * (sc.y * fov_scale));

  var col = VOID_BG;
  var bloom_a = 0.0;
  var best_t = 1e4;

  let t_pool = trace_pool(ro, rd, lp);
  if (t_pool > 0.0) {
    best_t = t_pool;
    let pool_out = shade_pool(ro + rd * t_pool, rd, lp);
    col = pool_out.rgb;
    bloom_a = pool_out.a;
  }

  let t_splash = trace_splash(ro, rd, lp, best_t);
  if (t_splash > 0.0 && t_splash < best_t) {
    best_t = t_splash;
    let glass_out = shade_ruby_glass(ro + rd * t_splash, rd, lp);
    col = glass_out.rgb;
    bloom_a = glass_out.a;
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let lp = fract(t / LOOP_S) * BM_TAU;

  // Adaptive 2x/4x RGSS optical antialiasing keeping obsidian void glass-pure & razor edges silky.
  let px = vec2<f32>(1.0) / res;
  let c0 = render_sample(in.uv + bm_rgss8_offset(0u) * px, res, lp);
  let c1 = render_sample(in.uv + bm_rgss8_offset(4u) * px, res, lp);
  var out_c = (c0 + c1) * 0.5;
  let diff = max(abs(c0.r - c1.r), max(abs(c0.g - c1.g), abs(c0.b - c1.b)));
  if (diff > 0.04) {
    let c2 = render_sample(in.uv + bm_rgss8_offset(2u) * px, res, lp);
    let c3 = render_sample(in.uv + bm_rgss8_offset(6u) * px, res, lp);
    out_c = (c0 + c1 + c2 + c3) * 0.25;
  }

  return out_c;
}
