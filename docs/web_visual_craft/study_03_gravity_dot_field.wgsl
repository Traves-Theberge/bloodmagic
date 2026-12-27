// SPDX-License-Identifier: MIT
// Study 03 — Gravity Dot Field (2-pass 4x MSAA depth-occluded obsidian spacetime sheet + 37,888 instanced optical-bokeh HDR spheres).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=well_depth, p1=wave_amp, p2=cam_elev, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct CamBasis {
  pos: vec3<f32>,
  right: vec3<f32>,
  up: vec3<f32>,
  fwd: vec3<f32>,
  fov: f32,
  res: vec2<f32>,
};

fn make_cam() -> CamBasis {
  let elev = clamp(u.u1.z, 0.65, 1.5);
  let t = u.u0.x;
  let drift_x = sin(t * 0.22) * 0.24;
  let drift_y = cos(t * 0.17) * 0.10;
  let pos = vec3<f32>(drift_x, 7.20 * elev + drift_y, -13.2);
  let tgt = vec3<f32>(-0.22, -0.45, 3.4);
  let fwd = normalize(tgt - pos);
  let right = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), fwd));
  let up = cross(fwd, right);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  return CamBasis(pos, right, up, fwd, res.y * 1.16, res);
}

fn project_pt(p: vec3<f32>, cam: CamBasis) -> vec3<f32> {
  let rel = p - cam.pos;
  let cx = dot(rel, cam.right);
  let cy = dot(rel, cam.up);
  let cz = dot(rel, cam.fwd);
  let sz = max(cz, 0.35);
  let sx = cam.res.x * 0.5 + (cx / sz) * cam.fov;
  let sy = cam.res.y * 0.5 - (cy / sz) * cam.fov;
  return vec3<f32>(sx, sy, cz);
}

fn smooth_pos(v: f32, k: f32) -> f32 {
  return 0.5 * (v + sqrt(v * v + k));
}

fn well_height(x: f32, z: f32, well_d: f32, wave_a: f32, t: f32) -> f32 {
  let wx = x + 0.42;
  let wz = z - 0.55;
  let r2 = wx * wx + wz * wz + 0.0005;
  let r = sqrt(r2);
  let ang = atan2(wz, wx);

  // Smooth hyperbolic Schwarzschild-inspired funnel plunging into an obsidian abyss.
  let rn = r / 3.25;
  let funnel = -6.4 * well_d / (1.0 + pow(rn, 2.38));
  let lip = 0.88 * well_d * exp(-pow((r - 3.48) / 0.84, 2.0));

  // Keep the inner photon-sphere rim purely elliptical (gate azimuthal wobble outside r > 5.0).
  let outer_w = smoothstep(4.8, 9.6, r);
  let wobble = outer_w * (0.26 * sin(ang * 3.0 + t * 0.22) + 0.14 * cos(ang * 5.0 - t * 0.18 + r * 0.12));
  let rr = smooth_pos(r + wobble * 0.38 - 2.95, 0.50);
  let rip_phase = pow(rr, 0.89) * 1.24 - t * 1.18;
  let rip_env = smoothstep(2.25, 3.65, r) * (0.58 + 0.42 * exp(-max(r - 3.4, 0.0) * 0.022));
  let ripples = 0.56 * wave_a * sin(rip_phase) * rip_env;

  // Gentle organic fabric cross-swell strictly across outer flanks & far horizon.
  let flank = smoothstep(6.2, 14.5, r);
  let fabric = 0.22 * wave_a * flank * cos(x * 0.22 + sin(z * 0.14 + t * 0.20) * 0.72) * sin(z * 0.21 - t * 0.15);

  // Subtle concave spacetime bowl lifts distant horizon crests cleanly past top-left/top-right corners.
  let dz_far = smooth_pos(z - 8.8, 2.0);
  let dish = 0.0046 * dz_far * dz_far;
  let ex_far = smooth_pos(abs(x) - 11.2, 2.0);
  let edge_lift = 0.0009 * ex_far * ex_far;

  return funnel + lip + ripples + fabric + dish + edge_lift;
}

