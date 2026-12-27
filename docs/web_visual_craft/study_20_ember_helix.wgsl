// SPDX-License-Identifier: MIT
// Study 20 — Ember Helix (True 3D 4x MSAA Charred Obsidian Double-Helix Relic, Volumetric Ash/Mist Wrap, Feathered Canopy, Depth-Tested Sparks).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

// ---------------------------------------------------------------------------
// Shared 3D Math, Noise & Helix Parametric Spine
// ---------------------------------------------------------------------------

const HELIX_Y_MIN: f32 = -1.26;
const HELIX_Y_MAX: f32 =  1.18;
const CAM_Z: f32 = 3.12;
const FOV_Y: f32 = 0.72; // ~41.2 deg vertical FOV

fn hash11(p: f32) -> f32 {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
}

fn hash31(p: vec3<f32>) -> f32 {
  var q = fract(p * 0.1031);
  q = q + dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, sm.x);
  let nx10 = mix(n010, n110, sm.x);
  let nx01 = mix(n001, n101, sm.x);
  let nx11 = mix(n011, n111, sm.x);
  return mix(mix(nx00, nx10, sm.y), mix(nx01, nx11, sm.y), sm.z);
}

fn fbm3_ridged(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.56;
  for (var i = 0; i < 3; i = i + 1) {
    let n = vnoise3(p);
    let r = 1.0 - abs(n * 2.0 - 1.0);
    acc = acc + amp * r * r;
    p = p * 2.17 + vec3<f32>(11.3, 7.1, 17.9);
    amp = amp * 0.48;
  }
  return acc;
}

fn rot_x(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let sn = sin(a);
  return vec3<f32>(p.x, c * p.y - sn * p.z, sn * p.y + c * p.z);
}

fn aspect_ratio() -> f32 {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return res.x / res.y;
}

fn time_val() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn cam_pos(t: f32) -> vec3<f32> {
  let sway_x = sin(t * 0.36) * 0.042;
  let sway_y = sin(t * 0.27) * 0.025;
  return vec3<f32>(sway_x, sway_y, CAM_Z);
}

fn project_world(wp: vec3<f32>, t: f32) -> vec4<f32> {
  let cp = cam_pos(t);
  let rel = wp - cp;
  let vp = rot_x(rel, cp.y * -0.05);
  let z_eye = max(-vp.z, 0.12);
  let focal = 1.0 / tan(FOV_Y * 0.5);
  let asp = aspect_ratio();
  let ndc_x = (vp.x * focal / asp) / z_eye;
  let ndc_y = (vp.y * focal) / z_eye;
  let z_near = 0.25;
  let z_far = 12.0;
  let ndc_z = (z_far * (z_eye - z_near)) / ((z_far - z_near) * z_eye);
  return vec4<f32>(ndc_x, ndc_y, clamp(ndc_z, 0.0, 1.0), 1.0);
}

fn spine_center(s: f32, t: f32) -> vec3<f32> {
  let y = mix(HELIX_Y_MIN, HELIX_Y_MAX, s);
  let s_curve = 0.165 * sin((s - 0.22) * BM_TAU * 2.38);
  let sway_z = 0.045 * cos((s - 0.20) * BM_TAU * 1.15) + 0.016 * sin(t * 0.52 + s * 3.8);
  let x_bias = -0.010 + 0.025 * smoothstep(0.65, 0.82, s) * (1.0 - smoothstep(0.84, 0.98, s));
  return vec3<f32>(s_curve + x_bias, y, sway_z);
}

fn helix_radius(s: f32) -> f32 {
  let base_flare = 0.105 * smoothstep(0.24, 0.0, s);
  let crown_flare = 0.078 * smoothstep(0.80, 1.0, s);
  let ladder_open = 0.074 * exp(-pow((s - 0.53) * 4.6, 2.0));
  return 0.178 + base_flare + crown_flare + ladder_open;
}

fn helix_angle(s: f32, strand: f32, t: f32) -> f32 {
  let spin = t * 0.42;
  return (s - 0.33) * 7.85398 + BM_PI * 0.5 + strand * BM_PI + spin;
}

fn helix_point(s: f32, strand: f32, t: f32) -> vec3<f32> {
  let c = spine_center(s, t);
  let r = helix_radius(s);
  let ang = helix_angle(s, strand, t);
  let wob_r = 0.015 * sin(s * 21.0 + strand * 2.1) + 0.008 * cos(s * 39.0 - strand * 1.6);
  let wob_y = 0.012 * sin(s * 17.0 + strand * 2.8);
  let rr = r + wob_r;
  return c + vec3<f32>(cos(ang) * rr, wob_y, sin(ang) * rr * 1.12);
}

fn helix_tangent(s: f32, strand: f32, t: f32) -> vec3<f32> {
  let e = 0.004;
  return normalize(helix_point(clamp(s + e, 0.0, 1.0), strand, t) - helix_point(clamp(s - e, 0.0, 1.0), strand, t));
}

fn make_frame(tan_v: vec3<f32>) -> mat3x3<f32> {
  let ref_v = select(vec3<f32>(0.0, 0.0, 1.0), vec3<f32>(1.0, 0.0, 0.0), abs(tan_v.z) > 0.96);
  let bn = normalize(cross(tan_v, ref_v));
  let nm = cross(bn, tan_v);
  return mat3x3<f32>(nm, bn, tan_v);
}

// ---------------------------------------------------------------------------
// Pass 1: Deep Atmospheric Volcanic Abyss — Slate-Teal Storm Rift + Turbulent Dark-Ash Furnace
// ---------------------------------------------------------------------------

struct BgOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> BgOut {
  var out: BgOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 1.0, 1.0);
  return out;
}

