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

fn bm_ridge3_spatial(p: vec3<f32>) -> f32 {
  var q = p;
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * (r * r);
    norm = norm + amp;
    q = vec3<f32>(
      0.80 * q.x - 0.60 * q.y,
      0.48 * q.x + 0.64 * q.y - 0.60 * q.z,
      0.36 * q.x + 0.48 * q.y + 0.80 * q.z
    ) * 2.03 + vec3<f32>(3.1, 7.7, 5.3);
    amp = amp * 0.5;
  }
  return acc / max(norm, 1e-5);
}

fn bm_streak_ridge3(q: vec3<f32>) -> f32 {
  var p = q;
  var acc = 0.0;
  var amp = 0.56;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(p) * 2.0 - 1.0);
    acc = acc + amp * (r * r);
    norm = norm + amp;
    p = vec3<f32>(p.x * 1.95 + 3.7, p.y * 2.18 + 9.3, p.z * 1.65 + 2.1);
    amp = amp * 0.48;
  }
  return acc / max(norm, 1e-5);
}

fn bm_micro_pits2(uv: vec2<f32>, scale: f32) -> f32 {
  let cs = 0.86280707;
  let sn = 0.50553334;
  let rp = vec2<f32>(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs) * max(scale, 1e-4);
  let i = floor(rp);
  let f = fract(rp);
  var dmin = 1.0;
  var hit_id = 0.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let rnd = bm_hash22(i + g + vec2<f32>(1.3, 2.21));
      let d = length(g + 0.18 + 0.64 * rnd - f);
      if (d < dmin) {
        dmin = d;
        hit_id = bm_hash21(i + g + vec2<f32>(4.03, 7.2));
      }
    }
  }
  let rad = mix(0.06, 0.24, hit_id * hit_id);
  let pit_on = smoothstep(0.42, 0.68, hit_id);
  return (1.0 - smoothstep(rad * 0.35, rad, dmin)) * pit_on;
}

fn bm_smin_poly(a: f32, b: f32, k: f32) -> f32 {
  let kk = max(k, 1e-6);
  let h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}

fn bm_smax_poly(a: f32, b: f32, k: f32) -> f32 {
  return -bm_smin_poly(-a, -b, k);
}

fn bm_sd_round_cone(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, r1: f32, r2: f32) -> f32 {
  let ba = b - a;
  let l2 = dot(ba, ba);
  if (l2 < 1e-10) {
    return length(p - a) - max(r1, r2);
  }
  let rr = r1 - r2;
  let a2 = l2 - rr * rr;
  if (a2 <= 0.0) {
    return select(length(p - b) - r2, length(p - a) - r1, rr > 0.0);
  }
  let il2 = 1.0 / l2;
  let pa = p - a;
  let y = dot(pa, ba);
  let z = y - l2;
  let x = pa * l2 - ba * y;
  let x2 = dot(x, x);
  let y2 = y * y * l2;
  let z2 = z * z * l2;
  let k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) {
    return sqrt(x2 + z2) * il2 - r2;
  }
  if (sign(y) * a2 * y2 < k) {
    return sqrt(x2 + y2) * il2 - r1;
  }
  return (sqrt(max(x2 * a2 * il2, 0.0)) + y * rr) * il2 - r1;
}

fn bm_sd_ellipsoid(p: vec3<f32>, r: vec3<f32>) -> f32 {
  let rs = max(r, vec3<f32>(1e-5));
  let k0 = length(p / rs);
  let k1 = length(p / (rs * rs));
  return k0 * (k0 - 1.0) / max(k1, 1e-6);
}

fn bm_sd_taper_qbez(p: vec2<f32>, p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, r0: f32, r1: f32) -> vec3<f32> {
  var dmin = 1e6;
  var tmin = 0.0;
  var across = 0.0;
  var prev = p0;
  for (var k = 1; k <= 8; k = k + 1) {
    let s = f32(k) / 8.0;
    let inv = 1.0 - s;
    let curr = inv * inv * p0 + 2.0 * inv * s * p1 + s * s * p2;
    let pa = p - prev;
    let ba = curr - prev;
    let ba2 = dot(ba, ba);
    let h = clamp(dot(pa, ba) / max(ba2, 1e-6), 0.0, 1.0);
    let diff = pa - ba * h;
    let d = length(diff);
    if (d < dmin) {
      dmin = d;
      tmin = (f32(k - 1) + h) / 8.0;
      let side = ba.x * diff.y - ba.y * diff.x;
      across = select(0.0, side * inverseSqrt(max(ba2, 1e-12)), ba2 > 1e-10);
    }
    prev = curr;
  }
  let rad = max(mix(r0, r1, tmin), 1e-5);
  return vec3<f32>(dmin - rad, tmin, across / rad);
}

fn bm_crimson_ruby_ramp(t: f32) -> vec3<f32> {
  let x = clamp(t, 0.0, 1.0);
  let r = 2.15 * bm_pow_safe(x, 2.05);
  let g = 0.018 * bm_pow_safe(smoothstep(0.78, 1.0, x), 2.0);
  let b = 0.036 * smoothstep(0.18, 0.92, x) * (1.0 - 0.35 * smoothstep(0.85, 1.0, x));
  return vec3<f32>(r, g, b);
}

