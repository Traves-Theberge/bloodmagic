// SPDX-License-Identifier: MIT
// Study 22 — many_eyes_tapestry: obsidian-drenched gothic chorus of refractive 3D eyes,
// razor calligraphic electric indigo/plum-magenta ribbons, feathered lashes, and drifting veil mist.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (glow), p2 (gaze), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct EyeInst {
  geom: vec4<f32>,  // cx_uv, cy_uv, scale_w, angle_rad
  shape: vec4<f32>, // open_base, aspect_y, iris_ratio, layer_depth (0=deep, 0.5=mid, 1=hero)
  style: vec4<f32>, // seed, tilt_bias, hue_shift, blink_phase (<0 = drowsy breathing only)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> eyes: array<EyeInst>;

struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct EyeVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) uv_scr: vec2<f32>,
  @location(2) @interpolate(flat) inst_id: u32,
};

struct WispVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) q: vec2<f32>,
  @location(1) @interpolate(flat) alpha_h: vec4<f32>,
};

struct EyeAnim {
  open_cur: f32,
  blink_amt: f32,
  gaze_local: vec2<f32>,
  pupil_r: f32,
  pulse: f32,
  layer: f32,
};

struct LidSpan {
  upper: f32,
  lower: f32,
  ap: f32,
  sd_eye: f32,
  x_norm: f32,
  wing_y_up: f32,
  wing_y_lo: f32,
};

fn safe_pow(base: f32, exp_v: f32) -> f32 {
  return pow(max(base, 0.0), exp_v);
}

fn rot2(v: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * v.x - s * v.y, s * v.x + c * v.y);
}

fn hash11(p: f32) -> f32 {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453);
}

fn ridge_fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.56;
  let m = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    let n = bm_vnoise(p);
    let r = 1.0 - abs(n * 2.0 - 1.0);
    acc = acc + amp * (r * r);
    p = m * p * 2.08 + vec2<f32>(5.3, 11.7);
    amp = amp * 0.48;
  }
  return acc;
}

fn compute_eye_anim(inst: EyeInst, t: f32) -> EyeAnim {
  var out: EyeAnim;
  let seed = inst.style.x;
  let open_base = inst.shape.x;
  let iris_r = inst.shape.z;
  let layer = inst.shape.w;
  let bphase = inst.style.w;
  let ang = inst.geom.w;

  // Seamless 2.0s-harmonic coordinated gaze tracking + subtle micro-saccades.
  let wt = t * BM_PI; // 2s = 2*pi
  let gaze_amp = 0.135 * (0.70 + 0.30 * layer);
  let base_gaze = vec2<f32>(
    sin(wt + 0.45) * 0.75 + sin(wt * 2.0 + 1.3) * 0.22,
    cos(wt - 0.55) * 0.50 + sin(wt * 2.0 + 0.8) * 0.18
  ) * gaze_amp;

  let sac_p = fract(t * 0.5 + hash11(seed * 3.1));
  let sac_env = smoothstep(0.0, 0.035, sac_p) * (1.0 - smoothstep(0.055, 0.17, sac_p));
  let sac_dir = vec2<f32>(hash11(seed * 7.3) - 0.5, hash11(seed * 11.9) - 0.5);
  let lag = vec2<f32>(sin(wt + seed * 1.7), cos(wt + seed * 2.3)) * 0.020;
  let world_gaze = base_gaze + lag + sac_dir * (sac_env * 0.072);
  out.gaze_local = rot2(world_gaze, -ang);

  var blink_amt = 0.0;
  if (bphase >= 0.0) {
    let ph = fract(t * 0.5 + bphase);
    let reopen_tail = 1.0 - smoothstep(0.015, 0.115, max(ph - 0.5, 0.0));
    let shut_side = 1.0 - smoothstep(0.015, 0.062, max(0.5 - ph, 0.0));
    let in_blink = select(shut_side, reopen_tail, ph >= 0.5);
    blink_amt = in_blink * 0.97;
  } else {
    // Slow uncanny drowsy lid breathing on hero watchers.
    blink_amt = 0.042 * (0.5 + 0.5 * sin(wt + seed * 2.1));
  }
  out.blink_amt = blink_amt;
  out.open_cur = max(0.032, open_base * (1.0 - blink_amt));

  // Slightly tighter hypnotic pupil radius (~13% smaller) with organic breathing dilation wave.
  let dil = 0.295 + 0.036 * sin(wt + seed * 0.85) + 0.018 * sin(wt * 2.0 + seed * 1.9);
  out.pupil_r = iris_r * clamp(dil, 0.23, 0.36);
  out.pulse = 0.5 + 0.5 * sin(wt * 2.0 + seed * 1.4 - inst.geom.y * 5.0);
  out.layer = layer;
  return out;
}

