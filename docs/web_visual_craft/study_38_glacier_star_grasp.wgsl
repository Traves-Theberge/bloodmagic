// SPDX-License-Identifier: MIT
// Study 38 — Glacier Star Grasp (CD-38 Linear HDR + MRT Bloom Mask)
// Monumental razor-taut 4-pt diamond star with obsidian eye aperture grasped by two
// sculpted matte-charcoal & dusty-copper painterly hands over deep fractured glacier ice.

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

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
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

const REF_AY: f32 = 1.1663067; // 1080 / 926
const LOOP_S: f32 = 4.80;

fn rpt(ux: f32, uy: f32) -> vec2<f32> {
  return vec2<f32>(ux - 0.5, (uy - 0.5) * REF_AY);
}

fn rot2(p: vec2<f32>, ang: f32) -> vec2<f32> {
  let c = cos(ang);
  let s = sin(ang);
  return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

struct BoneSample {
  d: f32,
  t: f32,
  across: f32,
  tang: vec2<f32>,
  nail_d: f32,
  knuckle_bump: f32,
  ao: f32,
  is_rear: f32,
};

fn empty_bone() -> BoneSample {
  var b: BoneSample;
  b.d = 1e4;
  b.t = 0.0;
  b.across = 0.0;
  b.tang = vec2<f32>(1.0, 0.0);
  b.nail_d = 1e4;
  b.knuckle_bump = 0.0;
  b.ao = 1.0;
  b.is_rear = 0.0;
  return b;
}

fn eval_qbez_bone(
  p: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  c: vec2<f32>,
  r0: f32,
  r1: f32,
  r2: f32,
  seed: f32,
  has_nail: f32,
  is_rear: f32
) -> BoneSample {
  var dmin = 1e4;
  var tmin = 0.0;
  var best_tang = vec2<f32>(1.0, 0.0);
  var best_across = 0.0;
  var prev = a;
  let steps = 10;
  for (var k = 1; k <= steps; k = k + 1) {
    let s = f32(k) / f32(steps);
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let seg = curr - prev;
    let sl2 = max(dot(seg, seg), 1e-8);
    let h = clamp(dot(p - prev, seg) / sl2, 0.0, 1.0);
    let t_loc = (f32(k - 1) + h) / f32(steps);
    let inv_t = 1.0 - t_loc;
    let r = inv_t * inv_t * r0 + 2.0 * inv_t * t_loc * r1 + t_loc * t_loc * r2;
    let qpt = prev + seg * h;
    let diff = p - qpt;
    let d_loc = length(diff) - r;
    if (d_loc < dmin) {
      dmin = d_loc;
      tmin = t_loc;
      let tang_raw = 2.0 * inv_t * (b - a) + 2.0 * t_loc * (c - b);
      let tl = max(length(tang_raw), 1e-5);
      best_tang = tang_raw / tl;
      let perp = vec2<f32>(-best_tang.y, best_tang.x);
      best_across = dot(diff, perp) / max(r, 1e-4);
    }
    prev = curr;
  }

  let kn = exp(-bm_sq((tmin - 0.14) * 5.0)) + 0.65 * exp(-bm_sq((tmin - 0.56) * 5.2));
  // Hand-carved painterly contour irregularity (low + mid frequency spatial noise)
  let carve = (bm_vnoise3(vec3<f32>(p * 26.0, seed * 2.3)) - 0.5) * 0.0038
            + (bm_vnoise3(vec3<f32>(p * 62.0, seed * 4.1)) - 0.5) * 0.0014;
  var out = empty_bone();
  out.d = dmin - kn * 0.0020 + carve;
  out.t = tmin;
  out.across = clamp(best_across, -1.2, 1.2);
  out.tang = best_tang;
  out.knuckle_bump = kn;
  out.is_rear = is_rear;

  if (has_nail > 0.5) {
    let tip_dir = normalize(c - b);
    let tip_c = c - tip_dir * (r2 * 0.45);
    let dv = p - tip_c;
    let perp = vec2<f32>(-tip_dir.y, tip_dir.x);
    let u_n = dot(dv, tip_dir) / max(r2 * 1.15, 0.005);
    let v_n = dot(dv, perp) / max(r2 * 0.80, 0.004);
    out.nail_d = (length(vec2<f32>(u_n, v_n)) - 1.0) * r2;
  }
  return out;
}

// Smoothly blend EVERY attribute during palm unions so zero seam triangles ever appear!
fn union_smooth_bone(acc: BoneSample, cand: BoneSample, k: f32) -> BoneSample {
  var out: BoneSample;
  let w = clamp(0.5 + 0.5 * (cand.d - acc.d) / max(k, 1e-4), 0.0, 1.0);
  // w = 1 -> keep acc, w = 0 -> keep cand
  out.d = mix(cand.d, acc.d, w) - k * w * (1.0 - w);
  out.t = mix(cand.t, acc.t, w);
  out.across = mix(cand.across, acc.across, w);
  let tmix = mix(cand.tang, acc.tang, w);
  let tl = max(length(tmix), 1e-5);
  out.tang = tmix / tl;
  out.nail_d = min(acc.nail_d, cand.nail_d);
  out.knuckle_bump = mix(cand.knuckle_bump, acc.knuckle_bump, w);
  out.ao = min(acc.ao, cand.ao);
  out.is_rear = mix(cand.is_rear, acc.is_rear, w);
  return out;
}

// Layered fingers with smooth SDF contour at the roots (zero normal discontinuity) and ink valleys along separated shafts.
fn layer_front_bone(acc: BoneSample, cand: BoneSample) -> BoneSample {
  let k = 0.0055;
  let w = clamp(0.5 + 0.5 * (cand.d - acc.d) / k, 0.0, 1.0);
  var out: BoneSample;
  out.d = mix(cand.d, acc.d, w) - k * w * (1.0 - w);
  out.t = mix(cand.t, acc.t, w);
  out.across = mix(cand.across, acc.across, w);
  let tmix = mix(cand.tang, acc.tang, w);
  out.tang = tmix / max(length(tmix), 1e-5);
  out.nail_d = min(cand.nail_d, acc.nail_d);
  out.knuckle_bump = mix(cand.knuckle_bump, acc.knuckle_bump, w);
  out.is_rear = mix(cand.is_rear, acc.is_rear, w);

  // Dark matte ink separation valley strictly past the palm knuckles (t > 0.28)
  let sep_cand = smoothstep(0.28, 0.58, cand.t);
  let sep_acc = smoothstep(0.28, 0.58, acc.t);
  let g_cand = select(1.0, 0.28 + 0.72 * smoothstep(0.0, 0.011, max(acc.d, 0.0)), acc.d < 0.016);
  let g_acc = select(1.0, 0.28 + 0.72 * smoothstep(0.0, 0.011, max(cand.d, 0.0)), cand.d < 0.016);
  out.ao = mix(min(cand.ao, mix(1.0, g_cand, sep_cand)), min(acc.ao, mix(1.0, g_acc, sep_acc)), w);
  return out;
}

fn eval_spatial_ridge3(q_in: vec3<f32>) -> f32 {
  var q = q_in;
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * (r * r);
    norm = norm + amp;
    q = vec3<f32>(
      q.x * 1.72 - q.y * 0.94 + 3.1,
      q.x * 0.94 + q.y * 1.72 - 1.7,
      q.z * 1.55 + q.x * 0.45 + 2.3
    );
    amp = amp * 0.52;
  }
  return acc / max(norm, 1e-4);
}

