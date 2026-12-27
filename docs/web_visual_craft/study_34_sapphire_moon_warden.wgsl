// SPDX-License-Identifier: MIT
// Study 34 — Sapphire Moon Warden (CD-34)
// Sovereign hooded sentinel draped in deep nocturnal sapphire-obsidian & silver-ice starfield silk,
// seamless gothic hood into blazing crescent-moon & crystal cabochon clasp, sculpted dark velvet
// V-chevron tunic, translucent stardust-filled celestial orbs, half-res volumetric mist, and 4,100+ stars.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct StarData {
  pos_sz: vec4<f32>, // x, y, z (orb idx for kind 3), size
  col_kp: vec4<f32>, // r, g, b, kind_and_phase (floor=kind 0..4, fract=phase)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var fog_tex: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> stars: array<StarData>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: f32,
};

struct StarVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) quad: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) info: vec4<f32>, // kind, twinkle, size_px, depth_fade
};

const CLASP_POS: vec2<f32> = vec2<f32>(-0.002, 0.244);
const ORB_POS_0: vec2<f32> = vec2<f32>(-0.264, 0.232);
const ORB_POS_1: vec2<f32> = vec2<f32>(-0.268, -0.088);
const ORB_POS_2: vec2<f32> = vec2<f32>( 0.220, 0.160);
const ORB_POS_3: vec2<f32> = vec2<f32>( 0.244, 0.130);
const ORB_POS_4: vec2<f32> = vec2<f32>( 0.270, 0.146);
const ORB_POS_5: vec2<f32> = vec2<f32>( 0.226, 0.074);
const ORB_POS_6: vec2<f32> = vec2<f32>( 0.266, 0.036);
const ORB_POS_7: vec2<f32> = vec2<f32>( 0.238, -0.066);

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn ridge3_spatial(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    let r = 1.0 - abs(bm_vnoise3(q) * 2.0 - 1.0);
    acc = acc + amp * r * r;
    norm = norm + amp;
    q = vec3<f32>(
      q.x * 1.66 - q.y * 1.21 + 1.9,
      q.x * 1.21 + q.y * 1.66 - 1.1,
      q.z * 1.91 + 2.7
    );
    amp = amp * 0.50;
  }
  return acc / max(norm, 1e-5);
}

fn fbm3_fast(p_in: vec3<f32>) -> f32 {
  var q = p_in;
  var acc = 0.0;
  var amp = 0.52;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * bm_vnoise3(q);
    q = vec3<f32>(
      q.x * 1.72 - q.y * 1.18 + 3.1,
      q.x * 1.18 + q.y * 1.72 + 1.7,
      q.z * 2.01 - 2.3
    );
    amp = amp * 0.48;
  }
  return acc;
}

fn anim_time() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn orb_spec(idx: i32, t: f32) -> vec3<f32> {
  let fi = f32(idx);
  var base = ORB_POS_0;
  var rad = 0.024;
  var amp_y = 0.008;
  var amp_x = 0.0025;
  var spd = 0.68;
  if (idx == 0) { base = ORB_POS_0; rad = 0.023; amp_y = 0.009; spd = 0.62; }
  else if (idx == 1) { base = ORB_POS_1; rad = 0.023; amp_y = 0.011; spd = 0.56; }
  else if (idx == 2) { base = ORB_POS_2; rad = 0.0068; amp_y = 0.007; spd = 0.88; }
  else if (idx == 3) { base = ORB_POS_3; rad = 0.0112; amp_y = 0.010; spd = 0.78; }
  else if (idx == 4) { base = ORB_POS_4; rad = 0.0062; amp_y = 0.006; spd = 1.02; }
  else if (idx == 5) { base = ORB_POS_5; rad = 0.0124; amp_y = 0.009; spd = 0.72; }
  else if (idx == 6) { base = ORB_POS_6; rad = 0.0064; amp_y = 0.006; spd = 0.94; }
  else { base = ORB_POS_7; rad = 0.0315; amp_y = 0.012; amp_x = 0.0035; spd = 0.50; }
  let dx = sin(t * spd * 0.7 + fi * 1.9) * amp_x;
  let dy = sin(t * spd + fi * 2.31) * amp_y;
  return vec3<f32>(base.x + dx, base.y + dy, rad);
}

fn cloak_sway(y: f32, side: f32, t: f32) -> f32 {
  let drop = clamp((0.26 - y) / 0.74, 0.0, 1.0);
  let wave = sin(t * 1.02 - drop * 3.3 + side * 0.55) * 0.0048
           + sin(t * 0.45 - drop * 1.8) * 0.0028;
  return wave * drop * drop;
}

// Smooth C2 cloak wing boundaries for y in [-0.47, 0.28]
fn wing_bounds(y: f32, side: f32, t: f32) -> vec2<f32> {
  let s = clamp((0.280 - y) / 0.750, 0.0, 1.0);
  // Smooth bell-curve outer contour widening gently from shoulder to hip/hem then tucking gracefully
  let shoulder_in = 0.095 + 0.118 * pow(sin(clamp(s * 1.08, 0.0, 1.0) * BM_PI * 0.5), 0.72);
  let lower_tuck = smoothstep(0.68, 1.0, s);
  let outer_mag = mix(shoulder_in, 0.070 + 0.010 * max(side, 0.0), lower_tuck * lower_tuck * 0.96);
  let sway = cloak_sway(y, side, t);
  let outer_x = max(0.025, outer_mag + side * 0.003 * s) + sway * side;

  // Smooth C2 sweeping inner lapel (zero sharp knee!)
  let lapel_s = clamp(s, 0.0, 1.0);
  let inner_mag = 0.014 + 0.064 * (1.0 - exp(-lapel_s * 5.2)) - 0.012 * smoothstep(0.55, 1.0, lapel_s);
  let inner_x = max(0.014, inner_mag) + sway * side * 0.30;
  return vec2<f32>(inner_x, outer_x);
}

fn wing_bottom_y(u_frac: f32, side: f32) -> f32 {
  let u_c = clamp(u_frac, 0.0, 1.0);
  // Pointed swallowtail dropping lowest near inner-mid hem, ragged organic notches sweeping up
  let base_l = -0.464 + 0.018 * abs(u_c - 0.16) + 0.172 * pow(u_c, 1.42);
  let notch = sin(u_c * 24.0 + side * 2.1) * 0.0095
            + sin(u_c * 51.0 - side * 1.4) * 0.0046
            + cos(u_c * 14.0 + side * 0.8) * 0.0072;
  let asym = select(0.006, 0.0, side < 0.0);
  return base_l + asym + notch * smoothstep(0.06, 0.28, u_c);
}

