// SPDX-License-Identifier: MIT
// Study 37, Chasm Eye. Pilgrims cross a canyon of layered rock toward an eye set deep in the far
// cliff. The beds of the cliff bend round it as lids, and an eclipse stands far behind them. When the
// lids shut, an edge of dark comes down the canyon toward us, and slits open along the joints of the
// walls. Noise comes from cloud-volume.wgsl, the rock from layered-rock.wgsl and the shadow march
// from shadow-march.wgsl. study_37_bake.wgsl draws the rock once, before the first frame. Twenty-eight second loop.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // speed, intensity, detail, study_id
  u2: vec4<f32>,
  u3: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var noise: texture_3d<f32>;
@group(0) @binding(2) var tile: sampler;
@group(0) @binding(3) var clamp_: sampler;
@group(0) @binding(4) var rock_day: texture_2d<f32>;
@group(0) @binding(5) var rock_stone: texture_2d<f32>;
@group(0) @binding(6) var rock_shape: texture_2d<f32>;

struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  let xy = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));
  return VsOut(vec4<f32>(xy * 2.0 - 1.0, 0.0, 1.0), xy);
}

const LOOP_S: f32 = 28.0;
const SHUT: vec2<f32> = vec2<f32>(0.330, 0.430);     // the lids close between these phases
const OPEN: vec2<f32> = vec2<f32>(0.610, 0.740);     // and open between these
const DARK: f32 = 0.412;                             // the dark leaves the cliff
const DAWN: f32 = 0.632;                             // the light leaves the cliff
const TRAVEL: f32 = 0.120;                           // either takes this long to reach us
const GAP: f32 = 0.80;                               // distance between pilgrims
// Two who have stopped beside the path, and the height of each.
const STOPPED = array<vec3<f32>, 2>(vec3<f32>(-0.34, 10.6, 0.19), vec3<f32>(0.36, 14.3, 0.18));

var<private> phase: f32;

// Time -----------------------------------------------------------------------------------

// How far the lids are open, 0 to 1.
fn lids() -> f32 { return 1.0 - smoothstep(SHUT.x, SHUT.y, phase) * (1.0 - smoothstep(OPEN.x, OPEN.y, phase)); }

// When an edge that left the cliff at the given phase passes a distance down the canyon.
fn passes(leaves: f32, z: f32) -> f32 { return leaves + TRAVEL * (1.0 - sqrt(clamp((z + 3.0) / 104.0, 0.0, 1.0))); }

fn edge_at(leaves: f32) -> f32 {
  let x = clamp((phase - leaves) / TRAVEL, 0.0, 1.0);
  return 104.0 * (1.0 - x) * (1.0 - x) - 3.0;
}

// Daylight at a distance down the canyon, with an edge of the given width.
fn day(z: f32, wide: f32) -> f32 {
  let dark = edge_at(DARK);
  let dawn = edge_at(DAWN);
  return max(1.0 - smoothstep(dark - wide, dark + wide, z), smoothstep(dawn - wide, dawn + wide, z));
}

// Along the canyon as the edge sees it: it comes in at a slant.
fn along(p: vec3<f32>) -> f32 { return p.z + 0.40 * p.x + 0.35 * p.y; }

// Pilgrims -------------------------------------------------------------------------------

