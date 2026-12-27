// SPDX-License-Identifier: MIT
// Study 15 — Hypnotic Spiral v4 (8-sample RGSS liquid-mercury brushed-chrome tunnel, exact twist & 50/50 AgX contrast).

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

fn eval_spiral(uv: vec2<f32>, t: f32, speed: f32, twist: f32, arms: f32) -> vec3<f32> {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let p = vec2<f32>((uv.x - 0.5) * res.x / min_d, (uv.y - 0.5) * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Exact twist = 23.0 with subtle helical breathing depth undulation.
  let lr = log(max(r, 0.0014));
  let breath = 0.045 * sin(lr * 2.8 - t * 0.9 * speed);
  let phase = arms * ang + twist * (lr + breath) - t * 2.0 * speed;
  let f = fract(phase / TAU);

  // Balanced 50/50 obsidian-and-chrome duty cycle matching reference rhythm.
  let duty = smoothstep(0.0, 0.022, f) * (1.0 - smoothstep(0.475, 0.512, f));

  // Anisotropic dual-lobe liquid-chrome reflections (crisp razor black->white jump + silky silver falloff + grazing glint).
  let lobe_a = pow(0.5 + 0.5 * cos((ang * 2.0 - 0.78 + t * 0.36 * speed) + (f - 0.24) * 4.4), 1.55);
  let lobe_b = pow(0.5 + 0.5 * cos((ang * 2.0 + 2.15 - t * 0.22 * speed) - (f - 0.14) * 6.2), 3.4) * 0.38;
  let spec = clamp(0.06 + 0.94 * max(lobe_a, lobe_b), 0.0, 1.0);
  let chrome_val = duty * spec;

  // Razor pure white peak (5.8) over pure obsidian trough (0.0005) under AgX.
  let l_hdr = mix(0.0005, 5.8, pow(chrome_val, 2.25));
  // Faint cool liquid-mercury sheen exclusively on silver mid-slope transitions.
  let mid_band = chrome_val * (1.0 - chrome_val) * 4.0;
  var col = vec3<f32>(l_hdr) + vec3<f32>(-0.04, 0.015, 0.085) * mid_band * l_hdr * 0.22;

  // Radial Nyquist frequency blend only at extreme sub-pixel core (no dull gray blob!).
  let core_freq = smoothstep(0.002, 0.022, r);
  let core_ring = mix(0.0005, 2.6, 0.5 + 0.5 * cos(lr * 32.0 - t * 2.8 * speed));
  col = mix(vec3<f32>(core_ring * 0.5 + 0.35), max(col, vec3<f32>(0.0)), core_freq);
  return col;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let twist = 23.0 * clamp(u.u1.y, 0.4, 1.8);
  let arms = max(1.0, round(clamp(u.u1.z, 1.0, 4.0)));
  let tx = 1.0 / max(u.u0.y, 1.0);
  let ty = 1.0 / max(u.u0.z, 1.0);

  // 8-sample rotated-grid supersampling (N-Rooks pattern) eliminates inner-core moire cleanly!
  var acc = vec3<f32>(0.0);
  acc = acc + eval_spiral(in.uv + vec2<f32>(-0.4375 * tx,  0.0625 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>(-0.3125 * tx, -0.3125 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>(-0.1875 * tx,  0.3125 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>(-0.0625 * tx, -0.0625 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>( 0.0625 * tx,  0.4375 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>( 0.1875 * tx, -0.4375 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>( 0.3125 * tx,  0.1875 * ty), t, speed, twist, arms);
  acc = acc + eval_spiral(in.uv + vec2<f32>( 0.4375 * tx, -0.1875 * ty), t, speed, twist, arms);
  return vec4<f32>(acc * 0.125, 1.0);
}
