// SPDX-License-Identifier: MIT
// Zero-dependency WebGPU offscreen PanelSurface rasterizer (Layer 3) and split
// UI-legibility / diegetic 3D console composite stage (Layer 8).

const DEFAULT_MAX_REPAINTS_PER_FRAME = 3;
const DEFAULT_MAX_VRAM_BYTES = 268435456;
const MAX_SURFACE_DIM = 4096;
const BLOOM_LEVELS = 5;
const UI_FRAME_BYTES = 16;
const UI_QUAD_BYTES = 96;
const UI_STROKE_BYTES = 64;
const UI_TRI_BYTES = 48;
const MAX_QUADS_PER_PANEL = 1024;
const MAX_STROKES_PER_PANEL = 1024;
const MAX_TRIS_PER_PANEL = 512;
const MAX_BYTES_PER_BATCH = 262144;
const CYLINDER_SEGMENTS = 32;
const COMPOSITE_UNIFORM_BYTES = 32;
const PANEL_UNIFORM_BYTES = 192;
const ROOM_UNIFORM_BYTES = 160;
const PASS_PARAM_BYTES = 16;

const MIP_BLIT_WGSL = /* wgsl */ `
@group(0) @binding(0) var u_sampler: sampler;
@group(0) @binding(1) var src_tex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  return textureSample(src_tex, u_sampler, in.uv);
}
`;

// Matches bm_ui_draw ABI byte layouts: UiFrame(16B), UiQuad(96B), UiStroke(64B), UiTri(48B).
const PANEL_RASTER_WGSL = /* wgsl */ `
struct UiFrame {
  width: f32,
  height: f32,
  scale: f32,
  cut: f32,
};

struct UiQuad {
  rect_x: f32,
  rect_y: f32,
  rect_w: f32,
  rect_h: f32,
  clip_x: f32,
  clip_y: f32,
  clip_w: f32,
  clip_h: f32,
  r_tl: f32,
  r_tr: f32,
  r_br: f32,
  r_bl: f32,
  border_width: f32,
  shadow_sigma: f32,
  shadow_offset_y: f32,
  shadow_alpha: f32,
  fill_rgba: u32,
  second_rgba: u32,
  border_rgba: u32,
  shadow_rgba: u32,
  kind: u32,
  flags: u32,
  gradient_angle: f32,
  pad: u32,
};

struct UiStroke {
  p0x: f32,
  p0y: f32,
  p1x: f32,
  p1y: f32,
  p2x: f32,
  p2y: f32,
  p3x: f32,
  p3y: f32,
  width: f32,
  dash_period: f32,
  ink_rgba: u32,
  kind: u32,
  flags: u32,
  clip_x: u32,
  clip_y: u32,
  pad: u32,
};

struct UiTri {
  ax: f32,
  ay: f32,
  bx: f32,
  by: f32,
  cx: f32,
  cy: f32,
  ink_a: u32,
  ink_b: u32,
  ink_c: u32,
  flags: u32,
  clip_x: u32,
  clip_y: u32,
};

@group(0) @binding(0) var<uniform> frame: UiFrame;
@group(0) @binding(1) var<storage, read> quads: array<UiQuad>;
@group(0) @binding(2) var<storage, read> strokes: array<UiStroke>;
@group(0) @binding(3) var<storage, read> tris: array<UiTri>;

const QUAD_KIND_GRADIENT: u32 = 1u;
const QUAD_KIND_SHADOW_ONLY: u32 = 2u;
const QUAD_FLAG_PLAIN: u32 = 1u;
const QUAD_FLAG_CLIP: u32 = 2u;
const QUAD_FLAG_CHAMFER: u32 = 4u;
const TRI_FLAG_FLAT: u32 = 1u;
const TRI_FLAG_CLIP: u32 = 2u;
const STROKE_KIND_LINE: u32 = 0u;
const STROKE_KIND_QUAD: u32 = 1u;
const STROKE_KIND_CUBIC: u32 = 2u;
const STROKE_FLAG_ROUND_CAP: u32 = 1u;
const STROKE_FLAG_CLIP: u32 = 2u;

fn unpack_rgba8(p: u32) -> vec4<f32> {
  return vec4<f32>(
    f32(p & 0xFFu) / 255.0,
    f32((p >> 8u) & 0xFFu) / 255.0,
    f32((p >> 16u) & 0xFFu) / 255.0,
    f32((p >> 24u) & 0xFFu) / 255.0
  );
}

fn place(pt: vec2<f32>) -> vec4<f32> {
  let sx = max(frame.width, 1.0);
  let sy = max(frame.height, 1.0);
  return vec4<f32>(pt.x / sx * 2.0 - 1.0, 1.0 - pt.y / sy * 2.0, 0.0, 1.0);
}

fn corner(v: u32) -> vec2<f32> {
  return vec2<f32>(f32((0x1Au >> v) & 1u), f32((0x34u >> v) & 1u));
}

fn clip_packed(pt: vec2<f32>, clip_x: u32, clip_y: u32) -> bool {
  let x0 = f32(clip_x & 0xFFFFu);
  let x1 = f32((clip_x >> 16u) & 0xFFFFu);
  let y0 = f32(clip_y & 0xFFFFu);
  let y1 = f32((clip_y >> 16u) & 0xFFFFu);
  return pt.x < x0 || pt.x > x1 || pt.y < y0 || pt.y > y1;
}

fn ui_erf(x: f32) -> f32 {
  let a = abs(x);
  let t = 1.0 / (1.0 + 0.3275911 * a);
  let poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592;
  return select(-1.0, 1.0, x >= 0.0) * (1.0 - poly * t * exp(-a * a));
}

fn rounded_box_sdf(p: vec2<f32>, half_size: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - half_size + vec2<f32>(r, r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn pick_corner_radius(p: vec2<f32>, r4: vec4<f32>, half_size: vec2<f32>) -> f32 {
  let left_r = select(r4.x, r4.w, p.y > 0.0);
  let right_r = select(r4.y, r4.z, p.y > 0.0);
  return clamp(select(left_r, right_r, p.x > 0.0), 0.0, min(half_size.x, half_size.y));
}

fn rounded_box_shadow(p: vec2<f32>, half_size: vec2<f32>, r: f32, sigma: f32) -> f32 {
  let s = max(sigma * 0.5, 0.5);
  let k = 1.0 / (1.41421356 * s);
  let q = abs(p) - half_size + vec2<f32>(r, r);
  let d = rounded_box_sdf(p, half_size, r);
  let flat_edge = 0.5 * (1.0 - ui_erf(d * k));
  let bent_raw = 0.5 * (1.0 - ui_erf((d + 1.5 * s * s / max(r, 0.001)) * k));
  let bent = mix(bent_raw, flat_edge, 0.6666667);
  let wx = clamp(0.5 + q.y * 0.5 / s, 0.0, 1.0);
  let wy = clamp(0.5 + q.x * 0.5 / s, 0.0, 1.0);
  let w_side = select(select(0.0, wx, q.x > 0.0), wy, q.y > 0.0);
  let w = select(w_side, 1.0, q.x > 0.0 && q.y > 0.0);
  return clamp(mix(flat_edge, bent, w), 0.0, 1.0);
}

struct BoxOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) pt: vec2<f32>,
  @location(1) @interpolate(flat) idx: u32,
};

@vertex
fn quad_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> BoxOut {
  let q = quads[i];
  var pad = 1.5;
  if (q.shadow_alpha > 0.001) {
    pad = q.shadow_sigma * 2.4 + abs(q.shadow_offset_y) + 2.0;
  }
  if ((q.flags & QUAD_FLAG_PLAIN) != 0u) {
    pad = 0.0;
  }
  let lo = vec2<f32>(q.rect_x - pad, q.rect_y - pad);
  let sz = vec2<f32>(q.rect_w + 2.0 * pad, q.rect_h + 2.0 * pad);
  let pt = lo + corner(v) * sz;
  return BoxOut(place(pt), pt, i);
}

@fragment
fn quad_fs(in: BoxOut) -> @location(0) vec4<f32> {
  let q = quads[in.idx];
  let fill = unpack_rgba8(q.fill_rgba);
  if ((q.flags & QUAD_FLAG_PLAIN) != 0u) {
    return fill;
  }
  if ((q.flags & QUAD_FLAG_CLIP) != 0u && q.clip_w > 0.0 && q.clip_h > 0.0) {
    if (in.pt.x < q.clip_x || in.pt.x > q.clip_x + q.clip_w || in.pt.y < q.clip_y || in.pt.y > q.clip_y + q.clip_h) {
      discard;
    }
  }
  let half_size = vec2<f32>(q.rect_w, q.rect_h) * 0.5;
  let p = in.pt - vec2<f32>(q.rect_x, q.rect_y) - half_size;
  let r4 = vec4<f32>(q.r_tl, q.r_tr, q.r_br, q.r_bl);
  let r = pick_corner_radius(p, r4, half_size);
  var d = rounded_box_sdf(p, half_size, r);
  if ((q.flags & QUAD_FLAG_CHAMFER) != 0u) {
    let side = max(abs(p.x) - half_size.x, abs(p.y) - half_size.y);
    let cut = (abs(p.x - p.y) - half_size.x - half_size.y + r) * 0.70710678;
    d = max(side, cut);
  }
  let sc = max(frame.scale, 1.0);
  let whole = clamp(0.5 - d * sc, 0.0, 1.0);
  var base = fill;
  if (q.kind == QUAD_KIND_GRADIENT) {
    let second = unpack_rgba8(q.second_rgba);
    let dir = vec2<f32>(cos(q.gradient_angle), sin(q.gradient_angle));
    let norm_p = p / max(half_size, vec2<f32>(1.0));
    base = mix(fill, second, clamp(dot(norm_p, dir) * 0.5 + 0.5, 0.0, 1.0));
  }
  var c = vec4<f32>(0.0);
  if (q.kind != QUAD_KIND_SHADOW_ONLY) {
    c = base * whole;
    if (q.border_width > 0.01) {
      let rim_col = unpack_rgba8(q.border_rgba);
      let inner = clamp(0.5 - (d + q.border_width) * sc, 0.0, 1.0);
      let rim = rim_col * (whole - inner);
      c = rim + base * max(whole - rim.w, 0.0);
    }
  }
  if (q.shadow_alpha > 0.001 && c.w < 1.0) {
    let sh_p = p - vec2<f32>(0.0, q.shadow_offset_y);
    let sh_r = pick_corner_radius(sh_p, r4, half_size);
    let s = rounded_box_shadow(sh_p, half_size, sh_r, q.shadow_sigma) * q.shadow_alpha;
    let sh_col = unpack_rgba8(q.shadow_rgba);
    let sh_premul = vec4<f32>(sh_col.xyz * s, s);
    c = c + sh_premul * (1.0 - c.w);
  }
  return c;
}

fn eval_cubic(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
  let mt = 1.0 - t;
  return p0 * (mt * mt * mt) + p1 * (3.0 * mt * mt * t) + p2 * (3.0 * mt * t * t) + p3 * (t * t * t);
}

fn eval_cubic_deriv(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
  let mt = 1.0 - t;
  return (p1 - p0) * (3.0 * mt * mt) + (p2 - p1) * (6.0 * mt * t) + (p3 - p2) * (3.0 * t * t);
}

@vertex
fn stroke_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> BoxOut {
  let s = strokes[i];
  let pad = s.width * 0.5 + 2.0;
  let p0 = vec2<f32>(s.p0x, s.p0y);
  let p1 = vec2<f32>(s.p1x, s.p1y);
  let p2 = vec2<f32>(s.p2x, s.p2y);
  let p3 = vec2<f32>(s.p3x, s.p3y);
  var lo = min(p0, p3);
  var hi = max(p0, p3);
  if (s.kind >= STROKE_KIND_QUAD) {
    lo = min(lo, p1);
    hi = max(hi, p1);
  }
  if (s.kind == STROKE_KIND_CUBIC) {
    lo = min(lo, p2);
    hi = max(hi, p2);
  }
  let pt = mix(lo - vec2<f32>(pad), hi + vec2<f32>(pad), corner(v));
  return BoxOut(place(pt), pt, i);
}

@fragment
fn stroke_fs(in: BoxOut) -> @location(0) vec4<f32> {
  let s = strokes[in.idx];
  if ((s.flags & STROKE_FLAG_CLIP) != 0u && clip_packed(in.pt, s.clip_x, s.clip_y)) {
    discard;
  }
  let p0 = vec2<f32>(s.p0x, s.p0y);
  let p1 = vec2<f32>(s.p1x, s.p1y);
  let p2 = vec2<f32>(s.p2x, s.p2y);
  let p3 = vec2<f32>(s.p3x, s.p3y);
  let aa = 0.75 / max(frame.scale, 1.0);
  let half_w = s.width * 0.5;
  var t = 0.0;
  var d = 1e6;
  if (s.kind == STROKE_KIND_LINE) {
    let ab = p3 - p0;
    t = dot(in.pt - p0, ab) / max(dot(ab, ab), 1e-8);
    d = length(in.pt - mix(p0, p3, clamp(t, 0.0, 1.0)));
  } else if (s.kind == STROKE_KIND_QUAD) {
    t = 0.5;
    for (var it = 0u; it < 5u; it = it + 1u) {
      let a = mix(p0, p1, t);
      let b = mix(p1, p3, t);
      let q = mix(a, b, t);
      let slope = 2.0 * (b - a);
      t = clamp(t - dot(q - in.pt, slope) / (dot(slope, slope) + 1e-5), 0.0, 1.0);
    }
    d = length(in.pt - mix(mix(p0, p1, t), mix(p1, p3, t), t));
  } else {
    var best_t = 0.0;
    var best_d2 = 1e12;
    var prev = p0;
    for (var seg = 1u; seg <= 8u; seg = seg + 1u) {
      let t1 = f32(seg) * 0.125;
      let cur = eval_cubic(p0, p1, p2, p3, t1);
      let e = cur - prev;
      let u = clamp(dot(in.pt - prev, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
      let diff = in.pt - (prev + e * u);
      let d2 = dot(diff, diff);
      if (d2 < best_d2) {
        best_d2 = d2;
        best_t = (f32(seg - 1u) + u) * 0.125;
      }
      prev = cur;
    }
    t = best_t;
    for (var nr = 0u; nr < 3u; nr = nr + 1u) {
      let pos_c = eval_cubic(p0, p1, p2, p3, t);
      let vel = eval_cubic_deriv(p0, p1, p2, p3, t);
      t = clamp(t - dot(pos_c - in.pt, vel) / (dot(vel, vel) + 1e-5), 0.0, 1.0);
    }
    d = length(in.pt - eval_cubic(p0, p1, p2, p3, t));
  }
  if (t < 0.0 || t > 1.0) {
    if ((s.flags & STROKE_FLAG_ROUND_CAP) == 0u) {
      discard;
    }
    d = min(length(in.pt - p0), length(in.pt - p3));
  }
  if (s.dash_period > 0.0) {
    let phase = (fract(t * max(length(p3 - p0), 1.0) / s.dash_period) - 0.5) * s.dash_period;
    d = length(vec2<f32>(phase, d));
  }
  let cov = clamp((half_w + 0.5 * aa - d) / aa, 0.0, 1.0);
  return unpack_rgba8(s.ink_rgba) * cov;
}

struct TriOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) pt: vec2<f32>,
  @location(1) color: vec4<f32>,
  @location(2) @interpolate(flat) flags: u32,
  @location(3) @interpolate(flat) clip_x: u32,
  @location(4) @interpolate(flat) clip_y: u32,
};

@vertex
fn tri_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> TriOut {
  let t = tris[i];
  var pt = vec2<f32>(t.ax, t.ay);
  var col = unpack_rgba8(t.ink_a);
  if (v == 1u) {
    pt = vec2<f32>(t.bx, t.by);
    if ((t.flags & TRI_FLAG_FLAT) == 0u) {
      col = unpack_rgba8(t.ink_b);
    }
  } else if (v == 2u) {
    pt = vec2<f32>(t.cx, t.cy);
    if ((t.flags & TRI_FLAG_FLAT) == 0u) {
      col = unpack_rgba8(t.ink_c);
    }
  }
  return TriOut(place(pt), pt, col, t.flags, t.clip_x, t.clip_y);
}

@fragment
fn tri_fs(in: TriOut) -> @location(0) vec4<f32> {
  if ((in.flags & TRI_FLAG_CLIP) != 0u && clip_packed(in.pt, in.clip_x, in.clip_y)) {
    discard;
  }
  return in.color;
}
`;

