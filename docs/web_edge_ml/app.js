// SPDX-License-Identifier: MIT
// EDGE ML · Q8/Q4 Quant, GQA/RoPE KV, 80-Bin Mel/VAD & LoRA/ECE Calibration (Zero-Import Blood WASM #81)

import {
  PAL,
  drawQuantStage,
  drawAttnStage,
  drawMelVadStage,
  drawLoraCalibStage,
} from "../components/ml/ml_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["quant_kernels", "rope_kv_attn", "log_mel_vad", "lora_calib"];
const SCHEMES = ["Q8_0", "Q4_0", "Q4_K"];
const SCHEME_DESC = ["8-bit Sym Blk32", "4-bit Sym Blk32", "4-bit Asym Min+Scale"];
const VAD_NAMES = ["Silence", "SpeechStart", "Speech", "Hangover", "Committed"];
const VOCAB = [
  "open", "play", "stop", "dim", "set", "lock", "mute", "call",
  "next", "temp", "scan", "ping", "sync", "cast", "wait", "none",
];

// Exact u32/f32 global register indices from edge_ml.wasm
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  MCP_CMDS: 6, MCP_CODE: 7, MCP_OP: 8, SLAB_KIB: 9, HEAP_ALLOCS: 10, RENDER_FPS: 11, SNAP_LEN: 12, SNAP_HASH: 13,
  Q_SCHEME: 16, A_TEMP: 18, A_TOPP: 19, KV_WIN: 20, VAD_THRESH: 21,
  LORA_RANK: 22, CALIB_TEMP: 23, PREC_FLOOR: 24,
  Q_SQNR: 32, Q_RMSE: 33, Q_RATIO: 34, Q_MAXERR: 35, Q_RMS_OUT: 36, Q_SWI_OUT: 37, Q_BYTES: 38,
  A_SEQ_POS: 40, A_EVICTED: 41, A_ENTROPY: 42, A_PPL: 43, A_SAMPLED: 44, A_TOP_PROB: 45, A_NUC_K: 46, A_ROPE_PH: 47,
  V_STATE: 48, V_RMS_DB: 49, V_PITCH_HZ: 50, V_PROB: 51, V_COMMITS: 52, V_SPEECH_MS: 53, V_HEAD: 54, V_HANG: 55,
  L_ECE_RAW: 56, L_ECE_CAL: 57, L_NLL_RAW: 58, L_NLL_CAL: 59, L_REC90: 60, L_REC95: 61, L_PARAM_PCT: 62, L_DELTA_NRM: 63,
};

const PARAM_IDS = {
  mode: 0,
  quant_scheme: 1, scheme: 1,
  attn_temp: 2, temp: 2,
  attn_topp: 3, top_p: 3, topp: 3,
  kv_window: 4, kv_win: 4,
  vad_thresh: 5, thresh_db: 5,
  lora_rank: 6, rank: 6,
  calib_temp: 7, calib_t: 7,
  prec_floor: 8, precision_floor: 8,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #81 Edge-ML snapshot and telemetry.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Set mode (0=Q8/Q4 Quant, 1=GQA/RoPE KV, 2=80-Bin Mel/VAD, 3=LoRA/ECE Cal).", inputSchema: { type: "object", properties: { mode: { type: "number" } }, required: ["mode"] } },
  { name: "set_quant_scheme", description: "Set block quant scheme (0=Q8_0, 1=Q4_0, 2=Q4_K).", inputSchema: { type: "object", properties: { scheme: { type: "number" } }, required: ["scheme"] } },
  { name: "set_attn_temp", description: "Set sampler temperature [0.10..2.00].", inputSchema: { type: "object", properties: { temp: { type: "number" } }, required: ["temp"] } },
  { name: "set_attn_topp", description: "Set nucleus top-p cutoff [0.10..1.00].", inputSchema: { type: "object", properties: { top_p: { type: "number" } }, required: ["top_p"] } },
  { name: "set_kv_window", description: "Set sliding-window KV cache size [4..16].", inputSchema: { type: "object", properties: { window: { type: "number" } }, required: ["window"] } },
  { name: "set_vad_thresh", description: "Set VAD threshold in dBFS [-48..-12].", inputSchema: { type: "object", properties: { thresh_db: { type: "number" } }, required: ["thresh_db"] } },
  { name: "set_lora_rank", description: "Set LoRA adapter rank (4, 8, or 16).", inputSchema: { type: "object", properties: { rank: { type: "number" } }, required: ["rank"] } },
  { name: "set_calib_temp", description: "Set calibration temperature T [0.50..3.50].", inputSchema: { type: "object", properties: { temp: { type: "number" } }, required: ["temp"] } },
  { name: "set_param", description: "Set parameter pid (0..8) to val.", inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" } }, required: ["pid", "val"] } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Q8_0 · 8-bit Sym" },
    { value: "1", label: "Q4_0 · 4-bit Sym" },
    { value: "2", label: "Q4_K · 4-bit Asym" },
  ],
  [
    { value: "0", label: "Greedy · T=0.20" },
    { value: "1", label: "Balanced · T=0.70" },
    { value: "2", label: "Creative · T=1.25" },
  ],
  [
    { value: "0", label: "Sensitive · -36 dB" },
    { value: "1", label: "Standard · -26 dB" },
    { value: "2", label: "Tight · -18 dB" },
  ],
  [
    { value: "0", label: "LoRA Rank r=4" },
    { value: "1", label: "LoRA Rank r=8" },
    { value: "2", label: "LoRA Rank r=16" },
  ],
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

