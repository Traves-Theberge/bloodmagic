// SPDX-License-Identifier: MIT
// Study 42, Ring Altar. Four heavy rings hang in one another over a stone. One star of seven points,
// drawn in a single line, is cut in the stone and in the rings. Blood lies in the stone. It is drawn up
// a thread at a time to the same place on the metal while the rings come round. When they lie in one
// plane the line is whole. It holds, then all of it falls back as rain. Twenty-six second loop.
// Layers: "shade" is depth seen from the light, "mirror" the scene upside down for wet places, "air"
// the light in the dust, before and behind the rings.

struct StageUniforms {
  u0: vec4<f32>, // seconds, width, height, dpr
  u1: vec4<f32>, // turn, intensity, closeness, study_id
  u2: vec4<f32>,
  u3: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var clamp_: sampler;
@group(0) @binding(2) var shade_map: texture_2d<f32>;
@group(0) @binding(3) var mirror_layer: texture_2d<f32>;
@group(0) @binding(4) var air_layer: texture_2d<f32>;

const TAU: f32 = 6.28318530718;
const LOOP: f32 = 26.0;
const HOLD: vec2<f32> = vec2<f32>(16.4, 19.9);   // the rings lie in one plane
const FALL: f32 = 19.5;                          // the blood lets go
const DRAW: vec2<f32> = vec2<f32>(3.6, 11.4);    // the first and the last thread start
const RISE: f32 = 2.3;                           // a thread's way up
const GRAVITY: f32 = 3.4;                        // slower than the real thing

const HUB: vec3<f32> = vec3<f32>(0.0, 1.36, 0.0);
const STAR: f32 = 0.955;                         // reach of the star on the metal
const STONE: f32 = 1.27;                         // how much larger it is on the stone
const THICK: f32 = 0.046;                        // half a ring's thickness
const CHORDS: f32 = 7.0;
const STRINGS: f32 = 14.0;                       // threads to a line of the star
const CUT: f32 = 0.0145;                         // half a channel's width
const EYE_Y: f32 = 0.93;
const FAR: f32 = 3.05;
const WIDE: f32 = 0.72;
const LIFT: f32 = 0.115;
const LAMP: vec3<f32> = vec3<f32>(-0.40, 0.86, 0.30);
const COLD: vec3<f32> = vec3<f32>(4.3, 4.75, 5.2);
const WARM: vec3<f32> = vec3<f32>(1.0, 0.47, 0.15);
const REACH: f32 = 2.1;                          // half the width of the shade map

fn now() -> f32 { return u.u0.x - LOOP * floor(u.u0.x / LOOP); }
fn soft(a: f32, b: f32, x: f32) -> f32 { return smoothstep(a, b, x); }
fn hash1(n: f32) -> f32 { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
fn turn2(p: vec2<f32>, a: f32) -> vec2<f32> { let c = cos(a); let s = sin(a); return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y); }

// Camera ---------------------------------------------------------------------------------

struct Frame { right: vec3<f32>, back: vec3<f32> }
fn camera() -> Frame { let a = 0.17 + (u.u1.x - 1.0) * 0.6; return Frame(vec3<f32>(cos(a), 0.0, -sin(a)), vec3<f32>(sin(a), 0.0, cos(a))); }
fn eye_at() -> vec3<f32> { return vec3<f32>(0.0, EYE_Y, 0.0) + camera().back * FAR; }
fn to_screen(p: vec3<f32>) -> vec4<f32> {
  let f = camera(); let d = p - eye_at();
  let w = max(-dot(d, f.back), 0.02);
  let zoom = u.u1.z / WIDE;
  let xy = (vec2<f32>(dot(d, f.right), d.y) - vec2<f32>(0.0, LIFT) * w) * zoom;
  return vec4<f32>(xy.x * u.u0.z / u.u0.y, xy.y, (w - 0.3) * 30.0 / 29.7, w);
}
fn ray_at(ndc: vec2<f32>) -> vec3<f32> {
  let f = camera(); let q = vec2<f32>(ndc.x * u.u0.y / u.u0.z, ndc.y) * WIDE / u.u1.z + vec2<f32>(0.0, LIFT);
  return normalize(f.right * q.x + vec3<f32>(0.0, q.y, 0.0) - f.back);
}

// The machine ----------------------------------------------------------------------------

// Inner and outer edge of a ring, from the outside in.
fn band(k: i32) -> vec2<f32> { return array<vec2<f32>, 4>(vec2<f32>(0.860, 1.050), vec2<f32>(0.645, 0.830), vec2<f32>(0.430, 0.615), vec2<f32>(0.150, 0.400))[k]; }
// Each ring turns on two pins in the one around it. Heading of the pins, in turns, and turns in a loop.
fn pins(k: i32) -> vec2<f32> { return array<vec2<f32>, 4>(vec2<f32>(0.0, 0.0), vec2<f32>(0.0, 1.0), vec2<f32>(0.21, -1.0), vec2<f32>(0.40, 2.0))[k]; }
fn train() -> f32 { return bm_rt_trip(now() / LOOP, HOLD / LOOP, 0.35, 0.05); }
// From a ring's own space, where its face looks along z, to the world.
fn pose(k: i32) -> mat3x3<f32> {
  var m = mat3x3<f32>(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 0.0, 1.0));
  let trip = train();
  for (var j = 1; j <= k; j++) { let p = pins(j); m = m * bm_rt_tumble(bm_rt_angle(p.y, trip), p.x); }
  return m;
}
fn ring_of(r: f32) -> i32 { return select(select(select(3, 2, r > 0.415), 1, r > 0.63), 0, r > 0.845); }

// The star -------------------------------------------------------------------------------

fn corner(i: f32) -> vec2<f32> { let a = TAU * (0.25 + i / 7.0); return vec2<f32>(cos(a), sin(a)); }
fn on_line(c: f32, s: f32) -> vec2<f32> { return mix(corner(c), corner(c + 3.0), s); }
struct Near { d: f32, s: f32, c: f32, side: f32 }
// The nearest line: how far, how far along it from 0 to 1, and which.
fn star(p: vec2<f32>) -> Near {
  var o = Near(9.0, 0.0, 0.0, 0.0);
  for (var i = 0; i < 7; i++) {
    let a = corner(f32(i)); let b = corner(f32(i) + 3.0) - a; let q = p - a;
    let s = clamp(dot(q, b) / dot(b, b), 0.0, 1.0); let e = q - b * s; let d = length(e);
    if (d < o.d) { o = Near(d, s, f32(i), sign(b.x * q.y - b.y * q.x)); }
  }
  return o;
}

// Threads --------------------------------------------------------------------------------

