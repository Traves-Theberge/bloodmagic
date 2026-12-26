// SPDX-License-Identifier: MIT
// STORAGE ENGINE · Database Engine Operations Console (Zero-Import Blood WASM #69)

import {
  PAL,
  drawLsmStage,
  drawSketchStage,
  drawRingStage,
  drawWalStage,
} from "../components/systems/storage_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const kName = (k) => "k" + String(Math.max(0, k | 0)).padStart(2, "0");

const MODES = ["lsm_memtable", "prob_sketch", "consistent_ring", "wal_frames"];
const ZONES = ["az-a", "az-b", "az-c"];
const WAL_TYPES = ["?", "PUT", "DEL", "CKPT"];
const WORKLOAD_NAMES = ["HOT+SCAN", "SCAN STORM", "ZIPF HOT"];
const SHARD_ALGOS = ["CONSISTENT", "MAGLEV", "JUMP"];
const EVICT_POLICIES = ["S3-FIFO", "CLOCK", "LRU"];

// Exact WASM linear memory layout offsets relative to get_base_ptr()
const OFF = {
  M_MEM: 1024, M_SST_META: 1280, M_SST_DATA: 2048,
  P_BLOOM: 10240, P_HLL: 10496, P_EXACT: 10752, P_FREQ: 11264, P_CMS: 12288,
  P_TOP: 13312, P_Q_HIST: 13568, P_MH_A: 14336, P_MH_B: 14464,
  R_NODES: 16384, R_POINTS: 16640, R_MAGLEV: 19712, R_BASE_RING: 20736, R_BASE_MAG: 21760,
  W_WAL_META: 24576, W_PAGE: 28672, W_CACHE_A: 32768, W_CACHE_B: 33792, W_CACHE_C: 34816,
  W_HIST_LRU: 35840, W_HIST_CLK: 35968, W_HIST_S3: 36096,
};

// Exact register table in OFF_G (0..127)
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  M_KEY_ID: 16, M_VAL_ID: 17, M_SEQ: 18, M_MEM_CNT: 19, M_L0_CNT: 20, M_L1_CNT: 21, M_L2_CNT: 22,
  M_COMPACTIONS: 23, M_GC_TOMBS: 24, M_BLOOM_PROBES: 25, M_BLOOM_SKIPS: 26, M_BLOOM_RATIO: 27,
  M_CRC_OK: 28, M_TAMPER: 29, M_LAST_LOOKUP: 30, M_LAST_VAL: 31, M_LAST_LEVEL: 32, M_LIVE_KEYS: 33, M_SNAP_LEN: 34,
  P_DIST: 40, P_ZIPF_S: 41, P_BATCH: 42, P_OVERLAP: 43, P_TOTAL_OBS: 44, P_TRUE_DISTINCT: 45,
  P_HLL_EST: 46, P_HLL_ERR_PCT: 47, P_BLOOM_FP_OBS: 48, P_BLOOM_FP_TH: 49, P_BLOOM_FILL: 50,
  P_CMS_CONSERV: 51, P_CMS_AVG_ERR: 52, P_Q50: 53, P_Q95: 54, P_Q99: 55, P_MH_EST: 56, P_MH_TRUE: 57, P_SNAP_LEN: 58,
  R_NODE_CNT: 64, R_HEALTHY_CNT: 65, R_SEL_NODE: 66, R_VNODES: 67, R_RF: 68, R_TOTAL_PTS: 69,
  R_RING_CHURN: 70, R_MAGLEV_CHURN: 71, R_JUMP_CHURN: 72, R_RING_CV: 73, R_MAGLEV_SKEW: 74, R_MAGLEV_CV: 75,
  R_JUMP_MONO_OK: 76, R_ZONE_OK: 77, R_PROBE_KEY: 78, R_REPL0: 79, R_REPL1: 80, R_REPL2: 81, R_SNAP_LEN: 82,
  W_REC_CNT: 88, W_NEXT_LSN: 89, W_FAULT_MODE: 90, W_REC_VALID_CNT: 91, W_REC_VALID_LSN: 92,
  W_REC_FAULT_LSN: 93, W_REC_STATUS: 94, W_PAGE_SLOTS: 95, W_PAGE_LIVE: 96, W_PAGE_DEAD: 97,
  W_PAGE_FREE: 98, W_PAGE_FRAG: 99, W_PAGE_USED: 100, W_PAGE_CRC: 101, W_PAGE_COMPACTS: 102,
  W_TUPLE_SZ: 103, W_CACHE_CAP: 104, W_WORKLOAD: 105, W_LRU_HIT: 106, W_CLK_HIT: 107, W_S3_HIT: 108,
  W_LRU_EVICT: 109, W_CLK_EVICT: 110, W_S3_EVICT: 111, W_SNAP_LEN: 112, W_WAL_BYTES: 114,
};

