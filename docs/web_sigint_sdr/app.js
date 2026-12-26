// SPDX-License-Identifier: MIT
// SIGINT / SDR · Baseband Spectrum, Demod, Transponder & Link Bench (Zero-Import Blood WASM #70)

import {
  parseIqFile,
  downloadBlob,
  createRfAudioCue,
} from "../components/rf/iq_io.js";
import {
  PAL,
  drawSpectrumStage,
  drawBasebandIqWidget,
  drawDemodStage,
  drawTransponderStage,
  drawLinkStage,
} from "../components/rf/rf_scopes.js";
import { loadControls } from "../components/light/controls.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signed = (v, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
const minus = (v, digits = 1) => (v < 0 ? `−${Math.abs(v).toFixed(digits)}` : v.toFixed(digits));

const MODES = ["sdr_iq", "rf_demod", "adsb_ais", "rf_channel"];
const SCHEMES = ["BPSK", "QPSK", "16-QAM", "CPFSK"];
const CORRIDORS = ["PACIFIC", "ATLANTIC", "THAMES", "TOKYO"];
const ERR_MODES = ["CLEAN", "1-BIT", "2-BIT"];
const BAND_FREQS = [144, 2400, 10000, 28000];

const OFF = {
  IQ_RE: 1024, IQ_IM: 1280, IQ_PSD: 1536, IQ_WF: 2048,
  DM_RX_I: 4608, DM_RX_Q: 5120, DM_LK_I: 5632, DM_LK_Q: 6144, DM_ERR: 6656, DM_PH: 7168,
  AA_EVEN: 8192, AA_ODD: 8208, AA_CORR: 8224, AA_FIX: 8240, AA_AVR: 8256, AA_AIS1: 8320, AA_AIS2: 8416,
  CH_FRES: 9216, CH_ENV: 9472, CH_FSPL: 9728, CH_2RAY: 9984,
  IQ_SNAP: 12288, DM_SNAP: 13312, AA_SNAP: 14336, CH_SNAP: 15360,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  IQ_NCO_HZ: 16, IQ_CORR: 17, IQ_AGC_TGT: 18, IQ_DC_BLK: 19, IQ_GAIN_IMB: 20, IQ_PH_IMB: 21,
  IQ_IRR_DB: 22, IQ_PEAK_HZ: 23, IQ_PEAK_DB: 24, IQ_FLOOR_DB: 25, IQ_SNR_DB: 26,
  IQ_AGC_GAIN: 27, IQ_RMS_OUT: 28, IQ_WF_HEAD: 29, IQ_PHASE: 30, IQ_SNAP_LEN: 31,
  DM_SCHEME: 40, DM_CFO: 41, DM_PH_DEG: 42, DM_SNR_DB: 43, DM_COSTAS: 44, DM_BW: 45,
  DM_EVM_PCT: 46, DM_EVM_DB: 47, DM_BER: 48, DM_BIT_ERRS: 49, DM_TOT_BITS: 50,
  DM_LOCKED: 51, DM_RES_PH: 52, DM_EST_CFO: 53, DM_SNAP_LEN: 54,
  AA_SCENARIO: 64, AA_ERR_MODE: 65, AA_ERR_BIT: 66, AA_REDACT: 67, AA_ODD_NEW: 68,
  AA_SYN_RAW: 69, AA_REPAIRED: 70, AA_REP_BIT: 71, AA_CRC_OK: 72, AA_ICAO: 73,
  AA_ALT_FT: 74, AA_LAT: 75, AA_LON: 76, AA_CPR_OK: 77, AA_AIS_MMSI: 78, AA_AIS_IMO: 79,
  AA_AIS_LEN: 80, AA_AIS_BEAM: 81, AA_AIS_DRFT: 82, AA_AIS_OK: 83,
  AA_AIS1_LEN: 84, AA_AIS2_LEN: 85, AA_SNAP_LEN: 86,
  CH_FREQ_MHZ: 96, CH_DIST_KM: 97, CH_RAIN: 98, CH_K_FACT: 99, CH_OBS_M: 100, CH_BW_MHZ: 101,
  CH_FSPL_DB: 102, CH_2RAY_DB: 103, CH_RAIN_DB: 104, CH_FRES_R1: 105, CH_FRES_60: 106,
  CH_CLR_OK: 107, CH_RX_DBM: 108, CH_SNR_DB: 109, CH_MARGIN: 110, CH_CAP_MBPS: 111,
  CH_ENV_MEAN: 112, CH_ENV_VAR: 113, CH_CLOSED: 114, CH_SNAP_LEN: 115,
};

