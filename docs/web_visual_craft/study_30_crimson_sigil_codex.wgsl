// SPDX-License-Identifier: MIT
// Study 30 — Crimson Sigil Codex (4x4 carved obsidian grimoire of 16 original procedural occult seals).
// Requires hdr-stdlib.wgsl (stdlib: true). Zero copied symbols, text, letters, logos, or watermarks.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0 (speed), p1 (ember_gain), p2 (pulse_contrast), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct QuadOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> QuadOut {
  var out: QuadOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

// ---------- Safe analytic 2D primitives ----------

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn sd_circ(p: vec2<f32>, c: vec2<f32>, r: f32) -> f32 {
  return abs(length(p - c) - r);
}

fn sd_disc(p: vec2<f32>, c: vec2<f32>, r: f32) -> f32 {
  return length(p - c) - r;
}

// Exact circular arc centered around angle mid_a with half-opening half_a in (0, PI].
fn sd_arc(p: vec2<f32>, c: vec2<f32>, r: f32, mid_a: f32, half_a: f32) -> f32 {
  let q = rot2(p - c, -mid_a + BM_PI * 0.5);
  let qa = vec2<f32>(abs(q.x), q.y);
  let sc = vec2<f32>(sin(half_a), cos(half_a));
  if (sc.y * qa.x > sc.x * qa.y) {
    return length(qa - sc * r);
  }
  return abs(length(qa) - r);
}

fn sd_box_fill(p: vec2<f32>, b: vec2<f32>) -> f32 {
  let d = abs(p) - b;
  return length(max(d, vec2<f32>(0.0))) + min(max(d.x, d.y), 0.0);
}

fn sd_box_line(p: vec2<f32>, b: vec2<f32>) -> f32 {
  return abs(sd_box_fill(p, b));
}

fn sd_diamond_fill(p: vec2<f32>, c: vec2<f32>, rx: f32, ry: f32) -> f32 {
  let q = abs(p - c);
  let irx = 1.0 / max(rx, 1e-4);
  let iry = 1.0 / max(ry, 1e-4);
  let k = q.x * irx + q.y * iry - 1.0;
  return k / max(length(vec2<f32>(irx, iry)), 1e-4);
}

fn sd_diamond(p: vec2<f32>, c: vec2<f32>, rx: f32, ry: f32) -> f32 {
  return abs(sd_diamond_fill(p, c, rx, ry));
}

fn sd_tri_edge(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  return min(sd_seg(p, a, b), min(sd_seg(p, b, c), sd_seg(p, c, a)));
}

fn sd_tri_fill(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  let e0 = b - a; let e1 = c - b; let e2 = a - c;
  let v0 = p - a; let v1 = p - b; let v2 = p - c;
  let pq0 = v0 - e0 * clamp(dot(v0, e0) / max(dot(e0, e0), 1e-6), 0.0, 1.0);
  let pq1 = v1 - e1 * clamp(dot(v1, e1) / max(dot(e1, e1), 1e-6), 0.0, 1.0);
  let pq2 = v2 - e2 * clamp(dot(v2, e2) / max(dot(e2, e2), 1e-6), 0.0, 1.0);
  let s = sign(e0.x * e2.y - e0.y * e2.x);
  let d = min(
    min(vec2<f32>(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
        vec2<f32>(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
        vec2<f32>(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x))
  );
  return -sqrt(max(d.x, 0.0)) * sign(d.y);
}

fn sd_eq_tri(p: vec2<f32>, r: f32, inv: f32) -> f32 {
  let y_sign = select(1.0, -1.0, inv > 0.5);
  let a = vec2<f32>(0.0, y_sign * r);
  let b = vec2<f32>(-r * 0.8660254, -y_sign * r * 0.5);
  let c = vec2<f32>( r * 0.8660254, -y_sign * r * 0.5);
  return sd_tri_edge(p, a, b, c);
}

fn sd_crescent_fill(p: vec2<f32>, c: vec2<f32>, r_out: f32, r_in: f32, cut_off: vec2<f32>) -> f32 {
  return max(sd_disc(p, c, r_out), -sd_disc(p, c + cut_off, r_in));
}

fn sd_eye(p: vec2<f32>, c: vec2<f32>, w: f32, h: f32) -> vec2<f32> {
  let q = abs(p - c);
  let sep = (w * w - h * h) / max(2.0 * h, 1e-4);
  let r_arc = h + sep;
  let inside = length(q + vec2<f32>(0.0, sep)) - r_arc;
  let lid = abs(inside);
  let lid_clip = select(length(q - vec2<f32>(w, 0.0)), lid, q.x <= w * 1.02 && inside <= 0.04);
  let iris = min(sd_circ(p, c, h * 0.86), sd_circ(p, c, h * 0.54));
  let pupil = sd_diamond_fill(p, c, h * 0.14, h * 0.60);
  return vec2<f32>(min(lid_clip, iris), pupil);
}

// Symmetric pointed spear/arrow head anchored at base, pointing along unit dir.
fn sd_arrow_fill(p: vec2<f32>, base: vec2<f32>, dir: vec2<f32>, len: f32, wid: f32) -> f32 {
  let nrm = vec2<f32>(-dir.y, dir.x);
  let tip = base + dir * len;
  let lft = base + nrm * wid - dir * (len * 0.18);
  let rgt = base - nrm * wid - dir * (len * 0.18);
  return sd_tri_fill(p, tip, lft, rgt);
}

fn sd_ring_ticks(p: vec2<f32>, r_mid: f32, half_len: f32, count: f32, phase: f32) -> f32 {
  let seg = BM_TAU / count;
  let a = atan2(p.y, p.x) + phase;
  let ia = (fract(a / seg + 0.5) - 0.5) * seg;
  let rp = vec2<f32>(cos(ia), sin(ia)) * length(p);
  return sd_seg(rp, vec2<f32>(r_mid - half_len, 0.0), vec2<f32>(r_mid + half_len, 0.0));
}

fn sd_ring_dots(p: vec2<f32>, r: f32, count: f32, dot_r: f32, phase: f32) -> f32 {
  let seg = BM_TAU / count;
  let a = atan2(p.y, p.x) + phase;
  let ia = (fract(a / seg + 0.5) - 0.5) * seg;
  let rp = vec2<f32>(cos(ia), sin(ia)) * length(p);
  return length(rp - vec2<f32>(r, 0.0)) - dot_r;
}

// Purely geometric horological collar notches (alternating long/short ticks, lozenges, paired bars, dots).
// Zero alphabet characters or copied script!
fn sd_astrolabe_band(p: vec2<f32>, r_mid: f32, half_h: f32, count: f32, seed: f32, phase: f32) -> f32 {
  let seg = BM_TAU / count;
  let a = atan2(p.y, p.x) + phase;
  let idx = floor(a / seg + 0.5);
  let ia = (fract(a / seg + 0.5) - 0.5) * seg;
  let rp = vec2<f32>(cos(ia), sin(ia)) * length(p);
  let q = rp - vec2<f32>(r_mid, 0.0);
  let h = bm_hash21(vec2<f32>(idx + 17.0, seed * 19.3));
  let long_tick = sd_seg(q, vec2<f32>(-half_h * 0.95, 0.0), vec2<f32>(half_h * 0.95, 0.0));
  let short_tick = sd_seg(q, vec2<f32>(-half_h * 0.50, 0.0), vec2<f32>(half_h * 0.50, 0.0));
  let twin_tick = min(
    sd_seg(q, vec2<f32>(-half_h * 0.72, -half_h * 0.36), vec2<f32>(half_h * 0.72, -half_h * 0.36)),
    sd_seg(q, vec2<f32>(-half_h * 0.72,  half_h * 0.36), vec2<f32>(half_h * 0.72,  half_h * 0.36))
  );
  let lozenge = sd_diamond(q, vec2<f32>(0.0), half_h * 0.62, half_h * 0.44);
  let bead = length(q) - half_h * 0.28;
  let mod_idx = fract(idx * 0.25);
  var d = short_tick;
  if (mod_idx < 0.05) { d = lozenge; }
  else if (mod_idx < 0.30) { d = twin_tick; }
  else if (mod_idx < 0.55) { d = select(long_tick, bead, h > 0.55); }
  else { d = select(short_tick, long_tick, h > 0.62); }
  let present = step(0.10, fract(h * 5.71));
  return select(1.0, d, present > 0.5);
}

// =========================================================================
// 16 Wholly Original Procedural Occult Sigils (zero copied logos/text/hooks)
// Returns vec4(d_bone, d_fine, d_solid, energy_coord)
// Local cell coords p in [-1, 1]^2, +Y pointing UP.
// =========================================================================

// S0 (0,0): The Sovereign Spire — Triangle-Crest Mandala with Lyre Chalice
fn sigil_00(p_in: vec2<f32>, t: f32) -> vec4<f32> {
  let p = p_in * 1.07;
  let mx = vec2<f32>(abs(p.x), p.y);
  let ctr = vec2<f32>(0.0, -0.07);
  var bone = sd_circ(p, ctr, 0.70);
  bone = min(bone, sd_circ(p, ctr, 0.60));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, 0.80), vec2<f32>(-0.74, -0.49), vec2<f32>(0.74, -0.49)));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, 0.65), vec2<f32>(-0.62, -0.41), vec2<f32>(0.62, -0.41)));
  bone = min(bone, sd_seg(mx, vec2<f32>(0.0, -0.49), vec2<f32>(0.80, -0.49)));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.86), 0.052);
  fine = min(fine, sd_circ(mx, vec2<f32>(0.82, -0.49), 0.040));
  fine = min(fine, sd_circ(p, ctr, 0.34));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.04), 0.20));
  fine = min(fine, sd_seg(p, vec2<f32>(0.0, 0.65), vec2<f32>(0.0, -0.66)));
  fine = min(fine, sd_arc(p, vec2<f32>(0.0, -0.22), 0.26, -BM_PI * 0.5, 1.15));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, 0.35), vec2<f32>(0.21, -0.22)));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.09, 0.14), vec2<f32>(0.09, -0.22)));
  fine = min(fine, sd_diamond(p, ctr, 0.11, 0.16));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.25, -0.33), 0.092));
  fine = min(fine, sd_astrolabe_band(p - ctr, 0.65, 0.025, 36.0, 1.0, t * 0.08));
  fine = min(fine, sd_ring_ticks(p - ctr, 0.56, 0.020, 24.0, -t * 0.06));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.04), 0.032);
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.86), 0.020));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.50, -0.49), 0.022));
  return vec4<f32>(bone, fine, solid, atan2(p.y + 0.07, p.x) + length(p) * 2.2);
}

