// SPDX-License-Identifier: MIT
// Study 06 — Singularity Plume (Gravitational lensing horizon, iris eye, horizontal flare + 16,384 stippled streamlines).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=flare, p1=swirl, p2=star_density, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(234.34, 435.345));
  q = q + dot(q, q + 34.23);
  return fract(q.x * q.y);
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

@fragment
fn fs_bg(in: VsQuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let flare = clamp(u.u1.x, 0.3, 1.8);
  let stars_d = clamp(u.u1.z, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let px = in.uv * res;
  let eye_uv = vec2<f32>(0.5, 0.435);
  let aspect = res.x / max(res.y, 1.0);
  let dp = vec2<f32>((in.uv.x - eye_uv.x) * aspect, in.uv.y - eye_uv.y);
  let r = length(dp);
  let r_bh = 0.095;

  var lum = 0.0022;

  // Vertical engraved cosmic shaft rising from bottom flaring plume past the singularity.
  let flare_bot = pow(smoothstep(0.54, 1.0, in.uv.y), 1.85) * 0.42;
  let col_half_w = 0.205 * aspect + flare_bot * aspect;
  let dx = abs(dp.x);
  let edge_wall = exp(-pow((dx - col_half_w) / 0.0028, 2.0)) * 0.11 * smoothstep(0.95, 0.05, in.uv.y);
  let inside_col = smoothstep(col_half_w + 0.012, col_half_w - 0.010, dx);
  lum = lum + edge_wall;

  // Stark pitch-black sky with crisp pinpoint stippled starfield (zero vertical sine bars!).
  let cell = floor(px * 0.72);
  let h0 = hash21(cell);
  let h1 = hash21(cell + vec2<f32>(19.7, 73.1));
  let upper_col = inside_col * smoothstep(0.45, 0.0, in.uv.y);
  let thresh = mix(0.988, 0.935, inside_col * smoothstep(0.95, 0.05, in.uv.y)) - 0.008 * (stars_d - 1.0);
  if (h0 > thresh) {
    let sub = fract(px * 0.72) - vec2<f32>(0.5);
    let dist_s = length(sub);
    let twinkle = 0.75 + 0.25 * sin(t * (1.8 + 4.0 * h1) + h1 * 40.0);
    lum = lum + exp(-dist_s * dist_s * 18.0) * (0.42 + 1.15 * h1) * twinkle;
  }
  // Whisper-thin faint dust mist only near the upper horizon edge.
  lum = lum + upper_col * 0.014 * (0.5 + 0.5 * h1);

  // Razor-thin blazing horizontal relativistic spike slicing edge-to-edge.
  let beam_y = abs(dp.y);
  let beam_core = exp(-pow(beam_y / 0.0014, 2.0)) * (0.24 + 1.65 * exp(-dx * 4.2));
  let beam_soft = exp(-pow(beam_y / 0.0065, 2.0)) * 0.26 * exp(-dx * 3.0);
  lum = lum + (beam_core + beam_soft) * flare * smoothstep(r_bh * 0.95, r_bh * 1.03, r);

  // Crisp tight photon ring surrounding pitch-black event horizon (zero gray wash inside).
  let ring = exp(-pow((r - r_bh * 1.01) / 0.0065, 2.0)) * 1.25 * flare;
  let ring_soft = exp(-pow((r - r_bh * 1.03) / 0.020, 2.0)) * 0.24 * flare;
  lum = lum + (ring + ring_soft) * smoothstep(r_bh * 0.94, r_bh * 1.0, r);

  // Pitch-black shadow core + crisp smaller all-seeing eye iris inside horizon.
  if (r < r_bh * 0.96) {
    lum = 0.0005;
    let ex = dp.x / 0.032;
    let ey = dp.y / 0.016;
    let eye_hull = abs(ey) - (1.0 - ex * ex) * 0.78;
    if (abs(ex) < 1.02 && eye_hull < 0.14) {
      let lid = exp(-pow(eye_hull / 0.10, 2.0)) * 0.85;
      let fill = smoothstep(0.12, -0.15, eye_hull) * 0.92;
      let iris_r = length(vec2<f32>(dp.x, dp.y) / 0.013);
      let pupil = smoothstep(0.32, 0.44, iris_r);
      let blink = 0.94 + 0.06 * sin(t * 1.1);
      lum = lum + max(lid, fill * pupil) * 1.22 * blink;
    }
  }

  // Faint cool monochrome tint matching stark silver-plate etching.
  return vec4<f32>(vec3<f32>(lum * 0.97, lum * 0.99, lum * 1.03), 1.0);
}

struct StreamOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) lum: f32,
};

