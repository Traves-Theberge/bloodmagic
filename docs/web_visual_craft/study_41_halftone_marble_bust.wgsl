// SPDX-License-Identifier: MIT
// Study 41 — Halftone Marble Bust (3D raymarched classical baroque sculpture + crisp scanline halftone + MRT bloom mask).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (motion), p1 (row density), p2 (chiaroscuro elevation), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var bust_tex: texture_2d<f32>;
@group(0) @binding(2) var bust_samp: sampler;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct MrtOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: vec4<f32>,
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

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn sd_ellipsoid(p: vec3<f32>, r: vec3<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn sd_round_cone(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, r1: f32, r2: f32) -> f32 {
  let ba = b - a;
  let l2 = dot(ba, ba);
  let rr = r1 - r2;
  let a2 = l2 - rr * rr;
  let il2 = 1.0 / max(l2, 1e-6);
  let pa = p - a;
  let y = dot(pa, ba);
  let z = y - l2;
  let x = pa * l2 - ba * y;
  let x2 = dot(x, x);
  let y2 = y * y * l2;
  let z2 = z * z * l2;
  let k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) {
    return sqrt(x2 + z2) * il2 - r2;
  }
  if (sign(y) * a2 * y2 < k) {
    return sqrt(x2 + y2) * il2 - r1;
  }
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

fn sd_capsule(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, r: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

fn sd_torus(p: vec3<f32>, major: f32, minor: f32) -> f32 {
  let q = vec2<f32>(length(p.xz) - major, p.y);
  return length(q) - minor;
}

struct HitInfo {
  d: f32,
  mat: f32, // 0=face/neck marble, 1=hair marble, 2=drapery marble, 3=pedestal
};

fn head_local(p: vec3<f32>, time_phase: f32) -> vec3<f32> {
  // Subtle monumental contrapposto tilt with serene classical poise.
  var q = p - vec3<f32>(0.015, 0.082, -0.02);
  let pitch = 0.068 + 0.010 * sin(time_phase);
  let yaw = 0.022 + 0.018 * sin(time_phase);
  let roll = -0.010;
  let qxy = rot2(q.xy, roll);
  q.x = qxy.x; q.y = qxy.y;
  let qxz = rot2(q.xz, yaw);
  q.x = qxz.x; q.z = qxz.y;
  let qyz = rot2(q.yz, pitch);
  q.y = qyz.x; q.z = qyz.y;
  return q;
}

fn map_face(q: vec3<f32>) -> f32 {
  let sq = vec3<f32>(abs(q.x), q.y, q.z);

  // Youthful slender oval cranium & face taper.
  let cranium = sd_ellipsoid(q - vec3<f32>(0.0, 0.365, -0.045), vec3<f32>(0.172, 0.242, 0.215));
  let face_oval = sd_round_cone(
    q,
    vec3<f32>(0.0, 0.345, 0.042),
    vec3<f32>(0.0, 0.010, 0.132),
    0.150,
    0.072
  );
  var d = smin(cranium, face_oval, 0.072);

  // Smooth triangular domed forehead plane catching top-key chiaroscuro light.
  let forehead = sd_ellipsoid(q - vec3<f32>(0.0, 0.415, 0.128), vec3<f32>(0.126, 0.118, 0.106));
  d = smin(d, forehead, 0.056);

  // Gentle classical cheekbones smoothly rounding into shadow dot-fields.
  let cheek = sd_ellipsoid(sq - vec3<f32>(0.088, 0.195, 0.128), vec3<f32>(0.062, 0.062, 0.072));
  d = smin(d, cheek, 0.055);
  let jaw = sd_capsule(sq, vec3<f32>(0.104, 0.145, 0.040), vec3<f32>(0.022, -0.015, 0.165), 0.044);
  d = smin(d, jaw, 0.050);

  // Sculpted gentle brow arch overhanging deep dark orbital cavities.
  let brow = sd_capsule(sq, vec3<f32>(0.008, 0.326, 0.204), vec3<f32>(0.120, 0.336, 0.148), 0.028);
  d = smin(d, brow, 0.026);

  // Graceful triangular classical nasal bridge (narrow glabella widening toward tip + alae).
  let nose_bridge = sd_round_cone(
    q,
    vec3<f32>(0.0, 0.332, 0.198),
    vec3<f32>(0.0, 0.160, 0.285),
    0.014,
    0.032
  );
  let nose_side = sd_ellipsoid(sq - vec3<f32>(0.054, 0.252, 0.232), vec3<f32>(0.036, 0.090, 0.044));
  d = smin(d, nose_bridge, 0.018);
  d = smax(d, -nose_side, 0.018);

  let nose_tip = sd_ellipsoid(q - vec3<f32>(0.0, 0.158, 0.278), vec3<f32>(0.032, 0.026, 0.032));
  let alae = sd_ellipsoid(sq - vec3<f32>(0.029, 0.150, 0.244), vec3<f32>(0.019, 0.017, 0.023));
  d = smin(d, smin(nose_tip, alae, 0.015), 0.014);

  // Deep haunting orbital eye hollows.
  var eye_p = sq - vec3<f32>(0.082, 0.258, 0.198);
  let eye_r = rot2(eye_p.xy, -0.10);
  eye_p.x = eye_r.x; eye_p.y = eye_r.y;
  let socket = sd_ellipsoid(eye_p, vec3<f32>(0.056, 0.046, 0.088));
  d = smax(d, -socket, 0.018);
  let eyeball = sd_ellipsoid(sq - vec3<f32>(0.078, 0.256, 0.120), vec3<f32>(0.038, 0.036, 0.038));
  d = min(d, eyeball);

  // Shadow pocket below septum + tiny nostril hollows.
  let under_nose = sd_ellipsoid(q - vec3<f32>(0.0, 0.129, 0.256), vec3<f32>(0.032, 0.013, 0.030));
  d = smax(d, -under_nose, 0.009);
  let nostril = sd_ellipsoid(sq - vec3<f32>(0.017, 0.137, 0.252), vec3<f32>(0.007, 0.006, 0.011));
  d = smax(d, -nostril, 0.005);

  // Delicate protruding cupid-bow parted lips catching crisp twin glint.
  let muzzle = sd_ellipsoid(q - vec3<f32>(0.0, 0.082, 0.192), vec3<f32>(0.056, 0.050, 0.060));
  d = smin(d, muzzle, 0.032);
  let philtrum = sd_ellipsoid(q - vec3<f32>(0.0, 0.114, 0.242), vec3<f32>(0.007, 0.014, 0.010));
  d = smax(d, -philtrum, 0.005);

  let up_lip = sd_capsule(sq, vec3<f32>(0.004, 0.092, 0.246), vec3<f32>(0.028, 0.082, 0.226), 0.012);
  let lo_lip = sd_capsule(sq, vec3<f32>(0.0, 0.066, 0.244), vec3<f32>(0.023, 0.069, 0.225), 0.014);
  d = smin(d, up_lip, 0.010);
  d = smin(d, lo_lip, 0.011);
  let mouth_part = sd_capsule(sq, vec3<f32>(0.0, 0.079, 0.254), vec3<f32>(0.030, 0.076, 0.232), 0.0045);
  d = smax(d, -mouth_part, 0.004);

  let under_lip = sd_ellipsoid(q - vec3<f32>(0.0, 0.044, 0.234), vec3<f32>(0.026, 0.011, 0.018));
  d = smax(d, -under_lip, 0.008);

  // Soft youthful rounded chin.
  let chin = sd_ellipsoid(q - vec3<f32>(0.0, -0.010, 0.186), vec3<f32>(0.038, 0.036, 0.044));
  d = smin(d, chin, 0.026);
  return d;
}

fn map_hair(q: vec3<f32>) -> f32 {
  // Rounded baroque hair dome with clear horizontal crown-to-forehead framing arch.
  let dome = sd_ellipsoid(q - vec3<f32>(0.006, 0.432, -0.058), vec3<f32>(0.228, 0.222, 0.228));

  // Center-parted brow framing locks curving diagonally over forehead temples (creates the signature hair/forehead break!).
  let frame_l = sd_capsule(q, vec3<f32>(-0.022, 0.515, 0.145), vec3<f32>(-0.185, 0.355, 0.065), 0.048);
  let frame_r = sd_capsule(q, vec3<f32>(0.032, 0.515, 0.145), vec3<f32>(0.195, 0.365, 0.065), 0.050);

  // Continuous left & right wavy side curtains curving smoothly down beside neck (zero detached blobs!).
  let cur_l1 = sd_round_cone(
    q,
    vec3<f32>(-0.115, 0.465, -0.025),
    vec3<f32>(-0.228, 0.215, -0.035),
    0.105,
    0.088
  );
  let cur_l2 = sd_round_cone(
    q,
    vec3<f32>(-0.212, 0.235, -0.032),
    vec3<f32>(-0.222, 0.015, -0.065),
    0.082,
    0.068
  );
  let wisp_l = sd_capsule(q, vec3<f32>(-0.210, 0.235, -0.015), vec3<f32>(-0.312, 0.165, -0.010), 0.028);

  let cur_r1 = sd_round_cone(
    q,
    vec3<f32>(0.115, 0.470, -0.025),
    vec3<f32>(0.242, 0.235, -0.032),
    0.114,
    0.104
  );
  let cur_r2 = sd_round_cone(
    q,
    vec3<f32>(0.238, 0.245, -0.032),
    vec3<f32>(0.242, -0.015, -0.056),
    0.102,
    0.082
  );
  let puff_r = sd_capsule(q, vec3<f32>(0.212, 0.355, -0.010), vec3<f32>(0.325, 0.295, -0.028), 0.050);
  // Subtle lower-right shoulder-grazing lock merged smoothly into cur_r2 (no detached gap).
  let curl_r = sd_capsule(q, vec3<f32>(0.215, 0.145, -0.038), vec3<f32>(0.258, -0.020, -0.036), 0.046);

  var h = smin(dome, smin(frame_l, frame_r, 0.032), 0.042);
  h = smin(h, smin(cur_l1, cur_l2, 0.055), 0.052);
  h = smin(h, wisp_l, 0.034);
  h = smin(h, smin(cur_r1, cur_r2, 0.072), 0.062);
  h = smin(h, smin(puff_r, curl_r, 0.072), 0.060);

  // Crisp arched parting opening revealing triangular forehead & eyes cleanly.
  let arch_top = sd_round_cone(
    q,
    vec3<f32>(0.0, 0.488, 0.200),
    vec3<f32>(0.0, 0.165, 0.180),
    0.022,
    0.162
  );
  let face_clear = sd_ellipsoid(q - vec3<f32>(0.0, 0.095, 0.155), vec3<f32>(0.148, 0.235, 0.185));
  h = smax(h, -smin(arch_top, face_clear, 0.038), 0.026);

  // Crisp parting shadow groove curving horizontally across lower hairline dome.
  let part_band = sd_capsule(
    vec3<f32>(abs(q.x), q.y, q.z),
    vec3<f32>(0.0, 0.500, 0.185),
    vec3<f32>(0.18, 0.390, 0.115),
    0.022
  );
  h = smax(h, -part_band, 0.015);

  // Flowing sculpted baroque marble wave channels.
  let side_env = smoothstep(0.56, 0.32, q.y);
  let ang = atan2(q.y - 0.16, q.x * 1.1);
  let wave1 = sin(q.y * 30.0 + sin(q.x * 12.0 + q.z * 7.0) * 1.5 + ang * 3.0);
  let wave2 = sin(q.x * 40.0 - q.y * 16.0 + q.z * 14.0);
  let n_hair = bm_vnoise3(q * vec3<f32>(12.0, 8.5, 12.0) + vec3<f32>(1.7, 3.1, 2.3));
  let disp = (0.016 * wave1 + 0.009 * wave2 + 0.012 * (n_hair - 0.5)) * (0.30 + 0.70 * side_env);
  return h + disp;
}

fn map_neck_drapery(p: vec3<f32>) -> vec2<f32> {
  let sp = vec3<f32>(abs(p.x - 0.015), p.y, p.z);

  // Slender classical neck framed by visible vertical sternocleidomastoid tendons.
  var neck = sd_round_cone(
    p,
    vec3<f32>(0.015, 0.11, -0.032),
    vec3<f32>(0.015, -0.305, -0.056),
    0.090,
    0.118
  );
  let scm = sd_capsule(
    sp,
    vec3<f32>(0.088, 0.090, -0.010),
    vec3<f32>(0.036, -0.265, 0.042),
    0.020
  );
  neck = smin(neck, scm, 0.030);
  let throat_scoop = sd_ellipsoid(p - vec3<f32>(0.015, -0.23, 0.088), vec3<f32>(0.052, 0.068, 0.038));
  neck = smax(neck, -throat_scoop, 0.032);

  // Broad classical torso with rich rounded lower drapery belly.
  let chest_core = sd_ellipsoid(p - vec3<f32>(0.01, -0.505, -0.065), vec3<f32>(0.65, 0.36, 0.26));
  // Angular upper-left shoulder mantle crest sloping sharply down-left.
  let sh_left = sd_round_cone(
    p,
    vec3<f32>(-0.245, -0.172, -0.025),
    vec3<f32>(-0.625, -0.465, -0.035),
    0.125,
    0.110
  );
  // Broad right shoulder sloping smoothly downward.
  let sh_right = sd_round_cone(
    p,
    vec3<f32>(0.195, -0.228, -0.055),
    vec3<f32>(0.625, -0.380, -0.035),
    0.128,
    0.128
  );
  var body = smin(chest_core, smin(sh_left, sh_right, 0.090), 0.085);

  // Hollowed dark upper chest basin beneath neck (iconic baroque chiaroscuro triangle).
  let chest_basin = sd_ellipsoid(p - vec3<f32>(0.060, -0.258, 0.145), vec3<f32>(0.275, 0.175, 0.180));
  body = smax(body, -chest_basin, 0.052);

  // Sweeping catenary cloak sling ridges across lower chest.
  let dx = p.x - 0.14;
  let sling_curve = -0.510 + 0.70 * dx * dx;
  let d_sling = p.y - sling_curve;
  let front_mask = smoothstep(-0.08, 0.11, p.z);
  let sling_env = exp(-bm_sq((d_sling + 0.04) / 0.22)) * front_mask;

  // Primary blazing catenary roll + secondary lower concentric drapery folds.
  let main_roll = sd_capsule(
    vec3<f32>(p.x, d_sling, p.z),
    vec3<f32>(-0.34, 0.0, 0.160),
    vec3<f32>(0.59, 0.025, 0.148),
    0.056
  );
  let sub_roll = sd_capsule(
    vec3<f32>(p.x, d_sling + 0.088, p.z),
    vec3<f32>(-0.26, 0.0, 0.132),
    vec3<f32>(0.48, 0.015, 0.120),
    0.046
  );
  body = smin(body, smin(main_roll, sub_roll, 0.036), 0.044);

  // Upper-left diagonal mantle collar crest sloping from (-0.29, -0.17) down-left.
  let collar_curve = -0.24 - 0.56 * (p.x + 0.30);
  let d_col = p.y - collar_curve;
  let col_env = smoothstep(0.08, -0.18, p.x) * exp(-bm_sq(d_col / 0.145)) * front_mask;
  let mantle_wave = 0.028 * sin(d_col * 38.0 + p.x * 9.0) * col_env;

  // Rich multi-fold catenary drapery grooves & crisp upper shadow undercut.
  let fold_wave = 0.028 * sin(d_sling * 48.0 + 0.35 * sin(p.x * 5.0))
                + 0.014 * sin(d_sling * 92.0 - 0.6);
  let upper_trough = -0.054 * exp(-bm_sq((d_sling - 0.105) / 0.052)) * smoothstep(-0.36, 0.02, p.x);

  // Lower-left gathered vertical/diagonal pleats falling cleanly toward pedestal.
  let pleat_mask = smoothstep(0.06, -0.18, p.x) * smoothstep(-0.32, -0.50, p.y) * front_mask;
  let pleats = 0.024 * sin((p.x + (p.y + 0.55) * 0.40) * 44.0) * pleat_mask;

  body = body + (fold_wave * sling_env + upper_trough * front_mask + mantle_wave + pleats);

  // Scalloped baroque museum truncation framing bust weight nicely down to pedestal waist.
  let cut_main = sd_ellipsoid(
    vec3<f32>(p.x - 0.02, p.y + 0.34, p.z + 0.06),
    vec3<f32>(0.68, 0.43, 0.46)
  );
  let cut_left = (p.y + 0.72) + max(0.0, (-0.18 - p.x)) * 0.40;
  let cut_right = (p.y + 0.74) + max(0.0, (p.x - 0.24)) * 0.56;
  body = smax(body, cut_main, 0.062);
  body = smax(body, -cut_left, 0.045);
  body = smax(body, -cut_right, 0.055);
  body = smax(body, abs(p.z + 0.04) - 0.34, 0.05);

  let merged = smin(neck, body, 0.042);
  if (neck < body) {
    return vec2<f32>(merged, 0.0);
  }
  return vec2<f32>(merged, 2.0);
}

fn map_pedestal(p: vec3<f32>) -> f32 {
  let q = p - vec3<f32>(0.015, 0.0, -0.048);
  // Continuous slender waisted classical socle column connecting smoothly to foot ring.
  let y_rel = q.y + 0.775;
  let stem_r = 0.078 + 0.62 * y_rel * y_rel * 9.5;
  let cyl = length(q.xz) - min(stem_r, 0.215);
  let stem = max(cyl, abs(q.y + 0.760) - 0.155);

  let lip_p = vec3<f32>(q.x, (q.y + 0.878) * 1.65, q.z);
  let foot_ring = sd_torus(lip_p, 0.160, 0.046);
  let foot_cap = max(length(q.xz) - 0.198, abs(q.y + 0.892) - 0.022);
  return smin(stem, min(foot_ring, foot_cap), 0.024);
}

fn map_bust(p: vec3<f32>, time_phase: f32) -> HitInfo {
  let q = head_local(p, time_phase);
  let d_face = map_face(q);
  let d_hair = map_hair(q);
  let nd = map_neck_drapery(p);
  let d_ped = map_pedestal(p);

  var res = HitInfo(d_face, 0.0);
  if (d_hair < res.d) {
    res = HitInfo(d_hair, 1.0);
  }
  if (nd.x < res.d) {
    res = HitInfo(nd.x, nd.y);
  }
  let d_bp = smin(res.d, d_ped, 0.024);
  if (d_ped < res.d) {
    res = HitInfo(d_bp, 3.0);
  } else {
    res.d = d_bp;
  }
  return res;
}

fn map_dist(p: vec3<f32>, time_phase: f32) -> f32 {
  return map_bust(p, time_phase).d;
}

fn calc_normal(p: vec3<f32>, time_phase: f32) -> vec3<f32> {
  let e = 0.0026;
  let dirs = bm_tetra_dirs();
  var n = vec3<f32>(0.0);
  for (var i = 0; i < 4; i = i + 1) {
    n = n + dirs[i] * map_dist(p + dirs[i] * e, time_phase);
  }
  return bm_safe_norm(n);
}

fn calc_shadow(ro: vec3<f32>, rd: vec3<f32>, time_phase: f32) -> f32 {
  var res = 1.0;
  var t = 0.018;
  for (var i = 0; i < 18; i = i + 1) {
    let h = map_dist(ro + rd * t, time_phase);
    res = min(res, 7.0 * h / max(t, 0.001));
    t = t + clamp(h, 0.013, 0.080);
    if (res < 0.01 || t > 0.98) { break; }
  }
  return clamp(res, 0.0, 1.0);
}

fn calc_ao(p: vec3<f32>, n: vec3<f32>, time_phase: f32) -> f32 {
  var occ = 0.0;
  var sca = 1.0;
  for (var i = 1; i <= 5; i = i + 1) {
    let h = 0.014 + 0.030 * f32(i);
    let d = map_dist(p + n * h, time_phase);
    occ = occ + (h - d) * sca;
    sca = sca * 0.65;
  }
  return clamp(1.0 - 2.6 * occ, 0.0, 1.0);
}

// Pass 1: Continuous 3D raymarched marble bust chiaroscuro lighting.
@fragment
fn fs_bust(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let speed = max(u.u1.x, 0.0);
  let elev_ctrl = clamp(u.u1.z, 0.4, 1.8);
  let t = u.u0.x * speed;
  let phase = t * (BM_TAU / 4.80);

  let p_ndc = vec2<f32>((in.uv.x - 0.5) * 2.0 * aspect, (0.5 - in.uv.y) * 2.0);
  let ro = vec3<f32>(0.0, -0.02, 3.6);
  let rd = bm_safe_norm(vec3<f32>(p_ndc.x, p_ndc.y, -3.6));

  let bs_c = vec3<f32>(0.0, -0.10, -0.02);
  let oc = ro - bs_c;
  let b = dot(oc, rd);
  let c = dot(oc, oc) - 1.14 * 1.14;
  let disc = b * b - c;
  if (disc < 0.0) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }
  let sdisc = sqrt(max(disc, 0.0));
  var ray_t = max(2.45, -b - sdisc);
  let t_max = min(4.65, -b + sdisc);

  var hit = HitInfo(1e5, 0.0);
  var found = false;
  for (var i = 0; i < 88; i = i + 1) {
    let pos = ro + rd * ray_t;
    hit = map_bust(pos, phase);
    if (hit.d < 0.0015) {
      found = true;
      break;
    }
    ray_t = ray_t + hit.d * 0.88;
    if (ray_t > t_max) { break; }
  }
  if (!found) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  let pos = ro + rd * ray_t;
  let n = calc_normal(pos, phase);
  let v = -rd;

  // Dramatic museum overhead snoot key light, gently sweeping +/- 12 deg over seamless 4.8s loop.
  let az = -0.06 + 0.21 * sin(phase);
  let el = 1.00 * elev_ctrl + 0.05 * cos(phase);
  let l_key = bm_safe_norm(vec3<f32>(sin(az) * cos(el), sin(el), cos(az) * cos(el)));
  let l_front = bm_safe_norm(vec3<f32>(0.04 * sin(phase), 0.14, 0.99));
  let l_rim = bm_safe_norm(vec3<f32>(0.65, 0.45, -0.60));

  let ndl = max(dot(n, l_key), 0.0);
  let ndl_f = max(dot(n, l_front), 0.0);
  let sh = calc_shadow(pos + n * 0.006, l_key, phase);
  let ao = calc_ao(pos, n, phase);

  let vein = 0.90 + 0.10 * bm_vnoise3(pos * 14.0 + vec3<f32>(2.1, 0.8, 3.4));
  let hv = bm_safe_norm(l_key + v);
  let ndh = max(dot(n, hv), 0.0);
  let rough = select(0.32, 0.44, hit.mat > 0.5 && hit.mat < 1.5);
  let spec = pow(ndh, 2.0 / max(rough * rough, 0.05)) * 0.26;

  // Delicate grazing rim pulls curls, cheeks, and right shoulder subtly from obsidian void.
  let fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 3.0);
  let rim = fres * (0.09 + 0.12 * max(dot(n, l_rim), 0.0)) * ao;

  // Moody gallery chiaroscuro: keeps midtone dot-fields readable while rare crests blaze pure white.
  var base_lum = (ndl * (0.08 + 0.92 * sh) * 0.68 + ndl_f * 0.11 * ao + spec * sh + rim) * vein;
  let ao_sculpt = mix(ao * ao * ao, ao * ao, select(0.30, 0.58, hit.mat >= 2.0));
  var lum = base_lum * (0.11 + 0.89 * ao_sculpt);

  if (hit.mat < 0.5) {
    let q = head_local(pos, phase);
    // Deep haunting orbital cavities remain pitch-black.
    let sq_eye = abs(q.x) - 0.082;
    let ey_dist = length(vec2<f32>(sq_eye / 0.056, (q.y - 0.258) / 0.045));
    let in_socket = smoothstep(1.16, 0.54, ey_dist) * smoothstep(0.10, 0.19, q.z);
    lum = lum * (1.0 - 0.97 * in_socket);

    // Subtle soft cheek bounce so face structure reads gracefully in fine pinpoint dots.
    let cheek_falloff = exp(-bm_sq(q.x / 0.135));
    lum = lum * (0.40 + 0.60 * cheek_falloff);

    // Crisp illuminated forehead triangle, slender flared nose wedge, delicate parted lip glint, soft chin.
    let fh_mask = exp(-bm_sq(q.x / 0.088) - bm_sq((q.y - 0.405) / 0.068)) * smoothstep(0.11, 0.20, q.z);
    let nose_w = mix(0.015, 0.034, clamp((0.32 - q.y) / 0.17, 0.0, 1.0));
    let nose_mask = exp(-bm_sq(q.x / nose_w) - bm_sq((q.y - 0.228) / 0.086)) * smoothstep(0.18, 0.27, q.z);
    let lip_mask = exp(-bm_sq(q.x / 0.020) - bm_sq((q.y - 0.078) / 0.014)) * smoothstep(0.18, 0.24, q.z);
    let chin_mask = exp(-bm_sq(q.x / 0.034) - bm_sq((q.y + 0.008) / 0.022)) * smoothstep(0.14, 0.20, q.z);
    let key_mod = 0.48 + 0.52 * max(dot(n, l_key), 0.0);
    lum = lum + (0.46 * fh_mask + 0.64 * nose_mask + 0.46 * lip_mask + 0.09 * chin_mask) * key_mod * sh;

    // Gentle vertical neck presence so head connects sculpturally to chest.
    if (pos.y < -0.02) {
      let throat_shade = smoothstep(-0.02, -0.22, pos.y);
      lum = lum * mix(1.0, 0.56, throat_shade) + 0.045 * ao;
    }
  } else if (hit.mat < 1.5) {
    let q = head_local(pos, phase);
    // Narrowed bright upper crown dome arch separated from forehead by the carved hairline part shadow.
    let crown_hi = exp(-bm_sq(q.x / 0.145) - bm_sq((q.y - 0.558) / 0.072));
    let part_dip = exp(-bm_sq((q.y - (0.495 - 0.48 * abs(q.x))) / 0.034)) * smoothstep(-0.05, 0.15, q.z);
    lum = lum * (0.50 + 0.20 * smoothstep(0.12, 0.48, q.y)) * (1.0 - 0.78 * part_dip) + 0.56 * crown_hi * sh;
    let r_curl = exp(-bm_sq((q.x - 0.245) / 0.072) - bm_sq((q.y - 0.315) / 0.048));
    lum = lum + 0.22 * r_curl * sh;
  } else if (hit.mat < 2.5) {
    let dx = pos.x - 0.14;
    let d_sling = pos.y - (-0.510 + 0.70 * dx * dx);
    let collar_curve = -0.24 - 0.56 * (pos.x + 0.30);
    let d_col = pos.y - collar_curve;

    // Deep velvety dark basin sweeping across upper inner & right chest directly under neck.
    let inner_chest = exp(-bm_sq((pos.x - 0.12) / 0.34) - bm_sq((pos.y + 0.27) / 0.165));
    lum = lum * (1.0 - 0.78 * inner_chest);

    // Taper right shoulder gracefully into fine shadow specks without vanishing completely.
    let r_shoulder_dim = smoothstep(0.10, 0.52, pos.x) * smoothstep(-0.56, -0.22, pos.y);
    lum = lum * (1.0 - 0.46 * r_shoulder_dim);

    // Blazing upper-left mantle crest + focused central catenary chest ridge + delicate secondary fold.
    let left_mantle = exp(-bm_sq(d_col / 0.068)) * smoothstep(-0.05, -0.32, pos.x) * smoothstep(-0.04, 0.14, pos.z);
    let sling_env_x = smoothstep(-0.32, -0.02, pos.x) * (1.0 - 0.52 * smoothstep(0.32, 0.62, pos.x));
    let sling_crest = exp(-bm_sq(d_sling / 0.032)) * sling_env_x * smoothstep(0.0, 0.14, pos.z);
    let sub_crest = exp(-bm_sq((d_sling + 0.090) / 0.032)) * smoothstep(-0.22, 0.08, pos.x) * (1.0 - smoothstep(0.30, 0.52, pos.x)) * smoothstep(-0.02, 0.12, pos.z);
    let left_pleat_lift = smoothstep(0.04, -0.24, pos.x) * smoothstep(-0.42, -0.60, pos.y) * 0.16;
    lum = lum * 0.56 + (0.62 * left_mantle + 0.70 * sling_crest + 0.28 * sub_crest + left_pleat_lift) * (0.45 + 0.55 * sh) + 0.032 * ao * smoothstep(-0.10, 0.14, pos.z);
  } else {
    // Pedestal: understated slender waisted stem + refined horizontal front torus lip.
    let lip_hi = exp(-bm_sq((pos.y + 0.865) / 0.022)) * smoothstep(-0.04, 0.12, pos.z);
    lum = lum * 0.52 + 0.44 * lip_hi + 0.042 * ao * smoothstep(-0.90, -0.68, pos.y);
    let col_edge = exp(-bm_sq((pos.x + 0.042) / 0.038)) * smoothstep(-0.86, -0.66, pos.y);
    lum = lum + 0.16 * col_edge;
  }

  // Dramatic chiaroscuro curve: dead-black void, whispered fine silver dot midtones, rare blazing bars.
  let out_lum = clamp(pow(max(lum - 0.028, 0.0), 1.24) * 0.90, 0.0, 1.30);
  let spec_hi = clamp(smoothstep(0.68, 1.05, out_lum), 0.0, 1.0);
  return vec4<f32>(out_lum, spec_hi, 1.0, clamp((0.5 - in.uv.y) * 0.5 + 0.5, 0.0, 1.0));
}

