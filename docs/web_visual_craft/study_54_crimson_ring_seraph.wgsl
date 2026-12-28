// SPDX-License-Identifier: MIT
// Study 54, Ring Seraph. Five engraved wheels turn inside one another about a white fire, over black
// water. Each makes a whole number of turns in a loop, so they line up once by construction. Then the
// eyes on them open and one beam falls. Noise comes from cloud-volume.wgsl; the turning and the
// engraving come from ring-train.wgsl.
// Twenty-eight second loop.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // speed, intensity, detail, study_id
  u2: vec4<f32>,
  u3: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var noise: texture_3d<f32>;
@group(0) @binding(2) var tile: sampler;

struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  let xy = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));
  return VsOut(vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0), xy);
}

const LOOP_S: f32 = 28.0;
const HOLD: vec2<f32> = vec2<f32>(0.415, 0.735); // the wheels rest between these phases
const SETTLE: f32 = 0.055;                       // part of the loop they take to come to rest
const EYE: vec3<f32> = vec3<f32>(0.0, -1.75, -9.0);
const VIEW: f32 = 0.345;
const SEA: f32 = -2.62;
const GOLD: vec3<f32> = vec3<f32>(1.0, 0.68, 0.27);
const FIRE: vec3<f32> = vec3<f32>(1.0, 0.80, 0.50);
const NIGHT: vec3<f32> = vec3<f32>(0.065, 0.225, 0.58);

const RINGS: i32 = 5;
// Radius, half width of the face, half thickness, eyes round it.
const SIZE = array<vec4<f32>, 5>(
  vec4<f32>(0.500, 0.058, 0.050, 6.0), vec4<f32>(0.690, 0.080, 0.054, 8.0), vec4<f32>(0.920, 0.092, 0.058, 10.0),
  vec4<f32>(1.165, 0.090, 0.062, 14.0), vec4<f32>(1.450, 0.118, 0.074, 16.0));
// Whole turns in one loop: tumbling about an axis in the plane, and spinning in the plane by that
// many of the ring's own divisions. The third number is the heading of the axis, in turns.
const TURNS = array<vec3<f32>, 5>(
  vec3<f32>(3.0, 5.0, 0.07), vec3<f32>(-2.0, -5.0, 0.31), vec3<f32>(2.0, 4.0, 0.46),
  vec3<f32>(-1.0, -4.0, 0.16), vec3<f32>(1.0, 2.0, 0.27));

struct Works {
  phase: f32,
  beam: f32,
  fire: f32,
  dish: f32,   // how far the wheels have stepped back into a dish
};

var<private> frame: array<mat3x3<f32>, 5>;
var<private> spin: array<f32, 5>;
var<private> step_back: array<f32, 5>;
var<private> works: Works;

fn wind(phase: f32) {
  works.phase = phase;
  works.beam = smoothstep(0.618, 0.634, phase) * (1.0 - smoothstep(0.678, 0.702, phase));
  works.fire = 1.0 + 0.6 * smoothstep(0.46, 0.60, phase) * (1.0 - smoothstep(0.69, 0.80, phase));
  works.dish = smoothstep(HOLD.x, HOLD.x + 0.040, phase) * (1.0 - smoothstep(HOLD.y - 0.034, HOLD.y, phase));
  let trip = bm_rt_trip(phase, HOLD, 0.42, SETTLE);
  for (var k = 0; k < RINGS; k++) {
    let t = TURNS[k];
    frame[k] = bm_rt_tumble(bm_rt_angle(t.x, trip), t.z);
    spin[k] = t.y * trip / SIZE[k].w;
    // The outer wheel comes toward us and the inner ones go back.
    step_back[k] = works.dish * (0.34 - 0.125 * f32(k));
  }
}

// How far an eye has opened. They open from the centre outward and close the other way.
fn waking(k: i32, id: f32) -> f32 {
  let h = bm_cv_hash33(vec3<i32>(k, i32(id), 23)).x;
  let start = 0.508 + 0.0135 * f32(k) + 0.011 * h;
  let end = 0.700 - 0.0035 * f32(k) + 0.004 * h;
  return smoothstep(start, start + 0.040, works.phase) * (1.0 - smoothstep(end, end + 0.016, works.phase));
}

