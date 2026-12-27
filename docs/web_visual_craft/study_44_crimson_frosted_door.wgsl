// SPDX-License-Identifier: MIT
// Study 44 — Crimson Frosted Door (Multi-pass physical frosted-glass PSF + 3D recessed frame + AgX Punchy arterial crimson).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct BlurParams {
  dir_texel: vec4<f32>, // dx, dy, step_scale, unused
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var occ_tex: texture_2d<f32>;
@group(0) @binding(3) var blur1_tex: texture_2d<f32>;
@group(0) @binding(4) var blur2_tex: texture_2d<f32>;
@group(0) @binding(5) var blur3_tex: texture_2d<f32>;
@group(0) @binding(6) var blur_src: texture_2d<f32>;
@group(0) @binding(7) var<uniform> blur_p: BlurParams;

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

const LOOP_PERIOD_S: f32 = 4.80;

// Convert normalized image UV ([0,0]=top-left, [1,1]=bottom-right) to isotropic height-scaled coords.
fn uv_to_q(uv: vec2<f32>, asp: f32) -> vec2<f32> {
  return vec2<f32>((uv.x - 0.5) * asp, uv.y - 0.5);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-6), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  return -smin(-a, -b, k);
}

// Tapered capsule returning vec2(signed_dist, segment_t).
fn sd_taper_cap(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, ra: f32, rb: f32) -> vec2<f32> {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  let r = mix(ra, rb, h);
  return vec2<f32>(length(pa - ba * h) - r, h);
}

// Two-phalanx articulated finger with subtle knuckle/PIP joint swell and tapered fingertip pad.
fn sd_finger(
  p: vec2<f32>,
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  r0: f32,
  r1: f32,
  r2: f32,
  press: f32
) -> f32 {
  let c0 = sd_taper_cap(p, p0, p1, r0, r1 * 0.94);
  let c1 = sd_taper_cap(p, p1, p2, r1, r2);
  let d = smin(c0.x, c1.x, 0.0028);
  // Subtle rounded knuckle & DIP joint fullness, plus slight fingertip pad widening when pressed to glass.
  let pip_swell = 0.00055 * exp(-bm_sq(length(p - p1) / max(r1 * 1.6, 1e-4)));
  let tip_pad = (0.00035 + 0.00035 * press) * exp(-bm_sq(length(p - p2) / max(r2 * 1.5, 1e-4)));
  return d - pip_swell - tip_pad;
}

// Signed distance to a convex-ish 2D box centered at c with half-extents b and corner radius r.
fn sd_rbox(p: vec2<f32>, c: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p - c) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