// Smooth, continuous C1 asymmetric gothic almond profile + tapered winged continuations.
fn eval_lids(q: vec2<f32>, inst: EyeInst, anim: EyeAnim, t: f32) -> LidSpan {
  var sp: LidSpan;
  let aspect_y = inst.shape.y;
  let seed = inst.style.x;
  let bias = inst.style.y;
  let x = q.x;
  let xn = clamp(x, -1.0, 1.0);
  let u_core = clamp(1.0 - xn * xn, 0.0, 1.0);

  let w_shift = bias * u_core;
  let x_skew = clamp(xn - w_shift, -1.0, 1.0);
  let u_up = clamp(1.0 - x_skew * x_skew, 0.0, 1.0);
  let x_lskew = clamp(xn + w_shift * 0.50, -1.0, 1.0);
  let u_lo = clamp(1.0 - x_lskew * x_lskew, 0.0, 1.0);

  // Subtle organic hand-drawn brush curvature wobble unique per eye.
  let wave_u = 0.026 * sin(xn * 3.8 + seed * 2.7 + t * 0.65) * u_core;
  let wave_l = 0.020 * sin(xn * 3.4 - seed * 1.9 - t * 0.45) * u_core;

  let wing_dir = select(-1.0, 1.0, bias >= 0.0);
  let outer_t = smoothstep(0.05, 1.0, xn * wing_dir);
  let inner_t = smoothstep(0.05, 1.0, -xn * wing_dir);
  let corner_lift = 0.115 * outer_t * outer_t - 0.058 * inner_t * inner_t;

  // Sleek gothic almond (slightly sharper points than circular arcs).
  let full_up = aspect_y * (0.98 * safe_pow(u_up, 0.78) + 0.05 * safe_pow(u_up, 2.0)) + wave_u + corner_lift;
  let full_lo = -aspect_y * (0.86 * safe_pow(u_lo, 0.86)) + wave_l + corner_lift * 0.76;

  // Anatomical blink: upper lid drops ~76% toward lower curve seam.
  let seam = mix(full_lo, full_up, 0.24) - 0.028 * u_core;
  let up_y = mix(seam, full_up, max(0.0, anim.open_cur));
  let lo_y = mix(seam, full_lo, max(0.0, anim.open_cur));

  // Smooth continuous tangent wing extension past x = +/-1 (graceful calligraphic sweep, no spiky thorns).
  let x_out = max(abs(x) - 1.0, 0.0);
  let outer_mix = smoothstep(-0.35, 0.35, x * wing_dir);
  let lift_s = mix(-0.32, 0.85, outer_mix);
  sp.wing_y_up = up_y + (x_out * 0.20 + x_out * x_out * 0.14) * lift_s;
  sp.wing_y_lo = lo_y + (x_out * 0.14 - x_out * x_out * 0.10) * lift_s;

  sp.upper = up_y;
  sp.lower = lo_y;
  sp.ap = max(up_y - lo_y, 0.0);
  sp.x_norm = xn;

  let dx_out = x_out;
  let mid_y = 0.5 * (up_y + lo_y);
  let half_h = max(0.5 * (up_y - lo_y), 0.002);
  let dy_in = abs(q.y - mid_y) - half_h;
  if (dx_out > 0.0) {
    let tip_y = select(corner_lift * 0.88, -0.058, x * wing_dir < 0.0);
    sp.sd_eye = length(vec2<f32>(dx_out * 1.18, q.y - tip_y));
  } else {
    sp.sd_eye = dy_in;
  }
  return sp;
}

// ---------------------------------------------------------------------------
// Vertex shaders
// ---------------------------------------------------------------------------

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var out: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@vertex
fn vs_eye(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EyeVsOut {
  var out: EyeVsOut;
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0,  1.0)
  );
  let c = corners[vid];
  let inst = eyes[iid];
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let wt = t * BM_PI;

  // Depth-stratified breathing parallax.
  let layer = inst.shape.w;
  let par = (layer - 0.35) * vec2<f32>(
    sin(wt + inst.style.x * 0.4) * 0.0085,
    cos(wt + inst.style.x * 0.3) * 0.0065
  );

  let local = vec2<f32>(c.x * 1.80, c.y * 1.38);
  let world_w = rot2(local * inst.geom.z, inst.geom.w);
  let center_ndc = vec2<f32>(
    (inst.geom.x + par.x) * 2.0 - 1.0,
    1.0 - (inst.geom.y + par.y) * 2.0
  );
  let ndc = center_ndc + vec2<f32>(world_w.x * 2.0, world_w.y * 2.0 * aspect);
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = local;
  out.uv_scr = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  out.inst_id = iid;
  return out;
}

@vertex
fn vs_wisp(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> WispVsOut {
  var out: WispVsOut;
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0,  1.0)
  );
  let fi = f32(iid);
  let r0 = hash11(fi * 1.73 + 0.11);
  let r1 = hash11(fi * 2.91 + 0.43);
  let r2 = hash11(fi * 4.17 + 0.77);
  let r3 = hash11(fi * 5.83 + 1.19);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let wt = t * BM_PI;
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;

  let speed = 0.032 + 0.045 * r2;
  let cx = fract(r0 + 0.028 * sin(wt + r3 * BM_TAU) + t * 0.014 * (r2 - 0.35));
  let cy = fract(r1 - t * speed + 0.016 * cos(wt + r0 * BM_TAU));

  let is_streak = r3 > 0.76;
  let sz = select(0.0038 + 0.0068 * r2 * r2, 0.013 + 0.018 * r2, is_streak);
  let c = corners[vid];
  let q_rot = rot2(vec2<f32>(c.x * select(1.0, 2.6, is_streak), c.y * select(1.0, 0.25, is_streak)), r0 * BM_TAU + 0.52);
  let ndc = vec2<f32>(cx * 2.0 - 1.0, 1.0 - cy * 2.0) + vec2<f32>(q_rot.x * sz * 2.0, q_rot.y * sz * 2.0 * aspect);

  let twinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(wt * (1.0 + floor(r2 * 2.0)) + r1 * BM_TAU));
  let edge_fade = smoothstep(0.0, 0.10, cy) * smoothstep(1.0, 0.88, cy);
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.q = c;
  out.alpha_h = vec4<f32>(twinkle * edge_fade * (0.14 + 0.28 * r3), r0, select(0.0, 1.0, is_streak), r2);
  return out;
}

// ---------------------------------------------------------------------------
// Pass 1 — Abyssal Indigo Silk Veil & Connective Nebula Folds
// ---------------------------------------------------------------------------