const PARAM_IDS = {
  iq_nco_hz: 0, iq_corr: 1, iq_agc_tgt: 2, iq_dc_blk: 3, iq_gain_imb: 4, iq_ph_imb: 5,
  dm_scheme: 10, dm_cfo: 11, dm_ph_deg: 12, dm_snr_db: 13, dm_costas: 14, dm_bw: 15,
  aa_scenario: 20, aa_err_mode: 21, aa_err_bit: 22, aa_redact: 23,
  ch_freq_mhz: 30, ch_dist_km: 31, ch_rain: 32, ch_k_fact: 33, ch_obs_m: 34, ch_bw_mhz: 35,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Wave DB SIGINT/SDR studio snapshot across all 4 RF domains.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (sdr_iq|rf_demod|adsb_ais|rf_channel or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "iq_action", description: "I/Q action (1=toggle_iq_corr, 2=toggle_dc_blk, 3=step_wf, 4=toggle_imb, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "demod_action", description: "Demod action (1=set_scheme, 2=toggle_costas, 3=cfo_stress, 4=clean, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "adsb_action", description: "ADS-B/AIS action (1=set_err_mode, 2=toggle_redact, 3=cycle_corridor, 4=toggle_recency, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "channel_action", description: "RF Channel action (1=band_preset, 2=toggle_storm, 3=toggle_fading, 4=toggle_obstruction, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance RF clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset bench to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const DIAL_MODES = [
  { title: "VFO NCO Offset", min: -12, max: 12, step: 0.25, origin: 0, page: 4, unit: "kHz", reading: (v) => signed(v, 2), format: (v) => `${signed(v, 2)} kHz` },
  { title: "Carrier SNR", min: 0, max: 30, step: 0.5, origin: 20, page: 4, unit: "dB", reading: (v) => v.toFixed(1), format: (v) => `${v.toFixed(1)} dB` },
  { title: "Corrupt Bit Index", min: 0, max: 111, step: 1, origin: 47, page: 8, unit: "bit", reading: (v) => String(Math.round(v)), format: (v) => `bit #${Math.round(v)}` },
  { title: "Path Distance", min: 2, max: 60, step: 0.5, origin: 12, page: 4, unit: "km", reading: (v) => v.toFixed(1), format: (v) => `${v.toFixed(1)} km` },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Nominal Baseband" },
    { value: "1", label: "Heavy I/Q Mirror" },
    { value: "2", label: "IQ Corrected" },
  ],
  [
    { value: "0", label: "QPSK Nominal" },
    { value: "1", label: "16-QAM High-Order" },
    { value: "2", label: "CFO Stress" },
    { value: "3", label: "BPSK Clean" },
  ],
  [
    { value: "0", label: "Pacific Corridor" },
    { value: "1", label: "Atlantic Corridor" },
    { value: "2", label: "Thames Corridor" },
    { value: "3", label: "Tokyo Corridor" },
  ],
  [
    { value: "0", label: "VHF 144 MHz" },
    { value: "1", label: "S-Band 2.4 GHz" },
    { value: "2", label: "X-Band 10 GHz" },
    { value: "3", label: "Ka-Band 28 GHz" },
  ],
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  damped: (v) => (t) => t,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

const audioCue = createRfAudioCue();

let wasm = null;
let memory = null;
let basePtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let controlsReady = false;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let dialConfiguredMode = -1;
let presetConfiguredMode = -1;
let syncingDial = false;

let radarAngle = 0.72;
let selectedTarget = "adsb";
let hoverBit = -1;
let localIq = null;
let localWf = null;
let localWfHead = 0;
let localWfAcc = 0;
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
  dragging: null,
  pid: null,
  startX: 0,
  startY: 0,
  startCfo: 0,
  startPh: 0,
  lastTick: -999,
};

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function hex24(v) { return ((v >>> 0) & 0xffffff).toString(16).toUpperCase().padStart(6, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gF32At(off, n) { return new Float32Array(memory.buffer, basePtr + off, n); }
function gU8At(off, n) { return new Uint8Array(memory.buffer, basePtr + off, n); }
function utf8(off, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, basePtr + off, len));
}
function safeJson(off, len) {
  const raw = utf8(off, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}
function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

// ---- WASM State Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      studio: "web_sigint_sdr",
      milestone: 70,
      mode: currentMode,
      modeName: MODES[currentMode] || "sdr_iq",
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
    studio: "web_sigint_sdr",
    studio_id: 70,
    milestone: 70,
    mode,
    modeName: MODES[mode] || "sdr_iq",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    sound: audioCue.enabled,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    wasm_bytes: wasmBytes,
    mcpCommands: u[G.MCP_CMDS],
    mcpCode: u[G.MCP_CODE],
    localIq: localIq ? { name: localIq.name, format: localIq.format, sampleCount: localIq.sampleCount } : null,
    sdr_iq: safeJson(OFF.IQ_SNAP, u[G.IQ_SNAP_LEN]),
    rf_demod: safeJson(OFF.DM_SNAP, u[G.DM_SNAP_LEN]),
    adsb_ais: safeJson(OFF.AA_SNAP, u[G.AA_SNAP_LEN]),
    rf_channel: safeJson(OFF.CH_SNAP, u[G.CH_SNAP_LEN]),
  };
}

// ---- Local IQ Waterfall Synthesis ----
function buildLocalIqWaterfall(iq) {
  const wf = new Uint8Array(32 * 64);
  for (let r = 0; r < 32; r++) {
    const fade = 1 - r * 0.01;
    for (let b = 0; b < 64; b++) {
      const n = clamp(((iq.psdDb[b] + 100) / 100) * fade, 0, 1);
      wf[r * 64 + b] = Math.round(n * 255);
    }
  }
  localWf = wf;
  localWfHead = 0;
  localWfAcc = 0;
}

function stepLocalIqWaterfall(dt) {
  if (!localIq || !localWf || !wasm) return;
  localWfAcc += dt;
  if (localWfAcc < 0.08) return;
  localWfAcc = 0;
  localWfHead = (localWfHead + 1) & 31;
  const shift = Math.round((gF32()[G.IQ_NCO_HZ] / 48000) * 64);
  const t = gF32()[G.TIME];
  for (let b = 0; b < 64; b++) {
    const src = ((b - shift) % 64 + 64) & 63;
    const ripple = Math.sin(t * 3.1 + b * 0.7) * 1.4;
    const n = clamp((localIq.psdDb[src] + ripple + 100) / 100, 0, 1);
    localWf[localWfHead * 64 + b] = Math.round(n * 255);
  }
}

// ---- Notice & Focus / Inspector Helpers ----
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

function setInspector(open) {
  const aside = $("inspector");
  if (aside) aside.hidden = !open;
  $("toggle")?.setAttribute("aria-pressed", String(open));
  render(0.016);
}

// ---- Primary <bm-light-dial> Sync ----
function getDialValueForMode(mode) {
  if (!wasm) return DIAL_MODES[mode].origin;
  const u = gU32();
  const f = gF32();
  if (mode === 0) return clamp(f[G.IQ_NCO_HZ] / 1000, -12, 12);
  if (mode === 1) return clamp(f[G.DM_SNR_DB], 0, 30);
  if (mode === 2) return clamp(u[G.AA_ERR_BIT], 0, 111);
  return clamp(f[G.CH_DIST_KM], 2, 60);
}

function configureDialForMode(mode) {
  const cfg = DIAL_MODES[mode] || DIAL_MODES[0];
  const titleEl = $("dial-title");
  if (titleEl) titleEl.textContent = cfg.title;
  const dial = $("primary-dial");
  if (!dial) return;
  const val = clamp(getDialValueForMode(mode), cfg.min, cfg.max);
  syncingDial = true;
  try {
    dial.configure({
      min: cfg.min,
      max: cfg.max,
      step: cfg.step,
      origin: cfg.origin,
      value: val,
      page: cfg.page,
      format: cfg.format,
      label: cfg.title,
    });
    dial.reading = cfg.reading;
    dial.unit = cfg.unit;
    dialConfiguredMode = mode;
  } catch {}
  syncingDial = false;
  updateDialButtons();
}

function syncDialValue() {
  if (dialConfiguredMode !== currentMode) {
    configureDialForMode(currentMode);
    return;
  }
  const dial = $("primary-dial");
  if (!dial) return;
  const cfg = DIAL_MODES[currentMode];
  const val = clamp(getDialValueForMode(currentMode), cfg.min, cfg.max);
  if (Math.abs(dial.value - val) > 1e-4) {
    syncingDial = true;
    dial.value = val;
    syncingDial = false;
  }
  updateDialButtons();
}

function updateDialButtons() {
  const dial = $("primary-dial");
  if (!dial) return;
  const cfg = DIAL_MODES[currentMode];
  const down = $("dial-down");
  const up = $("dial-up");
  if (down) down.disabled = dial.value <= cfg.min + 1e-6;
  if (up) up.disabled = dial.value >= cfg.max - 1e-6;
}

function applyDialValue(v) {
  const cfg = DIAL_MODES[currentMode];
  const val = clamp(Number(v), cfg.min, cfg.max);
  if (wasm) {
    if (currentMode === 0) wasm.set_param(PARAM_IDS.iq_nco_hz, val * 1000);
    else if (currentMode === 1) wasm.set_param(PARAM_IDS.dm_snr_db, val);
    else if (currentMode === 2) wasm.set_param(PARAM_IDS.aa_err_bit, Math.round(val));
    else wasm.set_param(PARAM_IDS.ch_dist_km, val);
  }
  audioCue.click();
  updateDialButtons();
  syncUi();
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
  if (mode === 0) {
    const loc = document.createElement("option");
    loc.value = "local";
    loc.textContent = localIq ? `IQ: ${localIq.name.slice(0, 14)}` : "Local IQ File";
    loc.hidden = !localIq;
    sel.appendChild(loc);
  }
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  if (mode === 0) {
    if (val === "local") return;
    localIq = null;
    localWf = null;
    if (val === "0") {
      wasm.iq_action(5, 0);
    } else if (val === "1") {
      wasm.set_param(PARAM_IDS.iq_corr, 0);
      wasm.set_param(PARAM_IDS.iq_gain_imb, 1.38);
      wasm.set_param(PARAM_IDS.iq_ph_imb, 0.36);
    } else if (val === "2") {
      wasm.set_param(PARAM_IDS.iq_corr, 1);
      wasm.set_param(PARAM_IDS.iq_dc_blk, 1);
    }
  } else if (mode === 1) {
    if (val === "0") {
      wasm.demod_action(5, 0);
    } else if (val === "1") {
      wasm.demod_action(1, 2);
      wasm.set_param(PARAM_IDS.dm_snr_db, 24);
      wasm.set_param(PARAM_IDS.dm_costas, 1);
    } else if (val === "2") {
      wasm.demod_action(3, 0);
    } else if (val === "3") {
      wasm.demod_action(1, 0);
      wasm.demod_action(4, 0);
    }
  } else if (mode === 2) {
    wasm.set_param(PARAM_IDS.aa_scenario, clamp(parseInt(val, 10) || 0, 0, 3));
  } else if (mode === 3) {
    const idx = clamp(parseInt(val, 10) || 0, 0, BAND_FREQS.length - 1);
    wasm.set_param(PARAM_IDS.ch_freq_mhz, BAND_FREQS[idx]);
  }
  audioCue.ping(680 + mode * 110, 0.035);
  syncUi();
  render(0.016);
}

// ---- DOM & Telemetry Sync ----
function setRangeFill(input, text) {
  if (!input) return;
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  input.style.setProperty("--at", `${pct}%`);
  const out = document.querySelector(`output[for="${input.id}"]`);
  if (out) out.textContent = text;
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setReadout(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setFooterCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `rf-v${tone ? ` ${tone}` : ""}`;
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
      tab.classList.toggle("is-active", i === mode);
    }
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);
  syncDialValue();

  // Transport controls
  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }
  const soundBtn = $("sound");
  if (soundBtn) {
    soundBtn.setAttribute("aria-pressed", String(audioCue.enabled));
    setIcon("sound", audioCue.enabled ? "sound" : "silent");
    soundBtn.title = (audioCue.enabled ? "Mute audio cue" : "Enable audio cue") + " (M)";
  }

  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(f[G.TIME]);

  const metaKb = Math.round(wasmBytes / 1024);
  const capEl = $("capture-rate");
  if (capEl) capEl.textContent = `48 kHz · 64-BIN · ${importCount} IMP · ${metaKb} KB`;
  const helpWasm = $("help-wasm");
  if (helpWasm) helpWasm.textContent = `web_sigint_sdr.wasm · ${importCount} IMP · ${metaKb} KB`;

  // Footer live RF activity strip (always live across all 4 domains)
  const irrDb = f[G.IQ_IRR_DB];
  const snrDisplay = localIq ? clamp(localIq.peakDb - localIq.floorDb, 0, 80) : f[G.IQ_SNR_DB];
  const dmLocked = u[G.DM_LOCKED] !== 0;
  const chMargin = f[G.CH_MARGIN];
  const chClosed = u[G.CH_CLOSED] !== 0;
  setFooterCell("f-irr", `${irrDb.toFixed(1)} dB`, u[G.IQ_CORR] ? "ok" : "warn");
  setFooterCell("f-snr", `${signed(snrDisplay, 1)} dB`, "info");
  setFooterCell("f-lock", dmLocked ? "LOCKED" : "OPEN", dmLocked ? "ok" : "fault");
  setFooterCell("f-margin", `${signed(chMargin, 1)} dB`, chClosed ? "ok" : "fault");

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const srcLabel = $("source-label");
  const detail = $("detail");
  const presetSel = $("preset");

  if (mode === 0) {
    const corrOn = u[G.IQ_CORR] !== 0;
    const dcOn = u[G.IQ_DC_BLK] !== 0;
    const gainImb = f[G.IQ_GAIN_IMB];
    const phImb = f[G.IQ_PH_IMB];
    const agcTgt = f[G.IQ_AGC_TGT];
    const peakHz = localIq ? ((localIq.peakBin / 63) * 48000 - 24000) : f[G.IQ_PEAK_HZ];
    const floorDb = localIq ? localIq.floorDb : f[G.IQ_FLOOR_DB];
    const agcGain = f[G.IQ_AGC_GAIN];

    if (eyebrow) eyebrow.textContent = "01 / BASEBAND I/Q · 64-BIN BLACKMAN-HARRIS";
    if (metric) metric.textContent = `${signed(snrDisplay, 1)} dB SNR`;
    if (stamp) {
      if (localIq) { stamp.textContent = `FILE ${localIq.format.toUpperCase()}`; stamp.dataset.tone = "live"; }
      else if (corrOn) { stamp.textContent = "IQ LOCKED"; stamp.dataset.tone = "ok"; }
      else { stamp.textContent = "MIRROR ACTIVE"; stamp.dataset.tone = "warn"; }
    }
    if (srcLabel) {
      srcLabel.textContent = localIq
        ? `Local Capture · ${localIq.name} (${localIq.sampleCount} samples · ${localIq.format.toUpperCase()})`
        : "48 kHz Complex Baseband · Synthetic RF";
    }
    if (detail) {
      detail.textContent = `VFO ${signed(f[G.IQ_NCO_HZ] / 1000, 2)} kHz · IRR ${irrDb.toFixed(1)} dB`;
    }

    if (presetSel) {
      const locOpt = presetSel.querySelector('[value="local"]');
      if (locOpt) {
        locOpt.hidden = !localIq;
        if (localIq) locOpt.textContent = `IQ: ${localIq.name.slice(0, 14)}`;
      }
      if (localIq) presetSel.value = "local";
      else if (corrOn) presetSel.value = "2";
      else if (gainImb >= 1.32) presetSel.value = "1";
      else presetSel.value = "0";
    }

    $("iq-corr")?.setAttribute("aria-pressed", String(corrOn));
    $("iq-dc")?.setAttribute("aria-pressed", String(dcOn));
    $("iq-imb")?.setAttribute("aria-pressed", String(gainImb >= 1.28));

    const sGain = $("iq-gain-imb");
    if (sGain) { sGain.value = String(gainImb); setRangeFill(sGain, `${gainImb.toFixed(2)}×`); }
    const sPh = $("iq-ph-imb");
    if (sPh) { sPh.value = String(phImb); setRangeFill(sPh, `${phImb.toFixed(2)} rad`); }
    const sAgc = $("iq-agc-tgt");
    if (sAgc) { sAgc.value = String(agcTgt); setRangeFill(sAgc, agcTgt.toFixed(2)); }

    setReadout("r0-irr", `${irrDb.toFixed(1)} dB`, corrOn ? "ok" : "warn");
    setReadout("r0-peak", `${signed(peakHz / 1000, 2)} kHz`, "info");
    setReadout("r0-floor", `${minus(floorDb, 1)} dBFS`);
    setReadout("r0-agc", `${signed(agcGain, 1)} dB`);
  } else if (mode === 1) {
    const scheme = u[G.DM_SCHEME];
    const costasOn = u[G.DM_COSTAS] !== 0;
    const evmPct = f[G.DM_EVM_PCT];
    const ber = f[G.DM_BER];
    const cfo = f[G.DM_CFO];
    const bw = f[G.DM_BW];
    const estCfo = f[G.DM_EST_CFO];
    const resPh = f[G.DM_RES_PH];

    if (eyebrow) eyebrow.textContent = `02 / COHERENT DEMOD · ${SCHEMES[scheme] || "QPSK"} COSTAS LOOP`;
    if (metric) metric.textContent = `${evmPct.toFixed(1)}% EVM`;
    if (stamp) {
      if (dmLocked) { stamp.textContent = "COSTAS LOCK"; stamp.dataset.tone = "ok"; }
      else if (costasOn) { stamp.textContent = "ACQUIRING"; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = "LOOP OPEN"; stamp.dataset.tone = "fault"; }
    }
    if (srcLabel) srcLabel.textContent = `${SCHEMES[scheme] || "QPSK"} · 128 Symbols · Drag Constellation for CFO / Phase`;
    if (detail) detail.textContent = `SNR ${f[G.DM_SNR_DB].toFixed(1)} dB · CFO ${signed(cfo * 1000, 1)} mrad`;

    for (const b of all("[data-scheme]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.scheme) === scheme));
    }
    $("dm-costas")?.setAttribute("aria-pressed", String(costasOn));
    $("dm-stress")?.setAttribute("aria-pressed", String(Math.abs(cfo) >= 0.07));

    const sCfo = $("dm-cfo");
    if (sCfo) { sCfo.value = String(cfo); setRangeFill(sCfo, signed(cfo, 3)); }
    const sBw = $("dm-bw");
    if (sBw) { sBw.value = String(bw); setRangeFill(sBw, bw.toFixed(3)); }

    const berText = ber === 0 ? "0.00%" : ber < 0.001 ? ber.toExponential(1) : `${(ber * 100).toFixed(2)}%`;
    setReadout("r1-evm", `${evmPct.toFixed(2)}%`, evmPct < 20 ? "ok" : "warn");
    setReadout("r1-ber", berText, ber === 0 ? "ok" : ber > 0.01 ? "fault" : "warn");
    setReadout("r1-cfo", `${signed(estCfo * 1000, 1)} mrad`, "info");
    setReadout("r1-phase", `${signed(resPh, 3)} rad`, Math.abs(resPh) <= 0.15 ? "ok" : "warn");
  } else if (mode === 2) {
    const scenario = u[G.AA_SCENARIO];
    const errMode = u[G.AA_ERR_MODE];
    const redact = u[G.AA_REDACT] !== 0;
    const crcOk = u[G.AA_CRC_OK] !== 0;
    const repaired = u[G.AA_REPAIRED] !== 0;
    const repBit = u[G.AA_REP_BIT];
    const snap = safeJson(OFF.AA_SNAP, u[G.AA_SNAP_LEN]);

    if (eyebrow) eyebrow.textContent = `03 / MODE-S DF17 & AIS TYPE 5 · ${CORRIDORS[scenario] || "PACIFIC"} SECTOR`;
    if (metric) metric.textContent = !crcOk ? "CRC-24 FAULT" : repaired ? `FIXED BIT #${repBit}` : "CRC-24 OK";
    if (stamp) {
      if (!crcOk) { stamp.textContent = "UNCORRECTABLE"; stamp.dataset.tone = "fault"; }
      else if (repaired) { stamp.textContent = "1-BIT REPAIRED"; stamp.dataset.tone = "live"; }
      else { stamp.textContent = "SYNDROME ZERO"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) {
      srcLabel.textContent = `Target: ${selectedTarget === "ais" ? "AIS Type 5 Vessel" : "ADS-B Mode-S Aircraft"} · Click Bit to Flip`;
    }
    if (detail) detail.textContent = `SYN 0x${hex24(u[G.AA_SYN_RAW])} · ${redact ? "REDACTED" : "CLEAR"}`;
    if (presetSel) presetSel.value = String(scenario);

    for (const b of all("[data-corridor]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.corridor) === scenario));
    }
    for (const b of all("[data-errmode]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.errmode) === errMode));
    }
    $("aa-redact")?.setAttribute("aria-pressed", String(redact));

    const icaoStr = redact ? "[REDACTED]" : String(snap.icao24 || hex24(u[G.AA_ICAO]));
    const latLonStr = redact ? "[REDACTED]" : `${f[G.AA_LAT].toFixed(3)}°, ${f[G.AA_LON].toFixed(3)}°`;
    const mmsiStr = redact ? "[REDACTED]" : String(snap.mmsi || u[G.AA_AIS_MMSI]);

    setReadout("r2-icao", icaoStr, redact ? "warn" : "info");
    setReadout("r2-alt", `${u[G.AA_ALT_FT]} ft`);
    setReadout("r2-latlon", latLonStr, u[G.AA_CPR_OK] ? "ok" : "fault");
    setReadout("r2-mmsi", mmsiStr, redact ? "warn" : "info");
  } else {
    const freqMhz = f[G.CH_FREQ_MHZ];
    const distKm = f[G.CH_DIST_KM];
    const rain = f[G.CH_RAIN];
    const obsM = f[G.CH_OBS_M];
    const bwMhz = f[G.CH_BW_MHZ];
    const clrOk = u[G.CH_CLR_OK] !== 0;
    const freqTxt = freqMhz >= 1000 ? `${(freqMhz / 1000).toFixed(2)} GHz` : `${Math.round(freqMhz)} MHz`;

    if (eyebrow) eyebrow.textContent = `04 / RF PROPAGATION · ${freqTxt} · ${distKm.toFixed(1)} KM PATH`;
    if (metric) metric.textContent = `${signed(chMargin, 1)} dB MARGIN`;
    if (stamp) {
      if (!clrOk) { stamp.textContent = "OBSTRUCTED"; stamp.dataset.tone = "fault"; }
      else if (chClosed) { stamp.textContent = "LINK CLOSED"; stamp.dataset.tone = "ok"; }
      else { stamp.textContent = "MARGIN FAIL"; stamp.dataset.tone = "fault"; }
    }
    if (srcLabel) srcLabel.textContent = `Friis FSPL · Two-Ray · ITU-R P.838 · Drag Fresnel Peak`;
    if (detail) detail.textContent = `RX ${minus(f[G.CH_RX_DBM], 1)} dBm · RAIN ${f[G.CH_RAIN_DB].toFixed(1)} dB`;

    // Highlight nearest band button & preset select
    let activeBand = -1;
    for (let i = 0; i < BAND_FREQS.length; i++) {
      if (Math.abs(freqMhz - BAND_FREQS[i]) <= Math.max(40, BAND_FREQS[i] * 0.08)) {
        activeBand = i;
        break;
      }
    }
    for (const b of all("[data-band]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.band) === activeBand));
    }
    if (presetSel && activeBand >= 0) presetSel.value = String(activeBand);

    $("ch-storm")?.setAttribute("aria-pressed", String(rain >= 40));
    $("ch-obs-toggle")?.setAttribute("aria-pressed", String(!clrOk));

    const sRain = $("ch-rain");
    if (sRain) { sRain.value = String(rain); setRangeFill(sRain, `${Math.round(rain)} mm/h`); }
    const sObs = $("ch-obs-m");
    if (sObs) { sObs.value = String(obsM); setRangeFill(sObs, `${Math.round(obsM)} m`); }
    const sBw = $("ch-bw-mhz");
    if (sBw) { sBw.value = String(bwMhz); setRangeFill(sBw, `${Math.round(bwMhz)} MHz`); }

    setReadout("r3-fspl", `${f[G.CH_FSPL_DB].toFixed(1)} dB`);
    setReadout("r3-tworay", `${f[G.CH_2RAY_DB].toFixed(1)} dB`, "info");
    setReadout("r3-fresnel", `${f[G.CH_FRES_60].toFixed(1)} m (${clrOk ? "CLR" : "BRCH"})`, clrOk ? "ok" : "fault");
    setReadout("r3-cap", `${f[G.CH_CAP_MBPS].toFixed(1)} Mbps`, chClosed ? "ok" : "warn");
  }
}

// ---- Stage State Builders ----
function buildSpectrumState(dt) {
  const u = gU32();
  const f = gF32();
  const ncoHz = clamp(f[G.IQ_NCO_HZ], -12000, 12000);
  if (localIq) {
    const shift = Math.round((ncoHz / 48000) * 64);
    const shiftedPsd = new Float32Array(64);
    for (let i = 0; i < 64; i++) {
      shiftedPsd[i] = localIq.psdDb[((i - shift) % 64 + 64) & 63];
    }
    return {
      dt,
      reducedMotion,
      iqCorr: u[G.IQ_CORR] !== 0,
      ncoHz,
      floorDb: localIq.floorDb,
      irrDb: f[G.IQ_IRR_DB],
      snrDb: clamp(localIq.peakDb - localIq.floorDb, 0, 80),
      gainImb: f[G.IQ_GAIN_IMB],
      phImb: f[G.IQ_PH_IMB],
      captureName: localIq.name,
      psdDb: shiftedPsd,
      wfRows: localWf,
      wfHead: localWfHead,
      iqRe: localIq.i,
      iqIm: localIq.q,
      draggingVfo: pointer.dragging === "vfo",
      hover: pointer,
    };
  }
  return {
    dt,
    reducedMotion,
    iqCorr: u[G.IQ_CORR] !== 0,
    ncoHz,
    floorDb: f[G.IQ_FLOOR_DB],
    irrDb: f[G.IQ_IRR_DB],
    snrDb: f[G.IQ_SNR_DB],
    gainImb: f[G.IQ_GAIN_IMB],
    phImb: f[G.IQ_PH_IMB],
    psdDb: gF32At(OFF.IQ_PSD, 64),
    wfRows: gU8At(OFF.IQ_WF, 2048),
    wfHead: u[G.IQ_WF_HEAD],
    iqRe: gF32At(OFF.IQ_RE, 64),
    iqIm: gF32At(OFF.IQ_IM, 64),
    draggingVfo: pointer.dragging === "vfo",
    hover: pointer,
  };
}

function buildDemodState() {
  const u = gU32();
  const f = gF32();
  return {
    scheme: u[G.DM_SCHEME],
    locked: u[G.DM_LOCKED] !== 0,
    costasOn: u[G.DM_COSTAS] !== 0,
    evmPct: f[G.DM_EVM_PCT],
    ber: f[G.DM_BER],
    snrDb: f[G.DM_SNR_DB],
    cfo: f[G.DM_CFO],
    estCfo: f[G.DM_EST_CFO],
    resPh: f[G.DM_RES_PH],
    rxI: gF32At(OFF.DM_RX_I, 128),
    rxQ: gF32At(OFF.DM_RX_Q, 128),
    lkI: gF32At(OFF.DM_LK_I, 128),
    lkQ: gF32At(OFF.DM_LK_Q, 128),
    phTrace: gF32At(OFF.DM_PH, 128),
    errTrace: gF32At(OFF.DM_ERR, 128),
    hover: pointer,
  };
}

function buildTransponderState() {
  const u = gU32();
  const f = gF32();
  const scenario = u[G.AA_SCENARIO];
  const snap = safeJson(OFF.AA_SNAP, u[G.AA_SNAP_LEN]);
  return {
    scenario,
    corridor: CORRIDORS[scenario] || "PACIFIC",
    radarAngle,
    time: f[G.TIME],
    crcOk: u[G.AA_CRC_OK] !== 0,
    repaired: u[G.AA_REPAIRED] !== 0,
    cprOk: u[G.AA_CPR_OK] !== 0,
    redact: u[G.AA_REDACT] !== 0,
    errMode: u[G.AA_ERR_MODE],
    errBit: u[G.AA_ERR_BIT],
    repBit: u[G.AA_REP_BIT],
    synRaw: u[G.AA_SYN_RAW],
    altFt: u[G.AA_ALT_FT],
    lat: f[G.AA_LAT],
    lon: f[G.AA_LON],
    icao: snap.icao24 || hex24(u[G.AA_ICAO]),
    callsign: snap.callsign || `FLX${100 + scenario * 117}`,
    mmsi: snap.mmsi || String(u[G.AA_AIS_MMSI]),
    imo: snap.imo || String(u[G.AA_AIS_IMO]),
    aisLen: u[G.AA_AIS_LEN],
    aisBeam: u[G.AA_AIS_BEAM],
    aisDraft: f[G.AA_AIS_DRFT],
    vessel: snap.vessel || `MV ${CORRIDORS[scenario] || "PACIFIC"} STAR`,
    selectedTarget,
    cleanBytes: gU8At(OFF.AA_EVEN, 14),
    corrBytes: gU8At(OFF.AA_CORR, 14),
    fixBytes: gU8At(OFF.AA_FIX, 14),
    ais1: utf8(OFF.AA_AIS1, u[G.AA_AIS1_LEN]),
    ais2: utf8(OFF.AA_AIS2, u[G.AA_AIS2_LEN]),
    hoverBit,
    hover: pointer,
  };
}

function buildLinkState() {
  const u = gU32();
  const f = gF32();
  return {
    freqMhz: f[G.CH_FREQ_MHZ],
    distKm: f[G.CH_DIST_KM],
    rain: f[G.CH_RAIN],
    kFact: f[G.CH_K_FACT],
    earthK: 4 / 3,
    fresR1: f[G.CH_FRES_R1],
    fres60: f[G.CH_FRES_60],
    obsM: f[G.CH_OBS_M],
    obsMode: "clearance",
    clrOk: u[G.CH_CLR_OK] !== 0,
    fsplDb: f[G.CH_FSPL_DB],
    twoRayDb: f[G.CH_2RAY_DB],
    rainDb: f[G.CH_RAIN_DB],
    rxDbm: f[G.CH_RX_DBM],
    marginDb: f[G.CH_MARGIN],
    capMbps: f[G.CH_CAP_MBPS],
    closed: u[G.CH_CLOSED] !== 0,
    fresCurve: gF32At(OFF.CH_FRES, 64),
    fsplCurve: gF32At(OFF.CH_FSPL, 64),
    twoRayCurve: gF32At(OFF.CH_2RAY, 64),
    envCurve: gF32At(OFF.CH_ENV, 64),
    draggingObs: pointer.dragging === "obs",
    hover: pointer,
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

  if (mode === 0) {
    const specState = buildSpectrumState(dt);
    lastHit = drawSpectrumStage(scoped.ctx, scoped.w, scoped.h, specState);
    const bb = sizeCanvas($("baseband-iq"));
    if (bb) drawBasebandIqWidget(bb.ctx, bb.w, bb.h, specState);
  } else if (mode === 1) lastHit = drawDemodStage(scoped.ctx, scoped.w, scoped.h, buildDemodState());
  else if (mode === 2) lastHit = drawTransponderStage(scoped.ctx, scoped.w, scoped.h, buildTransponderState());
  else lastHit = drawLinkStage(scoped.ctx, scoped.w, scoped.h, buildLinkState());
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm) {
    const u = gU32();
    const f = gF32();
    const running = !reducedMotion && u[G.RUN] !== 0;
    if (running) {
      wasm.step_studio(dt);
      if (currentMode === 0 && localIq) stepLocalIqWaterfall(dt);
      if (currentMode === 2) {
        const prevA = radarAngle;
        radarAngle = (radarAngle + dt * 1.1) % (Math.PI * 2);
        if (audioCue.enabled) {
          for (const [ang, hz] of [[0.62, 1040], [2.02, 740]]) {
            if ((prevA < ang && radarAngle >= ang) || (prevA > radarAngle && (ang >= prevA || ang <= radarAngle))) {
              audioCue.ping(hz, 0.065);
            }
          }
        }
      }
      if ((++clockFrame % 4) === 0) syncUi();
    }
    if (audioCue.enabled) {
      audioCue.updateReceiver({
        mode: currentMode,
        running,
        ncoHz: f[G.IQ_NCO_HZ],
        peakHz: f[G.IQ_PEAK_HZ],
        snrDb: f[G.IQ_SNR_DB],
        iqCorr: u[G.IQ_CORR] !== 0,
        locked: u[G.DM_LOCKED] !== 0,
        cfo: f[G.DM_CFO],
        evmPct: f[G.DM_EVM_PCT],
        rain: f[G.CH_RAIN],
        clrOk: u[G.CH_CLR_OK] !== 0,
        marginDb: f[G.CH_MARGIN],
      });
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
  const dial = $("primary-dial");
  if (dial && reducedMotion) {
    dial.setAttribute("quiet", "");
    $("quiet")?.setAttribute("aria-pressed", "true");
  }
  if (reducedMotion && wasm) wasm.set_run(0);
  syncUi();
  return reducedMotion;
}

function resolveParamId(k) {
  if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
  const key = String(k || "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(PARAM_IDS, key) ? PARAM_IDS[key] : -1;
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
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  configureDialForMode(out);
  syncUi();
  render(0.016);
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const stepDt = Number(dt) || 0.02;
  const h = wasm.step_studio(stepDt);
  if (currentMode === 0 && localIq) stepLocalIqWaterfall(stepDt);
  if (currentMode === 2) radarAngle = (radarAngle + stepDt * 1.1) % (Math.PI * 2);
  syncUi();
  render(0.016);
  return h;
}

function runAction(domain, act, arg) {
  if (!wasm) return null;
  if (domain === "sdr_iq") wasm.iq_action(act, arg || 0);
  else if (domain === "rf_demod") wasm.demod_action(act, arg || 0);
  else if (domain === "adsb_ais") wasm.adsb_action(act, arg || 0);
  else if (domain === "rf_channel") wasm.channel_action(act, arg || 0);
  syncUi();
  render(0.016);
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(7000);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  localIq = null;
  localWf = null;
  selectedTarget = "adsb";
  hoverBit = -1;
  radarAngle = 0.72;
  configureDialForMode(keepMode);
  audioCue.ping(780, 0.05);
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
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req.id === undefined ? null : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_sigint_sdr", version: "3.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
    if (name === "get_state") {
      wasm.mcp_exec(6, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_mode") {
      const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
      wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
      currentMode = wasm.get_mode();
      configureDialForMode(currentMode);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.id);
      const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value));
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
    } else if (name === "iq_action") {
      wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot().sdr_iq) }] };
    } else if (name === "demod_action") {
      wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot().rf_demod) }] };
    } else if (name === "adsb_action") {
      wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot().adsb_ais) }] };
    } else if (name === "channel_action") {
      wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot().rf_channel) }] };
    } else if (name === "step") {
      wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "reset") {
      wasm.mcp_exec(5, 0, 0);
      localIq = null;
      localWf = null;
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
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
  wasm.init_studio(7000);
  basePtr = wasm.get_base_ptr();
  mcpApi.exports = wasm;
  return snapshot();
}