fn tap(p: vec3<f32>, foot: f32, cell: f32) -> vec4<f32> {
  return textureSampleLevel(noise, tile, p, bm_cv_lod(foot, cell, 128.0));
}

// Rings ----------------------------------------------------------------------------------

// Into a ring's own space.
fn into(p: vec3<f32>, k: i32) -> vec3<f32> { return (p - vec3<f32>(0.0, 0.0, step_back[k])) * frame[k]; }

fn eye_size(k: i32) -> f32 { return SIZE[k].y * 0.62; }

// Distance to one ring. y is 1 on an eyeball.
fn ring_at(p: vec3<f32>, k: i32) -> vec2<f32> {
  let s = SIZE[k];
  let q = into(p, k);
  let far = length(vec2<f32>(max(abs(length(q.xy) - s.x) - s.y, 0.0), q.z)) - s.z;
  let reach = select(0.03, 0.50, k == 4);
  if (far > reach + 0.12) { return vec2<f32>(far - reach, 0.0); }
  var c = bm_rt_place(q, s.x, s.w, spin[k]);
  c.z = abs(c.z);
  let long = BM_CV_TAU * s.x / s.w;
  // Raised lips at both rims, thinner between them.
  let v = abs(c.y) / s.y;
  let lip = smoothstep(0.80, 0.86, v) * (1.0 - smoothstep(1.0, 1.10, v));
  let thick = s.z * (0.66 + 0.34 * lip);
  let e = vec2<f32>(abs(c.y) - s.y, c.z - thick) + 0.006;
  var d = (length(max(e, vec2<f32>(0.0))) + min(max(e.x, e.y), 0.0) - 0.006) * 0.85;
  if (k == 4 && c.y > 0.0) {
    // The outer wheel carries blades, one long and two short to a division. Each has a ridge down
    // its middle, falls away to a thin edge, and is nicked by wear.
    let nick = (tap(q * 1.7, 0.0, 0.6).g - 0.45) * 0.030;
    let up = c.y - s.y;
    let a = clamp(up / 0.47, 0.0, 1.0);
    let b = clamp(up / 0.17, 0.0, 1.0);
    let wa = 0.070 * (1.0 - a) * (1.0 + 0.8 * a);
    let wb = 0.034 * (1.0 - b) * (1.0 + 0.6 * b);
    let xa = abs(c.x);
    let xb = abs(xa - 0.33 * long);
    let one = max(xa - wa + nick * (1.0 - a), c.z - 0.002 - (0.006 + 0.050 * max(1.0 - xa / max(wa, 0.004), 0.0)) * sqrt(1.0 - a));
    let two = max(xb - wb + nick * 0.5 * (1.0 - b), c.z - 0.002 - (0.005 + 0.032 * max(1.0 - xb / max(wb, 0.004), 0.0)) * sqrt(1.0 - b));
    d = min(d, max(min(max(one, up - 0.47), max(two, up - 0.17)), -up - 0.02) * 0.52);
  }
  // Pierced work between the eyes on every other wheel.
  if (k == 1 || k == 3) {
    let u = abs(abs(c.x) - long * 0.5);
    let gap = (length(vec2<f32>(u / 0.62, c.y)) - s.y * 0.52) * 0.62;
    let bar = abs(u) - 0.006;
    d = max(d, -max(gap, -bar));
  }
  // Eyes stand out of the face behind two lids.
  let re = eye_size(k);
  let o = vec3<f32>(c.x, c.y, (c.z - thick * 0.75) * 1.5);
  let ro = length(o);
  let ball = (ro - re * 0.90) * 0.66;
  let w = clamp(o.x / (re * 0.96), -1.0, 1.0);
  let late = waking(k, c.w);
  let slit = abs(o.y) - re * 0.70 * late * (1.0 - w * w);
  let lids = max((ro - re) * 0.66, -slit * 0.8);
  let socket = (length(vec2<f32>(ro - re * 1.12, o.z * 0.8)) - re * 0.13) * 0.7;
  d = min(min(d, lids), socket);
  if (ball < d) { return vec2<f32>(ball, 1.0); }
  return vec2<f32>(d, 0.0);
}

