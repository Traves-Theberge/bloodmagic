// SPDX-License-Identifier: MIT
// Reusable zero-dependency WebGPU Linear HDR + 5-mip Dual-Kawase Bloom + AgX Stage.

const BLOOM_LEVELS = 5;
const UNIFORM_BYTES = 64;
const PASS_PARAM_BYTES = 32;
const UNIFORM_RING_SLAB_BYTES = 65536;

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
