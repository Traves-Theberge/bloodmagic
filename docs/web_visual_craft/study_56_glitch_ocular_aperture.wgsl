// SPDX-License-Identifier: MIT
// Study 56 — Glitch Ocular Aperture (CD-56, study_id 55, hdr-stdlib v5).
// Split mechanical iris aperture bridging icy glitch scanlines and obsidian circuits.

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

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

const AP_CTR: vec2<f32> = vec2<f32>(0.527, 0.469);
const AP_RAD: f32 = 0.194;

fn hash11(x: f32) -> f32 {
  return fract(sin(x * 127.1 + 31.7) * 43758.5453123);
}

fn split_edge_x(y: f32, t: f32) -> f32 {
  let b0 = floor(y * 10.0);
  let b1 = floor(y * 27.0);
  let b2 = floor(y * 68.0);
  let n0 = (hash11(b0 + 1.3) - 0.5) * 0.044;
  let n1 = (hash11(b1 + 17.9) - 0.5) * 0.032;
  let n2 = (hash11(b2 + 43.1) - 0.5) * 0.018;
  let drift = sin(b1 * 1.9 + t * 2.2) * 0.008 * step(0.62, hash11(b1 + 91.3));
  let top_jut = smoothstep(0.14, 0.0, y) * 0.012;
  let bot_jut = smoothstep(0.72, 0.94, y) * 0.056;
  let eye_dip = -exp(-bm_sq((y - 0.46) * 5.8)) * 0.012;
  return 0.556 + n0 * 0.65 + n1 * 0.60 + n2 * 0.50 + drift + top_jut + bot_jut + eye_dip;
}

fn band_shift_x(y: f32, t: f32) -> f32 {
  let b_coarse = floor(y * 24.0);
  let b_fine = floor(y * 78.0);
  let g_coarse = step(0.72, hash11(b_coarse + 7.1));
  let g_fine = step(0.78, hash11(b_fine + 31.4));
  let j_c = (hash11(b_coarse + 19.7) - 0.5) * 0.042 * g_coarse;
  let j_f = (hash11(b_fine + 53.3) - 0.5) * 0.022 * g_fine;
  let anim = sin(t * 2.6 + b_fine * 2.3) * 0.005 * g_fine;
  return j_c + j_f + anim;
}

// Smooth natural human eye opening curves wrapping cleanly around AP_CTR=(0.527, 0.469).
fn upper_lid_y(x: f32) -> f32 {
  let s = clamp((x - 0.055) / 0.830, 0.0, 1.0);
  // Smooth asymmetrical arch: gentle slope from flat inner duct, rounded plateau above iris, clean outer drop.
  let t_peak = 0.568;
  let u_l = clamp(s / t_peak, 0.0, 1.0);
  let u_r = clamp((1.0 - s) / (1.0 - t_peak), 0.0, 1.0);
  let arch_l = u_l * u_l * (3.0 - 2.0 * u_l);
  let arch_r = u_r * u_r * (3.0 - 2.0 * u_r);
  let arch = select(arch_r, arch_l, s < t_peak);
  let round_top = sin(clamp(s, 0.0, 1.0) * BM_PI);
  return 0.522 - mix(arch, round_top, 0.28) * 0.206;
}

fn lower_lid_y(x: f32) -> f32 {
  let s = clamp((x - 0.055) / 0.830, 0.0, 1.0);
  let t_peak = 0.568;
  let u_l = clamp(s / t_peak, 0.0, 1.0);
  let u_r = clamp((1.0 - s) / (1.0 - t_peak), 0.0, 1.0);
  let sag = select(u_r * u_r * (3.0 - 2.0 * u_r), u_l * u_l * (3.0 - 2.0 * u_l), s < t_peak);
  let left_flat = -0.008 * smoothstep(0.32, 0.04, s);
  let right_lift = -0.014 * smoothstep(0.62, 1.0, s);
  return 0.548 + sag * 0.062 + left_flat + right_lift;
}

