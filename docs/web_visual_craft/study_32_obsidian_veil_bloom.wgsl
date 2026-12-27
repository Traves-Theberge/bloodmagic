// SPDX-License-Identifier: MIT
// Study 32 — Obsidian Veil Bloom: deep haunted charcoal-slate mist, tattered sumi-ink wraith shroud,
// frayed charcoal ribbons, fine dripping soot threads, and 8 recessed amethyst-violet watching slits.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (aura), p2 (trim), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var u_samp: sampler;
@group(0) @binding(2) var smoke_tex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: f32,
};

struct TendrilHit {
  cov: f32,
  wisp: f32,
  side: f32,
  s: f32,
  shade: f32,
  fiber: f32,
  rim: f32,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn rot2(v: vec2<f32>, ang: f32) -> vec2<f32> {
  return bm_cmul(v, vec2<f32>(cos(ang), sin(ang)));
}

// Pass 1 (half-res smokeTarget): deeper brooding charcoal-slate/umber haunted mist with moody vignette.
@fragment
fn fs_smoke(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);

  let brush_p = rot2(p, -0.56);
  let drift = vec2<f32>(t * 0.024, -t * 0.015);
  let curl = bm_curl2(p * 2.1 + drift * 0.40);
  let broad_cloud = bm_fbm4(p * 2.4 + curl * 0.28 + drift);
  let mid_wash = bm_fbm4(brush_p * vec2<f32>(2.4, 5.8) + curl * 0.22 - drift * 0.45);
  let dry_brush = bm_ridge3_s1(brush_p * vec2<f32>(2.8, 12.0) + curl * 0.14, t * 0.035);
  let mist_ridge = bm_ridge3_s1(vec2<f32>(p.x * 1.6 + 0.12, p.y * 1.8 - 0.08) + curl * 0.10, t * 0.042);

  // Deepened ~20% overall under AgX Punchy so the entity looms ominously out of haunted fog.
  let diag = clamp(0.42 + p.x * 1.05 + p.y * 1.12 + (broad_cloud - 0.5) * 0.26, 0.0, 1.0);
  let lower_right = smoothstep(0.14, 0.86, p.x * 1.55 + p.y * 1.32 + (broad_cloud - 0.45) * 0.24);
  let upper_right = smoothstep(-0.08, 0.44, p.x * 2.0 - p.y * 0.72 + (mid_wash - 0.5) * 0.20);
  let lower_left = smoothstep(0.10, 0.60, p.y - p.x * 0.45 + (broad_cloud - 0.5) * 0.16);

  let ash_ul = vec3<f32>(0.37, 0.345, 0.335);
  let slate_mid = vec3<f32>(0.172, 0.162, 0.166);
  let slate_ur = vec3<f32>(0.112, 0.108, 0.116);
  let slate_ll = vec3<f32>(0.122, 0.116, 0.118);
  let umber_lr = vec3<f32>(0.028, 0.021, 0.018);

  var bg = mix(ash_ul, slate_mid, smoothstep(0.06, 0.70, diag));
  bg = mix(bg, slate_ur, upper_right * 0.62);
  bg = mix(bg, slate_ll, lower_left * 0.48);
  bg = mix(bg, umber_lr, lower_right * 0.94);

  // Painterly ridged dry-brush streaks sweeping diagonally through the fog.
  bg = bg * (0.86 + 0.22 * mid_wash + 0.12 * (dry_brush - 0.5));
  let mist_lift = smoothstep(0.42, 0.88, mist_ridge) * (1.0 - lower_right * 0.86);
  bg = bg + vec3<f32>(0.030, 0.029, 0.030) * mist_lift;

  // Tight brooding occlusion aura hugging the entity torso.
  let body_d = length((p - vec2<f32>(-0.025, -0.055)) * vec2<f32>(2.15, 1.05));
  let halo = exp(-bm_sq(body_d * 2.05)) * (0.45 + 0.55 * broad_cloud);
  bg = bg * (1.0 - halo * 0.52);

  // Moody theatrical edge vignette pulling focus into the glowing abyssal core.
  let edge_r = length((in.uv - vec2<f32>(0.42, 0.42)) * vec2<f32>(1.18, 0.98));
  bg = bg * mix(1.06, 0.54, smoothstep(0.32, 0.96, edge_r));

  return vec4<f32>(max(bg, vec3<f32>(0.0008)), halo);
}

