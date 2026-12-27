// SPDX-License-Identifier: MIT
// Study 18 — Abyssal Rift (Cathedral of the Torn Sky).
// C-infinity continuous swirling indigo-amethyst cosmic vortex, jagged vertical dimensional tear (alpha=0 void),
// braided icy cyan-silver fracture rivers, crumbling weathered gothic cathedral ruins,
// monumental backlit obsidian shadow-root tendrils & gnarled foreground oak, fractal lightning & drifting ash motes.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct BoltSeg {
  a: vec4<f32>, // x0, y0, w0, t0
  b: vec4<f32>, // x1, y1, w1, t1
  m: vec4<f32>, // kind (0=ll_cyan, 1=ur_cyan, 2=rift_orchid, 3=fg_arc), seed, intensity, layer
};

struct TendrilSeg {
  a: vec4<f32>, // x0, y0, w0, t0
  b: vec4<f32>, // x1, y1, w1, t1
  m: vec4<f32>, // kind (0=hero_cross, 1=ur_bough, 2=fg_oak, 3=left_wisp), seed, depth, side_hint
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> bolts: array<BoltSeg>;
@group(0) @binding(2) var<storage, read> tendrils: array<TendrilSeg>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct SegOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) p0: vec2<f32>,
  @location(1) p1: vec2<f32>,
  @location(2) world: vec2<f32>,
  @location(3) radii: vec4<f32>, // w0, w1, pad_w, px
  @location(4) info: vec4<f32>,  // kind, seed, intensity/depth, t0
  @location(5) t_span: vec2<f32>, // t0, t1
};

struct MoteOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) info: vec4<f32>,
};

fn s18_to_ndc(p: vec2<f32>) -> vec2<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  return vec2<f32>(p.x * (min_d / res.x) * 2.0, -p.y * (min_d / res.y) * 2.0);
}

fn s18_time() -> f32 {
  return u.u0.x * max(u.u1.x, 0.0);
}

fn s18_px() -> f32 {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  return 1.0 / min(res.x, res.y);
}

fn s18_rot(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn s18_ridged(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.55;
  var nw = 0.0;
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    let n = 1.0 - abs(bm_vnoise(p) * 2.0 - 1.0);
    acc = acc + amp * n * n;
    nw = nw + amp;
    p = r * p * 2.13 + vec2<f32>(11.3, -5.7);
    amp = amp * 0.5;
  }
  return acc / max(nw, 1e-4);
}

// Smooth tapered capsule SDF: returns (signed_dist, along_t, signed_perp_norm).
fn s18_cap_dist(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r0: f32, r1: f32) -> vec3<f32> {
  let pa = pt - a;
  let ba = b - a;
  let ba2 = max(dot(ba, ba), 1e-7);
  let h = clamp(dot(pa, ba) / ba2, 0.0, 1.0);
  let diff = pa - ba * h;
  let len = max(sqrt(ba2), 1e-5);
  let perp = vec2<f32>(-ba.y, ba.x) / len;
  let r = mix(r0, r1, h);
  let d = length(diff) - r;
  let s_perp = dot(diff, perp) / max(r, 1e-5);
  return vec3<f32>(d, h, s_perp);
}

// Rift signed distance: < 0 inside bottomless pitch-obsidian abyss, >= 0 on razor torn reality lips.
// Returns (signed_dist, yc [0..1], spine_x, end_fade [0..1]).
fn s18_rift_field(p: vec2<f32>, t: f32) -> vec4<f32> {
  let y_top = -0.58;
  let y_bot = 0.54;
  let sy = (p.y - y_top) / (y_bot - y_top);
  let yc = clamp(sy, 0.0, 1.0);

  let spine = -0.024
    + 0.016 * sin(yc * 5.0 + 0.65)
    - 0.008 * sin(yc * 11.4 - 0.35)
    + 0.0035 * sin(yc * 18.0 + t * 0.45);
  let dx = p.x - spine;

  // Slender monumental spindle tear: sharp spire apex, gaping craggy waist, lower re-tear pocket, needle tail.
  let env_base = pow(sin(yc * BM_PI), 2.8);
  let main_bulge = exp(-pow((yc - 0.42) / 0.140, 2.0));
  let lower_pocket = exp(-pow((yc - 0.72) / 0.085, 2.0)) * 0.52;
  let waist_pinch = 1.0 - 0.48 * exp(-pow((yc - 0.60) / 0.044, 2.0));
  let breath = 1.0 + 0.04 * sin(t * 1.15 - yc * 4.2);

  // Asymmetric jagged reality teeth across BOTH waist & lower pocket so the wound looks violently torn open!
  let jag_l = s18_ridged(vec2<f32>(yc * 13.5 + 1.4, 2.3 + t * 0.025)) * 0.72
            + bm_vnoise(vec2<f32>(yc * 36.0 - 4.0, t * 0.14 + 1.2)) * 0.28;
  let jag_r = s18_ridged(vec2<f32>(yc * 12.6 + 6.2, 5.7 - t * 0.025)) * 0.72
            + bm_vnoise(vec2<f32>(yc * 34.0 + 7.2, t * 0.12 + 5.8)) * 0.28;
  let jag_n = mix(jag_l, jag_r, smoothstep(-0.04, 0.04, dx));
  let jag = (jag_n - 0.30) * (0.056 * main_bulge + 0.036 * lower_pocket + 0.008 * env_base);

  let asym = mix(0.90 + 0.18 * sin(yc * 8.2 + 0.9), 1.06 + 0.19 * sin(yc * 6.5 - 0.5), smoothstep(-0.04, 0.04, dx));
  let half_w = max((0.0005 + 0.010 * env_base + 0.062 * main_bulge + 0.032 * lower_pocket) * waist_pinch * asym * breath + jag, 0.0);

  // Smooth tip fade extending slightly past spear apex & tail with zero hard horizontal crease!
  let dy_out = max(max(y_top - p.y, p.y - y_bot), 0.0);
  let d_lat = abs(dx) - half_w;
  let sd = select(d_lat, length(vec2<f32>(max(abs(dx), 0.0), dy_out)), dy_out > 0.0);
  let end_fade = smoothstep(-0.18, 0.06, sy) * smoothstep(1.18, 0.94, sy);
  return vec4<f32>(sd, yc, spine, end_fade);
}

