// SPDX-License-Identifier: MIT
// Study 21 — Eldritch Eye Seal (CD-21, cd2)
// Museum-grade original occult reliquary: razor-chiseled verdigris-jade armored brow,
// deeply recessed third-eye oculus, sinuous 3D depth-sorted serpentine tentacles & gnarled horns
// weaving around a delicate tarnished antique-gold astrolabe seal with 100% original thin
// calligraphic geometric sigils, dry-brush vertical etching streaks, and an unoccluded
// pitch-black vertical slit pupil biting through refractive venomous-emerald/chartreuse iris fibers.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

// Packed 3D tube segment: 12 floats (3 x vec4) per segment.
// d0 = (x0, y0, z0, r0)
// d1 = (x1, y1, z1, r1)
// d2 = (u0, u1, kind, seed)  kind: 0=tentacle, 1=horn, 2=whip_thorn
struct TubeSeg {
  d0: vec4<f32>,
  d1: vec4<f32>,
  d2: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var back_tex: texture_2d<f32>;

@group(0) @binding(1) var<storage, read> tube_segs: array<TubeSeg>;

const EYE_C: vec2<f32> = vec2<f32>(0.0, 0.112);
const R_SEAL_IN: f32 = 0.354;
const R_SEAL_MID: f32 = 0.386;
const R_SEAL_OUT: f32 = 0.418;

struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var out: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn uv_to_world(uv: vec2<f32>, res: vec2<f32>) -> vec2<f32> {
  let min_d = min(res.x, res.y);
  return vec2<f32>(uv.x - 0.5, 0.5 - uv.y) * (res / min_d);
}

fn world_to_clip(p: vec2<f32>, res: vec2<f32>) -> vec2<f32> {
  let min_d = min(res.x, res.y);
  let asp = res / min_d;
  return (p / asp) * 2.0;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_diamond(p: vec2<f32>, r: vec2<f32>) -> f32 {
  let q = abs(p) / max(r, vec2<f32>(1e-5));
  return (q.x + q.y - 1.0) * min(r.x, r.y) * 0.7071;
}

// ---------------------------------------------------------------------------
// 100% original calligraphic occult geometric sigil synthesizer.
// Zero real letters, zero copied glyphs: razor-slender asymmetrical arcane geometry
// built from tilted needles, acute barbed chevrons, split lozenges, broken arcs & nodes.
// ---------------------------------------------------------------------------
fn sigil_glyph(p_in: vec2<f32>, id: u32) -> f32 {
  let fid = f32(id);
  let h0 = bm_hash21(vec2<f32>(fid * 1.91 + 0.37, 4.73));
  let h1 = bm_hash21(vec2<f32>(fid * 3.47 + 1.13, 9.19));
  let h2 = bm_hash21(vec2<f32>(fid * 5.83 + 2.71, 2.31));
  let h3 = bm_hash21(vec2<f32>(fid * 7.61 + 0.89, 7.07));
  let h4 = bm_hash21(vec2<f32>(fid * 11.3 + 3.59, 1.71));
  let sgn = select(-1.0, 1.0, (id & 1u) == 0u);
  let arch = id % 7u;
  var p = p_in;
  // Subtle calligraphic slant variance so the band flows organically instead of a rigid grid.
  p.x += p.y * (h0 - 0.5) * 0.24;
  var d = 1e4;

  if (arch == 0u) {
    // Tall angled spear-needle + sharp offset chevron hook + floating pin dot
    d = min(d, sd_seg(p, vec2<f32>(0.05 * sgn, -0.82), vec2<f32>(-0.08 * sgn, 0.82)));
    d = min(d, sd_seg(p, vec2<f32>(-0.08 * sgn, 0.82), vec2<f32>(0.44 * sgn, 0.22)));
    d = min(d, sd_seg(p, vec2<f32>(-0.38 * sgn, -0.18), vec2<f32>(0.28 * sgn, -0.46)));
    d = min(d, max(length(p - vec2<f32>(-0.36 * sgn, 0.36)) - 0.08, 0.0));
  } else if (arch == 1u) {
    // Inverted gothic lancet fork with asymmetrical tail serif
    d = min(d, sd_seg(p, vec2<f32>(-0.46, 0.72), vec2<f32>(0.0, -0.34)));
    d = min(d, sd_seg(p, vec2<f32>(0.44, 0.62), vec2<f32>(0.0, -0.34)));
    d = min(d, sd_seg(p, vec2<f32>(0.0, -0.34), vec2<f32>(0.18 * sgn, -0.86)));
    d = min(d, sd_seg(p, vec2<f32>(-0.28, 0.22), vec2<f32>(0.52 * sgn, 0.04)));
  } else if (arch == 2u) {
    // Open crescent chalice pierced by an angled stylus
    let q = p - vec2<f32>(0.0, -0.06);
    if (q.y < 0.28 && q.x * sgn > -0.36) {
      d = min(d, abs(length(q) - 0.42));
    }
    d = min(d, sd_seg(p, vec2<f32>(-0.38 * sgn, -0.78), vec2<f32>(0.36 * sgn, 0.78)));
    d = min(d, max(length(p - vec2<f32>(0.0, 0.56)) - 0.075, 0.0));
  } else if (arch == 3u) {
    // Acute diamond eye-ward with delicate lower stem & wing tick
    d = min(d, abs(sd_diamond(p - vec2<f32>(0.0, 0.26), vec2<f32>(0.32, 0.44))));
    d = min(d, sd_seg(p, vec2<f32>(0.0, -0.18), vec2<f32>(0.0, -0.82)));
    d = min(d, sd_seg(p, vec2<f32>(-0.46 * sgn, -0.44), vec2<f32>(0.0, -0.18)));
    if (h2 > 0.4) {
      d = min(d, max(length(p - vec2<f32>(0.0, 0.26)) - 0.07, 0.0));
    }
  } else if (arch == 4u) {
    // Twin offset vertical stilts linked by a jagged Z-ligature
    d = min(d, sd_seg(p, vec2<f32>(-0.36, -0.74), vec2<f32>(-0.32, 0.68)));
    d = min(d, sd_seg(p, vec2<f32>(0.34, -0.62), vec2<f32>(0.36, 0.80)));
    d = min(d, sd_seg(p, vec2<f32>(-0.32, 0.34), vec2<f32>(0.35, -0.16)));
    d = min(d, sd_seg(p, vec2<f32>(0.35, 0.52), vec2<f32>(0.58, 0.30)));
  } else if (arch == 5u) {
    // Slender pennant glyph (flag arm + broken base wedge)
    d = min(d, sd_seg(p, vec2<f32>(-0.18 * sgn, -0.80), vec2<f32>(-0.18 * sgn, 0.80)));
    d = min(d, sd_seg(p, vec2<f32>(-0.18 * sgn, 0.72), vec2<f32>(0.48 * sgn, 0.38)));
    d = min(d, sd_seg(p, vec2<f32>(0.48 * sgn, 0.38), vec2<f32>(-0.12 * sgn, 0.08)));
    d = min(d, sd_seg(p, vec2<f32>(-0.48 * sgn, -0.34), vec2<f32>(0.32 * sgn, -0.68)));
  } else {
    // Sharp hooked sigil crook with cross-tick
    d = min(d, sd_seg(p, vec2<f32>(-0.42 * sgn, 0.72), vec2<f32>(0.38 * sgn, 0.56)));
    d = min(d, sd_seg(p, vec2<f32>(0.38 * sgn, 0.56), vec2<f32>(-0.16 * sgn, -0.80)));
    d = min(d, sd_seg(p, vec2<f32>(-0.42 * sgn, -0.02), vec2<f32>(0.32 * sgn, -0.22)));
    d = min(d, max(length(p - vec2<f32>(0.24 * sgn, -0.58)) - 0.075, 0.0));
  }

  // Occasional tiny orbital diacritic tick above or below.
  if (h3 > 0.52) {
    let dy = select(-0.88, 0.88, h4 > 0.5);
    d = min(d, max(length(p - vec2<f32>((h1 - 0.5) * 0.42, dy)) - 0.068, 0.0));
  }
  return d;
}

// ---------------------------------------------------------------------------
// Palette helpers calibrated specifically for AgX Punchy (look 1).
// Zero-low blue keeps antique gold molten brass (never champagne) & jade deep chartreuse-olive.
// ---------------------------------------------------------------------------
fn gold_metal(lit: f32, spec: f32, patina: f32) -> vec3<f32> {
  let dark_brass = vec3<f32>(0.028, 0.024, 0.002);
  let mid_brass = vec3<f32>(0.58, 0.48, 0.028);
  let bright_gold = vec3<f32>(1.65, 1.46, 0.095);
  let crest_spark = vec3<f32>(3.4, 3.05, 0.55);
  let verdigris = vec3<f32>(0.025, 0.062, 0.018);
  var c = mix(dark_brass, mid_brass, smoothstep(0.0, 0.58, lit));
  c = mix(c, bright_gold, smoothstep(0.54, 1.0, lit) * 0.82);
  c = mix(c, verdigris, patina * 0.42 * (1.0 - smoothstep(0.42, 0.88, lit)));
  return c + crest_spark * spec;
}

fn jade_chitin(lit: f32, bounce: f32, spec: f32, moss: f32) -> vec3<f32> {
  let obs = vec3<f32>(0.0005, 0.0011, 0.0004);
  let dark_verdigris = vec3<f32>(0.012, 0.028, 0.007);
  let olive_jade = vec3<f32>(0.092, 0.134, 0.020);
  let lichen_gold = vec3<f32>(0.34, 0.37, 0.034);
  var c = mix(obs, dark_verdigris, smoothstep(0.05, 0.38, lit));
  c = mix(c, olive_jade, smoothstep(0.28, 0.74, lit));
  c = mix(c, lichen_gold, moss * smoothstep(0.38, 0.92, lit) * 0.95);
  // Warm chartreuse-emerald bounce light radiating from the eye core.
  c += vec3<f32>(0.16, 0.44, 0.024) * bounce;
  // Crisp wet antique-olive specular catch.
  c += vec3<f32>(0.62, 0.70, 0.095) * spec;
  return c;
}

// ---------------------------------------------------------------------------
// Pass 1a: Pure obsidian void + razor-fine dry-brush vertical etching streaks.
// ---------------------------------------------------------------------------
@fragment
fn fs_bg(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let p = uv_to_world(in.uv, res);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let rel = p - EYE_C;
  let r_eye = length(rel);
  let px = 1.0 / min(res.x, res.y);

  // Glass-pure obsidian background.
  var col = vec3<f32>(0.00015, 0.00022, 0.00014);

  // Tight restrained deep-jade rim glow right behind the sculptural brow (no muddy outer fog!).
  let tight_halo = exp(-r_eye * r_eye * 14.5) * 0.032 * (0.93 + 0.07 * sin(t * 1.1));
  col += vec3<f32>(0.065, 0.22, 0.025) * tight_halo;

  // Dramatic tall dry-brush vertical occult ink / verdigris / gilt drip streaks.
  let x_env = exp(-p.x * p.x * 11.5);
  let xs_d = (abs(p.x) - 0.34) * 9.0;
  let x_side = exp(-xs_d * xs_d);
  let st_hi = bm_fbm4(vec2<f32>(p.x * 74.0 + 4.3, p.y * 1.55 - t * 0.008));
  let st_lo = bm_fbm4(vec2<f32>(p.x * 24.0 - 2.1, p.y * 1.05 + 7.4));
  let st_mask = smoothstep(0.52, 0.78, st_hi) * smoothstep(0.34, 0.66, st_lo);
  let y_span = smoothstep(-0.74, -0.32, p.y) * smoothstep(0.75, 0.34, p.y);
  let band_dist = smoothstep(0.24, 0.36, r_eye) * (1.0 - smoothstep(0.58, 0.75, abs(p.y)));
  let drip_col = mix(vec3<f32>(0.028, 0.068, 0.012), vec3<f32>(0.24, 0.21, 0.018), smoothstep(0.54, 0.82, st_lo));
  col += drip_col * st_mask * (x_env * 0.85 + x_side * 0.62) * y_span * (0.5 + 0.5 * band_dist) * 1.65;

  // Razor-fine ascending gilt scratch lines flanking the top spear spire!
  let crown_env = smoothstep(0.30, 0.50, p.y) * smoothstep(0.74, 0.55, p.y) * exp(-p.x * p.x * 42.0);
  let scratch = bm_fbm4(vec2<f32>(p.x * 165.0 + 1.1, p.y * 2.6));
  col += vec3<f32>(0.55, 0.48, 0.04) * smoothstep(0.64, 0.84, scratch) * crown_env;

  // Tiny scattered antique ink-fleck dust clinging vertically near the outer seal flanks.
  let fleck_cell = floor(p * 110.0);
  let fleck_h = bm_hash21(fleck_cell);
  let fleck_d = length(fract(p * 110.0) - vec2<f32>(0.5));
  let fl_d = (r_eye - 0.44) * 5.0;
  let fleck_m = step(0.985, fleck_h) * (1.0 - smoothstep(0.08, 0.34, fleck_d)) * exp(-fl_d * fl_d);
  col += vec3<f32>(0.055, 0.105, 0.022) * fleck_m;

  // Back vertical plumb needle (tucked behind brow/eyelid).
  let axis_y = smoothstep(-0.71, -0.66, p.y) * smoothstep(0.71, 0.66, p.y);
  let axis_cov = (1.0 - smoothstep(px * 0.35, px * 1.35, abs(p.x))) * axis_y;
  col = mix(col, gold_metal(0.58 + 0.20 * sin(p.y * 24.0), 0.12, 0.25) * 0.78, axis_cov * 0.72);

  return vec4<f32>(col, 0.0);
}

// ---------------------------------------------------------------------------
// 3D Sculpted Serpentine Tentacles & Gnarled Horns (4x MSAA depth-tested).
// Zero zebra stripes: longitudinal sinews + irregular gnarled plates + obsidian woodcut ink shadows!
// ---------------------------------------------------------------------------
struct TubeOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,   // x = across [-1, 1], y = along [0, 1]
  @location(1) world: vec2<f32>,
  @location(2) tang: vec2<f32>,
  @location(3) tinfo: vec4<f32>,   // u_along, rad, kind, seed
};

@vertex
fn vs_tube(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TubeOut {
  let seg = tube_segs[iid];
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);

  let kind = seg.d2.z;
  let seed = seg.d2.w;
  let u0 = seg.d2.x;
  let u1 = seg.d2.y;
  let sway_amp = select(0.010, 0.0035, kind > 0.5 && kind < 1.5);
  let ph_sp = 0.85 + fract(seed * 7.1) * 0.45;
  let sw0 = sin(t * ph_sp + u0 * 4.2 + seed * BM_TAU) * sway_amp * u0 * u0;
  let sw1 = sin(t * ph_sp + u1 * 4.2 + seed * BM_TAU) * sway_amp * u1 * u1;

  let p0 = seg.d0.xy + vec2<f32>(sw0, sw0 * 0.28);
  let p1 = seg.d1.xy + vec2<f32>(sw1, sw1 * 0.28);
  var dir = p1 - p0;
  let len = max(length(dir), 1e-5);
  dir = dir / len;
  let nrm = vec2<f32>(-dir.y, dir.x);

  var cx = -1.0;
  var cy = 0.0;
  if (vid == 1u) { cx = 1.0; cy = 0.0; }
  else if (vid == 2u) { cx = -1.0; cy = 1.0; }
  else if (vid == 3u) { cx = -1.0; cy = 1.0; }
  else if (vid == 4u) { cx = 1.0; cy = 0.0; }
  else if (vid == 5u) { cx = 1.0; cy = 1.0; }

  let r_cur = mix(seg.d0.w, seg.d1.w, cy);
  let pad_y = r_cur * 0.72;
  let w_pos = mix(p0, p1, cy) + dir * ((cy * 2.0 - 1.0) * pad_y) + nrm * (cx * r_cur * 1.22);
  let z_cur = mix(seg.d0.z, seg.d1.z, cy);

  var out: TubeOut;
  out.pos = vec4<f32>(world_to_clip(w_pos, res), clamp(z_cur, 0.01, 0.99), 1.0);
  out.local = vec2<f32>(cx * 1.22, cy);
  out.world = w_pos;
  out.tang = dir;
  out.tinfo = vec4<f32>(mix(u0, u1, cy), r_cur, kind, seed);
  return out;
}

@fragment
fn fs_tube_shadow(in: TubeOut) -> @location(0) vec4<f32> {
  let ax = abs(in.local.x);
  if (ax > 1.18) { discard; }
  let soft = exp(-ax * ax * 2.8) * 0.72 * (1.0 - smoothstep(0.68, 1.0, in.tinfo.x) * 0.35);
  return vec4<f32>(0.0, 0.0, 0.0, soft);
}

@fragment
fn fs_tube(in: TubeOut) -> @location(0) vec4<f32> {
  let ax = in.local.x;
  let edge_d = abs(ax);
  if (edge_d > 1.0) { discard; }

  let u_a = in.tinfo.x;
  let kind = in.tinfo.z;
  let seed = in.tinfo.w;

  let nz = sqrt(max(1.0 - ax * ax, 0.0));
  let tang = normalize(in.tang);
  let perp = vec2<f32>(-tang.y, tang.x);
  var n3 = normalize(vec3<f32>(perp * ax, nz));

  // Organic longitudinal sinews & warped bark/serpent scale sculpture (NO zebra bands!).
  let warp = bm_fbm4(vec2<f32>(u_a * 8.5 + seed * 11.3, ax * 2.6 + seed * 5.7));
  let sinew = sin(ax * 11.0 + warp * 5.2 + u_a * 5.0) * 0.5 + 0.5;
  let fissure = bm_voro_ridge(vec2<f32>(u_a * 14.0 + seed * 7.1, ax * 3.8 + warp * 2.2), 0.3);
  let knot = sin(u_a * 19.0 + seed * 17.0 + warp * 4.5) * 0.5 + 0.5;

  // Delicate curved serpent suction cups tucked strictly along one shadowed flank.
  let side_s = select(-1.0, 1.0, fract(seed * 4.31) > 0.5);
  let sb_d = (ax - side_s * 0.44) * 5.2;
  let s_band = exp(-sb_d * sb_d);
  let s_cell = sin(u_a * 30.0 + seed * 13.0);
  let s_cup = select(0.0, smoothstep(0.55, 0.92, s_cell) * s_band, kind < 0.5);

  // Subtle twisted keratin ridges strictly on soaring horns (low contrast, weathered bone).
  let horn_ridge = sin(u_a * 26.0 + ax * 2.4 + warp * 3.8 + seed * 9.0) * 0.5 + 0.5;
  let bump_x = (sinew - 0.5) * 0.36 + (warp - 0.5) * 0.48;
  let bump_y = (knot - 0.5) * 0.16 + select(0.0, (horn_ridge - 0.5) * 0.28, kind > 0.5 && kind < 1.5);
  n3 = normalize(n3 + vec3<f32>(perp * bump_x + tang * bump_y, 0.0));

  // Chiaroscuro occult rim lighting: crisp warm-gold upper edge + deep dark obsidian core!
  let l_key = normalize(vec3<f32>(-0.34, 0.80, 0.48));
  let l_back = normalize(vec3<f32>(0.68, 0.25, 0.68));
  let v_dir = vec3<f32>(0.0, 0.0, 1.0);
  let h_key = normalize(l_key + v_dir);

  let ndl = max(dot(n3, l_key), 0.0);
  let ndl_b = max(dot(n3, l_back), 0.0);
  let fres = pow(1.0 - max(n3.z, 0.0), 3.6);
  let spec = pow(max(dot(n3, h_key), 0.0), 28.0) * (0.35 + 0.65 * sinew);

  // Emerald bounce from central glowing eye onto inner-facing curves.
  let to_eye = EYE_C - in.world;
  let eye_dist = max(length(to_eye), 0.08);
  let eye_dir = normalize(vec3<f32>(to_eye / eye_dist, 0.28));
  let bounce = max(dot(n3, eye_dir), 0.0) * exp(-eye_dist * eye_dist * 6.2) * 0.68;

  // High-contrast graphic carving: dark obsidian valleys + crisp sunlit mossy olive ridges!
  let ink_cavity = (0.30 + 0.70 * sinew) * (1.0 - fissure * 0.58) * smoothstep(0.0, 0.28, nz);
  let lit_val = (pow(ndl, 1.24) * 1.04 + ndl_b * 0.16) * ink_cavity * mix(0.96, 0.44, smoothstep(0.68, 1.0, u_a));

  var col = jade_chitin(
    lit_val,
    bounce * smoothstep(0.05, 0.35, nz),
    spec * 0.38 * ink_cavity,
    warp * (0.45 + 0.55 * knot)
  );

  // Soaring horns carry weathered tarnished-gold ridges & lit amber crests along their upper edges!
  if (kind > 0.5 && kind < 1.5) {
    let crest = pow(ndl, 1.4) * (0.42 + 0.58 * horn_ridge) * smoothstep(0.0, 0.3, nz);
    col = mix(col, gold_metal(0.52 + 0.42 * crest, spec * 0.45, 0.42), crest * 0.76);
    col += vec3<f32>(0.75, 0.66, 0.05) * smoothstep(0.58, 0.96, u_a) * fres * 0.42;
  } else {
    // Subtle dark-rimmed sucker ring highlight.
    col += vec3<f32>(0.085, 0.15, 0.025) * s_cup * (0.18 + 0.82 * ndl);
    // Razor antique-brass catchlight grazing curves right near the golden seal ring.
    let d_ring = abs(length(in.world - EYE_C) - R_SEAL_MID);
    col += vec3<f32>(0.65, 0.56, 0.04) * exp(-d_ring * d_ring * 320.0) * fres * 0.45;
  }

  // Deep engraved woodcut ink outline framing each serpentine coil sharply against its neighbors!
  let outline = smoothstep(0.82, 0.99, edge_d);
  let dark_hatched = smoothstep(0.45, 0.08, ndl) * 0.35;
  col = mix(col, vec3<f32>(0.0003, 0.0007, 0.0003), max(outline * 0.88, dark_hatched * fissure));

  // Keep dark sculptural tentacles bloom-clean (alpha 0.0) except razor brightest horn/bounce kisses.
  let max_c = max(col.r, max(col.g, col.b));
  let bloom_a = clamp((max_c - 0.72) * 0.35, 0.0, 0.25);
  return vec4<f32>(col, bloom_a);
}

// ---------------------------------------------------------------------------
// Pass 2a: Tarnished Gold Astrolabe Seal + Razor-Chiseled Armored Hood + Eye
// ---------------------------------------------------------------------------
fn eye_aperture_half_h(x: f32, half_w: f32, blink: f32) -> f32 {
  let nx = abs(x) / max(half_w, 1e-5);
  if (nx >= 1.0) { return 0.0; }
  let arch = pow(max(1.0 - nx * nx, 0.0), 0.76) * (1.0 - 0.22 * nx * nx);
  return 0.095 * arch * blink;
}

@fragment
fn fs_mid_seal_eye(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let px = 1.0 / min(res.x, res.y);
  let p = uv_to_world(in.uv, res);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let rel = p - EYE_C;
  let r = length(rel);
  let ang = atan2(rel.y, rel.x);

  let back_s = textureSampleLevel(back_tex, samp, in.uv, 0.0);
  var col = back_s.rgb;
  var bloom_a = back_s.a;

  // Soft AO recessed shadows beneath the seal hoop and eye brow armor.
  let ring_ao = exp(-pow(abs(r - R_SEAL_MID) * 28.0, 1.8)) * 0.62;
  let hood_ao_d = length(vec2<f32>(rel.x * 1.18, (rel.y - 0.025) * 1.35));
  let hood_ao = smoothstep(0.34, 0.14, hood_ao_d) * 0.80;
  col *= (1.0 - max(ring_ao, hood_ao * 0.88));
  bloom_a *= (1.0 - hood_ao * 0.92);

  // --- Razor-Delicate Tarnished Antique-Gold Astrolabe Seal ---
  let d_in_ring = abs(r - R_SEAL_IN);
  let d_out_ring = abs(r - R_SEAL_OUT);
  let d_in_hair = abs(r - (R_SEAL_IN + 0.008));
  let d_out_hair = abs(r - (R_SEAL_OUT - 0.008));

  // Subtle recessed dark channel between inner and outer brass hoops.
  let band_cov = smoothstep(R_SEAL_IN - px, R_SEAL_IN + px, r) * (1.0 - smoothstep(R_SEAL_OUT - px, R_SEAL_OUT + px, r));
  col = mix(col, col * 0.24 + vec3<f32>(0.002, 0.004, 0.001), band_cov * 0.72);
  bloom_a = mix(bloom_a, 0.0, band_cov * 0.5);

  let l2 = normalize(vec2<f32>(-0.48, 0.88));
  let rad_dir = select(vec2<f32>(0.0, 1.0), rel / max(r, 1e-5), r > 1e-4);
  let ring_lit = 0.56 + 0.34 * dot(rad_dir, l2) + 0.14 * sin(ang * 4.0 + 0.6);
  let patina_r = bm_fbm4(vec2<f32>(ang * 9.0 + 1.4, r * 38.0));

  let w_in = 0.0025;
  let w_out = 0.0028;
  let cov_in = 1.0 - smoothstep(w_in - px * 0.75, w_in + px * 0.75, d_in_ring);
  let cov_out = 1.0 - smoothstep(w_out - px * 0.75, w_out + px * 0.75, d_out_ring);
  let cov_hair = (1.0 - smoothstep(0.0008 - px * 0.4, 0.0008 + px * 0.6, min(d_in_hair, d_out_hair))) * 0.58;
  let bevel = mix(1.0 - clamp(d_in_ring / w_in, 0.0, 1.0), 1.0 - clamp(d_out_ring / w_out, 0.0, 1.0), step(d_out_ring, d_in_ring));
  let r_spec = pow(max(dot(rad_dir, l2) * 0.5 + 0.5, 0.0), 12.0) * 0.34 * bevel;
  let r_mask = clamp(max(max(cov_in, cov_out), cov_hair), 0.0, 1.0);
  col = mix(col, gold_metal(ring_lit * (0.72 + 0.45 * bevel), r_spec, patina_r), r_mask);
  bloom_a = mix(bloom_a, clamp(0.24 + r_spec * 0.65, 0.0, 0.56), r_mask);

  // Fine counter-rotating vernier notches along outer rim lip.
  let tick_ang = ang - t * 0.015;
  let tick_line = bm_aa_box_periodic((tick_ang / BM_TAU + 0.5) * 120.0, max(px * 120.0 / (BM_TAU * max(r, 0.1)), 0.03), 0.16);
  let tick_rad = smoothstep(R_SEAL_OUT - 0.006 - px, R_SEAL_OUT - 0.005, r) * (1.0 - smoothstep(R_SEAL_OUT - 0.001, R_SEAL_OUT, r));
  col = mix(col, gold_metal(0.76, 0.06, 0.18), tick_line * tick_rad * 0.45);

  // 100% ORIGINAL slender calligraphic geometric sigil band (34 unique arcane wards, counter-rotating).
  let sig_n = 34.0;
  let sig_ang = ang + t * 0.020;
  let sig_u = ((sig_ang / BM_TAU + 0.5) * sig_n) + 340.0;
  let sig_id = u32(floor(sig_u)) % 34u;
  let sig_fx = fract(sig_u) - 0.5;
  let sig_fy = (r - R_SEAL_MID) / 0.022;
  if (abs(sig_fy) < 1.12) {
    // Organic spacing: occasional narrower/wider wards & delicate dot separators.
    let g_d = sigil_glyph(vec2<f32>(sig_fx * 2.15, sig_fy * 1.18), sig_id);
    let sw = max(0.044, px * 26.0);
    let g_cov = (1.0 - smoothstep(sw - 0.026, sw + 0.026, g_d)) * band_cov;
    let g_pulse = 0.78 + 0.22 * sin(t * 1.3 + f32(sig_id) * 0.85);
    let g_col = gold_metal(0.84 * g_pulse + 0.12 * patina_r, 0.16 * g_pulse, 0.06) * (1.05 + 0.18 * g_pulse);
    col = mix(col, g_col, g_cov);
    bloom_a = mix(bloom_a, clamp(0.36 * g_pulse, 0.0, 0.58), g_cov);
  }

  // Slender cardinal spear axis top & bottom + whisper-fine horizontal compass pins.
  let top_tip = smoothstep(0.71, 0.67, p.y) * smoothstep(EYE_C.y + R_SEAL_IN - 0.02, EYE_C.y + R_SEAL_IN + 0.02, p.y);
  let bot_tip = smoothstep(-0.71, -0.66, p.y) * smoothstep(EYE_C.y - R_SEAL_IN + 0.02, EYE_C.y - R_SEAL_IN - 0.02, p.y);
  let spear_w = mix(0.0008, 0.0032, smoothstep(0.69, 0.56, p.y)) * top_tip
              + mix(0.0007, 0.0028, smoothstep(-0.69, -0.34, p.y)) * bot_tip;
  let spear_cov = (1.0 - smoothstep(-px * 0.7, px * 0.7, abs(p.x) - spear_w)) * max(top_tip, bot_tip);
  let horiz_m = smoothstep(R_SEAL_OUT - 0.008, R_SEAL_OUT + 0.008, abs(rel.x)) * smoothstep(0.495, 0.44, abs(rel.x));
  let h_pin = (1.0 - smoothstep(0.0008 - px * 0.3, 0.0008 + px * 0.5, abs(rel.y))) * horiz_m;
  let pin_m = max(spear_cov, h_pin);
  col = mix(col, gold_metal(0.80, 0.22, 0.14), pin_m);
  bloom_a = mix(bloom_a, 0.28, pin_m * 0.65);

  // Cardinal delicate diamond clasp nodes.
  let d_n = sd_diamond(rel - vec2<f32>(0.0, R_SEAL_MID), vec2<f32>(0.012, 0.022));
  let d_s = sd_diamond(rel - vec2<f32>(0.0, -R_SEAL_MID), vec2<f32>(0.012, 0.022));
  let d_e = sd_diamond(rel - vec2<f32>(R_SEAL_MID, 0.0), vec2<f32>(0.018, 0.010));
  let d_w = sd_diamond(rel - vec2<f32>(-R_SEAL_MID, 0.0), vec2<f32>(0.018, 0.010));
  let cl_d = min(min(d_n, d_s), min(d_e, d_w));
  let cl_cov = 1.0 - smoothstep(-px, px, cl_d);
  let cl_rim = 1.0 - smoothstep(-px * 0.7, px * 0.7, abs(cl_d + 0.003) - 0.0014);
  col = mix(col, vec3<f32>(0.006, 0.016, 0.005), cl_cov);
  col = mix(col, gold_metal(0.86, 0.26, 0.10), cl_rim * cl_cov);
  bloom_a = mix(bloom_a, 0.32, cl_rim * cl_cov);

  // --- Original Lower Pendant Reliquary Geometric Ward Cluster (razor-slender brass!) ---
  for (var row = 0; row < 2; row = row + 1) {
    let ry = select(-0.460, -0.522, row == 1);
    let rw = select(0.242, 0.178, row == 1);
    let n_glyphs = select(11, 9, row == 1);
    let ly = p.y - ry;
    if (abs(ly) < 0.032) {
      let sx = abs(p.x) - rw;
      let line_d = sd_seg(vec2<f32>(abs(p.x), ly), vec2<f32>(rw - 0.004, 0.0), vec2<f32>(rw + 0.046, 0.0));
      let barb1 = sd_seg(vec2<f32>(abs(p.x), abs(ly)), vec2<f32>(rw + 0.012, 0.0), vec2<f32>(rw + 0.030, 0.013));
      let barb2 = sd_seg(vec2<f32>(abs(p.x), abs(ly)), vec2<f32>(rw + 0.026, 0.0), vec2<f32>(rw + 0.042, 0.010));
      let orb_d = abs(length(vec2<f32>(abs(p.x) - (rw - 0.008), ly)) - 0.0065);
      let deco_d = min(min(line_d, barb1), min(barb2, orb_d));
      let deco_cov = (1.0 - smoothstep(0.0009 - px * 0.3, 0.0009 + px * 0.5, deco_d)) * step(-0.016, sx);
      col = mix(col, gold_metal(0.78, 0.22, 0.10), deco_cov);
      bloom_a = mix(bloom_a, 0.28, deco_cov);

      let gx_norm = (p.x / (rw * 0.89)) * 0.5 + 0.5;
      if (gx_norm > 0.0 && gx_norm < 1.0 && abs(ly) < 0.023) {
        let cell_f = gx_norm * f32(n_glyphs);
        let cell_i = u32(floor(cell_f));
        let sym_i = min(cell_i, u32(n_glyphs - 1) - cell_i);
        let cell_x = fract(cell_f) - 0.5;
        let flip_x = select(1.0, -1.0, cell_i >= u32(n_glyphs / 2));
        let gp = vec2<f32>(cell_x * flip_x * 2.05, ly / 0.020);
        let gd = sigil_glyph(gp, sym_i * 5u + u32(row) * 13u + 3u);
        let sw = max(0.052, px * 26.0);
        let gcov = 1.0 - smoothstep(sw - 0.024, sw + 0.024, gd);
        let pulse = 0.80 + 0.20 * sin(t * 1.4 - f32(row) * 1.1 + f32(sym_i) * 0.7);
        col = mix(col, gold_metal(0.86 * pulse, 0.22 * pulse, 0.06), gcov);
        bloom_a = mix(bloom_a, 0.34 * pulse, gcov);
      }
    }
  }
  // Delicate hanging diamond finial near the bottom plumb tip.
  let d_finial = sd_diamond(p - vec2<f32>(0.0, -0.596), vec2<f32>(0.009, 0.017));
  let d_top_node = sd_diamond(p - vec2<f32>(0.0, 0.602), vec2<f32>(0.0075, 0.014));
  let fin_d = min(d_finial, d_top_node);
  let f_cov = 1.0 - smoothstep(-px, px, fin_d);
  let f_rim = 1.0 - smoothstep(-px * 0.7, px * 0.7, abs(fin_d + 0.0022) - 0.0011);
  col = mix(col, vec3<f32>(0.006, 0.018, 0.005), f_cov);
  col = mix(col, gold_metal(0.88, 0.28, 0.08), f_rim * f_cov);
  bloom_a = mix(bloom_a, 0.38, f_rim * f_cov);

  // =========================================================================
  // SCULPTURAL CHISELED ARMORED EYELID HOOD + RECESSED THIRD-EYE OCULUS
  // Crisp lateral curved stone-jade plates + deep obsidian woodcut fissure grooves!
  // =========================================================================
  let blink_cyc = fract(t * 0.16);
  let blink = 1.0 - 0.88 * pow(smoothstep(0.86, 0.93, blink_cyc) * (1.0 - smoothstep(0.93, 0.995, blink_cyc)), 1.6);
  let eye_hw = 0.172;
  let ap_h = eye_aperture_half_h(rel.x, eye_hw, blink);
  let in_eye_x = abs(rel.x) < eye_hw;
  let eye_open_d = select(length(vec2<f32>(abs(rel.x) - eye_hw, rel.y)), abs(rel.y) - ap_h, in_eye_x);

  // Broader sculptural crest with organic ogee hood shoulders (less sharp pyramid!).
  let cp_a = rel.x * 3.8;
  let cp_b = rel.x * 9.5;
  let crest_peak = 0.210 * exp(-cp_a * cp_a) + 0.032 * exp(-cp_b * cp_b);
  let bw_d = (rel.y + 0.02) * 5.2;
  let brow_w = 0.292 + 0.048 * exp(-bw_d * bw_d);
  let brow_y_hi = 0.132 + crest_peak - 0.115 * pow(max(abs(rel.x) / brow_w, 0.0), 1.45);
  let bl_d = rel.x * 4.0;
  let brow_y_lo = -0.148 - 0.038 * exp(-bl_d * bl_d) + 0.075 * pow(max(abs(rel.x) / brow_w, 0.0), 1.55);
  let shell_d = max(
    abs(rel.x) - brow_w * (1.0 - 0.11 * smoothstep(0.08, 0.34, rel.y)),
    max(rel.y - brow_y_hi, brow_y_lo - rel.y)
  );
  let fbm_edge = bm_fbm4(vec2<f32>(rel.x * 18.0 + 1.3, rel.y * 12.0 - 2.1)) - 0.5;
  let ridge_edge = bm_voro_ridge(rel * 13.0 + vec2<f32>(4.2, 1.7), 0.2);
  let shell_org = shell_d + fbm_edge * 0.026 - ridge_edge * 0.014;
  let shell_cov = 1.0 - smoothstep(-px * 1.2, px * 1.2, shell_org);

  if (shell_cov > 0.001) {
    // Directional lateral chiseled reptilian-stone armor plates wrapping around the eye arch!
    let arch_coord = eye_open_d * 112.0 + sin(rel.x * 24.0) * 1.6 + fbm_edge * 3.8;
    let plate_wave = abs(sin(arch_coord * 0.5));
    let plate_crest = pow(plate_wave, 0.55);
    let plate_groove = 1.0 - smoothstep(0.0, 0.22, plate_wave);

    // Sharp engraved lateral fissure seams splitting upper brow into chiseled strata.
    let crack_v = bm_voro_ridge(vec2<f32>(rel.x * 22.0, rel.y * 32.0) + vec2<f32>(0.8, 2.1), 0.1);
    let strata_n = bm_fbm4(vec2<f32>(rel.x * 26.0 + 5.1, rel.y * 56.0 + fbm_edge * 3.2));
    let lr_d = (eye_open_d - 0.016) * 44.0;
    let lip_rim = exp(-lr_d * lr_d);

    // Directional finite-difference normal along lateral carved plates (crisp chiseled facets!).
    let eps = 0.003;
    let s_dx = (bm_fbm4(vec2<f32>((rel.x + eps) * 26.0 + 5.1, rel.y * 56.0))
              - bm_fbm4(vec2<f32>((rel.x - eps) * 26.0 + 5.1, rel.y * 56.0))) * 1.6;
    let s_dy = (bm_fbm4(vec2<f32>(rel.x * 26.0 + 5.1, (rel.y + eps) * 56.0))
              - bm_fbm4(vec2<f32>(rel.x * 26.0 + 5.1, (rel.y - eps) * 56.0))) * 2.2;
    let arch_dir = normalize(vec2<f32>(rel.x * 0.72, (rel.y - 0.005) * 1.9) + vec2<f32>(0.0, 1e-4));
    let plate_slope = cos(arch_coord) * 0.52;
    let dome_slope = vec2<f32>(rel.x * 1.3, (rel.y - 0.015) * 2.8) * exp(-max(eye_open_d, 0.0) * 7.5);
    let n_hood = normalize(vec3<f32>(dome_slope + arch_dir * plate_slope - vec2<f32>(s_dx, s_dy), 0.68));

    let l_top = normalize(vec3<f32>(-0.22, 0.86, 0.45));
    let l_eye = normalize(vec3<f32>(-rel.x * 1.8, -rel.y * 2.6, 0.22));
    let ndl_h = max(dot(n_hood, l_top), 0.0);
    let h_vec = normalize(l_top + vec3<f32>(0.0, 0.0, 1.0));
    let spec_h = pow(max(dot(n_hood, h_vec), 0.0), 26.0) * plate_crest;

    // Dramatic woodcut shading: crisp dark obsidian plate grooves + luminous mossy-gold brow crests!
    let ink_groove = clamp(plate_groove * 0.85 + crack_v * 0.62, 0.0, 1.0);
    let socket_lip_ao = smoothstep(0.0, 0.010, max(eye_open_d, 0.0));
    let inner_bounce = exp(-max(eye_open_d, 0.0) * 28.0) * (0.45 + 0.55 * max(dot(n_hood, l_eye), 0.0));
    let apex_lift = smoothstep(-0.04, 0.26, rel.y) * 0.62;
    let sr_d = (eye_open_d - 0.048) * 32.0;
    let socket_ring_ao = 1.0 - 0.38 * exp(-sr_d * sr_d);
    let brow_lit = (pow(ndl_h, 1.18) * (0.92 + apex_lift) + lip_rim * 0.52) * (1.0 - ink_groove * 0.80) * socket_lip_ao * socket_ring_ao;

    var hood_col = jade_chitin(brow_lit, inner_bounce * 1.05, spec_h * 0.34, strata_n * plate_crest * smoothstep(-0.04, 0.24, rel.y));

    // Dark obsidian hatching linework separating armored scales (gives unmistakable woodcut engraving bite!).
    hood_col = mix(hood_col, vec3<f32>(0.0004, 0.0009, 0.0003), ink_groove * 0.72);

    // Subtle weathered antique-gold etched socket bevel (broken organically by fissures, not flat CAD plastic).
    let bez_d = abs(eye_open_d - 0.006);
    let bez_cov = (1.0 - smoothstep(0.0022 - px * 0.7, 0.0022 + px * 0.7, bez_d)) * (1.0 - crack_v * 0.45);
    let bez_col = gold_metal(0.55 + 0.48 * ndl_h + inner_bounce * 0.25, spec_h * 0.48, 0.40);
    hood_col = mix(hood_col, bez_col, bez_cov * 0.84);

    // Crisp outer silhouette ink frame anchoring the brow over back coils.
    let out_ink = smoothstep(-0.024, 0.0, shell_org);
    hood_col = mix(hood_col, vec3<f32>(0.0003, 0.0006, 0.0003), out_ink * 0.82);

    // --- Recessed Third-Eye Diamond Oculus nestled into carved apex brow ---
    let oc_c = vec2<f32>(0.0, 0.205);
    let oc_p = rel - oc_c;
    let oc_socket = sd_diamond(oc_p, vec2<f32>(0.028, 0.042));
    let oc_bevel_d = sd_diamond(oc_p, vec2<f32>(0.020, 0.032));
    let oc_inner = sd_diamond(oc_p, vec2<f32>(0.011, 0.021));
    let oc_s_cov = 1.0 - smoothstep(-px, px, oc_socket);
    let oc_b_cov = 1.0 - smoothstep(-px, px, oc_bevel_d);
    let oc_i_cov = 1.0 - smoothstep(-px, px, oc_inner);
    if (oc_s_cov > 0.001) {
      hood_col = mix(hood_col, vec3<f32>(0.0005, 0.001, 0.0004), oc_s_cov * 0.88);
      let oc_gold = gold_metal(0.58 + 0.42 * (oc_p.y / 0.032), 0.34, 0.34);
      hood_col = mix(hood_col, oc_gold, oc_b_cov);
      let oc_slit = 1.0 - smoothstep(0.0016 - px * 0.4, 0.0016 + px * 0.4, abs(oc_p.x));
      let oc_glow = exp(-length(oc_p * vec2<f32>(2.1, 1.1)) * 88.0);
      let oc_col = mix(vec3<f32>(0.012, 0.058, 0.006), vec3<f32>(1.65, 1.95, 0.08), oc_glow) * (1.0 - oc_slit * 0.995);
      hood_col = mix(hood_col, oc_col, oc_i_cov);
    }

    col = mix(col, hood_col, shell_cov);
    let oc_bloom = select(0.0, clamp(exp(-length(oc_p) * 58.0) * 0.65 * (1.0 - (1.0 - smoothstep(0.0018, 0.0028, abs(oc_p.x)))), 0.0, 0.72), oc_i_cov > 0.2);
    let hood_bloom = max(oc_bloom, bez_cov * 0.14);
    bloom_a = mix(bloom_a, hood_bloom, shell_cov);
  }

  // =========================================================================
  // THE HYPNOTIC SERPENTINE EYE: unoccluded razor-black vertical slit pupil
  // biting through saturated antique chartreuse-emerald radiating fibers!
  // =========================================================================
  let eye_cov = 1.0 - smoothstep(-px * 1.1, px * 1.1, eye_open_d);
  if (eye_cov > 0.001) {
    // Subtle living serpent gaze tracking (dead-center at t = 0!).
    let gaze = vec2<f32>(
      sin(t * 0.42) * 0.019 + sin(t * 1.73) * 0.002,
      sin(t * 0.31) * 0.007
    );

    let r_corn = 0.205;
    let cp = rel - gaze * 0.35;
    let r2_c = min(dot(cp, cp), r_corn * r_corn - 1e-5);
    let z_c = sqrt(r_corn * r_corn - r2_c);
    let n_corn = normalize(vec3<f32>(cp.x, cp.y, z_c));
    let refr = refract(vec3<f32>(0.0, 0.0, -1.0), n_corn, 1.0 / 1.38);

    let iris_p = (rel - gaze) + refr.xy * 0.036;
    let ir_r = length(iris_p * vec2<f32>(0.88, 1.05));
    let ir_a = atan2(iris_p.y, iris_p.x);
    let ir_norm = ir_r / 0.130;

    // Breathing vertical slit pupil (wider & bolder obsidian dagger silhouette!).
    let pupil_pulse = 1.0 + 0.14 * sin(t * 1.15) + 0.06 * sin(t * 2.5 + 0.8);
    let p_half_h = 0.088 * blink;
    let p_ny = abs(iris_p.y) / max(p_half_h, 1e-4);
    let p_half_w = 0.0245 * pupil_pulse * pow(max(1.0 - min(p_ny, 1.0) * min(p_ny, 1.0), 0.0), 0.56);
    let slit_d = select(length(vec2<f32>(iris_p.x, abs(iris_p.y) - p_half_h)), abs(iris_p.x) - p_half_w, p_ny < 1.0);

    // High-contrast razor radiating iris collagen fibers + jagged dark crypt striations!
    let sw1 = bm_fbm4(vec2<f32>(ir_a * 5.0 + 1.2, ir_norm * 6.5 - 0.6));
    let f_hi = sin(ir_a * 72.0 + sw1 * 5.8) * 0.5 + 0.5;
    let f_mid = sin(ir_a * 144.0 - sw1 * 8.0 + ir_norm * 10.0) * 0.5 + 0.5;
    let f_warp = bm_fbm4(vec2<f32>(sin(ir_a) * 18.0 + ir_norm * 3.0, cos(ir_a) * 18.0 + ir_norm * 3.0));
    let fibers = pow(f_hi * 0.56 + f_mid * 0.44, 1.65) * (0.32 + 1.15 * f_warp);

    // Electric sulphur-gold lightning fractures radiating across the emerald stroma.
    let bolt_ang = ir_a * 11.0 + bm_fbm4(vec2<f32>(ir_a * 7.0, ir_norm * 12.0)) * 3.4;
    let bolt_vein = pow(1.0 - abs(sin(bolt_ang)), 14.0) * exp(-max(ir_norm - 0.14, 0.0) * 2.8);
    let voro_crypt = bm_voro_ridge(iris_p * 42.0 + vec2<f32>(1.1, -2.3), t * 0.10);

    // Saturated venomous chartreuse-emerald palette (ultra-low blue avoids AgX milky pastel wash!).
    let inner_fire = exp(-ir_norm * ir_norm * 2.15);
    let collarette = exp(-pow(max(slit_d, 0.0) * 42.0, 1.35));
    let limbus_dark = smoothstep(0.56, 1.02, ir_norm);

    let c_deep_jade = vec3<f32>(0.008, 0.034, 0.003);
    let c_venom = vec3<f32>(0.18, 0.72, 0.018);
    let c_chartreuse = vec3<f32>(1.08, 1.56, 0.036);
    let c_sulphur = vec3<f32>(2.55, 2.75, 0.085);

    // Subtle fiery collarette starburst speckles clinging right around the slit edge!
    let speck_r = smoothstep(0.012, 0.048, max(slit_d, 0.0)) * smoothstep(0.115, 0.045, max(slit_d, 0.0));
    let speck_n = bm_hash21(floor(vec2<f32>(ir_a * 48.0, ir_norm * 54.0)));
    let specks = step(0.91, speck_n) * speck_r * (0.6 + 0.4 * sin(t * 2.1 + speck_n * 28.0));

    var eye_col = mix(c_deep_jade, c_venom, smoothstep(1.02, 0.30, ir_norm));
    eye_col = mix(eye_col, c_chartreuse, clamp(fibers * (0.38 + 0.98 * inner_fire), 0.0, 1.0));
    eye_col += c_sulphur * (collarette * 0.58 + bolt_vein * 0.85 + specks * 0.95);
    // Crisp dark ink-crypt texture carving luminous strands apart.
    eye_col *= (1.0 - voro_crypt * 0.52 * smoothstep(0.14, 0.76, ir_norm));
    eye_col *= (0.48 + 0.52 * smoothstep(0.12, 0.85, f_hi * 0.6 + f_warp * 0.4));
    eye_col *= (1.0 - limbus_dark * 0.92);

    // Deep obsidian sclera tucked cleanly in the outer pinched canthi.
    let sclera_m = smoothstep(0.88, 1.08, ir_norm);
    let sclera_col = vec3<f32>(0.004, 0.014, 0.003);
    eye_col = mix(eye_col, sclera_col, sclera_m);

    // Brooding upper-eyelid cast shadow (dramatic hooded menace!).
    let lid_top_d = max(ap_h - rel.y, 0.0);
    let lid_bot_d = max(ap_h + rel.y, 0.0);
    let upper_sh = smoothstep(0.0, 0.048, lid_top_d);
    let lower_sh = smoothstep(0.0, 0.018, lid_bot_d);
    let corner_sh = smoothstep(0.0, 0.052, eye_hw - abs(rel.x));
    eye_col *= (0.14 + 0.86 * upper_sh) * (0.50 + 0.50 * lower_sh) * (0.14 + 0.86 * corner_sh);

    // Wet cornea Fresnel edge + delicate curved window glint TUCKED OFF-CENTER (NEVER crossing the black pupil!).
    let fres_c = pow(1.0 - max(n_corn.z, 0.0), 4.0);
    eye_col += vec3<f32>(0.18, 0.36, 0.05) * fres_c * 0.55;

    // Crisp curved arched wet cornea reflection tucked cleanly off-center (zero wash over the black pupil!).
    let arc_p = rel - vec2<f32>(-0.042, 0.012) - gaze * 0.25;
    let arc_r = length(arc_p);
    let arc_a = atan2(arc_p.y, arc_p.x);
    let arc_band = exp(-pow(abs(arc_r - 0.068) * 185.0, 2.2));
    let arc_span = smoothstep(2.05, 2.38, arc_a) * smoothstep(3.02, 2.68, arc_a);
    let glint1 = arc_band * arc_span * 2.4;
    let glint2 = exp(-pow(length(rel - vec2<f32>(0.072, -0.024)) * 102.0, 2.4)) * 1.4;
    let men_d = lid_bot_d * 215.0;
    let meniscus = exp(-men_d * men_d) * smoothstep(0.032, 0.14, eye_hw - abs(rel.x)) * 0.72;
    eye_col += vec3<f32>(2.6, 3.0, 0.92) * (glint1 + glint2) + vec3<f32>(1.15, 1.55, 0.14) * meniscus;

    // RAZOR ABYSSAL VERTICAL SLIT PUPIL applied LAST so NOTHING washes it out!
    let pupil_cov = 1.0 - smoothstep(-px * 0.9, px * 0.9, slit_d);
    let rim_fire = exp(-pow(max(slit_d, 0.0) * 195.0, 1.5)) * (1.0 - pupil_cov);
    eye_col += vec3<f32>(2.9, 3.3, 0.22) * rim_fire * 0.72 * (0.25 + 0.75 * upper_sh);
    eye_col = mix(eye_col, vec3<f32>(0.00005, 0.00008, 0.00004), pupil_cov);

    // Selective bloom: strictly tight around iris fibers & pupil rim fire, ZERO bloom inside the black pupil!
    let pupil_guard = 1.0 - smoothstep(-0.004, 0.008, slit_d);
    let eye_bloom = clamp((collarette * 0.68 + inner_fire * fibers * 0.42 + bolt_vein * 0.55 + rim_fire * 0.65 + glint1 * 0.35) * (1.0 - pupil_guard), 0.0, 0.88);
    col = mix(col, eye_col, eye_cov);
    bloom_a = mix(bloom_a, eye_bloom, eye_cov);
  }

  return vec4<f32>(col, bloom_a);
}

// ---------------------------------------------------------------------------
// Pass 2c: Ultra-fine drifting antique-gold & emerald dust spores (0.8-1.7 px!).
// ---------------------------------------------------------------------------
struct SporeOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) col: vec3<f32>,
  @location(2) alpha: f32,
};

