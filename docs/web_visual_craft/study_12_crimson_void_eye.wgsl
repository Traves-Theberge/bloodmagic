// SPDX-License-Identifier: MIT
// Study 12 — Crimson Void Eye v4 (organic catenary Bezier sinews, 3D-normal wet canopy, volumetric storm lightning & arterial pulse).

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
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(13.1, 29.7);
    amp = amp * 0.5;
  }
  return acc;
}

// Fast smooth quadratic Bezier SDF (8-segment inscribed catenary curve -> zero straight polygon artifacts!).
fn sd_qbezier(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> vec2<f32> {
  var dmin = 1e6;
  var tmin = 0.0;
  var prev = a;
  for (var k = 1; k <= 8; k = k + 1) {
    let s = f32(k) / 8.0;
    let inv = 1.0 - s;
    let curr = inv * inv * a + 2.0 * inv * s * b + s * s * c;
    let pa = pt - prev;
    let ba = curr - prev;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    let d = length(pa - ba * h);
    if (d < dmin) {
      dmin = d;
      tmin = (f32(k - 1) + h) / 8.0;
    }
    prev = curr;
  }
  return vec2<f32>(dmin, tmin);
}

fn web_field(dp_in: vec2<f32>, twist: f32, t: f32) -> vec2<f32> {
  // Returns (height_thickness, gossamer_mask) of organic inward-bowing catenary sinews.
  let r = length(dp_in);
  let dw = (fbm(dp_in * 14.0 + vec2<f32>(t * 0.04, -t * 0.03)) - 0.5) * 0.022 * twist;
  let dp = dp_in + vec2<f32>(dw, -dw * 0.65);

  let anchors = array<vec2<f32>, 7>(
    vec2<f32>(-0.36, -0.37),
    vec2<f32>( 0.37, -0.40),
    vec2<f32>( 0.46, -0.05),
    vec2<f32>( 0.37,  0.34),
    vec2<f32>( 0.06,  0.52),
    vec2<f32>(-0.22,  0.48),
    vec2<f32>(-0.44,  0.04)
  );
  let in_mask = smoothstep(0.062, 0.145, r);
  var h = 0.0;
  var gos = 0.0;

  for (var i = 0; i < 7; i = i + 1) {
    let ea = anchors[i];
    let eb = anchors[(i + 1) % 7];
    let da = normalize(ea);
    let db = normalize(eb);
    let pa = vec2<f32>(-da.y, da.x);

    // Primary curved sinew trunk sweeping outward — narrower, razor-sharp obsidian splinter profile.
    let s0 = da * 0.088 + pa * 0.022 * sin(f32(i) * 1.9);
    let ctrl = mix(s0, ea, 0.44) + pa * 0.052 * sin(f32(i) * 2.4 + 0.6);
    let qb = sd_qbezier(dp, s0, ctrl, ea);
    let w_t = mix(0.028, 0.0018, pow(qb.y, 0.48));
    let trunk_h = smoothstep(w_t, 0.0, qb.x) * in_mask;
    h = max(h, trunk_h);

    // Deeply-concave irregular catenary web sheets (varying attachment radii break polygonal symmetry!).
    let r_a = 0.44 + 0.16 * sin(f32(i) * 2.7 + 0.5);
    let r_b = 0.42 + 0.18 * cos(f32(i) * 3.1 - 0.8);
    let mid_pull = 0.058 + 0.024 * sin(f32(i) * 1.7);
    let qc = sd_qbezier(dp, ea * r_a, normalize(da + db) * mid_pull, eb * r_b);
    let wc = mix(0.016, 0.003, abs(qc.y * 2.0 - 1.0));
    h = max(h, smoothstep(wc * 1.5, 0.0, qc.x) * 0.58 * in_mask);

    // Inner wispy irregular silk tear filaments (no rigid geometric ring!).
    let q_in = sd_qbezier(dp, ea * (0.24 + 0.06 * cos(f32(i) * 2.1)), normalize(da + db) * 0.072, eb * (0.28 + 0.07 * sin(f32(i) * 1.5)));
    gos = max(gos, smoothstep(0.0034, 0.0005, q_in.x) * 0.55 * in_mask);

    // Sweeping gossamer secondary tendon arcing tangentially toward outer dark voids.
    let g_end = mix(ea, eb, 0.28 + 0.14 * sin(f32(i) * 2.3)) * 1.05;
    let qg = sd_qbezier(dp, da * 0.11 + pa * 0.018, mix(da * 0.11, g_end, 0.5) - pa * 0.038, g_end);
    gos = max(gos, smoothstep(0.0028, 0.0005, qg.x) * 0.52 * in_mask);
  }

  // Fine fibrous Voronoi-like organic strand striations sculpted into the canopy thickness.
  let fib = fbm(dp * 32.0 + vec2<f32>(atan2(dp.y, dp.x) * 2.5, r * 14.0));
  return vec2<f32>(clamp(h * (0.68 + 0.52 * fib), 0.0, 1.0), gos);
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
  var dp = vec2<f32>((in.uv.x - eye.x) * aspect, in.uv.y - eye.y);
  let r_raw = length(dp);

  // Subtle gravitational lensing distortion hugging the crimson singularity rim.
  let lens = 0.011 * exp(-pow((r_raw - 0.072) / 0.048, 2.0));
  dp = dp * (1.0 - lens / max(r_raw, 0.008));
  let r = length(dp);
  let ang = atan2(dp.y, dp.x);

  // Deep volumetric storm-violet sky with billowing upper-right cloud rift & forked lightning.
  let cld_a = fbm(dp * vec2<f32>(3.8, 2.9) + vec2<f32>(t * 0.028, -t * 0.014));
  let cld_b = fbm(dp * vec2<f32>(7.4, 5.8) - vec2<f32>(t * 0.018, 2.3));
  let ur_glow = exp(-pow(length(in.uv - vec2<f32>(0.76, 0.16)) / 0.24, 2.0));
  let ul_glow = exp(-pow(length(in.uv - vec2<f32>(0.22, 0.18)) / 0.28, 2.0));
  let cloud_vol = pow(smoothstep(0.40, 0.88, cld_a * 0.65 + cld_b * 0.35), 2.1);

  var col = vec3<f32>(0.0018, 0.0012, 0.0038);
  col = col + vec3<f32>(0.048, 0.016, 0.074) * cloud_vol * (0.45 + 0.55 * ul_glow) * storm_e;
  col = col + vec3<f32>(0.48, 0.14, 0.62) * cloud_vol * ur_glow * storm_e;

  // Forked organic lightning tendrils flickering inside upper-right storm rift.
  let flicker = 0.55 + 0.45 * pow(sin(t * 6.5 + sin(t * 2.1) * 3.0) * 0.5 + 0.5, 4.0);
  let bolt_f = 1.0 - abs(fbm(dp * 8.5 + vec2<f32>(0.4, t * 0.08)) * 2.0 - 1.0);
  let bolt = pow(bolt_f, 11.0) * ur_glow * flicker;
  col = col + vec3<f32>(1.35, 0.62, 1.85) * bolt * storm_e;

  // Pinpoint stars peeking through darkest upper voids.
  let sc = floor(in.uv * res * 0.58);
  if (hash21(sc) > 0.9972 && in.uv.y < 0.34) {
    col = col + vec3<f32>(0.76, 0.72, 0.95) * 0.42;
  }

  // Saturated crimson magma glow rising behind chasm.
  let magma_h = exp(-pow((in.uv.y - 0.87) / 0.10, 2.0)) * exp(-pow((in.uv.x - 0.47) / 0.34, 2.0));
  col = col + vec3<f32>(0.58, 0.004, 0.015) * magma_h * r_glow;

  // Fibrous magenta-crimson central vortex chamber cradling the eye.
  let chamber = exp(-pow(r / 0.158, 2.0));
  let ch_n = fbm(dp * 16.0 + vec2<f32>(sin(ang * 3.0) * 0.7, t * 0.11));
  let ch_fib = pow(abs(sin(ang * 10.0 + ch_n * 4.8)), 2.1);
  col = col + vec3<f32>(0.18, 0.009, 0.092) * chamber * (0.38 + 0.85 * ch_n) * r_glow;
  col = col + vec3<f32>(0.38, 0.016, 0.145) * chamber * ch_fib * 0.58 * r_glow;

  // 3D normal-mapped organic wet obsidian web canopy catching radial light from the eye!
  let e = 0.0042;
  let wf = web_field(dp, twist, t);
  let h_x = web_field(dp + vec2<f32>(e, 0.0), twist, t).x;
  let h_y = web_field(dp + vec2<f32>(0.0, e), twist, t).x;
  let n_web = normalize(vec3<f32>((wf.x - h_x) * 16.0, (wf.x - h_y) * 16.0, 1.0));
  let l_eye = normalize(vec3<f32>(-dp.x, -dp.y, 0.22));
  let eye_diff = max(dot(n_web, l_eye), 0.0);
  let eye_spec = pow(max(dot(n_web, normalize(l_eye + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 14.0);
  let storm_spec = max(dot(n_web, normalize(vec3<f32>(0.6, -0.7, 0.45))), 0.0);

  // Charred dark obsidian wet silk membranes with tight crimson-plum ridge specular (zero pink worm fill!).
  let pulse_wave = exp(-pow(fract(r * 2.2 - t * 0.34) - 0.5, 2.0) / 0.012);
  let canopy = smoothstep(0.06, 0.36, wf.x);
  let ridge_mask = pow(wf.x, 2.2);
  let obsidian_web = vec3<f32>(0.004, 0.002, 0.006)
    + vec3<f32>(0.065, 0.008, 0.036) * eye_diff * smoothstep(0.48, 0.09, r)
    + vec3<f32>(0.24, 0.042, 0.16) * eye_spec * smoothstep(0.44, 0.08, r)
    + vec3<f32>(0.14, 0.045, 0.22) * storm_spec * 0.30 * ur_glow
    + vec3<f32>(0.55, 0.010, 0.045) * pulse_wave * ridge_mask * smoothstep(0.46, 0.10, r) * 0.45 * r_glow;

  col = mix(col, obsidian_web, clamp(canopy * 0.96 + wf.y * 0.42, 0.0, 0.97));
  col = col + vec3<f32>(0.14, 0.025, 0.11) * wf.y * smoothstep(0.46, 0.12, r) * 0.28;

  // Razor-clean blazing crimson-white eclipse ring over pure pitch-black singularity pupil.
  let r_eye = 0.046;
  let iris_pulse = 0.94 + 0.06 * sin(t * 2.3);
  let d_ring = abs(r - r_eye);
  let ring_core = exp(-pow(d_ring / 0.0056, 2.0)) * 2.6 * iris_pulse * r_glow;
  let ring_halo = exp(-pow(d_ring / 0.026, 2.0)) * 0.60 * r_glow;
  col = mix(col, vec3<f32>(0.0004, 0.0002, 0.0006), smoothstep(r_eye, r_eye - 0.007, r));
  col = col + vec3<f32>(0.82, 0.006, 0.058) * ring_halo + vec3<f32>(1.95, 0.14, 0.24) * ring_core;

  // Stratified jagged obsidian volcanic cliff ridges & chasm magma haze.
  let n_crag = fbm(vec2<f32>(in.uv.x * 9.5 + 1.4, 2.3));
  let crag_hi = fbm(vec2<f32>(in.uv.x * 26.0 + 4.1, 7.7));
  let bowl = 0.14 * pow(abs(in.uv.x - 0.48) * 2.0, 1.8);
  let ridge_far = 0.88 - bowl * 0.72 - 0.09 * pow(n_crag, 1.8);
  let spire_l = 0.17 * exp(-pow((in.uv.x - 0.18) / 0.042, 2.0));
  let spire_r = 0.20 * exp(-pow((in.uv.x - 0.78) / 0.034, 2.0));
  let ridge_fg = (0.91 - bowl - 0.10 * pow(n_crag, 1.7) - 0.05 * crag_hi) - max(spire_l, spire_r) * (0.62 + 0.38 * crag_hi);

  let far_m = smoothstep(ridge_far - 0.005, ridge_far + 0.010, in.uv.y);
  let fg_m = smoothstep(ridge_fg - 0.004, ridge_fg + 0.007, in.uv.y);
  col = mix(col, vec3<f32>(0.022, 0.006, 0.016), far_m * 0.72);
  // Rim-lit crimson magma edge catching underside of foreground volcanic crags.
  let cliff_rim = exp(-pow((in.uv.y - ridge_fg) / 0.010, 2.0)) * magma_h;
  col = mix(col, vec3<f32>(0.005, 0.003, 0.008), fg_m * 0.96);
  col = col + vec3<f32>(0.72, 0.012, 0.022) * cliff_rim * 0.85;

  // Drifting glowing arterial magma embers.
  let ec = floor(in.uv * vec2<f32>(34.0, 48.0) + vec2<f32>(0.0, t * 1.15));
  if (hash21(ec) > 0.976 && in.uv.y > 0.72) {
    let ef = fract(in.uv * vec2<f32>(34.0, 48.0) + vec2<f32>(0.0, t * 1.15)) - vec2<f32>(0.5);
    col = col + vec3<f32>(0.92, 0.014, 0.028) * exp(-dot(ef, ef) * 22.0) * r_glow;
  }

  return vec4<f32>(col, 1.0);
}
