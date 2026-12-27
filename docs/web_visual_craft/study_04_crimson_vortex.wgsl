// SPDX-License-Identifier: MIT
// Study 04 — Crimson Vortex Astrolabe (v2: Witch Bindrunes & Scarred Iron)
// Hybrid ping-pong curl-noise fluid advection + native-res calligraphic ferro-oil & arterial veins,
// hand-forged broken double iron ring, 12 blade-incised asymmetric witch bindrunes, blood splatter & selective HDR bloom.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=swirl, p1=ring_glow, p2=ember_density, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var u_samp: sampler;
@group(0) @binding(1) var ink_tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.57);
  return fract(q.x * q.y);
}

fn hash22(p: vec2<f32>) -> vec2<f32> {
  var q = vec3<f32>(p.x, p.y, p.x) * vec3<f32>(0.1031, 0.1030, 0.0973);
  q = fract(q);
  q = q + dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, sm.x), mix(c, d, sm.x), sm.y);
}

fn fbm2(p_in: vec2<f32>) -> f32 {
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  return vnoise(p_in) * 0.66 + vnoise(rot * p_in * 2.07 + vec2<f32>(13.1, 29.7)) * 0.34;
}

fn fbm3(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  var acc = 0.0;
  var amp = 0.54;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.06 + vec2<f32>(17.3, 31.1);
    amp = amp * 0.48;
  }
  return acc;
}

fn ridged_fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  var acc = 0.0;
  var amp = 0.58;
  var prev = 1.0;
  for (var i = 0; i < 4; i = i + 1) {
    let n = vnoise(p);
    let r = 1.0 - abs(n * 2.0 - 1.0);
    let sq = r * r;
    acc = acc + sq * amp * prev;
    prev = clamp(sq * 1.48, 0.22, 1.0);
    p = rot * p * 2.11 + vec2<f32>(9.2, 23.4);
    amp = amp * 0.52;
  }
  return acc;
}

fn ridged_fast3(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  var acc = 0.0;
  var amp = 0.60;
  var prev = 1.0;
  for (var i = 0; i < 3; i = i + 1) {
    let n = vnoise(p);
    let r = 1.0 - abs(n * 2.0 - 1.0);
    let sq = r * r;
    acc = acc + sq * amp * prev;
    prev = clamp(sq * 1.48, 0.22, 1.0);
    p = rot * p * 2.12 + vec2<f32>(9.2, 23.4);
    amp = amp * 0.50;
  }
  return acc;
}

fn fast_curl(p: vec2<f32>, t: f32) -> vec2<f32> {
  let e = 0.05;
  let sh = vec2<f32>(t * 0.07, -t * 0.05);
  let n0 = fbm2(p + sh);
  let nx = fbm2(p + vec2<f32>(e, 0.0) + sh);
  let ny = fbm2(p + vec2<f32>(0.0, e) + sh);
  return vec2<f32>((ny - n0) / e, -(nx - n0) / e);
}

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

// Persistent ping-pong fluid advection: (crimson_energy, oil_density, plume_mist, vorticity).
@fragment
fn fs_advect(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let swirl = clamp(u.u1.x, 0.2, 2.2);
  let p = (in.uv - vec2<f32>(0.5)) * 2.0;
  let r = length(p);
  let inv_r = 1.0 / max(r, 0.002);
  let dir = p * inv_r;
  let tang = vec2<f32>(-dir.y, dir.x);

  let v_swirl = tang * (0.0175 * swirl / (r + 0.11)) - dir * (0.0036 * smoothstep(0.02, 0.45, r));
  let cv = fast_curl(p * 3.2 + vec2<f32>(t * 0.02, -t * 0.015), t);
  let vel = v_swirl + cv * 0.0046;
  let prev_uv = clamp(in.uv - vel * 0.5, vec2<f32>(0.002), vec2<f32>(0.998));
  let prev = textureSample(ink_tex, u_samp, prev_uv);

  let ang = atan2(p.y, p.x);
  let log_r = log(max(r, 0.018));
  let arm = sin(ang * 2.0 + log_r * 4.4 * swirl - t * 0.85);
  let n_val = fbm2(p * 5.2 + vec2<f32>(arm * 0.75, t * 0.12));
  let ring_band = exp(-pow((r - 0.60) / 0.20, 2.0)) + 0.85 * exp(-pow((r - 0.30) / 0.15, 2.0));
  let hot_arc = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(ang * 2.0 - 0.85 + log_r * 2.2 * swirl), 1.6);

  let vein_inj = smoothstep(0.48, 0.88, n_val * 0.80 + 0.28 * arm) * ring_band * (0.04 + 0.085 * hot_arc);
  let oil_inj = smoothstep(0.28, 0.72, n_val) * smoothstep(1.14, 0.06, r) * 0.085;
  let plume_inj = smoothstep(0.32, 0.78, n_val) * smoothstep(1.18, 0.72, r) * smoothstep(0.36, 0.72, r) * 0.075;
  let vort = clamp(length(cv) * 0.18, 0.0, 1.0);

  let decay = mix(0.925, 0.968, smoothstep(1.16, 0.46, r));
  let crimson = clamp(prev.r * decay + vein_inj, 0.0, 1.5);
  let oil = clamp(prev.g * decay + oil_inj, 0.0, 1.5);
  let plume = clamp(prev.b * 0.945 + plume_inj, 0.0, 1.2);
  let vorticity = clamp(prev.a * 0.90 + vort * 0.12, 0.0, 1.0);
  return vec4<f32>(crimson, oil, plume, vorticity);
}

// ---------- Calligraphic Blade-Incised SDF Primitives (tapered, bowed, needle-tipped) ----------
// Signed distance to a bowed, pressure-tapered knife slash from a (width w0) to b (width w1).
fn sd_blade(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, w0: f32, w1: f32, bend: f32) -> f32 {
  let ba = b - a;
  let len_ba = max(length(ba), 1e-5);
  let dir = ba / len_ba;
  let nrm = vec2<f32>(-dir.y, dir.x);
  let pa = p - a;
  let h = clamp(dot(pa, ba) / (len_ba * len_ba), 0.0, 1.0);
  let arc_off = nrm * (bend * 4.0 * h * (1.0 - h));
  let spine = a + ba * h + arc_off;
  let d = length(p - spine);
  // Subtle belly swell near bite end + sharp whip-tail taper.
  let w = mix(w0, w1, pow(h, 0.85)) * (1.0 + 0.18 * sin(h * PI));
  return d - w;
}