const PARAM_IDS = {
  m_key_id: 0, key_id: 0, m_val_id: 1, val_id: 1, m_tamper: 2,
  p_dist: 10, p_zipf_s: 11, zipf_s: 11, p_batch: 12, batch: 12, p_overlap: 13, overlap: 13, p_cms_conserv: 14,
  r_sel_node: 20, sel_node: 20, r_vnodes: 21, vnodes: 21, r_probe_key: 22, probe_key: 22,
  w_fault_mode: 30, w_tuple_sz: 31, tuple_sz: 31, w_cache_cap: 32, cache_cap: 32, w_workload: 33, workload: 33,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #69 Storage Engine snapshot across all 4 subsystems.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (lsm_memtable|prob_sketch|consistent_ring|wal_frames or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set storage parameter by name or numeric pid.", inputSchema: { type: "object", properties: { pid: { type: "number" }, id: { type: "string" }, val: { type: "number" }, value: { type: "number" } } } },
  { name: "lsm_action", description: "LSM action (1=put, 2=del, 3=flush, 4=compact, 5=bloom_sweep, 6=tamper, 7=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "sketch_action", description: "Sketch action (1=ingest, 2=toggle_dist, 3=toggle_cms_conserv, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "ring_action", description: "Ring action (1=add, 2=drain, 3=restore, 4=anchor_churn, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "wal_action", description: "WAL/Page action (1=append, 2=set_fault, 3=insert_tuple, 4=del_tuple, 5=compact_page, 6=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance storage bench clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset bench to deterministic seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Nominal Write Mix" },
    { value: "1", label: "Flush & Compact" },
    { value: "2", label: "Tombstone Storm" },
    { value: "3", label: "CRC Tamper Fault" },
  ],
  [
    { value: "0", label: "Zipf Conservative" },
    { value: "1", label: "Zipf Heavy Skew" },
    { value: "2", label: "Uniform Stream" },
    { value: "3", label: "Standard CMS" },
  ],
  [
    { value: "0", label: "Healthy 6-Node Ring" },
    { value: "1", label: "Node Drain Fault" },
    { value: "2", label: "Dense VNodes (24)" },
    { value: "3", label: "Scale Out (+Node)" },
  ],
  [
    { value: "0", label: "Hot+Scan Nominal" },
    { value: "1", label: "Scan Storm Cache" },
    { value: "2", label: "Torn Tail Recovery" },
    { value: "3", label: "Fragmented 4KB Page" },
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
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

let probeKeyUi = 42;
let rfUi = 3;
let shardAlgo = 0;
let evictPolicy = 0;
let selectedWal = -1;
let selectedSlot = -1;
let lastHit = null;
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let clockFrame = 0;

const pointer = {
  x: -999,
  y: -999,
  inside: false,
};

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }
function gF32At(off, n) { return new Float32Array(memory.buffer, basePtr + off, n); }
function gU8At(off, n) { return new Uint8Array(memory.buffer, basePtr + off, n); }
function readUtf8Abs(ptrAddr, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, ptrAddr, len));
}
function safeJsonAbs(ptrAddr, len) {
  const raw = readUtf8Abs(ptrAddr, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}
function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}
function computeWriteAmp(u, meta) {
  let sstEntries = 0;
  for (let s = 0; s < 12; s++) {
    if (meta[s * 12]) sstEntries += meta[s * 12 + 3];
  }
  const denom = Math.max(1, u[G.M_LIVE_KEYS]);
  return (u[G.M_MEM_CNT] + sstEntries + u[G.M_COMPACTIONS] * 6) / denom;
}

// ---- WASM State Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      loading: true,
      studio: "web_storage_engine",
      studio_id: 69,
      milestone: 69,
      mode: currentMode,
      modeName: MODES[currentMode] || "lsm_memtable",
      mode_name: MODES[currentMode] || "lsm_memtable",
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
    studio: "web_storage_engine",
    studio_id: 69,
    milestone: 69,
    mode,
    modeName: MODES[mode] || "lsm_memtable",
    mode_name: MODES[mode] || "lsm_memtable",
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
    mcpCommands: u[G.MCP_CMDS],
    mcpCode: u[G.MCP_CODE],
    shardAlgo: SHARD_ALGOS[shardAlgo],
    evictPolicy: EVICT_POLICIES[evictPolicy],
    lsm_memtable: safeJsonAbs(snapPtrs[0], u[G.M_SNAP_LEN]),
    prob_sketch: safeJsonAbs(snapPtrs[1], u[G.P_SNAP_LEN]),
    consistent_ring: safeJsonAbs(snapPtrs[2], u[G.R_SNAP_LEN]),
    wal_frames: safeJsonAbs(snapPtrs[3], u[G.W_SNAP_LEN]),
  };
}

// ---- Notice & Focus Mode ----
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
  if (mode === 0) {
    if (val === "0") {
      wasm.lsm_action(7, 0);
    } else if (val === "1") {
      wasm.lsm_action(3, 0);
      wasm.lsm_action(4, 0);
      wasm.lsm_action(5, 0);
    } else if (val === "2") {
      for (let i = 0; i < 4; i++) {
        wasm.set_param(0, (12 + i * 7) & 63);
        wasm.lsm_action(2, 0);
      }
      wasm.lsm_action(3, 0);
    } else if (val === "3") {
      wasm.set_param(2, 1);
    }
  } else if (mode === 1) {
    if (val === "0") {
      wasm.set_param(10, 0);
      wasm.set_param(14, 1);
      wasm.set_param(11, 1.3);
      wasm.sketch_action(1, 256);
    } else if (val === "1") {
      wasm.set_param(10, 0);
      wasm.set_param(11, 1.9);
      wasm.sketch_action(1, 384);
    } else if (val === "2") {
      wasm.set_param(10, 1);
      wasm.sketch_action(1, 256);
    } else if (val === "3") {
      wasm.set_param(14, 0);
      wasm.sketch_action(1, 256);
    }
  } else if (mode === 2) {
    if (val === "0") {
      wasm.ring_action(5, 0);
      rfUi = 3;
      gU32()[G.R_RF] = rfUi;
    } else if (val === "1") {
      wasm.ring_action(5, 0);
      wasm.set_param(20, 2);
      wasm.ring_action(2, 0);
    } else if (val === "2") {
      wasm.set_param(21, 24);
      wasm.ring_action(4, 0);
    } else if (val === "3") {
      wasm.ring_action(1, 0);
    }
  } else if (mode === 3) {
    if (val === "0") {
      wasm.wal_action(6, 0);
      wasm.set_param(33, 0);
    } else if (val === "1") {
      wasm.set_param(33, 1);
    } else if (val === "2") {
      wasm.wal_action(2, 1);
    } else if (val === "3") {
      wasm.wal_action(3, 0);
      wasm.wal_action(3, 0);
      wasm.wal_action(4, 0);
    }
  }
  syncUi();
  render(0.016);
}

