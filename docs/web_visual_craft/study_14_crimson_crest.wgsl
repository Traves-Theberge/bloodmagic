// SPDX-License-Identifier: MIT
// Study 14 — Crimson Crest v4 (100% original obsidian-and-ruby telemetry sheet, counter-rotating halos, metallic bevels & molten drips; zero logos/text).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=crimson_gain, p1=scan_speed, p2=drip_depth, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const TAU: f32 = 6.28318530718;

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

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(234.17, 519.43));
  q = q + dot(q, q + 37.81);
  return fract(q.x * q.y);
}

fn sd_rbox(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_glyph(uv: vec2<f32>, seed: f32) -> f32 {
  let p = uv - vec2<f32>(0.5);
  let kind = i32(floor(hash21(vec2<f32>(seed, 1.3)) * 6.0));
  let h1 = hash21(vec2<f32>(seed, 4.7));
  let h2 = hash21(vec2<f32>(seed, 9.1));
  let sw = 0.068;
  var d = 1.0;

  if (kind == 0) {
    d = min(d, sd_rbox(p - vec2<f32>(-0.30, 0.0), vec2<f32>(sw, 0.38), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>( 0.30, 0.0), vec2<f32>(sw, 0.38), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(0.0, select(-0.30, 0.30, h1 > 0.5)), vec2<f32>(0.36, sw), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(0.0, 0.0), vec2<f32>(sw * 0.85, 0.22), 0.03));
  } else if (kind == 1) {
    d = min(d, sd_rbox(p - vec2<f32>(select(-0.28, 0.28, h1 > 0.5), 0.0), vec2<f32>(sw, 0.38), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(0.0, -0.30), vec2<f32>(0.34, sw), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(0.0,  0.02), vec2<f32>(0.26, sw * 0.9), 0.03));
    d = min(d, sd_rbox(p - vec2<f32>(0.0,  0.30), vec2<f32>(0.34, sw), 0.04));
  } else if (kind == 2) {
    d = min(d, sd_rbox(p - vec2<f32>(-0.26, 0.05), vec2<f32>(sw, 0.33), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>( 0.04, -0.05), vec2<f32>(sw, 0.33), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>( 0.30, 0.0), vec2<f32>(sw * 0.9, 0.36), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(-0.11, select(-0.26, 0.22, h2 > 0.5)), vec2<f32>(0.20, sw * 0.85), 0.03));
  } else if (kind == 3) {
    let outer = abs(sd_rbox(p, vec2<f32>(0.34, 0.36), 0.14)) - sw;
    let cut = sd_rbox(p - vec2<f32>(select(-0.34, 0.34, h1 > 0.5), 0.16), vec2<f32>(0.14, 0.14), 0.02);
    d = min(d, max(outer, -cut));
    d = min(d, sd_rbox(p - vec2<f32>(0.0, -0.04), vec2<f32>(0.10, 0.10), 0.04));
  } else if (kind == 4) {
    d = min(d, sd_rbox(p - vec2<f32>(0.0, -0.28), vec2<f32>(0.36, sw), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(0.0, 0.04), vec2<f32>(sw, 0.34), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>(-0.28, 0.16), vec2<f32>(sw * 0.9, 0.20), 0.03));
    if (h2 > 0.4) { d = min(d, sd_rbox(p - vec2<f32>(0.28, 0.16), vec2<f32>(sw * 0.9, 0.20), 0.03)); }
  } else {
    d = min(d, sd_rbox(p - vec2<f32>(-0.08, -0.28), vec2<f32>(0.28, sw), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>( 0.08,  0.28), vec2<f32>(0.28, sw), 0.04));
    d = min(d, sd_rbox(p - vec2<f32>( 0.0,   0.0),  vec2<f32>(0.34, sw * 0.9), 0.03));
    d = min(d, sd_rbox(p - vec2<f32>(-0.30, -0.14), vec2<f32>(sw * 0.9, 0.18), 0.03));
    d = min(d, sd_rbox(p - vec2<f32>( 0.30,  0.14), vec2<f32>(sw * 0.9, 0.18), 0.03));
  }
  return smoothstep(0.025, -0.012, d);
}

fn glyph_block(p: vec2<f32>, cols: f32, rows: f32, seed_base: f32, drip_depth: f32, t: f32, scan_y: f32, blk_y: f32) -> vec2<f32> {
  // Returns (ink_mask, energy_pulse) so individual cells light dynamically as telemetry scan passes!
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 + drip_depth * 0.34) { return vec2<f32>(0.0, 0.0); }
  let cw = 1.0 / cols;
  let rh = 1.0 / rows;
  var ink = 0.0;
  var energy = 0.0;
  if (p.y <= 1.0) {
    let cx = floor(p.x / cw);
    let cy = floor(p.y / rh);
    let local = vec2<f32>(fract(p.x / cw), fract(p.y / rh));
    let pad = vec2<f32>((local.x - 0.5) / 0.84 + 0.5, (local.y - 0.5) / 0.82 + 0.5);
    if (pad.x >= 0.0 && pad.x <= 1.0 && pad.y >= 0.0 && pad.y <= 1.0) {
      let cell_seed = seed_base + cx * 7.3 + cy * 19.1;
      ink = sd_glyph(pad, cell_seed);
      let cell_y = blk_y + (cy + 0.5) * 0.03;
      let cell_act = exp(-pow((cell_y - scan_y) / 0.055, 2.0));
      let twinkle = step(0.72, hash21(vec2<f32>(cell_seed, floor(t * 2.2))));
      energy = clamp(cell_act * 0.72 + twinkle * 0.35, 0.0, 1.0);
    }
  }
  // Pulsing molten crimson drip-ticks beneath each block.
  let drip_y = p.y - 0.94;
  if (drip_y > 0.0 && drip_depth > 0.01) {
    let cx = floor(p.x / cw);
    let fx = fract(p.x / cw);
    let base_len = (0.05 + 0.28 * hash21(vec2<f32>(seed_base + cx * 5.1, 2.9))) * drip_depth;
    let dlen = base_len * (0.82 + 0.24 * sin(t * 1.9 + seed_base + cx * 2.1));
    let dx = min(abs(fx - 0.20), abs(fx - 0.80));
    let show = step(0.40, hash21(vec2<f32>(seed_base + cx * 3.7, 7.1)));
    let stem = smoothstep(0.028, 0.010, dx) * smoothstep(dlen, dlen * 0.20, drip_y) * show;
    let bead = smoothstep(0.048, 0.010, length(vec2<f32>(dx, drip_y - dlen))) * show;
    ink = max(ink, clamp(stem * 0.95 + bead * 0.85, 0.0, 1.0));
    energy = max(energy, bead * 0.95);
  }
  return vec2<f32>(ink, energy);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let gain = clamp(u.u1.x, 0.3, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let drip = clamp(u.u1.z, 0.0, 2.0);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let uv = in.uv;
  let scan_y = fract(t * 0.14 * speed);

  var mask = 0.0;
  var bevel = 0.0;
  var energy = 0.0;

  // --- 1. TOP-LEFT CONCENTRIC SPLIT-RING CREST (metallic bevels + two counter-rotating rune/tick halos!) ---
  let cp = vec2<f32>(uv.x - 0.315, (uv.y - 0.228) * aspect);
  let cr = length(cp);
  let cang = atan2(cp.y, cp.x);
  if (cr < 0.36) {
    let split_gap = smoothstep(0.020, 0.026, abs(cp.x)) + step(cp.y, -0.02);
    let d_r1 = abs(cr - 0.194);
    let d_r2 = abs(cr - 0.142);
    let d_r3 = abs(cr - 0.098);
    let r1 = smoothstep(0.018, 0.013, d_r1) * clamp(split_gap, 0.0, 1.0);
    let r2 = smoothstep(0.017, 0.012, d_r2) * clamp(split_gap, 0.0, 1.0);
    let r3 = smoothstep(0.014, 0.010, d_r3) * clamp(split_gap, 0.0, 1.0);
    // Razor metallic edge bevel along split-ring rims.
    let rim_b = smoothstep(0.0032, 0.0008, abs(d_r1 - 0.014)) + smoothstep(0.0030, 0.0008, abs(d_r2 - 0.013));
    bevel = max(bevel, rim_b * clamp(split_gap, 0.0, 1.0) * (0.45 + 0.55 * max(0.0, -cp.y / max(cr, 0.01))));

    let inner_disc = smoothstep(0.068, 0.063, cr);
    let fork_cut = smoothstep(0.007, 0.002, abs(abs(cp.x) - 0.036 * pow(clamp((0.03 - cp.y) / 0.095, 0.0, 1.0), 1.45))) * step(cp.y, 0.045) * step(-0.08, cp.y);
    let center_cut = smoothstep(0.0042, 0.001, abs(cp.x)) * step(-0.03, cp.y) * step(cp.y, 0.245);
    let stem_l = smoothstep(0.007, 0.0025, abs(cp.x + 0.014)) * step(0.02, cp.y) * step(cp.y, 0.232);
    let stem_r = smoothstep(0.007, 0.0025, abs(cp.x - 0.014)) * step(0.02, cp.y) * step(cp.y, 0.232);
    let emblem = clamp((r1 + r2 + r3 + inner_disc * (1.0 - center_cut)) - fork_cut * 0.92 + (stem_l + stem_r) * (1.0 - center_cut), 0.0, 1.0);

    // Dual counter-rotating halos: outer rune ring (CW) + inner graduated tick halo (CCW)!
    let outer_a = smoothstep(0.0036, 0.0012, abs(cr - 0.226));
    let outer_b = smoothstep(0.0036, 0.0012, abs(cr - 0.258));
    let outer_c = smoothstep(0.0036, 0.0012, abs(cr - 0.296));
    let tick_ccw = smoothstep(0.14, 0.015, abs(sin((cang - t * 0.055 * speed) * 48.0))) * step(0.232, cr) * step(cr, 0.252) * 0.72;
    let spike_dist = abs(sin((cang + t * 0.025 * speed) * 4.0));
    let spike_w = 0.015 + 0.052 * pow(max(0.0, 1.0 - (cr - 0.214) / 0.044), 2.8);
    let spikes = smoothstep(spike_w, spike_w * 0.4, spike_dist) * step(0.212, cr) * step(cr, 0.258);
    var r_ink = 0.0;
    if (cr > 0.264 && cr < 0.292) {
      let seg = ((cang + t * 0.04 * speed) / TAU + 0.5) * 36.0;
      r_ink = sd_glyph(vec2<f32>(fract(seg), (cr - 0.264) / 0.028), floor(seg) + 101.0);
      energy = max(energy, r_ink * exp(-pow((fract(seg / 36.0 - t * 0.09 * speed) - 0.5) / 0.08, 2.0)) * 0.75);
    }
    mask = max(mask, clamp(emblem + outer_a + outer_b + outer_c + tick_ccw + spikes + r_ink, 0.0, 1.0));
  }

  // --- 2. RIGHT TALL ORNATE GEOMETRIC SPIRE WITH ARCH MICRO-FILIGREE & BEVEL RAILS ---
  let sp = vec2<f32>(uv.x - 0.802, uv.y);
  let sp_ax = abs(sp.x);
  if (sp_ax < 0.20) {
    let y_top = 0.088;
    let y_bot = 0.885;
    let arch_t_r = length(vec2<f32>(sp.x, (uv.y - (y_top + 0.085)) * aspect));
    let arch_b_r = length(vec2<f32>(sp.x, (uv.y - (y_bot - 0.085)) * aspect));
    let arch_top = smoothstep(0.008, 0.0025, abs(arch_t_r - 0.096)) * step(uv.y, y_top + 0.085);
    let arch_bot = smoothstep(0.008, 0.0025, abs(arch_b_r - 0.096)) * step(y_bot - 0.085, uv.y);
    // Richer concentric micro-filigree tucked neatly inside twin spire arches.
    let fili_t = (smoothstep(0.0032, 0.0008, abs(arch_t_r - 0.070)) + smoothstep(0.0028, 0.0008, abs(arch_t_r - 0.046))) * step(uv.y, y_top + 0.085);
    let fili_b = (smoothstep(0.0032, 0.0008, abs(arch_b_r - 0.070)) + smoothstep(0.0028, 0.0008, abs(arch_b_r - 0.046))) * step(y_bot - 0.085, uv.y);
    let rails = smoothstep(0.005, 0.0016, abs(sp_ax - 0.095)) * step(y_top + 0.08, uv.y) * step(uv.y, y_bot - 0.08);
    bevel = max(bevel, smoothstep(0.0020, 0.0005, abs(sp_ax - 0.092)) * step(y_top + 0.08, uv.y) * step(uv.y, y_bot - 0.08) * 0.72);
    let finial_t = smoothstep(0.0055, 0.001, abs(sp_ax - 0.007 * pow(max(0.0, (uv.y - 0.025) / 0.14), 2.5))) * step(0.025, uv.y) * step(uv.y, 0.165);
    let finial_b = smoothstep(0.0065, 0.001, abs(sp_ax - 0.011 * pow(max(0.0, (0.955 - uv.y) / 0.14), 2.4))) * step(0.815, uv.y) * step(uv.y, 0.955);
    let barb_pos = min(abs(uv.y - 0.185), min(abs(uv.y - 0.425), abs(uv.y - 0.770)));
    let barb_w = 0.095 + 0.082 * pow(max(0.0, 1.0 - barb_pos / 0.020), 3.6);
    let barbs = smoothstep(0.0032, 0.0008, sp_ax - barb_w) * step(0.095, sp_ax) * step(barb_pos, 0.020);
    let comb_y = (uv.y - 0.145) / 0.078;
    let comb = step(0.0, comb_y) * step(comb_y, 1.0) * step(0.72, fract(comb_y * 6.0)) * step(0.096, sp_ax) * step(sp_ax, 0.148 - comb_y * 0.02);

    let g1 = glyph_block(vec2<f32>((sp.x + 0.068) / 0.136, (uv.y - 0.19) / 0.09), 4.0, 2.0, 21.0, drip * 0.5, t * speed, scan_y, 0.19);
    let g2 = glyph_block(vec2<f32>((sp.x + 0.068) / 0.136, (uv.y - 0.30) / 0.155), 4.0, 4.0, 47.0, drip * 0.55, t * speed, scan_y, 0.30);
    let g3 = glyph_block(vec2<f32>((sp.x + 0.068) / 0.136, (uv.y - 0.48) / 0.125), 4.0, 3.0, 73.0, drip * 0.45, t * speed, scan_y, 0.48);
    let g4 = glyph_block(vec2<f32>((sp.x + 0.068) / 0.136, (uv.y - 0.635) / 0.095), 4.0, 2.0, 99.0, drip * 0.5, t * speed, scan_y, 0.635);
    let pip = smoothstep(0.008, 0.0045, length(vec2<f32>(sp.x + 0.032, (uv.y - 0.758) * aspect)));
    mask = max(mask, clamp(arch_top + arch_bot + fili_t * 0.8 + fili_b * 0.8 + rails + finial_t + finial_b + barbs + comb + g1.x + g2.x + g3.x + g4.x + pip, 0.0, 1.0));
    energy = max(energy, max(max(g1.y, g2.y), max(g3.y, g4.y)));
  }

  // --- 3. BOTTOM-LEFT 3x4 MICRO-GLYPH BLOCK MATRIX ---
  let cols_x = array<f32, 3>(0.056, 0.254, 0.452);
  let cw_blk = 0.156;
  for (var c = 0; c < 3; c = c + 1) {
    let bx = (uv.x - cols_x[c]) / cw_blk;
    if (bx >= -0.15 && bx <= 1.15) {
      let fx = abs(bx - 0.5);
      let fy = uv.y - 0.468;
      if (fy >= 0.0 && fy <= 0.055) {
        let fin_w = 0.012 + 0.22 * pow(fy / 0.055, 3.6);
        mask = max(mask, smoothstep(fin_w + 0.012, fin_w - 0.008, fx) * smoothstep(0.035, 0.075, fx + 0.045) * 0.96);
      }
      let b1 = glyph_block(vec2<f32>(bx, (uv.y - 0.515) / 0.068), 4.0, 2.0, f32(c) * 31.0 + 11.0, drip, t * speed, scan_y, 0.515);
      let b2 = glyph_block(vec2<f32>(bx, (uv.y - 0.618) / 0.105), 4.0, 3.0, f32(c) * 31.0 + 57.0, drip, t * speed, scan_y, 0.618);
      let b3 = glyph_block(vec2<f32>(bx, (uv.y - 0.758) / 0.085), 4.0, 2.0, f32(c) * 31.0 + 89.0, drip, t * speed, scan_y, 0.758);
      let b4 = glyph_block(vec2<f32>(bx, (uv.y - 0.875) / 0.065), 4.0, 2.0, f32(c) * 31.0 + 131.0, drip * 0.85, t * speed, scan_y, 0.875);
      mask = max(mask, max(max(b1.x, b2.x), max(b3.x, b4.x)));
      energy = max(energy, max(max(b1.y, b2.y), max(b3.y, b4.y)));
    }
  }

  let scan_pulse = 1.0 + 0.30 * exp(-pow((uv.y - scan_y) / 0.048, 2.0));
  // Subtle engraved obsidian console micro-grain background.
  let bg = vec3<f32>(0.0005, 0.0004, 0.0006) + vec3<f32>(0.0012, 0.0006, 0.0008) * step(0.92, fract(uv.y * 120.0));
  // Vivid AgX blood-crimson base + faint molten ember boost on active scan cells & bevel edges.
  let red = vec3<f32>(0.46, 0.0, 0.0) * gain * scan_pulse
    + vec3<f32>(0.38, 0.015, 0.0) * energy * gain
    + vec3<f32>(0.24, 0.018, 0.004) * bevel;
  return vec4<f32>(mix(bg, red, mask) + vec3<f32>(0.18, 0.004, 0.002) * bevel * 0.35, 1.0);
}