@fragment
fn fs_bg(in: BgOut) -> @location(0) vec4<f32> {
  let t = time_val();
  let asp = aspect_ratio();
  let p = vec2<f32>((in.uv.x * 2.0 - 1.0) * asp, 1.0 - in.uv.y * 2.0);

  // Deep obsidian charcoal void
  var col = vec3<f32>(0.0005, 0.0006, 0.0009);

  // Multi-scale domain-warped billowing volcanic ash & storm clouds
  let drift1 = vec2<f32>(t * 0.018, -t * 0.032);
  let drift2 = vec2<f32>(-t * 0.014, -t * 0.048);
  let w0 = vec2<f32>(
    bm_fbm4(p * 2.0 + drift1),
    bm_fbm4(p * 2.0 + vec2<f32>(5.2, 1.3) + drift2)
  );
  let w1 = vec2<f32>(
    bm_fbm4(p * 3.8 + (w0 - 0.5) * 1.4 - drift2 * 0.7),
    bm_fbm4(p * 3.8 + vec2<f32>(-3.4, 7.1) + (w0 - 0.5) * 1.2 + drift1)
  );
  let mist_coarse = bm_fbm4(p * 2.5 + (w0 - 0.5) * 1.55 + drift1 * 0.7);
  let mist_fine = bm_fbm4(p * 6.5 - (w1 - 0.5) * 1.15 + drift2 * 1.2);
  let mist_micro = bm_fbm4(p * 14.0 + (w1 - 0.5) * 0.9 + drift2 * 1.8);
  let ash_clouds = smoothstep(0.28, 0.92, mist_coarse * 0.58 + mist_fine * 0.42);
  let dark_ash_pockets = smoothstep(0.32, 0.80, bm_fbm4(p * 3.4 - (w0 - 0.5) * 1.9 + vec2<f32>(4.9, -t * 0.04)));

  // 1) Restored dark slate-teal storm mist extending behind zenith, upper-left & mid-left ladder coils
  let sky_pt = (p - vec2<f32>(-0.02, 0.93)) * vec2<f32>(1.65, 1.75);
  let sky_rift = exp(-dot(sky_pt, sky_pt) * 2.6);
  let left_haze_pt = (p - vec2<f32>(-0.26, 0.46)) * vec2<f32>(1.45, 0.92);
  let left_haze = exp(-dot(left_haze_pt, left_haze_pt) * 2.0);
  let mid_slate_pt = (p - vec2<f32>(-0.20, 0.06)) * vec2<f32>(1.50, 1.05);
  let mid_slate = exp(-dot(mid_slate_pt, mid_slate_pt) * 2.2);
  let right_slate_pt = (p - vec2<f32>(0.44, 0.20)) * vec2<f32>(2.1, 1.35);
  let right_slate = exp(-dot(right_slate_pt, right_slate_pt) * 3.2);

  let moon_density = smoothstep(0.18, 0.88, mist_coarse * 0.68 + mist_fine * 0.42);
  let slate_col = vec3<f32>(0.020, 0.036, 0.044);
  let moon_col = vec3<f32>(0.185, 0.255, 0.268);
  let cool_veil = sky_rift * (0.58 + 0.90 * moon_density)
                + left_haze * (0.34 + 0.62 * ash_clouds)
                + mid_slate * (0.20 + 0.42 * ash_clouds)
                + right_slate * (0.14 + 0.28 * ash_clouds);
  col = col + mix(slate_col, moon_col, clamp(sky_rift * moon_density * 1.35, 0.0, 1.0)) * cool_veil * (1.0 - 0.42 * dark_ash_pockets);

  // 2) Deepened smoky blood-crimson atmosphere (~40% darker, broken up by dark charcoal valleys!)
  let fire_ctr = vec2<f32>(0.18, -0.64);
  let fp = (p - fire_ctr) * vec2<f32>(1.60, 1.32);
  let fd2 = dot(fp, fp);
  let fire_broad = exp(-fd2 * 2.45);
  let fire_mid = exp(-fd2 * 5.8);
  let fire_mouth = exp(-dot((p - vec2<f32>(0.17, -0.72)) * vec2<f32>(2.3, 1.95), (p - vec2<f32>(0.17, -0.72)) * vec2<f32>(2.3, 1.95)) * 3.3);

  let flank_r = exp(-dot((p - vec2<f32>(0.36, -0.22)) * vec2<f32>(2.1, 1.25), (p - vec2<f32>(0.36, -0.22)) * vec2<f32>(2.1, 1.25)) * 3.1);
  let low_l = exp(-dot((p - vec2<f32>(-0.34, -0.36)) * vec2<f32>(2.25, 1.50), (p - vec2<f32>(-0.34, -0.36)) * vec2<f32>(2.25, 1.50)) * 4.2);
  let crown_glow = exp(-dot((p - vec2<f32>(0.18, 0.87)) * vec2<f32>(1.30, 1.95), (p - vec2<f32>(0.18, 0.87)) * vec2<f32>(1.30, 1.95)) * 2.4);
  let crown_r_hot = exp(-dot((p - vec2<f32>(0.24, 0.85)) * vec2<f32>(2.2, 2.8), (p - vec2<f32>(0.24, 0.85)) * vec2<f32>(2.2, 2.8)) * 3.2);

  // Turbulent layered dark-ash billows carved across the glowing crimson furnace
  let billow = bm_fbm4(p * 4.8 + (w1 - 0.5) * 1.95 + vec2<f32>(0.0, -t * 0.12));
  let billow_ridge = 1.0 - abs(bm_fbm4(p * 7.8 + (w1 - 0.5) * 2.2 + vec2<f32>(1.7, -t * 0.16)) * 2.0 - 1.0);
  let billow_d = smoothstep(0.28, 0.94, billow * 0.62 + mist_fine * 0.25 + mist_micro * 0.22);
  let pulse = 0.92 + 0.08 * sin(t * 1.25 + billow * 2.8);

  // Broad crimson plumes stay STRICTLY ZERO G/B & heavily sculpted by dark smoky voids (no flat curtain!)
  let smoke_carve = 0.24 + 0.76 * (1.0 - dark_ash_pockets * 0.78);
  let crimson_plume = (fire_broad * (0.28 + 0.88 * billow_d)
                     + flank_r * (0.14 + 0.42 * billow_d)
                     + low_l * (0.10 + 0.30 * billow_d)
                     + crown_glow * (0.34 + 0.88 * billow_d)) * smoke_carve * pulse;
  col = col + vec3<f32>(0.27, 0.0, 0.0) * crimson_plume;

  // Sculpted fiery fissures glowing BETWEEN turbulent dark smoke ribbons in lower-right furnace
  let magma_fissure = pow(clamp(billow_ridge * (0.35 + 0.85 * billow_d), 0.0, 1.0), 2.3);
  let inner_fire = (fire_mid * (0.22 + 0.95 * magma_fissure)
                  + fire_mouth * (0.18 + 1.05 * magma_fissure * (1.0 - dark_ash_pockets * 0.45))
                  + crown_r_hot * (0.36 + 0.88 * billow_d * billow_ridge)) * pulse;
  col = col + vec3<f32>(0.62, 0.0, 0.0) * inner_fire;

  // Warm incandescent ember core strictly confined to narrow jagged furnace fissure vents (no flat orange patch!)
  let vent_core = pow(clamp(fire_mouth * magma_fissure * (0.45 + 0.85 * mist_micro), 0.0, 1.0), 2.5);
  col = col + vec3<f32>(1.15, 0.17, 0.008) * vent_core;

  // Deep charcoal-obsidian abyss pockets carving mysterious negative space on both flanks & lower corners
  let flank_dark_l = smoothstep(-0.08, -0.56, p.x) * (1.0 - smoothstep(0.18, 0.72, p.y));
  let flank_dark_r = smoothstep(0.22, 0.58, p.x) * smoothstep(-0.22, 0.42, p.y) * (1.0 - smoothstep(0.55, 0.90, p.y));
  let corner_b = smoothstep(-0.46, -0.98, p.y) * smoothstep(0.16, 0.54, abs(p.x));
  let abyss_mask = clamp((flank_dark_l * (0.52 + 0.40 * dark_ash_pockets)
                        + flank_dark_r * (0.48 + 0.42 * dark_ash_pockets)
                        + corner_b * 0.56) * (1.0 - vent_core * 0.8), 0.0, 0.86);
  col = col * (1.0 - abyss_mask) + vec3<f32>(0.0016, 0.0020, 0.0028) * abyss_mask * (0.4 + 0.6 * ash_clouds);

  let vig = smoothstep(1.56, 0.34, length(p * vec2<f32>(1.04, 0.76)));
  col = col * (0.38 + 0.62 * vig);

  // Selective bloom strictly on fiery furnace fissures & radiant crown wisps (dark smoke stays 0.0)
  let bloom_a = clamp(vent_core * 0.82 + smoothstep(0.35, 0.95, crown_r_hot * billow_d * billow_ridge) * 0.58, 0.0, 1.0)
              * smoothstep(0.10, 0.36, col.r);
  return vec4<f32>(col, bloom_a);
}