const decoder = new TextDecoder("utf-8");

let wasm = null;
let memory = null;
let basePtr = 0;
let snapPtr = 0;
let quantPtr = 0;
let attnPtr = 0;
let melPtr = 0;
let loraPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

// View-local visual parameters
let errZoom = 1.6;
let melContrast = 1.05;

// Direct canvas inspection & drag state
let selectedWeight = -1;
let hoverWeight = -1;
let selectedToken = -1;
let hoverToken = -1;
let selectedBin = -1;
let hoverBin = -1;
let dragKind = null; // "kv" | "vad" | "temp" | null
let lastHit = null;

let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let uiFrame = 0;

const pointer = { x: -999, y: -999, inside: false };

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 64); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 64); }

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

function setKpi(idx, label, value, tone = "") {
  setText(`kpi${idx}-k`, label);
  const v = $(`kpi${idx}-v`);
  if (!v) return;
  v.textContent = value;
  if (tone) v.dataset.tone = tone;
  else delete v.dataset.tone;
}

function syncRange(id, val, outId, fmt) {
  const el = $(id);
  if (el) {
    el.value = String(val);
    const min = Number(el.min);
    const max = Number(el.max);
    const pct = clamp(((val - min) / Math.max(1e-6, max - min)) * 100, 0, 100);
    el.style.setProperty("--at", `${pct.toFixed(1)}%`);
  }
  const out = $(outId);
  if (out) out.textContent = fmt(val);
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

// ---- Stage State Builders (matching ../components/ml/ml_scopes.js) ----
function buildQuantState(withPointer = true) {
  return {
    memory,
    basePtr,
    quantPtr,
    blockIdx: 0,
    errZoom,
    selectedWeight,
    hoverWeight,
    pointer: withPointer ? pointer : null,
  };
}

function buildAttnState(withPointer = true) {
  return {
    memory,
    basePtr,
    attnPtr,
    activeHead: 0,
    selectedToken,
    hoverToken,
    pointer: withPointer ? pointer : null,
  };
}

function buildMelState(withPointer = true) {
  return {
    memory,
    basePtr,
    melPtr,
    melContrast,
    pointer: withPointer ? pointer : null,
  };
}

function buildLoraState(withPointer = true) {
  return {
    memory,
    basePtr,
    loraPtr,
    selectedBin,
    hoverBin,
    pointer: withPointer ? pointer : null,
  };
}

// ---- Deterministic Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      studio: 81,
      mode: currentMode,
      modeName: MODES[currentMode] || "quant_kernels",
      frame: 0,
      running: false,
      hash: "0x00000000",
      edges,
      reducedMotion,
    };
  }
  const u = gU32();
  const snap = safeSnapObj();
  const mode = u[G.MODE];
  const vadSt = wasm.get_vad_state();
  return {
    ready: true,
    ...snap,
    mode,
    modeName: MODES[mode] || "quant_kernels",
    running: u[G.RUN] !== 0,
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    telemetry_exports: {
      sqnr_db: wasm.get_sqnr_db(),
      entropy_bits: wasm.get_entropy(),
      vad_state: vadSt,
      vad_label: VAD_NAMES[vadSt] || "Silence",
      ece_cal: wasm.get_ece_cal(),
      slab_kib: wasm.get_slab_kib(),
    },
  };
}

// ---- Notice & Focus Helpers ----
function notice(text = "", ms = 3200) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (typeof document === "undefined" || !document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1400);
}

function setClean(on) {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("clean", on);
  const btn = $("clean");
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Show controls (F)" : "Focus / Clean view (F)";
  }
  wakeClean();
  render(0.016);
}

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
    }),
  );
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  const idx = Number(val) | 0;
  if (mode === 0) {
    wasm.set_quant_scheme(clamp(idx, 0, 2));
  } else if (mode === 1) {
    if (idx === 0) { wasm.set_attn_temp(0.20); wasm.set_attn_topp(0.60); }
    else if (idx === 1) { wasm.set_attn_temp(0.70); wasm.set_attn_topp(0.90); }
    else { wasm.set_attn_temp(1.25); wasm.set_attn_topp(0.95); }
  } else if (mode === 2) {
    const db = idx === 0 ? -36 : idx === 1 ? -26 : -18;
    wasm.set_vad_thresh(db);
  } else {
    const r = idx === 0 ? 4 : idx === 1 ? 8 : 16;
    wasm.set_lora_rank(r);
  }
  syncUi();
  render(0.016);
}

