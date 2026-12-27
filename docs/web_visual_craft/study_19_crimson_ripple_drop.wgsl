// SPDX-License-Identifier: MIT
// Study 19 — Crimson Ripple Drop (Linear HDR WebGPU raymarched liquid ruby & abyssal mirror pool).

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

const POOL_Y: f32 = -0.60;
const BEAT_S: f32 = 2.40;
const LOOP_S: f32 = 4.80;
const VOID_BG: vec3<f32> = vec3<f32>(0.00022, 0.00016, 0.00028);

fn smin_poly(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

struct AnimState {
  ph: f32,
  beat: f32,
  drop_y: f32,
  drop_rad: f32,
  drop_stretch: f32,
  thread_tip_y: f32,
  thread_pinch: f32,
  bead_y: f32,
  bead_rad: f32,
  bead_on: f32,
  neck_on: f32,
  age0: f32,
  age1: f32,
  mist_pulse: f32,
  sway_x: f32,
  sway_z: f32,
};

fn get_anim(t_in: f32) -> AnimState {
  var st: AnimState;
  st.ph = fract(t_in / LOOP_S);
  st.beat = fract(t_in / BEAT_S);
  let lp = st.ph * BM_TAU;
  st.sway_x = sin(lp) * 0.012;
  st.sway_z = cos(lp) * 0.009;

  // At beat = 0.0 (eval frame & loop seam), slender blood thread feeds a heavy black-ruby teardrop
  // right as a gossamer micro-bead pinches off above a sculpted obsidian-crimson crown.
  let b = st.beat;
  if (b < 0.14) {
    let f = b / 0.14;
    st.drop_y = mix(0.258, 0.190, f * f);
    st.drop_rad = mix(0.064, 0.060, f);
    st.drop_stretch = mix(1.52, 1.66, f);
    st.thread_tip_y = st.drop_y + 0.05;
    st.thread_pinch = mix(0.45, 0.08, f * f);
    st.bead_y = mix(0.082, 0.002, f * f);
    st.bead_rad = mix(0.0155, 0.0135, f);
    st.bead_on = 1.0;
    st.neck_on = 1.0 - smoothstep(0.62, 0.98, f);
  } else if (b < 0.34) {
    let f = (b - 0.14) / 0.20;
    let fall = f * f;
    st.drop_y = mix(0.190, POOL_Y - 0.14, fall);
    st.drop_rad = mix(0.060, 0.052, f);
    st.drop_stretch = mix(1.66, 2.12, f);
    let rec = 1.0 - pow(1.0 - min(f * 1.45, 1.0), 2.6);
    st.thread_tip_y = mix(0.240, 1.38, rec) + sin(f * 14.0) * 0.022 * (1.0 - f);
    st.thread_pinch = 0.0;
    let bf = clamp(f * 1.35, 0.0, 1.0);
    st.bead_y = mix(0.002, POOL_Y - 0.20, bf * bf);
    st.bead_rad = mix(0.0135, 0.011, f);
    st.bead_on = 1.0 - smoothstep(0.42, 0.68, f);
    st.neck_on = 0.0;
  } else if (b < 0.62) {
    let f = (b - 0.34) / 0.28;
    let ease = 1.0 - pow(1.0 - f, 2.2);
    st.drop_y = mix(1.48, 0.62, ease);
    st.drop_rad = mix(0.016, 0.042, smoothstep(0.1, 1.0, f));
    st.drop_stretch = mix(1.92, 1.40, ease);
    st.thread_tip_y = st.drop_y + 0.04;
    st.thread_pinch = 1.0;
    st.bead_y = st.drop_y - 0.08;
    st.bead_rad = 0.0055 * smoothstep(0.65, 1.0, f);
    st.bead_on = smoothstep(0.76, 1.0, f);
    st.neck_on = st.bead_on;
  } else {
    let f = (b - 0.62) / 0.38;
    let ease = f * f * (3.0 - 2.0 * f);
    st.drop_y = mix(0.62, 0.258, ease);
    st.drop_rad = mix(0.042, 0.064, ease);
    st.drop_stretch = mix(1.40, 1.52, ease);
    st.thread_tip_y = st.drop_y + 0.05;
    st.thread_pinch = mix(1.0, 0.45, ease);
    st.bead_y = mix(st.drop_y - 0.08, 0.082, ease);
    st.bead_rad = mix(0.0055, 0.0155, smoothstep(0.12, 0.95, f));
    st.bead_on = 1.0;
    st.neck_on = 1.0;
  }

  // Impact occurs at b = 0.30.
  st.age0 = fract(b - 0.30);
  st.age1 = st.age0 + 1.0;
  st.mist_pulse = 0.84 + 0.16 * sin(lp - 0.35);
  return st;
}

// Silky crease-free pendant teardrop SDF (rounded surface-tension dome melting smoothly into fine filament).
fn sd_teardrop(p: vec3<f32>, r: f32, stretch: f32) -> f32 {
  let y_norm = clamp(p.y / max(r * stretch, 1e-4), -1.0, 1.35);
  // Smooth continuous pendant profile: circular belly bottom (y_norm in [-1, 0]) tapering via cubic curve upward.
  let u_h = clamp((y_norm + 1.0) * 0.5, 0.0, 1.0);
  let dome = sqrt(max(1.0 - (2.0 * u_h - 1.0) * (2.0 * u_h - 1.0), 0.0));
  let taper = mix(1.0, 0.14, pow(u_h, 1.45));
  let r_prof = r * dome * taper * 1.18 + r * 0.08 * smoothstep(0.65, 1.0, u_h);
  let py = clamp(p.y, -r * stretch * 0.92, r * stretch * 1.02);
  let d_vert = abs(p.y - py);
  let d_rad = length(p.xz) - r_prof;
  // Smooth bound combining radial profile and vertical endcaps cleanly.
  let d_out = length(vec2<f32>(max(d_rad, 0.0), d_vert)) + min(max(d_rad, d_vert), 0.0);
  return d_out * 0.62;
}

fn sd_drop_assembly(p: vec3<f32>, st: AnimState) -> f32 {
  let sway_t = st.ph * BM_TAU;
  let wob_x = sin(p.y * 2.3 + sway_t) * 0.005 * (1.0 - smoothstep(0.28, 1.25, p.y));
  let wob_z = cos(p.y * 1.8 - sway_t) * 0.004 * (1.0 - smoothstep(0.28, 1.25, p.y));
  let q = vec3<f32>(p.x - wob_x, p.y, p.z - wob_z);

  var d = 1e4;

  // 1. Razor-slender hanging arterial silk thread with delicate Rayleigh-Plateau micro-beads.
  if (st.thread_tip_y < 1.34) {
    let seg_y = clamp(q.y, st.thread_tip_y, 2.20);
    let dy_tip = max(q.y - st.thread_tip_y, 0.0);
    let flow = dy_tip * 13.0 + sway_t * 2.0;
    let bead_swell = 1.0
      + 0.26 * sin(flow) * (1.0 - smoothstep(0.10, 1.25, dy_tip))
      + 0.14 * sin(flow * 2.4 + 1.1)
      + 0.08 * sin(flow * 4.9 - 0.9);
    let neck_t = smoothstep(0.0, 0.24, dy_tip);
    let base_r = mix(0.0068 + 0.0045 * st.thread_pinch, 0.0145, neck_t);
    let top_flare = 1.0 + 0.22 * smoothstep(0.95, 1.45, q.y);
    let r_thread = base_r * bead_swell * top_flare * (0.95 + 0.05 * sin(q.y * 34.0 - sway_t));
    d = length(vec3<f32>(q.x, q.y - seg_y, q.z)) - r_thread;
  }

  // 2. Heavy dark-obsidian-ruby teardrop.
  let dp = vec3<f32>(q.x, q.y - st.drop_y, q.z);
  if (st.drop_y > POOL_Y - 0.24) {
    let d_main = sd_teardrop(dp, st.drop_rad, st.drop_stretch);
    let ang_d = atan2(dp.z, dp.x);
    let skin = 0.0014 * sin(ang_d * 4.0 + dp.y * 44.0 + sway_t) * smoothstep(0.0, 0.05, length(dp.xz));
    d = smin_poly(d, d_main + skin, 0.032);
  }

  // 3. Delicate gossamer neck + satellite micro-bead pinching below main drop.
  if (st.bead_on > 0.01) {
    let b_pos = vec3<f32>(q.x, q.y - st.bead_y, q.z);
    let d_bead = sd_teardrop(b_pos, max(st.bead_rad, 0.0025), 1.38);
    d = smin_poly(d, d_bead, 0.010);
    if (st.neck_on > 0.02) {
      let y_lo = st.bead_y + st.bead_rad * 0.72;
      let y_hi = st.drop_y - st.drop_rad * 0.72;
      if (y_hi > y_lo - 0.015) {
        let yn = clamp(q.y, y_lo, y_hi);
        let mid_f = abs((yn - 0.5 * (y_lo + y_hi)) / max(0.5 * (y_hi - y_lo), 1e-4));
        let r_neck = mix(0.0028, 0.0072, mid_f * mid_f) * st.neck_on;
        let d_neck = length(vec3<f32>(q.x, q.y - yn, q.z)) - r_neck;
        d = smin_poly(d, d_neck, 0.008);
      }
    }
  }

  return d;
}

fn drop_normal(p: vec3<f32>, st: AnimState) -> vec3<f32> {
  let e = vec2<f32>(0.0011, -0.0011);
  return normalize(
    e.xyy * sd_drop_assembly(p + e.xyy, st) +
    e.yyx * sd_drop_assembly(p + e.yyx, st) +
    e.yxy * sd_drop_assembly(p + e.yxy, st) +
    e.xxx * sd_drop_assembly(p + e.xxx, st)
  );
}

// Delicate razor-thin sculpted obsidian-glass crown with organic turbulent splashing rim & calm concentric ripples.
fn crown_packet(r: f32, ang: f32, age: f32, seed_ph: f32) -> f32 {
  if (age <= 0.001 || age >= 1.92) { return 0.0; }

  let r_crown = 0.065 + 0.40 * pow(clamp(age * 0.88, 0.0, 1.35), 0.62);
  let crown_env = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.74, 1.35, age));

  // Asymmetric organic noise + multi-harmonic ripples (zero periodic flower-tooth spikes!).
  let n_dir = vec2<f32>(cos(ang), sin(ang));
  let az_n = bm_vnoise(n_dir * 3.8 + vec2<f32>(seed_ph, age * 0.8));
  let az_f = bm_vnoise(n_dir * 7.6 - vec2<f32>(seed_ph * 0.7, age * 1.2));
  let az = 0.72 + 0.46 * az_n + 0.24 * az_f + 0.14 * sin(ang * 4.0 + seed_ph) * sin(ang * 7.0 - seed_ph * 1.3);

  let r_mod = r - (0.024 * (az_n - 0.5) + 0.015 * sin(ang * 3.0 + seed_ph)) * smoothstep(0.05, 0.55, age);
  let dc = r_mod - r_crown;
  let w_wall = mix(0.018, 0.038, clamp(age, 0.0, 1.1));
  let rim = exp(-(dc * dc) / max(w_wall * w_wall, 1e-5)) * mix(0.054, 0.042, clamp(age * 0.85, 0.0, 1.0)) * crown_env * az;

  // Shallow glassy crater floor + delicate organic inner liquid ripples catching specular silver lines.
  let crater = -0.028 * exp(-(r * r) / max(r_crown * r_crown * 0.64, 0.008)) * crown_env;
  let inner_r1 = r_crown * 0.60;
  let d1 = r_mod - inner_r1;
  let fold1 = exp(-(d1 * d1) / 0.0011) * 0.020 * crown_env * (0.5 + 0.6 * az_f);
  let inner_r2 = r_crown * 0.34;
  let d2 = r_mod - inner_r2;
  let fold2 = exp(-(d2 * d2) / 0.0013) * 0.014 * crown_env * (0.5 + 0.6 * az_n);
  let micro_chop = 0.0045 * sin(r * 58.0 - age * 15.0 + az_n * 4.0) * exp(-r * r * 6.0) * crown_env;

  // Delicate central rebound spire during early/mid impact.
  let jet_env = smoothstep(0.06, 0.16, age) * (1.0 - smoothstep(0.28, 0.52, age));
  let jet = 0.125 * exp(-(r * r) / 0.0016) * jet_env;

  // Quiet razor-clean concentric mirror ripples dissolving smoothly into pitch obsidian!
  let wave_front = 0.14 + age * 1.12;
  let behind = wave_front - r;
  let rip_gate = smoothstep(-0.08, 0.14, behind) * exp(-max(behind, 0.0) * 2.4) * (1.0 - smoothstep(1.18, 1.90, age));
  let w_disp = 0.0078 * sin(25.0 * (r - wave_front) + 0.16 * sin(ang * 3.0 + seed_ph)) * rip_gate * smoothstep(0.08, 0.32, r) * exp(-r * r * 1.05);

  let outer_lead = exp(-pow((r - (r_crown + 0.16)) / 0.044, 2.0)) * 0.0095 * crown_env;

  return rim + crater + fold1 + fold2 + micro_chop + jet + w_disp + outer_lead;
}