fn bm_ink_qstroke(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w0: f32, w1: f32, ink_noise: f32) -> f32 {
  let res = bm_sd_taper_qbez(p, a, b, c, w0, w1);
  let w = max(mix(w0, w1, res.y), 1e-5);
  let aa = max(w * 0.28, 1e-4);
  let rough = clamp(ink_noise, -1.0, 1.0) * w * 0.35;
  let end_taper = smoothstep(0.0, 0.06, res.y) * smoothstep(1.0, 0.93, res.y);
  let body = 1.0 - smoothstep(-aa, aa, res.x - rough);
  let dry = 1.0 - smoothstep(0.45, 0.98, abs(res.z)) * max(ink_noise, 0.0) * 0.55;
  return clamp(body * dry * (0.25 + 0.75 * end_taper), 0.0, 1.0);
}

fn bm_silk_sheen_brdf(n: vec3<f32>, v: vec3<f32>, l: vec3<f32>, t: vec3<f32>, rough: f32) -> f32 {
  let nn = bm_safe_norm(n);
  let nv = bm_safe_norm(v);
  let nl = bm_safe_norm(l);
  let tt = bm_safe_norm(t - nn * dot(t, nn));
  let h = bm_safe_norm(nv + nl);
  let r = clamp(rough, 0.05, 1.0);
  let inv_r = 1.0 / (r * r);
  let t_dot_h = dot(tt, h);
  let sin_th = sqrt(max(1.0 - t_dot_h * t_dot_h, 0.0));
  let d_sheen = (2.0 + inv_r) * bm_pow_safe(sin_th, inv_r) * (1.0 / BM_TAU);
  let ndl = max(dot(nn, nl), 0.0);
  let ndv = max(dot(nn, nv), 1e-4);
  let graze = bm_pow_safe(1.0 - ndv, 2.2);
  return min(d_sheen * (0.25 + 0.75 * graze) * ndl / max(4.0 * ndv * max(ndl, 0.15), 1e-3), 16.0);
}

// v5 — Painterly, sculptural & volumetric shading helpers.

