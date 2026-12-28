// SPDX-License-Identifier: MIT
// Study 26, Crimson Storm Vortex. Two lit cloud volumes from cloud-volume.wgsl: a spiral
// storm overhead, marched in spiral coordinates, and a sea of cumulus below it.
// Twelve-second loop: the eye tightens, lightning runs down the arms, the eye breaks open.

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

const LOOP_S: f32 = 12.0;
const EYE: vec2<f32> = vec2<f32>(0.0, 0.196);
const EYE_R: f32 = 0.0235;
const PITCH: f32 = 3.0;
const ARMS: f32 = 8.0;
const TILT: vec2<f32> = vec2<f32>(0.5, 0.8660254); // sin, cos of the storm's lean

struct Storm {
  phase: f32,  // 0..1 round the loop
  tight: f32,  // how far the eye has drawn in
  open: f32,   // how far it has burst
  wave: f32,   // radius of the light front after the burst
  front: f32,  // its strength
};

fn storm_at(phase: f32) -> Storm {
  var s: Storm;
  s.phase = phase;
  s.tight = smoothstep(0.20, 0.50, phase) * (1.0 - smoothstep(0.525, 0.56, phase));
  let after = max(phase - 0.53, 0.0);
  s.open = smoothstep(0.0, 0.035, after) * (1.0 - smoothstep(0.10, 0.40, after));
  s.wave = after * 3.2;
  s.front = step(0.53, phase) * exp(-after * 9.0);
  return s;
}

fn eye_radius(s: Storm) -> f32 { return EYE_R * (1.0 - 0.58 * s.tight + 0.75 * s.open); }

// Strokes: start phase, arm number, first and last ln radius.
const STROKES = array<vec4<f32>, 7>(
  vec4<f32>(0.06, 5.0, -0.9, -1.7),
  vec4<f32>(0.26, 1.0, -0.7, -2.2),
  vec4<f32>(0.35, 4.0, -0.7, -2.6),
  vec4<f32>(0.42, 7.0, -0.6, -2.9),
  vec4<f32>(0.47, 2.0, -0.6, -3.1),
  vec4<f32>(0.505, 5.0, -0.7, -3.3),
  vec4<f32>(0.62, 3.0, -2.4, -0.7),
);
const STROKE_LEN: f32 = 0.085;

// The storm ------------------------------------------------------------------------------

// The funnel recedes along the line of sight, so its rings stay centred on the eye.
fn on_axis(q: vec3<f32>) -> vec3<f32> { return vec3<f32>(q.x, q.y + 0.57735 * q.z, q.z); }

fn throat(r: f32) -> f32 { return 0.018 / (r + 0.045); }

// Where a point lies among the arms.
struct Among {
  q: vec3<f32>,
  r: f32,
  c: vec2<f32>,  // spiral coordinates, in turns; y flows inward and loops
  arm: f32,      // whole numbers are the middles of the broad arms
  warp: f32,
  body: f32,
  patchy: f32,
};

fn among(at: vec3<f32>, s: Storm) -> Among {
  var m: Among;
  m.q = on_axis(at);
  m.r = max(length(m.q.xy), 0.004);
  let wind = 0.10 * s.tight * exp(-m.r * 5.0) - 0.05 * s.open * exp(-m.r * 6.0);
  // The spiral opens out as it nears the eye, as a drain does.
  let drain = 0.15 * log(1.0 + 0.0169 / (m.r * m.r));
  m.c = bm_cv_spiral(m.q.xy, PITCH) + vec2<f32>(wind + drain, -0.5 * s.phase);
  let low = textureSampleLevel(noise, tile, vec3<f32>(m.c.x, m.c.y * 2.0, 0.31), 0.0);
  let mid = textureSampleLevel(noise, tile, vec3<f32>(m.c.x * 3.0, m.c.y * 4.0, 0.7), 0.0);
  m.warp = (low.a - 0.5) * 1.5 + (mid.a - 0.5) * 0.55;
  m.arm = ARMS * m.c.x + m.warp;
  m.body = low.r;
  m.patchy = mid.r;
  return m;
}

