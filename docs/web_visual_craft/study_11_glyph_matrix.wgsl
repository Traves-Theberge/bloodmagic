// SPDX-License-Identifier: MIT
// Study 11 — Obsidian Grimoire Monolith (13x13 bilaterally symmetric carved occult sigil matrix).
// Pass 1 (fs_monolith): Full-resolution carved volcanic-glass tiles with true finite-diff intaglio normals,
//                       sculpted gothic SDF rune calligraphy, inlaid Sovereign astrolabe medallion & iron reliquary frame.
// Pass 2 (fs_atmosphere): Sanctum-anchored crepuscular light shafts, subtle abyssal incense curl veil & pinpoint ember motes.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=mutate_speed, p1=density, p2=phosphor_glow, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

// Pass 2 extra bindings (only bound in fs_atmosphere pipeline).
@group(0) @binding(1) var slab_tex: texture_2d<f32>;
@group(0) @binding(2) var slab_samp: sampler;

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

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_box(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let d = abs(p) - b;
  return length(max(d, vec2<f32>(0.0))) + min(max(d.x, d.y), 0.0);
}

fn sd_diamond(p: vec2<f32>, r: f32) -> f32 {
  let q = abs(p);
  return (q.x + q.y - r) * 0.70710678;
}

fn sd_arc_y(p: vec2<f32>, cy: f32, r: f32, half_ang: f32, dir_y: f32) -> f32 {
  let lp = vec2<f32>(abs(p.x), (p.y - cy) * dir_y);
  let sc = vec2<f32>(sin(half_ang), cos(half_ang));
  if (sc.y * lp.x > sc.x * lp.y) {
    return length(lp - r * sc);
  }
  return abs(length(lp) - r);
}

fn sd_vesica(p: vec2<f32>, r: f32, d_off: f32) -> f32 {
  let q = abs(p);
  let b = sqrt(max(r * r - d_off * d_off, 1e-5));
  if ((q.y - b) * d_off > q.x * b) {
    return abs(length(q - vec2<f32>(0.0, b)));
  }
  return abs(length(q - vec2<f32>(-d_off, 0.0)) - r);
}

fn glyph_hash(cid: vec2<f32>, state_id: f32, salt: f32) -> f32 {
  return bm_hash21(cid * vec2<f32>(1.37, 2.13) + vec2<f32>(state_id * 11.73 + salt * 3.17, state_id * 5.91 + salt * 7.43));
}