// ---------------------------------------------------------------------------
// Pass 1: Depth-Writing Obsidian Ferrofluid Heightfield (Real Crest Occlusion)
// ---------------------------------------------------------------------------

struct SheetOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_p: vec3<f32>,
  @location(1) nrm: vec3<f32>,
  @location(2) r_well: f32,
};

@vertex
fn vs_sheet(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SheetOut {
  let gx = 96u;
  let gz = 72u;
  let cx = iid % gx;
  let cz_i = iid / gx;

  var ox = 0u;
  var oz = 0u;
  if (vid == 1u || vid == 4u || vid == 5u) { ox = 1u; }
  if (vid == 2u || vid == 3u || vid == 5u) { oz = 1u; }

  let ux = f32(cx + ox) / f32(gx);
  let uz = f32(cz_i + oz) / f32(gz);

  let t = u.u0.x;
  let well_d = clamp(u.u1.x, 0.25, 1.8);
  let wave_a = clamp(u.u1.y, 0.0, 2.2);

  let x = (ux * 2.0 - 1.0) * 28.0;
  let z = -8.8 + pow(uz, 1.56) * 61.0;
  let y_raw = well_height(x, z, well_d, wave_a, t);

  let eps = 0.24;
  let hx = (well_height(x + eps, z, well_d, wave_a, t) - y_raw) / eps;
  let hz = (well_height(x, z + eps, well_d, wave_a, t) - y_raw) / eps;
  let n_w = normalize(vec3<f32>(-hx, 1.0, -hz));

  // Offset inward along the normal so steep lip walls never clip rim dots.
  let p_off = vec3<f32>(x, y_raw, z) - n_w * 0.26;
  let cam = make_cam();
  let pr = project_pt(p_off, cam);
  var ndc = vec2<f32>(pr.x / cam.res.x * 2.0 - 1.0, 1.0 - pr.y / cam.res.y * 2.0);
  if (pr.z <= 0.45) { ndc = vec2<f32>(9.0, 9.0); }
  let z_ndc = clamp((pr.z - 1.0) / 86.0, 0.0, 0.999);

  var out: SheetOut;
  out.pos = vec4<f32>(ndc, z_ndc, 1.0);
  out.world_p = vec3<f32>(x, y_raw, z);
  out.nrm = n_w;
  out.r_well = sqrt((x + 0.42) * (x + 0.42) + (z - 0.55) * (z - 0.55));
  return out;
}

@fragment
fn fs_sheet(in: SheetOut) -> @location(0) vec4<f32> {
  // Pure obsidian abyssal floor with a restrained razor-thin blood-ruby photon-sphere ring.
  let t = u.u0.x;
  let steep = clamp(1.0 - in.nrm.y, 0.0, 1.0);
  let ang = atan2(in.world_p.z - 0.55, in.world_p.x + 0.42);

  // Asymmetric orbiting gravitational-lensing caustic arcs wrapping 360° along the steep throat.
  let orbit_a = pow(max(cos(ang - t * 0.62 - 0.40), 0.0), 4.0);
  let orbit_b = pow(max(cos(ang + t * 0.41 + 2.50), 0.0), 6.0);
  let caustic_orbit = 0.56 + 0.44 * (orbit_a * 0.78 + orbit_b * 0.52);

  let inner_ring = exp(-pow((in.r_well - 3.16) / 0.34, 2.0)) * smoothstep(0.16, 0.72, steep);
  let deep_fade = smoothstep(-4.8, -0.70, in.world_p.y);
  let pulse = 0.90 + 0.10 * sin(t * 1.15 - ang * 2.0);
  let outer_echo = exp(-pow((in.r_well - 6.35) / 0.75, 2.0)) * pow(steep, 1.6) * 0.036 * orbit_a;

  // Pure zero-G/B AgX crimson yields a velvety jewel-deep ruby photon ring with zero salmon wash.
  let crimson = (inner_ring * 0.25 * caustic_orbit * pulse + outer_echo) * deep_fade;
  let base = vec3<f32>(0.0005, 0.0005, 0.0006);
  let rim_silver = inner_ring * pow(caustic_orbit, 2.0) * deep_fade * 0.044;
  return vec4<f32>(base + vec3<f32>(crimson, 0.0, 0.0) + vec3<f32>(rim_silver), 1.0);
}

// ---------------------------------------------------------------------------
// Pass 2: Back-to-Front Optical-Bokeh Instanced Dot Lattice (256 x 148 = 37,888)
// ---------------------------------------------------------------------------

struct DotOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) alpha: f32,
  @location(3) softness: f32,
  @location(4) spec_amt: f32,
};

