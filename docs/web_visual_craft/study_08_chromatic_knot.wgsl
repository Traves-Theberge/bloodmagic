// SPDX-License-Identifier: MIT
// Study 08 — Chromatic Caustic Knot (Linear HDR WebGPU, v4 braided hourglass ribbons + meridian bead arcs).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=split, p2=gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn rot_xyz(p: vec3<f32>, rx: f32, ry: f32, rz: f32) -> vec3<f32> {
  let cx = cos(rx); let sx = sin(rx);
  let y1 = p.y * cx - p.z * sx;
  let z1 = p.y * sx + p.z * cx;
  let cy = cos(ry); let sy = sin(ry);
  let x2 = p.x * cy + z1 * sy;
  let z2 = -p.x * sy + z1 * cy;
  let cz = cos(rz); let sz = sin(rz);
  return vec3<f32>(x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2);
}

fn channel_rgb(ch: u32) -> vec3<f32> {
  if (ch == 0u) { return vec3<f32>(1.00, 0.035, 0.03); }
  if (ch == 1u) { return vec3<f32>(0.025, 1.00, 0.16); }
  return vec3<f32>(0.055, 0.34, 1.00);
}

fn eval_ribbon_pt(o_idx: u32, ch: u32, s: f32, t: f32, spin: f32, split: f32) -> vec4<f32> {
  let hemi = select(-1.0, 1.0, (o_idx & 1u) == 0u);
  let k_c = (f32(o_idx) / 7.0) - 0.5;
  let ch_f = f32(ch) - 1.0;

  let ang = s * TAU + t * 0.32 * spin * hemi + k_c * 1.15;
  let sv = sin(ang);
  let cv = cos(ang);

  let outer_mask = smoothstep(-0.22, 0.36, sv);
  let inner_mask = 1.0 - outer_mask;

  // Wide, open spherical wing arcs filling the frame.
  let lobe_r = 0.88 + 0.07 * sin(f32(o_idx) * 1.15);
  let lobe_x = lobe_r * cv * 1.03;
  let lobe_y = hemi * lobe_r * pow(max(sv, 0.0), 0.74);

  // Single fused multi-strand hourglass waist (zero double-eyebrow gap).
  let waist_x = 0.54 * cv;
  let ax = abs(cv);
  let waist_y = k_c * (0.024 + 0.25 * pow(ax, 2.5)) + 0.008 * sin(ang * 2.0 + k_c * 6.0);

  let wx = mix(waist_x, lobe_x, outer_mask);
  let wy = mix(waist_y, lobe_y, outer_mask);
  let wz = 0.34 * sin(ang + k_c * 2.2 + t * 0.16 * spin) * (0.28 + 0.72 * outer_mask);

  let fan_rz = k_c * 1.62 * outer_mask + 0.04 * sin(t * 0.20 * spin + k_c * 3.0);
  let fan_ry = k_c * 0.55 * outer_mask + 0.16 * sin(t * 0.14 * spin);
  let p = rot_xyz(vec3<f32>(wx, wy, wz), 0.0, fan_ry, fan_rz);

  // Pure saturated RGB dispersion outside, converging to exact zero offset in the waist.
  let disp = ch_f * split * (0.002 + 0.050 * outer_mask);
  let pd = rot_xyz(p, disp * 0.55, disp * 0.85, disp * 1.0 * hemi);
  let sx_raw = pd.x + ch_f * 0.026 * split * outer_mask;
  let sy_raw = pd.y + ch_f * 0.012 * split * outer_mask * hemi;

  let zz = pd.z + 3.05;
  let persp = 3.12 / max(zz, 0.7);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let nx = (sx_raw * persp * 0.45 * min_d) / (0.5 * res.x);
  let ny = (sy_raw * persp * 0.46 * min_d) / (0.5 * res.y);
  return vec4<f32>(nx, ny, zz, inner_mask);
}

struct RibbonOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
  @location(3) waist: f32,
};