struct Thread { s: f32, starts: f32, meets: f32, leaves: f32, done: f32, h: f32, at: vec2<f32> }
fn thread(c: f32, i: f32) -> Thread {
  let h = hash1(c * 31.0 + i * 7.3); let s = (i + 0.5) / STRINGS; let at = on_line(c, s);
  // The outer ring stands still and is served first.
  let rank = clamp((1.0 - length(at)) * 1.05 * 0.72 + 0.28 * h, 0.0, 1.0);
  let a = mix(DRAW.x, DRAW.y, rank); let b = a + RISE;
  let e = max(b + 0.8, mix(11.6, 14.2, hash1(h * 91.0)));
  return Thread(s, a, b, e, e + 1.9, h, at);
}
// How much of a channel is full beside a place on a line: spreads from where a thread meets it.
fn filled(c: f32, s: f32) -> f32 {
  let t = now(); let i = clamp(floor(s * STRINGS), 0.0, STRINGS - 1.0); let far = abs(s * STRINGS - i - 0.5) * 2.0;
  let k = thread(c, i);
  let up = soft(0.0, 0.10, soft(k.meets, k.meets + 1.6, t) * 1.1 - far * 0.98);
  return up * (1.0 - soft(0.0, 0.22, t - FALL - 0.45 * hash1(k.h * 17.0) - 0.05 * far));
}
// What is left in the stone: it sinks as threads are drawn, and comes back from the line of the rain.
fn lying(p: vec2<f32>, c: f32, s: f32) -> f32 {
  let t = now(); let i = clamp(floor(s * STRINGS), 0.0, STRINGS - 1.0); let k = thread(c, i);
  let drawn = 0.30 * soft(DRAW.x, 13.0, t) + 0.70 * soft(k.starts + 1.0, k.leaves + 0.9, t);
  let back = soft(0.0, 0.5, (t - FALL - 0.95) * 0.95 - abs(p.y));
  return max(1.0 - drawn, back * soft(FALL, FALL + 1.0, t));
}

fn stone_at(p: vec2<f32>) -> vec3<f32> { return vec3<f32>(p.x * STAR * STONE, 0.004, p.y * STAR * STONE); }
fn metal_at(p: vec2<f32>) -> vec3<f32> { let q = p * STAR; return HUB + pose(ring_of(length(q))) * vec3<f32>(q, THICK * 0.9); }

// Light ----------------------------------------------------------------------------------

fn lamp() -> vec3<f32> { return normalize(LAMP); }
fn to_lamp(p: vec3<f32>) -> vec3<f32> {
  let l = lamp(); let x = normalize(cross(vec3<f32>(0.0, 0.0, 1.0), l)); let q = p - vec3<f32>(0.0, 1.0, 0.0);
  return vec3<f32>(dot(q, x), dot(q, cross(l, x)), dot(q, l)) / REACH;
}
fn lamp_uv(q: vec3<f32>) -> vec2<f32> { return vec2<f32>(0.5 + 0.5 * q.x, 0.5 - 0.5 * q.y); }
// Share of the lamp seen from a place. The edge of a shadow is as wide as the way to what casts it.
fn lit(p: vec3<f32>, n: vec3<f32>, px: vec2<f32>) -> f32 {
  let q = to_lamp(p + n * 0.012); let uv = lamp_uv(q);
  let a = TAU * fract(52.9829189 * fract(dot(px, vec2<f32>(0.06711056, 0.00583715))));
  var way = 0.0; var many = 0.0;
  for (var i = 0; i < 5; i++) { let e = a + f32(i) * 2.4; let z = textureSampleLevel(shade_map, clamp_, uv + vec2<f32>(cos(e), sin(e)) * 0.004 * sqrt(f32(i) + 0.5), 0.0).x; if (z > q.z + 0.012) { way += z - q.z; many += 1.0; } }
  if (many < 0.5) { return 1.0; }
  let r = clamp(way / many * 0.030, 0.0009, 0.012); var s = 0.0;
  for (var i = 0; i < 9; i++) { let e = a + f32(i) * 2.399963; let z = textureSampleLevel(shade_map, clamp_, uv + vec2<f32>(cos(e), sin(e)) * r * sqrt((f32(i) + 0.5) / 9.0), 0.0).x; s += 1.0 - smoothstep(0.006, 0.016, z - q.z); }
  return s / 9.0;
}

const CANDLES: i32 = 6;
// Where a candle stands, and its height.
fn candle(i: i32) -> vec4<f32> {
  return array<vec4<f32>, 6>(vec4<f32>(-1.22, 0.0, -0.62, 0.20), vec4<f32>(-1.06, 0.0, -0.86, 0.11), vec4<f32>(-1.40, 0.0, -0.50, 0.075),
    vec4<f32>(1.16, 0.0, -0.84, 0.15), vec4<f32>(1.34, 0.0, -0.52, 0.085), vec4<f32>(0.60, 0.0, 1.10, 0.058))[i];
}
fn burn(i: i32) -> f32 { let t = now() * TAU / LOOP; let k = f32(i) * 1.7; return 0.86 + 0.09 * sin(t * 41.0 + k) + 0.07 * sin(t * 67.0 + k * 2.3); }
fn flame_at(i: i32) -> vec3<f32> { let c = candle(i); return vec3<f32>(c.x, c.w + 0.055, c.z); }

// What a mirror sees in a direction: the high window, the vault, the candles low down.
fn chapel(d: vec3<f32>, rough: f32) -> vec3<f32> {
  let m = dot(d, lamp()); let w = 0.030 + rough * 0.55;
  var c = COLD * 1.5 * soft(1.0 - w, 1.0 - w * 0.35, m) / (1.0 + 14.0 * rough);
  c += vec3<f32>(0.050, 0.060, 0.074) * (0.35 + 0.65 * soft(-0.2, 0.9, d.y)) + COLD * 0.020 * pow(max(m, 0.0), 3.0);
  let low = exp(-pow((d.y + 0.05) / (0.16 + rough * 0.4), 2.0));
  return c + WARM * 0.14 * low * (soft(0.35, 0.95, abs(d.x)));
}
fn ggx(nh: f32, r: f32) -> f32 { let a = r * r; let k = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14159 * k * k); }
fn fresnel(f0: vec3<f32>, x: f32) -> vec3<f32> { return f0 + (1.0 - f0) * pow(clamp(1.0 - x, 0.0, 1.0), 5.0); }
fn glint(n: vec3<f32>, v: vec3<f32>, l: vec3<f32>, f0: vec3<f32>, r: f32) -> vec3<f32> {
  let h = normalize(v + l); let nl = max(dot(n, l), 0.0); let nv = max(dot(n, v), 0.05);
  let k = r * r * 0.5; let g = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  return fresnel(f0, dot(v, h)) * min(ggx(max(dot(n, h), 0.0), r) * g * 0.25, 30.0) * nl;
}
// A surface under the lamp, the candles and the dark: colour, mirror colour, roughness, closed-in share.
fn surface(p: vec3<f32>, n: vec3<f32>, v: vec3<f32>, base: vec3<f32>, f0: vec3<f32>, r: f32, open: f32, sun: f32) -> vec3<f32> {
  let l = lamp();
  var c = (base * max(dot(n, l), 0.0) * 0.318 + glint(n, v, l, f0, r)) * COLD * sun;
  for (var i = 0; i < CANDLES; i++) {
    let e = flame_at(i) - p; let q = dot(e, e); let w = e / sqrt(q);
    c += (base * (0.25 + 0.75 * max(dot(n, w), 0.0)) * 0.318 + glint(n, v, w, f0, max(r, 0.22))) * WARM * 0.62 * burn(i) / (q + 0.03) * open;
  }
  c += base * vec3<f32>(0.040, 0.048, 0.060) * (0.6 + 0.4 * n.y) * open;
  return c + chapel(reflect(-v, n), r) * fresnel(f0, max(dot(n, v), 0.0)) * open * mix(1.0, sun, 0.35);
}
// Blood is dark. Only a thin edge lets the red through, and all the light in it is a reflection.
fn blood(p: vec3<f32>, n: vec3<f32>, v: vec3<f32>, thin: f32, open: f32, sun: f32) -> vec3<f32> {
  let body = mix(vec3<f32>(0.0105, 0.0002, 0.0003), vec3<f32>(0.200, 0.0038, 0.0030), thin);
  let l = lamp();
  let through = body * (0.35 + 0.65 * max(dot(n, l) * 0.6 + 0.4, 0.0)) * COLD * 0.30 * (0.25 + 0.75 * sun);
  return through + surface(p, n, v, body * 0.5, vec3<f32>(0.050), 0.10, open, sun);
}

