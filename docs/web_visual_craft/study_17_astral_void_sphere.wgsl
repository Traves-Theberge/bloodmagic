// SPDX-License-Identifier: MIT
// Study 17 — Astral Void Sphere (Gothic Occult Singularity)
// Multi-pass WebGPU HDR: swirling smoky galactic nebula + rotated jittered starfield ->
// back shards & back bolts -> back wispy soot plumes ->
// 3D shattered obsidian basalt sphere with cold lunar crest, deep hollow core & central rupture ->
// razor-thin branching fractal lightning trees ->
// seamless curl-warped ink-black occult smoke veil (bloom-occluding!) ->
// foreground tumbling basalt shards + crisp astral motes & rare blood-violet sparks.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct SegBuf {
  items: array<vec4<f32>>, // 3 vec4 per seg: (p0.xyz, w0), (p1.xyz, w1), (lvl, seed, kind, arc_t)
};

struct ShardBuf {
  items: array<vec4<f32>>, // 2 vec4 per shard: (orbit_r, ang0, speed, incl), (size, tilt, seed, phase)
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> segs: SegBuf;
@group(0) @binding(2) var<storage, read> shards: ShardBuf;

const S_RADIUS: f32 = 0.320;
const NEXUS_OFF: vec2<f32> = vec2<f32>(0.010, 0.016);

struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct BoltOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) seg_data: vec4<f32>, // intensity, arc_t, kind, seed
  @location(2) seg_len_ratio: f32,
};

struct ShardOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) info: vec4<f32>, // seed, depth_z, size, rot
  @location(2) world_p: vec2<f32>,
};

struct SparkOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) info: vec4<f32>, // hue_pick, bright, size_px, phase
};

fn rot_y(v: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

fn rot_x(v: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
}

fn rot_z(v: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn uv_to_p(uv: vec2<f32>) -> vec2<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  return (uv - vec2<f32>(0.5)) * (res / min_d);
}

fn p_to_ndc(p: vec2<f32>) -> vec2<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  return vec2<f32>(p.x * (min_d / res.x) * 2.0, -p.y * (min_d / res.y) * 2.0);
}

fn s_time() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn px_size() -> f32 {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return 1.0 / min(res.x, res.y);
}

fn hash31(p_in: vec3<f32>) -> f32 {
  var p = fract(p_in * 0.1031);
  p = p + dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

fn hash22_robust(p_in: vec2<f32>) -> vec2<f32> {
  var p3 = fract(vec3<f32>(p_in.x, p_in.y, p_in.x) * vec3<f32>(0.1031, 0.1030, 0.0973));
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

fn vnoise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, sm.x), mix(n010, n110, sm.x), sm.y),
    mix(mix(n001, n101, sm.x), mix(n011, n111, sm.x), sm.y),
    sm.z
  );
}

fn fbm3(p_in: vec3<f32>, octaves: i32) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  for (var i = 0; i < 5; i = i + 1) {
    if (i >= octaves) { break; }
    acc = acc + amp * vnoise3(p);
    p = vec3<f32>(
      0.80 * p.x + 0.60 * p.z,
      0.92 * p.y - 0.39 * p.x,
      -0.60 * p.x + 0.80 * p.z
    ) * 2.09 + vec3<f32>(11.3, 7.1, 17.9);
    amp = amp * 0.5;
  }
  return acc;
}

fn ridged3(p_in: vec3<f32>, octaves: i32) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.52;
  var norm = 0.0;
  for (var i = 0; i < 4; i = i + 1) {
    if (i >= octaves) { break; }
    let r = 1.0 - abs(vnoise3(p) * 2.0 - 1.0);
    acc = acc + amp * r * r;
    norm = norm + amp;
    p = vec3<f32>(
      0.78 * p.x - 0.62 * p.y,
      0.62 * p.x + 0.78 * p.y,
      p.z * 1.04
    ) * 2.15 + vec3<f32>(5.7, 13.1, 9.4);
    amp = amp * 0.48;
  }
  return acc / max(norm, 1e-4);
}

fn voro3_edge(p: vec3<f32>) -> vec2<f32> {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  for (var dz = -1; dz <= 1; dz = dz + 1) {
    for (var dy = -1; dy <= 1; dy = dy + 1) {
      for (var dx = -1; dx <= 1; dx = dx + 1) {
        let g = vec3<f32>(f32(dx), f32(dy), f32(dz));
        let cell = i + g;
        let o = vec3<f32>(
          hash31(cell + vec3<f32>(1.1, 2.3, 3.7)),
          hash31(cell + vec3<f32>(5.9, 1.7, 8.3)),
          hash31(cell + vec3<f32>(9.1, 4.3, 2.9))
        ) * 0.80 + vec3<f32>(0.10);
        let d = length(g + o - f);
        if (d < f1) { f2 = f1; f1 = d; }
        else if (d < f2) { f2 = d; }
      }
    }
  }
  return vec2<f32>(f1, f2 - f1);
}

fn sphere_rot_vec(v: vec3<f32>, t: f32) -> vec3<f32> {
  return rot_x(rot_y(v, t * 0.12), 0.10 + sin(t * 0.35) * 0.035);
}

fn quad_corner(vid: u32) -> vec2<f32> {
  let c = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 0.0),
    vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 0.0),
    vec2<f32>(1.0, 1.0)
  );
  return c[vid];
}

// =========================================================================
// PASS 1: Smoky Galactic Ash-Plum Nebula & Zero-Grid Jittered Starfield
// =========================================================================

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var out: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@vertex
fn vs_sphere_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var out: QuadOut;
  let c = quad_corner(vid) * 2.0 - vec2<f32>(1.0);
  let p = c * (S_RADIUS * 1.48);
  out.pos = vec4<f32>(p_to_ndc(p), 0.0, 1.0);
  out.uv = p;
  return out;
}

