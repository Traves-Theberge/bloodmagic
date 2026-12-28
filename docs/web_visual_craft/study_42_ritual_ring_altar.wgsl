// SPDX-License-Identifier: MIT
// Study 42, Ring Altar. Four heavy rings hang in one another over a stone. One closed line of seven
// arms is cut in the stone and in the rings: the line a point draws when one wheel turns once while
// another turns back six times, a hypotrochoid. The rings turn on pins and do not trace it. Blood lies in the stone. It is drawn up a thread at a time to the same
// place on the metal while the rings come round. When they lie in one plane the line is whole. It holds,
// then runs to its low places, sags from them in sheets and strings, and falls. Twenty-eight second loop. altar.blood plans the threads, so that none passes
// through a ring, and writes the constants above and the table: threads, lengths along the line, and a
// map of the nearest place on it. Layers: "shade" is depth seen from the light, "mirror" the scene
// upside down for wet places, "air" the light in the dust, before and behind the rings.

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
@group(0) @binding(5) var<storage, read> table: array<f32>;

const TAU: f32 = 6.28318530718;
const DRAW: vec2<f32> = vec2<f32>(2.8, 13.5);    // while threads rise
const HUB: vec3<f32> = vec3<f32>(0.0, 1.36, 0.0);
const REACH_UP: f32 = 0.955;                     // reach of the line on the metal
const CUT: f32 = 0.0185;                         // half a channel's width
const DEEP: f32 = 0.020;                         // and its depth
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

fn band(k: i32) -> vec2<f32> { return BANDS[k]; }
fn pins(k: i32) -> vec2<f32> { return PINS[k]; }
fn train() -> f32 { return bm_rt_trip(now() / LOOP, HOLD / LOOP, 0.35, 0.05); }
// From a ring's own space, where its face looks along z, to the world.
fn pose(k: i32) -> mat3x3<f32> {
  var m = mat3x3<f32>(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(0.0, 0.0, 1.0));
  let trip = train();
  for (var j = 1; j <= k; j++) { let p = pins(j); m = m * bm_rt_tumble(bm_rt_angle(p.y, trip), p.x); }
  return m;
}
fn ring_of(r: f32) -> i32 { return select(select(select(3, 2, r > BANDS[3].y), 1, r > BANDS[2].y), 0, r > BANDS[1].y); }

// The line --------------------------------------------------------------------------------

struct Near { d: f32, s: f32, t: f32 }
// Share of the line's length at an angle.
fn share(t: f32) -> f32 {
  let x = (t / TAU - floor(t / TAU)) * f32(ARCS); let i = min(u32(x), ARCS - 1u); return mix(table[ARC_AT + i], table[ARC_AT + i + 1u], x - f32(i));
}
// The nearest place on it: how far, what share of the length along, and its angle. Far off is 1.
fn line(p: vec2<f32>) -> Near {
  let c = vec2<i32>(floor((p / HALF * 0.5 + 0.5) * f32(SIDE)));
  if (any(c < vec2<i32>(0)) || any(c >= vec2<i32>(i32(SIDE)))) { return Near(1.0, 0.0, 0.0); }
  let guess = table[MAP_AT + u32(c.y) * SIDE + u32(c.x)]; if (guess < 0.0) { return Near(1.0, 0.0, 0.0); }
  let n = bm_ro_near(p, guess); return Near(n.x, share(n.y), n.y);
}

// Threads --------------------------------------------------------------------------------

