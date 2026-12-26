// SPDX-License-Identifier: MIT
// COMPILER SSA · CFG/Dom, Opt Passes, RegAlloc & Bytecode VM (Zero-Import Blood WASM #83)

import {
  PAL,
  drawCfgSsaStage,
  drawOptPassesStage,
  drawRegAllocStage,
  drawVmSchedStage,
} from "../components/compiler/compiler_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["cfg_ssa_dom", "ssa_opt_passes", "regalloc_dag", "bytecode_vm"];
const CFG_NAMES = ["Diamond", "While", "Nested", "Irreducible"];
const CFG_BLKS = [
  ["B0 Entry", "B1 Then", "B2 Else", "B3 Merge", "B4 Exit"],
  ["B0 Entry", "B1 Header", "B2 Body", "B3 After", "B4 Exit"],
  ["B0 Entry", "B1 OutHdr", "B2 InHdr", "B3 InBody", "B4 OutLatch", "B5 Epilog", "B6 Exit"],
  ["B0 Entry", "B1 Left", "B2 Right", "B3 Join", "B4 Exit"],
];
const OPT_OPS = ["PARAM", "CONST", "ADD", "SUB", "MUL", "LOOP_SUM", "RET"];
const PASS_NAMES = ["SCCP", "GVN/CSE", "ADCE", "LICM"];
const VM_PROGS = ["Fib(12)", "10k TCO GCD", "SumSq(20)", "Closure"];
const VM_PROG_FULL = [
  "Fibonacci(12) = 144",
  "10k TailCall GCD(70007, 7) = 7",
  "Sum-of-Squares(20) = 2870",
  "Closure Adder(42+i, 100+i) = 1208",
];
const VM_OPS = {
  0: "HALT", 1: "LOADK", 2: "MOV", 3: "ADD", 4: "SUB", 5: "MUL", 7: "ADDI", 8: "SUBI",
  9: "JZ", 11: "JLT", 12: "JMP", 13: "CALL", 14: "RET", 15: "TAILCALL", 16: "MKCLOS", 17: "CALLCLOS",
};
const DAG_NAMES = ["LD a", "LD b", "LD c", "MUL a,b", "ADD b,c", "LD d", "MUL c,d", "ADD 3,4", "SUB 7,6", "ST out"];

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, VM_TRACE_HEAD: 14,
  CFG_PRESET: 16, OPT_MASK: 17, REG_K: 18, VM_PROG: 19,
  CFG_NBLOCKS: 32, CFG_NEDGES: 33, CFG_PHIS: 34, CFG_LOOPS: 35, CFG_IRRED: 36, CFG_MAX_LIVE: 37, CFG_DOM_DEPTH: 38,
  OPT_BEFORE: 40, OPT_AFTER: 41, OPT_RED_PCT: 42, OPT_BSTEPS: 43, OPT_ASTEPS: 44, OPT_STEP_PCT: 45, OPT_EQUIV: 46, OPT_HOIST: 47,
  RA_NINT: 48, RA_LS_SP: 49, RA_GC_SP: 50, RA_COAL: 51, RA_SER: 52, RA_SCH: 53, RA_SPD: 54, RA_MAXP: 55,
  VM_PC: 56, VM_GAS: 57, VM_DEPTH: 58, VM_MAXD: 59, VM_HALT: 60, VM_RES: 61, VM_TAIL: 62, VM_NINSTR: 63,
};

const PARAM_IDS = {
  mode: 0,
  cfg_preset: 1, cfg: 1, preset: 1,
  opt_mask: 2, mask: 2,
  reg_k: 3, k: 3,
  vm_prog: 4, prog: 4,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #83 Compiler/SSA/VM snapshot and telemetry.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Set mode (0=CFG+SSA Dom, 1=SSA Opt Passes, 2=RegAlloc+DAG, 3=Bytecode VM).", inputSchema: { type: "object", properties: { mode: { type: "number" } }, required: ["mode"] } },
  { name: "set_cfg_preset", description: "Set CFG preset (0=Diamond, 1=While, 2=Nested Loop, 3=Irreducible).", inputSchema: { type: "object", properties: { preset: { type: "number" } }, required: ["preset"] } },
  { name: "set_opt_mask", description: "Set SSA pass bitmask (bit0=SCCP, bit1=GVN/CSE, bit2=ADCE, bit3=LICM).", inputSchema: { type: "object", properties: { mask: { type: "number" } }, required: ["mask"] } },
  { name: "toggle_opt_pass", description: "Toggle SSA optimization pass bit (0..3).", inputSchema: { type: "object", properties: { bit: { type: "number" } }, required: ["bit"] } },
  { name: "set_reg_k", description: "Set physical register budget K (2..6).", inputSchema: { type: "object", properties: { k: { type: "number" } }, required: ["k"] } },
  { name: "set_vm_prog", description: "Select Bytecode VM program (0=Fib, 1=10k TailCall GCD, 2=SumSq, 3=Closure).", inputSchema: { type: "object", properties: { prog: { type: "number" } }, required: ["prog"] } },
  { name: "vm_step", description: "Execute N bytecode VM instructions.", inputSchema: { type: "object", properties: { steps: { type: "number" } } } },
  { name: "vm_run_to_halt", description: "Run active bytecode VM program to completion.", inputSchema: { type: "object", properties: {} } },
  { name: "set_param", description: "Set parameter pid (0..4) to val.", inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" } }, required: ["pid", "val"] } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Diamond CFG" },
    { value: "1", label: "While Loop" },
    { value: "2", label: "Nested Loops" },
    { value: "3", label: "Irreducible CFG" },
  ],
  [
    { value: "15", label: "All 4 Passes (15)" },
    { value: "5", label: "SCCP + ADCE (5)" },
    { value: "8", label: "LICM Only (8)" },
    { value: "0", label: "Raw IR (0)" },
  ],
  [
    { value: "2", label: "Budget K=2" },
    { value: "3", label: "Budget K=3" },
    { value: "4", label: "Budget K=4" },
    { value: "5", label: "Budget K=5" },
    { value: "6", label: "Budget K=6" },
  ],
  [
    { value: "0", label: "Fib(12)" },
    { value: "1", label: "10k TCO GCD" },
    { value: "2", label: "SumSq(20)" },
    { value: "3", label: "Closure Adder" },
  ],
];

const SOURCE_HINTS = [
  "CFG & Cooper-Harvey-Kennedy Dominators · Click or Hover Basic Block or IR Row for Dom/DF Focus Cone",
  "SSA Pass Pipeline (SCCP -> GVN/CSE -> ADCE -> LICM) · Click or Hover Any IR Op for Def-Use Cone",
  "Register Allocator (Linear Scan vs Chaitin-Briggs) · Drag Timeline Playhead or Inspect Interference Node",
  "2-Wide Critical-Path DAG Scheduler & Register Bytecode VM · Drag Gantt Cycle or Inspect DAG Node",
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
  damped: (init) => (target) => target,
};

const decoder = new TextDecoder("utf-8");

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let cfgPtr = 0;
let optPtr = 0;
let raPtr = 0;
let vmPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

