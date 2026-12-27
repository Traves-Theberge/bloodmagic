// SPDX-License-Identifier: MIT
// Study 08 — Chromatic Caustic Knot (gothic prism refraction, shear-fanned braided hourglass, veiled cathedral jewel beads).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=split, p2=gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

const N_SEGS: u32 = 144u;
const N_ORBITS: u32 = 10u;
const N_BANDS: u32 = 5u;

const N_BEADS: u32 = 80u;
const N_TRAILS: u32 = 5u;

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

// Gothic spectral-refraction palette: arterial crimson -> relic amber -> bone-silver core -> moonlit cyan -> twilight violet.
// Pure zero G/B on band 0 preserves velvety blood-crimson under AgX Default; balanced sum yields bone-white crossings.
fn band_rgb(b: u32) -> vec3<f32> {
  var c = vec3<f32>(0.30, 0.05, 0.95);
  if (b == 0u) { c = vec3<f32>(0.96, 0.00, 0.00); }
  else if (b == 1u) { c = vec3<f32>(0.82, 0.28, 0.02); }
  else if (b == 2u) { c = vec3<f32>(0.72, 0.86, 0.82); }
  else if (b == 3u) { c = vec3<f32>(0.05, 0.78, 0.86); }
  return c * vec3<f32>(0.92, 1.18, 0.94) * 0.36;
}

// Occult cathedral jewel tones: arterial blood-crimson, royal amethyst, moonlit silver-cyan, rare molten ember-gold.
fn bead_rgb(ch: u32, is_ember: bool) -> vec3<f32> {
  if (is_ember) { return vec3<f32>(1.00, 0.40, 0.03); }
  if (ch == 0u) { return vec3<f32>(0.92, 0.00, 0.00); }
  if (ch == 1u) { return vec3<f32>(0.42, 0.04, 0.98); }
  return vec3<f32>(0.18, 0.72, 0.94);
}

