// SPDX-License-Identifier: MIT
// Study 05 — Op-Art Perspective Corridor
// Analytic 3D curved brutalist corridor raycast, Jacobian box-filtered AA ribs, sculpted corner AO, and 8x RGSS.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=stripe_freq, p1=vanish_shift, p2=glide_speed, study_id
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
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

// Antiderivative of periodic square wave (duty = white fraction) for exact analytical box filtering.
fn tri_square_integral(x: f32, duty: f32) -> f32 {
  let fl = floor(x);
  let fr = x - fl;
  return fl * duty + min(fr, duty);
}

fn aa_box_stripes(phase: f32, width_p: f32, duty: f32) -> f32 {
  let w = max(width_p, 0.0018);
  let half_w = 0.5 * w;
  let cov = (tri_square_integral(phase + half_w, duty) - tri_square_integral(phase - half_w, duty)) / w;
  // Blend cleanly to mean luminance before pixel Nyquist to eliminate radial CA chromatic fringing.
  let nyq = smoothstep(0.62, 0.30, w);
  return mix(duty, clamp(cov, 0.0, 1.0), nyq);
}

fn tunnel_cx(z: f32, c: f32) -> f32 {
  return c * z * z * z;
}

fn tunnel_dcx(z: f32, c: f32) -> f32 {
  return 3.0 * c * z * z;
}

// Bracketed bisection + safeguarded Newton polish for c*z^3 - rx*z + off = 0.
fn bisect_cubic(lo_in: f32, hi_in: f32, c: f32, rx: f32, off: f32, lo_neg: bool) -> f32 {
  var lo = lo_in;
  var hi = hi_in;
  for (var i = 0; i < 8; i = i + 1) {
    let mid = 0.5 * (lo + hi);
    let fm = c * mid * mid * mid - rx * mid + off;
    let take_hi = select(fm > 0.0, fm < 0.0, lo_neg);
    lo = select(lo, mid, take_hi);
    hi = select(mid, hi, take_hi);
  }
  var z = 0.5 * (lo + hi);
  for (var j = 0; j < 2; j = j + 1) {
    let f = c * z * z * z - rx * z + off;
    let df = 3.0 * c * z * z - rx;
    if (abs(df) > 1e-4) {
      let zn = z - f / df;
      if (zn >= lo && zn <= hi) {
        z = zn;
      }
    }
  }
  return z;
}

