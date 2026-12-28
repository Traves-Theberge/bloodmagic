// SPDX-License-Identifier: MIT
// Study 18, Abyssal Rift. A drowned nave with no floor. A tear hangs in the water at its far end and
// lights the stone ribs. Something longer than the nave rises from below, covers the light and sinks.
// Noise comes from cloud-volume.wgsl. The tear is a line light, so its glow in the water is exact.
// Twenty-four second loop.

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
const EYE: vec3<f32> = vec3<f32>(0.10, 0.10, -9.0);
const VIEW: f32 = 0.47;                                      // half the picture height at distance 1
const WATER: vec3<f32> = vec3<f32>(0.330, 0.150, 0.165);     // loss per unit: red goes first
const PALE: vec3<f32> = vec3<f32>(0.96, 1.0, 0.92);
const BAY: f32 = 1.7;                                        // from one stone rib to the next
const TEAR: vec2<f32> = vec2<f32>(-2.7, 2.9);                // foot and head of the tear

struct Deep {
  phase: f32,
  rise: f32,    // how far the back has come up
  top: f32,     // its height under the tear
  open: f32,    // width of the tear
  lamp: f32,    // brightness of the small lamp
  hang: vec3<f32>,
};

fn deep_at(phase: f32) -> Deep {
  var d: Deep;
  d.phase = phase;
  d.rise = smoothstep(0.30, 0.56, phase) * (1.0 - smoothstep(0.64, 0.90, phase));
  d.top = mix(-5.2, 0.35, d.rise);
  d.open = 1.0 - 0.86 * smoothstep(0.50, 0.59, phase) * (1.0 - smoothstep(0.63, 0.76, phase));
  let flicker = step(0.35, fract(phase * 97.0)) * step(0.2, fract(phase * 61.0));
  d.lamp = mix(1.0, flicker, smoothstep(0.50, 0.545, phase)) * (1.0 - smoothstep(0.560, 0.566, phase)) + smoothstep(0.93, 0.99, phase);
  let swing = 0.05 * sin(BM_CV_TAU * phase * 3.0) + 0.17 * smoothstep(0.38, 0.52, phase) * (1.0 - smoothstep(0.60, 0.92, phase)) * sin(BM_CV_TAU * phase * 9.0);
  d.hang = vec3<f32>(-0.52 + swing, 0.02 + 0.06 * sin(BM_CV_TAU * phase), -3.4);
  return d;
}

fn tap(p: vec3<f32>, foot: f32, cell: f32) -> vec4<f32> {
  return textureSampleLevel(noise, tile, p, bm_cv_lod(foot, cell, 128.0));
}

// The tear -------------------------------------------------------------------------------

// Signed distance to the edge of the tear in its own plane, negative inside.
fn tear_at(p: vec2<f32>, h: Deep, foot: f32) -> f32 {
  let s = clamp((p.y - TEAR.x) / (TEAR.y - TEAR.x), 0.0, 1.0);
  let sway = 0.03 * sin(BM_CV_TAU * h.phase);
  let n = tap(vec3<f32>(p.y * 0.13, 0.3 + sway, 0.2), 0.0, 1.0).a - 0.5;
  let m = tap(vec3<f32>(p.x * 0.5, p.y * 0.55, 0.6 + sway), foot, 1.8).a - 0.5;
  // Torn fibres slant away from the edge, coarse and then fine.
  let slant = vec2<f32>(p.x * 0.9 + p.y * 0.25, p.y * 2.6 - abs(p.x - n * 0.42) * 3.0);
  let k = (tap(vec3<f32>(slant * 1.3, 0.1 + sway), foot * 3.0, 0.30).b - 0.62) * 0.62 + (tap(vec3<f32>(slant * 4.1, 0.7), foot * 3.0, 0.094).b - 0.62) * 0.38;
  let body = pow(max(sin(3.14159265 * pow(s, 0.80)), 0.0), 1.7);
  let wide = (0.235 * body + 0.030 * sqrt(max(body, 0.0))) * h.open;
  let past = max(max(TEAR.x - p.y, p.y - TEAR.y), 0.0);
  return abs(p.x - n * 0.42) - wide * (1.0 + m * 1.3) + k * 0.27 * sqrt(body) * (0.25 + 0.75 * h.open) + past;
}