// Returns vec3(sd_hand_arm, continuous_depth_z, contact_pressure) in isotropic Q coordinates.
fn eval_hand_arm(uv: vec2<f32>, asp: f32, phase: f32) -> vec3<f32> {
  let p = uv_to_q(uv, asp);
  // Subtle organic breathing cycle: hand gently presses flush to glass and draws back slightly.
  let breath = 0.5 + 0.5 * cos(phase); // 1.0 at t=0 (pressed crisp), 0.0 at mid-cycle (slightly lifted)
  let sway = vec2<f32>(0.0014 * sin(phase), 0.0018 * sin(phase * 2.0) * 0.5 - 0.0020 * breath);
  let press = 0.55 + 0.45 * breath;

  let m_hand = sway;
  // Anatomical palm landmarks (image UV mapped to Q).
  let wrist_c   = uv_to_q(vec2<f32>(0.464, 0.568), asp) + m_hand * 0.72;
  let palm_l    = uv_to_q(vec2<f32>(0.468, 0.514), asp) + m_hand;
  let palm_mid  = uv_to_q(vec2<f32>(0.502, 0.520), asp) + m_hand;
  let palm_r    = uv_to_q(vec2<f32>(0.532, 0.514), asp) + m_hand;
  let palm_low  = uv_to_q(vec2<f32>(0.492, 0.553), asp) + m_hand * 0.86;
  let thenar_a  = uv_to_q(vec2<f32>(0.526, 0.548), asp) + m_hand * 0.92;
  let thenar_b  = uv_to_q(vec2<f32>(0.558, 0.537), asp) + m_hand;

  // 5 human fingers (pinky left -> index right + thumb sweeping right-up).
  let f_spread = 0.0010 * (breath - 0.5);
  let pinky_0 = uv_to_q(vec2<f32>(0.466, 0.504), asp) + m_hand;
  let pinky_1 = uv_to_q(vec2<f32>(0.460, 0.479), asp) + m_hand + vec2<f32>(-f_spread, 0.0);
  let pinky_2 = uv_to_q(vec2<f32>(0.458, 0.456), asp) + m_hand + vec2<f32>(-f_spread * 1.4, 0.0);

  let ring_0  = uv_to_q(vec2<f32>(0.489, 0.493), asp) + m_hand;
  let ring_1  = uv_to_q(vec2<f32>(0.503, 0.465), asp) + m_hand + vec2<f32>(-f_spread * 0.3, 0.0);
  let ring_2  = uv_to_q(vec2<f32>(0.517, 0.439), asp) + m_hand + vec2<f32>(-f_spread * 0.5, 0.0);

  let mid_0   = uv_to_q(vec2<f32>(0.515, 0.492), asp) + m_hand;
  let mid_1   = uv_to_q(vec2<f32>(0.542, 0.466), asp) + m_hand + vec2<f32>(f_spread * 0.4, 0.0);
  let mid_2   = uv_to_q(vec2<f32>(0.569, 0.443), asp) + m_hand + vec2<f32>(f_spread * 0.7, 0.0);

  let idx_0   = uv_to_q(vec2<f32>(0.536, 0.503), asp) + m_hand;
  let idx_1   = uv_to_q(vec2<f32>(0.570, 0.481), asp) + m_hand + vec2<f32>(f_spread * 0.9, 0.0);
  let idx_2   = uv_to_q(vec2<f32>(0.602, 0.460), asp) + m_hand + vec2<f32>(f_spread * 1.4, 0.0);

  let thm_0   = uv_to_q(vec2<f32>(0.544, 0.540), asp) + m_hand;
  let thm_1   = uv_to_q(vec2<f32>(0.580, 0.533), asp) + m_hand + vec2<f32>(f_spread, -f_spread * 0.4);
  let thm_2   = uv_to_q(vec2<f32>(0.612, 0.526), asp) + m_hand + vec2<f32>(f_spread * 1.5, -f_spread * 0.8);

  // Palm sculpted from metacarpal fan + smooth hypothenar sweep + seamless thenar curve into wrist.
  let d_meta_l = sd_taper_cap(p, palm_l, wrist_c, 0.0140, 0.0168).x;
  let d_meta_m = sd_taper_cap(p, palm_mid, palm_low, 0.0190, 0.0176).x;
  let d_meta_r = sd_taper_cap(p, palm_r, thenar_a, 0.0152, 0.0138).x;
  let d_thenar = sd_taper_cap(p, thenar_a, thenar_b, 0.0124, 0.0082).x;
  let d_thenar_w = sd_taper_cap(p, thenar_a, wrist_c + vec2<f32>(0.005, 0.006), 0.0108, 0.0135).x;
  let d_bridge = sd_taper_cap(p, palm_l, palm_r, 0.0124, 0.0122).x;
  var d_palm = smin(smin(d_meta_l, d_meta_m, 0.0105), smin(d_meta_r, d_thenar, 0.0085), 0.0095);
  d_palm = smin(d_palm, min(d_bridge, d_thenar_w), 0.0095);

  // Carve smooth concave thumb web saddle (purlicue) and gentle outer wrist tapers.
  let web_carve = length(p - (uv_to_q(vec2<f32>(0.566, 0.514), asp) + m_hand)) - 0.0114;
  d_palm = smax(d_palm, -web_carve, 0.006);
  let wrist_pinch_r = length(p - (uv_to_q(vec2<f32>(0.532, 0.578), asp) + m_hand * 0.78)) - 0.0190;
  d_palm = smax(d_palm, -wrist_pinch_r, 0.011);
  let wrist_pinch_l = length(p - (uv_to_q(vec2<f32>(0.420, 0.542), asp) + m_hand * 0.85)) - 0.0110;
  d_palm = smax(d_palm, -wrist_pinch_l, 0.009);

  // Fingers — slender, delicate, humanly tapered with natural rounded oval tips.
  let d_pky = sd_finger(p, pinky_0, pinky_1, pinky_2, 0.0052, 0.0044, 0.0033, press);
  let d_rng = sd_finger(p, ring_0,  ring_1,  ring_2,  0.0059, 0.0051, 0.0040, press);
  let d_mid = sd_finger(p, mid_0,   mid_1,   mid_2,   0.0066, 0.0057, 0.0045, press);
  let d_idx = sd_finger(p, idx_0,   idx_1,   idx_2,   0.0062, 0.0054, 0.0042, press);
  let d_thm = sd_finger(p, thm_0,   thm_1,   thm_2,   0.0076, 0.0058, 0.0041, press);

  var d_fingers = min(min(d_pky, d_rng), min(d_mid, d_idx));
  d_fingers = smin(d_fingers, d_thm, 0.0032);

  // Sculpted webbing between fingers and palm so valleys remain supple and crisp.
  let d_hand = smin(d_palm, d_fingers, 0.0042);

  // Bent forearm -> bold rounded elbow -> descending upper arm -> receding torso shadow plume.
  let el_sway = sway * 0.35;
  let fore_a  = wrist_c;
  let fore_b  = uv_to_q(vec2<f32>(0.412, 0.616), asp) + el_sway * 1.1;
  let elbow   = uv_to_q(vec2<f32>(0.338, 0.670), asp) + el_sway * 0.6;
  let elbow_tip = uv_to_q(vec2<f32>(0.304, 0.676), asp) + el_sway * 0.6;
  let uarm_a  = uv_to_q(vec2<f32>(0.342, 0.698), asp) + el_sway * 0.4;
  let uarm_b  = uv_to_q(vec2<f32>(0.368, 0.760), asp) + el_sway * 0.2;
  let uarm_c  = uv_to_q(vec2<f32>(0.404, 0.830), asp);
  let torso   = uv_to_q(vec2<f32>(0.456, 0.842), asp);

  let df0 = sd_taper_cap(p, fore_a, fore_b, 0.0168, 0.0216).x;
  let df1 = sd_taper_cap(p, fore_b, elbow,  0.0216, 0.0286).x;
  let d_el = length(p - elbow_tip) - 0.0225;
  let du0 = sd_taper_cap(p, elbow, uarm_a, 0.0280, 0.0256).x;
  let du1 = sd_taper_cap(p, uarm_a, uarm_b, 0.0256, 0.0285).x;
  let du2 = sd_taper_cap(p, uarm_b, uarm_c, 0.0285, 0.0390).x;
  let d_torso = sd_taper_cap(p, uarm_c, torso, 0.039, 0.045).x;

  let d_forearm = smin(df0, df1, 0.011);
  let d_upper = smin(smin(d_el, du0, 0.012), smin(du1, du2, 0.017), 0.015);
  let d_arm = smin(smin(d_forearm, d_upper, 0.015), d_torso, 0.028);
  let d_all = smin(d_hand, d_arm, 0.0095);

  // Continuous frosted-glass depth field z(p) in [0..1] defined smoothly everywhere in space!
  // Keeps hand & upper forearm crisper slightly longer, bending organically into smoky elbow & deep torso fade.
  let lift = (1.0 - breath) * 0.032;
  let t_fingers = clamp((0.502 - uv.y) / 0.068, 0.0, 1.0);
  let d_hand_axis = length(p - palm_mid);
  let d_wrist_axis = clamp((uv.y - 0.528) / 0.34, 0.0, 1.0);
  let d_elbow_axis = clamp((uv.y - 0.650) / 0.22, 0.0, 1.0);
  let z_base = smoothstep(0.022, 0.165, d_hand_axis) * 0.13
             + smoothstep(0.08, 0.60, d_wrist_axis) * 0.35
             + smoothstep(0.10, 0.85, d_elbow_axis) * 0.44;
  let z_tips = smoothstep(0.04, 0.88, t_fingers);
  let z_left_arm = smoothstep(0.42, 0.27, uv.x) * smoothstep(0.61, 0.74, uv.y) * 0.15;
  let z_torso = smoothstep(0.75, 0.87, uv.y) * 0.32;
  let depth_z = clamp((z_base + z_left_arm + z_torso) * (1.0 - 0.90 * z_tips) + lift * (0.45 + 0.55 * (1.0 - z_tips)), 0.0, 1.0);

  // Skin-contact compression mask (peaks at pressed fingertip pads & palm center).
  let tip_mask = exp(-bm_sq(length(p - pinky_2) / 0.008))
               + exp(-bm_sq(length(p - ring_2)  / 0.009))
               + exp(-bm_sq(length(p - mid_2)   / 0.010))
               + exp(-bm_sq(length(p - idx_2)   / 0.0095))
               + exp(-bm_sq(length(p - thm_2)   / 0.010));
  let palm_press = exp(-bm_sq(length(p - palm_mid) / 0.036));
  let contact_pressure = clamp((tip_mask * 0.95 + palm_press * 0.72) * (1.0 - smoothstep(0.02, 0.22, depth_z)) * press, 0.0, 1.0);

  return vec3<f32>(d_all, depth_z, contact_pressure);
}

