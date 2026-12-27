// SPDX-License-Identifier: MIT
// Study 14 — Crimson Crest (Nocturne Reliquary Escutcheon).
// 100% original dark gothic heraldic seal: blackened wrought-iron escutcheon,
// razor-barbed stag-crown, cast-shadowed armored blade-wings, brooding obsidian
// plate with hairline arterial zero-G/B fissures, gothic lancet tracery,
// lunar blood-eclipse heart, and 2-pass crepuscular sanctum atmosphere.
// Zero logos, zero trademarks, zero text.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=crimson_gain, p1=pulse_speed, p2=aura_depth, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var crest_tex: texture_2d<f32>;
@group(0) @binding(2) var u_samp: sampler;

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

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

fn sd_segment(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_diamond(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let q = abs(p);
  return (b.x * q.y + b.y * q.x - b.x * b.y) / max(length(b), 1e-5);
}

fn sd_taper_qbezier(pt: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, w0: f32, w1: f32) -> vec2<f32> {
  let res = bm_sd_qbezier(pt, a, b, c);
  let w = mix(w0, w1, res.y);
  return vec2<f32>(res.x - w, res.y);
}

// Crisp hairline Voronoi fracture distance (returns [0..1] peaking sharply only on razor crack cores).
fn voro_hairline(p: vec2<f32>, phase: f32, width: f32) -> f32 {
  let i = floor(p);
  let f = fract(p);
  var f1 = 8.0;
  var f2 = 8.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<f32>(f32(dx), f32(dy));
      let o = 0.5 + 0.42 * sin(phase + BM_TAU * bm_hash22(i + g));
      let d = length(g + o - f);
      if (d < f1) { f2 = f1; f1 = d; }
      else if (d < f2) { f2 = d; }
    }
  }
  return 1.0 - smoothstep(0.0, width, f2 - f1);
}

// Noble broad-shouldered 15th-century Gothic Heater Escutcheon (exact closed Bezier SDF).
fn sd_escutcheon(q: vec2<f32>) -> f32 {
  let ax = abs(q.x);
  let p = vec2<f32>(ax, q.y);

  let top_a = vec2<f32>(0.0, 0.312);
  let top_b = vec2<f32>(0.125, 0.262);
  let top_c = vec2<f32>(0.268, 0.286);

  let side_a = top_c;
  let side_b = vec2<f32>(0.305, -0.020);
  let side_c = vec2<f32>(0.0, -0.422);

  let d_top = bm_sd_qbezier(p, top_a, top_b, top_c).x;
  let d_side = bm_sd_qbezier(p, side_a, side_b, side_c).x;
  let d_edge = min(d_top, d_side);

  var x_bound = 0.0;
  if (q.y >= -0.422 && q.y <= 0.286) {
    let qa = 0.286 - 2.0 * -0.020 - 0.422;
    let qb = 2.0 * (-0.020 - 0.286);
    let qc = 0.286 - q.y;
    let disc = max(qb * qb - 4.0 * qa * qc, 0.0);
    let s = clamp((-qb - sqrt(disc)) / (2.0 * qa), 0.0, 1.0);
    let inv = 1.0 - s;
    x_bound = inv * inv * 0.268 + 2.0 * inv * s * 0.305;
  }
  let xt = clamp(ax / 0.268, 0.0, 1.0);
  let s_top = clamp(xt * (1.03 - 0.03 * xt), 0.0, 1.0);
  let inv_t = 1.0 - s_top;
  let y_top_bound = inv_t * inv_t * 0.312 + 2.0 * inv_t * s_top * 0.262 + s_top * s_top * 0.286;

  let inside = (q.y >= -0.422) && (q.y <= y_top_bound) && (ax <= x_bound);
  return select(d_edge, -d_edge, inside);
}

// Cohesive sculpted gothic blade-wings anchored flush into the eclipse collar.
fn sd_wing_plate(q: vec2<f32>) -> vec4<f32> {
  // Returns (hull_d, seam_d, layer_idx, span_t)
  let p = vec2<f32>(abs(q.x), q.y - 0.095);

  let bone = sd_taper_qbezier(p, vec2<f32>(0.068, 0.015), vec2<f32>(0.210, 0.165), vec2<f32>(0.398, 0.155), 0.025, 0.0020);
  let f0 = sd_taper_qbezier(p, vec2<f32>(0.072, -0.008), vec2<f32>(0.202, 0.095), vec2<f32>(0.355, 0.068), 0.028, 0.0018);
  let f1 = sd_taper_qbezier(p, vec2<f32>(0.072, -0.030), vec2<f32>(0.180, 0.035), vec2<f32>(0.298, -0.018), 0.025, 0.0017);
  let f2 = sd_taper_qbezier(p, vec2<f32>(0.066, -0.048), vec2<f32>(0.145, -0.018), vec2<f32>(0.232, -0.095), 0.020, 0.0016);

  let hull = smin(smin(bone.x, f0.x, 0.016), smin(f1.x, f2.x, 0.014), 0.014);
  let seam = min(abs(bone.x - 0.004), min(abs(f0.x - 0.0025), abs(f1.x - 0.0025)));

  var layer = 0.0;
  var t_along = bone.y;
  var min_d = bone.x;
  if (f0.x < min_d) { min_d = f0.x; layer = 1.0; t_along = f0.y; }
  if (f1.x < min_d) { min_d = f1.x; layer = 2.0; t_along = f1.y; }
  if (f2.x < min_d) { min_d = f2.x; layer = 3.0; t_along = f2.y; }

  return vec4<f32>(hull, seam, layer, t_along);
}