// Lush broad domain-warped velvet folds + curved radiating shoulder drapery (zero barcode stripes!)
fn cloak_fold_height(p: vec2<f32>, side: f32, b: vec2<f32>, t: f32) -> f32 {
  let w = max(b.y - b.x, 0.01);
  let uw = clamp((abs(p.x) - b.x) / w, 0.0, 1.0);
  let s = clamp((0.280 - p.y) / 0.750, 0.0, 1.0);

  let warp = (fbm3_fast(vec3<f32>(p.x * 6.2 + side * 2.3, p.y * 3.8, t * 0.07)) - 0.5) * 0.55;
  let fan = uw * (3.1 + 0.9 * s) + s * 0.35 + warp;
  let f1 = 1.0 - abs(sin(fan * BM_PI + side * 0.50));
  let f2 = 0.5 + 0.5 * sin(fan * BM_PI * 1.65 - 1.1 + s * 2.0 + warp * 1.4);
  let soft_r = fbm3_fast(vec3<f32>((abs(p.x) - b.x) * 11.0, p.y * 5.2 - uw * 2.2, 1.4 + side * 0.7 + t * 0.04));

  // Soft curved tension folds fanning sideways & drooping gracefully around the clasp
  let rel_c = p - CLASP_POS;
  let rc = length(rel_c);
  let curve_flow = (rel_c.y + 0.035 * pow(abs(rel_c.x) / 0.14, 1.5)) * 68.0 + warp * 3.2;
  let collar_mask = exp(-rc * rc * 92.0) * smoothstep(0.010, 0.030, rc);
  let tension_h = pow(0.5 + 0.5 * sin(curve_flow), 2.2) * collar_mask * 1.25;

  let macro_arc = sin(uw * BM_PI * 0.92) * 0.42 + (1.0 - uw) * 0.24;
  return macro_arc + (pow(f1, 2.2) * 0.44 + f2 * 0.18 + soft_r * 0.18) * (0.42 + 0.58 * s) + tension_h;
}

// Sculpted gothic pointed hood blending seamlessly down into the mantle shoulder curve
fn hood_outer_half_w(y: f32) -> f32 {
  if (y > 0.478 || y < 0.220) { return -1.0; }
  let s = clamp((0.478 - y) / 0.258, 0.0, 1.0);
  let crown = pow(sin(clamp(s * 0.94, 0.0, 1.0) * BM_PI * 0.54), 0.60) * 0.078;
  let shoulder = pow(max(s - 0.54, 0.0) / 0.46, 1.90) * 0.042;
  return 0.005 + crown + shoulder;
}

fn hood_inner_half_w(y: f32) -> f32 {
  if (y > 0.432 || y < 0.244) { return -1.0; }
  let s = clamp((0.432 - y) / 0.188, 0.0, 1.0);
  let top_arch = pow(sin(clamp(s, 0.0, 1.0) * BM_PI * 0.56), 0.62) * 0.050;
  let jaw_taper = pow(max(s - 0.42, 0.0) / 0.58, 1.22) * 0.028;
  return max(0.0, top_arch - jaw_taper);
}

// Sloping rounded shoulder contour shared by wing top & hood merge (zero detached cap seam!)
fn wing_top_y(apx: f32) -> f32 {
  return 0.278 - 0.085 * pow(clamp(max(apx - 0.032, 0.0) / 0.11, 0.0, 1.0), 1.45);
}

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

// ---------- Half-res volumetric nocturnal fog pass (smokeTarget ping-pong) ----------
@fragment
fn fs_fog(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, 0.5 - in.uv.y);
  let t = anim_time();

  let drift1 = vec2<f32>(t * 0.044, -t * 0.010);
  let drift2 = vec2<f32>(-t * 0.024, t * 0.008);
  let n1 = fbm3_fast(vec3<f32>(p * vec2<f32>(4.8, 7.6) + drift1, t * 0.08));
  let n2 = fbm3_fast(vec3<f32>(p * vec2<f32>(9.4, 12.8) + drift2 + vec2<f32>(n1 * 0.65, -n1 * 0.35), t * 0.12 + 3.1));
  let wisp = smoothstep(0.38, 0.88, n1 * 0.56 + n2 * 0.44);

  // Subtle low nocturnal ground mist ONLY hugging the dark sanctuary floor (whisper-quiet luxury!)
  let floor_band = smoothstep(-0.26, -0.46, p.y) * (0.35 + 0.65 * smoothstep(-0.52, -0.38, p.y));
  let win_ray = exp(-bm_sq((p.x - 0.25) + (p.y - 0.24) * 0.32) * 32.0) * smoothstep(-0.04, 0.38, p.y);
  var orb_scatter = 0.0;
  for (var i = 0; i < 8; i = i + 1) {
    let o = orb_spec(i, t);
    let d2 = dot(p - o.xy, p - o.xy);
    orb_scatter = orb_scatter + exp(-d2 / max(o.z * o.z * 18.0, 0.0007)) * (0.16 + o.z * 8.5);
  }
  let crown_halo = exp(-dot(p - vec2<f32>(0.0, 0.26), p - vec2<f32>(0.0, 0.26)) * 24.0) * 0.12;

  let mist_col = vec3<f32>(0.0011, 0.0030, 0.0068) * wisp * floor_band
               + vec3<f32>(0.0018, 0.0040, 0.0078) * win_ray * (0.4 + 0.6 * n2)
               + vec3<f32>(0.0016, 0.0062, 0.0128) * orb_scatter * (0.45 + 0.55 * wisp)
               + vec3<f32>(0.0012, 0.0034, 0.0075) * crown_halo * (0.5 + 0.5 * n1);

  let adv_uv = clamp(in.uv + vec2<f32>(-0.0012 * (n1 - 0.35), 0.0005 * (n2 - 0.5)), vec2<f32>(0.001), vec2<f32>(0.999));
  let prev = textureSampleLevel(fog_tex, u_samp, adv_uv, 0.0).rgb;
  let temporal_w = select(0.0, 0.36, u.u0.x > 0.02);
  let out_fog = clamp(mix(mist_col, prev * 0.92 + mist_col * 0.42, temporal_w), vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(out_fog, wisp * floor_band);
}