fn star_layer_rot(p_in: vec2<f32>, scale: f32, angle: f32, seed_off: vec2<f32>, t: f32, density: f32, size_scale: f32) -> vec4<f32> {
  let g = rot2(p_in, angle) * scale;
  let cell = floor(g);
  let f = fract(g);
  let rnd = hash22_robust(cell + seed_off);
  let rnd2 = hash22_robust(cell * 1.73 + seed_off.yx + vec2<f32>(19.4, -7.2));
  if (rnd.x < 1.0 - density) { return vec4<f32>(0.0); }
  let center = vec2<f32>(0.16) + rnd2 * 0.68;
  let d = length(f - center);
  let rad = mix(0.025, 0.095, rnd.y * rnd.y) * size_scale;
  let twinkle = 0.78 + 0.22 * sin(t * (1.5 + rnd.y * 3.1) + rnd.x * 57.0);
  let core = exp(-(d * d) / max(rad * rad * 0.16, 1e-5)) * twinkle;
  let halo = exp(-d / max(rad * 0.95, 1e-4)) * 0.14 * twinkle;
  let lum = (0.28 + 2.35 * pow(rnd.y, 3.6)) * (core + halo);
  var col = mix(vec3<f32>(0.82, 0.80, 1.06), vec3<f32>(1.18, 1.14, 1.24), rnd2.x);
  if (rnd2.y > 0.88) {
    col = vec3<f32>(1.24, 0.86, 0.90);
  } else if (rnd2.y < 0.18) {
    col = vec3<f32>(0.72, 0.84, 1.24);
  }
  let bloom_w = smoothstep(1.05, 2.15, lum) * 0.36;
  return vec4<f32>(col * lum, bloom_w);
}

@fragment
fn fs_void_bg(in: QuadOut) -> @location(0) vec4<f32> {
  let p = uv_to_p(in.uv);
  let t = s_time();
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Diagonal smoky cosmic nebula clouds echoing reference galactic dust framing.
  let diag = p.x * 0.62 + p.y * 0.78;
  let band = exp(-diag * diag * 7.5);
  let lobe_bl = exp(-dot(p - vec2<f32>(-0.33, 0.25), p - vec2<f32>(-0.33, 0.25)) * 7.2);
  let lobe_br = exp(-dot(p - vec2<f32>(0.34, 0.24), p - vec2<f32>(0.34, 0.24)) * 8.4);
  let lobe_tr = exp(-dot(p - vec2<f32>(0.35, -0.24), p - vec2<f32>(0.35, -0.24)) * 9.5);
  let lobe_tl = exp(-dot(p - vec2<f32>(-0.32, -0.23), p - vec2<f32>(-0.32, -0.23)) * 11.0);

  let np0 = p * 3.4 + vec2<f32>(t * 0.009, -t * 0.006);
  let w1 = vec2<f32>(bm_fbm4(np0 + vec2<f32>(2.7, 1.3)), bm_fbm4(np0 + vec2<f32>(-3.1, 4.9)));
  let w2 = vec2<f32>(bm_fbm4(np0 * 1.9 + w1 * 1.45), bm_fbm4(np0 * 1.9 - w1 * 1.35 + vec2<f32>(4.1, 2.2)));
  let n_cloud = bm_fbm4(p * 4.2 + w2 * 1.55 - vec2<f32>(t * 0.007, t * 0.005));
  let n_fine = bm_fbm4(p * 9.6 - w1 * 1.25 + vec2<f32>(t * 0.011, 0.0));
  let n_micro = bm_fbm4(p * 22.0 + w2 * 0.9);
  let cloud_d = pow(clamp(n_cloud * 0.56 + n_fine * 0.34 + n_micro * 0.16, 0.0, 1.0), 2.15);

  // Smooth corner vignette keeping extreme corners glass-pure obsidian black.
  let vig = smoothstep(0.84, 0.24, r);
  let neb_env = (0.10 + 0.62 * band + 0.72 * lobe_bl + 0.64 * lobe_br + 0.44 * lobe_tr + 0.34 * lobe_tl) * vig;

  // Painterly cold ash-charcoal, dusty silver-mauve & twilight smoky plum with rich turbulent galaxy contrast.
  let dark_void = vec3<f32>(0.0003, 0.00025, 0.0006);
  let ash_grey = vec3<f32>(0.118, 0.114, 0.132);
  let smoky_mauve = vec3<f32>(0.148, 0.112, 0.175);
  let dusk_violet = vec3<f32>(0.185, 0.078, 0.315);
  let dusty_rose = vec3<f32>(0.165, 0.105, 0.148);

  let hue_n = bm_fbm4(p * 2.6 + vec2<f32>(6.4, -3.1));
  var neb_col = mix(ash_grey, smoky_mauve, smoothstep(0.28, 0.72, hue_n));
  neb_col = mix(neb_col, dusty_rose, smoothstep(0.48, 0.84, n_fine) * (lobe_br + lobe_tr) * 0.65);
  neb_col = mix(neb_col, dusk_violet, smoothstep(0.48, 0.90, exp(-max(r - S_RADIUS, 0.0) * 5.6)) * 0.78);

  var col = dark_void + neb_col * pow(clamp(cloud_d, 0.0, 1.0), 1.08) * neb_env * 2.28;

  // Tight asymmetric radiant amethyst aura flares tucked right behind the horizon limb!
  let halo_env = exp(-pow(max(r - S_RADIUS * 0.95, 0.0) * 6.0, 1.25)) * smoothstep(S_RADIUS * 0.78, S_RADIUS * 0.99, r);
  let aura_t = bm_fbm4(vec2<f32>(cos(ang) * 3.8, sin(ang) * 3.8) + p * 6.8 + w1 * 1.05 - vec2<f32>(t * 0.05, 0.0));
  let ray_burst = pow(0.5 + 0.5 * sin(ang * 7.0 + aura_t * 4.5 - t * 0.25), 3.0);
  let pocket = pow(clamp(aura_t * 0.72 + ray_burst * 0.42, 0.0, 1.0), 1.75);
  col = col + mix(dusk_violet, vec3<f32>(0.62, 0.22, 1.18), pocket) * halo_env * (0.16 + 0.96 * pocket) * 0.76;

  // Cavernous ink-black dust rifts carving dramatic sculptural depth across the nebula!
  let rift = smoothstep(0.40, 0.72, bm_fbm4(p * 5.2 - w2 * 1.45 + vec2<f32>(8.7, -4.1)));
  col = col * mix(1.0, 0.11, rift * smoothstep(S_RADIUS * 1.02, S_RADIUS * 1.38, r));

  // Four rotated, fully jittered zero-grid cosmic starfield layers!
  let s_lg = star_layer_rot(p + vec2<f32>(t * 0.0005, 0.0), 24.0, 0.21, vec2<f32>(11.3, 4.7), t, 0.16 + 0.20 * vig, 1.0);
  let s_md = star_layer_rot(p + vec2<f32>(-t * 0.0007, t * 0.0006), 54.0, 0.79, vec2<f32>(29.1, 13.5), t, 0.24 + 0.42 * neb_env, 1.05);
  let s_hi = star_layer_rot(p + vec2<f32>(t * 0.0010, -t * 0.0005), 98.0, 1.33, vec2<f32>(47.8, 3.2), t, 0.28 + 0.56 * neb_env, 1.15);
  let s_dt = star_layer_rot(p + vec2<f32>(-t * 0.0004, -t * 0.0004), 162.0, 2.07, vec2<f32>(73.4, 21.9), t, 0.22 + 0.68 * cloud_d * neb_env, 1.4);

  let star_vis = smoothstep(S_RADIUS * 0.90, S_RADIUS * 1.06, r) * mix(1.0, 0.24, rift * 0.72);
  col = col + (s_lg.rgb * 0.72 + s_md.rgb * 0.44 + s_hi.rgb * 0.34 + s_dt.rgb * 0.28) * star_vis;

  let bloom_a = clamp((s_lg.a * 0.42 + s_md.a * 0.20) * star_vis + halo_env * pocket * 0.22, 0.0, 0.58);
  return vec4<f32>(col, bloom_a);
}