// ---- DOM, Rail Sliders & 4-Cell KPI Strip Sync ----
function syncUi() {
  if (!wasm || !memory || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();
  const mode = clamp(u[G.MODE], 0, 3);
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      const active = i === mode;
      tab.setAttribute("aria-current", String(active));
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("is-active", active);
      tab.tabIndex = active ? 0 : -1;
    }
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);
  const sel = $("preset");
  if (sel) {
    if (mode === 0) sel.value = String(clamp(u[G.Q_SCHEME], 0, 2));
    else if (mode === 1) sel.value = f[G.A_TEMP] <= 0.45 ? "0" : f[G.A_TEMP] >= 1.0 ? "2" : "1";
    else if (mode === 2) sel.value = f[G.VAD_THRESH] <= -31 ? "0" : f[G.VAD_THRESH] >= -22 ? "2" : "1";
    else sel.value = u[G.LORA_RANK] <= 4 ? "0" : u[G.LORA_RANK] >= 16 ? "2" : "1";
  }

  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
    const sp = playBtn.querySelector("span");
    if (sp) sp.textContent = label;
  }

  setText("clock", formatClock(f[G.TIME]));

  const metaKb = Math.max(1, Math.round(wasmBytes / 1024));
  const slabKib = wasm.get_slab_kib();
  setText("hw-slab", `${slabKib} KiB`);
  setText("hw-allocs", `${u[G.HEAP_ALLOCS]} HEAP`);
  setText("hw-wasm", `#81 · ${importCount} IMP · ${metaKb} KB`);
  setText("hw-hash", hex32(wasm.get_hash()));
  setText("help-wasm", `edge_ml.wasm · ${importCount} IMP · ${metaKb} KB · ${slabKib} KiB SLAB`);

  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const eyebrow = $("hero-eyebrow");
  const sub = $("hero-sub");
  const ctrlTitle = $("ctrl-title");
  const ctrlTag = $("ctrl-tag");
  const srcLabel = $("source-label");
  const detail = $("detail");

  if (mode === 0) {
    const scheme = clamp(u[G.Q_SCHEME], 0, 2);
    const sqnr = f[G.Q_SQNR];
    const rmse = f[G.Q_RMSE];
    const ratio = f[G.Q_RATIO];
    const swi = f[G.Q_SWI_OUT];
    if (eyebrow) eyebrow.textContent = "01 / Q8/Q4 QUANT · BLOCK-32";
    if (metric) metric.textContent = `${sqnr.toFixed(1)} dB`;
    if (stamp) {
      stamp.textContent = `${SCHEMES[scheme]} · ${ratio.toFixed(2)}×`;
      stamp.dataset.tone = scheme === 0 ? "ok" : scheme === 2 ? "signal" : "info";
    }
    if (sub) sub.textContent = `${SCHEME_DESC[scheme]} · 256W Tensor`;
    if (ctrlTitle) ctrlTitle.textContent = "QUANTIZATION";
    if (ctrlTag) ctrlTag.textContent = "BLK32 · RMS";

    setKpi(0, "SQNR", `${sqnr.toFixed(2)} dB`, "signal");
    setKpi(1, "RMSE", rmse.toFixed(4), "ok");
    setKpi(2, "COMPRESS", `${ratio.toFixed(2)}×`, "info");
    setKpi(3, "SWIGLU |Y|", swi.toFixed(3));

    for (const b of all("[data-quant-scheme]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.quantScheme) === scheme));
    }
    syncRange("q-err-zoom", errZoom, "q-err-zoom-val", (v) => `${v.toFixed(1)}×`);
    setText("q-bytes-val", `${u[G.Q_BYTES]} B / 1024 B`);
    setText("q-maxerr-val", f[G.Q_MAXERR].toFixed(4));
    setText("q-rms-val", f[G.Q_RMS_OUT].toFixed(3));

    if (srcLabel) srcLabel.textContent = "Block-32 Quantization & Residual Comparator · Click or Hover Any Weight Column to Inspect";
    if (detail) {
      const idx = hoverWeight >= 0 ? hoverWeight : selectedWeight;
      if (idx >= 0 && idx < 32) {
        const fp = new Float32Array(memory.buffer, quantPtr, 256);
        const dq = new Float32Array(memory.buffer, quantPtr + 1024, 256);
        const er = new Float32Array(memory.buffer, quantPtr + 2048, 256);
        detail.textContent = `W[${idx}] FP32 ${fp[idx].toFixed(3)} → ${SCHEMES[scheme]} ${dq[idx].toFixed(3)} · ERR ${er[idx].toFixed(4)}`;
      } else {
        detail.textContent = `${SCHEMES[scheme]} · ${u[G.Q_BYTES]}B/1024B · MAX ERR ${f[G.Q_MAXERR].toFixed(4)}`;
      }
    }
  } else if (mode === 1) {
    const temp = f[G.A_TEMP];
    const topp = f[G.A_TOPP];
    const kvWin = clamp(u[G.KV_WIN], 4, 16);
    const seqPos = u[G.A_SEQ_POS];
    const activeKv = Math.min(seqPos, kvWin);
    const ent = f[G.A_ENTROPY];
    const ppl = f[G.A_PPL];
    const topProb = f[G.A_TOP_PROB] * 100;
    const sampled = u[G.A_SAMPLED] % 16;

    if (eyebrow) eyebrow.textContent = "02 / GQA 4:2 · RoPE & SLIDING KV";
    if (metric) metric.textContent = `${ppl.toFixed(2)} PPL`;
    if (stamp) {
      stamp.textContent = `KV ${activeKv}/${kvWin}`;
      stamp.dataset.tone = kvWin < 8 ? "warn" : "info";
    }
    if (sub) sub.textContent = `POS ${seqPos} · SAMPLED "${VOCAB[sampled].toUpperCase()}"`;
    if (ctrlTitle) ctrlTitle.textContent = "ATTENTION & KV";
    if (ctrlTag) ctrlTag.textContent = "4Q:2KV · TOP-P";

    setKpi(0, "ENTROPY", `${ent.toFixed(2)} b`, "signal");
    setKpi(1, "PERPLEXITY", ppl.toFixed(2), "ok");
    setKpi(2, "KV WINDOW", `${activeKv}/${kvWin}`, "info");
    setKpi(3, "TOP PROB", `${topProb.toFixed(1)}%`);

    syncRange("a-temp", temp, "a-temp-val", (v) => v.toFixed(2));
    syncRange("a-topp", topp, "a-topp-val", (v) => v.toFixed(2));
    syncRange("a-kv-win", kvWin, "a-kv-win-val", (v) => `${Math.round(v)} / 16`);
    setText("a-token-val", `"${VOCAB[sampled].toUpperCase()}"`);
    setText("a-evict-val", String(u[G.A_EVICTED]));
    setText("a-nuck-val", `${u[G.A_NUC_K]} / 16`);

    if (srcLabel) srcLabel.textContent = "GQA Attention Matrix, RoPE Helix & Top-P Sampler · Drag KV Fence or Click Token Bars";
    if (detail) {
      const tid = hoverToken >= 0 ? hoverToken : selectedToken;
      if (tid >= 0 && tid < 16) {
        const probs = new Float32Array(memory.buffer, attnPtr + 4672, 16);
        detail.textContent = `TOKEN "${VOCAB[tid].toUpperCase()}" · p=${(probs[tid] * 100).toFixed(1)}% · T=${temp.toFixed(2)} · TOP-P=${topp.toFixed(2)}`;
      } else {
        detail.textContent = `POS ${seqPos} · KV ${activeKv}/${kvWin} · EVICTED ${u[G.A_EVICTED]} · TOK "${VOCAB[sampled].toUpperCase()}"`;
      }
    }
  } else if (mode === 2) {
    const vadSt = clamp(u[G.V_STATE], 0, 4);
    const rmsDb = f[G.V_RMS_DB];
    const pitchHz = f[G.V_PITCH_HZ];
    const vadProb = f[G.V_PROB] * 100;
    const thresh = f[G.VAD_THRESH];
    const commits = u[G.V_COMMITS];
    const vName = VAD_NAMES[vadSt] || "Silence";

    if (eyebrow) eyebrow.textContent = "03 / 80-BIN LOG-MEL · VAD GATE";
    if (metric) metric.textContent = `${rmsDb.toFixed(1)} dBFS`;
    if (stamp) {
      stamp.textContent = vName.toUpperCase();
      stamp.dataset.tone = vadSt === 4 ? "ok" : vadSt === 2 ? "signal" : vadSt === 1 ? "warn" : "info";
    }
    if (sub) sub.textContent = `F0 ${Math.round(pitchHz)} Hz · THR ${Math.round(thresh)} dBFS`;
    if (ctrlTitle) ctrlTitle.textContent = "MEL & VAD GATE";
    if (ctrlTag) ctrlTag.textContent = "80B · FSM";

    setKpi(0, "RMS LEVEL", `${rmsDb.toFixed(1)} dB`, "signal");
    setKpi(1, "VAD PROB", `${vadProb.toFixed(0)}%`, "ok");
    setKpi(2, "PITCH F0", `${Math.round(pitchHz)} Hz`, "info");
    setKpi(3, "COMMITS", String(commits));

    syncRange("v-thresh", thresh, "v-thresh-val", (v) => `${Math.round(v)} dBFS`);
    syncRange("v-contrast", melContrast, "v-contrast-val", (v) => `${v.toFixed(2)}×`);
    setText("v-state-val", vName.toUpperCase());
    setText("v-speech-val", `${u[G.V_SPEECH_MS]} ms`);
    setText("v-hang-val", `${u[G.V_HANG]} f`);

    if (srcLabel) srcLabel.textContent = "80-Bin Log-Mel Spectrogram & VAD Envelope · Drag Horizontal Orange dBFS Threshold Line";
    if (detail) {
      detail.textContent = `VAD ${vName.toUpperCase()} · RMS ${rmsDb.toFixed(1)} dBFS · THR ${Math.round(thresh)} dB · F0 ${Math.round(pitchHz)} Hz`;
    }
  } else {
    const rank = u[G.LORA_RANK];
    const calT = f[G.CALIB_TEMP];
    const eceRaw = f[G.L_ECE_RAW];
    const eceCal = f[G.L_ECE_CAL];
    const nllRaw = f[G.L_NLL_RAW];
    const nllCal = f[G.L_NLL_CAL];
    const rec90 = f[G.L_REC90] * 100;
    const rec95 = f[G.L_REC95] * 100;
    const precFloor = f[G.PREC_FLOOR];

    if (eyebrow) eyebrow.textContent = "04 / LoRA ΔW & ECE CALIBRATION";
    if (metric) metric.textContent = `${eceCal.toFixed(3)} ECE`;
    if (stamp) {
      stamp.textContent = `RANK ${rank}`;
      stamp.dataset.tone = eceCal <= eceRaw ? "ok" : "warn";
    }
    if (sub) sub.textContent = `T=${calT.toFixed(2)} · NLL ${nllRaw.toFixed(2)}→${nllCal.toFixed(2)}`;
    if (ctrlTitle) ctrlTitle.textContent = "ADAPTER & CALIB";
    if (ctrlTag) ctrlTag.textContent = `r=${rank} · T=${calT.toFixed(2)}`;

    setKpi(0, "ECE CAL", eceCal.toFixed(4), "signal");
    setKpi(1, "R@P90", `${rec90.toFixed(1)}%`, "ok");
    setKpi(2, "R@P95", `${rec95.toFixed(1)}%`, "info");
    setKpi(3, "‖ΔW‖F", f[G.L_DELTA_NRM].toFixed(2));

    for (const b of all("[data-lora-rank]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.loraRank) === rank));
    }
    for (const b of all("[data-prec-floor]")) {
      const target = Number(b.dataset.precFloor);
      b.setAttribute("aria-pressed", String(Math.abs(precFloor - target) < 0.025));
    }
    syncRange("l-calib-t", calT, "l-calib-t-val", (v) => v.toFixed(2));
    setText("l-ece-delta", `${eceRaw.toFixed(3)} → ${eceCal.toFixed(3)}`);
    setText("l-nll-delta", `${nllRaw.toFixed(2)} → ${nllCal.toFixed(2)}`);
    setText("l-params-val", `${f[G.L_PARAM_PCT].toFixed(2)}%`);

    if (srcLabel) srcLabel.textContent = "LoRA ΔW Spectrum & Temperature Reliability Bench · Click Bins or Scrub Temp Rail";
    if (detail) {
      const bi = hoverBin >= 0 ? hoverBin : selectedBin;
      if (bi >= 0 && bi < 10) {
        const bins = new Float32Array(memory.buffer, loraPtr + 1024, 60);
        const rA = (bins[bi * 6 + 1] * 100).toFixed(0);
        const cA = (bins[bi * 6 + 4] * 100).toFixed(0);
        const cnt = Math.round(bins[bi * 6 + 5]);
        detail.textContent = `BIN ${bi} · RAW ${rA}% → CAL ${cA}% (n=${cnt}) · T=${calT.toFixed(2)}`;
      } else {
        detail.textContent = `r=${rank} · ECE ${eceRaw.toFixed(3)}→${eceCal.toFixed(3)} · FLOOR ${precFloor.toFixed(2)}`;
      }
    }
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

function render() {
  if (!wasm || !memory || typeof document === "undefined") return;
  const scoped = sizeCanvas($("scope"));
  if (!scoped) return;

  const mode = clamp(gU32()[G.MODE], 0, 3);
  currentMode = mode;

  if (mode === 0) lastHit = drawQuantStage(scoped.ctx, scoped.w, scoped.h, buildQuantState(true));
  else if (mode === 1) lastHit = drawAttnStage(scoped.ctx, scoped.w, scoped.h, buildAttnState(true));
  else if (mode === 2) lastHit = drawMelVadStage(scoped.ctx, scoped.w, scoped.h, buildMelState(true));
  else lastHit = drawLoraCalibStage(scoped.ctx, scoped.w, scoped.h, buildLoraState(true));
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.008, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm && memory) {
    const running = !reducedMotion && gU32()[G.RUN] !== 0;
    if (running) {
      wasm.step_studio(dt);
      if ((++uiFrame % 3) === 0) syncUi();
    }
    render();
  }
}

// ---- Studio Control, Parameters & MCP Bridge ----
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

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : /^\d+$/.test(String(m || "").trim())
      ? clamp(Number(m), 0, 3)
      : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  dragKind = null;
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  syncUi();
  render();
  return out;
}

function setParam(id, value) {
  if (!wasm) return 0;
  const pid = resolveParamId(id);
  if (pid < 0) return 0;
  const r = wasm.set_param(pid, Number(value));
  syncUi();
  render();
  return r;
}

function stepOnce(dt = 0.04) {
  if (!wasm) return 0;
  const r = wasm.step_once(Number(dt) || 0.04);
  wasm.set_run(0);
  syncUi();
  render();
  return r;
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = gU32()[G.MODE];
  wasm.init_studio(8100);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  errZoom = 1.6;
  melContrast = 1.05;
  selectedWeight = -1;
  hoverWeight = -1;
  selectedToken = -1;
  hoverToken = -1;
  selectedBin = -1;
  hoverBin = -1;
  dragKind = null;
  syncUi();
  render();
}

function dispatch(action, payload) {
  if (!wasm) return snapshot();
  const u = gU32();
  if (action === "mode") { setMode(Number(payload) || 0); return snapshot(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") { stepOnce(Number(payload) || 0.04); return snapshot(); }
  else if (action === "reset") { resetStudio(); return snapshot(); }
  syncUi();
  render();
  return snapshot();
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "web_edge_ml", version: "0.3.0" }, capabilities: { tools: {} } } };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") setMode(a.mode !== undefined ? a.mode : 0);
    else if (p.name === "set_quant_scheme") wasm.set_quant_scheme(Number(a.scheme || 0));
    else if (p.name === "set_attn_temp") wasm.set_attn_temp(Number(a.temp || 0.7));
    else if (p.name === "set_attn_topp") wasm.set_attn_topp(Number(a.top_p || 0.9));
    else if (p.name === "set_kv_window") wasm.set_kv_window(Number(a.window || 12));
    else if (p.name === "set_vad_thresh") wasm.set_vad_thresh(Number(a.thresh_db || -26));
    else if (p.name === "set_lora_rank") wasm.set_lora_rank(Number(a.rank || 8));
    else if (p.name === "set_calib_temp") wasm.set_calib_temp(Number(a.temp || 1.85));
    else if (p.name === "set_param") setParam(a.pid !== undefined ? a.pid : a.id, Number(a.val !== undefined ? a.val : a.value || 0));
    else wasm.mcp_exec(6, 0, 0);
    syncUi();
    render();
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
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

  wasm.init_studio(8100);
  basePtr = wasm.get_base_ptr();
  snapPtr = wasm.get_snap_ptr();
  quantPtr = wasm.get_quant_ptr();
  attnPtr = wasm.get_attn_ptr();
  melPtr = wasm.get_mel_ptr();
  loraPtr = wasm.get_lora_ptr();
  return snapshot();
}

