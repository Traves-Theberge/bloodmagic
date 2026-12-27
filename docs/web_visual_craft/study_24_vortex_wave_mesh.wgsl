// SPDX-License-Identifier: MIT
// Study 24 — Vortex Wave Mesh (true 3D Gerstner polar spiral-wave surface,
// geodesic hairline filaments, back-to-front sorted optical-bokeh pearl beads, pure obsidian void).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=wave_amp, p1=twist, p2=cam_elev, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct Bead {
  data: vec4<f32>, // r0, theta0, ring_norm, seed
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> beads: array<Bead>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
// Seamless loop angular frequency aligned to 60 frames * 0.08s = 4.80s reel period.
const OMEGA1: f32 = 1.308996939;

struct CamBasis {
  pos: vec3<f32>,
  right: vec3<f32>,
  up: vec3<f32>,
  fwd: vec3<f32>,
  fov: f32,
  res: vec2<f32>,
};

fn make_cam() -> CamBasis {
  let t = u.u0.x;
  let elev_scale = clamp(select(1.0, u.u1.z, u.u1.z > 0.2), 0.72, 1.38);
  let drift_x = sin(t * OMEGA1) * 0.055;
  let drift_y = cos(t * OMEGA1) * 0.032;
  // 85mm-like telephoto perspective (~20 deg elevation) for sleek floating saucer poise.
  let pos = vec3<f32>(drift_x, 1.24 * elev_scale + drift_y, -3.26);
  let tgt = vec3<f32>(0.0, -0.02, 0.02);
  let fwd = normalize(tgt - pos);
  let right = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), fwd));
  let up = cross(fwd, right);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return CamBasis(pos, right, up, fwd, res.y * 1.38, res);
}

fn project_pt(p: vec3<f32>, cam: CamBasis) -> vec3<f32> {
  let rel = p - cam.pos;
  let cx = dot(rel, cam.right);
  let cy = dot(rel, cam.up);
  let cz = dot(rel, cam.fwd);
  let sz = max(cz, 0.25);
  let sx = cam.res.x * 0.5 + (cx / sz) * cam.fov;
  let sy = cam.res.y * 0.5 - (cy / sz) * cam.fov;
  return vec3<f32>(sx, sy, cz);
}

struct SurfEval {
  pos: vec3<f32>,
  local_wave: f32,
  crest_sharp: f32,
  core_mask: f32,
  lobe_h: f32,
};

fn eval_surface(r0: f32, theta0: f32, t: f32, wave_a: f32, twist_p: f32) -> SurfEval {
  let ph1 = t * OMEGA1;
  let ph2 = t * (OMEGA1 * 2.0);
  // 3.5-4 majestic concentric elliptical crest rings wrapping the central double-arm spiral.
  let kr = 16.8;

  let ring_env = smoothstep(0.20, 0.44, r0);
  let sp_env = (1.0 - smoothstep(0.24, 0.54, r0)) * smoothstep(0.01, 0.10, r0);
  let phi_ring = kr * r0 - ph2 - 0.35 + 0.18 * sin(2.0 * theta0 - 1.15 + ph1);
  let phi_sp = 10.8 * r0 * twist_p + 2.0 * (theta0 - 0.85 + 0.18 * sin(ph1)) - ph2;

  let w_ring = cos(phi_ring);
  let w_sp = cos(phi_sp);

  // Delicate Gerstner radial displacement thickens crest rhythms while keeping obsidian gaps crisp.
  let q_amp = 0.0085 * wave_a * ring_env * (1.0 - 0.25 * smoothstep(0.84, 1.14, r0));
  let q_sp = 0.005 * wave_a * sp_env;
  let r_disp = max(0.008, r0 - q_amp * sin(phi_ring) - q_sp * sin(phi_sp));

  // Smooth organic saucer ellipse flaring gracefully right past both side borders.
  let wing_flare = 1.0 + 0.04 * cos(2.0 * theta0) * smoothstep(0.42, 1.12, r0);
  let x = r_disp * cos(theta0) * wing_flare * 1.24;
  let z = r_disp * sin(theta0) * 0.86;

  let radial_taper = 1.0 - 0.18 * smoothstep(0.88, 1.14, r0);
  let amp_ring = 0.072 * wave_a * ring_env * radial_taper;
  let amp_sp = 0.052 * wave_a * sp_env;
  let local_w = amp_ring * w_ring + amp_sp * w_sp;

  // Bold incandescent crest ribbons framed by crisp dark obsidian gaps & moonlit pewter troughs.
  let ridge_ring = pow(max(w_ring * 0.5 + 0.5, 0.0), 1.90) * ring_env;
  let ridge_sp = pow(max(w_sp * 0.5 + 0.5, 0.0), 1.85) * sp_env;
  let crest_sharp = clamp(ridge_ring + ridge_sp * 1.08, 0.0, 1.0);

  // Asymmetric hovering silhouette: crisp peaking back-right crest & restrained dipping front-left lobe.
  let lobe_env = exp(-pow(max(abs(r0 - 0.96) / 0.27, 0.0), 2.0)) * smoothstep(0.46, 0.78, r0);
  let lobe_ang = theta0 - 1.26 + 0.14 * sin(ph1);
  let c_l = cos(lobe_ang);
  let lobe_mag = pow(max(abs(c_l), 0.0), 3.4);
  let lobe_amp = select(0.24, 0.42, c_l > 0.0);
  let macro_lobe = sign(c_l) * lobe_amp * lobe_env * lobe_mag;

  // Broad subtle secondary ridge lifting upper horizon + gentle wing undulation.
  let shoulder_env = exp(-pow(max(abs(r0 - 0.86) / 0.26, 0.0), 2.0)) * smoothstep(0.42, 0.76, r0);
  let shoulder = 0.14 * shoulder_env * sin(theta0 + 0.08 + 0.10 * cos(ph1));
  let wing_curl = 0.045 * smoothstep(0.55, 1.12, r0) * cos(2.0 * theta0 + 0.20 + 0.16 * cos(ph1));
  let core_settle = -0.016 * exp(-r0 * r0 * 28.0);
  let saucer = 0.016 * r0 * r0;

  let y = local_w + macro_lobe + shoulder + wing_curl + core_settle + saucer;
  return SurfEval(vec3<f32>(x, y, z), local_w, crest_sharp, sp_env, macro_lobe + shoulder * 0.5);
}

