// SPDX-License-Identifier: MIT
// MANIFOLD OPT · Studio #12 — Central Path, Lorentz Cone, Cutting Polytope & Potential Flow
// Zero-import freestanding Blood WASM (./manifold_opt.wasm) · Architectural Drafting Table

import {
  PAL,
  drawCentralPathStage,
  drawLorentzConeStage,
  drawCuttingPolytopeStage,
  drawPotentialFlowStage,
} from "../components/opt/manifold_scopes.js";
import { createHarmonicSynth } from "./audio.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["central_path", "lorentz_cone", "cutting_polytope", "potential_flow"];
const STAGE_META = [
  {
    scrub: "WALL OFFSET",
    title: "01 / MEHROTRA CENTRAL PATH · (x0, x1) SLICE",
    short: "CENTRAL PATH",
  },
  {
    scrub: "QUERY ORBIT",
    title: "02 / LORENTZ CONE K = {||v|| <= t} · MOREAU DECOMPOSITION",
    short: "LORENTZ CONE",
  },
  {
    scrub: "CUT BUDGET",
    title: "03 / CUTTING POLYTOPE · (x0, x1) LATTICE & GOMORY CUTS",
    short: "CUTTING POLYTOPE",
  },
  {
    scrub: "FLOW DEMAND",
    title: "04 / TRANSSHIPMENT NETWORK · DUAL POTENTIALS π_i",
    short: "POTENTIAL FLOW",
  },
];

const TOOLS = [
  {
    name: "get_state",
    description: "Return deterministic Studio #12 snapshot across Mehrotra IPM QP, Lorentz Cone ADMM, Gomory MILP, and Min-Cost Flow.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "set_mode",
    description: "Switch active optimization stage (0=central_path, 1=lorentz_cone, 2=cutting_polytope, 3=potential_flow).",
    inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] },
  },
  {
    name: "set_sculpt",
    description: "Set sculpt coordinates (u, v) in [-1, 1] for active stage wall offset, query orbit, cut budget, or flow demand.",
    inputSchema: { type: "object", properties: { u: { type: "number" }, v: { type: "number" } } },
  },
  {
    name: "set_param",
    description: "Set raw WASM solver parameter (pid, value).",
    inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" }, value: { type: "number" } } },
  },
  {
    name: "step",
    description: "Advance deterministic solver by dt seconds.",
    inputSchema: { type: "object", properties: { dt: { type: "number" } } },
  },
  {
    name: "reset",
    description: "Reset solver and drafting viewport to deterministic defaults.",
    inputSchema: { type: "object", properties: {} },
  },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

// Self-contained critically-damped 2D drafting camera (zero external dependency)
class DampedAxis {
  constructor(initial = 0) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
  }
  retarget(t) { this.target = t; }
  snap(t) { this.value = t; this.target = t; this.velocity = 0; }
  step(dt, instant = false) {
    if (instant || dt <= 0) {
      this.value = this.target;
      this.velocity = 0;
      return this.value;
    }
    const rate = 24;
    const delta = this.value - this.target;
    const impulse = (this.velocity + rate * delta) * dt;
    const decay = Math.exp(-rate * dt);
    this.value = this.target + (delta + impulse) * decay;
    this.velocity = (this.velocity - rate * impulse) * decay;
    if (Math.abs(this.value - this.target) < 1e-4 && Math.abs(this.velocity) < 1e-4) {
      this.value = this.target;
      this.velocity = 0;
    }
    return this.value;
  }
}

class DraftingCamera2D {
  constructor() {
    this.x = new DampedAxis(0);
    this.y = new DampedAxis(0);
    this.zoom = new DampedAxis(1);
  }
  pan(dx, dy) {
    const z = Math.max(0.35, this.zoom.target);
    this.x.retarget(this.x.target + dx / z);
    this.y.retarget(this.y.target + dy / z);
  }
  zoomAt(sx, sy, cx, cy, factor) {
    const nextZ = clamp(this.zoom.target * factor, 0.45, 4.0);
    const wx = (sx - cx) / this.zoom.target - this.x.target;
    const wy = (sy - cy) / this.zoom.target - this.y.target;
    this.zoom.retarget(nextZ);
    this.x.retarget((sx - cx) / nextZ - wx);
    this.y.retarget((sy - cy) / nextZ - wy);
  }
  reset(instant = false) {
    if (instant) {
      this.x.snap(0);
      this.y.snap(0);
      this.zoom.snap(1);
    } else {
      this.x.retarget(0);
      this.y.retarget(0);
      this.zoom.retarget(1);
    }
  }
  step(dt, instant = false) {
    return {
      x: this.x.step(dt, instant),
      y: this.y.step(dt, instant),
      zoom: this.zoom.step(dt, instant),
    };
  }
  isSettled() {
    return (
      this.x.value === this.x.target &&
      this.y.value === this.y.target &&
      this.zoom.value === this.zoom.target
    );
  }
}

