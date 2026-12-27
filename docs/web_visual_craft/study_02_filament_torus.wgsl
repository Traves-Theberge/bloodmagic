// SPDX-License-Identifier: MIT
// Study 02 — Chromatic Filament Torus (C1-smooth 3D terraced fiber torus + 57,344 AA energy-conserving micro-filaments + live-sampled pixel-sort waterfall).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=chroma_spread, p2=waterfall_gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

@group(0) @binding(1) var sort_samp: sampler;
@group(0) @binding(2) var torus_tex: texture_2d<f32>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash11(p: f32) -> f32 {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
}

fn hash21(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453123);
}

// Smooth C1 periodic fine angular tuft field (higher harmonics prevent broad iris spokes!).
fn clump_field(ang: f32) -> f32 {
  let c1 = 0.5 + 0.5 * sin(ang * 23.0 + 1.1 + 0.9 * cos(ang * 11.0 - 0.5));
  let c2 = 0.5 + 0.5 * sin(ang * 47.0 - 2.3 + 0.7 * sin(ang * 29.0 + 1.4));
  let c3 = 0.5 + 0.5 * cos(ang * 83.0 + 0.7 + 0.6 * cos(ang * 41.0 - 1.9));
  return clamp(c1 * 0.28 + c2 * 0.38 + c3 * 0.34, 0.0, 1.0);
}

// 45-degree rotated angular value noise (eliminates 12/3/6/9 o'clock lattice seams).
fn vnoise_ang_rot(ang: f32, freq: f32, seed: f32) -> f32 {
  let ar = ang + 0.78539816;
  let p = vec2<f32>(cos(ar) * freq + seed, sin(ar) * freq - seed * 0.73);
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let cc = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(cc, d, w.x), w.y);
}

fn vnoise_ang_bl(ang: f32, freq: f32, seed: f32, d_ang: f32) -> f32 {
  let att = smoothstep(2.8, 0.8, freq * d_ang * 1.25);
  return mix(0.5, vnoise_ang_rot(ang, freq, seed), att);
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(b, a, h) + k * h * (1.0 - h);
}

// Rich mineral thin-film interference: opal-celadon, luminous mint-aqua, soft chartreuse-lime, orchid-violet, whisper of wine-rose.
fn thin_film(opd: f32, spread: f32) -> vec3<f32> {
  let s = clamp(spread, 0.0, 2.0);
  let wave = 0.5 + 0.5 * cos(TAU * (opd * vec3<f32>(0.88, 1.03, 1.21) + vec3<f32>(0.07, 0.0, -0.05)));
  let celadon = vec3<f32>(0.72, 0.84, 0.80);
  let aqua = vec3<f32>(0.18, 0.82, 0.74);
  let orchid = vec3<f32>(0.60, 0.42, 0.86);
  let lime = vec3<f32>(0.64, 0.90, 0.56);
  let t1 = mix(aqua, orchid, clamp(wave.b * 1.1 - wave.g * 0.45, 0.0, 1.0));
  let t2 = mix(t1, lime, smoothstep(0.52, 0.92, wave.g) * smoothstep(0.6, 0.15, wave.b) * 0.65);
  let irid = mix(t2, wave * vec3<f32>(0.88, 1.02, 0.94), 0.36);
  let wine_edge = smoothstep(0.78, 0.98, wave.r) * smoothstep(0.52, 0.16, wave.g);
  let irid_bm = mix(irid, vec3<f32>(0.64, 0.20, 0.38), wine_edge * 0.14);
  return mix(celadon, irid_bm, clamp(0.64 * s, 0.0, 0.94));
}

fn torus_geom(res: vec2<f32>) -> vec3<f32> {
  return vec3<f32>(res.x * 0.501, res.y * 0.413, min(res.x, res.y));
}