// =========================================================================
// PASS 2: 3D Shattered Obsidian Void Sphere (craggy basalt, NO brain worms!)
// =========================================================================

fn sphere_relief(n_loc: vec3<f32>, t: f32) -> vec4<f32> {
  // Multi-scale crisp shattered volcanic basalt crust (ZERO flat camo plateaus!).
  let warp = vec3<f32>(
    fbm3(n_loc * 2.8 + vec3<f32>(2.1, -1.3, 0.7), 2),
    fbm3(n_loc * 2.8 + vec3<f32>(-1.7, 3.4, 2.2), 2),
    fbm3(n_loc * 2.8 + vec3<f32>(0.9, -2.8, -1.5), 2)
  ) * 0.18;
  let nw = n_loc + warp;
  let r_macro = ridged3(nw * 3.6 + vec3<f32>(t * 0.004, 0.0, -t * 0.004), 3);
  let r_meso = ridged3(nw * 9.5 + vec3<f32>(-1.3, 2.7, 0.8), 3);
  let crag = fbm3(nw * 11.2, 4);
  let grit = fbm3(n_loc * 29.0, 3);
  let micro = vnoise3(n_loc * 58.0);
  let plate_h = r_macro * 0.34 + r_meso * 0.28 + crag * 0.20 + grit * 0.12 + micro * 0.06;
  // Hairline deep tectonic cracks (sharp & localized, never wide glowing rivers!).
  let v1 = voro3_edge(nw * 2.9 + vec3<f32>(1.4, -0.7, 2.2));
  let crack_gate = smoothstep(0.50, 0.86, fbm3(n_loc * 2.6 + vec3<f32>(5.2, 1.4, -3.1), 2));
  let crack1 = (1.0 - smoothstep(0.002, 0.028, v1.y)) * crack_gate;
  let crack2 = (1.0 - smoothstep(0.002, 0.018, abs(r_macro - 0.82))) * crack_gate;
  return vec4<f32>(plate_h, crack1, crack2, r_macro * 0.6 + r_meso * 0.4);
}