// Light from the open part of the tear at a point: a line light, met exactly.
fn line_light(p: vec3<f32>, low: f32) -> f32 {
  let d = sqrt(dot(p.xz, p.xz) + 0.02);
  let a = max(TEAR.x + 0.5, low);
  let b = TEAR.y - 0.5;
  if (a >= b) { return 0.0; }
  return (atan((b - p.y) / d) - atan((a - p.y) / d)) / d;
}

// The nave -------------------------------------------------------------------------------

fn arch(p: vec2<f32>, half: f32, lean: f32) -> f32 {
  // Below the spring a straight jamb, above it two arcs that meet in a point.
  if (p.y < 0.0) { return abs(p.x) - half; }
  return length(vec2<f32>(abs(p.x) + lean, p.y)) - (half + lean);
}

fn nave(p: vec3<f32>, fine: bool) -> f32 {
  let x = abs(p.x);
  let bay = floor(p.z / BAY);
  let mid = p.z - (bay + 0.5) * BAY;
  let rib = p.z - round(p.z / BAY) * BAY;
  // Wall with two rows of pointed niches between the ribs.
  let row = p.y + 3.15 - 2.45 * floor((p.y + 4.4) / 2.45);
  let niche = max(arch(vec2<f32>(mid, row - 0.15), 0.46, 0.42), -1.05 - row);
  var d = min(max(2.05 - x, -niche), 2.75 - x);
  // Slim shafts inside each niche.
  d = min(d, length(vec2<f32>(mid, x - 2.22)) - 0.055);
  // Stone ribs: piers that go down out of sight and close overhead in a point.
  let spring = 1.05;
  let over = arch(vec2<f32>(x, p.y - spring), 1.86, 1.0);
  let pier = length(max(abs(vec2<f32>(over, rib)) - vec2<f32>(0.13, 0.10), vec2<f32>(0.0))) - 0.03;
  let roll = length(vec2<f32>(over + 0.17, rib)) - 0.075;
  var r = min(pier, roll);
  // The crown has fallen in places.
  let gone = tap(vec3<f32>(p.x * 0.10, p.y * 0.13, round(p.z / BAY) * 0.37), 0.0, 1.0).a;
  r = max(r, (gone - 0.565) * 3.0 * smoothstep(0.9, 1.8, p.y));
  d = min(d, r);
  if (d < 0.30) {
    let a = tap(p * 0.42, 0.0, 1.0);
    d += (a.g - 0.45) * 0.17 + (a.a - 0.5) * 0.10;
    if (fine) { d += (tap(p * 1.9 + 0.3, 0.0, 0.5).g - 0.45) * 0.050 * u.u1.z; }
  }
  return d;
}

