// SPDX-License-Identifier: MIT
// Study 16 — Reliquary of the Bleeding Hour (Gothic Wrought-Iron Blood Hourglass).
// 3-pass WebGPU HDR: (1) velvet obsidian void + curl incense smoke + rear 3D cage + dark-clotted blood-ember mounds,
// (2) 14,336 PCG-hashed instanced garnet crystal grains / gravity-stretched pour stream / delicate ruby shards,
// (3) razor smoked-obsidian glass refraction + slender crescent optics + monumental 3D wrought-iron cathedral SDF.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var inner_tex: texture_2d<f32>;
@group(0) @binding(2) var inner_samp: sampler;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct GrainOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) luv: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) info: vec4<f32>, // bloom_a, shape_kind, seed, softness
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn hg_time() -> f32 {
  let k = select(1.0, clamp(u.u1.x, 0.25, 2.0), u.u1.x > 0.05);
  return u.u0.x * k;
}

fn hg_world(uv: vec2<f32>) -> vec2<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return (uv - vec2<f32>(0.5)) * vec2<f32>(res.x / res.y, 1.0) * 2.0;
}

// Deterministic PCG 32-bit integer hash — zero sin() periodicity at high instance counts.
fn hg_pcg(v_in: u32) -> u32 {
  var state = v_in * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

fn hg_rand(seed: u32) -> f32 {
  return f32(hg_pcg(seed)) * (1.0 / 4294967296.0);
}

fn hg_hash31(p: vec3<f32>) -> f32 {
  let q = fract(p * 0.1031);
  let r = q + dot(q, q.yzx + 33.33);
  return fract((r.x + r.y) * r.z);
}

fn hg_vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  let n000 = hg_hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hg_hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hg_hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hg_hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hg_hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hg_hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hg_hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hg_hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let x00 = mix(n000, n100, sm.x);
  let x10 = mix(n010, n110, sm.x);
  let x01 = mix(n001, n101, sm.x);
  let x11 = mix(n011, n111, sm.x);
  return mix(mix(x00, x10, sm.y), mix(x01, x11, sm.y), sm.z);
}

fn hg_fbm3(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * hg_vnoise3(p);
    p = p * 2.07 + vec3<f32>(11.3, 5.7, 17.1);
    amp = amp * 0.5;
  }
  return acc;
}

fn hg_fbm5(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.52;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 5; i = i + 1) {
    acc = acc + amp * bm_vnoise(p);
    p = rot * p * 2.03 + vec2<f32>(9.4, -14.2);
    amp = amp * 0.5;
  }
  return acc;
}

fn hg_smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn hg_smax(a: f32, b: f32, k: f32) -> f32 {
  return -hg_smin(-a, -b, k);
}

fn hg_rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn hg_sd_capsule(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, r0: f32, r1: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  let r = mix(r0, r1, h);
  return length(pa - ba * h) - r;
}

fn hg_sd_torus(p: vec3<f32>, major_r: f32, minor_r: f32) -> f32 {
  let q = vec2<f32>(length(p.xz) - major_r, p.y);
  return length(q) - minor_r;
}

// Hand-blown gothic hourglass glass outer radius profile (wy in [-0.665, +0.665]).
fn bulb_radius(wy: f32) -> f32 {
  let ay = abs(wy);
  if (ay > 0.665) { return 0.0; }
  let u_norm = clamp(ay / 0.648, 0.0, 1.0);
  let is_lo = smoothstep(-0.08, 0.08, wy);
  let waist = 0.022;
  let amp = mix(0.258, 0.286, is_lo);
  let shape_u = pow(max(sin(u_norm * 3.14159265 * 0.96), 0.0), 0.78) * (0.46 + 0.58 * smoothstep(0.0, 0.52, u_norm));
  let bell_l = pow(max(sin(clamp(u_norm * 0.985, 0.0, 1.0) * 3.14159265), 0.0), 0.72) * (0.35 + 0.72 * smoothstep(0.04, 0.62, u_norm));
  let neck_blend = smoothstep(0.0, 0.22, u_norm);
  let body = mix(shape_u, bell_l, is_lo);
  let d_lip = max(u_norm - 0.62, 0.0) / 0.39;
  let dome_lip = sqrt(max(1.0 - d_lip * d_lip, 0.0));
  var r = waist + amp * body * neck_blend;
  let seat_cut = smoothstep(0.57, 0.655, ay);
  r = mix(r, min(r, 0.215 * dome_lip + 0.14), seat_cut * 0.35);
  return max(r, waist);
}

fn bulb_dr_dy(wy: f32) -> f32 {
  let e = 0.0025;
  return (bulb_radius(wy + e) - bulb_radius(wy - e)) / (2.0 * e);
}

fn bulb_sd(wp: vec2<f32>) -> f32 {
  if (abs(wp.y) > 0.665) {
    let dx = max(abs(wp.x) - 0.18, 0.0);
    let dy = abs(wp.y) - 0.665;
    return length(vec2<f32>(dx, dy));
  }
  let r = bulb_radius(wp.y);
  let dr = bulb_dr_dy(wp.y);
  return (abs(wp.x) - r) / sqrt(1.0 + dr * dr);
}

// Sculpted upper draining crater bed (raised rugged heaps sloping into central vortex throat).
fn upper_sand_top(wx: f32, t: f32) -> f32 {
  let ax = abs(wx);
  let drain = 0.005 * sin(t * 0.58);
  let funnel = 0.195 * exp(-ax * ax * 76.0);
  let dune = 0.022 * sin(wx * 18.0 + 0.4 + t * 0.24)
           + 0.024 * (hg_fbm5(vec2<f32>(wx * 13.0 + 2.1, t * 0.12)) - 0.48);
  let rim_rise = -0.056 * smoothstep(0.06, 0.24, ax);
  return -0.252 + drain + funnel + dune + rim_rise;
}

// Monumental steep lower blood-sand pyramid (apex higher at ~+0.405 so dark cone mass grounds the bulb!).
fn lower_sand_top(wx: f32, t: f32) -> f32 {
  let ax = abs(wx);
  let breath = 0.004 * sin(t * 0.68 + 0.7);
  let apex_y = 0.412 - breath;
  let slope = 0.74 * pow(max(ax, 0.0), 1.02) + 0.018 * exp(-ax * ax * 145.0);
  let ridge = 0.028 * (hg_fbm5(vec2<f32>(wx * 15.0 + 1.4, 2.3 + t * 0.045)) - 0.45);
  let asym = 0.022 * sin(wx * 8.2 + 1.1) - 0.016 * exp(-pow((wx + 0.07) * 14.0, 2.0));
  return min(apex_y + slope + ridge + asym, 0.665);
}

// Strict zero-G/B blood-crimson HDR palette for velvet arterial red under AgX Punchy.
fn blood_col(intensity: f32, heat: f32) -> vec3<f32> {
  let g = max(heat - 0.82, 0.0) * 0.09 * intensity;
  let b = max(heat - 0.92, 0.0) * 0.035 * intensity;
  return vec3<f32>(intensity, g, b);
}

