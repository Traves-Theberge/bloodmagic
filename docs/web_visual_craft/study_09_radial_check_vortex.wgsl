// SPDX-License-Identifier: MIT
// Study 09 — Radial Check Vortex v8 ("Blood-Moon Scallop Oculus").
// Dark gothic occult scalloped torus vortex: 4x RGSS exact analytical Jacobian AA (bm_aa_box_periodic),
// chiaroscuro obsidian/pewter armor scales, molten blood-eclipse core, and engraved astrolabe sigil rings.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=wave_twist, p1=spin_speed, p2=sectors, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const LOOP_S: f32 = 4.8;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

// Floating convex torus radial mapping:
// elongated inner pills -> razor-compressed horizon cliff -> dense interlocking gothic fish-scales.
fn radial_base(r: f32, r_ring: f32, w_rim: f32) -> f32 {
  let dr = (r - r_ring) / w_rim;
  let rim_s = dr * inverseSqrt(1.0 + dr * dr);
  let outer_blend = smoothstep(r_ring - 0.05, r_ring + 0.09, r);
  let slope_int = mix(20.0, 24.4, outer_blend) * r;
  let core_pull = 1.08 * log(r + 0.016);
  return slope_int + core_pull + 2.55 * rim_s;
}

fn radial_base_deriv(r: f32, r_ring: f32, w_rim: f32) -> f32 {
  let dr = (r - r_ring) / w_rim;
  let inv_s = inverseSqrt(1.0 + dr * dr);
  let d_rim = (2.55 / w_rim) * inv_s * inv_s * inv_s;
  let outer_blend = smoothstep(r_ring - 0.05, r_ring + 0.09, r);
  return mix(20.0, 24.4, outer_blend) + 1.08 / (r + 0.016) + d_rim;
}

fn scallop_profile(sf: f32) -> f32 {
  let x = clamp(sf * 2.0 - 1.0, -1.0, 1.0);
  return sqrt(max(0.0, 1.0 - x * x));
}

fn arch_amp_fn(r: f32, r_ring: f32, twist: f32) -> f32 {
  // Sharp inflection flip right across r_ring so outward inner pills kiss inward outer fish-scales.
  let t_in = clamp(0.68 + 0.32 * twist, 0.35, 1.45);
  let dr = r - r_ring;
  let sign_flip = -(dr * inverseSqrt(0.022 * 0.022 + dr * dr));
  let amp_mag = mix(0.68, 0.94, smoothstep(r_ring - 0.025, r_ring + 0.05, r)) * t_in;
  let core_ramp = smoothstep(0.048, 0.135, r);
  return sign_flip * amp_mag * core_ramp;
}

struct SampleGeom {
  cov: f32,
  sec_f: f32,
  rad_f: f32,
  nyq: f32,
  r: f32,
  ang: f32,
};

fn eval_checker_cov(
  p: vec2<f32>,
  px_world: f32,
  n_sec: f32,
  r_ring: f32,
  w_rim: f32,
  wt: f32,
  twist: f32,
  rad_scroll: f32,
) -> SampleGeom {
  let r2 = dot(p, p);
  let r = sqrt(max(r2, 1e-8));
  let ang = atan2(p.y, p.x);

  // Seamless periodic counter-torsion across the floating convex torus horizon.
  let rim_split = smoothstep(r_ring - 0.036, r_ring + 0.036, r);
  let alt_zone = mix(1.0, -1.0, rim_split);
  let torsion = 0.36 * sin(wt) * twist * alt_zone * smoothstep(0.055, 0.19, r);
  let vortex_twist = 0.60 * twist * (1.0 - smoothstep(0.04, 0.42, r)) * sin(wt - r * 3.0);
  let sec_phase = (ang / BM_TAU) * n_sec + torsion + vortex_twist * 0.18;
  let sec_f = fract(sec_phase);

  let dome_arc = scallop_profile(sec_f);
  let arch_amp = arch_amp_fn(r, r_ring, twist);
  let rad_phase = radial_base(r, r_ring, w_rim) + arch_amp * (1.0 - dome_arc) - rad_scroll;
  let rad_f = fract(rad_phase);

  // Analytical screen-space pixel derivatives (branch-free, zero atan2 seam, zero fwidth UB).
  let sec_px = (n_sec / BM_TAU) * (px_world / max(r, 0.002));
  let dr_base = abs(radial_base_deriv(r, r_ring, w_rim));
  let sx = abs(sec_f * 2.0 - 1.0);
  let d_arc = min(2.6, 2.0 * sx * inverseSqrt(max(0.03, 1.0 - sx * sx)));
  let rad_px = dr_base * px_world + abs(arch_amp) * d_arc * sec_px;

  let cov_u = bm_aa_box_periodic(sec_phase * 0.5, sec_px * 0.50, 0.5);
  let cov_v = bm_aa_box_periodic(rad_phase * 0.5, rad_px * 0.50, 0.5);
  let cov = cov_u + cov_v - 2.0 * cov_u * cov_v;
  let nyq = 1.0 - smoothstep(0.34, 0.88, max(sec_px, rad_px * 0.85));

  var g: SampleGeom;
  g.cov = cov;
  g.sec_f = sec_f;
  g.rad_f = rad_f;
  g.nyq = nyq;
  g.r = r;
  g.ang = ang;
  return g;
}