// C1-smooth sculpted 3D terraced torus heightfield (NO max() derivative creases!).
fn eval_height(r: f32, ang: f32, t: f32) -> f32 {
  let wob = (sin(ang * 3.0 + 0.8) * 0.55 + sin(ang * 7.0 - 1.2) * 0.45) * 0.0032;
  let rw = r + wob;

  // Concave inner bowl sweeping smoothly out of obsidian abyss up to rounded inner rim (~0.265).
  let bowl = pow(smoothstep(0.130, 0.275, rw), 0.72) * 0.82;
  // Thick plush domed outer cushion rising smoothly around 0.355.
  let outer_rise = smoothstep(0.245, 0.358, rw);
  let outer_fall = smoothstep(0.478, 0.358, rw);
  let cushion = pow(max(0.0, outer_rise * outer_fall), 0.68) * 0.98;

  // Smooth C1 blend (zero sharp ring seams!) + subtle sculpted canyon recess around 0.292.
  let merged = smax(bowl, cushion, 0.09);
  let canyon_dip = exp(-pow((rw - 0.292) / 0.019, 2.0)) * 0.18;
  let micro_terr = sin((rw - 0.14) * 92.0 + sin(t * 0.35) * 0.10) * 0.010;
  let fade_out = smoothstep(0.495, 0.418, rw);
  return (merged - canyon_dip + micro_terr * smoothstep(0.16, 0.24, rw)) * fade_out;
}

// Anti-aliased radial fiber relief (zero cardinal seams, zero Moire).
fn fiber_relief(r: f32, ang: f32, t: f32, spin: f32, d_ang: f32) -> vec2<f32> {
  let wave = sin(ang * 4.0 - t * 1.05 + r * 18.0) * 0.0028 * smoothstep(0.18, 0.46, r);
  let a = ang + t * 0.022 * spin + wave;
  let c_harm = clump_field(a);
  let tuft = vnoise_ang_bl(a, 34.0, 9.1, d_ang);
  let fine = vnoise_ang_bl(a, 78.0, 17.4, d_ang);
  let strand = clamp(c_harm * 0.26 + tuft * 0.36 + fine * 0.38, 0.0, 1.0);
  let incised = pow(smoothstep(0.42, 0.12, min(tuft, fine * 0.85 + 0.15)), 1.5);
  return vec2<f32>(strand, incised);
}