fn blend(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// A hooded figure one unit tall that faces along z. x is the distance and y the distance to the
// lantern on the staff. look tips the head back.
fn figure(p: vec3<f32>, look: f32, sway: f32) -> vec2<f32> {
  let y = clamp(p.y, 0.0, 1.0);
  let q = p - vec3<f32>(sway * y, 0.0, (0.13 - 0.20 * look) * y * y);
  let hem = 0.26 - 0.17 * pow(y, 0.7) + 0.012 * sin(atan2(q.x, q.z) * 7.0) * (1.0 - y);
  let cloak = max((length(q.xz * vec2<f32>(0.92, 1.0)) - hem) * 0.85, max(q.y - 0.80, -q.y));
  let h = q - vec3<f32>(0.0, 0.86, 0.03 - 0.05 * look);
  let hood = (length(vec3<f32>(h.x, h.y - 0.35 * h.z * (look * 2.0 - 1.0), h.z * 0.78)) - 0.105) * 0.8;
  let s = p - vec3<f32>(0.23, 0.0, 0.17);
  let staff = max(length(s.xz) - 0.014, abs(s.y - 0.56) - 0.56);
  // An arm out to the staff.
  let a = q - vec3<f32>(0.05, 0.62, 0.06);
  let to = vec3<f32>(0.18, 0.0, 0.10);
  let arm = length(a - to * clamp(dot(a, to) / dot(to, to), 0.0, 1.0)) - 0.035;
  let lamp = length(s - vec3<f32>(0.0, 1.13, 0.0)) - 0.045;
  return vec2<f32>(min(min(blend(blend(cloak, hood, 0.10), arm, 0.05), staff), lamp), lamp);
}

// The nearest pilgrim: distance to the figure and to its lantern.
fn pilgrims(p: vec3<f32>) -> vec2<f32> {
  let walk = 3.0 * phase;
  let first = floor(p.z / GAP - walk);
  var d = vec2<f32>(1e3);
  for (var i = 0; i < 2; i++) {
    let id = first + f32(i);
    let own = i32(id - 3.0 * floor(id / 3.0));
    let h = bm_cv_hash33(vec3<i32>(own, 7, 3));
    let z = (id + walk) * GAP + (h.x - 0.5) * 0.22;
    let x = path_x(z) + (h.y - 0.5) * 0.14;
    let tall = 0.170 + 0.030 * h.z;
    let step_ = 0.035 * sin(BM_CV_TAU * (phase * 27.0 + h.x));
    let e = figure((p - vec3<f32>(x, floor_low(x, z) - 0.02, z)) / tall, 0.0, step_) * tall;
    d = min(d, e);
  }
  for (var i = 0; i < 2; i++) {
    let c = STOPPED[i];
    let sx = path_x(c.y) + c.x;
    if (abs(p.z - c.y) < 0.4) {
      let e = figure((p - vec3<f32>(sx, floor_low(sx, c.y) - 0.02, c.y)) / c.z, 1.0, 0.0) * c.z;
      d = vec2<f32>(min(d.x, e.x), min(d.y, e.y));
    }
  }
  return d;
}

// Light on the ground past the pilgrims, 0 to 1.
fn past(p: vec3<f32>) -> f32 {
  let l = normalize(EYE - p);
  var s = bm_sh_start(0.015);
  for (var i = 0; i < 18 && bm_sh_go(s, 0.9); i++) { s = bm_sh_step(s, pilgrims(p + l * s.x).x, 55.0, 0.02, 0.15); }
  return bm_sh_light(s);
}

// The pilgrims themselves: colour and cover.
fn walkers(rd: vec3<f32>, far: f32, px: f32) -> vec4<f32> {
  if (rd.y > -0.004) { return vec4<f32>(0.0); }
  // They stand between the floor and one unit above it.
  var t = max((0.95 - CAM.y) / rd.y, 3.0);
  let end = min(far + 0.05, 58.0);
  var best = 1e3;
  var at = t;
  for (var i = 0; i < 56 && t < end; i++) {
    let p = CAM + rd * t;
    let side = abs(p.x - path_x(p.z)) - 0.62;
    if (side > 0.25) { t += side * 0.40; continue; }
    let d = pilgrims(p).x;
    if (d / t < best) { best = d / t; at = t; }
    if (d < px * t * 0.25) { best = -1.0; break; }
    t += min(d, 0.22) * 0.9;
  }
  let cover = clamp(0.5 - best / px, 0.0, 1.0);
  if (cover <= 0.0) { return vec4<f32>(0.0); }
  let p = CAM + rd * at;
  let foot = px * at;
  let e = max(foot, 0.004);
  let k = vec2<f32>(1.0, -1.0);
  let n = normalize(k.xyy * pilgrims(p + k.xyy * e).x + k.yyx * pilgrims(p + k.yyx * e).x
    + k.yxy * pilgrims(p + k.yxy * e).x + k.xxx * pilgrims(p + k.xxx * e).x);
  let l = normalize(EYE - p);
  let light = day(along(p), 0.22 + 0.015 * p.z);
  let r = max(pilgrims(p).y, 0.0);
  let c = vec3<f32>(0.085, 0.066, 0.052);
  // Low light from ahead catches the edges of the cloaks.
  let rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.0);
  var col = c * mix(NIGHT, SUN * SUNLIGHT * 0.8 * max(dot(n, l), 0.0) + SHADE * 0.30 + SUN * rim * 0.9, light);
  let warm = vec3<f32>(1.0, 0.60, 0.20);
  col += c * warm * (1.0 - 0.9 * light) * 0.10 / (0.010 + r * r * 4.0);
  col += warm * smoothstep(foot, -foot * 0.5, r - 0.002) * mix(6.0, 1.4, light);
  let h = haze_at(rd, at);
  return vec4<f32>(col * h.a + h.rgb, cover);
}

