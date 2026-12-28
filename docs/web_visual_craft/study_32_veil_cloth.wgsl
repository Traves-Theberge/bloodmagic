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

// The cloth as the picture shows it: a smooth surface through the grid, with a point between every two.
// cells holds places, then the ways out, then the ways along a thread. FINE points to a side.
const FINE: u32 = 2u * N - 1u;

// Weights of six grid points in a row. A point between two leans on both alike.
fn weights(odd: bool) -> array<f32, 6> {
  if (odd) { return array<f32, 6>(1.0, 25.0, 70.0, 70.0, 25.0, 1.0); }
  return array<f32, 6>(8.0, 48.0, 80.0, 48.0, 8.0, 0.0);
}

@compute @workgroup_size(64) fn show(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= FINE || g.y >= FINE) { return; }
  let odd = (g.xy & vec2u(1u)) == vec2u(1u);
  let base = vec2i(g.xy / 2u) - 2;
  let wx = weights(odd.x); let wy = weights(odd.y);
  var p = vec3f(0.0); var sum = 0.0; var a = vec3f(0.0); var b = vec3f(0.0);
  let mid = vec2f(2.0) + select(vec2f(0.0), vec2f(0.5), odd);
  let own = pos[min(u32(base.y + 2), N - 1u) * N + min(u32(base.x + 2), N - 1u)];
  for (var y = 0; y < 6; y++) { for (var x = 0; x < 6; x++) {
    let k = base + vec2i(x, y);
    let w = wx[x] * wy[y];
    if (w == 0.0 || k.x < 0 || k.y < 0 || k.x >= i32(N) || k.y >= i32(N)) { continue; }
    let q = pos[u32(k.y) * N + u32(k.x)];
    if (q.w == 0.0) { continue; }
    let d = q.xyz - own.xyz;
    p += d * w; sum += w;
    a += d * w * (f32(x) - mid.x); b += d * w * (f32(y) - mid.y);
  } }
  let i = g.y * FINE + g.x;
  let n = cross(b, a);
  cells[i] = vec4f(own.xyz + p / max(sum, 1.0), select(0.0, 1.0, own.w > 0.0 && sum > 0.0));
  cells[FINE * FINE + i] = vec4f(n / max(length(n), 1e-9), 0.0);
  cells[2u * FINE * FINE + i] = vec4f(a / max(length(a), 1e-9), 0.0);
}

// Every KEEP steps the cloth is put by, and taken out again when a second near it is asked for.
fn shelf(i: u32) -> u32 { return ((u32(P.step.w * 60.0 + 0.5) / KEEP - 1u) * V + i) * 8u; }
@compute @workgroup_size(64) fn keep(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= V) { return; }
  let k = shelf(i); let p = bitcast<vec4u>(pos[i]); let v = bitcast<vec4u>(vel[i]);
  for (var j = 0u; j < 4u; j++) { atomicStore(&img[k + j], p[j]); atomicStore(&img[k + 4u + j], v[j]); }
}
@compute @workgroup_size(64) fn bring(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= V) { return; }
  let k = shelf(i); var p = vec4u(0u); var v = vec4u(0u);
  for (var j = 0u; j < 4u; j++) { p[j] = atomicLoad(&img[k + j]); v[j] = atomicLoad(&img[k + 4u + j]); }
  pos[i] = bitcast<vec4f>(p); vel[i] = bitcast<vec4f>(v);
}