// Bilaterally symmetric occult sigil calligraphy in q in [-1, 1]^2 (zero rotational pinwheel ambiguity).
fn eval_sigil(q: vec2<f32>, cid: vec2<f32>, state_id: f32, density: f32) -> vec2<f32> {
  let pm = vec2<f32>(abs(q.x), q.y);

  let h0 = glyph_hash(cid, state_id, 0.0);
  let h1 = glyph_hash(cid, state_id, 1.0);
  let h2 = glyph_hash(cid, state_id, 2.0);
  let h3 = glyph_hash(cid, state_id, 3.0);
  let h4 = glyph_hash(cid, state_id, 4.0);
  let h5 = glyph_hash(cid, state_id, 5.0);
  let h6 = glyph_hash(cid, state_id, 6.0);

  let w_main = 0.038;
  let w_thin = 0.020;

  var dp = 1e4;
  var da = 1e4;

  // 1. Spine / Central axis
  let spine_sel = i32(floor(h0 * 6.0));
  if (spine_sel == 0) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.78), vec2<f32>(0.0, 0.78)) - w_main);
    da = min(da, sd_seg(pm, vec2<f32>(0.0, 0.76), vec2<f32>(0.11, 0.62)) - w_thin);
    da = min(da, sd_seg(pm, vec2<f32>(0.0, -0.76), vec2<f32>(0.09, -0.66)) - w_thin);
  } else if (spine_sel == 1) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.28), vec2<f32>(0.0, 0.80)) - w_main);
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.80), vec2<f32>(0.0, -0.28)) - w_main);
  } else if (spine_sel == 2) {
    let px = 0.28 + 0.14 * h5;
    dp = min(dp, sd_seg(pm, vec2<f32>(px, -0.60), vec2<f32>(px, 0.60)) - w_main * 0.92);
    da = min(da, sd_seg(pm, vec2<f32>(px - 0.10, 0.60), vec2<f32>(px + 0.10, 0.60)) - w_thin);
    da = min(da, sd_seg(pm, vec2<f32>(px - 0.10, -0.60), vec2<f32>(px + 0.10, -0.60)) - w_thin);
  } else if (spine_sel == 3) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.36, 0.68), vec2<f32>(0.0, 0.04)) - w_main * 0.92);
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.04), vec2<f32>(0.36, -0.68)) - w_main * 0.92);
  } else if (spine_sel == 4) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.80), vec2<f32>(0.0, 0.74)) - w_main);
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.30), vec2<f32>(0.44, 0.30)) - w_main * 0.85);
    da = min(da, sd_seg(pm, vec2<f32>(0.44, 0.21), vec2<f32>(0.44, 0.39)) - w_thin);
  } else {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.76), vec2<f32>(0.0, 0.08)) - w_main);
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.08), vec2<f32>(0.44, 0.58)) - w_main * 0.88);
  }

  // 2. Crown / Upper capital
  let crown_sel = i32(floor(h1 * 8.0));
  if (crown_sel == 0) {
    dp = min(dp, sd_arc_y(q, 0.54, 0.31, 1.32, -1.0) - w_main * 0.90);
  } else if (crown_sel == 1) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.78), vec2<f32>(0.47, 0.28)) - w_main * 0.90);
    da = min(da, sd_seg(pm, vec2<f32>(0.0, 0.58), vec2<f32>(0.24, 0.34)) - w_thin);
  } else if (crown_sel == 2) {
    dp = min(dp, sd_arc_y(q, 0.30, 0.42, 1.24, 1.0) - w_main * 0.90);
    da = min(da, length(q - vec2<f32>(0.0, 0.50)) - 0.056);
  } else if (crown_sel == 3) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.56), vec2<f32>(0.52, 0.56)) - w_main * 0.88);
    da = min(da, sd_seg(pm, vec2<f32>(0.52, 0.56), vec2<f32>(0.52, 0.35)) - w_thin);
    da = min(da, sd_seg(pm, vec2<f32>(0.26, 0.56), vec2<f32>(0.26, 0.74)) - w_thin);
  } else if (crown_sel == 4) {
    dp = min(dp, abs(length(q - vec2<f32>(0.0, 0.48)) - 0.22) - w_main * 0.84);
    da = min(da, length(q - vec2<f32>(0.0, 0.48)) - 0.044);
  } else if (crown_sel == 5) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.36), vec2<f32>(0.41, 0.36)) - w_main * 0.84);
    dp = min(dp, sd_seg(pm, vec2<f32>(0.41, 0.36), vec2<f32>(0.41, 0.70)) - w_main * 0.80);
    da = min(da, length(pm - vec2<f32>(0.41, 0.78)) - 0.040);
  } else if (crown_sel == 6) {
    dp = min(dp, abs(sd_diamond(q - vec2<f32>(0.0, 0.54), 0.22)) - w_main * 0.80);
  }

  // 3. Medial chamber (deliberately omitted on ~20% for austere rhythm)
  if (h2 < 0.80 * clamp(density, 0.65, 1.35)) {
    let mid_sel = i32(floor(h3 * 8.0));
    if (mid_sel == 0) {
      dp = min(dp, sd_vesica(vec2<f32>(q.y, q.x), 0.44, 0.20) - w_main * 0.86);
      da = min(da, sd_diamond(q, 0.080));
    } else if (mid_sel == 1) {
      dp = min(dp, abs(sd_diamond(q, 0.36)) - w_main * 0.86);
      da = min(da, length(q) - 0.052);
    } else if (mid_sel == 2) {
      dp = min(dp, abs(length(q) - 0.30) - w_main * 0.84);
      da = min(da, sd_seg(pm, vec2<f32>(0.30, 0.0), vec2<f32>(0.50, 0.0)) - w_thin);
    } else if (mid_sel == 3) {
      dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.14), vec2<f32>(0.48, 0.14)) - w_main * 0.84);
      da = min(da, sd_seg(pm, vec2<f32>(0.0, -0.14), vec2<f32>(0.38, -0.14)) - w_thin);
    } else if (mid_sel == 4) {
      let d_wing = abs(length(vec2<f32>(abs(q.x) + 0.12, q.y)) - 0.56) - w_main * 0.80;
      dp = min(dp, max(d_wing, abs(q.y) - 0.38));
    } else if (mid_sel == 5) {
      dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.0), vec2<f32>(0.42, 0.34)) - w_main * 0.84);
      dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.0), vec2<f32>(0.42, -0.34)) - w_main * 0.84);
    } else if (mid_sel == 6) {
      dp = min(dp, sd_seg(pm, vec2<f32>(0.0, 0.24), vec2<f32>(0.44, -0.14)) - w_main * 0.84);
      da = min(da, sd_seg(pm, vec2<f32>(0.0, 0.02), vec2<f32>(0.30, -0.26)) - w_thin);
    } else {
      dp = min(dp, abs(sd_box(q, vec2<f32>(0.32, 0.20))) - w_main * 0.80);
      da = min(da, sd_seg(pm, vec2<f32>(0.0, -0.20), vec2<f32>(0.0, 0.20)) - w_thin);
    }
  }

  // 4. Lower anchor / Root
  let root_sel = i32(floor(h4 * 7.0));
  if (root_sel == 0) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.76), vec2<f32>(0.40, -0.34)) - w_main * 0.86);
    da = min(da, sd_seg(pm, vec2<f32>(0.0, -0.34), vec2<f32>(0.40, -0.34)) - w_thin);
  } else if (root_sel == 1) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.46), vec2<f32>(0.46, -0.46)) - w_main * 0.86);
    da = min(da, sd_diamond(q - vec2<f32>(0.0, -0.68), 0.088));
  } else if (root_sel == 2) {
    dp = min(dp, sd_arc_y(q, -0.32, 0.36, 1.24, -1.0) - w_main * 0.86);
  } else if (root_sel == 3) {
    dp = min(dp, sd_seg(pm, vec2<f32>(0.0, -0.28), vec2<f32>(0.42, -0.68)) - w_main * 0.86);
    da = min(da, sd_seg(pm, vec2<f32>(0.42, -0.68), vec2<f32>(0.26, -0.68)) - w_thin);
  } else if (root_sel == 4) {
    dp = min(dp, sd_arc_y(q, -0.64, 0.28, 1.20, 1.0) - w_main * 0.84);
  } else if (root_sel == 5) {
    dp = min(dp, abs(sd_diamond(q - vec2<f32>(0.0, -0.54), 0.19)) - w_main * 0.80);
  }

  // 5. Flanking symmetrical diacritics
  if (h6 > 0.42) {
    if (h5 > 0.66) {
      da = min(da, sd_diamond(pm - vec2<f32>(0.60, 0.0), 0.060));
    } else if (h5 > 0.36) {
      da = min(da, length(pm - vec2<f32>(0.56, 0.45)) - 0.042);
    } else {
      da = min(da, length(pm - vec2<f32>(0.54, -0.47)) - 0.042);
    }
  }
  if (density > 1.05 && h6 < 0.26) {
    da = min(da, abs(sd_seg(pm, vec2<f32>(0.59, -0.26), vec2<f32>(0.59, 0.26))) - w_thin * 0.82);
  }

  return vec2<f32>(dp, da);
}