// Signed distance to a tapered calligraphic circular arc centered at c.
fn sd_arc_blade(p: vec2<f32>, c: vec2<f32>, rad: f32, a_mid: f32, half_span: f32, w_mid: f32, w_tip: f32) -> f32 {
  let rel = p - c;
  let r = length(rel);
  var da = atan2(rel.y, rel.x) - a_mid;
  da = atan2(sin(da), cos(da));
  let u_a = clamp(da, -half_span, half_span);
  let pt = c + vec2<f32>(cos(a_mid + u_a), sin(a_mid + u_a)) * rad;
  let frac_t = abs(u_a) / max(half_span, 1e-4);
  let w = mix(w_mid, w_tip, frac_t * frac_t);
  return length(p - pt) - w;
}

fn sd_needle_dot(p: vec2<f32>, c: vec2<f32>, rad: f32) -> f32 {
  return length(p - c) - rad;
}

// 12 utterly distinct, asymmetric, hand-scratched witch bindrunes & occult talismans.
// Negative = inside incised blade groove, positive = obsidian iron ridge.
fn sd_witch_rune(p_in: vec2<f32>, slot: u32, s: f32) -> f32 {
  let m = slot % 12u;
  // Sharp blade-carved edge irregularity: subtle hand-forged tremor + fine stone-chip micro-fracture.
  // Kept tight so gothic horns, fangs, and thorns stay deadly sharp rather than squiggly!
  let p_raw = p_in / s;
  let seed = f32(m) * 13.7 + 4.1;
  let wobble = (vec2<f32>(
    fbm2(p_raw * 2.4 + vec2<f32>(seed, 1.3)),
    fbm2(p_raw * 2.4 + vec2<f32>(3.7, seed + 5.9))
  ) - vec2<f32>(0.5)) * 0.068;
  let micro = (vec2<f32>(
    vnoise(p_raw * 14.0 + vec2<f32>(seed * 0.7, 9.2)),
    vnoise(p_raw * 14.0 + vec2<f32>(14.3, seed * 0.5))
  ) - vec2<f32>(0.5)) * 0.022;
  let p = p_raw + wobble + micro;
  var d = 10.0;

  if (m == 0u) {
    // 12:00 — THE WEEPING WATCHER (hooded asymmetric dagger-eye, elongated teardrop stem, slit pupil, blood-dots)
    d = min(d, sd_arc_blade(p, vec2<f32>(0.02, 0.72), 1.18, -1.58, 0.92, 0.064, 0.008));
    d = min(d, sd_arc_blade(p, vec2<f32>(-0.02, -0.68), 1.08, 1.56, 0.86, 0.048, 0.007));
    // Tall piercing brow-thorn & long weeping bottom needle-drip
    d = min(d, sd_blade(p, vec2<f32>(0.0, -1.16), vec2<f32>(-0.04, -0.44), 0.010, 0.056, -0.05));
    d = min(d, sd_blade(p, vec2<f32>(0.01, 0.36), vec2<f32>(0.04, 1.24), 0.054, 0.008, 0.06));
    // Lash thorns curling from outer eye corners
    d = min(d, sd_blade(p, vec2<f32>(-0.92, 0.02), vec2<f32>(-1.18, -0.36), 0.032, 0.006, 0.06));
    d = min(d, sd_blade(p, vec2<f32>( 0.92, -0.02), vec2<f32>( 1.16,  0.34), 0.030, 0.006, -0.05));
    // Hollow iris ring + vertical viper slit pupil + two falling tear-pricks
    d = min(d, abs(length(p - vec2<f32>(0.0, 0.01)) - 0.28) - 0.030);
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.22), vec2<f32>(0.01, 0.24), 0.018, 0.018, 0.02));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.28, 0.78), 0.055));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.32, 0.90), 0.042));
  } else if (m == 1u) {
    // 1:00 — THE THORNED STAG (leaning antlered bindrune with jagged flank barbs & trapped star-dot)
    d = min(d, sd_blade(p, vec2<f32>(-0.08, -1.04), vec2<f32>(0.10, 1.12), 0.062, 0.010, -0.07));
    // Twin curved antler horns
    d = min(d, sd_arc_blade(p, vec2<f32>(-0.56, -0.44), 0.56, -0.25, 1.15, 0.052, 0.008));
    d = min(d, sd_arc_blade(p, vec2<f32>( 0.46, -0.52), 0.52, -2.85, 1.05, 0.048, 0.007));
    // Jagged oblique curse-spurs slashing left flank
    d = min(d, sd_blade(p, vec2<f32>(-0.04, 0.02), vec2<f32>(-0.76, 0.54), 0.046, 0.007, 0.06));
    d = min(d, sd_blade(p, vec2<f32>( 0.02, 0.32), vec2<f32>(-0.52, 0.88), 0.036, 0.006, -0.05));
    d = min(d, sd_blade(p, vec2<f32>( 0.00, 0.24), vec2<f32>( 0.68, 0.66), 0.038, 0.007, 0.05));
    d = min(d, sd_needle_dot(p, vec2<f32>(0.42, -0.10), 0.058));
  } else if (m == 2u) {
    // 2:00 — THE BOUND SPINDLE (pinched hourglass staves, goblet horns, fang roots, slashed waist)
    d = min(d, sd_blade(p, vec2<f32>(-0.58, -1.04), vec2<f32>(0.44, 0.94), 0.010, 0.058, 0.24));
    d = min(d, sd_blade(p, vec2<f32>( 0.58, -0.96), vec2<f32>(-0.48, 1.06), 0.058, 0.010, -0.22));
    // Slashing needle belt pinching the waist
    d = min(d, sd_blade(p, vec2<f32>(-0.88, 0.04), vec2<f32>(0.82, -0.08), 0.010, 0.046, -0.06));
    // Twin dripping fang tips curling beneath
    d = min(d, sd_blade(p, vec2<f32>(-0.52, 0.82), vec2<f32>(0.54, 0.72), 0.028, 0.008, 0.14));
    d = min(d, sd_needle_dot(p, vec2<f32>(0.02, -0.58), 0.064));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.02, 0.36), 0.046));
  } else if (m == 3u) {
    // 3:00 — THE BROKEN SCYTHE (bowed iron spine, broad sweeping reaper blade, curse-tally notches)
    d = min(d, sd_blade(p, vec2<f32>(-0.34, -1.10), vec2<f32>(-0.14, 1.12), 0.062, 0.009, -0.14));
    // Overhead hooked scythe blade
    d = min(d, sd_arc_blade(p, vec2<f32>(0.02, -0.28), 0.68, -0.82, 1.25, 0.064, 0.007));
    d = min(d, sd_blade(p, vec2<f32>(-0.34, -0.82), vec2<f32>(0.68, -0.46), 0.054, 0.009, -0.12));
    // Tally notches gouged across lower shaft
    d = min(d, sd_blade(p, vec2<f32>(-0.72, 0.18), vec2<f32>(0.24, 0.08), 0.012, 0.040, 0.03));
    d = min(d, sd_blade(p, vec2<f32>(-0.62, 0.50), vec2<f32>(0.18, 0.36), 0.010, 0.034, -0.04));
    d = min(d, sd_needle_dot(p, vec2<f32>(0.36, -0.08), 0.052));
  } else if (m == 4u) {
    // 4:00 — THE HORNED CHALICE (upward crescent goblet over inverted fang-triangle + drip needle)
    d = min(d, sd_arc_blade(p, vec2<f32>(0.0, -0.62), 0.60, 1.56, 1.26, 0.064, 0.009));
    // Inverted alchemical triangle beneath bowl
    d = min(d, sd_blade(p, vec2<f32>(-0.56, 0.06), vec2<f32>(0.56, 0.04), 0.046, 0.034, -0.03));
    d = min(d, sd_blade(p, vec2<f32>(-0.54, 0.06), vec2<f32>(0.04, 0.88), 0.048, 0.012, 0.05));
    d = min(d, sd_blade(p, vec2<f32>( 0.54, 0.04), vec2<f32>(0.04, 0.88), 0.036, 0.012, -0.04));
    // Hanging drip needle + thorn spurs + floating star-dot inside horns
    d = min(d, sd_blade(p, vec2<f32>(0.04, 0.72), vec2<f32>(0.02, 1.22), 0.036, 0.006, 0.03));
    d = min(d, sd_blade(p, vec2<f32>(-0.42, 0.44), vec2<f32>(-0.82, 0.68), 0.028, 0.006, 0.06));
    d = min(d, sd_blade(p, vec2<f32>( 0.42, 0.42), vec2<f32>( 0.82, 0.64), 0.026, 0.006, -0.06));
    d = min(d, sd_needle_dot(p, vec2<f32>(0.01, -0.68), 0.072));
  } else if (m == 5u) {
    // 5:00 — THE WANING BLOOD-SCYTHE (razor-forged slender crescent pierced by barbed spear)
    let c_rot = rot2(-0.28) * (p - vec2<f32>(0.04, 0.02));
    let c_out = length(c_rot - vec2<f32>(0.08, 0.04)) - 0.60;
    let c_in = length(c_rot - vec2<f32>(-0.05, -0.02)) - 0.54;
    let cresc = max(c_out, -c_in);
    d = min(d, cresc);
    // Violent bowed spear piercing diagonally with forked top barb
    d = min(d, sd_blade(p, vec2<f32>(-0.82, -1.08), vec2<f32>(0.72, 1.08), 0.009, 0.048, 0.09));
    d = min(d, sd_blade(p, vec2<f32>(0.42, 0.66), vec2<f32>(0.90, 0.50), 0.028, 0.005, -0.05));
    d = min(d, sd_blade(p, vec2<f32>(-0.56, -0.76), vec2<f32>(-0.18, -0.96), 0.024, 0.005, 0.04));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.34, 0.24), 0.046));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.60, 0.50), 0.032));
  } else if (m == 6u) {
    // 6:00 — THE INVERTED HEARTH (bottom anchor: upside-down triangle + forked root-cradle + eye-diamond)
    d = min(d, sd_blade(p, vec2<f32>(0.0, -1.14), vec2<f32>(0.02, 1.18), 0.056, 0.010, -0.03));
    // Heavy inverted triangle frame
    d = min(d, sd_blade(p, vec2<f32>(-0.76, -0.32), vec2<f32>(0.78, -0.28), 0.058, 0.046, 0.06));
    d = min(d, sd_blade(p, vec2<f32>(-0.72, -0.30), vec2<f32>(0.02, 0.88), 0.052, 0.014, -0.06));
    d = min(d, sd_blade(p, vec2<f32>( 0.74, -0.28), vec2<f32>(0.02, 0.88), 0.044, 0.014, 0.06));
    // Forked Y-root crown lifting upward
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.30), vec2<f32>(-0.58, -0.96), 0.046, 0.008, -0.08));
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.30), vec2<f32>( 0.56, -0.94), 0.044, 0.008, 0.08));
    // Hollow diamond core + flanking blood-pricks
    d = min(d, sd_blade(p, vec2<f32>(0.0, 0.04), vec2<f32>(-0.30, 0.34), 0.028, 0.020, 0.0));
    d = min(d, sd_blade(p, vec2<f32>(-0.30, 0.34), vec2<f32>(0.02, 0.62), 0.024, 0.016, 0.0));
    d = min(d, sd_blade(p, vec2<f32>(0.02, 0.62), vec2<f32>(0.32, 0.32), 0.018, 0.024, 0.0));
    d = min(d, sd_blade(p, vec2<f32>(0.32, 0.32), vec2<f32>(0.0, 0.04), 0.026, 0.024, 0.0));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.62, 0.36), 0.046));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.64, 0.38), 0.046));
  } else if (m == 7u) {
    // 7:00 — THE WHISPERING MOTH (swept crescent wings + coiled antennae + slender thorn tail)
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.82), vec2<f32>(0.02, 1.12), 0.056, 0.008, 0.04));
    // Upper swept wings
    d = min(d, sd_arc_blade(p, vec2<f32>(-0.46, 0.24), 0.64, -1.78, 1.05, 0.058, 0.007));
    d = min(d, sd_arc_blade(p, vec2<f32>( 0.46, 0.20), 0.66, -1.36, 1.08, 0.054, 0.007));
    // Lower trailing narrow wing-hooks
    d = min(d, sd_blade(p, vec2<f32>(-0.02, 0.22), vec2<f32>(-0.62, 0.68), 0.036, 0.007, -0.10));
    d = min(d, sd_blade(p, vec2<f32>( 0.02, 0.20), vec2<f32>( 0.58, 0.72), 0.034, 0.007, 0.10));
    // Forked antennae
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.58), vec2<f32>(-0.42, -1.04), 0.028, 0.006, 0.09));
    d = min(d, sd_blade(p, vec2<f32>(0.0, -0.58), vec2<f32>( 0.44, -1.02), 0.026, 0.006, -0.09));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.42, -0.06), 0.050));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.42, -0.04), 0.050));
  } else if (m == 8u) {
    // 8:00 — THE CURSED KNOT (skewed diamond-lozenge impaled by wild sweeping thorn-bar + crown hook)
    let kp = rot2(0.18) * p;
    d = min(d, sd_blade(kp, vec2<f32>(-0.02, -0.82), vec2<f32>(-0.56, 0.02), 0.052, 0.034, -0.05));
    d = min(d, sd_blade(kp, vec2<f32>(-0.56, 0.02), vec2<f32>(0.04, 0.74), 0.036, 0.048, 0.05));
    d = min(d, sd_blade(kp, vec2<f32>(0.04, 0.74), vec2<f32>(0.54, -0.04), 0.046, 0.030, 0.04));
    d = min(d, sd_blade(kp, vec2<f32>(0.54, -0.04), vec2<f32>(-0.02, -0.82), 0.032, 0.046, -0.06));
    // Wild diagonal impaling thorn-spear
    d = min(d, sd_blade(p, vec2<f32>(-0.98, -0.68), vec2<f32>(0.96, 0.76), 0.062, 0.008, -0.09));
    d = min(d, sd_blade(p, vec2<f32>( 0.00, -0.84), vec2<f32>(0.36, -1.16), 0.034, 0.006, -0.08));
    d = min(d, sd_blade(p, vec2<f32>( 0.02,  0.74), vec2<f32>(-0.24, 1.16), 0.034, 0.006, 0.07));
    d = min(d, sd_needle_dot(p, vec2<f32>(0.01, -0.02), 0.068));
  } else if (m == 9u) {
    // 9:00 — THE BROKEN ECLIPSE (gapped weathered ring + 5 uneven jagged rays + triad dots)
    d = min(d, sd_arc_blade(p, vec2<f32>(0.0, 0.0), 0.56, -0.65, 2.22, 0.056, 0.018));
    d = min(d, sd_arc_blade(p, vec2<f32>(0.0, 0.0), 0.56,  2.30, 0.42, 0.036, 0.012));
    // Five jagged uneven rays escaping the cracked eclipse
    d = min(d, sd_blade(p, vec2<f32>( 0.04, -0.22), vec2<f32>(-0.10, -1.14), 0.048, 0.007, 0.06));
    d = min(d, sd_blade(p, vec2<f32>( 0.22, -0.06), vec2<f32>( 1.06, -0.44), 0.052, 0.008, -0.07));
    d = min(d, sd_blade(p, vec2<f32>( 0.16,  0.14), vec2<f32>( 0.84,  0.74), 0.040, 0.007, 0.06));
    d = min(d, sd_blade(p, vec2<f32>(-0.18,  0.22), vec2<f32>(-0.76,  0.96), 0.044, 0.007, -0.06));
    d = min(d, sd_blade(p, vec2<f32>(-0.24, -0.04), vec2<f32>(-1.02, -0.18), 0.038, 0.007, 0.05));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.02, 0.02), 0.088));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.72, 0.16), 0.044));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.66, -0.68), 0.042));
  } else if (m == 10u) {
    // 10:00 — THE WITCH'S FORK (leaning saltire, twin-tined pitchfork apex, crescent base, blood triad)
    d = min(d, sd_blade(p, vec2<f32>(-0.68, -0.84), vec2<f32>(0.64, 0.92), 0.058, 0.010, 0.09));
    d = min(d, sd_blade(p, vec2<f32>( 0.66, -0.92), vec2<f32>(-0.68, 0.88), 0.010, 0.054, -0.08));
    // Twin forked crown tines + small cradle crescent beneath
    d = min(d, sd_blade(p, vec2<f32>(0.02, -0.16), vec2<f32>(-0.08, -1.16), 0.048, 0.008, -0.04));
    d = min(d, sd_arc_blade(p, vec2<f32>(0.0, 0.56), 0.42, 1.56, 0.98, 0.038, 0.006));
    // Asymmetric triad of ritual needle-pricks
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.62, -0.02), 0.058));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.62, -0.08), 0.050));
    d = min(d, sd_needle_dot(p, vec2<f32>( 0.02,  0.48), 0.048));
  } else {
    // 11:00 — THE COFFIN KEY (gapped diamond head, drooping forked rune-branches, notched base-spur)
    d = min(d, sd_blade(p, vec2<f32>(-0.06, -0.28), vec2<f32>(0.06, 1.14), 0.064, 0.009, -0.07));
    // Hollow diamond key-bow at crown
    d = min(d, sd_blade(p, vec2<f32>(-0.04, -1.14), vec2<f32>(-0.46, -0.68), 0.038, 0.042, -0.04));
    d = min(d, sd_blade(p, vec2<f32>(-0.46, -0.68), vec2<f32>(-0.06, -0.26), 0.044, 0.036, 0.04));
    d = min(d, sd_blade(p, vec2<f32>(-0.06, -0.26), vec2<f32>( 0.42, -0.70), 0.034, 0.044, 0.05));
    d = min(d, sd_blade(p, vec2<f32>( 0.42, -0.70), vec2<f32>(-0.04, -1.14), 0.042, 0.016, -0.04));
    // Drooping asymmetrical barb-branches along the shaft
    d = min(d, sd_blade(p, vec2<f32>(-0.04, 0.06), vec2<f32>( 0.72, 0.52), 0.052, 0.008, -0.10));
    d = min(d, sd_blade(p, vec2<f32>( 0.00, 0.38), vec2<f32>( 0.58, 0.88), 0.040, 0.007, 0.08));
    d = min(d, sd_blade(p, vec2<f32>(-0.56, 0.24), vec2<f32>( 0.02, 0.48), 0.010, 0.038, 0.05));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.02, -0.70), 0.056));
    d = min(d, sd_needle_dot(p, vec2<f32>(-0.54, -0.18), 0.042));
  }
  return d * s;
}