struct Thread { at: vec2<f32>, starts: f32, meets: f32, leaves: f32, done: f32, side: f32, lean: vec3<f32>, h: f32 }
fn thread(i: u32) -> Thread {
  let k = i * 9u;
  return Thread(vec2<f32>(table[k], table[k + 1u]), table[k + 2u], table[k + 3u], table[k + 4u], table[k + 5u], table[k + 6u], vec3<f32>(table[k + 7u], 0.0, table[k + 8u]), hash1(f32(i) * 7.3));
}
// How far along the way from a high place of the line to the low one it runs to, 0 to 1.
fn downhill(s: f32) -> f32 {
  for (var i = 0; i < 12; i++) { if (s <= KNOTS[i + 1]) { let x = clamp((s - KNOTS[i]) / (KNOTS[i + 1] - KNOTS[i]), 0.0, 1.0); return select(1.0 - x, x, i % 2 == 0); } }
  return 0.0;
}
// Blood that has run off a place: the high places are bare first.
fn drained(s: f32) -> f32 { let v = downhill(s); return soft(0.0, 0.30, now() - FALL - 0.95 * v * v - 1.0 * soft(0.80, 1.0, v)); }
// One slow swell goes round the whole line while it is held. y is its slope, z the light that runs
// on it: bright at the head, with a short trail.
fn swell(s: f32) -> vec3<f32> {
  let x = (now() - HOLD.x - 0.1) / (FALL - HOLD.x - 0.1); var d = s - x; d -= floor(d + 0.5);
  let lives = soft(0.0, 0.05, x) * soft(1.0, 0.95, x); let e = d / 0.020; let on = lives * exp(-e * e);
  let glow = lives * select(exp(d / 0.034), exp(-pow(d / 0.007, 2.0)), d > 0.0); return vec3<f32>(on, e * on, glow);
}
// How much of a channel is full beside a place on the line: it spreads from where a thread meets it.
fn filled(s: f32) -> f32 {
  let t = now(); let i = u32(clamp(s * THREADS, 0.0, THREADS - 1.0)); let far = abs(s * THREADS - f32(i) - 0.5) * 2.0; let k = thread(i);
  let up = soft(0.0, 0.12, soft(k.meets, k.meets + 1.5, t) * 1.13 - far);
  return up * (1.0 - drained(s));
}
// What is left in the stone: it sinks as threads are drawn, and comes back from the line of the rain.
fn lying(p: vec2<f32>, s: f32) -> f32 {
  let t = now(); let k = thread(u32(clamp(s * THREADS, 0.0, THREADS - 1.0)));
  let drawn = 0.30 * soft(DRAW.x, 13.0, t) + 0.70 * soft(k.starts + 1.0, k.leaves + 0.9, t);
  let back = soft(0.0, 0.6, (t - FALL - 1.60) * 0.75 - abs(p.y));
  return max(1.0 - drawn, back * soft(FALL, FALL + 1.0, t));
}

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
// The same for blood, which is smooth enough to show what is behind the camera too: a tall pale window.
fn room(d: vec3<f32>) -> vec3<f32> {
  let w = soft(0.20, 0.12, abs(d.x + 0.42 - 0.10 * d.y)) * soft(0.10, 0.22, d.y) * soft(0.86, 0.70, d.y) * soft(0.0, 0.2, d.z);
  return chapel(d, 0.05) + COLD * 0.075 * w;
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
  let body = mix(vec3<f32>(0.0085, 0.0001, 0.0002), vec3<f32>(0.112, 0.0012, 0.0010), thin);
  let l = lamp(); let f0 = vec3<f32>(0.048);
  var c = body * (0.35 + 0.65 * max(dot(n, l) * 0.6 + 0.4, 0.0)) * COLD * 0.30 * (0.25 + 0.75 * sun) + glint(n, v, l, f0, 0.12) * COLD * sun;
  for (var i = 0; i < CANDLES; i++) {
    let e = flame_at(i) - p; let q = dot(e, e); let w = e / sqrt(q);
    c += (body * 0.30 * (0.3 + 0.7 * max(dot(n, w), 0.0)) + glint(n, v, w, f0, 0.15)) * WARM * 0.80 * burn(i) / (q + 0.03) * open;
  }
  return c + room(reflect(-v, n)) * fresnel(f0, max(dot(n, v), 0.0)) * open * 1.5;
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
  let b = band(k); let mid = (b.x + b.y) * 0.5; let h = (b.y - b.x) * 0.5; let e = 0.017;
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

// Height of the worked face, in metres, and how much of it is cut. Most of a face is plain. Each ring
// carries one scale where it is read against the next, tallies at its main divisions, and two stamps.
fn worked(p: vec2<f32>, k: i32, fine: f32) -> vec2<f32> {
  let b = band(k); let r = length(p); let edge = min(r - b.x, b.y - r); let d = line(p).d;
  // Heavy rims, and a low bank on both sides of the channel.
  var h = 0.0085 * (1.0 - soft(0.026, 0.034, edge)) + 0.0030 * (1.0 - soft(CUT + 0.006, CUT + 0.021, d));
  let clear = soft(CUT + 0.016, CUT + 0.024, d);
  let count = array<f32, 4>(144.0, 120.0, 72.0, 48.0)[k];
  let foot = select(b.y - 0.036, b.x + 0.036, k == 0 || k == 2); let into = select(foot - r, r - foot, k == 0 || k == 2);
  let a = fract(atan2(p.y, p.x) / TAU) * count; let i = floor(a + 0.5); let m = abs(a - i) * TAU / count * r; let whole = i - count * floor(i / count);
  let tall = select(select(0.011, 0.019, fract(whole / 6.0) < 0.01), 0.032, fract(whole / 12.0) < 0.01);
  var cut = bm_rt_cut(m, 0.0010, fine) * soft(-0.001, 0.001, into) * (1.0 - soft(tall, tall + 0.002, into));
  cut = max(cut, bm_rt_cut(abs(into), 0.0008, fine));
  let q = bm_rt_place(vec3<f32>(p, 0.0), foot + select(-0.056, 0.056, k == 0 || k == 2), count / 12.0, 0.5 / (count / 12.0));
  if (k < 3) { cut = max(cut, bm_rt_cut(bm_rt_tally(q.xy, 1.0 + (q.w - 5.0 * floor(q.w / 5.0)), 0.0085, 0.026), 0.0013, fine)); }
  let turn_ = array<f32, 4>(0.665, 0.085, 0.59, 0.31)[k]; let c = turn2(p, -TAU * turn_) - vec2<f32>((b.x + b.y) * 0.5 + 0.012, 0.0);
  let stamp = turn2(c, 0.25); cut = max(cut, bm_rt_cut(bm_rt_stamp(vec2<f32>(stamp.y, stamp.x), 0.021), 0.0016, fine));
  // Old knocks and a long scratch or two.
  let dent = max(bm_vnoise(p * 9.0 + f32(k) * 9.0) - 0.55, 0.0); h -= 0.030 * dent * dent * soft(0.03, 0.06, edge);
  h -= 0.0024 * cut * clear;
  h -= DEEP * (1.0 - soft(CUT - 0.003, CUT + 0.001, d));
  return vec2<f32>(h, cut * clear);
}
// Each step finer is turned another way, so that no edge runs along the grid of the noise.
const TILT: mat3x3<f32> = mat3x3<f32>(vec3<f32>(0.36, 0.48, -0.80), vec3<f32>(-0.80, 0.60, 0.0), vec3<f32>(0.48, 0.64, 0.60));
fn grime(p: vec3<f32>) -> f32 {
  let a = TILT * p * 7.0; let q = a + 0.55 * (vec3<f32>(bm_vnoise3(a * 2.3), bm_vnoise3(a * 2.3 + 17.0), 0.5) - 0.5); let b = TILT * q * 2.1; let c = TILT * b * 2.2;
  return bm_vnoise3(q) * 0.42 + bm_vnoise3(b) * 0.27 + bm_vnoise3(c) * 0.18 + bm_vnoise3(TILT * c * 2.3) * 0.13;
}

fn ring_colour(in: Solid, eye: vec3<f32>) -> vec3<f32> {
  let v = normalize(eye - in.world); var n = normalize(in.n); let k = in.id; let m = pose(k);
  let r = length(in.own.xy); let b = band(k);
  let face = soft(0.9, 0.99, abs(dot(normalize(transpose(m) * n), vec3<f32>(0.0, 0.0, 1.0))));
  let px = length(eye - in.world) * 2.0 * WIDE / (u.u0.z * u.u1.z);
  let sun = lit(in.world, n, in.at.xy);
  let g = grime(in.own + f32(k) * 3.1);
  // Iron, with a tarnished silver face on every other ring and silver at the worn edges.
  let edge = min(r - b.x, b.y - r);
  var silver = select(0.05, 0.55, k == 1 || k == 3);
  var open = 1.0; var red = vec3<f32>(0.0); var wet = 0.0; var cut = 0.0;
  if (face > 0.5) {
    let e = max(px, 0.0012); let fine = max(px * 1.1, 0.0010); let p = in.own.xy;
    let h0 = worked(p, k, fine); let hx = worked(p + vec2<f32>(e, 0.0), k, fine).x; let hy = worked(p + vec2<f32>(0.0, e), k, fine).x;
    let rough_ = (bm_vnoise3(in.own * 60.0) - 0.5) * 0.05;
    let s = sign(in.own.z); let slope = vec3<f32>(-(hx - h0.x) / e + rough_, -(hy - h0.x) / e + rough_ * 0.6, 0.0);
    n = normalize(n + m * slope * 0.9 * vec3<f32>(1.0, 1.0, s)); cut = h0.y;
    let mark = line(p); let d = mark.d; let deep = 1.0 - soft(CUT - 0.002, CUT + 0.001, d);
    open = 1.0 - 0.80 * deep - 0.45 * cut - 0.35 * soft(0.048, 0.034, edge) * soft(0.024, 0.034, edge);
    silver *= 1.0 - 0.5 * soft(0.040, 0.018, d);
    if (d < CUT + 0.004) {
      // Look down into the channel: the blood lies below the face, and climbs its walls a little.
      let full = filled(mark.s); let gap = soft(0.045, 0.008, edge); let vl = transpose(m) * v; let look = vl.xy / max(abs(vl.z), 0.25);
      let rise = 0.0030 * sin(mark.s * 211.0) + 0.0020 * sin(mark.s * 83.0 + 1.0);
      let under = mix(0.0135 + rise * 0.6, 0.0010, gap) + DEEP * 0.3 * (1.0 - full); let q = p - look * under; let at = line(q);
      let go = swell(at.s); let pinch = 0.15 * sin(TAU * 41.0 * at.s) + 0.11 * sin(TAU * 67.0 * at.s + 1.3) + 0.06 * sin(TAU * 149.0 * at.s);
      let w = CUT * min(mix(0.70 + pinch, 0.86, gap) + 0.50 * go.x + 0.30 * soft(0.75, 1.0, downhill(at.s)) * soft(FALL, FALL + 0.4, now()), 1.12); let level = full * soft(0.0, 0.2, full);
      wet = level * (1.0 - soft(w - max(px, 0.0008), w + max(px, 0.0008), at.d));
      if (wet > 0.0) {
        let away = (q - bm_ro_at(at.t)) / max(at.d, 1e-4); let x = clamp(at.d / w, 0.0, 1.0); let way = normalize(bm_ro_way(at.t)); let t = now() * TAU / LOOP;
        let flow = way * (0.055 * sin(at.s * 410.0 - t * 26.0) + 0.040 * sin(at.s * 233.0 + t * 15.0)) * (1.0 - 0.7 * x) - way * 0.50 * go.y;
        let bow = away * mix(-0.95 * x * x * x * x, 0.95 * x, 0.62 + 0.38 * gap);
        let bn = normalize(m * vec3<f32>(bow * 1.15 + flow, s));
        red = blood(in.world, bn, v, 0.015 + 0.30 * soft(0.72, 1.0, x) * soft(0.72, 1.0, x), 1.0, sun);
        red += COLD * go.z * (0.09 + 0.16 * go.z * go.z) * soft(0.62, 0.05, x);
        // The wall it stands against throws a shadow on it.
        red *= mix(0.35, 1.0, soft(-0.9, 0.3, dot(away, look) * x + gap));
      }
      // Blood stays on the walls after it has gone.
      silver *= 0.2;
    }
  } else {
    // Hammered sides with a groove round the middle.
    let a = atan2(in.own.y, in.own.x) * r; let q = vec3<f32>(a * 26.0, in.own.z * 60.0, f32(k) * 5.0);
    let dent = vec2<f32>(bm_vnoise3(q + vec3<f32>(0.4, 0.0, 0.0)) - bm_vnoise3(q - vec3<f32>(0.4, 0.0, 0.0)), bm_vnoise3(q + vec3<f32>(0.0, 0.4, 0.0)) - bm_vnoise3(q - vec3<f32>(0.0, 0.4, 0.0)));
    let z = abs(in.own.z); let lip = soft(0.010, 0.013, z) - soft(0.013, 0.016, z); cut = 1.0 - soft(0.008, 0.012, z);
    n = normalize(n + m * vec3<f32>(vec2<f32>(-in.own.y, in.own.x) / r * dent.x * 0.22, dent.y * 0.22 + lip * 0.5 * sign(in.own.z))); open = 0.9 - 0.5 * cut;
  }
  // Hands have kept the rims and a patch or two of the plain metal bright.
  let worn = soft(0.50, 0.72, grime(in.own * 0.45 + f32(k) * 7.0)) * soft(0.10, 0.03, abs(edge - 0.06));
  silver = clamp(silver + 0.45 * soft(0.030, 0.006, edge) + 0.40 * worn - 0.55 * soft(0.45, 0.72, g), 0.04, 1.0);
  let soot = soft(0.30, 0.70, g + 0.12 * (1.0 - in.world.y * 0.4)) * (1.0 - 0.7 * worn);
  let rust = soft(0.49, 0.64, grime(in.own * 0.62 + 20.0)) * (1.0 - silver);
  let f0 = mix(mix(vec3<f32>(0.125, 0.120, 0.115), vec3<f32>(0.085, 0.045, 0.026), rust), vec3<f32>(0.60, 0.575, 0.52), silver) * (1.0 - 0.72 * soot) * (1.0 - 0.7 * cut);
  let rough = mix(0.44, 0.27, silver) + 0.26 * soot + 0.10 * cut + 0.16 * rust + 0.10 * (bm_vnoise(vec2<f32>(r * 420.0, atan2(in.own.y, in.own.x) * 3.0)) - 0.5) - 0.06 * worn;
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
  let t = now(); let k = thread(i);
  var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0);
  let head = soft(0.0, 1.0, (t - k.starts) / (k.meets - k.starts)); let tail = pow(clamp((t - k.leaves) / (k.done - k.leaves), 0.0, 1.0), 1.6);
  if (k.done <= 0.0 || t < k.starts || tail >= 0.999) { return o; }
  let c = quad(v); let j = f32(v / 6u) + c.y; let s = mix(tail, head, j / f32(STEPS));
  // The same way that altar.blood planned: up from the stone, out, and square to the face of the ring.
  let m = pose(ring_of(length(k.at))); let foot = vec3<f32>(k.at.x * STONE, 0.004, k.at.y * STONE); let goal = HUB + m * vec3<f32>(k.at, (THICK - 0.006) * k.side);
  let high = goal.y - foot.y; let b = foot + vec3<f32>(0.0, high * 0.42, 0.0) + k.lean; let d = goal + m * vec3<f32>(0.0, 0.0, k.side) * (0.10 + 0.12 * high) + k.lean * 0.5;
  let q = 1.0 - s; let p = foot * q * q * q + b * 3.0 * q * q * s + d * 3.0 * q * s * s + goal * s * s * s;
  let way = normalize((b - foot) * q * q + (d - b) * 2.0 * q * s + (goal - d) * s * s + vec3<f32>(0.0, 1e-4, 0.0));
  let sway = vec3<f32>(sin(s * 9.0 + t * TAU * 5.0 / LOOP + k.h * 40.0), 0.0, cos(s * 7.0 + t * TAU * 4.0 / LOOP + k.h * 20.0)) * 0.004 * s * (1.0 - s) * 4.0;
  let size = length(goal - foot) * 1.15; let long = s * size;
  // Beads run up it. The head is a drop, and a cone of blood stands at the foot.
  let run = fract(long / 0.21 - t * 26.0 / LOOP + k.h * 5.0) - 0.5; let bead = exp(-run * run * 130.0);
  let slim = 0.0022 + 0.0030 * k.h * k.h; let met = soft(k.meets - 0.15, k.meets + 0.1, t);
  let up = (head - s) * size; let drop = exp(-pow((up - 0.014) / 0.013, 2.0)) * (1.0 - met); let low = (s - tail) * size;
  let r = (slim * (1.0 + 1.25 * bead) + 0.0085 * drop + 0.016 * exp(-low / 0.018) * (1.0 - soft(0.0, 0.15, tail)) + 0.007 * exp(-(1.0 - s) * 40.0) * met) * soft(-0.001, 0.010, up + 0.012 * met) * soft(0.0, 0.03 * soft(0.0, 0.02, tail) + 1e-4, low + 1e-4);
  let out = normalize(cross(way, eye - p)); let x = c.x * 2.0 - 1.0; let least = least_at(eye, p);
  o.world = p + sway + out * x * max(r, least); o.uv = vec2<f32>(x, min(r / least, 1.0)); o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}