// ---- Direct Interactive Canvas Gestures ----
function inRect(x, y, r, padX = 0, padY = 0) {
  return Boolean(r && x >= r.x - padX && x <= r.x + r.w + padX && y >= r.y - padY && y <= r.y + r.h + padY);
}

function scrubKvWindowFromX(x) {
  if (!wasm || !lastHit || !lastHit.kvRect) return;
  const r = lastHit.kvRect;
  const maxSlots = Number.isFinite(r.maxSlots) ? r.maxSlots : 16;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  const kvWin = clamp(Math.round(frac * maxSlots), 4, 16);
  if (kvWin !== gU32()[G.KV_WIN]) {
    wasm.set_kv_window(kvWin);
    syncUi();
  }
}

function scrubVadThreshFromY(y) {
  if (!wasm || !lastHit || !lastHit.vadRect) return;
  const r = lastHit.vadRect;
  const minDb = Number.isFinite(r.minDb) ? r.minDb : -60;
  const maxDb = Number.isFinite(r.maxDb) ? r.maxDb : 0;
  const frac = clamp(1 - (y - r.y) / Math.max(1, r.h), 0, 1);
  const db = clamp(Math.round(minDb + frac * (maxDb - minDb)), -48, -12);
  if (Math.abs(db - gF32()[G.VAD_THRESH]) >= 0.5) {
    wasm.set_vad_thresh(db);
    syncUi();
  }
}

