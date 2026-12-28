// SPDX-License-Identifier: MIT
// Study 17, Astral Void Sphere. A hollow, broken shell seen end on: dark strands wind round a torn
// opening, and inside it a cloud of light hangs about a white core, with clots of blood in it.
// Noise comes from cloud-volume.wgsl. Every shell is a sphere met exactly, so nothing here marches but the inside.
// Twenty-second loop: the shell turns, light gathers in the core, then the opening bursts wide.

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

const LOOP_S: f32 = 20.0;
const BALL: f32 = 0.325;
const CORE: vec3<f32> = vec3<f32>(0.0, 0.022, 0.0);
const VIOLET: vec3<f32> = vec3<f32>(0.46, 0.24, 1.0);
const PALE: vec3<f32> = vec3<f32>(0.80, 0.62, 1.0);
const BLOOD: vec3<f32> = vec3<f32>(1.0, 0.030, 0.040);

struct Heart {
  phase: f32,
  tight: f32, // light drawn in
  open: f32,  // how far the shell has burst
  wave: f32,  // radius of the shock
  front: f32,
  vein: f32,  // how far along the strands the blood light has run, in latitude
  pulse: f32, // its strength
};

fn heart_at(phase: f32) -> Heart {
  var h: Heart;
  h.phase = phase;
  h.tight = smoothstep(0.28, 0.48, phase) * (1.0 - smoothstep(0.495, 0.508, phase));
  let after = max(phase - 0.498, 0.0);
  h.open = smoothstep(0.0, 0.018, after) * (1.0 - smoothstep(0.05, 0.42, after));
  h.wave = after * 4.0;
  h.front = step(0.498, phase) * exp(-after * 11.0);
  let late = max(phase - 0.525, 0.0);
  h.vein = 0.16 + late * 2.6;
  h.pulse = smoothstep(0.0, 0.02, late) * (1.0 - smoothstep(0.10, 0.26, late));
  return h;
}

fn tap(p: vec3<f32>, foot: f32, cell: f32) -> vec4<f32> {
  return textureSampleLevel(noise, tile, p, bm_cv_lod(foot, cell, 128.0));
}

// The sky --------------------------------------------------------------------------------

fn stars(p: vec2<f32>, px: f32, phase: f32) -> vec3<f32> {
  var sum = vec3<f32>(0.0);
  for (var k = 0; k < 3; k++) {
    let cells = 16.0 * exp2(f32(k) * 1.15);
    let g = p * cells;
    let id = floor(g);
    let h = bm_cv_hash33(vec3<i32>(vec2<i32>(id), 7 + k));
    let e = bm_cv_hash33(vec3<i32>(vec2<i32>(id), 91 + k));
    if (e.x > 0.55) { continue; }
    let d = length(g - id - 0.15 - 0.7 * h.xy) / cells;
    let mag = h.z * h.z * h.z * h.z;
    let rad = max(0.0005 + 0.0013 * mag * select(1.0, 0.4, k > 0), px * 0.55);
    let twinkle = 0.75 + 0.25 * sin(BM_CV_TAU * (phase * floor(3.0 + e.y * 9.0) + e.z));
    let tint = mix(vec3<f32>(0.80, 0.86, 1.0), vec3<f32>(1.0, 0.88, 0.82), e.y * e.y);
    sum += tint * ((1.0 - smoothstep(rad * 0.4, rad * 1.4, d)) * (0.18 + 2.2 * mag) * twinkle);
  }
  return sum;
}

