// SPDX-License-Identifier: MIT
// Study 32, Veil Bloom. A black silk veil lies on someone who kneels in a bare room by a window. It
// lifts. Nobody is under it: the moths that sat on the body keep its shape for one breath and leave.
// Then the veil comes down again. The cloth is simulated (cloth_veil.blood). Layers of it are summed,
// not sorted: "sun" holds how much lies in each quarter of the way from the window, "all" the light off
// every layer and "dim" what the layers let through. Twenty-eight
// second loop. SIDE, FRONT, SIDES and BACK come from cloth_veil.blood: points along a side of the
// cloth, and its length from the crown.

struct StageUniforms {
  u0: vec4<f32>, // seconds into the story, width, height, dpr
  u1: vec4<f32>, // turn, intensity, closeness, study_id
  u2: vec4<f32>,
  u3: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> place: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> motion: array<vec4<f32>>; // contact shifts, then normals
@group(0) @binding(3) var clamp_: sampler;
@group(0) @binding(4) var sun_map: texture_2d<f32>;
@group(0) @binding(5) var front_layer: texture_2d<f32>;
@group(0) @binding(6) var all_layers: texture_2d<f32>;
@group(0) @binding(7) var moth_layer: texture_2d<f32>;
@group(0) @binding(8) var dim_layer: texture_2d<f32>;
@group(0) @binding(9) var seats: texture_2d<f32>;

const TO_SUN: vec3<f32> = vec3<f32>(-0.810, 0.580, 0.090); // in the camera's frame: right, up, toward us
const SUN: vec3<f32> = vec3<f32>(9.6, 9.0, 8.1);
const AIR: vec3<f32> = vec3<f32>(0.190, 0.200, 0.212);
const WALL: f32 = -2.5;       // the wall stands this far behind the mourner
const REACH: f32 = 2.4;       // half the width of the sun map
const DEEP: f32 = 1.8;        // half its depth
const WIDE: f32 = 1.28;       // half the height of the picture, at the mourner
const FAR: f32 = 5.0;         // distance of the camera
const EYE_Y: f32 = 0.62;
const CENTRE: vec2<f32> = vec2<f32>(-0.13, 0.40);

// Frames ---------------------------------------------------------------------------------

struct Frame { right: vec3<f32>, up: vec3<f32>, back: vec3<f32> }

fn camera() -> Frame {
  let a = 2.45 + (u.u1.x - 1.0) * 0.5;
  return Frame(vec3<f32>(cos(a), 0.0, -sin(a)), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(sin(a), 0.0, cos(a)));
}
// The room does not turn with the camera's dial: the light keeps its side of the mourner.
fn room_frame() -> Frame { let a = 2.45; return Frame(vec3<f32>(cos(a), 0.0, -sin(a)), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(sin(a), 0.0, cos(a))); }
fn sun_dir() -> vec3<f32> { let f = room_frame(); return normalize(f.right * TO_SUN.x + f.up * TO_SUN.y + f.back * TO_SUN.z); }
fn eye_at(f: Frame) -> vec3<f32> { return vec3<f32>(0.0, EYE_Y, 0.0) + f.back * FAR; }

fn to_screen(p: vec3<f32>) -> vec4<f32> {
  let f = camera();
  let d = p - eye_at(f);
  let w = max(-dot(d, f.back), 0.05);
  let zoom = FAR / (WIDE / u.u1.z);
  let xy = vec2<f32>(dot(d, f.right), d.y) * zoom - CENTRE * w * zoom / FAR;
  return vec4<f32>(xy.x * u.u0.z / u.u0.y, xy.y, (w - 1.0) * 14.0 / 13.0, w);
}
fn ray_at(ndc: vec2<f32>) -> vec3<f32> {
  let f = camera();
  let q = vec2<f32>(ndc.x * u.u0.y / u.u0.z, ndc.y) * WIDE / u.u1.z + CENTRE;
  return normalize(f.right * q.x + f.up * q.y - f.back * FAR);
}

// Light ----------------------------------------------------------------------------------

fn to_sun(p: vec3<f32>) -> vec3<f32> {
  let l = sun_dir();
  let x = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), l));
  let q = p - vec3<f32>(0.0, 1.0, 0.0);
  return vec3<f32>(dot(q, x) / REACH, dot(q, cross(l, x)) / REACH, 0.5 - 0.5 * dot(q, l) / DEEP);
}

