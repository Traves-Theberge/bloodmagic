// SPDX-License-Identifier: MIT
// Study 45 — weeping_slate_bust (CD-45 cd6: chiseled chiaroscuro classical slate bust, deep eye sockets, open monumental cavern void, zero unibrow/caterpillar brows).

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

struct FsOut {
  @location(0) color: vec4<f32>,
  @location(1) bloom_mask: vec4<f32>,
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

const LOOP_T: f32 = 4.8;
const HEAD_PIVOT: vec2<f32> = vec2<f32>(0.512, 0.292);
const HEAD_TILT: f32 = 0.242;

fn to_head(uv: vec2<f32>, asp: f32) -> vec2<f32> {
  let d = vec2<f32>((uv.x - HEAD_PIVOT.x) * asp, uv.y - HEAD_PIVOT.y);
  let c = cos(HEAD_TILT);
  let s = sin(HEAD_TILT);
  return vec2<f32>(c * d.x - s * d.y, s * d.x + c * d.y);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn fnoise3(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  var norm = 0.0;
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * bm_vnoise3(p);
    norm = norm + amp;
    p = vec3<f32>(
      p.x * 1.62 - p.z * 1.24 + 3.1,
      p.y * 2.07 + 7.3,
      p.x * 1.24 + p.z * 1.62 - 2.7
    );
    amp = amp * 0.5;
  }
  return acc / norm;
}

// Hash-jittered organic circular erosion micro-pits (ZERO cubic lattice '+' crosses!)
fn micro_pits(p_in: vec2<f32>, scale: f32, seed: f32) -> f32 {
  let p = rot2(p_in, 0.53) * scale;
  let i = floor(p);
  let f = fract(p);
  var dmin = 1.0;
  var hit_id = 0.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let rnd = bm_hash22(i + g + vec2<f32>(seed, seed * 1.7));
      let off = g + 0.18 + 0.64 * rnd - f;
      let d = length(off);
      if (d < dmin) {
        dmin = d;
        hit_id = bm_hash21(i + g + vec2<f32>(seed * 3.1, 7.2));
      }
    }
  }
  let rad = mix(0.06, 0.24, hit_id * hit_id);
  let pit_on = smoothstep(0.42, 0.68, hit_id);
  return (1.0 - smoothstep(rad * 0.35, rad, dmin)) * pit_on;
}

// Natural wet jagged volcanic basalt boulders (ridged warped FBM + stepped terraces, NO zebra stripes or grid lines!)
fn basalt_relief(p: vec2<f32>) -> vec2<f32> {
  let q0 = rot2(p, 0.24);
  let w = vec2<f32>(
    fnoise3(vec3<f32>(q0 * 4.8, 1.4)) - 0.5,
    fnoise3(vec3<f32>(q0 * 4.8, 6.1)) - 0.5
  );
  let q = q0 + w * 0.28;
  let b1 = 1.0 - abs(fnoise3(vec3<f32>(q * vec2<f32>(6.4, 8.8), 2.1)) * 2.0 - 1.0);
  let b2 = 1.0 - abs(fnoise3(vec3<f32>(rot2(q, 0.78) * vec2<f32>(13.0, 11.0), 4.7)) * 2.0 - 1.0);
  let b3 = 1.0 - abs(fnoise3(vec3<f32>(rot2(q, -0.62) * vec2<f32>(25.0, 29.0), 7.3)) * 2.0 - 1.0);
  let raw = b1 * 0.40 + b2 * 0.30 + b3 * 0.18 + fnoise3(vec3<f32>(p * 12.0, 4.1)) * 0.12;
  let stepped = mix(raw, (floor(raw * 4.5) + smoothstep(0.22, 0.78, fract(raw * 4.5))) * 0.222, 0.32);
  let grit = fnoise3(vec3<f32>(rot2(p, 0.91) * 78.0, 3.8));
  let h = stepped * 0.92 + grit * 0.08;
  let ao = clamp(0.46 + 0.54 * smoothstep(0.06, 0.78, raw) * (0.76 + 0.24 * grit), 0.18, 1.0);
  return vec2<f32>(h, ao);
}

// Sleek hooded classical almond eye aperture
fn eye_almond_sdf(lp: vec2<f32>, side: f32) -> vec4<f32> {
  let lx = lp.x * side;
  let ly = lp.y + lx * 0.055;
  let hw = 0.068;
  let u = clamp(lx / hw, -1.0, 1.0);
  let t2 = max(1.0 - u * u, 0.0);
  let taper = pow(t2, 0.80);
  let y_top = -0.0205 * taper * (1.0 - 0.10 * u) - 0.0020 * t2;
  let y_bot = 0.0195 * taper * (1.0 + 0.08 * u);
  let d_y = max(y_top - ly, ly - y_bot);
  let dx = abs(lx) - hw;
  let sdf = select(max(d_y, dx), length(vec2<f32>(dx, max(d_y, 0.0))), dx > 0.0);
  return vec4<f32>(sdf, ly - y_top, y_bot - ly, lx);
}

struct BustSample {
  mask: f32,
  h: f32,
  ao: f32,
  pit: f32,
  crown: f32,
  brow: f32,
  socket: f32,
  nostril: f32,
  lip: f32,
};