fn sky(p: vec2<f32>, h: Heart, px: f32) -> vec3<f32> {
  let drift = 0.03 * vec2<f32>(cos(BM_CV_TAU * h.phase), sin(BM_CV_TAU * h.phase));
  let r = length(p);
  let a = tap(vec3<f32>(p * 0.55 + drift, 0.30), px, 1.8);
  // Each octave is turned and bent by the one before, so no tile lines up with another.
  let q = p + (a.ra - vec2<f32>(0.36, 0.5)) * 0.20;
  let b = tap(vec3<f32>(q * mat2x2<f32>(0.8, 0.6, -0.6, 0.8) * 1.35 - drift, 0.62), px, 0.74);
  let q2 = q + (b.ra - vec2<f32>(0.36, 0.5)) * 0.06;
  let c = tap(vec3<f32>(q2 * mat2x2<f32>(0.28, 0.96, -0.96, 0.28) * 3.7, 0.14), px, 0.27);
  let e = tap(vec3<f32>(q2 * mat2x2<f32>(0.6, -0.8, 0.8, 0.6) * 10.3, 0.5), px, 0.097);
  let g = tap(vec3<f32>(q2 * mat2x2<f32>(0.96, 0.28, -0.28, 0.96) * 26.0, 0.8), px, 0.038);
  // Folds of the noise are thin and sharp on one side: filaments, torn where the cloud is thin.
  let fold = b.b * 0.30 + c.b * 0.34 + e.b * 0.24 + g.b * 0.12;
  let thread = pow(smoothstep(0.54, 0.88, fold), 2.4);
  let cloud = smoothstep(0.47, 0.72, a.a * 0.55 + b.a * 0.30 + a.r * 0.25);
  let near = exp(-max(r - BALL, 0.0) * 17.0);
  let lit = smoothstep(0.30, 0.62, a.r + 0.25 * (b.a - 0.5));
  let level = 1.0 - 0.45 * h.tight + 1.1 * h.open;
  var col = mix(vec3<f32>(0.060, 0.055, 0.078), vec3<f32>(0.105, 0.052, 0.062), smoothstep(0.50, 0.75, b.a)) * cloud * (0.03 + 1.1 * thread) * 0.75;
  col += mix(VIOLET, PALE, thread) * near * lit * (0.012 + 1.05 * thread) * 0.62 * level;
  let haze = exp(-max(r - BALL * 0.97, 0.0) * 24.0) * smoothstep(0.30, 0.70, a.a * 0.5 + b.a * 0.5);
  col += VIOLET * haze * (0.035 + 0.22 * c.g * c.g + 0.16 * e.b * thread) * 0.85 * level;
  let x = (r - h.wave) / 0.05;
  col += VIOLET * exp(-x * x) * h.front * (0.02 + 1.2 * thread * cloud) * 1.2;
  return (col + stars(p, px, h.phase) * (0.40 + 0.5 * cloud) * 0.7) * u.u1.y;
}

// Shells ---------------------------------------------------------------------------------

struct Skin {
  cover: f32,
  col: vec3<f32>,
};

// Longitude in turns and latitude 0..1 from the front of an axis that leans toward us.
fn wound(n: vec3<f32>) -> vec2<f32> {
  let x = normalize(vec3<f32>(0.985, 0.0, 0.17));
  let y = normalize(vec3<f32>(0.03, 0.98, -0.18));
  let z = normalize(cross(x, y));
  let m = vec3<f32>(dot(n, x), dot(n, y), dot(n, z));
  return vec2<f32>(atan2(m.y, m.x) / BM_CV_TAU, acos(clamp(m.z, -1.0, 1.0)) / 3.14159265);
}

// Distance across the strands to the nearest vein, in picture heights: noise over its own slope.
fn vein(at: vec2<f32>, step_to: vec2<f32>, seed: f32, foot: f32) -> f32 {
  let e = 0.002;
  let here = tap(vec3<f32>(at, seed), foot, 0.1).a - 0.5;
  let next = tap(vec3<f32>(at + step_to * e, seed), foot, 0.1).a - 0.5;
  return abs(here) / max(abs(next - here) / e, 1.3) * 3.14159265 * BALL;
}