@vertex
fn vs_ribbon(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> RibbonOut {
  let n_segs = 192u;
  let n_orbits = 8u;
  let seg_i = iid % n_segs;
  let rem = iid / n_segs;
  let orb_i = rem % n_orbits;
  let ch = rem / n_orbits;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let split = clamp(u.u1.y, 0.0, 2.2);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  let s0 = f32(seg_i) / f32(n_segs);
  let s1 = f32(seg_i + 1u) / f32(n_segs);
  let p0 = eval_ribbon_pt(orb_i, ch, s0, t, spin, split);
  let p1 = eval_ribbon_pt(orb_i, ch, s1, t, spin, split);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let px0 = p0.xy * 0.5 * res;
  let px1 = p1.xy * 0.5 * res;
  let delta = px1 - px0;
  let len = max(length(delta), 0.001);
  let dir = delta / len;
  let perp = vec2<f32>(-dir.y, dir.x);

  let waist_m = (p0.w + p1.w) * 0.5;
  let half_w = (5.4 + 1.4 * waist_m) * (min_d / 1080.0);
  let pad_len = half_w * 0.22;

  var cx_i = 0.0;
  var cy_i = 0.0;
  if (vid == 0u) { cx_i = 0.0; cy_i = -1.0; }
  else if (vid == 1u) { cx_i = 1.0; cy_i = -1.0; }
  else if (vid == 2u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 3u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 4u) { cx_i = 1.0; cy_i = -1.0; }
  else { cx_i = 1.0; cy_i =  1.0; }

  let base_px = mix(px0 - dir * pad_len, px1 + dir * pad_len, cx_i);
  let final_px = base_px + perp * (cy_i * half_w);
  let ndc = final_px / (0.5 * res);

  let depth_w = smoothstep(4.2, 1.9, (p0.z + p1.z) * 0.5);
  let e = (0.24 + 0.18 * depth_w) * (1.0 + 2.1 * waist_m) * gain;

  var out: RibbonOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = vec2<f32>(cx_i, cy_i);
  out.color = channel_rgb(ch);
  out.energy = e;
  out.waist = waist_m;
  return out;
}

@fragment
fn fs_ribbon(in: RibbonOut) -> @location(0) vec4<f32> {
  let d = abs(in.local.y);
  let core = exp(-d * d * 10.0);
  let sheath = exp(-d * d * 2.4) * 0.22;
  let val = (core + sheath) * in.energy;
  let col = mix(in.color, vec3<f32>(1.0, 1.0, 1.0), in.waist * 0.28);
  return vec4<f32>(col * val, val);
}

struct BeadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
};

@vertex
fn vs_bead(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> BeadOut {
  let n_beads = 56u;
  let n_trails = 4u;
  let bi = iid % n_beads;
  let rem = iid / n_beads;
  let tr = rem % n_trails;
  let ch = rem / n_trails;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let split = clamp(u.u1.y, 0.0, 2.2);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  let ch_f = f32(ch) - 1.0;
  let ang = (f32(bi) / f32(n_beads)) * TAU + t * 0.36 * spin;
  let lon = (f32(tr) - 1.5) * 0.44 + t * 0.12 * spin;

  // Full-sphere meridian circles rotated +0.56 rad (+32 deg CCW) for sweeping '\' dotted arcs.
  let mx = 0.93 * cos(ang) * sin(lon);
  let my = 0.93 * sin(ang);
  let mz = 0.93 * cos(ang) * cos(lon);
  let p = rot_xyz(vec3<f32>(mx, my, mz), 0.0, 0.0, 0.56);

  let zz = p.z + 3.05;
  let persp = 3.12 / max(zz, 0.7);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let sc = min_d / 1080.0;
  let cx = p.x * persp * 0.45 * min_d + ch_f * 13.0 * split * sc;
  let cy = p.y * persp * 0.46 * min_d + ch_f * 7.5 * split * sc;

  var qx = 0.0;
  var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let depth_w = smoothstep(3.95, 2.10, zz);
  let rad = (6.0 + 2.0 * (1.0 - depth_w)) * sc;
  let final_px = vec2<f32>(cx, cy) + vec2<f32>(qx, qy) * rad;
  let ndc = final_px / (0.5 * res);

  var out: BeadOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = vec2<f32>(qx, qy);
  out.color = channel_rgb(ch);
  out.energy = (0.34 + 1.15 * depth_w) * gain;
  return out;
}

@fragment
fn fs_bead(in: BeadOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let core = exp(-r2 * 15.0);
  let halo = exp(-r2 * 3.6) * 0.28;
  let val = (core + halo) * in.energy;
  return vec4<f32>(in.color * val, val);
}