// Curl-warped silky incense smoke with delicate filament ridges (dark gaps preserve velvet obsidian voids!).
fn smoke_field(wp: vec2<f32>, t: f32, scale: f32, drift: vec2<f32>) -> f32 {
  let p = wp * scale + drift * t;
  let w = bm_curl2(p * 0.62 + vec2<f32>(0.0, t * 0.048));
  let q = p + w * 0.56;
  let n1 = hg_fbm5(q);
  let n2 = hg_fbm5(q * 2.15 - w * 0.42 + vec2<f32>(4.2, -t * 0.09));
  let soft = smoothstep(0.42, 0.88, n1 * 0.60 + n2 * 0.42);
  let ridge = 1.0 - abs(n2 * 2.0 - 1.0);
  return soft * (0.42 + 0.78 * pow(clamp(ridge, 0.0, 1.0), 2.1));
}

// Cathedral waisted S-profile centerline for hero twisted wrought-iron side pillars.
fn pillar_x(wy: f32) -> f32 {
  let ay = abs(wy);
  let base = 0.362;
  let belly = 0.052 * sin(clamp(ay / 0.69, 0.0, 1.0) * 3.14159265) * smoothstep(0.08, 0.34, ay);
  let waist_cinch = -0.024 * exp(-ay * ay * 28.0);
  let flared_cap = 0.032 * smoothstep(0.54, 0.70, ay);
  return base + belly + waist_cinch + flared_cap;
}