// ---- Interactive Canvas Gestures ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ew = false;
  let ns = false;
  let grab = false;
  let ptrHover = false;
  hoverBit = -1;

  if (currentMode === 0 && lastHit.specRect) {
    if (pointer.dragging === "vfo" || (inRect(x, y, lastHit.specRect) && Math.abs(x - lastHit.vfoXPx) <= 14)) {
      ew = true;
    }
  } else if (currentMode === 1 && lastHit.constRect) {
    grab = inRect(x, y, lastHit.constRect);
  } else if (currentMode === 2) {
    if (Array.isArray(lastHit.bitCells)) {
      const hitCell = lastHit.bitCells.find((c) => inRect(x, y, c));
      if (hitCell) { hoverBit = hitCell.bit; ptrHover = true; }
    }
    if (!ptrHover && Array.isArray(lastHit.targets)) {
      ptrHover = lastHit.targets.some((t) => Math.hypot(x - t.x, y - t.y) <= t.r + 4);
    }
  } else if (currentMode === 3 && lastHit.fresnelRect) {
    const h = lastHit.obsHandle;
    if (pointer.dragging === "obs" || (h && Math.hypot(x - h.x, y - h.y) <= h.r + 8)) {
      ns = true;
    }
  }

  sc.classList.toggle("is-ew", ew);
  sc.classList.toggle("is-ns", ns);
  sc.classList.toggle("is-grab", grab && pointer.dragging !== "const");
  sc.classList.toggle("is-grabbing", pointer.dragging === "const");
  sc.classList.toggle("is-pointer", ptrHover);
}

