// SPDX-License-Identifier: MIT
// Study 25 — Blood Moon Pillar: abyssal solar eclipse, dual-layer cohesive
// Worley-cumulus gothic storm cathedrals with razor backlit dome silver-lining,
// vertical bleeding light pillar with diffraction beads, sculpted obsidian-ruby
// mirrored sea, and drifting ash/ember wisps.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (intensity), p2 (detail), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct MoteOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) screen_uv: vec2<f32>,
  @location(2) info: vec4<f32>, // intensity, kind, size_norm, fade
};

const HORIZ_Y: f32 = 0.678;
const ECLIPSE_UV: vec2<f32> = vec2<f32>(0.495, 0.160);
const ECLIPSE_R: f32 = 0.082;

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn hash11(p_in: f32) -> f32 {
  var p = fract(p_in * 0.1031);
  p = p * (p + 33.33);
  p = p * (p + p);
  return fract(p);
}

// Plump rounded Worley cumulus dome primitive.
fn voro_dome(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  var f1 = 2.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let h = bm_hash22(i + g);
      let o = 0.16 + 0.68 * h;
      let d = length(g + o - f);
      f1 = min(f1, d);
    }
  }
  return clamp(1.0 - f1 * 1.15, 0.0, 1.0);
}

// Multi-scale cauliflower cumulus height (macro rounded domes + crisp serrated lace).
fn cumulus_height(p_in: vec2<f32>, t: f32) -> f32 {
  let wx = bm_vnoise(p_in * 0.62 + vec2<f32>(t * 0.012, 2.3)) - 0.5;
  let wy = bm_vnoise(p_in * 0.62 + vec2<f32>(5.9, -t * 0.010)) - 0.5;
  let p = p_in + vec2<f32>(wx, wy) * 0.36;

  let d0 = voro_dome(p * 1.45);
  let d1 = voro_dome(p * 3.15 + vec2<f32>(4.1, 1.7));
  let d2 = bm_fbm4(p * 5.2 + vec2<f32>(-2.4, 3.8));
  let r3 = 1.0 - abs(bm_vnoise(p * 13.5 + vec2<f32>(t * 0.018, 7.1)) * 2.0 - 1.0);
  let d4 = bm_vnoise(p * 26.0 - vec2<f32>(t * 0.014, 2.8));
  return d0 * 0.36 + d1 * 0.28 + d2 * 0.20 + r3 * r3 * 0.11 + d4 * 0.05;
}

// Upper canopy clouds anchored along top & upper corners — strictly negative below y=0.33!
fn upper_env(uv: vec2<f32>, t: f32) -> f32 {
  let sx = abs(uv.x - 0.5) * 2.0;
  let arch = 0.095 + 0.155 * pow(max(sx, 0.0), 1.72) + 0.022 * sin(uv.x * 8.5 + 0.5 + t * 0.03);
  let base = (arch - uv.y) * 2.65;
  let corner = smoothstep(0.64, 1.0, sx) * smoothstep(0.30, 0.02, uv.y) * 0.24;
  let d_e = length(vec2<f32>(uv.x - ECLIPSE_UV.x, (uv.y - ECLIPSE_UV.y) * 1.5));
  let clear = smoothstep(ECLIPSE_R * 1.00, ECLIPSE_R * 1.46, d_e);
  let bot_fade = smoothstep(0.34, 0.25, uv.y);
  return base + corner - (1.0 - clear) * 1.4 - (1.0 - bot_fade) * 1.4;
}

// Lower sweeping V-canyon cumulonimbus anchored firmly to horizon & outer flanks.
fn lower_env(uv: vec2<f32>, t: f32) -> f32 {
  let sx = abs(uv.x - 0.5) * 2.0;
  let asym = mix(0.032, -0.014, smoothstep(0.30, 0.70, uv.x));
  let crest = HORIZ_Y - 0.038 - 0.282 * pow(max(sx, 0.0), 1.66) + asym - 0.022 * sin(uv.x * 11.2 - t * 0.032);
  let above_h = smoothstep(HORIZ_Y + 0.003, HORIZ_Y - 0.008, uv.y);
  let body = (uv.y - crest) * 2.85;
  return body - (1.0 - above_h) * 1.8;
}