// ---------------------------------------------------------------------------
// Shared Pitch-Black Charred Obsidian / Wrought-Iron Material Shader
// (Enhanced high-frequency cracked charcoal bark ridge micro-relief!)
// ---------------------------------------------------------------------------

struct ShadeResult {
  col: vec3<f32>,
  bloom_a: f32,
};

fn shade_charred_iron(
  wp: vec3<f32>,
  wn_in: vec3<f32>,
  front_facing: bool,
  uv_surf: vec2<f32>,
  emissive_mask: f32,
  ao_base: f32,
  t: f32,
) -> ShadeResult {
  let wn = normalize(select(-wn_in, wn_in, front_facing));
  let V = normalize(cam_pos(t) - wp);

  // Multi-scale ridged charred bark & high-frequency cracked slag micro-relief
  let p_tex = vec3<f32>(uv_surf.x * 24.0, sin(uv_surf.y * BM_TAU) * 3.0, cos(uv_surf.y * BM_TAU) * 3.0);
  let ridge = fbm3_ridged(p_tex + wp * 2.8);
  let fine = fbm3_ridged(p_tex * 3.2 - vec3<f32>(3.1, 1.7, 4.9));
  let micro_crack = fbm3_ridged(p_tex * 6.4 + wp * 5.2 + vec3<f32>(7.3, -2.1, 4.5));
  let grain = ridge * 0.48 + fine * 0.28 + micro_crack * 0.24;

  // Crisp bark normal gradient catching razor-sharp grazing fire & moonlight glints
  let e_u = 0.048;
  let du_c = (fbm3_ridged(p_tex + vec3<f32>(e_u, 0.0, 0.0) + wp * 2.8) - ridge) * 0.72
           + (fbm3_ridged(p_tex * 6.4 + vec3<f32>(e_u * 3.0, 0.0, 0.0) + wp * 5.2 + vec3<f32>(7.3, -2.1, 4.5)) - micro_crack) * 0.45;
  let dv_c = (fbm3_ridged(p_tex + vec3<f32>(0.0, e_u, -e_u) + wp * 2.8) - ridge) * 0.72
           + (fbm3_ridged(p_tex * 6.4 + vec3<f32>(0.0, e_u * 3.0, -e_u * 3.0) + wp * 5.2 + vec3<f32>(7.3, -2.1, 4.5)) - micro_crack) * 0.45;
  let up_ref = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(wn.y) > 0.85);
  let T = normalize(cross(up_ref, wn));
  let B = cross(wn, T);
  let N = normalize(wn + (T * du_c + B * dv_c) * 6.8);

  let NdotV = max(dot(N, V), 0.0);
  let fresnel = pow(1.0 - NdotV, 4.4);
  let fresnel_edge = pow(1.0 - NdotV, 6.4);

  // Pitch-black obsidian charcoal valleys with sharp graphite micro-crests
  let ao = clamp(ao_base * (0.10 + 0.98 * smoothstep(0.28, 0.92, grain)), 0.03, 1.0);
  let albedo = mix(vec3<f32>(0.0005, 0.0005, 0.0008), vec3<f32>(0.0058, 0.0064, 0.0085), smoothstep(0.42, 0.95, grain));

  // Light 1: Lower-right crimson furnace grazing key (strictly zero-G/B!)
  let fire_pos = vec3<f32>(0.36, -0.82, 0.18);
  let to_fire = fire_pos - wp;
  let d_fire = length(to_fire);
  let L_fire = to_fire / max(d_fire, 0.05);
  let fire_atten = 1.0 / (0.62 + d_fire * d_fire * 1.45);
  let diff_fire = max(dot(N, L_fire), 0.0);
  let H_fire = normalize(L_fire + V);
  let spec_pow = mix(24.0, 128.0, smoothstep(0.36, 0.94, grain));
  let spec_fire = pow(max(dot(N, H_fire), 0.0), spec_pow) * smoothstep(0.38, 0.94, grain);

  // Light 2: Upper-left cold slate-teal moonlight rim
  let L_moon = normalize(vec3<f32>(-0.78, 0.68, 0.30));
  let moon_face = max(dot(wn, L_moon), 0.0);
  let H_moon = normalize(L_moon + V);
  let spec_moon = pow(max(dot(N, H_moon), 0.0), spec_pow * 0.9) * smoothstep(0.42, 0.95, grain);
  let moon_zone = smoothstep(-0.32, 0.92, wp.y) * smoothstep(0.28, -0.22, wp.x);

  // Light 3: Crown ruby backlight licking top edges
  let L_crown = normalize(vec3<f32>(0.42, 0.88, -0.28));
  let crown_zone = smoothstep(0.42, 1.15, wp.y) * smoothstep(-0.22, 0.25, wp.x);
  let rim_crown = (max(dot(N, L_crown), 0.0) * 0.26 + fresnel_edge * 0.88) * (1.0 - moon_face * 0.68);

  var col = albedo * 0.32 * ao;
  col = col + vec3<f32>(0.36, 0.0, 0.0) * (diff_fire * 0.38 + fresnel * 0.72 * max(dot(wn, L_fire) + 0.14, 0.0)) * fire_atten * ao;
  col = col + vec3<f32>(1.15, 0.0, 0.0) * spec_fire * fire_atten * (0.42 + 0.58 * fresnel);

  col = col + vec3<f32>(0.22, 0.31, 0.34) * (fresnel_edge * 1.05 * moon_face + spec_moon * 0.34) * moon_zone * ao;
  col = col + vec3<f32>(0.64, 0.0, 0.0) * rim_crown * crown_zone * ao;

  // Razor-thin molten arterial fissures tucked deep inside high-frequency charred cracks
  let crack_noise = fbm3_ridged(p_tex * 1.75 + vec3<f32>(wp.y * 1.4 - t * 0.28, 0.0, 0.0));
  let crack_hairline = smoothstep(0.85, 0.96, crack_noise * (0.72 + 0.36 * micro_crack)) * smoothstep(0.46, 0.14, grain);
  let pulse_wave = 0.68 + 0.32 * sin(wp.y * 7.2 - t * 2.0 + uv_surf.y * 5.0);
  let vein = (crack_hairline * 0.98 + emissive_mask * smoothstep(0.58, 0.18, grain)) * pulse_wave;
  col = col + vec3<f32>(1.78, 0.0, 0.0) * vein;

  let blister = smoothstep(0.92, 0.988, crack_noise * (0.55 + 0.58 * micro_crack)) * smoothstep(0.40, 0.08, grain);
  col = col + vec3<f32>(3.3, 0.25, 0.0) * blister * pulse_wave;

  let bloom_a = clamp(vein * 0.85 + blister * 1.0 + smoothstep(0.50, 1.0, spec_fire * fire_atten) * 0.38, 0.0, 1.0);

  let fog_z = smoothstep(-0.18, -1.45, wp.z);
  let fog_col = mix(vec3<f32>(0.032, 0.0, 0.0), vec3<f32>(0.018, 0.030, 0.036), smoothstep(-0.2, 0.7, wp.y));
  col = mix(col, fog_col, fog_z * 0.42);

  var sr: ShadeResult;
  sr.col = col;
  sr.bloom_a = bloom_a * (1.0 - fog_z * 0.48);
  return sr;
}