// The far cliff --------------------------------------------------------------------------
// A plane with relief, and an opening of real depth. q is measured from the eye.

// The lower and upper edges of the opening. Shut, they meet along one line.
fn edges(x: f32, open: f32) -> vec2<f32> {
  let v = clamp(x / LID.x, -1.0, 1.0);
  let a = 1.0 - v * v;
  let rough = tap(vec3<f32>(x * 0.055, 0.8, 0.2), 0.0);
  let meet = -2.1 * a * a + (rough.r - 0.42) * 0.7 * a;
  let up = LID.y * pow(a, 1.35) * (1.0 - 0.16 * v) + (rough.g - 0.42) * 1.6 * a;
  let low = -LID.z * a * a + (rough.r - 0.42) * 1.0 * a;
  return vec2<f32>(mix(meet, min(low, meet), open), mix(meet, max(up, meet), open));
}

fn bend(q: vec2<f32>, open: f32) -> vec3<f32> {
  let e = edges(q.x, open);
  let b = bm_lr_bend(q.y - (e.x + e.y) * 0.5, (e.x - e.y) * 0.5, (e.y - e.x) * 0.5, 4.5);
  return vec3<f32>(b, select(-1.0, 1.0, q.y > (e.x + e.y) * 0.5));
}

// A rounded roll of stone between two distances from the opening.
fn roll(d: f32, a: f32, b: f32) -> f32 {
  let x = clamp((2.0 * d - a - b) / (b - a), -1.0, 1.0);
  return sqrt(1.0 - x * x);
}

// The thickness of each lid. The upper one is longer when it is down.
fn lid_size(side: f32, open: f32) -> f32 { return select(0.62, 1.0 + 0.75 * (1.0 - open), side > 0.0); }

// The lids alone: two folds each, and a hollow round them.
fn lid_shape(b: vec3<f32>, x: f32, open: f32) -> f32 {
  let k = lid_size(b.z, open);
  let hollow = -2.2 * exp(-pow((b.y - 6.0 * max(k, 1.0)) / 2.6, 2.0));
  return ((roll(b.y, -0.3, 2.3 * k) * 1.9 + roll(b.y, 2.3 * k, 4.3 * k) * 1.1) * k + hollow) * smoothstep(1.30, 0.55, abs(x) / LID.x);
}

// How far the cliff stands toward us.
fn relief(q: vec2<f32>, open: f32) -> f32 {
  let b = bend(q, open);
  let n = tap(vec3<f32>(q * vec2<f32>(0.030, 0.014), 0.23), 0.0);
  let bed = bm_lr_beds((b.x + (n.a - 0.5) * 1.4) * 0.62, 31, 0.14).x * 0.75 + bm_lr_beds(b.x * 2.3, 47, 0.2).x * 0.14;
  return bed + n.g * 1.5 + lid_shape(b, q.x, open);
}

// Daylight on the far cliff and in the sky. Both edges spread from the eye before they set out.
fn far_day(d: vec2<f32>) -> f32 {
  let q = (d * EYE.z + CAM.xy - EYE.xy) * vec2<f32>(0.55, 1.0);
  return day(84.0 - 1.1 * min(length(q), 22.0), 14.0);
}

fn sky(d: vec2<f32>) -> vec3<f32> {
  let n = tap(vec3<f32>(d * vec2<f32>(0.35, 0.9), 0.5), 1.0);
  let c = mix(HAZE * 0.95, vec3<f32>(0.88, 0.86, 0.80), smoothstep(0.1, 0.55, d.y)) * (0.84 + 0.32 * n.a);
  return mix(NIGHT * 1.5, c, far_day(d));
}

