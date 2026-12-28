// SPDX-License-Identifier: MIT
// Study 32: the unseen mourner and the story. Shared by the cloth and the picture. One unit is one
// metre; the mourner kneels at the origin and faces along z.

const STORY: f32 = 28.0;
const SETTLED: f32 = 8.0;                         // the veil has come down
const LIFT: vec2<f32> = vec2<f32>(17.0, 22.0);    // it rises off the head
const LEAVE: f32 = 26.0;                          // the moths go
const HEAD: vec3<f32> = vec3<f32>(0.0, 1.030, 0.175);
const LIMBS: i32 = 15;

fn ease(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

// One breath takes four seconds, 0 to 1: in, slowly out, and a rest. The last one in is deeper.
fn breath(t: f32) -> f32 {
  let p = t - 4.0 * floor(t / 4.0);
  return ease(0.0, 2.0, p) * (1.0 - ease(1.9, 3.9, p)) * (1.0 + 0.6 * step(24.0, t));
}

// How far the crown of the veil is above the head.
fn risen(t: f32) -> f32 {
  let down = 2.9 * pow(1.0 - clamp((t - 0.2) / 6.4, 0.0, 1.0), 1.5);
  return down + 1.95 * ease(LIFT.x, LIFT.y + 0.8, t) + 2.4 * ease(LIFT.y, 29.5, t);
}

// A limb: its two ends, each with a radius.
fn limb(i: i32, t: f32) -> mat2x4<f32> {
  let b = breath(t);
  let up = vec3<f32>(0.0, 0.019, -0.007) * b;
  let hip = vec3<f32>(0.0, 0.465, -0.095);
  let chest = vec3<f32>(0.0, 0.780, -0.045) + up;
  let neck = vec3<f32>(0.0, 0.950, 0.025) + up;
  let head = HEAD + up;
  // The head hangs forward, with the chin down.
  if (i == 0) { return mat2x4<f32>(vec4<f32>(head, 0.096), vec4<f32>(head + vec3<f32>(0.0, -0.085, 0.040), 0.060)); }
  if (i == 1) { return mat2x4<f32>(vec4<f32>(hip + vec3<f32>(-0.060, 0.0, 0.0), 0.106), vec4<f32>(hip + vec3<f32>(0.060, 0.0, 0.0), 0.106)); }
  if (i == 2) { return mat2x4<f32>(vec4<f32>(hip + vec3<f32>(0.0, 0.06, 0.02), 0.092), vec4<f32>(chest, 0.124 + 0.012 * b)); }
  if (i == 3) { return mat2x4<f32>(vec4<f32>(neck + vec3<f32>(-0.145, -0.055, -0.030), 0.062), vec4<f32>(neck + vec3<f32>(0.145, -0.055, -0.030), 0.062)); }
  if (i == 4) { return mat2x4<f32>(vec4<f32>(neck + vec3<f32>(0.0, -0.03, -0.01), 0.056), vec4<f32>(head + vec3<f32>(0.0, -0.02, -0.04), 0.050)); }
  let s = f32((i - 5) / 5) * 2.0 - 1.0;
  let shoulder = neck + vec3<f32>(s * 0.160, -0.070, -0.020);
  let elbow = vec3<f32>(s * 0.195, 0.630, 0.100) + up * 0.6;
  let k = (i - 5) % 5;
  if (k == 0) { return mat2x4<f32>(vec4<f32>(shoulder, 0.046), vec4<f32>(elbow, 0.036)); }
  if (k == 1) { return mat2x4<f32>(vec4<f32>(elbow, 0.036), vec4<f32>(s * 0.016, 0.730, 0.315, 0.028)); }
  // Knees on the floor, hips just off the heels, shins lying behind.
  if (k == 2) { return mat2x4<f32>(vec4<f32>(s * 0.078, 0.420, -0.085, 0.092), vec4<f32>(s * 0.100, 0.100, 0.150, 0.056)); }
  if (k == 3) { return mat2x4<f32>(vec4<f32>(s * 0.100, 0.062, 0.150, 0.050), vec4<f32>(s * 0.085, 0.046, -0.265, 0.034)); }
  return mat2x4<f32>(vec4<f32>(s * 0.085, 0.044, -0.265, 0.034), vec4<f32>(s * 0.075, 0.030, -0.370, 0.022));
}

// Four numbers from 0 to 1 for a moth.
fn hash4(i: u32, k: u32) -> vec4<f32> {
  var x = vec4<u32>(i, k, i ^ 0x9e3779b9u, k + 77u) * vec4<u32>(747796405u, 2891336453u, 1597334677u, 3812015801u) + 1013904223u;
  x = x ^ (x >> vec4<u32>(16u)); x = x * 0x7feb352du; x += x.yzwx; x = x ^ (x >> vec4<u32>(15u)); x = x * 0x846ca68bu; x += x.wxyz; x = x ^ (x >> vec4<u32>(16u));
  return vec4<f32>(x & vec4<u32>(0xffffffu)) / 16777216.0;
}
// A place on a limb and the way out from it. along runs over both round ends, turn is a share of a circle.
fn on_limb(i: i32, along: f32, turn: f32, t: f32) -> mat2x3<f32> {
  let l = limb(i, t);
  let ab = l[1].xyz - l[0].xyz;
  let long = length(ab);
  let axis = ab / long;
  let x = normalize(cross(axis, vec3<f32>(0.31, 0.2, 0.93)));
  let y = cross(axis, x);
  let at = mix(-l[0].w, long + l[1].w, along);
  let q = clamp(at, 0.0, long);
  let r = mix(l[0].w, l[1].w, q / long);
  let past = (at - q) / r;
  let a = turn * 6.28318530718;
  let n = (x * cos(a) + y * sin(a)) * sqrt(max(1.0 - past * past, 0.0)) + axis * past;
  return mat2x3<f32>(l[0].xyz + axis * q + n * (r + 0.004), n);
}
