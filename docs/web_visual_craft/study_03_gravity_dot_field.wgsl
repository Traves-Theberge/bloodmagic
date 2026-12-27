// SPDX-License-Identifier: MIT
// Study 03 — Gravity Dot Field (48,400 instanced 3D perspective HDR glowing spheres with normal-slope caustic rim).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=well_depth, p1=wave_amp, p2=cam_elev, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

fn well_height(x: f32, z: f32, well_d: f32, wave_a: f32, t: f32) -> f32 {
  let wx = x + 0.52;
  let wz = z - 0.20;
  let r = sqrt(wx * wx + wz * wz + 0.001);
  let funnel = -2.65 * well_d * exp(-(r * r) / 3.4);
  let lip = 0.68 * exp(-pow((r - 2.45) / 0.68, 2.0));
  let ripples = 0.26 * wave_a * sin(r * 2.55 - t * 1.15) * exp(-r * 0.068);
  let bg_wave = 0.16 * wave_a * cos(x * 0.52 + t * 0.35) * sin(z * 0.45 - t * 0.25);
  return funnel + lip + ripples + bg_wave;
}

struct DotOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) lum: f32,
};

@vertex
fn vs_dot(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> DotOut {
  let nx = 168u;
  let nz = 168u;
  let ix = iid % nx;
  let iz = iid / nx;

  let t = u.u0.x;
  let well_d = clamp(u.u1.x, 0.25, 1.8);
  let wave_a = clamp(u.u1.y, 0.0, 2.2);
  let elev = clamp(u.u1.z, 0.65, 1.5);

  let ux = f32(ix) / f32(nx - 1u);
  let uz = f32(iz) / f32(nz - 1u);

  // Full-bleed horizon kissing very top edge with deep elevated look-down angle!
  let x = (ux * 2.0 - 1.0) * 24.0;
  let z = -7.6 + pow(uz, 1.18) * 56.0;
  let y = well_height(x, z, well_d, wave_a, t);

  let eps = 0.16;
  let hx = (well_height(x + eps, z, well_d, wave_a, t) - y) / eps;
  let hz = (well_height(x, z + eps, well_d, wave_a, t) - y) / eps;
  let n_w = normalize(vec3<f32>(-hx, 1.0, -hz));
  let l_dir = normalize(vec3<f32>(0.18, 0.72, -0.67));
  let ndl = max(dot(n_w, l_dir), 0.0);

  let cam_pos = vec3<f32>(0.0, 5.45 * elev, -9.4);
  let cam_tgt = vec3<f32>(0.0, -3.15, 5.2);
  let fwd = normalize(cam_tgt - cam_pos);
  let right = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), fwd));
  let up = cross(fwd, right);

  let rel = vec3<f32>(x, y, z) - cam_pos;
  let cx = dot(rel, right);
  let cy = dot(rel, up);
  let cz = dot(rel, fwd);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let fov = res.y * 0.88;
  let safe_z = max(cz, 0.5);
  let sx = res.x * 0.5 + (cx / safe_z) * fov;
  let sy = res.y * 0.5 - (cy / safe_z) * fov;

  let r_well = sqrt((x + 0.52) * (x + 0.52) + (z - 0.20) * (z - 0.20));
  let rim_caustic = exp(-pow((r_well - 2.38) / 0.64, 2.0)) * 1.45;
  let throat_dim = smoothstep(0.45, 2.05, r_well);
  let dist_fade = smoothstep(64.0, 6.0, cz);

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let base_rad = (31.0 / safe_z) * (res.y / 1080.0);
  let rad = clamp(base_rad * (0.55 + 0.65 * ndl + 0.45 * rim_caustic), 1.0, 7.6);
  let fp = vec2<f32>(sx, sy) + vec2<f32>(qx, qy) * rad;
  var ndc = vec2<f32>(fp.x / res.x * 2.0 - 1.0, 1.0 - fp.y / res.y * 2.0);
  if (cz <= 0.45) { ndc = vec2<f32>(9.0, 9.0); }

  var o: DotOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.lum = (0.45 + 1.05 * pow(ndl, 1.55) + rim_caustic * 1.15) * (0.20 + 0.80 * throat_dim) * (0.34 + 0.66 * dist_fade);
  return o;
}

@fragment
fn fs_dot(in: DotOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let disc = smoothstep(1.0, 0.52, sqrt(r2));
  let v = disc * in.lum;
  return vec4<f32>(vec3<f32>(v, v, v), v);
}