// Interactive selection & playhead state
let selectedBlock = -1;
let hoverBlock = -1;
let selectedOp = -1;
let hoverOp = -1;
let selectedVar = -1;
let hoverVar = -1;
let selectedDag = -1;
let hoverDag = -1;
let selectedVmRow = -1;

let raPlayTarget = 10;
let raPlayValue = 10;
const raPlayDamper = ui.damped ? ui.damped(10) : (t) => t;
let dagCycleTarget = 4;
let dagCycleValue = 4;
const dagCycleDamper = ui.damped ? ui.damped(4) : (t) => t;

const prevRegs = new Int32Array(16);
let dragKind = null; // "ra" | "sched" | null
let dragMoved = false;
let dragStartX = 0;
let lastHit = null;
let lastListingKey = "";
let lastListingPlain = "";

let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let uiFrame = 0;

const pointer = { x: -999, y: -999, inside: false };

const hex32 = (h) => "0x" + (h >>> 0).toString(16).padStart(8, "0");
const gU32 = () => new Uint32Array(memory.buffer, basePtr, 64);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 64);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 64);

function maskVars(m) {
  const out = [];
  for (let i = 0; i < 4; i++) if (m & (1 << i)) out.push("v" + i);
  return out.length ? out.join(",") : "-";
}

function maskBlks(m, n) {
  const out = [];
  for (let i = 0; i < n; i++) if (m & (1 << i)) out.push("B" + i);
  return out.length ? out.join(",") : "-";
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function readSnapJson() {
  if (!wasm || !memory) return "{}";
  const len = gU32()[G.SNAP_LEN];
  return len ? decoder.decode(new Uint8Array(memory.buffer, snapPtr, len)) : "{}";
}

function safeSnapObj() {
  try { return JSON.parse(readSnapJson()); } catch { return {}; }
}

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function setMetricRow(idx, label, value, tone = "") {
  setText(`mk-${idx}`, label);
  const out = $(`mv-${idx}`);
  if (!out) return;
  out.textContent = value;
  out.className = tone;
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function notice(msg, ms = 2600) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = msg;
  el.hidden = false;
  if (ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---- Stage State Builders (matching ../components/compiler/compiler_scopes.js) ----
function buildCfgState(withPointer = true) {
  return {
    memory,
    basePtr,
    cfgPtr,
    selectedBlock,
    hoverBlock,
    pointer: withPointer ? pointer : null,
  };
}

function buildOptState(withPointer = true) {
  return {
    memory,
    basePtr,
    optPtr,
    selectedOp,
    hoverOp,
    pointer: withPointer ? pointer : null,
  };
}

function buildRaState(withPointer = true) {
  return {
    memory,
    basePtr,
    raPtr,
    playhead: raPlayValue,
    selectedVar,
    hoverVar,
    pointer: withPointer ? pointer : null,
  };
}

function buildVmState(withPointer = true) {
  return {
    memory,
    basePtr,
    raPtr,
    vmPtr,
    selectedDag,
    hoverDag,
    dagCycle: dagCycleValue,
    prevRegs,
    pointer: withPointer ? pointer : null,
  };
}

// ---- Deterministic Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      status: "loading",
      ready: false,
      studio: 83,
      mode: currentMode,
      modeName: MODES[currentMode] || "cfg_ssa_dom",
      frame: 0,
      running: false,
      hash: "0x00000000",
      edges,
      reducedMotion,
    };
  }
  const snap = safeSnapObj();
  const u = gU32();
  const mode = clamp(u[G.MODE], 0, 3);
  return {
    ...snap,
    ready: true,
    studio: 83,
    mode,
    modeName: MODES[mode],
    running: Boolean(u[G.RUN]),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    edges,
    reducedMotion,
    telemetry_exports: {
      phi_count: wasm.get_phi_count(),
      opt_reduction_pct: wasm.get_opt_reduction_pct(),
      opt_equiv: wasm.get_opt_equiv(),
      ra_ls_spills: wasm.get_ra_ls_spills(),
      ra_gc_spills: wasm.get_ra_gc_spills(),
      dag_speedup: wasm.get_dag_speedup(),
      vm_result: wasm.get_vm_result(),
      vm_max_depth: wasm.get_vm_max_depth(),
      vm_tailcalls: wasm.get_vm_tailcalls(),
      slab_kib: wasm.get_slab_kib(),
    },
  };
}

// ---- WASM Attachment ----
function attachWasm(bufOrInstance) {
  let instance;
  if (bufOrInstance && bufOrInstance.exports) {
    instance = bufOrInstance;
  } else {
    const bytes = bufOrInstance instanceof Uint8Array ? bufOrInstance : new Uint8Array(bufOrInstance);
    wasmBytes = bytes.byteLength;
    const mod = new WebAssembly.Module(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    instance = new WebAssembly.Instance(mod, {});
  }
  wasm = instance.exports;
  memory = wasm.memory;
  exportCount = Object.keys(wasm).length;

  wasm.init_studio(8300);
  basePtr = wasm.get_base_ptr();
  snapPtr = wasm.get_snap_ptr();
  cfgPtr = wasm.get_cfg_ptr();
  optPtr = wasm.get_opt_ptr();
  raPtr = wasm.get_ra_ptr();
  vmPtr = wasm.get_vm_ptr();
  currentMode = clamp(gU32()[G.MODE], 0, 3);
  prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
  ready = true;
  return wasm;
}

// ---- Actions & Mode Switching ----
function setMode(next) {
  const m = clamp(Number(next) | 0, 0, 3);
  currentMode = m;
  if (wasm) wasm.set_mode(m);
  hoverBlock = -1;
  hoverOp = -1;
  hoverVar = -1;
  hoverDag = -1;
  dragKind = null;
  lastListingKey = "";
  syncUi();
  render();
  return m;
}

function setParam(pidOrName, val) {
  if (!wasm) return 0;
  const pid = typeof pidOrName === "string"
    ? (PARAM_IDS[pidOrName.toLowerCase()] ?? Number(pidOrName))
    : Number(pidOrName);
  const v = Number(val);
  let res = 0;
  if (pid === 0) res = setMode(v);
  else {
    res = wasm.set_param(pid, v);
    lastListingKey = "";
    syncUi();
    render();
  }
  return res;
}

function stepOnce(dt = 0.04) {
  if (!wasm || !memory) return;
  wasm.set_run(0);
  const before = new Int32Array(memory.buffer, vmPtr, 16);
  prevRegs.set(before);
  if (typeof wasm.step_once === "function") wasm.step_once();
  else wasm.step_studio(dt);
  if (currentMode === 3 && !gU32()[G.VM_HALT]) {
    wasm.vm_step(1);
  }
  syncUi();
  render();
}

function resetStudio() {
  if (!wasm || !memory) return;
  const mode = clamp(gU32()[G.MODE], 0, 3);
  wasm.init_studio(8300);
  wasm.set_mode(mode);
  if (reducedMotion) wasm.set_run(0);
  selectedBlock = -1;
  hoverBlock = -1;
  selectedOp = -1;
  hoverOp = -1;
  selectedVar = -1;
  hoverVar = -1;
  selectedDag = -1;
  hoverDag = -1;
  selectedVmRow = -1;
  raPlayTarget = 10;
  raPlayValue = raPlayDamper(10, 0, true);
  dagCycleTarget = 4;
  dagCycleValue = dagCycleDamper(4, 0, true);
  prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
  lastListingKey = "";
  syncUi();
  render();
  notice("Compiler SSA workbench reset to deterministic seed 8300.");
}

function setClean(on) {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("clean", Boolean(on));
  $("clean")?.setAttribute("aria-pressed", String(Boolean(on)));
  if (on) {
    document.body.classList.add("wake");
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1600);
  }
  render();
}