// Sharp frayed sumi-ink ribbon: bristle striations, crisp tapered silhouette, split wispy ink fibers, rim crest.
fn eval_tendril(
  p: vec2<f32>,
  a: vec2<f32>,
  b: vec2<f32>,
  c: vec2<f32>,
  w0: f32,
  w1: f32,
  hook1: f32,
  hook2: f32,
  phase: f32,
  t: f32,
  px_aa: f32,
  seed: f32
) -> TendrilHit {
  var hit: TendrilHit;
  hit.cov = 0.0;
  hit.wisp = 0.0;
  hit.side = 0.0;
  hit.s = 0.0;
  hit.shade = 0.0;
  hit.fiber = 0.0;
  hit.rim = 0.0;

  let pad = w0 * 1.9 + abs(hook1) + abs(hook2) + 0.052;
  let bmin = min(a, min(b, c)) - vec2<f32>(pad);
  let bmax = max(a, max(b, c)) + vec2<f32>(pad);
  if (p.x < bmin.x || p.x > bmax.x || p.y < bmin.y || p.y > bmax.y) {
    return hit;
  }

  let w_warp = bm_curl2(p * 2.4 + vec2<f32>(seed * 1.3, t * 0.12)) * 0.0046;
  let pw = p + w_warp;

  let segs = 10;
  var best_norm = 1e5;
  var best_side = 0.0;
  var best_s = 0.0;
  var best_dist = 1e5;
  var best_r = w0;
  var best_dir = vec2<f32>(0.0, -1.0);

  let sway_t = t * 1.02 + phase;
  var prev = a;
  for (var i = 1; i <= segs; i = i + 1) {
    let s = f32(i) / f32(segs);
    let inv = 1.0 - s;
    let base = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let tan_v = 2.0 * inv * (b - a) + 2.0 * s * (c - b);
    let nrm = normalize(vec2<f32>(-tan_v.y, tan_v.x) + vec2<f32>(1e-6, 0.0));
    let s_curl = sin(s * BM_PI * 1.65) * hook1 + sin(s * BM_PI * 2.55 - 0.65) * hook2 * s;
    let sway = (sin(sway_t + s * 2.6) * 0.009 + cos(sway_t * 0.61 + seed) * 0.005) * s * s;
    let curr = base + nrm * (s_curl + sway);

    let cap = bm_eval_capsule_aa(pw, prev, curr, 0.0, px_aa);
    let ba = curr - prev;
    let pa = pw - prev;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
    let s_loc = (f32(i - 1) + h) / f32(segs);
    let bulge = 1.0 + 0.14 * sin(s_loc * 6.8 + seed);
    let r_loc = mix(w0, w1, bm_pow_safe(s_loc, 0.72)) * max(bulge, 0.28);
    let nd = cap.y / max(r_loc, 0.0014);
    if (nd < best_norm) {
      best_norm = nd;
      best_dist = cap.y;
      best_r = r_loc;
      best_s = s_loc;
      best_dir = normalize(ba + vec2<f32>(1e-6, 0.0));
      let perp = vec2<f32>(-best_dir.y, best_dir.x);
      best_side = clamp(dot(pa - ba * h, perp) / max(r_loc, 0.0014), -2.5, 2.5);
    }
    prev = curr;
  }

  if (best_norm > 2.2) {
    return hit;
  }

  // Smooth continuous horsehair dry-brush striations + frayed wispy split fibers toward tips (zero halftone dots!).
  let fib_u = best_side * 5.2 + seed * 2.7;
  let fib_v = best_s * 2.4 - t * 0.04;
  let fiber = bm_fbm4(vec2<f32>(fib_u, fib_v));
  let bristle = bm_vnoise(vec2<f32>(best_side * 8.5 + seed * 4.3, best_s * 2.8 - t * 0.03));
  let ridge = bm_ridge3_s1(vec2<f32>(best_side * 1.85 + seed, best_s * 2.0 - t * 0.03), seed * 0.41);

  let fray = (fiber - 0.5) * mix(0.20, 0.65, best_s) + (bristle - 0.5) * mix(0.10, 0.34, best_s);
  let feather = max(px_aa * 1.6, best_r * mix(0.16, 0.38, best_s));
  let cov_core = 1.0 - smoothstep(best_r * (0.84 + fray) - feather, best_r * (1.08 + fray) + feather, best_dist);

  let root_fade = smoothstep(0.0, 0.06, best_s);
  let strand_cut = smoothstep(0.24, 0.72, bristle * 0.48 + fiber * 0.60);
  let tip_fade = 1.0 - smoothstep(0.66, 1.0, best_s);
  let cov_fray = cov_core * root_fade * mix(1.0, strand_cut, smoothstep(0.45, 0.94, best_s)) * (0.26 + 0.74 * tip_fade);

  // Delicate razor side-hair filament detaching slightly outside the main stroke edge.
  let wisp_hair = (1.0 - smoothstep(best_r * 1.02, best_r * 1.44, best_dist))
                * smoothstep(0.60, 0.88, bristle * 0.72 + ridge * 0.38)
                * root_fade * (0.25 + 0.75 * best_s) * tip_fade;

  hit.cov = clamp(cov_fray, 0.0, 1.0);
  hit.wisp = clamp(wisp_hair * 0.52, 0.0, 0.55);
  hit.side = clamp(best_side, -1.2, 1.2);
  hit.s = best_s;
  hit.fiber = ridge;

  // Crisp 3D cylindrical ribbon lighting + sharp upper-left ash-gray rim ridge!
  let n_xy = normalize(vec2<f32>(-best_dir.y, best_dir.x)) * hit.side;
  let nz = sqrt(max(1.0 - clamp(hit.side * hit.side, 0.0, 0.96), 0.04));
  let norm3 = bm_safe_norm(vec3<f32>(n_xy * 0.94, nz));
  let key_l = bm_safe_norm(vec3<f32>(-0.66, -0.64, 0.39));
  let diff = clamp(dot(norm3, key_l), 0.0, 1.0);
  let sharp_ridge = smoothstep(0.46, 0.88, ridge) * (0.40 + 0.60 * bristle);
  hit.shade = clamp(diff * 0.45 + sharp_ridge * 0.65, 0.0, 1.0);
  hit.rim = pow(clamp(1.0 - nz, 0.0, 1.0), 1.6) * smoothstep(0.15, 0.85, diff) * (0.45 + 0.55 * ridge);
  return hit;
}