// ---- Engine Actions & Steppers ----
function lsmPutBatch(count = 16) {
  if (!wasm) return;
  const u = gU32();
  const savedKey = u[G.M_KEY_ID] & 63;
  const baseVal = Math.max(1, u[G.M_VAL_ID] || 420);
  for (let i = 0; i < count; i++) {
    const k = (savedKey + i * 3) & 63;
    const v = 100 + ((baseVal + i * 37) % 880);
    wasm.set_param(0, k);
    wasm.set_param(1, v);
    wasm.lsm_action(1, 0);
  }
  wasm.set_param(0, savedKey);
  wasm.lsm_action(5, 0);
  syncUi();
  render(0.016);
}

function stepLsmKey(dir) {
  if (!wasm) return;
  const cur = gU32()[G.M_KEY_ID] & 63;
  const next = clamp(cur + dir, 0, 63);
  wasm.set_param(0, next);
  wasm.lsm_action(5, 0);
  syncUi();
  render(0.016);
}

function stepSketchKey(dir) {
  if (!wasm) return;
  const cur = gU32()[G.M_KEY_ID] & 63;
  const next = clamp(cur + dir, 0, 63);
  wasm.set_param(0, next);
  syncUi();
  render(0.016);
}

function stepSketchSkew(dir) {
  if (!wasm) return;
  const cur = gF32()[G.P_ZIPF_S];
  const next = clamp(Math.round((cur + dir * 0.1) * 100) / 100, 0.6, 2.0);
  wasm.set_param(11, next);
  syncUi();
  render(0.016);
}

function stepRouteKey(dir) {
  if (!wasm) return;
  const u = gU32();
  const wKey = u[G.R_PROBE_KEY];
  const cur = (probeKeyUi & 255) === wKey ? probeKeyUi : wKey;
  probeKeyUi = clamp(cur + dir, 0, 255);
  wasm.set_param(22, probeKeyUi);
  syncUi();
  render(0.016);
}

function stepPageSlot(dir) {
  if (!wasm) return;
  const totalSlots = Math.max(0, gU32()[G.W_PAGE_SLOTS]);
  if (totalSlots === 0) {
    selectedSlot = -1;
  } else {
    selectedSlot = clamp(selectedSlot + dir, -1, totalSlots - 1);
  }
  selectedWal = -1;
  syncUi();
  render(0.016);
}

// ---- DOM & Telemetry Sync ----
function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setFooterCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `se-v${tone ? ` ${tone}` : ""}`;
}