fn pool_height(xz: vec2<f32>, st: AnimState) -> f32 {
  let r = length(xz);
  if (r > 2.4) { return 0.0; }
  let ang = atan2(xz.y, xz.x);
  let h0 = crown_packet(r, ang, st.age0, 0.75);
  let h1 = crown_packet(r, ang, st.age1, 2.95);
  let chop_env = exp(-r * r * 3.2) * (0.55 + 0.45 * sin(st.age0 * BM_PI));
  let micro = 0.0022 * (bm_vnoise(xz * 12.5 + vec2<f32>(st.ph * 2.0, -st.ph * 2.0)) - 0.5) * chop_env;
  return h0 + h1 + micro;
}

fn pool_normal(xz: vec2<f32>, st: AnimState) -> vec3<f32> {
  let e = 0.0045;
  let hc = pool_height(xz, st);
  let hx = pool_height(xz + vec2<f32>(e, 0.0), st);
  let hz = pool_height(xz + vec2<f32>(0.0, e), st);
  return normalize(vec3<f32>(hc - hx, e, hc - hz));
}

// High-contrast dark gothic studio lighting: almost pure black dome with razor-thin silver softbox slits!
fn sample_studio_env(dir: vec3<f32>, st: AnimState) -> vec3<f32> {
  var c = VOID_BG;
  let dy = dir.y;
  let dx = dir.x;
  let dz = dir.z;

  // Razor-thin vertical cold silver-ivory edge softboxes tracing the curved shoulders of wet black blood.
  let strip_l = exp(-pow((dx + 0.62) * 20.0, 2.0)) * smoothstep(-0.22, 0.12, dy) * (1.0 - smoothstep(0.35, 0.90, dy)) * (1.0 - smoothstep(-0.35, 0.25, dz));
  let strip_r = exp(-pow((dx - 0.64) * 24.0, 2.0)) * smoothstep(-0.18, 0.20, dy) * (1.0 - smoothstep(0.40, 0.88, dy)) * (1.0 - smoothstep(-0.45, 0.25, dz));
  let strip_top = exp(-pow((dy - 0.68) * 16.0, 2.0)) * exp(-dx * dx * 5.2) * (1.0 - smoothstep(-0.55, 0.15, dz));
  c = c + vec3<f32>(3.8, 3.65, 3.85) * (strip_l * 0.92 + strip_r * 0.55 + strip_top * 0.65);

  // Tight crimson backlight spot strictly behind the suspended drop (zero horizon wash!).
  let back_drop = exp(-pow(dx * 8.5, 2.0)) * exp(-pow((dy - 0.06) * 7.2, 2.0)) * (1.0 - smoothstep(-0.65, 0.15, dz));
  c = c + vec3<f32>(1.45, 0.0, 0.0) * back_drop * st.mist_pulse;

  return c;
}