fn bm_sss_wrap(n_dot_l: f32, wrap: f32, scatter_rgb: vec3<f32>, micro_pore: f32) -> vec3<f32> {
  let ndl = clamp(n_dot_l, -1.0, 1.0);
  let w = clamp(wrap, 0.0, 1.0);
  let pore = clamp(micro_pore, 0.0, 1.0);
  let sc = clamp(scatter_rgb, vec3<f32>(0.0), vec3<f32>(1.0));
  let lambert = max(ndl, 0.0);
  let diff_w = clamp((ndl + w) / (1.0 + w), 0.0, 1.0);
  let pore_atten = 1.0 - 0.22 * pore * (0.4 + 0.6 * lambert);
  let base_diff = mix(lambert, diff_w * (1.0 - 0.45 * w * (1.0 - lambert)), select(1.0, 0.0, w <= 0.0)) * pore_atten;
  let term_center = -0.12 * w;
  let term_width = max(0.18 + 0.32 * w, 0.12);
  let dist = (ndl - term_center) / term_width;
  let bleed = exp(-dist * dist * 2.2) * smoothstep(-max(w, 0.01), 0.02, ndl) * (0.72 * w) * pore_atten;
  let energy_norm = 1.0 / (1.0 + 0.30 * w);
  return clamp((vec3<f32>(base_diff) + sc * bleed) * energy_norm, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn bm_cloth_fold_height(uv: vec2<f32>, d: vec2<f32>, perp: vec2<f32>, freq: f32, t: f32) -> f32 {
  let p = vec2<f32>(dot(uv, perp) * freq, dot(uv, d) * freq * 0.42);
  let w = vec2<f32>(
    bm_fbm4(p * 0.55 + vec2<f32>(0.0, t * 0.14)),
    bm_fbm4(p * 0.55 + vec2<f32>(4.3, 1.9 - t * 0.10))
  ) - vec2<f32>(0.5);
  let sway = 0.28 * sin(p.y * 0.85 + t * 0.65) + 0.85 * w.x;
  let ph1 = p.x * BM_TAU * 0.5 + sway * 1.45;
  let o1 = sin(ph1) + 0.22 * sin(ph1 * 2.0 + 0.65);
  let o2 = 0.48 * sin(p.x * BM_TAU * 1.07 + w.x * 2.2 + w.y * 0.9 - p.y * 0.65);
  let o3 = 0.22 * sin(p.x * BM_TAU * 2.13 + w.y * 2.8 + p.y * 1.15);
  return (o1 + o2 + o3) * (1.0 / 1.92);
}

fn bm_cloth_fold_normal(uv: vec2<f32>, drape_dir: vec2<f32>, fold_freq: f32, crease_depth: f32, t: f32) -> vec3<f32> {
  let dl2 = dot(drape_dir, drape_dir);
  let d = select(vec2<f32>(0.0, 1.0), drape_dir * inverseSqrt(max(dl2, 1e-12)), dl2 > 1e-10);
  let perp = vec2<f32>(-d.y, d.x);
  let freq = clamp(fold_freq, 0.25, 64.0);
  let depth = clamp(crease_depth, 0.0, 4.0);
  let eps = clamp(0.015 / freq, 0.0008, 0.015);
  let inv2e = 0.5 / eps;
  let gx = (bm_cloth_fold_height(uv + vec2<f32>(eps, 0.0), d, perp, freq, t) - bm_cloth_fold_height(uv - vec2<f32>(eps, 0.0), d, perp, freq, t)) * inv2e;
  let gy = (bm_cloth_fold_height(uv + vec2<f32>(0.0, eps), d, perp, freq, t) - bm_cloth_fold_height(uv - vec2<f32>(0.0, eps), d, perp, freq, t)) * inv2e;
  let k = depth * 0.12 / max(freq * 0.25, 0.5);
  return bm_safe_norm(vec3<f32>(-gx * k, -gy * k, 1.0));
}

fn bm_hair_strand_aniso(uv: vec2<f32>, tangent: vec2<f32>, view_dir: vec3<f32>, light_dir: vec3<f32>, shift: f32, seed: f32) -> vec2<f32> {
  let tl2 = dot(tangent, tangent);
  let t2 = select(vec2<f32>(0.0, 1.0), tangent * inverseSqrt(max(tl2, 1e-12)), tl2 > 1e-10);
  let n2 = vec2<f32>(-t2.y, t2.x);
  let u = dot(uv, n2);
  let v = dot(uv, t2);
  let sd = seed * 1.37;
  let curl = (bm_fbm4(vec2<f32>(u * 3.5 + sd, v * 1.8 - sd * 0.6)) - 0.5) * 0.22;
  let n_coarse = bm_vnoise(vec2<f32>((u + curl * 0.5) * 18.0 + sd, v * 2.4));
  let n_mid = bm_vnoise(vec2<f32>((u + curl) * 46.0 + sd * 2.3 + 7.1, v * 4.5 + 3.7));
  let n_fine = bm_vnoise(vec2<f32>((u + curl * 1.3) * 112.0 - sd * 1.7 + 13.3, v * 7.5 - 5.1));
  let clump = smoothstep(0.18, 0.86, n_coarse * 0.55 + n_mid * 0.45);
  let alpha = clamp(smoothstep(0.16, 0.72, clump * 0.62 + n_fine * 0.52), 0.0, 1.0);
  let strand_slope = (n_mid - 0.5) * 0.35 + (n_fine - 0.5) * 0.25;
  let surf_n = bm_safe_norm(vec3<f32>(n2 * strand_slope, 1.0));
  let t3 = bm_safe_norm(vec3<f32>(t2, strand_slope * 0.25));
  let sh = clamp(shift, -1.0, 1.0);
  let jitter = (n_mid - 0.5) * 0.16 + (n_coarse - 0.5) * 0.12;
  let t_primary = bm_safe_norm(t3 + surf_n * (sh - 0.08 + jitter));
  let t_secondary = bm_safe_norm(t3 + surf_n * (sh + 0.14 + jitter * 1.35));
  let l_dir = bm_safe_norm(light_dir);
  let h = bm_safe_norm(bm_safe_norm(view_dir) + l_dir);
  let th1 = clamp(dot(t_primary, h), -1.0, 1.0);
  let th2 = clamp(dot(t_secondary, h), -1.0, 1.0);
  let spec1 = bm_pow_safe(sqrt(max(1.0 - th1 * th1, 0.0)), 48.0) * 1.15;
  let spec2 = bm_pow_safe(sqrt(max(1.0 - th2 * th2, 0.0)), 14.0) * 0.55 * (0.45 + 0.55 * n_mid);
  let ndl_fade = smoothstep(-0.25, 0.35, dot(surf_n, l_dir));
  let spec = clamp((spec1 + spec2) * (0.25 + 0.75 * alpha) * ndl_fade, 0.0, 2.0);
  return vec2<f32>(alpha, spec);
}

fn bm_painterly_brush(uv: vec2<f32>, flow_dir: vec2<f32>, scale: f32, bristle: f32) -> f32 {
  let fl2 = dot(flow_dir, flow_dir);
  let fdir = select(vec2<f32>(1.0, 0.0), flow_dir * inverseSqrt(max(fl2, 1e-12)), fl2 > 1e-10);
  let perp = vec2<f32>(-fdir.y, fdir.x);
  let sc = clamp(scale, 0.25, 64.0);
  let br = clamp(bristle, 0.0, 1.0);
  let q = vec2<f32>(dot(uv, fdir) * sc * 0.42, dot(uv, perp) * sc * 2.15);
  let warp = bm_fbm4(q * vec2<f32>(0.55, 0.28)) - 0.5;
  let qw = vec2<f32>(q.x + warp * 0.65, q.y + warp * 1.15);
  let dab = bm_vnoise(qw * vec2<f32>(0.65, 1.0) + vec2<f32>(2.7, 5.1));
  let streak1 = bm_vnoise(vec2<f32>(qw.x * 0.85 + 11.3, qw.y * 5.2 + 3.7));
  let streak2 = bm_vnoise(vec2<f32>(qw.x * 1.45 - 4.9, qw.y * 11.4 + 9.2));
  let hair = streak1 * 0.62 + streak2 * 0.38;
  let impasto = mix(dab, dab * 0.42 + hair * 0.58, br);
  let dry_gap = smoothstep(0.18 + 0.16 * br, 0.78 - 0.10 * br, impasto);
  let ridge = (1.0 - abs(hair * 2.0 - 1.0)) * 0.18 * br;
  return clamp(dry_gap + ridge * (0.4 + 0.6 * dab), 0.0, 1.0);
}

fn bm_charcoal_grain(uv: vec2<f32>, luma: f32, scale: f32) -> f32 {
  let l = clamp(luma, 0.0, 1.0);
  let sc = clamp(scale, 0.5, 256.0);
  let p = uv * sc;
  let rot = vec2<f32>(p.x * 0.80 - p.y * 0.60, p.x * 0.60 + p.y * 0.80);
  let tooth_lo = bm_vnoise(p * 1.05);
  let tooth_mid = bm_vnoise(rot * 2.65 + vec2<f32>(7.3, 2.9));
  let tooth_hi = bm_vnoise(vec2<f32>(p.x * 5.3 - p.y * 2.1, p.x * 2.1 + p.y * 5.3) + vec2<f32>(13.1, 4.7));
  let paper = tooth_lo * 0.44 + tooth_mid * 0.34 + tooth_hi * 0.22;
  let chisel_p = vec2<f32>(p.x * 0.70710678 + p.y * 0.70710678, -p.x * 0.70710678 + p.y * 0.70710678);
  let chisel = bm_vnoise(vec2<f32>(chisel_p.x * 0.65, chisel_p.y * 3.4) + vec2<f32>(3.7, 11.9));
  let grain = mix(paper, chisel, 0.32);
  let mid_amp = 0.28 + 0.62 * (4.0 * l * (1.0 - l));
  let modulated = l + (grain - 0.5) * mid_amp;
  return clamp(mix(modulated, smoothstep(0.14, 0.86, modulated), 0.45), 0.0, 1.0);
}

fn bm_calligraphy_ribbon(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w0: f32, w1: f32, pressure: f32) -> vec2<f32> {
  let pr = clamp(pressure, 0.0, 1.0);
  let r0 = max(w0, 1e-4);
  let r1 = max(w1, 1e-4);
  let base = bm_sd_taper_qbez(p, a, b, c, r0, r1);
  let r_lin = max(mix(r0, r1, base.y), 1e-4);
  let center_dist = base.x + r_lin;
  let swell = 0.55 + (0.60 + 0.55 * pr) * sin(clamp(base.y, 0.0, 1.0) * BM_PI);
  let r_eff = max(r_lin * swell, 1e-4);
  let edge_dist = center_dist - r_eff;
  let rel = abs(center_dist / r_eff);
  let n_edge = bm_vnoise(vec2<f32>(base.y * 18.0 + pr * 3.1, base.z * 3.5 + 7.4)) - 0.5;
  let dry_amp = (1.0 - 0.55 * pr) * r_eff * 0.28;
  let disp_dist = edge_dist + n_edge * dry_amp * smoothstep(0.25, 0.95, rel);
  let aa = max(r_eff * 0.14, 1e-4);
  let cov_body = 1.0 - smoothstep(-aa, aa, disp_dist);
  let dry_gap = 1.0 - smoothstep(0.55, 1.05, rel) * max(n_edge, 0.0) * (1.0 - pr) * 0.65;
  return vec2<f32>(clamp(cov_body * dry_gap, 0.0, 1.0), edge_dist);
}

fn bm_volumetric_cloud_layer(uv: vec2<f32>, light_pos: vec2<f32>, density: f32, g: f32, t: f32) -> vec2<f32> {
  let dens_k = clamp(density, 0.0, 4.0);
  let g_c = clamp(g, -0.85, 0.85);
  let drift = vec2<f32>(t * 0.045, t * 0.012);
  let p = uv * 3.1 + drift;
  let warp = vec2<f32>(
    bm_fbm4(p * 0.85 + vec2<f32>(1.7, 9.2)),
    bm_fbm4(p * 0.85 + vec2<f32>(8.3, 2.8))
  ) - vec2<f32>(0.5);
  let f_base = bm_fbm4(p + warp * 1.15);
  let f_detail = bm_fbm4(p * 2.15 - warp * 0.7 + vec2<f32>(4.1, -3.3));
  let d = clamp(smoothstep(0.24, 0.86, clamp(f_base * 0.76 + f_detail * 0.28, 0.0, 1.0)) * dens_k, 0.0, 1.0);
  let to_light = light_pos - uv;
  let l2 = dot(to_light, to_light);
  let ldir = select(vec2<f32>(0.0, 1.0), to_light * inverseSqrt(max(l2, 1e-12)), l2 > 1e-10);
  let f1 = bm_fbm4((uv + ldir * 0.045) * 3.1 + drift + warp * 1.05);
  let f2 = bm_fbm4((uv + ldir * 0.11) * 3.1 + drift + warp * 0.90);
  let tau = (smoothstep(0.24, 0.86, f1) * 0.55 + smoothstep(0.24, 0.86, f2) * 0.45) * dens_k * 2.8;
  let trans = exp(-tau);
  let powder = 1.0 - exp(-d * 3.2);
  let r_norm = sqrt(l2);
  let cos_theta = clamp(1.0 / sqrt(1.0 + r_norm * r_norm * 6.5), -1.0, 1.0);
  let g2 = g_c * g_c;
  let denom = max(1.0 + g2 - 2.0 * g_c * cos_theta, 0.04);
  let hg = (1.0 - g2) / (4.0 * BM_PI * denom * sqrt(denom));
  let phase = clamp(hg * 0.85 + 0.15, 0.0, 3.5);
  let silver_edge = (1.0 - smoothstep(0.32, 0.95, d)) * smoothstep(0.02, 0.35, d) * 2.2;
  let rim = clamp(trans * powder * (0.45 + silver_edge) * phase, 0.0, 4.0);
  return vec2<f32>(d, rim);
}

// Init-time baked micro-detail dual-atlas sampling & tangent-space normal perturbation.
struct BmMicroDetailSample {
  height: f32,
  ao: f32,
  curvature: f32,
  roughness: f32,
  normal_xy: vec2<f32>,
  aniso_angle: f32,
  grain_mask: f32,
}

fn bm_sample_micro_detail(
  height_ao_curv_rough: texture_2d<f32>,
  normal_aniso: texture_2d<f32>,
  samp: sampler,
  uv: vec2<f32>,
  tiling: f32,
) -> BmMicroDetailSample {
  let t_uv = uv * max(tiling, 1e-4);
  let m0 = textureSampleLevel(height_ao_curv_rough, samp, t_uv, 0.0);
  let m1 = textureSampleLevel(normal_aniso, samp, t_uv, 0.0);
  return BmMicroDetailSample(
    m0.r,
    m0.g,
    m0.b,
    m0.a,
    m1.rg * 2.0 - vec2<f32>(1.0),
    m1.b,
    m1.a
  );
}

fn bm_perturb_normal_micro(
  base_normal: vec3<f32>,
  tangent: vec3<f32>,
  micro_normal_xy: vec2<f32>,
  strength: f32,
) -> vec3<f32> {
  let n = bm_safe_norm(base_normal);
  let t_raw = tangent - n * dot(tangent, n);
  let t_alt = select(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, 0.0, 1.0), abs(n.x) > 0.9);
  let t = bm_safe_norm(select(t_raw, t_alt - n * dot(t_alt, n), dot(t_raw, t_raw) < 1e-8));
  let b = bm_safe_norm(cross(n, t));
  let xy = micro_normal_xy * clamp(strength, 0.0, 4.0);
  let z = sqrt(max(1.0 - min(dot(xy, xy), 0.9999), 1e-4));
  return bm_safe_norm(t * xy.x + b * xy.y + n * z);
}

// GPU compute curl-flow particle & ribbon trail helpers (parity with MSL_CURL_PARTICLES_LIB).
struct BmCurlParticle {
  pos_age: vec4<f32>,
  vel_max_life: vec4<f32>,
}

fn bm_curl_ribbon_alpha(seg_frac: f32, age_frac: f32) -> f32 {
  let s = clamp(seg_frac, 0.0, 1.0);
  let a = clamp(age_frac, 0.0, 1.0);
  let fade_in = smoothstep(0.0, 0.12, a);
  let fade_out = 1.0 - smoothstep(0.65, 1.0, a);
  let tail = (1.0 - s) * (1.0 - s);
  return clamp(fade_in * fade_out * tail, 0.0, 1.0);
}

fn bm_curl_particle_color(preset: u32, age_frac: f32, speed: f32) -> vec3<f32> {
  let a = clamp(age_frac, 0.0, 1.0);
  let sp = clamp(speed * 0.25, 0.0, 2.0);
  let hot = 0.55 + 0.75 * sp;
  if (preset == 0u) {
    return mix(vec3<f32>(0.45, 0.78, 1.45), vec3<f32>(0.18, 0.12, 0.65), a) * hot;
  } else if (preset == 1u) {
    return mix(vec3<f32>(2.20, 0.95, 0.22), vec3<f32>(0.85, 0.08, 0.02), a) * hot;
  } else if (preset == 2u) {
    return mix(vec3<f32>(0.62, 0.58, 0.55), vec3<f32>(0.16, 0.15, 0.15), a) * (0.45 + 0.55 * sp);
  } else if (preset == 3u) {
    return mix(vec3<f32>(1.15, 0.68, 0.92), vec3<f32>(0.32, 0.62, 1.10), a) * hot;
  }
  return mix(vec3<f32>(2.60, 2.05, 0.95), vec3<f32>(1.45, 0.24, 0.06), a) * (0.75 + 0.85 * sp);
}

// 3D procedural mesh PBR + subsurface + selective emissive bloom & raymarch AO (parity with MSL_MESH_STAGE_LIB).
struct BmMeshLightParams {
  view_dir: vec3<f32>,
  key_dir: vec3<f32>,
  key_color: vec3<f32>,
  rim_dir: vec3<f32>,
  rim_color: vec3<f32>,
  base_color: vec3<f32>,
  emissive_color: vec3<f32>,
  sss_color: vec3<f32>,
  roughness: f32,
  metallic: f32,
  sss_strength: f32,
  rim_strength: f32,
  emissive_bloom_gain: f32,
  cavity_ao: f32,
}

fn bm_shade_pbr_sss(p: BmMeshLightParams, n_in: vec3<f32>) -> vec3<f32> {
  let nn = bm_safe_norm(n_in);
  let v = bm_safe_norm(p.view_dir);
  let kl = bm_safe_norm(p.key_dir);
  let rl = bm_safe_norm(p.rim_dir);
  let ndv = max(dot(nn, v), 1e-4);
  let ndl_k = dot(nn, kl);
  let ndl_k_pos = max(ndl_k, 0.0);
  let ndl_r_pos = max(dot(nn, rl), 0.0);
  let rough = clamp(p.roughness, 0.04, 1.0);
  let metal = clamp(p.metallic, 0.0, 1.0);
  let ao = clamp(p.cavity_ao, 0.05, 1.0);
  let f0 = mix(vec3<f32>(0.04), p.base_color, metal);
  let diff_col = p.base_color * (1.0 - metal);
  let a = rough * rough;
  let a2 = a * a;
  let hk = bm_safe_norm(v + kl);
  let ndh = max(dot(nn, hk), 0.0);
  let vdh = max(dot(v, hk), 0.0);
  let denom = ndh * ndh * (a2 - 1.0) + 1.0;
  let d_ggx = a2 / max(BM_PI * denom * denom, 1e-7);
  let kg = (rough + 1.0) * (rough + 1.0) * 0.125;
  let gv = ndv / max(ndv * (1.0 - kg) + kg, 1e-5);
  let gl = ndl_k_pos / max(ndl_k_pos * (1.0 - kg) + kg, 1e-5);
  let f_k = bm_fresnel_schlick(vdh, f0);
  let spec_k = min((d_ggx * gv * gl) * f_k / max(4.0 * ndv * ndl_k_pos, 1e-4), vec3<f32>(32.0));
  let kd = (vec3<f32>(1.0) - f_k) * (1.0 - metal);
  let wrap = clamp(p.sss_strength * 0.65, 0.0, 0.85);
  let diff_wrap = clamp((ndl_k + wrap) / (1.0 + wrap), 0.0, 1.0);
  let term_dist = (ndl_k + 0.12 * wrap) / max(0.20 + 0.32 * wrap, 0.12);
  let sss_bleed = exp(-term_dist * term_dist * 2.2) * smoothstep(-max(wrap, 0.01), 0.04, ndl_k) * p.sss_strength * 0.65;
  let back_scatter = bm_pow_safe(clamp(dot(v, -kl), 0.0, 1.0), 3.0) * p.sss_strength * 0.35;
  let key_term = (kd * p.base_color * (diff_wrap / BM_PI) + spec_k) * p.key_color * ndl_k_pos
    + p.sss_color * (sss_bleed + back_scatter) * p.key_color * (1.0 - metal) * 0.28;
  let hr = bm_safe_norm(v + rl);
  let ndh_r = max(dot(nn, hr), 0.0);
  let f_rim = bm_fresnel_schlick(ndv, f0);
  let fresnel_rim = bm_pow_safe(clamp(1.0 - ndv, 0.0, 1.0), 3.0);
  let rim_exp = max(2.0 / max(a2, 1e-3) - 2.0, 2.0);
  let rim_term = p.rim_color * p.rim_strength
    * (fresnel_rim * (0.35 + 0.65 * ndl_r_pos) * 0.55 + f_rim * bm_pow_safe(ndh_r, rim_exp) * 0.06 * ndl_r_pos);
  let hemi = mix(vec3<f32>(0.03, 0.035, 0.05), vec3<f32>(0.14, 0.16, 0.21), nn.y * 0.5 + 0.5);
  let amb_term = hemi * (diff_col * 0.85 + f0 * 0.35) * ao;
  let em_mask = smoothstep(0.35, 0.92, fresnel_rim * 0.75 + (1.0 - ao) * 0.55 + 0.25);
  let emissive_term = p.emissive_color * p.emissive_bloom_gain * (0.35 + 0.65 * em_mask);
  return max(key_term * (0.35 + 0.65 * ao) + rim_term + amb_term + emissive_term, vec3<f32>(0.0));
}

fn bm_raymarch_ao(d1: f32, d2: f32, d3: f32, d4: f32, d5: f32, step_size: f32) -> f32 {
  let s = max(step_size, 1e-4);
  var occ = 0.0;
  occ = occ + max(s * 1.0 - d1, 0.0) * 0.50;
  occ = occ + max(s * 2.0 - d2, 0.0) * 0.25;
  occ = occ + max(s * 3.0 - d3, 0.0) * 0.125;
  occ = occ + max(s * 4.0 - d4, 0.0) * 0.0625;
  occ = occ + max(s * 5.0 - d5, 0.0) * 0.03125;
  return clamp(1.0 - occ / s * 0.95, 0.05, 1.0);
}

// Dual-lobe shifted Kajiya-Kay strand hair & feather vane shading (parity with MSL_STRAND_HAIR_LIB).
fn bm_feather_barb_alpha(uv: vec2<f32>, feather_mode: f32, tip_fade: f32) -> f32 {
  let u = clamp(uv.x, 0.0, 1.0);
  let v = clamp(uv.y, 0.0, 1.0);
  let x = u * 2.0 - 1.0;
  let ax = abs(x);
  let tf = clamp(tip_fade, 0.0, 1.0);
  let tip_env = mix(1.0, smoothstep(1.0, 0.56, v), tf);
  let root_env = smoothstep(0.0, 0.08, v);

  let edge_hair = 1.0 - smoothstep(0.56, 0.98, ax + v * 0.24);
  let f1 = 0.5 + 0.5 * sin(u * 44.0 + sin(v * 9.0) * 0.9);
  let f2 = 0.5 + 0.5 * sin(u * 97.0 - v * 6.5);
  let fiber_split = mix(1.0, smoothstep(0.18, 0.88, f1 * 0.62 + f2 * 0.38), smoothstep(0.15, 0.92, v) * 0.72);
  let hair_alpha = clamp(edge_hair * fiber_split * tip_env * (0.35 + 0.65 * root_env), 0.0, 1.0);

  let vane_w = sin(clamp(v, 0.0, 1.0) * BM_PI * 0.92) * (1.0 - 0.18 * v);
  let rachis = 1.0 - smoothstep(0.025, 0.085, ax);
  let barb_coord = ax * 22.0 - v * 28.0;
  let barb_wave = 0.5 + 0.5 * sin(barb_coord * BM_PI);
  let notch = smoothstep(0.12, 0.62, barb_wave + (1.0 - ax) * 0.35);
  let vane_mask = 1.0 - smoothstep(max(vane_w - 0.26, 0.05), max(vane_w + 0.06, 0.12), ax);
  let feather_alpha = clamp(max(rachis * tip_env, vane_mask * notch * tip_env) * (0.40 + 0.60 * root_env), 0.0, 1.0);

  return mix(hair_alpha, feather_alpha, clamp(feather_mode, 0.0, 1.0));
}

fn bm_kajiya_kay_hair(
  p: BmMeshLightParams,
  n_in: vec3<f32>,
  t_in: vec3<f32>,
  uv: vec2<f32>,
  shift_primary: f32,
  shift_secondary: f32,
  exp_primary: f32,
  exp_secondary: f32,
  self_shadow: f32,
) -> vec3<f32> {
  let nn = bm_safe_norm(n_in);
  let v = bm_safe_norm(p.view_dir);
  let kl = bm_safe_norm(p.key_dir);
  let rl = bm_safe_norm(p.rim_dir);
  let t_raw = t_in - nn * dot(t_in, nn);
  let t_alt = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(nn.y) > 0.9);
  let t = bm_safe_norm(select(t_raw, t_alt - nn * dot(t_alt, nn), dot(t_raw, t_raw) < 1e-8));

  let jitter = (sin(uv.x * 37.7) * 0.5 + sin(uv.x * 89.3 + uv.y * 6.0) * 0.5) * 0.075;
  let t1 = bm_safe_norm(t + nn * (clamp(shift_primary, -1.0, 1.0) + jitter));
  let t2 = bm_safe_norm(t + nn * (clamp(shift_secondary, -1.0, 1.0) + jitter * 1.4));
  let e1 = clamp(exp_primary, 2.0, 512.0);
  let e2 = clamp(exp_secondary, 2.0, 256.0);

  let hk = bm_safe_norm(v + kl);
  let th1 = clamp(dot(t1, hk), -1.0, 1.0);
  let th2 = clamp(dot(t2, hk), -1.0, 1.0);
  let sin1 = sqrt(max(1.0 - th1 * th1, 0.0));
  let sin2 = sqrt(max(1.0 - th2 * th2, 0.0));
  let lobe1 = bm_pow_safe(sin1, e1);
  let lobe2 = bm_pow_safe(sin2, e2);

  let ndl = dot(nn, kl);
  let wrap = 0.42 + clamp(p.sss_strength * 0.25, 0.0, 0.35);
  let diff_w = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
  let ndv = clamp(dot(nn, v), 0.0, 1.0);
  let root_ao = mix(0.32, 1.0, smoothstep(0.0, 0.74, clamp(uv.y, 0.0, 1.0)));
  let shadow = mix(1.0, root_ao, clamp(self_shadow, 0.0, 1.0)) * clamp(p.cavity_ao, 0.05, 1.0);
  let spec_gate = smoothstep(-0.35, 0.45, ndl);

  let prim_col = mix(vec3<f32>(1.0), p.key_color, 0.28);
  let sec_col = mix(p.base_color, p.sss_color, 0.45) * p.key_color;
  let diff_term = p.base_color * (diff_w / BM_PI) * p.key_color * (1.0 - clamp(p.metallic, 0.0, 1.0));
  let spec_term = (prim_col * lobe1 * (0.95 + 0.35 * (1.0 - clamp(p.roughness, 0.04, 1.0)))
    + sec_col * lobe2 * 0.65) * spec_gate;

  let hr = bm_safe_norm(v + rl);
  let thr = clamp(dot(t1, hr), -1.0, 1.0);
  let sin_r = sqrt(max(1.0 - thr * thr, 0.0));
  let fresnel = bm_pow_safe(clamp(1.0 - ndv, 0.0, 1.0), 2.8);
  let rim_term = p.rim_color * p.rim_strength * (fresnel * 0.55 + bm_pow_safe(sin_r, e2 * 1.4) * 0.45);

  let back_sss = bm_pow_safe(clamp(dot(v, -kl), 0.0, 1.0), 3.0) * p.sss_strength;
  let sss_term = p.sss_color * p.key_color * back_sss * (0.25 + 0.75 * clamp(uv.y, 0.0, 1.0)) * 0.38;
  let hemi = mix(vec3<f32>(0.03, 0.035, 0.05), vec3<f32>(0.16, 0.18, 0.24), nn.y * 0.5 + 0.5);
  let amb_term = hemi * p.base_color * shadow;
  let em_term = p.emissive_color * p.emissive_bloom_gain * smoothstep(0.35, 1.0, clamp(uv.y, 0.0, 1.0));

  return max((diff_term + spec_term) * shadow + rim_term + sss_term + amb_term + em_term, vec3<f32>(0.0));
}