// Rings ----------------------------------------------------------------------------------

struct Solid {
  @builtin(position) at: vec4<f32>,
  @location(0) world: vec3<f32>,
  @location(1) own: vec3<f32>,
  @location(2) n: vec3<f32>,
  @location(3) @interpolate(flat) id: i32,
}
const AROUND: u32 = 220u;
// Eight edges round the section of a ring: faces, sides and the bevels between them.
fn ring_vertex(vid: u32, k: i32) -> Solid {
  let cell = vid / 6u; let side = i32(cell % 8u); let step_ = cell / 8u; let v = vid % 6u;
  let far = select(0u, 1u, v == 1u || v == 2u || v == 4u); let next = select(0, 1, v == 2u || v == 4u || v == 5u);
  let b = band(k); let mid = (b.x + b.y) * 0.5; let h = (b.y - b.x) * 0.5; let e = 0.011;
  let q = (side + next) % 8;
  let corners = array<vec2<f32>, 8>(vec2<f32>(-h + e, THICK), vec2<f32>(h - e, THICK), vec2<f32>(h, THICK - e), vec2<f32>(h, -THICK + e),
    vec2<f32>(h - e, -THICK), vec2<f32>(-h + e, -THICK), vec2<f32>(-h, -THICK + e), vec2<f32>(-h, THICK - e));
  let ways = array<vec2<f32>, 8>(vec2<f32>(0.0, 1.0), vec2<f32>(0.7071, 0.7071), vec2<f32>(1.0, 0.0), vec2<f32>(0.7071, -0.7071),
    vec2<f32>(0.0, -1.0), vec2<f32>(-0.7071, -0.7071), vec2<f32>(-1.0, 0.0), vec2<f32>(-0.7071, 0.7071));
  let a = TAU * f32(step_ + far) / f32(AROUND); let out = vec3<f32>(cos(a), sin(a), 0.0);
  let c = corners[q]; let w = ways[side]; let m = pose(k);
  var o: Solid;
  o.own = out * (mid + c.x) + vec3<f32>(0.0, 0.0, c.y);
  o.n = m * (out * w.x + vec3<f32>(0.0, 0.0, w.y)); o.world = HUB + m * o.own; o.id = k; o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_ring(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return ring_vertex(v, i32(i)); }
fn flipped(s: Solid) -> Solid { var o = s; o.at = to_screen(s.world * vec3<f32>(1.0, -1.0, 1.0)); return o; }
@vertex fn vs_ring_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return flipped(ring_vertex(v, i32(i))); }
struct Dark { @builtin(position) at: vec4<f32>, @location(0) z: f32 }
fn darkened(p: vec3<f32>) -> Dark { let q = to_lamp(p); return Dark(vec4<f32>(q.xy, 0.5 - 0.45 * q.z, 1.0), q.z); }
@vertex fn vs_ring_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { return darkened(ring_vertex(v, i32(i)).world); }
@fragment fn fs_shade(in: Dark) -> @location(0) vec4<f32> { return vec4<f32>(in.z, 0.0, 0.0, 1.0); }

// Height of the worked face, in metres: x with the channel, y how much is engraved line.
fn worked(p: vec2<f32>, k: i32, fine: f32) -> vec2<f32> {
  let b = band(k); let r = length(p); let wide = b.y - b.x; let a = atan2(p.y, p.x);
  let edge = min(r - b.x, b.y - r);
  var h = 0.0055 * (1.0 - soft(0.016, 0.021, edge));
  let line = star(p / STAR); let d = line.d * STAR;
  // A raised lip on both sides of the channel, then the cut itself.
  h += 0.0040 * (1.0 - soft(CUT + 0.007, CUT + 0.011, d));
  let clear = soft(CUT + 0.012, CUT + 0.018, d);
  var cut = 0.0;
  // A band of signs, and a scale along both edges.
  let count = array<f32, 4>(84.0, 60.0, 44.0, 24.0)[k];
  let mid = select(b.x + wide * 0.5, b.x + wide * 0.62, k == 3);
  let q = bm_rt_place(vec3<f32>(p, 0.0), mid, count, 0.0); let size = TAU * mid / count;
  let hh = vec3<f32>(hash1(q.w + f32(k) * 71.0), hash1(q.w * 1.7 + 9.0 + f32(k)), hash1(q.w * 2.3 + 19.0));
  let sign_ = bm_rt_sign(vec2<f32>(q.x, q.y * 0.86) / size, hh, fract(hh.yzx * 7.31)) * size;
  cut = max(cut, bm_rt_cut(sign_, 0.0011, fine));
  let lane = abs(q.y) - size * 0.62;
  cut = max(cut, bm_rt_cut(abs(lane), 0.0009, fine));
  let marks = count * 3.0; let m = abs(fract(a / TAU * marks) - 0.5) * TAU / marks * r;
  let tall = select(0.010, 0.017, fract((floor(a / TAU * marks) + 0.5) / 6.0) < 0.17);
  cut = max(cut, bm_rt_cut(m, 0.0009, fine) * (1.0 - soft(tall, tall + 0.002, edge - 0.024)) * step(0.024, edge));
  h -= 0.0020 * cut * clear;
  h -= 0.0160 * (1.0 - soft(CUT - 0.004, CUT, d));
  return vec2<f32>(h, cut * clear);
}
fn grime(p: vec3<f32>) -> f32 { return bm_vnoise3(p * 7.0) * 0.5 + bm_vnoise3(p * 19.0) * 0.3 + bm_vnoise3(p * 53.0) * 0.2; }