fn scene(p: vec3<f32>) -> vec3<f32> {
  var best = vec3<f32>(1e3, 0.0, 0.0);
  for (var k = 0; k < RINGS; k++) {
    // A ring keeps to its own shell of radii, so most can be skipped.
    let s = SIZE[k];
    let shell = abs(length(p - vec3<f32>(0.0, 0.0, step_back[k])) - s.x) - s.y - select(0.08, 0.53, k == 4);
    if (shell > best.x) { continue; }
    let d = ring_at(p, k);
    if (d.x < best.x) { best = vec3<f32>(d.x, f32(k), d.y); }
  }
  return best;
}

fn normal_at(p: vec3<f32>, e: f32) -> vec3<f32> {
  let k = vec2<f32>(1.0, -1.0);
  return normalize(k.xyy * scene(p + k.xyy * e).x + k.yyx * scene(p + k.yyx * e).x
    + k.yxy * scene(p + k.yxy * e).x + k.xxx * scene(p + k.xxx * e).x);
}

fn march(ro: vec3<f32>, rd: vec3<f32>, near: f32, far: f32, steps: i32) -> f32 {
  var t = near;
  for (var i = 0; i < steps; i++) {
    let d = scene(ro + rd * t).x;
    if (d < 0.0006 * t) { return t; }
    t += d;
    if (t > far) { break; }
  }
  return -1.0;
}

// Engraving ------------------------------------------------------------------------------

// Depth of the cut at a point of the face, 0 to 1, with edges of the given softness.
fn cut_at(at: vec2<f32>, id: f32, k: i32, soft: f32) -> f32 {
  let s = SIZE[k];
  let v = at.y / s.y;
  let re = eye_size(k);
  if (abs(v) < 0.80) {
    let r = length(at) / re;
    let turn = floor(atan2(at.y, at.x) / BM_CV_TAU * 26.0);
    let reach = 1.75 + 0.35 * step(0.5, fract(turn * 0.5 + 0.25));
    var cut = 0.0;
    if (r > 1.28 && r < reach) { cut = bm_rt_cut(bm_rt_rays(at, 26.0), 0.0012, soft); }
    if (r > 2.05) {
      // Signs in a band, between two rows of scales.
      let wide = s.y * 0.62;
      let c = vec2<f32>(at.x / wide, v * 1.75);
      let m = vec2<f32>(fract(c.x) - 0.5, c.y);
      if (abs(m.y) < 0.60) {
        let cell = vec3<i32>(i32(floor(c.x)) + i32(id) * 17, k, 5);
        cut = max(cut, bm_rt_cut(bm_rt_sign(m, bm_cv_hash33(cell), bm_cv_hash33(cell + 4)) * wide, 0.0016, soft));
      }
      if (abs(v) > 0.42 && k != 1 && k != 3) { cut = max(cut, 0.7 * bm_rt_cut(bm_rt_scales(at, wide * 0.30), 0.0012, soft)); }
    }
    return cut;
  }
  if (abs(v) < 1.0) { return 0.8 * bm_rt_cut(bm_rt_ticks(at.x, BM_CV_TAU * s.x / s.w / 24.0), 0.0010, soft); }
  if (k == 4 && at.y > 0.0) {
    // Barbs along the blades, slanting out from the ridge.
    let long = BM_CV_TAU * s.x / s.w;
    let x = min(abs(at.x), abs(abs(at.x) - 0.33 * long));
    return 0.55 * bm_rt_cut(bm_rt_ticks(at.y - x * 1.5, 0.021), 0.0010, soft) * smoothstep(0.004, 0.012, x);
  }
  return 0.0;
}

// Light ----------------------------------------------------------------------------------

// What polished metal sees from a point: a dark blue night, one cold high window, and the fire.
fn seen(p: vec3<f32>, rd: vec3<f32>, rough: f32, sight: f32) -> vec3<f32> {
  let up = rd.y * 0.5 + 0.5;
  var c = NIGHT * (0.010 + 0.050 * up * up);
  let high = max(dot(rd, normalize(vec3<f32>(-0.45, 0.80, -0.42))), 0.0);
  c += mix(NIGHT, vec3<f32>(0.36), 0.35) * 2.0 * pow(high, mix(60.0, 7.0, rough)) + vec3<f32>(0.30, 0.45, 0.80) * 0.5 * pow(max(dot(rd, normalize(vec3<f32>(0.85, 0.12, -0.50))), 0.0), mix(90.0, 12.0, rough));
  let front = max(dot(rd, normalize(vec3<f32>(-0.22, 0.42, -0.88))), 0.0);
  c += vec3<f32>(0.34, 0.34, 0.50) * 0.42 * pow(front, mix(20.0, 4.5, rough));
  let t = max(-dot(p, rd), 0.0);
  let off = length((p + rd * t) * vec3<f32>(1.0, 0.45, 1.0));
  let size = 0.13 + 0.36 * rough;
  c += FIRE * works.fire * sight * (3.4 * exp(-off * off / (size * size)) * (0.17 / size) + 0.10 / (1.0 + 14.0 * off * off));
  c += FIRE * works.beam * sight * 0.8 * exp(-length(p.xz + rd.xz * (-dot(p.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-3))) / (0.05 + 0.2 * rough));
  return c;
}