// Fast scalar min(dp, da) helper for true intaglio carving normal gradient of a single intact sigil state.
fn eval_sigil_min(q: vec2<f32>, cid: vec2<f32>, state_id: f32, density: f32) -> f32 {
  let s = eval_sigil(q, cid, state_id, density);
  return min(s.x, s.y);
}

// Grand Sovereign Seal occupying the central altar cell (6, 6).
fn eval_sovereign_seal(q: vec2<f32>, t: f32) -> vec3<f32> {
  let r = length(q);
  let ang = atan2(q.y, q.x);

  // Slowly rotating outer 12-tooth astrolabe collar
  let rot_a = ang + t * 0.20;
  let tooth = abs(fract(rot_a * (6.0 / BM_PI) + 0.5) - 0.5);
  let outer_ring = abs(r - 0.90) - 0.030;
  let tick_ring = max(abs(r - 0.77) - 0.046, tooth - 0.14);
  let inner_ring = abs(r - 0.62) - 0.020;

  // Pointed gothic lancet star, spear blade & crescent cradle
  let diamond_star = abs(sd_diamond(q, 0.54)) - 0.024;
  let spear = sd_seg(vec2<f32>(abs(q.x), q.y), vec2<f32>(0.0, -0.94), vec2<f32>(0.0, 0.94)) - 0.028;
  let wings = sd_seg(vec2<f32>(abs(q.x), q.y), vec2<f32>(0.42, 0.0), vec2<f32>(0.94, 0.0)) - 0.024;
  let crescent_top = sd_arc_y(q, 0.48, 0.29, 1.38, -1.0) - 0.024;
  let crescent_bot = sd_arc_y(q, -0.48, 0.29, 1.38, 1.0) - 0.024;

  // Central mystic eye with incandescent razor slit pupil
  let eye_rim = sd_vesica(q, 0.42, 0.19) - 0.028;
  let pupil = sd_seg(q, vec2<f32>(0.0, -0.18), vec2<f32>(0.0, 0.18)) - 0.022;
  let eye_fill = max(length(q - vec2<f32>(0.0, 0.19)) - 0.42, length(q + vec2<f32>(0.0, 0.19)) - 0.42);
  let iris = exp(-max(eye_fill, 0.0) * 16.0) * (1.0 - smoothstep(0.0, 0.14, abs(q.x) * 1.4));

  let dp = min(min(eye_rim, pupil), min(diamond_star, spear * 0.95));
  let da = min(min(outer_ring, min(inner_ring, tick_ring)), min(wings, min(crescent_top, crescent_bot)));
  return vec3<f32>(dp, da, iris);
}

// Sculpted obsidian tile height with sharper chamfer bevel catching grazing silver candlelight.
fn tile_height(f: vec2<f32>) -> f32 {
  let c = abs(f - vec2<f32>(0.5)) * 2.0;
  let edge = max(c.x, c.y);
  let round_edge = length(max(c - vec2<f32>(0.84), vec2<f32>(0.0)));
  return smoothstep(0.99, 0.87, edge) * smoothstep(0.16, 0.02, round_edge);
}

// True heat-to-bone color ramp avoiding salmon/pink wash:
// deep zero-G/B blood-crimson -> fiery laser crimson -> tight jump straight into parchment bone-silver core.
fn blood_to_bone(energy: f32, bone_mix: f32) -> vec3<f32> {
  let blood_lo = vec3<f32>(0.38, 0.0, 0.0);
  let blood_hi = vec3<f32>(1.55, 0.0, 0.0);
  let crim = mix(blood_lo, blood_hi, clamp(energy, 0.0, 1.0));
  let bone = vec3<f32>(5.6, 5.25, 4.95);
  return mix(crim, bone, smoothstep(0.42, 0.94, bone_mix));
}

