// SPDX-License-Identifier: MIT
// Study 10 — Mycelial Dial v7 (Gothic Occult Bio-Astrolabe: seamless 3D ossuary-coral
// mycelium, lacy micro-florets, glass-contained eldritch rhizomorph veins, cohesive
// cyan/amethyst/arterial-crimson bioluminescence, cavity SSAO & obsidian oculus seal).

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

// Coherent harmonic breathing motion (perfectly loops cleanly across 2s showcase & live playback).
fn sway_pos(p: vec2<f32>, t: f32, speed: f32) -> vec2<f32> {
  let r = length(p);
  let ang = atan2(p.y, p.x);
  let env = smoothstep(0.15, 0.62, r);
  let breathe = sin(t * 0.90 * speed - r * 5.2 + ang * 2.0) * 0.0068 * env;
  let curl = cos(t * 0.60 * speed + ang * 3.0 - r * 3.6) * 0.0052 * env;
  let dir = p / max(r, 0.001);
  let tang = vec2<f32>(-dir.y, dir.x);
  return p + dir * breathe + tang * curl;
}

// Spatial bio-chromatic field: cohesive spectral glacier-cyan (upper wings) vs
// bruised amethyst-indigo (lower flanks) vs arterial crimson (inner root meridian).
fn region_bio_color(ang: f32, s_dist: f32) -> vec3<f32> {
  let teal = vec3<f32>(0.04, 0.72, 1.02);
  let violet = vec3<f32>(0.42, 0.06, 0.92);
  let w_teal = smoothstep(-0.35, 0.65, -sin(ang) * 0.75 + cos(ang * 2.0) * 0.35);
  var c = mix(violet, teal, w_teal);
  c = mix(c, vec3<f32>(0.92, 0.0, 0.0), smoothstep(0.32, 0.02, s_dist) * 0.45);
  return c;
}

// Gothic ossuary bone palette with extreme chiaroscuro range.
fn gothic_albedo(s_dist: f32, layer_f: f32, h_norm: f32, ang: f32, wp: vec2<f32>) -> vec3<f32> {
  let obsidian_plum = vec3<f32>(0.024, 0.012, 0.036);
  let tarnished_bone = vec3<f32>(0.26, 0.22, 0.19);
  let moon_alabaster = vec3<f32>(0.88, 0.92, 0.98);
  let region = fbm2_s(wp * 2.8 + vec2<f32>(1.4, -2.3));
  let bio_col = region_bio_color(ang + (region - 0.5) * 0.5, s_dist);

  var c = mix(obsidian_plum, tarnished_bone, smoothstep(0.03, 0.34, s_dist) * (0.45 + 0.55 * h_norm));
  c = mix(c, moon_alabaster, smoothstep(0.28, 0.84, s_dist) * (0.45 + 0.55 * h_norm));
  c = mix(c, bio_col * 0.55, smoothstep(0.38, 0.95, s_dist) * 0.30);

  if (layer_f < 0.5) {
    c = mix(vec3<f32>(0.010, 0.008, 0.026), bio_col * 0.14, 0.55) * (0.55 + 0.45 * s_dist);
  } else if (layer_f < 1.5) {
    c = c * 0.56;
  }
  return c;
}

// Pure AgX-safe arterial crimson heartbeat + cohesive spectral pulses along root trunks.
fn eldritch_pulse(s_dist: f32, ang: f32, t: f32, speed: f32, glow: f32) -> vec4<f32> {
  let sector = floor((ang + PI) / TAU * 11.0);
  let ph = hash21_s(vec2<f32>(sector, 3.7));
  let p_pos = fract(t * 0.34 * speed + ph);
  let d_w = s_dist - p_pos;
  let wave = exp(-d_w * d_w / 0.0040);

  let beat_phase = fract(t * 0.42 * speed - s_dist * 0.68 + 0.10 * sin(ang * 3.0));
  let beat = exp(-pow((beat_phase - 0.16) / 0.085, 2.0)) * smoothstep(0.68, 0.02, s_dist);

  let travel_col = region_bio_color(ang, s_dist) * 1.15;
  // Pure crimson (G=0, B=0) prevents salmon wash under AgX!
  let artery = vec3<f32>(1.45, 0.0, 0.0) * beat * 0.95 + vec3<f32>(0.48, 0.0, 0.0) * smoothstep(0.28, 0.0, s_dist) * 0.72;
  let stain = clamp(beat * 0.90 + smoothstep(0.26, 0.0, s_dist) * 0.62, 0.0, 0.95);
  return vec4<f32>((travel_col * wave * 0.85 + artery) * glow, stain);
}