// Studio env-map reflection, dielectric optical dome refraction & Beer-Lambert volume absorption (parity with MSL_STUDIO_ENV_LIB).
struct BmStudioEnvParams {
  key_dir_radius: vec4<f32>,
  key_col_intensity: vec4<f32>,
  fill_dir_radius: vec4<f32>,
  fill_col_intensity: vec4<f32>,
  rim_col_intensity: vec4<f32>,
  rim_floor_rough: vec4<f32>,
  dome_optics: vec4<f32>,
  extinction_preset: vec4<f32>,
  base_albedo_pad: vec4<f32>,
}

struct BmOpticalDomeSample {
  normal: vec3<f32>,
  fresnel: f32,
  refract_r_uv: vec2<f32>,
  refract_g_uv: vec2<f32>,
  refract_b_uv: vec2<f32>,
  optical_depth: f32,
  inside_mask: f32,
}

fn bm_se_softbox_lobe(d: vec3<f32>, light_dir: vec3<f32>, angular_radius: f32, roughness: f32) -> f32 {
  let l = bm_safe_norm(light_dir);
  let a_s = clamp(angular_radius, 0.04, 1.2);
  let a_r = roughness * roughness;
  let s2 = a_s * a_s + a_r * a_r * 1.65;
  let cos_t = clamp(dot(d, l), -1.0, 1.0);
  let d2 = 2.0 * max(1.0 - cos_t, 0.0);
  let u2 = d2 / max(s2, 1e-5);
  let w_diff = clamp(roughness * 1.35, 0.0, 1.0);
  let tight = exp(-u2 * u2 * 0.85);
  let wide = exp(-u2 * 0.65);
  let energy_norm = (a_s * a_s) / max(s2, 1e-5);
  return mix(tight * 0.72 + wide * 0.28, wide, w_diff) * energy_norm;
}