// Where the rings meet in one plane the line runs across the gaps between them.
fn bridge_vertex(v: u32, i: u32, eye: vec3<f32>) -> Flat {
  let t = now(); var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0); let g = GAPS[i]; let k = i32(g.z); let kick = hash1(f32(i));
  let grow = soft(HOLD.x - 0.7 + 0.4 * kick, HOLD.x - 0.1 + 0.4 * kick, t); let at_s = share(mix(g.x, g.y, 0.5)); let gone = drained(at_s);
  if (grow <= 0.0 || gone >= 1.0) { return o; }
  let q = quad(v); let j = (f32(v / 6u) + q.y) / 14.0; let x = q.x * 2.0 - 1.0; let far = abs(j - 0.5) * 2.0; if (far < 1.0 - grow) { return o; }
  let at = bm_ro_at(mix(g.x, g.y, j)); let way2 = normalize(bm_ro_way(mix(g.x, g.y, j)) * sign(g.y - g.x));
  let m0 = pose(k - 1); let m1 = pose(k); if (dot(m0[2], m1[2]) < 0.995) { return o; }
  let m = m0; let z = THICK + 0.0015 - 0.004 * (1.0 - far * far);
  let p = HUB + mix(m0 * vec3<f32>(at, z), m1 * vec3<f32>(at, z), soft(0.0, 1.0, select(1.0 - j, j, length(bm_ro_at(g.x)) > length(bm_ro_at(g.y))))) - vec3<f32>(0.0, 0.005 * (1.0 - far * far), 0.0);
  let way = m * vec3<f32>(way2, 0.0); let out = normalize(cross(way, eye - p)); let w = CUT * (0.66 + 0.44 * far * far + 0.10 * sin(kick * 40.0 + t * 3.0) * (1.0 - far)) * mix(0.3, 1.0, grow) * (1.0 - gone) * (0.86 + 0.40 * swell(at_s).x);
  o.world = p + out * x * w; o.uv = vec2<f32>(x, swell(share(mix(g.x, g.y, j))).z); o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}
