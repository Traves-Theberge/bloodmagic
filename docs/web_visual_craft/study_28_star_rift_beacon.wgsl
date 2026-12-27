// SPDX-License-Identifier: MIT
// Study 28 — Star Rift Beacon: compact incandescent four-point cruciform star piercing
// nested razor-rimmed crimson storm-wall ledges above sculpted slate cumulus and a
// perspective-correct, Nyquist-band-limited obsidian mirror sea.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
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

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

// Fast rotated 2D value FBM (smooth billow basis).
fn fbm5(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 5; i = i + 1) {
    acc = acc + amp * bm_vnoise(p);
    p = r * p * 2.07 + vec2<f32>(11.3, 19.7);
    amp = amp * 0.5;
  }
  return acc;
}

// Crisp billow-cauliflower multifractal for cumulus silhouettes & puffy rims.
fn fbm_puff5(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.52;
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 5; i = i + 1) {
    let v = abs(bm_vnoise(p) * 2.0 - 1.0);
    acc = acc + amp * (1.0 - v);
    p = r * p * 2.11 + vec2<f32>(7.3, 17.9);
    amp = amp * 0.49;
  }
  return acc;
}

// High-frequency crinkled filament ridge noise for lacy backlit cloud edges.
fn fbm_crag6(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  var wt = 1.0;
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 6; i = i + 1) {
    let v = 1.0 - abs(bm_vnoise(p) * 2.0 - 1.0);
    let sq = v * v * wt;
    wt = clamp(sq * 1.9, 0.20, 1.0);
    acc = acc + sq * amp;
    p = r * p * 2.17 + vec2<f32>(3.1, 29.7);
    amp = amp * 0.5;
  }
  return acc;
}

// Seam-free differential swirl transform (pure 2D rotation matrix, zero atan2).
fn swirl_dir(d: vec2<f32>, t: f32, swirl_amt: f32, speed: f32) -> vec2<f32> {
  let r = length(d);
  let ang = swirl_amt / (r + 0.14) + t * speed * (0.25 + 0.75 / (r * 3.6 + 0.35));
  return rot2(ang) * d;
}

