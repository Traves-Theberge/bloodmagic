// SPDX-License-Identifier: MIT
// Study 26 — Crimson Storm Vortex (HDR linear + AgX Punchy + selective bloom).
// Dense layered arterial-crimson cosmic cyclone with broken wispy tendrils, clotted-blood
// interconnecting storm haze, dramatic inward throat luminance funnel, billowing isotropic
// cumulonimbus anvil domes with moody horizon fog veil, pinpoint stars & streamline embers.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1, p2, study_id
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

fn hash31(p: vec3<f32>) -> f32 {
  var q = fract(p * 0.1031);
  q = q + dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, s.x);
  let nx10 = mix(n010, n110, s.x);
  let nx01 = mix(n001, n101, s.x);
  let nx11 = mix(n011, n111, s.x);
  return mix(mix(nx00, nx10, s.y), mix(nx01, nx11, s.y), s.z);
}

fn fbm3_5(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.52;
  for (var i = 0; i < 5; i = i + 1) {
    acc = acc + amp * vnoise3(p);
    p = vec3<f32>(p.x * 0.80 - p.y * 0.60, p.x * 0.60 + p.y * 0.80, p.z * 1.05) * 2.09 + vec3<f32>(3.1, 7.3, 5.7);
    amp = amp * 0.50;
  }
  return acc;
}

fn fbm3_3(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.54;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * vnoise3(p);
    p = vec3<f32>(p.x * 0.80 - p.y * 0.60, p.x * 0.60 + p.y * 0.80, p.z) * 2.13 + vec3<f32>(5.3, 2.9, 9.1);
    amp = amp * 0.50;
  }
  return acc;
}

fn rfbm2_4(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.54;
  let m = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    let n = 1.0 - abs(bm_vnoise(p) * 2.0 - 1.0);
    acc = acc + n * n * amp;
    p = m * p * 2.14 + vec2<f32>(4.7, 9.3);
    amp = amp * 0.50;
  }
  return acc;
}

// Plump rounded billowing cumulonimbus dome (steep soft flanks, broad rounded cauliflower caps).
fn worley_billow(p: vec2<f32>, phase: f32) -> f32 {
  let i = floor(p);
  let f = fract(p);
  var dmin = 2.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let rnd = bm_hash22(i + g);
      let o = 0.5 + 0.34 * sin(phase + BM_TAU * rnd);
      let diff = g + o - f;
      dmin = min(dmin, dot(diff, diff));
    }
  }
  let v = clamp(1.0 - sqrt(dmin) * 0.88, 0.0, 1.0);
  // Broad spherical puff profile (< 0.7 exponent yields fat rounded cumulus crowns).
  return pow(max(v, 0.0), 0.58);
}

// Curved concave horizon cradling the colossal cyclone above the cloud amphitheater.
fn horizon_curve(uv_x: f32) -> f32 {
  let cx = uv_x - 0.5;
  return 0.648 - 0.27 * cx * cx;
}

// Perspective warp around the eye: tight circular singularity widening gently into outer bowl.
fn vortex_coords(q_in: vec2<f32>) -> vec2<f32> {
  let r0 = length(q_in);
  let outer_flat = smoothstep(0.055, 0.36, r0);
  let x_scale = mix(1.00, 0.89, outer_flat);
  let y_scale = mix(1.02, 1.24, outer_flat * smoothstep(-0.30, 0.48, q_in.y));
  return vec2<f32>(q_in.x * x_scale, q_in.y * y_scale);
}

struct VortexSample {
  density: f32,
  haze: f32,
  cauli: f32,
  throat: f32,
  crest: f32,
};