@fragment
fn fs_bg(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let wt = t * BM_PI;
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5) * 4.2;

  let drift = vec2<f32>(sin(wt * 0.5) * 0.16 + t * 0.032, -t * 0.042 + cos(wt * 0.5) * 0.12);
  let q1 = p + drift;
  let warp = vec2<f32>(
    bm_fbm4(q1 * 0.90 + vec2<f32>(1.7, 9.2)),
    bm_fbm4(q1 * 0.90 + vec2<f32>(8.3, 2.8))
  );
  let q2 = p * 1.18 + (warp - vec2<f32>(0.5)) * 1.85 + drift * 0.55;
  let folds = bm_fbm4(q2);
  let ridge = ridge_fbm(q2 * 1.35 - warp * 0.95);
  let vein = ridge_fbm(q2 * 2.35 + vec2<f32>(warp.y, -warp.x) * 1.25);

  // Flowing electric cobalt-indigo smoky nebula folds carving deep obsidian hollows.
  let mist_body = smoothstep(0.32, 0.84, folds);
  let ribbon = smoothstep(0.42, 0.92, ridge);
  let fine_vein = safe_pow(smoothstep(0.58, 0.96, vein), 2.1);

  let void_col = vec3<f32>(0.00022, 0.00018, 0.00105);
  let indigo_deep = vec3<f32>(0.015, 0.010, 0.285);
  let cobalt_glow = vec3<f32>(0.072, 0.042, 0.860);
  let dusk_violet = vec3<f32>(0.245, 0.006, 0.480);
  let orchid_hint = vec3<f32>(0.420, 0.004, 0.320);

  let hue_mix = bm_fbm4(p * 0.72 + vec2<f32>(3.1, -4.2) + sin(wt * 0.5) * 0.12);
  let fold_col = mix(indigo_deep, cobalt_glow, smoothstep(0.24, 0.76, hue_mix));
  let vein_col = mix(dusk_violet, orchid_hint, smoothstep(0.38, 0.82, warp.x));

  var col = void_col;
  col = col + fold_col * (mist_body * 0.52 + ribbon * 0.42);
  col = col + vein_col * (fine_vein * 0.44 + ribbon * mist_body * 0.20);

  // Keep obsidian pockets crisp and deep around corners while electric indigo threads glow through center.
  let vc = in.uv - vec2<f32>(0.5);
  let vig = 1.0 - smoothstep(0.34, 0.84, length(vc * vec2<f32>(0.88, 1.02)));
  col = col * (0.46 + 0.54 * vig);

  // Restrained bloom mask so midnight space never washes into fog.
  let bloom_a = clamp(smoothstep(0.72, 1.0, fine_vein) * 0.16 * vig, 0.0, 0.18);
  return vec4<f32>(col, bloom_a);
}

// ---------------------------------------------------------------------------
// Pass 3 — Drifting Volumetric Veil Mist (between deep watchers & hero eyes)
// ---------------------------------------------------------------------------

@fragment
fn fs_mist(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let wt = t * BM_PI;
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5) * 3.6;

  let flow = vec2<f32>(t * 0.072 + sin(wt) * 0.055, -t * 0.052 + cos(wt) * 0.048);
  let w = vec2<f32>(
    bm_fbm4(p * 0.92 + flow),
    bm_fbm4(p * 0.92 + flow * 0.8 + vec2<f32>(4.7, 8.1))
  );
  let n = bm_fbm4(p * 1.18 + (w - vec2<f32>(0.5)) * 1.45 - flow * 0.45);
  let wisp = smoothstep(0.46, 0.90, n);
  let ridge = smoothstep(0.60, 0.95, ridge_fbm(p * 1.55 + w * 0.95 + flow * 0.42));

  let col_deep = vec3<f32>(0.008, 0.006, 0.135);
  let col_silv = vec3<f32>(0.085, 0.048, 0.420);
  let col = mix(col_deep, col_silv, ridge * 0.65);
  let alpha = clamp(wisp * 0.30 + ridge * 0.22, 0.0, 0.48);
  return vec4<f32>(col * alpha, alpha * 0.08);
}

// ---------------------------------------------------------------------------
// Pass 2 & 4a — Eye Body (Velvet Socket Shadow, Nocturnal Obsidian Sclera,
// 3D Refracted Jewel Iris, Abyssal Black Pupil, Razor Corneal Catchlights)
// Blend: color = (one, one-minus-src-alpha), alpha = (zero, one-minus-src-alpha)
// ---------------------------------------------------------------------------