// ---------- Deep Obsidian-Slate Gothic Sanctuary ----------
fn eval_background(p: vec2<f32>, t: f32, fog_rgb: vec3<f32>) -> vec3<f32> {
  let grad_y = clamp(p.y + 0.5, 0.0, 1.0);
  let vig = 1.0 - clamp(length(p * vec2<f32>(1.15, 0.90)) * 0.88, 0.0, 0.74);
  var col = mix(vec3<f32>(0.0009, 0.0012, 0.0020), vec3<f32>(0.0022, 0.0031, 0.0054), grad_y * 0.55 + vig * 0.45);

  let wall_n = fbm3_fast(vec3<f32>(p * vec2<f32>(13.0, 7.5), 0.4));
  let stone_band = smoothstep(0.04, 0.44, p.y) * (0.35 + 0.65 * wall_n);
  col = col + vec3<f32>(0.0011, 0.0016, 0.0028) * stone_band;

  // Faint left wainscot molding
  let pillar_l = smoothstep(-0.18, -0.26, p.x) * (0.55 + 0.45 * sin(p.x * 88.0));
  col = col + vec3<f32>(0.0009, 0.0014, 0.0026) * pillar_l * smoothstep(-0.22, 0.35, p.y);

  // Subtle right gothic pointed-arch window catching quiet cold moonlight
  let wx = (p.x - 0.285) / 0.105;
  let arch_y = 0.468 - 0.28 * wx * wx;
  let in_win_x = smoothstep(-1.02, -0.96, wx);
  let in_win_y = smoothstep(0.01, 0.04, p.y) * smoothstep(arch_y + 0.005, arch_y - 0.008, p.y);
  let win_glass = in_win_x * in_win_y;
  let arch_dist = abs(p.y - arch_y);
  let reveal_arch = exp(-bm_sq(arch_dist / 0.010)) * smoothstep(-1.14, -0.90, wx) * smoothstep(0.08, 0.26, p.y);
  let reveal_jamb = exp(-bm_sq((p.x - 0.172) / 0.009)) * smoothstep(0.02, 0.25, p.y) * smoothstep(0.32, 0.18, p.y);
  let mullion = exp(-bm_sq((p.y - 0.416) / 0.005)) * win_glass
              + exp(-bm_sq((p.x - 0.228) / 0.005)) * win_glass;
  let glass_glow = (0.45 + 0.55 * smoothstep(0.02, 0.42, p.y)) * (1.0 - 0.55 * clamp(mullion, 0.0, 1.0));
  col = col + vec3<f32>(0.0046, 0.0086, 0.0155) * win_glass * glass_glow;
  col = col + vec3<f32>(0.0068, 0.0118, 0.0205) * (reveal_arch * 0.72 + reveal_jamb * 0.48);

  // Subtle curved sanctuary balustrade rail behind lower cloak
  let rail_y = -0.226 + 0.28 * p.x * p.x;
  let rail_top = exp(-bm_sq((p.y - rail_y) / 0.009)) * smoothstep(0.32, 0.16, abs(p.x));
  let rail_under = exp(-bm_sq((p.y - (rail_y - 0.026)) / 0.006)) * smoothstep(0.32, 0.14, abs(p.x));
  let wall_below = smoothstep(rail_y - 0.008, rail_y - 0.06, p.y);
  col = mix(col, vec3<f32>(0.00055, 0.00075, 0.00135), wall_below * 0.56);
  col = col + vec3<f32>(0.0052, 0.0090, 0.0155) * (rail_top * 0.82 + rail_under * 0.42);

  // Dark slate floor boards with restrained cyan-silver orb mist reflections
  if (p.y < -0.28) {
    let floor_m = smoothstep(-0.28, -0.37, p.y);
    let persp_z = 0.22 / max(-p.y - 0.24, 0.04);
    let plank_y = sin(persp_z * 16.0);
    let seam = smoothstep(0.84, 0.99, abs(plank_y)) * 0.55;
    let rough_n = fbm3_fast(vec3<f32>(p.x * 16.0, persp_z * 2.2, 0.7));
    var refl = vec3<f32>(0.0);
    for (var i = 0; i < 8; i = i + 1) {
      let o = orb_spec(i, t);
      let dx = p.x - o.x * 0.88;
      let spread = 0.032 + max(-p.y - 0.30, 0.0) * 0.40;
      let band = exp(-bm_sq(dx / spread)) * exp(-bm_sq((p.y + 0.425) / 0.075));
      refl = refl + vec3<f32>(0.0028, 0.0095, 0.020) * band * (o.z * 18.0) * (0.4 + 0.6 * rough_n);
    }
    let moon_pool = exp(-bm_sq(p.x / 0.13)) * exp(-bm_sq((p.y + 0.455) / 0.052)) * (0.45 + 0.55 * rough_n);
    col = col + (vec3<f32>(0.0008, 0.0016, 0.0032) * (1.0 - seam * 0.5) + vec3<f32>(0.0018, 0.0046, 0.0095) * moon_pool + refl) * floor_m;
  }

  col = col + fog_rgb * 0.80;
  return col;
}

