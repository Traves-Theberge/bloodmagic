// SPDX-License-Identifier: MIT
// Study 01 — Thermal Topographic Bezel (v2: abyssal navy cavity, molten crimson core, machined dark titanium frame).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=thermal_gain, p1=contour_density, p2=glass_sheen, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(127.1, 311.7));
  q = q + dot(q, q + 34.5);
  return fract(q.x * q.y);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2<f32>(1.0, 0.0)), sm.x),
    mix(hash21(i + vec2<f32>(0.0, 1.0)), hash21(i + vec2<f32>(1.0, 1.0)), sm.x),
    sm.y
  );
}

fn fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 5; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(11.3, 27.1);
    amp = amp * 0.5;
  }
  return acc;
}

fn sd_chamfer_box(p: vec2<f32>, b: vec2<f32>, ch: f32) -> f32 {
  let q = abs(p) - b;
  let d_box = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
  let d_oct = (abs(p.x) + abs(p.y) - (b.x + b.y - ch)) * 0.70710678;
  return max(d_box, d_oct);
}

fn topo_height(p: vec2<f32>, t: f32) -> f32 {
  let warp = vec2<f32>(fbm(p * 3.4 + vec2<f32>(1.7, 4.2)), fbm(p * 3.4 + vec2<f32>(8.3, 2.8))) - vec2<f32>(0.5);
  let pw = p + warp * 0.11;
  let main_r = length(pw * vec2<f32>(1.18, 0.96));
  // Keep outer basin strictly low (deep navy), caldera rim peak crimson-orange, mild dark pit inside!
  let base_m = exp(-pow(main_r / 0.215, 2.0)) * 0.80;
  let rim_wave = exp(-pow((main_r - 0.078) / 0.030, 2.0)) * 0.42;
  let pit = exp(-pow(main_r / 0.046, 2.0)) * 0.36;
  let lobe_ul = exp(-pow(length((pw - vec2<f32>(-0.14, -0.17)) * vec2<f32>(1.4, 0.95)) / 0.11, 2.0)) * 0.32;
  let lobe_ll = exp(-pow(length((pw - vec2<f32>(-0.06, 0.12)) * vec2<f32>(1.3, 1.2)) / 0.065, 2.0)) * 0.42;
  let lobe_lr = exp(-pow(length((pw - vec2<f32>(0.16, 0.09)) * vec2<f32>(1.1, 1.3)) / 0.12, 2.0)) * 0.26;
  let lobe_ur = exp(-pow(length((pw - vec2<f32>(0.13, -0.11)) * vec2<f32>(1.2, 1.1)) / 0.10, 2.0)) * 0.22;
  let ridge_n = fbm(pw * 7.2 + vec2<f32>(0.0, t * 0.015)) * 0.16 * smoothstep(0.42, 0.06, main_r);
  let pulse = 1.0 + 0.025 * sin(t * 1.4 - main_r * 9.0);
  return clamp((base_m + rim_wave + lobe_ul + lobe_ll + lobe_lr + lobe_ur + ridge_n - pit) * pulse, 0.0, 1.1);
}

