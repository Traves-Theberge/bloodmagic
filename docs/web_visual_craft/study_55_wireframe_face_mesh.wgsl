// SPDX-License-Identifier: MIT
// Study 55 — Wireframe Face Mesh (CD-55, study_id 54, hdr-stdlib v5).
// 3D-projected triangulated facial constellation portrait glowing in pure void.

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

const NV: u32 = 102u;
const NE: u32 = 332u;
const NF: u32 = 18u;

const MESH_V: array<vec4<f32>, NV> = array<vec4<f32>, NV>(
  vec4<f32>(0.304, 0.005, 0.040, 1.05),
  vec4<f32>(0.540, 0.008, -0.050, 1.12),
  vec4<f32>(0.215, 0.052, 0.060, 0.30),
  vec4<f32>(0.355, 0.058, 0.070, 0.35),
  vec4<f32>(0.492, 0.068, 0.020, 0.30),
  vec4<f32>(0.124, 0.111, 0.050, 1.05),
  vec4<f32>(0.268, 0.149, 0.110, 1.08),
  vec4<f32>(0.378, 0.112, 0.100, 0.45),
  vec4<f32>(0.482, 0.112, 0.060, 0.40),
  vec4<f32>(0.646, 0.131, -0.100, 1.15),
  vec4<f32>(0.144, 0.198, 0.130, 1.02),
  vec4<f32>(0.747, 0.239, -0.150, 1.10),
  vec4<f32>(0.131, 0.265, 0.140, 1.15),
  vec4<f32>(0.220, 0.268, 0.080, 1.08),
  vec4<f32>(0.274, 0.212, 0.060, 1.10),
  vec4<f32>(0.347, 0.198, 0.050, 1.08),
  vec4<f32>(0.461, 0.192, 0.030, 1.12),
  vec4<f32>(0.546, 0.209, -0.020, 1.05),
  vec4<f32>(0.581, 0.258, -0.050, 1.20),
  vec4<f32>(0.514, 0.279, -0.020, 1.22),
  vec4<f32>(0.410, 0.267, 0.020, 1.12),
  vec4<f32>(0.351, 0.259, 0.030, 0.88),
  vec4<f32>(0.261, 0.292, 0.050, 1.02),
  vec4<f32>(0.424, 0.307, 0.040, 1.04),
  vec4<f32>(0.402, 0.233, 0.060, 1.18),
  vec4<f32>(0.460, 0.234, 0.070, 1.22),
  vec4<f32>(0.517, 0.244, 0.030, 1.16),
  vec4<f32>(0.486, 0.250, 0.040, 1.16),
  vec4<f32>(0.450, 0.259, 0.050, 1.24),
  vec4<f32>(0.412, 0.220, 0.060, 0.82),
  vec4<f32>(0.484, 0.219, 0.050, 0.82),
  vec4<f32>(0.051, 0.242, 0.060, 1.00),
  vec4<f32>(0.129, 0.299, 0.170, 1.18),
  vec4<f32>(0.124, 0.340, 0.190, 1.15),
  vec4<f32>(0.127, 0.368, 0.200, 0.88),
  vec4<f32>(0.180, 0.378, 0.180, 0.85),
  vec4<f32>(0.195, 0.398, 0.190, 1.15),
  vec4<f32>(0.133, 0.423, 0.210, 1.08),
  vec4<f32>(0.132, 0.445, 0.220, 1.08),
  vec4<f32>(0.181, 0.447, 0.210, 0.96),
  vec4<f32>(0.232, 0.443, 0.150, 1.08),
  vec4<f32>(0.065, 0.457, 0.200, 1.04),
  vec4<f32>(0.019, 0.465, 0.220, 0.80),
  vec4<f32>(0.187, 0.490, 0.250, 1.28),
  vec4<f32>(0.202, 0.474, 0.230, 0.98),
  vec4<f32>(0.237, 0.477, 0.180, 0.98),
  vec4<f32>(0.261, 0.473, 0.130, 1.02),
  vec4<f32>(0.159, 0.501, 0.230, 0.96),
  vec4<f32>(0.223, 0.514, 0.190, 1.20),
  vec4<f32>(0.129, 0.512, 0.210, 0.96),
  vec4<f32>(0.035, 0.535, 0.190, 0.82),
  vec4<f32>(0.051, 0.552, 0.170, 1.04),
  vec4<f32>(0.212, 0.540, 0.140, 1.04),
  vec4<f32>(0.284, 0.533, 0.080, 1.06),
  vec4<f32>(0.248, 0.566, 0.100, 1.02),
  vec4<f32>(0.124, 0.569, 0.150, 1.06),
  vec4<f32>(0.057, 0.576, 0.120, 1.04),
  vec4<f32>(0.336, 0.344, 0.090, 1.02),
  vec4<f32>(0.696, 0.289, -0.130, 1.02),
  vec4<f32>(0.639, 0.369, -0.100, 1.18),
  vec4<f32>(0.684, 0.401, -0.130, 0.55),
  vec4<f32>(0.666, 0.472, -0.120, 1.04),
  vec4<f32>(0.468, 0.491, 0.040, 1.10),
  vec4<f32>(0.639, 0.572, -0.140, 1.08),
  vec4<f32>(0.474, 0.610, 0.020, 1.02),
  vec4<f32>(0.626, 0.706, -0.150, 1.08),
  vec4<f32>(0.417, 0.677, 0.020, 1.05),
  vec4<f32>(0.548, 0.640, -0.070, 0.35),
  vec4<f32>(0.131, 0.630, 0.130, 0.96),
  vec4<f32>(0.120, 0.663, 0.150, 1.05),
  vec4<f32>(0.064, 0.674, 0.120, 1.04),
  vec4<f32>(0.248, 0.686, 0.120, 1.08),
  vec4<f32>(0.321, 0.717, 0.070, 1.18),
  vec4<f32>(0.261, 0.723, 0.100, 1.08),
  vec4<f32>(0.136, 0.715, 0.140, 1.12),
  vec4<f32>(0.058, 0.726, 0.110, 1.06),
  vec4<f32>(0.190, 0.786, 0.120, 1.08),
  vec4<f32>(0.051, 0.803, 0.090, 1.06),
  vec4<f32>(0.160, 0.834, 0.110, 0.98),
  vec4<f32>(0.417, 0.837, -0.040, 1.08),
  vec4<f32>(0.218, 0.910, 0.090, 1.06),
  vec4<f32>(0.291, 0.963, 0.030, 1.06),
  vec4<f32>(0.120, 0.998, 0.080, 1.04),
  vec4<f32>(0.060, 0.985, 0.050, 0.25),
  vec4<f32>(0.390, 0.025, 0.030, 0.20),
  vec4<f32>(0.232, 0.118, 0.080, 0.35),
  vec4<f32>(0.435, 0.132, 0.080, 0.35),
  vec4<f32>(0.315, 0.142, 0.100, 0.35),
  vec4<f32>(0.600, 0.190, -0.060, 0.30),
  vec4<f32>(0.562, 0.320, -0.040, 0.30),
  vec4<f32>(0.382, 0.422, 0.060, 0.30),
  vec4<f32>(0.555, 0.455, -0.040, 0.30),
  vec4<f32>(0.375, 0.560, 0.050, 0.25),
  vec4<f32>(0.185, 0.678, 0.140, 0.42),
  vec4<f32>(0.195, 0.742, 0.130, 0.40),
  vec4<f32>(0.325, 0.855, 0.020, 0.30),
  vec4<f32>(0.365, 0.228, 0.050, 0.35),
  vec4<f32>(0.072, 0.278, 0.100, 0.25),
  vec4<f32>(0.715, 0.375, -0.140, 0.32),
  vec4<f32>(0.708, 0.438, -0.130, 0.28),
  vec4<f32>(0.350, 0.088, 0.070, 0.25),
  vec4<f32>(0.292, 0.268, 0.060, 0.28),
);