// Multi-scale irregular logarithmic storm cyclone — zero atan2 seams, zero uniform hose rings!
fn eval_vortex(q_in: vec2<f32>, t: f32, detail: bool) -> VortexSample {
  let q = vortex_coords(q_in);
  let r = max(length(q), 0.004);
  let udir = q / r;

  // Steady differential rotation: inner throat churns faster than grand outer storm clouds.
  let rot_outer = -t * 0.24;
  let rot_mid = -t * 0.38;

  // Pure isotropic rigidly rotated coords — NO twist shear smearing clouds into scratches!
  let p_iso0 = rot2(rot_outer) * q;
  let p_iso1 = rot2(rot_mid) * q;

  // Heavy multi-scale domain warp breaks ring periodicity into surging storm fronts & tendrils.
  let macro_w = vec3<f32>(p_iso0 * 4.2, t * 0.08);
  let mwx = fbm3_3(macro_w) - 0.5;
  let mwy = fbm3_3(macro_w + vec3<f32>(13.7, 5.1, 2.9)) - 0.5;
  let warp_p = vec3<f32>(p_iso0 * 8.6 + vec2<f32>(mwx, mwy) * 1.6, t * 0.11);
  let wx = fbm3_3(warp_p) - 0.5;
  let wy = fbm3_3(warp_p + vec3<f32>(9.3, 4.7, 3.3)) - 0.5;

  // Radial wobble bends concentric spacing organically so arms bulge, pinch & split apart.
  let r_warped = max(r * (1.0 + mwx * 0.38 + wx * 0.18), 0.005);
  let lr = log(r_warped);

  // Multi-scale isotropic cauliflower billows & wispy frayed tendrils.
  let puff_xy = p_iso0 * 16.0 + vec2<f32>(mwx, mwy) * 2.2 + vec2<f32>(wx, wy) * 1.5;
  let puff_lo = select(fbm3_3(vec3<f32>(puff_xy, t * 0.12)), fbm3_5(vec3<f32>(puff_xy, t * 0.12)), detail);
  let puff_hi = rfbm2_4(p_iso1 * 34.0 + vec2<f32>(wy, -wx) * 3.4 + vec2<f32>(t * 0.22, -t * 0.16));
  let cauli_cell = worley_billow(p_iso0 * 21.0 + vec2<f32>(wx, wy) * 2.1, t * 0.18);
  let cauli = clamp(puff_lo * 0.48 + cauli_cell * 0.28 + puff_hi * 0.32 - 0.06, 0.0, 1.0);

  // Large-scale arm-thickness breakup modulator: swells one flank into a storm front, shatters the next!
  let arm_break = fbm3_3(vec3<f32>(p_iso0 * 5.2 + vec2<f32>(mwy, -mwx) * 1.3, t * 0.09 + 4.2));
  let wisp_field = fbm3_3(vec3<f32>(p_iso1 * 11.5 + vec2<f32>(wx, wy) * 2.4, t * 0.14 + 9.7));

  // Primary interlaced spiral carrier (integer complex powers -> 100% seam-free!).
  let twist_a = 9.8 * lr + rot_outer - t * 0.44 * exp(-r * 3.6);
  let wa_dir = rot2(twist_a + mwx * 2.9 + wx * 2.1 + (cauli - 0.5) * 1.45) * udir;
  let za1 = wa_dir.x;
  let za2 = wa_dir.x * wa_dir.x - wa_dir.y * wa_dir.y;
  let za3 = wa_dir.x * (wa_dir.x * wa_dir.x - 3.0 * wa_dir.y * wa_dir.y);
  let carrier_a = 0.5 + 0.5 * (za2 * 0.46 + za1 * 0.36 + za3 * 0.22);

  // Secondary thinner counter-phased trailing arm weaving *across* the gaps!
  let twist_b = 13.4 * lr + 1.85 + rot_mid * 0.85 - t * 0.36 * exp(-r * 3.2);
  let wb_dir = rot2(twist_b - mwy * 2.6 + wy * 1.9 + (puff_lo - 0.5) * 1.35) * udir;
  let zb1 = wb_dir.x;
  let zb2 = wb_dir.x * wb_dir.x - wb_dir.y * wb_dir.y;
  let carrier_b = 0.5 + 0.5 * (zb2 * 0.54 + zb1 * 0.46);

  let outer_mix = smoothstep(0.085, 0.42, r);

  // Primary billowing storm front broken heavily by arm_break (no uniform hose thickness!).
  let shape_a = carrier_a * 0.62 + cauli * 0.56 + (arm_break - 0.48) * 0.58 + (puff_hi - 0.48) * 0.24;
  let arm_a = smoothstep(mix(0.46, 0.68, outer_mix), mix(0.92, 1.12, outer_mix), shape_a);

  // Secondary thinner wispy tendrils threading between the major swirling bands.
  let shape_b = carrier_b * 0.64 + wisp_field * 0.52 + (puff_hi - 0.46) * 0.34;
  let arm_b = smoothstep(mix(0.60, 0.78, outer_mix), mix(0.98, 1.14, outer_mix), shape_b) * 0.58;

  // Lacy shredded edges bridging primary fronts & secondary tendrils organically.
  let tendril_bridge = smoothstep(0.42, 0.84, puff_lo * 0.58 + wisp_field * 0.46 + (carrier_a + carrier_b - 1.0) * 0.28);
  let outer_clouds = clamp((arm_a + arm_b * (0.55 + 0.65 * cauli)) * (0.46 + 0.80 * cauli) + tendril_bridge * 0.16 * (1.0 - outer_mix * 0.45), 0.0, 1.0);

  // Rich smoky dark-burgundy/clotted-blood body haze weaving continuously across the funnel!
  let haze_swirl = 0.5 + 0.5 * (za1 * 0.32 + zb2 * 0.28);
  let haze_raw = (haze_swirl * 0.38 + puff_lo * 0.44 + arm_break * 0.34) * (1.0 - smoothstep(0.24, 0.64, r));
  let haze = clamp(smoothstep(0.22, 0.86, haze_raw), 0.0, 1.0);

  // Roaring recessed vertical helical inner funnel throat (packed dense arterial ribs).
  let throat_zone = smoothstep(0.27, 0.060, r);
  let th_dir = rot2(17.2 * log(max(r, 0.005)) - t * 0.76 + wx * 1.15) * udir;
  let th_z2 = th_dir.x * th_dir.x - th_dir.y * th_dir.y;
  let th_rings = 0.5 + 0.5 * sin(log(max(r, 0.005)) * 90.0 - t * 1.60 + th_z2 * 3.8 + (puff_lo - 0.5) * 5.6);
  let th_ribs = 0.5 + 0.5 * (th_dir.x * 0.38 + th_z2 * 0.62);
  let th_tex = (th_rings * 0.54 + th_ribs * 0.46) * (0.52 + 0.74 * cauli) * (0.64 + 0.52 * puff_hi);

  // Razor-crisp circular obsidian singularity eye cavity (zero haze/bloom inside).
  let eye_r = 0.044;
  let eye_cut = smoothstep(eye_r - 0.002, eye_r + 0.004, r);
  let outer_fade = 1.0 - smoothstep(0.38, 0.68, r);

  let raw_d = mix(outer_clouds, max(th_tex * 1.04, outer_clouds * 0.80), throat_zone * 0.78);
  let density = clamp(raw_d, 0.0, 1.0) * eye_cut * outer_fade;
  let crest = clamp(puff_hi * 0.52 + cauli_cell * 0.48, 0.0, 1.0) * smoothstep(0.08, 0.78, density);

  var out: VortexSample;
  out.density = density;
  out.haze = haze * eye_cut * (1.0 - smoothstep(0.42, 0.72, r));
  out.cauli = cauli;
  out.throat = throat_zone * eye_cut;
  out.crest = crest;
  return out;
}