// x: signed distance to the cloud. y: 0 in the creases between lobes, 1 on their crowns.
fn arms_sd(m: Among, px: f32, fine: bool) -> vec2<f32> {
  let r = m.r;
  let z = (m.q.z - throat(r)) / (0.018 + 0.085 * r);
  // Broad arms, thin ones between them, and a weave of threads close to the eye.
  let broad = cos(BM_CV_TAU * m.arm);
  let thin = cos(BM_CV_TAU * (2.0 * ARMS * m.c.x + 0.5 - m.warp * 1.3)) * 0.75 + (m.patchy - 0.62) * 1.6;
  let near = smoothstep(0.24, 0.07, r);
  let weave = cos(BM_CV_TAU * (30.0 * m.c.x + m.warp * 2.0)) * 0.5 + 0.5;
  let arm = mix(max(broad, thin), weave, near);
  let gap = 0.80 + 1.7 * (0.5 - m.body) - 0.42 * near;
  var d = r * mix(0.075, 0.030, near) * (gap - arm + 0.9 * z * z);
  if (d > r * 0.14) { return vec2<f32>(d - r * 0.075, 0.0); }
  let foot = px / r;
  let w = m.q.z / r;
  let b1 = textureSampleLevel(noise, tile, vec3<f32>(m.c * vec2<f32>(4.0, 12.0), w * 2.0), bm_cv_lod(foot, 0.5, 128.0)).g;
  d -= r * mix(0.150, 0.05, near) * (b1 - 0.45);
  if (!fine) { return vec2<f32>(d, 0.0); }
  let b2 = textureSampleLevel(noise, tile, vec3<f32>(m.c * vec2<f32>(14.0, 42.0), w * 7.0), bm_cv_lod(foot, 0.142, 128.0));
  d -= u.u1.z * r * (mix(0.085, 0.06, near) * (b2.g - 0.47) + 0.020 * (b2.b - 0.6));
  return vec2<f32>(d, smoothstep(0.30, 0.72, b2.g));
}

// Light from the strokes: x spreads through the cloud, y is the channel itself.
fn strokes_at(m: Among, s: Storm) -> vec2<f32> {
  let l = log(m.r);
  var out = vec2<f32>(0.0);
  for (var i = 0; i < 7; i++) {
    let k = STROKES[i];
    let x = (s.phase - k.x) / STROKE_LEN;
    if (x <= 0.0 || x >= 1.0) { continue; }
    let e = bm_cv_strike(x);
    let head = mix(k.z, k.w, smoothstep(0.0, 0.18, x));
    let along = max(max(min(k.z, head) - l, l - max(k.z, head)), 0.0);
    // Turns off the middle of its arm, then into units of the radius.
    let turn = (fract((m.arm - k.y) / ARMS + 0.5) - 0.5) * BM_CV_TAU / 3.162;
    let jag = textureSampleLevel(noise, tile, vec3<f32>(l * 0.8, k.y * 0.37, k.x), 0.0).ab - 0.5;
    let jog = textureSampleLevel(noise, tile, vec3<f32>(l * 3.7, k.y * 0.21, k.x), 0.0).ag - 0.5;
    let main = abs(turn + jag.x * 0.09 + jog.x * 0.030);
    let fork = abs(turn - jag.x * 0.12 - jog.y * 0.05);
    let depth = (m.q.z - throat(m.r)) / m.r;
    out.x += e * bm_cv_glow(sqrt(main * main + along * along + depth * depth * 0.5), 0.15);
    out.y += e * (bm_cv_glow(length(vec2<f32>(main, along)), 0.009) + 0.35 * bm_cv_glow(length(vec2<f32>(fork, along)), 0.005));
  }
  return out;
}

// Threads between the arms: contour lines of stretched noise, so their width changes along
// them, frayed by billows and torn where the storm is thin. One sample of the disc.
fn lace(m: Among, px: f32) -> f32 {
  let foot = px / m.r;
  let fray = textureSampleLevel(noise, tile, vec3<f32>(m.c * vec2<f32>(26.0, 60.0), 0.4), bm_cv_lod(foot, 0.10, 128.0));
  let bend = (fray.g - 0.45) * 0.16 + m.warp * 0.05;
  let a = textureSampleLevel(noise, tile, vec3<f32>(m.c.x * 5.0 + bend, m.c.y * 6.0, 0.18), 0.0).a - 0.5;
  let b = textureSampleLevel(noise, tile, vec3<f32>(m.c.x * 9.0 + bend, m.c.y * 8.0, 0.83), 0.0).a - 0.46;
  let wide = 0.018 + 0.09 * max(m.patchy - 0.45, 0.0) + foot * 0.8;
  let lines = exp(-pow(a / wide, 2.0)) + 0.7 * exp(-pow(b / (wide * 1.2), 2.0));
  return lines * smoothstep(0.30, 0.60, m.patchy) * smoothstep(0.22, 0.58, fray.g) * smoothstep(0.05, 0.16, m.r);
}