// ---------------------------------------------------------------------------
// Pass 1: Whisper-Thin Depth-Attenuated Geodesic Hairline Filaments
// ---------------------------------------------------------------------------

struct WireOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) across: f32,
  @location(1) col: vec3<f32>,
  @location(2) alpha: f32,
};

@vertex
fn vs_wire(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> WireOut {
  let n_rings = 14u;
  let segs_ring = 96u;
  let ring_total = n_rings * segs_ring;
  let n_spokes = 10u;
  let segs_spoke = 36u;

  var r_a = 0.0;
  var t_a = 0.0;
  var r_b = 0.0;
  var t_b = 0.0;
  var is_spoke = 0.0;

  if (iid < ring_total) {
    let ri = iid / segs_ring;
    let si = iid % segs_ring;
    let rn = (f32(ri) + 0.5) / f32(n_rings);
    r_a = mix(0.14, 1.08, rn);
    r_b = r_a;
    t_a = (f32(si) / f32(segs_ring)) * TAU;
    t_b = (f32(si + 1u) / f32(segs_ring)) * TAU;
  } else {
    let k = iid - ring_total;
    let spi = k / segs_spoke;
    let ssi = k % segs_spoke;
    let u0 = f32(ssi) / f32(segs_spoke);
    let u1 = f32(ssi + 1u) / f32(segs_spoke);
    let base_th = (f32(spi) / f32(n_spokes)) * TAU;
    r_a = mix(0.08, 1.08, u0);
    r_b = mix(0.08, 1.08, u1);
    t_a = base_th + 0.62 * (1.0 - smoothstep(0.08, 0.72, r_a));
    t_b = base_th + 0.62 * (1.0 - smoothstep(0.08, 0.72, r_b));
    is_spoke = 1.0;
  }

  let t = u.u0.x;
  let wave_a = clamp(select(1.0, u.u1.x, u.u1.x > 0.05), 0.25, 1.8);
  let twist_p = clamp(select(1.0, u.u1.y, u.u1.y > 0.05), 0.5, 1.8);

  let sa = eval_surface(r_a, t_a, t, wave_a, twist_p);
  let sb = eval_surface(r_b, t_b, t, wave_a, twist_p);
  let cam = make_cam();
  let pa = project_pt(sa.pos, cam);
  let pb = project_pt(sb.pos, cam);

  let seg_d = pb.xy - pa.xy;
  let seg_l = max(length(seg_d), 1e-4);
  let perp = vec2<f32>(-seg_d.y, seg_d.x) / seg_l;

  var end_f = 0.0;
  var side = 0.0;
  if (vid == 0u) { end_f = 0.0; side = -1.0; }
  else if (vid == 1u) { end_f = 1.0; side = -1.0; }
  else if (vid == 2u) { end_f = 0.0; side =  1.0; }
  else if (vid == 3u) { end_f = 0.0; side =  1.0; }
  else if (vid == 4u) { end_f = 1.0; side = -1.0; }
  else { end_f = 1.0; side =  1.0; }

  let px_scale = cam.res.y / 1024.0;
  let p_mid = mix(pa, pb, end_f);
  let half_w = 0.85 * px_scale;
  let fp = p_mid.xy + perp * side * half_w;
  var ndc = vec2<f32>(fp.x / cam.res.x * 2.0 - 1.0, 1.0 - fp.y / cam.res.y * 2.0);
  if (pa.z <= 0.35 || pb.z <= 0.35) { ndc = vec2<f32>(9.0, 9.0); }

  let focus_z = 3.44;
  let coc = clamp(abs(p_mid.z - focus_z) / (max(p_mid.z, 0.35) * 0.28), 0.0, 1.0);
  let crest_m = mix(sa.crest_sharp, sb.crest_sharp, end_f);
  let r_m = mix(r_a, r_b, end_f);
  let edge_fade = smoothstep(1.12, 0.86, r_m) * smoothstep(0.06, 0.22, r_m);
  let depth_fade = smoothstep(5.4, 2.8, p_mid.z);
  let kind_mul = select(1.0, 0.65, is_spoke > 0.5);

  let alpha = clamp((0.035 + 0.075 * crest_m) * (1.0 - 0.72 * coc) * edge_fade * depth_fade * kind_mul, 0.0, 0.11);
  let wire_col = vec3<f32>(0.54, 0.68, 0.90) * (0.22 + 0.30 * crest_m);

  var out: WireOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.across = side;
  out.col = wire_col;
  out.alpha = alpha;
  return out;
}

@fragment
fn fs_wire(in: WireOut) -> @location(0) vec4<f32> {
  let d = abs(in.across);
  let fw = max(fwidth(d), 0.12);
  let cov = (1.0 - smoothstep(1.0 - max(0.35, fw), 1.0, d)) * in.alpha;
  return vec4<f32>(in.col * cov, cov * 0.10);
}

// ---------------------------------------------------------------------------
// Pass 2: Back-to-Front Sorted Optical-Bokeh Instanced Polar Beads
// ---------------------------------------------------------------------------

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) alpha: f32,
  @location(3) coc: f32,
  @location(4) softness: f32,
  @location(5) spec_amt: f32,
};