// S1 (0,1): The Astrolabe Octad — Double Ring + Octagram Star & Compass Rose
fn sigil_01(p: vec2<f32>, t: f32) -> vec4<f32> {
  var bone = sd_circ(p, vec2<f32>(0.0), 0.70);
  bone = min(bone, sd_circ(p, vec2<f32>(0.0), 0.575));
  bone = min(bone, sd_box_line(p, vec2<f32>(0.405)));
  bone = min(bone, sd_box_line(rot2(p, BM_PI * 0.25), vec2<f32>(0.405)));
  var fine = sd_circ(p, vec2<f32>(0.0), 0.405);
  fine = min(fine, sd_circ(p, vec2<f32>(0.0), 0.26));
  fine = min(fine, sd_box_line(p, vec2<f32>(0.185)));
  let rp = abs(p);
  fine = min(fine, sd_seg(rp, vec2<f32>(0.11, 0.0), vec2<f32>(0.575, 0.0)));
  fine = min(fine, sd_seg(rp, vec2<f32>(0.0, 0.11), vec2<f32>(0.0, 0.575)));
  let r45 = abs(rot2(p, BM_PI * 0.25));
  fine = min(fine, sd_seg(r45, vec2<f32>(0.17, 0.0), vec2<f32>(0.575, 0.0)));
  fine = min(fine, sd_seg(r45, vec2<f32>(0.0, 0.17), vec2<f32>(0.0, 0.575)));
  fine = min(fine, sd_astrolabe_band(p, 0.638, 0.031, 32.0, 2.0, -t * 0.07));
  fine = min(fine, sd_ring_dots(p, 0.535, 8.0, 0.019, BM_PI * 0.125));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0), 0.13, 0.13));
  fine = min(fine, sd_circ(rp, vec2<f32>(0.23, 0.23), 0.064));
  var solid = sd_ring_dots(p, 0.70, 8.0, 0.018, 0.0);
  solid = min(solid, sd_disc(p, vec2<f32>(0.0), 0.038));
  return vec4<f32>(bone, fine, solid, atan2(p.y, p.x) * 2.0);
}

