// SPDX-License-Identifier: MIT
// Study 33 — Astral Void Hand (CD-33)
// Ethereal frosted silver-ice / moonlit steel-blue volumetric cosmic-silk hand cradling a
// razor-pure pitch-black gravitational singularity sphere with bloomMask MRT isolation.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct StarData {
  pos_sz: vec4<f32>, // x, y, z, size
  col_kp: vec4<f32>, // r, g, b, kind_and_phase (floor=kind 0..3, fract=phase)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> stars: array<StarData>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: f32,
};

struct StarVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) quad: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) info: vec4<f32>, // kind, twinkle, size_px, depth_fade
};

const BH_CTR: vec2<f32> = vec2<f32>(-0.018, 0.046);
const BH_RX: f32 = 0.060;
const BH_RY: f32 = 0.042;
const BH_ANG: f32 = 0.36; // ~20.6 deg CCW tilt

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  return -smin(-a, -b, k);
}

fn sd_capsule_taper(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn sd_ellipsoid(p: vec3<f32>, r: vec3<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

// True 3D spatial ridged fBM (no unit-circle projection collapse near origin)
fn ridge_spatial(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.56;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * r * r;
    norm = norm + amp;
    q = vec3<f32>(
      q.x * 1.62 - q.y * 1.24 + 1.7,
      q.x * 1.24 + q.y * 1.62 - 0.9,
      q.z * 1.94 + 2.3
    );
    amp = amp * 0.50;
  }
  return acc / norm;
}

fn curl2_fast(p: vec2<f32>) -> vec2<f32> {
  let e = 0.04;
  let dx = bm_vnoise3(vec3<f32>(p + vec2<f32>(e, 0.0), 0.7)) - bm_vnoise3(vec3<f32>(p - vec2<f32>(e, 0.0), 0.7));
  let dy = bm_vnoise3(vec3<f32>(p + vec2<f32>(0.0, e), 0.7)) - bm_vnoise3(vec3<f32>(p - vec2<f32>(0.0, e), 0.7));
  return vec2<f32>(dy, -dx) * (1.0 / (2.0 * e));
}

fn bh_local(p2: vec2<f32>, sway: vec2<f32>) -> vec2<f32> {
  let rel = p2 - (BH_CTR + sway * 0.40);
  return rot2(-BH_ANG) * rel;
}

fn bh_norm_r(p2: vec2<f32>, sway: vec2<f32>) -> f32 {
  let q = bh_local(p2, sway);
  return length(vec2<f32>(q.x / BH_RX, q.y / BH_RY));
}

fn bh_lens_disp(p2: vec2<f32>, sway: vec2<f32>, strength: f32) -> vec2<f32> {
  let c = BH_CTR + sway * 0.40;
  let rel = p2 - c;
  let r2 = dot(rel, rel);
  let r = sqrt(max(r2, 1e-6));
  let rr = bh_norm_r(p2, sway);
  let radial = rel / r;
  let tang = vec2<f32>(-radial.y, radial.x);
  let fall = exp(-max(rr - 1.0, 0.0) * 1.65) * smoothstep(0.62, 1.04, rr);
  let push = strength * fall / (r + 0.085);
  return radial * (-push * 0.30) + tang * (push * 0.30);
}

fn hand_pose(t: f32) -> vec2<f32> {
  return vec2<f32>(sin(t * 0.42) * 0.0040, cos(t * 0.31) * 0.0050);
}

fn map_hand_parts(p_in: vec3<f32>, t: f32) -> vec4<f32> {
  let sway = hand_pose(t);
  let breathe = sin(t * 0.55) * 0.005;
  var p = p_in - vec3<f32>(sway, 0.0);

  let yaw = sin(t * 0.28) * 0.030;
  let pr = rot2(yaw) * vec2<f32>(p.x, p.z);
  p.x = pr.x;
  p.z = pr.y;

  // Gently sculpted cupped palm matching reference silhouette
  let palm_core = sd_ellipsoid(p - vec3<f32>(-0.015, 0.010, -0.072), vec3<f32>(0.150, 0.176, 0.052));
  let hypo_a = sd_capsule_taper(p, vec3<f32>(-0.118, -0.175, -0.028), vec3<f32>(-0.188, -0.034, -0.024), 0.045, 0.056);
  let hypo_b = sd_capsule_taper(p, vec3<f32>(-0.188, -0.034, -0.024), vec3<f32>(-0.205, 0.058, -0.036), 0.054, 0.044);
  let hypo = smin(hypo_a, hypo_b, 0.044);

  let thenar_a = sd_capsule_taper(p, vec3<f32>(0.046, -0.170, -0.016), vec3<f32>(0.122, -0.058, 0.008), 0.054, 0.068);
  let thenar_b = sd_capsule_taper(p, vec3<f32>(0.122, -0.058, 0.008), vec3<f32>(0.130, 0.074, 0.012), 0.066, 0.050);
  let thenar = smin(thenar_a, thenar_b, 0.048);

  let knuckle_a = sd_capsule_taper(p, vec3<f32>(-0.194, 0.068, -0.046), vec3<f32>(-0.098, 0.142, -0.042), 0.042, 0.050);
  let knuckle_b = sd_capsule_taper(p, vec3<f32>(-0.098, 0.142, -0.042), vec3<f32>(0.002, 0.130, -0.038), 0.050, 0.044);
  let palm_heel = sd_capsule_taper(p, vec3<f32>(-0.078, -0.200, -0.038), vec3<f32>(0.044, -0.172, -0.034), 0.052, 0.058);

  var palm = smin(palm_core, hypo, 0.048);
  palm = smin(palm, thenar, 0.052);
  palm = smin(palm, smin(knuckle_a, knuckle_b, 0.040), 0.046);
  palm = smin(palm, palm_heel, 0.050);

  let qbh = rot2(-BH_ANG) * (p.xy - BH_CTR);
  let bowl = sd_ellipsoid(vec3<f32>(qbh.x, qbh.y, p.z - 0.025), vec3<f32>(0.095, 0.070, 0.085));
  palm = smax(palm, -bowl, 0.048);

  let thenar_cup = sd_ellipsoid(p - vec3<f32>(0.088, -0.054, 0.062), vec3<f32>(0.054, 0.062, 0.058));
  palm = smax(palm, -thenar_cup * 0.72, 0.038);

  let w_l = sd_capsule_taper(p, vec3<f32>(-0.098, -0.198, -0.042), vec3<f32>(0.078, -0.545, -0.088), 0.042, 0.066);
  let w_m = sd_capsule_taper(p, vec3<f32>(-0.004, -0.208, -0.050), vec3<f32>(0.228, -0.560, -0.092), 0.060, 0.110);
  let w_r = sd_capsule_taper(p, vec3<f32>(0.072, -0.172, -0.038), vec3<f32>(0.382, -0.540, -0.080), 0.048, 0.102);
  let wrist = smin(smin(w_l, w_m, 0.050), w_r, 0.052);

  let c0 = breathe * 1.1;
  // Pinky
  let p_mcp = vec3<f32>(-0.206, 0.054, -0.046);
  let p_pip = vec3<f32>(-0.244, 0.130, 0.012 + c0);
  let p_dip = vec3<f32>(-0.226, 0.150, 0.070 + c0);
  let p_tip = vec3<f32>(-0.200, 0.142, 0.102 + c0);
  let pinky = smin(
    smin(sd_capsule_taper(p, p_mcp, p_pip, 0.032, 0.028), sd_capsule_taper(p, p_pip, p_dip, 0.028, 0.026), 0.018),
    sd_capsule_taper(p, p_dip, p_tip, 0.027, 0.028),
    0.016
  );
  let pinky_tip = sd_capsule_taper(p, p_dip, p_tip, 0.026, 0.029);

  // Ring
  let r_mcp = vec3<f32>(-0.160, 0.112, -0.048);
  let r_pip = vec3<f32>(-0.194, 0.224, 0.008 + c0 * 0.9);
  let r_dip = vec3<f32>(-0.178, 0.254, 0.064 + c0 * 0.9);
  let r_tip = vec3<f32>(-0.154, 0.244, 0.098 + c0 * 0.9);
  let ring = smin(
    smin(sd_capsule_taper(p, r_mcp, r_pip, 0.035, 0.031), sd_capsule_taper(p, r_pip, r_dip, 0.031, 0.029), 0.020),
    sd_capsule_taper(p, r_dip, r_tip, 0.030, 0.031),
    0.017
  );
  let ring_tip = sd_capsule_taper(p, r_dip, r_tip, 0.029, 0.032);

  // Middle
  let m_mcp = vec3<f32>(-0.098, 0.142, -0.050);
  let m_pip = vec3<f32>(-0.130, 0.282, 0.004 + c0 * 0.7);
  let m_dip = vec3<f32>(-0.124, 0.340, 0.056 + c0 * 0.7);
  let m_tip = vec3<f32>(-0.112, 0.346, 0.090 + c0 * 0.7);
  let middle = smin(
    smin(sd_capsule_taper(p, m_mcp, m_pip, 0.037, 0.033), sd_capsule_taper(p, m_pip, m_dip, 0.033, 0.030), 0.020),
    sd_capsule_taper(p, m_dip, m_tip, 0.031, 0.032),
    0.018
  );
  let middle_tip = sd_capsule_taper(p, m_dip, m_tip, 0.030, 0.033);

  // Index
  let i_mcp = vec3<f32>(-0.018, 0.132, -0.048);
  let i_pip = vec3<f32>(-0.022, 0.266, 0.006 + c0 * 0.8);
  let i_dip = vec3<f32>(-0.024, 0.330, 0.058 + c0 * 0.8);
  let i_tip = vec3<f32>(-0.030, 0.338, 0.092 + c0 * 0.8);
  let index_f = smin(
    smin(sd_capsule_taper(p, i_mcp, i_pip, 0.036, 0.032), sd_capsule_taper(p, i_pip, i_dip, 0.032, 0.030), 0.020),
    sd_capsule_taper(p, i_dip, i_tip, 0.030, 0.032),
    0.018
  );
  let index_tip = sd_capsule_taper(p, i_dip, i_tip, 0.029, 0.033);

  // Smooth opposable sculpted thumb
  let t_cmc = vec3<f32>(0.124, 0.088, 0.012);
  let t_mid = vec3<f32>(0.140, 0.180, 0.038 - c0 * 0.4);
  let t_ip  = vec3<f32>(0.122, 0.242, 0.058 - c0 * 0.5);
  let t_tip = vec3<f32>(0.072, 0.304, 0.072 - c0 * 0.5);
  let thumb_web = sd_capsule_taper(p, vec3<f32>(0.016, 0.120, -0.030), vec3<f32>(0.114, 0.104, -0.004), 0.028, 0.034);
  let thumb = smin(
    smin(sd_capsule_taper(p, t_cmc, t_mid, 0.042, 0.035), sd_capsule_taper(p, t_mid, t_ip, 0.035, 0.031), 0.032),
    sd_capsule_taper(p, t_ip, t_tip, 0.031, 0.026),
    0.030
  );
  let thumb_tip = sd_ellipsoid(p - t_tip, vec3<f32>(0.025, 0.035, 0.027));

  var fingers = smin(pinky, ring, 0.008);
  fingers = smin(fingers, middle, 0.007);
  fingers = smin(fingers, index_f, 0.006);

  var hand = smin(palm, wrist, 0.055);
  hand = smin(hand, fingers, 0.020);
  hand = smin(hand, smin(thumb, thumb_web, 0.026), 0.022);

  let tips = min(min(min(pinky_tip, ring_tip), min(middle_tip, index_tip)), thumb_tip);
  return vec4<f32>(hand, tips, palm, wrist);
}

fn map_hand(p: vec3<f32>, t: f32) -> f32 {
  return map_hand_parts(p, t).x;
}

fn hand_normal(p: vec3<f32>, t: f32) -> vec3<f32> {
  let e = 0.0024;
  let dirs = bm_tetra_dirs();
  let g = dirs[0] * map_hand(p + dirs[0] * e, t)
        + dirs[1] * map_hand(p + dirs[1] * e, t)
        + dirs[2] * map_hand(p + dirs[2] * e, t)
        + dirs[3] * map_hand(p + dirs[3] * e, t);
  return bm_safe_norm(g);
}

// Long continuous curl-advected luminous cosmic-silk ribbons (spatial ridged fBM)
fn silk_threads(p: vec2<f32>, z: f32) -> vec3<f32> {
  let c1 = curl2_fast(p * 1.15 + vec2<f32>(z * 0.14, -z * 0.10));
  let c2 = curl2_fast(p * 2.50 + c1 * 0.35 + vec2<f32>(-z * 0.14, z * 0.22));
  let q = p + c1 * 0.24 + c2 * 0.085;
  let q2 = p + c1 * 0.34 - c2 * 0.11 + vec2<f32>(3.7, -2.1);

  let n_mask = bm_vnoise3(vec3<f32>(q * 1.65, z * 0.45));
  let r0 = ridge_spatial(vec3<f32>(q * vec2<f32>(1.35, 3.8), z * 0.85));
  let r1 = ridge_spatial(vec3<f32>(q2 * vec2<f32>(1.75, 5.2), z * 0.95 + 2.7));
  let r2 = ridge_spatial(vec3<f32>(q * vec2<f32>(3.1, 8.6) + c2 * 0.45, z * 1.15 + 1.1));

  let mist = smoothstep(0.26, 0.86, n_mask);
  let ribbons = bm_pow_safe(r0, 4.2) * 1.15 + bm_pow_safe(r1, 5.4) * 0.98;
  let razor = bm_pow_safe(r2, 6.8) * 1.05;
  return vec3<f32>(mist, clamp(ribbons, 0.0, 2.0), clamp(razor, 0.0, 1.8));
}

// Swirling logarithmic spiral silk currents wrapping smoothly into the palm singularity
fn vortex_silk(bh_q: vec2<f32>, t: f32) -> vec3<f32> {
  let e_pos = vec2<f32>(bh_q.x / BH_RX, bh_q.y / BH_RY);
  let r = max(length(e_pos), 0.14);
  let ang = atan2(e_pos.y, e_pos.x);
  let rot_a = ang + 2.65 / (r + 0.50) - t * 0.22;
  // Seamless Cartesian rotated coordinates (ZERO branch-cut seam at atan2 +-PI!)
  let rad_s = 0.65 + log(r + 0.35) * 0.85;
  let sp = vec2<f32>(cos(rot_a), sin(rot_a)) * rad_s;
  // Second harmonic braided spiral slightly phase-shifted
  let rot_b = -ang * 0.0 + rot_a + 1.45;
  let sp2 = vec2<f32>(cos(rot_b), sin(rot_b)) * (rad_s * 1.32);

  let c1 = curl2_fast(sp * 1.8 + vec2<f32>(t * 0.08, -t * 0.06));
  let q = sp + c1 * 0.24;
  let q2 = sp2 - c1 * 0.20 + vec2<f32>(2.9, -1.8);

  // Anisotropic spiral filaments pulled tightly into concentric vortex rings
  let r_band0 = ridge_spatial(vec3<f32>(q * 2.35, rad_s * 2.4 + t * 0.12));
  let r_band1 = ridge_spatial(vec3<f32>(q2 * 3.10, rad_s * 3.6 - t * 0.10 + 3.1));
  let r_fine = ridge_spatial(vec3<f32>(q * 5.20, rad_s * 5.2 + t * 0.15 + 1.4));
  let n_mist = bm_vnoise3(vec3<f32>(q * 1.9, t * 0.08));

  let mist = smoothstep(0.28, 0.88, n_mist);
  let ribbons = bm_pow_safe(r_band0, 3.8) * 1.25 + bm_pow_safe(r_band1, 4.8) * 1.05;
  let razor = bm_pow_safe(r_fine, 6.2) * 1.08;
  return vec3<f32>(mist, clamp(ribbons, 0.0, 2.2), clamp(razor, 0.0, 1.9));
}

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let pc = vec2<f32>((in.uv.x - 0.5) * aspect, 0.5 - in.uv.y);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let px_w = 1.0 / res.y;
  let sway = hand_pose(t);

  var col = vec3<f32>(0.00014, 0.00016, 0.00030);
  var b_mask = 0.0;

  let bh_q = bh_local(pc, sway);
  let bh_r = length(vec2<f32>(bh_q.x / BH_RX, bh_q.y / BH_RY));
  let lens_off = bh_lens_disp(pc, sway, 0.022);
  let lpc = pc + lens_off;

  let bdist = length(max(abs(pc - vec2<f32>(0.02, -0.08)) - vec2<f32>(0.34, 0.46), vec2<f32>(0.0)));
  let in_bbox = bdist < 0.16;

  var h_cov = 0.0;
  var surf_pos = vec3<f32>(pc, 0.0);
  var surf_n = vec3<f32>(0.0, 0.0, 1.0);
  var hit_ok = false;
  var min_sdf = 10.0;
  var parts_hit = vec4<f32>(10.0);

  if (in_bbox) {
    let ro = vec3<f32>(0.0, 0.0, 2.60);
    let rd = bm_safe_norm(vec3<f32>(lpc, -2.60));
    var dist_t = 2.34;
    for (var i = 0; i < 36; i = i + 1) {
      let sp = ro + rd * dist_t;
      let d = map_hand(sp, t);
      min_sdf = min(min_sdf, d);
      if (d < 0.0016) {
        hit_ok = true;
        surf_pos = sp;
        break;
      }
      dist_t = dist_t + max(d * 0.90, 0.0028);
      if (dist_t > 2.86) { break; }
    }
    if (hit_ok) {
      surf_n = hand_normal(surf_pos, t);
      parts_hit = map_hand_parts(surf_pos, t);
      h_cov = 1.0;
    } else {
      parts_hit = map_hand_parts(vec3<f32>(lpc, 0.015), t);
      h_cov = 1.0 - smoothstep(0.0, 0.022, min_sdf);
    }
  }

  let c_void_hand  = vec3<f32>(0.0012, 0.0018, 0.0046);
  let c_smoke_deep = vec3<f32>(0.015, 0.024, 0.056);
  let c_ice_blue   = vec3<f32>(0.330, 0.455, 0.760);
  let c_frost      = vec3<f32>(1.260, 1.400, 1.760);
  let c_white_hot  = vec3<f32>(3.850, 4.100, 4.620);
  let c_rose_mist  = vec3<f32>(0.190, 0.058, 0.142);

  if (hit_ok) {
    let view_dir = bm_safe_norm(vec3<f32>(0.0, 0.0, 2.60) - surf_pos);
    let ndv = clamp(abs(dot(surf_n, view_dir)), 0.0, 1.0);
    let fres1 = bm_pow_safe(1.0 - ndv, 2.35);
    let fres2 = bm_pow_safe(1.0 - ndv, 5.20);

    let r_v = max(bh_r, 0.12);
    let ang_v = atan2(bh_q.y / BH_RY, bh_q.x / BH_RX);

    let palm_w = 1.0 - smoothstep(0.04, 0.21, parts_hit.z);
    let wrist_w = smoothstep(-0.15, -0.29, pc.y);
    let tip_dist = parts_hit.y;

    let w_vortex = vortex_silk(bh_q + surf_n.xy * 0.016, t);
    let wrist_uv = rot2(0.72) * (surf_pos.xy + surf_n.xy * 0.04) * vec2<f32>(1.65, 4.2);
    let finger_uv = (surf_pos.xy + surf_n.xy * 0.085) * vec2<f32>(2.8, 2.4);
    let w_hand = silk_threads(mix(finger_uv, wrist_uv, wrist_w), t * 0.075 + 3.8);

    let wisps = mix(w_hand, w_vortex, palm_w * 0.88 * (1.0 - wrist_w * 0.88));

    // Translucent dark cosmic interior — dramatic bright silk ribbons soar over obsidian starry pockets!
    var h_col = mix(c_void_hand, c_smoke_deep, wisps.x * (0.14 + 0.42 * fres1));

    // Delicate icy fingertip shell lip framing starry fingertip interiors
    let tip_mask = smoothstep(0.04, 0.14, pc.y);
    let tip_lip = exp(-bm_sq((abs(tip_dist) - 0.002) * 125.0)) * (0.35 + 0.92 * fres1) * tip_mask;
    let tip_dark = (1.0 - smoothstep(0.0, 0.022, max(-tip_dist, 0.0))) * tip_mask * (1.0 - fres1);

    // Sweeping luminous vortex arms wrapping palm singularity & cascading across lower palm
    let arm_wave = 0.5 + 0.5 * cos(ang_v * 2.0 - r_v * 2.1 + 1.05 + wisps.y * 2.2 - t * 0.18);
    let swirl_crest = exp(-bm_sq((r_v - 1.52) * 1.85)) * (0.35 + 0.65 * arm_wave);
    let swirl_lower = exp(-dot(pc - vec2<f32>(-0.040, -0.132), pc - vec2<f32>(-0.040, -0.132)) * 58.0);
    let swirl_outer = exp(-bm_sq((r_v - 2.38) * 1.38)) * (0.20 + 0.80 * wisps.y);
    let pinch_flare = exp(-dot(pc - vec2<f32>(-0.145, -0.215), pc - vec2<f32>(-0.145, -0.215)) * 560.0)
                    * (0.45 + 1.15 * (wisps.y + wisps.z));

    let key_l = bm_safe_norm(vec3<f32>(-0.62, 0.68, 0.38));
    let ndl = clamp(dot(surf_n, key_l) * 0.5 + 0.5, 0.0, 1.0);

    // Dark obsidian starry thenar pocket (right palm)
    let pocket_d = length(pc - vec2<f32>(0.088, -0.056));
    let pocket_dark = exp(-pocket_d * pocket_d * 145.0);

    let thread_l = wisps.y * (0.58 + 1.05 * fres1 + 0.35 * ndl)
                 + wisps.z * (0.85 + 1.25 * fres1);
    let shell_rim = fres2 * (0.62 + 0.90 * (wisps.y + wisps.x * 0.35)) + tip_lip * 0.95;
    let hero_arcs = swirl_crest * (0.28 + 1.28 * wisps.y + 0.68 * wisps.z)
                  + swirl_lower * (0.22 + 1.22 * wisps.y + 0.52 * wisps.x)
                  + swirl_outer * (0.22 + 0.72 * wisps.y)
                  + pinch_flare * 1.25;

    let lum_f = (thread_l * 0.62 + shell_rim * 0.58 + hero_arcs * 0.88)
              * (1.0 - 0.72 * pocket_dark)
              * mix(1.0, 0.36, tip_dark);

    h_col = h_col + mix(c_ice_blue, c_frost, clamp(lum_f * 0.85, 0.0, 1.0)) * lum_f;
    h_col = h_col + c_white_hot * bm_pow_safe(max(lum_f - 0.46, 0.0), 1.85) * 0.58;

    let wrist_rose = smoothstep(-0.26, -0.50, pc.y) * smoothstep(-0.02, 0.30, pc.x);
    h_col = h_col + c_rose_mist * wrist_rose * wisps.y * 0.44;

    let wrist_shred = mix(1.0, smoothstep(0.16, 0.88, wisps.y * 1.15 + wisps.z * 0.58 + fres1 * 0.25), wrist_w);
    let wrist_edge_soft = mix(1.0, smoothstep(0.02, 0.34, ndv), wrist_w * 0.88);
    let wrist_fade = smoothstep(-0.56, -0.21, pc.y + (pc.x - 0.14) * 0.22);
    let alpha_h = mix(0.94, wrist_shred * wrist_edge_soft * wrist_fade * 0.90, wrist_w);

    col = mix(col, h_col * mix(0.35, 1.0, wrist_fade), alpha_h);
    let h_max = max(h_col.r, max(h_col.g, h_col.b)) * alpha_h;
    b_mask = clamp((h_max - 0.70) * 0.48 + hero_arcs * 0.24 * alpha_h, 0.0, 0.88);
  }

  // Tightly clinging curly wisps around fingers/palm + sweeping lower wrist dissolving plumes
  if (in_bbox) {
    let aura_d = max(min_sdf, 0.0);
    let upper_env = exp(-aura_d * 86.0);
    let wrist_w_out = smoothstep(-0.14, -0.32, pc.y);
    let tail_l = exp(-dot(pc - vec2<f32>(-0.215, -0.275), pc - vec2<f32>(-0.215, -0.275)) * 78.0) * smoothstep(-0.39, -0.17, pc.y);
    let tail_r = exp(-dot(pc - vec2<f32>(0.22, -0.38), pc - vec2<f32>(0.22, -0.38)) * 26.0);
    let w_upper = silk_threads(lpc * 2.6 + vec2<f32>(t * 0.015, -t * 0.02), t * 0.09 + 5.1);
    let w_wrist = silk_threads(rot2(0.68) * lpc * vec2<f32>(1.65, 3.6) + vec2<f32>(t * 0.02, -t * 0.025), t * 0.10 + 7.2);
    let w_edge = mix(w_upper.y * 0.72 + w_upper.z * 0.45, w_wrist.y * 0.95 + w_wrist.z * 0.72, wrist_w_out);
    let w_str = upper_env * (1.0 - f32(hit_ok) * 0.92) * (1.0 - wrist_w_out * 0.45) * bm_pow_safe(w_edge, 1.55) * 0.52
              + (tail_l * 1.15 + tail_r * 0.70) * bm_pow_safe(w_wrist.y * 0.95 + w_wrist.z * 0.72, 1.25);
    col = col + mix(c_ice_blue, c_frost, clamp(w_edge * 0.85, 0.0, 1.0)) * w_str * 0.68
              + c_white_hot * bm_pow_safe(max(w_str - 0.55, 0.0), 1.95) * 0.28
              + c_rose_mist * tail_r * w_wrist.y * 0.24;
    b_mask = max(b_mask, clamp(w_str * 0.30, 0.0, 0.56));
  }

  // Organic wisp-wrapped gravitational singularity — bm_ridge3_s1 used purely on unit-circle angular direction!
  let ang_bh = atan2(bh_q.y / BH_RY, bh_q.x / BH_RX);
  let bh_dir = vec2<f32>(cos(ang_bh + t * 0.16), sin(ang_bh + t * 0.16));
  let swirl_warp = bm_ridge3_s1(bh_dir, t * 0.12) - 0.5;
  let bh_r_wisp = max(bh_r, bh_r + swirl_warp * 0.08 * smoothstep(1.04, 1.46, bh_r));

  let edge_aa = max(px_w * 26.0, 0.016);
  let inside_bh = 1.0 - smoothstep(1.02 - edge_aa, 1.04 + edge_aa, bh_r);
  let throat_dark = smoothstep(1.03, 1.38, bh_r_wisp);
  col = col * mix(0.02, 1.0, throat_dark);

  let asym = 0.42 + 0.58 * cos(ang_bh - 0.92) + 0.30 * cos(ang_bh * 2.0 + 0.30);
  let arc_dir = vec2<f32>(cos(ang_bh + bh_r * 1.6 - t * 0.18), sin(ang_bh + bh_r * 1.6 - t * 0.18));
  let arc_n = 0.48 + 0.68 * bm_ridge3_s1(arc_dir, t * 0.14);
  let photon_arc = exp(-bm_sq((bh_r_wisp - 1.15) * 18.0)) * asym * bm_pow_safe(arc_n, 1.45) * (1.0 - inside_bh);
  let photon_plume = exp(-bm_sq((bh_r_wisp - 1.36) * 5.8)) * (0.35 + 0.65 * arc_n) * (1.0 - inside_bh);
  col = col + c_white_hot * photon_arc * 0.74 + mix(c_ice_blue, c_frost, 0.68) * photon_plume * 0.54;

  // Razor-pure obsidian singularity core + zero-bloom buffer
  let void_core = vec3<f32>(0.00014, 0.00016, 0.00028);
  col = mix(col, void_core, inside_bh);
  let bh_mask_cut = smoothstep(1.06, 1.18, bh_r);
  b_mask = max(b_mask, clamp(photon_arc * 0.68 + photon_plume * 0.28, 0.0, 0.85)) * bh_mask_cut;

  return FragOut(vec4<f32>(max(col, vec3<f32>(0.0)), clamp(h_cov, 0.0, 1.0)), clamp(b_mask, 0.0, 1.0));
}