fn eval_bust(hp: vec2<f32>) -> BustSample {
  var b: BustSample;
  let cx = hp.x - 0.008;
  let y = hp.y;

  // Sculpted classical ovoid cranium tapering along jaw & jagged weathered crown silhouette
  let rx = mix(0.240, 0.256, smoothstep(-0.18, -0.01, y))
         - 0.056 * smoothstep(0.05, 0.24, y)
         - 0.036 * smoothstep(-0.13, -0.26, y);
  let ry = select(0.292, 0.258, y < -0.01);
  let ov_p = vec2<f32>(cx / max(rx, 0.08), (y + 0.004) / ry);
  let ov_d = length(ov_p) - 1.0;

  let crag_n = fnoise3(vec3<f32>(rot2(hp, 0.35) * 10.5, 1.7));
  let crag_f = fnoise3(vec3<f32>(rot2(hp, -0.58) * 24.0, 4.3));
  let crag_s = 1.0 - abs(fnoise3(vec3<f32>(rot2(hp, 0.14) * 18.0, 7.1)) * 2.0 - 1.0);
  let top_w = smoothstep(-0.02, -0.15, y);
  let ear_lump = exp(-bm_sq((y + 0.05) / 0.08)) * smoothstep(0.18, 0.26, abs(cx)) * (crag_n - 0.35) * 0.09;
  let horn_l = exp(-bm_sq((cx + 0.152) / 0.036)) * 0.110;
  let horn_c = exp(-bm_sq((cx + 0.020) / 0.045)) * 0.068 * smoothstep(0.3, 0.8, crag_s);
  let horn_r = exp(-bm_sq((cx - 0.125) / 0.040)) * 0.125;
  let sil_disp = ((crag_n - 0.5) * 0.12 + (crag_f - 0.5) * 0.045) * (0.20 + 0.80 * top_w)
               - horn_l - horn_c - horn_r - ear_lump;
  let d_sil = ov_d + sil_disp;
  b.mask = 1.0 - smoothstep(-0.008, 0.012, d_sil);

  // Broad convex sculptural head dome with chiseled temple & sub-cheek hollows
  let r2 = clamp(dot(ov_p, ov_p), 0.0, 1.0);
  let dome = sqrt(max(1.0 - r2 * 0.90, 0.0));
  var h = dome * 0.295;
  var ao = smoothstep(0.0, 0.32, dome) * 0.76 + 0.24;

  // Temporal plane flattening & slight hollowing beside brow
  let temple = (exp(-bm_sq((cx + 0.195) / 0.055)) + exp(-bm_sq((cx - 0.195) / 0.055))) * exp(-bm_sq((y + 0.06) / 0.085));
  h = h - temple * 0.034;
  ao = ao * (1.0 - temple * 0.34);

  // Subtle forehead eminence above glabella (broken asymmetrically so it's chiseled stone, not a smooth egg!)
  let fh = exp(-bm_sq((y + 0.100) / 0.052)) * exp(-bm_sq(cx / 0.155));
  h = h + fh * 0.040;

  // Jagged eroded crown stone cap — NO smooth horizontal unibrow stripe!
  let cap_edge = -0.128 + 0.044 * (crag_n - 0.5) + 0.024 * (crag_f - 0.5) + 0.014 * sin(cx * 16.0 + 0.9);
  let cap_m = smoothstep(cap_edge + 0.042, cap_edge - 0.030, y);
  let ch_w = fnoise3(vec3<f32>(rot2(hp, 0.18) * 11.0, 2.5));
  let cr1 = 1.0 - abs(fnoise3(vec3<f32>(cx * 11.5 + ch_w * 0.95, y * 20.0 + ch_w * 1.1, 3.1)) * 2.0 - 1.0);
  let cr2 = 1.0 - abs(fnoise3(vec3<f32>(rot2(hp, -0.45) * vec2<f32>(19.0, 26.0), 6.2)) * 2.0 - 1.0);
  let chunks = (cr1 * cr1) * 0.58 + (cr2 * cr2) * 0.42;
  let crown_lip = exp(-bm_sq((y - (cap_edge - 0.008)) / 0.020)) * smoothstep(0.24, 0.05, abs(cx)) * (0.35 + 0.65 * cr1);
  let crown_under = exp(-bm_sq((y - (cap_edge + 0.016)) / 0.015)) * smoothstep(0.22, 0.05, abs(cx)) * (0.25 + 0.75 * (1.0 - crag_n));
  h = h + cap_m * (0.018 + 0.066 * chunks) + crown_lip * 0.020;
  ao = ao * (1.0 - crown_under * 0.12 - cap_m * (1.0 - smoothstep(0.10, 0.72, cr1)) * 0.28);
  b.crown = cap_m;

  // Chiseled subtle classical brow ridges — NO dark caterpillar barcode stripes!
  let side_x = hp.x - 0.008;
  let abx = abs(side_x);
  let brow_t = clamp((abx - 0.032) / 0.172, 0.0, 1.0);
  let brow_y = -0.050 - 0.021 * sin(brow_t * BM_PI * 0.88) + 0.010 * smoothstep(0.70, 1.0, brow_t);
  let brow_taper = sin(brow_t * BM_PI);
  let brow_span = smoothstep(0.028, 0.050, abx) * (1.0 - smoothstep(0.178, 0.210, abx));
  let brow_bone = exp(-bm_sq((y - brow_y) / 0.018)) * brow_span;
  h = h + brow_bone * 0.046;

  // Fine soft carved stone eyebrow texture (subtle chisel marks tapering naturally at tips)
  let br_p = rot2(vec2<f32>(abx, y - brow_y), 0.30);
  let s_n = fnoise3(vec3<f32>(br_p * vec2<f32>(96.0, 185.0), 7.2));
  let s_hair = smoothstep(0.10, 0.90, sin(abx * 420.0 - (y - brow_y) * 260.0 + s_n * 2.9) * 0.5 + 0.5);
  let brow_thick = mix(0.0032, 0.0062, brow_taper);
  let brow_env = exp(-bm_sq((y - (brow_y + 0.006)) / brow_thick)) * brow_span * (0.45 + 0.55 * brow_taper);
  let brow_hair = brow_env * (0.58 + 0.42 * s_hair);
  h = h - brow_hair * 0.0032;
  ao = ao * (1.0 - brow_hair * 0.38);
  b.brow = brow_hair;

  // Deep brooding classical orbital sockets + inner brow-to-nose shadow triangle!
  let el_c = vec2<f32>(-0.114, 0.002);
  let er_c = vec2<f32>(0.128, 0.002);
  let dl = (hp - el_c) * vec2<f32>(0.90, 1.40);
  let dr = (hp - er_c) * vec2<f32>(0.90, 1.40);
  let sock = max(exp(-dot(dl, dl) / 0.0068), exp(-dot(dr, dr) / 0.0068));
  let inner_tri_l = exp(-dot((hp - vec2<f32>(-0.064, -0.022)) * vec2<f32>(1.15, 1.35), (hp - vec2<f32>(-0.064, -0.022)) * vec2<f32>(1.15, 1.35)) / 0.0036);
  let inner_tri_r = exp(-dot((hp - vec2<f32>(0.078, -0.022)) * vec2<f32>(1.15, 1.35), (hp - vec2<f32>(0.078, -0.022)) * vec2<f32>(1.15, 1.35)) / 0.0036);
  let inner_tri = max(inner_tri_l, inner_tri_r);
  h = h - sock * 0.096 - inner_tri * 0.032;
  ao = ao * (1.0 - sock * 0.64 - inner_tri * 0.36);
  b.socket = clamp(sock + inner_tri * 0.35, 0.0, 1.0);

  // Hooded upper eyelids & sculpted lower lid rims with deep dark aperture pocket
  let al_l = eye_almond_sdf(hp - el_c, -1.0);
  let al_r = eye_almond_sdf(hp - er_c, 1.0);
  let span_l = 1.0 - smoothstep(0.058, 0.076, abs(al_l.w));
  let span_r = 1.0 - smoothstep(0.058, 0.076, abs(al_r.w));
  let ufold_l = exp(-bm_sq((al_l.y + 0.009) / 0.0080)) * span_l;
  let ufold_r = exp(-bm_sq((al_r.y + 0.009) / 0.0080)) * span_r;
  let lrim_l = exp(-bm_sq((al_l.z + 0.007) / 0.0068)) * span_l;
  let lrim_r = exp(-bm_sq((al_r.z + 0.007) / 0.0068)) * span_r;
  let crease_l = exp(-bm_sq((al_l.y + 0.019) / 0.0046)) * span_l;
  let crease_r = exp(-bm_sq((al_r.y + 0.019) / 0.0046)) * span_r;
  let lash_sock_l = exp(-bm_sq(max(al_l.x, 0.0) / 0.010)) * smoothstep(-0.003, 0.002, al_l.x) * span_l;
  let lash_sock_r = exp(-bm_sq(max(al_r.x, 0.0) / 0.010)) * smoothstep(-0.003, 0.002, al_r.x) * span_r;
  h = h + (ufold_l + ufold_r) * 0.034 + (lrim_l + lrim_r) * 0.026 - (crease_l + crease_r) * 0.022;
  ao = ao * (1.0 - (crease_l + crease_r) * 0.74 - (lash_sock_l + lash_sock_r) * 0.56);

  // Chiseled high zygomatic cheekbones + sculpted lower-cheek buccal hollows!
  let cl_p = (hp - vec2<f32>(-0.140, 0.082)) * vec2<f32>(0.88, 1.25);
  let cr_p = (hp - vec2<f32>(0.152, 0.078)) * vec2<f32>(0.88, 1.25);
  h = h + (exp(-dot(cl_p, cl_p) / 0.0095) + exp(-dot(cr_p, cr_p) / 0.0095)) * 0.068;
  let hol_l = exp(-dot((hp - vec2<f32>(-0.158, 0.148)) * vec2<f32>(1.05, 1.1), (hp - vec2<f32>(-0.158, 0.148)) * vec2<f32>(1.05, 1.1)) / 0.0085);
  let hol_r = exp(-dot((hp - vec2<f32>(0.168, 0.144)) * vec2<f32>(1.05, 1.1), (hp - vec2<f32>(0.168, 0.144)) * vec2<f32>(1.05, 1.1)) / 0.0085);
  let nasolab_l = exp(-bm_sq((hp.x + 0.078 + (y - 0.13) * 0.42) / 0.015)) * smoothstep(0.08, 0.13, y) * (1.0 - smoothstep(0.18, 0.23, y));
  let nasolab_r = exp(-bm_sq((hp.x - 0.104 - (y - 0.13) * 0.42) / 0.015)) * smoothstep(0.08, 0.13, y) * (1.0 - smoothstep(0.18, 0.23, y));
  h = h - (hol_l + hol_r) * 0.044 - (nasolab_l + nasolab_r) * 0.016;
  ao = ao * (1.0 - (hol_l + hol_r) * 0.42 - (nasolab_l + nasolab_r) * 0.28);

  // Smooth sculpted classical nose — luminous rounded bridge, plump tip, curved alae, dark teardrop nostrils
  let n_cx = hp.x - mix(0.006, 0.016, smoothstep(-0.025, 0.105, y));
  let b_top = smoothstep(-0.048, 0.005, y);
  let b_bot = 1.0 - smoothstep(0.088, 0.128, y);
  let b_w = mix(0.026, 0.036, smoothstep(-0.02, 0.10, y));
  let b_prof = mix(0.034, 0.108, smoothstep(-0.032, 0.106, y));
  let bridge = exp(-bm_sq(n_cx / b_w)) * b_top * b_bot * b_prof;
  let tip_d = (hp - vec2<f32>(0.016, 0.106)) * vec2<f32>(0.90, 1.12);
  let tip = exp(-dot(tip_d, tip_d) / 0.00175);
  let ala_l = exp(-dot((hp - vec2<f32>(-0.030, 0.122)) * vec2<f32>(1.05, 1.25), (hp - vec2<f32>(-0.030, 0.122)) * vec2<f32>(1.05, 1.25)) / 0.00086);
  let ala_r = exp(-dot((hp - vec2<f32>(0.062, 0.120)) * vec2<f32>(1.05, 1.25), (hp - vec2<f32>(0.062, 0.120)) * vec2<f32>(1.05, 1.25)) / 0.00086);
  let columella = exp(-bm_sq((hp.x - 0.017) / 0.010)) * exp(-bm_sq((y - 0.128) / 0.012));
  let n_under = exp(-bm_sq((y - 0.144) / 0.013)) * exp(-bm_sq(n_cx / 0.052));
  h = h + bridge + tip * 0.074 + (ala_l + ala_r) * 0.048 + columella * 0.022 - n_under * 0.015;
  ao = ao * (1.0 - n_under * 0.25);

  let nl_p = rot2(hp - vec2<f32>(-0.009, 0.129), -0.50) * vec2<f32>(1.0, 2.05);
  let nr_p = rot2(hp - vec2<f32>(0.044, 0.127), 0.50) * vec2<f32>(1.0, 2.05);
  let nostril = clamp(max(exp(-dot(nl_p, nl_p) / 0.00014), exp(-dot(nr_p, nr_p) / 0.00014)), 0.0, 1.0);
  h = h - nostril * 0.054;
  ao = ao * (1.0 - nostril * 0.90);
  b.nostril = nostril;

  let n_wall = (exp(-bm_sq((n_cx + 0.040) / 0.016)) + exp(-bm_sq((n_cx - 0.040) / 0.016)))
             * smoothstep(-0.02, 0.08, y) * (1.0 - smoothstep(0.095, 0.125, y));
  ao = ao * (1.0 - n_wall * 0.26);

  // Philtrum & carved upper lip Cupid's bow emerging cleanly above waterline
  let ph_x = hp.x - 0.018;
  let ph_m = exp(-bm_sq(ph_x / 0.010)) * smoothstep(0.136, 0.150, y) * (1.0 - smoothstep(0.172, 0.186, y));
  let ph_col = exp(-bm_sq((abs(ph_x) - 0.016) / 0.0065)) * smoothstep(0.138, 0.152, y) * (1.0 - smoothstep(0.172, 0.186, y));
  h = h - ph_m * 0.014 + ph_col * 0.010;
  ao = ao * (1.0 - ph_m * 0.34);

  let lx = hp.x - 0.018;
  let bow = 0.006 * exp(-bm_sq(lx / 0.015)) - 0.004 * exp(-bm_sq((abs(lx) - 0.022) / 0.013));
  let lip_top = 0.180 + bow + 0.018 * (lx * lx / 0.0065);
  let lip_bot = 0.214 + 0.012 * (lx * lx / 0.0075);
  let lip_span = 1.0 - smoothstep(0.068, 0.100, abs(lx));
  let lip_m = smoothstep(lip_top - 0.005, lip_top + 0.004, y) * smoothstep(lip_bot + 0.006, lip_bot - 0.003, y) * lip_span;
  let lip_dome = sin(clamp((y - lip_top) / max(lip_bot - lip_top, 0.01), 0.0, 1.0) * BM_PI);
  h = h + lip_m * (0.038 * lip_dome);
  ao = ao * (1.0 - exp(-bm_sq((y - lip_top) / 0.0040)) * lip_span * 0.34);
  b.lip = lip_m;

  let slit = exp(-bm_sq((y - (lip_bot + 0.001)) / 0.0062)) * (1.0 - smoothstep(0.048, 0.076, abs(lx)));
  h = h - slit * 0.032;
  ao = ao * (1.0 - slit * 0.86);

  // Hash-jittered organic circular slate micro-pits (ZERO '+' pixel crosses!) + mineral stone grain
  let pit_a = micro_pits(hp, 46.0, 1.3);
  let pit_b = micro_pits(rot2(hp, -0.82), 84.0, 4.9);
  let p_clump = fnoise3(vec3<f32>(rot2(hp, 0.29) * 20.0, 9.1));
  let cheek_zone = (0.35 + 0.65 * smoothstep(0.018, 0.065, abs(n_cx))) * (1.0 - sock * 0.55) * (1.0 - cap_m * 0.35);
  let pit = clamp((pit_a * 0.72 + pit_b * 0.55) * cheek_zone * (0.45 + 0.55 * p_clump), 0.0, 1.0);

  let stone_micro = (fnoise3(vec3<f32>(rot2(hp, 0.64) * 52.0, 8.4)) - 0.5) * 0.011;
  let stone_broad = (fnoise3(vec3<f32>(rot2(hp, -0.41) * 14.0, 3.2)) - 0.5) * 0.016;
  let stone_chisel = (1.0 - abs(fnoise3(vec3<f32>(rot2(hp, 0.22) * vec2<f32>(22.0, 18.0), 5.6)) * 2.0 - 1.0) - 0.5) * 0.008;
  h = h + stone_micro + stone_broad + stone_chisel - pit * 0.0068;
  ao = ao * (1.0 - pit * 0.50);

  b.h = h;
  b.ao = clamp(ao, 0.04, 1.0);
  b.pit = pit;
  return b;
}