// Layered jagged crimson storm-wall ledges wrapping around the star rift.
// Uses nested backlit cliff silhouettes: crisp glowing inner lips + deep obsidian gaps.
fn eval_maelstrom(d: vec2<f32>, t: f32) -> vec3<f32> {
  // Elliptical cathedral funnel (slightly wider across shoulders, tapering down).
  let e = vec2<f32>(d.x * 1.06, d.y * 0.94);
  let r_raw = length(e);

  // Seam-free dual swirling advection domains.
  let sw0 = swirl_dir(e, t, 0.20, 0.11);
  let sw1 = swirl_dir(e, t * 0.68, -0.11, 0.06);

  // Multi-scale organic cauliflower warp breaks all radial uniformity.
  let w0 = fbm5(sw0 * 5.2 + vec2<f32>(t * 0.015, -t * 0.012)) - 0.5;
  let w1 = fbm5(sw1 * 10.5 + vec2<f32>(-t * 0.022, t * 0.018)) - 0.5;
  let crag_m = fbm_crag6(sw0 * 18.0 + vec2<f32>(w0, w1) * 1.8);
  let crag_f = fbm_crag6(sw1 * 42.0 + vec2<f32>(w1 * 2.4, -w0 * 2.1) + vec2<f32>(t * 0.02, 0.0));
  let crag_u = fbm_crag6(sw0 * 88.0 + vec2<f32>(crag_m * 0.9, -crag_f * 0.9));

  // Moderate organic cauliflower warp keeps nested maelstrom architecture clear yet fiercely irregular.
  let warp_rad = w0 * 0.088 + w1 * 0.042 + (crag_m - 0.48) * 0.030 + (crag_f - 0.45) * 0.016;
  let r_w = r_raw + warp_rad;

  // Nested backlit cloud-shelf contour lines (crisp lacy rims separated by velvet obsidian voids!).
  let band1 = fract(r_w * 9.6 - t * 0.055 + w0 * 1.15 + (crag_m - 0.5) * 0.30);
  let band2 = fract(r_w * 16.8 - t * 0.085 + w1 * 1.45 + (crag_f - 0.5) * 0.40 + 0.37);
  let band3 = fract(r_w * 27.5 - t * 0.115 + crag_m * 0.78 + 0.71);

  // Crisp lacy cliff lips + delicate cauliflower shelves (thinner, deeper obsidian negative space).
  let lip1 = exp(-pow(max(abs(band1 - 0.18) * 23.0, 0.0), 1.35)) * smoothstep(0.14, 0.72, crag_m);
  let shelf1 = smoothstep(0.15, 0.24, band1) * exp(-(band1 - 0.15) * 6.0) * smoothstep(0.28, 0.84, crag_f);
  let lip2 = exp(-pow(max(abs(band2 - 0.20) * 27.0, 0.0), 1.32)) * smoothstep(0.22, 0.76, crag_f);
  let lip3 = exp(-pow(max(abs(band3 - 0.18) * 32.0, 0.0), 1.32)) * smoothstep(0.28, 0.86, crag_u);

  // Fine jagged cauliflower lace clinging strictly near active rims.
  let rim_core = lip1 * 1.12 + lip2 * 0.76 + lip3 * 0.48 + shelf1 * 0.44;
  let lace_vein = (crag_f * 0.64 + crag_u * 0.68) * smoothstep(0.10, 0.50, rim_core);

  // Large dark billowing cavern gaps breaking outer storm walls into floating lacquered shelves.
  let gap_field = fbm_puff5(sw0 * 4.3 + vec2<f32>(3.7, -5.2) + vec2<f32>(t * 0.01, -t * 0.008));
  let cavern_open = smoothstep(0.26, 0.78, gap_field);

  // Pull lower overhang gently higher & dimmer so abyssal black opens cleanly above the slate clouds.
  let inner_zone = exp(-r_raw * 9.0);
  let mid_env = smoothstep(0.56, 0.07, r_raw + max(d.y, 0.0) * 0.34);
  let top_curtain = smoothstep(0.49, 0.17, r_raw - smoothstep(-0.08, -0.32, d.y) * 0.16);
  let env = clamp(max(mid_env * 0.94, top_curtain * 0.88), 0.0, 1.0);

  // Subtle vertical attenuation lets outer lower shelves whisper like dying embers above night clouds.
  let lower_calm = mix(1.0, 0.42, smoothstep(0.18, 0.39, d.y));
  let break_mask = mix(0.20 + 0.80 * cavern_open, 1.0, exp(-r_raw * 6.8));

  // Crisp glowing crimson filament intensity (high contrast: blazing lacy lips in velvet black!).
  let red_rim = (rim_core * 0.86 + lace_vein * 0.98) * env * break_mask * lower_calm;
  let red_sharp = pow(max(red_rim, 0.0), 1.52);

  // Fine vertical ribbed ember-curtain surrounding the star cavity itself.
  let throat_ribs = smoothstep(0.34, 0.86, crag_f * 0.56 + crag_u * 0.66)
                  * exp(-pow(max(r_raw * 7.2, 0.0), 1.38))
                  * (0.42 + 0.58 * (1.0 - smoothstep(0.0, 0.032, r_raw)));

  // Distinct upper crimson cloud ledge silhouette framing top edge like a storm crown.
  let upper_crown = lip1 * 0.78 * smoothstep(-0.04, -0.25, d.y) * smoothstep(0.44, 0.10, abs(d.x)) * (0.40 + 0.60 * cavern_open);

  // Whispered lower crimson storm overhang crest hovering above dark slate clouds.
  let overhang_y = 0.32 + (w0 * 0.060) + (crag_m - 0.5) * 0.030;
  let overhang_lip = exp(-pow(max(abs(d.y - overhang_y) * 38.0, 0.0), 1.35))
                   * smoothstep(0.38, 0.06, abs(d.x))
                   * smoothstep(0.28, 0.84, crag_f) * 0.52;

  let total_red = red_sharp * (0.72 + 1.02 * inner_zone) + throat_ribs * 0.82 + upper_crown * 0.45 + overhang_lip;

  // Confine golden-amber rim fire strictly to jagged cloud ridges (NO smooth round orange bubble!).
  let ridge_gate = smoothstep(0.26, 0.82, crag_f * 0.52 + rim_core * 0.65);
  let ember_inner = (exp(-pow(max(r_raw * 16.5, 0.0), 1.55)) * 1.12
                  + exp(-abs(d.x) * 46.0 - max(d.y, 0.0) * 14.5) * 0.76 * smoothstep(-0.005, 0.025, d.y) * smoothstep(0.21, 0.05, d.y))
                  * (0.04 + 0.96 * ridge_gate);
  let crimson_haze = exp(-r_raw * r_raw * 52.0) * (0.04 + 0.24 * crag_m * ridge_gate);
  return vec3<f32>(total_red + crimson_haze, ember_inner, clamp(total_red * 0.62, 0.0, 1.0));
}