const synth = createHarmonicSynth();
const cam = new DraftingCamera2D();

const state = {
  stage: 0,
  paused: false,
  reducedMotion: Boolean(ui.reduced),
  edges: ui.edges || "square",
  sculptMode: false,
  sculptU: 0.0,
  sculptV: 0.0,
  time: 0.0,
  selectedIter: -1,
  selectedCut: 0,
  selectedNode: -1,
  dragging: false,
  dragMode: "pan", // "pan" | "sculpt" | "query"
  dragMoved: false,
  downX: 0,
  downY: 0,
  lastX: 0,
  lastY: 0,
  pointer: { x: -999, y: -999, inside: false },
  lastHits: null,
  mainRect: { x: 8, y: 32, w: 800, h: 600 },
  viewW: 1280,
  viewH: 700,
};

let wasm = null;
let memF32 = null;
let ptrs = null;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let noticeTimer = 0;
let wakeTimer = 0;

function hex32(v) {
  return "0x" + ((v >>> 0).toString(16).padStart(8, "0"));
}

function fmtSci(v) {
  if (!Number.isFinite(v)) return "0.0";
  const a = Math.abs(v);
  if (a === 0) return "0.0e+0";
  if (a < 0.01 || a >= 1000) return v.toExponential(1);
  return v.toFixed(3);
}