function applyVfoFromX(x) {
  if (!wasm || !lastHit?.specRect) return;
  const r = lastHit.specRect;
  const u = clamp((x - r.x) / r.w, 0, 1);
  const hz = clamp(Math.round(((u * 48000) - 24000) / 250) * 250, -12000, 12000);
  if (Math.abs(hz - gF32()[G.IQ_NCO_HZ]) >= 1) {
    wasm.set_param(PARAM_IDS.iq_nco_hz, hz);
    const bucket = Math.round(hz / 1000);
    if (bucket !== pointer.lastTick) {
      pointer.lastTick = bucket;
      audioCue.ping(540 + ((hz + 12000) / 24000) * 520, 0.025);
    }
    syncUi();
  }
}

function applyObsFromY(y) {
  if (!wasm || !lastHit?.fresnelRect) return;
  const r = lastHit.fresnelRect;
  const losY = r.y + r.h * 0.34;
  const botY = r.y + r.h - 14;
  const frac = clamp((y - losY) / Math.max(16, botY - losY), 0, 1);
  const obsM = clamp(Math.round(frac * 80), 0, 80);
  if (Math.abs(obsM - gF32()[G.CH_OBS_M]) >= 0.5) {
    wasm.set_param(PARAM_IDS.ch_obs_m, obsM);
    const bucket = Math.round(obsM / 5);
    if (bucket !== pointer.lastTick) {
      pointer.lastTick = bucket;
      audioCue.click();
    }
    syncUi();
  }
}

