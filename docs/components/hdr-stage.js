// SPDX-License-Identifier: MIT
// Reusable zero-dependency WebGPU Linear HDR + 5-mip Dual-Kawase Bloom + AgX Stage.

const BLOOM_LEVELS = 5;
const UNIFORM_BYTES = 64;
const PASS_PARAM_BYTES = 32;
const UNIFORM_RING_SLAB_BYTES = 65536;

const MICRO_DETAIL_PRESETS = Object.freeze({
  obsidian_stone: { id: 0, scale: 8, octaves: 6, relief: 1.2 },
  brushed_gunmetal: { id: 1, scale: 12, octaves: 5, relief: 0.75 },
  fine_engraving: { id: 2, scale: 8, octaves: 4, relief: 1.35 },
  woven_silk: { id: 3, scale: 16, octaves: 4, relief: 0.9 },
  fractured_porcelain: { id: 4, scale: 6, octaves: 5, relief: 1.4 },
});

const MICRO_DETAIL_BAKE_WGSL = `
struct MicroDetailParams {
  size: u32,
  preset: u32,
  seed: u32,
  octaves: u32,
  scale: f32,
  relief_strength: f32,
  _pad0: u32,
  _pad1: u32,
};
@group(0) @binding(0) var<uniform> u_p: MicroDetailParams;
@group(0) @binding(1) var u_base_out: texture_storage_2d<rgba16float, write>;

const MD_PI: f32 = 3.14159265359;
const MD_TAU: f32 = 6.28318530718;

fn md_wrap_u(v: i32, period: u32) -> u32 {
  let p = i32(max(period, 1u));
  return u32(((v % p) + p) % p);
}

fn md_hash21(cell: vec2<i32>, px: u32, py: u32, seed: u32) -> f32 {
  let x = md_wrap_u(cell.x, px);
  let y = md_wrap_u(cell.y, py);
  var h = x * 374761393u + y * 668265263u + seed * 2246822519u + px * 1442695041u + py * 3266489917u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return f32(h & 0x00ffffffu) * (1.0 / 16777216.0);
}

fn md_hash22(cell: vec2<i32>, period: u32, seed: u32) -> vec2<f32> {
  return vec2<f32>(
    md_hash21(cell, period, period, seed),
    md_hash21(cell, period, period, seed + 0x9e3779b9u)
  );
}

fn md_vnoise_aniso(uv: vec2<f32>, px: u32, py: u32, seed: u32) -> f32 {
  let ppx = max(px, 1u);
  let ppy = max(py, 1u);
  let p = vec2<f32>(uv.x * f32(ppx), uv.y * f32(ppy));
  let fl = floor(p);
  let i = vec2<i32>(i32(fl.x), i32(fl.y));
  let f = p - fl;
  let u = f * f * (3.0 - 2.0 * f);
  let a = md_hash21(i + vec2<i32>(0, 0), ppx, ppy, seed);
  let b = md_hash21(i + vec2<i32>(1, 0), ppx, ppy, seed);
  let c = md_hash21(i + vec2<i32>(0, 1), ppx, ppy, seed);
  let d = md_hash21(i + vec2<i32>(1, 1), ppx, ppy, seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn md_fbm_tile(uv: vec2<f32>, base_period: u32, octaves: u32, seed: u32) -> f32 {
  var acc = 0.0;
  var norm = 0.0;
  var amp = 0.5;
  var per = max(base_period, 1u);
  let oct = clamp(octaves, 1u, 8u);
  for (var i = 0u; i < oct; i = i + 1u) {
    acc = acc + amp * md_vnoise_aniso(uv, per, per, seed + i * 1013u);
    norm = norm + amp;
    amp = amp * 0.5;
    per = min(per * 2u, 4096u);
  }
  return acc / max(norm, 1e-6);
}

fn md_voro_tile(uv: vec2<f32>, period: u32, seed: u32) -> vec3<f32> {
  let per = max(period, 1u);
  let p = uv * f32(per);
  let fl = floor(p);
  let i = vec2<i32>(i32(fl.x), i32(fl.y));
  let f = p - fl;
  var f1 = 8.0;
  var f2 = 8.0;
  var cell_id = 0.0;
  for (var dy = -1; dy <= 1; dy = dy + 1) {
    for (var dx = -1; dx <= 1; dx = dx + 1) {
      let g = vec2<i32>(dx, dy);
      let o = vec2<f32>(0.15) + 0.70 * md_hash22(i + g, per, seed);
      let d = length(vec2<f32>(f32(dx), f32(dy)) + o - f);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cell_id = md_hash21(i + g, per, per, seed + 0x7f4a7c15u);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return vec3<f32>(f1, f2 - f1, cell_id);
}

fn md_params_valid(p: MicroDetailParams) -> bool {
  if (p.size < 64u || p.size > 1024u || (p.size & (p.size - 1u)) != 0u) { return false; }
  if (p.octaves < 1u || p.octaves > 8u || p.preset > 4u) { return false; }
  if (!(p.scale >= 1.0 && p.scale <= 64.0)) { return false; }
  if (!(p.relief_strength >= 0.0 && p.relief_strength <= 8.0)) { return false; }
  return true;
}

@compute @workgroup_size(8, 8, 1)
fn cs_bake_base(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (!md_params_valid(u_p) || gid.x >= u_p.size || gid.y >= u_p.size) { return; }
  let uv = (vec2<f32>(f32(gid.x), f32(gid.y)) + vec2<f32>(0.5)) / f32(u_p.size);
  let base_p = u32(clamp(round(u_p.scale), 1.0, 64.0));
  let oct = u_p.octaves;
  let seed = u_p.seed;
  var h = 0.5;
  var rough = 0.5;
  var aniso = 0.0;
  var grain = 0.0;

  if (u_p.preset == 0u) {
    let hb = md_fbm_tile(uv, base_p, oct, seed);
    let hr = 1.0 - abs(md_fbm_tile(uv, min(base_p * 2u, 128u), min(oct, 4u), seed + 71u) * 2.0 - 1.0);
    let voro = md_voro_tile(uv, min(base_p * 2u, 128u), seed + 193u);
    let pit = (1.0 - smoothstep(0.08, 0.28, voro.x)) * smoothstep(0.50, 0.62, voro.z);
    h = clamp(hb * 0.55 + hr * hr * 0.35 - pit * 0.28, 0.0, 1.0);
    rough = clamp(0.18 + (1.0 - hr) * 0.32 + pit * 0.38, 0.04, 1.0);
    aniso = fract(voro.z * 0.73 + hb * 0.15);
    grain = clamp(0.25 + 0.55 * hr * hr + 0.20 * pit, 0.0, 1.0);
  } else if (u_p.preset == 1u) {
    let px0 = max(base_p / 2u, 1u);
    let py0 = min(base_p * 8u, 512u);
    var s_acc = 0.0;
    var s_norm = 0.0;
    var amp = 0.55;
    for (var i = 0u; i < oct; i = i + 1u) {
      let sx = min(px0 << min(i, 4u), 256u);
      let sy = min(py0 << min(i, 3u), 2048u);
      s_acc = s_acc + amp * md_vnoise_aniso(uv, sx, sy, seed + i * 43u);
      s_norm = s_norm + amp;
      amp = amp * 0.55;
    }
    let s = s_acc / max(s_norm, 1e-6);
    let s_hi = md_vnoise_aniso(uv, base_p, min(base_p * 16u, 1024u), seed + 97u);
    let g = md_fbm_tile(uv, base_p, min(oct, 4u), seed + 211u);
    h = clamp(0.18 + s * 0.58 + s_hi * 0.22 + (g - 0.5) * 0.14, 0.0, 1.0);
    rough = clamp(0.22 + (1.0 - s_hi) * 0.28 + g * 0.16, 0.08, 1.0);
    aniso = fract(1.0 + 0.02 * (g - 0.5));
    grain = clamp(0.32 + abs(s - s_hi) * 1.15 + s_hi * 0.20, 0.0, 1.0);
  } else if (u_p.preset == 2u) {
    let warp = (md_fbm_tile(uv, base_p, min(oct, 4u), seed) - 0.5) * 0.22;
    let up = f32(base_p) * uv.x;
    let vp = f32(base_p) * uv.y;
    let ga = smoothstep(0.65, 0.96, abs(sin(MD_TAU * (up + vp + warp))));
    let gb = smoothstep(0.72, 0.97, abs(sin(MD_TAU * (up - vp - warp * 0.7))));
    let tooth = md_fbm_tile(uv, min(base_p * 2u, 128u), oct, seed + 131u);
    let groove = max(ga, gb * 0.78);
    h = clamp(0.82 - groove * 0.62 + (tooth - 0.5) * 0.14, 0.0, 1.0);
    rough = clamp(0.24 + groove * 0.44 + tooth * 0.14, 0.08, 1.0);
    aniso = select(0.75, 0.25, ga >= gb * 0.78);
    grain = clamp(0.15 + groove * 0.85, 0.0, 1.0);
  } else if (u_p.preset == 3u) {
    let nt = base_p * 2u;
    let fx = uv.x * f32(nt);
    let fy = uv.y * f32(nt);
    let ix = floor(fx);
    let iy = floor(fy);
    let lx = (fx - ix) - 0.5;
    let ly = (fy - iy) - 0.5;
    let px_mod = ix - 2.0 * floor(ix * 0.5);
    let py_mod = (iy + 1.0) - 2.0 * floor((iy + 1.0) * 0.5);
    let warp_wave = 0.5 + 0.35 * sin(MD_PI * (fy + px_mod));
    let weft_wave = 0.5 + 0.35 * sin(MD_PI * (fx + py_mod));
    let warp_cross = sqrt(max(1.0 - min(lx * lx * 4.2, 1.0), 0.0));
    let weft_cross = sqrt(max(1.0 - min(ly * ly * 4.2, 1.0), 0.0));
    let hw = warp_cross * warp_wave;
    let hf = weft_cross * weft_wave;
    let top = max(hw, hf);
    let fuzz = md_fbm_tile(uv, min(nt, 128u), min(oct, 4u), seed + 59u);
    h = clamp(top * 0.90 + (fuzz - 0.5) * 0.10, 0.0, 1.0);
    rough = clamp(0.28 + (1.0 - top) * 0.35 + fuzz * 0.12, 0.10, 1.0);
    aniso = select(0.0, 0.5, hw >= hf);
    grain = clamp(top, 0.0, 1.0);
  } else {
    let v1 = md_voro_tile(uv, base_p, seed);
    let v2 = md_voro_tile(uv, min(base_p * 2u, 128u), seed + 173u);
    let glaze = md_fbm_tile(uv, base_p, oct, seed + 307u);
    let c1 = 1.0 - smoothstep(0.015, 0.065, v1.y);
    let c2 = (1.0 - smoothstep(0.010, 0.045, v2.y)) * 0.45 * smoothstep(0.25, 0.75, v1.z);
    let crack = max(c1, c2);
    h = clamp(0.86 + (glaze - 0.5) * 0.08 + (v1.z - 0.5) * 0.06 - crack * 0.72, 0.0, 1.0);
    rough = clamp(0.08 + crack * 0.72 + glaze * 0.08, 0.04, 1.0);
    aniso = fract(v1.z);
    grain = clamp(crack, 0.0, 1.0);
  }

  textureStore(u_base_out, vec2<i32>(i32(gid.x), i32(gid.y)), vec4<f32>(h, rough, aniso, grain));
}
`;

const MICRO_DETAIL_FINALIZE_WGSL = `
struct MicroDetailParams {
  size: u32,
  preset: u32,
  seed: u32,
  octaves: u32,
  scale: f32,
  relief_strength: f32,
  _pad0: u32,
  _pad1: u32,
};
@group(0) @binding(0) var<uniform> u_p: MicroDetailParams;
@group(0) @binding(1) var u_base_in: texture_2d<f32>;
@group(0) @binding(2) var u_map0: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var u_map1: texture_storage_2d<rgba8unorm, write>;

fn md_read_h(sz: u32, x: i32, y: i32) -> f32 {
  let p = i32(sz);
  let wx = ((x % p) + p) % p;
  let wy = ((y % p) + p) % p;
  return textureLoad(u_base_in, vec2<i32>(wx, wy), 0).r;
}

@compute @workgroup_size(8, 8, 1)
fn cs_bake_finalize(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (u_p.size < 64u || u_p.size > 1024u || (u_p.size & (u_p.size - 1u)) != 0u) { return; }
  if (gid.x >= u_p.size || gid.y >= u_p.size) { return; }
  let sz = u_p.size;
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let c = textureLoad(u_base_in, vec2<i32>(ix, iy), 0);
  let hc = c.r;

  let tl = md_read_h(sz, ix - 1, iy - 1);
  let tc = md_read_h(sz, ix,     iy - 1);
  let tr = md_read_h(sz, ix + 1, iy - 1);
  let ml = md_read_h(sz, ix - 1, iy);
  let mr = md_read_h(sz, ix + 1, iy);
  let bl = md_read_h(sz, ix - 1, iy + 1);
  let bc = md_read_h(sz, ix,     iy + 1);
  let br = md_read_h(sz, ix + 1, iy + 1);

  let dx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
  let dy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
  let n_scale = u_p.relief_strength * f32(sz) * 0.003125;
  let n_raw = vec3<f32>(-dx * n_scale, -dy * n_scale, 1.0);
  let n = n_raw * inverseSqrt(max(dot(n_raw, n_raw), 1e-12));

  let lap1 = hc - 0.25 * (ml + mr + tc + bc);
  let lap3 = hc - 0.25 * (
    md_read_h(sz, ix - 3, iy) +
    md_read_h(sz, ix + 3, iy) +
    md_read_h(sz, ix, iy - 3) +
    md_read_h(sz, ix, iy + 3)
  );
  let curv = clamp(0.5 + (lap1 * 4.0 + lap3 * 2.5) * max(u_p.relief_strength, 0.25), 0.0, 1.0);

  var occ = 0.0;
  occ = occ + max(md_read_h(sz, ix + 2, iy) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix - 2, iy) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix, iy + 2) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix, iy - 2) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix + 5, iy + 5) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix - 5, iy + 5) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix + 5, iy - 5) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix - 5, iy - 5) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix + 11, iy) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix - 11, iy) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix, iy + 11) - hc, 0.0);
  occ = occ + max(md_read_h(sz, ix, iy - 11) - hc, 0.0);
  let ao = clamp(1.0 - (occ / 12.0) * 2.6 * (0.5 + 0.5 * min(u_p.relief_strength, 2.0)), 0.08, 1.0);

  let rough = clamp(c.g + (1.0 - ao) * 0.22 + abs(curv - 0.5) * 0.14, 0.04, 1.0);
  let coord = vec2<i32>(ix, iy);
  textureStore(u_map0, coord, vec4<f32>(hc, ao, curv, rough));
  textureStore(u_map1, coord, vec4<f32>(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, clamp(c.b, 0.0, 1.0), clamp(c.a, 0.0, 1.0)));
}
`;

function resolveMicroDetailPreset(preset) {
  if (typeof preset === "number" && Number.isInteger(preset) && preset >= 0 && preset <= 4) {
    const entry = Object.entries(MICRO_DETAIL_PRESETS).find(([, v]) => v.id === preset);
    return [entry[0], entry[1]];
  }
  const key = String(preset ?? "obsidian_stone")
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase();
  const spec = MICRO_DETAIL_PRESETS[key];
  if (!spec) throw new RangeError(`Unknown micro-detail preset: ${preset}`);
  return [key, spec];
}

const CURL_PARTICLE_PRESETS = Object.freeze({
  ether_wisp: { id: 0, trailSegments: 10, curlFrequency: 1.25, curlStrength: 2.4, damping: 0.06, attractorStrength: 0.85, minLife: 2.5, maxLife: 6.0 },
  ember_rise: { id: 1, trailSegments: 8, curlFrequency: 1.85, curlStrength: 3.1, damping: 0.09, attractorStrength: 0.45, minLife: 1.6, maxLife: 4.2 },
  ash_drift: { id: 2, trailSegments: 6, curlFrequency: 0.75, curlStrength: 1.1, damping: 0.14, attractorStrength: 0.2, minLife: 4.5, maxLife: 9.5 },
  silk_stream: { id: 3, trailSegments: 16, curlFrequency: 0.95, curlStrength: 1.8, damping: 0.04, attractorStrength: 1.6, minLife: 3.5, maxLife: 7.5 },
  spark_burst: { id: 4, trailSegments: 8, curlFrequency: 2.8, curlStrength: 4.5, damping: 0.18, attractorStrength: -0.35, minLife: 0.6, maxLife: 1.8 },
});