struct VsQuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsQuadOut {
  var o: VsQuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

// Pass 1a: C1-smooth sculpted 3D torus base tuned to exact AgX midtone saturation + blazing upper-right crest.
@fragment
fn fs_torus_bg(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let g = torus_geom(res);

  let px = in.uv * res;
  let d = (px - g.xy) / g.z;
  let de = vec2<f32>(d.x, d.y * 0.962);
  let r = length(de);
  let ang = atan2(de.y, de.x);
  let d_ang = 1.0 / max(r * g.z, 1.0);

  let tuft_env = clump_field(ang + t * 0.022 * spin) * 0.62
               + vnoise_ang_rot(ang + t * 0.022 * spin, 28.0, 13.7) * 0.38;
  let r_outer = 0.422 + tuft_env * 0.048;
  let inner_tuft = vnoise_ang_bl(ang + t * 0.022 * spin, 36.0, 21.3, d_ang);
  let r_hole = 0.138 + (inner_tuft - 0.5) * 0.013;

  let outer_alpha = smoothstep(r_outer + 0.022, r_outer - 0.028, r);
  if (outer_alpha <= 0.001) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  let hole_mask = smoothstep(r_hole, r_hole + 0.018, r);
  if (hole_mask <= 0.002) {
    return vec4<f32>(0.0005, 0.0005, 0.0006, 1.0);
  }

  // Smooth 3D surface normal from C1 heightfield.
  let eps = 0.0032;
  let h0 = eval_height(r, ang, t);
  let hx = eval_height(length(de + vec2<f32>(eps, 0.0)), atan2(de.y, de.x + eps), t);
  let hy = eval_height(length(de + vec2<f32>(0.0, eps)), atan2(de.y + eps, de.x), t);
  let N = normalize(vec3<f32>(-(hx - h0) / eps * 0.28, -(hy - h0) / eps * 0.28, 1.0));

  let fib = fiber_relief(r, ang, t, spin, d_ang);
  let strand = fib.x;
  let incised = fib.y;

  let T = normalize(vec3<f32>(cos(ang), sin(ang), 0.12 * (strand - 0.5)));
  let V = vec3<f32>(0.0, 0.0, 1.0);

  let L_key = normalize(vec3<f32>(0.64, -0.58, 0.50));
  let L_fill = normalize(vec3<f32>(-0.42, -0.35, 0.84));
  let L_bounce = normalize(vec3<f32>(-0.62, 0.62, 0.48));

  let ndl_key = max(dot(N, L_key), 0.0);
  let ndl_fill = max(dot(N, L_fill), 0.0);
  let ndl_bounce = max(dot(N, L_bounce), 0.0);

  let key_ang = pow(max(0.0, cos(ang + 0.72) * 0.5 + 0.5), 1.55);
  let crest_spec = pow(max(0.0, cos(ang + 0.68)), 3.4);
  let inner_bounce_ang = pow(max(0.0, cos(ang - 2.38)), 2.2) * smoothstep(0.29, 0.16, r);
  let shadow_left = pow(max(0.0, cos(ang + 2.75) * 0.5 + 0.5), 1.35);

  let H_key = normalize(L_key + V);
  let th = dot(T, H_key);
  let spec_aniso = pow(sqrt(max(0.0, 1.0 - th * th)), 9.0) * (0.52 + 0.48 * strand);
  let spec_broad = pow(max(dot(N, H_key), 0.0), 12.0);

  // Deep dramatic concave inner funnel shadow (matches ref!) + subtle single canyon dip.
  let canyon_ao = 1.0 - 0.24 * exp(-pow((r - 0.292) / 0.018, 2.0));
  let micro_ring_ao = 0.93 + 0.07 * (sin((r - 0.14) * 92.0) * 0.5 + 0.5);
  let inner_wall_ao = pow(smoothstep(r_hole, r_hole + 0.125, r), 1.35);
  let ao = canyon_ao * micro_ring_ao * (0.08 + 0.92 * inner_wall_ao);

  // Jewel-rich mineral thin-film iridescence on shaded/midtone flanks (never bleached white!).
  let ndv = clamp(dot(N, V), 0.0, 1.0);
  let opd = (1.0 - ndv) * 1.15
          + r * 2.15
          + sin(ang * 2.0 - 1.15) * 0.28
          + strand * 0.16
          + t * 0.035;
  let film = thin_film(opd, spread * (0.85 + 0.55 * shadow_left));

  let cool_slate = vec3<f32>(0.22, 0.28, 0.33);
  let rim_pearl = vec3<f32>(1.04, 1.08, 1.06);
  let aqua_bounce = vec3<f32>(0.24, 0.92, 0.82);
  let violet_shift = smoothstep(0.27, 0.44, r) * pow(max(0.0, cos(ang - 2.95)), 2.0);
  let lime_shift = smoothstep(0.24, 0.41, r) * pow(max(0.0, cos(ang + 1.85)), 2.3);

  var albedo = mix(cool_slate, film, 0.72 + 0.22 * shadow_left);
  albedo = mix(albedo, vec3<f32>(0.54, 0.38, 0.84), violet_shift * 0.34 * spread);
  albedo = mix(albedo, vec3<f32>(0.58, 0.88, 0.54), lime_shift * 0.30 * spread);
  albedo = mix(albedo, aqua_bounce, inner_bounce_ang * 0.72 * clamp(spread, 0.3, 1.8));
  albedo = mix(albedo, rim_pearl, crest_spec * 0.68);

  // Sweet-spot AgX exposure: rich velvety midtones (~0.24..0.68 linear) so thin-film colors glow like silk jewels!
  let diff = (0.14 + 0.62 * ndl_key * (0.38 + 0.62 * key_ang) + 0.26 * ndl_fill + 0.28 * ndl_bounce * inner_bounce_ang) * ao;
  let groove_cut = mix(1.0, 0.42, incised * (0.60 + 0.40 * (1.0 - crest_spec)));
  let fiber_mod = (0.76 + 0.46 * strand) * groove_cut;

  var col = albedo * diff * fiber_mod;

  // Blazing platinum-pearl HDR crest strictly along the ~1:00–2:30 outer cushion ridge (~2.4..3.8 linear!).
  let outer_crest_mask = smoothstep(0.28, 0.355, r) * smoothstep(0.455, 0.365, r);
  col += vec3<f32>(1.42, 1.48, 1.44) * (spec_aniso * 0.42 + spec_broad * 1.05) * outer_crest_mask * crest_spec * (0.68 + 0.42 * strand);

  // Luminous cross-cavity opal-aqua bounce highlight ONLY on the lower-left inner curved bowl.
  col += vec3<f32>(0.36, 1.12, 1.00) * inner_bounce_ang * (0.34 + 0.36 * strand) * smoothstep(0.145, 0.22, r) * groove_cut;

  // Subtle soft lip catchlight (broad, never a painted white circle!).
  let lip_catch = exp(-pow((r - 0.266) / 0.026, 2.0)) * key_ang * (0.28 + 0.72 * crest_spec);
  col += vec3<f32>(0.96, 1.04, 1.00) * lip_catch * 0.32 * (0.55 + 0.45 * strand) * groove_cut;

  col = mix(vec3<f32>(0.0005, 0.0005, 0.0006), col, hole_mask);
  let a = select(outer_alpha, 1.0, r < 0.395);
  return vec4<f32>(col * a, a);
}

// Pass 1b: 57,344 energy-conserving AA silky micro-filaments (zero zipper aliasing, fast ALU!).
struct HairOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) alpha: f32,
};

