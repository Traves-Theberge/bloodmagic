// SPDX-License-Identifier: MIT
// Study 13 — Relic Compass v2 (Dark Gothic Obsidian-Bronze Reliquary Astrolabe)
// Tarnished wrought-iron molding, deep arterial zero-G/B crimson under AgX Punchy,
// 24 proportional occult glyphs, counter-rotating AA Vernier rings, NNW living needle, faceted ruby.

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

fn sd_star5(p_in: vec2<f32>, r: f32, rf: f32) -> f32 {
  var p = vec2<f32>(abs(p_in.x), p_in.y);
  let k1 = vec2<f32>(0.809016994375, -0.587785252292);
  let k2 = vec2<f32>(-k1.x, k1.y);
  p = p - 2.0 * max(dot(k1, p), 0.0) * k1;
  p = p - 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y = p.y - r;
  let ba = rf * vec2<f32>(-k1.y, k1.x) - vec2<f32>(0.0, 1.0);
  let h = clamp(dot(p, ba) / max(dot(ba, ba), 1e-6), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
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

// AgX-safe arterial crimson ramp (zero G/B preserves velvet bloodstone without salmon wash!).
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
    case 0u: { // Fire / Alchemical triangle + central dot
      d = min(d, abs(sd_seg(aq, vec2<f32>(0.0, -0.34), vec2<f32>(0.29, 0.24))));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, 0.24), vec2<f32>(0.29, 0.24)));
      d = min(d, abs(length(q - vec2<f32>(0.0, 0.05)) - 0.045));
    }
    case 1u: { // Water / Inverted triangle + cross bar
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.34), vec2<f32>(0.29, -0.24)));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, -0.24), vec2<f32>(0.29, -0.24)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, -0.02), vec2<f32>(0.21, -0.02)));
    }
    case 2u: { // Mercury / Horned circle + cross
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.06)) - 0.15));
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.33)) - 0.14) + step(-0.21, q.y) * 0.5);
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.09), vec2<f32>(0.0, 0.36)));
      d = min(d, sd_seg(q, vec2<f32>(-0.14, 0.24), vec2<f32>(0.14, 0.24)));
    }
    case 3u: { // Sulfur / Cross over triangle
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.04), vec2<f32>(0.25, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(-0.25, 0.34), vec2<f32>(0.25, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, 0.05)));
      d = min(d, sd_seg(q, vec2<f32>(-0.18, -0.18), vec2<f32>(0.18, -0.18)));
    }
    case 4u: { // Salt / Crossed circle
      d = min(d, abs(length(q) - 0.24));
      d = min(d, sd_seg(q, vec2<f32>(-0.24, 0.0), vec2<f32>(0.24, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.24), vec2<f32>(0.0, 0.24)));
    }
    case 5u: { // Sun / Circumpunct + vertical ticks
      d = min(d, abs(length(q) - 0.23));
      d = min(d, length(q) - 0.032);
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, -0.28)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.28), vec2<f32>(0.0, 0.36)));
    }
    case 6u: { // Razor crescent moon outline + star dot
      let c1 = length(q - vec2<f32>(-0.04, 0.0)) - 0.25;
      let c2 = length(q - vec2<f32>(0.11, -0.02)) - 0.20;
      d = min(d, abs(max(c1, -c2)));
      d = min(d, length(q - vec2<f32>(0.16, 0.0)) - 0.032);
    }
    case 7u: { // Othala / Bound diamond rune
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.34), vec2<f32>(0.23, -0.08)));
      d = min(d, sd_seg(aq, vec2<f32>(0.23, -0.08), vec2<f32>(0.0, 0.16)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.16), vec2<f32>(0.23, 0.36)));
    }
    case 8u: { // Algiz / Trident rune
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.35), vec2<f32>(0.0, 0.35)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.04), vec2<f32>(0.25, -0.31)));
      d = min(d, sd_seg(q, vec2<f32>(-0.14, 0.34), vec2<f32>(0.14, 0.34)));
    }
    case 9u: { // Saturn / Cross + sickle
      d = min(d, sd_seg(q, vec2<f32>(-0.10, -0.35), vec2<f32>(-0.10, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.25, -0.18), vec2<f32>(0.08, -0.18)));
      d = min(d, abs(length(q - vec2<f32>(0.06, 0.14)) - 0.15) + step(q.x, -0.06) * 0.5);
    }
    case 10u: { // Air / Barred triangle
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.32), vec2<f32>(0.27, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.27, 0.26), vec2<f32>(0.27, 0.26)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, -0.02), vec2<f32>(0.23, -0.02)));
    }
    case 11u: { // Dagaz / Hourglass sigil
      d = min(d, sd_seg(aq, vec2<f32>(0.23, -0.30), vec2<f32>(0.23, 0.30)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, -0.30), vec2<f32>(0.23, 0.30)));
      d = min(d, sd_seg(q, vec2<f32>(-0.23, 0.30), vec2<f32>(0.23, -0.30)));
    }
    case 12u: { // Venus / Circle + cross
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.12)) - 0.17));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.05), vec2<f32>(0.0, 0.36)));
      d = min(d, sd_seg(q, vec2<f32>(-0.17, 0.22), vec2<f32>(0.17, 0.22)));
    }
    case 13u: { // Double chevron crown
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.25), vec2<f32>(0.25, 0.02)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.25, 0.28)));
      d = min(d, length(q - vec2<f32>(0.0, -0.33)) - 0.032);
    }
    case 14u: { // Aries / Ram horns
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.08), vec2<f32>(0.0, 0.34)));
      d = min(d, abs(length(vec2<f32>(aq.x - 0.13, q.y + 0.14)) - 0.13) + step(0.06, q.y + 0.14) * 0.4);
    }
    case 15u: { // Lozenge Eye
      d = min(d, abs(sd_diamond(q, vec2<f32>(0.27, 0.19))));
      d = min(d, abs(length(q) - 0.075));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.36), vec2<f32>(0.0, 0.36)) + step(abs(q.y), 0.18) * 0.4);
    }
    case 16u: { // Tiwaz / Spear arrow
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.35), vec2<f32>(0.0, 0.35)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.35), vec2<f32>(0.23, -0.10)));
      d = min(d, sd_seg(q, vec2<f32>(-0.17, 0.12), vec2<f32>(0.17, 0.12)));
    }
    case 17u: { // Quintessence / Cross diamond star
      d = min(d, sd_seg(q, vec2<f32>(-0.23, 0.0), vec2<f32>(0.23, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.31), vec2<f32>(0.0, 0.31)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, -0.17), vec2<f32>(0.17, 0.0)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.17), vec2<f32>(0.17, 0.0)));
    }
    case 18u: { // Mars / Circle + spear
      d = min(d, abs(length(q - vec2<f32>(-0.06, 0.08)) - 0.16));
      d = min(d, sd_seg(q, vec2<f32>(0.05, -0.04), vec2<f32>(0.25, -0.25)));
      d = min(d, sd_seg(q, vec2<f32>(0.12, -0.25), vec2<f32>(0.25, -0.25)));
      d = min(d, sd_seg(q, vec2<f32>(0.25, -0.25), vec2<f32>(0.25, -0.12)));
    }
    case 19u: { // Berkano / Gothic twin loops
      d = min(d, sd_seg(q, vec2<f32>(-0.15, -0.34), vec2<f32>(-0.15, 0.34)));
      d = min(d, sd_seg(q, vec2<f32>(-0.15, -0.34), vec2<f32>(0.18, -0.17)));
      d = min(d, sd_seg(q, vec2<f32>(0.18, -0.17), vec2<f32>(-0.15, 0.0)));
      d = min(d, sd_seg(q, vec2<f32>(-0.15, 0.0), vec2<f32>(0.19, 0.17)));
      d = min(d, sd_seg(q, vec2<f32>(0.19, 0.17), vec2<f32>(-0.15, 0.34)));
    }
    case 20u: { // Key sigil / Ringed T-bar
      d = min(d, sd_seg(q, vec2<f32>(0.0, -0.19), vec2<f32>(0.0, 0.34)));
      d = min(d, abs(length(q - vec2<f32>(0.0, -0.26)) - 0.10));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.18), vec2<f32>(0.19, 0.18)));
      d = min(d, sd_seg(q, vec2<f32>(0.0, 0.32), vec2<f32>(0.13, 0.32)));
    }
    case 21u: { // Vesica piscis / Gothic pointed arch
      let v1 = abs(length(q - vec2<f32>(0.19, 0.0)) - 0.33);
      let v2 = abs(length(q - vec2<f32>(-0.19, 0.0)) - 0.33);
      d = min(d, max(v1, step(0.02, q.x) * 0.5));
      d = min(d, max(v2, step(q.x, -0.02) * 0.5));
      d = min(d, length(q) - 0.036);
    }
    case 22u: { // Chalice hourglass
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.23, -0.31)));
      d = min(d, sd_seg(aq, vec2<f32>(0.0, 0.0), vec2<f32>(0.23, 0.31)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, 0.0), vec2<f32>(0.21, 0.0)));
    }
    default: { // Occult crossed eclipse
      d = min(d, abs(length(q) - 0.20));
      d = min(d, sd_seg(q, vec2<f32>(-0.29, -0.29), vec2<f32>(0.29, 0.29)));
      d = min(d, sd_seg(q, vec2<f32>(-0.21, 0.21), vec2<f32>(0.21, -0.21)));
    }
  }
  return 1.0 - smoothstep(sw - px_local, sw + px_local, d);
}