@fragment
fn fs_sphere_occlude(in: QuadOut) -> @location(0) vec4<f32> {
  let p = in.uv;
  let r = length(p);
  let px = px_size();
  let t = s_time();
  let ang = atan2(p.y, p.x);
  let rim_jag = (fbm3(vec3<f32>(cos(ang) * 5.2, sin(ang) * 5.2, t * 0.03), 3) - 0.5) * 0.012;
  let rad_eff = S_RADIUS + rim_jag;
  let cov = 1.0 - smoothstep(rad_eff - px * 1.15, rad_eff + px * 1.15, r);
  if (cov <= 0.001) { discard; }

  let rn = clamp(r / max(rad_eff, 1e-4), 0.0, 0.9999);
  let pz = sqrt(max(1.0 - rn * rn, 0.0));
  let n_view = vec3<f32>(p.x / max(rad_eff, 1e-4), p.y / max(rad_eff, 1e-4), pz);
  let n_loc = sphere_rot_vec(n_view, t);

  let h_data = sphere_relief(n_loc, t);
  let eps = 0.016;
  let t1 = normalize(cross(n_loc, select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(n_loc.y) > 0.85)));
  let t2 = normalize(cross(n_loc, t1));
  let hx = sphere_relief(normalize(n_loc + t1 * eps), t).x;
  let hy = sphere_relief(normalize(n_loc + t2 * eps), t).x;
  // Crisp micro-faceted rocky basalt normals that shatter moonlight into sparkling glints!
  let n_pert_loc = normalize(n_loc - (t1 * (hx - h_data.x) + t2 * (hy - h_data.x)) * (1.28 / eps));
  let n_pert = normalize(rot_y(rot_x(n_pert_loc, -(0.10 + sin(t * 0.35) * 0.035)), -t * 0.12));

  let view_dir = vec3<f32>(0.0, 0.0, 1.0);
  let ndotv = max(dot(n_pert, view_dir), 0.0);

  // Iconic wet silver-ice moonlight gleaming off shattered upper-left obsidian crest!
  let l_moon = normalize(vec3<f32>(-0.36, -0.84, 0.38));
  let ndotl = max(dot(n_pert, l_moon), 0.0);
  let h_moon = normalize(l_moon + view_dir);
  let spec_broad = pow(max(dot(n_pert, h_moon), 0.0), 14.0);
  let spec_sharp = pow(max(dot(n_pert, h_moon), 0.0), 68.0);
  let cap_mask = smoothstep(0.10, 0.86, dot(n_view, normalize(vec3<f32>(-0.28, -0.86, 0.42))));
  let rock_elev = smoothstep(0.24, 0.84, h_data.x);

  // Localized inner core violet illumination spilling onto inner obsidian shelves.
  let dp_nex = p - NEXUS_OFF;
  let l_nex = normalize(vec3<f32>(-dp_nex.x * 2.6, -dp_nex.y * 2.6, 0.22 + pz * 0.42));
  let ndot_nex = max(dot(n_pert, l_nex), 0.0);
  let nex_falloff = exp(-dot(dp_nex, dp_nex) * 25.0);

  // Terrifying pitch-obsidian glassy volcanic shell (deep cavity AO in rock valleys!).
  let cavity_ao = smoothstep(0.16, 0.72, h_data.x);
  let obs_deep = vec3<f32>(0.0007, 0.0006, 0.0018);
  let obs_slate = vec3<f32>(0.014, 0.012, 0.025);
  let rock_albedo = mix(obs_deep, obs_slate, rock_elev);

  let moon_col = vec3<f32>(0.86, 0.88, 1.06);
  let moon_diff = moon_col * ndotl * (0.20 + 0.82 * cap_mask) * cavity_ao;
  let moon_spec = moon_col * (spec_broad * 0.34 + spec_sharp * 2.85) * (0.14 + 0.86 * cap_mask) * (0.20 + 0.80 * cavity_ao);

  // Crisp twilight silver-violet horizon rim separating the sphere from dark ash clouds.
  let fres = pow(clamp(1.0 - dot(n_view, view_dir), 0.0, 1.0), 4.0);
  let rim_col = mix(vec3<f32>(0.24, 0.08, 0.56), vec3<f32>(0.78, 0.74, 1.02), smoothstep(0.02, 0.84, -n_view.y));
  let rim_light = rim_col * fres * (0.22 + 0.78 * h_data.w);

  // Sharp violet bounce around central rupture onto craggy facets.
  let nex_bounce = vec3<f32>(0.58, 0.16, 1.38) * ndot_nex * nex_falloff * (0.25 + 0.75 * cavity_ao);

  // Rich starry astral interior gleaming delicately inside deep obsidian abyssal pockets (NO camo blobs!).
  let inner_uv = vec2<f32>(atan2(n_loc.z, n_loc.x), asin(clamp(n_loc.y, -1.0, 1.0)));
  let is1 = star_layer_rot(inner_uv, 20.0, 0.4, vec2<f32>(5.2, 8.1), t, 0.46, 1.05);
  let is2 = star_layer_rot(inner_uv, 40.0, 1.1, vec2<f32>(17.6, 2.3), t, 0.54, 1.25);
  let hollow_mask = smoothstep(0.66, 0.18, h_data.x) * smoothstep(0.95, 0.22, rn);
  let inner_stars = (is1.rgb * 0.65 + is2.rgb * 0.42) * vec3<f32>(0.94, 0.74, 1.32) * hollow_mask * 0.92;

  // Deep translucent plum mist whispering inside darkest rock valleys (subtle — no painted purple patches!).
  let inner_neb = fbm3(n_loc * 5.2 - vec3<f32>(0.0, t * 0.025, 0.0), 3);
  let hollow_violet = vec3<f32>(0.048, 0.011, 0.118) * pow(clamp(inner_neb, 0.0, 1.0), 2.5) * hollow_mask * (0.4 + 0.6 * ndotv);

  let rgb = rock_albedo + moon_diff * 0.28 + moon_spec * 0.98 + rim_light * 0.62 + nex_bounce * 1.05 + inner_stars + hollow_violet;
  return vec4<f32>(rgb * cov, cov);
}