// Cloth between a point and the window, over a disc of the given radius.
fn cloth_before(p: vec3<f32>, wide: f32) -> f32 {
  let q = to_sun(p);
  let at = vec2<f32>(q.x, -q.y) * 0.5 + 0.5;
  let k = clamp(q.z, 0.0, 1.0) * 4.0;
  let w = clamp(vec4<f32>(k) - vec4<f32>(0.0, 1.0, 2.0, 3.0), vec4<f32>(0.0), vec4<f32>(1.0));
  var sum = 0.0;
  for (var i = 0; i < 12; i++) {
    let r = sqrt((f32(i) + 0.5) / 12.0) * wide / REACH * 0.5;
    let a = f32(i) * 2.39996;
    sum += exp(-dot(textureSampleLevel(sun_map, clamp_, at + r * vec2<f32>(cos(a), sin(a)), 0.0), w));
  }
  return sum / 12.0;
}

// Light from the window at a point, before anything stands in it. The window is tall, with six panes.
fn window_light(p: vec3<f32>, soft: f32) -> f32 {
  let f = room_frame();
  let l = sun_dir();
  let x = dot(p, f.right);
  let far = (x + 3.0) / -dot(l, f.right);
  let q = p + l * far;
  let at = vec2<f32>(dot(q, f.back) - 0.33, q.y - 2.72);
  let half = vec2<f32>(0.98, 1.45);
  let e = soft + 0.012 * far;
  let inside = smoothstep(vec2<f32>(e), vec2<f32>(-e), abs(at) - half);
  let bar = vec2<f32>(abs(at.x), abs(fract(at.y / 0.967 + 0.5) - 0.5) * 0.967);
  let bars = smoothstep(vec2<f32>(0.030 - e), vec2<f32>(0.030 + e), bar);
  return inside.x * inside.y * mix(1.0, bars.x * bars.y, 0.85);
}

// One candle, low and out of the picture on the right. It burns unevenly but repeats with the story.
const CANDLE: vec3<f32> = vec3<f32>(1.0, 0.50, 0.17);
fn candle_at() -> vec3<f32> { let f = room_frame(); return f.right * 1.55 + f.back * -0.75 + vec3<f32>(0.0, 0.42, 0.0); }
fn candle(p: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
  let d = candle_at() - p;
  let w = BM_TAU / STORY * u.u0.x;
  let burn = 1.0 + 0.07 * sin(w * 37.0) + 0.05 * sin(w * 91.0 + 1.0) + 0.04 * sin(w * 143.0 + 2.0);
  return CANDLE * 0.42 * burn * max(dot(n, normalize(d)) * 0.8 + 0.2, 0.0) / (0.12 + dot(d, d));
}

// What a shiny thing sees in a direction: the window, a pale wall round it, a dark room.
fn seen(d: vec3<f32>) -> vec3<f32> {
  let f = room_frame();
  let q = vec3<f32>(dot(d, f.right), d.y, dot(d, f.back));
  let w = normalize(vec3<f32>(-0.80, 0.42, -0.30));
  let c = dot(q, w);
  return AIR * (0.35 + 0.65 * smoothstep(-0.6, 0.9, -q.x + 0.4 * q.y)) + vec3<f32>(3.1, 3.2, 3.3) * smoothstep(0.70, 0.95, c);
}

// The veil -------------------------------------------------------------------------------

