// SPDX-License-Identifier: MIT
// Study 28, Star Rift Beacon. A star seen down a tunnel of cloud. Each curtain of cloud is a
// cut-out around the star, almost black, with its torn inner edge lit from behind. Noise and
// shaping come from cloud-volume.wgsl. Navy banks stand in front, and the sea reflects the star.
// Twenty-four-second loop: the curtains drift past, the star draws in, then breaks open and a
// ring of light runs out through the curtains and across the water.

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

const LOOP_S: f32 = 24.0;
const STAR: vec2<f32> = vec2<f32>(0.007, 0.236);
const HORIZON: f32 = -0.338;
const CURTAINS: i32 = 17;
const SEEDS: i32 = 6;        // curtains that pass in one loop
const NEAREST: f32 = 0.034;  // opening of the farthest curtain
const STEP: f32 = 1.22;      // each opening against the one behind it

struct Star {
  phase: f32,
  tight: f32, // how far it has drawn in
  open: f32,  // how far it has broken open
  wave: f32,  // radius of the ring of light
  front: f32, // its strength among the curtains
  world: f32, // its strength on the banks and the water, where it lasts longer
};

fn star_at(phase: f32) -> Star {
  var s: Star;
  s.phase = phase;
  s.tight = smoothstep(0.24, 0.44, phase) * (1.0 - smoothstep(0.455, 0.468, phase));
  let after = max(phase - 0.458, 0.0);
  s.open = smoothstep(0.0, 0.014, after) * exp(-after * 9.0) * (1.0 - smoothstep(0.3, 0.5, after));
  s.wave = after * 5.0;
  s.front = step(0.458, phase) * exp(-after * 9.0);
  s.world = step(0.458, phase) * exp(-after * 3.2) * (1.0 - smoothstep(0.26, 0.42, after));
  return s;
}

// Light of the star at radius r, before any cloud.
fn level(s: Star) -> f32 { return (1.0 - 0.72 * s.tight + 0.9 * s.open) * u.u1.y; }

fn front(r: f32, s: Star) -> f32 {
  let x = (r - s.wave) / (0.035 + 0.10 * s.wave);
  return s.front * exp(-x * x);
}

// White gold close to the star, then orange, then a deep red.
fn ember(r: f32) -> vec3<f32> {
  let a = mix(vec3<f32>(1.0, 0.52, 0.22), vec3<f32>(1.0, 0.19, 0.045), smoothstep(0.025, 0.115, r));
  return mix(a, vec3<f32>(0.74, 0.024, 0.018), smoothstep(0.09, 0.24, r));
}

// The star -------------------------------------------------------------------------------

// Four points, the lowest the longest. x: its body and rays. y: the soft light round it.
fn star_light(q: vec2<f32>, s: Star, px: f32) -> vec2<f32> {
  let swell = 1.0 - 0.45 * s.tight + 0.55 * s.open;
  let reach = vec2<f32>(0.040 * swell, select(0.092, 0.150, q.y < 0.0) * (1.0 + 0.5 * s.tight + 1.3 * s.open));
  let e = abs(q) / reach;
  let a = pow(e.x + 1.0e-5, 0.48) + pow(e.y + 1.0e-5, 0.46);
  let body = pow(clamp(1.14 - a, 0.0, 1.0), 1.15) * 34.0;
  let r = length(q * vec2<f32>(1.0, 0.82));
  let thread = exp(-abs(q.x) / (0.0011 + px * 0.6)) * exp(-pow(abs(q.y) / (0.10 + 0.40 * s.open), 2.0)) * (0.25 + 1.2 * s.open);
  let halo = exp(-r / 0.026) * 1.3 + 0.16 * exp(-r / 0.085);
  return vec2<f32>(body + thread, halo * swell);
}

// The curtains ---------------------------------------------------------------------------

struct Edge {
  d: f32,     // distance into the cloud from its torn edge, in openings
  lobe: f32,  // 0 in the creases, 1 on the crowns
  vein: f32,  // threads of light that branch through the cloud
  fray: f32,  // the finest billows, which break the light into threads
  torn: f32,  // slow noise that breaks the light along the edge
};

