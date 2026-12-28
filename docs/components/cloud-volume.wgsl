// SPDX-License-Identifier: MIT
// Lit cloud volumes: tiling noise, density shaping, self-shadowing, scattering and
// in-cloud light. Generated from bm_volumetrics (cloud_volume.blood); edit it there.
//
// Every name starts with bm_cv_. Nothing here declares a binding: the noise texture and
// its sampler are passed in, so the same text works in a page, in Metal and in a test.

const BM_CV_TAU: f32 = 6.28318530718;

// Noise ---------------------------------------------------------------------------------

// Three independent values in 0..1 from a lattice point.
fn bm_cv_hash33(p: vec3<i32>) -> vec3<f32> {
  var v = vec3<u32>(bitcast<u32>(p.x), bitcast<u32>(p.y), bitcast<u32>(p.z)) * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v = v ^ (v >> vec3<u32>(16u));
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return vec3<f32>(v >> vec3<u32>(8u)) / 16777216.0;
}

fn bm_cv_wrap(p: vec3<i32>, n: i32) -> vec3<i32> {
  return ((p % vec3<i32>(n)) + vec3<i32>(n)) % vec3<i32>(n);
}

// Gradient noise that repeats every n cells, about -1..1.
fn bm_cv_gradient(p: vec3<f32>, n: i32, seed: i32) -> f32 {
  let base = vec3<i32>(floor(p));
  let f = fract(p);
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var c: array<f32, 8>;
  for (var i = 0; i < 8; i++) {
    let o = vec3<i32>(i & 1, (i >> 1u) & 1, (i >> 2u) & 1);
    let g = bm_cv_hash33(bm_cv_wrap(base + o, n) + vec3<i32>(seed)) * 2.0 - 1.0;
    c[i] = dot(g, f - vec3<f32>(o));
  }
  let x0 = mix(mix(c[0], c[1], w.x), mix(c[2], c[3], w.x), w.y);
  let x1 = mix(mix(c[4], c[5], w.x), mix(c[6], c[7], w.x), w.y);
  return mix(x0, x1, w.z) * 1.35;
}

// One minus the distance to the nearest feature point, repeating every n cells.
// Round domes with sharp creases between them: the unit of a cumulus surface.
fn bm_cv_billow(p: vec3<f32>, n: i32, seed: i32) -> f32 {
  let base = vec3<i32>(floor(p));
  let f = fract(p);
  var best = 8.0;
  for (var z = -1; z <= 1; z++) {
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        let o = vec3<i32>(x, y, z);
        let d = vec3<f32>(o) + bm_cv_hash33(bm_cv_wrap(base + o, n) + vec3<i32>(seed)) - f;
        best = min(best, dot(d, d));
      }
    }
  }
  return 1.0 - clamp(sqrt(best), 0.0, 1.0);
}

fn bm_cv_remap(x: f32, a: f32, b: f32, c: f32, d: f32) -> f32 {
  return c + (d - c) * clamp((x - a) / max(b - a, 1.0e-5), 0.0, 1.0);
}

// The baked texel for a point in the unit cube. Every channel tiles.
//   r  body: broad gradient noise swollen by domes
//   g  billow: domes on domes, four octaves
//   b  wisp: folded gradient noise, thin torn sheets
//   a  drift: smooth and low, for warps and coverage
fn bm_cv_noise_texel(u: vec3<f32>) -> vec4<f32> {
  let g4 = bm_cv_gradient(u * 4.0, 4, 11);
  let g8 = bm_cv_gradient(u * 8.0, 8, 23);
  let g16 = bm_cv_gradient(u * 16.0, 16, 37);
  let g32 = bm_cv_gradient(u * 32.0, 32, 41);
  let w4 = bm_cv_billow(u * 4.0, 4, 53);
  let w8 = bm_cv_billow(u * 8.0, 8, 67);
  let w16 = bm_cv_billow(u * 16.0, 16, 71);
  let w32 = bm_cv_billow(u * 32.0, 32, 83);
  let grad = clamp(0.5 + 0.5 * (g4 * 0.62 + g8 * 0.28 + g16 * 0.14), 0.0, 1.0);
  let domes = w4 * 0.62 + w8 * 0.26 + w16 * 0.12;
  let body = bm_cv_remap(grad, domes * 0.55 - 0.12, 1.0, 0.0, 1.0);
  let billow = w4 * 0.52 + w8 * 0.26 + w16 * 0.14 + w32 * 0.08;
  let wisp = 1.0 - clamp(abs(g8) * 1.1 + abs(g16) * 0.6 + abs(g32) * 0.35, 0.0, 1.0);
  let drift = clamp(0.5 + 0.55 * (g4 + g8 * 0.35), 0.0, 1.0);
  return vec4<f32>(body, billow, wisp, drift);
}