// Packed edge: (a << 0) | (b << 8) | (weight_q100 << 16)
const MESH_E: array<u32, NE> = array<u32, NE>(
  4456704u, 3801600u, 2905088u, 3036161u, 3408897u, 4196609u, 3933442u, 2360066u,
  2642947u, 2909187u, 3147620u, 2492163u, 2492420u, 3016964u, 2253828u, 2253826u,
  2516052u, 3036421u, 3540485u, 3803653u, 2361684u, 3278080u, 1991680u, 4478214u,
  4720469u, 5134087u, 5003014u, 4720727u, 5376007u, 4871688u, 4478551u, 3934550u,
  4196616u, 3302485u, 3040342u, 3433559u, 3692553u, 4459273u, 3541848u, 3291657u,
  4078091u, 3802634u, 4460042u, 2367242u, 3542047u, 3542534u, 3149910u, 2887688u,
  3018583u, 2887945u, 3150347u, 2756952u, 1728799u, 1714529u, 2231301u, 7736844u,
  9047822u, 9441295u, 8786192u, 7737873u, 4853516u, 5771278u, 4722959u, 5378576u,
  7081228u, 7365901u, 7607653u, 8393749u, 9310996u, 8393235u, 4199949u, 4613398u,
  5117029u, 4854806u, 5248790u, 5773076u, 6034199u, 4479251u, 4340242u, 3806732u,
  6294028u, 3170318u, 3283040u, 3151887u, 4856079u, 6297872u, 5512720u, 5380625u,
  6035986u, 6429459u, 6167571u, 7085076u, 4593684u, 3676181u, 8264984u, 8132893u,
  8265241u, 8002078u, 8657690u, 8920091u, 8394780u, 7739672u, 7739929u, 7478298u,
  8133401u, 8395801u, 7215901u, 7084573u, 7215134u, 7085086u, 7084824u, 6954013u,
  7346974u, 6691352u, 6955020u, 3416077u, 3422486u, 3684631u, 3561751u, 3160850u,
  3561786u, 2767635u, 6693132u, 8266016u, 8528417u, 8398114u, 8529445u, 5382668u,
  6955808u, 6038560u, 7611169u, 6562849u, 7349026u, 8004642u, 8201251u, 6694434u,
  6891298u, 7087396u, 7743268u, 6957092u, 7743269u, 8005414u, 5384227u, 7350311u,
  6301990u, 5515817u, 4860197u, 2238049u, 2367841u, 2367264u, 8006438u, 8661799u,
  8137767u, 7089192u, 6827304u, 6172200u, 7351081u, 7089961u, 5910314u, 5648682u,
  5255722u, 6566185u, 5648937u, 8793131u, 8138028u, 7089709u, 8400171u, 7351851u,
  8793899u, 9056299u, 8401195u, 8269868u, 8007725u, 7352366u, 8269871u, 8007983u,
  7745840u, 7483180u, 4994350u, 7615536u, 6436144u, 6960175u, 6173745u, 5911089u,
  5649202u, 5911345u, 4993839u, 4470579u, 4208433u, 4601652u, 5256756u, 4863541u,
  4863536u, 7351334u, 7089447u, 6433573u, 5123108u, 5253930u, 5909545u, 5780526u,
  6304813u, 6829099u, 6697260u, 6172966u, 6434855u, 5648424u, 3684402u, 3946547u,
  3291404u, 3422486u, 2899479u, 3817017u, 2775609u, 2906664u, 3037742u, 3554869u,
  3169333u, 3169342u, 3686462u, 3300158u, 3168574u, 3685182u, 3430713u, 4209466u,
  3947578u, 3430714u, 3815947u, 3291915u, 5389371u, 5005883u, 4743740u, 4481890u,
  4875068u, 5006139u, 4865339u, 4209980u, 4341091u, 4741435u, 5004091u, 3824445u,
  4079419u, 4210493u, 4211007u, 2900799u, 3162941u, 3034945u, 3564090u, 3170905u,
  3293275u, 3686976u, 3294016u, 3300416u, 3426368u, 4081730u, 3690306u, 2769730u,
  3164252u, 2907190u, 2903875u, 3297088u, 2899546u, 2637114u, 2374674u, 2244132u,
  2768430u, 3949623u, 3425334u, 3169590u, 3688246u, 3163957u, 3426357u, 3294264u,
  3556920u, 3291191u, 3421751u, 4736324u, 4081220u, 4218180u, 3950404u, 4998725u,
  5397829u, 5916509u, 6309959u, 3815220u, 3426114u, 3819586u, 2901852u, 3294260u,
  4475207u, 6048072u, 5135944u, 6310473u, 6048586u, 6708810u, 6315593u, 5660235u,
  5131595u, 5393738u, 5786698u, 6179934u, 5655625u, 4475976u, 4607051u, 4476493u,
  5131852u, 3821129u, 3952456u, 3563336u, 3563340u, 3301198u, 3297102u, 3825487u,
  3428162u, 4477006u, 3952716u, 3691086u, 4608592u, 4346192u, 3563344u, 3952975u,
  4346449u, 3559775u, 3167056u, 2904910u, 3691346u, 2773837u, 4083274u, 3820894u,
  3821150u, 3162184u, 3032627u, 2771768u,
);