// Round billowing cumulonimbus storm domes (NO horizontal ocean wave stripes!).
fn eval_cumulus_h(wp: vec2<f32>, t: f32) -> f32 {
  let p = wp + vec2<f32>(0.0, -t * 0.16);

  // Soft isotropic domain warp creates organic cauliflower cloud-tower clusters.
  let wx = bm_fbm4(p * 0.42 + vec2<f32>(1.7, 5.2)) - 0.5;
  let wy = bm_fbm4(p * 0.42 + vec2<f32>(8.3, 2.1)) - 0.5;
  let q = p + vec2<f32>(wx, wy) * 0.92;

  // Nearly isotropic dome proportions (fat round billowing heads, ZERO ocean-ripple stretching!).
  let d0 = worley_billow(q * vec2<f32>(0.88, 1.02), t * 0.13);
  let d1 = worley_billow(q * vec2<f32>(1.88, 2.10) + vec2<f32>(4.3, 2.7), t * 0.19);
  let d2 = worley_billow(q * vec2<f32>(3.85, 4.25) + vec2<f32>(9.2, 6.4), t * 0.25);

  // Fluffy multi-octave FBM + ruffled cauliflower edges giving crisp sculptural cumulus crowns.
  let fb = bm_fbm4(q * 1.55 + vec2<f32>(12.1, 3.4));
  let fine = bm_fbm4(q * 4.20 - vec2<f32>(3.1, 7.6));
  let ruffle = rfbm2_4(q * 3.10 + vec2<f32>(7.4, 2.8));

  // Cluster billows into dramatic towering storm heads separated by deep soft valleys.
  let cluster = smoothstep(0.22, 0.84, bm_fbm4(q * 0.56 + vec2<f32>(6.4, 1.9)));
  let puffs = d0 * 0.54 + d1 * 0.30 + d2 * 0.16;
  let h = puffs * (0.58 + 0.44 * fb) * (0.72 + 0.50 * cluster) + (fine - 0.48) * 0.16 + (ruffle - 0.36) * 0.15;
  return clamp(pow(max(h, 0.0), 1.10), 0.0, 1.38);
}