// Sharp wrought-iron gothic corner bracket & lancet tracery (welded cleanly inside frame rails!).
fn corner_bracket(q: vec2<f32>, px: f32) -> vec3<f32> {
  // Returns (iron_mask, line_highlight, ruby_mask); q=(0,0) at outer frame corner, +x,+y inward.
  let diag = (q.x + q.y) * 0.70710678;
  // Curved inward gothic quarter-arch gusset bounded neatly inside the inner frame rail (0.032).
  let arch_d = length(q - vec2<f32>(0.215, 0.215)) - 0.168;
  let inner_clip = smoothstep(0.026, 0.034, q.x) * smoothstep(0.026, 0.034, q.y);
  let gusset = aa_fill(max(-arch_d, diag - 0.142), px) * inner_clip * smoothstep(0.22, 0.18, q.x) * smoothstep(0.22, 0.18, q.y);
  let gusset_rim = aa_stroke(arch_d, 0.0020, px) * smoothstep(0.225, 0.195, q.x) * smoothstep(0.225, 0.195, q.y);
  let inner_arc = aa_stroke(length(q - vec2<f32>(0.215, 0.215)) - 0.146, 0.0013, px) * smoothstep(0.205, 0.18, q.x) * smoothstep(0.205, 0.18, q.y);
  // Diagonal pointed spearhead lancet reaching toward the sanctuary.
  let dq = rot2(0.78539816) * (q - vec2<f32>(0.090, 0.090));
  let lance = aa_fill(sd_diamond(dq - vec2<f32>(0.0, 0.020), vec2<f32>(0.013, 0.062)), px);
  let lance_rim = aa_stroke(sd_diamond(dq - vec2<f32>(0.0, 0.020), vec2<f32>(0.013, 0.062)), 0.0013, px);
  // Twin delicate wrought-iron rail tendrils hugging molding lines.
  let arm_x = aa_stroke(q.y - (0.048 + 0.009 * sin(q.x * 38.0)), 0.0018, px) * smoothstep(0.04, 0.075, q.x) * smoothstep(0.29, 0.16, q.x);
  let arm_y = aa_stroke(q.x - (0.048 + 0.009 * sin(q.y * 38.0)), 0.0018, px) * smoothstep(0.04, 0.075, q.y) * smoothstep(0.29, 0.16, q.y);
  let cusps = aa_stroke(length(q - vec2<f32>(0.068, 0.068)) - 0.018, 0.0016, px);
  let iron = clamp(gusset * 0.85 + lance, 0.0, 1.0);
  let trim = clamp(gusset_rim + inner_arc * 0.65 + lance_rim + arm_x + arm_y + cusps, 0.0, 1.0);
  let ruby = aa_fill(length(q - vec2<f32>(0.068, 0.068)) - 0.009, px);
  return vec3<f32>(iron, trim, ruby);
}