@fragment
fn fs_eye_body(in: EyeVsOut) -> @location(0) vec4<f32> {
  let inst = eyes[in.inst_id];
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let anim = compute_eye_anim(inst, t);
  let q = in.local;
  let lid = eval_lids(q, inst, anim, t);
  let layer = anim.layer;
  let is_deep = layer < 0.25;
  let seed = inst.style.x;
  let bias = inst.style.y;
  let hue_s = inst.style.z;
  let iris_r = inst.shape.z;
  let wing_dir = select(-1.0, 1.0, bias >= 0.0);

  let px_loc = max(1.0 / max(inst.geom.z * res.x, 1.0), 0.0024);
  let aa = px_loc * 1.35;

  // Deep velvety obsidian socket recess carving relief out of surrounding indigo mist.
  let shadow_rx = q.x * 0.88;
  let shadow_ry = (q.y - (lid.upper + lid.lower) * 0.35) / max(inst.shape.y * 1.52, 0.34);
  let r_sock = length(vec2<f32>(shadow_rx, shadow_ry));
  let sock_a = (1.0 - smoothstep(0.62, 1.24, r_sock)) * select(0.84, 0.42, is_deep);
  var out_rgb = vec3<f32>(0.0003, 0.0002, 0.0014);
  var out_cov = sock_a;

  let eye_mask = 1.0 - smoothstep(-aa, aa, lid.sd_eye);

  if (eye_mask > 0.001) {
    let gaze = anim.gaze_local;
    let rel = q - gaze;
    let r_scl = length(vec2<f32>(rel.x * 0.86, rel.y));
    let n_xy = rel / max(iris_r * 1.90, 0.1);
    let nz = sqrt(max(1.0 - clamp(dot(n_xy, n_xy), 0.0, 0.96), 0.04));
    let n_ball = normalize(vec3<f32>(n_xy.x, n_xy.y, nz));

    // Deep sculpted upper-lid shadow draping softly across top ~25% of sclera so eye broods out of darkness.
    let key_dir = normalize(vec3<f32>(-0.44, 0.56, 0.70));
    let diff = max(dot(n_ball, key_dir), 0.0);
    let scl_ao_top = smoothstep(-0.02, 0.30, lid.upper - q.y);
    let scl_ao_bot = smoothstep(0.0, 0.16, q.y - lid.lower);
    let scl_ao_c = smoothstep(0.98, 0.46, abs(q.x));
    let scl_ao = (0.06 + 0.94 * scl_ao_top * scl_ao_top) * (0.34 + 0.66 * scl_ao_bot) * (0.18 + 0.82 * scl_ao_c);

    let scl_base = mix(vec3<f32>(0.0004, 0.0003, 0.0018), vec3<f32>(0.0038, 0.0014, 0.0165), diff * 0.85);
    // Faint dark indigo vascular sheen in sclera corners.
    let v_ang = atan2(rel.y, rel.x);
    let vein_n = smoothstep(0.60, 0.95, ridge_fbm(vec2<f32>(v_ang * 2.4 + seed, r_scl * 8.2)));
    let vein_mask = smoothstep(iris_r * 1.02, iris_r * 1.68, length(rel)) * vein_n;
    var eye_col = scl_base * scl_ao + vec3<f32>(0.022, 0.003, 0.082) * vein_mask * scl_ao;

    // Subtle deep plum tear-duct caruncle glint at inner corner.
    let inner_c = vec2<f32>(-wing_dir * 0.84, -0.025);
    let d_car = length((q - inner_c) * vec2<f32>(1.0, 1.50));
    let car_m = 1.0 - smoothstep(0.04, 0.14, d_car);
    eye_col = mix(eye_col, vec3<f32>(0.042, 0.003, 0.036) * (0.30 + 0.70 * diff), car_m * 0.74);

    // Corneal dome refraction shift for iris & pupil layers.
    let r_iris_raw = length(rel);
    let cornea_m = 1.0 - smoothstep(iris_r * 0.84, iris_r * 1.04, r_iris_raw);
    let refract_off = n_xy * (-0.095 * iris_r * cornea_m);
    let ip = rel + refract_off;
    let r_i = length(ip);
    let rn = r_i / max(iris_r, 1e-4);
    let ang_i = atan2(ip.y, ip.x);

    let iris_mask = 1.0 - smoothstep(iris_r - aa * 1.4, iris_r + aa * 1.4, r_iris_raw);
    if (iris_mask > 0.001) {
      let swirl = ang_i + 0.075 * sin(ang_i * 5.0 + seed * 3.1) + 0.055 * sin(t * 0.95 + seed + rn * 8.5);
      let fib1 = bm_vnoise(vec2<f32>(swirl * 15.0 + seed * 5.7, rn * 4.5));
      let fib2 = bm_vnoise(vec2<f32>(swirl * 31.0 - seed * 2.3, rn * 8.2));
      let fib3 = ridge_fbm(vec2<f32>(swirl * 11.0 + seed * 1.3, rn * 3.8 + 0.6));
      let fibers = clamp(fib1 * 0.40 + fib2 * 0.32 + fib3 * 0.46, 0.0, 1.0);

      let col_wave = 0.52 + 0.065 * sin(ang_i * 7.0 + seed * 4.3) + 0.03 * cos(ang_i * 13.0 - seed);
      let collarette = exp(-((rn - col_wave) * (rn - col_wave)) * 52.0);
      // Smoky velvet dark-indigo outer limbal transition (melts organically into obsidian sclera!).
      let outer_trench = smoothstep(0.68, 0.99, rn);
      let hero_mood = mix(1.0, 0.80, smoothstep(0.75, 1.0, layer));

      // Deeper hypnotic orchid-violet & berry-magenta core fire (less neon bubblegum outer rim!).
      let col_indigo_rim  = vec3<f32>(0.025, 0.012, 0.220);
      let col_plum_deep   = vec3<f32>(0.130, 0.000, 0.310);
      let col_violet_mid  = mix(vec3<f32>(0.320, 0.000, 0.820), vec3<f32>(0.580, 0.000, 0.680), clamp(hue_s * 0.5 + 0.5, 0.0, 1.0));
      let col_mag_core    = mix(vec3<f32>(0.880, 0.000, 0.660), vec3<f32>(1.140, 0.000, 0.440), clamp(hue_s * 0.5 + 0.5, 0.0, 1.0)) * hero_mood;

      // Bi-chromatic inner caustic crescent (berry-magenta core fire vs sapphire-cobalt shadow arc).
      let cres_ang = 0.22 * sin(t * 0.7 + seed * 0.6) + 3.02;
      let cres_dir = vec2<f32>(cos(cres_ang), sin(cres_ang));
      let p_dir = ip / max(r_i, 1e-4);
      let side_hot = smoothstep(0.24, 0.88, dot(p_dir, cres_dir));
      let side_cool = smoothstep(0.18, 0.86, dot(p_dir, -cres_dir));
      let p_rn = anim.pupil_r / max(iris_r, 1e-4);
      let inner_band = exp(-((rn - (p_rn + 0.14)) * (rn - (p_rn + 0.14))) * 22.0);
      let core_fire = exp(-((rn - (p_rn + 0.10)) * (rn - (p_rn + 0.10))) * 34.0);

      let col_berry_flare = vec3<f32>(1.480, 0.014, 0.280) * hero_mood;
      let col_cobalt_arc  = vec3<f32>(0.012, 0.072, 2.050);

      var iris_col = mix(col_plum_deep, col_violet_mid, 0.24 + 0.76 * fibers);
      iris_col = mix(iris_col, col_mag_core, (0.30 + 0.46 * collarette + 0.45 * core_fire) * (0.45 + 0.55 * fibers));
      iris_col = iris_col + col_berry_flare * (side_hot * inner_band * 1.18);
      iris_col = iris_col + col_cobalt_arc * (side_cool * (0.32 + 0.68 * inner_band) * 1.12);

      // Rich radial crypt depth + smoky dark-indigo velvet outer transition.
      let crypt = 0.44 + 0.56 * smoothstep(0.14, 0.84, fib3);
      iris_col = mix(iris_col * crypt, col_indigo_rim * (0.4 + 0.6 * fib1), outer_trench * 0.88);

      // Subtle atmospheric orchid-lavender limbal whisper (NO harsh pearl-white cutout!).
      let limbal_d = abs(rn - 0.915);
      let limbal_w = max(px_loc * 6.5, 0.024);
      let limbal_ring = exp(-(limbal_d * limbal_d) / (limbal_w * limbal_w)) * (0.45 + 0.55 * bm_vnoise(vec2<f32>(ang_i * 5.0 + seed, 1.7)));
      let limbal_tint = mix(vec3<f32>(0.72, 0.18, 1.15), vec3<f32>(1.05, 0.22, 0.78), 0.5 + 0.5 * sin(ang_i * 2.0 + seed));
      iris_col = iris_col + limbal_tint * limbal_ring * 0.36;

      // Strong brooding curved upper-eyelid shadow occlusion across top ~25% of iris + corner hooding.
      let lid_curve_sh = smoothstep(-0.02, 0.34, (lid.upper - q.y) - 0.03 * (q.x * q.x));
      let hood_ao = 0.14 + 0.86 * (lid_curve_sh * lid_curve_sh * 0.65 + lid_curve_sh * 0.35);
      let lower_ao = 0.62 + 0.38 * smoothstep(-0.01, 0.13, q.y - lid.lower);
      iris_col = iris_col * hood_ao * lower_ao;

      // Abyssal pitch-obsidian pupil with velvety inner falloff.
      let pupil_m = 1.0 - smoothstep(anim.pupil_r - aa * 1.1, anim.pupil_r + aa * 1.1, r_i);
      let pupil_col = vec3<f32>(0.00010, 0.00008, 0.00028);
      let iris_plus_pupil = mix(iris_col, pupil_col, pupil_m);

      eye_col = mix(eye_col, iris_plus_pupil, iris_mask);
    }

    // Subtle delicate curved corneal catchlight (no harsh dot!).
    let n_cornea = normalize(vec3<f32>(
      clamp(rel.x / max(iris_r * 1.15, 0.1), -0.9, 0.9),
      clamp(rel.y / max(iris_r * 1.15, 0.1), -0.9, 0.9),
      sqrt(max(1.0 - clamp(dot(rel, rel) / max(iris_r * iris_r * 1.35, 0.01), 0.0, 0.96), 0.04))
    ));
    let n_spec = mix(n_ball, n_cornea, cornea_m);
    let fres = bm_fresnel_schlick(max(n_spec.z, 0.0), vec3<f32>(0.02, 0.015, 0.05));
    let fres_rim = fres * cornea_m * smoothstep(0.65, 1.0, length(rel) / max(iris_r, 0.05)) * 0.28;

    let g_uv = (rel / max(iris_r, 0.05)) - vec2<f32>(-0.56, 0.44);
    let g_rot = rot2(g_uv, 0.72);
    let g_arc = exp(-(g_rot.x * g_rot.x * 24.0 + g_rot.y * g_rot.y * 165.0));
    let sp_tiny1 = smoothstep(0.28, 0.78, g_arc);

    let g2 = length((rel / max(iris_r, 0.05)) - vec2<f32>(0.58, -0.38));
    let sp_tiny2 = 1.0 - smoothstep(0.024, 0.064, g2);

    let glint_col = vec3<f32>(2.45, 1.85, 3.15) * (sp_tiny1 * 0.56 + sp_tiny2 * 0.28)
                  + vec3<f32>(0.14, 0.10, 0.48) * fres_rim;
    eye_col = eye_col + glint_col * (0.30 + 0.70 * scl_ao_top);

    // Hair-thin wet tear-meniscus gleam kissing the lower lid rim.
    let d_lo = abs(q.y - lid.lower);
    let meniscus = exp(-(d_lo * d_lo) / 0.00022) * smoothstep(0.92, 0.42, abs(q.x)) * scl_ao_c;
    eye_col = eye_col + vec3<f32>(0.42, 0.18, 0.95) * meniscus * 0.55;

    // Depth atmospheric veil tinting.
    if (is_deep) {
      eye_col = mix(vec3<f32>(0.008, 0.006, 0.065), eye_col * vec3<f32>(0.34, 0.24, 0.78), 0.55);
    } else if (layer < 0.72) {
      eye_col = eye_col * vec3<f32>(0.84, 0.78, 0.98);
    }

    let m = eye_mask * select(1.0, 0.68, is_deep);
    out_rgb = mix(out_rgb * out_cov, eye_col, m);
    out_cov = mix(out_cov, 1.0, m);
    return vec4<f32>(out_rgb, out_cov);
  }

  return vec4<f32>(out_rgb * out_cov, out_cov);
}

