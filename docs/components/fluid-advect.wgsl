// SPDX-License-Identifier: MIT
// Reusable fragment-based curl velocity + anti-diffusive MacCormack (BFECC-clamped) HDR dye advection.
// Pairs directly with hdr-stage.js createPingPong() on baseline rgba16float targets (no storage-texture feature required).

struct FluidParams {
  dims: vec2<f32>,
  dt: f32,
  time_s: f32,
  curl_scale: f32,
  curl_strength: f32,
  swirl_strength: f32,
  decay: f32,
};

@group(0) @binding(0) var u_sampler: sampler;
@group(0) @binding(1) var dye_in: texture_2d<f32>;
@group(0) @binding(2) var vel_tex: texture_2d<f32>;
@group(0) @binding(3) var<uniform> fp: FluidParams;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn fa_hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(123.34, 456.21));
  q = q + dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn fa_vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = fa_hash21(i);
  let b = fa_hash21(i + vec2<f32>(1.0, 0.0));
  let c = fa_hash21(i + vec2<f32>(0.0, 1.0));
  let d = fa_hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fa_fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(0.80, 0.60, -0.60, 0.80);
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * fa_vnoise(p);
    p = rot * p * 2.03 + vec2<f32>(13.7, -9.1);
    amp = amp * 0.5;
  }
  return acc;
}

@fragment
fn fs_curl_velocity(in: VsOut) -> @location(0) vec4<f32> {
  let eps = 0.012;
  let p = (in.uv - vec2<f32>(0.5)) * fp.curl_scale + vec2<f32>(fp.time_s * 0.14, -fp.time_s * 0.09);
  let nx1 = fa_fbm(p + vec2<f32>(eps, 0.0));
  let nx0 = fa_fbm(p - vec2<f32>(eps, 0.0));
  let ny1 = fa_fbm(p + vec2<f32>(0.0, eps));
  let ny0 = fa_fbm(p - vec2<f32>(0.0, eps));
  let inv2e = 0.5 / eps;
  let curl_v = vec2<f32>((ny1 - ny0) * inv2e, -(nx1 - nx0) * inv2e) * fp.curl_strength;

  let d = in.uv - vec2<f32>(0.5);
  let r = max(length(d), 0.008);
  let tang = vec2<f32>(-d.y, d.x) / r;
  let swirl_v = tang * fp.swirl_strength / (0.18 + r);

  let vel = curl_v + swirl_v;
  return vec4<f32>(vel, length(vel), 1.0);
}

@fragment
fn fs_maccormack_dye(in: VsOut) -> @location(0) vec4<f32> {
  let texel = 1.0 / max(fp.dims, vec2<f32>(1.0));
  let vel = textureSample(vel_tex, u_sampler, in.uv).xy;
  let back_uv = clamp(in.uv - vel * fp.dt, texel * 0.5, vec2<f32>(1.0) - texel * 0.5);

  let phi_fwd = textureSample(dye_in, u_sampler, back_uv);
  let vel_back = textureSample(vel_tex, u_sampler, back_uv).xy;
  let rev_uv = clamp(back_uv + vel_back * fp.dt, texel * 0.5, vec2<f32>(1.0) - texel * 0.5);
  let phi_rev = textureSample(dye_in, u_sampler, rev_uv);
  let phi_src = textureSample(dye_in, u_sampler, in.uv);

  let corr = phi_fwd + 0.5 * (phi_src - phi_rev);

  let s0 = textureSample(dye_in, u_sampler, back_uv + vec2<f32>(-texel.x, -texel.y));
  let s1 = textureSample(dye_in, u_sampler, back_uv + vec2<f32>( texel.x, -texel.y));
  let s2 = textureSample(dye_in, u_sampler, back_uv + vec2<f32>(-texel.x,  texel.y));
  let s3 = textureSample(dye_in, u_sampler, back_uv + vec2<f32>( texel.x,  texel.y));
  let lo = min(phi_fwd, min(min(s0, s1), min(s2, s3)));
  let hi = max(phi_fwd, max(max(s0, s1), max(s2, s3)));

  let clamped = clamp(corr, lo, hi);
  return vec4<f32>(max(clamped.rgb * fp.decay, vec3<f32>(0.0)), clamp(clamped.a, 0.0, 1.0));
}