// Regal stag-horn thorn crown seated flush onto the top shield arch (zero floating brow gap!).
fn sd_crown(q: vec2<f32>) -> vec2<f32> {
  let p = vec2<f32>(abs(q.x), q.y);

  // Brow collar matched tightly to the shield's exact top_a/b/c arch curve!
  let brow = sd_taper_qbezier(p, vec2<f32>(0.0, 0.304), vec2<f32>(0.122, 0.258), vec2<f32>(0.228, 0.280), 0.028, 0.016).x;

  // Commanding central cathedral lancet spire merging cleanly down into the brow.
  let sp_t = clamp((q.y - 0.270) / 0.315, 0.0, 1.0);
  let spire_w = mix(0.038, 0.0010, pow(sp_t, 0.78));
  let spire = max(p.x - spire_w, max(0.270 - q.y, q.y - 0.585));
  let fin_t = clamp((q.y - 0.282) / 0.145, 0.0, 1.0);
  let fin = max(p.x - mix(0.060, 0.017, pow(fin_t, 1.35)), max(0.282 - q.y, q.y - 0.427));

  let h0 = sd_taper_qbezier(p, vec2<f32>(0.048, 0.274), vec2<f32>(0.232, 0.300), vec2<f32>(0.238, 0.506), 0.026, 0.0014);
  let h1 = sd_taper_qbezier(p, vec2<f32>(0.165, 0.276), vec2<f32>(0.258, 0.288), vec2<f32>(0.302, 0.352), 0.016, 0.0014);
  let h2 = sd_taper_qbezier(p, vec2<f32>(0.032, 0.290), vec2<f32>(0.098, 0.382), vec2<f32>(0.118, 0.490), 0.015, 0.0013);
  let barb = sd_taper_qbezier(p, vec2<f32>(0.195, 0.362), vec2<f32>(0.242, 0.390), vec2<f32>(0.272, 0.425), 0.011, 0.0014);

  let joined = smin(brow, min(spire, fin), 0.012);
  let horns = smin(min(h0.x, barb.x), min(h1.x, h2.x), 0.008);
  return vec2<f32>(smin(joined, horns, 0.008), sp_t);
}

// Strict architectural gothic lancet & chevron tracery — every curve terminates cleanly (zero loose stubs!).
fn sd_lancet_tracery(q: vec2<f32>) -> f32 {
  let p = vec2<f32>(abs(q.x), q.y);
  // Outer sweeping gothic pointed lancet converging cleanly onto bottom spine tip (0,-0.352) and tucked beneath wing root.
  let arch_out = bm_sd_qbezier(p, vec2<f32>(0.0, -0.352), vec2<f32>(0.118, -0.215), vec2<f32>(0.148, -0.032)).x - 0.0024;
  // Inner counter-lancet meeting spine at (0,-0.242) and terminating precisely onto arch_out at (0.095,-0.098).
  let arch_in = bm_sd_qbezier(p, vec2<f32>(0.0, -0.242), vec2<f32>(0.058, -0.178), vec2<f32>(0.092, -0.096)).x - 0.0018;
  // Pointed downward chevron ribs connecting spine diamond boss strictly inside the lancet vault.
  let chev_hi = sd_segment(p, vec2<f32>(0.0, -0.086), vec2<f32>(0.068, -0.148)) - 0.0016;
  let chev_lo = sd_segment(p, vec2<f32>(0.0, -0.168), vec2<f32>(0.044, -0.212)) - 0.0015;
  // Sculpted diamond quatrefoil boss centered cleanly on the lower spine at y=-0.127.
  let boss = abs(sd_diamond(p - vec2<f32>(0.0, -0.127), vec2<f32>(0.025, 0.040))) - 0.0018;
  // Upper shoulder collar scroll tucked symmetrically beside brow base.
  let upper_c = bm_sd_qbezier(p, vec2<f32>(0.024, 0.240), vec2<f32>(0.132, 0.226), vec2<f32>(0.184, 0.174)).x - 0.0018;
  return min(min(min(arch_out, arch_in), min(chev_hi, chev_lo)), min(boss, upper_c));
}

// Crisp 8-point sculpted obsidian compass rose recessed behind the eclipse core.
fn sd_rose_star(ec: vec2<f32>) -> f32 {
  let r = length(ec);
  let ang = atan2(ec.y, ec.x);
  let c4 = abs(cos(ang * 2.0));
  let d4 = abs(sin(ang * 2.0));
  let spike_card = 0.168 * pow(max(1.0 - d4 * 2.25, 0.0), 2.1);
  let spike_diag = 0.128 * pow(max(1.0 - c4 * 2.25, 0.0), 2.3);
  return r - max(0.082, max(spike_card, spike_diag));
}

// Sharp bottom inverted-dagger iron pendant & faceted deep blood-ruby teardrop.
fn sd_pendant(q: vec2<f32>) -> vec2<f32> {
  let p = vec2<f32>(abs(q.x), q.y);
  let link = sd_segment(p, vec2<f32>(0.0, -0.418), vec2<f32>(0.0, -0.468)) - 0.0052;
  let ring_top = abs(length(p - vec2<f32>(0.0, -0.448)) - 0.011) - 0.0024;
  let collar = abs(length(p - vec2<f32>(0.0, -0.506)) - 0.024) - 0.0036;
  let tip_t = clamp((-0.528 - q.y) / 0.072, 0.0, 1.0);
  let tip = max(p.x - mix(0.0135, 0.0008, tip_t), max(-0.600 - q.y, q.y + 0.528));
  let ear = sd_taper_qbezier(p, vec2<f32>(0.020, -0.502), vec2<f32>(0.044, -0.492), vec2<f32>(0.056, -0.468), 0.0040, 0.0008).x;
  let ruby = sd_diamond(p - vec2<f32>(0.0, -0.506), vec2<f32>(0.0155, 0.021));
  return vec2<f32>(min(min(min(link, ring_top), collar), min(tip, ear)), ruby);
}

