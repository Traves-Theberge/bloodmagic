// SPDX-License-Identifier: MIT
// Study 13 — Relic Compass (Standalone Obsidian-Bronze Reliquary Astrolabe)
// Card-free heroic compass suspended in glass-pure obsidian void: fluted winding crown & bail,
// stepped milled bezel, 24 calligraphic occult glyphs, AA Vernier rings, NNW living needle, faceted ruby.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=solar_glow, p1=spin_speed, p2=engrave_contrast, study_id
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

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_round_box(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_diamond(p_in: vec2<f32>, b: vec2<f32>) -> f32 {
  let p = abs(p_in);
  let q = p - b;
  let ba = vec2<f32>(-b.x, b.y);
  let h = clamp(dot(vec2<f32>(p.x, q.y), ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  let d = length(vec2<f32>(p.x, q.y) - ba * h);
  let s = sign(p.x * b.y + p.y * b.x - b.x * b.y);
  return d * s;
}

fn aa_fill(d: f32, px: f32) -> f32 {
  return 1.0 - smoothstep(-px * 0.72, px * 0.72, d);
}

fn aa_stroke(d: f32, half_w: f32, px: f32) -> f32 {
  return 1.0 - smoothstep(half_w - px * 0.68, half_w + px * 0.68, abs(d));
}

// AgX-safe arterial crimson ramp (zero G/B prevents coral/salmon wash under AgX Punchy).
fn blood_col(v: f32) -> vec3<f32> {
  return vec3<f32>(max(v, 0.0), 0.0, 0.0);
}

// 24 distinct razor-carved alchemical / occult glyphs in local cell [0, 1]^2.
fn alch_glyph(cell_uv: vec2<f32>, id_raw: f32, px_local: f32) -> f32 {
  let q = cell_uv - vec2<f32>(0.5, 0.5);
  let id = u32(id_raw) % 24u;
  var d = 10.0;
  let aq = vec2<f32>(abs(q.x), q.y);
  let sw = 0.041;

  switch id {
    case 0u: {
      d = min(d, abs(sd_seg(aq, vec2<f32>(0.0, -0.34), vec2<f32>(0.29, 0.24))));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, 0.24), vec2<f32>(0.29, 0.24)));
      d = min(d, abs(length(q - vec2<f32>(0.0, 0.05)) - 0.045));
    }
    case 1u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.34), vec2<f32>(0.29, -0.24)));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, -0.24), vec2<f32>(0.29, -0.24)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, -0.02), vec2<f32>(0.21, -0.02)));
    }
    case 2u: {
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.06)) - 0.15));
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.33)) - 0.14) + step(-0.21, q.y) * 0.5);
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.09), vec2<f32>(0.0, 0.36)));
      d = min(d, sd_seg(q, vec2<f32>(-0.14, 0.24), vec2<f32>(0.14, 0.24)));
    }
    case 3u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.04), vec2<f32>(0.25, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(-0.25, 0.34), vec2<f32>(0.25, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, 0.05)));
      d = min(d, sd_seg(q, vec2<f32>(-0.18, -0.18), vec2<f32>(0.18, -0.18)));
    }
    case 4u: {
      d = min(d, abs(length(q) - 0.24));
      d = min(d, sd_seg(q, vec2<f32>(-0.24, 0.0), vec2<f32>(0.24, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.24), vec2<f32>(0.0, 0.24)));
    }
    case 5u: {
      d = min(d, abs(length(q) - 0.23));
      d = min(d, length(q) - 0.032);
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, -0.28)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.28), vec2<f32>(0.0, 0.36)));
    }
    case 6u: {
      let c1 = length(q - vec2<f32>(-0.04, 0.0)) - 0.25;
      let c2 = length(q - vec2<f32>(0.11, -0.02)) - 0.20;
      d = min(d, abs(max(c1, -c2)));
      d = min(d, length(q - vec2<f32>(0.16, 0.0)) - 0.032);
    }
    case 7u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.34), vec2<f32>(0.23, -0.08)));
      d = min(d, sd_seg(aq, vec2<f32>(0.23, -0.08), vec2<f32>(0.0, 0.16)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.16), vec2<f32>(0.23, 0.36)));
    }
    case 8u: {
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.35), vec2<f32>(0.0, 0.35)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.04), vec2<f32>(0.25, -0.31)));
      d = min(d, sd_seg(q, vec2<f32>(-0.14, 0.34), vec2<f32>(0.14, 0.34)));
    }
    case 9u: {
      d = min(d, sd_seg(q, vec2<f32>(-0.10, -0.35), vec2<f32>(-0.10, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.25, -0.18), vec2<f32>(0.08, -0.18)));
      d = min(d, abs(length(q - vec2<f32>(0.06, 0.14)) - 0.15) + step(q.x, -0.06) * 0.5);
    }
    case 10u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.32), vec2<f32>(0.27, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.27, 0.26), vec2<f32>(0.27, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, -0.02), vec2<f32>(0.23, -0.02)));
    }
    case 11u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.23, -0.30), vec2<f32>(0.23, 0.30)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, -0.30), vec2<f32>(0.23, 0.30)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, 0.30), vec2<f32>(0.23, -0.30)));
    }
    case 12u: {
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.12)) - 0.17));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.05), vec2<f32>(0.0, 0.36)));
      d = min(d, sd_seg(q, vec2<f32>(-0.17, 0.22), vec2<f32>(0.17, 0.22)));
    }
    case 13u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.25), vec2<f32>(0.25, 0.02)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.25, 0.28)));
      d = min(d, length(q - vec2<f32>(0.0, -0.33)) - 0.032);
    }
    case 14u: {
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.08), vec2<f32>(0.0, 0.34)));
      d = min(d, abs(length(vec2<f32>(aq.x - 0.13, q.y + 0.14)) - 0.13) + step(0.06, q.y + 0.14) * 0.4);
    }
    case 15u: {
      d = min(d, abs(sd_diamond(q, vec2<f32>(0.27, 0.19))));
      d = min(d, abs(length(q) - 0.075));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, 0.36)) + step(abs(q.y), 0.18) * 0.4);
    }
    case 16u: {
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.35), vec2<f32>(0.0, 0.35)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.35), vec2<f32>(0.23, -0.10)));
      d = min(d, sd_seg(q, vec2<f32>(-0.17, 0.12), vec2<f32>(0.17, 0.12)));
    }
    case 17u: {
      d = min(d, sd_seg(q, vec2<f32>(-0.23, 0.0), vec2<f32>(0.23, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.31), vec2<f32>(0.0, 0.31)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.17), vec2<f32>(0.17, 0.0)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.17), vec2<f32>(0.17, 0.0)));
    }
    case 18u: {
      d = min(d, abs(length(q - vec2<f32>(-0.06, 0.08)) - 0.16));
      d = min(d, sd_seg(q, vec2<f32>(0.05, -0.04), vec2<f32>(0.25, -0.25)));
      d = min(d, sd_seg(q, vec2<f32>(0.12, -0.25), vec2<f32>(0.25, -0.25)));
      d = min(d, sd_seg(q, vec2<f32>(0.25, -0.25), vec2<f32>(0.25, -0.12)));
    }
    case 19u: {
      d = min(d, sd_seg(q, vec2<f32>(-0.15, -0.34), vec2<f32>(-0.15, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(-0.15, -0.34), vec2<f32>(0.18, -0.17)));
      d = min(d, sd_seg(q, vec2<f32>(0.18, -0.17), vec2<f32>(-0.15, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(-0.15, 0.0), vec2<f32>(0.19, 0.17)));
      d = min(d, sd_seg(q, vec2<f32>(0.19, 0.17), vec2<f32>(-0.15, 0.34)));
    }
    case 20u: {
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.19), vec2<f32>(0.0, 0.34)));
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.26)) - 0.10));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.18), vec2<f32>(0.19, 0.18)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.32), vec2<f32>(0.13, 0.32)));
    }
    case 21u: {
      let v1 = abs(length(q - vec2<f32>(0.19, 0.0)) - 0.33);
      let v2 = abs(length(q - vec2<f32>(-0.19, 0.0)) - 0.33);
      d = min(d, max(v1, step(0.02, q.x) * 0.5));
      d = min(d, max(v2, step(q.x, -0.02) * 0.5));
      d = min(d, length(q) - 0.036);
    }
    case 22u: {
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.23, -0.31)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.23, 0.31)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, 0.0), vec2<f32>(0.21, 0.0)));
    }
    default: {
      d = min(d, abs(length(q) - 0.20));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, -0.29), vec2<f32>(0.29, 0.29)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, 0.21), vec2<f32>(0.21, -0.21)));
    }
  }
  return 1.0 - smoothstep(sw - px_local, sw + px_local, d);
}