function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      tab.setAttribute("aria-current", String(i === mode));
      tab.setAttribute("aria-selected", String(i === mode));
      tab.tabIndex = i === mode ? 0 : -1;
      tab.classList.toggle("is-active", i === mode);
    }
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);

  // Transport controls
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
  if (capEl) capEl.textContent = `WASM #69 · ${importCount} IMP · ${metaKb} KB`;
  const hashEl = $("state-hash");
  if (hashEl) hashEl.textContent = `HASH ${hex32(wasm.get_hash())}`;
  const helpWasm = $("help-wasm");
  if (helpWasm) helpWasm.textContent = `web_storage_engine.wasm · ${importCount} IMP · ${metaKb} KB`;

  // Live metrics across all 4 engines (always live in footer)
  const sstMeta = gU32At(OFF.M_SST_META, 12 * 12);
  const wa = computeWriteAmp(u, sstMeta);
  const bloomPct = f[G.M_BLOOM_RATIO] * 100;
  const crcOk = u[G.M_CRC_OK] === 1;
  const fpObs = f[G.P_BLOOM_FP_OBS] * 100;
  const hllErr = f[G.P_HLL_ERR_PCT];
  const ringChurn = f[G.R_RING_CHURN];
  const maglevChurn = f[G.R_MAGLEV_CHURN];
  const jumpChurn = f[G.R_JUMP_CHURN];
  const activeChurn = shardAlgo === 0 ? ringChurn : shardAlgo === 1 ? maglevChurn : jumpChurn;
  const s3Hit = f[G.W_S3_HIT];
  const clkHit = f[G.W_CLK_HIT];
  const lruHit = f[G.W_LRU_HIT];
  const activeHit = evictPolicy === 0 ? s3Hit : evictPolicy === 1 ? clkHit : lruHit;
  const recSt = u[G.W_REC_STATUS];

  setFooterCell("f-lsm", `WA ${wa.toFixed(1)}×`, !crcOk ? "fault" : wa <= 2.5 ? "ok" : "warn");
  setFooterCell("f-sketch", `FPR ${fpObs.toFixed(1)}%`, hllErr < 8 ? "ok" : "warn");
  setFooterCell("f-shard", `${activeChurn.toFixed(1)}% MOVED`, activeChurn < 35 ? "info" : "warn");
  setFooterCell("f-wal", `HIT ${activeHit.toFixed(1)}%`, recSt === 2 ? "fault" : recSt === 1 ? "warn" : "ok");

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const srcLabel = $("source-label");
  const detail = $("detail");

  if (mode === 0) {
    const tamperOn = u[G.M_TAMPER] !== 0;
    const keyId = u[G.M_KEY_ID] & 63;

    if (eyebrow) eyebrow.textContent = "01 / LEVELED LSM-TREE · BLOOM SKIP & CRC-32C";
    if (metric) metric.textContent = `WRITE AMP ${wa.toFixed(1)}×`;
    if (stamp) {
      if (!crcOk || tamperOn) { stamp.textContent = "CRC FAULT"; stamp.dataset.tone = "fault"; }
      else if (u[G.M_COMPACTIONS] > 0) { stamp.textContent = "COMPACT"; stamp.dataset.tone = "live"; }
      else { stamp.textContent = "OK"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) srcLabel.textContent = "MemTable → L0 → L1 → L2 · Click Key for Lookup · Hover SSTable for Overlap Cone";
    if (detail) detail.textContent = `KEY ${kName(keyId)} · BLOOM ${bloomPct.toFixed(0)}% · LIVE ${u[G.M_LIVE_KEYS]} · GC ${u[G.M_GC_TOMBS]} · SEQ #${u[G.M_SEQ]}`;

    const tamperBtn = $("lsm-tamper");
    if (tamperBtn) {
      tamperBtn.textContent = tamperOn ? "CRC Tamper" : "CRC Guard";
      tamperBtn.setAttribute("aria-pressed", String(tamperOn));
    }
    const keyVal = $("lsm-key-val");
    if (keyVal) keyVal.textContent = kName(keyId);
    if ($("lsm-key-down")) $("lsm-key-down").disabled = keyId <= 0;
    if ($("lsm-key-up")) $("lsm-key-up").disabled = keyId >= 63;
  } else if (mode === 1) {
    const isZipf = u[G.P_DIST] === 0;
    const conserv = u[G.P_CMS_CONSERV] !== 0;
    const skew = f[G.P_ZIPF_S];
    const probeKey = u[G.M_KEY_ID] & 63;

    if (eyebrow) eyebrow.textContent = `02 / PROBABILISTIC SKETCHES · ${isZipf ? `ZIPF s=${skew.toFixed(2)}` : "UNIFORM"} STREAM`;
    if (metric) metric.textContent = `FPR ${fpObs.toFixed(1)}%`;
    if (stamp) {
      if (hllErr < 6) { stamp.textContent = conserv ? "OK · CMS" : "OK"; stamp.dataset.tone = "ok"; }
      else { stamp.textContent = "DRIFT"; stamp.dataset.tone = "warn"; }
    }
    if (srcLabel) srcLabel.textContent = "Bloom 32×8 · HLL++ · Count-Min · Quantiles · MinHash · Hover Cells to Inspect";
    if (detail) detail.textContent = `HLL ${f[G.P_HLL_EST].toFixed(0)}/${u[G.P_TRUE_DISTINCT]} (${hllErr.toFixed(1)}%) · P99 ${f[G.P_Q99].toFixed(1)}ms · J=${f[G.P_MH_EST].toFixed(2)}`;

    for (const b of all("[data-sk-dist]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.skDist) === u[G.P_DIST]));
    }
    $("sk-conserv")?.setAttribute("aria-pressed", String(conserv));
    if ($("sk-key-val")) $("sk-key-val").textContent = kName(probeKey);
    if ($("sk-key-down")) $("sk-key-down").disabled = probeKey <= 0;
    if ($("sk-key-up")) $("sk-key-up").disabled = probeKey >= 63;
    if ($("sk-skew-val")) $("sk-skew-val").textContent = skew.toFixed(2);
    if ($("sk-skew-down")) $("sk-skew-down").disabled = !isZipf || skew <= 0.61;
    if ($("sk-skew-up")) $("sk-skew-up").disabled = !isZipf || skew >= 1.99;
  } else if (mode === 2) {
    const nodes = gU32At(OFF.R_NODES, 8 * 8);
    const sel = u[G.R_SEL_NODE] & 7;
    const selActive = nodes[sel * 8] !== 0;
    const selHealthy = nodes[sel * 8 + 1] !== 0;
    const selDrained = selActive && !selHealthy;
    const vnodes = u[G.R_VNODES];
    const zoneOk = u[G.R_ZONE_OK] !== 0;
    const jumpOk = u[G.R_JUMP_MONO_OK] !== 0;
    const wKey = u[G.R_PROBE_KEY] & 255;
    const routeKey = (probeKeyUi & 255) === wKey ? probeKeyUi : wKey;

    if (eyebrow) eyebrow.textContent = `03 / SHARDING · ${SHARD_ALGOS[shardAlgo]} · ${u[G.R_HEALTHY_CNT]}/${u[G.R_NODE_CNT]} HEALTHY`;
    if (metric) metric.textContent = `${activeChurn.toFixed(1)}% MOVED`;
    if (stamp) {
      if (!zoneOk) { stamp.textContent = "AZ DEGRADED"; stamp.dataset.tone = "fault"; }
      else if (activeChurn > 0.05) { stamp.textContent = "REBALANCE"; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = "OK"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) srcLabel.textContent = `Selected N${sel} (${ZONES[sel % 3]}) · Click Node to Select · Double-Click to Drain/Restore`;
    if (detail) detail.textContent = `${SHARD_ALGOS[shardAlgo]} · ROUTE #${routeKey} · VNODES ${vnodes} · JUMP ${jumpOk ? "MONO" : "ERR"} · CV ${f[G.R_MAGLEV_CV].toFixed(1)}%`;

    for (const b of all("[data-shard-algo]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.shardAlgo) === shardAlgo));
    }
    const drainBtn = $("rg-drain");
    if (drainBtn) {
      drainBtn.textContent = selDrained ? `Restore N${sel}` : `Fail N${sel}`;
      drainBtn.setAttribute("aria-pressed", String(selDrained));
    }
    if ($("rg-key-val")) $("rg-key-val").textContent = `#${routeKey}`;
    if ($("rg-key-down")) $("rg-key-down").disabled = routeKey <= 0;
    if ($("rg-key-up")) $("rg-key-up").disabled = routeKey >= 255;
  } else {
    const faultMode = u[G.W_FAULT_MODE];
    const workload = u[G.W_WORKLOAD] % 3;
    const totalSlots = u[G.W_PAGE_SLOTS];
    const fragB = u[G.W_PAGE_FRAG];

    if (selectedSlot >= totalSlots) selectedSlot = totalSlots > 0 ? totalSlots - 1 : -1;

    if (eyebrow) eyebrow.textContent = `04 / B-TREE SLOTTED PAGE & WAL · ${EVICT_POLICIES[evictPolicy]} · ${WORKLOAD_NAMES[workload]}`;
    if (metric) metric.textContent = `HIT ${activeHit.toFixed(1)}%`;
    if (stamp) {
      if (recSt === 0) { stamp.textContent = "RECOVERED"; stamp.dataset.tone = "ok"; }
      else if (recSt === 1) { stamp.textContent = "TORN TAIL"; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = "CRC HALT"; stamp.dataset.tone = "fault"; }
    }
    if (srcLabel) srcLabel.textContent = "WAL Ribbon + 4KB Slotted Page + S3-FIFO/CLOCK/LRU · Click Frame or Slot to Inspect";

    if (detail) {
      if (selectedWal >= 0 && selectedWal < u[G.W_REC_CNT]) {
        const wm = gU32At(OFF.W_WAL_META, 12 * 8);
        const m = selectedWal * 8;
        detail.textContent = `WAL LSN #${wm[m]} ${WAL_TYPES[wm[m + 1]] || "PUT"} · OFF ${wm[m + 2]}B · LEN ${wm[m + 3]}B`;
      } else if (selectedSlot >= 0) {
        const pb = gU8At(OFF.W_PAGE, 4096);
        const off = pb[32 + selectedSlot * 4] | (pb[32 + selectedSlot * 4 + 1] << 8);
        const len = pb[32 + selectedSlot * 4 + 2] | (pb[32 + selectedSlot * 4 + 3] << 8);
        detail.textContent = `SLOT s${selectedSlot} · OFF ${off}B · LEN ${len}B · ${len > 0 ? "LIVE" : "DEAD"} · FRAG ${fragB}B`;
      } else {
        detail.textContent = `LSN ${u[G.W_REC_VALID_LSN]}/${u[G.W_REC_CNT]} · FREE ${u[G.W_PAGE_FREE]}B · FRAG ${fragB}B · ${EVICT_POLICIES[evictPolicy]} ${activeHit.toFixed(1)}%`;
      }
    }

    const crashBtn = $("wl-crash");
    if (crashBtn) {
      crashBtn.textContent = faultMode === 0 ? "Crash/Rec" : faultMode === 1 ? "Mid-CRC" : "Recover";
      crashBtn.setAttribute("aria-pressed", String(faultMode !== 0));
    }
    for (const b of all("[data-evict]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.evict) === evictPolicy));
    }
    if ($("wl-slot-val")) $("wl-slot-val").textContent = selectedSlot < 0 ? "ALL" : `s${selectedSlot}`;
    if ($("wl-slot-down")) $("wl-slot-down").disabled = selectedSlot <= -1;
    if ($("wl-slot-up")) $("wl-slot-up").disabled = totalSlots <= 0 || selectedSlot >= totalSlots - 1;
  }
}

// ---- Stage State Builders (matching storage_scopes.js signatures) ----
function buildLsmState(dt) {
  const u = gU32();
  const f = gF32();
  const sstMeta = gU32At(OFF.M_SST_META, 12 * 12);
  return {
    dt,
    time: f[G.TIME],
    reducedMotion,
    pointer,
    keyId: u[G.M_KEY_ID],
    memRaw: gU32At(OFF.M_MEM, 12 * 4),
    memCnt: u[G.M_MEM_CNT],
    sstMeta,
    lastLookup: u[G.M_LAST_LOOKUP],
    lastVal: u[G.M_LAST_VAL],
    lastLevel: u[G.M_LAST_LEVEL],
    liveKeys: u[G.M_LIVE_KEYS],
    compactions: u[G.M_COMPACTIONS],
    gcTombs: u[G.M_GC_TOMBS],
    bloomProbes: u[G.M_BLOOM_PROBES],
    bloomSkips: u[G.M_BLOOM_SKIPS],
    bloomRatio: f[G.M_BLOOM_RATIO],
    crcOk: u[G.M_CRC_OK] === 1,
    seq: u[G.M_SEQ],
    writeAmp: computeWriteAmp(u, sstMeta),
  };
}

function buildSketchState() {
  const u = gU32();
  const f = gF32();
  return {
    pointer,
    bloomWords: gU32At(OFF.P_BLOOM, 64),
    bloomFill: f[G.P_BLOOM_FILL],
    bloomFpObs: f[G.P_BLOOM_FP_OBS],
    bloomFpTh: f[G.P_BLOOM_FP_TH],
    probeKey: u[G.M_KEY_ID],
    hll: gU8At(OFF.P_HLL, 256),
    trueDistinct: u[G.P_TRUE_DISTINCT],
    hllEst: f[G.P_HLL_EST],
    hllErrPct: f[G.P_HLL_ERR_PCT],
    cms: gU32At(OFF.P_CMS, 256),
    cmsConserv: u[G.P_CMS_CONSERV] !== 0,
    cmsAvgErr: f[G.P_CMS_AVG_ERR],
    topRaw: gU32At(OFF.P_TOP, 32),
    qHist: gU32At(OFF.P_Q_HIST, 64),
    q50: f[G.P_Q50],
    q95: f[G.P_Q95],
    q99: f[G.P_Q99],
    minHashA: gU32At(OFF.P_MH_A, 32),
    minHashB: gU32At(OFF.P_MH_B, 32),
    mhEst: f[G.P_MH_EST],
    mhTrue: f[G.P_MH_TRUE],
    totalObs: u[G.P_TOTAL_OBS],
  };
}

function buildRingState() {
  const u = gU32();
  const f = gF32();
  const totalPts = clamp(u[G.R_TOTAL_PTS], 0, 256);
  const rawRepls = [u[G.R_REPL0], u[G.R_REPL1], u[G.R_REPL2]].filter((r) => r < 8);
  return {
    pointer,
    nodesRaw: gU32At(OFF.R_NODES, 8 * 8),
    pointsRaw: totalPts > 0 ? gU32At(OFF.R_POINTS, totalPts * 3) : null,
    totalPts,
    baseRing: gU32At(OFF.R_BASE_RING, 256),
    selNode: u[G.R_SEL_NODE] & 7,
    probeKey: u[G.R_PROBE_KEY] & 255,
    replicas: rawRepls.slice(0, clamp(rfUi, 1, 3)),
    zoneOk: u[G.R_ZONE_OK] !== 0,
    ringChurn: f[G.R_RING_CHURN],
    maglevChurn: f[G.R_MAGLEV_CHURN],
    jumpChurn: f[G.R_JUMP_CHURN],
    ringCv: f[G.R_RING_CV],
    maglevCv: f[G.R_MAGLEV_CV],
    jumpMonoOk: u[G.R_JUMP_MONO_OK] !== 0,
  };
}

function buildWalState() {
  const u = gU32();
  const f = gF32();
  return {
    pointer,
    walMeta: gU32At(OFF.W_WAL_META, 12 * 8),
    recCnt: u[G.W_REC_CNT],
    faultMode: u[G.W_FAULT_MODE],
    recStatus: u[G.W_REC_STATUS],
    recValidLsn: u[G.W_REC_VALID_LSN],
    pageBytes: gU8At(OFF.W_PAGE, 4096),
    pageFrag: u[G.W_PAGE_FRAG],
    pageFree: u[G.W_PAGE_FREE],
    selectedWal,
    selectedSlot,
    histS3: gF32At(OFF.W_HIST_S3, 32),
    histClk: gF32At(OFF.W_HIST_CLK, 32),
    histLru: gF32At(OFF.W_HIST_LRU, 32),
    s3Hit: f[G.W_S3_HIT],
    clkHit: f[G.W_CLK_HIT],
    lruHit: f[G.W_LRU_HIT],
    s3Evict: u[G.W_S3_EVICT],
    clkEvict: u[G.W_CLK_EVICT],
    lruEvict: u[G.W_LRU_EVICT],
    workload: u[G.W_WORKLOAD] % 3,
  };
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
  const scopeCanvas = $("scope");
  const scoped = sizeCanvas(scopeCanvas);
  if (!scoped) return;

  const mode = wasm.get_mode();
  currentMode = mode;

  if (mode === 0) lastHit = drawLsmStage(scoped.ctx, scoped.w, scoped.h, buildLsmState(dt));
  else if (mode === 1) lastHit = drawSketchStage(scoped.ctx, scoped.w, scoped.h, buildSketchState());
  else if (mode === 2) lastHit = drawRingStage(scoped.ctx, scoped.w, scoped.h, buildRingState());
  else lastHit = drawWalStage(scoped.ctx, scoped.w, scoped.h, buildWalState());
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
      wasm.step_studio(dt);
      if ((++clockFrame % 4) === 0) syncUi();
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
  if (pid === 22) probeKeyUi = clamp(Math.round(Number(value)), 0, 255);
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
  if (domain === "lsm_memtable" || domain === "lsm") wasm.lsm_action(Number(act), Number(arg || 0));
  else if (domain === "prob_sketch" || domain === "sketch") wasm.sketch_action(Number(act), Number(arg || 0));
  else if (domain === "consistent_ring" || domain === "ring" || domain === "shard") wasm.ring_action(Number(act), Number(arg || 0));
  else if (domain === "wal_frames" || domain === "wal" || domain === "page") wasm.wal_action(Number(act), Number(arg || 0));
  syncUi();
  render(0.016);
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(6900);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  probeKeyUi = 42;
  rfUi = 3;
  shardAlgo = 0;
  evictPolicy = 0;
  selectedWal = -1;
  selectedSlot = -1;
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
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_storage_engine", version: "3.0.0" }, capabilities: { tools: {} } };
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
      const idx = typeof a.mode === "number"
        ? clamp(Math.round(a.mode), 0, 3)
        : /^\d+$/.test(String(a.mode || "").trim())
        ? clamp(Number(a.mode), 0, 3)
        : Math.max(0, MODES.indexOf(String(a.mode || "").toLowerCase()));
      wasm.mcp_exec(7, idx, 0);
      currentMode = wasm.get_mode();
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.pid !== undefined ? a.pid : a.id);
      const val = Number(a.val !== undefined ? a.val : a.value);
      if (pid === 22) probeKeyUi = clamp(Math.round(val), 0, 255);
      const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, val);
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }, null, 2) }] };
    } else if (name === "lsm_action") {
      wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "sketch_action") {
      wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "ring_action" || name === "shard_action") {
      wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "wal_action" || name === "page_action") {
      wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "step") {
      wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "reset") {
      wasm.mcp_exec(5, 0, 0);
      probeKeyUi = 42;
      rfUi = 3;
      shardAlgo = 0;
      evictPolicy = 0;
      selectedWal = -1;
      selectedSlot = -1;
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else {
      wasm.mcp_exec(99, 0, 0);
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
  wasm.init_studio(6900);
  basePtr = wasm.get_base_ptr();
  telPtr = wasm.get_tel_ptr();
  snapPtrs = [
    wasm.get_lsm_snap_ptr(),
    wasm.get_sketch_snap_ptr(),
    wasm.get_ring_snap_ptr(),
    wasm.get_wal_snap_ptr(),
  ];
  mcpApi.exports = wasm;
  return snapshot();
}

// ---- Interactive Canvas Gestures ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function hitRingNode(x, y) {
  if (!lastHit) return null;
  if (Array.isArray(lastHit.nodeHits)) {
    const n = lastHit.nodeHits.find((it) => Math.hypot(x - it.x, y - it.y) <= it.r + 4);
    if (n) return n;
  }
  if (Array.isArray(lastHit.barHits)) {
    const b = lastHit.barHits.find((it) => inRect(x, y, it));
    if (b) return b;
  }
  return null;
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ptrHover = false;

  if (currentMode === 0) {
    if (Array.isArray(lastHit.memHits) && lastHit.memHits.some((m) => inRect(x, y, m))) ptrHover = true;
    else if (Array.isArray(lastHit.sstHits) && lastHit.sstHits.some((s) => inRect(x, y, s))) ptrHover = true;
  } else if (currentMode === 2) {
    ptrHover = Boolean(hitRingNode(x, y));
  } else if (currentMode === 3) {
    if (Array.isArray(lastHit.walHits) && lastHit.walHits.some((w) => inRect(x, y, w))) ptrHover = true;
    else if (Array.isArray(lastHit.slotHits) && lastHit.slotHits.some((s) => inRect(x, y, s))) ptrHover = true;
  }

  sc.classList.toggle("is-pointer", ptrHover);
}