function scrubCalibTempFromX(x) {
  if (!wasm || !lastHit || !lastHit.tempRect) return;
  const r = lastHit.tempRect;
  const minT = Number.isFinite(r.minT) ? r.minT : 0.5;
  const maxT = Number.isFinite(r.maxT) ? r.maxT : 3.5;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  const stepped = Math.round((minT + frac * (maxT - minT)) / 0.05) * 0.05;
  const t = clamp(Number(stepped.toFixed(2)), 0.5, 3.5);
  if (Math.abs(t - gF32()[G.CALIB_TEMP]) >= 0.01) {
    wasm.set_calib_temp(t);
    syncUi();
  }
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ptrHover = false;
  let ewHover = false;
  let nsHover = false;

  if (currentMode === 0) {
    const hw = Array.isArray(lastHit.weightHits) ? lastHit.weightHits.find((h) => inRect(x, y, h)) : null;
    hoverWeight = hw ? hw.idx : -1;
    ptrHover = Boolean(hw);
  } else if (currentMode === 1) {
    const ht = Array.isArray(lastHit.tokenHits) ? lastHit.tokenHits.find((h) => inRect(x, y, h)) : null;
    hoverToken = ht ? ht.idx : -1;
    if (inRect(x, y, lastHit.kvRect, 8, 4)) ewHover = true;
    else if (ht) ptrHover = true;
  } else if (currentMode === 2) {
    if (inRect(x, y, lastHit.vadRect, 6, 8)) nsHover = true;
  } else if (currentMode === 3) {
    const hb = Array.isArray(lastHit.binHits) ? lastHit.binHits.find((h) => inRect(x, y, h)) : null;
    hoverBin = hb ? hb.idx : -1;
    if (inRect(x, y, lastHit.tempRect, 8, 8)) ewHover = true;
    else if (hb) ptrHover = true;
  }

  sc.classList.toggle("is-grabbing", Boolean(dragKind));
  sc.classList.toggle("is-ew", !dragKind && ewHover);
  sc.classList.toggle("is-ns", !dragKind && !ewHover && nsHover);
  sc.classList.toggle("is-pointer", !dragKind && !ewHover && !nsHover && ptrHover);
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

    if (dragKind === "kv" && currentMode === 1) scrubKvWindowFromX(pointer.x);
    else if (dragKind === "vad" && currentMode === 2) scrubVadThreshFromY(pointer.y);
    else if (dragKind === "temp" && currentMode === 3) scrubCalibTempFromX(pointer.x);

    const prevW = hoverWeight;
    const prevT = hoverToken;
    const prevB = hoverBin;
    updateScopeCursor(pointer.x, pointer.y);
    if (prevW !== hoverWeight || prevT !== hoverToken || prevB !== hoverBin) syncUi();
    render();
  });

  const stopDrag = () => {
    if (dragKind) {
      dragKind = null;
      updateScopeCursor(pointer.x, pointer.y);
      render();
    }
  };
  sc.addEventListener("pointerup", stopDrag);
  sc.addEventListener("pointercancel", stopDrag);
  sc.addEventListener("pointerleave", () => {
    if (!dragKind) {
      pointer.inside = false;
      pointer.x = -999;
      pointer.y = -999;
      hoverWeight = -1;
      hoverToken = -1;
      hoverBin = -1;
      updateScopeCursor(-999, -999);
      syncUi();
      render();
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

    if (currentMode === 0) {
      const hit = Array.isArray(lastHit.weightHits) && lastHit.weightHits.find((h) => inRect(x, y, h));
      if (hit) {
        selectedWeight = selectedWeight === hit.idx ? -1 : hit.idx;
        syncUi();
        render();
      }
    } else if (currentMode === 1) {
      if (inRect(x, y, lastHit.kvRect, 8, 4)) {
        dragKind = "kv";
        sc.setPointerCapture?.(e.pointerId);
        scrubKvWindowFromX(x);
        updateScopeCursor(x, y);
        render();
        return;
      }
      const hitTok = Array.isArray(lastHit.tokenHits) && lastHit.tokenHits.find((h) => inRect(x, y, h));
      if (hitTok) {
        selectedToken = selectedToken === hitTok.idx ? -1 : hitTok.idx;
        syncUi();
        render();
      }
    } else if (currentMode === 2) {
      if (inRect(x, y, lastHit.vadRect, 6, 8)) {
        dragKind = "vad";
        sc.setPointerCapture?.(e.pointerId);
        scrubVadThreshFromY(y);
        updateScopeCursor(x, y);
        render();
      }
    } else if (currentMode === 3) {
      if (inRect(x, y, lastHit.tempRect, 8, 8)) {
        dragKind = "temp";
        sc.setPointerCapture?.(e.pointerId);
        scrubCalibTempFromX(x);
        updateScopeCursor(x, y);
        render();
        return;
      }
      const hitBin = Array.isArray(lastHit.binHits) && lastHit.binHits.find((h) => inRect(x, y, h));
      if (hitBin) {
        selectedBin = selectedBin === hitBin.idx ? -1 : hitBin.idx;
        syncUi();
        render();
      }
    }
  });
}

