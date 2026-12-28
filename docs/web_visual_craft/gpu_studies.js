// SPDX-License-Identifier: MIT
// Extensible WebGPU HDR study registry for Visual Craft Studio.

export async function loadGpuStudies(stage) {
  const dev = stage.device;
  const registry = new Map();

  async function fetchWgsl(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status} loading ${url}`);
    return r.text();
  }

  // Study 01 (id=0): Abyssal Reliquary Caldera (full-bleed gothic topographic sanctuary, selective bloom)
  try {
    const code = await fetchWgsl("./study_01_thermal_bezel.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s01-caldera" });
    let cached = null, bg = null;
    registry.set(0, {
      gpu: [504, 896],
      gpuHi: [756, 1344],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.85,
        bloomStrength: 0.36,
        caStrength: 0.0005,
        exposure: 1.0,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0007, b: 0.0014, a: 0 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 01 GPU load failed:", e); }

  // Study 03 (id=2): Gravity Dot Field (4x MSAA depth-occluded obsidian sheet + 37,888 optical-bokeh spheres)
  try {
    const code = await fetchWgsl("./study_03_gravity_dot_field.wgsl");
    const sheetPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_sheet", fsEntry: "fs_sheet", depthCompare: "less", depthWrite: true, label: "s03-sheet" });
    const dotPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_dot",
      fsEntry: "fs_dot",
      depthCompare: "less",
      depthWrite: false,
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s03-dots",
    });
    let cached = null, sheetBG = null, dotBG = null;
    registry.set(2, {
      gpu: [720, 720],
      gpuHi: [1080, 1080],
      evalSize: [480, 480],
      record(enc, _sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          sheetBG = dev.createBindGroup({ layout: sheetPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          dotBG = dev.createBindGroup({ layout: dotPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const ma = stage.getMsaaAttachments();
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: ma.colorView,
            resolveTarget: ma.resolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.0005, g: 0.0005, b: 0.0006, a: 1 },
          }],
          depthStencilAttachment: {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p.setPipeline(sheetPipe); p.setBindGroup(0, sheetBG); p.draw(6, 96 * 72);
        p.setPipeline(dotPipe); p.setBindGroup(0, dotBG); p.draw(6, 256 * 148);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 03 GPU load failed:", e); }

  // Study 05 (id=4): Op-Art Perspective Corridor (4x RGSS supersampled!)
  try {
    const code = await fetchWgsl("./study_05_op_art_corridor.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s05-corridor" });
    let cached = null, bg = null;
    registry.set(4, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.002, g: 0.002, b: 0.002, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 05 GPU load failed:", e); }

  // Study 07 (id=6): Gyro Armillary (4x MSAA depth24plus + studio backdrop + AA drafting wireframe + 3D trunnion axles)
  try {
    const code = await fetchWgsl("./study_07_gyro_armillary.wgsl");
    const bgPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", depthCompare: "always", depthWrite: false, label: "s07-bg" });
    const fillPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_fill", fsEntry: "fs_fill", depthCompare: "less", label: "s07-fill" });
    const pinPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_pin", fsEntry: "fs_pin", depthCompare: "less", label: "s07-pin" });
    let cached = null, bgBG = null, fillBG = null, pinBG = null;
    registry.set(6, {
      gpu: [640, 480],
      gpuHi: [1024, 768],
      evalSize: [480, 360],
      postOverride: { crtMask: 0, caStrength: 0.0003, grainStrength: 0.004 },
      record(enc, _sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          fillBG = dev.createBindGroup({ layout: fillPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          pinBG = dev.createBindGroup({ layout: pinPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const ma = stage.getMsaaAttachments();
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: ma.colorView,
            resolveTarget: ma.resolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.009, g: 0.009, b: 0.010, a: 1 },
          }],
          depthStencilAttachment: {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(fillPipe); p.setBindGroup(0, fillBG); p.draw(6, 5 * 2464);
        p.setPipeline(pinPipe); p.setBindGroup(0, pinBG); p.draw(6, 8 * 160);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 07 GPU load failed:", e); }

  // Study 02 (id=1): Relic Eclipse — 4-Tier Layered Gothic Filament Torus (2-pass HDR + 72,000 counter-rotating AA micro-filaments + multi-depth spires/curtains)
  try {
    const code = await fetchWgsl("./study_02_filament_torus.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_torus_bg", label: "s02-torus-bg" });
    const hairPipe = stage.createPipeline(code, {
      vsEntry: "vs_hair",
      fsEntry: "fs_hair",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s02-hair",
    });
    const sortPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_sort_composite", label: "s02-sort" });
    const bgBGL = bgPipe.getBindGroupLayout(0);
    const hairBGL = hairPipe.getBindGroupLayout(0);
    const sortBGL = sortPipe.getBindGroupLayout(0);
    let torusTex = null, torusView = null, tw = 0, th = 0;
    let cached = null, bgBG = null, hairBG = null, sortBG = null;
    registry.set(1, {
      gpu: [480, 854],
      gpuHi: [768, 1366],
      evalSize: [360, 640],
      postOverride: { crtMask: 0, grainStrength: 0.004, selectiveBloom: true, bloomThreshold: 0.85, bloomStrength: 0.36 },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        if (!torusTex || tw !== rw || th !== rh) {
          torusTex?.destroy();
          tw = rw;
          th = rh;
          torusTex = dev.createTexture({
            size: [tw, th],
            format: stage.sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
            label: "s02-torus-hdr",
          });
          torusView = torusTex.createView();
          sortBG = null;
        }
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgBGL, entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          hairBG = dev.createBindGroup({ layout: hairBGL, entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          sortBG = null;
        }
        if (!sortBG) {
          sortBG = dev.createBindGroup({
            layout: sortBGL,
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: torusView },
            ],
          });
        }
        const p1 = enc.beginRenderPass({
          colorAttachments: [{ view: torusView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        });
        p1.setPipeline(bgPipe); p1.setBindGroup(0, bgBG); p1.draw(3);
        p1.setPipeline(hairPipe); p1.setBindGroup(0, hairBG); p1.draw(6, 72000);
        p1.end();

        const p2 = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0003, g: 0.0002, b: 0.0005, a: 0 } }],
        });
        p2.setPipeline(sortPipe); p2.setBindGroup(0, sortBG); p2.draw(3);
        p2.end();
      },
    });
  } catch (e) { console.warn("Study 02 GPU load failed:", e); }

  // Study 04 (id=3): Crimson Vortex Astrolabe (512x512 ping-pong curl-noise advection + native ferro-oil + embers)
  try {
    const code = await fetchWgsl("./study_04_crimson_vortex.wgsl");
    const advectPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_advect", label: "s04-advect" });
    const scenePipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_scene", label: "s04-scene" });
    const emberPipe = stage.createPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", additive: true, label: "s04-ember" });
    const pp = stage.createPingPong(512, 512);
    let warmed = false, cached = null, emberBG = null;
    let advBGs = new WeakMap();
    let scnBGs = new WeakMap();
    const advBGL = advectPipe.getBindGroupLayout(0);
    const scnBGL = scenePipe.getBindGroupLayout(0);

    function getAdvBG(view, uBuf) {
      let bg = advBGs.get(view);
      if (!bg) {
        bg = dev.createBindGroup({
          layout: advBGL,
          entries: [
            { binding: 0, resource: stage.sampler },
            { binding: 1, resource: view },
            { binding: 2, resource: { buffer: uBuf } },
          ],
        });
        advBGs.set(view, bg);
      }
      return bg;
    }

    function getScnBG(view, uBuf) {
      let bg = scnBGs.get(view);
      if (!bg) {
        bg = dev.createBindGroup({
          layout: scnBGL,
          entries: [
            { binding: 0, resource: stage.sampler },
            { binding: 1, resource: view },
            { binding: 2, resource: { buffer: uBuf } },
          ],
        });
        scnBGs.set(view, bg);
      }
      return bg;
    }

    function stepAdvect(enc, uBuf, steps) {
      for (let i = 0; i < steps; i++) {
        const bg = getAdvBG(pp.readView, uBuf);
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: pp.writeView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
        });
        p.setPipeline(advectPipe); p.setBindGroup(0, bg); p.draw(3);
        p.end();
        pp.swap();
      }
    }

    registry.set(3, {
      gpu: [720, 720],
      gpuHi: [960, 960],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.75,
        bloomStrength: 0.38,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          advBGs = new WeakMap();
          scnBGs = new WeakMap();
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 2, resource: { buffer: uBuf } }] });
        }
        if (!warmed) {
          pp.clear(enc, { r: 0, g: 0, b: 0, a: 1 });
          stepAdvect(enc, uBuf, 18);
          warmed = true;
        } else {
          stepAdvect(enc, uBuf, 1);
        }
        const scnBG = getScnBG(pp.readView, uBuf);
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0001, g: 0.0001, b: 0.0001, a: 0.0 } }],
        });
        p.setPipeline(scenePipe); p.setBindGroup(0, scnBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 320);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 04 GPU load failed:", e); }

  // Study 06 (id=5): Singularity Plume v2 (Gothic occult ether-inflow: stretched upward suction + 40,320 infalling ribbons + zero-bloom obsidian eye)
  try {
    const code = await fetchWgsl("./study_06_singularity_plume.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", label: "s06-bg" });
    const streamPipe = stage.createPipeline(code, { vsEntry: "vs_stream", fsEntry: "fs_stream", additive: true, label: "s06-stream" });
    const eyePipe = stage.createPipeline(code, {
      vsEntry: "vs_eye",
      fsEntry: "fs_eye",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
      },
      label: "s06-eye",
    });
    let cached = null, bgBG = null, streamBG = null, eyeBG = null;
    registry.set(5, {
      gpu: [576, 720],
      gpuHi: [864, 1080],
      evalSize: [384, 480],
      postOverride: { crtMask: 0, grainStrength: 0.004, selectiveBloom: true, bloomThreshold: 0.85, bloomStrength: 0.38 },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          streamBG = dev.createBindGroup({ layout: streamPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          eyeBG = dev.createBindGroup({ layout: eyePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0002, g: 0.0002, b: 0.0004, a: 0.0 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(streamPipe); p.setBindGroup(0, streamBG); p.draw(6, 480 * 84);
        p.setPipeline(eyePipe); p.setBindGroup(0, eyeBG); p.draw(6);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 06 GPU load failed:", e); }

  // Study 08 (id=7): Chromatic Caustic Knot v2 (single 4D Clifford torus knot + uniform-u temporal spectral dispersion)
  try {
    const code = await fetchWgsl("./study_08_chromatic_knot.wgsl");
    const knotPipe = stage.createPipeline(code, { vsEntry: "vs_knot", fsEntry: "fs_knot", additive: true, label: "s08-knot" });
    let cached = null, knotBG = null;
    registry.set(7, {
      gpu: [720, 720],
      gpuHi: [1080, 1080],
      evalSize: [480, 480],
      postOverride: {
        bloomStrength: 0.44,
        bloomThreshold: 0.56,
        caStrength: 0.0004,
        exposure: 1.08,
        grainStrength: 0.004,
        crtMask: 0.0,
        agxEnabled: true,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          knotBG = dev.createBindGroup({ layout: knotPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0005, a: 1 } }],
        });
        p.setPipeline(knotPipe); p.setBindGroup(0, knotBG); p.draw(6, 7 * 1600);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 08 GPU load failed:", e); }

  // Study 10 (id=9): Mycelial Dial v5 (3D depth-sculpted anastomosing coral reef + cavity SSAO + astrolabe)
  try {
    const code = await fetchWgsl("./study_10_mycelial_dial.wgsl");
    const brPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_branch",
      fsEntry: "fs_branch",
      sampleCount: 1,
      stdlib: true,
      depthCompare: "less",
      depthWrite: true,
      label: "s10-branches",
    });
    const flPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_floret",
      fsEntry: "fs_floret",
      sampleCount: 1,
      stdlib: true,
      depthCompare: "less",
      depthWrite: true,
      label: "s10-florets",
    });
    const webPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_branch",
      fsEntry: "fs_web",
      sampleCount: 1,
      stdlib: true,
      depthCompare: "less",
      depthWrite: false,
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s10-webs",
    });
    const spPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_floret",
      fsEntry: "fs_spore",
      sampleCount: 1,
      stdlib: true,
      depthCompare: "always",
      depthWrite: false,
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s10-spores",
    });
    const compPipe = stage.createPipeline(code, {
      vsEntry: "vs_quad",
      fsEntry: "fs_composite_dial",
      stdlib: true,
      label: "s10-composite",
    });

    // Deterministic mulberry32 PRNG for reproducible Museum-plate mycelial skeleton.
    let rngState = 0x9e3779b9;
    const rnd = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let z = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const branches = [];
    const webs = [];
    const florets = [];
    const spores = [];

    const pushSeg = (arr, x0, y0, x1, y1, r0, r1, z0, z1, s0, s1, layer, seed) => {
      arr.push(x0, y0, x1, y1, r0, r1, z0, z1, s0, s1, layer + seed * 0.99, 0);
    };
    const pushCurve = (arr, x0, y0, cx, cy, x1, y1, r0, r1, z0, z1, s0, s1, layer, seed, steps) => {
      let px = x0, py = y0;
      for (let i = 1; i <= steps; i++) {
        const u1 = i / steps;
        const u0 = (i - 1) / steps;
        const iv = 1 - u1;
        const nx = iv * iv * x0 + 2 * iv * u1 * cx + u1 * u1 * x1;
        const ny = iv * iv * y0 + 2 * iv * u1 * cy + u1 * u1 * y1;
        pushSeg(
          arr, px, py, nx, ny,
          r0 + (r1 - r0) * u0, r0 + (r1 - r0) * u1,
          z0 + (z1 - z0) * u0, z0 + (z1 - z0) * u1,
          s0 + (s1 - s0) * u0, s0 + (s1 - s0) * u1,
          layer, seed
        );
        px = nx; py = ny;
      }
    };
    const pushFloret = (arr, x, y, rad, z, sDist, seed, kind, hue) => {
      arr.push(x, y, rad, z, sDist, seed, kind, hue);
    };

    // Shared exact horological geometry constants (synchronized with study_10_mycelial_dial.wgsl).
    const R_COLLAR = 0.184;
    const R_CAL_IN = 0.742;
    const R_LUNAR = 0.828;
    const R_CAL_OUT = 0.888;
    const OC_X = 0.0;
    const OC_Y = 0.556;
    const OC_R = 0.146;
    const uRadOf = (x, y) => Math.min(1.0, Math.max(0.0, (Math.hypot(x, y) - R_COLLAR) / (R_LUNAR - R_COLLAR)));

    // Asymmetric crown radius breathing cleanly inside the outer calendar track, parting for the Oculus!
    const crownReach = (ang) => {
      let base = 0.63;
      base += 0.065 * Math.cos(ang + 1.57);
      base += 0.045 * Math.cos(ang * 2.0 + 0.35);
      base += 0.025 * Math.sin(ang * 3.0 - 0.6);
      const dRos = Math.sin((ang - Math.PI * 0.5) * 0.5);
      base -= 0.245 * Math.exp(-(dRos * dRos) / 0.055);
      return Math.min(R_CAL_IN - 0.032, base);
    };

    const spawnCluster = (x, y, baseRad, uRad, zBase, count, kind, hueBias) => {
      const r0 = baseRad * (kind === 0 ? 0.64 : 0.88);
      pushFloret(florets, x, y, r0, zBase, uRad, rnd(), kind, Math.min(1, Math.max(0, hueBias + (rnd() - 0.5) * 0.35)));
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const d = r0 * (0.55 + rnd() * 1.25);
        const r = r0 * (0.36 + rnd() * 0.44);
        const fx = x + Math.cos(a) * d;
        const fy = y + Math.sin(a) * d;
        if (Math.hypot(fx - OC_X, fy - OC_Y) < OC_R + 0.015 || Math.hypot(fx, fy) > R_CAL_IN - 0.016) continue;
        pushFloret(florets, fx, fy, r, Math.max(0.06, zBase + (rnd() - 0.5) * 0.05), Math.min(1, uRad + 0.04), rnd(), kind, Math.min(1, Math.max(0, hueBias + (rnd() - 0.5) * 0.45)));
      }
    };

    // Helper: push a silky calligraphic arc ribbon gliding ALONG a calendar track (zero zig-zag steps!).
    const pushArcFlow = (arr, rad, a0, a1, w0, w1, layer, segs, waveAmp = 0.0035, phase = 0.0) => {
      const nSeg = Math.max(segs, 18);
      let px = Math.cos(a0) * rad, py = Math.sin(a0) * rad;
      const u0 = uRadOf(px, py);
      for (let i = 1; i <= nSeg; i++) {
        const f = i / nSeg;
        const a = a0 + (a1 - a0) * f;
        const rWob = rad + Math.sin(f * Math.PI * 2.0 + phase) * waveAmp;
        const nx = Math.cos(a) * rWob, ny = Math.sin(a) * rWob;
        pushSeg(arr, px, py, nx, ny, w0 + (w1 - w0) * ((i - 1) / nSeg), w0 + (w1 - w0) * f, 0.24, 0.24, u0, u0, layer, phase * 0.1 + 0.3);
        px = nx; py = ny;
      }
    };

    // Recursive dichotomous flowing mycelium (gently deflected around the Oculus & swept by unified spiral torsion!).
    const growBranch = (x, y, ang, len, rad, depth, maxDepth, layer, reachLim, tipsOut) => {
      const spiralTwist = 0.08; // unified subtle rotational current connecting organism to clockwork rotation
      const curl = (rnd() - 0.5) * (0.64 + depth * 0.08) + spiralTwist;
      let nx = x + Math.cos(ang) * len;
      let ny = y + Math.sin(ang) * len;
      // Gently steer branches AROUND the lower Oculus sub-dial bezel so they hug & frame it gracefully!
      const dxO = nx - OC_X, dyO = ny - OC_Y, dO = Math.hypot(dxO, dyO);
      if (dO < OC_R + 0.028) {
        const pushR = OC_R + 0.032;
        const oa = Math.atan2(dyO, dxO);
        nx = OC_X + Math.cos(oa) * pushR;
        ny = OC_Y + Math.sin(oa) * pushR;
      }
      const u0 = uRadOf(x, y);
      const u1 = uRadOf(nx, ny);
      const mx = (x + nx) * 0.5 + Math.cos(ang + Math.PI * 0.5) * len * curl * 0.40;
      const my = (y + ny) * 0.5 + Math.sin(ang + Math.PI * 0.5) * len * curl * 0.40;
      const rNext = rad * (depth < 2 ? 0.80 : 0.72);
      const z0 = layer === 0 ? 0.78 - u0 * 0.10 : layer === 1 ? 0.56 - u0 * 0.14 : 0.36 - u0 * 0.15;
      const z1 = layer === 0 ? 0.78 - u1 * 0.10 : layer === 1 ? 0.56 - u1 * 0.14 : 0.36 - u1 * 0.15;
      pushCurve(branches, x, y, mx, my, nx, ny, rad, rNext, z0 + (rnd() - 0.5) * 0.02, z1 + (rnd() - 0.5) * 0.02, u0, u1, layer, rnd(), depth < 2 ? 4 : 2);

      if (layer >= 1 && depth >= 2 && rnd() < (layer === 2 ? 0.86 : 0.52)) {
        const budR = Math.max(0.008, rad * (layer === 2 ? 2.05 : 1.50) * (0.75 + rnd() * 0.45));
        spawnCluster(nx, ny, budR, u1, Math.max(0.08, z1 - 0.04), layer === 2 ? 5 : 3, 0, rnd());
      }

      const nr = Math.hypot(nx, ny);
      if (depth >= maxDepth || nr > reachLim) {
        if (layer >= 1) {
          spawnCluster(nx, ny, Math.max(0.010, 0.018 * (0.78 + rnd() * 0.55) * (layer === 2 ? 1.05 : 0.80)), Math.min(1, u1 + 0.06), Math.max(0.06, z1 - 0.06), layer === 2 ? 6 : 3, 0, rnd());
        }
        if (tipsOut && nr < R_CAL_IN - 0.01) tipsOut.push([nx, ny, ang, u1]);
        if (layer >= 1 && rnd() < 0.68) {
          for (let k = 0; k < 2; k++) {
            const sa = ang + (rnd() - 0.5) * 1.1;
            const sd = 0.02 + rnd() * 0.14;
            const sx = nx + Math.cos(sa) * sd, sy = ny + Math.sin(sa) * sd;
            if (Math.hypot(sx, sy) < R_CAL_IN - 0.018 && Math.hypot(sx - OC_X, sy - OC_Y) > OC_R + 0.02) {
              pushFloret(spores, sx, sy, 0.0026 + rnd() * 0.0055, 0.14, Math.min(1, u1 + 0.15), rnd(), 2, rnd());
            }
          }
        }
        return;
      }

      const forks = depth === 0 ? 2 : (rnd() < (layer === 2 ? 0.62 : 0.48) ? 2 : 3);
      const spread = forks === 2 ? (0.34 + rnd() * 0.28) : (0.46 + rnd() * 0.30);
      for (let f = 0; f < forks; f++) {
        const uF = forks === 1 ? 0 : (f / (forks - 1)) * 2 - 1;
        const fa = ang + uF * spread + (rnd() - 0.5) * 0.20 + spiralTwist;
        const fl = len * (0.74 + rnd() * 0.22);
        growBranch(nx, ny, fa, fl, rNext * 0.96, depth + 1, maxDepth, layer, reachLim, tipsOut);
      }
    };

    // 1. EXACTLY 12 primary ossuary trunks anchored squarely to the 12 Inner Calendar Collar sockets!
    const N_HOUSES = 12;
    const collarInner = [];
    const collarMid = [];
    const tipsMain = [];
    for (let k = 0; k < N_HOUSES; k++) {
      // Exact house meridian angle theta_k (k=0 = Zenith 12:00, k=6 = Nadir 6:00 Oculus meridian).
      const a = (k / N_HOUSES) * Math.PI * 2 - Math.PI * 0.5;
      const rIn = R_COLLAR;
      const x0 = Math.cos(a) * rIn, y0 = Math.sin(a) * rIn;

      // Trunk k=6 splits symmetrically around the Oculus sub-dial instead of smashing straight through it!
      const isOculusMeridian = k === 6;
      const rM = isOculusMeridian ? 0.295 : (0.285 + (rnd() - 0.5) * 0.036);
      const aM = a + 0.065 + (rnd() - 0.5) * 0.12;
      const x1 = Math.cos(aM) * rM, y1 = Math.sin(aM) * rM;
      const cx = Math.cos(a + 0.032) * (rIn + rM) * 0.50;
      const cy = Math.sin(a + 0.032) * (rIn + rM) * 0.50;
      collarInner.push([x0, y0, a]);
      collarMid.push([x1, y1, aM]);

      pushCurve(branches, x0, y0, cx, cy, x1, y1, 0.020, 0.013, 0.34, 0.32, 0.0, uRadOf(x1, y1), 2, rnd(), 4);
      spawnCluster(x0 + Math.cos(a) * 0.012, y0 + Math.sin(a) * 0.012, 0.010, 0.02, 0.40, 2, 1, 0.10);

      const reach = crownReach(aM);
      if (isOculusMeridian) {
        // Fork majestically LEFT & RIGHT hugging the Oculus sub-dial rim!
        growBranch(x1, y1, a - 0.55, 0.095, 0.011, 0, 3, 2, 0.50, tipsMain);
        growBranch(x1, y1, a + 0.55, 0.095, 0.011, 0, 3, 2, 0.50, tipsMain);
        // Embrace Oculus with twin continuous gilded Art-Nouveau root-arms wrapping its bezel!
        pushArcFlow(webs, OC_R + 0.005, -Math.PI * 0.5, Math.PI * 0.42, 0.0028, 0.0010, 5, 22, 0.0015, 0.0);
        pushArcFlow(webs, OC_R + 0.005, -Math.PI * 0.5, -Math.PI * 1.42, 0.0028, 0.0010, 5, 22, 0.0015, 1.2);
      } else {
        growBranch(x1, y1, aM + 0.06, 0.092 + rnd() * 0.028, 0.013, 0, 5, 2, reach, tipsMain);
        growBranch(x1, y1, aM + (rnd() - 0.5) * 0.42, 0.082 + rnd() * 0.024, 0.010, 0, 4, 1, reach * 1.03, null);
      }

      // 2. SIGNATURE UNITY: Flowing sinuous mycelial bridges curving gracefully from each house trunk
      // INTO the outer calendar rail (R_CAL_IN), gliding smoothly along the ring arcs, and wrapping lunar bezels!
      if (!isOculusMeridian) {
        const dirSign = k % 2 === 0 ? 1 : -1;
        const flankOculus = k === 5 || k === 7;
        const entryA = a + (flankOculus ? (k === 5 ? -0.14 : 0.14) : dirSign * (0.14 + rnd() * 0.10));
        const ex = Math.cos(entryA) * R_CAL_IN, ey = Math.sin(entryA) * R_CAL_IN;
        // C1-smooth tangential merge into R_CAL_IN so veins flow like liquid into the circular canal (no hairpin knees!).
        const tanDir = flankOculus ? (k === 5 ? 1 : -1) : dirSign;
        const mxC = ex + (-Math.sin(entryA) * tanDir) * -0.18;
        const myC = ey + (Math.cos(entryA) * tanDir) * -0.18;
        pushCurve(webs, x1, y1, mxC, myC, ex, ey, 0.0029, 0.0018, 0.25, 0.25, uRadOf(x1, y1), 0.87, 4, rnd(), 14);
        // Glide silkily along R_CAL_IN toward the lunar station!
        pushArcFlow(webs, R_CAL_IN + 0.002, entryA, a + dirSign * 0.36, 0.0020, 0.0008, 4, 20, 0.0020, k * 0.9);
        // Secondary sinuous tendril climbing out to embrace the lunar station bezel at (ka, R_LUNAR)!
        const lx = Math.cos(a) * R_LUNAR, ly = Math.sin(a) * R_LUNAR;
        const bx = Math.cos(a + dirSign * 0.11) * (R_CAL_IN + 0.044);
        const by = Math.sin(a + dirSign * 0.11) * (R_CAL_IN + 0.044);
        pushCurve(webs, Math.cos(a + dirSign * 0.06) * R_CAL_IN, Math.sin(a + dirSign * 0.06) * R_CAL_IN, bx, by, lx, ly, 0.0022, 0.0013, 0.24, 0.24, 0.87, 1.0, 5, rnd(), 8);
        // Wrap smoothly around the lunar station's rim!
        const mrad = k === 0 ? 0.029 : 0.023;
        const aStart = a + Math.PI * 0.5;
        let wx0 = lx + Math.cos(aStart) * mrad, wy0 = ly + Math.sin(aStart) * mrad;
        for (let s = 1; s <= 12; s++) {
          const wa = aStart + dirSign * (s / 12) * Math.PI * 1.18;
          const wx1 = lx + Math.cos(wa) * mrad, wy1 = ly + Math.sin(wa) * mrad;
          pushSeg(webs, wx0, wy0, wx1, wy1, 0.0016 * (1 - s / 15), 0.0016 * (1 - (s + 0.5) / 15), 0.24, 0.24, 1.0, 1.0, 5, k * 0.08);
          wx0 = wx1; wy0 = wy1;
        }
      } else {
        // Connect the bottom of the Oculus straight down into nadir lunar station k=6!
        pushCurve(webs, OC_X, OC_Y + OC_R, OC_X + 0.016, 0.748, OC_X, R_LUNAR - 0.022, 0.0026, 0.0018, 0.24, 0.24, 0.82, 1.0, 5, rnd(), 6);
      }
    }

    // Offset deep under-canopy slate-indigo coral stratum (18 branches emerging cleanly from R_COLLAR).
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + 0.14;
      const reach = crownReach(a) * 1.02;
      growBranch(Math.cos(a) * R_COLLAR, Math.sin(a) * R_COLLAR, a + 0.05, 0.088 + rnd() * 0.024, 0.011, 0, 3, 0, reach, null);
    }

    // 3. Gothic pointed-arch anastomosing vaults tying adjacent house trunks into cathedral tracery!
    for (let k = 0; k < N_HOUSES; k++) {
      const n = (k + 1) % N_HOUSES;
      const [mx0, my0, ma0] = collarMid[k];
      const [mx1, my1, ma1] = collarMid[n];
      const midM = ma0 + ((ma1 - ma0 + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.5;
      const apexR = 0.28 + rnd() * 0.095;
      pushCurve(branches, mx0, my0, Math.cos(midM) * apexR, Math.sin(midM) * apexR, mx1, my1, 0.0095, 0.0095, 0.35, 0.35, uRadOf(mx0, my0), uRadOf(mx1, my1), 2, rnd(), 5);
      if (k !== 5 && k !== 6) {
        const apexR2 = 0.37 + rnd() * 0.11;
        pushCurve(branches, mx0 * 1.15, my0 * 1.15, Math.cos(midM) * apexR2, Math.sin(midM) * apexR2, mx1 * 1.15, my1 * 1.15, 0.0075, 0.0075, 0.50, 0.50, 0.30, 0.30, 1, rnd(), 4);
      }
    }

    // 4. Delicate circumferential cross-webs weaving between neighboring branch tips & into the Oculus!
    for (let i = 0; i < tipsMain.length; i++) {
      const [tx, ty, , tu] = tipsMain[i];
      for (let j = i + 1; j < Math.min(tipsMain.length, i + 7); j++) {
        const [ux, uy] = tipsMain[j];
        const d = Math.hypot(ux - tx, uy - ty);
        if (d > 0.04 && d < 0.15 && rnd() < 0.34) {
          pushCurve(webs, tx, ty, (tx + ux) * 0.5 + (rnd() - 0.5) * 0.03, (ty + uy) * 0.5 + (rnd() - 0.5) * 0.03, ux, uy, 0.0013, 0.0010, 0.30, 0.30, tu, tu, 3, rnd(), 3);
        }
      }
      const dRos = Math.hypot(tx - OC_X, ty - OC_Y);
      if (ty > 0.24 && dRos < 0.38 && rnd() < 0.58) {
        const aTo = Math.atan2(ty - OC_Y, tx - OC_X);
        const rx = OC_X + Math.cos(aTo) * (OC_R + 0.004);
        const ry = OC_Y + Math.sin(aTo) * (OC_R + 0.004);
        pushCurve(webs, tx, ty, (tx + rx) * 0.5 + (rnd() - 0.5) * 0.03, (ty + ry) * 0.5, rx, ry, 0.0016, 0.0010, 0.26, 0.26, tu, 0.85, 5, rnd(), 4);
      }
    }

    // Subtle secondary silky tendrils flowing along R_CAL_OUT golden rim!
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI * 0.5 + 0.26;
      pushArcFlow(webs, R_CAL_OUT - 0.003, a - 0.20, a + 0.20, 0.0016, 0.0007, 4, 18, 0.0025, k * 1.1);
    }

    // Fix unused collarInner reference cleanly while keeping symmetric structure.
    void collarInner;

    const brCount = branches.length / 12;
    const webCount = webs.length / 12;
    const flCount = florets.length / 8;
    const spCount = spores.length / 8;

    const brBuf = stage.createStorageBuffer(branches.length * 4, new Float32Array(branches));
    const webBuf = stage.createStorageBuffer(webs.length * 4, new Float32Array(webs));
    const flBuf = stage.createStorageBuffer(florets.length * 4, new Float32Array(florets));
    const spBuf = stage.createStorageBuffer(spores.length * 4, new Float32Array(spores));

    let reefTex = null, reefView = null, reefDepthTex = null, reefDepthView = null, rw0 = 0, rh0 = 0;
    let cached = null, brBG = null, webBG = null, flBG = null, spBG = null, compBG = null;

    registry.set(9, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      postOverride: {
        selectiveBloom: true,
        bloomStrength: 0.34,
        bloomThreshold: 0.80,
        caStrength: 0.00038,
        grainStrength: 0.004,
        crtMask: 0.0,
        exposure: 1.06,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        if (!reefTex || rw0 !== rw || rh0 !== rh) {
          reefTex?.destroy();
          reefDepthTex?.destroy();
          rw0 = rw;
          rh0 = rh;
          reefTex = dev.createTexture({
            size: [rw, rh],
            format: stage.sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
            label: "s10-reef-hdr",
          });
          reefView = reefTex.createView();
          reefDepthTex = dev.createTexture({
            size: [rw, rh],
            format: "depth24plus",
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
            label: "s10-reef-depth",
          });
          reefDepthView = reefDepthTex.createView();
          compBG = null;
        }
        if (cached !== uBuf) {
          cached = uBuf;
          brBG = dev.createBindGroup({ layout: brPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: brBuf } }] });
          webBG = dev.createBindGroup({ layout: webPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: webBuf } }] });
          flBG = dev.createBindGroup({ layout: flPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: flBuf } }] });
          spBG = dev.createBindGroup({ layout: spPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: spBuf } }] });
          compBG = null;
        }
        if (!compBG) {
          compBG = dev.createBindGroup({
            layout: compPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 2, resource: stage.sampler },
              { binding: 3, resource: reefView },
            ],
          });
        }

        // Pass 1: depth-tested 3D coral-mycelium reef + translucent cobwebs & cryo-spores.
        const p1 = enc.beginRenderPass({
          colorAttachments: [{ view: reefView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
          depthStencilAttachment: { view: reefDepthView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "discard" },
        });
        p1.setPipeline(brPipe); p1.setBindGroup(0, brBG); p1.draw(6, brCount);
        p1.setPipeline(flPipe); p1.setBindGroup(0, flBG); p1.draw(6, flCount);
        p1.setPipeline(webPipe); p1.setBindGroup(0, webBG); p1.draw(6, webCount);
        p1.setPipeline(spPipe); p1.setBindGroup(0, spBG); p1.draw(6, spCount);
        p1.end();

        // Pass 2: SSAO cavity shading, volumetric cryo-mist, aperture & razor astrolabe dial.
        const p2 = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0006, b: 0.0009, a: 0 } }],
        });
        p2.setPipeline(compPipe); p2.setBindGroup(0, compBG); p2.draw(3);
        p2.end();
      },
    });
  } catch (e) { console.warn("Study 10 GPU load failed:", e); }

  // Study 11 (id=10): Obsidian Grimoire Monolith (2-pass carved SDF sigil matrix + crepuscular incense atmosphere)
  try {
    const code = await fetchWgsl("./study_11_glyph_matrix.wgsl");
    const monoPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_monolith", stdlib: true, label: "s11-monolith" });
    const atmoPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_atmosphere", stdlib: true, label: "s11-atmosphere" });
    let cachedU = null, cachedSlabView = null, monoBG = null, atmoBG = null;
    registry.set(10, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.92,
        bloomStrength: 0.29,
        caStrength: 0.0005,
        exposure: 1.0,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const slab = stage.getTempTarget("s11-slab", w, h);
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          monoBG = dev.createBindGroup({ layout: monoPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          cachedSlabView = null;
        }
        if (cachedSlabView !== slab.view) {
          cachedSlabView = slab.view;
          atmoBG = dev.createBindGroup({
            layout: atmoPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: slab.view },
              { binding: 2, resource: stage.sampler },
            ],
          });
        }
        const p1 = enc.beginRenderPass({ colorAttachments: [{ view: slab.view, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.00045, b: 0.00075, a: 0 } }] });
        p1.setPipeline(monoPipe); p1.setBindGroup(0, monoBG); p1.draw(3); p1.end();

        const p2 = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.00045, b: 0.00075, a: 0 } }] });
        p2.setPipeline(atmoPipe); p2.setBindGroup(0, atmoBG); p2.draw(3); p2.end();
      },
    });
  } catch (e) { console.warn("Study 11 GPU load failed:", e); }

  // Study 12 (id=11): Abyssal Reliquary Oculus (multi-pass gothic eclipse eye, torn membranes, 3D fluted ribs, gossamer webs, crags & embers)
  try {
    const code = await fetchWgsl("./study_12_crimson_void_eye.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_void_bg", stdlib: true, label: "s12-bg" });
    const occludeBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const memPipe = stage.createPipeline(code, { vsEntry: "vs_membrane", fsEntry: "fs_membrane", stdlib: true, blend: occludeBlend, label: "s12-mem" });
    const ribPipe = stage.createPipeline(code, { vsEntry: "vs_rib", fsEntry: "fs_rib", stdlib: true, blend: occludeBlend, label: "s12-rib" });
    const silkPipe = stage.createPipeline(code, { vsEntry: "vs_silk", fsEntry: "fs_silk", stdlib: true, blend: occludeBlend, label: "s12-silk" });
    const pupilPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_eye_pupil", stdlib: true, blend: occludeBlend, label: "s12-pupil" });
    const coronaPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_eye_corona", stdlib: true, additive: true, label: "s12-corona" });
    const cragPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_fg_crags", stdlib: true, blend: occludeBlend, label: "s12-crags" });
    const emberPipe = stage.createPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", stdlib: true, additive: true, label: "s12-ember" });

    // Deterministic seeded PRNG for cathedral buttress ribs, torn sails & taut silk webbing.
    let rs = 0x51a7c913;
    const rng = () => {
      rs = (rs + 0x6d2b79f5) | 0;
      let z = Math.imul(rs ^ (rs >>> 15), 1 | rs);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const qBez = (a, b, c, t) => {
      const iv = 1 - t;
      return [iv * iv * a[0] + 2 * iv * t * b[0] + t * t * c[0], iv * iv * a[1] + 2 * iv * t * b[1] + t * t * c[1]];
    };
    const pushSeg = (arr, p0, p1, w0, w1, t0, t1, depth, kind, seed, arm) => {
      arr.push(p0[0], p0[1], p1[0], p1[1], w0, w1, t0, t1, depth, kind, seed, arm);
    };
    const pushCurve = (arr, a, b, c, wStart, wEnd, depth, kind, seed, arm, n, taperPow = 0.72) => {
      let prev = a;
      for (let k = 1; k <= n; k++) {
        const t0 = (k - 1) / n, t1 = k / n;
        const curr = qBez(a, b, c, t1);
        const w0 = wStart + (wEnd - wStart) * Math.pow(t0, taperPow);
        const w1 = wStart + (wEnd - wStart) * Math.pow(t1, taperPow);
        pushSeg(arr, prev, curr, w0, w1, t0, t1, depth, kind, seed, arm);
        prev = curr;
      }
    };

    // 10 monumental asymmetric cathedral X-buttress arms in eye-centered aspect-corrected dp coords.
    const armTips = [
      [-0.45, -0.45], [-0.21, -0.49], [0.44, -0.47], [0.50, -0.15], [0.48, 0.09],
      [0.45, 0.44], [0.16, 0.68], [-0.11, 0.68], [-0.45, 0.41], [-0.49, 0.05],
    ];
    const arms = armTips.map((tip, i) => {
      const len = Math.hypot(tip[0], tip[1]);
      const d = [tip[0] / len, tip[1] / len];
      const p = [-d[1], d[0]];
      const major = i === 0 || i === 2 || i === 5 || i === 8 || i === 6 || i === 7;
      const r0 = major ? 0.088 : 0.098;
      const rootOff = (rng() - 0.5) * 0.024;
      const bow = (rng() - 0.5) * 0.085 + Math.sin(i * 1.7) * 0.028;
      const a = [d[0] * r0 + p[0] * rootOff, d[1] * r0 + p[1] * rootOff];
      const b = [d[0] * (len * 0.44) + p[0] * bow, d[1] * (len * 0.44) + p[1] * bow];
      return { a, b, c: tip, d, p, len, major, idx: i };
    });

    const mems = [];
    const ribs = [];
    const silks = [];

    // 1. Concave sculpted dark-obsidian torn chitin sail membranes tightly hugging the X-arms.
    for (let i = 0; i < arms.length; i++) {
      const A = arms[i], B = arms[(i + 1) % arms.length];
      const nR = 6, nT = 5;
      const reachA = 0.44 + rng() * 0.30;
      const reachB = 0.44 + rng() * 0.30;
      const depth = 0.38 + (i % 3) * 0.16;
      const seed = rng();
      const tens = 0.58 + rng() * 0.34;
      for (let ir = 0; ir < nR; ir++) {
        const u0 = ir / nR, u1 = (ir + 1) / nR;
        const a0 = qBez(A.a, A.b, A.c, u0 * reachA), a1 = qBez(A.a, A.b, A.c, u1 * reachA);
        const b0 = qBez(B.a, B.b, B.c, u0 * reachB), b1 = qBez(B.a, B.b, B.c, u1 * reachB);
        for (let it = 0; it < nT; it++) {
          const v0 = it / nT, v1 = (it + 1) / nT;
          const p00 = [a0[0] + (b0[0] - a0[0]) * v0, a0[1] + (b0[1] - a0[1]) * v0];
          const p10 = [a1[0] + (b1[0] - a1[0]) * v0, a1[1] + (b1[1] - a1[1]) * v0];
          const p01 = [a0[0] + (b0[0] - a0[0]) * v1, a0[1] + (b0[1] - a0[1]) * v1];
          const p11 = [a1[0] + (b1[0] - a1[0]) * v1, a1[1] + (b1[1] - a1[1]) * v1];
          mems.push(p00[0], p00[1], p10[0], p10[1], p01[0], p01[1], p11[0], p11[1], u0, u1, v0, v1, depth, seed, i, tens);
        }
      }
    }

    // 2. Heavy monumental X-frame obsidian cathedral buttresses, braided side-tendons, thorns & arches.
    for (let i = 0; i < arms.length; i++) {
      const A = arms[i], B = arms[(i + 1) % arms.length];
      const baseW = A.major ? 0.032 : 0.015;
      pushCurve(ribs, A.a, A.b, A.c, baseW, 0.0022, 0.96, 0.0, rng(), i, 16, 0.50);

      // Thick braided muscle-tendon bundles clinging tightly along every hero diagonal spire.
      if (A.major) {
        for (let s = -1; s <= 1; s += 2) {
          const oa = [A.a[0] + A.p[0] * (0.017 * s), A.a[1] + A.p[1] * (0.017 * s)];
          const ob = [A.b[0] + A.p[0] * (0.026 * s * (0.5 + rng() * 0.7)), A.b[1] + A.p[1] * (0.026 * s * (0.5 + rng() * 0.7))];
          const oc = [A.c[0] + A.p[0] * (0.007 * s), A.c[1] + A.p[1] * (0.007 * s)];
          pushCurve(ribs, oa, ob, oc, baseW * 0.46, 0.0012, 0.82, 0.35, rng(), i, 13, 0.58);
        }
        // Extra gnarled counter-braid strand wrapping across the shoulder.
        const wa = [A.a[0] - A.p[0] * 0.012, A.a[1] - A.p[1] * 0.012];
        const wb = [A.b[0] + A.p[0] * 0.022, A.b[1] + A.p[1] * 0.022];
        const wc = [A.c[0] - A.p[0] * 0.004, A.c[1] - A.p[1] * 0.004];
        pushCurve(ribs, wa, wb, wc, baseW * 0.30, 0.0010, 0.99, 0.25, rng(), i, 12, 0.62);
      }

      // Secondary splintered jagged bone-spurs branching sharply off each arm.
      const nSpurs = A.major ? 4 : 2;
      for (let k = 0; k < nSpurs; k++) {
        const ts = 0.20 + k * 0.17 + rng() * 0.07;
        const start = qBez(A.a, A.b, A.c, ts);
        const side = (k % 2 === 0 ? 1 : -1);
        const ang = Math.atan2(A.d[1], A.d[0]) + side * (0.28 + rng() * 0.46);
        const sl = 0.08 + rng() * 0.18;
        const end = [start[0] + Math.cos(ang) * sl, start[1] + Math.sin(ang) * sl];
        const ctrl = [(start[0] + end[0]) * 0.5 - Math.sin(ang) * side * 0.022, (start[1] + end[1]) * 0.5 + Math.cos(ang) * side * 0.022];
        pushCurve(ribs, start, ctrl, end, baseW * (0.34 - k * 0.05), 0.0008, 0.74, 0.8, rng(), i, 7, 0.64);
      }

      // Deeply concave nested gothic catenary arch vaults around the eye (concentrated near center!).
      const archTiers = [[0.20, 0.23, 0.011, 0.90], [0.42, 0.45, 0.0075, 0.76]];
      for (let tier = 0; tier < archTiers.length; tier++) {
        const [ta, tb, tw, td] = archTiers[tier];
        const pA = qBez(A.a, A.b, A.c, ta * (0.9 + rng() * 0.2));
        const pB = qBez(B.a, B.b, B.c, tb * (0.9 + rng() * 0.2));
        const pull = tier === 0 ? 0.54 : 0.38;
        const mid = [(pA[0] + pB[0]) * 0.5 * pull, (pA[1] + pB[1]) * 0.5 * pull];
        pushCurve(ribs, pA, mid, pB, tw, tw, td, 0.6, rng(), i, 10, 1.0);
        const baseIdx = ribs.length - 10 * 12;
        for (let seg = 0; seg < 10; seg++) {
          const u0 = Math.abs((seg / 10) * 2 - 1), u1 = Math.abs(((seg + 1) / 10) * 2 - 1);
          ribs[baseIdx + seg * 12 + 4] = tw * (0.36 + 0.84 * u0 * u0);
          ribs[baseIdx + seg * 12 + 5] = tw * (0.36 + 0.84 * u1 * u1);
        }
      }
    }

    // 3. Selective torn gossamer silk clusters hugging the concave arch bays (leaves dark sky voids!).
    for (let i = 0; i < arms.length; i++) {
      const A = arms[i], B = arms[(i + 1) % arms.length];
      const nWeb = 9;
      for (let w = 0; w < nWeb; w++) {
        const ta = 0.09 + rng() * 0.46;
        const tb = Math.max(0.08, Math.min(0.58, ta + (rng() - 0.5) * 0.24));
        const pA = qBez(A.a, A.b, A.c, ta);
        const pB = qBez(B.a, B.b, B.c, tb);
        const sag = 0.34 + rng() * 0.38;
        const ctrl = [(pA[0] + pB[0]) * 0.5 * sag, (pA[1] + pB[1]) * 0.5 * sag];
        const sw = 0.00068 + rng() * 0.0009;
        pushCurve(silks, pA, ctrl, pB, sw, sw * 0.85, 0.42 + rng() * 0.44, 0.5, rng(), i, 6, 1.0);
      }
      // Fine crimson vortex lashes curving straight out from the eye chamber lip.
      for (let l = 0; l < 10; l++) {
        const ang = (i / arms.length + l / (arms.length * 10)) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const rIn = 0.052 + rng() * 0.010;
        const rOut = 0.115 + rng() * 0.105;
        const spin = (rng() - 0.5) * 0.24;
        const p0 = [Math.cos(ang) * rIn, Math.sin(ang) * rIn];
        const p1 = [Math.cos(ang + spin) * ((rIn + rOut) * 0.5), Math.sin(ang + spin) * ((rIn + rOut) * 0.5)];
        const p2 = [Math.cos(ang + spin * 1.4) * rOut, Math.sin(ang + spin * 1.4) * rOut];
        pushCurve(silks, p0, p1, p2, 0.00095, 0.00038, 0.58 + rng() * 0.30, 2.0, rng(), i, 5, 0.72);
      }
      // Sparse trailing frayed cobweb strands sagging toward the crimson mist.
      if (i >= 5 && i <= 8) {
        for (let d = 0; d < 6; d++) {
          const td = 0.18 + rng() * 0.44;
          const top = qBez(A.a, A.b, A.c, td);
          const drop = 0.08 + rng() * 0.20;
          const bot = [top[0] + (rng() - 0.5) * 0.032, top[1] + drop];
          const mid = [(top[0] + bot[0]) * 0.5 + (rng() - 0.5) * 0.022, (top[1] + bot[1]) * 0.5];
          pushCurve(silks, top, mid, bot, 0.0008, 0.00028, 0.52 + rng() * 0.28, 0.8, rng(), i, 5, 0.8);
        }
      }
    }

    const memCount = mems.length / 16;
    const ribCount = ribs.length / 12;
    const silkCount = silks.length / 12;
    const memBuf = stage.createStorageBuffer(mems.length * 4, new Float32Array(mems));
    const ribBuf = stage.createStorageBuffer(ribs.length * 4, new Float32Array(ribs));
    const silkBuf = stage.createStorageBuffer(silks.length * 4, new Float32Array(silks));

    let cached = null, bgBG = null, memBG = null, ribBG = null, silkBG = null, pupilBG = null, coronaBG = null, cragBG = null, emberBG = null;
    registry.set(11, {
      gpu: [512, 762],
      gpuHi: [768, 1144],
      evalSize: [360, 536],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.72,
        bloomStrength: 0.36,
        caStrength: 0.0005,
        exposure: 1.0,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          memBG = dev.createBindGroup({ layout: memPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: memBuf } }] });
          ribBG = dev.createBindGroup({ layout: ribPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 2, resource: { buffer: ribBuf } }] });
          silkBG = dev.createBindGroup({ layout: silkPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 2, resource: { buffer: silkBuf } }] });
          pupilBG = dev.createBindGroup({ layout: pupilPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          coronaBG = dev.createBindGroup({ layout: coronaPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          cragBG = dev.createBindGroup({ layout: cragPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0006, b: 0.0011, a: 0.0 } }] });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(memPipe); p.setBindGroup(0, memBG); p.draw(6, memCount);
        p.setPipeline(ribPipe); p.setBindGroup(0, ribBG); p.draw(6, ribCount);
        p.setPipeline(silkPipe); p.setBindGroup(0, silkBG); p.draw(6, silkCount);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 150);
        p.setPipeline(pupilPipe); p.setBindGroup(0, pupilBG); p.draw(3);
        p.setPipeline(coronaPipe); p.setBindGroup(0, coronaBG); p.draw(3);
        p.setPipeline(cragPipe); p.setBindGroup(0, cragBG); p.draw(3);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 12 GPU load failed:", e); }

  // Study 13 (id=12): Relic Compass (Standalone Obsidian-Bronze Reliquary Astrolabe in void)
  try {
    const code = await fetchWgsl("./study_13_relic_compass.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label: "s13-compass" });
    let cached = null, bg = null;
    registry.set(12, {
      gpu: [720, 720],
      gpuHi: [960, 960],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.30,
        caStrength: 0.0004,
        exposure: 1.06,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0003, g: 0.0003, b: 0.0005, a: 0.0 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 13 GPU load failed:", e); }

  // Study 14 (id=13): Crimson Crest — Nocturne Reliquary Escutcheon (2-pass carved obsidian-iron shield + crepuscular aura)
  try {
    const code = await fetchWgsl("./study_14_crimson_crest.wgsl");
    const crestPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_crest", stdlib: true, label: "s14-crest" });
    const auraPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_aura", stdlib: true, label: "s14-aura" });
    let cachedU = null, cachedCrestView = null, crestBG = null, auraBG = null;
    registry.set(13, {
      gpu: [512, 718],
      gpuHi: [768, 1076],
      evalSize: [360, 504],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.90,
        bloomStrength: 0.30,
        caStrength: 0.00040,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const slab = stage.getTempTarget("s14-crest", rw, rh);
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          crestBG = dev.createBindGroup({ layout: crestPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          cachedCrestView = null;
        }
        if (cachedCrestView !== slab.view) {
          cachedCrestView = slab.view;
          auraBG = dev.createBindGroup({
            layout: auraPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: slab.view },
              { binding: 2, resource: stage.sampler },
            ],
          });
        }
        const p1 = enc.beginRenderPass({ colorAttachments: [{ view: slab.view, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0004, b: 0.0007, a: 0 } }] });
        p1.setPipeline(crestPipe); p1.setBindGroup(0, crestBG); p1.draw(3); p1.end();

        const p2 = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0004, b: 0.0007, a: 0 } }] });
        p2.setPipeline(auraPipe); p2.setBindGroup(0, auraBG); p2.draw(3); p2.end();
      },
    });
  } catch (e) { console.warn("Study 14 GPU load failed:", e); }

  // Study 15 (id=14): Obsidian Maelstrom (analytic Jacobian AA + 4x RGSS, sculpted gothic spiral, selective bloom)
  try {
    const code = await fetchWgsl("./study_15_hypnotic_spiral.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label: "s15-spiral" });
    let cached = null, bg = null;
    registry.set(14, {
      gpu: [720, 720],
      gpuHi: [1000, 1000],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.004,
        selectiveBloom: true,
        bloomThreshold: 0.92,
        bloomStrength: 0.30,
        caStrength: 0.0005,
        exposure: 1.0,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0006, a: 0 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 15 GPU load failed:", e); }

  // Study 19 (id=18): Crimson Ripple Drop (bounded raymarched liquid ruby & abyssal mirror pool, tuned optical bloom)
  try {
    const code = await fetchWgsl("./study_19_crimson_ripple_drop.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label: "s19-ripple" });
    let cached = null, bg = null;
    registry.set(18, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0022,
        selectiveBloom: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.30,
        caStrength: 0.00034,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00022, g: 0.00016, b: 0.00028, a: 0 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 19 GPU load failed:", e); }

  // Study 16 (id=15): Reliquary of the Bleeding Hour (3-pass HDR: volumetric smoke + 14,336 ruby grains + glass refraction + 3D wrought-iron SDF)
  try {
    const code = await fetchWgsl("./study_16_blood_hourglass.wgsl");
    const backPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_back", stdlib: true, label: "s16-back" });
    const grainPipe = stage.createPipeline(code, { vsEntry: "vs_grain", fsEntry: "fs_grain", stdlib: true, additive: true, label: "s16-grain" });
    const frontPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_front", stdlib: true, label: "s16-front" });
    let cachedU = null, cachedInnerView = null, backBG = null, grainBG = null, frontBG = null;
    registry.set(15, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0035,
        selectiveBloom: true,
        bloomThreshold: 0.84,
        bloomStrength: 0.36,
        caStrength: 0.00040,
        exposure: 1.06,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const inner = stage.getTempTarget("s16-inner", rw, rh);
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          backBG = dev.createBindGroup({ layout: backPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          grainBG = dev.createBindGroup({ layout: grainPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          cachedInnerView = null;
        }
        if (cachedInnerView !== inner.view) {
          cachedInnerView = inner.view;
          frontBG = dev.createBindGroup({
            layout: frontPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: inner.view },
              { binding: 2, resource: stage.sampler },
            ],
          });
        }
        const p1 = enc.beginRenderPass({
          colorAttachments: [{ view: inner.view, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0003, g: 0.0003, b: 0.0005, a: 0 } }],
        });
        p1.setPipeline(backPipe); p1.setBindGroup(0, backBG); p1.draw(3);
        p1.setPipeline(grainPipe); p1.setBindGroup(0, grainBG); p1.draw(6, 14336);
        p1.end();

        const p2 = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0003, g: 0.0003, b: 0.0005, a: 0 } }],
        });
        p2.setPipeline(frontPipe); p2.setBindGroup(0, frontBG); p2.draw(3);
        p2.end();
      },
    });
  } catch (e) { console.warn("Study 16 GPU load failed:", e); }

  // Study 17 (id=16): Astral Void Sphere (seamless gothic occult singularity: rotated starfield + ash-plum nebula + 3D basalt sphere + razor fractal lightning + curl-warped ink smoke veil + shards + sparks)
  try {
    const code = await fetchWgsl("./study_17_astral_void_sphere.wgsl");
    const occludeBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_void_bg", stdlib: true, label: "s17-bg" });
    const sphOccPipe = stage.createPipeline(code, { vsEntry: "vs_sphere_quad", fsEntry: "fs_sphere_occlude", stdlib: true, blend: occludeBlend, label: "s17-sph-occ" });
    const sphGlowPipe = stage.createPipeline(code, { vsEntry: "vs_sphere_quad", fsEntry: "fs_sphere_glow", stdlib: true, additive: true, label: "s17-sph-glow" });
    const boltBackPipe = stage.createPipeline(code, { vsEntry: "vs_bolt_back", fsEntry: "fs_bolt", stdlib: true, additive: true, label: "s17-bolt-back" });
    const boltFrontPipe = stage.createPipeline(code, { vsEntry: "vs_bolt_front", fsEntry: "fs_bolt", stdlib: true, additive: true, label: "s17-bolt-front" });
    const smokeFrontPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_smoke_front", stdlib: true, blend: occludeBlend, label: "s17-smoke-front" });
    const shardBackPipe = stage.createPipeline(code, { vsEntry: "vs_shard_back", fsEntry: "fs_shard", stdlib: true, blend: occludeBlend, label: "s17-shard-back" });
    const shardFrontPipe = stage.createPipeline(code, { vsEntry: "vs_shard_front", fsEntry: "fs_shard", stdlib: true, blend: occludeBlend, label: "s17-shard-front" });
    const sparkPipe = stage.createPipeline(code, { vsEntry: "vs_spark", fsEntry: "fs_spark", stdlib: true, additive: true, label: "s17-spark" });

    // Deterministic seeded PRNG for razor-thin fractal 3D lightning trees & shattered basalt shards.
    let rs = 0x71c9a53b;
    const rng = () => {
      rs = (rs + 0x6d2b79f5) | 0;
      let z = Math.imul(rs ^ (rs >>> 15), 1 | rs);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
    const norm3 = (v) => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const segData = [];
    const pushSeg = (p0, w0, p1, w1, lvl, seed, kind, arcT) => {
      segData.push(p0[0], p0[1], p0[2], w0, p1[0], p1[1], p1[2], w1, lvl, seed, kind, arcT);
    };

    const buildFractalArc = (ptsStart, ptsEnd, depth, jitter, onSphere, w0, w1, lvl, seed, kind, t0, t1, branchesOut) => {
      if (depth === 0) {
        pushSeg(ptsStart, w0, ptsEnd, w1, lvl, seed, kind, 0.5 * (t0 + t1));
        return;
      }
      const dx = ptsEnd[0] - ptsStart[0], dy = ptsEnd[1] - ptsStart[1], dz = ptsEnd[2] - ptsStart[2];
      const len = Math.hypot(dx, dy, dz) || 1e-4;
      let mid = [0.5 * (ptsStart[0] + ptsEnd[0]), 0.5 * (ptsStart[1] + ptsEnd[1]), 0.5 * (ptsStart[2] + ptsEnd[2])];
      let perp;
      if (onSphere) {
        perp = norm3(cross3([dx, dy, dz], norm3(mid)));
      } else {
        const cRef = Math.abs(dz / len) > 0.85 ? [1, 0, 0] : [0, 0, 1];
        perp = norm3(cross3([dx, dy, dz], cRef));
      }
      const disp = (rng() - 0.5) * 2.0 * jitter * len;
      mid = [mid[0] + perp[0] * disp, mid[1] + perp[1] * disp, mid[2] + perp[2] * disp + (onSphere ? 0.0 : (rng() - 0.5) * jitter * len * 0.35)];
      if (onSphere) {
        const mn = norm3(mid);
        const rLift = 1.006 + rng() * 0.012;
        mid = [mn[0] * rLift, mn[1] * rLift, mn[2] * rLift];
      }
      const tm = 0.5 * (t0 + t1), wm = 0.5 * (w0 + w1);
      if (branchesOut && depth >= 2 && depth <= 3 && rng() < 0.44) {
        branchesOut.push([mid, norm3([dx, dy, dz]), onSphere ? norm3(mid) : [0, 0, 1], wm * 0.65, tm, lvl + 1, rng()]);
      }
      buildFractalArc(ptsStart, mid, depth - 1, jitter * 0.90, onSphere, w0, wm, lvl, seed, kind, t0, tm, branchesOut);
      buildFractalArc(mid, ptsEnd, depth - 1, jitter * 0.90, onSphere, wm, w1, lvl, seed, kind, tm, t1, branchesOut);
    };

    const nexus3 = norm3([0.032, 0.050, 1.0]);
    const boltBranches = [];
    // 9 sharp asymmetric surface lightning arteries wrapping across the obsidian shell!
    const heroAngles = [-2.68, -2.02, -1.06, -0.52, -0.05, 0.64, 1.56, 2.34, 2.74];
    for (let i = 0; i < heroAngles.length; i++) {
      const ang = heroAngles[i] + (rng() - 0.5) * 0.14;
      const major = i === 1 || i === 2 || i === 5 || i === 7 || i === 8;
      const arcSpan = (major ? 1.24 : 0.78) + rng() * 0.48;
      const d = [Math.cos(ang), Math.sin(ang), 0.0];
      const endN = norm3([nexus3[0] * Math.cos(arcSpan) + d[0] * Math.sin(arcSpan), nexus3[1] * Math.cos(arcSpan) + d[1] * Math.sin(arcSpan), nexus3[2] * Math.cos(arcSpan)]);
      const pStart = [nexus3[0] * 1.010, nexus3[1] * 1.010, nexus3[2] * 1.010];
      const pEnd = [endN[0] * 1.006, endN[1] * 1.006, endN[2] * 1.006];
      const midA = norm3([0.54 * pStart[0] + 0.46 * pEnd[0] + (rng() - 0.5) * 0.24, 0.54 * pStart[1] + 0.46 * pEnd[1] + (rng() - 0.5) * 0.24, 0.54 * pStart[2] + 0.46 * pEnd[2]]);
      const pMid = [midA[0] * 1.010, midA[1] * 1.010, midA[2] * 1.010];
      const sd = rng();
      const baseW = major ? 0.0022 : 0.0014;
      buildFractalArc(pStart, pMid, 4, 0.34, true, baseW, baseW * 0.72, major ? 0.0 : 1.0, sd, 0.0, 0.0, 0.5, boltBranches);
      buildFractalArc(pMid, pEnd, 4, 0.38, true, baseW * 0.72, 0.0005, major ? 0.0 : 1.0, sd, 0.0, 0.5, 1.0, boltBranches);
    }
    for (let i = 0; i < 8; i++) {
      const a0 = rng() * Math.PI * 2;
      const span = 0.16 + rng() * 0.28;
      const e0 = norm3([nexus3[0] + Math.cos(a0) * span, nexus3[1] + Math.sin(a0) * span, nexus3[2]]);
      buildFractalArc([nexus3[0] * 1.016, nexus3[1] * 1.016, nexus3[2] * 1.016], [e0[0] * 1.010, e0[1] * 1.010, e0[2] * 1.010], 3, 0.42, true, 0.0017, 0.0005, 0.0, rng(), 2.0, 0.0, 0.65, null);
    }
    for (const [org, dirV, normalV, bw, bt, blvl, bsd] of boltBranches) {
      const side = rng() < 0.5 ? 1 : -1;
      const perp = norm3(cross3(dirV, normalV));
      const fLen = 0.18 + rng() * 0.34;
      const endN = norm3([org[0] + dirV[0] * fLen * 0.68 + perp[0] * side * fLen * 0.68, org[1] + dirV[1] * fLen * 0.68 + perp[1] * side * fLen * 0.68, org[2] + dirV[2] * fLen * 0.68 + perp[2] * side * fLen * 0.68]);
      buildFractalArc(org, [endN[0] * 1.006, endN[1] * 1.006, endN[2] * 1.006], 3, 0.40, true, bw, 0.0004, blvl, bsd, 0.0, bt, Math.min(1.0, bt + 0.30), null);
    }
    // 7 delicate dramatic void-escaping lightning arcs tearing off lower-left, lower-right & upper-right limbs!
    const voidBranches = [];
    const voidSpecs = [
      [2.64, 1.98, 0.0020], [0.76, 2.02, 0.0020], [-0.90, 1.54, 0.0013],
      [2.30, 1.52, 0.0012], [1.14, 1.46, 0.0011], [-2.54, 1.42, 0.0011], [0.18, 1.44, 0.0010],
    ];
    for (const [aBase, rEnd, vw] of voidSpecs) {
      const a = aBase + (rng() - 0.5) * 0.12;
      const zS = (rng() - 0.4) * 0.25;
      const p0 = [Math.cos(a) * 0.94, Math.sin(a) * 0.94, zS];
      const p1 = [Math.cos(a + (rng() - 0.5) * 0.32) * rEnd, Math.sin(a + (rng() - 0.5) * 0.32) * rEnd, zS + (rng() - 0.5) * 0.22];
      buildFractalArc(p0, p1, 4, 0.36, false, vw, 0.00045, 0.0, rng(), 1.0, 0.0, 1.0, voidBranches);
    }
    for (const [org, dirV, , bw, bt, blvl, bsd] of voidBranches) {
      const side = rng() < 0.5 ? 1 : -1;
      const perp = norm3(cross3(dirV, [0, 0, 1]));
      const fLen = 0.22 + rng() * 0.34;
      const p1 = [org[0] + dirV[0] * fLen * 0.62 + perp[0] * side * fLen * 0.72, org[1] + dirV[1] * fLen * 0.62 + perp[1] * side * fLen * 0.72, org[2] + (rng() - 0.5) * 0.12];
      buildFractalArc(org, p1, 3, 0.40, false, bw * 0.75, 0.0004, blvl, bsd, 1.0, bt, Math.min(1.0, bt + 0.30), null);
    }
    const boltCount = segData.length / 12;

    // 108 angular shattered basalt rock shards (clear hero rocks + orbiting debris ring!).
    const shardData = [];
    for (let i = 0; i < 108; i++) {
      const hero = i < 22;
      const orbitR = hero ? 0.65 + rng() * 1.18 : 1.05 + rng() * 1.12;
      const ang0 = rng() * Math.PI * 2;
      const speed = (0.04 + rng() * 0.09) * (rng() < 0.2 ? -1 : 1);
      const incl = (rng() - 0.5) * 2.6;
      const sz = hero ? 0.056 + rng() * 0.054 : 0.018 + rng() * 0.032;
      shardData.push(orbitR, ang0, speed, incl, sz, rng() * Math.PI * 2, rng(), rng() * 6.28);
    }

    const segBuf = stage.createStorageBuffer(segData.length * 4, new Float32Array(segData));
    const shardBuf = stage.createStorageBuffer(shardData.length * 4, new Float32Array(shardData));

    let cached = null;
    let bgBG = null, sphOccBG = null, sphGlowBG = null;
    let boltBackBG = null, boltFrontBG = null, smokeFrontBG = null;
    let shardBackBG = null, shardFrontBG = null, sparkBG = null;
    registry.set(16, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0038,
        selectiveBloom: true,
        bloomThreshold: 0.84,
        bloomStrength: 0.40,
        caStrength: 0.00044,
        exposure: 1.05,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          sphOccBG = dev.createBindGroup({ layout: sphOccPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          sphGlowBG = dev.createBindGroup({ layout: sphGlowPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          boltBackBG = dev.createBindGroup({ layout: boltBackPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: segBuf } }] });
          boltFrontBG = dev.createBindGroup({ layout: boltFrontPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: segBuf } }] });
          smokeFrontBG = dev.createBindGroup({ layout: smokeFrontPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          shardBackBG = dev.createBindGroup({ layout: shardBackPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 2, resource: { buffer: shardBuf } }] });
          shardFrontBG = dev.createBindGroup({ layout: shardFrontPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 2, resource: { buffer: shardBuf } }] });
          sparkBG = dev.createBindGroup({ layout: sparkPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0003, b: 0.0007, a: 0.0 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(shardBackPipe); p.setBindGroup(0, shardBackBG); p.draw(6, 108);
        p.setPipeline(boltBackPipe); p.setBindGroup(0, boltBackBG); p.draw(6, boltCount);
        p.setPipeline(sphOccPipe); p.setBindGroup(0, sphOccBG); p.draw(6);
        p.setPipeline(sphGlowPipe); p.setBindGroup(0, sphGlowBG); p.draw(6);
        p.setPipeline(boltFrontPipe); p.setBindGroup(0, boltFrontBG); p.draw(6, boltCount);
        p.setPipeline(smokeFrontPipe); p.setBindGroup(0, smokeFrontBG); p.draw(3);
        p.setPipeline(shardFrontPipe); p.setBindGroup(0, shardFrontBG); p.draw(6, 108);
        p.setPipeline(sparkPipe); p.setBindGroup(0, sparkBG); p.draw(6, 1024);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 17 GPU load failed:", e); }

  // Study 18 (id=17): Abyssal Rift — Cathedral of the Torn Sky
  // Multi-pass HDR: indigo-amethyst vortex nebula + vertical tear (alpha=0 void) + fractal cyan-silver/orchid lightning
  // + gothic cathedral ruins + backlit sweeping shadow tendrils & dead oak + drifting void motes.
  try {
    const code = await fetchWgsl("./study_18_abyssal_rift.wgsl");
    const occludeBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const skyPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_sky_rift", stdlib: true, label: "s18-sky" });
    const boltPipe = stage.createPipeline(code, { vsEntry: "vs_bolt", fsEntry: "fs_bolt", stdlib: true, additive: true, label: "s18-bolt" });
    const ruinsPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_ruins_mid", stdlib: true, blend: occludeBlend, label: "s18-ruins" });
    const tendrilPipe = stage.createPipeline(code, { vsEntry: "vs_tendril", fsEntry: "fs_tendril", stdlib: true, blend: occludeBlend, label: "s18-tendril" });
    const motePipe = stage.createPipeline(code, { vsEntry: "vs_mote", fsEntry: "fs_mote", stdlib: true, additive: true, label: "s18-mote" });

    let rs = 0x18ab7c4d;
    const rng = () => {
      rs = (rs + 0x6d2b79f5) | 0;
      let z = Math.imul(rs ^ (rs >>> 15), 1 | rs);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const boltBackData = [];
    const boltFrontData = [];
    const pushBolt = (arr, x0, y0, w0, t0, x1, y1, w1, t1, kind, seed, inten, layer) => {
      arr.push(x0, y0, w0, t0, x1, y1, w1, t1, kind, seed, inten, layer);
    };
    const buildBolt = (arr, p0, p1, depth, jitter, w0, w1, kind, seed, inten, layer, t0, t1, forks) => {
      if (depth === 0) {
        pushBolt(arr, p0[0], p0[1], w0, t0, p1[0], p1[1], w1, t1, kind, seed, inten, layer);
        return;
      }
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const len = Math.hypot(dx, dy) || 1e-4;
      const nx = -dy / len, ny = dx / len;
      const disp = (rng() - 0.5) * 2.0 * jitter * len;
      const mid = [0.5 * (p0[0] + p1[0]) + nx * disp, 0.5 * (p0[1] + p1[1]) + ny * disp];
      const tm = 0.5 * (t0 + t1), wm = 0.5 * (w0 + w1);
      if (forks && depth >= 2 && rng() < 0.52) {
        const ang = Math.atan2(dy, dx) + (rng() < 0.5 ? 1 : -1) * (0.28 + rng() * 0.48);
        const fl = len * (0.45 + rng() * 0.55);
        forks.push([mid, [mid[0] + Math.cos(ang) * fl, mid[1] + Math.sin(ang) * fl], wm * 0.62, kind, rng(), inten * 0.72, layer, tm]);
      }
      buildBolt(arr, p0, mid, depth - 1, jitter * 0.90, w0, wm, kind, seed, inten, layer, t0, tm, forks);
      buildBolt(arr, mid, p1, depth - 1, jitter * 0.90, wm, w1, kind, seed, inten, layer, tm, t1, forks);
    };

    const forksBack = [];
    // Restrained, organic lower-left cascading ghostly cyan-silver lightning veins hugging the plasma rivers.
    const llSpecs = [
      [[-0.04, 0.12], [-0.44, 0.72], 0.0026, 0.98],
      [[-0.06, 0.18], [-0.35, 0.74], 0.0020, 0.86],
      [[-0.09, 0.16], [-0.50, 0.54], 0.0016, 0.76],
    ];
    for (const [a, b, w, inten] of llSpecs) {
      buildBolt(boltBackData, a, b, 5, 0.24, w, w * 0.22, 0, rng(), inten, 0, 0, 1, forksBack);
    }
    // Upper-right surging ghostly cyan-silver sky fissures framing the sweeping dark boughs.
    const urSpecs = [
      [[0.03, -0.06], [0.42, -0.72], 0.0024, 0.92],
      [[0.06, -0.10], [0.48, -0.54], 0.0017, 0.78],
      [[0.02, -0.22], [0.28, -0.74], 0.0014, 0.70],
    ];
    for (const [a, b, w, inten] of urSpecs) {
      buildBolt(boltBackData, a, b, 5, 0.24, w, w * 0.20, 1, rng(), inten, 0, 0, 1, forksBack);
    }
    // Delicate inner-rift orchid-violet fracture arcs snapping off the torn vertical lips.
    const riftSpecs = [
      [[-0.08, -0.22], [-0.22, -0.34], 0.0014, 0.80],
      [[-0.09, -0.08], [-0.25, -0.12], 0.0012, 0.74],
      [[0.06, -0.20], [0.20, -0.30], 0.0013, 0.76],
      [[0.08, -0.04], [0.24, -0.06], 0.0012, 0.72],
      [[0.07, 0.14], [0.21, 0.24], 0.0012, 0.68],
      [[-0.05, 0.34], [-0.18, 0.48], 0.0011, 0.66],
    ];
    for (const [a, b, w, inten] of riftSpecs) {
      buildBolt(boltBackData, a, b, 4, 0.30, w, 0.00035, 2, rng(), inten, 0, 0, 1, forksBack);
    }
    for (const [a, b, w, kind, sd, inten, layer, tStart] of forksBack) {
      buildBolt(boltBackData, a, b, 3, 0.30, w, 0.00028, kind, sd, inten * 0.8, layer, tStart, Math.min(1.0, tStart + 0.34), null);
    }

    // Sparse razor-fine foreground arcs skimming over the hero diagonal.
    const forksFg = [];
    const fgSpecs = [
      [[-0.05, 0.14], [-0.36, 0.62], 0.0012, 0.92],
      [[0.05, -0.08], [0.34, -0.52], 0.0010, 0.84],
    ];
    for (const [a, b, w, inten] of fgSpecs) {
      buildBolt(boltFrontData, a, b, 4, 0.28, w, 0.00025, 3, rng(), inten, 1, 0, 1, forksFg);
    }
    for (const [a, b, w, kind, sd, inten, layer, tStart] of forksFg) {
      buildBolt(boltFrontData, a, b, 2, 0.28, w * 0.7, 0.0002, kind, sd, inten * 0.7, layer, tStart, Math.min(1.0, tStart + 0.30), null);
    }

    // Sweeping organic cubic Bezier obsidian shadow-root tendrils & gnarled ancient dead oak.
    const tendrilData = [];
    const pushTendril = (x0, y0, w0, t0, x1, y1, w1, t1, kind, seed, depth, sideHint) => {
      tendrilData.push(x0, y0, w0, t0, x1, y1, w1, t1, kind, seed, depth, sideHint);
    };
    const buildCubic = (p0, p1, p2, p3, wStart, wEnd, segs, kind, seed, depth, wiggleAmp, tFrom = 0, tTo = 1) => {
      let prev = p0;
      for (let i = 1; i <= segs; i++) {
        const u0 = (i - 1) / segs, u1 = i / segs;
        const iv = 1 - u1;
        const bx = iv * iv * iv * p0[0] + 3 * iv * iv * u1 * p1[0] + 3 * iv * u1 * u1 * p2[0] + u1 * u1 * u1 * p3[0];
        const by = iv * iv * iv * p0[1] + 3 * iv * iv * u1 * p1[1] + 3 * iv * u1 * u1 * p2[1] + u1 * u1 * u1 * p3[1];
        const env = Math.sin(u1 * Math.PI);
        const wig = (Math.sin(u1 * 9.5 + seed * 17.0) * 0.65 + Math.sin(u1 * 21.0 + seed * 9.0) * 0.35) * wiggleAmp * env;
        const cur = [bx + wig, by + wig * 0.65];
        const w0 = wStart * Math.pow(1 - u0, 1.35) + wEnd * u0;
        const w1 = wStart * Math.pow(1 - u1, 1.35) + wEnd * u1;
        pushTendril(prev[0], prev[1], w0, tFrom + (tTo - tFrom) * u0, cur[0], cur[1], w1, tFrom + (tTo - tFrom) * u1, kind, seed, depth, 0);
        prev = cur;
      }
    };
    const evalCubic = (p0, p1, p2, p3, u) => {
      const iv = 1 - u;
      return [
        iv * iv * iv * p0[0] + 3 * iv * iv * u * p1[0] + 3 * iv * u * u * p2[0] + u * u * u * p3[0],
        iv * iv * iv * p0[1] + 3 * iv * iv * u * p1[1] + 3 * iv * u * u * p2[1] + u * u * u * p3[1],
      ];
    };

    // Kind 0: Sinuous fanned obsidian shadow-root tendrils weaving & clawing across the glowing rift (no thick solid bar!).
    const heroBundles = [
      [[0.54, -0.68], [0.22, -0.34], [0.06, -0.06], [-0.52, 0.22], 0.026, 0.0020, 0.022],
      [[0.54, -0.48], [0.28, -0.18], [-0.02, 0.00], [-0.50, 0.32], 0.022, 0.0016, 0.025],
      [[0.52, -0.32], [0.18, -0.10], [-0.06, 0.06], [-0.46, 0.46], 0.017, 0.0013, 0.022],
      [[0.46, -0.16], [0.16, -0.02], [-0.08, 0.06], [-0.52, 0.14], 0.013, 0.0011, 0.020],
      [[0.02, -0.02], [-0.10, 0.12], [-0.26, 0.24], [-0.46, 0.56], 0.011, 0.0010, 0.016],
      [[-0.02, 0.04], [-0.14, 0.18], [-0.24, 0.34], [-0.38, 0.64], 0.0082, 0.0008, 0.014],
    ];
    for (const [p0, p1, p2, p3, w0, w1, wig] of heroBundles) {
      const sd = rng();
      buildCubic(p0, p1, p2, p3, w0, w1, 36, 0, sd, 1.0, wig);
      for (let k = 0; k < 2; k++) {
        const ts = 0.20 + k * 0.40 + rng() * 0.08;
        const st = evalCubic(p0, p1, p2, p3, ts);
        const dirA = Math.atan2(p3[1] - p0[1], p3[0] - p0[0]) + (k === 0 ? -0.48 : 0.44) + (rng() - 0.5) * 0.24;
        const fl = 0.12 + rng() * 0.17;
        const en = [st[0] + Math.cos(dirA) * fl, st[1] + Math.sin(dirA) * fl];
        const c1 = [st[0] + Math.cos(dirA + 0.35) * fl * 0.36, st[1] + Math.sin(dirA + 0.35) * fl * 0.36];
        const c2 = [st[0] + Math.cos(dirA - 0.38) * fl * 0.72, st[1] + Math.sin(dirA - 0.38) * fl * 0.72];
        buildCubic(st, c1, c2, en, w0 * 0.24, 0.0007, 16, 0, rng(), 0.7, 0.009, ts, 1.0);
      }
    }

    // Kind 1: Sweeping gnarled upper-right boughs anchored squarely into the hero diagonal trunks (no floating root caps!).
    const urBoughs = [
      [[0.29, -0.36], [0.31, -0.49], [0.35, -0.63], [0.38, -0.78], 0.012, 0.0018, 0.012],
      [[0.36, -0.42], [0.42, -0.52], [0.47, -0.62], [0.52, -0.76], 0.011, 0.0016, 0.012],
      [[0.40, -0.38], [0.44, -0.40], [0.48, -0.48], [0.52, -0.58], 0.009, 0.0013, 0.009],
      [[0.24, -0.30], [0.22, -0.48], [0.18, -0.62], [0.18, -0.78], 0.0072, 0.0010, 0.008],
    ];
    for (const [p0, p1, p2, p3, w0, w1, wig] of urBoughs) {
      buildCubic(p0, p1, p2, p3, w0, w1, 24, 1, rng(), 0.55, wig);
    }

    // Kind 2: Massive gnarled ancient dead gothic oak rising from lower-right corner framing the chasm.
    const oakCurves = [
      [[0.49, 0.80], [0.28, 0.66], [0.44, 0.48], [0.40, 0.34], 0.056, 0.018, 0.012],
      [[0.40, 0.34], [0.48, 0.22], [0.38, 0.12], [0.28, 0.04], 0.018, 0.0018, 0.010],
      [[0.36, 0.52], [0.25, 0.48], [0.22, 0.34], [0.15, 0.26], 0.016, 0.0016, 0.010],
      [[0.39, 0.44], [0.29, 0.34], [0.27, 0.22], [0.21, 0.12], 0.012, 0.0013, 0.009],
      [[0.43, 0.36], [0.50, 0.28], [0.46, 0.20], [0.49, 0.12], 0.011, 0.0013, 0.008],
      [[0.38, 0.68], [0.24, 0.66], [0.16, 0.72], [0.06, 0.79], 0.028, 0.0026, 0.010],
      [[0.42, 0.70], [0.32, 0.74], [0.24, 0.76], [0.16, 0.80], 0.022, 0.0022, 0.009],
      [[0.46, 0.70], [0.51, 0.74], [0.48, 0.78], [0.42, 0.80], 0.025, 0.0030, 0.007],
      [[0.26, 0.38], [0.21, 0.32], [0.15, 0.32], [0.12, 0.28], 0.0062, 0.0009, 0.006],
      [[0.32, 0.24], [0.27, 0.20], [0.23, 0.20], [0.19, 0.16], 0.0055, 0.0009, 0.006],
    ];
    for (const [p0, p1, p2, p3, w0, w1, wig] of oakCurves) {
      buildCubic(p0, p1, p2, p3, w0, w1, 22, 2, rng(), 0.35, wig);
    }

    // Kind 3: Faint gnarled foreground twigs peeking from lower-left ruins edge.
    const leftWisps = [
      [[-0.52, 0.46], [-0.38, 0.48], [-0.32, 0.56], [-0.26, 0.66], 0.0085, 0.0012, 0.007],
      [[-0.50, 0.62], [-0.36, 0.60], [-0.28, 0.66], [-0.22, 0.75], 0.0075, 0.0010, 0.006],
    ];
    for (const [p0, p1, p2, p3, w0, w1, wig] of leftWisps) {
      buildCubic(p0, p1, p2, p3, w0, w1, 16, 3, rng(), 0.45, wig);
    }

    const boltBackCount = boltBackData.length / 12;
    const boltFrontCount = boltFrontData.length / 12;
    const tendrilCount = tendrilData.length / 12;
    const boltBackBuf = stage.createStorageBuffer(boltBackData.length * 4, new Float32Array(boltBackData));
    const boltFrontBuf = stage.createStorageBuffer(boltFrontData.length * 4, new Float32Array(boltFrontData));
    const tendrilBuf = stage.createStorageBuffer(tendrilData.length * 4, new Float32Array(tendrilData));

    let cached = null;
    let skyBG = null, boltBackBG = null, ruinsBG = null, tendrilBG = null, boltFrontBG = null, moteBG = null;
    registry.set(17, {
      gpu: [512, 768],
      gpuHi: [768, 1152],
      evalSize: [384, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0038,
        selectiveBloom: true,
        bloomThreshold: 0.92,
        bloomStrength: 0.30,
        caStrength: 0.00040,
        exposure: 1.05,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          skyBG = dev.createBindGroup({ layout: skyPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          boltBackBG = dev.createBindGroup({ layout: boltPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: boltBackBuf } }] });
          ruinsBG = dev.createBindGroup({ layout: ruinsPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          tendrilBG = dev.createBindGroup({ layout: tendrilPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 2, resource: { buffer: tendrilBuf } }] });
          boltFrontBG = dev.createBindGroup({ layout: boltPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: boltFrontBuf } }] });
          moteBG = dev.createBindGroup({ layout: motePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0003, g: 0.0003, b: 0.0006, a: 0.0 } }],
        });
        p.setPipeline(skyPipe); p.setBindGroup(0, skyBG); p.draw(3);
        p.setPipeline(boltPipe); p.setBindGroup(0, boltBackBG); p.draw(6, boltBackCount);
        p.setPipeline(ruinsPipe); p.setBindGroup(0, ruinsBG); p.draw(3);
        p.setPipeline(tendrilPipe); p.setBindGroup(0, tendrilBG); p.draw(6, tendrilCount);
        p.setPipeline(boltPipe); p.setBindGroup(0, boltFrontBG); p.draw(6, boltFrontCount);
        p.setPipeline(motePipe); p.setBindGroup(0, moteBG); p.draw(6, 360);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 18 GPU load failed:", e); }

  // Study 20 (id=19): Ember Helix (4x MSAA true 3D braided double-helix + volumetric dual-temperature nebula + depth-tested embers)
  try {
    const code = await fetchWgsl("./study_20_ember_helix.wgsl");
    const bgPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", stdlib: true, depthCompare: "always", depthWrite: false, label: "s20-bg" });
    const helixPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_helix", fsEntry: "fs_tube", stdlib: true, depthCompare: "less", depthWrite: true, label: "s20-helix" });
    const rungPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_rung", fsEntry: "fs_tube", stdlib: true, depthCompare: "less", depthWrite: true, label: "s20-rung" });
    const branchPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_branch", fsEntry: "fs_tube", stdlib: true, depthCompare: "less", depthWrite: true, label: "s20-branch" });
    const featherBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };
    const foliagePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_foliage", fsEntry: "fs_foliage", stdlib: true, depthCompare: "less", depthWrite: false, blend: featherBlend, label: "s20-foliage" });
    const emberPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", stdlib: true, depthCompare: "less", depthWrite: false, additive: true, label: "s20-ember" });
    const mistPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_mist", fsEntry: "fs_mist", stdlib: true, depthCompare: "always", depthWrite: false, blend: featherBlend, label: "s20-mist" });
    let cached = null;
    let bgBG = null, helixBG = null, rungBG = null, branchBG = null, foliageBG = null, emberBG = null, mistBG = null;
    registry.set(19, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0032,
        selectiveBloom: true,
        bloomThreshold: 0.78,
        bloomStrength: 0.30,
        caStrength: 0.00038,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, _sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          helixBG = dev.createBindGroup({ layout: helixPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          rungBG = dev.createBindGroup({ layout: rungPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          branchBG = dev.createBindGroup({ layout: branchPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          foliageBG = dev.createBindGroup({ layout: foliagePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          mistBG = dev.createBindGroup({ layout: mistPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const ma = stage.getMsaaAttachments();
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: ma.colorView,
            resolveTarget: ma.resolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.0004, g: 0.0004, b: 0.0006, a: 0.0 },
          }],
          depthStencilAttachment: {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(helixPipe); p.setBindGroup(0, helixBG); p.draw(6, 2 * 4 * 96 * 16);
        p.setPipeline(rungPipe); p.setBindGroup(0, rungBG); p.draw(6, 16 * 18 * 12);
        p.setPipeline(branchPipe); p.setBindGroup(0, branchBG); p.draw(6, 26 * 20 * 10);
        p.setPipeline(foliagePipe); p.setBindGroup(0, foliageBG); p.draw(6, 800);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 308);
        p.setPipeline(mistPipe); p.setBindGroup(0, mistBG); p.draw(3);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 20 GPU load failed:", e); }

  // Study 21 (id=20): Eldritch Eye Seal (2-pass 4x MSAA depth-sculpted 3D serpentine tentacles & horns
  // weaving around an antique-gold astrolabe seal with original carved geometric sigils + optical refractive eye)
  try {
    const code = await fetchWgsl("./study_21_eldritch_eye_seal.wgsl");
    const bgPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_bg", stdlib: true, depthCompare: "always", depthWrite: false, label: "s21-bg" });
    const tubePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_tube", fsEntry: "fs_tube", stdlib: true, depthCompare: "less", depthWrite: true, label: "s21-tube" });
    const midPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_mid_seal_eye", stdlib: true, depthCompare: "always", depthWrite: false, label: "s21-mid" });
    const shadowPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_tube",
      fsEntry: "fs_tube_shadow",
      stdlib: true,
      depthCompare: "always",
      depthWrite: false,
      blend: {
        color: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s21-shadow",
    });
    const sporePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_spore", fsEntry: "fs_spore", stdlib: true, depthCompare: "always", depthWrite: false, additive: true, label: "s21-spore" });

    // Deterministic mulberry32 PRNG for reproducible occult botanical/serpentine sculptures.
    let rngState = 0x51a7210d;
    const rnd = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let z = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const backTubes = [];
    const frontTubes = [];
    const pushSeg = (arr, x0, y0, z0, r0, x1, y1, z1, r1, u0, u1, kind, seed) => {
      arr.push(x0, y0, z0, r0, x1, y1, z1, r1, u0, u1, kind, seed);
    };
    const evalCubic = (p0, p1, p2, p3, u) => {
      const iv = 1 - u;
      return [
        iv * iv * iv * p0[0] + 3 * iv * iv * u * p1[0] + 3 * iv * u * u * p2[0] + u * u * u * p3[0],
        iv * iv * iv * p0[1] + 3 * iv * iv * u * p1[1] + 3 * iv * u * u * p2[1] + u * u * u * p3[1],
        iv * iv * iv * p0[2] + 3 * iv * iv * u * p1[2] + 3 * iv * u * u * p2[2] + u * u * u * p3[2],
      ];
    };
    const addCurve = (arr, p0, p1, p2, p3, rStart, rEnd, segs, kind, seed, wigAmp = 0.008) => {
      let prev = p0;
      for (let i = 1; i <= segs; i++) {
        const u0 = (i - 1) / segs;
        const u1 = i / segs;
        const cur = evalCubic(p0, p1, p2, p3, u1);
        const env = Math.sin(u1 * Math.PI);
        const wig = (Math.sin(u1 * 9.0 + seed * 17.3) * 0.65 + Math.sin(u1 * 18.0 + seed * 9.1) * 0.35) * wigAmp * env;
        const nx = cur[0] + wig;
        const ny = cur[1] + wig * 0.4;
        const nz = cur[2];
        const r0 = rStart * Math.pow(1 - u0, 1.15) + rEnd * u0;
        const r1 = rStart * Math.pow(1 - u1, 1.15) + rEnd * u1;
        pushSeg(arr, prev[0], prev[1], prev[2], r0, nx, ny, nz, r1, u0, u1, kind, seed);
        prev = [nx, ny, nz];
      }
    };

    const cy = 0.112;
    // BACK HORNS (heavy sculptural inward-curling ram/serpent horns framing the crown like a gothic arch!)
    const backHorns = [
      // Left sweeping main crown horn curving boldly inward over the upper rim
      [[-0.14, cy + 0.16, 0.72], [-0.30, cy + 0.28, 0.68], [-0.34, cy + 0.45, 0.62], [-0.15, cy + 0.51, 0.58], 0.036, 0.004, 34, 1.0, 0.008],
      // Right sweeping main crown horn curving boldly inward over the upper rim
      [[0.14, cy + 0.16, 0.72], [0.30, cy + 0.27, 0.68], [0.35, cy + 0.44, 0.62], [0.16, cy + 0.51, 0.56], 0.035, 0.004, 34, 1.0, 0.008],
      // Outer curled ram-spur horns hugging closer to the upper-left & upper-right ring shoulders
      [[-0.19, cy + 0.12, 0.78], [-0.39, cy + 0.19, 0.76], [-0.43, cy + 0.35, 0.74], [-0.29, cy + 0.42, 0.72], 0.022, 0.003, 28, 1.0, 0.006],
      [[0.19, cy + 0.12, 0.78], [0.39, cy + 0.19, 0.76], [0.44, cy + 0.35, 0.74], [0.30, cy + 0.42, 0.72], 0.022, 0.003, 28, 1.0, 0.006],
      // Tight central crest thorns cradling the top apex
      [[-0.08, cy + 0.20, 0.80], [-0.14, cy + 0.32, 0.78], [-0.07, cy + 0.40, 0.76], [-0.03, cy + 0.44, 0.75], 0.020, 0.003, 22, 1.0, 0.004],
      [[0.08, cy + 0.20, 0.80], [0.14, cy + 0.32, 0.78], [0.07, cy + 0.40, 0.76], [0.03, cy + 0.44, 0.75], 0.020, 0.003, 22, 1.0, 0.004],
    ];
    for (const [p0, p1, p2, p3, r0, r1, segs, k, w] of backHorns) {
      addCurve(backTubes, p0, p1, p2, p3, r0, r1, segs, k, rnd(), w);
    }

    // BACK FLANKING & TIGHTLY COILED UNDER-EYE SERPENTINE MASS (organic spirals breaking the ring!)
    const backCoils = [
      // Tightly curled lateral octopus/serpent coils looping OUTSIDE the left rim
      [[-0.17, cy + 0.05, 0.72], [-0.36, cy + 0.12, 0.68], [-0.47, cy - 0.02, 0.64], [-0.40, cy - 0.13, 0.60], 0.028, 0.004, 30, 0.0, 0.011],
      [[-0.19, cy - 0.03, 0.74], [-0.42, cy - 0.05, 0.70], [-0.48, cy - 0.24, 0.64], [-0.32, cy - 0.29, 0.60], 0.030, 0.004, 30, 0.0, 0.012],
      [[-0.15, cy - 0.09, 0.78], [-0.34, cy - 0.18, 0.74], [-0.43, cy - 0.38, 0.68], [-0.26, cy - 0.38, 0.62], 0.024, 0.003, 28, 0.0, 0.010],
      // Left curling lower whip returning inward like a spiral tail
      [[-0.29, cy - 0.23, 0.70], [-0.46, cy - 0.28, 0.66], [-0.44, cy - 0.42, 0.62], [-0.31, cy - 0.34, 0.58], 0.017, 0.0025, 24, 0.0, 0.006],
      // Right lateral tightly curled coils looping OUTSIDE the right rim
      [[0.17, cy + 0.06, 0.72], [0.37, cy + 0.13, 0.68], [0.48, cy - 0.03, 0.64], [0.41, cy - 0.14, 0.60], 0.028, 0.004, 30, 0.0, 0.011],
      [[0.19, cy - 0.02, 0.74], [0.43, cy - 0.06, 0.70], [0.49, cy - 0.25, 0.64], [0.33, cy - 0.30, 0.60], 0.030, 0.004, 30, 0.0, 0.012],
      [[0.15, cy - 0.09, 0.78], [0.35, cy - 0.18, 0.74], [0.44, cy - 0.37, 0.68], [0.27, cy - 0.37, 0.62], 0.024, 0.003, 28, 0.0, 0.010],
      [[0.29, cy - 0.22, 0.70], [0.47, cy - 0.27, 0.66], [0.45, cy - 0.42, 0.62], [0.32, cy - 0.34, 0.58], 0.017, 0.0025, 24, 0.0, 0.006],
      // Deep coiled under-eye shadow bed giving dense sculptural volume behind front weaves
      [[-0.14, cy - 0.09, 0.84], [-0.28, cy - 0.18, 0.80], [-0.14, cy - 0.34, 0.76], [-0.27, cy - 0.40, 0.74], 0.028, 0.004, 26, 0.0, 0.009],
      [[-0.06, cy - 0.10, 0.86], [-0.18, cy - 0.22, 0.82], [0.02, cy - 0.36, 0.78], [-0.12, cy - 0.44, 0.76], 0.027, 0.004, 26, 0.0, 0.008],
      [[0.04, cy - 0.10, 0.86], [0.16, cy - 0.22, 0.82], [-0.02, cy - 0.36, 0.78], [0.11, cy - 0.44, 0.76], 0.027, 0.004, 26, 0.0, 0.008],
      [[0.14, cy - 0.09, 0.84], [0.28, cy - 0.18, 0.80], [0.14, cy - 0.34, 0.76], [0.27, cy - 0.40, 0.74], 0.028, 0.004, 26, 0.0, 0.009],
      // Upper-side curling tendril hooks breaking the top-left & top-right ring edges
      [[-0.20, cy + 0.11, 0.76], [-0.39, cy + 0.22, 0.72], [-0.46, cy + 0.09, 0.68], [-0.38, cy + 0.02, 0.66], 0.017, 0.0025, 24, 0.0, 0.007],
      [[0.20, cy + 0.11, 0.76], [0.39, cy + 0.21, 0.72], [0.46, cy + 0.08, 0.68], [0.38, cy + 0.01, 0.66], 0.017, 0.0025, 24, 0.0, 0.007],
      // Small inner curved crown tendrils framing brow shoulders
      [[-0.17, cy + 0.14, 0.82], [-0.26, cy + 0.26, 0.80], [-0.23, cy + 0.36, 0.78], [-0.15, cy + 0.34, 0.76], 0.013, 0.002, 18, 0.0, 0.004],
      [[0.17, cy + 0.14, 0.82], [0.26, cy + 0.26, 0.80], [0.23, cy + 0.36, 0.78], [0.15, cy + 0.34, 0.76], 0.013, 0.002, 18, 0.0, 0.004],
    ];
    for (const [p0, p1, p2, p3, r0, r1, segs, k, w] of backCoils) {
      addCurve(backTubes, p0, p1, p2, p3, r0, r1, segs, k, rnd(), w);
    }

    // FRONT SINUOUS INTERWOVEN COILS (dramatic S-curves & curling spirals crossing over the gold bezel!)
    const frontCoils = [
      // Left sweeping S-coil cradling the cheek and hooking inward under the seal
      [[-0.18, cy - 0.07, 0.36], [-0.34, cy - 0.14, 0.28], [-0.36, cy - 0.32, 0.22], [-0.20, cy - 0.38, 0.24], 0.024, 0.0035, 30, 0.0, 0.010],
      // Left inner twisted braid weaving right under center-left eye
      [[-0.10, cy - 0.09, 0.28], [-0.23, cy - 0.22, 0.18], [-0.08, cy - 0.34, 0.16], [-0.17, cy - 0.43, 0.22], 0.026, 0.0035, 30, 0.0, 0.009],
      // Central knotted serpent tail diving smoothly through the lower sigil arc
      [[-0.02, cy - 0.10, 0.24], [-0.09, cy - 0.23, 0.14], [0.06, cy - 0.36, 0.12], [-0.03, cy - 0.46, 0.20], 0.026, 0.003, 32, 0.0, 0.008],
      // Right inner twisted braid crossing opposite the center coil
      [[0.07, cy - 0.10, 0.26], [0.21, cy - 0.20, 0.16], [0.06, cy - 0.35, 0.18], [0.16, cy - 0.44, 0.22], 0.026, 0.0035, 30, 0.0, 0.009],
      // Right sweeping S-coil hooking back toward lower center
      [[0.17, cy - 0.08, 0.34], [0.33, cy - 0.15, 0.26], [0.35, cy - 0.31, 0.22], [0.20, cy - 0.38, 0.24], 0.024, 0.0035, 30, 0.0, 0.010],
      // Delicate lateral side whips hooking sharply OVER the left & right ring edges
      [[-0.21, cy - 0.01, 0.38], [-0.38, cy - 0.06, 0.22], [-0.43, cy - 0.19, 0.20], [-0.32, cy - 0.24, 0.26], 0.015, 0.002, 24, 0.0, 0.006],
      [[0.21, cy - 0.01, 0.38], [0.38, cy - 0.05, 0.22], [0.43, cy - 0.18, 0.20], [0.32, cy - 0.23, 0.26], 0.015, 0.002, 24, 0.0, 0.006],
      // Secondary tight curly tendrils tucked beneath the lower cheek folds
      [[-0.14, cy - 0.11, 0.32], [-0.26, cy - 0.25, 0.24], [-0.22, cy - 0.36, 0.28], [-0.14, cy - 0.32, 0.30], 0.014, 0.002, 22, 0.0, 0.005],
      [[0.14, cy - 0.11, 0.32], [0.26, cy - 0.25, 0.24], [0.22, cy - 0.36, 0.28], [0.14, cy - 0.32, 0.30], 0.014, 0.002, 22, 0.0, 0.005],
      // Fine delicate foreground brow thorns overlapping the inner upper seal rim
      [[-0.11, cy + 0.21, 0.42], [-0.20, cy + 0.31, 0.30], [-0.20, cy + 0.40, 0.26], [-0.14, cy + 0.43, 0.30], 0.013, 0.002, 20, 1.0, 0.004],
      [[0.11, cy + 0.21, 0.42], [0.20, cy + 0.31, 0.30], [0.20, cy + 0.40, 0.26], [0.14, cy + 0.43, 0.30], 0.013, 0.002, 20, 1.0, 0.004],
    ];
    for (const [p0, p1, p2, p3, r0, r1, segs, k, w] of frontCoils) {
      addCurve(frontTubes, p0, p1, p2, p3, r0, r1, segs, k, rnd(), w);
    }

    const backCount = backTubes.length / 12;
    const frontCount = frontTubes.length / 12;
    const backBuf = stage.createStorageBuffer(backTubes.length * 4, new Float32Array(backTubes));
    const frontBuf = stage.createStorageBuffer(frontTubes.length * 4, new Float32Array(frontTubes));

    let backTex = null, backView = null;
    let backMsaaTex = null, backMsaaView = null;
    let backDepthTex = null, backDepthView = null;
    let bw = 0, bh = 0;
    let cached = null;
    let bgBG = null, backTubeBG = null, midBG = null, frontTubeBG = null, shadowBG = null, sporeBG = null;

    registry.set(20, {
      gpu: [512, 768],
      gpuHi: [768, 1152],
      evalSize: [384, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0032,
        selectiveBloom: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.28,
        caStrength: 0.00034,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, _sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        if (!backTex || bw !== rw || bh !== rh) {
          backTex?.destroy();
          backMsaaTex?.destroy();
          backDepthTex?.destroy();
          bw = rw;
          bh = rh;
          backTex = dev.createTexture({
            size: [bw, bh],
            format: stage.sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
            label: "s21-back-hdr",
          });
          backView = backTex.createView();
          backMsaaTex = dev.createTexture({
            size: [bw, bh],
            sampleCount: 4,
            format: stage.sceneFormat,
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
            label: "s21-back-msaa",
          });
          backMsaaView = backMsaaTex.createView();
          backDepthTex = dev.createTexture({
            size: [bw, bh],
            sampleCount: 4,
            format: "depth24plus",
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
            label: "s21-back-depth",
          });
          backDepthView = backDepthTex.createView();
          midBG = null;
        }
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          backTubeBG = dev.createBindGroup({ layout: tubePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: backBuf } }] });
          shadowBG = dev.createBindGroup({ layout: shadowPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: frontBuf } }] });
          frontTubeBG = dev.createBindGroup({ layout: tubePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: frontBuf } }] });
          sporeBG = dev.createBindGroup({ layout: sporePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          midBG = null;
        }
        if (!midBG) {
          midBG = dev.createBindGroup({
            layout: midPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: backView },
            ],
          });
        }

        // Pass 1: Obsidian void + vertical occult streaks + back depth-sorted horns & tentacles (4x MSAA).
        const p1 = enc.beginRenderPass({
          colorAttachments: [{
            view: backMsaaView,
            resolveTarget: backView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.0002, g: 0.0003, b: 0.0002, a: 0.0 },
          }],
          depthStencilAttachment: {
            view: backDepthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p1.setPipeline(bgPipe); p1.setBindGroup(0, bgBG); p1.draw(3);
        p1.setPipeline(tubePipe); p1.setBindGroup(0, backTubeBG); p1.draw(6, backCount);
        p1.end();

        // Pass 2: Composite astrolabe seal + armored brow + optical eye, soft contact shadows, front overlapping tentacles & dust spores.
        const ma = stage.getMsaaAttachments();
        const p2 = enc.beginRenderPass({
          colorAttachments: [{
            view: ma.colorView,
            resolveTarget: ma.resolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.0002, g: 0.0003, b: 0.0002, a: 0.0 },
          }],
          depthStencilAttachment: {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p2.setPipeline(midPipe); p2.setBindGroup(0, midBG); p2.draw(3);
        p2.setPipeline(shadowPipe); p2.setBindGroup(0, shadowBG); p2.draw(6, frontCount);
        p2.setPipeline(tubePipe); p2.setBindGroup(0, frontTubeBG); p2.draw(6, frontCount);
        p2.setPipeline(sporePipe); p2.setBindGroup(0, sporeBG); p2.draw(6, 220);
        p2.end();
      },
    });
  } catch (e) { console.warn("Study 21 GPU load failed:", e); }

  // Study 22 (id=21): Many Eyes Tapestry (multi-layer instanced refractive eyes,
  // calligraphic indigo-violet/plum-magenta ribbons, feathered lashes & drifting veil mist).
  try {
    const code = await fetchWgsl("./study_22_many_eyes_tapestry.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_bg", stdlib: true, label: "s22-bg" });
    const mistPipe = stage.createPipeline(code, {
      vsEntry: "vs_quad",
      fsEntry: "fs_mist",
      stdlib: true,
      label: "s22-mist",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
    });
    const eyeBodyPipe = stage.createPipeline(code, {
      vsEntry: "vs_eye",
      fsEntry: "fs_eye_body",
      stdlib: true,
      label: "s22-eye-body",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
    });
    const eyeGlowPipe = stage.createPipeline(code, {
      vsEntry: "vs_eye",
      fsEntry: "fs_eye_glow",
      stdlib: true,
      additive: true,
      label: "s22-eye-glow",
    });
    const wispPipe = stage.createPipeline(code, {
      vsEntry: "vs_wisp",
      fsEntry: "fs_wisp",
      stdlib: true,
      additive: true,
      label: "s22-wisp",
    });
    const veilOverPipe = stage.createPipeline(code, {
      vsEntry: "vs_quad",
      fsEntry: "fs_veil_over",
      stdlib: true,
      label: "s22-veil-over",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
    });

    // EyeInst packing: [cx_uv, cy_uv, scale_w, angle_rad, open_base, aspect_y, iris_ratio, layer, seed, tilt_bias, hue_shift, blink_phase]
    // Sorted back-to-front: deep ghostly watchers tucked in dark valleys (Pass 2), then midground + foreground heroes (Pass 4).
    const DEEP_EYES = [
      [0.24, 0.10, 0.115,  0.38, 0.88, 0.44, 0.43, 0.0,  2.4,  0.14, -0.55, 0.22],
      [0.74, 0.13, 0.112, -0.35, 0.84, 0.46, 0.42, 0.0,  5.1, -0.16, -0.40, 0.68],
      [0.20, 0.42, 0.125,  0.30, 0.90, 0.44, 0.44, 0.0,  8.7,  0.18, -0.30, 0.41],
      [0.44, 0.36, 0.095, -0.52, 0.78, 0.46, 0.42, 0.0, 12.2, -0.12, -0.70, 0.86],
      [0.74, 0.49, 0.108,  0.26, 0.85, 0.44, 0.43, 0.0, 16.5,  0.15, -0.45, 0.12],
      [0.21, 0.62, 0.118, -0.28, 0.82, 0.45, 0.43, 0.0, 21.8, -0.18, -0.60, 0.57],
      [0.60, 0.64, 0.115,  0.44, 0.86, 0.44, 0.44, 0.0, 26.3,  0.12, -0.25, 0.76],
      [0.22, 0.84, 0.108,  0.18, 0.84, 0.45, 0.43, 0.0, 31.4,  0.16, -0.50, 0.34],
      [0.56, 0.86, 0.112, -0.24, 0.80, 0.46, 0.42, 0.0, 36.9, -0.14, -0.35, 0.91],
    ];
    // Hand-composed vertical 9:16 tapestry preserving deep breathable obsidian negative space & cropped borders!
    // Blink phases staggered so ALL eyes read wide & hypnotic at t=0.0, while secondary watchers ripple
    // gracefully into mid-blink near t=0.4..1.7s (including crisp live blink right at t=1.0s!).
    const HERO_EYES = [
      // Midground tucked & secondary watchers
      [0.68, 0.32, 0.112,  0.96, 0.96, 0.47, 0.45, 0.5, 42.3,  0.16,  0.18, 0.14],
      [0.74, 0.71, 0.112,  0.24, 0.96, 0.47, 0.45, 0.5, 47.6,  0.14, -0.18, 0.03],
      [0.58, 0.48, 0.168,  0.20, 0.98, 0.47, 0.46, 0.6, 51.2,  0.18,  0.25, -1.0],
      [0.86, 0.61, 0.175,  0.18, 0.95, 0.46, 0.45, 0.55,55.9, -0.15, -0.22, 0.79],
      [0.01, 0.85, 0.155, -0.30, 0.94, 0.46, 0.45, 0.55,60.4,  0.18,  0.32, 0.69],
      [0.99, 0.06, 0.148,  0.14, 0.92, 0.46, 0.44, 0.5, 64.1, -0.14, -0.28, -1.0],
      [0.01, 0.18, 0.145,  0.08, 0.96, 0.46, 0.45, 0.5, 68.7,  0.12,  0.10, 0.27],
      // Cropped frame-edge & commanding foreground hero eyes
      [0.03, 0.01, 0.205, -0.52, 1.00, 0.45, 0.46, 0.85,73.5,  0.20, -0.12, -1.0],
      [0.50, 0.075,0.218, -0.56, 1.00, 0.46, 0.46, 0.95,78.2,  0.18,  0.38, -1.0],
      [0.89, 0.21, 0.226,  0.28, 0.98, 0.45, 0.45, 0.90,82.6, -0.20, -0.16, -1.0],
      [0.33, 0.255,0.270,  0.55, 1.02, 0.46, 0.46, 1.00,88.9,  0.22,  0.48, -1.0],
      [0.02, 0.49, 0.252,  0.16, 1.00, 0.46, 0.46, 0.95,93.4,  0.18,  0.28, -1.0],
      [0.93, 0.42, 0.224,  0.42, 0.98, 0.45, 0.45, 0.92,97.1, -0.16, -0.24, -1.0],
      [0.42, 0.71, 0.264,  0.68, 1.02, 0.46, 0.46, 1.00,103.5, 0.24,  0.52, -1.0],
      [0.86, 0.84, 0.236,  0.10, 0.98, 0.45, 0.45, 0.95,108.8,-0.18,  0.08, -1.0],
      [0.49, 0.98, 0.225,  0.14, 0.98, 0.45, 0.46, 0.90,114.2, 0.16,  0.22, -1.0],
    ];

    const deepData = new Float32Array(DEEP_EYES.flat());
    const heroData = new Float32Array(HERO_EYES.flat());
    const deepBuf = stage.createStorageBuffer(deepData.byteLength, deepData);
    const heroBuf = stage.createStorageBuffer(heroData.byteLength, heroData);

    let cached = null;
    let bgBG = null, mistBG = null, wispBG = null, veilOverBG = null;
    let deepBodyBG = null, deepGlowBG = null;
    let heroBodyBG = null, heroGlowBG = null;

    registry.set(21, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0024,
        selectiveBloom: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.26,
        caStrength: 0.00052,
        exposure: 0.98,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          mistBG = dev.createBindGroup({ layout: mistPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          wispBG = dev.createBindGroup({ layout: wispPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          veilOverBG = dev.createBindGroup({ layout: veilOverPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          deepBodyBG = dev.createBindGroup({ layout: eyeBodyPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: deepBuf } }] });
          deepGlowBG = dev.createBindGroup({ layout: eyeGlowPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: deepBuf } }] });
          heroBodyBG = dev.createBindGroup({ layout: eyeBodyPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: heroBuf } }] });
          heroGlowBG = dev.createBindGroup({ layout: eyeGlowPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }, { binding: 1, resource: { buffer: heroBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.00025, g: 0.0002, b: 0.0008, a: 0.0 },
          }],
        });
        // Pass 1: Abyssal silk veil & connective folds
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        // Pass 2: Deep ghostly watchers (dimmer, indigo-veiled)
        p.setPipeline(eyeBodyPipe); p.setBindGroup(0, deepBodyBG); p.draw(6, DEEP_EYES.length);
        p.setPipeline(eyeGlowPipe); p.setBindGroup(0, deepGlowBG); p.draw(6, DEEP_EYES.length);
        // Pass 3: Drifting volumetric veil mist sandwiched between depth layers
        p.setPipeline(mistPipe); p.setBindGroup(0, mistBG); p.draw(3);
        // Pass 4: Midground tucked eyes + commanding foreground hero eyes
        p.setPipeline(eyeBodyPipe); p.setBindGroup(0, heroBodyBG); p.draw(6, HERO_EYES.length);
        p.setPipeline(eyeGlowPipe); p.setBindGroup(0, heroGlowBG); p.draw(6, HERO_EYES.length);
        // Pass 5: Gossamer foreground violet-silver motes & drifting wisps
        p.setPipeline(wispPipe); p.setBindGroup(0, wispBG); p.draw(6, 150);
        // Pass 6: Foreground smoky indigo-violet veil tendrils wrapping outer corners into shadow
        p.setPipeline(veilOverPipe); p.setBindGroup(0, veilOverBG); p.draw(3);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 22 GPU load failed:", e); }

  // Study 23 (id=22): Radiant Fissure — Arterial Fiber Vortex, Carved Obsidian Rift,
  // Topographic Contour Reaching Hands & Refractive Crimson Ocular Core
  try {
    const code = await fetchWgsl("./study_23_radiant_fissure.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_fibers_bg", label: "s23-bg" });
    const fiberPipe = stage.createPipeline(code, {
      vsEntry: "vs_fiber",
      fsEntry: "fs_fiber",
      label: "s23-fiber",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
    });
    const centerPipe = stage.createPipeline(code, {
      vsEntry: "vs_quad",
      fsEntry: "fs_center",
      label: "s23-center",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
    });
    const emberPipe = stage.createPipeline(code, {
      vsEntry: "vs_ember",
      fsEntry: "fs_ember",
      additive: true,
      label: "s23-ember",
    });

    let cached = null;
    let bgBG = null, fiberBG = null, centerBG = null, emberBG = null;
    registry.set(22, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0024,
        selectiveBloom: true,
        bloomThreshold: 0.94,
        bloomStrength: 0.20,
        caStrength: 0.00032,
        exposure: 0.98,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          fiberBG = dev.createBindGroup({ layout: fiberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          centerBG = dev.createBindGroup({ layout: centerPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.0002, g: 0.0001, b: 0.00015, a: 0.0 },
          }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(fiberPipe); p.setBindGroup(0, fiberBG); p.draw(6, 10800);
        p.setPipeline(centerPipe); p.setBindGroup(0, centerBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 220);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 23 GPU load failed:", e); }

  // Study 24 (id=23): Vortex Wave Mesh — 3D Gerstner polar spiral-wave surface
  // with whisper-thin geodesic filaments & back-to-front sorted optical-bokeh beads.
  try {
    const code = await fetchWgsl("./study_24_vortex_wave_mesh.wgsl");
    const premultBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const wirePipe = stage.createPipeline(code, {
      vsEntry: "vs_wire",
      fsEntry: "fs_wire",
      label: "s24-wire",
      blend: premultBlend,
    });
    const dotPipe = stage.createPipeline(code, {
      vsEntry: "vs_dot",
      fsEntry: "fs_dot",
      label: "s24-dots",
      blend: premultBlend,
    });

    // Deterministic quasi-hexagonal concentric polar lattice (zero radial spokes, zero Moire).
    let rngState = 0x24a7b913;
    const rnd = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let z = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const beadList = [];
    const nRings = 38;
    const rMin = 0.028;
    const rMax = 1.14;
    const drArc = 0.032;
    beadList.push([0.008, 0.0, 0.0, rnd()]);
    for (let j = 0; j < nRings; j++) {
      const rn = j / (nRings - 1);
      const r0 = rMin + (rMax - rMin) * rn;
      const nDots = Math.max(8, Math.round((Math.PI * 2 * r0) / drArc));
      const stagger = (j & 1) ? 0.5 : 0.0;
      for (let i = 0; i < nDots; i++) {
        const theta0 = ((i + stagger) / nDots) * Math.PI * 2;
        beadList.push([r0, theta0, rn, rnd()]);
      }
    }
    // Sort back-to-front by canonical Z (+Z far -> -Z near) for exact translucent bokeh overlap.
    beadList.sort((a, b) => (b[0] * Math.sin(b[1])) - (a[0] * Math.sin(a[1])));
    const beadData = new Float32Array(beadList.length * 4);
    for (let i = 0; i < beadList.length; i++) {
      const b = beadList[i];
      beadData[i * 4 + 0] = b[0];
      beadData[i * 4 + 1] = b[1];
      beadData[i * 4 + 2] = b[2];
      beadData[i * 4 + 3] = b[3];
    }
    const beadBuf = stage.createStorageBuffer(beadData.byteLength, beadData);
    const beadCount = beadList.length;
    const wireCount = 14 * 96 + 10 * 36;

    let cached = null;
    let wireBG = null;
    let dotBG = null;
    registry.set(23, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0020,
        selectiveBloom: true,
        bloomThreshold: 0.92,
        bloomStrength: 0.24,
        caStrength: 0.00028,
        exposure: 1.0,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          wireBG = dev.createBindGroup({
            layout: wirePipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          dotBG = dev.createBindGroup({
            layout: dotPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: beadBuf } },
            ],
          });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.0002, g: 0.0002, b: 0.0003, a: 0.0 },
          }],
        });
        p.setPipeline(wirePipe);
        p.setBindGroup(0, wireBG);
        p.draw(6, wireCount);
        p.setPipeline(dotPipe);
        p.setBindGroup(0, dotBG);
        p.draw(6, beadCount);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 24 GPU load failed:", e); }

  // Study 25 (id=24): Blood Moon Pillar (abyssal solar eclipse, backlit storm cathedral,
  // vertical bleeding light pillar with diffraction beads, band-limited blood sea & drifting embers)
  try {
    const code = await fetchWgsl("./study_25_blood_moon_pillar.wgsl");
    const scenePipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_scene", stdlib: true, label: "s25-scene" });
    const motePipe = stage.createPipeline(code, { vsEntry: "vs_mote", fsEntry: "fs_mote", stdlib: true, additive: true, label: "s25-mote" });
    let cached = null, sceneBG = null, moteBG = null;
    registry.set(24, {
      gpu: [512, 768],
      gpuHi: [768, 1152],
      evalSize: [384, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0028,
        selectiveBloom: true,
        bloomThreshold: 1.15,
        bloomStrength: 0.22,
        caStrength: 0.00026,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          sceneBG = dev.createBindGroup({ layout: scenePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          moteBG = dev.createBindGroup({ layout: motePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.00025, g: 0.0, b: 0.0, a: 0.0 },
          }],
        });
        p.setPipeline(scenePipe); p.setBindGroup(0, sceneBG); p.draw(3);
        p.setPipeline(motePipe); p.setBindGroup(0, moteBG); p.draw(6, 260);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 25 GPU load failed:", e); }

  // Study 26 (id=25): Crimson Storm Vortex (two lit cloud volumes: a spiral storm over a cumulus sea)
  try {
    const [cloud, bake, study] = await Promise.all(["../components/cloud-volume.wgsl", "../components/cloud-bake.wgsl", "./study_26_crimson_storm_vortex.wgsl"].map(fetchWgsl));
    const code = cloud + study;
    const side = 128, levels = 8;
    const noise = dev.createTexture({ dimension: "3d", size: [side, side, side], format: "rgba8unorm", mipLevelCount: levels, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const tile = dev.createSampler({ addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    const bakeModule = dev.createShaderModule({ code: cloud + bake });
    const bakeEnc = dev.createCommandEncoder();
    const [first, rest] = await Promise.all(["bm_cv_bake", "bm_cv_mip"].map((entryPoint) => dev.createComputePipelineAsync({ layout: "auto", compute: { module: bakeModule, entryPoint } })));
    for (let l = 0; l < levels; l++) {
      const pipe = l ? rest : first;
      const entries = [{ binding: 0, resource: noise.createView({ baseMipLevel: l, mipLevelCount: 1 }) }];
      if (l) entries.push({ binding: 1, resource: noise.createView({ baseMipLevel: l - 1, mipLevelCount: 1 }) });
      const p = bakeEnc.beginComputePass();
      p.setPipeline(pipe); p.setBindGroup(0, dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries }));
      p.dispatchWorkgroups(...Array(3).fill(Math.ceil((side >> l) / 4)));
      p.end();
    }
    dev.queue.submit([bakeEnc.finish()]);
    const scenePipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_scene", label: "s26-scene" });
    let cached = null, sceneBG = null;
    registry.set(25, {
      gpu: [512, 768],
      gpuHi: [768, 1152],
      evalSize: [384, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0036,
        selectiveBloom: true,
        bloomThreshold: 0.72,
        bloomStrength: 0.24,
        caStrength: 0.00035,
        exposure: 1.00,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          sceneBG = dev.createBindGroup({
            layout: scenePipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: noise.createView() },
              { binding: 2, resource: tile },
            ],
          });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store" }] });
        p.setPipeline(scenePipe); p.setBindGroup(0, sceneBG); p.draw(3);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 26 GPU load failed:", e); }

  // Study 27 (id=26): Amethyst Root Portal — 4x MSAA SDF sculpted trunk, cratered lunar orb, woven 3D briar cage, seam-free vortex rift
  try {
    const code = await fetchWgsl("./study_27_amethyst_root_portal.wgsl");
    const voidPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_quad", fsEntry: "fs_void",
      depthCompare: "always", depthWrite: false, label: "s27-void",
    });
    const trunkPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_trunk", fsEntry: "fs_trunk",
      depthCompare: "less", depthWrite: true, label: "s27-trunk",
    });
    const orbPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_orb", fsEntry: "fs_orb",
      depthCompare: "less", depthWrite: true, label: "s27-orb",
    });
    const segPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_seg", fsEntry: "fs_seg",
      depthCompare: "less", depthWrite: true, label: "s27-seg",
    });
    const hazePipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_orb", fsEntry: "fs_haze",
      depthCompare: "always", depthWrite: false, additive: true, label: "s27-haze",
    });
    const motePipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_mote", fsEntry: "fs_mote",
      depthCompare: "always", depthWrite: false, additive: true, label: "s27-mote",
    });

    // Deterministic PRNG for continuous gnarled gothic tree skeleton.
    let seedS = 0x27c9d417;
    const rnd = () => {
      seedS = (seedS + 0x6d2b79f5) | 0;
      let z = Math.imul(seedS ^ (seedS >>> 15), 1 | seedS);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };

    const ORB_X = 0.0, ORB_Y = 0.072, ORB_R = 0.256;
    const P_X = 0.0, P_Y = 0.056;
    const segData = [];

    const pushSeg = (p0, r0, p1, r1, u0, u1, seed, role, swayW, aoBase, rimBoost, forkLvl) => {
      segData.push(
        p0[0], p0[1], p0[2], r0,
        p1[0], p1[1], p1[2], r1,
        u0, u1, seed, role,
        swayW, aoBase, rimBoost, forkLvl
      );
    };

    const orbFrontZ = (x, y) => {
      const d2 = ORB_R * ORB_R - (x - ORB_X) * (x - ORB_X) - (y - ORB_Y) * (y - ORB_Y);
      return d2 > 0 ? Math.sqrt(d2) : 0.0;
    };

    const pushChain = (pts, radii, role, swayW, aoBase, rimBoost, forkLvl, subdiv = 4, seedOpt = -1) => {
      const seed = seedOpt >= 0 ? seedOpt : rnd();
      const n = pts.length;
      if (n < 2) return;
      const samples = [];
      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(n - 1, i + 2)];
        const r1 = radii[i];
        const r2 = radii[i + 1];
        for (let k = 0; k < subdiv; k++) {
          const s = k / subdiv;
          const s2 = s * s, s3 = s2 * s;
          const px = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * s + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * s2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * s3);
          const py = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * s + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * s2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * s3);
          const pz = 0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * s + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * s2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * s3);
          samples.push([px, py, pz, r1 + (r2 - r1) * s]);
        }
      }
      samples.push([pts[n - 1][0], pts[n - 1][1], pts[n - 1][2], radii[n - 1]]);
      const total = samples.length - 1;
      for (let i = 0; i < total; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        pushSeg(a, a[3], b, b[3], i / total, (i + 1) / total, seed, role, swayW, aoBase, rimBoost, forkLvl);
      }
    };

    // Grow gnarled curved limb continuously with wild gothic bends & clean forks.
    const growLimb = (x, y, z, ang, len, rad, zDrift, depth, maxDepth, role, swayW, rimBoost) => {
      const steps = depth === 0 ? 4 : 3;
      const pts = [[x, y, z]];
      const rads = [rad];
      let cx = x, cy = y, cz = z, ca = ang, cr = rad;
      const wobS = rnd() < 0.5 ? -1 : 1;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const sl = (len / steps) * (0.85 + rnd() * 0.28);
        ca += (rnd() - 0.5) * (0.62 + depth * 0.16) + wobS * Math.sin(f * Math.PI * 1.3) * 0.22;
        cx += Math.cos(ca) * sl;
        cy += Math.sin(ca) * sl;
        cz += zDrift * (sl / len) + (rnd() - 0.5) * 0.012;
        // Soft inward spring away from outer canvas frame so tips taper naturally instead of flattening on borders.
        if (Math.abs(cx) > 0.44) ca += (cx > 0 ? Math.PI - ca : -ca) * 0.18;
        if (cy > 0.42) ca += (-Math.PI * 0.5 - ca) * 0.18;
        cr *= depth === 0 ? 0.80 : 0.74;
        pts.push([cx, cy, cz]);
        rads.push(Math.max(cr, role === 0 ? 0.0022 : 0.0014));
      }
      pushChain(pts, rads, role, swayW, role === 3 ? 0.70 : 1.0, rimBoost, depth, 4);
      if (depth >= maxDepth || cr < (role === 0 ? 0.0028 : 0.0020)) return;
      const forks = depth === 0 ? 2 : (rnd() < 0.55 ? 2 : 1);
      for (let f = 0; f < forks; f++) {
        const side = forks === 1 ? (rnd() < 0.5 ? -1 : 1) : (f === 0 ? -1 : 1);
        growLimb(cx, cy, cz, ca + side * (0.38 + rnd() * 0.44), len * (0.62 + rnd() * 0.20), cr * 0.88, zDrift * 0.4, depth + 1, maxDepth, role, Math.min(1.25, swayW * 1.12), rimBoost);
      }
      if (depth <= 1 && rnd() < 0.70) {
        const mid = Math.max(1, Math.floor(pts.length * 0.5));
        const mp = pts[mid], mr = rads[mid];
        growLimb(mp[0], mp[1], mp[2], ang + (rnd() < 0.5 ? -1 : 1) * (0.62 + rnd() * 0.46), len * 0.52, mr * 0.74, zDrift * 0.3, depth + 1, maxDepth, role, Math.min(1.3, swayW * 1.15), rimBoost);
      }
    };

    // 1. Fine gnarled ground rootlet toes buried cleanly inside the sculpted SDF buttresses!
    const toeSpecs = [
      [[-0.20, -0.402, 0.032], [-0.31, -0.418, 0.022], [-0.39, -0.422, 0.010], 0.0085, 0.0018],
      [[-0.14, -0.412, 0.130], [-0.25, -0.424, 0.165], [-0.32, -0.426, 0.178], 0.0078, 0.0016],
      [[-0.06, -0.418, 0.180], [-0.11, -0.427, 0.228], [-0.15, -0.428, 0.252], 0.0072, 0.0016],
      [[ 0.06, -0.418, 0.178], [ 0.12, -0.427, 0.226], [ 0.17, -0.428, 0.248], 0.0072, 0.0016],
      [[ 0.15, -0.410, 0.132], [ 0.27, -0.424, 0.166], [ 0.34, -0.425, 0.178], 0.0078, 0.0016],
      [[ 0.21, -0.400, 0.028], [ 0.32, -0.416, 0.020], [ 0.40, -0.419, 0.008], 0.0085, 0.0018],
      [[-0.18, -0.395, -0.025], [-0.29, -0.410, -0.048], [-0.37, -0.414, -0.056], 0.0074, 0.0016],
      [[ 0.19, -0.393, -0.025], [ 0.30, -0.410, -0.048], [ 0.38, -0.414, -0.056], 0.0074, 0.0016],
    ];
    for (const [p0, p1, p2, r0, r1] of toeSpecs) {
      pushChain([p0, p1, p2], [r0, r0 * 0.48, r1], 2, 0.04, 0.92, 0.18, 0, 3);
    }

    // 2. Asymmetric sweeping main cradle boughs rooted DEEP inside the trunk core (zero protruding hotdogs!).
    const sideConfigs = [
      { side: -1, bCount: 3, endSpans: [0.95, 1.38, 1.72], starts: [0.46, 0.62, 0.78], rScale: 1.02 },
      { side:  1, bCount: 3, endSpans: [1.08, 1.48, 1.92], starts: [0.42, 0.66, 0.84], rScale: 1.00 },
    ];
    for (const cfg of sideConfigs) {
      const side = cfg.side;
      for (let b = 0; b < cfg.bCount; b++) {
        const fb = b / (cfg.bCount - 1);
        const pts = [];
        const rads = [];
        const sx = side * (0.030 + fb * 0.045);
        const sy = -0.245 + fb * 0.030;
        const sz = 0.006 + (1 - fb) * 0.016;
        pts.push([sx, sy, sz]);
        rads.push(0.020 - fb * 0.003);

        const startA = -Math.PI * 0.5 + side * cfg.starts[b];
        const sweepA = side * cfg.endSpans[b];
        const segsN = 7;
        for (let k = 1; k <= segsN; k++) {
          const fk = k / segsN;
          const ang = startA + sweepA * fk;
          const rArc = ORB_R * (0.94 + fk * 0.14 + fb * 0.05) + Math.sin(fk * 5.2 + b * 2.1 + side) * 0.020;
          const px = ORB_X + Math.cos(ang) * rArc;
          const py = ORB_Y + Math.sin(ang) * rArc;
          const pz = orbFrontZ(px, py) + 0.006 + (b % 2) * 0.011 - fk * 0.024;
          pts.push([px, py, pz]);
          rads.push(Math.max((0.019 - fb * 0.003) * (1.0 - fk * 0.80) * cfg.rScale, 0.0028));
        }
        pushChain(pts, rads, 0, 0.30 + fb * 0.22, 0.96, 0.52, 0, 4);

        // Spawn bold asymmetric outer gnarled antlers cleanly off the cradle boughs!
        const spawnIndices = b === 0 ? [3, 5, 7] : (b === 1 ? [2, 4, 6] : [3, 5]);
        for (const idx of spawnIndices) {
          const sp = pts[idx];
          const sr = rads[idx];
          const outAng = Math.atan2(sp[1] - ORB_Y, sp[0] - ORB_X) + (rnd() - 0.5) * 0.44 + (side < 0 ? 0.05 : -0.05);
          const reach = (sp[1] > 0.12 ? 0.175 : 0.205) + rnd() * 0.050;
          growLimb(sp[0], sp[1], sp[2], outAng, reach, Math.max(sr * 0.92, 0.0092), -0.042, 0, 2, 0, 0.65 + (sp[1] + 0.2) * 0.8, 0.46);
        }

        // Open sinuous spiral briar tendrils curving gracefully across the blazing vortex!
        const tSet = b === 0 ? [4, 6] : (b === 1 ? [3, 5] : [4]);
        for (const tIdx of tSet) {
          const sp = pts[tIdx];
          const sr = rads[tIdx];
          const dx = sp[0] - P_X, dy = sp[1] - P_Y;
          const curR = Math.hypot(dx, dy);
          const curA = Math.atan2(dy, dx);
          const cPts = [sp];
          const cRads = [Math.max(Math.min(sr * 0.70, 0.0078), 0.0048)];
          const wPh = rnd() * 6.283;
          const rTarget = 0.028 + rnd() * 0.062;
          const sweepIn = -(1.45 + rnd() * 1.15);
          for (let m = 1; m <= 7; m++) {
            const fm = m / 7;
            const rr = curR + (rTarget - curR) * Math.pow(fm, 0.88) + Math.sin(fm * 5.2 + wPh) * 0.012;
            const aa = curA + sweepIn * fm + Math.cos(fm * 4.4 + wPh) * 0.18;
            const qx = P_X + Math.cos(aa) * rr;
            const qy = P_Y + Math.sin(aa) * rr;
            const qz = orbFrontZ(qx, qy) + 0.008 + ((b + tIdx) % 3) * 0.009;
            cPts.push([qx, qy, qz]);
            cRads.push(Math.max(cRads[0] * (1.0 - fm * 0.80), 0.0014));
          }
          pushChain(cPts, cRads, 1, 0.24, 0.98, 1.18, 1, 4);
        }
      }
    }

    // 3. Two asymmetric crowning antlers emerging cleanly from BEHIND the lunar rim (zero floating front stumps!).
    growLimb(-0.185, 0.175, -0.055, Math.PI * 0.62, 0.23, 0.0115, -0.04, 0, 2, 0, 0.95, 0.55);
    growLimb( 0.192, 0.190, -0.055, Math.PI * 0.36, 0.25, 0.0120, -0.04, 0, 2, 0, 0.96, 0.55);

    // 4. Goldilocks-density vortex briar coils framing bright orchid spiral arcs (13 varied-depth strands!).
    for (let i = 0; i < 13; i++) {
      const baseA = (i / 13) * Math.PI * 2.0 + (rnd() - 0.5) * 0.30 + 0.25;
      const isInner = i < 6;
      const rStart = isInner ? (0.145 + rnd() * 0.055) : (ORB_R * 0.96);
      const rEnd = isInner ? (0.018 + rnd() * 0.022) : (0.042 + rnd() * 0.055);
      const sweep = -(1.55 + rnd() * 1.45);
      const wPh = rnd() * 6.283;
      const r0 = isInner ? (0.0046 + rnd() * 0.0024) : (0.0068 + rnd() * 0.0034);
      const pts = [];
      const rads = [];
      const zOff = (i % 3) * 0.008 + (isInner ? 0.004 : 0.014);
      for (let k = 0; k <= 7; k++) {
        const fk = k / 7;
        const rr = rStart + (rEnd - rStart) * Math.pow(fk, 0.85) + Math.sin(fk * 5.8 + wPh) * 0.011;
        const aa = baseA + sweep * fk + Math.cos(fk * 4.6 + wPh) * 0.18;
        const px = P_X + Math.cos(aa) * rr;
        const py = P_Y + Math.sin(aa) * rr;
        const zEdge = k === 0 && !isInner ? -0.025 : (orbFrontZ(px, py) + 0.008 + zOff);
        pts.push([px, py, zEdge]);
        const taper = isInner ? Math.sin(fk * Math.PI * 0.86 + 0.14) : (1.0 - fk * 0.82);
        rads.push(Math.max(r0 * taper, 0.0013));
      }
      pushChain(pts, rads, 1, 0.25, 0.98, isInner ? 1.45 : 0.92, 1, 4);
    }

    // 5. Wispy backlit rear halo antlers anchored cleanly behind the upper lunar orb (z < 0).
    const rearSpecs = [
      [ 0.11,  0.22, -0.14, Math.PI * 0.30, 0.22, 0.0092, -0.05, 2, 0.90],
      [ 0.18,  0.16, -0.15, 0.54,           0.22, 0.0088, -0.05, 2, 0.85],
      [ 0.21,  0.06, -0.14, 0.16,           0.20, 0.0082, -0.04, 2, 0.78],
      [-0.12,  0.21, -0.14, Math.PI * 0.70, 0.22, 0.0090, -0.05, 2, 0.88],
      [-0.19,  0.14, -0.15, Math.PI - 0.48, 0.21, 0.0084, -0.05, 2, 0.82],
      [-0.21,  0.02, -0.14, Math.PI - 0.14, 0.20, 0.0080, -0.04, 2, 0.76],
    ];
    for (const [sx, sy, sz, ang, len, rad, zd, maxD, sw] of rearSpecs) {
      growLimb(sx, sy, sz, ang, len, rad, zd, 0, maxD, 3, sw, 0.46);
    }

    const segCount = segData.length / 16;
    const segBuf = stage.createStorageBuffer(segData.length * 4, new Float32Array(segData));

    let cached = null;
    let voidBG = null, trunkBG = null, orbBG = null, segBG = null, hazeBG = null, moteBG = null;

    registry.set(26, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0028,
        selectiveBloom: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.28,
        caStrength: 0.00032,
        exposure: 1.00,
        agxLook: 1,
      },
      record(enc, _sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          voidBG = dev.createBindGroup({ layout: voidPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          trunkBG = dev.createBindGroup({ layout: trunkPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          orbBG = dev.createBindGroup({ layout: orbPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          segBG = dev.createBindGroup({
            layout: segPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: segBuf } },
            ],
          });
          hazeBG = dev.createBindGroup({ layout: hazePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          moteBG = dev.createBindGroup({ layout: motePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const ma = stage.getMsaaAttachments();
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: ma.colorView,
            resolveTarget: ma.resolveView,
            loadOp: "clear",
            storeOp: "discard",
            clearValue: { r: 0.0005, g: 0.0003, b: 0.0007, a: 0.0 },
          }],
          depthStencilAttachment: {
            view: ma.depthView,
            depthClearValue: 1.0,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        p.setPipeline(voidPipe); p.setBindGroup(0, voidBG); p.draw(3);
        p.setPipeline(orbPipe); p.setBindGroup(0, orbBG); p.draw(3);
        p.setPipeline(trunkPipe); p.setBindGroup(0, trunkBG); p.draw(6);
        p.setPipeline(segPipe); p.setBindGroup(0, segBG); p.draw(6, segCount);
        p.setPipeline(hazePipe); p.setBindGroup(0, hazeBG); p.draw(3);
        p.setPipeline(motePipe); p.setBindGroup(0, moteBG); p.draw(6, 240);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 27 GPU load failed:", e); }

  // Study 28 (id=27): Star Rift Beacon — incandescent four-point cruciform star piercing
  // swirling crimson terraced storm clouds above slate cumulus banks and a band-limited obsidian sea.
  try {
    const code = await fetchWgsl("./study_28_star_rift_beacon.wgsl");
    const scenePipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_scene", stdlib: true, label: "s28-scene" });
    const emberPipe = stage.createPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", stdlib: true, additive: true, label: "s28-ember" });
    let cached = null, sceneBG = null, emberBG = null;
    registry.set(27, {
      gpu: [512, 768],
      gpuHi: [768, 1152],
      evalSize: [384, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0030,
        selectiveBloom: true,
        bloomThreshold: 0.90,
        bloomStrength: 0.28,
        caStrength: 0.00028,
        exposure: 1.00,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          sceneBG = dev.createBindGroup({ layout: scenePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.0003, g: 0.0002, b: 0.0004, a: 0.0 },
          }],
        });
        p.setPipeline(scenePipe); p.setBindGroup(0, sceneBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 200);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 28 GPU load failed:", e); }

  // Study 29 (id=28): Liquid Ruby Splash (bounded raymarched refractive glass-ruby ribbon & mirror pool)
  try {
    const code = await fetchWgsl("./study_29_liquid_ruby_splash.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label: "s29-ruby-splash" });
    let cached = null, bg = null;
    registry.set(28, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0018,
        selectiveBloom: true,
        bloomThreshold: 0.95,
        bloomStrength: 0.26,
        caStrength: 0.00024,
        exposure: 1.00,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00022, g: 0.00014, b: 0.00024, a: 0.0 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 29 GPU load failed:", e); }

  // Study 30 (id=29): Crimson Sigil Codex (4x4 carved obsidian grimoire of 16 original analytic SDF seals + drifting ash embers)
  try {
    const code = await fetchWgsl("./study_30_crimson_sigil_codex.wgsl");
    const codexPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_codex", stdlib: true, label: "s30-codex" });
    const emberPipe = stage.createPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", stdlib: true, additive: true, label: "s30-ember" });
    let cached = null, codexBG = null, emberBG = null;
    registry.set(29, {
      gpu: [648, 720],
      gpuHi: [900, 1000],
      evalSize: [450, 500],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0024,
        selectiveBloom: true,
        bloomThreshold: 0.90,
        bloomStrength: 0.24,
        caStrength: 0.00032,
        exposure: 0.98,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          codexBG = dev.createBindGroup({ layout: codexPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.00025, g: 0.00024, b: 0.00032, a: 0.0 },
          }],
        });
        p.setPipeline(codexPipe); p.setBindGroup(0, codexBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 110);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 30 GPU load failed:", e); }

  const BATCH2_SPECS = [
    [15, "./study_16_blood_hourglass.wgsl", "s16-hourglass", [480, 854], [720, 1280], [360, 640]],
    [16, "./study_17_astral_void_sphere.wgsl", "s17-astral", [720, 720], [1024, 1024], [480, 480]],
    [17, "./study_18_abyssal_rift.wgsl", "s18-rift", [512, 768], [768, 1152], [384, 576]],
    [18, "./study_19_crimson_ripple_drop.wgsl", "s19-ripple", [480, 854], [720, 1280], [360, 640]],
    [19, "./study_20_ember_helix.wgsl", "s20-helix", [480, 854], [720, 1280], [360, 640]],
    [20, "./study_21_eldritch_eye_seal.wgsl", "s21-eye-seal", [512, 768], [768, 1152], [384, 576]],
    [21, "./study_22_many_eyes_tapestry.wgsl", "s22-many-eyes", [480, 854], [720, 1280], [360, 640]],
    [22, "./study_23_radiant_fissure.wgsl", "s23-fissure", [480, 854], [720, 1280], [360, 640]],
    [23, "./study_24_vortex_wave_mesh.wgsl", "s24-wave-mesh", [720, 720], [1024, 1024], [480, 480]],
    [24, "./study_25_blood_moon_pillar.wgsl", "s25-moon-pillar", [512, 768], [768, 1152], [384, 576]],
    [25, "./study_26_crimson_storm_vortex.wgsl", "s26-storm", [512, 768], [768, 1152], [384, 576]],
    [26, "./study_27_amethyst_root_portal.wgsl", "s27-root-portal", [720, 720], [1024, 1024], [480, 480]],
    [27, "./study_28_star_rift_beacon.wgsl", "s28-star-rift", [512, 768], [768, 1152], [384, 576]],
    [28, "./study_29_liquid_ruby_splash.wgsl", "s29-ruby-splash", [480, 854], [720, 1280], [360, 640]],
    [29, "./study_30_crimson_sigil_codex.wgsl", "s30-codex", [648, 720], [900, 1000], [450, 500]],
  ];
  for (const [id, url, label, gpu, gpuHi, evalSize] of BATCH2_SPECS) {
    if (registry.has(id)) continue;
    try {
      const code = await fetchWgsl(url);
      const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label });
      let cached = null, bg = null;
      registry.set(id, {
        gpu, gpuHi, evalSize,
        postOverride: {
          crtMask: 0,
          grainStrength: 0.004,
          selectiveBloom: true,
          bloomThreshold: 0.85,
          bloomStrength: 0.36,
          caStrength: 0.0005,
          exposure: 1.04,
          agxLook: 1,
        },
        record(enc, sceneView, uBuf) {
          if (cached !== uBuf) {
            cached = uBuf;
            bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          }
          const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0006, a: 0 } }] });
          p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
        },
      });
    } catch (e) { console.warn(`Study ${id + 1} GPU load failed:`, e); }
  }

  // Study 33 (id=32): Astral Void Hand (CD-33: bloomMask MRT + subtle anamorphic glare + 2,800 instanced lensed stars & wrist bokeh)
  try {
    const code = await fetchWgsl("./study_33_astral_void_hand.wgsl");
    const addBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
    };
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s33-void-hand-main",
    });
    const starPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_star",
      fsEntry: "fs_star",
      stdlib: true,
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat, blend: addBlend }, { format: "r8unorm", blend: addBlend }],
      label: "s33-void-hand-stars",
    });

    // Deterministic mulberry32 starfield & cosmic dust generator (8 floats per star: pos_sz, col_kp)
    let seed = 0x33a57a17;
    const rng = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const starData = [];
    const pushStar = (x, y, z, sz, r, g, b, kind, phase) => {
      starData.push(x, y, z, sz, r, g, b, kind + Math.min(0.999, Math.max(0, phase)));
    };
    const aspect = 888 / 1080;

    // Layer 0: Deep obsidian cosmos pinpoint stars (1,950 crisp specks)
    for (let i = 0; i < 1950; i++) {
      const x = (rng() - 0.5) * aspect;
      const y = rng() - 0.5;
      const mag = Math.pow(rng(), 4.2);
      const sz = 0.00085 + mag * 0.0022;
      const lum = 0.24 + mag * 2.8;
      const tint = rng();
      let cr = 0.90, cg = 0.94, cb = 1.0;
      if (tint < 0.22) { cr = 0.62; cg = 0.78; cb = 1.0; }
      else if (tint > 0.93) { cr = 1.0; cg = 0.80; cb = 0.66; }
      pushStar(x, y, 0.0, sz, cr * lum, cg * lum, cb * lum, 0, rng());
    }

    // Layer 1: Fingertip & thumb interior jeweled pinpoint stars + palm stardust + thenar copper pocket
    const tipCenters = [
      [-0.212, 0.142, 0.028, 86],
      [-0.170, 0.244, 0.032, 102],
      [-0.114, 0.338, 0.033, 118],
      [-0.028, 0.330, 0.033, 118],
      [ 0.074, 0.295, 0.026, 74],
    ];
    for (const [cx, cy, rad, cnt] of tipCenters) {
      for (let i = 0; i < cnt; i++) {
        const a = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * rad * 0.94;
        const mag = Math.pow(rng(), 2.8);
        const lum = 0.65 + mag * 4.4;
        pushStar(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 0.05, 0.00105 + mag * 0.0021, 0.88 * lum, 0.94 * lum, 1.06 * lum, 1, rng());
      }
    }
    // Finger shafts & palm stardust
    for (let i = 0; i < 560; i++) {
      const a = rng() * Math.PI * 2;
      const rr = 0.085 + Math.sqrt(rng()) * 0.160;
      const x = -0.022 + Math.cos(a) * rr * 0.85;
      const y = 0.022 + Math.sin(a) * rr * 1.15;
      const mag = Math.pow(rng(), 3.0);
      const lum = 0.55 + mag * 3.8;
      pushStar(x, y, 0.02, 0.00095 + mag * 0.0021, 0.86 * lum, 0.93 * lum, 1.08 * lum, 1, rng());
    }
    // Thenar warm copper-amber / pearl jewel sparks inside dark right palm pocket
    for (let i = 0; i < 210; i++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * 0.062;
      const x = 0.088 + Math.cos(a) * rr * 0.78;
      const y = -0.054 + Math.sin(a) * rr * 1.10;
      const mag = Math.pow(rng(), 2.3);
      const lum = 0.85 + mag * 4.6;
      const warm = rng() < 0.56;
      const cr = warm ? 1.25 : 0.92;
      const cg = warm ? 0.50 + rng() * 0.25 : 0.95;
      const cb = warm ? 0.24 + rng() * 0.18 : 1.06;
      pushStar(x, y, 0.04, 0.0010 + mag * 0.0022, cr * lum, cg * lum, cb * lum, 1, rng());
    }

    // Layer 2: Orbiting vortex stardust drawn inward toward event horizon (340)
    for (let i = 0; i < 340; i++) {
      const a = rng() * Math.PI * 2;
      const rr = 0.09 + rng() * 0.13;
      const mag = Math.pow(rng(), 3.0);
      const lum = 0.50 + mag * 3.4;
      pushStar(-0.018 + Math.cos(a) * rr, 0.048 + Math.sin(a) * rr, 0.03, 0.00095 + mag * 0.0021, 0.88 * lum, 0.94 * lum, 1.06 * lum, 2, rng());
    }

    // Layer 3: Dissolving wrist trail — dense sharp micro-stars + delicate small chromatic bokeh (540)
    for (let i = 0; i < 540; i++) {
      const isLeft = rng() < 0.22;
      let x, y;
      if (isLeft) {
        const s0 = rng();
        x = -0.14 - s0 * 0.19 + (rng() - 0.5) * 0.075;
        y = -0.22 - s0 * 0.15 + (rng() - 0.5) * 0.068;
      } else {
        const s0 = rng();
        x = 0.03 + s0 * 0.36 + (rng() - 0.5) * 0.15;
        y = -0.18 - s0 * 0.32 + (rng() - 0.5) * 0.10;
      }
      const isBokeh = rng() < 0.24;
      const sz = isBokeh ? (0.0040 + rng() * 0.0044) : (0.00105 + Math.pow(rng(), 2.8) * 0.0024);
      const lum = isBokeh ? (0.48 + rng() * 1.15) : (0.72 + Math.pow(rng(), 2.2) * 3.5);
      const pick = rng();
      let cr = 0.94, cg = 0.96, cb = 1.06;
      if (pick < 0.25) { cr = 1.08; cg = 0.48; cb = 0.82; }       // rose-magenta bokeh
      else if (pick < 0.42) { cr = 0.72; cg = 0.54; cb = 1.12; }  // soft violet
      else if (pick < 0.56) { cr = 1.08; cg = 0.66; cb = 0.52; }  // warm peach spark
      else if (pick < 0.72) { cr = 0.60; cg = 0.82; cb = 1.12; }  // glacial cyan-blue
      pushStar(x, y, 0.0, sz, cr * lum, cg * lum, cb * lum, 3, rng());
    }

    const starCount = starData.length / 8;
    const starBuf = stage.createStorageBuffer(starData.length * 4, new Float32Array(starData));
    let cachedU = null, bgMain = null, bgStar = null;

    registry.set(32, {
      gpu: [640, 778],
      gpuHi: [888, 1080],
      evalSize: [424, 516],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0030,
        bloomMaskMrt: true,
        anamorphicGlare: 0.08,
        bloomThreshold: 1.15,
        bloomStrength: 0.22,
        caStrength: 0.00045,
        exposure: 1.04,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          bgMain = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          bgStar = dev.createBindGroup({
            layout: starPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: starBuf } },
            ],
          });
        }
        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00022, g: 0.00024, b: 0.00042, a: 0.0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 } },
          ],
        });
        p.setPipeline(mainPipe);
        p.setBindGroup(0, bgMain);
        p.draw(3);
        p.setPipeline(starPipe);
        p.setBindGroup(0, bgStar);
        p.draw(6, starCount);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 33 GPU load failed:", e); }

  // Study 32 (id=31): Obsidian Veil Bloom (2-pass half-res ash smoke + MRT r8unorm bloom mask + 8 violet slit eyes)
  try {
    const code = await fetchWgsl("./study_32_obsidian_veil_bloom.wgsl");
    const smokePipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_smoke", stdlib: true, label: "s32-smoke" });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s32-veil-bloom-mrt",
    });
    let smoke = null, cachedU = null, cachedSmokeV = null, smokeBG = null, mainBG = null;
    registry.set(31, {
      gpu: [512, 856],
      gpuHi: [766, 1280],
      evalSize: [360, 602],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.010,
        bloomMaskMrt: true,
        bloomThreshold: 0.78,
        bloomStrength: 0.34,
        anamorphicGlare: 0.04,
        caStrength: 0.00040,
        exposure: 1.00,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const sw = Math.max(16, Math.round(rw * 0.5));
        const sh = Math.max(16, Math.round(rh * 0.5));
        if (!smoke || smoke.width !== sw || smoke.height !== sh) {
          smoke?.destroy();
          smoke = stage.createSmokeTarget(0.5);
          cachedSmokeV = null;
        }
        const maskView = stage.getBloomMaskView();
        const smokeOut = smoke.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          smokeBG = dev.createBindGroup({
            layout: smokePipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          cachedSmokeV = null;
        }
        if (cachedSmokeV !== smokeOut) {
          cachedSmokeV = smokeOut;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: smokeOut },
            ],
          });
        }
        const p0 = enc.beginRenderPass({
          colorAttachments: [{ view: smokeOut, loadOp: "clear", storeOp: "store", clearValue: { r: 0.02, g: 0.02, b: 0.02, a: 1 } }],
        });
        p0.setPipeline(smokePipe); p0.setBindGroup(0, smokeBG); p0.draw(3); p0.end();

        const p1 = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.001, g: 0.001, b: 0.001, a: 0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p1.setPipeline(mainPipe); p1.setBindGroup(0, mainBG); p1.draw(3); p1.end();
      },
    });
  } catch (e) { console.warn("Study 32 GPU load failed:", e); }

  // Study 31 (id=30): Celestial Veil Halo (MSAA 4x MRT + bloomMaskMrt + alphaToCoverage gothic filigree + anamorphicGlare)
  try {
    const code = await fetchWgsl("./study_31_celestial_veil_halo.wgsl");
    const mrtTargets = [{ format: stage.sceneFormat }, { format: "r8unorm" }];
    const addMrtTargets = [
      {
        format: stage.sceneFormat,
        blend: {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        },
      },
      {
        format: "r8unorm",
        blend: {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        },
      },
    ];
    const bgDepthPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_backdrop", stdlib: true, depth: true, depthWrite: false, depthCompare: "always", targets: mrtTargets, label: "s31-bg-d" });
    const tendrilPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_tendrils", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-tendril" });
    const ringPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_halo_ring", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-ring" });
    const lacePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_halo_lace", fsEntry: "fs_halo_lace", stdlib: true, alphaToCoverage: true, targets: mrtTargets, label: "s31-lace" });
    const spikePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_halo_spikes", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-spike" });
    const shardPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_halo_shards", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-shard" });
    const silkPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_silk", fsEntry: "fs_silk", stdlib: true, targets: mrtTargets, label: "s31-silk" });
    const bustPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_obsidian_bust", fsEntry: "fs_obsidian_bust", stdlib: true, targets: mrtTargets, label: "s31-bust" });
    const facePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_face_void", fsEntry: "fs_face_void", stdlib: true, targets: mrtTargets, label: "s31-face" });
    const beadPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_face_beads", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-bead" });
    const dripPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_drips", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-drip" });
    const chainPipe = stage.createMsaaPipeline(code, { vsEntry: "vs_chains", fsEntry: "fs_iron", stdlib: true, targets: mrtTargets, label: "s31-chain" });
    const spritePipe = stage.createMsaaPipeline(code, { vsEntry: "vs_sprites", fsEntry: "fs_sprites", stdlib: true, depthWrite: false, depthCompare: "less-equal", targets: addMrtTargets, label: "s31-sprites" });
    let cached = null, bgs = null;
    registry.set(30, {
      gpu: [480, 856],
      gpuHi: [718, 1280],
      evalSize: [358, 638],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0026,
        bloomMaskMrt: true,
        bloomThreshold: 0.78,
        bloomStrength: 0.30,
        anamorphicGlare: 0.16,
        caStrength: 0.00040,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, _sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          const mk = (pl) => dev.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          bgs = {
            bg: mk(bgDepthPipe),
            tendril: mk(tendrilPipe),
            ring: mk(ringPipe),
            lace: mk(lacePipe),
            spike: mk(spikePipe),
            shard: mk(shardPipe),
            silk: mk(silkPipe),
            bust: mk(bustPipe),
            face: mk(facePipe),
            bead: mk(beadPipe),
            drip: mk(dripPipe),
            chain: mk(chainPipe),
            sprite: mk(spritePipe),
          };
        }
        const att = stage.getMsaaBloomMaskAttachments();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: att.colorView, resolveTarget: att.resolveView, loadOp: "clear", storeOp: "discard", clearValue: { r: 0.002, g: 0.003, b: 0.006, a: 1.0 } },
            { view: att.bloomMaskMsaaView, resolveTarget: att.bloomMaskResolveView, loadOp: "clear", storeOp: "discard", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
          depthStencilAttachment: {
            view: att.depthView,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
            depthClearValue: 1.0,
          },
        });
        p.setPipeline(bgDepthPipe); p.setBindGroup(0, bgs.bg); p.draw(3);
        p.setPipeline(tendrilPipe); p.setBindGroup(0, bgs.tendril); p.draw(40 * 6, 9);
        p.setPipeline(ringPipe); p.setBindGroup(0, bgs.ring); p.draw(144 * 10 * 6, 2);
        p.setPipeline(lacePipe); p.setBindGroup(0, bgs.lace); p.draw(160 * 6, 1);
        p.setPipeline(spikePipe); p.setBindGroup(0, bgs.spike); p.draw(18 * 6 * 6, 32);
        p.setPipeline(shardPipe); p.setBindGroup(0, bgs.shard); p.draw(24, 180);
        p.setPipeline(bustPipe); p.setBindGroup(0, bgs.bust); p.draw(56 * 48 * 6, 2);
        p.setPipeline(facePipe); p.setBindGroup(0, bgs.face); p.draw(48 * 32 * 6, 1);
        p.setPipeline(silkPipe); p.setBindGroup(0, bgs.silk); p.draw(80 * 52 * 6, 7);
        p.setPipeline(beadPipe); p.setBindGroup(0, bgs.bead); p.draw(8 * 6 * 6, 160);
        p.setPipeline(dripPipe); p.setBindGroup(0, bgs.drip); p.draw(20 * 6, 22);
        p.setPipeline(chainPipe); p.setBindGroup(0, bgs.chain); p.draw(8 * 4 * 6, 144);
        p.setPipeline(spritePipe); p.setBindGroup(0, bgs.sprite); p.draw(6, 138);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 31 GPU load failed:", e); }

  // Study 34 (id=33): Sapphire Moon Warden (CD-34: bloomMask MRT + anamorphic glare + half-res smokeTarget fog + 3,800 instanced stars)
  try {
    const code = await fetchWgsl("./study_34_sapphire_moon_warden.wgsl");
    const addBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
    };
    const fogPipe = stage.createPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_fog",
      stdlib: true,
      label: "s34-moon-warden-fog",
    });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s34-moon-warden-main",
    });
    const starPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_star",
      fsEntry: "fs_star",
      stdlib: true,
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat, blend: addBlend }, { format: "r8unorm", blend: addBlend }],
      label: "s34-moon-warden-stars",
    });

    // Deterministic cloak-boundary helper matching WGSL wing_bounds / wing_bottom_y (t=0)
    const wingBoundsJs = (y, side) => {
      const s = Math.min(1, Math.max(0, (0.280 - y) / 0.750));
      const shoulderIn = 0.095 + 0.118 * Math.pow(Math.sin(Math.min(1, s * 1.08) * Math.PI * 0.5), 0.72);
      const t0 = Math.min(1, Math.max(0, (s - 0.68) / 0.32));
      const lowerTuck = t0 * t0 * (3 - 2 * t0);
      const outerMag = shoulderIn + ((0.070 + 0.010 * Math.max(side, 0)) - shoulderIn) * (lowerTuck * lowerTuck * 0.96);
      const outerX = Math.max(0.025, outerMag + side * 0.003 * s);
      const innerMag = 0.014 + 0.064 * (1 - Math.exp(-s * 5.2)) - 0.012 * Math.pow(Math.min(1, Math.max(0, (s - 0.55) / 0.45)), 2) * (3 - 2 * Math.min(1, Math.max(0, (s - 0.55) / 0.45)));
      const innerX = Math.max(0.014, innerMag);
      return [innerX, outerX];
    };
    const wingBottomYJs = (uFrac, side) => {
      const uC = Math.min(1, Math.max(0, uFrac));
      const baseL = -0.464 + 0.018 * Math.abs(uC - 0.16) + 0.172 * Math.pow(uC, 1.42);
      const notch = Math.sin(uC * 24.0 + side * 2.1) * 0.0095
                  + Math.sin(uC * 51.0 - side * 1.4) * 0.0046
                  + Math.cos(uC * 14.0 + side * 0.8) * 0.0072;
      const asym = side < 0 ? 0.006 : 0.0;
      const sm = Math.min(1, Math.max(0, (uC - 0.06) / 0.22));
      return baseL + asym + notch * (sm * sm * (3 - 2 * sm));
    };

    let seed = 0x34c00a17;
    const rng = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const starData = [];
    const pushStar = (x, y, z, sz, r, g, b, kind, phase) => {
      starData.push(x, y, z, sz, r, g, b, kind + Math.min(0.999, Math.max(0, phase)));
    };
    const aspect = 718 / 1280;

    // Kind 0: Delicate ambient nocturnal sanctuary specks (420, hero-occluded in vs_star!)
    for (let i = 0; i < 420; i++) {
      const x = (rng() - 0.5) * aspect;
      const y = (rng() - 0.5) * 0.98;
      const mag = Math.pow(rng(), 4.2);
      const sz = 0.00055 + mag * 0.0014;
      const lum = 0.30 + mag * 2.4;
      const cool = rng();
      const cr = 0.72 + cool * 0.22;
      const cg = 0.88 + cool * 0.10;
      const cb = 1.08;
      pushStar(x, y, 0.0, sz, cr * lum, cg * lum, cb * lum, 0, rng());
    }

    // Kind 1: Cloak wing jeweled starfield (2,650 crisp diamond pinpoints draped on both wings!)
    for (let i = 0; i < 2650; i++) {
      const side = rng() < 0.5 ? -1.0 : 1.0;
      let y, uFrac;
      const roll = rng();
      if (roll < 0.32) {
        // Dense lower curved constellation embroidery hem clusters
        uFrac = 0.04 + rng() * 0.92;
        const bot = wingBottomYJs(uFrac, side);
        const band = 0.008 + Math.pow(rng(), 1.38) * 0.19;
        y = Math.min(0.24, bot + band);
      } else if (roll < 0.48) {
        // Radiant shoulder burst & upper crescent-clasp scatter
        y = 0.13 + Math.pow(rng(), 0.75) * 0.14;
        uFrac = 0.04 + Math.pow(rng(), 1.4) * 0.92;
      } else if (roll < 0.66) {
        // Bright frosted inner lapel constellations
        y = -0.44 + rng() * 0.70;
        uFrac = 0.02 + Math.pow(rng(), 2.2) * 0.32;
      } else {
        const sBias = Math.pow(rng(), 0.72);
        y = 0.265 - sBias * 0.72;
        uFrac = 0.03 + rng() * 0.94;
      }
      const [ix, ox] = wingBoundsJs(y, side);
      const bot = wingBottomYJs(uFrac, side);
      if (y < bot + 0.004) y = bot + 0.004 + rng() * 0.08;
      const x = side * (ix + uFrac * (ox - ix));
      const mag = Math.pow(rng(), 3.4);
      const lowerBoost = 0.68 + 0.80 * Math.min(1, Math.max(0, (0.12 - y) / 0.55));
      const sz = (0.00052 + mag * 0.00175) * (0.9 + 0.15 * lowerBoost);
      const lum = (0.55 + mag * 4.8) * lowerBoost;
      const tint = rng();
      let cr = 0.78, cg = 0.95, cb = 1.18;
      if (tint < 0.38) { cr = 0.36; cg = 0.78; cb = 1.28; }
      else if (tint > 0.80) { cr = 1.04; cg = 1.08; cb = 1.15; }
      pushStar(x, y, 0.0, sz, cr * lum, cg * lum, cb * lum, 1, rng());
    }

    // Kind 2: Inner cowl throat veil micro-stars + hood crown crest sparkles (280)
    for (let i = 0; i < 185; i++) {
      const y = 0.275 + Math.pow(rng(), 0.65) * 0.195;
      const s = Math.min(1, Math.max(0, (0.478 - y) / 0.258));
      const hwOut = 0.005 + Math.pow(Math.sin(Math.min(1, s * 0.94) * Math.PI * 0.54), 0.60) * 0.078 + Math.pow(Math.max(s - 0.54, 0) / 0.46, 1.90) * 0.042;
      const sIn = Math.min(1, Math.max(0, (0.432 - y) / 0.188));
      const hwIn = y > 0.432 ? 0 : Math.max(0, Math.pow(Math.sin(sIn * Math.PI * 0.56), 0.62) * 0.050 - Math.pow(Math.max(sIn - 0.42, 0) / 0.58, 1.22) * 0.028);
      const side = rng() < 0.5 ? -1.0 : 1.0;
      const x = side * (hwIn + rng() * Math.max(0.004, hwOut - hwIn));
      const mag = Math.pow(rng(), 3.0);
      const lum = 0.60 + mag * 4.4;
      pushStar(x, y, 0.0, 0.00052 + mag * 0.00155, 0.78 * lum, 0.96 * lum, 1.20 * lum, 2, rng());
    }
    for (let i = 0; i < 42; i++) {
      const x = (rng() - 0.5) * 0.048;
      const y = 0.254 + Math.pow(rng(), 1.9) * 0.052;
      const mag = Math.pow(rng(), 2.6);
      const lum = 0.36 + mag * 1.9;
      pushStar(x, y, 0.0, 0.00050 + mag * 0.0010, 0.72 * lum, 0.90 * lum, 1.15 * lum, 2, rng());
    }
    for (let i = 0; i < 53; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.015 + Math.pow(rng(), 1.1) * 0.058;
      const x = -0.002 + Math.cos(a) * r;
      const y = 0.244 + Math.sin(a) * r * 0.60;
      const mag = Math.pow(rng(), 2.5);
      const lum = 0.70 + mag * 4.2;
      pushStar(x, y, 0.0, 0.00055 + mag * 0.0015, 0.88 * lum, 0.98 * lum, 1.18 * lum, 2, rng());
    }

    // Kind 3: Crisp interior stardust inside all 8 floating crystalline orbs (600)
    const orbCounts = [82, 84, 24, 44, 18, 48, 20, 280];
    for (let oi = 0; oi < 8; oi++) {
      const cnt = orbCounts[oi];
      for (let i = 0; i < cnt; i++) {
        const a = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * 0.92;
        const lx = Math.cos(a) * rr;
        const ly = Math.sin(a) * rr;
        const mag = Math.pow(rng(), 2.8);
        const sz = 0.00048 + mag * 0.00125;
        const lum = 0.75 + mag * 4.4;
        const tint = rng();
        const cr = tint < 0.48 ? 0.50 : 0.94;
        const cg = tint < 0.48 ? 0.92 : 1.04;
        const cb = 1.28;
        pushStar(lx, ly, oi, sz, cr * lum, cg * lum, cb * lum, 3, rng());
      }
    }

    // Kind 4: Subtle drifting window god-ray & lower mist cyan-silver motes (120)
    for (let i = 0; i < 120; i++) {
      const inWin = rng() < 0.45;
      const x = inWin ? (0.14 + rng() * 0.14) : ((rng() - 0.5) * aspect * 0.96);
      const y = inWin ? (0.04 + rng() * 0.38) : (-0.48 + rng() * 0.22);
      const mag = Math.pow(rng(), 3.2);
      const sz = 0.0006 + mag * 0.0015;
      const lum = 0.22 + mag * 1.15;
      pushStar(x, y, 0.0, sz, 0.40 * lum, 0.80 * lum, 1.22 * lum, 4, rng());
    }

    const starCount = starData.length / 8;
    const starBuf = stage.createStorageBuffer(starData.length * 4, new Float32Array(starData));
    let smokeTarget = null;
    let smokeW = 0, smokeH = 0;
    let cachedU = null, bgFog = null, bgMain = null, bgStar = null;

    registry.set(33, {
      gpu: [480, 856],
      gpuHi: [718, 1280],
      evalSize: [352, 628],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0026,
        bloomMaskMrt: true,
        anamorphicGlare: 0.08,
        bloomThreshold: 1.02,
        bloomStrength: 0.22,
        caStrength: 0.00045,
        exposure: 1.02,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf, w, h) {
        const sw = Math.max(16, Math.round((w || 480) * 0.5));
        const sh = Math.max(16, Math.round((h || 856) * 0.5));
        if (!smokeTarget || smokeW !== sw || smokeH !== sh) {
          smokeTarget?.destroy();
          smokeTarget = stage.createSmokeTarget(0.5);
          smokeW = smokeTarget.width;
          smokeH = smokeTarget.height;
          smokeTarget.clear(enc, { r: 0, g: 0, b: 0, a: 0 });
          cachedU = null;
        }
        const fogRead = smokeTarget.readView;
        const fogWrite = smokeTarget.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          bgStar = dev.createBindGroup({
            layout: starPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 3, resource: { buffer: starBuf } },
            ],
          });
        }
        // Rebuild lightweight fog/main bind groups against current ping-pong view
        bgFog = dev.createBindGroup({
          layout: fogPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uBuf } },
            { binding: 1, resource: stage.sampler },
            { binding: 2, resource: fogRead },
          ],
        });
        const fp = enc.beginRenderPass({
          colorAttachments: [{ view: fogWrite, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        });
        fp.setPipeline(fogPipe);
        fp.setBindGroup(0, bgFog);
        fp.draw(3);
        fp.end();
        smokeTarget.swap();

        bgMain = dev.createBindGroup({
          layout: mainPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uBuf } },
            { binding: 1, resource: stage.sampler },
            { binding: 2, resource: smokeTarget.readView },
          ],
        });

        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00018, g: 0.00022, b: 0.00042, a: 1.0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 } },
          ],
        });
        p.setPipeline(mainPipe);
        p.setBindGroup(0, bgMain);
        p.draw(3);
        p.setPipeline(starPipe);
        p.setBindGroup(0, bgStar);
        p.draw(6, starCount);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 34 GPU load failed:", e); }
  // Study 36 (id=35): Monochrome Moon Mirror (woodcut etching + MRT r8unorm bloom mask + band-limited GGX water ripples)
  try {
    const code = await fetchWgsl("./study_36_monochrome_moon_mirror.wgsl");
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s36-moon-mirror-mrt",
    });
    let cachedU = null, mainBG = null;
    registry.set(35, {
      gpu: [480, 876],
      gpuHi: [702, 1280],
      evalSize: [350, 638],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0020,
        bloomMaskMrt: true,
        bloomThreshold: 2.6,
        bloomStrength: 0.11,
        anamorphicGlare: 0.0,
        caStrength: 0.0,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
        }
        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00022, g: 0.00022, b: 0.00026, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(mainPipe); p.setBindGroup(0, mainBG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 36 GPU load failed:", e); }
  // Study 35 (id=34): Abyssal Monolith Tear (half-res crimson smoke + full-res MRT r8unorm mask + instanced shards/embers)
  try {
    const code = await fetchWgsl("./study_35_abyssal_monolith_tear.wgsl");
    const smokePipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_smoke", stdlib: true, label: "s35-smoke" });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s35-monolith-tear-mrt",
    });
    const shardPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_shard",
      fsEntry: "fs_shard",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [
        {
          format: stage.sceneFormat,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        },
        {
          format: "r8unorm",
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "max" },
            alpha: { srcFactor: "one", dstFactor: "one", operation: "max" },
          },
        },
      ],
      label: "s35-shards-mrt",
    });

    // Deterministic PRNG for tumbling obsidian ash flakes & rising crimson embers.
    let s35Seed = 0x35ab1507 >>> 0;
    const rand35 = () => {
      s35Seed = (Math.imul(s35Seed, 1664525) + 1013904223) >>> 0;
      return s35Seed / 4294967296;
    };
    const shardCount = 96;
    const shardData = new Float32Array(shardCount * 8);
    for (let i = 0; i < shardCount; i++) {
      const isEmber = i >= 60;
      const base = i * 8;
      // Bias dark ash flecks along the rift & flanking chasm walls; micro crimson embers rise from the hands.
      const side = rand35() < 0.5 ? -1 : 1;
      const spreadX = isEmber ? side * (0.045 + rand35() * 0.21) : (rand35() - 0.5) * 0.44;
      const baseY = isEmber ? (rand35() * 0.52 - 0.04) : (rand35() * 0.88 - 0.48);
      shardData[base + 0] = spreadX;
      shardData[base + 1] = baseY;
      shardData[base + 2] = 0.006 + rand35() * 0.018;
      shardData[base + 3] = isEmber ? 0.65 + rand35() * 1.15 : 0.30 + rand35() * 0.78;
      shardData[base + 4] = isEmber ? 0.0014 + rand35() * 0.0020 : 0.0018 + rand35() * 0.0040;
      shardData[base + 5] = rand35() * Math.PI * 2;
      shardData[base + 6] = (rand35() - 0.5) * (isEmber ? 0.5 : 1.3);
      shardData[base + 7] = (isEmber ? 1.0 : 0.0) + rand35() * 0.999;
    }
    const shardBuf = stage.createStorageBuffer(shardData.byteLength, shardData);
    let smoke = null, cachedU = null, cachedSmokeV = null, smokeBG = null, mainBG = null, shardBG = null;

    registry.set(34, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [358, 636],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.006,
        bloomMaskMrt: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.28,
        anamorphicGlare: 0.04,
        caStrength: 0.00045,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const sw = Math.max(16, Math.round(rw * 0.5));
        const sh = Math.max(16, Math.round(rh * 0.5));
        if (!smoke || smoke.width !== sw || smoke.height !== sh) {
          smoke?.destroy();
          smoke = stage.createSmokeTarget(0.5);
          cachedSmokeV = null;
        }
        const maskView = stage.getBloomMaskView();
        const smokeOut = smoke.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          smokeBG = dev.createBindGroup({
            layout: smokePipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          shardBG = dev.createBindGroup({
            layout: shardPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 3, resource: { buffer: shardBuf } },
            ],
          });
          cachedSmokeV = null;
        }
        if (cachedSmokeV !== smokeOut) {
          cachedSmokeV = smokeOut;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: smokeOut },
            ],
          });
        }
        const p0 = enc.beginRenderPass({
          colorAttachments: [{ view: smokeOut, loadOp: "clear", storeOp: "store", clearValue: { r: 0.04, g: 0.0, b: 0.0, a: 1 } }],
        });
        p0.setPipeline(smokePipe); p0.setBindGroup(0, smokeBG); p0.draw(3); p0.end();

        const p1 = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0, b: 0.0, a: 0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p1.setPipeline(mainPipe); p1.setBindGroup(0, mainBG); p1.draw(3);
        p1.setPipeline(shardPipe); p1.setBindGroup(0, shardBG); p1.draw(6, shardCount);
        p1.end();
      },
    });
  } catch (e) { console.warn("Study 35 GPU load failed:", e); }

  // Study 37 (id=36): Magenta Chasm Eye (CD-37: half-res ping-pong volumetric storm clouds,
  // bloomMask MRT, concave stretched obsidian-sinew web canopy, braided catenary tendons,
  // serrated gothic spires & basalt shelf, and 1,100+ stars / rising ruby chasm embers)
  try {
    const code = await fetchWgsl("./study_37_magenta_chasm_eye.wgsl");
    const premulBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
    };
    const maskBlend = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
    };
    const addBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
    };
    const fogPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_fog", stdlib: true, label: "s37-chasm-fog" });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, sampleCount: 1, depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s37-chasm-main",
    });
    const patchPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_patch", fsEntry: "fs_patch", stdlib: true, sampleCount: 1, depth: false,
      targets: [{ format: stage.sceneFormat, blend: premulBlend }, { format: "r8unorm", blend: maskBlend }],
      label: "s37-chasm-patch",
    });
    const tendonPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_tendon", fsEntry: "fs_tendon", stdlib: true, sampleCount: 1, depth: false,
      targets: [{ format: stage.sceneFormat, blend: premulBlend }, { format: "r8unorm", blend: maskBlend }],
      label: "s37-chasm-tendon",
    });
    const fgPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main", fsEntry: "fs_foreground", stdlib: true, sampleCount: 1, depth: false,
      targets: [{ format: stage.sceneFormat, blend: premulBlend }, { format: "r8unorm", blend: maskBlend }],
      label: "s37-chasm-fg",
    });
    const sparkPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_spark", fsEntry: "fs_spark", stdlib: true, sampleCount: 1, depth: false,
      targets: [{ format: stage.sceneFormat, blend: addBlend }, { format: "r8unorm", blend: addBlend }],
      label: "s37-chasm-spark",
    });

    // Deterministic PRNG for procedural gothic chasm geometry
    let rngS = 0x37a9c15d;
    const rng = () => {
      rngS ^= rngS << 13; rngS ^= rngS >>> 17; rngS ^= rngS << 5;
      return ((rngS >>> 0) % 1000000) / 1000000;
    };

    const EYE = [0.004, 0.124];
    const patchArr = [];
    const tendonArr = [];
    const sparkArr = [];

    const pushPatch = (p00, p10, p01, p11, depth, seed, sagX, sagY, pullA, pullB, opacity, tintMode) => {
      patchArr.push(
        p00[0], p00[1], depth, seed,
        p10[0], p10[1], sagX, sagY,
        p01[0], p01[1], pullA, pullB,
        p11[0], p11[1], opacity, tintMode
      );
    };
    const pushSeg = (ax, ay, bx, by, r0, r1, depth, kind, seed, t0, t1, glowBias) => {
      tendonArr.push(ax, ay, bx, by, r0, r1, depth, kind, seed, t0, t1, glowBias);
    };
    const pushCubic = (p0, p1, p2, p3, rStart, rEnd, steps, depth, kind, seed, glowBias, wig = 0.0) => {
      let prev = p0;
      for (let i = 1; i <= steps; i++) {
        const s = i / steps;
        const m = 1 - s;
        let x = m * m * m * p0[0] + 3 * m * m * s * p1[0] + 3 * m * s * s * p2[0] + s * s * s * p3[0];
        let y = m * m * m * p0[1] + 3 * m * m * s * p1[1] + 3 * m * s * s * p2[1] + s * s * s * p3[1];
        if (wig > 0 && i < steps) {
          x += Math.sin(s * 17.0 + seed * 31.0) * wig * Math.sin(s * Math.PI);
          y += Math.cos(s * 13.0 + seed * 19.0) * wig * Math.sin(s * Math.PI);
        }
        // Hyperbolic organic shoulder flare: thick sculpted vault roots tapering to needle tips!
        const taper = kind === 0.0 ? 0.48 : 0.72;
        const ra = rStart + (rEnd - rStart) * Math.pow((i - 1) / steps, taper);
        const rb = rStart + (rEnd - rStart) * Math.pow(s, taper);
        pushSeg(prev[0], prev[1], x, y, ra, rb, depth, kind, seed, (i - 1) / steps, s, glowBias);
        prev = [x, y];
      }
    };
    const pushQuadCurve = (p0, p1, p2, r0, r1, steps, depth, kind, seed, glowBias) => {
      let prev = p0;
      for (let i = 1; i <= steps; i++) {
        const s = i / steps;
        const m = 1 - s;
        const x = m * m * p0[0] + 2 * m * s * p1[0] + s * s * p2[0];
        const y = m * m * p0[1] + 2 * m * s * p1[1] + s * s * p2[1];
        const midW = 1.0 - 0.35 * Math.sin(s * Math.PI);
        const ra = (r0 + (r1 - r0) * ((i - 1) / steps)) * midW;
        const rb = (r0 + (r1 - r0) * s) * midW;
        pushSeg(prev[0], prev[1], x, y, ra, rb, depth, kind, seed, (i - 1) / steps, s, glowBias);
        prev = [x, y];
      }
    };
    const pushSpark = (x, y, phase, sz, r, g, b, kind) => {
      sparkArr.push(x, y, phase, sz, r, g, b, kind);
    };

    // 1. Concave frayed dark obsidian-sinew wing sheets clinging strictly around hero corner arms!
    // No boxy top horizontal sheet or rectangular inner eye frame — open dramatic sky & curved vault!
    pushPatch([-0.088, 0.212], [-0.365, 0.445], [-0.112, 0.082], [-0.365, 0.058], 0.22, 1.3, 0.044, -0.020, 0.042, 0.032, 0.78, 0.65);
    pushPatch([0.086, 0.215], [0.340, 0.480], [0.104, 0.092], [0.365, 0.102], 0.16, 4.1, -0.048, -0.018, 0.046, 0.028, 0.80, 0.72);
    pushPatch([-0.108, 0.082], [-0.365, 0.055], [-0.072, -0.042], [-0.355, -0.285], 0.20, 5.4, 0.044, 0.032, 0.032, 0.030, 0.76, 0.68);
    pushPatch([0.100, 0.095], [0.365, 0.095], [0.068, -0.035], [0.355, -0.255], 0.18, 6.8, -0.046, 0.028, 0.030, 0.030, 0.78, 0.70);

    // 2. Sculpted organic concave sinew vaults flaring smoothly past circular eye shoulders!
    // Wide tapered obsidian roots curving radially out from circular collar (ZERO boxy rectangle!).
    const heroArms = [
      // NW Great Sweeping Vault
      [[-0.044, 0.184], [-0.125, 0.258], [-0.242, 0.362], [-0.365, 0.485], 0.0290, 0.0024, 0.06, 0.90],
      [[-0.068, 0.168], [-0.168, 0.225], [-0.278, 0.312], [-0.365, 0.405], 0.0215, 0.0018, 0.10, 0.82],
      [[-0.042, 0.194], [-0.118, 0.288], [-0.205, 0.388], [-0.295, 0.505], 0.0155, 0.0012, 0.20, 0.70],
      // NE Tallest Sweeping Spire Vault cutting diagonally across moody dark-violet thunderheads!
      [[0.052, 0.184], [0.128, 0.268], [0.215, 0.380], [0.332, 0.515], 0.0345, 0.0030, 0.04, 1.00],
      [[0.072, 0.168], [0.168, 0.250], [0.258, 0.348], [0.365, 0.468], 0.0245, 0.0022, 0.06, 0.88],
      [[0.082, 0.148], [0.182, 0.202], [0.282, 0.258], [0.365, 0.312], 0.0165, 0.0016, 0.12, 0.85],
      // W Sweeping Side Blades
      [[-0.072, 0.116], [-0.172, 0.094], [-0.272, 0.068], [-0.365, 0.052], 0.0205, 0.0020, 0.08, 0.84],
      [[-0.068, 0.096], [-0.175, 0.040], [-0.280, -0.022], [-0.365, -0.078], 0.0225, 0.0024, 0.06, 0.86],
      [[-0.058, 0.078], [-0.162, -0.022], [-0.266, -0.105], [-0.365, -0.182], 0.0155, 0.0014, 0.14, 0.78],
      // E Mid-Right Sweeping Blades
      [[0.078, 0.118], [0.178, 0.112], [0.276, 0.120], [0.365, 0.132], 0.0210, 0.0022, 0.06, 0.88],
      [[0.074, 0.098], [0.182, 0.048], [0.280, -0.004], [0.365, -0.055], 0.0218, 0.0022, 0.05, 0.84],
      [[0.062, 0.080], [0.162, -0.016], [0.266, -0.092], [0.365, -0.162], 0.0158, 0.0014, 0.14, 0.78],
      // SW Massive Gnarled Buttress Vaults
      [[-0.032, 0.068], [-0.112, -0.036], [-0.224, -0.164], [-0.355, -0.295], 0.0305, 0.0032, 0.03, 0.96],
      [[-0.052, 0.056], [-0.142, -0.076], [-0.240, -0.212], [-0.325, -0.355], 0.0212, 0.0020, 0.09, 0.82],
      // SE Sweeping Arch Buttress Vaults
      [[0.042, 0.068], [0.126, -0.036], [0.228, -0.162], [0.355, -0.305], 0.0290, 0.0030, 0.04, 0.92],
      [[0.062, 0.056], [0.150, -0.074], [0.236, -0.214], [0.315, -0.365], 0.0205, 0.0018, 0.10, 0.80],
    ];
    for (let i = 0; i < heroArms.length; i++) {
      const [p0, p1, p2, p3, r0, r1, dep, gb] = heroArms[i];
      pushCubic(p0, p1, p2, p3, r0, r1, 18, dep, 0.0, i * 1.37 + 0.5, gb, 0.0030);
      const off = (i % 2 === 0 ? 1 : -1) * 0.0085;
      pushCubic(
        [p0[0] + off, p0[1] - off * 0.6],
        [p1[0] - off * 1.3, p1[1] + off],
        [p2[0] + off * 1.1, p2[1] - off * 0.7],
        [p3[0] + off * 0.35, p3[1] + off * 0.35],
        r0 * 0.50, r1 * 0.60, 16, dep + 0.02, 1.0, i * 2.13 + 3.1, gb * 0.82, 0.0040
      );
      if (i < 12) {
        const bx = p2[0], by = p2[1];
        const dirX = p3[0] - p1[0], dirY = p3[1] - p1[1];
        const len = Math.hypot(dirX, dirY) || 1;
        const side = (i % 2 === 0 ? 1 : -1);
        const nx = -dirY / len * side, ny = dirX / len * side;
        const tip = [bx + (dirX / len * 0.10 + nx * 0.052), by + (dirY / len * 0.10 + ny * 0.052)];
        pushQuadCurve([bx, by], [bx + nx * 0.022, by + ny * 0.022], tip, r0 * 0.32, 0.0006, 8, dep + 0.05, 1.0, i * 3.7 + 7.2, 0.68);
      }
    }

    // 3. Asymmetric slender obsidian roots plunging into the fiery ruby abyss (no uniform ladder spacing!).
    const roots = [
      [[-0.095, 0.005], [-0.132, -0.140], [-0.156, -0.290], [-0.185, -0.435], 0.0056, 0.0018],
      [[-0.022, 0.016], [-0.042, -0.132], [-0.036, -0.285], [-0.032, -0.425], 0.0074, 0.0022],
      [[0.048, 0.014], [0.072, -0.128], [0.088, -0.282], [0.098, -0.425], 0.0068, 0.0020],
      [[0.118, 0.004], [0.165, -0.138], [0.205, -0.278], [0.238, -0.405], 0.0048, 0.0014],
    ];
    for (let i = 0; i < roots.length; i++) {
      const [p0, p1, p2, p3, r0, r1] = roots[i];
      pushCubic(p0, p1, p2, p3, r0, r1, 14, 0.16 + (i % 2) * 0.06, 3.0, i * 4.1 + 1.1, 0.85, 0.0045);
    }

    // 4. Pinched concave hyperbolic arches sweeping around the circular eye socket (NO flat box bars!).
    const archWebs = [
      // Four primary concave diagonal swoops cradling the eye cavity organically
      [[-0.145, 0.258], [-0.028, 0.194], [0.004, 0.186], [0.148, 0.272], 0.0115, 0.0135],
      [[-0.168, 0.052], [-0.052, 0.062], [0.032, 0.064], [0.172, 0.062], 0.0108, 0.0118],
      [[-0.138, 0.252], [-0.066, 0.142], [-0.068, 0.096], [-0.158, 0.036], 0.0118, 0.0105],
      [[0.142, 0.264], [0.074, 0.146], [0.076, 0.098], [0.164, 0.046], 0.0126, 0.0112],
      // Swept inner pinched catenary swoops pulling tightly around the dark eye throat
      [[-0.215, 0.318], [-0.078, 0.205], [0.082, 0.210], [0.222, 0.342], 0.0068, 0.0076],
      [[-0.225, -0.025], [-0.068, 0.054], [0.074, 0.054], [0.228, -0.018], 0.0064, 0.0070],
      [[-0.218, 0.292], [-0.082, 0.128], [-0.080, 0.112], [-0.208, -0.042], 0.0066, 0.0062],
      [[0.224, 0.318], [0.088, 0.130], [0.086, 0.114], [0.216, -0.034], 0.0072, 0.0066],
    ];
    for (let i = 0; i < archWebs.length; i++) {
      const [p0, p1, p2, p3, r0, r1] = archWebs[i];
      pushCubic(p0, p1, p2, p3, r0, r1, 14, 0.08 + (i >= 4 ? 0.08 : 0.0), 4.0, i * 2.7 + 4.3, 1.15, 0.0025);
    }
    // Delicate swirling spiral tendril fibers wrapping tightly around the circular socket throat.
    const spiralCount = 16;
    for (let i = 0; i < spiralCount; i++) {
      const a0 = (i / spiralCount) * Math.PI * 2 + 0.21;
      const a1 = a0 + 0.62;
      const rIn = 0.056 + (i % 3) * 0.014;
      const rOut = rIn + 0.058 + (i % 2) * 0.022;
      const p0 = [EYE[0] + Math.cos(a0) * rIn, EYE[1] + Math.sin(a0) * rIn];
      const p1 = [EYE[0] + Math.cos(a0 + 0.28) * (rIn * 1.12), EYE[1] + Math.sin(a0 + 0.28) * (rIn * 1.12)];
      const p2 = [EYE[0] + Math.cos(a1) * rOut, EYE[1] + Math.sin(a1) * rOut];
      pushQuadCurve(p0, p1, p2, 0.0052 - (i % 3) * 0.0010, 0.0012, 8, 0.14 + (i % 2) * 0.05, 4.0, i * 3.1 + 8.5, 1.22);
    }

    // 5. Delicate taut catenary cross-web silk cables linking outer arms.
    const catenaryPairs = [
      [[-0.25, 0.36], [0.22, 0.38], 0.095, 0.0010],
      [[-0.18, 0.27], [0.16, 0.29], 0.058, 0.0012],
      [[-0.31, 0.42], [-0.30, 0.08], 0.072, 0.0010],
      [[0.29, 0.40], [0.30, 0.11], 0.068, 0.0011],
      [[-0.24, 0.07], [-0.22, -0.19], 0.042, 0.0009],
      [[0.24, 0.09], [0.23, -0.18], 0.045, 0.0010],
      [[-0.22, -0.18], [-0.04, -0.34], 0.042, 0.0010],
      [[0.22, -0.17], [0.03, -0.33], 0.042, 0.0010],
    ];
    for (let i = 0; i < catenaryPairs.length; i++) {
      const [a, b, sag, rw] = catenaryPairs[i];
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5 - sag];
      pushQuadCurve(a, mid, b, rw, rw * 0.9, 10, 0.24, 2.0, i * 2.9 + 9.0, 0.90);
    }

    // Fine lacy radial web hairs crossing outer sky gaps.
    for (let i = 0; i < 38; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const rIn = 0.085 + rng() * 0.14;
      const ang = (rng() - 0.5) * 1.9 + (side > 0 ? 0.0 : Math.PI);
      const a = [EYE[0] + Math.cos(ang) * rIn, EYE[1] + Math.sin(ang) * rIn];
      const rOut = rIn + 0.08 + rng() * 0.16;
      const b = [EYE[0] + Math.cos(ang + (rng() - 0.5) * 0.25) * rOut, EYE[1] + Math.sin(ang + (rng() - 0.5) * 0.25) * rOut];
      const m = [(a[0] + b[0]) * 0.5 + (rng() - 0.5) * 0.025, (a[1] + b[1]) * 0.5 - 0.014 - rng() * 0.018];
      pushQuadCurve(a, m, b, 0.00095 + rng() * 0.00065, 0.00040, 5, 0.18 + rng() * 0.20, 2.0, rng() * 40.0, 0.72 + rng() * 0.40);
    }

    // 6. Crisp sky stars, rising fiery ruby chasm embers, streaks & magenta web motes!
    for (let i = 0; i < 420; i++) {
      const inUL = rng() < 0.78;
      const x = inUL ? (-0.34 + rng() * 0.31) : ((rng() - 0.5) * 0.67);
      const y = inUL ? (0.18 + Math.pow(rng(), 0.72) * 0.32) : (0.30 + rng() * 0.20);
      const mag = Math.pow(rng(), 3.2);
      const sz = 0.0007 + mag * 0.0019;
      const lum = 0.42 + mag * 2.8;
      const cool = rng();
      pushSpark(x, y, rng(), sz, (0.68 + cool * 0.28) * lum, (0.72 + cool * 0.22) * lum, (1.02 + cool * 0.32) * lum, 0.0);
    }
    for (let i = 0; i < 280; i++) {
      const x = (rng() - 0.5) * 0.38 * Math.pow(rng(), 0.68);
      const mag = Math.pow(rng(), 2.2);
      const sz = 0.0012 + mag * 0.0032;
      const lum = 1.05 + mag * 3.4;
      pushSpark(x, -0.35, rng(), sz, lum, 0.0, 0.03 * lum, 1.0);
    }
    for (let i = 0; i < 220; i++) {
      const a = rng() * Math.PI * 2;
      const rr = 0.072 + Math.pow(rng(), 0.85) * 0.20;
      const x = EYE[0] + Math.cos(a) * rr;
      const y = EYE[1] + Math.sin(a) * rr * 1.1;
      const mag = Math.pow(rng(), 2.8);
      const sz = 0.0009 + mag * 0.0020;
      const lum = 0.72 + mag * 2.6;
      pushSpark(x, y, rng(), sz, 1.15 * lum, 0.04 * lum, 0.58 * lum, 2.0);
    }
    for (let i = 0; i < 42; i++) {
      const x = (rng() - 0.5) * 0.26;
      const sz = 0.0022 + rng() * 0.0028;
      const lum = 1.3 + rng() * 2.2;
      pushSpark(x, -0.36, rng(), sz, lum, 0.0, 0.02 * lum, 3.0);
    }
    // Kind 4: Tiny pinpoint glowing ruby magma embers nestled across the dark wet basalt shelf!
    const floorSpots = [
      [-0.272, -0.452, 0.0065, 2.4], [-0.155, -0.456, 0.0052, 2.8], [-0.086, -0.468, 0.0070, 3.2],
      [-0.048, -0.464, 0.0058, 2.6], [-0.024, -0.470, 0.0046, 2.2], [0.042, -0.466, 0.0052, 2.5],
      [-0.192, -0.448, 0.0044, 1.9], [-0.118, -0.462, 0.0040, 2.1], [0.006, -0.458, 0.0042, 2.3],
    ];
    for (const [fx, fy, fsz, flum] of floorSpots) {
      pushSpark(fx, fy, rng(), fsz, flum, 0.0, 0.025 * flum, 4.0);
    }
    for (let i = 0; i < 24; i++) {
      const x = -0.30 + rng() * 0.44;
      const y = -0.49 + rng() * 0.05;
      const mag = Math.pow(rng(), 2.2);
      pushSpark(x, y, rng(), 0.0018 + mag * 0.0028, 1.4 + mag * 2.2, 0.0, 0.03, 4.0);
    }

    const patchCount = patchArr.length / 16;
    const tendonCount = tendonArr.length / 12;
    const sparkCount = sparkArr.length / 8;

    const patchBuf = stage.createStorageBuffer(patchArr.length * 4, new Float32Array(patchArr));
    const tendonBuf = stage.createStorageBuffer(tendonArr.length * 4, new Float32Array(tendonArr));
    const sparkBuf = stage.createStorageBuffer(sparkArr.length * 4, new Float32Array(sparkArr));

    let smokeTarget = null;
    let smokeW = 0, smokeH = 0;
    let cachedU = null;
    let bgPatch = null, bgTendon = null, bgFg = null, bgSpark = null;

    registry.set(36, {
      gpu: [512, 762],
      gpuHi: [774, 1152],
      evalSize: [386, 576],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0028,
        bloomMaskMrt: true,
        anamorphicGlare: 0.06,
        bloomThreshold: 0.96,
        bloomStrength: 0.22,
        caStrength: 0.00045,
        exposure: 1.0,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf, w, h) {
        const sw = Math.max(16, Math.round((w || 512) * 0.5));
        const sh = Math.max(16, Math.round((h || 762) * 0.5));
        if (!smokeTarget || smokeW !== sw || smokeH !== sh) {
          smokeTarget?.destroy();
          smokeTarget = stage.createSmokeTarget(0.5);
          smokeW = smokeTarget.width;
          smokeH = smokeTarget.height;
          smokeTarget.clear(enc, { r: 0, g: 0, b: 0, a: 0 });
          cachedU = null;
        }
        const fogRead = smokeTarget.readView;
        const fogWrite = smokeTarget.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          bgPatch = dev.createBindGroup({
            layout: patchPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 3, resource: { buffer: patchBuf } },
            ],
          });
          bgTendon = dev.createBindGroup({
            layout: tendonPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 4, resource: { buffer: tendonBuf } },
            ],
          });
          bgFg = dev.createBindGroup({
            layout: fgPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          bgSpark = dev.createBindGroup({
            layout: sparkPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 5, resource: { buffer: sparkBuf } },
            ],
          });
        }
        const bgFog = dev.createBindGroup({
          layout: fogPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uBuf } },
            { binding: 1, resource: stage.sampler },
            { binding: 2, resource: fogRead },
          ],
        });
        const fp = enc.beginRenderPass({
          colorAttachments: [{ view: fogWrite, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        });
        fp.setPipeline(fogPipe); fp.setBindGroup(0, bgFog); fp.draw(3); fp.end();
        smokeTarget.swap();

        const bgMain = dev.createBindGroup({
          layout: mainPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uBuf } },
            { binding: 1, resource: stage.sampler },
            { binding: 2, resource: smokeTarget.readView },
          ],
        });
        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0002, b: 0.0007, a: 1.0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 } },
          ],
        });
        p.setPipeline(mainPipe); p.setBindGroup(0, bgMain); p.draw(3);
        p.setPipeline(patchPipe); p.setBindGroup(0, bgPatch); p.draw(8 * 8 * 6, patchCount);
        p.setPipeline(tendonPipe); p.setBindGroup(0, bgTendon); p.draw(6, tendonCount);
        p.setPipeline(fgPipe); p.setBindGroup(0, bgFg); p.draw(3);
        p.setPipeline(sparkPipe); p.setBindGroup(0, bgSpark); p.draw(6, sparkCount);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 37 GPU load failed:", e); }

  // Study 38 (id=37): Glacier Star Grasp (MRT r8unorm bloom mask + subtle anamorphic glare + vc_eval_diff-safe evalSize)
  try {
    const code = await fetchWgsl("./study_38_glacier_star_grasp.wgsl");
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s38-star-grasp-mrt",
    });
    let cachedU = null, mainBG = null;
    registry.set(37, {
      gpu: [640, 746],
      gpuHi: [926, 1080],
      evalSize: [444, 518],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0020,
        bloomMaskMrt: true,
        bloomThreshold: 1.75,
        bloomStrength: 0.16,
        anamorphicGlare: 0.11,
        caStrength: 0.00020,
        exposure: 1.05,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
        }
        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00014, g: 0.00020, b: 0.00038, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(mainPipe); p.setBindGroup(0, mainBG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 38 GPU load failed:", e); }
  // Study 39 (id=38): Prismatic Drift Form (half-res smoke wake + full-res MRT r8unorm bloom mask + instanced spectral prism shards)
  try {
    const code = await fetchWgsl("./study_39_prismatic_drift_form.wgsl");
    const smokePipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_smoke", stdlib: true, label: "s39-smoke" });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s39-drift-form-mrt",
    });
    const prismPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_prism",
      fsEntry: "fs_prism",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [
        {
          format: stage.sceneFormat,
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
          },
        },
        {
          format: "r8unorm",
          blend: {
            color: { srcFactor: "one", dstFactor: "one", operation: "max" },
            alpha: { srcFactor: "one", dstFactor: "one", operation: "max" },
          },
        },
      ],
      label: "s39-prism-shards-mrt",
    });

    // Deterministic PRNG seeding ~384 wind-aligned prism shards, light needles, and micro flecks.
    let s39Seed = 0x39d71f7a >>> 0;
    const rand39 = () => {
      s39Seed = (Math.imul(s39Seed, 1664525) + 1013904223) >>> 0;
      return s39Seed / 4294967296;
    };
    const shardCount = 384;
    const shardData = new Float32Array(shardCount * 12);
    const lerp39 = (a, b, t) => a + (b - a) * t;
    for (let i = 0; i < shardCount; i++) {
      const b = i * 12;
      let ax = 0.5, ay = 0.5, angOff = 0, speedCyc = 1;
      let lenP = 0.03, widP = 0.004, phase = rand39(), hue = rand39();
      let drift = 0.035, inten = 1.6, bloomW = 0.7, kind = 0;

      if (i < 54) {
        // Zone A: head crown & right temple/jaw encrustation (compact so face stays dark!)
        const isCrown = i < 24;
        if (isCrown) {
          ax = 0.475 + rand39() * 0.105;
          ay = 0.095 + rand39() * 0.042;
          kind = rand39() < 0.70 ? 1 : 0;
          lenP = 0.012 + rand39() * 0.022;
          widP = 0.0012 + rand39() * 0.0020;
          inten = 1.45 + rand39() * 1.25;
          hue = 0.50 + rand39() * 0.35;
        } else {
          const ang = -0.80 + rand39() * 2.35;
          ax = 0.502 + Math.cos(ang) * (0.056 + rand39() * 0.018);
          ay = 0.150 + Math.sin(ang) * (0.042 + rand39() * 0.018);
          kind = rand39() < 0.48 ? 2 : 0;
          lenP = 0.006 + rand39() * 0.012;
          widP = 0.0012 + rand39() * 0.0020;
          inten = 1.65 + rand39() * 1.45;
          hue = rand39();
        }
        angOff = (rand39() - 0.5) * 0.14;
        drift = 0.008 + rand39() * 0.012;
      } else if (i < 164) {
        // Zone B: chest sternum & shoulder spectral prism shards shining through slate-rose mist
        const u = rand39();
        const v = (rand39() - 0.5);
        ax = lerp39(0.28, 0.72, u) + v * 0.05;
        ay = lerp39(0.285, 0.45, u) + v * 0.10;
        kind = rand39() < 0.28 ? 1 : (rand39() < 0.76 ? 0 : 2);
        lenP = kind === 1 ? (0.022 + rand39() * 0.044) : (0.010 + rand39() * 0.024);
        widP = kind === 1 ? (0.0011 + rand39() * 0.0020) : (0.0018 + rand39() * 0.0034);
        inten = kind === 1 ? (0.85 + rand39() * 0.85) : (1.85 + rand39() * 1.85);
        hue = rand39();
        angOff = (rand39() - 0.5) * 0.12;
        drift = 0.018 + rand39() * 0.030;
        speedCyc = rand39() < 0.6 ? 1 : 2;
      } else if (i < 228) {
        // Zone C: right arm / wing smoky white wisps & crisp iridescent upper-shoulder shards
        const u = rand39();
        const v = (rand39() - 0.5);
        ax = lerp39(0.54, 0.94, u) + v * 0.045;
        ay = lerp39(0.32, 0.62, u) + v * 0.11;
        kind = rand39() < 0.48 ? 1 : (rand39() < 0.84 ? 0 : 2);
        lenP = kind === 1 ? (0.024 + rand39() * 0.050) : (0.012 + rand39() * 0.026);
        widP = kind === 1 ? (0.0011 + rand39() * 0.0020) : (0.0016 + rand39() * 0.0030);
        inten = kind === 1 ? (0.72 + rand39() * 0.78) : (1.70 + rand39() * 1.65);
        hue = rand39() < 0.45 ? (0.46 + rand39() * 0.22) : (rand39() < 0.78 ? (0.76 + rand39() * 0.22) : (rand39() * 0.22));
        angOff = (rand39() - 0.5) * 0.10;
        drift = 0.032 + rand39() * 0.046;
        speedCyc = rand39() < 0.5 ? 1 : 2;
      } else if (i < 276) {
        // Zone D: hanging left arm & graceful wind-dissolved skeletal fingers
        const isHand = i >= 246;
        if (isHand) {
          ax = 0.185 + rand39() * 0.095;
          ay = 0.605 + rand39() * 0.105;
          kind = rand39() < 0.60 ? 2 : 0;
          lenP = 0.005 + rand39() * 0.011;
          widP = 0.0009 + rand39() * 0.0016;
          inten = 1.25 + rand39() * 1.25;
          drift = 0.008 + rand39() * 0.012;
        } else {
          const u = rand39();
          ax = lerp39(0.132, 0.195, u) + (rand39() - 0.5) * 0.028;
          ay = lerp39(0.35, 0.59, u) + (rand39() - 0.5) * 0.03;
          kind = rand39() < 0.6 ? 0 : 2;
          lenP = 0.009 + rand39() * 0.020;
          widP = 0.0012 + rand39() * 0.0022;
          inten = 1.55 + rand39() * 1.45;
          drift = 0.014 + rand39() * 0.018;
        }
        hue = rand39();
        angOff = (rand39() - 0.5) * 0.18;
      } else {
        // Zone E: cohesive lower torso / bridged hip-to-leg trailing scarlet-amber-magenta + emerald accents
        const u = rand39();
        const isFrontEdge = rand39() < 0.62;
        ax = (isFrontEdge ? lerp39(0.28, 0.64, u) : lerp39(0.46, 0.86, u)) + (rand39() - 0.5) * 0.07;
        ay = lerp39(0.46, 0.93, u) + (rand39() - 0.5) * 0.05;
        kind = rand39() < 0.56 ? 0 : (rand39() < 0.86 ? 2 : 1);
        lenP = kind === 1 ? (0.020 + rand39() * 0.038) : (0.010 + rand39() * 0.024);
        widP = 0.0013 + rand39() * 0.0026;
        inten = 1.95 + rand39() * 1.95;
        if (isFrontEdge) {
          const rH = rand39();
          hue = rH < 0.44 ? (rH * 0.25) : (rH < 0.72 ? (0.86 + rand39() * 0.14) : (0.36 + rand39() * 0.18));
        } else {
          hue = 0.44 + rand39() * 0.48;
        }
        angOff = (rand39() - 0.5) * 0.14;
        drift = 0.020 + rand39() * 0.032;
        speedCyc = rand39() < 0.65 ? 1 : 2;
      }

      shardData[b + 0] = ax;
      shardData[b + 1] = ay;
      shardData[b + 2] = angOff;
      shardData[b + 3] = speedCyc;
      shardData[b + 4] = lenP;
      shardData[b + 5] = widP;
      shardData[b + 6] = phase;
      shardData[b + 7] = hue % 1.0;
      shardData[b + 8] = drift;
      shardData[b + 9] = inten;
      shardData[b + 10] = kind === 1 ? 0.62 : (0.72 + rand39() * 0.28);
      shardData[b + 11] = kind;
    }
    const shardBuf = stage.createStorageBuffer(shardData.byteLength, shardData);
    let smoke = null, cachedU = null, cachedSmokeV = null, smokeBG = null, mainBG = null, prismBG = null;

    registry.set(38, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [358, 636],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0068,
        bloomMaskMrt: true,
        bloomThreshold: 0.74,
        bloomStrength: 0.36,
        anamorphicGlare: 0.025,
        caStrength: 0.00045,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const sw = Math.max(16, Math.round(rw * 0.5));
        const sh = Math.max(16, Math.round(rh * 0.5));
        if (!smoke || smoke.width !== sw || smoke.height !== sh) {
          smoke?.destroy();
          smoke = stage.createSmokeTarget(0.5);
          cachedSmokeV = null;
        }
        const maskView = stage.getBloomMaskView();
        const smokeOut = smoke.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          smokeBG = dev.createBindGroup({
            layout: smokePipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          prismBG = dev.createBindGroup({
            layout: prismPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 3, resource: { buffer: shardBuf } },
            ],
          });
          cachedSmokeV = null;
        }
        if (cachedSmokeV !== smokeOut) {
          cachedSmokeV = smokeOut;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: smokeOut },
            ],
          });
        }
        const p0 = enc.beginRenderPass({
          colorAttachments: [{ view: smokeOut, loadOp: "clear", storeOp: "store", clearValue: { r: 0.017, g: 0.018, b: 0.020, a: 1 } }],
        });
        p0.setPipeline(smokePipe); p0.setBindGroup(0, smokeBG); p0.draw(3); p0.end();

        const p1 = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.011, g: 0.011, b: 0.012, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p1.setPipeline(mainPipe); p1.setBindGroup(0, mainBG); p1.draw(3);
        p1.setPipeline(prismPipe); p1.setBindGroup(0, prismBG); p1.draw(6, shardCount);
        p1.end();
      },
    });
  } catch (e) { console.warn("Study 39 GPU load failed:", e); }

  // Study 41 (id=40): Halftone Marble Bust (2-pass 3D raymarched classical sculpture + crisp scanline halftone + MRT bloom mask)
  try {
    const code = await fetchWgsl("./study_41_halftone_marble_bust.wgsl");
    const bustPipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_bust", stdlib: true, label: "s41-bust-raymarch" });
    const halftonePipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_halftone",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s41-halftone-mrt",
    });
    let cachedU = null, bustBG = null, cachedTexView = null, htBG = null;
    registry.set(40, {
      gpu: [576, 768],
      gpuHi: [900, 1200],
      evalSize: [414, 552],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0014,
        bloomMaskMrt: true,
        bloomThreshold: 2.4,
        bloomStrength: 0.075,
        anamorphicGlare: 0.0,
        caStrength: 0.0,
        exposure: 1.0,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        const bustTarget = stage.getTempTarget("s41-bust", 384, 512, stage.sceneFormat);
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          bustBG = dev.createBindGroup({
            layout: bustPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          cachedTexView = null;
        }
        if (cachedTexView !== bustTarget.view) {
          cachedTexView = bustTarget.view;
          htBG = dev.createBindGroup({
            layout: halftonePipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: bustTarget.view },
              { binding: 2, resource: stage.sampler },
            ],
          });
        }
        const p0 = enc.beginRenderPass({
          colorAttachments: [{ view: bustTarget.view, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        });
        p0.setPipeline(bustPipe); p0.setBindGroup(0, bustBG); p0.draw(3); p0.end();

        const maskView = stage.getBloomMaskView();
        const p1 = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p1.setPipeline(halftonePipe); p1.setBindGroup(0, htBG); p1.draw(3); p1.end();
      },
    });
  } catch (e) { console.warn("Study 41 GPU load failed:", e); }

  // Study 40 (id=39): Cosmic Nebula Vessel (MRT r8unorm bloom mask + instanced starfield & diffraction stars + anamorphic glare)
  try {
    const code = await fetchWgsl("./study_40_cosmic_nebula_vessel.wgsl");
    const addBlend = {
      color: { srcFactor: "one", dstFactor: "one", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
    };
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s40-nebula-vessel-mrt",
    });
    const starPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_stars",
      fsEntry: "fs_stars",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat, blend: addBlend }, { format: "r8unorm", blend: addBlend }],
      label: "s40-nebula-stars",
    });

    // Deterministic seeded PRNG for 820 stars/embers/orbital knots/diffraction spikes
    let seed = 4013907;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const starCount = 1480;
    const starArr = new Float32Array(starCount * 8);
    const pushStar = (idx, x, y, sz, kind, r, g, b, inten) => {
      const o = idx * 8;
      starArr[o] = x; starArr[o + 1] = y; starArr[o + 2] = sz; starArr[o + 3] = kind;
      starArr[o + 4] = r; starArr[o + 5] = g; starArr[o + 6] = b; starArr[o + 7] = inten;
    };
    const inFaceMask = (x, y) => ((x / 0.030) ** 2 + ((y - 0.336) / 0.038) ** 2) < 1.0;
    const bodySegs = [
      [0.0, 0.37, 0.0, 0.41, 0.050],
      [0.0, 0.24, 0.0, 0.02, 0.064],
      [-0.08, 0.23, -0.25, 0.07, 0.020],
      [0.08, 0.23, 0.25, 0.07, 0.020],
      [-0.044, -0.02, -0.038, -0.22, 0.038],
      [-0.038, -0.23, -0.025, -0.43, 0.022],
      [0.040, -0.02, 0.028, -0.22, 0.034],
      [0.028, -0.23, 0.007, -0.39, 0.019],
    ];
    let si = 0;
    // 920 crisp internal body pinpoint stars (excluding shadowed obsidian face mask!)
    while (si < 920) {
      const seg = bodySegs[Math.floor(rnd() * bodySegs.length)];
      const tt = rnd();
      const bx = seg[0] + (seg[2] - seg[0]) * tt;
      const by = seg[1] + (seg[3] - seg[1]) * tt;
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * seg[4] * 1.10;
      const sx = bx + Math.cos(ang) * rad;
      const sy = by + Math.sin(ang) * rad;
      if (inFaceMask(sx, sy)) continue;
      const palettePick = rnd();
      let r = 0.92, g = 0.96, b = 1.18;
      if (palettePick < 0.22) { r = 1.55; g = 0.92; b = 0.38; }
      else if (palettePick < 0.40) { r = 0.52; g = 0.95; b = 1.50; }
      else if (palettePick < 0.52) { r = 1.25; g = 0.48; b = 0.88; }
      pushStar(si++, sx, sy, 0.0008 + rnd() * 0.0018, 0.05 + rnd() * 0.9, r, g, b, 0.42 + Math.pow(rnd(), 2.5) * 3.1);
    }
    // 284 ambient deep-space stars flanking figure (excluding face mask & bottom-right watermark corner)
    while (si < 1204) {
      const x = (rnd() * 2 - 1) * 0.35;
      const y = (rnd() * 2 - 1) * 0.42;
      if (Math.hypot(x / 0.35, y / 0.43) > 1.04) continue;
      if (x > 0.19 && y < -0.22) continue;
      if (inFaceMask(x, y)) continue;
      const pick = rnd();
      const col = pick < 0.32 ? [0.72, 0.92, 1.40] : pick < 0.50 ? [1.30, 0.92, 0.58] : [1.0, 1.0, 1.08];
      pushStar(si++, x, y, 0.0008 + rnd() * 0.0017, 0.05 + rnd() * 0.9, col[0], col[1], col[2], 0.24 + Math.pow(rnd(), 2.6) * 2.1);
    }
    // 164 plume ember motes
    const plumeAnchors = [
      [-0.120, 0.252, 0.088, 0.052, [0.35, 1.15, 1.65]],
      [0.118, 0.262, 0.085, 0.058, [1.85, 0.90, 0.22]],
      [-0.088, -0.100, 0.084, 0.052, [1.90, 0.85, 0.18]],
      [0.092, -0.072, 0.080, 0.050, [0.42, 1.12, 1.55]],
      [-0.264, 0.068, 0.022, 0.016, [2.10, 1.25, 0.32]],
      [0.264, 0.070, 0.022, 0.016, [2.10, 1.25, 0.32]],
      [0.0, 0.398, 0.108, 0.056, [1.25, 0.68, 1.45]],
    ];
    for (let i = 0; i < 164; i++) {
      const a = plumeAnchors[i % plumeAnchors.length];
      const ang = rnd() * Math.PI * 2;
      const rad = Math.pow(rnd(), 0.72);
      const sx = a[0] + Math.cos(ang) * rad * a[2];
      const sy = a[1] + Math.sin(ang) * rad * a[3];
      if (inFaceMask(sx, sy)) { i--; continue; }
      pushStar(
        si++, sx, sy,
        0.0010 + rnd() * 0.0020,
        1.05 + rnd() * 0.9,
        a[4][0], a[4][1], a[4][2],
        0.52 + Math.pow(rnd(), 1.9) * 2.4
      );
    }
    // 50 orbiting head-galaxy knots
    for (let i = 0; i < 50; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 0.008 + Math.pow(rnd(), 1.35) * 0.068;
      const warm = rad < 0.026;
      pushStar(
        si++,
        0.002 + Math.cos(ang) * rad,
        0.382 + Math.sin(ang) * rad * 0.78,
        0.0009 + rnd() * 0.0017,
        2.05 + rnd() * 0.9,
        warm ? 1.85 : 0.75, warm ? 1.45 : 0.92, warm ? 0.80 : 1.55,
        0.8 + rnd() * 1.9
      );
    }
    // 50 orbiting sternum-galaxy knots
    for (let i = 0; i < 50; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 0.010 + Math.pow(rnd(), 1.35) * 0.072;
      const warm = rnd() < 0.70;
      pushStar(
        si++,
        0.001 + Math.cos(ang) * rad,
        0.200 + Math.sin(ang) * rad * 0.66,
        0.0009 + rnd() * 0.0017,
        3.05 + rnd() * 0.9,
        warm ? 1.95 : 0.60, warm ? 1.32 : 1.05, warm ? 0.50 : 1.55,
        0.8 + rnd() * 1.9
      );
    }
    // 12 needle-fine hero 4-point diffraction stars
    const heroStars = [
      [-0.125, -0.145, 0.010, [1.9, 1.5, 0.9], 1.8],
      [0.185, -0.235, 0.011, [1.9, 2.0, 2.3], 2.1],
      [0.092, -0.205, 0.008, [1.3, 1.7, 2.2], 1.7],
      [-0.094, 0.258, 0.012, [1.2, 2.1, 2.6], 2.0],
      [0.088, 0.260, 0.012, [2.4, 1.7, 0.8], 2.1],
      [0.212, 0.125, 0.010, [1.2, 1.9, 2.4], 1.8],
      [0.046, -0.048, 0.011, [1.2, 2.1, 2.5], 2.0],
      [-0.038, -0.228, 0.009, [2.1, 1.3, 1.6], 1.6],
      [-0.195, -0.035, 0.009, [2.0, 1.4, 0.8], 1.5],
      [0.155, 0.295, 0.009, [2.2, 1.6, 0.9], 1.6],
      [-0.160, 0.305, 0.009, [1.4, 1.8, 2.3], 1.5],
      [-0.036, -0.355, 0.008, [1.4, 1.6, 2.3], 1.6],
    ];
    for (let i = 0; i < heroStars.length && si < starCount; i++) {
      const hs = heroStars[i];
      pushStar(si++, hs[0], hs[1], hs[2], 4.05 + i * 0.05, hs[3][0], hs[3][1], hs[3][2], hs[4]);
    }
    const starBuf = stage.createStorageBuffer(starArr.byteLength, starArr);
    let cachedU = null, mainBG = null, starBG = null;

    registry.set(39, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [476, 476],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0020,
        bloomMaskMrt: true,
        anamorphicGlare: 0.055,
        bloomThreshold: 1.25,
        bloomStrength: 0.18,
        caStrength: 0.00025,
        exposure: 1.06,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          starBG = dev.createBindGroup({
            layout: starPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: starBuf } },
            ],
          });
        }
        const maskView = stage.getBloomMaskView();
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00018, g: 0.00020, b: 0.00046, a: 1.0 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 0.0 } },
          ],
        });
        p.setPipeline(mainPipe); p.setBindGroup(0, mainBG); p.draw(3);
        p.setPipeline(starPipe); p.setBindGroup(0, starBG); p.draw(6, starCount);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 40 GPU load failed:", e); }
  // Study 42 (id=41): Ritual Ring Altar — non-MSAA MRT r8unorm bloom mask + AgX Punchy zero-G/B arterial crimson.
  try {
    const s42Code = await fetchWgsl("./study_42_ritual_ring_altar.wgsl");
    const s42Pipe = stage.createMsaaPipeline(s42Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      label: "s42-ring-altar",
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
    });
    let s42Cached = null, s42BG = null;
    registry.set(41, {
      gpu: [480, 856],
      gpuHi: [718, 1280],
      evalSize: [358, 638],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0045,
        bloomMaskMrt: true,
        bloomThreshold: 0.74,
        bloomStrength: 0.28,
        anamorphicGlare: 0.015,
        caStrength: 0.00035,
        exposure: 1.08,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        const maskView = stage.getBloomMaskView();
        if (s42Cached !== uBuf) {
          s42Cached = uBuf;
          s42BG = dev.createBindGroup({
            layout: s42Pipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(s42Pipe); p.setBindGroup(0, s42BG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 42 GPU load failed:", e); }
  // Study 43 (id=42): Amber Eclipse Strider (CD-43: half-res smokeTarget + r8unorm bloomMaskMrt + AgX Punchy)
  try {
    const code = await fetchWgsl("./study_43_amber_eclipse_strider.wgsl");
    const smokePipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_smoke", stdlib: true, label: "s43-smoke" });
    const mainPipe = stage.createMsaaPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      depth: false,
      sampleCount: 1,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
      label: "s43-eclipse-strider-mrt",
    });
    let smoke = null, cachedU = null, cachedSmokeV = null, smokeBG = null, mainBG = null;
    registry.set(42, {
      gpu: [480, 840],
      gpuHi: [720, 1260],
      evalSize: [360, 630],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.006,
        bloomMaskMrt: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.25,
        anamorphicGlare: 0.03,
        caStrength: 0.0004,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const sw = Math.max(16, Math.round(rw * 0.5));
        const sh = Math.max(16, Math.round(rh * 0.5));
        if (!smoke || smoke.width !== sw || smoke.height !== sh) {
          smoke?.destroy();
          smoke = stage.createSmokeTarget(0.5);
          cachedSmokeV = null;
        }
        const maskView = stage.getBloomMaskView();
        const smokeOut = smoke.writeView;
        if (cachedU !== uBuf) {
          cachedU = uBuf;
          smokeBG = dev.createBindGroup({
            layout: smokePipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          cachedSmokeV = null;
        }
        if (cachedSmokeV !== smokeOut) {
          cachedSmokeV = smokeOut;
          mainBG = dev.createBindGroup({
            layout: mainPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: smokeOut },
            ],
          });
        }
        const p0 = enc.beginRenderPass({
          colorAttachments: [{ view: smokeOut, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0008, g: 0.0042, b: 0.0045, a: 1 } }],
        });
        p0.setPipeline(smokePipe); p0.setBindGroup(0, smokeBG); p0.draw(3); p0.end();

        const p1 = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0008, g: 0.0042, b: 0.0045, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p1.setPipeline(mainPipe); p1.setBindGroup(0, mainBG); p1.draw(3); p1.end();
      },
    });
  } catch (e) { console.warn("Study 43 GPU load failed:", e); }

  // Study 44 (id=43): Crimson Frosted Door — 8-pass depth-dependent frosted-glass PSF pyramid + non-MSAA MRT r8unorm bloom mask + AgX Punchy arterial crimson.
  try {
    const s44Code = await fetchWgsl("./study_44_crimson_frosted_door.wgsl");
    const s44OccPipe = stage.createPipeline(s44Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_occluder",
      stdlib: true,
      label: "s44-occ",
    });
    const s44BlurPipe = stage.createPipeline(s44Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_blur",
      stdlib: true,
      label: "s44-blur",
    });
    const s44DoorPipe = stage.createMsaaPipeline(s44Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_composite_door",
      stdlib: true,
      label: "s44-door",
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
    });
    const s44BlurBufs = Array.from({ length: 6 }, () =>
      dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    );
    let s44Key = "", s44OccBG = null, s44BlurBGs = [], s44DoorBG = null, s44CachedU = null;
    registry.set(43, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [358, 636],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0022,
        bloomMaskMrt: true,
        bloomThreshold: 0.72,
        bloomStrength: 0.18,
        anamorphicGlare: 0.0,
        caStrength: 0.00025,
        exposure: 1.02,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf, w, h) {
        const w1 = Math.max(16, Math.ceil(w / 2)), h1 = Math.max(16, Math.ceil(h / 2));
        const w2 = Math.max(16, Math.ceil(w / 4)), h2 = Math.max(16, Math.ceil(h / 4));
        const w3 = Math.max(16, Math.ceil(w / 8)), h3 = Math.max(16, Math.ceil(h / 8));
        const occT = stage.getTempTarget("s44-occ", w, h);
        const b1h = stage.getTempTarget("s44-b1h", w1, h1);
        const b1T = stage.getTempTarget("s44-b1", w1, h1);
        const b2h = stage.getTempTarget("s44-b2h", w2, h2);
        const b2T = stage.getTempTarget("s44-b2", w2, h2);
        const b3h = stage.getTempTarget("s44-b3h", w3, h3);
        const b3T = stage.getTempTarget("s44-b3", w3, h3);
        const maskView = stage.getBloomMaskView();
        const key = `${w}x${h}`;
        if (s44Key !== key || s44CachedU !== uBuf) {
          s44Key = key;
          s44CachedU = uBuf;
          const blurDefs = [
            [1 / w, 0, 1.35, 0],
            [0, 1 / h1, 1.35, 0],
            [1 / w1, 0, 1.60, 0],
            [0, 1 / h2, 1.60, 0],
            [1 / w2, 0, 1.85, 0],
            [0, 1 / h3, 1.85, 0],
          ];
          const blurSrcs = [occT.view, b1h.view, b1T.view, b2h.view, b2T.view, b3h.view];
          for (let i = 0; i < 6; i++) {
            dev.queue.writeBuffer(s44BlurBufs[i], 0, new Float32Array(blurDefs[i]));
          }
          s44OccBG = dev.createBindGroup({
            layout: s44OccPipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
          s44BlurBGs = blurSrcs.map((srcV, i) =>
            dev.createBindGroup({
              layout: s44BlurPipe.getBindGroupLayout(0),
              entries: [
                { binding: 1, resource: stage.sampler },
                { binding: 6, resource: srcV },
                { binding: 7, resource: { buffer: s44BlurBufs[i] } },
              ],
            })
          );
          s44DoorBG = dev.createBindGroup({
            layout: s44DoorPipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: stage.sampler },
              { binding: 2, resource: occT.view },
              { binding: 3, resource: b1T.view },
              { binding: 4, resource: b2T.view },
              { binding: 5, resource: b3T.view },
            ],
          });
        }
        const passOcc = enc.beginRenderPass({
          colorAttachments: [{ view: occT.view, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 1, b: 0, a: 1 } }],
        });
        passOcc.setPipeline(s44OccPipe); passOcc.setBindGroup(0, s44OccBG); passOcc.draw(3); passOcc.end();

        const blurDsts = [b1h.view, b1T.view, b2h.view, b2T.view, b3h.view, b3T.view];
        for (let i = 0; i < 6; i++) {
          const bp = enc.beginRenderPass({
            colorAttachments: [{ view: blurDsts[i], loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 1, b: 0, a: 1 } }],
          });
          bp.setPipeline(s44BlurPipe); bp.setBindGroup(0, s44BlurBGs[i]); bp.draw(3); bp.end();
        }

        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0005, b: 0.0005, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(s44DoorPipe); p.setBindGroup(0, s44DoorBG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 44 GPU load failed:", e); }

  // Study 45 (id=44): Weeping Slate Bust — non-MSAA MRT r8unorm bloom mask + AgX Punchy zero-G/B arterial crimson.
  try {
    const s45Code = await fetchWgsl("./study_45_weeping_slate_bust.wgsl");
    const s45Pipe = stage.createMsaaPipeline(s45Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      label: "s45-slate-bust",
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
    });
    let s45Cached = null, s45BG = null;
    registry.set(44, {
      gpu: [552, 732],
      gpuHi: [920, 1220],
      evalSize: [368, 488],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0038,
        bloomMaskMrt: true,
        bloomThreshold: 0.72,
        bloomStrength: 0.26,
        anamorphicGlare: 0.025,
        caStrength: 0.0003,
        exposure: 1.06,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        const maskView = stage.getBloomMaskView();
        if (s45Cached !== uBuf) {
          s45Cached = uBuf;
          s45BG = dev.createBindGroup({
            layout: s45Pipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0008, b: 0.0014, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(s45Pipe); p.setBindGroup(0, s45BG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 45 GPU load failed:", e); }

  const BATCH3_SPECS = [
    [30, "./study_31_celestial_veil_halo.wgsl", "s31-veil-halo", [480, 856], [718, 1280], [360, 642]],
    [31, "./study_32_obsidian_veil_bloom.wgsl", "s32-veil-bloom", [512, 856], [766, 1280], [384, 642]],
    [32, "./study_33_astral_void_hand.wgsl", "s33-void-hand", [640, 778], [888, 1080], [444, 540]],
    [33, "./study_34_sapphire_moon_warden.wgsl", "s34-moon-warden", [480, 856], [718, 1280], [360, 642]],
    [34, "./study_35_abyssal_monolith_tear.wgsl", "s35-monolith-tear", [480, 854], [720, 1280], [360, 640]],
    [35, "./study_36_monochrome_moon_mirror.wgsl", "s36-moon-mirror", [480, 876], [702, 1280], [352, 642]],
    [36, "./study_37_magenta_chasm_eye.wgsl", "s37-chasm-eye", [512, 762], [774, 1152], [386, 576]],
    [37, "./study_38_glacier_star_grasp.wgsl", "s38-star-grasp", [640, 746], [926, 1080], [464, 540]],
    [38, "./study_39_prismatic_drift_form.wgsl", "s39-drift-form", [480, 854], [720, 1280], [360, 640]],
    [39, "./study_40_cosmic_nebula_vessel.wgsl", "s40-nebula-vessel", [720, 720], [1024, 1024], [480, 480]],
    [40, "./study_41_halftone_marble_bust.wgsl", "s41-marble-bust", [576, 768], [900, 1200], [450, 600]],
    [41, "./study_42_ritual_ring_altar.wgsl", "s42-ring-altar", [480, 856], [718, 1280], [360, 642]],
    [42, "./study_43_amber_eclipse_strider.wgsl", "s43-eclipse-strider", [480, 840], [720, 1260], [360, 630]],
    [43, "./study_44_crimson_frosted_door.wgsl", "s44-frosted-door", [480, 854], [720, 1280], [360, 640]],
    [44, "./study_45_weeping_slate_bust.wgsl", "s45-slate-bust", [552, 732], [920, 1220], [368, 488]],
  ];
  for (const [id, url, label, gpu, gpuHi, evalSize] of BATCH3_SPECS) {
    if (registry.has(id)) continue;
    try {
      const code = await fetchWgsl(url);
      const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label });
      let cached = null, bg = null;
      registry.set(id, {
        gpu, gpuHi, evalSize,
        postOverride: {
          crtMask: 0,
          grainStrength: 0.004,
          selectiveBloom: true,
          bloomThreshold: 0.85,
          bloomStrength: 0.36,
          caStrength: 0.0005,
          exposure: 1.04,
          agxLook: 1,
        },
        record(enc, sceneView, uBuf) {
          if (cached !== uBuf) {
            cached = uBuf;
            bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          }
          const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0006, a: 0 } }] });
          p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
        },
      });
    } catch (e) { console.warn(`Study ${id + 1} GPU load failed:`, e); }
  }

  // Study 46 (id=45): Arcane Runic Hands — non-MSAA MRT r8unorm bloom mask + electric amethyst AgX Punchy.
  try {
    const s46Code = await fetchWgsl("./study_46_arcane_runic_hands.wgsl");
    const s46Pipe = stage.createMsaaPipeline(s46Code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      label: "s46-runic-hands",
      sampleCount: 1,
      depth: false,
      targets: [{ format: stage.sceneFormat }, { format: "r8unorm" }],
    });
    let s46Cached = null, s46BG = null;
    registry.set(45, {
      gpu: [532, 788],
      gpuHi: [860, 1280],
      evalSize: [394, 582],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0035,
        bloomMaskMrt: true,
        bloomThreshold: 0.98,
        bloomStrength: 0.20,
        anamorphicGlare: 0.025,
        caStrength: 0.0003,
        exposure: 1.04,
        agxLook: 1,
      },
      record(enc, sceneView, uBuf) {
        const maskView = stage.getBloomMaskView();
        if (s46Cached !== uBuf) {
          s46Cached = uBuf;
          s46BG = dev.createBindGroup({
            layout: s46Pipe.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: uBuf } }],
          });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [
            { view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0008, a: 1 } },
            { view: maskView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } },
          ],
        });
        p.setPipeline(s46Pipe); p.setBindGroup(0, s46BG); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 46 GPU load failed:", e); }

  function stripWgslComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  }

  function hasGroup0Binding(cleanWgsl, bindingIdx) {
    const re = new RegExp(`@group\\s*\\(\\s*0\\s*\\)\\s*@binding\\s*\\(\\s*${bindingIdx}\\s*\\)`);
    return re.test(cleanWgsl);
  }

  async function registerDeclarativeStudy(spec) {
    const [id, url, label, gpu, gpuHi, evalSize, opts = {}] = spec;
    if (registry.has(id)) return false;
    const code = await fetchWgsl(url);
    const clean = stripWgslComments(code);
    const rig = stage.createMultiPassRig({
      stdlib: opts.stdlib !== false,
      bloomMaskMrt: opts.bloomMaskMrt,
      selectiveBloom: opts.selectiveBloom,
      receiverMask: opts.receiverMask,
      anamorphicGlare: opts.anamorphicGlare,
      glareAngle: opts.glareAngle,
      bloomThreshold: opts.bloomThreshold,
      bloomStrength: opts.bloomStrength,
      caStrength: opts.caStrength,
      exposure: opts.exposure,
      grainStrength: opts.grainStrength,
      crtMask: opts.crtMask,
      agxEnabled: opts.agxEnabled,
      agxLook: opts.agxLook,
      blueNoise: opts.blueNoise,
      smokeTarget: opts.smokeTarget,
      depthBlurPyramid: opts.depthBlurPyramid,
      msaa: opts.msaa,
      depth: opts.depth,
      pingPong: opts.pingPong,
      maskBlend: opts.maskBlend,
    });

    const basePost = {
      crtMask: 0,
      grainStrength: 0.004,
      ...(opts.bloomMaskMrt ? {} : { selectiveBloom: true }),
      bloomThreshold: 0.85,
      bloomStrength: 0.36,
      caStrength: 0.0005,
      exposure: 1.04,
      agxLook: 1,
      ...(opts.postOverride || {}),
    };
    const postOverride = rig.postOverride(basePost);

    const smokeEntry = opts.smokeEntry || (opts.smokeTarget && /fn\s+fs_smoke\s*\(/.test(clean) ? "fs_smoke" : null);
    const smokePipe = smokeEntry
      ? stage.createPipeline(code, { vsEntry: opts.vsEntry || "vs_main", fsEntry: smokeEntry, stdlib: opts.stdlib !== false, label: `${label}-smoke` })
      : null;
    const blurSrcEntry = opts.blurSrcEntry || (opts.depthBlurPyramid && /fn\s+fs_occluder\s*\(/.test(clean) ? "fs_occluder" : null);
    const blurSrcPipe = blurSrcEntry
      ? stage.createPipeline(code, { vsEntry: opts.vsEntry || "vs_main", fsEntry: blurSrcEntry, stdlib: opts.stdlib !== false, label: `${label}-blur-src` })
      : null;
    const ppEntry = opts.pingPongEntry || null;
    const ppPipe = ppEntry
      ? stage.createPipeline(code, { vsEntry: opts.vsEntry || "vs_main", fsEntry: ppEntry, stdlib: opts.stdlib !== false, label: `${label}-pp` })
      : null;
    const mainPipe = rig.createPipeline(code, {
      vsEntry: opts.vsEntry || "vs_main",
      fsEntry: opts.fsEntry || "fs_main",
      stdlib: opts.stdlib !== false,
      additive: opts.additive,
      blend: opts.blend,
      label,
    });

    const clearColor = opts.clearColor || { r: 0.0004, g: 0.0004, b: 0.0006, a: rig.useMaskMrt ? 1 : 0 };
    const smokeClear = opts.smokeClear || clearColor;
    const blurClear = opts.blurClear || { r: 0, g: 1, b: 0, a: 1 };
    const drawCount = opts.drawCount || 3;
    const instanceCount = opts.instanceCount || 1;
    const warmupSteps = opts.warmupSteps || 0;
    const autoBnDefault = smokePipe && ppPipe ? [5, 6] : (smokePipe || ppPipe ? [3, 4] : (blurSrcPipe ? [5, 6] : [1, 2]));
    const bnBindings = Array.isArray(opts.blueNoiseBindings) && opts.blueNoiseBindings.length === 2
      ? opts.blueNoiseBindings
      : autoBnDefault;
    const bindBn = Boolean(rig.useBlueNoise && hasGroup0Binding(clean, bnBindings[0]) && hasGroup0Binding(clean, bnBindings[1]));

    if (typeof opts.record === "function") {
      registry.set(id, {
        gpu, gpuHi, evalSize, postOverride, multiPass: rig,
        record(enc, sceneView, uBuf, w, h) {
          rig.ensure(w, h);
          opts.record(enc, sceneView, uBuf, w, h, { rig, mainPipe, smokePipe, blurSrcPipe, ppPipe });
        },
      });
      return true;
    }

    let cachedU = null, cachedAuxKey = "", mainBG = null, smokeBG = null, blurSrcBG = null, ppWarmed = false;
    let ppBGs = new WeakMap();
    registry.set(id, {
      gpu, gpuHi, evalSize, postOverride, multiPass: rig,
      record(enc, sceneView, uBuf, w, h) {
        const rw = w || stage.width;
        const rh = h || stage.height;
        const res = rig.ensure(rw, rh);
        const auxParts = [];

        if (cachedU !== uBuf) {
          cachedU = uBuf;
          ppBGs = new WeakMap();
          smokeBG = smokePipe ? dev.createBindGroup({ layout: smokePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] }) : null;
          blurSrcBG = blurSrcPipe ? dev.createBindGroup({ layout: blurSrcPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] }) : null;
          mainBG = null;
        }

        let auxEntries = [];
        if (smokePipe && res.smoke) {
          const smokeOut = res.smoke.writeView;
          const ps = enc.beginRenderPass({ colorAttachments: [{ view: smokeOut, loadOp: "clear", storeOp: "store", clearValue: smokeClear }] });
          ps.setPipeline(smokePipe); ps.setBindGroup(0, smokeBG); ps.draw(3); ps.end();
          auxEntries.push({ binding: 1, resource: stage.sampler }, { binding: 2, resource: smokeOut });
          auxParts.push(`s:${res.smoke.width}x${res.smoke.height}:${smokeOut === res.smoke.readView ? 0 : 1}`);
        }
        if (ppPipe && res.pingPong) {
          const pp = res.pingPong;
          const steps = ppWarmed ? 1 : Math.max(1, warmupSteps);
          if (!ppWarmed) {
            pp.clear(enc, smokeClear);
            ppWarmed = true;
          }
          const ppBGL = ppPipe.getBindGroupLayout(0);
          for (let i = 0; i < steps; i++) {
            const rv = pp.readView;
            let pbg = ppBGs.get(rv);
            if (!pbg) {
              pbg = dev.createBindGroup({
                layout: ppBGL,
                entries: [
                  { binding: 0, resource: stage.sampler },
                  { binding: 1, resource: rv },
                  { binding: 2, resource: { buffer: uBuf } },
                ],
              });
              ppBGs.set(rv, pbg);
            }
            const pa = enc.beginRenderPass({ colorAttachments: [{ view: pp.writeView, loadOp: "clear", storeOp: "store", clearValue: smokeClear }] });
            pa.setPipeline(ppPipe); pa.setBindGroup(0, pbg); pa.draw(3); pa.end();
            pp.swap();
          }
          auxEntries.push({ binding: 1, resource: stage.sampler }, { binding: 2, resource: pp.readView });
          auxParts.push(`p:${pp.width}x${pp.height}:${pp.readView === pp.writeView ? 0 : 1}`);
        }
        if (blurSrcPipe && res.depthBlur) {
          const srcTarget = stage.getTempTarget(`${label}-blur-src`, rw, rh, stage.sceneFormat);
          const pb = enc.beginRenderPass({ colorAttachments: [{ view: srcTarget.view, loadOp: "clear", storeOp: "store", clearValue: blurClear }] });
          pb.setPipeline(blurSrcPipe); pb.setBindGroup(0, blurSrcBG); pb.draw(3); pb.end();
          const views = res.depthBlur.encode(enc, srcTarget.view, rw, rh, opts.blurOpts || {});
          auxEntries.push({ binding: 1, resource: stage.sampler }, { binding: 2, resource: srcTarget.view });
          for (let i = 0; i < views.length; i++) auxEntries.push({ binding: 3 + i, resource: views[i] });
          auxParts.push(`d:${rw}x${rh}:${views.length}`);
        }
        if (bindBn && res.blueNoise) {
          auxEntries.push(...rig.blueNoiseEntries(bnBindings[0], bnBindings[1]));
          auxParts.push("bn");
        }
        const auxKey = auxParts.join("|");
        if (!mainBG || cachedAuxKey !== auxKey || ppPipe) {
          cachedAuxKey = auxKey;
          const entries = [{ binding: 0, resource: { buffer: uBuf } }, ...auxEntries];
          mainBG = dev.createBindGroup({ layout: mainPipe.getBindGroupLayout(0), entries });
        }
        const p = rig.beginScenePass(enc, sceneView, clearColor);
        p.setPipeline(mainPipe);
        p.setBindGroup(0, mainBG);
        p.draw(drawCount, instanceCount);
        p.end();
      },
    });
    return true;
  }

  // Study 58 (id=57): Amber CRT Automaton (B5-E studio env + optical dome + Beer-Lambert, B5-A brushed_gunmetal atlas)
  try {
    const code = await fetchWgsl("./study_58_amber_crt_automaton.wgsl");
    const envRig = stage.createStudioEnvUniforms("amber_crt_lab");
    envRig.update({ preset: "amber_crt_lab" });
    const mdAtlas = stage.bakeMicroDetailAtlas({
      preset: "brushed_gunmetal",
      size: 1024,
      seed: 58,
      scale: 10,
      octaves: 5,
      relief: 0.9,
    });
    const s58Pipe = stage.createPipeline(code, {
      vsEntry: "vs_main",
      fsEntry: "fs_main",
      stdlib: true,
      label: "s58-crt-automaton",
    });
    let s58Cached = null, s58BG = null;
    registry.set(57, {
      gpu: [530, 792],
      gpuHi: [854, 1280],
      evalSize: [392, 586],
      postOverride: {
        crtMask: 0,
        grainStrength: 0.0035,
        selectiveBloom: true,
        bloomThreshold: 0.78,
        bloomStrength: 0.24,
        caStrength: 0.0004,
        exposure: 1.05,
        agxLook: 1,
      },
      studioEnv: envRig,
      microDetailAtlas: mdAtlas,
      record(enc, sceneView, uBuf) {
        if (s58Cached !== uBuf) {
          s58Cached = uBuf;
          s58BG = dev.createBindGroup({
            layout: s58Pipe.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: envRig.gpuBuffer } },
              { binding: 2, resource: mdAtlas.sampler },
              { binding: 3, resource: mdAtlas.heightAoCurvRoughView },
              { binding: 4, resource: mdAtlas.normalAnisoView },
            ],
          });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{
            view: sceneView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.004, g: 0.003, b: 0.002, a: 0 },
          }],
        });
        p.setPipeline(s58Pipe);
        p.setBindGroup(0, s58BG);
        p.draw(3);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 58 GPU load failed:", e); }

  const BATCH4_SPECS = [
    [45, "./study_46_arcane_runic_hands.wgsl", "s46-runic-hands", [532, 788], [860, 1280], [394, 582]],
    [46, "./study_47_crimson_ascension_rift.wgsl", "s47-ascension-rift", [530, 792], [854, 1280], [392, 586]],
    [47, "./study_48_obsidian_halo_sage.wgsl", "s48-halo-sage", [486, 864], [718, 1280], [358, 640]],
    [48, "./study_49_fractured_porcelain_core.wgsl", "s49-porcelain-core", [588, 714], [1052, 1280], [434, 528]],
    [49, "./study_50_starfield_beacon_eyes.wgsl", "s50-starfield-eyes", [486, 864], [718, 1280], [358, 640]],
    [50, "./study_51_obsidian_thorn_mask.wgsl", "s51-thorn-mask", [720, 720], [1024, 1024], [480, 474]],
    [51, "./study_52_opal_warp_torus.wgsl", "s52-opal-torus", [486, 864], [720, 1280], [360, 638]],
    [52, "./study_53_abyssal_jade_idol.wgsl", "s53-jade-idol", [530, 792], [854, 1280], [392, 586]],
    [53, "./study_54_crimson_ring_seraph.wgsl", "s54-ring-seraph", [562, 746], [964, 1280], [416, 552]],
    [54, "./study_55_wireframe_face_mesh.wgsl", "s55-wireframe-mesh", [486, 864], [720, 1280], [360, 638]],
    [55, "./study_56_glitch_ocular_aperture.wgsl", "s56-ocular-aperture", [580, 724], [1026, 1280], [430, 534]],
    [56, "./study_57_storm_vein_sentinel.wgsl", "s57-storm-sentinel", [486, 864], [718, 1280], [358, 640]],
    [57, "./study_58_amber_crt_automaton.wgsl", "s58-crt-automaton", [530, 792], [854, 1280], [392, 586]],
    [58, "./study_59_macro_blood_iris.wgsl", "s59-blood-iris", [720, 720], [1024, 1024], [478, 480]],
    [59, "./study_60_prism_eclipse_angel.wgsl", "s60-prism-eclipse", [580, 724], [1024, 1280], [428, 536]],
  ];
  for (const spec of BATCH4_SPECS) {
    if (registry.has(spec[0])) continue;
    try {
      await registerDeclarativeStudy(spec);
    } catch (e) { console.warn(`Study ${spec[0] + 1} GPU load failed:`, e); }
  }

  return registry;
}