// Seam-hugging architectural glitch shards with sparse clean far-left & far-right obsidian.
fn eval_glitch_blocks(p: vec2<f32>, sx: f32, t: f32, detail: f32) -> vec4<f32> {
  let dx = p.x - sx;
  let dist_s = abs(dx);
  let is_r = step(0.0, dx);
  // Left: clean icy scanlines with rich seam/upper-center slate clusters; right: tight seam cascade.
  let rift_l = exp(-dist_s * 7.2) * 0.92 + exp(-dist_s * 2.8) * smoothstep(0.30, 0.0, p.y) * 0.62;
  let rift_r = exp(-dist_s * 12.0) * 0.95 + smoothstep(0.89, 0.99, p.y) * 0.22 + smoothstep(0.22, 0.0, p.y) * exp(-max(dx - 0.04, 0.0) * 6.5) * 0.34;
  let rift_env = mix(rift_l, rift_r, is_r);

  // Coarse blocks near seam & upper/lower anchors.
  let c_scale = vec2<f32>(14.0, 22.0) * (0.86 + 0.14 * detail);
  let cp = vec2<f32>(p.x + band_shift_x(p.y, t) * 0.25, p.y) * c_scale;
  let ci = floor(cp);
  let cf = fract(cp);
  let ch = bm_hash21(ci + vec2<f32>(3.1, 7.7));
  let ch2 = bm_hash21(ci + vec2<f32>(19.3, 41.9));
  let c_on = step(1.0 - clamp(rift_env * 0.52, 0.0, 0.72), ch);
  let cw = 0.22 + 0.72 * ch2;
  let chh = 0.18 + 0.58 * bm_hash21(ci + vec2<f32>(29.1, 5.4));
  let cx0 = 0.5 * (1.0 - cw);
  let cy0 = 0.5 * (1.0 - chh);
  let cm = c_on * step(cx0, cf.x) * step(cf.x, cx0 + cw) * step(cy0, cf.y) * step(cf.y, cy0 + chh);

  // Medium stepped horizontal pixel-shift bars with crisp RGB chromatic offset.
  let m_scale = vec2<f32>(28.0, 62.0) * (0.82 + 0.18 * detail);
  let mp = vec2<f32>(p.x + band_shift_x(p.y, t) * 0.52, p.y) * m_scale;
  let mi = floor(mp);
  let mf = fract(mp);
  let mh = bm_hash21(mi + vec2<f32>(11.7, 23.3));
  let m_prob = rift_env * 0.42 + exp(-bm_sq((p.y - 0.52) * 5.0)) * exp(-max(dx - 0.18, 0.0) * 5.2) * is_r * 0.14;
  let m_on = step(1.0 - clamp(m_prob, 0.0, 0.68), mh);
  let mw = 0.26 + 0.68 * bm_hash21(mi + vec2<f32>(61.2, 3.7));
  let mhh = 0.18 + 0.52 * bm_hash21(mi + vec2<f32>(17.4, 83.1));
  let mm = m_on * step(0.5 - 0.5 * mw, mf.x) * step(mf.x, 0.5 + 0.5 * mw) * step(0.5 - 0.5 * mhh, mf.y) * step(mf.y, 0.5 + 0.5 * mhh);

  let m_edge_l = m_on * step(0.5 - 0.5 * mw - 0.12, mf.x) * step(mf.x, 0.5 - 0.5 * mw + 0.05) * step(0.5 - 0.5 * mhh, mf.y) * step(mf.y, 0.5 + 0.5 * mhh);
  let m_edge_r = m_on * step(0.5 + 0.5 * mw - 0.05, mf.x) * step(mf.x, 0.5 + 0.5 * mw + 0.12) * step(0.5 - 0.5 * mhh, mf.y) * step(mf.y, 0.5 + 0.5 * mhh);
  let c_edge_l = c_on * step(cx0 - 0.08, cf.x) * step(cf.x, cx0 + 0.04) * step(cy0, cf.y) * step(cf.y, cy0 + chh);
  let c_edge_r = c_on * step(cx0 + cw - 0.04, cf.x) * step(cf.x, cx0 + cw + 0.08) * step(cy0, cf.y) * step(cf.y, cy0 + chh);

  // Fine shimmering micro-data chips hugging the central rift.
  let f_scale = vec2<f32>(58.0, 118.0);
  let fp = vec2<f32>(p.x + 0.008 * sin(t * 1.9 + floor(p.y * f_scale.y)), p.y) * f_scale;
  let fi = floor(fp);
  let ff = fract(fp);
  let fh = bm_hash21(fi + vec2<f32>(37.9, 71.1));
  let f_on = step(1.0 - clamp(rift_env * 0.24, 0.0, 0.38), fh);
  let fm = f_on * step(0.18, ff.x) * step(ff.x, 0.86) * step(0.24, ff.y) * step(ff.y, 0.78);

  let fill = max(max(cm * 0.82, mm), fm * 0.74);
  let edge_l = max(c_edge_l * 0.82, m_edge_l);
  let edge_r = max(c_edge_r * 0.82, m_edge_r);
  let tone = clamp(ch2 * 0.55 + bm_hash21(mi + vec2<f32>(4.9, 55.2)) * 0.45, 0.0, 1.0);
  return vec4<f32>(fill, edge_l, edge_r, tone);
}