// Distance to the hem in the flat cloth, a little inside the last whole square of the grid.
fn to_hem(q: vec2<f32>) -> f32 {
  let r = max(length(q), 1e-4);
  let f = q.y / r;
  return mix(SIDES, select(BACK, FRONT, f > 0.0), f * f) - 0.022 - r;
}
// Thickness of the cloth, in layers: the hem is folded over twice.
fn layers(q: vec2<f32>) -> f32 { return 1.0 + 1.4 * smoothstep(0.034, 0.028, to_hem(q)); }

struct Cloth {
  @builtin(position) pos: vec4<f32>,
  @location(0) at: vec3<f32>,
  @location(1) n: vec3<f32>,
  @location(2) t: vec3<f32>,
  @location(3) flat_: vec2<f32>,
}

fn corner(vid: u32) -> u32 {
  let quad = vid / 6u;
  let k = vid % 6u;
  let c = quad % (SIDE - 1u);
  let r = quad / (SIDE - 1u);
  let dx = select(0u, 1u, k == 2u || k == 3u || k == 5u);
  let dy = select(0u, 1u, k == 1u || k == 4u || k == 5u);
  return (r + dy) * SIDE + c + dx;
}
fn has_cloth(vid: u32) -> bool {
  let b = vid - vid % 3u;
  return place[corner(b)].w * place[corner(b + 1u)].w * place[corner(b + 2u)].w > 0.0;
}

// Places and normals are smoothed over the nearest points, so that a fold that crosses the grid at a
// slant keeps a smooth edge.
fn cloth_at(vid: u32) -> Cloth {
  let i = corner(vid);
  let c = i32(i % SIDE);
  let r = i32(i / SIDE);
  let last = i32(SIDE) - 1;
  var p = vec4<f32>(0.0);
  var n = vec3<f32>(0.0);
  var t = vec3<f32>(0.0);
  let own = place[i].xyz;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      // Past the hem the opposite neighbour stands in, mirrored, so the edge does not shrink.
      let k = u32(clamp(r + y, 0, last)) * SIDE + u32(clamp(c + x, 0, last));
      let m = u32(clamp(r - y, 0, last)) * SIDE + u32(clamp(c - x, 0, last));
      let w = f32((2 - abs(x)) * (2 - abs(y)));
      var q = place[k];
      if (q.w == 0.0 || place[m].w == 0.0) { q = vec4<f32>(own, 0.0); }
      p += vec4<f32>(q.xyz, 1.0) * w;
      n += motion[SIDE * SIDE + k].xyz * w * q.w;
      t += q.xyz * f32(x);
    }
  }
  var o: Cloth;
  o.at = p.xyz / p.w;
  o.n = n + motion[SIDE * SIDE + i].xyz * 0.01;
  o.t = t;
  o.flat_ = vec2<f32>(f32(c), f32(r)) / f32(last) * (FRONT + BACK) - vec2<f32>((FRONT + BACK) * 0.5, BACK);
  return o;
}

@vertex fn vs_veil(@builtin(vertex_index) vid: u32) -> Cloth {
  var o = cloth_at(vid);
  o.pos = to_screen(o.at);
  if (!has_cloth(vid)) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); }
  return o;
}
@vertex fn vs_veil_sun(@builtin(vertex_index) vid: u32) -> Cloth {
  var o = cloth_at(vid);
  let q = to_sun(o.at);
  o.pos = vec4<f32>(q.xy, clamp(q.z, 0.0, 1.0), 1.0);
  if (!has_cloth(vid)) { o.pos = vec4<f32>(0.0, 0.0, -1.0, 1.0); }
  return o;
}

fn slab(z: f32, thick: f32) -> vec4<f32> {
  let k = clamp(i32(z * 4.0), 0, 3);
  return thick * vec4<f32>(vec4<i32>(k) == vec4<i32>(0, 1, 2, 3));
}
@fragment fn fs_veil_sun(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let c = abs(dot(normalize(in.n), sun_dir()));
  return slab(in.pos.z, 0.95 * layers(in.flat_) / max(c, 0.22));
}