@vertex
fn vs_hair(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> HairOut {
  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let g = torus_geom(res);

  let fid = f32(iid);
  let h0 = hash11(fid * 0.713 + 1.37);
  let h1 = hash11(fid * 1.917 + 7.13);
  let h2 = hash11(fid * 3.311 + 19.4);
  let h3 = hash11(fid * 5.173 + 31.9);

  let bf = fract(fid * 0.61803398875 + h0 * 0.0007);
  let base_ang = bf * TAU + t * 0.022 * spin;

  var r_start = 0.20;
  var len = 0.06;
  var is_outer = 0.0;
  var is_inner = 0.0;

  // Fast seam-free periodic clump & fine tuft modulation.
  let clump = clump_field(base_ang);
  let fine_tuft = 0.5 + 0.5 * sin(base_ang * 73.0 + 3.1 * clump + 0.5 * cos(base_ang * 41.0));

  if (h2 < 0.20) {
    // Crisp inward-encroaching cavity teeth & concave bowl roots (serrated edge dipping into black hole!).
    is_inner = 1.0;
    let dip = pow(h1, 2.0) * 0.027;
    r_start = 0.138 - dip;
    len = 0.056 + 0.095 * h3;
  } else if (h2 < 0.66) {
    // Continuous radial silky body bristles across funnel, canyon step, and plush outer cushion.
    r_start = 0.158 + pow(h1, 0.90) * 0.242;
    len = 0.048 + 0.072 * h3;
    let near_canyon = exp(-pow((r_start + len * 0.4 - 0.292) / 0.019, 2.0));
    len = len * (1.0 - 0.22 * near_canyon);
  } else {
    // Lush feathery outer silk halo radiating smoothly into obsidian.
    is_outer = 1.0;
    r_start = 0.372 + h1 * 0.058;
    len = 0.028 + 0.064 * clump + 0.032 * pow(h3, 1.8) + 0.016 * fine_tuft;
  }

  let r_end = r_start + len;

  // Living harmonic bristle breeze.
  let breeze = sin(base_ang * 5.0 - t * 1.3 + h0 * 1.1) * 0.008
             + sin(base_ang * 11.0 + t * 2.0 + r_start * 16.0) * 0.003;
  let ang_tip = base_ang + breeze * (0.4 + 1.1 * is_outer + 0.35 * is_inner);

  var cx_i = 0.0; var cy_i = 0.0;
  if (vid == 0u) { cx_i = 0.0; cy_i = -1.0; }
  else if (vid == 1u) { cx_i = 1.0; cy_i = -1.0; }
  else if (vid == 2u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 3u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 4u) { cx_i = 1.0; cy_i = -1.0; }
  else { cx_i = 1.0; cy_i =  1.0; }

  let ang_cur = mix(base_ang, ang_tip, cx_i);
  let r_cur = mix(r_start, r_end, cx_i);
  let dir = vec2<f32>(cos(ang_cur), sin(ang_cur));
  let pos_e = dir * r_cur;
  let px_center = g.xy + vec2<f32>(pos_e.x, pos_e.y / 0.962) * g.z;

  // Energy-conserving AA width: ALWAYS >= 0.62 px half-width so zero dashed pixel-skipping/zipper aliasing!
  let desired_w = (0.34 + 0.34 * h0 * h0) * (g.z / 768.0) * mix(1.0, 0.36, cx_i);
  let actual_w = max(desired_w, 0.62);
  let aa_cov = desired_w / actual_w;

  let perp = vec2<f32>(-dir.y, dir.x);
  let px = px_center + perp * (cy_i * actual_w);
  let ndc = vec2<f32>(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0);

  let r_mid = 0.5 * (r_start + r_end);
  let crest_spec = pow(max(0.0, cos(base_ang + 0.68)), 3.4);
  let key_ang = pow(max(0.0, cos(base_ang + 0.72) * 0.5 + 0.5), 1.55);
  let inner_bounce = pow(max(0.0, cos(base_ang - 2.38)), 2.2) * smoothstep(0.30, 0.16, r_mid);
  let shadow_left = pow(max(0.0, cos(base_ang + 2.75) * 0.5 + 0.5), 1.35);
  let canyon_ao = 1.0 - 0.24 * exp(-pow((r_mid - 0.292) / 0.018, 2.0));
  let inner_wall_ao = pow(smoothstep(0.135, 0.265, r_mid), 1.25);

  let opd = r_mid * 2.2 + sin(base_ang * 2.0 - 1.15) * 0.28 + h0 * 0.22 + clump * 0.22 + t * 0.035;
  var col = thin_film(opd, spread * (0.88 + 0.52 * shadow_left));
  let violet_a = pow(max(0.0, cos(base_ang - 2.95)), 2.0) * smoothstep(0.27, 0.45, r_mid);
  let lime_a = pow(max(0.0, cos(base_ang + 1.85)), 2.3) * smoothstep(0.24, 0.42, r_mid);
  col = mix(col, vec3<f32>(0.58, 0.42, 0.86), violet_a * 0.36 * spread);
  col = mix(col, vec3<f32>(0.62, 0.90, 0.58), lime_a * 0.32 * spread);
  col = mix(col, vec3<f32>(0.24, 0.96, 0.86), inner_bounce * 0.72);
  col = mix(col, vec3<f32>(1.08, 1.12, 1.10), crest_spec * 0.68);

  // Sweet-spot AgX HDR intensity preserving lush opal midtones + blazing 1:30 crest!
  let bright = (0.16 + 0.56 * key_ang + 1.75 * crest_spec * smoothstep(0.26, 0.38, r_mid) + 0.95 * inner_bounce)
             * canyon_ao * (0.28 + 0.72 * inner_wall_ao) * (0.78 + 0.34 * clump);
  col = col * bright;
  col += vec3<f32>(1.65, 1.72, 1.68) * crest_spec * pow(h1, 1.9) * smoothstep(0.28, 0.39, r_mid);

  // 28% dark incised obsidian shadow needles carving crisp tactile depth!
  let incised = (iid % 7u) < 2u;
  var alpha = (0.34 + 0.46 * h1) * (0.72 + 0.28 * clump);
  if (incised) {
    col = vec3<f32>(0.004, 0.005, 0.008);
    alpha = select(0.46, 0.78, is_inner > 0.5 || is_outer > 0.5);
  } else if (is_outer > 0.5) {
    col = mix(col, vec3<f32>(0.88, 0.95, 0.92) * (0.22 + 0.78 * bright), 0.32);
    alpha = (0.38 + 0.52 * h3) * smoothstep(0.0, 0.25, clump + 0.14);
  } else if (is_inner > 0.5) {
    alpha = 0.52 + 0.36 * h3;
    col = col * (0.42 + 1.05 * inner_bounce);
  }

  var o: HairOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(cx_i, cy_i);
  o.color = col;
  o.alpha = clamp(alpha * aa_cov, 0.0, 0.90);
  return o;
}

@fragment
fn fs_hair(in: HairOut) -> @location(0) vec4<f32> {
  let cross_env = exp(-in.local.y * in.local.y * 2.5);
  let root_fade = smoothstep(0.0, 0.14, in.local.x);
  let tip_fade = smoothstep(1.0, 0.14, in.local.x);
  let a = in.alpha * cross_env * root_fade * tip_fade;
  return vec4<f32>(in.color * a, a);
}

// Pass 2: Lush gothic cathedral pixel-sort crown + razor-sliced liquid iridescent waterfall.
@fragment
fn fs_sort_composite(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let wf_gain = clamp(u.u1.z, 0.2, 1.8);
  let g = torus_geom(res);

  let torus = textureSampleLevel(torus_tex, sort_samp, in.uv, 0.0);

  let px_x_1 = floor(in.uv.x * res.x);
  let px_x_c = floor(in.uv.x * 200.0);
  let h_col = hash11(px_x_1 * 1.13 + 7.4);
  let h_col2 = hash11(px_x_1 * 2.71 + 41.2);
  let h_col3 = hash11(px_x_1 * 4.37 + 89.6);
  let h_cl = hash11(px_x_c * 1.97 + 15.9);
  let h_cl2 = hash11(px_x_c * 0.73 + 63.1);

  let dx_n = (in.uv.x - 0.501) * (res.x / g.z);
  let x_u = in.uv.x;
  let cy_u = g.y / res.y;
  let span_r = 0.438;
  let inside_x = max(0.0, span_r * span_r - dx_n * dx_n);
  let y_half_n = sqrt(inside_x) / 0.962 * (g.z / res.y);

  let y_top_edge = clamp(cy_u - y_half_n + 0.038, 0.05, 0.95);
  let y_bot_edge = clamp(cy_u + y_half_n - 0.042, 0.05, 0.95);
  let top_edge_col = textureSampleLevel(torus_tex, sort_samp, vec2<f32>(in.uv.x, y_top_edge), 0.0).rgb;
  let bot_edge_col = textureSampleLevel(torus_tex, sort_samp, vec2<f32>(in.uv.x, y_bot_edge), 0.0).rgb;

  var streak = vec3<f32>(0.0);

  // --- UPWARD GOTHIC CATHEDRAL PIXEL-SORT CROWN ---
  // Combines crisp towering spires with a lush brushed silver-grey mid-skirt (y=0.06..0.22)!
  let left_spire = exp(-pow((x_u - 0.466) / 0.034, 2.0)) * 1.02;
  let right_spires = exp(-pow((x_u - 0.635) / 0.098, 2.0)) * 1.06;
  let far_needle = exp(-pow((x_u - 0.748) / 0.026, 2.0)) * 0.68;
  let mid_valley = 1.0 - 0.64 * exp(-pow((x_u - 0.518) / 0.026, 2.0));
  let left_hug = smoothstep(0.08, 0.40, x_u) * 0.14;
  let crown_env = clamp((left_hug + left_spire + right_spires + far_needle) * mid_valley, 0.0, 1.04)
                * smoothstep(0.08, 0.19, x_u) * smoothstep(0.89, 0.77, x_u);

  let breath_up = 0.014 * sin(t * 1.45 + h_cl * 14.0 + x_u * 21.0);
  // Staggered mid-height veil + sparse towering needles reaching y=0.0!
  let skirt_len = max(0.0, crown_env * (0.045 + 0.14 * h_cl + 0.08 * h_col));
  let spire_len = max(0.0, crown_env * (0.03 + 0.48 * pow(h_col, 2.55) + 0.14 * pow(h_cl, 1.9)) + breath_up * crown_env);
  let dist_up = y_top_edge - in.uv.y;
  let up_skirt = smoothstep(skirt_len, skirt_len * 0.08, dist_up) * step(0.0, dist_up) * (0.22 + 0.78 * h_col2) * 0.48;
  let up_spire = step(0.32, h_col2 * 0.68 + h_cl2 * 0.32) * smoothstep(spire_len, spire_len * 0.06, dist_up) * step(0.0, dist_up) * (0.30 + 0.70 * h_col3);
  let up_shimmer = 0.86 + 0.14 * sin(dist_up * 26.0 + t * 2.1 + h_col * 18.0);
  let up_base = mix(vec3<f32>(0.50, 0.52, 0.54), vec3<f32>(1.28, 1.32, 1.34), h_col2);
  let up_col = mix(up_base, top_edge_col * 0.75 + vec3<f32>(0.22), 0.24);
  streak += up_col * (up_skirt + up_spire) * up_shimmer * 0.62 * wf_gain * smoothstep(cy_u, cy_u - 0.10, in.uv.y);

  // --- DOWNWARD CHROMATIC SILK PIXEL-SORT WATERFALL ---
  let dist_dn = in.uv.y - y_bot_edge;
  if (dist_dn > -0.025) {
    let drop_n = clamp(dist_dn / 0.54, 0.0, 1.2);
    let dens_env = smoothstep(0.06, 0.52, x_u) * smoothstep(0.95, 0.78, x_u);
    let col_gate = mix(
      step(0.60, h_col2 * 0.72 + h_cl2 * 0.28),
      0.16 + 0.84 * pow(h_col2, 1.5),
      smoothstep(0.26, 0.52, x_u)
    );

    let len_reach = (0.44 + 0.72 * dens_env) * (0.52 + 0.66 * pow(h_col, 0.88)) + 0.05 * sin(t * 1.1 + h_cl * 16.0);
    let tail_fade = smoothstep(len_reach, len_reach * 0.12, drop_n) * smoothstep(1.01, 0.93, in.uv.y);
    let edge_corner_cut = smoothstep(0.06, 0.17, x_u) * smoothstep(0.96, 0.84, x_u);

    let drip_wave = 0.80 + 0.20 * sin(in.uv.y * 26.0 - t * (1.6 + 1.2 * h_col) + h_col2 * 22.0);
    let strand_sharp = 0.14 + 0.86 * pow(h_col, 1.4);
    let strand_gap = smoothstep(0.10, 0.56, h_col3 * 0.6 + h_col2 * 0.4);

    // Rich liquid iridescent refraction pool shifted slightly up & saturated (emerald-aqua core, golden-amber left, sapphire-orchid right).
    let aqua_pool = exp(-pow((x_u - 0.66) / 0.135, 2.0) - pow((in.uv.y - 0.74) / 0.105, 2.0));
    let cerulean_pool = exp(-pow((x_u - 0.75) / 0.095, 2.0) - pow((in.uv.y - 0.72) / 0.085, 2.0));
    let amber_pool = exp(-pow((x_u - 0.52) / 0.09, 2.0) - pow((in.uv.y - 0.70) / 0.075, 2.0));
    let violet_pool = exp(-pow((x_u - 0.68) / 0.125, 2.0) - pow((in.uv.y - 0.68) / 0.07, 2.0));

    let pewter_tail = vec3<f32>(0.40, 0.44, 0.44);
    let opd_wf = x_u * 4.4 + drop_n * 0.85 + h_cl * 0.35 + t * 0.045;
    let pool_decay = smoothstep(0.90, 0.66, in.uv.y);
    var wf_col = mix(pewter_tail, bot_edge_col * 0.75 + thin_film(opd_wf, spread) * 0.48, 0.55 * pool_decay + 0.16);
    wf_col = mix(wf_col, vec3<f32>(0.10, 0.96, 0.82), aqua_pool * 0.90 * clamp(spread, 0.3, 1.6));
    wf_col = mix(wf_col, vec3<f32>(0.16, 0.52, 1.02), cerulean_pool * 0.68 * clamp(spread, 0.3, 1.6));
    wf_col = mix(wf_col, vec3<f32>(0.94, 0.72, 0.22), amber_pool * 0.58 * clamp(spread, 0.3, 1.6));
    wf_col = mix(wf_col, vec3<f32>(0.68, 0.34, 0.96), violet_pool * 0.48 * clamp(spread, 0.3, 1.6));

    let pool_boost = (aqua_pool * 0.52 + cerulean_pool * 0.32 + amber_pool * 0.22 + violet_pool * 0.16)
                   * (0.24 + 0.76 * strand_sharp) * strand_gap * smoothstep(0.0, 0.12, drop_n + 0.02);
    let bar_bright = col_gate * strand_sharp * tail_fade * drip_wave * edge_corner_cut * (0.24 + 0.76 * dens_env);
    let start_ramp = smoothstep(-0.025, 0.04, dist_dn);
    streak += wf_col * (bar_bright * 0.68 + pool_boost) * wf_gain * start_ramp;
  }

  let obsidian = vec3<f32>(0.0005, 0.0005, 0.0006);
  let behind = streak * (1.0 - torus.a);
  let final_col = obsidian * (1.0 - torus.a) + torus.rgb + behind;
  return vec4<f32>(final_col, 1.0);
}