function setEdges(mode) {
  const next = ["square", "chamfered", "rounded"].includes(mode) ? mode : "square";
  edges = next;
  if (typeof document !== "undefined") document.documentElement.dataset.edges = next;
  return next;
}

function setReducedMotion(flag) {
  reducedMotion = Boolean(flag);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (wasm && reducedMotion) wasm.set_run(0);
  syncUi();
  return reducedMotion;
}

function dispatch(action, arg) {
  if (!wasm) return false;
  switch (action) {
    case "toggle_run":
      wasm.set_run(gU32()[G.RUN] ? 0 : 1);
      syncUi();
      render();
      return true;
    case "step":
      stepOnce(Number(arg) || 0.04);
      return true;
    case "reset":
      resetStudio();
      return true;
    case "set_mode":
      setMode(arg);
      return true;
    case "set_cfg_preset":
      wasm.set_cfg_preset(clamp(Number(arg) | 0, 0, 3));
      selectedBlock = -1;
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "set_opt_mask":
      wasm.set_opt_mask(Number(arg) & 15);
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "toggle_opt_pass":
      wasm.toggle_opt_pass(clamp(Number(arg) | 0, 0, 3));
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "set_reg_k":
      wasm.set_reg_k(clamp(Number(arg) | 0, 2, 6));
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "set_vm_prog":
      wasm.set_vm_prog(clamp(Number(arg) | 0, 0, 3));
      prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
      selectedVmRow = -1;
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "vm_step":
      wasm.set_run(0);
      prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
      wasm.vm_step(Math.max(1, Number(arg) | 0));
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "vm_run_to_halt":
      wasm.set_run(0);
      prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
      wasm.vm_run_to_halt();
      lastListingKey = "";
      syncUi();
      render();
      return true;
    case "vm_reset":
      wasm.vm_reset();
      prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
      selectedVmRow = -1;
      lastListingKey = "";
      syncUi();
      render();
      return true;
    default:
      return false;
  }
}

// ---- MCP JSON-RPC & Tool Call Bridge ----
function callTool(name, args = {}) {
  if (!wasm) return { ok: false, error: "WASM initializing" };
  const a = args || {};
  switch (name) {
    case "get_state":
      wasm.mcp_exec(6, 0, 0);
      break;
    case "set_mode":
      setMode(Number(a.mode ?? 0));
      break;
    case "set_cfg_preset":
      dispatch("set_cfg_preset", Number(a.preset ?? 0));
      break;
    case "set_opt_mask":
      dispatch("set_opt_mask", Number(a.mask ?? 15));
      break;
    case "toggle_opt_pass":
      dispatch("toggle_opt_pass", Number(a.bit ?? 0));
      break;
    case "set_reg_k":
      dispatch("set_reg_k", Number(a.k ?? 4));
      break;
    case "set_vm_prog":
      dispatch("set_vm_prog", Number(a.prog ?? 0));
      break;
    case "vm_step":
      dispatch("vm_step", Number(a.steps ?? 1));
      break;
    case "vm_run_to_halt":
      dispatch("vm_run_to_halt");
      break;
    case "set_param":
      setParam(a.pid ?? 0, a.val ?? 0);
      break;
    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
  return { ok: true, state: snapshot() };
}

function callMcp(req) {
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
        serverInfo: { name: "web_compiler_ssa", version: "1.0.0" },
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
    const res = callTool(p.name, p.arguments || {});
    if (!res.ok) return { jsonrpc: "2.0", id, error: { code: -32602, message: res.error } };
    return {
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(res.state, null, 2) }] },
    };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

// ---- Header Preset Select ----
function syncPresetSelect(mode, u) {
  const sel = $("preset");
  if (!sel) return;
  if (presetConfiguredMode !== mode) {
    presetConfiguredMode = mode;
    sel.textContent = "";
    for (const opt of MODE_PRESETS[mode] || []) {
      const o = document.createElement("option");
      o.value = opt.value;
      o.textContent = opt.label;
      sel.appendChild(o);
    }
  }
  if (mode === 0) sel.value = String(u[G.CFG_PRESET]);
  else if (mode === 1) {
    const m = u[G.OPT_MASK] & 15;
    if ([15, 5, 8, 0].includes(m)) sel.value = String(m);
  } else if (mode === 2) sel.value = String(u[G.REG_K]);
  else sel.value = String(u[G.VM_PROG]);
}

function applyPresetSelect(mode, value) {
  const v = Number(value);
  if (mode === 0) dispatch("set_cfg_preset", v);
  else if (mode === 1) dispatch("set_opt_mask", v);
  else if (mode === 2) dispatch("set_reg_k", v);
  else dispatch("set_vm_prog", v);
}

// ---- Bottom Horizontal IR / Bytecode Drawer Listing ----
function formatVmInstruction(prog, progI, idx) {
  const o = idx * 4;
  const op = prog[o];
  const rd = prog[o + 1];
  const ra = prog[o + 2];
  const imm = progI[o + 3];
  const mn = VM_OPS[op] || `OP${op}`;
  const args = (op === 0 || op === 14) ? ""
    : op === 1 ? `R${rd}, #${imm}`
    : op === 2 ? `R${rd}, R${ra}`
    : (op === 12 || op === 13 || op === 15) ? `@${imm}`
    : op === 9 ? `R${ra}, @${imm}`
    : op === 11 ? `R${rd}, R${ra}, @${imm}`
    : (op === 7 || op === 8) ? `R${rd}, R${ra}, #${imm}`
    : op === 16 ? `R${rd}, uv[${imm}], R${ra}`
    : `R${rd}, R${ra}, R${imm}`;
  return { op, mn, text: `${mn.padEnd(9, " ")} ${args}`.trimEnd() };
}

