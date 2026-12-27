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