// The back that rises. x: distance. y: place along one plate. z: how near the midline.
fn back_at(p: vec3<f32>, h: Deep, fine: bool) -> vec3<f32> {
  let run = p.z * 1.55 + h.phase * 10.0;
  let sway = 0.22 * sin(p.z * 0.55 + BM_CV_TAU * h.phase * 2.0);
  let hump = 0.42 * sin(p.z * 0.42 - BM_CV_TAU * h.phase * 2.0 + 0.6) - 0.030 * p.z * p.z;
  let q = vec2<f32>(p.x - sway, p.y - (h.top + hump - 1.45));
  let r = length(q);
  let a = atan2(q.x, q.y);
  let worn = tap(vec3<f32>(q * 0.35, p.z * 0.35 + h.phase * 10.0 / 1.55 * 0.35), 0.0, 1.0);
  // Long plates overlap toward the tail, each edge torn a little by the noise.
  let along = run * 0.5 + 0.30 * abs(a) + (worn.a - 0.5) * 0.35;
  let plate = fract(along);
  let keel = pow(abs(sin(a * 5.0 + (worn.a - 0.5) * 1.5)), 0.6);
  let lift = 0.10 * plate * plate * plate + 0.055 * keel + (worn.g - 0.45) * 0.16;
  // Thin spines stand along the midline, no two the same height.
  let nth = floor(run);
  let tall = 0.25 + 0.50 * fract(sin(nth * 12.9) * 43.7);
  let spine = max(1.0 - abs(a) * 1.45 / (0.035 + 0.10 * (1.0 - fract(run))), 0.0) * tall * pow(fract(run), 2.5);
  var hide = 0.0;
  if (fine && r < 2.2) {
    // Wrinkles run round the body, bunched ahead of each plate, and old scars cut across them.
    let at = vec3<f32>(a * 0.55, run * 0.42, 0.3);
    let fold = tap(vec3<f32>(at.x, run * 1.5 + 0.35 * abs(a), 0.5) + vec3<f32>(0.0, worn.a * 0.5, 0.0), 0.0, 0.3);
    let pore = tap(vec3<f32>(a * 2.2, run * 1.9, 0.8), 0.0, 0.2);
    let cut = tap(vec3<f32>(a * 0.42 + run * 0.13, run * 0.10 - a * 0.20, 0.15), 0.0, 1.0).a - 0.5;
    let scar = exp(-abs(cut) / 0.013) * smoothstep(0.40, 0.55, worn.g + 0.08);
    hide = (fold.b - 0.62) * 0.085 * (0.5 + plate) + (pore.g - 0.45) * 0.045 - scar * 0.075;
  }
  return vec3<f32>((r - 1.40 - lift - spine - hide) * 0.50, plate, a);
}

fn scene(p: vec3<f32>, h: Deep, fine: bool) -> f32 {
  var d = nave(p, fine);
  if (h.rise > 0.0) { d = min(d, back_at(p, h, fine).x); }
  return d;
}

fn normal_at(p: vec3<f32>, h: Deep, e: f32) -> vec3<f32> {
  let k = vec2<f32>(1.0, -1.0);
  return normalize(k.xyy * scene(p + k.xyy * e, h, true) + k.yyx * scene(p + k.yyx * e, h, true)
    + k.yxy * scene(p + k.yxy * e, h, true) + k.xxx * scene(p + k.xxx * e, h, true));
}

// Light on stone or plate: the tear at five heights and the lamp.
fn lit(p: vec3<f32>, n: vec3<f32>, v: vec3<f32>, h: Deep, wet: f32, low: f32) -> vec3<f32> {
  var sum = vec3<f32>(0.0);
  for (var k = 0; k < 5; k++) {
    let y = -1.9 + f32(k) * 1.0;
    let to = vec3<f32>(0.0, y, 0.0) - p;
    let d2 = dot(to, to) + 0.05;
    let l = to / sqrt(d2);
    let seen = smoothstep(low - 0.25, low + 0.35, y);
    let facing = max(dot(n, l) * 0.85 + 0.15, 0.0);
    let gloss = pow(max(dot(n, normalize(l + v)), 0.0), 40.0) * wet;
    sum += PALE * exp(-WATER * sqrt(d2)) * (seen * (facing / d2 + gloss * 5.0 / (d2 + 0.5)));
  }
  sum *= 0.62 * (0.12 + 0.88 * h.open);
  let to = h.hang - p;
  let d2 = dot(to, to) + 0.01;
  sum += vec3<f32>(1.0, 0.50, 0.17) * exp(-WATER * sqrt(d2)) * (max(dot(n, to / sqrt(d2)), 0.0) * h.lamp * 0.10 / d2);
  return sum;
}