// Painterly braided ice-cyan/silver reality fracture ribbon along a quadratic Bezier path.
fn s18_energy_ribbon(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w_core: f32, t: f32, seed: f32) -> vec2<f32> {
  let warp = bm_curl2(p * 8.2 + vec2<f32>(t * 0.10 + seed, -t * 0.08)) * 0.022
           + vec2<f32>(bm_vnoise(p * 20.0 + seed) - 0.5, bm_vnoise(p * 20.0 + seed + 9.1) - 0.5) * 0.010;
  let bz = bm_sd_qbezier(p + warp, a, b, c);
  let d = bz.x;
  let s = bz.y;
  let taper = smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.82, s);
  let fray = pow(clamp(0.28 + 0.92 * s18_ridged(vec2<f32>(s * 16.0 - t * 0.5 + seed, d * 48.0)), 0.0, 1.3), 1.4);
  let mist = exp(-d * d / max(w_core * w_core * 8.5, 1e-5)) * fray * (0.20 + 0.80 * taper);
  let core = exp(-d * d / max(w_core * w_core * 0.48, 1e-6)) * taper * (0.62 + 0.38 * sin(s * 20.0 - t * 2.6 + seed * 7.0));
  return vec2<f32>(mist, core);
}

fn s18_star_layer(uv: vec2<f32>, scale: f32, seed: f32, t: f32) -> vec3<f32> {
  let g = uv * scale;
  let id = floor(g);
  let f = fract(g) - vec2<f32>(0.5);
  let h = bm_hash22(id + vec2<f32>(seed, seed * 1.73));
  let h2 = bm_hash21(id * 1.37 + vec2<f32>(seed * 3.1, 7.2));
  if (h2 < 0.84) {
    return vec3<f32>(0.0);
  }
  let pos = (h - vec2<f32>(0.5)) * 0.78;
  let d = length(f - pos);
  let tw = 0.65 + 0.35 * sin(t * (1.4 + h.x * 2.8) + h.y * 40.0);
  let sz = mix(0.007, 0.019, pow(fract(h2 * 19.3), 2.8));
  let core = exp(-(d * d) / (sz * sz));
  let bright = core * tw * mix(0.28, 1.65, pow(fract(h2 * 7.1), 2.3));
  let tint = mix(vec3<f32>(0.76, 0.86, 1.06), vec3<f32>(0.96, 0.78, 1.08), fract(h.x * 13.7));
  return tint * bright;
}

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