// Sharp flung crimson ink splatter concentrated in diagonal bursts past the outer ring.
fn blood_splatter(pc: vec2<f32>, t: f32, swirl: f32) -> f32 {
  let r = length(pc);
  let ang = atan2(pc.y, pc.x);
  let band = smoothstep(0.56, 0.80, r) * smoothstep(1.22, 0.84, r);
  let streak_ang = ang - log(max(r, 0.12)) * 0.35 * swirl + t * 0.025;
  let burst = 0.32 + 0.68 * pow(max(0.0, cos((ang + 0.72) * 2.0)), 1.35);

  let g1 = vec2<f32>(streak_ang * 16.0, r * 30.0);
  let id1 = floor(g1);
  let f1 = fract(g1) - vec2<f32>(0.5);
  let rnd1 = hash22(id1);
  let d1 = length((f1 - (rnd1 - vec2<f32>(0.5)) * 0.54) * vec2<f32>(1.45, 0.68));
  let r1 = 0.055 + 0.15 * pow(hash21(id1 + 9.3), 2.2);
  let hit1 = smoothstep(r1, r1 * 0.22, d1) * step(0.62, rnd1.x);

  let g2 = vec2<f32>(streak_ang * 10.0 + 3.7, r * 20.0);
  let id2 = floor(g2);
  let f2 = fract(g2) - vec2<f32>(0.5);
  let rnd2 = hash22(id2 + vec2<f32>(41.0, 17.0));
  let d2 = length((f2 - (rnd2 - vec2<f32>(0.5)) * 0.48) * vec2<f32>(1.2, 0.82));
  let r2 = 0.085 + 0.20 * pow(rnd2.y, 2.0);
  let hit2 = smoothstep(r2, r2 * 0.26, d2) * step(0.70, rnd2.x);

  return clamp((hit1 * 0.95 + hit2 * 1.30) * band * burst, 0.0, 1.6);
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let swirl = clamp(u.u1.x, 0.2, 2.2);
  let glow_mul = clamp(u.u1.y, 0.3, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let pc = vec2<f32>((in.uv.x - 0.5) * 2.0 * aspect, (in.uv.y - 0.5) * 2.0);
  let px_w = 2.0 / max(min(res.x, res.y), 1.0);
  let r = length(pc);
  let ang = atan2(pc.y, pc.x);
  let log_r = log(max(r, 0.015));

  // Sample advected ping-pong fluid field for temporal motion memory & vorticity.
  let ink_uv = clamp(pc * 0.5 + vec2<f32>(0.5), vec2<f32>(0.002), vec2<f32>(0.998));
  let fluid = textureSampleLevel(ink_tex, u_samp, ink_uv, 0.0);
  let warp_in = fluid.rg * 0.42;

  // Single-pass multi-stage warped spiral coordinate frame.
  let twist_k = mix(1.48, 2.85, exp(-r * 2.05)) * swirl;
  let twist = ang + twist_k * log_r - t * 0.16 * swirl;
  let radial_s = mix(1.80, 3.70, exp(-r * 1.85));
  let sp_uv = vec2<f32>(cos(twist), sin(twist)) * (r * radial_s + log_r * 0.36);

  let w1 = vec2<f32>(
    fbm3(sp_uv * 0.92 + vec2<f32>(t * 0.055, -t * 0.035) + warp_in * 0.80),
    fbm3(sp_uv * 0.92 + vec2<f32>(5.7 - t * 0.045, 1.9 + t * 0.055) - warp_in * 0.80)
  ) - vec2<f32>(0.5);

  let q_uv = sp_uv * 1.28 + w1 * 2.15 + pc * 0.85;
  let silk = ridged_fbm(q_uv);
  let w2 = vec2<f32>(
    fbm2(q_uv * 1.45 + vec2<f32>(3.1, -4.8) + w1 * 1.1),
    fbm2(q_uv * 1.45 + vec2<f32>(-2.9, 6.3) - w1 * 1.1)
  ) - vec2<f32>(0.5);
  let fine = ridged_fbm(q_uv * 2.28 + w2 * 1.35);
  let macro_smoke = fbm3(pc * 2.05 + w1 * 1.55 + vec2<f32>(t * 0.03, -t * 0.025));

  // Pixel-sharp fine-grain finite-difference normals for wet obsidian oil highlights.
  let eps = max(px_w * 1.35, 0.0028);
  let h_base = ridged_fast3(q_uv * 2.15 + w2 * 1.25);
  let hx = ridged_fast3(q_uv * 2.15 + w2 * 1.25 + vec2<f32>(eps * 1.8, 0.0));
  let hy = ridged_fast3(q_uv * 2.15 + w2 * 1.25 + vec2<f32>(0.0, eps * 1.8));
  let dx = (hx - h_base) / (eps * 1.8);
  let dy = (hy - h_base) / (eps * 1.8);

  let h_oil = clamp(silk * 0.62 + fine * 0.44, 0.0, 1.30);
  let river1 = pow(max(0.0, cos(ang * 2.0 + 2.65 + log_r * 2.35 * swirl - t * 0.22)), 2.9);
  let river2 = pow(max(0.0, sin(ang * 3.0 - 0.95 + log_r * 3.60 * swirl - t * 0.28)), 3.6);
  let fissure = pow(clamp(1.0 - silk * 1.15, 0.0, 1.0), 3.15) * (0.14 + 0.95 * river1 + 0.55 * river2)
              + pow(clamp(fine * 1.20 - 0.66, 0.0, 1.0), 2.8) * (0.12 + 0.85 * river1);

  let n3 = normalize(vec3<f32>(-dx * 0.115, -dy * 0.115, 1.0));
  let v_dir = normalize(vec3<f32>(-pc.x * 0.22, -pc.y * 0.22, 1.0));
  let l_key = normalize(vec3<f32>(-0.46, -0.58, 0.67));
  let l_rim = normalize(vec3<f32>( 0.60,  0.40, 0.68));
  let h_key = normalize(l_key + v_dir);
  let h_rim = normalize(l_rim + v_dir);
  let spec_wet = pow(max(dot(n3, h_key), 0.0), 64.0);
  let spec_broad = pow(max(dot(n3, h_key), 0.0), 14.0);
  let spec_rim = pow(max(dot(n3, h_rim), 0.0), 24.0);
  let fresnel = pow(clamp(1.0 - max(dot(n3, v_dir), 0.0), 0.0, 1.0), 3.6);

  // Pure glass obsidian void (alpha tracks selective HDR bloom strictly on molten fire!).
  var col = vec3<f32>(0.00010, 0.00010, 0.00010);
  var bloom_mask = 0.0;

  // Moody billowing outer ink & smoky charcoal plumes framing the ritual circle.
  let outer_env = smoothstep(1.24, 0.76, r);
  let lobe_smoke = 0.52 + 0.48 * sin(ang * 2.0 + 0.62);
  let lobe_blood = 0.26 + 0.74 * pow(0.5 + 0.5 * cos(ang * 2.0 - 0.72), 2.1);
  let plume_body = smoothstep(0.35, 0.88, macro_smoke * 0.80 + h_oil * 0.34 + fluid.b * 0.30) * outer_env;
  let outer_ring_band = smoothstep(0.56, 0.86, r);

  let charcoal_billow = plume_body * outer_ring_band * lobe_smoke * smoothstep(0.32, 0.84, h_oil);
  col = col + vec3<f32>(0.017, 0.015, 0.016) * charcoal_billow * (0.42 + 1.55 * spec_broad);
  col = col + vec3<f32>(0.062, 0.058, 0.062) * charcoal_billow * spec_wet * 0.72;

  let outer_crimson = pow(clamp(macro_smoke * 0.94 + fine * 0.22 - 0.44, 0.0, 1.0), 2.35)
                    * plume_body * outer_ring_band * lobe_blood;
  col = col + vec3<f32>(0.32, 0.0, 0.0) * outer_crimson * 1.05;

  // Sculpted glossy jet-black ferro-oil vortex interior (zero bloom mask on dark iron/oil!).
  let inner_env = smoothstep(0.90, 0.52, r);
  let oil_mask = smoothstep(0.32, 0.94, h_oil) * max(inner_env, plume_body * 0.50);
  let dark_lacquer = vec3<f32>(0.0028, 0.0026, 0.0028) * oil_mask
                   + vec3<f32>(0.0125, 0.0115, 0.012) * spec_broad * oil_mask * 0.92
                   + vec3<f32>(0.095, 0.090, 0.095) * spec_wet * oil_mask * 0.72
                   + vec3<f32>(0.095, 0.0, 0.0) * fresnel * oil_mask * 0.30;
  col = col + dark_lacquer;

  let ring_bounce = exp(-pow((r - 0.70) / 0.19, 2.0));
  col = col + vec3<f32>(0.19, 0.0, 0.0) * spec_rim * oil_mask * (0.20 + 0.95 * ring_bounce);

  // Sharp molten arterial crimson veins (strictly G=0, B=0 to prevent salmon/pink wash!).
  let adv_mod = 0.62 + 0.52 * clamp(fluid.r, 0.0, 1.0);
  let shoulder = exp(-pow((r - 0.36) / 0.28, 2.0));
  let vein_base = pow(clamp(fissure, 0.0, 1.25), 1.48) * max(inner_env, plume_body * 0.46) * adv_mod;
  let vein_scar = pow(clamp(fissure - 0.42, 0.0, 1.0), 2.25) * inner_env * adv_mod * (0.50 + 1.15 * shoulder);

  col = col + vec3<f32>(0.36, 0.0, 0.0) * vein_base * (0.58 + 1.02 * shoulder);
  col = col + vec3<f32>(1.18, 0.0, 0.0) * vein_scar * 1.22;
  col = col + vec3<f32>(1.92, 0.012, 0.014) * pow(vein_scar, 2.25) * 0.78;
  bloom_mask = max(bloom_mask, smoothstep(0.16, 0.68, vein_scar));

  // Crisp abyssal vortex eye drain.
  let eye_drain = smoothstep(0.015, 0.095, r);
  col = col * mix(0.022, 1.0, eye_drain);

  let eye_lip = exp(-pow((r - 0.105) / 0.046, 2.0)) * smoothstep(0.024, 0.080, r);
  col = col + vec3<f32>(0.34, 0.0, 0.0) * pow(clamp(fissure, 0.0, 1.0), 1.25) * eye_lip;

  // Refined flung crimson lacquer splatter bursts across the outer rings.
  let splat = blood_splatter(pc, t, swirl);
  col = col + vec3<f32>(0.38, 0.0, 0.0) * splat * (0.72 + 0.42 * fluid.a);

  // Subtle dark smoke occlusion drifting across ring fissures for 3D depth.
  let veil = smoothstep(0.64, 0.96, macro_smoke) * exp(-pow((r - 0.72) / 0.22, 2.0)) * 0.26;
  let ring_occ = 1.0 - veil;

  // ---------- Hand-Forged, Scarred & Fractured Double Iron Ring ----------
  // Subtle organic hammer-forged wobble + fine blade-scratch edge roughness breaks sterile CAD circles!
  let ring_wob = (fbm2(vec2<f32>(cos(ang) * 2.4, sin(ang) * 2.4) + vec2<f32>(3.1, 7.4)) - 0.5) * 0.010
               + (vnoise(vec2<f32>(cos(ang) * 9.5, sin(ang) * 9.5) + vec2<f32>(11.2, 4.7)) - 0.5) * 0.0036;
  let r_in = 0.610 + ring_wob;
  let r_out = 0.828 - ring_wob * 0.75 + 0.004 * sin(ang * 3.0 + 0.9);
  let d_in = abs(r - r_in);
  let d_out = abs(r - r_out);

  // Weathered chipped gaps & smoldering brightness variation around both iron bands.
  let wear_in = fbm2(vec2<f32>(cos(ang) * 4.8 + 1.2, sin(ang) * 4.8 - 2.3));
  let wear_out = fbm2(vec2<f32>(cos(ang) * 5.6 - 4.1, sin(ang) * 5.6 + 5.7));
  let gap_in = smoothstep(0.26, 0.44, wear_in);
  let gap_out = smoothstep(0.24, 0.42, wear_out);
  let ember_in = (0.44 + 0.94 * pow(smoothstep(0.32, 0.88, wear_in), 1.45)) * (0.86 + 0.20 * sin(ang * 3.0 - t * 1.15));
  let ember_out = (0.42 + 0.96 * pow(smoothstep(0.30, 0.86, wear_out), 1.45)) * (0.85 + 0.22 * sin(ang * 5.0 + t * 0.85));

  // Slight organic width variation along hammered grooves.
  let core_w_in = max(px_w * (0.38 + 0.34 * wear_in), 0.00088);
  let core_w_out = max(px_w * (0.40 + 0.36 * wear_out), 0.00092);

  // Carved obsidian trough darkens fluid directly behind rings so runes/iron look physically gouged!
  let ring_bevel = exp(-pow(d_in / 0.011, 2.0)) * 0.38 + exp(-pow(d_out / 0.012, 2.0)) * 0.38;
  col = col * (1.0 - min(ring_bevel, 0.58));

  let ring_core_in = exp(-pow(d_in / core_w_in, 2.0)) * gap_in * ember_in * ring_occ;
  let ring_core_out = exp(-pow(d_out / core_w_out, 2.0)) * gap_out * ember_out * ring_occ;
  let ring_core = ring_core_in + ring_core_out;
  let ring_ruby = (exp(-pow(d_in / 0.0032, 2.0)) * gap_in * ember_in
                 + exp(-pow(d_out / 0.0036, 2.0)) * gap_out * ember_out) * glow_mul * ring_occ;
  let ring_halo = (exp(-pow(d_in / 0.015, 2.0)) * gap_in * ember_in
                 + exp(-pow(d_out / 0.018, 2.0)) * gap_out * ember_out) * glow_mul * ring_occ;

  // Uneven hand-scratched tally notches & jagged ritual hairline cracks piercing the rings.
  let notch_cell = floor((ang + PI) / TAU * 48.0);
  let notch_u = fract((ang + PI) / TAU * 48.0) - 0.5;
  let notch_rnd = hash21(vec2<f32>(notch_cell, 17.3));
  let notch_keep = step(0.52, notch_rnd);
  let notch_len = 0.009 + 0.026 * pow(hash21(vec2<f32>(notch_cell, 29.1)), 1.7);
  let notch_slant = (hash21(vec2<f32>(notch_cell, 5.9)) - 0.5) * 0.42;
  let nr = r - r_out;
  let notch_d = abs(notch_u * (r_out * TAU / 48.0) - nr * notch_slant);
  let notch_mask = step(-notch_len, nr) * step(nr, notch_len * 0.52) * notch_keep;
  let scratches = exp(-pow(notch_d / max(px_w * 0.46, 0.00082), 2.0)) * notch_mask * 0.72 * ring_occ;

  // Subtle gothic outer-rim thorn spikes hugging the 4 cardinal anchor runes (12:00, 5:00, 6:00, 9:00).
  var crown_thorn = 0.0;
  for (var k = 0u; k < 4u; k = k + 1u) {
    let idx_f = select(select(select(0.0, 5.0, k == 1u), 6.0, k == 2u), 9.0, k == 3u);
    let ak = -1.57079632679 + idx_f * (TAU / 12.0) + t * 0.026 * swirl;
    var da = atan2(sin(ang - ak), cos(ang - ak));
    let span = 0.068;
    let taper = max(0.0, 1.0 - abs(da) / span);
    let peak = r_out + 0.036 * taper * taper;
    let d_th = abs(r - peak);
    let mask_th = step(abs(da), span) * step(r_out - 0.002, r);
    crown_thorn = max(crown_thorn, exp(-pow(d_th / max(px_w * 0.58, 0.00105), 2.0)) * mask_th * taper);
  }

  // Inter-glyph occult needle-pricks & slashed divider marks scattered in gaps between runes.
  let div_cell = floor((ang + 1.57079632679 - t * 0.026 * swirl) / (TAU / 12.0));
  let div_ang = -1.57079632679 + (div_cell + 0.5) * (TAU / 12.0) + t * 0.026 * swirl;
  let div_c = vec2<f32>(cos(div_ang), sin(div_ang)) * 0.719;
  let div_rel = pc - div_c;
  let d_div_dot = length(div_rel) - 0.0046;
  let div_nrm = vec2<f32>(-sin(div_ang), cos(div_ang));
  let div_rad = vec2<f32>(cos(div_ang), sin(div_ang));
  let div_pair = min(
    length(div_rel - div_rad * 0.024) - 0.0028,
    length(div_rel + div_rad * 0.024) - 0.0028
  );
  let div_slash = sd_blade(div_rel, -div_rad * 0.018 + div_nrm * 0.004, div_rad * 0.018 - div_nrm * 0.004, 0.0012, 0.0032, 0.003);
  let div_pick = hash21(vec2<f32>(div_cell * 2.1, 8.7));
  let div_d = select(min(d_div_dot, div_pair), div_slash, div_pick > 0.52);
  let div_glow = exp(-pow(max(div_d, 0.0) / 0.0024, 2.0)) * (0.45 + 0.55 * hash21(vec2<f32>(div_cell, 3.3))) * ring_occ;

  // Strictly pure arterial blood aura (G=0, B=0) with razor bone-crimson spine (zero pink neon!).
  col = col + vec3<f32>(0.26, 0.0, 0.0) * ring_halo
            + vec3<f32>(0.96, 0.0, 0.0) * (ring_ruby * 0.88 + scratches + crown_thorn * 0.95 + div_glow * 0.85)
            + vec3<f32>(2.75, 0.36, 0.40) * (ring_core * 0.82 + crown_thorn * 0.55 + div_glow * 0.42);
  bloom_mask = max(bloom_mask, clamp(ring_core * 1.15 + ring_ruby * 0.45 + crown_thorn * 0.70, 0.0, 1.0));

  // Dark smoldering band shadow between the two iron rings boosts rune contrast dramatically.
  let band_mist = exp(-pow((r - 0.720) / 0.090, 2.0)) * smoothstep(0.45, 0.90, fissure);
  col = col + vec3<f32>(0.09, 0.0, 0.0) * band_mist * glow_mul;

  // ---------- 12 Hand-Carved Asymmetric Witch Bindrunes ----------
  // Irregular angle offsets, radial drift, tilt wobble, varied glyph scales, and unique thermal temperaments!
  let s_ang = -1.57079632679;
  var d_sig_min = 10.0;
  var sig_heat = 0.0;
  var sig_temp = 0.0;
  var sig_slot_hit = 0.0;
  var sig_local_p = vec2<f32>(0.0);

  for (var i = 0u; i < 12u; i = i + 1u) {
    let fi = f32(i);
    let r_seed = vec2<f32>(fi * 3.17 + 1.2, fi * 7.41 + 9.8);
    let ang_jit = (hash21(r_seed) - 0.5) * 0.088;
    let rad_jit = (hash21(r_seed + vec2<f32>(4.4, 2.1)) - 0.5) * 0.018;
    let tilt_jit = (hash21(r_seed + vec2<f32>(8.7, 6.3)) - 0.5) * 0.22;
    let is_anchor = select(0.0, 1.0, i == 0u || i == 5u || i == 6u || i == 9u);
    let scale_i = 0.068 + 0.012 * hash21(r_seed + vec2<f32>(12.3, 1.9)) + 0.008 * is_anchor;

    let a_i = s_ang + fi * (TAU / 12.0) + ang_jit + t * 0.026 * swirl;
    let c_i = vec2<f32>(cos(a_i), sin(a_i)) * (0.719 + rad_jit);
    let rel = pc - c_i;
    if (dot(rel, rel) < 0.0195) {
      let rot_a = -a_i + 1.57079632679 + tilt_jit;
      let ca = cos(rot_a);
      let sa = sin(rot_a);
      let rp = vec2<f32>(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
      let ds = sd_witch_rune(rp, i, scale_i);
      if (ds < d_sig_min) {
        d_sig_min = ds;
        // Unique prime-ratio breathing cadence & per-rune heat temperament (bone-white vs deep blood-ember)!
        let cadence = 0.95 + 1.05 * hash21(r_seed + vec2<f32>(21.0, 5.0));
        let breath = 0.60 + 0.40 * sin(t * cadence + fi * 1.93) * (0.70 + 0.30 * cos(t * cadence * 0.43 + fi));
        sig_heat = (0.74 + 0.46 * is_anchor + 0.24 * hash21(r_seed + vec2<f32>(3.0, 19.0))) * breath;
        sig_temp = clamp(0.28 + 0.58 * is_anchor + 0.35 * hash21(r_seed + vec2<f32>(15.2, 7.1)), 0.15, 1.0);
        sig_slot_hit = fi;
        sig_local_p = rp / max(scale_i, 1e-4);
      }
    }
  }

  // Weathered fracture & uneven smoldering ember pooling inside each carved rune groove!
  let rune_chip = fbm2(sig_local_p * 4.2 + vec2<f32>(sig_slot_hit * 5.3, sig_slot_hit * 2.9));
  let rune_crack = smoothstep(0.14, 0.34, rune_chip);
  let ember_pool = pow(clamp(fbm2(sig_local_p * 2.6 - vec2<f32>(t * 0.14, sig_slot_hit * 4.1)) * 1.38, 0.0, 1.28), 1.55);
  let sig_mod = sig_heat * (0.40 + 0.95 * ember_pool) * (0.28 + 0.72 * rune_crack);

  // Dark incised obsidian pit bevel around every gouged rune rim.
  let sig_pit = exp(-pow(max(d_sig_min, 0.0) / 0.010, 2.0)) * smoothstep(0.0, 0.0022, d_sig_min);
  col = col * (1.0 - 0.58 * sig_pit);

  // Razor-crisp filled blade groove + tight white-hot inner scar (ZERO wide pastel pink wash!).
  let aa_w = max(px_w * 0.52, 0.00098);
  let sig_fill = (1.0 - smoothstep(-aa_w, aa_w, d_sig_min)) * sig_mod;
  // Incandescent spine burns bright bone-white-crimson strictly inside the deepest incision centerline!
  let sig_spine = exp(-pow(max(d_sig_min + 0.0012, 0.0) / 0.00145, 2.0)) * step(d_sig_min, 0.0004) * sig_mod * (0.50 + 0.85 * ember_pool);
  let sig_edge = exp(-pow(max(d_sig_min, 0.0) / 0.0032, 2.0)) * sig_mod * glow_mul;
  let sig_halo = exp(-pow(max(d_sig_min, 0.0) / 0.015, 2.0)) * sig_heat * glow_mul * (0.42 + 0.58 * ember_pool);

  // Pure arterial blood aura (G=0, B=0) + dramatic per-rune blend from deep ember to bone-hot white-crimson!
  let hot_col = mix(vec3<f32>(2.10, 0.02, 0.03), vec3<f32>(4.25, 2.25, 2.35), sig_temp);
  col = col + vec3<f32>(0.32, 0.0, 0.0) * sig_halo
            + vec3<f32>(1.08, 0.0, 0.0) * sig_edge * 0.92
            + vec3<f32>(1.92, 0.0, 0.004) * sig_fill * 0.84
            + hot_col * sig_spine * 0.92;
  bloom_mask = max(bloom_mask, clamp(sig_fill * 0.85 + sig_spine * 1.15 + sig_edge * 0.55, 0.0, 1.0));

  // Frame corners into deep velvet obsidian.
  let vig = smoothstep(1.38, 0.92, r);
  col = col * vig;
  bloom_mask = bloom_mask * vig;

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_mask, 0.0, 1.0));
}