function bindScopeGestures() {
  const sc = $("scope");
  if (!sc) return;

  sc.addEventListener("pointerdown", (e) => {
    if (!ready || !e.isPrimary || e.button !== 0) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    pointer.lastTick = -999;
    wakeClean();

    if (currentMode === 0 && ((lastHit?.specRect && inRect(x, y, lastHit.specRect)) || (lastHit?.wfRect && inRect(x, y, lastHit.wfRect)))) {
      pointer.dragging = "vfo";
      pointer.pid = e.pointerId;
      sc.setPointerCapture(e.pointerId);
      applyVfoFromX(x);
      updateScopeCursor(x, y);
      render(0.016);
    } else if (currentMode === 1 && lastHit?.constRect && inRect(x, y, lastHit.constRect)) {
      pointer.dragging = "const";
      pointer.pid = e.pointerId;
      pointer.startX = x;
      pointer.startY = y;
      pointer.startCfo = gF32()[G.DM_CFO];
      pointer.startPh = gF32()[G.DM_PH_DEG];
      sc.setPointerCapture(e.pointerId);
      updateScopeCursor(x, y);
    } else if (currentMode === 2 && lastHit) {
      if (Array.isArray(lastHit.bitCells)) {
        const hitCell = lastHit.bitCells.find((c) => inRect(x, y, c));
        if (hitCell && wasm) {
          const u = gU32();
          const sameBit = u[G.AA_ERR_MODE] === 1 && u[G.AA_ERR_BIT] === hitCell.bit;
          wasm.set_param(PARAM_IDS.aa_err_bit, hitCell.bit);
          wasm.adsb_action(1, sameBit ? 0 : 1);
          audioCue.ping(sameBit ? 520 : 940, 0.04);
          syncUi();
          render(0.016);
          return;
        }
      }
      if (Array.isArray(lastHit.targets)) {
        const hitTarget = lastHit.targets.find((t) => Math.hypot(x - t.x, y - t.y) <= t.r + 6);
        if (hitTarget) {
          selectedTarget = hitTarget.id;
          audioCue.ping(hitTarget.id === "adsb" ? 880 : 660, 0.04);
          syncUi();
          render(0.016);
        }
      }
    } else if (currentMode === 3 && lastHit?.fresnelRect && inRect(x, y, lastHit.fresnelRect)) {
      pointer.dragging = "obs";
      pointer.pid = e.pointerId;
      sc.setPointerCapture(e.pointerId);
      applyObsFromY(y);
      updateScopeCursor(x, y);
      render(0.016);
    }
  });

  sc.addEventListener("pointermove", (e) => {
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    wakeClean();

    if (pointer.dragging === "vfo") {
      applyVfoFromX(x);
      render(0.016);
    } else if (pointer.dragging === "const" && wasm && lastHit?.constRect) {
      const r = lastHit.constRect;
      const dx = (x - pointer.startX) / Math.max(60, r.w * 0.5);
      const dy = (pointer.startY - y) / Math.max(60, r.h * 0.5);
      const nextCfo = clamp(Math.round((pointer.startCfo + dx * 0.12) / 0.005) * 0.005, -0.12, 0.12);
      const nextPh = clamp(Math.round(pointer.startPh + dy * 45), -45, 45);
      wasm.set_param(PARAM_IDS.dm_cfo, nextCfo);
      wasm.set_param(PARAM_IDS.dm_ph_deg, nextPh);
      syncUi();
      render(0.016);
    } else if (pointer.dragging === "obs") {
      applyObsFromY(y);
      render(0.016);
    }
    updateScopeCursor(x, y);
  });

  const endDrag = (e) => {
    if (pointer.pid !== null && e.pointerId === pointer.pid) {
      pointer.dragging = null;
      pointer.pid = null;
      updateScopeCursor(pointer.x, pointer.y);
      render(0.016);
    }
  };
  sc.addEventListener("pointerup", endDrag);
  sc.addEventListener("lostpointercapture", endDrag);
  sc.addEventListener("pointerleave", () => {
    if (!pointer.dragging) {
      pointer.inside = false;
      hoverBit = -1;
      updateScopeCursor(-999, -999);
    }
  });

  sc.addEventListener("dblclick", () => {
    if (!wasm) return;
    if (currentMode === 0) setParam(PARAM_IDS.iq_nco_hz, 0);
    else if (currentMode === 1) {
      wasm.set_param(PARAM_IDS.dm_cfo, 0.04);
      wasm.set_param(PARAM_IDS.dm_ph_deg, 22);
      syncUi();
      render(0.016);
    } else if (currentMode === 3) {
      setParam(PARAM_IDS.ch_obs_m, 14);
    }
  });
}

