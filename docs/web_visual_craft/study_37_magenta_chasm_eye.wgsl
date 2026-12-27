// SPDX-License-Identifier: MIT
// Study 37 — Magenta Chasm Eye (CD-37)
// Brooding chiaroscuro HDR chasm: dark starry indigo sky, billowing ultraviolet-plum
// thunderheads with electric lightning breakouts, continuous sculpted obsidian-sinew
// star-web vault, blazing crimson-magenta eclipse eye ring, serrated gothic horizon
// spikes inside a tight blood-ruby chasm furnace, and wet fractured basalt shelf.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct WebPatch {
  p00: vec4<f32>, // x, y, depth, tear_seed
  p10: vec4<f32>, // x, y, sag_x, sag_y
  p01: vec4<f32>, // x, y, pull_a, pull_b
  p11: vec4<f32>, // x, y, opacity, tint_mode
};

struct TendonSeg {
  ab: vec4<f32>,   // ax, ay, bx, by
  info: vec4<f32>, // r0, r1, depth, kind (0=hero, 1=branch, 2=silk, 3=root, 4=inner_arch)
  misc: vec4<f32>, // seed, t0, t1, glow_bias
};

struct SparkData {
  pos_sz: vec4<f32>, // x, y, phase, size
  col_kd: vec4<f32>, // r, g, b, kind (0=star, 1=ruby_ember, 2=magenta_mote, 3=ember_streak, 4=floor_spark)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var fog_tex: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> patches: array<WebPatch>;
@group(0) @binding(4) var<storage, read> tendons: array<TendonSeg>;
@group(0) @binding(5) var<storage, read> sparks: array<SparkData>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct MrtOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: vec4<f32>,
};

const EYE_POS: vec2<f32> = vec2<f32>(0.004, 0.124);
const EYE_R: f32 = 0.0298;
const LIGHT_STORM0: vec2<f32> = vec2<f32>(0.148, 0.395);
const LIGHT_STORM1: vec2<f32> = vec2<f32>(0.258, 0.255);
const LIGHT_CHASM: vec2<f32> = vec2<f32>(0.002, -0.375);

fn aspect_of() -> f32 {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return res.x / res.y;
}

fn to_ndc(p: vec2<f32>) -> vec2<f32> {
  let asp = aspect_of();
  return vec2<f32>(p.x / (0.5 * asp), p.y * 2.0);
}

fn uv_to_p(uv_in: vec2<f32>) -> vec2<f32> {
  let asp = aspect_of();
  return vec2<f32>((uv_in.x - 0.5) * asp, 0.5 - uv_in.y);
}

fn time_val() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn sway_offset(p: vec2<f32>, depth: f32, t: f32) -> vec2<f32> {
  let d_eye = p - EYE_POS;
  let r_eye = length(d_eye);
  let breath = sin(t * 0.90) * 0.0016 * smoothstep(0.03, 0.34, r_eye);
  let drift = vec2<f32>(
    sin(t * 0.40 + depth * 2.7 + p.y * 3.1) * 0.0012,
    cos(t * 0.34 + depth * 1.9 + p.x * 2.8) * 0.0009
  ) * (1.0 - depth * 0.55);
  return drift + d_eye * (-breath / max(r_eye, 0.08));
}

fn chasm_fbm3(q_in: vec3<f32>) -> f32 {
  var q = q_in;
  var acc = 0.0;
  var amp = 0.52;
  var norm = 0.0;
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    norm = norm + amp;
    q = vec3<f32>(
      q.x * 1.62 - q.z * 1.24 + 3.1,
      q.y * 2.01 + 1.9,
      q.x * 1.24 + q.z * 1.62 + 2.3
    );
    amp = amp * 0.50;
  }
  return acc / norm;
}

fn chasm_ridge2(p_in: vec2<f32>, seed: f32) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  let rot = mat2x2<f32>(vec2<f32>(0.82, 0.57), vec2<f32>(-0.57, 0.82));
  for (var i = 0; i < 4; i = i + 1) {
    let n = bm_vnoise(p + vec2<f32>(seed, seed * 1.37));
    let r = 1.0 - abs(n * 2.0 - 1.0);
    acc = acc + amp * r * r;
    norm = norm + amp;
    p = rot * p * 2.15 + vec2<f32>(4.7, -2.9);
    amp = amp * 0.48;
  }
  return acc / norm;
}

fn ridge_cloud(p: vec2<f32>, z: f32) -> f32 {
  let n0 = chasm_fbm3(vec3<f32>(p * 4.2, z * 0.14));
  let warp = vec2<f32>(
    chasm_fbm3(vec3<f32>(p * 3.1 + vec2<f32>(n0 * 0.96, 1.4), z * 0.12)),
    chasm_fbm3(vec3<f32>(p * 3.1 + vec2<f32>(4.2, n0 * 0.96), z * 0.12))
  );
  let q = p * 6.2 + (warp - vec2<f32>(0.5)) * 2.45;
  let b0 = chasm_fbm3(vec3<f32>(q, z * 0.18));
  let b1 = 1.0 - abs(chasm_fbm3(vec3<f32>(q * 2.15 + vec2<f32>(7.1, -2.3), z * 0.22)) * 2.0 - 1.0);
  return clamp(b0 * 0.60 + b1 * b1 * 0.54 - 0.16, 0.0, 1.0);
}