// Translucent low-poly facet triangles: (i0, i1, i2, srgb_alpha)
const MESH_F: array<vec4<f32>, NF> = array<vec4<f32>, NF>(
  vec4<f32>(2.0, 3.0, 6.0, 0.115),
  vec4<f32>(3.0, 4.0, 7.0, 0.115),
  vec4<f32>(6.0, 7.0, 87.0, 0.135),
  vec4<f32>(7.0, 8.0, 86.0, 0.135),
  vec4<f32>(97.0, 12.0, 38.0, 0.175),
  vec4<f32>(12.0, 33.0, 35.0, 0.160),
  vec4<f32>(33.0, 37.0, 36.0, 0.145),
  vec4<f32>(37.0, 43.0, 39.0, 0.135),
  vec4<f32>(19.0, 23.0, 89.0, 0.195),
  vec4<f32>(18.0, 19.0, 89.0, 0.165),
  vec4<f32>(89.0, 59.0, 91.0, 0.140),
  vec4<f32>(13.0, 21.0, 22.0, 0.120),
  vec4<f32>(21.0, 20.0, 23.0, 0.115),
  vec4<f32>(62.0, 64.0, 92.0, 0.088),
  vec4<f32>(74.0, 76.0, 94.0, 0.105),
  vec4<f32>(73.0, 76.0, 94.0, 0.110),
  vec4<f32>(43.0, 48.0, 49.0, 0.165),
  vec4<f32>(31.0, 97.0, 32.0, 0.120),
);