function fmtSigned(v, digits = 2) {
  const n = Number(v) || 0;
  return (n >= 0 ? "+" : "") + n.toFixed(digits);
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function setRangeFill(input) {
  if (!input) return;
  const lo = Number(input.min);
  const hi = Number(input.max);
  const val = Number(input.value);
  const pct = hi > lo ? clamp(((val - lo) / (hi - lo)) * 100, 0, 100) : 50;
  input.style.setProperty("--at", `${pct.toFixed(1)}%`);
}

function notice(text, ms = 2200) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = false;
  if (ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (typeof document === "undefined" || !document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1800);
}

function setClean(on) {
  if (typeof document === "undefined") return;
  const active = Boolean(on);
  document.body.classList.toggle("clean", active);
  $("clean")?.setAttribute("aria-pressed", String(active));
  if (active) wakeClean();
  else document.body.classList.remove("wake");
  renderFrame(0);
}

function setEdges(mode) {
  state.edges = ["square", "chamfered", "rounded"].includes(mode) ? mode : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = state.edges;
}

function setReducedMotion(on) {
  state.reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(state.reducedMotion);
  if (state.reducedMotion) setPaused(true);
}

function refreshMemView() {
  if (!wasm || !wasm.memory) return;
  if (!memF32 || memF32.buffer !== wasm.memory.buffer) {
    memF32 = new Float32Array(wasm.memory.buffer);
  }
}

function readWasmSnapJson() {
  if (!wasm || !wasm.memory || typeof wasm.get_snap_ptr !== "function") return null;
  const ptr = wasm.get_snap_ptr();
  if (!ptr || ptr <= 0) return null;
  const view = new Uint8Array(wasm.memory.buffer, ptr, 512);
  let end = view.indexOf(0);
  if (end <= 0) return null;
  try {
    return JSON.parse(new TextDecoder("utf-8").decode(view.subarray(0, end)));
  } catch {
    return null;
  }
}

function attachWasm(wasmBuf) {
  const bytes = wasmBuf instanceof ArrayBuffer
    ? wasmBuf
    : wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  exportCount = Object.keys(wasm).length;
  wasm.init(9104);
  refreshMemView();
  ptrs = {
    ipmPath: wasm.get_buf_ptr(0) >> 2,
    ipmWall: wasm.get_buf_ptr(1) >> 2,
    coneGeom: wasm.get_buf_ptr(2) >> 2,
    coneTraj: wasm.get_buf_ptr(3) >> 2,
    mipVerts: wasm.get_buf_ptr(4) >> 2,
    mipPlanes: wasm.get_buf_ptr(5) >> 2,
    mipLattice: wasm.get_buf_ptr(6) >> 2,
    flowNodes: wasm.get_buf_ptr(7) >> 2,
    flowEdges: wasm.get_buf_ptr(8) >> 2,
    flowAssign: wasm.get_buf_ptr(9) >> 2,
  };
  mcpApi.exports = wasm;
  const kb = Math.round(wasmBytes / 1024);
  const metaText = `WASM · ${importCount} IMP · ${kb} KB`;
  if ($("wasm-meta")) $("wasm-meta").textContent = metaText;
  if ($("help-wasm")) $("help-wasm").textContent = `manifold_opt.wasm · ${importCount} IMP · ${kb} KB`;
  return wasm;
}

function computeReadoutText() {
  if (!wasm) return "INITIALIZING BLOOD WASM…";
  const allocs = wasm.get_u32(10);
  if (state.stage === 0) {
    return `DUALITY GAP ${fmtSci(wasm.get_ipm_gap())} · ITERS ${wasm.get_ipm_iters()} · OBJ ${wasm.get_ipm_obj().toFixed(3)} · ${allocs} ALLOCS`;
  }
  if (state.stage === 1) {
    return `MOREAU ORTH ${fmtSci(wasm.get_cone_orth())} · ADMM ${wasm.get_cone_iters()} IT · DIST ${wasm.get_cone_dist().toFixed(3)} · ${allocs} ALLOCS`;
  }
  if (state.stage === 2) {
    return `IP ${wasm.get_mip_incumbent().toFixed(2)} · LP ${wasm.get_mip_lp_obj().toFixed(2)} · CUTS ${wasm.get_mip_cuts()} · NODES ${wasm.get_mip_nodes()} · ${allocs} ALLOCS`;
  }
  return `FLOW COST ${wasm.get_flow_cost().toFixed(2)} · ROUTED ${wasm.get_flow_total().toFixed(1)} · HUNGARIAN ${wasm.get_flow_assign_cost().toFixed(2)} · ${allocs} ALLOCS`;
}

function syncSnapTicks() {
  for (const btn of all(".snap-ticks [data-snap]")) {
    const snapVal = Number(btn.dataset.snap);
    const active = Math.abs(state.sculptU - snapVal) < 0.015;
    btn.setAttribute("aria-pressed", String(active));
  }
}

function syncUi() {
  if (typeof document === "undefined") return;
  const meta = STAGE_META[state.stage] || STAGE_META[0];
  document.body.dataset.stage = String(state.stage);
  document.body.dataset.sculpt = String(state.sculptMode);

  for (const btn of all("nav [data-mode]")) {
    const active = Number(btn.dataset.mode) === state.stage;
    btn.setAttribute("aria-current", String(active));
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
  }

  const stageTitleEl = $("stage-title");
  if (stageTitleEl) stageTitleEl.textContent = meta.title;

  const readoutEl = $("readout-text");
  if (readoutEl) readoutEl.textContent = computeReadoutText();

  const scrubLabel = $("scrub-label");
  if (scrubLabel) scrubLabel.textContent = meta.scrub;

  const scrubInput = $("scrub-u");
  if (scrubInput) {
    scrubInput.value = state.sculptU.toFixed(3);
    setRangeFill(scrubInput);
  }
  const scrubVal = $("scrub-val");
  if (scrubVal) scrubVal.textContent = fmtSigned(state.sculptU, 2);
  syncSnapTicks();

  const playBtn = $("play");
  if (playBtn) {
    playBtn.setAttribute("aria-label", state.paused ? "Play" : "Pause");
    playBtn.title = state.paused ? "Play solver (Space)" : "Pause solver (Space)";
    const useEl = playBtn.querySelector("use");
    if (useEl) useEl.setAttribute("href", state.paused ? "#i-play" : "#i-pause");
  }

  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(state.time);

  const btnSculpt = $("btn-sculpt");
  if (btnSculpt) btnSculpt.setAttribute("aria-pressed", String(state.sculptMode));
  const sculptLabel = $("sculpt-label");
  if (sculptLabel) sculptLabel.textContent = state.sculptMode ? "Sculpt" : "Pan";

  const btnAudio = $("btn-audio");
  if (btnAudio) btnAudio.setAttribute("aria-pressed", String(synth.isEnabled()));
}

function setStage(idx) {
  let num = Number(idx);
  if (typeof idx === "string" && !/^\d+$/.test(idx)) {
    const found = MODES.indexOf(idx);
    if (found >= 0) num = found;
  }
  state.stage = ((Number.isFinite(num) ? num | 0 : 0) % 4 + 4) % 4;
  state.sculptU = 0.0;
  state.sculptV = 0.0;
  state.selectedIter = -1;
  state.selectedCut = 0;
  state.selectedNode = -1;
  cam.reset(state.reducedMotion);
  if (wasm) {
    wasm.set_stage(state.stage);
    wasm.set_sculpt(0.0, 0.0);
  }
  synth.onStageChange(state.stage);
  syncUi();
  renderFrame(0);
  return state.stage;
}

function applySculpt(u, v = state.sculptV) {
  state.sculptU = clamp(Number(u) || 0, -1, 1);
  state.sculptV = clamp(Number(v) || 0, -1, 1);
  if (wasm) {
    wasm.set_sculpt(state.sculptU, state.sculptV);
  }
  synth.onSculpt(state.stage, state.sculptU, state.sculptV);
  syncUi();
  renderFrame(0);
}

function setSculptMode(on) {
  state.sculptMode = Boolean(on);
  syncUi();
}

function setPaused(on) {
  state.paused = Boolean(on);
  if (wasm) wasm.set_run(state.paused ? 0 : 1);
  syncUi();
}

function stepOnce(dt = 0.05) {
  if (!wasm) return 0;
  const d = clamp(Number(dt) || 0.05, 0.004, 0.2);
  state.time += d;
  const res = typeof wasm.step_once === "function" ? wasm.step_once(d) : (wasm.step(d), wasm.get_hash());
  syncUi();
  renderFrame(0);
  return res;
}

function resetAll() {
  cam.reset(state.reducedMotion);
  state.time = 0;
  state.selectedIter = -1;
  state.selectedCut = 0;
  state.selectedNode = -1;
  if (wasm) wasm.reset();
  setStage(state.stage);
  setPaused(state.reducedMotion);
  notice("Reset Manifold Opt view and solver.");
}

// ---- Canvas 2D Rendering via manifold_scopes.js ----
function buildScopeState(camState, pointerOverride) {
  refreshMemView();
  return {
    wasm,
    memF32,
    ptrs,
    cam: camState,
    pointer: pointerOverride !== undefined ? pointerOverride : state.pointer,
    time: state.time,
    reducedMotion: state.reducedMotion,
    sculptU: state.sculptU,
    activeWallOffset: state.sculptU,
    selectedIter: state.selectedIter,
    selectedCut: state.selectedCut,
    selectedNode: state.selectedNode,
  };
}

function drawStageToContext(ctx, w, h, camState, pointerOverride) {
  const scopeState = buildScopeState(camState, pointerOverride);
  if (state.stage === 0) return drawCentralPathStage(ctx, w, h, scopeState);
  if (state.stage === 1) return drawLorentzConeStage(ctx, w, h, scopeState);
  if (state.stage === 2) return drawCuttingPolytopeStage(ctx, w, h, scopeState);
  return drawPotentialFlowStage(ctx, w, h, scopeState);
}

function renderFrame(dt) {
  const canvas = $("viewport");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.viewW = w;
  state.viewH = h;

  const camState = cam.step(dt, state.reducedMotion);
  const hits = drawStageToContext(ctx, w, h, camState);
  state.lastHits = hits;
  if (hits && hits.mainRect) state.mainRect = hits.mainRect;
}

// ---- Direct Canvas Hit Testing & Pointer Interaction ----
function findHitAt(x, y) {
  const hits = state.lastHits;
  if (!hits) return null;
  if (state.stage === 0 && Array.isArray(hits.iterHits)) {
    for (let i = hits.iterHits.length - 1; i >= 0; i--) {
      if (inRect(x, y, hits.iterHits[i].rect)) return { kind: "iter", hit: hits.iterHits[i] };
    }
  } else if (state.stage === 1 && hits.queryHit) {
    if (inRect(x, y, hits.queryHit.rect)) return { kind: "query", hit: hits.queryHit };
  } else if (state.stage === 2 && Array.isArray(hits.cutHits)) {
    for (let i = hits.cutHits.length - 1; i >= 0; i--) {
      if (inRect(x, y, hits.cutHits[i].rect)) return { kind: "cut", hit: hits.cutHits[i] };
    }
  } else if (state.stage === 3 && Array.isArray(hits.nodeHits)) {
    for (let i = hits.nodeHits.length - 1; i >= 0; i--) {
      if (inRect(x, y, hits.nodeHits[i].rect)) return { kind: "node", hit: hits.nodeHits[i] };
    }
  }
  return null;
}

function updateCanvasCursor(canvas, hit) {
  if (!canvas) return;
  if (state.dragging) {
    canvas.style.cursor = state.dragMode === "pan" ? "grabbing" : "crosshair";
    return;
  }
  if (hit) {
    canvas.style.cursor = hit.kind === "query" ? "move" : "pointer";
  } else {
    canvas.style.cursor = state.sculptMode ? "crosshair" : "grab";
  }
}

function bindCanvasGestures() {
  const canvas = $("viewport");
  if (!canvas) return;

  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.inside = true;

    const hit = findHitAt(x, y);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("is-dragging");
    state.dragging = true;
    state.dragMoved = false;
    state.downX = e.clientX;
    state.downY = e.clientY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;

    if (hit && hit.kind === "query") {
      state.dragMode = "query";
    } else if (state.sculptMode || e.shiftKey) {
      state.dragMode = "sculpt";
    } else {
      state.dragMode = "pan";
    }
    updateCanvasCursor(canvas, hit);
  });

  canvas.addEventListener("pointermove", (e) => {
    wakeClean();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.inside = true;

    if (!state.dragging) {
      const hit = findHitAt(x, y);
      updateCanvasCursor(canvas, hit);
      if (state.paused) renderFrame(0);
      return;
    }

    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    if (Math.hypot(e.clientX - state.downX, e.clientY - state.downY) >= 4) {
      state.dragMoved = true;
    }

    if (state.dragMode === "query" || state.dragMode === "sculpt" || e.shiftKey) {
      const sens = state.dragMode === "query" ? 0.0065 : 0.0055;
      applySculpt(state.sculptU + dx * sens, state.sculptV - dy * sens);
    } else {
      cam.pan(dx, dy);
      if (state.paused) renderFrame(0.016);
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    const wasMoved = state.dragMoved;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.dragging = false;
    canvas.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);

    const hit = findHitAt(x, y);
    if (!wasMoved && hit) {
      if (hit.kind === "iter") {
        state.selectedIter = state.selectedIter === hit.hit.index ? -1 : hit.hit.index;
        if (state.selectedIter >= 0) notice(hit.hit.label, 1800);
      } else if (hit.kind === "cut") {
        state.selectedCut = hit.hit.index;
        notice(`Selected ${hit.hit.label}`, 1600);
      } else if (hit.kind === "node") {
        state.selectedNode = state.selectedNode === hit.hit.index ? -1 : hit.hit.index;
        if (state.selectedNode >= 0) notice(hit.hit.label, 1800);
      }
      renderFrame(0);
    }
    updateCanvasCursor(canvas, hit);
  });

  canvas.addEventListener("pointercancel", (e) => {
    state.dragging = false;
    canvas.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    updateCanvasCursor(canvas, null);
  });

  canvas.addEventListener("pointerleave", () => {
    if (state.dragging) return;
    state.pointer.inside = false;
    updateCanvasCursor(canvas, null);
    if (state.paused) renderFrame(0);
  });

  canvas.addEventListener("dblclick", () => {
    cam.reset(state.reducedMotion);
    renderFrame(0.016);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cx = state.mainRect.x + state.mainRect.w * 0.5;
    const cy = state.mainRect.y + state.mainRect.h * 0.5;
    cam.zoomAt(sx, sy, cx, cy, Math.exp(-e.deltaY * 0.0014));
    if (state.paused) renderFrame(0.016);
  }, { passive: false });
}