fn sample_upper(uv: vec2<f32>, t: f32) -> vec2<f32> {
  let env = upper_env(uv, t);
  if (env < -0.58) { return vec2<f32>(-0.6, 0.0); }
  let p = vec2<f32>(uv.x, uv.y * 1.5) * 4.4 + vec2<f32>(-t * 0.009, t * 0.004);
  let h = cumulus_height(p, t);
  return vec2<f32>(env + (h - 0.48) * 0.76, h);
}

fn sample_lower(uv: vec2<f32>, t: f32) -> vec2<f32> {
  let env = lower_env(uv, t);
  if (env < -0.58) { return vec2<f32>(-0.6, 0.0); }
  let drift_x = -t * 0.006 * sign(uv.x - 0.5);
  let p = vec2<f32>(uv.x, uv.y * 1.5) * 5.0 + vec2<f32>(drift_x + 2.7, 1.3);
  let h = cumulus_height(p, t);
  return vec2<f32>(env + (h - 0.48) * 0.70, h);
}

fn eval_reflection_sky(rd: vec3<f32>, t: f32) -> vec3<f32> {
  let dir = normalize(vec3<f32>(rd.x, max(rd.y, 0.001), max(rd.z, 0.05)));
  let rx = dir.x / dir.z;
  let ry = dir.y / dir.z;
  let ex = (ECLIPSE_UV.x - 0.5) * 0.6667 * 1.18;
  let ey = HORIZ_Y - ECLIPSE_UV.y;
  let d_sun = length(vec2<f32>(rx - ex, ry - ey));
  let h_glow = exp(-ry * 26.0) * (0.14 + 0.86 * exp(-abs(rx - ex) * 3.8));
  let p_refl = exp(-abs(rx - ex) * 58.0) * smoothstep(0.50, 0.0, ry) * 0.62;
  let p_core = exp(-abs(rx - ex) * 220.0) * smoothstep(0.48, 0.0, ry) * 1.95;
  let s_halo = exp(-d_sun * 8.2) * 0.30;
  let sh = 0.86 + 0.14 * sin(t * 2.0 + rx * 20.0 + ry * 12.0);
  return vec3<f32>((h_glow * 0.48 + p_refl * 0.55 + p_core * 1.05 + s_halo * 0.30) * sh, 0.0, 0.0);
}