function syncIrListing(mode, u, scrollSelected = false) {
  const host = $("ir-listing");
  if (!host || !memory) return;

  const playSlot = clamp(Math.round(raPlayValue), 0, 31);
  const key = mode === 0
    ? `0:${u[G.CFG_PRESET]}:${selectedBlock}:${hoverBlock}`
    : mode === 1
    ? `1:${u[G.OPT_MASK]}:${selectedOp}:${hoverOp}`
    : mode === 2
    ? `2:${u[G.REG_K]}:${selectedVar}:${hoverVar}:${playSlot}`
    : `3:${u[G.VM_PROG]}:${u[G.VM_PC]}:${u[G.VM_HALT]}:${selectedVmRow}:${selectedDag}`;

  if (key === lastListingKey) return;
  lastListingKey = key;

  const rows = [];
  if (mode === 0) {
    setText("ir-title", "CFG BASIC BLOCKS & SSA PHI PLACEMENT");
    setText("ir-tag", `${CFG_NAMES[u[G.CFG_PRESET]]} · RPO`);
    const n = clamp(u[G.CFG_NBLOCKS], 1, 10);
    const blks = new Uint32Array(memory.buffer, cfgPtr, 16 * 16);
    const names = CFG_BLKS[u[G.CFG_PRESET]] || CFG_BLKS[0];
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => blks[a * 16 + 11] - blks[b * 16 + 11]);
    const active = selectedBlock >= 0 ? selectedBlock : hoverBlock;

    for (const i of order) {
      const o = i * 16;
      const idom = blks[o + 3];
      const df = blks[o + 4];
      const phi = blks[o + 5];
      const lin = blks[o + 6];
      const lout = blks[o + 7];
      const hdr = blks[o + 14];
      const nm = (names[i] || `B${i}`).padEnd(11, " ");
      const code = `${nm} idom=${i === 0 ? "ROOT" : "B" + idom}  DF={${maskBlks(df, n)}}  live={${maskVars(lin)}}->{${maskVars(lout)}}`;
      const badge = hdr === 2 ? "IRRED" : hdr === 1 ? "LOOP HDR" : phi ? `PHI(${maskVars(phi)})` : `RPO #${blks[o + 11]}`;
      const tone = hdr === 2 ? "fault" : hdr === 1 ? "warn" : phi ? "signal" : "";
      rows.push({ idx: i, ln: `B${i}`, code, badge, tone, active: i === active, dead: false });
    }
  } else if (mode === 1) {
    setText("ir-title", "SSA IR INSTRUCTION STREAM (v00..v18)");
    const mask = u[G.OPT_MASK] & 15;
    const onCount = PASS_NAMES.filter((_, i) => mask & (1 << i)).length;
    setText("ir-tag", `${u[G.OPT_AFTER]}/${u[G.OPT_BEFORE]} LIVE · ${onCount}/4 PASSES`);
    const ir = new Uint32Array(memory.buffer, optPtr, 24 * 8);
    const irI = new Int32Array(memory.buffer, optPtr, 24 * 8);
    const active = selectedOp >= 0 ? selectedOp : hoverOp;

    for (let i = 0; i < 19; i++) {
      const o = i * 8;
      const op = ir[o], a = ir[o + 1], c = ir[o + 2], imm = irI[o + 4];
      const alive = ir[o + 5] !== 0;
      const flags = ir[o + 6];
      const curLoop = ir[o + 7];
      const rhs = op === 0 ? "PARAM x"
        : op === 1 ? `CONST ${imm}`
        : op === 6 ? `RET v${a}`
        : `${OPT_OPS[op]} v${a}, v${c}`;
      const code = `v${String(i).padStart(2, "0")} = ${rhs}`;
      const badge = (flags & 4) ? "GVN/CSE"
        : (flags & 8) ? "ADCE"
        : (flags & 2) ? (alive ? "SCCP FOLD" : "SCCP PRUNE")
        : (flags & 16) ? "LICM HOIST"
        : (curLoop ? "LOOP x16" : "LIVE");
      const tone = !alive ? "fault" : (flags & 16) ? "ok" : (flags & 2) ? "info" : (curLoop ? "warn" : "");
      rows.push({ idx: i, ln: String(i).padStart(2, "0"), code, badge, tone, active: i === active, dead: !alive });
    }
  } else if (mode === 2) {
    const k = clamp(u[G.REG_K], 2, 6);
    setText("ir-title", "VIRTUAL REGISTER LIVE INTERVALS (v00..v11)");
    setText("ir-tag", `K=${k} · PLAYHEAD t=${playSlot}`);
    const ints = new Uint32Array(memory.buffer, raPtr, 12 * 12);
    const active = selectedVar >= 0 ? selectedVar : hoverVar;

    for (let i = 0; i < 12; i++) {
      const o = i * 12;
      const st = ints[o + 1], en = ints[o + 2], w100 = ints[o + 3];
      const ls = ints[o + 4], gc = ints[o + 5], coal = ints[o + 8], deg = ints[o + 9];
      const lsTxt = ls < k ? `R${ls}` : "SP";
      const gcTxt = gc < k ? `R${gc}` : "SP";
      const liveNow = playSlot >= st && playSlot < en;
      const code = `v${String(i).padStart(2, "0")} [${String(st).padStart(2, "0")}..${String(en).padStart(2, "0")}]  deg=${String(deg).padStart(2, " ")}  w=${String(w100).padStart(3, " ")}  LS:${lsTxt}  GC:${gcTxt}`;
      const badge = gc >= k ? "SPILL" : coal ? `COAL ${gcTxt}` : liveNow ? `LIVE ${gcTxt}` : gcTxt;
      const tone = gc >= k ? "fault" : coal ? "ok" : liveNow ? "signal" : "info";
      rows.push({ idx: i, ln: `v${i}`, code, badge, tone, active: i === active, dead: false });
    }
  } else {
    const pc = u[G.VM_PC];
    const ninstr = clamp(u[G.VM_NINSTR], 1, 32);
    setText("ir-title", `BYTECODE VM DISASSEMBLY — ${VM_PROGS[u[G.VM_PROG]]}`);
    setText("ir-tag", `PC ${String(pc).padStart(2, "0")} / ${ninstr}${u[G.VM_HALT] ? " · HALT" : ""}`);
    const prog = new Uint32Array(memory.buffer, vmPtr + 16 * 4, 32 * 4);
    const progI = new Int32Array(memory.buffer, vmPtr + 16 * 4, 32 * 4);
    const active = selectedVmRow >= 0 ? selectedVmRow : pc;

    for (let i = 0; i < ninstr; i++) {
      const ins = formatVmInstruction(prog, progI, i);
      const isPc = i === pc;
      const badge = isPc ? (u[G.VM_HALT] ? "HALTED" : "PC NOW")
        : ins.op === 15 ? "TCO"
        : (ins.op === 16 || ins.op === 17) ? "CLOS"
        : "";
      const tone = isPc ? (u[G.VM_HALT] ? "ok" : "signal")
        : ins.op === 15 ? "ok"
        : (ins.op === 16 || ins.op === 17) ? "info"
        : "";
      rows.push({
        idx: i,
        ln: `${isPc ? ">" : " "}${String(i).padStart(2, "0")}`,
        code: ins.text,
        badge,
        tone,
        active: i === active,
        dead: false,
      });
    }
  }

  lastListingPlain = rows.map((r) => `${r.ln.padStart(3, " ")}  ${r.code}${r.badge ? "  [" + r.badge + "]" : ""}`).join("\n");

  const frag = document.createDocumentFragment();
  for (const r of rows) {
    const row = document.createElement("div");
    row.className = `ir-row${r.active ? " is-active" : ""}${r.dead ? " is-dead" : ""}`;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(Boolean(r.active)));
    row.dataset.idx = String(r.idx);

    const ln = document.createElement("span");
    ln.className = "ir-ln";
    ln.textContent = r.ln;

    const code = document.createElement("span");
    code.className = "ir-code";
    code.textContent = r.code;

    row.appendChild(ln);
    row.appendChild(code);

    if (r.badge) {
      const b = document.createElement("span");
      b.className = "ir-badge";
      if (r.tone) b.dataset.tone = r.tone;
      b.textContent = r.badge;
      row.appendChild(b);
    }

    frag.appendChild(row);
  }
  host.textContent = "";
  host.appendChild(frag);

  if (scrollSelected) {
    const activeEl = host.querySelector(".ir-row.is-active");
    if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  }
}