fn metal(p: vec3<f32>, rd: vec3<f32>, t: f32, id: vec3<f32>, px: f32) -> vec3<f32> {
  let k = i32(id.y);
  let e = max(0.0011, px * t * 0.6);
  let n0 = normal_at(p, e);
  let q = into(p, k);
  let c = bm_rt_place(q, SIZE[k].x, SIZE[k].w, spin[k]);
  let to = -p;
  let far2 = dot(to, to);
  let l = to / sqrt(far2);
  // Inner wheels stand between the fire and this point.
  let clear = march(p + n0 * 0.012, l, 0.02, sqrt(far2) - 0.22, 26);
  let sight = select(0.10, 1.0, clear < 0.0);
  if (id.z > 0.5) {
    // An eye: white fire behind a gold iris, with a tall dark slit.
    let re = eye_size(k);
    let away = normalize(q.xy);
    let g = (vec2<f32>(-away.y, away.x) * c.x + away * c.y) / re;
    let r = length(g);
    let a = atan2(g.y, g.x);
    let thread = 0.45 + 0.55 * pow(abs(sin(a * 17.0 + 3.0 * sin(a * 5.0))), 1.5);
    // The slit narrows when the beam falls.
    let awake = waking(k, c.w);
    let pupil = smoothstep(0.0, 0.10, length(g * vec2<f32>(mix(3.6, 10.0, smoothstep(0.612, 0.640, works.phase)), 1.0)) - 0.52);
    let iris = mix(vec3<f32>(1.0, 0.86, 0.60) * 2.6, vec3<f32>(1.0, 0.42, 0.09) * 1.5 * thread, smoothstep(0.18, 0.55, r)) * (1.0 - smoothstep(0.62, 0.74, r));
    let gloss = pow(max(dot(reflect(rd, n0), normalize(vec3<f32>(-0.45, 0.80, -0.42))), 0.0), 60.0);
    return iris * pupil * awake * 1.5 + GOLD * 0.03 * awake + NIGHT * gloss * 1.5 + vec3<f32>(0.004);
  }
  let face = smoothstep(0.45, 0.80, abs(dot(frame[k] * vec3<f32>(0.0, 0.0, 1.0), n0)));
  let soft = max(px * t * 1.2, 0.0010);
  let cut = cut_at(c.xy, c.w, k, soft) * face;
  // Slopes of the cut, turned back into the scene.
  let h = 0.0011;
  let gx = (cut_at(c.xy + vec2<f32>(h, 0.0), c.w, k, soft) * face - cut) / h;
  let gy = (cut_at(c.xy + vec2<f32>(0.0, h), c.w, k, soft) * face - cut) / h;
  let out = vec3<f32>(normalize(q.xy), 0.0);
  let along = vec3<f32>(-out.y, out.x, 0.0);
  let bump = (along * gx + out * gy) * 0.0016 * u.u1.z;
  let wear = tap(q * 1.9 + f32(k) * 0.31, px * t, 0.53);
  let fine = tap(q * 7.0 + f32(k) * 0.17, px * t, 0.14);
  let n = normalize(n0 + frame[k] * (bump + (vec3<f32>(fine.g, fine.b - 0.17, fine.a) - 0.45) * 0.10));
  let old = smoothstep(0.42, 0.72, wear.g + 0.30 * (fine.g - 0.45));
  let rough = clamp(0.24 + 0.42 * old + 0.25 * cut, 0.0, 1.0);
  let grime = (1.0 - 0.86 * cut) * mix(1.0, 0.42, old);
  let f0 = mix(GOLD, vec3<f32>(0.42, 0.34, 0.27), old * 0.65);
  let look = max(-dot(n, rd), 0.0);
  let f = f0 + (1.0 - f0) * pow(1.0 - look, 5.0);
  // Crevices, from how much room there is above the surface.
  let room = clamp(scene(p + n0 * 0.05).x / 0.05, 0.0, 1.0) * 0.6 + 0.4;
  let spread = max(dot(n, l), 0.0) * sight / (far2 * 3.2 + 0.25);
  var col = f * seen(p, reflect(rd, n), rough, sight) * grime * room;
  let edge = smoothstep(0.35, 0.0, scene(p - n0 * 0.012).x / -0.012 - 0.35);
  col += f0 * vec3<f32>(0.20, 0.22, 0.34) * (0.6 + 0.8 * fine.g) * max(dot(n, normalize(vec3<f32>(-0.45, 0.80, -0.42))), 0.0) * select(0.05, 0.15, k == 4) * grime;
  col += mix(f0, vec3<f32>(1.0, 0.86, 0.62), 0.4) * edge * (0.012 + 0.05 * spread);
  col += f0 * FIRE * spread * works.fire * grime * room * 0.42;
  return col;
}