// Pass 1: crisp occluder silhouette + continuous depth behind frosted glass.
@fragment
fn fs_occluder(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let phase = (u.u0.x * max(u.u1.x, 0.0)) * (BM_TAU / LOOP_PERIOD_S);
  let field = eval_hand_arm(in.uv, asp, phase);
  let px_h = 1.0 / res.y;
  // Optical-grade crisp analytical AA on the occluder before multi-octave frosted diffusion.
  let cov = 1.0 - smoothstep(-px_h * 0.55, px_h * 0.55, field.x);
  return vec4<f32>(cov, field.y, field.z, 1.0);
}

// Passes 2..7: separable 13-tap Gaussian blur (linearly paired taps = 7 fetches!).
@fragment
fn fs_blur(in: VsOut) -> @location(0) vec4<f32> {
  let step_uv = blur_p.dir_texel.xy * blur_p.dir_texel.z;
  let c0 = textureSampleLevel(blur_src, u_samp, in.uv, 0.0);
  // Effective paired offsets & weights for sigma ~ 2.4 texels (clean Gaussian, zero ringing).
  let o1 = 1.407333;
  let w1 = 0.305456;
  let o2 = 3.294215;
  let w2 = 0.097772;
  let o3 = 5.201832;
  let w3 = 0.011056;
  var acc = c0 * 0.171432;
  acc = acc + (textureSampleLevel(blur_src, u_samp, in.uv + step_uv * o1, 0.0)
             + textureSampleLevel(blur_src, u_samp, in.uv - step_uv * o1, 0.0)) * w1;
  acc = acc + (textureSampleLevel(blur_src, u_samp, in.uv + step_uv * o2, 0.0)
             + textureSampleLevel(blur_src, u_samp, in.uv - step_uv * o2, 0.0)) * w2;
  acc = acc + (textureSampleLevel(blur_src, u_samp, in.uv + step_uv * o3, 0.0)
             + textureSampleLevel(blur_src, u_samp, in.uv - step_uv * o3, 0.0)) * w3;
  return acc;
}

