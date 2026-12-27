// SPDX-License-Identifier: MIT
// FORMAL VERIFY · CDCL SAT, Stratified Datalog, Exact-Q SMT Simplex & WASM 1.0 Fuel VM (Zero-Import Blood WASM #74)

import {
  PAL,
  drawSatStage,
  drawDatalogStage,
  drawSmtStage,
  drawWasmVmStage,
} from "../components/verify/verify_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["sat_cdcl", "datalog_fixpoint", "smt_simplex", "wasm_validate"];
const SAT_NAMES = ["8-Queens", "4-Queens", "Petersen 3C", "PHP(4,3)"];
const DL_NAMES = ["Reach + !neg", "RBAC + Deny", "Neg Cycle"];
const SMT_NAMES = ["2D LP Polytope", "Farkas UNSAT", "QF_IDL Sched"];
const WVM_NAMES = ["fib(n)", "gcd(a,b)", "mem_sum", "Type Fault", "Fuel Trap"];
const DL_NODES = ["r", "a", "b", "c", "d", "iso"];

const OP_NAMES = {
  0x02: "block", 0x03: "loop", 0x0b: "end", 0x0c: "br", 0x0d: "br_if",
  0x20: "local.get", 0x21: "local.set", 0x28: "i32.load", 0x41: "i32.const",
  0x42: "i64.const", 0x45: "i32.eqz", 0x4e: "i32.ge_s", 0x6a: "i32.add",
  0x6c: "i32.mul", 0x6f: "i32.rem_s",
};

// Exact byte offsets matching examples/web_formal_verify/src/main.blood
const OFF = {
  SAT_MODEL: 1024, SAT_BOARD: 1280,
  SAT_CL_OFF: 2048, SAT_CL_LEN: 7168, SAT_LITS: 12288,
  SAT_ASSIGN: 45056, SAT_LEVEL: 45568, SAT_REASON: 46080, SAT_TRAIL: 46592, SAT_TLIM: 47104,
  SAT_ACT: 47616, SAT_LEARN: 48640,
  SAT_RUP_OFF: 49152, SAT_RUP_LEN: 51200, SAT_RUP_LITS: 53248,
  DL_REL_META: 57344, DL_ADJ: 57600, DL_REACH: 57856, DL_NODE: 58112, DL_RBAC: 58176, DL_PROV: 58304, DL_STRATA: 58560,
  SMT_PATH: 65536, SMT_DIFF: 65792, SMT_CYC: 65824, SMT_TAB_N: 66048, SMT_TAB_D: 66560, SMT_BASIS: 67072,
  WVM_BIN: 73728, WVM_TRACE: 74000, WVM_MEM: 74512, WVM_LOCALS: 75280,
  SAT_SNAP: 81920, DL_SNAP: 82944, SMT_SNAP: 83968, WVM_SNAP: 84992,
};

// Exact register table in OFF_G (0..127)
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SAT_PRESET: 16, SAT_LOCK_ON: 17, SAT_LOCK_COL: 18, SAT_STATUS: 19, SAT_VERIFIED: 20, SAT_VARS: 21,
  SAT_ORIG_CLAUSES: 22, SAT_LEARNED: 23, SAT_DECISIONS: 24, SAT_PROPS: 25, SAT_CONFLICTS: 26, SAT_RUP_STEPS: 27, SAT_SOLVES: 28, SAT_SNAP_LEN: 29,
  DL_PRESET: 40, DL_TOGGLE: 41, DL_STATUS: 42, DL_STRATA_CNT: 43, DL_ITERS: 44, DL_EDB_CNT: 45,
  DL_IDB_CNT: 46, DL_NEG_CNT: 47, DL_REL_CNT: 48, DL_PROV_LEN: 49, DL_FOCUS: 50, DL_EVALS: 51, DL_SNAP_LEN: 52,
  SMT_PRESET: 64, SMT_RHS: 65, SMT_STRICT: 66, SMT_STATUS: 67, SMT_VERIFIED: 68, SMT_PIVOTS: 69, SMT_PATH_LEN: 70,
  SMT_X_NUM: 71, SMT_X_DEN: 72, SMT_Y_NUM: 73, SMT_Y_DEN: 74, SMT_OBJ_NUM: 75, SMT_OBJ_DEN: 76,
  SMT_FK0_NUM: 77, SMT_FK0_DEN: 78, SMT_FK1_NUM: 79, SMT_FK1_DEN: 80, SMT_RHS2: 81, SMT_SOLVES: 82, SMT_SNAP_LEN: 83,
  WVM_PRESET: 88, WVM_ARG0: 89, WVM_ARG1: 90, WVM_FUEL_BUDGET: 91, WVM_FUEL_USED: 92, WVM_FUEL_LEFT: 93,
  WVM_DECODE_OK: 94, WVM_VAL_OK: 95, WVM_EXEC_STATUS: 96, WVM_RESULT: 97, WVM_BYTE_LEN: 98, WVM_FAULT_OFF: 99,
  WVM_IMPORTS: 100, WVM_EXPORTS: 101, WVM_TRACE_LEN: 102, WVM_EXEC_STEPS: 103, WVM_RUNS: 104, WVM_SNAP_LEN: 105,
};