// ---- Export: 1280×800 Plate PNG & Solver Telemetry JSON ----
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportPlatePng() {
  if (!wasm) throw new Error("WASM not ready.");
  const w = 1280;
  const h = 800;
  const headH = 68;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d");
  if (!g) throw new Error("2D canvas unavailable.");

  g.fillStyle = PAL.bed;
  g.fillRect(0, 0, w, h);

  // Drafting plate title block
  g.fillStyle = PAL.face;
  g.fillRect(0, 0, w, headH);
  g.fillStyle = PAL.signal;
  g.fillRect(0, 0, 4, headH);

  g.fillStyle = PAL.ink;
  g.font = '600 17px "IBM Plex Sans Condensed", "Inter", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · MANIFOLD OPT", 20, 12);

  g.fillStyle = PAL.secondary;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText(STAGE_META[state.stage].title, 20, 38);

  g.textAlign = "right";
  g.fillStyle = PAL.signal;
  g.font = '600 11px "JetBrains Mono", monospace';
  g.fillText(`${STAGE_META[state.stage].scrub} ${fmtSigned(state.sculptU, 2)}`, w - 20, 14);
  g.fillStyle = PAL.ink;
  g.font = '400 10.5px "JetBrains Mono", monospace';
  g.fillText(computeReadoutText(), w - 20, 34);
  g.fillStyle = PAL.muted;
  g.fillText(`HASH ${hex32(wasm.get_hash())} · ${$("wasm-meta")?.textContent || "WASM · 0 IMP · 32 KB"}`, w - 20, 50);

  g.strokeStyle = PAL.rule;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  drawStageToContext(g, w, h - headH, { x: cam.x.value, y: cam.y.value, zoom: cam.zoom.value }, null);
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `manifold-opt-stage-0${state.stage + 1}.png`);
}