// Fast bounded raymarch against the hanging arterial blood thread + teardrop + micro-bead.
fn trace_drop(ro: vec3<f32>, rd: vec3<f32>, st: AnimState, max_t: f32) -> f32 {
  let a = rd.x * rd.x + rd.z * rd.z;
  var t_start = 0.0;
  var t_end = max_t;
  if (a > 1e-6) {
    let b = ro.x * rd.x + ro.z * rd.z;
    let c = ro.x * ro.x + ro.z * ro.z - 0.15 * 0.15;
    let disc = b * b - a * c;
    if (disc < 0.0) { return -1.0; }
    let sq = sqrt(disc);
    t_start = max(0.0, (-b - sq) / a);
    t_end = min(max_t, (-b + sq) / a);
    if (t_start >= t_end) { return -1.0; }
  } else {
    if (ro.x * ro.x + ro.z * ro.z > 0.15 * 0.15) { return -1.0; }
  }

  var t = t_start;
  for (var i = 0; i < 40; i = i + 1) {
    let p = ro + rd * t;
    let d = sd_drop_assembly(p, st);
    if (d < 0.0006) { return t; }
    t = t + max(d * 0.86, 0.0018);
    if (t > t_end) { break; }
  }
  return -1.0;
}

// Crisp physical reflection of the suspended arterial drop & thread dancing in the dark obsidian pool.
fn trace_drop_reflection(ro: vec3<f32>, rd: vec3<f32>, st: AnimState) -> vec4<f32> {
  if (rd.y <= 0.04 || abs(ro.x) > 0.42) { return vec4<f32>(0.0); }
  let a = rd.x * rd.x + rd.z * rd.z;
  if (a < 1e-5) { return vec4<f32>(0.0); }
  let b = ro.x * rd.x + ro.z * rd.z;
  let c = ro.x * ro.x + ro.z * ro.z - 0.12 * 0.12;
  let disc = b * b - a * c;
  if (disc < 0.0) { return vec4<f32>(0.0); }
  let sq = sqrt(disc);
  let t0 = max(0.0, (-b - sq) / a);
  let t1 = (-b + sq) / a;
  if (t1 <= 0.0) { return vec4<f32>(0.0); }

  var t = t0;
  var min_d = 1e4;
  for (var i = 0; i < 20; i = i + 1) {
    let p = ro + rd * t;
    let d = sd_drop_assembly(p, st);
    if (d < min_d) { min_d = d; }
    if (d < 0.0014) {
      let n = drop_normal(p, st);
      let ndv = clamp(dot(n, -rd), 0.0, 1.0);
      let rim = pow(1.0 - ndv, 2.4);
      // Dark ruby-obsidian core in reflection + vertical silky striations + subtle garnet heart!
      let streaks = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(p.x * 220.0 + p.y * 10.0), 1.6);
      let heart = exp(-pow((p.y - (st.drop_y + 0.015)) * 13.0, 2.0)) * exp(-length(p.xz) * 22.0);
      let bottom_fade = smoothstep(0.02, 0.32, p.y - (st.drop_y - 0.14));
      let col = vec3<f32>(0.14, 0.0, 0.0) * streaks
              + vec3<f32>(1.35, 0.0, 0.0) * (rim * 0.60 + heart * 0.92 * streaks)
              + vec3<f32>(2.4, 2.25, 2.35) * pow(rim, 6.0) * 0.25;
      return vec4<f32>(col * (0.68 + 0.32 * bottom_fade), 0.48 + rim * 0.30);
    }
    t = t + max(d * 0.88, 0.008);
    if (t > t1) { break; }
  }
  // Razor-tight edge glow only right against the reflected silhouette.
  let halo = exp(-max(min_d, 0.0) * 210.0);
  return vec4<f32>(vec3<f32>(0.38, 0.0, 0.0) * halo, halo * 0.14);
}

