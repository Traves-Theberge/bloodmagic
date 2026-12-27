// SPDX-License-Identifier: MIT
// Study 43 — Amber Eclipse Strider (CD-43: half-res painterly smokeTarget + r8unorm bloomMaskMrt + AgX Punchy)

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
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

struct MrtOut {
  @location(0) color: vec4<f32>,
  @location(1) mask: vec4<f32>,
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

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-5);
  return min(a, b) - h * h * k * 0.25;
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  return -smin(-a, -b, k);
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn fbm2_fast(p_in: vec2<f32>) -> f32 {
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  let a = bm_vnoise(p_in);
  let b = bm_vnoise(r * p_in * 2.08 + vec2<f32>(5.3, 11.7));
  return a * 0.66 + b * 0.34;
}

fn fbm2(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  var norm = 0.0;
  let r = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * bm_vnoise(p);
    norm = norm + amp;
    p = r * p * 2.06 + vec2<f32>(5.3, 11.7);
    amp = amp * 0.5;
  }
  return acc / norm;
}

fn fbm3_fast(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.55;
  var norm = 0.0;
  for (var i = 0; i < 3; i = i + 1) {
    acc = acc + amp * bm_vnoise3(p);
    norm = norm + amp;
    p = vec3<f32>(
      p.x * 1.66 - p.z * 1.12,
      p.y * 2.01 + 9.3,
      p.x * 1.12 + p.z * 1.66
    ) + vec3<f32>(3.1, 1.7, 6.4);
    amp = amp * 0.5;
  }
  return acc / norm;
}