fn relief(n: vec2<f32>, z: f32, foot: f32) -> vec4<f32> {
  let b1 = textureSampleLevel(noise, tile, vec3<f32>(n * 0.55, z), bm_cv_lod(foot, 1.8, 128.0)).g;
  let b2 = textureSampleLevel(noise, tile, vec3<f32>(n.yx * 1.45 + 0.3, z + 0.37), bm_cv_lod(foot, 0.69, 128.0)).g;
  let b3 = textureSampleLevel(noise, tile, vec3<f32>(n * 3.9 + 0.7, z + 0.11), bm_cv_lod(foot, 0.256, 128.0));
  let b4 = textureSampleLevel(noise, tile, vec3<f32>(n.yx * 10.5 + 0.2, z + 0.71), bm_cv_lod(foot, 0.095, 128.0));
  let fine = ((b3.g - 0.45) * 0.20 + (b4.g - 0.45) * 0.085 + (b4.b - 0.6) * 0.045) * u.u1.z;
  return vec4<f32>((b1 - 0.45) * 0.80 + (b2 - 0.45) * 0.46 + fine, b2, b3.g, b4.g);
}

// Bend the plane before measuring it. Bending tears an edge into inlets and tongues but, unlike
// adding noise to the distance, does not break islands off it.
fn torn(n: vec2<f32>, z: f32, foot: f32) -> vec2<f32> {
  let a = textureSampleLevel(noise, tile, vec3<f32>(n * 0.8, z), 0.0).a - 0.5;
  let b = textureSampleLevel(noise, tile, vec3<f32>(n.yx * 0.8 + 0.5, z + 0.43), 0.0).a - 0.5;
  let c = textureSampleLevel(noise, tile, vec3<f32>(n * 2.7 + 0.2, z + 0.17), bm_cv_lod(foot, 0.37, 128.0)).a - 0.5;
  let d = textureSampleLevel(noise, tile, vec3<f32>(n.yx * 2.7 + 0.8, z + 0.61), bm_cv_lod(foot, 0.37, 128.0)).a - 0.5;
  let e = textureSampleLevel(noise, tile, vec3<f32>(n * 9.0 + 0.4, z + 0.29), bm_cv_lod(foot, 0.111, 128.0)).ab - vec2<f32>(0.5, 0.6);
  return n + vec2<f32>(a, b) * 0.50 + vec2<f32>(c, d) * 0.15 + e * vec2<f32>(0.035, 0.03) * u.u1.z;
}

fn curtain(q: vec2<f32>, open: f32, seed: f32, s: Star, px: f32) -> Edge {
  let churn = 0.05 * vec2<f32>(cos(BM_CV_TAU * s.phase), sin(BM_CV_TAU * s.phase));
  let n = q / open;
  let z = seed * 0.237 + 0.09 + churn.x * 0.5;
  let foot = px / open;
  let r = length(n);
  let low = textureSampleLevel(noise, tile, vec3<f32>(n * 0.21 + churn, z + 0.5), 0.0);
  var e: Edge;
  e.d = r - 1.0 + (low.a - 0.5) * 0.85;
  e.torn = low.r;
  if (e.d < -0.75) { return e; }
  let m = torn(n, z, foot);
  let b1 = textureSampleLevel(noise, tile, vec3<f32>(m * 0.55, z), 0.0).g;
  let b3 = textureSampleLevel(noise, tile, vec3<f32>(m * 3.9 + 0.7, z + 0.11), bm_cv_lod(foot, 0.256, 128.0));
  let b4 = textureSampleLevel(noise, tile, vec3<f32>(m.yx * 10.5 + 0.2, z + 0.71), bm_cv_lod(foot, 0.095, 128.0));
  e.d += length(m) - r + (b1 - 0.45) * 0.52 + ((b3.g - 0.45) * 0.16 + (b3.b - 0.62) * 0.05 + (b4.g - 0.45) * 0.05) * u.u1.z;
  e.lobe = b3.g;
  e.fray = b4.g;
  // Where smooth noise crosses its middle value it draws long threads. Two sets cross and branch.
  let v1 = textureSampleLevel(noise, tile, vec3<f32>(m * 0.95 + 0.6, z + 0.21), 0.0).a - 0.5;
  let v2 = textureSampleLevel(noise, tile, vec3<f32>(m.yx * 1.7 + 0.1, z + 0.83), 0.0).a - 0.5;
  let wide = 0.0040 + 2.2 * foot;
  e.vein = exp(-abs(v1) / wide) * smoothstep(0.45, 0.70, low.r + 0.4 * (b3.r - 0.4)) + 0.6 * exp(-abs(v2) / (wide * 1.6)) * smoothstep(0.50, 0.74, low.r + 0.5 * (b4.g - 0.45));
  return e;
}