// ---------------------------------------------------------------------------
// Pass 2A: Chunky Gnarled Double-Helix Backbone Strands
// ---------------------------------------------------------------------------

struct TubeOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) wp: vec3<f32>,
  @location(1) wn: vec3<f32>,
  @location(2) uv_surf: vec2<f32>,
  @location(3) emissive: f32,
  @location(4) ao: f32,
};

fn quad_uv(vid: u32) -> vec2<f32> {
  let idx = vid % 6u;
  if (idx == 0u) { return vec2<f32>(0.0, 0.0); }
  if (idx == 1u) { return vec2<f32>(1.0, 0.0); }
  if (idx == 2u) { return vec2<f32>(0.0, 1.0); }
  if (idx == 3u) { return vec2<f32>(0.0, 1.0); }
  if (idx == 4u) { return vec2<f32>(1.0, 0.0); }
  return vec2<f32>(1.0, 1.0);
}

fn strand_surface(s: f32, v: f32, strand_id: f32, braid_id: f32, t: f32) -> vec3<f32> {
  let base_p = helix_point(s, strand_id, t);
  let tan_v = helix_tangent(s, strand_id, t);
  let fr = make_frame(tan_v);

  let is_core = braid_id < 0.5;
  let b_ang = s * 24.0 + braid_id * 2.0943951 + strand_id * 1.4;
  let braid_off_r = select(0.025 + 0.009 * sin(s * 19.0 + braid_id * 2.2), 0.0, is_core);
  let center = base_p + (fr[0] * cos(b_ang) + fr[1] * sin(b_ang)) * braid_off_r;

  let ang = v * BM_TAU;
  let rung_beat = pow(max(sin(s * BM_PI * 16.0), 0.0), 4.0) * 0.016;
  let root_flare = 0.036 * smoothstep(0.18, 0.0, s);
  let cross_swell = 0.018 * (exp(-pow((s - 0.33) * 9.0, 2.0)) + exp(-pow((s - 0.73) * 9.0, 2.0)));
  let crown_taper = mix(1.0, 0.80, smoothstep(0.84, 1.0, s));
  var rad = select(0.030, 0.052, is_core) * crown_taper + root_flare * select(0.6, 1.0, is_core) + rung_beat + cross_swell;

  // Pronounced jagged forged-bark ridges along silhouette profile
  let flutes = sin(ang * 5.0 + s * 31.0 + braid_id * 1.7) * 0.0095
             + cos(ang * 3.0 - s * 17.0 + strand_id * 2.3) * 0.0105
             + sin(ang * 9.0 + s * 58.0 + braid_id) * 0.0052;
  rad = max(0.014, rad + flutes * (0.85 + 0.45 * sin(s * 13.0 + braid_id)));

  return center + (fr[0] * cos(ang) + fr[1] * sin(ang)) * rad;
}

const STRAND_AXIAL: u32 = 96u;
const STRAND_RADIAL: u32 = 16u;
const BRAIDS_PER_STRAND: u32 = 4u;