// S2 (0,2): The Broken Halo Spire — Clean Segmented Outer Ring & Piercing Lance
fn sigil_02(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_arc(p, vec2<f32>(0.0), 0.67, BM_PI * 0.5, 0.92);
  bone = min(bone, sd_arc(p, vec2<f32>(0.0), 0.67, -BM_PI * 0.16, 0.66));
  bone = min(bone, sd_arc(p, vec2<f32>(0.0), 0.67, BM_PI * 1.16, 0.66));
  bone = min(bone, sd_arc(p, vec2<f32>(0.0), 0.57, -BM_PI * 0.5, 1.38));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.78), vec2<f32>(0.0, -0.80)));
  bone = min(bone, sd_seg(mx, vec2<f32>(0.0, -0.62), vec2<f32>(0.38, 0.48)));
  bone = min(bone, sd_seg(mx, vec2<f32>(0.0, 0.44), vec2<f32>(0.50, -0.34)));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.36), 0.115);
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, -0.64), 0.080));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.42, 0.52), 0.056));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.55, -0.38), 0.048));
  fine = min(fine, sd_arc(p, vec2<f32>(0.0), 0.46, BM_PI * 0.5, 0.88));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, 0.04), 0.15, 0.28));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, -0.18), vec2<f32>(0.34, 0.02)));
  fine = min(fine, sd_ring_ticks(p, 0.71, 0.022, 20.0, t * 0.05));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.36), 0.040);
  solid = min(solid, sd_disc(mx, vec2<f32>(0.42, 0.52), 0.022));
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(0.0, -0.74), vec2<f32>(0.0, -1.0), 0.11, 0.044));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.79), 0.026));
  return vec4<f32>(bone, fine, solid, p.y * 2.5 + atan2(p.y, p.x));
}

// S3 (0,3): The Hex-Vault Wheel — Six-Point Star Astrolabe with Cardinal Anchors
fn sigil_03(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_circ(p, vec2<f32>(0.0), 0.70);
  bone = min(bone, sd_circ(p, vec2<f32>(0.0), 0.585));
  bone = min(bone, sd_eq_tri(p, 0.575, 0.0));
  bone = min(bone, sd_eq_tri(p, 0.575, 1.0));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, -0.70), vec2<f32>(0.0, 0.70)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.70, 0.03), vec2<f32>(0.70, 0.03)));
  var fine = sd_circ(p, vec2<f32>(0.0), 0.28);
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0), 0.28, 0.28));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.28, 0.49), vec2<f32>(0.49, -0.25)));
  fine = min(fine, sd_astrolabe_band(p, 0.642, 0.028, 36.0, 4.0, t * 0.06));
  fine = min(fine, sd_ring_dots(p, 0.575, 6.0, 0.022, BM_PI * 0.5));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.23, 0.30), 0.072));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.23, -0.30), 0.072));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, 0.0), vec2<f32>(0.40, -0.23)));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.03), 0.036);
  solid = min(solid, sd_ring_dots(p, 0.70, 12.0, 0.015, 0.0));
  return vec4<f32>(bone, fine, solid, atan2(p.y, p.x) * 3.0);
}

// S4 (1,0): The Eclipse Chalice — Bold Crescent Moon & Twin Pendulums
fn sigil_04(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_circ(p, vec2<f32>(0.0), 0.70);
  bone = min(bone, sd_circ(p, vec2<f32>(0.0), 0.58));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, -0.56), vec2<f32>(-0.46, 0.14), vec2<f32>(0.46, 0.14)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.56), vec2<f32>(0.0, -0.58)));
  var solid = sd_crescent_fill(p, vec2<f32>(0.0, 0.33), 0.14, 0.102, vec2<f32>(0.0, 0.066));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.36), 0.032));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.33), 0.185);
  fine = min(fine, sd_circ(mx, vec2<f32>(0.33, -0.23), 0.16));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.33, -0.23), 0.085));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.33, 0.23), vec2<f32>(0.33, -0.07)));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, -0.10), 0.115, 0.155));
  fine = min(fine, sd_astrolabe_band(p, 0.64, 0.028, 36.0, 5.0, -t * 0.06));
  fine = min(fine, sd_ring_ticks(p, 0.54, 0.018, 24.0, 0.0));
  fine = min(fine, sd_arc(p, vec2<f32>(0.0, -0.23), 0.26, -BM_PI * 0.5, 0.85));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.33, -0.23), 0.024));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.10), 0.028));
  return vec4<f32>(bone, fine, solid, atan2(p.y, p.x) + p.y * 1.4);
}

// S5 (1,1): The Tri-Crucible Balance — Equilateral Triangle & Three Harmonic Orbs
fn sigil_05(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_circ(p, vec2<f32>(0.0), 0.70);
  bone = min(bone, sd_circ(p, vec2<f32>(0.0), 0.59));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, 0.56), vec2<f32>(-0.52, -0.33), vec2<f32>(0.52, -0.33)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.54), vec2<f32>(0.0, -0.54)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.21, -0.37), vec2<f32>(0.21, -0.37)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.33, 0.02), vec2<f32>(0.33, 0.02)));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.33), 0.132);
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.33), 0.070));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.27, -0.13), 0.138));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.27, -0.13), 0.076));
  fine = min(fine, sd_arc(mx, vec2<f32>(0.27, -0.35), 0.175, BM_PI * 0.5, 1.35));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, -0.02), 0.10));
  fine = min(fine, sd_astrolabe_band(p, 0.645, 0.026, 40.0, 6.0, t * 0.05));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, -0.54), vec2<f32>(0.17, -0.43)));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.33), 0.024);
  solid = min(solid, sd_disc(mx, vec2<f32>(0.27, -0.13), 0.024));
  solid = min(solid, sd_diamond_fill(p, vec2<f32>(0.0, -0.37), 0.048, 0.048));
  return vec4<f32>(bone, fine, solid, length(p) * 3.0 - atan2(p.y, p.x));
}

// S6 (1,2): The Nested Gear-Orrery — Trefoil Rings & Radiant Compass Eye
fn sigil_06(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_circ(p, vec2<f32>(0.0), 0.70);
  bone = min(bone, sd_circ(p, vec2<f32>(0.0), 0.58));
  bone = min(bone, sd_circ(p, vec2<f32>(0.0, 0.24), 0.25));
  bone = min(bone, sd_circ(mx, vec2<f32>(0.21, -0.13), 0.25));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.62), vec2<f32>(0.0, -0.62)));
  var fine = sd_circ(p, vec2<f32>(0.0), 0.135);
  fine = min(fine, sd_eq_tri(p, 0.54, 0.0));
  fine = min(fine, sd_eq_tri(p, 0.54, 1.0));
  fine = min(fine, sd_ring_ticks(p, 0.52, 0.032, 12.0, 0.0));
  fine = min(fine, sd_astrolabe_band(p, 0.64, 0.028, 36.0, 7.0, -t * 0.07));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.24), 0.105));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.21, -0.13), 0.105));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, 0.02), 0.17, 0.25));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.0), 0.032);
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.24), 0.024));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.21, -0.13), 0.024));
  solid = min(solid, sd_ring_dots(p, 0.70, 6.0, 0.019, BM_PI * 0.5));
  return vec4<f32>(bone, fine, solid, atan2(p.y, p.x) * 2.0 + length(p) * 2.0);
}

