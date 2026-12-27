// SPDX-License-Identifier: MIT
// Study 02 v2 — Relic Eclipse: Dark Gothic 4-Tier Layered Filament Torus (72,000 counter-rotating AA micro-filaments + obsidian-ruby fissures + selective bloom).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=chroma_spread, p2=waterfall_gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look (+10 selective bloom)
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

fn tuft_field(ang: f32) -> f32 {
  let c1 = 0.5 + 0.5 * sin(ang * 23.0 + 0.9 + 0.7 * cos(ang * 11.0 - 0.5));
  let c2 = 0.5 + 0.5 * sin(ang * 47.0 - 2.1 + 0.6 * sin(ang * 29.0 + 1.4));
  let c3 = 0.5 + 0.5 * cos(ang * 89.0 + 0.6 + 0.5 * cos(ang * 41.0 - 1.9));
  return clamp(c1 * 0.26 + c2 * 0.38 + c3 * 0.36, 0.0, 1.0);
}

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

fn torus_geom(res: vec2<f32>) -> vec3<f32> {
  return vec3<f32>(res.x * 0.50, res.y * 0.415, min(res.x, res.y));
}

// Subtle opposing parallax offsets per tier so elevation depth breathes in motion.
fn tier_offset(tier: u32, t: f32) -> vec2<f32> {
  let bx = sin(t * 0.48) * 0.0042;
  let by = cos(t * 0.36) * 0.0032;
  if (tier == 3u) { return vec2<f32>(-bx * 0.8, -by * 0.6 + 0.005); }
  if (tier == 0u) { return vec2<f32>(-bx * 0.3, by * 0.4 + 0.002); }
  if (tier == 2u) { return vec2<f32>(bx * 0.55 + 0.003, by * 0.55 - 0.004); }
  return vec2<f32>(bx * 1.15 - 0.0045, by * 0.95 - 0.0085);
}

// Brooding gothic nocturnal thin-film iridescence: deep obsidian-indigo, cathedral amethyst, moonlit opal silver-cyan.
fn gothic_film(opd: f32, spread: f32) -> vec3<f32> {
  let s = clamp(spread, 0.0, 2.0);
  let wave = 0.5 + 0.5 * cos(TAU * (opd * vec3<f32>(0.88, 1.04, 1.22) + vec3<f32>(0.12, 0.0, -0.06)));
  let obsidian_slate = vec3<f32>(0.055, 0.052, 0.088);
  let amethyst = vec3<f32>(0.24, 0.09, 0.44);
  let moon_cyan = vec3<f32>(0.12, 0.58, 0.66);
  let opal_silver = vec3<f32>(0.58, 0.68, 0.76);
  let band1 = mix(amethyst, moon_cyan, smoothstep(0.28, 0.86, wave.g));
  let band2 = mix(band1, opal_silver, smoothstep(0.68, 0.98, wave.b * 0.55 + wave.g * 0.45) * 0.35);
  return mix(obsidian_slate, band2, clamp(0.62 * s, 0.0, 0.92));
}