// Ornate gothic lancet shield clasp anchoring the crown stem & south finial.
fn gothic_clasp(q: vec2<f32>, sc: f32, px: f32) -> vec4<f32> {
  let lp = q / sc;
  let ax = abs(lp.x);
  let w_prof = 0.54 * smoothstep(1.12, 0.08, abs(lp.y)) * (0.74 + 0.26 * cos(lp.y * 1.45));
  let d_sh = max(ax - w_prof, abs(lp.y) - 0.95);
  let m = aa_fill(d_sh * sc, px);
  let rim = aa_stroke(d_sh * sc, 0.0020, px) * m;
  let rib = aa_stroke(q.x, 0.0012, px) * m * step(0.18, abs(lp.y));
  let side_lit = smoothstep(-0.18, 0.18, -lp.x) * 0.65 + smoothstep(0.6, -0.5, lp.y) * 0.35;
  let ruby = aa_fill((length(lp * vec2<f32>(1.25, 0.82)) - 0.22) * sc, px);
  return vec4<f32>(m, side_lit, clamp(rim + rib * 0.7, 0.0, 1.0), ruby);
}

// Crisp gothic filigree crown arches springing directly off the main bezel top/bottom.
fn filigree_shoulder(cp: vec2<f32>, sign_y: f32, px: f32) -> vec2<f32> {
  let q = vec2<f32>(abs(cp.x), cp.y * sign_y);
  let r = length(q);
  let a_x = clamp((q.x - 0.055) / 0.255, 0.0, 1.0);
  let arch_r = 0.480 + 0.074 * pow(1.0 - a_x, 1.55) * smoothstep(0.0, 0.22, a_x);
  let d_arch = abs(r - arch_r);
  let env = smoothstep(0.048, 0.068, q.x) * step(q.x, 0.315) * step(0.32, q.y);
  let main_w = 0.0105 * (1.0 - 0.56 * a_x);
  let arch_fill = aa_fill(d_arch - main_w, px) * env;
  let arch_trim = aa_stroke(d_arch - main_w, 0.0014, px) * env;
  let vp = q - vec2<f32>(0.212, 0.468);
  let vr = length(vp);
  let va = atan2(vp.y, vp.x);
  let sp = abs(vr - (0.010 + (va + BM_PI) * 0.0050));
  let vol = aa_stroke(sp, 0.0024, px) * smoothstep(0.050, 0.028, vr) * smoothstep(0.425, 0.465, q.y);
  let l2 = aa_stroke(length(q - vec2<f32>(0.118, 0.502)) - 0.024, 0.0019, px) * smoothstep(0.468, 0.492, q.y) * smoothstep(0.058, 0.078, q.x);
  let iron = clamp(arch_fill + vol * 0.82 + l2 * 0.72, 0.0, 1.0);
  let trim = clamp(arch_trim + vol * 0.92 + l2 * 0.85, 0.0, 1.0);
  return vec2<f32>(iron, trim);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let glow_p = clamp(u.u1.x, 0.35, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let uv = in.uv;
  let p = vec2<f32>(uv.x - 0.5, (uv.y - 0.5) * aspect);

  // Heroic standalone compass coordinate space (generous obsidian margin + crown & pendant headroom).
  let comp_scale = 0.768;
  let comp_center = vec2<f32>(0.0, 0.030);
  let cp = (p - comp_center) / comp_scale;
  let px = (1.0 / max(res.x, 1.0)) / comp_scale;
  let r = length(cp);
  let ang = atan2(cp.y, cp.x);

  // Living grazing softbox sweeping gently across wrought-iron bevels, crown & ruby dome.
  let l_az = -0.92 + 0.34 * sin(t * 0.68 * speed);
  let l_dir = normalize(vec3<f32>(cos(l_az) * 0.72, sin(l_az) * 0.68, 0.66));
  let h_vec = normalize(l_dir + vec3<f32>(0.0, 0.0, 1.0));

  // AgX Punchy palette: pure obsidian void + tarnished obsidian-bronze + strict zero-G/B bloodstone.
  let obsidian_void = vec3<f32>(0.0003, 0.0003, 0.0005);
  let iron_dark     = vec3<f32>(0.0022, 0.0020, 0.0026);
  let iron_mid      = vec3<f32>(0.012, 0.010, 0.012);
  let bronze_dim    = vec3<f32>(0.036, 0.016, 0.008);
  let bronze_lit    = vec3<f32>(0.115, 0.050, 0.022);
  let pewter_dim    = vec3<f32>(0.145, 0.135, 0.15);
  let silver_edge   = vec3<f32>(0.70, 0.64, 0.60);
  let glint_white   = vec3<f32>(5.2, 4.9, 4.6);

  // Glass-pure obsidian void + tight whisper-quiet arterial rim halo kissing ONLY the bezel edge.
  var col = obsidian_void;
  let rim_aura = exp(-pow(max(r - 0.455, 0.0), 2.0) * 32.0) * smoothstep(0.84, 0.48, r);
  col = col + blood_col(0.048 * rim_aura * glow_p * (0.90 + 0.10 * sin(t * 1.1 * speed)));
  var bloom_m = 0.0;

  // =========================================================================
  // 1. POCKET-WATCH CROWN STEM, FLUTED KNOB & OVAL PENDANT BAIL (12 o'clock)
  // =========================================================================
  if (cp.y < -0.44 && abs(cp.x) < 0.19) {
    // Oval pendant bail ring arching around winding knob.
    let bp = vec2<f32>(cp.x * 0.88, (cp.y + 0.562) * 1.18);
    let bail_d = length(bp) - 0.088;
    let bail_m = aa_stroke(bail_d, 0.0115, px) * smoothstep(-0.46, -0.50, cp.y);
    if (bail_m > 0.001) {
      let bn_xy = normalize(bp);
      let bz = clamp((abs(bail_d) / 0.0115), 0.0, 1.0);
      let b_n = normalize(vec3<f32>(bn_xy * sign(bail_d) * bz, sqrt(max(0.05, 1.0 - bz * bz))));
      let b_lit = clamp(0.16 + 0.90 * max(dot(b_n, l_dir), 0.0), 0.06, 1.2);
      let b_sp = pow(max(dot(b_n, h_vec), 0.0), 44.0);
      let bail_col = mix(iron_dark, iron_mid * 1.6 + bronze_dim * 1.35, b_lit) + silver_edge * b_sp * 0.85;
      col = mix(col, bail_col, bail_m);
    }

    // Tapered stem collar rising from bezel top into fluted crown.
    let stem_d = sd_round_box(cp - vec2<f32>(0.0, -0.508), vec2<f32>(0.025, 0.042), 0.005);
    let stem_m = aa_fill(stem_d, px);
    if (stem_m > 0.001) {
      let sx = cp.x / 0.025;
      let sn = normalize(vec3<f32>(sx * 0.85, -0.15, sqrt(max(0.1, 1.0 - sx * sx * 0.72))));
      let sl = clamp(0.16 + 0.88 * max(dot(sn, l_dir), 0.0), 0.06, 1.2);
      let ssp = pow(max(dot(sn, h_vec), 0.0), 38.0);
      let stem_c = mix(iron_dark, iron_mid * 1.5 + bronze_dim * 1.25, sl) + silver_edge * ssp * 0.8;
      let collar_line = aa_stroke(cp.y + 0.525, 0.0018, px) + aa_stroke(cp.y + 0.495, 0.0018, px);
      col = mix(col, mix(stem_c, bronze_lit * 1.4, clamp(collar_line, 0.0, 1.0)), stem_m);
    }

    // Fluted antique-bronze winding crown knob.
    let kp = cp - vec2<f32>(0.0, -0.556);
    let knob_d = sd_round_box(kp, vec2<f32>(0.048, 0.022), 0.008);
    let knob_m = aa_fill(knob_d, px);
    if (knob_m > 0.001) {
      let kx = clamp(kp.x / 0.048, -1.0, 1.0);
      let flutes = bm_aa_box_periodic((kp.x + 0.05) * 145.0, px * 145.0 * 1.15, 0.46);
      let kn = normalize(vec3<f32>(kx * 0.78, kp.y / 0.022 * 0.45, sqrt(max(0.1, 1.0 - kx * kx * 0.62))));
      let kl = clamp(0.16 + 0.88 * max(dot(kn, l_dir), 0.0), 0.06, 1.2);
      let ksp = pow(max(dot(kn, h_vec), 0.0), 42.0);
      var kc = mix(iron_dark, iron_mid * 1.5 + bronze_lit * 0.88, kl * (0.45 + 0.55 * flutes)) + silver_edge * ksp * 0.85;
      kc = mix(kc, obsidian_void, (1.0 - flutes) * 0.48);
      col = mix(col, kc, knob_m);
    }
    // Recessed ruby jewel bezel-set into the fluted crown cap.
    let cap_d = length(kp - vec2<f32>(0.0, -0.012));
    let bezel_col_m = aa_fill(cap_d - 0.013, px);
    let finial_gem = aa_fill(cap_d - 0.0088, px);
    col = mix(col, bronze_lit * 1.25 + iron_mid, bezel_col_m);
    col = mix(col, blood_col(1.08 * glow_p) + glint_white * smoothstep(0.0032, 0.0006, length(kp - vec2<f32>(-0.0022, -0.014))) * 0.65, finial_gem);
    bloom_m = max(bloom_m, finial_gem * 0.78);
  }

  // =========================================================================
  // 2. FILIGREE SHOULDER ARCHES (springing directly off bezel north/south)
  // =========================================================================
  if (r > 0.44 && r < 0.60) {
    let fs_t = filigree_shoulder(cp, -1.0, px);
    let fs_b = filigree_shoulder(cp, 1.0, px);
    let fs_i = max(fs_t.x, fs_b.x * 0.88);
    let fs_r = max(fs_t.y, fs_b.y * 0.88);
    if (fs_i > 0.001 || fs_r > 0.001) {
      col = mix(col, iron_dark + bronze_dim * 0.42, fs_i * 0.96);
      col = mix(col, mix(bronze_lit * 1.38, silver_edge * 0.60, 0.35), fs_r * 0.90);
    }
  }

  // =========================================================================
  // 3. ATTACHED NE LUNAR & SW ESCAPEMENT LUGS (rendered under bezel collar)
  // =========================================================================
  let lug_r = vec2<f32>(0.365, -0.355);
  let strut_r = sd_seg(cp, normalize(lug_r) * 0.455, lug_r);
  col = mix(col, iron_mid * 1.2 + bronze_dim * 0.95, aa_fill(strut_r - 0.015, px) * step(r, 0.52));

  let lug_l = vec2<f32>(-0.368, 0.362);
  let strut_l = sd_seg(cp, normalize(lug_l) * 0.455, lug_l);
  col = mix(col, iron_mid * 1.2 + bronze_dim * 0.95, aa_fill(strut_l - 0.015, px) * step(r, 0.52));

  // =========================================================================
  // 4. OUTER STEPPED OBSIDIAN-BRONZE BEZEL & RECESSED BASIN
  // =========================================================================
  let bezel_outer = 0.478;
  let bezel_inner = 0.402;
  let bez_m = aa_fill(r - bezel_outer, px * 1.35);

  if (bez_m > 0.001) {
    let teeth_aa = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 48.0, px * 48.0 / (BM_TAU * max(r, 0.2)) * 1.22, 0.50);
    let r_tooth = smoothstep(0.478, 0.474, r) * smoothstep(0.456, 0.460, r);
    let r_enamel = smoothstep(0.457, 0.453, r) * smoothstep(0.431, 0.435, r);
    let r_deg = smoothstep(0.432, 0.428, r) * smoothstep(0.402, 0.406, r);

    let bz_slope = (smoothstep(0.478, 0.464, r) - smoothstep(0.456, 0.438, r)) * 0.60
                 + (smoothstep(0.432, 0.418, r) - smoothstep(0.410, 0.402, r)) * -0.95;
    let bz_n = normalize(vec3<f32>(cos(ang) * bz_slope, sin(ang) * bz_slope, 1.0));
    let bz_diff = clamp(0.18 + 0.88 * max(dot(bz_n, l_dir), 0.0), 0.08, 1.18);
    let bz_spec = pow(max(dot(bz_n, h_vec), 0.0), 44.0);
    let bz_broad = pow(max(dot(bz_n, h_vec), 0.0), 10.0);

    var bzc = mix(iron_dark, iron_mid + bronze_dim * 0.82, bz_diff * (0.52 + 0.48 * teeth_aa * r_tooth));
    bzc = bzc + silver_edge * bz_spec * 0.78 + bronze_lit * bz_broad * 0.58;

    // Deep recessed arterial blood-enamel channel with wave guilloche & sparkling bronze/silver studs.
    let en_wave = 0.5 + 0.5 * sin(ang * 24.0 + sin(r * 165.0) * 1.45);
    let en_col = blood_col(mix(0.08, 0.36, 0.32 + 0.68 * en_wave) * (0.58 + 0.60 * bz_diff));
    let stud_a = abs(fract((ang + BM_PI) / BM_TAU * 24.0) - 0.5) * 0.06;
    let stud = aa_fill(sd_diamond(vec2<f32>(stud_a, abs(r - 0.444)), vec2<f32>(0.0052, 0.0052)), px);
    bzc = mix(bzc, mix(en_col, bronze_lit * (1.2 + 0.85 * bz_diff) + silver_edge * (0.28 + bz_spec * 0.65), stud), r_enamel);

    // Watchmaker dark gunmetal degree bezel with razor moire-free AA ticks (120/36/12).
    let t_fine = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 120.0, px * 120.0 / (BM_TAU * max(r, 0.2)), 0.11);
    let t_med  = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 36.0, px * 36.0 / (BM_TAU * max(r, 0.2)), 0.068);
    let t_maj  = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(r, 0.2)), 0.044);
    let deg_base = mix(obsidian_void, iron_mid * 1.38 + bronze_dim * 0.48, bz_diff) + silver_edge * bz_spec * 0.44;
    let tick_ink = clamp(
      t_fine * step(0.416, r) * step(r, 0.426) * 0.58
      + t_med * step(0.409, r) * step(r, 0.428) * 0.80
      + t_maj * step(0.404, r) * step(r, 0.430),
      0.0, 1.0
    );
    bzc = mix(bzc, mix(deg_base, silver_edge * (0.52 + 0.50 * bz_diff), tick_ink), r_deg);

    // Razor bevel pin-lines.
    let rim_lines = aa_stroke(r - 0.476, 0.0012, px)
                  + aa_stroke(r - 0.457, 0.0014, px)
                  + aa_stroke(r - 0.432, 0.0014, px)
                  + aa_stroke(r - 0.404, 0.0018, px);
    bzc = mix(bzc, mix(bronze_lit * 0.98 + blood_col(0.18), silver_edge * 0.95, bz_spec), clamp(rim_lines, 0.0, 1.0));
    bzc = mix(bzc, obsidian_void, (1.0 - teeth_aa) * r_tooth * 0.68);

    col = mix(col, bzc, bez_m);
  }

  // =========================================================================
  // 5. SUNKEN ENGINE-TURNED OBSIDIAN-SLATE BASIN
  // =========================================================================
  let basin_m = aa_fill(r - bezel_inner, px * 1.35);
  if (basin_m > 0.001) {
    let guilloche = 0.5 + 0.5 * sin(r * 320.0 + sin(ang * 12.0) * 0.35);
    let aniso = pow(abs(sin(ang - l_az)), 7.0) * smoothstep(0.08, 0.38, r);
    let slate_n = bm_vnoise(vec2<f32>(ang * 3.0, r * 44.0)) * 0.55 + bm_vnoise(cp * 48.0) * 0.45;
    let sv = 0.0034 + 0.0085 * slate_n + 0.0028 * guilloche + 0.0110 * aniso;
    var bcol = vec3<f32>(sv * 0.84, sv * 0.94, sv * 1.16);

    // Subtle engraved celestial astrolabe chart: ecliptic circle, 16-wind rhumb lines, star pips.
    let ecl_p = rot2(0.45) * (cp - vec2<f32>(0.026, -0.020));
    let ecl_d = abs(length(ecl_p * vec2<f32>(1.0, 1.18)) - 0.312);
    bcol = mix(bcol, pewter_dim * 0.65, aa_stroke(ecl_d, 0.0009, px) * step(0.248, r) * 0.62);
    let rhumb = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 16.0, px * 16.0 / (BM_TAU * max(r, 0.14)), 0.028);
    bcol = mix(bcol, pewter_dim * 0.54, rhumb * step(0.248, r) * step(r, 0.388) * 0.60);
    let ast_sub = aa_stroke(r - 0.322, 0.0008, px) + aa_stroke(r - 0.285, 0.0008, px);
    bcol = mix(bcol, blood_col(0.30) + bronze_dim * 0.42, clamp(ast_sub, 0.0, 1.0) * 0.74);
    for (var st = 0; st < 16; st = st + 1) {
      let sf = f32(st);
      let sa = bm_hash21(vec2<f32>(sf, 2.3)) * BM_TAU;
      let sr = 0.258 + bm_hash21(vec2<f32>(sf, 6.9)) * 0.114;
      let sm = smoothstep(0.0038, 0.0009, length(cp - vec2<f32>(cos(sa), sin(sa)) * sr));
      bcol = bcol + silver_edge * sm * 0.62;
    }

    // Sacred octagram aura inlaid beneath rose tracery.
    let oct_a = fract((ang + BM_PI + t * 0.015 * speed) / BM_TAU * 8.0) - 0.5;
    let oct_r = 0.312 / max(cos(oct_a * BM_TAU / 8.0), 0.7);
    let oct_line = aa_stroke(r - oct_r, 0.0011, px) * step(0.246, r);
    let oct_pulse = 0.55 + 0.45 * sin(t * 1.4 * speed + ang * 4.0);
    bcol = mix(bcol, blood_col(0.46 * oct_pulse * glow_p), oct_line * 0.66);

    // Counter-rotating Vernier outer degree ring (r = 0.344..0.398).
    let v_ang = ang + t * 0.036 * speed;
    let v_ticks = bm_aa_box_periodic((v_ang + BM_PI) / BM_TAU * 72.0, px * 72.0 / (BM_TAU * max(r, 0.2)), 0.11);
    let v_maj = bm_aa_box_periodic((v_ang + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(r, 0.2)), 0.065);
    bcol = mix(bcol, silver_edge * 0.58, v_ticks * step(0.378, r) * step(r, 0.396) * 0.74);
    bcol = mix(bcol, blood_col(0.70 * glow_p), v_maj * step(0.358, r) * step(r, 0.398) * 0.88);

    // 4 orbiting sculpted crescent lunar phase markers.
    for (var k = 0; k < 4; k = k + 1) {
      let ma = f32(k) * 1.57079632 + 0.78539816 + t * 0.030 * speed;
      let mp = rot2(-ma) * (cp - vec2<f32>(cos(ma), sin(ma)) * 0.322);
      let cres = aa_fill(max(length(mp) - 0.019, -(length(mp - vec2<f32>(0.008, 0.0)) - 0.0155)), px);
      let c_ring = aa_stroke(length(mp) - 0.025, 0.0009, px);
      bcol = mix(bcol, silver_edge * 0.90, cres);
      bcol = mix(bcol, blood_col(0.56), c_ring * 0.78);
    }

    // Sacred 12-cusped gothic astrolabe rose tracery.
    let lobe_a = fract((ang - t * 0.018 * speed + BM_PI) / BM_TAU * 12.0) - 0.5;
    let lobe_r = 0.248 + 0.046 * (1.0 - abs(lobe_a) * 2.0) * (1.0 - abs(lobe_a) * 0.52);
    let ogee = aa_stroke(r - lobe_r, 0.0012, px);
    let lobe_f = aa_stroke(r - (0.244 + 0.036 * cos(lobe_a * BM_PI)), 0.0008, px);
    bcol = mix(bcol, mix(blood_col(0.46), pewter_dim * 0.78, 0.35), clamp(ogee * 0.88 + lobe_f * 0.5, 0.0, 1.0));

    let rings_s = aa_stroke(r - 0.398, 0.0016, px)
                + aa_stroke(r - 0.376, 0.0011, px)
                + aa_stroke(r - 0.344, 0.0014, px)
                + aa_stroke(r - 0.244, 0.0016, px)
                + aa_stroke(r - 0.172, 0.0018, px);
    bcol = mix(bcol, mix(blood_col(0.60), bronze_lit * 1.18, 0.38), clamp(rings_s, 0.0, 1.0));

    // Recessed occult/alchemical rune band (24 crisp proportional glyphs).
    if (r > 0.172 && r < 0.244) {
      let trench = smoothstep(0.172, 0.180, r) * smoothstep(0.244, 0.236, r);
      bcol = mix(bcol, obsidian_void, trench * 0.90);
      let r_ang = ang - t * 0.048 * speed;
      let seg = fract((r_ang + BM_PI) / BM_TAU) * 24.0;
      let gid = floor(seg);
      let g_uv = vec2<f32>(fract(seg), (r - 0.176) / 0.064);
      let sep = aa_stroke(abs(g_uv.x - 0.0), 0.011, px * 16.0) * trench;
      bcol = mix(bcol, blood_col(0.25), sep * 0.72);
      let g_m = alch_glyph(vec2<f32>((g_uv.x - 0.5) * 0.86 + 0.5, g_uv.y), gid, px * 16.5);
      let wave = pow(0.5 + 0.5 * cos(r_ang * 2.0 + t * 1.65 * speed), 4.0);
      bcol = mix(bcol, blood_col(mix(0.34, 1.28, wave) * glow_p), g_m * trench);
      bloom_m = max(bloom_m, g_m * wave * 0.85 * basin_m);
    }

    // Inner abyssal solar cavity with 3-tier dual-bevel blood-solar corona.
    if (r < 0.174) {
      bcol = mix(bcol, obsidian_void, smoothstep(0.174, 0.146, r) * 0.98);
      let cusp_a = abs(fract((ang + BM_PI) / BM_TAU * 16.0) - 0.5) * 2.0;
      let cusp_r = 0.168 - 0.016 * (1.0 - cusp_a * cusp_a);
      bcol = mix(bcol, pewter_dim * 0.80, aa_stroke(r - cusp_r, 0.0012, px) * 0.85);

      let b_ang = ang - t * 0.072 * speed;
      let breath = 0.93 + 0.07 * sin(t * 2.1 * speed);
      let ph1 = b_ang * 12.0;
      let ph2 = b_ang * 24.0 + 0.55;
      let ph3 = b_ang * 36.0 + 1.1;
      let r1 = (0.078 + 0.084 * pow(abs(cos(ph1)), 5.4)) * breath;
      let r2 = (0.068 + 0.056 * pow(abs(cos(ph2)), 8.5)) * breath;
      let r3 = (0.060 + 0.036 * pow(abs(cos(ph3)), 10.0)) * breath;
      let r_len = max(max(r1, r2), r3);
      let in_ray = smoothstep(r_len + px, r_len - 0.004, r) * smoothstep(0.036, 0.052, r);
      let is_lit = smoothstep(-0.32, 0.42, sin(ph1 * 2.0));
      let heat = smoothstep(0.162, 0.050, r);
      let ray_col = blood_col(mix(0.08, mix(0.32, 1.22, heat), is_lit) * glow_p);
      let slit = smoothstep(0.02, 0.14, abs(sin(ph2 * 0.5)));
      bcol = mix(bcol, ray_col * (0.45 + 0.55 * slit), in_ray);
      let crest = aa_stroke(abs(sin(ph1)), 0.025, px * 12.0) * smoothstep(0.09, 0.155, r) * in_ray;
      bcol = bcol + bronze_lit * crest * 0.85;
      bloom_m = max(bloom_m, in_ray * heat * 0.72 * basin_m);
    }

    // 4 swept concave gothic cathedral spires.
    let ax = abs(cp.x);
    let ay = abs(cp.y);
    let sp_w_v = 0.002 + 0.084 * pow(max(0.0, 1.0 - (ay - 0.165) / 0.255), 3.6);
    let sp_w_h = 0.002 + 0.084 * pow(max(0.0, 1.0 - (ax - 0.165) / 0.255), 3.6);
    let spire_edge = max(
      aa_stroke(ax - sp_w_v, 0.0022, px) * step(0.165, ay) * step(ay, 0.402),
      aa_stroke(ay - sp_w_h, 0.0022, px) * step(0.165, ax) * step(ax, 0.402)
    );
    let spire_inlay = max(
      aa_stroke(ax, 0.0010, px) * step(0.056, ay) * step(ay, 0.405),
      aa_stroke(ay, 0.0010, px) * step(0.056, ax) * step(ax, 0.405)
    );
    let intercard = aa_stroke(abs(ax - ay) * 0.70710678, 0.0011, px) * step(0.168, r) * step(r, 0.365);
    bcol = mix(bcol, mix(bronze_lit * 1.42, silver_edge * 0.80, 0.45), clamp(spire_edge * 0.95 + intercard * 0.65, 0.0, 1.0));
    bcol = mix(bcol, blood_col(0.88 * glow_p), spire_inlay * 0.92);

    // 4 coherently lit cardinal diamond spearhead finials.
    for (var k = 0; k < 4; k = k + 1) {
      let ca = f32(k) * 1.57079632;
      let dp = rot2(-ca) * (cp - vec2<f32>(cos(ca), sin(ca)) * 0.378);
      let dm = sd_diamond(dp, vec2<f32>(0.022, 0.011));
      let d_side = rot2(ca) * vec2<f32>(0.0, select(-1.0, 1.0, dp.y >= 0.0));
      let d_lit = smoothstep(-0.35, 0.55, dot(d_side, l_dir.xy));
      bcol = mix(bcol, mix(iron_dark, silver_edge * 0.88, d_lit), aa_fill(dm, px));
      bcol = mix(bcol, blood_col(0.96 * glow_p), aa_fill(sd_diamond(dp, vec2<f32>(0.009, 0.004)), px));
    }

    // Real directional cast interior bezel wall shadow.
    let wall_sh = smoothstep(bezel_inner - 0.058, bezel_inner + 0.002, length(cp - l_dir.xy * 0.028));
    let rim_ao = smoothstep(bezel_inner - 0.030, bezel_inner, r);
    bcol = bcol * (1.0 - max(wall_sh * 0.68, rim_ao * 0.78));

    // =========================================================================
    // 6. LIVING 3D NNW MAGNETIC NEEDLE + OFFSET SHADOW + FACETED RUBY CABOCHON
    // =========================================================================
    let needle_a = -0.44 + 0.14 * sin(t * 1.15 * speed) + 0.034 * sin(t * 2.85 * speed + 0.7);
    let np = rot2(-needle_a) * cp;
    let np_sh = rot2(-needle_a) * (cp + l_dir.xy * 0.019);

    let n_t_sh = clamp(-np_sh.y / 0.345, 0.0, 1.0);
    let n_w_sh = 0.033 * (1.0 - n_t_sh) * (1.0 - 0.25 * n_t_sh);
    let n_sh = smoothstep(n_w_sh + 0.019, n_w_sh - 0.002, abs(np_sh.x)) * step(np_sh.y, 0.02) * step(-0.355, np_sh.y);
    let s_t_sh = clamp(np_sh.y / 0.305, 0.0, 1.0);
    let s_w_sh = 0.027 * (1.0 - s_t_sh * 0.86);
    let s_sh = smoothstep(s_w_sh + 0.017, s_w_sh - 0.002, abs(np_sh.x)) * step(-0.02, np_sh.y) * step(np_sh.y, 0.315);
    bcol = bcol * (1.0 - max(n_sh, s_sh) * 0.68);

    // North blade: blackened Damascus right facet vs gleaming silvered left facet + ruby tip!
    let n_t = clamp(-np.y / 0.345, 0.0, 1.0);
    let n_w = 0.033 * (1.0 - n_t) * (1.0 - 0.25 * n_t);
    if (np.y <= 0.0 && np.y >= -0.350) {
      let n_mask = aa_fill(abs(np.x) - n_w, px);
      if (n_mask > 0.001) {
        let damascus = 0.90 + 0.10 * sin(np.y * 190.0 + sin(np.x * 160.0) * 2.2);
        let n_local = normalize(vec3<f32>(sign(np.x) * 0.72, -0.18, 0.68));
        let nf = normalize(vec3<f32>(rot2(needle_a) * n_local.xy, n_local.z));
        let nd = clamp(0.14 + 0.92 * max(dot(nf, l_dir), 0.0), 0.06, 1.25);
        let ns = pow(max(dot(nf, h_vec), 0.0), 34.0);
        let blade_c = mix(iron_dark, mix(iron_mid * 1.9, silver_edge * 1.08, nd), smoothstep(0.10, 0.90, nd)) * damascus + glint_white * ns * 0.32;
        let slot_w = max(0.0016, 0.0056 * (1.0 - n_t));
        let slot = aa_fill(abs(np.x) - slot_w, px) * step(0.06, n_t) * step(n_t, 0.96);
        let tip_gem = smoothstep(0.015, 0.003, length(np - vec2<f32>(0.0, -0.334)));
        let tip_glint = smoothstep(0.0045, 0.0008, length(np - vec2<f32>(-0.002, -0.336)));
        let ruby_in = blood_col(mix(0.68, 1.88, tip_gem) * glow_p) + glint_white * tip_glint * 0.58;
        bcol = mix(bcol, mix(blade_c, ruby_in, clamp(slot * 0.94 + tip_gem, 0.0, 1.0)), n_mask);
        bloom_m = max(bloom_m, clamp(tip_gem * 0.96 + slot * n_t * 0.55, 0.0, 1.0) * n_mask);
      }
    }

    // South blade: hollowed antique-bronze counterweight with crescent tail ring.
    let s_t = clamp(np.y / 0.305, 0.0, 1.0);
    let s_w = 0.027 * (1.0 - s_t * 0.86) + 0.009 * smoothstep(0.76, 0.90, s_t) * smoothstep(1.0, 0.92, s_t);
    if (np.y >= 0.0 && np.y <= 0.312) {
      let hole_d = length(vec2<f32>(np.x * 1.95, (np.y - 0.145) * 0.58)) - 0.0135;
      let s_mask = aa_fill(abs(np.x) - s_w, px) * (1.0 - aa_fill(hole_d, px));
      if (s_mask > 0.001) {
        let s_local = normalize(vec3<f32>(sign(np.x) * 0.68, 0.22, 0.70));
        let sf = normalize(vec3<f32>(rot2(needle_a) * s_local.xy, s_local.z));
        let sd = clamp(0.10 + 0.74 * max(dot(sf, l_dir), 0.0), 0.05, 1.05);
        let ss = pow(max(dot(sf, h_vec), 0.0), 28.0);
        bcol = mix(bcol, mix(iron_dark, bronze_lit * 0.95 + iron_mid * 1.35, sd) + silver_edge * ss * 0.62, s_mask);
      }
      bcol = mix(bcol, bronze_lit * 1.48, aa_stroke(length(np - vec2<f32>(0.0, 0.268)) - 0.017, 0.0020, px));
    }

    // Central octagonal wrought-iron gimbal collar + 8 micro-rivets.
    let col_m = aa_fill(r - 0.060, px);
    if (col_m > 0.001) {
      let col_rim = smoothstep(0.060, 0.052, r) * smoothstep(0.044, 0.050, r);
      let rivet_a = fract((ang + BM_PI) / BM_TAU * 8.0) - 0.5;
      let rivet_m = smoothstep(0.0048, 0.0015, length(vec2<f32>(rivet_a * 0.041, r - 0.052)));
      let c_n = normalize(vec3<f32>(cos(ang) * 0.55, sin(ang) * 0.55, 1.0));
      let c_lit = clamp(0.20 + 0.85 * max(dot(c_n, l_dir), 0.0), 0.08, 1.15);
      let c_sp = pow(max(dot(c_n, h_vec), 0.0), 40.0);
      var cc = mix(iron_dark, iron_mid * 1.6 + bronze_dim * 1.1, c_lit) + silver_edge * c_sp * 0.85;
      cc = mix(cc, silver_edge * (0.65 + 0.45 * c_lit), rivet_m);
      bcol = mix(bcol, cc, col_m * max(col_rim, step(r, 0.048)));
    }

    // Deep faceted blood-ruby cabochon (zero G/B garnet core + star-cut internal caustic + razor glint!).
    let cab_r = 0.044;
    let cab_m = aa_fill(r - cab_r, px);
    if (cab_m > 0.001) {
      let rp = cp / cab_r;
      let rz = sqrt(max(0.0, 1.0 - min(dot(rp, rp), 1.0)));
      let rn = normalize(vec3<f32>(rp, rz));
      let fres = bm_fresnel_schlick(rz, vec3<f32>(0.08)).x;
      let c_ang = atan2(rp.y, rp.x) + t * 0.45 * speed;
      let star_cut = pow(0.5 + 0.5 * cos(c_ang * 8.0), 6.0) * smoothstep(0.15, 0.85, length(rp));
      let caustic = pow(0.5 + 0.5 * sin(c_ang * 3.0 + length(rp) * 7.0 - t * 1.1 * speed), 5.0);
      let ruby_core = blood_col(mix(0.020, 0.74 + 0.62 * caustic + 0.24 * star_cut, pow(rz, 1.45)) * glow_p);
      let sp1 = pow(max(dot(rn, h_vec), 0.0), 210.0);
      let sp2 = pow(max(dot(rn, normalize(vec3<f32>(-l_dir.x, -l_dir.y, 0.55))), 0.0), 26.0) * fres;
      let cab_col = ruby_core + glint_white * sp1 * 0.98 + blood_col(0.88 * sp2);
      bcol = mix(bcol, cab_col, cab_m);
      bloom_m = max(bloom_m, cab_m * clamp(0.46 + sp1 * 1.2 + caustic * 0.36, 0.0, 1.0));
    }

    // Subtle curved sapphire watch-crystal dome sheen sweeping across NW quadrant.
    let gp = cp / bezel_inner;
    let gz = sqrt(max(0.0, 1.0 - min(dot(gp, gp), 1.0)));
    let glass_fres = pow(1.0 - gz, 4.6) * 0.20;
    let glint_band = exp(-pow(dot(gp, normalize(vec2<f32>(0.68, 0.72))) + 0.52 + 0.09 * sin(t * 0.58 * speed), 2.0) * 28.0) * smoothstep(0.98, 0.70, length(gp)) * 0.036;
    bcol = bcol + vec3<f32>(0.56, 0.64, 0.78) * (glass_fres * 0.18 + glint_band);

    col = mix(col, bcol, basin_m);
  }

  // =========================================================================
  // 7. NORTH/SOUTH GOTHIC KEYSTONE CLASPS, SOUTH PENDANT & SUB-DIAL LUGS
  // =========================================================================
  // Delicate gothic pendant drop hanging beneath south clasp.
  let sd_p = cp - vec2<f32>(0.0, 0.560);
  if (abs(sd_p.x) < 0.024 && abs(sd_p.y) < 0.044) {
    let link_s = aa_stroke(sd_p.x, 0.0018, px) * step(-0.036, sd_p.y) * step(sd_p.y, -0.012);
    let tear_d = length(sd_p * vec2<f32>(1.55, 0.85)) - 0.014;
    col = mix(col, bronze_lit * 1.25 + iron_mid, link_s);
    col = mix(col, bronze_lit * 1.35 + iron_mid, aa_stroke(tear_d, 0.0018, px));
    let td_m = aa_fill(tear_d, px);
    col = mix(col, blood_col(0.95 * glow_p), td_m);
    bloom_m = max(bloom_m, td_m * 0.72);
  }
  let cl_n = gothic_clasp(cp - vec2<f32>(0.0, -0.470), 0.062, px);
  let cl_s = gothic_clasp(cp - vec2<f32>(0.0, 0.476), 0.056, px);
  for (var ci = 0; ci < 2; ci = ci + 1) {
    let cl = select(cl_s, cl_n, ci == 0);
    if (cl.x > 0.001) {
      let cl_col = mix(iron_dark, iron_mid * 1.7 + bronze_dim * 1.15, cl.y);
      col = mix(col, cl_col, cl.x * 0.98);
      col = mix(col, mix(bronze_lit * 1.38, silver_edge * 0.72, 0.35), cl.z * 0.90);
      col = mix(col, blood_col(1.20 * glow_p), cl.w);
      bloom_m = max(bloom_m, cl.w * 0.80);
    }
  }

  // Attached upper-right lunar-phase astrolabe lug with cast shadow & domed crescent.
  let lp = cp - lug_r;
  let lr = length(lp);
  if (lr < 0.088) {
    col = col * (1.0 - smoothstep(0.072, 0.052, length(lp - vec2<f32>(0.008, 0.011))) * 0.72);
    let lm = aa_fill(lr - 0.060, px);
    let l_bez = step(0.048, lr);
    let cres = aa_fill(max(length(lp) - 0.032, -(length(lp - vec2<f32>(-0.013, -0.007)) - 0.027)), px);
    let l_ticks = bm_aa_box_periodic((atan2(lp.y, lp.x) + BM_PI) / BM_TAU * 16.0, px * 16.0 / (BM_TAU * max(lr, 0.04)), 0.14) * l_bez;
    let l_col = mix(obsidian_void, mix(silver_edge * 0.60, iron_mid + bronze_dim * 0.88, l_bez), max(cres, l_bez));
    let l_fin = mix(l_col, bronze_lit * 1.28, l_ticks * 0.72);
    col = mix(col, mix(l_fin, blood_col(0.68), aa_stroke(lr - 0.048, 0.0012, px) + aa_stroke(lr - 0.059, 0.0013, px)), lm * 0.98);
  }

  // Attached lower-left escapement gear lug with cast shadow & live rotating bronze wheel.
  let gp2 = cp - lug_l;
  let gr2 = length(gp2);
  if (gr2 < 0.082) {
    col = col * (1.0 - smoothstep(0.066, 0.046, length(gp2 - vec2<f32>(0.008, 0.011))) * 0.72);
    let ga = atan2(gp2.y, gp2.x) + t * 0.24 * speed;
    let teeth = bm_aa_box_periodic((ga + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(gr2, 0.03)), 0.42);
    let gm = aa_fill(gr2 - 0.054, px);
    let g_rim = step(0.044, gr2);
    let g_gear = step(0.032, gr2) * step(gr2, 0.042) * teeth;
    let spokes = smoothstep(0.05, 0.01, abs(sin(ga * 2.0))) * step(gr2, 0.036);
    var gcol = mix(obsidian_void, bronze_lit * 1.15 + iron_mid * 1.2, clamp(g_gear + spokes, 0.0, 1.0));
    gcol = mix(gcol, iron_mid * 1.55 + bronze_dim * 1.15, g_rim);
    gcol = mix(gcol, bronze_lit * 1.45, aa_stroke(gr2 - 0.053, 0.0014, px) + aa_stroke(gr2 - 0.044, 0.0012, px));
    gcol = mix(gcol, blood_col(1.02 * glow_p), smoothstep(0.009, 0.003, gr2));
    col = mix(col, gcol, gm * 0.98);
    bloom_m = max(bloom_m, smoothstep(0.010, 0.003, gr2) * 0.65);
  }

  // Sparse whisper-quiet arterial ember motes orbiting distantly outside the compass in pure void.
  if (r > 0.50) {
    for (var e = 0; e < 8; e = e + 1) {
      let ef = f32(e);
      let ea = bm_hash21(vec2<f32>(ef, 4.3)) * BM_TAU + t * (0.06 + 0.04 * bm_hash21(vec2<f32>(ef, 9.7))) * speed;
      let er = 0.53 + 0.09 * fract(bm_hash21(vec2<f32>(ef, 13.1)) + t * 0.035 * speed);
      let ep = cp - vec2<f32>(cos(ea), sin(ea)) * er;
      let tw = 0.35 + 0.65 * sin(t * 2.6 * speed + ef * 3.1);
      let fade_r = smoothstep(0.64, 0.53, er);
      let spk = smoothstep(0.0044, 0.0009, length(ep)) * tw * fade_r;
      col = col + blood_col(1.85 * spk * glow_p);
      bloom_m = max(bloom_m, spk * 0.85);
    }
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_m, 0.0, 1.0));
}
