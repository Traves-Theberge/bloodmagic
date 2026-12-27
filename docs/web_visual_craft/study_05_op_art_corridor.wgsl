// SPDX-License-Identifier: MIT
// Study 05 — Op-Art Perspective Corridor (4x RGSS supersampled box-filtered fwidth-AA bands + corner AO).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=stripe_freq, p1=vanish_shift, p2=glide_speed, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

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

// Analytical box-filtered square wave free of moire at any depth.
fn aa_stripes(phase: f32, width_p: f32) -> f32 {
  let w = max(width_p, 0.002);
  let f = fract(phase);
  let s0 = smoothstep(0.5 - w, 0.5 + w, f);
  let s1 = smoothstep(0.0, w, f) * smoothstep(1.0, 1.0 - w, f);
  let band = s0 * s1;
  // Fade cleanly to 0.5 average when nyquist limit approaches.
  let nyq = smoothstep(0.52, 0.22, w);
  return mix(0.5, band, nyq);
}

fn eval_corridor(uv: vec2<f32>, t: f32, freq: f32, v_shift: f32, glide: f32) -> vec3<f32> {
  // Asymmetric vanishing point pushed far right matching reference corridor geometry.
  let vx = 0.83 + 0.020 * sin(t * 0.45) * glide * (v_shift * 0.5);
  let vy = 0.50 + 0.015 * cos(t * 0.35) * glide;
  let vx_s = mix(0.5, vx, clamp(v_shift, 0.0, 1.2));

  let dx = uv.x - vx_s;
  let dy = uv.y - vy;
  let sx = abs(dx) / 0.88;
  let sy = abs(dy) / 0.34;
  let dist = max(sx, sy);

  let mouth = 0.055;
  if (dist < mouth) {
    let inner = smoothstep(0.0, mouth, dist);
    return vec3<f32>(0.010 + 0.03 * inner);
  }

  let z = 1.0 / max(dist, 0.001);
  let phase = z * 6.20 * freq - t * 0.55 * glide;
  let dz = (1.0 / max(dist * dist, 0.001)) * 0.0085 * freq;
  let stripe = aa_stripes(phase, dz * 0.50);

  var lum = mix(0.002, 0.86, stripe);
  let corner_d = abs(sx - sy) / max(dist, 0.05);
  let ao_corner = 0.78 + 0.22 * smoothstep(0.0, 0.14, corner_d);
  let fog = smoothstep(0.048, 0.22, dist);
  let is_vert = step(sy, sx);
  let side_shade = mix(0.90, 1.0, is_vert * step(dx, 0.0));
  lum = lum * ao_corner * (0.20 + 0.80 * fog) * side_shade;
  return vec3<f32>(lum, lum * 1.005, lum * 1.0);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let freq = clamp(u.u1.x, 0.4, 2.0);
  let v_shift = clamp(u.u1.y, 0.0, 1.2);
  let glide = clamp(u.u1.z, 0.0, 2.5);
  let tx = 1.0 / max(u.u0.y, 1.0);
  let ty = 1.0 / max(u.u0.z, 1.0);

  // 4x RGSS supersampling eliminates jagged diagonal corners at every resolution.
  let c0 = eval_corridor(in.uv + vec2<f32>(-0.375 * tx,  0.125 * ty), t, freq, v_shift, glide);
  let c1 = eval_corridor(in.uv + vec2<f32>( 0.125 * tx,  0.375 * ty), t, freq, v_shift, glide);
  let c2 = eval_corridor(in.uv + vec2<f32>( 0.375 * tx, -0.125 * ty), t, freq, v_shift, glide);
  let c3 = eval_corridor(in.uv + vec2<f32>(-0.125 * tx, -0.375 * ty), t, freq, v_shift, glide);
  return vec4<f32>((c0 + c1 + c2 + c3) * 0.25, 1.0);
}