// A torn shell of the given radius. side is 1 for the half toward us and -1 for the far half.
fn shell(p: vec2<f32>, radius: f32, side: f32, seed: f32, gap: f32, flash: f32, h: Heart, px: f32) -> Skin {
  var s = Skin(0.0, vec3<f32>(0.0));
  // Not quite round: long strands lift the outline here and there.
  let lift = tap(vec3<f32>(normalize(p + 1e-5) * 0.55, seed + 0.4), 0.0, 1.0).a - 0.5;
  let rr = dot(p, p) * (1.0 - 0.14 * lift);
  if (rr >= radius * radius) { return s; }
  let z = sqrt(radius * radius - rr);
  let at = vec3<f32>(p, z * side);
  let n = at / radius;
  let w = wound(n);
  let lean = max(z / radius, 0.06);
  let foot = px / (radius * 3.0 * lean);
  let turn = w.x + h.phase / 3.0 + w.y * 0.45 + seed;
  let low = tap(vec3<f32>(turn * 3.0, w.y * 1.3, seed), 0.0, 1.0);
  let lat = w.y + (low.a - 0.5) * 0.12;
  // Strands: noise drawn out along the turn, at three widths.
  let a = tap(vec3<f32>(turn * 3.0, lat * 6.5, seed + 0.31), foot, 0.15);
  // Whole bundles lie smooth and dark while others fray.
  let fray = smoothstep(0.40, 0.62, a.a * 0.6 + low.g * 0.55);
  let b = tap(vec3<f32>(turn * 9.0, lat * 21.0, seed + 0.57), foot, 0.048);
  let c = tap(vec3<f32>(turn * 24.0, lat * 58.0, seed + 0.83), foot, 0.017);
  let torn = (a.g - 0.45) * 0.42 + (b.g - 0.45) * 0.16 + (c.g - 0.45) * 0.06 * u.u1.z;
  // The opening, and holes that open along the strands.
  let mouth = w.y - gap - 0.05 * h.open + torn + (low.r - 0.45) * 0.30;
  let holes = (low.g - 0.36) * 0.55 + torn * 0.9 + 0.12;
  let limb = (z / radius - 0.24) * 0.9 + torn * 1.9;
  let d = min(min(mouth, holes), limb) - 0.4 * side * smoothstep(0.10, 0.03, length(p - CORE.xy));
  let soft = 0.004 + foot * 1.5;
  s.cover = smoothstep(-soft, soft, d);
  if (s.cover < 0.004) { return s; }
  let lat2 = lat + 0.0045;
  let b2 = tap(vec3<f32>(turn * 9.0, lat2 * 21.0, seed + 0.57), foot, 0.048);
  let c2 = tap(vec3<f32>(turn * 24.0, lat2 * 58.0, seed + 0.83), foot, 0.017);
  let slope = ((b2.g - b.g) * 1.0 + (c2.g - c.g) * 0.45) / 0.0045 * 0.045 * (0.18 + 0.95 * fray);
  // Turn the normal by the slope across the strands, then light it.
  let across = normalize(vec3<f32>(n.xy, 0.0) + 1e-5);
  let m = normalize(n * side + across * slope * 1.2);
  let moon = max(dot(m, normalize(vec3<f32>(-0.45, 0.80, 0.40))), 0.0);
  let plates = smoothstep(0.46, 0.66, a.r + 0.35 * (b.g - 0.45)) * smoothstep(0.35, 0.6, c.g);
  let level = 1.0 - 0.60 * h.tight + 1.5 * h.open;
  let to_core = CORE - at;
  let dist = length(to_core);
  // The core lights the inner faces, so only edges and the far half show it.
  let inner = max(dot(-n, to_core / dist), 0.0);
  let edge = exp(-max(d, 0.0) / 0.020);
  let rim = pow(1.0 - z / radius, 3.0);
  var col = vec3<f32>(0.0034, 0.0034, 0.0038);
  if (side > 0.0) {
    // Plates that face the opening catch the core; those near a stroke catch that.
    let face = max(dot(m, normalize(vec3<f32>(CORE.xy - p, 0.16))), 0.0);
    col += mix(VIOLET, PALE, 0.45) * plates * face * face * 0.085 / (dot(p, p) * 9.0 + 0.25) * level;
    col += mix(VIOLET, PALE, 0.6) * flash * (0.06 + 1.1 * max(slope, 0.0) + 0.5 * plates) * 0.50;
    // Blood light runs out along the grooves between strands, bright at its head.
    if (h.pulse > 0.0) {
      let head = w.y - h.vein + (low.a - 0.5) * 0.14;
      let run = exp(-max(-head, 0.0) * 6.0) * smoothstep(0.05, -0.02, head);
      let bend = vec2<f32>(a.r * 0.10, b.a * 0.07);
      let v1 = vein(vec2<f32>(turn * 3.0, lat * 7.0) + bend, vec2<f32>(0.0, 7.0), seed + 0.11, foot);
      let v2 = vein(vec2<f32>(turn * 9.0, lat * 13.0) + bend, vec2<f32>(0.0, 13.0), seed + 0.69, foot);
      let wide = 0.0008 + 0.0010 * run + px * 0.4;
      let line = exp(-v1 / wide) + 0.55 * exp(-v2 / (wide * 0.7)) * exp(-v1 / 0.022);
      let some = smoothstep(0.37, 0.52, low.r + 0.4 * (a.r - 0.36));
      col += BLOOD * run * h.pulse * some * (line * 1.15 + 0.040 * exp(-v1 / 0.012));
      col += vec3<f32>(1.0, 0.30, 0.25) * run * run * h.pulse * some * exp(-v1 / (wide * 0.40)) * 0.8;
    }
    col += vec3<f32>(0.200, 0.135, 0.400) * moon * moon * plates * (0.10 + 1.25 * smoothstep(0.02, 0.30, p.y - p.x * 0.5));
    col += VIOLET * edge * (0.02 + 2.2 * pow(max(low.a - 0.30, 0.0) * 1.7, 2.0) * b.g) * 0.62 * level * level / (1.0 + 60.0 * dot(p, p));
    col += VIOLET * rim * smoothstep(0.38, 0.68, low.a) * (0.08 + max(slope, 0.0)) * (0.16 * level + 0.55 * h.open);
  } else {
    col += mix(VIOLET, PALE, 0.45 * b.g * b.g) * inner * (0.10 + 0.8 * max(slope, 0.0) * b.g) * 0.022 / (dist * dist) * level;
  }
  s.col = col * u.u1.y;
  return s;
}