// =========================================================================
// PASS 1A: Seamless 3D Sculpted Ossuary-Coral Branches
// =========================================================================
struct BrOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) seg_info: vec4<f32>, // r0, r1, seg_len, z_val
  @location(3) seg_meta: vec4<f32>, // s_dist, layer, seed, pad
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
  let s_dist = in.seg_meta.x;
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
  let rad_eff = rad_base * (0.86 + 0.28 * n_low + 0.06 * (n_hi - 0.5));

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
  let n3 = normalize(vec3<f32>(cap_dir * q * 0.92 + vec2<f32>(px_n, py_n) * 0.68, nz));

  // Dramatic cathedral chiaroscuro moonlight from upper-left + cool cyan rim + amethyst bounce!
  let key_dir = normalize(vec3<f32>(-0.36, -0.54, 0.76));
  let rim_dir = normalize(vec3<f32>(0.74, 0.16, 0.36));
  let fill_dir = normalize(vec3<f32>(-0.60, 0.70, 0.34));
  let ndl = max(dot(n3, key_dir), 0.0);
  let rim_t = pow(1.0 - max(n3.z, 0.0), 2.0) * max(dot(n3, rim_dir), 0.12);
  let fill_v = pow(max(dot(n3, fill_dir), 0.0), 1.8);

  let center_vein = exp(-pow(q / 0.25, 2.0)) * smoothstep(0.62, 0.04, s_dist) * smoothstep(0.5, 1.5, layer_f);
  let pore_ao = 0.58 + 0.46 * smoothstep(0.20, 0.82, n_hi);
  let side_q = clamp(abs(ay) / max(rad_eff, 1e-5), 0.0, 1.0);
  let bevel = (0.48 + 0.52 * smoothstep(1.0, 0.42, side_q)) * (0.76 + 0.24 * n_low);

  let elev = clamp(1.0 - z_val + nz * 0.16, 0.08, 1.0);
  var alb = gothic_albedo(s_dist, layer_f, elev, ang, wp);
  let pulse = eldritch_pulse(s_dist, ang, t, speed, glow);
  // Stain root bone strictly deep crimson-black so arteries NEVER turn salmon-pink!
  let artery_mask = clamp(center_vein * 0.98 + pulse.w * 0.44 * (0.4 + 0.6 * n_low), 0.0, 1.0);
  alb = mix(alb, vec3<f32>(0.26, 0.0, 0.0), artery_mask * 0.82);

  let lit_scale = select(select(0.38, 0.92, layer_f > 0.5), 1.82, layer_f > 1.5);
  let spec = pow(max(dot(reflect(-key_dir, n3), vec3<f32>(0.0, 0.0, 1.0)), 0.0), 26.0) * 0.48;
  var col = alb * (0.06 + 1.08 * pow(ndl, 1.32)) * pore_ao * bevel * lit_scale;
  col = col + region_bio_color(ang, s_dist) * rim_t * 0.68 * smoothstep(0.05, 0.9, s_dist + 0.18);
  col = col + vec3<f32>(0.24, 0.04, 0.48) * fill_v * 0.36 * smoothstep(0.5, 1.5, layer_f);
  col = col + vec3<f32>(1.65, 1.78, 1.98) * spec * select(0.15, 0.88, layer_f > 1.0);
  col = col + pulse.rgb * (center_vein * 0.96 + 0.24 * (1.0 - side_q)) * select(0.32, 0.98, layer_f > 1.0);
  col = col * glow;

  return vec4<f32>(col, elev);
}

