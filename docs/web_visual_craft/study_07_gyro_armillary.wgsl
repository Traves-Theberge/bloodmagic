// SPDX-License-Identifier: MIT
// Study 07 — Gyro Armillary (BloodMagic Precision Instrument Edition)
// Hardware 4x MSAA + depth24plus nested kinematic gimbal hierarchy, lathed trunnion
// bearing axles, optical-grade fwidth AA wireframe + degree ticks, studio PBR & crimson core.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=tilt, p2=scale, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const MAX_Q: u32 = 2464u;
const CAM_Z: f32 = 5.66;
const FOV: f32 = 2.86;
const CAM_OFF_X: f32 = 0.06;

const R0_SPH: f32 = 0.62;
const R1_MAJ: f32 = 0.90;
const R1_MIN: f32 = 0.140;
const R2_MAJ: f32 = 1.33;
const R2_MIN: f32 = 0.086;
const R3_MAJ: f32 = 1.56;
const R3_MIN: f32 = 0.106;
const R4_MAJ: f32 = 2.02;
const R4_MIN: f32 = 0.065;

fn rot_x(a: f32) -> mat3x3<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(0.0, c, s),
    vec3<f32>(0.0, -s, c)
  );
}

fn rot_y(a: f32) -> mat3x3<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(c, 0.0, -s),
    vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(s, 0.0, c)
  );
}

fn rot_z(a: f32) -> mat3x3<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat3x3<f32>(
    vec3<f32>(c, s, 0.0),
    vec3<f32>(-s, c, 0.0),
    vec3<f32>(0.0, 0.0, 1.0)
  );
}

struct GimbalRig {
  m4: mat3x3<f32>,
  m3: mat3x3<f32>,
  m2: mat3x3<f32>,
  m1: mat3x3<f32>,
  m0: mat3x3<f32>,
  h43: mat3x3<f32>,
  h32: mat3x3<f32>,
  h21: mat3x3<f32>,
  h10: mat3x3<f32>,
};

fn build_rig(t: f32, spin: f32, tilt: f32) -> GimbalRig {
  let ph = t * 0.55 * spin;
  let tk = clamp(tilt, 0.2, 1.8);
  let yaw_outer = 0.14 * sin(ph * 0.45);
  let sway_x = -0.34 * mix(0.65, 1.0, tk * 0.6) + 0.10 * sin(ph * 0.55);
  let sway_z = 0.28 + 0.06 * cos(ph * 0.40);
  // Nested parent -> child hinge chain: each child rotates around its parent's local +X hinge axis.
  let m4 = rot_z(sway_z) * rot_x(sway_x) * rot_y(yaw_outer);
  let h43 = m4 * rot_y(-1.0140);
  let m3 = h43 * rot_x(-1.7976 + ph * 0.52);
  let h32 = m3 * rot_y(-3.3196);
  let m2 = h32 * rot_x(-0.7349 - ph * 0.78);
  let h21 = m2 * rot_y(0.3114);
  let m1 = h21 * rot_x(-0.7152 + ph * 1.04);
  // Sphere polar axle sits inside R1 plane pointing forward-right/back-left at t=0.
  let h10 = m1 * rot_y(-1.58);
  let m0 = h10 * rot_x(ph * 1.35) * rot_z(PI * 0.5);
  return GimbalRig(m4, m3, m2, m1, m0, h43, h32, h21, h10);
}

fn project_pt(wp: vec3<f32>) -> vec4<f32> {
  let zz = wp.z + CAM_Z;
  let aspect = u.u0.y / max(u.u0.z, 1.0);
  let nx = ((wp.x - CAM_OFF_X) * FOV) / (zz * aspect);
  let ny = (wp.y * FOV) / zz;
  let nz = clamp((zz - 0.8) / 9.2, 0.0, 1.0);
  return vec4<f32>(nx, ny, nz, 1.0);
}

fn mesh_nu(m: u32) -> u32 {
  if (m == 0u) { return 64u; }
  if (m == 1u) { return 80u; }
  if (m == 2u) { return 96u; }
  if (m == 3u) { return 112u; }
  return 128u;
}

fn mesh_nv(m: u32) -> u32 {
  if (m == 0u) { return 32u; }
  if (m == 1u) { return 24u; }
  if (m == 2u) { return 20u; }
  if (m == 3u) { return 22u; }
  return 18u;
}

