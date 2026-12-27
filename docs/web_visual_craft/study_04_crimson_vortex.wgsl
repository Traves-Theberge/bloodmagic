// SPDX-License-Identifier: MIT
// Study 04 — Crimson Vortex Astrolabe
// Hybrid ping-pong curl-noise fluid advection + native-res domain-warped calligraphic ferro-oil & arterial veins,
// razor-etched double incandescent ring, 12 sacred-geometry SDF rune sigils, blood-ink splatter & micro-sparks.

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

// ---------- Analytical SDF Primitives & 12 Razor-Etched Rune Sigils ----------
fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_sigil(p_in: vec2<f32>, slot: u32, s: f32) -> f32 {
  let m = slot % 12u;
  let p = p_in / s;
  var d = 10.0;
  let tp = vec2<f32>(0.0, -0.96);
  let bt = vec2<f32>(0.0,  0.96);
  let lf = vec2<f32>(-0.78, 0.0);
  let rt = vec2<f32>( 0.78, 0.0);

  if (m == 0u) {
    // 12:00 — Sacred Diamond Eye (sharp diamond + wide vesica eye + iris ring + crisp pupil)
    d = min(d, sd_seg(p, tp, vec2<f32>(-0.52, 0.0)));
    d = min(d, sd_seg(p, vec2<f32>(-0.52, 0.0), bt));
    d = min(d, sd_seg(p, bt, vec2<f32>(0.52, 0.0)));
    d = min(d, sd_seg(p, vec2<f32>(0.52, 0.0), tp));
    let q = vec2<f32>(abs(p.x), abs(p.y));
    let arc_c = vec2<f32>(0.0, -1.26);
    let arc_r = 1.66;
    let d_arc = abs(length(q - arc_c) - arc_r);
    let d_tip = length(q - vec2<f32>(1.04, 0.0));
    d = min(d, select(d_arc, d_tip, q.x > 1.04));
    d = min(d, abs(length(p) - 0.34));
    d = min(d, max(length(p) - 0.055, 0.0));
  } else if (m == 1u) {
    // 1:00 — Tilted Crossed `#` Lattice
    let q = rot2(0.42) * p;
    d = min(d, sd_seg(q, vec2<f32>(-0.34, -0.88), vec2<f32>(-0.34, 0.88)));
    d = min(d, sd_seg(q, vec2<f32>( 0.34, -0.88), vec2<f32>( 0.34, 0.88)));
    d = min(d, sd_seg(q, vec2<f32>(-0.84, -0.34), vec2<f32>( 0.84, -0.34)));
    d = min(d, sd_seg(q, vec2<f32>(-0.84,  0.34), vec2<f32>( 0.84,  0.34)));
    d = min(d, sd_seg(q, vec2<f32>(-0.74, -0.74), vec2<f32>( 0.74,  0.74)));
  } else if (m == 2u) {
    // 2:00 — Twin-Stave Hourglass
    d = min(d, sd_seg(p, vec2<f32>(-0.52, -0.86), vec2<f32>(-0.52, 0.86)));
    d = min(d, sd_seg(p, vec2<f32>( 0.52, -0.86), vec2<f32>( 0.52, 0.86)));
    d = min(d, sd_seg(p, vec2<f32>(-0.62, -0.80), vec2<f32>( 0.62, 0.80)));
    d = min(d, sd_seg(p, vec2<f32>( 0.62, -0.80), vec2<f32>(-0.62, 0.80)));
    d = min(d, sd_seg(p, vec2<f32>(-0.82,  0.0),  vec2<f32>( 0.82, 0.0)));
  } else if (m == 3u) {
    // 3:00 — Horned Pennant Stave
    d = min(d, sd_seg(p, vec2<f32>(-0.26, -0.92), vec2<f32>(-0.26, 0.92)));
    d = min(d, sd_seg(p, vec2<f32>(-0.26, -0.82), vec2<f32>( 0.56, -0.28)));
    d = min(d, sd_seg(p, vec2<f32>( 0.56, -0.28), vec2<f32>(-0.26,  0.16)));
    d = min(d, sd_seg(p, vec2<f32>(-0.66, -0.44), vec2<f32>( 0.56, -0.28)));
    d = min(d, sd_seg(p, vec2<f32>(-0.56,  0.54), vec2<f32>( 0.28,  0.06)));
  } else if (m == 4u) {
    // 4:00 — Arced Saltire (X + horizontal bar + twin inward arcs)
    d = min(d, sd_seg(p, vec2<f32>(-0.74, -0.68), vec2<f32>( 0.74,  0.68)));
    d = min(d, sd_seg(p, vec2<f32>(-0.74,  0.68), vec2<f32>( 0.74, -0.68)));
    d = min(d, sd_seg(p, vec2<f32>(-0.88,  0.0),  vec2<f32>( 0.88,  0.0)));
    let qx = abs(p.x);
    let dc = abs(length(vec2<f32>(qx - 0.90, p.y)) - 0.44);
    d = min(d, select(dc, 10.0, qx > 0.76));
  } else if (m == 5u) {
    // 5:00 — Razor-Filigree Crescent Moon + Piercing Spear Slash
    d = min(d, sd_seg(p, vec2<f32>(-0.68, -0.90), vec2<f32>(0.54, 0.88)));
    let c_out = length(p - vec2<f32>(0.08, 0.08)) - 0.56;
    let c_in = length(p - vec2<f32>(-0.12, -0.06)) - 0.45;
    d = min(d, max(max(c_out, -c_in), 0.0));
  } else if (m == 6u) {
    // 6:00 — Tall Triple-Diamond Lattice (bottom anchor)
    d = min(d, sd_seg(p, tp, bt));
    d = min(d, sd_seg(p, vec2<f32>(-0.54, -0.80), vec2<f32>( 0.54,  0.80)));
    d = min(d, sd_seg(p, vec2<f32>( 0.54, -0.80), vec2<f32>(-0.54,  0.80)));
    d = min(d, sd_seg(p, vec2<f32>( 0.0,  -0.90), vec2<f32>(-0.60, -0.06)));
    d = min(d, sd_seg(p, vec2<f32>(-0.60, -0.06), vec2<f32>( 0.0,   0.90)));
    d = min(d, sd_seg(p, vec2<f32>( 0.0,   0.90), vec2<f32>( 0.60, -0.06)));
    d = min(d, sd_seg(p, vec2<f32>( 0.60, -0.06), vec2<f32>( 0.0,  -0.90)));
  } else if (m == 7u) {
    // 7:00 — Six-Ray Star Asterisk
    d = min(d, sd_seg(p, tp, bt));
    d = min(d, sd_seg(p, vec2<f32>(-0.80, -0.46), vec2<f32>( 0.80,  0.46)));
    d = min(d, sd_seg(p, vec2<f32>(-0.80,  0.46), vec2<f32>( 0.80, -0.46)));
    d = min(d, sd_seg(p, vec2<f32>(-0.28, -0.78), vec2<f32>( 0.28, -0.78)));
  } else if (m == 8u) {
    // 8:00 — Crossed Square Lattice with protruding bars
    let bx = abs(p.x);
    let by = abs(p.y);
    d = min(d, max(abs(bx - 0.46), by - 0.86));
    d = min(d, max(abs(by - 0.46), bx - 0.86));
    d = min(d, sd_seg(p, vec2<f32>(-0.72, -0.72), vec2<f32>( 0.72,  0.72)));
    d = min(d, sd_seg(p, vec2<f32>(-0.72,  0.72), vec2<f32>( 0.72, -0.72)));
  } else if (m == 9u) {
    // 9:00 — Octagonal 8-Spoke Wheel Star
    d = min(d, sd_seg(p, tp, bt));
    d = min(d, sd_seg(p, lf, rt));
    d = min(d, sd_seg(p, vec2<f32>(-0.62, -0.62), vec2<f32>( 0.62,  0.62)));
    d = min(d, sd_seg(p, vec2<f32>(-0.62,  0.62), vec2<f32>( 0.62, -0.62)));
    let oct = max(max(abs(p.x), abs(p.y)), (abs(p.x) + abs(p.y)) * 0.7071067);
    d = min(d, abs(oct - 0.58));
  } else if (m == 10u) {
    // 10:00 — Four-Dot Saltire
    d = min(d, sd_seg(p, vec2<f32>(-0.76, -0.76), vec2<f32>( 0.76,  0.76)));
    d = min(d, sd_seg(p, vec2<f32>(-0.76,  0.76), vec2<f32>( 0.76, -0.76)));
    d = min(d, sd_seg(p, vec2<f32>( 0.0,  -0.88), vec2<f32>( 0.0,   0.88)));
    let q = abs(p);
    d = min(d, max(length(q - vec2<f32>(0.54, 0.0)) - 0.08, 0.0));
    d = min(d, max(length(q - vec2<f32>(0.0, 0.54)) - 0.08, 0.0));
  } else {
    // 11:00 — Crowned Forked Stave
    d = min(d, sd_seg(p, vec2<f32>(-0.22, -0.92), vec2<f32>(-0.22, 0.92)));
    d = min(d, sd_seg(p, vec2<f32>(-0.22, -0.82), vec2<f32>( 0.54, -0.34)));
    d = min(d, sd_seg(p, vec2<f32>( 0.54, -0.34), vec2<f32>(-0.22,  0.14)));
    d = min(d, sd_seg(p, vec2<f32>(-0.54, -0.58), vec2<f32>( 0.44, -0.02)));
    d = min(d, sd_seg(p, vec2<f32>(-0.22,  0.22), vec2<f32>( 0.44,  0.78)));
  }
  return d * s;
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

// Sharp flung crimson ink splatter concentrated in diagonal bursts past the outer ring.
fn blood_splatter(pc: vec2<f32>, t: f32, swirl: f32) -> f32 {
  let r = length(pc);
  let ang = atan2(pc.y, pc.x);
  let band = smoothstep(0.58, 0.80, r) * smoothstep(1.20, 0.84, r);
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

  // Single-pass multi-stage warped spiral coordinate frame (dramatically faster than 3x full eval!).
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

  // Pixel-sharp fine-grain finite-difference normals (tight offset prevents broad chrome glare!).
  let eps = max(px_w * 1.35, 0.0028);
  let h_base = ridged_fast3(q_uv * 2.15 + w2 * 1.25);
  let hx = ridged_fast3(q_uv * 2.15 + w2 * 1.25 + vec2<f32>(eps * 1.8, 0.0));
  let hy = ridged_fast3(q_uv * 2.15 + w2 * 1.25 + vec2<f32>(0.0, eps * 1.8));
  let dx = (hx - h_base) / (eps * 1.8);
  let dy = (hy - h_base) / (eps * 1.8);

  let h_oil = clamp(silk * 0.62 + fine * 0.44, 0.0, 1.30);
  // Crisp sculpted fissures carved strictly between thick pitch-black oil ribbons.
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

  // Velvety pure obsidian black void.
  var col = vec3<f32>(0.00010, 0.00010, 0.00010);

  // Sculptural billowing outer ink & smoky charcoal plumes framing all 4 quadrants without lifting black floor.
  let outer_env = smoothstep(1.22, 0.76, r);
  let lobe_smoke = 0.50 + 0.50 * sin(ang * 2.0 + 0.62);
  let lobe_blood = 0.25 + 0.75 * pow(0.5 + 0.5 * cos(ang * 2.0 - 0.72), 2.1);
  let plume_body = smoothstep(0.36, 0.88, macro_smoke * 0.80 + h_oil * 0.34 + fluid.b * 0.30) * outer_env;
  let outer_ring_band = smoothstep(0.56, 0.86, r);

  // Moody dark charcoal smoke billows behind & spilling outside the astrolabe.
  let charcoal_billow = plume_body * outer_ring_band * lobe_smoke * smoothstep(0.34, 0.84, h_oil);
  col = col + vec3<f32>(0.012, 0.011, 0.012) * charcoal_billow * (0.40 + 1.45 * spec_broad);
  col = col + vec3<f32>(0.048, 0.046, 0.048) * charcoal_billow * spec_wet * 0.65;

  // Deep venous blood smoke flares curling asymmetrically outside the outer ring (zero salmon!).
  let outer_crimson = pow(clamp(macro_smoke * 0.90 + fine * 0.20 - 0.46, 0.0, 1.0), 2.5)
                    * plume_body * outer_ring_band * lobe_blood;
  col = col + vec3<f32>(0.24, 0.0, 0.0) * outer_crimson * 0.95;

  // Sculpted glossy jet-black ferro-oil vortex interior (razor wet obsidian glints, NO silver chrome wash!).
  let inner_env = smoothstep(0.90, 0.52, r);
  let oil_mask = smoothstep(0.32, 0.94, h_oil) * max(inner_env, plume_body * 0.50);
  let dark_lacquer = vec3<f32>(0.0028, 0.0026, 0.0028) * oil_mask
                   + vec3<f32>(0.0125, 0.0115, 0.012) * spec_broad * oil_mask * 0.92
                   + vec3<f32>(0.095, 0.090, 0.095) * spec_wet * oil_mask * 0.72
                   + vec3<f32>(0.095, 0.0, 0.0) * fresnel * oil_mask * 0.30;
  col = col + dark_lacquer;

  // Subtle pure-crimson bounce light grazing wet oil edges near the etched rings.
  let ring_bounce = exp(-pow((r - 0.70) / 0.19, 2.0));
  col = col + vec3<f32>(0.19, 0.0, 0.0) * spec_rim * oil_mask * (0.20 + 0.95 * ring_bounce);

  // Sharp molten arterial crimson veins (STRICTLY G=0, B=0 to kill salmon wash!).
  let adv_mod = 0.58 + 0.48 * clamp(fluid.r, 0.0, 1.0);
  let shoulder = exp(-pow((r - 0.36) / 0.26, 2.0));
  let vein_base = pow(clamp(fissure, 0.0, 1.25), 1.55) * max(inner_env, plume_body * 0.42) * adv_mod;
  let vein_scar = pow(clamp(fissure - 0.44, 0.0, 1.0), 2.35) * inner_env * adv_mod * (0.45 + 1.05 * shoulder);

  col = col + vec3<f32>(0.30, 0.0, 0.0) * vein_base * (0.55 + 0.95 * shoulder);
  col = col + vec3<f32>(0.88, 0.0, 0.0) * vein_scar * 1.15;
  col = col + vec3<f32>(1.45, 0.01, 0.012) * pow(vein_scar, 2.25) * 0.65;

  // Crisp abyssal vortex eye drain.
  let eye_drain = smoothstep(0.016, 0.098, r);
  col = col * mix(0.025, 1.0, eye_drain);

  // Fiery arterial curl hugging the lip of the throat.
  let eye_lip = exp(-pow((r - 0.105) / 0.044, 2.0)) * smoothstep(0.024, 0.080, r);
  col = col + vec3<f32>(0.26, 0.0, 0.0) * pow(clamp(fissure, 0.0, 1.0), 1.3) * eye_lip;

  // Flung crimson ink splatter droplets bursting across the outer rings.
  let splat = blood_splatter(pc, t, swirl);
  col = col + vec3<f32>(0.46, 0.0, 0.0) * splat * (0.72 + 0.42 * fluid.a);

  // Subtle atmospheric ink occlusion veil drifting in front of ring halos for 3D depth.
  let veil = smoothstep(0.66, 0.96, macro_smoke) * exp(-pow((r - 0.72) / 0.22, 2.0)) * 0.22;
  let ring_occ = 1.0 - veil;

  // ---------- Razor-Etched Incandescent Double Astrolabe Ring ----------
  let r_in = 0.618;
  let r_out = 0.822;
  let d_in = abs(r - r_in);
  let d_out = abs(r - r_out);
  let ring_wave = 0.90 + 0.14 * sin(ang * 3.0 - t * 1.4) + 0.08 * sin(ang * 7.0 + t * 0.9);

  let core_w = max(px_w * 0.58, 0.0012);
  let ring_core = (exp(-pow(d_in / core_w, 2.0)) + exp(-pow(d_out / (core_w * 1.06), 2.0))) * ring_wave * ring_occ;
  let ring_ruby = (exp(-pow(d_in / 0.0028, 2.0)) + exp(-pow(d_out / 0.0031, 2.0))) * ring_wave * glow_mul * ring_occ;
  let ring_halo = (exp(-pow(d_in / 0.015, 2.0)) + exp(-pow(d_out / 0.018, 2.0))) * glow_mul * ring_occ;

  // Fine engraved hairline ticks inside outer ring face.
  let tick_ang = fract((ang + PI) / TAU * 72.0) - 0.5;
  let tick_d = abs(tick_ang) * (r_out * TAU / 72.0);
  let tick_mask = step(r_out - 0.012, r) * step(r, r_out - 0.0015);
  let ticks = exp(-pow(tick_d / max(px_w * 0.52, 0.00095), 2.0)) * tick_mask * 0.30 * ring_occ;

  col = col + vec3<f32>(0.22, 0.0, 0.0) * ring_halo
            + vec3<f32>(0.76, 0.0, 0.0) * (ring_ruby * 0.85 + ticks)
            + vec3<f32>(2.10, 1.28, 1.34) * ring_core * 0.90;

  // Subtle local crimson scatter where fissures surge beneath the astrolabe band.
  let band_mist = exp(-pow((r - 0.720) / 0.095, 2.0)) * smoothstep(0.42, 0.90, fissure);
  col = col + vec3<f32>(0.08, 0.0, 0.0) * band_mist * glow_mul;

  // ---------- 12 Razor-Crisp Analytical SDF Rune Sigils ----------
  let r_mid = 0.720;
  let s_ang = -1.57079632679;
  var d_sig_min = 10.0;
  var sig_energy = 0.0;
  for (var i = 0u; i < 12u; i = i + 1u) {
    let a_i = s_ang + f32(i) * (TAU / 12.0) + t * 0.032 * swirl;
    let c_i = vec2<f32>(cos(a_i), sin(a_i)) * r_mid;
    let rel = pc - c_i;
    if (dot(rel, rel) < 0.0125) {
      let ca = cos(-a_i + 1.57079632679);
      let sa = sin(-a_i + 1.57079632679);
      let rp = vec2<f32>(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
      let ds = sd_sigil(rp, i, 0.062);
      if (ds < d_sig_min) {
        d_sig_min = ds;
        sig_energy = 0.92 + 0.14 * sin(t * 2.1 + f32(i) * 1.15);
      }
    }
  }
  let sig_w = max(px_w * 0.62, 0.00138);
  let sig_core = exp(-pow(max(d_sig_min, 0.0) / sig_w, 2.0)) * sig_energy;
  let sig_ruby = exp(-pow(max(d_sig_min, 0.0) / 0.0031, 2.0)) * sig_energy * glow_mul;
  let sig_halo = exp(-pow(max(d_sig_min, 0.0) / 0.012, 2.0)) * sig_energy * glow_mul;

  col = col + vec3<f32>(0.24, 0.0, 0.0) * sig_halo
            + vec3<f32>(0.84, 0.0, 0.0) * sig_ruby * 0.85
            + vec3<f32>(2.40, 1.48, 1.56) * sig_core * 0.94;

  // Frame corners into deep velvet obsidian.
  let vig = smoothstep(1.38, 0.92, r);
  col = col * vig;

  return vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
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
  let col_c = mix(vec3<f32>(0.68, 0.0, 0.0), vec3<f32>(2.4, 0.95, 1.02), in.hot * core);
  let col = (vec3<f32>(0.42, 0.0, 0.0) * halo + col_c * core) * in.alpha;
  return vec4<f32>(col, in.alpha * halo);
}
