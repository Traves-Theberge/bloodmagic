// SPDX-License-Identifier: MIT
// Study 37: the canyon. Shared by study_37_bake.wgsl, which draws the rock once, and the study, which
// needs the path and the floor each frame. Both declare noise and tile.

// One unit is ten metres.
const CAM: vec3<f32> = vec3<f32>(0.6, 1.55, 0.0);
const VIEW: f32 = 0.36;
const LIFT: f32 = 0.095;
const EYE: vec3<f32> = vec3<f32>(14.5, 16.0, 60.0);  // the middle of the eye, in the face of the cliff
const LID: vec3<f32> = vec3<f32>(9.6, 4.6, 3.0);     // half width, upper lid, lower lid
const DEEP: f32 = 8.0;                               // thickness of the cliff round the opening
const DISC: f32 = 3.3;
const SUN: vec3<f32> = vec3<f32>(1.0, 0.87, 0.60);
const HAZE: vec3<f32> = vec3<f32>(1.22, 0.92, 0.42);
const SHADE: vec3<f32> = vec3<f32>(0.25, 0.29, 0.36);
const NIGHT: vec3<f32> = vec3<f32>(0.010, 0.012, 0.017);
const SUNLIGHT: f32 = 7.0;
const EMBER: vec3<f32> = vec3<f32>(1.0, 0.70, 0.19);

// Place on the floor, height, half width.
const PILLARS = array<vec4<f32>, 5>(
  vec4<f32>(5.0, 13.5, 2.5, 0.42), vec4<f32>(-0.7, 17.5, 3.5, 0.46), vec4<f32>(3.7, 24.0, 4.0, 0.62),
  vec4<f32>(3.6, 35.0, 3.3, 0.70), vec4<f32>(-2.6, 11.2, 1.7, 0.30));
fn tap(p: vec3<f32>, lod: f32) -> vec4<f32> { return textureSampleLevel(noise, tile, p, lod); }

// Smooth noise worked out at the point, not read from the texture, so a surface built on it has no
// facets. swell is one wave of it, about -1 to 1, and drift two, about 0 to 1.
fn swell(p: vec3<f32>, seed: i32) -> f32 { return bm_cv_gradient(p, 64, seed); }
fn drift(p: vec3<f32>) -> f32 { return 0.5 + 0.55 * (bm_cv_gradient(p * 4.0, 4, 11) + 0.35 * bm_cv_gradient(p * 8.0, 8, 23)); }

// The canyon -----------------------------------------------------------------------------

fn middle(z: f32) -> f32 { return 1.3 * sin(z * 0.115 + 0.4) + 0.0025 * z * z; }
fn path_x(z: f32) -> f32 { return middle(z) - 0.4 + 2.5 * sin(z * 0.27 - 2.9) * smoothstep(48.0, 16.0, z); }

// Height in the beds, which dip a little and sag.
fn dip(p: vec3<f32>, sag: f32) -> f32 { return p.y + 0.035 * p.z - 0.05 * p.x + (sag - 0.5) * 1.1; }

fn floor_low(x: f32, z: f32) -> f32 { return (drift(vec3<f32>(x * 0.040, 0.3, z * 0.040)) - 0.5) * 1.35; }

// Signed distance to the canyon. foot is the width of a pixel there.
fn canyon(p: vec3<f32>, foot: f32) -> f32 {
  let off = p.x - middle(p.z);
  let right = off > 0.0;
  let fold = drift(vec3<f32>(p.z * 0.034 + select(0.0, 0.37, right), 0.2 + p.y * 0.004, 0.02 * off));
  let fin = drift(vec3<f32>(p.z * 0.095 + select(0.0, 0.5, right), 0.6, 0.3)) - 0.5;
  // The left wall is a cliff; the right one is low and broken into fins.
  let back = select(5.3 + 0.07 * p.y + (fold - 0.5) * 1.6 + fin * 1.3, 6.6 + 0.30 * p.y + (fold - 0.5) * 6.0 + fin * 3.4, right) - abs(off);
  let top = select(15.0 + 9.0 * (fold - 0.5), 2.6 + 8.0 * fin + 4.0 * (fold - 0.4), right);
  let low = floor_low(p.x, p.z);

  var pillar = 1e3;
  var run = p.z;
  var side = back;
  var cap = top;
  for (var i = 0; i < 5; i++) {
    let c = PILLARS[i];
    let q = p.xz - c.xy - vec2<f32>(0.16, 0.10) * sin(p.y * vec2<f32>(1.3, 1.9) + c.x);
    let d = length(q) - c.w * (1.45 - 0.95 * clamp(p.y / c.z, 0.0, 1.0)) + 0.42;
    if (max(d, p.y - c.z) < pillar) {
      pillar = max(d, p.y - c.z);
      if (d < back) { side = d; cap = c.z; run = q.x + 0.7 * q.y; }
    }
  }
  let wall = max(back, p.y - top);
  let y = dip(p, fold);
  let heap = 1.1 * max(exp(-max(back, 0.0) * 1.2) - 0.05, 0.0) * smoothstep(0.4, 1.8, abs(off));
  let rough = min(min(wall, pillar) - 1.05, p.y - low - heap * 1.6 - 0.16);
  if (rough > 0.45) { return rough * 0.80; }

  let crack = 0.20 * swell(vec3<f32>(p.x * 0.8, p.y * 0.22, p.z * 0.8), 5) + 0.09 * swell(vec3<f32>(p.x * 2.3, p.y * 0.8, p.z * 2.3), 6);
  // Square ledges, with thin beds scored into them where a pixel is small enough.
  let score = 0.045 * bm_lr_beds(y * 5.2, 47, 0.30).x * smoothstep(0.10, 0.02, foot);
  let face = bm_lr_ledge(side - crack * 0.5 - score, y, run, 0.62, 0.90, 0.025, 31);
  let chip = 0.22 * swell(vec3<f32>(p.x * 1.1, 0.5, p.z * 1.1), 7) + 0.06 * swell(vec3<f32>(p.x * 4.1, 0.5, p.z * 4.1), 8);
  // The floor is worn into low steps, and the path is trodden smooth across them.
  let track = exp(-pow((p.x - path_x(p.z)) / 0.30, 2.0));
  let floor_ = mix(bm_lr_steps(low / 0.15 + chip * 0.9, 0.34) * 0.15 + chip * 0.05, low - 0.02, track);
  // Broken rock lies against the foot of each wall.
  return min(max(face, p.y - cap - crack * 0.6) * 0.72,
    (p.y - floor_ - heap * (0.4 + 1.6 * (crack + 0.42))) * 0.62);
}

// The height that the beds follow at a point.
fn bed_height(p: vec3<f32>) -> f32 {
  let off = p.x - middle(p.z);
  return dip(p, drift(vec3<f32>(p.z * 0.034 + select(0.0, 0.37, off > 0.0), 0.2 + p.y * 0.004, 0.02 * off)));
}

fn stone(y: f32) -> vec3<f32> {
  let t = bm_lr_beds(y, 31, 0.10).w;
  return mix(mix(vec3<f32>(0.50, 0.42, 0.33), vec3<f32>(0.80, 0.73, 0.60), smoothstep(0.05, 0.6, t)), vec3<f32>(0.80, 0.56, 0.14), smoothstep(0.84, 0.92, t) * 0.45);
}
