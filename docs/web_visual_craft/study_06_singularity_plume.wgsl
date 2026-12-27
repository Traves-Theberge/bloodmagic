// SPDX-License-Identifier: MIT
// Study 06 v2 — Singularity Plume (Gothic occult ether-inflow: boiling abyssal cellular ether sea
// spaghettified & accelerated continuously upward into a devouring singularity, 40,320 infalling AA ribbons,
// etched lancet cathedral arches & occult astrolabe meridians, arterial crimson / spectral cyan / bone-gold
// selective-bloom corona & zero-bloom obsidian All-Seeing Eye).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=flare, p1=swirl, p2=star_density, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look+10
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const EYE_UV: vec2<f32> = vec2<f32>(0.500, 0.440);
const R_BH: f32 = 0.056;
const COL_HALF_UV: f32 = 0.205;

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.13, 311.71));
  q = q + dot(q, q + 34.23);
  return fract(q.x * q.y);
}

fn hash22(p: vec2<f32>) -> vec2<f32> {
  var q = vec3<f32>(p.x, p.y, p.x) * vec3<f32>(0.1031, 0.1030, 0.0973);
  q = fract(q);
  q = q + dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2<f32>(1.0, 0.0)), sm.x),
    mix(hash21(i + vec2<f32>(0.0, 1.0)), hash21(i + vec2<f32>(1.0, 1.0)), sm.x),
    sm.y
  );
}

fn fbm2(p_in: vec2<f32>) -> f32 {
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  return 0.62 * vnoise(p_in) + 0.38 * vnoise(r * p_in * 2.13 + vec2<f32>(7.1, 13.7));
}

fn voro_edge(p: vec2<f32>) -> vec2<f32> {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  var cid = 0.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let j = hash22(i + g);
      let d = length(g + (0.12 + 0.76 * j) - f);
      if (d < f1) { f2 = f1; f1 = d; cid = j.x; }
      else if (d < f2) { f2 = d; }
    }
  }
  return vec2<f32>(f2 - f1, cid);
}

// Gothic trumpet-bell funnel profile narrowing cleanly up into the monolith waist.
fn col_half_width_uv(y_uv: f32) -> f32 {
  let s = max(0.0, y_uv - 0.505) / 0.365;
  return COL_HALF_UV + 0.44 * s * s * s * (0.58 + 0.42 * s);
}

fn star_layer(uv_in: vec2<f32>, aspect: f32, scale: f32, thresh: f32, t: f32, seed_off: f32) -> f32 {
  let p = vec2<f32>(uv_in.x * aspect, uv_in.y) * scale + vec2<f32>(seed_off * 17.3, seed_off * 41.9);
  let cid = floor(p);
  let f = fract(p);
  let h = hash22(cid + vec2<f32>(seed_off, 0.0));
  if (h.x < thresh) { return 0.0; }
  let h2 = hash21(cid * 1.73 + vec2<f32>(19.1, 73.7 + seed_off));
  let pos = 0.14 + 0.72 * hash22(cid + vec2<f32>(5.7, 11.3));
  let d = length(f - pos);
  let sz = mix(0.028, 0.062, h2 * h2);
  let core = exp(-(d * d) / (sz * sz));
  let mag = (h.x - thresh) / max(1.0 - thresh, 0.001);
  let twinkle = 0.78 + 0.22 * sin(t * (1.2 + 3.0 * h.y) + h2 * TAU);
  return core * (0.34 + 2.35 * pow(mag, 1.45)) * twinkle;
}

// Gothic occult palette: moonlit spectral cyan-silver (approaching left), bone-gold & ember (receding right).
fn occult_tint(x_rel: f32, y_rel: f32) -> vec3<f32> {
  let side = clamp(x_rel, -1.0, 1.0);
  let spectral = vec3<f32>(0.42, 0.88, 1.28);
  let bone_gold = vec3<f32>(1.28, 0.82, 0.42);
  let moon_silver = vec3<f32>(0.88, 0.94, 1.04);
  let w = smoothstep(0.12, 0.92, abs(side));
  let beamed = mix(moon_silver, select(spectral, bone_gold, side > 0.0), w * 0.62);
  let heat = smoothstep(0.96, 0.46, y_rel);
  return mix(mix(spectral, moon_silver, 0.48), beamed, 0.38 + 0.62 * heat);
}