const CURL_PARTICLES_COMMON_WGSL = `
struct CurlParticleParams {
  count: u32,
  preset: u32,
  trail_segments: u32,
  seed: u32,
  dt: f32,
  time: f32,
  curl_frequency: f32,
  curl_strength: f32,
  damping: f32,
  attractor_strength: f32,
  min_life: f32,
  max_life: f32,
};

struct BmCurlParticle {
  pos_age: vec4<f32>,
  vel_max_life: vec4<f32>,
};

const CP_TAU: f32 = 6.28318530718;
const CP_MAX_SPEED: f32 = 12.0;
const CP_MAX_RADIUS: f32 = 8.0;

fn cp_hash_u32(x_in: u32) -> u32 {
  var x = x_in;
  x = ((x >> 16u) ^ x) * 0x45d9f3bu;
  x = ((x >> 16u) ^ x) * 0x45d9f3bu;
  x = (x >> 16u) ^ x;
  return x;
}

fn cp_rand01(seed: u32, stream: u32) -> f32 {
  let h = cp_hash_u32(seed ^ (stream * 0x9e3779b9u));
  return f32(h & 0x00ffffffu) * (1.0 / 16777216.0);
}

fn cp_hash31_i(x: i32, y: i32, z: i32, seed: u32) -> f32 {
  let h = cp_hash_u32(
    bitcast<u32>(x) * 374761393u
      + bitcast<u32>(y) * 668265263u
      + bitcast<u32>(z) * 2147483647u
      + seed * 2246822519u
  );
  return f32(h & 0x00ffffffu) * (1.0 / 16777216.0);
}

fn cp_vnoise3(p: vec3<f32>, seed: u32) -> f32 {
  let fl = floor(p);
  let i = vec3<i32>(i32(fl.x), i32(fl.y), i32(fl.z));
  let f = p - fl;
  let u = f * f * (3.0 - 2.0 * f);
  let n000 = cp_hash31_i(i.x,     i.y,     i.z,     seed);
  let n100 = cp_hash31_i(i.x + 1, i.y,     i.z,     seed);
  let n010 = cp_hash31_i(i.x,     i.y + 1, i.z,     seed);
  let n110 = cp_hash31_i(i.x + 1, i.y + 1, i.z,     seed);
  let n001 = cp_hash31_i(i.x,     i.y,     i.z + 1, seed);
  let n101 = cp_hash31_i(i.x + 1, i.y,     i.z + 1, seed);
  let n011 = cp_hash31_i(i.x,     i.y + 1, i.z + 1, seed);
  let n111 = cp_hash31_i(i.x + 1, i.y + 1, i.z + 1, seed);
  let nx00 = mix(n000, n100, u.x);
  let nx10 = mix(n010, n110, u.x);
  let nx01 = mix(n001, n101, u.x);
  let nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

fn cp_curl3(p: vec3<f32>, seed: u32) -> vec3<f32> {
  let e = 0.05;
  let inv2e = 10.0;
  let off_y = vec3<f32>(31.4159, 17.3205, 41.4213);
  let off_z = vec3<f32>(-19.17, 53.71, 11.23);
  let sy = seed + 101u;
  let sz = seed + 211u;
  let dFz_dy = (cp_vnoise3(p + off_z + vec3<f32>(0.0, e, 0.0), sz) - cp_vnoise3(p + off_z - vec3<f32>(0.0, e, 0.0), sz)) * inv2e;
  let dFy_dz = (cp_vnoise3(p + off_y + vec3<f32>(0.0, 0.0, e), sy) - cp_vnoise3(p + off_y - vec3<f32>(0.0, 0.0, e), sy)) * inv2e;
  let dFx_dz = (cp_vnoise3(p + vec3<f32>(0.0, 0.0, e), seed) - cp_vnoise3(p - vec3<f32>(0.0, 0.0, e), seed)) * inv2e;
  let dFz_dx = (cp_vnoise3(p + off_z + vec3<f32>(e, 0.0, 0.0), sz) - cp_vnoise3(p + off_z - vec3<f32>(e, 0.0, 0.0), sz)) * inv2e;
  let dFy_dx = (cp_vnoise3(p + off_y + vec3<f32>(e, 0.0, 0.0), sy) - cp_vnoise3(p + off_y - vec3<f32>(e, 0.0, 0.0), sy)) * inv2e;
  let dFx_dy = (cp_vnoise3(p + vec3<f32>(0.0, e, 0.0), seed) - cp_vnoise3(p - vec3<f32>(0.0, e, 0.0), seed)) * inv2e;
  return vec3<f32>(dFz_dy - dFy_dz, dFx_dz - dFz_dx, dFy_dx - dFx_dy);
}

fn cp_params_valid(p: CurlParticleParams) -> bool {
  if (p.count < 1024u || p.count > 262144u || (p.count & (p.count - 1u)) != 0u) { return false; }
  if (p.trail_segments < 1u || p.trail_segments > 16u || p.preset > 4u) { return false; }
  if (!(p.dt > 0.0 && p.dt <= 0.1)) { return false; }
  if (!(p.curl_frequency >= 0.0 && p.curl_frequency <= 16.0)) { return false; }
  if (!(p.curl_strength >= 0.0 && p.curl_strength <= 32.0)) { return false; }
  if (!(p.damping >= 0.0 && p.damping <= 1.0)) { return false; }
  if (!(abs(p.attractor_strength) <= 32.0)) { return false; }
  if (!(p.min_life >= 0.05 && p.max_life >= p.min_life && p.max_life <= 60.0)) { return false; }
  return true;
}

fn cp_spawn(gid: u32, cycle: u32, p: CurlParticleParams, stagger_age: bool) -> BmCurlParticle {
  let s = p.seed ^ (gid * 747796405u) ^ (cycle * 2891336453u + 131u);
  let r1 = cp_rand01(s, 1u);
  let r2 = cp_rand01(s, 2u);
  let r3 = cp_rand01(s, 3u);
  let r4 = cp_rand01(s, 4u);
  let r5 = cp_rand01(s, 5u);
  let theta = r1 * CP_TAU;
  let cs = cos(theta);
  let sn = sin(theta);
  let cos_phi = r2 * 2.0 - 1.0;
  let sin_phi = sqrt(max(1.0 - cos_phi * cos_phi, 0.0));
  let dir = vec3<f32>(sin_phi * cs, cos_phi, sin_phi * sn);
  var pos = vec3<f32>(0.0);
  var vel = vec3<f32>(0.0);
  if (p.preset == 0u) {
    let rad = mix(0.35, 1.45, pow(max(r3, 1e-4), 0.33333334));
    pos = dir * rad;
    vel = vec3<f32>(-sn, 0.15 * cos_phi, cs) * (0.22 + 0.18 * r4);
  } else if (p.preset == 1u) {
    let rad = sqrt(max(r3, 1e-4)) * 1.15;
    pos = vec3<f32>(cs * rad, -1.2 + 0.5 * r2, sn * rad);
    vel = vec3<f32>(dir.x * 0.25, 0.55 + 0.70 * r4, dir.z * 0.25);
  } else if (p.preset == 2u) {
    let rad = sqrt(max(r3, 1e-4)) * 1.85;
    pos = vec3<f32>(cs * rad, 0.5 + 1.1 * r2, sn * rad);
    vel = vec3<f32>(0.18 * cs, -0.18 + 0.12 * r4, 0.18 * sn);
  } else if (p.preset == 3u) {
    let minor = 0.22 * sqrt(max(r3, 1e-4));
    let major = 0.95 + minor * cos_phi;
    pos = vec3<f32>(cs * major, minor * sin_phi, sn * major);
    vel = vec3<f32>(-sn, 0.08 * sin_phi, cs) * (0.75 + 0.35 * r4);
  } else {
    let rad = 0.04 + 0.16 * pow(max(r3, 1e-4), 0.33333334);
    pos = dir * rad;
    vel = dir * (1.4 + 1.8 * r4);
  }
  let max_life = mix(p.min_life, p.max_life, r5);
  let age = select(0.0, r4 * max_life * 0.92, stagger_age);
  return BmCurlParticle(vec4<f32>(pos, age), vec4<f32>(vel, max_life));
}
`;

const CURL_PARTICLES_INIT_WGSL = `${CURL_PARTICLES_COMMON_WGSL}
@group(0) @binding(0) var<uniform> u_p: CurlParticleParams;
@group(0) @binding(1) var<storage, read_write> u_particles_out: array<BmCurlParticle>;
@group(0) @binding(2) var<storage, read_write> u_trails_out: array<vec4<f32>>;

@compute @workgroup_size(64, 1, 1)
fn cs_curl_init(@builtin(global_invocation_id) gid3: vec3<u32>) {
  let gid = gid3.x;
  if (!cp_params_valid(u_p) || gid >= u_p.count) { return; }
  let pt = cp_spawn(gid, 0u, u_p, true);
  u_particles_out[gid] = pt;
  let age_frac = clamp(pt.pos_age.w / max(pt.vel_max_life.w, 1e-4), 0.0, 1.0);
  let base = gid * u_p.trail_segments;
  for (var s = 0u; s < u_p.trail_segments; s = s + 1u) {
    u_trails_out[base + s] = vec4<f32>(pt.pos_age.xyz, age_frac);
  }
}
`;

const CURL_PARTICLES_STEP_WGSL = `${CURL_PARTICLES_COMMON_WGSL}
@group(0) @binding(0) var<uniform> u_p: CurlParticleParams;
@group(0) @binding(1) var<storage, read> u_particles_in: array<BmCurlParticle>;
@group(0) @binding(2) var<storage, read_write> u_particles_out: array<BmCurlParticle>;
@group(0) @binding(3) var<storage, read_write> u_trails: array<vec4<f32>>;

@compute @workgroup_size(64, 1, 1)
fn cs_curl_step(@builtin(global_invocation_id) gid3: vec3<u32>) {
  let gid = gid3.x;
  if (!cp_params_valid(u_p) || gid >= u_p.count) { return; }
  let cur = u_particles_in[gid];
  var pos = cur.pos_age.xyz;
  let age = cur.pos_age.w + u_p.dt;
  var vel = cur.vel_max_life.xyz;
  let max_life = max(cur.vel_max_life.w, 0.05);
  let bad = !(dot(pos, pos) >= 0.0) || !(dot(vel, vel) >= 0.0) || !(age >= 0.0) || !(max_life >= 0.05);
  let base = gid * u_p.trail_segments;

  if (bad || age >= max_life) {
    let cycle = cp_hash_u32(u_p.seed ^ (gid * 2654435761u) ^ bitcast<u32>(u_p.time)) + 1u;
    let rp = cp_spawn(gid, cycle, u_p, false);
    u_particles_out[gid] = rp;
    for (var s = 0u; s < u_p.trail_segments; s = s + 1u) {
      u_trails[base + s] = vec4<f32>(rp.pos_age.xyz, 0.0);
    }
    return;
  }

  let q = pos * u_p.curl_frequency + vec3<f32>(0.0, -u_p.time * 0.22, u_p.time * 0.14);
  let curl_acc = cp_curl3(q, u_p.seed) * u_p.curl_strength;
  let r2 = dot(pos, pos);
  let inv_r = inverseSqrt(max(r2, 0.04));
  let to_center = -pos * inv_r;
  let swirl = cross(vec3<f32>(0.0, 1.0, 0.0), pos) * inv_r;
  var force = vec3<f32>(0.0);
  if (u_p.preset == 0u) {
    force = to_center * u_p.attractor_strength + swirl * (u_p.attractor_strength * 0.65);
  } else if (u_p.preset == 1u) {
    force = vec3<f32>(0.0, 1.35, 0.0) + to_center * (u_p.attractor_strength * 0.35) + swirl * (u_p.attractor_strength * 0.4);
  } else if (u_p.preset == 2u) {
    force = vec3<f32>(0.18 * sin(u_p.time * 0.5), -0.35, 0.12 * cos(u_p.time * 0.4)) + to_center * (u_p.attractor_strength * 0.2);
  } else if (u_p.preset == 3u) {
    force = to_center * (u_p.attractor_strength * 0.8) + swirl * (u_p.attractor_strength * 1.35 + 0.4);
  } else {
    force = vec3<f32>(0.0, -1.6, 0.0) + to_center * (u_p.attractor_strength * 0.15);
  }

  let damp = select(exp(-u_p.damping * u_p.dt * 6.0), 0.0, u_p.damping >= 1.0);
  vel = (vel + (curl_acc + force) * u_p.dt) * damp;
  let v2 = dot(vel, vel);
  if (v2 > CP_MAX_SPEED * CP_MAX_SPEED) {
    vel = vel * (CP_MAX_SPEED * inverseSqrt(v2));
  }
  pos = pos + vel * u_p.dt;
  let p2 = dot(pos, pos);
  if (p2 > CP_MAX_RADIUS * CP_MAX_RADIUS) {
    pos = pos * (CP_MAX_RADIUS * inverseSqrt(p2));
    vel = vel * 0.5;
  }

  u_particles_out[gid] = BmCurlParticle(vec4<f32>(pos, age), vec4<f32>(vel, max_life));
  var s = u_p.trail_segments - 1u;
  while (s > 0u) {
    u_trails[base + s] = u_trails[base + s - 1u];
    s = s - 1u;
  }
  u_trails[base] = vec4<f32>(pos, clamp(age / max_life, 0.0, 1.0));
}
`;

function resolveCurlParticlePreset(preset) {
  if (typeof preset === "number" && Number.isInteger(preset) && preset >= 0 && preset <= 4) {
    const entry = Object.entries(CURL_PARTICLE_PRESETS).find(([, v]) => v.id === preset);
    return [entry[0], entry[1]];
  }
  const key = String(preset ?? "ether_wisp")
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase();
  const spec = CURL_PARTICLE_PRESETS[key];
  if (!spec) throw new RangeError(`Unknown curl-particle preset: ${preset}`);
  return [key, spec];
}

const MESH_PRESETS = Object.freeze({
  torus_knot: { id: 0, segments: 72, rings: 20, subdivisions: 2, p: 2, q: 3, radius: 0.78, tubeRadius: 0.2, height: 1.6 },
  icosphere: { id: 1, segments: 32, rings: 16, subdivisions: 2, p: 2, q: 3, radius: 0.92, tubeRadius: 0.2, height: 1.84 },
  lathe_column: { id: 2, segments: 48, rings: 32, subdivisions: 2, p: 2, q: 3, radius: 0.52, tubeRadius: 0.2, height: 1.95 },
  ribbed_mask: { id: 3, segments: 36, rings: 32, subdivisions: 2, p: 2, q: 3, radius: 0.86, tubeRadius: 0.16, height: 1.85 },
  wing_blade: { id: 4, segments: 40, rings: 20, subdivisions: 2, p: 2, q: 3, radius: 0.95, tubeRadius: 0.18, height: 2.05 },
});

const MESH_STAGE_WGSL = `
struct MeshStageUniforms {
  cam: vec4<f32>,
  viewport: vec4<f32>,
  key_dir_rough: vec4<f32>,
  key_col_metal: vec4<f32>,
  rim_dir_sss: vec4<f32>,
  rim_col_rim: vec4<f32>,
  base_col_bloom: vec4<f32>,
  emissive_pad: vec4<f32>,
  sss_col_pad: vec4<f32>,
  micro: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u_mesh: MeshStageUniforms;
@group(0) @binding(1) var u_micro_samp: sampler;
@group(0) @binding(2) var u_micro_map0: texture_2d<f32>;
@group(0) @binding(3) var u_micro_map1: texture_2d<f32>;

struct MeshVsIn {
  @location(0) pos: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) tangent: vec4<f32>,
  @location(3) uv: vec2<f32>,
};

struct MeshVsOut {
  @builtin(position) position: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_normal: vec3<f32>,
  @location(2) world_tangent: vec4<f32>,
  @location(3) uv: vec2<f32>,
  @location(4) cam_pos: vec3<f32>,
};

@vertex fn vs_mesh(v: MeshVsIn) -> MeshVsOut {
  let yaw = u_mesh.cam.x;
  let pitch = clamp(u_mesh.cam.y, -1.45, 1.45);
  let dist = max(u_mesh.cam.z, 0.5);
  let fov = clamp(u_mesh.cam.w, 0.2, 2.2);
  let aspect = max(u_mesh.viewport.x, 1e-4);
  let cp = cos(pitch);
  let sp = sin(pitch);
  let sy = sin(yaw);
  let cy = cos(yaw);
  let cam_pos = vec3<f32>(sy * cp, sp, cy * cp) * dist;
  let fwd = bm_safe_norm(-cam_pos);
  let right = bm_safe_norm(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = bm_safe_norm(cross(right, fwd));
  let rel = v.pos - cam_pos;
  let vx = dot(rel, right);
  let vy = dot(rel, up);
  let vz = dot(rel, fwd);
  let f = 1.0 / tan(fov * 0.5);
  let near_z = 0.1;
  let far_z = 100.0;
  let cz = (far_z / (far_z - near_z)) * vz - (far_z * near_z) / (far_z - near_z);
  var out: MeshVsOut;
  out.position = vec4<f32>(vx * f / aspect, vy * f, cz, vz);
  out.world_pos = v.pos;
  out.world_normal = v.normal;
  out.world_tangent = v.tangent;
  out.uv = v.uv;
  out.cam_pos = cam_pos;
  return out;
}

@fragment fn fs_mesh(in: MeshVsOut) -> @location(0) vec4<f32> {
  var n = bm_safe_norm(in.world_normal);
  var rough = u_mesh.key_dir_rough.w;
  var cavity_ao = clamp(0.65 + 0.35 * n.y, 0.35, 1.0);
  if (u_mesh.micro.z > 0.5 && u_mesh.micro.x > 0.0) {
    let ms = bm_sample_micro_detail(u_micro_map0, u_micro_map1, u_micro_samp, in.uv, max(u_mesh.micro.y, 0.25));
    let tan_v = select(-in.world_tangent.xyz, in.world_tangent.xyz, in.world_tangent.w >= 0.0);
    n = bm_perturb_normal_micro(n, tan_v, ms.normal_xy, u_mesh.micro.x);
    cavity_ao = cavity_ao * mix(1.0, clamp(ms.ao, 0.08, 1.0), clamp(u_mesh.micro.x, 0.0, 1.0));
    rough = clamp(mix(rough, ms.roughness, clamp(u_mesh.micro.x * 0.6, 0.0, 0.85)), 0.04, 1.0);
  }
  let lp = BmMeshLightParams(
    in.cam_pos - in.world_pos,
    u_mesh.key_dir_rough.xyz,
    u_mesh.key_col_metal.xyz,
    u_mesh.rim_dir_sss.xyz,
    u_mesh.rim_col_rim.xyz,
    u_mesh.base_col_bloom.xyz,
    u_mesh.emissive_pad.xyz,
    u_mesh.sss_col_pad.xyz,
    rough,
    u_mesh.key_col_metal.w,
    u_mesh.rim_dir_sss.w,
    u_mesh.rim_col_rim.w,
    u_mesh.base_col_bloom.w,
    cavity_ao
  );
  return vec4<f32>(bm_shade_pbr_sss(lp, n), 1.0);
}
`;

function resolveMeshPreset(preset) {
  if (typeof preset === "number" && Number.isInteger(preset) && preset >= 0 && preset <= 4) {
    const entry = Object.entries(MESH_PRESETS).find(([, v]) => v.id === preset);
    return [entry[0], entry[1]];
  }
  const key = String(preset ?? "torus_knot")
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase();
  const spec = MESH_PRESETS[key];
  if (!spec) throw new RangeError(`Unknown mesh preset: ${preset}`);
  return [key, spec];
}

function msNorm3(x, y, z) {
  const l2 = x * x + y * y + z * z;
  if (!(l2 > 1e-12) || !Number.isFinite(l2)) return [0, 1, 0];
  const inv = 1 / Math.sqrt(l2);
  return [x * inv, y * inv, z * inv];
}

function msCross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function msOrthoTangent(nx, ny, nz, tx, ty, tz) {
  const d = tx * nx + ty * ny + tz * nz;
  const rx = tx - nx * d, ry = ty - ny * d, rz = tz - nz * d;
  if (rx * rx + ry * ry + rz * rz >= 1e-8) return msNorm3(rx, ry, rz);
  const [ax, ay, az] = Math.abs(nx) > 0.9 ? [0, 0, 1] : [1, 0, 0];
  const d2 = ax * nx + ay * ny + az * nz;
  return msNorm3(ax - nx * d2, ay - ny * d2, az - nz * d2);
}

function msPushVert(verts, px, py, pz, nxi, nyi, nzi, txi, tyi, tzi, u, v) {
  const [nx, ny, nz] = msNorm3(nxi, nyi, nzi);
  const [tx, ty, tz] = msOrthoTangent(nx, ny, nz, txi, tyi, tzi);
  verts.push(px, py, pz, nx, ny, nz, tx, ty, tz, 1, u, v);
}