// ---------- Inner Obsidian Velvet Tunic, Embossed V-Chevron Corset & Botanical Relief ----------
fn eval_tunic(p: vec2<f32>, t: f32) -> vec3<f32> {
  let px = abs(p.x);
  let y = p.y;
  let sway = sin(t * 0.82 - (0.20 - y) * 2.8) * 0.0015 * clamp((0.20 - y) / 0.65, 0.0, 1.0);
  let qx = abs(p.x + sway);

  // Subtle sculptural vertical velvet drapery columns (deep pitch-black troughs!)
  let pleat_phase = (p.x + sway) * 140.0 + sin(y * 6.0) * 0.6;
  let fold = 0.5 + 0.5 * (sin(pleat_phase) * 0.68 + sin(pleat_phase * 2.1 + 0.9) * 0.25);
  let fold_env = smoothstep(0.065, -0.025, y);
  let fold_crest = pow(clamp(fold, 0.0, 1.0), 3.4) * fold_env;

  var col = mix(vec3<f32>(0.0008, 0.0011, 0.0020), vec3<f32>(0.0082, 0.0128, 0.0230), fold_crest * 0.92 + fold * fold_env * 0.34);

  // Subtle clasp moonlight spilling across upper obsidian bodice
  let clasp_d = length(p - CLASP_POS);
  col = col + vec3<f32>(0.012, 0.024, 0.044) * exp(-clasp_d * clasp_d * 90.0);

  let weave = bm_vnoise3(vec3<f32>(p.x * 165.0, y * 135.0, 0.5));
  col = col * (0.82 + 0.36 * weave);

  // Intricate fine silver-slate botanical chest embroidery (y in [0.11, 0.23])
  if (y > 0.105 && y < 0.235 && qx < 0.062) {
    let ny = (y - 0.12) / 0.105;
    let env_y = smoothstep(0.0, 0.14, ny) * smoothstep(1.04, 0.80, ny);
    let filigree_w = ridge3_spatial(vec3<f32>(qx * 82.0, y * 68.0, 0.8));
    let stem = exp(-bm_sq(qx / 0.0012)) * env_y;
    let v_arch0 = exp(-bm_sq(abs((y - 0.155) - qx * 1.48) / 0.0015)) * smoothstep(0.042, 0.008, qx);
    let v_arch1 = exp(-bm_sq(abs((y - 0.188) - qx * 1.62) / 0.0014)) * smoothstep(0.036, 0.006, qx);
    let scroll_v = pow(clamp(filigree_w, 0.0, 1.0), 3.6) * smoothstep(0.042, 0.004, qx) * env_y;
    let emb = clamp(stem * 0.45 + (v_arch0 + v_arch1) * 0.55 + scroll_v * 0.85, 0.0, 1.2);
    col = col + vec3<f32>(0.085, 0.125, 0.190) * emb;
  }

  // Sculpted dark obsidian leather/velvet stacked V-chevron corset belt (NOT flat wireframe!)
  if (y > 0.010 && y < 0.152 && qx < 0.080) {
    let side_mask = smoothstep(0.072, 0.042, qx);
    let vy0 = 0.034 + qx * 1.28;
    let vy1 = 0.066 + qx * 1.22;
    let vy2 = 0.098 + qx * 1.08;
    let b0 = exp(-bm_sq((y - vy0) / 0.0070));
    let b1 = exp(-bm_sq((y - vy1) / 0.0066));
    let b2 = exp(-bm_sq((y - vy2) / 0.0060));
    // Crisp thin grazing highlight ONLY along the upper bevel crest of each leather band
    let bevel0 = exp(-bm_sq((y - (vy0 + 0.0064)) / 0.0014));
    let bevel1 = exp(-bm_sq((y - (vy1 + 0.0060)) / 0.0013));
    let bevel2 = exp(-bm_sq((y - (vy2 + 0.0055)) / 0.0012));
    let crease = 1.0 - 0.65 * (exp(-bm_sq((y - (vy0 - 0.006)) / 0.0020)) + exp(-bm_sq((y - (vy1 - 0.0056)) / 0.0020)));
    let center_stud = exp(-dot(p - vec2<f32>(0.0, 0.048), p - vec2<f32>(0.0, 0.048)) / 0.000028);
    let armor_base = vec3<f32>(0.005, 0.008, 0.015) * (b0 + b1 + b2) * side_mask;
    let armor_rim = vec3<f32>(0.085, 0.130, 0.210) * (bevel0 + bevel1 * 0.85 + bevel2 * 0.72) * side_mask
                  + vec3<f32>(0.18, 0.28, 0.44) * center_stud;
    col = col * clamp(crease, 0.25, 1.0) + armor_base + armor_rim;
  }

  // Twin subtle knotted vertical silk cords hanging down the pleated robe center
  if (y > -0.15 && y < 0.045 && qx < 0.024) {
    let cord_l = exp(-bm_sq((p.x + 0.0072 + sin(y * 30.0) * 0.0010) / 0.0012));
    let cord_r = exp(-bm_sq((p.x - 0.0072 - sin(y * 27.0 + 0.4) * 0.0010) / 0.0012));
    let bead = pow(max(0.0, sin(y * 190.0)), 8.0);
    let env = smoothstep(-0.148, -0.085, y) * smoothstep(0.045, 0.018, y);
    col = col + vec3<f32>(0.075, 0.110, 0.175) * (cord_l + cord_r) * env * (0.35 + 0.85 * bead);
  }

  // Deep lapel contact AO and smooth dissolve into bottom floor shadow
  let b_l = wing_bounds(y, -1.0, t).x;
  let b_r = wing_bounds(y, 1.0, t).x;
  let ao_l = smoothstep(0.0, 0.026, p.x - (-b_l));
  let ao_r = smoothstep(0.0, 0.026, b_r - p.x);
  let ao = 0.22 + 0.78 * min(ao_l, ao_r);
  let hem_fade = smoothstep(-0.478, -0.34, y);
  return col * ao * (0.20 + 0.80 * hem_fade);
}