// ---- Export Plate PNG (1280x800) & Edge ML Telemetry JSON ----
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

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · EDGE ML", 22, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("hero-eyebrow")?.textContent || "", 22, 36);

  g.fillStyle = PAL.ink;
  g.font = '600 28px "IBM Plex Sans Condensed", sans-serif';
  g.fillText($("hero-metric")?.textContent || "", 22, 50);

  g.fillStyle = PAL.signal;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.textAlign = "right";
  g.fillText($("hero-stamp")?.textContent || "", w - 22, 18);

  g.fillStyle = PAL.secondary;
  const kpiSummary = [0, 1, 2, 3].map((i) => `${$(`kpi${i}-k`)?.textContent || ""} ${$(`kpi${i}-v`)?.textContent || ""}`).join("  ·  ");
  g.fillText(kpiSummary, w - 22, 38);

  g.fillStyle = PAL.muted;
  g.fillText(`SLAB ${$("hw-slab")?.textContent || ""} · ${$("hw-wasm")?.textContent || ""} · HASH ${$("hw-hash")?.textContent || ""}`, w - 22, 56);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = clamp(gU32()[G.MODE], 0, 3);
  if (mode === 0) drawQuantStage(g, w, sh, buildQuantState(false));
  else if (mode === 1) drawAttnStage(g, w, sh, buildAttnState(false));
  else if (mode === 2) drawMelVadStage(g, w, sh, buildMelState(false));
  else drawLoraCalibStage(g, w, sh, buildLoraState(false));
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `edge-ml-stage-0${mode + 1}.png`);
}

