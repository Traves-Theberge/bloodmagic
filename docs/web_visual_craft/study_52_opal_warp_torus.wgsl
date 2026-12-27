// SPDX-License-Identifier: MIT
// Study 52 — Opal Warp Torus (Workstream B4 v5).
// Eccentric tilted double-shelled 3D torus draped in ultra-fine straight radial silver bristles,
// layered pearlescent opal interference bands, hairline vertical curtain, and equator warp fan.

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

fn rot2(v: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * v.x - s * v.y, s * v.x + c * v.y);
}

fn wrap_ang_cell(ang01: f32, count: f32) -> vec2<f32> {
  let u_a = fract(ang01) * count;
  let idx = floor(u_a);
  return vec2<f32>(idx, u_a - idx);
}

// Fine alias-aware straight radial filament with energy normalization to eliminate moire bands.
fn filament_layer(ang01: f32, count: f32, duty: f32, aa_px: f32, circ: f32, seed: f32) -> vec3<f32> {
  let cf = wrap_ang_cell(ang01, count);
  let id = cf.x;
  let h1 = bm_hash21(vec2<f32>(id * 1.37 + seed, seed * 2.9 + 5.1));
  let h2 = bm_hash21(vec2<f32>(id * 3.11 + 11.7, seed * 4.7 + 1.3));
  let jitter = (h2 - 0.5) * 0.24;
  let dist = abs(cf.y - 0.5 - jitter) * 2.0;
  let cell_px = max(circ / count, 1e-4);
  let px_w = clamp(aa_px / cell_px, 0.04, 0.78);
  let w = clamp(duty * (0.65 + 0.65 * h2), 0.06, 0.56);
  let eff_w = max(w, px_w * 0.75);
  let line = 1.0 - smoothstep(max(eff_w - px_w, 0.0), eff_w + px_w, dist);
  let energy = clamp(w / eff_w, 0.48, 1.0);
  return vec3<f32>(mix(0.16, line, energy), h1, h2);
}

// Pearlescent opal thin-film spectrum: cream-mint -> emerald-aqua -> dusty violet -> icy magenta.
fn opal_spectrum(phase: f32) -> vec3<f32> {
  let a = vec3<f32>(0.84, 0.94, 0.92);
  let b = vec3<f32>(0.34, 0.30, 0.36);
  let d = vec3<f32>(0.48, 0.04, 0.64);
  return max(a + b * cos(BM_TAU * (vec3<f32>(phase) + d)), vec3<f32>(0.12));
}

fn torus_field(
  p: vec2<f32>,
  hc: vec2<f32>,
  h_rad: vec2<f32>,
  oc: vec2<f32>,
  o_rad: vec2<f32>,
  bc: vec2<f32>,
  b_rad: vec2<f32>,
  hole_roll: f32
) -> vec4<f32> {
  let dh = length(rot2(p - hc, -hole_roll) / h_rad);
  let d_o = length(rot2(p - oc, -hole_roll * 0.20) / o_rad);
  let d_b = length(rot2(p - bc, -hole_roll * 0.08) / b_rad);
  let num = max(dh - 1.0, 0.0);
  let den = max(num + max(1.0 - d_o, 0.0), 1e-4);
  return vec4<f32>(dh, d_o, d_b, clamp(num / den, 0.0, 1.0));
}

fn torus_height(
  p: vec2<f32>,
  hc: vec2<f32>,
  h_rad: vec2<f32>,
  oc: vec2<f32>,
  o_rad: vec2<f32>,
  bc: vec2<f32>,
  b_rad: vec2<f32>,
  hole_roll: f32
) -> f32 {
  let f = torus_field(p, hc, h_rad, oc, o_rad, bc, b_rad, hole_roll);
  let main_z = select(0.0, sqrt(max(1.0 - bm_sq(f.w * 2.0 - 1.0), 0.0)), f.x >= 1.0 && f.y <= 1.0);
  let back_z = select(0.0, 0.68 * sqrt(max(1.0 - bm_sq(clamp((f.z - 0.60) / 0.40, -1.0, 1.0)), 0.0)), f.z <= 1.0);
  return max(main_z, back_z);
}