fn bm_eval_studio_env(reflected_dir: vec3<f32>, roughness: f32, params: BmStudioEnvParams) -> vec3<f32> {
  let d = bm_safe_norm(reflected_dir);
  let r = clamp(roughness, 0.02, 1.0);
  let a_r = r * r;

  let key_lobe = bm_se_softbox_lobe(d, params.key_dir_radius.xyz, params.key_dir_radius.w, r);
  let fill_lobe = bm_se_softbox_lobe(d, params.fill_dir_radius.xyz, params.fill_dir_radius.w, r);

  let key_rad = max(params.key_col_intensity.xyz, vec3<f32>(0.0)) * max(params.key_col_intensity.w, 0.0) * key_lobe;
  let fill_rad = max(params.fill_col_intensity.xyz, vec3<f32>(0.0)) * max(params.fill_col_intensity.w, 0.0) * fill_lobe;

  let rim_elev = clamp(params.rim_floor_rough.x, -1.0, 1.0);
  let rim_w = clamp(params.rim_floor_rough.y, 0.02, 0.8);
  let rw = sqrt(rim_w * rim_w + a_r * a_r * 0.45);
  let rim_dy = (d.y - rim_elev) / max(rw, 1e-4);
  let rim_az = smoothstep(-0.35, 0.55, -d.z * 0.75 + abs(d.x) * 0.65);
  let rim_lobe = exp(-rim_dy * rim_dy * 1.6) * (rim_w / max(rw, 1e-4)) * rim_az;
  let rim_rad = max(params.rim_col_intensity.xyz, vec3<f32>(0.0)) * max(params.rim_col_intensity.w, 0.0) * rim_lobe;

  let floor_gain = max(params.rim_floor_rough.z, 0.0);
  let floor_mask = smoothstep(0.18, -0.55, d.y);
  let floor_soft = 0.65 + 0.35 * exp(-(d.y + 0.55) * (d.y + 0.55) * 3.0);
  let bounce_tint = mix(max(params.key_col_intensity.xyz, vec3<f32>(0.0)), max(params.fill_col_intensity.xyz, vec3<f32>(0.0)), 0.35) * 0.14
    + vec3<f32>(0.012, 0.013, 0.017);
  let floor_rad = bounce_tint * floor_gain * floor_mask * floor_soft;

  let cyc_rad = mix(vec3<f32>(0.008, 0.009, 0.013), vec3<f32>(0.032, 0.036, 0.048), smoothstep(-0.4, 0.85, d.y)) * (0.4 + 0.6 * floor_gain);
  return max(cyc_rad + floor_rad + key_rad + fill_rad + rim_rad, vec3<f32>(0.0));
}