fn ridge_1d(x: f32, freq: f32, seed: f32, sharp: f32) -> f32 {
  var h = 0.0;
  var amp = 0.56;
  var norm = 0.0;
  var f = freq;
  for (var i = 0; i < 5; i = i + 1) {
    let n = bm_vnoise(vec2<f32>(x * f + seed * 3.1 + f32(i) * 5.7, seed * 1.9 + f32(i) * 2.3));
    let r = bm_pow_safe(1.0 - abs(n * 2.0 - 1.0), sharp);
    h = h + amp * r;
    norm = norm + amp;
    f = f * 2.12;
    amp = amp * 0.50;
  }
  return h / norm;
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

// Pass 1: Half-res ping-pong volumetric storm clouds & ruby chasm mist.
@fragment
fn fs_fog(in: VsOut) -> @location(0) vec4<f32> {
  let t = time_val();
  let p = uv_to_p(in.uv);
  let d_eye = p - EYE_POS;
  let r_eye = max(length(d_eye), 0.04);

  let curl = bm_curl2(p * 3.4 + vec2<f32>(t * 0.05, -t * 0.035));
  let inflow = -d_eye / r_eye * (0.0012 * exp(-r_eye * 3.6));
  let adv_uv = clamp(in.uv - curl * 0.0016 - vec2<f32>(0.0006, -0.0004) + vec2<f32>(-inflow.x, inflow.y), vec2<f32>(0.002), vec2<f32>(0.998));
  let prev = textureSampleLevel(fog_tex, u_samp, adv_uv, 0.0);

  let drift_p = p + vec2<f32>(-t * 0.018, -t * 0.006) + curl * 0.028;
  let c_raw = ridge_cloud(drift_p, t * 0.36);
  let left_clear = smoothstep(-0.04, -0.34, p.x) * smoothstep(0.18, 0.48, p.y);
  let density = clamp(c_raw * (1.0 - 0.88 * left_clear), 0.0, 1.0);

  let pulse0 = 0.88 + 0.14 * sin(t * 1.15) + 0.08 * sin(t * 2.93 + 1.2);
  let pulse1 = 0.86 + 0.16 * cos(t * 0.84 + 0.7);
  let l0 = exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 52.0) * pulse0;
  let l1 = exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 44.0) * pulse1;
  let light_e = clamp(l0 + l1 * 0.90, 0.0, 1.4);

  let mist_p = p * vec2<f32>(5.2, 7.8) + vec2<f32>(t * 0.026, -t * 0.095);
  let mist_n = chasm_fbm3(vec3<f32>(mist_p, t * 0.24));
  let chasm_band = exp(-bm_sq((p.y + 0.375) * 7.6)) * exp(-bm_sq(p.x * 4.4));
  let chasm_mist = clamp(chasm_band * (0.45 + 0.95 * mist_n), 0.0, 1.3);

  let veil_n = bm_fbm4(p * 6.8 + vec2<f32>(-t * 0.032, t * 0.024));
  let curr = vec4<f32>(density, light_e, chasm_mist, veil_n);
  return mix(curr, prev, 0.36);
}