// The inside -----------------------------------------------------------------------------

fn inside(p: vec2<f32>, h: Heart, px: f32) -> vec4<f32> {
  let rr = dot(p, p);
  let r = BALL * 0.95;
  if (rr > r * r) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }
  let half = sqrt(r * r - rr);
  let level = (1.0 - 0.62 * h.tight + 1.6 * h.open) * u.u1.y;
  let spin = BM_CV_TAU * h.phase;
  var acc = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  let n = 22;
  let dt = 2.0 * half / f32(n);
  let jitter = bm_cv_hash33(vec3<i32>(vec2<i32>(p / px), 5)).x;
  for (var i = 0; i < n; i++) {
    let q = vec3<f32>(p, half - (f32(i) + jitter) * dt);
    let v = q - CORE;
    let d = length(v);
    let sway = vec3<f32>(cos(spin), sin(spin), 0.0) * 0.03;
    let a = tap(q * 1.5 + sway + 0.2, px, 0.67);
    let b = tap(q.yzx * 4.6 + (a.agr - 0.5) * 0.25, px, 0.217);
    let c = tap(q.zxy * 13.0 + 0.4, px, 0.077);
    let gas = smoothstep(0.56, 0.90, b.r * 0.60 + b.b * 0.35 + (a.r - 0.35) * 0.80 + (c.b - 0.6) * 0.45 * u.u1.z);
    let soot = smoothstep(0.42, 0.62, a.g + (b.g - 0.45) * 0.7 + (c.g - 0.45) * 0.25);
    let lamp = 0.0088 / (d * d + 0.0022) * exp(-d * 1.6);
    let ember = smoothstep(0.50, 0.75, a.a) * smoothstep(0.10, 0.22, d);
    let hue = mix(mix(vec3<f32>(0.86, 0.68, 1.0), VIOLET, smoothstep(0.02, 0.13, d)), BLOOD, ember * 0.75);
    acc = bm_cv_step(acc, hue * lamp * level * (0.012 + 5.5 * gas * gas) * (1.0 - 0.80 * ember), 7.0 * gas + 34.0 * soot * smoothstep(0.05, 0.16, d), dt);
  }
  return acc;
}

// Bright threads and sparks hung at three depths, thickest round the core.
fn threads(p: vec2<f32>, h: Heart, px: f32) -> vec3<f32> {
  let r0 = length(p);
  if (r0 > BALL * 0.92) { return vec3<f32>(0.0); }
  var sum = vec3<f32>(0.0);
  for (var k = 0; k < 3; k++) {
    let f = f32(k);
    let turn = (0.10 + 0.05 * f) * sin(BM_CV_TAU * (h.phase + 0.31 * f));
    let q = (p - CORE.xy) * mat2x2<f32>(cos(turn), sin(turn), -sin(turn), cos(turn)) * (1.0 + 0.22 * f);
    let r = length(q);
    let w = tap(vec3<f32>(q * 3.1, 0.2 + 0.3 * f), px, 0.32);
    let m = q + (w.ar - vec2<f32>(0.5, 0.35)) * 0.10;
    let a = tap(vec3<f32>(m * 2.6 + 0.3 * f, 0.55 + 0.21 * f), px, 0.38).a - 0.5;
    let b = tap(vec3<f32>(m.yx * 5.2 + 0.1 * f, 0.15 + 0.27 * f), px, 0.19).a - 0.5;
    let c = tap(vec3<f32>(m * 12.0, 0.4 * f), px, 0.083);
    let wide = 0.011 + px * 3.0;
    let line = exp(-abs(a) / wide) + 0.7 * exp(-abs(b) / (wide * 1.7));
    let lamp = 0.010 / (r * r + 0.004) * smoothstep(BALL * 0.92, BALL * 0.55, r0);
    let torn = smoothstep(0.38, 0.70, c.g + 0.4 * (w.r - 0.4));
    let hue = mix(VIOLET, BLOOD, smoothstep(0.50, 0.66, w.a) * smoothstep(0.05, 0.14, r) * 0.9);
    sum += hue * line * torn * lamp * 1.15;
  }
  let level = 1.0 - 0.55 * h.tight + 1.4 * h.open;
  return (sum * level + stars(p * 1.7 + 3.0, px * 1.7, h.phase) * PALE * 3.0 * exp(-length(p - CORE.xy) * 4.5)) * u.u1.y;
}