// =========================================================================
// PASS 1: Obsidian void, silky incense smoke, inner vapor & dark-clotted blood-sand beds
// =========================================================================
@fragment
fn fs_back(in: VsOut) -> @location(0) vec4<f32> {
  let t = hg_time();
  let wp = hg_world(in.uv);
  let ax = abs(wp.x);
  let ay = abs(wp.y);

  // Glass-pure velvet obsidian void (zero bloom alpha).
  var col = vec3<f32>(0.0003, 0.0003, 0.00045);
  var bloom_a = 0.0;

  // --- Subtle haunted soot wisps hugging strictly near waist & lower dagger; outer void stays pure obsidian! ---
  let r_frame = length(vec2<f32>(wp.x * 1.15, wp.y * 0.78));
  let outer_env = exp(-pow(max(r_frame - 0.16, 0.0) * 3.8, 1.8));
  let drift_main = smoke_field(wp + vec2<f32>(0.0, 0.05 * sin(t * 0.14)), t, 2.75, vec2<f32>(0.025, -0.095));
  let drift_wisp = smoke_field(wp * 1.9 + vec2<f32>(3.1, -1.7), t, 3.4, vec2<f32>(-0.042, -0.14));
  let plume_l = exp(-pow(length((wp - vec2<f32>(-0.34, 0.24)) * vec2<f32>(3.8, 2.9)), 1.65));
  let plume_r = exp(-pow(length((wp - vec2<f32>(0.36, -0.04)) * vec2<f32>(3.7, 2.7)), 1.65));
  let plume_w = exp(-pow(length((wp - vec2<f32>(0.0, 0.02)) * vec2<f32>(3.4, 4.0)), 1.8));
  let plume_b = exp(-pow(length((wp - vec2<f32>(0.0, 0.78)) * vec2<f32>(3.4, 3.6)), 1.6));
  let plume_t = exp(-pow(length((wp - vec2<f32>(0.0, -0.78)) * vec2<f32>(3.8, 4.5)), 1.65));
  let soot = drift_main * (0.10 * outer_env + 0.56 * plume_l + 0.52 * plume_r + 0.36 * plume_w + 0.34 * plume_b + 0.18 * plume_t)
           + drift_wisp * 0.16 * outer_env;
  col = col + vec3<f32>(0.024, 0.023, 0.027) * soot;
  let blood_haze_out = (plume_b * 0.90 + plume_t * 0.36) * (drift_main * 0.78 + drift_wisp * 0.42);
  col = col + blood_col(0.068 * blood_haze_out, 0.0);

  // Subtle dark recessed back-arc cornice rings peeking faintly behind glass.
  let arc_x = clamp(ax / 0.40, 0.0, 1.0);
  let top_arc_y = -0.688 - 0.064 * sqrt(max(1.0 - arc_x * arc_x, 0.0));
  let bot_arc_y = 0.688 - 0.058 * sqrt(max(1.0 - arc_x * arc_x, 0.0));
  if (ax < 0.40) {
    let rear_top = (1.0 - smoothstep(0.014, 0.036, abs(wp.y - top_arc_y))) * smoothstep(0.40, 0.20, ax);
    let rear_bot = (1.0 - smoothstep(0.014, 0.036, abs(wp.y - bot_arc_y))) * smoothstep(0.40, 0.20, ax);
    col = mix(col, vec3<f32>(0.007, 0.007, 0.009), rear_top * 0.85);
    col = mix(col, vec3<f32>(0.014, 0.002, 0.003), rear_bot * 0.85);
  }

  // --- Smoked-obsidian blown glass interior ---
  let sd_b = bulb_sd(wp);
  if (sd_b < 0.012) {
    let br = max(bulb_radius(wp.y), 0.022);
    let nx = clamp(wp.x / br, -1.0, 1.0);
    let nz = sqrt(max(1.0 - nx * nx, 0.0));
    let inside_cov = 1.0 - smoothstep(-0.0025, 0.004, sd_b);
    let inner_wall_r = max(br - 0.008, 0.013);
    let in_cavity = 1.0 - smoothstep(inner_wall_r - 0.005, inner_wall_r + 0.004, ax);

    let cavity_bg = vec3<f32>(0.0007, 0.0006, 0.0009);
    col = mix(col, cavity_bg, inside_cov);

    // Lush swirling inner blood-crimson & ash incense plumes filling both glass chambers!
    let s_in1 = smoke_field(wp * vec2<f32>(1.25, 1.05) + vec2<f32>(0.4, 0.0), t, 4.4, vec2<f32>(0.06, -0.22));
    let s_in2 = smoke_field(wp * vec2<f32>(1.9, 1.55) + vec2<f32>(-2.1, 1.4), t, 5.4, vec2<f32>(-0.10, -0.32));
    let s_tendril = s_in1 * 0.65 + s_in2 * 0.48;
    let s_wisps = smoothstep(0.18, 0.90, s_tendril);

    // Upper bulb: dramatic dark-ash ghost clouds high in dome + arterial crimson vapor rising from bed!
    let up_env = smoothstep(-0.63, -0.22, wp.y) * smoothstep(0.02, -0.10, wp.y) * in_cavity;
    let up_dy = max(-wp.y - 0.25, 0.0) * 5.0;
    let up_near_bed = exp(-pow(up_dy, 1.3));
    let up_left_plume = exp(-length((wp - vec2<f32>(-0.08, -0.36)) * vec2<f32>(4.4, 3.8)) * 1.35);
    let up_dome_ash = exp(-length((wp - vec2<f32>(0.02, -0.46)) * vec2<f32>(3.8, 4.0)) * 1.3) * in_cavity;
    let up_ash = (up_env * (1.0 - up_near_bed * 0.60) * s_in2 + up_dome_ash * s_in1 * 0.58) * 0.036;
    let up_red = up_env * (0.20 * up_left_plume + 0.78 * up_near_bed) * s_wisps;
    col = col + vec3<f32>(up_ash, up_ash * 0.96, up_ash * 1.06);
    col = col + blood_col(up_red * 0.54, 0.06 * up_near_bed);
    bloom_a = max(bloom_a, clamp(up_red * 0.14 * up_near_bed, 0.0, 0.28));

    // Lower bulb: billowing crimson & charcoal vapor enveloping the falling stream above the mound!
    let lo_env = smoothstep(0.02, 0.14, wp.y) * smoothstep(0.65, 0.42, wp.y) * in_cavity;
    let lo_hot = exp(-length((wp - vec2<f32>(0.0, 0.42)) * vec2<f32>(3.2, 3.8)) * 1.38);
    let lo_side_curl = exp(-length((vec2<f32>(ax, wp.y) - vec2<f32>(0.11, 0.34)) * vec2<f32>(5.4, 3.8)) * 1.30);
    let lo_red = lo_env * (0.14 + 0.88 * lo_hot + 0.38 * lo_side_curl) * s_wisps;
    let lo_ash = lo_env * (1.0 - lo_hot * 0.65) * s_in1 * 0.022;
    col = col + vec3<f32>(lo_ash, lo_ash * 0.95, lo_ash * 1.05);
    col = col + blood_col(lo_red * 0.58, 0.12 * lo_hot);
    bloom_a = max(bloom_a, clamp(lo_red * lo_hot * 0.30, 0.0, 0.42));

    // --- Upper bulb draining blood-ember crater bed (deep clotted heaps + glowing vortex rim) ---
    if (wp.y < 0.01 && wp.y > -0.36 && in_cavity > 0.001) {
      let y_top = upper_sand_top(wp.x, t);
      if (wp.y > y_top - 0.022) {
        let bed_cov = smoothstep(y_top - 0.011, y_top + 0.004, wp.y) * in_cavity;
        let depth_below = clamp((wp.y - y_top) / 0.15, 0.0, 1.0);
        let funnel_axis = exp(-ax * ax * 145.0);
        let g1 = hg_fbm5(vec2<f32>(wp.x * 52.0, wp.y * 52.0 - t * 1.1));
        let g2 = bm_vnoise(vec2<f32>(wp.x * 168.0 + 3.7, wp.y * 168.0 - t * 2.6));
        let g3 = bm_vnoise(vec2<f32>(wp.x * 305.0 - 7.1, wp.y * 305.0 - t * 4.2));
        let sparkle = pow(clamp(g1 * 0.34 + g2 * 0.44 + g3 * 0.30, 0.0, 1.0), 5.8);
        let clotted = smoothstep(0.16, 0.78, g1) * (0.55 + 0.45 * (1.0 - funnel_axis));
        let dc_y = (wp.y - y_top) * 54.0;
        let crest_rim = exp(-(dc_y * dc_y)) * (0.34 + 0.76 * g1);
        let core_drain = exp(-pow(length((wp - vec2<f32>(0.0, -0.07)) * vec2<f32>(14.0, 8.2)), 1.45));
        let base_dark = (0.014 + 0.11 * (1.0 - clotted) * (0.25 + 0.75 * nz)) * (1.0 - 0.72 * depth_below * (1.0 - funnel_axis));
        let sand_r = base_dark
                   + crest_rim * 0.85
                   + core_drain * 0.98
                   + sparkle * (2.5 + 1.8 * funnel_axis);
        let bed_col = blood_col(sand_r, 0.46 * sparkle + 0.18 * core_drain);
        col = mix(col, bed_col, bed_cov);
        bloom_a = max(bloom_a, bed_cov * clamp(crest_rim * 0.20 + core_drain * 0.38 + sparkle * 0.58, 0.0, 0.76));
      }
    }

    // --- Razor-fine crimson pouring thread through the dark waist glass ---
    let stream_sway = 0.004 * sin(wp.y * 26.0 - t * 6.0) + 0.002 * sin(wp.y * 58.0 - t * 10.5);
    let sx = abs(wp.x - stream_sway * smoothstep(-0.02, 0.22, wp.y));
    let stream_env = smoothstep(-0.15, -0.01, wp.y) * smoothstep(0.45, 0.39, wp.y);
    let accel_w = mix(0.0060, 0.0026, smoothstep(-0.04, 0.26, wp.y));
    let stream_flick = 0.62 + 0.52 * bm_vnoise(vec2<f32>(wp.y * 46.0 - t * 15.0, 1.9));
    let breakup = mix(1.0, smoothstep(0.30, 0.78, bm_vnoise(vec2<f32>(wp.y * 34.0 - t * 12.0, wp.x * 110.0))), smoothstep(0.08, 0.34, wp.y));
    let sn = sx / accel_w;
    let core_beam = exp(-(sn * sn)) * stream_env * (0.58 + 0.55 * stream_flick) * breakup;
    let sh = sx / (accel_w * 4.0);
    let halo_beam = exp(-pow(sh, 1.55)) * stream_env * 0.22;
    let waist_meniscus = exp(-pow(length((wp - vec2<f32>(0.0, 0.0)) * vec2<f32>(42.0, 22.0)), 1.65));
    let stream_r = core_beam * 1.85 + halo_beam * 0.58 + waist_meniscus * 0.34;
    col = col + blood_col(stream_r, 0.42 * core_beam);
    bloom_a = max(bloom_a, clamp(core_beam * 0.64 + waist_meniscus * 0.16, 0.0, 0.78));

    // --- Lower bulb monumental dark-clotted blood-sand pyramid with blazing crest & fissures! ---
    if (wp.y > 0.38 && wp.y < 0.665 && in_cavity > 0.001) {
      let y_lo = lower_sand_top(wp.x, t);
      if (wp.y > y_lo - 0.018) {
        let m_cov = smoothstep(y_lo - 0.009, y_lo + 0.004, wp.y) * in_cavity;
        let dy_m = wp.y - y_lo;
        let m_n1 = hg_fbm5(vec2<f32>(wp.x * 26.0 + 1.1, wp.y * 32.0 - 0.7));
        let m_n2 = bm_vnoise(vec2<f32>(wp.x * 165.0, wp.y * 165.0 + 5.2));
        let m_n3 = bm_vnoise(vec2<f32>(wp.x * 295.0 + 2.3, wp.y * 295.0 - 3.1));
        let ridge_vein = bm_voro_ridge(vec2<f32>(wp.x * 15.0, wp.y * 19.0 + 0.4), t * 0.25);
        let impact_core = exp(-pow(length((wp - vec2<f32>(0.0, 0.415)) * vec2<f32>(7.6, 11.5)), 1.38));
        // Sharp razor incandescent crest rim contrasting fiercely against deep clotted pyramid face!
        let dc_m = dy_m * 62.0;
        let crest_fire = exp(-(dc_m * dc_m)) * (0.58 + 0.66 * m_n1);
        let sparkle_m = pow(clamp(m_n1 * 0.34 + m_n2 * 0.44 + m_n3 * 0.32, 0.0, 1.0), 6.2);
        // Heavy velvety obsidian-clot shadow covering lower pyramid front face for monumental 3D volume!
        let body_shadow = smoothstep(0.008, 0.068, dy_m) * (1.0 - impact_core * 0.42);
        let floor_seam_d = (0.654 - wp.y) * 48.0;
        let floor_seam = exp(-(floor_seam_d * floor_seam_d)) * (0.14 + 0.28 * m_n1) * (0.45 + 0.55 * (1.0 - nz));
        let fissure = pow(ridge_vein, 3.8) * (0.14 + 0.95 * (1.0 - body_shadow * 0.86));
        let dark_clot = (0.006 + 0.048 * m_n1) * (0.35 + 0.65 * nz) * (1.0 - body_shadow * 0.84);
        let lo_r = dark_clot
                 + crest_fire * (1.18 + 0.90 * impact_core)
                 + impact_core * (1.28 * (1.0 - body_shadow * 0.62))
                 + fissure * 0.92
                 + floor_seam * 0.26
                 + sparkle_m * (2.2 * (1.0 - body_shadow * 0.78));
        let lo_heat = clamp(impact_core * 0.62 + crest_fire * 0.40 + fissure * 0.28 + sparkle_m * 0.62, 0.0, 1.0);
        col = mix(col, blood_col(lo_r, lo_heat), m_cov);
        bloom_a = max(bloom_a, m_cov * clamp(crest_fire * 0.46 + impact_core * 0.68 + fissure * 0.26 + sparkle_m * 0.54, 0.0, 0.86));
      }
    }
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}

// =========================================================================
// PASS 2: 14,336 PCG-hashed instanced garnet grains, pour stream & subtle ruby shards
// =========================================================================
@vertex
fn vs_grain(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> GrainOut {
  let t = hg_time();
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;

  let b0 = iid * 6u;
  let s1 = hg_rand(b0 + 1u);
  let s2 = hg_rand(b0 + 2u);
  let s3 = hg_rand(b0 + 3u);
  let s4 = hg_rand(b0 + 4u);
  let s5 = hg_rand(b0 + 5u);

  var wp = vec2<f32>(0.0);
  var sz = vec2<f32>(0.0024, 0.0024);
  var rot_ang = s3 * BM_TAU;
  var col = vec3<f32>(0.0);
  var bloom_a = 0.0;
  var shape_kind = 0.0;
  var soft = 0.35;

  if (iid < 4800u) {
    // Population 0: Fine glistening crushed garnet dust across upper crater bed & draining vortex.
    let life = fract(s1 + t * (0.042 + 0.048 * s4));
    let pull = pow(life, 1.72);
    let ang = s2 * BM_TAU + pull * 3.6 + t * (0.14 + 0.14 * s5);
    let max_x = mix(0.245, 0.012, pull);
    let wx = cos(ang) * max_x * (0.12 + 0.88 * pow(s3, 0.58));
    let bed_y = upper_sand_top(wx, t);
    let spread_y = (s4 - 0.15) * 0.064 * (1.0 - pull * 0.55);
    let wy = mix(bed_y - 0.008 * s5, -0.022, pull * pull * 0.58) + spread_y;
    let br = max(bulb_radius(wy) - 0.010, 0.012);
    wp = vec2<f32>(clamp(wx, -br, br), clamp(wy, -0.37, -0.008));
    let rad = mix(0.0017, 0.0044, pow(s5, 4.2));
    sz = vec2<f32>(rad, rad * (0.75 + 0.55 * s4));
    let twink = 0.42 + 0.68 * pow(0.5 + 0.5 * sin(t * (2.6 + 5.2 * s4) + s1 * 48.0), 3.0);
    let hot = step(0.82, s5);
    let lum = (0.28 + 1.40 * hot + 0.55 * pull) * twink * 0.64;
    col = blood_col(lum, 0.44 * hot + 0.18 * pull);
    bloom_a = clamp(hot * twink * 0.52 + pull * 0.12, 0.0, 0.74);
    shape_kind = 1.0;
  } else if (iid < 6800u) {
    // Population 1: Delicate accelerating pouring stream of sparkling ruby grains down to peak (+0.415).
    let speed = 0.42 + 0.36 * s4;
    let u_fall = fract(s1 + t * speed);
    let wy = mix(-0.070, 0.420, pow(u_fall, 1.38));
    let sway = 0.004 * sin(wy * 26.0 - t * 6.0) + 0.002 * sin(wy * 58.0 - t * 10.5);
    let spread = mix(0.009, 0.030, pow(u_fall, 1.65)) * (0.14 + 0.86 * pow(s2, 1.65));
    let side = s3 * 2.0 - 1.0;
    let wx = sway * smoothstep(-0.02, 0.22, wy) + side * spread;
    wp = vec2<f32>(wx, wy);
    let stretch = mix(1.0, 3.4, u_fall) * (0.65 + 0.65 * s5);
    let w_px = mix(0.0014, 0.0031, pow(s4, 2.4));
    sz = vec2<f32>(w_px, w_px * stretch);
    rot_ang = side * 0.14 * u_fall;
    let core_f = 1.0 - abs(side);
    let hot = pow(s5, 1.9);
    let lum = (0.42 + 1.50 * hot) * (0.42 + 0.78 * core_f) * 0.56;
    col = blood_col(lum, 0.54 * hot * core_f);
    bloom_a = clamp(0.22 + 0.48 * hot * core_f, 0.0, 0.78);
    shape_kind = 2.0;
    soft = 0.32;
  } else if (iid < 8100u) {
    // Population 2: Subtle ethereal impact wisps & tiny suspended faceted ruby flecks.
    let is_splash = iid >= 7350u;
    if (is_splash) {
      let ph = fract(s1 + t * (0.44 + 0.40 * s4));
      let side_s = select(-1.0, 1.0, s2 > 0.5);
      let vx = side_s * (0.02 + 0.11 * s3);
      let vy0 = -(0.09 + 0.17 * s5);
      let wx = vx * ph;
      let wy = 0.415 + vy0 * ph + 0.26 * ph * ph;
      let br = max(bulb_radius(wy) - 0.012, 0.02);
      wp = vec2<f32>(clamp(wx, -br, br), min(wy, 0.56));
      let r_sp = mix(0.0014, 0.0034, pow(s4, 2.8));
      sz = vec2<f32>(r_sp, r_sp * (1.2 + 1.2 * s5));
      rot_ang = atan2(vy0 + 0.52 * ph, vx) + 1.57;
      let fade = smoothstep(0.0, 0.10, ph) * (1.0 - smoothstep(0.48, 1.0, ph));
      col = blood_col((0.95 + 1.15 * s5) * fade * 0.65, 0.44 * s5);
      bloom_a = clamp(fade * 0.50, 0.0, 0.72);
      shape_kind = 1.0;
    } else {
      let fall = fract(s1 + t * (0.08 + 0.10 * s4));
      let wy = mix(0.10, 0.44, fall);
      let spread_x = (s2 * 2.0 - 1.0) * (bulb_radius(wy) * 0.66);
      let wx = spread_x + sin(t * 0.8 + s3 * 14.0) * 0.006;
      wp = vec2<f32>(wx, wy);
      let big = step(0.980, s5);
      let rad = mix(0.0017 + 0.0030 * pow(s4, 3.2), 0.0068 + 0.0058 * s3, big);
      sz = vec2<f32>(rad * (0.65 + 0.45 * s2), rad * (1.05 + 0.45 * s4));
      rot_ang = s3 * BM_TAU + t * (0.35 + 0.65 * s4) * select(-1.0, 1.0, s2 > 0.5);
      let fade = smoothstep(0.0, 0.12, fall) * smoothstep(1.0, 0.85, fall);
      let rim = 0.55 + 0.55 * (1.0 - abs(wx) / max(bulb_radius(wy), 0.04));
      let lum = mix(0.50, 0.96, big) * rim * fade * 0.58;
      col = blood_col(lum, 0.34 * s4 + 0.22 * big);
      bloom_a = clamp(fade * (0.16 + 0.30 * big), 0.0, 0.58);
      shape_kind = 1.0;
      soft = 0.20;
    }
  } else if (iid < 13700u) {
    // Population 3: Sparkling garnet jewels concentrated tightly on the blazing pyramid crest!
    let wx_raw = s2 * 2.0 - 1.0;
    let wx = sign(wx_raw) * pow(abs(wx_raw), 1.32) * 0.278;
    let y_cone = lower_sand_top(wx, t);
    let slip = fract(s1 + t * (0.015 + 0.022 * s4));
    let wy = clamp(y_cone + pow(s3, 2.8) * 0.08 + slip * 0.004, y_cone - 0.005, 0.654);
    let br = max(bulb_radius(wy) - 0.010, 0.02);
    wp = vec2<f32>(clamp(wx, -br, br), wy);
    let rad = mix(0.0016, 0.0042, pow(s5, 4.0));
    sz = vec2<f32>(rad, rad * (0.7 + 0.5 * s4));
    let twink = 0.42 + 0.68 * pow(0.5 + 0.5 * sin(t * (2.2 + 4.6 * s4) + s1 * 52.0), 3.0);
    let near_crest = exp(-abs(wy - y_cone) * 48.0);
    let near_apex = exp(-length((wp - vec2<f32>(0.0, 0.415)) * vec2<f32>(6.8, 10.5)));
    let hot = step(0.84, s5);
    let lum = (0.18 + 1.35 * hot + 0.88 * near_crest + 0.68 * near_apex) * twink * 0.52;
    col = blood_col(lum, 0.48 * hot + 0.22 * near_apex);
    bloom_a = clamp(hot * twink * 0.46 + near_apex * 0.26, 0.0, 0.72);
    shape_kind = 1.0;
  } else {
    // Population 4: Sparse luminous drifting crimson incense motes inside both bulbs.
    let ph = fract(s1 + t * (0.055 + 0.062 * s4));
    let in_upper = iid < 14020u;
    let y0 = select(0.43, -0.24, in_upper);
    let y1 = select(0.07, -0.58, in_upper);
    let wy = mix(y0, y1, ph);
    let br = max(bulb_radius(wy) - 0.016, 0.014);
    let wx = sin(ph * 6.5 + s2 * BM_TAU + t * 0.52) * br * (0.24 + 0.58 * s3);
    wp = vec2<f32>(wx, wy);
    let rad = mix(0.0014, 0.0031, pow(s5, 2.8));
    sz = vec2<f32>(rad, rad);
    let fade = smoothstep(0.0, 0.16, ph) * (1.0 - smoothstep(0.72, 1.0, ph));
    let twink = 0.5 + 0.5 * sin(t * 4.5 + s4 * 32.0);
    col = blood_col((0.72 + 1.05 * s5) * fade * twink * 0.68, 0.34 * s5);
    bloom_a = clamp(fade * twink * 0.42, 0.0, 0.58);
    shape_kind = 0.0;
    soft = 0.55;
  }

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );
  let lc = corners[vid % 6u];
  let rc = hg_rot2(rot_ang) * (lc * sz);
  let p_vert = wp + rc;
  let clip = vec2<f32>(p_vert.x / aspect, -p_vert.y);

  var out: GrainOut;
  out.pos = vec4<f32>(clip, 0.0, 1.0);
  out.luv = lc;
  out.col = col;
  out.info = vec4<f32>(bloom_a, shape_kind, s1, soft);
  return out;
}

@fragment
fn fs_grain(in: GrainOut) -> @location(0) vec4<f32> {
  let q = in.luv;
  let kind = in.info.y;
  let soft = in.info.w;
  var d = length(q);
  if (kind > 1.5) {
    d = length(vec2<f32>(q.x * 1.5, q.y * 0.92));
  } else if (kind > 0.5) {
    let aq = abs(q);
    d = max(aq.x * 0.86 + aq.y * 0.64, max(aq.x, aq.y * 0.88)) * 1.08;
  }
  let cov = 1.0 - smoothstep(1.0 - soft, 1.0, d);
  let core = exp(-(d * d) * 6.0);
  let energy = cov * (0.38 + 0.95 * core);
  return vec4<f32>(in.col * energy, in.info.x * cov);
}

// =========================================================================
// PASS 3: Smoked-Obsidian Glass Optics + Monumental 3D Wrought-Iron Gothic Cathedral Frame
// =========================================================================
struct IronHit {
  d: f32,
  mat: f32, // 0=wrought iron, 1=recessed beating ruby cabochon
};

fn iron_min(a: IronHit, b: IronHit) -> IronHit {
  if (a.d < b.d) { return a; }
  return b;
}

fn iron_smin(a: IronHit, b: IronHit, k: f32) -> IronHit {
  let h = clamp(0.5 + 0.5 * (b.d - a.d) / max(k, 1e-5), 0.0, 1.0);
  let d = mix(b.d, a.d, h) - k * h * (1.0 - h);
  let mat = select(b.mat, a.mat, a.d < b.d);
  return IronHit(d, mat);
}

// Monumental gothic lancet cathedral crown with unobstructed recessed ruby heart jewel.
fn sd_gothic_crown(p_in: vec3<f32>, dir_s: f32) -> IronHit {
  let is_bot = dir_s > 0.0;
  let p = vec3<f32>(p_in.x, (p_in.y - dir_s * 0.692) * dir_s, p_in.z);
  let ax = abs(p.x);

  let spire_h = select(0.244, 0.258, is_bot);
  let h_norm = clamp(p.y / spire_h, 0.0, 1.0);
  let spire_w = select(0.132, 0.114, is_bot) * pow(max(1.0 - h_norm, 0.0), 1.62);
  let d_spire_core = (ax + abs(p.z + 0.215) * 1.12) - spire_w;
  let d_spire = max(d_spire_core, max(-p.y - 0.032, p.y - spire_h));
  let d_needle = hg_sd_capsule(
    vec3<f32>(ax, p.y, p.z + 0.222),
    vec3<f32>(0.0, 0.0, -0.008),
    vec3<f32>(0.0, spire_h, 0.0),
    0.017,
    0.0018
  );
  let sh_p = vec3<f32>(ax, p.y, p.z + 0.175);
  let d_sh1 = hg_sd_capsule(sh_p, vec3<f32>(0.025, 0.132, -0.032), vec3<f32>(0.155, 0.042, 0.015), 0.028, 0.038);
  let d_sh2 = hg_sd_capsule(sh_p, vec3<f32>(0.145, 0.046, 0.015), vec3<f32>(0.345, 0.006, 0.095), 0.034, 0.028);
  let d_horn_a = hg_sd_capsule(vec3<f32>(ax, p.y, p.z), vec3<f32>(0.348, -0.018, 0.015), vec3<f32>(0.452, 0.072, -0.028), 0.044, 0.004);
  let d_horn_b = hg_sd_capsule(vec3<f32>(ax, p.y, p.z), vec3<f32>(0.295, 0.00, -0.145), vec3<f32>(0.332, 0.104, -0.165), 0.028, 0.003);
  let d_horn_c = hg_sd_capsule(vec3<f32>(ax, p.y, p.z), vec3<f32>(0.19, 0.015, -0.22), vec3<f32>(0.215, 0.088, -0.21), 0.018, 0.003);
  let d_barb = hg_sd_capsule(vec3<f32>(ax, p.y, p.z + 0.215), vec3<f32>(0.035, 0.105, -0.008), vec3<f32>(0.104, 0.076, 0.014), 0.015, 0.0025);

  var d_iron = hg_smin(d_spire, d_needle, 0.014);
  d_iron = hg_smin(d_iron, hg_smin(d_sh1, d_sh2, 0.024), 0.022);
  d_iron = hg_smin(d_iron, hg_smin(d_horn_a, d_horn_b, 0.016), 0.018);
  d_iron = hg_smin(d_iron, d_horn_c, 0.014);
  d_iron = hg_smin(d_iron, d_barb, 0.011);

  // Pull faceted blood-ruby cabochon clearly in front of the iron keel so it gleams like a reliquary heart!
  let gem_y = select(0.092, 0.068, is_bot);
  let gem_sz = select(vec3<f32>(0.024, 0.048, 0.022), vec3<f32>(0.014, 0.030, 0.016), is_bot);
  let gp = vec3<f32>(p.x, p.y - gem_y, p.z + 0.284);
  let d_gem = (abs(gp.x) / gem_sz.x + abs(gp.y) / gem_sz.y + abs(gp.z) / gem_sz.z - 1.0) * 0.015;
  let d_bezel = max(
    (abs(gp.x) / (gem_sz.x * 1.36) + abs(gp.y) / (gem_sz.y * 1.28) - 1.0) * 0.016,
    abs(gp.z - 0.012) - 0.018
  );
  let d_bezel_hollow = hg_smax(d_bezel, -(abs(gp.x) / (gem_sz.x * 1.06) + abs(gp.y) / (gem_sz.y * 1.04) - 1.0) * 0.016, 0.004);
  var res = IronHit(min(d_iron, d_bezel_hollow), 0.0);
  if (d_gem < res.d) {
    res = IronHit(d_gem, 1.0);
  }
  return res;
}

// Heavy stepped wrought-iron cornice ring plates bowing gently over the glass domes.
fn sd_cornice_plate(p_in: vec3<f32>, cy: f32, rad: f32) -> IronHit {
  let dir_s = select(-1.0, 1.0, cy > 0.0);
  let p = vec3<f32>(p_in.x, p_in.y - cy, p_in.z);
  let r_xz = length(p.xz);
  let ang = atan2(p.z, p.x);
  let front_bow = 0.024 * dir_s * exp(-(p.x * p.x) * 14.0) * smoothstep(0.0, 0.2, -p.z);
  let pb = vec3<f32>(p.x, p.y - front_bow, p.z);
  let scallop = 0.014 * cos(ang * 8.0) + 0.009 * cos(ang * 4.0);
  let outer_r = rad + scallop;
  let inner_r = rad - 0.145;
  let d_ring_main = max(r_xz - outer_r, inner_r - r_xz);
  let d_slab = max(d_ring_main, abs(pb.y) - 0.036);
  let d_lip1 = hg_sd_torus(pb - vec3<f32>(0.0, -0.034, 0.0), outer_r - 0.006, 0.018);
  let d_lip2 = hg_sd_torus(pb - vec3<f32>(0.0, 0.034, 0.0), outer_r - 0.006, 0.018);
  let d_neck = hg_sd_torus(p - vec3<f32>(0.0, -dir_s * 0.046, 0.0), rad * 0.62, 0.028);
  let d_collar = hg_sd_torus(p - vec3<f32>(0.0, -dir_s * 0.066, 0.0), rad * 0.56, 0.017);
  var d = hg_smin(d_slab, hg_smin(d_lip1, d_lip2, 0.011), 0.014);
  let d_groove = hg_sd_torus(pb, outer_r + 0.004, 0.013);
  d = hg_smax(d, -d_groove, 0.006);
  d = hg_smin(d, hg_smin(d_neck, d_collar, 0.014), 0.016);
  return IronHit(d, 0.0);
}

// Heavy hand-forged twisted wrought-iron side columns with gnarled bosses & briar thorns.
fn sd_side_columns(p: vec3<f32>) -> IronHit {
  let sx = select(-1.0, 1.0, p.x >= 0.0);
  let ax = abs(p.x);
  let cx = pillar_x(p.y);
  let local = vec3<f32>(ax - cx, p.y, p.z + 0.02);
  let r_col = length(local.xz);
  let ang = atan2(local.z, local.x);

  let waist_boss = 0.022 * exp(-pow(abs(p.y) * 9.5, 2.0));
  let mid_boss = 0.024 * exp(-pow((abs(p.y) - 0.34) * 8.5, 2.0));
  let cap_flare = 0.034 * smoothstep(0.54, 0.695, abs(p.y));
  let flute = 0.0068 * cos(ang * 3.0 + p.y * 15.0 * sx + select(0.0, 0.9, sx < 0.0));
  let base_r = 0.032 + waist_boss + mid_boss + cap_flare + flute;
  var d = max(r_col - base_r, abs(p.y) - 0.710);

  let c0 = hg_sd_torus(local, 0.046, 0.011);
  let c1 = hg_sd_torus(vec3<f32>(local.x, abs(p.y) - 0.34, local.z), 0.049, 0.014);
  let c2 = hg_sd_torus(vec3<f32>(local.x, abs(p.y) - 0.58, local.z), 0.054, 0.012);
  d = hg_smin(d, min(c0, min(c1, c2)), 0.010);

  let vine_phase = p.y * 14.0 * sx + select(0.4, 2.1, sx < 0.0);
  let vr = base_r + 0.011 + 0.005 * sin(p.y * 8.5);
  let vine_pt = vec3<f32>(cos(vine_phase) * vr, p.y, sin(vine_phase) * vr);
  let d_vine = max(length(local - vine_pt) - 0.0105, abs(p.y) - 0.66);
  d = hg_smin(d, d_vine, 0.006);

  let cell_y = (p.y + 0.08 * sx) / 0.132;
  let id_y = floor(cell_y + 0.5);
  let ly = (cell_y - id_y) * 0.132;
  if (abs(id_y) <= 4.0 && abs(p.y) < 0.64) {
    let t_ang = id_y * 2.15 + select(0.2, 1.4, sx < 0.0);
    let td = vec3<f32>(cos(t_ang), 0.28 * select(-1.0, 1.0, fract(id_y * 0.5) > 0.25), sin(t_ang));
    let root = vec3<f32>(cos(t_ang) * 0.028, 0.0, sin(t_ang) * 0.028);
    let tip = root + td * 0.064;
    let d_thorn = hg_sd_capsule(vec3<f32>(local.x, ly, local.z), root, tip, 0.012, 0.002);
    d = hg_smin(d, d_thorn, 0.007);
  }

  let arch_y = abs(p.y);
  let d_claw = hg_sd_capsule(
    vec3<f32>(ax, arch_y, p.z),
    vec3<f32>(0.382, 0.665, 0.0),
    vec3<f32>(0.305, 0.545, -0.022),
    0.032,
    0.007
  );
  d = hg_smin(d, d_claw, 0.016);

  return IronHit(d, 0.0);
}

fn iron_map(p: vec3<f32>) -> IronHit {
  let top_plate = sd_cornice_plate(p, -0.692, 0.386);
  let bot_plate = sd_cornice_plate(p, 0.692, 0.394);
  let top_crown = sd_gothic_crown(p, -1.0);
  let bot_crown = sd_gothic_crown(p, 1.0);
  let pillars = sd_side_columns(p);
  var h = iron_min(top_plate, bot_plate);
  h = iron_smin(h, top_crown, 0.016);
  h = iron_smin(h, bot_crown, 0.016);
  h = iron_smin(h, pillars, 0.014);
  return h;
}

fn iron_normal(p: vec3<f32>) -> vec3<f32> {
  let e = vec2<f32>(0.0016, -0.0016);
  return normalize(
    e.xyy * iron_map(p + e.xyy).d +
    e.yyx * iron_map(p + e.yyx).d +
    e.yxy * iron_map(p + e.yxy).d +
    e.xxx * iron_map(p + e.xxx).d
  );
}

fn iron_ao(p: vec3<f32>, n: vec3<f32>) -> f32 {
  var occ = 0.0;
  var w = 1.0;
  for (var i = 1; i <= 4; i = i + 1) {
    let dist = 0.022 * f32(i);
    let d = iron_map(p + n * dist).d;
    occ = occ + (dist - d) * w;
    w = w * 0.55;
  }
  return clamp(1.0 - 2.9 * occ, 0.06, 1.0);
}

fn shade_iron(p: vec3<f32>, n: vec3<f32>, v: vec3<f32>, mat_id: f32, t: f32) -> vec4<f32> {
  if (mat_id > 0.5) {
    // Deep beating arterial blood-ruby cabochon jewel set in crown bezel.
    let pulse = 0.88 + 0.28 * sin(t * 2.1);
    let fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 2.2);
    let l_spec = normalize(vec3<f32>(-0.55, -0.65, -0.52));
    let h_vec = normalize(l_spec + v);
    let spec = pow(max(dot(n, h_vec), 0.0), 96.0);
    let core_r = (0.85 + 1.35 * (1.0 - fres)) * pulse;
    let gem_col = blood_col(core_r, 0.22) + vec3<f32>(1.6, 1.7, 2.0) * spec;
    return vec4<f32>(gem_col, clamp(0.55 + 0.35 * spec, 0.0, 0.84));
  }

  let ao = iron_ao(p, n);
  let grain = hg_fbm3(p * 38.0);
  let rough = clamp(0.22 + 0.24 * grain, 0.13, 0.50);
  let albedo = vec3<f32>(0.008, 0.0085, 0.0105) * (0.74 + 0.50 * grain);
  let f0 = vec3<f32>(0.072, 0.076, 0.090);
  let ndv = max(dot(n, v), 0.0);
  let fres = bm_fresnel_schlick(ndv, f0);
  let shin = mix(136.0, 18.0, rough * rough);

  var col = albedo * 0.14 * ao;
  var bloom_a = 0.0;

  // Cold moonlight key from upper-left carving sculptural dark-iron bevels.
  let l1 = normalize(vec3<f32>(-0.76, -0.52, -0.44));
  let d1 = max(dot(n, l1), 0.0);
  let h1 = normalize(l1 + v);
  let s1 = pow(max(dot(n, h1), 0.0), shin) * (1.0 - rough * 0.6);
  col = col + (albedo * d1 * 0.68 + fres * s1 * 2.55) * vec3<f32>(0.88, 0.94, 1.12) * ao;
  bloom_a = max(bloom_a, clamp((s1 - 0.65) * 0.42, 0.0, 0.38));

  // Cool silver silhouette rim from right-rear carving dark iron out of void.
  let l2 = normalize(vec3<f32>(0.90, -0.32, 0.26));
  let d2 = max(dot(n, l2), 0.0);
  let rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 4.0);
  let h2 = normalize(l2 + v);
  let s2 = pow(max(dot(n, h2), 0.0), shin * 0.85);
  col = col + (albedo * d2 * 0.34 + fres * (rim * 1.10 + s2 * 1.45)) * vec3<f32>(0.76, 0.84, 1.06) * ao;

  // Restrained razor crimson rim-lick on iron edges facing the bleeding sand (NO cherry-red plastic slabs!).
  let lv3 = vec3<f32>(0.0, 0.42, 0.02) - p;
  let dist3 = max(length(lv3), 0.10);
  let att3 = 1.0 / (0.34 + dist3 * dist3 * 7.8);
  let l3 = lv3 / dist3;
  let d3 = max(dot(n, l3), 0.0);
  let h3 = normalize(l3 + v);
  let s3 = pow(max(dot(n, h3), 0.0), shin * 0.85);
  let red_rim = (albedo * d3 * 1.1 + fres * (s3 * 2.1 + rim * 0.55 * d3)) * att3 * (0.28 + 0.72 * ao);
  col = col + blood_col(dot(red_rim, vec3<f32>(1.0)) * 0.65, 0.12 * s3);
  bloom_a = max(bloom_a, clamp(s3 * att3 * 0.22, 0.0, 0.30));

  let lv4 = vec3<f32>(0.0, -0.22, 0.02) - p;
  let dist4 = max(length(lv4), 0.14);
  let att4 = 1.0 / (0.42 + dist4 * dist4 * 9.0);
  let l4 = lv4 / dist4;
  let d4 = max(dot(n, l4), 0.0);
  let h4 = normalize(l4 + v);
  let s4 = pow(max(dot(n, h4), 0.0), shin * 0.80);
  col = col + blood_col((d4 * 0.12 + s4 * 0.78) * att4 * (0.28 + 0.72 * ao), 0.06 * s4);

  return vec4<f32>(col, bloom_a);
}

