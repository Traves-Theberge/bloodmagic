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

  // Study 01 (id=0): Thermal Topographic Bezel
  try {
    const code = await fetchWgsl("./study_01_thermal_bezel.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s01-bezel" });
    let cached = null, bg = null;
    registry.set(0, {
      gpu: [504, 896],
      gpuHi: [756, 1344],
      evalSize: [360, 640],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.005, g: 0.008, b: 0.012, a: 1 } }] });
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

  // Study 02 (id=1): Chromatic Filament Torus (2-pass offscreen HDR torus + 57,344 AA micro-filaments + live pixel-sort waterfall)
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
        p1.setPipeline(hairPipe); p1.setBindGroup(0, hairBG); p1.draw(6, 57344);
        p1.end();

        const p2 = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0005, b: 0.0006, a: 1 } }],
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
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.00018, g: 0.00015, b: 0.00018, a: 1 } }],
        });
        p.setPipeline(scenePipe); p.setBindGroup(0, scnBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 320);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 04 GPU load failed:", e); }

  // Study 06 (id=5): Singularity Plume (3-pass engraved horizon: lensed bg + 36,864 AA streamlines + occluded obsidian iris)
  try {
    const code = await fetchWgsl("./study_06_singularity_plume.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", label: "s06-bg" });
    const streamPipe = stage.createPipeline(code, { vsEntry: "vs_stream", fsEntry: "fs_stream", additive: true, label: "s06-stream" });
    const eyePipe = stage.createPipeline(code, {
      vsEntry: "vs_eye",
      fsEntry: "fs_eye",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s06-eye",
    });
    let cached = null, bgBG = null, streamBG = null, eyeBG = null;
    registry.set(5, {
      gpu: [576, 720],
      gpuHi: [864, 1080],
      evalSize: [384, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          streamBG = dev.createBindGroup({ layout: streamPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          eyeBG = dev.createBindGroup({ layout: eyePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0005, b: 0.0007, a: 1 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(streamPipe); p.setBindGroup(0, streamBG); p.draw(6, 448 * 88);
        p.setPipeline(eyePipe); p.setBindGroup(0, eyeBG); p.draw(6);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 06 GPU load failed:", e); }

  // Study 08 (id=7): Chromatic Caustic Knot (gothic prism refraction + veiled cathedral jewel beads + eclipse throat)
  try {
    const code = await fetchWgsl("./study_08_chromatic_knot.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", label: "s08-bg" });
    const ribPipe = stage.createPipeline(code, { vsEntry: "vs_ribbon", fsEntry: "fs_ribbon", additive: true, label: "s08-ribbons" });
    const beadPipe = stage.createPipeline(code, { vsEntry: "vs_bead", fsEntry: "fs_bead", additive: true, label: "s08-beads" });
    const motePipe = stage.createPipeline(code, { vsEntry: "vs_mote", fsEntry: "fs_mote", additive: true, label: "s08-motes" });
    let cached = null, bgBG = null, ribBG = null, beadBG = null, moteBG = null;
    registry.set(7, {
      gpu: [720, 720],
      gpuHi: [1080, 1080],
      evalSize: [480, 480],
      postOverride: {
        bloomStrength: 0.44,
        bloomThreshold: 0.56,
        caStrength: 0.0018,
        exposure: 1.04,
        grainStrength: 0.0055,
        crtMask: 0.0,
        agxEnabled: true,
        agxLook: 0,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          ribBG = dev.createBindGroup({ layout: ribPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          beadBG = dev.createBindGroup({ layout: beadPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          moteBG = dev.createBindGroup({ layout: motePipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0005, g: 0.0004, b: 0.0006, a: 1 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(ribPipe); p.setBindGroup(0, ribBG); p.draw(6, 5 * 10 * 144);
        p.setPipeline(beadPipe); p.setBindGroup(0, beadBG); p.draw(6, 3 * 5 * 80);
        p.setPipeline(motePipe); p.setBindGroup(0, moteBG); p.draw(6, 112);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 08 GPU load failed:", e); }

  // Study 09 (id=8): Radial Check Vortex ("Blood-Moon Scallop Oculus" — gothic torus vortex + eclipse core)
  try {
    const code = await fetchWgsl("./study_09_radial_check_vortex.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", stdlib: true, label: "s09-vortex" });
    let cached = null, bg = null;
    registry.set(8, {
      gpu: [480, 854],
      gpuHi: [720, 1280],
      evalSize: [360, 640],
      postOverride: {
        bloomStrength: 0.28,
        bloomThreshold: 1.75,
        caStrength: 0.0009,
        grainStrength: 0.004,
        crtMask: 0.0,
        agxLook: 1.0,
      },
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0004, g: 0.0004, b: 0.0005, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 09 GPU load failed:", e); }

  // Study 10 (id=9): Mycelial Dial
  try {
    const code = await fetchWgsl("./study_10_mycelial_dial.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s10-mycelial" });
    let cached = null, bg = null;
    registry.set(9, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.003, g: 0.004, b: 0.006, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      },
    });
  } catch (e) { console.warn("Study 10 GPU load failed:", e); }

  // Study 11 (id=10): Glyph Matrix
  try {
    const code = await fetchWgsl("./study_11_glyph_matrix.wgsl");
    const pipe = stage.createPipeline(code, { vsEntry: "vs_main", fsEntry: "fs_main", label: "s11-glyphs" });
    let cached = null, bg = null;
    registry.set(10, {
      gpu: [720, 720],
      gpuHi: [1024, 1024],
      evalSize: [480, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.002, g: 0.002, b: 0.003, a: 1 } }] });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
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