// Where the line of sight meets the middle of the disc.
fn on_disc(p: vec2<f32>) -> vec3<f32> {
  let dq = vec3<f32>(p.x, p.y * TILT.y - TILT.x, p.y * TILT.x + TILT.y);
  var q = vec3<f32>(0.0);
  var z = 0.02;
  for (var i = 0; i < 4; i++) {
    q = vec3<f32>(0.0, TILT.x, -TILT.y) + dq * (z + TILT.y) / dq.z;
    z = throat(length(on_axis(q).xy));
  }
  return q;
}

fn march_storm(p: vec2<f32>, px: f32, s: Storm) -> vec4<f32> {
  let dir = vec3<f32>(p, 1.0);
  let dq = vec3<f32>(dir.x, dir.y * TILT.y - dir.z * TILT.x, dir.y * TILT.x + dir.z * TILT.y);
  let oq = vec3<f32>(0.0, TILT.x, -TILT.y);
  let view = normalize(dq);
  let level = (1.0 - 0.55 * s.tight + 0.9 * s.open) * u.u1.y;
  let core = vec3<f32>(0.0, -0.57735, 1.0) * throat(0.0) * 0.25;
  var t = (-0.075 - oq.z) / dq.z;
  let far = (0.42 - oq.z) / dq.z;
  var acc = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  var was = 1.0;
  var hop = 0.0;
  for (var i = 0; i < 84; i++) {
    let q = oq + dq * t;
    let m = among(q, s);
    let r = m.r;
    let sd = arms_sd(m, px, true);
    let d = sd.x;
    let skin = r * 0.012;
    let grain = r * 0.008 + 0.0003;
    // Step back onto the skin at each entry, so the samples follow the surface and the
    // step length never shows as bands.
    if (d < skin && was > skin * 1.02) {
      t -= hop * (skin - d) / max(was - d, 1.0e-6);
      was = skin;
      hop = 0.0;
      continue;
    }
    if (d < skin) {
      let dens = bm_cv_shell(d, r * 0.024);
      if (dens > 0.003) {
        // Lit from the eye and from beyond the disc, so inner edges and thin edges burn.
        let ld = normalize(normalize(core - q) + 1.7 * view);
        var tau = 0.0;
        var last = 0.0;
        for (var j = 0; j < 4; j++) {
          let reach = r * 0.022 * exp2(f32(j) * 1.15);
          tau += bm_cv_shell(arms_sd(among(q + ld * reach, s), px, j < 2).x, r * 0.024) * (reach - last);
          last = reach;
        }
        tau *= 110.0 / r;
        let front = s.front * exp(-pow((r - s.wave) * 7.0, 2.0)) * 2.6 * (0.12 + 0.88 * sd.y * sd.y);
        let fall = 0.036 / (r + 0.05) + 0.012;
        let rim = pow(bm_cv_scatter(tau, dot(view, ld), 0.6, 0.17), 1.3);
        var light = mix(vec3<f32>(0.52, 0.005, 0.026), vec3<f32>(0.74, 0.050, 0.075), clamp(rim * 0.35, 0.0, 1.0))
          * rim * (fall * 1.35 * level + front);
        light += vec3<f32>(0.075, 0.0010, 0.0050) * (0.25 + sd.y) * (0.35 + 2.2 * fall) * level;
        let hot = strokes_at(m, s).x * (0.06 + 0.60 * sd.y * sd.y + 0.8 * exp(-tau * 0.5));
        light += vec3<f32>(1.0, 0.012, 0.035) * hot * 5.0 + vec3<f32>(1.0, 0.50, 0.46) * hot * hot * 6.0;
        acc = bm_cv_step(acc, light, dens * 70.0 / r, grain);
        if (acc.a < 0.02) { break; }
      }
    }
    was = d;
    hop = max(d * 0.62, grain);
    t += hop;
    if (t > far) { break; }
  }
  return acc;
}