// ---- Sync Full PostIndustrial IDE Chrome ----
function syncUi(scrollSelected = false) {
  if (!wasm || !memory) return;
  const u = gU32();
  const iv = gI32();
  const f = gF32();
  const mode = clamp(u[G.MODE], 0, 3);
  currentMode = mode;

  // Nav tabs
  for (let i = 0; i < 4; i++) {
    const btn = $(`mode-${i}`);
    if (!btn) continue;
    const on = i === mode;
    btn.setAttribute("aria-current", String(on));
    btn.setAttribute("aria-selected", String(on));
    btn.tabIndex = on ? 0 : -1;
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = !on;
  }

  // Header preset select
  syncPresetSelect(mode, u);

  // Mode-specific pipeline toolbar controls
  const cfgPreset = clamp(u[G.CFG_PRESET], 0, 3);
  for (const b of all("[data-cfg-preset]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.cfgPreset) === cfgPreset));
  }

  const optMask = u[G.OPT_MASK] & 15;
  for (const b of all("[data-opt-pass]")) {
    const bit = Number(b.dataset.optPass);
    b.setAttribute("aria-pressed", String(Boolean(optMask & (1 << bit))));
  }
  $("opt-all")?.setAttribute("aria-pressed", String(optMask === 15));
  $("opt-none")?.setAttribute("aria-pressed", String(optMask === 0));

  const regK = clamp(u[G.REG_K], 2, 6);
  for (const b of all("[data-reg-k]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.regK) === regK));
  }

  const vmProg = clamp(u[G.VM_PROG], 0, 3);
  for (const b of all("[data-vm-prog]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.vmProg) === vmProg));
  }

  // Verdict stamp, stage footer, and 4-row dataflow metrics
  const stamp = $("verdict-stamp");
  const hashHex = hex32(wasm.get_hash());
  const slabKib = wasm.get_slab_kib();
  setText("source-label", SOURCE_HINTS[mode]);
  setText("metrics-tag", `STAGE 0${mode + 1}`);

  if (mode === 0) {
    const irred = Boolean(u[G.CFG_IRRED]);
    if (stamp) {
      stamp.textContent = irred ? "IRREDUCIBLE" : "REDUCIBLE";
      stamp.dataset.tone = irred ? "fault" : "ok";
    }
    setText("detail", `${CFG_NAMES[cfgPreset].toUpperCase()} · ${u[G.CFG_NBLOCKS]}B/${u[G.CFG_NEDGES]}E · ${u[G.CFG_PHIS]} PHI`);
    setMetricRow(0, "CFG BLOCKS / EDGES", `${u[G.CFG_NBLOCKS]}B / ${u[G.CFG_NEDGES]}E · ${CFG_NAMES[cfgPreset]}`, "info");
    setMetricRow(1, "PHI NODES / LOOPS", `${u[G.CFG_PHIS]} φ · ${u[G.CFG_LOOPS]} natural loop(s)`, "signal");
    setMetricRow(2, "MAX LIVE / DOM DEPTH", `${u[G.CFG_MAX_LIVE]} live · depth ${u[G.CFG_DOM_DEPTH]}`, "");
    setMetricRow(3, "VERIFY / HASH", `${irred ? "IRREDUCIBLE" : "REDUCIBLE"} · ${hashHex}`, irred ? "fault" : "ok");
  } else if (mode === 1) {
    const equiv = Boolean(u[G.OPT_EQUIV]);
    const activePasses = PASS_NAMES.filter((_, i) => optMask & (1 << i)).length;
    if (stamp) {
      stamp.textContent = equiv ? "EQUIV OK" : "EQUIV FAIL";
      stamp.dataset.tone = equiv ? "ok" : "fault";
    }
    setText("detail", `${u[G.OPT_BEFORE]}->${u[G.OPT_AFTER]} OPS (-${f[G.OPT_RED_PCT].toFixed(0)}%) · ${activePasses}/4 PASSES`);
    setMetricRow(0, "STATIC IR OPS", `${u[G.OPT_BEFORE]} -> ${u[G.OPT_AFTER]} (-${f[G.OPT_RED_PCT].toFixed(1)}%)`, "signal");
    setMetricRow(1, "DYNAMIC STEPS (8x)", `${u[G.OPT_BSTEPS]} -> ${u[G.OPT_ASTEPS]} (-${f[G.OPT_STEP_PCT].toFixed(1)}%)`, "ok");
    setMetricRow(2, "HOIST / PIPELINE", `${u[G.OPT_HOIST]} LICM · ${activePasses}/4 ON`, "info");
    setMetricRow(3, "ORACLE / HASH", `${equiv ? "8/8 BIT-EXACT" : "MISMATCH"} · ${hashHex}`, equiv ? "ok" : "fault");
  } else if (mode === 2) {
    const gcSp = u[G.RA_GC_SP];
    const lsSp = u[G.RA_LS_SP];
    const playSlot = clamp(Math.round(raPlayValue), 0, 31);
    const press = new Uint32Array(memory.buffer, raPtr + (2320 - 2048) * 4, 32);
    const liveAtT = press[playSlot] || 0;
    if (stamp) {
      stamp.textContent = gcSp === 0 ? "0 SPILLS" : `${gcSp} GC SPILLS`;
      stamp.dataset.tone = gcSp === 0 ? "ok" : gcSp <= 2 ? "warn" : "fault";
    }
    setText("detail", `K=${regK} · LS ${lsSp} / GC ${gcSp} SPILLS · t=${playSlot} LIVE=${liveAtT}`);
    setMetricRow(0, "BUDGET / PEAK LIVE", `K=${regK} regs · peak ${u[G.RA_MAXP]} live`, "info");
    setMetricRow(1, "LINEAR SCAN / CH-BRIGGS", `LS ${lsSp} sp · GC ${gcSp} sp`, gcSp === 0 ? "ok" : "warn");
    setMetricRow(2, "MOVE COALESCING", `${u[G.RA_COAL]} / 3 pairs coalesced`, "ok");
    setMetricRow(3, "PLAYHEAD / HASH", `t=${playSlot} (${liveAtT}/${regK}) · ${hashHex}`, liveAtT > regK ? "fault" : "");
  } else {
    const tco = u[G.VM_TAIL] > 0 && u[G.VM_MAXD] <= 2;
    const halt = Boolean(u[G.VM_HALT]);
    const upvals = new Int32Array(memory.buffer, vmPtr + (3280 - 3072) * 4, 8);
    if (stamp) {
      stamp.textContent = tco ? "TCO O(1)" : halt ? `HALT R0=${iv[G.VM_RES]}` : `LIVE PC ${u[G.VM_PC]}`;
      stamp.dataset.tone = tco || halt ? "ok" : "live";
    }
    setText("detail", `${VM_PROG_FULL[vmProg]} · DAG ${u[G.RA_SER]}->${u[G.RA_SCH]}c (${f[G.RA_SPD].toFixed(2)}x)`);
    setMetricRow(0, "VM RESULT / PC", `R0=${iv[G.VM_RES]} · PC ${u[G.VM_PC]}/${u[G.VM_NINSTR]}`, "signal");
    setMetricRow(1, "GAS / CALL DEPTH", `${u[G.VM_GAS]} gas · depth ${u[G.VM_DEPTH]}/${u[G.VM_MAXD]}`, "info");
    setMetricRow(2, "TCO / 2-WIDE DAG", `${u[G.VM_TAIL]} TCO · ${u[G.RA_SER]}->${u[G.RA_SCH]}c (${f[G.RA_SPD].toFixed(2)}x)`, "ok");
    setMetricRow(3, "UPVALS / HASH", `uv=[${upvals[0]},${upvals[1]}] · ${hashHex}`, "");
  }

  // Status bar transport, metadata, and 4-stage readout
  const running = Boolean(u[G.RUN]);
  const playBtn = $("play");
  if (playBtn) {
    playBtn.setAttribute("aria-label", running ? "Pause" : "Play");
    setIcon("play", running ? "pause" : "play");
  }
  setText("clock", formatClock(f[G.TIME]));
  const kb = Math.round(wasmBytes / 1024);
  const wasmDesc = `WASM #83 · ${importCount} IMP · ${kb} KB · ${slabKib} KiB`;
  setText("wasm-meta", wasmDesc);
  setText("help-wasm", `compiler_ssa.wasm · ${importCount} IMP · ${kb} KB · ${slabKib} KiB`);
  setText("status-hash", `HASH ${hashHex}`);

  setText("st-cfg", `${u[G.CFG_NBLOCKS]}B/${u[G.CFG_PHIS]}φ`);
  setText("st-opt", `-${f[G.OPT_RED_PCT].toFixed(0)}%`);
  setText("st-reg", `K${regK}/${u[G.RA_GC_SP]}sp`);
  setText("st-vm", `R0=${iv[G.VM_RES]}`);

  const stCfg = $("st-cfg");
  const stOpt = $("st-opt");
  const stReg = $("st-reg");
  const stVm = $("st-vm");
  if (stCfg) stCfg.className = `stg-v ${u[G.CFG_IRRED] ? "fault" : "ok"}`;
  if (stOpt) stOpt.className = `stg-v ${u[G.OPT_EQUIV] ? "ok" : "fault"}`;
  if (stReg) stReg.className = `stg-v ${u[G.RA_GC_SP] === 0 ? "ok" : "warn"}`;
  if (stVm) stVm.className = `stg-v ${u[G.VM_HALT] ? "ok" : "info"}`;

  for (const cell of all(".stg-cell")) {
    cell.classList.toggle("is-current", Number(cell.dataset.stage) === mode);
  }

  syncIrListing(mode, u, scrollSelected);
}

// ---- Canvas Rendering ----
function render() {
  const sc = $("scope");
  if (!sc || !wasm || !memory) return;
  const rect = sc.getBoundingClientRect();
  const w = Math.max(240, Math.floor(rect.width));
  const h = Math.max(200, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (sc.width !== pw || sc.height !== ph) {
    sc.width = pw;
    sc.height = ph;
  }
  const ctx = sc.getContext("2d", { alpha: false });
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const mode = clamp(gU32()[G.MODE], 0, 3);
  if (mode === 0) lastHit = drawCfgSsaStage(ctx, w, h, buildCfgState(true));
  else if (mode === 1) lastHit = drawOptPassesStage(ctx, w, h, buildOptState(true));
  else if (mode === 2) lastHit = drawRegAllocStage(ctx, w, h, buildRaState(true));
  else lastHit = drawVmSchedStage(ctx, w, h, buildVmState(true));

  ctx.restore();
}

// ---- Main Animation Loop ----
function tick(ts) {
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 0.016;
  lastTs = ts;

  if (wasm && memory) {
    const running = Boolean(gU32()[G.RUN]);
    if (running) {
      if (currentMode === 3) prevRegs.set(new Int32Array(memory.buffer, vmPtr, 16));
      wasm.step_studio(dt);
    }

    const prevRa = raPlayValue;
    const prevDag = dagCycleValue;
    raPlayValue = raPlayDamper(raPlayTarget, dt, reducedMotion);
    dagCycleValue = dagCycleDamper(dagCycleTarget, dt, reducedMotion);

    const moved = Math.abs(raPlayValue - prevRa) > 0.002 || Math.abs(dagCycleValue - prevDag) > 0.002;
    if (running) {
      if ((uiFrame++ & 3) === 0) syncUi(false);
      else setText("clock", formatClock(gF32()[G.TIME]));
      render();
    } else if (moved) {
      syncUi(false);
      render();
    }
  }
  rafId = requestAnimationFrame(tick);
}

// ---- Direct Canvas Gestures + Bidirectional IR Drawer Sync ----
function inRect(x, y, r, padX = 0, padY = 0) {
  return Boolean(r && x >= r.x - padX && x <= r.x + r.w + padX && y >= r.y - padY && y <= r.y + r.h + padY);
}

function scrubRaPlayheadFromX(x) {
  if (!lastHit || !lastHit.timelineRect) return;
  const r = lastHit.timelineRect;
  const minT = r.minT ?? 0;
  const maxT = r.maxT ?? 31;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  raPlayTarget = minT + frac * (maxT - minT);
  if (reducedMotion || dragKind === "ra") raPlayValue = raPlayDamper(raPlayTarget, 0, true);
  syncUi(false);
}

function scrubDagCycleFromX(x) {
  if (!lastHit || !lastHit.schedRect) return;
  const r = lastHit.schedRect;
  const maxC = r.maxCycle ?? 22;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  dagCycleTarget = frac * maxC;
  if (reducedMotion || dragKind === "sched") dagCycleValue = dagCycleDamper(dagCycleTarget, 0, true);
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc) return;
  sc.classList.remove("is-ew", "is-grab", "is-grabbing", "is-pointer");
  if (dragKind) {
    sc.classList.add("is-ew");
    return;
  }
  if (!lastHit) return;
  if (currentMode === 0) {
    if (Array.isArray(lastHit.blockHits) && lastHit.blockHits.some((h) => inRect(x, y, h))) {
      sc.classList.add("is-pointer");
    }
  } else if (currentMode === 1) {
    if (Array.isArray(lastHit.opHits) && lastHit.opHits.some((h) => inRect(x, y, h))) {
      sc.classList.add("is-pointer");
    }
  } else if (currentMode === 2) {
    if (Array.isArray(lastHit.nodeHits) && lastHit.nodeHits.some((h) => inRect(x, y, h))) {
      sc.classList.add("is-pointer");
    } else if (inRect(x, y, lastHit.timelineRect, 4, 8)) {
      sc.classList.add("is-ew");
    }
  } else if (currentMode === 3) {
    if (Array.isArray(lastHit.dagHits) && lastHit.dagHits.some((h) => inRect(x, y, h))) {
      sc.classList.add("is-pointer");
    } else if (inRect(x, y, lastHit.schedRect, 4, 6)) {
      sc.classList.add("is-ew");
    }
  }
}

function bindScopeGestures() {
  const sc = $("scope");
  if (!sc) return;

  const localPos = (e) => {
    const r = sc.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  sc.addEventListener("pointermove", (e) => {
    const { x, y } = localPos(e);
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;

    if (dragKind === "ra") {
      if (Math.abs(x - dragStartX) > 3) dragMoved = true;
      scrubRaPlayheadFromX(x);
      updateScopeCursor(x, y);
      render();
      return;
    }
    if (dragKind === "sched") {
      if (Math.abs(x - dragStartX) > 3) dragMoved = true;
      scrubDagCycleFromX(x);
      updateScopeCursor(x, y);
      render();
      return;
    }

    if (lastHit) {
      if (currentMode === 0) {
        const hit = Array.isArray(lastHit.blockHits) && lastHit.blockHits.find((h) => inRect(x, y, h));
        const next = hit ? hit.idx : -1;
        if (next !== hoverBlock) { hoverBlock = next; syncUi(false); }
      } else if (currentMode === 1) {
        const hit = Array.isArray(lastHit.opHits) && lastHit.opHits.find((h) => inRect(x, y, h));
        const next = hit ? hit.idx : -1;
        if (next !== hoverOp) { hoverOp = next; syncUi(false); }
      } else if (currentMode === 2) {
        const hit = Array.isArray(lastHit.nodeHits) && lastHit.nodeHits.find((h) => inRect(x, y, h));
        const next = hit ? hit.idx : -1;
        if (next !== hoverVar) { hoverVar = next; syncUi(false); }
      } else if (currentMode === 3) {
        const hit = Array.isArray(lastHit.dagHits) && lastHit.dagHits.find((h) => inRect(x, y, h));
        const next = hit ? hit.idx : -1;
        if (next !== hoverDag) { hoverDag = next; syncUi(false); }
      }
    }
    updateScopeCursor(x, y);
    render();
  });

  sc.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.x = -999;
    pointer.y = -999;
    if (!dragKind) {
      hoverBlock = -1;
      hoverOp = -1;
      hoverVar = -1;
      hoverDag = -1;
      syncUi(false);
      render();
    }
  });

  sc.addEventListener("pointerdown", (e) => {
    const { x, y } = localPos(e);
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    dragMoved = false;
    dragStartX = x;

    if (!lastHit) return;

    if (currentMode === 0) {
      const hit = Array.isArray(lastHit.blockHits) && lastHit.blockHits.find((h) => inRect(x, y, h));
      selectedBlock = hit ? (selectedBlock === hit.idx ? -1 : hit.idx) : -1;
      syncUi(true);
      render();
    } else if (currentMode === 1) {
      const hit = Array.isArray(lastHit.opHits) && lastHit.opHits.find((h) => inRect(x, y, h));
      selectedOp = hit ? (selectedOp === hit.idx ? -1 : hit.idx) : -1;
      syncUi(true);
      render();
    } else if (currentMode === 2) {
      const nodeHit = Array.isArray(lastHit.nodeHits) && lastHit.nodeHits.find((h) => inRect(x, y, h));
      if (nodeHit) {
        selectedVar = selectedVar === nodeHit.idx ? -1 : nodeHit.idx;
        syncUi(true);
        render();
        return;
      }
      if (inRect(x, y, lastHit.timelineRect, 4, 10)) {
        dragKind = "ra";
        sc.setPointerCapture?.(e.pointerId);
        scrubRaPlayheadFromX(x);
        updateScopeCursor(x, y);
        render();
      } else {
        selectedVar = -1;
        syncUi(false);
        render();
      }
    } else if (currentMode === 3) {
      const dagHit = Array.isArray(lastHit.dagHits) && lastHit.dagHits.find((h) => inRect(x, y, h));
      if (dagHit) {
        selectedDag = selectedDag === dagHit.idx ? -1 : dagHit.idx;
        syncUi(false);
        render();
        return;
      }
      if (inRect(x, y, lastHit.schedRect, 4, 8)) {
        dragKind = "sched";
        sc.setPointerCapture?.(e.pointerId);
        scrubDagCycleFromX(x);
        updateScopeCursor(x, y);
        render();
      } else {
        selectedDag = -1;
        syncUi(false);
        render();
      }
    }
  });

  const endDrag = (e) => {
    if (!dragKind) return;
    dragKind = null;
    try { sc.releasePointerCapture?.(e.pointerId); } catch {}
    updateScopeCursor(pointer.x, pointer.y);
    render();
  };
  sc.addEventListener("pointerup", endDrag);
  sc.addEventListener("pointercancel", endDrag);
}

function bindIrDrawerSync() {
  const host = $("ir-listing");
  if (!host) return;

  host.addEventListener("click", (e) => {
    const row = e.target.closest(".ir-row");
    if (!row) return;
    const idx = Number(row.dataset.idx);
    if (!Number.isInteger(idx) || idx < 0) return;

    if (currentMode === 0) selectedBlock = selectedBlock === idx ? -1 : idx;
    else if (currentMode === 1) selectedOp = selectedOp === idx ? -1 : idx;
    else if (currentMode === 2) selectedVar = selectedVar === idx ? -1 : idx;
    else selectedVmRow = selectedVmRow === idx ? -1 : idx;

    syncUi(false);
    render();
  });

  host.addEventListener("pointermove", (e) => {
    const row = e.target.closest(".ir-row");
    const idx = row ? Number(row.dataset.idx) : -1;
    let changed = false;
    if (currentMode === 0 && hoverBlock !== idx) { hoverBlock = idx; changed = true; }
    else if (currentMode === 1 && hoverOp !== idx) { hoverOp = idx; changed = true; }
    else if (currentMode === 2 && hoverVar !== idx) { hoverVar = idx; changed = true; }
    if (changed) render();
  });

  host.addEventListener("pointerleave", () => {
    if (hoverBlock !== -1 || hoverOp !== -1 || hoverVar !== -1) {
      hoverBlock = -1;
      hoverOp = -1;
      hoverVar = -1;
      render();
    }
  });

  $("copy-ir")?.addEventListener("click", async () => {
    if (!lastListingPlain) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(lastListingPlain);
        notice("Copied live IR / disassembly listing to clipboard.");
      } else {
        downloadBlob(new Blob([lastListingPlain], { type: "text/plain" }), `compiler-ssa-stage-0${currentMode + 1}.txt`);
        notice("Downloaded live IR / disassembly listing.");
      }
    } catch (err) {
      notice(`Copy failed: ${err && err.message ? err.message : String(err)}`);
    }
  });
}