// PASS 1: C-infinity continuous swirling cosmic-storm vortex, pinprick stars, tight razor-lit dimensional tear & braided ice-cyan fissures.
@fragment
fn fs_sky_rift(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let px = 1.0 / min_d;
  let t = s18_time();

  let rf = s18_rift_field(p, t);
  let sd = rf.x;
  let yc = rf.y;
  let spine_x = rf.z;
  let end_fade = rf.w;
  let d_pos = max(sd, 0.0);

  // C-infinity polar-continuous vortex frame (ZERO atan2 branch cuts!).
  let c = vec2<f32>(-0.024, -0.05);
  let rel = p - c;
  let rel_e = vec2<f32>(rel.x * 1.28, rel.y * 0.74);
  let r = length(rel_e);
  let dir_u = rel_e / max(r, 1e-4);

  // Multi-scale logarithmic swirling coordinates pulling clouds violently inward into the vertical tear.
  let swirl_a = 2.65 / (0.22 + r) * 0.44 - t * 0.085;
  let swirl_b = 1.45 / (0.30 + r) * 0.40 - t * 0.055;
  let vp = s18_rot(swirl_a) * rel_e;
  let vp_b = s18_rot(swirl_b) * rel_e;
  let cw = bm_curl2(vp * 3.2 + vec2<f32>(t * 0.045, -t * 0.032)) * 0.085;
  let wp = vp * 4.2 + cw;

  // Completely seam-free radial & spiral noise using rotated Cartesian coordinates ONLY!
  let n_base = bm_fbm4(wp * 0.90 + vec2<f32>(0.0, t * 0.03));
  let n_swirl = bm_fbm4(vp_b * 5.8 + cw * 2.4 + vec2<f32>(3.1, -2.7));
  let n_ridge = s18_ridged(wp * 1.75 - vec2<f32>(t * 0.035, -t * 0.045));
  let n_fine = bm_fbm4(wp * 4.6 + cw * 3.8 + vec2<f32>(5.2, 8.7));

  // Bold concentric logarithmic storm arms (deep velvety dark canyons between luminous dusty violet-slate crests!).
  let sp_dir = s18_rot(r * 7.8 - t * 0.14 + n_base * 1.4) * dir_u;
  let sp_arms = 0.5 + 0.5 * (sp_dir.x * sp_dir.x - sp_dir.y * sp_dir.y); // smooth 2-fold spiral (no seam!)
  let conc_ring = 0.5 + 0.5 * sin(r * 32.0 + n_base * 5.2 - t * 0.28);
  let ring_arms = smoothstep(0.24, 0.90, conc_ring * 0.62 + sp_arms * 0.38) * exp(-abs(r - 0.26) * 1.85);

  let cloud_d = clamp(n_base * 0.46 + n_swirl * 0.36 + ring_arms * 0.46 - 0.26, 0.0, 1.0);
  let ridge_mask = pow(clamp(n_ridge * 0.72 + n_fine * 0.28, 0.0, 1.0), 1.75);

  // Dark nocturnal gothic palette: brooding obsidian & midnight indigo with deep amethyst swirl pockets!
  let c_obsidian = vec3<f32>(0.0014, 0.0018, 0.0038);
  let c_indigo = vec3<f32>(0.0085, 0.0110, 0.0265);
  let c_slate = vec3<f32>(0.020, 0.032, 0.048);
  let c_plum = vec3<f32>(0.098, 0.038, 0.112);
  let c_orchid = vec3<f32>(0.54, 0.32, 0.68);
  let c_ice = vec3<f32>(0.38, 0.78, 0.90);

  var sky = mix(c_obsidian, c_indigo, smoothstep(0.14, 0.82, cloud_d));
  sky = mix(sky, c_slate, smoothstep(0.36, 0.90, ring_arms * 0.72 + n_swirl * 0.48) * exp(-r * 1.35) * 0.98);

  // Symmetrical dusky amethyst-plum nebula arms hugging the vertical tear & swirling into mid-sky!
  let inner_env = exp(-pow(r - 0.23, 2.0) / 0.046);
  let arm_light = pow(clamp(ring_arms * 0.62 + ridge_mask * 0.68, 0.0, 1.0), 1.45);
  sky = sky + c_plum * inner_env * arm_light * 1.25;

  // Delicate crisp pinprick starfield shining through dark vortex troughs across the entire nocturnal sky.
  let warp_s = rel * (1.0 - 0.09 * exp(-r * 4.0));
  let star_uv = s18_rot(0.12 * exp(-r * 2.5) - t * 0.005) * warp_s;
  let stars = s18_star_layer(star_uv, 28.0, 2.7, t)
            + s18_star_layer(star_uv + vec2<f32>(1.7, -2.3), 52.0, 11.4, t * 0.8) * 0.78
            + s18_star_layer(star_uv * 1.15 + vec2<f32>(-3.1, 4.7), 86.0, 23.7, t * 1.1) * 0.48;
  let star_vis = (0.42 + 0.58 * smoothstep(0.78, 0.18, cloud_d)) * smoothstep(0.015, 0.10, d_pos);
  sky = sky + stars * star_vis * (0.45 + 0.55 * exp(-r * 1.1));

  // Seam-free crepuscular backlighting rays radiating from the vertical tear using continuous dir_u!
  let ray_n = bm_fbm4(vec2<f32>(dir_u.x * 7.5 + t * 0.05, dir_u.y * 7.5 - t * 0.04) + r * 0.8);
  let shafts = pow(clamp(ray_n, 0.0, 1.0), 3.4) * exp(-d_pos * 10.5) * ridge_mask * end_fade;
  sky = sky + mix(c_orchid * 0.75, c_ice * 0.85, 0.5 + 0.5 * sp_dir.x) * shafts * 0.55;

  // Painterly braided ghostly ice-cyan/silver energy-mist rivers ripping diagonally out from the tear lips!
  // Lower-left chasm fracture rivers (tightened & frayed so dark sky breathes around them):
  let r_ll1 = s18_energy_ribbon(p, vec2<f32>(-0.06, 0.14), vec2<f32>(-0.22, 0.36), vec2<f32>(-0.46, 0.74), 0.016, t, 1.4);
  let r_ll2 = s18_energy_ribbon(p, vec2<f32>(-0.07, 0.22), vec2<f32>(-0.28, 0.44), vec2<f32>(-0.36, 0.76), 0.012, t, 3.9);
  let r_ll3 = s18_energy_ribbon(p, vec2<f32>(-0.09, 0.20), vec2<f32>(-0.32, 0.38), vec2<f32>(-0.52, 0.58), 0.011, t, 6.2);
  // Upper-right ascending ghostly ice-cyan fracture rivers:
  let r_ur1 = s18_energy_ribbon(p, vec2<f32>(0.04, -0.06), vec2<f32>(0.22, -0.28), vec2<f32>(0.42, -0.72), 0.015, t, 2.1);
  let r_ur2 = s18_energy_ribbon(p, vec2<f32>(0.06, -0.10), vec2<f32>(0.28, -0.32), vec2<f32>(0.50, -0.58), 0.011, t, 5.3);
  let r_ur3 = s18_energy_ribbon(p, vec2<f32>(0.02, -0.22), vec2<f32>(0.16, -0.44), vec2<f32>(0.28, -0.76), 0.009, t, 8.1);

  let riv_mist = r_ll1.x * 0.72 + r_ll2.x * 0.50 + r_ll3.x * 0.40 + r_ur1.x * 0.68 + r_ur2.x * 0.48 + r_ur3.x * 0.40;
  let riv_core = r_ll1.y * 0.88 + r_ll2.y * 0.62 + r_ll3.y * 0.46 + r_ur1.y * 0.80 + r_ur2.y * 0.54 + r_ur3.y * 0.42;
  sky = sky + vec3<f32>(0.14, 0.32, 0.40) * riv_mist * 0.52
            + vec3<f32>(0.58, 0.94, 1.08) * riv_core * 0.62;

  // Tightly clung glowing swirl-ridge underlighting around the torn lips (leaves dark obsidian troughs around it!).
  let rift_pulse = 0.92 + 0.10 * sin(t * 1.55 - yc * 5.8) + 0.05 * sin(t * 3.8 + yc * 13.0);
  let scatter_mask = exp(-d_pos * 18.0) * (0.08 + 1.15 * pow(ridge_mask, 1.6)) * end_fade;
  // Blend orchid evenly around flanks, kissing ice-cyan smoothly along the upper-right & lower-left river exits!
  let cyan_kiss = clamp(riv_mist * 0.9 + exp(-length((p - vec2<f32>(0.07, -0.10)) * 5.2) * 2.0) * 0.65
                      + exp(-length((p - vec2<f32>(-0.08, 0.18)) * 5.0) * 2.0) * 0.72, 0.0, 1.0);
  let lip_hue = mix(c_orchid * 1.20, c_ice * 1.32, cyan_kiss);
  sky = sky + lip_hue * scatter_mask * 0.95 * rift_pulse;

  // Razor-lacy torn dimensional tear lips (narrow, blazing silver-white core, zero wide milky wall!).
  let fray = s18_ridged(vec2<f32>(yc * 28.0 + (p.x - spine_x) * 8.0, d_pos * 64.0 - t * 0.35));
  let lip_halo = exp(-d_pos * 78.0) * (0.28 + 0.95 * fray) * end_fade;
  let lip_mid = exp(-d_pos * 175.0) * (0.68 + 0.52 * fray) * end_fade;
  let lip_core = exp(-d_pos * max(360.0, 1.10 / px)) * smoothstep(-0.0014, 0.0005, sd) * end_fade;

  // Softly tapered vertical needle flare fading completely inside canvas (never a rigid laser bar!).
  let needle_env = exp(-pow(abs(p.y + 0.02) / 0.56, 4.6));
  let needle_tip = exp(-abs(p.x - spine_x) * 520.0) * needle_env * smoothstep(-0.001, 0.002, sd)
                 * smoothstep(-0.66, -0.50, p.y) * smoothstep(0.64, 0.46, p.y);

  let lip_glow = lip_hue * (lip_halo * 0.82 + lip_mid * 1.50)
               + vec3<f32>(5.0, 4.9, 5.8) * (lip_core * 1.18 + needle_tip * 0.30);
  sky = sky + lip_glow * rift_pulse;

  // Moody dark slate mist pooling low in the chasm beneath the rift tail.
  let floor_fog = smoothstep(0.36, 0.75, p.y) * (0.38 + 0.62 * n_base);
  let floor_path = exp(-abs(p.x - 0.03 * sin(p.y * 6.0)) * 9.5) * smoothstep(0.42, 0.75, p.y);
  sky = sky + vec3<f32>(0.015, 0.026, 0.036) * floor_fog * 0.72
            + vec3<f32>(0.11, 0.24, 0.28) * floor_path * (0.35 + 0.45 * n_fine);

  // Brooding outer gothic vignette deepening corners softly without crushing starry indigo clouds to pure zero.
  let vig = 1.0 - 0.48 * smoothstep(0.42, 1.02, length(p * vec2<f32>(1.06, 0.82)));
  sky = sky * vig;

  // Selective bloom mask strictly on razor tear lips, plasma cores & brightest ridges (obsidian void stays crisp!).
  var bloom_a = clamp(lip_core * 1.1 + lip_mid * 0.92 + lip_halo * 0.48 + riv_core * 0.68 + riv_mist * 0.16 + needle_tip * 0.70, 0.0, 1.0);

  // Carve BOTTOMLESS PITCH-OBSIDIAN ABYSS inside the vertical dimensional tear (alpha = 0!).
  let inside_aa = smoothstep(px * 1.0, -px * 1.2, sd);
  let inner_wall = exp(-abs(sd) * 48.0) * smoothstep(-0.02, 0.06, yc) * smoothstep(1.02, 0.94, yc);
  let inner_plum = vec3<f32>(0.048, 0.004, 0.020) * inner_wall * (0.4 + 0.6 * n_fine);
  let inner_void = vec3<f32>(0.0002, 0.0001, 0.0003) + inner_plum;
  let final_rgb = mix(sky, inner_void, inside_aa);
  bloom_a = mix(bloom_a, 0.0, inside_aa);

  return vec4<f32>(final_rgb, bloom_a);
}

