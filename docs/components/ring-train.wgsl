// SPDX-License-Identifier: MIT
// Ring trains and engraving for wheels that turn inside wheels.
// Generated from bm_sdf3d (ring_train.blood); edit it there.
//
// Every name starts with bm_rt_. Nothing here declares a binding.

const BM_RT_TAU: f32 = 6.28318530718;

// Turning -------------------------------------------------------------------------------

// Progress of the whole train through one loop, 0 to 1. It moves from the end of the hold to
// the start of the next, eased in, and arrives with some speed left: push, in trips per loop.
// The train then runs past and swings back within the time settle. Multiply by a whole number
// of turns for each ring and the loop closes, with every ring lined up during the hold.
fn bm_rt_trip(phase: f32, hold: vec2<f32>, push: f32, settle: f32) -> f32 {
  let span = 1.0 - hold.y + hold.x;
  let since = fract(phase - hold.y);
  if (since < span) {
    let x = since / span;
    return x * x * (3.0 - 2.0 * x) + push * span * (x * x * x - x * x);
  }
  let t = (since - span) / max(settle, 1.0e-5);
  if (t >= 1.0) { return 1.0; }
  // One and a quarter swings, losing speed; the first moment matches the arrival.
  let rate = BM_RT_TAU * 1.25;
  return 1.0 + push * settle / rate * sin(rate * t) * exp(-3.0 * t) * (1.0 - t * t);
}

// Angle in radians for a whole number of turns. Dropping whole turns first keeps it exact at
// both ends of the loop.
fn bm_rt_angle(turns: f32, trip: f32) -> f32 {
  let a = turns * trip;
  return (a - round(a)) * BM_RT_TAU;
}

// Tumble by an angle about an axis in the plane of the ring, at the given heading in turns.
// Multiply a point on the right (p * frame) to bring it into the ring's own space.
fn bm_rt_tumble(angle: f32, heading: f32) -> mat3x3<f32> {
  let h = heading * BM_RT_TAU;
  let n = vec2<f32>(cos(h), sin(h));
  let c = cos(angle);
  let s = sin(angle);
  let o = 1.0 - c;
  return mat3x3<f32>(
    vec3<f32>(n.x * n.x * o + c, n.x * n.y * o, -n.y * s),
    vec3<f32>(n.x * n.y * o, n.y * n.y * o + c, n.x * s),
    vec3<f32>(n.y * s, -n.x * s, c));
}

// Place on a ring that lies in the xy plane: x is the distance along the rim from the middle
// of the nearest division, y the distance across the face, z the height above it, and w the
// number of the division, 0 up to count.
fn bm_rt_place(q: vec3<f32>, radius: f32, count: f32, spin: f32) -> vec4<f32> {
  let cell = (atan2(q.y, q.x) / BM_RT_TAU + spin) * count;
  let id = floor(cell);
  return vec4<f32>((cell - id - 0.5) * BM_RT_TAU * radius / count, length(q.xy) - radius, q.z, id - count * floor(id / count));
}

// Engraving -----------------------------------------------------------------------------
// Cuts are measured in distance along and across the rim, so they keep their size on every
// ring. Each function gives the distance to the nearest cut.

// Depth of a cut, 1 on the line: width is half the line and soft the width of its edge.
fn bm_rt_cut(d: f32, width: f32, soft: f32) -> f32 {
  return 1.0 - clamp((d - width) / max(soft, 1.0e-6), 0.0, 1.0);
}

fn bm_rt_stroke(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let d = b - a;
  return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 1.0e-6), 0.0, 1.0));
}

// An invented sign in a cell from -0.5 to 0.5: a stem, two strokes between points of a three
// by three grid, and sometimes a ring. h and g are random values from 0 to 1.
fn bm_rt_sign(p: vec2<f32>, h: vec3<f32>, g: vec3<f32>) -> f32 {
  let a = (floor(h.xy * 2.99) - 1.0) * vec2<f32>(0.26, 0.34);
  let b = (floor(vec2<f32>(h.z, g.x) * 2.99) - 1.0) * vec2<f32>(0.26, 0.34);
  let c = vec2<f32>(select(-0.26, 0.26, g.y > 0.5), select(-0.34, 0.34, g.z > 0.5));
  var d = bm_rt_stroke(p, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, 0.36));
  d = min(d, min(bm_rt_stroke(p, a, b), bm_rt_stroke(p, b, c)));
  if (g.y > 0.6) { d = min(d, abs(length(p - a * 0.6) - 0.11)); }
  return d;
}

// A tally of 1 to 5: upright strokes a pitch apart about the middle, and the fifth across the other four.
fn bm_rt_tally(p: vec2<f32>, count: f32, pitch: f32, tall: f32) -> f32 {
  let n = min(count, 4.0); let first = -0.5 * (n - 1.0) * pitch;
  let i = clamp(round((p.x - first) / pitch), 0.0, n - 1.0);
  var d = length(vec2<f32>(p.x - first - i * pitch, max(abs(p.y) - tall * 0.5, 0.0)));
  if (count > 4.5) { d = min(d, bm_rt_stroke(p, vec2<f32>(-2.1 * pitch, -tall * 0.36), vec2<f32>(2.1 * pitch, tall * 0.36))); }
  return d;
}

// A maker's stamp of radius r: a ring, a bar across its upper part and a dot below.
fn bm_rt_stamp(p: vec2<f32>, r: f32) -> f32 {
  let bar = bm_rt_stroke(p, vec2<f32>(-0.55 * r, 0.22 * r), vec2<f32>(0.55 * r, 0.22 * r));
  return min(min(abs(length(p) - r), bar), max(length(p + vec2<f32>(0.0, 0.34 * r)) - 0.10 * r, 0.0));
}

// Rays about a point: distance to the nearest of count lines.
fn bm_rt_rays(p: vec2<f32>, count: f32) -> f32 {
  let a = atan2(p.y, p.x) / BM_RT_TAU * count;
  return abs(fract(a) - 0.5) * BM_RT_TAU / count * length(p);
}

// Overlapping scales of the given size, each row shifted by half a scale.
fn bm_rt_scales(p: vec2<f32>, size: f32) -> f32 {
  let row = p.y / size;
  let x = fract(p.x / size + 0.5 * floor(row)) - 0.5;
  return abs(length(vec2<f32>(x, fract(row))) - 0.62) * size;
}

// Even marks along a line, one every step.
fn bm_rt_ticks(x: f32, pitch: f32) -> f32 {
  return abs(fract(x / pitch) - 0.5) * pitch;
}