fn project_pt(p_in: vec3<f32>) -> vec3<f32> {
  let zz = p_in.z + 3.22;
  let persp = 3.25 / max(zz, 0.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let nx = (p_in.x * persp * 0.435 * min_d) / (0.5 * res.x);
  let ny = (p_in.y * persp * 0.445 * min_d) / (0.5 * res.y);
  return vec3<f32>(nx, ny, zz);
}

// Pure velvety obsidian void + shadowed crimson/amethyst chamber + hypnotic eclipse caustic & hairline astral halo.
struct BgOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> BgOut {
  var out: BgOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_bg(in: BgOut) -> @location(0) vec4<f32> {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let asp = res.x / max(res.y, 1.0);
  let p = (in.uv - vec2<f32>(0.5)) * vec2<f32>(asp, 1.0);
  let r2 = dot(p, p);
  let r = sqrt(max(r2, 1e-6));
  let ang = atan2(p.y, p.x);
  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  var col = vec3<f32>(0.0005, 0.0004, 0.0006);
  let pulse = 0.88 + 0.12 * sin(t * 0.90 * spin);
  let slow_p = 0.90 + 0.10 * sin(t * 0.45 * spin + 1.1);

  // Subtle gothic reliquary shadow breath confined strictly near the knot silhouette.
  let c_crimson = exp(-dot(p - vec2<f32>(-0.22, 0.15), p - vec2<f32>(-0.22, 0.15)) * 12.5);
  let c_violet = exp(-dot(p - vec2<f32>(0.22, -0.15), p - vec2<f32>(0.22, -0.15)) * 12.5);
  col += vec3<f32>(0.0110, 0.0000, 0.0000) * c_crimson * slow_p;
  col += vec3<f32>(0.0032, 0.0008, 0.0105) * c_violet * slow_p;

  // Delicate hairline broken astral eclipse halo framing the hourglass pinch.
  let halo_r = 0.205 + 0.004 * sin(t * 0.65 * spin);
  let halo_ring = exp(-pow((r - halo_r) / 0.0020, 2.0));
  let halo_outer = exp(-pow((r - 0.238) / 0.0014, 2.0));
  let arc_mask = pow(0.5 + 0.5 * cos(ang * 2.0 + t * 0.18 * spin - 0.8), 1.6);
  let arc_outer = pow(0.5 + 0.5 * sin(ang * 2.0 - t * 0.14 * spin), 2.8);
  let halo_tint = mix(vec3<f32>(0.48, 0.04, 0.04), vec3<f32>(0.76, 0.72, 0.84), 0.55 + 0.45 * cos(ang - 0.5));
  col += halo_tint * (halo_ring * arc_mask * 0.075 + halo_outer * arc_outer * 0.042) * gain * pulse;

  // Pulsing horizontal diamond caustic flare + crisp vertical eclipse needle piercing the waist center.
  let dia_h = abs(p.x) / 0.25 + abs(p.y) / 0.017;
  let dia_v = abs(p.x) / 0.010 + abs(p.y) / 0.125;
  let star_h = exp(-dia_h * dia_h * 1.55);
  let star_v = exp(-dia_v * dia_v * 2.10);
  let core_w = exp(-r2 * 460.0);
  let corona = exp(-r2 * 110.0);
  let tx = p.x / 0.20;
  let ty = p.y / 0.028;
  let throat = exp(-tx * tx * 2.2) * exp(-ty * ty * 3.6);

  col += vec3<f32>(0.095, 0.068, 0.072) * throat * gain * pulse;
  col += vec3<f32>(0.042, 0.002, 0.004) * corona * gain * pulse;
  col += vec3<f32>(0.260, 0.200, 0.180) * star_h * gain * pulse;
  col += vec3<f32>(0.165, 0.145, 0.185) * star_v * gain * pulse;
  col += vec3<f32>(0.360, 0.305, 0.310) * core_w * gain * pulse;

  // Subtle dark obsidian veil toward corners so edges sink into pure blackness.
  let vig = smoothstep(0.66, 0.30, r);
  col = mix(vec3<f32>(0.0005, 0.0004, 0.0006), col, vig);

  return vec4<f32>(col, 1.0);
}

// Smooth C-infinity braided hourglass loop using horizontal shear instead of rigid Z-tilt
// so the trailing dome flank never folds down into the y=0 waist gap.
fn eval_ribbon_pt(o_idx: u32, band: u32, s: f32, t: f32, spin: f32, split: f32) -> vec4<f32> {
  let is_wing = o_idx >= 8u;
  let hemi = select(-1.0, 1.0, (o_idx & 1u) == 0u);
  let lam = (f32(band) / f32(N_BANDS - 1u)) * 2.0 - 1.0;

  var kf = 0.0;
  var phase = 0.0;
  var waist_rx = 0.42;
  var dome_flare = 0.56;
  var ry = 0.90;
  var y_gap = 0.004;
  var y_cat = 0.056;
  var arch_pow = 1.48;
  var x_skew = 0.0;
  var ry_tilt = 0.0;
  var z_amp = 0.34;
  var braid_amp = 0.0;

  if (is_wing) {
    kf = select(-1.0, 1.0, o_idx == 8u);
    phase = 0.18 + t * 0.20 * spin * hemi;
    waist_rx = 0.40;
    dome_flare = 0.52;
    ry = 0.88;
    y_gap = -0.012;
    y_cat = 0.048;
    arch_pow = 1.42;
    x_skew = -0.58 * hemi;
    ry_tilt = 0.24 * hemi;
    z_amp = 0.24;
    braid_amp = 0.022;
  } else {
    let pair = f32(o_idx / 2u);
    kf = (pair / 3.0) - 0.5;
    phase = pair * 0.92 + select(0.0, 0.45, hemi < 0.0) + t * (0.24 + 0.04 * kf) * spin * hemi;
    waist_rx = 0.43 + 0.04 * sin(f32(o_idx) * 1.37);
    dome_flare = 0.54 + 0.08 * cos(pair * 1.45);
    ry = 0.89 + 0.04 * kf;
    y_gap = -0.024 + (pair / 3.0) * 0.054;
    y_cat = 0.052 + 0.036 * kf;
    arch_pow = 1.46;
    x_skew = (-0.28 + kf * 0.62) * hemi;
    ry_tilt = kf * 0.48;
    z_amp = 0.30 + 0.11 * abs(kf);
    braid_amp = 0.026 * (1.0 - abs(kf));
  }

  let ang = s * TAU + phase;
  let c1 = cos(ang);
  let s1 = sin(ang);
  let arch_u = 0.5 + 0.5 * s1;
  let c2 = c1 * c1;
  let x_env = waist_rx + dome_flare * arch_u * arch_u * (1.85 - 0.85 * arch_u);

  let skew_env = pow(arch_u, 0.92) * (0.48 + 0.52 * (1.0 - abs(c1) * 0.55));
  let braid_y = braid_amp * sin(ang * 2.0 + kf * 3.1) * (1.0 - arch_u);

  let lx = c1 * x_env + x_skew * skew_env;
  let ly = hemi * (y_gap + y_cat * c2 + ry * pow(arch_u, arch_pow)) + braid_y;
  let lz = z_amp * sin(ang + kf * 2.0 + t * 0.15 * spin) * (0.15 + 0.85 * arch_u);

  let fan_ry = ry_tilt * pow(arch_u, 0.86) + 0.10 * sin(t * 0.14 * spin);
  let p_base = rot_xyz(vec3<f32>(lx, ly, lz), 0.0, fan_ry, 0.022 * sin(t * 0.18 * spin + kf * 2.7) * arch_u);

  let disp_u = pow(arch_u, 0.74);
  let disp_env = 0.002 + 0.060 * disp_u + select(0.0, 0.022 * arch_u, is_wing);
  let disp = lam * split * disp_env;
  let p_disp = rot_xyz(p_base, disp * 0.34, disp * 0.56, disp * 0.58 * hemi);
  let p_shift = p_disp + vec3<f32>(
    lam * 0.022 * split * disp_u,
    lam * 0.011 * split * disp_u * hemi,
    lam * 0.015 * split * disp_u
  );

  let p_world = rot_xyz(
    p_shift,
    0.08 * sin(t * 0.21 * spin),
    0.20 * sin(t * 0.16 * spin),
    0.03 * sin(t * 0.12 * spin)
  );

  let pr = project_pt(p_world);
  return vec4<f32>(pr.x, pr.y, pr.z, arch_u);
}

fn safe_perp(v: vec2<f32>) -> vec2<f32> {
  let l = max(length(v), 1e-4);
  let d = v / l;
  return vec2<f32>(-d.y, d.x);
}

struct RibbonOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
  @location(3) waist: f32,
  @location(4) depth_blur: f32,
};

@vertex
fn vs_ribbon(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> RibbonOut {
  let seg_i = iid % N_SEGS;
  let rem = iid / N_SEGS;
  let orb_i = rem % N_ORBITS;
  let band = rem / N_ORBITS;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let split = clamp(u.u1.y, 0.0, 2.2);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  let ds = 1.0 / f32(N_SEGS);
  let s0 = f32(seg_i) * ds;
  let s1 = f32(seg_i + 1u) * ds;

  let pm = eval_ribbon_pt(orb_i, band, s0 - ds, t, spin, split);
  let p0 = eval_ribbon_pt(orb_i, band, s0, t, spin, split);
  let p1 = eval_ribbon_pt(orb_i, band, s1, t, spin, split);
  let pn = eval_ribbon_pt(orb_i, band, s1 + ds, t, spin, split);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let sc = min_d / 1080.0;

  let pxm = pm.xy * 0.5 * res;
  let px0 = p0.xy * 0.5 * res;
  let px1 = p1.xy * 0.5 * res;
  let pxn = pn.xy * 0.5 * res;

  let n_prev = safe_perp(px0 - pxm);
  let n_cur = safe_perp(px1 - px0);
  let n_next = safe_perp(pxn - px1);

  let m0_raw = n_prev + n_cur;
  let m0 = select(n_cur, normalize(m0_raw), length(m0_raw) > 1e-4);
  let m0_sgn = select(-1.0, 1.0, dot(m0, n_cur) >= 0.0);
  let m0_fix = m0 * m0_sgn;
  let m0_scale = clamp(1.0 / max(dot(m0_fix, n_cur), 0.50), 1.0, 1.75);

  let m1_raw = n_cur + n_next;
  let m1 = select(n_cur, normalize(m1_raw), length(m1_raw) > 1e-4);
  let m1_sgn = select(-1.0, 1.0, dot(m1, n_cur) >= 0.0);
  let m1_fix = m1 * m1_sgn;
  let m1_scale = clamp(1.0 / max(dot(m1_fix, n_cur), 0.50), 1.0, 1.75);

  let u0 = p0.w;
  let u1 = p1.w;
  let is_wing = orb_i >= 8u;

  let d0 = smoothstep(4.25, 2.20, p0.z);
  let d1 = smoothstep(4.25, 2.20, p1.z);
  let blur0 = 1.0 - d0;
  let blur1 = 1.0 - d1;

  let w_mul = select(1.0, 1.22, is_wing);
  let hw0 = (4.2 + 2.2 * u0 + 1.1 * blur0) * w_mul * sc;
  let hw1 = (4.2 + 2.2 * u1 + 1.1 * blur1) * w_mul * sc;

  var cx_i = 0.0; var cy_i = 0.0;
  if (vid == 0u) { cx_i = 0.0; cy_i = -1.0; }
  else if (vid == 1u) { cx_i = 1.0; cy_i = -1.0; }
  else if (vid == 2u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 3u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 4u) { cx_i = 1.0; cy_i = -1.0; }
  else { cx_i = 1.0; cy_i =  1.0; }

  let px = mix(px0 + m0_fix * (cy_i * hw0 * m0_scale), px1 + m1_fix * (cy_i * hw1 * m1_scale), cx_i);
  let ndc = px / (0.5 * res);

  let u_mid = mix(u0, u1, cx_i);
  let waist_m = 1.0 - smoothstep(0.0, 0.28, u_mid);
  let depth_w = mix(d0, d1, cx_i);
  let blur_w = mix(blur0, blur1, cx_i);
  let role_gain = select(1.0, 1.38, is_wing);

  // Stronger depth sculpting dims far arches into shadowed obsidian veil while foreground glass blazes.
  let flow_s = mix(s0, s1, cx_i);
  let shimmer = 0.85 + 0.26 * sin(flow_s * TAU * 2.0 - t * 1.45 * spin + f32(orb_i) * 1.27);
  let depth_sculpt = 0.16 + 0.72 * pow(depth_w, 1.45);
  let energy = depth_sculpt * (1.0 + 1.92 * waist_m) * role_gain * shimmer * gain;

  var out: RibbonOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = vec2<f32>(cx_i, cy_i);
  out.color = band_rgb(band);
  out.energy = energy;
  out.waist = waist_m;
  out.depth_blur = blur_w;
  return out;
}

@fragment
fn fs_ribbon(in: RibbonOut) -> @location(0) vec4<f32> {
  let d = abs(in.local.y);
  let sharp = mix(23.0, 10.0, in.depth_blur);
  let core = exp(-d * d * sharp);
  let sheath = exp(-d * d * 5.8) * 0.27;
  let halo = exp(-d * d * 2.1) * 0.07;
  let val = (core + sheath + halo) * in.energy;

  // Preserve cursed prism glass saturation outside; blaze bone-ivory white at pinch waist.
  let col = mix(in.color, vec3<f32>(0.50, 0.48, 0.49), in.waist * 0.30);
  return vec4<f32>(col * val, val);
}

// Veiled Occult Jewel Bokeh Bead Trails (strong back-hemisphere shadow falloff + rare ember-gold sparks).
struct BeadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
  @location(3) coc: f32,
};

@vertex
fn vs_bead(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> BeadOut {
  let bi = iid % N_BEADS;
  let rem = iid / N_BEADS;
  let tr = rem % N_TRAILS;
  let ch = rem / N_TRAILS;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let split = clamp(u.u1.y, 0.0, 2.2);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  let is_back_arc = tr == 4u;
  let ch_f = f32(ch) - 1.0;

  let ang = (f32(bi) / f32(N_BEADS)) * TAU + t * 0.32 * spin * select(1.0, -0.72, is_back_arc) + f32(tr) * 0.17;
  var lon = (f32(tr) - 1.5) * 0.58 + t * 0.10 * spin;
  var rad_sph = 0.90 + 0.02 * sin(f32(tr) * 1.9);
  var tilt_z = 0.54;

  if (is_back_arc) {
    lon = 0.35 + t * 0.08 * spin;
    rad_sph = 0.96;
    tilt_z = -0.58;
  }

  let mx = rad_sph * cos(ang) * sin(lon);
  let my = rad_sph * sin(ang);
  let mz = rad_sph * cos(ang) * cos(lon);
  let p_loc = rot_xyz(vec3<f32>(mx, my, mz), 0.0, 0.0, tilt_z);
  let p_world = rot_xyz(
    p_loc,
    0.08 * sin(t * 0.21 * spin),
    0.20 * sin(t * 0.16 * spin),
    0.03 * sin(t * 0.12 * spin)
  );

  let pr = project_pt(p_world);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let sc = min_d / 1080.0;

  let depth_w = smoothstep(4.05, 2.32, pr.z);
  let coc = 1.0 - depth_w;
  // Steep shadow-veil attenuation pushes back-hemisphere beads deep into obsidian mist.
  let veil = pow(depth_w, 2.1);

  let disp_px = (12.8 + 6.2 * depth_w) * split * sc;
  let cx = pr.x * 0.5 * res.x + ch_f * disp_px * select(0.92, -0.82, is_back_arc);
  let cy = pr.y * 0.5 * res.y + ch_f * disp_px * 0.42;

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let is_ember = ((bi * 7u + tr * 13u + ch * 3u) % 11u) == 0u;
  let rad = (10.2 + 5.2 * coc) * select(1.0, 0.85, is_back_arc) * select(1.0, 1.12, is_ember) * sc;
  let px = vec2<f32>(cx, cy) + vec2<f32>(qx, qy) * rad;
  let ndc = px / (0.5 * res);

  let trail_gain = select(1.0, 0.22, is_back_arc);
  let ember_mul = select(1.0, 1.24, is_ember);
  let energy = (0.045 + 1.44 * veil) * trail_gain * ember_mul * gain;

  var out: BeadOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = vec2<f32>(qx, qy);
  out.color = bead_rgb(ch, is_ember);
  out.energy = energy;
  out.coc = coc;
  return out;
}

@fragment
fn fs_bead(in: BeadOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let r = sqrt(r2);

  let crisp = exp(-r2 * 12.2) + exp(-r2 * 36.0) * 0.48 + exp(-r2 * 4.0) * 0.24;
  let rim = exp(-pow((r - 0.58) / 0.17, 2.0)) * 0.08;
  let misty = exp(-r2 * 4.5) * 0.46 + exp(-r2 * 12.5) * 0.16 + rim;

  let shape = mix(crisp, misty, smoothstep(0.16, 0.88, in.coc));
  let val = shape * in.energy;

  let pin = exp(-r2 * 36.0) * (1.0 - in.coc);
  let col = mix(in.color, vec3<f32>(0.98, 0.94, 0.90), pin * 0.32);
  return vec4<f32>(col * val, val);
}

// Whispering occult embers & relic silver glints drifting around the eclipse throat.
struct MoteOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) energy: f32,
};