// ---------- Hero Crescent Moon Clasp & Satellite Ice-Crystal Cabochon ----------
fn eval_clasp(p: vec2<f32>, t: f32, px: f32) -> vec4<f32> {
  let q = p - CLASP_POS;
  let outer_r = 0.0235;
  let inner_c = vec2<f32>(0.0076, 0.0058);
  let inner_r = 0.0182;
  let d_out = length(q) - outer_r;
  let d_in = inner_r - length(q - inner_c);
  let d_cresc = max(d_out, d_in);
  let cov_c = 1.0 - smoothstep(-px * 1.1, px * 1.1, d_cresc);

  let gem_c = vec2<f32>(0.0142, 0.0114);
  let gem_r = 0.0104;
  let dg_v = q - gem_c;
  let d_gem = length(dg_v) - gem_r;
  let cov_g = 1.0 - smoothstep(-px * 1.1, px * 1.1, d_gem);

  let pulse = 0.94 + 0.06 * sin(t * 2.1);
  let d_halo = length(q);
  let halo = exp(-d_halo * d_halo * 1950.0) * 0.48 * pulse + exp(-d_halo * 38.0) * 0.16 * pulse;
  var col = vec3<f32>(0.16, 0.48, 0.88) * halo;

  if (cov_c > 0.001) {
    let thickness = clamp(-d_cresc / 0.0044, 0.0, 1.0);
    let edge_bevel = smoothstep(0.0, 0.55, thickness);
    let nz = sqrt(max(edge_bevel, 0.08));
    let dir_out = bm_safe_norm(vec3<f32>(q.x, q.y, 0.012));
    let n = bm_safe_norm(vec3<f32>(dir_out.x * (1.0 - edge_bevel) * 0.72, dir_out.y * (1.0 - edge_bevel) * 0.72, nz));
    let spec = bm_pow_safe(max(dot(n, bm_safe_norm(vec3<f32>(-0.25, 0.45, 0.85))), 0.0), 20.0);
    let rim_tint = mix(vec3<f32>(0.42, 0.78, 1.38), vec3<f32>(4.9, 5.4, 6.0), edge_bevel);
    let cresc_col = (rim_tint + vec3<f32>(1.4, 1.6, 1.9) * spec) * pulse;
    col = mix(col, cresc_col, cov_c);
  }

  if (cov_g > 0.001) {
    let gn = dg_v / max(gem_r, 1e-5);
    let gr2 = clamp(dot(gn, gn), 0.0, 1.0);
    let gz = sqrt(max(1.0 - gr2, 0.0));
    let normal = vec3<f32>(gn, gz);
    let fres = bm_pow_safe(1.0 - gz, 2.8);
    let n_rot = rot2(t * 0.35) * gn;
    let neb = fbm3_fast(vec3<f32>(n_rot * 3.8, t * 0.18));
    let crk = ridge3_spatial(vec3<f32>(n_rot * 4.5, 1.2 + t * 0.12));
    let glint = bm_pow_safe(max(dot(normal, bm_safe_norm(vec3<f32>(-0.42, 0.55, 0.72))), 0.0), 30.0);
    let gem_col = mix(vec3<f32>(0.04, 0.20, 0.46), vec3<f32>(0.78, 1.75, 2.65), smoothstep(0.32, 0.84, neb * 0.52 + crk * 0.58))
                + vec3<f32>(0.50, 1.35, 2.25) * fres * 0.85
                + vec3<f32>(3.6, 4.3, 5.2) * glint;
    col = mix(col, gem_col * pulse, cov_g);
  }

  return vec4<f32>(col, max(cov_c, cov_g));
}

// ---------- Dark Translucent Crystalline Stardust Orbs ----------
fn eval_orbs(p: vec2<f32>, base_col: vec3<f32>, base_mask: f32, t: f32, px: f32) -> vec4<f32> {
  var col = base_col;
  var mask = base_mask;
  for (var i = 0; i < 8; i = i + 1) {
    let o = orb_spec(i, t);
    let c = o.xy;
    let r = o.z;
    let rel = p - c;
    let dist = length(rel);
    if (dist > r * 4.2) { continue; }

    let fi = f32(i);
    let pulse = 0.88 + 0.12 * sin(t * 1.45 + fi * 1.7);
    let is_small = smoothstep(0.022, 0.011, r);

    // Restrained nocturnal cyan-sapphire corona (clean soft atmospheric falloff)
    let corona = exp(-bm_sq(dist / (r * 1.65))) * mix(0.055, 0.18, is_small) * pulse
               + exp(-dist / max(r * 0.72, 0.004)) * mix(0.045, 0.12, is_small) * pulse;
    col = col + vec3<f32>(0.032, 0.16, 0.36) * corona;
    mask = max(mask, clamp(corona * 0.80, 0.0, 0.48));

    let cov = 1.0 - smoothstep(-px * 1.2, px * 1.2, dist - r);
    if (cov > 0.001) {
      let qn = rel / max(r, 1e-5);
      let r2 = clamp(dot(qn, qn), 0.0, 1.0);
      let qz = sqrt(max(1.0 - r2, 0.0));
      let norm = vec3<f32>(qn, qz);
      let fres = bm_pow_safe(1.0 - qz, 3.2);

      let spin = rot2(t * (0.18 + 0.05 * fi) * select(1.0, -1.0, (i & 1) == 0)) * qn;
      let neb = fbm3_fast(vec3<f32>(spin * 3.0, qz * 1.4 + t * 0.10));
      let fil = ridge3_spatial(vec3<f32>(spin * 3.8 + vec2<f32>(fi), qz * 0.9));

      // Deep dark translucent crystal glass letting instanced micro-stars gleam brilliantly inside!
      let inner_void = mix(vec3<f32>(0.0018, 0.0052, 0.013), vec3<f32>(0.020, 0.11, 0.26), is_small);
      let nebula_col = mix(vec3<f32>(0.008, 0.042, 0.105), vec3<f32>(0.11, 0.34, 0.68), smoothstep(0.40, 0.90, neb * 0.52 + fil * 0.52));

      let spec_dir = bm_safe_norm(vec3<f32>(-0.46, 0.44, 0.77));
      let spec = bm_pow_safe(max(dot(norm, spec_dir), 0.0), 42.0);
      let core_off = qn - vec2<f32>(-0.18, 0.08);
      let core_glow = exp(-dot(core_off, core_off) * mix(16.0, 5.2, is_small)) * mix(0.18, 1.85, is_small);

      let rim = vec3<f32>(0.12, 0.38, 0.72) * fres * mix(0.55, 0.85, is_small);
      let orb_rgb = mix(inner_void, nebula_col, 0.36 + 0.30 * smoothstep(0.32, 0.85, fil))
                  + rim
                  + vec3<f32>(0.55, 1.45, 2.55) * core_glow * pulse
                  + vec3<f32>(1.6, 2.3, 3.2) * spec * mix(0.42, 0.90, is_small);

      let glass_a = cov * mix(0.86, 0.94, fres);
      col = mix(col, orb_rgb, clamp(glass_a, 0.0, 1.0));
      let orb_mask = cov * clamp(mix(0.14, 0.45, is_small) + core_glow * 0.42 + fres * 0.22, 0.0, 1.0);
      mask = max(mask, orb_mask);
    }
  }
  return vec4<f32>(col, mask);
}