// =========================================================================
// PASS 1B: Ultra-Fine Organic Coral-Lichen Micro-Florets (eroded cauliflower lace!)
// =========================================================================
struct FlOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_p: vec2<f32>,
  @location(1) world_p: vec2<f32>,
  @location(2) info: vec4<f32>, // rad, z, s_dist, seed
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
  let s_dist = in.info.z;
  let seed = in.info.w;
  let kind = in.kind_hue.x;
  let wp = in.world_p;

  // Smooth world-space fBM eroded coral domes (NO boxy sin(4*a) flower pebbles!).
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
  let bio_col = region_bio_color(ang, s_dist);

  var alb = gothic_albedo(s_dist, select(2.0, 1.0, kind > 0.5), elev, ang, wp);
  if (kind < 0.5) {
    // High-contrast moonlit alabaster lichen lace resting over bruised indigo-teal cavities!
    let crown_lit = mix(vec3<f32>(0.04, 0.10, 0.20), vec3<f32>(1.10, 1.15, 1.24), smoothstep(0.20, 0.82, ndl * sub_ao + 0.10));
    alb = mix(alb, crown_lit, 0.68 + 0.22 * smoothstep(0.30, 0.90, s_dist));
    alb = mix(alb, bio_col, smoothstep(0.65, 1.0, s_dist) * 0.28);
  } else {
    alb = mix(vec3<f32>(0.08, 0.015, 0.02), vec3<f32>(0.36, 0.28, 0.20), smoothstep(0.18, 0.85, ndl));
  }

  let peak = pow(max(ndl, 0.0), 1.45) * smoothstep(0.28, 0.88, n_b) * select(2.85, 0.95, kind > 0.5);
  var col = alb * (0.05 + 0.95 * ndl + 0.58 * peak) * sub_ao;
  col = col + bio_col * rim * 0.72 * smoothstep(0.28, 0.96, s_dist);

  let pulse_tip = pow(max(0.0, sin(t * 1.6 * speed + seed * TAU * 2.0 + s_dist * 4.5)), 9.0) * smoothstep(0.55, 0.96, s_dist);
  col = col + bio_col * pulse_tip * 0.52;

  col = col * (0.30 + 0.70 * smoothstep(1.0, 0.60, q)) * glow;
  return vec4<f32>(col, elev);
}

// =========================================================================
// PASS 1C: Glass-Contained Cohesive Eldritch Rhizomorph Veins & Cryo-Spores
// =========================================================================
@fragment
fn fs_web(in: BrOut) -> @location(0) vec4<f32> {
  let wp = in.world_p;
  let wr = length(wp);
  // Strictly contain all creeping veins behind the outer r = 0.946 astrolabe crystal bezel!
  let bezel_clip = smoothstep(0.944, 0.908, wr);
  if (bezel_clip < 0.005) {
    return vec4<f32>(0.0);
  }
  let r0 = in.seg_info.x;
  let r1 = in.seg_info.y;
  let seg_len = in.seg_info.z;
  let s_dist = in.seg_meta.x;
  let layer_f = in.seg_meta.y;
  let seed = in.seg_meta.z;
  let pad = in.seg_meta.w;

  let ax = in.local_uv.x * seg_len;
  let ay = in.local_uv.y * pad;
  let clamped_x = clamp(ax, 0.0, seg_len);
  let rad = mix(r0, r1, clamped_x / max(seg_len, 1e-5));
  let dx = ax - clamped_x;
  let dist = sqrt(dx * dx + ay * ay);
  let core = smoothstep(rad * 1.35, rad * 0.12, dist);
  let halo = exp(-dist * dist / max(rad * rad * 10.0, 1e-6)) * 0.30;
  let alpha = (core + halo) * bezel_clip;
  if (alpha < 0.008) {
    return vec4<f32>(0.0);
  }
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let ang = atan2(wp.y, wp.x);

  // Cohesive spatial alchemy: spectral cyan wings, amethyst flanks, pure crimson meridian arteries!
  let pulse_v = exp(-pow((fract(t * 0.30 * speed + seed - s_dist * 0.85) - 0.5) / 0.13, 2.0));
  if (layer_f > 3.5) {
    let meridian = pow(abs(sin(ang)), 6.0); // vertical 12/6 o'clock arterial axis
    let base_c = mix(region_bio_color(ang, s_dist), vec3<f32>(1.25, 0.0, 0.0), smoothstep(0.55, 0.92, meridian) * 0.85);
    let op = (core * 0.68 + halo * 0.55) * (0.42 + 0.58 * pulse_v) * smoothstep(1.02, 0.25, s_dist) * bezel_clip;
    return vec4<f32>(base_c * op * 1.38 * glow, clamp(op * 0.72, 0.0, 0.92));
  }
  let web_c = mix(vec3<f32>(0.24, 0.52, 0.72), vec3<f32>(0.54, 0.22, 0.76), smoothstep(0.15, 0.85, sin(ang) * 0.5 + 0.5));
  let op_w = core * (0.28 + 0.34 * smoothstep(0.1, 0.75, s_dist)) * bezel_clip;
  return vec4<f32>(web_c * op_w * 1.12 * glow, op_w * 0.56);
}

