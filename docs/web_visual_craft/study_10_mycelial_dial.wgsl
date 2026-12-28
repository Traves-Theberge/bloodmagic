// SPDX-License-Identifier: MIT
// Study 10 — Mycelial Dial v8 (Unified Gothic Occult Bio-Calendar: surgical inner
// aperture collar, 12-house lunar synodic calendar ring, flowing spiral-anastomosing
// ossuary mycelium emerging from collar sockets & weaving through lunar stations).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=glow, p1=pulse_speed, p2=dial_brightness, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> geom_data: array<vec4<f32>>;
@group(0) @binding(2) var u_samp: sampler;
@group(0) @binding(3) var reef_tex: texture_2d<f32>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

// Shared exact horological geometry constants (the same numbers as in growth_dial.blood).
const R_AP: f32 = 0.156;         // pure obsidian aperture edge
const R_COLLAR: f32 = 0.184;     // inner calendar collar outer edge (root sockets sit at 0.184)
const R_CAL_IN: f32 = 0.742;     // outer calendar inner Vernier rail
const R_CAL_TRACK: f32 = 0.768;  // boundary between micro-ticks & lunar band
const R_LUNAR: f32 = 0.828;      // 12 synodic lunar station orbit radius
const R_CAL_OUT: f32 = 0.888;    // outer border of lunar band / start of brass degree track
const R_BEZEL: f32 = 0.946;      // crystal containment outer edge
const OC_X: f32 = 0.0;
const OC_Y: f32 = 0.556;         // lower Oculus centered strictly on 6 o'clock meridian
const OC_R: f32 = 0.146;         // breathing obsidian gap before R_CAL_IN (0.556 + 0.146 = 0.702 < 0.742)

fn aspect_to_clip(p: vec2<f32>, res: vec2<f32>) -> vec2<f32> {
  let min_d = min(res.x, res.y);
  return vec2<f32>(p.x * (min_d / res.x), -p.y * (min_d / res.y));
}

fn hash21_s(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.5);
  return fract(q.x * q.y);
}

fn vnoise_s(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21_s(i), hash21_s(i + vec2<f32>(1.0, 0.0)), sm.x),
    mix(hash21_s(i + vec2<f32>(0.0, 1.0)), hash21_s(i + vec2<f32>(1.0, 1.0)), sm.x),
    sm.y
  );
}

fn fbm2_s(p_in: vec2<f32>) -> f32 {
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  let n0 = vnoise_s(p_in);
  let n1 = vnoise_s(rot * p_in * 2.13 + vec2<f32>(5.3, 11.7));
  return n0 * 0.65 + n1 * 0.35;
}

fn fbm3_s(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.54;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * vnoise_s(p);
    p = rot * p * 2.07 + vec2<f32>(5.3, 11.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn quad_corner(vid: u32) -> vec2<f32> {
  let xs = array<f32, 6>(0.0, 1.0, 1.0, 0.0, 1.0, 0.0);
  let ys = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0);
  return vec2<f32>(xs[vid], ys[vid]);
}

// Coherent harmonic breathing pinned strictly to BOTH collar socket (0.184) & outer calendar (0.828).
fn sway_pos(p: vec2<f32>, t: f32, speed: f32) -> vec2<f32> {
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let pin_in = smoothstep(R_COLLAR, R_COLLAR + 0.09, r);
  let pin_out = smoothstep(R_LUNAR, R_CAL_IN - 0.06, r);
  let env = pin_in * pin_out;
  let breathe = sin(t * 0.85 * speed - r * 5.0 + ang * 2.0) * 0.0062 * env;
  let curl = cos(t * 0.55 * speed + ang * 3.0 - r * 3.4) * 0.0046 * env;
  let dir = p / max(r, 0.001);
  let tang = vec2<f32>(-dir.y, dir.x);
  return p + dir * breathe + tang * curl;
}

// Unified 12-house calendar harmonic wave shared by collar sockets, mycelium, & outer stations!
fn sweep_angle(t: f32, speed: f32) -> f32 {
  // Offset +0.262 rad (half-house) so hero t=0 rests cleanly between Zenith & House 1 (no eclipse collision!).
  return t * 0.24 * speed - PI * 0.5 + 0.2617994;
}

fn angular_dist(a: f32, b: f32) -> f32 {
  return abs(atan2(sin(a - b), cos(a - b)));
}

// Cohesive spectral gradient keyed to the 12 calendar houses:
// cyan upper arc -> amethyst lower flanks -> pure crimson zenith/nadir arterial meridian.
fn house_bio_color(ang: f32, u_rad: f32) -> vec3<f32> {
  let teal = vec3<f32>(0.04, 0.72, 1.02);
  let violet = vec3<f32>(0.42, 0.06, 0.92);
  let w_teal = smoothstep(-0.42, 0.55, -sin(ang) * 0.78 + cos(ang * 2.0) * 0.28);
  var c = mix(violet, teal, w_teal);
  // Pure arterial crimson strictly near inner roots and zenith/nadir meridian axis (zero G/B!).
  let meridian = pow(abs(sin(ang)), 10.0);
  c = mix(c, vec3<f32>(1.05, 0.0, 0.0), max(smoothstep(0.28, 0.02, u_rad) * 0.70, meridian * 0.55));
  return c;
}

// Synchronized radial-and-azimuthal calendar pulse (0..1 -> inner socket to outer lunar station).
fn cal_pulse_intensity(u_rad: f32, ang: f32, t: f32, speed: f32) -> f32 {
  let a_shifted = ang + PI * 0.5;
  let house_f = fract(a_shifted / TAU) * 12.0;
  let house_i = floor(house_f);
  // Smooth staggered wave sweeping symmetrically out of the 12 houses + clock hand boost!
  let ph = fract(house_i * 0.0833333 + (house_i % 2.0) * 0.5);
  let wave_u = fract(t * 0.36 * speed - ph);
  let du = u_rad - wave_u;
  let ring_wave = exp(-du * du / 0.0065);
  let sw = exp(-pow(angular_dist(ang, sweep_angle(t, speed)) / 0.24, 2.0));
  return clamp(ring_wave * 0.85 + sw * 0.75 * smoothstep(0.0, 0.18, u_rad), 0.0, 1.45);
}

fn gothic_albedo(u_rad: f32, layer_f: f32, h_norm: f32, ang: f32, wp: vec2<f32>) -> vec3<f32> {
  let obsidian_plum = vec3<f32>(0.024, 0.012, 0.036);
  let tarnished_bone = vec3<f32>(0.28, 0.24, 0.20);
  let moon_alabaster = vec3<f32>(0.88, 0.92, 0.98);
  let region = fbm2_s(wp * 2.8 + vec2<f32>(1.4, -2.3));
  let bio_col = house_bio_color(ang + (region - 0.5) * 0.35, u_rad);

  var c = mix(obsidian_plum, tarnished_bone, smoothstep(0.03, 0.32, u_rad) * (0.45 + 0.55 * h_norm));
  c = mix(c, moon_alabaster, smoothstep(0.28, 0.82, u_rad) * (0.45 + 0.55 * h_norm));
  c = mix(c, bio_col * 0.52, smoothstep(0.36, 0.96, u_rad) * 0.30);

  if (layer_f < 0.5) {
    c = mix(vec3<f32>(0.010, 0.008, 0.026), bio_col * 0.14, 0.55) * (0.55 + 0.45 * u_rad);
  } else if (layer_f < 1.5) {
    c = c * 0.56;
  }
  return c;
}

// =========================================================================
// PASS 1A: Seamless 3D Ossuary-Coral Branches (Anchored to Calendar Houses)
// =========================================================================
struct BrOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) seg_info: vec4<f32>, // r0, r1, seg_len, z_val
  @location(3) seg_meta: vec4<f32>, // u_rad, layer, seed, pad
  @location(4) tang: vec2<f32>,
};