// ---- Export Plate PNG (1280x800) & Compiler Telemetry JSON ----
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
  const w = 1280, h = 800, headH = 84;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.bed;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.signal;
  g.fillRect(0, 0, 4, headH);

  g.fillStyle = PAL.ink;
  g.font = '600 18px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · COMPILER SSA", 20, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("detail")?.textContent || "", 20, 40);
  g.fillText($("ir-title")?.textContent || "", 20, 58);

  g.fillStyle = PAL.signal;
  g.textAlign = "right";
  g.fillText($("verdict-stamp")?.textContent || "", w - 20, 16);

  g.fillStyle = PAL.secondary;
  const summary = [0, 1, 2].map((i) => `${$(`mk-${i}`)?.textContent || ""} ${$(`mv-${i}`)?.textContent || ""}`).join("  ·  ");
  g.fillText(summary, w - 20, 38);

  g.fillStyle = PAL.muted;
  g.fillText(`${$("wasm-meta")?.textContent || ""}  ·  ${$("status-hash")?.textContent || ""}`, w - 20, 58);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = clamp(gU32()[G.MODE], 0, 3);
  if (mode === 0) drawCfgSsaStage(g, w, sh, buildCfgState(false));
  else if (mode === 1) drawOptPassesStage(g, w, sh, buildOptState(false));
  else if (mode === 2) drawRegAllocStage(g, w, sh, buildRaState(false));
  else drawVmSchedStage(g, w, sh, buildVmState(false));
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `compiler-ssa-stage-0${mode + 1}.png`);
}