// Natural wet basalt/slate grotto rocks (tucked seamlessly around crown to eliminate vertical void strips!)
fn eval_rock_group(uv: vec2<f32>, asp: f32) -> vec4<f32> {
  let p = vec2<f32>(uv.x * asp, uv.y);
  let rel = basalt_relief(p * 1.15);
  let n_warp = fnoise3(vec3<f32>(p * 6.2, 1.7));

  // 1) Low recessed shadowy top-left grotto shoulder — leaves dark obsidian void around upper crown!
  let tl_edge = 0.16 - 0.18 * uv.y + 0.04 * sin(uv.y * 19.0) + 0.04 * (n_warp - 0.5);
  let tl = (1.0 - smoothstep(tl_edge - 0.018, tl_edge + 0.018, uv.x)) * (1.0 - smoothstep(0.16, 0.24, uv.y));

  // 2) Far-right distant low cliff shoulder — leaves dark obsidian void flanking right temple & crown!
  let tr_edge = 0.87 + 0.10 * uv.y + 0.035 * cos(uv.y * 15.0) - 0.04 * (n_warp - 0.5);
  let tr = smoothstep(tr_edge - 0.018, tr_edge + 0.018, uv.x) * (1.0 - smoothstep(0.32, 0.42, uv.y));

  // 3) Mid-left wet rocky bank sloping gently down to waterline (pulled cleanly left of cheek!)
  let ml_top = 0.31 + 0.21 * pow(clamp(uv.x / 0.26, 0.0, 1.0), 1.3) + 0.022 * sin(uv.x * 26.0) + 0.03 * (n_warp - 0.5);
  let ml_right = 0.25 - 0.14 * max(uv.y - 0.42, 0.0) + 0.032 * (rel.x - 0.45);
  let ml_bot = 0.495 + 0.012 * sin(uv.x * 32.0) + 0.01 * (n_warp - 0.5);
  let ml = smoothstep(ml_top - 0.012, ml_top + 0.010, uv.y)
         * (1.0 - smoothstep(ml_right - 0.012, ml_right + 0.012, uv.x))
         * (1.0 - smoothstep(ml_bot - 0.008, ml_bot + 0.008, uv.y));

  // 4) Small wet emerging pool boulder mid-left (0.098, 0.534)
  let sb_d = (uv - vec2<f32>(0.098, 0.534)) / vec2<f32>(0.070, 0.024);
  let sb = 1.0 - smoothstep(0.84, 1.02, length(sb_d) + (rel.x - 0.45) * 0.28);

  // 5) Mid-right jagged foreground slate bank — clear of upper lip & right nostril wing!
  let mr_slope = 0.536 - 0.26 * pow(clamp((uv.x - 0.562) / 0.438, 0.0, 1.0), 0.78)
               + 0.020 * sin(uv.x * 38.0 + 0.4)
               + 0.028 * (rel.x - 0.45);
  let mr_bot = 0.542 + 0.056 * smoothstep(0.56, 0.90, uv.x) + 0.014 * sin(uv.x * 28.0);
  let mr_left = 0.562 + 0.032 * (n_warp - 0.5);
  let mr = smoothstep(mr_left - 0.012, mr_left + 0.012, uv.x)
         * smoothstep(mr_slope - 0.010, mr_slope + 0.008, uv.y)
         * (1.0 - smoothstep(mr_bot - 0.009, mr_bot + 0.009, uv.y));

  // 6) Low foreground jagged slate boulder lip along bottom-left pool rim
  let bf_top = 0.916 + 0.056 * pow(abs((uv.x - 0.25) / 0.34), 1.55)
             + 0.016 * sin(uv.x * 32.0 + 1.0)
             + 0.024 * (rel.x - 0.45);
  let bf_span = smoothstep(0.03, 0.085, uv.x) * (1.0 - smoothstep(0.56, 0.66, uv.x));
  let bf = smoothstep(bf_top - 0.009, bf_top + 0.007, uv.y) * bf_span;

  let m = clamp(max(max(max(tl, tr), max(ml, mr)), max(sb, bf)), 0.0, 1.0);
  let fg_boost = max(mr * 0.20, bf * 0.28 + sb * 0.16);
  let h = rel.x * 0.24 + fg_boost;
  let near_water = max(sb, max(mr * smoothstep(mr_bot - 0.042, mr_bot, uv.y), ml * smoothstep(ml_bot - 0.042, ml_bot, uv.y)));
  return vec4<f32>(m, h, rel.y, near_water);
}

