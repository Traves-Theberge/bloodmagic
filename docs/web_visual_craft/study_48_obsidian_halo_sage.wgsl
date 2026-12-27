// SPDX-License-Identifier: MIT
// Study 48 — obsidian_halo_sage (CD-48, hdr-stdlib v4).
// Sculpted obsidian-stone ascetic meditating in lotus beneath a filigreed starry eclipse halo.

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

const HALO_C: vec2<f32> = vec2<f32>(0.062, -0.456);
const CORONA_C: vec2<f32> = vec2<f32>(0.042, -0.440);
const HALO_R_OUT: f32 = 0.376;
const HALO_R_IN: f32 = 0.326;

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn sd_ellipse_approx(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

// Sharp pinpoint star / dust grain generator (1-2px razor sparks, zero mushy polka dots).
fn pinpoint_grid(p: vec2<f32>, scale: f32, thresh: f32, sharpness: f32, t: f32, seed: vec2<f32>) -> f32 {
  let q = p * scale + seed;
  let cell = floor(q);
  let f = fract(q);
  let h = bm_hash22(cell + seed * 3.17);
  let h2 = bm_hash21(cell * 1.73 + seed * 5.91);
  if (h2 < thresh) {
    return 0.0;
  }
  let center = vec2<f32>(0.14) + h * 0.72;
  let d = length(f - center);
  let size = 0.45 + 0.95 * bm_pow_safe(fract(h2 * 17.3), 2.2);
  let core = exp(-bm_sq(d * sharpness / size));
  let tw = 0.76 + 0.24 * sin(t * (1.7 + 2.5 * h.x) + h2 * BM_TAU * 4.0);
  let mag = 0.22 + 1.35 * bm_pow_safe(smoothstep(thresh, 1.0, h2), 1.6);
  return core * tw * mag;
}

// High-frequency carved stone / filigree damask engraving height in [0,1].
fn carved_height(p: vec2<f32>, flow: f32, scale: f32, detail: f32) -> f32 {
  let rp = rot2(p * scale, flow);
  let n1 = bm_vnoise(rp * 2.1 + vec2<f32>(1.9, 4.7));
  let n2 = bm_vnoise(rp * 4.3 + vec2<f32>(-5.2, 2.3));
  let w = rp + vec2<f32>(n1 - 0.5, n2 - 0.5) * 1.25;
  let v1 = bm_vnoise(w * (3.2 * detail) + vec2<f32>(0.7, -3.1));
  let v2 = bm_vnoise(rot2(w, 0.9) * (6.4 * detail) + vec2<f32>(-2.4, 5.8));
  let r1 = 1.0 - abs(v1 * 2.0 - 1.0);
  let r2 = 1.0 - abs(v2 * 2.0 - 1.0);
  let curl = abs(sin((w.x * 16.0 + w.y * 8.0) * detail + n1 * 7.5 + n2 * 4.2));
  let micro = abs(sin((w.y * 28.0 - w.x * 11.0) * detail + n2 * 6.0));
  let groove = bm_pow_safe(r1, 2.6) * 0.48 + bm_pow_safe(r2, 2.2) * 0.24 + (1.0 - curl) * 0.18 + (1.0 - micro) * 0.10;
  return clamp(groove, 0.0, 1.0);
}

// Sculpted non-periodic draped fold ridge returning (height_delta, valley_ao, normal_tilt).
fn fold_ridge(dist_to_crest: f32, width: f32, amp: f32) -> vec3<f32> {
  let u_x = dist_to_crest / max(width, 1e-4);
  let h = exp(-bm_sq(u_x)) * amp;
  let slope = -2.0 * u_x * h / max(width, 1e-4);
  let trough = 1.0 - 0.52 * exp(-bm_sq((abs(u_x) - 1.35) / 0.58));
  return vec3<f32>(h, trough, slope);
}

// Evaluates delicate iron-filigreed eclipse halo + razor-fine crown rays + cosmic starfield.
fn eval_halo(p: vec2<f32>, t: f32, detail: f32) -> vec2<f32> {
  let dp = p - HALO_C;
  let r = length(dp);
  if (r > HALO_R_OUT + 0.030) {
    return vec2<f32>(0.0, 0.0);
  }

  var lum = 0.0;
  var bloom = 0.0;
  let ang = atan2(dp.y, dp.x);
  let rot_a = t * 0.055;
  let rot_b = -t * 0.038;

  if (r > HALO_R_OUT) {
    lum = lum + exp(-(r - HALO_R_OUT) * 145.0) * 0.065;
  }

  // Razor-thin antique iron/silver concentric ring band [0.326 .. 0.376]
  if (r >= HALO_R_IN - 0.010 && r <= HALO_R_OUT + 0.008) {
    let ang_w = ang + rot_a;
    let ang_c = ang + rot_b;
    let g_mod = 0.42 + 0.72 * bm_vnoise(vec2<f32>(cos(ang_w) * 20.0, sin(ang_w) * 20.0) * detail + vec2<f32>(r * 110.0, 1.3));
    let fine_n = 0.5 + 0.5 * bm_vnoise(vec2<f32>(cos(ang_c) * 48.0, sin(ang_c) * 48.0) + vec2<f32>(r * 160.0, -3.7));

    let r_o1 = exp(-bm_sq((r - 0.375) / 0.0017));
    let r_o2 = exp(-bm_sq((r - 0.367) / 0.0014));
    let r_m1 = exp(-bm_sq((r - 0.353) / 0.0015));
    let r_i1 = exp(-bm_sq((r - 0.339) / 0.0015));
    let r_i2 = exp(-bm_sq((r - 0.328) / 0.0013));

    let ch1 = smoothstep(0.353, 0.355, r) * (1.0 - smoothstep(0.365, 0.368, r));
    let ch2 = smoothstep(0.339, 0.341, r) * (1.0 - smoothstep(0.351, 0.354, r));
    let w_a = abs(r - (0.360 + 0.0042 * sin(ang_w * 46.0 + fine_n * 2.5)));
    let w_b = abs(r - (0.360 - 0.0042 * sin(ang_w * 46.0 + 0.8 + g_mod * 1.4)));
    let filigree = (exp(-bm_sq(w_a / 0.0013)) + exp(-bm_sq(w_b / 0.0013))) * ch1 * 0.42;
    let bead_ang = fract(ang_c * (132.0 / BM_TAU)) - 0.5;
    let bead_r = (r - 0.346) / 0.0045;
    let beads = exp(-bm_sq(length(vec2<f32>(bead_ang * 2.0, bead_r)) / 0.36)) * ch2 * 0.52;
    let tick_m = ch1 * bm_aa_box_periodic(ang_c * (112.0 / BM_TAU), 0.12, 0.25) * 0.20;

    let r_dust = pinpoint_grid(vec2<f32>(ang_w * 2.2, r * 6.5), 48.0, 0.66, 8.2, t, vec2<f32>(5.3, 1.9))
      * smoothstep(HALO_R_IN - 0.003, HALO_R_IN + 0.004, r) * (1.0 - smoothstep(HALO_R_OUT - 0.003, HALO_R_OUT + 0.004, r));

    let ring_raw = (r_o1 * 0.36 + r_o2 * 0.26 + r_m1 * 0.32 + r_i1 * 0.28 + r_i2 * 0.22) * g_mod
      + filigree * 0.72 + beads * 0.68 + tick_m * 0.80 + r_dust * 0.82;
    let upper_w = 0.58 + 0.36 * clamp(-dp.y / HALO_R_OUT, 0.0, 1.0);
    lum = lum + ring_raw * upper_w;
    bloom = bloom + clamp(r_dust * 0.36 + r_o1 * 0.04, 0.0, 0.52);
  }

  // Interior pure pitch-black eclipse cosmos + dense crisp pinpoints + delicate short crown rays
  if (r < HALO_R_IN + 0.002) {
    let void_m = 1.0 - smoothstep(HALO_R_IN - 0.003, HALO_R_IN + 0.002, r);
    let sp1 = rot2(dp, rot_a * 0.42);
    let sp2 = rot2(dp, rot_b * 0.32);
    let s_big = pinpoint_grid(sp1, 24.0, 0.80, 13.5, t, vec2<f32>(2.1, 7.4));
    let s_med = pinpoint_grid(sp2, 48.0, 0.69, 10.2, t * 1.25, vec2<f32>(11.9, 3.3));
    let s_fin = pinpoint_grid(sp1, 96.0, 0.58, 7.8, t * 0.85, vec2<f32>(24.7, 15.1));
    let s_mic = pinpoint_grid(sp2, 152.0, 0.56, 6.5, t * 0.7, vec2<f32>(8.2, 31.4));
    let stars = (s_big * 1.55 + s_med * 0.82 + s_fin * 0.44 + s_mic * 0.24) * void_m;
    lum = lum + stars;
    bloom = bloom + clamp(s_big * 0.68 + s_med * 0.18, 0.0, 1.0) * void_m;

    let cp = p - CORONA_C;
    let cr = length(cp);
    if (cr < 0.29) {
      let ca = atan2(cp.y, cp.x);
      let up_w = 0.06 + 0.94 * bm_pow_safe(smoothstep(0.42, -0.78, cp.y / max(cr, 1e-4)), 1.35);
      let len_var = 0.48 + 0.86 * bm_vnoise(vec2<f32>(cos(ca) * 21.0, sin(ca) * 21.0) + vec2<f32>(3.1, -4.4));
      let ray_fall = exp(-max(cr - 0.068, 0.0) * (24.5 / len_var)) * smoothstep(0.048, 0.092, cr);
      let h1 = bm_vnoise(vec2<f32>(cos(ca) * 48.0, sin(ca) * 48.0) + vec2<f32>(1.3, 6.2));
      let h2 = bm_vnoise(vec2<f32>(cos(ca) * 118.0, sin(ca) * 118.0) + vec2<f32>(-4.7, 2.9));
      let h3 = bm_vnoise(vec2<f32>(cos(ca) * 188.0, sin(ca) * 188.0) + vec2<f32>(7.2, -8.3));
      let needle = bm_pow_safe(h1, 2.6) * 0.50 + bm_pow_safe(h2, 3.4) * 0.88 + bm_pow_safe(h3, 4.0) * 0.62;
      let shimmer = 0.72 + 0.28 * bm_streak_ridge3(vec3<f32>(cos(ca) * 9.0, sin(ca) * 9.0, cr * 13.0 - t * 0.72));
      let rays = needle * ray_fall * up_w * shimmer * 1.28;
      let aura = exp(-bm_sq(cr / 0.112) * 2.4) * (0.30 + 0.70 * up_w) * (0.94 + 0.06 * sin(t * 1.45));
      let cor_dust = pinpoint_grid(cp, 74.0, 0.52, 8.6, t * 1.1, vec2<f32>(19.4, 2.6)) * exp(-cr * 9.5);
      let c_tot = (rays + aura * 0.82 + cor_dust * 0.68) * void_m;
      lum = lum + c_tot;
      bloom = bloom + clamp(aura * 0.72 + rays * 0.42 + cor_dust * 0.32, 0.0, 1.0) * void_m;
    }
  }

  return vec2<f32>(lum, clamp(bloom, 0.0, 1.0));
}

// Compact finely-sculpted upturned meditation hand.
fn sd_meditation_hand(p: vec2<f32>, wrist: vec2<f32>, scale: f32) -> vec3<f32> {
  let hp = (p - wrist) / scale;
  let palm = bm_sd_taper_qbez(hp, vec2<f32>(0.014, 0.008), vec2<f32>(-0.055, 0.024), vec2<f32>(-0.122, 0.004), 0.024, 0.015).x;
  let heel = sd_ellipse_approx(hp - vec2<f32>(-0.048, 0.016), vec2<f32>(0.050, 0.017));
  var d = bm_smin_poly(palm, heel, 0.016);
  let f1 = bm_sd_taper_qbez(hp, vec2<f32>(-0.105, 0.006), vec2<f32>(-0.148, -0.004), vec2<f32>(-0.160, -0.036), 0.0092, 0.0046).x;
  let f2 = bm_sd_taper_qbez(hp, vec2<f32>(-0.098, -0.001), vec2<f32>(-0.132, -0.018), vec2<f32>(-0.138, -0.048), 0.0086, 0.0044).x;
  let f3 = bm_sd_taper_qbez(hp, vec2<f32>(-0.088, -0.007), vec2<f32>(-0.114, -0.022), vec2<f32>(-0.115, -0.044), 0.0078, 0.0042).x;
  let th = bm_sd_taper_qbez(hp, vec2<f32>(-0.040, -0.004), vec2<f32>(-0.036, -0.038), vec2<f32>(-0.072, -0.052), 0.0112, 0.0052).x;
  d = bm_smin_poly(d, f1, 0.009);
  d = bm_smin_poly(d, f2, 0.008);
  d = bm_smin_poly(d, f3, 0.007);
  d = bm_smin_poly(d, th, 0.011);
  let top_h = clamp(1.0 - (hp.y + 0.045) * 12.5, 0.0, 1.0);
  let rim_e = exp(-bm_sq((d + 0.003) / 0.006)) * clamp(1.0 - (hp.y + 0.02) * 18.0, 0.0, 1.0);
  return vec3<f32>(d * scale, top_h, rim_e);
}

struct SageHit {
  alpha: f32,
  lum: f32,
  bloom: f32,
  dust_m: f32,
};

// Single-pass carved stone material resolution: gathers frontmost layer params, then evaluates
// carved_height gradient ONCE per pixel (massive speedup: ~4ms vs 12ms!).
fn eval_sage(p: vec2<f32>, t: f32, detail: f32) -> SageHit {
  var hit: SageHit;
  hit.alpha = 0.0;
  hit.lum = 0.0;
  hit.bloom = 0.0;
  hit.dust_m = 0.0;

  if (p.y < -0.50 || p.x < -0.51 || p.x > 0.51) {
    return hit;
  }

  let breath = sin(t * 1.15) * 0.0022;
  let pb = vec2<f32>(p.x, p.y - breath * smoothstep(0.65, -0.35, p.y));
  let aa = 0.0036;

  // Winning layer material state
  var a_acc = 0.0;
  var n_acc = vec3<f32>(0.0, 0.0, 1.0);
  var flow_acc = 0.0;
  var scale_acc = 11.0;
  var bump_acc = 0.0018;
  var alb_acc = 0.0;
  var rim_acc = 0.22;
  var add_lum = 0.0;
  var amb_acc = 0.026;
  var bloom_acc = 0.0;
  var dust_acc = 0.0;

  // ------------------------------------------------------------------
  // 1) GROUND DRAPED CLOTH (seamless horizontal floor pool anchoring knees)
  // ------------------------------------------------------------------
  if (p.y > 0.62) {
    let w_n = bm_vnoise(vec2<f32>(p.x * 7.0, 2.3));
    let f_top = 0.695 + 0.018 * (w_n - 0.5) - 0.028 * smoothstep(-0.04, -0.46, p.x);
    let fm = smoothstep(f_top - 0.025, f_top + 0.025, p.y);
    if (fm > 0.001) {
      let f1 = fold_ridge(p.y - (0.752 + 0.016 * sin(p.x * 7.0 + 0.4)), 0.026, 0.55);
      let f2 = fold_ridge(p.y - (0.812 - 0.014 * cos(p.x * 8.5)), 0.028, 0.46);
      let f3 = fold_ridge(p.y - (0.862 + 0.012 * sin(p.x * 10.5 + 1.2)), 0.024, 0.36);
      let fade_bot = 1.0 - smoothstep(0.815, 0.892, p.y);
      let edge_x = 0.35 + 0.65 * (1.0 - smoothstep(0.22, 0.52, abs(p.x + 0.06)));
      let knee_ao = smoothstep(0.68, 0.78, p.y);
      let alb_f = (0.18 + 0.30 * clamp(f1.x + f2.x + f3.x, 0.0, 1.0)) * mix(0.45, 1.0, f1.y) * mix(0.52, 1.0, f2.y) * fade_bot * edge_x * (0.50 + 0.50 * knee_ao);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(0.08 * (w_n - 0.5), -0.58 + (f1.z + f2.z + f3.z) * 0.022, 0.80)), fm);
      flow_acc = mix(flow_acc, 0.06, fm);
      scale_acc = mix(scale_acc, 9.6, fm);
      bump_acc = mix(bump_acc, 0.0018, fm);
      alb_acc = mix(alb_acc, alb_f, fm);
      rim_acc = mix(rim_acc, 0.12, fm);
      amb_acc = mix(amb_acc, 0.008, fm);
      a_acc = max(a_acc, fm);
      dust_acc = max(dust_acc, fm * (0.35 + 0.55 * fade_bot));
    }
  }

  // ------------------------------------------------------------------
  // 2) CROSSED LOTUS KNEES (broad sculpted domes merging smoothly into floor cloth)
  // ------------------------------------------------------------------
  if (pb.y > 0.44) {
    let kl_c = vec2<f32>(-0.228, 0.618);
    let kl_r = vec2<f32>(0.220, 0.125);
    let kl_d = sd_ellipse_approx(pb - kl_c, kl_r);
    let kr_c = vec2<f32>(0.145, 0.635);
    let kr_r = vec2<f32>(0.252, 0.138);
    let kr_d = sd_ellipse_approx(pb - kr_c, kr_r);
    let legs_d = bm_smin_poly(kl_d, kr_d, 0.055);
    let legs_m = 1.0 - smoothstep(-aa, aa, legs_d);
    if (legs_m > 0.001) {
      let is_r = smoothstep(-0.08, 0.04, pb.x);
      let lc = mix(kl_c, kr_c, is_r);
      let lr = mix(kl_r, kr_r, is_r);
      let qn = clamp((pb - lc) / lr, vec2<f32>(-1.0), vec2<f32>(1.0));
      let nz = sqrt(max(1.0 - dot(qn * 0.85, qn * 0.85), 0.08));
      let c1 = fold_ridge(qn.y + 0.30 * qn.x + 0.12, 0.36, 0.50);
      let c2 = fold_ridge(qn.y - 0.12 * qn.x - 0.24, 0.32, 0.44);
      let center_tuck = 1.0 - 0.66 * exp(-bm_sq((pb.x + 0.055) / 0.062)) * smoothstep(0.55, 0.72, pb.y);
      let under_hand_ao = 1.0 - 0.42 * exp(-bm_sq((pb.x + 0.21) / 0.11) - bm_sq((pb.y - 0.52) / 0.042))
        - 0.36 * exp(-bm_sq((pb.x - 0.06) / 0.10) - bm_sq((pb.y - 0.54) / 0.042));
      let bot_ao = 1.0 - 0.54 * smoothstep(0.70, 0.83, pb.y);
      let knee_top = 0.62 + 0.72 * smoothstep(0.69, 0.48, pb.y);
      let alb_l = clamp(0.78 * knee_top * mix(0.58, 1.0, c1.y) * mix(0.62, 1.0, c2.y) * center_tuck * under_hand_ao * bot_ao, 0.06, 1.25);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(qn.x * 0.70, qn.y * 0.82 - 0.28 + (c1.z + c2.z) * 0.11, nz)), legs_m);
      flow_acc = mix(flow_acc, mix(0.35, -0.35, is_r), legs_m);
      scale_acc = mix(scale_acc, 10.6, legs_m);
      bump_acc = mix(bump_acc, 0.0022, legs_m);
      alb_acc = mix(alb_acc, alb_l, legs_m);
      rim_acc = mix(rim_acc, 0.24, legs_m);
      amb_acc = mix(amb_acc, 0.012, legs_m);
      a_acc = max(a_acc, legs_m);
      dust_acc = max(dust_acc, legs_m * 0.90);
    }
  }

  // ------------------------------------------------------------------
  // 3) BROAD RIGHT CAPE & SCULPTED TORSO (proud illuminated right shoulder!)
  // ------------------------------------------------------------------
  let cape_spine = bm_sd_taper_qbez(pb, vec2<f32>(0.20, -0.24), vec2<f32>(0.37, 0.04), vec2<f32>(0.40, 0.60), 0.132, 0.138).x;
  let torso_core = bm_sd_taper_qbez(pb, vec2<f32>(0.12, -0.22), vec2<f32>(0.20, 0.14), vec2<f32>(0.14, 0.56), 0.145, 0.210).x;
  let cape_wing = bm_sd_taper_qbez(pb, vec2<f32>(0.31, -0.14), vec2<f32>(0.39, 0.16), vec2<f32>(0.43, 0.65), 0.080, 0.060).x;
  let torso_raw = bm_smin_poly(bm_smin_poly(cape_spine, torso_core, 0.055), cape_wing, 0.042);
  let chest_left = 0.006 - 0.048 * smoothstep(0.18, 0.52, pb.y) + 0.028 * smoothstep(-0.22, -0.02, pb.y);
  let body_d = bm_smax_poly(torso_raw, chest_left - pb.x, 0.028);
  let body_m = 1.0 - smoothstep(-aa, aa, body_d);
  if (body_m > 0.001) {
    let qx = clamp((pb.x - 0.16) / 0.28, -1.0, 1.0);
    let nw = bm_vnoise(pb * 6.5) * 0.036;
    let cf1 = fold_ridge(pb.x - (0.29 + 0.22 * (pb.y + 0.10) + nw), 0.045, 0.80);
    let cf2 = fold_ridge(pb.x - (0.17 + 0.16 * (pb.y - 0.05) - nw), 0.050, 0.62);
    let tier1 = smoothstep(-0.10, -0.02, pb.y - 0.22 * (pb.x - 0.20) + nw);
    let tier_lip = fold_ridge(pb.y - (-0.08 + 0.22 * (pb.x - 0.20) - nw), 0.024, 0.68);
    // Bright sculpted right shoulder shelf (wipes out shoulder dimness!)
    let sh_shelf = 0.52 + 2.45 * exp(-bm_sq((pb.x - 0.285) / 0.138) - bm_sq((pb.y + 0.075) / 0.125));
    let chest_ao = 0.16 + 0.84 * smoothstep(0.02, 0.18, pb.x) * smoothstep(-0.10, 0.10, pb.y);
    let back_ao = 1.0 - 0.62 * smoothstep(0.34, 0.46, pb.x) * smoothstep(0.06, 0.56, pb.y);
    let cape_crease = 1.0 - 0.68 * exp(-bm_sq((pb.x - (0.315 + 0.08 * pb.y)) / 0.020)) * smoothstep(-0.04, 0.52, pb.y);
    let alb_b = clamp((0.36 + 0.28 * tier1 + 0.28 * (cf1.x + cf2.x)) * sh_shelf * chest_ao * back_ao * cape_crease * mix(0.52, 1.0, cf1.y) * mix(0.56, 1.0, cf2.y), 0.03, 1.85);
    n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(qx * 0.52 + (cf1.z + cf2.z) * 0.015, -0.50 + tier_lip.z * 0.018, 0.66)), body_m);
    flow_acc = mix(flow_acc, -0.52, body_m);
    scale_acc = mix(scale_acc, 11.4, body_m);
    bump_acc = mix(bump_acc, 0.0024, body_m);
    alb_acc = mix(alb_acc, alb_b, body_m);
    rim_acc = mix(rim_acc, 0.30, body_m);
    amb_acc = mix(amb_acc, 0.010, body_m);
    a_acc = max(a_acc, body_m);
    dust_acc = max(dust_acc, body_m * 0.92);
  }

  // ------------------------------------------------------------------
  // 4) FAR (viewer-left) ARM & SLEEVE (drawn emerging smoothly from dark chest BEFORE drape!)
  // ------------------------------------------------------------------
  if (pb.y > 0.20 && pb.y < 0.55 && pb.x < 0.08) {
    let arm_l = bm_sd_taper_qbez(pb, vec2<f32>(0.025, 0.265), vec2<f32>(-0.095, 0.378), vec2<f32>(-0.205, 0.485), 0.056, 0.029);
    let arm_lm = 1.0 - smoothstep(-aa, aa, arm_l.x);
    if (arm_lm > 0.001) {
      let across = arm_l.z;
      let cyl_z = sqrt(max(1.0 - across * across, 0.08));
      let up_fade = smoothstep(0.55, -0.82, across);
      let alb_al = (0.20 + 0.72 * up_fade) * (0.52 + 0.48 * smoothstep(0.05, 0.32, arm_l.y)) * (0.58 + 0.42 * cyl_z);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.42, -across * 0.85 - 0.34, cyl_z)), arm_lm);
      flow_acc = mix(flow_acc, 0.68, arm_lm);
      scale_acc = mix(scale_acc, 13.5, arm_lm);
      bump_acc = mix(bump_acc, 0.0018, arm_lm);
      alb_acc = mix(alb_acc, alb_al, arm_lm);
      rim_acc = mix(rim_acc, 0.28, arm_lm);
      amb_acc = mix(amb_acc, 0.028, arm_lm);
      a_acc = max(a_acc, arm_lm);
      dust_acc = max(dust_acc, arm_lm * 0.72);
    }
  }

  // ------------------------------------------------------------------
  // 5) SOFT CENTRAL DRAPE RIBBON (tucked between knees — NO blunt paddle!)
  // ------------------------------------------------------------------
  if (pb.y > -0.08 && pb.y < 0.78 && pb.x > -0.26 && pb.x < 0.16) {
    let dr_main = bm_sd_taper_qbez(pb, vec2<f32>(0.072, -0.02), vec2<f32>(0.022, 0.29), vec2<f32>(-0.075, 0.69), 0.058, 0.088);
    let dr_side = bm_sd_taper_qbez(pb, vec2<f32>(0.028, 0.10), vec2<f32>(-0.015, 0.38), vec2<f32>(-0.145, 0.70), 0.032, 0.054);
    let dr_d = bm_smin_poly(dr_main.x, dr_side.x, 0.028);
    // Softly dissolve bottom hem into the knee crevice instead of a hard oval paddle
    let hem_fade = 1.0 - smoothstep(0.56, 0.72, pb.y);
    let dr_m = (1.0 - smoothstep(-aa, aa, dr_d)) * hem_fade;
    if (dr_m > 0.001) {
      let nw = 0.14 * (bm_vnoise(pb * 10.5) - 0.5);
      let df1 = fold_ridge(dr_main.z - (-0.42 + nw), 0.30, 0.78);
      let df2 = fold_ridge(dr_main.z - (0.14 - nw), 0.28, 0.80);
      let df3 = fold_ridge(dr_main.z - (0.62 + nw), 0.26, 0.60);
      let top_ao = smoothstep(-0.02, 0.24, pb.y);
      let side_ao = smoothstep(0.95, 0.35, abs(dr_main.z));
      let alb_dr = clamp((0.12 + 0.54 * (df1.x + df2.x * 0.82 + df3.x * 0.60)) * mix(0.38, 1.0, df1.y) * mix(0.42, 1.0, df2.y) * (0.18 + 0.82 * top_ao) * (0.45 + 0.55 * side_ao), 0.02, 1.0);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.34 + (df1.z + df2.z + df3.z) * 0.12, -0.36, 0.76)), dr_m);
      flow_acc = mix(flow_acc, 0.56, dr_m);
      scale_acc = mix(scale_acc, 11.8, dr_m);
      bump_acc = mix(bump_acc, 0.0022, dr_m);
      alb_acc = mix(alb_acc, alb_dr, dr_m);
      rim_acc = mix(rim_acc, 0.20, dr_m);
      amb_acc = mix(amb_acc, 0.010, dr_m);
      a_acc = max(a_acc, dr_m);
      dust_acc = max(dust_acc, dr_m * 0.85);
    }
  }

  // ------------------------------------------------------------------
  // 6) NEAR (viewer-right) DRAPED SLEEVE + SOFT ELBOW FOLDS + SUBTLE WRIST WRAPS
  // ------------------------------------------------------------------
  if (pb.y > -0.06 && pb.y < 0.56 && pb.x > 0.05) {
    let sleeve_r = bm_sd_taper_qbez(pb, vec2<f32>(0.295, 0.02), vec2<f32>(0.282, 0.275), vec2<f32>(0.125, 0.505), 0.100, 0.042);
    let arm_rm = 1.0 - smoothstep(-aa, aa, sleeve_r.x);
    if (arm_rm > 0.001) {
      let across = sleeve_r.z;
      let cyl_z = sqrt(max(1.0 - across * across, 0.08));
      let nw = 0.04 * (bm_vnoise(pb * 13.0) - 0.5);
      let el1 = fold_ridge(sleeve_r.y - (0.36 + nw), 0.082, 0.68);
      let el2 = fold_ridge(sleeve_r.y - (0.56 - nw), 0.074, 0.72);
      let el3 = fold_ridge(sleeve_r.y - (0.71 + nw), 0.062, 0.60);
      let cf1 = fold_ridge(sleeve_r.y - 0.85, 0.026, 0.54);
      let cf2 = fold_ridge(sleeve_r.y - 0.915, 0.024, 0.52);
      let fold_sum = el1.x + el2.x + el3.x + cf1.x + cf2.x;
      let f_slope = (el1.z + el2.z + el3.z) * 0.013 + (cf1.z + cf2.z) * 0.008;
      let up_rim = smoothstep(0.32, -0.82, across);
      let cuff_ao = mix(0.45, 1.0, el1.y) * mix(0.48, 1.0, el2.y) * mix(0.55, 1.0, cf1.y) * mix(0.58, 1.0, cf2.y);
      let sleeve_edge_ao = 0.35 + 0.65 * smoothstep(0.95, 0.28, abs(across));
      let alb_ar = clamp((0.18 + 0.58 * up_rim + 0.28 * fold_sum) * cuff_ao * sleeve_edge_ao, 0.03, 1.25);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(0.22 + across * 0.62, -0.48 - across * 0.48 + f_slope, cyl_z)), arm_rm);
      flow_acc = mix(flow_acc, -0.60, arm_rm);
      scale_acc = mix(scale_acc, 12.6, arm_rm);
      bump_acc = mix(bump_acc, 0.0022, arm_rm);
      alb_acc = mix(alb_acc, alb_ar, arm_rm);
      rim_acc = mix(rim_acc, 0.28, arm_rm);
      amb_acc = mix(amb_acc, 0.012, arm_rm);
      a_acc = max(a_acc, arm_rm);
      dust_acc = max(dust_acc, arm_rm * 0.82);
    }
  }

  // Sculpted stone upturned hands emerging smoothly from both wrists
  if (pb.y > 0.42 && pb.y < 0.57 && pb.x < -0.14) {
    let hl_res = sd_meditation_hand(pb, vec2<f32>(-0.198, 0.492), 0.88);
    let hl_m = 1.0 - smoothstep(-0.0024, 0.0024, hl_res.x);
    if (hl_m > 0.001) {
      let al_h = 0.20 + 0.44 * hl_res.y + 0.34 * hl_res.z;
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.18, -0.58 * hl_res.y - 0.16, 0.76)), hl_m);
      flow_acc = mix(flow_acc, 0.22, hl_m);
      scale_acc = mix(scale_acc, 20.0, hl_m);
      bump_acc = mix(bump_acc, 0.0012, hl_m);
      alb_acc = mix(alb_acc, al_h, hl_m);
      rim_acc = mix(rim_acc, 0.22, hl_m);
      amb_acc = mix(amb_acc, 0.032, hl_m);
      a_acc = max(a_acc, hl_m);
      bloom_acc = max(bloom_acc, hl_m * hl_res.z * 0.14);
    }
  }
  if (pb.y > 0.44 && pb.y < 0.59 && pb.x > -0.06 && pb.x < 0.16) {
    let hr_res = sd_meditation_hand(pb, vec2<f32>(0.125, 0.518), 0.92);
    let hr_m = 1.0 - smoothstep(-0.0024, 0.0024, hr_res.x);
    if (hr_m > 0.001) {
      let al_h = 0.20 + 0.46 * hr_res.y + 0.36 * hr_res.z;
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>(-0.14, -0.60 * hr_res.y - 0.14, 0.76)), hr_m);
      flow_acc = mix(flow_acc, 0.14, hr_m);
      scale_acc = mix(scale_acc, 20.0, hr_m);
      bump_acc = mix(bump_acc, 0.0012, hr_m);
      alb_acc = mix(alb_acc, al_h, hr_m);
      rim_acc = mix(rim_acc, 0.24, hr_m);
      amb_acc = mix(amb_acc, 0.032, hr_m);
      a_acc = max(a_acc, hr_m);
      bloom_acc = max(bloom_acc, hr_m * hr_res.z * 0.16);
    }
  }

  // ------------------------------------------------------------------
  // 7) LAYERED COWL SHAWL (sculpted curved wraps)
  // ------------------------------------------------------------------
  if (pb.y > -0.27 && pb.y < 0.14 && pb.x > -0.05 && pb.x < 0.38) {
    let sh_top = bm_sd_taper_qbez(pb, vec2<f32>(0.025, -0.105), vec2<f32>(0.145, -0.025), vec2<f32>(0.255, -0.195), 0.058, 0.066).x;
    let sh_bot = bm_sd_taper_qbez(pb, vec2<f32>(0.025, -0.020), vec2<f32>(0.165, 0.075), vec2<f32>(0.310, -0.092), 0.058, 0.062).x;
    let shawl_d = bm_smin_poly(sh_top, sh_bot, 0.044);
    let shawl_m = 1.0 - smoothstep(-aa, aa, shawl_d);
    if (shawl_m > 0.001) {
      let r_c = length(pb - vec2<f32>(0.04, -0.255)) + 0.015 * (bm_vnoise(pb * 14.0) - 0.5);
      let sf1 = fold_ridge(r_c - 0.205, 0.024, 0.85);
      let sf2 = fold_ridge(r_c - 0.268, 0.028, 0.78);
      let sf3 = fold_ridge(r_c - 0.322, 0.026, 0.65);
      let under_hood = max(smoothstep(-0.12, 0.035, pb.y + 0.22 * (pb.x - 0.05)), smoothstep(0.14, 0.26, pb.x));
      let collar_edge = 0.55 + 0.45 * smoothstep(-0.02, -0.022, shawl_d);
      let alb_s = clamp((0.26 + 0.46 * (sf1.x + sf2.x * 0.85 + sf3.x * 0.7)) * mix(0.48, 1.0, sf1.y) * mix(0.55, 1.0, sf2.y) * (0.24 + 0.76 * under_hood) * collar_edge, 0.04, 1.25);
      n_acc = mix(n_acc, bm_safe_norm(vec3<f32>((pb.x - 0.12) * 1.4, -0.58 + (sf1.z + sf2.z + sf3.z) * 0.018, 0.68)), shawl_m);
      flow_acc = mix(flow_acc, -0.32, shawl_m);
      scale_acc = mix(scale_acc, 13.0, shawl_m);
      bump_acc = mix(bump_acc, 0.0022, shawl_m);
      alb_acc = mix(alb_acc, alb_s, shawl_m);
      rim_acc = mix(rim_acc, 0.26, shawl_m);
      amb_acc = mix(amb_acc, 0.012, shawl_m);
      a_acc = max(a_acc, shawl_m);
      dust_acc = max(dust_acc, shawl_m * 0.88);
    }
  }

  // ------------------------------------------------------------------
  // 8) ROUNDED MONASTIC HOOD + ENGRAVED CROWN + RECESSED FACE VOID
  // ------------------------------------------------------------------
  var face_cav = 0.0;
  if (pb.y < -0.02 && pb.x > -0.18 && pb.x < 0.28) {
    let hood_dome = sd_ellipse_approx(rot2(pb - vec2<f32>(0.034, -0.354), -0.18), vec2<f32>(0.126, 0.122));
    let hood_beak = bm_sd_taper_qbez(pb, vec2<f32>(-0.020, -0.432), vec2<f32>(-0.092, -0.344), vec2<f32>(-0.122, -0.266), 0.056, 0.015).x;
    let hood_back = bm_sd_taper_qbez(pb, vec2<f32>(0.082, -0.415), vec2<f32>(0.150, -0.335), vec2<f32>(0.185, -0.195), 0.056, 0.052).x;
    let hood_cheek = bm_sd_taper_qbez(pb, vec2<f32>(0.072, -0.295), vec2<f32>(0.095, -0.198), vec2<f32>(0.036, -0.112), 0.048, 0.038).x;
    let hood_d = bm_smin_poly(bm_smin_poly(hood_dome, hood_beak, 0.042), bm_smin_poly(hood_back, hood_cheek, 0.036), 0.032);
    let hood_m = 1.0 - smoothstep(-aa, aa, hood_d);

    // Deeper shadowed face cavity tucked naturally right under the hood beak & cheek
    let face_a = sd_ellipse_approx(rot2(pb - vec2<f32>(-0.004, -0.175), 0.34), vec2<f32>(0.076, 0.104));
    let face_clip = bm_smax_poly(face_a, pb.y - (-0.072), 0.032);
    let face_void = 1.0 - smoothstep(-0.012, 0.016, face_clip);
    face_cav = face_void * smoothstep(-0.285, -0.235, pb.y);

    if (hood_m > 0.001) {
      let hq = (pb - vec2<f32>(0.034, -0.354)) / vec2<f32>(0.158, 0.156);
      let hz = sqrt(max(1.0 - min(dot(hq * 0.80, hq * 0.80), 0.90), 0.22));
      let hf = fold_ridge((pb.x - 0.04) * 0.72 + (pb.y + 0.28) * 0.65, 0.052, 0.38);
      let n_hd = bm_safe_norm(vec3<f32>(hq.x * 0.48 + hf.z * 0.008, hq.y * 0.42 - 0.38, hz));
      let crown_hot = exp(-bm_sq((pb.x - 0.034) / 0.102) - bm_sq((pb.y + 0.426) / 0.072));
      let cheek_fade = 1.0 - 0.62 * smoothstep(-0.29, -0.14, pb.y) * (1.0 - 0.58 * smoothstep(0.07, 0.17, pb.x));
      let rim_lip = exp(-bm_sq(bm_sd_qbezier(pb, vec2<f32>(-0.125, -0.258), vec2<f32>(-0.056, -0.240), vec2<f32>(0.008, -0.228)).x / 0.011)) * 0.28;
      let alb_hd = clamp((0.36 + 0.96 * crown_hot + rim_lip) * mix(0.68, 1.0, hf.y) * cheek_fade, 0.10, 1.52);
      n_acc = mix(n_acc, n_hd, hood_m);
      flow_acc = mix(flow_acc, 0.22, hood_m);
      scale_acc = mix(scale_acc, 15.2, hood_m);
      bump_acc = mix(bump_acc, 0.0022 * (1.0 - 0.56 * crown_hot), hood_m);
      alb_acc = mix(alb_acc, alb_hd, hood_m);
      rim_acc = mix(rim_acc, 0.34, hood_m);
      amb_acc = mix(amb_acc, 0.016, hood_m);
      add_lum = mix(add_lum, crown_hot * 0.62, hood_m);
      a_acc = max(a_acc, hood_m);
      bloom_acc = max(bloom_acc, hood_m * clamp(crown_hot * 0.85, 0.0, 1.0) * (1.0 - face_void));
      dust_acc = max(dust_acc, hood_m * (1.0 - face_void) * 0.62);
    }
  }

  // Evaluate carved stone bump + lighting EXACTLY ONCE for the winning visible pixel!
  var lum_out = 0.0;
  if (a_acc > 0.001) {
    let l_top = bm_safe_norm(vec3<f32>(0.06, -0.88, 0.47));
    let l_rim = bm_safe_norm(vec3<f32>(-0.46, -0.58, 0.67));
    let c_light_pos = vec3<f32>(0.038, -0.440, 0.14);
    let l_pt_v = c_light_pos - vec3<f32>(pb.x, pb.y, 0.0);
    let l_pt_d = length(l_pt_v);
    let l_pt = l_pt_v / max(l_pt_d, 1e-4);
    let pt_atten = 1.0 / (0.14 + 3.8 * l_pt_d * l_pt_d);

    let eps = 0.0028;
    let hc = carved_height(pb, flow_acc, scale_acc, detail);
    let hx = carved_height(pb + vec2<f32>(eps, 0.0), flow_acc, scale_acc, detail);
    let hy = carved_height(pb + vec2<f32>(0.0, eps), flow_acc, scale_acc, detail);
    let grad = vec2<f32>(hc - hx, hc - hy) * (bump_acc / eps);
    let n = bm_safe_norm(n_acc + vec3<f32>(grad.x, grad.y, 0.0));
    let v_dir = vec3<f32>(0.0, 0.0, 1.0);
    let ndl = max(dot(n, l_top), 0.0);
    let ndr = max(dot(n, l_rim), 0.0);
    let ndpt = max(dot(n, l_pt), 0.0);
    let h_vec = bm_safe_norm(l_top + v_dir);
    let spec = bm_pow_safe(max(dot(n, h_vec), 0.0), 18.0) * 0.16;
    let sheen = bm_silk_sheen_brdf(n, v_dir, l_top, vec3<f32>(cos(flow_acc), sin(flow_acc), 0.18), 0.44) * rim_acc;
    let ao = 0.34 + 0.66 * smoothstep(0.12, 0.74, hc);
    let raw_lit = max((amb_acc + 0.46 * ndl + 0.14 * ndr + 0.56 * ndpt * pt_atten + spec + sheen) * ao * alb_acc, 0.0);
    // Balanced obsidian chiaroscuro: deep velvet crevices beside glowing carved stone ridges
    lum_out = raw_lit * mix(0.48, 1.18, smoothstep(0.06, 0.36, raw_lit)) + add_lum;
  }

  // Draped prayer bead strands (mala) painted crisply across dark sculpted shawl
  if (pb.x > -0.02 && pb.x < 0.23 && pb.y > -0.08 && pb.y < 0.30) {
    let b1 = bm_sd_qbezier(pb, vec2<f32>(0.042, -0.025), vec2<f32>(0.095, 0.215), vec2<f32>(0.188, 0.020));
    let b2 = bm_sd_qbezier(pb, vec2<f32>(0.032, 0.018), vec2<f32>(0.088, 0.285), vec2<f32>(0.172, 0.058));
    let bd1 = length(vec2<f32>(b1.x / 0.0074, (fract(b1.y * 28.0) - 0.5) * 2.0));
    let bd2 = length(vec2<f32>(b2.x / 0.0064, (fract(b2.y * 34.0) - 0.5) * 2.0));
    let m1 = exp(-bm_sq(bd1 / 0.62)) * smoothstep(0.04, 0.12, b1.y) * smoothstep(0.96, 0.88, b1.y);
    let m2 = exp(-bm_sq(bd2 / 0.62)) * smoothstep(0.04, 0.12, b2.y) * smoothstep(0.96, 0.88, b2.y);
    let bm = clamp(max(m1, m2), 0.0, 1.0);
    if (bm > 0.01) {
      let lum_bead = 0.08 + 0.56 * max(m1 * (1.0 - bd1 * 0.50), m2 * (1.0 - bd2 * 0.50));
      lum_out = mix(lum_out, lum_bead, bm * 0.90);
      bloom_acc = max(bloom_acc, bm * 0.22);
    }
  }

  // Deepen obsidian void strictly inside the cowl opening (suppress stardust inside abyssal face)
  if (face_cav > 0.01) {
    lum_out = lum_out * (1.0 - face_cav);
    bloom_acc = bloom_acc * (1.0 - face_cav);
    dust_acc = dust_acc * (1.0 - face_cav);
    a_acc = max(a_acc, face_cav);
  }

  hit.alpha = a_acc;
  hit.lum = lum_out;
  hit.bloom = bloom_acc;
  hit.dust_m = dust_acc;
  return hit;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  var lum = 0.0004;
  var bloom = 0.0;

  let halo = eval_halo(p, t, detail);
  lum = lum + halo.x;
  bloom = max(bloom, halo.y);

  let sage = eval_sage(p, t, detail);
  if (sage.alpha > 0.001) {
    lum = mix(lum, sage.lum, sage.alpha);
    bloom = mix(bloom, sage.bloom, sage.alpha);
  }

  // Razor-sharp cosmic stardust / ash pinpoints cascading across robes & floor hem
  let floor_zone = exp(-bm_sq((p.y - 0.80) / 0.12)) * 0.65 * smoothstep(-0.52, -0.35, p.x) * (1.0 - smoothstep(0.35, 0.52, p.x));
  let dust_zone = max(sage.dust_m, floor_zone);
  if (dust_zone > 0.02) {
    let drift = vec2<f32>(sin(t * 0.32) * 0.006, -t * 0.020);
    let d_big = pinpoint_grid(p + drift, 22.0, 0.81, 13.0, t * 1.15, vec2<f32>(4.2, 13.5));
    let d_med = pinpoint_grid(p + drift * 0.7, 44.0, 0.67, 10.0, t * 0.95, vec2<f32>(17.8, 6.4));
    let d_fin = pinpoint_grid(p + drift * 0.45, 90.0, 0.58, 7.6, t * 0.8, vec2<f32>(9.3, 27.2));
    let specks = (d_big * 1.40 + d_med * 0.78 + d_fin * 0.38) * dust_zone;
    lum = lum + specks;
    bloom = max(bloom, clamp(d_big * 0.65 * dust_zone, 0.0, 0.92));
  }

  // Neutral monochrome carved obsidian-slate stone palette
  let stone_tint = mix(vec3<f32>(0.97, 0.98, 1.01), vec3<f32>(1.00, 1.00, 0.99), clamp(lum * 1.2, 0.0, 1.0));
  let col = stone_tint * (lum * intensity);
  let bloom_a = clamp(bloom * smoothstep(0.22, 0.82, lum), 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}
