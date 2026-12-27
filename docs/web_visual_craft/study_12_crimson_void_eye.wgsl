// SPDX-License-Identifier: MIT
// Study 12 — Crimson Void Eye v2 (High-contrast obsidian storm rift, asymmetric silk web membranes, razor crimson ring).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=ring_glow, p1=storm_energy, p2=web_twist, study_id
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
    p = rot * p * 2.04 + vec2<f32>(13.1, 29.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn seg_dist(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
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
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let storm_e = clamp(u.u1.y, 0.2, 1.8);
  let twist = clamp(u.u1.z, 0.2, 2.0);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let eye = vec2<f32>(0.50, 0.39);
  let dp = vec2<f32>((in.uv.x - eye.x) * aspect, in.uv.y - eye.y);
  let r = length(dp);
  let ang = atan2(dp.y, dp.x);

  // Brooding deep-obsidian night sky (zero pastel lavender wash!).
  let cld = fbm(dp * vec2<f32>(4.2, 3.0) + vec2<f32>(t * 0.03, -t * 0.015));
  let bolt_n = 1.0 - abs(fbm(dp * 6.0 + vec2<f32>(t * 0.06, 1.7)) * 2.0 - 1.0);
  let ur_glow = exp(-pow(length(in.uv - vec2<f32>(0.76, 0.16)) / 0.22, 2.0));
  let cloud_pocket = pow(smoothstep(0.45, 0.88, cld), 2.2);
  var col = vec3<f32>(0.002, 0.0015, 0.004);
  col = col + vec3<f32>(0.045, 0.016, 0.068) * cloud_pocket * storm_e;
  col = col + vec3<f32>(0.42, 0.12, 0.56) * (cloud_pocket * 0.55 + pow(bolt_n, 5.2) * 0.85) * ur_glow * storm_e;

  // Faint pinpoint cosmic stars in darkest upper-left/top sky.
  let sc = floor(in.uv * res * 0.6);
  if (hash21(sc) > 0.997 && in.uv.y < 0.34) {
    col = col + vec3<f32>(0.72, 0.68, 0.92) * 0.45;
  }

  // Deep saturated crimson magma glow behind chasm (zero salmon!).
  let magma_h = exp(-pow((in.uv.y - 0.85) / 0.11, 2.0)) * exp(-pow((in.uv.x - 0.46) / 0.26, 2.0));
  col = col + vec3<f32>(0.52, 0.003, 0.012) * magma_h * r_glow;

  // Dark magenta fibrous vortex basin surrounding the crimson eye.
  let chamber = exp(-pow(r / 0.155, 2.0));
  let ch_n = fbm(dp * 16.0 + vec2<f32>(sin(ang * 3.0) * 0.7, t * 0.12));
  let ch_fib = pow(abs(sin(ang * 9.0 + ch_n * 4.5)), 2.2);
  col = col + vec3<f32>(0.18, 0.010, 0.095) * chamber * (0.4 + 0.85 * ch_n) * r_glow;
  col = col + vec3<f32>(0.36, 0.018, 0.14) * chamber * ch_fib * 0.55 * r_glow;

  // Asymmetric stretched solid obsidian web spires + delicate gossamer cross-threads (no neon tube outlines!).
  let anchors = array<vec2<f32>, 7>(
    vec2<f32>(-0.36, -0.36), // top-left diagonal
    vec2<f32>( 0.36, -0.39), // top-right storm anchor
    vec2<f32>( 0.45, -0.05), // right horizontal flare
    vec2<f32>( 0.36,  0.34), // bottom-right tether
    vec2<f32>( 0.05,  0.50), // bottom chasm spike
    vec2<f32>(-0.22,  0.47), // bottom-left spike
    vec2<f32>(-0.44,  0.04)  // left flank anchor
  );
  let dw = (fbm(dp * 16.0) - 0.5) * 0.014 * twist;
  let dp_w = dp + vec2<f32>(dw, -dw * 0.7);
  var solid_m = 0.0;
  var rim_m = 0.0;
  var gossamer = 0.0;
  for (var i = 0; i < 7; i = i + 1) {
    let end_p = anchors[i];
    let dir = normalize(end_p);
    let perp = vec2<f32>(-dir.y, dir.x);
    let pa = dp_w;
    let proj = clamp(dot(pa, end_p) / max(dot(end_p, end_p), 1e-5), 0.0, 1.0);
    // Taper smoothly from flared root webbing around the chamber down to a razor needle tip.
    let w_taper = mix(0.052, 0.0025, pow(proj, 0.58));
    let d_ax = length(pa - end_p * proj);
    let in_root = smoothstep(0.068, 0.145, r);
    solid_m = max(solid_m, smoothstep(w_taper, w_taper * 0.25, d_ax) * in_root);
    // Delicate dim edge glint only near the glowing chamber, never hollow neon outlines!
    rim_m = max(rim_m, exp(-pow((d_ax - w_taper) / 0.0032, 2.0)) * in_root * smoothstep(0.42, 0.09, r));

    // Secondary tapered thin silk bridge curving gently to the next anchor.
    let next_p = anchors[(i + 1) % 7];
    let n_mid = (dir * 0.19 + normalize(next_p) * 0.19) * 0.86;
    let d_b1 = seg_dist(dp_w, dir * 0.17 + perp * 0.015, n_mid);
    let d_b2 = seg_dist(dp_w, n_mid, normalize(next_p) * 0.17);
    gossamer = max(gossamer, smoothstep(0.0045, 0.0008, min(d_b1, d_b2)));
    // Fine taut side filament fanning off anchor roots.
    let splay_end = end_p * 0.96 + perp * 0.065 * sin(f32(i) * 2.3);
    let d_sp = seg_dist(dp_w, dir * 0.11, splay_end);
    gossamer = max(gossamer, smoothstep(0.0032, 0.0006, d_sp) * 0.72);
  }
  let fiber = fbm(dp * 28.0 + vec2<f32>(ang * 3.5, r * 14.0));
  let web_col = vec3<f32>(0.008, 0.005, 0.012) + vec3<f32>(0.14, 0.025, 0.11) * pow(fiber, 2.4) * smoothstep(0.46, 0.10, r);
  col = mix(col, web_col, clamp(solid_m * 0.94 + gossamer * 0.58, 0.0, 0.96));
  // Subtle wet magenta-plum rim whisper lit by the central void ring.
  col = col + vec3<f32>(0.24, 0.045, 0.18) * (rim_m * 0.45 + gossamer * 0.22 * smoothstep(0.45, 0.12, r));

  // Razor-clean glowing crimson eclipse ring over pure pitch-black void pupil!
  let r_eye = 0.045;
  let pulse = 0.94 + 0.06 * sin(t * 2.2);
  let d_ring = abs(r - r_eye);
  let ring_core = exp(-pow(d_ring / 0.0062, 2.0)) * 2.2 * pulse * r_glow;
  let ring_halo = exp(-pow(d_ring / 0.024, 2.0)) * 0.55 * r_glow;
  col = mix(col, vec3<f32>(0.0005, 0.0003, 0.0008), smoothstep(r_eye, r_eye - 0.008, r));
  col = col + vec3<f32>(0.78, 0.006, 0.055) * ring_halo + vec3<f32>(1.65, 0.09, 0.18) * ring_core;

  // Asymmetric jagged obsidian volcanic cliff ridges (zero periodic sawtooth fence!).
  let n_crag = fbm(vec2<f32>(in.uv.x * 9.5 + 1.4, 2.3));
  let crag_hi = fbm(vec2<f32>(in.uv.x * 26.0 + 4.1, 7.7));
  let bowl = 0.14 * pow(abs(in.uv.x - 0.48) * 2.0, 1.8);
  let ridge_1 = 0.90 - bowl - 0.10 * pow(n_crag, 1.8) - 0.05 * crag_hi;
  // Two sharp asymmetric jagged rock spires rising subtly flanking the chasm.
  let spire_l = 0.16 * exp(-pow((in.uv.x - 0.18) / 0.045, 2.0));
  let spire_r = 0.19 * exp(-pow((in.uv.x - 0.78) / 0.036, 2.0));
  let ridge_fg = ridge_1 - max(spire_l, spire_r) * (0.6 + 0.4 * crag_hi);
  let fg = smoothstep(ridge_fg - 0.004, ridge_fg + 0.008, in.uv.y);
  col = mix(col, vec3<f32>(0.006, 0.004, 0.009), fg * 0.94);

  // Crisp glowing arterial crimson lava embers rising out of the bottom chasm.
  let ec = floor(in.uv * vec2<f32>(34.0, 48.0) + vec2<f32>(0.0, t * 1.1));
  let eh = hash21(ec);
  if (eh > 0.976 && in.uv.y > 0.74) {
    let ef = fract(in.uv * vec2<f32>(34.0, 48.0) + vec2<f32>(0.0, t * 1.1)) - vec2<f32>(0.5);
    col = col + vec3<f32>(0.88, 0.012, 0.025) * exp(-dot(ef, ef) * 22.0) * r_glow;
  }

  return vec4<f32>(col, 1.0);
}