fn hides(q: vec2<f32>, nv: f32) -> f32 { return 0.85 * layers(q) / max(nv, 0.13); }

// Light off one layer, and how much the layer hides. The two threads shine across their length.
fn silk(in: Cloth) -> vec4<f32> {
  let f = camera();
  let v = normalize(eye_at(f) - in.at);
  let l = sun_dir();
  var n = normalize(in.n);
  n = select(-n, n, dot(n, v) > 0.0);
  // A normal turned from the eye is an error of the smoothing: bend it back to the rim.
  n = normalize(n + v * max(0.16 - dot(n, v), 0.0));
  let nv = dot(n, v);
  let nl = dot(n, l);
  let thick = hides(in.flat_, nv);
  let sun = SUN * window_light(in.at, 0.02) * cloth_before(in.at + l * 0.10, 0.012);
  let t = normalize(in.t + vec3<f32>(1e-5, 0.0, 0.0));
  let b = normalize(cross(n, t));
  var col = vec3<f32>(0.0);
  if (nl > 0.0) {
    let shine = bm_silk_sheen_brdf(n, v, l, t, 0.34) + 0.7 * bm_silk_sheen_brdf(n, v, l, b, 0.42);
    col += sun * (0.004 * nl + 0.030 * min(shine, 2.8));
  } else {
    // Lit from behind: the light that gets through a thin place.
    col += sun * vec3<f32>(0.0060, 0.0058, 0.0058) * -nl;
  }
  let r = reflect(-v, n);
  col += candle(in.at, n) * 0.02 + CANDLE * 0.35 * pow(max(dot(r, normalize(candle_at() - in.at)), 0.0), 14.0) * 0.05;
  col += seen(r) * (0.022 + 0.34 * pow(1.0 - nv, 4.0)) * 0.6;
  col += AIR * 0.02 * (0.5 + 0.5 * n.y);
  return vec4<f32>(col, thick);
}

@fragment fn fs_front(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let s = silk(in);
  let a = 1.0 - exp(-s.a);
  return vec4<f32>(s.rgb * a, a);
}
@fragment fn fs_all(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let s = silk(in);
  return vec4<f32>(s.rgb * (1.0 - exp(-s.a)), 0.0);
}
@fragment fn fs_dim(in: Cloth) -> @location(0) vec4<f32> {
  if (to_hem(in.flat_) < 0.0) { discard; }
  let nv = abs(dot(normalize(in.n), normalize(eye_at(camera()) - in.at)));
  return vec4<f32>(0.0, 0.0, 0.0, 1.0 - exp(-hides(in.flat_, nv)));
}

// Moths ----------------------------------------------------------------------------------

struct Seat { at: vec3<f32>, n: vec3<f32>, h: vec4<f32> }

// study_32_seats.wgsl chose a limb and a place on it for each moth.
fn seat(id: u32, t: f32) -> Seat {
  let own = textureLoad(seats, vec2<u32>(id, 0u), 0);
  let s = on_limb(i32(own.x + 0.5), own.y, own.z, t);
  return Seat(s[0], s[1], vec4<f32>(hash4(id, 91u).xyz, own.w));
}

struct Moth {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) at: vec3<f32>,
  @location(2) n: vec3<f32>,
  @location(3) @interpolate(flat) h: vec4<f32>,
}

fn story() -> f32 { return u.u0.x; }