function toggleNodeDrain(nodeId) {
  if (!wasm) return;
  const nodes = gU32At(OFF.R_NODES, 8 * 8);
  const active = nodes[nodeId * 8] !== 0;
  const healthy = nodes[nodeId * 8 + 1] !== 0;
  wasm.set_param(20, nodeId);
  if (!active) {
    wasm.ring_action(1, 0);
  } else if (healthy) {
    wasm.ring_action(2, 0);
  } else {
    wasm.ring_action(3, 0);
  }
  syncUi();
  render(0.016);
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
    updateScopeCursor(pointer.x, pointer.y);
    render(0.016);
  });

  sc.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.x = -999;
    pointer.y = -999;
    updateScopeCursor(-999, -999);
    render(0.016);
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

    if (currentMode === 0 && Array.isArray(lastHit.memHits)) {
      const hitMem = lastHit.memHits.find((m) => inRect(x, y, m));
      if (hitMem) {
        wasm.set_param(0, hitMem.key);
        wasm.lsm_action(5, 0);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 2) {
      const hit = hitRingNode(x, y);
      if (hit) {
        wasm.set_param(20, hit.id);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 3) {
      if (Array.isArray(lastHit.walHits)) {
        const hitWal = lastHit.walHits.find((w) => inRect(x, y, w));
        if (hitWal) {
          selectedWal = selectedWal === hitWal.idx ? -1 : hitWal.idx;
          selectedSlot = -1;
          syncUi();
          render(0.016);
          return;
        }
      }
      if (Array.isArray(lastHit.slotHits)) {
        const hitSlot = lastHit.slotHits.find((s) => inRect(x, y, s));
        if (hitSlot) {
          selectedSlot = selectedSlot === hitSlot.idx ? -1 : hitSlot.idx;
          selectedWal = -1;
          syncUi();
          render(0.016);
        }
      }
    }
  });

  sc.addEventListener("dblclick", (e) => {
    if (!ready || !wasm || !lastHit) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (currentMode === 2) {
      const hit = hitRingNode(x, y);
      if (hit) toggleNodeDrain(hit.id);
    }
  });
}