@vertex
fn vs_branch(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> BrOut {
  let b0 = geom_data[iid * 3u + 0u];
  let b1 = geom_data[iid * 3u + 1u];
  let b2 = geom_data[iid * 3u + 2u];
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let res = vec2<f32>(u.u0.y, u.u0.z);

  let p0 = sway_pos(b0.xy, t, speed);
  let p1 = sway_pos(b0.zw, t, speed);
  let r0 = b1.x;
  let r1 = b1.y;
  let d = p1 - p0;
  let seg_len = max(length(d), 1e-5);
  let tang = d / seg_len;
  let norm = vec2<f32>(-tang.y, tang.x);

  let c = quad_corner(vid);
  let pad = max(r0, r1) * 1.42 + 0.002;
  let ax = mix(-pad, seg_len + pad, c.x);
  let ay = c.y * pad;
  let wp = p0 + tang * ax + norm * ay;
  let s_t = clamp(ax / seg_len, 0.0, 1.0);
  let z_val = clamp(mix(b1.z, b1.w, s_t), 0.02, 0.98);

  var o: BrOut;
  o.pos = vec4<f32>(aspect_to_clip(wp, res), z_val, 1.0);
  o.local_uv = vec2<f32>(ax / seg_len, ay / max(pad, 1e-5));
  o.world_p = wp;
  o.seg_info = vec4<f32>(r0, r1, seg_len, z_val);
  o.seg_meta = vec4<f32>(mix(b2.x, b2.y, s_t), floor(b2.z), fract(b2.z), pad);
  o.tang = tang;
  return o;
}

@fragment
fn fs_branch(in: BrOut) -> @location(0) vec4<f32> {
  let r0 = in.seg_info.x;
  let r1 = in.seg_info.y;
  let seg_len = in.seg_info.z;
  let z_val = in.seg_info.w;
  let u_rad = in.seg_meta.x;
  let layer_f = in.seg_meta.y;
  let pad = in.seg_meta.w;

  let ax = in.local_uv.x * seg_len;
  let ay = in.local_uv.y * pad;
  let clamped_x = clamp(ax, 0.0, seg_len);
  let t_seg = clamped_x / max(seg_len, 1e-5);
  let rad_base = mix(r0, r1, t_seg);

  let wp = in.world_p;
  let n_low = fbm3_s(wp * 24.0 + vec2<f32>(3.1, -1.7));
  let n_hi = vnoise_s(wp * 88.0 + vec2<f32>(2.7, 5.1));
  let rad_eff = rad_base * (0.86 + 0.26 * n_low + 0.06 * (n_hi - 0.5));

  let dx = ax - clamped_x;
  let dist = sqrt(dx * dx + ay * ay);
  let q = dist / max(rad_eff, 1e-5);
  if (q > 1.0) {
    discard;
  }

  let t = u.u0.x;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let ang = atan2(wp.y, wp.x);

  let norm_xy = vec2<f32>(-in.tang.y, in.tang.x);
  let cap_dir = (in.tang * dx + norm_xy * ay) / max(dist, 1e-5);
  let nz = sqrt(max(0.03, 1.0 - q * q));
  let px_n = vnoise_s(wp * 98.0 + vec2<f32>(0.5, 0.0)) - vnoise_s(wp * 98.0 - vec2<f32>(0.5, 0.0));
  let py_n = vnoise_s(wp * 98.0 + vec2<f32>(0.0, 0.5)) - vnoise_s(wp * 98.0 - vec2<f32>(0.0, 0.5));
  let n3 = normalize(vec3<f32>(cap_dir * q * 0.92 + vec2<f32>(px_n, py_n) * 0.65, nz));

  let key_dir = normalize(vec3<f32>(-0.36, -0.54, 0.76));
  let rim_dir = normalize(vec3<f32>(0.74, 0.16, 0.36));
  let fill_dir = normalize(vec3<f32>(-0.60, 0.70, 0.34));
  let ndl = max(dot(n3, key_dir), 0.0);
  let rim_t = pow(1.0 - max(n3.z, 0.0), 2.0) * max(dot(n3, rim_dir), 0.12);
  let fill_v = pow(max(dot(n3, fill_dir), 0.0), 1.8);

  let center_vein = exp(-pow(q / 0.24, 2.0)) * smoothstep(0.68, 0.04, u_rad) * smoothstep(0.5, 1.5, layer_f);
  let pore_ao = 0.58 + 0.46 * smoothstep(0.20, 0.82, n_hi);
  let side_q = clamp(abs(ay) / max(rad_eff, 1e-5), 0.0, 1.0);
  let bevel = (0.48 + 0.52 * smoothstep(1.0, 0.42, side_q)) * (0.76 + 0.24 * n_low);

  let elev = clamp(1.0 - z_val + nz * 0.16, 0.08, 1.0);
  var alb = gothic_albedo(u_rad, layer_f, elev, ang, wp);
  let bio = house_bio_color(ang, u_rad);
  let pulse_i = cal_pulse_intensity(u_rad, ang, t, speed);

  // Pure crimson arterial stain inside deep root veins (zero G/B -> never salmon!).
  let artery_mask = clamp(center_vein * 0.94 + smoothstep(0.24, 0.0, u_rad) * 0.48 * (0.4 + 0.6 * n_low), 0.0, 1.0);
  alb = mix(alb, vec3<f32>(0.24, 0.0, 0.0), artery_mask * 0.78);

  let lit_scale = select(select(0.38, 0.92, layer_f > 0.5), 1.85, layer_f > 1.5);
  let spec = pow(max(dot(reflect(-key_dir, n3), vec3<f32>(0.0, 0.0, 1.0)), 0.0), 26.0) * 0.48;
  var col = alb * (0.06 + 1.08 * pow(ndl, 1.32)) * pore_ao * bevel * lit_scale;
  col = col + bio * rim_t * 0.66 * smoothstep(0.05, 0.9, u_rad + 0.18);
  col = col + vec3<f32>(0.22, 0.04, 0.46) * fill_v * 0.34 * smoothstep(0.5, 1.5, layer_f);
  col = col + vec3<f32>(1.65, 1.78, 1.98) * spec * select(0.15, 0.88, layer_f > 1.0);

  // Synchronized pulse surge running seamlessly from collar sockets outward to calendar rails!
  let pulse_col = mix(vec3<f32>(1.35, 0.0, 0.0), bio * 1.15, smoothstep(0.08, 0.52, u_rad));
  col = col + pulse_col * pulse_i * (center_vein * 0.98 + 0.22 * (1.0 - side_q)) * select(0.28, 0.95, layer_f > 1.0);
  col = col * glow;

  return vec4<f32>(col, elev);
}

// =========================================================================
// PASS 1B: Eroded Coral-Lichen Micro-Florets
// =========================================================================
struct FlOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_p: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) info: vec4<f32>, // rad, z, u_rad, seed
  @location(3) kind_hue: vec2<f32>,
};