// S7 (1,3): The Inverted Fang-Delta — Downward Barbed Triangle & Intersecting Vesica
fn sigil_07(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_tri_edge(p, vec2<f32>(0.0, -0.70), vec2<f32>(-0.67, 0.48), vec2<f32>(0.67, 0.48));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, -0.53), vec2<f32>(-0.52, 0.37), vec2<f32>(0.52, 0.37)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.72), vec2<f32>(0.0, -0.78)));
  bone = min(bone, sd_seg(mx, vec2<f32>(0.0, 0.48), vec2<f32>(0.73, 0.48)));
  // Intersecting geometric almond/diamond rings (avoids owl-eye pareidolia!)
  var fine = sd_circ(p, vec2<f32>(0.0, 0.14), 0.24);
  fine = min(fine, sd_diamond(mx, vec2<f32>(0.20, 0.18), 0.12, 0.14));
  fine = min(fine, sd_tri_edge(p, vec2<f32>(0.0, 0.35), vec2<f32>(-0.24, -0.05), vec2<f32>(0.24, -0.05)));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, -0.19), 0.15, 0.22));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, -0.44), vec2<f32>(0.42, 0.14)));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.16, 0.37), vec2<f32>(0.16, 0.48)));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.36, 0.37), vec2<f32>(0.36, 0.48)));
  fine = min(fine, sd_ring_dots(p - vec2<f32>(0.0, 0.14), 0.17, 6.0, 0.015, t * 0.05));
  var solid = sd_arrow_fill(p, vec2<f32>(0.0, 0.64), vec2<f32>(0.0, 1.0), 0.19, 0.088);
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(0.0, -0.66), vec2<f32>(0.0, -1.0), 0.19, 0.088));
  let fdir = normalize(vec2<f32>(0.82, -0.46));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.40, -0.05), fdir, 0.20, 0.082));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.28, -0.26), fdir, 0.17, 0.068));
  solid = min(solid, sd_diamond_fill(p, vec2<f32>(0.0, 0.14), 0.042, 0.062));
  return vec4<f32>(bone, fine, solid, p.y * 3.0);
}

// S8 (2,0): The Chime Organ — Seven Vertical Needle-Spars & Suspended Rings
fn sigil_08(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_seg(p, vec2<f32>(-0.70, -0.04), vec2<f32>(0.70, -0.04));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.58, 0.08), vec2<f32>(0.58, 0.08)));
  var fine = 1e4;
  var solid = 1e4;
  let xs = array<f32, 4>(0.0, 0.17, 0.34, 0.51);
  let y_top = array<f32, 4>(0.55, 0.48, 0.40, 0.32);
  let y_bot = array<f32, 4>(-0.44, -0.38, -0.38, -0.32);
  for (var i = 0; i < 4; i = i + 1) {
    let x = xs[i];
    let yt = y_top[i];
    let yb = y_bot[i];
    bone = min(bone, sd_seg(mx, vec2<f32>(x, yt), vec2<f32>(x, yb)));
    solid = min(solid, sd_diamond_fill(mx, vec2<f32>(x, yt + 0.04), 0.032, 0.052));
    if (i <= 2) {
      fine = min(fine, sd_circ(mx, vec2<f32>(x, yb - 0.072), 0.068));
      solid = min(solid, sd_disc(mx, vec2<f32>(x, yb - 0.072), 0.018));
    } else {
      fine = min(fine, sd_diamond(mx, vec2<f32>(x, yb - 0.058), 0.052, 0.052));
    }
  }
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, 0.65), vec2<f32>(0.40, 0.65)));
  fine = min(fine, sd_arc(mx, vec2<f32>(0.59, -0.02), 0.11, -BM_PI * 0.5, 1.4));
  fine = min(fine, sd_seg(p, vec2<f32>(-0.44, -0.62), vec2<f32>(0.44, -0.62)));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.08, -0.67), 0.016));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.26, -0.67), 0.016));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.44, -0.67), 0.016));
  return vec4<f32>(bone, fine, solid, p.x * 4.5 + sin(t * 1.4));
}

// S9 (2,1): The Severed Eclipse Key — Calligraphic Sculpted Crescent & Ward Key
fn sigil_09(p: vec2<f32>, t: f32) -> vec4<f32> {
  // Sculpted tapered crescent shell with variable blade weight
  var solid = sd_crescent_fill(p, vec2<f32>(-0.02, -0.02), 0.57, 0.525, vec2<f32>(0.07, -0.04));
  var bone = sd_arc(p, vec2<f32>(0.0, -0.02), 0.56, -BM_PI * 0.25, 0.85);
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.72), vec2<f32>(0.0, -0.74)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.44, 0.04), vec2<f32>(0.44, 0.04)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.33), vec2<f32>(0.50, 0.33)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.52, -0.22), vec2<f32>(0.0, -0.22)));
  var fine = sd_circ(p, vec2<f32>(0.0, -0.02), 0.24);
  fine = min(fine, sd_circ(p, vec2<f32>(-0.32, -0.08), 0.10));
  fine = min(fine, sd_circ(p, vec2<f32>(0.32, 0.18), 0.10));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, 0.55), 0.11, 0.15));
  fine = min(fine, sd_seg(p, vec2<f32>(0.36, 0.33), vec2<f32>(0.36, 0.21)));
  fine = min(fine, sd_seg(p, vec2<f32>(0.48, 0.33), vec2<f32>(0.48, 0.18)));
  fine = min(fine, sd_seg(p, vec2<f32>(-0.38, -0.22), vec2<f32>(-0.38, -0.08)));
  fine = min(fine, sd_arc(p, vec2<f32>(0.0, -0.02), 0.65, BM_PI * 0.5, 0.50));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.02), 0.050));
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(0.0, -0.64), vec2<f32>(0.0, -1.0), 0.13, 0.062));
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(-0.52, 0.04), vec2<f32>(-1.0, 0.0), 0.13, 0.054));
  solid = min(solid, sd_arrow_fill(p, vec2<f32>( 0.52, 0.04), vec2<f32>( 1.0, 0.0), 0.13, 0.054));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.74), 0.028));
  return vec4<f32>(bone, fine, solid, atan2(p.y, p.x) + t * 0.1);
}

// S10 (2,2): The Maltese Crucible Cross — Strictly Symmetric Flared Cross & Side Bowls
fn sigil_10(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  let q = abs(p);
  var bone = sd_seg(q, vec2<f32>(0.0), vec2<f32>(0.45, 0.45));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.66), vec2<f32>(0.0, -0.68)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.64, 0.0), vec2<f32>(0.64, 0.0)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.48, 0.45), vec2<f32>(0.48, 0.45)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.44, -0.44), vec2<f32>(0.44, -0.44)));
  var fine = sd_arc(mx, vec2<f32>(0.45, 0.0), 0.22, 0.0, 1.32);
  fine = min(fine, sd_arc(mx, vec2<f32>(0.45, 0.0), 0.155, 0.0, 1.12));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.45), 0.205));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.45), 0.13));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, -0.44), 0.195));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, -0.44), 0.12));
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0), 0.15, 0.15));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0), 0.080));
  fine = min(fine, sd_tri_edge(p, vec2<f32>(0.0, -0.09), vec2<f32>(-0.44, -0.44), vec2<f32>(0.44, -0.44)));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.0), 0.030);
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.45), 0.030));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.44), 0.028));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.45, 0.0), 0.024));
  return vec4<f32>(bone, fine, solid, abs(atan2(p.y, p.x)) * 2.0 + sin(t * 0.5));
}