// Unified sculpted relief heightfield for dramatic 3D chiaroscuro normals.
fn eval_height(q: vec2<f32>) -> f32 {
  let d_sh = sd_escutcheon(q);
  var h = 0.0;

  if (d_sh < 0.022) {
    let outer_edge = smoothstep(0.004, -0.022, d_sh);
    let rim_plateau = smoothstep(-0.022, -0.048, d_sh);
    let groove = smoothstep(-0.041, -0.050, d_sh) * (1.0 - smoothstep(-0.052, -0.062, d_sh));
    let keel = clamp(1.0 - abs(q.x) / 0.24, 0.0, 1.0) * 0.32;
    let cross_keel = exp(-pow((q.y - 0.095) / 0.22, 2.0)) * 0.09;
    let hamm = (bm_fbm4(q * 18.0 + vec2<f32>(2.3, -1.7)) - 0.5) * 0.028;
    let plate_h = 0.28 + keel + cross_keel + hamm;
    let rim_h = 0.58 - groove * 0.36;
    h = max(h, outer_edge * mix(rim_h, plate_h, rim_plateau));
  }

  let ec = q - vec2<f32>(0.0, 0.095);
  let er = length(ec);
  if (er < 0.19) {
    let d_rose = sd_rose_star(ec);
    let rose_bevel = smoothstep(0.005, -0.016, d_rose) * 0.24;
    h = max(h, 0.36 + rose_bevel);
    let bezel = smoothstep(0.015, 0.003, abs(er - 0.075)) * 0.44;
    h = max(h, 0.52 + bezel);
    let void_dip = smoothstep(0.054, 0.012, er);
    h = mix(h, 0.14, void_dip);
  }

  // Sharp faceted central sword-spine running seamlessly from tip up into spire base.
  let spine_w = mix(0.003, 0.0155, clamp((q.y + 0.415) / 0.72, 0.0, 1.0));
  if (abs(q.x) < 0.028 && q.y > -0.422 && q.y < 0.585) {
    let sp_mask = smoothstep(0.003, -0.003, abs(q.x) - spine_w);
    let ridge = (1.0 - clamp(abs(q.x) / max(spine_w, 0.003), 0.0, 1.0)) * 0.32;
    let outside_void = smoothstep(0.058, 0.074, er);
    h = max(h, (0.64 + ridge) * sp_mask * outside_void);
  }

  if (abs(q.x) > 0.055 && abs(q.x) < 0.42 && q.y > -0.04 && q.y < 0.30) {
    let wg = sd_wing_plate(q);
    if (wg.x < 0.010) {
      let wf = smoothstep(0.003, -0.006, wg.x) * smoothstep(0.072, 0.082, er);
      let ridge = smoothstep(-0.002, -0.016, wg.x) * 0.24;
      let plate_step = (3.0 - wg.z) * 0.04;
      h = max(h, (0.72 + ridge + plate_step) * wf);
    }
  }

  if (q.y > 0.24 && abs(q.x) < 0.34) {
    let cr = sd_crown(q);
    if (cr.x < 0.010) {
      let cf = smoothstep(0.003, -0.009, cr.x);
      let ridge = smoothstep(-0.002, -0.013, cr.x) * 0.28;
      h = max(h, (0.60 + ridge) * cf);
    }
  }

  if (q.y < -0.40 && abs(q.x) < 0.08) {
    let pd = sd_pendant(q);
    if (pd.x < 0.007) { h = max(h, 0.54 * smoothstep(0.003, -0.005, pd.x)); }
    if (pd.y < 0.005) { h = max(h, 0.78 * smoothstep(0.003, -0.009, pd.y)); }
  }

  return h;
}

