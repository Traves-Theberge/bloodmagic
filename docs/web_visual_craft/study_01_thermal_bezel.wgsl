// SPDX-License-Identifier: MIT
// Study 01 — Abyssal Reliquary Caldera (full-bleed gothic-occult linear HDR + selective bloom).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=thermal_gain, p1=contour_density, p2=sanctuary_glow, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265;
const TAU: f32 = 6.28318531;

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.5);
  return fract(q.x * q.y);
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

fn fbm4(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(13.7, 29.3);
    amp = amp * 0.5;
  }
  return acc;
}

fn ridged3(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.56;
  let rot = mat2x2<f32>(vec2<f32>(0.76, 0.65), vec2<f32>(-0.65, 0.76));
  for (var i = 0; i < 3; i = i + 1) {
    let n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    acc = acc + amp * n * n;
    p = rot * p * 2.12 + vec2<f32>(9.2, 17.6);
    amp = amp * 0.48;
  }
  return acc;
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn sd_box(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
}

fn sd_vesica(p_in: vec2<f32>, r: f32, d: f32) -> f32 {
  let p = abs(p_in);
  let b = sqrt(max(r * r - d * d, 0.0));
  if ((p.y - b) * d > p.x * b) {
    return length(p - vec2<f32>(0.0, b));
  }
  return length(p - vec2<f32>(-d, 0.0)) - r;
}

fn topo_height(p: vec2<f32>, t: f32) -> f32 {
  let drift = vec2<f32>(sin(t * 0.24) * 0.015, cos(t * 0.19) * 0.013);
  let warp = vec2<f32>(
    fbm4(p * 5.8 + vec2<f32>(2.1, 5.4) + drift),
    fbm4(p * 5.8 + vec2<f32>(9.3, 1.8) - drift * 0.72)
  ) - vec2<f32>(0.5);
  let pw = p + warp * 0.092;

  let cr = length(pw * vec2<f32>(1.04, 0.96));
  let ca = atan2(pw.y, pw.x);
  // Subtle 8-fold gothic cusp along the caldera throat echoes carved stone reliquary arches.
  let cusp = 0.0052 * cos(ca * 8.0) * exp(-pow((cr - 0.090) / 0.044, 2.0));

  let crag_main = (ridged3(pw * 10.6 + vec2<f32>(4.2, 7.9 + t * 0.016)) - 0.50) * 0.21;
  let crag_fine = (vnoise(pw * 28.0 + vec2<f32>(-3.1, 11.4 - t * 0.018)) - 0.5) * 0.046;
  let crag_micro = (vnoise(pw * 56.0 + vec2<f32>(8.7, -5.2)) - 0.5) * 0.018;

  // Sweeping gothic landmass rising cleanly out of deep midnight pelagic water.
  let shelf = exp(-pow(cr / 0.205, 2.15)) * 0.46;
  let cone = exp(-pow(cr / 0.128, 1.62)) * 0.44;
  let rim = exp(-pow((cr - (0.072 + cusp)) / 0.015, 2.0)) * 0.28;

  // Balanced cathedral-wing peninsulas & fjords.
  let wing_nw = exp(-pow(length((pw - vec2<f32>(-0.105, -0.192)) * vec2<f32>(1.42, 0.85)) / 0.082, 2.0)) * 0.30;
  let spire_n = exp(-pow(length((pw - vec2<f32>(-0.012, -0.258)) * vec2<f32>(1.60, 0.88)) / 0.058, 2.0)) * 0.23;
  let wing_ne = exp(-pow(length((pw - vec2<f32>(0.108, -0.148)) * vec2<f32>(1.22, 1.05)) / 0.068, 2.0)) * 0.23;
  let wing_w = exp(-pow(length((pw - vec2<f32>(-0.140, 0.016)) * vec2<f32>(1.08, 1.32)) / 0.064, 2.0)) * 0.24;
  let wing_e = exp(-pow(length((pw - vec2<f32>(0.138, 0.048)) * vec2<f32>(1.02, 1.32)) / 0.068, 2.0)) * 0.23;
  let wing_sw = exp(-pow(length((pw - vec2<f32>(-0.086, 0.212)) * vec2<f32>(1.28, 0.86)) / 0.074, 2.0)) * 0.27;
  let spire_s = exp(-pow(length((pw - vec2<f32>(0.022, 0.272)) * vec2<f32>(1.52, 0.90)) / 0.060, 2.0)) * 0.22;
  let wing_se = exp(-pow(length((pw - vec2<f32>(0.118, 0.172)) * vec2<f32>(1.05, 1.15)) / 0.064, 2.0)) * 0.21;

  // Sharp abyssal fjords carving organic drama around the sanctuary.
  let bay_nw = exp(-pow(length((pw - vec2<f32>(-0.155, -0.085)) * vec2<f32>(1.25, 1.10)) / 0.052, 2.0)) * 0.19;
  let bay_ne = exp(-pow(length((pw - vec2<f32>(0.158, -0.055)) * vec2<f32>(1.20, 1.15)) / 0.052, 2.0)) * 0.18;
  let bay_sw = exp(-pow(length((pw - vec2<f32>(-0.142, 0.132)) * vec2<f32>(1.20, 1.10)) / 0.048, 2.0)) * 0.15;

  // Twin subtle parasitic crimson nodes flanking opposite ridges.
  let para_sw = exp(-pow(length((pw - vec2<f32>(-0.062, 0.118)) * vec2<f32>(1.15, 1.05)) / 0.026, 2.0)) * 0.25;
  let para_ne = exp(-pow(length((pw - vec2<f32>(0.066, -0.112)) * vec2<f32>(1.10, 1.15)) / 0.025, 2.0)) * 0.22;

  // Ghostly pelagic outer shelves fading softly into the obsidian void.
  let sm_n = exp(-pow(length((pw - vec2<f32>(-0.052, -0.330)) * vec2<f32>(0.95, 1.12)) / 0.090, 2.0)) * 0.19;
  let sm_s = exp(-pow(length((pw - vec2<f32>(0.056, 0.340)) * vec2<f32>(0.95, 1.12)) / 0.090, 2.0)) * 0.18;
  let sm_ne = exp(-pow(length((pw - vec2<f32>(0.148, -0.255)) * vec2<f32>(1.10, 1.05)) / 0.062, 2.0)) * 0.15;
  let sm_sw = exp(-pow(length((pw - vec2<f32>(-0.135, 0.268)) * vec2<f32>(1.10, 1.05)) / 0.060, 2.0)) * 0.14;
  let basin = exp(-pow(length(pw * vec2<f32>(0.80, 0.56)) / 0.44, 2.0)) * 0.15;

  let crag_mask = smoothstep(0.50, 0.05, cr);
  let breath = 1.0 + 0.024 * sin(t * 1.45 - cr * 15.0) * smoothstep(0.32, 0.03, cr);
  let h = (basin + shelf + cone + rim + wing_nw + spire_n + wing_ne + wing_w + wing_e
           + wing_sw + spire_s + wing_se + para_sw + para_ne + sm_n + sm_s + sm_ne + sm_sw
           + (crag_main + crag_fine + crag_micro) * crag_mask
           - bay_nw - bay_ne - bay_sw) * breath;
  return clamp(h, 0.0, 1.38);
}

// Gothic-occult linear HDR jewel strata under AgX Punchy (strict zero G/B across blood-crimson zone!).
fn occult_palette(h: f32) -> vec3<f32> {
  let c0 = vec3<f32>(0.002, 0.011, 0.028); // fathomless midnight ink
  let c1 = vec3<f32>(0.006, 0.052, 0.118); // abyssal pelagic slate
  let c2 = vec3<f32>(0.010, 0.215, 0.320); // drowned verdigris teal
  let c3 = vec3<f32>(0.030, 0.720, 0.880); // haunted bioluminescent cyan crest
  let c4 = vec3<f32>(0.055, 0.018, 0.325); // deep twilight indigo
  let c5 = vec3<f32>(0.245, 0.000, 0.435); // cathedral amethyst
  let c6 = vec3<f32>(0.480, 0.000, 0.068); // dark arterial garnet
  let c7 = vec3<f32>(0.720, 0.000, 0.000); // pure blood crimson ridge
  let c8 = vec3<f32>(1.040, 0.000, 0.000); // deep ruby-scarlet sanctum crest
  var col = mix(c0, c1, smoothstep(0.05, 0.15, h));
  col = mix(col, c2, smoothstep(0.15, 0.22, h));
  col = mix(col, c3, smoothstep(0.22, 0.28, h));
  col = mix(col, c4, smoothstep(0.28, 0.39, h));
  col = mix(col, c5, smoothstep(0.39, 0.51, h));
  col = mix(col, c6, smoothstep(0.51, 0.66, h));
  col = mix(col, c7, smoothstep(0.66, 0.85, h));
  col = mix(col, c8, smoothstep(0.85, 1.18, h));
  return col;
}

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

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let t_gain = clamp(u.u1.x, 0.3, 1.8);
  let density = clamp(u.u1.y, 0.4, 1.8);
  let glow_gain = clamp(u.u1.z, 0.2, 1.8);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let px = 1.0 / max(res.y, 1.0);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Single-pass height + hardware quad derivatives in uniform control flow.
  let h = topo_height(p, t);
  let dhd_x = dpdx(h) * res.y;
  let dhd_y = dpdy(h) * res.y;
  let levels = 72.0 * density;
  let hv = h * levels;
  let fw_h = max(fwidth(hv), 0.013);
  let major_v = h * (levels * 0.25);
  let fw_m = max(fwidth(major_v), 0.0065);

  let grad = clamp(vec2<f32>(dhd_x, dhd_y), vec2<f32>(-8.0), vec2<f32>(8.0));
  let norm3 = normalize(vec3<f32>(-grad.x * 0.42, -grad.y * 0.42, 1.0));
  let slope = clamp(length(grad) * 0.24, 0.0, 1.0);
  let hill = 0.54 + 0.56 * clamp(dot(norm3, normalize(vec3<f32>(-0.55, -0.68, 0.48))), -0.65, 1.0);

  // Razor topographic filaments (zero smudged halos).
  let iso_fine = 1.0 - smoothstep(0.14, 0.88, abs(fract(hv + 0.5) - 0.5) / fw_h);
  let iso_major = 1.0 - smoothstep(0.24, 1.00, abs(fract(major_v + 0.5) - 0.5) / fw_m);
  let shore_band = exp(-pow((h - 0.258) / 0.014, 2.0));
  let shore_halo = exp(-pow((h - 0.258) / 0.040, 2.0));

  // Full-bleed abyssal obsidian void fading naturally into pure darkness at every edge.
  let void_fade_r = smoothstep(0.58, 0.16, length(p * vec2<f32>(1.14, 0.86)));
  let void_fade_x = smoothstep(aspect * 0.50, aspect * 0.29, abs(p.x));
  let void_fade_y = smoothstep(0.50, 0.31, abs(p.y));
  let edge_fade = void_fade_r * void_fade_x * void_fade_y;

  let abyss_tex = vnoise(p * 13.0 + vec2<f32>(1.7, 4.3 - t * 0.035));
  var col = vec3<f32>(0.0005, 0.0006, 0.0012)
          + vec3<f32>(0.0016, 0.0064, 0.0148) * exp(-r * r * 5.8) * edge_fade
          + vec3<f32>(0.0010, 0.0034, 0.0078) * abyss_tex * exp(-r * r * 7.5) * edge_fade;

  // Dark obsidian bathymetric rock body shaded by 3D slope chiaroscuro.
  let pal = occult_palette(h);
  let outer_mask = smoothstep(0.012, 0.115, h) * edge_fade;
  let thermal_core_m = smoothstep(0.42, 0.72, h);
  let dark_rock = (vec3<f32>(0.0022, 0.009, 0.024) * smoothstep(0.03, 0.24, h)
                 + pal * (0.010 * smoothstep(0.18, 0.85, h) + 0.013 * slope)) * hill * edge_fade;
  col = mix(col, vec3<f32>(0.0035, 0.0, 0.0), thermal_core_m * 0.84 * edge_fade);
  col = col + dark_rock * (1.0 - thermal_core_m * 0.68) * t_gain;

  // Ghostly abyssal pelagic whispers extending into the outer dark ocean (alpha = 0 => razor-sharp!).
  let ghost_mask = smoothstep(0.015, 0.08, h) * smoothstep(0.24, 0.13, h) * edge_fade;
  col = col + vec3<f32>(0.008, 0.072, 0.105) * (iso_fine * 0.34 + iso_major * 0.52) * ghost_mask;

  // Rich pure arterial wine underglow on steep caldera flanks (zero G/B; darker near sanctuary so filigree pops).
  let caldera_body = smoothstep(0.50, 0.96, h) * smoothstep(0.056, 0.115, r) * edge_fade;
  col = col + vec3<f32>(0.088, 0.0, 0.0) * caldera_body * 0.56 * t_gain;

  // Living arcane blood pulse riding smoothly outward from the center sanctuary across ridge crests.
  let pulse_wave = 0.5 + 0.5 * sin(r * 38.0 - t * 2.10);
  let vein_surge = 1.0 + 0.36 * pow(pulse_wave, 4.0) * smoothstep(0.42, 0.06, r);

  // Razor contour filaments etched like illuminated manuscript ink over obsidian.
  let line_luma = (0.30 + 0.70 * smoothstep(0.05, 0.28, h)) * (0.82 + 0.36 * slope) * vein_surge;
  let fine_w = mix(0.24, 0.66, smoothstep(0.06, 0.28, h));
  let maj_w = mix(0.32, 0.88, smoothstep(0.08, 0.32, h));
  let filament = (iso_fine * fine_w + iso_major * maj_w) * outer_mask * line_luma;
  col = col + pal * filament * t_gain;

  // Haunted bioluminescent teal-cyan shoreline ridge.
  let shore_e = (shore_band * (0.20 + 0.82 * iso_major) + shore_halo * 0.052) * edge_fade * vein_surge;
  col = col + vec3<f32>(0.018, 0.58, 0.78) * shore_e * t_gain;

  // Pure blood-crimson caldera crest veins (strict zero G/B keeps AgX crimson deep & royal, never orange mush!).
  let hot_wall = smoothstep(0.72, 1.08, h) * (0.04 + 0.60 * iso_fine + 0.76 * iso_major) * edge_fade;
  col = col + vec3<f32>(0.48, 0.0, 0.0) * hot_wall * vein_surge * t_gain;

  // === Selective Bloom Alpha Accumulator (0 = razor crisp / dark void, 1 = radiant fire) ===
  var bloom_m = clamp(shore_band * iso_major * 0.72 * edge_fade + hot_wall * 0.62, 0.0, 1.0);

  // === THE CENTERPIECE: Radiant Gothic-Occult Abyssal Eye & Reliquary Sanctuary ===
  let heart_r = r;
  let sanct_pool_m = smoothstep(0.080, 0.048, heart_r);
  let rim_cusp = 0.070 + 0.0046 * cos(ang * 8.0 + t * 0.035);
  let rim_wall = exp(-pow((heart_r - rim_cusp) / 0.0055, 2.0));
  let breath_eye = 0.88 + 0.16 * sin(t * 2.00);

  // Carve the crater heart into a dark obsidian mirror pool with a carved moat beneath the outer silver collar.
  let pool_bg = vec3<f32>(0.0014, 0.0001, 0.0002)
              + vec3<f32>(0.095, 0.0, 0.0) * exp(-pow(heart_r / 0.052, 2.0)) * 0.48 * breath_eye;
  let pool_rings = (1.0 - smoothstep(0.18, 0.88, abs(fract(heart_r * 210.0 - t * 0.30 + vnoise(p * 26.0) * 0.25) - 0.5) / max(fw_h * 0.6, 0.08)))
                 * smoothstep(0.020, 0.068, heart_r) * smoothstep(0.084, 0.072, heart_r);
  let pool_col = pool_bg + vec3<f32>(0.50, 0.0, 0.0) * pool_rings * 0.46 * breath_eye;
  col = mix(col, pool_col, sanct_pool_m * 0.98);
  let moat_dark = exp(-pow((heart_r - 0.0685) / 0.0042, 2.0));
  col = col * (1.0 - moat_dark * 0.78);
  col = col + vec3<f32>(0.62, 0.002, 0.0) * rim_wall * (0.24 + 0.72 * iso_fine) * breath_eye * glow_gain;
  bloom_m = max(bloom_m, rim_wall * 0.52 * glow_gain);

  // Whisper-quiet gothic reliquary astrolabe filigree (alpha = 0 => razor-sharp etched metal!).
  let lw = max(px * 0.74, 0.00046);
  var sigil_silver = 0.0;
  var sigil_cool = 0.0;
  var sigil_warm = 0.0;

  // Outer ghostly cathedral compass circles & slender vertical meridian diamond anchors.
  let ring_outer = (1.0 - smoothstep(lw * 0.4, lw * 1.35, abs(heart_r - 0.275))) * 0.19 * edge_fade;
  let ring_mid = (1.0 - smoothstep(lw * 0.4, lw * 1.30, abs(heart_r - 0.198))) * 0.22 * edge_fade;
  let dash_o = smoothstep(0.42, 0.48, fract((ang + PI) / TAU * 64.0)) * (1.0 - smoothstep(0.84, 0.90, fract((ang + PI) / TAU * 64.0)));
  sigil_cool = max(sigil_cool, ring_outer * mix(0.22, 1.0, dash_o));
  sigil_cool = max(sigil_cool, ring_mid * 0.70);

  let card_x = (1.0 - smoothstep(lw * 0.35, lw * 1.25, abs(p.x))) * smoothstep(0.45, 0.24, abs(p.y)) * smoothstep(0.032, 0.080, abs(p.y));
  let card_y = (1.0 - smoothstep(lw * 0.35, lw * 1.25, abs(p.y))) * smoothstep(0.24, 0.13, abs(p.x)) * smoothstep(0.030, 0.072, abs(p.x));
  sigil_cool = max(sigil_cool, card_y * 0.22 * edge_fade);
  sigil_silver = max(sigil_silver, card_x * 0.26 * smoothstep(0.46, 0.36, abs(p.y)));

  // Subtle top & bottom cathedral lancet diamond ornaments anchoring the vertical void.
  for (var si = -1; si <= 1; si = si + 2) {
    let dy = p.y - f32(si) * 0.360;
    let dm = abs(p.x) * 1.48 + abs(dy);
    sigil_silver = max(sigil_silver, (1.0 - smoothstep(lw * 0.35, lw * 1.25, abs(dm - 0.0155))) * 0.52);
    sigil_silver = max(sigil_silver, smoothstep(0.0036, 0.0014, dm) * 0.68);
  }

  // 12 crisp molten radial fissure hairlines inside the sanctuary ring.
  let ray12 = abs(fract((ang + PI) / TAU * 12.0 + 0.5) - 0.5) * (TAU * heart_r / 12.0);
  let ray12_m = (1.0 - smoothstep(lw * 0.34, lw * 1.10, ray12)) * smoothstep(0.030, 0.044, heart_r) * smoothstep(0.118, 0.068, heart_r);
  sigil_warm = max(sigil_warm, ray12_m * 0.56);

  // Counter-rotating double gothic astrolabe tick collar (cool bone-silver outer, blood-ruby inner).
  let a_cw = ang + t * 0.085;
  let a_ccw = ang - t * 0.06;
  let t1_px = abs(fract((a_cw + PI) / TAU * 48.0 + 0.5) - 0.5) * (TAU * 0.096 / 48.0);
  let t2_px = abs(fract((a_ccw + PI) / TAU * 24.0 + 0.5) - 0.5) * (TAU * 0.062 / 24.0);
  let tick_r1 = (1.0 - smoothstep(lw * 0.34, lw * 1.12, t1_px)) * step(0.091, heart_r) * step(heart_r, 0.099);
  let tick_r2 = (1.0 - smoothstep(lw * 0.34, lw * 1.12, t2_px)) * step(0.058, heart_r) * step(heart_r, 0.064);
  let collar_r = 1.0 - smoothstep(lw * 0.38, lw * 1.25, abs(heart_r - 0.095));
  sigil_silver = max(sigil_silver, tick_r1 * 0.38 + collar_r * 0.16);
  sigil_warm = max(sigil_warm, tick_r2 * 0.65);

  // Sacred 8-pointed occult octagram (two interlaced razor squares) etched inside the crater heart!
  let p_oct_a = rot2(p, t * 0.045);
  let p_oct_b = rot2(p, t * 0.045 + PI * 0.25);
  let d_sq_a = abs(sd_box(p_oct_a, vec2<f32>(0.039)));
  let d_sq_b = abs(sd_box(p_oct_b, vec2<f32>(0.039)));
  let octagram = 1.0 - smoothstep(lw * 0.36, lw * 1.25, min(d_sq_a, d_sq_b));
  let oct_ring = 1.0 - smoothstep(lw * 0.38, lw * 1.25, abs(heart_r - 0.055));
  let oct_outer = 1.0 - smoothstep(lw * 0.38, lw * 1.25, abs(heart_r - 0.069));
  sigil_warm = max(sigil_warm, octagram * 0.95 + oct_ring * 0.72);
  sigil_silver = max(sigil_silver, oct_outer * 0.32);

  // 8 razor gothic lancet needle cusps ringing the octagram perimeter.
  let cusp_ang = (a_cw + PI) / TAU * 8.0;
  let cusp_p = abs(fract(cusp_ang + 0.5) - 0.5) * (TAU * heart_r / 8.0);
  let cusp_needle = (1.0 - smoothstep(lw * 0.28, lw * 0.95, cusp_p - (0.079 - heart_r) * 0.13))
                  * step(0.055, heart_r) * step(heart_r, 0.079);
  sigil_warm = max(sigil_warm, cusp_needle * 0.72);

  // Delicate cathedral thorn serifs etched above & below the eye curve.
  let thorn_p = abs(fract((p.x + 0.022) / 0.0055) - 0.5) * 0.0055;
  let thorn_mask = step(abs(p.x), 0.017) * step(0.0175, abs(p.y)) * step(abs(p.y), 0.0225);
  let thorns = (1.0 - smoothstep(lw * 0.28, lw * 0.95, thorn_p)) * thorn_mask * smoothstep(0.0225, 0.0175, abs(p.y));
  sigil_silver = max(sigil_silver, thorns * 0.52);

  // Hypnotic Abyssal Eye (horizontal lancet vesica piscis framing a tall obsidian vertical slit iris).
  let eye_open = 0.025 + 0.0020 * sin(t * 2.00);
  let d_eye_outer = sd_vesica(vec2<f32>(p.y, p.x), 0.044, eye_open);
  let d_eye_inner = sd_vesica(vec2<f32>(p.y, p.x), 0.039, eye_open - 0.0018);
  let eye_lid = (1.0 - smoothstep(lw * 0.42, lw * 1.45, abs(d_eye_outer))) * 1.05;
  let eye_lid2 = (1.0 - smoothstep(lw * 0.35, lw * 1.20, abs(d_eye_inner))) * 0.65;
  let eye_mask = 1.0 - smoothstep(-lw * 0.55, lw * 0.55, d_eye_outer);

  // Deep abyssal sclera + 32 razor crimson iris striations + slender obsidian slit pupil.
  let iris_r = length(p);
  let iris_ring = exp(-pow((iris_r - 0.0132) / 0.0032, 2.0));
  let iris_fib = 0.40 + 0.60 * pow(0.5 + 0.5 * sin(ang * 32.0 + t * 0.45), 1.6);
  let slit_w = 0.0018 + 0.00045 * sin(t * 2.00);
  let d_slit = sd_vesica(p, 0.021, 0.021 - slit_w);
  let slit_dark = 1.0 - smoothstep(-lw * 0.45, lw * 0.45, d_slit);
  let slit_rim = exp(-pow(abs(d_slit) / 0.0015, 2.0));

  let eye_interior = vec3<f32>(0.006, 0.0, 0.0)
                   + vec3<f32>(1.38, 0.008, 0.0) * iris_ring * iris_fib * 0.90 * breath_eye
                   + vec3<f32>(2.10, 0.06, 0.0) * slit_rim * 0.72 * breath_eye;
  col = mix(col, eye_interior, eye_mask * 0.98);
  col = mix(col, vec3<f32>(0.0004, 0.0002, 0.0002), slit_dark * eye_mask * 0.99);

  // Tiny pale moon-silver specular glint perched on the upper-left iris edge.
  let spark_d = length(p - vec2<f32>(-0.0024, -0.0056));
  let spark_core = exp(-pow(spark_d / 0.0019, 2.0));
  let spark_cross = exp(-pow(abs(p.y + 0.0056) / 0.00065, 2.0)) * exp(-pow(abs(p.x + 0.0024) / 0.0065, 2.0))
                  + exp(-pow(abs(p.x + 0.0024) / 0.00065, 2.0)) * exp(-pow(abs(p.y + 0.0056) / 0.0065, 2.0));

  col = col + vec3<f32>(0.16, 0.48, 0.60) * sigil_cool;
  col = col + vec3<f32>(0.54, 0.46, 0.50) * sigil_silver;
  col = col + vec3<f32>(0.90, 0.014, 0.008) * sigil_warm * (0.76 + 0.30 * breath_eye) * glow_gain;
  col = col + vec3<f32>(1.88, 0.055, 0.006) * (eye_lid * 0.84 + eye_lid2 * 0.42) * breath_eye * glow_gain;
  col = col + vec3<f32>(3.40, 2.65, 2.55) * (spark_core * 1.0 + spark_cross * 0.28) * glow_gain;

  // Keep selective bloom razor-tight on glowing eye corona & pupil spark (filigree stays glass-crisp!).
  bloom_m = max(bloom_m, clamp(eye_mask * (iris_ring * 0.88 + slit_rim * 0.96) + eye_lid * 0.72 + spark_core * 1.0, 0.0, 1.0));

  // Delicate pinpoint celestial ember & cyan dust motes orbiting strictly outside the inner caldera.
  var mote_col = vec3<f32>(0.0);
  var mote_bloom = 0.0;
  for (var mi = 0; mi < 18; mi = mi + 1) {
    let fi = f32(mi);
    let seed = hash21(vec2<f32>(fi * 17.3, fi * 43.1));
    let seed2 = hash21(vec2<f32>(fi * 29.7, fi * 11.9));
    let base_r = 0.165 + seed * 0.235;
    let spd = (0.035 + seed2 * 0.075) * select(-1.0, 1.0, (mi % 2) == 0);
    let ma = seed * TAU + t * spd;
    let mr = base_r + sin(t * 0.85 + fi) * 0.006;
    let mp = vec2<f32>(cos(ma) * mr * 0.86, sin(ma) * mr * 1.18);
    let md = length(p - mp);
    let m_twink = 0.30 + 0.70 * (0.5 + 0.5 * sin(t * (1.6 + seed * 2.2) + fi * 2.1));
    let m_pt = exp(-pow(md / (0.0008 + seed2 * 0.0007), 2.0)) * m_twink * edge_fade;
    let m_hue = mix(vec3<f32>(0.05, 0.85, 1.10), vec3<f32>(1.45, 0.01, 0.0), step(0.45, seed));
    mote_col = mote_col + m_hue * m_pt * 0.92;
    mote_bloom = max(mote_bloom, m_pt * 0.65);
  }
  col = col + mote_col;
  bloom_m = max(bloom_m, mote_bloom);

  // Seamless abyssal ink vignette guarantees pure glass-black corners (0.0005 floor).
  let corner_pure = smoothstep(0.58, 0.26, length(p * vec2<f32>(1.06, 0.86)));
  col = mix(vec3<f32>(0.0005, 0.0006, 0.0012), col, corner_pure);
  bloom_m = bloom_m * corner_pure;

  return vec4<f32>(max(col, vec3<f32>(0.0005, 0.0005, 0.0008)), clamp(bloom_m, 0.0, 1.0));
}
