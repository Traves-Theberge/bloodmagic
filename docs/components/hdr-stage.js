// SPDX-License-Identifier: MIT
// Reusable zero-dependency WebGPU Linear HDR + 5-mip Dual-Kawase Bloom + AgX Stage.

const BLOOM_LEVELS = 5;
const UNIFORM_BYTES = 64;
const PASS_PARAM_BYTES = 16;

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
  let prefilterBG = null, prefilterMaskBG = null, downBGs = [], upBGs = [], glareBG = null, compBG = null;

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

    device.queue.writeBuffer(prefilterParamBuf, 0, new Float32Array([1 / width, 1 / height, 1.0, 1.0]));
    prefilterBG = makeBG(sceneView, dummyView, prefilterParamBuf);

    downBGs = [];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const [sw, sh] = bloomSizes[i];
      device.queue.writeBuffer(downParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1.0, 1.0]));
      downBGs.push(makeBG(bloomViews[i], dummyView, downParamBufs[i]));
    }
    upBGs = [];
    const upWeights = [0.68, 0.56, 0.44, 0.34];
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) {
      const srcIdx = BLOOM_LEVELS - 1 - i;
      const [sw, sh] = bloomSizes[srcIdx];
      device.queue.writeBuffer(upParamBufs[i], 0, new Float32Array([1 / sw, 1 / sh, 1.15, upWeights[i]]));
      upBGs.push(makeBG(bloomViews[srcIdx], dummyView, upParamBufs[i]));
    }
    device.queue.writeBuffer(compParamBuf, 0, new Float32Array([1 / width, 1 / height, 1.0, 1.0]));
    compBG = makeBG(sceneView, bloomViews[0], compParamBuf);
    const [gsw, gsh] = bloomSizes[1];
    device.queue.writeBuffer(glareParamBuf, 0, new Float32Array([1 / gsw, 1 / gsh, 1.0, 0.0]));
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
    }
    return bloomMaskView;
  }

  function getBloomMaskView() {
    return ensureBloomMask();
  }

  function getMsaaAttachments() {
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

  function createPingPong(pw, ph) {
    const texA = device.createTexture({
      size: [pw, ph],
      format: sceneFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      label: "bm-hdr-pp-a",
    });
    const texB = device.createTexture({
      size: [pw, ph],
      format: sceneFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      label: "bm-hdr-pp-b",
    });
    const views = [texA.createView(), texB.createView()];
    let flip = 0;
    return {
      width: pw,
      height: ph,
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

  function encodePost(enc, targetView, compPipe, useMaskMrt = false, glareWeight = 0) {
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
    p = enc.beginRenderPass({
      colorAttachments: [{ view: targetView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    });
    p.setPipeline(compPipe);
    p.setBindGroup(0, compBG);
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
    if (postOverride.agxLook !== undefined) copy[15] = postOverride.agxLook;
    const baseLook = ((copy[15] % 10.0) + 10.0) % 10.0;
    if (postOverride.bloomMaskMrt === true) {
      copy[15] = baseLook + 20.0;
    } else if (postOverride.selectiveBloom === true) {
      copy[15] = baseLook + 10.0;
    } else if (postOverride.selectiveBloom === false && copy[15] >= 9.5) {
      copy[15] = baseLook;
    }
    return copy;
  }

  function writeGlareWeight(optsFrame) {
    const glareWeight = Math.max(0, Number(optsFrame.postOverride?.anamorphicGlare) || 0);
    if (glareWeight > 0) {
      const [gsw, gsh] = bloomSizes[1];
      device.queue.writeBuffer(glareParamBuf, 0, new Float32Array([1 / gsw, 1 / gsh, 1.0, glareWeight]));
    }
    return glareWeight;
  }

  function renderFrame(uniformF32, recordScenePassFn, optsFrame = {}) {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    const uArr = applyPostOverrides(uniformF32, optsFrame.postOverride);
    const useMaskMrt = uArr[15] >= 19.5;
    const glareWeight = writeGlareWeight(optsFrame);
    device.queue.writeBuffer(postUniformBuf, 0, uArr.buffer, uArr.byteOffset, UNIFORM_BYTES);
    const enc = device.createCommandEncoder();
    recordScenePassFn(enc, sceneView, postUniformBuf, width, height);
    encodePost(enc, ctx.getCurrentTexture().createView(), compCanvasPipe, useMaskMrt, glareWeight);
    if (optsFrame.alsoReadback) {
      encodePost(enc, presentView, compReadbackPipe, useMaskMrt, glareWeight);
    }
    device.queue.submit([enc.finish()]);
  }

  async function readbackRgba(uniformF32, recordScenePassFn, optsFrame = {}) {
    if (!sceneTex) resize(canvas.width || 720, canvas.height || 720);
    const uArr = applyPostOverrides(uniformF32, optsFrame.postOverride);
    const useMaskMrt = uArr[15] >= 19.5;
    const glareWeight = writeGlareWeight(optsFrame);
    device.queue.writeBuffer(postUniformBuf, 0, uArr.buffer, uArr.byteOffset, UNIFORM_BYTES);
    const enc = device.createCommandEncoder();
    recordScenePassFn(enc, sceneView, postUniformBuf, width, height);
    encodePost(enc, presentView, compReadbackPipe, useMaskMrt, glareWeight);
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
      device.destroy();
    },
  };
}