// Layer 8 Pass A (room/desk/bezel HDR) writes scene.a = 0.0 so AgX Punchy applies.
const ROOM_WGSL = /* wgsl */ `
struct RoomUniforms {
  view_proj: mat4x4<f32>,
  eye_pos: vec4<f32>,
  bounce_pos: vec4<f32>,
  bounce_color: vec4<f32>,
  time_params: vec4<f32>,
  panel_params: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u_room: RoomUniforms;

struct VsIn {
  @location(0) pos: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) kind: f32,
};

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_n: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) kind: f32,
};

struct FragOut {
  @location(0) scene: vec4<f32>,
  @location(1) bloom_mask: f32,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  out.pos = u_room.view_proj * vec4<f32>(in.pos, 1.0);
  out.world_pos = in.pos;
  out.world_n = in.normal;
  out.uv = in.uv;
  out.kind = in.kind;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let n = normalize(in.world_n);
  let v = normalize(u_room.eye_pos.xyz - in.world_pos);
  let l_key = normalize(vec3<f32>(0.35, 0.9, 0.5));
  let diff = max(dot(n, l_key), 0.0);
  let h = normalize(l_key + v);
  let spec = pow(max(dot(n, h), 0.0), 32.0);
  let to_bounce = u_room.bounce_pos.xyz - in.world_pos;
  let dist2 = max(dot(to_bounce, to_bounce), 0.25);
  let b_dir = to_bounce * inverseSqrt(dist2);
  let bounce_ndotl = max(dot(n, b_dir), 0.0);
  let bounce = u_room.bounce_color.rgb * (u_room.bounce_color.a * bounce_ndotl / (1.0 + dist2 * 0.55));
  var col = vec3<f32>(0.015, 0.019, 0.026);
  var mask = 0.0;
  if (in.kind < 0.5) {
    // Floor grid with soft radial vignette.
    let gx = abs(fract(in.world_pos.x * 2.0 + 0.5) - 0.5);
    let gz = abs(fract(in.world_pos.z * 2.0 + 0.5) - 0.5);
    let line = 1.0 - smoothstep(0.012, 0.036, min(gx, gz));
    let radial = exp(-dot(in.world_pos.xz, in.world_pos.xz) * 0.085);
    col = vec3<f32>(0.009, 0.011, 0.015) + vec3<f32>(0.022, 0.032, 0.042) * line * radial + bounce * 0.28;
  } else if (in.kind < 1.5) {
    // Curved dark matte graphite desk arc with understated slate-cyan bounce.
    col = vec3<f32>(0.022, 0.027, 0.035) * (0.50 + 0.50 * diff) + vec3<f32>(0.10, 0.13, 0.16) * spec * 0.24 + bounce * 0.52;
  } else if (in.kind < 2.5) {
    // Dark anodized gunmetal chassis (#182028) with subtle brushed steel sheen.
    let fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 4.0);
    let brush = 0.94 + 0.06 * sin(in.uv.x * 760.0 + in.uv.y * 12.0);
    let active_tint = vec3<f32>(0.24, 0.075, 0.028) * (fres * 0.42 * u_room.panel_params.x);
    col = vec3<f32>(0.030, 0.038, 0.048) * brush * (0.58 + 0.55 * diff)
      + vec3<f32>(0.18, 0.22, 0.27) * (fres * 0.46 + spec * 0.30)
      + bounce * 0.20
      + active_tint;
  } else if (in.kind < 3.5) {
    // Crisp rim highlight: warm amber (#ff713d) strictly on activePanelId; quiet gunmetal otherwise.
    let fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 3.0);
    if (u_room.panel_params.x > 0.5) {
      let amber = vec3<f32>(1.0, 0.165, 0.047);
      col = amber * (1.22 * max(u_room.panel_params.y, 0.5));
      mask = 0.42;
    } else {
      col = vec3<f32>(0.042, 0.052, 0.066) * (0.68 + 0.32 * diff)
        + vec3<f32>(0.18, 0.22, 0.28) * (fres * 0.36 + spec * 0.20)
        + bounce * 0.12;
      mask = 0.0;
    }
  } else {
    // Cool brushed steel chamfered edge caps framing each monitor housing.
    let fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 3.5);
    col = vec3<f32>(0.044, 0.055, 0.068) * (0.58 + 0.52 * diff)
      + vec3<f32>(0.24, 0.30, 0.36) * (fres * 0.52 + spec * 0.36)
      + bounce * 0.15;
    mask = 0.0;
  }
  var out: FragOut;
  out.scene = vec4<f32>(col, 0.0);
  out.bloom_mask = mask;
  return out;
}
`;