// ---- Local IQ Capture Loading ----
async function openLocalIqFile(file) {
  if (!file) return;
  try {
    notice(`Parsing ${file.name}…`, 0);
    const parsed = await parseIqFile(file);
    localIq = parsed;
    buildLocalIqWaterfall(parsed);
    if (currentMode !== 0) setMode(0);
    else { syncUi(); render(0.016); }
    audioCue.ping(980, 0.05);
    notice(`Loaded ${parsed.name} · ${parsed.sampleCount.toLocaleString()} IQ samples (${parsed.format.toUpperCase()})`);
  } catch (err) {
    notice(err && err.message ? err.message : "Could not parse SDR I/Q file.");
  }
}

// ---- Export Plate PNG (1280x800) & RF Snapshot JSON ----
async function exportPlatePng() {
  const w = 1280, h = 800, headH = 88;
  const off = document.createElement("canvas");
  off.width = w; off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.stage;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · SIGINT / SDR", 22, 14);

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
  if (mode === 0) drawSpectrumStage(g, w, sh, { ...buildSpectrumState(0.016), hover: null });
  else if (mode === 1) drawDemodStage(g, w, sh, { ...buildDemodState(), hover: null });
  else if (mode === 2) drawTransponderStage(g, w, sh, { ...buildTransponderState(), hover: null, hoverBit: -1 });
  else drawLinkStage(g, w, sh, { ...buildLinkState(), hover: null });
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `sigint-sdr-stage-0${mode + 1}.png`);
}