// The sea --------------------------------------------------------------------------------

const TRAVEL: f32 = 4.0; // distance the sea moves in one loop

fn sea_height(p: vec3<f32>) -> f32 {
  let n = textureSampleLevel(noise, tile, vec3<f32>(p.x / 4.0, 0.13, p.z / 4.0), 0.0);
  // Banks lie in rings about a point ahead of us, and the whole sea rises to the sides.
  let bow = p.x * p.x;
  let row = p.z - 0.16 * bow + (n.a - 0.5) * 1.3;
  let crest = 0.5 + 0.5 * cos(BM_CV_TAU * 0.75 * row);
  return -1.02 + 0.46 * crest * crest * (0.40 + n.r) + 0.16 * (n.r - 0.5) + 0.42 * bow / (6.0 + bow);
}

// x: signed distance to the cloud. y: 0 in the creases between domes, 1 on their crowns.
fn sea_sd(p: vec3<f32>, foot: f32, layers: i32) -> vec2<f32> {
  var d = (p.y - sea_height(p)) * 0.62;
  if (d > 0.42) { return vec2<f32>(d - 0.26, 0.0); }
  let b1 = textureSampleLevel(noise, tile, p / 2.0, max(bm_cv_lod(foot, 2.0, 128.0), 2.0)).g;
  d -= 0.30 * (b1 - 0.42);
  if (layers < 2) { return vec2<f32>(d, 0.0); }
  let b2 = textureSampleLevel(noise, tile, bm_cv_turn345(p) / 0.8 + 0.37, max(bm_cv_lod(foot, 0.8, 128.0), 2.3)).g;
  d -= 0.34 * (b2 - 0.45) * mix(1.0, u.u1.z, 0.5) * smoothstep(0.034, 0.010, foot);
  if (layers < 3) { return vec2<f32>(d, 0.0); }
  let b3 = textureSampleLevel(noise, tile, bm_cv_turn345(p.zyx).zyx / 0.2, max(bm_cv_lod(foot, 0.2, 128.0), 2.6)).g;
  d -= 0.095 * (b3 - 0.45) * u.u1.z * smoothstep(0.022, 0.006, foot);
  let close = select(0.0, smoothstep(0.0040, 0.0014, foot), layers > 3);
  var b4 = 0.45;
  if (close > 0.0) {
    let fine = textureSampleLevel(noise, tile, bm_cv_turn345(p) / 0.13 + 0.61, bm_cv_lod(foot, 0.13, 128.0));
    b4 = fine.g;
    // Small billows on the big faces, and threads that fray the outline.
    d -= close * u.u1.z * (0.075 * (fine.g - 0.45) + 0.024 * (fine.b - 0.6));
  }
  let crease = smoothstep(0.24, 0.62, b2) * (0.55 + 0.45 * smoothstep(0.2, 0.6, b3));
  // Up close the light shapes the domes; painted creases would read as stains on stone.
  return vec2<f32>(d, mix(crease, 0.42 + 0.35 * smoothstep(0.2, 0.62, b3) + 0.30 * (b4 - 0.45), 0.8 * close));
}