async function copyTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic MANIFOLD OPT",
    exportedAt: new Date().toISOString(),
    telemetry: buildState(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Solver telemetry JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "manifold-opt-telemetry.json");
  return "Clipboard unavailable — downloaded solver telemetry JSON.";
}

// ---- Deterministic Snapshot & MCP Protocol ----
function buildState() {
  if (!wasm) {
    return {
      status: "loading",
      studio: "web_manifold_opt",
      studio_id: 12,
      stage: state.stage,
      mode: MODES[state.stage] || "central_path",
      mode_index: state.stage,
      renderer: "canvas2d",
      running: !state.paused,
      sculptU: state.sculptU,
      sculptV: state.sculptV,
      hash: 0,
      hash_hex: "0x00000000",
      readout: "INITIALIZING BLOOD WASM…",
    };
  }
  return {
    studio: "web_manifold_opt",
    studio_id: 12,
    stage: state.stage,
    mode: MODES[state.stage] || "central_path",
    mode_index: state.stage,
    renderer: "canvas2d",
    running: !state.paused,
    frame: wasm.get_u32(1),
    hash: wasm.get_hash(),
    hash_hex: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    heap_allocs: wasm.get_u32(10),
    sculptU: state.sculptU,
    sculptV: state.sculptV,
    sculptMode: state.sculptMode,
    readout: computeReadoutText(),
    wasm_snap: readWasmSnapJson(),
    ipm: {
      gap: wasm.get_ipm_gap(),
      pres: wasm.get_ipm_pres(),
      dres: wasm.get_ipm_dres(),
      obj: wasm.get_ipm_obj(),
      iters: wasm.get_ipm_iters(),
    },
    cone: {
      orth: wasm.get_cone_orth(),
      decomp_err: wasm.get_cone_decomp_err(),
      dist: wasm.get_cone_dist(),
      iters: wasm.get_cone_iters(),
      obj: wasm.get_cone_obj(),
    },
    mip: {
      incumbent: wasm.get_mip_incumbent(),
      lp_obj: wasm.get_mip_lp_obj(),
      gap: wasm.get_mip_gap(),
      cuts: wasm.get_mip_cuts(),
      nodes: wasm.get_mip_nodes(),
    },
    flow: {
      cost: wasm.get_flow_cost(),
      total: wasm.get_flow_total(),
      assign_cost: wasm.get_flow_assign_cost(),
      dual_gap: wasm.get_flow_dual_gap(),
      iters: wasm.get_flow_iters(),
    },
  };
}