fn sd_capsule(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

fn sd_taper_cap(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn sd_ellipse(p: vec2<f32>, c: vec2<f32>, r: vec2<f32>) -> f32 {
  let q = (p - c) / max(r, vec2<f32>(1e-5));
  let k0 = length(q);
  let k1 = length(q / max(r, vec2<f32>(1e-5)));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

fn sd_qbez_taper(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, ra: f32, rb: f32) -> f32 {
  var dmin = 1e5;
  var prev = a;
  var rprev = ra;
  for (var k = 1; k <= 5; k = k + 1) {
    let s = f32(k) / 5.0;
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let rcurr = mix(ra, rb, s);
    dmin = min(dmin, sd_taper_cap(p, prev, curr, rprev, rcurr));
    prev = curr;
    rprev = rcurr;
  }
  return dmin;
}

// Tilted diagonal horizon shelf rising from bottom-left sharply up to right edge.
fn horizon_line(x_uv: f32) -> f32 {
  return 0.960 - 0.180 * x_uv;
}

// Dark slashed obsidian foreground ground kisses the bare toes right at x=0.56, y=0.935 -> right edge y=0.856.
fn ground_edge_line(x_uv: f32) -> f32 {
  return 1.036 - 0.180 * x_uv;
}

// Half-res brooding deep slate-teal sky dissolving into raw-umber fog & bright sunlit pale-ochre ankle mist.
@fragment
fn fs_smoke(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let uv = in.uv;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let ph = BM_TAU * (t / LOOP_T);
  let drift = vec3<f32>(0.22 * cos(ph), 0.14 * sin(ph), 0.24 * sin(ph * 0.5 + 0.3));

  let pm = vec2<f32>(uv.x * asp, uv.y);
  let w0 = fbm3_fast(vec3<f32>(pm * vec2<f32>(2.9, 2.2), 0.7) + drift * 0.38);
  let w1 = fbm3_fast(vec3<f32>(pm * vec2<f32>(5.2, 3.8) + vec2<f32>(w0 * 0.75, -w0 * 0.48), 2.3) - drift * 0.46);
  let w2 = fbm2(pm * vec2<f32>(9.0, 5.5) + vec2<f32>(w1 * 0.85, w0 * 0.42) + vec2<f32>(0.14 * sin(ph), 0.0));
  let brush = fbm2(rot2(pm, -0.18) * vec2<f32>(3.4, 24.0) + vec2<f32>(w0 * 0.9, 0.10 * cos(ph)));

  let hy = horizon_line(uv.x);
  let dist_h = hy - uv.y;

  // Calibrated HDR linear palette specifically for AgX Punchy (agxLook=1):
  // slate sky holds deep pine-teal tone while horizon shelf glows bright dusty rose-ochre (~sRGB 0.78..0.86)!
  let abyss_slate = vec3<f32>(0.0044, 0.0195, 0.0210);
  let mid_slate = vec3<f32>(0.0155, 0.0320, 0.0305);
  let olive_fog = vec3<f32>(0.038, 0.033, 0.024);
  let raw_umber = vec3<f32>(0.105, 0.068, 0.043);
  let burnt_amber = vec3<f32>(0.26, 0.168, 0.108);
  let pale_ochre = vec3<f32>(0.68, 0.46, 0.33);
  let sunlit_shelf = vec3<f32>(1.42, 0.98, 0.74);

  let sky_t = clamp(uv.y * 1.15 + (w0 - 0.5) * 0.24, 0.0, 1.0);
  var col = mix(abyss_slate, mid_slate, smoothstep(0.18, 0.58, sky_t));

  // Rich swirling oil-cloud billows across the brooding upper-mid storm void.
  let cloud_dark = smoothstep(0.28, 0.74, w0 * 0.65 + w1 * 0.35) * (1.0 - smoothstep(0.52, 0.86, uv.y));
  col = col * (0.82 + 0.34 * (1.0 - cloud_dark));

  // Moody olive-slate -> raw-umber cloud transition behind shoulders & hips.
  let umber_mask = smoothstep(0.40, 0.74, uv.y + 0.06 * uv.x + (w1 - 0.5) * 0.22);
  col = mix(col, olive_fog * (0.78 + 0.44 * w0), smoothstep(0.32, 0.58, uv.y + (w0 - 0.5) * 0.18) * 0.88);
  col = mix(col, raw_umber * (0.76 + 0.48 * w1), umber_mask * 0.92);

  // Diagonal luminous sandstone mist bank brightening strongly around ankles & bottom-left corner.
  let rise = exp(-max(dist_h, 0.0) * 5.0) * smoothstep(0.48, 0.74, uv.y + 0.06 * uv.x);
  let mist_r = smoothstep(0.56, 0.84, uv.y) * smoothstep(0.50, 0.98, uv.x) * (0.64 + 0.36 * w1);
  let mist_l = smoothstep(0.66, 0.96, uv.y) * smoothstep(0.48, 0.02, uv.x) * (0.62 + 0.38 * w0);
  col = mix(col, burnt_amber * (0.80 + 0.38 * w2), clamp(rise * 0.76 + mist_l * 0.68 + mist_r * 0.54, 0.0, 1.0));
  col = mix(col, pale_ochre * (0.84 + 0.32 * brush), clamp(rise * 0.88 + mist_l * 0.80 + mist_r * 0.52, 0.0, 1.0));

  // Bright diagonal rose-ochre sunlit horizon band behind the descending bare toes.
  let shelf = smoothstep(hy - 0.058, hy + 0.012, uv.y) * (1.0 - smoothstep(hy + 0.044, hy + 0.115, uv.y));
  let wispy = 0.58 + 0.42 * smoothstep(0.22, 0.78, brush);
  col = mix(col, sunlit_shelf * wispy, shelf * (0.52 + 0.46 * smoothstep(0.08, 0.90, uv.x)));

  return vec4<f32>(max(col, vec3<f32>(0.0)), w1);
}

fn eval_scythe_spike(q_in: vec2<f32>, len: f32, r_ring: f32, base_w: f32, curve_y: f32, flare_k: f32, boss_r: f32) -> vec3<f32> {
  let dx = q_in.x - r_ring;
  let u_norm = clamp(dx / max(len, 1e-4), 0.0, 1.25);
  let bend = curve_y * u_norm * u_norm;
  let vy = q_in.y - bend;
  let half_w = base_w * exp(-u_norm * flare_k) * (1.0 - smoothstep(0.84, 1.02, u_norm));
  let inside_x = max(-dx - 0.012, dx - len);
  let blade = smax(abs(vy) - half_w, inside_x, 0.0022);

  let boss_c = vec2<f32>(r_ring + boss_r * 0.18, 0.0);
  let bd = length(q_in - boss_c);
  let boss_outer = bd - boss_r;
  let boss_hole = boss_r * 0.44 - bd;
  return vec3<f32>(blade, boss_outer, boss_hole);
}

struct HaloSample {
  intensity: f32,
  glow: f32,
};

fn eval_eclipse_halo(pm: vec2<f32>, asp: f32, t: f32, ph: f32, aa: f32) -> HaloSample {
  let hc = vec2<f32>(0.464 * asp, 0.214 + 0.002 * sin(ph));
  let tilt = -0.228 + 0.009 * sin(ph);
  let q = rot2(pm - hc, -tilt);
  let rr = length(q);
  let r_ring = 0.107;
  let dir = q / max(rr, 1e-5);

  // S^1 angular distress noise (safe — normalized circular direction only!).
  let ang_ridge = bm_ridge3_s1(dir, 1.4 + 0.14 * sin(ph));
  let ang_erode = bm_vnoise3(vec3<f32>(dir * 8.2, 2.1 + 0.12 * sin(ph)));

  // Fast spatial 2D dry-brush erosion along blades.
  let blade_grit = fbm2_fast(q * 36.0 + vec2<f32>(0.14 * sin(ph), -0.1 * cos(ph)));
  let blade_scratch = bm_vnoise(rot2(q, 0.6) * vec2<f32>(92.0, 22.0));

  let ring_w = 0.0074 + 0.0030 * ang_erode;
  let d_ring_raw = abs(rr - r_ring) - ring_w;
  let d_ring = d_ring_raw + (0.50 - ang_ridge) * 0.0038;
  let d_inner = abs(rr - (r_ring - 0.0092)) - (0.0015 + 0.0012 * ang_erode);
  let d_outer = abs(rr - (r_ring + 0.0098)) - (0.0013 + 0.0009 * ang_ridge);

  let s_r = eval_scythe_spike(q, 0.44, r_ring, 0.025, -0.009, 6.0, 0.020);
  let s_t = eval_scythe_spike(vec2<f32>(-q.y, q.x), 0.30, r_ring, 0.026, 0.006, 5.7, 0.021);
  let s_l = eval_scythe_spike(vec2<f32>(-q.x, -q.y), 0.35, r_ring, 0.024, -0.008, 5.9, 0.020);
  let s_b = eval_scythe_spike(vec2<f32>(q.y, -q.x), 0.16, r_ring, 0.022, 0.004, 5.8, 0.0175);

  let d_spikes = smin(smin(s_r.x, s_t.x, 0.008), smin(s_l.x, s_b.x, 0.008), 0.008);
  let d_boss = min(min(s_r.y, s_t.y), min(s_l.y, s_b.y));
  let hole_cut = max(max(s_r.z, s_t.z), max(s_l.z, s_b.z));

  var d_all = smin(d_ring, d_spikes, 0.008);
  d_all = smin(d_all, d_boss, 0.006);
  d_all = max(d_all, hole_cut + 0.0012 * (blade_grit - 0.5));

  let out_t = smoothstep(r_ring + 0.008, r_ring + 0.32, rr);
  let d_eroded = d_all + mix(0.0004, (0.50 - blade_grit) * 0.0058 + (0.48 - blade_scratch) * 0.0026, out_t);

  let fill_cov = 1.0 - smoothstep(-aa * 1.2, aa * 1.2, d_eroded);
  let inner_cov = (1.0 - smoothstep(-aa, aa * 1.1, d_inner)) * smoothstep(0.24, 0.60, ang_erode);
  let outer_cov = (1.0 - smoothstep(-aa, aa * 1.1, d_outer)) * smoothstep(0.36, 0.72, ang_ridge);

  let d_riv = min(
    min(length(vec2<f32>(-q.y, q.x) - vec2<f32>(r_ring + 0.0038, 0.0)), length(q - vec2<f32>(r_ring + 0.0035, 0.0))),
    length(vec2<f32>(-q.x, -q.y) - vec2<f32>(r_ring + 0.0035, 0.0))
  );
  let rivet = 1.0 - smoothstep(0.0022, 0.0055, d_riv);

  let ang = atan2(q.y, q.x);
  let pulse = 0.90 + 0.16 * sin(ph * 2.0 + ang * 3.0);
  let gouge = smoothstep(0.30, 0.76, blade_grit * 0.48 + ang_ridge * 0.52);
  let edge_rim = smoothstep(-0.0040, -0.0003, d_all) * smoothstep(0.0020, -0.0003, d_all);
  let tip_erode = 1.0 - 0.38 * out_t * smoothstep(0.42, 0.76, blade_scratch);
  let paint = clamp(0.18 + 1.05 * ang_ridge * (1.0 - out_t * 0.20) + 0.62 * edge_rim, 0.06, 1.75) * mix(0.16, 1.0, gouge) * tip_erode;

  let intensity = (fill_cov * paint + inner_cov * 0.54 + outer_cov * 0.36 + rivet * 0.88) * pulse;
  let glow = exp(-max(d_ring_raw, 0.0) * 30.0) * 0.30 + exp(-max(d_eroded, 0.0) * 44.0) * 0.24;

  var sparks = 0.0;
  for (var i = 0; i < 6; i = i + 1) {
    let fi = f32(i);
    let sa = fi * 1.08 + 0.35 + 0.14 * sin(ph + fi * 1.7);
    let sr = r_ring + 0.025 + 0.065 * fract(fi * 0.39 + t / LOOP_T * 0.5);
    let sp = vec2<f32>(cos(sa), sin(sa)) * sr;
    sparks = sparks + smoothstep(0.0032, 0.0006, length(q - sp)) * (0.55 + 0.45 * sin(ph * 2.0 + fi * 2.3));
  }

  return HaloSample(intensity * 1.18 + sparks * 1.65, glow * (0.88 + 0.12 * sin(ph)));
}

// Slender shadowed clawed hands veined organically with broken arterial crimson filaments.
fn eval_hand(pm: vec2<f32>, asp: f32, side: f32, dy_fl: f32, ph: f32, aa: f32) -> vec3<f32> {
  var wrist: vec2<f32>;
  var palm_c: vec2<f32>;
  var f0a: vec2<f32>; var f0b: vec2<f32>; var f0c: vec2<f32>;
  var f1a: vec2<f32>; var f1b: vec2<f32>; var f1c: vec2<f32>;
  var f2a: vec2<f32>; var f2b: vec2<f32>; var f2c: vec2<f32>;
  var f3a: vec2<f32>; var f3b: vec2<f32>; var f3c: vec2<f32>;
  var f4a: vec2<f32>; var f4b: vec2<f32>; var f4c: vec2<f32>;

  let sway = 0.0022 * sin(ph + side * 0.8);
  if (side < 0.0) {
    wrist = vec2<f32>(0.246 * asp, 0.458 + dy_fl);
    palm_c = vec2<f32>(0.214 * asp, 0.486 + dy_fl);
    f0a = vec2<f32>(0.228 * asp, 0.484 + dy_fl); f0b = vec2<f32>(0.236 * asp, 0.506 + dy_fl); f0c = vec2<f32>(0.244 * asp, 0.522 + dy_fl + sway);
    f1a = vec2<f32>(0.218 * asp, 0.500 + dy_fl); f1b = vec2<f32>(0.210 * asp, 0.530 + dy_fl); f1c = vec2<f32>(0.198 * asp, 0.554 + dy_fl + sway);
    f2a = vec2<f32>(0.205 * asp, 0.500 + dy_fl); f2b = vec2<f32>(0.178 * asp, 0.534 + dy_fl); f2c = vec2<f32>(0.150 * asp, 0.564 + dy_fl - sway * 0.6);
    f3a = vec2<f32>(0.196 * asp, 0.488 + dy_fl); f3b = vec2<f32>(0.160 * asp, 0.510 + dy_fl); f3c = vec2<f32>(0.130 * asp, 0.528 + dy_fl);
    f4a = vec2<f32>(0.198 * asp, 0.474 + dy_fl); f4b = vec2<f32>(0.162 * asp, 0.472 + dy_fl); f4c = vec2<f32>(0.134 * asp, 0.476 + dy_fl - sway);
  } else {
    wrist = vec2<f32>(0.778 * asp, 0.448 + dy_fl);
    palm_c = vec2<f32>(0.812 * asp, 0.478 + dy_fl);
    f0a = vec2<f32>(0.796 * asp, 0.480 + dy_fl); f0b = vec2<f32>(0.785 * asp, 0.505 + dy_fl); f0c = vec2<f32>(0.774 * asp, 0.528 + dy_fl - sway);
    f1a = vec2<f32>(0.808 * asp, 0.495 + dy_fl); f1b = vec2<f32>(0.818 * asp, 0.525 + dy_fl); f1c = vec2<f32>(0.824 * asp, 0.548 + dy_fl + sway);
    f2a = vec2<f32>(0.822 * asp, 0.490 + dy_fl); f2b = vec2<f32>(0.848 * asp, 0.514 + dy_fl); f2c = vec2<f32>(0.866 * asp, 0.534 + dy_fl + sway * 0.7);
    f3a = vec2<f32>(0.828 * asp, 0.478 + dy_fl); f3b = vec2<f32>(0.858 * asp, 0.488 + dy_fl); f3c = vec2<f32>(0.880 * asp, 0.496 + dy_fl);
    f4a = vec2<f32>(0.822 * asp, 0.464 + dy_fl); f4b = vec2<f32>(0.852 * asp, 0.460 + dy_fl); f4c = vec2<f32>(0.872 * asp, 0.456 + dy_fl - sway);
  }

  let d_w = sd_taper_cap(pm, wrist, palm_c, 0.0125, 0.0165);
  let d_p = sd_ellipse(pm, palm_c, vec2<f32>(0.0175, 0.0195));
  var d = smin(d_w, d_p, 0.007);
  d = smin(d, sd_qbez_taper(pm, f0a, f0b, f0c, 0.0052, 0.0014), 0.0035);
  d = smin(d, sd_qbez_taper(pm, f1a, f1b, f1c, 0.0046, 0.0012), 0.0032);
  d = smin(d, sd_qbez_taper(pm, f2a, f2b, f2c, 0.0048, 0.0012), 0.0032);
  d = smin(d, sd_qbez_taper(pm, f3a, f3b, f3c, 0.0042, 0.0011), 0.0030);
  d = smin(d, sd_qbez_taper(pm, f4a, f4b, f4c, 0.0038, 0.0010), 0.0028);

  let cov = 1.0 - smoothstep(-aa, aa, d);
  // Broken organic arterial vein cracks (modulated by spatial breakup so lines never look geometric!).
  let v_flow = bm_voro_ridge((pm - wrist) * 58.0, ph * 0.5 + side);
  let v_break = smoothstep(0.32, 0.72, bm_vnoise((pm - wrist) * 85.0 + vec2<f32>(side * 3.1, 1.7)));
  let wrist_dist = length(pm - wrist);
  let palm_zone = 1.0 - smoothstep(0.014, 0.056, wrist_dist);
  let pulse = 0.80 + 0.25 * sin(ph * 2.0 - wrist_dist * 34.0 + side);
  let veins = cov * smoothstep(0.66, 0.96, v_flow) * v_break * (0.42 + 0.95 * palm_zone) * pulse;
  let edge_rim = smoothstep(-0.0030, -0.0002, d) * cov * smoothstep(0.46, 0.88, v_flow) * v_break * palm_zone;
  return vec3<f32>(d, veins, edge_rim);
}

// Sculpted dark obsidian bare legs & toes descending cleanly toward the wet crimson ground smear.
fn eval_legs(pm: vec2<f32>, asp: f32, dy_fl: f32) -> vec2<f32> {
  let f_calf = sd_qbez_taper(
    pm,
    vec2<f32>(0.526 * asp, 0.680 + dy_fl * 0.45),
    vec2<f32>(0.542 * asp, 0.768 + dy_fl * 0.30),
    vec2<f32>(0.546 * asp, 0.848 + dy_fl * 0.16),
    0.024, 0.0125
  );
  let f_heel = sd_ellipse(pm, vec2<f32>(0.544 * asp, 0.868 + dy_fl * 0.12), vec2<f32>(0.0135, 0.019));
  let f_sole = sd_qbez_taper(
    pm,
    vec2<f32>(0.544 * asp, 0.866 + dy_fl * 0.12),
    vec2<f32>(0.549 * asp, 0.892 + dy_fl * 0.08),
    vec2<f32>(0.557 * asp, 0.916 + dy_fl * 0.04),
    0.0152, 0.0142
  );
  let t0 = sd_capsule(pm, vec2<f32>(0.541 * asp, 0.909), vec2<f32>(0.539 * asp, 0.922), 0.0036);
  let t1 = sd_capsule(pm, vec2<f32>(0.548 * asp, 0.911), vec2<f32>(0.547 * asp, 0.925), 0.0037);
  let t2 = sd_capsule(pm, vec2<f32>(0.556 * asp, 0.912), vec2<f32>(0.556 * asp, 0.926), 0.0039);
  let t3 = sd_capsule(pm, vec2<f32>(0.564 * asp, 0.909), vec2<f32>(0.566 * asp, 0.922), 0.0035);
  let d_front = smin(smin(f_calf, f_heel, 0.009), smin(f_sole, min(min(t0, t1), min(t2, t3)), 0.004), 0.007);

  let b_calf = sd_qbez_taper(
    pm,
    vec2<f32>(0.590 * asp, 0.674 + dy_fl * 0.45),
    vec2<f32>(0.583 * asp, 0.748 + dy_fl * 0.30),
    vec2<f32>(0.576 * asp, 0.816 + dy_fl * 0.16),
    0.021, 0.0115
  );
  let b_foot = sd_qbez_taper(
    pm,
    vec2<f32>(0.575 * asp, 0.814 + dy_fl * 0.16),
    vec2<f32>(0.571 * asp, 0.840 + dy_fl * 0.12),
    vec2<f32>(0.564 * asp, 0.864 + dy_fl * 0.08),
    0.0125, 0.0085
  );
  return vec2<f32>(d_front, smin(b_calf, b_foot, 0.008));
}

// High-swept diaphanous tattered cloak leaving bottom-left sunlit sandstone mist open!
fn eval_cloak_sdf(pm: vec2<f32>, asp: f32, dy_fl: f32, ph: f32) -> f32 {
  let fl = sin(ph - pm.y * 7.2 + pm.x * 5.0) * 0.008 * smoothstep(0.46, 0.86, pm.y);

  let cowl = sd_ellipse(pm, vec2<f32>(0.514 * asp, 0.270 + dy_fl), vec2<f32>(0.094, 0.046));
  let sh_l = sd_qbez_taper(pm, vec2<f32>(0.465 * asp, 0.264 + dy_fl), vec2<f32>(0.348 * asp, 0.304 + dy_fl), vec2<f32>(0.248 * asp, 0.440 + dy_fl), 0.058, 0.028);
  let sh_r = sd_qbez_taper(pm, vec2<f32>(0.555 * asp, 0.264 + dy_fl), vec2<f32>(0.680 * asp, 0.294 + dy_fl), vec2<f32>(0.774 * asp, 0.432 + dy_fl), 0.058, 0.028);
  let torso = sd_qbez_taper(pm, vec2<f32>(0.512 * asp, 0.292 + dy_fl), vec2<f32>(0.490 * asp, 0.470 + dy_fl), vec2<f32>(0.456 * asp, 0.640 + dy_fl), 0.116, 0.112);
  let core_r = sd_qbez_taper(pm, vec2<f32>(0.598 * asp, 0.335 + dy_fl), vec2<f32>(0.652 * asp, 0.500 + dy_fl), vec2<f32>(0.635 * asp, 0.708 + dy_fl), 0.064, 0.048);

  // Hanging right cloak edge stays continuous around eyelet perforations (NO floating pebbles!).
  let tail_r = sd_qbez_taper(pm, vec2<f32>(0.640 * asp, 0.60 + dy_fl), vec2<f32>(0.678 * asp, 0.74 + dy_fl * 0.6), vec2<f32>(0.664 * asp, 0.888 + fl * 0.30), 0.052, 0.015);
  let tail_r2 = sd_qbez_taper(pm, vec2<f32>(0.682 * asp, 0.54 + dy_fl), vec2<f32>(0.728 * asp, 0.68 + dy_fl * 0.5), vec2<f32>(0.712 * asp, 0.848 + fl * 0.35), 0.036, 0.008);

  // High-swept lacy left wing matching reference diagonal flow (clears lower-left sandstone mist y > 0.80!).
  let tip1 = sd_qbez_taper(pm, vec2<f32>(0.36 * asp, 0.55 + dy_fl), vec2<f32>(0.20 * asp, 0.63 + fl * 0.8), vec2<f32>(0.02 * asp, 0.70 + fl * 1.3), 0.058, 0.004);
  let tip2 = sd_qbez_taper(pm, vec2<f32>(0.42 * asp, 0.60 + dy_fl), vec2<f32>(0.28 * asp, 0.70 + fl * 0.9), vec2<f32>(0.14 * asp, 0.77 + fl * 1.1), 0.046, 0.004);
  let tip3 = sd_qbez_taper(pm, vec2<f32>(0.47 * asp, 0.64 + dy_fl), vec2<f32>(0.38 * asp, 0.74 + fl * 0.6), vec2<f32>(0.31 * asp, 0.82 + fl * 0.7), 0.036, 0.004);
  let wing_q = rot2(pm - vec2<f32>(0.30 * asp, 0.66 + fl * 0.5), 0.48);
  let wing_env = sd_ellipse(wing_q, vec2<f32>(0.0, 0.0), vec2<f32>(0.150, 0.068));
  let wing = smin(wing_env, smin(tip1, smin(tip2, tip3, 0.022), 0.026), 0.028);

  var d = smin(smin(cowl, sh_l, 0.042), smin(sh_r, torso, 0.042), 0.040);
  d = smin(d, core_r, 0.028);
  d = smin(d, smin(tail_r, tail_r2, 0.020), 0.024);
  d = smin(d, wing, 0.032);

  // Carve inner leg framing arch revealing both bare descending feet.
  let leg_open = sd_ellipse(pm, vec2<f32>(0.560 * asp, 0.838 + dy_fl * 0.2), vec2<f32>(0.056, 0.168));
  d = smax(d, -leg_open, 0.024);

  // Organic domain-warped diagonal tearing focused on the left windswept wing (right drape stays solid!).
  let sw_p = rot2(pm, 0.50);
  let shred_w = fbm2_fast(sw_p * vec2<f32>(11.0, 44.0) + vec2<f32>(0.20 * sin(ph), 0.0));
  let shred_f = bm_vnoise(sw_p * vec2<f32>(26.0, 108.0) - vec2<f32>(0.16 * cos(ph), 0.0));
  let right_keep = 1.0 - 0.72 * smoothstep(0.56 * asp, 0.70 * asp, pm.x);
  let rag_zone = smoothstep(0.46, 0.72, pm.y) * right_keep;
  let left_fray = smoothstep(0.48 * asp, 0.06 * asp, pm.x) * smoothstep(0.48, 0.68, pm.y);
  d = d + rag_zone * ((0.50 - shred_w) * 0.038 + (0.48 - shred_f) * 0.012) + left_fray * (0.48 - shred_w) * 0.060;

  // 3 irregular vertical eyelet tears along lower-right hanging drape.
  let en = (shred_f - 0.5) * 0.0022;
  let h1 = sd_ellipse(pm, vec2<f32>(0.686 * asp, 0.748 + dy_fl * 0.4), vec2<f32>(0.0044, 0.0130)) + en;
  let h2 = sd_ellipse(pm, vec2<f32>(0.692 * asp, 0.790 + dy_fl * 0.35), vec2<f32>(0.0038, 0.0108)) + en;
  let h3 = sd_ellipse(pm, vec2<f32>(0.678 * asp, 0.832 + dy_fl * 0.25), vec2<f32>(0.0034, 0.0090)) + en;
  d = smax(d, -min(min(h1, h2), h3), 0.0025);

  return d;
}

// Fast organic oil-painting drapery fold relief (NO periodic zebra sine stripes!).
fn cloak_fold_height(pm: vec2<f32>, asp: f32, dy_fl: f32) -> f32 {
  let c0 = vec2<f32>(0.508 * asp, 0.252 + dy_fl);
  let rel = pm - c0;
  let r = length(rel);
  // Stretched directional ridged cloth creases draping diagonally down from cowl & shoulders.
  let p_flow = rot2(rel, 0.38) * vec2<f32>(20.0, 5.2);
  let warp = bm_vnoise(rel * vec2<f32>(9.0, 7.0)) * 1.35;
  let n_a = bm_vnoise(p_flow + vec2<f32>(warp, 0.0));
  let ridge_a = 1.0 - abs(n_a * 2.0 - 1.0);
  let n_b = bm_vnoise(rot2(rel, -0.24) * vec2<f32>(26.0, 9.0) + vec2<f32>(0.7, warp * 0.8));
  let ridge_b = 1.0 - abs(n_b * 2.0 - 1.0);
  // Soft rounded cowl collar roll wrapping the base of neck/shoulders smoothly.
  let cowl_roll = exp(-bm_sq((r - 0.068) * 16.0)) * smoothstep(-0.01, 0.06, rel.y + 0.02);
  return ridge_a * ridge_a * 0.72 + ridge_b * 0.40 + cowl_roll * 0.48;
}

// Smooth domed tousled dark hair crown with delicate sweeping side locks (NO spiky hedgehog / NO tentacles!).
fn eval_head_hair(pm: vec2<f32>, asp: f32, dy_fl: f32, ph: f32) -> vec2<f32> {
  let hc = vec2<f32>(0.504 * asp, 0.176 + dy_fl);
  let q = rot2(pm - hc, -0.14);
  let crown = sd_ellipse(q, vec2<f32>(0.002, -0.012), vec2<f32>(0.044, 0.046));
  let face = sd_ellipse(q, vec2<f32>(0.002, 0.010), vec2<f32>(0.030, 0.042));
  let sway = 0.0022 * sin(ph + pm.y * 16.0);
  // Swept graceful thin locks framing left jawline & right temple with wispy extension.
  let s1 = sd_qbez_taper(pm, vec2<f32>(0.456 * asp, 0.155 + dy_fl), vec2<f32>(0.415 * asp, 0.195 + dy_fl), vec2<f32>(0.378 * asp, 0.232 + dy_fl + sway), 0.016, 0.0016);
  let s2 = sd_qbez_taper(pm, vec2<f32>(0.464 * asp, 0.180 + dy_fl), vec2<f32>(0.424 * asp, 0.222 + dy_fl), vec2<f32>(0.392 * asp, 0.262 + dy_fl - sway), 0.014, 0.0014);
  let s3 = sd_qbez_taper(pm, vec2<f32>(0.542 * asp, 0.160 + dy_fl), vec2<f32>(0.562 * asp, 0.205 + dy_fl), vec2<f32>(0.556 * asp, 0.252 + dy_fl + sway * 0.5), 0.014, 0.0020);
  var hair = smin(smin(crown, face, 0.012), smin(s1, smin(s2, s3, 0.010), 0.010), 0.012);
  // Subtle dry-brush feathering strictly along lower-left trailing tips (keeps top crown silhouette smooth!).
  let tip_zone = smoothstep(0.185 + dy_fl, 0.245 + dy_fl, pm.y) * smoothstep(0.51 * asp, 0.41 * asp, pm.x);
  let fine = bm_vnoise(rot2(pm - hc, 0.42) * vec2<f32>(110.0, 22.0));
  hair = hair + (0.5 - fine) * 0.010 * tip_zone;
  return vec2<f32>(hair, face);
}

@fragment
fn fs_main(in: VsOut) -> MrtOut {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;
  let px = 1.0 / res.y;
  let aa = px * 1.1;
  let uv = in.uv;
  let pm = vec2<f32>(uv.x * asp, uv.y);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let ph = BM_TAU * (t / LOOP_T);
  let dy_fl = -0.0038 * sin(ph);

  // Half-res brooding slate-teal -> raw-umber -> sunlit sandstone painterly smoke target.
  let smoke_uv = clamp(uv + vec2<f32>(0.0032 * sin(ph), 0.0016 * cos(ph)), vec2<f32>(0.0), vec2<f32>(1.0));
  var col = textureSampleLevel(smoke_tex, u_samp, smoke_uv, 0.0).rgb;
  var bloom_m = 0.0;

  // Fine directional oil-impasto tooth.
  let impasto = bm_vnoise(rot2(pm, -0.15) * vec2<f32>(20.0, 78.0));
  col = col * (0.94 + 0.12 * impasto);

  // Tilted diagonal wet slashed ground plane (sweeping dry-brush strokes, left mist corner open!).
  let hy = horizon_line(uv.x);
  let gy = ground_edge_line(uv.x);
  let gp = rot2(pm, 0.175);
  let g_warp = (fbm2_fast(gp * vec2<f32>(7.0, 28.0)) - 0.5) * 0.018;
  let slash_a = fbm2_fast(gp * vec2<f32>(6.5, 58.0) + vec2<f32>(1.7, g_warp * 11.0));
  let slash_b = bm_vnoise(gp * vec2<f32>(18.0, 132.0) - vec2<f32>(0.4, 2.3));
  let ground_cov = smoothstep(gy + g_warp - 0.012, gy + g_warp + 0.008, uv.y);

  // Luminous pale sandstone-rose streaks skimming above the dark wet ground cut.
  let shelf_band = smoothstep(hy - 0.036, hy + 0.014, uv.y) * (1.0 - ground_cov);
  let shelf_streak = smoothstep(0.34, 0.76, slash_a * 0.68 + slash_b * 0.32);
  col = col + vec3<f32>(0.76, 0.52, 0.38) * shelf_band * shelf_streak * (0.36 + 0.64 * smoothstep(0.12, 0.96, uv.x));

  // Deep cool obsidian-teal slashed foreground plane reflecting brushed sandstone scratches.
  let g_dark = vec3<f32>(0.0030, 0.0115, 0.0120);
  let g_mid = vec3<f32>(0.028, 0.032, 0.028);
  let g_dry = smoothstep(0.48, 0.84, slash_a * 0.62 + slash_b * 0.38);
  let g_sheen = vec3<f32>(0.40, 0.28, 0.20) * pow(g_dry, 2.4) * smoothstep(0.0, 0.12, 1.0 - abs(uv.y - (gy + 0.018))) * smoothstep(0.28, 0.96, uv.x);
  col = mix(col, mix(g_dark, g_mid, g_dry * 0.88) + g_sheen, ground_cov);

  // Layer 1: Slender distressed spiked arterial-crimson solar eclipse halo.
  let halo = eval_eclipse_halo(pm, asp, t, ph, aa);
  col = col + bm_crimson_agx(halo.glow * 0.28);
  col = col + bm_crimson_agx(halo.intensity);
  bloom_m = max(bloom_m, clamp(halo.intensity * 0.44 + halo.glow * 0.10, 0.0, 0.88));

  // Layer 2: Bare descending legs & toes (dark obsidian silhouette + razor-thin crimson rim light!).
  let legs = eval_legs(pm, asp, dy_fl);
  let f_leg_cov = 1.0 - smoothstep(-aa, aa, legs.x);
  let b_leg_cov = 1.0 - smoothstep(-aa, aa, legs.y);
  let leg_dark = vec3<f32>(0.0022, 0.0076, 0.0080);
  let leg_lit = vec3<f32>(0.015, 0.019, 0.017);

  let b_rim = smoothstep(-0.0030, -0.0002, legs.y) * smoothstep(0.570 * asp, 0.556 * asp, pm.x) * smoothstep(0.76, 0.86, pm.y) * b_leg_cov;
  col = mix(col, leg_dark + bm_crimson_agx(b_rim * 1.45), b_leg_cov);
  bloom_m = max(bloom_m, b_rim * 0.46);

  let f_rim_l = smoothstep(-0.0030, -0.0002, legs.x) * smoothstep(0.552 * asp, 0.535 * asp, pm.x) * smoothstep(0.71, 0.80, pm.y);
  let f_rim_r = smoothstep(-0.0020, -0.0002, legs.x) * smoothstep(0.555 * asp, 0.566 * asp, pm.x) * smoothstep(0.84, 0.90, pm.y);
  let leg_spec = smoothstep(0.545 * asp, 0.562 * asp, pm.x) * smoothstep(0.80, 0.90, pm.y) * 0.35;
  let drop_sp = smoothstep(0.74, 0.90, bm_vnoise(pm * vec2<f32>(110.0, 62.0))) * smoothstep(0.81, 0.90, pm.y);
  let f_rim = (f_rim_l * 1.95 + f_rim_r * 0.85 + drop_sp * 0.45) * f_leg_cov;
  col = mix(col, mix(leg_dark, leg_lit, leg_spec) + bm_crimson_agx(f_rim), f_leg_cov);
  bloom_m = max(bloom_m, clamp(f_rim * 0.32, 0.0, 0.72));

  // Fine hairline vertical crimson drip threads falling behind heel into wet puddle.
  let dr1 = (1.0 - smoothstep(0.0005, 0.0014, abs(pm.x - 0.533 * asp))) * smoothstep(0.84, 0.87, pm.y) * (1.0 - smoothstep(0.925, 0.946, pm.y));
  let dr2 = (1.0 - smoothstep(0.0004, 0.0012, abs(pm.x - 0.522 * asp))) * smoothstep(0.79, 0.82, pm.y) * (1.0 - smoothstep(0.87, 0.90, pm.y));
  let drips = (dr1 * 0.72 + dr2 * 0.45) * (0.72 + 0.28 * sin(ph * 2.0 - pm.y * 42.0));
  col = col + bm_crimson_agx(drips * 1.15);
  bloom_m = max(bloom_m, drips * 0.40);

  // Layer 3: Sculpted velvety matte charcoal-slate tattered cloak (wispy ragged alpha edge, zero bloom!).
  let d_cloak = eval_cloak_sdf(pm, asp, dy_fl, ph);
  let wisp_feather = aa + 0.0085 * smoothstep(0.45 * asp, 0.08 * asp, pm.x) * smoothstep(0.55, 0.78, pm.y);
  let cloak_cov = 1.0 - smoothstep(-aa, wisp_feather, d_cloak);
  let eps = 0.0040;
  let h0 = cloak_fold_height(pm, asp, dy_fl);
  let hx = cloak_fold_height(pm + vec2<f32>(eps, 0.0), asp, dy_fl);
  let hy_f = cloak_fold_height(pm + vec2<f32>(0.0, eps), asp, dy_fl);
  let n_cl = bm_safe_norm(vec3<f32>((h0 - hx) * 0.60, (h0 - hy_f) * 0.60, 0.022));

  let l_key = bm_safe_norm(vec3<f32>(0.42, -0.72, 0.56));
  let l_rim = bm_safe_norm(vec3<f32>(0.52, 0.60, 0.45));
  let d_key = max(dot(n_cl, l_key), 0.0);
  let d_rim = max(dot(n_cl, l_rim), 0.0);

  // Richer sculpted charcoal-obsidian folds readable across cowl, right arm, and sweeping drapes!
  let cloak_base = vec3<f32>(0.0032, 0.0094, 0.0098);
  let cloak_fold = vec3<f32>(0.0175, 0.0235, 0.0220);
  let cloak_warm = vec3<f32>(0.054, 0.036, 0.024);
  let edge_ao = smoothstep(-0.048, 0.0, d_cloak);
  let cowl_light = smoothstep(0.44, 0.24, pm.y) * smoothstep(0.32 * asp, 0.64 * asp, pm.x);
  let drape_light = smoothstep(0.44 * asp, 0.70 * asp, pm.x) * smoothstep(0.28, 0.68, pm.y);
  var cloak_col = cloak_base
    + cloak_fold * (d_key * (0.42 + 0.85 * cowl_light + 0.52 * drape_light) + 0.16 * edge_ao)
    + cloak_warm * (d_rim * smoothstep(0.56, 0.90, pm.y) * (0.38 + 0.62 * edge_ao) * 0.62);

  let c_rel = (pm - vec2<f32>(0.46 * asp, 0.45)) * vec2<f32>(1.15, 0.78);
  cloak_col = cloak_col * (1.0 - 0.36 * exp(-dot(c_rel, c_rel) * 28.0));
  let halo_kiss = exp(-max(length(pm - vec2<f32>(0.47 * asp, 0.22)) - 0.11, 0.0) * 14.0) * smoothstep(0.34, 0.24, pm.y);
  cloak_col = cloak_col + bm_crimson_agx(halo_kiss * 0.026 * d_key);

  col = mix(col, cloak_col, cloak_cov);
  bloom_m = mix(bloom_m, 0.0, cloak_cov * 0.98);

  // Layer 4: Slender shadowed clawed hands with subtle amber underside catch & arterial veins.
  let hl = eval_hand(pm, asp, -1.0, dy_fl, ph, aa);
  let hr = eval_hand(pm, asp,  1.0, dy_fl, ph, aa);
  let hand_dark = vec3<f32>(0.0030, 0.0086, 0.0088);
  let hl_cov = 1.0 - smoothstep(-aa, aa, hl.x);
  let hr_cov = 1.0 - smoothstep(-aa, aa, hr.x);
  let hl_warm = smoothstep(0.46, 0.55, pm.y) * smoothstep(-0.0035, 0.0, hl.x) * 0.036;
  let hr_warm = smoothstep(0.45, 0.54, pm.y) * smoothstep(-0.0035, 0.0, hr.x) * 0.036;
  let hl_cr = hl.y * 1.15 + hl.z * 0.62;
  let hr_cr = hr.y * 1.15 + hr.z * 0.62;
  col = mix(col, hand_dark + vec3<f32>(hl_warm, hl_warm * 0.65, hl_warm * 0.45) + bm_crimson_agx(hl_cr), hl_cov);
  col = mix(col, hand_dark + vec3<f32>(hr_warm, hr_warm * 0.65, hr_warm * 0.45) + bm_crimson_agx(hr_cr), hr_cov);
  bloom_m = max(bloom_m, clamp((hl_cr * hl_cov + hr_cr * hr_cov) * 0.36, 0.0, 0.66));

  // Layer 5: Smooth domed windswept hair crown, pitch-black shadow face, & razor-tiny pinpoint crimson eyes.
  let hh = eval_head_hair(pm, asp, dy_fl, ph);
  let hair_cov = 1.0 - smoothstep(-aa, aa, hh.x);
  let face_cov = 1.0 - smoothstep(-aa, aa, hh.y);
  let h_strand = bm_vnoise(rot2(pm - vec2<f32>(0.50 * asp, 0.17), 0.36) * vec2<f32>(96.0, 14.0));
  let hair_rim = smoothstep(-0.006, -0.0004, hh.x) * halo.glow * 0.24;
  let hair_col = vec3<f32>(0.0024, 0.0068, 0.0072) * (0.70 + 0.48 * h_strand) + bm_crimson_agx(hair_rim);
  col = mix(col, hair_col, hair_cov);
  col = mix(col, vec3<f32>(0.0009, 0.0020, 0.0022), face_cov);
  bloom_m = mix(bloom_m, 0.0, hair_cov * 0.98);

  // Subtle backlit red hair glint beside left jawline.
  let j_gl = sd_taper_cap(pm, vec2<f32>(0.464 * asp, 0.214 + dy_fl), vec2<f32>(0.468 * asp, 0.236 + dy_fl), 0.0040, 0.0020);
  col = col + bm_crimson_agx(exp(-max(j_gl, 0.0) * 180.0) * smoothstep(0.42, 0.85, h_strand) * 0.30);

  // Two distinct razor-tiny burning arterial-crimson eyes placed squarely inside the dark shadow face!
  let el_c = vec2<f32>(0.483 * asp, 0.172 + dy_fl);
  let er_c = vec2<f32>(0.519 * asp, 0.165 + dy_fl);
  let dl_eye = length(rot2(pm - el_c, 0.22) * vec2<f32>(0.98, 1.95));
  let dr_eye = length(rot2(pm - er_c, 0.22) * vec2<f32>(0.92, 1.75));
  let eye_pulse = 0.94 + 0.08 * sin(ph * 2.0);
  let eye_core = (exp(-dl_eye * dl_eye * 185000.0) * 2.8 + exp(-dr_eye * dr_eye * 145000.0) * 3.6) * eye_pulse;
  let eye_halo = (exp(-dl_eye * 300.0) * 0.16 + exp(-dr_eye * 260.0) * 0.24) * eye_pulse;
  col = col + bm_crimson_agx(eye_core + eye_halo);
  bloom_m = max(bloom_m, clamp((eye_core + eye_halo) * 0.34, 0.0, 0.90));

  // Layer 6: Deep wet arterial-crimson ground smear seated squarely INTO the slashed dark foreground plane!
  let pc = vec2<f32>(0.556 * asp, 0.944);
  let pq = rot2(pm - pc, 0.180);
  let pud_n = fbm2_fast(pq * vec2<f32>(20.0, 88.0) + vec2<f32>(0.12 * sin(ph), 0.0));
  let d_pud = length(pq / vec2<f32>(0.118, 0.0105)) - (0.58 + 0.68 * pud_n);
  // Carve wet slate dry-brush reflection cuts through the blood smear so it sits INTO the ground plane!
  let pool_break = smoothstep(0.24, 0.72, slash_a * 0.72 + pud_n * 0.28);
  let pud_cov = (1.0 - smoothstep(-0.20, 0.18, d_pud)) * smoothstep(0.895, 0.925, uv.y) * (0.45 + 0.55 * pool_break);
  let pud_hot = exp(-length(pq / vec2<f32>(0.036, 0.0068)) * 1.55);
  let pud_streak = exp(-abs(pq.y) * 140.0) * exp(-abs(pq.x) * 7.5) * pool_break;

  var licks = 0.0;
  for (var i = 0; i < 6; i = i + 1) {
    let fi = f32(i);
    let lx = (fi - 2.5) * 0.020 + 0.005 * sin(fi * 3.1);
    let lh = 0.012 + 0.012 * fract(fi * 0.37) * (0.85 + 0.22 * sin(ph * 2.0 + fi));
    let ld = sd_taper_cap(pq, vec2<f32>(lx, -0.001), vec2<f32>(lx + 0.0018 * sin(fi), -lh), 0.0015, 0.0004);
    licks = licks + (1.0 - smoothstep(-aa, aa, ld));
  }
  let pool_col = bm_crimson_agx((0.46 + 1.25 * pud_hot) * (0.94 + 0.08 * sin(ph * 2.0)));
  col = mix(col, pool_col, clamp(pud_cov * 0.85 + pud_streak * 0.50, 0.0, 0.95));
  col = col + bm_crimson_agx(licks * 0.76);
  bloom_m = max(bloom_m, clamp((pud_cov * (0.28 + 0.52 * pud_hot) + licks * 0.44), 0.0, 0.70));

  // Subtle floating dust & dark ash motes across warm mist and halo void.
  let dust_grid = pm * 52.0 + vec2<f32>(0.32 * cos(ph), -0.40 * sin(ph));
  let dc = floor(dust_grid);
  let df = fract(dust_grid) - vec2<f32>(0.5);
  let dh = bm_hash22(dc);
  let mote = smoothstep(0.068, 0.012, length(df - (dh - vec2<f32>(0.5)) * 0.65)) * step(0.955, dh.x);
  col = col * (1.0 - mote * 0.45 * smoothstep(0.45, 0.85, uv.y));
  col = col + bm_crimson_agx(mote * 0.38 * step(0.978, dh.y) * (1.0 - smoothstep(0.32, 0.50, uv.y)));

  // Soft outer vignette grounding figure & halo.
  let vc = (uv - vec2<f32>(0.5, 0.46)) * vec2<f32>(1.30, 1.08);
  let vig = 1.0 - 0.14 * smoothstep(0.54, 1.24, dot(vc, vc));
  col = max(col * vig, vec3<f32>(0.0));

  var out: MrtOut;
  out.color = vec4<f32>(col, 1.0);
  out.mask = vec4<f32>(bloom_m, 0.0, 0.0, 1.0);
  return out;
}