// Sampling ------------------------------------------------------------------------------

// Mip level at which one texel of an n-texel tile covers the given footprint.
fn bm_cv_lod(footprint: f32, tile: f32, n: f32) -> f32 {
  return max(log2(max(footprint, 1.0e-6) * n / max(tile, 1.0e-6)), 0.0);
}

// Turn about y by the 3-4-5 angle. A shift of 5k tiles along z stays a whole number of
// tiles after the turn, so two layers can move together, loop, and never line up.
fn bm_cv_turn345(p: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(0.8 * p.x + 0.6 * p.z, p.y, 0.8 * p.z - 0.6 * p.x);
}

// Spiral coordinates. x is constant along an arm and y runs along it, both in turns, both
// whole over one trip round the axis when multiplied by an integer. pitch is the wind:
// larger is tighter. Cells keep their shape at every radius when y uses pitch times as
// many repeats as x.
fn bm_cv_spiral(p: vec2<f32>, pitch: f32) -> vec2<f32> {
  let l = log(max(length(p), 1.0e-5));
  let a = atan2(p.y, p.x);
  return vec2<f32>(a + pitch * l, a - l / pitch) / BM_CV_TAU;
}

// Shaping -------------------------------------------------------------------------------

// Density of a surface at signed distance d (negative inside) with an edge of the given
// width. The noise belongs in d: the edge then stays as crisp as the noise is.
fn bm_cv_shell(d: f32, edge: f32) -> f32 {
  let x = clamp(0.5 - d / max(edge, 1.0e-5), 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

// Erode a soft field 0..1 by detail 0..1; thin parts go first.
fn bm_cv_erode(field: f32, detail: f32, amount: f32) -> f32 {
  return bm_cv_remap(field, (1.0 - detail) * amount * (1.0 - field * 0.65), 1.0, 0.0, 1.0);
}

// Light ---------------------------------------------------------------------------------

fn bm_cv_phase(mu: f32, g: f32) -> f32 {
  let g2 = g * g;
  let d = max(1.0 + g2 - 2.0 * g * mu, 1.0e-4);
  return (1.0 - g2) / (12.5663706 * d * sqrt(d));
}

// Light reaching a sample behind optical depth tau, seen at angle cosine mu. Four orders:
// each later order keeps the fraction fill of the energy, sees less depth and scatters more
// evenly, which is what stops a deep cloud going black. A fill near 0.5 is a daylight
// cumulus; near 0.1 leaves only the lit rims. The result is 1 for even light and no cloud.
fn bm_cv_scatter(tau: f32, mu: f32, g: f32, fill: f32) -> f32 {
  var sum = 0.0;
  var e = 1.0;
  var k = 1.0;
  var gg = g;
  for (var i = 0; i < 4; i++) {
    sum += e * exp(-tau * k) * (0.75 * bm_cv_phase(mu, gg) + 0.25 * bm_cv_phase(mu, -0.3 * gg));
    e *= fill;
    k *= 0.38;
    gg *= 0.5;
  }
  return sum * 12.5663706 / (1.0 + fill * (1.0 + fill * (1.0 + fill)));
}

// Add one step to (rgb, transmittance), integrating the light exactly over the step so
// the result does not depend on the step length when density is constant.
fn bm_cv_step(acc: vec4<f32>, light: vec3<f32>, sigma: f32, dt: f32) -> vec4<f32> {
  let t = exp(-max(sigma, 0.0) * dt);
  return vec4<f32>(acc.rgb + acc.a * (1.0 - t) * light, acc.a * t);
}

// Light from a source inside the cloud at distance d: it diffuses, so it falls as a
// screened point source with the given reach.
fn bm_cv_glow(d: f32, reach: f32) -> f32 {
  let x = d / max(reach, 1.0e-5);
  return exp(-x) / (1.0 + 8.0 * x * x);
}

// Brightness of a lightning stroke at time x after it starts, in units of its length:
// a hard first stroke, two weaker returns, then a short afterglow. Zero outside 0..1.
fn bm_cv_strike(x: f32) -> f32 {
  if (x <= 0.0 || x >= 1.0) { return 0.0; }
  let a = exp(-x * 16.0);
  let b = 0.7 * step(0.22, x) * exp(-(x - 0.22) * 20.0);
  let c = 0.45 * step(0.42, x) * exp(-(x - 0.42) * 9.0);
  return (a + b + c) * min(x * 60.0, 1.0) * (1.0 - x);
}

// The lit edge of one dome, 0..1. away and up are the slopes of the signed distance along
// the view and upwards: the edge glows where the surface turns away from us and faces up.
fn bm_cv_lip(away: f32, up: f32) -> f32 {
  let turn = clamp(0.85 + away * 2.0, 0.0, 1.0);
  return turn * turn * smoothstep(-0.05, 0.60, up);
}