async function copyTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic EDGE ML",
    exportedAt: new Date().toISOString(),
    telemetry: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Edge ML telemetry JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "edge-ml-telemetry.json");
  return "Clipboard unavailable — downloaded Edge ML telemetry JSON.";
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
    setText("export-note", "Exports reflect the active inference mode, parameter state, and deterministic slab hash.");
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 Edge ML plate PNG.");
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

  // Mode 0: Q8/Q4 Quant
  for (const b of all("[data-quant-scheme]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      wasm.set_quant_scheme(Number(b.dataset.quantScheme));
      syncUi();
      render();
    });
  }
  $("q-err-zoom")?.addEventListener("input", (e) => {
    errZoom = clamp(Number(e.target.value), 0.5, 4.0);
    syncUi();
    render();
  });

  // Mode 1: GQA / RoPE KV
  $("a-temp")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_attn_temp(clamp(Number(e.target.value), 0.10, 2.00));
    syncUi();
    render();
  });
  $("a-topp")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_attn_topp(clamp(Number(e.target.value), 0.10, 1.00));
    syncUi();
    render();
  });
  $("a-kv-win")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_kv_window(clamp(Math.round(Number(e.target.value)), 4, 16));
    syncUi();
    render();
  });

  // Mode 2: Mel / VAD
  $("v-thresh")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_vad_thresh(clamp(Math.round(Number(e.target.value)), -48, -12));
    syncUi();
    render();
  });
  $("v-contrast")?.addEventListener("input", (e) => {
    melContrast = clamp(Number(e.target.value), 0.60, 1.80);
    syncUi();
    render();
  });

  // Mode 3: LoRA & ECE
  for (const b of all("[data-lora-rank]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      wasm.set_lora_rank(Number(b.dataset.loraRank));
      syncUi();
      render();
    });
  }
  $("l-calib-t")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_calib_temp(clamp(Number(e.target.value), 0.50, 3.50));
    syncUi();
    render();
  });
  for (const b of all("[data-prec-floor]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      wasm.set_param(8, Number(b.dataset.precFloor));
      syncUi();
      render();
    });
  }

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

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  if (typeof ResizeObserver !== "undefined" && $("stage")) {
    new ResizeObserver(() => render()).observe($("stage"));
  }
  bindScopeGestures();
}