// Layer 8 Pass A (UI screen): 16x anisotropic trilinear sampling, split sRGB UI protection
// (scene.a = 1.0 on UI interior), selective bloomMaskMrt (0.0 on text/neutral pixels, > 0 only on
// alert borders / tally / cursor), and glassGlareFactor-attenuated Fresnel & scanlines.
const PANEL_SCREEN_WGSL = /* wgsl */ `
struct PanelUniforms {
  mvp: mat4x4<f32>,
  model: mat4x4<f32>,
  eye_pos: vec4<f32>,
  hover_params: vec4<f32>,  // u, v, cursor_kind, glare_factor
  alert_params: vec4<f32>,  // severity (0..3), time_s, aspect, pixel_h
};

@group(0) @binding(0) var u_panel_sampler: sampler;
@group(0) @binding(1) var u_panel_tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u_panel: PanelUniforms;

struct VsIn {
  @location(0) pos: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) uv: vec2<f32>,
};

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_n: vec3<f32>,
  @location(2) uv: vec2<f32>,
};

struct FragOut {
  @location(0) scene: vec4<f32>,
  @location(1) bloom_mask: f32,
};

fn srgb_to_linear(c: vec3<f32>) -> vec3<f32> {
  let lo = c / 12.92;
  let hi = pow((max(c, vec3<f32>(0.0)) + 0.055) / 1.055, vec3<f32>(2.4));
  return select(hi, lo, c <= vec3<f32>(0.04045));
}

@vertex
fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  let wp = u_panel.model * vec4<f32>(in.pos, 1.0);
  out.pos = u_panel.mvp * vec4<f32>(in.pos, 1.0);
  out.world_pos = wp.xyz;
  out.world_n = normalize((u_panel.model * vec4<f32>(in.normal, 0.0)).xyz);
  out.uv = in.uv;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> FragOut {
  let tex = textureSample(u_panel_tex, u_panel_sampler, in.uv);
  let ui_lin = srgb_to_linear(clamp(tex.rgb, vec3<f32>(0.0), vec3<f32>(1.0)));
  let glare = clamp(u_panel.hover_params.w, 0.0, 1.0);
  let severity = u_panel.alert_params.x;
  let time_s = u_panel.alert_params.y;
  let aspect = max(u_panel.alert_params.z, 0.25);

  // Subtle glass Fresnel edge reflection and scanline grit, faded in InspectDetent.
  let v = normalize(u_panel.eye_pos.xyz - in.world_pos);
  let ndv = clamp(dot(normalize(in.world_n), v), 0.0, 1.0);
  let fresnel = (0.03 + 0.22 * pow(1.0 - ndv, 5.0)) * glare;
  let scanline = 1.0 - (0.045 * glare) * (0.5 + 0.5 * sin(in.uv.y * max(u_panel.alert_params.w, 240.0) * 3.14159265));
  let glass_refl = vec3<f32>(0.10, 0.14, 0.20) * fresnel;

  var col = ui_lin * scanline + glass_refl;
  var bloom_mask = 0.0;
  var ui_protect = 1.0;

  // Diegetic alert tally border only (neutral UI interior stays bloom_mask = 0.0).
  if (severity >= 0.5) {
    let edge_x = min(in.uv.x, 1.0 - in.uv.x) * aspect;
    let edge_y = min(in.uv.y, 1.0 - in.uv.y);
    let edge = min(edge_x, edge_y);
    let border_band = 1.0 - smoothstep(0.008, 0.022, edge);
    let pulse = 0.72 + 0.28 * sin(time_s * select(3.5, 8.0, severity >= 2.5));
    var a_col = vec3<f32>(0.15, 0.78, 1.0);
    if (severity >= 2.5) {
      a_col = vec3<f32>(1.0, 0.20, 0.12);
    } else if (severity >= 1.5) {
      a_col = vec3<f32>(1.0, 0.65, 0.08);
    }
    let tally_mask = border_band * pulse;
    if (tally_mask > 0.02) {
      col = mix(col, a_col * 1.45, tally_mask);
      bloom_mask = max(bloom_mask, tally_mask * clamp(severity * 0.35, 0.35, 1.0));
      ui_protect = mix(1.0, 0.25, tally_mask);
    }
  }

  // Diegetic cursor dot/reticle rendered directly on the monitor glass.
  if (u_panel.hover_params.z > 0.5) {
    let d_cur = vec2<f32>((in.uv.x - u_panel.hover_params.x) * aspect, in.uv.y - u_panel.hover_params.y);
    let dist = length(d_cur);
    let dot_m = 1.0 - smoothstep(0.006, 0.011, dist);
    let ring_m = (1.0 - smoothstep(0.002, 0.005, abs(dist - 0.018))) * 0.85;
    let cur_m = max(dot_m, ring_m);
    if (cur_m > 0.01) {
      let cur_col = select(vec3<f32>(0.35, 0.92, 1.0), vec3<f32>(1.0, 0.82, 0.25), u_panel.hover_params.z > 1.5);
      col = mix(col, cur_col * 1.5, cur_m);
      bloom_mask = max(bloom_mask, dot_m * 0.85);
      ui_protect = mix(ui_protect, 0.15, dot_m);
    }
  }

  var out: FragOut;
  out.scene = vec4<f32>(col, ui_protect);
  out.bloom_mask = bloom_mask;
  return out;
}
`;