// S11 (2,3): The Celestial Chalice Staff — Wide Lower Crescent Bow & Spear Lance (no "8" read!)
fn sigil_11(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  // Open upward chalice-crescent bowl over wide tilted spear lance
  var bone = sd_arc(p, vec2<f32>(0.0, 0.22), 0.36, BM_PI * 0.5, 1.85);
  bone = min(bone, sd_arc(p, vec2<f32>(0.0, -0.18), 0.50, -BM_PI * 0.5, 1.48));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.78), vec2<f32>(0.0, -0.78)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.62, -0.06), vec2<f32>(0.62, -0.06)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.56, -0.56), vec2<f32>(0.48, 0.42)));
  var fine = sd_circ(p, vec2<f32>(0.0, -0.06), 0.145);
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, 0.28), 0.12, 0.20));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.34, 0.42), vec2<f32>(0.34, -0.26)));
  fine = min(fine, sd_arc(p, vec2<f32>(0.0, -0.18), 0.58, -BM_PI * 0.5, 0.88));
  fine = min(fine, sd_ring_dots(p - vec2<f32>(0.0, -0.18), 0.50, 8.0, 0.016, t * 0.04));
  var solid = sd_disc(p, vec2<f32>(0.0, -0.06), 0.040);
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(-0.48, -0.49), normalize(vec2<f32>(-1.0, -1.0)), 0.14, 0.056));
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(0.0, 0.68), vec2<f32>(0.0, 1.0), 0.12, 0.048));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.62, -0.06), 0.026));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.78), 0.028));
  return vec4<f32>(bone, fine, solid, length(p) * 2.5 - p.y);
}

// S12 (3,0): The Twin-Tower Monolith — Sawtooth Spires & Central Starburst Halo
fn sigil_12(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_seg(mx, vec2<f32>(0.40, 0.54), vec2<f32>(0.40, -0.56));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.58, -0.25), vec2<f32>(0.58, -0.25)));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.52, -0.42), vec2<f32>(0.52, -0.42)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.70), vec2<f32>(0.0, -0.74)));
  bone = min(bone, sd_arc(p, vec2<f32>(0.0, 0.14), 0.40, BM_PI * 0.5, 1.48));
  bone = min(bone, sd_circ(p, vec2<f32>(0.0, 0.14), 0.24));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.14), 0.155);
  fine = min(fine, sd_ring_ticks(p - vec2<f32>(0.0, 0.14), 0.092, 0.062, 8.0, t * 0.12));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, -0.57), 0.145));
  fine = min(fine, sd_tri_edge(p, vec2<f32>(0.0, -0.70), vec2<f32>(-0.13, -0.49), vec2<f32>(0.13, -0.49)));
  var solid = sd_arrow_fill(mx, vec2<f32>(0.40, 0.50), vec2<f32>(0.0, 1.0), 0.15, 0.068);
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.40, 0.21), vec2<f32>(1.0, 0.0), 0.15, 0.062));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.40, -0.02), vec2<f32>(1.0, 0.0), 0.17, 0.068));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.40, -0.33), vec2<f32>(1.0, -0.5), 0.16, 0.064));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.40, -0.54), vec2<f32>(0.0, -1.0), 0.11, 0.050));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.14), 0.028));
  solid = min(solid, sd_diamond_fill(p, vec2<f32>(0.0, 0.70), 0.040, 0.058));
  return vec4<f32>(bone, fine, solid, abs(p.y) * 2.8 + abs(p.x));
}

// S13 (3,1): The Ocular Chalice Fork — All-Seeing Eye in Trident Cup
fn sigil_13(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_arc(p, vec2<f32>(0.0, 0.26), 0.42, -BM_PI * 0.5, 1.48);
  bone = min(bone, sd_seg(mx, vec2<f32>(0.42, 0.26), vec2<f32>(0.48, 0.45)));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.68), vec2<f32>(0.0, -0.74)));
  bone = min(bone, sd_arc(p, vec2<f32>(0.0, -0.53), 0.32, BM_PI * 0.5, 1.28));
  let eye = sd_eye(p, vec2<f32>(0.0, 0.04), 0.255, 0.14);
  var fine = eye.x;
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.04), 0.265));
  fine = min(fine, sd_ring_ticks(p - vec2<f32>(0.0, 0.04), 0.11, 0.028, 12.0, t * 0.09));
  fine = min(fine, sd_seg(p, vec2<f32>(-0.26, -0.21), vec2<f32>(0.26, -0.21)));
  var solid = eye.y;
  solid = min(solid, sd_tri_fill(p, vec2<f32>(0.0, 0.60), vec2<f32>(-0.095, 0.73), vec2<f32>(0.095, 0.73)));
  solid = min(solid, sd_tri_fill(p, vec2<f32>(0.0, 0.60), vec2<f32>(-0.075, 0.48), vec2<f32>(0.075, 0.48)));
  solid = min(solid, sd_arrow_fill(mx, vec2<f32>(0.46, 0.43), normalize(vec2<f32>(0.5, 1.0)), 0.105, 0.052));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.30, -0.57), 0.034));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.74), 0.038));
  return vec4<f32>(bone, fine, solid, length(p - vec2<f32>(0.0, 0.04)) * 3.8);
}

// S14 (3,2): The Winged Diamond Scepter — Completely redesigned stacked diamond astrolabe spear (ZERO "$" read!)
fn sigil_14(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  // Central vertical spire with flanking crescent wings & triple diamond seal collar
  var bone = sd_seg(p, vec2<f32>(0.0, 0.76), vec2<f32>(0.0, -0.78));
  bone = min(bone, sd_diamond(p, vec2<f32>(0.0, 0.24), 0.30, 0.24));
  bone = min(bone, sd_diamond(p, vec2<f32>(0.0, -0.18), 0.24, 0.24));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.48, 0.04), vec2<f32>(0.48, 0.04)));
  bone = min(bone, sd_arc(mx, vec2<f32>(0.0, 0.04), 0.50, 0.0, 0.92));
  // Feathered symmetric geometric chevron ribs flanking the spine
  var fine = sd_seg(mx, vec2<f32>(0.0, 0.52), vec2<f32>(0.38, 0.24));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, -0.46), vec2<f32>(0.36, -0.18)));
  fine = min(fine, sd_circ(p, vec2<f32>(0.0, 0.04), 0.145));
  fine = min(fine, sd_circ(mx, vec2<f32>(0.36, 0.04), 0.072));
  fine = min(fine, sd_ring_dots(p, 0.58, 12.0, 0.015, t * 0.05));
  fine = min(fine, sd_ring_ticks(p, 0.64, 0.022, 16.0, BM_PI * 0.0625));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, 0.36), vec2<f32>(0.18, 0.36)));
  var solid = sd_arrow_fill(p, vec2<f32>(0.0, 0.64), vec2<f32>(0.0, 1.0), 0.17, 0.068);
  solid = min(solid, sd_arrow_fill(p, vec2<f32>(0.0, -0.64), vec2<f32>(0.0, -1.0), 0.18, 0.054));
  solid = min(solid, sd_diamond_fill(p, vec2<f32>(0.0, 0.04), 0.050, 0.065));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.48, 0.04), 0.026));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.24), 0.024));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.18), 0.024));
  return vec4<f32>(bone, fine, solid, abs(p.y) * 3.0 + atan2(p.y, p.x) * 0.5);
}

