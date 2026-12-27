// SPDX-License-Identifier: MIT
// Study 07 — Gyro Armillary (Hardware 4x MSAA + depth24plus procedural sphere + 4 nested gimbal torus rings).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=tilt, p2=scale, study_id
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

fn eval_mesh_pt(mesh_id: u32, iu: f32, iv: f32, t: f32, spin: f32, tilt: f32, sc: f32) -> vec3<f32> {
  let ph = t * 0.55 * spin;
  let u_a = iu * TAU;
  let cu = cos(u_a); let su = sin(u_a);

  if (mesh_id == 0u) {
    // Central high-tessellation sphere.
    let v_a = (iv - 0.5) * PI;
    let cv = cos(v_a); let sv = sin(v_a);
    let p = vec3<f32>(0.62 * sc * cv * cu, 0.62 * sc * sv, 0.62 * sc * cv * su);
    return rot_xyz(p, 0.42 * tilt + ph * 0.25, ph * 0.45, -0.18);
  }
  let v_a = iv * TAU;
  let cv = cos(v_a); let sv = sin(v_a);
  var r_maj = 0.86; var r_min = 0.14;
  var rx = 0.0; var ry = 0.0; var rz = 0.0;
  if (mesh_id == 1u) {
    // Inner equatorial ring.
    r_maj = 0.86; r_min = 0.135;
    rx = 0.30 * tilt; ry = ph * 0.7; rz = 0.22;
  } else if (mesh_id == 2u) {
    // Bold vertical front meridian ring matching reference silhouette.
    r_maj = 1.24; r_min = 0.115;
    rx = 1.46 + ph * 0.4; ry = 0.18 * tilt; rz = 0.16;
  } else if (mesh_id == 3u) {
    // Tilted diagonal ring.
    r_maj = 1.38; r_min = 0.102;
    rx = 0.76 * tilt; ry = -ph * 0.45 + 0.82; rz = 1.12;
  } else {
    // Wide outer orbital ring.
    r_maj = 1.72; r_min = 0.072;
    rx = 0.28 * tilt + 0.08; ry = ph * 0.30; rz = -0.34;
  }
  let p = vec3<f32>((r_maj + r_min * cv) * sc * cu, r_min * sc * sv, (r_maj + r_min * cv) * sc * su);
  return rot_xyz(p, rx, ry, rz);
}

fn project_pt(wp: vec3<f32>) -> vec4<f32> {
  let zz = wp.z + 4.45;
  let aspect = u.u0.y / max(u.u0.z, 1.0);
  let fov = 2.86;
  let nx = (wp.x * fov) / (zz * aspect);
  let ny = (wp.y * fov) / zz;
  let nz = clamp((zz - 1.0) / 7.5, 0.0, 1.0);
  return vec4<f32>(nx, ny, nz, 1.0);
}

fn mesh_nu(m: u32) -> u32 {
  if (m == 0u) { return 28u; }
  if (m == 1u) { return 42u; }
  if (m == 2u) { return 48u; }
  if (m == 3u) { return 50u; }
  return 56u;
}
fn mesh_nv(m: u32) -> u32 {
  if (m == 0u) { return 16u; }
  return 10u;
}

// Pass 1: solid matte #282828 depth-occluding triangle mesh (5 meshes x 56*16 max quads).
struct FillOut {
  @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_fill(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FillOut {
  let max_q = 56u * 16u;
  let m = iid / max_q;
  let q = iid % max_q;
  let nu = mesh_nu(m);
  let nv = mesh_nv(m);
  let iu = q % nu;
  let iv = q / nu;
  var o: FillOut;
  if (iv >= nv) {
    o.pos = vec4<f32>(9.0, 9.0, 1.0, 1.0);
    return o;
  }
  var du = 0u; var dv = 0u;
  if (vid == 0u) { du = 0u; dv = 0u; }
  else if (vid == 1u) { du = 1u; dv = 0u; }
  else if (vid == 2u) { du = 1u; dv = 1u; }
  else if (vid == 3u) { du = 0u; dv = 0u; }
  else if (vid == 4u) { du = 1u; dv = 1u; }
  else { du = 0u; dv = 1u; }
  let wp = eval_mesh_pt(m, f32(iu + du) / f32(nu), f32(iv + dv) / f32(nv), u.u0.x, clamp(u.u1.x, 0.0, 2.5), clamp(u.u1.y, 0.2, 1.8), clamp(u.u1.z, 0.65, 1.35));
  o.pos = project_pt(wp);
  return o;
}

@fragment
fn fs_fill() -> @location(0) vec4<f32> {
  // Exact matte #282828 in linear space matching reference corner RGB [40,40,40].
  return vec4<f32>(0.0212, 0.0212, 0.0212, 1.0);
}

// Pass 2: crisp bright white depth-tested wireframe edges biased slightly forward.
struct WireOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) cue: f32,
};

@vertex
fn vs_wire(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> WireOut {
  let max_q = 56u * 16u;
  let m = iid / max_q;
  let q = iid % max_q;
  let nu = mesh_nu(m);
  let nv = mesh_nv(m);
  let iu = q % nu;
  let iv = q / nu;
  var o: WireOut;
  if (iv >= nv) {
    o.pos = vec4<f32>(9.0, 9.0, 1.0, 1.0);
    o.cue = 0.0;
    return o;
  }
  // 2 segments per quad = 4 vertices (line-list): u-edge and v-edge.
  var du = 0u; var dv = 0u;
  if (vid == 1u) { du = 1u; dv = 0u; }
  else if (vid == 3u) { du = 0u; dv = 1u; }
  let wp = eval_mesh_pt(m, f32(iu + du) / f32(nu), f32(iv + dv) / f32(nv), u.u0.x, clamp(u.u1.x, 0.0, 2.5), clamp(u.u1.y, 0.2, 1.8), clamp(u.u1.z, 0.65, 1.35));
  var pr = project_pt(wp);
  pr.z = max(pr.z - 0.0018, 0.0);
  o.pos = pr;
  let z_dist = wp.z + 4.45;
  o.cue = clamp(1.0 - (z_dist - 2.8) * 0.14, 0.62, 1.0);
  return o;
}

@fragment
fn fs_wire(in: WireOut) -> @location(0) vec4<f32> {
  let l = 1.65 * in.cue;
  return vec4<f32>(l, l * 1.005, l * 1.01, 1.0);
}