fn thermal_palette(h: f32) -> vec3<f32> {
  let c0 = vec3<f32>(0.002, 0.006, 0.014); // abyss navy
  let c1 = vec3<f32>(0.025, 0.14,  0.28);  // deep slate blue
  let c2 = vec3<f32>(0.12,  0.68,  0.84);  // crisp electric cyan shoreline
  let c3 = vec3<f32>(0.36,  0.12,  0.68);  // royal violet
  let c4 = vec3<f32>(0.76,  0.055, 0.20);  // arterial magenta
  let c5 = vec3<f32>(0.92,  0.075, 0.015); // molten crimson-orange (never cream-washed!)
  let c6 = vec3<f32>(1.05,  0.18,  0.032); // incandescent caldera rim
  var col = mix(c0, c1, smoothstep(0.10, 0.22, h));
  col = mix(col, c2, smoothstep(0.22, 0.34, h));
  col = mix(col, c3, smoothstep(0.34, 0.50, h));
  col = mix(col, c4, smoothstep(0.50, 0.66, h));
  col = mix(col, c5, smoothstep(0.66, 0.84, h));
  col = mix(col, c6, smoothstep(0.84, 1.06, h));
  return col;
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
  let t_gain = clamp(u.u1.x, 0.3, 1.8);
  let density = clamp(u.u1.y, 0.4, 1.8);
  let sheen_amt = clamp(u.u1.z, 0.0, 1.8);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  let h = topo_height(p, t);
  let levels = 46.0 * density;
  let hv = h * levels;
  let fw_h = max(fwidth(hv), 0.008);
  let iso_line = 1.0 - smoothstep(0.45, 1.30, abs(fract(hv + 0.5) - 0.5) / fw_h);
  let major_v = h * (levels * 0.25);
  let fw_m = max(fwidth(major_v), 0.004);
  let iso_major = 1.0 - smoothstep(0.55, 1.45, abs(fract(major_v + 0.5) - 0.5) / fw_m);

  // Sleek anodized chamfer bezel proportions.
  let frame_hw = aspect * 0.438;
  let frame_hh = 0.464;
  let d_cav = sd_chamfer_box(p, vec2<f32>(frame_hw, frame_hh), 0.044);
  let d_outer = sd_chamfer_box(p, vec2<f32>(aspect * 0.468, 0.482), 0.056);
  let fw_p = max(fwidth(d_cav), 0.0008);

  // Moody abyssal dark navy interior with crisp glowing contour filaments.
  var cav_col = vec3<f32>(0.002, 0.005, 0.011);
  let island_mask = smoothstep(0.08, 0.24, h);
  let pal = thermal_palette(h);
  let glow_fill = smoothstep(0.24, 0.90, h) * 0.042;
  cav_col = cav_col + pal * (glow_fill + iso_line * 0.68 + iso_major * 0.62) * island_mask * t_gain;
  // Molten crater rim highlight kept strictly crimson-orange over dark volcanic core.
  let hot_rim = smoothstep(0.68, 0.98, h) * (0.18 + 0.82 * iso_line);
  cav_col = cav_col + vec3<f32>(0.96, 0.08, 0.015) * hot_rim * 0.30 * t_gain;
  cav_col = cav_col * (0.72 + 0.28 * smoothstep(0.60, 0.12, r));

  // Fine cyan-steel HUD targeting reticles & radar sweep.
  let hud_col = vec3<f32>(0.36, 0.62, 0.74);
  var hud = 0.0;
  hud = max(hud, exp(-pow(abs(r - 0.195) / 0.0010, 2.0)) * 0.42);
  hud = max(hud, exp(-pow(abs(r - 0.268) / 0.0009, 2.0)) * 0.28);
  let dash_arc = step(0.45, fract(ang * 12.0));
  hud = max(hud, exp(-pow(abs(r - 0.320) / 0.0010, 2.0)) * 0.30 * dash_arc);
  hud = max(hud, exp(-pow(abs(p.x) / 0.0008, 2.0)) * smoothstep(0.42, 0.05, abs(p.y)) * 0.24);
  hud = max(hud, exp(-pow(abs(p.y) / 0.0008, 2.0)) * smoothstep(0.27, 0.05, abs(p.x)) * 0.24);
  let tick_mask = smoothstep(0.014, 0.002, abs(r - 0.258));
  let tick_ang = step(0.86, fract((ang + 3.14159) / 6.28318 * 72.0));
  hud = max(hud, tick_mask * tick_ang * 0.36);
  for (var si = -1; si <= 1; si = si + 2) {
    let dm = abs(p.x) + abs(p.y - f32(si) * 0.320);
    hud = max(hud, exp(-pow(abs(dm - 0.018) / 0.0013, 2.0)) * 0.60);
    hud = max(hud, smoothstep(0.007, 0.003, dm) * 0.65);
  }
  for (var cx_s = -1; cx_s <= 1; cx_s = cx_s + 2) {
    for (var cy_s = -1; cy_s <= 1; cy_s = cy_s + 2) {
      let np = p - vec2<f32>(f32(cx_s) * 0.16, f32(cy_s) * 0.30);
      let nd = length(np);
      hud = max(hud, exp(-pow(abs(nd - 0.015) / 0.0011, 2.0)) * 0.42);
      hud = max(hud, smoothstep(0.005, 0.002, nd) * 0.52);
    }
  }
  let sw_ang = fract(t * 0.12) * 6.28318 - 3.14159;
  let d_ang = fract((ang - sw_ang + 9.42477) / 6.28318);
  let sweep = pow(max(0.0, 1.0 - d_ang * 8.0), 2.5) * smoothstep(0.32, 0.08, r) * 0.09;
  cav_col = cav_col + hud_col * (hud + sweep);

  // Diagonal Fresnel curved-glass reflection sheen triangle in upper-left corner.
  let sheen_d = p.x * 0.74 + p.y * 0.67 + 0.19;
  let sheen_band = smoothstep(0.18, -0.02, sheen_d) * smoothstep(-0.22, -0.02, p.y);
  let edge_spec = smoothstep(0.010, 0.0, abs(d_cav)) * 0.16;
  cav_col = cav_col + vec3<f32>(0.50, 0.66, 0.78) * (sheen_band * 0.11 * sheen_amt + edge_spec);

  // Dark brushed anodized titanium bezel frame.
  let brush = hash21(vec2<f32>(floor(in.uv.x * res.x * 0.35), floor(in.uv.y * res.y * 0.05))) * 0.006;
  let light_f = 0.52 + 0.48 * clamp(-p.y * 2.0 - p.x * 1.1, -1.0, 1.0);
  var frame_col = vec3<f32>(0.010, 0.012, 0.015) * light_f + vec3<f32>(brush);
  let inner_rim = exp(-pow(d_cav / 0.0032, 2.0));
  let outer_rim = exp(-pow(d_outer / 0.0028, 2.0));
  frame_col = frame_col + vec3<f32>(0.12, 0.15, 0.18) * (inner_rim * 0.45 + outer_rim * 0.32);
  let on_side = smoothstep(0.004, 0.0, abs(abs(p.x) - aspect * 0.464)) * smoothstep(0.32, 0.20, abs(p.y));
  let louver = step(0.42, fract((abs(p.y) * 52.0) + p.x * 8.0)) * smoothstep(0.18, 0.28, abs(p.y));
  frame_col = frame_col * (1.0 - on_side * louver * 0.75);
  let led = exp(-pow(abs(p.y) / 0.014, 2.0)) * exp(-pow((abs(p.x) - frame_hw - 0.010) / 0.0024, 2.0));
  frame_col = frame_col + vec3<f32>(0.18, 0.78, 0.98) * led * 0.65;

  let cav_mask = 1.0 - smoothstep(-fw_p, fw_p, d_cav);
  let col = mix(frame_col, cav_col, cav_mask);
  return vec4<f32>(col, 1.0);
}