fn march_sea(dir: vec3<f32>, px: f32, s: Storm) -> vec4<f32> {
  var acc = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  if (dir.y > -0.004) { return acc; }
  let shift = vec3<f32>(0.0, 0.0, -TRAVEL * s.phase);
  // The light sits beyond and above whatever we look at, so every bank is lit from behind.
  let light_dir = normalize(dir + vec3<f32>(0.0, 0.07, 0.0));
  let mu = dot(dir, light_dir);
  let level = (1.0 - 0.62 * s.tight - 0.72 * s.open) * u.u1.y;
  var bolts = 0.0;
  for (var i = 0; i < 7; i++) { bolts += bm_cv_strike((s.phase - STROKES[i].x) / STROKE_LEN); }
  var t = max(0.16 / -dir.y, 0.4);
  var was = 1.0;
  var hop = 0.0;
  for (var i = 0; i < 128; i++) {
    let p = dir * t;
    let foot = px * t;
    let sd = sea_sd(p + shift, foot, 4);
    let d = sd.x;
    let near = smoothstep(4.0, 1.0, t);
    let edge = 0.030 + 0.034 * near + foot * 1.5 + 0.0005 * t * t;
    let grain = 0.0045 + 0.0030 * t;
    let skin = edge * 0.5;
    if (d < skin && was > skin * 1.02) {
      t -= hop * (skin - d) / max(was - d, 1.0e-6);
      was = skin;
      hop = 0.0;
      continue;
    }
    if (d < skin) {
      let dens = bm_cv_shell(d, edge);
      if (dens > 0.003) {
        var tau = 0.0;
        var last = 0.0;
        for (var j = 0; j < 4; j++) {
          let reach = 0.045 * exp2(f32(j) * 1.35);
          tau += bm_cv_shell(sea_sd(p + shift + light_dir * reach, foot, 3 - (j + 1) / 2).x, edge) * (reach - last);
          last = reach;
        }
        tau *= mix(85.0, 42.0, near);
        let spot = select(exp(-pow((t - 6.0) / 3.0, 2.0)), exp(-(t - 6.0) * 0.045), t > 6.0) + 0.13;
        // Each dome carries its own lit edge: where its surface turns away from us and up.
        let h = 0.022 + 1.5 * foot;
        let up = (sea_sd(p + shift + vec3<f32>(0.0, h, 0.0), foot, 4).x - d) / h;
        let away = (sea_sd(p + shift + dir * h, foot, 4).x - d) / h;
        let lip = bm_cv_lip(away, up);
        let crown = clamp(mix(0.30, 0.46, near) + up * mix(0.9, 0.55, near), 0.0, 1.0) * (0.06 + 0.50 * sd.y) + 1.5 * lip * (0.3 + 0.7 * sd.y);
        let rim = bm_cv_scatter(tau, mu, 0.62, 0.20);
        var light = vec3<f32>(0.86, 0.85, 0.92) * (rim * 0.24 + rim * rim * 0.115) * (0.22 + 1.05 * sd.y) * spot * level;
        light += vec3<f32>(0.250, 0.208, 0.255) * crown * (0.20 + spot) * level;
        // The storm's own light: a red front that rolls toward us, and the strokes.
        // It starts under the eye, at the horizon, and spreads from there.
        let lag = s.wave * 22.0 - length(vec2<f32>(p.x * 1.2, p.z - 14.0));
        let front = smoothstep(-2.5, 2.0, lag) * exp(-max(lag, 0.0) * 0.22) * (0.20 + 1.0 * s.open);
        light += vec3<f32>(1.0, 0.012, 0.045) * (rim * 0.30 + crown * 0.22) * front;
        light += vec3<f32>(0.85, 0.20, 0.26) * (rim * 0.12 + crown * 0.35) * bolts * exp(-t * 0.10);
        light = mix(vec3<f32>(0.050, 0.045, 0.053) * max(level, 0.25), light, exp(-max(t - 6.0, 0.0) * 0.075));
        acc = bm_cv_step(acc, light, dens * mix(40.0, 20.0, near) / (1.0 + 0.25 * t), grain);
        if (acc.a < 0.02) { break; }
      }
    }
    was = d;
    hop = select(grain, max(d * 0.62, 0.006 + 0.002 * t + 0.0009 * t * t), d > skin);
    t += hop;
    if (t > 60.0) { break; }
  }
  return acc;
}

// Stars ----------------------------------------------------------------------------------