struct DoorOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
};

// Pass 8: Frosted crimson backlit doorway + continuous depth PSF + 3D recessed bevel frame + wall spill.
@fragment
fn fs_composite_door(in: VsOut) -> DoorOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let px_h = 1.0 / res.y;
  let uv = in.uv;
  let phase = (u.u0.x * max(u.u1.x, 0.0)) * (BM_TAU / LOOP_PERIOD_S);
  let breath = 0.5 + 0.5 * cos(phase);

  // Doorway aperture geometry (measured directly from architectural proportions).
  let door_min = vec2<f32>(0.240, 0.222);
  let door_max = vec2<f32>(0.766, 0.851);
  let door_ctr = 0.5 * (door_min + door_max);
  let door_half = 0.5 * (door_max - door_min);

  let q = uv_to_q(uv, asp);
  let q_ctr = uv_to_q(door_ctr, asp);
  let q_half = vec2<f32>(door_half.x * asp, door_half.y);
  let sd_glass = sd_rbox(q, q_ctr, q_half, 0.0012);
  let glass_mask = 1.0 - smoothstep(-px_h * 0.75, px_h * 0.75, sd_glass);

  // Normalized coordinates inside glass [0..1] (y=0 top lintel, y=1 bottom sill).
  let g_uv = (uv - door_min) / (door_max - door_min);

  // Subtle slow breathing of the overhead ruby diffuser light bar.
  let lamp_pulse = 0.96 + 0.055 * cos(phase + 0.4) + 0.020 * sin(phase * 2.0);

  // Spatial 3D frosted acid-etched micro-grain (NEVER bm_ridge3_s1 with planar UV).
  let etch_lo = bm_vnoise3(vec3<f32>(q * 48.0, 0.35 * sin(phase) + 1.2));
  let etch_hi = bm_vnoise3(vec3<f32>(q * 165.0, 2.7 + 0.15 * cos(phase)));
  let frost_grain = (etch_lo * 0.65 + etch_hi * 0.35 - 0.5);
  let grain_jit = vec2<f32>(
    bm_vnoise3(vec3<f32>(q * 120.0, 5.1)) - 0.5,
    bm_vnoise3(vec3<f32>(q * 120.0, 9.7)) - 0.5
  ) * (0.0014 * vec2<f32>(1.0 / asp, 1.0));

  // Sample crisp occluder + 3 Gaussian frost octaves with delicate acid-etch refraction jitter.
  let occ = textureSampleLevel(occ_tex, u_samp, clamp(uv + grain_jit * 0.45, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
  let b1  = textureSampleLevel(blur1_tex, u_samp, clamp(uv + grain_jit * 0.90, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
  let b2  = textureSampleLevel(blur2_tex, u_samp, uv, 0.0);
  let b3  = textureSampleLevel(blur3_tex, u_samp, uv, 0.0);

  // Continuous local depth behind frosted glass — combines crisp palm depth with diffused limb depth so no halo seams appear.
  let z_raw = mix(occ.g, max(occ.g, b1.g), 0.25);
  let z_eff = clamp(mix(z_raw, b2.g, smoothstep(0.10, 0.65, z_raw)), 0.0, 1.0);

  // Smooth piecewise cubic blend across frost PSF octaves driven purely by physical glass distance z_eff.
  let w01 = smoothstep(0.016, 0.16, z_eff);
  let w12 = smoothstep(0.14, 0.46, z_eff);
  let w23 = smoothstep(0.42, 0.86, z_eff);
  var shadow_cov = mix(occ.r, b1.r, w01);
  shadow_cov = mix(shadow_cov, b2.r, w12);
  shadow_cov = mix(shadow_cov, b3.r, w23);

  // Subtle wide ambient bounce occlusion behind the arm & lower body (soft deep crimson darkening on lower glass).
  let body_veil = clamp(b3.r * 0.54 + b2.r * 0.24, 0.0, 1.0) * smoothstep(0.48, 0.90, g_uv.y);

  // Overhead backlit frosted panel luminance profile matched to physical AgX Punchy arterial curve.
  let gy = clamp(g_uv.y, 0.0, 1.0);
  let gx = clamp(g_uv.x, 0.0, 1.0);
  let side_vig = 1.0 - 0.14 * pow(abs(gx * 2.0 - 1.0), 2.8);
  let top_lip_dim = smoothstep(0.0, 0.014, gy) * 0.08 + 0.92;
  let bot_edge_dim = smoothstep(1.0, 0.88, gy) * 0.22 + 0.78;
  let top_band = exp(-bm_sq(max(gy - 0.025, 0.0) / 0.22)) * 0.14;
  let panel_r = (0.74 * exp(-gy * 2.90) + 0.020 + top_band) * side_vig * top_lip_dim * bot_edge_dim * lamp_pulse;

  // Seamless wall-to-wall ruby-magenta upper haze (broadly feathered so AgX shows zero pink oval boundary).
  let mag_x = 0.52 + 0.48 * smoothstep(-0.12, 0.74, gx) * (1.0 - 0.06 * smoothstep(0.84, 1.0, gx));
  let mag_y = exp(-bm_sq((gy - 0.052) / 0.178)) * smoothstep(0.38, 0.12, gy);
  let top_magenta_b = 0.062 * mag_x * mag_y * lamp_pulse;

  // Soft brooding shadow of standing figure deep behind the frosted glass.
  let stand_shadow = exp(-bm_sq((gx - 0.36) / 0.32)) * smoothstep(0.58, 0.96, gy) * 0.20;

  // Apply delicate sandblasted frosted-glass tooth + subtle edge darkening inside the glass rebate.
  let inner_bevel_ao = 1.0 - 0.20 * exp(-max(-sd_glass, 0.0) * 260.0);
  var glass_col = (bm_crimson_agx(panel_r) + vec3<f32>(0.0, 0.0, top_magenta_b)) * inner_bevel_ao;
  glass_col = glass_col * (1.0 + frost_grain * 0.055) * (1.0 - stand_shadow);

  // Faint silky condensation halo hugging pressed palm & fingertips as the hand breathes against the glass.
  let contact_halo = clamp((b1.r - occ.r * 0.75), 0.0, 1.0) * (1.0 - smoothstep(0.015, 0.18, z_eff));
  let cond_ring = exp(-bm_sq((b2.r - 0.24) / 0.12)) * (1.0 - smoothstep(0.02, 0.20, z_eff)) * (0.25 + 0.75 * breath);
  let breath_mist = (cond_ring * 0.018 + contact_halo * 0.008) * smoothstep(0.28, 0.60, 1.0 - gy);
  glass_col = glass_col + bm_crimson_agx(breath_mist * (1.0 + 0.25 * etch_lo));

  // Restrained Beer-Lambert backlit crimson rim scatter around thin pressed finger edges & webbing.
  let sss_wrap = max(b1.r - occ.r, 0.0) * (1.0 - smoothstep(0.0, 0.12, z_eff)) * (1.0 - occ.r * 0.88);
  glass_col = glass_col + bm_crimson_agx(sss_wrap * panel_r * 0.18);

  // Dark silhouette occlusion: fingertips velvety obsidian, misty smoky elbow & arm revealing deep oxblood light behind.
  let limb_transmit = mix(0.0020, 0.22, smoothstep(0.20, 0.94, z_eff));
  let occluded_col = glass_col * (1.0 - shadow_cov * (1.0 - limb_transmit)) * (1.0 - body_veil * 0.26);
  let shadow_floor = vec3<f32>(0.00055, 0.00018, 0.00015);
  let final_glass = max(occluded_col, shadow_floor * (1.0 - 0.25 * occ.r));

  // --- 3D Recessed Architectural Doorway Frame & Sill ---
  let frame_pad = 0.0072;
  let sd_frame_outer = sd_rbox(q, q_ctr, q_half + vec2<f32>(frame_pad, frame_pad * 1.12), 0.0018);
  let in_jamb = clamp(smoothstep(-px_h * 0.50, px_h * 0.50, sd_glass) * (1.0 - smoothstep(-px_h * 0.65, px_h * 0.65, sd_frame_outer)), 0.0, 1.0);

  let d_wall = max(sd_frame_outer, 0.0);
  let frame_t = clamp(max(sd_glass, 0.0) / max(frame_pad, 1e-5), 0.0, 1.0);
  let inner_bounce = exp(-frame_t * 3.8);
  let outer_rim = exp(-bm_sq((frame_t - 0.86) / 0.12));
  let jamb_vert_fade = exp(-gy * 2.05) * 0.86 + 0.14;
  let is_sill = smoothstep(0.95, 1.0, gy) * (1.0 - smoothstep(0.0, 0.015, abs(gx - 0.5) - 0.49));
  let jamb_r = (0.34 * inner_bounce * jamb_vert_fade + 0.072 * outer_rim * (0.45 + 0.55 * jamb_vert_fade)) * lamp_pulse;
  let sill_sheen = is_sill * exp(-bm_sq((frame_t - 0.44) / 0.28)) * 0.042 * lamp_pulse;
  let jamb_col = bm_crimson_agx(jamb_r + sill_sheen) + vec3<f32>(0.0, 0.0, top_magenta_b * 0.22 * inner_bounce * smoothstep(0.20, 0.0, gy))
               + vec3<f32>(0.007, 0.0035, 0.0028) * (outer_rim * 0.60 + is_sill * 0.42);

  // --- Tight Abyssal Wall Spill (doorway floats inside velvety pitch-black obsidian room) ---
  let w_top = 0.42 * exp(-bm_sq(length((q - uv_to_q(vec2<f32>(0.503, 0.30), asp)) * vec2<f32>(1.15, 1.05)) / 0.145));
  let w_mid = 0.18 * exp(-bm_sq(length((q - uv_to_q(vec2<f32>(0.503, 0.47), asp)) * vec2<f32>(1.18, 1.05)) / 0.130));
  let w_low = 0.04 * exp(-bm_sq(length((q - uv_to_q(vec2<f32>(0.503, 0.66), asp)) * vec2<f32>(1.22, 1.08)) / 0.110));
  let edge_spill = exp(-d_wall * 16.5) * (0.08 + 0.92 * exp(-max(gy - 0.04, 0.0) * 1.95)) * 0.052;
  let aura_r = (edge_spill + (w_top + w_mid + w_low) * 0.050) * smoothstep(0.29, 0.02, d_wall) * lamp_pulse;
  let wall_matte = 1.0 + (etch_lo - 0.5) * 0.03;
  let obsidian_bg = vec3<f32>(0.0005, 0.0005, 0.0005);
  let wall_col = obsidian_bg + bm_crimson_agx(max(aura_r * wall_matte, 0.0));

  // Composite wall -> recessed jamb bevel -> backlit frosted glass.
  var col = mix(wall_col, jamb_col, in_jamb);
  col = mix(col, final_glass, glass_mask);

  // Selective r8unorm MRT bloom mask: tight upper ruby diffuser & upper inner lintel only.
  let bloom_top = smoothstep(0.32, 0.02, gy) * glass_mask * (1.0 - shadow_cov * 0.90);
  let bloom_lintel = in_jamb * smoothstep(0.22, 0.0, gy) * inner_bounce * 0.38;
  let bloom_m = clamp(bloom_top * 0.64 + bloom_lintel, 0.0, 1.0);

  return DoorOut(vec4<f32>(col, 1.0), bloom_m);
}
