// SPDX-License-Identifier: MIT
// Study 01 — Thermal Topographic Bezel (BloodMagic linear-HDR craft).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=thermal_gain, p1=contour_density, p2=glass_sheen, study_id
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

fn fbm4(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.5;
  let rot = mat2x2<f32>(vec2<f32>(0.80, 0.60), vec2<f32>(-0.60, 0.80));
  for (var i = 0; i < 4; i = i + 1) {
    acc = acc + amp * vnoise(p);
    p = rot * p * 2.04 + vec2<f32>(13.7, 29.3);
    amp = amp * 0.5;
  }
  return acc;
}

fn ridged3(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var acc = 0.0;
  var amp = 0.55;
  let rot = mat2x2<f32>(vec2<f32>(0.76, 0.65), vec2<f32>(-0.65, 0.76));
  for (var i = 0; i < 3; i = i + 1) {
    let n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    acc = acc + amp * n * n;
    p = rot * p * 2.13 + vec2<f32>(9.2, 17.6);
    amp = amp * 0.48;
  }
  return acc;
}

fn sd_chamfer_box(p: vec2<f32>, b: vec2<f32>, ch: f32) -> f32 {
  let q = abs(p) - b;
  let d_box = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
  let d_oct = (abs(p.x) + abs(p.y) - (b.x + b.y - ch)) * 0.70710678;
  return max(d_box, d_oct);
}

fn sd_box(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
}