// Conservative outer bound only (NO inner rectangular cutout cutting through perspective rear iron!).
fn iron_bbox_hit(wp: vec2<f32>) -> bool {
  let ax = abs(wp.x);
  let ay = abs(wp.y);
  if (ay > 0.98 || ax > 0.51) { return false; }
  // Only skip deep transparent bulb center safely far from any cornice, claw, or rear pillar.
  if (ay < 0.50 && ax < 0.20) { return false; }
  return true;
}

@fragment
fn fs_front(in: VsOut) -> @location(0) vec4<f32> {
  let t = hg_time();
  let wp = hg_world(in.uv);
  let sd_b = bulb_sd(wp);

  let base_s = textureSampleLevel(inner_tex, inner_samp, in.uv, 0.0);
  var col = base_s.rgb;
  var bloom_a = base_s.a;

  // --- Smoked-obsidian blown glass optics: refraction + slender razor cathedral crescents ---
  if (sd_b < 0.005) {
    let br = max(bulb_radius(wp.y), 0.022);
    let nx = clamp(wp.x / br, -1.0, 1.0);
    let nz = sqrt(max(1.0 - nx * nx, 0.0));
    let dr_dy = bulb_dr_dy(wp.y);
    let n_glass = normalize(vec3<f32>(nx, -dr_dy * nz * 0.85, -nz));
    let v_dir = vec3<f32>(0.0, 0.0, -1.0);
    let glass_cov = 1.0 - smoothstep(-0.0024, 0.0022, sd_b);

    let edge_t = clamp(1.0 - nz, 0.0, 1.0);
    let disp_uv = vec2<f32>(n_glass.x * edge_t * edge_t * 0.018, n_glass.y * edge_t * 0.004);
    let s_r = textureSampleLevel(inner_tex, inner_samp, clamp(in.uv + disp_uv * 1.14, vec2<f32>(0.001), vec2<f32>(0.999)), 0.0);
    let s_g = textureSampleLevel(inner_tex, inner_samp, clamp(in.uv + disp_uv, vec2<f32>(0.001), vec2<f32>(0.999)), 0.0);
    let s_b = textureSampleLevel(inner_tex, inner_samp, clamp(in.uv + disp_uv * 0.86, vec2<f32>(0.001), vec2<f32>(0.999)), 0.0);
    var glass_in = vec3<f32>(s_r.r, s_g.g, s_b.b);
    let glass_a = max(s_r.a, max(s_g.a, s_b.a));

    let absorb = exp(-(edge_t * edge_t) * 1.35);
    glass_in = glass_in * mix(0.48, 1.0, absorb);

    let ndv = max(dot(n_glass, v_dir), 0.0);
    let fres = pow(clamp(1.0 - ndv, 0.0, 1.0), 4.4);

    // Slender, razor-delicate cathedral crystal reflections (NOT thick milky stripes!).
    let arc_up = smoothstep(-0.60, -0.46, wp.y) * smoothstep(-0.14, -0.32, wp.y);
    let arc_lo = smoothstep(0.18, 0.34, wp.y) * smoothstep(0.62, 0.48, wp.y);
    let d_su = (wp.x - (-br * 0.78 + 0.003 * sin(t * 0.25))) / max(br * 0.064, 0.007);
    let d_sl = (wp.x - (-br * 0.79 + 0.003 * sin(t * 0.25 + 0.5))) / max(br * 0.058, 0.006);
    let d_su_soft = (wp.x - (-br * 0.74)) / max(br * 0.13, 0.011);
    let y_up_k = (wp.y + 0.45) * 4.6;
    let y_lo_k = (wp.y - 0.43) * 4.4;
    let c_left_u = (exp(-(d_su * d_su) * 4.8) * 1.00 + exp(-(d_su_soft * d_su_soft) * 5.2) * 0.20)
                 * arc_up * (0.28 + 0.88 * exp(-(y_up_k * y_up_k)));
    let c_left_l = exp(-(d_sl * d_sl) * 5.0) * arc_lo * (0.26 + 0.78 * exp(-(y_lo_k * y_lo_k)));

    // Faint slender right-curve rim whisper.
    let d_sr = (wp.x - br * 0.85) / max(br * 0.052, 0.006);
    let y_ru_k = (wp.y + 0.42) * 3.8;
    let c_right_u = exp(-(d_sr * d_sr) * 5.4) * arc_up * 0.26 * exp(-(y_ru_k * y_ru_k));

    // Hairline double blown-crystal caustic edge.
    let o_l = (abs(wp.x) - (br - 0.0022)) * 480.0;
    let outer_lip = exp(-(o_l * o_l)) * (0.42 + 0.58 * smoothstep(0.55, 0.08, abs(wp.y)));
    let i_l = (abs(wp.x) - (br - 0.012)) * 360.0;
    let inner_lip = exp(-(i_l * i_l)) * 0.16 * smoothstep(0.02, 0.12, abs(wp.y));
    let waist_spec = exp(-pow(length((wp - vec2<f32>(-0.011, -0.004)) * vec2<f32>(165.0, 32.0)), 1.6));

    let cold_white = vec3<f32>(0.88, 0.94, 1.08);
    let glass_spec = cold_white * (
      c_left_u * 1.18 +
      c_left_l * 0.96 +
      c_right_u * 0.62 +
      outer_lip * 0.40 +
      inner_lip * 0.22 +
      waist_spec * 1.05
    );

    // Subtle deep crimson internal Fresnel bounce on lower & upper glass curvature.
    let dy_r1 = (wp.y - 0.44) * 3.8;
    let dy_r2 = (wp.y + 0.22) * 4.5;
    let red_rim_env = exp(-(dy_r1 * dy_r1)) + 0.52 * exp(-(dy_r2 * dy_r2));
    let red_rim = blood_col(fres * red_rim_env * (0.55 + 0.75 * outer_lip), 0.08 * outer_lip);

    let glass_final = glass_in + glass_spec + red_rim;
    col = mix(col, glass_final, glass_cov);
    let spec_bloom = clamp((c_left_u + c_left_l) * 0.16 + waist_spec * 0.30 + red_rim.r * 0.18, 0.0, 0.68);
    bloom_a = mix(bloom_a, max(glass_a, spec_bloom), glass_cov);
  }

  // --- Raymarched 3D Blackened Wrought-Iron Gothic Cathedral Frame (seamless!) ---
  if (iron_bbox_hit(wp)) {
    let ro = vec3<f32>(wp.x, wp.y, -1.65);
    let persp_rd = normalize(vec3<f32>(wp.x * 0.10, wp.y * 0.08, 1.0));
    var t_ray = 1.00;
    var hit = IronHit(10.0, 0.0);
    var hit_ok = false;
    var p_hit = vec3<f32>(0.0);
    for (var i = 0; i < 64; i = i + 1) {
      p_hit = ro + persp_rd * t_ray;
      hit = iron_map(p_hit);
      if (hit.d < 0.0011) {
        hit_ok = true;
        break;
      }
      t_ray = t_ray + hit.d * 0.88;
      // Stop right past z=0.05 so front-side cage never punches a perspective hole into background glass.
      if (t_ray > 1.88) { break; }
    }
    if (hit_ok) {
      let n_i = iron_normal(p_hit);
      let shaded = shade_iron(p_hit, n_i, -persp_rd, hit.mat, t);
      col = shaded.rgb;
      bloom_a = shaded.a;
    }
  }

  // Continuous smooth contact darkening right inside cornice collar sockets.
  let collar_ao = smoothstep(0.585, 0.672, abs(wp.y)) * (1.0 - smoothstep(0.28, 0.38, abs(wp.x)));
  if (sd_b < 0.01) {
    col = col * (1.0 - 0.56 * collar_ao);
  }

  // Delicate foreground haunted incense wisps curling strictly near bottom dagger & iron flanks.
  let fg_env = exp(-pow(length((wp - vec2<f32>(0.0, 0.76)) * vec2<f32>(3.0, 3.2)), 1.6)) * 0.56
             + exp(-pow(length((wp - vec2<f32>(-0.36, 0.28)) * vec2<f32>(3.6, 3.0)), 1.6)) * 0.34
             + exp(-pow(length((wp - vec2<f32>(0.36, 0.12)) * vec2<f32>(3.6, 3.0)), 1.6)) * 0.26;
  let fg_s = smoke_field(wp + vec2<f32>(1.7, 0.4), t, 3.1, vec2<f32>(0.04, -0.15)) * fg_env;
  col = col + vec3<f32>(0.014, 0.013, 0.016) * fg_s + blood_col(0.024 * fg_s, 0.0);

  let vig = 1.0 - smoothstep(0.76, 1.38, length(wp * vec2<f32>(1.1, 0.92)));
  col = col * (0.86 + 0.14 * vig);

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}