// Nyquist-band-limited sculptural ocean: silky distant ripples swelling into bold obsidian-ruby billows.
fn sea_height(wp: vec2<f32>, foot: f32, t: f32) -> f32 {
  var h = 0.0;

  let a0 = smoothstep(5.4, 1.1, foot * 1.15);
  let p0 = wp.y * 1.55 + sin(wp.x * 0.38) * 0.40 + t * 0.85;
  let s0 = sin(p0);
  h = h + a0 * 0.036 * (1.0 - sqrt(s0 * s0 + 0.08) - 0.4);

  // Fine dense rounded billowing sea mounds matching the tactile backlit foreground relief.
  let a1 = smoothstep(3.4, 0.72, foot * 1.2);
  let v1 = voro_dome(vec2<f32>(wp.x * 1.55, wp.y * 2.25 + t * 0.46));
  h = h + a1 * 0.095 * (v1 * v1 - 0.25);

  let a2 = smoothstep(1.75, 0.38, foot * 1.25);
  let v2 = voro_dome(vec2<f32>(wp.x * 3.15 + 3.4, wp.y * 4.55 + t * 0.72));
  h = h + a2 * 0.062 * (v2 * v2 - 0.25);

  let a3 = smoothstep(0.90, 0.20, foot * 1.35);
  let n3 = bm_vnoise(vec2<f32>(wp.x * 6.4 - 1.7, wp.y * 9.5 + t * 1.08));
  let b3 = 1.0 - abs(n3 * 2.0 - 1.0);
  h = h + a3 * 0.034 * (b3 * b3 - 0.35);

  let a4 = smoothstep(0.46, 0.10, foot * 1.48);
  let n4 = bm_vnoise(vec2<f32>(wp.x * 12.8 + 5.1, wp.y * 18.8 + t * 1.45));
  h = h + a4 * 0.017 * (n4 - 0.5);

  return h;
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let inv_a = res.y / res.x;
  let uv = in.uv;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(mix(0.88, 1.20, u.u1.y), 0.5, 1.6);

  // Uniform-safe derivatives computed strictly outside branches.
  let q = vec2<f32>(uv.x - 0.5, uv.y * inv_a);
  let e_q = vec2<f32>(ECLIPSE_UV.x - 0.5, ECLIPSE_UV.y * inv_a);
  let rel_e = q - e_q;
  let d_e = length(rel_e);
  let aa_e = max(fwidth(d_e), 0.0012);
  let px_u = 1.0 / res.x;

  let v_dep_raw = max(uv.y - HORIZ_Y, 0.0012);
  let cam_h = 1.38;
  let ray_x = (uv.x - 0.5) * aspect * 1.18;
  let ray_y = HORIZ_Y - uv.y;
  let rd_raw = normalize(vec3<f32>(ray_x, ray_y, 1.0));
  let hit_t_raw = cam_h / max(-rd_raw.y, 0.0020);
  let wp_raw = vec2<f32>(rd_raw.x, rd_raw.z) * hit_t_raw;
  let sea_foot = max(length(fwidth(wp_raw)), px_u * hit_t_raw * 1.85);

  var col = vec3<f32>(0.00018, 0.0, 0.0);
  var bloom_a = 0.0;

  if (uv.y <= HORIZ_Y) {
    // 1. Pitch-black obsidian gothic void sky — glow hugs the eclipse crown & faint horizon slit.
    let horiz_gap = max(HORIZ_Y - uv.y, 0.0);
    let sun_gap = max(d_e - ECLIPSE_R, 0.0);
    let sky_sun = exp(-sun_gap * 14.5) * 0.36 + exp(-sun_gap * 6.2) * 0.06;
    let crown_bias = 0.40 + 1.05 * smoothstep(0.08, -0.88, rel_e.y / max(d_e, 1e-4));
    let sky_horiz = exp(-horiz_gap * 30.0) * (0.08 + 0.92 * exp(-abs(uv.x - ECLIPSE_UV.x) * 3.4)) * 0.22;
    col = col + vec3<f32>(sky_sun * crown_bias + sky_horiz, 0.0, 0.0);

    // 2. Delicate velvet crepuscular eclipse shafts fanning down into obsidian silence.
    let ang_e = atan2(rel_e.y, rel_e.x);
    let ray_n1 = bm_vnoise(vec2<f32>(ang_e * 13.5 + sin(t * 0.10) * 0.18, t * 0.15 + 1.4));
    let ray_n2 = bm_vnoise(vec2<f32>(ang_e * 32.0 - t * 0.07, sun_gap * 4.5 + 5.2));
    let ray_sharp = pow(max(ray_n1 * 0.58 + ray_n2 * 0.48, 0.0), 4.0);
    let ray_fan = 0.18 + 0.82 * smoothstep(-0.18, 0.92, rel_e.y / max(d_e, 1e-4));
    let ray_decay = exp(-pow(max(sun_gap / 0.125, 0.0), 1.50)) * smoothstep(-0.002, 0.008, d_e - ECLIPSE_R);
    let rays = ray_sharp * ray_fan * ray_decay * 0.30;
    col = col + vec3<f32>(rays, 0.0, 0.0);

    // 3. Turbulent fiery-crimson solar corona hugging the pitch-black eclipse edge.
    let dir_e = rel_e / max(d_e, 1e-5);
    let c_warp = bm_fbm4(dir_e * 3.6 + vec2<f32>(t * 0.18, -t * 0.13));
    let prom_uv = vec2<f32>(cos(ang_e + t * 0.09), sin(ang_e + t * 0.09)) * 5.0;
    let prom = bm_fbm4(prom_uv + vec2<f32>(sun_gap * 18.0 - t * 0.28, c_warp * 1.4));
    let rim_top = 0.65 + 1.05 * smoothstep(0.0, -0.88, dir_e.y);
    let rim_bot = 0.62 * exp(-pow(max(abs(dir_e.x) * 4.8, 0.0), 1.8)) * smoothstep(0.45, 0.99, dir_e.y);
    let corona_rim = exp(-sun_gap * 300.0) * (1.75 + 1.15 * rim_top + 2.0 * rim_bot + 0.8 * c_warp);
    let corona_inner = exp(-sun_gap * 78.0) * (0.44 + 0.88 * prom) * (0.80 + 0.45 * rim_top);
    let corona_outer = exp(-sun_gap * 24.0) * (0.11 + 0.44 * prom) * rim_top;
    let hot_edge = exp(-sun_gap * 660.0) * (1.5 + 1.3 * rim_top + 2.2 * rim_bot);
    let crown_plume = exp(-pow(max(dir_e.x * 2.8, 0.0), 2.0)) * smoothstep(-0.10, -0.95, dir_e.y) * exp(-sun_gap * 12.5) * (0.48 + 0.82 * prom);
    col = col + vec3<f32>(corona_rim * 1.50 + corona_inner * 0.82 + corona_outer * 0.28 + hot_edge * 2.35 + crown_plume * 1.15, hot_edge * 0.045, 0.0);
    bloom_a = max(bloom_a, clamp(corona_rim * 0.56 + corona_inner * 0.26 + hot_edge * 0.55 + crown_plume * 0.20, 0.0, 1.0));

    // 4. Surgical vertical bleeding light pillar & cascading diffraction beads.
    let pillar_y_min = e_q.y + ECLIPSE_R * 0.95;
    let pillar_y_max = HORIZ_Y * inv_a;
    if (q.y >= pillar_y_min - 0.02) {
      let y_frac = clamp((q.y - pillar_y_min) / max(pillar_y_max - pillar_y_min, 1e-4), 0.0, 1.0);
      let dx_p = abs(q.x - e_q.x);
      let mask_y = smoothstep(pillar_y_min - 0.008, pillar_y_min + 0.015, q.y)
                 * smoothstep(pillar_y_max + 0.003, pillar_y_max - 0.001, q.y);

      let veil_w = mix(0.0055, 0.014, pow(max(y_frac, 0.0), 1.3));
      let stria = 0.62 + 0.56 * bm_vnoise(vec2<f32>(q.x * 220.0 + 3.1, q.y * 9.5 - t * 0.85));
      let veil = exp(-dx_p / veil_w) * stria * (0.16 + 0.26 * exp(-y_frac * 3.8) + 0.10 * y_frac) * mask_y;

      let needle_w = max(0.0011, px_u * 1.02);
      let core_pulse = 0.84 + 0.16 * sin(q.y * 44.0 - t * 3.2);
      let needle = exp(-pow(max(dx_p / needle_w, 0.0), 1.7)) * (0.94 + 0.55 * exp(-y_frac * 2.2)) * core_pulse * mask_y;
      let needle_halo = exp(-dx_p / (needle_w * 4.2)) * 0.30 * mask_y;

      var beads = 0.0;
      var flares = 0.0;
      let p_len = max(pillar_y_max - pillar_y_min, 0.001);
      for (var i = 0; i < 18; i = i + 1) {
        let fi = f32(i);
        let seed_y = fract(fi * 0.6180339 + hash11(fi * 3.7 + 1.1) * 0.20);
        let spd = 0.042 + 0.036 * hash11(fi * 7.3 + 2.9);
        let by_f = fract(seed_y + t * spd);
        let by = pillar_y_min + by_f * p_len;
        let dy_b = q.y - by;
        let d_b = length(vec2<f32>(dx_p, dy_b));
        let b_rad = mix(0.0024, 0.0046, hash11(fi * 11.7 + 0.4)) * (0.85 + 0.35 * sin(t * 2.9 + fi * 1.9));
        let b_vis = smoothstep(0.0, 0.07, by_f) * smoothstep(1.0, 0.93, by_f);
        let bead_core = exp(-pow(max(d_b / b_rad, 0.0), 1.65)) * b_vis;
        let fx = exp(-abs(dx_p) * 360.0) * exp(-abs(dy_b) * 105.0);
        let fy = exp(-abs(dy_b) * 460.0) * exp(-abs(dx_p) * 180.0);
        let b_amp = 0.85 + 1.65 * pow(max(hash11(fi * 5.3 + 4.1), 0.0), 2.4);
        beads = beads + bead_core * b_amp;
        flares = flares + (fx + fy) * b_amp * 0.42 * b_vis;
      }

      let d_nex = length(vec2<f32>((q.x - e_q.x) * 0.65, (q.y - pillar_y_max) * 4.6));
      let nexus = exp(-d_nex * 48.0) * 1.05 + exp(-abs(q.y - pillar_y_max) * 240.0) * exp(-dx_p * 11.0) * 0.72;

      let pillar_r = veil * 0.38 + needle * 2.18 + needle_halo * 0.60 + beads * 3.7 + flares * 1.85 + nexus * 0.85;
      col = col + vec3<f32>(pillar_r, min(beads * 0.28 + needle * 0.06, 0.72), min(beads * 0.08, 0.24));
      bloom_a = max(bloom_a, clamp(needle * 0.42 + beads * 0.84 + flares * 0.36 + nexus * 0.22, 0.0, 1.0));
    }

    // Pure razor-black eclipse disc (zero bloom bleed).
    let disc_open = smoothstep(ECLIPSE_R - aa_e * 0.8, ECLIPSE_R + aa_e * 0.8, d_e);
    col = mix(vec3<f32>(0.00012, 0.0, 0.0), col, disc_open);
    bloom_a = bloom_a * disc_open;

    // 5. Dual-layer sculpted Worley-cumulus gothic storm cathedrals (RAZOR silver-lace rims + velvet obsidian cores!).
    let sun_vec_n = normalize(vec2<f32>(ECLIPSE_UV.x - uv.x, (ECLIPSE_UV.y - uv.y) * inv_a));
    let sun_step_uv = vec2<f32>(sun_vec_n.x, sun_vec_n.y * aspect);

    // 5a. Upper canopy billowing thunderheads.
    let uc = sample_upper(uv, t);
    if (uc.x > 0.0) {
      let c_op = smoothstep(0.0, 0.048, uc.x);
      let uc_n1 = sample_upper(uv + sun_step_uv * 0.0028, t);
      let uc_n2 = sample_upper(uv + sun_step_uv * 0.013, t);
      let uc_far = sample_upper(uv + sun_step_uv * 0.044, t);

      let slope = clamp(uc.y - uc_n1.y, 0.0, 0.20) * 12.0;
      let slope_broad = clamp(uc.y - uc_n2.y, 0.0, 0.34) * 4.4;
      let occ = exp(-max(uc_far.x, 0.0) * 3.0);
      let hairline = smoothstep(0.0, 0.018, uc.x) * exp(-max(uc.x - 0.012, 0.0) * 38.0) * exp(-max(uc_n1.x, 0.0) * 8.0);

      let prox_sun = exp(-d_e * 2.85) * 1.45 + 0.14 * exp(-abs(uv.x - ECLIPSE_UV.x) * 2.2);
      let rim = (pow(max(slope, 0.0), 1.95) * 0.72 + hairline * 2.15) * (0.28 + 0.72 * occ);
      let sub = pow(max(slope_broad, 0.0), 1.75) * (0.22 + 0.78 * occ) * (0.30 + 0.70 * smoothstep(0.42, 0.0, uc.x));
      let crown_back = exp(-pow(max((uv.x - ECLIPSE_UV.x) * 4.0, 0.0), 2.0)) * smoothstep(0.17, 0.0, uv.y) * (0.22 + 0.78 * occ);

      let belly = 0.0014 + 0.008 * smoothstep(0.25, 0.90, uc.y);
      let uc_r = belly + (sub * 0.34 + rim * 2.05) * prox_sun + crown_back * (0.14 + 0.85 * rim);
      let uc_g = smoothstep(2.2, 5.2, uc_r) * 0.065 * crown_back;
      col = mix(col, vec3<f32>(uc_r, uc_g, 0.0), c_op);
      let uc_bloom = clamp(smoothstep(1.45, 3.2, uc_r) * 0.30 * c_op, 0.0, 0.56);
      bloom_a = mix(bloom_a, uc_bloom, c_op);
    }

    // 5b. Lower V-canyon cumulonimbus banks (open mid-sky flanks, razor fiery crown lace!).
    let lc = sample_lower(uv, t);
    if (lc.x > 0.0) {
      let c_op = smoothstep(0.0, 0.042, lc.x);
      let lc_n1 = sample_lower(uv + sun_step_uv * 0.0026, t);
      let lc_n2 = sample_lower(uv + sun_step_uv * 0.012, t);
      let lc_far = sample_lower(uv + sun_step_uv * 0.046, t);

      let slope = clamp(lc.y - lc_n1.y, 0.0, 0.20) * 13.0;
      let slope_broad = clamp(lc.y - lc_n2.y, 0.0, 0.34) * 4.6;
      let occ = exp(-max(lc_far.x, 0.0) * 3.1);
      let spark = 0.52 + 0.95 * bm_vnoise(vec2<f32>(uv.x, uv.y * inv_a) * 44.0 + vec2<f32>(t * 0.02, 1.3));
      let hairline = smoothstep(0.0, 0.016, lc.x) * exp(-max(lc.x - 0.010, 0.0) * 44.0) * exp(-max(lc_n1.x, 0.0) * 8.5) * spark;

      let prox = 0.44 + 0.85 * exp(-abs(uv.x - ECLIPSE_UV.x) * 1.42);
      let internal_rim = pow(max(slope, 0.0), 2.1) * (0.24 + 0.76 * occ) * 0.96;
      let sub = pow(max(slope_broad, 0.0), 1.8) * (0.18 + 0.82 * occ) * 0.24;
      let base_haze = exp(-max(HORIZ_Y - uv.y, 0.0) * 44.0) * 0.08;
      let belly = 0.0014 + 0.007 * smoothstep(0.25, 0.90, lc.y);

      let lc_r = belly + base_haze + (sub + internal_rim + hairline * 2.55) * prox;
      let lc_g = pow(max(hairline * prox, 0.0), 1.9) * 0.062;
      col = mix(col, vec3<f32>(lc_r, lc_g, 0.0), c_op);
      let lc_bloom = clamp(smoothstep(1.45, 3.2, lc_r) * 0.32 * c_op, 0.0, 0.56);
      bloom_a = mix(bloom_a, lc_bloom, c_op);
    }

    col = mix(vec3<f32>(0.00012, 0.0, 0.0), col, disc_open);
    bloom_a = bloom_a * disc_open;
  } else {
    // 6. Sculptural backlit billow blood sea (obsidian troughs, crisp crimson crests, Nyquist AA).
    let eps = max(sea_foot * 0.35, 0.0038);
    let h_c = sea_height(wp_raw, sea_foot, t);
    let h_x = sea_height(wp_raw + vec2<f32>(eps, 0.0), sea_foot, t);
    let h_z = sea_height(wp_raw + vec2<f32>(0.0, eps), sea_foot, t);
    let norm_scale = mix(0.95, 2.20, smoothstep(0.01, 0.24, v_dep_raw));
    let n_sea = normalize(vec3<f32>((h_c - h_x) * norm_scale / eps, 1.0, (h_c - h_z) * norm_scale / eps));

    let view_dir = -rd_raw;
    let ndotv = max(dot(n_sea, view_dir), 0.001);
    let fres = clamp(0.025 + 0.975 * pow(max(1.0 - ndotv, 0.0), 4.6), 0.0, 1.0);

    let refl_rd = reflect(rd_raw, n_sea);
    let refl_col = eval_reflection_sky(refl_rd, t);

    let l_horiz = normalize(vec3<f32>((ECLIPSE_UV.x - 0.5) * 0.65, 0.042, 1.0));
    let l_sun = normalize(vec3<f32>((ECLIPSE_UV.x - 0.5) * 0.65, 0.24, 1.0));
    let h_vec_h = normalize(l_horiz + view_dir);
    let h_vec_s = normalize(l_sun + view_dir);

    let mer_dx = abs(uv.x - ECLIPSE_UV.x);
    let spec_pin = pow(max(dot(n_sea, h_vec_h), 0.0), 112.0) * 3.15;
    let spec_mid = pow(max(dot(n_sea, h_vec_s), 0.0), 32.0) * 0.72;

    let mer_w = mix(0.018, 0.12, pow(max(v_dep_raw / 0.33, 0.0), 0.82));
    let mer_mask = exp(-pow(max(mer_dx / mer_w, 0.0), 1.65));
    let face_sun = pow(max(dot(n_sea, normalize(vec3<f32>(0.0, 0.36, 0.93))), 0.0), 6.5);
    let mer_glint = face_sun * mer_mask * 2.1;

    let crest_h = smoothstep(-0.010, 0.105, h_c);
    let rim_back = pow(max(smoothstep(0.08, -0.46, n_sea.z), 0.0), 1.9);
    let near_boost = smoothstep(0.0, 0.18, v_dep_raw);
    let crest_rim = crest_h * rim_back * (0.28 + 1.08 * exp(-mer_dx * 2.3)) * (0.40 + 1.52 * near_boost);

    let far_sheet = exp(-v_dep_raw * 24.0) * (0.18 + 0.92 * exp(-mer_dx * 3.1));
    let seam_line = exp(-v_dep_raw * 185.0) * (0.42 + 1.45 * exp(-mer_dx * 6.0));

    let side_vig = mix(1.0, 0.34, smoothstep(0.18, 0.72, mer_dx * (0.92 + v_dep_raw * 0.95)));
    let near_shadow = mix(1.0, smoothstep(-0.042, 0.058, h_c) * 0.92 + 0.08, smoothstep(0.07, 0.25, v_dep_raw));

    let sea_base = 0.0003 + refl_col.r * fres * 0.72 * (0.28 + 0.72 * crest_h);
    let sea_hi = (spec_pin + spec_mid) * (0.28 + 0.92 * exp(-mer_dx * 2.8)) + mer_glint * 0.85 + crest_rim * 1.42;
    let sea_r = (sea_base + sea_hi * near_shadow + far_sheet * 0.72 + seam_line) * side_vig;

    col = vec3<f32>(sea_r, smoothstep(2.4, 5.8, sea_r) * 0.045, 0.0);
    let crest_bloom = smoothstep(1.35, 3.2, sea_r) * (0.30 + 0.42 * mer_mask + 0.28 * seam_line);
    bloom_a = clamp(crest_bloom, 0.0, 0.72);
  }

  let seam_dist = abs(uv.y - HORIZ_Y);
  let seam_mist = exp(-seam_dist * 150.0) * (0.10 + 0.68 * exp(-abs(uv.x - ECLIPSE_UV.x) * 4.4));
  col = col + vec3<f32>(seam_mist * 0.28, 0.0, 0.0);
  bloom_a = max(bloom_a, clamp(seam_mist * 0.20, 0.0, 0.40));

  let vig_x = smoothstep(1.04, 0.34, abs(uv.x - 0.5) * 2.0);
  let vig_bot = smoothstep(1.08, 0.85, uv.y);
  col = col * mix(0.64, 1.0, vig_x) * mix(0.68, 1.0, vig_bot) * intensity;

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}