fn sky(p: vec2<f32>, s: Star, px: f32) -> vec3<f32> {
  let q = (p - STAR) * vec2<f32>(1.0, 0.84);
  let r = length(q);
  let glow = star_light(p - STAR, s, px);
  let lamp = level(s);
  var col = vec3<f32>(0.0);
  var clear = 1.0;
  let steps = s.phase * f32(SEEDS);
  let whole = i32(floor(steps));
  let part = fract(steps);
  // From the nearest curtain to the farthest.
  for (var i = CURTAINS - 1; i >= 0; i--) {
    let age = f32(i) + part;
    let open = NEAREST * pow(STEP, age) * (1.0 + 0.10 * s.open - 0.05 * s.tight);
    if (r < open * 0.25) { continue; }
    let seed = f32(((i - whole) % SEEDS + SEEDS) % SEEDS);
    let e = curtain(q, open, seed, s, px);
    if (e.d < -0.03) { continue; }
    let aa = max(px / open * 1.2, 0.006);
    let there = smoothstep(-aa, aa, e.d) * smoothstep(0.0, 0.8, age);
    // The torn edge burns as a thread; behind it only the rims of the lobes catch light.
    let gap = smoothstep(0.22, 0.60, e.torn);
    let into = max(e.d, 0.0) * open;
    let fray = smoothstep(0.30, 0.62, e.fray);
    let line = (exp(-into / (0.0011 + px * 0.6)) + 0.22 * exp(-into / 0.005) * fray) * (0.10 + 1.25 * gap);
    let skin = e.vein * (0.25 + 0.9 * fray) * exp(-into / (0.012 + 0.09 * open));
    let deep = exp(-into / 0.030) * (0.4 + e.lobe);
    let fall = 0.016 / (r * r + 0.010) + 0.40;
    let ring = front(r, s);
    let light = (line * 1.0 + skin * 0.62 + deep * 0.016) * fall * lamp
      + (line * 1.5 + skin * 1.2) * ring * 2.4;
    let hue = ember(r / (1.0 + 0.8 * s.open + 1.2 * ring));
    col += clear * there * hue * light;
    clear *= 1.0 - there;
    if (clear < 0.01) { break; }
  }
  // What the openings leave: the bright heart of the tunnel.
  col += clear * ember(r * 0.8) * (0.45 * glow.y + 0.02) * lamp;
  // Light scattered in the air in front of the cloud.
  col += ember(r) * glow.y * 0.36 * lamp;
  let hot = glow.x * u.u1.y;
  col += vec3<f32>(1.0, 0.78, 0.52) * hot * 1.5 * (1.0 - 0.25 * s.tight);
  return col;
}

// The navy banks -------------------------------------------------------------------------

// rgb and what still shows through.
fn banks(p: vec2<f32>, s: Star, px: f32) -> vec4<f32> {
  var col = vec3<f32>(0.0);
  var clear = 1.0;
  for (var k = 0; k < 4; k++) {
    let f = f32(k);
    let size = 0.50 - 0.05 * f;
    // Wider than tall, so the banks lie along the horizon.
    let n = vec2<f32>(p.x / size * 0.62 + 0.30 * sin(BM_CV_TAU * (s.phase + f * 0.31)), (p.y - HORIZON) / size * 1.5);
    let foot = px / size;
    let z = 0.13 + f * 0.29;
    let low = textureSampleLevel(noise, tile, vec3<f32>(n.x, 0.2, z), 1.0);
    let small = textureSampleLevel(noise, tile, vec3<f32>(n.x * 3.0, 0.7, z), 1.0).a - 0.5;
    // Low in front; the farthest climbs at both sides, most at the right.
    let side = smoothstep(0.02, 0.36, p.x) * 0.15 + smoothstep(0.10, 0.38, -p.x) * 0.08;
    let top = 0.036 + 0.050 * f + side * f / 3.0 + (low.a - 0.5) * 0.11 + small * 0.045;
    var d = top - (p.y - HORIZON);
    if (d < -0.08) { continue; }
    let a = relief(n * vec2<f32>(1.0, 1.0) + 0.4, z, foot);
    let b = relief(n + 0.4 + vec2<f32>(0.0, 0.016), z, foot);
    d += a.x * 0.105;
    let there = smoothstep(-px, px, d);
    let lit = smoothstep(0.7, 2.8, (a.x - b.x) / 0.016);
    let line = (exp(-max(d, 0.0) / (0.0012 + px * 0.6)) + 0.5 * exp(-max(d, 0.0) / 0.007) * smoothstep(0.3, 0.6, a.w)) * smoothstep(0.34, 0.62, low.r + 0.25 * (a.y - 0.4));
    let light = (line * 0.62 + lit * smoothstep(0.3, 0.62, a.w) * 0.42 * exp(-max(d, 0.0) * 30.0)) * (0.65 + 0.12 * f);
    let r = length(p - STAR);
    // The ring reaches the farthest bank first and rolls over the nearer ones.
    let x = (r + 0.05 * (3.0 - f) - s.wave) / 0.13;
    let ring = s.world * exp(-x * x);
    let tint = vec3<f32>(0.050, 0.075, 0.108) * (0.75 + 0.25 * level(s));
    let warm = vec3<f32>(1.0, 0.27, 0.085) * (ring * 2.6 + 0.55 * s.open * exp(-r * 2.0)) * u.u1.y;
    let top_face = smoothstep(0.0, 1.8, (a.x - b.x) / 0.016) * exp(-max(d, 0.0) * 16.0) * (0.3 + 0.9 * a.w);
    col += clear * there * (light * (tint + warm) + top_face * warm * 0.13 + vec3<f32>(0.0017, 0.0023, 0.0040));
    clear *= 1.0 - there;
    if (clear < 0.01) { break; }
  }
  return vec4<f32>(col, clear);
}