fn proj_mesh_vert(v: vec3<f32>, asp: f32, cy: f32, sy: f32, cp: f32, sp: f32, cr: f32, sr: f32, breathe: f32) -> vec3<f32> {
  let piv = vec3<f32>(0.320, 0.450, 0.020);
  let cam_d = 3.10;
  let z0 = v.z - piv.z;
  let comp = (cam_d - z0) / cam_d;
  let bx = (v.x - piv.x) * comp * (1.0 + breathe * 0.014);
  let by = (v.y - piv.y) * asp * comp * (1.0 + breathe * 0.014);
  let bz = z0;
  let x1 = bx * cy + bz * sy;
  let z1 = -bx * sy + bz * cy;
  let y2 = by * cp - z1 * sp;
  let z2 = by * sp + z1 * cp;
  let rx = x1 * cr - y2 * sr;
  let ry = x1 * sr + y2 * cr;
  let sc = cam_d / max(cam_d - z2, 0.45);
  return vec3<f32>(piv.x + rx * sc, piv.y + (ry * sc) / asp + breathe * 0.004, z2);
}

fn tri_cov(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, asp: f32) -> f32 {
  let e0 = (b - a) * vec2<f32>(1.0, asp);
  let e1 = (c - b) * vec2<f32>(1.0, asp);
  let e2 = (a - c) * vec2<f32>(1.0, asp);
  let p0 = (p - a) * vec2<f32>(1.0, asp);
  let p1 = (p - b) * vec2<f32>(1.0, asp);
  let p2 = (p - c) * vec2<f32>(1.0, asp);
  let c0 = e0.x * p0.y - e0.y * p0.x;
  let c1 = e1.x * p1.y - e1.y * p1.x;
  let c2 = e2.x * p2.y - e2.y * p2.x;
  let area = e0.x * (c.y - a.y) * asp - e0.y * (c.x - a.x);
  let sgn = select(-1.0, 1.0, area >= 0.0);
  let m = min(c0 * sgn, min(c1 * sgn, c2 * sgn));
  let aa = 0.0008;
  return smoothstep(-aa, aa, m);
}

fn seg_d2_h(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>, asp: f32) -> vec2<f32> {
  let pa = vec2<f32>(p.x - a.x, (p.y - a.y) * asp);
  let ba = vec2<f32>(b.x - a.x, (b.y - a.y) * asp);
  let ba2 = max(dot(ba, ba), 1e-8);
  let h = clamp(dot(pa, ba) / ba2, 0.0, 1.0);
  let dv = pa - ba * h;
  return vec2<f32>(dot(dv, dv), h);
}