struct VsQuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> VsQuadOut {
  var o: VsQuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

@fragment
fn fs_bg(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let flare = clamp(u.u1.x, 0.3, 1.8);
  let swirl = clamp(u.u1.y, 0.2, 2.0);
  let stars_d = clamp(u.u1.z, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let uv = in.uv;
  let dp = vec2<f32>((uv.x - EYE_UV.x) * aspect, uv.y - EYE_UV.y);
  let r = length(dp);
  let ang = atan2(dp.y, dp.x);
  let px_h = 1.0 / max(res.y, 1.0);

  // Weak-field Einstein gravitational deflection for cosmos behind the singularity.
  let lens_str = (R_BH * R_BH * 1.48) / max(r * r, R_BH * R_BH * 0.88);
  let lens_uv = EYE_UV + vec2<f32>(dp.x / aspect, dp.y) * (1.0 - lens_str * 0.62);

  // Curved gothic reliquary shaft profile.
  let hw_uv = col_half_width_uv(uv.y);
  let dx_h = abs(uv.x - 0.5) * aspect;
  let hw_h = hw_uv * aspect;
  let fw_rail = max(fwidth(dx_h - hw_h), px_h);
  // Soft feathered dissolve on outer lower flare so ether melts mysteriously into abyssal void.
  let wall_soft = mix(1.4, 18.0, smoothstep(0.62, 0.94, uv.y));
  let inside_col = smoothstep(hw_h + fw_rail * wall_soft, hw_h - fw_rail * 1.8, dx_h);

  // Ultra-fine engraved gothic double-hairline pilasters (NO chunky sprocket ticks!).
  let rail_d1 = abs(dx_h - hw_h);
  let rail_d2 = abs(dx_h - (hw_h + 0.0052));
  let rail_1 = exp(-pow(rail_d1 / max(px_h * 0.56, fw_rail * 0.48), 2.0));
  let rail_2 = exp(-pow(rail_d2 / max(px_h * 0.46, fw_rail * 0.40), 2.0)) * 0.24;
  let fine_engr = exp(-pow((dx_h - (hw_h + 0.0026)) / max(px_h * 0.38, fw_rail * 0.34), 2.0)) * 0.18;
  let rail_stip = 0.55 + 0.45 * vnoise(vec2<f32>(uv.y * 260.0, uv.x * 37.0));
  let rail_vis = smoothstep(0.64, 0.46, uv.y);

  // Mirror-deep obsidian void sky.
  var col = vec3<f32>(0.00018, 0.00018, 0.00032);
  let outer_tint = occult_tint((uv.x - 0.5) * 2.2, uv.y);
  col = col + outer_tint * (rail_1 + rail_2 + fine_engr) * rail_stip * rail_vis * (0.20 + 0.42 * smoothstep(0.0, 0.40, uv.y));

  // Whispered occult astrolabe meridians & dual gothic pointed lancet arch crowning the upper chamber.
  let fw_r = max(fwidth(r), px_h);
  let astro_r1 = exp(-pow(abs(r - R_BH * 2.28) / max(px_h * 0.52, fw_r * 0.46), 2.0));
  let astro_r2 = exp(-pow(abs(r - R_BH * 3.02) / max(px_h * 0.45, fw_r * 0.40), 2.0));
  let astro_ticks = smoothstep(0.86, 0.99, cos(ang * 36.0 + t * 0.05 * swirl)) * exp(-pow(abs(r - R_BH * 2.38) / 0.0042, 2.0));
  let astro_vis = smoothstep(0.0, 0.12, 1.0 - abs(dp.x) / max(hw_h, 0.02)) * smoothstep(0.50, 0.22, uv.y);
  col = col + vec3<f32>(0.76, 0.62, 0.42) * (astro_r1 * 0.16 + astro_r2 * 0.09 + astro_ticks * 0.26) * astro_vis;

  // Dual true gothic pointed lancet arches (subtle intersecting arcs — authentic cathedral geometry!).
  let ax = abs(uv.x - 0.5) / COL_HALF_UV;
  let arc_c1 = sqrt(max(0.0, 2.15 * 2.15 - pow(ax + 1.15, 2.0)));
  let lancet_y1 = 0.065 + (1.82 - arc_c1) * 0.34;
  let d_lan1 = abs(uv.y - lancet_y1);
  let d_lan2 = abs(uv.y - (lancet_y1 + 0.018));
  let fw_lan = max(fwidth(d_lan1), px_h);
  let lan_mask = inside_col * smoothstep(0.42, 0.10, uv.y) * smoothstep(0.01, 0.06, uv.y);
  let lan_a = exp(-pow(d_lan1 / max(px_h * 0.54, fw_lan * 0.48), 2.0));
  let lan_b = exp(-pow(d_lan2 / max(px_h * 0.46, fw_lan * 0.42), 2.0)) * 0.48;
  col = col + vec3<f32>(0.72, 0.14, 0.10) * (lan_a * 0.18 + lan_b * 0.11) * lan_mask;
  // Tiny delicate keystone diamond at the pointed apex.
  let kp_top = vec2<f32>((uv.x - 0.5) * aspect, uv.y - 0.068);
  let apex_dia = exp(-(abs(kp_top.x) + abs(kp_top.y)) / 0.0042) * 0.42 + exp(-dot(kp_top, kp_top) / 0.000018) * 0.65;
  col = col + vec3<f32>(0.92, 0.72, 0.44) * apex_dia * lan_mask;

  // Pinpoint Einstein-lensed starfields (high-contrast cosmos outside & falling slowly down inside the shaft).
  let upper_shaft = inside_col * smoothstep(0.46, 0.01, uv.y);
  let s_outer = star_layer(lens_uv, aspect, 64.0, 0.960 - 0.018 * (stars_d - 1.0), t, 1.3);
  var star_sum = s_outer * 0.72;
  if (uv.y < 0.50) {
    let s_bg2 = star_layer(lens_uv, aspect, 126.0, 0.970 - 0.014 * (stars_d - 1.0), t, 7.9);
    star_sum = star_sum + s_bg2 * 0.50;
    if (upper_shaft > 0.01) {
      let crown_d = smoothstep(0.02, 0.38, uv.y);
      let s_c1 = star_layer(vec2<f32>(lens_uv.x, lens_uv.y - t * 0.014 * swirl), aspect, 112.0, 0.876 - 0.04 * (stars_d - 1.0) - 0.06 * crown_d, t, 3.7);
      let s_c2 = star_layer(vec2<f32>(lens_uv.x, lens_uv.y - t * 0.022 * swirl), aspect, 196.0, 0.872 - 0.04 * (stars_d - 1.0) - 0.06 * crown_d, t, 11.4);
      star_sum = star_sum + upper_shaft * (s_c1 * (0.36 + 0.60 * crown_d) + s_c2 * (0.26 + 0.52 * crown_d));
    }
  } else {
    let s_lo = star_layer(lens_uv, aspect, 102.0, 0.972 - 0.012 * (stars_d - 1.0), t, 5.1) * (1.0 - inside_col);
    star_sum = star_sum + s_lo * 0.56;
  }
  col = col + occult_tint(dp.x * 2.1, uv.y) * star_sum;

  // ---------------------------------------------------------------------------
  // HERO MECHANIC: SEAMLESS UPWARD-SUCKED BOILING ABYSSAL ETHER SEA
  // Smooth continuous counterclockwise shear (zero center sign-seam!) +
  // exact accelerating pull potential (v_pull = dist_y^1.85 * K + t * speed):
  // intricate razor-sharp cellular filigree at the bottom stretches violently
  // upward into taut spectral-cyan, silver, and arterial-blood ribbons whipping
  // directly into the devouring singularity!
  // ---------------------------------------------------------------------------
  var bloom_acc = 0.0;
  let outer_bh = smoothstep(R_BH * 1.03, R_BH * 1.12, r);
  let funnel_mask = inside_col * smoothstep(EYE_UV.y + 0.002, EYE_UV.y + 0.115, uv.y) * outer_bh;

  if (funnel_mask > 0.004) {
    let dist_y = max(uv.y - EYE_UV.y, 0.020);
    let u_raw = (uv.x - 0.5) / max(hw_uv, 0.04);
    let u_abs = abs(u_raw);
    // Smooth continuous swirl (ZERO sign() discontinuity at u_raw=0!).
    let spiral_twist = exp(-dist_y * 6.5) * 1.48;
    let u_stream = u_raw + spiral_twist * (0.28 + 0.72 * u_raw) + sin(dist_y * 5.2 + u_raw * 1.6) * 0.14;

    // Accelerating Lagrangian upward-suction coordinates (increasing t drains bottom -> EYE_UV.y!).
    let v_pull = pow(dist_y, 1.85) * 30.0 + t * 2.85 * swirl;
    let v_fast = pow(dist_y, 1.72) * 24.0 + t * 4.25 * swirl;

    let boil_env = smoothstep(0.56, 0.99, uv.y);
    let curl_x = (fbm2(vec2<f32>(u_stream * 3.8, v_pull * 0.34)) - 0.5) * (0.75 + 1.55 * boil_env);
    let curl_y = (fbm2(vec2<f32>(u_stream * 4.3 + 5.3, v_pull * 0.40 + 1.9)) - 0.5) * (0.50 + 1.10 * boil_env);

    // High-frequency intricate cathedral/abyssal ether web — razor-sharp glowing filaments, DEEP obsidian pockets!
    let cell_p = vec2<f32>(u_stream * 13.5 + curl_x, v_pull * 0.68 + curl_y);
    let ve = voro_edge(cell_p);
    let ridge_w = mix(0.055, 0.115, boil_env);
    let ridge = 1.0 - smoothstep(0.008, ridge_w, ve.x);
    let ridge_core = 1.0 - smoothstep(0.004, ridge_w * 0.38, ve.x);

    // Subtle secondary gossamer sub-web drifting slightly faster upward for 3D volumetric suction depth!
    let cell_p2 = vec2<f32>(u_stream * 21.0 - curl_x * 0.75 + 4.1, v_fast * 0.72 + curl_y * 0.65);
    let v_sub = voro_edge(cell_p2);
    let sub_ridge = (1.0 - smoothstep(0.008, 0.088, v_sub.x)) * 0.48;

    // Traveling upward suction pulses peeling bright glowing ether waves off the bottom ridges!
    let wave_a = pow(0.5 + 0.5 * sin(v_pull * 1.55 + u_raw * u_raw * 2.4 - ve.y * 4.2), 5.0);
    let wave_b = pow(0.5 + 0.5 * sin(v_fast * 1.18 - u_raw * 2.8), 6.0);
    let stip_brk = 0.52 + 0.48 * vnoise(vec2<f32>(u_stream * 28.0, v_pull * 2.6));
    let suction_pulse = (0.38 + 1.35 * wave_a + 0.92 * wave_b) * stip_brk;

    // Fast spectral ether wisps ripping straight off ridge crests through the dark curved gothic waist.
    let wisp_n = vnoise(vec2<f32>(u_stream * 18.0 + curl_x * 1.6, v_fast * 0.52));
    let wisp = pow(wisp_n, 3.2) * (0.28 + 1.15 * smoothstep(0.95, 0.52, uv.y));

    let bot_reservoir = 0.38 + 0.95 * pow(smoothstep(0.68, 1.0, uv.y), 1.35);
    // Keep the throat dramatic & moody (never blown-out solid white flashlight!) so tendrils gleam separately.
    let throat_suction = 0.42 + 0.78 * exp(-pow((uv.y - 0.54) / 0.11, 2.0));
    let wall_fade = 0.58 + 0.52 * pow(clamp(u_abs, 0.0, 1.0), 2.2);

    let ether_mag = funnel_mask * (
      (ridge * 0.46 + sub_ridge * 0.40) * suction_pulse * bot_reservoir
      + ridge_core * (0.48 + 1.45 * wave_a) * (0.62 + 0.78 * throat_suction)
      + wisp * throat_suction * wall_fade * 0.58
    );

    // Cold spectral cyan-silver wisps rising from outer abyss, heating toward silver-gold plunging into horizon!
    let eth_col = occult_tint(u_raw * 0.95, uv.y);
    let surge_tint = mix(eth_col, vec3<f32>(0.36, 0.92, 1.40), (1.0 - boil_env) * 0.46);
    col = col + surge_tint * ether_mag;

    // Dark brooding arterial blood-crimson glow strictly in deep abyssal pockets & surging central artery!
    let pocket = (1.0 - ridge * 0.85);
    let artery_pulse = 0.32 + 1.05 * pow(0.5 + 0.5 * sin(v_fast * 1.05 + fbm2(vec2<f32>(u_stream * 2.8, v_pull * 0.25)) * 4.5), 3.2);
    let artery_core = exp(-pow(u_raw * 1.55, 2.0)) * smoothstep(0.95, 0.50, uv.y);
    let crimson_pool = pocket * funnel_mask * (0.095 * boil_env + 0.38 * artery_core) * artery_pulse;
    col = col + vec3<f32>(0.26, 0.0, 0.0) * crimson_pool;

    // Selective bloom ONLY on the sharpest blazing ether wave crests & arterial throat surge.
    bloom_acc = max(bloom_acc, smoothstep(0.42, 1.25, ether_mag));
  }

  // Deep velvety arterial-crimson & spectral accretion mist draining inward around the upper & flanking horizon!
  let r_gap = max(r - R_BH, 0.0);
  let r_norm = r / max(R_BH, 0.001);
  let v_in = pow(max(r_norm - 0.9, 0.05), 1.45) * 4.8 + t * 2.2 * swirl;
  let ang_drag = ang + log(max(r, R_BH * 0.85)) * 4.8;
  let halo_env = exp(-r_gap * 16.0) * outer_bh * inside_col;
  let halo_swirl = pow(vnoise(vec2<f32>(cos(ang_drag) * 6.5, sin(ang_drag) * 6.5 + v_in * 0.45)), 2.4);
  let halo_wave = 0.45 + 0.95 * pow(0.5 + 0.5 * sin(v_in * 1.65 + ang_drag * 2.0), 3.0);
  let halo_blood = halo_env * (0.14 + 0.72 * halo_swirl * halo_wave);
  col = col + vec3<f32>(0.28, 0.0, 0.0) * halo_blood * flare;
  col = col + occult_tint(dp.x / max(r, 0.001), uv.y) * halo_env * halo_swirl * halo_wave * 0.38 * flare;
  bloom_acc = max(bloom_acc, smoothstep(0.32, 0.95, halo_blood));

  // Razor-thin blazing relativistic equatorial spike slicing edge-to-edge + diamond left anchor star.
  let beam_y = abs(dp.y);
  let fw_beam = max(fwidth(beam_y), px_h);
  let beam_core = exp(-pow(beam_y / max(px_h * 0.62, fw_beam * 0.52), 2.0)) * (0.50 + 2.35 * exp(-abs(dp.x) * 7.2));
  let beam_halo = exp(-pow(beam_y / 0.0028, 2.0)) * (0.04 + 0.44 * exp(-abs(dp.x) * 6.2));
  let pinch_mask = smoothstep(R_BH * 1.08, R_BH * 1.24, abs(dp.x));
  let pinch = exp(-pow((abs(dp.x) - R_BH * 1.24) / 0.024, 2.0)) * exp(-pow(beam_y / 0.0050, 2.0)) * 1.05 * pinch_mask;
  let kp = uv - vec2<f32>(0.012, EYE_UV.y);
  let left_knot = exp(-dot(kp, kp) / 0.000015) * 1.65 + exp(-abs(kp.y) / 0.0018 - abs(kp.x) / 0.016) * 0.56 + exp(-abs(kp.x) / 0.0014 - abs(kp.y) / 0.014) * 0.42;
  let jet_tint = occult_tint(dp.x * 2.4, EYE_UV.y);
  let jet_cut = smoothstep(R_BH * 1.05, R_BH * 1.14, r);
  let jet_e = (beam_core + beam_halo + pinch + left_knot) * flare * jet_cut;
  col = col + jet_tint * jet_e;
  bloom_acc = max(bloom_acc, smoothstep(0.22, 0.78, jet_e));

  // Tight blazing selective-bloom Doppler photon ring (keeps black-hole interior deep ink-obsidian!).
  let dopp_asym = 1.0 + 0.34 * cos(ang + 2.75);
  let ring_sharp = exp(-pow((r - R_BH * 1.045) / max(px_h * 1.15, 0.0018), 2.0)) * 2.65 * dopp_asym;
  let ring_glow = exp(-pow((r - R_BH * 1.08) / 0.0095, 2.0)) * 0.28 * dopp_asym;
  let ring_tint = occult_tint(dp.x / max(r, 0.001), EYE_UV.y);
  let ring_mask = smoothstep(R_BH * 1.02, R_BH * 1.055, r);
  col = col + mix(ring_tint, vec3<f32>(1.25, 0.12, 0.06), 0.24 * smoothstep(-0.2, 0.9, dp.x / max(r, 0.001))) * (ring_sharp + ring_glow) * flare * ring_mask;
  bloom_acc = max(bloom_acc, smoothstep(0.28, 0.75, ring_sharp + ring_glow) * ring_mask);

  bloom_acc = max(bloom_acc, smoothstep(0.65, 1.5, star_sum));

  // Strict zero-bloom alpha strictly inside R_BH * 1.05 so the obsidian disk & occult eye stay razor-pure!
  let void_cut = smoothstep(R_BH * 1.015, R_BH * 1.055, r);
  if (r < R_BH) {
    col = vec3<f32>(0.00010, 0.00010, 0.00018);
  }
  return vec4<f32>(max(col, vec3<f32>(0.00010)), clamp(bloom_acc * void_cut, 0.0, 1.0));
}

struct StreamOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) lum: f32,
  @location(2) tint: vec3<f32>,
  @location(3) dp: vec2<f32>,
};

