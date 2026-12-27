// SPDX-License-Identifier: MIT
// Study 12 — Abyssal Reliquary Oculus (cd2).
// Monumental dark-gothic void eye: velvety obsidian storm sky, silver-violet lightning rift,
// heavy braided 3D fluted chitin X-buttresses, sculpted wet torn membranes, selective gossamer tears,
// arterial zero-G/B eclipse corona & ridged-fractal basalt spire chasm.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=ring_glow, p1=storm_energy, p2=web_twist, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

struct SegData {
  pts: vec4<f32>,   // p0.x, p0.y, p1.x, p1.y
  shape: vec4<f32>, // w0, w1, t0, t1
  props: vec4<f32>, // depth, kind, seed, arm_idx
};

struct MemData {
  c01: vec4<f32>,   // a0.x, a0.y, a1.x, a1.y
  c23: vec4<f32>,   // b0.x, b0.y, b1.x, b1.y
  uvr: vec4<f32>,   // u0, u1, v0, v1
  props: vec4<f32>, // depth, seed, arm_idx, tension
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<storage, read> mems: array<MemData>;
@group(0) @binding(2) var<storage, read> segs: array<SegData>;

struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var o: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn eye_center(t: f32) -> vec2<f32> {
  return vec2<f32>(
    0.502 + sin(t * 0.41) * 0.0075 + sin(t * 0.93) * 0.0022,
    0.368 + sin(t * 0.29) * 0.0048
  );
}

fn dp_to_ndc(dp: vec2<f32>, eye: vec2<f32>, aspect: f32) -> vec2<f32> {
  let uv = vec2<f32>(eye.x + dp.x / max(aspect, 0.25), eye.y + dp.y);
  return vec2<f32>(uv.x * 2.0 - 1.0, (1.0 - uv.y) * 2.0 - 1.0);
}

fn wind_sway(dp: vec2<f32>, t: f32, depth: f32, twist: f32) -> vec2<f32> {
  let r = length(dp);
  let flex = smoothstep(0.08, 0.44, r) * (0.40 + 0.60 * depth);
  let sx = sin(t * 0.88 + dp.y * 8.2 + depth * 2.1) * 0.0022 + sin(t * 1.95 + dp.x * 13.0) * 0.0007;
  let sy = cos(t * 0.72 + dp.x * 7.8 - depth * 1.6) * 0.0014;
  let ang = sin(t * 0.34) * 0.010 * twist * smoothstep(0.08, 0.38, r);
  let ca = cos(ang);
  let sa = sin(ang);
  let rot = vec2<f32>(dp.x * ca - dp.y * sa, dp.x * sa + dp.y * ca);
  return rot + vec2<f32>(sx, sy) * flex * twist;
}

fn ridged_fbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.54;
  var weight = 1.0;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    var n = 1.0 - abs(bm_vnoise(p) * 2.0 - 1.0);
    n = n * n * weight;
    weight = clamp(n * 1.6, 0.15, 1.0);
    acc = acc + n * amp;
    p = rot * p * 2.12 + vec2<f32>(9.3, 17.7);
    amp = amp * 0.5;
  }
  return acc;
}

fn star_layer(uv: vec2<f32>, scale: f32, threshold: f32, t: f32) -> f32 {
  let gp = uv * scale;
  let id = floor(gp);
  let f = fract(gp);
  let h = bm_hash22(id);
  if (h.x < threshold) {
    return 0.0;
  }
  let jitter = 0.22 + 0.56 * bm_hash22(id + vec2<f32>(19.3, 47.1));
  let d = length(f - jitter);
  let tw = 0.68 + 0.32 * sin(t * (1.7 + h.y * 3.1) + h.y * BM_TAU);
  return exp(-d * d * 240.0) * tw * smoothstep(threshold, 0.9999, h.x);
}

fn lightning_bolt(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, seed: f32, t: f32, width: f32) -> f32 {
  let ba = b - a;
  let l2 = max(dot(ba, ba), 1e-5);
  let proj = clamp(dot(p - a, ba) / l2, 0.0, 1.0);
  let env = sin(proj * BM_PI);
  let perp = normalize(vec2<f32>(-ba.y, ba.x));
  let n1 = bm_fbm4(vec2<f32>(proj * 6.0 + seed * 3.1, t * 0.48 + seed));
  let n2 = bm_vnoise(vec2<f32>(proj * 26.0 - seed * 5.7, t * 1.1));
  let disp = ((n1 - 0.5) * 0.095 + (n2 - 0.5) * 0.022) * env;
  let center = a + ba * proj + perp * disp;
  let d = length(p - center);
  let core = exp(-d * d / (width * width));
  let aura = exp(-d / (width * 7.5)) * 0.26;
  return (core + aura) * smoothstep(0.0, 0.06, proj) * smoothstep(1.0, 0.85, proj);
}