@fragment
fn fs_monolith(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = max(u.u0.yz, vec2<f32>(64.0));
  let px_uv = 1.0 / min(res.x, res.y);
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let density = clamp(u.u1.y, 0.3, 1.6);
  let glow = clamp(u.u1.z, 0.3, 1.8);

  let asp = res.x / res.y;
  let center_p = (in.uv - vec2<f32>(0.5)) * vec2<f32>(asp, 1.0);
  let breathe = 1.0 - 0.005 * sin(t * 0.55 * speed);
  let p = center_p * breathe;
  let p_r = length(p);
  let p_ang = atan2(p.y, p.x);

  // Pure abyssal void backdrop (alpha = 0 for selective bloom).
  let vig = clamp(1.0 - dot(center_p, center_p) * 1.62, 0.06, 1.0);
  let void_col = vec3<f32>(0.00035, 0.0004, 0.00065);

  // Slowly orbiting cold-silver ritual candle grazing carved obsidian chamfers & intaglio glyph walls.
  let l_ang = t * 0.38 * speed + 2.35;
  let light_pos = vec3<f32>(cos(l_ang) * 0.50, sin(l_ang * 0.72) * 0.42, 0.46);
  let to_light = normalize(light_pos - vec3<f32>(p.x, p.y, 0.0));
  let half_v = normalize(to_light + vec3<f32>(0.0, 0.0, 1.0));

  // Framed monolith dimensions with generous obsidian abyssal breathing room around corner clasps.
  let frame_half = 0.418;
  let grid_half = 0.372;
  let d_outer = max(abs(p.x), abs(p.y)) - frame_half;
  let d_grid = max(abs(p.x), abs(p.y)) - grid_half;
  let aa = px_uv * 1.25;

  // Monolithic altar slab grain (ultra-dark honed basalt/obsidian).
  let slate_n = bm_fbm4(p * 19.0 + vec2<f32>(3.1, -7.4));
  let micro_n = bm_vnoise(p * 95.0);
  let altar_mask = 1.0 - smoothstep(-aa, aa, d_outer - 0.020);
  let slab_base = mix(void_col, vec3<f32>(0.0022, 0.0020, 0.0030) + vec3<f32>(0.0014, 0.0010, 0.0018) * slate_n + vec3<f32>(0.0005, 0.0005, 0.0007) * micro_n, altar_mask);

  // Silky diagonal wet-obsidian glass sheen sweeping quietly across the stone face.
  let sheen_band = exp(-pow(p.x * 0.65 + p.y * 0.76 + sin(t * 0.28 * speed + 1.0) * 0.30, 2.0) / 0.052);
  var col = slab_base + vec3<f32>(0.0045, 0.0045, 0.0075) * sheen_band * altar_mask * vig;
  var emissive_a = 0.0;

  // --- Restrained Tarnished-Iron Gothic Reliquary Frame & Graduation Ruler ---
  let f_abs = abs(p);
  let f_max = max(f_abs.x, f_abs.y);
  let f_min = min(f_abs.x, f_abs.y);

  let rim_outer = (1.0 - smoothstep(0.0, aa * 1.1, abs(f_max - (frame_half + 0.011)) - 0.0011)) * step(f_min, frame_half + 0.015);
  let rim_inner = (1.0 - smoothstep(0.0, aa * 1.1, abs(f_max - (grid_half + 0.009)) - 0.0009)) * step(f_min, grid_half + 0.012);

  // Engraved mitered corner bracket L-guards
  let bracket_zone = step(grid_half - 0.04, f_min) * step(f_min, frame_half + 0.022);
  let rim_bracket = (1.0 - smoothstep(0.0, aa * 1.1, abs(f_max - (frame_half + 0.020)) - 0.0010)) * bracket_zone;

  // 13-cell graduation ruler with crisp fine minor subdivisions
  let in_band = step(grid_half + 0.015, f_max) * (1.0 - step(frame_half + 0.004, f_max)) * step(f_min, grid_half + 0.004);
  let edge_coord = select(p.x, p.y, f_abs.x > f_abs.y);
  let tick_phase = (edge_coord / grid_half + 1.0) * 0.5 * 13.0;
  let maj_tick = 1.0 - smoothstep(0.0, 0.028, abs(fract(tick_phase + 0.5) - 0.5));
  let min_tick = 1.0 - smoothstep(0.0, 0.040, abs(fract(tick_phase * 4.0 + 0.5) - 0.5));
  let tick_h_maj = step(f_max, frame_half - 0.007) * step(grid_half + 0.017, f_max);
  let tick_h_min = step(f_max, grid_half + 0.029) * step(grid_half + 0.017, f_max);
  let ruler_mask = in_band * max(maj_tick * tick_h_maj * 0.85, min_tick * tick_h_min * 0.32);

  // Hollow carved diamond reliquary clasps with pinpoint crimson ember hearts (NO giant white stickers!)
  let card_p = vec2<f32>(f_max - (frame_half + 0.011), f_min);
  let card_ring = 1.0 - smoothstep(0.0, aa * 1.05, abs(sd_diamond(card_p, 0.019)) - 0.0013);
  let card_pip = 1.0 - smoothstep(0.0, aa * 1.0, sd_diamond(card_p, 0.0045));
  let corner_p = f_abs - vec2<f32>(frame_half + 0.011);
  let corner_ring = 1.0 - smoothstep(0.0, aa * 1.05, abs(sd_diamond(corner_p, 0.017)) - 0.0012);
  let corner_pip = 1.0 - smoothstep(0.0, aa * 1.0, sd_diamond(corner_p, 0.0040));

  // Subtle dark iron grazing reflection + quiet ember breath along perimeter & graduation ticks
  let frame_pulse = pow(0.5 + 0.5 * sin(p_ang * 4.0 - t * 0.95 * speed), 5.0);
  let iron_lit = vec3<f32>(0.072, 0.074, 0.092) * (0.48 + 0.52 * max(dot(normalize(vec3<f32>(p, 0.35)), to_light), 0.0));
  let iron_edge = mix(iron_lit, vec3<f32>(0.38, 0.0, 0.0), 0.16 + frame_pulse * 0.56);
  col += iron_edge * (rim_outer * 0.98 + rim_inner * 0.85 + rim_bracket * 0.92 + ruler_mask * 0.82);
  col += mix(vec3<f32>(0.12, 0.12, 0.15), vec3<f32>(0.38, 0.0, 0.0), 0.45 + 0.45 * frame_pulse) * (card_ring + corner_ring) * 0.98;
  col += blood_to_bone(0.55 + 0.45 * frame_pulse, frame_pulse * 0.55) * (card_pip + corner_pip) * 0.88;
  emissive_a = max(emissive_a, (card_pip + corner_pip) * (0.25 + 0.45 * frame_pulse));

  // --- 13x13 Carved Obsidian Tablet Matrix ---
  if (d_grid <= aa) {
    let grid_n = 13.0;
    let g_uv = (p / grid_half) * 0.5 + 0.5;
    let gp = clamp(g_uv * grid_n, vec2<f32>(0.0), vec2<f32>(grid_n - 1e-4));
    let cid = floor(gp);
    let f = fract(gp);
    let cell_ctr = cid - vec2<f32>(6.0, 6.0);
    let cell_r = length(cell_ctr);
    let cell_ang = atan2(cell_ctr.y, cell_ctr.x);
    let is_sovereign = (cell_r < 0.1);
    let world_r = p_r / grid_half;

    // Chamfered obsidian tablet normal (true volcanic-stone edge catch-light).
    let h_eps = 0.015;
    let th = tile_height(f);
    let hx = tile_height(f + vec2<f32>(h_eps, 0.0)) - tile_height(f - vec2<f32>(h_eps, 0.0));
    let hy = tile_height(f + vec2<f32>(0.0, h_eps)) - tile_height(f - vec2<f32>(0.0, h_eps));
    let n_tile = normalize(vec3<f32>(-hx * 13.0 + (slate_n - 0.5) * 0.08, -hy * 13.0 + (micro_n - 0.5) * 0.05, 1.0));

    let ndl = max(dot(n_tile, to_light), 0.0);
    let spec_tile = pow(max(dot(n_tile, half_v), 0.0), 56.0);
    let bevel_rim = pow(max(1.0 - n_tile.z, 0.0), 2.1) * ndl;

    // Pure deep volcanic obsidian tile face (darkness keeps glyphs razor-dominant!).
    let tile_seed = bm_hash21(cid * vec2<f32>(3.17, 5.41));
    let base_tint = vec3<f32>(0.0028, 0.0025, 0.0038) * (0.76 + 0.48 * tile_seed);
    var tile_col = base_tint * (0.20 + 0.80 * th)
                 + vec3<f32>(0.048, 0.046, 0.062) * spec_tile * 0.65
                 + vec3<f32>(0.060, 0.056, 0.078) * bevel_rim * 0.42;

    // Inscribed sacred geometry hairlines etched faintly into obsidian faces + molten ley seams in mortar
    let seam_d = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    let mortar = 1.0 - smoothstep(0.015, 0.048, seam_d);
    let ley_ring = exp(-pow(abs(world_r - 0.46), 2.0) / 0.00045) + exp(-pow(abs(world_r - 0.80), 2.0) / 0.00045);
    let ley_diag = exp(-pow(abs(abs(p.x) - abs(p.y)) / grid_half, 2.0) / 0.00045);
    let ley_cross = exp(-pow(min(abs(p.x), abs(p.y)) / grid_half, 2.0) / 0.00028);
    let ley_flow = 0.45 + 0.55 * sin(world_r * 16.0 - t * 2.1 * speed);
    let ley_mask = clamp(ley_ring * 0.88 + ley_diag * 0.46 + ley_cross * 0.34, 0.0, 1.0);
    tile_col += vec3<f32>(0.38, 0.0, 0.0) * mortar * (0.025 + 0.48 * ley_mask * ley_flow);

    // Subtle etched brass/iron astrolabe hairline directly on tile surfaces (only glints softly!)
    let etch_r1 = 1.0 - smoothstep(0.0, aa * 1.15, abs(world_r - 0.225) - 0.0016);
    let etch_r2 = 1.0 - smoothstep(0.0, aa * 1.15, abs(world_r - 0.460) - 0.0012);
    let etch_r3 = 1.0 - smoothstep(0.0, aa * 1.15, abs(world_r - 0.800) - 0.0011);
    let rot_notch = abs(fract((p_ang + t * 0.08 * speed) * (6.0 / BM_PI) + 0.5) - 0.5);
    let sanctum_teeth = step(abs(world_r - 0.242), 0.012) * (1.0 - smoothstep(0.0, 0.044, rot_notch));
    let sanctum_pips = exp(-pow((world_r - 0.205) / 0.008, 2.0)) * (1.0 - smoothstep(0.0, 0.055, abs(fract((p_ang + t * 0.08 * speed) * (6.0 / BM_PI)) - 0.5)));
    let etch_glint = (0.068 + 0.14 * ndl) * th;
    tile_col += vec3<f32>(0.24, 0.18, 0.22) * (etch_r2 * 0.72 + etch_r3 * 0.62) * etch_glint;
    // Recessed circular astrolabe halo anchoring the center Sovereign Seal across inner neighbor corners!
    let sanctum_well = smoothstep(0.25, 0.11, world_r);
    tile_col = mix(tile_col, tile_col * 0.52 + vec3<f32>(0.022, 0.0, 0.0), sanctum_well * 0.72);
    tile_col += vec3<f32>(0.46, 0.0, 0.0) * (etch_r1 * 0.92 + sanctum_teeth * 0.78) * (0.68 + 0.32 * sin(t * 1.8 * speed));
    tile_col += vec3<f32>(1.4, 0.0, 0.0) * sanctum_pips * (0.60 + 0.40 * sin(t * 2.2 * speed + p_ang * 3.0));
    emissive_a = max(emissive_a, etch_r1 * 0.32 + sanctum_pips * 0.45);

    // --- Ritual Choreography (Tighter concentric wave + shadowed mysterious outer ranks!) ---
    let w1_pos = fract(t * 0.23 * speed + 0.33) * 10.2;
    let w1 = exp(-pow(cell_r - w1_pos, 2.0) / 1.15);
    let w1b_pos = fract(t * 0.23 * speed + 0.83) * 10.2;
    let w1b = exp(-pow(cell_r - w1b_pos, 2.0) / 1.25) * 0.52;

    let beam_ang = t * 0.56 * speed - 2.15;
    let d_ang = abs(atan2(sin(cell_ang - beam_ang), cos(cell_ang - beam_ang)));
    let meridian = exp(-d_ang * d_ang / 0.075) * smoothstep(0.8, 2.5, cell_r) * 0.72;

    // Spatial mystery falloff: dramatic inner sanctum, dark shadowy outer perimeter
    let inner_sanctum = exp(-cell_r * cell_r / 9.0);
    let outer_whisper = smoothstep(7.4, 1.4, cell_r);

    // Smooth ember-veil glyph transmutation: each state stays razor-intact (zero SDF morph blobs!)
    let cell_rate = 0.20 + 0.24 * tile_seed;
    let mut_phase = t * cell_rate * speed + tile_seed * 9.0 + cell_r * 0.21;
    let state_a = floor(mut_phase);
    let mut_f = fract(mut_phase);
    // Swap cleanly at the dimmest ember trough (0.86) so no partial SDF fragments ever appear!
    let use_next = mut_f >= 0.86;
    let active_state = state_a + select(0.0, 1.0, use_next);
    let trans_dip = 1.0 - 0.82 * exp(-pow((mut_f - 0.86) * 18.0, 2.0));
    let trans_flash = exp(-pow((mut_f - 0.92) * 14.0, 2.0)) * step(0.45, bm_hash21(cid + vec2<f32>(state_a * 2.1, 4.7)));

    // Rare gothic anomaly sigils: haunted bruised amethyst (~3%) & cold lunar silver-blue (~1.5%)
    let rare_roll = bm_hash21(cid * vec2<f32>(2.7, 1.9) + vec2<f32>(active_state * 0.9, 13.7));
    let is_amethyst = rare_roll > 0.955 && rare_roll <= 0.985;
    let is_lunar = rare_roll > 0.985;

    let base_wake = 0.06 + 0.22 * outer_whisper + 0.20 * pow(bm_hash21(cid + vec2<f32>(5.2, 8.9)), 2.5);
    let pulse_breath = 0.88 + 0.14 * sin(t * 1.45 * speed + tile_seed * BM_TAU + cell_r * 0.7);
    let wave_energy = max(w1, max(w1b, meridian));
    let cell_energy = clamp(base_wake + wave_energy * 0.92 + trans_flash * 0.62 + inner_sanctum * 0.26, 0.0, 1.35) * pulse_breath * trans_dip;
    // Keep outer glyphs mostly deep molten blood-crimson; ONLY crest peaks flare hot parchment-bone!
    let bone_peak = clamp((wave_energy * 0.88 + trans_flash * 0.68 - 0.34) * 1.45, 0.0, 1.0);

    // Subtle localized crimson ember warmth only directly under cresting runes (never washing out obsidian!)
    tile_col += vec3<f32>(0.11, 0.0, 0.0) * (wave_energy * 0.14 + inner_sanctum * 0.18) * th;

    // --- Intaglio SDF Sigil with TRUE Finite-Difference Groove Wall Lighting ---
    let pad_cell = select(0.155, 0.065, is_sovereign);
    let lu = (f - vec2<f32>(pad_cell)) / (1.0 - 2.0 * pad_cell);
    if (lu.x >= -0.06 && lu.x <= 1.06 && lu.y >= -0.06 && lu.y <= 1.06) {
      let q = (lu - vec2<f32>(0.5)) * vec2<f32>(2.0, -2.0);
      let q_aa = 2.0 * grid_n / (grid_half * 2.0 * (1.0 - 2.0 * pad_cell)) * px_uv * 0.88;

      var dp = 1e4;
      var da = 1e4;
      var eye_iris = 0.0;
      var d_min = 1e4;
      var gn = vec2<f32>(0.0, 1.0);
      let g_eps = 0.022;

      if (is_sovereign) {
        let s = eval_sovereign_seal(q, t * speed);
        dp = s.x;
        da = s.y;
        eye_iris = s.z;
        d_min = min(dp, da);
        let sx = eval_sovereign_seal(q + vec2<f32>(g_eps, 0.0), t * speed);
        let sy = eval_sovereign_seal(q + vec2<f32>(0.0, g_eps), t * speed);
        gn = normalize(vec2<f32>(min(sx.x, sx.y) - d_min, min(sy.x, sy.y) - d_min) + vec2<f32>(1e-5, 0.0));
      } else {
        let sa = eval_sigil(q, cid, active_state, density);
        dp = sa.x;
        da = sa.y;
        d_min = min(dp, da);
        let dx = eval_sigil_min(q + vec2<f32>(g_eps, 0.0), cid, active_state, density) - d_min;
        let dy = eval_sigil_min(q + vec2<f32>(0.0, g_eps), cid, active_state, density) - d_min;
        gn = normalize(vec2<f32>(dx, dy) + vec2<f32>(1e-5, 0.0));
      }

      // Physical carved-stone groove ambient occlusion + opposite-wall candle catchlight!
      let carve_ao = 1.0 - 0.72 * exp(-max(d_min, 0.0) * 16.0) * smoothstep(0.0, 0.032, d_min);
      tile_col *= mix(1.0, carve_ao, th);

      let fill_p = 1.0 - smoothstep(-q_aa * 0.50, q_aa * 0.85, dp);
      let fill_a = 1.0 - smoothstep(-q_aa * 0.50, q_aa * 0.85, da);
      // Narrow bright razor core INSIDE thick primary strokes for forged bone-inside-blood look!
      let core_p = 1.0 - smoothstep(-q_aa * 0.40, q_aa * 0.55, dp + 0.015);
      let bevel_ring = exp(-pow(abs(d_min - 0.014), 2.0) / 0.00075) * (1.0 - max(fill_p, fill_a));

      // True directional bevel specular on the carved wall facing the orbiting candle (inward normal = -gn)
      let wall_lit = max(dot(-gn, to_light.xy), 0.0);
      let wall_spec = pow(wall_lit, 2.8);
      let halo_p = exp(-max(dp, 0.0) * 11.5);
      let halo_a = exp(-max(da, 0.0) * 13.5) * 0.55;
      let halo = max(halo_p, halo_a);

      let cold_ash = vec3<f32>(0.105, 0.112, 0.148);
      let blood_seep = vec3<f32>(0.44, 0.0, 0.0);
      let bone_white = vec3<f32>(5.9, 5.55, 5.20);
      let amethyst_col = vec3<f32>(1.10, 0.08, 2.25);
      let lunar_col = vec3<f32>(0.72, 0.96, 1.55);

      if (is_sovereign) {
        // Sovereign Seal: undisputed radiant king of the monolith!
        let seal_pulse = 0.94 + 0.12 * sin(t * 2.0 * speed);
        tile_col += blood_seep * (halo * 0.88 + eye_iris * 1.25) * glow * seal_pulse;
        tile_col += vec3<f32>(1.75, 0.0, 0.0) * (fill_a * 0.90 + eye_iris * 0.65) * glow * seal_pulse;
        tile_col += bone_white * (fill_p * 1.02 + core_p * 0.42 + fill_a * 0.22) * glow * seal_pulse;
        tile_col += vec3<f32>(0.52, 0.38, 0.40) * bevel_ring * (0.28 + 0.72 * wall_spec);
        emissive_a = max(emissive_a, clamp(fill_p * 1.0 + fill_a * 0.78 + eye_iris * 0.65, 0.0, 1.0));
      } else {
        // Dormant engraved runes glisten faintly like carved silver-obsidian waiting in darkness
        let dormant_ink = cold_ash * (0.26 + 0.74 * wall_lit + 0.25 * outer_whisper);
        let active_p = blood_to_bone(cell_energy * 0.95, 0.0);
        // Zero pink mid-tone: crimson rim wraps outside, tight razor bone core burns inside!
        let ink_rim = mix(dormant_ink, active_p, clamp(cell_energy * 0.88, 0.0, 1.0));
        let ink_core = mix(ink_rim, bone_white, pow(bone_peak, 1.35) * 0.95);
        let ink_acc = mix(dormant_ink * 0.72, blood_to_bone(cell_energy * 0.72, bone_peak * 0.55), clamp(cell_energy * 0.82, 0.0, 1.0));

        var col_p = ink_rim * (fill_p - core_p) + ink_core * core_p;
        var col_a = ink_acc * fill_a;
        var seep_c = blood_seep;

        if ((is_amethyst || is_lunar) && cell_energy > 0.26) {
          let anom = select(lunar_col, amethyst_col, is_amethyst);
          col_p = anom * (fill_p * (0.48 + 0.58 * cell_energy)) + bone_white * core_p * pow(bone_peak, 1.6) * 0.65;
          col_a = anom * fill_a * (0.38 + 0.44 * cell_energy);
          seep_c = anom * 0.19;
        }

        // Pure deep crimson subsurface bleed kept below bloomThreshold so obsidian stays velvet-crisp!
        tile_col += seep_c * halo * clamp(cell_energy - 0.10, 0.0, 1.0) * 0.46 * glow;
        tile_col += mix(cold_ash * 0.9, vec3<f32>(0.42, 0.0, 0.0), clamp(cell_energy * 0.85, 0.0, 1.0)) * bevel_ring * (0.14 + 0.86 * wall_spec);
        tile_col += (col_p + col_a) * glow;

        // Selective bloom strictly on bone cores & cresting crimson strokes
        let stroke_mask = max(core_p * 1.0, max(fill_p * 0.65, fill_a * 0.55));
        let bloom_gate = smoothstep(0.45, 0.90, cell_energy);
        emissive_a = max(emissive_a, stroke_mask * bloom_gate * (0.28 + 0.72 * bone_peak));
      }
    }

    let tile_mask = 1.0 - smoothstep(-aa, aa, d_grid);
    col = mix(col, tile_col, tile_mask);
  }

  col = mix(void_col, col, smoothstep(0.04, 0.44, vig));
  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(emissive_a, 0.0, 1.0));
}