@vertex
fn vs_stream(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StreamOut {
  let n_strands = 480u;
  let n_segs = 84u;
  let s_i = iid % n_strands;
  let d_i = iid / n_strands;

  let t = u.u0.x;
  let swirl = clamp(u.u1.y, 0.2, 2.0);
  let df = f32(d_i) / f32(n_segs);
  let seed = hash21(vec2<f32>(f32(s_i) * 1.17, 4.93));
  let seed2 = hash21(vec2<f32>(f32(s_i) * 2.41, 13.37));
  let j_d = hash21(vec2<f32>(f32(s_i) * 0.37, f32(d_i) * 2.13));

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let sc = res.x / 864.0;

  var px = 0.0;
  var py = 0.0;
  var tang = vec2<f32>(0.0, -1.0);
  var brightness = 0.0;
  var len_s = 5.6 * sc;
  var wid_s = 0.50 * sc;
  var tint = vec3<f32>(0.88, 0.96, 1.08);

  if (s_i < 176u) {
    // Population 1: ACCELERATING INFALLING spiral ether streams plunging INTO R_BH!
    let k = (f32(s_i) + seed * 0.85) / 176.0;
    let speed = 0.044 + 0.036 * seed2;
    let prog = fract(df + seed * 1.37 - t * speed * swirl);
    let r = R_BH * 1.05 + pow(prog, 1.62) * 0.195;
    let twist = pow(prog, 0.72) * 4.95;
    let a = k * TAU + twist - t * (0.16 + 0.08 * seed2) * swirl;
    let dx = cos(a) * r;
    let dy = sin(a) * r;
    let hw_h = col_half_width_uv(EYE_UV.y + dy) * aspect;
    px = (EYE_UV.x + dx / aspect) * res.x;
    py = (EYE_UV.y + dy) * res.y;
    let dr_dp = 1.62 * pow(max(prog, 0.001), 0.62) * 0.195;
    let da_dp = 0.72 * pow(max(prog, 0.001), -0.28) * 4.95;
    tang = normalize(vec2<f32>(-(cos(a) * dr_dp - sin(a) * r * da_dp), -(sin(a) * dr_dp + cos(a) * r * da_dp)));
    let wall_fade = smoothstep(hw_h * 1.01, hw_h * 0.82, abs(dx));
    let wisp_dash = smoothstep(0.14, 0.50, fract(prog * (8.5 + 7.0 * seed2) + seed * 5.0));
    let hero = mix(0.32, 1.95, step(0.78, seed2));
    let env = (1.0 - smoothstep(0.68, 0.99, prog)) * smoothstep(0.0, 0.04, prog);
    brightness = (0.14 + 0.58 * pow(1.0 - prog, 1.65)) * wall_fade * mix(0.24, 1.0, wisp_dash) * env * hero;
    len_s = (6.6 + 6.8 * (1.0 - prog * 0.45)) * sc;
    wid_s = mix(0.38, 0.76, seed2 * seed2) * sc;
    tint = occult_tint(dx / max(r, 0.001), EYE_UV.y + dy);
    if (seed > 0.78) {
      tint = vec3<f32>(1.45, 0.02, 0.01);
      brightness = brightness * 1.25;
    }
  } else if (s_i < 432u) {
    // Population 2: UPWARD-SUCKED ETHER TENDRILS peeling smoothly off the bottom ether sea
    // and pinching smoothly INTO the gothic waist (ZERO outer horns, ZERO center sign seam!).
    let idx = f32(s_i - 176u);
    let k = ((idx + seed * 0.92) / 256.0) * 2.0 - 1.0;
    let speed = 0.072 + 0.058 * seed2;
    let prog = fract(df + seed * 2.71 - t * speed * swirl);
    // Negative t pulls prog: 1.0 -> 0.0, smoothly whipping ether UP past y=0.48 into the vortex spiral!
    let dist_y = 0.015 + pow(prog, 1.30) * 0.59;
    let y_uv = EYE_UV.y + dist_y;
    let hw_uv = col_half_width_uv(y_uv);
    let curl = sin(prog * (9.2 + 5.0 * seed2) + k * 8.2 + seed * TAU) * (0.004 + 0.028 * prog * prog);
    let k_shaped = sign(k) * mix(abs(k), pow(abs(k), 0.76), smoothstep(0.52, 0.98, y_uv));
    // Pinch INWARD smoothly into the horizon flank + gentle vortex wrap (zero flat seam at y=0.48!).
    let pinch_in = mix(0.24, 0.98, smoothstep(0.025, 0.25, dist_y));
    let swirl_in = exp(-dist_y * 7.2) * 0.048;
    let x_uv = 0.5 + k_shaped * hw_uv * pinch_in + curl * pinch_in + swirl_in * (0.25 + 0.75 * k_shaped);

    let dhw = (col_half_width_uv(y_uv + 0.008) - hw_uv) / 0.008;
    let dcurl = cos(prog * (9.2 + 5.0 * seed2) + k * 8.2 + seed * TAU) * 0.030 * pinch_in;
    tang = normalize(vec2<f32>(-((k_shaped * dhw * pinch_in + dcurl) * aspect - swirl_in * 7.2 * aspect), -1.0));
    px = x_uv * res.x;
    py = y_uv * res.y;

    let r_cut = length(vec2<f32>((x_uv - EYE_UV.x) * aspect, y_uv - EYE_UV.y));
    let bh_clear = smoothstep(R_BH * 1.04, R_BH * 1.18, r_cut) * smoothstep(0.0, 0.14, prog);
    let hero = mix(0.28, 1.95, step(0.76, seed2));
    let shoulder = 0.56 + 0.68 * pow(abs(k), 1.8) * smoothstep(0.56, 0.92, y_uv);
    let wisp = smoothstep(0.12, 0.46, fract(prog * (10.0 + 8.0 * seed) + seed2 * 6.0));
    // Clear individual ribbons peeling off bottom ridges & accelerating taut up into the neck.
    let peel_glow = 0.42 + 0.95 * pow(smoothstep(0.68, 1.0, y_uv), 1.2) + 0.68 * exp(-pow((y_uv - 0.54) / 0.085, 2.0));
    brightness = 0.14 * peel_glow * shoulder * mix(0.24, 1.0, wisp) * hero * bh_clear;
    let stretch = mix(1.90, 0.72, smoothstep(0.05, 0.62, prog));
    len_s = (6.6 * stretch + 2.8 * j_d) * sc;
    wid_s = mix(0.36, 0.74, seed2 * seed2) * sc;
    tint = occult_tint(k_shaped, y_uv);
    if (seed > 0.80) {
      tint = vec3<f32>(1.55, 0.02, 0.01);
      brightness = brightness * 1.15;
    } else if (seed < 0.24) {
      tint = vec3<f32>(0.36, 0.94, 1.42);
      brightness = brightness * 1.05;
    }
  } else {
    // Population 3: Infalling equatorial plasma sparks + slowly descending upper-chamber stardust ash.
    let idx = f32(s_i - 432u);
    if (s_i < 456u) {
      let side = select(-1.0, 1.0, (s_i % 2u) == 0u);
      let prog = fract(df + seed * 3.1 - t * (0.095 + 0.075 * seed2) * swirl);
      let dist = R_BH * 1.18 + pow(prog, 1.48) * (0.58 * aspect);
      let spread = (fract(j_d * 13.37 + seed * 5.9) - 0.5) * (0.008 + 0.024 * prog);
      px = (EYE_UV.x + side * dist / aspect) * res.x;
      py = (EYE_UV.y + spread) * res.y;
      tang = vec2<f32>(-side, 0.0);
      len_s = (1.5 + 2.6 * (1.0 - prog)) * sc;
      wid_s = (0.56 + 0.42 * j_d) * sc;
      brightness = (0.30 + 1.25 * pow(1.0 - prog, 1.7)) * step(0.42, j_d);
      tint = occult_tint(side * 0.9, EYE_UV.y);
    } else {
      let prog = fract(df + seed * 4.7 + t * (0.028 + 0.032 * seed2) * swirl);
      let x_uv = 0.5 + (hash21(vec2<f32>(idx * 3.1, f32(d_i) * 1.7)) - 0.5) * 0.39;
      let y_uv = prog * (EYE_UV.y - R_BH * 1.22);
      px = x_uv * res.x;
      py = y_uv * res.y;
      tang = vec2<f32>(0.0, 1.0);
      len_s = (0.80 + 1.25 * prog) * sc;
      wid_s = (0.58 + 0.58 * j_d) * sc;
      brightness = (0.24 + 0.92 * pow(j_d, 2.2)) * smoothstep(0.0, 0.36, y_uv);
      tint = occult_tint((x_uv - 0.5) * 2.8, y_uv);
    }
  }

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let perp = vec2<f32>(-tang.y, tang.x);
  let fp = vec2<f32>(px, py) + tang * (qx * len_s) + perp * (qy * wid_s);
  let uv_f = fp / res;
  let ndc = vec2<f32>(uv_f.x * 2.0 - 1.0, 1.0 - uv_f.y * 2.0);
  var o: StreamOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.lum = brightness;
  o.tint = tint;
  o.dp = vec2<f32>((uv_f.x - EYE_UV.x) * aspect, uv_f.y - EYE_UV.y);
  return o;
}

@fragment
fn fs_stream(in: StreamOut) -> @location(0) vec4<f32> {
  // Never bleed additive color or selective-bloom alpha inside the obsidian event horizon!
  if (dot(in.dp, in.dp) < R_BH * R_BH * 1.06) { discard; }
  let profile = exp(-in.local.y * in.local.y * 6.0) * exp(-in.local.x * in.local.x * 1.65);
  if (profile < 0.018) { discard; }
  let e = profile * in.lum;
  return vec4<f32>(in.tint * e, clamp(e * 0.95, 0.0, 1.0));
}

// Pass 3: Razor-sharp zero-bloom abyssal obsidian disk + gothic occult All-Seeing Eye (alpha blend=zero/one!).
struct EyeOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) dp: vec2<f32>,
};