fn rock_h_only(uv: vec2<f32>, asp: f32) -> f32 {
  return eval_rock_group(uv, asp).y;
}

// Viscous tapered liquid-ruby tear strand hugging the carved stone cheek
fn eval_tear_strand(uv: vec2<f32>, asp: f32, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, r0: f32, r1: f32, phase: f32, stone_h: f32, flow_id: f32) -> vec3<f32> {
  let p = vec2<f32>(uv.x * asp, uv.y);
  let pa = vec2<f32>(a.x * asp, a.y);
  let pb = vec2<f32>(b.x * asp, b.y);
  let pc = vec2<f32>(c.x * asp, c.y);
  let res = bm_sd_qbezier(p, pa, pb, pc);
  let d = res.x;
  let s = res.y;
  let flare = 1.0 + 0.45 * exp(-s * 11.0);
  let wobble = 1.0 + 0.14 * sin(s * 20.0 - phase * 2.0 + flow_id * 3.1)
                   + 0.09 * sin(s * 38.0 - phase * 3.0 + flow_id * 1.9)
                   + (stone_h - 0.20) * 0.55;
  let rad = max(mix(r0, r1, s) * flare * wobble, 0.0014);
  let aa = 0.0015;
  let mask = 1.0 - smoothstep(rad - aa, rad + aa * 0.8, d);
  let inv = 1.0 - s;
  let on_c = inv * inv * pa + 2.0 * inv * s * pb + s * s * pc;
  let nx = clamp((p.x - on_c.x) / max(rad, 0.001), -1.0, 1.0);
  let pulse = 0.56 + 0.44 * (0.62 * (sin(s * 12.0 - phase * 2.0 + flow_id * 2.4) * 0.5 + 0.5)
                           + 0.38 * (sin(s * 24.0 - phase * 3.0 + flow_id * 4.3) * 0.5 + 0.5));
  return vec3<f32>(mask, nx, pulse);
}