fn core(p: vec2<f32>, h: Heart) -> vec3<f32> {
  let q = p - CORE.xy;
  let r = length(q);
  let a = atan2(q.y, q.x) / BM_CV_TAU;
  let swell = 1.0 - 0.45 * h.tight + 0.95 * h.open;
  // Short uneven rays, from noise read round a circle and bent as they leave.
  let bend = a + (textureSampleLevel(noise, tile, vec3<f32>(q * 3.0, h.phase), 0.0).a - 0.5) * 0.10;
  let ray = textureSampleLevel(noise, tile, vec3<f32>(bend * 2.0, r * 1.3, h.phase), 0.0).b * textureSampleLevel(noise, tile, vec3<f32>(bend * 5.0, r * 2.0, -h.phase), 0.0).b;
  let beams = smoothstep(0.42, 0.85, ray) * exp(-r / (0.040 * swell)) * 1.5;
  let heart = exp(-r * r / (0.00013 * swell * swell)) * 9.0 + exp(-r / (0.012 * swell)) * 1.6;
  return (mix(VIOLET, vec3<f32>(0.95, 0.86, 1.0), exp(-r * 28.0)) * (beams + 0.30 * exp(-r / 0.055) * swell) + vec3<f32>(0.96, 0.90, 1.0) * heart) * u.u1.y;
}

// Ink that runs off the ball: strands bent into curls, thick in a few places and absent between.
// The depth of the liquid, below zero where there is none.
fn depth_at(p: vec2<f32>, seed: f32, h: Heart, px: f32) -> f32 {
  let r = length(p);
  let sway = 0.02 * vec2<f32>(sin(BM_CV_TAU * (h.phase + seed)), cos(BM_CV_TAU * (h.phase + seed)));
  let w1 = tap(vec3<f32>(p * 1.25 + sway + seed, seed), 0.0, 0.8);
  let w2 = tap(vec3<f32>(p.yx * 3.1 - sway, seed + 0.4), px * 2.0, 0.32);
  let q = p + (w1.ar - vec2<f32>(0.5, 0.36)) * 0.26 + (w2.ar - vec2<f32>(0.5, 0.36)) * 0.07;
  let l = length(q);
  let turn = atan2(q.y, q.x) / BM_CV_TAU - l * 0.9 + seed;
  // Strands run round the ball and drift outward. Liquid has no fine grain, so it stays smooth.
  let a = tap(vec3<f32>(turn * 2.0 + h.phase, l * 8.0, seed + 0.2), 0.005, 0.125);
  let b = tap(vec3<f32>(turn * 4.0 + h.phase, l * 22.0, seed + 0.6), 0.002, 0.045);
  let lump = smoothstep(0.36, 0.60, tap(vec3<f32>(p * 0.9 + 0.37, seed + 0.13), 0.0, 1.0).a);
  let band = smoothstep(0.215, 0.30, r) * smoothstep(0.49, 0.36, r);
  return a.b * 0.55 + b.b * 0.30 + b.a * 0.16 + 0.46 * lump * band - 1.085 + 0.05 * h.open - 0.5 * (1.0 - smoothstep(0.02, 0.30, lump * band));
}

// Clots inside the ball: smooth drops that hang about the core and merge.
fn clot_at(p: vec2<f32>, h: Heart, px: f32) -> f32 {
  let turn = 0.16 * sin(BM_CV_TAU * h.phase);
  let v = (p - CORE.xy) * mat2x2<f32>(cos(turn), sin(turn), -sin(turn), cos(turn));
  let sway = 0.02 * vec2<f32>(cos(BM_CV_TAU * h.phase), sin(BM_CV_TAU * h.phase));
  let r = length(v);
  let w = tap(vec3<f32>(v * 2.1 + 0.4, 0.27), 0.0, 0.5);
  let f = tap(vec3<f32>(v.yx * 5.5 - sway, 0.44), 0.004, 0.18);
  let q = v + (w.ar - vec2<f32>(0.5, 0.36)) * 0.22 + (f.ar - vec2<f32>(0.5, 0.36)) * 0.07;
  let a = tap(vec3<f32>(q * 1.55 + sway + 0.13, 0.71), 0.010, 0.65);
  let b = tap(vec3<f32>(q.yx * 5.0 + sway, 0.19), 0.005, 0.2);
  // Thin strings join the drops.
  let string = exp(-abs(b.a - 0.5) / 0.035) * smoothstep(-0.30, 0.0, a.a - 0.46);
  let ring = smoothstep(0.050, 0.105, r) * smoothstep(0.30, 0.20, r);
  return (a.a - 0.5) * 1.0 + (b.a - 0.5) * 0.42 + 0.15 * string + 0.16 * ring - 0.205 + 0.03 * h.open - 0.5 * (1.0 - ring);
}