// Fire -----------------------------------------------------------------------------------

// A still white column, a sheet folded round its own axis. It thins to a thread when the beam falls.
fn fire_at(ro: vec3<f32>, rd: vec3<f32>, limit: f32) -> vec3<f32> {
  let mid = -dot(ro.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4);
  let near = ro + rd * mid;
  if (mid > limit + 0.2 || length(near.xz) > 0.26 || abs(near.y) > 1.25) { return vec3<f32>(0.0); }
  let thread = works.beam;
  var sum = vec3<f32>(0.0);
  let n = 30;
  let dt = 0.44 / f32(n);
  let jitter = bm_cv_hash33(vec3<i32>(vec2<i32>(rd.xy * 4000.0), 3)).x;
  for (var i = 0; i < n; i++) {
    let t = mid - 0.22 + (f32(i) + jitter) * dt;
    if (t > limit) { break; }
    let p = ro + rd * t;
    let tall = abs(p.y) / 1.02;
    let ends = 1.0 - smoothstep(0.25, 1.0, tall);
    // The fold turns with height, a whole number of times in a loop.
    let slow = tap(vec3<f32>(p.y * 0.42, 0.3 + 0.05 * sin(BM_CV_TAU * works.phase), 0.6), 0.0, 1.0).ar - vec2<f32>(0.5, 0.36);
    let a = p.y * 4.2 + BM_CV_TAU * works.phase * 2.0 + slow.x * 5.0;
    let c = vec2<f32>(cos(a), sin(a));
    let q = (p.xz + slow * 0.05 * (1.0 - thread)) * mat2x2<f32>(c.x, c.y, -c.y, c.x);
    let wide = 0.135 * pow(max(ends, 0.0), 0.65) * (1.0 - 0.93 * thread) + 0.003;
    let z = q.y / wide;
    let curl = q.x - 0.42 * wide * sin(z * 3.3 + 1.2 * sin(p.y * 5.0 - BM_CV_TAU * works.phase * 3.0));
    let sheet = exp(-abs(curl) / (0.012 * (1.0 - 0.7 * thread))) * smoothstep(1.0, 0.55, abs(z));
    let core = exp(-length(q) / (0.017 * (0.35 + 0.65 * ends) * (1.0 - 0.6 * thread)));
    sum += (vec3<f32>(1.0, 0.93, 0.83) * sheet * 7.5 * ends + vec3<f32>(1.0, 0.98, 0.95) * core * (9.0 + 30.0 * thread) * smoothstep(1.0, 0.6, tall)) * works.fire;
  }
  return sum * dt * 5.0;
}

