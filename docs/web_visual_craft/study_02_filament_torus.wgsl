// SPDX-License-Identifier: MIT
// Study 02 — Chromatic Filament Torus (Vertical pixel-sort waterfall + 24,576 micro-filaments + opal highlight).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin, p1=chroma_spread, p2=waterfall_gain, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash11(p: f32) -> f32 {
  return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
}

fn spectrum_opal(phase: f32, spread: f32) -> vec3<f32> {
  let s = clamp(spread, 0.0, 2.0);
  let base = vec3<f32>(0.84, 0.88, 0.92);
  let irid = 0.5 + 0.5 * cos(TAU * (phase + vec3<f32>(0.0, 0.30, 0.62)));
  let tint = mix(vec3<f32>(0.42, 0.88, 0.92), vec3<f32>(0.90, 0.62, 0.95), irid.b);
  return mix(base, mix(tint, irid, 0.38), clamp(0.46 * s, 0.0, 0.92));
}

struct VsQuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> VsQuadOut {
  var o: VsQuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

// Continuous vertical pixel-sort waterfall dripping above and below the filament torus!
@fragment
fn fs_bg(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let wf_gain = clamp(u.u1.z, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let px_x = floor(in.uv.x * res.x * 0.85);
  let h0 = hash11(px_x);
  let h1 = hash11(px_x + 31.7);
  let h2 = hash11(px_x * 0.37 + 9.1);

  let cx = 0.50;
  let cy = 0.42;
  let aspect = res.x / max(res.y, 1.0);
  let dx = (in.uv.x - cx) * aspect;
  let dy = in.uv.y - cy;
  let r = length(vec2<f32>(dx / 0.255, dy / 0.255));
  let x_norm = clamp(abs(dx) / (0.255 * 1.15), 0.0, 2.0);

  var col = vec3<f32>(0.001, 0.001, 0.0012);

  // Upward sharp metallic-white sorted hair spikes with high-contrast dark gaps.
  if (in.uv.y < cy && x_norm < 0.86) {
    let spike_gate = step(0.32, h2);
    let crown_env = pow(max(0.0, 1.0 - x_norm / 0.86), 0.72);
    let spike_h = crown_env * (0.04 + 0.36 * pow(h0, 2.1) + 0.05 * sin(t * 2.2 + h1 * 18.0));
    let top_dist = (cy - 0.14 - in.uv.y) / max(spike_h, 0.01);
    if (top_dist > -0.2 && top_dist < 1.0) {
      let fade = smoothstep(1.0, 0.0, top_dist) * (0.18 + 0.82 * h1) * spike_gate;
      let s_col = mix(vec3<f32>(0.42, 0.44, 0.48), vec3<f32>(0.92, 0.94, 0.98), h2);
      col = col + s_col * fade * 0.62 * wf_gain;
    }
  }

  // Downward luminous iridescent cyan/teal/violet/amber pixel-sort waterfall with crisp dark gaps.
  if (in.uv.y > cy - 0.04 && x_norm < 0.96) {
    let drop_y = (in.uv.y - (cy + 0.06)) / 0.54;
    let flow = 0.72 + 0.28 * sin(in.uv.y * 30.0 - t * (1.8 + 1.5 * h1) + h0 * 20.0);
    let width_env = smoothstep(0.96, 0.08, x_norm);
    let len_mask = smoothstep(1.0, 0.18 + 0.55 * h0, clamp(drop_y, 0.0, 1.0));
    let bar_gate = 0.22 + 0.78 * pow(h1, 2.2);
    let irid_band = sin((in.uv.x - 0.5) * 11.0 + drop_y * 2.6 + t * 0.25) * 0.5 + 0.5;
    let teal_bloom = exp(-pow((in.uv.x - 0.62) / 0.19, 2.0) - pow((in.uv.y - 0.76) / 0.15, 2.0));
    let violet_bloom = exp(-pow((in.uv.x - 0.74) / 0.14, 2.0) - pow((in.uv.y - 0.72) / 0.12, 2.0));
    let amber_bloom = exp(-pow((in.uv.x - 0.54) / 0.11, 2.0) - pow((in.uv.y - 0.72) / 0.10, 2.0));
    var w_col = spectrum_opal(irid_band * 0.75 + h2 * 0.22 + 0.30, spread * 1.35);
    w_col = mix(w_col, vec3<f32>(0.24, 0.88, 0.82), teal_bloom * 0.82);
    w_col = mix(w_col, vec3<f32>(0.68, 0.38, 0.92), violet_bloom * 0.55);
    w_col = mix(w_col, vec3<f32>(0.88, 0.72, 0.42), amber_bloom * 0.38);
    let bar_bright = bar_gate * flow * width_env * len_mask;
    col = col + w_col * (bar_bright * 0.56 + teal_bloom * 0.16) * wf_gain * smoothstep(0.0, 0.20, drop_y + 0.08);
  }

  // Deep velvety black torus cavity hole + dramatic concentric terraced shadow grooves.
  let hole = smoothstep(0.31, 0.39, r);
  col = col * hole;
  if (r > 0.35 && r < 1.06) {
    let u_ang = atan2(dy, dx);
    let spec_cres = pow(max(0.0, cos(u_ang + 0.78)), 3.0);
    let shade = 0.20 + 0.80 * pow(max(0.0, cos(u_ang + 0.95) * 0.5 + 0.5), 1.4);
    let groove = 0.22 + 0.78 * pow(sin(r * 38.0 + 0.6) * 0.5 + 0.5, 2.0);
    let base_l = (0.025 + 0.16 * spec_cres) * groove * shade * smoothstep(0.35, 0.45, r) * smoothstep(1.06, 0.88, r);
    col = col + vec3<f32>(0.82, 0.90, 0.95) * base_l;
  }

  return vec4<f32>(col, 1.0);
}

struct HairOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) alpha: f32,
};