// Compact, razor-sharp gothic cruciform four-point star beacon (never a bloated sun blob!).
// Returns (core_white, gold_shoulder, amber_kiss).
fn eval_star(d: vec2<f32>, t: f32) -> vec3<f32> {
  let breathe = 0.96 + 0.045 * sin(t * 2.1) + 0.02 * sin(t * 4.7);
  let y_dn = max(d.y, 0.0);
  let y_up = max(-d.y, 0.0);

  // Strict half-plane gates prevent clamped y_up/y_dn=0 from leaking into a full-screen beam!
  let mask_up = smoothstep(0.008, -0.003, d.y);
  let mask_dn = smoothstep(-0.008, 0.003, d.y);

  // Subtle living shimmer wiggle strictly along the lower dripping spear tip.
  let tip_wob = (sin(y_dn * 88.0 - t * 6.2) * 0.0014 + (bm_vnoise(vec2<f32>(y_dn * 58.0, t * 2.4)) - 0.5) * 0.0028)
              * smoothstep(0.022, 0.11, y_dn);
  let ax_dn = abs(d.x + tip_wob);
  let ax = abs(d.x);
  let ay = abs(d.y);

  // Razor-sculpted concave hyperbolic four-point gothic star waist (cathedral pinnacle + molten spear).
  let w_up = 0.0235 / (1.0 + pow(y_up * 58.0, 1.06));
  let w_dn = 0.0245 / (1.0 + pow(y_dn * 30.0, 0.94));
  let w_hz = 0.0215 / (1.0 + pow(ax * 66.0, 1.06));

  // Crisp silhouette body strictly confined to its own half-plane.
  let body_up = exp(-pow(max(ax / max(w_up, 0.0005), 0.0), 2.35)) * smoothstep(0.115, 0.008, y_up) * mask_up;
  let body_dn = exp(-pow(max(ax_dn / max(w_dn, 0.0005), 0.0), 2.2)) * smoothstep(0.185, 0.015, y_dn) * mask_dn;
  let body_hz = exp(-pow(max(ay / max(w_hz, 0.0005), 0.0), 2.35)) * smoothstep(0.072, 0.005, ax);

  // Ultra-fine razor diffraction needles extending cleanly past the concave star points.
  let needle_up = exp(-ax * 1450.0) * exp(-y_up * 16.5) * smoothstep(0.175, 0.05, y_up) * mask_up;
  let needle_dn = exp(-ax_dn * 640.0) * exp(-y_dn * 10.5) * smoothstep(0.205, 0.06, y_dn) * mask_dn;
  let needle_hz = exp(-ay * 1250.0) * exp(-ax * 38.0) * smoothstep(0.095, 0.03, ax);

  let r = length(d);
  let star_body = max(max(body_up, body_dn), body_hz);
  let star_needles = max(max(needle_up * 0.95, needle_dn * 1.18), needle_hz * 0.72);

  // Pure incandescent white-hot core strictly inside the tight four-point diamond.
  let core_white = smoothstep(0.32, 0.76, star_body) * (0.82 + 0.55 * exp(-r * r * 1400.0))
                 + smoothstep(0.30, 0.90, star_needles) * 0.65;

  // Tight champagne-gold bevel clinging closely to the star silhouette (no puffy halo!).
  let w_up_g = 0.030 / (1.0 + pow(y_up * 50.0, 1.0));
  let w_dn_g = 0.032 / (1.0 + pow(y_dn * 25.0, 0.90));
  let w_hz_g = 0.028 / (1.0 + pow(ax * 58.0, 1.0));
  let gold_body = max(
    max(
      exp(-pow(max(ax / max(w_up_g, 0.0006), 0.0), 1.85)) * smoothstep(0.125, 0.0, y_up) * mask_up,
      exp(-pow(max(ax_dn / max(w_dn_g, 0.0006), 0.0), 1.75)) * smoothstep(0.195, 0.0, y_dn) * mask_dn
    ),
    exp(-pow(max(ay / max(w_hz_g, 0.0006), 0.0), 1.85)) * smoothstep(0.088, 0.0, ax)
  );
  let gold_shoulder = gold_body * 0.85 + star_needles * 0.82 + exp(-r * r * 620.0) * 0.52;

  // Tight cruciform amber flare (eliminates round orange sun-ball around star!).
  let amber_kiss = exp(-r * r * 440.0) * 0.68
                 + exp(-ax_dn * 46.0 - y_dn * 14.5) * 0.56 * mask_dn * smoothstep(0.21, 0.04, y_dn)
                 + exp(-ax * 52.0 - y_up * 19.0) * 0.28 * mask_up * smoothstep(0.14, 0.03, y_up);

  return vec3<f32>(
    clamp(core_white * breathe, 0.0, 1.8),
    clamp(gold_shoulder * breathe, 0.0, 1.8),
    clamp(amber_kiss * breathe, 0.0, 1.8),
  );
}