// Pass 1: Brooding obsidian-iron reliquary escutcheon with cast relief AO & zero-G/B arterial light.
@fragment
fn fs_crest(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let px = 1.0 / max(min(res.x, res.y), 1.0);
  let gain = clamp(u.u1.x, 0.35, 1.85);
  let speed = clamp(u.u1.y, 0.0, 2.5);

  let p = vec2<f32>(in.uv.x - 0.5, (0.5 - in.uv.y) * aspect);
  let q = p - vec2<f32>(0.0, 0.015);
  let ec = q - vec2<f32>(0.0, 0.095);
  let er = length(ec);
  let eang = atan2(ec.y, ec.x);

  let heart = 0.5 + 0.5 * sin(t * 1.45 * speed);
  let wave = 0.5 + 0.5 * sin(er * 16.0 - t * 2.1 * speed);
  let pulse = 0.80 + 0.26 * heart + 0.14 * wave;

  // Dramatic upper-left raking cathedral key light for rich chiaroscuro weight.
  let lx = -0.68 + sin(t * 0.55 * speed) * 0.40;
  let ly = 0.62 + cos(t * 0.55 * speed) * 0.16;
  let l_key = normalize(vec3<f32>(lx, ly, 0.56));
  let l_rim = normalize(vec3<f32>(0.84, 0.34, 0.26));
  let l_blood = normalize(vec3<f32>(0.0, -0.35, 0.48));
  let v_dir = vec3<f32>(0.0, 0.0, 1.0);

  var col = vec3<f32>(0.0004, 0.0004, 0.0007);
  var emit_a = 0.0;

  // Subtle dark venous underglow behind the escutcheon body.
  let under_glow = exp(-pow(er / 0.31, 2.0)) * (0.032 + 0.012 * heart) * gain;
  col += vec3<f32>(under_glow, 0.0, 0.0);

  // --- LAYER 0: Razor-fine blackened-iron monstrance halo behind crest ---
  let halo_r = er;
  if (halo_r > 0.22 && halo_r < 0.470) {
    let h_aa = px * 1.35;
    let ang_cw = eang + t * 0.042 * speed;
    let ang_ccw = eang - t * 0.062 * speed;

    let ring_in = smoothstep(h_aa + 0.0032, 0.0009, abs(halo_r - 0.308));
    let ring_mid = smoothstep(h_aa + 0.0020, 0.0007, abs(halo_r - 0.348));
    let ring_out = smoothstep(h_aa + 0.0038, 0.0010, abs(halo_r - 0.380));

    let tick_phase = (ang_ccw / BM_TAU + 0.5) * 96.0;
    let tick_w = max(96.0 * px / max(BM_TAU * halo_r, 0.05), 0.03);
    let ticks = bm_aa_box_periodic(tick_phase, tick_w, 0.22) * smoothstep(0.314, 0.320, halo_r) * smoothstep(0.343, 0.338, halo_r);

    let sector = (ang_cw / BM_TAU + 0.5) * 12.0;
    let sec_idx = floor(sector);
    let is_card = step(0.95, abs(cos(sec_idx * (BM_PI / 3.0))));
    let thorn_len = mix(0.415, 0.456, is_card);
    let s_d = abs(fract(sector) - 0.5);
    let t_rad = clamp((halo_r - 0.378) / (thorn_len - 0.378), 0.0, 1.0);
    let thorn_w = mix(0.058, 0.004, pow(t_rad, 0.78));
    let thorns = smoothstep(thorn_w + 0.015, thorn_w * 0.40, s_d) * smoothstep(0.375, 0.382, halo_r) * smoothstep(thorn_len + 0.003, thorn_len - 0.005, halo_r);

    let arch_band = abs(sin(ang_cw * 6.0));
    let arch_curve = smoothstep(0.007, 0.0012, abs(0.348 + arch_band * 0.030 - halo_r)) * smoothstep(0.347, 0.351, halo_r) * smoothstep(0.381, 0.376, halo_r);

    let mid_sec = (ang_cw / BM_TAU + 0.5) * 12.0;
    let stud_ang = (floor(mid_sec) + 0.5) * (BM_TAU / 12.0);
    let stud_c = vec2<f32>(cos(stud_ang), sin(stud_ang)) * 0.365;
    let stud = smoothstep(h_aa + 0.0016, -0.0008, sd_diamond(ec - stud_c, vec2<f32>(0.0072, 0.0072)));

    let iron_halo = clamp(max(max(ring_in, ring_mid), max(ring_out, max(thorns, max(stud, arch_curve * 0.85)))), 0.0, 1.0);
    let h_lit = max(0.0, dot(normalize(ec), l_key.xy));
    let halo_col = mix(vec3<f32>(0.010, 0.010, 0.014), vec3<f32>(0.115, 0.122, 0.145), pow(h_lit, 1.35))
                 + vec3<f32>(0.085, 0.0, 0.0) * (1.0 - h_lit) * gain * 0.45;
    let halo_glow = (smoothstep(0.0045, 0.0, abs(halo_r - 0.306)) * 0.32
                   + thorns * pow(t_rad, 2.8) * 0.65
                   + stud * 0.55) * gain * pulse;

    col = mix(col, halo_col, iron_halo * 0.92);
    col += vec3<f32>(0.22, 0.0, 0.0) * ticks * 0.60 * gain;
    col += vec3<f32>(0.48, 0.0, 0.0) * halo_glow * 0.46;
    emit_a = max(emit_a, clamp(stud * 0.42 + thorns * pow(t_rad, 3.0) * 0.35, 0.0, 1.0));
  }

  let d_sh = sd_escutcheon(q);
  let d_cr = sd_crown(q).x;
  let wg = sd_wing_plate(q);
  let pd = sd_pendant(q);
  let sil_all = min(min(d_sh, d_cr), min(wg.x, min(pd.x, pd.y)));

  // Deep contact shadow dropped onto the wrought-iron halo behind the shield silhouette.
  col *= mix(0.12, 1.0, smoothstep(-0.004, 0.075, sil_all));

  // Tight arterial ruby corona STRICTLY behind shield body d_sh (keeps horn & wing tips razor-sharp!).
  let back_rim = exp(-max(d_sh, 0.0) * 44.0) * step(0.0, d_sh) * (0.24 + 0.10 * heart) * gain;
  col += vec3<f32>(back_rim, 0.0, 0.0);
  emit_a = max(emit_a, clamp(back_rim * 0.32, 0.0, 1.0));

  // --- LAYERS 1..8: Unified 3D sculpted reliquary crest ---
  if (sil_all < 0.012 || er < 0.185) {
    let eps = max(px * 1.1, 0.0013);
    let h_c = eval_height(q);
    let h_x = eval_height(q + vec2<f32>(eps, 0.0));
    let h_y = eval_height(q + vec2<f32>(0.0, eps));
    let n = normalize(vec3<f32>((h_c - h_x) / eps * 0.125, (h_c - h_y) / eps * 0.125, 1.0));

    let n_dot_l = max(dot(n, l_key), 0.0);
    let n_dot_r = max(dot(n, l_rim), 0.0);
    let n_dot_b = max(dot(n, l_blood), 0.0);
    let h_key = normalize(l_key + v_dir);
    let h_rim = normalize(l_rim + v_dir);
    let spec_k = pow(max(dot(n, h_key), 0.0), 62.0);
    let spec_r = pow(max(dot(n, h_rim), 0.0), 46.0);
    let fres = bm_fresnel_schlick(max(dot(n, v_dir), 0.0), vec3<f32>(0.055, 0.058, 0.072)).r;

    let grain = bm_fbm4(q * 24.0 + vec2<f32>(-3.1, 5.4));
    let brush = bm_vnoise(vec2<f32>(q.x * 18.0, q.y * 220.0)) * 0.5 + 0.5;

    let sh_mask = smoothstep(px * 1.15, -px * 0.85, d_sh);
    let cr_mask = smoothstep(px * 1.15, -px * 0.85, d_cr);
    let wg_mask = smoothstep(px * 1.15, -px * 0.85, wg.x) * smoothstep(0.074, 0.082, er);
    let pd_iron_mask = smoothstep(px * 1.15, -px * 0.85, pd.x);
    let pd_ruby_mask = smoothstep(px * 1.15, -px * 0.85, pd.y);
    let solid_mask = clamp(max(max(sh_mask, cr_mask), max(wg_mask, max(pd_iron_mask, pd_ruby_mask))), 0.0, 1.0);

    // 1. Brooding volcanic obsidian plate + forged blackened-iron rim + recessed hairline blood channel.
    let rim_band = smoothstep(-0.044, -0.036, d_sh) * sh_mask;
    let channel_band = smoothstep(-0.042, -0.047, d_sh) * smoothstep(-0.056, -0.050, d_sh) * sh_mask;
    let plate_band = smoothstep(-0.051, -0.062, d_sh) * sh_mask;

    let obsidian_alb = mix(vec3<f32>(0.0022, 0.0020, 0.0034), vec3<f32>(0.0095, 0.0090, 0.0135), grain);
    let iron_alb = mix(vec3<f32>(0.009, 0.010, 0.013), vec3<f32>(0.032, 0.034, 0.042), brush);
    let sh_alb = mix(obsidian_alb, iron_alb, rim_band);

    let outer_edge_line = smoothstep(px * 1.5 + 0.0026, 0.0005, abs(d_sh + 0.005)) * sh_mask;
    let inner_lip_line = smoothstep(px * 1.4 + 0.0020, 0.0005, abs(d_sh + 0.058)) * sh_mask;

    var surf = sh_alb * (0.16 + 1.55 * n_dot_l + 0.34 * n_dot_r)
             + vec3<f32>(0.68, 0.72, 0.84) * spec_k * mix(0.24, 0.88, rim_band)
             + vec3<f32>(0.22, 0.26, 0.36) * spec_r * (0.24 + 0.62 * fres)
             + vec3<f32>(0.14, 0.0, 0.0) * n_dot_b * (0.25 + 0.45 * plate_band) * gain
             + vec3<f32>(0.84, 0.88, 0.98) * (outer_edge_line * (0.06 + 0.92 * n_dot_l) + inner_lip_line * (0.04 + 0.36 * n_dot_l));

    // Whisper-fine engraved dark astrolabe ring etched invisibly into the black obsidian face.
    let etch_r = abs(er - 0.146);
    let etch = smoothstep(0.0018, 0.0004, etch_r) * plate_band * smoothstep(0.085, 0.115, er);
    surf += vec3<f32>(0.055, 0.058, 0.072) * etch * (0.3 + 1.2 * n_dot_l);

    // TRUE hairline volcanic arterial fractures (< 6% coverage, 94% velvety obsidian!).
    let warp = bm_curl2(q * 3.4) * 0.036;
    let crack_lo = voro_hairline((q + warp) * 7.6, 0.42 + t * 0.06 * speed, 0.048);
    let crack_hi = voro_hairline((q - warp * 0.5) * 14.2, 1.9 - t * 0.05 * speed, 0.042);
    let crack_raw = max(pow(crack_lo, 2.2), pow(crack_hi, 2.6) * 0.52);
    let near_heart = exp(-pow(max(er - 0.085, 0.0) / 0.115, 1.9));
    let near_tip = smoothstep(-0.18, -0.38, q.y) * 0.65;
    let crack_zone = plate_band * smoothstep(0.078, 0.105, er) * clamp(near_heart + near_tip, 0.0, 1.0);
    let fissure = crack_raw * crack_zone;

    // Subtle deep arterial zero-G/B channel recessed cleanly between rim & plate.
    let ch_noise = 0.68 + 0.38 * bm_fbm4(q * 20.0 + vec2<f32>(0.0, t * 0.16 * speed));
    let ch_emit = channel_band * ch_noise * pulse * gain;
    let fis_emit = fissure * (0.78 + 0.52 * heart) * gain;
    surf += vec3<f32>(0.36, 0.0, 0.0) * ch_emit + vec3<f32>(0.62, 0.0, 0.0) * pow(max(ch_emit, 0.0), 2.2);
    surf += vec3<f32>(0.42, 0.0, 0.0) * fis_emit + vec3<f32>(0.92, 0.0, 0.0) * pow(max(fis_emit, 0.0), 2.0);

    var surf_emit = clamp(channel_band * 0.65 + fissure * 0.90, 0.0, 1.0);

    // 2. Crisp gothic lancet & chevron tracery inlaid in antique brushed pewter-silver (zero smile!).
    let d_trac = sd_lancet_tracery(q);
    let trac_mask = smoothstep(px * 1.05, -px * 0.65, d_trac) * plate_band * smoothstep(0.090, 0.112, er);
    if (trac_mask > 0.001) {
      let tr_col = vec3<f32>(0.22, 0.23, 0.28) * (0.26 + 1.48 * n_dot_l + 0.62 * n_dot_r)
                 + vec3<f32>(0.98, 1.02, 1.12) * spec_k * 0.95
                 + vec3<f32>(0.24, 0.0, 0.0) * n_dot_b * gain * 0.42;
      surf = mix(surf, tr_col, trac_mask * 0.95);
      surf_emit = max(surf_emit, trac_mask * spec_k * 0.55);
    }

    // 8 sunken dark gunmetal pyramid studs pinned around the outer bevel.
    let rivets = array<vec2<f32>, 8>(
      vec2<f32>(-0.224, 0.250), vec2<f32>(0.224, 0.250),
      vec2<f32>(-0.242, 0.145), vec2<f32>(0.242, 0.145),
      vec2<f32>(-0.198, -0.055), vec2<f32>(0.198, -0.055),
      vec2<f32>(-0.095, -0.262), vec2<f32>(0.095, -0.262)
    );
    for (var i = 0; i < 8; i = i + 1) {
      let rv_p = q - rivets[i];
      let rv_d = sd_diamond(rv_p, vec2<f32>(0.0072, 0.0072));
      let rv_m = smoothstep(px * 1.1, -px * 0.8, rv_d);
      if (rv_m > 0.001) {
        let rv_lit = max(0.0, dot(normalize(vec3<f32>(rv_p * 78.0, 1.0)), l_key));
        let rv_col = mix(vec3<f32>(0.012, 0.013, 0.017), vec3<f32>(0.88, 0.92, 1.02), pow(rv_lit, 2.4));
        surf = mix(surf, rv_col, rv_m);
        surf_emit = max(surf_emit, rv_m * pow(rv_lit, 3.2) * 0.42);
      }
    }

    // 3. Sculpted 8-point obsidian compass rose framing the eclipse void.
    if (er < 0.185) {
      let d_rose = sd_rose_star(ec);
      let rose_m = smoothstep(px * 1.15, -px * 0.85, d_rose) * sh_mask;
      let rose_edge = smoothstep(px * 1.2 + 0.0022, 0.0004, abs(d_rose));
      let rose_col = vec3<f32>(0.006, 0.006, 0.010) * (0.22 + 1.55 * n_dot_l)
                   + vec3<f32>(0.58, 0.0, 0.0) * rose_edge * 0.88 * pulse * gain
                   + vec3<f32>(0.72, 0.76, 0.88) * rose_edge * spec_k * 0.8;
      surf = mix(surf, rose_col, rose_m * 0.92);
      surf_emit = max(surf_emit, rose_edge * 0.55);
    }

    // Cast relief drop shadows onto the obsidian shield beneath wings, crown brow, spine & bezel!
    let wing_ao = smoothstep(-0.002, 0.036, wg.x + 0.008) + (1.0 - smoothstep(0.074, 0.090, er));
    let crown_ao = smoothstep(-0.002, 0.030, d_cr + 0.006);
    let bezel_ao = smoothstep(0.068, 0.115, er);
    surf *= mix(0.28, 1.0, clamp(wing_ao, 0.0, 1.0)) * mix(0.35, 1.0, crown_ao) * mix(0.32, 1.0, bezel_ao);

    // 4. Cohesive blackened-steel blade-wings (steel stays crisp zero-bloom; only recessed seam glows!).
    if (wg_mask > 0.001) {
      let wf_grad = clamp(wg.w, 0.0, 1.0);
      let leading_rim = smoothstep(0.0028, 0.0005, abs(wg.x + 0.002)) * smoothstep(0.0, 0.35, n_dot_l + 0.16);
      let blade_alb = mix(vec3<f32>(0.008, 0.009, 0.012), vec3<f32>(0.050, 0.054, 0.066), wf_grad * 0.55 + brush * 0.45);
      let wing_col = blade_alb * (0.18 + 1.65 * n_dot_l + 0.42 * n_dot_r)
                   + vec3<f32>(0.88, 0.92, 1.04) * spec_k * 1.02
                   + vec3<f32>(0.84, 0.88, 0.98) * leading_rim * 0.58
                   + vec3<f32>(0.32, 0.0, 0.0) * (1.0 - wf_grad) * n_dot_b * gain * 0.80;
      let seam_glow = smoothstep(0.0032, 0.0005, wg.y) * smoothstep(0.58, 0.06, wf_grad) * 0.82 * pulse * gain;
      surf = mix(surf, wing_col + vec3<f32>(0.88, 0.0, 0.0) * seam_glow, wg_mask);
      surf_emit = mix(surf_emit, clamp(seam_glow * 0.95, 0.0, 1.0), wg_mask);
    }

    // 5. Regal thorn-crown & lancet spire seated flush into the top shield arch.
    if (cr_mask > 0.001) {
      let cr_edge = smoothstep(0.0028, 0.0005, abs(d_cr + 0.002)) * smoothstep(0.0, 0.35, n_dot_l + 0.14);
      let crown_alb = mix(vec3<f32>(0.008, 0.009, 0.012), vec3<f32>(0.044, 0.046, 0.056), brush);
      let cr_col = crown_alb * (0.18 + 1.58 * n_dot_l + 0.42 * n_dot_r)
                 + vec3<f32>(0.92, 0.96, 1.08) * spec_k * 0.92
                 + vec3<f32>(0.78, 0.82, 0.94) * cr_edge * 0.52
                 + vec3<f32>(0.10, 0.0, 0.0) * n_dot_b * gain * 0.55;
      surf = mix(surf, cr_col, cr_mask);
      // Keep horn iron crisp & zero-bloom so silhouettes slice cleanly through smoke.
      surf_emit = mix(surf_emit, 0.0, cr_mask);

      let d_jewel = sd_diamond(q - vec2<f32>(0.0, 0.392), vec2<f32>(0.011, 0.022));
      let jw_m = smoothstep(px * 1.0, -px * 0.8, d_jewel);
      if (jw_m > 0.001) {
        let jw_core = smoothstep(0.0, -0.011, d_jewel);
        let jw_glint = pow(max(0.0, 1.0 - length(q - vec2<f32>(-0.003, 0.398)) / 0.0045), 3.4);
        let jw_col = vec3<f32>(0.42, 0.0, 0.0) * gain * pulse
                   + vec3<f32>(2.10, 0.012, 0.0) * jw_core * pulse * gain
                   + vec3<f32>(4.6, 4.5, 4.7) * jw_glint;
        surf = mix(surf, jw_col, jw_m);
        surf_emit = max(surf_emit, jw_m * 0.96);
      }
      let spire_tip = smoothstep(0.055, 0.0, abs(q.y - 0.580)) * cr_mask;
      surf += vec3<f32>(0.48, 0.0, 0.0) * spire_tip * pulse * gain;
      surf_emit = max(surf_emit, spire_tip * 0.45);
    }

    // 6. Slender faceted cathedral sword-spine tapering cleanly beneath crown jewel & bottom tip.
    let sp_top_taper = smoothstep(0.372, 0.285, q.y);
    let spine_w = mix(0.0030, 0.0145, clamp((q.y + 0.415) / 0.72, 0.0, 1.0)) * sp_top_taper;
    let d_spine = abs(q.x) - spine_w;
    let spine_mask = smoothstep(px * 1.05, -px * 0.8, d_spine)
                   * smoothstep(-0.422, -0.416, q.y)
                   * smoothstep(0.374, 0.358, q.y)
                   * smoothstep(0.072, 0.082, er);
    if (spine_mask > 0.001) {
      let left_fac = smoothstep(-0.0012, 0.0012, -q.x);
      let blade_col = mix(vec3<f32>(0.010, 0.011, 0.015), vec3<f32>(0.18, 0.19, 0.24), left_fac * (0.45 + 0.55 * max(0.0, -lx)))
                    + vec3<f32>(0.98, 1.02, 1.15) * spec_k * 0.78;
      let fuller = smoothstep(0.0024, 0.0004, abs(q.x)) * smoothstep(-0.34, -0.26, q.y) * smoothstep(0.28, 0.22, q.y);
      let fuller_col = vec3<f32>(0.42, 0.0, 0.0) * gain * pulse + vec3<f32>(1.45, 0.0, 0.0) * wave * gain;
      surf = mix(surf, mix(blade_col, fuller_col, fuller), spine_mask);
      surf_emit = max(surf_emit, spine_mask * fuller * 0.82);
    }

    // 7. Bottom inverted-dagger iron pendant & faceted blood-ruby teardrop.
    if (pd_iron_mask > 0.001) {
      let pd_lit = 0.20 + 1.65 * n_dot_l;
      let pd_col = vec3<f32>(0.026, 0.028, 0.036) * pd_lit + vec3<f32>(1.05, 1.10, 1.22) * spec_k;
      surf = mix(surf, pd_col, pd_iron_mask);
      surf_emit = mix(surf_emit, 0.0, pd_iron_mask);
    }
    if (pd_ruby_mask > 0.001) {
      let facet_d = 0.5 + 0.5 * sin(atan2(q.y + 0.506, q.x) * 4.0 + 0.45);
      let r_core = smoothstep(0.0, -0.011, pd.y);
      let r_col = vec3<f32>(0.36, 0.0, 0.0) * (0.55 + 0.75 * facet_d) * gain * pulse
                + vec3<f32>(2.10, 0.012, 0.0) * r_core * gain
                + vec3<f32>(4.9, 4.8, 5.0) * pow(max(0.0, 1.0 - length(q - vec2<f32>(-0.004, -0.498)) / 0.0042), 3.6);
      surf = mix(surf, r_col, pd_ruby_mask);
      surf_emit = max(surf_emit, pd_ruby_mask * 0.98);
    }

    // 8. THE HEART: Blackened-Iron 4-Diagonal-Claw Iris + Razor Crimson Eclipse + Abyssal Void!
    if (er < 0.115) {
      let bz_d = abs(er - 0.075) - 0.0085;
      let bz_m = smoothstep(px * 1.15, -px * 0.8, bz_d);
      // 4 crisp diagonal spear prongs (zero clumsy side bars!) + top/bottom cardinal diamond mounts.
      let diag_claw = smoothstep(0.082, 0.014, abs(cos(eang * 2.0))) * smoothstep(0.088, 0.080, er) * smoothstep(0.058, 0.066, er);
      let card_mount = smoothstep(px * 1.1, -px * 0.8, sd_diamond(vec2<f32>(abs(ec.x), abs(ec.y) - 0.076), vec2<f32>(0.011, 0.015)));
      let ring_m = max(bz_m, max(diag_claw, card_mount));
      if (ring_m > 0.001) {
        let bz_lit = max(0.0, dot(normalize(vec3<f32>(ec * 12.0, 1.0)), l_key));
        let bz_col = mix(vec3<f32>(0.010, 0.011, 0.015), vec3<f32>(0.26, 0.28, 0.34), pow(bz_lit, 1.4))
                   + vec3<f32>(1.15, 1.20, 1.35) * spec_k * 0.95;
        surf = mix(surf, bz_col, ring_m);
        surf_emit = mix(surf_emit, 0.0, ring_m);
      }

      // Razor arterial blood-eclipse corona swirling asymmetrically around the occluded horizon!
      let swirl = bm_fbm4(vec2<f32>(cos(eang + t * 0.32 * speed), sin(eang + t * 0.32 * speed)) * 3.0 + vec2<f32>(er * 18.0, t * 0.16 * speed));
      let corona_band = smoothstep(0.044, 0.0475, er) * smoothstep(0.068, 0.049, er);
      let corona_ring = exp(-pow((er - 0.0470) / 0.0044, 2.0));
      let flare_asym = 0.62 + 0.58 * swirl;
      let corona_col = vec3<f32>(0.44, 0.0, 0.0) * corona_band * flare_asym * pulse * gain
                     + vec3<f32>(3.15, 0.025, 0.0) * corona_ring * (0.82 + 0.45 * swirl) * pulse * gain;
      surf += corona_col;
      surf_emit = max(surf_emit, clamp(corona_ring * 1.15 + corona_band * 0.68, 0.0, 1.0));

      // Infinite pitch-black obsidian eclipsed void with whispered off-axis lunar crescent rim!
      let core_m = smoothstep(0.0466, 0.0442, er);
      if (core_m > 0.001) {
        let luna_c = ec - vec2<f32>(0.006, -0.005);
        let luna_rim = exp(-pow((length(luna_c) - 0.044) / 0.0028, 2.0)) * smoothstep(-0.02, 0.04, -ec.x * 0.72 + ec.y * 0.69);
        let iris_col = vec3<f32>(0.0003, 0.0003, 0.0006)
                     + vec3<f32>(0.24, 0.27, 0.35) * luna_rim * 0.85
                     + vec3<f32>(0.85, 0.0, 0.0) * luna_rim * (0.45 + 0.35 * heart) * gain;
        surf = mix(surf, iris_col, core_m);
        surf_emit = mix(surf_emit, clamp(luna_rim * 0.30, 0.0, 1.0), core_m);
      }
    }

    col = mix(col, surf, solid_mask);
    emit_a = mix(emit_a, surf_emit, solid_mask);
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(emit_a, 0.0, 1.0));
}