// Angular shattered quartz Voronoi facet field for fractured glacial crystal.
fn eval_crystal_voronoi(p: vec2<f32>, phase: f32) -> vec2<f32> {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  var cid = 0.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let rnd = bm_hash22(i + g);
      let o = 0.5 + 0.44 * sin(phase + BM_TAU * rnd);
      let dv = g + o - f;
      let d = mix(length(dv), (abs(dv.x) + abs(dv.y)) * 0.72, 0.36);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cid = rnd.x;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return vec2<f32>(1.0 - smoothstep(0.0, 0.22, f2 - f1), cid);
}

fn eval_ul_rear(p: vec2<f32>) -> BoneSample {
  // High-arched angular upper finger: sharp knuckle crest rising to (0.35, 0.27) then hooking to spike
  let arch_up = eval_qbez_bone(p, rpt(0.312, 0.344), rpt(0.332, 0.285), rpt(0.376, 0.258), 0.029, 0.026, 0.023, 1.1, 0.0, 1.0);
  let arch_in = eval_qbez_bone(p, rpt(0.376, 0.258), rpt(0.438, 0.264), rpt(0.494, 0.286), 0.023, 0.019, 0.014, 1.2, 1.0, 1.0);
  let heel = eval_qbez_bone(p, rpt(0.282, 0.376), rpt(0.254, 0.446), rpt(0.320, 0.502), 0.028, 0.026, 0.016, 1.5, 0.0, 1.0);
  return union_smooth_bone(union_smooth_bone(arch_up, arch_in, 0.014), heel, 0.016);
}