@vertex
fn vs_dot(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  let b = beads[iid].data;
  let r0 = b.x;
  let theta0 = b.y;
  let seed = b.w;

  let t = u.u0.x;
  let wave_a = clamp(select(1.0, u.u1.x, u.u1.x > 0.05), 0.25, 1.8);
  let twist_p = clamp(select(1.0, u.u1.y, u.u1.y > 0.05), 0.5, 1.8);

  let s = eval_surface(r0, theta0, t, wave_a, twist_p);

  let er = 0.010;
  let et = 0.012;
  let sr = eval_surface(r0 + er, theta0, t, wave_a, twist_p);
  let st = eval_surface(r0, theta0 + et, t, wave_a, twist_p);
  let dp_dr = (sr.pos - s.pos) / er;
  let dp_dt = (st.pos - s.pos) / et;
  let n_raw = cross(dp_dt, dp_dr);
  let n_len = length(n_raw);
  let n_w = select(vec3<f32>(0.0, 1.0, 0.0), n_raw / max(n_len, 1e-5), n_len > 1e-5);

  let cam = make_cam();
  let pr = project_pt(s.pos, cam);
  let safe_z = max(pr.z, 0.35);
  let view_dir = normalize(cam.pos - s.pos);

  let l_key = normalize(vec3<f32>(-0.14, 0.72, -0.68));
  let ndl = max(dot(n_w, l_key), 0.0);
  let ndv = max(dot(n_w, view_dir), 0.0);
  let fresnel = pow(max(1.0 - ndv, 0.0), 2.1);

  // Focal plane locked squarely onto the central S-spiral eye and middle crest rings.
  let focus_z = 3.42;
  let coc_dist = abs(pr.z - focus_z) / (safe_z * 0.23);
  let lobe_defocus = smoothstep(0.07, 0.24, abs(s.lobe_h)) * 0.42;
  let back_soft = smoothstep(0.84, 1.12, r0) * smoothstep(-0.08, 0.50, sin(theta0)) * 0.20;
  let coc = clamp(coc_dist * 0.70 + lobe_defocus + back_soft, 0.0, 1.0);
  let coc2 = coc * coc;

  var qx = 0.0;
  var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let px_scale = cam.res.y / 1024.0;
  // Crisp discrete pearl beads surrounded by pitch-black obsidian gaps (zero noodle fusion!).
  let persp_r = (9.6 / safe_z) * px_scale;
  let focus_mod = 0.84 + 0.30 * s.crest_sharp + 0.08 * s.core_mask + 0.06 * (seed - 0.5);
  let bokeh_grow = 1.0 + 2.25 * coc * (0.88 + 0.24 * seed);
  let rad = clamp(persp_r * focus_mod * bokeh_grow, 1.90 * px_scale, 9.8 * px_scale);

  let fp = pr.xy + vec2<f32>(qx, qy) * rad;
  var ndc = vec2<f32>(fp.x / cam.res.x * 2.0 - 1.0, 1.0 - fp.y / cam.res.y * 2.0);
  if (pr.z <= 0.35) { ndc = vec2<f32>(9.0, 9.0); }

  // Energy conserved across expanded bokeh discs keeps out-of-focus lobes velvety frosted silver.
  let energy_keep = 1.0 / (1.0 + 2.85 * coc2);

  let ring_band = 0.30 + 0.70 * s.crest_sharp;
  let face_lit = pow(max(0.42 + 0.58 * ndl, 0.0), 1.12);
  let core_gleam = s.core_mask * (0.38 + 0.62 * s.crest_sharp) * 1.45;
  let wing_keep = 0.96 + 0.30 * pow(max(abs(cos(theta0)), 0.0), 1.8) * smoothstep(0.45, 1.08, r0);
  let base_lum = (0.58 + 5.65 * ring_band * face_lit + 1.35 * fresnel * s.crest_sharp + core_gleam) * wing_keep;

  let outer_fade = smoothstep(1.16, 1.05, r0);
  let side_keep = mix(outer_fade, 1.0, pow(max(abs(cos(theta0)), 0.0), 3.0) * smoothstep(0.80, 1.14, r0) * 0.95);
  let depth_fade = smoothstep(5.3, 2.8, pr.z);
  let focus_boost = 1.0 + 0.58 * (1.0 - coc) * s.crest_sharp;
  let lum = min(base_lum * focus_boost * energy_keep * side_keep * (0.56 + 0.44 * depth_fade), 6.2);

  // Monochrome moonlit silver-ice palette with restrained cool slate-cyan cue in shadows & bokeh.
  let shadow_tint = vec3<f32>(0.78, 0.86, 0.98);
  let crest_tint = vec3<f32>(0.992, 0.996, 1.012);
  let ice_mix = clamp(s.crest_sharp * (1.0 - 0.62 * coc), 0.0, 1.0);
  let tint = mix(shadow_tint, crest_tint, ice_mix);

  let alpha_sharp = mix(0.84, 0.99, s.crest_sharp);
  let alpha_bokeh = clamp(mix(0.36, 0.18, smoothstep(0.30, 1.0, coc)) * (0.70 + 0.30 * s.crest_sharp), 0.11, 0.40);
  let alpha = clamp(mix(alpha_sharp, alpha_bokeh, smoothstep(0.14, 0.86, coc)) * side_keep * (0.56 + 0.44 * depth_fade), 0.05, 0.99);

  var out: VsOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = vec2<f32>(qx, qy);
  out.col = tint * lum;
  out.alpha = alpha;
  out.coc = coc;
  out.softness = mix(0.16, 0.44, coc);
  out.spec_amt = (1.0 - smoothstep(0.18, 0.68, coc)) * (0.40 + 0.60 * s.crest_sharp);
  return out;
}

@fragment
fn fs_dot(in: VsOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  let r = sqrt(max(r2, 0.0));
  // Compute fwidth strictly before non-uniform discard.
  let fw = max(fwidth(r), 0.045);
  if (r > 1.0) { discard; }

  let edge_w = max(in.softness, fw * 1.35);
  let disc = 1.0 - smoothstep(1.0 - edge_w, 1.0, r);

  // Curved mercury-silver pearl shading in focus; silky frosted circular bokeh disc out of focus.
  let sz = sqrt(max(1.0 - r2 * 0.82, 0.0));
  let spec_d = in.local - vec2<f32>(-0.18, -0.22);
  let spec = exp(-dot(spec_d, spec_d) * 16.0) * 0.48 * in.spec_amt;
  let sphere_shade = mix(0.78, 1.06, sz) + spec;
  let aperture_ring = mix(0.92, 1.08, smoothstep(0.42, 0.78, r) * (1.0 - smoothstep(0.84, 1.0, r)));
  let shade = mix(sphere_shade, aperture_ring, smoothstep(0.28, 0.85, in.coc));

  let cov = disc * in.alpha;
  let col = in.col * shade;
  return vec4<f32>(col * cov, cov);
}
