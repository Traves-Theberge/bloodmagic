// SPDX-License-Identifier: MIT
// ALGEBRA COMPUTE · Studio #77 — BigInt NT, Radix-2 NTT, Symbolic Diff & Interval Arith
// Zero-import freestanding Blood WASM (./web_algebra_compute.wasm)

import {
  PAL,
  drawBigIntNtStage,
  drawPolyNttStage,
  drawSymDiffStage,
  drawIntervalArithStage,
} from "../components/math/algebra_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["bigint_nt", "poly_ntt", "sym_diff", "interval_arith"];
const NT_PRESETS = [
  { n: 561, tag: "561", label: "561 · Carmichael #1", note: "Carmichael #1" },
  { n: 1729, tag: "1729", label: "1729 · Ramanujan", note: "Hardy-Ramanujan" },
  { n: 6601, tag: "6601", label: "6601 · Carmichael #4", note: "Carmichael #4" },
  { n: 104729, tag: "104729", label: "104729 · 10000th Prime", note: "10,000th Prime" },
  { n: 2147483647, tag: "M31", label: "M31 · 2³¹ − 1", note: "Mersenne Prime 2³¹−1" },
  { n: 1047963061, tag: "Semiprime", label: "Semiprime · 10007×104723", note: "10007 × 104723" },
];
const GFP_PRESETS = [
  { p: 97, label: "GF(97) · Preset 0" },
  { p: 101, label: "GF(101) · Preset 1" },
  { p: 257, label: "GF(257) · Preset 2" },
  { p: 1009, label: "GF(1009) · Preset 3" },
];
const NTT_SIZES = [8, 16, 32];
const SYM_NAMES = ["sin(x)·e^(-0.2x)", "ln(1 + x²)", "x³ − 3x + 1"];
const SYM_DERIVS = ["(cos x − 0.2 sin x)e^(-0.2x)", "2x / (1 + x²)", "3x² − 3"];
const IV_FN_NAMES = ["x³ − 3x + 1", "cos(x) − x", "x² − 2"];
const IV_SURF_NAMES = ["Rosenbrock", "Himmelblau"];

const MODE_PRESETS = [
  NT_PRESETS.map((p, i) => ({ value: String(i), label: p.label })),
  GFP_PRESETS.map((p, i) => ({ value: String(i), label: p.label })),
  SYM_NAMES.map((lbl, i) => ({ value: String(i), label: lbl })),
  IV_FN_NAMES.map((lbl, i) => ({ value: String(i), label: lbl })),
];

// Exact WASM memory offsets matching examples/web_algebra_compute/src/main.blood
const OFF = {
  NT_FACT: 1024, NT_MR: 1152, NT_CRT: 1280, NT_RHO: 1344,
  NTT_A: 4096, NTT_B: 4224, NTT_FA: 4352, NTT_FB: 4480, NTT_CONV: 4608, NTT_NAIVE: 4736,
  NTT_GF_POLY: 4864, NTT_GF_ROOTS: 4896, NTT_LAG_X: 4928, NTT_LAG_Y: 4960, NTT_LAG_C: 4992, NTT_SH_X: 5024,
  SYM_CURVE: 8192, SYM_TCOEF: 9728, SYM_AST: 16384,
  IV_HIST: 24576, IV_BOXES: 24832, IV_PRUNED: 27200,
  NT_SNAP: 32768, NTT_SNAP: 33792, SYM_SNAP: 34816, IV_SNAP: 35840,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  NT_PRESET: 16, NT_N: 17, NT_IS_PRIME: 18, NT_IS_CARM: 19, NT_WITNESS: 20, NT_NFACT: 21, NT_PROD_OK: 22,
  NT_GCD_A: 23, NT_GCD_B: 24, NT_GCD_G: 25, NT_GCD_X: 26, NT_GCD_Y: 27, NT_BEZ_OK: 28,
  NT_CRT_X: 29, NT_CRT_M: 30, NT_CRT_OK: 31, NT_TS_P: 32, NT_TS_A: 33, NT_TS_R: 34, NT_TS_OK: 35,
  NT_SNAP_LEN: 37, NT_RHO_LEN: 39,
  NTT_PRESET: 40, NTT_N: 41, NTT_CONV_OK: 42, NTT_RT_OK: 43, NTT_GF_P: 44, NTT_NROOTS: 45,
  NTT_ROOTS_OK: 46, NTT_LAG_OK: 47, NTT_SH_K: 48, NTT_SH_N: 49, NTT_SH_ACT: 50, NTT_SH_OK: 51,
  NTT_SH_COMMIT: 52, NTT_SNAP_LEN: 54, NTT_SHIFT: 56,
  SYM_PRESET: 64, SYM_ORDER: 65, SYM_X0: 66, SYM_Y0: 67, SYM_FX0: 68, SYM_DF_SYM: 69, SYM_DF_FD: 70,
  SYM_FD_ERR: 71, SYM_FD_OK: 72, SYM_TRMSE: 73, SYM_HXX: 74, SYM_HXY: 75, SYM_HYX: 76, SYM_HYY: 77,
  SYM_SCH_ERR: 78, SYM_SCH_OK: 79, SYM_NODES: 80, SYM_SNAP_LEN: 82,
  IV_PRESET: 88, IV_NSTEPS: 89, IV_SPLITS: 90, IV_RLO: 91, IV_RHI: 92, IV_RWIDTH: 93, IV_BROUWER: 94,
  IV_HIST_N: 95, IV_FLO: 96, IV_FHI: 97, IV_BX: 98, IV_BY: 99, IV_ACTIVE: 100, IV_PRUNED: 101,
  IV_CERT_OK: 102, IV_SURF: 103, IV_SNAP_LEN: 105,
};