const PARAM_IDS = {
  sat_preset: 0, sat_lock_on: 1, sat_lock_col: 2,
  dl_preset: 10, dl_toggle: 11, dl_focus: 12,
  smt_preset: 20, smt_rhs: 21, smt_b1: 21, smt_strict: 22, smt_rhs2: 23, smt_b2: 23,
  wvm_preset: 30, wvm_arg0: 31, wvm_arg1: 32, wvm_fuel: 33, wvm_fuel_budget: 33,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Formal Verification Workbench snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (sat_cdcl|datalog_fixpoint|smt_simplex|wasm_validate or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "sat_action", description: "SAT action (1=preset 0..3, 2=toggle_lock, 3=set_lock_col 0..7, 4=next_lock, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "datalog_action", description: "Datalog action (1=preset 0..2, 2=toggle_fact, 3=set_focus 0..5, 4=next_focus, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "smt_action", description: "SMT action (1=preset 0..2, 2=toggle_strict, 3=set_rhs, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "wvm_action", description: "WASM VM action (1=preset 0..4, 2=set_arg0, 3=set_fuel, 4=eval, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "set_param", description: "Set numeric parameter pid (0..2 SAT, 10..12 Datalog, 20..23 SMT, 30..33 WVM) or named id.", inputSchema: { type: "object", properties: { pid: { type: "number" }, id: { type: "string" }, val: { type: "number" }, value: { type: "number" } } } },
  { name: "step", description: "Advance workbench clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset workbench to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "8-Queens" },
    { value: "1", label: "4-Queens" },
    { value: "2", label: "Petersen 3-Color" },
    { value: "3", label: "PHP(4,3) UNSAT" },
  ],
  [
    { value: "0", label: "Reach + !neg" },
    { value: "1", label: "RBAC + Deny" },
    { value: "2", label: "Neg Cycle (Refused)" },
  ],
  [
    { value: "0", label: "2D LP Polytope" },
    { value: "1", label: "Farkas UNSAT" },
    { value: "2", label: "QF_IDL Schedule" },
  ],
  [
    { value: "0", label: "fib(n)" },
    { value: "1", label: "gcd(a,b)" },
    { value: "2", label: "mem_sum" },
    { value: "3", label: "Type Err Fault" },
    { value: "4", label: "Fuel Trap" },
  ],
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
let satSnapPtr = 0;
let dlSnapPtr = 0;
let smtSnapPtr = 0;
let wvmSnapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

let selectedWvmStep = -1;
let draggingRhs = false;
let lastHit = null;
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let clockFrame = 0;

const pointer = { x: -999, y: -999, inside: false };

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gI32() { return new Int32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }
function gI32At(off, n) { return new Int32Array(memory.buffer, basePtr + off, n); }
function gU8At(off, n) { return new Uint8Array(memory.buffer, basePtr + off, n); }
function fmtRat(n, d) { return d === 1 || d === 0 ? String(n) : `${n}/${d}`; }

function utf8Ptr(ptrAddr, len) {
  if (!len || !ptrAddr) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptrAddr, len));
}

function safeJsonPtr(ptrAddr, len) {
  const raw = utf8Ptr(ptrAddr, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function unpackStackTypes(packed) {
  const sp = (packed >>> 16) & 0xff;
  const items = [];
  for (let i = 0; i < Math.min(sp, 6); i++) {
    const t = (packed >>> (i * 2)) & 3;
    items.push(t === 2 ? "i64" : "i32");
  }
  return { sp, items };
}

// ---- Exact WASM State Readers (matching verify_scopes.js signatures) ----
function buildSatState(withPointer = true) {
  const u = gU32();
  const preset = clamp(u[G.SAT_PRESET], 0, 3);
  return {
    preset,
    status: u[G.SAT_STATUS],
    sat: u[G.SAT_STATUS] === 1,
    verified: u[G.SAT_VERIFIED] !== 0,
    vars: u[G.SAT_VARS],
    origClauses: u[G.SAT_ORIG_CLAUSES],
    learned: u[G.SAT_LEARNED],
    decisions: u[G.SAT_DECISIONS],
    props: u[G.SAT_PROPS],
    conflicts: u[G.SAT_CONFLICTS],
    rupSteps: u[G.SAT_RUP_STEPS],
    lockOn: u[G.SAT_LOCK_ON] !== 0,
    lockCol: u[G.SAT_LOCK_COL],
    board: gU32At(OFF.SAT_BOARD, 16),
    levels: gU32At(OFF.SAT_LEVEL, 66),
    reasons: gI32At(OFF.SAT_REASON, 66),
    trail: gI32At(OFF.SAT_TRAIL, 80),
    clOff: gU32At(OFF.SAT_CL_OFF, 1280),
    clLen: gU32At(OFF.SAT_CL_LEN, 1280),
    lits: gI32At(OFF.SAT_LITS, 8192),
    rOff: gU32At(OFF.SAT_RUP_OFF, 32),
    rLen: gU32At(OFF.SAT_RUP_LEN, 32),
    rLits: gI32At(OFF.SAT_RUP_LITS, 512),
    pointer: withPointer ? pointer : null,
  };
}

function buildDatalogState(withPointer = true) {
  const u = gU32();
  const provLen = clamp(u[G.DL_PROV_LEN], 0, 6);
  return {
    preset: clamp(u[G.DL_PRESET], 0, 2),
    status: u[G.DL_STATUS],
    ok: u[G.DL_STATUS] === 1,
    toggle: u[G.DL_TOGGLE] !== 0,
    focus: u[G.DL_FOCUS] % 6,
    strataCnt: u[G.DL_STRATA_CNT],
    iters: u[G.DL_ITERS],
    edbCnt: u[G.DL_EDB_CNT],
    idbCnt: u[G.DL_IDB_CNT],
    negCnt: u[G.DL_NEG_CNT],
    relCnt: u[G.DL_REL_CNT],
    adj: gU32At(OFF.DL_ADJ, 64),
    reachIter: gU32At(OFF.DL_REACH, 64),
    nodeStates: gU32At(OFF.DL_NODE, 6),
    rbac: gU32At(OFF.DL_RBAC, 16),
    relMeta: gU32At(OFF.DL_REL_META, 32),
    prov: gU32At(OFF.DL_PROV, provLen * 4),
    provLen,
    pointer: withPointer ? pointer : null,
  };
}

function buildSmtState(withPointer = true) {
  const u = gU32();
  const iv = gI32();
  const pathLen = clamp(u[G.SMT_PATH_LEN], 0, 16);
  return {
    preset: clamp(u[G.SMT_PRESET], 0, 2),
    rhs: u[G.SMT_RHS],
    rhs2: u[G.SMT_RHS2],
    strict: u[G.SMT_STRICT] !== 0,
    status: u[G.SMT_STATUS],
    verified: u[G.SMT_VERIFIED] !== 0,
    pivots: u[G.SMT_PIVOTS],
    xNum: iv[G.SMT_X_NUM],
    xDen: u[G.SMT_X_DEN],
    yNum: iv[G.SMT_Y_NUM],
    yDen: u[G.SMT_Y_DEN],
    objNum: iv[G.SMT_OBJ_NUM],
    objDen: u[G.SMT_OBJ_DEN],
    fk0Num: iv[G.SMT_FK0_NUM],
    fk0Den: u[G.SMT_FK0_DEN],
    fk1Num: iv[G.SMT_FK1_NUM],
    fk1Den: u[G.SMT_FK1_DEN],
    path: gI32At(OFF.SMT_PATH, pathLen * 4),
    pathLen,
    diff: gI32At(OFF.SMT_DIFF, 4),
    tabN: gI32At(OFF.SMT_TAB_N, 32),
    tabD: gI32At(OFF.SMT_TAB_D, 32),
    basis: gU32At(OFF.SMT_BASIS, 3),
    draggingRhs,
    pointer: withPointer ? pointer : null,
  };
}

function buildWvmState(withPointer = true) {
  const u = gU32();
  const iv = gI32();
  const traceLen = clamp(u[G.WVM_TRACE_LEN], 0, 24);
  const byteLen = clamp(u[G.WVM_BYTE_LEN], 0, 96);
  return {
    preset: clamp(u[G.WVM_PRESET], 0, 4),
    arg0: u[G.WVM_ARG0],
    arg1: u[G.WVM_ARG1],
    fuelBudget: u[G.WVM_FUEL_BUDGET],
    fuelUsed: u[G.WVM_FUEL_USED],
    fuelLeft: u[G.WVM_FUEL_LEFT],
    decodeOk: u[G.WVM_DECODE_OK] !== 0,
    valOk: u[G.WVM_VAL_OK] !== 0,
    execStatus: u[G.WVM_EXEC_STATUS],
    result: iv[G.WVM_RESULT],
    faultOff: u[G.WVM_FAULT_OFF],
    execSteps: u[G.WVM_EXEC_STEPS],
    trace: gU32At(OFF.WVM_TRACE, traceLen * 4),
    traceLen,
    bin: gU8At(OFF.WVM_BIN, byteLen),
    byteLen,
    mem: gI32At(OFF.WVM_MEM, 8),
    locals: gI32At(OFF.WVM_LOCALS, 5),
    selectedStep: selectedWvmStep,
    pointer: withPointer ? pointer : null,
  };
}

// ---- Deterministic Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      loading: true,
      studio: "web_formal_verify",
      studio_id: 74,
      milestone: 74,
      mode: currentMode,
      modeName: MODES[currentMode] || "sat_cdcl",
      mode_name: MODES[currentMode] || "sat_cdcl",
      mode_index: currentMode,
      frame: 0,
      running: false,
      hash: "0x00000000",
      edges,
      reducedMotion,
    };
  }
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true,
    loading: false,
    studio: "web_formal_verify",
    studio_id: 74,
    milestone: 74,
    mode,
    modeName: MODES[mode] || "sat_cdcl",
    mode_name: MODES[mode] || "sat_cdcl",
    mode_index: mode,
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    wasm_bytes: wasmBytes,
    pointers: { basePtr, telPtr, satSnapPtr, dlSnapPtr, smtSnapPtr, wvmSnapPtr },
    sat_cdcl: safeJsonPtr(satSnapPtr, u[G.SAT_SNAP_LEN]),
    datalog_fixpoint: safeJsonPtr(dlSnapPtr, u[G.DL_SNAP_LEN]),
    smt_simplex: safeJsonPtr(smtSnapPtr, u[G.SMT_SNAP_LEN]),
    wasm_validate: safeJsonPtr(wvmSnapPtr, u[G.WVM_SNAP_LEN]),
  };
}