fn ring_colour(in: Solid, eye: vec3<f32>) -> vec3<f32> {
  let v = normalize(eye - in.world); var n = normalize(in.n); let k = in.id; let m = pose(k);
  let r = length(in.own.xy); let b = band(k);
  let face = soft(0.9, 0.99, abs(dot(normalize(transpose(m) * n), vec3<f32>(0.0, 0.0, 1.0))));
  let px = length(eye - in.world) * 2.0 * WIDE / (u.u0.z * u.u1.z);
  let sun = lit(in.world, n, in.at.xy);
  let g = grime(in.own + f32(k) * 3.1);
  // Iron, with a tarnished silver face on every other ring and silver at the worn edges.
  let edge = min(r - b.x, b.y - r);
  var silver = select(0.06, 0.62, k == 1 || k == 3);
  var open = 1.0; var red = vec3<f32>(0.0); var wet = 0.0; var cut = 0.0;
  if (face > 0.5) {
    let e = max(px * 0.7, 0.0008); let fine = max(px * 1.1, 0.0010); let p = in.own.xy;
    let h0 = worked(p, k, fine); let hx = worked(p + vec2<f32>(e, 0.0), k, fine).x; let hy = worked(p + vec2<f32>(0.0, e), k, fine).x;
    let rough_ = (bm_vnoise3(in.own * 90.0) - 0.5) * 0.10;
    let s = sign(in.own.z); let slope = vec3<f32>(-(hx - h0.x) / e + rough_, -(hy - h0.x) / e + rough_ * 0.6, 0.0);
    n = normalize(n + m * slope * 0.9 * vec3<f32>(1.0, 1.0, s)); cut = h0.y;
    let line = star(p / STAR); let d = line.d * STAR;
    let full = filled(line.c, line.s);
    let deep = 1.0 - soft(CUT - 0.003, CUT + 0.001, d);
    open = 1.0 - 0.75 * deep - 0.55 * cut - 0.30 * soft(0.030, 0.018, edge) * soft(0.012, 0.020, edge);
    // The blood stands a little proud of its channel.
    let w = CUT * (0.50 + 0.52 * full) * (1.0 + 0.16 * sin(line.s * 47.0 + line.c * 2.0) + 0.10 * sin(line.s * 121.0 + line.c)); wet = full * (1.0 - soft(w - max(px, 0.0008), w + max(px, 0.0008), d));
    if (wet > 0.0) {
      let c0 = corner(line.c); let along = normalize(corner(line.c + 3.0) - c0); let across = vec2<f32>(-along.y, along.x) * line.side;
      let x = clamp(d / w, 0.0, 1.0); let wave = 0.10 * sin(line.s * 60.0 - now() * TAU * 2.0 * 26.0 / LOOP * 0.5 + line.c);
      let bn = normalize(m * vec3<f32>(across * x * 0.85 + along * wave * (1.0 - x), s * sqrt(max(1.0 - 0.72 * x * x, 0.05))));
      red = blood(in.world, bn, v, 0.05 + 0.75 * x * x * x * x, 1.0, sun);
    }
    // Where it ran before, the metal keeps a stain.
    silver *= 1.0 - 0.6 * soft(0.030, 0.012, d);
  } else {
    // Hammered sides with a groove round the middle.
    let a = atan2(in.own.y, in.own.x) * r; let q = vec3<f32>(a * 26.0, in.own.z * 60.0, f32(k) * 5.0);
    let dent = vec2<f32>(bm_vnoise3(q + vec3<f32>(0.4, 0.0, 0.0)) - bm_vnoise3(q - vec3<f32>(0.4, 0.0, 0.0)), bm_vnoise3(q + vec3<f32>(0.0, 0.4, 0.0)) - bm_vnoise3(q - vec3<f32>(0.0, 0.4, 0.0)));
    let z = abs(in.own.z); let lip = soft(0.010, 0.013, z) - soft(0.013, 0.016, z); cut = 1.0 - soft(0.008, 0.012, z);
    n = normalize(n + m * vec3<f32>(vec2<f32>(-in.own.y, in.own.x) / r * dent.x * 0.22, dent.y * 0.22 + lip * 0.5 * sign(in.own.z))); open = 0.9 - 0.5 * cut;
  }
  silver = clamp(silver + 0.5 * soft(0.010, 0.0, edge) - 0.55 * soft(0.45, 0.72, g), 0.04, 1.0);
  let soot = soft(0.30, 0.70, g + 0.12 * (1.0 - in.world.y * 0.4));
  let rust = soft(0.50, 0.66, bm_vnoise3(in.own * 5.0 + 20.0) * 0.6 + bm_vnoise3(in.own * 37.0) * 0.4) * (1.0 - silver);
  let f0 = mix(mix(vec3<f32>(0.125, 0.120, 0.115), vec3<f32>(0.085, 0.045, 0.026), rust), vec3<f32>(0.60, 0.575, 0.52), silver) * (1.0 - 0.72 * soot) * (1.0 - 0.7 * cut);
  let rough = mix(0.44, 0.27, silver) + 0.26 * soot + 0.10 * cut + 0.16 * rust;
  let c = surface(in.world, n, v, mix(vec3<f32>(0.022, 0.020, 0.019), vec3<f32>(0.060, 0.024, 0.011), rust) * (1.0 - 0.5 * soot), f0, rough, max(open, 0.08), sun);
  return mix(c, red, wet);
}
fn dust_at(at: vec2<f32>) -> vec2<f32> {
  var o = vec2<f32>(0.0);
  for (var i = 0; i < 9; i++) { let e = vec2<f32>(f32(i % 3), f32(i / 3)) - 1.0; o += textureSampleLevel(air_layer, clamp_, (at + e * 3.6) / u.u0.yz, 0.0).xy; }
  return o / 9.0;
}
fn haze(c: vec3<f32>, p: vec3<f32>) -> vec3<f32> { let d = max(length(p - eye_at()) - 2.6, 0.0); return mix(vec3<f32>(0.0065, 0.0076, 0.0088), c, exp(-d * 0.16)); }
fn down(e: vec3<f32>) -> vec3<f32> { return e * vec3<f32>(1.0, -1.0, 1.0); }
@fragment fn fs_ring(in: Solid) -> @location(0) vec4<f32> { return vec4<f32>(haze(ring_colour(in, eye_at()), in.world) * u.u1.y, 1.0); }
@fragment fn fs_ring_down(in: Solid) -> @location(0) vec4<f32> { return vec4<f32>(ring_colour(in, down(eye_at())), 1.0); }

// Pins, chains and candles: things turned on a lathe, or bent round ----------------------------

fn quad(v: u32) -> vec2<f32> { let k = v % 6u; return vec2<f32>(select(0.0, 1.0, k == 1u || k == 2u || k == 4u), select(0.0, 1.0, k == 2u || k == 4u || k == 5u)); }
// A pin between two rings, with a collar on each. Six of them.
fn pin_vertex(v: u32, i: u32) -> Solid {
  let cell = v / 6u; let c = quad(v); let k = i32(i / 2u) + 1; let s = 1.0 - 2.0 * f32(i % 2u);
  let q = vec2<f32>((f32(cell % 16u) + c.x) / 16.0 * TAU, f32(cell / 16u) + c.y);
  let along = array<f32, 10>(-0.062, -0.062, -0.022, -0.022, -0.012, 0.012, 0.022, 0.022, 0.062, 0.062); let wide = array<f32, 10>(0.0, 0.030, 0.034, 0.020, 0.018, 0.018, 0.020, 0.034, 0.030, 0.0);
  let j = u32(q.y); let x = along[j]; let r = wide[j] * 1.55;
  let head = pins(k).x * TAU; let axis = vec3<f32>(cos(head) * s, sin(head) * s, 0.0); let up = vec3<f32>(-axis.y, axis.x, 0.0);
  let mid = (band(k - 1).x + band(k).y) * 0.5; let m = pose(k - 1); let way = up * cos(q.x) + vec3<f32>(0.0, 0.0, sin(q.x));
  let j0 = max(j, 1u) - 1u; let j1 = min(j + 1u, 9u); let tilt = -(wide[j1] - wide[j0]) * 1.55 / max(along[j1] - along[j0], 0.004);
  var o: Solid; o.own = vec3<f32>(x, r, q.x); o.world = HUB + m * (axis * (mid + x) + way * r); o.n = m * normalize(way + axis * clamp(tilt, -2.0, 2.0)); o.id = 0; o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_pin(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return pin_vertex(v, i); }
@vertex fn vs_pin_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return flipped(pin_vertex(v, i)); }
@vertex fn vs_pin_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { return darkened(pin_vertex(v, i).world); }