// Pass 2: Sanctum-anchored crepuscular light shafts + subtle abyssal incense curl + razor pinpoint cinder sparks.
@fragment
fn fs_atmosphere(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = max(u.u0.yz, vec2<f32>(64.0));
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let glow = clamp(u.u1.z, 0.3, 1.8);
  let asp = res.x / res.y;

  let base = textureSampleLevel(slab_tex, slab_samp, in.uv, 0.0);
  var col = base.rgb;
  var alpha_out = base.a;

  // 18-tap IGN-jittered radial crepuscular shafts anchored strictly near the Sovereign Sanctum
  let ctr = vec2<f32>(0.5, 0.5);
  let to_c = ctr - in.uv;
  let d_c = length(to_c * vec2<f32>(asp, 1.0));
  let jitter = fract(52.9829189 * fract(dot(in.pos.xy, vec2<f32>(0.06711056, 0.00583715))));
  var shaft_acc = vec3<f32>(0.0);
  var weight = 1.0;
  let step_uv = to_c * (0.28 / 18.0);
  var suv = in.uv + step_uv * jitter;
  for (var i = 0; i < 18; i = i + 1) {
    let smp = textureSampleLevel(slab_tex, slab_samp, clamp(suv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    // Bias shaft sources toward the center sanctum so outer runes stay razor-clean!
    let sc_d = length((suv - ctr) * vec2<f32>(asp, 1.0));
    let src_bias = exp(-sc_d * 4.4);
    shaft_acc += smp.rgb * smp.a * src_bias * weight;
    weight *= 0.89;
    suv += step_uv;
  }
  shaft_acc *= (1.0 / 5.4);
  let shaft_falloff = smoothstep(0.03, 0.14, d_c) * exp(-d_c * 3.8);
  col += vec3<f32>(shaft_acc.r * 0.24, shaft_acc.g * 0.02, shaft_acc.b * 0.03) * shaft_falloff * glow;

  // Whispered curl-advected obsidian incense pooling around the monolith border & corners
  let cp = (in.uv - vec2<f32>(0.5)) * vec2<f32>(asp, 1.0);
  let curl_v = bm_curl2(cp * 2.5 + vec2<f32>(t * 0.06 * speed, -t * 0.045 * speed));
  let mist_raw = bm_fbm4(cp * 3.4 + curl_v * 0.28 + vec2<f32>(-t * 0.08 * speed, t * 0.055 * speed));
  let mist_ring = smoothstep(0.18, 0.50, d_c) * (1.0 - smoothstep(0.56, 0.80, d_c));
  let mist_dens = smoothstep(0.34, 0.82, mist_raw) * mist_ring;
  let mist_col = mix(vec3<f32>(0.014, 0.010, 0.022), vec3<f32>(0.24, 0.0, 0.0), clamp(shaft_acc.r * 0.85 + 0.24, 0.0, 1.0));
  col += mist_col * mist_dens * 0.68;

  // Delicate rising pinpoint cinder sparks (tiny, razor-sharp, kept mainly outside the sacred center!)
  var mote_col = vec3<f32>(0.0);
  let mote_zone = smoothstep(0.18, 0.44, d_c);
  for (var layer = 0; layer < 2; layer = layer + 1) {
    let lf = f32(layer);
    let sc = 15.0 + lf * 11.0;
    let mp = cp * sc + vec2<f32>(sin(t * 0.35 * speed + lf * 2.4) * 0.20, -t * (0.26 + lf * 0.14) * speed);
    let mid = floor(mp);
    let mf = fract(mp) - vec2<f32>(0.5);
    let mh = bm_hash22(mid + vec2<f32>(lf * 17.3, lf * 29.1));
    if (mh.x > 0.86) {
      let off = (mh - vec2<f32>(0.5)) * 0.60 + vec2<f32>(sin(t * 1.15 * speed + mh.y * BM_TAU) * 0.08, 0.0);
      let md = length(mf - off);
      let twinkle = 0.35 + 0.65 * sin(t * (2.4 + mh.x * 3.2) * speed + mh.y * 12.0);
      let spark = exp(-md * md * (1650.0 + lf * 950.0));
      let m_halo = exp(-md * 44.0) * 0.06;
      let m_tint = select(vec3<f32>(1.45, 0.0, 0.0), vec3<f32>(3.6, 3.3, 3.1), mh.y > 0.78);
      mote_col += m_tint * (spark + m_halo) * twinkle * (0.85 - lf * 0.25);
      alpha_out = max(alpha_out, spark * twinkle * 0.70 * mote_zone);
    }
  }
  col += mote_col * mote_zone;

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(alpha_out, 0.0, 1.0));
}
