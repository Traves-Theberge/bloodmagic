// Tiling surface detail baked once: height, occlusion, curvature and roughness, then normals.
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

@group(0) @binding(4) var u_base_in: texture_2d<f32>;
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