function buildProceduralMeshData(opts = {}) {
  const [preset, spec] = resolveMeshPreset(opts.preset ?? "torus_knot");
  const segments = opts.segments === undefined ? spec.segments : Number(opts.segments);
  if (!Number.isInteger(segments) || segments < 8 || segments > 256) {
    throw new RangeError(`mesh segments must be an integer in 8..=256 (got ${opts.segments})`);
  }
  const rings = opts.rings === undefined ? spec.rings : Number(opts.rings);
  if (!Number.isInteger(rings) || rings < 4 || rings > 128) {
    throw new RangeError(`mesh rings must be an integer in 4..=128 (got ${opts.rings})`);
  }
  const subdivisions = opts.subdivisions === undefined ? spec.subdivisions : Number(opts.subdivisions);
  if (!Number.isInteger(subdivisions) || subdivisions < 0 || subdivisions > 4) {
    throw new RangeError(`mesh subdivisions must be an integer in 0..=4 (got ${opts.subdivisions})`);
  }
  const p = opts.p === undefined ? spec.p : Number(opts.p);
  const q = opts.q === undefined ? spec.q : Number(opts.q);
  if (!Number.isInteger(p) || p < 1 || p > 12 || !Number.isInteger(q) || q < 1 || q > 12) {
    throw new RangeError(`mesh knot p,q must be integers in 1..=12 (got ${opts.p}, ${opts.q})`);
  }
  const radius = opts.radius === undefined ? spec.radius : Number(opts.radius);
  if (!Number.isFinite(radius) || radius < 0.05 || radius > 4.0) {
    throw new RangeError(`mesh radius must be in 0.05..=4.0 (got ${opts.radius})`);
  }
  const tubeRadius = opts.tubeRadius === undefined ? spec.tubeRadius : Number(opts.tubeRadius);
  if (!Number.isFinite(tubeRadius) || tubeRadius < 0.02 || tubeRadius > 1.5 || (preset === "torus_knot" && tubeRadius >= radius)) {
    throw new RangeError(`mesh tubeRadius must be in 0.02..=1.5 and < radius for torus_knot (got ${opts.tubeRadius})`);
  }
  const height = opts.height === undefined ? spec.height : Number(opts.height);
  if (!Number.isFinite(height) || height < 0.1 || height > 6.0) {
    throw new RangeError(`mesh height must be in 0.1..=6.0 (got ${opts.height})`);
  }

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const verts = [];
  const idx = [];
  const TAU = Math.PI * 2;

  if (preset === "torus_knot") {
    const knotPos = (t) => {
      const r = (2 + Math.cos(q * t)) * radius * 0.4;
      return [r * Math.cos(p * t), Math.sin(q * t) * radius * 0.52, r * Math.sin(p * t)];
    };
    const pts = [], tans = [], nrms = [];
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * TAU;
      pts.push(knotPos(t));
      const a = knotPos(t - 0.001), b = knotPos(t + 0.001);
      const ft = msNorm3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      tans.push(ft);
      nrms.push(i === 0 ? msOrthoTangent(ft[0], ft[1], ft[2], 0, 1, 0) : msOrthoTangent(ft[0], ft[1], ft[2], nrms[i - 1][0], nrms[i - 1][1], nrms[i - 1][2]));
    }
    const nl = nrms[segments], n0 = nrms[0], t0 = tans[0];
    const cr = msCross3(nl[0], nl[1], nl[2], n0[0], n0[1], n0[2]);
    const twistErr = Math.atan2(cr[0] * t0[0] + cr[1] * t0[1] + cr[2] * t0[2], nl[0] * n0[0] + nl[1] * n0[1] + nl[2] * n0[2]);
    const stride = rings + 1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const ft = tans[i], b0 = nrms[i];
      const ang = twistErr * u;
      const k = msCross3(ft[0], ft[1], ft[2], b0[0], b0[1], b0[2]);
      const fn = i === segments ? n0 : msNorm3(b0[0] * Math.cos(ang) + k[0] * Math.sin(ang), b0[1] * Math.cos(ang) + k[1] * Math.sin(ang), b0[2] * Math.cos(ang) + k[2] * Math.sin(ang));
      const fb = msCross3(ft[0], ft[1], ft[2], fn[0], fn[1], fn[2]);
      const cc = i === segments ? pts[0] : pts[i];
      for (let j = 0; j <= rings; j++) {
        const v = j / rings, phi = v * TAU, cp = Math.cos(phi), sp = Math.sin(phi);
        const rnx = fn[0] * cp + fb[0] * sp, rny = fn[1] * cp + fb[1] * sp, rnz = fn[2] * cp + fb[2] * sp;
        msPushVert(verts, cc[0] + rnx * tubeRadius, cc[1] + rny * tubeRadius, cc[2] + rnz * tubeRadius, rnx, rny, rnz, ft[0], ft[1], ft[2], u, v);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < rings; j++) {
        const i00 = i * stride + j, i01 = i00 + 1, i10 = (i + 1) * stride + j, i11 = i10 + 1;
        idx.push(i00, i01, i11, i00, i11, i10);
      }
    }
  } else if (preset === "icosphere") {
    const phi = (1 + Math.sqrt(5)) * 0.5;
    const raw = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
    ];
    const pos = raw.map(([x, y, z]) => {
      const n = msNorm3(x, y, z);
      return [n[0] * radius, n[1] * radius, n[2] * radius];
    });
    let tris = [
      0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11,
      1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
      3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9,
      4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
    ];
    for (let t = 0; t < tris.length; t += 3) {
      const a = pos[tris[t]], b = pos[tris[t + 1]], c = pos[tris[t + 2]];
      const cr = msCross3(b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      if (cr[0] * (a[0] + b[0] + c[0]) + cr[1] * (a[1] + b[1] + c[1]) + cr[2] * (a[2] + b[2] + c[2]) < 0) {
        const tmp = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = tmp;
      }
    }
    const cache = new Map();
    const mid = (ia, ib) => {
      const a = Math.min(ia, ib), b = Math.max(ia, ib);
      const key = `${a}:${b}`;
      if (cache.has(key)) return cache.get(key);
      const pa = pos[a], pb = pos[b], n = msNorm3(pa[0] + pb[0], pa[1] + pb[1], pa[2] + pb[2]);
      const id = pos.length;
      pos.push([n[0] * radius, n[1] * radius, n[2] * radius]);
      cache.set(key, id);
      return id;
    };
    for (let s = 0; s < subdivisions; s++) {
      const next = [];
      for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t], b = tris[t + 1], c = tris[t + 2];
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
      }
      tris = next;
    }
    for (const [px, py, pz] of pos) {
      const [nx, ny, nz] = msNorm3(px, py, pz);
      msPushVert(verts, px, py, pz, nx, ny, nz, -nz, 0, nx, Math.atan2(nz, nx) / TAU + 0.5, Math.acos(clamp(ny, -1, 1)) / Math.PI);
    }
    idx.push(...tris);
  } else if (preset === "lathe_column") {
    const colPos = (u, v) => {
      const theta = u * TAU;
      let br = 1.08;
      if (v < 0.08) br = 1.28 - (v / 0.08) * 0.14;
      else if (v < 0.16) { const t = (v - 0.08) / 0.08; br = 1.14 - 0.24 * t + 0.08 * Math.sin(t * Math.PI); }
      else if (v < 0.84) { const s = (v - 0.16) / 0.68; br = 0.9 - 0.16 * s + 0.06 * Math.sin(s * Math.PI); }
      else if (v < 0.92) { const t = (v - 0.84) / 0.08; br = 0.74 + 0.34 * t - 0.06 * Math.sin(t * Math.PI); }
      else br = 1.08 + ((v - 0.92) / 0.08) * 0.22;
      const shaft = (v > 0.18 && v < 0.82) ? Math.sin(((v - 0.18) / 0.64) * Math.PI) : 0;
      const fw = 0.5 + 0.5 * Math.cos(theta * 12);
      const rad = radius * br * (1 - 0.085 * fw * fw * shaft);
      return [rad * Math.cos(theta), (v - 0.5) * height, rad * Math.sin(theta)];
    };
    const stride = rings + 1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      for (let j = 0; j <= rings; j++) {
        const v = j / rings;
        const pp = colPos(u, v), u1 = colPos(u + 0.002, v), u0 = colPos(u - 0.002, v);
        const v1 = colPos(u, clamp(v + 0.002, 0, 1)), v0 = colPos(u, clamp(v - 0.002, 0, 1));
        const du = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]];
        const dv = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
        const n = msCross3(dv[0], dv[1], dv[2], du[0], du[1], du[2]);
        msPushVert(verts, pp[0], pp[1], pp[2], n[0], n[1], n[2], du[0], du[1], du[2], u, v);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < rings; j++) {
        const i00 = i * stride + j, i01 = i00 + 1, i10 = (i + 1) * stride + j, i11 = i10 + 1;
        idx.push(i00, i01, i11, i00, i11, i10);
      }
    }
    const botC = verts.length / 12;
    msPushVert(verts, 0, -0.5 * height, 0, 0, -1, 0, 1, 0, 0, 0.5, 0.5);
    const botS = botC + 1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, pp = colPos(u, 0);
      msPushVert(verts, pp[0], pp[1], pp[2], 0, -1, 0, 1, 0, 0, 0.5 + 0.5 * Math.cos(u * TAU), 0.5 + 0.5 * Math.sin(u * TAU));
    }
    for (let i = 0; i < segments; i++) idx.push(botC, botS + i, botS + i + 1);
    const topC = verts.length / 12;
    msPushVert(verts, 0, 0.5 * height, 0, 0, 1, 0, 1, 0, 0, 0.5, 0.5);
    const topS = topC + 1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, pp = colPos(u, 1);
      msPushVert(verts, pp[0], pp[1], pp[2], 0, 1, 0, 1, 0, 0, 0.5 + 0.5 * Math.cos(u * TAU), 0.5 + 0.5 * Math.sin(u * TAU));
    }
    for (let i = 0; i < segments; i++) idx.push(topC, topS + i + 1, topS + i);
  } else if (preset === "ribbed_mask") {
    const maskPos = (u, v) => {
      const sx = u * 2 - 1, sy = v * 2 - 1;
      const chin = 0.62 + 0.38 * (0.5 + 0.5 * sy);
      const oval = Math.sqrt(clamp(1 - 0.32 * sy * sy, 0.16, 1));
      const ang = sx * 1.18;
      const x = radius * 0.85 * chin * oval * Math.sin(ang);
      const y = sy * height * 0.5;
      const dome = radius * 0.56 * Math.cos(ang) * Math.sqrt(clamp(1 - 0.42 * sy * sy, 0.12, 1));
      const brow = 0.11 * radius * Math.exp(-((sy - 0.34) ** 2) * 28) * (1 - 0.4 * sx * sx);
      const nose = 0.16 * radius * Math.exp(-(sx * sx) * 36) * Math.exp(-((sy - 0.04) ** 2) * 8);
      const eye = -0.14 * radius * (Math.exp(-(((sx + 0.36) ** 2) + ((sy - 0.18) ** 2)) * 32) + Math.exp(-(((sx - 0.36) ** 2) + ((sy - 0.18) ** 2)) * 32));
      const ribs = 0.042 * radius * Math.sin(sx * Math.PI * 7) * (0.35 + 0.65 * Math.abs(sx));
      return [x, y, dome + brow + nose + eye + ribs];
    };
    const stride = rings + 1, grid = (segments + 1) * stride, thick = radius * 0.11;
    const fPts = [], bPts = [], fNrms = [];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      for (let j = 0; j <= rings; j++) {
        const v = j / rings;
        const pp = maskPos(u, v);
        const u1 = maskPos(clamp(u + 0.002, 0, 1), v), u0 = maskPos(clamp(u - 0.002, 0, 1), v);
        const v1 = maskPos(u, clamp(v + 0.002, 0, 1)), v0 = maskPos(u, clamp(v - 0.002, 0, 1));
        const du = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]];
        const dv = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
        const fn = msNorm3(...msCross3(du[0], du[1], du[2], dv[0], dv[1], dv[2]));
        msPushVert(verts, pp[0], pp[1], pp[2], fn[0], fn[1], fn[2], du[0], du[1], du[2], u, v);
        fPts.push(pp);
        fNrms.push(fn);
        bPts.push([pp[0], pp[1], pp[2] - thick]);
      }
    }
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      for (let j = 0; j <= rings; j++) {
        const v = j / rings, k = i * stride + j;
        const bp = bPts[k], fn = fNrms[k];
        msPushVert(verts, bp[0], bp[1], bp[2], -fn[0], -fn[1], -fn[2], -1, 0, 0, u, v);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < rings; j++) {
        const i00 = i * stride + j, i01 = i00 + 1, i10 = (i + 1) * stride + j, i11 = i10 + 1;
        idx.push(i00, i10, i11, i00, i11, i01);
        idx.push(grid + i00, grid + i11, grid + i10, grid + i00, grid + i01, grid + i11);
      }
    }
    const pushEdge = (a, b, c, d) => {
      const n = msNorm3(...msCross3(b[0] - a[0], b[1] - a[1], b[2] - a[2], d[0] - a[0], d[1] - a[1], d[2] - a[2]));
      const t = msNorm3(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      const base = verts.length / 12;
      msPushVert(verts, a[0], a[1], a[2], n[0], n[1], n[2], t[0], t[1], t[2], 0, 0);
      msPushVert(verts, b[0], b[1], b[2], n[0], n[1], n[2], t[0], t[1], t[2], 0, 1);
      msPushVert(verts, c[0], c[1], c[2], n[0], n[1], n[2], t[0], t[1], t[2], 1, 1);
      msPushVert(verts, d[0], d[1], d[2], n[0], n[1], n[2], t[0], t[1], t[2], 1, 0);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (let i = 0; i < segments; i++) {
      const k0 = i * stride, k1 = (i + 1) * stride, t0 = k0 + rings, t1 = k1 + rings;
      pushEdge(fPts[k0], bPts[k0], bPts[k1], fPts[k1]);
      pushEdge(fPts[t0], fPts[t1], bPts[t1], bPts[t0]);
    }
    for (let j = 0; j < rings; j++) {
      const l0 = j, l1 = j + 1, r0 = segments * stride + j, r1 = r0 + 1;
      pushEdge(fPts[l0], fPts[l1], bPts[l1], bPts[l0]);
      pushEdge(fPts[r0], bPts[r0], bPts[r1], fPts[r1]);
    }
  } else {
    const spine = (u) => [(u - 0.5) * height, 0.24 * radius * Math.sin(u * Math.PI * 0.9), -0.46 * radius * u * u];
    const wingPos = (u, v) => {
      const [sx, sy, sz] = spine(u);
      const phi = v * TAU;
      const taper = (1 - 0.62 * u) * (0.72 + 0.28 * Math.sin(u * Math.PI * 0.85));
      const rib = 1 + 0.08 * Math.sin(u * 18) * (1 - 0.3 * u);
      const chord = radius * 0.56 * taper * rib, thick = chord * 0.24;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const lz = cp * chord * 0.5, ly = sp * thick * (0.58 + 0.42 * (0.5 + 0.5 * cp));
      const tw = u * 0.42, ct = Math.cos(tw), st = Math.sin(tw);
      return [sx, sy + ly * ct - lz * st, sz + ly * st + lz * ct];
    };
    const stride = rings + 1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      for (let j = 0; j <= rings; j++) {
        const v = j / rings;
        const pp = wingPos(u, v);
        const u1 = wingPos(clamp(u + 0.002, 0, 1), v), u0 = wingPos(clamp(u - 0.002, 0, 1), v);
        const v1 = wingPos(u, v + 0.002), v0 = wingPos(u, v - 0.002);
        const du = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]];
        const dv = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
        const n = msCross3(du[0], du[1], du[2], dv[0], dv[1], dv[2]);
        msPushVert(verts, pp[0], pp[1], pp[2], n[0], n[1], n[2], du[0], du[1], du[2], u, v);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < rings; j++) {
        const i00 = i * stride + j, i01 = i00 + 1, i10 = (i + 1) * stride + j, i11 = i10 + 1;
        idx.push(i00, i10, i11, i00, i11, i01);
      }
    }
    const r0 = spine(0), rootC = verts.length / 12;
    msPushVert(verts, r0[0], r0[1], r0[2], -1, 0, 0, 0, 0, 1, 0.5, 0.5);
    const rootS = rootC + 1;
    for (let j = 0; j <= rings; j++) {
      const v = j / rings, pp = wingPos(0, v);
      msPushVert(verts, pp[0], pp[1], pp[2], -1, 0, 0, 0, 0, 1, 0.5 + 0.5 * Math.cos(v * TAU), 0.5 + 0.5 * Math.sin(v * TAU));
    }
    for (let j = 0; j < rings; j++) idx.push(rootC, rootS + j, rootS + j + 1);
    const t1 = spine(1), tipC = verts.length / 12;
    msPushVert(verts, t1[0], t1[1], t1[2], 1, 0, 0, 0, 0, 1, 0.5, 0.5);
    const tipS = tipC + 1;
    for (let j = 0; j <= rings; j++) {
      const v = j / rings, pp = wingPos(1, v);
      msPushVert(verts, pp[0], pp[1], pp[2], 1, 0, 0, 0, 0, 1, 0.5 + 0.5 * Math.cos(v * TAU), 0.5 + 0.5 * Math.sin(v * TAU));
    }
    for (let j = 0; j < rings; j++) idx.push(tipC, tipS + j + 1, tipS + j);
  }

  return {
    preset,
    presetId: spec.id,
    vertexCount: verts.length / 12,
    indexCount: idx.length,
    strideBytes: 48,
    vertices: new Float32Array(verts),
    indices: new Uint32Array(idx),
  };
}

function packMeshStageUniforms(params, targetW, targetH, hasMicroAtlas) {
  const inRange = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
  if (!Number.isInteger(targetW) || targetW < 16 || targetW > 4096 || !Number.isInteger(targetH) || targetH < 16 || targetH > 4096) {
    throw new RangeError(`mesh viewport must be integers in 16..=4096 (got ${targetW}x${targetH})`);
  }
  const yaw = params.yaw === undefined ? 0.55 : Number(params.yaw);
  const pitch = params.pitch === undefined ? 0.28 : Number(params.pitch);
  const distance = params.distance === undefined ? 3.2 : Number(params.distance);
  const fov = params.fovRadians === undefined ? 0.78539816 : Number(params.fovRadians);
  const time = params.time === undefined ? 0 : Number(params.time);
  if (!Number.isFinite(yaw) || !inRange(pitch, -1.45, 1.45) || !inRange(distance, 0.5, 40) || !inRange(fov, 0.2, 2.2) || !Number.isFinite(time)) {
    throw new RangeError("mesh camera parameters out of bounds");
  }
  const keyDir = params.keyLightDir || [0.577, 0.65, 0.49];
  const rimDir = params.rimLightDir || [-0.62, 0.35, -0.7];
  const keyCol = params.keyLightColor || [2.6, 2.35, 2.05];
  const rimCol = params.rimLightColor || [0.95, 1.35, 2.15];
  const baseCol = params.baseColor || [0.62, 0.58, 0.55];
  const emissive = params.emissiveColor || [1.25, 0.28, 0.14];
  const sssCol = params.sssColor || [0.95, 0.28, 0.16];
  const kl2 = keyDir[0] * keyDir[0] + keyDir[1] * keyDir[1] + keyDir[2] * keyDir[2];
  const rl2 = rimDir[0] * rimDir[0] + rimDir[1] * rimDir[1] + rimDir[2] * rimDir[2];
  if (!Number.isFinite(kl2) || kl2 <= 1e-6 || !Number.isFinite(rl2) || rl2 <= 1e-6) {
    throw new RangeError("mesh light directions must be finite and non-zero");
  }
  if (!keyCol.every((c) => inRange(Number(c), 0, 64)) || !rimCol.every((c) => inRange(Number(c), 0, 64))) {
    throw new RangeError("mesh light colors must be in 0..=64");
  }
  const roughness = params.roughness === undefined ? 0.32 : Number(params.roughness);
  const metallic = params.metallic === undefined ? 0.35 : Number(params.metallic);
  const sssStrength = params.sssStrength === undefined ? 0.45 : Number(params.sssStrength);
  const rimStrength = params.rimStrength === undefined ? 0.85 : Number(params.rimStrength);
  const emissiveBloomGain = params.emissiveBloomGain === undefined ? 0.35 : Number(params.emissiveBloomGain);
  if (!baseCol.every((c) => inRange(Number(c), 0, 1))
      || !emissive.every((c) => inRange(Number(c), 0, 64))
      || !sssCol.every((c) => inRange(Number(c), 0, 1))
      || !inRange(roughness, 0.04, 1)
      || !inRange(metallic, 0, 1)
      || !inRange(sssStrength, 0, 2)
      || !inRange(rimStrength, 0, 4)
      || !inRange(emissiveBloomGain, 0, 8)) {
    throw new RangeError("mesh material parameters out of bounds");
  }
  const microStrength = params.microDetailStrength === undefined ? (hasMicroAtlas ? 0.85 : 0) : Number(params.microDetailStrength);
  const microTiling = params.microDetailTiling === undefined ? 4.0 : Number(params.microDetailTiling);
  const useMicro = params.useMicroDetail === undefined ? (hasMicroAtlas && microStrength > 0 ? 1 : 0) : (params.useMicroDetail ? 1 : 0);
  if (!inRange(microStrength, 0, 4) || !inRange(microTiling, 0.25, 64)) {
    throw new RangeError("mesh micro-detail parameters out of bounds");
  }
  const kn = msNorm3(keyDir[0], keyDir[1], keyDir[2]);
  const rn = msNorm3(rimDir[0], rimDir[1], rimDir[2]);
  return new Float32Array([
    yaw, pitch, distance, fov,
    targetW / targetH, targetW, targetH, time,
    kn[0], kn[1], kn[2], roughness,
    Number(keyCol[0]), Number(keyCol[1]), Number(keyCol[2]), metallic,
    rn[0], rn[1], rn[2], sssStrength,
    Number(rimCol[0]), Number(rimCol[1]), Number(rimCol[2]), rimStrength,
    Number(baseCol[0]), Number(baseCol[1]), Number(baseCol[2]), emissiveBloomGain,
    Number(emissive[0]), Number(emissive[1]), Number(emissive[2]), 0,
    Number(sssCol[0]), Number(sssCol[1]), Number(sssCol[2]), 0,
    microStrength, microTiling, useMicro, 0,
  ]);
}