// Sculpted brooding nocturnal slate-indigo cumulus banks framing lower sky & right cliff.
fn eval_lower_clouds(p: vec2<f32>, uv: vec2<f32>, t: f32) -> vec4<f32> {
  // Asymmetric cliff silhouette: tall billowing wall on right, sculpted left rise, low valley over horizon.
  let right_rise = pow(max(smoothstep(0.56, 1.02, uv.x), 0.0), 1.40) * 0.275;
  let left_rise = pow(max(smoothstep(0.42, -0.02, uv.x), 0.0), 1.55) * 0.145;

  // Crisp multi-scale cumulus cauliflower puff profile.
  let puff_m = fbm_puff5(vec2<f32>(p.x * 5.8 + t * 0.009, uv.y * 2.8 + 2.4));
  let puff_f = fbm_puff5(vec2<f32>(p.x * 14.5 - t * 0.012 + puff_m * 0.45, uv.y * 8.2 + 5.1));
  let puff_u = fbm_puff5(vec2<f32>(p.x * 30.0 + t * 0.008, uv.y * 16.5 + puff_f * 0.6));

  let crest_back = 0.772 - right_rise - left_rise - (puff_m - 0.52) * 0.135 - (puff_f - 0.50) * 0.048 - (puff_u - 0.50) * 0.016;
  // Crisp sculpted cloud contour (tight 0.009 feather, zero blurry fog bank!).
  let mask_back = smoothstep(crest_back - 0.003, crest_back + 0.010, uv.y);

  // Nearer darker foreground cumulus shelf crouching low along the sea line.
  let r_rise2 = pow(max(smoothstep(0.68, 1.02, uv.x), 0.0), 1.4) * 0.105;
  let l_rise2 = pow(max(smoothstep(0.32, -0.02, uv.x), 0.0), 1.6) * 0.072;
  let b2_m = fbm_puff5(vec2<f32>(p.x * 8.2 - t * 0.013 + 11.7, uv.y * 3.8));
  let b2_f = fbm_puff5(vec2<f32>(p.x * 21.0 + t * 0.009, uv.y * 11.5 + b2_m * 0.55));
  let crest_front = 0.832 - r_rise2 - l_rise2 - (b2_m - 0.52) * 0.088 - (b2_f - 0.50) * 0.030;
  let mask_front = smoothstep(crest_front - 0.003, crest_front + 0.009, uv.y);

  // Internal sculpted dome shading + razor cool slate-indigo rim light along puff tops.
  let depth_b = max(uv.y - crest_back, 0.0);
  let top_rim_b = exp(-depth_b * 54.0) * smoothstep(0.30, 0.84, puff_f * 0.62 + puff_u * 0.38);
  let mid_puff_b = exp(-pow(max(abs(depth_b - 0.072) * 32.0, 0.0), 1.5)) * smoothstep(0.38, 0.86, puff_f) * 0.62;
  let dome_b = exp(-depth_b * 10.5) * smoothstep(0.28, 0.88, puff_m * 0.60 + puff_f * 0.40);
  let side_right_rim = smoothstep(0.58, 0.96, uv.x) * exp(-depth_b * 22.0) * puff_f;

  // Cold abyssal moonlight slate-blue tops plunging straight into velvety obsidian hollows.
  let slate_col = vec3<f32>(0.0010, 0.0016, 0.0036)
                + vec3<f32>(0.011, 0.021, 0.042) * dome_b
                + vec3<f32>(0.036, 0.062, 0.106) * (top_rim_b * 0.90 + mid_puff_b * 0.55 + side_right_rim * 0.48);

  let depth_f = max(uv.y - crest_front, 0.0);
  let top_rim_f = exp(-depth_f * 58.0) * smoothstep(0.38, 0.86, b2_f);
  let front_col = vec3<f32>(0.0005, 0.0009, 0.0020)
                + vec3<f32>(0.018, 0.032, 0.060) * top_rim_f
                + vec3<f32>(0.005, 0.009, 0.019) * exp(-depth_f * 16.0) * b2_m;

  // Ultra-faint red atmospheric bounce along central valley clouds facing the crimson rift.
  let ctr_w = exp(-pow(max(abs(uv.x - 0.50), 0.0) * 3.4, 1.8));
  let rift_kiss = vec3<f32>(0.022, 0.0, 0.0) * top_rim_b * ctr_w;

  var col = slate_col + rift_kiss;
  col = mix(col, front_col, mask_front * 0.94);

  // Subtle dark misty occlusion right along horizon junction so ocean pops sharply.
  let hor_band = smoothstep(0.848, 0.875, uv.y);
  col = mix(col, vec3<f32>(0.0018, 0.0015, 0.0028), hor_band * 0.65);

  return vec4<f32>(col, clamp(max(mask_back, mask_front), 0.0, 1.0));
}