// Pass 2: Restrained crepuscular arterial rays, gothic incense smoke & razor-fine ember sparks.
@fragment
fn fs_aura(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let gain = clamp(u.u1.x, 0.35, 1.85);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let aura = clamp(u.u1.z, 0.0, 2.0);
  let uv = in.uv;
  let p = vec2<f32>(uv.x - 0.5, (0.5 - uv.y) * aspect);

  let base = textureSampleLevel(crest_tex, u_samp, uv, 0.0);
  var col = base.rgb;
  var bloom_a = base.a;

  let core_uv = vec2<f32>(0.5, 0.5 - 0.110 / aspect);
  let to_core = core_uv - uv;
  let dist_core = length(vec2<f32>(p.x, p.y - 0.110));

  // 12-tap restrained radial crepuscular crimson shafts from the occluded blood-eclipse.
  var rays = 0.0;
  var weight = 1.0;
  let ray_step = to_core * (0.48 / 12.0);
  var suv = uv;
  for (var i = 0; i < 12; i = i + 1) {
    suv = suv + ray_step;
    let s = textureSampleLevel(crest_tex, u_samp, clamp(suv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    rays += s.a * weight;
    weight *= 0.85;
  }
  rays /= 6.8;
  let ray_fall = smoothstep(0.68, 0.06, dist_core) * (1.0 - smoothstep(0.04, 0.008, dist_core));
  col += vec3<f32>(0.16, 0.0, 0.0) * rays * ray_fall * (0.35 + 0.20 * aura) * gain;

  // Wispy cathedral incense smoke curling gently behind crown & shoulders.
  let curl = bm_curl2(p * 2.2 + vec2<f32>(0.0, -t * 0.09 * speed));
  let smoke_n = bm_fbm4(p * 3.8 + curl * 0.28 + vec2<f32>(t * 0.024 * speed, -t * 0.11 * speed));
  let smoke_env = exp(-pow(dist_core / 0.48, 1.45)) * smoothstep(-0.68, 0.08, p.y);
  let smoke_density = smoothstep(0.42, 0.92, smoke_n) * smoke_env * (1.0 - base.a * 0.72);
  col += vec3<f32>(0.038, 0.0, 0.0) * smoke_density * (0.45 + 0.35 * aura) * gain;
  col += vec3<f32>(0.003, 0.0038, 0.0075) * smoke_density * 0.55;

  // Whisper-quiet distant gothic sanctum depth glow.
  let sanctum_r = length(vec2<f32>(p.x * 0.95, (p.y - 0.14) * 0.68));
  let sanctum_wash = exp(-pow(sanctum_r / 0.46, 2.2)) * 0.009;
  col += vec3<f32>(sanctum_wash * 1.4, 0.0, sanctum_wash * 0.30);

  // Sparse razor-fine rising ember sparks.
  var ember_col = vec3<f32>(0.0);
  var ember_a = 0.0;
  for (var layer = 0; layer < 2; layer = layer + 1) {
    let sc = select(17.0, 29.0, layer == 1);
    let vel = select(0.58, 1.05, layer == 1) * speed;
    let gp = p * sc + vec2<f32>(sin(t * 0.4 + f32(layer) * 2.3) * 0.25, -t * vel);
    let gid = floor(gp);
    let gf = fract(gp) - 0.5;
    let h = bm_hash22(gid + vec2<f32>(f32(layer) * 41.0, 7.9));
    if (h.x > 0.80) {
      let off = (h - 0.5) * 0.58 + vec2<f32>(sin(t * (1.2 + h.y) + h.x * 24.0) * 0.12, 0.0);
      let dvec = gf - off;
      let d_e = length(vec2<f32>(dvec.x * 1.65, dvec.y * 0.72));
      let sz = select(0.036, 0.024, layer == 1) * (0.65 + 0.55 * h.y);
      let flicker = 0.5 + 0.5 * sin(t * (3.2 + 2.2 * h.x) + h.y * 19.0);
      let mask_e = exp(-pow(d_e / sz, 2.0)) * flicker;
      let env_e = smoothstep(0.54, 0.14, abs(p.x)) * smoothstep(0.66, -0.52, p.y);
      let ec_tint = mix(vec3<f32>(0.95, 0.0, 0.0), vec3<f32>(2.8, 0.08, 0.0), pow(mask_e, 2.2));
      ember_col += ec_tint * mask_e * env_e * gain * 0.90;
      ember_a = max(ember_a, mask_e * env_e * 0.92);
    }
  }
  col += ember_col;
  bloom_a = max(bloom_a, ember_a);

  let vig = smoothstep(0.95, 0.28, length(vec2<f32>(p.x * 1.15, p.y * 0.85)));
  col *= mix(0.28, 1.0, vig);

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_a, 0.0, 1.0));
}