// Three quads: a wing on each side, then the body. uv.x runs from the body to the tip.
fn moth_at(vid: u32, id: u32) -> Moth {
  let t = story();
  let s = seat(id, t);
  let quad = vid / 6u;
  let k = vid % 6u;
  let c = vec2<f32>(select(0.0, 1.0, k == 1u || k == 2u || k == 4u), select(0.0, 1.0, k == 2u || k == 4u || k == 5u));
  var o: Moth;
  o.h = s.h;
  // Seconds since this one let go. The last leave as the next round begins.
  let late = select(t, t + STORY, t < 8.0) - LEAVE;
  let age = late - 0.9 * s.h.x - 0.7 * (1.0 - s.at.y);
  var size = 0.019 + 0.015 * s.h.y * s.h.y;
  if (late > 0.0) { size *= 1.0 - smoothstep(3.0, 4.0, age); }
  else { size *= smoothstep(10.0 + 4.0 * s.h.z, 13.0 + 4.0 * s.h.z, t); }
  if (s.h.w < 0.5) { size = 0.0; }
  // Heads point up and a little to one side.
  var fwd = vec3<f32>(0.0, 1.0, 0.0) + (hash4(id, 5u).xyz - 0.5) * 1.5;
  var n = s.n;
  var at = s.at;
  // At rest the wings lie low. In the one breath they are seen they open together, from the head down.
  let wave = breath(t - 0.35 * (1.0 - s.at.y)) * smoothstep(21.5, 22.5, t) * smoothstep(26.6, 25.8, t);
  var lift = 0.20 + 0.25 * s.h.z + 0.55 * wave;
  if (age > 0.0) {
    let room = room_frame();
    let to = normalize(s.n * 0.8 + room.right * (-0.5 + 0.5 * (s.h.y - 0.5)) + vec3<f32>(0.0, 0.75, 0.0) + (hash4(id, 7u).xyz - 0.5) * 0.9);
    let go = age * age / (age + 0.55);
    let turn_ = age * (2.2 + 2.0 * s.h.z) + s.h.x * BM_TAU;
    at += to * go * (0.55 + 0.5 * s.h.y) + vec3<f32>(cos(turn_), 0.6 * sin(turn_ * 1.7), sin(turn_)) * 0.10 * smoothstep(0.0, 1.0, age);
    n = normalize(mix(n, normalize(vec3<f32>(sin(turn_), 1.2, cos(turn_))), smoothstep(0.0, 0.4, age)));
    fwd = mix(fwd, to + vec3<f32>(-sin(turn_), 0.0, cos(turn_)) * 0.5, smoothstep(0.0, 0.4, age));
    lift = mix(lift, 0.15 + 0.95 * sin(BM_TAU * (age * (8.0 + 3.0 * s.h.y) + s.h.z)), smoothstep(0.0, 0.15, age));
  }
  fwd = normalize(fwd - n * dot(fwd, n) + vec3<f32>(1e-4, 0.0, 0.0));
  let side = cross(fwd, n);
  var p = vec3<f32>(0.0);
  if (quad < 2u) {
    let m = f32(quad) * 2.0 - 1.0;
    let out = side * m * cos(lift) + n * sin(lift);
    p = out * c.x * size * 1.25 + fwd * (c.y * 1.9 - 1.15) * size;
    o.n = normalize(n * cos(lift) - side * m * sin(lift));
    o.uv = c;
  } else {
    p = side * (c.x - 0.5) * size * 0.34 + fwd * (c.y * 1.25 - 0.70) * size + n * size * 0.12;
    o.n = n;
    o.uv = vec2<f32>(c.x + 2.0, c.y);
  }
  o.at = at + p;
  return o;
}

// The outline of a wing or the body: above 0 inside.
fn moth_shape(uv: vec2<f32>) -> f32 {
  if (uv.x > 1.5) { let q = vec2<f32>(uv.x - 2.5, (uv.y - 0.5) * 0.9); return 0.45 - length(q / vec2<f32>(0.9 - 0.5 * abs(uv.y - 0.62), 1.0)); }
  // The fore wing sweeps back from the shoulder; the hind wing is round and under it.
  let fore = min(0.62 + 0.36 * sqrt(uv.x) - uv.y, uv.y - (0.36 + 0.30 * uv.x * uv.x)) + 0.02 - 0.5 * max(uv.x - 0.93, 0.0);
  let hind = 0.36 - length((uv - vec2<f32>(0.30, 0.34)) * vec2<f32>(0.85, 1.0));
  return max(fore, hind);
}