// S15 (3,3): The Crowned Hourglass Caduceus — Apex Eye-Triangle & Winged Gothic Cusps
fn sigil_15(p: vec2<f32>, t: f32) -> vec4<f32> {
  let mx = vec2<f32>(abs(p.x), p.y);
  var bone = sd_seg(mx, vec2<f32>(0.0, 0.08), vec2<f32>(0.54, 0.52));
  bone = min(bone, sd_seg(p, vec2<f32>(0.0, 0.70), vec2<f32>(0.0, -0.74)));
  bone = min(bone, sd_tri_edge(p, vec2<f32>(0.0, 0.74), vec2<f32>(-0.19, 0.42), vec2<f32>(0.19, 0.42)));
  bone = min(bone, sd_circ(p, vec2<f32>(0.0, 0.06), 0.205));
  // Crisp outward gothic winged cusps instead of pretzel loops
  bone = min(bone, sd_arc(mx, vec2<f32>(0.42, -0.22), 0.24, BM_PI * 0.85, 1.35));
  bone = min(bone, sd_seg(p, vec2<f32>(-0.44, -0.44), vec2<f32>(0.44, -0.44)));
  bone = min(bone, sd_circ(p, vec2<f32>(0.0, -0.65), 0.115));
  var fine = sd_circ(p, vec2<f32>(0.0, 0.06), 0.125);
  fine = min(fine, sd_diamond(p, vec2<f32>(0.0, 0.06), 0.21, 0.32));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.19, 0.42), vec2<f32>(0.50, 0.17)));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.0, -0.44), vec2<f32>(0.32, -0.58)));
  fine = min(fine, sd_seg(mx, vec2<f32>(0.24, -0.10), vec2<f32>(0.46, -0.10)));
  fine = min(fine, sd_ring_dots(p - vec2<f32>(0.0, 0.06), 0.29, 8.0, 0.014, -t * 0.06));
  var solid = sd_disc(p, vec2<f32>(0.0, 0.54), 0.028);
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, 0.06), 0.032));
  solid = min(solid, sd_disc(mx, vec2<f32>(0.54, 0.52), 0.022));
  solid = min(solid, sd_diamond_fill(mx, vec2<f32>(0.44, -0.44), 0.040, 0.040));
  solid = min(solid, sd_disc(p, vec2<f32>(0.0, -0.65), 0.026));
  return vec4<f32>(bone, fine, solid, length(p) * 3.0 + atan2(p.y, p.x));
}

fn eval_sigil(id: i32, p: vec2<f32>, t: f32) -> vec4<f32> {
  switch (id) {
    case 0:  { return sigil_00(p, t); }
    case 1:  { return sigil_01(p, t); }
    case 2:  { return sigil_02(p, t); }
    case 3:  { return sigil_03(p, t); }
    case 4:  { return sigil_04(p, t); }
    case 5:  { return sigil_05(p, t); }
    case 6:  { return sigil_06(p, t); }
    case 7:  { return sigil_07(p, t); }
    case 8:  { return sigil_08(p, t); }
    case 9:  { return sigil_09(p, t); }
    case 10: { return sigil_10(p, t); }
    case 11: { return sigil_11(p, t); }
    case 12: { return sigil_12(p, t); }
    case 13: { return sigil_13(p, t); }
    case 14: { return sigil_14(p, t); }
    default: { return sigil_15(p, t); }
  }
}

// =========================================================================
// Main Codex Pass: Carved Smoked-Obsidian 4x4 Tablet + Molten Crimson Grooves
// =========================================================================

