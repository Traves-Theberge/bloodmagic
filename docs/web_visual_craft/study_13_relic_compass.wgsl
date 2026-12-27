// SPDX-License-Identifier: MIT
// Study 13 — Relic Compass v4 (3D relief-lit bloodstone copperplate engraving, counter-rotating Vernier rings & baroque filigree).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=solar_glow, p1=spin_speed, p2=engrave_contrast, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, pad
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const TAU: f32 = 6.28318530718;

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

fn hash21(p: vec2<f32>) -> f32 {
  var q = fract(p * vec2<f32>(123.34, 456.21));
  q = q + dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2<f32>(1.0, 0.0)), w.x),
    mix(hash21(i + vec2<f32>(0.0, 1.0)), hash21(i + vec2<f32>(1.0, 1.0)), w.x),
    w.y
  );
}

fn fbm(p: vec2<f32>) -> f32 {
  var s = 0.0;
  var amp = 0.52;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    s = s + amp * vnoise(q);
    q = mat2x2<f32>(1.62, -1.18, 1.18, 1.62) * q;
    amp = amp * 0.49;
  }
  return s;
}

fn rune_stroke(cell: vec2<f32>, seed: f32) -> f32 {
  let h0 = hash21(vec2<f32>(seed * 3.1, 1.7));
  let h1 = hash21(vec2<f32>(seed * 5.7, 8.3));
  let h2 = hash21(vec2<f32>(seed * 9.3, 4.1));
  let x = cell.x - 0.5;
  let y = cell.y - 0.5;
  var d = 1.0;
  if (h0 > 0.22) { d = min(d, abs(x) + step(0.38, abs(y))); }
  if (h1 > 0.35) { d = min(d, abs(y - (h2 - 0.5) * 0.46) + step(0.26, abs(x))); }
  let diag_s = select(-1.0, 1.0, h2 > 0.5);
  if (h0 + h1 > 1.08) { d = min(d, abs(x * diag_s + y * 0.88) + step(0.32, max(abs(x), abs(y)))); }
  return smoothstep(0.046, 0.014, d);
}

fn medallion(p: vec2<f32>, rad: f32, t: f32, spin_dir: f32) -> vec2<f32> {
  let r = length(p);
  if (r > rad * 1.18) { return vec2<f32>(0.0, 0.0); }
  let ang = atan2(p.y, p.x);
  let outer_ring = smoothstep(0.010, 0.0025, abs(r - rad)) + smoothstep(0.007, 0.002, abs(r - rad * 0.80));
  let mid_ring = smoothstep(0.006, 0.0016, abs(r - rad * 0.55));
  let spokes = smoothstep(0.11, 0.014, abs(sin((ang + t * 0.04 * spin_dir) * 8.0))) * step(rad * 0.22, r) * step(r, rad * 0.80);
  let carve = smoothstep(0.38, 0.72, fbm(vec2<f32>(ang * 5.0, r * 54.0))) * step(r, rad * 1.05);
  let cross = smoothstep(0.0055, 0.0015, min(abs(p.x), abs(p.y))) * step(r, rad * 0.78);
  let disc = smoothstep(rad * 1.03, rad * 0.94, r);
  let ink = clamp(outer_ring + mid_ring + spokes * 0.75 + cross + carve * 0.84, 0.0, 1.0);
  return vec2<f32>(disc, ink);
}