fn stars(p: vec2<f32>, px: f32, phase: f32) -> f32 {
  var sum = 0.0;
  for (var k = 0; k < 2; k++) {
    let cells = select(17.0, 46.0, k == 1);
    let g = p * cells;
    let id = floor(g);
    let h = bm_cv_hash33(vec3<i32>(vec2<i32>(id), 7 + k));
    let e = bm_cv_hash33(vec3<i32>(vec2<i32>(id), 91 + k));
    if (e.x > select(0.55, 0.42, k == 1)) { continue; }
    let d = length(g - id - 0.15 - 0.7 * h.xy) / cells;
    let mag = h.z * h.z * h.z;
    let rad = max(select(0.0007, 0.00035, k == 1) + 0.0013 * mag * select(1.0, 0.25, k == 1), px * 0.55);
    let tw = 0.8 + 0.2 * sin(BM_CV_TAU * (phase * floor(3.0 + e.y * 9.0) + e.z));
    sum += (1.0 - smoothstep(rad * 0.5, rad * 1.35, d)) * (0.5 + 2.4 * mag) * tw;
  }
  return sum;
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let size = u.u0.yz;
  let px = 1.0 / size.y;
  let p = vec2<f32>((in.uv.x - 0.5) * size.x / size.y, in.uv.y - 0.5);
  let s = storm_at(fract(u.u0.x * u.u1.x / LOOP_S));
  let horizon = -0.178 + 0.42 * p.x * p.x;
  let above = p.y - horizon;

  var col = vec3<f32>(0.0004, 0.0003, 0.0005);
  if (above > -0.010) {
    let q = p - EYE;
    let r = length(q);
    let eye = eye_radius(s);
    let v = march_storm(q, px, s);
    let haze = exp(-max(above, 0.0) * 22.0);
    let disc = smoothstep(eye - px, eye + px, r);
    col += vec3<f32>(0.95, 0.93, 0.98) * stars(p, px, s.phase) * (1.0 - haze) * smoothstep(0.05, 0.09, r);
    let rib = 0.72 + 0.28 * cos(atan2(q.y, q.x) * 96.0) * smoothstep(3.0, 1.1, r / eye);
    let ring = exp(-max(r - eye, 0.0) / (eye * 0.55)) * (1.0 + 2.5 * s.open) * rib;
    col += vec3<f32>(0.56, 0.006, 0.028) * (ring * 0.50 + 0.20 * exp(-r * 13.0) * (1.0 - 0.6 * s.tight));
    let on = among(on_disc(q), s);
    let fall = 0.036 / (on.r + 0.05) + 0.012;
    let lit = (fall * (1.0 - 0.55 * s.tight + 0.9 * s.open) + s.front * exp(-pow((on.r - s.wave) * 7.0, 2.0)) * 0.7) * u.u1.y;
    col += vec3<f32>(0.62, 0.007, 0.030) * lace(on, px) * lit * 5.5;
    col = (col * v.a + v.rgb) * disc;
    let bolt = strokes_at(on, s).y;
    // The channel shows where there is cloud to carry it, and barely in the gaps.
    col += (vec3<f32>(1.0, 0.03, 0.05) + vec3<f32>(1.0, 0.66, 0.58) * bolt * 14.0) * bolt * 2.5 * disc * smoothstep(0.35, 0.95, 1.0 - v.a);
    // Thin grey strata stand over the far edge of the sea.
    let drift = textureSampleLevel(noise, tile, vec3<f32>(p.x * 0.8 + s.phase, above * 7.0 + p.x * p.x, 0.4), 0.0);
    let strata = smoothstep(0.25, 0.80, drift.r + 0.25 * drift.a) * exp(-max(above, 0.0) * 15.0);
    let glow = (1.0 + 2.6 * exp(-max(above, 0.0) * 55.0)) * (1.0 - 0.4 * s.tight);
    col = mix(col, (vec3<f32>(0.026, 0.022, 0.028) * glow + vec3<f32>(0.05, 0.001, 0.004) * s.open) * (0.5 + 1.2 * drift.g), clamp(haze * 0.75 + strata * 0.75, 0.0, 0.94));
  }
  if (above < 0.004) {
    let dir = normalize(vec3<f32>(p.x * 1.25, above * 1.45, 1.0));
    let v = march_sea(dir, px * 1.3, s);
    let level = (1.0 - 0.62 * s.tight - 0.72 * s.open) * u.u1.y;
    let bands = textureSampleLevel(noise, tile, vec3<f32>(p.x * 1.2, 0.16 / (0.03 - above) - s.phase, 0.6), 2.0);
    let sea = vec3<f32>(0.075, 0.069, 0.080) * level * smoothstep(0.25, 0.75, bands.r + 0.35 * bands.g) * v.a + v.rgb;
    col = mix(sea, col, smoothstep(-0.010, 0.004, above));
  }
  return vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
}