// ============================================================
// PASS 1: Abyssal Storm Void, Cool Lightning Rift, Tight Crimson Vortex & Chasm Blood-Mist
// ============================================================
@fragment
fn fs_void_bg(in: QuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let storm_e = clamp(u.u1.y, 0.2, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let eye = eye_center(t);

  let dp = vec2<f32>((in.uv.x - eye.x) * aspect, in.uv.y - eye.y);
  let r_raw = length(dp);
  let lens = 0.013 * exp(-pow((r_raw - 0.082) / 0.052, 2.0));
  let dp_l = dp * (1.0 - lens / max(r_raw, 0.006));
  let r = length(dp_l);
  let ang = atan2(dp_l.y, dp_l.x);

  // Velvety obsidian nocturnal abyss (zero red wash in upper sky!).
  var col = vec3<f32>(0.0005, 0.0006, 0.0011);
  var glow_a = 0.0;

  // Sparse cold pinpoint stars peeking between upper dark clouds.
  let sky_mask = smoothstep(0.42, 0.02, in.uv.y);
  let stars = star_layer(vec2<f32>(in.uv.x * aspect, in.uv.y), 92.0, 0.9935, t)
            + star_layer(vec2<f32>(in.uv.x * aspect, in.uv.y) + vec2<f32>(4.1, 2.7), 160.0, 0.995, t * 1.3) * 0.65;
  col = col + vec3<f32>(0.62, 0.70, 0.98) * stars * sky_mask * 0.45;

  // Brooding deep slate-indigo thunderheads with dramatic backlit upper-right silver-violet lightning cavity.
  let c_warp = vec2<f32>(
    bm_fbm4(dp_l * 2.9 + vec2<f32>(t * 0.016, -t * 0.010)),
    bm_fbm4(dp_l * 2.9 + vec2<f32>(5.1 - t * 0.012, 2.3 + t * 0.010))
  );
  let cld_lo = bm_fbm4(dp_l * vec2<f32>(3.3, 2.7) + c_warp * 0.70 + vec2<f32>(t * 0.020, -t * 0.008));
  let cld_hi = ridged_fbm(dp_l * vec2<f32>(5.4, 4.2) - c_warp * 0.40 + vec2<f32>(-t * 0.014, 3.3));
  let thick_cloud = smoothstep(0.32, 0.78, cld_lo);
  let edge_silver = smoothstep(0.44, 0.88, cld_hi) * (1.0 - smoothstep(0.62, 0.92, cld_lo));

  let ur_rift = exp(-pow(length(in.uv - vec2<f32>(0.76, 0.13)) / 0.25, 2.0));
  let ur_core = exp(-pow(length(in.uv - vec2<f32>(0.72, 0.09)) / 0.12, 2.0));
  let ul_bank = exp(-pow(length(in.uv - vec2<f32>(0.14, 0.27)) / 0.24, 2.0));
  let flash_mod = 0.72 + 0.28 * pow(max(0.0, sin(t * 2.6 + sin(t * 1.05) * 2.2)), 5.0);

  // Dark cold slate storm banks sculpted with dramatic backlit thunderhead crevices.
  let cloud_sculpt = smoothstep(0.22, 0.84, 1.0 - cld_lo * 0.85);
  let cloud_occl = 1.0 - smoothstep(0.42, 0.78, cld_lo) * 0.76;
  let rift_shape = cloud_sculpt * (0.35 + 0.95 * edge_silver) + edge_silver * 0.65;
  col = col + vec3<f32>(0.011, 0.012, 0.025) * thick_cloud * smoothstep(0.68, 0.04, in.uv.y) * storm_e;
  col = col + vec3<f32>(0.068, 0.042, 0.125) * edge_silver * (0.35 + 0.85 * ul_bank) * smoothstep(0.56, 0.06, in.uv.y) * storm_e;
  // Dramatic backlit silver-amethyst storm breach carved by dark thunderhead silhouettes!
  let corner_vig = smoothstep(0.0, 0.18, 1.0 - max(in.uv.x - 0.88, 0.0) * 3.0);
  col = col + vec3<f32>(0.24, 0.13, 0.42) * rift_shape * ur_rift * (0.55 + 0.45 * corner_vig) * flash_mod * storm_e;
  col = col + vec3<f32>(0.62, 0.46, 0.94) * ur_core * cloud_occl * (0.38 + 0.85 * edge_silver) * flash_mod * 0.82 * storm_e;
  glow_a = max(glow_a, clamp(ur_core * cloud_occl * (0.3 + 0.7 * edge_silver) * 0.62 * flash_mod, 0.0, 0.70));

  // Partially occluded dendritic lightning arcs piercing inside the upper-right cloud cavern.
  let main_b = lightning_bolt(dp_l, vec2<f32>(0.22, -0.35), vec2<f32>(0.09, -0.14), 1.4, t, 0.0018);
  let branch1 = lightning_bolt(dp_l, vec2<f32>(0.15, -0.25), vec2<f32>(0.28, -0.17), 4.7, t, 0.0011);
  let b_val = (main_b + branch1 * 0.68) * cloud_occl * flash_mod * smoothstep(0.36, 0.05, in.uv.y);
  let b_col = (vec3<f32>(0.68, 0.58, 1.38) * b_val + vec3<f32>(2.40, 2.25, 3.20) * pow(clamp(b_val, 0.0, 2.0), 2.5) * 0.45) * storm_e;
  col = col + b_col;
  glow_a = max(glow_a, clamp(b_val * 0.82, 0.0, 0.95));

  // Tight recessed dark crimson-plum iris-vortex chamber (keeps outer 70% dark & gothic!).
  let swirl_a = ang + r * 8.5 - t * 0.15;
  let swirl_b = ang - r * 5.8 + t * 0.10;
  let v_n1 = ridged_fbm(vec2<f32>(cos(swirl_a) * 2.4 + r * 11.0, sin(swirl_a) * 2.4 - t * 0.08));
  let v_n2 = bm_fbm4(vec2<f32>(cos(swirl_b) * 3.0 - r * 9.0, sin(swirl_b) * 3.0 + t * 0.06));
  let rays = pow(abs(sin(ang * 14.0 + v_n2 * 4.2 + t * 0.07)), 3.2);

  let vortex_core = exp(-pow(r / 0.118, 1.75));
  let vortex_mid = exp(-pow(r / 0.195, 2.0));
  let pupil_clear = smoothstep(0.044, 0.095, r);

  col = col + vec3<f32>(0.048, 0.002, 0.022) * vortex_mid * (0.28 + 0.72 * v_n2) * pupil_clear * r_glow;
  col = col + vec3<f32>(0.22, 0.000, 0.028) * vortex_core * (0.35 + 0.85 * v_n1) * pupil_clear * r_glow;
  col = col + vec3<f32>(0.42, 0.000, 0.012) * vortex_core * rays * 0.58 * pupil_clear * r_glow;

  // Whisper-quiet engraved obsidian astrolabe arcs embedded in the dark throat.
  let astro_d1 = abs(r - 0.102);
  let tick_ang = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 24.0 + t * 0.010, 0.045, 0.14);
  let sigil = exp(-astro_d1 * astro_d1 / 0.0000009) * (0.35 + 0.65 * tick_ang) * 0.22;
  col = col + vec3<f32>(0.34, 0.000, 0.004) * sigil * r_glow;

  // Smoldering arterial blood-crimson chasm mist rising ONLY inside the deep lower valley.
  let mist_uv = vec2<f32>(in.uv.x * 4.2 + t * 0.028, in.uv.y * 2.8 + t * 0.068);
  let mist_n = bm_fbm4(mist_uv + vec2<f32>(bm_fbm4(mist_uv * 0.7 - vec2<f32>(0.0, t * 0.04)) * 0.85, 0.0));
  let chasm_x = exp(-pow((in.uv.x - 0.48) / 0.29, 2.0));
  let mist_core = exp(-pow((in.uv.y - 0.85) / 0.105, 2.0));
  let mist_rise = exp(-pow((in.uv.y - 0.74) / 0.11, 2.0)) * smoothstep(0.46, 0.88, mist_n);
  let blood_fog = (mist_core * (0.55 + 0.65 * mist_n) + mist_rise * 0.34) * chasm_x;
  col = col + vec3<f32>(0.52, 0.000, 0.000) * blood_fog * r_glow;
  col = col + vec3<f32>(0.11, 0.000, 0.002) * mist_core * (1.0 - chasm_x) * 0.40 * mist_n;
  glow_a = max(glow_a, clamp(blood_fog * 0.62, 0.0, 0.72));

  // Distant midground obsidian needle horizon dissolving softly into rising arterial blood-mist.
  let x = in.uv.x;
  let m_rf = ridged_fbm(vec2<f32>(x * 7.8 + 1.9, 1.4));
  let m_valley = 0.078 * pow(abs(x - 0.49) * 2.0, 1.65);
  let m_sp1 = 0.125 * pow(max(0.0, 1.0 - abs(x - 0.17) / 0.042), 2.1);
  let m_sp2 = 0.140 * pow(max(0.0, 1.0 - abs(x - 0.81) / 0.048), 2.0);
  let mid_y = 0.815 - m_valley - 0.062 * m_rf - max(m_sp1, m_sp2);
  let mid_mask = smoothstep(mid_y - 0.008, mid_y + 0.012, in.uv.y);
  let mid_haze = exp(-pow((in.uv.y - mid_y) / 0.022, 2.0)) * chasm_x;
  col = mix(col, vec3<f32>(0.005, 0.0006, 0.0014), mid_mask * 0.78);
  col = col + vec3<f32>(0.32, 0.000, 0.000) * mid_haze * (0.45 + 0.55 * mist_n) * 0.42 * r_glow;
  glow_a = glow_a * (1.0 - mid_mask * 0.75);

  return vec4<f32>(col, glow_a);
}