fn mesh_grid_counts(m: u32) -> vec2<f32> {
  if (m == 0u) { return vec2<f32>(36.0, 18.0); }
  if (m == 1u) { return vec2<f32>(42.0, 12.0); }
  if (m == 2u) { return vec2<f32>(52.0, 12.0); }
  if (m == 3u) { return vec2<f32>(60.0, 12.0); }
  return vec2<f32>(72.0, 10.0);
}

// ============================================================================
// Pass 0: Architectural matte studio backdrop + subtle crimson heart & reticle
// ============================================================================
struct BgOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> BgOut {
  var o: BgOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.9999, 1.0);
  return o;
}

@fragment
fn fs_bg(in: BgOut) -> @location(0) vec4<f32> {
  let aspect = u.u0.y / max(u.u0.z, 1.0);
  let p = (in.uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
  let r = length(p);
  let px_sz = 1.0 / max(u.u0.z, 1.0);
  let pulse = 0.88 + 0.12 * sin(u.u0.x * 1.15);

  // Deep gallery matte charcoal-obsidian gradient with whisper of crimson core glow.
  let vignette = smoothstep(0.06, 0.96, r);
  var col = mix(vec3<f32>(0.0210, 0.0210, 0.0222), vec3<f32>(0.0072, 0.0072, 0.0080), vignette);
  let heart = exp(-r * r * 10.5) * 0.0175 * pulse;
  col = col + vec3<f32>(heart, 0.0, 0.0);

  // Razor-thin architectural drafting registration circle + crisp cardinal hairline ticks.
  let rc = abs(r - 0.422);
  let ring_aa = 1.0 - smoothstep(0.0, px_sz * 1.25, rc);
  let ang = atan2(p.y, p.x);
  let tick_fine = smoothstep(0.955, 0.990, cos(ang * 36.0)) * (1.0 - smoothstep(px_sz * 2.5, px_sz * 4.5, abs(r - 0.434)));
  let card_v = (1.0 - smoothstep(0.0, px_sz * 1.0, abs(p.x))) * (1.0 - smoothstep(px_sz * 5.0, px_sz * 7.0, abs(r - 0.438)));
  let card_h = (1.0 - smoothstep(0.0, px_sz * 1.0, abs(p.y))) * (1.0 - smoothstep(px_sz * 5.0, px_sz * 7.0, abs(r - 0.438)));
  col = col + vec3<f32>(0.024, 0.024, 0.026) * (ring_aa * 0.42 + tick_fine * 0.46 + (card_v + card_h) * 0.95);

  // Crisp subtle corner drafting L-brackets (zero text, zero trademarks).
  let cp = abs(in.uv - vec2<f32>(0.5));
  let bx = 0.464;
  let by = 0.450;
  let corner_x = (1.0 - smoothstep(0.0, px_sz * 1.25, abs(cp.x - bx))) * step(by - 0.042, cp.y) * step(cp.y, by + 0.001);
  let corner_y = (1.0 - smoothstep(0.0, px_sz * 1.25, abs(cp.y - by))) * step(bx - 0.032, cp.x) * step(cp.x, bx + 0.001);
  col = col + vec3<f32>(0.068, 0.068, 0.072) * clamp(corner_x + corner_y, 0.0, 1.0);

  // Delicate blood-crimson mid-edge datum hairlines.
  let edge_v = (1.0 - smoothstep(0.0, px_sz * 1.1, abs(p.x))) * step(0.458, abs(p.y)) * step(abs(p.y), 0.482);
  let edge_h = (1.0 - smoothstep(0.0, px_sz * 1.1, abs(p.y))) * step(0.464 * aspect - 0.010, abs(p.x)) * step(abs(p.x), 0.464 * aspect + 0.014);
  col = col + vec3<f32>(0.28, 0.0, 0.0) * (edge_v + edge_h);

  return vec4<f32>(col, 1.0);
}

// ============================================================================
// Pass 1: Solid anodized matte 3D armillary + optical fwidth AA drafting grid
// ============================================================================
struct FillOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) wp: vec3<f32>,
  @location(1) wn: vec3<f32>,
  @location(2) wt: vec3<f32>,
  @location(3) quv: vec2<f32>,
  @location(4) uvn: vec2<f32>,
  @location(5) @interpolate(flat) mesh_id: u32,
  @location(6) ring_local: vec3<f32>,
};