@vertex fn vs_moth(@builtin(vertex_index) vid: u32, @builtin(instance_index) id: u32) -> Moth {
  var o = moth_at(vid, id);
  o.pos = to_screen(o.at);
  return o;
}
@vertex fn vs_moth_sun(@builtin(vertex_index) vid: u32, @builtin(instance_index) id: u32) -> Moth {
  var o = moth_at(vid, id);
  let q = to_sun(o.at);
  o.pos = vec4<f32>(q.xy, clamp(q.z, 0.0, 1.0), 1.0);
  return o;
}
@fragment fn fs_moth_sun(in: Moth) -> @location(0) vec4<f32> {
  if (moth_shape(in.uv) < 0.0) { discard; }
  return slab(in.pos.z, 1.6);
}
@fragment fn fs_moth(in: Moth) -> @location(0) vec4<f32> {
  if (moth_shape(in.uv) < 0.0) { discard; }
  let l = sun_dir();
  let f = camera();
  let v = normalize(eye_at(f) - in.at);
  var n = normalize(in.n);
  n = select(-n, n, dot(n, v) > 0.0);
  let nl = dot(n, l);
  var c = mix(vec3<f32>(0.30, 0.275, 0.245), vec3<f32>(0.42, 0.40, 0.37), in.h.x);
  if (in.uv.x < 1.5) {
    // Bands, a pale edge and a dark dot.
    let band = sin((in.uv.y - 0.35 * in.uv.x) * 26.0 + in.h.y * 9.0) * sin(in.uv.x * 9.0);
    c *= 0.86 + 0.20 * band;
    c *= 1.0 - 0.55 * smoothstep(0.075, 0.045, length(in.uv - vec2<f32>(0.55, 0.62)));
    c *= mix(0.62, 1.12, smoothstep(0.0, 0.10, moth_shape(in.uv)));
  } else { c *= 0.62; }
  let sun = SUN * window_light(in.at, 0.02) * cloth_before(in.at + l * 0.05, 0.010);
  let through = max(nl, 0.0) + 0.28 * max(-nl, 0.0);
  let col = c * (sun * through * 0.32 + AIR * (0.8 + 0.5 * n.y) + candle(in.at, n));
  return vec4<f32>(col, 1.0);
}

// The room -------------------------------------------------------------------------------

struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
@vertex fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  let xy = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));
  return VsOut(vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0), xy);
}

// Colour of the wall or the floor, and the distance to it.
fn room(o: vec3<f32>, d: vec3<f32>) -> vec4<f32> {
  let f = room_frame();
  let floor_ = -o.y / min(d.y, -1e-4);
  let wall = (WALL - dot(o, f.back)) / min(dot(d, f.back), -1e-4);
  let l = sun_dir();
  if (wall < floor_) {
    let p = o + d * wall;
    let q = vec2<f32>(dot(p, f.right), p.y);
    let stain = bm_fbm4(q * vec2<f32>(1.3, 0.8) + 3.0);
    let brush = bm_vnoise(q * vec2<f32>(70.0, 9.0) + 40.0 * stain);
    let c = vec3<f32>(0.34, 0.325, 0.305) * (0.72 + 0.42 * stain + 0.05 * brush);
    let near = exp(-max(q.x + 1.7, 0.0) * 0.85) * (0.35 + 0.65 * exp(-pow((q.y - 1.7) / 1.9, 2.0)));
    let sun = SUN * window_light(p, 0.03) * cloth_before(p, 0.05) * max(dot(f.back, l), 0.0);
    let low = mix(0.62, 1.0, smoothstep(0.0, 0.7, q.y));
    let skirt = 1.0 - 0.45 * smoothstep(0.012, 0.0, abs(q.y - 0.16)) - 0.25 * smoothstep(0.03, 0.0, q.y);
    return vec4<f32>(c * (AIR * 0.22 + vec3<f32>(1.80, 1.86, 1.92) * near) * low * skirt + c * sun * 0.3 + c * candle(p, f.back), wall);
  }
  let p = o + d * floor_;
  let q = vec2<f32>(dot(p, f.right), dot(p, f.back));
  let board = floor(q.x / 0.17);
  let own = bm_hash21(vec2<f32>(board, 3.0));
  let grain = bm_vnoise(vec2<f32>(q.x * 60.0, q.y * 2.4 + own * 50.0));
  let gap = smoothstep(0.004, 0.0015, abs(fract(q.x / 0.17 + 0.5) - 0.5) * 0.17);
  let c = vec3<f32>(0.175, 0.165, 0.152) * (0.80 + 0.28 * own + 0.18 * grain) * (1.0 - 0.7 * gap);
  let sun = SUN * window_light(p, 0.02) * cloth_before(p, 0.030) * l.y;
  let near = exp(-max(q.x + 1.6, 0.0) * 0.55);
  // Contact shade under the body, whether or not one is there.
  let shade_ = 1.0 - 0.40 * exp(-dot(p.xz, p.xz) * 5.0);
  let r = reflect(d, vec3<f32>(0.0, 1.0, 0.0));
  let gloss = 0.05 + 0.45 * pow(1.0 - max(-d.y, 0.0), 5.0);
  return vec4<f32>(c * (sun * 0.42 + (AIR * 0.6 + 0.80 * near) * shade_ + candle(p, vec3<f32>(0.0, 1.0, 0.0))) + seen(r) * gloss * 0.10 * (0.5 + 0.8 * grain), floor_);
}