// Pass 2: Deep chiaroscuro sky, billowing thunderheads with crisp lightning rims,
// swirling plum-magenta portal cavern, tight blood-ruby chasm furnace, and razor eclipse ring.
@fragment
fn fs_main(in: VsOut) -> MrtOut {
  let t = time_val();
  let p = uv_to_p(in.uv);
  let px = 1.0 / max(u.u0.y, 1.0);
  let fog = textureSampleLevel(fog_tex, u_samp, in.uv, 0.0);

  let d_eye = p - EYE_POS;
  let r_eye = length(d_eye);
  let dir_eye = d_eye * inverseSqrt(max(dot(d_eye, d_eye), 1e-10));
  let ang = atan2(d_eye.y, d_eye.x);

  // Obsidian-indigo starry night sky.
  var col = mix(vec3<f32>(0.0009, 0.0011, 0.0024), vec3<f32>(0.0016, 0.0013, 0.0032), smoothstep(-0.22, 0.45, -p.y));
  var bloom_m = 0.0;

  // High-contrast turbulent charcoal storm thunderheads carved by violet-lavender lightning edges.
  let c_warp = vec2<f32>(
    chasm_fbm3(vec3<f32>(p * 3.8 + vec2<f32>(t * 0.012, 0.8), t * 0.06)),
    chasm_fbm3(vec3<f32>(p * 3.8 + vec2<f32>(5.4, -t * 0.010), t * 0.06))
  );
  let c_hi = ridge_cloud(p + (c_warp - 0.5) * 0.105 + vec2<f32>(-t * 0.012, -t * 0.004), t * 0.20 + 1.3);
  let c_detail = chasm_fbm3(vec3<f32>(p * 16.5 + (c_warp - 0.5) * 1.8 - vec2<f32>(t * 0.020, t * 0.008), t * 0.14));
  let cloud_d = clamp(mix(fog.r, c_hi, 0.64) * 0.96 + (c_detail - 0.48) * 0.42, 0.0, 1.0);

  // Dramatic dark upper-left clear starry sky pocket.
  let star_sky = smoothstep(-0.02, -0.26, p.x) * smoothstep(0.19, 0.48, p.y);
  let storm_mask = smoothstep(-0.28, 0.10, p.y) * (1.0 - 0.86 * star_sky);

  // Directional self-shadowing across billowing cloud lobes from the two lightning rifts.
  let d_l0 = LIGHT_STORM0 - p;
  let d_l1 = LIGHT_STORM1 - p;
  let dir0 = d_l0 * inverseSqrt(max(dot(d_l0, d_l0), 1e-6));
  let dir1 = d_l1 * inverseSqrt(max(dot(d_l1, d_l1), 1e-6));
  let sh0 = ridge_cloud(p + dir0 * 0.028 + vec2<f32>(-t * 0.012, -t * 0.004), t * 0.20 + 1.3);
  let sh1 = ridge_cloud(p + dir1 * 0.025 + vec2<f32>(-t * 0.012, -t * 0.004), t * 0.20 + 1.3);
  let lit0 = clamp((c_hi - sh0) * 3.6 + 0.10, 0.0, 1.0);
  let lit1 = clamp((c_hi - sh1) * 3.2 + 0.10, 0.0, 1.0);

  let soot_belly = vec3<f32>(0.0018, 0.0014, 0.0036);
  let slate_mid = vec3<f32>(0.0085, 0.0062, 0.0155);
  let plum_mid = vec3<f32>(0.044, 0.015, 0.062);
  let lilac_edge = vec3<f32>(0.28, 0.14, 0.48);
  let orchid_edge = vec3<f32>(0.36, 0.11, 0.39);

  // Sculpt moody dark charcoal-violet thunderheads carved by crisp branching storm ridges (no blow-out!).
  let rift0 = exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 105.0);
  let rift1 = exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 86.0);
  let left_band = exp(-bm_sq((p.y - 0.19) * 10.5)) * smoothstep(0.02, -0.26, p.x);
  let dark_crown = exp(-dot(p - vec2<f32>(0.01, 0.46), p - vec2<f32>(0.01, 0.46)) * 22.0);
  let dark_corner_r = exp(-dot(p - vec2<f32>(0.28, 0.43), p - vec2<f32>(0.28, 0.43)) * 18.0);
  let billow_rim = smoothstep(0.32, 0.46, cloud_d) * (1.0 - smoothstep(0.49, 0.66, cloud_d));
  let ridge_vein = bm_pow_safe(1.0 - abs(cloud_d * 2.0 - 0.96), 4.2);

  var cloud_col = mix(soot_belly, slate_mid, smoothstep(0.28, 0.72, cloud_d));
  let plum_zone = clamp(fog.g * 0.64 + left_band * 0.85 + exp(-bm_sq(r_eye * 4.2)) * 0.28 + exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 20.0) * 0.70, 0.0, 1.25);
  cloud_col = mix(cloud_col, plum_mid, clamp(plum_zone * smoothstep(0.24, 0.74, cloud_d), 0.0, 0.86));

  let thunder0 = rift0 * (0.18 + 1.45 * lit0) + exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 17.0) * (billow_rim * 1.15 + ridge_vein * 0.72);
  let thunder1 = rift1 * (0.16 + 1.32 * lit1) + exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 16.0) * (billow_rim * 0.98 + ridge_vein * 0.58);
  let left_rim = left_band * (billow_rim * 0.85 + smoothstep(0.36, 0.74, c_hi) * 0.14);

  cloud_col = cloud_col + lilac_edge * thunder0 * 0.72;
  cloud_col = cloud_col + orchid_edge * (thunder1 * 0.70 + left_rim * 0.52);
  // Keep deep moody storm valleys along upper crown & upper-right corner.
  cloud_col = cloud_col * (1.0 - 0.68 * dark_crown) * (1.0 - 0.62 * dark_corner_r);
  // Carve dark billowing cloud silhouettes across the rift so lighting reads as cracks between dark clouds.
  cloud_col = mix(cloud_col, soot_belly * 1.2, smoothstep(0.54, 0.82, cloud_d) * 0.42);

  // Restrained electric-violet cloud-break glow (no blown-out white blob!).
  let core_p0 = 0.92 + 0.10 * sin(t * 1.15) + 0.07 * sin(t * 3.17);
  let core_p1 = 0.90 + 0.12 * cos(t * 0.84 + 0.7);
  let crevice0 = smoothstep(0.68, 0.22, cloud_d);
  let lcore0 = exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 290.0) * (0.20 + 0.95 * crevice0) * core_p0;
  let lcore1 = exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 240.0) * (0.18 + 0.88 * crevice0) * core_p1;
  cloud_col = cloud_col + vec3<f32>(0.62, 0.36, 0.92) * lcore0;
  cloud_col = cloud_col + vec3<f32>(0.54, 0.24, 0.72) * lcore1;

  // Fine branching electric-lavender lightning filament inside the upper-right storm break.
  let b_warp = (chasm_fbm3(vec3<f32>(p * 26.0, t * 1.8)) - 0.5) * 0.026;
  let bolt_d0 = abs((p.x - LIGHT_STORM0.x) * 0.88 + (p.y - LIGHT_STORM0.y) * 0.48 + b_warp);
  let bolt_d1 = abs((p.x - LIGHT_STORM0.x - 0.018) * 0.34 - (p.y - LIGHT_STORM0.y - 0.012) * 0.94 + b_warp * 1.15);
  let bolt_env = exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 115.0) * (0.35 + 0.65 * pow(max(sin(t * 2.4 + 0.4), 0.0), 3.0));
  let bolt_glow = (exp(-bolt_d0 * 360.0) + 0.65 * exp(-bolt_d1 * 380.0)) * bolt_env;
  cloud_col = cloud_col + vec3<f32>(1.15, 0.62, 1.85) * bolt_glow;

  let cloud_cov = clamp(storm_mask * smoothstep(0.16, 0.78, cloud_d + thunder0 * 0.16 + thunder1 * 0.15), 0.0, 0.98);
  col = mix(col, cloud_col, cloud_cov);
  bloom_m = max(bloom_m, clamp((lcore0 + lcore1) * 0.24 + bolt_glow * 0.42, 0.0, 0.50));

  // Cool dark smoky violet-charcoal chasm haze behind distant spires.
  let haze_y = smoothstep(0.08, -0.28, p.y);
  col = mix(col, vec3<f32>(0.014, 0.007, 0.022), haze_y * (0.38 + 0.34 * fog.a));

  // Deep brooding cave-like swirling obsidian-wine socket around the circular eclipse eye!
  // Zero flat pink square — eye nests deep inside a dark concave pinched chasm funnel!
  let vortex_env = exp(-bm_sq(r_eye * 5.6)) * smoothstep(0.012, 0.036, r_eye);
  let swirl_ang = ang + 1.95 * log(max(r_eye, 0.02)) + t * 0.14;
  let tunnel_uv = vec2<f32>(swirl_ang * 2.2, log(max(r_eye, 0.014)) * 3.6 - t * 0.16);
  let swirl_f = chasm_fbm3(vec3<f32>(tunnel_uv * 2.4, t * 0.12));
  let swirl_rib = 1.0 - abs(chasm_fbm3(vec3<f32>(vec2<f32>(swirl_ang * 4.4, r_eye * 36.0 - t * 0.32), t * 0.20)) * 2.0 - 1.0);
  let vein_ang = bm_ridge3_s1(dir_eye, log(max(r_eye, 0.02)) * 2.2 + t * 0.15);
  // Dark shadowed wine-obsidian inner cavity directly surrounding the bright ring.
  let cav_depth = smoothstep(0.030, 0.072, r_eye) * smoothstep(0.18, 0.075, r_eye);
  let cav_base = mix(vec3<f32>(0.0038, 0.0005, 0.0052), vec3<f32>(0.022, 0.0022, 0.020), swirl_f * 0.72 * (0.45 + 0.55 * cav_depth));
  let cav_rib = vec3<f32>(0.34, 0.008, 0.15) * (bm_pow_safe(swirl_rib, 2.8) * 0.68 + bm_pow_safe(vein_ang, 4.4) * 0.48);
  let inner_halo = exp(-bm_sq((r_eye - EYE_R) * 32.0)) * smoothstep(0.012, EYE_R, r_eye);
  let cav_col = cav_base + cav_rib * exp(-r_eye * 9.5) + vec3<f32>(0.64, 0.006, 0.20) * inner_halo * 0.30;
  col = mix(col, cav_col, clamp(vortex_env * 0.96, 0.0, 0.98));

  // Subtle crepuscular crimson-plum rays fanning out of the cavern throat.
  let ray_mod = bm_ridge3_s1(dir_eye, t * 0.12);
  let ray_fine = bm_ridge3_s1(bm_cmul(dir_eye, vec2<f32>(0.94, 0.34)), -t * 0.09 + 4.1);
  let rays = bm_pow_safe(ray_mod * 0.62 + ray_fine * 0.38, 4.2) * exp(-max(r_eye - EYE_R, 0.0) * 9.2) * smoothstep(EYE_R * 0.95, EYE_R * 1.4, r_eye);
  col = col + vec3<f32>(0.26, 0.005, 0.10) * rays * 0.28;

  // Seamless dark obsidian-plum pinched hyperbolic star-socket collar (organic cave depth, NO square!).
  let diag_lobes = 0.5 + 0.5 * cos(ang * 4.0 - 0.785 + (swirl_f - 0.5) * 0.42);
  let star_pinch = 0.048 + 0.046 * bm_pow_safe(diag_lobes, 1.9) + (chasm_fbm3(vec3<f32>(p * 17.0, 2.1)) - 0.5) * 0.018;
  let socket_shroud = smoothstep(star_pinch - 0.016, star_pinch + 0.014, r_eye) * smoothstep(star_pinch + 0.095, star_pinch + 0.022, r_eye);
  let shroud_tear = smoothstep(0.24, 0.62, chasm_ridge2(vec2<f32>(ang * 3.6, r_eye * 20.0), 5.2));
  let shroud_cov = socket_shroud * shroud_tear * 0.92;
  let shroud_col = mix(vec3<f32>(0.0012, 0.0008, 0.0022), vec3<f32>(0.016, 0.004, 0.018), smoothstep(0.05, 0.15, r_eye) * 0.60)
                 + vec3<f32>(0.15, 0.006, 0.072) * exp(-bm_sq((r_eye - star_pinch) * 46.0)) * 0.45;
  col = mix(col, shroud_col, shroud_cov);
  bloom_m = mix(bloom_m, 0.0, shroud_cov * 0.90);

  // Distant serrated gothic chasm spire ranges flanking left and right.
  let spire_l = -0.25 + ridge_1d(p.x - 0.15, 12.0, 2.3, 2.4) * 0.26 * smoothstep(-0.08, -0.34, p.x);
  let spire_r = -0.26 + ridge_1d(p.x + 0.30, 12.6, 7.1, 2.5) * 0.24 * smoothstep(0.08, 0.34, p.x);
  let far_h = max(spire_l, spire_r) + (bm_vnoise(p * vec2<f32>(34.0, 18.0)) - 0.5) * 0.011;
  let far_mask = smoothstep(far_h + px * 1.2, far_h - px * 1.2, p.y);
  let far_rock = mix(vec3<f32>(0.0022, 0.0016, 0.0038), vec3<f32>(0.010, 0.006, 0.016), smoothstep(far_h - 0.055, far_h, p.y));
  col = mix(col, far_rock, far_mask * 0.94);
  bloom_m = mix(bloom_m, 0.0, far_mask * 0.85);

  // Tight fiery BLOOD-RUBY abyssal chasm pit sitting low behind the bottom spikes (ZERO salmon wash!).
  let h_dist = vec2<f32>(p.x * 1.35, (p.y + 0.375) * 3.45);
  let ruby_pool = exp(-dot(h_dist, h_dist) * 10.5);
  let ruby_wide = exp(-bm_sq((p.y + 0.345) * 8.2)) * exp(-bm_sq(p.x * 3.6));
  let heat_n = chasm_fbm3(vec3<f32>(p.x * 11.5 + sin(t * 0.35 + p.y * 9.0) * 0.20, p.y * 14.0 - t * 0.44, t * 0.26));
  let streak_n = bm_fbm4(vec2<f32>(p.x * 30.0, p.y * 7.2 - t * 0.52));
  let ruby_e = (ruby_pool * (0.76 + 0.62 * heat_n) + ruby_wide * (0.18 + 0.36 * fog.b) + ruby_pool * bm_pow_safe(streak_n, 3.2) * 1.15);
  let hot_core = exp(-dot(vec2<f32>(p.x * 2.5, (p.y + 0.382) * 7.2), vec2<f32>(p.x * 2.5, (p.y + 0.382) * 7.2)) * 8.8);
  col = col + bm_crimson_agx(ruby_e * 0.80 + hot_core * 1.65);
  // Dark wine-plum upper wisps transitioning ruby fire into shadowy chasm darkness.
  col = col + vec3<f32>(0.082, 0.0, 0.028) * ruby_wide * smoothstep(-0.36, -0.20, p.y) * (0.45 + 0.55 * heat_n);
  bloom_m = max(bloom_m, clamp(ruby_pool * 0.44 + hot_core * 0.82, 0.0, 0.78));

  // Hero Blazing Eclipse Eye Ring (saturated molten crimson-magenta solar corona + pitch-black pupil).
  let pulse_eye = 0.94 + 0.07 * sin(t * 1.9) + 0.04 * sin(t * 4.3 + 0.8);
  let flare_a = bm_ridge3_s1(dir_eye, t * 0.40);
  let flare_b = bm_ridge3_s1(bm_cmul(dir_eye, vec2<f32>(cos(t * 0.18), sin(t * 0.18))), -t * 0.29 + 2.7);
  let corona_jag = flare_a * 0.62 + flare_b * 0.38;
  let ring_r = EYE_R + (corona_jag - 0.5) * 0.0040 + 0.0008 * sin(t * 1.3 + ang * 3.0);
  let d_ring = r_eye - ring_r;

  let pupil_aa = smoothstep(ring_r - 0.0014, ring_r - 0.0062 - px * 0.5, r_eye);
  col = mix(col, vec3<f32>(0.0003, 0.0001, 0.0004), pupil_aa);
  bloom_m = mix(bloom_m, 0.0, pupil_aa);

  let inner_lick = exp(-bm_sq((d_ring + 0.0020) * 290.0)) * (0.45 + 0.55 * flare_b);
  let out_d = max(d_ring, 0.0);
  let flame_lick = exp(-out_d * mix(130.0, 54.0, corona_jag)) * smoothstep(-0.0036, 0.0010, d_ring);
  let ring_mid = exp(-bm_sq(d_ring * 270.0));
  let ring_hot = exp(-bm_sq(d_ring * 540.0)) * (0.78 + 0.44 * flare_a);

  let ring_rgb = (
    vec3<f32>(2.40, 0.002, 0.32) * (flame_lick * 1.0 + inner_lick * 0.85) +
    vec3<f32>(5.40, 0.04, 0.86) * ring_mid * 1.12 +
    vec3<f32>(6.40, 0.72, 1.42) * ring_hot * 0.92
  ) * pulse_eye;
  col = col + ring_rgb;
  let eye_mask = clamp((ring_mid * 0.96 + ring_hot * 1.0 + flame_lick * 0.65 + inner_lick * 0.38) * (1.0 - pupil_aa * 0.95), 0.0, 1.0);
  bloom_m = max(bloom_m, eye_mask);

  var fo: MrtOut;
  fo.color = vec4<f32>(col, 1.0);
  fo.mask = vec4<f32>(clamp(bloom_m, 0.0, 1.0), 0.0, 0.0, 1.0);
  return fo;
}