fn aa_line(d: f32, half_w: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(half_w - aa, half_w + aa, abs(d));
}

// Perceptually balanced AA blend under AgX Punchy (prevents linear-HDR white bloat on thin dark arches).
fn cov_agx_curve(c: f32) -> f32 {
  let x = clamp(c, 0.0, 1.0);
  return x * exp2(6.4 * (x - 1.0));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let twist = clamp(u.u1.x, 0.2, 2.2);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let sec_mul = clamp(u.u1.z, 0.5, 1.5);

  let min_d = min(res.x, res.y);
  let px_world = 1.0 / max(min_d, 1.0);
  let p_base = (in.uv - vec2<f32>(0.5)) * res * px_world;

  // Exact 4.80s periodic showcase loop (60 frames * 0.08s = 1 full hypnotic checkerboard cycle).
  let wt = BM_TAU * (t / LOOP_S) * speed;
  let pulse = 0.5 + 0.5 * sin(wt);
  let r_ring = 0.408 + 0.011 * sin(wt);
  let w_rim = 0.032 / clamp(0.75 + 0.25 * twist, 0.55, 1.35);
  let n_sec = 2.0 * round(36.0 * sec_mul);
  let rad_scroll = (t / LOOP_S) * 2.0 * speed;

  // 4-tap rotated-grid supersampling paired with exact analytical Jacobian AA.
  let g0 = eval_checker_cov(p_base + bm_rgss8_offset(0u) * px_world, px_world, n_sec, r_ring, w_rim, wt, twist, rad_scroll);
  let g1 = eval_checker_cov(p_base + bm_rgss8_offset(2u) * px_world, px_world, n_sec, r_ring, w_rim, wt, twist, rad_scroll);
  let g2 = eval_checker_cov(p_base + bm_rgss8_offset(5u) * px_world, px_world, n_sec, r_ring, w_rim, wt, twist, rad_scroll);
  let g3 = eval_checker_cov(p_base + bm_rgss8_offset(7u) * px_world, px_world, n_sec, r_ring, w_rim, wt, twist, rad_scroll);

  let check_raw = (g0.cov + g1.cov + g2.cov + g3.cov) * 0.25;
  let check_cov = cov_agx_curve(check_raw);
  let gc = g0;
  let r = gc.r;
  let ang = gc.ang;
  let radial_dir = p_base * inverseSqrt(max(dot(p_base, p_base), 1e-8));
  let tang_dir = vec2<f32>(-radial_dir.y, radial_dir.x);

  // Macro convex torus elevation + deep floating drop-shadow + brooding cathedral vignette.
  let rim_d = (r - r_ring) / 0.056;
  let rim_env = exp(-rim_d * rim_d);
  let rim_slope = clamp(-rim_d, -1.6, 1.6) * rim_env;
  let under_shadow_d = (r - (r_ring + 0.050)) / 0.082;
  let cast_shadow = 1.0 - 0.62 * exp(-under_shadow_d * under_shadow_d) * smoothstep(r_ring - 0.01, r_ring + 0.025, r);

  // Orbiting eclipse moonlight + directional chiaroscuro across the torus.
  let l_ang = -0.95 + wt;
  let light_dir = vec2<f32>(cos(l_ang), sin(l_ang));
  let dir_drama = 0.58 + 0.42 * dot(radial_dir, light_dir);
  let key3 = normalize(vec3<f32>(light_dir * 0.58, 0.81));
  let fill3 = normalize(vec3<f32>(-light_dir * 0.55, 0.83));

  // Per-tile sculpted gothic armor bevel & overlapping shingle shadow lip.
  let u_c = (gc.sec_f - 0.5) * 2.0;
  let v_c = (gc.rad_f - 0.5) * 2.0;
  let pu = sin(gc.sec_f * BM_PI);
  let pv = sin(gc.rad_f * BM_PI);
  let pillow = sqrt(max(0.0, pu * pv));
  let tile_n = normalize(vec3<f32>(tang_dir * (u_c * 0.46) + radial_dir * (v_c * 0.52 + rim_slope * 0.72), 1.0));
  let ndl = max(dot(tile_n, key3), 0.0);
  let spec_key = pow(max(dot(tile_n, normalize(key3 + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 46.0);
  let spec_rim = pow(max(dot(tile_n, normalize(fill3 + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 22.0);

  let overlap_lip = mix(0.28, 1.0, smoothstep(0.0, 0.16, gc.rad_f))
                  * mix(0.50, 1.0, smoothstep(0.0, 0.08, min(gc.sec_f, 1.0 - gc.sec_f)));
  let tile_relief = mix(1.0, overlap_lip * (0.68 + 0.32 * pillow), gc.nyq);

  // Subtle carved antique silver filigree strictly tracing each scallop arch crest.
  let lip_line = (1.0 - smoothstep(0.0, 0.058, abs(gc.rad_f - 0.092))) * gc.nyq * smoothstep(0.08, 0.19, r);
  let edge_frame = smoothstep(0.91, 0.985, abs(u_c)) * gc.nyq * smoothstep(0.09, 0.22, r);

  // Dramatic gothic chiaroscuro: velvety obsidian outer arches -> blazing silver torus crest -> abyssal well!
  let vig = exp(-pow(max(r - 0.34, 0.0) / 0.50, 1.8));
  let torus_flare = 0.22 + 1.25 * rim_env + 0.36 * exp(-pow((r - 0.20) / 0.17, 2.0));
  let well_ao = smoothstep(0.056, 0.195, r);
  let chiaroscuro = (0.045 + 0.955 * vig) * torus_flare * cast_shadow * well_ao * dir_drama;

  // Lit tile material: smoked cathedral bone & tarnished silver under AgX Punchy.
  let silver_base = vec3<f32>(0.98, 0.96, 1.03) * (0.24 + 0.76 * ndl) * chiaroscuro * tile_relief;
  let silver_spec = vec3<f32>(1.55, 1.48, 1.62) * spec_key * (0.30 + 1.45 * rim_env) * well_ao * vig;
  let silver_filigree = vec3<f32>(0.42, 0.38, 0.48) * (lip_line * 0.52 + edge_frame * 0.26) * (0.25 + 0.75 * vig) * (0.35 + 0.65 * rim_env);
  let light_col = silver_base + silver_spec + silver_filigree;

  // Dark tile material: bottomless piano obsidian (0.0005) catching sharp cool Fresnel glints & thin crimson rim-edge.
  let obs_edge_lip = (1.0 - smoothstep(0.0, 0.14, gc.rad_f)) * gc.nyq * exp(-pow(max(r - 0.08, 0.0) / 0.32, 1.3));
  let obs_glint = vec3<f32>(0.18, 0.20, 0.28) * spec_key * (0.22 + 1.05 * rim_env) * gc.nyq * well_ao
                + vec3<f32>(0.08, 0.09, 0.14) * spec_rim * (0.25 + 0.85 * rim_env) * gc.nyq * well_ao
                + vec3<f32>(0.34, 0.0, 0.0) * obs_edge_lip * (0.25 + 0.75 * rim_env + 0.5 * exp(-pow((r - 0.12) / 0.10, 2.0)));
  let dark_col = vec3<f32>(0.0005, 0.0005, 0.0007) + obs_glint;

  // Restrained crimson eclipse bleed: keeps inner obsidian stripes stark pitch-black while lighting the crevices!
  let under_crimson_band = exp(-pow((r - (r_ring + 0.014)) / 0.030, 2.0));
  let lip_ember = (1.0 - smoothstep(0.0, 0.20, gc.rad_f)) * gc.nyq;
  let core_rim_r = exp(-pow(max(r - 0.072, 0.0) / 0.145, 1.6)) * check_cov;
  let torus_crimson_glow = vec3<f32>(
    (0.56 * under_crimson_band * (0.28 + 0.72 * lip_ember) * (1.0 - 0.55 * check_raw) +
     0.22 * exp(-pow((r - r_ring) / 0.010, 2.0)) +
     0.46 * core_rim_r) * (0.80 + 0.20 * pulse),
    0.0, 0.0
  );

  // Sculpted radial eclipse god-rays channeled strictly along the carved bright grooves (never washing obsidian!).
  let ray_wave = pow(0.5 + 0.5 * cos(ang * 12.0 - wt), 8.0) * 0.65
               + pow(0.5 + 0.5 * cos(ang * 24.0 + wt), 10.0) * 0.35;
  let ray_env = exp(-pow(max(r - 0.072, 0.0) / 0.22, 1.4)) * smoothstep(0.062, 0.10, r);
  let ray_col = vec3<f32>(1.15, 0.02, 0.0) * ray_wave * ray_env * check_cov * (0.85 + 0.15 * pulse);

  var col = mix(dark_col, light_col, check_cov) + torus_crimson_glow + ray_col;

  // ---------------------------------------------------------------------------
  // Engraved procedural occult astrolabe sigil rings (zero text/logos, pure SDF)
  // ---------------------------------------------------------------------------
  let aa = px_world * 1.15;

  // 1) Inner Sanctuary Ring (r ≈ 0.156) — twin silver hairlines, 36 vernier ticks, 12 ruby diamond nodes.
  let r_sig1 = 0.156 + 0.0025 * sin(wt);
  let ring1a = aa_line(r - r_sig1, 0.0012, aa);
  let ring1b = aa_line(r - (r_sig1 + 0.015), 0.0008, aa);
  let ang_sig = ang + wt * 0.5;
  let tick_u = abs(fract((ang_sig / BM_TAU) * 36.0 + 0.5) - 0.5);
  let tick_in = aa_line(tick_u * (BM_TAU * r_sig1 / 36.0), 0.00085, aa)
              * step(r_sig1 - 0.001, r) * step(r, r_sig1 + 0.015);
  let node_u = abs(fract((ang_sig / BM_TAU) * 12.0 + 0.5) - 0.5) * (BM_TAU * (r_sig1 + 0.0075) / 12.0);
  let node_v = abs(r - (r_sig1 + 0.0075));
  let diamond = 1.0 - smoothstep(0.0044 - aa, 0.0044 + aa, node_u + node_v * 1.18);
  let sig1_silver = vec3<f32>(2.15, 2.02, 1.98) * (ring1a * 0.85 + ring1b * 0.58 + tick_in * 0.62);
  let sig1_crimson = vec3<f32>(2.35, 0.0, 0.0) * diamond;
  col = col + sig1_silver + sig1_crimson;

  // 2) Delicate 8-point cardinal eclipse star-spires extending between photosphere and sanctuary ring.
  let spike_u = abs(fract((ang_sig / BM_TAU) * 8.0 + 0.5) - 0.5) * (BM_TAU * r / 8.0);
  let spike_t = clamp((r - 0.072) / (r_sig1 - 0.072), 0.0, 1.0);
  let spike_w = 0.0030 * (1.0 - spike_t) + 0.0004;
  let spike_m = (1.0 - smoothstep(spike_w - aa, spike_w + aa, spike_u))
              * step(0.070, r) * step(r, r_sig1 - 0.001);
  col = col + vec3<f32>(2.10, 1.85, 1.75) * spike_m * (1.0 - 0.55 * spike_t) * 0.55;

  // 3) Outer Floating Horizon Hairline (r ≈ r_ring) — gossamer segmented 12-arc ring + ruby diamonds.
  let ang_out = ang - wt * 0.5;
  let arc_seg = smoothstep(0.18, 0.24, abs(fract((ang_out / BM_TAU) * 12.0) - 0.5));
  let hor_line = aa_line(r - r_ring, 0.0012, aa) * arc_seg;
  let hor_node_u = abs(fract((ang_out / BM_TAU) * 12.0 + 0.5) - 0.5) * (BM_TAU * r_ring / 12.0);
  let hor_node = 1.0 - smoothstep(0.0056 - aa, 0.0056 + aa, hor_node_u + abs(r - r_ring) * 1.15);
  col = col + vec3<f32>(1.65, 1.50, 1.44) * hor_line * 0.70 + vec3<f32>(1.95, 0.0, 0.0) * hor_node * 0.92;

  // ---------------------------------------------------------------------------
  // Radiant Blood-Eclipse Abyssal Core (bottomless obsidian eye + molten corona)
  // ---------------------------------------------------------------------------
  let r_ecl = 0.068 + 0.002 * sin(wt);
  let ecl_void = 1.0 - smoothstep(r_ecl - aa * 1.8, r_ecl + aa * 1.2, r);

  // Orbiting silver-bone eclipse crescent photosphere + velvet crimson corona.
  let cres_bias = 0.44 + 0.56 * max(0.0, dot(radial_dir, light_dir));
  let corona_narrow = exp(-pow((r - (r_ecl + 0.0025)) / 0.0068, 2.0));
  let corona_crimson = exp(-pow((r - (r_ecl + 0.014)) / 0.021, 2.0));
  let corona_halo = exp(-pow(max(r - r_ecl, 0.0) / 0.056, 1.35));

  // Whispering occult rose-star inscribed deep inside the bottomless obsidian pupil.
  let rose_r = 0.032 + 0.010 * cos(ang * 8.0 - wt);
  let inner_web = aa_line(r - rose_r, 0.00075, aa) + aa_line(r - 0.022, 0.0006, aa) * 0.5;
  let abyss_col = vec3<f32>(0.0004, 0.0004, 0.0005)
                + vec3<f32>(0.36, 0.0, 0.0) * inner_web * (0.65 + 0.35 * pulse);

  col = mix(col, abyss_col, ecl_void);

  let outer_m = smoothstep(r_ecl - 0.004, r_ecl + 0.0025, r);
  let red_corona = vec3<f32>(2.35, 0.0, 0.0) * corona_crimson * (0.86 + 0.14 * pulse) * outer_m
                 + vec3<f32>(0.58, 0.0, 0.0) * corona_halo * 0.65 * outer_m;
  let silver_photosphere = vec3<f32>(5.5, 5.0, 4.7) * corona_narrow * (0.30 + 0.80 * cres_bias) * smoothstep(r_ecl - 0.003, r_ecl + 0.001, r);
  col = col + red_corona + silver_photosphere;

  // Isotropic pinpoint stardust & ruby ember sparks orbiting around the floating torus (seam-free!).
  let n_orb = 18.0;
  let o_phase = ((ang + wt) / BM_TAU) * n_orb;
  let o_idx = o_phase - n_orb * floor(o_phase / n_orb);
  let o_id = floor(o_idx);
  let h_orb = bm_hash22(vec2<f32>(o_id, 7.3));
  let spark_r = mix(0.115, 0.435, h_orb.x) + 0.012 * sin(wt + o_id * 1.7);
  let spark_ang = (o_id + 0.5) * (BM_TAU / n_orb) - wt;
  let spark_pos = vec2<f32>(cos(spark_ang), sin(spark_ang)) * spark_r;
  let sd = length(p_base - spark_pos);
  let spark_pt = (1.0 - smoothstep(0.0012, 0.0036, sd)) * (0.65 + 0.35 * sin(wt * 2.0 + o_id * 2.3));
  let spark_halo = exp(-sd * sd / (0.0085 * 0.0085)) * 0.30;
  let spark_c = mix(vec3<f32>(2.4, 0.0, 0.0), vec3<f32>(4.6, 4.3, 4.1), step(0.45, h_orb.y));
  col = col + spark_c * (spark_pt + spark_halo) * step(0.28, h_orb.x);

  // Gallery obsidian falloff right at the extreme corners.
  let corner_fade = 1.0 - 0.80 * smoothstep(0.62, 1.04, r);
  return vec4<f32>(max(col * corner_fade, vec3<f32>(0.0004, 0.0004, 0.0005)), 1.0);
}