// Perspective-correct, Nyquist band-limited dark obsidian sea with fractured liquid-gold shards.
fn eval_sea(uv: vec2<f32>, p: vec2<f32>, t: f32, dyp_px: f32, dx_px: f32) -> vec4<f32> {
  let hor_y = 0.875;
  let v_sea = max(uv.y - hor_y, 0.0005);
  // Logarithmic foreshortening packs dozens of crisp shimmering wave facets down toward the horizon.
  let yp = -log(v_sea) * 1.45;
  let wx = p.x / max(v_sea * 2.2 + 0.09, 0.08);

  // Calibrated Nyquist damping for value-noise octaves (zero horizon moire, full foreground crispness).
  let nq1 = 1.0 - smoothstep(0.55, 1.35, 7.5 * dyp_px);
  let nq2 = 1.0 - smoothstep(0.50, 1.25, 15.5 * dyp_px);
  let nq3 = 1.0 - smoothstep(0.45, 1.15, 29.0 * dyp_px + 2.5 * dx_px);

  let drift = t * 1.15;
  let r1 = bm_vnoise(vec2<f32>(wx * 2.4 + 1.3, yp * 8.5 + drift * 0.45)) * 2.0 - 1.0;
  let r2 = bm_vnoise(vec2<f32>(wx * 5.2 - 4.7, yp * 18.0 + drift * 0.72 + r1 * 0.30)) * 2.0 - 1.0;
  let r3 = bm_vnoise(vec2<f32>(wx * 10.5 + 7.1, yp * 34.0 + drift * 1.05)) * 2.0 - 1.0;

  // Sleek horizontally elongated liquid mirror ripples (8:1 aspect ratio, zero pebble spotting).
  let ripple = sin(yp * 21.0 + drift * 1.45 + r1 * 3.4) * 0.44 * nq1
             + sin(yp * 38.0 + drift * 1.95 + r2 * 4.0) * 0.42 * nq2
             + r3 * 0.48 * nq3;

  // Razor-sharp horizontal glint crests separated by crisp pitch-black wave troughs.
  let crest_lo = smoothstep(-0.04, 0.56, ripple + r1 * 0.22);
  let bars_sharp = pow(max(crest_lo, 0.0), 2.55);
  let bars_glint = pow(max(smoothstep(0.16, 0.78, ripple + r2 * 0.30), 0.0), 3.15);

  // Gentle horizontal dash break-up keeps gleaming ripple-bars sleek and liquid.
  let dash = 0.22 + 0.78 * smoothstep(0.20, 0.78, bm_vnoise(vec2<f32>(wx * 4.2 + r1 * 1.4, yp * 11.5 + drift * 0.55)));
  let dist_x = abs(uv.x - 0.50);

  // Narrow sparkling vertical gold beacon path matching reference column width.
  let col_w = 0.014 + v_sea * 0.26 + abs(r1) * 0.015;
  let gold_mask = exp(-pow(max(dist_x / max(col_w, 0.007), 0.0), 2.2));
  let white_mask = exp(-pow(max(dist_x / max(0.008 + v_sea * 0.14, 0.004), 0.0), 2.45));

  // Flanking arterial blood-crimson micro-ripples (strictly zero G/B!).
  let red_mask = exp(-pow(max(dist_x / 0.46, 0.0), 1.65));
  let red_bars = (bars_sharp * 0.62 + bars_glint * 0.58) * (0.38 + 0.62 * dash) * red_mask;

  // Razor-thin molten pinpoint spark line directly along the horizon beneath the star!
  let hor_line = exp(-v_sea * 360.0);
  let hor_spark = 0.52 + 0.48 * bm_vnoise(vec2<f32>(uv.x * 210.0, t * 2.6));
  let hor_gold = hor_line * exp(-dist_x * dist_x * 680.0) * hor_spark;
  let hor_red = exp(-v_sea * 220.0) * exp(-dist_x * dist_x * 16.0) * hor_spark;

  let base_sea = vec3<f32>(0.0003, 0.0003, 0.0005);
  let shard = bars_sharp * (0.32 + 0.85 * dash) + bars_glint * (0.55 + 0.95 * dash);

  let col_red = vec3<f32>(0.72, 0.0, 0.0) * red_bars * (0.40 + 0.72 * smoothstep(0.0, 0.022, v_sea))
              + vec3<f32>(0.54, 0.0, 0.0) * hor_red;

  let col_gold = vec3<f32>(3.3, 2.08, 0.66) * gold_mask * shard * (0.65 + 0.75 * smoothstep(0.0, 0.022, v_sea))
               + vec3<f32>(6.0, 5.3, 4.1) * white_mask * pow(max(shard, 0.0), 1.95)
               + vec3<f32>(5.4, 3.6, 1.4) * hor_gold;

  // Tiny whisper of mirrored ruby only on calmest Nyquist-damped horizon band.
  let calm_line = (1.0 - nq1) * (vec3<f32>(0.10, 0.0, 0.0) * red_mask + vec3<f32>(0.36, 0.20, 0.05) * white_mask) * exp(-v_sea * 110.0);

  let col = base_sea + col_red + col_gold + calm_line;
  let bloom_a = clamp(
    dot(col_gold, vec3<f32>(0.22, 0.36, 0.14)) * 0.50 + hor_gold * 0.82,
    0.0,
    1.0
  );
  return vec4<f32>(col, bloom_a);
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let uv = in.uv;
  let p = vec2<f32>((uv.x - 0.5) * asp, uv.y - 0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);

  // Hoist ALL fwidth() calls outside non-uniform branches for Metal WebGPU safety.
  let hor_y = 0.875;
  let v_safe = max(abs(uv.y - hor_y), 0.0012);
  let yp_safe = -log(v_safe) * 1.45;
  let wx_safe = p.x / max(v_safe * 2.2 + 0.09, 0.08);
  let dyp_px = fwidth(yp_safe);
  let dx_px = fwidth(wx_safe);

  // Monumental upper-quarter star beacon position matching reference 2:3 cathedral ratio.
  let star_pos = vec2<f32>(0.0, -0.245);
  let d = p - star_pos;

  // Evaluate nested jagged crimson storm-wall ledges (vast obsidian voids + razor filigree).
  let m = eval_maelstrom(d, t);
  let rim_red = m.x;
  let ember_inner = m.y;

  // Strictly zero G/B arterial blood-crimson across storm walls (AgX Punchy velvet ruby!).
  let col_crimson = vec3<f32>(0.58, 0.0, 0.0) * rim_red
                  + vec3<f32>(0.76, 0.0, 0.0) * pow(max(rim_red, 0.0), 1.9);

  // Warm golden-amber fire confined strictly to innermost lacerated cloud throat.
  let col_amber_rim = vec3<f32>(1.55, 0.44, 0.05) * pow(max(ember_inner, 0.0), 1.35);

  var col = vec3<f32>(0.00025, 0.00018, 0.00035) + col_crimson + col_amber_rim;

  // Compact, razor-sharp four-point cruciform star beacon piercing the rift eye.
  let st = eval_star(d, t);
  let col_star = vec3<f32>(1.85, 0.44, 0.04) * st.z
               + vec3<f32>(3.65, 2.02, 0.62) * st.y
               + vec3<f32>(6.1, 5.55, 4.75) * st.x;
  col = col + col_star;

  // Brooding sculpted slate-indigo lower cumulus banks framing horizon and lower-right cliff.
  let low_c = eval_lower_clouds(p, uv, t);
  col = mix(col, low_c.rgb, low_c.a);

  // Selective bloom strictly on incandescent star cross, inner amber throat kiss & hottest crimson peaks.
  var bloom_a = clamp(
    st.x * 1.0 + st.y * 0.90 + st.z * 0.48 + pow(max(ember_inner, 0.0), 1.6) * 0.55 + smoothstep(0.95, 1.85, rim_red) * 0.35,
    0.0,
    1.0
  ) * (1.0 - low_c.a * 0.95);

  // Crisp horizon split to perspective-correct band-limited dark obsidian sea.
  if (uv.y >= hor_y) {
    let sea = eval_sea(uv, p, t, dyp_px, dx_px);
    let edge_aa = smoothstep(hor_y, hor_y + 0.0020, uv.y);
    col = mix(col, sea.rgb, edge_aa);
    bloom_a = mix(bloom_a, sea.a, edge_aa);
  }

  return vec4<f32>(col, bloom_a);
}