// Crisp matte soot-obsidian & sharp ash-gray rim-lit charcoal tendrils (ZERO purple tint!).
fn shade_tendril(hit: TendrilHit, p: vec2<f32>) -> vec3<f32> {
  let soot = vec3<f32>(0.0026, 0.0025, 0.0027);
  let charcoal = vec3<f32>(0.092, 0.086, 0.084);
  let ash_rim = vec3<f32>(0.21, 0.20, 0.196);
  let ul_key = clamp(0.76 - p.x * 0.95 - p.y * 0.55, 0.28, 1.22);
  var col = mix(soot, charcoal, clamp(hit.shade * ul_key * (0.38 + 0.62 * hit.s), 0.0, 1.0));
  col = mix(col, ash_rim, clamp(hit.rim * 0.78 + smoothstep(0.58, 0.98, hit.s) * 0.38 * hit.fiber, 0.0, 0.82));
  return col;
}

fn blend_tendril(col_in: vec3<f32>, hit: TendrilHit, p: vec2<f32>) -> vec3<f32> {
  var c = col_in;
  if (hit.wisp > 0.004) {
    c = mix(c, vec3<f32>(0.036, 0.033, 0.033), hit.wisp);
  }
  if (hit.cov > 0.002) {
    c = mix(c, shade_tendril(hit, p), hit.cov);
  }
  return c;
}

struct EyeOut {
  socket: f32,
  col: vec3<f32>,
  bloom_m: f32,
};

