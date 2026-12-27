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

fn bm_sq(x: f32) -> f32 {
  return x * x;
}

fn bm_pow_safe(base: f32, e: f32) -> f32 {
  return select(0.0, pow(max(base, 1e-6), e), base > 0.0);
}

fn bm_crimson_agx(intensity: f32) -> vec3<f32> {
  return vec3<f32>(max(intensity, 0.0), 0.0, 0.0);
}

fn bm_cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn bm_safe_norm(v: vec3<f32>) -> vec3<f32> {
  return v * inverseSqrt(max(dot(v, v), 1e-14));
}

// Columns: (T, N, B), right-handed pole-safe tangent basis.
fn bm_bishop_frame(tangent: vec3<f32>, ref_up: vec3<f32>) -> mat3x3<f32> {
  let t = bm_safe_norm(tangent);
  let alt = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(t.y) > 0.9);
  let up0 = select(ref_up, alt, dot(ref_up, ref_up) < 1e-8);
  let u = select(up0, alt, abs(dot(t, bm_safe_norm(up0))) > 0.985);
  let n = bm_safe_norm(u - t * dot(u, t));
  let b = bm_safe_norm(cross(t, n));
  return mat3x3<f32>(t, n, b);
}

fn bm_tetra_dirs() -> array<vec3<f32>, 4> {
  let s = 0.57735027;
  return array<vec3<f32>, 4>(
    vec3<f32>( s, -s, -s),
    vec3<f32>(-s, -s,  s),
    vec3<f32>(-s,  s, -s),
    vec3<f32>( s,  s,  s)
  );
}

fn bm_hash31(p: vec3<f32>) -> f32 {
  var q = fract(p * 0.1031);
  q = q + dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

fn bm_vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let n000 = bm_hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = bm_hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = bm_hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = bm_hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = bm_hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = bm_hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = bm_hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = bm_hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, u.x);
  let nx10 = mix(n010, n110, u.x);
  let nx01 = mix(n001, n101, u.x);
  let nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

fn bm_ridge3_s1(dir: vec2<f32>, z: f32) -> f32 {
  let dl = max(length(dir), 1e-6);
  var q = vec3<f32>(dir * (1.0 / dl), z);
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * (r * r);
    norm = norm + amp;
    q = vec3<f32>(q.x * 1.66 - q.z * 1.18, q.y * 2.03 + 1.7, q.x * 1.18 + q.z * 1.66);
    amp = amp * 0.5;
  }
  return acc / norm;
}

fn bm_eval_capsule_aa(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r: f32, aa: f32) -> vec2<f32> {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  let dist = length(pa - ba * h) - r;
  let w = max(aa, 1e-5);
  return vec2<f32>(1.0 - smoothstep(-w, w, dist), dist);
}

fn bm_bolt_capsule_profile(local_uv: vec2<f32>, len_ratio: f32, core_k: f32, sheath_k: f32) -> vec2<f32> {
  let dx = max(abs(local_uv.x) - max(len_ratio, 0.0), 0.0);
  let d = length(vec2<f32>(dx, local_uv.y));
  return vec2<f32>(exp(-d * max(core_k, 1e-4)), exp(-d * max(sheath_k, 1e-4)));
}

fn bm_lathe_glass_optics(r: f32, dr_dy: f32, ior: f32, thickness: f32) -> vec4<f32> {
  let eta = max(ior, 1.001);
  let rc = clamp(r, -0.9999, 0.9999);
  let rz = sqrt(max(1.0 - rc * rc, 1e-6));
  let n = bm_safe_norm(vec3<f32>(rc, -dr_dy * rz, rz));
  let ndv = clamp(n.z, 0.0, 1.0);
  let f0 = bm_sq((eta - 1.0) / (eta + 1.0));
  let fresnel = f0 + (1.0 - f0) * bm_pow_safe(1.0 - ndv, 5.0);
  let inv_eta = 1.0 / eta;
  let k = 1.0 - inv_eta * inv_eta * max(1.0 - ndv * ndv, 0.0);
  let t_pos = max(thickness, 0.0);
  let refr_off = n.x * (inv_eta - sqrt(max(k, 0.0))) * t_pos;
  let dispersion = (eta - 1.0) * (1.0 - ndv) * t_pos;
  let beer = exp(-(t_pos / max(ndv, 0.15)) * 0.35);
  return vec4<f32>(clamp(fresnel, 0.0, 1.0), refr_off, dispersion, clamp(beer, 0.0, 1.0));
}

fn bm_ocean_ggx_bandlimited(rough: f32, n_dot_v: f32, n_dot_h: f32, footprint: f32) -> f32 {
  let r0 = clamp(rough, 0.02, 1.0);
  let a2 = r0 * r0 * r0 * r0;
  let fp = max(footprint, 0.0);
  let aa = clamp(a2 + min(2.0 * fp * fp, 0.25), 0.0004, 1.0);
  let nh = clamp(n_dot_h, 0.0, 1.0);
  let nv = clamp(n_dot_v, 1e-4, 1.0);
  let denom = nh * nh * (aa - 1.0) + 1.0;
  let d = aa / max(BM_PI * denom * denom, 1e-7);
  let a_eff = sqrt(aa);
  let k = (a_eff + 1.0) * (a_eff + 1.0) * 0.125;
  let g_v = nv / max(nv * (1.0 - k) + k, 1e-5);
  return min(d * g_v, 64.0);
}