// ---------- Instanced Incandescent Tangent Sparks & Fine Crimson Ash Motes ----------
struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) alpha: f32,
  @location(2) hot: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let fi = f32(iid);
  let t = u.u0.x;
  let swirl = clamp(u.u1.x, 0.2, 2.2);
  let dens = clamp(u.u1.z, 0.0, 2.0);
  let rnd = hash22(vec2<f32>(fi * 0.73, fi * 1.91));
  let life = fract(rnd.x + t * (0.09 + 0.14 * hash21(vec2<f32>(fi, 3.1))));
  let is_ring_spark = iid < 220u;

  var r = 0.0;
  var a = 0.0;
  var stretch = 1.0;
  var rad = 0.0;
  var hot = 0.0;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);

  if (is_ring_spark) {
    r = mix(0.60, 1.08, pow(life, 0.85));
    a = fi * 2.399963 + life * 1.35 * swirl + t * 0.16 * swirl;
    stretch = 1.8 + 2.6 * rnd.y;
    rad = (0.85 + 1.35 * pow(hash21(vec2<f32>(fi, 9.7)), 1.9)) * (min_d / 960.0);
    hot = 0.65 + 0.35 * rnd.y;
  } else {
    r = mix(0.36, 1.14, life);
    a = fi * 2.399963 + log(max(r, 0.1)) * 2.2 * swirl + t * 0.12 * swirl;
    stretch = 1.0 + 0.8 * rnd.y;
    rad = (0.75 + 1.2 * hash21(vec2<f32>(fi, 14.3))) * (min_d / 960.0);
    hot = 0.12 + 0.30 * rnd.y;
  }

  let dir = vec2<f32>(cos(a), sin(a));
  let tang = vec2<f32>(-dir.y, dir.x);
  let vel_dir = normalize(tang * 0.72 + dir * 0.69);
  let vel_nrm = vec2<f32>(-vel_dir.y, vel_dir.x);

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let px = dir * (r * 0.5 * min_d) + vel_dir * (qx * rad * stretch) + vel_nrm * (qy * rad);
  var o: EmberOut;
  o.pos = vec4<f32>(px / (0.5 * res), 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.alpha = sin(life * PI) * (0.30 + 0.68 * hash21(vec2<f32>(fi, 5.5))) * dens;
  o.hot = hot;
  return o;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let core = exp(-r2 * 18.0);
  let halo = exp(-r2 * 5.2);
  let col_c = mix(vec3<f32>(0.72, 0.0, 0.0), vec3<f32>(2.85, 0.55, 0.62), in.hot * core);
  let col = (vec3<f32>(0.42, 0.0, 0.0) * halo + col_c * core) * in.alpha;
  return vec4<f32>(col, in.alpha * core * 0.90);
}