// Subtle etched obsidian circuit traces with crisp animated traveling telemetry pulses.
fn eval_obsidian_circuits(p: vec2<f32>, t: f32, detail: f32) -> vec3<f32> {
  let sc = vec2<f32>(20.0, 24.0) * (0.88 + 0.12 * detail);
  let q = p * sc;
  let ci = floor(q);
  let cf = fract(q);
  let h = bm_hash21(ci + vec2<f32>(2.7, 9.1));
  let h2 = bm_hash21(ci + vec2<f32>(15.3, 33.7));
  let h3 = bm_hash21(ci + vec2<f32>(47.1, 13.5));

  let has_h = step(0.54, h);
  let has_v = step(0.56, h2);
  let line_w = 0.038;
  let trace_h = has_h * (1.0 - smoothstep(line_w * 0.45, line_w * 1.25, abs(cf.y - 0.5)));
  let trace_v = has_v * (1.0 - smoothstep(line_w * 0.45, line_w * 1.25, abs(cf.x - 0.5)));
  let trace = max(trace_h, trace_v);

  let via_d = length(cf - vec2<f32>(0.5));
  let via = step(0.70, h3) * (1.0 - smoothstep(0.065, 0.105, via_d)) * smoothstep(0.025, 0.042, via_d);

  // Bright traveling pulses fade in cleanly as t advances so t=0 stays pure dark obsidian matching ref.
  let mot_gate = smoothstep(0.0, 0.16, t);
  let spd_h = 0.78 + 1.30 * hash11(ci.y * 7.3 + 2.1);
  let ph_h = fract(p.x * 2.1 - t * spd_h * select(-1.0, 1.0, hash11(ci.y * 3.9) > 0.5) + hash11(ci.y * 11.7));
  let pulse_h = trace_h * exp(-bm_sq((ph_h - 0.5) * 9.5)) * step(0.38, hash11(ci.y * 5.7 + 1.3));

  let spd_v = 0.65 + 1.15 * hash11(ci.x * 9.1 + 4.3);
  let ph_v = fract(p.y * 1.9 + t * spd_v * select(-1.0, 1.0, hash11(ci.x * 4.1) > 0.5) + hash11(ci.x * 13.3));
  let pulse_v = trace_v * exp(-bm_sq((ph_v - 0.5) * 10.0)) * step(0.40, hash11(ci.x * 6.3 + 8.9));

  let pulse = clamp(pulse_h + pulse_v, 0.0, 1.0) * (0.25 + 0.75 * mot_gate);
  let warm = step(0.82, hash11(ci.x * 19.7 + ci.y * 3.1));
  let base_etch = vec3<f32>(0.005, 0.009, 0.011) * trace + vec3<f32>(0.010, 0.018, 0.022) * via;
  let p_col = mix(vec3<f32>(0.08, 1.25, 2.45), vec3<f32>(1.70, 0.36, 0.14), warm);
  return base_etch + p_col * pulse * 0.62;
}

// Lush layered curved glitch-sliced eyelashes rising from the low upper lid across the smoky brow zone.
fn eval_lashes(p: vec2<f32>, asp: f32, is_upper: bool, t: f32) -> vec2<f32> {
  let gx = p.x + band_shift_x(p.y, t) * 0.45;
  let px = clamp(gx, 0.02, 0.98);
  let ly = select(lower_lid_y(px), upper_lid_y(px), is_upper);
  let dy = select(p.y - ly, ly - p.y, is_upper);
  // Longer upper lashes fill the iconic smoky fanned arch (y ~ 0.24..0.46) directly above the sleek cavity!
  let max_len = select(0.118, 0.240, is_upper);
  if (dy < -0.014 || dy > max_len) {
    return vec2<f32>(0.0);
  }
  let s = (px - 0.055) / 0.835;
  if (s < -0.08 || s > 1.08) {
    return vec2<f32>(0.0);
  }
  let v_norm = clamp(dy / max_len, 0.0, 1.0);
  let fan_dir = (s - 0.50) * select(0.36, 0.88, is_upper);
  let curl = fan_dir * v_norm * v_norm * 0.52 + select(0.024, 0.082, is_upper) * (s - 0.48) * v_norm;
  let u_base = s - curl;

  var cov = 0.0;
  var rim = 0.0;
  for (var layer = 0; layer < 3; layer = layer + 1) {
    let fl = f32(layer);
    let freq = select(58.0, 82.0, is_upper) + fl * 25.0;
    let u_sc = u_base * freq + fl * 0.37;
    let idx = floor(u_sc);
    for (var k = -1; k <= 1; k = k + 1) {
      let id = idx + f32(k);
      let sid = id + fl * 137.0 + select(500.0, 0.0, is_upper);
      let r0 = hash11(sid * 1.13 + 3.7);
      let r1 = hash11(sid * 2.71 + 9.2);
      let r2 = hash11(sid * 4.19 + 17.5);
      let root_s = (id + 0.16 + 0.68 * r0) / freq;
      let env_s = smoothstep(-0.02, 0.12, root_s) * smoothstep(1.04, 0.86, root_s);
      let gap = step(0.09, r2);
      let lash_len = (0.46 + 0.54 * r1) * (0.58 + 0.52 * sin(clamp(root_s, 0.0, 1.0) * BM_PI));
      let len_mask = (1.0 - smoothstep(lash_len * 0.52, lash_len, v_norm)) * smoothstep(-0.02, 0.022, v_norm);
      let sway = (r0 - 0.5) * 0.24 * v_norm + (r1 - 0.5) * 0.20 * v_norm * v_norm;
      let center_u = root_s + sway * 0.08;
      let dist_u = abs(u_base - center_u) * asp;
      let half_w = mix(select(0.0036, 0.0056, is_upper), 0.00060, bm_pow_safe(v_norm / max(lash_len, 0.2), 0.72));
      let strand = (1.0 - smoothstep(half_w * 0.42, half_w * 1.48, dist_u)) * len_mask * env_s * gap;
      cov = max(cov, strand * (0.78 + 0.22 * r2));
      rim = max(rim, strand * smoothstep(0.56, 0.84, root_s) * r1 * (1.0 - v_norm * 0.45));
    }
  }
  return vec2<f32>(cov, rim);
}