// Hooded molten ruby-glass eye
fn eval_eye_fx(hp: vec2<f32>, eye_c: vec2<f32>, side: f32, phase: f32) -> vec4<f32> {
  let lp = hp - eye_c;
  let al = eye_almond_sdf(lp, side);
  let sdf = al.x;
  let lx = al.w;
  let aa = 0.0014;
  let eye_m = 1.0 - smoothstep(-aa, aa, sdf);
  let span_clamp = 1.0 - smoothstep(0.060, 0.074, abs(lx));

  let lash_u_env = smoothstep(0.015, 0.0, abs(al.y + 0.003)) * smoothstep(-0.001, 0.005, -al.y) * smoothstep(-0.056, -0.022, lx) * (1.0 - smoothstep(0.056, 0.072, lx));
  let lash_u = smoothstep(0.45, 0.90, sin(lx * 340.0 + sin(lx * 90.0) * 1.4)) * lash_u_env;
  let lash_b_env = smoothstep(0.012, 0.0, abs(al.z + 0.003)) * smoothstep(-0.001, 0.004, -al.z) * smoothstep(-0.028, 0.005, lx) * (1.0 - smoothstep(0.058, 0.072, lx));
  let lash_b = smoothstep(0.55, 0.94, sin(lx * 290.0 + 0.7)) * lash_b_env;
  let lash_out_d = length(vec2<f32>(lx - 0.064, lp.y + 0.004));
  let lash_ang = atan2(lp.y + 0.004, lx - 0.055);
  let lash_out = smoothstep(0.35, 0.88, sin(lash_ang * 16.0)) * exp(-bm_sq((lash_out_d - 0.009) / 0.0075)) * smoothstep(0.048, 0.066, lx);
  let lash_m = clamp(lash_u * 0.90 + lash_b * 0.70 + lash_out * 0.92, 0.0, 1.0);

  let breathe = 0.94 + 0.12 * sin(phase);
  let iris_c = vec2<f32>(-side * 0.004, -0.0055);
  let idp = lp - iris_c;
  let ir = length(idp);
  let iang = atan2(idp.y, idp.x);
  let swirl = fnoise3(vec3<f32>(idp * 58.0 + vec2<f32>(cos(phase), sin(phase)) * 0.25, 1.4));
  let radial = 0.5 + 0.5 * sin(iang * 22.0 + swirl * 4.4);

  let iris_ring = exp(-bm_sq((ir - 0.0195) / 0.0019));
  let inner_arc = exp(-bm_sq((ir - 0.0108) / 0.0018)) * smoothstep(-0.15, 0.65, -idp.y * 62.0);
  let pupil_dot = 1.0 - smoothstep(0.0042, 0.0068, ir);
  let cornea_hot = exp(-ir * ir / 0.0015);

  let lid_occ = smoothstep(-0.001, 0.011, al.y) * smoothstep(-0.001, 0.005, al.z);
  let intensity = (0.78 + 0.65 * swirl + 0.32 * radial + 0.55 * cornea_hot) * breathe;
  var ruby = bm_crimson_agx(intensity * 1.98)
           + vec3<f32>(0.42, 0.025, 0.010) * cornea_hot * 0.85 * breathe;
  let dark_etch = clamp(iris_ring * 0.94 + inner_arc * 0.64 + pupil_dot * 0.82, 0.0, 0.95);
  ruby = mix(ruby, vec3<f32>(0.018, 0.0005, 0.0005), dark_etch);
  ruby = ruby * (0.20 + 0.80 * lid_occ);

  let g1 = exp(-dot(idp - vec2<f32>(-0.009, -0.005), idp - vec2<f32>(-0.009, -0.005)) / 0.000013);
  let g2 = exp(-dot(idp - vec2<f32>(0.012, -0.007), idp - vec2<f32>(0.012, -0.007)) / 0.000007);
  ruby = ruby + vec3<f32>(3.8, 0.72, 0.65) * (g1 + g2 * 0.68);

  let rim_pool = exp(-bm_sq(al.z / 0.0036)) * smoothstep(-0.006, 0.002, al.x) * span_clamp;
  let rim_col = bm_crimson_agx(2.05 * breathe);
  let lash_col = mix(vec3<f32>(0.009, 0.003, 0.005), bm_crimson_agx(1.30), smoothstep(0.030, 0.068, lx) * 0.72 + 0.14);

  var col = vec3<f32>(0.0);
  var alpha = 0.0;
  col = mix(col, lash_col, lash_m);
  alpha = max(alpha, lash_m * 0.92);
  col = mix(col, rim_col, clamp(rim_pool * 0.92, 0.0, 1.0));
  alpha = max(alpha, clamp(rim_pool * 0.88, 0.0, 1.0));
  col = mix(col, ruby, eye_m);
  alpha = max(alpha, eye_m);
  return vec4<f32>(col, alpha);
}

// Fine perspective-stacked sinuous obsidian water normal field
fn water_normal(uv: vec2<f32>, asp: f32, phase: f32) -> vec3<f32> {
  let depth_y = max(uv.y - 0.460, 0.012);
  let persp_z = min(0.28 / depth_y, 7.5);
  let wx = (uv.x - 0.5) * asp * persp_z * 0.56;
  let wz = persp_z;

  var dhx = 0.0;
  var dhz = 0.0;
  let freqs = array<vec4<f32>, 6>(
    vec4<f32>(2.1, 4.8, 1.0, 0.020),
    vec4<f32>(-2.8, 7.6, -1.0, 0.016),
    vec4<f32>(4.2, 12.2, 2.0, 0.012),
    vec4<f32>(-5.8, 17.5, -2.0, 0.009),
    vec4<f32>(8.2, 24.0, 3.0, 0.006),
    vec4<f32>(-11.0, 32.0, 3.0, 0.004)
  );
  for (var i = 0; i < 6; i = i + 1) {
    let f = freqs[i];
    let arg = wx * f.x + wz * f.y + phase * f.z + sin(wx * 1.4 + f32(i) * 1.9) * 0.95 + f32(i) * 1.37;
    let c = cos(arg);
    dhx = dhx + c * f.x * f.w;
    dhz = dhz + c * f.y * f.w;
  }

  let rp = vec2<f32>((uv.x - 0.430) * asp, (uv.y - 0.504) * 3.0);
  let rr = length(rp);
  let ring_env = exp(-rr * 2.7) * smoothstep(0.006, 0.045, rr);
  let ring_d = cos(rr * 62.0 - phase * 4.0) * ring_env * 0.22;
  let rdir = rp / max(rr, 1e-4);
  dhx = dhx + rdir.x * ring_d;
  dhz = dhz + rdir.y * ring_d;

  let w_shift = vec3<f32>(cos(phase) * 0.30, sin(phase) * 0.30, 0.0);
  let eps = 0.05;
  let n0 = fnoise3(vec3<f32>(wx * 2.2, wz * 2.4, 0.0) + w_shift);
  let nx = fnoise3(vec3<f32>(wx * 2.2 + eps, wz * 2.4, 0.0) + w_shift);
  let nz = fnoise3(vec3<f32>(wx * 2.2, wz * 2.4 + eps, 0.0) + w_shift);
  dhx = dhx + (nx - n0) * 3.4;
  dhz = dhz + (nz - n0) * 3.8;

  let atten = smoothstep(0.006, 0.045, uv.y - 0.495);
  return bm_safe_norm(vec3<f32>(-dhx * atten, 1.0, -dhz * atten));
}