@vertex
fn vs_helix(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TubeOut {
  let t = time_val();
  let per_strand = STRAND_AXIAL * STRAND_RADIAL * BRAIDS_PER_STRAND;
  let strand_u = iid / per_strand;
  let rem0 = iid - strand_u * per_strand;
  let braid_u = rem0 / (STRAND_AXIAL * STRAND_RADIAL);
  let rem1 = rem0 - braid_u * (STRAND_AXIAL * STRAND_RADIAL);
  let seg_u = rem1 / STRAND_RADIAL;
  let rad_u = rem1 - seg_u * STRAND_RADIAL;

  let q = quad_uv(vid);
  let s = (f32(seg_u) + q.x) / f32(STRAND_AXIAL);
  let v = (f32(rad_u) + q.y) / f32(STRAND_RADIAL);
  let strand_f = f32(strand_u);
  let braid_f = f32(braid_u);

  let wp = strand_surface(s, v, strand_f, braid_f, t);
  let ds = 0.0025;
  let dv = 0.008;
  let ps = strand_surface(clamp(s + ds, 0.0, 1.0), v, strand_f, braid_f, t) - strand_surface(clamp(s - ds, 0.0, 1.0), v, strand_f, braid_f, t);
  let pv = strand_surface(s, v + dv, strand_f, braid_f, t) - strand_surface(s, v - dv, strand_f, braid_f, t);
  let wn = normalize(cross(pv, ps));

  let seam = pow(max(sin(s * 24.0 + braid_f * 2.1 + v * BM_TAU), 0.0), 8.0);
  let ao = select(0.95, 0.42, braid_u == 0u);

  var out: TubeOut;
  out.pos = project_world(wp, t);
  out.wp = wp;
  out.wn = wn;
  out.uv_surf = vec2<f32>(s + braid_f * 0.37, v + strand_f * 0.5);
  out.emissive = select(0.32 * seam, 0.58 * seam, braid_u > 0u) * smoothstep(0.05, 0.16, s);
  out.ao = ao;
  return out;
}

@fragment
fn fs_tube(in: TubeOut, @builtin(front_facing) front_facing: bool) -> @location(0) vec4<f32> {
  let sr = shade_charred_iron(in.wp, in.wn, front_facing, in.uv_surf, in.emissive, in.ao, time_val());
  return vec4<f32>(sr.col, sr.bloom_a);
}

// ---------------------------------------------------------------------------
// Pass 2B: Diagonal Sculpted Gothic Rib-Cage Rungs (16 Arterial Ribs)
// ---------------------------------------------------------------------------

const RUNG_COUNT: u32 = 16u;
const RUNG_AXIAL: u32 = 18u;
const RUNG_RADIAL: u32 = 12u;

fn rung_surface(u_r: f32, v: f32, r_idx: u32, t: f32) -> vec3<f32> {
  let rf = f32(r_idx);
  let s_base = mix(0.07, 0.90, (rf + 0.5) / f32(RUNG_COUNT));
  let h1 = hash11(rf * 3.17 + 1.1);
  let h2 = hash11(rf * 5.73 + 2.9);
  let s0 = clamp(s_base - 0.028 + (h1 - 0.5) * 0.015, 0.02, 0.95);
  let s1 = clamp(s_base + 0.036 + (h2 - 0.5) * 0.018, 0.03, 0.97);
  let p0 = helix_point(s0, 0.0, t);
  let p1 = helix_point(s1, 1.0, t);
  let span = p1 - p0;
  let mid_arch = vec3<f32>(0.0, (h1 - 0.45) * 0.052, (h2 - 0.5) * 0.050);
  let bow = sin(u_r * BM_PI);
  let c = mix(p0, p1, u_r) + mid_arch * bow;

  let t_approx = normalize(span + mid_arch * cos(u_r * BM_PI) * BM_PI);
  let fr = make_frame(t_approx);
  let ang = v * BM_TAU;

  let buttress = pow(abs(u_r * 2.0 - 1.0), 2.8);
  let rad = 0.0185 + 0.028 * buttress + 0.0052 * sin(u_r * 19.0 + rf * 2.1 + ang * 3.0) + 0.0032 * cos(ang * 5.0 - u_r * 14.0);
  return c + (fr[0] * cos(ang) + fr[1] * sin(ang)) * max(rad, 0.010);
}

@vertex
fn vs_rung(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TubeOut {
  let t = time_val();
  let per_rung = RUNG_AXIAL * RUNG_RADIAL;
  let r_idx = iid / per_rung;
  let rem = iid - r_idx * per_rung;
  let seg_u = rem / RUNG_RADIAL;
  let rad_u = rem - seg_u * RUNG_RADIAL;

  let q = quad_uv(vid);
  let u_r = (f32(seg_u) + q.x) / f32(RUNG_AXIAL);
  let v = (f32(rad_u) + q.y) / f32(RUNG_RADIAL);

  let wp = rung_surface(u_r, v, r_idx, t);
  let du = 0.015;
  let dv = 0.015;
  let pu = rung_surface(clamp(u_r + du, 0.0, 1.0), v, r_idx, t) - rung_surface(clamp(u_r - du, 0.0, 1.0), v, r_idx, t);
  let pv = rung_surface(u_r, v + dv, r_idx, t) - rung_surface(u_r, v - dv, r_idx, t);
  let wn = normalize(cross(pv, pu));

  let rf = f32(r_idx);
  let pulse = 0.68 + 0.32 * sin(t * 1.85 + rf * 1.37);
  let weld_spark = pow(abs(u_r * 2.0 - 1.0), 3.4) * 0.90;
  let rib_vein = pow(max(sin(v * BM_TAU + u_r * 9.0 + rf * 1.7), 0.0), 6.0) * 0.92;

  var out: TubeOut;
  out.pos = project_world(wp, t);
  out.wp = wp;
  out.wn = wn;
  out.uv_surf = vec2<f32>(u_r * 0.55 + rf * 0.23, v);
  out.emissive = (weld_spark + rib_vein) * pulse;
  out.ao = 0.92;
  return out;
}

// ---------------------------------------------------------------------------
// Pass 2C: Gnarled Crown Boughs, Crooked Forked Mid-Right Limbs & Grounding Roots
// ---------------------------------------------------------------------------

const BRANCH_COUNT: u32 = 26u;
const BRANCH_AXIAL: u32 = 20u;
const BRANCH_RADIAL: u32 = 10u;

fn branch_point(u_b: f32, b_idx: u32, t: f32) -> vec3<f32> {
  let bf = f32(b_idx);
  let h1 = hash11(bf * 4.13 + 0.7);
  let h2 = hash11(bf * 7.91 + 1.9);
  let h3 = hash11(bf * 2.57 + 5.3);

  var p0 = vec3<f32>(0.0);
  var dir = vec3<f32>(0.0);
  var len = 0.65;
  var droop = 0.14;
  var arch = 0.08;
  var kink = 0.0;

  if (b_idx < 14u) {
    let side = select(-1.0, 1.0, (b_idx & 1u) == 0u);
    let s_anc = mix(0.84, 0.99, h1);
    p0 = helix_point(s_anc, f32(b_idx & 1u), t);
    let spread = mix(0.55, 1.38, h2);
    dir = normalize(vec3<f32>(side * spread, mix(0.12, 0.58, h3), (h1 - 0.5) * 0.45));
    len = mix(0.45, 0.98, h2);
    droop = -0.05 + 0.30 * h3;
    arch = 0.13 * (h2 - 0.35);
    kink = 0.055;
  } else if (b_idx < 18u) {
    // Gnarled crooked elbow-bent limb reaching up-right + organic secondary forks (no smooth horns!)
    if (b_idx == 14u) {
      p0 = helix_point(0.61, 1.0, t);
      dir = normalize(vec3<f32>(0.90, 0.42, 0.08));
      len = 0.62;
      droop = -0.08;
      arch = 0.16;
      kink = 0.085;
    } else if (b_idx == 15u) {
      // Secondary gnarled fork branching upward off the primary limb
      let base = helix_point(0.61, 1.0, t) + vec3<f32>(0.24, 0.14, 0.03);
      p0 = base;
      dir = normalize(vec3<f32>(0.55, 0.80, -0.22));
      len = 0.34;
      droop = 0.12;
      arch = -0.10;
      kink = 0.075;
    } else if (b_idx == 16u) {
      // Fine crooked offshoot curling slightly outward & down
      let base = helix_point(0.61, 1.0, t) + vec3<f32>(0.34, 0.16, 0.05);
      p0 = base;
      dir = normalize(vec3<f32>(0.96, 0.08, 0.20));
      len = 0.28;
      droop = 0.22;
      arch = 0.09;
      kink = 0.065;
    } else {
      // Short gnarly spur on upper crossing
      p0 = helix_point(0.72, 1.0, t);
      dir = normalize(vec3<f32>(0.76, 0.62, -0.18));
      len = 0.32;
      droop = 0.14;
      arch = 0.12;
      kink = 0.070;
    }
  } else {
    // Grounding twisted roots plunging across bottom furnace edges
    let side = select(-1.0, 1.0, (b_idx & 1u) == 0u);
    let s_anc = mix(0.02, 0.17, h1);
    p0 = helix_point(s_anc, f32(b_idx & 1u), t);
    dir = normalize(vec3<f32>(side * mix(0.62, 1.15, h2), mix(-0.62, -0.08, h3), (h1 - 0.45) * 0.35));
    len = mix(0.45, 0.88, h2);
    droop = 0.24;
    arch = 0.09;
    kink = 0.04;
  }

  let k = u_b * len;
  let bend = vec3<f32>(
    sin(u_b * 5.2 + bf * 1.9) * arch * u_b + sin(u_b * 13.5 + bf * 2.7) * kink * u_b * (1.0 - u_b * 0.35),
    -droop * u_b * u_b + cos(u_b * 4.5 + bf * 2.4) * 0.058 * u_b + sin(u_b * 11.2 - bf * 1.3) * kink * 0.8 * u_b,
    sin(u_b * 6.4 + bf * 3.1) * 0.048 * u_b
  );
  return p0 + dir * k + bend;
}

fn branch_surface(u_b: f32, v: f32, b_idx: u32, t: f32) -> vec3<f32> {
  let c = branch_point(u_b, b_idx, t);
  let e = 0.02;
  let tan_v = normalize(branch_point(clamp(u_b + e, 0.0, 1.0), b_idx, t) - branch_point(clamp(u_b - e, 0.0, 1.0), b_idx, t));
  let fr = make_frame(tan_v);
  let ang = v * BM_TAU;
  let is_root = b_idx >= 18u;
  let is_twig = b_idx == 15u || b_idx == 16u || b_idx == 17u;
  let r0 = select(select(select(0.032, 0.044, b_idx == 14u), 0.019, is_twig), 0.048, is_root);
  let knot = 0.005 * sin(u_b * 23.0 + f32(b_idx) * 2.3) * (1.0 - u_b * 0.65);
  let rad = mix(r0, 0.0018, pow(u_b, 0.62)) + knot + 0.004 * (1.0 - u_b * 0.8) * sin(ang * 4.0 + u_b * 18.0 + f32(b_idx));
  return c + (fr[0] * cos(ang) + fr[1] * sin(ang)) * max(rad, 0.0014);
}

@vertex
fn vs_branch(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TubeOut {
  let t = time_val();
  let per_b = BRANCH_AXIAL * BRANCH_RADIAL;
  let b_idx = iid / per_b;
  let rem = iid - b_idx * per_b;
  let seg_u = rem / BRANCH_RADIAL;
  let rad_u = rem - seg_u * BRANCH_RADIAL;

  let q = quad_uv(vid);
  let u_b = (f32(seg_u) + q.x) / f32(BRANCH_AXIAL);
  let v = (f32(rad_u) + q.y) / f32(BRANCH_RADIAL);

  let wp = branch_surface(u_b, v, b_idx, t);
  let du = 0.015;
  let dv = 0.018;
  let pu = branch_surface(clamp(u_b + du, 0.0, 1.0), v, b_idx, t) - branch_surface(clamp(u_b - du, 0.0, 1.0), v, b_idx, t);
  let pv = branch_surface(u_b, v + dv, b_idx, t) - branch_surface(u_b, v - dv, b_idx, t);
  let wn = normalize(cross(pv, pu));

  let is_crown = b_idx < 14u;
  let tip_glow = select(0.0, smoothstep(0.50, 0.96, u_b) * 0.34, is_crown);

  var out: TubeOut;
  out.pos = project_world(wp, t);
  out.wp = wp;
  out.wn = wn;
  out.uv_surf = vec2<f32>(u_b * 0.7 + f32(b_idx) * 0.19, v);
  out.emissive = tip_glow;
  out.ao = 0.82;
  return out;
}

// ---------------------------------------------------------------------------
// Pass 3: Soft Feathered Alpha-Blended Gothic Ash Canopy (NO hard black sticker cutouts!)
// Uses premultiplied color blend + alpha write zero so selectiveBloom mask stays untouched.
// ---------------------------------------------------------------------------

struct LeafOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) luv: vec2<f32>,
  @location(1) wp: vec3<f32>,
  @location(2) seed: f32,
  @location(3) glow_role: f32,
  @location(4) is_fg: f32,
};

@vertex
fn vs_foliage(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> LeafOut {
  let t = time_val();
  let fi = f32(iid);
  let h1 = hash11(fi * 1.93 + 3.1);
  let h2 = hash11(fi * 5.47 + 7.2);
  let h3 = hash11(fi * 8.11 + 1.4);
  let h4 = hash11(fi * 3.29 + 9.8);

  var anchor = vec3<f32>(0.0);
  var scale = 0.08;
  var glow_role = 0.0;
  var is_fg = 0.0;

  if (iid < 480u) {
    let b_idx = iid % 14u;
    anchor = branch_point(mix(0.12, 0.99, h1), b_idx, t)
           + vec3<f32>((h2 - 0.5) * 0.34, (h3 - 0.5) * 0.24, (h4 - 0.5) * 0.26);
    scale = mix(0.068, 0.165, h4);
    if (abs(anchor.x + 0.02) < 0.16 && anchor.y > 0.86 && h3 > 0.16) {
      anchor.x = anchor.x + select(-0.28, 0.28, anchor.x > -0.02);
    }
    glow_role = select(0.0, mix(0.45, 1.0, h4), h2 > 0.42 && anchor.x > -0.26);
  } else if (iid < 640u) {
    let side = select(-1.0, 1.0, (iid & 1u) == 0u);
    anchor = vec3<f32>(side * mix(0.28, 0.78, h2), mix(0.64, 1.28, h3), mix(-0.34, -0.04, h4));
    scale = mix(0.085, 0.185, h1);
    glow_role = select(0.0, mix(0.35, 0.88, h1), side > 0.0 && h3 > 0.38);
  } else if (iid < 680u) {
    // Subtle feathery twig clusters along the crooked mid-right limb
    let b_idx = 14u + (iid % 4u);
    anchor = branch_point(mix(0.35, 0.98, h1), b_idx, t) + vec3<f32>((h2 - 0.5) * 0.12, (h3 - 0.5) * 0.10, (h4 - 0.5) * 0.10);
    scale = mix(0.042, 0.088, h3);
    glow_role = select(0.0, 0.25, h4 > 0.72);
  } else {
    // Feathered obsidian corner brambles softly melting into smoky lower corners
    let side = select(-1.0, 1.0, (iid & 1u) == 0u);
    anchor = vec3<f32>(side * mix(0.38, 0.80, h2), mix(-1.28, -0.78, h3), mix(0.28, 0.78, h4));
    scale = mix(0.088, 0.185, h4);
    glow_role = 0.0;
    is_fg = 1.0;
  }

  anchor.x = anchor.x + sin(t * 0.85 + fi * 0.65) * 0.010;
  anchor.y = anchor.y + cos(t * 0.65 + fi * 1.05) * 0.006;

  let q = quad_uv(vid) * 2.0 - 1.0;
  let rot_a = h1 * BM_TAU + sin(t * 0.55 + fi * 0.3) * 0.10;
  let rc = cos(rot_a);
  let rs = sin(rot_a);
  let off_2d = vec2<f32>(q.x * rc - q.y * rs, q.x * rs + q.y * rc) * scale;
  let wp = anchor + vec3<f32>(off_2d.x, off_2d.y, 0.0);

  var out: LeafOut;
  out.pos = project_world(wp, t);
  out.luv = q;
  out.wp = wp;
  out.seed = h3 * 137.0 + h2 * 19.3;
  out.glow_role = glow_role;
  out.is_fg = is_fg;
  return out;
}

@fragment
fn fs_foliage(in: LeafOut) -> @location(0) vec4<f32> {
  let r = length(in.luv);
  if (r > 1.0) { discard; }

  let sp = in.luv * 4.2 + vec2<f32>(in.seed, in.seed * 0.71);
  let coarse = bm_fbm4(sp);
  let detail = bm_fbm4(sp * 2.9 + vec2<f32>(4.2, -2.7));
  let fine_speck = bm_vnoise(sp * 7.6 + vec2<f32>(coarse * 2.1, -detail * 1.9));
  let radial_fade = 1.0 - smoothstep(0.18, 0.96, r);
  let canopy = radial_fade * (coarse * 0.50 + detail * 0.42 + fine_speck * 0.34);
  // Soft feathered alpha ramp — eliminates hard flat sticker edges completely!
  let leaf_a = smoothstep(0.32, 0.68, canopy) * select(0.76, 0.66, in.is_fg > 0.5);
  if (leaf_a < 0.02) { discard; }

  let t = time_val();
  // Deep smoky charcoal (not flat #000000) so outer fronds melt seamlessly into storm mist
  let mist_tint = select(vec3<f32>(0.008, 0.012, 0.015), vec3<f32>(0.010, 0.003, 0.004), in.is_fg > 0.5);
  var col = mix(mist_tint, vec3<f32>(0.0018, 0.0020, 0.0026), smoothstep(0.32, 0.72, canopy));
  let outer_feather = smoothstep(0.72, 0.34, canopy);

  if (in.is_fg < 0.5) {
    let moon_rim = smoothstep(0.30, -0.25, in.wp.x) * smoothstep(0.45, 1.05, in.wp.y);
    col = col + vec3<f32>(0.068, 0.104, 0.112) * moon_rim * (0.28 + 0.72 * outer_feather);
    let pulse = 0.78 + 0.22 * sin(t * 1.7 + in.seed);
    // Feathery internal crimson glow washing organically across serrated foliage edges (no circles!)
    let wisp_fire = in.glow_role * smoothstep(0.82, 0.12, r) * smoothstep(0.28, 0.82, detail) * pulse;
    col = col + vec3<f32>(0.92, 0.0, 0.0) * wisp_fire;
  } else {
    let fire_d = length(in.wp.xy - vec2<f32>(0.18, -0.68));
    let back_rim = exp(-fire_d * fire_d * 3.4) * (0.20 + 0.80 * outer_feather) * 0.36;
    col = col + vec3<f32>(0.34, 0.0, 0.0) * back_rim;
  }

  // Premultiplied alpha RGB output; blend state ignores alpha channel write to sceneTex.a
  return vec4<f32>(col * leaf_a, leaf_a);
}

// ---------------------------------------------------------------------------
// Pass 4: Organic Ember Wisps, Sharp Pinpoint Sparks & Crisper Furnace Streaks
// (Zero oversized ornament balls — multi-scale delicate embers nested in canopy & furnace!)
// ---------------------------------------------------------------------------

struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) luv: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) core_hot: f32,
  @location(3) softness: f32,
  @location(4) bloom_w: f32,
  @location(5) seed: f32,
  @location(6) is_wisp: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let t = time_val();
  let fi = f32(iid);
  let h1 = hash11(fi * 2.19 + 0.3);
  let h2 = hash11(fi * 6.43 + 4.7);
  let h3 = hash11(fi * 9.81 + 8.1);
  let h4 = hash11(fi * 3.71 + 2.5);

  var wp = vec3<f32>(0.0);
  var size_w = 0.015;
  var stretch = 1.0;
  var tilt_ang = 0.0;
  var col = vec3<f32>(2.4, 0.0, 0.0);
  var core_hot = 0.55;
  var softness = 1.0;
  var bloom_w = 1.0;
  var is_wisp = 0.0;
  let pulse = 0.72 + 0.28 * sin(t * (1.6 + 2.0 * h3) + h1 * BM_TAU);

  if (iid < 60u) {
    // Tightly embedded tiny molten coals inside the charred helix crevices
    let s = mix(0.06, 0.94, h1);
    let strand = f32(iid & 1u);
    let p_spine = helix_point(s, strand, t);
    let tan_v = helix_tangent(s, strand, t);
    let fr = make_frame(tan_v);
    let ang = h2 * BM_TAU;
    wp = p_spine + (fr[0] * cos(ang) + fr[1] * sin(ang)) * mix(0.042, 0.058, h3);
    size_w = mix(0.0055, 0.0155, h4 * h4) * (0.88 + 0.22 * pulse);
    col = vec3<f32>(3.0, 0.0, 0.0) * pulse;
    core_hot = 0.78 * pulse;
    softness = 0.85;
  } else if (iid < 110u) {
    // Soft smoky irregular crimson canopy glow wisps NESTLED INSIDE/BEHIND feathery boughs
    let b_idx = iid % 14u;
    let base_b = branch_point(mix(0.08, 0.98, h1), b_idx, t);
    wp = vec3<f32>(
      base_b.x + (h2 - 0.5) * 0.34,
      clamp(base_b.y + (h3 - 0.5) * 0.22, 0.62, 1.24),
      base_b.z - 0.06 + (h4 - 0.5) * 0.22
    );
    size_w = mix(0.042, 0.115, h4);
    stretch = mix(1.25, 2.25, h2);
    tilt_ang = (h3 - 0.5) * 1.4;
    col = vec3<f32>(0.72, 0.0, 0.0) * pulse;
    core_hot = 0.12 * pulse;
    softness = 1.65;
    bloom_w = 0.55;
    is_wisp = 1.0;
  } else if (iid < 200u) {
    // Crisp multi-scale pinpoint ember sparks scattered delicately across the fiery crown
    let b_idx = iid % 14u;
    let base_b = branch_point(mix(0.06, 0.98, h1), b_idx, t);
    wp = vec3<f32>(
      base_b.x + (h2 - 0.5) * 0.36,
      clamp(base_b.y + (h3 - 0.5) * 0.24, 0.60, 1.24),
      base_b.z + (h4 - 0.35) * 0.26
    );
    // Tiny sharp sparks (NO big circular ornament dots!)
    size_w = mix(0.0045, 0.0145, h4 * h4 * h4) * (0.85 + 0.30 * pulse);
    stretch = mix(1.0, 1.85, h2 * h2);
    tilt_ang = (h1 - 0.5) * BM_PI;
    col = vec3<f32>(3.6, 0.0, 0.0) * pulse;
    core_hot = 0.95 * pulse;
    softness = 0.72;
  } else if (iid < 276u) {
    // Delicate pinpoint embers rising through dark gothic storm mist
    let speed = mix(0.12, 0.28, h3);
    let cyc = fract(h1 + t * speed * 0.35);
    let y = mix(-1.18, 1.18, cyc);
    let orb_ang = h2 * BM_TAU + t * mix(0.24, 0.52, h4) + cyc * 3.1;
    let orb_r = mix(0.24, 0.72, h4);
    wp = vec3<f32>(cos(orb_ang) * orb_r + sin(cyc * 7.0 + fi) * 0.04, y, sin(orb_ang) * orb_r * 0.85);
    let fade = smoothstep(0.0, 0.12, cyc) * smoothstep(1.0, 0.82, cyc);
    size_w = mix(0.004, 0.012, h3 * h3 * h3);
    col = vec3<f32>(3.0, 0.0, 0.0) * fade * (0.8 + 0.35 * pulse);
    core_hot = 0.72 * fade;
    softness = 0.78;
  } else {
    // 32 razor-thin crisp angled flying sparks erupting from the turbulent lower-right furnace
    let cyc = fract(h1 + t * mix(0.30, 0.58, h3) * 0.44);
    let fade = smoothstep(0.0, 0.12, cyc) * smoothstep(1.0, 0.72, cyc);
    wp = vec3<f32>(
      mix(0.04, 0.42, h2) + (cyc - 0.5) * 0.18,
      mix(-1.02, -0.36, cyc),
      mix(-0.32, 0.32, h4)
    );
    size_w = mix(0.0028, 0.0058, h2);
    stretch = mix(4.2, 7.6, h4);
    tilt_ang = -0.38 + (h1 - 0.5) * 0.42;
    col = vec3<f32>(3.4, 0.46, 0.025) * fade * (0.85 + 0.30 * pulse);
    core_hot = 0.96 * fade;
    softness = 0.52;
    bloom_w = 0.82;
  }

  let q = quad_uv(vid) * 2.0 - 1.0;
  let tc = cos(tilt_ang);
  let ts = sin(tilt_ang);
  let qs = vec2<f32>(q.x * stretch, q.y);
  let off_2d = vec2<f32>(qs.x * tc - qs.y * ts, qs.x * ts + qs.y * tc) * size_w;
  let vp = wp + vec3<f32>(off_2d.x, off_2d.y, 0.018);

  var out: EmberOut;
  out.pos = project_world(vp, t);
  out.luv = q;
  out.col = col;
  out.core_hot = core_hot;
  out.softness = softness;
  out.bloom_w = bloom_w;
  out.seed = h1 * 97.3 + h3 * 17.1;
  out.is_wisp = is_wisp;
  return out;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.luv, in.luv);
  if (d2 > 1.0) { discard; }
  let d = sqrt(d2);
  let wisp_mod = mix(1.0, smoothstep(0.18, 0.90, bm_fbm4(in.luv * 2.6 + vec2<f32>(in.seed, in.seed * 0.47))), in.is_wisp);
  let halo = exp(-d2 * (6.2 / max(in.softness, 0.4))) * smoothstep(1.0, 0.32, d) * wisp_mod;
  let speck = exp(-d2 * 64.0) * in.core_hot * (1.0 - in.is_wisp * 0.85);
  let col = in.col * halo + vec3<f32>(4.2, 0.42, 0.018) * speck;
  let bloom_a = clamp((halo * 0.72 + speck * 1.0) * in.bloom_w, 0.0, 1.0);
  return vec4<f32>(col, bloom_a);
}