// Shade the hanging arterial blood thread, obsidian-ruby teardrop & micro-bead.
fn shade_blood_liquid(p: vec3<f32>, rd: vec3<f32>, st: AnimState) -> vec4<f32> {
  let n = drop_normal(p, st);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.042)).r;

  let is_drop = 1.0 - smoothstep(0.0, 0.06, abs(p.y - st.drop_y) - st.drop_rad * 0.85);
  let is_bead = 1.0 - smoothstep(0.0, 0.025, abs(p.y - st.bead_y) - st.bead_rad * 1.1);
  let r_est = mix(0.015, st.drop_rad, max(is_drop, is_bead * 0.35));
  let thick = max(0.006, 2.4 * r_est * ndv);

  // Authentic arterial Beer-Lambert depth: heavy teardrop center turns BLACK-OXBLOOD, while thin thread & curved rims blaze deep ruby!
  let trans_col = exp(-vec3<f32>(26.0, 140.0, 160.0) * thick);
  let rd_in = refract(rd, n, 1.0 / 1.47);
  let env_in = sample_studio_env(rd_in, st);
  let back_l = normalize(vec3<f32>(0.04, 0.10, -1.0));
  let sss_back = pow(clamp(dot(v, -back_l), 0.0, 1.0), 2.2);
  let edge_thin = pow(1.0 - ndv, 2.1);

  // Lower luminous garnet meniscus crescent with jewel-like internal caustics & deep obsidian upper belly.
  let belly_d = (p.y - st.drop_y) / max(st.drop_rad * st.drop_stretch, 1e-4);
  let internal_vein = 0.52 + 0.48 * bm_vnoise(vec2<f32>(p.x * 68.0 + p.z * 42.0, p.y * 82.0));
  let belly_glow = (1.0 - smoothstep(-0.84, -0.20, belly_d)) * is_drop * (0.26 + 0.74 * (1.0 - ndv * 0.68)) * internal_vein;
  let bead_glow = is_bead * (0.42 + 0.58 * pow(1.0 - ndv, 1.6));

  // Obsidian-wine interior with radiant garnet subsurface edge & razor silver Fresnel contour strips.
  var col = vec3<f32>(0.007, 0.0, 0.0) * is_drop;
  let thread_boost = mix(1.05, 0.28, is_drop);
  col = col + trans_col * (vec3<f32>(1.12, 0.0, 0.0) * thread_boost + env_in * 0.42);
  col = col + vec3<f32>(1.48, 0.0, 0.0) * (edge_thin * 0.65 * mix(1.0, 0.85, is_drop) + belly_glow * sss_back * 0.88 + bead_glow * 0.72);

  let rdir = reflect(rd, n);
  let refl = sample_studio_env(rdir, st);
  col = mix(col, refl, clamp(fres * 1.48 + 0.02, 0.0, 0.94));

  // Ultra-fine wet silver-bone specular veins carving the dark glass teardrop.
  let l1 = normalize(vec3<f32>(-0.76, 0.44, 0.48));
  let l2 = normalize(vec3<f32>(0.70, 0.34, 0.62));
  let spec1 = pow(clamp(dot(n, normalize(l1 + v)), 0.0, 1.0), 280.0);
  let spec2 = pow(clamp(dot(n, normalize(l2 + v)), 0.0, 1.0), 200.0);
  let shoulder_glint = pow(1.0 - ndv, 6.2) * smoothstep(0.08, 0.58, abs(n.x)) * smoothstep(-0.35, 0.58, n.y);
  let bead_pin = pow(clamp(dot(n, normalize(vec3<f32>(-0.25, 0.65, 0.72) + v)), 0.0, 1.0), 160.0) * is_bead;
  col = col + vec3<f32>(5.4, 5.2, 5.3) * (spec1 * 1.05 + spec2 * 0.42 + shoulder_glint * 0.88 + bead_pin * 1.15);

  let bloom_a = clamp(belly_glow * 0.70 + edge_thin * 0.44 + bead_glow * 0.58 + spec1 * 0.42 + bead_pin * 0.55, 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}