// Pass 3a: Concave frayed dark obsidian-sinew wing webbing (all-4-edge organic fade, ZERO straight edges!).
struct PatchVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) info: vec4<f32>, // depth, seed, opacity, tint_mode
};

@vertex
fn vs_patch(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> PatchVsOut {
  let wp = patches[iid];
  let grid_n = 8u;
  let cell = vid / 6u;
  let corner = vid % 6u;
  let cx = cell % grid_n;
  let cy = cell / grid_n;
  var ox = 0u;
  var oy = 0u;
  if (corner == 1u || corner == 3u || corner == 4u) { ox = 1u; }
  if (corner == 2u || corner == 4u || corner == 5u) { oy = 1u; }
  let s = f32(cx + ox) / f32(grid_n);
  let v = f32(cy + oy) / f32(grid_n);

  let b0 = mix(wp.p00.xy, wp.p10.xy, s);
  let b1 = mix(wp.p01.xy, wp.p11.xy, s);
  var pos_p = mix(b0, b1, v);

  let edge_s = sin(s * BM_PI);
  let edge_v = sin(v * BM_PI);
  let sag = wp.p10.zw;
  let pull_a = wp.p01.z;
  let pull_b = wp.p01.w;
  let to_e = EYE_POS - pos_p;
  let to_e_dir = to_e * inverseSqrt(max(dot(to_e, to_e), 1e-8));
  pos_p = pos_p + sag * (edge_s * edge_v) + to_e_dir * (edge_s * (1.0 - v) * pull_a + edge_s * v * pull_b);

  let t = time_val();
  pos_p = pos_p + sway_offset(pos_p, wp.p00.z, t);

  var out: PatchVsOut;
  out.pos = vec4<f32>(to_ndc(pos_p), 0.0, 1.0);
  out.local_uv = vec2<f32>(s, v);
  out.world_p = pos_p;
  out.info = vec4<f32>(wp.p00.z, wp.p00.w, wp.p11.z, wp.p11.w);
  return out;
}

@fragment
fn fs_patch(in: PatchVsOut) -> MrtOut {
  let luv = in.local_uv;
  let p = in.world_p;
  let depth = in.info.x;
  let seed = in.info.y;
  let base_op = in.info.z;
  let tint_mode = in.info.w;

  // Tight stretched obsidian sinew shreds with dramatic ragged sky holes.
  let fibril_a = chasm_ridge2(vec2<f32>(luv.x * 2.6 + seed * 1.9, luv.y * 24.0 - seed * 0.7), seed * 2.3);
  let fibril_b = chasm_ridge2(vec2<f32>(luv.x * 6.2 + seed, luv.y * 46.0), seed * 4.1);
  let slash_n = bm_fbm4(vec2<f32>(luv.x * 4.8 + seed * 3.1, luv.y * 14.0 - seed * 1.7));

  // Smooth organic edge taper on ALL FOUR boundaries so NO hard quad border ever shows!
  let fade_x = smoothstep(0.0, 0.14, luv.x) * smoothstep(1.0, 0.86, luv.x);
  let fade_y = smoothstep(0.0, 0.12, luv.y) * smoothstep(1.0, 0.88, luv.y);
  let border = 1.0 - smoothstep(0.0, 0.28, min(luv.y, 1.0 - luv.y));
  let solid_core = smoothstep(0.42, 0.68, slash_n * 0.62 + fibril_a * 0.44 + border * 0.48);
  let strand_alpha = clamp((solid_core * 0.88 + fibril_b * border * 0.32) * fade_x * fade_y * base_op, 0.0, 0.96);
  if (strand_alpha < 0.01) { discard; }

  let d_eye = EYE_POS - p;
  let r_eye = max(length(d_eye), 0.04);
  let eye_back = exp(-r_eye * 5.8);
  let storm_lit = exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 10.5) * 0.85 + exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 11.5) * 0.72;
  let ruby_bounce = exp(-bm_sq((p.y + 0.37) * 6.2)) * exp(-bm_sq(p.x * 3.4));

  let rib_h = fibril_a * 0.65 + fibril_b * 0.35;
  let obs_col = mix(vec3<f32>(0.0014, 0.0011, 0.0026), vec3<f32>(0.0075, 0.0055, 0.012), rib_h * 0.72);
  let magenta_sss = vec3<f32>(0.18, 0.006, 0.088) * eye_back * (0.18 + 0.75 * (1.0 - border)) * fibril_a * mix(0.45, 1.25, tint_mode);
  let violet_sheen = vec3<f32>(0.12, 0.082, 0.22) * storm_lit * bm_pow_safe(fibril_b, 2.4) * (0.55 + 0.45 * (1.0 - depth));
  let ruby_under = bm_crimson_agx(ruby_bounce * (0.12 + 0.36 * fibril_a));

  let col = obs_col + magenta_sss + violet_sheen + ruby_under;
  let glow_m = clamp((eye_back * tint_mode * 0.05 + ruby_bounce * 0.04) * fibril_b, 0.0, 0.12);

  var fo: MrtOut;
  fo.color = vec4<f32>(col * strand_alpha, strand_alpha);
  fo.mask = vec4<f32>(glow_m * strand_alpha, 0.0, 0.0, strand_alpha);
  return fo;
}