// The sea --------------------------------------------------------------------------------

fn sea(p: vec2<f32>, s: Star, px: f32) -> vec3<f32> {
  let down = max(HORIZON - p.y, 0.0002);
  // Rows of ripples close up toward the horizon, down to about a pixel.
  let near = down + 0.030;
  let v = log(near / 0.030);
  let x0 = (p.x - STAR.x) * 7.5;
  let row = px / near;
  // Each row reads another slice of the noise, so no column of it repeats down the water.
  let a = textureSampleLevel(noise, tile, vec3<f32>(x0 * 0.21, v * 3.0 - s.phase * 4.0, 0.2 + s.phase + v * 0.61), bm_cv_lod(row, 0.33, 128.0));
  let b = textureSampleLevel(noise, tile, vec3<f32>(x0 * 1.7, v * 17.0 - s.phase * 14.0, 0.6 + s.phase + v * 9.0), bm_cv_lod(row, 0.053, 128.0));
  let c = textureSampleLevel(noise, tile, vec3<f32>(x0 * 4.3 + 0.3, v * 37.0 - s.phase * 25.0, 0.9 - s.phase + v * 21.0), bm_cv_lod(row, 0.023, 128.0));
  let tilt = (a.a - 0.5) * 0.30 + (b.a - 0.5) * 0.75 + (c.a - 0.5) * 1.1;
  let sway = (a.a - 0.5) * 0.10 + (b.r - 0.42) * 0.16 + (c.r - 0.42) * 0.12;
  // A ripple shows the star when its slope carries the line of sight to it.
  let wide = 0.012 + 0.13 * down * (1.0 + 2.0 * s.open);
  let x = (p.x - STAR.x + sway * (0.15 + down * 2.6)) / wide;
  let crest = smoothstep(-0.08, 0.28, tilt);
  let glint = pow(crest, 1.6) / (1.0 + x * x * x * x);
  let fade = exp(-abs(p.x - STAR.x) * 5.5);
  let lamp = level(s);
  let heart = exp(-x * x * 0.7);
  var col = mix(vec3<f32>(0.9, 0.20, 0.06), vec3<f32>(1.0, 0.74, 0.45), heart) * glint * 2.6 * lamp;
  col += vec3<f32>(0.40, 0.030, 0.022) * pow(crest, 2.6) * fade * (0.45 + 0.25 * smoothstep(0.0, 0.10, down)) * lamp;
  // Once over the banks the ring runs across the water toward us, widest where it is nearest.
  let reach = max(s.wave - 0.50, 0.0) * 0.26;
  let y = (down - reach) / (0.014 + 0.30 * reach);
  let ring = s.world * smoothstep(0.46, 0.56, s.wave) * exp(-y * y);
  col += mix(vec3<f32>(1.0, 0.17, 0.045), vec3<f32>(1.0, 0.52, 0.22), heart) * pow(crest, 1.5) * ring * 2.6 * exp(-abs(p.x - STAR.x) * 1.6) * u.u1.y;
  // The line where sky meets water.
  let brim = exp(-down / (0.0022 + px)) * (0.25 + 0.9 * b.g) * exp(-pow(abs(p.x - STAR.x) / 0.24, 2.0));
  col += mix(vec3<f32>(0.8, 0.05, 0.02), vec3<f32>(1.0, 0.6, 0.2), exp(-abs(p.x) * 26.0)) * brim * 0.9 * lamp;
  return col + vec3<f32>(0.0016, 0.0008, 0.0016);
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let size = u.u0.yz;
  let px = 1.0 / size.y;
  let p = vec2<f32>((in.uv.x - 0.5) * size.x / size.y, in.uv.y - 0.5);
  let s = star_at(fract(u.u0.x * u.u1.x / LOOP_S));
  var col: vec3<f32>;
  if (p.y > HORIZON) {
    let bank = banks(p, s, px);
    col = bank.rgb;
    if (bank.a > 0.01) { col += bank.a * sky(p, s, px); }
  } else {
    col = sea(p, s, px);
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
}