// ---------- Main Render Pass (MRT: linear HDR color + r8unorm bloom mask) ----------
@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let px = 1.0 / res.y;
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, 0.5 - in.uv.y);
  let t = anim_time();
  let fog_rgb = textureSampleLevel(fog_tex, u_samp, in.uv, 0.0).rgb;

  var col = eval_background(p, t, fog_rgb);
  var mask = 0.0;

  let side = select(1.0, -1.0, p.x < 0.0);
  let apx = abs(p.x);

  // Subtle silhouette drop-shadow onto floor mist
  if (p.y < 0.24) {
    let sh_b = wing_bounds(p.y, side, t);
    let in_sh = smoothstep(sh_b.y + 0.025, sh_b.y - 0.010, apx) * smoothstep(-0.49, -0.34, p.y);
    col = col * (1.0 - in_sh * 0.52);
  }

  // 1. Inner obsidian velvet tunic
  let b_tunic_l = wing_bounds(p.y, -1.0, t).x;
  let b_tunic_r = wing_bounds(p.y, 1.0, t).x;
  if (p.y <= 0.26 && p.y >= -0.478 && p.x >= -b_tunic_l - 0.012 && p.x <= b_tunic_r + 0.012) {
    let hem_cut = smoothstep(-0.476, -0.440, p.y + sin(p.x * 95.0) * 0.004);
    let tunic_col = eval_tunic(p, t);
    col = mix(col, tunic_col, hem_cut);
  }

  // 2. Outer sweeping deep sapphire-obsidian starfield cloak wings
  if (p.y <= 0.295 && p.y >= -0.485) {
    let b = wing_bounds(p.y, side, t);
    let w_span = max(b.y - b.x, 0.01);
    let uw = (apx - b.x) / w_span;
    let bot_y = wing_bottom_y(clamp(uw, 0.0, 1.0), side);
    let d_in = b.x - apx;
    let d_out = apx - b.y;
    let d_bot = bot_y - p.y;
    let d_top = p.y - wing_top_y(apx);
    let d_wing = max(max(d_in, d_out), max(d_bot, d_top));
    let cov_w = 1.0 - smoothstep(-px * 1.4, px * 1.4, d_wing);

    if (cov_w > 0.001) {
      let s = clamp((0.280 - p.y) / 0.750, 0.0, 1.0);
      let u_cl = clamp(uw, 0.0, 1.0);

      let eps = 0.005;
      let h0 = cloak_fold_height(p, side, b, t);
      let hx = cloak_fold_height(p + vec2<f32>(eps, 0.0), side, b, t);
      let hy = cloak_fold_height(p + vec2<f32>(0.0, eps), side, b, t);
      let norm = bm_safe_norm(vec3<f32>(-(hx - h0) / eps * 0.22, -(hy - h0) / eps * 0.14, 1.0));
      let view = vec3<f32>(0.0, 0.0, 1.0);
      let ndv = clamp(norm.z, 0.0, 1.0);

      let light_zen = bm_safe_norm(vec3<f32>(-0.30 * side, 0.60, 0.74));
      let to_clasp = CLASP_POS - p;
      let d_clasp = max(length(to_clasp), 0.02);
      let light_clasp = bm_safe_norm(vec3<f32>(to_clasp.x, to_clasp.y, 0.072));
      let clasp_att = exp(-d_clasp * d_clasp * 72.0) * (0.95 + 0.05 * sin(t * 2.1));
      let side_orb = select(ORB_POS_0, ORB_POS_7, side > 0.0);
      let light_orb = bm_safe_norm(vec3<f32>(side_orb - p, 0.14));
      let orb_att = exp(-dot(side_orb - p, side_orb - p) * 22.0);

      let diff_z = max(dot(norm, light_zen), 0.0);
      let diff_c = max(dot(norm, light_clasp), 0.0);
      let diff_o = max(dot(norm, light_orb), 0.0);
      let spec_z = bm_ocean_ggx_bandlimited(0.32, ndv, max(dot(norm, bm_safe_norm(light_zen + view)), 0.0), 0.010);
      let spec_c = bm_ocean_ggx_bandlimited(0.22, ndv, max(dot(norm, bm_safe_norm(light_clasp + view)), 0.0), 0.010);
      let sheen = bm_pow_safe(1.0 - ndv, 4.0);

      let silk_n = ridge3_spatial(vec3<f32>(p.x * 26.0, p.y * 16.0 + sin(u_cl * 6.0) * 0.6, 0.9));
      let ridge_crest = pow(clamp(h0 * 0.78 + silk_n * 0.22, 0.0, 1.0), 3.4);

      // Rich deep obsidian-sapphire velvet midtones with lifted shadow detail & crisp silver-ice crests
      let base_alb = mix(vec3<f32>(0.0012, 0.0024, 0.0056), vec3<f32>(0.0125, 0.029, 0.064), ridge_crest);
      var wing_col = base_alb * (0.42 + 1.12 * diff_z + 0.80 * diff_o * orb_att)
                   + vec3<f32>(0.075, 0.185, 0.38) * sheen * (0.06 + 0.24 * u_cl + 0.55 * clasp_att)
                   + vec3<f32>(0.15, 0.33, 0.62) * spec_z * 0.07 * (0.4 + 0.6 * silk_n)
                   + vec3<f32>(0.92, 1.44, 2.20) * (diff_c * 0.45 + spec_c * 0.42) * clasp_att * (0.35 + 0.65 * silk_n);

      // Organic silk shoulder glow fanned by draped tension folds around the crescent clasp (NO laser spokes!)
      let fold_sheen = pow(clamp(0.45 + 0.55 * sin((p.y - CLASP_POS.y + 0.03 * pow(apx / 0.12, 1.4)) * 88.0 + silk_n * 2.8), 0.0, 1.0), 2.4);
      let shoulder_env = exp(-bm_sq((p.y - (0.232 - (apx - 0.025) * 0.24)) / 0.032))
                       * smoothstep(0.138, 0.024, apx) * smoothstep(0.012, 0.028, apx);
      let shoulder_burst = shoulder_env * (0.28 + 0.92 * fold_sheen) * (0.45 + 0.55 * silk_n);
      wing_col = wing_col + vec3<f32>(0.85, 1.38, 2.08) * shoulder_burst * 0.72;

      // Delicate organic double-thread frosted silver lapel framing the dark velvet tunic (NO zipper dots!)
      let lapel_rim = exp(-bm_sq(d_in / -0.0040)) * (0.38 + 0.85 * smoothstep(-0.44, 0.22, p.y));
      let lapel_hi = exp(-bm_sq((apx - (b.x + 0.0028)) / 0.0014)) * smoothstep(-0.45, 0.24, p.y) * (0.65 + 0.35 * silk_n);
      let lapel_trim2 = exp(-bm_sq((apx - (b.x + 0.0098)) / 0.0012)) * (0.22 + 0.55 * smoothstep(0.35, 0.85, silk_n));
      let outer_rim = exp(-bm_sq(d_out / -0.0042)) * (0.28 + 0.65 * smoothstep(-0.46, 0.16, p.y));
      let bot_rim = exp(-bm_sq(d_bot / -0.0055)) * smoothstep(0.04, 0.22, u_cl);
      wing_col = wing_col
               + vec3<f32>(0.24, 0.48, 0.88) * lapel_rim * (0.35 + 0.95 * clasp_att)
               + vec3<f32>(0.68, 1.08, 1.58) * lapel_hi * (0.32 + 0.82 * clasp_att)
               + vec3<f32>(0.36, 0.68, 1.12) * lapel_trim2 * 0.34
               + vec3<f32>(0.12, 0.32, 0.64) * outer_rim * (0.35 + 0.65 * orb_att)
               + vec3<f32>(0.18, 0.42, 0.78) * bot_rim * 0.28;

      // Sweeping razor-fine concentric silver constellation embroidery arcs along lower 45% of wings
      if (s > 0.48) {
        let arc_env = smoothstep(0.48, 0.64, s) * smoothstep(0.02, 0.10, u_cl) * smoothstep(0.99, 0.86, u_cl);
        let arc_c = (p.y - bot_y) / max(0.30, 0.26 + 0.09 * u_cl);
        let a1 = exp(-bm_sq((arc_c - 0.11) / 0.0048));
        let a2 = exp(-bm_sq((arc_c - 0.21) / 0.0042));
        let a3 = exp(-bm_sq((arc_c - 0.34) / 0.0038));
        let diag_d = s - 0.56 - 0.34 * (1.0 - u_cl);
        let ad = exp(-bm_sq(diag_d / 0.0035)) * smoothstep(0.18, 0.90, u_cl);
        let bead_sh = 0.45 + 0.55 * sin(u_cl * 92.0 + s * 36.0 + t * 1.1);
        let fil_val = (a1 * 1.0 + a2 * 0.76 + a3 * 0.50 + ad * 0.66) * arc_env * bead_sh;
        wing_col = wing_col + vec3<f32>(0.38, 0.78, 1.36) * fil_val * 0.70;
      }

      // Fine pinpoint star dust woven right into the dark midnight velvet weave
      let cell_p = floor(p * vec2<f32>(250.0, 250.0));
      let cell_r = bm_hash21(cell_p + vec2<f32>(11.3, 7.1));
      if (cell_r > 0.968) {
        let cell_f = fract(p * vec2<f32>(250.0, 250.0)) - 0.5;
        let tw = 0.55 + 0.45 * sin(t * 2.1 + cell_r * 95.0);
        let dot_s = exp(-dot(cell_f, cell_f) * 34.0) * tw;
        let dens_mask = 0.22 + 0.78 * (smoothstep(0.32, 0.88, s) + shoulder_env * 1.2 + u_cl * 0.22);
        wing_col = wing_col + vec3<f32>(0.90, 1.45, 2.25) * dot_s * dens_mask * 1.10;
      }

      let wing_ao = 0.44 + 0.56 * smoothstep(0.05, 0.72, h0);
      let hem_shadow = 0.66 + 0.34 * smoothstep(-0.468, -0.34, p.y);
      wing_col = wing_col * wing_ao * hem_shadow;

      col = mix(col, wing_col, cov_w);
      let w_mask = cov_w * clamp(shoulder_burst * 0.78 + lapel_hi * 0.52 * clasp_att + smoothstep(0.85, 1.9, max(wing_col.b, wing_col.g)) * 0.82, 0.0, 0.94);
      mask = max(mask, w_mask);
    }
  }

  // 3. Seamless Pointed Gothic Hood Exterior & Pure Pitch-Obsidian Inner Cowl Void
  if (p.y <= 0.484 && p.y >= 0.222) {
    let hw_out = hood_outer_half_w(p.y);
    let hw_in = hood_inner_half_w(p.y);
    let d_h_out = apx - hw_out;
    // Smoothly feather the hood outer shoulders DOWN into the mantle folds (NO stepped cap seam!)
    let merge_y = wing_top_y(apx) - 0.036;
    let d_h_bot = merge_y - p.y;
    let d_hood = max(d_h_out, d_h_bot);
    let cov_h = select(0.0, 1.0 - smoothstep(-px * 1.4, px * 1.4, d_hood), hw_out > 0.0);
    let bot_blend = smoothstep(merge_y - 0.004, merge_y + 0.068, p.y);
    let side_blend = smoothstep(hw_out + 0.002, hw_out - 0.018, apx);
    let cov_h_soft = cov_h * mix(bot_blend, 1.0, smoothstep(0.062, 0.018, apx) * smoothstep(0.24, 0.31, p.y)) * mix(1.0, side_blend, smoothstep(0.30, 0.23, p.y));

    let d_h_in = apx - hw_in;
    let cov_in = select(0.0, 1.0 - smoothstep(-px * 1.2, px * 1.2, d_h_in), hw_in > 0.0);

    if (cov_h_soft > 0.001) {
      let s_h = clamp((0.478 - p.y) / 0.258, 0.0, 1.0);
      let rim_w = max(hw_out - max(hw_in, 0.0), 0.012);
      let u_h = clamp((apx - max(hw_in, 0.0)) / rim_w, 0.0, 1.0);

      let silk_h = ridge3_spatial(vec3<f32>(p.x * 58.0, p.y * 36.0, 2.1));
      let silk_fine = fbm3_fast(vec3<f32>(p.x * 92.0, p.y * 62.0, 4.3));
      let h_fold = 1.0 - abs(sin(u_h * 11.5 + s_h * 5.2 + silk_h * 1.8));
      let h_crest = pow(clamp(h_fold, 0.0, 1.0), 3.6);

      // Deep haunting midnight-obsidian cowl with crisp textured silver-ice crown & brim highlights
      let crown_glow = exp(-dot(p - vec2<f32>(0.002, 0.448), p - vec2<f32>(0.002, 0.448)) * 680.0);
      let top_rim = smoothstep(0.50, 0.02, s_h);
      let brim_rim = exp(-bm_sq((apx - max(hw_in, 0.0)) / 0.0036)) * smoothstep(0.0, 0.14, s_h);
      let outer_h_rim = exp(-bm_sq((apx - hw_out) / 0.0034)) * smoothstep(0.24, 0.36, p.y);

      var hood_col = mix(vec3<f32>(0.0008, 0.0018, 0.0044), vec3<f32>(0.026, 0.058, 0.118), h_crest * 0.72 + silk_h * 0.28)
                   * (0.30 + 0.68 * top_rim)
                   + vec3<f32>(0.24, 0.54, 0.98) * (brim_rim * 0.65 + outer_h_rim * 0.48) * (0.25 + 0.75 * silk_h)
                   + vec3<f32>(0.42, 0.90, 1.58) * crown_glow * (0.30 + 1.05 * silk_h * silk_fine * 1.6);

      let d_ch = length(p - CLASP_POS);
      hood_col = hood_col + vec3<f32>(0.28, 0.56, 0.98) * exp(-d_ch * d_ch * 185.0) * (0.35 + 0.65 * (1.0 - u_h));

      col = mix(col, hood_col, cov_h_soft);
      mask = max(mask, cov_h_soft * clamp(crown_glow * 0.55 + brim_rim * 0.28 + smoothstep(0.70, 1.6, hood_col.b) * 0.62, 0.0, 0.80));

      if (cov_in > 0.001) {
        let throat_grad = smoothstep(0.32, 0.245, p.y);
        let cowl_void = vec3<f32>(0.00012, 0.00016, 0.00032)
                      + vec3<f32>(0.0010, 0.0022, 0.0044) * throat_grad * exp(-bm_sq(p.x / 0.024));
        col = mix(col, cowl_void, cov_in);
        mask = mix(mask, 0.0, cov_in);
      }
    }
  }

  // 4. Hero Crescent Moon Clasp & Satellite Ice-Crystal Cabochon
  let clasp_res = eval_clasp(p, t, px);
  col = col + clasp_res.rgb * (1.0 - clasp_res.a * 0.85);
  if (clasp_res.a > 0.001) {
    col = mix(col, clasp_res.rgb, clasp_res.a);
    mask = max(mask, clasp_res.a * 0.98);
  }

  // 5. Floating Dark-Glass Crystalline Celestial Orbs
  let orb_out = eval_orbs(p, col, mask, t, px);
  col = orb_out.rgb;
  mask = orb_out.a;

  col = max(col, vec3<f32>(0.00014, 0.00018, 0.00034));
  var fo: FragOut;
  fo.color = vec4<f32>(col, 1.0);
  fo.mask = clamp(mask, 0.0, 1.0);
  return fo;
}