// ---- Synchronous Global Bridges (Safe Before Async WASM Fetch) ----
const wrapExport = (fn) => (...args) => {
  if (!wasm) return 0;
  const r = fn(...args);
  syncUi();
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
  init_studio: wrapExport((seed) => wasm.init_studio(Number(seed || 8100))),
  step_studio: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.02)),
  step: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.02)),
  step_once: (dt) => stepOnce(dt),
  set_run: wrapExport((r) => wasm.set_run(Number(r))),
  set_quant_scheme: wrapExport((s) => wasm.set_quant_scheme(Number(s))),
  set_attn_temp: wrapExport((t) => wasm.set_attn_temp(Number(t))),
  set_attn_topp: wrapExport((p) => wasm.set_attn_topp(Number(p))),
  set_kv_window: wrapExport((w) => wasm.set_kv_window(Number(w))),
  set_vad_thresh: wrapExport((db) => wasm.set_vad_thresh(Number(db))),
  set_lora_rank: wrapExport((r) => wasm.set_lora_rank(Number(r))),
  set_calib_temp: wrapExport((t) => wasm.set_calib_temp(Number(t))),
  set_param: (pid, val) => setParam(pid, val),
  setParam: (pid, val) => setParam(pid, val),
  mcp_exec: wrapExport((op, arg, val) => wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0))),
  get_mode: () => (wasm && memory ? gU32()[G.MODE] : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_sqnr_db: () => (wasm ? wasm.get_sqnr_db() : 0),
  get_entropy: () => (wasm ? wasm.get_entropy() : 0),
  get_vad_state: () => (wasm ? wasm.get_vad_state() : 0),
  get_ece_cal: () => (wasm ? wasm.get_ece_cal() : 0),
  get_slab_kib: () => (wasm ? wasm.get_slab_kib() : 0),
  get_base_ptr: () => basePtr,
  get_snap_ptr: () => snapPtr,
  get_quant_ptr: () => quantPtr,
  get_attn_ptr: () => attnPtr,
  get_mel_ptr: () => melPtr,
  get_lora_ptr: () => loraPtr,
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
  mcpTools: () => ({ app: "web_edge_ml", tools: TOOLS.map((t) => t.name) }),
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
    fetch("./edge_ml.wasm").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching edge_ml.wasm`);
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