fn sd_hex(p_in: vec2<f32>, r: f32) -> f32 {
  let k = vec3<f32>(-0.8660254, 0.5, 0.57735027);
  var p = abs(p_in);
  p = p - 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p = p - vec2<f32>(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

fn topo_height(p: vec2<f32>, t: f32) -> f32 {
  let drift = vec2<f32>(sin(t * 0.22) * 0.012, cos(t * 0.17) * 0.012);
  let warp1 = vec2<f32>(
    fbm4(p * 6.2 + vec2<f32>(2.1, 5.4) + drift),
    fbm4(p * 6.2 + vec2<f32>(9.3, 1.8) - drift * 0.7)
  ) - vec2<f32>(0.5);
  let pw = p + warp1 * 0.088;

  let cp = pw - vec2<f32>(-0.006, 0.004);
  let cr = length(cp * vec2<f32>(1.06, 1.00));

  // Rugged volcanic landmass without flower-petal harmonics.
  let crag_main = (ridged3(pw * 10.5 + vec2<f32>(4.2, 7.9 + t * 0.012)) - 0.52) * 0.21;
  let crag_fine = (vnoise(pw * 29.0 + vec2<f32>(-3.1, 11.4)) - 0.5) * 0.044;
  let crag_micro = (vnoise(pw * 58.0 + vec2<f32>(8.7, -5.2)) - 0.5) * 0.018;

  // Sharp continuous volcanic caldera wall (avoids clamping plateau so dense rings trace right to rim).
  let shelf = exp(-pow(cr / 0.172, 2.25)) * 0.46;
  let cone = exp(-pow(cr / 0.096, 1.70)) * 0.46;
  let rim = exp(-pow((cr - 0.052) / 0.015, 2.0)) * 0.30;

  // Iconic asymmetric archipelago ridges matching a jagged volcanic bathymetry scan.
  let pen_ul = exp(-pow(length((pw - vec2<f32>(-0.090, -0.155)) * vec2<f32>(1.45, 0.90)) / 0.068, 2.0)) * 0.30;
  let pen_ul_tip = exp(-pow(length((pw - vec2<f32>(-0.115, -0.188)) * vec2<f32>(1.60, 1.05)) / 0.036, 2.0)) * 0.17;
  let pen_w = exp(-pow(length((pw - vec2<f32>(-0.132, 0.012)) * vec2<f32>(1.08, 1.32)) / 0.052, 2.0)) * 0.19;
  let pen_ll = exp(-pow(length((pw - vec2<f32>(-0.070, 0.168)) * vec2<f32>(1.30, 0.92)) / 0.062, 2.0)) * 0.26;
  let pen_lr = exp(-pow(length((pw - vec2<f32>(0.138, 0.096)) * vec2<f32>(0.90, 1.35)) / 0.074, 2.0)) * 0.27;
  let pen_ur = exp(-pow(length((pw - vec2<f32>(0.088, -0.092)) * vec2<f32>(1.15, 1.15)) / 0.048, 2.0)) * 0.16;

  // Carve sharp deep fjords on left-upper and upper-right flanks.
  let bay_nw = exp(-pow(length((pw - vec2<f32>(-0.140, -0.078)) * vec2<f32>(1.3, 1.1)) / 0.048, 2.0)) * 0.19;
  let bay_ne = exp(-pow(length((pw - vec2<f32>(0.148, -0.042)) * vec2<f32>(1.2, 1.2)) / 0.052, 2.0)) * 0.15;
  let bay_se = exp(-pow(length((pw - vec2<f32>(0.048, 0.188)) * vec2<f32>(1.1, 1.2)) / 0.044, 2.0)) * 0.13;

  // Parasitic crimson secondary vent in lower-left inner flank.
  let para_d = length((pw - vec2<f32>(-0.044, 0.098)) * vec2<f32>(1.18, 1.05));
  let para = exp(-pow(para_d / 0.026, 2.0)) * 0.34;

  // Isolated abyssal seamounts reaching into dark upper/lower basin.
  let sm_n = exp(-pow(length((pw - vec2<f32>(-0.052, -0.262)) * vec2<f32>(1.05, 1.25)) / 0.058, 2.0)) * 0.19;
  let sm_ne = exp(-pow(length((pw - vec2<f32>(0.098, -0.180)) * vec2<f32>(1.2, 1.1)) / 0.040, 2.0)) * 0.19;
  let sm_se = exp(-pow(length((pw - vec2<f32>(0.095, 0.218)) * vec2<f32>(1.0, 1.25)) / 0.048, 2.0)) * 0.16;
  let basin = exp(-pow(length(pw * vec2<f32>(0.88, 0.65)) / 0.35, 2.0)) * 0.12;

  let crag_mask = smoothstep(0.44, 0.04, cr);
  let breath = 1.0 + 0.020 * sin(t * 1.5 - cr * 17.0) * smoothstep(0.26, 0.02, cr);
  let h = (basin + shelf + cone + rim + pen_ul + pen_ul_tip + pen_w + pen_ll + pen_lr + pen_ur
           + para + sm_n + sm_ne + sm_se + (crag_main + crag_fine + crag_micro) * crag_mask
           - bay_nw - bay_ne - bay_se) * breath;
  return clamp(h, 0.0, 1.38);
}

// AgX-calibrated HDR ramp: jewel-sharp cyan shore, deep royal violet, pure zero-G/B blood crimson core.
fn thermal_palette(h: f32) -> vec3<f32> {
  let c0 = vec3<f32>(0.004, 0.018, 0.048); // abyss navy bathymetry
  let c1 = vec3<f32>(0.012, 0.068, 0.180); // steel oceanic blue
  let c2 = vec3<f32>(0.020, 0.250, 0.430); // deep marine teal
  let c3 = vec3<f32>(0.040, 0.620, 0.900); // crisp electric cyan shoreline
  let c4 = vec3<f32>(0.060, 0.082, 0.440); // deep royal indigo
  let c5 = vec3<f32>(0.200, 0.000, 0.300); // nocturnal royal violet
  let c6 = vec3<f32>(0.420, 0.000, 0.028); // deep arterial ruby
  let c7 = vec3<f32>(0.540, 0.000, 0.000); // deep blood crimson wall
  let c8 = vec3<f32>(0.720, 0.000, 0.000); // molten pure blood-crimson crest
  var col = mix(c0, c1, smoothstep(0.06, 0.16, h));
  col = mix(col, c2, smoothstep(0.16, 0.23, h));
  col = mix(col, c3, smoothstep(0.23, 0.29, h));
  col = mix(col, c4, smoothstep(0.29, 0.38, h));
  col = mix(col, c5, smoothstep(0.38, 0.50, h));
  col = mix(col, c6, smoothstep(0.50, 0.64, h));
  col = mix(col, c7, smoothstep(0.64, 0.80, h));
  col = mix(col, c8, smoothstep(0.80, 1.12, h));
  return col;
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
  let t_gain = clamp(u.u1.x, 0.3, 1.8);
  let density = clamp(u.u1.y, 0.4, 1.8);
  let sheen_amt = clamp(u.u1.z, 0.0, 1.8);

  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.x / max(res.y, 1.0);
  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let px = 1.0 / max(res.y, 1.0);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  // Sculptural armored CNC chassis SDFs (tight crisp outer chamfer, generous inner glass chamfer).
  let cav_b = vec2<f32>(aspect * 0.418, 0.448);
  let d_cav = sd_chamfer_box(p, cav_b, 0.044);
  let d_gasket = sd_chamfer_box(p, cav_b + vec2<f32>(0.010, 0.009), 0.047);
  let d_lip = sd_chamfer_box(p, cav_b + vec2<f32>(0.022, 0.018), 0.050);
  let d_outer_base = sd_chamfer_box(p, vec2<f32>(aspect * 0.486, 0.491), 0.020);
  let d_notch_r = sd_box(vec2<f32>(abs(p.x) - aspect * 0.493, p.y), vec2<f32>(0.019, 0.168));
  let d_outer = max(d_outer_base, -d_notch_r);
  let d_chassis = sd_chamfer_box(p, vec2<f32>(aspect * 0.497, 0.496), 0.022);

  // Single-pass height evaluation + hardware quad derivatives (3x faster than 3-tap finite diff!).
  let h = topo_height(p, t);
  let dhd_x = dpdx(h) * res.y;
  let dhd_y = dpdy(h) * res.y;
  let levels = 66.0 * density;
  let hv = h * levels;
  let fw_h = max(fwidth(hv), 0.014);
  let major_v = h * (levels * 0.25);
  let fw_m = max(fwidth(major_v), 0.007);
  let fw_cav = max(fwidth(d_cav), px * 0.9);
  let fw_gask = max(fwidth(d_gasket), px * 0.9);
  let fw_lip = max(fwidth(d_lip), px * 0.9);
  let fw_out = max(fwidth(d_outer), px * 0.9);

  // Subtle 3D slope hillshading from screen-space gradient.
  let grad = clamp(vec2<f32>(dhd_x, dhd_y), vec2<f32>(-8.0), vec2<f32>(8.0));
  let norm3 = normalize(vec3<f32>(-grad.x * 0.34, -grad.y * 0.34, 1.0));
  let slope = clamp(length(grad) * 0.22, 0.0, 1.0);
  let hill = 0.66 + 0.42 * clamp(dot(norm3, normalize(vec3<f32>(-0.55, -0.68, 0.50))), -0.6, 1.0);

  // Razor-thin cartographic contour filaments (no blobby halos).
  let iso_fine = 1.0 - smoothstep(0.16, 0.94, abs(fract(hv + 0.5) - 0.5) / fw_h);
  let iso_major = 1.0 - smoothstep(0.26, 1.04, abs(fract(major_v + 0.5) - 0.5) / fw_m);
  let shore_band = exp(-pow((h - 0.268) / 0.017, 2.0));
  let shore_glow = exp(-pow((h - 0.268) / 0.048, 2.0));

  // Deep nocturnal sapphire abyss cavity with subtle organic marine grain.
  let ocean_grad = exp(-r * r * 5.0);
  let abyss_tex = vnoise(p * 14.0 + vec2<f32>(1.3, 4.7));
  var cav_col = vec3<f32>(0.0025, 0.0095, 0.022) * (0.65 + 0.78 * ocean_grad)
              + vec3<f32>(0.003, 0.011, 0.024) * smoothstep(0.05, 0.26, h)
              + vec3<f32>(0.002, 0.005, 0.011) * abyss_tex * smoothstep(0.45, 0.0, r);

  // Keep terrain interior DARK obsidian/blood-maroon so contour filaments pop like laser etchings.
  let pal = thermal_palette(h);
  let outer_mask = smoothstep(0.020, 0.115, h);
  let base_fill = (vec3<f32>(0.004, 0.016, 0.040) * smoothstep(0.04, 0.24, h)
                 + pal * (0.016 * smoothstep(0.20, 0.85, h) + 0.012 * slope)) * hill;
  // Suppress cool navy-blue base under the volcanic flank so crimson stays blood-pure (no pink cast).
  let thermal_core_m = smoothstep(0.42, 0.72, h);
  cav_col = mix(cav_col, vec3<f32>(0.006, 0.0, 0.0), thermal_core_m * 0.78);
  cav_col = cav_col + base_fill * (1.0 - thermal_core_m * 0.65) * t_gain;

  // Deep blood-crimson caldera body (strict zero G/B eliminates salmon/peach wash under AgX).
  let core_p = (p - vec2<f32>(-0.006, 0.004)) * vec2<f32>(1.06, 1.00);
  let core_r = length(core_p);
  let caldera_body = smoothstep(0.48, 0.92, h);
  cav_col = cav_col + vec3<f32>(0.16, 0.0, 0.0) * caldera_body * 0.62 * t_gain;

  // Razor glowing contour filaments weighted smoothly into outer subsea bathymetry.
  let line_luma = (0.34 + 0.66 * smoothstep(0.05, 0.29, h)) * (0.84 + 0.34 * slope);
  let fine_w = mix(0.26, 0.60, smoothstep(0.06, 0.29, h));
  let maj_w = mix(0.32, 0.74, smoothstep(0.08, 0.32, h));
  let filament = (iso_fine * fine_w + iso_major * maj_w) * outer_mask * line_luma;
  cav_col = cav_col + pal * filament * t_gain;

  // Electric cyan bioluminescent shoreline crest (razor-sharp hairline).
  cav_col = cav_col + vec3<f32>(0.025, 0.52, 0.82) * (shore_band * (0.18 + 0.68 * iso_major) + shore_glow * 0.055) * t_gain;

  // Recessed volcanic caldera crater wall & dark smoldering pit (pure obsidian-to-crimson).
  let pit_rim = exp(-pow((core_r - 0.052) / 0.012, 2.0));
  let pit_mask = smoothstep(0.054, 0.028, core_r);
  let pit_contours = 1.0 - smoothstep(0.20, 0.96, abs(fract(core_r * 205.0 + vnoise(p * 34.0) * 0.52) - 0.5) / max(fw_h * 0.55, 0.08));
  let hot_pulse = 0.92 + 0.14 * sin(t * 2.0 - core_r * 24.0);
  let hot_wall = smoothstep(0.72, 1.06, h) * (0.04 + 0.58 * iso_fine + 0.68 * iso_major);
  cav_col = cav_col + vec3<f32>(0.42, 0.0, 0.0) * (hot_wall + pit_rim * (0.06 + 0.48 * iso_fine)) * hot_pulse * t_gain;
  let pit_col = vec3<f32>(0.032, 0.000, 0.000) * smoothstep(0.010, 0.048, core_r)
              + vec3<f32>(0.48, 0.000, 0.0) * pit_contours * smoothstep(0.008, 0.048, core_r) * 0.78 * hot_pulse;
  cav_col = mix(cav_col, pit_col, pit_mask * 0.94);

  // Surgical optical HUD targeting reticles etched under the glass.
  let hud_col = vec3<f32>(0.38, 0.62, 0.74);
  let line_w = max(px * 0.80, 0.00050);
  var hud = 0.0;

  let r_in = 0.158;
  let r_mid = 0.214;
  let r_out = 0.348;
  hud = max(hud, (1.0 - smoothstep(line_w * 0.45, line_w * 1.5, abs(r - r_in))) * 0.30);
  hud = max(hud, (1.0 - smoothstep(line_w * 0.45, line_w * 1.45, abs(r - r_mid))) * 0.38);
  let dash_phase = fract((ang + 3.14159265) / 6.2831853 * 96.0);
  let dash_m = smoothstep(0.40, 0.46, dash_phase) * (1.0 - smoothstep(0.86, 0.92, dash_phase));
  hud = max(hud, (1.0 - smoothstep(line_w * 0.50, line_w * 1.55, abs(r - r_out))) * 0.34 * dash_m);

  // Fine micrometer vernier ticks inside r_mid (72 fine, every 6th longer).
  let tick_n = 72.0;
  let tick_cell = (ang + 3.14159265) / 6.2831853 * tick_n;
  let tick_px = abs(fract(tick_cell + 0.5) - 0.5) * (6.2831853 * r_mid / tick_n);
  let is_maj_t = select(0.0, 1.0, (i32(round(tick_cell)) % 6) == 0);
  let tick_len = mix(0.0040, 0.0078, is_maj_t);
  let tick_r_m = step(r_mid - tick_len, r) * step(r, r_mid);
  hud = max(hud, (1.0 - smoothstep(line_w * 0.38, line_w * 1.15, tick_px)) * tick_r_m * mix(0.28, 0.48, is_maj_t));

  // Faint partial inner azimuth tick arc in upper-right quadrant.
  let arc_in = smoothstep(0.0, 0.06, ang + 1.55) * smoothstep(0.0, 0.06, -0.55 - ang);
  hud = max(hud, (1.0 - smoothstep(line_w * 0.38, line_w * 1.15, tick_px)) * step(0.180, r) * step(r, 0.186) * arc_in * 0.36);

  // Cardinal crosshairs & subtle vertical tip ticks.
  hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.35, abs(p.x))) * smoothstep(0.432, 0.380, abs(p.y)) * 0.34);
  hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.35, abs(p.y))) * smoothstep(0.234, 0.198, abs(p.x)) * 0.30);
  for (var si = -1; si <= 1; si = si + 2) {
    let tip_y = f32(si) * 0.408;
    hud = max(hud, (1.0 - smoothstep(line_w * 0.4, line_w * 1.2, abs(p.y - tip_y))) * smoothstep(0.007, 0.002, abs(p.x)) * 0.42);
  }

  // Faint diagonal rays to corner targeting nodes & bezel pin-dots.
  let diag_d = abs(abs(p.x) * 0.875 - abs(p.y) * 0.484);
  hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.30, diag_d)) * smoothstep(0.20, 0.25, r) * smoothstep(0.462, 0.415, r) * 0.20);

  // Top & bottom nested diamond bezel nodes.
  for (var si = -1; si <= 1; si = si + 2) {
    let dy_c = f32(si) * 0.348;
    let dm = abs(p.x) + abs(p.y - dy_c);
    hud = max(hud, (1.0 - smoothstep(line_w * 0.50, line_w * 1.5, abs(dm - 0.0170))) * 0.62);
    hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.25, abs(dm - 0.0102))) * 0.46);
    hud = max(hud, smoothstep(0.0048, 0.0028, dm) * 0.68);
    if (si < 0) {
      let bd = abs(length(vec2<f32>(p.x, p.y - dy_c)) - 0.036);
      let bm = smoothstep(0.016, 0.022, abs(p.x)) * smoothstep(0.028, 0.012, abs(p.y - dy_c));
      hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.25, bd)) * bm * 0.34);
    }
  }

  // 4 corner optical targeting nodes on outer dashed circle.
  let c_node = vec2<f32>(0.484, 0.875) * r_out;
  for (var cx_s = -1; cx_s <= 1; cx_s = cx_s + 2) {
    for (var cy_s = -1; cy_s <= 1; cy_s = cy_s + 2) {
      let np = p - vec2<f32>(f32(cx_s) * c_node.x, f32(cy_s) * c_node.y);
      let nd = length(np);
      let dash_n = smoothstep(0.35, 0.45, fract(atan2(np.y, np.x) * 1.90986));
      hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.30, abs(nd - 0.0180))) * 0.44 * mix(1.0, dash_n, 0.35));
      hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.30, abs(nd - 0.0106))) * 0.38);
      hud = max(hud, smoothstep(0.0038, 0.0017, nd) * 0.62);
    }
  }

  // 4 outer corner bezel anchor pin-dots.
  let c_pin = vec2<f32>(0.484, 0.875) * 0.446;
  for (var cx_s = -1; cx_s <= 1; cx_s = cx_s + 2) {
    for (var cy_s = -1; cy_s <= 1; cy_s = cy_s + 2) {
      let np = p - vec2<f32>(f32(cx_s) * c_pin.x, f32(cy_s) * c_pin.y);
      let nd = length(np);
      hud = max(hud, (1.0 - smoothstep(line_w * 0.42, line_w * 1.25, abs(nd - 0.0065))) * 0.46);
      hud = max(hud, smoothstep(0.0020, 0.0009, nd) * 0.56);
    }
  }

  // Volumetric radar sweep interacting with shoreline & major ridges.
  let sw_ang = fract(t * 0.14) * 6.2831853 - 3.14159265;
  let d_sw = fract((sw_ang - ang + 9.424778) / 6.2831853);
  let sweep_tail = pow(max(0.0, 1.0 - d_sw * 6.5), 2.9) * smoothstep(r_out, 0.045, r);
  let sweep_lead = exp(-pow(d_sw / 0.0040, 2.0)) * smoothstep(r_out, 0.06, r) * 0.18;
  let sweep_ping = sweep_tail * (0.032 + 0.085 * shore_band + 0.06 * iso_major);
  cav_col = cav_col + hud_col * (hud * 0.62 + sweep_ping + sweep_lead * 0.36);

  // Recessed cavity inner ambient occlusion & subtle directional bezel shadow.
  let edge_ao = smoothstep(0.0, 0.034, -d_cav);
  let dir_shad = smoothstep(0.0, 0.052, -(d_cav + dot(vec2<f32>(0.010, 0.014), normalize(p + vec2<f32>(1e-4)))));
  cav_col = cav_col * (0.48 + 0.52 * edge_ao) * (0.80 + 0.20 * dir_shad);

  // AR-coated diagonal curved-glass Fresnel reflection (p.y < 0 is TOP).
  let diag_cut = (p.x + 0.236) * 0.81 + (p.y + 0.180) * 0.585;
  let primary_sheen = (1.0 - smoothstep(-0.022, 0.020, diag_cut))
                    * smoothstep(0.04, -0.45, p.y)
                    * (0.42 + 0.58 * smoothstep(0.08, -0.22, p.x + p.y * 0.38));
  let broad_veil = smoothstep(0.08, -0.34, p.x * 0.55 + p.y * 0.83 + 0.12) * 0.024;
  let soft_band = exp(-pow((diag_cut + 0.052) / 0.060, 2.0)) * smoothstep(0.05, -0.44, p.y) * 0.026;
  let counter_cut = (p.x - 0.12) * 0.78 + (p.y - 0.35) * 0.62;
  let counter_sheen = smoothstep(-0.05, 0.08, counter_cut) * smoothstep(0.24, 0.45, p.y) * 0.018;
  let glass_rim = exp(-pow((d_cav + 0.0020) / 0.0022, 2.0)) * (0.35 + 0.65 * smoothstep(0.45, -0.45, p.x * 0.6 + p.y * 0.8));
  cav_col = cav_col + vec3<f32>(0.38, 0.52, 0.64) * (primary_sheen * 0.072 + broad_veil * 0.85 + soft_band * 0.82 + counter_sheen) * sheen_amt;
  cav_col = cav_col + vec3<f32>(0.48, 0.66, 0.80) * glass_rim * 0.15 * sheen_amt;

  // === Stealth Anodized Gunmetal-Titanium CNC Chassis ===
  // Silky continuous anisotropic brushed grain (zero blocky pixel artifacts).
  let cap_m = smoothstep(0.38, 0.44, abs(p.y));
  let brush_h = (vnoise(vec2<f32>(p.x * 34.0, p.y * 560.0)) - 0.5) * 0.008;
  let brush_v = (vnoise(vec2<f32>(p.x * 560.0, p.y * 34.0)) - 0.5) * 0.006;
  let brush = mix(brush_v, brush_h, cap_m);

  let metal_top = smoothstep(0.48, -0.46, p.y);
  let metal_hl = exp(-pow(p.x / 0.15, 2.0)) * smoothstep(0.38, 0.49, -p.y);
  let metal_base = vec3<f32>(0.006, 0.008, 0.011) * (0.52 + 0.90 * metal_top)
                 + vec3<f32>(0.020, 0.024, 0.030) * metal_hl
                 + vec3<f32>(brush);

  let cav_m = 1.0 - smoothstep(-fw_cav, fw_cav, d_cav);
  let groove_mask = smoothstep(-fw_cav, fw_cav, d_cav) * (1.0 - smoothstep(-fw_gask, fw_gask, d_gasket));
  let lip_wall = smoothstep(-fw_gask, fw_gask, d_gasket) * (1.0 - smoothstep(-fw_lip, fw_lip, d_lip));
  let side_plate = smoothstep(-fw_lip, fw_lip, d_lip) * (1.0 - smoothstep(-fw_out, fw_out, d_outer));
  let outer_bezel = smoothstep(-fw_out, fw_out, d_outer);

  var frame_col = metal_base * mix(0.55, 1.0, 1.0 - outer_bezel);
  frame_col = mix(frame_col, metal_base * 0.22, groove_mask);
  frame_col = mix(frame_col, metal_base * 1.28 + vec3<f32>(0.008, 0.010, 0.014), lip_wall * 0.72);
  let seam_line = exp(-pow(abs(abs(p.y) - 0.340) / 0.0012, 2.0)) * smoothstep(0.20, 0.25, abs(p.x));
  frame_col = frame_col * (1.0 - seam_line * 0.80);

  // Subtle razor CNC chamfer edge catchlights.
  let spec_dir = clamp((-p.y * 1.45 - p.x * 1.05) * 0.5 + 0.48, 0.14, 1.0);
  let bev_cav = exp(-pow((d_cav - 0.0012) / 0.0016, 2.0));
  let bev_gask = exp(-pow((d_gasket - 0.0005) / 0.0015, 2.0));
  let bev_lip = exp(-pow((d_lip - 0.0008) / 0.0018, 2.0));
  let bev_out = exp(-pow((d_outer - 0.0008) / 0.0020, 2.0));
  let bev_chas = exp(-pow((d_chassis + 0.0016) / 0.0020, 2.0));

  frame_col = frame_col + vec3<f32>(0.11, 0.14, 0.18) * bev_cav * 0.62 * spec_dir;
  frame_col = frame_col + vec3<f32>(0.075, 0.095, 0.12) * bev_gask * 0.38 * spec_dir;
  frame_col = frame_col + vec3<f32>(0.15, 0.18, 0.22) * bev_lip * 0.52 * spec_dir;
  frame_col = frame_col + vec3<f32>(0.10, 0.13, 0.16) * bev_out * 0.46 * spec_dir;
  frame_col = frame_col + vec3<f32>(0.06, 0.08, 0.11) * bev_chas * 0.30 * spec_dir;

  // Live screen bounce glow off the inner anodized chamfer wall.
  let bounce_c = vec3<f32>(0.016, 0.12, 0.20) * exp(-pow(abs(p.y) / 0.22, 2.0));
  let bounce_r = vec3<f32>(0.16, 0.0, 0.0) * exp(-pow(abs(p.y) / 0.10, 2.0));
  frame_col = frame_col + (bounce_c + bounce_r) * exp(-pow(max(d_cav, 0.0) / 0.018, 2.0)) * 0.32;

  // Diagonal 6-slot cooling louvers on upper left & right side armor rails.
  let lv_x = abs(p.x) - (aspect * 0.466);
  let lv_in_x = smoothstep(0.0065, 0.0044, abs(lv_x));
  let lv_in_y = smoothstep(0.278, 0.284, -p.y) * smoothstep(0.376, 0.370, -p.y);
  let lv_coord = (-p.y - 0.280) * 62.0 + lv_x * 165.0;
  let lv_slot = 1.0 - smoothstep(0.22, 0.32, abs(fract(lv_coord) - 0.5));
  let louver_mask = lv_in_x * lv_in_y * lv_slot * side_plate;
  frame_col = frame_col * (1.0 - louver_mask * 0.88) + vec3<f32>(0.032, 0.040, 0.052) * lv_in_x * lv_in_y * (1.0 - lv_slot) * 0.22;

  // Recessed dark titanium hex socket fasteners seated in the 4 outer corner shoulders.
  for (var fx = -1; fx <= 1; fx = fx + 2) {
    for (var fy = -1; fy <= 1; fy = fy + 2) {
      let sp = p - vec2<f32>(f32(fx) * (aspect * 0.456), f32(fy) * 0.454);
      let dh = sd_hex(sp, 0.0036);
      let dr = length(sp);
      let pocket = 1.0 - smoothstep(0.0052, 0.0062, dr);
      let hex_in = 1.0 - smoothstep(-0.0005, 0.0005, dh);
      let hex_rim = exp(-pow(abs(dr - 0.0060) / 0.0009, 2.0));
      frame_col = mix(frame_col, vec3<f32>(0.003, 0.004, 0.005), pocket * 0.80);
      frame_col = frame_col * (1.0 - hex_in * 0.72) + vec3<f32>(0.085, 0.105, 0.13) * hex_rim * 0.36;
    }
  }

  // Deep recessed cyan side optical status LEDs (slim jewel slit).
  let led_pulse = 0.84 + 0.16 * sin(t * 2.4);
  let led_core = exp(-pow(abs(p.y) / 0.013, 3.0)) * exp(-pow((abs(p.x) - (cav_b.x + 0.008)) / 0.0012, 2.0));
  let led_halo = exp(-pow(abs(p.y) / 0.024, 2.0)) * exp(-pow((abs(p.x) - (cav_b.x + 0.008)) / 0.0045, 2.0));
  frame_col = frame_col + vec3<f32>(0.07, 0.56, 0.92) * (led_core * 0.72 + led_halo * 0.14) * led_pulse;

  let chassis_m = 1.0 - smoothstep(-px * 1.2, px * 1.2, d_chassis);
  let frame_final = mix(vec3<f32>(0.002, 0.003, 0.005), frame_col, chassis_m);

  let col = mix(frame_final, cav_col, cav_m);
  return vec4<f32>(col, 1.0);
}
