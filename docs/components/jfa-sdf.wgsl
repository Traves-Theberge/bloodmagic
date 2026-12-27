// SPDX-License-Identifier: MIT
// Reusable Jump Flood Algorithm (JFA) unsigned/signed distance field WebGPU compute passes.
// Schedule matches bm_field_ops.plan_jfa_steps(w, h).

struct JfaParams {
  dims: vec2<u32>,
  step: u32,
  threshold: f32,
};

@group(0) @binding(0) var src_tex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read> seed_in: array<vec2<i32>>;
@group(0) @binding(2) var<storage, read_write> seed_out: array<vec2<i32>>;
@group(0) @binding(3) var<uniform> params: JfaParams;

@compute @workgroup_size(8, 8, 1)
fn cs_seed(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= params.dims.x || gid.y >= params.dims.y) { return; }
  let c = textureLoad(src_tex, vec2<i32>(i32(gid.x), i32(gid.y)), 0);
  let lum = dot(c.rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
  let idx = gid.y * params.dims.x + gid.x;
  if (lum >= params.threshold) {
    seed_out[idx] = vec2<i32>(i32(gid.x), i32(gid.y));
  } else {
    seed_out[idx] = vec2<i32>(-1, -1);
  }
}

@compute @workgroup_size(8, 8, 1)
fn cs_step(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= params.dims.x || gid.y >= params.dims.y) { return; }
  let x = i32(gid.x);
  let y = i32(gid.y);
  let wi = i32(params.dims.x);
  let hi = i32(params.dims.y);
  let st = i32(params.step);
  let idx = gid.y * params.dims.x + gid.x;

  var best = seed_in[idx];
  var best_d2 = 1e18;
  if (best.x >= 0) {
    let dx0 = f32(x - best.x);
    let dy0 = f32(y - best.y);
    best_d2 = dx0 * dx0 + dy0 * dy0;
  }

  for (var oy = -1; oy <= 1; oy = oy + 1) {
    let ny = y + oy * st;
    if (ny >= 0 && ny < hi) {
      for (var ox = -1; ox <= 1; ox = ox + 1) {
        let nx = x + ox * st;
        if (nx >= 0 && nx < wi) {
          let cand = seed_in[u32(ny) * params.dims.x + u32(nx)];
          if (cand.x >= 0) {
            let dx = f32(x - cand.x);
            let dy = f32(y - cand.y);
            let d2 = dx * dx + dy * dy;
            if (d2 < best_d2) {
              best_d2 = d2;
              best = cand;
            }
          }
        }
      }
    }
  }
  seed_out[idx] = best;
}