const COMPACT_MESH_HEADER_BYTES = 20;
const COMPACT_MESH_VERTEX_STRIDE = 48;
const COMPACT_MESH_MAX_VERTS = 262144;
const COMPACT_MESH_MAX_INDICES = 786432;
const COMPACT_MESH_KNOWN_FLAGS = 7;

const STRAND_HAIR_PRESETS = Object.freeze({
  wet_porcelain_locks: { id: 0, strandCount: 192, segsPerStrand: 14, seed: 1, length: 1.52, width: 0.072, taper: 0.84, curlAmp: 0.12, curlFreq: 2.6, gravity: 0.88, parting: 0.26, crownRadius: 0.4, clumpSpread: 0.1 },
  seraph_feather_plume: { id: 1, strandCount: 128, segsPerStrand: 12, seed: 2, length: 1.65, width: 0.165, taper: 0.72, curlAmp: 0.09, curlFreq: 1.4, gravity: -0.18, parting: 0.35, crownRadius: 0.28, clumpSpread: 0.24 },
  silken_veil: { id: 2, strandCount: 256, segsPerStrand: 16, seed: 3, length: 1.78, width: 0.056, taper: 0.58, curlAmp: 0.11, curlFreq: 1.9, gravity: 0.96, parting: 0.1, crownRadius: 0.48, clumpSpread: 0.08 },
  storm_tendrils: { id: 3, strandCount: 160, segsPerStrand: 18, seed: 4, length: 1.85, width: 0.064, taper: 0.9, curlAmp: 0.36, curlFreq: 4.2, gravity: 0.25, parting: 0.15, crownRadius: 0.34, clumpSpread: 0.28 },
});

const STRAND_HAIR_WGSL = `
struct StrandHairUniforms {
  cam: vec4<f32>,
  viewport: vec4<f32>,
  key_dir_rough: vec4<f32>,
  key_col_metal: vec4<f32>,
  rim_dir_sss: vec4<f32>,
  rim_col_rim: vec4<f32>,
  base_col_bloom: vec4<f32>,
  emissive_pad: vec4<f32>,
  sss_col_pad: vec4<f32>,
  micro: vec4<f32>,
  hair0: vec4<f32>,
  hair1: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u_strand: StrandHairUniforms;

struct StrandVsIn {
  @location(0) pos: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) tangent: vec4<f32>,
  @location(3) uv: vec2<f32>,
};

struct StrandVsOut {
  @builtin(position) position: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_normal: vec3<f32>,
  @location(2) world_tangent: vec4<f32>,
  @location(3) uv: vec2<f32>,
  @location(4) cam_pos: vec3<f32>,
};

@vertex fn vs_strand(v: StrandVsIn) -> StrandVsOut {
  let yaw = u_strand.cam.x;
  let pitch = clamp(u_strand.cam.y, -1.45, 1.45);
  let dist = max(u_strand.cam.z, 0.5);
  let fov = clamp(u_strand.cam.w, 0.2, 2.2);
  let aspect = max(u_strand.viewport.x, 1e-4);
  let t = u_strand.viewport.w;
  let cp = cos(pitch);
  let sp = sin(pitch);
  let sy = sin(yaw);
  let cy = cos(yaw);
  let cam_pos = vec3<f32>(sy * cp, sp, cy * cp) * dist;
  let fwd = bm_safe_norm(-cam_pos);
  let right = bm_safe_norm(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = bm_safe_norm(cross(right, fwd));
  var wp = v.pos;
  let wind = clamp(u_strand.hair1.w, 0.0, 1.0) * v.uv.y * v.uv.y;
  if (wind > 0.0) {
    wp.x = wp.x + sin(t * 2.1 + wp.z * 3.2 + v.uv.y * 4.0) * 0.14 * wind;
    wp.z = wp.z + cos(t * 1.7 + wp.x * 2.8 + v.uv.y * 3.5) * 0.10 * wind;
  }
  let rel = wp - cam_pos;
  let vx = dot(rel, right);
  let vy = dot(rel, up);
  let vz = dot(rel, fwd);
  let f = 1.0 / tan(fov * 0.5);
  let near_z = 0.1;
  let far_z = 100.0;
  let cz = (far_z / (far_z - near_z)) * vz - (far_z * near_z) / (far_z - near_z);
  var out: StrandVsOut;
  out.position = vec4<f32>(vx * f / aspect, vy * f, cz, vz);
  out.world_pos = wp;
  out.world_normal = v.normal;
  out.world_tangent = v.tangent;
  out.uv = v.uv;
  out.cam_pos = cam_pos;
  return out;
}

@fragment fn fs_strand(in: StrandVsOut, @builtin(front_facing) front_facing: bool) -> @location(0) vec4<f32> {
  let alpha = bm_feather_barb_alpha(in.uv, u_strand.hair1.x, u_strand.hair1.y);
  if (alpha < u_strand.hair1.z) {
    discard;
  }
  let n = bm_safe_norm(in.world_normal) * select(-1.0, 1.0, front_facing);
  let lp = BmMeshLightParams(
    in.cam_pos - in.world_pos,
    u_strand.key_dir_rough.xyz,
    u_strand.key_col_metal.xyz,
    u_strand.rim_dir_sss.xyz,
    u_strand.rim_col_rim.xyz,
    u_strand.base_col_bloom.xyz,
    u_strand.emissive_pad.xyz,
    u_strand.sss_col_pad.xyz,
    u_strand.key_dir_rough.w,
    u_strand.key_col_metal.w,
    u_strand.rim_dir_sss.w,
    u_strand.rim_col_rim.w,
    u_strand.base_col_bloom.w,
    clamp(0.72 + 0.28 * n.y, 0.35, 1.0)
  );
  let rgb = bm_kajiya_kay_hair(
    lp,
    n,
    in.world_tangent.xyz,
    in.uv,
    u_strand.hair0.x,
    u_strand.hair0.y,
    u_strand.hair0.z,
    u_strand.hair0.w,
    u_strand.micro.x
  );
  return vec4<f32>(rgb, alpha);
}
`;

function resolveStrandHairPreset(preset) {
  if (typeof preset === "number" && Number.isInteger(preset) && preset >= 0 && preset <= 3) {
    const entry = Object.entries(STRAND_HAIR_PRESETS).find(([, v]) => v.id === preset);
    return [entry[0], entry[1]];
  }
  const key = String(preset ?? "wet_porcelain_locks")
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase();
  const spec = STRAND_HAIR_PRESETS[key];
  if (!spec) throw new RangeError(`Unknown strand-hair preset: ${preset}`);
  return [key, spec];
}

function shHashU32(xIn) {
  let x = (xIn >>> 0);
  x = Math.imul((x >>> 16) ^ x, 0x45d9f3b) >>> 0;
  x = Math.imul((x >>> 16) ^ x, 0x45d9f3b) >>> 0;
  return ((x >>> 16) ^ x) >>> 0;
}

function shRand01(seed, stream) {
  const h = shHashU32((seed ^ Math.imul(stream >>> 0, 0x9e3779b9)) >>> 0);
  return (h & 0x00ffffff) / 16777216;
}

function buildStrandHairData(opts = {}) {
  const inRange = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
  const [preset, spec] = resolveStrandHairPreset(opts.preset ?? "wet_porcelain_locks");
  const strandCount = opts.strandCount === undefined ? spec.strandCount : Number(opts.strandCount);
  if (!Number.isInteger(strandCount) || strandCount < 16 || strandCount > 4096) {
    throw new RangeError(`strandCount must be an integer in 16..=4096 (got ${opts.strandCount})`);
  }
  const segsPerStrand = opts.segsPerStrand === undefined ? spec.segsPerStrand : Number(opts.segsPerStrand);
  if (!Number.isInteger(segsPerStrand) || segsPerStrand < 4 || segsPerStrand > 24) {
    throw new RangeError(`segsPerStrand must be an integer in 4..=24 (got ${opts.segsPerStrand})`);
  }
  const seed = opts.seed === undefined ? spec.seed : (Number(opts.seed) >>> 0);
  const length = opts.length === undefined ? spec.length : Number(opts.length);
  const width = opts.width === undefined ? spec.width : Number(opts.width);
  const taper = opts.taper === undefined ? spec.taper : Number(opts.taper);
  const curlAmp = opts.curlAmp === undefined ? spec.curlAmp : Number(opts.curlAmp);
  const curlFreq = opts.curlFreq === undefined ? spec.curlFreq : Number(opts.curlFreq);
  const gravity = opts.gravity === undefined ? spec.gravity : Number(opts.gravity);
  const parting = opts.parting === undefined ? spec.parting : Number(opts.parting);
  const crownRadius = opts.crownRadius === undefined ? spec.crownRadius : Number(opts.crownRadius);
  const clumpSpread = opts.clumpSpread === undefined ? spec.clumpSpread : Number(opts.clumpSpread);
  if (!inRange(length, 0.1, 4.0) || !inRange(width, 0.004, 0.5) || !inRange(taper, 0.0, 0.98)
      || !inRange(curlAmp, 0.0, 1.5) || !inRange(curlFreq, 0.0, 12.0) || !inRange(gravity, -2.0, 4.0)
      || !inRange(parting, 0.0, 1.0) || !inRange(crownRadius, 0.05, 2.0) || !inRange(clumpSpread, 0.0, 1.0)) {
    throw new RangeError("strand-hair geometry parameters out of bounds");
  }

  const PI = Math.PI;
  const TAU = Math.PI * 2;
  const stations = segsPerStrand + 1;
  const verts = [];
  const idx = [];

  function strandPt(theta, layer, lenS, phase, sideSign, v) {
    const cs = Math.cos(theta), sn = Math.sin(theta);
    const radX = sn, radZ = cs, tanX = cs, tanZ = -sn;
    const l = length * lenS;
    const curl = curlAmp * v * (0.35 + 0.65 * v);
    const freq = curlFreq * TAU;
    if (spec.id === 0) {
      const rootR = crownRadius * (0.58 + 0.42 * layer);
      const partOff = sideSign * parting * 0.34 * (1 - 0.5 * layer);
      const flare = l * (0.18 + 0.16 * layer) * Math.sin(v * PI * 0.85);
      const droop = gravity * l * v * (0.72 + 0.28 * v);
      const waveR = curl * Math.sin(v * freq + phase);
      const waveT = curl * 0.55 * Math.cos(v * freq + phase);
      return [
        radX * (rootR + flare + waveR) + tanX * waveT + sideSign * partOff * v * 0.5,
        0.72 - 0.12 * layer - droop,
        radZ * (rootR + flare + waveR) + tanZ * waveT,
      ];
    }
    if (spec.id === 1) {
      const fan = theta / PI;
      const rootR = crownRadius * 0.45;
      const span = (0.35 + 0.65 * layer) * l;
      return [
        sideSign * (rootR * (0.6 + 0.4 * layer) + span * (0.28 + 0.72 * Math.abs(fan)) * v) + sideSign * parting * 0.22,
        (0.18 + 0.34 * layer) + l * 0.42 * Math.sin(v * PI * 0.78) - gravity * l * v * v * 0.55 + curl * 0.3 * Math.cos(v * freq + phase),
        -0.18 * layer - l * 0.28 * v * v + 0.14 * Math.cos(fan * PI) + curl * 0.45 * Math.sin(v * freq + phase),
      ];
    }
    if (spec.id === 2) {
      const rootR = crownRadius * (0.85 + 0.22 * layer);
      const ox = radX * rootR * 1.12, oz = radZ * rootR * 0.88;
      const billow = l * 0.14 * Math.sin(v * PI) * (0.6 + 0.4 * cs);
      const swayR = curl * 0.85 * Math.sin(v * freq * 0.75 + phase);
      const swayT = curl * 0.45 * Math.sin(v * freq * 0.5 + phase * 1.3);
      return [
        ox + radX * (billow + swayR) + tanX * swayT,
        0.82 - 0.08 * layer - gravity * l * v * (0.85 + 0.15 * v),
        oz + radZ * (billow + swayR) + tanZ * swayT,
      ];
    }
    const rootR = crownRadius * (0.45 + 0.55 * layer);
    const swirl = theta + v * (1.2 + 1.8 * (0.4 + 0.6 * layer)) * sideSign;
    const spread = rootR + l * (0.28 + 0.46 * v) + curl * Math.sin(v * freq + phase);
    const lift = (0.35 - 0.35 * layer) + l * 0.35 * Math.sin(v * PI * 0.9) - gravity * l * v * v * 0.75 + curl * 0.55 * Math.cos(v * freq + phase);
    return [Math.sin(swirl) * spread + sideSign * parting * 0.15 * v, lift, Math.cos(swirl) * spread];
  }

  for (let s = 0; s < strandCount; s++) {
    const seedS = (seed ^ (Math.imul(s, 747796405) + 2891336453)) >>> 0;
    const r1 = shRand01(seedS, 1), r2 = shRand01(seedS, 2), r3 = shRand01(seedS, 3), r4 = shRand01(seedS, 4);
    const theta = (((s + 0.5) / strandCount) * 2 - 1) * PI + (r1 - 0.5) * clumpSpread * 1.4;
    const sideSign = theta >= 0 ? 1 : -1;
    const layer = r2, lenS = 0.78 + 0.34 * r3, phase = r4 * TAU;
    const widthS = width * (0.78 + 0.44 * shRand01(seedS, 5));
    const pts = [];
    for (let i = 0; i < stations; i++) pts.push(strandPt(theta, layer, lenS, phase, sideSign, i / segsPerStrand));
    let prevW = [1, 0, 0];
    const baseV = s * stations * 2;
    for (let i = 0; i < stations; i++) {
      const v = i / segsPerStrand;
      const pLo = pts[i === 0 ? 0 : i - 1], pHi = pts[i === segsPerStrand ? i : i + 1];
      const t = msNorm3(pHi[0] - pLo[0], pHi[1] - pLo[1], pHi[2] - pLo[2]);
      let w;
      if (i === 0) {
        const o = spec.id === 1 ? [0, 0.25, 1] : msNorm3(Math.sin(theta), 0.12, Math.cos(theta));
        const cr = msCross3(t[0], t[1], t[2], o[0], o[1], o[2]);
        w = cr[0] * cr[0] + cr[1] * cr[1] + cr[2] * cr[2] >= 1e-8 ? msNorm3(cr[0], cr[1], cr[2]) : msOrthoTangent(t[0], t[1], t[2], 1, 0, 0);
      } else {
        w = msOrthoTangent(t[0], t[1], t[2], prevW[0], prevW[1], prevW[2]);
      }
      prevW = w;
      const n = msNorm3(...msCross3(w[0], w[1], w[2], t[0], t[1], t[2]));
      const hw = widthS * 0.5 * Math.max(1 - taper * v, 0.04);
      const p = pts[i];
      msPushVert(verts, p[0] - w[0] * hw, p[1] - w[1] * hw, p[2] - w[2] * hw, n[0], n[1], n[2], t[0], t[1], t[2], 0, v);
      msPushVert(verts, p[0] + w[0] * hw, p[1] + w[1] * hw, p[2] + w[2] * hw, n[0], n[1], n[2], t[0], t[1], t[2], 1, v);
    }
    for (let i = 0; i < segsPerStrand; i++) {
      const i0 = baseV + i * 2;
      idx.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2);
    }
  }

  return {
    preset,
    presetId: spec.id,
    vertexCount: verts.length / 12,
    indexCount: idx.length,
    strideBytes: 48,
    vertices: new Float32Array(verts),
    indices: new Uint32Array(idx),
  };
}

function packStrandHairUniforms(params, targetW, targetH) {
  const inRange = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
  if (!Number.isInteger(targetW) || targetW < 16 || targetW > 4096 || !Number.isInteger(targetH) || targetH < 16 || targetH > 4096) {
    throw new RangeError(`strand viewport must be integers in 16..=4096 (got ${targetW}x${targetH})`);
  }
  const shiftPrimary = params.shiftPrimary === undefined ? -0.1 : Number(params.shiftPrimary);
  const shiftSecondary = params.shiftSecondary === undefined ? 0.2 : Number(params.shiftSecondary);
  const expPrimary = params.expPrimary === undefined ? 96.0 : Number(params.expPrimary);
  const expSecondary = params.expSecondary === undefined ? 22.0 : Number(params.expSecondary);
  const featherMode = params.featherMode === undefined ? 0.0 : Number(params.featherMode);
  const tipFade = params.tipFade === undefined ? 0.85 : Number(params.tipFade);
  const alphaCutoff = params.alphaCutoff === undefined ? 0.04 : Number(params.alphaCutoff);
  const windAmp = params.windAmp === undefined ? 0.0 : Number(params.windAmp);
  const selfShadow = params.selfShadow === undefined ? 0.85 : Number(params.selfShadow);
  if (!inRange(shiftPrimary, -1, 1) || !inRange(shiftSecondary, -1, 1) || !inRange(expPrimary, 2, 512)
      || !inRange(expSecondary, 2, 256) || !inRange(featherMode, 0, 1) || !inRange(tipFade, 0, 1)
      || !inRange(alphaCutoff, 0, 0.95) || !inRange(windAmp, 0, 1) || !inRange(selfShadow, 0, 1)) {
    throw new RangeError("strand-hair shading parameters out of bounds");
  }
  const base = packMeshStageUniforms({
    baseColor: [0.24, 0.18, 0.26],
    emissiveColor: [0.18, 0.12, 0.24],
    sssColor: [0.85, 0.34, 0.52],
    roughness: 0.24,
    metallic: 0.08,
    sssStrength: 0.55,
    rimStrength: 0.9,
    emissiveBloomGain: 0.22,
    ...params,
    microDetailStrength: 0,
    useMicroDetail: 0,
  }, targetW, targetH, false);
  const out = new Float32Array(48);
  out.set(base, 0);
  out[36] = selfShadow;
  out[40] = shiftPrimary;
  out[41] = shiftSecondary;
  out[42] = expPrimary;
  out[43] = expSecondary;
  out[44] = featherMode;
  out[45] = tipFade;
  out[46] = alphaCutoff;
  out[47] = windAmp;
  return out;
}