@vertex
fn vs_spore(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SporeOut {
  let fi = f32(iid);
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let t = u.u0.x * max(u.u1.x, 0.0);

  let h0 = bm_hash21(vec2<f32>(fi * 1.37 + 0.1, 3.71));
  let h1 = bm_hash21(vec2<f32>(fi * 2.91 + 0.7, 8.13));
  let h2 = bm_hash21(vec2<f32>(fi * 5.03 + 1.3, 1.97));
  let h3 = bm_hash21(vec2<f32>(fi * 7.67 + 2.1, 5.43));

  let ang0 = h0 * BM_TAU + t * (0.04 + h1 * 0.055) * select(-1.0, 1.0, h2 > 0.5);
  let rad = mix(0.28, 0.62, pow(h1, 0.76));
  let drift_y = fract(h3 + t * (0.012 + h0 * 0.015)) - 0.5;
  var ctr = EYE_C + vec2<f32>(cos(ang0) * rad * 0.88, sin(ang0) * rad * 1.18 + drift_y * 0.16);
  ctr.x += sin(t * 0.65 + fi) * 0.009;

  var q = vec2<f32>(-1.0, -1.0);
  if (vid == 1u) { q = vec2<f32>(1.0, -1.0); }
  else if (vid == 2u) { q = vec2<f32>(-1.0, 1.0); }
  else if (vid == 3u) { q = vec2<f32>(-1.0, 1.0); }
  else if (vid == 4u) { q = vec2<f32>(1.0, -1.0); }
  else if (vid == 5u) { q = vec2<f32>(1.0, 1.0); }

  let px = 1.0 / min(res.x, res.y);
  let sz = px * mix(0.75, 1.75, h2 * h2);
  let twinkle = pow(sin(t * (1.2 + h3 * 2.0) + fi * 2.7) * 0.5 + 0.5, 2.4);
  let is_gold = h3 > 0.52;
  let tint = select(vec3<f32>(0.24, 1.05, 0.04), vec3<f32>(1.65, 1.42, 0.08), is_gold);
  let fade_edge = smoothstep(0.72, 0.52, abs(ctr.y)) * smoothstep(0.49, 0.36, abs(ctr.x));

  var out: SporeOut;
  out.pos = vec4<f32>(world_to_clip(ctr + q * sz, res), 0.02, 1.0);
  out.local = q;
  out.col = tint * (0.35 + 1.05 * twinkle) * fade_edge;
  out.alpha = 0.42 * twinkle * fade_edge;
  return out;
}

@fragment
fn fs_spore(in: SporeOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let fall = exp(-r2 * 5.2);
  return vec4<f32>(in.col * fall, in.alpha * fall);
}