// ---------------------------------------------------------------------------
// Pass 2 & 4b — Additive Razor Calligraphic Contours, Curved Lashes & Selective Bloom
// Blend: color = (one, one), alpha = (one, one)
// ---------------------------------------------------------------------------

fn ink_stroke(dist: f32, half_w: f32, aa: f32) -> f32 {
  let w = max(half_w, aa * 0.55);
  let core = exp(-(dist * dist) / (w * w));
  let sharp = 1.0 - smoothstep(w * 0.35, w * 1.15 + aa * 0.85, abs(dist));
  return core * 0.42 + sharp * 0.62;
}

@fragment
fn fs_eye_glow(in: EyeVsOut) -> @location(0) vec4<f32> {
  let inst = eyes[in.inst_id];
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let anim = compute_eye_anim(inst, t);
  let q = in.local;
  let lid = eval_lids(q, inst, anim, t);
  let layer = anim.layer;
  let is_deep = layer < 0.25;
  let seed = inst.style.x;
  let bias = inst.style.y;
  let hue_s = inst.style.z;
  let iris_r = inst.shape.z;
  let wing_dir = select(-1.0, 1.0, bias >= 0.0);
  let px_loc = max(1.0 / max(inst.geom.z * res.x, 1.0), 0.0024);
  let aa = px_loc * 1.25;

  var glow = vec3<f32>(0.0);
  var bloom_w = 0.0;

  let x = q.x;
  let x_out = max(abs(x) - 1.0, 0.0);
  let outer_mix = smoothstep(-0.35, 0.35, x * wing_dir);
  let in_u = 1.0 - clamp(abs(x), 0.0, 1.0);
  let pulse_u = 0.76 + 0.24 * sin(t * BM_PI * 2.0 - x * 2.6 + seed * 1.5);

  // Painterly variable-pressure brushstroke modulation (breaks up crisp CAD outlines!).
  let b_n1 = bm_fbm4(vec2<f32>(x * 3.1 + seed * 2.7, q.y * 2.2 - seed * 1.1));
  let b_n2 = bm_vnoise(vec2<f32>(x * 7.8 - seed * 4.3, q.y * 5.1 + seed * 0.7));
  let pressure_u = clamp(0.28 + 1.15 * b_n1 * (0.55 + 0.45 * b_n2), 0.12, 1.35);
  let pressure_l = clamp(0.22 + 1.05 * bm_fbm4(vec2<f32>(x * 3.4 - seed * 1.9, 2.3)), 0.10, 1.25);

  // Dissolve edges organically into dark socket shadow near inner tear duct & outer tail.
  let corner_dissolve = smoothstep(1.06, 0.70, abs(x)) * (0.28 + 0.72 * b_n1);
  let wing_len = mix(1.08, 1.58, outer_mix);
  let taper_u = smoothstep(wing_len, 0.56, abs(x)) * smoothstep(0.10, 0.58, sin(clamp((x + 1.16) / 2.32, 0.0, 1.0) * BM_PI) + 0.22 * b_n1);
  let taper_l = smoothstep(mix(0.98, 1.34, outer_mix), 0.50, abs(x)) * smoothstep(0.14, 0.62, sin(clamp((x + 1.08) / 2.16, 0.0, 1.0) * BM_PI) + 0.20 * b_n2);

  // Broken dry-brush gaps especially around tear duct & lower arc so outlines feel painted!
  let break_u = smoothstep(0.24, 0.68, b_n1 * 0.72 + b_n2 * 0.36 + outer_mix * 0.22);
  let break_l = smoothstep(0.32, 0.76, bm_fbm4(vec2<f32>(x * 2.8 + seed * 3.5, 4.1)) * 0.8 + b_n2 * 0.25);

  // Saturated occult ink palette: electric cobalt-indigo, dusky violet-magenta, warm berry-violet flicks.
  let c_indigo  = vec3<f32>(0.028, 0.048, 2.18);
  let c_violet  = vec3<f32>(0.340, 0.006, 1.75);
  let c_magenta = mix(vec3<f32>(1.080, 0.008, 0.96), vec3<f32>(1.480, 0.016, 0.42), clamp(hue_s * 0.5 + 0.5, 0.0, 1.0));
  let c_berry   = vec3<f32>(1.620, 0.032, 0.38);

  let brush_w = (0.0065 + 0.0125 * pressure_u) * (0.65 + 0.55 * in_u);
  let brush_wl = (0.0055 + 0.0105 * pressure_l) * (0.60 + 0.45 * in_u);
  let scale_l = select(1.0, 0.22, is_deep) * select(1.0, 0.74, layer < 0.72 && !is_deep);

  // Organic domain-warped offset so cobalt & magenta brushstrokes drift apart like wet ink!
  let d_in_u = q.y - lid.wing_y_up + 0.012 * (b_n1 - 0.5);
  let d_in_l = q.y - lid.wing_y_lo - 0.012 * (b_n2 - 0.5);

  // --- Corner rim flicks (warm berry-violet accent stronger near inner/outer corners, fading in mid!) ---
  let corner_focus = smoothstep(0.32, 0.92, abs(x)) * corner_dissolve;
  let rim_u = ink_stroke(d_in_u, 0.0055 + 0.006 * b_n2, aa) * (0.20 + 0.80 * corner_focus) * break_u;
  let rim_l = ink_stroke(d_in_l, 0.0048 + 0.005 * b_n1, aa) * (0.14 + 0.72 * corner_focus) * break_l;
  glow = glow + mix(c_magenta, c_berry, corner_focus) * (rim_u * 0.42 + rim_l * 0.30) * scale_l;
  bloom_w = bloom_w + (rim_u * 0.28 + rim_l * 0.20) * scale_l;

  // --- Primary variable-pressure chromatic-split glowing brushstrokes ---
  let off_blue_u = 0.028 * (0.35 + 0.65 * b_n1) + 0.026 * sin(x * 1.9 + seed) + x_out * 0.07;
  let off_mag_u  = -0.012 + 0.028 * (b_n2 - 0.5) + 0.016 * sin(x * 3.1 + seed);
  let r1_blue_u = ink_stroke(d_in_u - off_blue_u, brush_w * 1.15, aa) * taper_u * (0.35 + 0.65 * break_u);
  let r1_mag_u  = ink_stroke(d_in_u - off_mag_u,  brush_w * 0.72, aa) * taper_u * break_u;

  let off_blue_l = -0.032 * (0.35 + 0.65 * b_n2) - 0.022 * cos(x * 2.1 - seed) - x_out * 0.05;
  let off_mag_l  = 0.010 - 0.024 * (b_n1 - 0.5);
  let r1_blue_l = ink_stroke(d_in_l - off_blue_l, brush_wl * 1.10, aa) * taper_l * break_l;
  let r1_mag_l  = ink_stroke(d_in_l - off_mag_l,  brush_wl * 0.66, aa) * taper_l * break_l;

  glow = glow + c_indigo  * (r1_blue_u * 0.86 + r1_blue_l * 0.64) * pulse_u * scale_l;
  glow = glow + mix(c_violet, c_magenta, 0.55) * (r1_mag_u * 0.54 + r1_mag_l * 0.38) * pulse_u * scale_l;
  bloom_w = bloom_w + (r1_blue_u + r1_blue_l + r1_mag_u * 0.6 + r1_mag_l * 0.45) * 0.30 * scale_l;

  // --- Broken sweeping dry-brush halo / winged crescent (NOT a rigid concentric wireframe loop!) ---
  let arc_u = lid.wing_y_up + 0.095 * (0.35 + 0.65 * safe_pow(clamp(1.0 - x * x * 0.65, 0.0, 1.0), 0.75))
            + 0.048 * (b_n1 - 0.45) + 0.024 * sin(x * 2.4 + seed * 1.9);
  let arc_l = lid.wing_y_lo - 0.092 * (0.30 + 0.70 * safe_pow(clamp(1.0 - x * x * 0.72, 0.0, 1.0), 0.85))
            - 0.042 * (b_n2 - 0.45);
  let halo_u_mask = smoothstep(wing_len * 0.96, 0.52, abs(x)) * smoothstep(-0.55, 0.55, x * wing_dir + 0.25)
                  * smoothstep(0.32, 0.76, b_n1);
  let halo_l_mask = smoothstep(mix(0.88, 1.24, outer_mix), 0.38, abs(x)) * smoothstep(0.40, 0.82, bm_fbm4(vec2<f32>(x * 2.5 - seed, 6.2)));
  let rib2_u = ink_stroke(q.y - arc_u, brush_w * 1.85, aa * 2.2) * halo_u_mask;
  let rib2_l = ink_stroke(q.y - arc_l, brush_wl * 1.65, aa * 2.0) * halo_l_mask;

  glow = glow + mix(c_indigo, c_violet, 0.35 + 0.40 * b_n2) * (rib2_u * 0.48 + rib2_l * 0.34) * scale_l;
  bloom_w = bloom_w + (rib2_u + rib2_l) * 0.16 * scale_l;

  // --- Wispy curved multi-tuft painted lashes (varied overlapping arcs, zero straight spokes!) ---
  if (!is_deep) {
    let dy_u = q.y - lid.wing_y_up;
    if (dy_u > 0.0 && dy_u < 0.48 && abs(x) < 1.56) {
      let curve_u = dy_u * dy_u * (1.85 * wing_dir + 0.65 * sign(x)) + dy_u * (0.72 * wing_dir + 0.32 * x + 0.14 * sin(t * BM_PI + seed));
      // Layer A: broader curved sweeping outer plumes
      let l_uA = (x - curve_u) * 4.9 + seed * 3.7 + 0.18 * (b_n1 - 0.5);
      let cA = floor(l_uA);
      let fA = fract(l_uA) - 0.5;
      let kA = step(0.32, hash11(cA * 1.9 + seed * 5.3));
      let lenA = 0.14 + 0.28 * hash11(cA * 3.1 + seed) * (0.40 + 0.60 * outer_mix);
      let pA = clamp(dy_u / max(lenA, 0.06), 0.0, 1.0);
      let wA = (1.0 - pA) * 0.135 + 0.014;
      let plumeA = kA * (1.0 - smoothstep(wA * 0.18, wA * 1.15, abs(fA)))
                 * smoothstep(0.0, 0.04, dy_u) * (1.0 - smoothstep(0.35, 1.0, pA))
                 * smoothstep(1.48, 0.42, abs(x)) * smoothstep(0.14, 0.65, outer_mix + 0.30);
      // Layer B: finer crossed wisps tucked inside tufts
      let l_uB = (x - curve_u * 1.18) * 7.8 - seed * 2.4;
      let cB = floor(l_uB);
      let fB = fract(l_uB) - 0.5;
      let kB = step(0.46, hash11(cB * 2.7 - seed * 1.7));
      let lenB = 0.10 + 0.19 * hash11(cB * 4.3 + seed * 2.9);
      let pB = clamp(dy_u / max(lenB, 0.05), 0.0, 1.0);
      let wB = (1.0 - pB) * 0.11 + 0.012;
      let plumeB = kB * (1.0 - smoothstep(wB * 0.20, wB * 1.15, abs(fB)))
                 * smoothstep(0.0, 0.03, dy_u) * (1.0 - smoothstep(0.38, 1.0, pB))
                 * smoothstep(1.36, 0.38, abs(x));
      let lash_u = clamp(plumeA * 0.85 + plumeB * 0.62, 0.0, 1.0);
      let lash_col = mix(mix(c_berry, c_magenta, 0.5), c_indigo, clamp(pA * 0.82 + 0.18, 0.0, 1.0));
      glow = glow + lash_col * (lash_u * 0.58 * scale_l);
      bloom_w = bloom_w + lash_u * 0.22 * scale_l;
    }

    let dy_l = lid.wing_y_lo - q.y;
    if (dy_l > 0.0 && dy_l < 0.32 && abs(x) < 1.24) {
      let curve_l = dy_l * dy_l * (1.55 * wing_dir + 0.45 * sign(x)) + dy_l * (0.58 * wing_dir + 0.24 * x);
      let l_coord = (x - curve_l) * 5.9 - seed * 2.1 + 0.16 * (b_n2 - 0.5);
      let cell = floor(l_coord);
      let frac_c = fract(l_coord) - 0.5;
      let keep = step(0.44, hash11(cell * 2.3 - seed * 4.1));
      let lash_len = 0.08 + 0.18 * hash11(cell * 4.7 + seed * 2.1);
      let prog = clamp(dy_l / max(lash_len, 0.05), 0.0, 1.0);
      let w_lash = (1.0 - prog) * 0.11 + 0.014;
      let lash = keep * (1.0 - smoothstep(w_lash * 0.20, w_lash * 1.15, abs(frac_c)))
               * smoothstep(0.0, 0.032, dy_l) * (1.0 - smoothstep(0.32, 1.0, prog))
               * smoothstep(1.10, 0.24, abs(x));
      let lash_col = mix(c_violet, c_indigo, prog * 0.85);
      glow = glow + lash_col * (lash * 0.44 * scale_l);
      bloom_w = bloom_w + lash * 0.16 * scale_l;
    }
  }

  // --- Restrained selective bloom mask strictly on iris core fire & subtle glint (ZERO inside pupil!) ---
  let eye_mask = 1.0 - smoothstep(-aa, aa, lid.sd_eye);
  if (eye_mask > 0.001) {
    let rel = q - anim.gaze_local;
    let r_i = length(rel);
    let rn = r_i / max(iris_r, 1e-4);
    let pupil_clear = smoothstep(anim.pupil_r * 1.04, anim.pupil_r * 1.28, r_i);
    let iris_glow_band = exp(-((rn - 0.50) * (rn - 0.50)) * 18.0) * smoothstep(0.92, 0.68, rn) * pupil_clear;
    let limbal_bloom = exp(-((rn - 0.915) * (rn - 0.915)) / 0.00095);

    let g_uv = (rel / max(iris_r, 0.05)) - vec2<f32>(-0.56, 0.44);
    let g_rot = rot2(g_uv, 0.72);
    let sp_tiny = smoothstep(0.28, 0.78, exp(-(g_rot.x * g_rot.x * 24.0 + g_rot.y * g_rot.y * 165.0)));

    bloom_w = bloom_w + (iris_glow_band * 0.28 + limbal_bloom * 0.24 + sp_tiny * 0.62) * eye_mask * scale_l;
  }

  // Crisp shimmering tear-seam flash + downward-sweeping shadow lash fringe when blinking shut!
  let seam_y = 0.5 * (lid.upper + lid.lower);
  let seam_flash = smoothstep(0.68, 0.96, anim.blink_amt) * smoothstep(1.04, 0.72, abs(x))
                 * exp(-((q.y - seam_y) * (q.y - seam_y)) / 0.00042);
  let blink_dy = seam_y - q.y;
  let b_curl = blink_dy * blink_dy * 1.2 * wing_dir + blink_dy * (0.60 * wing_dir + 0.28 * x);
  let b_cell = floor((x - b_curl) * 6.2 + seed * 3.1);
  let b_frac = fract((x - b_curl) * 6.2 + seed * 3.1) - 0.5;
  let b_keep = step(0.32, hash11(b_cell * 2.1 + seed));
  let b_prog = clamp(blink_dy / 0.24, 0.0, 1.0);
  let b_lash = smoothstep(0.45, 0.88, anim.blink_amt) * b_keep
             * step(0.0, blink_dy) * (1.0 - smoothstep(0.35, 1.0, b_prog))
             * (1.0 - smoothstep(0.02, 0.12 * (1.0 - b_prog) + 0.02, abs(b_frac)))
             * smoothstep(1.08, 0.35, abs(x));
  glow = glow + mix(c_magenta, c_indigo, 0.48) * (seam_flash * 0.95 * scale_l);
  glow = glow + mix(c_berry, c_indigo, 0.62) * (b_lash * 0.70 * scale_l);
  bloom_w = bloom_w + (seam_flash * 0.58 + b_lash * 0.26) * scale_l;

  // Softly melt outermost quad margins into darkness so strokes never feel cut off.
  let edge_melt = smoothstep(1.74, 1.22, abs(q.x)) * smoothstep(1.32, 0.85, abs(q.y));
  return vec4<f32>(glow * edge_melt, clamp(bloom_w * edge_melt, 0.0, 1.0));
}