function parseCompactMeshBlob(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new RangeError("loadCompactMesh expects an ArrayBuffer or TypedArray");
  }
  if (bytes.byteLength < COMPACT_MESH_HEADER_BYTES) {
    throw new RangeError("compact mesh blob truncated (< 20 byte header)");
  }
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d || bytes[2] !== 0x45 || bytes[3] !== 0x53 || bytes[4] !== 0x48 || bytes[5] !== 0x01) {
    throw new RangeError("compact mesh invalid BMESH\\x01 magic");
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const stride = dv.getUint16(6, true);
  if (stride !== COMPACT_MESH_VERTEX_STRIDE) {
    throw new RangeError(`compact mesh stride must be 48 bytes (got ${stride})`);
  }
  const vertexCount = dv.getUint32(8, true);
  const indexCount = dv.getUint32(12, true);
  const flags = dv.getUint32(16, true);
  if (vertexCount < 3 || vertexCount > COMPACT_MESH_MAX_VERTS) {
    throw new RangeError(`compact mesh vertexCount out of bounds (got ${vertexCount})`);
  }
  if (indexCount < 3 || indexCount > COMPACT_MESH_MAX_INDICES || (indexCount % 3) !== 0) {
    throw new RangeError(`compact mesh indexCount out of bounds (got ${indexCount})`);
  }
  if ((flags & (~COMPACT_MESH_KNOWN_FLAGS)) !== 0) {
    throw new RangeError(`compact mesh unknown flags (got ${flags})`);
  }
  const vBytes = vertexCount * COMPACT_MESH_VERTEX_STRIDE;
  const iBytes = indexCount * 4;
  const expected = COMPACT_MESH_HEADER_BYTES + vBytes + iBytes;
  if (bytes.byteLength !== expected) {
    throw new RangeError(`compact mesh size mismatch (expected ${expected}, got ${bytes.byteLength})`);
  }

  const vertices = new Float32Array(vertexCount * 12);
  let off = COMPACT_MESH_HEADER_BYTES;
  for (let v = 0; v < vertexCount; v++) {
    const px = dv.getFloat32(off, true), py = dv.getFloat32(off + 4, true), pz = dv.getFloat32(off + 8, true);
    const nxr = dv.getFloat32(off + 12, true), nyr = dv.getFloat32(off + 16, true), nzr = dv.getFloat32(off + 20, true);
    const txr = dv.getFloat32(off + 24, true), tyr = dv.getFloat32(off + 28, true), tzr = dv.getFloat32(off + 32, true);
    const twr = dv.getFloat32(off + 36, true), u = dv.getFloat32(off + 40, true), vv = dv.getFloat32(off + 44, true);
    off += COMPACT_MESH_VERTEX_STRIDE;
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)
        || !Number.isFinite(nxr) || !Number.isFinite(nyr) || !Number.isFinite(nzr)
        || !Number.isFinite(txr) || !Number.isFinite(tyr) || !Number.isFinite(tzr)
        || !Number.isFinite(twr) || !Number.isFinite(u) || !Number.isFinite(vv)) {
      throw new RangeError(`compact mesh vertex ${v} contains non-finite value`);
    }
    const nl2 = nxr * nxr + nyr * nyr + nzr * nzr;
    if (!Number.isFinite(nl2) || nl2 <= 1e-8) {
      throw new RangeError(`compact mesh vertex ${v} has zero normal`);
    }
    const [nx, ny, nz] = Math.abs(nl2 - 1) <= 1e-3 ? [nxr, nyr, nzr] : msNorm3(nxr, nyr, nzr);
    const tl2 = txr * txr + tyr * tyr + tzr * tzr;
    const ndt = Math.abs(nx * txr + ny * tyr + nz * tzr);
    const [tx, ty, tz] = (Number.isFinite(tl2) && Math.abs(tl2 - 1) <= 1e-3 && ndt <= 1e-3)
      ? [txr, tyr, tzr]
      : msOrthoTangent(nx, ny, nz, txr, tyr, tzr);
    const tw = twr < 0 ? -1 : 1;
    const dst = v * 12;
    vertices[dst] = px; vertices[dst + 1] = py; vertices[dst + 2] = pz;
    vertices[dst + 3] = nx; vertices[dst + 4] = ny; vertices[dst + 5] = nz;
    vertices[dst + 6] = tx; vertices[dst + 7] = ty; vertices[dst + 8] = tz;
    vertices[dst + 9] = tw; vertices[dst + 10] = u; vertices[dst + 11] = vv;
  }

  const indices = new Uint32Array(indexCount);
  const iBase = COMPACT_MESH_HEADER_BYTES + vBytes;
  for (let i = 0; i < indexCount; i++) {
    const val = dv.getUint32(iBase + i * 4, true);
    if (val >= vertexCount) {
      throw new RangeError(`compact mesh index ${i} out of bounds (${val} >= ${vertexCount})`);
    }
    indices[i] = val;
  }
  return { vertexCount, indexCount, flags, strideBytes: 48, vertices, indices };
}

const BLUR_PYRAMID_WGSL = `
struct BlurParams { dir_step: vec4<f32>, };
@group(0) @binding(0) var u_samp: sampler;
@group(0) @binding(1) var u_src: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u_p: BlurParams;
struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32>, };
@vertex fn vs_quad(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}
@fragment fn fs_blur(in: VsOut) -> @location(0) vec4<f32> {
  let step_uv = u_p.dir_step.xy * max(u_p.dir_step.z, 0.5);
  var acc = textureSampleLevel(u_src, u_samp, in.uv, 0.0) * 0.22702703;
  let w = array<f32, 4>(0.19459459, 0.12162162, 0.05405405, 0.01621622);
  for (var i = 1; i <= 4; i = i + 1) {
    let off = step_uv * f32(i);
    acc = acc + (textureSampleLevel(u_src, u_samp, in.uv + off, 0.0)
               + textureSampleLevel(u_src, u_samp, in.uv - off, 0.0)) * w[i - 1];
  }
  return acc;
}
`;

function resolveMaskBlend(preset) {
  if (!preset || preset === "replace") return undefined;
  if (typeof preset === "object") return preset;
  if (preset === "add" || preset === "additive") {
    return {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
    };
  }
  if (preset === "max") {
    return {
      color: { srcFactor: "one", dstFactor: "one", operation: "max" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "max" },
    };
  }
  if (preset === "alpha") {
    return {
      color: { srcFactor: "one", dstFactor: "one-minus-src", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "zero", operation: "add" },
    };
  }
  return undefined;
}

function generateBlueNoise64Rgba8(seed = 1337) {
  const n = 64;
  const total = n * n;
  const hash = (x) => {
    let h = (Math.imul(x, 747796405) + 2891336453) >>> 0;
    let w = Math.imul(((h >>> ((h >>> 28) + 4)) ^ h) >>> 0, 277803737) >>> 0;
    return ((w >>> 22) ^ w) >>> 0;
  };
  const makeChannel = (s) => {
    const vals = new Float32Array(total);
    const phase = (hash((s ^ 0x9e3779b9) >>> 0) & 0xffffff) / 16777216;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const idx = y * n + x;
        const jitter = ((hash((idx ^ s) >>> 0) & 0xffffff) / 16777216 - 0.5) * 0.04;
        const v = phase + x * 0.754877666 + y * 0.569840291 + (s & 0xffff) * 0.0013 + jitter;
        vals[idx] = v - Math.floor(v);
      }
    }
    const wt = new Float32Array(25);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        wt[(dy + 2) * 5 + (dx + 2)] = (dx || dy) ? Math.exp(-(dx * dx + dy * dy) / 4.5) : 0;
      }
    }
    for (let it = 0; it < 1536; it++) {
      const ia = hash((s ^ Math.imul(it, 2654435761)) >>> 0) % total;
      const ib = hash(((s + 17) ^ Math.imul(it, 2246822519)) >>> 0) % total;
      if (ia === ib) continue;
      const va = vals[ia], vb = vals[ib];
      const ax = ia & 63, ay = ia >> 6, bx = ib & 63, by = ib >> 6;
      let delta = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const nay = ((ay + dy) & 63) << 6;
        const nby = ((by + dy) & 63) << 6;
        const wy = (dy + 2) * 5;
        for (let dx = -2; dx <= 2; dx++) {
          const w = wt[wy + dx + 2];
          if (!w) continue;
          const na = vals[nay | ((ax + dx) & 63)];
          const nb = vals[nby | ((bx + dx) & 63)];
          const doa = va - na, dna = vb - na, dob = vb - nb, dnb = va - nb;
          delta += w * (doa * doa + dob * dob - dna * dna - dnb * dnb);
        }
      }
      if (delta > 0) {
        vals[ia] = vb;
        vals[ib] = va;
      }
    }
    const out = new Uint8Array(total);
    for (let i = 0; i < total; i++) out[i] = Math.min(255, Math.max(0, Math.round(vals[i] * 255)));
    return out;
  };
  const ch = [
    makeChannel((seed ^ 0x13579bdf) >>> 0),
    makeChannel((seed ^ 0x2468ace0) >>> 0),
    makeChannel((seed ^ 0x7f4a7c15) >>> 0),
    makeChannel((seed ^ 0x85ebca6b) >>> 0),
  ];
  const rgba = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    rgba[i * 4] = ch[0][i];
    rgba[i * 4 + 1] = ch[1][i];
    rgba[i * 4 + 2] = ch[2][i];
    rgba[i * 4 + 3] = ch[3][i];
  }
  return rgba;
}

function align256(n) {
  return Math.ceil(n / 256) * 256;
}

const STUDIO_ENV_UNIFORM_BYTES = 144;

export const STUDIO_ENV_PRESETS = Object.freeze({
  darkroom_softbox: Object.freeze({
    id: 0,
    keyDir: [0.42, 0.72, 0.55],
    keyAngularRadius: 0.24,
    keyIntensity: 5.4,
    keyColor: [1.0, 0.96, 0.92],
    fillDir: [-0.70, 0.25, 0.67],
    fillAngularRadius: 0.46,
    fillIntensity: 1.6,
    fillColor: [0.62, 0.76, 0.98],
    rimIntensity: 2.8,
    rimElevation: 0.28,
    rimWidth: 0.14,
    rimColor: [0.86, 0.92, 1.0],
    floorBounce: 0.32,
    roughness: 0.14,
    ior: 1.52,
    dispersion: 0.045,
    domeRadius: 0.88,
    domeHeight: 0.42,
    extinction: [0.45, 2.65, 3.15],
    baseAlbedo: [0.92, 0.90, 0.92],
  }),
  cathedral_rim: Object.freeze({
    id: 1,
    keyDir: [0.22, 0.86, 0.46],
    keyAngularRadius: 0.19,
    keyIntensity: 4.8,
    keyColor: [0.82, 0.92, 1.0],
    fillDir: [-0.62, 0.42, 0.66],
    fillAngularRadius: 0.52,
    fillIntensity: 1.35,
    fillColor: [0.56, 0.58, 0.92],
    rimIntensity: 4.4,
    rimElevation: 0.42,
    rimWidth: 0.11,
    rimColor: [0.78, 0.94, 1.0],
    floorBounce: 0.22,
    roughness: 0.10,
    ior: 1.56,
    dispersion: 0.06,
    domeRadius: 0.86,
    domeHeight: 0.48,
    extinction: [2.45, 0.65, 1.35],
    baseAlbedo: [0.86, 0.94, 0.92],
  }),
  amber_crt_lab: Object.freeze({
    id: 2,
    keyDir: [-0.38, 0.58, 0.72],
    keyAngularRadius: 0.34,
    keyIntensity: 4.6,
    keyColor: [1.0, 0.76, 0.42],
    fillDir: [0.76, 0.22, 0.61],
    fillAngularRadius: 0.42,
    fillIntensity: 1.45,
    fillColor: [0.42, 0.78, 0.82],
    rimIntensity: 2.2,
    rimElevation: -0.05,
    rimWidth: 0.18,
    rimColor: [1.0, 0.68, 0.30],
    floorBounce: 0.45,
    roughness: 0.22,
    ior: 1.49,
    dispersion: 0.035,
    domeRadius: 0.94,
    domeHeight: 0.32,
    extinction: [0.38, 1.45, 3.60],
    baseAlbedo: [0.96, 0.88, 0.72],
  }),
  obsidian_vault: Object.freeze({
    id: 3,
    keyDir: [0.56, 0.62, 0.55],
    keyAngularRadius: 0.14,
    keyIntensity: 6.8,
    keyColor: [0.96, 0.90, 0.94],
    fillDir: [-0.58, -0.10, 0.81],
    fillAngularRadius: 0.36,
    fillIntensity: 0.75,
    fillColor: [0.38, 0.42, 0.68],
    rimIntensity: 1.9,
    rimElevation: 0.18,
    rimWidth: 0.08,
    rimColor: [0.74, 0.78, 0.86],
    floorBounce: 0.12,
    roughness: 0.08,
    ior: 1.62,
    dispersion: 0.08,
    domeRadius: 0.84,
    domeHeight: 0.52,
    extinction: [3.20, 4.10, 4.60],
    baseAlbedo: [0.76, 0.72, 0.78],
  }),
});

function resolveStudioEnvPreset(preset) {
  if (typeof preset === "number" && Number.isInteger(preset) && preset >= 0 && preset <= 3) {
    const entry = Object.entries(STUDIO_ENV_PRESETS).find(([, v]) => v.id === preset);
    return [entry[0], entry[1]];
  }
  const key = String(preset ?? "darkroom_softbox")
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase();
  const spec = STUDIO_ENV_PRESETS[key];
  if (!spec) throw new RangeError(`Unknown studio-env preset: ${preset}`);
  return [key, spec];
}

function seVec3(v, fallback, label) {
  if (v === undefined) return fallback;
  if (!Array.isArray(v) && !ArrayBuffer.isView(v)) {
    throw new RangeError(`studio-env ${label} must be a 3-element vector`);
  }
  if (v.length !== 3) {
    throw new RangeError(`studio-env ${label} must have length 3 (got ${v.length})`);
  }
  return [Number(v[0]), Number(v[1]), Number(v[2])];
}

export function packStudioEnvUniforms(presetOrOpts = "darkroom_softbox") {
  const inRange = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
  const opts = (presetOrOpts !== null && typeof presetOrOpts === "object")
    ? presetOrOpts
    : { preset: presetOrOpts };
  const [preset, spec] = resolveStudioEnvPreset(opts.preset ?? "darkroom_softbox");
  const keyDirRaw = seVec3(opts.keyDir, spec.keyDir, "keyDir");
  const fillDirRaw = seVec3(opts.fillDir, spec.fillDir, "fillDir");
  const keyColor = seVec3(opts.keyColor, spec.keyColor, "keyColor");
  const fillColor = seVec3(opts.fillColor, spec.fillColor, "fillColor");
  const rimColor = seVec3(opts.rimColor, spec.rimColor, "rimColor");
  const extinction = seVec3(opts.extinction, spec.extinction, "extinction");
  const baseAlbedo = seVec3(opts.baseAlbedo, spec.baseAlbedo, "baseAlbedo");

  const kl2 = keyDirRaw[0] * keyDirRaw[0] + keyDirRaw[1] * keyDirRaw[1] + keyDirRaw[2] * keyDirRaw[2];
  const fl2 = fillDirRaw[0] * fillDirRaw[0] + fillDirRaw[1] * fillDirRaw[1] + fillDirRaw[2] * fillDirRaw[2];
  if (!Number.isFinite(kl2) || !Number.isFinite(fl2) || kl2 <= 1e-6 || fl2 <= 1e-6) {
    throw new RangeError("studio-env softbox directions must be finite and non-zero");
  }
  const keyAngularRadius = opts.keyAngularRadius === undefined ? spec.keyAngularRadius : Number(opts.keyAngularRadius);
  const fillAngularRadius = opts.fillAngularRadius === undefined ? spec.fillAngularRadius : Number(opts.fillAngularRadius);
  if (!inRange(keyAngularRadius, 0.04, 1.2) || !inRange(fillAngularRadius, 0.04, 1.2)) {
    throw new RangeError("studio-env softbox angular radius must be in 0.04..=1.2");
  }
  const keyIntensity = opts.keyIntensity === undefined ? spec.keyIntensity : Number(opts.keyIntensity);
  const fillIntensity = opts.fillIntensity === undefined ? spec.fillIntensity : Number(opts.fillIntensity);
  if (!inRange(keyIntensity, 0, 64) || !inRange(fillIntensity, 0, 64)) {
    throw new RangeError("studio-env softbox intensity must be in 0..=64");
  }
  if (!keyColor.every((c) => inRange(c, 0, 4)) || !fillColor.every((c) => inRange(c, 0, 4))) {
    throw new RangeError("studio-env softbox color channels must be in 0..=4");
  }
  const rimIntensity = opts.rimIntensity === undefined ? spec.rimIntensity : Number(opts.rimIntensity);
  const rimElevation = opts.rimElevation === undefined ? spec.rimElevation : Number(opts.rimElevation);
  const rimWidth = opts.rimWidth === undefined ? spec.rimWidth : Number(opts.rimWidth);
  if (!inRange(rimIntensity, 0, 64) || !inRange(rimElevation, -1, 1) || !inRange(rimWidth, 0.02, 0.8)
      || !rimColor.every((c) => inRange(c, 0, 4))) {
    throw new RangeError("studio-env rim strip parameters out of bounds");
  }
  const floorBounce = opts.floorBounce === undefined ? spec.floorBounce : Number(opts.floorBounce);
  if (!inRange(floorBounce, 0, 16)) {
    throw new RangeError(`studio-env floorBounce must be in 0..=16 (got ${opts.floorBounce})`);
  }
  const roughness = opts.roughness === undefined ? spec.roughness : Number(opts.roughness);
  if (!inRange(roughness, 0.02, 1.0)) {
    throw new RangeError(`studio-env roughness must be in 0.02..=1.0 (got ${opts.roughness})`);
  }
  const ior = opts.ior === undefined ? spec.ior : Number(opts.ior);
  if (!inRange(ior, 1.0, 2.5)) {
    throw new RangeError(`studio-env ior must be in 1.0..=2.5 (got ${opts.ior})`);
  }
  const dispersion = opts.dispersion === undefined ? spec.dispersion : Number(opts.dispersion);
  if (!inRange(dispersion, 0.0, 0.2)) {
    throw new RangeError(`studio-env dispersion must be in 0.0..=0.2 (got ${opts.dispersion})`);
  }
  if (!extinction.every((c) => inRange(c, 0, 32))) {
    throw new RangeError("studio-env extinction channels must be finite and in 0..=32");
  }
  if (!baseAlbedo.every((c) => inRange(c, 0, 1))) {
    throw new RangeError("studio-env baseAlbedo channels must be in 0..=1");
  }
  const domeRadius = opts.domeRadius === undefined ? spec.domeRadius : Number(opts.domeRadius);
  const domeHeight = opts.domeHeight === undefined ? spec.domeHeight : Number(opts.domeHeight);
  if (!inRange(domeRadius, 0.05, 4.0) || !inRange(domeHeight, 0.01, 4.0)) {
    throw new RangeError("studio-env dome geometry must satisfy radius in 0.05..=4.0 and height in 0.01..=4.0");
  }

  const keyInv = 1 / Math.sqrt(kl2);
  const fillInv = 1 / Math.sqrt(fl2);
  const keyDir = [keyDirRaw[0] * keyInv, keyDirRaw[1] * keyInv, keyDirRaw[2] * keyInv];
  const fillDir = [fillDirRaw[0] * fillInv, fillDirRaw[1] * fillInv, fillDirRaw[2] * fillInv];
  const buffer = new ArrayBuffer(STUDIO_ENV_UNIFORM_BYTES);
  const dv = new DataView(buffer);
  const floats = [
    keyDir[0], keyDir[1], keyDir[2], keyAngularRadius,
    keyColor[0], keyColor[1], keyColor[2], keyIntensity,
    fillDir[0], fillDir[1], fillDir[2], fillAngularRadius,
    fillColor[0], fillColor[1], fillColor[2], fillIntensity,
    rimColor[0], rimColor[1], rimColor[2], rimIntensity,
    rimElevation, rimWidth, floorBounce, roughness,
    ior, dispersion, domeRadius, domeHeight,
    extinction[0], extinction[1], extinction[2], spec.id,
    baseAlbedo[0], baseAlbedo[1], baseAlbedo[2], 0,
  ];
  for (let i = 0; i < floats.length; i++) dv.setFloat32(i * 4, floats[i], true);
  const data = new Float32Array(buffer);
  return {
    preset,
    presetId: spec.id,
    byteLength: STUDIO_ENV_UNIFORM_BYTES,
    data,
    buffer,
    params: {
      preset,
      keyDir,
      keyAngularRadius,
      keyIntensity,
      keyColor,
      fillDir,
      fillAngularRadius,
      fillIntensity,
      fillColor,
      rimIntensity,
      rimElevation,
      rimWidth,
      rimColor,
      floorBounce,
      roughness,
      ior,
      dispersion,
      domeRadius,
      domeHeight,
      extinction,
      baseAlbedo,
    },
  };
}