// Strict AgX-calibrated arterial blood-crimson (0.16..0.72 linear, zero G/B prevents coral/salmon wash!).
fn blood_seam(intensity: f32) -> vec3<f32> {
  return vec3<f32>(clamp(intensity, 0.0, 0.72), 0.0, 0.0);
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

// Pass 1a: Sculpted razor-precision 4-Tier Gothic Relic Torus with deep chiaroscuro & obsidian-ruby overhangs.
@fragment
fn fs_torus_bg(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let g = torus_geom(res);

  let px = in.uv * res;
  let d_base = (px - g.xy) / g.z;
  let de_base = vec2<f32>(d_base.x, d_base.y * 0.955);

  let d3 = de_base - tier_offset(3u, t);
  let d0 = de_base - tier_offset(0u, t);
  let d2 = de_base - tier_offset(2u, t);
  let d1 = de_base - tier_offset(1u, t);

  let r3 = length(d3); let a3 = atan2(d3.y, d3.x);
  let r0 = length(d0); let a0 = atan2(d0.y, d0.x);
  let r2 = length(d2); let a2 = atan2(d2.y, d2.x);
  let r1 = length(d1); let a1 = atan2(d1.y, d1.x);
  let da = 1.0 / max(length(de_base) * g.z, 1.0);

  // Tier 3 (deep outer gossamer halo silhouette).
  let rot3 = a3 - t * 0.055 * spin;
  let tuft3 = tuft_field(rot3) * 0.65 + vnoise_ang_rot(rot3, 32.0, 5.1) * 0.35;
  let r3_out = 0.430 + tuft3 * 0.052;
  let cov3 = smoothstep(r3_out + 0.022, r3_out - 0.032, r3);
  if (cov3 <= 0.001) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  // Tier 0 (inner recessed eclipse lip & glass-pure void sanctum).
  let rot0 = a0 + t * 0.14 * spin;
  let inner_tuft = vnoise_ang_bl(rot0, 42.0, 19.3, da);
  let r0_hole = 0.128 + (inner_tuft - 0.5) * 0.010;
  let hole_open = smoothstep(r0_hole, r0_hole + 0.014, r0);

  // Razor-precision architectural ring boundaries (zero wobbly blobs!).
  let rot1 = a1 - t * 0.115 * spin;
  let rot2 = a2 + t * 0.075 * spin;
  let r1_in = 0.214;
  let r1_out = 0.303;
  let r2_in = 0.318;
  let r2_out = 0.412;

  let m1 = smoothstep(r1_in - 0.0028, r1_in + 0.0028, r1) * smoothstep(r1_out + 0.0028, r1_out - 0.0028, r1);
  let m2 = smoothstep(r2_in - 0.0028, r2_in + 0.0032, r2) * smoothstep(r2_out + 0.008, r2_out - 0.004, r2);

  // Antique forged occult compass ticks along bevel ledges (subtle silver-platinum micro-engraving).
  let filig1 = pow(0.5 + 0.5 * cos(rot1 * 48.0), 14.0) * (exp(-pow((r1 - 0.222) / 0.0022, 2.0)) + exp(-pow((r1 - 0.295) / 0.0022, 2.0)));
  let filig2 = pow(0.5 + 0.5 * cos(rot2 * 64.0), 16.0) * exp(-pow((r2 - 0.402) / 0.0022, 2.0));
  let arch_notch1 = pow(0.5 + 0.5 * cos(rot1 * 16.0), 34.0) * exp(-pow((r1 - 0.258) / 0.028, 2.0));

  // Dramatic chiaroscuro lighting: brooding obsidian shadow across 75%, razor moonlight at 1:30!
  let key_c = pow(max(0.0, cos(a1 + 0.70) * 0.5 + 0.5), 2.1);
  let crest_spec = pow(max(0.0, cos(a2 + 0.66)), 4.6);
  let crest_spec1 = pow(max(0.0, cos(a1 + 0.70)), 4.2);
  let rim_back = pow(max(0.0, cos(a2 + 2.45)), 4.0);
  let opal_bounce = pow(max(0.0, cos(a0 - 2.38)), 2.5);
  let twilight_side = pow(max(0.0, cos(a2 + 2.75) * 0.5 + 0.5), 1.5);

  // Traveling slow occult heartbeat pulses deep inside inter-tier obsidian chasms.
  let pulse_a = 0.55 + 0.45 * sin(a1 * 2.0 - t * 1.10 + 0.4);
  let pulse_b = 0.52 + 0.48 * sin(a2 * 3.0 + t * 0.85 - 0.8);
  let pulse_c = 0.58 + 0.42 * cos(a0 * 2.0 + t * 1.30 + 1.2);

  // --- Tier 3: Deep Outer Gossamer Cathedral Halo ---
  let f3 = vnoise_ang_bl(rot3, 52.0, 7.1, da);
  let h3_shade = smoothstep(r3_out + 0.015, 0.398, r3);
  var col = vec3<f32>(0.008, 0.006, 0.016) * (0.45 + 0.85 * f3) * (0.28 + 0.72 * key_c) * h3_shade;
  col += gothic_film(r3 * 2.2 + t * 0.04, spread) * (0.04 + 0.08 * twilight_side) * h3_shade * (0.4 + 0.6 * tuft3);
  // Crisp hard obsidian drop shadow cast OUTWARD by Tier 2 collar onto Tier 3!
  let sh_2_on_3 = smoothstep(r2_out - 0.001, r2_out + 0.028, r2);
  col *= (0.08 + 0.92 * sh_2_on_3);
  // Razor-thin smoldering blood-ruby line bleeding under Tier 2's outer overhang!
  let seam_outer = exp(-pow((r2 - (r2_out + 0.004)) / 0.0052, 2.0)) * pulse_b;
  col += blood_seam(0.46 * seam_outer * (0.55 + 0.45 * (1.0 - crest_spec)));

  // --- Tier 0: Abyssal Recessed Inner Eclipse Funnel ---
  let is_inner = smoothstep(r1_in + 0.006, r1_in - 0.003, r1);
  if (is_inner > 0.001) {
    let f0 = vnoise_ang_bl(rot0, 56.0, 14.3, da);
    let wall_slope = pow(smoothstep(r0_hole, 0.214, r0), 1.55);
    var c0 = vec3<f32>(0.009, 0.007, 0.018) * (0.35 + 0.85 * f0) * wall_slope;
    c0 += gothic_film(r0 * 2.6 - t * 0.03, spread) * 0.14 * wall_slope * (0.4 + 0.6 * f0);
    // Haunting moonlit opal-cyan cross-cavity bounce ONLY on lower-left inner curved bowl!
    c0 += vec3<f32>(0.10, 0.56, 0.62) * opal_bounce * smoothstep(r0_hole + 0.004, 0.195, r0) * 0.68 * (0.4 + 0.6 * f0);
    // Deep velvet drop shadow cast INWARD by overhanging Tier 1 braided crown!
    let sh_1_on_0 = smoothstep(r1_in + 0.001, r1_in - 0.026, r1);
    c0 *= (0.06 + 0.94 * sh_1_on_0);
    // Razor-thin arterial blood-crimson eclipse fissure beneath Tier 1's inner lip!
    let seam_inner = exp(-pow((r1 - (r1_in - 0.0035)) / 0.0052, 2.0)) * pulse_a;
    c0 += blood_seam(0.56 * seam_inner);
    // Faint whisper of smoldering ruby grazing the upper-right black-hole lip.
    let ember_lip = exp(-pow((r0 - (r0_hole + 0.006)) / 0.0045, 2.0)) * pow(max(0.0, cos(a0 + 0.72)), 2.8) * pulse_c;
    c0 += blood_seam(0.36 * ember_lip);
    c0 = mix(vec3<f32>(0.0003, 0.0002, 0.0005), c0, hole_open);
    col = mix(col, c0, is_inner);
  }

  // --- Deep Forged Floating Chasm (between Tier 1 outer & Tier 2 inner: r1_out..r2_in) ---
  let chasm_mask = smoothstep(r1_out - 0.002, r1_out + 0.002, r1) * smoothstep(r2_in + 0.002, r2_in - 0.002, r2);
  let chasm_center = 0.5 * (r1_out + r2_in);
  // Thin razor molten blood-crimson crack framed by pitch-black obsidian walls!
  let chasm_core = exp(-pow((r1 - chasm_center) / 0.0040, 2.0)) * (0.62 + 0.38 * pulse_a);
  col = mix(col, vec3<f32>(0.0008, 0.0004, 0.001) + blood_seam(0.62 * chasm_core), chasm_mask * 0.98);

  // --- Tier 2: Elevated Outer Radiant Obsidian-Filament Collar ---
  if (m2 > 0.001) {
    let t2 = clamp((r2 - r2_in) / max(r2_out - r2_in, 0.001), 0.0, 1.0);
    let prof2 = sin(t2 * PI);
    let bevel2_in = exp(-pow(t2 / 0.055, 2.0));
    let bevel2_out = exp(-pow((1.0 - t2) / 0.065, 2.0));
    let tuft2 = tuft_field(rot2);
    let f2 = vnoise_ang_bl(rot2, 64.0, 23.7, da);
    let strand2 = clamp(tuft2 * 0.35 + f2 * 0.65, 0.0, 1.0);
    let incised2 = pow(smoothstep(0.42, 0.08, f2), 1.6);

    // Two finely stepped architectural sub-ledges inside Tier 2 collar for richer layered depth.
    let step_flute2 = 1.0 - 0.52 * exp(-pow((t2 - 0.44) / 0.038, 2.0));
    let opd2 = r2 * 2.1 + sin(a2 * 2.0 - 1.1) * 0.25 + f2 * 0.14 + t * 0.032;
    let base2 = gothic_film(opd2, spread * (0.85 + 0.45 * twilight_side));
    let diff2 = (0.04 + 0.22 * key_c + 0.09 * twilight_side) * (0.35 + 0.65 * prof2) * step_flute2;
    let cut2 = mix(1.0, 0.18, incised2 * (0.76 + 0.24 * (1.0 - crest_spec)));
    var c2 = base2 * diff2 * (0.48 + 0.72 * strand2) * cut2;

    // Razor moonlit silver-platinum crest keeping individual brushed fiber streaks legible!
    let spec2 = pow(prof2, 0.68) * crest_spec * (0.42 + 0.68 * strand2) * step_flute2;
    c2 += vec3<f32>(1.48, 1.66, 1.82) * spec2 * 1.18 * mix(1.0, 0.42, incised2);
    // Whisper counter-rim twilight sheen at ~8:00 outer flank.
    c2 += vec3<f32>(0.24, 0.16, 0.44) * rim_back * bevel2_out * 0.55;
    // Forged knife-edge bevel catchlights scream stacked physical metal plates!
    c2 += mix(vec3<f32>(0.18, 0.34, 0.42), vec3<f32>(1.28, 1.42, 1.56), key_c) * bevel2_out * (0.18 + 0.82 * key_c) * 0.72;
    c2 += blood_seam(0.38 * pulse_b) * bevel2_in * (0.55 + 0.45 * (1.0 - key_c));
    c2 += vec3<f32>(0.78, 0.90, 1.02) * filig2 * (0.20 + 0.80 * key_c) * 0.55;

    // Razor drop shadow cast OUTWARD by higher Tier 1 sovereign crown onto Tier 2!
    let sh_1_on_2 = smoothstep(r1_out - 0.001, r1_out + 0.024, r1);
    c2 *= (0.09 + 0.91 * sh_1_on_2);
    // Faint blood-crimson ambient bounce hugging Tier 2's inner shadow undercut.
    c2 += blood_seam(0.24 * pulse_a) * exp(-pow((r1 - (r1_out + 0.006)) / 0.011, 2.0));

    col = mix(col, c2, m2);
  }

  // --- Tier 1: Sovereign Elevated Dark Obsidian Braided Crown (ZERO polka-dots!) ---
  if (m1 > 0.001) {
    let t1 = clamp((r1 - r1_in) / max(r1_out - r1_in, 0.001), 0.0, 1.0);
    let prof1 = sin(t1 * PI);
    // Fine sculpted oblique braided silk fluting (tight high-freq gothic cord, zero turbine spokes!).
    let helix = sin(rot1 * 88.0 + t1 * 18.0);
    let rib_hi = pow(max(0.0, helix * 0.5 + 0.5), 2.2);
    let rib_cut = pow(max(0.0, -helix * 0.5 + 0.5), 1.6);
    // Crisp concentric obsidian channel splitting Tier 1 into inner & outer stepped gothic ledges!
    let inner_step = 1.0 - 0.56 * exp(-pow((t1 - 0.48) / 0.048, 2.0));

    let f1 = vnoise_ang_bl(rot1 + t1 * 0.24, 62.0, 31.1, da);
    let bevel1_in = exp(-pow(t1 / 0.056, 2.0));
    let bevel1_out = exp(-pow((1.0 - t1) / 0.056, 2.0));

    let opd1 = t1 * 1.15 + r1 * 1.8 - t * 0.04;
    let base1 = mix(vec3<f32>(0.022, 0.019, 0.040), gothic_film(opd1, spread * 0.92), 0.38 + 0.62 * rib_hi);
    let diff1 = (0.042 + 0.26 * key_c + 0.14 * opal_bounce * (1.0 - t1)) * (0.36 + 0.64 * prof1) * inner_step;
    var c1 = base1 * diff1 * (0.44 + 0.76 * f1) * mix(1.0, 0.26, rib_cut);

    // Subtle vaulted gothic rib highlights & razor silver-white upper-right crest!
    c1 += vec3<f32>(1.38, 1.54, 1.72) * pow(prof1, 0.75) * crest_spec1 * (0.30 + 0.70 * rib_hi) * inner_step * 1.18;
    c1 += mix(vec3<f32>(0.18, 0.38, 0.46), vec3<f32>(1.45, 1.55, 1.66), key_c) * (bevel1_out * 0.78 + bevel1_in * 0.62) * (0.20 + 0.80 * key_c);
    // Faint arterial blood-crimson under-lighting caught along bottom bevel overhangs!
    c1 += blood_seam(0.42 * pulse_a) * (bevel1_in * 0.78 + bevel1_out * 0.92) * (0.55 + 0.45 * (1.0 - key_c));
    // Crisp antique compass filigree notches & delicate vaulted arch ticks.
    c1 += vec3<f32>(1.05, 1.18, 1.32) * (filig1 * 0.72 + arch_notch1 * 0.14) * (0.18 + 0.82 * key_c);

    col = mix(col, c1, m1);
  }

  col = mix(vec3<f32>(0.0003, 0.0002, 0.0005), col, hole_open);
  let a = select(cov3, 1.0, r3 < 0.405);
  return vec4<f32>(col * a, a);
}

// Pass 1b: 72,000 Energy-Conserving AA Micro-Filaments across 4 Painter-Ordered Counter-Rotating Strata!
// Order: Tier 3 (14k halo) -> Tier 0 (10k inner eclipse) -> Tier 2 (26k outer collar) -> Tier 1 (22k braided sovereign crown).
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

  var tier: u32 = 3u;
  var local_i = iid;
  if (iid < 14000u) {
    tier = 3u; local_i = iid;
  } else if (iid < 24000u) {
    tier = 0u; local_i = iid - 14000u;
  } else if (iid < 50000u) {
    tier = 2u; local_i = iid - 24000u;
  } else {
    tier = 1u; local_i = iid - 50000u;
  }

  let lf = f32(local_i);
  let bf = fract(lf * 0.61803398875 + h0 * 0.0008);
  var base_ang = bf * TAU;

  if (tier == 3u) { base_ang -= t * 0.055 * spin; }
  else if (tier == 0u) { base_ang += t * 0.14 * spin; }
  else if (tier == 2u) { base_ang += t * 0.075 * spin; }
  else { base_ang -= t * 0.115 * spin; }

  let off = tier_offset(tier, t);
  let tuft = tuft_field(base_ang);
  let fine = 0.5 + 0.5 * sin(base_ang * 79.0 + 2.8 * tuft);

  var r_start = 0.25;
  var len = 0.06;
  var tilt = 0.0;
  var desired_base = 0.30;
  var col = vec3<f32>(0.5);
  var alpha = 0.45;
  let incised = (local_i % 3u) == 0u;

  let key_c = pow(max(0.0, cos(base_ang + 0.70) * 0.5 + 0.5), 2.1);
  let crest_spec = pow(max(0.0, cos(base_ang + 0.68)), 4.2);
  let opal_bounce = pow(max(0.0, cos(base_ang - 2.38)), 2.5);
  let twilight = pow(max(0.0, cos(base_ang + 2.75) * 0.5 + 0.5), 1.5);

  if (tier == 3u) {
    // Tier 3: Dark smoky obsidian-amethyst outer needles tipped with moonlit silver frost!
    r_start = 0.402 + h1 * 0.036;
    len = 0.030 + 0.062 * tuft + 0.032 * pow(h3, 2.0) + 0.015 * fine;
    tilt = -0.05 * (h0 - 0.5);
    desired_base = 0.28 + 0.24 * h0;
    let opd = 0.7 + tuft * 0.40 + h1 * 0.22 + t * 0.03;
    col = gothic_film(opd, spread * 1.05) * (0.06 + 0.28 * key_c + 0.14 * twilight);
    col += vec3<f32>(0.72, 0.84, 0.96) * crest_spec * pow(h3, 1.8) * 0.55;
    if (incised) {
      col = vec3<f32>(0.002, 0.001, 0.004);
      alpha = 0.72;
    } else {
      col += blood_seam(0.28 * pow(h2, 3.6) * smoothstep(0.432, 0.402, r_start));
      alpha = (0.30 + 0.46 * h3) * smoothstep(0.0, 0.25, tuft + 0.12);
    }
  } else if (tier == 0u) {
    // Tier 0: Reverse-tilted obsidian abyss teeth curving into pitch-black sanctum!
    let dip = pow(h1, 2.0) * 0.025;
    r_start = 0.128 - dip;
    len = 0.048 + 0.040 * h3;
    tilt = -0.18;
    desired_base = 0.30 + 0.26 * h0;
    col = gothic_film(r_start * 2.8 + h0 * 0.20 - t * 0.04, spread) * (0.06 + 0.20 * key_c);
    col = mix(col, vec3<f32>(0.12, 0.68, 0.74), opal_bounce * 0.75);
    if (incised) {
      col = vec3<f32>(0.001, 0.001, 0.003);
      alpha = 0.82;
    } else {
      let pulse_t0 = 0.52 + 0.48 * sin(base_ang * 2.0 + t * 1.30);
      col += blood_seam(0.46 * pow(h2, 3.2) * pulse_t0);
      alpha = 0.44 + 0.38 * h3;
    }
  } else if (tier == 2u) {
    // Tier 2: Dense brooding obsidian-silk collar catching razor moonlit 1:30 platinum crest!
    r_start = 0.318 + pow(h1, 0.96) * 0.088;
    len = 0.026 + 0.048 * h3;
    let r_lim = select(0.415, 0.438, h2 > 0.80);
    len = min(len, max(0.014, r_lim - r_start));
    tilt = 0.035 * (h0 - 0.5);
    desired_base = 0.30 + 0.28 * h0;
    let opd = (r_start - 0.31) * 4.2 + sin(base_ang * 2.0 - 1.1) * 0.24 + h0 * 0.20 + t * 0.032;
    col = gothic_film(opd, spread * (0.85 + 0.40 * twilight));
    col = mix(col, vec3<f32>(1.15, 1.32, 1.48), crest_spec * 0.78);
    let bright = 0.09 + 0.32 * key_c + 1.65 * crest_spec;
    col *= bright;
    col += vec3<f32>(1.65, 1.82, 1.98) * crest_spec * pow(h1, 2.2) * 0.95;
    if (incised) {
      col = vec3<f32>(0.002, 0.002, 0.005);
      alpha = 0.58;
    } else {
      alpha = 0.34 + 0.46 * h3;
    }
  } else {
    // Tier 1: Sovereign dark braided crown (crisp counter-angled +0.26 / -0.26 helical silk threads!).
    r_start = 0.214 + pow(h1, 0.95) * 0.078;
    len = 0.022 + 0.034 * h3;
    len = min(len, max(0.012, 0.305 - r_start));
    let braid_sign = select(-1.0, 1.0, (local_i & 1u) == 0u);
    tilt = 0.28 * braid_sign;
    desired_base = 0.34 + 0.26 * h0;
    let opd = (r_start - 0.21) * 4.8 + h0 * 0.26 - t * 0.04;
    col = gothic_film(opd, spread * 0.95);
    col = mix(col, vec3<f32>(0.92, 1.02, 1.16), crest_spec * 0.72);
    let bright = 0.11 + 0.38 * key_c + 1.48 * crest_spec + 0.56 * opal_bounce * smoothstep(0.28, 0.21, r_start);
    col *= bright;
    // Razor subtle blood-ruby threads catching the inner/outer floating ledge undercuts!
    let edge_near = exp(-pow((r_start - 0.216) / 0.008, 2.0)) + exp(-pow((r_start + len - 0.301) / 0.008, 2.0));
    col += blood_seam(0.56 * edge_near * pow(h2, 2.5) * (0.55 + 0.45 * sin(base_ang * 2.0 - t * 1.10)));
    if (incised) {
      col = vec3<f32>(0.002, 0.001, 0.004);
      alpha = 0.62;
    } else {
      alpha = 0.48 + 0.42 * h3;
    }
  }

  let breeze = sin(base_ang * 5.0 - t * 1.25 + f32(tier) * 1.4 + h0) * 0.0065;
  let ang_world = base_ang + breeze * 0.4;
  let ang_tip = ang_world + tilt * (len * 11.5) + breeze;

  var cx_i = 0.0; var cy_i = 0.0;
  if (vid == 0u) { cx_i = 0.0; cy_i = -1.0; }
  else if (vid == 1u) { cx_i = 1.0; cy_i = -1.0; }
  else if (vid == 2u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 3u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 4u) { cx_i = 1.0; cy_i = -1.0; }
  else { cx_i = 1.0; cy_i =  1.0; }

  let ang_cur = mix(ang_world, ang_tip, cx_i);
  let r_cur = mix(r_start, r_start + len, cx_i);
  let pos_e = vec2<f32>(cos(ang_cur), sin(ang_cur)) * r_cur + off;
  let px_center = g.xy + vec2<f32>(pos_e.x, pos_e.y / 0.955) * g.z;

  // Energy-conserving AA width (>= 0.62 px half-width prevents zippering at any angle!).
  let desired_w = desired_base * (g.z / 768.0) * mix(1.0, 0.34, cx_i);
  let actual_w = max(desired_w, 0.62);
  let aa_cov = desired_w / actual_w;

  let dir = vec2<f32>(cos(ang_cur), sin(ang_cur));
  let perp = vec2<f32>(-dir.y, dir.x);
  let px = px_center + perp * (cy_i * actual_w);
  let ndc = vec2<f32>(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0);

  var o: HairOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(cx_i, cy_i);
  o.color = col;
  o.alpha = clamp(alpha * aa_cov, 0.0, 0.92);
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

// Pass 2: Multi-depth gothic cathedral lancet spires + brooding amethyst/blood-ruby/moon-cyan silk curtains + selective HDR bloom mask.
@fragment
fn fs_sort_composite(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let wf_gain = clamp(u.u1.z, 0.2, 1.8);
  let g = torus_geom(res);

  let torus = textureSampleLevel(torus_tex, sort_samp, in.uv, 0.0);

  let px_x_1 = floor(in.uv.x * res.x);
  let px_x_c = floor(in.uv.x * 190.0);
  let px_x_bg = floor(in.uv.x * 110.0);

  let h_col = hash11(px_x_1 * 1.13 + 7.4);
  let h_col2 = hash11(px_x_1 * 2.71 + 41.2);
  let h_col3 = hash11(px_x_1 * 4.37 + 89.6);
  let h_cl = hash11(px_x_c * 1.97 + 15.9);
  let h_cl2 = hash11(px_x_c * 0.73 + 63.1);
  let h_bg = hash11(px_x_bg * 2.31 + 11.7);
  let h_bg2 = hash11(px_x_bg * 0.91 + 47.3);

  let x_u = in.uv.x;
  let cy_u = g.y / res.y;
  let dx_n = (x_u - 0.50) * (res.x / g.z);
  let span_r = 0.440;
  let inside_x = max(0.0, span_r * span_r - dx_n * dx_n);
  let y_half_n = sqrt(inside_x) / 0.955 * (g.z / res.y);

  let y_top_edge = clamp(cy_u - y_half_n + 0.036, 0.05, 0.95);
  let y_bot_edge = clamp(cy_u + y_half_n - 0.042, 0.05, 0.95);
  let top_edge_col = textureSampleLevel(torus_tex, sort_samp, vec2<f32>(x_u, y_top_edge), 0.0).rgb;
  let bot_edge_col = textureSampleLevel(torus_tex, sort_samp, vec2<f32>(x_u, y_bot_edge), 0.0).rgb;

  var streak_bg = vec3<f32>(0.0);
  var streak_fg = vec3<f32>(0.0);

  // --- UPWARD MULTI-DEPTH GOTHIC CATHEDRAL SPIRES ---
  let left_spire = exp(-pow((x_u - 0.456) / 0.032, 2.0)) * 1.06;
  let right_spires = exp(-pow((x_u - 0.638) / 0.095, 2.0)) * 1.12;
  let far_needle = exp(-pow((x_u - 0.778) / 0.024, 2.0)) * 0.80;
  let left_accent = exp(-pow((x_u - 0.375) / 0.022, 2.0)) * 0.48 + exp(-pow((x_u - 0.292) / 0.018, 2.0)) * 0.30;
  let mid_valley = 1.0 - 0.68 * exp(-pow((x_u - 0.514) / 0.024, 2.0));
  let crown_env = clamp((left_accent + left_spire + right_spires + far_needle) * mid_valley, 0.0, 1.08)
                * smoothstep(0.08, 0.19, x_u) * smoothstep(0.92, 0.80, x_u);

  let dist_up = y_top_edge - in.uv.y;
  let breath_up = 0.015 * sin(t * 1.35 + h_cl * 14.0 + x_u * 19.0);

  // Distant brooding amethyst-obsidian cathedral silhouette behind spires.
  let bg_up_len = max(0.0, crown_env * (0.12 + 0.24 * h_bg + 0.15 * h_bg2));
  let bg_up_mask = smoothstep(bg_up_len, bg_up_len * 0.12, dist_up) * step(0.0, dist_up) * smoothstep(cy_u, cy_u - 0.08, in.uv.y);
  let bg_up_col = mix(vec3<f32>(0.055, 0.028, 0.10), vec3<f32>(0.18, 0.08, 0.28), h_bg2);
  streak_bg += bg_up_col * bg_up_mask * (0.28 + 0.72 * h_col) * 0.36 * wf_gain;

  // Razor-sharp forged silver-iron & deep blood-ruby lancet needles soaring above!
  let skirt_len = max(0.0, crown_env * (0.038 + 0.12 * h_cl + 0.07 * h_col));
  let spire_len = max(0.0, crown_env * (0.028 + 0.46 * pow(h_col, 2.45) + 0.14 * pow(h_cl, 1.85)) + breath_up * crown_env);
  let up_skirt = smoothstep(skirt_len, skirt_len * 0.08, dist_up) * step(0.0, dist_up) * (0.22 + 0.78 * h_col2) * 0.32;
  let up_spire = step(0.32, h_col2 * 0.68 + h_cl2 * 0.32) * smoothstep(spire_len, spire_len * 0.06, dist_up) * step(0.0, dist_up) * (0.28 + 0.72 * h_col3);
  let up_shimmer = 0.85 + 0.15 * sin(dist_up * 26.0 + t * 2.0 + h_col * 18.0);
  var up_fg_col = mix(vec3<f32>(0.24, 0.26, 0.36), vec3<f32>(1.18, 1.28, 1.44), h_col2);
  let crim_needle = step(0.84, h_col3) * exp(-pow((x_u - 0.50) / 0.18, 2.0));
  up_fg_col = mix(up_fg_col, blood_seam(0.58), crim_needle * 0.88);
  up_fg_col = mix(up_fg_col, top_edge_col * 0.55 + vec3<f32>(0.10, 0.09, 0.16), 0.18);
  streak_fg += up_fg_col * (up_skirt + up_spire) * up_shimmer * 0.58 * wf_gain * smoothstep(cy_u, cy_u - 0.10, in.uv.y);

  // --- DOWNWARD MULTI-DEPTH TRANSLUCENT SILK CURTAINS ---
  let dist_dn = in.uv.y - y_bot_edge;
  if (dist_dn > -0.025) {
    let drop_n = clamp(dist_dn / 0.54, 0.0, 1.25);
    let edge_cut = smoothstep(0.05, 0.16, x_u) * smoothstep(0.96, 0.84, x_u);
    let start_ramp = smoothstep(-0.025, 0.04, dist_dn);

    // Background deep gothic curtain: nocturnal twilight amethyst & subtle venous crimson shadow.
    let bg_dn_env = smoothstep(0.06, 0.44, x_u) * smoothstep(0.95, 0.65, x_u);
    let bg_reach = (0.48 + 0.52 * h_bg) * bg_dn_env;
    let bg_fade = smoothstep(bg_reach, bg_reach * 0.14, drop_n) * smoothstep(1.00, 0.90, in.uv.y);
    let bg_violet = exp(-pow((x_u - 0.34) / 0.17, 2.0) - pow((in.uv.y - 0.74) / 0.14, 2.0));
    let bg_crimson = exp(-pow((x_u - 0.49) / 0.11, 2.0) - pow((in.uv.y - 0.71) / 0.12, 2.0));
    var bg_dn_col = mix(vec3<f32>(0.045, 0.032, 0.085), vec3<f32>(0.16, 0.06, 0.28), bg_violet * 0.85);
    bg_dn_col += blood_seam(0.32 * bg_crimson * (0.72 + 0.28 * sin(t * 1.15 - in.uv.y * 8.0)));
    streak_bg += bg_dn_col * bg_fade * (0.28 + 0.72 * pow(h_bg2, 1.2)) * (0.35 + 0.65 * h_col) * 0.44 * wf_gain * start_ramp * edge_cut;

    // Foreground razor-sliced radiant silk rain: moody amethyst, opal-cyan core, deep arterial blood vein!
    let fg_env = smoothstep(0.10, 0.52, x_u) * smoothstep(0.94, 0.77, x_u);
    let col_gate = mix(
      step(0.58, h_col2 * 0.72 + h_cl2 * 0.28),
      0.16 + 0.84 * pow(h_col2, 1.48),
      smoothstep(0.28, 0.52, x_u)
    );
    let len_reach = (0.42 + 0.74 * fg_env) * (0.48 + 0.68 * pow(h_col, 0.90)) + 0.05 * sin(t * 1.1 + h_cl * 16.0);
    let tail_fade = smoothstep(len_reach, len_reach * 0.12, drop_n) * smoothstep(1.00, 0.91, in.uv.y);
    let drip_wave = 0.78 + 0.22 * sin(in.uv.y * 28.0 - t * (1.7 + 1.2 * h_col) + h_col2 * 22.0);
    let strand_sharp = 0.14 + 0.86 * pow(h_col, 1.45);
    let strand_gap = smoothstep(0.10, 0.54, h_col3 * 0.6 + h_col2 * 0.4);

    let cyan_pool = exp(-pow((x_u - 0.65) / 0.125, 2.0) - pow((in.uv.y - 0.74) / 0.105, 2.0));
    let amethyst_pool = exp(-pow((x_u - 0.74) / 0.105, 2.0) - pow((in.uv.y - 0.71) / 0.095, 2.0));
    let crimson_vein = exp(-pow((x_u - 0.49) / 0.068, 2.0) - pow((in.uv.y - 0.69) / 0.11, 2.0));
    let pool_decay = smoothstep(0.92, 0.66, in.uv.y);

    let slate_tail = vec3<f32>(0.20, 0.22, 0.30);
    var wf_col = mix(slate_tail, bot_edge_col * 0.58 + gothic_film(x_u * 4.2 + drop_n * 0.8 + t * 0.04, spread) * 0.42, 0.58 * pool_decay + 0.12);
    wf_col = mix(wf_col, vec3<f32>(0.10, 0.76, 0.80), cyan_pool * 0.84 * clamp(spread, 0.3, 1.6));
    wf_col = mix(wf_col, vec3<f32>(0.42, 0.16, 0.78), amethyst_pool * 0.80 * clamp(spread, 0.3, 1.6));
    let crim_drip = crimson_vein * (0.48 + 0.52 * step(0.42, h_col3));
    wf_col = mix(wf_col, blood_seam(0.62), crim_drip * 0.88);

    let pool_boost = (cyan_pool * 0.44 + amethyst_pool * 0.30 + crimson_vein * 0.38)
                   * (0.24 + 0.76 * strand_sharp) * strand_gap * smoothstep(0.0, 0.12, drop_n + 0.02);
    let bar_bright = col_gate * strand_sharp * tail_fade * drip_wave * edge_cut * (0.22 + 0.78 * fg_env);
    streak_fg += wf_col * (bar_bright * 0.54 + pool_boost) * wf_gain * start_ramp;
  }

  let obsidian = vec3<f32>(0.0003, 0.0002, 0.0005);
  let behind = (streak_bg + streak_fg) * (1.0 - torus.a);
  let final_col = obsidian * (1.0 - torus.a) + torus.rgb + behind;

  // Selective bloom mask: pure obsidian/grooves stay razor-sharp (0.0); ONLY deep crimson seams & radiant moonlit crests bloom!
  let peak_c = max(final_col.r, max(final_col.g, final_col.b));
  let crimson_glow = smoothstep(0.10, 0.38, final_col.r - max(final_col.g, final_col.b) * 2.5);
  let luma_glow = smoothstep(0.72, 1.40, peak_c);
  let bloom_mask = clamp(max(crimson_glow * 0.85, luma_glow), 0.0, 1.0);
  return vec4<f32>(final_col, bloom_mask);
}