@vertex
fn vs_star(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StarVsOut {
  var out: StarVsOut;
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0, -1.0), vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0,  1.0), vec2<f32>(-1.0,  1.0)
  );
  let q = corners[vid];
  let s = stars[iid];
  let t = u.u0.x * max(u.u1.x, 0.0);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let sway = hand_pose(t);

  let kp = s.col_kp.w;
  let kind = floor(kp + 0.001);
  let phase = fract(kp);

  var p2 = s.pos_sz.xy;
  var depth_fade = 1.0;

  if (kind < 0.5) {
    let l_off = bh_lens_disp(p2, sway, 0.015);
    p2 = p2 - l_off * 0.82;
    p2 = p2 + vec2<f32>(sin(t * 0.06 + phase * BM_TAU), cos(t * 0.05 + phase * BM_TAU)) * 0.0014;
  } else if (kind < 1.5) {
    p2 = p2 + sway;
  } else if (kind < 2.5) {
    let rel = rot2(-BH_ANG) * (p2 - BH_CTR);
    let r0 = length(vec2<f32>(rel.x / BH_RX, rel.y / BH_RY));
    let ang0 = atan2(rel.y / BH_RY, rel.x / BH_RX);
    let cyc = fract(phase + t * 0.055 / max(r0 * 0.55, 0.45));
    let r_cur = mix(3.2, 1.18, cyc);
    let a_cur = ang0 - cyc * 1.95 - t * 0.16;
    let q_rot = vec2<f32>(cos(a_cur) * BH_RX * r_cur, sin(a_cur) * BH_RY * r_cur);
    p2 = BH_CTR + sway * 0.40 + rot2(BH_ANG) * q_rot;
    depth_fade = smoothstep(0.0, 0.18, cyc) * (1.0 - smoothstep(0.86, 1.0, cyc));
  } else {
    let drift = fract(phase + t * 0.032);
    p2 = p2 + sway * 0.4 + vec2<f32>(drift * 0.048, -drift * 0.058);
    depth_fade = smoothstep(0.0, 0.15, drift) * (1.0 - smoothstep(0.82, 1.0, drift));
  }

  let bh_r = bh_norm_r(p2, sway);
  let cull = select(1.0, 0.0, bh_r < 1.14);

  let twinkle = 0.72 + 0.28 * sin(t * (1.2 + fract(phase * 17.3) * 2.4) + phase * 41.0);
  let sz_y = s.pos_sz.w * cull * (0.92 + 0.12 * twinkle);
  let sz_x = sz_y / aspect;

  let ndc = vec2<f32>(p2.x / (0.5 * aspect), p2.y * 2.0) + vec2<f32>(q.x * sz_x * 2.0, q.y * sz_y * 2.0);
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.quad = q;
  out.col = s.col_kp.rgb;
  out.info = vec4<f32>(kind, twinkle, s.pos_sz.w * res.y, depth_fade * cull);
  return out;
}

@fragment
fn fs_star(in: StarVsOut) -> FragOut {
  let d = length(in.quad);
  if (d > 1.0 || in.info.w < 0.01) { discard; }

  let kind = in.info.x;
  let tw = in.info.y;
  let fade = in.info.w;

  var alpha = 0.0;
  var mask_w = 0.0;
  if (kind > 2.5 && in.info.z > 3.6) {
    let disc = 1.0 - smoothstep(0.25, 0.98, d);
    alpha = disc * 0.34 * fade * tw;
    mask_w = alpha * 0.32;
  } else {
    let core = exp(-d * d * 40.0);
    let halo = exp(-d * d * 10.0) * 0.18;
    alpha = (core + halo) * fade * tw;
    mask_w = clamp(core * 0.32, 0.0, 0.55) * fade;
  }

  let rgb = in.col * alpha;
  return FragOut(vec4<f32>(rgb, 0.0), mask_w);
}