@fragment
fn fs_sphere_glow(in: QuadOut) -> @location(0) vec4<f32> {
  let p = in.uv;
  let r = length(p);
  let t = s_time();
  let ang = atan2(p.y, p.x);
  let rim_jag = (fbm3(vec3<f32>(cos(ang) * 5.2, sin(ang) * 5.2, t * 0.03), 3) - 0.5) * 0.011;
  let rad_eff = S_RADIUS + rim_jag;
  let in_sphere = 1.0 - smoothstep(rad_eff - 0.005, rad_eff + 0.004, r);

  var col = vec3<f32>(0.0);
  var bloom_a = 0.0;

  if (in_sphere > 0.001) {
    let rn = clamp(r / max(rad_eff, 1e-4), 0.0, 0.9999);
    let pz = sqrt(max(1.0 - rn * rn, 0.0));
    let n_view = vec3<f32>(p.x / max(rad_eff, 1e-4), p.y / max(rad_eff, 1e-4), pz);
    let n_loc = sphere_rot_vec(n_view, t);
    let h_data = sphere_relief(n_loc, t);

    // Sparse razor-fine amethyst & whisper-rare blood-violet fissures glowing near central rupture!
    let dp = p - NEXUS_OFF;
    let dr = length(dp);
    let pulse = 0.78 + 0.22 * sin(t * 2.6 + n_loc.x * 4.0 - n_loc.y * 3.5);
    let crack_env = exp(-dr * dr * 15.0);
    let crack_glow = (h_data.y * 0.85 + h_data.z * 0.75) * crack_env * pulse;
    let crack_col = mix(vec3<f32>(0.62, 0.14, 1.65), vec3<f32>(1.75, 0.64, 3.25), smoothstep(0.25, 0.92, crack_glow));
    let blood_mask = smoothstep(0.70, 0.95, fbm3(n_loc * 3.4 + vec3<f32>(4.2, -1.5, 2.7), 2)) * h_data.z * (1.0 - smoothstep(0.0, 0.18, dr));
    let blood_vein = vec3<f32>(0.62, 0.010, 0.18) * blood_mask * 0.62;

    col = col + (crack_col * crack_glow * 1.15 + blood_vein) * in_sphere;
    bloom_a = bloom_a + clamp(crack_glow * 0.48, 0.0, 0.68) * in_sphere;

    // Violent anisotropic multi-ray ultraviolet star-rupture bursting from the heart!
    let da = atan2(dp.y, dp.x);
    let core_breathe = 1.0 + 0.14 * sin(t * 3.14) + 0.06 * sin(t * 7.85);
    let ray_a = pow(clamp(bm_fbm4(vec2<f32>(cos(da) * 6.4, sin(da) * 6.4) + vec2<f32>(dr * 16.0 - t * 1.4, t * 0.3)), 0.0, 1.0), 2.4);
    let ray_b = pow(0.5 + 0.5 * cos(da * 9.0 + sin(da * 3.0) * 1.6 - t * 0.5), 6.0);
    let rays = 0.25 + 1.15 * ray_a + 0.65 * ray_b;

    let hot_core = exp(-dr * dr * 1350.0 / core_breathe);
    let inner_burst = exp(-dr * 30.0 / core_breathe) * rays;
    let violet_halo = exp(-dr * 14.5 / core_breathe) * (0.34 + 0.72 * ray_a);

    let col_white = vec3<f32>(5.6, 4.9, 6.8);
    let col_orchid = vec3<f32>(2.15, 0.56, 3.95);
    let col_royal = vec3<f32>(0.72, 0.15, 1.85);

    col = col + (col_white * hot_core * 1.55 + col_orchid * inner_burst * 1.35 + col_royal * violet_halo * 0.68) * in_sphere;
    bloom_a = bloom_a + clamp(hot_core * 1.0 + inner_burst * 0.78 + violet_halo * 0.22, 0.0, 1.0) * in_sphere;

    // Cold icy glint reinforcement along upper-left wet obsidian rim.
    let spec_arc = exp(-pow((r - rad_eff + 0.012) * 58.0, 2.0)) * smoothstep(0.30, 0.94, dot(n_view, normalize(vec3<f32>(-0.34, -0.88, 0.34))));
    col = col + vec3<f32>(0.90, 0.92, 1.18) * spec_arc * 0.58 * in_sphere;
    bloom_a = bloom_a + spec_arc * 0.18 * in_sphere;
  }

  // Asymmetric crackling royal-violet corona pockets licking off the limb!
  let rim_dist = abs(r - rad_eff);
  let flare_n = bm_fbm4(vec2<f32>(cos(ang) * 4.8, sin(ang) * 4.8) + vec2<f32>(r * 13.0 - t * 0.42, t * 0.20));
  let flare_m = pow(clamp(flare_n, 0.0, 1.0), 2.2);
  let corona_hot = exp(-rim_dist * 74.0) * flare_m;
  let corona_soft = exp(-max(r - rad_eff, 0.0) * 15.0) * smoothstep(rad_eff - 0.018, rad_eff + 0.008, r) * flare_m;
  let asym = 0.28 + 0.78 * pow(0.5 + 0.5 * sin(ang * 2.0 + 0.55), 1.4) + 0.52 * pow(0.5 + 0.5 * cos(ang * 3.0 - 0.85), 1.9);
  col = col + (vec3<f32>(1.45, 0.42, 3.05) * corona_hot * 1.24 + vec3<f32>(0.55, 0.14, 1.38) * corona_soft * 0.72) * asym;
  bloom_a = bloom_a + clamp((corona_hot * 0.70 + corona_soft * 0.30) * asym, 0.0, 0.86);

  return vec4<f32>(col, clamp(bloom_a, 0.0, 1.0));
}

// =========================================================================
// PASS 3: Razor-Thin Instanced 3D Fractal Branching Lightning Bolts
// =========================================================================