const LINK: f32 = 0.088;
// Two chains. Links lie crosswise in turn, and the first holds the outer ring.
fn link_vertex(v: u32, i: u32) -> Solid {
  let cell = v / 6u; let c = quad(v); let a = (f32(cell % 20u) + c.x) / 20.0 * TAU; let b = (f32(cell / 20u) + c.y) / 7.0 * TAU;
  let s = 1.0 - 2.0 * f32(i % 2u); let j = f32(i / 2u); let foot = vec3<f32>(s * 0.44, sqrt(1.0 - 0.44 * 0.44) * 1.0 + 0.01, 0.0);
  let long = 0.024 * clamp(sin(a) * 3.0, -1.0, 1.0);
  let mid = vec3<f32>(cos(a) * 0.024, sin(a) * 0.026 + long, 0.0); let out = normalize(vec3<f32>(cos(a), sin(a), 0.0));
  var q = mid + (out * cos(b) + vec3<f32>(0.0, 0.0, sin(b))) * 0.0095; var n = out * cos(b) + vec3<f32>(0.0, 0.0, sin(b));
  let turn_ = select(0.12, 1.5708 + 0.10, i32(j) % 2 == 0) + 0.2 * (hash1(j + s) - 0.5);
  let r = turn2(q.xz, turn_); let rn = turn2(n.xz, turn_); q = vec3<f32>(r.x, q.y, r.y); n = vec3<f32>(rn.x, n.y, rn.y);
  var o: Solid; o.own = q + vec3<f32>(j, s, 0.0); o.world = HUB + foot + q + vec3<f32>(s * j * 0.006, j * LINK * 0.93, 0.0); o.n = n; o.id = 1; o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_link(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return link_vertex(v, i); }
@vertex fn vs_link_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { return darkened(link_vertex(v, i).world); }
fn iron_colour(in: Solid, eye: vec3<f32>) -> vec3<f32> {
  let v = normalize(eye - in.world); let g = grime(in.own * 3.0 + in.world * 0.2 * f32(in.id));
  let n = normalize(normalize(in.n) + (vec3<f32>(bm_vnoise3(in.own * 160.0), bm_vnoise3(in.own * 160.0 + 9.0), g) - 0.5) * 0.22);
  return surface(in.world, n, v, vec3<f32>(0.026, 0.023, 0.021), mix(vec3<f32>(0.30, 0.29, 0.275), vec3<f32>(0.10, 0.085, 0.075), soft(0.35, 0.65, g)), 0.40 + 0.2 * g, 0.9, lit(in.world, normalize(in.n), in.at.xy));
}
@fragment fn fs_iron(in: Solid) -> @location(0) vec4<f32> { return vec4<f32>(haze(iron_colour(in, eye_at()), in.world) * u.u1.y, 1.0); }
@fragment fn fs_iron_down(in: Solid) -> @location(0) vec4<f32> { return vec4<f32>(iron_colour(in, down(eye_at())), 1.0); }

// A burnt-down candle: a sunk top with a raised rim, runs of wax, and a skirt where they set.
fn wax_vertex(v: u32, i: u32) -> Solid {
  let cell = v / 6u; let c = quad(v); let a = (f32(cell % 40u) + c.x) / 40.0 * TAU; let y = (f32(cell / 40u) + c.y) / 20.0; let k = candle(i32(i)); let seed = f32(i) * 11.0;
  let run = bm_vnoise(vec2<f32>(cos(a) * 2.2 + seed, sin(a) * 2.2)) ; let fine = bm_vnoise(vec2<f32>(cos(a) * 3.4 + seed, sin(a) * 3.4 + 7.0));
  let side = clamp((y - 0.0) / 0.72, 0.0, 1.0); let top = clamp((y - 0.72) / 0.28, 0.0, 1.0);
  let base = 0.052 + 0.012 * hash1(seed); let rim = k.w * (0.84 + 0.22 * run);
  let skirt = exp(-side * (4.0 + k.w * 22.0)) * (0.014 + 0.030 * soft(0.25, 0.95, fine));
  let drip = 0.010 * soft(0.45, 0.75, fine) * soft(0.0, 0.3, side);
  var r = base + skirt + drip; var h = rim * side;
  if (top > 0.0) { r = (base + drip) * (1.0 - top); h = rim + 0.006 * sin(top * 3.1) - 0.024 * soft(0.12, 0.45, top); }
  var o: Solid; o.own = vec3<f32>(side, top, a); o.world = vec3<f32>(k.x + cos(a) * r, h, k.z + sin(a) * r);
  o.n = vec3<f32>(cos(a), 0.0, sin(a)); o.id = i32(i); o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_wax(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return wax_vertex(v, i); }
@vertex fn vs_wax_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Solid { return flipped(wax_vertex(v, i)); }
@vertex fn vs_wax_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { return darkened(wax_vertex(v, i).world); }
fn wax_colour(in: Solid, eye: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
  let v = normalize(eye - in.world); let k = candle(in.id); let f = flame_at(in.id) - in.world;
  let base = vec3<f32>(0.46, 0.40, 0.32) * (0.60 + 0.35 * grime(in.world * 2.0)) * (0.45 + 0.55 * soft(0.0, 0.03, in.world.y));
  // Light of its own flame comes through the last of the wax.
  let glow = vec3<f32>(1.0, 0.36, 0.10) * 0.40 * burn(in.id) * exp(-max(k.w - in.world.y, 0.0) * 26.0);
  return surface(in.world, n, v, base, vec3<f32>(0.035), 0.42, 0.8, lit(in.world, n, in.at.xy)) + glow * (0.35 + 0.65 * soft(0.0, 0.05, 0.10 - length(f.xz) * 0.6));
}
fn wax_n(in: Solid) -> vec3<f32> { return normalize(cross(dpdy(in.world), dpdx(in.world))); }
@fragment fn fs_wax(in: Solid) -> @location(0) vec4<f32> { let n = wax_n(in); let v = eye_at() - in.world; return vec4<f32>(haze(wax_colour(in, eye_at(), n * sign(dot(n, v))), in.world) * u.u1.y, 1.0); }
@fragment fn fs_wax_down(in: Solid) -> @location(0) vec4<f32> { let e = down(eye_at()); let n = wax_n(in); return vec4<f32>(wax_colour(in, e, n * sign(dot(n, e - in.world))), 1.0); }

struct Flat { @builtin(position) at: vec4<f32>, @location(0) uv: vec2<f32>, @location(1) world: vec3<f32>, @location(2) a: vec3<f32>, @location(3) b: vec3<f32> }
fn flame_vertex(v: u32, i: u32) -> Flat {
  let c = quad(v) * 2.0 - 1.0; let k = flame_at(i32(i)); let p = k + camera().right * c.x * 0.11 + vec3<f32>(0.0, c.y * 0.14, 0.0);
  return Flat(to_screen(p), c, p, vec3<f32>(f32(i), burn(i32(i)), 0.0), k);
}
@vertex fn vs_flame(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return flame_vertex(v, i); }
@vertex fn vs_flame_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { var o = flame_vertex(v, i); o.at = to_screen(o.world * vec3<f32>(1.0, -1.0, 1.0)); return o; }
@fragment fn fs_flame(in: Flat) -> @location(0) vec4<f32> {
  let t = now() * TAU / LOOP; let y = in.uv.y * 0.14 + 0.045; let h = 0.082 * in.a.y; let k = clamp(y / h, 0.0, 1.0);
  let x = in.uv.x * 0.11 + 0.006 * k * k * sin(t * 37.0 + in.a.x * 2.0);
  let w = 0.0125 * sqrt(k) * (1.0 - k) * 2.2 + 0.0008; let body = soft(w, w * 0.25, abs(x)) * step(0.0, y) * step(y, h);
  let core = body * mix(0.35, 1.0, soft(0.06, 0.35, k));
  let wide = exp(-dot(in.uv, in.uv) * 5.0) * (1.0 - soft(0.7, 1.0, length(in.uv)));
  return vec4<f32>((vec3<f32>(5.2, 2.7, 0.85) * core + vec3<f32>(0.12, 0.045, 0.010) * wide) * in.a.y * u.u1.y, 0.0);
}

// Blood in the air ------------------------------------------------------------------------

// Strips that face the camera, shaded as if they were round. a is the way along, b carries thickness.
const STEPS: u32 = 72u;
fn string_vertex(v: u32, i: u32, eye: vec3<f32>) -> Flat {
  let t = now(); let k = thread(floor(f32(i) / STRINGS), f32(i % u32(STRINGS)));
  var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0);
  let head = soft(0.0, 1.0, (t - k.starts) / RISE); let tail = pow(clamp((t - k.leaves) / (k.done - k.leaves), 0.0, 1.0), 1.6);
  if (t < k.starts || tail >= 0.999) { return o; }
  let c = quad(v); let j = f32(v / 6u) + c.y; let s = mix(tail, head, j / f32(STEPS));
  let foot = stone_at(k.at); let goal = metal_at(k.at); let high = goal.y - foot.y;
  // It leaves the stone straight up and bends to its place.
  let b = foot + vec3<f32>(0.0, high * 0.42, 0.0); let d = mix(foot, goal, 0.72) + vec3<f32>(0.0, high * 0.10, 0.0);
  let q = 1.0 - s; let p = foot * q * q * q + b * 3.0 * q * q * s + d * 3.0 * q * s * s + goal * s * s * s;
  let way = normalize((b - foot) * q * q + (d - b) * 2.0 * q * s + (goal - d) * s * s + vec3<f32>(0.0, 1e-4, 0.0));
  let sway = vec3<f32>(sin(s * 9.0 + t * TAU * 5.0 / LOOP + k.h * 40.0), 0.0, cos(s * 7.0 + t * TAU * 4.0 / LOOP + k.h * 20.0)) * 0.006 * s * (1.0 - s) * 4.0;
  let long = s * length(goal - foot);
  // Beads run up it. The head is a drop, and a cone of blood stands at the foot.
  let run = fract(long / 0.21 - t * 13.0 / LOOP * 2.0 + k.h * 5.0) - 0.5; let bead = exp(-run * run * 130.0);
  let slim = 0.0022 + 0.0030 * k.h * k.h; let met = soft(k.meets - 0.15, k.meets + 0.1, t);
  let up = (head - s) * length(goal - foot); let drop = exp(-pow((up - 0.014) / 0.013, 2.0)) * (1.0 - met);
  let low = (s - tail) * length(goal - foot);
  let r = (slim * (1.0 + 1.25 * bead) + 0.0085 * drop + 0.016 * exp(-low / 0.018) * (1.0 - soft(0.0, 0.15, tail)) + 0.006 * exp(-(1.0 - s) * 40.0) * met) * soft(-0.001, 0.010, up + 0.012 * met) * soft(0.0, 0.03 * soft(0.0, 0.02, tail) + 1e-4, low + 1e-4);
  let out = normalize(cross(way, eye - p)); let x = c.x * 2.0 - 1.0;
  let least = min(length(eye - p), 6.0) * 2.0 * WIDE / (u.u0.z * u.u1.z) * 0.62;
  o.world = p + sway + out * x * max(r, least); o.uv = vec2<f32>(x, min(r / least, 1.0)); o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}
// Falling drops, then for each three small ones thrown up where it lands.
fn drop_vertex(v: u32, i: u32, eye: vec3<f32>) -> Flat {
  let t = now(); var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0);
  let small = i32(i % 4u); let id = f32(i / 4u); let h = vec4<f32>(hash1(id), hash1(id + 0.37), hash1(id * 1.3 + 5.0), hash1(id * 0.7 + 11.0));
  let c = floor(h.x * 6.999); let s = h.y; let k = thread(c, clamp(floor(s * STRINGS), 0.0, STRINGS - 1.0));
  let source = HUB + vec3<f32>(on_line(c, s) * STAR, THICK); let start = FALL + 0.45 * hash1(k.h * 17.0) + 0.10 * h.z + 0.25 * h.w * h.w;
  let age = t - start; let lands = sqrt(2.0 * source.y / GRAVITY);
  let slip = vec3<f32>((h.z - 0.5) * 0.05, 0.0, 0.05 + 0.20 * h.w * h.w);
  var p: vec3<f32>; var speed: vec3<f32>; var r = 0.0026 + 0.0085 * h.z * h.z * h.z * h.z;
  if (small == 0) {
    if (age < 0.0 || age > lands) { return o; }
    p = source + slip * age - vec3<f32>(0.0, 0.5 * GRAVITY * age * age, 0.0); speed = slip - vec3<f32>(0.0, GRAVITY * age, 0.0);
  } else {
    let e = age - lands; let g = vec3<f32>(hash1(id * 3.1 + f32(small)), hash1(id * 5.3 + f32(small)), hash1(id * 7.7 + f32(small))); let up = 0.35 + 0.55 * g.y;
    let kick = vec3<f32>(cos(g.x * TAU) * 0.28 * g.z, up, sin(g.x * TAU) * 0.28 * g.z);
    if (e < 0.0 || e > 2.0 * up / GRAVITY) { return o; }
    p = source * vec3<f32>(1.0, 0.0, 1.0) + slip * lands + kick * e - vec3<f32>(0.0, 0.5 * GRAVITY * e * e, 0.0); speed = kick - vec3<f32>(0.0, GRAVITY * e, 0.0); r *= 0.42;
  }
  let way = normalize(speed); let q = quad(v) * 2.0 - 1.0; let out = normalize(cross(way, eye - p)); let long = r * (1.0 + 0.75 * length(speed));
  o.world = p + out * q.x * r + way * q.y * long; o.uv = q; o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}