// ---- Notice & Focus Helpers ----
function notice(text = "", ms = 3600) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (!document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1400);
}

function setClean(on) {
  document.body.classList.toggle("clean", on);
  const btn = $("clean");
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Show controls (F)" : "Focus / Clean view (F)";
  }
  wakeClean();
  render(0.016);
}

// ---- Header Preset Select Sync ----
function populatePresetSelect(mode) {
  const sel = $("preset");
  if (!sel || presetConfiguredMode === mode) return;
  presetConfiguredMode = mode;
  const opts = MODE_PRESETS[mode] || MODE_PRESETS[0];
  sel.replaceChildren(
    ...opts.map((o) => {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      return opt;
    })
  );
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  const idx = Number(val) | 0;
  if (mode === 0) wasm.sat_action(1, idx);
  else if (mode === 1) wasm.datalog_action(1, idx);
  else if (mode === 2) wasm.smt_action(1, idx);
  else {
    selectedWvmStep = -1;
    wasm.wvm_action(1, idx);
  }
  syncUi();
  render(0.016);
}

// ---- DOM & Telemetry Sync ----
function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setStat(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setFooterCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `fv-v${tone ? ` ${tone}` : ""}`;
}

function getWvmArgRange(preset) {
  if (preset === 1) return { min: 1, max: 120 };
  if (preset === 2) return { min: 1, max: 8 };
  return { min: 0, max: 20 };
}