// Recessed asymmetric amethyst-violet watching slit with dark obsidian pupil needle & tattered corona bleed.
fn eval_eye(
  p: vec2<f32>,
  ctr: vec2<f32>,
  half_l: f32,
  half_w: f32,
  ang: f32,
  asym: f32,
  blink_open: f32,
  gaze: vec2<f32>,
  gain: f32,
  t: f32,
  seed: f32
) -> EyeOut {
  var out: EyeOut;
  out.socket = 0.0;
  out.col = vec3<f32>(0.0);
  out.bloom_m = 0.0;

  let dp = p - ctr;
  if (dot(dp, dp) > bm_sq(half_l * 2.6)) {
    return out;
  }

  let lp_raw = rot2(dp, -ang);
  // Organic asymmetric curve warping so every eyelid fold reads hand-torn, never CAD diamonds.
  let lid_warp = (bm_fbm4(lp_raw * 42.0 + vec2<f32>(seed * 3.7, t * 0.08)) - 0.5) * 0.0048;
  let curve_x = lp_raw.x + asym * bm_sq(lp_raw.y / max(half_l, 1e-4)) * half_w * 0.52 + lid_warp;
  let lp = vec2<f32>(curve_x, lp_raw.y);
  let eff_w = max(half_w * (0.04 + 0.96 * blink_open), 0.0006);

  let y_n = lp.y / max(half_l, 1e-4);
  let pinch = max(1.0 - bm_pow_safe(abs(y_n), 1.32), 0.0);
  let lid_w = eff_w * bm_pow_safe(pinch, 1.05);
  let x_n = abs(lp.x) / max(lid_w, 0.00045);

  // Deep overhanging soot-eyelid shadow fold carving the eye back inside the cloak.
  let fold_noise = bm_ridge3_s1(lp_raw * 18.0 + vec2<f32>(seed, 0.0), seed * 0.31);
  let s_dist = length(vec2<f32>(lp.x / max(half_w * 1.85, 1e-4), lp.y / max(half_l * 1.32, 1e-4)));
  out.socket = 1.0 - smoothstep(0.35, 1.08, s_dist - (fold_noise - 0.5) * 0.14);

  // Tattered lid edge occlusion (fine ink fibers encroaching from outer corners).
  let lid_fray = (fold_noise - 0.5) * 0.28;
  let inside_y = smoothstep(1.00, 0.34, abs(y_n));
  let inside_x = 1.0 - smoothstep(0.40 + lid_fray, 1.06 + lid_fray, x_n);
  let opening = inside_x * inside_y;

  let gp = lp - gaze * vec2<f32>(half_w * 0.24, half_l * 0.10);
  let gx = gp.x / max(half_w * 0.78, 1e-4);
  let gy = gp.y / max(half_l * 0.68, 1e-4);
  let iris_r = length(vec2<f32>(gx, gy));
  let iris_ang = atan2(gy, gx);
  let veins = bm_ridge3_s1(vec2<f32>(cos(iris_ang), sin(iris_ang)) * 3.1 + vec2<f32>(iris_r * 1.1, seed), t * 0.18 + seed);
  let tatter = smoothstep(0.20, 0.90, veins * 0.68 + fold_noise * 0.42);

  // Tattered deep royal-amethyst corona bleed strictly nested inside the carved socket fold (mask = 0).
  let nested_bleed = exp(-bm_sq(iris_r * 1.35)) * opening * (0.45 + 0.55 * tatter) * (0.28 + 0.72 * blink_open);
  let velvet_col = mix(vec3<f32>(0.11, 0.002, 0.30), vec3<f32>(0.44, 0.016, 0.92), veins);

  // Saturated orchid-magenta inner iris ring surrounding the dark vertical slit pupil.
  let iris_ring_d = length(vec2<f32>(gp.x / max(half_w * 0.40, 1e-4), gp.y / max(half_l * 0.36, 1e-4)));
  let iris_fire = exp(-bm_pow_safe(iris_ring_d * 1.32, 1.60)) * opening * (0.55 + 0.45 * veins) * (0.30 + 0.70 * blink_open);
  let orchid = vec3<f32>(1.65, 0.10, 2.55);

  // Razor vertical DARK obsidian-indigo slit pupil rimmed with fierce orchid-magenta glow!
  let slit_w = max(half_w * 0.105, 0.0009);
  let slit_l = max(half_l * 0.42, 0.0038);
  let slit_dx = abs(gp.x) / slit_w;
  let slit_dy = abs(gp.y) / slit_l;
  let slit_taper = max(1.0 - bm_pow_safe(slit_dy, 1.55), 0.0);
  let slit_shape = slit_dx / max(0.18 + slit_taper * 0.82, 0.06);
  let dark_pupil = (1.0 - smoothstep(0.55, 1.05, slit_shape)) * smoothstep(1.06, 0.25, slit_dy) * blink_open;
  let pupil_rim = exp(-bm_sq((slit_shape - 1.15) * 1.65)) * smoothstep(1.08, 0.18, slit_dy) * (0.20 + 0.80 * blink_open);
  let rim_hot = vec3<f32>(4.6, 1.45, 5.4);

  // Single razor pinhole catchlight glint offset subtly on the upper edge of the dark slit pupil.
  let glint_p = gp - vec2<f32>(-half_w * 0.07, -half_l * 0.10);
  let glint_r = length(vec2<f32>(glint_p.x / max(half_w * 0.11, 0.0008), glint_p.y / max(half_l * 0.065, 0.0008)));
  let glint = exp(-bm_sq(glint_r * 1.45)) * (0.20 + 0.80 * blink_open) * (0.85 + 0.15 * sin(t * 3.1 + seed * 2.7));
  let glint_col = vec3<f32>(5.6, 3.2, 6.0);

  // Dark overhanging upper/side ink crease pinching slightly back across the glowing opening.
  let lid_shadow = smoothstep(0.45, 0.96, x_n) * (0.55 + 0.45 * (1.0 - fold_noise));
  var eye_c = velvet_col * nested_bleed * 1.05 + orchid * iris_fire * 0.82 + rim_hot * pupil_rim * 0.85;
  eye_c = mix(eye_c, vec3<f32>(0.002, 0.0006, 0.005), dark_pupil * 0.94);
  eye_c = eye_c + glint_col * glint * 0.92;
  eye_c = eye_c * (1.0 - lid_shadow * 0.52) * gain;

  out.col = eye_c;
  // Tight MRT bloom mask strictly on the orchid rim fire & razor catchlight (ZERO fog wash!).
  let b_src = (iris_fire * 0.44 + pupil_rim * 0.82 + glint * 1.0) * (1.0 - dark_pupil * 0.85) * (1.0 - lid_shadow * 0.65);
  out.bloom_m = clamp(b_src * blink_open, 0.0, 1.0);
  return out;
}

