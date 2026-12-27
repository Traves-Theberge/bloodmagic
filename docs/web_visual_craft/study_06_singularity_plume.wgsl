// SPDX-License-Identifier: MIT
// Study 06 — Singularity Plume (Gravitational lensing monolith, stark obsidian-and-silver
// engraved logarithmic vortex, 39,424 AA flowing root streamlines, organic warped sea-foam canopy,
// velvety BloodMagic ruby shadow aura, Doppler cyan/amber accents & occluded abyssal eye).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=flare, p1=swirl, p2=star_density, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const EYE_UV: vec2<f32> = vec2<f32>(0.500, 0.454);
const R_BH: f32 = 0.0495;
const COL_HALF_UV: f32 = 0.200;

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
  return 0.62 * vnoise(p_in) + 0.38 * vnoise(r * p_in * 2.11 + vec2<f32>(7.1, 13.7));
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

fn col_half_width_uv(y_uv: f32) -> f32 {
  let s = max(0.0, y_uv - 0.525) / 0.345;
  return COL_HALF_UV + 0.38 * s * s * s * (0.62 + 0.38 * s);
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
  let sz = mix(0.036, 0.070, h2 * h2);
  let core = exp(-(d * d) / (sz * sz));
  let mag = (h.x - thresh) / max(1.0 - thresh, 0.001);
  let twinkle = 0.80 + 0.20 * sin(t * (1.2 + 3.0 * h.y) + h2 * TAU);
  return core * (0.30 + 2.05 * pow(mag, 1.45)) * twinkle;
}