@fragment
fn fs_codex(in: QuadOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let uv = in.uv;
  let speed = max(u.u1.x, 0.0);
  let t = u.u0.x * speed;

  // Museum-proportioned 4x4 grid matching 9:10 plate with quiet obsidian void borders
  let pad_x = 0.024;
  let pad_y = 0.032;
  let grid_uv = (uv - vec2<f32>(pad_x, pad_y)) / vec2<f32>(1.0 - 2.0 * pad_x, 1.0 - 2.0 * pad_y);
  let in_tablet = step(0.0, grid_uv.x) * step(grid_uv.x, 1.0) * step(0.0, grid_uv.y) * step(grid_uv.y, 1.0);

  let cell_f = clamp(floor(grid_uv * 4.0), vec2<f32>(0.0), vec2<f32>(3.0));
  let col_i = i32(cell_f.x);
  let row_i = i32(cell_f.y);
  let cell_id = row_i * 4 + col_i;

  // Square aspect-corrected local coords in [-1, 1]^2, +Y UP inside every seal, graceful breathing margin
  let raw_local = fract(grid_uv * 4.0) * 2.0 - 1.0;
  let cell_asp = (res.x * (1.0 - 2.0 * pad_x)) / max(res.y * (1.0 - 2.0 * pad_y), 1.0);
  let p = vec2<f32>(raw_local.x * min(cell_asp, 1.0) / 0.87, -raw_local.y * min(1.0 / cell_asp, 1.0) / 0.87) * 1.02;

  // Analytic pixel size in local cell units (branch-free, 100% Metal WebGPU safe!)
  let px_uv = vec2<f32>(1.0) / res;
  let px_cell = max(px_uv.x * (8.0 / (1.0 - 2.0 * pad_x)), px_uv.y * (8.0 / (1.0 - 2.0 * pad_y)));

  // Tactile volcanic obsidian slate grain, subtle diagonal fissures, & directional brushed stone
  let stone_uv = uv * vec2<f32>(13.5, 15.0);
  let grain_fine = bm_vnoise(stone_uv * 14.0 + vec2<f32>(3.7, 9.1));
  let grain_macro = bm_fbm4(stone_uv * 1.35 + vec2<f32>(1.4, 2.8));
  let brushed = bm_vnoise(vec2<f32>(uv.x * 240.0 + uv.y * 40.0, uv.y * 16.0));
  let slate_tex = grain_macro * 0.50 + grain_fine * 0.30 + brushed * 0.20;
  // Subtle micro-fissure hairline cracks catching faint obsidian specular
  let warp = vec2<f32>(bm_fbm4(stone_uv * 0.55), bm_fbm4(stone_uv * 0.55 + vec2<f32>(5.2, 1.3)));
  let crack_f = bm_voro_ridge(stone_uv * 0.72 + warp * 0.65, 0.0);
  let micro_crack = smoothstep(0.84, 0.99, crack_f) * smoothstep(0.25, 0.75, grain_macro);

  // Recessed chamfered stone slate tiles + subtle custom lapidary medallion dish behind Row 0-1 mandalas
  let tile_d = sd_box_fill(raw_local, vec2<f32>(0.915));
  let tile_face = smoothstep(0.025, -0.022, tile_d) * in_tablet;
  let tile_bevel_outer = smoothstep(0.030, 0.006, abs(tile_d + 0.012)) * in_tablet;
  let is_round_cell = step(f32(cell_id), 6.5);
  let dish_d = sd_circ(p, select(vec2<f32>(0.0), vec2<f32>(0.0, -0.06), cell_id == 0), 0.77);
  let dish_rim = smoothstep(0.055, 0.010, dish_d) * is_round_cell * tile_face;
  let gutter_fade = smoothstep(0.955, 0.89, max(abs(raw_local.x), abs(raw_local.y))) * in_tablet;

  // Razor-clean tarnished-brass L-brackets strictly at each slate tile corner
  let lc = abs(raw_local);
  let arm_x = smoothstep(0.010 + px_cell, 0.002, abs(lc.y - 0.928)) * step(0.805, lc.x) * step(lc.x, 0.935);
  let arm_y = smoothstep(0.010 + px_cell, 0.002, abs(lc.x - 0.928)) * step(0.805, lc.y) * step(lc.y, 0.935);
  let corner_tick = max(arm_x, arm_y) * in_tablet;

  // Clean outer stele bevel groove + razor-symmetric L-brackets with micro corner pin
  let stele_d = sd_box_fill((uv - 0.5) * 2.0, vec2<f32>(0.968, 0.956));
  let stele_bevel = smoothstep(0.010, 0.001, abs(stele_d)) * 0.65;
  let uc = abs((uv - 0.5) * 2.0);
  let sc_x = smoothstep(0.006, 0.001, abs(uc.y - 0.956)) * step(0.895, uc.x) * step(uc.x, 0.972);
  let sc_y = smoothstep(0.006, 0.001, abs(uc.x - 0.968)) * step(0.890, uc.y) * step(uc.y, 0.960);
  let sc_pin = smoothstep(0.009, 0.002, sd_diamond(uc, vec2<f32>(0.936, 0.924), 0.010, 0.010));
  let stele_corner = max(max(sc_x, sc_y), sc_pin * 0.90);

  // Evaluate unique seal SDF (1 branch per pixel!)
  let sig = eval_sigil(cell_id, p, t);

  // Subtle hand-cut chisel tooth & gentle calligraphic weight taper (zero CAD sterility!)
  let chisel = (bm_vnoise(p * 42.0 + vec2<f32>(f32(cell_id) * 5.7, f32(cell_id) * 2.3)) - 0.5) * 0.0024;
  let taper = 0.0016 * sin(sig.w * 2.0 + f32(cell_id) * 1.1);
  let d_bone = sig.x + chisel;
  let d_fine = sig.y + chisel * 0.60;
  let d_solid = sig.z + chisel * 0.55;
  let e_coord = sig.w;

  // Razor-crisp intaglio groove weights
  let w_bone = 0.0108 + taper;
  let w_fine = 0.0058;
  let aa = max(px_cell * 0.80, 0.0020);

  let cov_bone = (1.0 - smoothstep(w_bone - aa, w_bone + aa, d_bone)) * gutter_fade;
  let cov_fine = (1.0 - smoothstep(w_fine - aa, w_fine + aa, d_fine)) * gutter_fade;
  let cov_solid = (1.0 - smoothstep(-aa, aa, d_solid)) * gutter_fade;

  // Razor molten center filament inside each incised stone groove
  let core_bone = (1.0 - smoothstep(0.0005, w_bone * 0.56 + aa * 0.55, d_bone)) * gutter_fade;
  let core_fine = (1.0 - smoothstep(0.0003, w_fine * 0.55 + aa * 0.55, d_fine)) * gutter_fade;
  let core_solid = (1.0 - smoothstep(-w_bone * 0.65, aa * 0.55, d_solid)) * gutter_fade;

  // Combined signed carving distance for V-chisel bevel normals & stone wall AO
  let d_min = min(d_bone - w_bone, min(d_fine - w_fine, d_solid));
  let bevel_h = clamp(d_min / 0.036, 0.0, 1.0);

  // Uniform-control-flow derivatives (strictly WGSL & Metal validation safe!)
  let hx = dpdx(bevel_h);
  let hy = dpdy(bevel_h);
  let raw_nrm = vec3<f32>(-hx * 18.0 + (grain_fine - 0.5) * 0.14, hy * 18.0 + (grain_macro - 0.5) * 0.10, 1.0);
  let nrm = raw_nrm / max(length(raw_nrm), 1e-5);
  let light_dir = normalize(vec3<f32>(-0.46 + 0.16 * sin(t * 0.9), 0.66 + 0.10 * cos(t * 0.7), 0.58));
  let half_v = normalize(light_dir + vec3<f32>(0.0, 0.0, 1.0));
  let diff_l = clamp(dot(nrm, light_dir), 0.0, 1.0);
  let ndh = clamp(dot(nrm, half_v), 0.0, 1.0);
  let spec2 = ndh * ndh;
  let spec_l = spec2 * spec2 * spec2 * spec2 * spec2;

  let rim_lip = smoothstep(0.002, 0.018, d_min) * (1.0 - smoothstep(0.018, 0.056, d_min)) * gutter_fade;
  let inner_ao = smoothstep(-0.015, 0.048, d_min);

  // Stately 2.0s seamless hypnotic heartbeat sweeping diagonally across the 4x4 codex!
  // Period = 2.0s (omega = BM_PI). Peaks light 2-3 surging hero seals against brooding oxblood neighbors.
  let wave_order = f32(row_i) * 0.62 + f32(col_i) * 0.52;
  let seq_phase = t * BM_PI - wave_order * 1.48;
  let wave_raw = 0.5 + 0.5 * cos(seq_phase);
  let w2 = wave_raw * wave_raw;
  let wave_peak = w2 * w2 * wave_raw;
  let pulse_cell = 0.38 + 1.18 * wave_peak + 0.10 * (0.5 + 0.5 * sin(t * BM_PI + f32(cell_id) * 1.61));
  // Subtle traveling charge along rings/spines synchronized to 2.0s harmonic loop
  let tr_raw = 0.5 + 0.5 * cos(e_coord - t * BM_PI - f32(cell_id) * 1.15);
  let tr2 = tr_raw * tr_raw;
  let travel_arc = 0.78 + 0.58 * tr2 * tr_raw;
  let heat = clamp(pulse_cell * travel_arc, 0.32, 2.05);

  // Tightly hugged ember bounce strictly hugging each groove wall (no red soup haze!)
  let bounce_near = exp(-max(d_min, 0.0) * 48.0) * gutter_fade;
  let bounce_mid = exp(-max(d_min, 0.0) * 14.5) * gutter_fade;

  // Pitch-obsidian void with restrained upper-left charcoal key sheen revealing carved slate materiality
  let vig = 1.0 - smoothstep(0.18, 0.92, length(uv - vec2<f32>(0.40, 0.36)));
  let void_bg = vec3<f32>(0.00025, 0.00024, 0.00032);
  let tile_shade = 0.55 + 0.95 * vig;
  let slate_base = vec3<f32>(0.0036, 0.0034, 0.0044) * (0.55 + 0.92 * slate_tex) * tile_shade * tile_face;
  // Softly revealed obsidian bevels & carved round medallion dish rims catching cool grazing light
  let tile_lit_dir = clamp(dot(normalize(vec3<f32>(-raw_local.x, raw_local.y, 0.5)), vec3<f32>(-0.55, 0.65, 0.52)), 0.0, 1.0);
  let bevel_col = vec3<f32>(0.017, 0.016, 0.021) * tile_bevel_outer * (0.35 + 0.95 * tile_lit_dir) * (0.65 + 0.55 * grain_fine);
  let dish_col = vec3<f32>(0.010, 0.009, 0.013) * dish_rim * (0.35 + 0.65 * clamp(dot(normalize(vec2<f32>(-p.x, p.y)), vec2<f32>(-0.6, 0.8)), 0.0, 1.0));
  // Subtle micro-fissure glint illuminated weakly near active seals
  let crack_col = vec3<f32>(0.014, 0.013, 0.017) * micro_crack * tile_face * (0.32 + 1.05 * bounce_mid * 3.0);
  // Tarnished aged-brass corner brackets (museum-plate framing detail)
  let brass = vec3<f32>(0.105, 0.068, 0.024);
  let corner_col = brass * (corner_tick * (0.32 + 0.55 * wave_peak) + stele_corner * 0.58) + vec3<f32>(0.011, 0.010, 0.014) * stele_bevel;

  // Chiseled groove-shoulder metallic obsidian highlight
  let chisel_spec = vec3<f32>(0.048, 0.041, 0.050) * (spec_l * 1.9 + diff_l * 0.30) * rim_lip * (0.65 + 0.70 * grain_fine);

  // STRICT AgX Crimson Hygiene: pure zero-G/B blood-crimson (r, 0.0, 0.0) on ALL washes & grooves!
  let crimson = vec3<f32>(1.0, 0.0, 0.0);
  let groove_mask = max(cov_bone, max(cov_fine * 0.88, cov_solid * 1.02));
  let core_mask = max(core_bone, max(core_fine * 0.84, core_solid * 1.00));

  // Rich arterial tooth inside molten grooves (never flat uniform paint!)
  let molten_tooth = 0.80 + 0.42 * grain_fine;
  let carved_glow = crimson * (
    bounce_mid * 0.024 * pulse_cell +
    bounce_near * 0.135 * heat +
    groove_mask * 0.64 * heat +
    core_mask * 1.48 * heat
  ) * molten_tooth;

  let stone_lit = (slate_base * inner_ao) + bevel_col + dish_col + crack_col + corner_col;
  let final_col = void_bg + stone_lit + chisel_spec + carved_glow;

  // SELECTIVE BLOOM HYGIENE:
  // Write alpha = 0.0 on obsidian void, slate faces, cracks, brass ticks, bevels, and brooding dormant seals!
  // Only blazing active molten groove cores emit restrained razor-tight optical bloom.
  let bloom_a = clamp((core_mask * 0.76 + groove_mask * 0.14) * smoothstep(0.92, 1.62, heat), 0.0, 1.0);
  return vec4<f32>(final_col, bloom_a);
}