// PASS 2 & 5: Instanced fractal branching lightning bolts (smooth capsule AA).
@vertex
fn vs_bolt(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SegOut {
  var out: SegOut;
  let s = bolts[iid];
  let t = s18_time();
  let jit = mix(0.0005, 0.0018, s.m.y) * sin(t * (8.0 + s.m.y * 8.0) + s.a.w * 14.0);
  let d = s.b.xy - s.a.xy;
  let len = max(length(d), 1e-5);
  let dir = d / len;
  let perp = vec2<f32>(-dir.y, dir.x);
  let p0 = s.a.xy + perp * (jit * sin(s.a.w * 6.28));
  let p1 = s.b.xy + perp * (jit * sin(s.b.w * 6.28));

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let c = corners[vid];
  let px = s18_px();
  let w_max = max(s.a.z, s.b.z);
  let pad_w = max(w_max * 6.2 + px * 4.2, px * 6.8);
  let wp = mix(p0, p1, c.x) + perp * (c.y * pad_w) + dir * ((c.x * 2.0 - 1.0) * pad_w);

  out.pos = vec4<f32>(s18_to_ndc(wp), 0.0, 1.0);
  out.p0 = p0;
  out.p1 = p1;
  out.world = wp;
  out.radii = vec4<f32>(max(s.a.z, px * 0.45), max(s.b.z, px * 0.45), pad_w, px);
  out.info = vec4<f32>(s.m.x, s.m.y, s.m.z, s.m.w);
  out.t_span = vec2<f32>(s.a.w, s.b.w);
  return out;
}

@fragment
fn fs_bolt(in: SegOut) -> @location(0) vec4<f32> {
  let kind = in.info.x;
  let seed = in.info.y;
  let inten = in.info.z;
  let t = s18_time();

  let cd = s18_cap_dist(in.world, in.p0, in.p1, in.radii.x, in.radii.y);
  let dist_abs = max(cd.x + mix(in.radii.x, in.radii.y, cd.y), 0.0);
  let r_loc = mix(in.radii.x, in.radii.y, cd.y);
  let dn = dist_abs / max(r_loc, in.radii.w * 0.5);
  let arc_t = mix(in.t_span.x, in.t_span.y, cd.y);

  let core = exp(-dn * dn * 4.4);
  let inner = exp(-dn * 1.75);
  let halo = exp(-dn * 0.55) * smoothstep(in.radii.z, in.radii.z * 0.2, dist_abs);

  let travel = 0.78 + 0.22 * sin(t * (3.4 + seed * 4.2) - arc_t * 9.0 + seed * 18.0);
  let flick = mix(0.86 + 0.14 * sin(t * 10.5 + seed * 29.0), 0.55 + 0.45 * pow(max(sin(t * 6.2 + seed * 41.0), 0.0), 2.0), step(0.60, seed));
  let pulse = travel * flick * inten * (0.48 + 0.52 * smoothstep(1.0, 0.76, arc_t));

  var halo_col = vec3<f32>(0.22, 0.58, 0.72);
  var inner_col = vec3<f32>(0.76, 1.38, 1.62);
  var core_col = vec3<f32>(4.2, 4.9, 5.5);

  if (kind > 1.5 && kind < 2.5) {
    halo_col = vec3<f32>(0.50, 0.24, 0.68);
    inner_col = vec3<f32>(1.24, 0.78, 1.58);
    core_col = vec3<f32>(4.6, 4.0, 5.2);
  } else if (kind > 2.5) {
    halo_col = vec3<f32>(0.30, 0.72, 0.88);
    inner_col = vec3<f32>(1.02, 1.65, 1.92);
    core_col = vec3<f32>(4.8, 5.3, 5.9);
  }

  let rgb = (halo_col * halo * 0.34 + inner_col * inner * 0.84 + core_col * core * 1.15) * pulse;
  let bloom_a = clamp((core * 0.90 + inner * 0.58 + halo * 0.18) * pulse, 0.0, 1.0);
  return vec4<f32>(rgb, bloom_a);
}

// PASS 3: Weathered crumbling gothic cathedral ruins flanking outer edges (NO harsh horizontal clipping seams!).
fn s18_lancet(lp: vec2<f32>, hw: f32, spring_y: f32, apex_h: f32) -> f32 {
  if (lp.y > spring_y) {
    return hw - abs(lp.x);
  }
  let v = clamp((spring_y - lp.y) / max(apex_h, 1e-4), 0.0, 1.0);
  return hw * pow(max(1.0 - v * v, 0.0), 0.68) - abs(lp.x);
}

fn s18_ruin_pier(p: vec2<f32>, x0: f32, x1: f32, top_y: f32, bot_y: f32, slope: f32, px: f32) -> f32 {
  let yt = top_y + (p.x - x0) * slope;
  let in_x = smoothstep(x0 - px * 1.5, x0 + px * 1.5, p.x) * smoothstep(x1 + px * 1.5, x1 - px * 1.5, p.x);
  let in_y = smoothstep(yt - px * 1.5, yt + px * 1.5, p.y) * smoothstep(bot_y + px * 1.5, bot_y - px * 1.5, p.y);
  return in_x * in_y;
}

fn s18_cathedral_flank(p: vec2<f32>, side_sign: f32, px: f32, t: f32) -> vec4<f32> {
  let xf = 0.5 - p.x * side_sign;
  let is_left = side_sign < 0.0;
  let y = p.y;
  let wear = (bm_vnoise(vec2<f32>(xf * 46.0, y * 46.0)) - 0.5) * 0.0045;
  let crag = s18_ridged(vec2<f32>(xf * 22.0 + side_sign * 3.1, 1.9)) * 0.036
           + bm_vnoise(vec2<f32>(xf * 48.0, side_sign * 7.0)) * 0.014;

  var mass = 0.0;
  var hole = 0.0;
  var rim_acc = 0.0;

  if (is_left) {
    // Stepped crumbling gothic roofline with crenellated breaks & tall slender outer pinnacle (no straight triangle ramp!).
    let step_crag = floor(xf * 38.0) / 38.0;
    let battlement = (bm_hash21(vec2<f32>(step_crag * 19.0, 4.3)) - 0.5) * 0.062;
    let p0 = s18_ruin_pier(vec2<f32>(xf, y), -0.02, 0.130, -0.44 + crag * 1.6 + battlement, 0.78, 1.55, px);
    let p1 = s18_ruin_pier(vec2<f32>(xf, y), 0.105, 0.212, 0.00 + crag * 1.4 + battlement * 0.8, 0.78, 1.10, px);
    let p2 = s18_ruin_pier(vec2<f32>(xf, y), 0.185, 0.278, 0.30 + crag * 1.1, 0.78, 0.65, px);
    let sp0 = s18_lancet(vec2<f32>(xf - 0.036, y - (-0.42)), 0.028, 0.24, 0.28) + wear;
    let sp1 = s18_lancet(vec2<f32>(xf - 0.125, y - (-0.10)), 0.018, 0.18, 0.18) + wear;
    mass = max(max(p0, p1), max(p2, max(smoothstep(-px * 1.5, px * 1.5, sp0) * smoothstep(-0.14, -0.20, y), smoothstep(-px * 1.5, px * 1.5, sp1) * smoothstep(0.10, 0.02, y))));

    let w1 = s18_lancet(vec2<f32>(xf - 0.068, y - (-0.19)), 0.030, 0.14, 0.10) + wear;
    let w1_m = smoothstep(-px * 1.2, px * 1.2, w1) * smoothstep(0.08, 0.04, y);
    let mul1 = smoothstep(0.0046, 0.0020, abs(xf - 0.068)) * smoothstep(-0.18, -0.12, y);
    hole = max(hole, w1_m * (1.0 - mul1));

    let w2 = s18_lancet(vec2<f32>(xf - 0.068, y - 0.16), 0.035, 0.18, 0.11) + wear;
    hole = max(hole, smoothstep(-px * 1.2, px * 1.2, w2) * smoothstep(0.46, 0.42, y));

    let w3 = s18_lancet(vec2<f32>(xf - 0.160, y - 0.15), 0.026, 0.14, 0.09) + wear;
    hole = max(hole, smoothstep(-px * 1.2, px * 1.2, w3) * smoothstep(0.44, 0.40, y));

    let w4 = s18_lancet(vec2<f32>(xf - 0.232, y - 0.42), 0.019, 0.08, 0.06) + wear;
    hole = max(hole, smoothstep(-px * 1.2, px * 1.2, w4) * smoothstep(0.58, 0.54, y));

    rim_acc = smoothstep(0.011, 0.0, abs(w1)) * smoothstep(0.09, 0.03, y) * 0.8
            + smoothstep(0.012, 0.0, abs(w2)) * smoothstep(0.48, 0.42, y) * 0.8
            + smoothstep(0.010, 0.0, abs(w3)) * smoothstep(0.46, 0.40, y) * 0.65
            + smoothstep(0.008, 0.0, abs(w4)) * smoothstep(0.60, 0.54, y) * 0.45
            + smoothstep(0.018, 0.0, abs(xf - 0.132)) * smoothstep(-0.30, -0.18, y) * 0.55
            + smoothstep(0.016, 0.0, abs(xf - 0.210)) * smoothstep(0.10, 0.22, y) * 0.45;
  } else {
    let p0 = s18_ruin_pier(vec2<f32>(xf, y), -0.02, 0.122, -0.18 + crag * 1.0, 0.78, 1.95, px);
    let p1 = s18_ruin_pier(vec2<f32>(xf, y), 0.095, 0.220, 0.34 + crag * 0.8, 0.78, 1.15, px);
    mass = max(p0, p1);

    let r1 = s18_lancet(vec2<f32>(xf - 0.056, y - 0.06), 0.026, 0.14, 0.09) + wear;
    hole = max(hole, smoothstep(-px * 1.2, px * 1.2, r1) * smoothstep(0.34, 0.30, y));
    let r2 = s18_lancet(vec2<f32>(xf - 0.162, y - 0.44), 0.022, 0.09, 0.075) + wear;
    hole = max(hole, smoothstep(-px * 1.2, px * 1.2, r2) * smoothstep(0.64, 0.60, y));

    rim_acc = smoothstep(0.010, 0.0, abs(r1)) * smoothstep(0.36, 0.30, y) * 0.75
            + smoothstep(0.009, 0.0, abs(r2)) * smoothstep(0.66, 0.60, y) * 0.50
            + smoothstep(0.016, 0.0, abs(xf - 0.122)) * smoothstep(0.05, 0.16, y) * 0.50;
  }

  let cov = clamp(mass * (1.0 - hole), 0.0, 1.0);
  // Deep weathered ashlar masonry bathed in cold nocturnal indigo-slate shadow.
  let mortar_h = bm_aa_box_periodic(y * 44.0 + bm_vnoise(vec2<f32>(xf * 18.0, 1.2)) * 0.20, 44.0 * px * 1.3, 0.09);
  let mortar_v = bm_aa_box_periodic(xf * 34.0 + floor(y * 44.0) * 0.5, 34.0 * px * 1.3, 0.06);
  let stone_n = bm_fbm4(vec2<f32>(xf * 28.0 + side_sign * 4.0, y * 20.0));
  let mortar = max(mortar_h, mortar_v * 0.65);
  let base_stone = mix(vec3<f32>(0.0020, 0.0026, 0.0040), vec3<f32>(0.014, 0.018, 0.023), stone_n) * (1.0 - mortar * 0.58);

  let rim_col = mix(vec3<f32>(0.16, 0.25, 0.34), vec3<f32>(0.36, 0.50, 0.60), smoothstep(-0.2, 0.5, y));
  let stone = base_stone + rim_col * clamp(rim_acc, 0.0, 1.2) * (0.14 + 0.05 * sin(t * 1.1 + y * 2.5)) * (0.5 + 0.5 * stone_n);

  let fog_fade = smoothstep(0.07, 0.30, xf) * 0.52;
  let col = mix(stone, vec3<f32>(0.007, 0.012, 0.020), fog_fade);
  return vec4<f32>(col * cov, cov);
}

@fragment
fn fs_ruins_mid(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let min_d = min(res.x, res.y);
  let p = (in.uv - vec2<f32>(0.5)) * (res / min_d);
  let px = 1.0 / min_d;
  let t = s18_time();

  let left_r = s18_cathedral_flank(p, -1.0, px, t);
  let right_r = s18_cathedral_flank(p, 1.0, px, t);

  // Subtle jagged distant ruined nave floor silhouette rising gently near bottom border.
  let floor_y = 0.66 + 0.032 * sin(p.x * 13.0 + 0.7) + 0.024 * s18_ridged(vec2<f32>(p.x * 22.0, 4.1));
  let floor_cov = smoothstep(floor_y - px * 2.2, floor_y + px * 2.2, p.y)
                * (1.0 - exp(-abs(p.x) * 16.0) * 0.55);
  let floor_n = bm_fbm4(vec2<f32>(p.x * 22.0, (p.y - 0.60) * 36.0));
  let floor_col = mix(vec3<f32>(0.0022, 0.0030, 0.0046), vec3<f32>(0.015, 0.025, 0.034), floor_n)
                + vec3<f32>(0.06, 0.14, 0.19) * exp(-abs(p.x) * 9.5) * smoothstep(0.75, 0.65, p.y) * 0.55;

  var out_rgb = left_r.rgb;
  var out_a = left_r.a;
  out_rgb = right_r.rgb + out_rgb * (1.0 - right_r.a);
  out_a = right_r.a + out_a * (1.0 - right_r.a);
  out_rgb = floor_col * floor_cov + out_rgb * (1.0 - floor_cov);
  out_a = floor_cov + out_a * (1.0 - floor_cov);

  return vec4<f32>(out_rgb, clamp(out_a, 0.0, 1.0));
}

// PASS 4: Monumental sculpted obsidian shadow-root tendrils & gnarled dead gothic oak.
@vertex
fn vs_tendril(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SegOut {
  var out: SegOut;
  let s = tendrils[iid];
  let t = s18_time();
  let kind = s.m.x;
  let seed = s.m.y;

  let amp = select(0.0035, 0.0085, kind < 0.5 || kind > 2.5);
  let sw0 = sin(t * (0.72 + seed * 0.45) + s.a.w * 4.2 + seed * 11.0) * amp * s.a.w;
  let sw1 = sin(t * (0.72 + seed * 0.45) + s.b.w * 4.2 + seed * 11.0) * amp * s.b.w;
  let p0 = s.a.xy + vec2<f32>(sw0, sw0 * 0.28);
  let p1 = s.b.xy + vec2<f32>(sw1, sw1 * 0.28);

  let d = p1 - p0;
  let len = max(length(d), 1e-5);
  let dir = d / len;
  let perp = vec2<f32>(-dir.y, dir.x);
  let px = s18_px();
  let w_max = max(s.a.z, s.b.z);
  let pad_w = w_max + px * 2.4;

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let c = corners[vid];
  let wp = mix(p0, p1, c.x) + perp * (c.y * pad_w) + dir * ((c.x * 2.0 - 1.0) * pad_w);

  out.pos = vec4<f32>(s18_to_ndc(wp), 0.0, 1.0);
  out.p0 = p0;
  out.p1 = p1;
  out.world = wp;
  out.radii = vec4<f32>(s.a.z, s.b.z, pad_w, px);
  out.info = vec4<f32>(kind, seed, s.m.z, s.m.w);
  out.t_span = vec2<f32>(s.a.w, s.b.w);
  return out;
}

@fragment
fn fs_tendril(in: SegOut) -> @location(0) vec4<f32> {
  let kind = in.info.x;
  let seed = in.info.y;
  let depth = in.info.z;
  let px = in.radii.w;
  let t = s18_time();

  let cd = s18_cap_dist(in.world, in.p0, in.p1, in.radii.x, in.radii.y);
  let cov = smoothstep(px * 1.15, -px * 0.95, cd.x);
  if (cov <= 0.001) {
    discard;
  }

  let arc_t = mix(in.t_span.x, in.t_span.y, cd.y);
  let cx = clamp(cd.z, -1.0, 1.0);
  let nz = sqrt(max(1.0 - cx * cx, 0.0));
  let ba = in.p1 - in.p0;
  let len = max(length(ba), 1e-5);
  let perp = vec2<f32>(-ba.y, ba.x) / len;

  let bark = bm_fbm4(vec2<f32>(arc_t * 34.0 + seed * 9.0, cx * 3.8 + seed * 4.0));
  let ridge = s18_ridged(vec2<f32>(arc_t * 18.0 - seed * 5.0, cx * 5.0));

  let rift_pt = vec2<f32>(-0.024, clamp(in.world.y, -0.50, 0.42));
  let to_rift = rift_pt - in.world;
  let d_rift = length(to_rift);
  let l_dir = to_rift / max(d_rift, 1e-4);

  // Ultra-tight razor silk Fresnel rim ONLY on edges kissing the rift light; interiors stay heavy sumi-obsidian!
  let edge_align = dot(perp * sign(cx + 1e-5), l_dir);
  let fresnel = pow(clamp(1.0 - nz, 0.0, 1.0), 4.4);
  let back_lit = clamp(0.08 + edge_align * 0.92, 0.0, 1.0) * fresnel;
  let near_rift = exp(-d_rift * 6.8);

  var base_col = vec3<f32>(0.0006, 0.0007, 0.0013)
               + vec3<f32>(0.008, 0.011, 0.015) * ridge * nz * (0.16 + 0.84 * near_rift);
  if (kind > 1.5 && kind < 2.5) {
    let oak_lit = clamp(0.28 + (-in.world.x + 0.40) * 1.15, 0.0, 1.0);
    base_col = vec3<f32>(0.0018, 0.0020, 0.0024)
             + vec3<f32>(0.048, 0.042, 0.036) * (bark * 0.5 + ridge * 0.5) * nz * oak_lit;
  }

  let orchid_mix = smoothstep(0.20, 0.04, d_rift) * 0.60;
  let rim_col = mix(vec3<f32>(0.42, 0.86, 1.00), vec3<f32>(0.82, 0.60, 1.04), orchid_mix);
  let near_cyan = exp(-length((in.world - vec2<f32>(0.24, -0.34)) * 3.2) * 1.5)
                + exp(-length((in.world - vec2<f32>(-0.22, 0.34)) * 3.0) * 1.5);
  let rim_str = select(0.65, 1.55, depth > 0.5) * clamp(near_rift + near_cyan * 0.55, 0.0, 1.35) * (0.86 + 0.14 * sin(t * 1.8 + seed * 10.0));
  let kind_mul = select(1.0, 0.38, kind > 1.5 && kind < 2.5);

  let col = base_col + rim_col * back_lit * rim_str * kind_mul * (0.45 + 0.55 * bark);
  return vec4<f32>(col * cov, cov);
}

// PASS 6: Crisp tiny drifting ash & glowing void motes (strictly outside pitch-obsidian tear!).
@vertex
fn vs_mote(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> MoteOut {
  var out: MoteOut;
  let fi = f32(iid);
  let h0 = bm_hash22(vec2<f32>(fi * 0.137, fi * 0.719 + 3.1));
  let h1 = bm_hash22(vec2<f32>(fi * 0.413 + 9.2, fi * 0.281));
  let t = s18_time();

  let is_hero = h1.y > 0.90;
  let base_r = mix(0.11, 0.62, pow(h0.x, 0.72));
  let speed = mix(0.03, 0.12, h1.x);
  let ang = h0.y * BM_TAU + t * speed * select(1.0, -0.65, h1.x > 0.5);
  let drift_y = sin(t * (0.24 + h0.x * 0.28) + fi) * 0.025;
  let center = vec2<f32>(-0.024, -0.04);
  let mp = center + vec2<f32>(cos(ang) * base_r * 0.76, sin(ang) * base_r * 1.18 + drift_y);

  let px = s18_px();
  let sz = mix(px * 0.90, px * 2.05, pow(h0.x * h1.x, 1.8)) * select(1.0, 1.40, is_hero);

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0), vec2<f32>(-1.0, 1.0)
  );
  let c = corners[vid];
  let wp = mp + c * sz;

  let tw = 0.45 + 0.55 * sin(t * (1.8 + h1.y * 4.2) + fi * 2.7);
  let rift_d = length(vec2<f32>((mp.x + 0.024) / 0.11, (mp.y + 0.04) / 0.48));
  let out_void = smoothstep(0.95, 1.35, rift_d);
  let alpha = mix(0.20, 0.85, h1.x) * tw * out_void;

  out.pos = vec4<f32>(s18_to_ndc(wp), 0.0, 1.0);
  out.local = c;
  out.info = vec4<f32>(h0.x, alpha, tw, select(0.0, 1.0, is_hero));
  return out;
}

@fragment
fn fs_mote(in: MoteOut) -> @location(0) vec4<f32> {
  let d = length(in.local);
  if (d > 1.0) {
    discard;
  }
  let core = exp(-d * d * 9.5);
  let halo = exp(-d * d * 3.0) * 0.22;
  let tint = mix(vec3<f32>(0.68, 0.92, 1.12), vec3<f32>(0.94, 0.74, 1.15), in.info.x);
  let lum = mix(1.0, 2.8, in.info.w) * in.info.y;
  return vec4<f32>(tint * (core + halo) * lum, clamp((core + halo) * in.info.y * 0.85, 0.0, 1.0));
}