fn eval_ul_front(p: vec2<f32>) -> BoneSample {
  // Heavy angular dorsal palm/knuckle mass at upper-left
  let palm = eval_qbez_bone(p, rpt(0.326, 0.350), rpt(0.256, 0.398), rpt(0.274, 0.470), 0.036, 0.039, 0.027, 2.0, 0.0, 0.0);
  // Lower curled foreground finger framing the central cerulean glacier heart
  let lower_f = eval_qbez_bone(p, rpt(0.270, 0.415), rpt(0.298, 0.482), rpt(0.394, 0.514), 0.030, 0.027, 0.015, 3.0, 1.0, 0.0);
  // Outermost pinky/heel curve hugging just above the left horizontal spike
  let outer_f = eval_qbez_bone(p, rpt(0.264, 0.458), rpt(0.274, 0.502), rpt(0.344, 0.514), 0.021, 0.017, 0.011, 3.6, 0.0, 0.0);
  // Prominent foreground diagonal index finger sweeping directly to top-left of eye aperture
  let idx_f = eval_qbez_bone(p, rpt(0.314, 0.348), rpt(0.400, 0.390), rpt(0.472, 0.456), 0.032, 0.027, 0.015, 4.0, 1.0, 0.0);

  var h = union_smooth_bone(palm, lower_f, 0.020);
  h = union_smooth_bone(h, outer_f, 0.014);
  h = union_smooth_bone(h, idx_f, 0.015);
  return h;
}

fn eval_lr_rear(p: vec2<f32>) -> BoneSample {
  // Upper-right curled dark finger tucked sharply above the right horizontal spike
  let ur_f = eval_qbez_bone(p, rpt(0.692, 0.454), rpt(0.668, 0.408), rpt(0.604, 0.442), 0.022, 0.020, 0.012, 6.0, 1.0, 1.0);
  // Bottom curled thumb wrapping behind the lower vertical spike
  let bot_t = eval_qbez_bone(p, rpt(0.578, 0.648), rpt(0.482, 0.680), rpt(0.392, 0.626), 0.025, 0.022, 0.012, 7.0, 1.0, 1.0);
  return layer_front_bone(ur_f, bot_t);
}

fn eval_lr_front(p: vec2<f32>) -> BoneSample {
  // Three sculptural, thick diagonal foreground fingers sweeping up-left across the star
  // Left-most bold finger touching lower-right rim of the white diamond
  let f1 = eval_qbez_bone(p, rpt(0.624, 0.672), rpt(0.576, 0.614), rpt(0.526, 0.556), 0.031, 0.028, 0.018, 8.0, 1.0, 0.0);
  // Center bold finger touching bottom-right edge of the eye socket
  let f2 = eval_qbez_bone(p, rpt(0.686, 0.638), rpt(0.624, 0.580), rpt(0.562, 0.525), 0.032, 0.028, 0.018, 9.0, 1.0, 0.0);
  // Right diagonal finger sweeping across right horizontal arm base (slight gap to reveal cyan crack)
  let f3 = eval_qbez_bone(p, rpt(0.742, 0.564), rpt(0.680, 0.520), rpt(0.612, 0.484), 0.028, 0.024, 0.016, 10.0, 1.0, 0.0);
  // Smooth lower-right dorsal knuckle ridge binding roots cleanly
  let palm = eval_qbez_bone(p, rpt(0.632, 0.674), rpt(0.692, 0.632), rpt(0.738, 0.564), 0.028, 0.029, 0.023, 11.0, 0.0, 0.0);

  var h = layer_front_bone(f1, f2);
  h = layer_front_bone(h, f3);
  h = union_smooth_bone(h, palm, 0.024);
  return h;
}

