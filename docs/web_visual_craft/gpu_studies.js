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

  // Study 12 (id=11): Crimson Void Eye
  try {
    const code = await fetchWgsl("./study_12_crimson_void_eye.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s12-eye" });
    let cached = null, bg = null;
    registry.set(11, {
      gpu: [512, 762],
      gpuHi: [768, 1144],
      evalSize: [360, 536],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.004, g: 0.002, b: 0.006, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 12 GPU load failed:", e); }

  // Study 13 (id=12): Relic Compass
  try {
    const code = await fetchWgsl("./study_13_relic_compass.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s13-compass" });
    let cached = null, bg = null;
    registry.set(12, {
      gpu: [504, 896],
      gpuHi: [756, 1344],
      evalSize: [360, 640],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.02, g: 0.004, b: 0.004, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 13 GPU load failed:", e); }

  // Study 14 (id=13): Crimson Crest
  try {
    const code = await fetchWgsl("./study_14_crimson_crest.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s14-crest" });
    let cached = null, bg = null;
    registry.set(13, {
      gpu: [512, 718],
      gpuHi: [768, 1076],
      evalSize: [360, 504],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.002, g: 0.002, b: 0.0025, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 14 GPU load failed:", e); }

  // Study 15 (id=14): Hypnotic Spiral
  try {
    const code = await fetchWgsl("./study_15_hypnotic_spiral.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s15-spiral" });
    let cached = null, bg = null;
    registry.set(14, {
      gpu: [720, 720],
      gpuHi: [1000, 1000],
      evalSize: [480, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.003, g: 0.003, b: 0.003, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 15 GPU load failed:", e); }

  return registry;
}