@vertex
fn vs_stream(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> StreamOut {
  let n_strands = 256u;
  let n_dots = 64u;
  let s_i = iid % n_strands;
  let d_i = iid / n_strands;

  let t = u.u0.x;
  let swirl = clamp(u.u1.y, 0.2, 2.0);
  let sf = f32(s_i) / f32(n_strands);
  let df = f32(d_i) / f32(n_dots);
  let seed = hash21(vec2<f32>(f32(s_i) * 1.17, 4.93));
  let j_d = hash21(vec2<f32>(f32(s_i) * 0.37, f32(d_i) * 2.13));

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let eye_uv = vec2<f32>(0.5, 0.435);

  var px = 0.0;
  var py = 0.0;
  var tang = vec2<f32>(0.0, 1.0);
  var brightness = 0.0;

  if (s_i < 112u) {
    // Organic jittered logarithmic spiral engraved strokes wrapping the horizon!
    let k = f32(s_i) / 112.0 + (seed - 0.5) * 0.03;
    let prog = fract(df + seed * 1.37 + (j_d - 0.5) * 0.018 + t * (0.045 + 0.03 * seed) * swirl);
    let r_bh = 0.098;
    let r = r_bh + pow(prog, 1.32) * 0.245;
    let a = k * TAU + pow(prog, 0.85) * 4.15 - t * 0.14 * swirl;
    let col_clip = 0.200 * aspect;
    let dx = cos(a) * r;
    let dy = sin(a) * r * 0.96;
    px = (eye_uv.x + dx / aspect) * res.x;
    py = (eye_uv.y + dy) * res.y;
    tang = normalize(vec2<f32>(-sin(a) + 0.45 * cos(a), cos(a) + 0.45 * sin(a)));
    let wall_fade = smoothstep(col_clip * 1.02, col_clip * 0.78, abs(dx));
    let dash = step(0.32, fract(prog * 14.0 + seed * 7.0 + j_d * 0.2));
    brightness = (0.28 + 0.85 * (1.0 - prog)) * wall_fade * dash;
  } else {
    // Organic jittered cascading engraved roots flaring out at bottom!
    let k = ((f32(s_i - 112u) + seed * 0.85) / 144.0) * 2.0 - 1.0;
    let prog = fract(df + seed * 2.71 + (j_d - 0.5) * 0.014 + t * (0.05 + 0.04 * seed) * swirl);
    let y_uv = 0.50 + prog * 0.51;
    let flare_w = 0.20 + pow(smoothstep(0.55, 1.0, y_uv), 1.65) * 0.56;
    let curl = sin(prog * 9.0 + k * 6.2 + seed * 6.0) * (0.014 + 0.032 * prog);
    let x_uv = 0.5 + k * flare_w + curl;
    px = x_uv * res.x;
    py = y_uv * res.y;
    tang = normalize(vec2<f32>(k * pow(smoothstep(0.55, 1.0, y_uv), 0.7) * 1.65 + cos(prog * 9.0 + k * 6.2) * 0.08, 1.0));
    let dash = step(0.20, fract(prog * 18.0 + seed * 11.0 + j_d * 0.25));
    brightness = (0.34 + 1.05 * pow(prog, 0.68)) * dash * smoothstep(0.49, 0.56, y_uv);
  }

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let perp = vec2<f32>(-tang.y, tang.x);
  let sc = res.x / 864.0;
  let len_s = (4.2 + 3.6 * j_d) * sc;
  let wid_s = (1.15 + 0.55 * seed) * sc;
  let fp = vec2<f32>(px, py) + tang * (qx * len_s) + perp * (qy * wid_s);
  let ndc = vec2<f32>(fp.x / res.x * 2.0 - 1.0, 1.0 - fp.y / res.y * 2.0);
  var o: StreamOut;
  o.pos = vec4<f32>(ndc, 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.lum = brightness * (0.55 + 0.45 * seed);
  return o;
}

@fragment
fn fs_stream(in: StreamOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let g = exp(-r2 * 4.5) * in.lum;
  return vec4<f32>(vec3<f32>(g * 0.96, g * 0.99, g * 1.04), g);
}