// Pass 2: 260 instanced drifting ash/embers, meridian light sparks, and sea mist wisps.
@vertex
fn vs_mote(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> MoteOut {
  var out: MoteOut;
  let fi = f32(iid);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;

  let h0 = hash11(fi * 1.37 + 0.5);
  let h1 = hash11(fi * 2.91 + 4.2);
  let h2 = hash11(fi * 5.13 + 9.7);
  let h3 = hash11(fi * 8.41 + 2.1);

  var kind = 0.0;
  if (iid >= 160u && iid < 230u) {
    kind = 1.0;
  } else if (iid >= 230u) {
    kind = 2.0;
  }

  var center = vec2<f32>(0.5);
  var half_sz = vec2<f32>(0.004, 0.004);
  var lum = 0.8;
  var fade = 1.0;

  if (kind < 0.5) {
    let spd = 0.028 + h2 * 0.044;
    let y_life = fract(h1 - t * spd);
    let cy = mix(0.18, 0.98, y_life);
    let sway = sin(t * (0.65 + h3 * 0.85) + fi * 1.7) * (0.016 + 0.022 * h0);
    let cx = fract(h0 + sway + (h2 - 0.5) * 0.06 * t * 0.25);
    center = vec2<f32>(cx, cy);
    let rad = mix(0.0018, 0.0054, h3 * h3);
    half_sz = vec2<f32>(rad, rad * aspect);
    lum = (0.35 + 1.10 * h2 * h2) * (0.65 + 0.35 * sin(t * (3.0 + h0 * 3.8) + fi));
    fade = smoothstep(0.0, 0.14, y_life) * smoothstep(1.0, 0.84, y_life);
  } else if (kind < 1.5) {
    let spd = 0.052 + h2 * 0.070;
    let y_life = fract(h1 + t * spd);
    let cy = mix(ECLIPSE_UV.y + 0.07, HORIZ_Y, y_life);
    let spread = (h0 - 0.5) * mix(0.018, 0.055, y_life);
    let sway = sin(t * 1.7 + fi * 2.3) * 0.004;
    center = vec2<f32>(ECLIPSE_UV.x + spread + sway, cy);
    let rad = mix(0.0015, 0.0040, h3);
    half_sz = vec2<f32>(rad, rad * aspect * (1.2 + 0.8 * h2));
    lum = (0.55 + 1.35 * h2 * h2) * (0.6 + 0.4 * sin(t * 4.4 + fi * 3.1));
    fade = smoothstep(0.0, 0.10, y_life) * smoothstep(1.0, 0.88, y_life);
  } else {
    let spd = 0.010 + h2 * 0.014;
    let cx = fract(h0 + select(-1.0, 1.0, h3 > 0.5) * t * spd);
    let cy = mix(HORIZ_Y + 0.01, 0.90, h1);
    center = vec2<f32>(cx, cy);
    half_sz = vec2<f32>(mix(0.08, 0.22, h3), mix(0.014, 0.036, h2));
    lum = 0.028 + 0.036 * h2;
    fade = smoothstep(0.0, 0.18, cx) * smoothstep(1.0, 0.82, cx);
  }

  var corner = vec2<f32>(-1.0, -1.0);
  if (vid == 1u || vid == 3u) { corner.x = 1.0; }
  if (vid == 2u || vid == 4u || vid == 5u) { corner.y = 1.0; }
  if (vid == 4u) { corner.x = -1.0; }
  if (vid == 5u) { corner.x = 1.0; }

  let suv = center + corner * half_sz;
  out.pos = vec4<f32>(suv.x * 2.0 - 1.0, 1.0 - suv.y * 2.0, 0.0, 1.0);
  out.local_uv = corner;
  out.screen_uv = suv;
  out.info = vec4<f32>(lum, kind, half_sz.x, fade);
  return out;
}

@fragment
fn fs_mote(in: MoteOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let inv_a = res.y / res.x;
  let d_e = length(vec2<f32>(in.screen_uv.x - ECLIPSE_UV.x, (in.screen_uv.y - ECLIPSE_UV.y) * inv_a));
  let disc_guard = smoothstep(ECLIPSE_R - 0.002, ECLIPSE_R + 0.006, d_e);

  let r2 = dot(in.local_uv, in.local_uv);
  if (r2 > 1.0) { return vec4<f32>(0.0); }

  let kind = in.info.y;
  var col = vec3<f32>(0.0);
  var ba = 0.0;

  if (kind < 1.5) {
    let falloff = exp(-r2 * 5.8) * (1.0 - r2);
    let intensity = falloff * in.info.x * in.info.w * disc_guard;
    col = vec3<f32>(intensity * 1.45, intensity * 0.04, 0.0);
    ba = clamp(intensity * 0.25, 0.0, 0.50);
  } else {
    let falloff = exp(-r2 * 3.6) * (1.0 - r2);
    let intensity = falloff * in.info.x * in.info.w * disc_guard;
    col = vec3<f32>(intensity, 0.0, 0.0);
    ba = 0.0;
  }

  return vec4<f32>(col, ba);
}