// Where the rings meet in one plane the line runs across the gaps between them. Six to a line.
fn bridge_vertex(v: u32, i: u32, eye: vec3<f32>) -> Flat {
  let t = now(); var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0); let c = f32(i / 6u); let k = i32(i % 3u) + 1; let e = select(-1.0, 1.0, i % 6u >= 3u);
  let grow = soft(HOLD.x - 0.5 + 0.10 * f32(k), HOLD.x + 0.25 + 0.10 * f32(k), t); let gone = soft(FALL, FALL + 0.12, t + 0.10 * hash1(f32(i)));
  if (grow <= 0.0 || gone >= 1.0) { return o; }
  let near_ = 0.2225 * STAR; let long = 1.9499 * STAR; let r = vec2<f32>(band(k - 1).x + 0.004, band(k).y - 0.004);
  let s = 0.5 + e * sqrt(r * r - near_ * near_) / long; let m = pose(k - 1); let m1 = pose(k); let up = vec3<f32>(0.0, 0.0, THICK * 0.93);
  let a = HUB + m * (vec3<f32>(on_line(c, s.x) * STAR, 0.0) + up); let b = HUB + m1 * (vec3<f32>(on_line(c, s.y) * STAR, 0.0) + up);
  if (distance(a, b) > 0.12) { return o; }
  let q = quad(v); let j = (f32(v / 6u) + q.y) / 12.0; let x = q.x * 2.0 - 1.0; let far = abs(j - 0.5) * 2.0;
  if (far < 1.0 - grow) { return o; }
  let p = mix(a, b, j) - vec3<f32>(0.0, 0.006 * (1.0 - far * far), 0.0); let way = normalize(b - a); let out = normalize(cross(way, eye - p));
  let w = CUT * (0.42 + 0.50 * far * far) * mix(0.3, 1.0, grow) * (1.0 - gone);
  o.world = p + out * x * w; o.uv = vec2<f32>(x, 1.0); o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_bridge(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return bridge_vertex(v, i, eye_at()); }