// ---------------------------------------------------------------------------
// Pass 5: Subtle Translucent Front Atmospheric Mist Wrap (Volumetric Depth Threading)
// ---------------------------------------------------------------------------

@vertex
fn vs_mist(@builtin(vertex_index) vid: u32) -> BgOut {
  var out: BgOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_mist(in: BgOut) -> @location(0) vec4<f32> {
  let t = time_val();
  let asp = aspect_ratio();
  let p = vec2<f32>((in.uv.x * 2.0 - 1.0) * asp, 1.0 - in.uv.y * 2.0);

  // Faint wispy smoke ribbons threading softly across lower root, mid flanks & upper-left mist
  let drift = vec2<f32>(t * 0.025, -t * 0.055);
  let warp = vec2<f32>(
    bm_fbm4(p * 2.6 + drift),
    bm_fbm4(p * 2.6 + vec2<f32>(3.9, -2.1) + drift * 0.8)
  );
  let wisp = smoothstep(0.38, 0.90, bm_fbm4(p * 3.8 + (warp - 0.5) * 1.45 + drift * 1.2));

  let cool_zone = exp(-dot((p - vec2<f32>(-0.24, 0.42)) * vec2<f32>(1.65, 1.20), (p - vec2<f32>(-0.24, 0.42)) * vec2<f32>(1.65, 1.20)) * 2.8);
  let warm_zone = exp(-dot((p - vec2<f32>(0.20, -0.58)) * vec2<f32>(1.55, 1.35), (p - vec2<f32>(0.20, -0.58)) * vec2<f32>(1.55, 1.35)) * 2.5);
  let veil_alpha = clamp(wisp * (cool_zone * 0.16 + warm_zone * 0.22 + smoothstep(0.18, 0.58, abs(p.x)) * 0.09), 0.0, 0.28);

  let cool_mist = vec3<f32>(0.022, 0.036, 0.044);
  let warm_mist = vec3<f32>(0.115, 0.0, 0.0);
  let mist_col = mix(cool_mist, warm_mist, clamp(warm_zone * 1.4, 0.0, 1.0));
  return vec4<f32>(mist_col * veil_alpha, veil_alpha);
}