@vertex
fn vs_dot(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> DotOut {
  let nx = 256u;
  let nz = 148u;
  let ix = iid % nx;
  // Exact back-to-front row ordering for clean premultiplied optical compositing.
  let iz = (nz - 1u) - (iid / nx);

  let t = u.u0.x;
  let well_d = clamp(u.u1.x, 0.25, 1.8);
  let wave_a = clamp(u.u1.y, 0.0, 2.2);

  let ux = f32(ix) / f32(nx - 1u);
  let uz = f32(iz) / f32(nz - 1u);

  let x = (ux * 2.0 - 1.0) * 26.8;
  let z = -8.4 + pow(uz, 1.54) * 59.5;
  let y = well_height(x, z, well_d, wave_a, t);

  let eps = 0.16;
  let hx = (well_height(x + eps, z, well_d, wave_a, t) - y) / eps;
  let hz = (well_height(x, z + eps, well_d, wave_a, t) - y) / eps;
  let n_w = normalize(vec3<f32>(-hx, 1.0, -hz));

  let cam = make_cam();
  let pr = project_pt(vec3<f32>(x, y, z), cam);
  let safe_z = max(pr.z, 0.5);

  let wx = x + 0.42;
  let wz = z - 0.55;
  let r_well = sqrt(wx * wx + wz * wz + 0.0001);
  let ang = atan2(wz, wx);

  // Sculptural key light highlights front-facing crests incandescent white while wave troughs drop to obsidian.
  let l_key = normalize(vec3<f32>(-0.10, 0.56, -0.82));
  let ndl = max(dot(n_w, l_key), 0.0);
  let crest_lit = pow(smoothstep(0.06, 0.68, ndl), 1.32);
  let slope = clamp(1.0 - n_w.y, 0.0, 1.0);

  // Razor photon-sphere caustic lip + orbiting gravitational-lensing wave highlights.
  let lip_gauss = exp(-pow((r_well - 3.44) / 0.64, 2.0));
  let orbit_wave = pow(max(cos(ang - t * 0.62 - 0.40), 0.0), 4.0) * 0.85
                 + pow(max(cos(ang + t * 0.41 + 2.50), 0.0), 6.0) * 0.55;
  let rim_caustic = lip_gauss * (1.75 + 1.25 * orbit_wave);

  // Expanding gravitational-lensing wave ripple echoing gently across the lattice.
  let lp = fract(t * 0.18);
  let lensing_ripple_r = 3.8 + lp * 14.5;
  let lensing_pulse = exp(-pow((r_well - lensing_ripple_r) / 0.85, 2.0)) * (1.0 - lp) * 1.15;

  // Deep plunging throat attenuation: delicate funnel beads curving into pitch-black abyss.
  let depth_keep = smoothstep(-4.8, -0.45, y);
  let throat_keep = smoothstep(1.30, 3.00, r_well) * (0.34 + 0.66 * depth_keep);
  let redshift_zone = (1.0 - smoothstep(2.15, 3.02, r_well)) * smoothstep(1.25, 1.90, r_well);

  let dist_fade = smoothstep(76.0, 10.5, pr.z);
  let fg_mask = smoothstep(15.5, 9.2, pr.z);

  // Optical DoF focal plane locked onto the gravity-well photon-sphere lip.
  let focus_z = 14.6;
  let coc = clamp(abs(pr.z - focus_z) / 28.0, 0.0, 1.0);
  let far_coc = smoothstep(24.0, 58.0, pr.z);

  var qx = 0.0;
  var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let px_scale = cam.res.y / 1080.0;
  // Crisp liquid-mercury jewels: bold pure-white presence with razor-dark obsidian gaps.
  let base_rad = (41.0 / safe_z) * px_scale;
  let shape_scale = 0.64 + 0.44 * crest_lit + 0.36 * lip_gauss + 0.15 * fg_mask;
  let rad = clamp(base_rad * shape_scale * (1.0 + 0.20 * coc), 1.54 * px_scale, 6.4 * px_scale);

  let fp = pr.xy + vec2<f32>(qx, qy) * rad;
  var ndc = vec2<f32>(fp.x / cam.res.x * 2.0 - 1.0, 1.0 - fp.y / cam.res.y * 2.0);
  if (pr.z <= 0.55) { ndc = vec2<f32>(9.0, 9.0); }
  // Slight forward depth bias guarantees rim beads sit cleanly atop the obsidian hull.
  let z_ndc = clamp((pr.z - 1.0) / 86.0 - 0.0024, 0.0, 0.999);

  // Calibrated linear HDR for AgX Default: crisp bright white crests (4.0..5.2) & caustic rim (5.6..6.2).
  let base_lum = 0.32 + 3.85 * crest_lit * (0.78 + 0.64 * slope) + 1.80 * fg_mask;
  let lum_core = (base_lum + 4.45 * rim_caustic + lensing_pulse)
               * (0.06 + 0.94 * throat_keep)
               * (0.34 + 0.66 * dist_fade);
  let lum_adj = min(lum_core * mix(1.0, 0.78, far_coc), 6.2);

  // Pure platinum-white lattice; deep zero-G/B blood-crimson strictly on dying inner-wall beads.
  let white_col = vec3<f32>(lum_adj, lum_adj, lum_adj * 1.01);
  let blood_dot = vec3<f32>(0.24 + 0.28 * smoothstep(-3.4, -0.9, y), 0.0, 0.0) * (0.40 + 0.60 * depth_keep);
  let final_col = mix(white_col, blood_dot, redshift_zone * 0.84);

  let alpha = clamp((0.72 + 0.27 * smoothstep(0.24, 1.4, lum_core)) * mix(1.0, 0.76, far_coc), 0.08, 0.99);

  var o: DotOut;
  o.pos = vec4<f32>(ndc, z_ndc, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.col = final_col;
  o.alpha = alpha;
  o.softness = mix(0.09, 0.48, max(coc, far_coc * 0.86));
  o.spec_amt = (1.0 - coc * 0.50) * smoothstep(0.75, 2.5, lum_core);
  return o;
}

@fragment
fn fs_dot(in: DotOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  let r = sqrt(max(r2, 0.0));
  // Compute fwidth strictly before non-uniform discard.
  let fw = max(fwidth(r), 0.035);
  if (r > 1.0) { discard; }

  // Razor-crisp optical disc in focus; silky circle-of-confusion bokeh at foreground/horizon.
  let edge_w = max(in.softness, fw * 1.2);
  let disc = 1.0 - smoothstep(1.0 - edge_w, 1.0, r);

  // Pinpoint specular jewel core seated inside a shaded 3D micro-sphere.
  let sphere_z = sqrt(max(1.0 - r2 * 0.86, 0.0));
  let spec_d = in.local - vec2<f32>(-0.15, -0.18);
  let spec = exp(-dot(spec_d, spec_d) * 18.0) * 0.48 * in.spec_amt;
  let shade = mix(0.74, 1.05, sphere_z) + spec;

  let cov = disc * in.alpha;
  let col = in.col * shade;
  return vec4<f32>(col * cov, cov);
}
