// SPDX-License-Identifier: MIT
// Study 32: what the solver of bm_drape needs from this study. pose moves the unseen body and the
// crown of the veil; hang lays the cloth out above the picture at the start of a round.

@compute @workgroup_size(1) fn pose() {
  let t = P.step.w;
  for (var i = 0u; i < BONES; i++) { body.last[i] = body.now[i]; }
  body.crown0 = body.crown;
  for (var i = 0; i < i32(BONES); i++) {
    var l = mat2x4<f32>();
    if (i < LIMBS) { l = limb(i, t); }
    body.now[i] = Bone(l[0], l[1]);
  }
  let high = risen(t);
  let sway = vec3f(0.05 * sin(t * 0.9), 0.0, 0.04 * cos(t * 0.7)) * smoothstep(0.0, 1.0, high);
  body.crown = vec4f(body.now[0].a.xyz + vec3f(0.0, high, -0.10 * ease(LIFT.x, LIFT.y, t)) + sway, 1.0);
  body.axis = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0));
  // Silk in still air falls slowly. Once it is down its whole weight pulls the folds straight.
  // While it falls each side is led to its own side of the body, so that none of it lands folded over.
  body.sub = vec4f(0.0, mix(0.62, 0.80, smoothstep(4.5, 6.5, t)), 0.003 * smoothstep(0.5, 1.5, t) * smoothstep(7.4, 6.0, t), 0.0);
  if (P.mode.x > 0.5) { for (var i = 0u; i < BONES; i++) { body.last[i] = body.now[i]; } body.crown0 = body.crown; }
}

@compute @workgroup_size(64) fn hang(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= V) { return; }
  let f = flat2(i); let r = length(f);
  let a = atan2(f.y, f.x);
  let drop = 0.03 * sin(f.x * 11.0 + 2.0 * sin(f.y * 5.0)) + 0.03 * sin(f.y * 9.0 + 3.0 * sin(f.x * 4.0)) + 0.10 * r * sin(a * 7.0 + 1.0);
  pos[i] = vec4f(body.crown.xyz + vec3f(f.x * 0.93, HEAD_R + drop * smoothstep(0.1, 0.4, r) - 0.25 * r * r, f.y * 0.93), select(0.0, 1.0, reach(i) >= 0.0));
  vel[i] = vec4f(0.0);
  work[V + i] = vec4f(0.0, 1.0, 0.0, 0.0);
}
