// SPDX-License-Identifier: MIT
// Shared WGSL math & optics toolkit prepended when createPipeline(..., { stdlib: true }) is used.
// Keeps study shaders compact and eliminates duplicate noise / Bezier / optical sampling helpers.

const BM_PI: f32 = 3.14159265359;
const BM_TAU: f32 = 6.28318530718;

fn bm_hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.5);
  return fract(q.x * q.y);
}

fn bm_hash22(p: vec2<f32>) -> vec2<f32> {
  let q = vec2<f32>(dot(p, vec2<f32>(127.1, 311.7)), dot(p, vec2<f32>(269.5, 183.3)));
  return fract(sin(q) * 43758.5453);
}

fn bm_vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(bm_hash21(i), bm_hash21(i + vec2<f32>(1.0, 0.0)), sm.x),
    mix(bm_hash21(i + vec2<f32>(0.0, 1.0)), bm_hash21(i + vec2<f32>(1.0, 1.0)), sm.x),
    sm.y
  );
}

fn bm_fbm4(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * bm_vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(7.1, 13.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn bm_voro_ridge(p: vec2<f32>, phase: f32) -> f32 {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let o = 0.5 + 0.42 * sin(phase + BM_TAU * bm_hash22(i + g));
      let d = length(g + o - f);
      if (d < f1) { f2 = f1; f1 = d; }
      else if (d < f2) { f2 = d; }
    }
  }
  return 1.0 - smoothstep(0.0, 0.28, f2 - f1);
}

fn bm_sd_qbezier(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> vec2<f32> {
  var dmin = 1e6;
  var tmin = 0.0;
  var prev = a;
  for (var k = 1; k <= 8; k = k + 1) {
    let s = f32(k) / 8.0;
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let pa = pt - prev;
    let ba = curr - prev;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    let d = length(pa - ba * h);
    if (d < dmin) {
      dmin = d;
      tmin = (f32(k - 1) + h) / 8.0;
    }
    prev = curr;
  }
  return vec2<f32>(dmin, tmin);
}

fn bm_fresnel_schlick(cos_theta: f32, f0: vec3<f32>) -> vec3<f32> {
  return f0 + (vec3<f32>(1.0) - f0) * pow(clamp(1.0 - cos_theta, 0.0, 1.0), 5.0);
}

fn bm_sample_cie_spectral(lut_tex: texture_2d<f32>, samp: sampler, nm_norm: f32) -> vec3<f32> {
  return textureSampleLevel(lut_tex, samp, vec2<f32>(clamp(nm_norm, 0.0, 1.0), 0.125), 0.0).rgb;
}

fn bm_sample_blackbody(lut_tex: texture_2d<f32>, samp: sampler, temp_norm: f32) -> vec3<f32> {
  return textureSampleLevel(lut_tex, samp, vec2<f32>(clamp(temp_norm, 0.0, 1.0), 0.375), 0.0).rgb;
}

fn bm_sample_thin_film(lut_tex: texture_2d<f32>, samp: sampler, opd_norm: f32) -> vec3<f32> {
  return textureSampleLevel(lut_tex, samp, vec2<f32>(clamp(opd_norm, 0.0, 1.0), 0.625), 0.0).rgb;
}

fn bm_sample_blue_noise(bn_tex: texture_2d<f32>, samp: sampler, px: vec2<f32>) -> vec4<f32> {
  return textureSampleLevel(bn_tex, samp, px * (1.0 / 64.0), 0.0);
}

// Analytical antiderivative box-filtered periodic square wave (duty in [0,1]) — moire-free without fwidth UB.
fn bm_aa_box_periodic(phase: f32, width: f32, duty: f32) -> f32 {
  let w = max(width, 1e-5);
  let p0 = phase - 0.5 * w;
  let p1 = phase + 0.5 * w;
  let i0 = floor(p0) * duty + clamp(fract(p0), 0.0, duty);
  let i1 = floor(p1) * duty + clamp(fract(p1), 0.0, duty);
  return mix(clamp((i1 - i0) / w, 0.0, 1.0), duty, smoothstep(0.65, 1.15, w));
}

// Divergence-free 2D curl-noise velocity vector from scalar bm_fbm4 streamfunction.
fn bm_curl2(p: vec2<f32>) -> vec2<f32> {
  let e = 0.025;
  let dx = bm_fbm4(p + vec2<f32>(e, 0.0)) - bm_fbm4(p - vec2<f32>(e, 0.0));
  let dy = bm_fbm4(p + vec2<f32>(0.0, e)) - bm_fbm4(p - vec2<f32>(0.0, e));
  return vec2<f32>(dy, -dx) * (1.0 / (2.0 * e));
}

// 8-sample N-rooks rotated-grid supersample pixel offset (idx in 0..7).
fn bm_rgss8_offset(idx: u32) -> vec2<f32> {
  let tbl = array<vec2<f32>, 8>(
    vec2<f32>(-0.4375,  0.0625),
    vec2<f32>(-0.3125, -0.3125),
    vec2<f32>(-0.1875,  0.3125),
    vec2<f32>(-0.0625, -0.0625),
    vec2<f32>( 0.0625,  0.4375),
    vec2<f32>( 0.1875, -0.4375),
    vec2<f32>( 0.3125,  0.1875),
    vec2<f32>( 0.4375, -0.1875)
  );
  return tbl[idx & 7u];
}