// Crisp mechanical iris aperture: razor-thin red rim, velvety obsidian middle band, dual white segmented rings.
fn eval_aperture(d: vec2<f32>, t: f32, detail: f32, bloom_out: ptr<function, f32>) -> vec4<f32> {
  let breathe = 1.0 + 0.036 * sin(t * 1.45) + 0.010 * sin(t * 2.9);
  let r = length(d);
  let ang = atan2(d.y, d.x);
  if (r > 0.226) {
    *bloom_out = 0.0;
    return vec4<f32>(0.0);
  }
  let rn = r / breathe;
  let outer_mask = 1.0 - smoothstep(AP_RAD - 0.003, AP_RAD + 0.004, r);
  let inner_aperture = 1.0 - smoothstep(0.181, 0.186, r);

  var col = vec3<f32>(0.019, 0.018, 0.017) * outer_mask;
  var bloom = 0.0;

  let pupil_rad = 0.072 * (1.0 + 0.048 * sin(t * 1.45 + 0.6));
  let pupil_mask = 1.0 - smoothstep(pupil_rad - 0.004, pupil_rad + 0.003, r);
  let dust_p = d * 210.0;
  let dust_h = bm_hash21(floor(dust_p) + vec2<f32>(7.3, 19.1));
  let pupil_dust = step(0.986, dust_h) * (1.0 - smoothstep(0.14, 0.42, length(fract(dust_p) - 0.5))) * 0.14 * (0.65 + 0.35 * sin(t * 3.1 + dust_h * 20.0));
  col = mix(col, vec3<f32>(0.042, 0.039, 0.034) + vec3<f32>(pupil_dust), pupil_mask);

  // 12 overlapping curved mechanical iris shutter blades rotating continuously.
  let blade_rot = t * 0.24 + 0.07 * sin(t * 1.45);
  let blade_ang = ang + blade_rot + (rn - 0.07) * 6.0;
  let blade_ph = fract(blade_ang * (12.0 / BM_TAU));
  let blade_edge = (1.0 - smoothstep(0.0, 0.046, blade_ph)) + (1.0 - smoothstep(0.958, 1.0, blade_ph));
  let blade_band = smoothstep(pupil_rad - 0.002, pupil_rad + 0.008, r) * (1.0 - smoothstep(0.176, 0.184, r));
  let blade_sheen = 0.008 + 0.018 * (1.0 - blade_ph) * (0.5 + 0.5 * cos(ang * 2.0 - t * 0.6));
  col = col + vec3<f32>(blade_sheen * 0.96, blade_sheen * 0.99, blade_sheen * 1.04) * blade_band;
  col = col + vec3<f32>(0.09, 0.10, 0.12) * blade_edge * blade_band * 0.48;

  // Razor-thin fiery coral-red outer bezel rim.
  let red_ring_d = abs(r - 0.1895);
  let red_ang = ang - t * 0.16;
  let red_notch = 1.0 - step(0.94, fract(red_ang * (5.0 / BM_TAU) + 0.2));
  let red_ring = (1.0 - smoothstep(0.0014, 0.0032, red_ring_d)) * (0.76 + 0.24 * red_notch);
  let red_pulse = 0.90 + 0.30 * sin(red_ang * 2.0 + t * 2.0);
  col = col + vec3<f32>(1.45, 0.11, 0.05) * red_ring * red_pulse;
  bloom = max(bloom, red_ring * 0.48);

  // Outer bright pure-white segmented ring (asymmetric crisp arcs matching ref silhouette).
  let out_ang = ang + t * 0.42;
  let seg_o = fract(out_ang * (8.0 / BM_TAU));
  let seg_oid = floor(out_ang * (8.0 / BM_TAU));
  let gap_o = step(0.14, seg_o) * (1.0 - step(0.86, seg_o) * step(0.30, hash11(seg_oid + 5.1)));
  let notch_o = 1.0 - (1.0 - step(0.044, abs(fract(out_ang * (16.0 / BM_TAU)) - 0.5))) * 0.88;
  let o_r = 0.145;
  let o_ring = (1.0 - smoothstep(0.0046, 0.0080, abs(rn - o_r))) * gap_o * notch_o;
  let o_sub = (1.0 - smoothstep(0.0010, 0.0022, abs(rn - 0.135))) * step(0.36, fract(out_ang * (24.0 / BM_TAU)));
  let fl_ang = out_ang * (36.0 / BM_TAU);
  let fl_on = step(0.52, hash11(floor(fl_ang) + 12.7));
  let fl_arc = (1.0 - smoothstep(0.0016, 0.0038, abs(rn - 0.172))) * fl_on * step(0.28, fract(fl_ang)) * step(fract(fl_ang), 0.72);
  let o_glow = exp(-bm_sq((rn - o_r) / 0.014)) * 0.18 * gap_o;
  col = col + vec3<f32>(7.6, 7.9, 8.4) * (o_ring + o_sub * 0.48 + fl_arc * 0.62) + vec3<f32>(0.8, 0.9, 1.05) * o_glow;
  bloom = max(bloom, clamp(o_ring * 0.84 + fl_arc * 0.42, 0.0, 1.0));

  // Inner bright pure-white segmented ring (counter-rotating crisp thin arc).
  let in_ang = ang - t * 0.62;
  let seg_i = fract(in_ang * (6.0 / BM_TAU));
  let gap_i = step(0.075, seg_i) * step(seg_i, 0.925);
  let i_r = 0.083;
  let i_ring = (1.0 - smoothstep(0.0028, 0.0054, abs(rn - i_r))) * gap_i;
  let i_glow = exp(-bm_sq((rn - i_r) / 0.009)) * 0.18 * gap_i;
  col = col + vec3<f32>(8.6, 9.0, 9.6) * i_ring + vec3<f32>(0.9, 1.0, 1.15) * i_glow;
  bloom = max(bloom, clamp(i_ring * 0.88, 0.0, 1.0));

  // Crisp micro-stipples & HUD dashes popping over dark obsidian middle band.
  let mid_env = smoothstep(0.088, 0.094, rn) * (1.0 - smoothstep(0.132, 0.139, rn));
  var speck = 0.0;
  var red_pip = 0.0;
  if (mid_env > 0.01) {
    let tr_rot = ang + t * 0.26;
    let tr_r = (rn - 0.091) / 0.044;
    let ring_idx = floor(tr_r * 5.0 * (0.85 + 0.15 * detail));
    let ring_f = fract(tr_r * 5.0 * (0.85 + 0.15 * detail));
    let cells = 36.0 + ring_idx * 12.0;
    let cell_a = (tr_rot + select(0.0, t * 0.38, (u32(ring_idx) & 1u) == 1u)) * (cells / BM_TAU);
    let ai = floor(cell_a);
    let af = fract(cell_a);
    let ah = bm_hash21(vec2<f32>(ai, ring_idx * 7.3 + 4.1));
    let ah2 = bm_hash21(vec2<f32>(ai + 19.7, ring_idx * 3.9));
    let twinkle = 0.65 + 0.35 * sin(t * (3.0 + 3.0 * ah2) + ah * 31.4);
    let dot_on = step(0.70, ah);
    let dot_m = (1.0 - smoothstep(0.12, 0.28, length(vec2<f32>(af - 0.5, ring_f - 0.5)))) * dot_on;
    let bar_on = step(0.90, ah2);
    let bar_m = bar_on * step(0.16, af) * step(af, 0.84) * step(0.32, ring_f) * step(ring_f, 0.68);
    let sp_q = vec2<f32>(rn * 310.0, tr_rot * 54.0);
    let sp_h = bm_hash21(floor(sp_q) + vec2<f32>(13.1, 47.7));
    let sparkle = step(0.92, sp_h) * (1.0 - smoothstep(0.10, 0.32, length(fract(sp_q) - 0.5))) * (0.55 + 0.45 * sin(t * 4.5 + sp_h * 40.0));
    speck = (max(dot_m * 0.90, bar_m * 1.15) * twinkle + sparkle * 0.95) * mid_env;

    let pip_a = fract((ang - t * 0.12 + 0.45) * (4.0 / BM_TAU));
    red_pip = (1.0 - smoothstep(0.022, 0.068, abs(pip_a - 0.5))) * (1.0 - smoothstep(0.0025, 0.0065, abs(rn - 0.125)));
  }

  let out_sp_env = smoothstep(0.075, 0.082, rn) * (1.0 - smoothstep(0.172, 0.180, rn));
  let osp_h = bm_hash21(floor(vec2<f32>(rn * 360.0, (ang - t * 0.14) * 64.0)) + vec2<f32>(88.3, 19.7));
  let osp = step(0.970, osp_h) * out_sp_env * 0.88;

  col = col + vec3<f32>(5.4, 5.7, 6.2) * (speck + osp);
  col = col + vec3<f32>(1.55, 0.16, 0.08) * red_pip * 1.10;
  bloom = max(bloom, clamp((speck * 0.48 + red_pip * 0.55) * inner_aperture, 0.0, 1.0));

  // Subtle dark-slate & tiny white micro-chips clinging along the left outer rim.
  let chip_env = smoothstep(0.166, 0.182, r) * (1.0 - smoothstep(0.208, 0.222, r)) * smoothstep(0.02, -0.10, d.x);
  let ch_h = bm_hash21(floor(d * 76.0) + vec2<f32>(5.9, 17.3));
  let ch_m = chip_env * step(0.87, ch_h);
  col = mix(col, vec3<f32>(0.24, 0.28, 0.31) * (0.4 + 1.4 * ch_h), ch_m * 0.82);

  let alpha = clamp(max(outer_mask, max(red_ring, ch_m)), 0.0, 1.0);
  *bloom_out = clamp(bloom, 0.0, 1.0);
  return vec4<f32>(col, alpha);
}