const PARAM_IDS = {
  nt_preset: 0, nt_n: 1,
  ntt_preset: 10, ntt_gfp: 10, ntt_size: 11, ntt_sh_k: 12, ntt_k: 12, ntt_sh_n: 13, ntt_sh_act: 14, ntt_shares: 14,
  sym_preset: 20, sym_order: 21, sym_x0: 22, sym_y0: 23,
  iv_preset: 30, iv_surf: 31, iv_nsteps: 32, iv_newton: 32, iv_splits: 33,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #77 snapshot across bm_bigint_nt, bm_poly_ntt, bm_sym_diff & bm_interval_arith.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (0=bigint_nt, 1=poly_ntt, 2=sym_diff, 3=interval_arith).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "nt_action", description: "Number theory action (1=preset 0..5, 2=custom n, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "ntt_action", description: "NTT/Shamir action (1=GF(p) preset 0..3, 2=size 0..2, 3=active shares, 4=threshold k, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "sym_action", description: "Symbolic diff action (1=expr 0..2, 2=Taylor order 1..7, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "iv_action", description: "Interval action (1=1D fn 0..2, 2=2D surface 0..1, 3=Newton steps, 4=B&B splits, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "set_param", description: "Set parameter pid (0..1 nt, 10..14 ntt/shamir, 20..23 sym, 30..33 interval) or named id.", inputSchema: { type: "object", properties: { pid: { type: "number" }, id: { type: "string" }, val: { type: "number" }, value: { type: "number" } } } },
  { name: "step", description: "Advance studio simulation tick.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset studio to deterministic defaults.", inputSchema: { type: "object", properties: {} } },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

let wasm = null;
let memory = null;
let basePtr = 0;
let telPtr = 0;
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

// Direct canvas interaction state
const pointer = { x: -999, y: -999, inside: false };
let lastHits = {};
let selectedOrbitIdx = -1;
let selectedStageIdx = -1;
let shareMask = -1;
let draggingSymX0 = false;
let selectedAstIdx = -1;
let selectedBoxIdx = -1;
let hoverDetail = "";

let lastTs = 0;
let simClock = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;

function hex32(v) { return "0x" + (v >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gI32() { return new Int32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }

function readSnap(m, len) {
  if (!len || !memory) return "{}";
  const ptrAddr = snapPtrs[m] || (basePtr + OFF.NT_SNAP + m * 1024);
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptrAddr, len));
}

function safeJsonSnap(m, len) {
  try { return JSON.parse(readSnap(m, len) || "{}"); } catch { return {}; }
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function fmtSigned(v, digits = 2) {
  const n = Number(v) || 0;
  return (n >= 0 ? "+" : "") + n.toFixed(digits);
}

function setRangeFill(input) {
  if (!input) return;
  const lo = Number(input.min);
  const hi = Number(input.max);
  const val = Number(input.value);
  const pct = hi > lo ? clamp(((val - lo) / (hi - lo)) * 100, 0, 100) : 0;
  input.style.setProperty("--at", `${pct.toFixed(1)}%`);
}

function popcountMask(mask, n) {
  let c = 0;
  for (let i = 0; i < n; i++) if ((mask >> i) & 1) c++;
  return c;
}

function notice(text, ms = 2400) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = false;
  if (ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (!document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1800);
}

function setClean(on) {
  const active = Boolean(on);
  document.body.classList.toggle("clean", active);
  $("clean")?.setAttribute("aria-pressed", String(active));
  if (active) wakeClean();
  else document.body.classList.remove("wake");
  render();
}

function setEdges(mode) {
  edges = ["square", "chamfered", "rounded"].includes(mode) ? mode : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (wasm && reducedMotion) {
    wasm.set_run(0);
    syncUi();
  }
}

// ---- WASM Attachment ----
function attachWasm(wasmBuf) {
  const bytes = wasmBuf instanceof ArrayBuffer ? wasmBuf : wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  exportCount = Object.keys(wasm).length;

  wasm.init_studio(7700);
  basePtr = wasm.get_base_ptr();
  telPtr = wasm.get_tel_ptr();
  snapPtrs = [0, 1, 2, 3].map((m) => wasm.get_snap_ptr(m));
  currentMode = wasm.get_mode();
  mcpApi.exports = wasm;
  return wasm;
}

// ---- Deterministic Snapshot & MCP Protocol ----
function buildState() {
  if (!wasm || !memory) {
    return {
      status: "loading",
      studio: "web_algebra_compute",
      studio_id: 77,
      mode: MODES[currentMode] || "bigint_nt",
      mode_index: currentMode,
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const modeIdx = wasm.get_mode();
  return {
    studio: "web_algebra_compute",
    studio_id: 77,
    mode: MODES[modeIdx] || "bigint_nt",
    mode_index: modeIdx,
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    tel_ptr: telPtr,
    bigint_nt: safeJsonSnap(0, u[G.NT_SNAP_LEN]),
    poly_ntt: safeJsonSnap(1, u[G.NTT_SNAP_LEN]),
    sym_diff: safeJsonSnap(2, u[G.SYM_SNAP_LEN]),
    interval_arith: safeJsonSnap(3, u[G.IV_SNAP_LEN]),
  };
}

function clearModeSelections() {
  selectedOrbitIdx = -1;
  selectedStageIdx = -1;
  selectedAstIdx = -1;
  selectedBoxIdx = -1;
  hoverDetail = "";
}

function setMode(nextMode) {
  let idx = Number(nextMode);
  if (typeof nextMode === "string" && !/^\d+$/.test(nextMode)) {
    const found = MODES.indexOf(nextMode);
    if (found >= 0) idx = found;
  }
  const clamped = clamp(Number.isFinite(idx) ? idx | 0 : 0, 0, 3);
  currentMode = clamped;
  if (wasm) {
    const prev = wasm.get_mode();
    wasm.set_mode(clamped);
    if (prev !== clamped) clearModeSelections();
  }
  syncUi();
  render();
  return currentMode;
}

function setParam(pidOrName, val) {
  if (!wasm) return 0;
  const pid = typeof pidOrName === "string" && PARAM_IDS[pidOrName] !== undefined
    ? PARAM_IDS[pidOrName]
    : Number(pidOrName);
  const numVal = Number(val);
  if (!Number.isFinite(pid) || !Number.isFinite(numVal)) return 0;
  if (pid === 0 || pid === 1 || pid === 22 || pid === 33) wasm.set_run(0);
  if (pid >= 10 && pid <= 14) shareMask = -1;
  if (pid === 0 || pid === 1) selectedOrbitIdx = -1;
  if (pid === 20) selectedAstIdx = -1;
  if (pid === 30 || pid === 31 || pid === 33) selectedBoxIdx = -1;
  const res = wasm.set_param(pid, numVal);
  syncUi();
  render();
  return res;
}

function runAction(engine, act, arg = 0) {
  if (!wasm) return 0;
  const a = Number(act) | 0;
  const b = Number(arg) | 0;
  let res = 0;
  if (engine === "bigint_nt" || engine === 0) {
    if (a === 1 || a === 2) wasm.set_run(0);
    selectedOrbitIdx = -1;
    res = wasm.nt_action(a, b);
  } else if (engine === "poly_ntt" || engine === 1) {
    shareMask = -1;
    if (a === 2 || a === 5) selectedStageIdx = -1;
    res = wasm.ntt_action(a, b);
  } else if (engine === "sym_diff" || engine === 2) {
    if (a === 1 || a === 5) selectedAstIdx = -1;
    res = wasm.sym_action(a, b);
  } else if (engine === "interval_arith" || engine === 3) {
    if (a === 1 || a === 2 || a === 4 || a === 5) selectedBoxIdx = -1;
    res = wasm.iv_action(a, b);
  }
  hoverDetail = "";
  syncUi();
  render();
  return res;
}

function step(dt = 0.05) {
  if (!wasm) return 0;
  const d = Number(dt) || 0.05;
  simClock += d;
  const wasRunning = Boolean(gU32()[G.RUN]);
  if (!wasRunning) wasm.set_run(1);
  const res = wasm.step_studio(d);
  if (!wasRunning) wasm.set_run(0);
  syncUi();
  render();
  return res;
}

function resetStudio() {
  if (!wasm) return;
  const mode = wasm.get_mode();
  wasm.init_studio(7700);
  wasm.set_mode(mode);
  if (reducedMotion) wasm.set_run(0);
  shareMask = -1;
  clearModeSelections();
  simClock = 0;
  syncUi();
  render();
  notice("Reset Algebra Compute to deterministic seed 7700.");
}

function dispatch(action, arg = 0) {
  if (!wasm) return;
  if (action === "toggle_run") {
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    syncUi();
    render();
  } else if (action === "reset") {
    resetStudio();
  } else if (action === "step") {
    step(Number(arg) || 0.05);
  }
}

function callTool(name, args = {}) {
  if (!wasm) return { error: "WASM initializing" };
  const a = args || {};
  if (name === "set_mode") setMode(a.mode !== undefined ? a.mode : 0);
  else if (name === "nt_action") runAction(0, a.act ?? 1, a.arg ?? 0);
  else if (name === "ntt_action") runAction(1, a.act ?? 1, a.arg ?? 0);
  else if (name === "sym_action") runAction(2, a.act ?? 1, a.arg ?? 0);
  else if (name === "iv_action") runAction(3, a.act ?? 1, a.arg ?? 0);
  else if (name === "set_param") setParam(a.id !== undefined ? a.id : (a.pid ?? 0), a.value !== undefined ? a.value : (a.val ?? 0));
  else if (name === "step") step(a.dt ?? 0.05);
  else if (name === "reset") resetStudio();
  else wasm.mcp_exec(6, 0, 0);
  return buildState();
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0", id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_algebra_compute", version: "0.3.0" },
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
    const state = callTool(p.name, p.arguments || {});
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(state, null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// ---- UI Synchronization (Formula Banner, Param Strip, Transport Strip) ----
function configurePresetSelect(mode) {
  const sel = $("preset");
  if (!sel || presetConfiguredMode === mode) return;
  presetConfiguredMode = mode;
  sel.textContent = "";
  const list = MODE_PRESETS[mode] || [];
  for (const item of list) {
    const opt = document.createElement("option");
    opt.value = item.value;
    opt.textContent = item.label;
    sel.appendChild(opt);
  }
}

function applyPresetSelect(mode, rawVal) {
  const v = Number(rawVal) | 0;
  if (mode === 0) runAction(0, 1, v);
  else if (mode === 1) runAction(1, 1, v);
  else if (mode === 2) runAction(2, 1, v);
  else runAction(3, 1, v);
}

function setStat(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setEngCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `eng-v${tone ? " " + tone : ""}`;
}

function syncUi() {
  if (typeof document === "undefined") return;
  if (!wasm || !memory) {
    for (let i = 0; i < 4; i++) {
      const tab = $("mode-" + i);
      if (tab) {
        const on = i === currentMode;
        tab.setAttribute("aria-current", String(on));
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
      }
      const pnl = $("panel-" + i);
      if (pnl) pnl.hidden = i !== currentMode;
    }
    return;
  }

  const u = gU32();
  const iv = gI32();
  const fv = gF32();
  const mode = wasm.get_mode();
  currentMode = mode;

  // Nav tabs, mode panels, and engine quick-jump pills
  for (let i = 0; i < 4; i++) {
    const on = i === mode;
    const tab = $("mode-" + i);
    if (tab) {
      tab.setAttribute("aria-current", String(on));
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    const pnl = $("panel-" + i);
    if (pnl) pnl.hidden = !on;
  }
  for (const cell of all("[data-jump-mode]")) {
    cell.classList.toggle("is-current", Number(cell.dataset.jumpMode) === mode);
  }

  // Header preset select
  configurePresetSelect(mode);
  const sel = $("preset");
  if (sel) {
    const idx = mode === 0 ? u[G.NT_PRESET]
      : mode === 1 ? u[G.NTT_PRESET]
      : mode === 2 ? u[G.SYM_PRESET]
      : u[G.IV_PRESET];
    sel.value = String(idx);
  }

  // Extract live quantities across all 4 engines
  const n = u[G.NT_N];
  const nf = clamp(u[G.NT_NFACT], 0, 16) | 0;
  const facts = Array.from(gU32At(OFF.NT_FACT, nf));
  const isPrime = u[G.NT_IS_PRIME] !== 0;
  const isCarm = u[G.NT_IS_CARM] !== 0;
  const ntOk = Boolean(u[G.NT_PROD_OK] && u[G.NT_BEZ_OK] && u[G.NT_CRT_OK] && u[G.NT_TS_OK]);

  const nttN = u[G.NTT_N];
  const gfp = u[G.NTT_GF_P];
  const nRoots = u[G.NTT_NROOTS];
  const shK = u[G.NTT_SH_K];
  const shN = u[G.NTT_SH_N];
  const shAct = u[G.NTT_SH_ACT];
  const shOk = u[G.NTT_SH_OK] !== 0;
  const convOk = u[G.NTT_CONV_OK] !== 0 && u[G.NTT_RT_OK] !== 0;

  const symPr = clamp(u[G.SYM_PRESET], 0, 2) | 0;
  const symOrd = u[G.SYM_ORDER];
  const x0 = fv[G.SYM_X0];
  const dfSym = fv[G.SYM_DF_SYM];
  const tRmse = fv[G.SYM_TRMSE];
  const schErr = Math.abs(fv[G.SYM_SCH_ERR]);
  const symOk = u[G.SYM_FD_OK] !== 0 && u[G.SYM_SCH_OK] !== 0;

  const ivPr = clamp(u[G.IV_PRESET], 0, 2) | 0;
  const ivSurf = clamp(u[G.IV_SURF], 0, 1) | 0;
  const rLo = fv[G.IV_RLO];
  const rHi = fv[G.IV_RHI];
  const fLo = fv[G.IV_FLO];
  const fHi = fv[G.IV_FHI];
  const brouwer = u[G.IV_BROUWER] !== 0;

  // ---- Editorial Formula & Proof Statement Banner ----
  const eyebrowEl = $("formula-eyebrow");
  const mainEl = $("formula-main");
  const badgeEl = $("formula-badge");
  const srcEl = $("source-label");
  const detEl = $("detail");

  if (mode === 0) {
    const presetInfo = NT_PRESETS.find((p) => p.n === n);
    const factStr = facts.length > 0 ? facts.join(" × ") : String(n);
    const suffix = presetInfo ? presetInfo.note : (isPrime ? "Irreducible Prime" : `Composite (${nf} factors)`);
    if (eyebrowEl) eyebrowEl.textContent = "01 / BIGINT & NUMBER THEORY · MILLER-RABIN · POLLARD-RHO · BÉZOUT · CRT";
    if (mainEl) {
      mainEl.textContent = isPrime
        ? `${n} = ${n} · ${suffix} · 6/6 MR Pass`
        : `${n} = ${factStr} · ${suffix}`;
    }
    if (badgeEl) {
      badgeEl.textContent = !ntOk ? "CERT FAULT" : (isPrime ? "PRIME" : (isCarm ? "CARMICHAEL" : "COMPOSITE"));
      badgeEl.dataset.tone = !ntOk ? "fault" : (isPrime ? "ok" : (isCarm ? "warn" : "info"));
    }
    if (srcEl) srcEl.textContent = "Pollard-Rho Orbit & Miller-Rabin Witness Grid · Hover or Click Orbit Nodes";
    if (detEl) detEl.textContent = hoverDetail || `n=${n} · ${nf}F · GCD=${u[G.NT_GCD_G]} · ${ntOk ? "4/4 VERIFIED" : "CHECK"}`;
  } else if (mode === 1) {
    if (eyebrowEl) eyebrowEl.textContent = `02 / COOLEY-TUKEY RADIX-2 NTT (MOD 998244353) · GF(${gfp}) ROOTS · SHAMIR (${shK}-OF-${shN})`;
    if (mainEl) {
      mainEl.textContent = `NTT(N=${nttN}) · GF(${gfp}) [${nRoots} roots] · Shamir ${shAct}/${shN} (k=${shK}) · ${shOk ? "Reconstructed" : "Under Quorum"}`;
    }
    if (badgeEl) {
      badgeEl.textContent = !convOk ? "CONV FAULT" : (shOk ? "CONV EXACT" : "UNDER QUORUM");
      badgeEl.dataset.tone = !convOk ? "fault" : (shOk ? "ok" : "warn");
    }
    if (srcEl) srcEl.textContent = "Radix-2 Butterfly Lattice & Shamir Quorum · Hover Stages or Click Share Cards";
    if (detEl) detEl.textContent = hoverDetail || `N=${nttN} · GF(${gfp}) · QUORUM ${shAct}/${shK} · ${convOk ? "BIT-EXACT" : "ERR"}`;
  } else if (mode === 2) {
    if (eyebrowEl) eyebrowEl.textContent = `03 / SYMBOLIC AST DIFFERENTIATION · TAYLOR O(${symOrd}) · 2×2 HESSIAN SCHWARZ`;
    if (mainEl) {
      mainEl.textContent = `f(x) = ${SYM_NAMES[symPr]}  ⇒  f'(${fmtSigned(x0, 2)}) = ${fmtSigned(dfSym, 4)}  ·  T_${symOrd} RMSE ${tRmse.toFixed(4)}`;
    }
    if (badgeEl) {
      badgeEl.textContent = symOk ? `SCHWARZ ${schErr < 1e-12 ? "0.0" : schErr.toExponential(1)}` : "SCHWARZ ERR";
      badgeEl.dataset.tone = symOk ? "ok" : "fault";
    }
    if (srcEl) srcEl.textContent = "Symbolic AST/AD & Taylor Scope · Drag Scope Horizontally to Scrub x₀ · Inspect AST Nodes";
    if (detEl) detEl.textContent = hoverDetail || `x₀=${fmtSigned(x0, 2)} · f'(x₀)=${fmtSigned(dfSym, 4)} · ${u[G.SYM_NODES]} AST NODES`;
  } else {
    if (eyebrowEl) eyebrowEl.textContent = `04 / CERTIFIED INTERVAL ARITHMETIC · 1D NEWTON · 2D ${IV_SURF_NAMES[ivSurf].toUpperCase()} B&B`;
    if (mainEl) {
      mainEl.textContent = `f(x) = ${IV_FN_NAMES[ivPr]} · x* ∈ [${rLo.toFixed(5)}, ${rHi.toFixed(5)}] · min f* ∈ [${fLo.toFixed(3)}, ${fHi.toFixed(3)}]`;
    }
    if (badgeEl) {
      badgeEl.textContent = brouwer ? "BROUWER OK" : "CONVERGING";
      badgeEl.dataset.tone = brouwer ? "ok" : "warn";
    }
    if (srcEl) srcEl.textContent = `2D ${IV_SURF_NAMES[ivSurf]} Branch-and-Bound & 1D Interval Newton · Hover or Click Proof Boxes`;
    if (detEl) detEl.textContent = hoverDetail || `${u[G.IV_ACTIVE]} ACT / ${u[G.IV_PRUNED]} PRN · w=${fv[G.IV_RWIDTH].toExponential(1)}`;
  }

  // ---- Mode-Specific Parameter Strip Controls ----
  // Panel 0
  for (const b of all("[data-nt-preset]")) {
    const pi = Number(b.dataset.ntPreset);
    b.setAttribute("aria-pressed", String(NT_PRESETS[pi]?.n === n));
  }
  if ($("nt-n-val")) $("nt-n-val").textContent = n > 999999 ? (NT_PRESETS.find((p) => p.n === n)?.tag || String(n)) : String(n);
  setStat("r0-gcd", `${u[G.NT_GCD_G]} (${u[G.NT_BEZ_OK] ? "OK" : "ERR"})`, u[G.NT_BEZ_OK] ? "ok" : "fault");
  setStat("r0-crt", `x=${u[G.NT_CRT_X]}`, u[G.NT_CRT_OK] ? "info" : "fault");
  setStat("r0-ts", `${u[G.NT_TS_R]}²≡${u[G.NT_TS_A]}`, u[G.NT_TS_OK] ? "ok" : "fault");

  // Panel 1
  for (const b of all("[data-ntt-size]")) {
    b.setAttribute("aria-pressed", String(NTT_SIZES[Number(b.dataset.nttSize)] === nttN));
  }
  if ($("ntt-gfp-val")) $("ntt-gfp-val").textContent = `p=${gfp}`;
  if ($("ntt-sh-val")) $("ntt-sh-val").textContent = `${shAct}/${shN}`;
  if ($("ntt-k-val")) $("ntt-k-val").textContent = String(shK);
  setStat("r1-conv", convOk ? "EXACT" : "ERR", convOk ? "ok" : "fault");
  setStat("r1-quorum", shOk ? `${shAct}/${shK} OK` : `${shAct}/${shK} LOCK`, shOk ? "ok" : "warn");

  // Panel 2
  for (const b of all("[data-sym-preset]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.symPreset) === symPr));
  }
  if ($("sym-ord-val")) $("sym-ord-val").textContent = String(symOrd);
  const x0Input = $("sym-x0");
  if (x0Input) {
    x0Input.value = x0.toFixed(2);
    setRangeFill(x0Input);
  }
  if ($("sym-x0-val")) $("sym-x0-val").textContent = fmtSigned(x0, 2);
  setStat("r2-rmse", tRmse.toFixed(4), "info");
  setStat("r2-schwarz", symOk ? "0.0 OK" : "ERR", symOk ? "ok" : "fault");
  setStat("r2-nodes", String(u[G.SYM_NODES]), "info");

  // Panel 3
  for (const b of all("[data-iv-preset]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.ivPreset) === ivPr));
  }
  for (const b of all("[data-iv-surf]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.ivSurf) === ivSurf));
  }
  if ($("iv-newton-val")) $("iv-newton-val").textContent = String(u[G.IV_NSTEPS]);
  if ($("iv-splits-val")) $("iv-splits-val").textContent = String(u[G.IV_SPLITS]);
  setStat("r3-boxes", `${u[G.IV_ACTIVE]}A/${u[G.IV_PRUNED]}P`, brouwer ? "ok" : "warn");

  // ---- Lower Transport Strip ----
  const running = Boolean(u[G.RUN]);
  const playBtn = $("play");
  if (playBtn) {
    playBtn.setAttribute("aria-label", running ? "Pause" : "Play");
    const useEl = playBtn.querySelector("use");
    if (useEl) useEl.setAttribute("href", running ? "#i-pause" : "#i-play");
  }
  if ($("clock")) $("clock").textContent = formatClock(simClock);
  const kb = Math.round(wasmBytes / 1024);
  if ($("wasm-meta")) $("wasm-meta").textContent = `WASM #77 · ${importCount} IMP · ${kb} KB`;
  if ($("help-wasm")) $("help-wasm").textContent = `web_algebra_compute.wasm · ${importCount} IMP · ${kb} KB`;
  if ($("status-hash")) $("status-hash").textContent = `HASH ${hex32(wasm.get_hash())}`;

  // 4-Engine Cross-Summary
  setEngCell("st-nt", isPrime ? `${n} P` : (isCarm ? `${n} CARM` : `${n} ${nf}F`), isPrime ? "ok" : (isCarm ? "warn" : "info"));
  setEngCell("st-ntt", `N=${nttN} ${shAct}/${shK}`, convOk && shOk ? "ok" : (!convOk ? "fault" : "warn"));
  setEngCell("st-sym", `O(${symOrd}) ${fmtSigned(x0, 1)}`, symOk ? "ok" : "fault");
  setEngCell("st-iv", brouwer ? `x*=${((rLo + rHi) * 0.5).toFixed(3)}` : `${u[G.IV_ACTIVE]}A`, brouwer ? "ok" : "warn");
}

// ---- Canvas Scope Rendering ----
function render() {
  if (typeof document === "undefined" || !wasm || !memory) return;
  const canvas = $("scope");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, Math.round(rect.width));
  const h = Math.max(200, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);

  const mode = wasm.get_mode();
  const baseState = {
    memory,
    basePtr,
    pointer: pointer.inside ? pointer : null,
  };

  if (mode === 0) {
    lastHits = drawBigIntNtStage(ctx, w, h, {
      ...baseState,
      hoverOrbit: selectedOrbitIdx,
    }) || {};
  } else if (mode === 1) {
    lastHits = drawPolyNttStage(ctx, w, h, {
      ...baseState,
      activeStage: selectedStageIdx,
      shareMask,
    }) || {};
  } else if (mode === 2) {
    lastHits = drawSymDiffStage(ctx, w, h, {
      ...baseState,
      hoverAst: selectedAstIdx,
    }) || {};
  } else {
    lastHits = drawIntervalArithStage(ctx, w, h, {
      ...baseState,
      hoverBox: selectedBoxIdx,
    }) || {};
  }

  ctx.restore();
}

// ---- Direct Canvas Interactivity (orbitHits, stageHits, shareHits, symRect drag, astHits, boxHits) ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function scrubSymX0(localX) {
  if (!wasm || !lastHits.symRect) return;
  const r = lastHits.symRect;
  const frac = clamp((localX - r.x) / Math.max(1, r.w), 0, 1);
  const xMin = Number.isFinite(r.xMin) ? r.xMin : -3.0;
  const xMax = Number.isFinite(r.xMax) ? r.xMax : 3.0;
  const rawX = xMin + frac * (xMax - xMin);
  const x0 = clamp(Math.round(rawX * 20) / 20, -2.5, 2.5);
  wasm.set_run(0);
  wasm.set_param(22, x0);
  hoverDetail = `SCRUB x₀ = ${fmtSigned(gF32()[G.SYM_X0], 2)} · f'(x₀) = ${fmtSigned(gF32()[G.SYM_DF_SYM], 4)}`;
  syncUi();
  render();
}

function toggleShamirShare(hitIdx) {
  if (!wasm || !memory) return;
  const u = gU32();
  const shN = clamp(u[G.NTT_SH_N] || 5, 2, 8) | 0;
  const curAct = clamp(u[G.NTT_SH_ACT], 0, shN) | 0;
  let mask = shareMask >= 0 ? shareMask : ((1 << curAct) - 1);
  mask ^= (1 << hitIdx);
  let nextCount = popcountMask(mask, shN);
  // Keep at least 1 share if WASM enforces minimum 1
  if (nextCount < 1) {
    mask = 1 << hitIdx;
    nextCount = 1;
  }
  wasm.ntt_action(3, nextCount);
  const actualAct = u[G.NTT_SH_ACT];
  shareMask = actualAct === nextCount ? mask : -1;
  const shK = u[G.NTT_SH_K];
  hoverDetail = `SHARE #${hitIdx + 1} ${(mask >> hitIdx) & 1 ? "ON" : "OFF"} · QUORUM ${actualAct}/${shK} ${u[G.NTT_SH_OK] ? "RECONSTRUCTED" : "LOCKED"}`;
  syncUi();
  render();
}

function bindScopeGestures() {
  const canvas = $("scope");
  if (!canvas) return;

  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const updateCursorAndHover = (x, y) => {
    canvas.classList.remove("is-ew", "is-pointer", "is-grab", "is-grabbing");
    if (!wasm) return;
    const mode = wasm.get_mode();
    let det = "";

    if (mode === 0) {
      const hit = (lastHits.orbitHits || []).find((h) => inRect(x, y, h));
      if (hit) {
        canvas.classList.add("is-pointer");
        det = `ORBIT STEP ${hit.idx} · x_${hit.idx} = ${hit.val}`;
      }
    } else if (mode === 1) {
      const shHit = (lastHits.shareHits || []).find((h) => inRect(x, y, h));
      if (shHit) {
        canvas.classList.add("is-pointer");
        det = `CLICK TO TOGGLE SHARE #${shHit.idx + 1} (${shHit.active ? "ACTIVE" : "OFF"})`;
      } else {
        const stHit = (lastHits.stageHits || []).find((h) => inRect(x, y, h));
        if (stHit) {
          canvas.classList.add("is-pointer");
          det = `BUTTERFLY STAGE S${stHit.stage + 1} · m = ${1 << (stHit.stage + 1)}`;
        }
      }
    } else if (mode === 2) {
      if (draggingSymX0 || inRect(x, y, lastHits.symRect)) {
        canvas.classList.add("is-ew");
        if (draggingSymX0) return;
        det = `DRAG HORIZONTALLY TO SCRUB x₀ (NOW ${fmtSigned(gF32()[G.SYM_X0], 2)})`;
      } else {
        const astHit = (lastHits.astHits || []).find((h) => inRect(x, y, h));
        if (astHit) {
          canvas.classList.add("is-pointer");
          det = `AST NODE[${astHit.idx}] "${astHit.op}"`;
        }
      }
    } else {
      const bHit = (lastHits.boxHits || []).find((h) => inRect(x, y, h));
      if (bHit) {
        canvas.classList.add("is-pointer");
        det = `BOX#${bHit.idx} x∈[${bHit.xLo.toFixed(2)},${bHit.xHi.toFixed(2)}] y∈[${bHit.yLo.toFixed(2)},${bHit.yHi.toFixed(2)}] f∈[${bHit.fLo.toFixed(2)},${bHit.fHi.toFixed(2)}]`;
      }
    }

    if (det !== hoverDetail) {
      hoverDetail = det;
      const detEl = $("detail");
      if (detEl && det) detEl.textContent = det;
      else if (!det) syncUi();
    }
  };

  canvas.addEventListener("pointerdown", (e) => {
    const p = toLocal(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
    wakeClean();
    if (!wasm) return;
    const mode = wasm.get_mode();

    if (mode === 0) {
      const hit = (lastHits.orbitHits || []).find((h) => inRect(p.x, p.y, h));
      if (hit) {
        selectedOrbitIdx = selectedOrbitIdx === hit.idx ? -1 : hit.idx;
        hoverDetail = `LOCKED ORBIT STEP ${hit.idx} · x_${hit.idx} = ${hit.val}`;
        syncUi();
        render();
      }
    } else if (mode === 1) {
      const shHit = (lastHits.shareHits || []).find((h) => inRect(p.x, p.y, h));
      if (shHit) {
        toggleShamirShare(shHit.idx);
        return;
      }
      const stHit = (lastHits.stageHits || []).find((h) => inRect(p.x, p.y, h));
      if (stHit) {
        selectedStageIdx = selectedStageIdx === stHit.stage ? -1 : stHit.stage;
        hoverDetail = `STAGE S${stHit.stage + 1} · m = ${1 << (stHit.stage + 1)} ISOLATED`;
        syncUi();
        render();
      }
    } else if (mode === 2) {
      if (inRect(p.x, p.y, lastHits.symRect)) {
        draggingSymX0 = true;
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add("is-ew");
        scrubSymX0(p.x);
        return;
      }
      const astList = lastHits.astHits || [];
      const astArrIdx = astList.findIndex((h) => inRect(p.x, p.y, h));
      if (astArrIdx >= 0) {
        const hit = astList[astArrIdx];
        selectedAstIdx = selectedAstIdx === astArrIdx ? -1 : astArrIdx;
        hoverDetail = `AST NODE[${hit.idx}] "${hit.op}" INSPECTED`;
        syncUi();
        render();
      }
    } else {
      const bHit = (lastHits.boxHits || []).find((h) => inRect(p.x, p.y, h));
      if (bHit) {
        selectedBoxIdx = selectedBoxIdx === bHit.idx ? -1 : bHit.idx;
        hoverDetail = `BOX#${bHit.idx} x∈[${bHit.xLo.toFixed(2)},${bHit.xHi.toFixed(2)}] y∈[${bHit.yLo.toFixed(2)},${bHit.yHi.toFixed(2)}] f∈[${bHit.fLo.toFixed(2)},${bHit.fHi.toFixed(2)}]`;
        syncUi();
        render();
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = toLocal(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
    wakeClean();
    if (draggingSymX0) {
      scrubSymX0(p.x);
      return;
    }
    updateCursorAndHover(p.x, p.y);
    render();
  });

  const endDrag = () => {
    if (!draggingSymX0) return;
    draggingSymX0 = false;
    canvas.classList.remove("is-ew");
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    if (draggingSymX0) return;
    pointer.inside = false;
    hoverDetail = "";
    canvas.classList.remove("is-ew", "is-pointer", "is-grab", "is-grabbing");
    syncUi();
    render();
  });
}

// ---- Export: 1280×800 Plate PNG & Algebraic Certificate JSON ----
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
  if (!wasm || !memory) throw new Error("WASM not ready.");
  const w = 1280;
  const h = 800;
  const headH = 86;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d");
  if (!g) throw new Error("2D canvas unavailable.");

  g.fillStyle = PAL.bed;
  g.fillRect(0, 0, w, h);

  // Header strip on exported plate
  g.fillStyle = PAL.face;
  g.fillRect(0, 0, w, headH);
  g.fillStyle = PAL.signal;
  g.fillRect(0, 0, 4, headH);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · ALGEBRA COMPUTE", 22, 12);

  g.fillStyle = PAL.muted;
  g.font = '400 10.5px "JetBrains Mono", monospace';
  g.fillText($("formula-eyebrow")?.textContent || "", 22, 34);

  g.fillStyle = PAL.ink;
  g.font = '400 19px "JetBrains Mono", monospace';
  g.fillText($("formula-main")?.textContent || "", 22, 52);

  g.textAlign = "right";
  g.fillStyle = PAL.signal;
  g.font = '600 11px "JetBrains Mono", monospace';
  g.fillText($("formula-badge")?.textContent || "", w - 22, 16);
  g.fillStyle = PAL.secondary;
  g.font = '400 10.5px "JetBrains Mono", monospace';
  g.fillText($("detail")?.textContent || "", w - 22, 36);
  g.fillStyle = PAL.muted;
  g.fillText(`${$("wasm-meta")?.textContent || ""} · ${$("status-hash")?.textContent || ""}`, w - 22, 56);

  g.strokeStyle = PAL.rule;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = wasm.get_mode();
  const expState = { memory, basePtr, pointer: null };
  if (mode === 0) drawBigIntNtStage(g, w, sh, { ...expState, hoverOrbit: selectedOrbitIdx });
  else if (mode === 1) drawPolyNttStage(g, w, sh, { ...expState, activeStage: selectedStageIdx, shareMask });
  else if (mode === 2) drawSymDiffStage(g, w, sh, { ...expState, hoverAst: selectedAstIdx });
  else drawIntervalArithStage(g, w, sh, { ...expState, hoverBox: selectedBoxIdx });
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `algebra-compute-stage-0${mode + 1}.png`);
}

async function copyCertificateJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic ALGEBRA COMPUTE",
    exportedAt: new Date().toISOString(),
    formula: $("formula-main")?.textContent || "",
    badge: $("formula-badge")?.textContent || "",
    certificate: buildState(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Algebraic certificate JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "algebra-compute-certificate.json");
  return "Clipboard unavailable — downloaded algebraic certificate JSON.";
}

async function copyFormulaStatement() {
  const formula = $("formula-main")?.textContent || "";
  const badge = $("formula-badge")?.textContent || "";
  const text = badge ? `${formula} [${badge}]` : formula;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      notice("Copied formula statement to clipboard.");
      return;
    }
  } catch { /* fall through */ }
  notice(text);
}

// ---- Bind All Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
    b.addEventListener("keydown", (e) => {
      const i = Number(b.dataset.mode);
      if (e.key === "ArrowRight") { e.preventDefault(); setMode((i + 1) % 4); $("mode-" + ((i + 1) % 4))?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setMode((i + 3) % 4); $("mode-" + ((i + 3) % 4))?.focus(); }
    });
  }
  for (const cell of all("[data-jump-mode]")) {
    cell.addEventListener("click", () => setMode(Number(cell.dataset.jumpMode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));
  $("copy-formula")?.addEventListener("click", copyFormulaStatement);
  $("reset")?.addEventListener("click", resetStudio);
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("exit-clean")?.addEventListener("click", () => setClean(false));

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active algebraic engine, formula certificate, parameters, and deterministic WASM state hash.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 algebraic plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyCertificateJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Panel 0: BigInt / NT
  for (const b of all("[data-nt-preset]")) {
    b.addEventListener("click", () => runAction(0, 1, Number(b.dataset.ntPreset)));
  }
  $("nt-n-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const cur = gU32()[G.NT_N];
    const base = cur > 9999 ? 9999 : cur;
    const next = clamp(base - 2, 15, 9999) | 1;
    setParam(1, next);
  });
  $("nt-n-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const cur = gU32()[G.NT_N];
    const base = cur > 9999 ? 561 : cur;
    const next = clamp(base + 2, 15, 9999) | 1;
    setParam(1, next);
  });

  // Panel 1: Radix-2 NTT
  for (const b of all("[data-ntt-size]")) {
    b.addEventListener("click", () => runAction(1, 2, Number(b.dataset.nttSize)));
  }
  $("ntt-gfp-down")?.addEventListener("click", () => {
    if (!wasm) return;
    runAction(1, 1, (gU32()[G.NTT_PRESET] + 3) % 4);
  });
  $("ntt-gfp-up")?.addEventListener("click", () => {
    if (!wasm) return;
    runAction(1, 1, (gU32()[G.NTT_PRESET] + 1) % 4);
  });
  $("ntt-sh-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    runAction(1, 3, clamp(u[G.NTT_SH_ACT] - 1, 1, Math.max(2, u[G.NTT_SH_N])));
  });
  $("ntt-sh-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    runAction(1, 3, clamp(u[G.NTT_SH_ACT] + 1, 1, Math.max(2, u[G.NTT_SH_N])));
  });
  $("ntt-k-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    runAction(1, 4, clamp(u[G.NTT_SH_K] - 1, 2, Math.max(2, u[G.NTT_SH_N])));
  });
  $("ntt-k-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    runAction(1, 4, clamp(u[G.NTT_SH_K] + 1, 2, Math.max(2, u[G.NTT_SH_N])));
  });

  // Panel 2: Symbolic Diff
  for (const b of all("[data-sym-preset]")) {
    b.addEventListener("click", () => runAction(2, 1, Number(b.dataset.symPreset)));
  }
  $("sym-ord-down")?.addEventListener("click", () => {
    if (!wasm) return;
    runAction(2, 2, clamp(gU32()[G.SYM_ORDER] - 1, 1, 7));
  });
  $("sym-ord-up")?.addEventListener("click", () => {
    if (!wasm) return;
    runAction(2, 2, clamp(gU32()[G.SYM_ORDER] + 1, 1, 7));
  });
  $("sym-x0")?.addEventListener("input", (e) => {
    setRangeFill(e.target);
    setParam(22, Number(e.target.value));
  });

  // Panel 3: Interval Arith
  for (const b of all("[data-iv-preset]")) {
    b.addEventListener("click", () => runAction(3, 1, Number(b.dataset.ivPreset)));
  }
  for (const b of all("[data-iv-surf]")) {
    b.addEventListener("click", () => runAction(3, 2, Number(b.dataset.ivSurf)));
  }
  $("iv-newton-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(32, clamp(gU32()[G.IV_NSTEPS] - 1, 1, 8));
  });
  $("iv-newton-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(32, clamp(gU32()[G.IV_NSTEPS] + 1, 1, 8));
  });
  $("iv-splits-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(gU32()[G.IV_SPLITS] - 4, 4, 48));
  });
  $("iv-splits-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(gU32()[G.IV_SPLITS] + 4, 4, 48));
  });

  // Footer transport
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("step-btn")?.addEventListener("click", () => step(0.05));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === ".") { e.preventDefault(); step(0.05); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "f") { e.preventDefault(); setClean(!document.body.classList.contains("clean")); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => setReducedMotion(ui.reduced));
  if (typeof ResizeObserver !== "undefined" && $("stage")) {
    new ResizeObserver(() => render()).observe($("stage"));
  }
  bindScopeGestures();
}

