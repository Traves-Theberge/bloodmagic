// SPDX-License-Identifier: MIT
// A soft shadow march, one step at a time, for a shader with its own distance function.
// Generated from bm_sdf3d (shadow_march.blood); edit it there.
//
// Every name starts with bm_sh_. Nothing here declares a binding.

// The state: x is the distance along the ray toward the light, y the light left so far, z the
// last distance to a surface and w the length of the last step.
fn bm_sh_start(t: f32) -> vec4<f32> { return vec4<f32>(t, 1.0, 0.0, 0.0); }

// Whether the march has further to go.
fn bm_sh_go(s: vec4<f32>, reach: f32) -> bool { return s.x < reach && s.y > 0.004; }

// Take in the distance d at s.x and move on. sharp is the hardness of the edge: distance to the
// light over its width. The step is at least grow times the distance gone and at most far. When
// the ray passed closest between two samples, the gap is taken there, so the edge does not band.
fn bm_sh_step(s: vec4<f32>, d: f32, sharp: f32, grow: f32, far: f32) -> vec4<f32> {
  if (d <= 0.0) { return vec4<f32>(s.x, 0.0, d, 0.0); }
  var back = 0.0;
  if (s.w > 0.0) {
    let y = (s.w * s.w + d * d - s.z * s.z) / (2.0 * s.w);
    // Outside the step, or past the sphere, the two samples share no such point.
    if (y > 0.0 && y < min(s.w, d)) { back = y; }
  }
  let near = sqrt(d * d - back * back);
  let light = min(s.y, sharp * near / max(s.x - back, 1.0e-5));
  let stride = clamp(d, grow * s.x + 1.0e-4, far);
  return vec4<f32>(s.x + stride, light, d, stride);
}

// The light at the end, 0 to 1.
fn bm_sh_light(s: vec4<f32>) -> f32 {
  let x = clamp(s.y, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}