@vertex
fn vs_hair(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> HairOut {
  let n_bristles = 3072u;
  let n_rings = 8u;
  let bi = iid % n_bristles;
  let ri = iid / n_bristles;

  let t = u.u0.x;
  let spin = clamp(u.u1.x, 0.0, 2.5);
  let spread = clamp(u.u1.y, 0.0, 2.0);
  let bf = f32(bi) / f32(n_bristles);
  let rf = f32(ri) / f32(n_rings - 1u);
  let h0 = hash11(f32(iid) * 0.713);
  let h1 = hash11(f32(bi) * 1.91 + f32(ri) * 7.3);

  let ang = bf * TAU + t * (0.05 + 0.02 * rf) * spin + (h0 - 0.5) * 0.008;
  // Stepped concentric terraced rings from inner hole (0.40) out to ragged bristle halo (1.08).
  let r_inner = 0.36 + rf * 0.54;
  let bristle_len = 0.085 + 0.14 * pow(h1, 1.5);
  let r_outer = r_inner + bristle_len;

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let center = vec2<f32>(res.x * 0.50, res.y * 0.42);
  let scale = min_d * 0.46;

  let dir = vec2<f32>(cos(ang), sin(ang));
  let perp = vec2<f32>(-dir.y, dir.x);
  let half_w = (0.62 + 0.52 * h0) * (min_d / 768.0);

  var cx_i = 0.0; var cy_i = 0.0;
  if (vid == 0u) { cx_i = 0.0; cy_i = -1.0; }
  else if (vid == 1u) { cx_i = 1.0; cy_i = -1.0; }
  else if (vid == 2u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 3u) { cx_i = 0.0; cy_i =  1.0; }
  else if (vid == 4u) { cx_i = 1.0; cy_i = -1.0; }
  else { cx_i = 1.0; cy_i =  1.0; }

  let r_cur = mix(r_inner, r_outer, cx_i);
  let px = center + dir * (r_cur * scale) + perp * (cy_i * half_w);
  let ndc = vec2<f32>(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0);

  // Dramatic crescent contrast + dark concentric terraced ring valleys.
  let upper_right = pow(max(0.0, cos(ang + 0.78)), 3.0);
  let lower_left = pow(max(0.0, cos(ang - 2.35)), 2.0);
  let terr_groove = smoothstep(0.02, 0.14, abs(fract(rf * 3.0) - 0.5) * 2.0);
  let incised = (bi & 3u) == 0u;
  var col = spectrum_opal(bf * 2.0 + rf * 0.6 + lower_left * 0.45 + h0 * 0.12, spread * 1.4);
  var alpha = (0.14 + 0.28 * h1 + 0.76 * upper_right + 0.22 * lower_left) * (0.45 + 0.55 * terr_groove);
  if (incised) {
    col = vec3<f32>(0.015, 0.018, 0.022);
    alpha = 0.58;
  } else {
    col = mix(col, vec3<f32>(1.24, 1.28, 1.36), upper_right * 0.76);
    col = mix(col, vec3<f32>(0.30, 0.92, 0.86), lower_left * 0.52);
  }

  var o: HairOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(cx_i, cy_i);
  o.color = col;
  o.alpha = alpha;
  return o;
}

@fragment
fn fs_hair(in: HairOut) -> @location(0) vec4<f32> {
  let edge = exp(-in.local.y * in.local.y * 2.8);
  let tip = smoothstep(1.0, 0.15, in.local.x);
  let a = in.alpha * edge * tip;
  return vec4<f32>(in.color * a, a);
}