@fragment
fn fs_main(in: VsOut) -> FsOut {
  let uv = in.uv;
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let phase = u.u0.x * (BM_TAU / LOOP_T);
  let hp = to_head(uv, asp);

  let water_y = 0.502 + 0.002 * sin(uv.x * 18.0 + phase);
  let key_dir = bm_safe_norm(vec3<f32>(-0.42, -0.72, 0.55));
  let view_dir = vec3<f32>(0.0, 0.0, 1.0);
  let moon_col = vec3<f32>(0.42, 0.68, 0.88);
  let sky_fill = vec3<f32>(0.034, 0.072, 0.118);
  let void_bg = vec3<f32>(0.0002, 0.0005, 0.0010);

  let cav_n = fnoise3(vec3<f32>(uv * vec2<f32>(5.5, 4.2), 0.5));
  var col = mix(void_bg, vec3<f32>(0.006, 0.015, 0.028), smoothstep(0.0, 0.50, uv.y) * (0.3 + 0.7 * cav_n));
  var bloom = 0.0;

  let rock = eval_rock_group(uv, asp);
  let b = eval_bust(hp);

  if (b.mask > 0.001 && uv.y < water_y + 0.006 && rock.x < 0.999) {
    let eps_h = 0.0020;
    let b_dx = eval_bust(hp + vec2<f32>(eps_h, 0.0)).h;
    let b_dy = eval_bust(hp + vec2<f32>(0.0, eps_h)).h;
    let bn_l = bm_safe_norm(vec3<f32>(-(b_dx - b.h) / eps_h, -(b_dy - b.h) / eps_h, 1.0));
    let ct = cos(-HEAD_TILT);
    let st = sin(-HEAD_TILT);
    let b_n = bm_safe_norm(vec3<f32>(ct * bn_l.x - st * bn_l.y, st * bn_l.x + ct * bn_l.y, bn_l.z));

    let mottle = fnoise3(vec3<f32>(rot2(hp, 0.42) * 22.0, 4.2));
    var stone_alb = mix(vec3<f32>(0.048, 0.098, 0.148), vec3<f32>(0.145, 0.238, 0.320), 0.28 + 0.72 * mottle);
    stone_alb = mix(stone_alb, vec3<f32>(0.015, 0.034, 0.056), b.pit * 0.76);
    stone_alb = mix(stone_alb, vec3<f32>(0.028, 0.054, 0.080), b.brow * 0.34);
    stone_alb = mix(stone_alb, stone_alb * vec3<f32>(0.84, 1.00, 1.08), b.crown * 0.55);
    let wet_zone = 1.0 - smoothstep(0.0, 0.070, water_y - uv.y);
    stone_alb = stone_alb * mix(1.0, 0.62, wet_zone * 0.68);

    let ndl = clamp(dot(b_n, key_dir), 0.0, 1.0);
    let wrap_ndl = clamp((dot(b_n, key_dir) + 0.12) / 1.12, 0.0, 1.0);
    let half_v = bm_safe_norm(key_dir + view_dir);
    let rough = mix(0.62, 0.24, wet_zone * 0.75 + b.lip * 0.45);
    let spec_d = bm_ocean_ggx_bandlimited(rough, max(b_n.z, 0.02), max(dot(b_n, half_v), 0.0), 0.02);
    let fres = bm_fresnel_schlick(max(b_n.z, 0.0), vec3<f32>(0.040));
    let rim = pow(clamp(1.0 - max(b_n.z, 0.0), 0.0, 1.0), 3.0) * smoothstep(-0.1, 0.65, -b_n.y);

    var bust_col = stone_alb * (sky_fill * b.ao * 1.10 + moon_col * wrap_ndl * 2.25 * (0.14 + 0.86 * b.ao))
                 + moon_col * spec_d * fres * 0.22 * b.ao
                 + vec3<f32>(0.18, 0.34, 0.48) * rim * 0.36 * b.ao;
    let bridge_lit = exp(-bm_sq((hp.x - 0.016) / 0.052)) * exp(-bm_sq((hp.y - 0.052) / 0.145));
    bust_col = bust_col + stone_alb * moon_col * (ndl * bridge_lit * 0.65);
    bust_col = bust_col * (1.0 - b.nostril * 0.94);

    let t_l_main = eval_tear_strand(uv, asp, vec2<f32>(0.388, 0.346), vec2<f32>(0.404, 0.422), vec2<f32>(0.430, 0.506), 0.0068, 0.0054, phase, b.h, 0.0);
    let t_l_fork = eval_tear_strand(uv, asp, vec2<f32>(0.380, 0.352), vec2<f32>(0.365, 0.398), vec2<f32>(0.371, 0.434), 0.0030, 0.0014, phase, b.h, 1.3);
    let t_l_out  = eval_tear_strand(uv, asp, vec2<f32>(0.296, 0.350), vec2<f32>(0.308, 0.418), vec2<f32>(0.314, 0.496), 0.0032, 0.0020, phase, b.h, 2.7);
    let t_r_main = eval_tear_strand(uv, asp, vec2<f32>(0.680, 0.282), vec2<f32>(0.720, 0.366), vec2<f32>(0.758, 0.460), 0.0072, 0.0060, phase, b.h, 0.6);
    let t_r_twin = eval_tear_strand(uv, asp, vec2<f32>(0.706, 0.276), vec2<f32>(0.734, 0.346), vec2<f32>(0.752, 0.425), 0.0036, 0.0022, phase, b.h, 2.1);
    let t_r_out  = eval_tear_strand(uv, asp, vec2<f32>(0.742, 0.256), vec2<f32>(0.758, 0.285), vec2<f32>(0.766, 0.312), 0.0026, 0.0012, phase, b.h, 3.8);

    let tear_m = clamp(max(max(t_l_main.x, t_l_fork.x), max(t_l_out.x, max(t_r_main.x, max(t_r_twin.x, t_r_out.x)))), 0.0, 1.0);
    let tear_nx = select(t_r_main.y, t_l_main.y, uv.x < 0.52);
    let tear_pulse = max(max(t_l_main.z * t_l_main.x, t_l_out.z * t_l_out.x), max(t_r_main.z * t_r_main.x, t_r_twin.z * t_r_twin.x));

    // Emissive crimson bounce GI onto carved stone beneath eyes & along nasal walls
    let el_c = vec2<f32>(-0.114, 0.002);
    let er_c = vec2<f32>(0.128, 0.002);
    let bel = exp(-dot(hp - (el_c + vec2<f32>(0.024, 0.026)), hp - (el_c + vec2<f32>(0.024, 0.026))) / 0.0076);
    let ber = exp(-dot(hp - (er_c + vec2<f32>(-0.024, 0.022)), hp - (er_c + vec2<f32>(-0.024, 0.022))) / 0.0076);
    let d_tl = bm_sd_qbezier(vec2<f32>(uv.x * asp, uv.y), vec2<f32>(0.388 * asp, 0.346), vec2<f32>(0.404 * asp, 0.422), vec2<f32>(0.430 * asp, 0.506)).x;
    let d_tr = bm_sd_qbezier(vec2<f32>(uv.x * asp, uv.y), vec2<f32>(0.680 * asp, 0.282), vec2<f32>(0.720 * asp, 0.366), vec2<f32>(0.758 * asp, 0.460)).x;
    let red_gi = (bel * 0.62 + ber * 0.62 + (exp(-d_tl * d_tl / 0.00085) + exp(-d_tr * d_tr / 0.00095)) * 0.36)
               * (0.52 + 0.48 * max(-b_n.y, 0.0) + 0.42 * abs(b_n.x));
    bust_col = bust_col + bm_crimson_agx(red_gi * 0.48) * (0.45 + 0.55 * stone_alb.b * 3.2);

    let vein = fnoise3(vec3<f32>(uv * vec2<f32>(124.0, 26.0) - vec2<f32>(0.0, phase * 0.9), 2.1));
    let dome_t = sqrt(max(1.0 - tear_nx * tear_nx, 0.0));
    let tear_rim = pow(clamp(1.0 - dome_t, 0.0, 1.0), 2.8);
    var tear_col = bm_crimson_agx((0.95 + 1.45 * tear_pulse) * (0.44 + 0.56 * smoothstep(0.24, 0.84, vein)) * (0.62 + 0.38 * dome_t));
    tear_col = tear_col + vec3<f32>(0.55, 0.075, 0.065) * tear_rim * smoothstep(0.42, 0.90, vein) * 0.78;

    let eye_l = eval_eye_fx(hp, el_c, -1.0, phase);
    let eye_r = eval_eye_fx(hp, er_c, 1.0, phase);
    bust_col = mix(bust_col, tear_col, tear_m);
    bust_col = mix(bust_col, eye_l.rgb, eye_l.a);
    bust_col = mix(bust_col, eye_r.rgb, eye_r.a);

    let eye_bloom = clamp((eye_l.a + eye_r.a) * 0.90, 0.0, 1.0);
    let tear_bloom = tear_m * (0.50 + 0.30 * tear_pulse);
    let bust_above = b.mask * (1.0 - smoothstep(water_y - 0.002, water_y + 0.003, uv.y));
    col = mix(col, bust_col, bust_above);
    bloom = max(bloom, bust_above * max(eye_bloom, tear_bloom));
  }

  // Ink-black obsidian mirror pool (vertical bottom smear killed cleanly via fade below y=0.84!)
  if (uv.y >= water_y - 0.005) {
    let wn = water_normal(uv, asp, phase);
    let water_m = smoothstep(water_y - 0.004, water_y + 0.003, uv.y);
    let dy_w = max(uv.y - water_y, 0.0);

    let w_light = bm_safe_norm(vec3<f32>(-0.22, 0.36, -0.91));
    let w_view = bm_safe_norm(vec3<f32>((uv.x - 0.5) * -0.14, 0.24, 0.96));
    let w_half = bm_safe_norm(w_light + w_view);
    let w_ggx = bm_ocean_ggx_bandlimited(0.068, max(dot(wn, w_view), 0.02), max(dot(wn, w_half), 0.0), 0.015);
    let fine_ripple = fnoise3(vec3<f32>(uv.x * 18.0 + wn.x * 2.4, (0.28 / max(dy_w + 0.04, 0.03)) * 5.2, cos(phase) * 0.20));
    let bot_fade = 1.0 - smoothstep(0.84, 0.97, uv.y);
    let crest_thin = smoothstep(0.56, 0.86, fine_ripple) * smoothstep(0.01, 0.14, -wn.z + 0.06) * (0.45 + 0.55 * smoothstep(0.0, 0.10, dy_w)) * bot_fade;
    var wcol = vec3<f32>(0.0002, 0.0006, 0.0014)
             + vec3<f32>(0.095, 0.210, 0.330) * crest_thin * 0.78
             + vec3<f32>(0.24, 0.44, 0.62) * min(w_ggx * 0.016, 0.40) * (0.35 + 0.65 * bot_fade);

    // Subtle ghostly marbled blue crown reflection beneath lower puddle
    let r_crown_c = (uv - vec2<f32>(0.485 + wn.x * 0.05, 0.810 + wn.z * 0.02)) / vec2<f32>(0.18, 0.075);
    let r_marble = fnoise3(vec3<f32>(uv * vec2<f32>(24.0, 36.0) + wn.xz * 2.6, cos(phase) * 0.2));
    let ghost_mask = (1.0 - smoothstep(0.42, 1.0, length(r_crown_c) + (r_marble - 0.5) * 0.35))
                   * smoothstep(0.73, 0.82, uv.y)
                   * smoothstep(0.36, 0.72, r_marble) * bot_fade;
    wcol = wcol + vec3<f32>(0.065, 0.145, 0.240) * ghost_mask * 0.74;

    // (a) Organic left tear zigzag reflection pouring below left tear impact (0.430, 0.504)
    let flow_l = fnoise3(vec3<f32>(dy_w * 9.5, 2.3, cos(phase) * 0.25)) - 0.5;
    let z_wave = (sin(dy_w * 98.0 - phase * 2.0 + flow_l * 4.5) * 0.65 + flow_l * 0.9) * (0.016 + dy_w * 0.14) + wn.x * 0.08;
    let rib_l_w = mix(0.011, 0.028, smoothstep(0.0, 0.16, dy_w));
    let rib_l_env = exp(-bm_sq((uv.x - (0.430 - dy_w * 0.15 + z_wave)) / rib_l_w))
                  * smoothstep(0.0, 0.010, dy_w) * (1.0 - smoothstep(0.16, 0.26, dy_w));
    let rib_l = rib_l_env * (0.50 + 0.50 * smoothstep(-0.25, 0.22, sin(dy_w * 160.0 + wn.z * 6.0 - phase * 2.0)));

    // (b) Sweeping molten-ruby mid-pool reflection puddle (sweeping diagonally right toward 0.76, 0.81!)
    let p_rot = rot2((uv - vec2<f32>(0.440, 0.738)) * vec2<f32>(1.0, 2.15), -0.36);
    let p_len = length(p_rot / vec2<f32>(0.278, 0.168));
    let flow_w = fnoise3(vec3<f32>(uv.x * 13.0 + wn.x * 2.8, uv.y * 24.0 + wn.z * 3.0, sin(phase) * 0.22));
    let flow_w2 = fnoise3(vec3<f32>(uv.x * 28.0 - wn.x * 3.2, uv.y * 46.0 + wn.z * 2.2, cos(phase) * 0.22));
    // Five organic dark obsidian wave holes carving marbled glossy ribbons through the crimson puddle
    let h1 = smoothstep(0.018, 0.056, length((uv - vec2<f32>(0.305 + wn.x * 0.024, 0.726 + wn.z * 0.012)) * vec2<f32>(0.9, 3.4)) + (flow_w - 0.5) * 0.055);
    let h2 = smoothstep(0.015, 0.048, length((uv - vec2<f32>(0.452 - wn.x * 0.024, 0.692 + wn.z * 0.012)) * vec2<f32>(0.85, 3.6)) + (flow_w2 - 0.5) * 0.048);
    let h3 = smoothstep(0.014, 0.042, length((uv - vec2<f32>(0.362 + wn.x * 0.020, 0.768 + wn.z * 0.010)) * vec2<f32>(0.9, 3.5)) + (flow_w - 0.5) * 0.045);
    let h4 = smoothstep(0.013, 0.040, length((uv - vec2<f32>(0.525 + wn.x * 0.022, 0.752 - wn.z * 0.010)) * vec2<f32>(0.85, 3.5)) + (flow_w2 - 0.5) * 0.045);
    let wave_rib = smoothstep(0.20, 0.56, sin(uv.y * 142.0 + (flow_w - 0.5) * 9.5 + wn.z * 6.0 - phase * 2.0) * 0.5 + 0.5);
    let puddle_raw = (1.0 - smoothstep(0.46, 1.02, p_len - (flow_w - 0.5) * 0.45))
                   * h1 * h2 * h3 * h4 * (0.34 + 0.66 * wave_rib);

    // (c) Organic serpentine right reflection ribbon (domain-warped, NOT uniform sine wave!)
    let flow_r = fnoise3(vec3<f32>(dy_w * 8.2, 6.1, sin(phase) * 0.25)) - 0.5;
    let r_wave = (sin(dy_w * 88.0 - phase * 2.0 + 1.4 + flow_r * 5.2) * 0.62 + flow_r * 0.85) * (0.022 + dy_w * 0.14) + wn.x * 0.07;
    let rib_r_env = exp(-bm_sq((uv.x - (0.642 + dy_w * 0.08 + r_wave)) / 0.022))
                  * smoothstep(0.045, 0.095, dy_w) * (1.0 - smoothstep(0.24, 0.34, dy_w));
    let rib_r = rib_r_env * (0.48 + 0.52 * smoothstep(-0.22, 0.25, sin(uv.y * 158.0 + wn.z * 6.5 - phase * 2.0)));

    // (d) Outer-left crimson glint behind small pool boulder
    let od = (uv - vec2<f32>(0.185 + wn.x * 0.032, 0.548)) / vec2<f32>(0.056, 0.014);
    let out_p = (1.0 - smoothstep(0.32, 1.0, length(od))) * smoothstep(-0.2, 0.35, sin(uv.y * 180.0 - phase));

    let crimson_raw = clamp(max(max(rib_l * 1.05, puddle_raw * 0.96), max(rib_r * 0.98, out_p * 0.82)), 0.0, 1.0);
    let edge_sharp = smoothstep(0.16, 0.32, crimson_raw);
    let core_hot = smoothstep(0.45, 0.90, crimson_raw);
    let oil_line = smoothstep(0.16, 0.82, sin(crimson_raw * 28.0 + flow_w2 * 6.5) * 0.5 + 0.5);
    let r_col = bm_crimson_agx(edge_sharp * (0.54 + 1.08 * core_hot) * (0.34 + 0.66 * oil_line));
    wcol = wcol + r_col;

    col = mix(col, wcol, water_m);
    bloom = max(bloom, water_m * edge_sharp * (0.36 + 0.26 * core_hot));
  }

  // Organic wet basalt/slate grotto rocks
  if (rock.x > 0.001) {
    let eps_uv = 0.0022;
    let rh_dx = rock_h_only(uv + vec2<f32>(eps_uv, 0.0), asp);
    let rh_dy = rock_h_only(uv + vec2<f32>(0.0, eps_uv), asp);
    let rn = bm_safe_norm(vec3<f32>(-(rh_dx - rock.y) / eps_uv, -(rh_dy - rock.y) / eps_uv, 1.0));
    let r_ndl = clamp(dot(rn, key_dir), 0.0, 1.0);
    let r_wrap = clamp((dot(rn, key_dir) + 0.14) / 1.14, 0.0, 1.0);
    let r_half = bm_safe_norm(key_dir + view_dir);
    let r_spec = bm_ocean_ggx_bandlimited(mix(0.54, 0.22, rock.w), max(rn.z, 0.02), max(dot(rn, r_half), 0.0), 0.022);
    let r_fres = bm_fresnel_schlick(max(rn.z, 0.0), vec3<f32>(0.036));

    let rock_mottle = fnoise3(vec3<f32>(rot2(uv, 0.31) * vec2<f32>(18.0, 22.0), 6.2));
    var r_alb = mix(vec3<f32>(0.026, 0.056, 0.092), vec3<f32>(0.132, 0.226, 0.314), rock_mottle);
    r_alb = r_alb * mix(1.0, 0.56, rock.w * 0.62);
    let top_darken = mix(0.18, 1.0, smoothstep(0.10, 0.46, uv.y));
    let fg_lit = mix(1.0, 1.62, smoothstep(0.86, 0.96, uv.y));
    let sb_lit = 1.0 + 0.72 * exp(-dot((uv - vec2<f32>(0.098, 0.526)) / vec2<f32>(0.065, 0.018), (uv - vec2<f32>(0.098, 0.526)) / vec2<f32>(0.065, 0.018)));

    var r_col = r_alb * top_darken * fg_lit * sb_lit * (sky_fill * rock.z * 0.95 + moon_col * r_wrap * 1.72 * (0.18 + 0.82 * rock.z))
              + moon_col * r_spec * r_fres * (0.14 + 0.24 * rock.w) * rock.z;
    let r_gi = exp(-dot((uv - vec2<f32>(0.758, 0.464)) * vec2<f32>(1.0, 1.4), (uv - vec2<f32>(0.758, 0.464)) * vec2<f32>(1.0, 1.4)) / 0.0016);
    r_col = r_col + bm_crimson_agx(r_gi * 0.24 * (0.3 + 0.7 * r_ndl));

    col = mix(col, r_col, rock.x);
    bloom = mix(bloom, 0.0, rock.x);
  }

  let vig = smoothstep(1.16, 0.36, length((uv - vec2<f32>(0.5, 0.48)) * vec2<f32>(1.08, 0.88)));
  col = col * mix(0.34, 1.0, vig);

  var out: FsOut;
  out.color = vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
  out.bloom_mask = vec4<f32>(clamp(bloom, 0.0, 1.0), 0.0, 0.0, 1.0);
  return out;
}