// ============================================================
// PASS 2A: Sculpted Dark-Obsidian Torn Chitin Membranes (3D ridged normal + Voronoi rips)
// ============================================================
struct MemVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_uv: vec2<f32>,
  @location(1) dp: vec2<f32>,
  @location(2) props: vec4<f32>,
};

@vertex
fn vs_membrane(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> MemVsOut {
  let m = mems[iid];
  let corners = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let c = corners[vid];
  let a = mix(m.c01.xy, m.c01.zw, c.x);
  let b = mix(m.c23.xy, m.c23.zw, c.x);
  var p = mix(a, b, c.y);

  // Deeply concave gothic catenary pull between neighboring X-buttresses!
  let sag = sin(c.y * BM_PI) * m.props.w;
  p = p * (1.0 - sag * 0.56);

  let t = u.u0.x;
  let twist = clamp(u.u1.z, 0.2, 2.0);
  let aspect = u.u0.y / max(u.u0.z, 1.0);
  let eye = eye_center(t);
  let pw = wind_sway(p, t, m.props.x, twist);

  var o: MemVsOut;
  o.pos = vec4<f32>(dp_to_ndc(pw, eye, aspect), 0.0, 1.0);
  o.local_uv = vec2<f32>(mix(m.uvr.x, m.uvr.y, c.x), mix(m.uvr.z, m.uvr.w, c.y));
  o.dp = pw;
  o.props = m.props;
  return o;
}

@fragment
fn fs_membrane(in: MemVsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let storm_e = clamp(u.u1.y, 0.2, 1.8);
  let r = length(in.dp);
  let u_rad = in.local_uv.x;
  let v_tan = in.local_uv.y;
  let seed = in.props.y;

  // Seamless circular throat fade so zero quad inner corners show near the eye!
  let r_cut = smoothstep(0.068, 0.125, r);
  if (r_cut < 0.008) { discard; }

  // Fibrous stretched wet fascia with elongated sinew striations (zero polygonal Voronoi cells!).
  let fib_p = vec2<f32>(u_rad * 7.5 + seed * 4.3, v_tan * 38.0 + seed * 2.1);
  let h0 = bm_fbm4(fib_p);
  let hx = bm_fbm4(fib_p + vec2<f32>(0.16, 0.0));
  let hy = bm_fbm4(fib_p + vec2<f32>(0.0, 0.34));
  let ridge = pow(ridged_fbm(vec2<f32>(u_rad * 6.5 + seed * 3.1, v_tan * 28.0 + h0 * 1.4)), 1.9);
  let tear = bm_fbm4(vec2<f32>(u_rad * 11.5 - seed * 3.1, v_tan * 18.0 + seed * 4.7));

  let edge_span = sin(clamp(v_tan, 0.0, 1.0) * BM_PI);
  let outer_fade = smoothstep(0.95, 0.26, u_rad + (1.0 - edge_span) * 0.42 + (tear - 0.5) * 0.52);
  let hole = smoothstep(0.36, 0.58, tear + (1.0 - ridge) * 0.20 - pow(1.0 - edge_span, 1.8) * 0.34);
  let veil = clamp((0.32 + 0.52 * h0 + 0.42 * ridge) * r_cut * outer_fade * (1.0 - hole * 0.86), 0.0, 1.0);
  if (veil < 0.01) { discard; }

  // 3D normal-mapped wet dark-obsidian fascia!
  let n_mem = normalize(vec3<f32>((h0 - hx) * 4.2, (h0 - hy) * 5.6, 1.0));
  let l_eye = normalize(vec3<f32>(-in.dp, 0.22));
  let l_storm = normalize(vec3<f32>(0.65, -0.68, 0.40));
  let eye_diff = max(dot(n_mem, l_eye), 0.0);
  let eye_spec = pow(max(dot(n_mem, normalize(l_eye + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 16.0);
  let storm_spec = pow(max(dot(n_mem, normalize(l_storm + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 12.0);

  let near_eye = exp(-pow(r / 0.165, 1.85));
  let ur_light = smoothstep(-0.08, 0.34, in.dp.x) * smoothstep(0.10, -0.34, in.dp.y);
  let chasm_bounce = smoothstep(0.12, 0.48, in.dp.y);

  // Dark obsidian slate base with razor specular ridges (dramatically darker than cd1!).
  var col = vec3<f32>(0.0028, 0.0024, 0.0046);
  col = col + vec3<f32>(0.11, 0.000, 0.016) * near_eye * (0.28 + 0.72 * eye_diff) * r_glow;
  col = col + vec3<f32>(0.26, 0.004, 0.042) * near_eye * (ridge * 0.65 + eye_spec * 0.75) * r_glow;
  col = col + vec3<f32>(0.13, 0.105, 0.21) * (storm_spec * 0.85 + ridge * 0.38) * (0.18 + 0.88 * ur_light) * storm_e;
  col = col + vec3<f32>(0.09, 0.000, 0.000) * chasm_bounce * ridge * 0.48 * r_glow;

  let cov = veil * (0.62 + 0.28 * in.props.x);
  return vec4<f32>(col * cov, cov);
}

// ============================================================
// PASS 2B: Monumental Sculpted 3D Obsidian Bone-Tendon Buttresses & Twisted Braids
// ============================================================
struct SegVsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>, // x=across, y=along[0..1]
  @location(1) dp: vec2<f32>,
  @location(2) dir: vec2<f32>,
  @location(3) shape: vec4<f32>, // w0, w1, t0, t1
  @location(4) props: vec4<f32>, // depth, kind, seed, arm_idx
};

fn build_seg_vs(vid: u32, iid: u32, is_silk: bool) -> SegVsOut {
  let s = segs[iid];
  let t = u.u0.x;
  let twist = clamp(u.u1.z, 0.2, 2.0);
  let aspect = u.u0.y / max(u.u0.z, 1.0);
  let eye = eye_center(t);

  let p0 = wind_sway(s.pts.xy, t, s.props.x, twist);
  let p1 = wind_sway(s.pts.zw, t, s.props.x, twist);
  let dv = p1 - p0;
  let len = max(length(dv), 1e-5);
  let dir = dv / len;
  let perp = vec2<f32>(-dir.y, dir.x);

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>( 1.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(-1.0, 1.0)
  );
  let c = corners[vid];
  let w_base = mix(s.shape.x, s.shape.y, c.y);
  let pad = select(1.46, 2.25, is_silk);
  let end_ext = select(w_base * 0.56, 0.0006, is_silk);
  let dp = mix(p0 - dir * end_ext, p1 + dir * end_ext, c.y) + perp * (c.x * w_base * pad);

  var o: SegVsOut;
  o.pos = vec4<f32>(dp_to_ndc(dp, eye, aspect), 0.0, 1.0);
  o.local = vec2<f32>(c.x * pad, c.y);
  o.dp = dp;
  o.dir = dir;
  o.shape = s.shape;
  o.props = s.props;
  return o;
}

@vertex
fn vs_rib(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SegVsOut {
  return build_seg_vs(vid, iid, false);
}

@fragment
fn fs_rib(in: SegVsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let storm_e = clamp(u.u1.y, 0.2, 1.8);
  let t_along = mix(in.shape.z, in.shape.w, in.local.y);
  let seed = in.props.z;
  let kind = in.props.y;
  let r = length(in.dp);

  // Taper inner rib roots cleanly into the dark vortex throat so ZERO square tabs show!
  let root_fade = smoothstep(0.068, 0.118, r);
  if (root_fade < 0.01) { discard; }

  // Chiseled jagged bone-chitin cross-section with twisted longitudinal sinew fluting!
  let fluting = sin(in.local.x * 6.5 + t_along * 15.0 + seed * 9.0) * 0.16;
  let chip = (bm_fbm4(vec2<f32>(t_along * 22.0 + seed * 5.0, in.local.x * 3.0 + seed)) - 0.5) * 0.34;
  let ax = abs(in.local.x + chip * 0.42);
  let edge_cov = smoothstep(1.02, 0.66, ax);
  if (edge_cov < 0.01) { discard; }

  let perp = vec2<f32>(-in.dir.y, in.dir.x);
  let nx_l = clamp(in.local.x * 0.90 + fluting * 1.55 + chip * 1.05, -0.96, 0.96);
  let nz_l = sqrt(max(0.05, 1.0 - nx_l * nx_l));
  let rib_n = normalize(vec3<f32>(perp * nx_l, nz_l));

  let l_eye = normalize(vec3<f32>(-in.dp, 0.20));
  let l_storm = normalize(vec3<f32>(0.64, -0.66, 0.36));
  let l_chasm = normalize(vec3<f32>(0.0, 0.96, 0.24));

  let diff_eye = max(dot(rib_n, l_eye), 0.0);
  let spec_eye = pow(max(dot(rib_n, normalize(l_eye + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 28.0);
  let spec_storm = pow(max(dot(rib_n, normalize(l_storm + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 20.0);
  let diff_chasm = max(dot(rib_n, l_chasm), 0.0);
  let fres = bm_fresnel_schlick(nz_l, vec3<f32>(0.05));

  // Deep charred obsidian striations (dark velvety core, razor wet silver/crimson edge glints!).
  let grain = ridged_fbm(vec2<f32>(in.local.x * 5.2 + seed * 3.0, t_along * 26.0 + seed * 7.0));
  let near_eye = smoothstep(0.32, 0.075, r);
  let ur_light = smoothstep(-0.18, 0.36, in.dp.x) * smoothstep(0.22, -0.38, in.dp.y);
  let chasm_near = smoothstep(0.16, 0.56, in.dp.y);

  // Subtle living arterial heartbeat pulse rushing outward along primary buttresses.
  let pulse = exp(-pow(fract(t_along * 1.1 - t * 0.28 + seed * 0.3) - 0.5, 2.0) / 0.009);
  let pulse_vis = pulse * near_eye * smoothstep(0.5, 0.0, kind);

  var col = vec3<f32>(0.0020, 0.0018, 0.0032) * (0.45 + 0.55 * grain);
  // Crisp cold bone-silver & amethyst storm rim catching sculpted chitin flanks (subtle cool glint on left too!).
  col = col + vec3<f32>(0.125, 0.118, 0.195) * (spec_storm * 1.25 + fres.r * 0.62) * (0.24 + 0.85 * ur_light) * storm_e;
  // Tight arterial crimson bounce & specular sheen only near eye throat & underside chasm!
  col = col + vec3<f32>(0.10, 0.000, 0.008) * diff_eye * near_eye * (0.35 + 0.65 * grain) * r_glow;
  col = col + vec3<f32>(0.42, 0.008, 0.048) * spec_eye * near_eye * r_glow;
  col = col + vec3<f32>(0.36, 0.000, 0.000) * pulse_vis * pow(fres.r + 0.15, 1.8) * 0.55 * r_glow;
  col = col + vec3<f32>(0.18, 0.000, 0.000) * diff_chasm * chasm_near * (0.35 + 0.65 * fres.r) * r_glow;

  col = col * (0.52 + 0.48 * in.props.x);
  let cov = edge_cov * root_fade * (0.95 + 0.05 * in.props.x);
  return vec4<f32>(col * cov, cov);
}

// ============================================================
// PASS 2C: Selective Razor-AA Gossamer Tears & Vortex Lashes
// ============================================================
@vertex
fn vs_silk(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SegVsOut {
  return build_seg_vs(vid, iid, true);
}

@fragment
fn fs_silk(in: SegVsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let storm_e = clamp(u.u1.y, 0.2, 1.8);
  let seed = in.props.z;
  let kind = in.props.y;
  let r = length(in.dp);

  let dist = abs(in.local.x);
  let aa_core = exp(-dist * dist * 3.1) * smoothstep(2.2, 0.2, dist);
  let tip_fade = smoothstep(0.0, 0.07, in.local.y) * smoothstep(1.0, 0.88, in.local.y);
  let cov = clamp(aa_core * (0.34 + 0.62 * tip_fade), 0.0, 1.0);
  if (cov < 0.01) { discard; }

  let near_eye = exp(-pow(r / 0.145, 1.6));
  let ur_light = smoothstep(-0.14, 0.36, in.dp.x) * smoothstep(0.16, -0.34, in.dp.y);
  let glint = 0.62 + 0.38 * sin(in.local.y * 14.0 + seed * 29.0 - t * 1.0);

  var col = vec3<f32>(0.022, 0.020, 0.036);
  col = col + vec3<f32>(0.24, 0.22, 0.36) * (0.14 + 0.88 * ur_light) * glint * storm_e;
  col = col + vec3<f32>(0.42, 0.004, 0.024) * near_eye * (0.45 + 0.70 * glint) * r_glow;
  if (kind > 1.5) {
    col = mix(col, vec3<f32>(0.68, 0.002, 0.016) * glint * r_glow, 0.62);
  }
  let alpha = cov * (0.20 + 0.36 * in.props.x) * smoothstep(0.050, 0.068, r);
  return vec4<f32>(col * alpha, alpha);
}

// ============================================================
// PASS 3: Chasm Arterial Embers (Drawn BEHIND foreground obsidian crags!)
// ============================================================
struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) props: vec4<f32>, // heat, is_mote, fade, flicker
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let fi = f32(iid);
  let h1 = bm_hash22(vec2<f32>(fi * 0.731, fi * 1.917));
  let h2 = bm_hash22(vec2<f32>(fi * 3.173 + 7.1, fi * 0.419 + 3.3));
  let t = u.u0.x;
  let aspect = u.u0.y / max(u.u0.z, 1.0);

  let is_mote = iid >= 110u;
  let speed = select(0.09 + h1.y * 0.14, 0.028 + h1.y * 0.045, is_mote);
  let life = fract(h2.x + t * speed);

  var uv: vec2<f32>;
  var sz: f32;
  var stretch: f32;
  var ang: f32;
  if (!is_mote) {
    // Delicate pinpoint arterial sparks concentrated inside the glowing central chasm valley.
    let spread = (h1.x - 0.5) * 0.62 * (0.55 + 0.45 * life);
    let bx = 0.49 + spread + sin(t * 1.05 + h2.y * BM_TAU + life * 4.2) * 0.022;
    let by = 0.90 - life * (0.14 + h2.y * 0.24);
    uv = vec2<f32>(bx, by);
    sz = 0.0014 + pow(h2.y, 2.2) * 0.0026;
    stretch = 1.15 + h1.y * 0.85;
    ang = sin(t * 1.05 + h2.y * BM_TAU) * 0.18;
  } else {
    // Whispering distant occult ash motes orbiting softly in the eye throat.
    let oa = h1.x * BM_TAU + t * (0.12 + h2.y * 0.15) * select(1.0, -1.0, h1.y > 0.5);
    let orad = 0.088 + h1.y * 0.19;
    let eye = eye_center(t);
    uv = eye + vec2<f32>(cos(oa) * orad / max(aspect, 0.25), sin(oa) * orad);
    sz = 0.0013 + pow(h2.y, 2.4) * 0.0018;
    stretch = 1.05;
    ang = oa;
  }

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>( 1.0, -1.0), vec2<f32>(1.0,  1.0), vec2<f32>(-1.0, 1.0)
  );
  let c = corners[vid];
  let ca = cos(ang);
  let sa = sin(ang);
  let sc = vec2<f32>(c.x * sz, c.y * sz * stretch);
  let rot = vec2<f32>(sc.x * ca - sc.y * sa, sc.x * sa + sc.y * ca);
  let p = vec2<f32>(uv.x + rot.x / max(aspect, 0.25), uv.y + rot.y);

  let fade = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.65, life);
  let flick = 0.60 + 0.40 * sin(t * (4.8 + h2.y * 6.5) + h1.x * 23.0);

  var o: EmberOut;
  o.pos = vec4<f32>(p.x * 2.0 - 1.0, (1.0 - p.y) * 2.0 - 1.0, 0.0, 1.0);
  o.local = c;
  o.props = vec4<f32>(h2.y, select(0.0, 1.0, is_mote), fade, flick);
  return o;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let d2 = dot(in.local, in.local);
  if (d2 > 1.0) { discard; }
  let core = exp(-d2 * 18.0);
  let glow = exp(-d2 * 4.5) * 0.42;
  let k = in.props.z * in.props.w * (0.45 + 0.55 * pow(in.props.x, 1.5)) * r_glow;
  let is_mote = in.props.y > 0.5;
  let base_col = select(vec3<f32>(2.4, 0.000, 0.004), vec3<f32>(1.6, 0.05, 0.24), is_mote && in.props.x > 0.65);
  let hot_col = select(vec3<f32>(4.2, 0.18, 0.12), vec3<f32>(2.5, 0.38, 0.78), is_mote && in.props.x > 0.65);
  let col = (base_col * glow + hot_col * core) * k;
  let a = clamp((core * 0.9 + glow * 0.45) * k, 0.0, 1.0);
  return vec4<f32>(col, a);
}

// ============================================================
// PASS 4: Living Abyssal Eclipse Eye (Zero-Bloom Obsidian Pupil + Blazing Crimson Corona)
// ============================================================
@fragment
fn fs_eye_pupil(in: QuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let eye = eye_center(t);
  let dp = vec2<f32>((in.uv.x - eye.x) * aspect, in.uv.y - eye.y);
  let r = length(dp);

  let r_eye = 0.042 + sin(t * 1.15) * 0.0016;
  let mask = smoothstep(r_eye + 0.0035, r_eye - 0.0028, r);
  if (mask < 0.005) { discard; }

  let ang = atan2(dp.y, dp.x);
  // Subtle occult vertical slit shadow whisper inside the pure black event horizon.
  let slit = exp(-pow(dp.x / 0.0026, 2.0)) * smoothstep(r_eye * 0.85, r_eye * 0.18, abs(dp.y)) * (0.45 + 0.55 * sin(t * 0.85));
  let col = vec3<f32>(0.0002, 0.0001, 0.0003) + vec3<f32>(0.055, 0.000, 0.000) * slit * 0.55;
  let inner_lip = exp(-pow((r - (r_eye - 0.002)) / 0.003, 2.0)) * 0.10 * (0.85 + 0.15 * sin(ang * 5.0 + t));
  return vec4<f32>((col + vec3<f32>(0.09, 0.0, 0.0) * inner_lip) * mask, mask);
}

@fragment
fn fs_eye_corona(in: QuadOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let eye = eye_center(t);
  let dp = vec2<f32>((in.uv.x - eye.x) * aspect, in.uv.y - eye.y);
  let r = length(dp);
  if (r > 0.42) { discard; }
  let r_fade = smoothstep(0.42, 0.17, r);

  let ang = atan2(dp.y, dp.x);
  let r_eye = 0.042 + sin(t * 1.15) * 0.0016;
  let breathe = 0.94 + 0.06 * sin(t * 2.05 + 0.4);

  // Jagged solar-prominence crimson flames tearing outward from the eclipse lip.
  let p_a = vec2<f32>(cos(ang) * 2.6, sin(ang) * 2.6) + vec2<f32>(r * 16.0 - t * 0.52, t * 0.20);
  let p_b = vec2<f32>(cos(ang) * 7.2 - t * 0.18, sin(ang) * 7.2 + t * 0.14) + vec2<f32>(0.0, r * 26.0);
  let flare_n = bm_fbm4(p_a);
  let teeth_n = ridged_fbm(p_b);
  let wobble = (flare_n - 0.5) * 0.009 + (teeth_n - 0.5) * 0.006;

  let outside = smoothstep(r_eye - 0.0022, r_eye + 0.0028, r);
  let d_lip = r - (r_eye + wobble * 0.32);

  let lip_hot = exp(-pow((r - r_eye) / 0.0024, 2.0)) * (0.88 + 0.55 * teeth_n);
  let flame_ring = exp(-pow(d_lip / (0.0068 + 0.0078 * flare_n), 2.0)) * (0.72 + 0.88 * flare_n);
  let spikes = pow(teeth_n, 1.9) * exp(-max(d_lip, 0.0) / (0.022 + 0.032 * flare_n)) * smoothstep(-0.0015, 0.0035, d_lip);
  let halo = exp(-max(d_lip, 0.0) / 0.048) * outside * 0.54;

  var col = vec3<f32>(0.0);
  col = col + vec3<f32>(0.95, 0.000, 0.000) * halo;
  col = col + vec3<f32>(2.75, 0.000, 0.002) * flame_ring * outside;
  col = col + vec3<f32>(2.05, 0.000, 0.000) * spikes * outside;
  col = col + vec3<f32>(5.90, 0.72, 0.90) * lip_hot * outside;
  col = col * breathe * r_glow;

  // Faint razor horizontal anamorphic glint whisper across the eye.
  let streak = exp(-pow(dp.y / 0.0028, 2.0)) * exp(-pow(dp.x / 0.13, 2.0)) * smoothstep(r_eye, r_eye + 0.010, r) * 0.28;
  col = (col + vec3<f32>(0.90, 0.000, 0.000) * streak * r_glow) * r_fade;

  let alpha = clamp(lip_hot * 0.96 + flame_ring * 0.85 + spikes * 0.68 + halo * 0.52 + streak * 0.35, 0.0, 1.0) * outside * r_fade;
  return vec4<f32>(col, alpha);
}

// ============================================================
// PASS 5: Sharp Angular Obsidian Basalt Cathedral Crags (Ridged-Fractal Silhouettes)
// ============================================================
fn spire_tri(x: f32, cx: f32, hw: f32, tilt: f32, y_est: f32, h: f32) -> f32 {
  let sx = cx + tilt * (0.94 - y_est);
  let u_d = abs(x - sx) / max(hw, 0.002);
  return h * pow(max(0.0, 1.0 - u_d), 1.45);
}

fn fg_height(x: f32) -> f32 {
  let rf_a = ridged_fbm(vec2<f32>(x * 6.8 + 1.4, 2.1));
  let rf_b = ridged_fbm(vec2<f32>(x * 23.0 + 3.7, 5.3));
  let edge_rise = 0.088 * pow(abs(x - 0.50) * 2.0, 2.15);
  let y_base = 0.892 - edge_rise - 0.036 * rf_a - 0.016 * rf_b;

  // Authentic sharp asymmetric jagged basalt needles framing the abyssal chasm floor.
  let s1 = spire_tri(x, 0.06, 0.062, 0.06, y_base, 0.145);
  let s2 = spire_tri(x, 0.21, 0.022, -0.02, y_base, 0.072);
  let s3 = spire_tri(x, 0.36, 0.016, 0.03, y_base, 0.056);
  let s4 = spire_tri(x, 0.44, 0.013, -0.02, y_base, 0.044);
  let s5 = spire_tri(x, 0.61, 0.018, 0.02, y_base, 0.068);
  let s6 = spire_tri(x, 0.74, 0.024, -0.03, y_base, 0.078);
  let s7 = spire_tri(x, 0.90, 0.066, -0.08, y_base, 0.165);
  let spires = max(max(max(s1, s2), max(s3, s4)), max(max(s5, s6), s7));
  return y_base - spires * (0.76 + 0.24 * rf_b);
}

@fragment
fn fs_fg_crags(in: QuadOut) -> @location(0) vec4<f32> {
  if (in.uv.y < 0.62) { discard; }
  let t = u.u0.x;
  let r_glow = clamp(u.u1.x, 0.3, 1.8);
  let x = in.uv.x;
  let y = in.uv.y;

  let ry = fg_height(x);
  let mask = smoothstep(ry - 0.0018, ry + 0.0022, y);
  if (mask < 0.005) { discard; }

  let dx_r = fg_height(x + 0.004) - fg_height(x - 0.004);
  let chasm_dir = sign(0.49 - x);
  let face_glow = clamp(0.32 + 0.68 * (dx_r * chasm_dir * 26.0), 0.08, 1.0);
  let chasm_core = exp(-pow((x - 0.49) / 0.27, 2.0));

  // Fractured dark basalt terrace strata reflecting overhead cold storm & crimson abyss.
  let rock_a = ridged_fbm(vec2<f32>(x * 12.0 + 0.7, y * 19.0 + 2.4));
  let rock_b = bm_fbm4(vec2<f32>(x * 24.0, y * 36.0 + 6.1));
  let terrace = smoothstep(0.58, 0.88, rock_a) * smoothstep(0.86, 0.94, y);
  let fg_shelf = smoothstep(0.925, 0.960, y);

  var col = vec3<f32>(0.0006, 0.0005, 0.0010);
  // Subtle wet obsidian specular catching cool violet storm sky on foreground slabs.
  col = col + vec3<f32>(0.018, 0.020, 0.036) * terrace * (0.40 + 0.60 * rock_b) * (0.55 + 0.45 * fg_shelf);
  // Atmospheric mist haze gently catching ONLY the chasm-facing spire teeth (no continuous neon worm border!).
  let spire_zone = smoothstep(0.905, 0.79, ry);
  let rim = exp(-pow((y - ry) / 0.0032, 2.0)) * chasm_core * face_glow * (0.28 + 0.72 * spire_zone);
  col = col + vec3<f32>(0.78, 0.000, 0.000) * rim * 0.56 * r_glow;

  // Tiny sharp smoldering crimson ash flecks & cracked fissures along the jagged basalt altar shelf.
  let breath = 0.72 + 0.28 * sin(t * 1.6 + x * 13.0);
  let f_cell = vec2<f32>(x * 38.0, y * 44.0);
  let f_id = floor(f_cell);
  let f_uv = fract(f_cell);
  let fh = bm_hash22(f_id + vec2<f32>(2.7, 9.1));
  let f_d = length(f_uv - (0.25 + 0.50 * bm_hash22(f_id + vec2<f32>(7.3, 1.9))));
  let coal_mask = step(0.92, fh.x) * exp(-f_d * f_d * (38.0 + 48.0 * fh.y));
  let shelf_band = smoothstep(0.925, 0.962, y) * smoothstep(1.0, 0.965, y) * smoothstep(0.18, 0.82, rock_a);
  let crack_glow = pow(smoothstep(0.76, 0.96, rock_a), 3.0) * smoothstep(0.935, 0.975, y) * exp(-pow((x - 0.49) / 0.26, 2.0));
  col = col + vec3<f32>(2.60, 0.000, 0.000) * coal_mask * shelf_band * (0.4 + 0.6 * fh.y) * breath * r_glow;
  col = col + vec3<f32>(0.85, 0.000, 0.000) * crack_glow * 0.58 * breath * r_glow;

  return vec4<f32>(col * mask, mask);
}
