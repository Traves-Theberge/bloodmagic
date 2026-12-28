// SPDX-License-Identifier: MIT
// Registry for studies added after the first sixty. To add one, append an
// entry to NEW_STUDIES and write its shader. index.html and gpu_studies.js
// stay as they are.
//
// Entry fields:
//   id        60 or higher and unique. The WGSL file is study_<id + 1>_<name>.wgsl.
//   nav       short tab label
//   tag, title, sub, labels, ranges, defaults   as in the index.html table
//   gpu, gpuHi, diff, evalSize   [width, height]
//   load      async (stage, fetchWgsl) => spec. The spec has record(enc, sceneView,
//             uniformBuffer, width, height) and may have postOverride.
// These studies have no CPU version: without WebGPU the page says so.

export const NEW_STUDIES = [];

async function fetchWgsl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} loading ${url}`);
  return r.text();
}

export async function loadNewStudies(stage, registry) {
  for (const s of NEW_STUDIES) {
    try {
      const spec = await s.load(stage, fetchWgsl);
      registry.set(s.id, { gpu: s.gpu, gpuHi: s.gpuHi, evalSize: s.evalSize || s.diff, ...spec });
    } catch (e) { console.warn(`Study ${s.id + 1} GPU load failed:`, e); }
  }
}
