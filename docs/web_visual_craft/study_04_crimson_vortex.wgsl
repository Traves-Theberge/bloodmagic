// SPDX-License-Identifier: MIT
// Study 04 — Crimson Vortex Astrolabe (Ping-pong curl-noise advection ink + SDF double ring + 12 rune sigils + embers).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=swirl, p1=ring_glow, p2=ember_density, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var u_samp: sampler;
@group(0) @binding(1) var ink_tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(123.34, 456.21));
  q = q + dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let sm = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, sm.x), mix(c, d, sm.x), sm.y);
}

fn fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.03 + vec2<f32>(17.1, 31.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn curl_vel(p: vec2<f32>, t: f32) -> vec2<f32> {
  let e = 0.035;
  let n1 = fbm(p + vec2<f32>(0.0, e) + vec2<f32>(t * 0.08, -t * 0.05));
  let n2 = fbm(p - vec2<f32>(0.0, e) + vec2<f32>(t * 0.08, -t * 0.05));
  let n3 = fbm(p + vec2<f32>(e, 0.0) + vec2<f32>(-t * 0.06, t * 0.09));
  let n4 = fbm(p - vec2<f32>(e, 0.0) + vec2<f32>(-t * 0.06, t * 0.09));
  return vec2<f32>((n1 - n2) / (2.0 * e), -(n3 - n4) / (2.0 * e));
}

// Persistent ping-pong advection pass: stores (crimson_magma, obsidian_ink, turbulence, 1.0).
@fragment
fn fs_advect(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let swirl = clamp(u.u1.x, 0.2, 2.2);
  let p = (in.uv - vec2<f32>(0.5)) * 2.0;
  let r = length(p);
  let dir = p / max(r, 0.001);
  let tang = vec2<f32>(-dir.y, dir.x);

  // Logarithmic inward vortex + curl noise fluid turbulence.
  let v_swirl = tang * (0.0155 * swirl / (r + 0.14)) - dir * (0.0038 * smoothstep(0.03, 0.55, r));
  let v_curl = curl_vel(p * 3.1 + vec2<f32>(t * 0.03), t) * 0.0052;
  let prev_uv = clamp(in.uv - (v_swirl + v_curl) * 0.5, vec2<f32>(0.002), vec2<f32>(0.998));
  let prev = textureSample(ink_tex, u_samp, prev_uv);

  // Inject thick molten blood-crimson filaments & glossy black oil wisps around vortex arms.
  let ang = atan2(p.y, p.x);
  let spiral = sin(ang * 3.0 + log(max(r, 0.02)) * 4.8 * swirl - t * 0.9);
  let n_hi = fbm(p * 6.4 + vec2<f32>(spiral * 0.9, t * 0.14));
  let ring_band = exp(-pow((r - 0.62) / 0.18, 2.0)) + 0.55 * exp(-pow((r - 0.28) / 0.15, 2.0));
  let outer_spill = smoothstep(1.08, 0.62, r) * smoothstep(0.38, 0.72, n_hi) * 0.35;

  let magma_inj = max(0.0, smoothstep(0.46, 0.80, n_hi * 0.85 + 0.28 * spiral)) * (ring_band * 0.085 + outer_spill * 0.045);
  let oil_inj = smoothstep(0.28, 0.68, fbm(p * 4.5 - vec2<f32>(t * 0.08))) * smoothstep(1.06, 0.12, r) * 0.065;

  let decay = mix(0.955, 0.986, smoothstep(1.05, 0.55, r));
  let crimson = clamp(prev.r * decay + magma_inj, 0.0, 2.5);
  let oil = clamp(prev.g * decay + oil_inj, 0.0, 1.8);
  let turb = clamp(prev.b * 0.94 + n_hi * 0.08 * smoothstep(1.08, 0.2, r), 0.0, 1.5);
  return vec4<f32>(crimson, oil, turb, 1.0);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_sigil(p_in: vec2<f32>, slot: u32, s: f32) -> f32 {
  let m = slot % 12u;
  let p = p_in / s;
  var d = 10.0;
  let a = vec2<f32>(0.0, -0.92);
  let b = vec2<f32>(0.0,  0.92);
  let l = vec2<f32>(-0.74, 0.0);
  let r = vec2<f32>( 0.74, 0.0);
  if (m == 0u) {
    // 12 o'clock diamond eye
    d = min(d, sd_seg(p, a, l));
    d = min(d, sd_seg(p, l, b));
    d = min(d, sd_seg(p, b, r));
    d = min(d, sd_seg(p, r, a));
    d = min(d, sd_seg(p, vec2<f32>(-1.08, 0.0), vec2<f32>(1.08, 0.0)));
    d = min(d, abs(length(p) - 0.34));
    d = min(d, length(p) - 0.14);
  } else if (m == 4u) {
    // Crescent + diagonal slash
    d = min(d, sd_seg(p, vec2<f32>(-0.45, -0.88), vec2<f32>(0.55, 0.88)));
    let dc = length(p - vec2<f32>(0.10, 0.0)) - 0.56;
    let cut = length(p - vec2<f32>(-0.20, 0.0)) - 0.44;
    d = min(d, max(dc, -cut));
  } else if (m == 1u || m == 8u) {
    // Octagram lattice
    d = min(d, sd_seg(p, a, b));
    d = min(d, sd_seg(p, l, r));
    d = min(d, sd_seg(p, vec2<f32>(-0.66, -0.45), vec2<f32>(0.66, 0.45)));
    d = min(d, sd_seg(p, vec2<f32>(-0.66,  0.45), vec2<f32>(0.66, -0.45)));
    d = min(d, sd_seg(p, vec2<f32>(-0.46, -0.70), vec2<f32>(0.46, -0.70)));
    d = min(d, sd_seg(p, vec2<f32>(-0.46,  0.70), vec2<f32>(0.46,  0.70)));
  } else if (m == 2u || m == 7u) {
    // Twin staves + bowtie
    d = min(d, sd_seg(p, vec2<f32>(-0.50, -0.86), vec2<f32>(-0.50, 0.86)));
    d = min(d, sd_seg(p, vec2<f32>( 0.50, -0.86), vec2<f32>( 0.50, 0.86)));
    d = min(d, sd_seg(p, vec2<f32>(-0.50, -0.82), vec2<f32>( 0.50, 0.82)));
    d = min(d, sd_seg(p, vec2<f32>( 0.50, -0.82), vec2<f32>(-0.50, 0.82)));
  } else if (m == 5u || m == 10u) {
    // Crossed lozenge
    d = min(d, sd_seg(p, a, b));
    d = min(d, sd_seg(p, vec2<f32>(0.0, -0.58), l));
    d = min(d, sd_seg(p, l, vec2<f32>(0.0,  0.58)));
    d = min(d, sd_seg(p, vec2<f32>(0.0,  0.58), r));
    d = min(d, sd_seg(p, r, vec2<f32>(0.0, -0.58)));
    d = min(d, sd_seg(p, vec2<f32>(-0.55, -0.76), vec2<f32>(0.55, 0.76)));
  } else {
    // Forked stave rune
    d = min(d, sd_seg(p, a, b));
    d = min(d, sd_seg(p, vec2<f32>(0.0, -0.22), vec2<f32>( 0.62, -0.68)));
    d = min(d, sd_seg(p, vec2<f32>(0.0,  0.22), vec2<f32>(-0.56,  0.72)));
    d = min(d, sd_seg(p, vec2<f32>(0.0,  0.22), vec2<f32>( 0.56,  0.64)));
  }
  return d * s;
}

@fragment
fn fs_scene(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let swirl = clamp(u.u1.x, 0.2, 2.2);
  let glow_mul = clamp(u.u1.y, 0.3, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let p = vec2<f32>((in.uv.x - 0.5) * 2.0 * min(aspect, 1.0) / max(1.0 / aspect, 1.0), (in.uv.y - 0.5) * 2.0);
  let pc = vec2<f32>((in.uv.x - 0.5) * 2.0 * aspect, (in.uv.y - 0.5) * 2.0);
  let r = length(pc);
  let ang = atan2(pc.y, pc.x);

  // Sample advected ink fluid + analytic gradient for glossy wet-oil specular highlights.
  let ink_uv = clamp(vec2<f32>(pc.x / 2.0 + 0.5, pc.y / 2.0 + 0.5), vec2<f32>(0.002), vec2<f32>(0.998));
  let fluid = textureSample(ink_tex, u_samp, ink_uv);
  let e_uv = 0.004;
  let fx = textureSample(ink_tex, u_samp, ink_uv + vec2<f32>(e_uv, 0.0)).g - textureSample(ink_tex, u_samp, ink_uv - vec2<f32>(e_uv, 0.0)).g;
  let fy = textureSample(ink_tex, u_samp, ink_uv + vec2<f32>(0.0, e_uv)).g - textureSample(ink_tex, u_samp, ink_uv - vec2<f32>(0.0, e_uv)).g;
  let n_oil = normalize(vec3<f32>(-fx * 18.0, -fy * 18.0, 1.0));
  let spec_key = pow(max(dot(n_oil, normalize(vec3<f32>(-0.45, -0.55, 0.70))), 0.0), 18.0);
  let spec_rim = pow(max(dot(n_oil, normalize(vec3<f32>( 0.55,  0.40, 0.72))), 0.0), 12.0);

  // Fine high-contrast volcanic magma filaments layered atop advected fluid.
  let sp = sin(ang * 5.0 + log(max(r, 0.025)) * 6.2 * swirl - t * 0.7);
  let curl_f = fbm(pc * 5.2 + vec2<f32>(sp * 0.65, t * 0.09) + fluid.rg * 0.45);
  let outer_mask = smoothstep(1.06, 0.74, r);
  let core_mask = smoothstep(0.03, 0.14, r);
  let magma = clamp(fluid.r * 0.95 + smoothstep(0.45, 0.85, curl_f + 0.18 * sp) * outer_mask * 0.42, 0.0, 2.2) * core_mask;
  let oil_body = clamp(fluid.g * 0.88 + smoothstep(0.32, 0.68, curl_f) * 0.25, 0.0, 1.0) * outer_mask;

  var col = vec3<f32>(0.001, 0.0005, 0.001);
  // Glossy jet-black oil ink tendrils with subtle wet specular sheen (zero peach wash!).
  let ridge = pow(smoothstep(0.32, 0.86, magma), 2.2);
  let vein = smoothstep(0.45, 0.92, curl_f + 0.26 * sp) * outer_mask * core_mask;
  col = col + vec3<f32>(0.016, 0.009, 0.010) * oil_body * (0.45 + 3.2 * spec_key);
  col = col + vec3<f32>(0.18, 0.008, 0.008) * oil_body * spec_rim * 0.95;
  // Pure arterial blood-crimson magma veins kept strictly below AgX peach desaturation!
  col = col + vec3<f32>(0.68, 0.010, 0.006) * (ridge * 0.48 + vein * 0.52);
  col = col + vec3<f32>(0.98, 0.045, 0.020) * pow(ridge * vein, 1.4) * 0.65;

  // Center abyssal drain shadow.
  col = col * smoothstep(0.03, 0.17, r);

  // Razor-sharp molten-crimson double astrolabe ring (pure crimson, never salmon!).
  let r_in = 0.625;
  let r_out = 0.825;
  let d_in = abs(r - r_in);
  let d_out = abs(r - r_out);
  let wave = 0.88 + 0.18 * sin(ang * 4.0 - t * 1.6);
  let ring_core = (exp(-pow(d_in / 0.0032, 2.0)) + exp(-pow(d_out / 0.0036, 2.0))) * 1.12 * wave;
  let ring_halo = (exp(-pow(d_in / 0.016, 2.0)) + exp(-pow(d_out / 0.018, 2.0))) * 0.24 * glow_mul;
  col = col + vec3<f32>(0.95, 0.020, 0.014) * ring_halo + vec3<f32>(1.0, 0.22, 0.14) * ring_core;

  // 12 crisp analytical SDF rune sigils around r_mid = 0.725.
  let r_mid = 0.725;
  let s_ang = -1.5707963;
  var d_sig_min = 10.0;
  var sig_energy = 0.0;
  for (var i = 0u; i < 12u; i = i + 1u) {
    let a_i = s_ang + f32(i) * (6.2831853 / 12.0) + t * 0.035 * swirl;
    let c_i = vec2<f32>(cos(a_i), sin(a_i)) * r_mid;
    let rel = pc - c_i;
    if (length(rel) < 0.095) {
      let ca = cos(-a_i + 1.5707963);
      let sa = sin(-a_i + 1.5707963);
      let rp = vec2<f32>(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
      let ds = sd_sigil(rp, i, 0.052);
      if (ds < d_sig_min) {
        d_sig_min = ds;
        sig_energy = 0.88 + 0.22 * sin(t * 2.2 + f32(i) * 1.15);
      }
    }
  }
  let sig_core = exp(-pow(max(d_sig_min, 0.0) / 0.0028, 2.0)) * 1.18 * sig_energy;
  let sig_halo = exp(-pow(max(d_sig_min, 0.0) / 0.010, 2.0)) * 0.26 * glow_mul * sig_energy;
  col = col + vec3<f32>(0.96, 0.024, 0.016) * sig_halo + vec3<f32>(1.0, 0.24, 0.16) * sig_core;

  return vec4<f32>(col, 1.0);
}

struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) alpha: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let fi = f32(iid);
  let t = u.u0.x;
  let dens = clamp(u.u1.z, 0.0, 2.0);
  let seed = hash21(vec2<f32>(fi * 0.73, fi * 1.91));
  let life = fract(seed + t * (0.06 + 0.08 * hash21(vec2<f32>(fi, 3.1))));
  let r = 0.12 + life * 0.96;
  let a = fi * 2.39996 + life * 3.8 + t * 0.18;
  let cx = cos(a) * r;
  let cy = sin(a) * r;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = min(res.x, res.y);
  let rad = (2.8 + 4.0 * hash21(vec2<f32>(fi, 9.7))) * (min_d / 960.0);

  var qx = 0.0; var qy = 0.0;
  if (vid == 0u) { qx = -1.0; qy = -1.0; }
  else if (vid == 1u) { qx =  1.0; qy = -1.0; }
  else if (vid == 2u) { qx = -1.0; qy =  1.0; }
  else if (vid == 3u) { qx = -1.0; qy =  1.0; }
  else if (vid == 4u) { qx =  1.0; qy = -1.0; }
  else { qx =  1.0; qy =  1.0; }

  let px = vec2<f32>(cx, cy) * (0.5 * min_d) + vec2<f32>(qx, qy) * rad;
  var o: EmberOut;
  o.pos = vec4<f32>(px / (0.5 * res), 0.0, 1.0);
  o.local = vec2<f32>(qx, qy);
  o.alpha = sin(life * 3.14159) * (0.35 + 0.85 * hash21(vec2<f32>(fi, 5.5))) * dens;
  return o;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let g = exp(-r2 * 5.2) * in.alpha;
  return vec4<f32>(vec3<f32>(1.6, 0.24, 0.12) * g, g);
}
