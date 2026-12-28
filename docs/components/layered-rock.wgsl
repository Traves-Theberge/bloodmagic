// SPDX-License-Identifier: MIT
// Layered rock: beds, worn steps, beds that bend round an opening, and slits along the joints.
// Generated from bm_terrain_erosion (layered_rock.blood); edit it there.
//
// Every name starts with bm_lr_. Nothing here declares a binding.

// Two values from 0 to 1 for a whole number and a seed.
fn bm_lr_hash(i: i32, seed: i32) -> vec2<f32> {
  var v = vec2<u32>(bitcast<u32>(i), bitcast<u32>(seed)) * 1664525u + 1013904223u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v = v ^ (v >> vec2<u32>(16u));
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v = v ^ (v >> vec2<u32>(16u));
  return vec2<f32>(v >> vec2<u32>(8u)) / 16777216.0;
}

// The bed at height y, where a bed is one unit thick on average and 0.4 to 1.6 in fact.
// x is how far it stands out, 0 at each joint and up to 1; edge is the height over which it
// turns in to the joint. y is the distance to the nearest joint, z the number of the bed and
// w a second value from 0 to 1 for its colour.
fn bm_lr_beds(y: f32, seed: i32, edge: f32) -> vec4<f32> {
  let i = i32(floor(y));
  var id = i;
  var lo = f32(i) + 0.6 * bm_lr_hash(i, seed).x;
  var hi = lo;
  if (y < lo) {
    id = i - 1;
    lo = f32(id) + 0.6 * bm_lr_hash(id, seed).x;
  } else {
    hi = f32(i + 1) + 0.6 * bm_lr_hash(i + 1, seed).x;
  }
  let own = bm_lr_hash(id, seed + 17);
  let to = min(y - lo, hi - y);
  return vec4<f32>(own.x * smoothstep(0.0, max(edge, 1.0e-5), to), to, f32(id), own.y);
}

// How far one bed stands out, 0 to 1. It is broken along run into blocks about two units long,
// and turns in between them.
fn bm_lr_stand(id: i32, seed: i32, run: f32) -> f32 {
  let own = bm_lr_hash(id, seed + 17);
  let k = run * 0.5 + own.y * 7.0;
  let f = fract(k);
  let whole = smoothstep(0.0, 0.142857, min(f, 1.0 - f));
  return 0.60 * own.x + 0.40 * bm_lr_hash(i32(floor(k)), id * 31 + seed).x * whole;
}

// Distance to a wall of beds with square ledges. air is the distance from the plain wall, y the
// height and run the distance along it; thick is the usual height of a bed, depth how far the
// furthest stands out and worn the radius of its edges.
fn bm_lr_ledge(air: f32, y: f32, run: f32, thick: f32, depth: f32, worn: f32, seed: i32) -> f32 {
  let h = y / thick;
  let i = i32(floor(h));
  var id = i;
  var lo = f32(i) + 0.6 * bm_lr_hash(i, seed).x;
  var hi = lo;
  if (h < lo) {
    id = i - 1;
    lo = f32(id) + 0.6 * bm_lr_hash(id, seed).x;
  } else {
    hi = f32(i + 1) + 0.6 * bm_lr_hash(i + 1, seed).x;
  }
  let up = (hi - h) * thick;
  let down = (h - lo) * thick;
  let a = air - depth * bm_lr_stand(id, seed, run / thick) + worn;
  let b = max(air - depth * bm_lr_stand(id + 1, seed, run / thick) + worn, 0.0);
  let c = max(air - depth * bm_lr_stand(id - 1, seed, run / thick) + worn, 0.0);
  let v = worn - min(up, down);
  let own = length(max(vec2<f32>(a, v), vec2<f32>(0.0))) + min(max(a, v), 0.0);
  let near = min(own, min(length(vec2<f32>(b, up + worn)), length(vec2<f32>(c, down + worn)))) - worn;
  // The bed after the next is not looked at, and is at least this far away.
  return min(near, min(up, down) + 0.4 * thick);
}

// A slope worn into level steps one unit high. rise is the part of each step that climbs.
fn bm_lr_steps(h: f32, rise: f32) -> f32 {
  let x = clamp((fract(h) - 1.0 + rise) / max(rise, 1.0e-5), 0.0, 1.0);
  return floor(h) + x * x * (3.0 - 2.0 * x);
}

// Beds that bend round an opening between lower (0 or less) and upper (0 or more). x is the
// height the bed has far from the opening, y the distance above or below the opening, negative
// inside it. The beds keep their order, and the bend fades over reach.
fn bm_lr_bend(y: f32, lower: f32, upper: f32, reach: f32) -> vec2<f32> {
  if (y > upper) { return vec2<f32>(y - upper * exp((upper - y) / reach), y - upper); }
  if (y < lower) { return vec2<f32>(y - lower * exp((y - lower) / reach), lower - y); }
  return vec2<f32>(0.0, -min(upper - y, y - lower));
}

// How much of a slit covers a point: line is the distance from its middle, half its half
// height there, and soft the width of a pixel. A slit with no height covers nothing.
fn bm_lr_slit(line: f32, half: f32, soft: f32) -> f32 {
  let s = max(soft, 1.0e-5);
  return clamp((half - line) / s + 0.5, 0.0, 1.0) * clamp(2.0 * half / s, 0.0, 1.0);
}