// ---- Export Plate PNG (1280x800) & Storage Telemetry JSON ----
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
  g.fillText("BLOODMAGIC · STORAGE ENGINE", 22, 14);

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
  if (mode === 0) drawLsmStage(g, w, sh, { ...buildLsmState(0.016), pointer: null });
  else if (mode === 1) drawSketchStage(g, w, sh, { ...buildSketchState(), pointer: null });
  else if (mode === 2) drawRingStage(g, w, sh, { ...buildRingState(), pointer: null });
  else drawWalStage(g, w, sh, { ...buildWalState(), pointer: null });
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `storage-engine-stage-0${mode + 1}.png`);
}

async function copyStorageTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic STORAGE ENGINE",
    exportedAt: new Date().toISOString(),
    snapshot: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Storage telemetry JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "storage-engine-telemetry.json");
  return "Clipboard unavailable — downloaded storage telemetry JSON.";
}

// ---- Bind All Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("exit-clean")?.addEventListener("click", () => setClean(false));
  $("reset")?.addEventListener("click", resetStudio);
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active storage subsystem, live telemetry, and parameters.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 storage plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyStorageTelemetryJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Mode 0: LSM-Tree
  $("lsm-put")?.addEventListener("click", () => lsmPutBatch(16));
  $("lsm-flush")?.addEventListener("click", () => runAction("lsm_memtable", 3, 0));
  $("lsm-compact")?.addEventListener("click", () => runAction("lsm_memtable", 4, 0));
  $("lsm-tamper")?.addEventListener("click", () => runAction("lsm_memtable", 6, 0));
  $("lsm-key-down")?.addEventListener("click", () => stepLsmKey(-1));
  $("lsm-key-up")?.addEventListener("click", () => stepLsmKey(1));
  $("lsm-bloom")?.addEventListener("click", () => runAction("lsm_memtable", 5, 0));

  // Mode 1: Sketches
  $("sk-ingest")?.addEventListener("click", () => runAction("prob_sketch", 1, 32));
  $("sk-key-down")?.addEventListener("click", () => stepSketchKey(-1));
  $("sk-key-up")?.addEventListener("click", () => stepSketchKey(1));
  for (const b of all("[data-sk-dist]")) {
    b.addEventListener("click", () => setParam(10, Number(b.dataset.skDist)));
  }
  $("sk-skew-down")?.addEventListener("click", () => stepSketchSkew(-1));
  $("sk-skew-up")?.addEventListener("click", () => stepSketchSkew(1));
  $("sk-conserv")?.addEventListener("click", () => runAction("prob_sketch", 3, 0));
  $("sk-reset")?.addEventListener("click", () => runAction("prob_sketch", 4, 0));

  // Mode 2: Sharding
  for (const b of all("[data-shard-algo]")) {
    b.addEventListener("click", () => {
      shardAlgo = clamp(Number(b.dataset.shardAlgo), 0, 2);
      syncUi();
      render(0.016);
    });
  }
  $("rg-add")?.addEventListener("click", () => runAction("consistent_ring", 1, 0));
  $("rg-drain")?.addEventListener("click", () => {
    if (!wasm) return;
    toggleNodeDrain(gU32()[G.R_SEL_NODE] & 7);
  });
  $("rg-rebalance")?.addEventListener("click", () => {
    if (!wasm) return;
    const u = gU32();
    const sel = u[G.R_SEL_NODE] & 7;
    const nodes = gU32At(OFF.R_NODES, 8 * 8);
    for (let i = 0; i < 8; i++) {
      if (nodes[i * 8] !== 0 && nodes[i * 8 + 1] === 0) {
        wasm.set_param(20, i);
        wasm.ring_action(3, 0);
      }
    }
    wasm.set_param(20, sel);
    wasm.ring_action(4, 0);
    syncUi();
    render(0.016);
  });
  $("rg-key-down")?.addEventListener("click", () => stepRouteKey(-1));
  $("rg-key-up")?.addEventListener("click", () => stepRouteKey(1));

  // Mode 3: B-Tree / WAL
  $("wl-put")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.wal_action(1, 1);
    wasm.wal_action(3, 0);
    syncUi();
    render(0.016);
  });
  $("wl-ckpt")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.wal_action(1, 3);
    if (gU32()[G.W_PAGE_FRAG] > 0) wasm.wal_action(5, 0);
    syncUi();
    render(0.016);
  });
  $("wl-crash")?.addEventListener("click", () => {
    if (!wasm) return;
    const nextFault = (gU32()[G.W_FAULT_MODE] + 1) % 3;
    runAction("wal_frames", 2, nextFault);
  });
  for (const b of all("[data-evict]")) {
    b.addEventListener("click", () => {
      evictPolicy = clamp(Number(b.dataset.evict), 0, 2);
      syncUi();
      render(0.016);
    });
  }
  $("wl-slot-down")?.addEventListener("click", () => stepPageSlot(-1));
  $("wl-slot-up")?.addEventListener("click", () => stepPageSlot(1));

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
  init_studio: (seed) => { if (!wasm) return 0; const r = wasm.init_studio(Number(seed || 6900)); syncUi(); render(0.016); return r; },
  step_studio: (dt) => { if (!wasm) return 0; const r = wasm.step_studio(Number(dt || 0.016)); syncUi(); render(0.016); return r; },
  lsm_action: (a, b) => { if (!wasm) return 0; const r = wasm.lsm_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  sketch_action: (a, b) => { if (!wasm) return 0; const r = wasm.sketch_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  ring_action: (a, b) => { if (!wasm) return 0; const r = wasm.ring_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  shard_action: (a, b) => { if (!wasm) return 0; const r = wasm.ring_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  wal_action: (a, b) => { if (!wasm) return 0; const r = wasm.wal_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  page_action: (a, b) => { if (!wasm) return 0; const r = wasm.wal_action(Number(a), Number(b || 0)); syncUi(); render(0.016); return r; },
  set_mode: (m) => setMode(Number(m)),
  set_run: (v) => { if (!wasm) return 0; const r = wasm.set_run(Number(v)); syncUi(); render(0.016); return r; },
  set_param: (p, v) => { if (!wasm) return 0; const r = wasm.set_param(Number(p), Number(v)); syncUi(); render(0.016); return r; },
  mcp_exec: (op, a, v) => { if (!wasm) return 0; const r = wasm.mcp_exec(Number(op), Number(a || 0), Number(v || 0)); syncUi(); render(0.016); return r; },
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
  get_tel_ptr: () => telPtr,
  get_lsm_snap_ptr: () => snapPtrs[0],
  get_sketch_snap_ptr: () => snapPtrs[1],
  get_ring_snap_ptr: () => snapPtrs[2],
  get_wal_snap_ptr: () => snapPtrs[3],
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
  mcpTools: () => ({ app: "web_storage_engine", tools: TOOLS.map((t) => t.name) }),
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
    fetch("web_storage_engine.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load web_storage_engine.wasm (HTTP ${r.status})`);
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