// Colour, and how clear the air is in front of it.
fn far_cliff(d: vec2<f32>, px: f32) -> vec4<f32> {
  let open = lids();
  let light = far_day(d);
  let turn = vec2<f32>(0.990, 0.139);
  let r = d * EYE.z + CAM.xy - EYE.xy;
  let q = vec2<f32>(r.x * turn.x + r.y * turn.y, r.y * turn.x - r.x * turn.y);
  let e = px * EYE.z;
  let b = bend(q, open);
  if (b.y < -0.05) {
    // Through the thickness of the cliff. We look up, so the underside of the upper lid shows.
    let slope = vec2<f32>(d.x * turn.x + d.y * turn.y, d.y * turn.x - d.x * turn.y);
    var deep = DEEP;
    var last = -b.y;
    for (var i = 1; i <= 14; i++) {
      let s = DEEP * f32(i) / 14.0;
      let in_ = -(bend(q + slope * s, open).y + 0.09 * s);
      if (in_ < 0.0) { deep = s - DEEP / 14.0 * (-in_) / max(last - in_, 1e-4); break; }
      last = in_;
    }
    if (deep < DEEP) {
      let at = q + slope * deep;
      let x = deep / DEEP;
      let grain = bm_lr_beds(deep * 1.6 + at.x * 0.10, 53, 0.2);
      let c = stone(at.x * 0.3 + deep * 0.4) * (0.55 + 0.6 * grain.x);
      // Light comes in from the back and dies toward the mouth.
      return vec4<f32>(c * (SUN * (0.05 + 2.1 * x * x * x) * open + NIGHT), 0.80);
    }
    // The eclipse, far behind.
    let c = q + slope * 9.0 - vec2<f32>(1.9, 2.45);
    let r1 = length(c);
    let ray = tap(vec3<f32>(normalize(c + 1e-4) * 0.35, 0.2 + 0.02 * r1), 0.0);
    let ring = exp(-abs(r1 - DISC) / 0.09) * 6.0 + exp(-max(r1 - DISC, 0.0) / (0.35 + 1.5 * ray.b * ray.b)) * 2.2;
    let air = mix(HAZE * 0.42, HAZE * 1.25, exp(-max(r1 - DISC, 0.0) / 1.8));
    let out = mix(air + SUN * ring, vec3<f32>(0.012, 0.010, 0.010) + SUN * 0.05 * exp((r1 - DISC) / 0.35), smoothstep(DISC + e, DISC - e, r1));
    // The upper lid hangs in front and shades the top.
    return vec4<f32>(out * (0.30 + 0.70 * smoothstep(0.0, 1.6, -b.y)) * mix(0.35, 1.0, open), 0.90);
  }
  let line = tap(vec3<f32>(d.x * 0.42, 0.33, 0.1), 0.0);
  let up = 0.400 + 0.20 * (line.a - 0.5) + 0.06 * exp(-pow((d.x - 0.24) / 0.16, 2.0));
  let top = mix(up, bm_lr_steps(up / 0.022, 0.4) * 0.022, 0.8);
  if (d.y > top + px) { return vec4<f32>(sky(d), 0.55); }
  let s = 0.14;
  let h = relief(q, open);
  let n = normalize(vec3<f32>(h - relief(q + vec2<f32>(s, 0.0), open), h - relief(q + vec2<f32>(0.0, s), open), s * 1.5));
  let mask = smoothstep(1.30, 0.55, abs(q.x) / LID.x);
  let thick = lid_size(b.z, open);
  // Creases hold shade: between the folds, in the hollow, and where the lids meet when shut.
  let crease = 1.0 - mask * (0.60 * exp(-pow((b.y - 2.3 * thick) / 0.28, 2.0)) + 0.35 * exp(-pow((b.y - 4.4 * thick) / 0.5, 2.0)));
  let shut = exp(-b.y / 0.22) * (1.0 - open);
  // The corners run out into cracks.
  let wander = (tap(vec3<f32>(q.x * 0.09, 0.45, 0.7), 0.0).g - 0.42) * 2.4;
  let reach = abs(q.x) / LID.x;
  let crack = smoothstep(0.80, 0.98, reach) * smoothstep(1.75, 1.05, reach)
    * exp(-abs(q.y - wander * smoothstep(0.85, 1.3, reach)) / (0.09 + 0.16 * smoothstep(1.6, 0.9, reach)));
  // In the dark a little light from above picks out the shape of the lids, not the beds.
  var night = 0.0;
  if (light < 1.0) {
    let g = 0.3;
    let s0 = lid_shape(b, q.x, open);
    let m = normalize(vec3<f32>(s0 - lid_shape(bend(q + vec2<f32>(g, 0.0), open), q.x + g, open), s0 - lid_shape(bend(q + vec2<f32>(0.0, g), open), q.x, open), g * 1.6));
    night = 0.8 + 9.0 * pow(max(m.y, 0.0), 2.0) + 1.2 * max(n.y, 0.0);
  }
  let fill = 0.22 + 0.95 * max(dot(n, normalize(vec3<f32>(-0.45, 0.80, 0.40))), 0.0);
  // The dark takes the colour out of the beds and leaves the shape of the lids.
  let c = mix(vec3<f32>(0.50), stone(b.x * 0.62), 0.25 + 0.75 * light) * crease * (1.0 - 0.85 * max(shut, crack));
  var col = c * fill * mix(NIGHT * night, vec3<f32>(0.62, 0.60, 0.55), light);
  // What gets past the lids runs over the lower one and down the cliff.
  let below = select(0.0, 1.0, b.z < 0.0);
  let spill = below * (1.6 * exp(-b.y / 0.7) + 0.55 * exp(-b.y / 4.5)) * exp(-pow(q.x / 6.2, 2.0)) * (0.20 + 1.1 * max(n.y, 0.0));
  let rim = (1.0 - below) * 0.35 * exp(-b.y / 0.35) * exp(-pow(q.x / 7.0, 2.0));
  col += c * SUN * (spill * 2.4 + rim) * open;
  // Dust falls from the lids as they move.
  let fell = clamp((phase - SHUT.x - 0.03) / 0.16, 0.0, 1.0);
  let curtain = tap(vec3<f32>(q.x * 0.85, q.y * 0.050 + phase * 5.0, 0.9), 0.0).g;
  let under = max(-q.y - 0.8, 0.0);
  col += c * light * 0.35 * smoothstep(0.30, 0.85, curtain) * smoothstep(0.0, 0.6, under) * smoothstep(15.0 * fell, 9.0 * fell - 2.0, under)
    * mask * smoothstep(0.0, 0.2, fell) * (1.0 - smoothstep(0.6, 1.0, fell));
  return vec4<f32>(mix(col, sky(d), smoothstep(top - px, top + px, d.y)), 0.55);
}