// Sculpted shattered glacial ice pockets tucked between fingers and piercing behind star.
fn eval_ice_field(p_ul: vec2<f32>, p_lr: vec2<f32>, p_raw: vec2<f32>, w0: f32) -> vec2<f32> {
  let jag = (bm_vnoise3(vec3<f32>(p_raw * 24.0, 1.5)) - 0.5) * 0.0095
          + (bm_vnoise3(vec3<f32>(p_raw * 52.0, 4.2 + 0.08 * sin(w0))) - 0.5) * 0.0042;

  var d = 1e4;
  // Pocket 1: inner crescent beneath upper-left arched finger
  d = smin(d, eval_qbez_bone(p_ul, rpt(0.332, 0.340), rpt(0.376, 0.314), rpt(0.432, 0.366), 0.020, 0.026, 0.022, 0.0, 0.0, 0.0).d, 0.022);
  // Pocket 2: blazing cerulean heart framed between index and lower curled finger
  d = smin(d, eval_qbez_bone(p_ul, rpt(0.310, 0.422), rpt(0.358, 0.446), rpt(0.418, 0.438), 0.044, 0.048, 0.036, 0.0, 0.0, 0.0).d, 0.026);
  d = smin(d, eval_qbez_bone(p_ul, rpt(0.312, 0.488), rpt(0.358, 0.502), rpt(0.405, 0.482), 0.018, 0.022, 0.026, 0.0, 0.0, 0.0).d, 0.020);
  // Thin pale cyan webbing hugging the underside of the top arch
  d = smin(d, eval_qbez_bone(p_ul, rpt(0.348, 0.302), rpt(0.398, 0.288), rpt(0.438, 0.292), 0.010, 0.014, 0.010, 0.0, 0.0, 0.0).d, 0.016);

  // Pocket 3: upper-right translucent glacial crystal digit pointing up-right
  let d_dig = eval_qbez_bone(p_lr, rpt(0.514, 0.420), rpt(0.580, 0.384), rpt(0.642, 0.366), 0.028, 0.024, 0.015, 0.0, 0.0, 0.0).d;
  d = smin(d, d_dig, 0.018);

  // Pocket 4: right webbing between curled upper-right finger & diagonal foreground fingers
  d = smin(d, eval_qbez_bone(p_lr, rpt(0.556, 0.478), rpt(0.628, 0.466), rpt(0.682, 0.466), 0.040, 0.036, 0.022, 0.0, 0.0, 0.0).d, 0.024);
  d = smin(d, eval_qbez_bone(p_lr, rpt(0.592, 0.525), rpt(0.664, 0.512), rpt(0.718, 0.538), 0.036, 0.030, 0.018, 0.0, 0.0, 0.0).d, 0.022);

  // Pocket 5: lower-center shattered glacier around bottom vertical spike inside curled thumb
  d = smin(d, eval_qbez_bone(p_lr, rpt(0.438, 0.592), rpt(0.490, 0.592), rpt(0.536, 0.592), 0.048, 0.052, 0.046, 0.0, 0.0, 0.0).d, 0.026);
  d = smin(d, eval_qbez_bone(p_lr, rpt(0.428, 0.638), rpt(0.478, 0.650), rpt(0.538, 0.640), 0.028, 0.036, 0.030, 0.0, 0.0, 0.0).d, 0.022);

  let ice_dig_m = 1.0 - smoothstep(-0.004, 0.008, d_dig + jag * 0.5);
  return vec2<f32>(d + jag, ice_dig_m);
}

// Monumental razor-taut 4-pt diamond star hugging the carved almond obsidian eye aperture.
fn eval_star(p: vec2<f32>, t_phase: f32) -> vec4<f32> {
  let c = rpt(0.501, 0.495);
  let q = p - c;
  let breath = 1.0 + 0.010 * sin(t_phase);

  // Vertical razor needles: top tip uy=0.067 (-0.499), bottom tip uy=0.909 (+0.483)
  let v_len = select(0.499 * breath, 0.483 * breath, q.y > 0.0);
  let v_t = clamp(abs(q.y) / v_len, 0.0, 1.0);
  let v_hw = (0.00045 + 0.036 * pow(1.0 - v_t, 1.44) + 0.028 * exp(-bm_sq(q.y / 0.140))) * select(0.0, 1.0, abs(q.y) < v_len);
  let d_v = select(length(vec2<f32>(abs(q.x), abs(q.y) - v_len)), abs(q.x) - v_hw, abs(q.y) < v_len);

  // Horizontal razor needles: left tip ux=0.150 (-0.351), right tip ux=0.854 (+0.353)
  let h_len = 0.352 * breath;
  let h_t = clamp(abs(q.x) / h_len, 0.0, 1.0);
  let h_hh = (0.00038 + 0.021 * pow(1.0 - h_t, 1.66) + 0.026 * exp(-bm_sq(q.x / 0.125))) * select(0.0, 1.0, abs(q.x) < h_len);
  let d_h = select(length(vec2<f32>(abs(q.x) - h_len, abs(q.y))), abs(q.y) - h_hh, abs(q.x) < h_len);

  // Concave taut diamond waist enveloping the eye with graceful flared shoulders
  let qa = abs(q);
  let waist_raw = pow(qa.x / 0.136, 0.72) + pow(qa.y / 0.134, 0.72) - 1.0;
  let d_waist = waist_raw * 0.092;

  let qe = p - rpt(0.502, 0.503);
  let eye_ring = (pow(abs(qe.x) / 0.120, 1.46) + pow(abs(qe.y) / 0.094, 1.80) - 1.0) * 0.058;
  let d_star_outer = smin(min(d_v, d_h), smin(d_waist, eye_ring, 0.024), 0.026);

  // Carved horizontal almond-diamond eye aperture (pitch-black core!)
  let ex_n = abs(qe.x) / 0.090;
  let ey_n = abs(qe.y) / 0.062;
  let d_eye = (pow(ex_n, 1.20) + pow(ey_n, 1.72) - 1.0) * 0.044;

  // Sharp luminous white pinpoint pupil aligned to reference (0.503, 0.509)
  let qp = p - rpt(0.503, 0.509);
  let pulse = 1.0 + 0.14 * sin(t_phase * 2.0);
  let d_pupil = (pow(abs(qp.x) / (0.0102 * pulse), 1.32) + pow(abs(qp.y) / (0.0158 * pulse), 1.32) - 1.0) * 0.010;

  let ridge_v = exp(-abs(q.x) * 240.0) * smoothstep(0.065, 0.14, abs(q.y));
  let ridge_h = exp(-abs(q.y) * 240.0) * smoothstep(0.085, 0.15, abs(q.x));
  let bevel = clamp(ridge_v + ridge_h, 0.0, 1.0);

  return vec4<f32>(d_star_outer, d_eye, d_pupil, bevel);
}