function callTool(name, args = {}) {
  if (!wasm) return { error: "WASM initializing" };
  const a = args || {};
  if (name === "set_mode" || name === "set_stage") {
    setStage(a.mode !== undefined ? a.mode : (a.stage ?? 0));
  } else if (name === "set_sculpt") {
    applySculpt(a.u ?? state.sculptU, a.v ?? state.sculptV);
  } else if (name === "set_param") {
    wasm.set_param(Number(a.pid ?? 0) | 0, Number(a.value ?? a.val ?? 0));
    syncUi();
    renderFrame(0);
  } else if (name === "step") {
    stepOnce(a.dt ?? 0.05);
  } else if (name === "reset") {
    resetAll();
  }
  return buildState();
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_manifold_opt", version: "0.3.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const snapshot = callTool(p.name, p.arguments || {});
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(snapshot, null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// ---- Synchronous Global Bridges (Safe Before WASM Resolves) ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  getState: buildState,
  snapshot: buildState,
  call: mcpCall,
  callMcp: mcpCall,
  setMode: setStage,
  setStage,
  applySculpt,
  setSculptMode,
  setEdges,
  setReducedMotion,
  getRendererKind: () => "canvas2d",
  attachWasm,
  exports: null,
  // 100% of manifold_opt.wasm export wrappers
  init: (seed = 9104) => { if (!wasm) return 0; const r = wasm.init(Number(seed) | 0); syncUi(); renderFrame(0); return r; },
  reset: () => { resetAll(); return 0; },
  step: (dt = 0.05) => { if (!wasm) return 0; state.time += Number(dt) || 0.05; const r = wasm.step(Number(dt) || 0.05); syncUi(); renderFrame(0); return r; },
  step_once: (dt = 0.05) => stepOnce(dt),
  set_stage: (idx) => setStage(idx),
  get_stage: () => (wasm ? wasm.get_stage() : state.stage),
  set_sculpt: (u, v) => { applySculpt(u, v); return 0; },
  set_run: (r) => { setPaused(!Number(r)); return 0; },
  set_param: (pid, val) => { if (!wasm) return 0; const r = wasm.set_param(Number(pid) | 0, Number(val) || 0); syncUi(); renderFrame(0); return r; },
  dispatch: (a, b = 0, c = 0, d = 0) => { if (!wasm) return 0; const r = wasm.dispatch(a | 0, b | 0, Number(c) || 0, Number(d) || 0); syncUi(); renderFrame(0); return r; },
  mcp_exec: (op, arg = 0, val = 0) => { if (!wasm) return 0; const r = wasm.mcp_exec(op | 0, arg | 0, Number(val) || 0); syncUi(); renderFrame(0); return r; },
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => (wasm ? wasm.get_base_ptr() : 0),
  get_buf_ptr: (id) => (wasm ? wasm.get_buf_ptr(id | 0) : 0),
  get_snap_ptr: () => (wasm ? wasm.get_snap_ptr() : 0),
  get_u32: (i) => (wasm ? wasm.get_u32(i | 0) : 0),
  get_f32: (i) => (wasm ? wasm.get_f32(i | 0) : 0),
  get_ipm_gap: () => (wasm ? wasm.get_ipm_gap() : 0),
  get_ipm_pres: () => (wasm ? wasm.get_ipm_pres() : 0),
  get_ipm_dres: () => (wasm ? wasm.get_ipm_dres() : 0),
  get_ipm_obj: () => (wasm ? wasm.get_ipm_obj() : 0),
  get_ipm_iters: () => (wasm ? wasm.get_ipm_iters() : 0),
  get_cone_orth: () => (wasm ? wasm.get_cone_orth() : 0),
  get_cone_decomp_err: () => (wasm ? wasm.get_cone_decomp_err() : 0),
  get_cone_dist: () => (wasm ? wasm.get_cone_dist() : 0),
  get_cone_iters: () => (wasm ? wasm.get_cone_iters() : 0),
  get_cone_obj: () => (wasm ? wasm.get_cone_obj() : 0),
  get_mip_incumbent: () => (wasm ? wasm.get_mip_incumbent() : 0),
  get_mip_lp_obj: () => (wasm ? wasm.get_mip_lp_obj() : 0),
  get_mip_gap: () => (wasm ? wasm.get_mip_gap() : 0),
  get_mip_cuts: () => (wasm ? wasm.get_mip_cuts() : 0),
  get_mip_nodes: () => (wasm ? wasm.get_mip_nodes() : 0),
  get_flow_cost: () => (wasm ? wasm.get_flow_cost() : 0),
  get_flow_total: () => (wasm ? wasm.get_flow_total() : 0),
  get_flow_assign_cost: () => (wasm ? wasm.get_flow_assign_cost() : 0),
  get_flow_dual_gap: () => (wasm ? wasm.get_flow_dual_gap() : 0),
  get_flow_iters: () => (wasm ? wasm.get_flow_iters() : 0),
  navigate(n) {
    if (!Number.isInteger(n) || n < 0 || n > 3) return { ok: false };
    setStage(n);
    return { ok: true };
  },
  click(id) {
    const el = $(id);
    if (!el || el.disabled || el.hidden) return { ok: false };
    el.click();
    return { ok: true };
  },
  assertState(name, expected) {
    const actual = buildState()[name];
    return { ok: actual === expected, expected, actual };
  },
  mcpTools: () => ({ app: "web_manifold_opt", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
  window.__manifoldOpt = {
    setStage,
    applySculpt,
    setSculptMode,
    getRendererKind: () => "canvas2d",
    get wasm() { return wasm; },
  };
}

// ---- Bind Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const btn of all("nav [data-mode]")) {
    btn.addEventListener("click", () => setStage(Number(btn.dataset.mode)));
    btn.addEventListener("keydown", (e) => {
      const i = Number(btn.dataset.mode);
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = (i + 1) % 4;
        setStage(next);
        $("mode-" + next)?.focus();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = (i + 3) % 4;
        setStage(prev);
        $("mode-" + prev)?.focus();
      }
    });
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("btn-audio")?.addEventListener("click", () => {
    const on = synth.toggle();
    $("btn-audio")?.setAttribute("aria-pressed", String(on));
  });
  $("btn-sculpt")?.addEventListener("click", () => setSculptMode(!state.sculptMode));
  $("play")?.addEventListener("click", () => setPaused(!state.paused));
  $("step-btn")?.addEventListener("click", () => {
    setPaused(true);
    stepOnce(0.05);
  });
  $("reset")?.addEventListener("click", resetAll);
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("exit-clean")?.addEventListener("click", () => setClean(false));

  $("scrub-u")?.addEventListener("input", (e) => {
    setRangeFill(e.target);
    applySculpt(parseFloat(e.target.value), state.sculptV);
  });

  for (const btn of all(".snap-ticks [data-snap]")) {
    btn.addEventListener("click", () => {
      applySculpt(Number(btn.dataset.snap), state.sculptV);
    });
  }

  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active optimization stage, sculpt coordinates, and deterministic WASM solver telemetry.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 Manifold Opt plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyTelemetryJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        (e.target && e.target.matches && e.target.matches("input,select,textarea,a")) ||
        (e.code === "Space" && e.target && e.target.matches && e.target.matches("button"))) {
      return;
    }
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setStage(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); setPaused(!state.paused); }
    else if (k === ".") { e.preventDefault(); setPaused(true); stepOnce(0.05); }
    else if (k === "s") { e.preventDefault(); setSculptMode(!state.sculptMode); }
    else if (k === "m") {
      e.preventDefault();
      const on = synth.toggle();
      $("btn-audio")?.setAttribute("aria-pressed", String(on));
    }
    else if (k === "r") { e.preventDefault(); resetAll(); }
    else if (k === "f") { e.preventDefault(); setClean(!document.body.classList.contains("clean")); }
    else if (k === "escape") { setClean(false); }
    else if (e.key === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => setReducedMotion(ui.reduced));
  if (typeof ResizeObserver !== "undefined" && $("stage")) {
    new ResizeObserver(() => renderFrame(0)).observe($("stage"));
  }
  bindCanvasGestures();
}