// =========================================================================
// Instanced Additive Ember Pass: Microscopic rising crimson ash & sparks
// =========================================================================

struct EmberOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) alpha: f32,
};

@vertex
fn vs_ember(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> EmberOut {
  let fi = f32(iid);
  let seed_a = bm_hash21(vec2<f32>(fi * 1.17 + 3.1, 7.9));
  let seed_b = bm_hash21(vec2<f32>(fi * 2.41 + 11.3, 4.7));
  let seed_c = bm_hash21(vec2<f32>(fi * 3.73 + 5.9, 13.1));
  let seed_d = bm_hash21(vec2<f32>(fi * 0.89 + 19.7, 2.3));

  let t = u.u0.x * max(u.u1.x, 0.0);
  let life = fract(seed_c + t * (0.042 + 0.058 * seed_d));
  let fade = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.72, 1.0, life));

  let cx = fract(seed_a + sin(t * (0.35 + seed_d * 0.5) + fi * 2.1) * 0.022 + t * (seed_b - 0.5) * 0.012);
  let cy = fract(seed_b - life * (0.11 + 0.07 * seed_d));
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.x / res.y;

  // Modulate ember glow softly with the exact 2.0s diagonal codex wave so sparks rise off energized seals
  let wave_order = (cy * 4.0) * 0.62 + (cx * 4.0) * 0.52;
  let wave_r = 0.5 + 0.5 * cos(t * BM_PI - wave_order * 1.48);
  let wave_boost = 0.30 + 1.05 * wave_r * wave_r;

  let rad_px = 0.85 + 1.9 * (seed_d * seed_d);
  let rad_ndc = vec2<f32>((rad_px * 2.0) / res.x, (rad_px * 2.0) / res.y) * (0.85 + 0.25 * sin(t * 3.2 + fi * 1.7));

  let corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0, -1.0), vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>( 1.0,  1.0), vec2<f32>(-1.0,  1.0)
  );
  let loc = corners[vid];
  let center_ndc = vec2<f32>(cx * 2.0 - 1.0, (1.0 - cy) * 2.0 - 1.0);
  var out: EmberOut;
  out.pos = vec4<f32>(center_ndc + loc * rad_ndc * (1.0 + 0.01 * asp), 0.0, 1.0);
  out.local = loc;
  out.alpha = fade * (0.30 + 0.70 * seed_a) * wave_boost;
  return out;
}

@fragment
fn fs_ember(in: EmberOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.local, in.local);
  let spot = exp(-d2 * 5.8) * smoothstep(1.0, 0.20, d2);
  let col = vec3<f32>(1.65, 0.0, 0.0) * spot * in.alpha;
  return vec4<f32>(col, spot * in.alpha * 0.55);
}