async function copyRfSnapshotJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic SIGINT / SDR",
    exportedAt: new Date().toISOString(),
    snapshot: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "RF snapshot JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "sigint-sdr-snapshot.json");
  return "Clipboard unavailable — downloaded RF snapshot JSON.";
}

// ---- Bind All Controls, Drag-and-Drop & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => {
      audioCue.click();
      setMode(Number(b.dataset.mode));
    });
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("toggle")?.addEventListener("click", () => setInspector($("inspector").hidden));
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("reset")?.addEventListener("click", resetStudio);

  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));
  $("open")?.addEventListener("click", () => $("file")?.click());
  $("file")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) openLocalIqFile(f);
  });

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active RF stage, live telemetry, and parameters.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 RF plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyRfSnapshotJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Primary <bm-light-dial> + fine buttons + Quiet toggle
  const dial = $("primary-dial");
  dial?.addEventListener("input", () => {
    if (syncingDial) return;
    applyDialValue(dial.value);
  });
  const stepDial = (dir) => {
    const cfg = DIAL_MODES[currentMode];
    if (controlsReady && dial && typeof dial.increment === "function") {
      dial.increment(dir);
    } else if (dial) {
      const next = clamp(getDialValueForMode(currentMode) + dir * cfg.step, cfg.min, cfg.max);
      applyDialValue(next);
    }
  };
  $("dial-down")?.addEventListener("click", () => stepDial(-1));
  $("dial-up")?.addEventListener("click", () => stepDial(1));
  $("dial-reset")?.addEventListener("click", () => {
    const cfg = DIAL_MODES[currentMode];
    if (controlsReady && dial && typeof dial.reset === "function") dial.reset();
    else applyDialValue(cfg.origin);
  });
  $("quiet")?.addEventListener("click", () => {
    if (!dial) return;
    const flat = !dial.hasAttribute("quiet");
    dial.toggleAttribute("quiet", flat);
    $("quiet")?.setAttribute("aria-pressed", String(flat));
  });

  // Mode 0 controls
  $("iq-corr")?.addEventListener("click", () => { audioCue.click(); runAction("sdr_iq", 1, 0); });
  $("iq-dc")?.addEventListener("click", () => { audioCue.click(); runAction("sdr_iq", 2, 0); });
  $("iq-imb")?.addEventListener("click", () => { audioCue.click(); runAction("sdr_iq", 4, 0); });
  $("iq-step")?.addEventListener("click", () => { audioCue.click(); runAction("sdr_iq", 3, 0); });
  $("iq-gain-imb")?.addEventListener("input", (e) => setParam(PARAM_IDS.iq_gain_imb, Number(e.target.value)));
  $("iq-ph-imb")?.addEventListener("input", (e) => setParam(PARAM_IDS.iq_ph_imb, Number(e.target.value)));
  $("iq-agc-tgt")?.addEventListener("input", (e) => setParam(PARAM_IDS.iq_agc_tgt, Number(e.target.value)));

  // Mode 1 controls
  for (const b of all("[data-scheme]")) {
    b.addEventListener("click", () => { audioCue.click(); runAction("rf_demod", 1, Number(b.dataset.scheme)); });
  }
  $("dm-costas")?.addEventListener("click", () => { audioCue.click(); runAction("rf_demod", 2, 0); });
  $("dm-stress")?.addEventListener("click", () => { audioCue.click(); runAction("rf_demod", 3, 0); });
  $("dm-clean")?.addEventListener("click", () => { audioCue.click(); runAction("rf_demod", 4, 0); });
  $("dm-cfo")?.addEventListener("input", (e) => setParam(PARAM_IDS.dm_cfo, Number(e.target.value)));
  $("dm-bw")?.addEventListener("input", (e) => setParam(PARAM_IDS.dm_bw, Number(e.target.value)));

  // Mode 2 controls
  for (const b of all("[data-corridor]")) {
    b.addEventListener("click", () => { audioCue.click(); setParam(PARAM_IDS.aa_scenario, Number(b.dataset.corridor)); });
  }
  for (const b of all("[data-errmode]")) {
    b.addEventListener("click", () => { audioCue.click(); runAction("adsb_ais", 1, Number(b.dataset.errmode)); });
  }
  $("aa-redact")?.addEventListener("click", () => { audioCue.click(); runAction("adsb_ais", 2, 0); });

  // Mode 3 controls
  for (const b of all("[data-band]")) {
    b.addEventListener("click", () => {
      const idx = clamp(Number(b.dataset.band), 0, BAND_FREQS.length - 1);
      audioCue.click();
      setParam(PARAM_IDS.ch_freq_mhz, BAND_FREQS[idx]);
    });
  }
  $("ch-storm")?.addEventListener("click", () => { audioCue.click(); runAction("rf_channel", 2, 0); });
  $("ch-obs-toggle")?.addEventListener("click", () => { audioCue.click(); runAction("rf_channel", 4, 0); });
  $("ch-rain")?.addEventListener("input", (e) => setParam(PARAM_IDS.ch_rain, Number(e.target.value)));
  $("ch-obs-m")?.addEventListener("input", (e) => setParam(PARAM_IDS.ch_obs_m, Number(e.target.value)));
  $("ch-bw-mhz")?.addEventListener("input", (e) => setParam(PARAM_IDS.ch_bw_mhz, Number(e.target.value)));

  // Footer transport
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("sound")?.addEventListener("click", () => {
    audioCue.setEnabled(!audioCue.enabled);
    if (audioCue.enabled) audioCue.ping(880, 0.04);
    syncUi();
  });
  $("step-btn")?.addEventListener("click", () => {
    audioCue.click();
    step(0.05);
  });

  // Drag-and-drop raw SDR I/Q files anywhere on viewport
  document.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) document.body.classList.remove("dragging");
  });
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    const file = e.dataTransfer?.files?.[0];
    if (file) openLocalIqFile(file);
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === ".") { e.preventDefault(); step(0.05); }
    else if (k === "m") { e.preventDefault(); $("sound")?.click(); }
    else if (k === "o") { e.preventDefault(); $("open")?.click(); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "i") { e.preventDefault(); $("toggle")?.click(); }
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
  mcpTools: () => ({ app: "web_sigint_sdr", tools: TOOLS.map((t) => t.name) }),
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

  const [wasmBuf, ctrl] = await Promise.all([
    fetch("web_sigint_sdr.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load web_sigint_sdr.wasm (HTTP ${r.status})`);
      return r.arrayBuffer();
    }),
    loadControls().catch(() => null),
    ui.loadFonts(),
  ]);

  controlsReady = Boolean(ctrl);
  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();
  configureDialForMode(currentMode);

  const dial = $("primary-dial");
  if (dial && (reducedMotion || qs.get("quiet") === "1")) {
    dial.setAttribute("quiet", "");
    $("quiet")?.setAttribute("aria-pressed", "true");
  }

  const narrowMq = window.matchMedia("(max-width: 820px)");
  narrowMq.addEventListener("change", (ev) => {
    if (ev.matches && !qs.has("panel")) setInspector(false);
  });
  setInspector(qs.has("panel") ? qs.get("panel") === "1" : window.innerWidth > 820);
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