// Light hung in the air: a halo round the fire and the falling beam.
fn air(ro: vec3<f32>, rd: vec3<f32>, limit: f32) -> vec3<f32> {
  let t = clamp(-dot(ro, rd), 0.0, limit);
  let d = length(ro + rd * t);
  var c = vec3<f32>(1.0, 0.62, 0.28) * works.fire * (0.020 / (0.04 + d * d * 3.0)) * smoothstep(0.0, 0.8, limit + dot(ro, rd) + 0.4);
  c += NIGHT * 0.012 / (0.3 + d * d);
  // The beam runs along the axis from the fire to the water.
  let s = -dot(ro.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4);
  if (s > 0.0 && s < limit) {
    let p = ro + rd * s;
    let off = length(p.xz);
    let on = smoothstep(0.1, -0.5, p.y) * step(SEA, p.y);
    let grain = 0.75 + 0.5 * (tap(vec3<f32>(p.x * 3.0, p.y * 0.3 + works.phase * 9.0, 0.3), 0.0, 0.33).g - 0.2);
    c += (vec3<f32>(1.0, 0.94, 0.82) * 4.2 * exp(-off * off / 0.00045) + FIRE * 0.55 * grain * exp(-off / 0.045) + vec3<f32>(1.0, 0.60, 0.25) * 0.060 * exp(-off / 0.30)) * on * works.beam;
  }
  return c;
}

fn sky(rd: vec3<f32>, px: f32) -> vec3<f32> {
  let sway = 0.02 * vec2<f32>(cos(BM_CV_TAU * works.phase), sin(BM_CV_TAU * works.phase));
  let p = rd.xy / rd.z;
  let a = tap(vec3<f32>(p * vec2<f32>(0.75, 1.1) + sway, 0.3), px, 1.2);
  let b = tap(vec3<f32>(p * vec2<f32>(2.1, 2.9) + (a.ar - 0.4) * 0.3 - sway, 0.7), px, 0.4);
  let bank = smoothstep(0.42, 0.80, a.g * 0.55 + b.g * 0.35 + a.a * 0.20);
  let low = exp(-abs(p.y + 0.36) * 7.0);
  return NIGHT * (0.010 + bank * (0.030 + 0.12 * low) * (0.4 + b.g));
}

fn stone_spot(i: i32, h: f32) -> vec2<f32> {
  let a = BM_CV_TAU * (f32(i) + 0.35 * h) / 11.0;
  return vec2<f32>(cos(a), sin(a)) * 0.92;
}

// Light from the foot of the beam on the water, cut by the shadow behind each stone.
fn spill(p: vec2<f32>) -> f32 {
  let r = length(p);
  var light = 1.0;
  if (r > 0.88) {
    for (var i = 0; i < 11; i++) {
      let h = bm_cv_hash33(vec3<i32>(i, 4, 61));
      let at = stone_spot(i, h.x) / 0.92;
      let off = abs(p.x * at.y - p.y * at.x) / r;
      let soft = 0.006 + 0.012 * (r - 0.88);
      light = min(light, select(1.0, smoothstep(0.036 - soft, 0.036 + soft, off), dot(p, at) > 0.0));
    }
  }
  return light;
}

// Low stones that stand in the water round the place where the beam lands. rgb and cover.
fn stones_at(ro: vec3<f32>, rd: vec3<f32>, limit: f32, px: f32) -> vec4<f32> {
  var out = vec4<f32>(0.0);
  for (var i = 0; i < 11; i++) {
    let h = bm_cv_hash33(vec3<i32>(i, 4, 61));
    let at = stone_spot(i, h.x);
    let t = (at.y - ro.z) / rd.z;
    let p = ro + rd * t;
    let tall = 0.15 + 0.14 * h.y;
    let y = (p.y - SEA) / tall;
    if (y < 0.0 || y > 1.2) { continue; }
    let chip = tap(vec3<f32>(p.x * 1.6 + h.z, p.y * 1.6, h.x), px * t, 0.6).g - 0.45;
    let wide = (0.034 + 0.016 * h.z) * (1.0 - 0.30 * y) + chip * 0.018;
    let x = p.x - at.x - (h.z - 0.5) * 0.030 * y;
    let d = max(abs(x) - wide, (y - 1.0 + chip * 0.5 + x * 6.0 * (h.y - 0.5)) * tall);
    let cover = smoothstep(px * t, -px * t, d);
    // Two faces meet at a crooked edge; each is lit by where it points.
    let turn = select(-0.85, 0.65, x > (h.x - 0.5) * wide + chip * 0.02) + (chip + 0.1) * 1.2;
    let n = vec2<f32>(sin(turn), -cos(turn));
    let to = normalize(-at);
    let facing = pow(max(dot(n, to), 0.0), 1.3) + 0.8 * smoothstep(0.7, 1.0, sign(-at.x) * x / wide);
    let c = NIGHT * 0.010 * (0.6 + chip) + FIRE * (0.012 * works.fire + 0.42 * works.beam) * facing * (0.55 + chip) * (1.0 - 0.45 * y);
    out = mix(out, vec4<f32>(c, 1.0), cover);
  }
  return out;
}