// ---------- Instanced Optical-Grade Pinpoint Starfield & Orb Stardust ----------
@vertex
fn vs_star(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StarVsOut {
  let sd = stars[iid];
  let kind = floor(sd.col_kp.w + 0.001);
  let phase = fract(sd.col_kp.w);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let t = anim_time();

  var pos2 = sd.pos_sz.xy;
  var sz = sd.pos_sz.w;
  var fade = 1.0;

  if (kind < 0.5) {
    // Ambient sanctuary pinpoints — gentle drift, STRICTLY occluded behind hero figure & cowl void!
    pos2.x = pos2.x + sin(t * 0.38 + phase * BM_TAU) * 0.0025;
    pos2.y = pos2.y + sin(t * 0.28 + phase * 11.3) * 0.0035;
    let apx = abs(pos2.x);
    let in_hood = (pos2.y > 0.23 && pos2.y < 0.48 && apx < hood_outer_half_w(pos2.y) + 0.008);
    let b_w = wing_bounds(pos2.y, select(1.0, -1.0, pos2.x < 0.0), t);
    let in_body = (pos2.y > -0.475 && pos2.y <= 0.28 && apx < b_w.y + 0.006);
    if (in_hood || in_body) { fade = 0.0; }
  } else if (kind < 1.5) {
    let s_side = select(1.0, -1.0, pos2.x < 0.0);
    pos2.x = pos2.x + cloak_sway(pos2.y, s_side, t) * s_side * 0.88;
  } else if (kind < 2.5) {
    pos2.x = pos2.x + sin(t * 0.52 + phase * BM_TAU) * 0.0007;
  } else if (kind < 3.5) {
    let orb_i = i32(round(sd.pos_sz.z));
    let o = orb_spec(orb_i, t);
    let ang = t * (0.28 + 0.08 * f32(orb_i)) * select(1.0, -1.0, (orb_i & 1) == 0);
    let loc = rot2(ang) * sd.pos_sz.xy;
    pos2 = o.xy + loc * o.z;
    fade = 0.85 + 0.15 * sin(t * 2.4 + phase * BM_TAU);
  } else {
    pos2.x = pos2.x + sin(t * 0.55 + phase * BM_TAU) * 0.010;
    pos2.y = pos2.y + fract(phase + t * 0.014) * 0.05 - 0.025;
  }

  let tw_spd = select(1.8, 3.0, kind > 0.5 && kind < 1.5);
  let twinkle = 0.64 + 0.36 * sin(t * tw_spd + phase * BM_TAU * 3.0);

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0, -1.0), vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>( 1.0, -1.0), vec2<f32>( 1.0,  1.0)
  );
  let q = corners[vid];
  let world_r = max(sz, 1.05 / res.y) * 2.3;
  let vp = pos2 + q * world_r;
  let ndc = vec2<f32>(vp.x / aspect * 2.0, vp.y * 2.0);

  var out: StarVsOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.quad = q;
  out.col = sd.col_kp.rgb;
  out.info = vec4<f32>(kind, twinkle, sz * res.y, fade);
  return out;
}