fn eval_corridor(uv: vec2<f32>, aspect: f32, dpx: f32, t: f32, freq: f32, v_shift: f32, glide: f32) -> vec3<f32> {
  // Gentle living dolly sway + subtle bank into the bend (smooth C1 zero at t=0).
  let sway_env = smoothstep(0.0, 0.8, t);
  let cam_x = 0.032 * sin(t * 0.65) * glide * sway_env * min(v_shift, 1.0);
  let cam_y = 0.020 * sin(t * 0.48) * glide * sway_env;
  let roll = 0.015 * sin(t * 0.42) * glide * sway_env;
  let cr = cos(roll);
  let sr = sin(roll);

  let p0 = vec2<f32>((uv.x - 0.5) * aspect, 0.5 - uv.y);
  let rx = p0.x * cr - p0.y * sr;
  let ry = p0.x * sr + p0.y * cr;

  // 4:5 brutalist gallery cross-section (H=1.0, W=0.792) + least-squares fitted cubic bend.
  let hw = 0.792;
  let hh = 1.0;
  let c = 0.001493 * clamp(v_shift, 0.0, 1.4);
  let z_far = 36.0;

  var z_best = z_far;
  var wall_id = 4; // 0=ceil, 1=floor, 2=left, 3=right, 4=void
  if (abs(ry) > 1e-4) {
    let is_ceil = ry > 0.0;
    let y_dist = select(hh + cam_y, hh - cam_y, is_ceil);
    let zy = y_dist / abs(ry);
    if (zy > 0.001 && zy < z_best) {
      let cx_y = tunnel_cx(zy, c) - cam_x;
      if (abs(rx * zy - cx_y) <= hw) {
        z_best = zy;
        wall_id = select(1, 0, is_ceil);
      }
    }
  }

  // Right wall near face occludes the receding left wall at the tangent silhouette fold.
  let off_r = hw - cam_x;
  if (c > 1e-6) {
    let z_crit = select(0.0, sqrt(rx / (3.0 * c)), rx > 0.0);
    let z_cap = min(z_crit, z_far);
    let f_cap = c * z_cap * z_cap * z_cap - rx * z_cap + off_r;
    if (z_cap > 0.001 && f_cap <= 0.0) {
      let zr = bisect_cubic(0.0, z_cap, c, rx, off_r, false);
      if (zr < z_best) {
        z_best = zr;
        wall_id = 3;
      }
    }
  } else if (rx > 1e-4) {
    let zr = off_r / rx;
    if (zr > 0.001 && zr < z_best) {
      z_best = zr;
      wall_id = 3;
    }
  }

  // Left wall curves across the sightline behind the right-wall tangent edge.
  let off_l = -hw - cam_x;
  if (c > 1e-6) {
    let z_lo = select(0.0, sqrt(rx / (3.0 * c)), rx > 0.0);
    var z_hi = max(z_lo + 4.0, 12.0);
    for (var k = 0; k < 3; k = k + 1) {
      let fh = c * z_hi * z_hi * z_hi - rx * z_hi + off_l;
      if (fh < 0.0 && z_hi < z_far) {
        z_hi = min(z_far, z_hi * 1.8);
      }
    }
    let f_hi = c * z_hi * z_hi * z_hi - rx * z_hi + off_l;
    if (f_hi >= 0.0) {
      let zl = bisect_cubic(z_lo, z_hi, c, rx, off_l, true);
      if (zl > 0.001 && zl < z_best) {
        z_best = zl;
        wall_id = 2;
      }
    }
  } else if (rx < -1e-4) {
    let zl = off_l / rx;
    if (zl > 0.001 && zl < z_best) {
      z_best = zl;
      wall_id = 2;
    }
  }

  if (wall_id == 4) {
    return vec3<f32>(0.0002);
  }

  let cx = tunnel_cx(z_best, c) - cam_x;
  let u_rel = clamp((rx * z_best - cx) / hw, -1.0, 1.0);
  let v_rel = clamp((ry * z_best + cam_y) / hh, -1.0, 1.0);

  // Depth-linear rib spacing matched to reference vanishing rhythm (period dz=0.2455).
  let f_base = 4.073 * freq;
  let phase = z_best * f_base + 0.126 - t * 1.15 * glide;

  // Exact analytical ray Jacobian footprint in depth z (smooth across silhouette fold).
  let dcx = tunnel_dcx(z_best, c);
  var dz_px = 0.0;
  if (wall_id <= 1) {
    dz_px = (z_best / max(abs(ry), 0.02)) * dpx;
  } else {
    let denom = max(abs(dcx - rx), 0.022);
    dz_px = (z_best / denom) * dpx;
  }
  let w_phase = dz_px * f_base * 1.15;

  // Balanced optical duty aligns both rising and falling rib edges to sub-pixel precision.
  let stripe = aa_box_stripes(phase, w_phase, 0.495);

  // Calibrated inside the bloom_threshold=0.65 soft knee for velvet obsidian blacks + crisp alabaster under AgX Default.
  let white_lin = 0.94;
  let black_lin = 0.0001;

  // Subtle neutral 3D surface shading without chroma drift.
  let rd = normalize(vec3<f32>(rx, ry, 1.0));
  var nrm = vec3<f32>(0.0, -1.0, 0.0);
  var wall_lum = 1.0;
  if (wall_id == 1) {
    nrm = vec3<f32>(0.0, 1.0, 0.0);
    wall_lum = 0.94;
  } else if (wall_id == 2) {
    nrm = normalize(vec3<f32>(1.0, 0.0, -dcx));
    wall_lum = 1.00;
  } else if (wall_id == 3) {
    nrm = normalize(vec3<f32>(-1.0, 0.0, dcx));
    wall_lum = 0.93;
  }
  let ndv = clamp(dot(-rd, nrm), 0.0, 1.0);

  // Sculpted 4-corner brutalist AO crevice darkening.
  var edge_d = 1.0;
  if (wall_id <= 1) {
    edge_d = 1.0 - abs(u_rel);
  } else {
    edge_d = 1.0 - abs(v_rel);
  }
  let ao_crevice = 0.56 + 0.44 * smoothstep(0.0, 0.14, edge_d);
  let ao_pin = 0.92 + 0.08 * smoothstep(0.0, 0.42, edge_d);

  // Crisp luminous foreground/midground plateau plunging steeply into the curving obsidian abyss.
  let depth_fall = 1.0 - 0.88 * smoothstep(4.2, 12.6, z_best);
  let bend_occ = 1.0 - 0.72 * smoothstep(6.2, 13.8, z_best);
  let near_boost = 0.84 + 0.16 * pow(ndv, 0.40);
  let void_fade = smoothstep(14.0, 6.4, z_best);

  // Subtle floor & ceiling satin bounce sheen confined to foreground/midground.
  let bounce_band = exp(-u_rel * u_rel * 4.8);
  let floor_sheen = select(0.0, 0.018 * bounce_band * smoothstep(2.6, 5.0, z_best) * depth_fall * void_fade, wall_id == 1);
  let ceil_sheen = select(0.0, 0.008 * bounce_band * smoothstep(2.6, 5.0, z_best) * depth_fall * void_fade, wall_id == 0);

  // Crisp leading-edge micro-bevel glint on foreground architectural ribs.
  let pf = fract(phase);
  let rib_edge = exp(-pow((pf - 0.018) / max(w_phase, 0.028), 2.0)) * smoothstep(0.28, 0.08, w_phase);
  let rib_spec = rib_edge * 0.025 * depth_fall * ndv;

  // Tight shadow crease at the right-bend tangent silhouette for tangible 3D separation.
  var seam = 1.0;
  if (wall_id == 3) {
    let tan_d = abs(dcx - rx);
    seam = 0.60 + 0.40 * smoothstep(0.0, 0.055, tan_d);
  }

  let shade = wall_lum * ao_crevice * ao_pin * near_boost * seam * (0.06 + 0.94 * depth_fall) * (0.16 + 0.84 * bend_occ);
  let lum_white = white_lin * shade + (floor_sheen + ceil_sheen + rib_spec) * stripe;

  // Keep black stripes anchored at pure obsidian linear 0.0001.
  let out_lum = mix(black_lin, max(lum_white, black_lin), stripe);

  return vec3<f32>(out_lum);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let w = max(u.u0.y, 1.0);
  let h = max(u.u0.z, 1.0);
  let aspect = w / h;
  let dpx = 1.0 / h;
  let tx = 1.0 / w;
  let ty = 1.0 / h;

  let freq = clamp(u.u1.x, 0.4, 2.0);
  let v_shift = clamp(u.u1.y, 0.0, 1.4);
  let glide = clamp(u.u1.z, 0.0, 2.5);

  // 8x N-rooks rotated grid supersampling for razor architectural corners and zero moire.
  var acc = vec3<f32>(0.0);
  acc += eval_corridor(in.uv + vec2<f32>(-0.4375 * tx,  0.0625 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>(-0.3125 * tx, -0.3125 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>(-0.1875 * tx,  0.3125 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>(-0.0625 * tx, -0.0625 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>( 0.0625 * tx,  0.4375 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>( 0.1875 * tx, -0.4375 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>( 0.3125 * tx,  0.1875 * ty), aspect, dpx, t, freq, v_shift, glide);
  acc += eval_corridor(in.uv + vec2<f32>( 0.4375 * tx, -0.1875 * ty), aspect, dpx, t, freq, v_shift, glide);
  return vec4<f32>(acc * 0.125, 1.0);
}