// Fast bounded raymarch intersecting the delicate displaced liquid crown slab [POOL_Y - 0.05, POOL_Y + 0.14].
fn trace_pool(ro: vec3<f32>, rd: vec3<f32>, st: AnimState) -> f32 {
  if (rd.y >= -0.002) { return -1.0; }
  let t_hi = max(0.0, (POOL_Y + 0.14 - ro.y) / rd.y);
  let t_lo = (POOL_Y - 0.05 - ro.y) / rd.y;
  let t_mid = (POOL_Y - ro.y) / rd.y;
  if (t_lo <= 0.0) { return -1.0; }

  let mid_xz = (ro + rd * t_mid).xz;
  if (length(mid_xz) > 1.75) { return t_mid; }

  var t = t_hi;
  let steps = 20;
  let dt = (t_lo - t_hi) / f32(steps);
  var prev_t = t;
  for (var i = 1; i <= steps; i = i + 1) {
    t = t_hi + dt * f32(i);
    let p = ro + rd * t;
    let diff = p.y - (POOL_Y + pool_height(p.xz, st));
    if (diff <= 0.0) {
      var a = prev_t;
      var b = t;
      for (var k = 0; k < 4; k = k + 1) {
        let m = 0.5 * (a + b);
        let pm = ro + rd * m;
        if (pm.y - (POOL_Y + pool_height(pm.xz, st)) <= 0.0) { b = m; } else { a = m; }
      }
      return 0.5 * (a + b);
    }
    prev_t = t;
  }
  return t_mid;
}