fn bolt_vertex(vid: u32, iid: u32, front_pass: bool) -> BoltOut {
  var out: BoltOut;
  let base = iid * 3u;
  let s0 = segs.items[base];
  let s1 = segs.items[base + 1u];
  let sm = segs.items[base + 2u];
  let lvl = sm.x;
  let seed = sm.y;
  let kind = sm.z; // 0 = sphere surface, 1 = void-escaping, 2 = core micro-arc
  let arc_t = sm.w;
  let t = s_time();

  var a3 = s0.xyz;
  var b3 = s1.xyz;
  if (kind < 0.5 || kind > 1.5) {
    let sway = sin(t * 0.38) * 0.05;
    a3 = rot_x(rot_y(a3, t * 0.12 + sway), 0.10 + sin(t * 0.35) * 0.035);
    b3 = rot_x(rot_y(b3, t * 0.12 + sway), 0.10 + sin(t * 0.35) * 0.035);
  } else {
    a3 = rot_z(rot_y(a3, sin(t * 0.24 + seed * 6.28) * 0.04), t * 0.025);
    b3 = rot_z(rot_y(b3, sin(t * 0.24 + seed * 6.28) * 0.04), t * 0.025);
  }

  let mid_z = 0.5 * (a3.z + b3.z);
  let is_front = select(mid_z >= -0.05, mid_z >= -0.18, kind > 0.5 && kind < 1.5);
  if (select(0u, 1u, is_front) != select(0u, 1u, front_pass)) {
    out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    out.local_uv = vec2<f32>(0.0);
    out.seg_data = vec4<f32>(0.0);
    out.seg_len_ratio = 1.0;
    return out;
  }

  let j_amp = select(0.0014, 0.0028, kind > 0.5 && kind < 1.5) * (0.2 + 0.8 * arc_t);
  let jp0 = t * 22.0 + arc_t * 28.0 + seed * 53.0;
  let jp1 = t * 22.0 + (arc_t + 0.04) * 28.0 + seed * 53.0;
  let ja = vec2<f32>(sin(jp0), cos(jp0 * 1.37)) * j_amp;
  let jb = vec2<f32>(sin(jp1), cos(jp1 * 1.37)) * j_amp;

  let pa = a3.xy * S_RADIUS * (1.0 / max(1.0 - a3.z * 0.14, 0.6)) + ja;
  let pb = b3.xy * S_RADIUS * (1.0 / max(1.0 - b3.z * 0.14, 0.6)) + jb;

  let dv = pb - pa;
  let seg_len = max(length(dv), 1e-5);
  let dir = dv / seg_len;
  let perp = vec2<f32>(-dir.y, dir.x);

  let w_avg = max(0.5 * (s0.w + s1.w), px_size() * 0.52);
  let half_w = w_avg * 4.8; // generous sheath room around needle-sharp white core
  let ext = w_avg * 1.7;
  let c = quad_corner(vid);
  let wp = pa + dir * mix(-ext, seg_len + ext, c.x) + perp * (c.y * 2.0 - 1.0) * half_w;

  let wave = pow(0.5 + 0.5 * sin(arc_t * 9.0 - t * 8.4 + seed * 37.0), 4.0);
  let flicker = 0.68 + 0.32 * sin(t * (12.0 + seed * 10.0) + seed * 43.0) * sin(t * 6.9 + seed * 19.0);
  let lvl_dim = select(1.0, 0.52, lvl > 0.5);
  let lvl_dim2 = select(lvl_dim, 0.32, lvl > 1.5);
  let limb_fade = select(smoothstep(-0.14, 0.36, mid_z), 1.0, kind > 0.5 && kind < 1.5);
  let void_fade = select(1.0, smoothstep(2.05, 1.02, length(0.5 * (a3.xy + b3.xy))), kind > 0.5 && kind < 1.5);
  let back_dim = select(0.32, 1.0, front_pass);
  let intensity = (0.78 + 0.96 * wave) * flicker * lvl_dim2 * limb_fade * void_fade * back_dim;

  out.pos = vec4<f32>(p_to_ndc(wp), 0.0, 1.0);
  out.local_uv = vec2<f32>(mix(-ext / half_w, (seg_len + ext) / half_w, c.x), c.y * 2.0 - 1.0);
  out.seg_data = vec4<f32>(intensity, arc_t, kind, seed);
  out.seg_len_ratio = seg_len / half_w;
  return out;
}