struct WireAcc {
  line_sum: f32,
  line_max: f32,
  pulse_sum: f32,
  rim_sum: f32,
};

fn acc_edge(acc: ptr<function, WireAcc>, p: vec2<f32>, a3: vec3<f32>, b3: vec3<f32>, asp: f32, w_in: f32, eid: f32, t: f32, px_w: f32, detail: f32) {
  let minx = min(a3.x, b3.x) - 0.0080;
  let maxx = max(a3.x, b3.x) + 0.0080;
  let miny = min(a3.y, b3.y) - 0.0054;
  let maxy = max(a3.y, b3.y) + 0.0054;
  if (p.x < minx || p.x > maxx || p.y < miny || p.y > maxy) {
    return;
  }
  let dh = seg_d2_h(p, a3.xy, b3.xy, asp);
  let d2 = dh.x;
  let max_r = 0.0068;
  if (d2 > max_r * max_r) {
    return;
  }
  let d = sqrt(d2);
  let z_mid = 0.5 * (a3.z + b3.z);
  let depth_cue = clamp(0.78 + z_mid * 1.40, 0.44, 1.25);
  // Crisp luminous silver filigree core with tight micro-sheath.
  let hw = px_w * (0.60 + 0.48 * clamp(w_in, 0.25, 1.45)) * mix(0.90, 1.12, 1.0 / max(detail, 0.5));
  let core = exp(-bm_sq(d / max(hw, 0.00046)));
  let sheath = exp(-d / max(hw * 1.95, 0.00105)) * 0.075;
  let bright = (core + sheath) * w_in * depth_cue;
  (*acc).line_sum = (*acc).line_sum + bright;
  (*acc).line_max = max((*acc).line_max, bright);

  // Sparse pinpoint traveling signal comets during motion.
  let active_gate = step(0.66, bm_hash21(vec2<f32>(eid, 7.9)));
  let mot_gate = smoothstep(0.0, 0.14, t);
  let seed = bm_hash21(vec2<f32>(eid, 13.7));
  let spd = 0.42 + 0.52 * bm_hash21(vec2<f32>(eid, 41.3));
  let ph = fract(t * spd + seed);
  let dp = abs(dh.y - ph);
  let pkt = active_gate * mot_gate * exp(-bm_sq(dp * 16.0)) * smoothstep(0.32, 0.85, w_in);
  let pulse_hit = pkt * (exp(-bm_sq(d / max(hw * 1.45, 0.00075))) + exp(-d / max(hw * 3.1, 0.0015)) * 0.30);
  (*acc).pulse_sum = (*acc).pulse_sum + pulse_hit;

  let rim_w = smoothstep(0.03, 0.20, abs(z_mid)) * smoothstep(0.46, 0.72, max(a3.x, b3.x));
  (*acc).rim_sum = (*acc).rim_sum + bright * rim_w;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let asp = res.y / res.x;
  let px_w = 0.86 / max(res.x, 1.0);
  let t = u.u0.x * max(u.u1.x, 0.0);
  let intensity = clamp(u.u1.y, 0.2, 2.5);
  let detail = clamp(u.u1.z, 0.3, 2.5);
  let p = in.uv;

  let breathe = sin(t * 1.35);
  let yaw = 0.082 * sin(t * 1.18) + 0.015 * sin(t * 2.36);
  let pitch = 0.034 * sin(t * 0.92);
  let roll = 0.018 * sin(t * 0.68);
  let cy = cos(yaw);
  let sy = sin(yaw);
  let cp = cos(pitch);
  let sp = sin(pitch);
  let cr = cos(roll);
  let sr = sin(roll);

  let face_dist = length((p - vec2<f32>(0.30, 0.44)) * vec2<f32>(1.0, asp * 0.62));
  let void_aura = exp(-bm_sq(face_dist) * 5.0);
  let gr = bm_charcoal_grain(p * vec2<f32>(1.0, asp) + vec2<f32>(t * 0.008, -t * 0.006), void_aura * 0.12, 108.0 * detail);
  var col = vec3<f32>(0.0);
  let grain_mask = smoothstep(0.75, 0.25, p.x) * void_aura;
  col = col + vec3<f32>(gr * 0.0010 * grain_mask);

  if (p.x > 0.84) {
    return vec4<f32>(col * intensity, 0.0);
  }

  var pv: array<vec3<f32>, NV>;
  for (var i = 0u; i < NV; i = i + 1u) {
    pv[i] = proj_mesh_vert(MESH_V[i].xyz, asp, cy, sy, cp, sp, cr, sr, breathe);
  }

  // Layer 1: Subtle cold slate translucent facets giving sculpted low-poly planes.
  var facet_lum = 0.0;
  for (var fi = 0u; fi < NF; fi = fi + 1u) {
    let f = MESH_F[fi];
    let a = pv[u32(f.x)].xy;
    let b = pv[u32(f.y)].xy;
    let c = pv[u32(f.z)].xy;
    let minx = min(a.x, min(b.x, c.x)) - 0.002;
    let maxx = max(a.x, max(b.x, c.x)) + 0.002;
    let miny = min(a.y, min(b.y, c.y)) - 0.002;
    let maxy = max(a.y, max(b.y, c.y)) + 0.002;
    if (p.x >= minx && p.x <= maxx && p.y >= miny && p.y <= maxy) {
      let cov = tri_cov(p, a, b, c, asp);
      if (cov > 0.0) {
        let fc_gr = 0.86 + 0.28 * bm_charcoal_grain(p * 3.0 + vec2<f32>(f.x * 0.13, f.y * 0.07), 0.5, 92.0);
        let lin_f = f.w * f.w * 0.92 * fc_gr;
        facet_lum = max(facet_lum, cov * lin_f);
      }
    }
  }
  col = col + vec3<f32>(facet_lum);

  // Layer 2: Crisp 3D-projected triangulated wireframe edges with tight regional AABBs.
  var wa = WireAcc(0.0, 0.0, 0.0, 0.0);
  if (p.y < 0.34 && p.x < 0.80) {
    for (var ei = 0u; ei < 55u; ei = ei + 1u) {
      let pk = MESH_E[ei];
      acc_edge(&wa, p, pv[pk & 255u], pv[(pk >> 8u) & 255u], asp, f32((pk >> 16u) & 255u) * 0.01, f32(ei), t, px_w, detail);
    }
  }
  if (p.y > 0.15 && p.y < 0.36 && p.x > 0.09 && p.x < 0.74) {
    for (var ei = 55u; ei < 122u; ei = ei + 1u) {
      let pk = MESH_E[ei];
      acc_edge(&wa, p, pv[pk & 255u], pv[(pk >> 8u) & 255u], asp, f32((pk >> 16u) & 255u) * 0.01, f32(ei), t, px_w, detail);
    }
    let iris_c = (pv[24] + pv[25] + pv[26] + pv[27] + pv[28]) * 0.2;
    if (length((p - iris_c.xy) * vec2<f32>(1.0, asp)) < 0.12) {
      let iris_u = pv[26].xy - pv[24].xy;
      let iris_v = pv[28].xy - pv[25].xy;
      for (var k = 0u; k < 28u; k = k + 1u) {
        let fk = f32(k);
        let a0 = bm_hash21(vec2<f32>(fk, 3.1)) * BM_TAU;
        let a1 = bm_hash21(vec2<f32>(fk, 9.7)) * BM_TAU;
        let r0 = mix(0.12, 0.90, bm_hash21(vec2<f32>(fk, 17.3)));
        let r1 = mix(0.12, 0.90, bm_hash21(vec2<f32>(fk, 23.9)));
        let pa3 = vec3<f32>(iris_c.xy + iris_u * (cos(a0) * 0.56 * r0) + iris_v * (sin(a0) * 0.94 * r0), iris_c.z + 0.01);
        let pb3 = vec3<f32>(iris_c.xy + iris_u * (cos(a1) * 0.56 * r1) + iris_v * (sin(a1) * 0.94 * r1), iris_c.z + 0.01);
        acc_edge(&wa, p, pa3, pb3, asp, 0.86, 400.0 + fk, t, px_w, detail);
      }
    }
  }
  if (p.y > 0.23 && p.y < 0.62 && p.x < 0.34) {
    for (var ei = 122u; ei < 208u; ei = ei + 1u) {
      let pk = MESH_E[ei];
      acc_edge(&wa, p, pv[pk & 255u], pv[(pk >> 8u) & 255u], asp, f32((pk >> 16u) & 255u) * 0.01, f32(ei), t, px_w, detail);
    }
    let nb_c = (pv[41] + pv[43] + pv[45] + pv[48] + pv[49]) * 0.2;
    if (length((p - nb_c.xy) * vec2<f32>(1.0, asp)) < 0.19) {
      for (var k = 0u; k < 26u; k = k + 1u) {
        let fk = f32(k);
        let ia = 38u + u32(bm_hash21(vec2<f32>(fk, 2.3)) * 13.9);
        let ib = 38u + u32(bm_hash21(vec2<f32>(fk, 6.7)) * 13.9);
        let oa = (bm_hash22(vec2<f32>(fk, 11.3)) - vec2<f32>(0.5)) * vec2<f32>(0.026, 0.014);
        let ob = (bm_hash22(vec2<f32>(fk, 19.1)) - vec2<f32>(0.5)) * vec2<f32>(0.026, 0.014);
        acc_edge(&wa, p, pv[ia] + vec3<f32>(oa, 0.0), pv[ib] + vec3<f32>(ob, 0.0), asp, 0.64, 500.0 + fk, t, px_w, detail);
      }
    }
    // Longitudinal bright bridge blade filaments anchored tightly between upper & lower nose bridge.
    if (p.y > 0.25 && p.y < 0.52 && p.x > 0.09 && p.x < 0.25) {
      for (var k = 0u; k < 14u; k = k + 1u) {
        let s0 = f32(k) / 13.0;
        let s1 = fract(s0 + 0.27);
        let pa3 = mix(pv[12], pv[32], s0 * 0.85) + (pv[36] - pv[32]) * s0 * 0.30;
        let pb3 = mix(pv[38], pv[43], s1 * 0.90) + (pv[40] - pv[38]) * (1.0 - s1) * 0.32;
        acc_edge(&wa, p, pa3, pb3, asp, 0.68, 540.0 + f32(k), t, px_w, detail);
      }
    }
  }
  if (p.y > 0.21 && p.y < 0.88 && p.x > 0.09 && p.x < 0.80) {
    for (var ei = 208u; ei < 265u; ei = ei + 1u) {
      let pk = MESH_E[ei];
      acc_edge(&wa, p, pv[pk & 255u], pv[(pk >> 8u) & 255u], asp, f32((pk >> 16u) & 255u) * 0.01, f32(ei), t, px_w, detail);
    }
    // Signature outer cheekbone / sideburn luminous fine radiating tuft.
    let sb_c = (pv[59] + pv[60] + pv[98]) * 0.3333;
    if (length((p - sb_c.xy) * vec2<f32>(1.0, asp)) < 0.14) {
      for (var k = 0u; k < 14u; k = k + 1u) {
        let fk = f32(k);
        let u0 = bm_hash21(vec2<f32>(fk, 4.3));
        let u1 = bm_hash21(vec2<f32>(fk, 16.7));
        let pa3 = mix(pv[59], pv[89], u0 * 0.72);
        let pb3 = mix(pv[98], pv[61], u1);
        acc_edge(&wa, p, pa3, pb3, asp, 0.56, 570.0 + fk, t, px_w, detail);
      }
    }
  }
  if (p.y > 0.51 && p.x < 0.46) {
    for (var ei = 265u; ei < 332u; ei = ei + 1u) {
      let pk = MESH_E[ei];
      acc_edge(&wa, p, pv[pk & 255u], pv[(pk >> 8u) & 255u], asp, f32((pk >> 16u) & 255u) * 0.01, f32(ei), t, px_w, detail);
    }
    // Delicate parallel philtrum/nasolabial fan fibers descending cleanly to upper lip.
    if (p.y > 0.54 && p.y < 0.70 && p.x > 0.05 && p.x < 0.34) {
      for (var k = 0u; k < 8u; k = k + 1u) {
        let s = f32(k) / 7.0;
        let pa3 = mix(pv[55], pv[53], s);
        let pb3 = mix(pv[69], pv[72], clamp(s * 1.05, 0.0, 1.0));
        acc_edge(&wa, p, pa3, pb3, asp, 0.38, 590.0 + f32(k), t, px_w, detail);
      }
    }
    // Rounded sculpted lower-lip horizontal cross-hatch mesh (zero downward whiskers).
    let lip_c = (pv[73] + pv[74] + pv[75] + pv[76]) * 0.25;
    if (length((p - lip_c.xy) * vec2<f32>(1.0, asp)) < 0.16) {
      for (var k = 0u; k < 12u; k = k + 1u) {
        let fk = f32(k);
        let u0 = bm_hash21(vec2<f32>(fk, 5.1));
        let u1 = bm_hash21(vec2<f32>(fk, 14.9));
        let pa3 = mix(pv[75], pv[73], u0) + vec3<f32>(0.0, bm_hash21(vec2<f32>(fk, 8.3)) * 0.010, 0.0);
        let pb3 = mix(pv[75], pv[73], u1) + vec3<f32>(0.0, 0.025 + bm_hash21(vec2<f32>(fk, 12.1)) * 0.036, 0.0);
        acc_edge(&wa, p, pa3, pb3, asp, 0.48, 600.0 + fk, t, px_w, detail);
      }
    }
  }

  // Crisp luminous silver-white filigree tone curve matching reference luminance & edge balance!
  let wire_lin = (wa.line_max * 0.26 + (1.0 - exp(-wa.line_sum * 0.38)) * 0.62) * 0.60;
  let pulse_lin = (1.0 - exp(-wa.pulse_sum * 1.15)) * 1.65;
  col = col + vec3<f32>(wire_lin);
  col = col + vec3<f32>(pulse_lin);

  // Subtle chromatic rim dispersion exclusively during motion along outer depth-shifted silhouette.
  let ca_amt = abs(sin(t * 1.18)) * 0.055;
  let ca_band = (1.0 - exp(-wa.rim_sum * 0.55)) * ca_amt;
  col = col + vec3<f32>(-ca_band * 0.30, ca_band * 0.10, ca_band * 0.60);

  // Layer 3: Sharp pure-white circular constellation beads with twinkling starlight flares!
  var dot_lin = 0.0;
  var flare_lin = 0.0;
  var dot_bloom = 0.0;
  for (var vi = 0u; vi < NV; vi = vi + 1u) {
    let dw = MESH_V[vi].w;
    if (dw < 0.72) {
      continue;
    }
    let q = pv[vi];
    let dx = p.x - q.x;
    let dy = (p.y - q.y) * asp;
    if (abs(dx) > 0.019 || abs(dy) > 0.019) {
      continue;
    }
    let d = length(vec2<f32>(dx, dy));
    let fvi = f32(vi);
    let tw_phase = bm_hash21(vec2<f32>(fvi, 29.3)) * BM_TAU;
    let tw_spd = 1.6 + 2.8 * bm_hash21(vec2<f32>(fvi, 61.1));
    let tw = 0.88 + 0.12 * sin(t * tw_spd + tw_phase);
    let sparkle = bm_pow_safe(0.5 + 0.5 * sin(t * (tw_spd * 0.8) + tw_phase * 2.1), 12.0) * smoothstep(0.0, 0.14, t);
    let rad = (0.0045 + 0.0014 * clamp(dw - 0.85, 0.0, 0.5)) * (0.96 + 0.08 * tw);
    let dc = 1.0 - smoothstep(rad * 0.68, rad * 1.05, d);
    let dh = exp(-bm_sq(d / (rad * 1.60))) * 0.16;
    let star_x = exp(-abs(dx) / (rad * 0.28)) * exp(-abs(dy) / (rad * 3.4));
    let star_y = exp(-abs(dy) / (rad * 0.28)) * exp(-abs(dx) / (rad * 3.4));
    let cross_fl = (star_x + star_y) * sparkle * 0.68 * step(1.08, dw);
    let v_gain = (0.92 + 0.74 * dw) * tw;
    dot_lin = max(dot_lin, dc * v_gain * 1.50);
    flare_lin = flare_lin + (dh * v_gain * 0.44 + cross_fl);
    dot_bloom = max(dot_bloom, (dc * 0.74 + cross_fl * 0.85) * clamp(dw - 0.65, 0.0, 1.0));
  }

  col = col + vec3<f32>(dot_lin + flare_lin);

  let hub_bloom = smoothstep(0.52, 0.96, wire_lin) * 0.46;
  let bloom_a = clamp(max(dot_bloom, hub_bloom) + clamp(pulse_lin * 0.78, 0.0, 0.90), 0.0, 1.0);
  let breath_gain = 0.97 + 0.04 * sin(t * 1.45);
  col = max(col * intensity * breath_gain, vec3<f32>(0.0));
  return vec4<f32>(col, bloom_a);
}
