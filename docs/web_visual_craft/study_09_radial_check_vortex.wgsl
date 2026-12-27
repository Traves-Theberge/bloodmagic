// SPDX-License-Identifier: MIT
// Study 09 — Radial Check Vortex v4 (dual-torsion scalloped optical funnel, sculpted porcelain/obsidian micro-bevels).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=wave_twist, p1=spin_speed, p2=sectors, study_id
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

fn eval_vortex(uv: vec2<f32>, t: f32, twist: f32, speed: f32, sec_mul: f32) -> vec3<f32> {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let p = vec2<f32>((uv.x - 0.5) * res.x / min_d, (uv.y - 0.5) * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Dual-torsion scalloped optical funnel: counter-warping concentric bands induce peripheral-drift depth.
  let lr = log(max(r, 0.002));
  let n_sec = 42.0 * clamp(sec_mul, 0.5, 1.5);
  let band_zone = floor((lr * 1.15 - t * 0.14 * speed) * 2.0);
  let alt_dir = select(-1.0, 1.0, fract(band_zone * 0.5) < 0.5);

  let breathe = sin(lr * 4.2 * twist - t * 0.52 * speed) * 0.24;
  let torsion = 0.068 * sin(lr * 6.8 * twist - t * 0.22 * speed) * alt_dir;
  let sec_phase = (ang / TAU) * n_sec + t * 0.045 * speed + torsion;
  let sec_f = fract(sec_phase);

  // Crisp concave teardrop scallop cusp across each tile.
  let sx = abs(sec_f * 2.0 - 1.0);
  let arch = pow(sx, 1.42) * 0.50;
  let rad_phase = lr * 11.4 + breathe - arch - t * 0.36 * speed;
  let rad_f = fract(rad_phase);

  let sec_i = floor(sec_phase);
  let rad_i = floor(rad_phase);
  let parity = fract((sec_i + rad_i) * 0.5);
  let is_white = parity < 0.5;

  // Sculpted 3D pillow dome on porcelain white tiles and recessed obsidian trough seams.
  let dome_u = sin(sec_f * 3.14159265359);
  let dome_v = sin(rad_f * 3.14159265359);
  let dome = pow(clamp(dome_u * dome_v, 0.0, 1.0), 0.36);
  let seam_w = smoothstep(0.0, 0.08, min(rad_f, 1.0 - rad_f));
  let seam_s = smoothstep(0.0, 0.06, min(sec_f, 1.0 - sec_f));
  let seam = seam_w * seam_s;

  // Grazing key-light bevel highlight + ultra-faint prismatic dispersion glint on crests.
  let light_dir = normalize(vec2<f32>(0.55, -0.78));
  let n_grad = (vec2<f32>(sec_f - 0.5, rad_f - 0.5)) * 2.0;
  let lit = clamp(0.62 + 0.38 * dot(n_grad, light_dir), 0.15, 1.25);
  let crest = pow(max(0.0, dome_u * (1.0 - abs(rad_f - 0.16) * 6.0)), 3.0);

  let w_lin = (3.4 + 2.4 * dome * lit) * (0.42 + 0.58 * seam);
  let b_lin = (0.0005 + 0.018 * (1.0 - seam) + 0.032 * pow(dome, 2.2) * max(lit - 0.72, 0.0));
  var col = select(vec3<f32>(b_lin), vec3<f32>(w_lin), is_white);
  // Subtle chromatic edge sheen ONLY on grazing porcelain wave crests.
  let disp = vec3<f32>(0.42, 0.18, 0.55) * crest * select(0.0, 0.18, is_white) * smoothstep(0.06, 0.45, r);
  col = col + disp;

  // Seamless multi-ring vortex convergence right to the singularity (no dull flat gray disc!).
  let inner_rings = 0.5 + 0.5 * cos(lr * 26.0 - ang * 2.0 - t * 1.6 * speed);
  let core_tex = mix(0.001, 2.2, smoothstep(0.28, 0.78, inner_rings));
  let core_blend = smoothstep(0.008, 0.062, r);
  let depth_ao = smoothstep(0.004, 0.14, r) * 0.45 + 0.55;
  return mix(vec3<f32>(core_tex), col * depth_ao, core_blend);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let twist = clamp(u.u1.x, 0.2, 2.2);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let sec_mul = clamp(u.u1.z, 0.5, 1.5);
  let tx = 1.0 / max(u.u0.y, 1.0);
  let ty = 1.0 / max(u.u0.z, 1.0);

  let c0 = eval_vortex(in.uv + vec2<f32>(-0.375 * tx,  0.125 * ty), t, twist, speed, sec_mul);
  let c1 = eval_vortex(in.uv + vec2<f32>( 0.125 * tx,  0.375 * ty), t, twist, speed, sec_mul);
  let c2 = eval_vortex(in.uv + vec2<f32>( 0.375 * tx, -0.125 * ty), t, twist, speed, sec_mul);
  let c3 = eval_vortex(in.uv + vec2<f32>(-0.125 * tx, -0.375 * ty), t, twist, speed, sec_mul);
  return vec4<f32>((c0 + c1 + c2 + c3) * 0.25, 1.0);
}