@vertex
fn vs_bolt_back(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> BoltOut {
  return bolt_vertex(vid, iid, false);
}

@vertex
fn vs_bolt_front(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> BoltOut {
  return bolt_vertex(vid, iid, true);
}

@fragment
fn fs_bolt(in: BoltOut) -> @location(0) vec4<f32> {
  if (in.seg_data.x <= 0.002) { discard; }
  let cx = clamp(in.local_uv.x, 0.0, in.seg_len_ratio);
  let d = length(vec2<f32>(in.local_uv.x - cx, in.local_uv.y));
  if (d >= 1.0) { discard; }

  let intensity = in.seg_data.x;
  let arc_t = in.seg_data.y;
  let kind = in.seg_data.z;
  let seed = in.seg_data.w;

  let core = exp(-d * d * 105.0);
  let inner = exp(-d * d * 19.0);
  let sheath = exp(-d * 5.6) * (1.0 - d);

  let is_core_arc = kind > 1.5;
  let is_void = kind > 0.5 && kind < 1.5;
  let c_white = vec3<f32>(5.6, 4.9, 6.9);
  let c_orchid = mix(vec3<f32>(1.65, 0.44, 3.85), vec3<f32>(0.78, 0.44, 4.05), smoothstep(0.32, 0.92, seed) * select(0.0, 0.72, is_void));
  let c_deep = vec3<f32>(0.44, 0.08, 1.58);

  let taper = mix(1.0, 0.44, smoothstep(0.18, 1.0, arc_t));
  let rgb = (c_white * core * 1.24 + c_orchid * inner * 0.88 + c_deep * sheath * 0.46) * intensity * taper * select(1.0, 1.22, is_core_arc);
  let bloom_a = clamp((core * 0.96 + inner * 0.34 + sheath * 0.10) * intensity * taper, 0.0, 0.98);
  return vec4<f32>(rgb, bloom_a);
}

// =========================================================================
// PASS 4: Seamless Curl-Warped Ink-Black Occult Smoke Claws (NO quads/rings!)
// =========================================================================

fn smoke_claw(p: vec2<f32>, a_anchor: f32, r_anchor: f32, sweep: f32, width_r: f32, width_a: f32, curl_p: f32, t: f32) -> f32 {
  let r = length(p);
  let ang = atan2(p.y, p.x);
  // Signed wrapped angular distance along curved spiraling soot arm.
  let rn = (r - r_anchor) / max(width_r, 0.02);
  let target_ang = a_anchor + sweep * clamp(rn * 0.5 + 0.5, 0.0, 1.0) + sin(r * 11.0 + curl_p - t * 0.35) * 0.18;
  var da = ang - target_ang;
  da = atan2(sin(da), cos(da));
  let rad_env = exp(-rn * rn * 1.65);
  let ang_env = exp(-(da * da) / max(width_a * width_a, 0.02));
  return rad_env * ang_env;
}

@fragment
fn fs_smoke_front(in: QuadOut) -> @location(0) vec4<f32> {
  let p = uv_to_p(in.uv);
  let r = length(p);
  if (r > S_RADIUS * 1.98) { discard; }
  let t = s_time();

  // Feathery curling ink-smoke ribbons with wide luminous gaps so violet corona weaves through them!
  let sp = rot2(p, r * 5.2 - t * 0.08);
  let w1 = vec2<f32>(bm_fbm4(sp * 5.8 + vec2<f32>(1.7, -3.2)), bm_fbm4(sp * 5.8 + vec2<f32>(-2.9, 4.1)));
  let w2 = vec2<f32>(bm_fbm4(sp * 12.6 + w1 * 2.4), bm_fbm4(sp * 12.6 - w1 * 2.2 + vec2<f32>(3.3, -1.7)));
  let p_w = p + (w1 - vec2<f32>(0.5)) * 0.115 + (w2 - vec2<f32>(0.5)) * 0.044;

  // Separate asymmetric swirling gothic ink claws (leaves glowing amethyst openings around the rim!).
  let c_left = smoke_claw(p_w, -2.52, S_RADIUS * 1.18, -1.65, 0.14, 0.44, 0.4, t);
  let c_botl = smoke_claw(p_w, 2.34, S_RADIUS * 1.18, -1.25, 0.12, 0.36, 2.1, t);
  let c_br   = smoke_claw(p_w, 0.32, S_RADIUS * 1.20, 1.55, 0.15, 0.48, 4.2, t);
  let c_topr = smoke_claw(p_w, -0.58, S_RADIUS * 1.15, 1.18, 0.11, 0.36, 1.4, t);

  // Shredded ink-black diagonal smoke sash cutting RIGHT across the glowing sphere!
  let sash_y = p_w.x * 0.58 + 0.016 + sin(p_w.x * 6.2 + 0.6) * 0.028;
  let sash_env = exp(-abs(p_w.y - sash_y) * 28.0) * smoothstep(S_RADIUS * 1.48, S_RADIUS * 0.24, r) * smoothstep(0.028, 0.12, length(p - NEXUS_OFF));
  let lash2_env = exp(-abs((p_w.y - 0.11) + (p_w.x - 0.08) * 0.50 + sin(p_w.x * 7.8) * 0.022) * 32.0) * smoothstep(S_RADIUS * 1.38, S_RADIUS * 0.42, r) * smoothstep(0.0, 0.18, p.x);

  // Razor-wispy ridged smoke tendrils (NOT a thick black ring!).
  let f1 = 1.0 - abs(bm_fbm4(sp * 8.4 + w1 * 2.55 + vec2<f32>(t * 0.035, -t * 0.02)) * 2.0 - 1.0);
  let f2 = 1.0 - abs(bm_fbm4(sp * 17.5 - w2 * 2.25 + vec2<f32>(-t * 0.05, t * 0.03)) * 2.0 - 1.0);
  let strands = pow(clamp(f1, 0.0, 1.0), 2.75) * 0.85 + pow(clamp(f2, 0.0, 1.0), 3.10) * 0.62;
  let raw_mask = clamp(c_left * 1.25 + c_botl * 0.92 + c_br * 1.38 + c_topr * 0.88 + sash_env * 1.45 + lash2_env * 0.95, 0.0, 1.45);
  let smoke = smoothstep(0.24, 0.72, strands * 0.96 + raw_mask * 0.16 - 0.10) * smoothstep(0.12, 0.52, raw_mask);
  let a = clamp(smoke * 0.82, 0.0, 0.84);
  if (a <= 0.014) { discard; }

  let dp = p - NEXUS_OFF;
  let near_core = exp(-dot(dp, dp) * 18.0);
  let soot = vec3<f32>(0.0004, 0.0003, 0.0010);
  let scatter = vec3<f32>(0.24, 0.07, 0.58) * (1.0 - smoke) * near_core * 0.45;
  return vec4<f32>((soot + scatter) * a, a);
}

// =========================================================================
// PASS 5: Instanced 3D Shattered Obsidian Rock Shards (Back & Front)
// =========================================================================

fn shard_vertex(vid: u32, iid: u32, front_pass: bool) -> ShardOut {
  var out: ShardOut;
  let p0 = shards.items[iid * 2u];
  let p1 = shards.items[iid * 2u + 1u];
  let orbit_r = p0.x;
  let ang0 = p0.y;
  let speed = p0.z;
  let incl = p0.w;
  let sz = p1.x;
  let tilt = p1.y;
  let seed = p1.z;
  let phase = p1.w;
  let t = s_time();

  let oa = ang0 + t * speed;
  let pos3 = rot_x(rot_z(vec3<f32>(cos(oa) * orbit_r, sin(oa) * orbit_r * 0.42, sin(oa) * orbit_r), incl), 0.14);
  let is_front = pos3.z >= 0.0;
  if (select(0u, 1u, is_front) != select(0u, 1u, front_pass)) {
    out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    out.local_uv = vec2<f32>(0.0);
    out.info = vec4<f32>(0.0);
    out.world_p = vec2<f32>(0.0);
    return out;
  }

  let persp = 1.0 / max(1.0 - pos3.z * 0.16, 0.60);
  let center = pos3.xy * S_RADIUS * persp;
  let sz_eff = sz * S_RADIUS * persp;
  let tumble = tilt + t * (0.20 + seed * 0.28) * select(-1.0, 1.0, fract(seed * 7.1) > 0.5);

  let c = quad_corner(vid) * 2.0 - vec2<f32>(1.0);
  let wp = center + c * sz_eff * 1.45;
  out.pos = vec4<f32>(p_to_ndc(wp), 0.0, 1.0);
  out.local_uv = c * 1.45;
  out.info = vec4<f32>(seed, pos3.z, sz_eff, tumble + phase * 0.0);
  out.world_p = center;
  return out;
}

@vertex
fn vs_shard_back(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> ShardOut {
  return shard_vertex(vid, iid, false);
}

@vertex
fn vs_shard_front(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> ShardOut {
  return shard_vertex(vid, iid, true);
}

@fragment
fn fs_shard(in: ShardOut) -> @location(0) vec4<f32> {
  if (in.info.z <= 0.0001) { discard; }
  let seed = in.info.x;
  let rot = in.info.w;
  let cr = cos(rot);
  let sr = sin(rot);
  let q0 = vec2<f32>(cr * in.local_uv.x - sr * in.local_uv.y, sr * in.local_uv.x + cr * in.local_uv.y);
  let aspect_s = mix(0.36, 0.84, fract(seed * 13.7));
  let q = vec2<f32>(q0.x, q0.y / aspect_s);
  var d_max = -1e5;
  var best_n = vec2<f32>(0.0, 1.0);
  for (var k = 0; k < 6; k = k + 1) {
    let fk = f32(k);
    let pa = fk * (BM_TAU / 6.0) + (hash31(vec3<f32>(seed * 19.0, fk, 1.3)) - 0.5) * 0.88;
    let rad = mix(0.46, 0.92, hash31(vec3<f32>(seed * 31.0, fk, 4.7)));
    let nv = vec2<f32>(cos(pa), sin(pa));
    let dp = dot(q, nv) - rad;
    if (dp > d_max) {
      d_max = dp;
      best_n = nv;
    }
  }
  let aa = max(px_size() / max(in.info.z, 1e-4) * 1.4, 0.042);
  let cov = 1.0 - smoothstep(-aa, aa, d_max);
  if (cov <= 0.01) { discard; }

  let nw2 = vec2<f32>(cr * best_n.x + sr * best_n.y, -sr * best_n.x + cr * best_n.y);
  let ridge = clamp(-d_max * 2.4, 0.0, 1.0);
  let n3 = normalize(vec3<f32>(nw2 * 0.88, 0.42 + 0.58 * ridge));

  let dir_to_core = normalize(-in.world_p + NEXUS_OFF);
  let rim_core = pow(max(dot(n3.xy, dir_to_core), 0.0), 2.2) * smoothstep(-0.24, -0.005, d_max);
  let moon_l = normalize(vec3<f32>(-0.38, -0.84, 0.38));
  let moon_f = max(dot(n3, moon_l), 0.0);
  let moon_spec = pow(max(dot(n3, normalize(moon_l + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 20.0);

  let core_dist = length(in.world_p - NEXUS_OFF);
  let prox = exp(-core_dist * 2.6);

  // Dark basalt rock silhouettes catching crisp cool moonlight & sharp violet inner rims!
  let obs = vec3<f32>(0.0022, 0.0018, 0.0052) + vec3<f32>(0.042, 0.038, 0.068) * moon_f;
  let edge_light = vec3<f32>(0.95, 0.48, 1.95) * rim_core * (0.24 + 0.95 * prox);
  let spec_light = vec3<f32>(0.78, 0.82, 1.05) * moon_spec * 0.72;
  let rgb = obs + edge_light + spec_light;
  return vec4<f32>(rgb * cov, cov);
}

// =========================================================================
// PASS 6: Crisp Instanced Astral Stardust & Rare Blood-Violet Sparks
// =========================================================================

@vertex
fn vs_spark(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SparkOut {
  var out: SparkOut;
  let fi = f32(iid);
  let r0 = hash31(vec3<f32>(fi * 0.13, 1.7, 3.1));
  let r1 = hash31(vec3<f32>(fi * 0.29, 7.3, 2.9));
  let r2 = hash31(vec3<f32>(fi * 0.41, 4.1, 8.7));
  let r3 = hash31(vec3<f32>(fi * 0.57, 9.2, 5.4));
  let t = s_time();

  let orbit_r = S_RADIUS * mix(0.20, 2.05, pow(r0, 0.92));
  let ang = r1 * BM_TAU + t * mix(0.06, 0.36, 1.0 - r0) * select(-1.0, 1.0, r2 > 0.35);
  let y_bob = sin(t * (0.7 + r3 * 1.4) + r1 * 19.0) * 0.03;
  let p3 = rot_x(vec3<f32>(cos(ang) * orbit_r, sin(ang) * orbit_r * mix(0.45, 1.05, r2) + y_bob, sin(ang) * orbit_r * 0.6), r3 * 1.8 - 0.9);
  if (p3.z < 0.0 && length(p3.xy) < S_RADIUS * 0.98) {
    out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    out.local_uv = vec2<f32>(0.0);
    out.info = vec4<f32>(0.0);
    return out;
  }

  let px = px_size();
  let sz_px = mix(0.75, 2.4, pow(r3, 3.2));
  let sz = sz_px * px * 2.0;
  let c = quad_corner(vid) * 2.0 - vec2<f32>(1.0);
  let wp = p3.xy + c * sz;
  let twinkle = 0.48 + 0.52 * sin(t * (2.6 + r2 * 4.5) + r0 * 50.0);
  let prox = exp(-max(length(p3.xy) - S_RADIUS * 0.72, 0.0) * 4.5);
  out.pos = vec4<f32>(p_to_ndc(wp), 0.0, 1.0);
  out.local_uv = c;
  out.info = vec4<f32>(r2, (0.38 + 1.38 * prox) * twinkle, sz_px, r0);
  return out;
}

@fragment
fn fs_spark(in: SparkOut) -> @location(0) vec4<f32> {
  if (in.info.y <= 0.01) { discard; }
  let d = length(in.local_uv);
  if (d >= 1.0) { discard; }
  let core = exp(-d * d * 24.0);
  let halo = exp(-d * 5.2) * (1.0 - d) * 0.25;
  let hue_pick = in.info.x;
  var col = mix(vec3<f32>(0.92, 0.36, 2.55), vec3<f32>(2.35, 2.05, 3.45), smoothstep(0.25, 0.85, hue_pick));
  if (hue_pick > 0.93) {
    col = vec3<f32>(1.35, 0.03, 0.38);
  }
  let intensity = (core * 1.45 + halo) * in.info.y;
  let bloom_a = clamp(core * in.info.y * 0.52, 0.0, 0.78);
  return vec4<f32>(col * intensity, bloom_a);
}