// Bone-silver engraving with delicate Doppler beaming (ice-cyan approaching, warm amber receding).
fn doppler_tint(x_rel: f32) -> vec3<f32> {
  let side = clamp(x_rel, -1.0, 1.0);
  let cold = vec3<f32>(0.78, 0.96, 1.24);
  let warm = vec3<f32>(1.20, 0.87, 0.74);
  let silver = vec3<f32>(0.985, 0.992, 1.005);
  let w = smoothstep(0.18, 0.95, abs(side));
  return mix(silver, select(cold, warm, side > 0.0), w * 0.24);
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

  // Weak-field Einstein gravitational deflection for background starfields.
  let lens_str = (R_BH * R_BH * 1.32) / max(r * r, R_BH * R_BH * 0.90);
  let lens_uv = EYE_UV + vec2<f32>(dp.x / aspect, dp.y) * (1.0 - lens_str * 0.56);

  // Monolith shaft profile & razor-thin stippled silver copperplate rails.
  let hw_uv = col_half_width_uv(uv.y);
  let dx_h = abs(uv.x - 0.5) * aspect;
  let hw_h = hw_uv * aspect;
  let fw_rail = max(fwidth(dx_h - hw_h), px_h);
  let inside_col = smoothstep(hw_h + fw_rail * 1.4, hw_h - fw_rail * 1.4, dx_h);
  let rail_line = exp(-pow(abs(dx_h - hw_h) / max(px_h * 0.62, fw_rail * 0.52), 2.0));
  let rail_stip = 0.52 + 0.48 * vnoise(vec2<f32>(uv.y * 260.0, uv.x * 37.0));
  let rail_vis = smoothstep(0.64, 0.46, uv.y);

  // Pure abyssal obsidian void sky (keeps crisp white etching and deep ruby shadow accents luminous).
  var col = vec3<f32>(0.0003, 0.0003, 0.0005);

  let rail_tint = doppler_tint((uv.x - 0.5) * 2.4);
  col = col + rail_tint * rail_line * rail_stip * rail_vis * (0.20 + 0.36 * smoothstep(0.0, 0.40, uv.y));

  // Pinpoint multi-scale Einstein-lensed starfield (denser inside upper column shaft).
  let upper_shaft = inside_col * smoothstep(0.49, 0.02, uv.y);
  let s_outer = star_layer(lens_uv, aspect, 68.0, 0.962 - 0.016 * (stars_d - 1.0), t, 1.3);
  var star_sum = s_outer * 0.72;
  if (uv.y < 0.52) {
    let s_bg2 = star_layer(lens_uv, aspect, 128.0, 0.970 - 0.012 * (stars_d - 1.0), t, 7.9);
    star_sum = star_sum + s_bg2 * 0.48;
    if (upper_shaft > 0.01) {
      let crown_d = smoothstep(0.02, 0.40, uv.y);
      let s_c1 = star_layer(lens_uv, aspect, 108.0, 0.862 - 0.045 * (stars_d - 1.0) - 0.075 * crown_d, t, 3.7);
      let s_c2 = star_layer(lens_uv, aspect, 198.0, 0.855 - 0.040 * (stars_d - 1.0) - 0.085 * crown_d, t, 11.4);
      star_sum = star_sum + upper_shaft * (s_c1 * (0.42 + 0.68 * crown_d) + s_c2 * (0.30 + 0.64 * crown_d));
    }
  } else {
    let s_lo = star_layer(lens_uv, aspect, 106.0, 0.974 - 0.010 * (stars_d - 1.0), t, 5.1) * (1.0 - inside_col);
    star_sum = star_sum + s_lo * 0.56;
  }
  col = col + doppler_tint(dp.x * 2.1) * star_sum;

  // Restrained BloodMagic velvet-crimson aura tucked strictly inside the dark inner corona & throat shadow
  // (below bloom_threshold=0.40 so blacks stay abyssal ruby, never salmon or pink fog!).
  let outer_bh = smoothstep(R_BH * 1.02, R_BH * 1.14, r);
  let ruby_corona = exp(-pow((r - R_BH * 1.50) / 0.058, 2.0)) * outer_bh * inside_col;
  let ruby_plume = exp(-pow(dx_h / 0.115, 2.0)) * smoothstep(0.50, 0.62, uv.y) * smoothstep(0.84, 0.60, uv.y);
  let ruby_mod = 0.50 + 0.50 * vnoise(vec2<f32>(dp.x * 18.0, dp.y * 15.0 - t * 0.25));
  col = col + vec3<f32>(0.095, 0.0, 0.0) * (ruby_corona * 0.62 + ruby_plume * 0.44) * ruby_mod;

  // Subtle organic stippled vortex halo (zero periodic rings; streamlines carry the sharp etching).
  let r_gap = max(r - R_BH, 0.0);
  let spiral_bed = exp(-r_gap * 22.0) * outer_bh * inside_col;
  let swirl_n = vnoise(vec2<f32>(cos(ang + r_gap * 26.0) * 18.0, sin(ang + r_gap * 26.0) * 18.0 - t * 0.4 * swirl));
  let fine_grain = hash21(floor(uv * res));
  let stip_bed = spiral_bed * (0.025 + 0.16 * swirl_n * smoothstep(0.45, 0.98, fine_grain));
  col = col + doppler_tint(dp.x * 6.0) * stip_bed * flare;

  // Lower flare shoulder stipple highlight (crisp white-on-obsidian pointillism framing the roots).
  let plume_env = inside_col * smoothstep(0.52, 0.68, uv.y);
  if (plume_env > 0.01) {
    let x_norm = clamp(dp.x / max(hw_h, 0.02), -1.2, 1.2);
    let edge_gather = pow(clamp(abs(x_norm), 0.0, 1.0), 3.4) * smoothstep(0.56, 0.78, uv.y) * smoothstep(0.96, 0.74, uv.y);
    let dust_s = smoothstep(0.70, 0.99, fine_grain) * edge_gather * 0.56;
    col = col + doppler_tint(x_norm) * dust_s;
  }

  // Seamless organic warped cosmic sea-foam lace across the bottom canopy (NO hard cutoff, NO red tile floor!).
  if (uv.y > 0.68) {
    let bot_t = smoothstep(0.68, 0.995, uv.y);
    let lace_env = pow(bot_t, 1.45) * inside_col;
    if (lace_env > 0.004) {
      let x_norm = clamp(dp.x / max(hw_h, 0.02), -1.2, 1.2);
      // Heavy flowing domain warp bends cellular lace along the outward root sweep!
      let drift = vec2<f32>(sign(dp.x) * 0.08 * t * swirl, -0.10 * t * swirl);
      let spread = 1.0 + 0.35 * (1.0 - bot_t);
      let lp = vec2<f32>((uv.x - 0.5) * aspect * 46.0 * spread, (uv.y - 0.68) * 96.0 + abs(uv.x - 0.5) * 14.0) + drift;
      let w1 = fbm2(lp * 0.24 + vec2<f32>(1.7, 3.3)) - 0.5;
      let w2 = fbm2(lp * 0.28 + vec2<f32>(9.4, 5.1)) - 0.5;
      let ve = voro_edge(lp + vec2<f32>(w1 * 2.15, w2 * 1.45));
      // Organic stippled white-ink ridges surging brighter toward the bottom border over dark obsidian voids.
      let ridge = 1.0 - smoothstep(0.015, 0.145, ve.x);
      let stip = smoothstep(0.14, 0.90, vnoise(lp * 4.8 + vec2<f32>(3.1, 7.7)));
      let surge = smoothstep(0.76, 1.0, uv.y);
      let foam_val = lace_env * ridge * (0.38 + 0.92 * stip) * (0.42 + 1.45 * surge);
      // Extra fine horizontal spray lace right along the bottom edge so highlights sparkle like reference surf!
      let surf = smoothstep(0.84, 1.0, uv.y) * smoothstep(0.28, 0.92, vnoise(vec2<f32>(lp.x * 2.2 + w1 * 3.0, lp.y * 3.4))) * (0.28 + 0.62 * ridge) * inside_col;
      col = col + doppler_tint(x_norm * 0.65) * (foam_val + surf * 0.68);
      // Subtle dark-obsidian ruby undertone strictly in deep center pockets (keeps foam pure obsidian + silver!).
      let pocket_ruby = (1.0 - ridge) * exp(-pow(x_norm * 1.4, 2.0)) * (1.0 - surge * 0.65) * lace_env;
      col = col + vec3<f32>(0.052, 0.0, 0.0) * pocket_ruby * (0.45 + 0.55 * ve.y);
    }
  }

  // Razor-thin incandescent horizontal relativistic spike (kept tight & crisp to prevent black-hole bloom flood).
  let beam_y = abs(dp.y);
  let fw_beam = max(fwidth(beam_y), px_h);
  let beam_core = exp(-pow(beam_y / max(px_h * 0.58, fw_beam * 0.52), 2.0)) * (0.46 + 1.35 * exp(-abs(dp.x) * 9.0));
  let beam_tight = exp(-pow(beam_y / 0.0018, 2.0)) * (0.04 + 0.28 * exp(-abs(dp.x) * 7.5));
  let pinch_mask = smoothstep(R_BH * 1.12, R_BH * 1.28, abs(dp.x));
  let pinch = exp(-pow((abs(dp.x) - R_BH * 1.28) / 0.020, 2.0)) * exp(-pow(beam_y / 0.0038, 2.0)) * 0.48 * pinch_mask;
  // Crisp diamond diffraction star on extreme left horizon anchor.
  let kp = uv - vec2<f32>(0.010, EYE_UV.y);
  let left_knot = exp(-dot(kp, kp) / 0.000012) * 0.92 + exp(-abs(kp.y) / 0.0016 - abs(kp.x) / 0.013) * 0.34 + exp(-abs(kp.x) / 0.0013 - abs(kp.y) / 0.011) * 0.24;
  let jet_tint = doppler_tint(dp.x * 2.8);
  let jet_cut = smoothstep(R_BH * 1.06, R_BH * 1.16, r);
  col = col + jet_tint * (beam_core + beam_tight + pinch + left_knot) * flare * jet_cut;

  // Razor-thin jewel photon ring (minimal integrated area -> silky whisper halo, ZERO gray disk fog!).
  let dopp_asym = 1.0 + 0.22 * cos(ang + 2.65);
  let ring_sharp = exp(-pow((r - R_BH * 1.02) / 0.0015, 2.0)) * 0.96 * dopp_asym;
  let ring_mask = smoothstep(R_BH * 1.005, R_BH * 1.03, r);
  col = col + doppler_tint(dp.x / max(r, 0.001)) * ring_sharp * flare * ring_mask;

  if (r < R_BH) {
    col = vec3<f32>(0.0002, 0.0002, 0.0003);
  }
  return vec4<f32>(max(col, vec3<f32>(0.0002)), 1.0);
}