@vertex fn vs_string(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return string_vertex(v, i, eye_at()); }
@vertex fn vs_string_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { var o = string_vertex(v, i, down(eye_at())); if (o.at.z < 1.9) { o.at = to_screen(down(o.world)); } return o; }
@vertex fn vs_string_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { let o = string_vertex(v, i, lamp() * 40.0); if (o.at.z > 1.9 && o.at.w == 1.0) { return Dark(o.at, 0.0); } return darkened(o.world); }
@vertex fn vs_drop(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return drop_vertex(v, i, eye_at()); }
@vertex fn vs_drop_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { var o = drop_vertex(v, i, down(eye_at())); if (o.at.w != 1.0 || o.at.z < 1.9) { o.at = to_screen(down(o.world)); } return o; }
fn round_colour(in: Flat, x: f32, eye: vec3<f32>, soft_: f32) -> vec3<f32> {
  let n = normalize(in.a * x + in.b * sqrt(max(1.0 - x * x, 0.0)) * sign(dot(in.b, eye - in.world)));
  return blood(in.world, n, normalize(eye - in.world), 0.14 + 0.80 * pow(abs(x), 2.5) + 0.2 * soft_, 1.0, lit(in.world + lamp() * 0.045, n, in.at.xy));
}
@fragment fn fs_string(in: Flat) -> @location(0) vec4<f32> { return vec4<f32>(haze(round_colour(in, in.uv.x, eye_at(), 0.0), in.world) * u.u1.y, 1.0) * in.uv.y; }
@fragment fn fs_string_down(in: Flat) -> @location(0) vec4<f32> { return vec4<f32>(round_colour(in, in.uv.x, down(eye_at()), 0.0), 1.0) * in.uv.y; }
@fragment fn fs_drop(in: Flat) -> @location(0) vec4<f32> { if (dot(in.uv, in.uv) > 1.0) { discard; } return vec4<f32>(haze(round_colour(in, in.uv.x / sqrt(max(1.0 - in.uv.y * in.uv.y, 0.02)), eye_at(), 0.3), in.world) * u.u1.y, 1.0); }

// The stone --------------------------------------------------------------------------------

const SLAB: f32 = 1.62;
struct Ground { @builtin(position) at: vec4<f32>, @location(0) world: vec3<f32> }
@vertex fn vs_stone(@builtin(vertex_index) v: u32) -> Ground {
  // A round top, and its side down into the dark.
  let cell = v / 6u; let c = quad(v); let a = (f32(cell % 128u) + c.x) / 128.0 * TAU; let j = f32(cell / 128u) + c.y;
  let r = SLAB * min(j, 1.0); let p = vec3<f32>(cos(a) * r, -0.5 * max(j - 1.0, 0.0), sin(a) * r);
  return Ground(to_screen(p), p);
}
fn stone_height(p: vec2<f32>) -> f32 {
  let line = star(p / (STAR * STONE)); let d = line.d * STAR * STONE; let r = length(p); let w = 0.034;
  let q = turn2(p, 0.62); let q2 = turn2(p, 1.13);
  var h = 0.010 * (bm_vnoise(q * 9.0) - 0.5) + 0.005 * (bm_vnoise(q2 * 31.0) - 0.5) + 0.0024 * (bm_vnoise(q * 87.0) - 0.5) - 0.0012 * bm_micro_pits2(q, 21.0);
  h -= 0.040 * (1.0 - soft(0.0, w, d));
  let rings = min(abs(r - STAR * STONE - 0.055), min(abs(r - STAR * STONE - 0.085), abs(r - 1.56)));
  h -= 0.010 * (1.0 - soft(0.004, 0.013, rings)) * step(0.0, 1.0);
  // A worn scale runs round the edge, and a crack or two across.
  let a = atan2(p.y, p.x) / TAU * 126.0; let m = abs(fract(a) - 0.5) * TAU * r / 126.0; let tall = select(0.030, 0.075, fract((floor(a) + 0.5) / 9.0) < 0.112);
  h -= 0.008 * (1.0 - soft(0.0035, 0.009, m)) * soft(1.385, 1.392, r) * (1.0 - soft(1.392 + tall, 1.400 + tall, r)) * soft(0.25, 0.5, bm_vnoise(p * 6.0));
  let split = abs(p.x * 0.8 + p.y * 0.35 - 0.62 + 0.16 * (bm_fbm4(p * 3.0) - 0.5)); h -= 0.020 * (1.0 - soft(0.001, 0.007, split)) * soft(0.2, 0.6, r);
  return h;
}
@fragment fn fs_stone(in: Ground) -> @location(0) vec4<f32> {
  let p = in.world.xz; let eye = eye_at(); let v = normalize(eye - in.world); let t = now(); let r = length(p);
  let line = star(p / (STAR * STONE)); let d = line.d * STAR * STONE;
  let e = 0.0035; let h0 = stone_height(p); let g = vec2<f32>(stone_height(p + vec2<f32>(e, 0.0)) - h0, stone_height(p + vec2<f32>(0.0, e)) - h0) / e;
  let px = length(eye - in.world) * 2.0 * WIDE / (u.u0.z * u.u1.z); let calm = 1.0 / (1.0 + px * 60.0);
  var n = normalize(vec3<f32>(-g.x * calm, 1.0, -g.y * calm));
  let sun = lit(in.world, vec3<f32>(0.0, 1.0, 0.0), in.at.xy); let uv = in.at.xy / u.u0.yz;
  if (in.world.y < -0.001) { return vec4<f32>(haze(surface(in.world, normalize(vec3<f32>(in.world.x, 0.0, in.world.z)), v, vec3<f32>(0.05), vec3<f32>(0.03), 0.7, 0.5, sun), in.world) * u.u1.y, 1.0); }
  let old = grime(vec3<f32>(p * 0.9, 0.0)); let speck = bm_vnoise(turn2(p, 0.9) * 170.0);
  var base = mix(vec3<f32>(0.092, 0.089, 0.085), vec3<f32>(0.034, 0.033, 0.032), soft(0.30, 0.68, old)) * (0.75 + 0.5 * speck);
  // Years of it have soaked in beside the cuts.
  let blot = bm_fbm4(turn2(p, 0.4) * 9.0); let stain = soft(0.125, 0.030, d + 0.26 * (blot - 0.46)); base = mix(base, vec3<f32>(0.0150, 0.0058, 0.0048), stain * 0.88);
  let shut = 1.0 - 0.8 * (1.0 - soft(0.0, 0.034, d));
  var stand = 1.0; for (var i = 0; i < CANDLES; i++) { stand *= 1.0 - 0.75 * exp(-max(length(p - candle(i).xz) - 0.05, 0.0) * 22.0); }
  // Rain leaves a pool under the rings that finds its way to the cuts.
  let pool_ = soft(FALL + 0.75, FALL + 1.7, t) * (1.0 - soft(FALL + 2.2, FALL + 4.6, t));
  let edge = 0.30 * pool_ * (1.0 - 0.55 * abs(p.x) / (STAR + 0.1)) - abs(p.y - 0.09) - 0.10 * (bm_vnoise(p * 11.0) - 0.42) - 0.05 * bm_vnoise(p * 34.0);
  let level = lying(p / (STAR * STONE), line.c, line.s); let w = 0.0305 * sqrt(max(level, 0.0));
  let ridge = soft(-px, px, w - d) * step(0.02, level); let wet = max(ridge, soft(-px, px * 2.0, edge) * step(0.01, pool_));
  let damp = clamp(stain * 0.5 + 0.35 * soft(0.55, 0.35, old) + soft(-0.12, 0.0, edge) * pool_, 0.0, 1.0);
  let away = max(length(eye - in.world), 0.5);
  if (wet > 0.0) {
    // Rings on the surface where drops fell, and a slow shiver while threads pull.
    var ripple = vec2<f32>(0.0);
    let q = p * 26.0; let cell = floor(q); let own = vec3<f32>(bm_hash22(cell), bm_hash21(cell + 9.0)); let c = fract(q) - 0.5 - (own.xy - 0.5) * 0.4; let far = length(c) + 1e-3;
    let since = t - FALL - 1.0 - own.z * 0.8; if (since > 0.0 && since < 1.2) { ripple = c / far * sin(far * 38.0 - since * 30.0) * exp(-far * 5.0 - since * 3.5) * 0.35 * soft(0.45, 0.0, abs(p.y)); }
    let pull = soft(DRAW.x, 6.0, t) * (1.0 - soft(13.0, 15.5, t));
    ripple += pull * 0.05 * vec2<f32>(sin(p.x * 150.0 + p.y * 40.0 + t * TAU * 60.0 / LOOP), sin(p.y * 140.0 - t * TAU * 47.0 / LOOP));
    let bank = select(vec2<f32>(0.0), normalize(g + 1e-5) * soft(0.6, 1.0, d / max(w, 1e-4)) * 0.45, ridge > 0.5);
    let bn = normalize(vec3<f32>(bank.x + ripple.x, 1.0, bank.y + ripple.y));
    let seen = textureSampleLevel(mirror_layer, clamp_, uv + vec2<f32>(bn.x, -bn.z) * 0.10 / away, 0.0);
    let f = 0.045 + 0.955 * pow(1.0 - max(dot(bn, v), 0.0), 5.0);
    let own_ = blood(in.world, bn, v, 0.05 + 0.5 * soft(0.75, 1.0, d / max(w, 1e-4)) * ridge, 1.0 - 0.7 * seen.a, sun);
    base = own_ + seen.rgb * min(f * 2.4, 0.85);
  }
  var c = base;
  if (wet < 1.0) {
    let rough = mix(0.74, 0.34, damp);
    var dry = surface(in.world, n, v, select(base, mix(vec3<f32>(0.115, 0.112, 0.108), vec3<f32>(0.040, 0.012, 0.010), 0.8), wet > 0.0), vec3<f32>(0.04), rough, shut * stand, sun);
    let seen = textureSampleLevel(mirror_layer, clamp_, uv + n.xz * vec2<f32>(0.06, -0.06) / away, 0.0);
    dry += seen.rgb * damp * (0.03 + 0.5 * pow(1.0 - max(v.y, 0.0), 5.0)) * 0.55;
    c = mix(dry, c, wet);
  }
  return vec4<f32>(haze(c, in.world) * u.u1.y, 1.0);
}