fn eye_blink(t: f32, center_t: f32, period: f32) -> f32 {
  let ph = fract((t - center_t + period * 10.0) / period);
  let dist = min(ph, 1.0 - ph) * period;
  let shut = exp(-bm_sq(dist / 0.11));
  return clamp(1.0 - shut * 0.96, 0.04, 1.0);
}

// Fine crisp hanging soot threads with subtle bead thickenings along shoulders & tail (AABB-culled).
fn eval_drip_threads(p: vec2<f32>, t: f32) -> f32 {
  if (p.x < -0.215 || p.x > 0.185 || p.y < -0.26 || p.y > 0.34) {
    return 0.0;
  }
  let warp = (bm_fbm4(p * vec2<f32>(9.0, 4.5) + vec2<f32>(2.1, -t * 0.04)) - 0.5) * 0.012;
  let px = p.x + warp;
  var acc = 0.0;
  for (var i = 0; i < 18; i = i + 1) {
    let fi = f32(i);
    let h0 = bm_hash21(vec2<f32>(fi * 2.13, 7.3));
    let h1 = bm_hash21(vec2<f32>(fi * 4.71, 3.1));
    let tx = mix(-0.195, 0.165, h0);
    let y_top = mix(-0.23, -0.02, h1 * 0.85);
    let y_bot = y_top + mix(0.11, 0.30, bm_hash21(vec2<f32>(fi * 1.4, 9.2))) + sin(t * 0.5 + fi) * 0.008;
    let half_t = mix(0.00055, 0.00145, h1);
    let d_x = abs(px - tx);
    let in_y = smoothstep(y_top - 0.02, y_top + 0.02, p.y) * (1.0 - smoothstep(y_bot - 0.03, y_bot, p.y));
    let bead = 1.0 + 0.95 * exp(-bm_sq((p.y - (y_bot - 0.018)) / 0.012));
    let line_cov = (1.0 - smoothstep(half_t * 0.5 * bead, half_t * 1.9 * bead, d_x)) * in_y;
    let break_n = smoothstep(0.24, 0.68, bm_vnoise(vec2<f32>(fi * 3.7, p.y * 22.0 - t * 0.14)));
    acc = max(acc, line_cov * (0.45 + 0.55 * break_n) * mix(0.45, 0.92, h1));
  }
  return clamp(acc, 0.0, 0.92);
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let aspect = res.x / res.y;
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let aura_scale = mix(0.75, 1.25, clamp(u.u1.y * 0.5, 0.0, 1.0));
  let px_aa = 1.0 / res.y;

  // 1. Half-res moody mist wash + crisp full-res dry-brush & charcoal paper tooth.
  let smoke_s = textureSampleLevel(smoke_tex, u_samp, in.uv, 0.0);
  let bp = rot2(p, -0.56);
  let tooth = bm_vnoise(bp * vec2<f32>(58.0, 185.0));
  let dry_grain = bm_fbm4(bp * vec2<f32>(20.0, 74.0));
  let paper = bm_vnoise(vec2<f32>(p.x * 112.0, p.y * 22.0));
  var col = smoke_s.rgb * (0.89 + 0.14 * dry_grain + 0.09 * (tooth - 0.5) + 0.05 * (paper - 0.5));
  var bloom_m = 0.0;

  // 2. Crisp fine vertical dripping soot threads hanging beneath shoulders, arms & tail.
  let threads = eval_drip_threads(p, t);
  col = mix(col, vec3<f32>(0.010, 0.009, 0.010), threads);

  // Tattered sharp rising dark ink-flame crown wisps leaning up-left.
  let c_curl = bm_curl2(p * 4.4 + vec2<f32>(0.0, t * 0.12));
  let cp = p + c_curl * 0.016;
  let crown_env = exp(-bm_sq((cp.x + 0.028 - (cp.y + 0.28) * 0.16) / 0.088))
                * smoothstep(-0.21, -0.29, cp.y) * (1.0 - smoothstep(-0.36, -0.47, cp.y));
  let crown_r = bm_ridge3_s1(vec2<f32>(cp.x * 26.0 + cp.y * 8.0, cp.y * 4.8 + t * 0.14), 1.3);
  let crown_f = bm_vnoise(vec2<f32>(cp.x * 118.0 + cp.y * 32.0, cp.y * 12.0 + t * 0.18));
  let crown_mask = clamp(crown_env * smoothstep(0.36, 0.64, crown_r * 0.72 + crown_f * 0.38), 0.0, 0.96);
  let crown_col = mix(vec3<f32>(0.003, 0.003, 0.004), vec3<f32>(0.068, 0.064, 0.064), smoothstep(0.70, 0.96, crown_r) * 0.58);
  col = mix(col, crown_col, crown_mask);

  // 3. Layer A — Back Tendrils: sharp frayed calligraphic charcoal ribbons.
  let tb0 = eval_tendril(p, vec2<f32>(-0.075, -0.255), vec2<f32>(-0.145, -0.375), vec2<f32>(-0.230, -0.455), 0.032, 0.0026,  0.026, -0.014, 0.3, t, px_aa, 1.1);
  let tb1 = eval_tendril(p, vec2<f32>(-0.098, -0.205), vec2<f32>(-0.200, -0.265), vec2<f32>(-0.195, -0.390), 0.028, 0.0022, -0.020,  0.012, 1.4, t, px_aa, 2.3);
  let tb2 = eval_tendril(p, vec2<f32>(-0.038, -0.265), vec2<f32>(-0.068, -0.380), vec2<f32>(-0.130, -0.455), 0.038, 0.0034,  0.015, -0.008, 2.1, t, px_aa, 3.7);
  let tb3 = eval_tendril(p, vec2<f32>( 0.028, -0.235), vec2<f32>( 0.145, -0.370), vec2<f32>( 0.115, -0.435), 0.030, 0.0024,  0.024,  0.012, 0.9, t, px_aa, 4.9);
  let tb4 = eval_tendril(p, vec2<f32>( 0.042, -0.220), vec2<f32>( 0.195, -0.240), vec2<f32>( 0.255, -0.320), 0.024, 0.0020,  0.018, -0.010, 2.9, t, px_aa, 6.2);
  let tb5 = eval_tendril(p, vec2<f32>(-0.092,  0.015), vec2<f32>(-0.178,  0.140), vec2<f32>(-0.155,  0.265), 0.026, 0.0023,  0.022, -0.012, 3.6, t, px_aa, 7.4);
  let tb6 = eval_tendril(p, vec2<f32>( 0.038,  0.045), vec2<f32>( 0.105,  0.225), vec2<f32>( 0.205,  0.340), 0.028, 0.0024, -0.020,  0.014, 4.3, t, px_aa, 8.8);
  let tb7 = eval_tendril(p, vec2<f32>(-0.025,  0.105), vec2<f32>( 0.022,  0.275), vec2<f32>(-0.048,  0.460), 0.046, 0.0042, -0.034,  0.020, 5.1, t, px_aa, 9.5);

  col = blend_tendril(col, tb0, p);
  col = blend_tendril(col, tb1, p);
  col = blend_tendril(col, tb2, p);
  col = blend_tendril(col, tb3, p);
  col = blend_tendril(col, tb4, p);
  col = blend_tendril(col, tb5, p);
  col = blend_tendril(col, tb6, p);
  col = blend_tendril(col, tb7, p);

  // 4. Razor-Detailed Tattered Core Shroud (early-out outside AABB to stay well under 10ms!).
  let curl_b = bm_curl2(p * 3.4 + vec2<f32>(0.0, t * 0.06));
  let b_warp = p + curl_b * 0.016;
  let lobe_top = length((b_warp - vec2<f32>(-0.028, -0.200)) * vec2<f32>(1.18, 0.92)) - 0.114;
  let lobe_mid = length((b_warp - vec2<f32>(-0.022, -0.045)) * vec2<f32>(1.12, 0.85)) - 0.112;
  let lobe_shl = length((b_warp - vec2<f32>(-0.095, -0.140)) * vec2<f32>(1.38, 0.96)) - 0.072;
  let lobe_shr = length((b_warp - vec2<f32>( 0.052, -0.140)) * vec2<f32>(1.38, 0.95)) - 0.072;
  let lobe_low = length((b_warp - vec2<f32>(-0.032,  0.115)) * vec2<f32>(1.92, 0.84)) - 0.090;

  let k = 28.0;
  let body_d = -log(
    exp(-k * lobe_top) +
    exp(-k * lobe_mid) +
    exp(-k * lobe_shl) +
    exp(-k * lobe_shr) +
    exp(-k * lobe_low)
  ) / k;

  var body_cov = 0.0;
  let ul_face = clamp(0.62 - (p.x + 0.02) * 3.1 - (p.y + 0.08) * 1.2, 0.0, 1.0);
  if (body_d < 0.085) {
    let heart = vec2<f32>(-0.022, -0.055);
    let core_bounce = exp(-bm_sq(length((p - heart) * vec2<f32>(7.5, 3.8))));
    let body_tex = bm_fbm4(p * vec2<f32>(14.0, 7.2) + curl_b * 0.24 + vec2<f32>(0.0, t * 0.038));
    let body_jagg = bm_fbm4(vec2<f32>(p.x * 38.0, p.y * 12.0 + t * 0.045));
    let body_ridge = bm_ridge3_s1(vec2<f32>(p.x * 8.2, p.y * 4.2) + curl_b * 0.18, t * 0.048);
    let body_fine_r = bm_ridge3_s1(vec2<f32>(p.x * 19.0, p.y * 7.8) - curl_b * 0.12, 2.7);
    let body_edge = (body_tex - 0.5) * 0.046 + (body_jagg - 0.5) * 0.034 + (body_ridge - 0.5) * 0.024;
    body_cov = clamp(1.0 - smoothstep(-0.005, 0.012, body_d + body_edge), 0.0, 1.0);

    // Shroud interior: rich carved sumi-ink cloth folds with delicate wispy rim (NO thick gray border!).
    let edge_band = smoothstep(-0.018, 0.001, body_d + body_edge) * (1.0 - smoothstep(0.001, 0.010, body_d + body_edge));
    var body_col = vec3<f32>(0.0032, 0.0029, 0.0034);
    let fold_crest = smoothstep(0.34, 0.88, body_ridge) * (0.40 + 0.60 * body_fine_r);
    let drape = vec3<f32>(0.072, 0.066, 0.066) * fold_crest * (0.35 + 0.65 * body_tex);
    let rim = vec3<f32>(0.052, 0.048, 0.048) * edge_band * (0.28 + 0.92 * ul_face) * (0.42 + 0.58 * body_fine_r);
    let crease_light = vec3<f32>(0.050, 0.046, 0.047) * smoothstep(0.56, 0.94, body_fine_r) * (0.35 + 0.65 * ul_face);
    body_col = body_col + drape + rim + crease_light;
    body_col = body_col + vec3<f32>(0.032, 0.002, 0.068) * core_bounce * fold_crest;
    col = mix(col, body_col, body_cov);
  }

  // 5. Recessed Asymmetric Watching Slits (varied scales/brightnesses, dark vertical pupil slits, nested violet bleed!).
  let gaze_x = sin(t * 0.95) * 0.38 + sin(t * 2.13) * 0.14;
  let gaze_y = cos(t * 0.74) * 0.22;
  let gaze = vec2<f32>(gaze_x, gaze_y);

  let b_hero = eye_blink(t, 1.24, 5.2);
  let b_topc = eye_blink(t, 0.68, 4.9);
  let b_upl  = eye_blink(t, 1.58, 4.6);
  let b_upr1 = eye_blink(t, 0.96, 5.7);
  let b_upr2 = eye_blink(t, 1.82, 5.1);
  let b_lwl  = eye_blink(t, 0.52, 4.8);
  let b_lwr  = eye_blink(t, 1.40, 5.4);
  let b_tail = eye_blink(t, 1.08, 5.9);

  let e_hero = eval_eye(p, vec2<f32>(-0.022, -0.015), 0.056, 0.022,  0.03,  0.18, b_hero, gaze,        1.30, t, 1.1);
  let e_topc = eval_eye(p, vec2<f32>(-0.008, -0.172), 0.044, 0.018,  0.06, -0.22, b_topc, gaze * 0.85, 1.15, t, 2.3);
  let e_upl  = eval_eye(p, vec2<f32>(-0.095, -0.145), 0.031, 0.011, -0.28,  0.26, b_upl,  gaze * 0.9,  0.82, t, 3.7);
  let e_upr1 = eval_eye(p, vec2<f32>( 0.046, -0.220), 0.023, 0.008,  0.48, -0.18, b_upr1, gaze * 0.7,  0.70, t, 4.5);
  let e_upr2 = eval_eye(p, vec2<f32>( 0.048, -0.120), 0.030, 0.011,  0.56,  0.20, b_upr2, gaze * 0.8,  0.96, t, 5.3);
  let e_lwl  = eval_eye(p, vec2<f32>(-0.088,  0.060), 0.032, 0.010,  0.62, -0.24, b_lwl,  gaze * 0.8,  0.86, t, 6.1);
  let e_lwr  = eval_eye(p, vec2<f32>( 0.038,  0.036), 0.022, 0.008,  0.34,  0.22, b_lwr,  gaze * 0.75, 0.76, t, 7.2);
  let e_tail = eval_eye(p, vec2<f32>(-0.042,  0.162), 0.036, 0.012, -0.16, -0.20, b_tail, gaze * 0.9,  0.92, t, 8.4);

  let max_sock = max(
    max(max(e_hero.socket, e_topc.socket), max(e_upl.socket, e_upr1.socket)),
    max(max(e_upr2.socket, e_lwl.socket), max(e_lwr.socket, e_tail.socket))
  );
  col = mix(col, vec3<f32>(0.0005, 0.0002, 0.0009), max_sock * body_cov * 0.96);

  let eye_sum = (e_hero.col + e_topc.col + e_upl.col + e_upr1.col + e_upr2.col + e_lwl.col + e_lwr.col + e_tail.col) * aura_scale;
  let eye_mask = max(
    max(max(e_hero.bloom_m, e_topc.bloom_m), max(e_upl.bloom_m, e_upr1.bloom_m)),
    max(max(e_upr2.bloom_m, e_lwl.bloom_m), max(e_lwr.bloom_m, e_tail.bloom_m))
  );
  col = col + eye_sum * (0.20 + 0.80 * body_cov);
  bloom_m = max(bloom_m, eye_mask * (0.20 + 0.80 * body_cov));

  // 6. Layer B — Front Occluding Sharp Frayed Charcoal Smoke Claws (rooted cleanly at shoulders, NEVER covering eyes!).
  let tf0 = eval_tendril(p, vec2<f32>( 0.068, -0.195), vec2<f32>( 0.205, -0.305), vec2<f32>( 0.260, -0.145), 0.030, 0.0022, -0.022,  0.014, 0.6, t, px_aa, 11.2);
  let tf1 = eval_tendril(p, vec2<f32>(-0.115, -0.075), vec2<f32>(-0.215, -0.105), vec2<f32>(-0.238,  0.010), 0.028, 0.0022, -0.022,  0.014, 1.8, t, px_aa, 12.7);
  let tf2 = eval_tendril(p, vec2<f32>( 0.072, -0.055), vec2<f32>( 0.220, -0.005), vec2<f32>( 0.185,  0.175), 0.032, 0.0026, -0.022,  0.014, 2.6, t, px_aa, 14.1);
  let tf3 = eval_tendril(p, vec2<f32>(-0.112,  0.092), vec2<f32>(-0.140,  0.225), vec2<f32>(-0.205,  0.255), 0.022, 0.0018,  0.018, -0.010, 3.4, t, px_aa, 15.6);

  let occl = clamp(max(max(tf0.cov, tf1.cov), max(tf2.cov, tf3.cov)), 0.0, 1.0);
  col = blend_tendril(col, tf0, p);
  col = blend_tendril(col, tf1, p);
  col = blend_tendril(col, tf2, p);
  col = blend_tendril(col, tf3, p);
  bloom_m = bloom_m * (1.0 - occl * 0.90);

  // Sharp tattered foreground ink-fold strands sweeping over outer eye corners (only inside body).
  if (body_cov > 0.02) {
    let lash_r = bm_ridge3_s1(p * vec2<f32>(16.0, 5.8) + curl_b * 0.65 + vec2<f32>(t * 0.06, -t * 0.12), 4.2);
    let lash_occl = smoothstep(0.68, 0.86, lash_r) * body_cov * 0.58;
    let lash_col = mix(vec3<f32>(0.0015, 0.0013, 0.0018), vec3<f32>(0.044, 0.041, 0.043), smoothstep(0.82, 0.98, lash_r) * ul_face);
    col = mix(col, lash_col, lash_occl);
    bloom_m = bloom_m * (1.0 - lash_occl * 0.82);
  }

  // 7. Delicate Eerie Orchid-Violet Micro-Spores drifting gently upward (strictly non-negative twinkle).
  for (var i = 0; i < 14; i = i + 1) {
    let fi = f32(i);
    let h0 = bm_hash21(vec2<f32>(fi * 1.73, 4.1));
    let h1 = bm_hash21(vec2<f32>(fi * 3.19, 9.7));
    let drift_y = fract(h1 - t * (0.045 + 0.032 * h0));
    let sx = -0.025 + (h0 - 0.5) * 0.30 + sin(t * (0.85 + h0 * 0.6) + fi * 2.1) * 0.025;
    let sy = -0.04 + (drift_y - 0.5) * 0.72;
    let sp = p - vec2<f32>(sx, sy);
    let sr = length(sp);
    let sz = mix(0.0008, 0.0016, h0);
    let tw = 0.50 + 0.46 * sin(t * (2.5 + fi * 0.35) + fi * 1.7);
    let g = exp(-bm_sq(sr / sz)) * tw;
    col = col + vec3<f32>(1.45, 0.16, 2.35) * g * 0.68;
    bloom_m = max(bloom_m, clamp(g * 0.82, 0.0, 1.0));
  }

  var out: FragOut;
  out.color = vec4<f32>(max(col, vec3<f32>(0.0005)), clamp(bloom_m, 0.0, 1.0));
  out.bloom_mask = clamp(bloom_m, 0.0, 1.0);
  return out;
}