// High-density straight silky radial bristles (no wavy marble distortion, razor-thin outer eyelashes).
fn radial_needles(
  ang01: f32,
  r_dist: f32,
  detail: f32,
  flow_rad: f32,
  aa_px: f32,
  circ: f32,
  is_halo: f32
) -> vec3<f32> {
  let d_sc = clamp(detail, 0.7, 1.5);
  let k1 = 336.0 * d_sc;
  let k2 = 624.0 * d_sc;
  let k3 = 1040.0 * d_sc;
  let f1 = filament_layer(ang01, k1, mix(0.30, 0.21, is_halo), aa_px * mix(0.85, 0.80, is_halo), circ, 1.7);
  let f2 = filament_layer(ang01 + 0.00062, k2, mix(0.28, 0.19, is_halo), aa_px * mix(0.85, 0.80, is_halo), circ, 13.3);
  let f3 = filament_layer(ang01 - 0.00038, k3, mix(0.24, 0.16, is_halo), aa_px * mix(0.80, 0.76, is_halo), circ, 29.1);
  let long_sheen = 0.70 + 0.30 * bm_vnoise(vec2<f32>(f1.y * 53.0, r_dist * 4.5 - flow_rad * 0.55));
  let micro_glint = 0.76 + 0.24 * bm_vnoise(vec2<f32>(f2.y * 67.0, r_dist * 9.5 - flow_rad * 0.90));
  let tip_n = bm_vnoise(vec2<f32>(f1.y * 97.0 + f2.z * 23.0, r_dist * 7.2));
  let tip_cut = mix(1.0, smoothstep(0.18, 0.66, tip_n), is_halo * smoothstep(0.18, 0.72, r_dist));
  let val = clamp(f1.x * 0.44 + f2.x * 0.36 + f3.x * 0.24, 0.0, 1.15) * long_sheen * micro_glint * tip_cut;
  let reach = f1.y * 0.56 + f2.y * 0.28 + f3.y * 0.16;
  let id_val = f1.z * 0.62 + f2.z * 0.38;
  return vec3<f32>(val, reach, id_val);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let uv = in.uv;
  let p = (uv - vec2<f32>(0.5)) * (res / min_d);
  let px = 1.0 / min_d;

  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);

  // Continuous fluid motion: breathing aperture, subtle 3D tilt precession, orbital light sweep.
  let breathe = 1.0 + 0.030 * sin(t * 2.1);
  let breathe_out = 1.0 + 0.018 * sin(t * 2.1 - 0.5);
  let sway = vec2<f32>(0.010 * sin(t * 1.35), 0.012 * sin(t * 1.05));
  let hole_roll = 0.145 + 0.055 * sin(t * 1.25);
  let flow_theta = t * 2.15;
  let flow_rad = t * 1.7;
  let opal_phase = t * 1.5;

  // Eccentric double-shelled 3D torus matched tightly to 52_opal_warp_torus landmarks.
  let hc = vec2<f32>(0.194 + sway.x * 0.5, 0.008 + sway.y * 0.4);
  let h_rad = vec2<f32>(0.107, 0.205) * breathe;
  let oc = vec2<f32>(0.088 + sway.x, 0.008 + sway.y);
  let o_rad = vec2<f32>(0.312, 0.610) * breathe_out;
  let bc = vec2<f32>(0.044 + sway.x * 1.1, 0.008 + sway.y * 0.85);
  let b_rad = vec2<f32>(0.308, 0.600) * (1.0 + 0.020 * sin(t * 2.1 + 0.3));

  let tf = torus_field(p, hc, h_rad, oc, o_rad, bc, b_rad, hole_roll);
  let dh = tf.x;
  let d_o = tf.y;
  let d_b = tf.z;
  let s = tf.w;

  // Smooth eccentric radial pole aligning fibers straight outward from hole lip across the whole ring.
  let pole = mix(hc, oc, clamp(s * 0.42, 0.0, 0.50));
  let dp = p - pole;
  let ang = atan2(dp.y, dp.x);
  let ang01 = fract(ang / BM_TAU);
  let rad_dir = dp * inverseSqrt(max(dot(dp, dp), 1e-8));
  let circ = max(length(dp) * BM_TAU, 0.14);

  // Analytically smooth 3D surface normal from layered torus height finite differences.
  let eps = 0.003;
  let zc = torus_height(p, hc, h_rad, oc, o_rad, bc, b_rad, hole_roll);
  let zx = torus_height(p + vec2<f32>(eps, 0.0), hc, h_rad, oc, o_rad, bc, b_rad, hole_roll);
  let zy = torus_height(p + vec2<f32>(0.0, eps), hc, h_rad, oc, o_rad, bc, b_rad, hole_roll);
  let surf_n = bm_safe_norm(vec3<f32>((zc - zx) * 16.0, (zc - zy) * 16.0, 1.0));
  let view_d = vec3<f32>(0.0, 0.0, 1.0);
  let ndv = clamp(dot(surf_n, view_d), 0.0, 1.0);
  let fresnel = bm_fresnel_schlick(ndv, vec3<f32>(0.06)).x;

  // Continuous outer bevel union.
  let d_union = min(d_o, mix(d_b, d_o, smoothstep(0.08, 0.30, p.x - bc.x)));
  let ext_dist = max(d_union - 1.0, 0.0);

  // Ultra-fine straight radial needles with delicate sub-pixel RGB chromatic fringe.
  let is_halo_f = smoothstep(0.97, 1.03, d_union);
  let disp = mix(0.00038, 0.00014, is_halo_f);
  let nr_g = radial_needles(ang01, s + ext_dist * 1.4, detail, flow_rad, px, circ, is_halo_f);
  let nr_r = radial_needles(ang01 + disp, s + ext_dist * 1.4, detail, flow_rad, px, circ, is_halo_f);
  let nr_b = radial_needles(ang01 - disp, s + ext_dist * 1.4, detail, flow_rad, px, circ, is_halo_f);
  let needle_rgb = vec3<f32>(nr_r.x, nr_g.x, nr_b.x);
  let reach = nr_g.y;
  let strand_id = nr_g.z;

  let fur_fine = filament_layer(ang01 + 0.00028, 520.0 * clamp(detail, 0.7, 1.5), 0.30, px, circ, 47.3);
  let fiber_body_rgb = mix(needle_rgb, vec3<f32>(fur_fine.x), 0.26);

  // v5 stdlib hair anisotropy and restrained luminous painterly orbital modulation (zero marble veins!).
  let l_key = bm_safe_norm(vec3<f32>(0.45, -0.50, 0.74));
  let hair_v = bm_hair_strand_aniso(
    vec2<f32>(ang01 * 2.5, s * 1.05 + ext_dist * 0.35),
    vec2<f32>(0.0, 1.0),
    view_d,
    l_key,
    0.12,
    3.1 + 0.08 * sin(t * 0.8)
  );
  let sheen_brush = bm_painterly_brush(
    vec2<f32>(ang * 0.55 - flow_theta * 0.42, s * 0.85),
    vec2<f32>(1.0, 0.0),
    1.5,
    0.20
  );
  let orbital_sweep = 0.84 + 0.16 * sin(ang * 2.0 - flow_theta * 1.4 + s * 2.2);
  let ring_shimmer = 0.90 + 0.10 * sin(s * 12.0 - flow_rad * 2.1 + ang * 2.0);
  let sheen_mod = (0.93 + 0.12 * sheen_brush) * orbital_sweep * ring_shimmer;

  // Layer 1: Crisp balanced vertical hairline curtain (x in [0.291, 0.764], ref mean ~0.29-0.30).
  let c_freq = 186.0;
  let c_phase = uv.x * c_freq;
  let c_id = floor(c_phase);
  let c_h1 = bm_hash21(vec2<f32>(c_id, 4.31));
  let c_h2 = bm_hash21(vec2<f32>(c_id + 13.7, 9.17));
  let c_cluster = bm_vnoise(vec2<f32>(c_id * 0.16, 1.7));
  let c_w = c_freq / res.x;
  let c_duty = 0.30 + 0.18 * c_h1;
  let c_line = bm_aa_box_periodic(c_phase + (c_h2 - 0.5) * 0.18, c_w, c_duty);
  let c_edge_l = smoothstep(0.288, 0.294, uv.x);
  let c_edge_r = 1.0 - smoothstep(0.759, 0.765, uv.x);
  let c_stray = bm_aa_box_periodic(c_phase, c_w, 0.18) *
    (exp(-bm_sq((uv.x - 0.282) / 0.004)) * 0.24 + exp(-bm_sq((uv.x - 0.774) / 0.004)) * 0.20);
  let c_bias = 0.58 + 0.42 * smoothstep(0.29, 0.74, uv.x);
  let c_weight = (0.52 + 0.48 * c_h2) * (0.68 + 0.32 * c_cluster);
  let c_shimmer = 0.84 + 0.16 * sin(uv.y * 7.5 - t * 2.2 + c_h1 * BM_TAU);
  let c_tint = mix(vec3<f32>(0.96, 0.98, 0.99), opal_spectrum(c_h2 * 0.6 + uv.y * 0.1 + opal_phase * 0.08), 0.08);
  let curtain_col = c_tint * ((c_line * c_edge_l * c_edge_r + c_stray) * c_weight * c_bias * c_shimmer * 0.48);

  // Layer 2: Gossamer smoky silver-grey translucent outer filaments receding behind the crisp outer shell rim.
  let left_bias = smoothstep(0.45, -0.72, rad_dir.x);
  let halo_len = mix(0.26, 0.86, left_bias) * (0.44 + 0.56 * pow(reach, 1.15)) *
    (0.96 + 0.07 * sin(t * 2.0 + ang * 3.0));
  let rel_ext = ext_dist / max(halo_len, 0.03);
  let spear_mask = (1.0 - smoothstep(0.55, 1.0, rel_ext)) * smoothstep(0.985, 1.015, d_union);
  let spar_keep = smoothstep(0.06 + 0.42 * clamp(rel_ext, 0.0, 1.0), 0.38 + 0.36 * clamp(rel_ext, 0.0, 1.0), strand_id + 0.18 * exp(-ext_dist * 5.2));
  let haze_env = exp(-ext_dist * 1.45);
  let halo_base = exp(-ext_dist * 11.5) * 0.22;
  let halo_tint = mix(vec3<f32>(0.78, 0.82, 0.85), opal_spectrum(ang01 * 1.4 + ext_dist * 0.9 + opal_phase * 0.16), 0.14);
  let halo_luma = (needle_rgb * (0.36 + 0.78 * spar_keep) * haze_env + vec3<f32>(halo_base * needle_rgb.g)) *
    spear_mask * (0.86 + 0.14 * orbital_sweep);
  let halo_col = halo_luma * halo_tint * 0.62;

  // Layer 3: Sculpted 3D double-shelled torus with crisp bright outer rim, rounded cream-mint bevel & emerald throat.
  let outer_spike = (reach - 0.48) * 0.048 + (needle_rgb.g - 0.45) * 0.016;
  let inner_spike = (reach - 0.46) * 0.052 + (needle_rgb.g - 0.45) * 0.022;
  // Rounded inner lip rolls inward through dh in [1.18 -> 0.96] instead of cutting flat to black.
  let in_hole = smoothstep(0.98 + inner_spike + 0.028, 0.98 + inner_spike - 0.028, dh);
  let hole_void = 1.0 - in_hole;
  let in_front = 1.0 - smoothstep(1.0 + outer_spike - 0.014, 1.0 + outer_spike + 0.018, d_o);
  let in_back = 1.0 - smoothstep(1.0 + outer_spike - 0.016, 1.0 + outer_spike + 0.020, d_b);
  let solid_mask = clamp(max(in_front, in_back) * hole_void, 0.0, 1.0);

  // Smooth inward bevel factor: 0.0 deep inside throat (dh<=0.99), 1.0 on rounded crest (dh>=1.20).
  let bevel_roll = smoothstep(0.96, 1.21, dh);
  let throat_zone = (1.0 - bevel_roll) * hole_void;
  let throat_shade = mix(0.08, 1.0, pow(bevel_roll, 1.35));

  // Sculptural lighting with distinct crisp curved outer shell rim sitting boldly ahead of smoky outer haze.
  let ndl = clamp(dot(surf_n, l_key), 0.0, 1.0);
  let top_crest = exp(-bm_sq((p.y + 0.48) / 0.20)) * exp(-bm_sq((p.x - 0.06) / 0.28));
  let bot_glow = exp(-bm_sq((p.y - 0.46) / 0.22)) * exp(-bm_sq((p.x - 0.08) / 0.28));
  let right_hemi = smoothstep(-0.20, 0.36, p.x - hc.x);
  let upper_collar = exp(-bm_sq((p.y + 0.28) / 0.16)) * exp(-bm_sq((p.x - 0.16) / 0.16));
  let lower_collar = exp(-bm_sq((p.y - 0.29) / 0.17)) * exp(-bm_sq((p.x - 0.16) / 0.17));
  // Rounded cream-mint specular crest peaked at dh=1.22 (rolls smoothly inward into dark teal-emerald throat).
  let inner_collar = exp(-bm_sq((dh - 1.24) / 0.28)) * (0.58 + 0.96 * right_hemi) + 0.72 * upper_collar + 0.78 * lower_collar;
  let inner_lip_hi = exp(-bm_sq((dh - 1.18) / 0.095)) * (0.72 + 1.05 * right_hemi);
  let right_rim = exp(-bm_sq((d_o - 0.88) / 0.22)) * right_hemi;
  // Crisp bright stepped double-shell rim edges standing clearly in front of the darker smoky outer filaments.
  let left_shelf_lip = exp(-bm_sq((d_b - 0.965) / 0.052)) * smoothstep(0.18, -0.30, p.x - bc.x) * (0.72 + 0.65 * smoothstep(0.32, -0.58, p.y));
  let front_ridge = exp(-bm_sq((d_o - 0.965) / 0.052)) * smoothstep(0.24, -0.30, p.x - oc.x);
  // Deep obsidian-indigo shadowed left cheek and inner-left throat.
  let left_pocket = exp(-bm_sq((p.x + 0.05) / 0.20)) * exp(-bm_sq((p.y - 0.02) / 0.34));
  let inner_left_dark = exp(-bm_sq((p.x - 0.04) / 0.10)) * exp(-bm_sq((p.y - 0.01) / 0.22));

  // True opal thin-film iridescence: cream-mint crest, dark teal-emerald throat, aqua mid, dusty violet/magenta cheek.
  let mint_band = exp(-bm_sq((s - 0.18) / 0.20));
  let aqua_band = exp(-bm_sq((s - 0.44) / 0.22));
  let violet_band = exp(-bm_sq((s - 0.70) / 0.24)) * smoothstep(0.18, -0.36, p.x - oc.x);
  let magenta_vein = exp(-bm_sq((s - 0.62) / 0.14)) * (0.5 + 0.5 * sin(ang * 3.0 + opal_phase * 0.7)) * left_pocket;
  let teal_right = exp(-bm_sq((dh - 1.24) / 0.26)) * smoothstep(-0.08, 0.34, p.x - hc.x);
  let target_tint =
    vec3<f32>(0.80, 1.24, 0.86) * (mint_band * 0.82 + upper_collar * 0.60) +
    vec3<f32>(0.44, 1.08, 1.14) * (aqua_band * 0.72 + lower_collar * 0.56) +
    vec3<f32>(0.78, 0.56, 1.22) * violet_band * 0.68 +
    vec3<f32>(1.08, 0.48, 0.96) * magenta_vein * 0.54 +
    vec3<f32>(0.38, 1.14, 0.92) * teal_right * 0.62;
  let band_norm = target_tint / max(dot(target_tint, vec3<f32>(0.2126, 0.7152, 0.0722)), 0.08);
  let anim_opal = opal_spectrum(s * 2.25 + 0.32 * sin(ang * 2.0 - 0.45) + 0.20 * fresnel + opal_phase * 0.18);
  let chroma_w = clamp(0.42 + 0.38 * left_pocket + 0.24 * mint_band + 0.26 * violet_band + 0.22 * magenta_vein + 0.20 * teal_right, 0.38, 0.86);
  let body_hue = mix(vec3<f32>(0.96, 0.99, 0.95), mix(anim_opal, band_norm, 0.76), chroma_w);

  // Inner throat tint: dark teal-emerald on right/upper/lower curving into dusty violet-magenta on left throat wall.
  let throat_hue = mix(vec3<f32>(0.18, 0.72, 0.60), vec3<f32>(0.58, 0.26, 0.68), smoothstep(0.08, -0.18, p.x - hc.x));
  let shadow_indigo = vec3<f32>(0.025, 0.020, 0.055) * (left_pocket * 0.85 + inner_left_dark * 0.65);

  // Calibrated HDR exposure + crisp high-contrast fibers + bright stepped outer rim silhouette.
  let shade_base = 0.08 + 0.20 * ndl + 0.96 * top_crest + 0.50 * bot_glow +
    1.72 * inner_collar + 1.38 * inner_lip_hi + 0.72 * right_rim +
    1.15 * left_shelf_lip + 0.78 * front_ridge + 0.24 * fresnel;
  let pocket_atten = (1.0 - 0.72 * left_pocket) * (1.0 - 0.52 * inner_left_dark);
  let fiber_tex = mix(vec3<f32>(0.34), fiber_body_rgb * 1.48, 0.84);
  let hair_spec = hair_v.y * (0.14 + 0.86 * (inner_collar * 0.65 + top_crest + right_rim)) * throat_shade;
  let flange_shade = 0.14 + 1.05 * left_shelf_lip + 0.34 * top_crest + 0.10 * ndl;
  let flange_col = mix(vec3<f32>(0.90, 0.95, 0.97), anim_opal, 0.28) *
    mix(vec3<f32>(0.36), needle_rgb * 1.38, 0.84) * flange_shade;
  let front_col = body_hue * fiber_tex * (shade_base * pocket_atten * sheen_mod * throat_shade) +
    throat_hue * fiber_tex * (throat_zone * (0.16 + 0.26 * right_hemi) * (1.0 - 0.55 * inner_left_dark)) +
    shadow_indigo +
    mix(vec3<f32>(1.0, 0.99, 0.92), anim_opal, 0.24) * hair_spec * 0.38;
  var body_col = mix(flange_col, front_col, smoothstep(0.0, 0.20, in_front));

  // Crisp stepped shadow recess separating the front shell rim cleanly from the outer back flange.
  let step_crease = exp(-bm_sq((d_o - 1.005) / 0.026)) * smoothstep(0.18, -0.35, p.x - oc.x);
  body_col = body_col * (1.0 - 0.56 * step_crease);

  // Subtle dark teal-mint feathered teeth tucked softly along the shadowed inner lip into the pitch-black void.
  let hole_rim_env = exp(-bm_sq((dh - 0.98) / 0.042)) * smoothstep(0.84, 0.99, dh);
  let inner_teeth = hole_rim_env * needle_rgb * smoothstep(0.34, 0.90, reach) *
    mix(throat_hue, vec3<f32>(0.76, 0.96, 0.86), 0.38) * (0.42 + 0.48 * right_hemi);
  let hole_aa = smoothstep(0.95, 1.03, dh);
  body_col = body_col * hole_void + inner_teeth * (1.0 - smoothstep(0.99, 1.05, dh) * 0.50);

  // Layer 4: Delicate horizontal equator hairlines fanning left (crisp dark gaps, restrained peak).
  let eq_y = 0.5046 + 0.004 * sin(t * 1.45);
  let dy_eq = uv.y - eq_y;
  let h_left = 1.0 - smoothstep(0.45, 0.58, uv.x);
  let h_fine = bm_aa_box_periodic(uv.y * 238.0 + 0.18 * sin(uv.x * 2.0), 238.0 / res.y, 0.30);
  let h_fine2 = bm_aa_box_periodic(uv.y * 412.0 + 0.4, 412.0 / res.y, 0.24);
  let h_comb = clamp(h_fine * 0.65 + h_fine2 * 0.42, 0.0, 1.0);
  let h_var = 0.45 + 0.55 * bm_vnoise(vec2<f32>(uv.y * 92.0, uv.x * 3.5 - t * 0.9));
  let h_env = (0.30 * exp(-bm_sq(dy_eq / 0.015)) + 0.70 * exp(-abs(dy_eq) * 16.5));
  let h_len_fade = 0.52 + 0.48 * smoothstep(0.0, 0.32, uv.x);
  let eq_left_col = mix(vec3<f32>(0.94, 0.97, 0.98), opal_spectrum(uv.x * 1.6 + opal_phase * 0.2), 0.12) *
    (h_comb * h_var * h_env * h_len_fade * h_left * 0.78);
  let seam_dark = exp(-bm_sq(dy_eq / 0.0052)) * hole_aa * solid_mask;
  let seam_hi = exp(-bm_sq((dy_eq + 0.0036) / 0.0022)) * hole_aa * solid_mask * (0.45 + 0.55 * h_comb);
  body_col = body_col * (1.0 - 0.64 * seam_dark) + vec3<f32>(0.85, 0.90, 0.92) * (seam_hi * 0.34);

  // Composite over glass-pure obsidian void.
  let void_bg = vec3<f32>(0.0003, 0.0004, 0.0005);
  let curtain_vis = (1.0 - solid_mask) * hole_void;
  var col = void_bg + curtain_col * curtain_vis;
  col = mix(col, body_col, solid_mask) + halo_col * (1.0 - solid_mask * 0.85) * hole_void + eq_left_col;

  // Delicate photographic charcoal grain tooth in midtones (v5 stdlib; blacks stay pure).
  let lum_est = dot(col, vec3<f32>(0.2126, 0.7152, 0.0722));
  let grain_n = bm_charcoal_grain(uv * vec2<f32>(1.0, res.y / res.x) + vec2<f32>(t * 0.012, 0.0), 0.5, 118.0 * detail);
  let grain_mask = smoothstep(0.03, 0.25, lum_est) * (1.0 - 0.60 * smoothstep(0.95, 2.6, lum_est));
  col = max(col * (1.0 + (grain_n - 0.5) * 0.14 * grain_mask), vec3<f32>(0.0)) * intensity;

  // Selective bloom restrained strictly to brightest pearlescent crests so needles stay razor-sharp.
  let l_post = dot(col, vec3<f32>(0.2126, 0.7152, 0.0722));
  let bloom_a = clamp(smoothstep(1.5, 4.5, l_post) * 0.28, 0.0, 0.35);
  return vec4<f32>(col, bloom_a);
}