fn hash11(x: f32) -> f32 {
  return fract(sin(x * 127.1 + 311.7) * 43758.5453);
}

@vertex
fn vs_mote(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> MoteOut {
  let fi = f32(iid);
  let r1 = hash11(fi * 1.13 + 0.7);
  let r2 = hash11(fi * 2.41 + 1.9);
  let r3 = hash11(fi * 3.77 + 3.1);
  let r4 = hash11(fi * 5.09 + 4.3);

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let gain = clamp(u.u1.z, 0.3, 1.8);

  let ang = r1 * TAU + t * (0.12 + 0.24 * r2) * spin * select(-1.0, 1.0, (iid & 1u) == 0u);
  let rad_x = 0.12 + 0.62 * pow(r3, 0.85);
  let band_y = (r4 - 0.5) * (0.10 + 0.68 * r3 * r3);
  let p_loc = vec3<f32>(
    rad_x * cos(ang),
    band_y * (0.28 + 0.72 * abs(sin(ang))),
    rad_x * 0.68 * sin(ang)
  );
  let p_world = rot_xyz(p_loc, 0.08 * sin(t * 0.21 * spin), 0.20 * sin(t * 0.16 * spin), 0.03 * sin(t * 0.12 * spin));
  let pr = project_pt(p_world);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let sc = min_d / 1080.0;

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let twinkle = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(t * (1.5 + 2.3 * r2) * spin + r1 * TAU), 1.6);
  let sz = (2.8 + 4.2 * r4) * sc;
  let px = pr.xy * 0.5 * res + vec2<f32>(qx, qy) * sz;

  var col = vec3<f32>(0.96, 0.92, 0.88);
  let pick = iid % 6u;
  if (pick == 0u || pick == 1u) { col = vec3<f32>(0.96, 0.00, 0.00); }
  else if (pick == 2u) { col = vec3<f32>(1.00, 0.44, 0.05); }
  else if (pick == 3u) { col = vec3<f32>(0.46, 0.08, 1.00); }
  else if (pick == 4u) { col = vec3<f32>(0.22, 0.76, 0.95); }

  var out: MoteOut;
  out.pos = vec4<f32>(px / (0.5 * res), 0.0, 1.0);
  out.local = vec2<f32>(qx, qy);
  out.color = col;
  out.energy = (0.14 + 0.46 * twinkle) * pow(smoothstep(4.2, 2.25, pr.z), 1.5) * gain;
  return out;
}

@fragment
fn fs_mote(in: MoteOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let core = exp(-r2 * 24.0);
  let cross_s = exp(-(abs(in.local.x) * 18.0 + abs(in.local.y) * 2.6))
              + exp(-(abs(in.local.y) * 18.0 + abs(in.local.x) * 2.6));
  let val = (core + cross_s * 0.22) * in.energy;
  return vec4<f32>(in.color * val, val);
}