@vertex
fn vs_fill(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FillOut {
  let m = iid / MAX_Q;
  let q = iid % MAX_Q;
  let nu = mesh_nu(m);
  let nv = mesh_nv(m);
  let iu = q % nu;
  let iv = q / nu;
  var o: FillOut;
  if (m >= 5u || iv >= nv) {
    o.pos = vec4<f32>(9.0, 9.0, 1.0, 1.0);
    o.wp = vec3<f32>(0.0);
    o.wn = vec3<f32>(0.0, 1.0, 0.0);
    o.wt = vec3<f32>(1.0, 0.0, 0.0);
    o.quv = vec2<f32>(0.0);
    o.uvn = vec2<f32>(0.0);
    o.mesh_id = 0u;
    o.ring_local = vec3<f32>(0.0);
    return o;
  }

  var du = 0u;
  var dv = 0u;
  if (vid == 1u || vid == 2u || vid == 4u) { du = 1u; }
  if (vid == 2u || vid == 4u || vid == 5u) { dv = 1u; }

  let fu = f32(iu + du) / f32(nu);
  let fv = f32(iv + dv) / f32(nv);
  let sc = clamp(u.u1.z, 0.65, 1.35);
  let rig = build_rig(u.u0.x, clamp(u.u1.x, 0.0, 2.5), clamp(u.u1.y, 0.2, 1.8));
  let gc = mesh_grid_counts(m);

  let u_a = fu * TAU;
  let cu = cos(u_a);
  let su = sin(u_a);

  var lp = vec3<f32>(0.0);
  var ln = vec3<f32>(0.0, 1.0, 0.0);
  var lt = vec3<f32>(1.0, 0.0, 0.0);
  var mat = rig.m0;

  if (m == 0u) {
    let v_a = (fv - 0.5) * PI;
    let cv = cos(v_a);
    let sv = sin(v_a);
    ln = vec3<f32>(cv * cu, sv, cv * su);
    lp = ln * (R0_SPH * sc);
    lt = vec3<f32>(-su, 0.0, cu);
    mat = rig.m0;
  } else {
    let v_a = fv * TAU;
    let cv = cos(v_a);
    let sv = sin(v_a);
    var r_maj = R1_MAJ;
    var r_min = R1_MIN;
    if (m == 1u) { r_maj = R1_MAJ; r_min = R1_MIN; mat = rig.m1; }
    else if (m == 2u) { r_maj = R2_MAJ; r_min = R2_MIN; mat = rig.m2; }
    else if (m == 3u) { r_maj = R3_MAJ; r_min = R3_MIN; mat = rig.m3; }
    else { r_maj = R4_MAJ; r_min = R4_MIN; mat = rig.m4; }
    // Slight architectural chamfer rib on inner/outer cardinal edges.
    let bevel = 1.0 + 0.032 * pow(max(abs(cv), 0.0), 6.0);
    let rr = r_min * bevel;
    let rad = r_maj + rr * cv;
    lp = vec3<f32>(rad * cu, rr * sv, rad * su) * sc;
    ln = normalize(vec3<f32>(cv * cu, sv, cv * su));
    lt = vec3<f32>(-su, 0.0, cu);
  }

  let wp = mat * lp;
  o.pos = project_pt(wp);
  o.wp = wp;
  o.wn = normalize(mat * ln);
  o.wt = normalize(mat * lt);
  o.quv = vec2<f32>(fu * gc.x, fv * gc.y);
  o.uvn = vec2<f32>(fu, fv);
  o.mesh_id = m;
  o.ring_local = lp / max(sc, 0.001);
  return o;
}

fn aa_grid_line(coord: f32, fw: f32, half_px: f32) -> f32 {
  let d = abs(fract(coord + 0.5) - 0.5);
  let px = d / max(fw, 0.0001);
  let moire = 1.0 - smoothstep(0.28, 0.62, fw);
  return (1.0 - smoothstep(half_px - 0.52, half_px + 0.52, px)) * moire;
}

fn aa_abs_line(dist: f32, fw: f32, half_px: f32) -> f32 {
  let px = dist / max(fw, 0.0001);
  return 1.0 - smoothstep(half_px - 0.5, half_px + 0.5, px);
}

@fragment
fn fs_fill(in: FillOut, @builtin(front_facing) is_front: bool) -> @location(0) vec4<f32> {
  // Compute ALL screen-space derivatives unconditionally outside branches!
  let fw_quv = fwidth(in.quv);
  let fw_uvn = fwidth(in.uvn);
  let fw_sin_lat = fwidth(abs(in.ring_local.y));

  let n_raw = normalize(in.wn);
  let n = select(-n_raw, n_raw, is_front);
  let t_dir = normalize(in.wt);
  let b_dir = normalize(cross(n, t_dir));
  let cam_pos = vec3<f32>(0.0, 0.0, -CAM_Z);
  let v = normalize(cam_pos - in.wp);
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let fresnel = pow(1.0 - ndv, 3.2);
  let z_dist = in.wp.z + CAM_Z;
  let depth_cue = clamp(1.10 - (z_dist - 3.35) * 0.16, 0.44, 1.06);
  let line_w_base = clamp(1.02 - (z_dist - 3.8) * 0.08, 0.78, 1.10);

  // Studio 3-point lighting with subtle anisotropic brushed-obsidian sheen.
  let l_key = normalize(vec3<f32>(-0.52, 0.68, -0.52));
  let l_rim = normalize(vec3<f32>(0.76, 0.34, 0.56));
  let l_fill = normalize(vec3<f32>(0.0, -0.88, -0.46));

  let diff_key = max(dot(n, l_key), 0.0);
  let wrap_key = clamp((dot(n, l_key) + 0.35) / 1.35, 0.0, 1.0);
  let diff_rim = max(dot(n, l_rim), 0.0);

  let h_key = normalize(l_key + v);
  let th = dot(t_dir, h_key);
  let nh = max(dot(n, h_key), 0.0);
  let aniso_spec = pow(max(1.0 - th * th * 0.85, 0.0), 26.0) * pow(nh, 6.0) * 0.14
                 + pow(nh, 48.0) * 0.10;

  // Analytical inward-facing AO & subtle sphere proximity occlusion.
  let r_len = length(in.wp);
  let inward = select(clamp(dot(n, -normalize(in.wp)), 0.0, 1.0), 0.0, in.mesh_id == 0u);
  let ao = clamp(mix(1.0, 0.54, inward) * (0.72 + 0.28 * smoothstep(0.6, 2.0, r_len)), 0.44, 1.0);

  // Anodized matte obsidian-charcoal solid bodies (subtle studio lift reveals sculpted 3D volume).
  let body_albedo = select(vec3<f32>(0.0195, 0.0198, 0.0215), vec3<f32>(0.0155, 0.0158, 0.0175), in.mesh_id == 0u);
  var col = body_albedo * (0.58 + 0.85 * wrap_key) * ao;
  col = col + vec3<f32>(0.044, 0.047, 0.054) * aniso_spec * ao;
  // Crisp cool studio rim kiss separating dark matte rings from dark studio backdrop.
  col = col + vec3<f32>(0.068, 0.072, 0.082) * fresnel * (0.28 + 0.72 * diff_rim);
  // Deep BloodMagic crimson bounce inside inner curved torus bellies (strictly zero G/B!).
  let under_crimson = clamp(dot(n, l_fill) * 0.5 + 0.5, 0.0, 1.0);
  col = col + vec3<f32>(0.28, 0.0, 0.0) * fresnel * inward * under_crimson * 0.88;
  if (in.mesh_id == 0u) {
    col = col + vec3<f32>(0.20, 0.0, 0.0) * fresnel * smoothstep(0.15, -0.58, in.wp.y) * 0.45;
  }

  // Razor surgical Rotring-grade AA drafting grid (~1.05px crisp ink, zero chalky bloom haze).
  let hw_u = 0.50 * line_w_base;
  let hw_v = 0.50 * line_w_base;
  let lu = aa_grid_line(in.quv.x, fw_quv.x, hw_u);
  let lv = aa_grid_line(in.quv.y, fw_quv.y, hw_v);

  // Subtle double-weight hierarchy on every 4th meridian rib.
  let rail_u = aa_grid_line(in.quv.x * 0.25, fw_quv.x * 0.25, 0.66 * line_w_base);
  var wire_mask = max(lu, lv);
  var wire_boost = 1.0 + 0.20 * rail_u;
  var crimson_mask = 0.0;
  var trough_mask = 0.0;
  var glint_mask = 0.0;
  let pulse = 0.80 + 0.20 * sin(u.u0.x * 1.45 - in.uvn.x * TAU);

  if (in.mesh_id == 0u) {
    // Central Sphere: machined double-bezel collar + deep faceted horological ruby pivot jewel.
    let abs_y = abs(in.ring_local.y) / R0_SPH;
    let pole_fade = 1.0 - smoothstep(0.835, 0.905, abs_y);
    wire_mask = wire_mask * pole_fade;
    let bez1 = aa_abs_line(abs(abs_y - 0.875), fw_sin_lat / R0_SPH, 0.72);
    let bez2 = aa_abs_line(abs(abs_y - 0.930), fw_sin_lat / R0_SPH, 0.68);
    let jewel_core = smoothstep(0.930, 0.952, abs_y);
    let eq_groove = aa_abs_line(abs(in.uvn.y - 0.5), fw_uvn.y, 1.10);
    let eq_trough = aa_abs_line(abs(in.uvn.y - 0.5), fw_uvn.y, 2.15);
    let mer_seam = max(
      aa_abs_line(abs(in.uvn.x - 0.25), fw_uvn.x, 0.85),
      aa_abs_line(abs(in.uvn.x - 0.75), fw_uvn.x, 0.85)
    );
    trough_mask = max(trough_mask, eq_trough * 0.92);
    crimson_mask = max(crimson_mask, eq_groove * 0.92 * pulse);
    crimson_mask = max(crimson_mask, mer_seam * 0.58);
    wire_mask = max(wire_mask, max(bez1, bez2) * 0.92);
    wire_boost = wire_boost + 0.24 * bez1 + 0.30 * bez2;
    // Deep faceted synthetic ruby shading (garnet core + lower crescent internal glow + pinpoint glint).
    let cap_zone = smoothstep(0.85, 0.875, abs_y);
    col = mix(col, vec3<f32>(0.024, 0.024, 0.028) * (0.55 + 0.85 * diff_key) + vec3<f32>(0.09, 0.09, 0.11) * aniso_spec, cap_zone * (1.0 - jewel_core));
    let ruby_refract = mix(0.14, 0.48, clamp(0.35 + 0.65 * fresnel + 0.35 * (1.0 - ndv), 0.0, 1.0));
    col = mix(col, vec3<f32>(ruby_refract, 0.0, 0.0), jewel_core);
    // Tiny diamond pinpoint glint inside ruby face (never washes out!).
    glint_mask = max(glint_mask, jewel_core * pow(nh, 64.0) * 1.45);
  } else {
    // Gimbal Torus Rings: clean drafting grid, precision degree ticks & enamel crimson vernier track!
    let outer_dist = min(in.uvn.y, 1.0 - in.uvn.y);

    if (in.mesh_id >= 2u) {
      let ticks_72 = aa_grid_line(in.uvn.x * 72.0, fw_uvn.x * 72.0, 0.38 * line_w_base);
      let ticks_24 = aa_grid_line(in.uvn.x * 24.0, fw_uvn.x * 24.0, 0.50 * line_w_base);
      let ticks_12 = aa_grid_line(in.uvn.x * 12.0, fw_uvn.x * 12.0, 0.64 * line_w_base);
      let t_band_s = (1.0 - smoothstep(0.068, 0.082, outer_dist)) * smoothstep(0.016, 0.026, outer_dist);
      let t_band_m = (1.0 - smoothstep(0.095, 0.110, outer_dist)) * smoothstep(0.016, 0.026, outer_dist);
      let t_band_l = (1.0 - smoothstep(0.125, 0.142, outer_dist)) * smoothstep(0.014, 0.024, outer_dist);
      let tick_val = max(max(ticks_72 * t_band_s * 0.58, ticks_24 * t_band_m * 0.80), ticks_12 * t_band_l * 0.98);
      wire_mask = max(wire_mask, tick_val);
      wire_boost = wire_boost + 0.18 * ticks_12 * t_band_l;
    }

    // Cardinal engraved BloodMagic crimson diamond index pips every 90°!
    let card_u = abs(fract(in.uvn.x * 4.0 + 0.5) - 0.5) / 4.0;
    let card_dist = card_u * 2.1 + outer_dist * 1.55;
    let card_pip = 1.0 - smoothstep(0.019, 0.029, card_dist);
    let card_ring = aa_abs_line(abs(card_dist - 0.040), (fw_uvn.x + fw_uvn.y) * 1.15, 0.54);
    trough_mask = max(trough_mask, 1.0 - smoothstep(0.026, 0.036, card_dist));
    crimson_mask = max(crimson_mask, card_pip * 1.0);
    wire_mask = max(wire_mask, card_ring * 0.88);

    // Recessed enamel crimson vernier groove flanked by clean obsidian trough (eliminates pink AA!).
    let groove_w = select(0.76, 1.00, in.mesh_id == 4u || in.mesh_id == 3u);
    let crown_groove = aa_abs_line(outer_dist, fw_uvn.y, groove_w * line_w_base);
    let crown_trough = aa_abs_line(outer_dist, fw_uvn.y, (groove_w + 1.05) * line_w_base);
    let flow = 0.72 + 0.28 * smoothstep(0.10, 0.98, cos((in.uvn.x - u.u0.x * 0.18) * TAU * 2.0));
    let groove_gain = select(0.76, 1.0, in.mesh_id == 4u || in.mesh_id == 3u);
    trough_mask = max(trough_mask, crown_trough * select(0.70, 0.94, in.mesh_id == 4u || in.mesh_id == 3u));
    crimson_mask = max(crimson_mask, crown_groove * groove_gain * flow);

    // Crisp traveling optical glint pip sweeping along R4 outer orbital ring.
    if (in.mesh_id == 4u) {
      let travel = abs(fract(in.uvn.x - u.u0.x * 0.22 + 0.5) - 0.5);
      glint_mask = max(glint_mask, crown_groove * exp(-travel * travel * 1200.0) * 1.25);
    }
  }

  // Razor technical-pen outer Fresnel contour outline.
  let sil = smoothstep(0.84, 0.95, 1.0 - ndv) * (0.50 + 0.50 * depth_cue);
  wire_mask = max(wire_mask, sil * 0.92);

  // Calibrated AgX Default HDR radiance:
  // Knock out white wire strictly inside obsidian inlay troughs so crimson reads PURE arterial red!
  let wire_luma = mix(0.72, 1.66, clamp(depth_cue, 0.0, 1.0)) * wire_boost;
  let wire_col = vec3<f32>(wire_luma * 0.995, wire_luma * 0.995, wire_luma * 1.006);
  let crimson_hdr = vec3<f32>(mix(0.36, 0.52, depth_cue), 0.0, 0.0);

  let wire_clean = clamp(wire_mask * (1.0 - 0.92 * trough_mask), 0.0, 1.0);
  col = mix(col, wire_col, wire_clean);
  col = mix(col, vec3<f32>(0.002, 0.002, 0.003), clamp(trough_mask * 0.95, 0.0, 1.0));
  col = mix(col, crimson_hdr, clamp(crimson_mask, 0.0, 1.0));
  col = col + vec3<f32>(4.8, 4.8, 5.0) * glint_mask;

  col = col * (0.82 + 0.20 * depth_cue);
  return vec4<f32>(col, 1.0);
}

// ============================================================================
// Pass 2: 8 Machined 3D Trunnion Bearing Axles & Stepped Collars
// Locked to exact parent->child hinge axes at every timestamp t.
// ============================================================================
struct PinOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) wp: vec3<f32>,
  @location(1) wn: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) @interpolate(flat) is_ruby: u32,
};