@vertex
fn vs_eye(@builtin(vertex_index) vid: u32) -> EyeOut {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }
  let rad = R_BH * 1.12;
  let dp = vec2<f32>(qx * rad, qy * rad);
  let uv = EYE_UV + vec2<f32>(dp.x / aspect, dp.y);
  var o: EyeOut;
  o.pos = vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
  o.dp = dp;
  return o;
}

@fragment
fn fs_eye(in: EyeOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let px_h = 1.0 / max(res.y, 1.0);
  let dp = in.dp;
  let r = length(dp);
  let fw_r = max(fwidth(r), px_h);

  let breathe = 1.0 + 0.024 * sin(t * 1.45);
  let gaze = vec2<f32>(0.0014 * sin(t * 0.72), 0.0005 * cos(t * 0.54));

  // Pure mirror-black obsidian disk (selectiveBloom alpha=0 from fs_bg -> razor crisp zero fog!).
  let disk_a = smoothstep(R_BH + fw_r * 0.85, R_BH - fw_r * 0.85, r);
  var col = vec3<f32>(0.00008, 0.00008, 0.00014);

  // Gothic occult All-Seeing Eye: sculpted silver almond, delicate antique-gold alternating lash needles,
  // molten arterial-crimson iris, breathing vertical-slit abyssal pupil.
  let ex = dp.x / 0.0285;
  let ey = dp.y / (0.0128 * breathe);
  let eye_curve = max(0.0, 1.0 - ex * ex);
  let lid_y = pow(eye_curve, 0.84) * 0.88;
  let d_lid = abs(ey) - lid_y;
  let fw_lid = max(fwidth(d_lid), 0.048);

  let inside_eye = smoothstep(fw_lid, -fw_lid, d_lid) * step(abs(ex), 1.02);
  let sphere_z = sqrt(max(0.06, 1.0 - ex * ex * 0.55 - ey * ey * 0.45));
  let sclera_col = vec3<f32>(0.92, 0.94, 0.99) * (0.64 + 0.56 * sphere_z);

  let outer_lid_d = abs(abs(ey) - (lid_y + 0.30));
  let outer_lid = exp(-pow(outer_lid_d / 0.056, 2.0)) * smoothstep(1.06, 0.74, abs(ex)) * 0.98;
  let inner_rim = exp(-pow(d_lid / 0.062, 2.0)) * smoothstep(1.03, 0.86, abs(ex)) * 1.25;

  // Delicate alternating long/short gothic sunburst needles etched into the obsidian socket.
  let eye_ang = atan2(dp.y, dp.x);
  let ray_long = pow(max(0.0, cos(eye_ang * 12.0)), 36.0) * exp(-pow((r - R_BH * 0.62) / 0.010, 2.0));
  let ray_short = pow(max(0.0, -cos(eye_ang * 12.0)), 52.0) * exp(-pow((r - R_BH * 0.58) / 0.0055, 2.0)) * 0.72;
  let ray_env = smoothstep(0.32, 0.82, abs(sin(eye_ang))) * (1.0 - inside_eye);

  // Fiery arterial-crimson fibrous iris surrounding a hypnotic abyssal slit-round occult pupil.
  let ip = (dp - gaze) / vec2<f32>(0.0098, 0.0098);
  let ir = length(ip);
  let fw_ir = max(fwidth(ir), 0.055);
  let ia = atan2(ip.y, ip.x);
  let limbal = smoothstep(0.97 + fw_ir, 0.97 - fw_ir, ir) * smoothstep(0.78 - fw_ir, 0.78 + fw_ir, ir);
  let iris_fibers = 0.58 + 0.42 * sin(ia * 28.0 + sin(ia * 6.0) * 1.6);
  let iris_ring = smoothstep(0.78 + fw_ir, 0.78 - fw_ir, ir) * smoothstep(0.28 - fw_ir, 0.28 + fw_ir, ir);
  let slit_w = 0.36 - 0.10 * sin(t * 1.25);
  let pupil_d = length(vec2<f32>(ip.x / max(slit_w, 0.20), ip.y / 0.56));
  let pupil_mask = smoothstep(1.0 + fw_ir * 2.0, 1.0 - fw_ir * 2.0, pupil_d);
  let catch_d = length(dp - gaze - vec2<f32>(-0.0020, -0.0019));
  let catchlight = exp(-pow(catch_d / 0.0011, 2.0)) * 4.4;

  var eye_rgb = sclera_col * inside_eye;
  eye_rgb = mix(eye_rgb, vec3<f32>(0.00010, 0.00008, 0.00014), limbal * inside_eye);
  let iris_grad = smoothstep(0.28, 0.78, ir);
  let iris_col = mix(vec3<f32>(1.75, 0.08, 0.02), vec3<f32>(0.50, 0.0, 0.0), iris_grad) * iris_fibers;
  eye_rgb = mix(eye_rgb, iris_col, iris_ring * inside_eye);
  eye_rgb = mix(eye_rgb, vec3<f32>(0.00008, 0.00008, 0.00014), pupil_mask * inside_eye);
  eye_rgb = eye_rgb + vec3<f32>(0.90, 0.95, 1.03) * max(inner_rim, outer_lid) * 0.95;
  eye_rgb = eye_rgb + vec3<f32>(1.15, 0.84, 0.48) * (ray_long + ray_short) * ray_env * 0.52;
  eye_rgb = eye_rgb + vec3<f32>(1.0, 0.99, 0.98) * catchlight * inside_eye;
  col = col + eye_rgb * (0.96 + 0.04 * sin(t * 2.1));

  // Whispered rotating occult sigil hairline etched inside the obsidian rim (zero bloom!).
  let inner_sigil = exp(-pow((r - R_BH * 0.90) / max(px_h * 0.55, fw_r * 0.48), 2.0)) * 0.24;
  col = col + vec3<f32>(0.82, 0.14, 0.08) * inner_sigil * (0.35 + 0.65 * sin(eye_ang * 12.0 - t * 0.9 * u.u1.y));

  return vec4<f32>(col * disk_a, disk_a);
}