function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const iv = gI32();
  const f = gF32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      tab.setAttribute("aria-current", String(i === mode));
      tab.classList.toggle("is-active", i === mode);
    }
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);

  const sel = $("preset");
  if (sel) {
    const activePreset = mode === 0
      ? u[G.SAT_PRESET]
      : mode === 1
        ? u[G.DL_PRESET]
        : mode === 2
          ? u[G.SMT_PRESET]
          : u[G.WVM_PRESET];
    sel.value = String(activePreset);
  }

  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }

  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(f[G.TIME]);

  const metaKb = Math.round(wasmBytes / 1024);
  const capEl = $("capture-rate");
  if (capEl) capEl.textContent = `WASM #74 · ${importCount} IMP · ${metaKb} KB`;
  const helpWasm = $("help-wasm");
  if (helpWasm) helpWasm.textContent = `web_formal_verify.wasm · ${importCount} IMP · ${metaKb} KB`;

  // Live 4-cell footer telemetry across all 4 engines
  const satOk = u[G.SAT_STATUS] === 1;
  const dlOk = u[G.DL_STATUS] === 1;
  const smtSt = u[G.SMT_STATUS];
  const wvmSt = u[G.WVM_EXEC_STATUS];

  setFooterCell("f-sat", satOk ? `SAT · ${u[G.SAT_VARS]}V` : `UNSAT · ${u[G.SAT_RUP_STEPS]}R`, satOk ? "ok" : "fault");
  setFooterCell("f-datalog", dlOk ? `OK · ${u[G.DL_IDB_CNT]} IDB` : "NEG CYC", dlOk ? "ok" : "fault");
  setFooterCell("f-smt", smtSt === 1 ? `OPT ${fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN])}` : (smtSt === 2 ? "FARKAS" : "NEG CYC"), smtSt === 1 ? "ok" : "fault");
  setFooterCell("f-wasm", wvmSt === 1 ? `RES ${iv[G.WVM_RESULT]}` : (wvmSt === 2 ? "TYPE ERR" : "FUEL TRAP"), wvmSt === 1 ? "ok" : "fault");

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const srcLabel = $("source-label");
  const detail = $("detail");

  if (mode === 0) {
    const pr = clamp(u[G.SAT_PRESET], 0, 3);
    const maxCol = pr === 1 ? 3 : (pr === 2 ? 2 : 7);
    const colVal = clamp(u[G.SAT_LOCK_COL], 0, maxCol);
    const lockOn = u[G.SAT_LOCK_ON] !== 0;
    const verified = u[G.SAT_VERIFIED] !== 0;

    if (eyebrow) eyebrow.textContent = `01 / CDCL SAT SOLVER · ${SAT_NAMES[pr]} · 1-UIP & RUP`;
    if (metric) metric.textContent = satOk ? `SAT · ${u[G.SAT_VARS]}V` : `UNSAT · ${u[G.SAT_RUP_STEPS]} RUP`;
    if (stamp) {
      if (satOk) {
        stamp.textContent = verified ? "MODEL VERIFIED" : "SAT";
        stamp.dataset.tone = "ok";
      } else {
        stamp.textContent = "UNSAT · RUP";
        stamp.dataset.tone = "fault";
      }
    }
    if (srcLabel) {
      srcLabel.textContent = pr <= 1
        ? "1-UIP Implication Graph & N-Queens Witness · Click Any Chessboard Column to Lock Queen 0"
        : "1-UIP Implication Graph & RUP Certificate Trace · Hover Nodes for Clause Provenance";
    }
    if (detail) {
      detail.textContent = `${SAT_NAMES[pr].toUpperCase()} · ${u[G.SAT_ORIG_CLAUSES]}C · ${u[G.SAT_CONFLICTS]} CONF · ${lockOn ? `LOCK ${pr === 2 ? `C${colVal}` : `COL ${colVal}`}` : "UNLOCKED"}`;
    }

    for (const b of all("[data-sat-preset]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.satPreset) === pr));
    }
    const colEl = $("sat-col-val");
    if (colEl) colEl.textContent = pr === 2 ? `c${colVal}` : `col ${colVal}`;
    if ($("sat-col-down")) $("sat-col-down").disabled = colVal <= 0;
    if ($("sat-col-up")) $("sat-col-up").disabled = colVal >= maxCol;
    $("sat-lock")?.setAttribute("aria-pressed", String(lockOn));

    setStat("r0-decisions", String(u[G.SAT_DECISIONS]), "info");
    setStat("r0-props", String(u[G.SAT_PROPS]), "ok");
    setStat("r0-rup", `${u[G.SAT_RUP_STEPS]} (${u[G.SAT_LEARNED]} lrn)`, satOk ? "" : "fault");
  } else if (mode === 1) {
    const pr = clamp(u[G.DL_PRESET], 0, 2);
    const foc = u[G.DL_FOCUS] % 6;
    const tog = u[G.DL_TOGGLE] !== 0;

    if (eyebrow) eyebrow.textContent = `02 / STRATIFIED DATALOG · ${DL_NAMES[pr]} · SEMI-NAIVE FIXPOINT`;
    if (metric) metric.textContent = dlOk ? "FIXPOINT OK" : "NEG CYCLE";
    if (stamp) {
      stamp.textContent = dlOk ? "STRATIFIED" : "UNSTRATIFIABLE";
      stamp.dataset.tone = dlOk ? "ok" : "fault";
    }
    if (srcLabel) srcLabel.textContent = "Stratified Fixpoint & Provenance Graph · Click Any Node (r, a, b, c, d, iso) to Inspect Chain";
    if (detail) detail.textContent = `FOCUS ${DL_NODES[foc]} · ${u[G.DL_STRATA_CNT]} STRATA · ${u[G.DL_ITERS]} ITERS · ${u[G.DL_NEG_CNT]} !NEG`;

    for (const b of all("[data-dl-preset]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.dlPreset) === pr));
    }
    const focEl = $("dl-focus-val");
    if (focEl) focEl.textContent = DL_NODES[foc];
    if ($("dl-focus-down")) $("dl-focus-down").disabled = foc <= 0;
    if ($("dl-focus-up")) $("dl-focus-up").disabled = foc >= 5;

    const togBtn = $("dl-toggle");
    if (togBtn) {
      togBtn.setAttribute("aria-pressed", String(tog));
      togBtn.textContent = pr === 0
        ? (tog ? "Bridge b→c: On" : "Bridge b→c: Off")
        : pr === 1
          ? (tog ? "Deny(db): Off" : "Deny(db): On")
          : (tog ? "Self !p" : "Indirect p↔!q");
    }

    setStat("r1-strata", String(u[G.DL_STRATA_CNT]), dlOk ? "ok" : "fault");
    setStat("r1-iters", String(u[G.DL_ITERS]), "info");
    setStat("r1-tuples", `${u[G.DL_EDB_CNT]} / ${u[G.DL_IDB_CNT]}`);
  } else if (mode === 2) {
    const pr = clamp(u[G.SMT_PRESET], 0, 2);
    const rhs = u[G.SMT_RHS];
    const rhs2 = u[G.SMT_RHS2];
    const strict = u[G.SMT_STRICT] !== 0;
    const optStr = fmtRat(iv[G.SMT_OBJ_NUM], u[G.SMT_OBJ_DEN]);
    const fkStr = `(${fmtRat(iv[G.SMT_FK0_NUM], u[G.SMT_FK0_DEN])}, ${fmtRat(iv[G.SMT_FK1_NUM], u[G.SMT_FK1_DEN])})`;

    if (eyebrow) eyebrow.textContent = `03 / EXACT-Q SMT SIMPLEX · ${SMT_NAMES[pr]} · BLAND PIVOTING`;
    if (metric) metric.textContent = smtSt === 1 ? `OPT ${optStr}` : (smtSt === 2 ? `FARKAS ${optStr}` : `NEG CYC ${optStr}`);
    if (stamp) {
      if (smtSt === 1) { stamp.textContent = strict ? "SAT · STRICT δ" : "SAT · OPTIMAL"; stamp.dataset.tone = "ok"; }
      else if (smtSt === 2) { stamp.textContent = "FARKAS UNSAT"; stamp.dataset.tone = "fault"; }
      else { stamp.textContent = "NEG-CYCLE UNSAT"; stamp.dataset.tone = "fault"; }
    }
    if (srcLabel) {
      srcLabel.textContent = pr < 2
        ? "Rational LP Polytope & Simplex Tableau · Drag Inside Polytope to Shift b1 Across SAT / Farkas UNSAT"
        : "QF_IDL Difference-Logic Graph & Bellman-Ford Schedule · Adjust Deadline b1 or Strict <";
    }
    if (detail) {
      detail.textContent = `x*=${fmtRat(iv[G.SMT_X_NUM], u[G.SMT_X_DEN])}, y*=${fmtRat(iv[G.SMT_Y_NUM], u[G.SMT_Y_DEN])} · b1=${rhs} · b2=${rhs2}`;
    }

    for (const b of all("[data-smt-preset]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.smtPreset) === pr));
    }
    if ($("smt-b1-val")) $("smt-b1-val").textContent = String(rhs);
    if ($("smt-b2-val")) $("smt-b2-val").textContent = String(rhs2);
    if ($("smt-b1-down")) $("smt-b1-down").disabled = rhs <= 1;
    if ($("smt-b1-up")) $("smt-b1-up").disabled = rhs >= 20;
    if ($("smt-b2-down")) $("smt-b2-down").disabled = rhs2 <= 6;
    if ($("smt-b2-up")) $("smt-b2-up").disabled = rhs2 >= 20;
    $("smt-strict")?.setAttribute("aria-pressed", String(strict));

    setStat("r2-pivots", String(u[G.SMT_PIVOTS]), "info");
    setStat("r2-opt", smtSt === 1 ? optStr : "INFEAS", smtSt === 1 ? "ok" : "fault");
    setStat("r2-farkas", smtSt === 2 ? fkStr : "—", smtSt === 2 ? "fault" : "");
  } else {
    const pr = clamp(u[G.WVM_PRESET], 0, 4);
    const arg0 = u[G.WVM_ARG0];
    const fuel = u[G.WVM_FUEL_BUDGET];
    const fuelUsed = u[G.WVM_FUEL_USED];
    const valOk = u[G.WVM_VAL_OK] !== 0;
    const decOk = u[G.WVM_DECODE_OK] !== 0;
    const res = iv[G.WVM_RESULT];
    const argRange = getWvmArgRange(pr);

    if (eyebrow) eyebrow.textContent = `04 / WASM 1.0 VM & VALIDATOR · ${WVM_NAMES[pr]} · METERED FUEL`;
    if (metric) metric.textContent = wvmSt === 1 ? `RESULT ${res}` : (wvmSt === 2 ? `FAULT @0x${u[G.WVM_FAULT_OFF].toString(16)}` : `FUEL ${fuelUsed}/${fuel}`);
    if (stamp) {
      if (wvmSt === 1) { stamp.textContent = "TYPE SOUND"; stamp.dataset.tone = "ok"; }
      else if (wvmSt === 2) { stamp.textContent = "TYPE FAULT"; stamp.dataset.tone = "fault"; }
      else { stamp.textContent = "FUEL TRAP"; stamp.dataset.tone = "warn"; }
    }
    if (srcLabel) srcLabel.textContent = "WASM Bytecode Disassembly, Operand Stack & Linear Memory · Click Any Opcode Step to Inspect";

    const traceLen = clamp(u[G.WVM_TRACE_LEN], 0, 24);
    const tr = gU32At(OFF.WVM_TRACE, traceLen * 4);
    const selIdx = selectedWvmStep >= 0 && selectedWvmStep < traceLen ? selectedWvmStep : Math.max(0, traceLen - 1);
    if (detail) {
      if (traceLen > 0) {
        const pc = tr[selIdx * 4];
        const op = tr[selIdx * 4 + 1];
        const aft = unpackStackTypes(tr[selIdx * 4 + 3]);
        const opName = OP_NAMES[op] || `0x${op.toString(16)}`;
        detail.textContent = `PC 0x${pc.toString(16).padStart(2, "0")} ${opName} · STACK [${aft.items.join(",") || "∅"}] · MEM[0]=${gI32At(OFF.WVM_MEM, 1)[0]}`;
      } else {
        detail.textContent = `DECODE ${decOk ? "OK" : "ERR"} · VALID ${valOk ? "OK" : "ERR"} · FUEL ${fuelUsed}/${fuel}`;
      }
    }

    for (const b of all("[data-wvm-preset]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.wvmPreset) === pr));
    }
    if ($("wvm-arg0-val")) $("wvm-arg0-val").textContent = String(arg0);
    if ($("wvm-fuel-val")) $("wvm-fuel-val").textContent = String(fuel);
    if ($("wvm-arg0-down")) $("wvm-arg0-down").disabled = arg0 <= argRange.min;
    if ($("wvm-arg0-up")) $("wvm-arg0-up").disabled = arg0 >= argRange.max;
    if ($("wvm-fuel-down")) $("wvm-fuel-down").disabled = fuel <= 10;
    if ($("wvm-fuel-up")) $("wvm-fuel-up").disabled = fuel >= 1000;

    setStat("r3-validate", decOk && valOk ? "OK" : "TYPE ERR", decOk && valOk ? "ok" : "fault");
    setStat("r3-result", wvmSt === 1 ? String(res) : "HALT", wvmSt === 1 ? "info" : "fault");
    setStat("r3-fuel", `${fuelUsed}/${fuel}`, wvmSt === 3 ? "warn" : "");
  }
}

// ---- Canvas 60 FPS Renderer ----
function sizeCanvas(canvas) {
  if (!canvas) return null;
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function render(dt = 0.016) {
  if (!wasm || typeof document === "undefined") return;
  const scoped = sizeCanvas($("scope"));
  if (!scoped) return;

  const mode = wasm.get_mode();
  currentMode = mode;

  if (mode === 0) lastHit = drawSatStage(scoped.ctx, scoped.w, scoped.h, buildSatState(true));
  else if (mode === 1) lastHit = drawDatalogStage(scoped.ctx, scoped.w, scoped.h, buildDatalogState(true));
  else if (mode === 2) lastHit = drawSmtStage(scoped.ctx, scoped.w, scoped.h, buildSmtState(true));
  else lastHit = drawWasmVmStage(scoped.ctx, scoped.w, scoped.h, buildWvmState(true));
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm) {
    const u = gU32();
    const running = !reducedMotion && u[G.RUN] !== 0;
    if (running) {
      const prevHash = wasm.get_hash();
      wasm.step_studio(dt);
      if (wasm.get_hash() !== prevHash || (++clockFrame % 4) === 0) syncUi();
    }
    render(dt);
  }
}

// ---- Studio Control & MCP Bridge API ----
function setEdges(shape) {
  edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = edges;
  return edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (reducedMotion && wasm) wasm.set_run(0);
  syncUi();
  return reducedMotion;
}

function resolveParamId(k) {
  if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
  const s = String(k || "").trim().toLowerCase();
  if (/^\d+$/.test(s)) return Number(s);
  return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
}

function setParam(id, value) {
  if (!wasm) return false;
  const pid = resolveParamId(id);
  if (pid < 0) return false;
  const ok = wasm.set_param(pid, Number(value)) !== 0;
  syncUi();
  render(0.016);
  return ok;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : /^\d+$/.test(String(m || "").trim())
      ? clamp(Number(m), 0, 3)
      : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  draggingRhs = false;
  selectedWvmStep = -1;
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  syncUi();
  render(0.016);
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const stepDt = Number(dt) || 0.02;
  const u = gU32();
  const wasPaused = u[G.RUN] === 0;
  if (wasPaused) wasm.set_run(1);
  const h = wasm.step_studio(stepDt);
  if (wasPaused) wasm.set_run(0);
  syncUi();
  render(0.016);
  return h;
}

function runAction(domain, act, arg = 0) {
  if (!wasm) return null;
  if (domain === "sat_cdcl" || domain === "sat") wasm.sat_action(Number(act), Number(arg || 0));
  else if (domain === "datalog_fixpoint" || domain === "datalog" || domain === "dl") wasm.datalog_action(Number(act), Number(arg || 0));
  else if (domain === "smt_simplex" || domain === "smt") wasm.smt_action(Number(act), Number(arg || 0));
  else if (domain === "wasm_validate" || domain === "wvm" || domain === "wasm") {
    if (Number(act) === 1 || Number(act) === 5) selectedWvmStep = -1;
    wasm.wvm_action(Number(act), Number(arg || 0));
  }
  syncUi();
  render(0.016);
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(7400);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  selectedWvmStep = -1;
  draggingRhs = false;
  syncUi();
  render(0.016);
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const u = gU32();
  if (action === "mode") { setMode(Number(payload) || 0); return snapshot(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") step(Number(payload) || 0.05);
  else if (action === "reset") resetStudio();
  syncUi();
  render(0.016);
  return snapshot();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM initializing" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req.id === undefined ? 1 : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_formal_verify", version: "0.3.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {};
    const name = p.name || "";
    const a = p.arguments || {};
    if (name === "get_state") {
      wasm.mcp_exec(6, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "set_mode") {
      setMode(a.mode !== undefined ? a.mode : 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "sat_action") {
      wasm.sat_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "datalog_action") {
      wasm.datalog_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "smt_action") {
      wasm.smt_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "wvm_action") {
      if (Number(a.act || 1) === 1 || Number(a.act || 1) === 5) selectedWvmStep = -1;
      wasm.wvm_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.pid !== undefined ? a.pid : a.id);
      const val = Number(a.val !== undefined ? a.val : a.value);
      if (pid >= 0) wasm.set_param(pid, val);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "step") {
      step(Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "reset") {
      resetStudio();
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else {
      wasm.mcp_exec(6, 0, 0);
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }
  } else {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
  }
  syncUi();
  render(0.016);
  return { jsonrpc: "2.0", id, result };
}

function attachWasm(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
  exportCount = WebAssembly.Module.exports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  wasm.init_studio(7400);
  basePtr = wasm.get_base_ptr();
  telPtr = wasm.get_tel_ptr();
  satSnapPtr = wasm.get_sat_snap_ptr();
  dlSnapPtr = wasm.get_dl_snap_ptr();
  smtSnapPtr = wasm.get_smt_snap_ptr();
  wvmSnapPtr = wasm.get_wvm_snap_ptr();
  mcpApi.exports = wasm;
  return snapshot();
}

// ---- Interactive Canvas Gestures ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function scrubSmtRhsFromPointer(x, y) {
  if (!wasm || !lastHit || !lastHit.polyRect) return;
  const u = gU32();
  const pr = clamp(u[G.SMT_PRESET], 0, 2);
  if (pr >= 2) return;
  const r = lastHit.polyRect;
  const padL = 32;
  const padB = 24;
  const gx = r.x + padL;
  const gy = r.y + 30;
  const gw = Math.max(40, r.w - padL - 16);
  const gh = Math.max(40, r.h - padB - 40);
  const nx = clamp((x - gx) / gw, 0, 1) * 14;
  const ny = clamp(1 - (y - gy) / gh, 0, 1) * 14;
  const nextB1 = pr === 0
    ? clamp(Math.round(nx + ny), 1, 20)
    : clamp(Math.round(1.5 * (nx + ny)), 4, 20);
  if (nextB1 !== u[G.SMT_RHS]) {
    wasm.set_param(21, nextB1);
    syncUi();
  }
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ptrHover = false;
  let grabHover = false;

  if (currentMode === 0) {
    if (Array.isArray(lastHit.boardCols) && lastHit.boardCols.some((c) => inRect(x, y, c))) ptrHover = true;
  } else if (currentMode === 1) {
    if (Array.isArray(lastHit.nodeHits) && lastHit.nodeHits.some((n) => inRect(x, y, n))) ptrHover = true;
  } else if (currentMode === 2 && wasm && gU32()[G.SMT_PRESET] < 2) {
    const rh = lastHit.rhsHandle;
    const onHandle = rh && Math.hypot(x - rh.x, y - rh.y) <= (rh.r || 10) + 6;
    if (onHandle || inRect(x, y, lastHit.polyRect)) grabHover = true;
  } else if (currentMode === 3) {
    if (Array.isArray(lastHit.stepHits) && lastHit.stepHits.some((s) => inRect(x, y, s))) ptrHover = true;
  }

  sc.classList.toggle("is-grabbing", draggingRhs);
  sc.classList.toggle("is-grab", !draggingRhs && grabHover);
  sc.classList.toggle("is-pointer", !draggingRhs && !grabHover && ptrHover);
}

function bindScopeGestures() {
  const sc = $("scope");
  if (!sc) return;

  sc.addEventListener("pointermove", (e) => {
    const rect = sc.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.inside = true;
    wakeClean();
    if (draggingRhs && currentMode === 2) {
      scrubSmtRhsFromPointer(pointer.x, pointer.y);
    }
    updateScopeCursor(pointer.x, pointer.y);
    render(0.016);
  });

  const stopDrag = () => {
    if (draggingRhs) {
      draggingRhs = false;
      updateScopeCursor(pointer.x, pointer.y);
      render(0.016);
    }
  };

  sc.addEventListener("pointerup", stopDrag);
  sc.addEventListener("pointercancel", stopDrag);

  sc.addEventListener("pointerleave", () => {
    if (!draggingRhs) {
      pointer.inside = false;
      pointer.x = -999;
      pointer.y = -999;
      updateScopeCursor(-999, -999);
      render(0.016);
    }
  });

  sc.addEventListener("pointerdown", (e) => {
    if (!ready || !wasm || !e.isPrimary || e.button !== 0 || !lastHit) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    wakeClean();

    if (currentMode === 0 && Array.isArray(lastHit.boardCols)) {
      const hitCol = lastHit.boardCols.find((c) => inRect(x, y, c));
      if (hitCol) {
        wasm.set_param(1, 1);
        wasm.set_param(2, hitCol.col);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 1 && Array.isArray(lastHit.nodeHits)) {
      const hitNode = lastHit.nodeHits.find((n) => inRect(x, y, n));
      if (hitNode) {
        const nid = hitNode.id !== undefined ? hitNode.id : hitNode.i;
        wasm.datalog_action(3, nid);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 2 && gU32()[G.SMT_PRESET] < 2) {
      const rh = lastHit.rhsHandle;
      const onHandle = rh && Math.hypot(x - rh.x, y - rh.y) <= (rh.r || 10) + 8;
      if (onHandle || inRect(x, y, lastHit.polyRect)) {
        draggingRhs = true;
        sc.setPointerCapture?.(e.pointerId);
        scrubSmtRhsFromPointer(x, y);
        updateScopeCursor(x, y);
        render(0.016);
      }
    } else if (currentMode === 3 && Array.isArray(lastHit.stepHits)) {
      const hitStep = lastHit.stepHits.find((s) => inRect(x, y, s));
      if (hitStep) {
        selectedWvmStep = hitStep.idx;
        syncUi();
        render(0.016);
      }
    }
  });
}

// ---- Export Plate PNG (1280x800) & Proof Certificate JSON ----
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
  const w = 1280, h = 800, headH = 88;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.stage;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · FORMAL VERIFY", 22, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("hero-eyebrow")?.textContent || "", 22, 36);

  g.fillStyle = PAL.ink;
  g.font = '600 32px "IBM Plex Sans Condensed", sans-serif';
  g.fillText($("hero-metric")?.textContent || "", 22, 50);

  g.fillStyle = PAL.signal;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.textAlign = "right";
  g.fillText($("hero-stamp")?.textContent || "", w - 22, 22);
  g.fillStyle = PAL.muted;
  g.fillText($("source-label")?.textContent || "", w - 22, 42);
  g.fillText($("detail")?.textContent || "", w - 22, 60);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = wasm.get_mode();
  if (mode === 0) drawSatStage(g, w, sh, buildSatState(false));
  else if (mode === 1) drawDatalogStage(g, w, sh, buildDatalogState(false));
  else if (mode === 2) drawSmtStage(g, w, sh, buildSmtState(false));
  else drawWasmVmStage(g, w, sh, buildWvmState(false));
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `formal-verify-stage-0${mode + 1}.png`);
}

async function copyProofCertificateJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic FORMAL VERIFY",
    exportedAt: new Date().toISOString(),
    certificate: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Proof certificate JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "formal-verify-certificate.json");
  return "Clipboard unavailable — downloaded proof certificate JSON.";
}

// ---- Bind All Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("reset")?.addEventListener("click", resetStudio);
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active verification engine, proof certificates, and parameters.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 proof plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyProofCertificateJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Mode 0: CDCL SAT
  for (const b of all("[data-sat-preset]")) {
    b.addEventListener("click", () => runAction("sat_cdcl", 1, Number(b.dataset.satPreset)));
  }
  $("sat-col-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    const next = Math.max(0, u[G.SAT_LOCK_COL] - 1);
    wasm.set_param(1, 1);
    wasm.set_param(2, next);
    syncUi();
    render(0.016);
  });
  $("sat-col-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    const pr = u[G.SAT_PRESET];
    const maxCol = pr === 1 ? 3 : (pr === 2 ? 2 : 7);
    const next = Math.min(maxCol, u[G.SAT_LOCK_COL] + 1);
    wasm.set_param(1, 1);
    wasm.set_param(2, next);
    syncUi();
    render(0.016);
  });
  $("sat-lock")?.addEventListener("click", () => runAction("sat_cdcl", 2, 0));
  $("sat-next")?.addEventListener("click", () => runAction("sat_cdcl", 4, 0));
  $("sat-reset")?.addEventListener("click", () => runAction("sat_cdcl", 5, 0));

  // Mode 1: Datalog
  for (const b of all("[data-dl-preset]")) {
    b.addEventListener("click", () => runAction("datalog_fixpoint", 1, Number(b.dataset.dlPreset)));
  }
  $("dl-focus-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const next = Math.max(0, (gU32()[G.DL_FOCUS] % 6) - 1);
    runAction("datalog_fixpoint", 3, next);
  });
  $("dl-focus-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const next = Math.min(5, (gU32()[G.DL_FOCUS] % 6) + 1);
    runAction("datalog_fixpoint", 3, next);
  });
  $("dl-toggle")?.addEventListener("click", () => runAction("datalog_fixpoint", 2, 0));
  $("dl-reset")?.addEventListener("click", () => runAction("datalog_fixpoint", 5, 0));

  // Mode 2: SMT Simplex
  for (const b of all("[data-smt-preset]")) {
    b.addEventListener("click", () => runAction("smt_simplex", 1, Number(b.dataset.smtPreset)));
  }
  $("smt-b1-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(21, clamp(gU32()[G.SMT_RHS] - 1, 1, 20));
  });
  $("smt-b1-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(21, clamp(gU32()[G.SMT_RHS] + 1, 1, 20));
  });
  $("smt-b2-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(gU32()[G.SMT_RHS2] - 1, 6, 20));
  });
  $("smt-b2-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(gU32()[G.SMT_RHS2] + 1, 6, 20));
  });
  $("smt-strict")?.addEventListener("click", () => runAction("smt_simplex", 2, 0));
  $("smt-reset")?.addEventListener("click", () => runAction("smt_simplex", 4, 0));

  // Mode 3: WASM VM
  for (const b of all("[data-wvm-preset]")) {
    b.addEventListener("click", () => runAction("wasm_validate", 1, Number(b.dataset.wvmPreset)));
  }
  $("wvm-arg0-down")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    const rng = getWvmArgRange(u[G.WVM_PRESET]);
    setParam(31, clamp(u[G.WVM_ARG0] - 1, rng.min, rng.max));
  });
  $("wvm-arg0-up")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    const rng = getWvmArgRange(u[G.WVM_PRESET]);
    setParam(31, clamp(u[G.WVM_ARG0] + 1, rng.min, rng.max));
  });
  $("wvm-fuel-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(gU32()[G.WVM_FUEL_BUDGET] - 10, 10, 1000));
  });
  $("wvm-fuel-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(gU32()[G.WVM_FUEL_BUDGET] + 10, 10, 1000));
  });
  $("wvm-reset")?.addEventListener("click", () => runAction("wasm_validate", 5, 0));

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
    else if (k === "f") { e.preventDefault(); $("clean")?.click(); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  new ResizeObserver(() => render(0.016)).observe($("stage"));
  bindScopeGestures();
}