fn shade_hand(
  b: BoneSample,
  p: vec2<f32>,
  grad: vec2<f32>,
  hand_axis: vec2<f32>,
  star_center: vec2<f32>,
  ice_a: f32,
  d_ice: f32,
  t_z: vec2<f32>
) -> vec3<f32> {
  let g_len = max(length(grad), 1e-5);
  let gn = grad / g_len;

  // Matte chalky flat-top painterly plane normal (low gloss, broad velvety catch!)
  let edge_t = clamp(-b.d / 0.022, 0.0, 1.0);
  let nz = sqrt(max(1.0 - bm_sq(1.0 - edge_t * 0.92), 0.18));
  let n = bm_safe_norm(vec3<f32>(gn.x * (1.0 - edge_t * 0.65), gn.y * (1.0 - edge_t * 0.65), nz));

  // Pure hand-aligned brush coordinates: mathematically impossible to form rotated seam bands across palm junctions!
  let b_dir = hand_axis;
  let b_perp = vec2<f32>(-b_dir.y, b_dir.x);
  let bu = dot(p, b_dir) * 26.0;
  let bv = dot(p, b_perp) * 78.0;

  let brush_a = bm_vnoise3(vec3<f32>(bu, bv, 1.3 + t_z.x * 0.06));
  let brush_b = eval_spatial_ridge3(vec3<f32>(bu * 0.85 + 2.7, bv * 0.55 - 1.9, 3.2 + t_z.y * 0.05));
  let grit = bm_vnoise3(vec3<f32>(p * 95.0, 5.1)); // fine matte dry-brush canvas tooth!
  let dab = bm_vnoise3(vec3<f32>(p * 24.0, 2.2));
  let gouache = smoothstep(0.28, 0.78, brush_a * 0.48 + brush_b * 0.36 + grit * 0.16);

  // Velvety matte charcoal-indigo ink base (outer silhouette crisp against obsidian void)
  let ink_base = vec3<f32>(0.0040, 0.0068, 0.0155);
  let slate_plane = vec3<f32>(0.020, 0.032, 0.058);
  var col = mix(ink_base, slate_plane, smoothstep(0.26, 0.84, dab * 0.65 + grit * 0.35) * 0.72);

  // Dusty desaturated matte terracotta-umber strokes (calibrated for AgX Punchy so zero glossy maroon!)
  let warm_key = bm_safe_norm(vec3<f32>(-0.22, -0.45, 0.86));
  let dorsal = smoothstep(0.20, 0.80, dot(n, warm_key)) * (0.42 + 0.58 * (1.0 - smoothstep(0.22, 0.96, abs(b.across))));
  let end_fade = (0.58 + 0.42 * smoothstep(0.0, 0.22, b.t)) * (1.0 - smoothstep(0.75, 0.95, b.t));
  let rear_mul = mix(1.0, 0.38, b.is_rear);
  let cu_env = dorsal * end_fade * rear_mul * (0.50 + 0.50 * edge_t);

  // High G/B balance produces authentic chalky burnt-umber / dusty rose-copper rather than burgundy latex!
  let cu_deep = vec3<f32>(0.078, 0.044, 0.048);
  let cu_mid = vec3<f32>(0.245, 0.130, 0.136);
  let cu_hi = vec3<f32>(0.425, 0.228, 0.220);
  let stroke_w = clamp(cu_env * (0.32 + 0.96 * gouache) + b.knuckle_bump * 0.18 * gouache * rear_mul * edge_t, 0.0, 1.0);
  let cu_col = mix(cu_deep, mix(cu_mid, cu_hi, smoothstep(0.22, 0.84, brush_b * 0.65 + grit * 0.35)), smoothstep(0.16, 0.84, stroke_w));
  col = mix(col, cu_col, stroke_w * smoothstep(0.0, 0.32, edge_t));

  // Crisp deep matte ink crease separating parallel foreground fingers
  col = col * b.ao;

  // Dark charcoal fingernail plates with restrained matte-cool highlight sliver
  let nail_m = 1.0 - smoothstep(-0.0014, 0.0014, b.nail_d);
  let nail_col = vec3<f32>(0.008, 0.012, 0.024) + vec3<f32>(0.055, 0.095, 0.155) * pow(max(n.z, 0.0), 4.0) * (0.45 + 0.55 * grit);
  col = mix(col, nail_col, nail_m * 0.88);

  // Tight glacial-cyan Fresnel edge light strictly where fingers border ice pockets / star radiance
  let to_star = bm_safe_norm(vec3<f32>(star_center.x - p.x, star_center.y - p.y, 0.05));
  let face_star = smoothstep(0.10, 0.86, dot(vec3<f32>(gn, 0.0), vec3<f32>(to_star.xy, 0.0)));
  let ice_touch = exp(-max(d_ice, 0.0) * 62.0) * (0.35 + 0.65 * ice_a);
  let rim_razor = exp(-max(-b.d, 0.0) * 260.0);
  let rim_str = rim_razor * max(face_star * ice_touch * 1.15, ice_touch * 0.52);
  let rim_col = mix(vec3<f32>(0.015, 0.36, 0.94), vec3<f32>(0.48, 0.92, 1.22), rim_razor * ice_touch);
  col = col + rim_col * rim_str * (1.25 + 0.35 * b.is_rear);

  // Subtle cold edge whisper on outer dark silhouettes so fingers never vanish into void
  let outer_whisper = exp(-max(-b.d, 0.0) * 340.0) * (1.0 - ice_touch) * 0.055;
  col = col + vec3<f32>(0.09, 0.22, 0.42) * outer_whisper;

  return col;
}