const PIN_SEG_U: u32 = 20u;
const PIN_SEG_V: u32 = 8u;
const PIN_Q: u32 = 160u;

@vertex
fn vs_pin(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> PinOut {
  let pin_id = iid / PIN_Q;
  let q = iid % PIN_Q;
  let iu = q % PIN_SEG_U;
  let iv = q / PIN_SEG_U;
  var o: PinOut;
  if (pin_id >= 8u || iv >= PIN_SEG_V) {
    o.pos = vec4<f32>(9.0, 9.0, 1.0, 1.0);
    o.wp = vec3<f32>(0.0);
    o.wn = vec3<f32>(0.0, 1.0, 0.0);
    o.uv = vec2<f32>(0.0);
    o.is_ruby = 0u;
    return o;
  }

  let joint = pin_id / 2u;
  let side = select(-1.0, 1.0, (pin_id % 2u) == 0u);
  let sc = clamp(u.u1.z, 0.65, 1.35);
  let rig = build_rig(u.u0.x, clamp(u.u1.x, 0.0, 2.5), clamp(u.u1.y, 0.2, 1.8));

  var mat = rig.h43;
  var r_in = R3_MAJ + R3_MIN * 0.72;
  var r_out = R4_MAJ - R4_MIN * 0.68;
  var base_rad = 0.036;
  if (joint == 1u) {
    mat = rig.h32;
    r_in = R2_MAJ + R2_MIN * 0.66;
    r_out = R3_MAJ - R3_MIN * 0.68;
    base_rad = 0.032;
  } else if (joint == 2u) {
    mat = rig.h21;
    r_in = R1_MAJ + R1_MIN * 0.72;
    r_out = R2_MAJ - R2_MIN * 0.66;
    base_rad = 0.034;
  } else if (joint == 3u) {
    mat = rig.h10;
    r_in = R0_SPH * 0.985;
    r_out = R1_MAJ - R1_MIN * 0.72;
    base_rad = 0.028;
  }

  var du = 0u;
  var dv = 0u;
  if (vid == 1u || vid == 2u || vid == 4u) { du = 1u; }
  if (vid == 2u || vid == 4u || vid == 5u) { dv = 1u; }
  let fu = f32(iu + du) / f32(PIN_SEG_U);
  let fv = f32(iv + dv) / f32(PIN_SEG_V);

  // Lathed stepped collar profile along axle [r_in -> r_out].
  var profile = 0.72;
  if (fv < 0.16 || fv > 0.84) { profile = 1.48; }
  else if (fv < 0.28 || fv > 0.72) { profile = 1.18; }
  else if (fv > 0.42 && fv < 0.58) { profile = 1.28; }

  let x_ax = mix(r_in, r_out, fv) * side * sc;
  let ang = fu * TAU;
  let rad = base_rad * profile * sc;
  let lp = vec3<f32>(x_ax, cos(ang) * rad, sin(ang) * rad);
  let ln = normalize(vec3<f32>(0.0, cos(ang), sin(ang)));
  let wp = mat * lp;

  o.pos = project_pt(wp);
  o.wp = wp;
  o.wn = normalize(mat * ln);
  o.uv = vec2<f32>(fu, fv);
  o.is_ruby = select(0u, 1u, joint == 3u);
  return o;
}

@fragment
fn fs_pin(in: PinOut, @builtin(front_facing) is_front: bool) -> @location(0) vec4<f32> {
  let fw_v = fwidth(in.uv.y);
  let n_raw = normalize(in.wn);
  let n = select(-n_raw, n_raw, is_front);
  let v = normalize(vec3<f32>(0.0, 0.0, -CAM_Z) - in.wp);
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let fresnel = pow(1.0 - ndv, 3.0);
  let l_key = normalize(vec3<f32>(-0.52, 0.68, -0.52));
  let h = normalize(l_key + v);
  let diff = clamp(dot(n, l_key) * 0.6 + 0.4, 0.0, 1.0);
  let spec = pow(max(dot(n, h), 0.0), 36.0);

  // Machined dark obsidian-titanium sleeve with razor bevel rings & crimson center gasket.
  var col = vec3<f32>(0.024, 0.025, 0.028) * (0.45 + 0.95 * diff) + vec3<f32>(0.38, 0.39, 0.42) * spec;
  let edge_rings = max(
    max(aa_abs_line(abs(in.uv.y - 0.16), fw_v, 0.56), aa_abs_line(abs(in.uv.y - 0.84), fw_v, 0.56)),
    max(aa_abs_line(abs(in.uv.y - 0.42), fw_v, 0.52), aa_abs_line(abs(in.uv.y - 0.58), fw_v, 0.52))
  );
  let mid_gasket = aa_abs_line(abs(in.uv.y - 0.50), fw_v, 1.05);
  col = mix(col, vec3<f32>(1.55, 1.55, 1.60), clamp(max(edge_rings, smoothstep(0.82, 0.95, 1.0 - ndv) * 0.85), 0.0, 1.0));
  let ruby_gain = select(0.46, 0.52, in.is_ruby == 1u);
  col = mix(col, vec3<f32>(ruby_gain, 0.0, 0.0), mid_gasket);
  col = col + vec3<f32>(0.10, 0.11, 0.12) * fresnel;
  return vec4<f32>(col, 1.0);
}