// Pass 2: Full-resolution razor-sharp horizontal scanline halftone dot-matrix screen + MRT bloom mask.
@fragment
fn fs_halftone(in: VsOut) -> MrtOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let density = clamp(u.u1.y, 0.5, 1.8);
  let speed = max(u.u1.x, 0.0);
  let phase = u.u0.x * speed * (BM_TAU / 4.80);

  let n_rows = 168.0 * density;
  let n_cols = 174.0 * density;
  let grid = vec2<f32>(in.uv.x * n_cols, in.uv.y * n_rows);
  let cell = floor(grid);
  let f = fract(grid) - vec2<f32>(0.5);
  let cell_uv = (cell + vec2<f32>(0.5)) / vec2<f32>(n_cols, n_rows);

  let s = textureSampleLevel(bust_tex, bust_samp, clamp(cell_uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
  let hit_m = s.z;
  let raw_lum = s.x * hit_m;
  let spec_hi = s.y * hit_m;

  // Delicate whisper-thin plinth scanline horizon echoing the reference's bottom rows.
  let bottom_band = exp(-bm_sq((cell_uv.y - 0.960) / 0.008));
  let side_env = smoothstep(0.36, 0.72, abs(cell_uv.x - 0.5) * 2.0) * 0.65
               + smoothstep(0.72, 0.98, cell_uv.x) * 0.42;
  let scan_wave = 0.76 + 0.24 * cos(cell_uv.x * 11.0 - phase * 2.0);
  let plinth_lum = bottom_band * side_env * scan_wave * 0.16;

  let lum = max(raw_lum, plinth_lum);

  // Clean chiaroscuro cutoff keeps eye sockets and obsidian void glass-pure 0.0.
  let vis = smoothstep(0.036, 0.072, lum);
  // Crisp restraint: fine whispered speck field across shadows/midtones, solid scanlines at peak crests!
  let t_w = clamp((lum - 0.06) / 0.70, 0.0, 1.0);
  let t_h = clamp((lum - 0.05) / 0.96, 0.0, 1.0);

  let half_w = mix(0.092, 0.54, pow(t_w, 1.06));
  // Preserves razor-crisp ~40% pitch-black horizontal gaps even across peak highlights.
  let half_h = mix(0.110, 0.300, pow(t_h, 0.96));

  let aa_x = max(n_cols / res.x * 0.58, 0.025);
  let aa_y = max(n_rows / res.y * 0.58, 0.025);
  let dx = abs(f.x) - half_w;
  let dy = abs(f.y) - half_h;
  let cov_x = 1.0 - smoothstep(-aa_x, aa_x, dx);
  let cov_y = 1.0 - smoothstep(-aa_y, aa_y, dy);
  let dot_cov = cov_x * cov_y * vis;

  // Quiet archival silver specks in shadow/midtone -> blazing pure-white scanline bars on hero crests.
  let hdr_lvl = mix(0.26, 4.4, pow(clamp(lum / 0.94, 0.0, 1.0), 1.66));
  let stone_tint = vec3<f32>(0.992, 0.992, 1.0);
  let col = stone_tint * (dot_cov * hdr_lvl);

  // Ultra-selective bloom mask strictly on brightest highlight bars.
  let bm = clamp(dot_cov * max(spec_hi, smoothstep(0.74, 1.00, lum) * 0.72), 0.0, 1.0);

  var out: MrtOut;
  out.color = vec4<f32>(col, 1.0);
  out.bloom_mask = vec4<f32>(bm, 0.0, 0.0, 1.0);
  return out;
}