// ---- Animation Loop ----
function tick(ts) {
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 0.016;
  lastTs = ts;
  if (wasm && memory) {
    const running = Boolean(gU32()[G.RUN]);
    if (running && !reducedMotion) {
      simClock += dt;
      wasm.step_studio(dt);
      syncUi();
      render();
    }
  }
  rafId = requestAnimationFrame(tick);
}

// ---- Synchronous Global MCP & Studio Bridges (Safe Before WASM Resolves) ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  getState: buildState,
  snapshot: buildState,
  call: mcpCall,
  callMcp: mcpCall,
  setMode,
  setParam,
  step,
  runAction,
  dispatch,
  setEdges,
  setReducedMotion,
  attachWasm,
  exports: null,
  init_studio: (seed) => { if (!wasm) return 0; const r = wasm.init_studio(Number(seed || 7700)); shareMask = -1; clearModeSelections(); syncUi(); render(); return r; },
  step_studio: (dt) => { if (!wasm) return 0; const r = wasm.step_studio(Number(dt || 0.016)); syncUi(); render(); return r; },
  nt_action: (a, b) => runAction(0, a, b),
  ntt_action: (a, b) => runAction(1, a, b),
  sym_action: (a, b) => runAction(2, a, b),
  iv_action: (a, b) => runAction(3, a, b),
  set_mode: (m) => setMode(m),
  set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); syncUi(); render(); return v; },
  set_param: (pid, val) => setParam(pid, val),
  mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncUi(); render(); return v; },
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
  get_tel_ptr: () => telPtr,
  get_snap_ptr: (m) => (wasm ? wasm.get_snap_ptr(Number(m || 0)) : 0),
  navigate(n) {
    if (!Number.isInteger(n) || n < 0 || n > 3) return { ok: false };
    setMode(n);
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
  mcpTools: () => ({ app: "web_algebra_compute", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
}

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  if (qs.get("reduced") === "1" || ui.reduced) reducedMotion = true;

  const [wasmBuf] = await Promise.all([
    fetch("./web_algebra_compute.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load web_algebra_compute.wasm (HTTP ${r.status})`);
      return r.arrayBuffer();
    }),
    ui.loadFonts(),
  ]);

  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();

  if (qs.get("clean") === "1") setClean(true);
  if (reducedMotion || qs.get("still") === "1") wasm.set_run(0);

  ready = true;
  syncUi();
  render();
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}

export { mcpApi, OFF, G };