// Sparse glistening arterial pearl micro-droplets flung cleanly outside the dark crown.
fn trace_splash_droplets(ro: vec3<f32>, rd: vec3<f32>, st: AnimState, max_t: f32) -> vec4<f32> {
  if (ro.y > POOL_Y + 0.25 && rd.y >= 0.0) { return vec4<f32>(0.0); }
  let t_hit = (POOL_Y + 0.03 - ro.y) / min(rd.y, -1e-4);
  if (t_hit < 0.0 || t_hit > 6.8) { return vec4<f32>(0.0); }
  let phit = ro + rd * t_hit;
  if (abs(phit.x) > 1.05 || abs(phit.z) > 1.05) { return vec4<f32>(0.0); }

  let age = st.age0;
  var best_t = max_t;
  var hit_n = vec3<f32>(0.0);
  var found = false;

  for (var i = 0; i < 14; i = i + 1) {
    let fi = f32(i);
    let ang = fi * 0.4488 + bm_hash21(vec2<f32>(fi, 3.7)) * 0.32;
    let speed = 0.52 + bm_hash21(vec2<f32>(fi, 9.1)) * 0.44;
    let rad = (0.0045 + 0.0040 * bm_hash21(vec2<f32>(fi, 1.3))) * (1.0 - smoothstep(0.68, 1.15, age));
    let life = clamp(age * 1.12, 0.0, 1.2);
    let dist = 0.22 + speed * life;
    let h = max(0.0, (0.28 + 0.16 * bm_hash21(vec2<f32>(fi, 5.5))) * life - 0.48 * life * life);
    if (h <= 0.005 || rad < 0.0022) { continue; }
    let c = vec3<f32>(cos(ang) * dist, POOL_Y + h, sin(ang) * dist);
    let oc = ro - c;
    let b = dot(oc, rd);
    let disc = b * b - (dot(oc, oc) - rad * rad);
    if (disc > 0.0) {
      let t = -b - sqrt(disc);
      if (t > 0.0 && t < best_t) {
        best_t = t;
        hit_n = normalize(ro + rd * t - c);
        found = true;
      }
    }
  }
  if (!found) { return vec4<f32>(0.0); }
  let ndv = clamp(dot(hit_n, -rd), 0.0, 1.0);
  let spec = pow(clamp(dot(reflect(rd, hit_n), normalize(vec3<f32>(-0.3, 0.72, 0.55))), 0.0, 1.0), 64.0);
  let col = vec3<f32>(0.55, 0.0, 0.0) * (0.20 + 0.70 * (1.0 - ndv)) + vec3<f32>(4.4, 4.2, 4.3) * spec;
  return vec4<f32>(col, 0.55);
}