fn least_at(eye: vec3<f32>, p: vec3<f32>) -> f32 { return min(length(eye - p), 6.0) * 2.0 * WIDE / (u.u0.z * u.u1.z) * 0.62; }

// The fall ---------------------------------------------------------------------------------
// Blood that has run to a low place sags there as a sheet. The sheet thins, opens and is gone; five
// strings of very different weight hang on under it, and only they draw into drops. Sheet and strings
// are one surface with a height, so that they run into each other and mirror like one liquid.
const PLACES: f32 = 2.0 * THREADS;
const MANY: u32 = 5u;
struct Strand { x: f32, r: f32, waits: f32, lasts: f32, h: f32 }
fn sag_wide(g: vec4<f32>) -> f32 { return clamp(sqrt(0.10 / g.z), 0.06, 0.15) * (0.72 + 0.75 * hash1(g.x * 9.0 + g.y * 5.0)); }
fn sag_starts(i: u32) -> f32 { return FALL + 0.10 + 0.62 * hash1(f32(i) * 5.3 + 1.0); }
fn strand(i: u32, j: u32) -> Strand {
  let id = f32(i * MANY + j); let h = vec4<f32>(hash1(id * 1.7), hash1(id * 2.9 + 4.0), hash1(id * 3.7 + 9.0), hash1(id * 0.9 + 14.0)); let g = SAGS[i];
  let main = j == (i * 2u + 1u) % MANY; let heavy = select(h.y * h.y * h.y * 0.75, 0.80 + 0.20 * h.y, main);
  let x = ((f32(j) + 0.5 + 0.75 * (h.x - 0.5)) / f32(MANY) * 2.0 - 1.0) * 0.92;
  return Strand(x, mix(0.0034, 0.0165, heavy) * sqrt(g.w / 0.165), 0.34 * (1.0 - heavy) * h.z + 0.10 * abs(x), 0.75 + 0.70 * h.w + 0.35 * heavy, h.z);
}
// Sheets and strings are drawn together sideways as they fall.
fn narrows(d: f32) -> f32 { return 1.0 - 0.42 * soft(0.0, 0.85, d); }
// Lean of a sheet out from the metal.
fn sag_out(i: u32, x: f32, d: f32) -> f32 { let h = hash1(f32(i) * 8.1 + 3.0); return THICK + 0.012 + (0.05 + 0.16 * h) * d * (0.4 + 0.6 * d) + (h - 0.5) * 0.9 * x * soft(0.0, 0.7, d); }
struct Wet { s: f32, r: f32 }
fn joined(a: Wet, b: Wet, k: f32) -> Wet { let h = max(k - abs(a.s - b.s), 0.0) / k; return Wet(max(a.s, b.s) + h * h * k * 0.25, mix(a.r, b.r, soft(-k, k, b.s - a.s))); }
// Middle of a string at a depth. They sway a little more the longer they fall.
fn string_at(k: Strand, wide: f32, d: f32, age: f32, run: f32) -> f32 { return k.x * wide * narrows(d) + 0.010 * age * sin(run * 6.0 + k.h * 40.0); }
// How far inside the liquid a place is, and how thick it stands there. d is the way down.
fn hanging(i: u32, x: f32, d_: f32, t: f32) -> Wet {
  let g = SAGS[i]; let wide = sag_wide(g); let since = t - sag_starts(i); let across = x / wide;
  let raw = d_ + 0.5 * g.z * min(across * across, 1.6) * wide * wide; let d = max(raw, 0.0); let age = bm_fall_lands(d); let speed = BM_FALL.y + BM_FALL.x * age;
  var all = Wet(-1.0, 0.004); var before = 0.0; var waits = 0.0;
  for (var j = 0u; j < MANY; j++) {
    let k = strand(i, j); let run = since - k.waits - age; let at = string_at(k, wide, d, age, run);
    if (j > 0u) {
      // The web to the string before. Its lower edge is an arch. It comes down with the strings, thins,
      // and draws back up to the metal.
      let h = vec3<f32>(hash1(f32(i * 9u + j) * 2.3), hash1(f32(i * 9u + j) * 4.1 + 2.0), hash1(f32(i * 9u + j) * 6.7 + 5.0)); let u_ = clamp((x - before) / max(at - before, 1e-4), 0.0, 1.0); let m = 2.0 * u_ - 1.0;
      let fell = bm_fall_down(max(since - max(k.waits, waits) * 0.6, 0.0)); let most = 0.16 + 0.42 * h.x * sqrt(g.w / 0.165); let torn = 0.40 + 0.45 * h.y;
      let low = most * (1.0 - exp(-fell / most)) * (1.0 - soft(torn, torn + 0.55, since)) * (0.62 + 0.75 * m * m * abs(m));
      var web = min((low - d) * 0.75, min(x - before, at - x) + 0.004);
      // In some it opens in the middle first.
      let old = since - 0.18 - 0.14 * h.z; if (h.z > 0.35 && old > 0.0) { let q = vec2<f32>(x - mix(before, at, 0.35 + 0.3 * h.y), (d - 0.02 - most * 0.30 - 0.5 * old * old) * 0.55); web = min(web, length(q) - 0.10 * old); }
      let fold = bm_vnoise(vec2<f32>(x * 26.0 + f32(i) * 11.0, (since - age) * 2.2)); let bare = soft(torn - 0.25, torn + 0.4, since);
      all = joined(all, Wet(web, mix(0.0040 + 0.0070 * fold + 0.0052 * (1.0 - m * m), 0.0022, bare) + 0.0045 * exp(-max(web, 0.0) / 0.010)), 0.012);
    }
    before = at; waits = k.waits;
    let cell = 0.085 + 0.07 * k.h; let c = run / cell; let mid = (floor(c) + 0.5) * cell; let y = fract(c) - 0.5; let end = run / k.lasts;
    let gather = bm_fall_gathered(since - k.waits - mid - 0.10 * hash1(floor(c) * 3.3 + k.h * 50.0));
    // The front is a heavy drop. What follows thins until it is a hair.
    var r = k.r * (1.0 + 1.10 * exp(-run * run * 700.0)) * mix(1.0, 0.22, soft(0.05, 0.9, end)) * (0.82 + 0.36 * bm_vnoise(vec2<f32>(run * 9.0, k.h * 60.0))) / sqrt(1.0 + 0.40 * speed);
    let round_ = clamp(3.4 * r / (cell * speed), 0.10, 0.55); let own = y / (1.0 + (round_ - 1.0) * gather); let ball = max(1.0 - 4.0 * own * own, 0.0); r *= pow(ball + 1e-5, 0.5 * soft(0.0, 0.30, gather)) * (1.0 + 0.35 * gather);
    // At the top it widens into what feeds it.
    r += 0.65 * k.r * exp(-d / 0.026) * (1.0 - end);
    let ends = min(run, k.lasts - run) * speed; let s = r - length(vec2<f32>(x - at - 0.008 * (hash1(floor(c) * 1.9 + k.h * 9.0) - 0.5) * gather * gather, max(r - ends, 0.0) * 0.6));
    if (ends > -r) { all = joined(all, Wet(select(s, -0.02, abs(own) > 0.5 && gather > 0.0), max(r, 0.001)), 0.020 * (1.0 - 0.85 * gather)); }
  }
  all.s = min(all.s, raw + 0.014); return all;
}
fn stands(w: Wet) -> f32 { let s = clamp(w.s, 0.0, w.r); return sqrt(s * (2.0 * w.r - s)); }
fn hang_vertex(v: u32, i: u32) -> Flat {
  var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0); let since = now() - sag_starts(i); if (since < 0.0 || since > 3.9) { return o; }
  let c = quad(v); let g = SAGS[i]; let wide = sag_wide(g) + 0.04; let deep = HUB.y + g.y + 0.02; let x = (c.x * 2.0 - 1.0) * wide; let d = mix(-0.09, deep, (f32(v / 6u) + c.y) / 14.0);
  o.world = HUB + vec3<f32>(g.x + x, g.y - d, sag_out(i, x, max(d, 0.0))); o.uv = vec2<f32>(x, d); o.a = vec3<f32>(f32(i), 0.0, 0.0); o.at = to_screen(o.world); return o;
}
@vertex fn vs_hang(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return hang_vertex(v, i); }
@vertex fn vs_hang_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { var o = hang_vertex(v, i); if (o.at.z < 1.9) { o.at = to_screen(down(o.world)); } return o; }
struct Shadow { @builtin(position) at: vec4<f32>, @location(0) z: f32, @location(1) q: vec3<f32> }
@vertex fn vs_hang_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Shadow {
  let o = hang_vertex(v, i); if (o.at.z > 1.9 && o.at.w == 1.0) { return Shadow(o.at, 0.0, vec3<f32>(0.0)); } let k = darkened(o.world); return Shadow(k.at, k.z, vec3<f32>(o.uv, o.a.x));
}
@fragment fn fs_hang_shade(in: Shadow) -> @location(0) vec4<f32> { if (hanging(u32(in.q.z + 0.5), in.q.x, in.q.y, now()).s < 0.0010) { discard; } return vec4<f32>(in.z, 0.0, 0.0, 1.0); }
fn hang_colour(in: Flat, eye: vec3<f32>, px: f32) -> vec4<f32> {
  let i = u32(in.a.x + 0.5); let t = now(); let w = hanging(i, in.uv.x, in.uv.y, t); if (w.s < -0.5 * px || in.world.y < 0.0) { return vec4<f32>(0.0); }
  let e = max(px * 0.6, 0.0008); let h = stands(w); let hx = stands(hanging(i, in.uv.x + e, in.uv.y, t)); let hy = stands(hanging(i, in.uv.x, in.uv.y - e, t));
  let n = normalize(vec3<f32>(-(hx - h) / e, -(hy - h) / e, 1.0)); let v = normalize(eye - in.world);
  // Light comes through only where it is a film.
  let thin = 0.02 + 0.42 * exp(-h / 0.0022) + 0.10 * exp(-h / 0.006);
  // A sheet is wide enough to show the whole pale window behind the camera, softly.
  let m = reflect(-v, n); let pane = soft(0.34, 0.08, abs(m.x + 0.42 - 0.10 * m.y)) * soft(-0.05, 0.30, m.y) * soft(0.95, 0.60, m.y) * soft(0.0, 0.2, m.z);
  return vec4<f32>(blood(in.world + vec3<f32>(0.0, 0.0, h), n, v, thin, 1.0, lit(in.world + lamp() * 0.045, n, in.at.xy)) + COLD * 0.034 * pane * soft(0.001, 0.004, h), soft(-0.5 * px, 0.5 * px, w.s));
}
@fragment fn fs_hang(in: Flat) -> @location(0) vec4<f32> {
  let c = hang_colour(in, eye_at(), length(eye_at() - in.world) * 2.0 * WIDE / (u.u0.z * u.u1.z)); if (c.a <= 0.0) { discard; } return vec4<f32>(haze(c.rgb, in.world) * u.u1.y, 1.0) * c.a;
}
@fragment fn fs_hang_down(in: Flat) -> @location(0) vec4<f32> { let c = hang_colour(in, down(eye_at()), 0.007); if (c.a <= 0.0) { discard; } return vec4<f32>(c.rgb, 1.0) * c.a; }
// Where the first of each string lands the pool throws up a crown, and drops leave its points.
fn landing(i: u32) -> vec4<f32> {
  let a = i % 7u; let g = SAGS[a]; let k = strand(a, (i / 7u) % MANY); let deep = HUB.y + g.y; let x = k.x * sag_wide(g) * narrows(deep);
  return vec4<f32>(HUB.x + g.x + x, 0.006, HUB.z + sag_out(a, x, deep), sag_starts(a) + k.waits + bm_fall_lands(deep) + k.lasts * fract(f32(i) * 0.6180339));
}
@vertex fn vs_crown(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat {
  let t = now(); var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0); var g = landing(i % u32(PLACES)); let again = f32(i / u32(PLACES)); let h = hash1(f32(i) * 1.9);
  let x = (t - g.w - again * (0.13 + 0.25 * h)) / (0.30 + 0.16 * h); if (x < 0.0 || x > 1.0 || fract(h * 13.7) > 0.20) { return o; }
  g.x += 0.05 * (hash1(f32(i) * 4.7) - 0.5); g.z += 0.20 * (hash1(f32(i) * 7.3) - 0.5);
  let c = quad(v); let cell = v / 6u; let a = (f32(cell % 64u) + c.x) / 64.0; let y = (f32(cell / 64u) + c.y) / 4.0; let points = 0.42 + 0.22 * sin(a * TAU * 2.0 + h * 50.0) + 0.75 * pow(0.5 + 0.5 * sin(a * TAU * floor(7.0 + 5.0 * h) + 0.9 * sin(a * TAU * 3.0 + h * 9.0)), 5.0);
  let size = 0.35 + 0.65 * fract(h * 71.0); let wide = (0.010 + 0.052 * sqrt(x)) * size; let tall = 0.100 * x * (1.0 - x) * 2.0 * size * points; let r = wide * (1.0 + 0.30 * y * y * (0.6 + points)); let d = vec3<f32>(cos(a * TAU), 0.0, sin(a * TAU));
  o.world = g.xyz + d * r + vec3<f32>(0.0, tall * y, 0.0); o.uv = vec2<f32>(y, 1.0 - soft(0.75, 1.0, x)); o.a = d; o.b = vec3<f32>(0.0, 1.0, 0.0); o.at = to_screen(o.world);
  return o;
}
@fragment fn fs_crown(in: Flat) -> @location(0) vec4<f32> {
  let v = normalize(eye_at() - in.world); let n = normalize(in.a * sign(dot(in.a, v)) + vec3<f32>(0.0, 0.5 - in.uv.x, 0.0));
  return vec4<f32>(haze(blood(in.world, n, v, 0.10 + 0.50 * in.uv.x * in.uv.x, 1.0, lit(in.world + lamp() * 0.045, n, in.at.xy)), in.world) * u.u1.y, 1.0) * in.uv.y;
}
fn drop_vertex(v: u32, i: u32, eye: vec3<f32>) -> Flat {
  let t = now(); var o: Flat; o.at = vec4<f32>(0.0, 0.0, 2.0, 1.0); let at = landing(i % u32(PLACES)); let id = f32(i);
  let g = vec4<f32>(hash1(id * 3.1), hash1(id * 5.3 + 1.0), hash1(id * 7.7 + 2.0), hash1(id * 1.1 + 3.0)); let up = 0.30 + 0.85 * g.y * g.y; let e = t - at.w - 0.06 - 0.45 * g.w;
  if (e < 0.0 || e > 2.0 * up / BM_FALL.x) { return o; }
  let out_ = (0.05 + 0.30 * g.z) * (1.1 - 0.5 * g.y); let kick = vec3<f32>(cos(g.x * TAU) * out_, up, sin(g.x * TAU) * out_);
  let p = at.xyz + kick * e - vec3<f32>(0.0, 0.5 * BM_FALL.x * e * e, 0.0); let speed = kick - vec3<f32>(0.0, BM_FALL.x * e, 0.0); let r = 0.0016 + 0.0042 * g.w * g.w * g.w;
  let way = normalize(speed); let q = quad(v) * 2.0 - 1.0; let out = normalize(cross(way, eye - p));
  o.world = p + out * q.x * r + way * q.y * r * (1.0 + 0.6 * length(speed)); o.uv = q; o.a = out; o.b = normalize(cross(out, way)); o.at = to_screen(o.world);
  return o;
}
@vertex fn vs_bridge(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return bridge_vertex(v, i, eye_at()); }
@vertex fn vs_string(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return string_vertex(v, i, eye_at()); }
@vertex fn vs_string_down(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { var o = string_vertex(v, i, down(eye_at())); if (o.at.z < 1.9) { o.at = to_screen(down(o.world)); } return o; }
@vertex fn vs_string_shade(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Dark { let o = string_vertex(v, i, lamp() * 40.0); if (o.at.z > 1.9 && o.at.w == 1.0) { return Dark(o.at, 0.0); } return darkened(o.world); }
@vertex fn vs_drop(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Flat { return drop_vertex(v, i, eye_at()); }
fn round_colour(in: Flat, x: f32, eye: vec3<f32>, soft_: f32) -> vec3<f32> {
  let n = normalize(in.a * x + in.b * (sqrt(max(1.0 - x * x, 0.0)) * sign(dot(in.b, eye - in.world))));
  return blood(in.world, n, normalize(eye - in.world), 0.20 + 0.90 * pow(abs(x), 2.0) + 0.12 * soft_, 1.0, lit(in.world + lamp() * 0.045, n, in.at.xy));
}
@fragment fn fs_string(in: Flat) -> @location(0) vec4<f32> { return vec4<f32>(haze(round_colour(in, in.uv.x, eye_at(), 0.0), in.world) * u.u1.y, 1.0) * in.uv.y; }
@fragment fn fs_bridge(in: Flat) -> @location(0) vec4<f32> {
  let v = normalize(eye_at() - in.world); let x = in.uv.x; let n = normalize(in.a * x + in.b * (sqrt(max(1.0 - x * x, 0.0)) * sign(dot(in.b, v))));
  return vec4<f32>(haze(blood(in.world, n, v, 0.03 + 0.34 * pow(abs(x), 5.0), 1.0, lit(in.world + lamp() * 0.045, n, in.at.xy)) + COLD * in.uv.y * (0.09 + 0.16 * in.uv.y * in.uv.y) * soft(0.62, 0.05, abs(x)), in.world) * u.u1.y, 1.0);
}
@fragment fn fs_string_down(in: Flat) -> @location(0) vec4<f32> { return vec4<f32>(round_colour(in, in.uv.x, down(eye_at()), 0.0), 1.0) * in.uv.y; }
@fragment fn fs_drop(in: Flat) -> @location(0) vec4<f32> { if (dot(in.uv, in.uv) > 1.0) { discard; } return vec4<f32>(haze(round_colour(in, in.uv.x / sqrt(max(1.0 - in.uv.y * in.uv.y, 0.02)), eye_at(), 0.0) * 0.6, in.world) * u.u1.y, 1.0); }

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
  let d = line(p / STONE).d * STONE; let r = length(p); let w = 0.034;
  let q = turn2(p, 0.62); let q2 = turn2(p, 1.13);
  var h = 0.010 * (bm_vnoise(q * 9.0) - 0.5) + 0.005 * (bm_vnoise(q2 * 31.0) - 0.5) + 0.0024 * (bm_vnoise(q * 87.0) - 0.5) - 0.0012 * bm_micro_pits2(q, 21.0);
  h -= 0.040 * (1.0 - soft(0.0, w, d));
  let rings = min(abs(r - REACH_UP * STONE - 0.055), min(abs(r - REACH_UP * STONE - 0.085), abs(r - 1.56)));
  h -= 0.010 * (1.0 - soft(0.004, 0.013, rings)) * step(0.0, 1.0);
  // A worn scale runs round the edge, and a crack or two across.
  let a = atan2(p.y, p.x) / TAU * 126.0; let m = abs(fract(a) - 0.5) * TAU * r / 126.0; let tall = select(0.030, 0.075, fract((floor(a) + 0.5) / 9.0) < 0.112);
  h -= 0.008 * (1.0 - soft(0.0035, 0.009, m)) * soft(1.385, 1.392, r) * (1.0 - soft(1.392 + tall, 1.400 + tall, r)) * soft(0.25, 0.5, bm_vnoise(p * 6.0));
  let split = abs(p.x * 0.8 + p.y * 0.35 - 0.62 + 0.16 * (bm_fbm4(p * 3.0) - 0.5)); h -= 0.020 * (1.0 - soft(0.001, 0.007, split)) * soft(0.2, 0.6, r);
  return h;
}
@fragment fn fs_stone(in: Ground) -> @location(0) vec4<f32> {
  let p = in.world.xz; let eye = eye_at(); let v = normalize(eye - in.world); let t = now(); let r = length(p);
  let mark = line(p / STONE); let d = mark.d * STONE;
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
  let pool_ = soft(FALL + 0.85, FALL + 2.5, t) * (1.0 - soft(FALL + 3.1, FALL + 5.9, t));
  let edge = 0.30 * pool_ * (1.0 - 0.55 * abs(p.x) / 1.05) - abs(p.y - 0.09) - 0.10 * (bm_vnoise(p * 11.0) - 0.42) - 0.05 * bm_vnoise(p * 34.0);
  let level = lying(p / STONE, mark.s); let w = 0.0305 * sqrt(max(level, 0.0));
  let ridge = soft(-px, px, w - d) * step(0.02, level); let wet = max(ridge, soft(-px, px * 2.0, edge) * step(0.01, pool_));
  let damp = clamp(stain * 0.5 + 0.35 * soft(0.55, 0.35, old) + soft(-0.12, 0.0, edge) * pool_, 0.0, 1.0);
  let away = max(length(eye - in.world), 0.5);
  if (wet > 0.0) {
    // Rings on the surface where drops fell, and a slow shiver while threads pull.
    var ripple = vec2<f32>(0.0);
    let q = p * 26.0; let cell = floor(q); let own = vec3<f32>(bm_hash22(cell), bm_hash21(cell + 9.0)); let c = fract(q) - 0.5 - (own.xy - 0.5) * 0.4; let far = length(c) + 1e-3;
    let since = t - FALL - 0.95 - own.z * 1.4; if (since > 0.0 && since < 1.2) { ripple = c / far * sin(far * 38.0 - since * 30.0) * exp(-far * 5.0 - since * 3.5) * 0.35 * soft(0.45, 0.0, abs(p.y)); }
    let pull = soft(DRAW.x, 6.0, t) * (1.0 - soft(13.0, 15.5, t));
    ripple += pull * 0.05 * vec2<f32>(sin(p.x * 150.0 + p.y * 40.0 + t * TAU * 60.0 / LOOP), sin(p.y * 140.0 - t * TAU * 47.0 / LOOP));
    let bank = select(vec2<f32>(0.0), normalize(g + 1e-5) * soft(0.6, 1.0, d / max(w, 1e-4)) * 0.45, ridge > 0.5);
    let bn = normalize(vec3<f32>(bank.x + ripple.x, 1.0, bank.y + ripple.y));
    let seen = textureSampleLevel(mirror_layer, clamp_, uv + vec2<f32>(bn.x, -bn.z) * 0.10 / away, 0.0);
    let f = 0.045 + 0.955 * pow(1.0 - max(dot(bn, v), 0.0), 5.0);
    let own_ = blood(in.world, bn, v, 0.02 + 0.45 * soft(0.75, 1.0, d / max(w, 1e-4)) * ridge, 1.0 - 0.7 * seen.a, sun);
    base = own_ + seen.rgb * min(f * 1.7, 0.8);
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
// One wall across the chapel with a pointed arch in it: colour, and how much of the ray it stops.
fn wall(d: vec3<f32>, z: f32, half: f32, spring: f32, thick: f32, light: f32) -> vec4<f32> {
  let eye = eye_at(); let p = eye + d * ((z - eye.z) / min(d.z, -0.05)); let q = eye + d * ((z - thick - eye.z) / min(d.z, -0.05));
  let a = arch(p.xy, half, spring); let b = arch(q.xy, half, spring); let px = 2.0 * WIDE * (eye.z - z) / u.u0.z;
  let row = floor(p.y / 0.36); let bx = abs(fract(p.x / 0.74 + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5) * 0.74; let by = abs(fract(p.y / 0.36) - 0.5) * 0.36;
  let joint = max(soft(0.345, 0.362, bx), soft(0.160, 0.174, by)) * 0.55 * soft(0.40, 0.46, a); let old = bm_vnoise(p.xy * 2.3) * 0.6 + bm_vnoise(p.xy * 9.0) * 0.4;
  // Three rolls round the arch, each lit on the side toward the lamp.
  let roll = a / 0.13; let bend = cos(clamp(fract(roll), 0.0, 1.0) * 3.14159); let in_roll = step(0.0, a) * step(a, 0.39);
  let e = 0.01; let way = vec2<f32>(arch(p.xy + vec2<f32>(e, 0.0), half, spring) - a, arch(p.xy + vec2<f32>(0.0, e), half, spring) - a) / e;
  let face = mix(0.55, 0.10 + 1.7 * pow(max(dot(way * -bend, vec2<f32>(-0.55, 0.83)) * 0.5 + 0.35, 0.0), 1.5), in_roll) * (1.0 - 0.65 * joint) * (0.45 + 1.1 * old);
  let base = vec3<f32>(0.0165, 0.0180, 0.0195) * light * (0.25 + 0.75 * soft(-0.4, 4.2, p.y)) + WARM * 0.010 * light * exp(-pow(p.y / 1.0, 2.0));
  // The thickness of the wall, seen through the arch. The right side faces the lamp.
  let inner = base * (0.20 + 1.5 * soft(0.0, half, q.x) * soft(spring + 1.6, spring - 0.6, q.y)) * (0.5 + 0.9 * bm_vnoise(vec2<f32>(q.y * 7.0, q.x * 3.0)));
  let solid = soft(-px, px, a); return vec4<f32>(mix(inner, base * face, solid), max(solid, soft(-px, px, b)));
}
fn arch(p: vec2<f32>, half: f32, spring: f32) -> f32 { let x = abs(p.x); return select(x - half, length(vec2<f32>(x + half, p.y - spring)) - 2.0 * half, p.y > spring); }
@fragment fn fs_chapel(in: VsOut) -> @location(0) vec4<f32> {
  let d = ray_at(in.uv); let fog = vec3<f32>(0.0052, 0.0060, 0.0068);
  let near_ = wall(d, -2.3, 1.42, 2.15, 0.55, 1.0); let next = wall(d, -4.6, 1.30, 2.10, 0.45, 0.80); let last = wall(d, -7.2, 0.62, 2.30, 0.30, 0.62);
  var c = fog * 0.6; c = mix(c, last.rgb, last.a) * 0.75 + fog * 0.35; c = mix(c, next.rgb, next.a) * 0.88 + fog * 0.22; c = mix(c, near_.rgb, near_.a);
  return vec4<f32>((c + vec3<f32>(0.032, 0.0365, 0.0415) * dust_at(in.at.xy).y) * u.u1.y, 1.0);
}
// What still blood sees above it: the lit dust, stronger toward the lamp.
@fragment fn fs_chapel_down(in: VsOut) -> @location(0) vec4<f32> {
  let x = in.uv.x; let y = 1.0 - in.uv.y;
  return vec4<f32>(vec3<f32>(0.062, 0.058, 0.054) * (0.20 + 0.80 * soft(0.75, -0.85, x)) * soft(2.9, 0.5, y) * (0.8 + 0.4 * bm_vnoise(vec2<f32>(x * 2.0 + y, 3.0))), 0.0);
}
@fragment fn fs_dust(in: VsOut) -> @location(0) vec4<f32> { return vec4<f32>(vec3<f32>(0.0075, 0.0088, 0.0102) * dust_at(in.at.xy).x * u.u1.y, 0.0); }