@fragment
fn fs_spore(in: FlOut) -> @location(0) vec4<f32> {
  let wr = length(in.world_p);
  let bezel_clip = smoothstep(0.942, 0.895, wr);
  let r = length(in.local_p);
  if (r > 1.0 || bezel_clip < 0.005) {
    return vec4<f32>(0.0);
  }
  let t = u.u0.x;
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let seed = in.info.w;
  let s_dist = in.info.z;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let ang = atan2(in.world_p.y, in.world_p.x);
  let twinkle = 0.58 + 0.42 * sin(t * 1.8 * speed + seed * TAU * 3.0);
  let core = exp(-r * r * 8.5);
  let halo = exp(-r * r * 2.3) * 0.36;
  let col_s = region_bio_color(ang, s_dist) * 1.15;
  let a = (core + halo) * twinkle * (0.34 + 0.42 * (1.0 - s_dist)) * bezel_clip;
  return vec4<f32>(col_s * a * 1.25 * glow, a * 0.28);
}

// =========================================================================
// PASS 2: Fullscreen Cavity SSAO, Obsidian Ritual Aura, Sacred Occult Astrolabe & Oculus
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

fn angle_in_arc(ang: f32, a_min: f32, a_max: f32) -> f32 {
  return smoothstep(a_min - 0.02, a_min + 0.02, ang) * smoothstep(a_max + 0.02, a_max - 0.02, ang);
}

fn moon_glyph(p: vec2<f32>, c: vec2<f32>, rad: f32, phase: f32, px: f32) -> vec2<f32> {
  let d = length(p - c);
  let ring = aa_line(d - rad, px * 0.40, px);
  let fill_m = smoothstep(rad + px * 0.4, rad - px * 0.4, d);
  let shadow_d = length(p - (c + vec2<f32>(cos(phase) * rad * 0.92, sin(phase) * rad * 0.12)));
  let lit = fill_m * smoothstep(rad * 0.72, rad * 0.95, shadow_d);
  return vec2<f32>(lit, ring);
}

