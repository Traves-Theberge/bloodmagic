// SPDX-License-Identifier: MIT
// Study 15 — Hypnotic Spiral v2 (4x RGSS chrome-shaded 2-arm logarithmic spiral, fixed twist & AgX pure B&W).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin_speed, p1=twist_mul (0.4..1.8 -> *23.0), p2=arm_count (1..4), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const TAU: f32 = 6.28318530718;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn eval_spiral(uv: vec2<f32>, t: f32, speed: f32, twist: f32, arms: f32) -> f32 {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let p = vec2<f32>((uv.x - 0.5) * res.x / min_d, (uv.y - 0.5) * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Tight logarithmic multi-arm spiral matching reference density (twist ≈ 23.0).
  let lr = log(max(r, 0.002));
  let phase = arms * ang + twist * lr - t * 2.0 * speed;
  let f = fract(phase / TAU);

  // Balanced 50/50 duty-cycle chrome tunnel matching the reference's crisp black & metallic silver bands!
  let duty = smoothstep(0.0, 0.025, f) * (1.0 - smoothstep(0.48, 0.515, f));
  // Rotating anisotropic brushed-chrome sheen sweeping smoothly across the bright spiral half.
  let sheen = 0.5 + 0.5 * cos((ang * 2.0 - 0.8 + t * 0.35 * speed) + (f - 0.25) * 4.2);
  let metal_hi = pow(sheen, 1.45);
  let base_l = duty * (0.04 + 0.96 * metal_hi);
  // Steep power keeps rich obsidian troughs (0.0005), glossy silver midtones, and pure white chrome peaks (5.6).
  let hdr_l = mix(0.0005, 5.6, pow(base_l, 2.4));

  // Guard extreme sub-pixel frequency at pinpoint singularity core.
  let core_aa = smoothstep(0.006, 0.036, r);
  return mix(0.45, hdr_l, core_aa);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let twist = 23.0 * clamp(u.u1.y, 0.4, 1.8);
  let arms = max(1.0, round(clamp(u.u1.z, 1.0, 4.0)));
  let tx = 1.0 / max(u.u0.y, 1.0);
  let ty = 1.0 / max(u.u0.z, 1.0);

  let s0 = eval_spiral(in.uv + vec2<f32>(-0.375 * tx,  0.125 * ty), t, speed, twist, arms);
  let s1 = eval_spiral(in.uv + vec2<f32>( 0.125 * tx,  0.375 * ty), t, speed, twist, arms);
  let s2 = eval_spiral(in.uv + vec2<f32>( 0.375 * tx, -0.125 * ty), t, speed, twist, arms);
  let s3 = eval_spiral(in.uv + vec2<f32>(-0.125 * tx, -0.375 * ty), t, speed, twist, arms);
  let v = (s0 + s1 + s2 + s3) * 0.25;
  return vec4<f32>(vec3<f32>(v, v, v), 1.0);
}