struct StreamOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) lum: f32,
  @location(2) tint: vec3<f32>,
};

@vertex
fn vs_stream(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StreamOut {
  let n_strands = 448u;
  let n_segs = 88u;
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
  var tang = vec2<f32>(0.0, 1.0);
  var brightness = 0.0;
  var len_s = 5.0 * sc;
  var wid_s = 0.54 * sc;
  var tint = vec3<f32>(0.985, 0.992, 1.01);

  if (s_i < 164u) {
    // Population 1: Dense etched logarithmic spirals wrapping R_BH tightly with high-contrast silver rhythm.
    let k = (f32(s_i) + seed * 0.85) / 164.0;
    let speed = 0.026 + 0.022 * seed2;
    let prog = fract(df + seed * 1.37 + t * speed * swirl);
    let r = R_BH * 1.07 + pow(prog, 1.56) * 0.165;
    let twist = pow(prog, 0.78) * 4.65;
    let a = k * TAU + twist - t * (0.10 + 0.04 * seed2) * swirl;
    let dx = cos(a) * r;
    let dy = sin(a) * r;
    let hw_h = col_half_width_uv(EYE_UV.y + dy) * aspect;
    px = (EYE_UV.x + dx / aspect) * res.x;
    py = (EYE_UV.y + dy) * res.y;
    let dr_dp = 1.56 * pow(max(prog, 0.001), 0.56) * 0.165;
    let da_dp = 0.78 * pow(max(prog, 0.001), -0.22) * 4.65;
    tang = normalize(vec2<f32>(cos(a) * dr_dp - sin(a) * r * da_dp, sin(a) * dr_dp + cos(a) * r * da_dp));
    let wall_fade = smoothstep(hw_h * 1.01, hw_h * 0.86, abs(dx));
    let burin = smoothstep(0.18, 0.56, fract(prog * (11.0 + 9.0 * seed2) + seed * 5.0));
    let hero = mix(0.32, 1.85, step(0.75, seed2));
    let env = (1.0 - smoothstep(0.62, 0.99, prog)) * smoothstep(0.0, 0.03, prog);
    brightness = (0.14 + 0.44 * pow(1.0 - prog, 1.3)) * wall_fade * mix(0.24, 1.0, burin) * env * hero;
    len_s = (5.8 + 4.8 * (1.0 - prog * 0.42)) * sc;
    wid_s = mix(0.38, 0.72, seed2 * seed2) * sc;
    tint = doppler_tint(dx / max(r, 0.001));
    if (seed > 0.94 && prog > 0.25) {
      tint = vec3<f32>(0.44, 0.0, 0.0);
      brightness = brightness * 1.4;
    }
  } else if (s_i < 404u) {
    // Population 2: Dense sweeping root filaments exploding across the lower bell and merging into bottom surf!
    let idx = f32(s_i - 164u);
    let k = ((idx + seed * 0.92) / 240.0) * 2.0 - 1.0;
    let speed = 0.032 + 0.028 * seed2;
    let prog = fract(df + seed * 2.71 + t * speed * swirl);
    let y_uv = 0.49 + prog * 0.53;
    let hw_uv = col_half_width_uv(y_uv);
    // Feathered organic spillover past the outer bell + wide sweep across bottom 22%.
    let feather = 0.96 + 0.16 * (seed2 - 0.30) * smoothstep(0.58, 0.92, y_uv);
    let curl = sin(prog * (8.6 + 5.2 * seed2) + k * 9.0 + seed * TAU) * (0.005 + 0.026 * prog * prog);
    let k_shaped = sign(k) * mix(abs(k), pow(abs(k), 0.76), smoothstep(0.54, 0.96, y_uv));
    let x_uv = 0.5 + k_shaped * (hw_uv * feather) + curl;
    let dhw = (col_half_width_uv(y_uv + 0.008) - hw_uv) / 0.008;
    let dcurl = cos(prog * (8.6 + 5.2 * seed2) + k * 9.0 + seed * TAU) * 0.032;
    px = x_uv * res.x;
    py = y_uv * res.y;
    tang = normalize(vec2<f32>((k_shaped * dhw * feather + dcurl) * aspect, 1.0));
    let r_cut = length(vec2<f32>((x_uv - EYE_UV.x) * aspect, y_uv - EYE_UV.y));
    let bh_clear = smoothstep(R_BH * 1.15, R_BH * 1.38, r_cut);
    let hero = mix(0.32, 2.05, step(0.72, seed2));
    let shoulder = 0.65 + 0.75 * pow(abs(k), 2.0) * smoothstep(0.56, 0.90, y_uv);
    let burin = smoothstep(0.14, 0.48, fract(prog * (13.0 + 11.0 * seed) + seed2 * 6.0));
    let bot_boost = 0.42 + 1.55 * pow(smoothstep(0.54, 0.99, y_uv), 1.15);
    brightness = 0.17 * bot_boost * shoulder * mix(0.28, 1.0, burin) * hero * bh_clear * smoothstep(0.49, 0.54, y_uv);
    len_s = (6.6 + 5.8 * prog + 2.0 * j_d) * sc;
    wid_s = mix(0.38, 0.76, seed2 * seed2) * sc;
    tint = doppler_tint(k_shaped);
    if (seed > 0.945) {
      tint = vec3<f32>(0.42, 0.0, 0.0);
      brightness = brightness * 1.4;
    }
  } else {
    // Population 3: Crisp pinpoint equatorial spindrift & upper-shaft stardust motes.
    let idx = f32(s_i - 404u);
    if (s_i < 428u) {
      let side = select(-1.0, 1.0, (s_i % 2u) == 0u);
      let prog = fract(df + seed * 3.1 + t * (0.07 + 0.06 * seed2) * swirl);
      let dist = R_BH * 1.24 + pow(prog, 1.48) * (0.58 * aspect);
      let spread = (fract(j_d * 13.37 + seed * 5.9) - 0.5) * (0.008 + 0.022 * (1.0 - prog * 0.45));
      px = (EYE_UV.x + side * dist / aspect) * res.x;
      py = (EYE_UV.y + spread) * res.y;
      tang = vec2<f32>(side, 0.0);
      len_s = (0.72 + 0.85 * j_d) * sc;
      wid_s = (0.62 + 0.45 * j_d) * sc;
      brightness = (0.26 + 0.88 * pow(1.0 - prog, 1.5)) * step(0.46, j_d);
      tint = doppler_tint(side * 0.9);
    } else {
      let prog = fract(df + seed * 4.7 - t * (0.012 + 0.016 * seed2) * swirl);
      let x_uv = 0.5 + (hash21(vec2<f32>(idx * 3.1, f32(d_i) * 1.7)) - 0.5) * 0.39;
      let y_uv = prog * 0.44;
      px = x_uv * res.x;
      py = y_uv * res.y;
      tang = vec2<f32>(0.0, 1.0);
      len_s = (0.65 + 0.72 * j_d) * sc;
      wid_s = (0.65 + 0.72 * j_d) * sc;
      brightness = (0.22 + 0.72 * pow(j_d, 2.4)) * smoothstep(0.0, 0.36, y_uv);
      tint = doppler_tint((x_uv - 0.5) * 2.8);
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
  let ndc = vec2<f32>(fp.x / res.x * 2.0 - 1.0, 1.0 - fp.y / res.y * 2.0);
  var o: StreamOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.lum = brightness;
  o.tint = tint;
  return o;
}

@fragment
fn fs_stream(in: StreamOut) -> @location(0) vec4<f32> {
  let profile = exp(-in.local.y * in.local.y * 5.8) * exp(-in.local.x * in.local.x * 1.75);
  if (profile < 0.018) { discard; }
  let e = profile * in.lum;
  return vec4<f32>(in.tint * e, e);
}

// Pass 3: Pitch-black abyssal obsidian disk + ultra-thin photon seal + calibrated low-bloom All-Seeing Eye.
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
  let rad = R_BH * 1.15;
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
  let flare = clamp(u.u1.x, 0.3, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let px_h = 1.0 / max(res.y, 1.0);
  let dp = in.dp;
  let r = length(dp);
  let fw_r = max(fwidth(r), px_h);

  let breathe = 1.0 + 0.018 * sin(t * 1.35);
  let gaze = vec2<f32>(0.0010 * sin(t * 0.72), 0.0004 * cos(t * 0.54));

  // Pure obsidian black disk (zero bloom threshold breach inside -> pitch-black event horizon!).
  let disk_a = smoothstep(R_BH + fw_r * 0.85, R_BH - fw_r * 0.85, r);
  var col = vec3<f32>(0.0002, 0.0002, 0.0003);

  // Calibrated jewel-crisp engraved eye (bright silver-white at ~0.58 linear stays crisp without blooming the disk!).
  let ex = dp.x / 0.0238;
  let ey = dp.y / (0.0108 * breathe);
  let eye_curve = max(0.0, 1.0 - ex * ex);
  let lid_y = pow(eye_curve, 0.88) * 0.86;
  let d_lid = abs(ey) - lid_y;
  let fw_lid = max(fwidth(d_lid), 0.055);

  let inside_eye = smoothstep(fw_lid, -fw_lid, d_lid) * step(abs(ex), 1.02);
  let sphere_z = sqrt(max(0.05, 1.0 - ex * ex * 0.55 - ey * ey * 0.45));
  let sclera_col = vec3<f32>(0.58, 0.59, 0.61) * (0.62 + 0.48 * sphere_z);

  let outer_lid_d = abs(abs(ey) - (lid_y + 0.28));
  let outer_lid = exp(-pow(outer_lid_d / 0.068, 2.0)) * smoothstep(1.06, 0.72, abs(ex)) * 0.68;
  let inner_rim = exp(-pow(d_lid / 0.072, 2.0)) * smoothstep(1.03, 0.86, abs(ex)) * 0.72;

  let ip = (dp - gaze) / vec2<f32>(0.0085, 0.0085);
  let ir = length(ip);
  let fw_ir = max(fwidth(ir), 0.06);
  let ia = atan2(ip.y, ip.x);
  let limbal = smoothstep(0.96 + fw_ir, 0.96 - fw_ir, ir) * smoothstep(0.74 - fw_ir, 0.74 + fw_ir, ir);
  let iris_fibers = 0.74 + 0.26 * sin(ia * 26.0 + sin(ia * 7.0) * 1.4);
  let iris_ring = smoothstep(0.74 + fw_ir, 0.74 - fw_ir, ir) * smoothstep(0.40 - fw_ir, 0.40 + fw_ir, ir);
  let pupil_mask = smoothstep(0.42 + fw_ir, 0.42 - fw_ir, ir);
  let catch_d = length(dp - gaze - vec2<f32>(-0.0017, -0.0016));
  let catchlight = exp(-pow(catch_d / 0.0009, 2.0)) * 1.85;

  var eye_rgb = sclera_col * inside_eye;
  eye_rgb = mix(eye_rgb, vec3<f32>(0.0002, 0.0002, 0.0003), limbal * inside_eye);
  let iris_col = mix(vec3<f32>(0.68, 0.69, 0.71), vec3<f32>(0.36, 0.0, 0.0), 0.26) * iris_fibers;
  eye_rgb = mix(eye_rgb, iris_col, iris_ring * inside_eye);
  eye_rgb = mix(eye_rgb, vec3<f32>(0.0002, 0.0002, 0.0003), pupil_mask * inside_eye);
  eye_rgb = eye_rgb + vec3<f32>(0.64, 0.65, 0.67) * max(inner_rim, outer_lid) * 0.72;
  eye_rgb = eye_rgb + vec3<f32>(1.0, 0.99, 0.98) * catchlight * inside_eye;
  col = col + eye_rgb * (0.96 + 0.04 * sin(t * 2.1));

  // Razor-thin photon seal strictly outside R_BH (tight width keeps event horizon abyssal black!).
  let rim_e = exp(-pow((r - R_BH * 1.015) / max(px_h * 0.78, fw_r * 0.65), 2.0)) * 0.98 * flare;
  let rim_a = clamp(rim_e * 0.72, 0.0, 1.0) * (1.0 - disk_a);
  let out_a = max(disk_a, rim_a);
  let out_rgb = col * disk_a + doppler_tint(dp.x / max(r, 0.001)) * rim_e * (1.0 - disk_a);
  return vec4<f32>(out_rgb, out_a);
}