// Subtle additive drifting ember sparks strictly swirling within the crimson rift throat.
struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) alpha: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let fi = f32(iid);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);

  let s0 = bm_hash21(vec2<f32>(fi * 1.73, 7.13));
  let s1 = bm_hash21(vec2<f32>(fi * 3.11, 13.7));
  let s2 = bm_hash21(vec2<f32>(fi * 4.79, 29.3));
  let s3 = bm_hash21(vec2<f32>(fi * 6.37, 41.9));

  // Tightly orbit the crimson cloud maelstrom (never floating loose in the black sea gap!).
  let base_r = 0.045 + pow(max(s0, 0.0), 1.55) * 0.255;
  let omega = (0.12 + 0.20 / (base_r * 4.5 + 0.22)) * select(-1.0, 1.0, s3 > 0.18);
  let ang = s1 * BM_TAU + t * omega;
  let r_osc = base_r * (1.0 - 0.06 * sin(t * 0.9 + s2 * BM_TAU));
  let center = vec2<f32>(0.0, -0.245) + vec2<f32>(cos(ang), sin(ang) * 0.94) * r_osc;
  let rad = 0.0011 + 0.0019 * pow(max(s2, 0.0), 2.1);
  let twinkle = 0.35 + 0.65 * sin(t * (2.8 + s3 * 3.6) + s0 * 17.0);
  let alpha = twinkle * (0.20 + 0.50 * exp(-base_r * 6.0));
  let col = mix(vec3<f32>(1.15, 0.0, 0.0), vec3<f32>(3.0, 1.85, 0.58), exp(-base_r * 10.5));

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
  );
  let loc = corners[vid];
  let pt = center + loc * rad;
  let ndc = vec2<f32>((pt.x / max(asp, 0.01)) * 2.0, -pt.y * 2.0);
  var out: EmberOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = loc;
  out.col = col;
  out.alpha = alpha;
  return out;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.local, in.local);
  if (d2 > 1.0) { discard; }
  let g = exp(-d2 * 5.6) * (1.0 - d2);
  let a = g * in.alpha;
  return vec4<f32>(in.col * a, a * 0.65);
}
