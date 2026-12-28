// SPDX-License-Identifier: MIT
// Study 32: where each moth sits. Run once. A place that is inside another limb or under the floor is
// drawn again. The texture holds the limb, the place along it, the turn round it, and 1 if one was found.

@group(0) @binding(0) var out_: texture_storage_2d<rgba16float, write>;

fn to_limb(p: vec3<f32>, l: mat2x4<f32>) -> f32 {
  let ab = l[1].xyz - l[0].xyz;
  let t = clamp(dot(p - l[0].xyz, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - l[0].xyz - ab * t) - mix(l[0].w, l[1].w, t);
}

@compute @workgroup_size(64) fn cs_seats(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= textureDimensions(out_).x) { return; }
  var area: array<f32, LIMBS>;
  var total = 0.0;
  for (var i = 0; i < LIMBS; i++) {
    let l = limb(i, 0.0);
    // More on the head and the arms, which are small and tell the pose.
    let more = select(1.0, 1.7, i == 0 || (i >= 5 && (i - 5) % 5 < 2));
    total += (length(l[1].xyz - l[0].xyz) + 1.1 * (l[0].w + l[1].w)) * (l[0].w + l[1].w) * more;
    area[i] = total;
  }
  var found = vec4<f32>(0.0);
  for (var k = 0u; k < 24u && found.w == 0.0; k++) {
    let h = hash4(g.x, k);
    var i = 0;
    while (i < LIMBS - 1 && area[i] < h.x * total) { i++; }
    let p = on_limb(i, h.y, h.z, 0.0)[0];
    var clear = p.y;
    for (var j = 0; j < LIMBS; j++) { if (j != i) { clear = min(clear, to_limb(p, limb(j, 0.0)) + 0.012); } }
    if (clear > 0.012) { found = vec4<f32>(f32(i), h.y, h.z, 1.0); }
  }
  textureStore(out_, vec2<u32>(g.x, 0u), found);
}