fn sd_polygon_edge(p: vec2<f32>, rad: f32, sides: f32, rot: f32) -> f32 {
  let a = atan2(p.y, p.x) + rot;
  let seg = TAU / sides;
  let h = floor(0.5 + a / seg) * seg - a;
  return abs(length(p) * cos(h) - rad * cos(seg * 0.5));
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

  var col = vec3<f32>(0.0005, 0.0005, 0.0008);
  var bloom_mask = 0.0;
  let dial_clip = smoothstep(0.968, 0.946, r);

  // Swirling spectral-violet & abyssal-teal corona strictly inside the glass bezel!
  let mist_warp = bm_curl2(p * 2.8 + vec2<f32>(t * 0.024 * speed, -t * 0.018 * speed)) * 0.045;
  let mist_n = bm_fbm4((p + mist_warp) * 4.4 + vec2<f32>(1.7, 3.1));
  let mist_n2 = bm_fbm4(p * 9.8 - mist_warp * 1.4);
  let mist_band = exp(-pow((r - 0.54) / 0.23, 2.0)) * smoothstep(0.945, 0.52, r);
  let mist_v = smoothstep(0.34, 0.86, mist_n * 0.68 + mist_n2 * 0.36) * mist_band;
  let hue_sw = smoothstep(-0.6, 0.6, -sin(ang) * 0.8 + (mist_n - 0.5) * 1.6);
  let mist_col = mix(vec3<f32>(0.036, 0.006, 0.078), vec3<f32>(0.008, 0.048, 0.088), hue_sw);
  col = col + mist_col * mist_v * glow;

  // Faint engraved sacred geometry chords inside the obsidian dial plate.
  var floor_gold = 0.0;
  var floor_silver = 0.0;
  let poly_rot = t * 0.012 * speed;
  let g_env = smoothstep(0.68, 0.72, r) * smoothstep(0.944, 0.90, r);
  floor_gold = max(floor_gold, max(aa_line(sd_polygon_edge(p, 0.875, 6.0, poly_rot), px * 0.28, px), aa_line(sd_polygon_edge(p, 0.875, 6.0, poly_rot + PI / 6.0), px * 0.28, px)) * 0.13 * g_env);
  floor_silver = max(floor_silver, aa_line(sd_polygon_edge(p, 0.944, 12.0, -poly_rot * 0.7), px * 0.25, px) * 0.10 * smoothstep(0.76, 0.84, r) * dial_clip);

  // Subtle twinkling star spores suspended in outer obsidian glass.
  let star_cell = floor(p * 40.0);
  let star_f = fract(p * 40.0) - vec2<f32>(0.5);
  let srnd = bm_hash21(star_cell);
  if (srnd > 0.87 && r > 0.36 && r < 0.92) {
    let sd = length(star_f - (bm_hash22(star_cell) - vec2<f32>(0.5)) * 0.65);
    let sp = exp(-sd * sd * 46.0) * smoothstep(0.92, 0.44, r) * (0.35 + 0.65 * sin(t * 1.5 * speed + srnd * 31.0));
    col = col + region_bio_color(ang, 0.75) * sp * 0.42 * glow;
  }
  col = col + vec3<f32>(0.58, 0.38, 0.14) * floor_gold * dial_b + vec3<f32>(0.52, 0.56, 0.68) * floor_silver * dial_b;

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
  let is_crimson_hot = smoothstep(0.45, 1.15, reef_rgb.r - max(reef_rgb.g, reef_rgb.b));
  bloom_mask = max(bloom_mask, max(smoothstep(0.80, 2.0, max_r) * 0.85, is_crimson_hot * 0.92));

  // Unfathomably deep obsidian central ritual well (pure glass black core + haunting crimson ember rim!).
  let ap_wob = 0.011 * sin(ang * 4.0 + 0.5) + 0.007 * cos(ang * 7.0 - 1.2) + 0.005 * sin(ang * 11.0 + 2.0);
  let ap_r = 0.160 + ap_wob;
  let ap_mask = smoothstep(ap_r - 0.010, ap_r + 0.024, r);
  col = col * ap_mask;
  // Crisp deep crimson-obsidian eclipse edge kissing the inner ossuary collar.
  let rim_e = exp(-pow((r - (ap_r + 0.005)) / 0.0085, 2.0));
  let rim_hue = mix(vec3<f32>(0.48, 0.0, 0.0), vec3<f32>(0.02, 0.28, 0.42), smoothstep(-0.1, 0.9, sin(ang * 2.0 - t * 0.45 * speed)));
  col = col + rim_hue * rim_e * 0.72 * glow * ap_mask;
  bloom_mask = max(bloom_mask, rim_e * 0.48);

  // =========================================================================
  // Precision Gothic-Occult Astronomical Dial Bezel
  // =========================================================================
  var ink_w = 0.0;
  var ink_gold = 0.0;
  var ink_crimson = 0.0;
  var ink_violet = 0.0;

  let rot_cw = (ang + PI + t * 0.020 * speed) / TAU;
  let rot_ccw = (ang + PI - t * 0.014 * speed) / TAU;
  // Specular glint sweeping silently around the antique gold outer rim!
  let rim_glint = 0.72 + 0.55 * pow(max(0.0, cos(ang - t * 0.35 * speed + 0.7)), 6.0);

  let r_out = 0.946;
  ink_w = max(ink_w, aa_line(r - r_out, px * 0.52, px) * (0.48 + 0.34 * step(0.14, fract(rot_cw * 4.0 + 0.08))));
  ink_gold = max(ink_gold, aa_line(r - 0.922, px * 0.36, px) * 0.34 * rim_glint * angle_in_arc(ang, -2.55, 2.55));
  ink_w = max(ink_w, aa_line(r - 0.876, px * 0.40, px) * 0.36);
  ink_gold = max(ink_gold, aa_line(r - 0.822, px * 0.34, px) * 0.28 * rim_glint);
  ink_w = max(ink_w, aa_line(r - 0.774, px * 0.36, px) * 0.28);
  ink_violet = max(ink_violet, aa_line(r - 0.722, px * 0.32, px) * 0.34);

  let ticks_fine = bm_aa_box_periodic(rot_cw * 240.0, 240.0 * px / max(r * TAU, 0.2), 0.14) * smoothstep(0.016, 0.002, abs(r - 0.898));
  let ticks_mid = bm_aa_box_periodic(rot_ccw * 120.0, 120.0 * px / max(r * TAU, 0.2), 0.10) * smoothstep(0.024, 0.003, abs(r - 0.798));
  let ticks_maj = bm_aa_box_periodic(rot_cw * 36.0, 36.0 * px / max(r * TAU, 0.2), 0.03) * smoothstep(0.038, 0.004, abs(r - 0.849));
  ink_w = max(ink_w, ticks_fine * 0.30);
  ink_gold = max(ink_gold, max(ticks_mid * 0.34, ticks_maj * 0.54) * rim_glint);

  // LEFT QUADRANT: Polar ephemeris graticule + glowing scatter stars.
  let q_left = angle_in_arc(abs(ang), 2.40, 3.15);
  if (q_left > 0.001 && r > 0.58 && r < 0.87) {
    let sub_r = bm_aa_box_periodic(r * 28.0, 28.0 * px * 0.65, 0.06) * 0.16;
    let sub_a = bm_aa_box_periodic((ang + PI) * (36.0 / TAU), 36.0 * px / max(r * TAU, 0.25), 0.05) * 0.16;
    ink_w = max(ink_w, max(sub_r, sub_a) * q_left);
    let pc_id = vec2<f32>(floor(r * 36.0), floor((ang + PI) * 44.0 / TAU * 6.0));
    let prnd = bm_hash21(pc_id + vec2<f32>(11.3, 4.7));
    if (prnd > 0.85) {
      let cell_c = vec2<f32>((pc_id.x + 0.5) / 36.0, ((pc_id.y + 0.5) / (44.0 * 6.0)) * TAU - PI);
      let d_arc = abs(r - cell_c.x);
      let d_ang = abs(sin((ang - cell_c.y) * 0.5)) * r * 2.0;
      ink_violet = max(ink_violet, exp(-(d_arc * d_arc + d_ang * d_ang) / (px * px * 2.2)) * 0.72 * q_left);
    }
  }

  // LOWER-LEFT ARC: Antique tarnished-gold liturgical harmonic staff plot.
  let q_ll = angle_in_arc(ang, 1.82, 2.52);
  if (q_ll > 0.001 && r > 0.68 && r < 0.91) {
    let staff = bm_aa_box_periodic((r - 0.70) * 34.0, 34.0 * px * 0.65, 0.065) * smoothstep(0.695, 0.705, r) * smoothstep(0.855, 0.845, r);
    let bar_m = bm_aa_box_periodic((ang + t * 0.015 * speed) * (48.0 / TAU), 48.0 * px / max(r * TAU, 0.3), 0.05) * step(0.35, bm_hash21(vec2<f32>(floor(ang * 48.0 / TAU), 7.0)));
    let wave_r = 0.775 + 0.042 * sin(ang * 19.0 - t * 0.35 * speed) + 0.020 * cos(ang * 43.0);
    let wave_r2 = 0.762 + 0.028 * cos(ang * 29.0 + 0.9) * sin(ang * 7.0);
    let wave_line = max(aa_line(r - wave_r, px * 0.58, px), aa_line(r - wave_r2, px * 0.42, px) * 0.62);
    ink_gold = max(ink_gold, (staff * 0.34 + bar_m * 0.28 * smoothstep(0.69, 0.71, r) * smoothstep(0.86, 0.84, r) + wave_line * 0.74) * q_ll);
    let seg_id = floor(ang * 72.0 / TAU);
    let seg_h = bm_hash21(vec2<f32>(seg_id, 19.1));
    let bar_band = smoothstep(0.858, 0.862, r) * smoothstep(0.862 + seg_h * 0.032, 0.858 + seg_h * 0.032, r);
    let bar_slot = bm_aa_box_periodic(ang * 72.0 / TAU, 72.0 * px / max(r * TAU, 0.3), 0.40);
    ink_gold = max(ink_gold, bar_band * bar_slot * 0.46 * q_ll);
  }

  // LOWER-RIGHT ARC: Razor-sharp cold-silver & spectral-violet celestial ephemeris plot.
  let q_lr = angle_in_arc(ang, 0.14, 1.24);
  if (q_lr > 0.001 && r > 0.68 && r < 0.91) {
    let grid_r = bm_aa_box_periodic((r - 0.69) * 32.0, 32.0 * px * 0.65, 0.065) * smoothstep(0.685, 0.695, r) * smoothstep(0.875, 0.865, r);
    let grid_a = bm_aa_box_periodic(ang * (60.0 / TAU), 60.0 * px / max(r * TAU, 0.3), 0.05) * smoothstep(0.685, 0.695, r) * smoothstep(0.875, 0.865, r);
    let g1_r = 0.768 + 0.036 * sin(ang * 23.0 + t * 0.25 * speed) + 0.022 * sin(ang * 53.0 - 1.3);
    let g2_r = 0.808 + 0.026 * cos(ang * 31.0 - t * 0.20 * speed) * sin(ang * 11.0);
    let g_line1 = aa_line(r - g1_r, px * 0.56, px);
    let g_line2 = aa_line(r - g2_r, px * 0.44, px);
    let node_slot = bm_aa_box_periodic(ang * 42.0 / TAU, 42.0 * px / max(r * TAU, 0.3), 0.12);
    let nodes = node_slot * exp(-pow((r - g1_r) / (px * 2.0), 2.0));
    ink_w = max(ink_w, (grid_r * 0.22 + grid_a * 0.18 + g_line1 * 0.62 + nodes * 0.88) * q_lr);
    ink_violet = max(ink_violet, g_line2 * 0.68 * q_lr);
  }

  // 6 Symmetrical Lunar Phase Glyphs flanking 12 o'clock + Crowned Zenith Blood-Moon Eclipse at r=0.772!
  let m_angles = array<f32, 6>(-2.54, -2.18, -1.84, -1.30, -0.96, -0.60);
  let m_phases = array<f32, 6>(0.32, 0.90, 1.38, 1.76, 2.24, 2.82);
  for (var mi = 0; mi < 6; mi = mi + 1) {
    let ma = m_angles[mi];
    let mc = vec2<f32>(cos(ma), sin(ma)) * 0.848;
    let mg = moon_glyph(p, mc, 0.016, m_phases[mi] + sin(t * 0.15 * speed) * 0.12, px);
    ink_gold = max(ink_gold, mg.x * 0.68 + mg.y * 0.56);
  }
  // Zenith total blood-moon eclipse cleanly positioned below the North dagger (ZERO collision!).
  let zc = vec2<f32>(0.0, -0.774);
  let zd = length(p - zc);
  if (zd < 0.065) {
    let corona_e = exp(-pow((zd - 0.025) / 0.006, 2.0));
    let eclipse_disc = smoothstep(0.026, 0.022, zd);
    col = mix(col, vec3<f32>(0.0005, 0.0005, 0.0008), eclipse_disc);
    ink_crimson = max(ink_crimson, corona_e * 1.15);
    ink_gold = max(ink_gold, aa_line(zd - 0.036, px * 0.34, px) * 0.52);
  }

  // Crisp engraved planetary micro-seals in the upper-right quadrant (replacing soft blobs!).
  let seals = array<vec3<f32>, 2>(
    vec3<f32>(0.68, -0.26, 0.048),
    vec3<f32>(0.58, -0.45, 0.036)
  );
  for (var si = 0; si < 2; si = si + 1) {
    let sl = seals[si];
    let sd = length(p - sl.xy);
    if (sd < sl.z + 0.02) {
      ink_gold = max(ink_gold, max(aa_line(sd - sl.z, px * 0.32, px) * 0.42, aa_line(sd - sl.z * 0.52, px * 0.28, px) * 0.28));
      ink_w = max(ink_w, smoothstep(0.0055, 0.0022, sd) * 0.85);
      let pa = t * (0.45 - f32(si) * 0.18) * speed + f32(si) * 1.9;
      let opd = length(p - (sl.xy + vec2<f32>(cos(pa), sin(pa)) * sl.z * 0.52));
      ink_violet = max(ink_violet, exp(-opd * opd / 0.00003) * 0.95);
    }
  }

  // Razor-sharp Cardinal Compass Daggers & Faceted Blood-Ruby Pips (N/E/S/W).
  for (var ci = 0; ci < 4; ci = ci + 1) {
    let ca = f32(ci) * PI * 0.5;
    let dir = vec2<f32>(cos(ca), sin(ca));
    let perp = vec2<f32>(-dir.y, dir.x);
    let dp = p - dir * 0.946;
    let u_ax = dot(dp, dir);
    let v_ax = abs(dot(dp, perp));
    let diam = abs(u_ax) * 1.45 + v_ax * 2.25;
    ink_crimson = max(ink_crimson, smoothstep(0.022, 0.010, diam) * 1.32);
    ink_gold = max(ink_gold, aa_line(diam - 0.025, px * 0.38, px) * 0.88);
    if (u_ax < 0.0 && u_ax > -0.072) {
      let w_nd = mix(0.006, 0.0, clamp(-u_ax / 0.072, 0.0, 1.0));
      ink_gold = max(ink_gold, smoothstep(w_nd + px, max(0.0, w_nd - px * 0.5), v_ax) * 0.74);
    }
  }

  let sweep_ang = t * 0.18 * speed - PI * 0.5;
  let d_sw = abs(sin((ang - sweep_ang) * 0.5));
  ink_crimson = max(ink_crimson, exp(-pow(d_sw / 0.0016, 2.0)) * smoothstep(0.876, 0.884, r) * smoothstep(0.950, 0.942, r) * 1.15);

  col = col + vec3<f32>(0.76, 0.82, 0.92) * ink_w * dial_b * 0.92;
  col = col + vec3<f32>(0.78, 0.48, 0.16) * ink_gold * dial_b * 1.14;
  col = col + vec3<f32>(0.44, 0.16, 0.90) * ink_violet * dial_b * 1.05;
  col = col + vec3<f32>(1.55, 0.0, 0.0) * ink_crimson * dial_b * 1.25;
  bloom_mask = max(bloom_mask, max(ink_crimson * 0.95, ink_violet * 0.32));

  // =========================================================================
  // Nested Lower Oculus / Gothic Rose-Window Rosette Sub-Dial (6 o'clock)
  // (Crisp dark moat isolates pure blood-ruby heart from eclipse ring -> ZERO pink wash!)
  // =========================================================================
  let sp = p - vec2<f32>(0.032, 0.562);
  let sr = length(sp);
  let sang = atan2(sp.y, sp.x);
  if (sr < 0.215) {
    let dish = smoothstep(0.176, 0.132, sr);
    col = mix(col, vec3<f32>(0.0008, 0.0007, 0.0016), dish * 0.94);

    var sub_s = 0.0;
    var sub_g = 0.0;
    let ring_rs = array<f32, 6>(0.170, 0.140, 0.112, 0.084, 0.056, 0.036);
    for (var ri = 0; ri < 6; ri = ri + 1) {
      let line_r = aa_line(sr - ring_rs[ri], px * 0.38, px) * (0.38 + 0.34 * f32(ri == 0 || ri == 3));
      if (ri % 2 == 0) {
        sub_g = max(sub_g, line_r);
      } else {
        sub_s = max(sub_s, line_r);
      }
    }

    let k_n = 16.0;
    let la1 = abs(sin((sang + t * 0.105 * speed) * (k_n * 0.5) + sr * 24.0));
    let la2 = abs(sin((sang - t * 0.125 * speed) * (k_n * 0.5) - sr * 24.0));
    let web1 = aa_line(la1, 0.038, px * 14.0) * smoothstep(0.170, 0.148, sr) * smoothstep(0.034, 0.048, sr);
    let web2 = aa_line(la2, 0.038, px * 14.0) * smoothstep(0.162, 0.140, sr) * smoothstep(0.036, 0.050, sr);
    let spokes = bm_aa_box_periodic((sang + PI + t * 0.03 * speed) * (16.0 / TAU), 16.0 * px / max(sr * TAU, 0.08), 0.06) * smoothstep(0.170, 0.155, sr) * smoothstep(0.036, 0.048, sr);
    let nodes_r = smoothstep(0.072, 0.01, la1) * smoothstep(0.072, 0.01, la2) * smoothstep(0.165, 0.042, sr);
    sub_s = max(sub_s, max(web1 * 0.62, max(spokes * 0.30, nodes_r * 0.90)));
    sub_g = max(sub_g, web2 * 0.58);

    let d_sub_h = sd_polygon_edge(sp, 0.138, 6.0, -t * 0.055 * speed);
    sub_g = max(sub_g, aa_line(d_sub_h, px * 0.30, px) * 0.44 * smoothstep(0.145, 0.125, sr));

    let orb1_a = t * 0.65 * speed;
    let orb2_a = -t * 0.45 * speed + 2.1;
    let orb1 = exp(-pow(length(sp - vec2<f32>(cos(orb1_a), sin(orb1_a)) * 0.112) / 0.006, 2.0));
    let orb2 = exp(-pow(length(sp - vec2<f32>(cos(orb2_a), sin(orb2_a)) * 0.140) / 0.0052, 2.0));

    let sub_ticks = bm_aa_box_periodic((sang + PI - t * 0.04 * speed) * (72.0 / TAU), 72.0 * px / max(sr * TAU, 0.2), 0.10) * smoothstep(0.013, 0.002, abs(sr - 0.180));
    sub_s = max(sub_s, sub_ticks * 0.40);

    // Pure obsidian moat isolates pure blood-ruby heart (ZERO G/B -> fiery ruby, zero pink!)
    let heart_beat = 0.88 + 0.45 * pow(max(0.0, sin(t * 2.4 * speed)), 4.0);
    let moat = smoothstep(0.036, 0.024, sr);
    col = mix(col, vec3<f32>(0.0005, 0.0005, 0.0008), moat);
    let sub_gem = exp(-pow(sr / 0.0135, 2.0));
    let sub_eclipse = exp(-pow((sr - 0.036) / 0.0032, 2.0));

    col = col + vec3<f32>(0.78, 0.84, 0.94) * sub_s * dial_b * 1.12;
    col = col + vec3<f32>(0.78, 0.48, 0.16) * sub_g * dial_b * 1.12;
    col = col + vec3<f32>(0.08, 0.90, 1.32) * orb1 * dial_b * 1.32;
    col = col + vec3<f32>(0.68, 0.14, 1.25) * orb2 * dial_b * 1.28;
    col = col + vec3<f32>(0.08, 0.72, 1.10) * sub_eclipse * 0.85 * dial_b;
    col = col + vec3<f32>(2.65, 0.0, 0.0) * sub_gem * heart_beat * dial_b;
    bloom_mask = max(bloom_mask, max(max(sub_gem * 1.0, sub_eclipse * 0.65), max(orb1, orb2) * 0.80));
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_mask, 0.0, 1.0));
}