// Sleek dashed electric cyan/teal curved calibration reticle on right side.
fn eval_calib_arc(d: vec2<f32>, t: f32) -> vec3<f32> {
  if (d.x < 0.20) {
    return vec3<f32>(0.0);
  }
  let r = length(d);
  let ang = atan2(d.y, d.x);
  let span = smoothstep(0.92, 0.72, abs(ang + 0.06));
  if (span <= 0.001) {
    return vec3<f32>(0.0);
  }
  let r_rot = ang + t * 0.30;
  let dash1 = step(0.24, fract(r_rot * (9.0 / BM_TAU)));
  let dash2 = step(0.44, fract((ang - t * 0.22) * (16.0 / BM_TAU)));
  let sweep = 0.50 + 0.50 * exp(-bm_sq(sin((ang - t * 0.65) * 1.5) * 2.8));

  let a1_c = 1.0 - smoothstep(0.0009, 0.0024, abs(r - 0.379));
  let a1_b = 1.0 - smoothstep(0.0009, 0.0028, abs(r - 0.381));
  let arc1 = vec3<f32>(0.04 * a1_c, a1_c * 0.72, a1_b * 1.55) * dash1 * span * sweep;

  let a2 = (1.0 - smoothstep(0.0008, 0.0022, abs(r - 0.426))) * dash2 * span;
  let tick = (1.0 - smoothstep(0.0012, 0.0028, abs(r - 0.402))) * step(0.88, fract(r_rot * (28.0 / BM_TAU))) * span;
  let arc2 = vec3<f32>(0.04, 0.50, 1.15) * (a2 * 0.65 + tick * 0.50);
  return arc1 + arc2;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.y / res.x;
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);
  let p = in.uv;
  let d = vec2<f32>(p.x - AP_CTR.x, (p.y - AP_CTR.y) * asp);

  let sx = split_edge_x(p.y, t);
  let right_mask = smoothstep(sx - 0.0025, sx + 0.0025, p.x);

  // Painterly charcoal grain + brush fields (hdr-stdlib v5).
  let p_asp = vec2<f32>(p.x, p.y * asp);
  let grain_base = bm_charcoal_grain(p_asp + vec2<f32>(0.0, t * 0.004), 0.5, 114.0 * detail);
  let brush_eye = bm_painterly_brush(p_asp - vec2<f32>(AP_CTR.x, AP_CTR.y * asp), vec2<f32>(0.90, -0.43), 12.0 * detail, 0.78);
  let brush_smudge = bm_painterly_brush(p_asp * vec2<f32>(1.0, 2.4) + vec2<f32>(band_shift_x(p.y, t) * 4.0, 0.0), vec2<f32>(1.0, 0.0), 18.0 * detail, 0.85);

  // ---- 1. Left half: luminous icy white CRT scanline raster with architectural scan-bands ----
  let scan_freq = 153.2;
  let scan_phase = p.y * scan_freq + t * 0.85;
  let scan_w = max(scan_freq / max(res.y, 1.0), 0.04);
  let scan_sq = bm_aa_box_periodic(scan_phase, scan_w, 0.52);
  let top_to_bot = smoothstep(0.08, 0.88, p.y);
  let left_hi = mix(vec3<f32>(3.85, 4.05, 4.35), vec3<f32>(12.80, 13.90, 15.00), top_to_bot);
  let left_lo = mix(vec3<f32>(1.25, 1.35, 1.48), vec3<f32>(5.40, 6.00, 6.65), top_to_bot);
  var bg_left = mix(left_lo, left_hi, scan_sq) * (0.93 + 0.14 * grain_base);
  // Subtle architectural pixel-shift wash blocks matching ref L_top & L_bot depth/texture.
  let arch_p = vec2<f32>(p.x * 11.0 + band_shift_x(p.y, t) * 1.4, p.y * 19.0);
  let arch_h = bm_hash21(floor(arch_p) + vec2<f32>(2.3, 8.1));
  let arch_on = step(0.64, arch_h) * (0.35 + 0.65 * smoothstep(0.32, 0.0, p.y));
  let arch_mul = mix(1.0, mix(0.42, 1.18, fract(arch_h * 7.3)), arch_on * (1.0 - 0.55 * top_to_bot));
  let band_n = bm_vnoise(vec2<f32>(p.x * 3.0 + t * 0.08, p.y * 24.0));
  bg_left = bg_left * (0.86 + 0.24 * band_n) * arch_mul;
  let seam_vig = 1.0 - 0.28 * exp(-bm_sq(max(sx - p.x, 0.0) * 9.0)) * (1.0 - 0.50 * top_to_bot);
  bg_left = bg_left * seam_vig;

  // ---- 2. Right half: deep obsidian-charcoal void matching ref shadow floor (~0.08..0.10 sRGB) ----
  var bg_right = vec3<f32>(0.031, 0.033, 0.032) * (0.90 + 0.20 * grain_base);
  let circuits = eval_obsidian_circuits(p, t, detail);
  bg_right = bg_right + circuits * (0.45 + 0.55 * smoothstep(sx, sx + 0.18, p.x));
  let seam_rim = exp(-bm_sq((p.x - sx) * 44.0)) * (0.4 + 0.6 * band_n);
  bg_right = bg_right + vec3<f32>(0.05, 0.26, 0.45) * seam_rim * 0.28;

  var col = mix(bg_left, bg_right, right_mask);
  var bloom_a = clamp(length(circuits) * 0.34 * right_mask, 0.0, 0.65);

  // ---- 3. Tight seam-clustered glitch shard field ----
  let gb = eval_glitch_blocks(p, sx, t, detail);
  if (gb.x > 0.01) {
    let l_shard = mix(vec3<f32>(0.24, 0.32, 0.37), vec3<f32>(1.25, 1.42, 1.58), gb.w);
    let r_warm = step(0.85, gb.w);
    let r_shard = mix(
      mix(vec3<f32>(0.07, 0.72, 1.40), vec3<f32>(3.30, 3.70, 4.20), smoothstep(0.45, 0.85, gb.w)),
      vec3<f32>(1.55, 0.30, 0.12),
      r_warm
    );
    let s_col = mix(l_shard, r_shard, right_mask);
    let s_alpha = mix(0.56, 0.78, right_mask) * gb.x;
    col = mix(col, s_col, s_alpha);
    bloom_a = max(bloom_a, gb.x * right_mask * 0.44);
  }
  col = col + vec3<f32>(0.02, 0.52, 1.18) * gb.y * (0.34 + 0.38 * right_mask);
  col = col + vec3<f32>(1.25, 0.19, 0.07) * gb.z * (0.36 + 0.26 * right_mask);
  bloom_a = max(bloom_a, max(gb.y, gb.z) * right_mask * 0.30);

  // Subtle cyan/white upper-right stepped glitch accent matching ref rhythm (y ~ 0.22).
  let ur_bar = smoothstep(0.70, 0.74, p.x) * (1.0 - smoothstep(0.92, 0.96, p.x))
    * (1.0 - smoothstep(0.012, 0.028, abs(p.y - 0.224)))
    * step(0.48, bm_hash21(floor(p * vec2<f32>(20.0, 56.0)) + vec2<f32>(4.7, 11.3)));
  col = mix(col, vec3<f32>(0.18, 0.92, 1.65), ur_bar * 0.72);
  bloom_a = max(bloom_a, ur_bar * 0.45);

  // Signature layered horizontal cyan-white glitch slice exiting the right outer eye corner.
  let corner_y = abs(p.y - (0.556 + 0.004 * sin(t * 2.2)));
  let corner_x = smoothstep(0.79, 0.82, p.x) * (1.0 - smoothstep(0.89, 0.94, p.x));
  let corner_outer = corner_x * (1.0 - smoothstep(0.009, 0.017, corner_y)) * (0.65 + 0.35 * step(0.3, hash11(floor(p.y * 110.0) + 2.7)));
  let corner_core = corner_x * (1.0 - smoothstep(0.004, 0.008, corner_y));
  col = mix(col, vec3<f32>(0.24, 1.90, 3.20), corner_outer * 0.72);
  col = mix(col, vec3<f32>(3.00, 4.00, 4.60), corner_core * 0.56);
  bloom_a = max(bloom_a, corner_outer * 0.55);

  let br_env = smoothstep(0.58, 0.64, p.x) * (1.0 - smoothstep(0.70, 0.75, p.x)) * smoothstep(0.95, 0.98, p.y);
  let br_cell = bm_hash21(floor(p * vec2<f32>(42.0, 96.0)) + vec2<f32>(9.1, 3.3));
  let br_bar = br_env * step(0.78, br_cell);
  col = mix(col, mix(vec3<f32>(1.55, 0.34, 0.12), vec3<f32>(2.40, 2.20, 2.00), smoothstep(0.84, 0.96, br_cell)), br_bar * 0.72);
  bloom_a = max(bloom_a, br_bar * 0.38);

  // ---- 4. Outer right curved calibration reticle ----
  let arc = eval_calib_arc(d, t);
  col = col + arc * right_mask;
  bloom_a = max(bloom_a, clamp(length(arc) * 0.38 * right_mask, 0.0, 0.80));

  // ---- 5. Natural sleek eye cavity + rich painterly charcoal brow & under-eye lash haze ----
  let ux = clamp(p.x, 0.055, 0.885);
  let y_up = upper_lid_y(ux);
  let y_lo = lower_lid_y(ux);
  let horiz_env = smoothstep(0.045, 0.072, p.x) * (1.0 - smoothstep(0.868, 0.896, p.x));
  let inside_eye = smoothstep(y_up - 0.005, y_up + 0.006, p.y) * (1.0 - smoothstep(y_lo - 0.006, y_lo + 0.005, p.y)) * horiz_env;

  // Wide smoky charcoal brow & upper/lower lash haze extending to the left border.
  let brow_y = 0.365 - exp(-bm_sq((p.x - 0.42) * 3.2)) * 0.055 + smoothstep(0.26, 0.0, p.x) * 0.024;
  let brow_env = exp(-bm_sq((p.y - brow_y) * 6.8)) * (1.0 - smoothstep(0.56, 0.70, p.x));
  let left_corner_haze = exp(-bm_sq((p.y - 0.390) * 9.2)) * (1.0 - smoothstep(0.18, 0.34, p.x)) * 0.90;
  let lid_crease = exp(-bm_sq((p.y - (y_up - 0.025)) * 12.0)) * (1.0 - smoothstep(0.56, 0.70, p.x));
  let lo_cloud = exp(-bm_sq((p.y - (y_lo + 0.032)) * 10.5)) * smoothstep(0.12, 0.24, p.x) * (1.0 - smoothstep(0.56, 0.68, p.x));
  let under_center = exp(-bm_sq((p.x - 0.50) * 8.0)) * exp(-bm_sq((p.y - 0.720) * 16.0)) * 0.85;
  let smudge_tex = 0.58 + 0.42 * brush_eye;
  let scan_break = mix(0.65, 1.0, brush_smudge) * (0.72 + 0.28 * (1.0 - scan_sq));
  let smoke = (max(brow_env * 0.86, left_corner_haze) + lid_crease * 0.72 + lo_cloud * 0.66 + under_center) * smudge_tex * scan_break * (0.72 + 0.28 * (1.0 - grain_base)) * (1.0 - right_mask * 0.72);
  // Multiplicative Beer-Lambert attenuation so HDR linear 4..15 white drops cleanly into charcoal midtones (0.25..0.55 sRGB).
  let smoke_att = exp(-smoke * 3.8);
  col = mix(vec3<f32>(0.042, 0.040, 0.038), col, smoke_att);

  // Inner eye sclera — full opacity 1.0, lifted filmic charcoal-obsidian matching ref swatches.
  let left_cavity = vec3<f32>(0.038, 0.035, 0.031) * (0.88 + 0.26 * brush_eye);
  let duct_glint = exp(-bm_sq(length((p - vec2<f32>(0.118, 0.530)) * vec2<f32>(1.0, asp)) * 44.0)) * (0.65 + 0.35 * sin(t * 2.4));
  let left_eye = left_cavity + vec3<f32>(0.95, 0.14, 0.06) * duct_glint * 0.16;
  let right_scl_grad = smoothstep(0.64, 0.82, p.x) * (1.0 - smoothstep(0.85, 0.90, p.x)) * smoothstep(0.42, 0.55, p.y);
  let right_eye = mix(vec3<f32>(0.032, 0.034, 0.034), vec3<f32>(0.056, 0.062, 0.064), right_scl_grad);
  let eye_col = mix(left_eye, right_eye, smoothstep(0.50, 0.60, p.x));
  col = mix(col, eye_col, inside_eye);

  let eye_scan = (1.0 - scan_sq) * (1.0 - right_mask) * inside_eye;
  col = col * (1.0 - eye_scan * 0.18);

  // Soft dark upper eyelid crease ink.
  let up_lid_line = (1.0 - smoothstep(0.004, 0.017, abs(p.y - y_up))) * horiz_env;
  col = mix(col, vec3<f32>(0.028, 0.027, 0.026), up_lid_line);

  // Bright sharp pale cyan-white lower-eyelid rim ribbon aligned to ref y=0.565..0.595!
  let rim_y = 0.588 - smoothstep(0.60, 0.88, p.x) * 0.022;
  let rim_lo_r = (1.0 - smoothstep(0.007, 0.024, abs(p.y - rim_y))) * smoothstep(0.59, 0.66, p.x) * (1.0 - smoothstep(0.81, 0.86, p.x));
  col = mix(col, vec3<f32>(1.15, 1.28, 1.36), rim_lo_r * 0.86);

  // ---- 6. Lush radiating curved upper & lower eyelashes (glitch-sliced right into the raster!) ----
  let ul = eval_lashes(p, asp, true, t);
  let ll = eval_lashes(p, asp, false, t);
  let lash_cov = max(ul.x, ll.x);
  let lash_rim = max(ul.y, ll.y);
  let lash_dark = mix(vec3<f32>(0.024, 0.023, 0.022), vec3<f32>(0.088, 0.066, 0.054), right_mask);
  let lash_col = lash_dark + vec3<f32>(0.36, 0.24, 0.15) * lash_rim * right_mask;
  // Slightly allow white scanline breakup across very tips of left lashes for authentic glitch cohesion.
  let tip_cut = 1.0 - (1.0 - scan_sq) * 0.14 * (1.0 - right_mask);
  col = mix(col, lash_col, lash_cov * mix(0.95, 0.72, right_mask) * tip_cut);

  // ---- 7. Central mechanical iris aperture ----
  var ap_bloom = 0.0;
  let ap_raw = eval_aperture(d, t, detail, &ap_bloom);
  let ap_alpha = ap_raw.w;
  col = mix(col, ap_raw.xyz, ap_alpha);
  bloom_a = max(bloom_a, ap_bloom);

  let final_bloom = clamp(bloom_a * max(right_mask, ap_alpha), 0.0, 1.0);
  let breath = 0.98 + 0.025 * sin(t * 1.45);
  col = max(col * intensity * breath, vec3<f32>(0.0));
  return vec4<f32>(col, final_bloom);
}