// ---- Boot & RAF Loop ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.reducedMotion = qs.get("reduced") === "1" || ui.reduced || prefersReduced;
  document.documentElement.dataset.reducedMotion = String(state.reducedMotion);

  const [wasmBuf] = await Promise.all([
    fetch("./manifold_opt.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch manifold_opt.wasm (HTTP ${r.status})`);
      return r.arrayBuffer();
    }),
    ui.loadFonts(),
  ]);

  attachWasm(wasmBuf);
  bindControls();

  const initMode = ui.initialMode(4);
  setStage(initMode);
  if (qs.get("clean") === "1") setClean(true);
  if (state.reducedMotion || qs.get("still") === "1") setPaused(true);

  ready = true;
  syncUi();
  renderFrame(0);

  let prev = performance.now();
  function frame(now) {
    const dt = clamp((now - prev) * 0.001, 0.004, 0.05);
    prev = now;
    if (!state.paused) {
      state.time += dt;
      wasm.step(dt);
      syncUi();
      renderFrame(dt);
    } else if (!cam.isSettled()) {
      renderFrame(dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    const msg = `LOAD ERROR: ${err && err.message ? err.message : String(err)}`;
    if ($("readout-text")) $("readout-text").textContent = msg;
    notice(msg, 0);
    console.error(err);
  });
}

export { mcpApi, DraftingCamera2D };
