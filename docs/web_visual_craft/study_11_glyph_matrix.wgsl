// SPDX-License-Identifier: MIT
// Study 11 — Glyph Matrix v4 (17x17 phosphor cipher monolith with amber/cyan decode cascades & glass pixel bevels).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=mutate_speed, p1=density, p2=phosphor_glow, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.5);
  return fract(q.x * q.y);
}

fn rune_bit(ix: i32, iy: i32, cid: vec2<f32>, seed: f32, density: f32) -> f32 {
  let s0 = hash21(cid + vec2<f32>(seed * 3.1, 1.7));
  let s1 = hash21(cid + vec2<f32>(seed * 5.7, 4.3));
  let s2 = hash21(cid + vec2<f32>(seed * 9.3, 8.9));
  let s3 = hash21(cid + vec2<f32>(seed * 12.1, 2.5));
  var on = 0.0;

  if (iy == 0 && s0 > 0.30) {
    let lx = select(0, 1, s3 > 0.72);
    let rx = select(4, 3, s2 > 0.78);
    if (ix >= lx && ix <= rx) { on = 1.0; }
  }
  if (iy == 2 && s1 > 0.35) {
    let lx = select(0, 1, s2 > 0.65);
    let rx = select(4, 3, s0 > 0.70);
    if (ix >= lx && ix <= rx) { on = 1.0; }
  }
  if (iy == 4 && s2 > 0.28) {
    let lx = select(0, 2, s1 > 0.72);
    let rx = select(4, 2, s3 > 0.76);
    if (ix >= lx && ix <= rx) { on = 1.0; }
  }

  let has_l = s1 > 0.32 || s0 < 0.22;
  let has_m = s3 > 0.44;
  let has_r = s2 > 0.36 || s1 < 0.18;
  if (ix == 0 && has_l) {
    let top_y = select(0, 2, s0 > 0.76);
    let bot_y = select(4, 2, s3 > 0.78);
    if (iy >= top_y && iy <= bot_y) { on = 1.0; }
  }
  if (ix == 2 && has_m) {
    let top_y = select(0, 1, s2 > 0.68);
    let bot_y = select(4, 3, s0 > 0.72);
    if (iy >= top_y && iy <= bot_y) { on = 1.0; }
  }
  if (ix == 4 && has_r) {
    let top_y = select(0, 2, s3 > 0.74);
    let bot_y = select(4, 2, s1 > 0.80);
    if (iy >= top_y && iy <= bot_y) { on = 1.0; }
  }
  if (density > 1.05 && (ix == 1 || ix == 3) && (iy == 1 || iy == 3)) {
    if (hash21(cid + vec2<f32>(f32(ix) * 7.0 + seed, f32(iy) * 11.0)) > 0.68) { on = 1.0; }
  }
  if (density < 0.90 && ix == 1 && iy == 2 && s3 > 0.55) { on = 0.0; }
  return on;
}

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

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let density = clamp(u.u1.y, 0.3, 1.6);
  let glow = clamp(u.u1.z, 0.3, 1.8);

  // Subtle CRT glass vignette depth on obsidian monolith.
  let vc = in.uv - vec2<f32>(0.5);
  let vig = 1.0 - 0.36 * dot(vc, vc) * 2.1;

  let pad = 0.028;
  let g_uv = (in.uv - vec2<f32>(pad)) / (1.0 - 2.0 * pad);
  if (g_uv.x < 0.0 || g_uv.x > 1.0 || g_uv.y < 0.0 || g_uv.y > 1.0) {
    return vec4<f32>(0.0004, 0.0005, 0.0007, 1.0);
  }

  let grid = 17.0;
  let gp = g_uv * grid;
  let cid = floor(gp);
  let f = fract(gp);

  // Ultra-low opacity precision micro-guides dividing the 17x17 monolith matrix.
  let grid_d = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  let micro_guide = smoothstep(0.018, 0.004, grid_d) * 0.008;
  let bg = vec3<f32>(0.0005, 0.0006, 0.0009) + vec3<f32>(0.004, 0.006, 0.008) * micro_guide * 100.0;

  let margin = 0.16;
  let lu = (f - vec2<f32>(margin)) / (1.0 - 2.0 * margin);
  if (lu.x < 0.0 || lu.x > 1.0 || lu.y < 0.0 || lu.y > 1.0) {
    return vec4<f32>(bg * vig, 1.0);
  }

  // Staggered decode-wave cascade: each cell flips periodically with brief phosphor persistence!
  let wave_phase = t * 1.15 * speed + (cid.x * 0.18 + cid.y * 0.11) + hash21(cid) * 4.0;
  let wave_t = floor(wave_phase);
  let age = fract(wave_phase);
  let cell_seed = hash21(cid + vec2<f32>(wave_t * 0.37, wave_t * 0.19));
  let decode_flash = exp(-age * 7.5) * smoothstep(0.0, 0.05, t * speed + 0.35);
  let is_cyan = hash21(cid + vec2<f32>(wave_t * 1.7, 9.3)) > 0.56;
  let flash_col = select(vec3<f32>(4.2, 1.55, 0.18), vec3<f32>(0.48, 3.2, 4.4), is_cyan);

  // Also subtle diagonal sweep ripple giving quiet aliveness at rest (t=0 shows subtle accent cells!).
  let diag_accent = exp(-pow(fract((cid.x * 0.09 + cid.y * 0.06) - t * 0.16 * speed) - 0.5, 2.0) / 0.006);
  let accent = max(decode_flash * step(0.68, hash21(cid + vec2<f32>(wave_t * 0.9, 2.1))), diag_accent * 0.55);

  let p5 = lu * 5.0;
  let ix = i32(clamp(floor(p5.x), 0.0, 4.0));
  let iy = i32(clamp(floor(p5.y), 0.0, 4.0));
  let pf = fract(p5);
  let edge_d = max(abs(pf.x - 0.5), abs(pf.y - 0.5));
  let cell_aa = 1.0 - smoothstep(0.46, 0.52, edge_d);
  // Micro-etched glass pixel bevel inside each lit rune square.
  let bevel = 0.84 + 0.24 * (1.0 - smoothstep(0.0, 0.38, length(pf - vec2<f32>(0.36, 0.32))));

  let on = rune_bit(ix, iy, cid, cell_seed, density);
  let pulse = 0.92 + 0.12 * sin(t * 2.1 * speed + cid.x * 0.55 - cid.y * 0.42);
  let alabaster = vec3<f32>(5.2, 5.2, 5.25);
  let ink_col = mix(alabaster, flash_col, clamp(accent, 0.0, 0.88));
  let col = bg + ink_col * on * cell_aa * bevel * pulse * glow;
  return vec4<f32>(col * vig, 1.0);
}