export async function createHdrStage(canvas, opts = {}) {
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
  device.addEventListener("uncapturederror", (ev) => {
    console.error("WebGPU uncaptured error:", ev.error?.message || ev.error);
  });

  const ctx = canvas.getContext("webgpu");
  if (!ctx) return null;
  const presentFormat = navigator.gpu.getPreferredCanvasFormat();
  const sceneFormat = "rgba16float";
  ctx.configure({ device, format: presentFormat, alphaMode: "opaque" });

  const postUrl = opts.postWgslUrl || new URL("./hdr-postfx.wgsl", import.meta.url).href;
  const postResp = await fetch(postUrl);
  if (!postResp.ok) throw new Error(`HTTP ${postResp.status} loading hdr-postfx.wgsl`);
  const postCode = await postResp.text();
  const postMod = device.createShaderModule({ code: postCode, label: "bm-hdr-postfx" });

  let stdlibCode = "";
  const stdlibUrl = opts.stdlibWgslUrl || new URL("./hdr-stdlib.wgsl", import.meta.url).href;
  try {
    const stdResp = await fetch(stdlibUrl);
    if (stdResp.ok) stdlibCode = await stdResp.text();
  } catch { /* optional stdlib */ }

  const sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });
  const repeatSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
  });
  const dummyTex = device.createTexture({
    size: [1, 1],
    format: sceneFormat,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    label: "bm-hdr-dummy",
  });
  const dummyView = dummyTex.createView();

  const postUniformBuf = device.createBuffer({
    size: UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    label: "bm-hdr-post-uniforms",
  });

  // One small uniform buffer per pass so uploads never overwrite earlier passes in a single submit.
  const prefilterParamBuf = device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const downParamBufs = Array.from({ length: BLOOM_LEVELS - 1 }, () =>
    device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const upParamBufs = Array.from({ length: BLOOM_LEVELS - 1 }, () =>
    device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const compParamBuf = device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const glareParamBuf = device.createBuffer({ size: PASS_PARAM_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const bgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const pipeLayout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });

  const prefilterPipe = device.createRenderPipeline({
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: { module: postMod, entryPoint: "fs_prefilter", targets: [{ format: sceneFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const downPipe = device.createRenderPipeline({
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: { module: postMod, entryPoint: "fs_kawase_down", targets: [{ format: sceneFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const upPipe = device.createRenderPipeline({
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: {
      module: postMod,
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
  const glarePipe = device.createRenderPipeline({
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: {
      module: postMod,
      entryPoint: "fs_anamorphic_glare",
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
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: { module: postMod, entryPoint: "fs_composite", targets: [{ format: presentFormat }] },
    primitive: { topology: "triangle-list" },
  });
  const compReadbackPipe = device.createRenderPipeline({
    layout: pipeLayout,
    vertex: { module: postMod, entryPoint: "vs_quad" },
    fragment: { module: postMod, entryPoint: "fs_composite", targets: [{ format: "rgba8unorm" }] },
    primitive: { topology: "triangle-list" },
  });

  let width = 0, height = 0;
  let sceneTex = null, sceneView = null;
  let bloomMaskTex = null, bloomMaskView = null;
  let msaaColorTex = null, msaaColorView = null;
  let msaaBloomMaskTex = null, msaaBloomMaskView = null;
  let msaaDepthTex = null, msaaDepthView = null;
  let presentTex = null, presentView = null;
  let bloomTexs = [], bloomViews = [], bloomSizes = [];
  let prefilterBG = null, prefilterMaskBG = null, downBGs = [], upBGs = [], glareBG = null, compBG = null, compMaskBG = null;
  let blueNoise64 = null;
  let blurPyramidPipe = null;
  let microDetailBasePipe = null;
  let microDetailFinalPipe = null;
  let curlParticlesInitPipe = null;
  let curlParticlesStepPipe = null;
  const ringSlabs = [];
  let ringSlabIdx = 0;
  let ringOffset = 0;

  function makeBG(srcV, bloomV, paramBuf, maskV = dummyView) {
    return device.createBindGroup({
      layout: bgl,
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: srcV },
        { binding: 2, resource: bloomV },
        { binding: 3, resource: { buffer: postUniformBuf } },
        { binding: 4, resource: { buffer: paramBuf } },
        { binding: 5, resource: maskV },
      ],
    });
  }

  let tempTargets = new Map();

  function destroyTempTargets() {
    for (const entry of tempTargets.values()) entry.tex.destroy();
    tempTargets.clear();
  }

  function destroyTargets() {
    sceneTex?.destroy();
    bloomMaskTex?.destroy(); bloomMaskTex = null; bloomMaskView = null;
    msaaColorTex?.destroy(); msaaColorTex = null; msaaColorView = null;
    msaaBloomMaskTex?.destroy(); msaaBloomMaskTex = null; msaaBloomMaskView = null;
    msaaDepthTex?.destroy(); msaaDepthTex = null; msaaDepthView = null;
    presentTex?.destroy();
    destroyTempTargets();
    for (const t of bloomTexs) t.destroy();
    bloomTexs = [];
    bloomViews = [];
    bloomSizes = [];
    prefilterMaskBG = null;
    compMaskBG = null;
    glareBG = null;
  }

  function getTempTarget(label, tw, th, format = sceneFormat) {
    const key = `${label}:${tw}x${th}:${format}`;
    let entry = tempTargets.get(key);
    if (!entry) {
      const tex = device.createTexture({
        size: [tw, th],
        format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
        label,
      });
      entry = { tex, view: tex.createView(), width: tw, height: th, format };
      tempTargets.set(key, entry);
    }
    return entry;
  }

  function resize(w, h) {
    const nw = Math.max(16, Math.min(4096, Math.round(w)));
    const nh = Math.max(16, Math.min(4096, Math.round(h)));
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
      label: "bm-hdr-scene",
    });
    sceneView = sceneTex.createView();

    presentTex = device.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
      label: "bm-hdr-present-readback",
    });
    presentView = presentTex.createView();

    let mw = Math.max(1, Math.ceil(width / 2));
    let mh = Math.max(1, Math.ceil(height / 2));
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      const tex = device.createTexture({
        size: [mw, mh],
        format: sceneFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        label: `bm-hdr-bloom-${i}`,
      });
      bloomTexs.push(tex);
      bloomViews.push(tex.createView());
      bloomSizes.push([mw, mh]);
      mw = Math.max(1, Math.ceil(mw / 2));
      mh = Math.max(1, Math.ceil(mh / 2));
    }

    device.queue.writeBuffer(prefilterParamBuf, 0, new Float32Array([1 / width, 1 / height, 1.0, 1.0, 0, 0, 0, 0]));
    prefilterBG = makeBG(sceneView, dummyView, prefilterParamBuf);

    downBGs = [];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const [sw, sh] = bloomSizes[i];
      device.queue.writeBuffer(downParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1.0, 1.0, 0, 0, 0, 0]));
      downBGs.push(makeBG(bloomViews[i], dummyView, downParamBufs[i]));
    }
    upBGs = [];
    const upWeights = [0.68, 0.56, 0.44, 0.34];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const srcIdx = BLOOM_LEVELS - 1 - i;
      const [sw, sh] = bloomSizes[srcIdx];
      device.queue.writeBuffer(upParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1.15, upWeights[i], 0, 0, 0, 0]));
      upBGs.push(makeBG(bloomViews[srcIdx], dummyView, upParamBufs[i]));
    }
    device.queue.writeBuffer(compParamBuf, 0, new Float32Array([1 / width, 1 / height, 1.0, 1.0, 0, 0, 0, 0]));
    compBG = makeBG(sceneView, bloomViews[0], compParamBuf);
    const [gsw, gsh] = bloomSizes[1];
    device.queue.writeBuffer(glareParamBuf, 0, new Float32Array([1 / gsw, 1 / gsh, 1.0, 0.0, 0, 0, 0, 0]));
    glareBG = makeBG(bloomViews[1], dummyView, glareParamBuf);
  }

  function createPipeline(wgslCode, desc = {}) {
    const src = desc.stdlib && stdlibCode ? `${stdlibCode}\n${wgslCode}` : wgslCode;
    const module = device.createShaderModule({ code: src, label: desc.label || "bm-hdr-study" });
    const blend = desc.additive
      ? {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        }
      : desc.blend;
    return device.createRenderPipeline({
      layout: desc.layout || "auto",
      vertex: { module, entryPoint: desc.vsEntry || "vs_main" },
      fragment: { module, entryPoint: desc.fsEntry || "fs_main", targets: [{ format: desc.format || sceneFormat, blend }] },
      primitive: { topology: desc.topology || "triangle-list", cullMode: desc.cullMode || "none" },
    });
  }

  function createMsaaPipeline(wgslCode, desc = {}) {
    const src = desc.stdlib && stdlibCode ? `${stdlibCode}\n${wgslCode}` : wgslCode;
    const module = device.createShaderModule({ code: src, label: desc.label || "bm-hdr-msaa" });
    const samples = desc.sampleCount || 4;
    const depthStencil = desc.depth === false ? undefined : {
      format: "depth24plus",
      depthWriteEnabled: desc.depthWrite !== false,
      depthCompare: desc.depthCompare || "less",
    };
    const blend = desc.additive
      ? {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        }
      : desc.blend;
    const targets = desc.targets || [{ format: sceneFormat, blend }];
    return device.createRenderPipeline({
      layout: desc.layout || "auto",
      vertex: { module, entryPoint: desc.vsEntry || "vs_main" },
      fragment: { module, entryPoint: desc.fsEntry || "fs_main", targets },
      primitive: { topology: desc.topology || "triangle-list", cullMode: desc.cullMode || "none" },
      depthStencil,
      multisample: { count: samples, alphaToCoverageEnabled: Boolean(desc.alphaToCoverage) },
    });
  }

  function createMrtPipeline(wgslCode, desc = {}) {
    const baseBlend = desc.additive
      ? {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        }
      : desc.blend;
    const maskBlend = desc.maskBlend !== undefined
      ? resolveMaskBlend(desc.maskBlend)
      : (desc.additive ? baseBlend : undefined);
    const targets = desc.targets || [
      { format: desc.format || sceneFormat, blend: baseBlend },
      { format: desc.maskFormat || "r8unorm", blend: maskBlend },
    ];
    return createMsaaPipeline(wgslCode, {
      ...desc,
      sampleCount: desc.sampleCount ?? 1,
      depth: desc.depth ?? false,
      targets,
    });
  }

  function ensureBlurPyramidPipeline() {
    if (!blurPyramidPipe) {
      const mod = device.createShaderModule({ code: BLUR_PYRAMID_WGSL, label: "bm-hdr-blur-pyramid" });
      blurPyramidPipe = device.createRenderPipeline({
        layout: "auto",
        vertex: { module: mod, entryPoint: "vs_quad" },
        fragment: { module: mod, entryPoint: "fs_blur", targets: [{ format: sceneFormat }] },
        primitive: { topology: "triangle-list" },
      });
    }
    return blurPyramidPipe;
  }

  function createDepthBlurPyramid(scaleLevels = [0.5, 0.25, 0.125]) {
    const scales = Array.isArray(scaleLevels) && scaleLevels.length
      ? scaleLevels.map((s) => Math.max(0.03125, Math.min(1.0, Number(s) || 0.5)))
      : (typeof scaleLevels === "number" && scaleLevels >= 1
          ? Array.from({ length: Math.min(5, Math.floor(scaleLevels)) }, (_, i) => Math.pow(0.5, i + 1))
          : [0.5, 0.25, 0.125]);
    const pipe = ensureBlurPyramidPipeline();
    const bglBlur = pipe.getBindGroupLayout(0);
    const paramBufs = scales.map(() => [
      device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    ]);
    let levels = [];
    let lastKey = "";
    let lastSrcView = null;
    const destroyLevels = () => {
      for (const lv of levels) {
        lv.hTex.destroy();
        lv.outTex.destroy();
      }
      levels = [];
    };
    const ensureLevels = (srcW, srcH, radii) => {
      let prevW = srcW;
      let prevH = srcH;
      const dims = scales.map((sc) => [
        Math.max(8, Math.ceil(srcW * sc)),
        Math.max(8, Math.ceil(srcH * sc)),
      ]);
      const key = `${srcW}x${srcH}:${dims.map((d) => `${d[0]}x${d[1]}`).join(",")}`;
      if (key !== lastKey || !levels.length) {
        destroyLevels();
        lastKey = key;
        lastSrcView = null;
        levels = scales.map((sc, i) => {
          const [lw, lh] = dims[i];
          const hTex = device.createTexture({
            size: [lw, lh],
            format: sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
            label: `bm-hdr-dblur-${i}-h`,
          });
          const outTex = device.createTexture({
            size: [lw, lh],
            format: sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
            label: `bm-hdr-dblur-${i}`,
          });
          return {
            scale: sc,
            width: lw,
            height: lh,
            hTex,
            hView: hTex.createView(),
            outTex,
            view: outTex.createView(),
            bgH: null,
            bgV: null,
          };
        });
      }
      for (let i = 0; i < levels.length; i++) {
        const rad = Array.isArray(radii) && radii[i] !== undefined ? Number(radii[i]) : 1.35 + i * 0.25;
        device.queue.writeBuffer(paramBufs[i][0], 0, new Float32Array([1 / Math.max(1, prevW), 0, rad, 0]));
        device.queue.writeBuffer(paramBufs[i][1], 0, new Float32Array([0, 1 / Math.max(1, levels[i].height), rad, 0]));
        prevW = levels[i].width;
        prevH = levels[i].height;
      }
    };
    return {
      get levels() { return levels; },
      get views() { return levels.map((lv) => lv.view); },
      encode(enc, srcView, srcW = width, srcH = height, blurOpts = {}) {
        const sw = Math.max(16, Math.round(srcW || width || 720));
        const sh = Math.max(16, Math.round(srcH || height || 720));
        ensureLevels(sw, sh, blurOpts.radii);
        if (lastSrcView !== srcView) {
          lastSrcView = srcView;
          let prevV = srcView;
          for (let i = 0; i < levels.length; i++) {
            levels[i].bgH = device.createBindGroup({
              layout: bglBlur,
              entries: [
                { binding: 0, resource: sampler },
                { binding: 1, resource: prevV },
                { binding: 2, resource: { buffer: paramBufs[i][0] } },
              ],
            });
            levels[i].bgV = device.createBindGroup({
              layout: bglBlur,
              entries: [
                { binding: 0, resource: sampler },
                { binding: 1, resource: levels[i].hView },
                { binding: 2, resource: { buffer: paramBufs[i][1] } },
              ],
            });
            prevV = levels[i].view;
          }
        }
        const clearVal = blurOpts.clearValue || { r: 0, g: 0, b: 0, a: 0 };
        for (let i = 0; i < levels.length; i++) {
          const ph = enc.beginRenderPass({
            colorAttachments: [{ view: levels[i].hView, loadOp: "clear", storeOp: "store", clearValue: clearVal }],
          });
          ph.setPipeline(pipe);
          ph.setBindGroup(0, levels[i].bgH);
          ph.draw(3);
          ph.end();
          const pv = enc.beginRenderPass({
            colorAttachments: [{ view: levels[i].view, loadOp: "clear", storeOp: "store", clearValue: clearVal }],
          });
          pv.setPipeline(pipe);
          pv.setBindGroup(0, levels[i].bgV);
          pv.draw(3);
          pv.end();
        }
        return levels.map((lv) => lv.view);
      },
      destroy() {
        destroyLevels();
        for (const pair of paramBufs) {
          pair[0].destroy();
          pair[1].destroy();
        }
      },
    };
  }

  function ensureBloomMask() {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    if (!bloomMaskTex) {
      bloomMaskTex = device.createTexture({
        size: [width, height],
        format: "r8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        label: "bm-hdr-bloom-mask",
      });
      bloomMaskView = bloomMaskTex.createView();
      prefilterMaskBG = makeBG(sceneView, dummyView, prefilterParamBuf, bloomMaskView);
      compMaskBG = makeBG(sceneView, bloomViews[0], compParamBuf, bloomMaskView);
    }
    return bloomMaskView;
  }

  function getBloomMaskView() {
    return ensureBloomMask();
  }

  function getMsaaAttachments() {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    if (!msaaColorTex) {
      msaaColorTex = device.createTexture({
        size: [width, height],
        sampleCount: 4,
        format: sceneFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
        label: "bm-hdr-msaa-color",
      });
      msaaColorView = msaaColorTex.createView();
      msaaDepthTex = device.createTexture({
        size: [width, height],
        sampleCount: 4,
        format: "depth24plus",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
        label: "bm-hdr-msaa-depth",
      });
      msaaDepthView = msaaDepthTex.createView();
    }
    return { colorView: msaaColorView, resolveView: sceneView, depthView: msaaDepthView };
  }

  function getMsaaBloomMaskAttachments() {
    const base = getMsaaAttachments();
    const maskResolveView = ensureBloomMask();
    if (!msaaBloomMaskTex) {
      msaaBloomMaskTex = device.createTexture({
        size: [width, height],
        sampleCount: 4,
        format: "r8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
        label: "bm-hdr-msaa-bloom-mask",
      });
      msaaBloomMaskView = msaaBloomMaskTex.createView();
    }
    return { ...base, bloomMaskMsaaView: msaaBloomMaskView, bloomMaskResolveView: maskResolveView };
  }

  function createSmokeTarget(scale = 0.5) {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    return createPingPong(Math.max(16, Math.round(width * scale)), Math.max(16, Math.round(height * scale)));
  }

  function createPingPong(scaleOrW = 0.5, formatOrH = sceneFormat) {
    let pw, ph, format;
    if (typeof formatOrH === "number") {
      pw = Math.max(16, Math.round(scaleOrW));
      ph = Math.max(16, Math.round(formatOrH));
      format = sceneFormat;
    } else {
      if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
      const sc = Math.max(0.05, Math.min(2.0, Number(scaleOrW) || 0.5));
      pw = Math.max(16, Math.round(width * sc));
      ph = Math.max(16, Math.round(height * sc));
      format = typeof formatOrH === "string" ? formatOrH : sceneFormat;
    }
    const texA = device.createTexture({
      size: [pw, ph],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      label: "bm-hdr-pp-a",
    });
    const texB = device.createTexture({
      size: [pw, ph],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      label: "bm-hdr-pp-b",
    });
    const views = [texA.createView(), texB.createView()];
    let flip = 0;
    return {
      width: pw,
      height: ph,
      format,
      get readView() { return views[flip]; },
      get writeView() { return views[1 - flip]; },
      swap() { flip = 1 - flip; },
      clear(enc, color = { r: 0, g: 0, b: 0, a: 1 }) {
        for (const v of views) {
          const p = enc.beginRenderPass({ colorAttachments: [{ view: v, loadOp: "clear", storeOp: "store", clearValue: color }] });
          p.end();
        }
      },
      destroy() { texA.destroy(); texB.destroy(); },
    };
  }

  function getBlueNoise64() {
    if (!blueNoise64) {
      const data = generateBlueNoise64Rgba8(1337);
      const tex = createTexture2D(64, 64, "rgba8unorm", data, { label: "bm-hdr-blue-noise-64" });
      blueNoise64 = { tex, view: tex.createView(), sampler: repeatSampler, size: 64 };
    }
    return blueNoise64;
  }

  function allocUniform(bytes) {
    const req = Math.max(16, Math.ceil(Number(bytes) || 16));
    const aligned = align256(req);
    while (ringSlabIdx < ringSlabs.length) {
      const slab = ringSlabs[ringSlabIdx];
      if (ringOffset + aligned <= slab.size) {
        const offset = ringOffset;
        ringOffset += aligned;
        return { buffer: slab.buffer, offset, size: aligned, byteLength: req };
      }
      ringSlabIdx++;
      ringOffset = 0;
    }
    const slabSize = Math.max(UNIFORM_RING_SLAB_BYTES, aligned);
    const buffer = device.createBuffer({
      size: slabSize,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      label: `bm-hdr-uniform-ring-${ringSlabs.length}`,
    });
    ringSlabs.push({ buffer, size: slabSize });
    ringOffset = aligned;
    return { buffer, offset: 0, size: aligned, byteLength: req };
  }

  function writeUniform(data) {
    const isView = ArrayBuffer.isView(data);
    const byteLength = isView ? data.byteLength : (data instanceof ArrayBuffer ? data.byteLength : 0);
    if (!byteLength) throw new Error("writeUniform requires a non-empty ArrayBuffer or TypedArray");
    const slot = allocUniform(byteLength);
    if (isView) {
      device.queue.writeBuffer(slot.buffer, slot.offset, data.buffer, data.byteOffset, data.byteLength);
    } else {
      device.queue.writeBuffer(slot.buffer, slot.offset, data);
    }
    return slot;
  }

  function resetUniformRing() {
    ringSlabIdx = 0;
    ringOffset = 0;
  }

  function createComputePipeline(wgslCode, entryPoint = "cs_main") {
    const module = device.createShaderModule({ code: wgslCode, label: "bm-hdr-compute" });
    return device.createComputePipeline({ layout: "auto", compute: { module, entryPoint } });
  }

  function createStorageBuffer(byteSize, initData = null) {
    const buf = device.createBuffer({
      size: Math.max(16, Math.ceil(byteSize / 16) * 16),
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    if (initData) device.queue.writeBuffer(buf, 0, initData);
    return buf;
  }

  function createVertexBuffer(typedArray) {
    const byteLength = Math.max(4, Math.ceil(typedArray.byteLength / 4) * 4);
    const buf = device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buf, 0, typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    return buf;
  }

  function createMultiPassRig(spec = {}) {
    const useMaskMrt = Boolean(spec.bloomMaskMrt);
    const useMsaa = Number(spec.msaa) === 4;
    const useDepth = Boolean(spec.depth);
    const useBlueNoise = Boolean(spec.blueNoise);
    const smokeScale = spec.smokeTarget === true ? 0.5 : (Number(spec.smokeTarget) > 0 ? Number(spec.smokeTarget) : 0);
    const ppSpec = spec.pingPong;
    const ppScale = ppSpec === true ? 0.5
      : (typeof ppSpec === "number" && ppSpec > 0 ? ppSpec
        : (ppSpec && typeof ppSpec === "object" ? (Number(ppSpec.scale) || 0.5) : 0));
    const ppFormat = (ppSpec && typeof ppSpec === "object" && typeof ppSpec.format === "string")
      ? ppSpec.format
      : sceneFormat;
    const blurSpec = spec.depthBlurPyramid;
    const blurScales = blurSpec === true ? [0.5, 0.25, 0.125] : (blurSpec ? blurSpec : null);

    let smoke = null;
    let pingPong = null;
    let depthBlur = null;
    let depthTex = null;
    let depthView = null;
    let depthW = 0;
    let depthH = 0;
    let bn = null;

    function ensure(w, h) {
      const rw = Math.max(16, Math.round(w || width || 720));
      const rh = Math.max(16, Math.round(h || height || 720));
      if (useBlueNoise && !bn) bn = getBlueNoise64();
      if (smokeScale > 0) {
        const sw = Math.max(16, Math.round(rw * smokeScale));
        const sh = Math.max(16, Math.round(rh * smokeScale));
        if (!smoke || smoke.width !== sw || smoke.height !== sh) {
          smoke?.destroy();
          smoke = createSmokeTarget(smokeScale);
        }
      }
      if (ppScale > 0) {
        const pw = Math.max(16, Math.round(rw * ppScale));
        const ph = Math.max(16, Math.round(rh * ppScale));
        if (!pingPong || pingPong.width !== pw || pingPong.height !== ph || pingPong.format !== ppFormat) {
          pingPong?.destroy();
          pingPong = createPingPong(ppScale, ppFormat);
        }
      }
      if (blurScales && !depthBlur) {
        depthBlur = createDepthBlurPyramid(blurScales);
      }
      if (useDepth && !useMsaa && (!depthTex || depthW !== rw || depthH !== rh)) {
        depthTex?.destroy();
        depthW = rw;
        depthH = rh;
        depthTex = device.createTexture({
          size: [rw, rh],
          format: "depth24plus",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
          label: "bm-hdr-rig-depth",
        });
        depthView = depthTex.createView();
      }
      return { smoke, pingPong, depthBlur, blueNoise: bn };
    }

    function createRigPipeline(wgslCode, desc = {}) {
      const merged = {
        ...desc,
        stdlib: desc.stdlib !== undefined ? desc.stdlib : (spec.stdlib !== false),
        depth: desc.depth !== undefined ? desc.depth : useDepth,
      };
      if (useMaskMrt && desc.mrt !== false) {
        return createMrtPipeline(wgslCode, {
          ...merged,
          sampleCount: useMsaa ? 4 : 1,
          maskBlend: desc.maskBlend !== undefined ? desc.maskBlend : spec.maskBlend,
        });
      }
      if (useMsaa && desc.msaa !== false) {
        return createMsaaPipeline(wgslCode, { ...merged, sampleCount: 4 });
      }
      return createPipeline(wgslCode, merged);
    }

    function beginScenePass(enc, targetSceneView, clearColor = { r: 0.0004, g: 0.0004, b: 0.0006, a: 1 }, maskClear = { r: 0, g: 0, b: 0, a: 0 }) {
      const passDesc = {};
      if (useMsaa) {
        const ma = useMaskMrt ? getMsaaBloomMaskAttachments() : getMsaaAttachments();
        passDesc.colorAttachments = [{
          view: ma.colorView,
          resolveTarget: ma.resolveView,
          loadOp: "clear",
          storeOp: "discard",
          clearValue: clearColor,
        }];
        if (useMaskMrt) {
          passDesc.colorAttachments.push({
            view: ma.bloomMaskMsaaView,
            resolveTarget: ma.bloomMaskResolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: maskClear,
          });
        }
        if (useDepth) {
          passDesc.depthStencilAttachment = {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          };
        }
      } else {
        passDesc.colorAttachments = [{
          view: targetSceneView,
          loadOp: "clear",
          storeOp: "store",
          clearValue: clearColor,
        }];
        if (useMaskMrt) {
          passDesc.colorAttachments.push({
            view: getBloomMaskView(),
            loadOp: "clear",
            storeOp: "store",
            clearValue: maskClear,
          });
        }
        if (useDepth) {
          if (!depthTex) ensure(width, height);
          passDesc.depthStencilAttachment = {
            view: depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          };
        }
      }
      return enc.beginRenderPass(passDesc);
    }

    function postOverride(base = {}) {
      const out = { ...base };
      const keys = [
        "bloomStrength", "bloomThreshold", "caStrength", "exposure",
        "grainStrength", "crtMask", "agxEnabled", "agxLook",
        "bloomMaskMrt", "selectiveBloom", "receiverMask",
        "anamorphicGlare", "glareAngle",
      ];
      for (const k of keys) {
        if (spec[k] !== undefined) out[k] = spec[k];
      }
      if (useMaskMrt) out.bloomMaskMrt = true;
      if (spec.receiverMask === true) out.receiverMask = true;
      return out;
    }

    function blueNoiseEntries(samplerBinding = 1, texBinding = 2) {
      if (!bn) bn = getBlueNoise64();
      return [
        { binding: samplerBinding, resource: bn.sampler },
        { binding: texBinding, resource: bn.view },
      ];
    }

    return {
      useMaskMrt,
      useMsaa,
      useDepth,
      useBlueNoise,
      get smoke() { return smoke; },
      get pingPong() { return pingPong; },
      get depthBlur() { return depthBlur; },
      get blueNoise() { if (useBlueNoise && !bn) bn = getBlueNoise64(); return bn; },
      ensure,
      createPipeline: createRigPipeline,
      beginScenePass,
      postOverride,
      blueNoiseEntries,
      destroy() {
        smoke?.destroy(); smoke = null;
        pingPong?.destroy(); pingPong = null;
        depthBlur?.destroy(); depthBlur = null;
        depthTex?.destroy(); depthTex = null; depthView = null;
      },
    };
  }

  function createTexture2D(w, h, format = "rgba8unorm", data = null, texOpts = {}) {
    const tex = device.createTexture({
      size: [w, h],
      format,
      usage: texOpts.usage || (GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST),
      label: texOpts.label || "bm-hdr-tex2d",
    });
    if (data) {
      const bpp = format === "rgba32float" ? 16 : format === "rgba16float" ? 8 : 4;
      device.queue.writeTexture({ texture: tex }, data, { bytesPerRow: w * bpp, rowsPerImage: h }, [w, h]);
    }
    return tex;
  }

  function createTemporalHistory(tw, th) {
    return createPingPong(tw, th);
  }

  function uploadBloodOpticalTables(lutRgba8, blueNoiseRgba8) {
    const opticalLutTex = createTexture2D(256, 4, "rgba8unorm", lutRgba8, { label: "bm-optical-lut" });
    const blueNoiseTex = createTexture2D(64, 64, "rgba8unorm", blueNoiseRgba8, { label: "bm-blue-noise" });
    return {
      opticalLutTex,
      opticalLutView: opticalLutTex.createView(),
      blueNoiseTex,
      blueNoiseView: blueNoiseTex.createView(),
      repeatSampler,
      destroy() {
        opticalLutTex.destroy();
        blueNoiseTex.destroy();
      },
    };
  }

  function bakeMicroDetailAtlas(cfg = {}) {
    const [presetName, spec] = resolveMicroDetailPreset(cfg.preset ?? "obsidian_stone");
    const size = cfg.size === undefined ? 1024 : Number(cfg.size);
    if (!Number.isInteger(size) || size < 64 || size > 1024 || (size & (size - 1)) !== 0) {
      throw new RangeError(`micro-detail size must be a power of two in 64..=1024 (got ${cfg.size})`);
    }
    const seed = (cfg.seed === undefined ? 1 : Number(cfg.seed)) >>> 0;
    const scale = cfg.scale === undefined ? spec.scale : Number(cfg.scale);
    if (!Number.isFinite(scale) || scale < 1 || scale > 64) {
      throw new RangeError(`micro-detail scale must be in 1..=64 (got ${cfg.scale})`);
    }
    const octaves = cfg.octaves === undefined ? spec.octaves : Number(cfg.octaves);
    if (!Number.isInteger(octaves) || octaves < 1 || octaves > 8) {
      throw new RangeError(`micro-detail octaves must be an integer in 1..=8 (got ${cfg.octaves})`);
    }
    const relief = cfg.relief === undefined ? 1.0 : Number(cfg.relief);
    if (!Number.isFinite(relief) || relief < 0 || relief > 8) {
      throw new RangeError(`micro-detail relief must be in 0..=8 (got ${cfg.relief})`);
    }

    if (!microDetailBasePipe) {
      microDetailBasePipe = createComputePipeline(MICRO_DETAIL_BAKE_WGSL, "cs_bake_base");
      microDetailFinalPipe = createComputePipeline(MICRO_DETAIL_FINALIZE_WGSL, "cs_bake_finalize");
    }

    const paramBytes = new ArrayBuffer(32);
    const paramView = new DataView(paramBytes);
    paramView.setUint32(0, size, true);
    paramView.setUint32(4, spec.id, true);
    paramView.setUint32(8, seed, true);
    paramView.setUint32(12, octaves, true);
    paramView.setFloat32(16, scale, true);
    paramView.setFloat32(20, relief, true);
    const paramBuf = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      label: "bm-micro-detail-params",
    });
    device.queue.writeBuffer(paramBuf, 0, paramBytes);

    const baseTex = device.createTexture({
      size: [size, size],
      format: "rgba16float",
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      label: "bm-micro-detail-base",
    });
    const baseView = baseTex.createView();
    const outUsage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const heightAoCurvRoughTex = device.createTexture({
      size: [size, size],
      format: "rgba8unorm",
      usage: outUsage,
      label: `bm-micro-detail-${presetName}-map0`,
    });
    const normalAnisoTex = device.createTexture({
      size: [size, size],
      format: "rgba8unorm",
      usage: outUsage,
      label: `bm-micro-detail-${presetName}-map1`,
    });
    const heightAoCurvRoughView = heightAoCurvRoughTex.createView();
    const normalAnisoView = normalAnisoTex.createView();

    const baseBG = device.createBindGroup({
      layout: microDetailBasePipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: baseView },
      ],
    });
    const finalBG = device.createBindGroup({
      layout: microDetailFinalPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: baseView },
        { binding: 2, resource: heightAoCurvRoughView },
        { binding: 3, resource: normalAnisoView },
      ],
    });

    const groups = Math.ceil(size / 8);
    const enc = device.createCommandEncoder({ label: "bm-micro-detail-bake" });
    let pass = enc.beginComputePass();
    pass.setPipeline(microDetailBasePipe);
    pass.setBindGroup(0, baseBG);
    pass.dispatchWorkgroups(groups, groups, 1);
    pass.end();
    pass = enc.beginComputePass();
    pass.setPipeline(microDetailFinalPipe);
    pass.setBindGroup(0, finalBG);
    pass.dispatchWorkgroups(groups, groups, 1);
    pass.end();
    device.queue.submit([enc.finish()]);
    baseTex.destroy();
    paramBuf.destroy();

    return {
      preset: presetName,
      size,
      seed,
      scale,
      octaves,
      relief,
      heightAoCurvRoughTex,
      heightAoCurvRoughView,
      normalAnisoTex,
      normalAnisoView,
      sampler: repeatSampler,
      destroy() {
        heightAoCurvRoughTex.destroy();
        normalAnisoTex.destroy();
      },
    };
  }

  function createCurlParticleSystem(cfg = {}) {
    const [presetName, spec] = resolveCurlParticlePreset(cfg.preset ?? "ether_wisp");
    const count = cfg.count === undefined ? 65536 : Number(cfg.count);
    if (!Number.isInteger(count) || count < 1024 || count > 262144 || (count & (count - 1)) !== 0) {
      throw new RangeError(`curl-particle count must be a power of two in 1024..=262144 (got ${cfg.count})`);
    }
    const trailSegments = cfg.trailSegments === undefined ? spec.trailSegments : Number(cfg.trailSegments);
    if (!Number.isInteger(trailSegments) || trailSegments < 1 || trailSegments > 16) {
      throw new RangeError(`curl-particle trailSegments must be an integer in 1..=16 (got ${cfg.trailSegments})`);
    }
    let seed = (cfg.seed === undefined ? 1 : Number(cfg.seed)) >>> 0;
    const defaultDt = cfg.dt === undefined ? 0.016 : Number(cfg.dt);
    if (!Number.isFinite(defaultDt) || defaultDt <= 0 || defaultDt > 0.1) {
      throw new RangeError(`curl-particle dt must be in (0, 0.1] (got ${cfg.dt})`);
    }
    const curlFrequency = cfg.curlFrequency === undefined ? spec.curlFrequency : Number(cfg.curlFrequency);
    if (!Number.isFinite(curlFrequency) || curlFrequency < 0 || curlFrequency > 16) {
      throw new RangeError(`curl-particle curlFrequency must be in 0..=16 (got ${cfg.curlFrequency})`);
    }
    const curlStrength = cfg.curlStrength === undefined ? spec.curlStrength : Number(cfg.curlStrength);
    if (!Number.isFinite(curlStrength) || curlStrength < 0 || curlStrength > 32) {
      throw new RangeError(`curl-particle curlStrength must be in 0..=32 (got ${cfg.curlStrength})`);
    }
    const damping = cfg.damping === undefined ? spec.damping : Number(cfg.damping);
    if (!Number.isFinite(damping) || damping < 0 || damping > 1) {
      throw new RangeError(`curl-particle damping must be in 0..=1 (got ${cfg.damping})`);
    }
    const attractorStrength = cfg.attractorStrength === undefined ? spec.attractorStrength : Number(cfg.attractorStrength);
    if (!Number.isFinite(attractorStrength) || attractorStrength < -32 || attractorStrength > 32) {
      throw new RangeError(`curl-particle attractorStrength must be in -32..=32 (got ${cfg.attractorStrength})`);
    }
    const minLife = cfg.minLife === undefined ? spec.minLife : Number(cfg.minLife);
    const maxLife = cfg.maxLife === undefined ? spec.maxLife : Number(cfg.maxLife);
    if (!Number.isFinite(minLife) || !Number.isFinite(maxLife) || minLife < 0.05 || maxLife < minLife || maxLife > 60) {
      throw new RangeError(`curl-particle life bounds must satisfy 0.05 <= minLife <= maxLife <= 60 (got ${cfg.minLife}, ${cfg.maxLife})`);
    }

    if (!curlParticlesInitPipe) {
      curlParticlesInitPipe = createComputePipeline(CURL_PARTICLES_INIT_WGSL, "cs_curl_init");
      curlParticlesStepPipe = createComputePipeline(CURL_PARTICLES_STEP_WGSL, "cs_curl_step");
    }

    const particleStrideBytes = 32;
    const trailStrideBytes = 16;
    const paramBytes = new ArrayBuffer(48);
    const paramView = new DataView(paramBytes);
    const paramBuf = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      label: "bm-curl-particles-params",
    });
    const particles = [
      createStorageBuffer(count * particleStrideBytes),
      createStorageBuffer(count * particleStrideBytes),
    ];
    const trailBuf = createStorageBuffer(count * trailSegments * trailStrideBytes);
    const initBG = device.createBindGroup({
      layout: curlParticlesInitPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: { buffer: particles[0] } },
        { binding: 2, resource: { buffer: trailBuf } },
      ],
    });
    const stepBGs = [0, 1].map((idx) => device.createBindGroup({
      layout: curlParticlesStepPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: { buffer: particles[idx] } },
        { binding: 2, resource: { buffer: particles[1 - idx] } },
        { binding: 3, resource: { buffer: trailBuf } },
      ],
    }));

    const groups = Math.ceil(count / 64);
    let readIdx = 0;
    let simTime = 0;
    let destroyed = false;

    function writeParams(dt, time) {
      paramView.setUint32(0, count, true);
      paramView.setUint32(4, spec.id, true);
      paramView.setUint32(8, trailSegments, true);
      paramView.setUint32(12, seed, true);
      paramView.setFloat32(16, dt, true);
      paramView.setFloat32(20, time, true);
      paramView.setFloat32(24, curlFrequency, true);
      paramView.setFloat32(28, curlStrength, true);
      paramView.setFloat32(32, damping, true);
      paramView.setFloat32(36, attractorStrength, true);
      paramView.setFloat32(40, minLife, true);
      paramView.setFloat32(44, maxLife, true);
      device.queue.writeBuffer(paramBuf, 0, paramBytes);
    }

    function reset(newSeed = seed, encoder = null) {
      if (destroyed) return;
      seed = Number(newSeed) >>> 0;
      readIdx = 0;
      simTime = 0;
      writeParams(defaultDt, simTime);
      const enc = encoder || device.createCommandEncoder({ label: "bm-curl-particles-init" });
      const pass = enc.beginComputePass();
      pass.setPipeline(curlParticlesInitPipe);
      pass.setBindGroup(0, initBG);
      pass.dispatchWorkgroups(groups, 1, 1);
      pass.end();
      if (!encoder) device.queue.submit([enc.finish()]);
    }

    function step(dt = defaultDt, time = undefined, encoder = null) {
      if (destroyed) return;
      const stepDt = Number(dt);
      if (!Number.isFinite(stepDt) || stepDt <= 0 || stepDt > 0.1) {
        throw new RangeError(`curl-particle dt must be in (0, 0.1] (got ${dt})`);
      }
      if (time !== undefined) {
        const t = Number(time);
        if (!Number.isFinite(t)) throw new RangeError(`curl-particle time must be finite (got ${time})`);
        simTime = t;
      } else {
        simTime += stepDt;
      }
      writeParams(stepDt, simTime);
      const enc = encoder || device.createCommandEncoder({ label: "bm-curl-particles-step" });
      const pass = enc.beginComputePass();
      pass.setPipeline(curlParticlesStepPipe);
      pass.setBindGroup(0, stepBGs[readIdx]);
      pass.dispatchWorkgroups(groups, 1, 1);
      pass.end();
      if (!encoder) device.queue.submit([enc.finish()]);
      readIdx = 1 - readIdx;
    }

    function getBindings() {
      return {
        preset: presetName,
        presetId: spec.id,
        count,
        trailSegments,
        seed,
        time: simTime,
        particleBuffer: particles[readIdx],
        prevParticleBuffer: particles[1 - readIdx],
        trailBuffer: trailBuf,
        paramsBuffer: paramBuf,
        strideBytes: particleStrideBytes,
        trailStrideBytes,
      };
    }

    reset(seed);

    return {
      preset: presetName,
      count,
      trailSegments,
      step,
      reset,
      getBindings,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        particles[0].destroy();
        particles[1].destroy();
        trailBuf.destroy();
        paramBuf.destroy();
      },
    };
  }

  function createProceduralMesh(opts = {}) {
    const data = buildProceduralMeshData(opts);
    const vertexBuffer = createVertexBuffer(data.vertices);
    const indexByteLen = Math.max(4, Math.ceil(data.indices.byteLength / 4) * 4);
    const indexBuffer = device.createBuffer({
      size: indexByteLen,
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
      label: `bm-mesh-ib-${data.preset}`,
    });
    device.queue.writeBuffer(indexBuffer, 0, data.indices.buffer, data.indices.byteOffset, data.indices.byteLength);
    let destroyed = false;
    return {
      ...data,
      vertexBuffer,
      indexBuffer,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        vertexBuffer.destroy();
        indexBuffer.destroy();
      },
    };
  }

  function createMeshRenderPass(opts = {}) {
    if (!stdlibCode || !stdlibCode.includes("bm_shade_pbr_sss")) {
      throw new Error("createMeshRenderPass requires hdr-stdlib.wgsl with bm_shade_pbr_sss");
    }
    const format = opts.format || sceneFormat;
    const cullMode = opts.cullMode || "back";
    const sampleCount = opts.sampleCount || 1;
    const defaultMesh = opts.mesh || null;
    if (defaultMesh !== null && (!defaultMesh.vertexBuffer || !defaultMesh.indexBuffer || !Number.isInteger(defaultMesh.indexCount))) {
      throw new RangeError("createMeshRenderPass opts.mesh must come from createProceduralMesh");
    }
    const atlas = opts.microDetailAtlas || null;
    const bglMesh = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 160 } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      ],
    });
    const mod = device.createShaderModule({ code: `${stdlibCode}\n${MESH_STAGE_WGSL}`, label: opts.label || "bm-mesh-stage" });
    const pipe = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglMesh] }),
      vertex: {
        module: mod,
        entryPoint: "vs_mesh",
        buffers: [{
          arrayStride: 48,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x3" },
            { shaderLocation: 2, offset: 24, format: "float32x4" },
            { shaderLocation: 3, offset: 40, format: "float32x2" },
          ],
        }],
      },
      fragment: { module: mod, entryPoint: "fs_mesh", targets: [{ format }] },
      primitive: { topology: "triangle-list", cullMode, frontFace: "ccw" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: sampleCount },
    });

    let depthTex = null;
    let depthView = null;
    let depthW = 0;
    let depthH = 0;
    let cachedRingBuf = null;
    let cachedAtlas = undefined;
    let cachedBG = null;
    let destroyed = false;

    function ensureDepth(w, h) {
      if (!depthTex || depthW !== w || depthH !== h) {
        depthTex?.destroy();
        depthW = w;
        depthH = h;
        depthTex = device.createTexture({
          size: [w, h],
          format: "depth24plus",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
          label: "bm-mesh-stage-depth",
        });
        depthView = depthTex.createView();
      }
    }

    function render(encoder, targetView, params = {}) {
      if (destroyed) throw new Error("mesh render pass has been destroyed");
      const mesh = params.mesh || defaultMesh;
      if (!mesh || !mesh.vertexBuffer || !mesh.indexBuffer || !mesh.indexCount) {
        throw new RangeError("mesh render pass requires a valid procedural mesh");
      }
      const tw = Math.round(Number(params.width ?? width ?? 720));
      const th = Math.round(Number(params.height ?? height ?? 720));
      const activeAtlas = params.microDetailAtlas !== undefined ? params.microDetailAtlas : atlas;
      const uData = packMeshStageUniforms(params, tw, th, Boolean(activeAtlas));
      const slot = writeUniform(uData);
      if (cachedRingBuf !== slot.buffer || cachedAtlas !== activeAtlas || !cachedBG) {
        cachedRingBuf = slot.buffer;
        cachedAtlas = activeAtlas;
        cachedBG = device.createBindGroup({
          layout: bglMesh,
          entries: [
            { binding: 0, resource: { buffer: slot.buffer, offset: 0, size: 160 } },
            { binding: 1, resource: activeAtlas?.sampler || repeatSampler },
            { binding: 2, resource: activeAtlas?.heightAoCurvRoughView || dummyView },
            { binding: 3, resource: activeAtlas?.normalAnisoView || dummyView },
          ],
        });
      }
      ensureDepth(tw, th);
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: targetView,
          loadOp: params.loadOp || "clear",
          storeOp: "store",
          clearValue: params.clearColor || { r: 0.008, g: 0.009, b: 0.014, a: 1 },
        }],
        depthStencilAttachment: {
          view: depthView,
          depthClearValue: 1.0,
          depthLoadOp: params.depthLoadOp || "clear",
          depthStoreOp: "discard",
        },
      });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, cachedBG, [slot.offset]);
      pass.setVertexBuffer(0, mesh.vertexBuffer);
      pass.setIndexBuffer(mesh.indexBuffer, "uint32");
      pass.drawIndexed(mesh.indexCount);
      pass.end();
    }

    return {
      render,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        depthTex?.destroy();
        depthTex = null;
        depthView = null;
        cachedBG = null;
      },
    };
  }

  function loadCompactMesh(arrayBuffer) {
    const data = parseCompactMeshBlob(arrayBuffer);
    const vertexBuffer = createVertexBuffer(data.vertices);
    const indexByteLen = Math.max(4, Math.ceil(data.indices.byteLength / 4) * 4);
    const indexBuffer = device.createBuffer({
      size: indexByteLen,
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
      label: "bm-compact-mesh-ib",
    });
    device.queue.writeBuffer(indexBuffer, 0, data.indices.buffer, data.indices.byteOffset, data.indices.byteLength);
    let destroyed = false;
    return {
      ...data,
      vertexBuffer,
      indexBuffer,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        vertexBuffer.destroy();
        indexBuffer.destroy();
      },
    };
  }

  function createStrandHairSystem(opts = {}) {
    if (!stdlibCode || !stdlibCode.includes("bm_kajiya_kay_hair") || !stdlibCode.includes("bm_feather_barb_alpha")) {
      throw new Error("createStrandHairSystem requires hdr-stdlib.wgsl with bm_kajiya_kay_hair and bm_feather_barb_alpha");
    }
    const data = buildStrandHairData(opts);
    const format = opts.format || sceneFormat;
    const sampleCount = opts.sampleCount || 1;
    const vertexBuffer = createVertexBuffer(data.vertices);
    const indexByteLen = Math.max(4, Math.ceil(data.indices.byteLength / 4) * 4);
    const indexBuffer = device.createBuffer({
      size: indexByteLen,
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
      label: `bm-strand-hair-ib-${data.preset}`,
    });
    device.queue.writeBuffer(indexBuffer, 0, data.indices.buffer, data.indices.byteOffset, data.indices.byteLength);
    const bglStrand = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 192 } },
      ],
    });
    const mod = device.createShaderModule({ code: `${stdlibCode}\n${STRAND_HAIR_WGSL}`, label: opts.label || `bm-strand-hair-${data.preset}` });
    const pipe = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bglStrand] }),
      vertex: {
        module: mod,
        entryPoint: "vs_strand",
        buffers: [{
          arrayStride: 48,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x3" },
            { shaderLocation: 2, offset: 24, format: "float32x4" },
            { shaderLocation: 3, offset: 40, format: "float32x2" },
          ],
        }],
      },
      fragment: {
        module: mod,
        entryPoint: "fs_strand",
        targets: [{
          format,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        }],
      },
      primitive: { topology: "triangle-list", cullMode: "none", frontFace: "ccw" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: sampleCount },
    });
    let depthTex = null;
    let depthView = null;
    let depthW = 0;
    let depthH = 0;
    let cachedRingBuf = null;
    let cachedBG = null;
    let destroyed = false;

    function ensureDepth(w, h) {
      if (!depthTex || depthW !== w || depthH !== h) {
        depthTex?.destroy();
        depthW = w;
        depthH = h;
        depthTex = device.createTexture({
          size: [w, h],
          format: "depth24plus",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
          label: "bm-strand-hair-depth",
        });
        depthView = depthTex.createView();
      }
    }

    function render(encoder, targetView, params = {}) {
      if (destroyed) throw new Error("strand-hair system has been destroyed");
      const tw = Math.round(Number(params.width ?? width ?? 720));
      const th = Math.round(Number(params.height ?? height ?? 720));
      const fmode = params.featherMode === undefined ? (data.preset === "seraph_feather_plume" ? 1.0 : 0.0) : params.featherMode;
      const uData = packStrandHairUniforms({ ...params, featherMode: fmode }, tw, th);
      const slot = writeUniform(uData);
      if (cachedRingBuf !== slot.buffer || !cachedBG) {
        cachedRingBuf = slot.buffer;
        cachedBG = device.createBindGroup({
          layout: bglStrand,
          entries: [{ binding: 0, resource: { buffer: slot.buffer, offset: 0, size: 192 } }],
        });
      }
      ensureDepth(tw, th);
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: targetView,
          loadOp: params.loadOp || "clear",
          storeOp: "store",
          clearValue: params.clearColor || { r: 0, g: 0, b: 0, a: 0 },
        }],
        depthStencilAttachment: {
          view: depthView,
          depthClearValue: 1.0,
          depthLoadOp: params.depthLoadOp || "clear",
          depthStoreOp: "discard",
        },
      });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, cachedBG, [slot.offset]);
      pass.setVertexBuffer(0, vertexBuffer);
      pass.setIndexBuffer(indexBuffer, "uint32");
      pass.drawIndexed(data.indexCount);
      pass.end();
    }

    return {
      ...data,
      vertexBuffer,
      indexBuffer,
      render,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        vertexBuffer.destroy();
        indexBuffer.destroy();
        depthTex?.destroy();
        depthTex = null;
        depthView = null;
        cachedBG = null;
      },
    };
  }

  function createStudioEnvUniforms(presetOrOpts = "darkroom_softbox") {
    let packed = packStudioEnvUniforms(presetOrOpts);
    const gpuBuffer = device.createBuffer({
      size: STUDIO_ENV_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      label: `bm-studio-env-${packed.preset}`,
    });
    device.queue.writeBuffer(gpuBuffer, 0, packed.buffer);
    let destroyed = false;
    return {
      get preset() { return packed.preset; },
      get presetId() { return packed.presetId; },
      get params() { return packed.params; },
      get data() { return packed.data; },
      get buffer() { return packed.buffer; },
      byteLength: STUDIO_ENV_UNIFORM_BYTES,
      gpuBuffer,
      presets: STUDIO_ENV_PRESETS,
      update(nextPresetOrOpts) {
        if (destroyed) throw new Error("studio-env uniforms have been destroyed");
        packed = packStudioEnvUniforms(nextPresetOrOpts);
        device.queue.writeBuffer(gpuBuffer, 0, packed.buffer);
        return packed;
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        gpuBuffer.destroy();
      },
    };
  }

  function encodePost(enc, targetView, compPipe, uFlags = 0, glareWeight = 0) {
    const useMaskMrt = (uFlags & 2) !== 0;
    const useRecvMaskTex = (uFlags & 4) !== 0 && (uFlags & 1) === 0;
    // Prefilter scene -> bloom[0]
    const pfBG = useMaskMrt ? (ensureBloomMask(), prefilterMaskBG) : prefilterBG;
    let p = enc.beginRenderPass({
      colorAttachments: [{ view: bloomViews[0], loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    });
    p.setPipeline(prefilterPipe);
    p.setBindGroup(0, pfBG);
    p.draw(3);
    p.end();

    // Downsample pyramid bloom[0] -> bloom[4]
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      p = enc.beginRenderPass({
        colorAttachments: [{ view: bloomViews[i + 1], loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      p.setPipeline(downPipe);
      p.setBindGroup(0, downBGs[i]);
      p.draw(3);
      p.end();
    }

    // Additive tent upsample bloom[4] -> bloom[0]
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const dstIdx = BLOOM_LEVELS - 2 - i;
      p = enc.beginRenderPass({
        colorAttachments: [{ view: bloomViews[dstIdx], loadOp: "load", storeOp: "store" }],
      });
      p.setPipeline(upPipe);
      p.setBindGroup(0, upBGs[i]);
      p.draw(3);
      p.end();
    }

    if (glareWeight > 0) {
      p = enc.beginRenderPass({
        colorAttachments: [{ view: bloomViews[0], loadOp: "load", storeOp: "store" }],
      });
      p.setPipeline(glarePipe);
      p.setBindGroup(0, glareBG);
      p.draw(3);
      p.end();
    }

    // Final composite (CA + bloom + AgX + grain + CRT -> sRGB)
    const cBG = useRecvMaskTex ? (ensureBloomMask(), compMaskBG) : compBG;
    p = enc.beginRenderPass({
      colorAttachments: [{ view: targetView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    });
    p.setPipeline(compPipe);
    p.setBindGroup(0, cBG);
    p.draw(3);
    p.end();
  }

  function applyPostOverrides(uniformF32, postOverride) {
    if (!postOverride) return uniformF32;
    const copy = new Float32Array(uniformF32);
    if (postOverride.bloomStrength !== undefined) copy[8] = postOverride.bloomStrength;
    if (postOverride.bloomThreshold !== undefined) copy[9] = postOverride.bloomThreshold;
    if (postOverride.caStrength !== undefined) copy[10] = postOverride.caStrength;
    if (postOverride.exposure !== undefined) copy[11] = postOverride.exposure;
    if (postOverride.grainStrength !== undefined) copy[12] = postOverride.grainStrength;
    if (postOverride.crtMask !== undefined) copy[13] = postOverride.crtMask;
    if (postOverride.agxEnabled !== undefined) copy[14] = postOverride.agxEnabled ? 1.0 : 0.0;
    const origFlags = copy[15] >= 9.5 ? Math.floor((copy[15] + 0.5) * 0.1) : 0;
    if (postOverride.agxLook !== undefined) copy[15] = postOverride.agxLook;
    const currFlags = copy[15] >= 9.5 ? Math.floor((copy[15] + 0.5) * 0.1) : origFlags;
    const baseLook = copy[15] >= 9.5 ? copy[15] - Math.floor((copy[15] + 0.5) * 0.1) * 10.0 : copy[15];
    let maskFlags = currFlags & 3;
    let recvFlag = currFlags & 4;
    if (postOverride.bloomMaskMrt === true) {
      maskFlags = 2;
    } else if (postOverride.bloomMaskMrt === false && maskFlags === 2) {
      maskFlags = 0;
    } else if (postOverride.selectiveBloom === true) {
      maskFlags = 1;
    } else if (postOverride.selectiveBloom === false) {
      maskFlags = 0;
    }
    if (postOverride.receiverMask === true) recvFlag = 4;
    else if (postOverride.receiverMask === false) recvFlag = 0;
    copy[15] = baseLook + (maskFlags + recvFlag) * 10.0;
    return copy;
  }

  function writeGlareWeight(optsFrame) {
    const glareWeight = Math.max(0, Number(optsFrame.postOverride?.anamorphicGlare) || 0);
    if (glareWeight > 0) {
      const [gsw, gsh] = bloomSizes[1];
      const glareAngle = Number(optsFrame.postOverride?.glareAngle) || 0;
      device.queue.writeBuffer(glareParamBuf, 0, new Float32Array([1 / gsw, 1 / gsh, 1.0, glareWeight, glareAngle, 0, 0, 0]));
    }
    return glareWeight;
  }

  function renderFrame(uniformF32, recordScenePassFn, optsFrame = {}) {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    const uArr = applyPostOverrides(uniformF32, optsFrame.postOverride);
    const uFlags = uArr[15] >= 9.5 ? Math.floor((uArr[15] + 0.5) * 0.1) : 0;
    const glareWeight = writeGlareWeight(optsFrame);
    device.queue.writeBuffer(postUniformBuf, 0, uArr.buffer, uArr.byteOffset, UNIFORM_BYTES);
    const enc = device.createCommandEncoder();
    recordScenePassFn(enc, sceneView, postUniformBuf, width, height);
    encodePost(enc, ctx.getCurrentTexture().createView(), compCanvasPipe, uFlags, glareWeight);
    if (optsFrame.alsoReadback) {
      encodePost(enc, presentView, compReadbackPipe, uFlags, glareWeight);
    }
    device.queue.submit([enc.finish()]);
    resetUniformRing();
  }

  async function readbackRgba(uniformF32, recordScenePassFn, optsFrame = {}) {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    const uArr = applyPostOverrides(uniformF32, optsFrame.postOverride);
    const uFlags = uArr[15] >= 9.5 ? Math.floor((uArr[15] + 0.5) * 0.1) : 0;
    const glareWeight = writeGlareWeight(optsFrame);
    device.queue.writeBuffer(postUniformBuf, 0, uArr.buffer, uArr.byteOffset, UNIFORM_BYTES);
    const enc = device.createCommandEncoder();
    recordScenePassFn(enc, sceneView, postUniformBuf, width, height);
    encodePost(enc, presentView, compReadbackPipe, uFlags, glareWeight);
    const rowBytes = width * 4;
    const paddedBytes = align256(rowBytes);
    const readBuf = device.createBuffer({
      size: paddedBytes * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    enc.copyTextureToBuffer(
      { texture: presentTex },
      { buffer: readBuf, bytesPerRow: paddedBytes, rowsPerImage: height },
      [width, height]
    );
    device.queue.submit([enc.finish()]);
    resetUniformRing();
    await readBuf.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(readBuf.getMappedRange());
    const data = new Uint8ClampedArray(rowBytes * height);
    for (let y = 0; y < height; y++) {
      data.set(mapped.subarray(y * paddedBytes, y * paddedBytes + rowBytes), y * rowBytes);
    }
    readBuf.unmap();
    readBuf.destroy();
    return { width, height, data };
  }

  return {
    device,
    sampler,
    repeatSampler,
    sceneFormat,
    presentFormat,
    get width() { return width; },
    get height() { return height; },
    resize,
    createPipeline,
    createMsaaPipeline,
    createMrtPipeline,
    createDepthBlurPyramid,
    createMultiPassRig,
    getBlueNoise64,
    allocUniform,
    writeUniform,
    getBloomMaskView,
    getMsaaAttachments,
    getMsaaBloomMaskAttachments,
    createSmokeTarget,
    createPingPong,
    createTemporalHistory,
    createComputePipeline,
    createStorageBuffer,
    createVertexBuffer,
    createTexture2D,
    getTempTarget,
    uploadBloodOpticalTables,
    bakeMicroDetailAtlas,
    createCurlParticleSystem,
    createProceduralMesh,
    createMeshRenderPass,
    createStrandHairSystem,
    loadCompactMesh,
    studioEnvPresets: STUDIO_ENV_PRESETS,
    createStudioEnvUniforms,
    renderFrame,
    readbackRgba,
    destroy() {
      destroyTargets();
      dummyTex.destroy();
      postUniformBuf.destroy();
      prefilterParamBuf.destroy();
      compParamBuf.destroy();
      glareParamBuf.destroy();
      for (const b of downParamBufs) b.destroy();
      for (const b of upParamBufs) b.destroy();
      for (const s of ringSlabs) s.buffer.destroy();
      blueNoise64?.tex.destroy();
      device.destroy();
    },
  };
}