// Secondary soft distant anvil cloud shelf for layered vertical depth.
fn eval_anvil_layer(wp: vec2<f32>, t: f32) -> f32 {
  let p = wp * 0.72 + vec2<f32>(3.4, -t * 0.10 + 7.1);
  let wx = bm_fbm4(p * 0.50) - 0.5;
  let q = p + vec2<f32>(wx, -wx) * 0.65;
  let d = worley_billow(q * vec2<f32>(1.10, 1.22), t * 0.11);
  let fb = bm_fbm4(q * 2.05 + vec2<f32>(5.2, 8.1));
  return clamp(d * (0.55 + 0.55 * fb), 0.0, 1.2);
}

// Diamond-crisp pinpoint starfield (tiny cool-white glints peeking through thin dark haze).
fn eval_stars(uv: vec2<f32>, aspect: f32, t: f32) -> f32 {
  let p_base = vec2<f32>(uv.x * aspect, uv.y);
  var stars = 0.0;
  for (var layer = 0; layer < 3; layer = layer + 1) {
    let sc = select(select(86.0, 148.0, layer == 1), 228.0, layer == 2);
    let p = p_base * sc + vec2<f32>(f32(layer) * 23.7, f32(layer) * 41.3);
    let cell = floor(p);
    let f = fract(p) - 0.5;
    let h = bm_hash22(cell + vec2<f32>(f32(layer) * 53.0, 11.0));
    let thresh = select(select(0.958, 0.946, layer == 1), 0.935, layer == 2);
    let keep = step(thresh, h.x);
    let jitter = (bm_hash22(cell + vec2<f32>(17.3, 29.1)) - 0.5) * 0.72;
    let d = length(f - jitter);
    let rad = select(select(0.062 + 0.028 * h.y, 0.052 + 0.024 * h.y, layer == 1), 0.044 + 0.020 * h.y, layer == 2);
    let twinkle = 0.80 + 0.20 * sin(t * (1.1 + h.y * 2.2) + h.x * 62.8);
    let glint = exp(-d * d / max(rad * rad, 1e-4)) * keep * twinkle;
    let gain = select(select(2.1, 1.35, layer == 1), 0.88, layer == 2);
    stars = stars + glint * gain;
  }
  return stars;
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let uv = in.uv;

  let eye_uv = vec2<f32>(0.5, 0.340);
  let q = (uv - eye_uv) * vec2<f32>(1.0, 1.0 / aspect);
  let r_eye = length(vortex_coords(q));
  let horiz_y = horizon_curve(uv.x);

  // Soft wide fading boundary so crimson vortex vapor dissolves into rising horizon mist.
  let sky_mask = 1.0 - smoothstep(horiz_y - 0.145, horiz_y + 0.015, uv.y);

  // Pure obsidian sky abyss (zero bloom alpha so dark void stays glass-pure).
  var col = vec3<f32>(0.0003, 0.0003, 0.00045);
  var bloom_a = 0.0;

  // Stars gently veiled out well before the cloud horizon — zero hard star-vs-cloud line!
  let star_zone = smoothstep(0.046, 0.072, r_eye) * (1.0 - smoothstep(horiz_y - 0.25, horiz_y - 0.03, uv.y));
  let stars = eval_stars(uv, aspect, t) * star_zone;
  col = col + vec3<f32>(0.90, 0.93, 1.00) * stars;
  bloom_a = max(bloom_a, clamp(stars * 0.22, 0.0, 0.50));

  // Upper sky: Towering layered arterial-crimson cyclone funnel.
  if (uv.y < horiz_y + 0.06) {
    let vs = eval_vortex(q, t, true);

    // 2-scale directional occlusion toward the roaring inner eye throat.
    let to_eye = -normalize(q + vec2<f32>(1e-5, 0.0));
    let vs_near = eval_vortex(q + to_eye * 0.0068, t, false);
    let vs_far = eval_vortex(q + to_eye * 0.019, t, false);
    let vs_out = eval_vortex(q - to_eye * 0.0080, t, false);

    let bevel_in = clamp((vs.density - vs_near.density) * 4.0, 0.0, 1.6);
    let bevel_out = clamp((vs.density - vs_out.density) * 2.0, 0.0, 1.0);
    let self_ao = clamp(1.0 - vs_far.density * 0.56, 0.20, 1.0);

    // Strong inward radial energy funnel: outer wisps smolder dark burgundy, throat roars ruby!
    let radial_funnel = mix(0.32, 1.48, exp(-max(r_eye - 0.048, 0.0) * 5.2));
    let edge_taper = 1.0 - smoothstep(0.38, 0.72, r_eye);

    // Deep smoky clotted-blood haze weaving continuously between bright spiral crests (ZERO G/B!).
    let haze_r = vs.haze * (0.022 + 0.056 * radial_funnel) * edge_taper;

    // Velvety pure arterial blood-crimson clouds (STRICTLY ZERO G/B under AgX Punchy!).
    let body_ruby = pow(max(vs.density, 0.0), 1.56) * (0.050 + 0.21 * vs.cauli) * self_ao;
    let lit_crown = pow(max(vs.density, 0.0), 1.22) * (bevel_in * 0.46 + bevel_out * 0.12) * (0.44 + 0.86 * vs.crest);
    let ridge_vein = pow(max(vs.crest * vs.density, 0.0), 2.18) * (0.32 + 0.54 * bevel_in);

    // Intense roaring helical funnel wall plunging cleanly into pure obsidian eye cavity.
    let eye_lip = smoothstep(0.043, 0.056, r_eye);
    let throat_env = vs.throat * exp(-max(r_eye - 0.062, 0.0) * 11.0) * eye_lip;
    let throat_glow = throat_env * pow(max(vs.density, 0.0), 1.12) * (0.46 + 0.62 * vs.crest);
    let throat_halo = exp(-r_eye * 8.4) * smoothstep(0.046, 0.072, r_eye) * 0.095;

    let crimson_r = ((body_ruby + lit_crown + ridge_vein) * radial_funnel * mix(0.45, 1.0, edge_taper) + throat_glow * 0.88) * eye_lip + haze_r * eye_lip + throat_halo;

    // Occlude stars fully behind dense arms while letting faint glints peek through thin smoky haze.
    let haze_occ = vs.haze * 0.46 * sky_mask;
    let cloud_occ = clamp(max(pow(max(vs.density, 0.0), 0.72) * 1.15, haze_occ), 0.0, 1.0) * sky_mask;
    col = col * (1.0 - cloud_occ * 0.94);
    col = col + vec3<f32>(crimson_r, 0.0, 0.0) * sky_mask;

    // Tight selective bloom ONLY on roaring throat lip & sharpest bright inner crests.
    let crest_bloom = smoothstep(0.30, 0.95, crimson_r) * sky_mask;
    bloom_a = mix(bloom_a * (1.0 - cloud_occ * 0.90), clamp(crest_bloom * 0.76, 0.0, 0.88), clamp(cloud_occ, 0.0, 1.0));
  }

  // Lower 36%: Soft billowing cumulonimbus storm amphitheater + brooding misty horizon veil.
  if (uv.y > horiz_y - 0.14) {
    let cx = uv.x - 0.5;
    let local_y = max(uv.y - (horiz_y - 0.025), 0.008);

    // Gentler perspective foreshortening yields fat sculptural billowing cumulus towers (NOT ripples!).
    let pz = 0.86 / (local_y + 0.095);
    let px = cx * pz * 1.12;
    let wp_base = vec2<f32>(px, pz * 0.88);

    // Smooth parallax height displacement for real overlapping rounded cumulus domes.
    var wp = wp_base;
    var h = eval_cumulus_h(wp, t);
    wp = wp_base - vec2<f32>(0.0, h * 0.36);
    h = eval_cumulus_h(wp, t);
    wp = wp_base - vec2<f32>(0.0, h * 0.38);
    h = eval_cumulus_h(wp, t);

    // Secondary soft anvil layer tucked beneath for vertical cloud-stack depth.
    let h_anvil = eval_anvil_layer(wp_base - vec2<f32>(0.0, h * 0.16), t);

    // Soft backlit scattering taps toward distant horizon (+z) & gentle side wrapping.
    let h_far = eval_cumulus_h(wp + vec2<f32>(0.0, 0.24), t);
    let h_far2 = eval_cumulus_h(wp + vec2<f32>(0.0, 0.62), t);
    let h_near = eval_cumulus_h(wp - vec2<f32>(0.0, 0.20), t);
    let h_lx = eval_cumulus_h(wp + vec2<f32>(-0.22, 0.0), t);
    let h_rx = eval_cumulus_h(wp + vec2<f32>(0.22, 0.0), t);

    let slope_y = h_far - h_near;
    let slope_x = h_lx - h_rx;
    let occ_far = clamp((h_far2 - h) * 1.15 + (h_far - h) * 0.60, 0.0, 0.90);

    // Broad velvety matte cloud scattering with crisp glowing backlit cotton-ash dome crowns!
    let backlit = clamp(max(h - h_near, 0.0) * 3.4 + max(-slope_y, 0.0) * 1.9, 0.0, 1.9);
    let dome_top = smoothstep(0.34, 0.86, h);
    let powder_rim = pow(max(backlit, 0.0), 1.22) * (0.36 + 0.78 * dome_top) * (1.0 - occ_far * 0.44);
    let side_soft = clamp(abs(slope_x) * 0.92, 0.0, 0.46) * dome_top * (0.42 + 0.58 * backlit);

    // Muted cool slate-charcoal midtones with deep rounded shadowed valleys (zero brown/pink!).
    let ao = pow(max(smoothstep(0.18, 0.86, h), 0.0), 1.72);
    let depth_fade = smoothstep(0.0, 0.17, local_y);
    let fg_balance = 0.82 + 0.24 * smoothstep(0.08, 0.34, local_y);

    let slate_valley = vec3<f32>(0.0028, 0.0030, 0.0042);
    let anvil_col = vec3<f32>(0.036, 0.038, 0.048);
    let slate_body = vec3<f32>(0.125, 0.129, 0.146);
    let ash_rim = vec3<f32>(0.76, 0.78, 0.86);

    var cloud_col = mix(slate_valley, anvil_col, smoothstep(0.15, 0.85, h_anvil) * 0.50);
    cloud_col = mix(cloud_col, slate_body, ao * 0.88 * (1.0 - occ_far * 0.38) + side_soft * 0.28);
    cloud_col = cloud_col + ash_rim * powder_rim * 0.98 * fg_balance * depth_fade;

    // Crisp luminous cotton-silver backlight right along the tallest billowing cumulus rims.
    let crown_puff = pow(max(powder_rim * dome_top, 0.0), 1.95) * 0.78 * depth_fade;
    cloud_col = cloud_col + vec3<f32>(0.90, 0.92, 1.00) * crown_puff;

    // Soft brooding smoky horizon mist cradling the curved cloud deck into the base of the vortex!
    let mist_env = exp(-max(uv.y - (horiz_y - 0.055), 0.0) * 14.0) * smoothstep(horiz_y - 0.14, horiz_y - 0.015, uv.y);
    let mist_fbm = 0.55 + 0.45 * bm_fbm4(vec2<f32>(cx * 3.2, (uv.y - horiz_y) * 12.0 - t * 0.10));
    let veil_col = vec3<f32>(0.038, 0.040, 0.050) * (0.65 + 0.35 * exp(-cx * cx * 3.8));

    let deck_alpha = smoothstep(horiz_y - 0.068, horiz_y + 0.098, uv.y);
    col = mix(col, cloud_col, deck_alpha);

    // Layer rising dark brooding fog softly over the transition band so there is ZERO hard horizon seam!
    let veil_alpha = clamp(mist_env * mist_fbm * 0.88, 0.0, 0.78);
    col = mix(col, veil_col, veil_alpha * (1.0 - deck_alpha * 0.45));

    // Gentle cool-ash glow strictly on highest cumulus crowns; zero haze in dark valleys/fog.
    let cloud_bloom = smoothstep(0.36, 1.05, crown_puff + powder_rim * 0.28) * 0.24 * depth_fade;
    bloom_a = mix(bloom_a, cloud_bloom, deck_alpha);
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}

// Pass 2: Fine instanced arterial embers & crisp cool-silver ash specks spiraling inward.
struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) kind: f32,
  @location(2) energy: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0, -1.0), vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>( 1.0, -1.0), vec2<f32>( 1.0,  1.0)
  );
  let lp = quad[vid];
  let fi = f32(iid);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = u.u0.x * max(u.u1.x, 0.0);

  let h0 = bm_hash22(vec2<f32>(fi * 1.13 + 3.7, fi * 0.71 + 19.3));
  let h1 = bm_hash22(vec2<f32>(fi * 2.41 + 9.2, fi * 1.57 + 5.1));

  let is_silver = step(0.42, h1.y);
  let speed = mix(0.11, 0.26, h0.y) * mix(1.0, 0.56, is_silver);
  let phase = fract(h0.x + t * speed);

  let r_start = mix(0.64, 0.14, h1.x * 0.55);
  let r = mix(r_start, 0.048, pow(max(phase, 0.0), 1.18));
  let ang = h1.x * BM_TAU - (1.0 - phase) * mix(3.4, 1.9, is_silver) - log(max(r, 0.045)) * 1.05;

  let dir = vec2<f32>(cos(ang), sin(ang));
  let tang = normalize(vec2<f32>(-dir.y, dir.x) + (-dir) * 0.24);
  let norm_v = vec2<f32>(-tang.y, tang.x);

  let outer_flat = smoothstep(0.055, 0.36, r);
  let q_pos = vec2<f32>(dir.x / mix(1.0, 0.89, outer_flat), dir.y / mix(1.02, 1.18, outer_flat)) * r;
  let eye_uv = vec2<f32>(0.5, 0.340);
  let uv_center = eye_uv + vec2<f32>(q_pos.x, q_pos.y * aspect);

  let horiz_y = horizon_curve(uv_center.x);
  let vis_horiz = 1.0 - smoothstep(horiz_y - 0.13, horiz_y - 0.015, uv_center.y);
  let vis_life = smoothstep(0.0, 0.14, phase) * (1.0 - smoothstep(0.84, 1.0, phase));
  let vis_eye = smoothstep(0.046, 0.060, r);
  // Funnel ember glow brighter toward the roaring inner throat matching the storm energy.
  let vis_funnel = mix(0.45, 1.15, exp(-max(r - 0.05, 0.0) * 5.0));
  let energy = vis_horiz * vis_life * vis_eye * vis_funnel * mix(0.65, 0.48, is_silver) * (0.45 + 0.80 * h1.x);

  let streak_len = mix(0.0048 + 0.0076 * h0.y, 0.0014 + 0.0015 * h0.y, is_silver);
  let streak_wid = mix(0.00080 + 0.00058 * h1.x, 0.00110 + 0.00068 * h0.y, is_silver);

  let off_q = tang * (lp.x * streak_len) + norm_v * (lp.y * streak_wid);
  let uv = uv_center + vec2<f32>(off_q.x, off_q.y * aspect);

  var out: EmberOut;
  out.pos = vec4<f32>(uv.x * 2.0 - 1.0, (1.0 - uv.y) * 2.0 - 1.0, 0.0, 1.0);
  out.local = lp;
  out.kind = is_silver;
  out.energy = energy;
  return out;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let d = length(in.local * vec2<f32>(1.0, 1.15));
  let glow = exp(-d * d * 7.5) * (1.0 - smoothstep(0.75, 1.0, d));
  let col_red = vec3<f32>(1.55, 0.0, 0.0);
  let col_sil = vec3<f32>(1.55, 1.62, 1.85);
  let rgb = mix(col_red, col_sil, in.kind) * glow * in.energy;
  let a = clamp(glow * in.energy * mix(0.58, 0.30, in.kind), 0.0, 0.82);
  return vec4<f32>(rgb, a);
}