// Dual-Kawase selective bloom (bloom_mask_tex.r) + split UI/AgX Punchy composite.
const SPLIT_COMPOSITE_WGSL = /* wgsl */ `
struct CompUniforms {
  bloom_strength: f32,
  bloom_threshold: f32,
  exposure: f32,
  glare_factor: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
};

struct PassParams {
  texel: vec2<f32>,
  radius: f32,
  weight: f32,
};

@group(0) @binding(0) var u_sampler: sampler;
@group(0) @binding(1) var src_tex: texture_2d<f32>;
@group(0) @binding(2) var bloom_tex: texture_2d<f32>;
@group(0) @binding(3) var<uniform> comp_u: CompUniforms;
@group(0) @binding(4) var<uniform> pass_p: PassParams;
@group(0) @binding(5) var bloom_mask_tex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

fn luma_rec709(c: vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

fn safe_hdr(c: vec3<f32>) -> vec3<f32> {
  return clamp(max(c, vec3<f32>(0.0)), vec3<f32>(0.0), vec3<f32>(32.0));
}

fn soft_threshold(c: vec3<f32>, thresh: f32) -> vec3<f32> {
  let br = max(c.r, max(c.g, c.b));
  let knee = max(thresh * 0.45, 0.001);
  var soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 0.00001);
  let contrib = max(soft, br - thresh) / max(br, 0.00001);
  return c * max(contrib, 0.0);
}

@fragment
fn fs_prefilter(in: VsOut) -> @location(0) vec4<f32> {
  let t = pass_p.texel * 0.5;
  let u0 = in.uv + vec2<f32>(-t.x, -t.y);
  let u1 = in.uv + vec2<f32>( t.x, -t.y);
  let u2 = in.uv + vec2<f32>(-t.x,  t.y);
  let u3 = in.uv + vec2<f32>( t.x,  t.y);
  let s0 = safe_hdr(textureSample(src_tex, u_sampler, u0).rgb) * clamp(textureSampleLevel(bloom_mask_tex, u_sampler, u0, 0.0).r, 0.0, 1.0);
  let s1 = safe_hdr(textureSample(src_tex, u_sampler, u1).rgb) * clamp(textureSampleLevel(bloom_mask_tex, u_sampler, u1, 0.0).r, 0.0, 1.0);
  let s2 = safe_hdr(textureSample(src_tex, u_sampler, u2).rgb) * clamp(textureSampleLevel(bloom_mask_tex, u_sampler, u2, 0.0).r, 0.0, 1.0);
  let s3 = safe_hdr(textureSample(src_tex, u_sampler, u3).rgb) * clamp(textureSampleLevel(bloom_mask_tex, u_sampler, u3, 0.0).r, 0.0, 1.0);
  let w0 = 1.0 / (1.0 + luma_rec709(s0));
  let w1 = 1.0 / (1.0 + luma_rec709(s1));
  let w2 = 1.0 / (1.0 + luma_rec709(s2));
  let w3 = 1.0 / (1.0 + luma_rec709(s3));
  let avg = (s0 * w0 + s1 * w1 + s2 * w2 + s3 * w3) / (w0 + w1 + w2 + w3);
  return vec4<f32>(soft_threshold(avg, comp_u.bloom_threshold), 1.0);
}

@fragment
fn fs_kawase_down(in: VsOut) -> @location(0) vec4<f32> {
  let x = pass_p.texel.x;
  let y = pass_p.texel.y;
  let uv = in.uv;
  let a = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x,  2.0 * y)).rgb);
  let b = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0,      2.0 * y)).rgb);
  let c = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x,  2.0 * y)).rgb);
  let d = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x,  0.0)).rgb);
  let e = safe_hdr(textureSample(src_tex, u_sampler, uv).rgb);
  let f = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x,  0.0)).rgb);
  let g = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-2.0 * x, -2.0 * y)).rgb);
  let h = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0,     -2.0 * y)).rgb);
  let i = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( 2.0 * x, -2.0 * y)).rgb);
  let j = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  y)).rgb);
  let k = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  y)).rgb);
  let l = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>(-x, -y)).rgb);
  let m = safe_hdr(textureSample(src_tex, u_sampler, uv + vec2<f32>( x, -y)).rgb);
  let out = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  return vec4<f32>(out, 1.0);
}

@fragment
fn fs_kawase_up(in: VsOut) -> @location(0) vec4<f32> {
  let x = pass_p.texel.x * pass_p.radius;
  let y = pass_p.texel.y * pass_p.radius;
  let uv = in.uv;
  let a = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  y)).rgb;
  let b = textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0, y)).rgb;
  let c = textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  y)).rgb;
  let d = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x,  0.0)).rgb;
  let e = textureSample(src_tex, u_sampler, uv).rgb;
  let f = textureSample(src_tex, u_sampler, uv + vec2<f32>( x,  0.0)).rgb;
  let g = textureSample(src_tex, u_sampler, uv + vec2<f32>(-x, -y)).rgb;
  let h = textureSample(src_tex, u_sampler, uv + vec2<f32>( 0.0, -y)).rgb;
  let i = textureSample(src_tex, u_sampler, uv + vec2<f32>( x, -y)).rgb;
  let out = (e * 4.0 + (b + d + f + h) * 2.0 + (a + c + g + i)) * (1.0 / 16.0);
  return vec4<f32>(out * pass_p.weight, 1.0);
}

fn agx_default_contrast(x: vec3<f32>) -> vec3<f32> {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

fn agx_punchy(color: vec3<f32>) -> vec3<f32> {
  let agx_mat = mat3x3<f32>(
    vec3<f32>(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
    vec3<f32>(0.0784335999999992, 0.878468636469772, 0.0784336),
    vec3<f32>(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
  );
  let agx_mat_inv = mat3x3<f32>(
    vec3<f32>(1.19687900512017, -0.0528968517574562, -0.0529716355144438),
    vec3<f32>(-0.0980208811401368, 1.15190312990417, -0.0980434501171241),
    vec3<f32>(-0.0990297440797205, -0.0989611768448433, 1.15107367264116)
  );
  var val = agx_mat * max(color, vec3<f32>(0.0));
  val = clamp(log2(max(val, vec3<f32>(1e-10))), vec3<f32>(-12.47393), vec3<f32>(4.026069));
  val = (val - vec3<f32>(-12.47393)) / (4.026069 - (-12.47393));
  val = agx_default_contrast(val);
  val = clamp(pow(max(agx_mat_inv * val, vec3<f32>(0.0)), vec3<f32>(2.2)), vec3<f32>(0.0), vec3<f32>(1.0));
  let p = pow(val, vec3<f32>(1.35));
  let lw = luma_rec709(p);
  return clamp(vec3<f32>(lw) + (p - vec3<f32>(lw)) * 1.40, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
  let lo = c * 12.92;
  let hi = 1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055;
  return select(hi, lo, c <= vec3<f32>(0.0031308));
}

@fragment
fn fs_composite(in: VsOut) -> @location(0) vec4<f32> {
  let raw = textureSample(src_tex, u_sampler, in.uv);
  let scene_col = safe_hdr(raw.rgb);
  let ui_weight = clamp(raw.a, 0.0, 1.0);
  let bloom_col = safe_hdr(textureSample(bloom_tex, u_sampler, in.uv).rgb);
  // Room/desk/bezels go through AgX Punchy + full bloom; protected UI keeps exact sRGB hue/contrast.
  let room_mapped = agx_punchy((scene_col + bloom_col * comp_u.bloom_strength) * comp_u.exposure);
  let ui_mapped = clamp(scene_col, vec3<f32>(0.0), vec3<f32>(1.0));
  let linear_out = mix(room_mapped, ui_mapped, ui_weight);
  return vec4<f32>(clamp(linear_to_srgb(linear_out), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

export function computeMipLevels(width, height) {
  let w = Math.max(0, width | 0);
  let h = Math.max(0, height | 0);
  if (w === 0 || h === 0) return 0;
  let levels = 1;
  while (w > 1 || h > 1) {
    w = w > 1 ? (w >> 1) : 1;
    h = h > 1 ? (h >> 1) : 1;
    levels++;
  }
  return levels;
}

export function estimateRgba8VramBytes(width, height, mipmapped = true) {
  let w = Math.max(0, width | 0);
  let h = Math.max(0, height | 0);
  if (w === 0 || h === 0) return 0;
  let total = w * h * 4;
  if (!mipmapped) return total;
  while (w > 1 || h > 1) {
    w = w > 1 ? (w >> 1) : 1;
    h = h > 1 ? (h >> 1) : 1;
    total += w * h * 4;
  }
  return total;
}

function align256(n) {
  return Math.ceil(n / 256) * 256;
}

function identityMat4() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function packBatchRecords(batch) {
  const frame = batch.frame || {};
  const quads = batch.quads || [];
  const strokes = batch.strokes || [];
  const tris = batch.tris || [];
  if (quads.length > MAX_QUADS_PER_PANEL || strokes.length > MAX_STROKES_PER_PANEL || tris.length > MAX_TRIS_PER_PANEL) {
    throw new Error("Panel draw batch exceeds per-panel record limit");
  }
  const totalBytes = UI_FRAME_BYTES + quads.length * UI_QUAD_BYTES + strokes.length * UI_STROKE_BYTES + tris.length * UI_TRI_BYTES;
  if (totalBytes > MAX_BYTES_PER_BATCH) {
    throw new Error("Panel draw batch exceeds byte budget");
  }
  const frameBuf = new ArrayBuffer(UI_FRAME_BYTES);
  const fv = new DataView(frameBuf);
  fv.setFloat32(0, frame.width ?? batch.logicalW ?? 1, true);
  fv.setFloat32(4, frame.height ?? batch.logicalH ?? 1, true);
  fv.setFloat32(8, frame.scale ?? batch.dpr ?? 1, true);
  fv.setFloat32(12, frame.cut ?? 1, true);

  const quadBuf = new ArrayBuffer(Math.max(UI_QUAD_BYTES, quads.length * UI_QUAD_BYTES));
  const qv = new DataView(quadBuf);
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i];
    const o = i * UI_QUAD_BYTES;
    qv.setFloat32(o + 0, q.rect_x ?? q.rectX ?? 0, true);
    qv.setFloat32(o + 4, q.rect_y ?? q.rectY ?? 0, true);
    qv.setFloat32(o + 8, q.rect_w ?? q.rectW ?? 0, true);
    qv.setFloat32(o + 12, q.rect_h ?? q.rectH ?? 0, true);
    qv.setFloat32(o + 16, q.clip_x ?? q.clipX ?? 0, true);
    qv.setFloat32(o + 20, q.clip_y ?? q.clipY ?? 0, true);
    qv.setFloat32(o + 24, q.clip_w ?? q.clipW ?? 0, true);
    qv.setFloat32(o + 28, q.clip_h ?? q.clipH ?? 0, true);
    qv.setFloat32(o + 32, q.r_tl ?? q.rTl ?? 0, true);
    qv.setFloat32(o + 36, q.r_tr ?? q.rTr ?? 0, true);
    qv.setFloat32(o + 40, q.r_br ?? q.rBr ?? 0, true);
    qv.setFloat32(o + 44, q.r_bl ?? q.rBl ?? 0, true);
    qv.setFloat32(o + 48, q.border_width ?? q.borderWidth ?? 0, true);
    qv.setFloat32(o + 52, q.shadow_sigma ?? q.shadowSigma ?? 0, true);
    qv.setFloat32(o + 56, q.shadow_offset_y ?? q.shadowOffsetY ?? 0, true);
    qv.setFloat32(o + 60, q.shadow_alpha ?? q.shadowAlpha ?? 0, true);
    qv.setUint32(o + 64, (q.fill_rgba ?? q.fillRgba ?? 0) >>> 0, true);
    qv.setUint32(o + 68, (q.second_rgba ?? q.secondRgba ?? 0) >>> 0, true);
    qv.setUint32(o + 72, (q.border_rgba ?? q.borderRgba ?? 0) >>> 0, true);
    qv.setUint32(o + 76, (q.shadow_rgba ?? q.shadowRgba ?? 0) >>> 0, true);
    qv.setUint32(o + 80, (q.kind ?? 0) >>> 0, true);
    qv.setUint32(o + 84, (q.flags ?? 0) >>> 0, true);
    qv.setFloat32(o + 88, q.gradient_angle ?? q.gradientAngle ?? 0, true);
    qv.setUint32(o + 92, 0, true);
  }

  const strokeBuf = new ArrayBuffer(Math.max(UI_STROKE_BYTES, strokes.length * UI_STROKE_BYTES));
  const sv = new DataView(strokeBuf);
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const o = i * UI_STROKE_BYTES;
    sv.setFloat32(o + 0, s.p0x ?? 0, true);
    sv.setFloat32(o + 4, s.p0y ?? 0, true);
    sv.setFloat32(o + 8, s.p1x ?? 0, true);
    sv.setFloat32(o + 12, s.p1y ?? 0, true);
    sv.setFloat32(o + 16, s.p2x ?? 0, true);
    sv.setFloat32(o + 20, s.p2y ?? 0, true);
    sv.setFloat32(o + 24, s.p3x ?? 0, true);
    sv.setFloat32(o + 28, s.p3y ?? 0, true);
    sv.setFloat32(o + 32, s.width ?? 1, true);
    sv.setFloat32(o + 36, s.dash_period ?? s.dashPeriod ?? 0, true);
    sv.setUint32(o + 40, (s.ink_rgba ?? s.inkRgba ?? 0) >>> 0, true);
    sv.setUint32(o + 44, (s.kind ?? 0) >>> 0, true);
    sv.setUint32(o + 48, (s.flags ?? 0) >>> 0, true);
    sv.setUint32(o + 52, (s.clip_x ?? s.clipX ?? 0) >>> 0, true);
    sv.setUint32(o + 56, (s.clip_y ?? s.clipY ?? 0) >>> 0, true);
    sv.setUint32(o + 60, 0, true);
  }

  const triBuf = new ArrayBuffer(Math.max(UI_TRI_BYTES, tris.length * UI_TRI_BYTES));
  const tv = new DataView(triBuf);
  for (let i = 0; i < tris.length; i++) {
    const t = tris[i];
    const o = i * UI_TRI_BYTES;
    tv.setFloat32(o + 0, t.ax ?? 0, true);
    tv.setFloat32(o + 4, t.ay ?? 0, true);
    tv.setFloat32(o + 8, t.bx ?? 0, true);
    tv.setFloat32(o + 12, t.by ?? 0, true);
    tv.setFloat32(o + 16, t.cx ?? 0, true);
    tv.setFloat32(o + 20, t.cy ?? 0, true);
    tv.setUint32(o + 24, (t.ink_a ?? t.inkA ?? 0) >>> 0, true);
    tv.setUint32(o + 28, (t.ink_b ?? t.inkB ?? 0) >>> 0, true);
    tv.setUint32(o + 32, (t.ink_c ?? t.inkC ?? 0) >>> 0, true);
    tv.setUint32(o + 36, (t.flags ?? 0) >>> 0, true);
    tv.setUint32(o + 40, (t.clip_x ?? t.clipX ?? 0) >>> 0, true);
    tv.setUint32(o + 44, (t.clip_y ?? t.clipY ?? 0) >>> 0, true);
  }

  return {
    frameBytes: new Uint8Array(frameBuf),
    quadBytes: new Uint8Array(quadBuf),
    strokeBytes: new Uint8Array(strokeBuf),
    triBytes: new Uint8Array(triBuf),
    quadCount: quads.length,
    strokeCount: strokes.length,
    triCount: tris.length,
  };
}

function buildPanelMesh(geom) {
  const verts = [];
  const pushVert = (x, y, z, nx, ny, nz, u, v) => verts.push(x, y, z, nx, ny, nz, u, v);
  if (geom.kind === "cylindrical") {
    const r = geom.radiusM;
    const arc = geom.arcRad;
    const hh = geom.heightM * 0.5;
    const signN = geom.concave ? -1 : 1;
    const segs = Math.max(8, geom.segments | 0 || CYLINDER_SEGMENTS);
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const t0 = -arc * 0.5 + arc * u0;
      const t1 = -arc * 0.5 + arc * u1;
      const x0 = Math.sin(t0) * r;
      const z0 = -Math.cos(t0) * r;
      const x1 = Math.sin(t1) * r;
      const z1 = -Math.cos(t1) * r;
      const n0x = Math.sin(t0) * signN;
      const n0z = -Math.cos(t0) * signN;
      const n1x = Math.sin(t1) * signN;
      const n1z = -Math.cos(t1) * signN;
      pushVert(x0, hh, z0, n0x, 0, n0z, u0, 0);
      pushVert(x0, -hh, z0, n0x, 0, n0z, u0, 1);
      pushVert(x1, -hh, z1, n1x, 0, n1z, u1, 1);
      pushVert(x0, hh, z0, n0x, 0, n0z, u0, 0);
      pushVert(x1, -hh, z1, n1x, 0, n1z, u1, 1);
      pushVert(x1, hh, z1, n1x, 0, n1z, u1, 0);
    }
    const aspect = (r * arc) / Math.max(geom.heightM, 1e-4);
    return { vertices: new Float32Array(verts), vertexCount: segs * 6, aspect, centerLocal: [0, 0, -r] };
  }
  const hw = geom.widthM * 0.5;
  const hh = geom.heightM * 0.5;
  pushVert(-hw, hh, 0, 0, 0, 1, 0, 0);
  pushVert(-hw, -hh, 0, 0, 0, 1, 0, 1);
  pushVert(hw, -hh, 0, 0, 0, 1, 1, 1);
  pushVert(-hw, hh, 0, 0, 0, 1, 0, 0);
  pushVert(hw, -hh, 0, 0, 0, 1, 1, 1);
  pushVert(hw, hh, 0, 0, 0, 1, 1, 0);
  return { vertices: new Float32Array(verts), vertexCount: 6, aspect: geom.widthM / Math.max(geom.heightM, 1e-4), centerLocal: [0, 0, 0] };
}

function buildRoomMesh() {
  const verts = [];
  const pushQuad = (a, b, c, d, n, kind) => {
    verts.push(
      a[0], a[1], a[2], n[0], n[1], n[2], 0, 0, kind,
      b[0], b[1], b[2], n[0], n[1], n[2], 0, 1, kind,
      c[0], c[1], c[2], n[0], n[1], n[2], 1, 1, kind,
      a[0], a[1], a[2], n[0], n[1], n[2], 0, 0, kind,
      c[0], c[1], c[2], n[0], n[1], n[2], 1, 1, kind,
      d[0], d[1], d[2], n[0], n[1], n[2], 1, 0, kind
    );
  };
  // Floor plane (kind = 0).
  pushQuad([-8, -0.9, -8], [-8, -0.9, 6], [8, -0.9, 6], [8, -0.9, -8], [0, 1, 0], 0);
  // Curved dark operator desk arc (kind = 1).
  const segs = 28;
  const rIn = 1.02;
  const rOut = 2.02;
  const yTop = -0.18;
  const yBot = -0.26;
  const span = Math.PI * 0.92;
  for (let i = 0; i < segs; i++) {
    const t0 = -span * 0.5 + span * (i / segs);
    const t1 = -span * 0.5 + span * ((i + 1) / segs);
    const s0 = Math.sin(t0), c0 = -Math.cos(t0);
    const s1 = Math.sin(t1), c1 = -Math.cos(t1);
    pushQuad([s0 * rOut, yTop, c0 * rOut], [s0 * rIn, yTop, c0 * rIn], [s1 * rIn, yTop, c1 * rIn], [s1 * rOut, yTop, c1 * rOut], [0, 1, 0], 1);
    pushQuad([s0 * rIn, yTop, c0 * rIn], [s0 * rIn, yBot, c0 * rIn], [s1 * rIn, yBot, c1 * rIn], [s1 * rIn, yTop, c1 * rIn], [-s0, 0, -c0], 1);
  }
  return { vertices: new Float32Array(verts), vertexCount: verts.length / 9 };
}

function buildBezelMesh(geom, bezelM) {
  const b = Math.max(0.008, Math.min(0.022, bezelM ?? 0.015));
  const verts = [];
  const pushQuad = (a, c, d, e, n, kind, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
    verts.push(
      a[0], a[1], a[2], n[0], n[1], n[2], u0, v0, kind,
      c[0], c[1], c[2], n[0], n[1], n[2], u0, v1, kind,
      d[0], d[1], d[2], n[0], n[1], n[2], u1, v1, kind,
      a[0], a[1], a[2], n[0], n[1], n[2], u0, v0, kind,
      d[0], d[1], d[2], n[0], n[1], n[2], u1, v1, kind,
      e[0], e[1], e[2], n[0], n[1], n[2], u1, v0, kind
    );
  };
  if (geom.kind === "cylindrical") {
    const rFront = geom.radiusM + 0.0015;
    const rTrim = geom.radiusM + 0.0012;
    const rBack = geom.radiusM + 0.018;
    const arc = geom.arcRad + (b * 2) / Math.max(geom.radiusM, 0.1);
    const hh = geom.heightM * 0.5 + b;
    const trimH = 0.0075;
    const trimOverlap = 0.0012;
    const trimA = 0.0075 / Math.max(geom.radiusM, 0.1);
    const segs = Math.max(8, geom.segments | 0 || CYLINDER_SEGMENTS);
    const signN = geom.concave ? -1 : 1;
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const t0 = -arc * 0.5 + arc * u0;
      const t1 = -arc * 0.5 + arc * u1;
      const s0 = Math.sin(t0), c0 = -Math.cos(t0);
      const s1 = Math.sin(t1), c1 = -Math.cos(t1);
      const nX = ((s0 + s1) * 0.5) * signN;
      const nZ = ((c0 + c1) * 0.5) * signN;
      // Rear dark anodized gunmetal backing.
      pushQuad([s0 * rBack, hh, c0 * rBack], [s0 * rBack, -hh, c0 * rBack], [s1 * rBack, -hh, c1 * rBack], [s1 * rBack, hh, c1 * rBack], [nX, 0, nZ], 2, u0, 0, u1, 1);
      // Brushed steel top/bottom depth bevels.
      pushQuad([s0 * rBack, hh, c0 * rBack], [s0 * rFront, hh, c0 * rFront], [s1 * rFront, hh, c1 * rFront], [s1 * rBack, hh, c1 * rBack], [0, -1, 0], 4, u0, 0, u1, 1);
      pushQuad([s0 * rFront, -hh, c0 * rFront], [s0 * rBack, -hh, c0 * rBack], [s1 * rBack, -hh, c1 * rBack], [s1 * rFront, -hh, c1 * rFront], [0, 1, 0], 4, u0, 0, u1, 1);
      // Crisp top/bottom rim trim strips (subpixel-stable height, amber only on activePanelId).
      pushQuad([s0 * rTrim, hh + trimH, c0 * rTrim], [s0 * rTrim, hh - trimOverlap, c0 * rTrim], [s1 * rTrim, hh - trimOverlap, c1 * rTrim], [s1 * rTrim, hh + trimH, c1 * rTrim], [nX, 0.2, nZ], 3, u0, 0, u1, 1);
      pushQuad([s0 * rTrim, -hh + trimOverlap, c0 * rTrim], [s0 * rTrim, -hh - trimH, c0 * rTrim], [s1 * rTrim, -hh - trimH, c1 * rTrim], [s1 * rTrim, -hh + trimOverlap, c1 * rTrim], [nX, -0.2, nZ], 3, u0, 0, u1, 1);
    }
    // Left and right side depth bevels + sealed corner vertical trims.
    for (const side of [-1, 1]) {
      const te = side * arc * 0.5;
      const to = te + side * trimA;
      const se = Math.sin(te), ce = -Math.cos(te);
      const so = Math.sin(to), co = -Math.cos(to);
      pushQuad([se * rBack, hh, ce * rBack], [se * rBack, -hh, ce * rBack], [se * rFront, -hh, ce * rFront], [se * rFront, hh, ce * rFront], [-side * ce, 0, side * se], 4);
      pushQuad([se * rTrim, hh + trimH, ce * rTrim], [se * rTrim, -hh - trimH, ce * rTrim], [so * rTrim, -hh - trimH, co * rTrim], [so * rTrim, hh + trimH, co * rTrim], [se * signN, 0, ce * signN], 3);
    }
    return { vertices: new Float32Array(verts), vertexCount: verts.length / 9 };
  }
  const hw = geom.widthM * 0.5 + b;
  const hh = geom.heightM * 0.5 + b;
  const trim = 0.0065;
  const zBack = -0.018;
  const zFront = -0.002;
  const zTrim = -0.0018;
  pushQuad([-hw, hh, zBack], [-hw, -hh, zBack], [hw, -hh, zBack], [hw, hh, zBack], [0, 0, 1], 2);
  pushQuad([-hw, hh, zBack], [-hw, hh, zFront], [hw, hh, zFront], [hw, hh, zBack], [0, -1, 0], 4);
  pushQuad([-hw, -hh, zFront], [-hw, -hh, zBack], [hw, -hh, zBack], [hw, -hh, zFront], [0, 1, 0], 4);
  pushQuad([-hw, hh, zBack], [-hw, -hh, zBack], [-hw, -hh, zFront], [-hw, hh, zFront], [1, 0, 0], 4);
  pushQuad([hw, hh, zFront], [hw, -hh, zFront], [hw, -hh, zBack], [hw, hh, zBack], [-1, 0, 0], 4);
  pushQuad([-hw - trim, hh + trim, zTrim], [-hw - trim, hh - 0.001, zTrim], [hw + trim, hh - 0.001, zTrim], [hw + trim, hh + trim, zTrim], [0, 0.2, 1], 3);
  pushQuad([-hw - trim, -hh + 0.001, zTrim], [-hw - trim, -hh - trim, zTrim], [hw + trim, -hh - trim, zTrim], [hw + trim, -hh + 0.001, zTrim], [0, -0.2, 1], 3);
  pushQuad([-hw - trim, hh, zTrim], [-hw - trim, -hh, zTrim], [-hw + 0.001, -hh, zTrim], [-hw + 0.001, hh, zTrim], [-0.2, 0, 1], 3);
  pushQuad([hw - 0.001, hh, zTrim], [hw - 0.001, -hh, zTrim], [hw + trim, -hh, zTrim], [hw + trim, hh, zTrim], [0.2, 0, 1], 3);
  return { vertices: new Float32Array(verts), vertexCount: verts.length / 9 };
}

function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

function transformNormal(m, n) {
  const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
  const y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
  const z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function transformRoomVertices(src, modelMatrix) {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 9) {
    const p = transformPoint(modelMatrix, [src[i], src[i + 1], src[i + 2]]);
    const n = transformNormal(modelMatrix, [src[i + 3], src[i + 4], src[i + 5]]);
    out[i + 0] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
    out[i + 3] = n[0]; out[i + 4] = n[1]; out[i + 5] = n[2];
    out[i + 6] = src[i + 6]; out[i + 7] = src[i + 7]; out[i + 8] = src[i + 8];
  }
  return out;
}

export async function createSpatialPanelStage(canvas, opts = {}) {
  if (!navigator.gpu) return null;
  let adapter;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!adapter) return null;
  let device;
  try {
    device = await adapter.requestDevice();
  } catch {
    return null;
  }
  const errors = [];
  device.addEventListener("uncapturederror", (ev) => {
    const msg = ev.error?.message || String(ev.error);
    errors.push(msg);
    if (opts.onError) opts.onError(msg);
    else console.error("WebGPU uncaptured error:", msg);
  });

  const ctx = canvas.getContext("webgpu");
  if (!ctx) return null;
  const presentFormat = navigator.gpu.getPreferredCanvasFormat();
  const sceneFormat = "rgba16float";
  ctx.configure({ device, format: presentFormat, alphaMode: "opaque" });

  const maxRepaintsPerFrame = Math.max(1, opts.maxRepaintsPerFrame ?? DEFAULT_MAX_REPAINTS_PER_FRAME);
  const maxVramBytes = Math.max(1024 * 1024, opts.maxVramBytes ?? DEFAULT_MAX_VRAM_BYTES);
  const bloomStrength = opts.bloomStrength ?? 0.55;
  const bloomThreshold = opts.bloomThreshold ?? 0.65;
  const exposure = opts.exposure ?? 1.05;

  const linearSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });
  const panelSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
    maxAnisotropy: 16,
  });

  const mipMod = device.createShaderModule({ code: MIP_BLIT_WGSL, label: "bm-panel-mip" });
  const mipPipe = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: mipMod, entryPoint: "vs_main" },
    fragment: { module: mipMod, entryPoint: "fs_main", targets: [{ format: "rgba8unorm" }] },
    primitive: { topology: "triangle-list" },
  });

  const rasterMod = device.createShaderModule({ code: PANEL_RASTER_WGSL, label: "bm-panel-raster" });
  const premulBlend = {
    color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };
  const rasterBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
    ],
  });
  const rasterLayout = device.createPipelineLayout({ bindGroupLayouts: [rasterBgl] });
  const quadPipe = device.createRenderPipeline({
    layout: rasterLayout,
    vertex: { module: rasterMod, entryPoint: "quad_vs" },
    fragment: { module: rasterMod, entryPoint: "quad_fs", targets: [{ format: "rgba8unorm", blend: premulBlend }] },
    primitive: { topology: "triangle-strip" },
  });
  const strokePipe = device.createRenderPipeline({
    layout: rasterLayout,
    vertex: { module: rasterMod, entryPoint: "stroke_vs" },
    fragment: { module: rasterMod, entryPoint: "stroke_fs", targets: [{ format: "rgba8unorm", blend: premulBlend }] },
    primitive: { topology: "triangle-strip" },
  });
  const triPipe = device.createRenderPipeline({
    layout: rasterLayout,
    vertex: { module: rasterMod, entryPoint: "tri_vs" },
    fragment: { module: rasterMod, entryPoint: "tri_fs", targets: [{ format: "rgba8unorm", blend: premulBlend }] },
    primitive: { topology: "triangle-list" },
  });

  const roomMod = device.createShaderModule({ code: ROOM_WGSL, label: "bm-spatial-room" });
  const roomPipe = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: roomMod,
      entryPoint: "vs_main",
      buffers: [{
        arrayStride: 36,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x3" },
          { shaderLocation: 2, offset: 24, format: "float32x2" },
          { shaderLocation: 3, offset: 32, format: "float32" },
        ],
      }],
    },
    fragment: {
      module: roomMod,
      entryPoint: "fs_main",
      targets: [{ format: sceneFormat }, { format: "r8unorm" }],
    },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
  });

  const screenMod = device.createShaderModule({ code: PANEL_SCREEN_WGSL, label: "bm-spatial-panel" });
  const screenPipe = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: screenMod,
      entryPoint: "vs_main",
      buffers: [{
        arrayStride: 32,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x3" },
          { shaderLocation: 2, offset: 24, format: "float32x2" },
        ],
      }],
    },
    fragment: {
      module: screenMod,
      entryPoint: "fs_main",
      targets: [{ format: sceneFormat }, { format: "r8unorm" }],
    },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" },
  });

  const compMod = device.createShaderModule({ code: SPLIT_COMPOSITE_WGSL, label: "bm-spatial-composite" });
  const compBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const compPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [compBgl] });
  const prefilterPipe = device.createRenderPipeline({
    layout: compPipeLayout,
    vertex: { module: compMod, entryPoint: "vs_quad" },
    fragment: { module: compMod, entryPoint: "fs_prefilter", targets: [{ format: sceneFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const downPipe = device.createRenderPipeline({
    layout: compPipeLayout,
    vertex: { module: compMod, entryPoint: "vs_quad" },
    fragment: { module: compMod, entryPoint: "fs_kawase_down", targets: [{ format: sceneFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const upPipe = device.createRenderPipeline({
    layout: compPipeLayout,
    vertex: { module: compMod, entryPoint: "vs_quad" },
    fragment: {
      module: compMod,
      entryPoint: "fs_kawase_up",
      targets: [{
        format: sceneFormat,
        blend: {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        },
      }],
    },
    primitive: { topology: "triangle-list" },
  });
  const compCanvasPipe = device.createRenderPipeline({
    layout: compPipeLayout,
    vertex: { module: compMod, entryPoint: "vs_quad" },
    fragment: { module: compMod, entryPoint: "fs_composite", targets: [{ format: presentFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const compReadbackPipe = device.createRenderPipeline({
    layout: compPipeLayout,
    vertex: { module: compMod, entryPoint: "vs_quad" },
    fragment: { module: compMod, entryPoint: "fs_composite", targets: [{ format: "rgba8unorm" }] },
    primitive: { topology: "triangle-list" },
  });

  const dummyTex = device.createTexture({
    size: [1, 1],
    format: sceneFormat,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const dummyView = dummyTex.createView();
  const compUniformBuf = device.createBuffer({
    size: COMPOSITE_UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const prefilterParamBuf = device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const downParamBufs = Array.from({ length: BLOOM_LEVELS - 1 }, () =>
    device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const upParamBufs = Array.from({ length: BLOOM_LEVELS - 1 }, () =>
    device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const compParamBuf = device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const roomMesh = buildRoomMesh();
  const roomVbuf = device.createBuffer({
    size: Math.max(36, roomMesh.vertices.byteLength),
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(roomVbuf, 0, roomMesh.vertices);
  const roomUniformBuf = device.createBuffer({
    size: ROOM_UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const roomBG = device.createBindGroup({
    layout: roomPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: roomUniformBuf } }],
  });

  let width = 0, height = 0;
  let sceneTex = null, sceneView = null;
  let bloomMaskTex = null, bloomMaskView = null;
  let depthTex = null, depthView = null;
  let readbackTex = null, readbackView = null;
  let bloomTexs = [], bloomViews = [], bloomSizes = [];
  let prefilterBG = null, downBGs = [], upBGs = [], compBG = null;

  let viewProj = identityMat4();
  let eyePos = new Float32Array([0, 0.25, 1.8]);
  let glassGlareFactor = 1.0;
  let activePanelId = -1;
  let usedVramBytes = 0;
  let frameIndex = 0;
  const panelRoomU = new Float32Array(40);
  const startTime = performance.now();
  const panels = new Map();
  const pendingRepaints = [];

  function makeCompBG(srcV, bloomV, paramBuf, maskV = dummyView) {
    return device.createBindGroup({
      layout: compBgl,
      entries: [
        { binding: 0, resource: linearSampler },
        { binding: 1, resource: srcV },
        { binding: 2, resource: bloomV },
        { binding: 3, resource: { buffer: compUniformBuf } },
        { binding: 4, resource: { buffer: paramBuf } },
        { binding: 5, resource: maskV },
      ],
    });
  }

  function destroyTargets() {
    sceneTex?.destroy(); sceneTex = null;
    bloomMaskTex?.destroy(); bloomMaskTex = null;
    depthTex?.destroy(); depthTex = null;
    readbackTex?.destroy(); readbackTex = null;
    for (const t of bloomTexs) t.destroy();
    bloomTexs = []; bloomViews = []; bloomSizes = [];
  }

  function resize(w, h) {
    const nw = Math.max(16, Math.min(MAX_SURFACE_DIM, Math.round(w)));
    const nh = Math.max(16, Math.min(MAX_SURFACE_DIM, Math.round(h)));
    if (nw === width && nh === height && sceneTex) return;
    destroyTargets();
    width = nw;
    height = nh;
    canvas.width = width;
    canvas.height = height;

    sceneTex = device.createTexture({
      size: [width, height],
      format: sceneFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    sceneView = sceneTex.createView();
    bloomMaskTex = device.createTexture({
      size: [width, height],
      format: "r8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    bloomMaskView = bloomMaskTex.createView();
    depthTex = device.createTexture({
      size: [width, height],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    depthView = depthTex.createView();
    readbackTex = device.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    readbackView = readbackTex.createView();

    let mw = Math.max(1, Math.ceil(width / 2));
    let mh = Math.max(1, Math.ceil(height / 2));
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      const t = device.createTexture({
        size: [mw, mh],
        format: sceneFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      bloomTexs.push(t);
      bloomViews.push(t.createView());
      bloomSizes.push([mw, mh]);
      mw = Math.max(1, Math.ceil(mw / 2));
      mh = Math.max(1, Math.ceil(mh / 2));
    }

    device.queue.writeBuffer(prefilterParamBuf, 0, new Float32Array([1 / width, 1 / height, 1, 1]));
    prefilterBG = makeCompBG(sceneView, dummyView, prefilterParamBuf, bloomMaskView);
    downBGs = [];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const [sw, sh] = bloomSizes[i];
      device.queue.writeBuffer(downParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1, 1]));
      downBGs.push(makeCompBG(bloomViews[i], dummyView, downParamBufs[i]));
    }
    upBGs = [];
    const upWeights = [0.68, 0.56, 0.44, 0.34];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const srcIdx = BLOOM_LEVELS - 1 - i;
      const [sw, sh] = bloomSizes[srcIdx];
      device.queue.writeBuffer(upParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1.15, upWeights[i]]));
      upBGs.push(makeCompBG(bloomViews[srcIdx], dummyView, upParamBufs[i]));
    }
    device.queue.writeBuffer(compParamBuf, 0, new Float32Array([1 / width, 1 / height, 1, 1]));
    compBG = makeCompBG(sceneView, bloomViews[0], compParamBuf);
  }

  function generateMipmaps(enc, texture, mipCount) {
    for (let level = 0; level < mipCount - 1; level++) {
      const srcView = texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
      const dstView = texture.createView({ baseMipLevel: level + 1, mipLevelCount: 1 });
      const bg = device.createBindGroup({
        layout: mipPipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: linearSampler },
          { binding: 1, resource: srcView },
        ],
      });
      const pass = enc.beginRenderPass({
        colorAttachments: [{ view: dstView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      pass.setPipeline(mipPipe);
      pass.setBindGroup(0, bg);
      pass.draw(3);
      pass.end();
    }
  }

  function destroyPanelEntry(p) {
    p.texture.destroy();
    p.screenVbuf.destroy();
    p.bezelVbuf.destroy();
    p.bezelUniformBuf.destroy();
    p.screenUniformBuf.destroy();
    p.frameBuf.destroy();
    p.quadBuf.destroy();
    p.strokeBuf.destroy();
    p.triBuf.destroy();
    usedVramBytes = Math.max(0, usedVramBytes - p.vramBytes);
  }

  function registerPanel(desc) {
    const id = desc.id;
    if (panels.has(id)) unregisterPanel(id);
    const logicalW = Math.max(1, Math.min(MAX_SURFACE_DIM, Math.round(desc.logicalW ?? 640)));
    const logicalH = Math.max(1, Math.min(MAX_SURFACE_DIM, Math.round(desc.logicalH ?? 400)));
    const dpr = Math.max(0.25, Math.min(4.0, desc.dpr ?? 1.0));
    const pixelW = Math.max(1, Math.min(MAX_SURFACE_DIM, Math.round(logicalW * dpr)));
    const pixelH = Math.max(1, Math.min(MAX_SURFACE_DIM, Math.round(logicalH * dpr)));
    const mipLevels = desc.mipmapped === false ? 1 : computeMipLevels(pixelW, pixelH);
    const vramBytes = estimateRgba8VramBytes(pixelW, pixelH, mipLevels > 1);
    if (usedVramBytes + vramBytes > maxVramBytes) {
      throw new Error(`Panel ${id} exceeds maxVramBytes budget (${usedVramBytes + vramBytes} > ${maxVramBytes})`);
    }
    const geom = desc.geom?.kind === "cylindrical"
      ? { kind: "cylindrical", radiusM: desc.geom.radiusM, arcRad: desc.geom.arcRad, heightM: desc.geom.heightM, concave: desc.geom.concave !== false, segments: desc.geom.segments || CYLINDER_SEGMENTS }
      : { kind: "planar", widthM: desc.geom?.widthM ?? 1.2, heightM: desc.geom?.heightM ?? 0.75 };
    const model = desc.modelMatrix ? new Float32Array(desc.modelMatrix) : identityMat4();
    const mesh = buildPanelMesh(geom);
    const bezelMesh = buildBezelMesh(geom, desc.bezelM ?? 0.03);

    const texture = device.createTexture({
      size: [pixelW, pixelH],
      mipLevelCount: mipLevels,
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC,
      label: `bm-panel-${id}`,
    });
    const fullView = texture.createView();
    const mip0View = texture.createView({ baseMipLevel: 0, mipLevelCount: 1 });

    const screenVbuf = device.createBuffer({ size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(screenVbuf, 0, mesh.vertices);

    const bezelLocal = bezelMesh.vertices;
    const bezelVbuf = device.createBuffer({ size: bezelLocal.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(bezelVbuf, 0, transformRoomVertices(bezelLocal, model));
    const bezelUniformBuf = device.createBuffer({ size: ROOM_UNIFORM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const bezelBG = device.createBindGroup({
      layout: roomPipe.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: bezelUniformBuf } }],
    });

    const screenUniformBuf = device.createBuffer({ size: PANEL_UNIFORM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const screenBG = device.createBindGroup({
      layout: screenPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: panelSampler },
        { binding: 1, resource: fullView },
        { binding: 2, resource: { buffer: screenUniformBuf } },
      ],
    });

    const frameBuf = device.createBuffer({ size: UI_FRAME_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const quadBuf = device.createBuffer({ size: UI_QUAD_BYTES * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const strokeBuf = device.createBuffer({ size: UI_STROKE_BYTES * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const triBuf = device.createBuffer({ size: UI_TRI_BYTES * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });

    const entry = {
      id,
      logicalW,
      logicalH,
      dpr,
      pixelW,
      pixelH,
      mipLevels,
      vramBytes,
      geom,
      model,
      aspect: mesh.aspect,
      centerLocal: mesh.centerLocal,
      texture,
      fullView,
      mip0View,
      screenVbuf,
      vertexCount: mesh.vertexCount,
      bezelLocal,
      bezelVbuf,
      bezelUniformBuf,
      bezelBG,
      bezelVertexCount: bezelMesh.vertexCount,
      screenUniformBuf,
      screenBG,
      frameBuf,
      quadBuf,
      strokeBuf,
      triBuf,
      quadCap: UI_QUAD_BYTES * 64,
      strokeCap: UI_STROKE_BYTES * 64,
      triCap: UI_TRI_BYTES * 32,
      hoverU: -1,
      hoverV: -1,
      cursorKind: 0,
      alertSeverity: 0,
      needsMips: true,
      repaintCount: 0,
    };
    panels.set(id, entry);
    usedVramBytes += vramBytes;
    return { id, pixelW, pixelH, mipLevels, vramBytes };
  }

  function unregisterPanel(id) {
    const p = panels.get(id);
    if (!p) return;
    destroyPanelEntry(p);
    panels.delete(id);
    for (let i = pendingRepaints.length - 1; i >= 0; i--) {
      if (pendingRepaints[i].panelId === id) pendingRepaints.splice(i, 1);
    }
  }

  function ensureStorageBuf(p, field, capField, byteLength) {
    if (byteLength <= p[capField]) return;
    const nextSize = Math.max(byteLength, p[capField] * 2);
    p[field].destroy();
    p[field] = device.createBuffer({ size: nextSize, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    p[capField] = nextSize;
  }

  function executeRasterJob(enc, job) {
    const p = panels.get(job.panelId);
    if (!p) return;
    ensureStorageBuf(p, "quadBuf", "quadCap", job.quadBytes.byteLength);
    ensureStorageBuf(p, "strokeBuf", "strokeCap", job.strokeBytes.byteLength);
    ensureStorageBuf(p, "triBuf", "triCap", job.triBytes.byteLength);
    device.queue.writeBuffer(p.frameBuf, 0, job.frameBytes);
    if (job.quadCount > 0) device.queue.writeBuffer(p.quadBuf, 0, job.quadBytes, 0, job.quadCount * UI_QUAD_BYTES);
    if (job.strokeCount > 0) device.queue.writeBuffer(p.strokeBuf, 0, job.strokeBytes, 0, job.strokeCount * UI_STROKE_BYTES);
    if (job.triCount > 0) device.queue.writeBuffer(p.triBuf, 0, job.triBytes, 0, job.triCount * UI_TRI_BYTES);

    const bg = device.createBindGroup({
      layout: rasterBgl,
      entries: [
        { binding: 0, resource: { buffer: p.frameBuf } },
        { binding: 1, resource: { buffer: p.quadBuf } },
        { binding: 2, resource: { buffer: p.strokeBuf } },
        { binding: 3, resource: { buffer: p.triBuf } },
      ],
    });
    const cc = job.clearColor || { r: 0.04, g: 0.06, b: 0.09, a: 1.0 };
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: p.mip0View, loadOp: job.clear === false ? "load" : "clear", storeOp: "store", clearValue: cc }],
    });
    if (job.scissorPx && job.scissorPx.w > 0 && job.scissorPx.h > 0) {
      const sx = Math.max(0, Math.min(p.pixelW - 1, job.scissorPx.x | 0));
      const sy = Math.max(0, Math.min(p.pixelH - 1, job.scissorPx.y | 0));
      const sw = Math.max(1, Math.min(p.pixelW - sx, job.scissorPx.w | 0));
      const sh = Math.max(1, Math.min(p.pixelH - sy, job.scissorPx.h | 0));
      pass.setScissorRect(sx, sy, sw, sh);
    }
    pass.setBindGroup(0, bg);
    if (job.quadCount > 0) {
      pass.setPipeline(quadPipe);
      pass.draw(4, job.quadCount);
    }
    if (job.strokeCount > 0) {
      pass.setPipeline(strokePipe);
      pass.draw(4, job.strokeCount);
    }
    if (job.triCount > 0) {
      pass.setPipeline(triPipe);
      pass.draw(3, job.triCount);
    }
    pass.end();
    if (p.mipLevels > 1) generateMipmaps(enc, p.texture, p.mipLevels);
    p.needsMips = false;
    p.repaintCount++;
  }

  function enqueueRepaint(job, immediate = false) {
    if (immediate) {
      const enc = device.createCommandEncoder();
      executeRasterJob(enc, job);
      device.queue.submit([enc.finish()]);
      return true;
    }
    const existing = pendingRepaints.findIndex((j) => j.panelId === job.panelId);
    if (existing >= 0) pendingRepaints[existing] = job;
    else pendingRepaints.push(job);
    return true;
  }

  function drawPanelBatch(panelId, batch, batchOpts = {}) {
    const p = panels.get(panelId);
    if (!p) throw new Error(`Unknown panel: ${panelId}`);
    const packed = packBatchRecords({ ...batch, logicalW: p.logicalW, logicalH: p.logicalH, dpr: p.dpr });
    return enqueueRepaint({
      panelId,
      ...packed,
      scissorPx: batchOpts.scissorPx || batch.scissorPx || null,
      clearColor: batchOpts.clearColor || batch.clearColor || null,
      clear: batchOpts.clear !== false,
    }, Boolean(batchOpts.immediate));
  }

  function submitPanelBatch(panelId, packedBytes, counts = {}, batchOpts = {}) {
    const p = panels.get(panelId);
    if (!p) throw new Error(`Unknown panel: ${panelId}`);
    const bytes = packedBytes instanceof Uint8Array ? packedBytes : new Uint8Array(packedBytes);
    const quadCount = counts.quadCount | 0;
    const strokeCount = counts.strokeCount | 0;
    const triCount = counts.triCount | 0;
    const expected = UI_FRAME_BYTES + quadCount * UI_QUAD_BYTES + strokeCount * UI_STROKE_BYTES + triCount * UI_TRI_BYTES;
    if (quadCount > MAX_QUADS_PER_PANEL || strokeCount > MAX_STROKES_PER_PANEL || triCount > MAX_TRIS_PER_PANEL || expected > MAX_BYTES_PER_BATCH || bytes.byteLength < expected) {
      throw new Error("Invalid packed panel batch buffer");
    }
    const qOff = UI_FRAME_BYTES;
    const sOff = qOff + quadCount * UI_QUAD_BYTES;
    const tOff = sOff + strokeCount * UI_STROKE_BYTES;
    return enqueueRepaint({
      panelId,
      frameBytes: bytes.slice(0, UI_FRAME_BYTES),
      quadBytes: quadCount > 0 ? bytes.slice(qOff, sOff) : new Uint8Array(UI_QUAD_BYTES),
      strokeBytes: strokeCount > 0 ? bytes.slice(sOff, tOff) : new Uint8Array(UI_STROKE_BYTES),
      triBytes: triCount > 0 ? bytes.slice(tOff, expected) : new Uint8Array(UI_TRI_BYTES),
      quadCount,
      strokeCount,
      triCount,
      scissorPx: batchOpts.scissorPx || null,
      clearColor: batchOpts.clearColor || null,
      clear: batchOpts.clear !== false,
    }, Boolean(batchOpts.immediate));
  }

  function uploadCanvasToPanel(panelId, source, uploadOpts = {}) {
    const p = panels.get(panelId);
    if (!p) throw new Error(`Unknown panel: ${panelId}`);
    const w = Math.min(p.pixelW, uploadOpts.width || source.width || p.pixelW);
    const h = Math.min(p.pixelH, uploadOpts.height || source.height || p.pixelH);
    device.queue.copyExternalImageToTexture(
      { source, flipY: false },
      { texture: p.texture, mipLevel: 0 },
      [w, h]
    );
    p.needsMips = p.mipLevels > 1;
    p.repaintCount++;
    if (uploadOpts.immediate && p.needsMips) {
      const enc = device.createCommandEncoder();
      generateMipmaps(enc, p.texture, p.mipLevels);
      p.needsMips = false;
      device.queue.submit([enc.finish()]);
    }
  }

  function setCamera(nextViewProj, nextEyePos, nextGlareFactor = 1.0) {
    if (nextViewProj) viewProj = new Float32Array(nextViewProj);
    if (nextEyePos) eyePos = new Float32Array([nextEyePos[0], nextEyePos[1], nextEyePos[2]]);
    glassGlareFactor = Math.max(0.0, Math.min(1.0, nextGlareFactor));
  }

  function setPanelHover(panelId, u, v, cursorKind = 1) {
    const p = panels.get(panelId);
    if (!p) return;
    p.hoverU = u;
    p.hoverV = v;
    p.cursorKind = cursorKind;
  }

  function setPanelAlert(panelId, severity = 0) {
    const p = panels.get(panelId);
    if (!p) return;
    p.alertSeverity = Math.max(0, Math.min(3, severity));
  }

  function setActivePanel(panelId = -1) {
    activePanelId = Number.isInteger(panelId) ? panelId : -1;
  }

  function setPanelTransform(panelId, modelMatrix) {
    const p = panels.get(panelId);
    if (!p) return;
    p.model = new Float32Array(modelMatrix);
    device.queue.writeBuffer(p.bezelVbuf, 0, transformRoomVertices(p.bezelLocal, p.model));
  }

  function computeBounceLight() {
    let bx = 0, by = 0.2, bz = -1.2, weightSum = 0;
    let cr = 0.14, cg = 0.25, cb = 0.30, maxSev = 0;
    for (const p of panels.values()) {
      const wpos = transformPoint(p.model, p.centerLocal);
      const sev = p.alertSeverity;
      const w = 1.0 + sev * 1.4;
      bx += wpos[0] * w; by += wpos[1] * w; bz += wpos[2] * w;
      weightSum += w;
      if (sev >= maxSev) {
        maxSev = sev;
        if (sev >= 2.5) { cr = 0.55; cg = 0.16; cb = 0.10; }
        else if (sev >= 1.5) { cr = 0.52; cg = 0.34; cb = 0.10; }
        else if (sev >= 0.5) { cr = 0.16; cg = 0.30; cb = 0.36; }
      }
    }
    if (weightSum > 0) { bx /= weightSum; by /= weightSum; bz /= weightSum; }
    const strength = maxSev >= 2.5 ? 0.40 : maxSev >= 1.5 ? 0.34 : 0.26;
    return { pos: [bx, by, bz, 1.0], color: [cr, cg, cb, strength] };
  }

  function encodeBloomAndComposite(enc, targetView, compPipe) {
    let p = enc.beginRenderPass({
      colorAttachments: [{ view: bloomViews[0], loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    });
    p.setPipeline(prefilterPipe);
    p.setBindGroup(0, prefilterBG);
    p.draw(3);
    p.end();
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      p = enc.beginRenderPass({
        colorAttachments: [{ view: bloomViews[i + 1], loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      p.setPipeline(downPipe);
      p.setBindGroup(0, downBGs[i]);
      p.draw(3);
      p.end();
    }
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const dstIdx = BLOOM_LEVELS - 2 - i;
      p = enc.beginRenderPass({ colorAttachments: [{ view: bloomViews[dstIdx], loadOp: "load", storeOp: "store" }] });
      p.setPipeline(upPipe);
      p.setBindGroup(0, upBGs[i]);
      p.draw(3);
      p.end();
    }
    p = enc.beginRenderPass({
      colorAttachments: [{ view: targetView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    });
    p.setPipeline(compPipe);
    p.setBindGroup(0, compBG);
    p.draw(3);
    p.end();
  }

  function encodeFrame(enc, targetView, compPipe, timeS) {
    let budget = maxRepaintsPerFrame;
    while (budget > 0 && pendingRepaints.length > 0) {
      executeRasterJob(enc, pendingRepaints.shift());
      budget--;
    }
    for (const p of panels.values()) {
      if (p.needsMips && p.mipLevels > 1 && budget > 0) {
        generateMipmaps(enc, p.texture, p.mipLevels);
        p.needsMips = false;
        budget--;
      }
    }

    const bounce = computeBounceLight();
    const roomU = new Float32Array(40);
    roomU.set(viewProj, 0);
    roomU.set([eyePos[0], eyePos[1], eyePos[2], 1.0], 16);
    roomU.set(bounce.pos, 20);
    roomU.set(bounce.color, 24);
    roomU.set([timeS, glassGlareFactor, width, height], 28);
    device.queue.writeBuffer(roomUniformBuf, 0, roomU);

    const compU = new Float32Array([bloomStrength, bloomThreshold, exposure, glassGlareFactor, 0, 0, 0, 0]);
    device.queue.writeBuffer(compUniformBuf, 0, compU);

    const pass = enc.beginRenderPass({
      colorAttachments: [
        { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.008, g: 0.011, b: 0.016, a: 0.0 } },
        { view: bloomMaskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
      ],
      depthStencilAttachment: { view: depthView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "store" },
    });

    pass.setPipeline(roomPipe);
    pass.setBindGroup(0, roomBG);
    pass.setVertexBuffer(0, roomVbuf);
    pass.draw(roomMesh.vertexCount);
    for (const p of panels.values()) {
      panelRoomU.set(roomU);
      panelRoomU[32] = p.id === activePanelId ? 1.0 : 0.0;
      panelRoomU[33] = 1.0;
      device.queue.writeBuffer(p.bezelUniformBuf, 0, panelRoomU);
      pass.setBindGroup(0, p.bezelBG);
      pass.setVertexBuffer(0, p.bezelVbuf);
      pass.draw(p.bezelVertexCount);
    }

    pass.setPipeline(screenPipe);
    for (const p of panels.values()) {
      const pu = new Float32Array(48);
      pu.set(mulMat4(viewProj, p.model), 0);
      pu.set(p.model, 16);
      pu.set([eyePos[0], eyePos[1], eyePos[2], 1.0], 32);
      pu.set([p.hoverU, p.hoverV, p.cursorKind, glassGlareFactor], 36);
      pu.set([p.alertSeverity, timeS, p.aspect, p.pixelH], 40);
      device.queue.writeBuffer(p.screenUniformBuf, 0, pu);
      pass.setBindGroup(0, p.screenBG);
      pass.setVertexBuffer(0, p.screenVbuf);
      pass.draw(p.vertexCount);
    }
    pass.end();

    encodeBloomAndComposite(enc, targetView, compPipe);
    frameIndex++;
  }

  function renderFrame(frameOpts = {}) {
    if (!sceneTex) resize(canvas.width || 960, canvas.height || 540);
    const timeS = frameOpts.timeS ?? (performance.now() - startTime) * 0.001;
    const enc = device.createCommandEncoder();
    encodeFrame(enc, ctx.getCurrentTexture().createView(), compCanvasPipe, timeS);
    device.queue.submit([enc.finish()]);
  }

  async function readbackRgba(frameOpts = {}) {
    if (!sceneTex) resize(canvas.width || 960, canvas.height || 540);
    const timeS = frameOpts.timeS ?? (performance.now() - startTime) * 0.001;
    const enc = device.createCommandEncoder();
    encodeFrame(enc, readbackView, compReadbackPipe, timeS);
    const rowBytes = width * 4;
    const padded = align256(rowBytes);
    const buf = device.createBuffer({ size: padded * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    enc.copyTextureToBuffer({ texture: readbackTex }, { buffer: buf, bytesPerRow: padded, rowsPerImage: height }, [width, height]);
    device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(buf.getMappedRange());
    const data = new Uint8ClampedArray(rowBytes * height);
    for (let y = 0; y < height; y++) data.set(mapped.subarray(y * padded, y * padded + rowBytes), y * rowBytes);
    buf.unmap();
    buf.destroy();
    return { width, height, data };
  }

  function getStats() {
    return {
      width,
      height,
      frameIndex,
      panelCount: panels.size,
      pendingRepaints: pendingRepaints.length,
      usedVramBytes,
      maxVramBytes,
      maxRepaintsPerFrame,
      maxAnisotropy: 16,
      activePanelId,
      errors: errors.slice(),
    };
  }

  return {
    device,
    presentFormat,
    sceneFormat,
    panelSampler,
    maxAnisotropy: 16,
    resize,
    registerPanel,
    unregisterPanel,
    getPanelInfo(id) {
      const p = panels.get(id);
      return p ? { id: p.id, pixelW: p.pixelW, pixelH: p.pixelH, mipLevels: p.mipLevels, vramBytes: p.vramBytes, repaintCount: p.repaintCount, needsMips: p.needsMips } : null;
    },
    drawPanelBatch,
    submitPanelBatch,
    uploadCanvasToPanel,
    setCamera,
    setActivePanel,
    setPanelHover,
    setPanelAlert,
    setPanelTransform,
    renderFrame,
    readbackRgba,
    getStats,
    destroy() {
      for (const p of panels.values()) destroyPanelEntry(p);
      panels.clear();
      pendingRepaints.length = 0;
      destroyTargets();
      roomVbuf.destroy();
      roomUniformBuf.destroy();
      dummyTex.destroy();
      compUniformBuf.destroy();
      prefilterParamBuf.destroy();
      compParamBuf.destroy();
      for (const b of downParamBufs) b.destroy();
      for (const b of upParamBufs) b.destroy();
      device.destroy();
    },
  };
}