@fragment fn fs_room(in: VsOut) -> @location(0) vec4<f32> {
  let f = camera();
  let o = eye_at(f);
  let d = ray_at(in.uv * 2.0 - 1.0);
  let at = vec2<f32>(in.uv.x, 1.0 - in.uv.y);
  let ground = room(o, d);
  var col = ground.rgb;
  let front = textureSampleLevel(front_layer, clamp_, at, 0.0);
  let all = textureSampleLevel(all_layers, clamp_, at, 0.0);
  let moth = textureSampleLevel(moth_layer, clamp_, at, 0.0);
  let past = textureSampleLevel(dim_layer, clamp_, at, 0.0).r;
  // Moths sit inside the veil, with about half of it in front of them.
  col = col * past * (1.0 - moth.a) + moth.rgb * sqrt(past);
  col += front.rgb + max(all.rgb - front.rgb, vec3<f32>(0.0)) * (1.0 - front.a) * 0.6;
  // Light hangs in the air of the room, and dust in the light.
  var haze = 0.0;
  let jitter = bm_hash21(in.pos.xy);
  for (var i = 0; i < 14; i++) {
    let p = o + d * mix(2.6, min(ground.a, 8.0), (f32(i) + jitter) / 14.0);
    haze += window_light(p, 0.05) * cloth_before(p, 0.02);
  }
  col += vec3<f32>(0.88, 0.93, 1.0) * haze / 14.0 * 0.045;
  // Dust, in five sheets across the room. Each sheet drifts by whole cells in one round.
  for (var i = 0; i < 5; i++) {
    let deep = 3.4 + 0.7 * f32(i);
    let p = o + d * deep;
    let cell = 0.115;
    let q = vec2<f32>(dot(p, f.right), p.y) / cell + vec2<f32>(3.0, -2.0 - f32(i % 2)) * u.u0.x / STORY + f32(i) * 17.3;
    let id = floor(q);
    let h = bm_hash22(id + f32(i) * 3.1);
    let r = length(q - id - 0.2 - 0.6 * h) * cell;
    let speck = smoothstep(0.0030, 0.0008, r) * step(0.82, bm_hash21(id + 7.7 + f32(i)));
    if (speck > 0.0 && deep < ground.a) { col += speck * vec3<f32>(0.75, 0.74, 0.70) * window_light(p, 0.05) * past * (1.0 - moth.a) * (0.15 + 0.5 * h.x); }
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)) * u.u1.y, 1.0);
}