// Shade the dark glass obsidian mirror pool & razor-thin liquid crown.
fn shade_pool(p: vec3<f32>, rd: vec3<f32>, st: AnimState) -> vec4<f32> {
  let n = pool_normal(p.xz, st);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let r = length(p.xz);
  let ang = atan2(p.z, p.x);
  let h = p.y - POOL_Y;

  let fres = bm_fresnel_schlick(ndv, vec3<f32>(0.052)).r;
  let refl_dir = reflect(rd, n);
  let slope = clamp(1.0 - n.y, 0.0, 1.0);

  // Tight obsidian distance fade: leaves pure pitch darkness everywhere beyond the delicate ripple field!
  let fade_r = exp(-r * r * 0.58);
  let env_r = sample_studio_env(refl_dir, st);
  let drop_refl = trace_drop_reflection(p + vec3<f32>(0.0, 0.003, 0.0), refl_dir, st);

  // Keep the crown 90% BLACK GLASS obsidian, reserving blazing ruby refraction ONLY for:
  // (a) the thin front inner crescent lip facing the camera, and (b) the sharp upper lip of the back crest!
  let crown_zone = smoothstep(0.008, 0.032, h) * exp(-max(r - 0.40, 0.0) * 3.4);
  let front_lip = crown_zone * smoothstep(0.08, 0.34, p.z) * smoothstep(0.06, 0.46, -n.z);
  let back_crest = crown_zone * (1.0 - smoothstep(-0.36, -0.08, p.z)) * smoothstep(0.018, 0.044, h) * smoothstep(0.08, 0.48, n.z);

  // Delicate wet liquid-silver edge ribbons (zero blown-out white spike teeth!).
  let l_key = normalize(vec3<f32>(-0.34, 0.56, 0.75));
  let l_rim = normalize(vec3<f32>(0.34, 0.54, -0.77));
  let spec_k = pow(clamp(dot(n, normalize(l_key + v)), 0.0, 1.0), 190.0);
  let spec_r = pow(clamp(dot(n, normalize(l_rim + v)), 0.0, 1.0), 210.0);
  let rim_silver = pow(1.0 - ndv, 4.8) * smoothstep(0.08, 0.42, slope) * smoothstep(0.005, 0.024, h);
  let crest_glint = (spec_k * 0.78 + spec_r * 0.62) * smoothstep(0.014, 0.16, slope);

  // Haunted occult caustic rose filaments hidden inside the wave crests (zero visibility in dark outer void!).
  let lap = abs(pool_height(p.xz + vec2<f32>(0.012, 0.0), st) + pool_height(p.xz - vec2<f32>(0.012, 0.0), st)
              + pool_height(p.xz + vec2<f32>(0.0, 0.012), st) + pool_height(p.xz - vec2<f32>(0.0, 0.012), st) - 4.0 * h);
  let caustic_f = smoothstep(0.0014, 0.014, lap);
  let gothic_rose = pow(max(cos(ang * 6.0 + r * 8.5 - st.ph * BM_TAU) * cos(ang * 6.0 - r * 7.2 + st.ph * BM_TAU), 0.0), 12.0);
  let caustic_col = vec3<f32>(0.85, 0.0, 0.0) * caustic_f * (0.10 + 0.64 * gothic_rose) * exp(-r * r * 2.15);

  var col = VOID_BG + vec3<f32>(0.007, 0.0, 0.0) * exp(-r * r * 1.95) * fade_r;
  col = col + env_r * (fres * 0.24 + rim_silver * 0.26) * fade_r;
  col = col + drop_refl.rgb * clamp(fres * 1.05 + 0.26, 0.0, 1.0);

  col = col + vec3<f32>(2.35, 0.0, 0.0) * front_lip * (0.78 + 0.88 * slope);
  col = col + vec3<f32>(0.78, 0.0, 0.0) * back_crest * (0.52 + 0.48 * slope);
  col = col + caustic_col;

  col = col + vec3<f32>(5.2, 5.0, 5.15) * (crest_glint * 0.96 + rim_silver * 0.38) * fade_r;
  let rip_wine = smoothstep(0.03, 0.14, slope) * smoothstep(0.0, 0.65, n.z) * smoothstep(0.42, 0.62, r) * exp(-r * r * 1.05);
  col = col + vec3<f32>(0.16, 0.0, 0.0) * rip_wine;

  let bloom_a = clamp(front_lip * 0.90 + back_crest * 0.42 + crest_glint * 0.42 + drop_refl.a * 0.30 + caustic_f * 0.20, 0.0, 1.0) * fade_r;
  return vec4<f32>(col, bloom_a);
}