@fragment
fn fs_star(in: StarVsOut) -> FragOut {
  let q = in.quad;
  let r2 = dot(q, q);
  let r = sqrt(r2);
  let kind = in.info.x;
  let twinkle = in.info.y;
  let sz_px = in.info.z;
  let fade = in.info.w;

  // Razor-crisp optical Airy diamond pinpoints (no bloated polka dots!)
  let core = exp(-r2 * 30.0);
  let halo = exp(-r * 7.2) * 0.16;
  let spike_amt = smoothstep(1.55, 2.75, sz_px) * select(0.18, 0.42, kind > 0.5 && kind < 1.5);
  let spike = (exp(-abs(q.y) * 28.0) * exp(-abs(q.x) * 4.4)
             + exp(-abs(q.x) * 28.0) * exp(-abs(q.y) * 4.4)) * spike_amt;

  let energy = (core + halo + spike) * twinkle * fade;
  let rgb = in.col * energy;
  let bloom_m = clamp((core * 0.85 + spike * 0.65) * twinkle * fade * smoothstep(0.65, 2.0, max(rgb.b, rgb.g)) * 0.72, 0.0, 0.88);

  var fo: FragOut;
  fo.color = vec4<f32>(rgb, 0.0);
  fo.mask = bloom_m;
  return fo;
}