async function copyTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic COMPILER SSA",
    exportedAt: new Date().toISOString(),
    telemetry: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Compiler telemetry JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "compiler-ssa-telemetry.json");
  return "Clipboard unavailable — downloaded compiler telemetry JSON.";
}

// ---- Bind Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    const idx = Number(b.dataset.mode);
    b.addEventListener("click", () => setMode(idx));
    b.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); const n = (idx + 1) % 4; setMode(n); $(`mode-${n}`)?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); const n = (idx + 3) % 4; setMode(n); $(`mode-${n}`)?.focus(); }
    });
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("step-btn")?.addEventListener("click", () => stepOnce(0.04));
  $("reset")?.addEventListener("click", resetStudio);
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("exit-clean")?.addEventListener("click", () => setClean(false));

  // Export dialog
  $("save")?.addEventListener("click", () => {
    setText("export-note", "Exports reflect the active compiler stage, pass pipeline mask, register budget, VM trace, and deterministic hash.");
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280x800 Compiler SSA plate PNG.");
    } catch (e) {
      setText("export-note", e.message);
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyTelemetryJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      setText("export-note", e.message);
    }
  });

  // Panel 0: CFG Topology
  for (const b of all("[data-cfg-preset]")) {
    b.addEventListener("click", () => dispatch("set_cfg_preset", Number(b.dataset.cfgPreset)));
  }

  // Panel 1: 4-Stage Pass Pipeline Toggle Strip
  for (const b of all("[data-opt-pass]")) {
    b.addEventListener("click", () => dispatch("toggle_opt_pass", Number(b.dataset.optPass)));
  }
  $("opt-all")?.addEventListener("click", () => dispatch("set_opt_mask", 15));
  $("opt-none")?.addEventListener("click", () => dispatch("set_opt_mask", 0));

  // Panel 2: Physical Register Budget
  for (const b of all("[data-reg-k]")) {
    b.addEventListener("click", () => dispatch("set_reg_k", Number(b.dataset.regK)));
  }

  // Panel 3: Bytecode VM Program & Stepping
  for (const b of all("[data-vm-prog]")) {
    b.addEventListener("click", () => dispatch("set_vm_prog", Number(b.dataset.vmProg)));
  }
  $("vm-step1")?.addEventListener("click", () => dispatch("vm_step", 1));
  $("vm-step10")?.addEventListener("click", () => dispatch("vm_step", 10));
  $("vm-halt")?.addEventListener("click", () => dispatch("vm_run_to_halt"));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === "." || k === "s") { e.preventDefault(); stepOnce(0.04); }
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
  bindIrDrawerSync();
}