// Ornate gothic lancet shield clasp joining compass bezel to zenith/nadir sanctuaries.
fn gothic_clasp(q: vec2<f32>, sc: f32, px: f32) -> vec4<f32> {
  // Returns (iron_m, facet_shade, trim_m, ruby_m).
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
  // Returns (iron_m, trim_m) in compass-centered coords; sign_y = -1 (top) or +1 (bottom).
  let q = vec2<f32>(abs(cp.x), cp.y * sign_y);
  let r = length(q);
  // Sweeping gothic pointed arch cradling bezel rim r=0.478 up to y=0.58.
  let a_x = clamp((q.x - 0.025) / 0.27, 0.0, 1.0);
  let arch_r = 0.482 + 0.078 * pow(1.0 - a_x, 1.65) * smoothstep(0.0, 0.22, a_x);
  let d_arch = abs(r - arch_r);
  let env = step(0.028, q.x) * step(q.x, 0.305) * step(0.32, q.y);
  let main_w = 0.0085 * (1.0 - 0.55 * a_x);
  let arch_fill = aa_fill(d_arch - main_w, px) * env;
  let arch_trim = aa_stroke(d_arch - main_w, 0.0012, px) * env;
  // Tight gothic volute curl sitting on bezel shoulder at (0.205, 0.472).
  let vp = q - vec2<f32>(0.205, 0.468);
  let vr = length(vp);
  let va = atan2(vp.y, vp.x);
  let sp = abs(vr - (0.010 + (va + BM_PI) * 0.0052));
  let vol = aa_stroke(sp, 0.0022, px) * smoothstep(0.052, 0.028, vr) * smoothstep(0.42, 0.46, q.y);
  // Twin delicate cusp loops tucked beneath arch near (0.105, 0.505).
  let l2 = aa_stroke(length(q - vec2<f32>(0.105, 0.502)) - 0.026, 0.0018, px) * smoothstep(0.465, 0.49, q.y);
  let iron = clamp(arch_fill + vol * 0.8 + l2 * 0.7, 0.0, 1.0);
  let trim = clamp(arch_trim + vol * 0.9 + l2 * 0.85, 0.0, 1.0);
  return vec2<f32>(iron, trim);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let glow_p = clamp(u.u1.x, 0.35, 1.8);
  let speed = clamp(u.u1.y, 0.0, 2.5);
  let eng = clamp(u.u1.z, 0.4, 1.8);
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let aspect = res.y / max(res.x, 1.0);
  let px = 1.0 / max(res.x, 1.0);
  let uv = in.uv;
  let p = vec2<f32>(uv.x - 0.5, (uv.y - 0.5) * aspect);
  let half_h = 0.5 * aspect;
  let edge = min(0.5 - abs(p.x), half_h - abs(p.y));

  // Slow living grazing softbox sweeping across dark wrought-iron bevels & ruby jewels.
  let l_az = -0.92 + 0.34 * sin(t * 0.68 * speed);
  let l_dir = normalize(vec3<f32>(cos(l_az) * 0.72, sin(l_az) * 0.68, 0.66));
  let h_vec = normalize(l_dir + vec3<f32>(0.0, 0.0, 1.0));

  // Dark gothic BloodMagic palette (AgX Punchy: zero G/B crimson keeps deep arterial ruby!).
  let obsidian_void = vec3<f32>(0.0003, 0.0003, 0.0005);
  let iron_dark     = vec3<f32>(0.0022, 0.0020, 0.0026);
  let iron_mid      = vec3<f32>(0.012, 0.010, 0.012);
  let bronze_dim    = vec3<f32>(0.036, 0.016, 0.008);
  let bronze_lit    = vec3<f32>(0.11, 0.048, 0.022);
  let pewter_dim    = vec3<f32>(0.14, 0.13, 0.145);
  let silver_edge   = vec3<f32>(0.68, 0.62, 0.58);
  let glint_white   = vec3<f32>(5.2, 4.9, 4.6);

  // Compass basin center (weighted gently below midline).
  let c = vec2<f32>(0.0, 0.016);
  let cp = p - c;
  let r = length(cp);
  let ang = atan2(cp.y, cp.x);

  // =========================================================================
  // 1. ENGRAVED BLOODSTONE SANCTUARY PLATE (Rich dark chiaroscuro, zero stucco!)
  // =========================================================================
  let plate_n = bm_fbm4(p * 6.5 + vec2<f32>(2.4, 5.1));
  let plate_fine = bm_vnoise(p * 38.0);
  // Dramatic gothic pools of arterial light behind zenith crown, bezel halo & lower eclipse!
  let pool_top = exp(-dot(p - vec2<f32>(0.0, -0.58), p - vec2<f32>(0.0, -0.58)) * 5.2);
  let pool_bot = exp(-dot(p - vec2<f32>(0.0, 0.62), p - vec2<f32>(0.0, 0.62)) * 5.6);
  let pool_rim = exp(-pow(max(r - 0.47, 0.0), 2.0) * 20.0);
  let plate_lum = clamp(0.10 + 0.88 * max(max(pool_top * 0.92, pool_bot * 1.15), pool_rim * 0.62), 0.0, 1.0);
  var col = mix(
    obsidian_void,
    blood_col(mix(0.08, 0.34, smoothstep(0.20, 0.88, plate_n))),
    plate_lum * (0.86 + 0.14 * plate_fine)
  );
  // Corner obsidian falloff keeps relic emerging mysteriously out of darkness.
  let edge_vig = smoothstep(0.32, 0.94, length(vec2<f32>(p.x * 1.55, p.y * 0.92)));
  col = mix(col, obsidian_void, edge_vig * 0.78);

  var bloom_m = 0.0;

  if (r > 0.44) {
    // Upper celestial engraved latitude arcs, meridian rays & gothic starfield.
    if (p.y < -0.14) {
      let sky_r = length(p - vec2<f32>(0.0, -0.02));
      let sky_m = smoothstep(-0.16, -0.44, p.y);
      let lat_arc = bm_aa_box_periodic(sky_r * 24.0, px * 24.0 * 1.15, 0.065);
      let fine_lat = bm_aa_box_periodic(sky_r * 72.0, px * 72.0 * 1.25, 0.075);
      let rays = bm_aa_box_periodic(atan2(p.y + 0.04, p.x) * (36.0 / BM_TAU), px * 2.4, 0.09) * smoothstep(0.46, 0.68, sky_r);
      let etch = clamp((lat_arc * 0.78 + fine_lat * 0.28 + rays * 0.36) * sky_m * eng, 0.0, 0.94);
      col = mix(col, obsidian_void, etch * 0.88);
      // Subtle antique-crimson major astrolabe hairlines.
      let maj_arc = aa_stroke(sky_r - 0.625, 0.0012, px) + aa_stroke(sky_r - 0.745, 0.0010, px);
      col = mix(col, mix(blood_col(0.42), bronze_lit * 0.85, 0.35), clamp(maj_arc * sky_m * 0.75, 0.0, 1.0));
      // Subtle pinpoint constellation stars (no stray giant glowing LEDs!).
      for (var s = 0; s < 10; s = s + 1) {
        let sf = f32(s);
        let sx = (bm_hash21(vec2<f32>(sf, 3.7)) - 0.5) * 0.76;
        let sy = -0.34 - bm_hash21(vec2<f32>(sf, 9.1)) * 0.44;
        if (length(vec2<f32>(sx, sy + 0.70)) > 0.16 && length(vec2<f32>(sx, sy) - c) > 0.51) {
          let sp_d = length(p - vec2<f32>(sx, sy));
          let star = smoothstep(0.0046, 0.0010, sp_d);
          let flare = smoothstep(0.0012, 0.0003, min(abs(p.x - sx), abs(p.y - sy))) * smoothstep(0.016, 0.002, sp_d);
          let tw = 0.65 + 0.35 * sin(t * 1.8 * speed + sf * 2.3);
          col = col + silver_edge * (star * 0.72 + flare * 0.35) * tw;
        }
      }
      // Fine tarnished iron catenary rosary chain + obsidian/ruby teardrop drops.
      let cx_a = abs(p.x);
      if (cx_a < 0.44) {
        let gy = -0.46 - 0.168 * pow(cx_a / 0.44, 1.85);
        let ch_sh = smoothstep(0.012, 0.002, abs(p.y - (gy + 0.014)));
        col = col * (1.0 - ch_sh * 0.68);
        let dy_dx = -0.168 * 1.85 * pow(max(cx_a / 0.44, 0.001), 0.85) / 0.44 * sign(p.x);
        let seg_a = atan(dy_dx);
        let perp_d = (p.y - gy) * cos(seg_a);
        let link_ph = fract(p.x * 58.0) - 0.5;
        let link_d = abs(length(vec2<f32>(link_ph * 0.017, perp_d * 1.65)) - 0.0062);
        let is_ch = smoothstep(0.0026, 0.0008, link_d) * smoothstep(0.45, 0.40, cx_a);
        let lit_l = 0.25 + 0.75 * smoothstep(-0.005, 0.004, -perp_d);
        col = mix(col, mix(iron_dark, bronze_lit * 1.45, lit_l), is_ch);
        for (var k = 1; k <= 3; k = k + 1) {
          let tx = f32(k) * 0.118;
          let ty = -0.46 - 0.168 * pow(tx / 0.44, 1.85) + 0.026;
          let tp = vec2<f32>(cx_a - tx, p.y - ty);
          let stem = aa_stroke(tp.x, 0.0009, px) * step(-0.022, tp.y) * step(tp.y, 0.0);
          let tear = aa_fill(length(tp * vec2<f32>(1.55, 0.85)) - 0.0085, px);
          let tear_rim = aa_stroke(length(tp * vec2<f32>(1.55, 0.85)) - 0.0085, 0.0011, px);
          col = mix(col, bronze_dim * 1.5, stem);
          col = mix(col, blood_col(0.62 * glow_p), tear);
          col = mix(col, bronze_lit * 1.2, tear_rim);
        }
      }
    }

    // Subtle engraved cross-hatch darkening in deep plate shadow.
    let hatch = bm_aa_box_periodic((p.x + p.y * 0.65) * 105.0, px * 105.0 * 1.25, 0.22);
    col = col * (1.0 - hatch * (1.0 - plate_lum) * 0.42);

    // Ornate gothic filigree arches springing straight from the bezel shoulders!
    let fs_t = filigree_shoulder(cp, -1.0, px);
    let fs_b = filigree_shoulder(cp, 1.0, px);
    let fs_i = max(fs_t.x, fs_b.x * 0.85);
    let fs_r = max(fs_t.y, fs_b.y * 0.85);
    if (fs_i > 0.001 || fs_r > 0.001) {
      let fs_sh = max(filigree_shoulder(cp - vec2<f32>(0.0, 0.010), -1.0, px).x, filigree_shoulder(cp - vec2<f32>(0.0, 0.010), 1.0, px).x);
      col = col * (1.0 - fs_sh * 0.55);
      col = mix(col, iron_dark + bronze_dim * 0.35, fs_i * 0.96);
      col = mix(col, mix(bronze_lit * 1.35, silver_edge * 0.55, 0.32), fs_r * 0.88);
    }

    // =========================================================================
    // 2. LOWER ECLIPSE SANCTUARY (Velvet zero-G/B blood-sun + obsidian smoke curls)
    // =========================================================================
    if (p.y > 0.34) {
      let orb_c = vec2<f32>(0.0, 0.630);
      let op = p - orb_c;
      let orad = length(op);
      // Obsidian negative-space eclipse pocket right behind the blood-sun so the glowing orb pops dramatically!
      let pocket = exp(-orad * orad * 30.0);
      col = col * (1.0 - pocket * 0.78);
      // Deep atmospheric blood-eclipse corona bleeding into obsidian smoke.
      let halo = exp(-pow(max(orad - 0.088, 0.0), 2.0) * 85.0) * (0.90 + 0.10 * sin(t * 1.45 * speed));
      col = col + blood_col(0.46 * halo * glow_p);

      // Pure crisp radiant arterial blood-sun disk (strictly zero G/B -> velvet crimson!).
      let orb_m = aa_fill(orad - 0.094, px * 1.4);
      let orb_pulse = 0.92 + 0.08 * sin(t * 1.65 * speed);
      let orb_col = blood_col(mix(0.48, 0.98, smoothstep(0.098, 0.012, orad)) * glow_p * orb_pulse);
      col = mix(col, orb_col, orb_m);
      bloom_m = max(bloom_m, orb_m * 0.88);

      // Crisp obsidian eclipse ring & 5-point occult star cutout.
      let ec_ring = aa_stroke(orad - 0.028, 0.0021, px);
      let ec_star = aa_fill(sd_star5(op - vec2<f32>(0.0, -0.003), 0.013, 0.42), px);
      col = mix(col, obsidian_void, clamp((ec_ring + ec_star) * orb_m, 0.0, 1.0));
      col = mix(col, obsidian_void, aa_stroke(orad - 0.095, 0.0018, px) * 0.85);

      // Sculpted layered gothic smoke curls with razor dark ink contours & arterial rim light.
      let sm_env = smoothstep(0.45, 0.62, p.y) * smoothstep(0.895, 0.79, p.y);
      let drift = vec2<f32>(t * 0.12 * speed, -t * 0.065 * speed);
      let curl_v = bm_curl2(p * 3.6 + drift * 0.45);
      let sm_p = p * vec2<f32>(4.8, 7.6) + curl_v * 0.42 + drift * 0.55;
      let sm_f1 = bm_fbm4(sm_p);
      let sm_f2 = bm_fbm4(sm_p * 1.8 + vec2<f32>(3.7, -t * 0.10 * speed));
      let orb_clear = 1.0 - smoothstep(0.155, 0.080, orad) * smoothstep(0.69, 0.58, p.y);
      let billow = smoothstep(0.30, 0.74, sm_f1 * 0.68 + sm_f2 * 0.36) * sm_env * orb_clear;
      // Engraved dark scroll contour line inside smoke plumes!
      let curl_ink = smoothstep(0.06, 0.015, abs(fract(sm_f1 * 6.5) - 0.5)) * billow;
      let rim = smoothstep(0.28, 0.44, sm_f1) * (1.0 - smoothstep(0.44, 0.64, sm_f1)) * sm_env * orb_clear;
      let prox = exp(-orad * 5.0);
      col = mix(col, obsidian_void * 1.2, billow * 0.92);
      col = mix(col, obsidian_void, curl_ink * 0.55);
      col = col + blood_col((0.28 + 0.62 * prox) * rim * glow_p * (0.75 + 0.45 * sm_f2));
      bloom_m = max(bloom_m, rim * prox * 0.72);

      // Foreground eclipsed obsidian planetoid bottom-left with razor armillary arcs.
      let pl_c = vec2<f32>(-0.285, 0.805);
      let pl_p = p - pl_c;
      let pl_r = length(pl_p);
      let pl_m = aa_fill(pl_r - 0.118, px * 1.4);
      if (pl_m > 0.001) {
        let pz = sqrt(max(0.0, 1.0 - dot(pl_p / 0.118, pl_p / 0.118)));
        let pn = normalize(vec3<f32>(pl_p / 0.118, pz));
        let pl_rim = pow(1.0 - pz, 3.6) * smoothstep(-0.15, 0.92, dot(pn.xy, normalize(orb_c - pl_c)));
        var pcol = obsidian_void;
        let arc_m = aa_stroke(length(pl_p - vec2<f32>(0.085, -0.05)) - 0.132, 0.0011, px)
                  + aa_stroke(length(pl_p - vec2<f32>(-0.075, -0.095)) - 0.128, 0.0010, px);
        pcol = mix(pcol, blood_col(0.28) + bronze_dim * 0.35, clamp(arc_m, 0.0, 1.0) * 0.85);
        pcol = pcol + blood_col(0.75 * pl_rim * glow_p);
        col = mix(col, pcol, pl_m);
        bloom_m = max(bloom_m, pl_rim * pl_m * 0.55);
      }
    }
  }

  // =========================================================================
  // 3. OUTER STEPPED OBSIDIAN-BRONZE BEZEL & RECESSED BASIN
  // =========================================================================
  let bezel_outer = 0.478;
  let bezel_inner = 0.402;
  let bez_m = aa_fill(r - bezel_outer, px * 1.4);

  // Deep interior/exterior drop shadow grounding the heavy iron bezel into the tablet.
  let bez_sh = smoothstep(bezel_outer + 0.048, bezel_outer - 0.004, length(p - c - vec2<f32>(0.012, 0.020)));
  col = col * (1.0 - bez_sh * (1.0 - bez_m) * 0.78);

  if (bez_m > 0.001) {
    let teeth_aa = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 48.0, px * 48.0 / (BM_TAU * max(r, 0.2)) * 1.25, 0.50);
    let r_tooth = smoothstep(0.478, 0.474, r) * smoothstep(0.456, 0.460, r);
    let r_enamel = smoothstep(0.457, 0.453, r) * smoothstep(0.431, 0.435, r);
    let r_deg = smoothstep(0.432, 0.428, r) * smoothstep(0.402, 0.406, r);

    let bz_slope = (smoothstep(0.478, 0.464, r) - smoothstep(0.456, 0.438, r)) * 0.58
                 + (smoothstep(0.432, 0.418, r) - smoothstep(0.410, 0.402, r)) * -0.92;
    let bz_n = normalize(vec3<f32>(cos(ang) * bz_slope, sin(ang) * bz_slope, 1.0));
    let bz_diff = clamp(0.18 + 0.88 * max(dot(bz_n, l_dir), 0.0), 0.08, 1.15);
    let bz_spec = pow(max(dot(bz_n, h_vec), 0.0), 42.0);
    let bz_broad = pow(max(dot(bz_n, h_vec), 0.0), 10.0);

    // Tarnished obsidian-iron outer bezel with restrained antique-bronze edge patina!
    var bzc = mix(iron_dark, iron_mid + bronze_dim * 0.78, bz_diff * (0.55 + 0.45 * teeth_aa * r_tooth));
    bzc = bzc + silver_edge * bz_spec * 0.72 + bronze_lit * bz_broad * 0.52;

    // Deep recessed arterial blood-enamel channel with 24 engraved bronze diamond studs.
    let en_wave = 0.5 + 0.5 * sin(ang * 24.0 + sin(r * 165.0) * 1.4);
    let en_col = blood_col(mix(0.08, 0.34, 0.35 + 0.65 * en_wave) * (0.58 + 0.58 * bz_diff));
    let stud_a = abs(fract((ang + BM_PI) / BM_TAU * 24.0) - 0.5) * 0.06;
    let stud = aa_fill(sd_diamond(vec2<f32>(stud_a, abs(r - 0.444)), vec2<f32>(0.0044, 0.0044)), px);
    bzc = mix(bzc, mix(en_col, bronze_lit * (0.8 + 0.6 * bz_diff) + silver_edge * bz_spec * 0.5, stud), r_enamel);

    // Dark gunmetal degree bezel with razor watchmaker bone-silver moire-free AA ticks!
    let t_fine = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 120.0, px * 120.0 / (BM_TAU * max(r, 0.2)), 0.11);
    let t_med  = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 36.0, px * 36.0 / (BM_TAU * max(r, 0.2)), 0.068);
    let t_maj  = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(r, 0.2)), 0.044);
    let deg_base = mix(obsidian_void, iron_mid * 1.35 + bronze_dim * 0.45, bz_diff) + silver_edge * bz_spec * 0.42;
    let tick_ink = clamp(
      t_fine * step(0.416, r) * step(r, 0.426) * 0.55
      + t_med * step(0.409, r) * step(r, 0.428) * 0.78
      + t_maj * step(0.404, r) * step(r, 0.430),
      0.0, 1.0
    );
    bzc = mix(bzc, mix(deg_base, silver_edge * (0.48 + 0.52 * bz_diff), tick_ink), r_deg);

    // Razor bevel pin-lines: antique bronze/crimson, flashing bone-silver ONLY at specular peak!
    let rim_lines = aa_stroke(r - 0.476, 0.0012, px)
                  + aa_stroke(r - 0.457, 0.0014, px)
                  + aa_stroke(r - 0.432, 0.0014, px)
                  + aa_stroke(r - 0.404, 0.0018, px);
    bzc = mix(bzc, mix(bronze_lit * 0.95 + blood_col(0.18), silver_edge * 0.95, bz_spec), clamp(rim_lines, 0.0, 1.0));
    bzc = mix(bzc, obsidian_void, (1.0 - teeth_aa) * r_tooth * 0.65);

    col = mix(col, bzc, bez_m);
  }

  // =========================================================================
  // 4. SUNKEN ENGINE-TURNED OBSIDIAN-SLATE BASIN (Zero messy cracks!)
  // =========================================================================
  let basin_m = aa_fill(r - bezel_inner, px * 1.4);
  if (basin_m > 0.001) {
    // Deep cool gunmetal-slate guilloche lathe rings + subtle radial sheen.
    let guilloche = 0.5 + 0.5 * sin(r * 310.0 + sin(ang * 12.0) * 0.35);
    let aniso = pow(abs(sin(ang - l_az)), 7.0) * smoothstep(0.08, 0.38, r);
    let slate_n = bm_vnoise(vec2<f32>(ang * 3.0, r * 44.0)) * 0.55 + bm_vnoise(cp * 48.0) * 0.45;
    let sv = 0.0032 + 0.0082 * slate_n + 0.0028 * guilloche + 0.0105 * aniso;
    var bcol = vec3<f32>(sv * 0.84, sv * 0.94, sv * 1.15);

    // Subtle engraved celestial chart: ecliptic circle, 16-wind rhumb lines & pinpoint stars.
    let ecl_p = rot2(0.45) * (cp - vec2<f32>(0.026, -0.020));
    let ecl_d = abs(length(ecl_p * vec2<f32>(1.0, 1.18)) - 0.312);
    bcol = mix(bcol, pewter_dim * 0.62, aa_stroke(ecl_d, 0.0009, px) * step(0.248, r) * 0.60);
    let rhumb = bm_aa_box_periodic((ang + BM_PI) / BM_TAU * 16.0, px * 16.0 / (BM_TAU * max(r, 0.14)), 0.028);
    bcol = mix(bcol, pewter_dim * 0.52, rhumb * step(0.248, r) * step(r, 0.388) * 0.58);
    // Faint orbital hairline astrolabe circles in mid obsidian ring.
    let ast_sub = aa_stroke(r - 0.322, 0.0008, px) + aa_stroke(r - 0.285, 0.0008, px);
    bcol = mix(bcol, blood_col(0.28) + bronze_dim * 0.4, clamp(ast_sub, 0.0, 1.0) * 0.72);
    for (var st = 0; st < 16; st = st + 1) {
      let sf = f32(st);
      let sa = bm_hash21(vec2<f32>(sf, 2.3)) * BM_TAU;
      let sr = 0.258 + bm_hash21(vec2<f32>(sf, 6.9)) * 0.114;
      let sm = smoothstep(0.0038, 0.0009, length(cp - vec2<f32>(cos(sa), sin(sa)) * sr));
      bcol = bcol + silver_edge * sm * 0.58;
    }

    // Ultra-delicate crimson-ember sacred hexagon/octagram aura deeply inlaid beneath tracery.
    let oct_a = fract((ang + BM_PI + t * 0.015 * speed) / BM_TAU * 8.0) - 0.5;
    let oct_r = 0.312 / max(cos(oct_a * BM_TAU / 8.0), 0.7);
    let oct_line = aa_stroke(r - oct_r, 0.0011, px) * step(0.246, r);
    let oct_pulse = 0.55 + 0.45 * sin(t * 1.4 * speed + ang * 4.0);
    bcol = mix(bcol, blood_col(0.45 * oct_pulse * glow_p), oct_line * 0.65);

    // Counter-rotating Vernier outer degree ring (r = 0.344..0.398).
    let v_ang = ang + t * 0.036 * speed;
    let v_ticks = bm_aa_box_periodic((v_ang + BM_PI) / BM_TAU * 72.0, px * 72.0 / (BM_TAU * max(r, 0.2)), 0.11);
    let v_maj = bm_aa_box_periodic((v_ang + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(r, 0.2)), 0.065);
    bcol = mix(bcol, silver_edge * 0.55, v_ticks * step(0.378, r) * step(r, 0.396) * 0.72);
    bcol = mix(bcol, blood_col(0.68 * glow_p), v_maj * step(0.358, r) * step(r, 0.398) * 0.88);

    // 4 sculpted crescent lunar phase markers along r = 0.322 (slowly orbiting).
    for (var k = 0; k < 4; k = k + 1) {
      let ma = f32(k) * 1.57079632 + 0.78539816 + t * 0.030 * speed;
      let mp = rot2(-ma) * (cp - vec2<f32>(cos(ma), sin(ma)) * 0.322);
      let c_out = length(mp) - 0.019;
      let c_in = length(mp - vec2<f32>(0.008, 0.0)) - 0.0155;
      let cres = aa_fill(max(c_out, -c_in), px);
      let c_ring = aa_stroke(length(mp) - 0.025, 0.0009, px);
      bcol = mix(bcol, silver_edge * 0.88, cres);
      bcol = mix(bcol, blood_col(0.55), c_ring * 0.78);
    }

    // Sacred 12-cusped gothic astrolabe rose tracery framing the rune ring!
    let lobe_a = fract((ang - t * 0.018 * speed + BM_PI) / BM_TAU * 12.0) - 0.5;
    let lobe_r = 0.248 + 0.046 * (1.0 - abs(lobe_a) * 2.0) * (1.0 - abs(lobe_a) * 0.52);
    let ogee = aa_stroke(r - lobe_r, 0.0012, px);
    let lobe_f = aa_stroke(r - (0.244 + 0.036 * cos(lobe_a * BM_PI)), 0.0008, px);
    bcol = mix(bcol, mix(blood_col(0.45), pewter_dim * 0.75, 0.35), clamp(ogee * 0.88 + lobe_f * 0.5, 0.0, 1.0));

    // Crisp concentric engraved divider rings.
    let rings_s = aa_stroke(r - 0.398, 0.0016, px)
                + aa_stroke(r - 0.376, 0.0011, px)
                + aa_stroke(r - 0.344, 0.0014, px)
                + aa_stroke(r - 0.244, 0.0016, px)
                + aa_stroke(r - 0.172, 0.0018, px);
    bcol = mix(bcol, mix(blood_col(0.58), bronze_lit * 1.15, 0.38), clamp(rings_s, 0.0, 1.0));

    // Engraved occult/alchemical rune band (r = 0.176..0.240), 24 sharp calligraphic glyphs!
    if (r > 0.172 && r < 0.244) {
      let trench = smoothstep(0.172, 0.180, r) * smoothstep(0.244, 0.236, r);
      bcol = mix(bcol, obsidian_void, trench * 0.90);
      let r_ang = ang - t * 0.048 * speed;
      let seg = fract((r_ang + BM_PI) / BM_TAU) * 24.0;
      let gid = floor(seg);
      let g_uv = vec2<f32>(fract(seg), (r - 0.176) / 0.064);
      let sep = aa_stroke(abs(g_uv.x - 0.0), 0.011, px * 16.0) * trench;
      bcol = mix(bcol, blood_col(0.24), sep * 0.72);
      let g_m = alch_glyph(vec2<f32>((g_uv.x - 0.5) * 0.86 + 0.5, g_uv.y), gid, px * 16.5);
      // Pure arterial ignition wave sweeping smoothly around runes (NO coral/salmon wash!).
      let wave = pow(0.5 + 0.5 * cos(r_ang * 2.0 + t * 1.65 * speed), 4.0);
      let g_col = blood_col(mix(0.32, 1.25, wave) * glow_p);
      bcol = mix(bcol, g_col, g_m * trench);
      bloom_m = max(bloom_m, g_m * wave * 0.85 * basin_m);
    }

    // Inner abyssal solar cavity (r < 0.172) with piercing dual-bevel gothic corona!
    if (r < 0.174) {
      bcol = mix(bcol, obsidian_void, smoothstep(0.174, 0.146, r) * 0.98);
      let cusp_a = abs(fract((ang + BM_PI) / BM_TAU * 16.0) - 0.5) * 2.0;
      let cusp_r = 0.168 - 0.016 * (1.0 - cusp_a * cusp_a);
      bcol = mix(bcol, pewter_dim * 0.78, aa_stroke(r - cusp_r, 0.0012, px) * 0.85);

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
      // Dark iron-crimson groove vs blazing pure arterial ruby ridge!
      let ray_col = blood_col(mix(0.08, mix(0.32, 1.18, heat), is_lit) * glow_p);
      let slit = smoothstep(0.02, 0.14, abs(sin(ph2 * 0.5)));
      bcol = mix(bcol, ray_col * (0.45 + 0.55 * slit), in_ray);
      // Delicate antique-bronze needle glint along outer crest of primary rays.
      let crest = aa_stroke(abs(sin(ph1)), 0.025, px * 12.0) * smoothstep(0.09, 0.155, r) * in_ray;
      bcol = bcol + bronze_lit * crest * 0.85;
      bloom_m = max(bloom_m, in_ray * heat * 0.72 * basin_m);
    }

    // 4 Swept Concave Gothic Astrolabe Cardinal Spires (iconic hourglass/cathedral silhouette!).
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
    bcol = mix(bcol, mix(bronze_lit * 1.4, silver_edge * 0.78, 0.45), clamp(spire_edge * 0.95 + intercard * 0.65, 0.0, 1.0));
    bcol = mix(bcol, blood_col(0.85 * glow_p), spire_inlay * 0.92);

    // 4 sculpted diamond spearhead cardinal finials on r = 0.380 (consistently lit by l_dir!).
    for (var k = 0; k < 4; k = k + 1) {
      let ca = f32(k) * 1.57079632;
      let dp = rot2(-ca) * (cp - vec2<f32>(cos(ca), sin(ca)) * 0.378);
      let dm = sd_diamond(dp, vec2<f32>(0.022, 0.011));
      let d_side = rot2(ca) * vec2<f32>(0.0, select(-1.0, 1.0, dp.y >= 0.0));
      let d_lit = smoothstep(-0.35, 0.55, dot(d_side, l_dir.xy));
      bcol = mix(bcol, mix(iron_dark, silver_edge * 0.88, d_lit), aa_fill(dm, px));
      bcol = mix(bcol, blood_col(0.95 * glow_p), aa_fill(sd_diamond(dp, vec2<f32>(0.009, 0.004)), px));
    }

    // Real directional cast interior bezel wall shadow grounding the sunken dial!
    let wall_sh = smoothstep(bezel_inner - 0.058, bezel_inner + 0.002, length(cp - l_dir.xy * 0.028));
    let rim_ao = smoothstep(bezel_inner - 0.030, bezel_inner, r);
    bcol = bcol * (1.0 - max(wall_sh * 0.68, rim_ao * 0.78));

    // =========================================================================
    // 5. LIVING 3D MAGNETIC COMPASS NEEDLE (NNW Heading!) + RUBY CABOCHON
    // =========================================================================
    // Fixed sign: rot2(-needle_a) * cp maps local -y (North blade) to needle_a clockwise from 12 o'clock!
    let needle_a = -0.44 + 0.14 * sin(t * 1.15 * speed) + 0.034 * sin(t * 2.85 * speed + 0.7);
    let np = rot2(-needle_a) * cp;
    let np_sh = rot2(-needle_a) * (cp + l_dir.xy * 0.018);

    // Offset soft cast shadow onto sunken basin & runes.
    let n_t_sh = clamp(-np_sh.y / 0.345, 0.0, 1.0);
    let n_w_sh = 0.033 * (1.0 - n_t_sh) * (1.0 - 0.25 * n_t_sh);
    let n_sh = smoothstep(n_w_sh + 0.018, n_w_sh - 0.002, abs(np_sh.x)) * step(np_sh.y, 0.02) * step(-0.355, np_sh.y);
    let s_t_sh = clamp(np_sh.y / 0.305, 0.0, 1.0);
    let s_w_sh = 0.027 * (1.0 - s_t_sh * 0.86);
    let s_sh = smoothstep(s_w_sh + 0.016, s_w_sh - 0.002, abs(np_sh.x)) * step(-0.02, np_sh.y) * step(np_sh.y, 0.315);
    bcol = bcol * (1.0 - max(n_sh, s_sh) * 0.66);

    // North blade: blackened Damascus right facet vs gleaming silver-bone left facet + blood slot!
    let n_t = clamp(-np.y / 0.345, 0.0, 1.0);
    let n_w = 0.033 * (1.0 - n_t) * (1.0 - 0.25 * n_t);
    if (np.y <= 0.0 && np.y >= -0.350) {
      let n_mask = aa_fill(abs(np.x) - n_w, px);
      if (n_mask > 0.001) {
        let n_local = normalize(vec3<f32>(sign(np.x) * 0.72, -0.18, 0.68));
        let nf = normalize(vec3<f32>(rot2(needle_a) * n_local.xy, n_local.z));
        let nd = clamp(0.14 + 0.92 * max(dot(nf, l_dir), 0.0), 0.06, 1.25);
        let ns = pow(max(dot(nf, h_vec), 0.0), 34.0);
        let blade_c = mix(iron_dark, mix(iron_mid * 1.9, silver_edge * 1.08, nd), smoothstep(0.10, 0.90, nd)) + glint_white * ns * 0.32;
        let slot_w = max(0.0016, 0.0056 * (1.0 - n_t));
        let slot = aa_fill(abs(np.x) - slot_w, px) * step(0.06, n_t) * step(n_t, 0.96);
        let tip_gem = smoothstep(0.015, 0.003, length(np - vec2<f32>(0.0, -0.334)));
        let tip_glint = smoothstep(0.0045, 0.0008, length(np - vec2<f32>(-0.002, -0.336)));
        let ruby_in = blood_col(mix(0.68, 1.85, tip_gem) * glow_p) + glint_white * tip_glint * 0.55;
        bcol = mix(bcol, mix(blade_c, ruby_in, clamp(slot * 0.94 + tip_gem, 0.0, 1.0)), n_mask);
        bloom_m = max(bloom_m, clamp(tip_gem * 0.95 + slot * n_t * 0.55, 0.0, 1.0) * n_mask);
      }
    }

    // South blade: hollowed antique-bronze counterweight with crescent tail ring!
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
        let sc = mix(iron_dark, bronze_lit * 0.95 + iron_mid * 1.35, sd) + silver_edge * ss * 0.62;
        bcol = mix(bcol, sc, s_mask);
      }
      let tail_r = aa_stroke(length(np - vec2<f32>(0.0, 0.268)) - 0.017, 0.0020, px);
      bcol = mix(bcol, bronze_lit * 1.45, tail_r);
    }

    // Central Octagonal Wrought-Iron Gimbal Collar + 8 micro-rivets.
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

    // Deep Faceted Blood-Ruby Cabochon (velvet arterial glass core + razor white glint!).
    let cab_r = 0.044;
    let cab_m = aa_fill(r - cab_r, px);
    if (cab_m > 0.001) {
      let rp = cp / cab_r;
      let rz = sqrt(max(0.0, 1.0 - min(dot(rp, rp), 1.0)));
      let rn = normalize(vec3<f32>(rp, rz));
      let fres = bm_fresnel_schlick(rz, vec3<f32>(0.08)).x;
      let c_ang = atan2(rp.y, rp.x) + t * 0.45 * speed;
      let caustic = pow(0.5 + 0.5 * sin(c_ang * 3.0 + length(rp) * 7.0 - t * 1.1 * speed), 5.0);
      // Zero G/B deep ruby glass so AgX keeps jewel saturated bloodstone crimson!
      let ruby_core = blood_col(mix(0.028, 0.72 + 0.62 * caustic, pow(rz, 1.45)) * glow_p);
      // Razor pinpoint studio softbox glint (exponent 170 -> sharp jewel glass!).
      let sp1 = pow(max(dot(rn, h_vec), 0.0), 170.0);
      let sp2 = pow(max(dot(rn, normalize(vec3<f32>(-l_dir.x, -l_dir.y, 0.55))), 0.0), 24.0) * fres;
      let cab_col = ruby_core + glint_white * sp1 * 0.95 + blood_col(0.85 * sp2);
      bcol = mix(bcol, cab_col, cab_m);
      bloom_m = max(bloom_m, cab_m * clamp(0.45 + sp1 * 1.2 + caustic * 0.35, 0.0, 1.0));
    }

    // Subtle curved sapphire watch-crystal dome sheen (restrained so blacks stay pure!).
    let gp = cp / bezel_inner;
    let gz = sqrt(max(0.0, 1.0 - min(dot(gp, gp), 1.0)));
    let glass_fres = pow(1.0 - gz, 4.8) * 0.16;
    let glint_band = exp(-pow(dot(gp, normalize(vec2<f32>(0.68, 0.72))) + 0.54 + 0.08 * sin(t * 0.55 * speed), 2.0) * 32.0) * smoothstep(0.98, 0.72, length(gp)) * 0.026;
    bcol = bcol + vec3<f32>(0.55, 0.62, 0.75) * (glass_fres * 0.16 + glint_band);

    col = mix(col, bcol, basin_m);
  }

  // =========================================================================
  // 6. DISTINCT GOTHIC MEDALLIONS, CLASPS & INTEGRATED AUXILIARY SUB-DIALS
  // =========================================================================
  // A) Zenith Crown Armillary Medallion (p = (0, -0.700), R = 0.120) with iron suspension bail.
  let zc = p - vec2<f32>(0.0, -0.700);
  let zr = length(zc);
  if (zr < 0.158) {
    let bail = aa_stroke(length(vec2<f32>(p.x, p.y + 0.838)) - 0.022, 0.0042, px) * step(p.y, -0.812);
    col = mix(col, bronze_lit * 1.15 + iron_mid, bail);
    let za = atan2(zc.y, zc.x);
    col = col * (1.0 - smoothstep(0.136, 0.110, length(zc - vec2<f32>(0.010, 0.014))) * 0.74);
    let z_m = aa_fill(zr - 0.120, px * 1.4);
    if (z_m > 0.001) {
      let z_bez = step(0.098, zr);
      let z_n = normalize(vec3<f32>(cos(za) * 0.55, sin(za) * 0.55, 1.0));
      let z_lit = clamp(0.18 + 0.86 * max(dot(z_n, l_dir), 0.0), 0.08, 1.15);
      let z_sp = pow(max(dot(z_n, h_vec), 0.0), 38.0);
      var zcol = obsidian_void;
      let ea = rot2(t * 0.16 * speed) * zc;
      let m1 = aa_stroke(length(vec2<f32>(ea.x * 1.9, ea.y)) - 0.088, 0.0019, px);
      let m2 = aa_stroke(length(vec2<f32>(ea.x, ea.y * 2.1)) - 0.088, 0.0018, px);
      let m3 = aa_stroke(zr - 0.088, 0.0019, px);
      let z_cusp = aa_stroke(abs(sin(za * 4.0)), 0.055, px * 10.0) * step(0.030, zr) * step(zr, 0.092);
      let z_ticks = bm_aa_box_periodic((za + BM_PI) / BM_TAU * 24.0, px * 24.0 / (BM_TAU * max(zr, 0.06)), 0.13) * step(0.098, zr) * step(zr, 0.114);
      zcol = mix(zcol, mix(blood_col(0.55), bronze_lit * 1.45, 0.45), clamp(m1 + m2 + m3 + z_cusp * 0.55, 0.0, 1.0));
      let z_gem = smoothstep(0.021, 0.007, zr);
      let z_glint = pow(max(0.0, 1.0 - length(zc - vec2<f32>(-0.005, -0.006)) / 0.007), 3.0);
      zcol = mix(zcol, blood_col(1.10 * glow_p) + glint_white * z_glint * 0.72, z_gem);
      bloom_m = max(bloom_m, z_gem * 0.85);
      let z_bez_col = mix(iron_dark, iron_mid * 1.5 + bronze_dim * 1.1, z_lit) + silver_edge * z_sp * 0.65;
      zcol = mix(zcol, mix(z_bez_col, bronze_lit * 1.5, z_ticks), z_bez);
      zcol = mix(zcol, bronze_lit * 1.25, aa_stroke(zr - 0.119, 0.0014, px) + aa_stroke(zr - 0.098, 0.0013, px));
      col = mix(col, zcol, z_m);
    }
  }

  // B) Upper & Lower Gothic Keystone Shield Clasps.
  let cl_n = gothic_clasp(cp - vec2<f32>(0.0, -0.470), 0.062, px);
  let cl_s = gothic_clasp(cp - vec2<f32>(0.0, 0.476), 0.056, px);
  for (var ci = 0; ci < 2; ci = ci + 1) {
    let cl = select(cl_s, cl_n, ci == 0);
    if (cl.x > 0.001) {
      let cl_col = mix(iron_dark, iron_mid * 1.7 + bronze_dim * 1.1, cl.y);
      col = mix(col, cl_col, cl.x * 0.98);
      col = mix(col, mix(bronze_lit * 1.35, silver_edge * 0.7, 0.35), cl.z * 0.90);
      col = mix(col, blood_col(1.18 * glow_p), cl.w);
      bloom_m = max(bloom_m, cl.w * 0.78);
    }
  }

  // C) Integrated Upper-Right Lunar Phase Astrolabe Lug (connected with drop shadow!).
  let lug_r = vec2<f32>(0.362, -0.352);
  let lp = cp - lug_r;
  let lr = length(lp);
  if (lr < 0.088) {
    col = col * (1.0 - smoothstep(0.072, 0.052, length(lp - vec2<f32>(0.008, 0.011))) * 0.72);
    let lm = aa_fill(lr - 0.060, px);
    let l_bez = step(0.048, lr);
    let cres = aa_fill(max(length(lp) - 0.032, -(length(lp - vec2<f32>(-0.013, -0.007)) - 0.027)), px);
    let l_ticks = bm_aa_box_periodic((atan2(lp.y, lp.x) + BM_PI) / BM_TAU * 16.0, px * 16.0 / (BM_TAU * max(lr, 0.04)), 0.14) * l_bez;
    let l_col = mix(obsidian_void, mix(silver_edge * 0.56, iron_mid + bronze_dim * 0.85, l_bez), max(cres, l_bez));
    let l_fin = mix(l_col, bronze_lit * 1.25, l_ticks * 0.7);
    col = mix(col, mix(l_fin, blood_col(0.65), aa_stroke(lr - 0.048, 0.0012, px) + aa_stroke(lr - 0.059, 0.0013, px)), lm * 0.98);
  }

  // D) Integrated Lower-Left Vernier Escapement Dial (bronze bezel, mounting strut & shadow!).
  let lug_l = vec2<f32>(-0.368, 0.362);
  let strut_d = sd_seg(cp, normalize(lug_l) * 0.455, lug_l);
  col = mix(col, iron_mid + bronze_dim * 0.9, aa_fill(strut_d - 0.012, px) * step(length(cp), 0.51));
  let gp2 = cp - lug_l;
  let gr2 = length(gp2);
  if (gr2 < 0.082) {
    col = col * (1.0 - smoothstep(0.066, 0.046, length(gp2 - vec2<f32>(0.008, 0.011))) * 0.72);
    let ga = atan2(gp2.y, gp2.x) + t * 0.22 * speed;
    let teeth = bm_aa_box_periodic((ga + BM_PI) / BM_TAU * 12.0, px * 12.0 / (BM_TAU * max(gr2, 0.03)), 0.42);
    let gm = aa_fill(gr2 - 0.054, px);
    let g_rim = step(0.044, gr2);
    let g_gear = step(0.032, gr2) * step(gr2, 0.042) * teeth;
    let spokes = smoothstep(0.05, 0.01, abs(sin(ga * 2.0))) * step(gr2, 0.036);
    var gcol = mix(obsidian_void, bronze_dim * 1.45 + iron_mid * 1.2, clamp(g_gear + spokes, 0.0, 1.0));
    gcol = mix(gcol, iron_mid * 1.4 + bronze_dim * 0.9, g_rim);
    gcol = mix(gcol, bronze_lit * 1.15, aa_stroke(gr2 - 0.053, 0.0013, px) + aa_stroke(gr2 - 0.044, 0.0012, px));
    gcol = mix(gcol, blood_col(0.95 * glow_p), smoothstep(0.009, 0.003, gr2));
    col = mix(col, gcol, gm * 0.98);
  }

  // E) Bottom Foot Gothic Seal Medallion (subtle carved bronze & bloodstone 16-ray rosette).
  let fp = p - vec2<f32>(0.0, 0.818);
  let fr = length(fp);
  if (fr < 0.082) {
    let fa = atan2(fp.y, fp.x);
    let fm = aa_fill(fr - 0.066, px);
    let frays = pow(abs(cos(fa * 8.0 - t * 0.06 * speed)), 4.5) * smoothstep(0.018, 0.052, fr);
    var fcol = mix(iron_dark, blood_col(0.46) + bronze_dim * 0.65, frays);
    fcol = mix(fcol, bronze_lit * 1.15, aa_stroke(fr - 0.065, 0.0016, px) + aa_stroke(fr - 0.048, 0.0011, px) + aa_stroke(fr - 0.020, 0.0013, px));
    fcol = mix(fcol, blood_col(1.05 * glow_p), smoothstep(0.012, 0.003, fr));
    col = mix(col, fcol, fm * 0.98);
    bloom_m = max(bloom_m, smoothstep(0.014, 0.003, fr) * 0.72);
  }

  // =========================================================================
  // 7. ARCHITECTURAL WROUGHT-IRON TABLET FRAME & CORNER GUSSETS
  // =========================================================================
  let frame_m = smoothstep(0.032, 0.018, edge);
  let bevel_lit = smoothstep(0.036, 0.020, edge) * (0.35 + 0.65 * smoothstep(-0.35, 0.35, -p.x - p.y * 0.4));
  let frame_iron = mix(obsidian_void, iron_mid * 1.25 + bronze_dim * 0.55, bevel_lit);
  col = mix(col, frame_iron, frame_m * 0.96);
  let f_trim = aa_stroke(edge - 0.032, 0.0014, px) + aa_stroke(edge - 0.046, 0.0012, px) + aa_stroke(edge - 0.058, 0.0009, px);
  col = mix(col, mix(bronze_lit * 0.95, blood_col(0.45), 0.35), clamp(f_trim, 0.0, 1.0));

  // Crisp welded gothic quarter-arch gussets in all 4 tablet corners.
  let cq = vec2<f32>(0.5 - abs(p.x), half_h - abs(p.y));
  if (cq.x < 0.31 && cq.y < 0.31) {
    let cb = corner_bracket(cq, px);
    col = mix(col, iron_dark + bronze_dim * 0.42, cb.x * 0.96);
    col = mix(col, mix(bronze_lit * 1.28, silver_edge * 0.52, 0.30), cb.y * 0.90);
    col = mix(col, blood_col(1.05 * glow_p), cb.z);
    bloom_m = max(bloom_m, cb.z * 0.72);
  }

  // Subtle pinpoint rising arterial ember dust hugging lower smoke sanctuary only.
  if (p.y > 0.25) {
    for (var e = 0; e < 10; e = e + 1) {
      let ef = f32(e);
      let ex = (bm_hash21(vec2<f32>(ef, 11.4)) - 0.5) * 0.78;
      let ey_base = fract(bm_hash21(vec2<f32>(ef, 17.8)) - t * (0.04 + 0.02 * bm_hash21(vec2<f32>(ef, 5.2))) * speed);
      let ey = 0.85 - ey_base * 0.62;
      let ep = p - vec2<f32>(ex + 0.02 * sin(t * 1.4 * speed + ef * 2.7), ey);
      let tw = 0.45 + 0.55 * sin(t * 3.8 * speed + ef * 4.1);
      let spk = smoothstep(0.0046, 0.0009, length(ep)) * tw * smoothstep(0.28, 0.52, p.y);
      col = col + blood_col(2.4 * spk * glow_p);
      bloom_m = max(bloom_m, spk * 0.95);
    }
  }

  return vec4<f32>(max(col, vec3<f32>(0.0)), clamp(bloom_m, 0.0, 1.0));
}