fn plate_relief(p: vec2<f32>, uv: vec2<f32>, r: f32, ang: f32, aspect: f32) -> f32 {
  // Heightfield combining copperplate hatching, corner baroque scrolls, and carved bezel rings.
  let hatch = fbm(p * 26.0) * 0.50 + fbm(p * 74.0) * 0.50;
  let scroll_p = vec2<f32>(abs(uv.x - 0.5) - 0.34, (abs(uv.y - 0.5) - 0.40) * aspect);
  let sr = length(scroll_p);
  let sang = atan2(scroll_p.y, scroll_p.x);
  let baroque = pow(abs(sin(sang * 4.0 + sr * 28.0)), 3.0) * smoothstep(0.24, 0.06, sr) * 0.52;
  let bezel_h = smoothstep(0.495, 0.486, r) * smoothstep(0.415, 0.424, r) * (0.5 + 0.5 * sin((r - 0.42) * 180.0));
  let edge_d = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y) * aspect);
  let border_h = smoothstep(0.065, 0.048, edge_d) * smoothstep(0.015, 0.032, edge_d);
  return hatch * 0.45 + baroque + bezel_h * 0.55 + border_h * 0.65;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let glow = clamp(u.u1.x, 0.3, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let eng = clamp(u.u1.z, 0.4, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let uv = in.uv;
  let p = vec2<f32>(uv.x - 0.5, (uv.y - 0.5) * aspect);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Slowly orbiting grazing key-light brings carved metallic bevels & filigree to life!
  let l_dir = normalize(vec3<f32>(0.55 * cos(t * 0.38 * speed + 0.6), -0.62, 0.56));
  let eps = 0.0032;
  let h0 = plate_relief(p, uv, r, ang, aspect);
  let hx = plate_relief(p + vec2<f32>(eps, 0.0), uv + vec2<f32>(eps, 0.0), length(p + vec2<f32>(eps, 0.0)), atan2(p.y, p.x + eps), aspect);
  let hy = plate_relief(p + vec2<f32>(0.0, eps), uv + vec2<f32>(0.0, eps / aspect), length(p + vec2<f32>(0.0, eps)), atan2(p.y + eps, p.x), aspect);
  let n_rel = normalize(vec3<f32>((h0 - hx) * 14.0, (h0 - hy) * 14.0, 1.0));
  let diff = clamp(0.58 + 0.52 * dot(n_rel, l_dir), 0.25, 1.15);
  let bevel_spec = pow(max(dot(n_rel, normalize(l_dir + vec3<f32>(0.0, 0.0, 1.0))), 0.0), 18.0);

  // Pure AgX bloodstone crimson (ZERO G/B eliminates salmon wash completely!).
  let crimson_deep = vec3<f32>(0.16, 0.0, 0.0);
  let crimson_mid  = vec3<f32>(0.36, 0.0, 0.0);
  let crimson_hi   = vec3<f32>(0.52, 0.0, 0.0);
  let ink_dark     = vec3<f32>(0.0018, 0.001, 0.0012);

  let top_arcs = abs(sin(length(p - vec2<f32>(0.0, -0.45)) * 135.0)) * smoothstep(0.45, 0.08, uv.y);
  let ray_etch = abs(sin(ang * 56.0 + fbm(p * 11.0) * 1.9)) * step(0.44, r) * step(uv.y, 0.42);
  let scroll_p = vec2<f32>(abs(uv.x - 0.5) - 0.34, (abs(uv.y - 0.5) - 0.40) * aspect);
  let baroque_ink = smoothstep(0.35, 0.85, abs(sin(atan2(scroll_p.y, scroll_p.x) * 4.0 + length(scroll_p) * 28.0))) * smoothstep(0.24, 0.05, length(scroll_p)) * step(uv.y, 0.30);
  let plate_var = fbm(p * 4.2 + vec2<f32>(1.3, 2.7));
  var col = mix(crimson_deep, crimson_mid, smoothstep(0.28, 0.80, plate_var)) * diff;
  // Subtle metallic grazing bevel glint ONLY on raised copperplate crests.
  col = col + vec3<f32>(0.24, 0.06, 0.012) * bevel_spec * 0.55;

  let corner_vig = smoothstep(0.22, 0.92, length(vec2<f32>((uv.x - 0.5) * 1.4, (uv.y - 0.46) * 0.95)));
  let plate_ink = clamp((1.0 - smoothstep(0.22, 0.68, h0)) * 0.62 + top_arcs * 0.28 + ray_etch * 0.36 + baroque_ink * 0.42 + corner_vig * 0.44, 0.0, 0.95);
  col = mix(col, ink_dark, plate_ink * eng * 0.78);

  // Curved garland chain above compass.
  let garl_y = 0.23 - 0.068 * pow(abs(uv.x - 0.5) / 0.42, 1.5);
  let garl = smoothstep(0.0040, 0.001, abs(uv.y - garl_y)) * step(0.08, uv.x) * step(uv.x, 0.92);
  col = mix(col, ink_dark, garl * 0.96);

  // Bottom crimson solar orb with tiny dark ring+star pip.
  let orb_p = vec2<f32>(uv.x - 0.5, (uv.y - 0.84) * aspect);
  let orb_r = length(orb_p);
  let orb_disc = smoothstep(0.115, 0.105, orb_r);
  let orb_ring = smoothstep(0.004, 0.001, abs(orb_r - 0.032));
  let orb_star = smoothstep(0.009, 0.003, length(orb_p - vec2<f32>(0.0, -0.008)));
  col = mix(col, crimson_hi * glow * (0.85 + 0.15 * sin(t * 1.9 * speed)), orb_disc * 0.90);
  col = mix(col, ink_dark, (orb_ring + orb_star * 0.95) * orb_disc);

  // Deeply carved undulating crimson-gold flame/smoke etchings curling around lower solar orb.
  let flame_zone = smoothstep(0.66, 0.80, uv.y) * smoothstep(0.99, 0.91, uv.y);
  let warp = vec2<f32>(fbm(p * 5.8 + vec2<f32>(t * 0.07 * speed, 0.0)), fbm(p * 5.8 + vec2<f32>(4.1, -t * 0.05 * speed)));
  let swirls = fbm(p * 9.5 + warp * 2.6);
  let curl_etch = pow(abs(sin(swirls * 29.0 + p.x * 12.0)), 1.5) * flame_zone;
  let flame_gold = pow(1.0 - abs(sin(swirls * 29.0 + p.x * 12.0)), 6.0) * flame_zone * (1.0 - orb_disc * 0.6);
  let smoke_shadow = smoothstep(0.24, 0.68, swirls) * flame_zone;
  col = mix(col, ink_dark, clamp(curl_etch * 0.58 + smoke_shadow * 0.68 * (1.0 - orb_disc * 0.85), 0.0, 0.92));
  col = col + vec3<f32>(0.36, 0.09, 0.01) * flame_gold * 0.42;

  // Recessed dark hemisphere silhouette in bottom-left.
  let moon_p = vec2<f32>(uv.x - 0.225, (uv.y - 0.955) * aspect);
  let moon_m = smoothstep(0.112, 0.104, length(moon_p));
  let moon_line = smoothstep(0.003, 0.001, abs(length(moon_p - vec2<f32>(0.06, -0.04)) - 0.12));
  col = mix(col, vec3<f32>(0.003, 0.003, 0.005), moon_m * 0.97);
  col = mix(col, crimson_deep * 0.95, moon_line * moon_m);

  // Outer carved crimson bezel frame with metallic bevel glint.
  let bezel_o = smoothstep(0.495, 0.488, r) * smoothstep(0.415, 0.422, r);
  let bezel_rings = smoothstep(0.0040, 0.001, abs(r - 0.482))
    + smoothstep(0.0040, 0.001, abs(r - 0.456))
    + smoothstep(0.0038, 0.001, abs(r - 0.432))
    + smoothstep(0.0036, 0.001, abs(r - 0.420));
  let bezel_ticks = smoothstep(0.13, 0.014, abs(sin((ang + t * 0.025 * speed) * 40.0))) * smoothstep(0.456, 0.452, r) * smoothstep(0.422, 0.426, r);
  let bezel_carve = smoothstep(0.32, 0.70, fbm(vec2<f32>(ang * 10.0, r * 46.0))) * bezel_o;
  col = mix(col, mix(ink_dark, crimson_hi + vec3<f32>(0.18, 0.05, 0.01) * bevel_spec, clamp(bezel_rings + bezel_ticks * 0.72, 0.0, 1.0)), bezel_o * 0.94);
  col = mix(col, ink_dark, bezel_carve * 0.62);

  // Deep matte charcoal-slate compass basin with counter-rotating Vernier degree rings & crescent phase markers.
  let basin_m = smoothstep(0.423, 0.416, r);
  if (basin_m > 0.001) {
    let brushed = fbm(vec2<f32>(ang * 2.8, r * 52.0));
    let scratches = fbm(p * 38.0 + vec2<f32>(brushed * 2.2, 0.0));
    let slate_val = (0.011 + 0.024 * smoothstep(0.28, 0.78, brushed) + 0.010 * smoothstep(0.55, 0.88, scratches)) * (0.72 + 0.35 * diff);
    var bcol = mix(vec3<f32>(slate_val * 0.85, slate_val * 0.94, slate_val * 1.04), vec3<f32>(0.002, 0.0025, 0.0035), smoothstep(0.42, 0.30, r) * 0.74);

    let r_mid = smoothstep(0.0034, 0.0009, abs(r - 0.398))
      + smoothstep(0.0032, 0.0009, abs(r - 0.270))
      + smoothstep(0.0036, 0.0009, abs(r - 0.232))
      + smoothstep(0.0030, 0.0009, abs(r - 0.165));
    // Counter-rotating Vernier degree rings!
    let tick_cw = smoothstep(0.10, 0.01, abs(sin((ang + t * 0.045 * speed) * 60.0))) * step(0.398, r) * step(r, 0.418);
    let tick_ccw = smoothstep(0.09, 0.01, abs(sin((ang - t * 0.065 * speed) * 36.0))) * step(0.232, r) * step(r, 0.246);
    bcol = mix(bcol, crimson_hi, clamp(r_mid + tick_cw * 0.65 + tick_ccw * 0.52, 0.0, 1.0));

    // 4 crisp crescent phase markers along outer cardinal ring (r=0.335).
    for (var k = 0; k < 4; k = k + 1) {
      let ma = f32(k) * 1.5707963 + 0.785398 + t * 0.03 * speed;
      let mp = p - vec2<f32>(cos(ma), sin(ma)) * 0.335;
      let cres = smoothstep(0.022, 0.018, length(mp)) * smoothstep(0.015, 0.020, length(mp - vec2<f32>(0.008, -0.006)));
      bcol = mix(bcol, crimson_hi * 1.05 + vec3<f32>(0.18, 0.05, 0.01), cres * 0.85);
    }

    // Fine engraved inner rune band.
    if (r > 0.172 && r < 0.226) {
      let seg = ((ang + t * 0.04 * speed) / TAU + 0.5) * 24.0;
      let rs = rune_stroke(vec2<f32>(fract(seg), (r - 0.172) / 0.054), floor(seg) + 13.0);
      bcol = mix(bcol, crimson_hi * 1.12 * glow, rs * 0.94);
    }

    // Delicate etched astronomical rune fragments on outer slate ring.
    if (r > 0.252 && r < 0.388) {
      let seg2 = ((ang - t * 0.02 * speed) / TAU + 0.5) * 20.0;
      let show_r = step(0.68, hash21(vec2<f32>(floor(seg2), floor((r - 0.252) / 0.068))));
      let rs2 = rune_stroke(vec2<f32>(fract(seg2), fract((r - 0.252) / 0.068)), floor(seg2) * 2.3 + 7.0) * show_r;
      bcol = mix(bcol, crimson_mid * 1.25, rs2 * 0.72);
    }

    // Blazing deep-crimson needle solar burst core with etched black internal slits.
    let burst_ang = ang - t * 0.09 * speed;
    let spike_a = pow(abs(cos(burst_ang * 12.0)), 6.0) * 0.072;
    let spike_b = pow(abs(cos(burst_ang * 19.0 + 0.7)), 10.0) * 0.054;
    let spike_c = pow(abs(cos(burst_ang * 7.0 + 1.4)), 4.0) * 0.042;
    let burst_len = 0.076 + spike_a + spike_b + spike_c * (0.9 + 0.1 * sin(t * 2.4 * speed));
    let ray_fill = smoothstep(burst_len, burst_len - 0.010, r) * smoothstep(0.036, 0.050, r);
    let needle = smoothstep(0.18, 0.90, abs(sin(burst_ang * 36.0)));
    bcol = mix(bcol, vec3<f32>(0.002, 0.001, 0.0015), smoothstep(0.165, 0.115, r) * 0.96);
    bcol = mix(bcol, vec3<f32>(0.58, 0.004, 0.002) * glow, ray_fill * (0.35 + 0.65 * needle));

    let core_m = smoothstep(0.055, 0.049, r);
    let core_rim = smoothstep(0.0036, 0.0009, abs(r - 0.052));
    let shade = smoothstep(-0.04, 0.045, p.x * 0.65 - p.y * 0.55);
    bcol = mix(bcol, mix(vec3<f32>(0.04, 0.0, 0.0), vec3<f32>(0.58, 0.008, 0.004) * glow, shade), core_m);
    bcol = mix(bcol, vec3<f32>(0.76, 0.012, 0.006) * glow, core_rim * 0.85);

    let ax_x = abs(p.x);
    let ax_y = abs(p.y);
    let spire_w_v = 0.0015 + 0.070 * pow(max(0.0, 1.0 - ax_y / 0.38), 5.6);
    let spire_w_h = 0.0015 + 0.070 * pow(max(0.0, 1.0 - ax_x / 0.38), 5.6);
    let c_line_v = smoothstep(0.0032, 0.0008, abs(ax_x - spire_w_v)) * step(0.16, ax_y) * step(ax_y, 0.415);
    let c_line_h = smoothstep(0.0032, 0.0008, abs(ax_y - spire_w_h)) * step(0.16, ax_x) * step(ax_x, 0.415);
    let axis_hair = (smoothstep(0.0022, 0.0006, ax_x) * step(ax_y, 0.435)) + (smoothstep(0.0022, 0.0006, ax_y) * step(ax_x, 0.435));
    let diag_hair = smoothstep(0.0020, 0.0006, abs(abs(p.x) - abs(p.y)) * 0.7071) * step(0.16, r) * step(r, 0.34);
    bcol = mix(bcol, crimson_hi * 1.15 * glow + vec3<f32>(0.16, 0.04, 0.0) * bevel_spec, clamp(c_line_v + c_line_h + axis_hair * 0.90 + diag_hair * 0.82, 0.0, 1.0));

    col = mix(col, bcol, basin_m);
  }

  let m_top = medallion(vec2<f32>(uv.x - 0.5, (uv.y - 0.076) * aspect), 0.145, t * speed, 1.0);
  col = mix(col, mix(crimson_mid * diff, ink_dark, m_top.y), m_top.x * 0.97);
  let m_bot_basin = medallion(vec2<f32>(uv.x - 0.5, (uv.y - 0.766) * aspect), 0.072, t * speed, -1.0);
  col = mix(col, mix(crimson_hi * 0.88 * diff, ink_dark, m_bot_basin.y), m_bot_basin.x * 0.97);
  let m_foot = medallion(vec2<f32>(uv.x - 0.5, (uv.y - 0.952) * aspect), 0.088, t * speed, 0.5);
  col = mix(col, mix(crimson_mid * diff, ink_dark, m_foot.y), m_foot.x * 0.97);
  let m_side_r = medallion(vec2<f32>(uv.x - 0.885, (uv.y - 0.295) * aspect), 0.095, t * speed, -0.7);
  col = mix(col, mix(crimson_deep * 1.3 * diff, ink_dark, m_side_r.y), m_side_r.x * 0.95);
  let m_side_l = medallion(vec2<f32>(uv.x - 0.105, (uv.y - 0.715) * aspect), 0.068, t * speed, 0.7);
  col = mix(col, mix(crimson_deep * 1.25 * diff, ink_dark, m_side_l.y), m_side_l.x * 0.95);

  // Outer carved tablet border + corner rosettes.
  let edge_d = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y) * aspect);
  let outer_bezel = smoothstep(0.032, 0.018, edge_d);
  let frame_line = smoothstep(0.0042, 0.001, abs(edge_d - 0.045)) + smoothstep(0.0036, 0.001, abs(edge_d - 0.062));
  col = mix(col, ink_dark, clamp(outer_bezel * (0.82 + 0.16 * fbm(p * 34.0)) + frame_line * 0.92, 0.0, 0.98));

  let cpos = vec2<f32>(abs(uv.x - 0.5) - 0.445, (abs(uv.y - 0.5) - 0.468) * aspect);
  let cm = medallion(cpos, 0.056, t * speed, 0.4);
  col = mix(col, mix(crimson_mid * 0.88 * diff, ink_dark, cm.y), cm.x * 0.94);

  return vec4<f32>(max(col, vec3<f32>(0.0)), 1.0);
}
