// SPDX-License-Identifier: MIT
// Study 37: the rock. Neither the canyon, the camera nor the eye moves, so the rock is marched once,
// four rays to a pixel and in bands so that no one pass is long, and the study only lights it. Every value is multiplied by the cover.

@group(0) @binding(0) var tile: sampler;
@group(0) @binding(1) var noise: texture_3d<f32>;
@group(0) @binding(2) var out_day: texture_storage_2d<rgba16float, write>;   // colour in daylight, cover
@group(0) @binding(3) var out_stone: texture_storage_2d<rgba16float, write>; // colour of the rock, distance
@group(0) @binding(4) var out_shape: texture_storage_2d<rgba16float, write>; // facing up, bed height, open air, sunlight
@group(0) @binding(5) var<uniform> band: vec4<u32>; // x is the first row of this band

fn normal_at(p: vec3<f32>, e: f32, foot: f32) -> vec3<f32> {
  let k = vec2<f32>(1.0, -1.0);
  return normalize(k.xyy * canyon(p + k.xyy * e, foot) + k.yyx * canyon(p + k.yyx * e, foot)
    + k.yxy * canyon(p + k.yxy * e, foot) + k.xxx * canyon(p + k.xxx * e, foot));
}

fn shadow(p: vec3<f32>, l: vec3<f32>, start: f32) -> f32 {
  var s = bm_sh_start(start);
  for (var i = 0; i < 120 && bm_sh_go(s, 26.0); i++) {
    let q = p + l * s.x;
    if (q.y > 9.0) { break; }
    s = bm_sh_step(s, canyon(q, 0.05), 55.0, 0.004, 0.03 + 0.07 * s.x);
  }
  return bm_sh_light(s);
}

fn rock_colour(p: vec3<f32>, n: vec3<f32>, y: f32, foot: f32) -> vec3<f32> {
  let stain = tap(p * vec3<f32>(0.21, 0.05, 0.21), bm_cv_lod(foot * 0.2, 1.0, 128.0));
  let c = stone(y / 0.62) * (0.66 + 0.70 * stain.g);
  // Dust lies on what faces up, and over the whole middle of the floor.
  let middle_ = smoothstep(3.4, 2.4, abs(p.x - middle(p.z))) * smoothstep(1.0, 0.5, p.y);
  return mix(c, vec3<f32>(0.76, 0.66, 0.47) * (0.75 + 0.5 * stain.r), max(smoothstep(0.55, 0.90, n.y) * 0.85, middle_));
}

@compute @workgroup_size(8, 8)
fn cs_bake(@builtin(global_invocation_id) local: vec3<u32>) {
  let id = vec3<u32>(local.x, local.y + band.x, 0u);
  let size = textureDimensions(out_day);
  if (id.x >= size.x || id.y >= size.y) { return; }
  let high = f32(size.y);
  let px = VIEW * 2.0 / high;
  var day_ = vec4<f32>(0.0);
  var stone_ = vec4<f32>(0.0);
  var shape = vec4<f32>(0.0);
  for (var k = 0; k < 4; k++) {
    let o = vec2<f32>(f32(k) * 0.25 + 0.125, f32((k * 2 + k / 2) % 4) * 0.25 + 0.125);
    let at = vec2<f32>(id.xy) + o;
    let d = vec3<f32>((at.x * 2.0 - f32(size.x)) / high * VIEW, (1.0 - 2.0 * at.y / high) * VIEW + LIFT, 1.0);
    let rd = normalize(d);
    var t = 3.0;
    var hit = -1.0;
    for (var i = 0; i < 170; i++) {
      let p = CAM + rd * t;
      let s = canyon(p, px * t);
      if (s < px * t * 0.35) { hit = t; break; }
      t += s;
      if (p.z > 56.0 || p.y > 21.0) { break; }
    }
    if (hit < 0.0) { continue; }
    let p = CAM + rd * hit;
    let foot = px * hit;
    let n = normal_at(p, max(foot * 0.8, 0.006), foot);
    let l = normalize(EYE - p);
    let y = bed_height(p);
    let c = rock_colour(p, n, y, foot);
    let sun = max(dot(n, l), 0.0);
    var lit = 0.0;
    if (sun > 0.0) { lit = sun * shadow(p + n * (0.012 + foot * 1.5), l, 0.03 + foot) * smoothstep(0.02, 0.16, sun); }
    let open_ = clamp(0.30 + 0.70 * canyon(p + n * 0.9, foot) / 0.55, 0.0, 1.0);
    let fill = SHADE * (0.27 + 0.22 * n.y) * open_ + HAZE * 0.10 * open_ * (0.5 - 0.5 * n.y);
    day_ += vec4<f32>(c * (SUN * SUNLIGHT * lit + fill), 1.0) * 0.25;
    stone_ += vec4<f32>(c, hit) * 0.25;
    shape += vec4<f32>(n.y, y, open_, lit) * 0.25;
  }
  textureStore(out_day, id.xy, day_);
  textureStore(out_stone, id.xy, stone_);
  textureStore(out_shape, id.xy, shape);
}