// Pass 3b: Seamless continuous sculpted obsidian tendon ribbons (ZERO bamboo joint seams!).
struct TendonVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) info: vec4<f32>,     // r_curr, depth, kind, seed
  @location(3) dir_glow: vec4<f32>, // tx, ty, t_param, glow_bias
};

@vertex
fn vs_tendon(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TendonVsOut {
  let seg = tendons[iid];
  let t = time_val();
  let a = seg.ab.xy + sway_offset(seg.ab.xy, seg.info.z, t);
  let b = seg.ab.zw + sway_offset(seg.ab.zw, seg.info.z, t);
  let ab = b - a;
  let seg_len = max(length(ab), 1e-5);
  let tang = ab * (1.0 / seg_len);
  let perp = vec2<f32>(-tang.y, tang.x);

  let r0 = seg.info.x;
  let r1 = seg.info.y;
  let px = 1.0 / max(u.u0.y, 1.0);
  // Slight overlap only (0.4px) to prevent hairline cracks on bends without double-dark joints!
  let sx = select(0.0, 1.0, vid == 1u || vid == 3u || vid == 4u);
  let sy = select(-1.0, 1.0, vid == 2u || vid == 4u || vid == 5u);

  let r_curr = mix(r0, r1, sx);
  let r_pad = r_curr + px * 1.4;
  let along = mix(-px * 0.15, seg_len + px * 0.15, sx);
  let p_local = a + tang * along + perp * (sy * r_pad);

  var out: TendonVsOut;
  out.pos = vec4<f32>(to_ndc(p_local), 0.0, 1.0);
  out.local = vec2<f32>(sx, sy * (r_pad / max(r_curr, px * 0.45)));
  out.world_p = p_local;
  out.info = vec4<f32>(r_curr, seg.info.z, seg.info.w, seg.misc.x);
  out.dir_glow = vec4<f32>(tang.x, tang.y, mix(seg.misc.y, seg.misc.z, sx), seg.misc.w);
  return out;
}

@fragment
fn fs_tendon(in: TendonVsOut) -> MrtOut {
  let px = 1.0 / max(u.u0.y, 1.0);
  let p = in.world_p;
  let r_curr = max(in.info.x, px * 0.35);
  let depth = in.info.y;
  let kind = in.info.z;
  let seed = in.info.w;
  let tang = vec2<f32>(in.dir_glow.x, in.dir_glow.y);
  let norm2 = vec2<f32>(-tang.y, tang.x);
  let t_param = in.dir_glow.z;
  let glow_bias = in.dir_glow.w;

  // Side-edge only analytical AA (no end-caps -> completely seamless continuous curved blades!).
  let d_px = (abs(in.local.y) - 1.0) * r_curr;
  let aa = max(px * 0.85, r_curr * 0.12);
  let cov = 1.0 - smoothstep(-aa, aa, d_px);
  if (cov < 0.01) { discard; }

  let thin_fade = clamp(r_curr / max(px * 0.65, 1e-4), 0.25, 1.0);
  let alpha = cov * thin_fade;

  let cy = clamp(in.local.y, -1.0, 1.0);
  let cz = sqrt(max(1.0 - cy * cy, 0.01));
  // Smooth continuous longitudinal sinew grain in world-space + continuous t_param!
  let fib = sin(cy * 11.0 + t_param * 22.0 + seed * 19.0) * 0.5 + 0.5;
  let micro = bm_vnoise(p * 42.0 + vec2<f32>(seed * 3.1, seed * 7.3));
  let bump = (fib - 0.5) * 0.38 + (micro - 0.5) * 0.22;
  let n3 = bm_safe_norm(vec3<f32>(norm2 * (cy + bump * 0.34), cz));

  let l_storm = bm_safe_norm(vec3<f32>(LIGHT_STORM0 - p, 0.30));
  let l_storm2 = bm_safe_norm(vec3<f32>(LIGHT_STORM1 - p, 0.22));
  let l_eye = bm_safe_norm(vec3<f32>(EYE_POS - p, 0.12));
  let l_chasm = bm_safe_norm(vec3<f32>(LIGHT_CHASM - p, 0.16));

  let eye_d = length(EYE_POS - p);
  let eye_att = exp(-eye_d * 5.6);
  let storm_att = 0.18 + 0.85 * exp(-dot(p - LIGHT_STORM0, p - LIGHT_STORM0) * 7.5) + 0.72 * exp(-dot(p - LIGHT_STORM1, p - LIGHT_STORM1) * 8.5);
  let ruby_att = exp(-bm_sq((p.y + 0.375) * 6.4)) * exp(-bm_sq(p.x * 3.4));

  let fresnel = bm_pow_safe(1.0 - cz, 3.6);
  let diff_storm = max(dot(n3, l_storm), 0.0) * 0.65 + max(dot(n3, l_storm2), 0.0) * 0.45;
  let spec_storm = bm_pow_safe(max(dot(n3, bm_safe_norm(l_storm + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 46.0);
  let rim_eye = fresnel * max(dot(n3, l_eye) + 0.28, 0.0);
  let diff_ruby = max(dot(n3, l_chasm), 0.0) * 0.65 + fresnel * 0.35;

  let base_ink = mix(vec3<f32>(0.0014, 0.0011, 0.0024), vec3<f32>(0.0068, 0.0050, 0.011), fib * 0.48 + micro * 0.28);
  let storm_col = vec3<f32>(0.24, 0.18, 0.44) * (diff_storm * 0.12 + spec_storm * 0.82) * storm_att;
  let eye_col = vec3<f32>(0.50, 0.020, 0.24) * rim_eye * eye_att * (0.60 + glow_bias * 0.72);
  let ruby_col = bm_crimson_agx(diff_ruby * ruby_att * (0.36 + 0.28 * select(0.0, 1.0, kind > 2.5 && kind < 3.5)));

  // Smooth continuous organic wet sheen (no periodic rivet/bead dots!).
  let sheen_n = bm_pow_safe(bm_vnoise(p * 30.0 + vec2<f32>(seed * 3.7, seed * 8.1)), 5.0);
  let glint = sheen_n * eye_att * smoothstep(0.05, 0.22, eye_d) * (1.0 - depth * 0.65) * glow_bias;
  let col_lit = base_ink + storm_col + eye_col + ruby_col + vec3<f32>(1.4, 0.06, 0.64) * glint * 0.34;

  let mask_out = clamp(glint * 0.42 + ruby_att * 0.04, 0.0, 0.42);
  var fo: MrtOut;
  fo.color = vec4<f32>(col_lit * alpha, alpha);
  fo.mask = vec4<f32>(mask_out * alpha, 0.0, 0.0, alpha);
  return fo;
}

// Pass 4: Organic serrated horizon spikes inside the ruby furnace & razor fractured basalt shelf
// (crisp ember specks & thin magma fissures — ZERO blurry red ovals!).
@fragment
fn fs_foreground(in: VsOut) -> MrtOut {
  let t = time_val();
  let p = uv_to_p(in.uv);
  let px = 1.0 / max(u.u0.y, 1.0);

  // Needle-sharp gothic spires silhouetted sharply inside the fiery crimson chasm pit!
  let center_dip = exp(-bm_sq(p.x * 5.6));
  let peak_env = (0.115 + 0.185 * smoothstep(0.05, 0.34, abs(p.x))) * (1.0 - 0.36 * center_dip);
  let peak_r = ridge_1d(p.x + 0.04, 17.5, 4.7, 3.0);
  let peak_fine = ridge_1d(p.x - 0.12, 38.0, 11.3, 2.4) * 0.36;
  let peak_h = -0.435 + (peak_r * 0.84 + peak_fine * 0.42) * peak_env;

  // Flanking dark obsidian cliff ramparts + flat wet fractured basalt foreground ledge.
  let ramp_l = -0.45 + smoothstep(0.00, -0.35, p.x) * 0.22 + (bm_fbm4(vec2<f32>(p.x * 16.0, 2.4)) - 0.5) * 0.048;
  let ramp_r = -0.455 + smoothstep(0.02, 0.35, p.x) * 0.21 + (bm_fbm4(vec2<f32>(p.x * 15.0, 6.9)) - 0.5) * 0.044;
  let shelf_h = -0.422 + (bm_fbm4(vec2<f32>(p.x * 13.0, 9.1)) - 0.5) * 0.024;
  let fg_h = max(shelf_h, max(ramp_l, ramp_r));

  let m_peak = smoothstep(peak_h + px * 1.1, peak_h - px * 1.1, p.y);
  let m_fg = smoothstep(fg_h + px * 1.1, fg_h - px * 1.1, p.y);
  let cov = max(m_peak, m_fg);
  if (cov < 0.005) { discard; }

  let rock_n = bm_fbm4(p * vec2<f32>(22.0, 56.0));
  let strata = sin(p.y * 175.0 + rock_n * 8.2 + p.x * 24.0) * 0.5 + 0.5;
  let chip = chasm_ridge2(p * vec2<f32>(18.0, 38.0), 3.7);

  let ruby_zone = exp(-bm_sq(p.x * 4.4)) * smoothstep(0.20, 0.04, abs(p.x));
  // Fully occlude peak_crest behind solid foreground cliffs so ZERO red squiggle bleeds onto dark hills!
  let peak_crest = exp(-max(peak_h - p.y, 0.0) * 165.0) * m_peak * (1.0 - m_fg);
  let fg_crest = exp(-max(fg_h - p.y, 0.0) * 135.0) * m_fg;

  var col = mix(vec3<f32>(0.0010, 0.0009, 0.0019), vec3<f32>(0.0082, 0.0068, 0.013), rock_n * 0.55 + chip * 0.30 * strata);
  col = col + bm_crimson_agx(peak_crest * ruby_zone * 0.92 * (0.48 + 0.52 * rock_n));

  // Wet cool slate sheen across flat stratified foreground basalt shelf ledges.
  let terrace = smoothstep(-0.422, -0.495, p.y) * smoothstep(0.42, 0.86, strata) * m_fg;
  col = col + vec3<f32>(0.036, 0.042, 0.064) * terrace * 0.58 + vec3<f32>(0.022, 0.020, 0.038) * fg_crest * (1.0 - ruby_zone * 0.6) * 0.70;

  // Razor-thin molten ruby magma crack lines inside fractured basalt crevices (no blurry ovals!).
  let crack_f = bm_pow_safe(chasm_ridge2(p * vec2<f32>(14.0, 48.0), 8.3), 7.0);
  let crack_env = smoothstep(-0.44, -0.495, p.y) * smoothstep(0.28, 0.04, abs(p.x + 0.06)) * m_fg;
  let pulse = 0.85 + 0.18 * sin(t * 2.1 + p.x * 19.0);
  let magma_vein = crack_f * crack_env * 2.1 * pulse;
  col = col + bm_crimson_agx(magma_vein);

  let glow_m = clamp(magma_vein * 0.52 + peak_crest * ruby_zone * 0.16, 0.0, 0.72);
  var fo: MrtOut;
  fo.color = vec4<f32>(col * cov, cov);
  fo.mask = vec4<f32>(glow_m * cov, 0.0, 0.0, cov);
  return fo;
}

// Pass 5: Crisp sky stars, rising fiery ruby chasm embers, vertical streaks, magenta motes & tiny floor sparks.
struct SparkVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) quad: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) info: vec4<f32>, // kind, twinkle, size_px, fade
};

@vertex
fn vs_spark(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SparkVsOut {
  let sp = sparks[iid];
  let t = time_val();
  let kind = sp.col_kd.w;
  let phase = sp.pos_sz.z;
  let sz = sp.pos_sz.w;
  var p = sp.pos_sz.xy;
  var fade = 1.0;
  var twinkle = 1.0;

  if (kind < 0.5) {
    twinkle = 0.72 + 0.28 * sin(t * (1.8 + fract(phase * 3.1) * 2.4) + phase * BM_TAU);
  } else if (kind < 1.5) {
    let life = fract(phase + t * 0.12);
    p.y = mix(-0.44, -0.18, life);
    p.x = p.x + sin(t * 1.3 + phase * 17.0 + life * 5.0) * 0.016;
    fade = smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.20, life);
    twinkle = 0.82 + 0.28 * sin(t * 5.0 + phase * 23.0);
  } else if (kind < 2.5) {
    p = p + vec2<f32>(sin(t * 0.62 + phase * 13.0) * 0.010, cos(t * 0.50 + phase * 11.0) * 0.008);
    twinkle = 0.65 + 0.35 * sin(t * 2.8 + phase * 19.0);
  } else if (kind < 3.5) {
    let life = fract(phase + t * 0.22);
    p.y = mix(-0.41, -0.22, life);
    p.x = p.x + sin(t * 1.1 + phase * 11.0) * 0.010;
    fade = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.28, life);
  } else {
    // Crisp glowing pinpoint magma embers nestled in the dark foreground basalt floor.
    twinkle = 0.72 + 0.30 * sin(t * 3.2 + phase * 17.0);
  }

  let sx = select(-1.0, 1.0, vid == 1u || vid == 3u || vid == 4u);
  let sy = select(-1.0, 1.0, vid == 2u || vid == 4u || vid == 5u);
  let q = vec2<f32>(sx, sy);

  let aspect_q = select(vec2<f32>(1.0, 1.0), vec2<f32>(0.32, 2.95), kind > 2.5 && kind < 3.5);
  let wp = p + q * sz * aspect_q;

  var out: SparkVsOut;
  out.pos = vec4<f32>(to_ndc(wp), 0.0, 1.0);
  out.quad = q;
  out.col = sp.col_kd.rgb;
  out.info = vec4<f32>(kind, twinkle, sz * u.u0.y, fade);
  return out;
}

@fragment
fn fs_spark(in: SparkVsOut) -> MrtOut {
  let q = in.quad;
  let r2 = dot(q, q);
  let kind = in.info.x;
  let twinkle = in.info.y;
  let fade = in.info.w;

  let core = exp(-r2 * select(19.0, 28.0, kind < 0.5 || kind > 3.5));
  let halo = exp(-sqrt(r2) * 6.0) * select(0.28, 0.14, kind < 0.5);
  let e = (core + halo) * twinkle * fade;
  let rgb = in.col * e;
  let bm = clamp((core * 0.90 + halo * 0.32) * twinkle * fade * select(0.76, 0.34, kind < 0.5), 0.0, 0.92);

  var fo: MrtOut;
  fo.color = vec4<f32>(rgb, 0.0);
  fo.mask = vec4<f32>(bm, 0.0, 0.0, 0.0);
  return fo;
}