fn render_sample(uv: vec2<f32>, res: vec2<f32>, st: AnimState) -> vec4<f32> {
  let aspect = res.x / res.y;
  let sc = vec2<f32>((uv.x - 0.5) * aspect, 0.5 - uv.y);

  // Telephoto macro camera with subtle hypnotic breathing parallax across the 4.80s seamless loop.
  let ro = vec3<f32>(st.sway_x * 0.40, 0.42 + st.sway_z * 0.55, 3.62);
  let ta = vec3<f32>(0.0, -0.10, 0.0);
  let fwd = normalize(ta - ro);
  let right = normalize(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = cross(right, fwd);
  let fov_scale = 0.72;
  let rd = normalize(fwd + right * (sc.x * fov_scale) + up * (sc.y * fov_scale));

  var col = VOID_BG;
  var bloom_a = 0.0;

  let t_pool = trace_pool(ro, rd, st);
  var best_t = 1e4;
  if (t_pool > 0.0) {
    best_t = t_pool;
    let pool_out = shade_pool(ro + rd * t_pool, rd, st);
    col = pool_out.rgb;
    bloom_a = pool_out.a;
  }

  let t_drop = trace_drop(ro, rd, st, best_t);
  if (t_drop > 0.0 && t_drop < best_t) {
    best_t = t_drop;
    let drop_out = shade_blood_liquid(ro + rd * t_drop, rd, st);
    col = drop_out.rgb;
    bloom_a = drop_out.a;
  }

  let splash = trace_splash_droplets(ro, rd, st, best_t);
  if (splash.a > 0.5) {
    col = splash.rgb;
    bloom_a = splash.a;
  }

  // Tight razor-anisotropic crimson meniscus kiss directly beneath the pinching micro-bead (uv.y ~ 0.515).
  let bridge_p = sc - vec2<f32>(0.0, -0.015);
  let b_ell = vec2<f32>(bridge_p.x * 23.0, bridge_p.y * 102.0);
  let b_r2 = dot(b_ell, b_ell);
  if (b_r2 < 5.0) {
    let spark_n = bm_vnoise(vec2<f32>(sc.x * 155.0, sc.y * 460.0 - st.ph * 4.0));
    let fine_n = bm_vnoise(vec2<f32>(sc.x * 310.0 + 3.1, sc.y * 620.0 + st.ph * 6.0));
    let crisp = smoothstep(0.45, 0.92, spark_n * 0.62 + fine_n * 0.38);
    let kiss = exp(-b_r2 * 1.75) * (0.14 + 1.65 * crisp) * st.mist_pulse;
    let hot_dot = exp(-b_r2 * 12.0) * (0.38 + 0.62 * crisp);
    col = col + vec3<f32>(1.25, 0.0, 0.0) * kiss + vec3<f32>(3.2, 0.0, 0.0) * hot_dot * 0.65;
    bloom_a = max(bloom_a, kiss * 0.45);
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let st = get_anim(t);

  // Adaptive 2x/4x RGSS optical antialiasing: razor filaments & crown crests with minimal cost in pure obsidian void.
  let px = vec2<f32>(1.0) / res;
  let c0 = render_sample(in.uv + bm_rgss8_offset(0u) * px, res, st);
  let c1 = render_sample(in.uv + bm_rgss8_offset(4u) * px, res, st);
  var out_c = (c0 + c1) * 0.5;
  let diff = max(abs(c0.r - c1.r), max(abs(c0.g - c1.g), abs(c0.b - c1.b)));
  if (diff > 0.06) {
    let c2 = render_sample(in.uv + bm_rgss8_offset(2u) * px, res, st);
    let c3 = render_sample(in.uv + bm_rgss8_offset(6u) * px, res, st);
    out_c = (c0 + c1 + c2 + c3) * 0.25;
  }

  return out_c;
}