// ---- Synchronous Global MCP & Studio Bridges (Safe Before WASM Resolves) ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  getState: snapshot,
  snapshot,
  call: callMcp,
  callMcp,
  setMode,
  setParam,
  step,
  runAction,
  dispatch,
  setEdges,
  setReducedMotion,
  attachWasm,
  exports: null,
  init_studio: (seed) => { if (!wasm) return 0; const r = wasm.init_studio(Number(seed || 7400)); syncUi(); render(0.016); return r; },
  step_studio: (dt) => { if (!wasm) return 0; const r = wasm.step_studio(Number(dt || 0.016)); syncUi(); render(0.016); return r; },
  sat_action: (a, b) => { if (!wasm) return 0; const r = wasm.sat_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  datalog_action: (a, b) => { if (!wasm) return 0; const r = wasm.datalog_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  smt_action: (a, b) => { if (!wasm) return 0; const r = wasm.smt_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  wvm_action: (a, b) => { if (!wasm) return 0; if (Number(a) === 1 || Number(a) === 5) selectedWvmStep = -1; const r = wasm.wvm_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  set_mode: (m) => setMode(Number(m)),
  set_run: (v) => { if (!wasm) return 0; const r = wasm.set_run(Number(v)); syncUi(); render(0.016); return r; },
  set_param: (p, v) => { if (!wasm) return 0; const r = wasm.set_param(Number(p), Number(v)); syncUi(); render(0.016); return r; },
  mcp_exec: (op, a, v) => { if (!wasm) return 0; const r = wasm.mcp_exec(Number(op), Number(a || 0), Number(v || 0)); syncUi(); render(0.016); return r; },
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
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
    const actual = snapshot()[name];
    return { ok: actual === expected, expected, actual };
  },
  mcpTools: () => ({ app: "web_formal_verify", tools: TOOLS.map((t) => t.name) }),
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
    fetch("web_formal_verify.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load web_formal_verify.wasm (HTTP ${r.status})`);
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
  render(0.016);
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