fn wet(p: vec2<f32>, blood: bool, seed: f32, h: Heart, px: f32) -> f32 {
  if (blood) { return clot_at(p, h, px); }
  return depth_at(p, seed, h, px);
}

// rgb and cover of a liquid. Blood is red where it is thin and nearly black where it is deep;
// ink is black throughout with a violet sheen.
fn liquid(p: vec2<f32>, blood: bool, seed: f32, flash: f32, h: Heart, px: f32) -> vec4<f32> {
  let r = length(p);
  if (select(r < 0.19 || r > 0.50, r > 0.31, blood)) { return vec4<f32>(0.0); }
  let d = wet(p, blood, seed, h, px);
  if (d < -0.02) { return vec4<f32>(0.0); }
  let e = 0.0022;
  // A drop is steep at its edge and flat in the middle, so the height is the root of the depth.
  let tall = sqrt(max(d, 0.0) + 0.0015);
  let gx = sqrt(max(wet(p + vec2<f32>(e, 0.0), blood, seed, h, px), 0.0) + 0.0015) - tall;
  let gy = sqrt(max(wet(p + vec2<f32>(0.0, e), blood, seed, h, px), 0.0) + 0.0015) - tall;
  let n = normalize(vec3<f32>(-vec2<f32>(gx, gy) / e * select(0.075, 0.11, blood), 1.0));
  let moon = normalize(vec3<f32>(-0.45, 0.80, 0.55));
  let shine = pow(max(dot(n, normalize(moon + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 90.0);
  let v = CORE.xy - p;
  let to_core = normalize(vec3<f32>(v, 0.06));
  let lit = max(dot(n, to_core), 0.0);
  let glint = pow(max(dot(n, normalize(to_core + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 60.0);
  let level = 1.0 - 0.55 * h.tight + 1.8 * h.open;
  let near = 1.0 / (dot(v, v) * 16.0 + 0.20);
  let through = exp(-max(d, 0.0) * 17.0);
  let cover = smoothstep(-0.004, 0.006 + px * 4.0, d);
  var col = vec3<f32>(0.0025, 0.0022, 0.0036);
  if (blood) {
    col = BLOOD * (0.004 + 0.004 * near + 0.034 * through * near) * (0.4 + 0.6 * level);
    col += BLOOD * lit * lit * near * (0.05 + 0.16 * through) * level * 0.55;
    col += (PALE * glint * near * 0.30 * min(level, 1.4) + vec3<f32>(0.9, 0.8, 0.95) * shine * 0.22);
  } else {
    let edge = through * through;
    col += VIOLET * (edge * 0.012 + lit * lit * near * 0.045) * level + PALE * shine * 0.34;
    col += PALE * flash * (0.05 + edge * 0.30);
    col += BLOOD * edge * h.pulse * smoothstep(0.10, -0.02, abs(r - 0.22 - (h.vein - 0.16) * 0.42)) * 0.10;
  }
  return vec4<f32>(col * u.u1.y, cover);
}

// Lightning ------------------------------------------------------------------------------

// Ends of each stroke, then its start in the loop and how strongly it forks.
const BOLTS = array<array<vec4<f32>, 2>, 9>(
  array<vec4<f32>, 2>(vec4<f32>(0.012, 0.045, 0.205, 0.255), vec4<f32>(0.04, 0.9, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(-0.09, 0.075, -0.235, 0.262), vec4<f32>(0.17, 0.7, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(0.075, 0.000, 0.270, 0.040), vec4<f32>(0.29, 0.8, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(-0.270, -0.105, -0.480, -0.045), vec4<f32>(0.36, 1.0, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(-0.045, -0.125, 0.155, -0.285), vec4<f32>(0.42, 0.7, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(0.155, -0.285, 0.490, -0.370), vec4<f32>(0.50, 1.0, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(0.012, 0.045, 0.205, 0.255), vec4<f32>(0.51, 1.0, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(-0.240, 0.010, -0.330, 0.120), vec4<f32>(0.63, 0.8, 0.0, 0.0)),
  array<vec4<f32>, 2>(vec4<f32>(-0.045, -0.040, -0.190, -0.190), vec4<f32>(0.80, 0.7, 0.0, 0.0)),
);
const BOLT_LEN: f32 = 0.42;

// x: the channel. y: the light round it. z: the light it throws on what it passes.
fn bolts(p: vec2<f32>, h: Heart, px: f32) -> vec3<f32> {
  var out = vec3<f32>(0.0);
  for (var i = 0; i < 9; i++) {
    let k = BOLTS[i];
    let x = fract(h.phase - k[1].x) / BOLT_LEN;
    if (x >= 1.0) { continue; }
    let from_p = k[0].xy;
    let to = k[0].zw - from_p;
    let len = length(to);
    let dir = to / len;
    let q = p - from_p;
    let along = dot(q, dir);
    let side = dot(q, vec2<f32>(-dir.y, dir.x));
    if (abs(side) > 0.13 || along < -0.05 || along > len + 0.05) { continue; }
    let s = along / len;
    // Two returns flicker along slightly different paths.
    let beat = floor(x * 4.0);
    let seed = f32(i) * 0.173 + beat * 0.011;
    let pin = smoothstep(0.0, 0.18, s) * smoothstep(1.0, 0.86, s) + 0.12;
    let wide = textureSampleLevel(noise, tile, vec3<f32>(along * 1.7, seed, 0.4), 0.0).a - 0.5;
    let mid = textureSampleLevel(noise, tile, vec3<f32>(along * 6.0, seed, 0.7), 0.0).a - 0.5;
    let fine = textureSampleLevel(noise, tile, vec3<f32>(along * 21.0, seed, 0.1), 0.0).a - 0.5;
    let path = (wide * 0.12 + mid * 0.050) * pin + fine * 0.017;
    let past = max(max(-along, along - len), 0.0);
    let thin = mix(1.0, 0.45, s);
    let e = bm_cv_strike(x) * 1.3 + 0.55 * (1.0 - x) * smoothstep(0.0, 0.05, x) * (0.75 + 0.25 * sin(x * 90.0));
    let d = length(vec2<f32>(side - path, past));
    let w = max(0.00105 * mix(1.0, 0.22, smoothstep(0.1, 1.0, s)), px * 0.5);
    let faint = min(0.00105 * mix(1.0, 0.22, smoothstep(0.1, 1.0, s)) / (px * 0.5), 1.0);
    out.x += e * thin * faint * exp(-pow(d / w, 1.5));
    out.y += e * thin * (0.15 * exp(-d / 0.005) + 0.045 * exp(-d / 0.024));
    out.z += e * thin * exp(-d / 0.030);
    // Forks leave part way along, wander off and thin to nothing.
    for (var k2 = 0; k2 < 4; k2++) {
      let f = f32(k2);
      let leave = 0.10 + 0.21 * f + 0.12 * fract(f32(i) * 0.618 + f * 0.37);
      let reach = 0.22 + 0.22 * fract(f32(i) * 0.41 + f * 0.73);
      let gone = (s - leave) / reach;
      if (gone < -0.05 || gone > 1.0) { continue; }
      let way = select(-1.0, 1.0, ((i + k2) & 1) == 0);
      let on = max(s - leave, 0.0) * len;
      let kink = textureSampleLevel(noise, tile, vec3<f32>(along * 13.0, seed + 0.31 + f * 0.17, 0.9), 0.0).a - 0.5;
      let branch = path + way * on * (0.45 + 0.30 * fract(f * 0.61)) + kink * 0.035 * smoothstep(0.0, 0.3, gone);
      let fd = abs(side - branch);
      let fw = max(0.0007 * (1.0 - max(gone, 0.0)), px * 0.45);
      out.x += e * 0.85 * k[1].y * (1.0 - max(gone, 0.0)) * exp(-pow(fd / fw, 1.5));
      out.y += e * 0.05 * (1.0 - max(gone, 0.0)) * exp(-fd / 0.004);
    }
  }
  return out;
}

// Rocks ----------------------------------------------------------------------------------

// A tumbling stone cut by nine planes. rgb and cover.
fn rock(p: vec2<f32>, i: i32, h: Heart, px: f32) -> vec4<f32> {
  let a = bm_cv_hash33(vec3<i32>(i, 3, 11));
  let b = bm_cv_hash33(vec3<i32>(i, 8, 29));
  let big = i < 5;
  let size = select(0.004 + 0.009 * a.x * a.x, 0.015 + 0.010 * a.x, big);
  let orbit = select(0.33 + 0.17 * a.y, 0.13 + 0.13 * a.y, big) * (1.0 + 0.16 * h.open);
  let ang = BM_CV_TAU * (a.z + h.phase * select(0.0, 1.0, false)) + 0.10 * sin(BM_CV_TAU * (h.phase + b.x));
  let at = vec2<f32>(cos(ang), sin(ang)) * orbit + 0.008 * vec2<f32>(sin(BM_CV_TAU * (h.phase + b.y)), cos(BM_CV_TAU * (h.phase + b.z)));
  let q = (p - at) / size;
  if (dot(q, q) > 1.9) { return vec4<f32>(0.0); }
  let chip = textureSampleLevel(noise, tile, vec3<f32>(q * 0.30 + a.yz, b.x), 0.0);
  let spin = BM_CV_TAU * (h.phase * select(1.0, -1.0, b.x > 0.5) + b.y);
  let c = cos(spin);
  let s = sin(spin);
  let tilt = normalize(b * 2.0 - 1.0 + vec3<f32>(0.01));
  var near = -1e3;
  var far = 1e3;
  var n = vec3<f32>(0.0, 0.0, 1.0);
  for (var k = 0; k < 9; k++) {
    var m = normalize(bm_cv_hash33(vec3<i32>(i, k, 47)) * 2.0 - 1.0);
    let depth = 0.52 + 0.34 * bm_cv_hash33(vec3<i32>(i, k, 71)).x;
    m = m * c + cross(tilt, m) * s + tilt * dot(tilt, m) * (1.0 - c);
    // Along z, toward us: keep z where dot(m, (q, z)) stays under depth.
    let side = depth + (chip.a - 0.5) * 0.75 - dot(m.xy, q);
    if (abs(m.z) < 1e-3) { if (side < 0.0) { return vec4<f32>(0.0); } continue; }
    let z = side / m.z;
    if (m.z > 0.0) { if (z < far) { far = z; n = m; } } else { near = max(near, z); }
  }
  let ball = 1.30 - dot(q, q);
  if (ball <= 0.0) { return vec4<f32>(0.0); }
  far = min(far, sqrt(ball));
  near = max(near, -sqrt(ball));
  let cover = smoothstep(0.0, 2.0 * px / size, far - near);
  let grit = textureSampleLevel(noise, tile, vec3<f32>(q * 0.55 + a.xy, a.z), bm_cv_lod(px / size * 0.55, 0.25, 128.0));
  let m = normalize(n + (vec3<f32>(grit.g, grit.b - 0.1, 0.5) - 0.5) * 1.9);
  let moon = max(dot(m, normalize(vec3<f32>(-0.45, 0.75, 0.48))), 0.0);
  let glow = max(dot(m, normalize(vec3<f32>(-at, -0.12))), 0.0) / (1.0 + 20.0 * dot(at, at));
  let col = vec3<f32>(0.0040, 0.0040, 0.0045) + vec3<f32>(0.17, 0.15, 0.24) * moon * moon * moon * (0.25 + 0.9 * grit.g) * select(0.18, 0.55, big)
    + VIOLET * glow * (0.25 + 1.8 * h.open) * 0.5;
  return vec4<f32>(col * u.u1.y, cover);
}

fn over(back: vec3<f32>, front: vec3<f32>, cover: f32) -> vec3<f32> { return mix(back, front, cover); }

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let px = 1.0 / u.u0.z;
  let p = vec2<f32>((in.uv.x - 0.5) * u.u0.y / u.u0.z, in.uv.y - 0.5);
  let h = heart_at(fract(u.u0.x * u.u1.x / LOOP_S));
  var col = sky(p, h, px);
  // Loose ink behind, then the far half of the shell, then the light inside.
  let grow = 1.0 + 0.05 * h.open - 0.015 * h.tight;
  let behind = liquid(p * mat2x2<f32>(-0.6, 0.8, -0.8, -0.6), false, 0.23, 0.0, h, px);
  col = over(col, behind.rgb * 0.45, behind.a);
  let back = shell(p, BALL * grow, -1.0, 0.53, -1.0, 0.0, h, px);
  col = over(col, back.col, back.cover);
  let gas = inside(p, h, px);
  let lace = threads(p, h, px);
  col = (col + lace * 0.35) * gas.a + gas.rgb + lace * 0.65 * (0.25 + 0.75 * gas.a);
  let clot = liquid(p, true, 0.0, 0.0, h, px);
  col = over(col, clot.rgb, clot.a * 0.96);
  col += core(p, h);
  let arc = bolts(p, h, px);
  let spark = vec3<f32>(0.84, 0.74, 1.0) * arc.x * 5.0 + VIOLET * arc.y * 1.7;
  col += spark * 0.7;
  // The near half: three shells, each torn wider than the one inside it, then loose ink.
  for (var k = 0; k < 3; k++) {
    let f = f32(k);
    let s = shell(p, BALL * grow * (0.93 + 0.045 * f), 1.0, 0.07 + 0.29 * f, 0.215 + 0.05 * f, arc.z, h, px);
    col = over(col, s.col, s.cover);
  }
  let near = liquid(p, false, 0.61, arc.z, h, px);
  col = over(col, near.rgb, near.a);
  col += spark * 0.75;
  for (var i = 0; i < 26; i++) {
    let s = rock(p, i, h, px);
    col = over(col, s.rgb, s.a);
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
}