// ---- Synchronous Global Bridges (Safe Before Async WASM Fetch) ----
const wrapExport = (fn) => (...args) => {
  if (!wasm) return 0;
  const r = fn(...args);
  lastListingKey = "";
  syncUi(false);
  render();
  return r;
};

const mcpApi = {
  listTools: () => TOOLS.slice(),
  snapshot,
  getState: snapshot,
  call: callMcp,
  callMcp,
  callTool,
  setMode,
  set_mode: setMode,
  setEdges,
  setReducedMotion,
  attachWasm,
  dispatch,
  init_studio: wrapExport((seed) => wasm.init_studio(Number(seed || 8300))),
  step_studio: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.02)),
  step: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.02)),
  step_once: (dt) => stepOnce(dt),
  set_run: wrapExport((r) => wasm.set_run(Number(r))),
  set_cfg_preset: wrapExport((p) => { selectedBlock = -1; return wasm.set_cfg_preset(Number(p)); }),
  set_opt_mask: wrapExport((m) => wasm.set_opt_mask(Number(m))),
  toggle_opt_pass: wrapExport((b) => wasm.toggle_opt_pass(Number(b))),
  set_reg_k: wrapExport((k) => wasm.set_reg_k(Number(k))),
  set_vm_prog: wrapExport((p) => { selectedVmRow = -1; return wasm.set_vm_prog(Number(p)); }),
  vm_step: wrapExport((n) => wasm.vm_step(Number(n || 1))),
  vm_run_to_halt: wrapExport(() => wasm.vm_run_to_halt()),
  vm_reset: wrapExport(() => { selectedVmRow = -1; return wasm.vm_reset(); }),
  set_param: (pid, val) => setParam(pid, val),
  setParam: (pid, val) => setParam(pid, val),
  mcp_exec: wrapExport((op, arg, val) => wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0))),
  get_mode: () => (wasm && memory ? gU32()[G.MODE] : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_phi_count: () => (wasm ? wasm.get_phi_count() : 0),
  get_opt_reduction_pct: () => (wasm ? wasm.get_opt_reduction_pct() : 0),
  get_opt_equiv: () => (wasm ? wasm.get_opt_equiv() : 0),
  get_ra_ls_spills: () => (wasm ? wasm.get_ra_ls_spills() : 0),
  get_ra_gc_spills: () => (wasm ? wasm.get_ra_gc_spills() : 0),
  get_dag_speedup: () => (wasm ? wasm.get_dag_speedup() : 0),
  get_vm_result: () => (wasm ? wasm.get_vm_result() : 0),
  get_vm_max_depth: () => (wasm ? wasm.get_vm_max_depth() : 0),
  get_vm_tailcalls: () => (wasm ? wasm.get_vm_tailcalls() : 0),
  get_slab_kib: () => (wasm ? wasm.get_slab_kib() : 0),
  get_base_ptr: () => basePtr,
  get_snap_ptr: () => snapPtr,
  get_cfg_ptr: () => cfgPtr,
  get_opt_ptr: () => optPtr,
  get_ra_ptr: () => raPtr,
  get_vm_ptr: () => vmPtr,
  get exports() { return wasm; },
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
  mcpTools: () => ({ app: "web_compiler_ssa", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
}

export { mcpApi, attachWasm, snapshot };

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  const wantsReduced = qs.has("reduced")
    ? qs.get("reduced") === "1"
    : Boolean(ui.reduced);
  reducedMotion = wantsReduced;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }

  const [wasmBuf] = await Promise.all([
    fetch("./compiler_ssa.wasm").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching compiler_ssa.wasm`);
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
  syncUi(false);
  render();
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