// The chapel -------------------------------------------------------------------------------

struct VsOut { @builtin(position) at: vec4<f32>, @location(0) uv: vec2<f32> }
@vertex fn vs_quad(@builtin(vertex_index) v: u32) -> VsOut { let p = vec2<f32>(f32((v << 1u) & 2u), f32(v & 2u)); return VsOut(vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0), p * 2.0 - 1.0); }

// Lamp light in the dust along the ray: x before the plane of the rings, y behind it.
@fragment fn fs_air(in: VsOut) -> @location(0) vec4<f32> {
  let eye = eye_at(); let d = ray_at(in.uv); let f = camera(); let mid = -FAR / dot(d, f.back);
  let jitter = fract(52.9829189 * fract(dot(in.at.xy, vec2<f32>(0.06711056, 0.00583715)))); var o = vec2<f32>(0.0);
  for (var i = 0; i < 28; i++) {
    let s = (f32(i) + jitter) / 28.0; let far = mix(mid - 1.7, mid + 2.6, s); let p = eye + d * far; if (p.y < 0.0) { break; }
    let q = to_lamp(p); let off = length(q.xy * REACH - vec2<f32>(0.0, 0.0));
    let beam = soft(1.30, 0.75, off); var see = 1.0;
    if (abs(q.x) < 0.99 && abs(q.y) < 0.99) { see = 1.0 - soft(0.0, 0.02, textureSampleLevel(shade_map, clamp_, lamp_uv(q), 0.0).x - q.z); }
    let dust = 0.55 + 0.9 * bm_vnoise3(p * 1.6 + vec3<f32>(0.0, sin(now() * TAU / LOOP) * 0.3, cos(now() * TAU / LOOP) * 0.3));
    let g = beam * see * dust * 4.3 / 28.0; if (far < mid) { o.x += g; } else { o.y += g; }
  }
  return vec4<f32>(o, 0.0, 1.0);
}
@fragment fn fs_chapel(in: VsOut) -> @location(0) vec4<f32> {
  let d = ray_at(in.uv); let eye = eye_at(); let s = (-5.2 - eye.z) / min(d.z, -0.05); let p = eye + d * s;
  // An apse: a tall pointed recess between two piers, seen in what light the dust gives back.
  let x = abs(p.x); let wide = 1.75; let spring = 3.0; let arch = select(x - wide, length(vec2<f32>(x + wide * 0.9, max(p.y - spring, 0.0))) - wide * 1.9, p.y > spring);
  let inside = soft(0.03, -0.03, arch); let rib = soft(0.10, 0.02, abs(arch - 0.10)) + 0.6 * soft(0.07, 0.01, abs(arch - 0.34));
  let row = floor(p.y / 0.42); let bx = abs(fract(p.x / 0.86 + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5) * 0.86; let by = abs(fract(p.y / 0.42) - 0.5) * 0.42;
  let joint = max(soft(0.410, 0.425, bx), soft(0.192, 0.206, by)); let rough = bm_vnoise(p.xy * 3.0) * 0.6 + bm_vnoise(p.xy * 11.0) * 0.4;
  var c = vec3<f32>(0.0062, 0.0070, 0.0080) * (0.35 + 1.3 * rough) * (1.0 - 0.45 * joint) * mix(1.0, 0.62, inside) + vec3<f32>(0.0040, 0.0045, 0.0050) * rib;
  c *= 0.35 + 0.65 * soft(-0.5, 3.6, p.y) ; c += WARM * 0.010 * exp(-pow(p.y / 1.1, 2.0));
  let fog = dust_at(in.at.xy).y;
  return vec4<f32>((c + vec3<f32>(0.040, 0.046, 0.053) * fog) * u.u1.y, 1.0);
}
@fragment fn fs_chapel_down(in: VsOut) -> @location(0) vec4<f32> {
  let x = in.uv.x; let y = 1.0 - in.uv.y;
  return vec4<f32>(vec3<f32>(0.118, 0.134, 0.150) * (0.20 + 0.80 * soft(0.75, -0.85, x)) * soft(2.9, 0.5, y) * (0.8 + 0.4 * bm_vnoise(vec2<f32>(x * 2.0 + y, 3.0))), 0.0);
}
@fragment fn fs_dust(in: VsOut) -> @location(0) vec4<f32> { return vec4<f32>(vec3<f32>(0.0075, 0.0088, 0.0102) * dust_at(in.at.xy).x * u.u1.y, 0.0); }