// Air ------------------------------------------------------------------------------------

fn haze_at(d: vec3<f32>, t: f32) -> vec4<f32> {
  let mu = max(dot(d, normalize(EYE - CAM)), 0.0);
  let tint = mix(mix(vec3<f32>(0.64, 0.62, 0.60), HAZE * 0.95, smoothstep(0.80, 0.985, mu)), SUN * 1.35, pow(mu, 40.0) * 0.7);
  // With the far end dark the air left in the light turns to plain bone.
  let near = mix(vec3<f32>(0.20, 0.19, 0.18), tint, day(58.0, 6.0));
  var acc = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  let dt = t / 10.0;
  for (var i = 0; i < 10; i++) {
    let p = CAM + d * dt * (f32(i) + 0.5);
    let sigma = 0.0135 * exp(-max(p.y, 0.0) * 0.045) + 0.030 * exp(-max(p.y, 0.0) * 1.1) * smoothstep(9.0, 40.0, p.z);
    acc = bm_cv_step(acc, mix(NIGHT * 0.9, near, day(along(p), 0.6 + dt * 0.6)), sigma, dt);
  }
  return acc;
}

// Slits along the joints of the walls. They open like lids once the dark has passed, and shut
// before the light is back. Only light shows inside.
fn slits(p: vec3<f32>, y: f32, foot: f32) -> f32 {
  let row = floor(y * 0.9 + 0.5);
  let part = tap(vec3<f32>(p.z * 0.085, row * 0.37, p.x * 0.085), 0.0);
  let h = bm_lr_hash(i32(row) * 31 + i32(floor(p.z * 0.16)), 5);
  let z = along(p);
  let a = passes(DARK, z) + 0.010 + 0.030 * h.x;
  let b = passes(DAWN, z) - 0.022 + 0.012 * h.y;
  let wake = smoothstep(a, a + 0.045, phase) * (1.0 - smoothstep(b, b + 0.012, phase));
  if (wake <= 0.0) { return 0.0; }
  // Most are thin; about one in five opens further.
  let half = max(part.g - 0.44, 0.0) * mix(0.12, 0.36, smoothstep(0.78, 0.84, h.y)) * mix(0.45, 1.0, smoothstep(5.0, 18.0, p.z)) * wake;
  let line = (fract(y * 0.9 + 0.5 + (part.a - 0.5) * 0.25) - 0.5) / 0.9;
  let glow = 0.22 + 1.1 * clamp(0.5 - 0.5 * line / max(half, 1e-3), 0.0, 1.0);
  return bm_lr_slit(abs(line), half, foot) * glow + 0.09 * exp(-max(abs(line) - half, 0.0) / 0.10) * smoothstep(0.0, 0.03, half);
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let px = VIEW * 2.0 / u.u0.z;
  let uv = vec2<f32>((in.uv.x - 0.5) * u.u0.y / u.u0.z, in.uv.y - 0.5) * 2.0;
  phase = fract(u.u0.x * u.u1.x / LOOP_S);
  let d = vec3<f32>(uv.x * VIEW, uv.y * VIEW + LIFT, 1.0);
  let len = length(d);
  let rd = d / len;
  let at = vec2<f32>(in.uv.x, 1.0 - in.uv.y);
  let shown = textureSampleLevel(rock_day, clamp_, at, 0.0);
  let cover = shown.a;
  var col = vec3<f32>(0.0);
  var far = EYE.z * len;
  if (cover > 0.002) {
    let flat_ = textureSampleLevel(rock_stone, clamp_, at, 0.0) / cover;
    let shape = textureSampleLevel(rock_shape, clamp_, at, 0.0) / cover;
    far = flat_.a;
    let p = CAM + rd * far;
    let foot = px * far;
    let c = flat_.rgb;
    let light = day(along(p), 0.22 + 0.015 * p.z);
    let up = shape.x;
    var lit = shown.rgb / cover;
    let warm = vec3<f32>(1.0, 0.60, 0.20);
    let side = abs(p.x - path_x(p.z));
    let near = side < 2.2 && p.y < 1.8;
    if (near && side < 1.3 && up > 0.2 && light > 0.005) {
      // The shadows of the pilgrims.
      lit = max(lit - c * SUN * SUNLIGHT * shape.w * (1.0 - past(p)), vec3<f32>(0.0));
    }
    col = mix(c * NIGHT * (0.6 + 0.5 * up) * shape.z, lit, light);
    if (light < 1.0) {
      col += EMBER * slits(p, shape.y, foot) * 1.5 * (1.0 - light) * smoothstep(0.75, 0.45, up) * smoothstep(0.6, 1.2, p.y);
    }
    if (near) {
      // Their lanterns light the ground.
      let r = max(pilgrims(p).y, 0.0);
      col += c * warm * (1.0 - 0.96 * light) * 0.085 / (0.030 + r * r * 2.0) * exp(-r * 2.2) * (0.4 + 0.6 * max(up, 0.0));
    }
    let h = haze_at(rd, far);
    col = col * h.a + h.rgb;
  }
  if (cover < 0.998) {
    let f = far_cliff(d.xy, px);
    let h = haze_at(rd, EYE.z * len);
    let through = mix(h.a, 1.0, f.a * smoothstep(-0.02, 0.12, d.y));
    col = mix(f.rgb * through + h.rgb * (1.0 - through) / max(1.0 - h.a, 1e-4), col, cover);
  }
  let who = walkers(rd, far, px);
  if (who.a > 0.0) { col = mix(col, who.rgb, who.a); }
  return vec4<f32>(max(col, vec3<f32>(0.0)) * u.u1.y, 1.0);
}