// ---------------------------------------------------------------------------
// Pass 5 — Gossamer Foreground Dust Motes & Drifting Silk Wisps
// ---------------------------------------------------------------------------

@fragment
fn fs_wisp(in: WispVsOut) -> @location(0) vec4<f32> {
  let d = length(in.q);
  let core = exp(-d * d * select(9.5, 5.2, in.alpha_h.z > 0.5)) * (1.0 - smoothstep(0.70, 1.0, d));
  let h = in.alpha_h.y;
  let col_a = vec3<f32>(0.08, 0.10, 1.85); // electric indigo
  let col_b = vec3<f32>(1.15, 0.02, 1.15); // plum-magenta
  let col_c = vec3<f32>(1.85, 1.35, 2.35); // silvery lavender
  let col = mix(mix(col_a, col_b, smoothstep(0.1, 0.7, h)), col_c, smoothstep(0.75, 0.98, h));
  let amt = core * in.alpha_h.x;
  return vec4<f32>(col * amt, clamp(amt * 0.48, 0.0, 0.5));
}

// ---------------------------------------------------------------------------
// Pass 6 — Foreground Smoky Indigo-Violet Veil Wisps (curls over outer edges/corners
// so eyes physically emerge from dark silk shadow rather than floating cleanly on top!)
// ---------------------------------------------------------------------------