// Specks that sink through the water, in layers by distance.
fn snow(rd: vec3<f32>, reach: f32, h: Deep, px: f32) -> vec3<f32> {
  var sum = vec3<f32>(0.0);
  for (var k = 0; k < 5; k++) {
    let z = 1.6 + 1.55 * f32(k);
    if (z > reach) { break; }
    let q = EYE + rd * z;
    let cells = 3.2;
    let g = q.xy * cells + vec2<f32>(0.05 * sin(BM_CV_TAU * h.phase + f32(k)), -0.30 * h.rise);
    let id = floor(g);
    let a = bm_cv_hash33(vec3<i32>(vec2<i32>(id), k + 31));
    // Each speck sinks across its cell, fading in at the top and out at the bottom.
    let life = fract(h.phase * (2.0 + floor(a.z * 2.99)) + a.y);
    let d = length(g - id - vec2<f32>(0.12 + 0.76 * a.x, 0.88 - 0.76 * life)) / cells;
    let rad = max(0.0050 + 0.012 * a.z * a.z * a.z, px * z * VIEW * 1.1);
    let spot = 1.0 - smoothstep(rad * 0.3, rad, d);
    let glow = line_light(q, h.top) * 0.16 * h.open + 0.02 * h.lamp / (dot(q - h.hang, q - h.hang) + 0.1);
    sum += PALE * spot * glow * exp(-WATER * (z + length(q.xz)) * 0.8) * (0.5 + 1.8 * a.z) * sin(3.14159265 * life);
  }
  // A few close to the eye, far out of focus. The passing back stirs them.
  let stir = smoothstep(0.36, 0.50, h.phase) * (1.0 - smoothstep(0.66, 0.95, h.phase));
  for (var k = 0; k < 3; k++) {
    let z = 0.55 + 0.42 * f32(k);
    let q = rd.xy / rd.z * z;
    let wave = vec2<f32>(sin(q.y * 9.0 + BM_CV_TAU * h.phase * 7.0 + f32(k)), cos(q.x * 8.0 + BM_CV_TAU * h.phase * 5.0)) * 0.035;
    let cells = 5.2 - 0.9 * f32(k);
    let g = (q + wave * (0.15 + stir)) * cells;
    let id = floor(g);
    let a = bm_cv_hash33(vec3<i32>(vec2<i32>(id), k + 57));
    let life = fract(h.phase * (1.0 + floor(a.z * 1.99)) + a.y);
    if (a.z > 0.62) { continue; }
    let d = length(g - id - vec2<f32>(0.25 + 0.5 * a.x, 0.75 - 0.5 * life)) / cells;
    let rad = 0.010 + 0.022 * a.z * (1.3 - 0.3 * f32(k));
    let disc = smoothstep(rad, rad * 0.72, d) * (0.55 + 0.45 * smoothstep(rad * 0.3, rad * 0.9, d));
    sum += PALE * vec3<f32>(0.42, 0.80, 0.72) * disc * sin(3.14159265 * life) * (0.004 + 0.016 * a.x * a.x) * (0.15 + 0.85 * h.open) * (1.0 - 0.45 * h.rise);
  }
  return sum;
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let px = 1.0 / u.u0.z;
  let uv = vec2<f32>((in.uv.x - 0.5) * u.u0.y / u.u0.z, in.uv.y - 0.5) * 2.0;
  let h = deep_at(fract(u.u0.x * u.u1.x / LOOP_S));
  let bob = 0.012 * sin(BM_CV_TAU * h.phase);
  let rd = normalize(vec3<f32>(uv.x * VIEW - 0.011, uv.y * VIEW + 0.005 + bob, 1.0));
  let jitter = bm_cv_hash33(vec3<i32>(vec2<i32>(in.pos.xy), 9)).x;

  var t = 1.2;
  var hit = false;
  for (var i = 0; i < 80; i++) {
    let d = scene(EYE + rd * t, h, false);
    if (d < 0.0012 * t) { hit = true; break; }
    t += d * 0.78;
    if (t > 17.0) { break; }
  }
  var col = vec3<f32>(0.0);
  if (hit) {
    let p = EYE + rd * t;
    let n = normal_at(p, h, 0.004 + 0.0012 * t);
    let b = back_at(p, h, true);
    let beast = h.rise > 0.0 && b.x < nave(p, true) + 0.004;
    let hollow = clamp(0.25 + scene(p + n * 0.28, h, false) / 0.28 * 0.75, 0.0, 1.0);
    let grain = tap(p * 1.1 + 0.4, px * t, 0.9);
    // Silt settles on what faces up.
    var skin = mix(vec3<f32>(0.10, 0.12, 0.115), vec3<f32>(0.46, 0.48, 0.42), smoothstep(0.25, 0.85, n.y + (grain.g - 0.45)) * 0.8) * (0.45 + 1.1 * grain.g);
    var wet = 0.10;
    var low = h.top;
    if (beast) {
      let worn = smoothstep(0.72, 0.99, b.y);
      skin = mix(vec3<f32>(0.026, 0.031, 0.031), vec3<f32>(0.62, 0.64, 0.56), worn * grain.g);
      wet = 0.85;
      low = h.top - 0.25;
    }
    col = skin * lit(p, n, -rd, h, wet, low) * hollow * hollow * 5.0 * smoothstep(-4.6, -0.2, p.y);
  } else { t = 17.0; }
  col *= exp(-WATER * t);

  // The tear itself, in the plane z = 0.
  let at = -EYE.z / rd.z;
  if (at < t) {
    let p = EYE + rd * at;
    let e = tear_at(p.xy, h, px * at);
    let soft = px * at * 1.2 + 0.004;
    // The back closes the foot of the tear, so no light leaks between its ridges.
    let crest = h.top + 0.42 * sin(0.6 - BM_CV_TAU * h.phase * 2.0) + 0.04;
    let clear = smoothstep(crest - 0.03, crest + 0.03, p.y);
    let inside = smoothstep(soft, -soft, e) * clear;
    let sway = 0.05 * sin(BM_CV_TAU * h.phase);
    let fog = tap(vec3<f32>(p.x * 0.5, p.y * 0.22, 0.4 + sway), px * at, 1.0);
    let far = 0.16 + 1.5 * smoothstep(0.30, 0.75, fog.g * 0.6 + fog.a * 0.5) + 1.6 * exp(-abs(e) / 0.022);
    let strung = tap(vec3<f32>(p.x * 0.7 + p.y * 0.5, p.y * 1.5 - p.x * 0.9, 0.35 + sway * 0.4), px * at, 0.66).a - 0.5;
    let fibre = exp(-abs(strung) / 0.012) * smoothstep(-0.16, -0.01, e);
    let hem = exp(-max(e, 0.0) / 0.035) * 0.9;
    // Undo part of the water's loss so the middle stays near white.
    col = mix(col, PALE * far * (1.0 - 0.85 * fibre) * 1.4 * exp(-WATER * 2.2), inside) + PALE * exp(-WATER * 6.0) * hem * (1.0 - inside) * clear * 1.3;
  }

  // Light in the water: the line light, and shafts that fan out from beyond the tear.
  let source = vec3<f32>(0.25, 1.9, 5.0);
  var acc = vec3<f32>(0.0);
  let n = 34;
  let far = min(t, 13.0);
  let dt = far / f32(n);
  for (var i = 0; i < n; i++) {
    let s = (f32(i) + jitter) * dt;
    let p = EYE + rd * s;
    let murk = tap(vec3<f32>(p.xy * 0.16, p.z * 0.12 + 0.02 * sin(BM_CV_TAU * h.phase)), 0.0, 1.0);
    let thick = 0.20 + 1.9 * smoothstep(0.32, 0.75, murk.a * 0.6 + murk.g * 0.45);
    let away = length(vec2<f32>(p.x, p.z));
    var light = PALE * exp(-WATER * away) * line_light(p, h.top) * 0.0085 * (0.10 + 0.90 * h.open);
    if (p.z < -0.05) {
      let on = source.xy + (p.xy - source.xy) * (source.z / (source.z - p.z));
      let ray = tap(vec3<f32>(on * vec2<f32>(0.9, 0.30), 0.7 + 0.04 * sin(BM_CV_TAU * h.phase)), 0.0, 1.0);
      let gate = smoothstep(0.05, -0.10, tear_at(on, h, 0.05)) * smoothstep(h.top - 0.1, h.top + 0.3, on.y);
      light += PALE * exp(-WATER * (-p.z) * 0.8) * gate * pow(smoothstep(0.35, 0.75, ray.a), 1.5) * 0.15 / (1.0 + 0.10 * p.z * p.z);
    }
    var dust = 0.0;
    if (h.rise > 0.0) {
      // Silt slides off the flanks and hangs below them in curtains.
      let sway = 0.22 * sin(p.z * 0.55 + BM_CV_TAU * h.phase * 2.0);
      let top = h.top + 0.42 * sin(p.z * 0.42 - BM_CV_TAU * h.phase * 2.0 + 0.6) - 0.030 * p.z * p.z;
      let side = abs(p.x - sway);
      let q = vec2<f32>(side, p.y - top + 1.45);
      let skin = length(q) - 1.50;
      let hang = exp(-abs(side - 1.50) / 0.16) * smoothstep(0.3, -0.5, q.y) * exp(min(q.y, 0.0) * 0.45);
      if (skin > -0.1 && (skin < 0.7 || hang > 0.02)) {
        let pour = tap(vec3<f32>(p.x * 0.55, p.y * 0.16 + h.phase * 7.0 + 0.10 * side, p.z * 0.50), 0.0, 0.6);
        let fine = tap(vec3<f32>(p.x * 1.7, p.y * 0.42 + h.phase * 17.0, p.z * 1.3), 0.0, 0.3);
        let heavy = smoothstep(0.32, 0.40, h.phase) * (1.0 - smoothstep(0.54, 0.80, h.phase));
        dust = heavy * (exp(-max(skin, 0.0) / 0.20) * smoothstep(-0.1, 0.02, skin) + 1.4 * hang) * pow(smoothstep(0.40, 0.70, pour.g * 0.6 + fine.g * 0.4 + 0.04), 1.6) * 1.5;
        // It is lit by the tear above the back, and by nothing below it.
        light += PALE * exp(-WATER * away) * dust * 0.036 / (0.25 + away * away * 0.12) * (0.25 + 0.75 * h.open);
      }
    }
    acc += light * exp(-WATER * s) * (thick + 5.0 * dust) * dt;
  }
  col += acc;

  // The lamp and its cable.
  let c = h.hang - EYE;
  let near = dot(c, rd);
  if (near < t) {
    let off = EYE + rd * near - h.hang;
    let d = length(off);
    let warm = vec3<f32>(1.0, 0.52, 0.18) * exp(-WATER * near * vec3<f32>(0.35, 0.8, 1.0));
    col += warm * h.lamp * (6.0 * smoothstep(0.022, 0.008, d) + 0.050 / (1.0 + d * d * 900.0) + 0.030 * exp(-d / 0.14));
    let line = smoothstep(0.004 + px * near * 0.6, 0.001, abs(off.x + off.y * (h.hang.x + 0.52) / 4.0)) * step(0.0, off.y);
    col = mix(col, vec3<f32>(0.0015, 0.0022, 0.0020), line * 0.85);
  }
  col += snow(rd, t, h, px);
  return vec4<f32>(max(col, vec3<f32>(0.0)) * u.u1.y, 1.0);
}