fn bone_grad_ul_rear(p: vec2<f32>) -> vec2<f32> {
  let e = 0.0020;
  return vec2<f32>(eval_ul_rear(p + vec2<f32>(e, 0.0)).d - eval_ul_rear(p - vec2<f32>(e, 0.0)).d,
                   eval_ul_rear(p + vec2<f32>(0.0, e)).d - eval_ul_rear(p - vec2<f32>(0.0, e)).d);
}
fn bone_grad_ul_front(p: vec2<f32>) -> vec2<f32> {
  let e = 0.0020;
  return vec2<f32>(eval_ul_front(p + vec2<f32>(e, 0.0)).d - eval_ul_front(p - vec2<f32>(e, 0.0)).d,
                   eval_ul_front(p + vec2<f32>(0.0, e)).d - eval_ul_front(p - vec2<f32>(0.0, e)).d);
}
fn bone_grad_lr_rear(p: vec2<f32>) -> vec2<f32> {
  let e = 0.0020;
  return vec2<f32>(eval_lr_rear(p + vec2<f32>(e, 0.0)).d - eval_lr_rear(p - vec2<f32>(e, 0.0)).d,
                   eval_lr_rear(p + vec2<f32>(0.0, e)).d - eval_lr_rear(p - vec2<f32>(0.0, e)).d);
}
fn bone_grad_lr_front(p: vec2<f32>) -> vec2<f32> {
  let e = 0.0020;
  return vec2<f32>(eval_lr_front(p + vec2<f32>(e, 0.0)).d - eval_lr_front(p - vec2<f32>(e, 0.0)).d,
                   eval_lr_front(p + vec2<f32>(0.0, e)).d - eval_lr_front(p - vec2<f32>(0.0, e)).d);
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let px = 1.0 / min_d;
  let aa = px * 1.15;
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);

  // Seamless 4.80s loop (60 frames @ 0.08s)
  let t = u.u0.x * max(u.u1.x, 1.0);
  let w0 = BM_TAU * t / LOOP_S;
  let t_z = vec2<f32>(cos(w0), sin(w0));

  var col = vec3<f32>(0.00012, 0.00018, 0.00032);
  var bmask = 0.0;

  if (abs(p.x) > 0.42 || abs(p.y) > 0.56) {
    var out_fast: FragOut;
    out_fast.color = vec4<f32>(col, 1.0);
    out_fast.bloom_mask = 0.0;
    return out_fast;
  }

  let star_c = rpt(0.501, 0.495);
  let ul_shift = vec2<f32>(-0.0032 * sin(w0), 0.0038 * sin(w0));
  let lr_shift = -ul_shift;
  let p_ul = star_c + rot2(p - star_c - ul_shift, 0.013 * sin(w0));
  let p_lr = star_c + rot2(p - star_c - lr_shift, -0.013 * sin(w0));
  let ul_axis = normalize(vec2<f32>(0.76, 0.65));
  let lr_axis = normalize(vec2<f32>(-0.75, -0.66));

  let ice_res = eval_ice_field(p_ul, p_lr, p, w0);
  let d_ice = ice_res.x;
  let ice_dig_m = ice_res.y;
  let ice_a = 1.0 - smoothstep(-aa * 1.1, aa * 1.4, d_ice);

  if (d_ice < 0.032) {
    let halo = exp(-max(d_ice, 0.0) * 145.0) * 0.28;
    col = col + vec3<f32>(0.004, 0.052, 0.22) * halo;
  }

  let ul_rear = eval_ul_rear(p_ul);
  let lr_rear = eval_lr_rear(p_lr);
  let ul_front = eval_ul_front(p_ul);
  let lr_front = eval_lr_front(p_lr);

  // Layer 1: Luminous deep-cobalt to electric-cyan fractured glacial crystal pockets
  if (ice_a > 0.001) {
    let warp_n = vec2<f32>(
      bm_vnoise3(vec3<f32>(p * 13.0, t_z.x * 0.26)),
      bm_vnoise3(vec3<f32>(p * 13.0 + vec2<f32>(5.9, 8.3), t_z.y * 0.26))
    ) - vec2<f32>(0.5);
    let q_ice = p + warp_n * 0.026;

    let v1 = eval_crystal_voronoi(q_ice * 15.0, 0.7);
    let v2 = eval_crystal_voronoi(q_ice * 30.0 + vec2<f32>(4.1, 2.3), 1.9);
    let turb = eval_spatial_ridge3(vec3<f32>(q_ice * 14.0, 2.1 + t_z.x * 0.16));
    let fine = eval_spatial_ridge3(vec3<f32>(q_ice * 32.0, -1.2 + t_z.y * 0.16));

    let r_star = length(p - star_c);
    let core_glow = exp(-r_star * 5.2);
    let facet_tone = v1.y * 0.50 + turb * 0.50;
    let crack = clamp(v1.x * pow(max(fine, 0.0), 0.70) * 1.05 + v2.x * 0.50 * turb, 0.0, 1.15);
    let shimmer = 0.90 + 0.14 * sin(w0 * 2.0 + r_star * 20.0 + v1.y * 6.28318);

    // Rich electric glacier palette — jewel cobalt shadows, vivid azure midtones, blazing cyan veins!
    let c_cobalt = vec3<f32>(0.0020, 0.045, 0.28);
    let c_azure = vec3<f32>(0.012, 0.32, 1.15);
    let c_cyan = vec3<f32>(0.055, 0.98, 1.62);
    let c_ice_hi = vec3<f32>(0.96, 1.48, 1.88);

    var ice_col = mix(c_cobalt, c_azure, smoothstep(0.14, 0.74, facet_tone * 0.72 + core_glow * 0.66));
    let d_any_f = min(min(ul_rear.d, lr_rear.d), min(ul_front.d, lr_front.d));
    let pocket_depth = smoothstep(-0.002, 0.018, d_any_f);
    ice_col = ice_col * (0.55 + 0.45 * pocket_depth);

    ice_col = mix(ice_col, c_cyan, smoothstep(0.24, 0.84, crack * 0.92 + core_glow * 0.56 + fine * 0.32) * shimmer);
    ice_col = ice_col + c_ice_hi * pow(max(crack, 0.0), 2.8) * 1.18 * shimmer;

    let f_rim = exp(-max(d_any_f, 0.0) * 125.0);
    ice_col = ice_col + vec3<f32>(0.22, 0.90, 1.42) * f_rim * 0.80;

    if (ice_dig_m > 0.01) {
      let dig_bevel = smoothstep(0.18, 0.90, fine * 0.62 + turb * 0.38);
      ice_col = mix(ice_col, ice_col * 1.24 + vec3<f32>(0.06, 0.52, 1.15) * dig_bevel, ice_dig_m * 0.62);
    }

    col = mix(col, ice_col, ice_a);
    bmask = max(bmask, ice_a * clamp(0.16 + crack * 0.44 + core_glow * 0.24, 0.0, 0.65));
  }

  // Layer 2: Rear fingers (behind the star spikes!)
  let ul_r_a = 1.0 - smoothstep(-aa, aa, ul_rear.d);
  if (ul_r_a > 0.001) {
    let hc = shade_hand(ul_rear, p_ul, bone_grad_ul_rear(p_ul), ul_axis, star_c, ice_a, d_ice, t_z);
    col = mix(col, hc, ul_r_a);
    bmask = mix(bmask, 0.0, ul_r_a * 0.96);
  }
  let lr_r_a = 1.0 - smoothstep(-aa, aa, lr_rear.d);
  if (lr_r_a > 0.001) {
    let hc = shade_hand(lr_rear, p_lr, bone_grad_lr_rear(p_lr), lr_axis, star_c, ice_a, d_ice, t_z);
    col = mix(col, hc, lr_r_a);
    bmask = mix(bmask, 0.0, lr_r_a * 0.96);
  }

  // Layer 3: Monumental razor-taut 4-point white diamond star + obsidian eye aperture
  let st = eval_star(p, w0);
  let d_star = st.x;
  let d_eye = st.y;
  let d_pupil = st.z;
  let bevel = st.w;

  let star_outer_a = 1.0 - smoothstep(-aa * 0.8, aa * 1.0, d_star);
  let eye_void_a = 1.0 - smoothstep(-aa * 0.9, aa * 1.5, d_eye);
  let sclera_a = star_outer_a * (1.0 - eye_void_a);

  if (sclera_a > 0.001) {
    let st_grain = bm_vnoise3(vec3<f32>(p * vec2<f32>(48.0, 24.0), t_z.x * 0.10));
    let rim_edge = 1.0 - smoothstep(0.0, 0.011, -d_star);
    let eye_bevel = exp(-max(d_eye, 0.0) * 145.0);
    // Crisp high-energy pure HDR white blades (5.2..6.2 peak)
    let lum_core = 5.3 + 1.0 * bevel + 0.28 * (st_grain - 0.5) - 0.65 * rim_edge;
    var star_col = vec3<f32>(0.97, 0.99, 1.03) * lum_core;
    star_col = mix(star_col, vec3<f32>(0.58, 0.88, 1.24) * 2.05, rim_edge * 0.24);
    star_col = mix(star_col, vec3<f32>(0.50, 0.62, 0.78) * 1.65, eye_bevel * 0.34);

    let ao_f = min(ul_front.d, lr_front.d);
    let star_ao = smoothstep(-0.001, 0.015, ao_f);
    star_col = star_col * (0.45 + 0.55 * star_ao);

    col = mix(col, star_col, sclera_a);
    let eye_protect = smoothstep(0.0, 0.022, d_eye);
    bmask = mix(bmask, clamp((0.72 + 0.24 * bevel) * eye_protect, 0.0, 0.96), sclera_a);
  }

  // Carved pitch-black eye aperture (pure obsidian void!)
  if (eye_void_a > 0.001) {
    let inner_rim = exp(-max(-d_eye, 0.0) * 185.0);
    let eye_bg = vec3<f32>(0.00008, 0.00010, 0.00018) + vec3<f32>(0.012, 0.030, 0.060) * inner_rim * 0.35;
    col = mix(col, eye_bg, eye_void_a);
    bmask = mix(bmask, 0.0, eye_void_a);
  }

  // Razor glowing white pinpoint pupil inside the void eye
  let pupil_glow = exp(-max(d_pupil, 0.0) * 135.0);
  let pupil_a = 1.0 - smoothstep(-aa * 0.7, aa * 1.1, d_pupil);
  if (pupil_glow > 0.005 || pupil_a > 0.001) {
    let p_col = vec3<f32>(0.92, 0.98, 1.05) * (pupil_a * 6.2 + pupil_glow * 0.75);
    col = col + p_col * eye_void_a;
    bmask = max(bmask, (pupil_a * 0.98 + pupil_glow * 0.35) * eye_void_a);
  }

  // Layer 4: Foreground grasping hands (sweeping IN FRONT of the star!)
  let ul_f_a = 1.0 - smoothstep(-aa, aa, ul_front.d);
  if (ul_f_a > 0.001) {
    let hc = shade_hand(ul_front, p_ul, bone_grad_ul_front(p_ul), ul_axis, star_c, ice_a, d_ice, t_z);
    col = mix(col, hc, ul_f_a);
    bmask = mix(bmask, 0.0, ul_f_a * 0.94);
  }
  let lr_f_a = 1.0 - smoothstep(-aa, aa, lr_front.d);
  if (lr_f_a > 0.001) {
    let hc = shade_hand(lr_front, p_lr, bone_grad_lr_front(p_lr), lr_axis, star_c, ice_a, d_ice, t_z);
    col = mix(col, hc, lr_f_a);
    bmask = mix(bmask, 0.0, lr_f_a * 0.94);
  }

  var out: FragOut;
  out.color = vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
  out.bloom_mask = clamp(bmask, 0.0, 1.0);
  return out;
}