// The wheels alone: rgb and the distance, or -1 where there is none.
fn wheels(ro: vec3<f32>, rd: vec3<f32>, limit: f32, px: f32, steps: i32) -> vec4<f32> {
  // Only the ball that holds them needs marching.
  let b = dot(ro, rd);
  let q = b * b - dot(ro, ro) + 2.16 * 2.16;
  if (q <= 0.0) { return vec4<f32>(0.0, 0.0, 0.0, -1.0); }
  let hit = march(ro, rd, max(-b - sqrt(q), 0.0), min(-b + sqrt(q), limit), steps);
  if (hit < 0.0) { return vec4<f32>(0.0, 0.0, 0.0, -1.0); }
  let p = ro + rd * hit;
  return vec4<f32>(metal(p, rd, hit, scene(p), px), hit);
}

fn shade(ro: vec3<f32>, rd: vec3<f32>, px: f32, steps: i32) -> vec3<f32> {
  let w = wheels(ro, rd, 1e3, px, steps);
  let far = select(w.w, 1e3, w.w < 0.0);
  return select(w.rgb, sky(rd, px), w.w < 0.0) + fire_at(ro, rd, far) + air(ro, rd, far);
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let px = VIEW * 2.0 / u.u0.z;
  let uv = vec2<f32>((in.uv.x - 0.5) * u.u0.y / u.u0.z, in.uv.y - 0.5) * 2.0;
  wind(fract(u.u0.x * u.u1.x / LOOP_S));
  let rd = normalize(vec3<f32>(uv.x * VIEW, uv.y * VIEW + 0.178, 1.0));
  let sea = select(1e3, (SEA - EYE.y) / rd.y, rd.y < -1e-3);
  var col = vec3<f32>(0.0);
  if (sea < 40.0) {
    // Black water: a faint swell bends the reflection.
    let p = EYE + rd * sea;
    let sway = 0.03 * vec2<f32>(cos(BM_CV_TAU * works.phase), sin(BM_CV_TAU * works.phase));
    let w = tap(vec3<f32>(p.xz * vec2<f32>(0.16, 0.42) + sway, 0.2), px * sea, 2.0).ar - vec2<f32>(0.5, 0.36);
    let v = tap(vec3<f32>(p.xz * vec2<f32>(0.6, 1.5) - sway * 2.0, 0.6), px * sea * 3.0, 0.6).ar - vec2<f32>(0.5, 0.36);
    let spot = length(p.xz);
    let n = normalize(vec3<f32>((w.x + v.x * 0.5) * 0.07, 1.0, (w.y + v.y * 0.5) * 0.16));
    let r = reflect(rd, n);
    let f = 0.10 + 0.90 * pow(1.0 - max(-dot(rd, n), 0.0), 5.0);
    col = shade(p, r, px * 2.0, 60) * f;
    col += FIRE * works.beam * (2.4 * exp(-spot * spot / 0.004) + (0.16 * exp(-spot / 0.45) + 0.11 / (1.0 + spot * spot * 0.8)) * spill(p.xz) * (0.35 + 1.3 * pow(clamp(0.5 + 1.6 * v.x + 1.4 * w.y, 0.0, 1.0), 2.0)));
    // The fire breaks up on the swell into a dim path toward us.
    let glints = pow(clamp(0.5 + 2.2 * v.x + 1.6 * w.y, 0.0, 1.0), 3.0);
    col += FIRE * works.fire * 0.075 * glints * exp(-abs(p.x) / (0.10 + 0.10 * max(-p.z, 0.0))) * exp(-abs(p.z + 1.6) * 0.42);
    let stones = stones_at(EYE, rd, sea, px);
    col = mix(col, stones.rgb, stones.a);
    // The wheels hang in front of it.
    let top = wheels(EYE, rd, sea, px, 110);
    let stop = select(top.w, sea, top.w < 0.0);
    col = select(top.rgb, col, top.w < 0.0) + fire_at(EYE, rd, stop) + air(EYE, rd, stop);
  } else {
    col = shade(EYE, rd, px, 110);
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)) * u.u1.y, 1.0);
}