@fragment
fn fs_veil_over(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);
  let wt = t * BM_PI;
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5) * 3.1;

  let flow = vec2<f32>(-t * 0.068 + sin(wt) * 0.065, t * 0.044 + cos(wt) * 0.052);
  let w = vec2<f32>(
    bm_fbm4(p * 0.85 + flow + vec2<f32>(3.2, -1.9)),
    bm_fbm4(p * 0.85 - flow * 0.7 + vec2<f32>(-2.4, 5.7))
  );
  let tendril = ridge_fbm(p * 1.45 + (w - vec2<f32>(0.5)) * 1.8 + flow * 0.5);
  let cloud = bm_fbm4(p * 1.05 + (w - vec2<f32>(0.5)) * 1.35 - flow * 0.4);

  // Sparse curling dark silk ribbons that tuck hero corners back into shadow while leaving irises clear.
  let ribbon = smoothstep(0.62, 0.96, tendril) * smoothstep(0.36, 0.78, cloud);
  let shadow_pocket = smoothstep(0.56, 0.92, cloud) * 0.34;
  let edge_boost = 0.55 + 0.65 * smoothstep(0.18, 0.66, length((in.uv - vec2<f32>(0.5)) * vec2<f32>(0.92, 1.0)));

  let col_shadow = vec3<f32>(0.004, 0.003, 0.045);
  let col_wisp   = vec3<f32>(0.058, 0.022, 0.310);
  let col_plume  = vec3<f32>(0.145, 0.008, 0.240);
  let col = mix(col_shadow, mix(col_wisp, col_plume, smoothstep(0.45, 0.85, w.x)), ribbon);
  let alpha = clamp((shadow_pocket + ribbon * 0.46) * edge_boost, 0.0, 0.56);
  // Premultiplied dark smoke; zero bloom so mist deepens contrast cleanly!
  return vec4<f32>(col * alpha, alpha * 0.04);
}
