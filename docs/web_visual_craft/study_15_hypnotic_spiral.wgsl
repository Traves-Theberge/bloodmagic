// SPDX-License-Identifier: MIT
// Study 15 — Obsidian Maelstrom (sculpted liquid-obsidian & smoked-pewter logarithmic abyss,
// analytic Jacobian AA via bm_aa_box_periodic + 8x N-Rooks RGSS, shadow-hidden molten crimson
// crevices, Damascus forged sheen, and pinpoint Blood Eclipse singularity).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0=spin_speed, p1=twist_mul (0.4..1.8), p2=arm_count (1..4), study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

const TAU: f32 = 6.28318530718;
const LOOP_W: f32 = 1.308996939; // TAU / 4.80s (exact 60-frame reel period at 0.08s step)

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var o: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  o.uv = vec2<f32>(x, 1.0 - y);
  o.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return o;
}

fn eval_maelstrom(uv: vec2<f32>, t: f32, speed: f32, twist: f32, arms: f32) -> vec4<f32> {
  let res = vec2<f32>(u.u0.y, u.u0.z);
  let min_d = max(min(res.x, res.y), 1.0);
  let px = 1.0 / min_d;
  let p = vec2<f32>((uv.x - 0.5) * res.x / min_d, (uv.y - 0.5) * res.y / min_d);
  let r = length(p);
  let r_safe = max(r, 1e-4);
  let ang = atan2(p.y, p.x);
  let lr = log(r_safe);

  // Exact harmonic clock for seamless 4.80s looping.
  let theta = t * speed * LOOP_W;
  let r_hole = 0.023;
  // Subtle helical breathing & gentle gravitational lens pull near the singularity throat.
  let breath = 0.013 * sin(lr * 2.0 - theta);
  let grav = 0.095 * exp(-max(r - r_hole, 0.0) * 26.0);
  let phase_rad = arms * ang + twist * (lr + breath - grav) - 2.0 * theta;
  let phase_cyc = phase_rad / TAU;

  // Analytic Jacobian footprint in cycles per pixel (zero fwidth UB, shimmer-free core).
  let dgrav_dr = 2.47 * exp(-max(r - r_hole, 0.0) * 26.0);
  let grad_r = twist * (1.0 / r_safe + dgrav_dr);
  let grad_t = arms / r_safe;
  let grad_mag = sqrt(grad_r * grad_r + grad_t * grad_t);
  let fw_cyc = max((grad_mag / TAU) * px, 1e-4);
  let nyquist_fade = 1.0 - smoothstep(0.14, 0.44, fw_cyc);
  let fine_fade = 1.0 - smoothstep(0.06, 0.24, fw_cyc);

  // Continuous sculpted blade silhouette (54% curved obsidian-pewter blade, 46% sheer abyssal trench).
  let f = fract(phase_cyc);
  let blade_duty = 0.54;
  let blade_mask = bm_aa_box_periodic(phase_cyc, fw_cyc, blade_duty);
  let u_b = clamp(f / blade_duty, 0.0, 1.0);
  // Trench progress from inner cliff (0) across dark canyon to next blade overhang (1).
  let u_t = clamp((f - blade_duty) / (1.0 - blade_duty), 0.0, 1.0);

  // Analytic 3D surface normal of a heavy curved liquid-obsidian turbine ribbon.
  let arch = sin(u_b * BM_PI);
  let slope = cos(u_b * BM_PI) * 2.15 - 0.30;
  let r_hat = vec2<f32>(cos(ang), sin(ang));
  let t_hat = vec2<f32>(-sin(ang), cos(ang));
  let n_dir = (grad_r * r_hat + grad_t * t_hat) / max(grad_mag, 1e-4);
  let n_surf = normalize(vec3<f32>(-n_dir * slope * nyquist_fade, 1.0));
  let view_dir = normalize(vec3<f32>(-p * 0.36, 1.0));
  let ndv = clamp(dot(n_surf, view_dir), 0.0, 1.0);
  let fres = 0.04 + 0.96 * pow(1.0 - ndv, 3.4);

  // Damascus-forged liquid-obsidian veining & brushed micro-anisotropy along spiral tangent.
  let dam_uv = vec2<f32>(cos(ang * 2.0 + lr * 3.0), sin(ang * 2.0 + lr * 3.0)) * (2.8 + 0.55 * lr);
  let dam = bm_fbm4(dam_uv + vec2<f32>(0.0, -0.38 * sin(theta)));
  let dam_wave = sin(dam * 11.0 + lr * 9.0) * 0.5 + 0.5;
  let brush = sin(lr * 155.0 + ang * 2.0 + dam * 2.6) * 0.5 + 0.5;
  let micro_sheen = mix(1.0, 0.80 + 0.30 * (0.45 * dam + 0.30 * dam_wave + 0.25 * brush), fine_fade);

  // Sweeping counter-rotating 2-fold anisotropic optical lobes (deep obsidian quadrants vs. broad silver sweeps).
  let az_key = -0.82 + theta;
  let az_rim = 0.78 - theta;
  let lobe_a = pow(0.5 + 0.5 * cos(2.0 * (ang - az_key) + (u_b - 0.34) * 3.2), 1.95);
  let lobe_b = pow(0.5 + 0.5 * cos(2.0 * (ang - az_rim) - (u_b - 0.24) * 4.4), 3.3) * 0.56;
  let lobe_c = pow(0.5 + 0.5 * cos(4.0 * (ang + 0.45 * theta) + lr * 1.3 - u_b * 2.0), 4.6) * 0.26;
  let key_sweep = clamp(max(lobe_a, lobe_b), 0.0, 1.0);
  let total_sweep = clamp(key_sweep + lobe_c * (1.0 - key_sweep * 0.5), 0.0, 1.0);

  // Dual-exponent metallic specular rolling smoothly across the curved ribbon arch.
  let key_dir = normalize(vec3<f32>(cos(az_key) * 0.68, sin(az_key) * 0.68, 0.73));
  let rim_dir = normalize(vec3<f32>(cos(az_rim) * 0.84, sin(az_rim) * 0.84, 0.54));
  let h_key = normalize(key_dir + view_dir);
  let h_rim = normalize(rim_dir + view_dir);
  let ndl = clamp(dot(n_surf, key_dir), 0.0, 1.0);
  let spec_broad = pow(clamp(dot(n_surf, h_key), 0.0, 1.0), 6.5);
  let spec_sharp = pow(clamp(dot(n_surf, h_key), 0.0, 1.0), 34.0);
  let spec_rim = pow(clamp(dot(n_surf, h_rim), 0.0, 1.0), 22.0) * lobe_b;

  // Sculptural smoked-pewter body rising seamlessly into blinding bone-silver crests.
  let arch_shade = mix(0.28, 1.0, pow(max(arch, 0.0), 0.46));
  let metal_i = (0.010 + 0.28 * ndl * key_sweep + 0.96 * spec_broad * total_sweep + 1.18 * spec_sharp * lobe_a + 0.66 * spec_rim) * arch_shade * micro_sheen;
  // Crisp silhouette rim-gleam attenuated cleanly before Nyquist so inner curves never stipple.
  let edge_lip = bm_aa_box_periodic(phase_cyc - 0.012, fw_cyc * 1.25, 0.028) * nyquist_fade;
  let edge_i = edge_lip * pow(total_sweep, 1.4) * 1.25;

  // Monumental vignette keeping outer sweeping ribbons radiant while grounding the corners.
  let well_fade = mix(0.62, 1.0, smoothstep(0.025, 0.18, r));
  let vig = 1.0 - smoothstep(0.48, 0.88, r) * 0.42;
  let shade_raw = clamp((metal_i + edge_i) * well_fade * vig, 0.0, 2.2);

  // Broader smoked-gunmetal mid-tones (1.68 gamma) with crisp 5.45 linear bone-silver peaks over 0.0004 obsidian.
  let s_curve = pow(clamp(shade_raw * 0.68, 0.0, 1.0), 1.68);
  let silver_tint = mix(vec3<f32>(0.70, 0.76, 0.90), vec3<f32>(1.0, 0.985, 0.955), smoothstep(0.32, 0.88, s_curve));
  let obsidian = vec3<f32>(0.0004, 0.0004, 0.0006);
  let blade_col = obsidian + silver_tint * (5.45 * s_curve) * blade_mask;

  // Subtle cool-slate Fresnel sheen gliding only over the moonlit outer flank.
  let fres_col = vec3<f32>(0.64, 0.72, 0.88) * fres * key_sweep * 0.16 * arch_shade * blade_mask * vig;

  // Subterranean arterial blood-crimson under-glow (strict G=0, B=0 to prevent AgX salmon wash).
  // Velvety molten ember pooling inside shadow overhangs & intensifying deep in the plunging funnel.
  let shadow_pocket = pow(1.0 - smoothstep(0.02, 0.76, key_sweep), 1.4);
  let overhang_near = exp(-(1.0 - u_t) * 7.8) * (1.0 - blade_mask);
  let floor_near = exp(-u_t * 10.5) * (1.0 - blade_mask);
  let fissure_env = overhang_near * 0.98 + floor_near * 0.34;
  let throat_boost = mix(2.45, 0.46, smoothstep(0.026, 0.42, r));
  let vein_pulse = 0.80 + 0.20 * sin(lr * 3.0 - 2.0 * theta + dam * 2.1);
  let crimson_soft = vec3<f32>(0.44, 0.0, 0.0) * fissure_env * (0.30 + 0.70 * shadow_pocket) * throat_boost * vein_pulse * vig;
  // Soft molten fissure sliver tucked beneath the overhang (attenuated before Nyquist for smooth core).
  let crimson_sliver = bm_aa_box_periodic(phase_cyc - 0.986, fw_cyc * 1.9, 0.028) * nyquist_fade;
  let crimson_hot = vec3<f32>(1.10, 0.0, 0.0) * crimson_sliver * (0.25 + 0.75 * shadow_pocket) * throat_boost * vein_pulse * vig;
  // Subtle crimson bounce staining the dark shadowed underside of the metallic blade lip.
  let lip_bounce = exp(-u_b * 9.5) * blade_mask * shadow_pocket * throat_boost * 0.28 * vig;
  let crimson_col = crimson_soft + crimson_hot + vec3<f32>(0.26, 0.0, 0.0) * lip_bounce;

  // Swirling dark abyssal ember-miasma pooling softly around the vortex throat.
  let sw_ang = ang - lr * 1.8 - theta * 0.5;
  let miasma = bm_fbm4(vec2<f32>(cos(sw_ang), sin(sw_ang)) * (r * 14.0));
  let miasma_env = exp(-max(r - r_hole, 0.0) * 16.5) * (1.0 - blade_mask * 0.65);
  let miasma_col = vec3<f32>(0.28, 0.0, 0.0) * miasma * miasma_env;

  var col = blade_col + fres_col + crimson_col + miasma_col;
  // Selective bloom mask: strictly 0 in obsidian voids/troughs, 1 on blazing crests & molten fissures.
  var bloom_mask = clamp(
    smoothstep(0.48, 0.90, s_curve) * blade_mask * 1.15
    + edge_lip * blade_mask * key_sweep * 0.80
    + crimson_sliver * (0.35 + 0.65 * shadow_pocket) * clamp(throat_boost * 0.62, 0.0, 1.0),
    0.0,
    1.0
  ) * vig;

  // Pinpoint Blood Eclipse Singularity (razor crisp event horizon, jewel-tight diamond cusp).
  let aa_r = max(px * 1.15, 0.00085);
  let hole_mask = smoothstep(r_hole - aa_r, r_hole + aa_r, r);
  col = mix(vec3<f32>(0.0003, 0.0003, 0.0005), col, hole_mask);
  bloom_mask = bloom_mask * hole_mask;

  let ring_d = abs(r - (r_hole + 0.0014));
  let ring_razor = exp(-(ring_d * ring_d) / (aa_r * aa_r * 1.45));
  let ring_halo = exp(-max(r - r_hole, 0.0) * 68.0) * smoothstep(r_hole - aa_r * 2.0, r_hole + aa_r, r);
  let ec_pulse = 0.86 + 0.14 * sin(2.0 * theta);
  let ec_crimson = vec3<f32>(1.78, 0.0, 0.0) * ring_razor * ec_pulse + vec3<f32>(0.50, 0.0, 0.0) * ring_halo * ec_pulse;

  // Tight jewel-like bone-silver lunar cusp hugging the eclipse rim (no hazy fog wash).
  let cusp_ang = ang - (0.68 + theta);
  let cusp_sharp = pow(max(0.0, 0.5 + 0.5 * cos(cusp_ang)), 24.0);
  let cusp_arc = pow(max(0.0, 0.5 + 0.5 * cos(cusp_ang - 0.10)), 3.2);
  let cusp_flare = exp(-max(r - r_hole, 0.0) * 155.0) * cusp_sharp * smoothstep(r_hole - aa_r, r_hole + aa_r, r);
  let ec_silver = vec3<f32>(5.8, 5.65, 5.45) * (ring_razor * (0.18 + 0.96 * cusp_arc) + cusp_flare * 0.72);

  col = col + ec_crimson + ec_silver;
  bloom_mask = clamp(bloom_mask + ring_razor * 1.25 + ring_halo * 0.55 + cusp_flare * 0.95, 0.0, 1.0);

  return vec4<f32>(max(col, vec3<f32>(0.0)), bloom_mask);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let t = u.u0.x;
  let speed = clamp(u.u1.x, 0.0, 2.5);
  let twist = 26.0 * clamp(u.u1.y, 0.4, 1.8);
  let arms = max(1.0, round(clamp(u.u1.z, 1.0, 4.0)));
  let step_px = vec2<f32>(1.0 / max(u.u0.y, 1.0), 1.0 / max(u.u0.z, 1.0));

  // Full 8-sample N-Rooks RGSS paired with analytic Jacobian AA eliminates inner curve stipple.
  var acc = vec4<f32>(0.0);
  for (var i = 0u; i < 8u; i = i + 1u) {
    acc = acc + eval_maelstrom(in.uv + bm_rgss8_offset(i) * step_px, t, speed, twist, arms);
  }
  return acc * 0.125;
}
