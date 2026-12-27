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

  // Study 02 (id=1): Chromatic Filament Torus
  try {
    const code = await fetchWgsl("./study_02_filament_torus.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", label: "s02-bg" });
    const hairPipe = stage.createPipeline(code, {
      vsEntry: "vs_hair",
      fsEntry: "fs_hair",
      blend: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
      },
      label: "s02-hair",
    });
    let cached = null, bgBG = null, hairBG = null;
    registry.set(1, {
      gpu: [480, 854],
      gpuHi: [768, 1366],
      evalSize: [360, 640],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          hairBG = dev.createBindGroup({ layout: hairPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.001, g: 0.001, b: 0.0015, a: 1 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(hairPipe); p.setBindGroup(0, hairBG); p.draw(6, 3072 * 8);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 02 GPU load failed:", e); }

  // Study 04 (id=3): Crimson Vortex Astrolabe (512x512 ping-pong curl-noise advection!)
  try {
    const code = await fetchWgsl("./study_04_crimson_vortex.wgsl");
    const advectPipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_advect", label: "s04-advect" });
    const scenePipe = stage.createPipeline(code, { vsEntry: "vs_quad", fsEntry: "fs_scene", label: "s04-scene" });
    const emberPipe = stage.createPipeline(code, { vsEntry: "vs_ember", fsEntry: "fs_ember", additive: true, label: "s04-ember" });
    const pp = stage.createPingPong(512, 512);
    let warmed = false, cached = null, emberBG = null;
    const advBGL = advectPipe.getBindGroupLayout(0);
    const scnBGL = scenePipe.getBindGroupLayout(0);

    function stepAdvect(enc, uBuf, steps) {
      for (let i = 0; i < steps; i++) {
        const bg = dev.createBindGroup({
          layout: advBGL,
          entries: [
            { binding: 0, resource: stage.sampler },
            { binding: 1, resource: pp.readView },
            { binding: 2, resource: { buffer: uBuf } },
          ],
        });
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
        if (!warmed) {
          pp.clear(enc, { r: 0, g: 0, b: 0, a: 1 });
          stepAdvect(enc, uBuf, 28);
          warmed = true;
        } else {
          stepAdvect(enc, uBuf, 2);
        }
        if (cached !== uBuf) {
          cached = uBuf;
          emberBG = dev.createBindGroup({ layout: emberPipe.getBindGroupLayout(0), entries: [{ binding: 2, resource: { buffer: uBuf } }] });
        }
        const scnBG = dev.createBindGroup({
          layout: scnBGL,
          entries: [
            { binding: 0, resource: stage.sampler },
            { binding: 1, resource: pp.readView },
            { binding: 2, resource: { buffer: uBuf } },
          ],
        });
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.002, g: 0.001, b: 0.002, a: 1 } }],
        });
        p.setPipeline(scenePipe); p.setBindGroup(0, scnBG); p.draw(3);
        p.setPipeline(emberPipe); p.setBindGroup(0, emberBG); p.draw(6, 384);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 04 GPU load failed:", e); }

  // Study 06 (id=5): Singularity Plume (16,384 instanced stippled streamlines!)
  try {
    const code = await fetchWgsl("./study_06_singularity_plume.wgsl");
    const bgPipe = stage.createPipeline(code, { vsEntry: "vs_bg", fsEntry: "fs_bg", label: "s06-bg" });
    const streamPipe = stage.createPipeline(code, { vsEntry: "vs_stream", fsEntry: "fs_stream", additive: true, label: "s06-stream" });
    let cached = null, bgBG = null, streamBG = null;
    registry.set(5, {
      gpu: [576, 720],
      gpuHi: [864, 1080],
      evalSize: [384, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          bgBG = dev.createBindGroup({ layout: bgPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          streamBG = dev.createBindGroup({ layout: streamPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.002, g: 0.002, b: 0.003, a: 1 } }],
        });
        p.setPipeline(bgPipe); p.setBindGroup(0, bgBG); p.draw(3);
        p.setPipeline(streamPipe); p.setBindGroup(0, streamBG); p.draw(6, 256 * 64);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 06 GPU load failed:", e); }

  // Study 08 (id=7): Chromatic Caustic Knot v6
  try {
    const code = await fetchWgsl("./study_08_chromatic_knot.wgsl");
    const ribPipe = stage.createPipeline(code, { vsEntry: "vs_ribbon", fsEntry: "fs_ribbon", additive: true, label: "s08-ribbons" });
    const beadPipe = stage.createPipeline(code, { vsEntry: "vs_bead", fsEntry: "fs_bead", additive: true, label: "s08-beads" });
    let cached = null, ribBG = null, beadBG = null;
    registry.set(7, {
      gpu: [720, 720],
      gpuHi: [1080, 1080],
      evalSize: [480, 480],
      record(enc, sceneView, uBuf) {
        if (cached !== uBuf) {
          cached = uBuf;
          ribBG = dev.createBindGroup({ layout: ribPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
          beadBG = dev.createBindGroup({ layout: beadPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBuf } }] });
        }
        const p = enc.beginRenderPass({
          colorAttachments: [{ view: sceneView, loadOp: "clear", storeOp: "store", clearValue: { r: 0.0022, g: 0.0022, b: 0.0028, a: 1 } }],
        });
        p.setPipeline(ribPipe); p.setBindGroup(0, ribBG); p.draw(6, 3 * 8 * 192);
        p.setPipeline(beadPipe); p.setBindGroup(0, beadBG); p.draw(6, 3 * 4 * 88);
        p.end();
      },
    });
  } catch (e) { console.warn("Study 08 GPU load failed:", e); }

  return registry;
}
