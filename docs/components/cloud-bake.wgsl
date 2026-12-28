@group(0) @binding(0) var bm_cv_dst: texture_storage_3d<rgba8unorm, write>;
@group(0) @binding(1) var bm_cv_src: texture_3d<f32>;

@compute @workgroup_size(4, 4, 4)
fn bm_cv_bake(@builtin(global_invocation_id) id: vec3<u32>) {
  let n = vec3<f32>(textureDimensions(bm_cv_dst));
  textureStore(bm_cv_dst, id, bm_cv_noise_texel((vec3<f32>(id) + 0.5) / n));
}

@compute @workgroup_size(4, 4, 4)
fn bm_cv_mip(@builtin(global_invocation_id) id: vec3<u32>) {
  var sum = vec4<f32>(0.0);
  for (var i = 0u; i < 8u; i++) {
    sum += textureLoad(bm_cv_src, id * 2u + vec3<u32>(i & 1u, (i >> 1u) & 1u, i >> 2u), 0);
  }
  textureStore(bm_cv_dst, id, sum * 0.125);
}