fn bm_se_refract_ray(inc: vec3<f32>, n: vec3<f32>, eta: f32) -> vec3<f32> {
  let inv_eta = 1.0 / max(eta, 1.0);
  let ndv = clamp(-dot(inc, n), 0.0, 1.0);
  let k = 1.0 - inv_eta * inv_eta * max(1.0 - ndv * ndv, 0.0);
  return inv_eta * inc + (inv_eta * ndv - sqrt(max(k, 0.0))) * n;
}

fn bm_optical_dome_refract(
  uv: vec2<f32>,
  dome_radius: f32,
  dome_height: f32,
  ior: f32,
  dispersion: f32,
) -> BmOpticalDomeSample {
  let p = (uv - vec2<f32>(0.5)) * 2.0;
  let rad = max(dome_radius, 0.05);
  let h_dome = max(dome_height, 0.01);
  let q = p / rad;
  let r2 = dot(q, q);
  let r_len = sqrt(max(r2, 0.0));
  let inside = 1.0 - smoothstep(0.995, 1.005, r_len);
  let z_norm = sqrt(max(1.0 - min(r2, 0.9999), 0.0));
  let z = h_dome * z_norm;
  let n = bm_safe_norm(vec3<f32>(q.x * (h_dome / rad), q.y * (h_dome / rad), z_norm));
  let inc = vec3<f32>(0.0, 0.0, -1.0);
  let cos_t = clamp(n.z, 0.0, 1.0);
  let eta = clamp(ior, 1.0, 2.5);
  let f0_s = (eta - 1.0) / (eta + 1.0);
  let f0 = f0_s * f0_s;
  let fresnel = clamp(f0 + (1.0 - f0) * bm_pow_safe(1.0 - cos_t, 5.0), 0.0, 1.0);
  let disp = clamp(dispersion, 0.0, 0.2);
  let t_r = bm_se_refract_ray(inc, n, max(eta - disp * 0.5, 1.0));
  let t_g = bm_se_refract_ray(inc, n, eta);
  let t_b = bm_se_refract_ray(inc, n, eta + disp * 0.5);
  let d_r = z / max(-t_r.z, 0.15);
  let d_g = z / max(-t_g.z, 0.15);
  let d_b = z / max(-t_b.z, 0.15);
  let uv_r = clamp((p + t_r.xy * d_r) * 0.5 + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let uv_g = clamp((p + t_g.xy * d_g) * 0.5 + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let uv_b = clamp((p + t_b.xy * d_b) * 0.5 + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  return BmOpticalDomeSample(
    select(vec3<f32>(0.0, 0.0, 1.0), n, inside > 0.0),
    select(0.0, fresnel, inside > 0.0),
    mix(uv, uv_r, inside),
    mix(uv, uv_g, inside),
    mix(uv, uv_b, inside),
    d_g * inside,
    inside,
  );
}

fn bm_beer_lambert_absorb(depth: f32, extinction_rgb: vec3<f32>, base_albedo: vec3<f32>) -> vec3<f32> {
  let d = max(depth, 0.0);
  let sigma = max(extinction_rgb, vec3<f32>(0.0));
  let albedo = max(base_albedo, vec3<f32>(0.0));
  return albedo * exp(-sigma * d);
}