@vertex
fn vs_floret(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FlOut {
  let f0 = geom_data[iid * 2u + 0u];
  let f1 = geom_data[iid * 2u + 1u];
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let res = vec2<f32>(u.u0.y, u.u0.z);

  let xs = array<f32, 6>(-1.0, 1.0, 1.0, -1.0, 1.0, -1.0);
  let ys = array<f32, 6>(-1.0, -1.0, 1.0, -1.0, 1.0, 1.0);
  let lp = vec2<f32>(xs[vid], ys[vid]);

  let center = sway_pos(f0.xy, t, speed);
  let rad = f0.z * (0.95 + 0.05 * sin(t * 1.15 * speed + f1.y * TAU));
  let wp = center + lp * rad * 1.12;

  var o: FlOut;
  o.pos = vec4<f32>(aspect_to_clip(wp, res), clamp(f0.w, 0.02, 0.98), 1.0);
  o.local_p = lp * 1.12;
  o.world_p = wp;
  o.info = vec4<f32>(rad, f0.w, f1.x, f1.y);
  o.kind_hue = vec2<f32>(f1.z, f1.w);
  return o;
}

@fragment
fn fs_floret(in: FlOut) -> @location(0) vec4<f32> {
  let lp = in.local_p;
  let r = length(lp);
  let z_val = in.info.y;
  let u_rad = in.info.z;
  let seed = in.info.w;
  let kind = in.kind_hue.x;
  let wp = in.world_p;

  let n_b = fbm2_s(wp * 54.0 + vec2<f32>(seed * 3.7, -seed * 2.9));
  let n_fine = vnoise_s(wp * 145.0 + vec2<f32>(1.7, 4.3));
  let r_lim = 0.68 + (n_b - 0.5) * 0.44 + (n_fine - 0.5) * 0.16;
  let q = r / max(r_lim, 0.24);
  if (q > 1.0) {
    discard;
  }

  let t = u.u0.x;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let ang = atan2(wp.y, wp.x);
  let nz = sqrt(max(0.05, 1.0 - q * q));

  let fx = vnoise_s(wp * 145.0 + vec2<f32>(0.5, 0.0)) - vnoise_s(wp * 145.0 - vec2<f32>(0.5, 0.0));
  let fy = vnoise_s(wp * 145.0 + vec2<f32>(0.0, 0.5)) - vnoise_s(wp * 145.0 - vec2<f32>(0.0, 0.5));
  let n3 = normalize(vec3<f32>(lp * 0.78 + vec2<f32>(fx, fy) * 1.45, nz));

  let key_dir = normalize(vec3<f32>(-0.36, -0.54, 0.76));
  let rim_dir = normalize(vec3<f32>(0.74, 0.16, 0.36));
  let ndl = max(dot(n3, key_dir), 0.0);
  let rim = pow(1.0 - max(n3.z, 0.0), 2.1) * max(dot(n3, rim_dir), 0.18);

  let sub_ao = smoothstep(1.0, 0.28, q) * (0.30 + 0.70 * smoothstep(0.24, 0.80, n_b)) * (0.58 + 0.48 * smoothstep(0.20, 0.85, n_fine));
  let elev = clamp(1.0 - z_val + nz * 0.22 + (n_b - 0.5) * 0.10, 0.10, 1.0);
  let bio_col = house_bio_color(ang, u_rad);

  var alb = gothic_albedo(u_rad, select(2.0, 1.0, kind > 0.5), elev, ang, wp);
  if (kind < 0.5) {
    let crown_lit = mix(vec3<f32>(0.04, 0.10, 0.20), vec3<f32>(1.10, 1.15, 1.24), smoothstep(0.20, 0.82, ndl * sub_ao + 0.10));
    alb = mix(alb, crown_lit, 0.68 + 0.22 * smoothstep(0.30, 0.90, u_rad));
    alb = mix(alb, bio_col, smoothstep(0.65, 1.0, u_rad) * 0.28);
  } else {
    alb = mix(vec3<f32>(0.10, 0.015, 0.018), vec3<f32>(0.42, 0.31, 0.19), smoothstep(0.18, 0.85, ndl));
  }

  let peak = pow(max(ndl, 0.0), 1.45) * smoothstep(0.28, 0.88, n_b) * select(2.85, 0.95, kind > 0.5);
  var col = alb * (0.05 + 0.95 * ndl + 0.58 * peak) * sub_ao;
  col = col + bio_col * rim * 0.72 * smoothstep(0.28, 0.96, u_rad);

  let pulse_i = cal_pulse_intensity(u_rad, ang, t, speed);
  col = col + bio_col * pulse_i * 0.32 * smoothstep(0.42, 0.96, u_rad);

  col = col * (0.30 + 0.70 * smoothstep(1.0, 0.60, q)) * glow;
  return vec4<f32>(col, elev);
}

// =========================================================================
// PASS 1C: Arc-Flowing Calendar Tendrils, Oculus Wraps & Spectral Spores
// (layer 3 = delicate lacy cross-webs; layer 4 = luminous calendar-track tendrils;
//  layer 5 = tarnished-gold/crimson lunar-station embrace veins!)
// =========================================================================
@fragment
fn fs_web(in: BrOut) -> @location(0) vec4<f32> {
  let wp = in.world_p;
  let wr = length(wp);
  let bezel_clip = smoothstep(R_BEZEL - 0.004, R_BEZEL - 0.022, wr) * smoothstep(R_AP + 0.004, R_COLLAR - 0.004, wr);
  if (bezel_clip < 0.005) {
    return vec4<f32>(0.0);
  }
  let r0 = in.seg_info.x;
  let r1 = in.seg_info.y;
  let seg_len = in.seg_info.z;
  let u_rad = in.seg_meta.x;
  let layer_f = in.seg_meta.y;
  let pad = in.seg_meta.w;

  let ax = in.local_uv.x * seg_len;
  let ay = in.local_uv.y * pad;
  let clamped_x = clamp(ax, 0.0, seg_len);
  let rad = mix(r0, r1, clamped_x / max(seg_len, 1e-5));
  let dx = ax - clamped_x;
  let dist = sqrt(dx * dx + ay * ay);
  let core = smoothstep(rad * 1.32, rad * 0.12, dist);
  let halo = exp(-dist * dist / max(rad * rad * 9.0, 1e-6)) * 0.34;
  if (core + halo < 0.008) {
    return vec4<f32>(0.0);
  }
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let ang = atan2(wp.y, wp.x);
  let pulse_i = cal_pulse_intensity(u_rad, ang, t, speed);
  let bio = house_bio_color(ang, u_rad);

  if (layer_f > 4.5) {
    // Lunar-station & Oculus embrace tendrils: tarnished gold threaded with living pulse!
    let c_emb = mix(vec3<f32>(0.58, 0.36, 0.12), bio * 1.15, clamp(pulse_i * 0.72, 0.0, 1.0));
    let op = (core * 0.80 + halo * 0.45) * (0.55 + 0.45 * clamp(pulse_i, 0.0, 1.2)) * bezel_clip;
    return vec4<f32>(c_emb * op * 1.32 * glow, clamp(op * 0.75, 0.0, 0.92));
  }
  if (layer_f > 3.5) {
    // Flowing circumferential calendar tendrils gliding right along R_CAL_IN / R_LUNAR rails!
    let op = (core * 0.72 + halo * 0.52) * (0.40 + 0.65 * clamp(pulse_i, 0.0, 1.3)) * bezel_clip;
    return vec4<f32>(bio * op * 1.38 * glow, clamp(op * 0.70, 0.0, 0.90));
  }
  let web_c = mix(vec3<f32>(0.24, 0.52, 0.74), vec3<f32>(0.52, 0.22, 0.76), smoothstep(0.15, 0.85, sin(ang) * 0.5 + 0.5));
  let op_w = core * (0.28 + 0.28 * smoothstep(0.1, 0.75, u_rad)) * bezel_clip;
  return vec4<f32>(web_c * op_w * 1.08 * glow, op_w * 0.54);
}

@fragment
fn fs_spore(in: FlOut) -> @location(0) vec4<f32> {
  let wr = length(in.world_p);
  let bezel_clip = smoothstep(R_CAL_OUT - 0.01, R_CAL_IN - 0.03, wr) * smoothstep(R_COLLAR, R_COLLAR + 0.06, wr);
  let r = length(in.local_p);
  if (r > 1.0 || bezel_clip < 0.005) {
    return vec4<f32>(0.0);
  }
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let seed = in.info.w;
  let u_rad = in.info.z;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let ang = atan2(in.world_p.y, in.world_p.x);
  let twinkle = 0.56 + 0.44 * sin(t * 1.6 * speed + seed * TAU * 3.0);
  let core = exp(-r * r * 8.5);
  let halo = exp(-r * r * 2.3) * 0.36;
  let col_s = house_bio_color(ang, u_rad) * 1.15;
  let a = (core + halo) * twinkle * (0.34 + 0.40 * (1.0 - u_rad)) * bezel_clip;
  return vec4<f32>(col_s * a * 1.25 * glow, a * 0.26);
}

// =========================================================================
// PASS 2: Unified Horological Calendar, Surgical Inner Collar & Cavity SSAO
// =========================================================================
struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var o: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn aa_line(d: f32, half_w: f32, px: f32) -> f32 {
  return smoothstep(half_w + px * 0.85, max(0.0, half_w - px * 0.65), abs(d));
}

// Astronomically accurate 3D Lambertian synodic lunar phase sphere (returns vec3(lit_fill, rim_ring, dark_moat_mask)).
fn moon_station(p: vec2<f32>, c: vec2<f32>, rad: f32, phase: f32, px: f32) -> vec3<f32> {
  let dp = p - c;
  let d = length(dp);
  let moat = smoothstep(rad + 0.011, rad + 0.004, d);
  let ring = aa_line(d - rad, px * 0.42, px);
  let fill_m = smoothstep(rad + px * 0.35, rad - px * 0.35, d);
  let u2 = clamp(dp / max(rad, 1e-4), vec2<f32>(-1.0), vec2<f32>(1.0));
  let lz = sqrt(max(0.0, 1.0 - dot(u2, u2)));
  let n_m = normalize(vec3<f32>(u2, lz));
  // phase: 0=new moon (dark), PI/2=first quarter (right lit), PI=full moon (fully lit), 3PI/2=third quarter (left lit)
  let sun_dir = normalize(vec3<f32>(sin(phase), -0.06, -cos(phase)));
  let term = smoothstep(-0.08, 0.22, dot(n_m, sun_dir));
  // Subtle micro-crater earthshine on illuminated gold hemisphere.
  let mare = 0.86 + 0.14 * vnoise_s(u2 * 4.5 + vec2<f32>(2.1, 1.3));
  let lit = fill_m * (0.04 + 0.96 * term * mare);
  return vec3<f32>(lit, ring, moat);
}

@fragment
fn fs_composite_dial(in: QuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let dial_b = clamp(u.u1.z, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let px = 2.0 / max(min_d, 1.0);
  let p = vec2<f32>((in.uv.x - 0.5) * 2.0 * res.x / min_d, (in.uv.y - 0.5) * 2.0 * res.y / min_d);
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let texel = 1.0 / max(res, vec2<f32>(1.0));
  let sw_ang = sweep_angle(t, speed);

  // Pure deep obsidian void.
  var col = vec3<f32>(0.0005, 0.0005, 0.0008);
  var bloom_mask = 0.0;
  let dial_clip = smoothstep(R_BEZEL + 0.004, R_BEZEL - 0.004, r);

  // Subtle breathing abyssal corona inside the sanctuary chamber (quiet outside R_CAL_IN!).
  let mist_warp = bm_curl2(p * 2.6 + vec2<f32>(t * 0.022 * speed, -t * 0.016 * speed)) * 0.04;
  let mist_n = bm_fbm4((p + mist_warp) * 4.2 + vec2<f32>(1.7, 3.1));
  let mist_band = exp(-pow((r - 0.52) / 0.22, 2.0)) * smoothstep(R_CAL_IN + 0.02, R_CAL_IN - 0.14, r) * smoothstep(R_COLLAR, R_COLLAR + 0.10, r);
  let mist_v = smoothstep(0.36, 0.88, mist_n) * mist_band;
  let hue_sw = smoothstep(-0.6, 0.6, -sin(ang) * 0.8 + (mist_n - 0.5) * 1.4);
  col = col + mix(vec3<f32>(0.032, 0.005, 0.068), vec3<f32>(0.007, 0.044, 0.082), hue_sw) * mist_v * glow;

  // Whisper-thin 12 house meridian hairlines grounding the organism directly to the calendar!
  let a_shifted = ang + PI * 0.5;
  let house_phase = a_shifted * (12.0 / TAU);
  let meridians = bm_aa_box_periodic(house_phase, 12.0 * px / max(r * TAU, 0.12), 0.018);
  let mer_env = smoothstep(R_COLLAR, R_COLLAR + 0.05, r) * smoothstep(R_CAL_IN, R_CAL_IN - 0.04, r);
  let mer_pulse = 0.08 + 0.18 * cal_pulse_intensity(clamp((r - R_COLLAR) / (R_CAL_IN - R_COLLAR), 0.0, 1.0), ang, t, speed);
  col = col + vec3<f32>(0.58, 0.40, 0.18) * meridians * mer_env * mer_pulse * dial_b;

  // Quiet outer sanctuary star spores.
  let star_cell = floor(p * 42.0);
  let star_f = fract(p * 42.0) - vec2<f32>(0.5);
  let srnd = bm_hash21(star_cell);
  if (srnd > 0.88 && r > R_COLLAR + 0.16 && r < R_CAL_IN - 0.02) {
    let sd = length(star_f - (bm_hash22(star_cell) - vec2<f32>(0.5)) * 0.65);
    let sp = exp(-sd * sd * 48.0) * (0.35 + 0.65 * sin(t * 1.4 * speed + srnd * 31.0));
    col = col + house_bio_color(ang, 0.72) * sp * 0.36 * glow;
  }

  // Sample sculpted 3D mycelial reef + 10-tap Vogel-disk Screen-Space Cavity AO!
  let center_s = textureSampleLevel(reef_tex, u_samp, in.uv, 0.0);
  let h0 = center_s.a;
  var occ = 0.0;
  let golden_a = 2.39996323;
  for (var i = 0; i < 10; i = i + 1) {
    let fi = f32(i) + 0.5;
    let rad_px = sqrt(fi / 10.0) * 18.0;
    let th = fi * golden_a;
    let offs = vec2<f32>(cos(th), sin(th)) * rad_px * texel;
    let sh = textureSampleLevel(reef_tex, u_samp, clamp(in.uv + offs, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).a;
    occ = occ + smoothstep(0.02, 0.28, sh - h0);
  }
  occ = occ / 10.0;

  let ao_factor = clamp(1.0 - occ * 0.90, 0.08, 1.0);
  col = col * mix(1.0, clamp(1.0 - occ * 1.15, 0.10, 1.0), smoothstep(0.12, 0.50, occ));

  let reef_cov = smoothstep(0.0, 0.05, h0 + max(center_s.r, max(center_s.g, center_s.b)) * 0.28) * dial_clip;
  let reef_rgb = center_s.rgb * ao_factor;
  col = mix(col, reef_rgb, reef_cov);

  let max_r = max(reef_rgb.r, max(reef_rgb.g, reef_rgb.b));
  let is_crimson_hot = smoothstep(0.42, 1.10, reef_rgb.r - max(reef_rgb.g, reef_rgb.b));
  bloom_mask = max(bloom_mask, max(smoothstep(0.82, 2.0, max_r) * 0.82, is_crimson_hot * 0.92));

  // =========================================================================
  // 1. SURGICAL INNER CALENDAR COLLAR (Replaces bumpy seam — clean, regal void!)
  // =========================================================================
  let ap_mask = smoothstep(R_AP - px * 0.9, R_AP + px * 0.9, r);
  col = col * ap_mask;
  // Subtle recessed dark-glass bezel shadow inside the collar track [R_AP, R_COLLAR].
  if (r > R_AP - 0.01 && r < R_COLLAR + 0.03) {
    let collar_band = smoothstep(R_AP, R_AP + 0.002, r) * smoothstep(R_COLLAR + 0.002, R_COLLAR, r);
    col = mix(col, vec3<f32>(0.003, 0.0025, 0.0045), collar_band * 0.58);

    // Razor-sharp inner tarnished-gold ring (R_AP) & outer cold-silver collar rim (R_COLLAR).
    let ring_ap = aa_line(r - R_AP, px * 0.48, px);
    let ring_col = aa_line(r - R_COLLAR, px * 0.40, px);
    // Surgical razor-thin crimson ember breath inside the inner gold rim (zero bumpiness!).
    let ap_breath = 0.35 + 0.40 * pow(max(0.0, sin(t * 1.6 * speed)), 2.0);
    let inner_ember = exp(-pow((r - (R_AP + 0.0025)) / 0.0028, 2.0)) * ap_breath;
    // 72 precision micro-ticks inscribed in the inner collar track!
    let col_ticks = bm_aa_box_periodic(a_shifted * (72.0 / TAU), 72.0 * px / max(r * TAU, 0.12), 0.10) * smoothstep(0.009, 0.001, abs(r - 0.170));

    // 12 precision socket pips exactly at the 12 mycelial root origins (pulsing with calendar wave!).
    var sock_gold = 0.0;
    var sock_crimson = 0.0;
    let nearest_h = round(house_phase);
    let d_ha = angular_dist(ang, nearest_h * (TAU / 12.0) - PI * 0.5);
    let sp_pos = vec2<f32>(r - R_COLLAR, d_ha * R_COLLAR);
    let sd_pip = length(sp_pos);
    let sock_p = cal_pulse_intensity(0.0, ang, t, speed);
    sock_gold = aa_line(sd_pip - 0.0072, px * 0.34, px) * 0.85;
    sock_crimson = exp(-sd_pip * sd_pip / 0.000018) * (0.45 + 0.85 * sock_p);

    col = col + vec3<f32>(0.80, 0.50, 0.16) * (ring_ap * 0.90 + sock_gold) * dial_b;
    col = col + vec3<f32>(0.76, 0.82, 0.92) * (ring_col * 0.58 + col_ticks * 0.36) * dial_b;
    col = col + vec3<f32>(1.65, 0.0, 0.0) * (sock_crimson + inner_ember * 0.52) * dial_b;
    bloom_mask = max(bloom_mask, max(sock_crimson * 0.88, inner_ember * 0.45));
  }

  // =========================================================================
  // 2. CLEANED-UP OUTER ASTRONOMICAL & LUNAR CALENDAR RING [0.742 .. 0.946]
  // (Balanced negative space, zero spaghetti clutter, organism-synced illumination!)
  // =========================================================================
  let rot_cw = (a_shifted + t * 0.012 * speed) / TAU;
  let rim_glint = 0.78 + 0.42 * pow(max(0.0, cos(ang - sw_ang)), 8.0);
  let outer_sw = exp(-pow(angular_dist(ang, sw_ang) / 0.18, 2.0));
  let cal_wave = cal_pulse_intensity(0.95, ang, t, speed);

  var ink_w = 0.0;
  var ink_gold = 0.0;
  var ink_crimson = 0.0;
  var ink_bio = vec3<f32>(0.0);

  if (r > R_CAL_IN - 0.025 && r < R_BEZEL + 0.025) {
    // Ground the calendar ring on sleek smoked-obsidian glass so mycelium weaving feels integrated!
    let band_bg = smoothstep(R_CAL_IN - 0.004, R_CAL_IN + 0.004, r) * smoothstep(R_BEZEL + 0.004, R_BEZEL - 0.004, r);
    col = mix(col, vec3<f32>(0.0012, 0.0010, 0.0020), band_bg * 0.42);

    // 4 crisp, balanced structural concentric hairlines (zero clutter!).
    ink_w = max(ink_w, aa_line(r - R_CAL_IN, px * 0.36, px) * 0.42);
    ink_gold = max(ink_gold, aa_line(r - R_CAL_TRACK, px * 0.34, px) * 0.38 * rim_glint);
    ink_gold = max(ink_gold, aa_line(r - R_CAL_OUT, px * 0.42, px) * 0.56 * rim_glint);
    ink_w = max(ink_w, aa_line(r - R_BEZEL, px * 0.54, px) * 0.78);

    // Track 1 [0.742 .. 0.768]: Clean 360-day style fine micro-tick Vernier scale!
    let vernier = bm_aa_box_periodic(a_shifted * (180.0 / TAU), 180.0 * px / max(r * TAU, 0.3), 0.14) * smoothstep(0.011, 0.002, abs(r - 0.755));
    ink_w = max(ink_w, vernier * (0.28 + 0.30 * outer_sw));
    ink_bio = ink_bio + house_bio_color(ang, 0.96) * vernier * cal_wave * 0.52;

    // Track 3 [0.888 .. 0.946]: Crisp outer tarnished-gold degree scale (faded cleanly around cardinal jewels!).
    let near_card = min(min(angular_dist(ang, -PI * 0.5), angular_dist(ang, 0.0)), min(angular_dist(ang, PI * 0.5), angular_dist(ang, PI)));
    let card_clear = smoothstep(0.025, 0.068, near_card);
    let deg_fine = bm_aa_box_periodic(rot_cw * 72.0, 72.0 * px / max(r * TAU, 0.3), 0.09) * smoothstep(0.016, 0.002, abs(r - 0.916)) * card_clear;
    let deg_maj = bm_aa_box_periodic(house_phase, 12.0 * px / max(r * TAU, 0.3), 0.025) * smoothstep(0.028, 0.003, abs(r - 0.917)) * card_clear;
    ink_gold = max(ink_gold, max(deg_fine * 0.30, deg_maj * 0.74) * rim_glint);

    // Track 2 [0.768 .. 0.888]: Airy Synodic Lunar Band with ONE whisper-thin ecliptic rail
    // and 12 evenly-spaced Lunar Phase Stations (ZERO colliding lines or text clutter!).
    let mid_d = abs(r - R_LUNAR);
    var orbit_line = aa_line(r - R_LUNAR, px * 0.28, px) * 0.28;
    var moon_moat_mask = 1.0;

    // House divider hairlines between the 12 lunar stations (shifted +15 deg from stations).
    let div_ticks = bm_aa_box_periodic(house_phase + 0.5, 12.0 * px / max(r * TAU, 0.3), 0.016) * smoothstep(0.044, 0.008, mid_d);
    ink_gold = max(ink_gold, div_ticks * 0.26);

    // Tiny mid-house diamond markers at the 12 boundaries.
    let mh_ang = (floor(house_phase) + 0.5) * (TAU / 12.0) - PI * 0.5;
    let d_mh = length(vec2<f32>(r - R_LUNAR, angular_dist(ang, mh_ang) * R_LUNAR));
    ink_w = max(ink_w, smoothstep(0.0052, 0.0022, d_mh) * 0.42);

    // Single whisper-thin golden harmonic ecliptic ribbon gliding smoothly inside the lunar band!
    let eclip_r = R_LUNAR + 0.030 * sin(ang - 0.55) * 0.92;
    ink_gold = max(ink_gold, aa_line(r - eclip_r, px * 0.30, px) * 0.26 * rim_glint * moon_moat_mask);

    // 12 Synodic Lunar Phase Stations (exact k=0..11 alignment with the 12 mycelial trunks!).
    for (var k = 0; k < 12; k = k + 1) {
      let ka = f32(k) * (TAU / 12.0) - PI * 0.5;
      let mc = vec2<f32>(cos(ka), sin(ka)) * R_LUNAR;
      let dm = length(p - mc);
      if (dm < 0.046) {
        let is_zenith = k == 0;
        let mrad = select(0.0185, 0.0245, is_zenith);
        // Authentic 360° synodic lunar phase progression: Zenith k=0 = Blood-Moon Eclipse,
        // k=6 (6 o'clock nadir) = luminous Full Moon anchoring the Oculus meridian!
        let phase = (f32(k) / 12.0) * TAU + sin(t * 0.12 * speed) * 0.08;
        let st_pulse = cal_pulse_intensity(0.98, ka, t, speed);
        let mg = moon_station(p, mc, mrad, phase, px);

        // Clean obsidian moat breaks orbit line & tangled webs gracefully behind each moon!
        col = mix(col, vec3<f32>(0.0008, 0.0007, 0.0014), mg.z * 0.96);
        moon_moat_mask = min(moon_moat_mask, 1.0 - mg.z);

        if (is_zenith) {
          // Crowned Zenith Blood-Moon Eclipse!
          let corona = exp(-pow((dm - mrad - 0.002) / 0.0055, 2.0));
          ink_crimson = max(ink_crimson, corona * (0.95 + 0.45 * st_pulse));
          ink_gold = max(ink_gold, aa_line(dm - (mrad + 0.008), px * 0.36, px) * 0.65);
        } else {
          ink_gold = max(ink_gold, mg.x * 0.72 + mg.y * 0.68);
          // Living spectral halo catches each station as its mycelial pulse arrives!
          let halo_s = exp(-pow((dm - mrad) / 0.006, 2.0)) * st_pulse;
          ink_bio = ink_bio + house_bio_color(ka, 0.98) * halo_s * 0.62;
        }
      }
    }
    ink_w = max(ink_w, orbit_line * moon_moat_mask);

    // 4 low-profile cardinal faceted ruby diamonds pinned flush on the outer bezel rim.
    for (var ci = 0; ci < 4; ci = ci + 1) {
      let ca = f32(ci) * PI * 0.5 - PI * 0.5;
      let dir = vec2<f32>(cos(ca), sin(ca));
      let perp = vec2<f32>(-dir.y, dir.x);
      let dp = p - dir * R_BEZEL;
      let u_ax = dot(dp, dir);
      let v_ax = abs(dot(dp, perp));
      let diam = abs(u_ax) * 1.55 + v_ax * 2.35;
      ink_crimson = max(ink_crimson, smoothstep(0.019, 0.009, diam) * 1.25);
      ink_gold = max(ink_gold, aa_line(diam - 0.022, px * 0.36, px) * 0.85);
    }

    // Razor-thin sweeping crimson-gold horological pointer (broken cleanly behind every lunar moat!).
    let d_sw = angular_dist(ang, sw_ang) * r;
    let needle_env = smoothstep(R_CAL_IN - 0.004, R_CAL_IN + 0.004, r) * smoothstep(R_BEZEL + 0.002, R_BEZEL - 0.004, r) * moon_moat_mask;
    let needle = exp(-pow(d_sw / (px * 1.35), 2.0)) * needle_env;
    ink_crimson = max(ink_crimson, needle * 1.15);
  }

  col = col + vec3<f32>(0.76, 0.82, 0.92) * ink_w * dial_b * 0.92;
  col = col + vec3<f32>(0.78, 0.50, 0.16) * ink_gold * dial_b * 1.10;
  col = col + ink_bio * dial_b;
  col = col + vec3<f32>(1.65, 0.0, 0.0) * ink_crimson * dial_b * 1.25;
  bloom_mask = max(bloom_mask, max(ink_crimson * 0.95, max(ink_bio.r, max(ink_bio.g, ink_bio.b)) * 0.55));

  // =========================================================================
  // 3. SEAMLESS NESTED OCULUS ROSETTE SUB-DIAL (Centered on 6 o'clock meridian!)
  // =========================================================================
  let sp = p - vec2<f32>(OC_X, OC_Y);
  let sr = length(sp);
  let sang = atan2(sp.y, sp.x);
  if (sr < OC_R + 0.032) {
    let dish = smoothstep(OC_R + 0.004, OC_R - 0.022, sr);
    col = mix(col, vec3<f32>(0.0007, 0.0006, 0.0014), dish * 0.95);

    var sub_s = 0.0;
    var sub_g = 0.0;
    let ring_rs = array<f32, 5>(OC_R, 0.118, 0.090, 0.062, 0.036);
    for (var ri = 0; ri < 5; ri = ri + 1) {
      let line_r = aa_line(sr - ring_rs[ri], px * 0.36, px) * (0.38 + 0.36 * f32(ri == 0 || ri == 2));
      if (ri % 2 == 0) {
        sub_g = max(sub_g, line_r);
      } else {
        sub_s = max(sub_s, line_r);
      }
    }

    // 12-petal gothic lancet phyllotaxis rose matching the 12 calendar houses!
    let k_n = 12.0;
    let la1 = abs(sin((sang + t * 0.11 * speed) * (k_n * 0.5) + sr * 26.0));
    let la2 = abs(sin((sang - t * 0.13 * speed) * (k_n * 0.5) - sr * 26.0));
    let web1 = aa_line(la1, 0.038, px * 14.0) * smoothstep(OC_R, 0.124, sr) * smoothstep(0.034, 0.048, sr);
    let web2 = aa_line(la2, 0.038, px * 14.0) * smoothstep(OC_R - 0.006, 0.116, sr) * smoothstep(0.036, 0.050, sr);
    let spokes = bm_aa_box_periodic((sang + PI) * (12.0 / TAU), 12.0 * px / max(sr * TAU, 0.08), 0.05) * smoothstep(OC_R, 0.132, sr) * smoothstep(0.036, 0.048, sr);
    let nodes_r = smoothstep(0.072, 0.01, la1) * smoothstep(0.072, 0.01, la2) * smoothstep(OC_R - 0.008, 0.042, sr);
    sub_s = max(sub_s, max(web1 * 0.60, max(spokes * 0.30, nodes_r * 0.88)));
    sub_g = max(sub_g, web2 * 0.56);

    // 12 outer micro-socket pips echoing the Inner Calendar Collar!
    let sub_ticks = bm_aa_box_periodic((sang + PI) * (48.0 / TAU), 48.0 * px / max(sr * TAU, 0.2), 0.10) * smoothstep(0.011, 0.002, abs(sr - (OC_R + 0.010)));
    sub_g = max(sub_g, sub_ticks * 0.38);

    // Orbiting spectral planets synced to dial clock.
    let orb1_a = t * 0.65 * speed;
    let orb2_a = -t * 0.45 * speed + 2.1;
    let orb1 = exp(-pow(length(sp - vec2<f32>(cos(orb1_a), sin(orb1_a)) * 0.090) / 0.0055, 2.0));
    let orb2 = exp(-pow(length(sp - vec2<f32>(cos(orb2_a), sin(orb2_a)) * 0.118) / 0.0048, 2.0));

    // Pure obsidian moat isolates blazing blood-ruby heart (ZERO G/B -> pure ruby!).
    let heart_beat = 0.88 + 0.45 * pow(max(0.0, sin(t * 2.4 * speed)), 4.0);
    col = mix(col, vec3<f32>(0.0005, 0.0005, 0.0008), smoothstep(0.036, 0.024, sr));
    let sub_gem = exp(-pow(sr / 0.0125, 2.0));
    let sub_eclipse = exp(-pow((sr - 0.036) / 0.0030, 2.0));

    col = col + vec3<f32>(0.76, 0.82, 0.92) * sub_s * dial_b * 1.10;
    col = col + vec3<f32>(0.78, 0.50, 0.16) * sub_g * dial_b * 1.10;
    col = col + vec3<f32>(0.08, 0.88, 1.30) * orb1 * dial_b * 1.30;
    col = col + vec3<f32>(0.68, 0.14, 1.25) * orb2 * dial_b * 1.26;
    col = col + vec3<f32>(0.08, 0.72, 1.10) * sub_eclipse * 0.82 * dial_b;
    col = col + vec3<f32>(2.65, 0.0, 0.0) * sub_gem * heart_beat * dial_b;
    bloom_mask = max(bloom_mask, max(max(sub_gem * 1.0, sub_eclipse * 0.65), max(orb1, orb2) * 0.80));
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_mask, 0.0, 1.0));
}
