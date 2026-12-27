// SPDX-License-Identifier: MIT
// Spatial Master · Binaural HRTF, FOA & Mastering Console (Zero-Import Blood WASM #54)

import {
  drawHrtfDomeStage,
  drawMasterDynStage,
  drawPitchTimeStage,
  drawGranularCloudStage,
  drawSpatialMeterBay,
} from "../components/audio/spatial_scopes.js";
import { downloadBlob } from "../components/audio/audio_io.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signed = (v, digits = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;

const MODES = ["hrtf", "dyn", "pitch", "granular"];
const H_ERRS = ["OK", "BadSampleRate", "NaNInput", "BadDistance"];
const D_ERRS = ["OK", "InvertedBand", "NaNInput", "BadCeiling"];
const P_ERRS = ["OK", "SemitoneOutOfRange", "NotPow2", "NaNInput"];
const R_ERRS = ["OK", "EmptyBuffer", "VoiceCapExceeded", "NaNInput"];
const WIN_NAMES = ["Hann", "Tukey", "Gaussian", "Triangle"];

const PARAM_IDS = {
  h_az: 0, az: 0, azimuth: 0,
  h_el: 1, el: 1, elevation: 1,
  h_dist: 2, dist: 2, distance: 2,
  h_sr: 3, sr: 3, sample_rate: 3,
  h_yaw: 4, yaw: 4,
  h_nan: 5,
  h_head: 6, head_radius: 6,
  h_ref: 7, ref_dist: 7,
  d_thr: 10, thr: 10, threshold: 10,
  d_ratio: 11, ratio: 11,
  d_knee: 12, knee: 12,
  d_makeup: 13, makeup: 13,
  d_ceil: 14, ceil: 14, ceiling: 14,
  d_width: 15, width: 15,
  d_blo: 16, band_lo: 16,
  d_bhi: 17, band_hi: 17,
  d_nan: 18,
  d_lim: 19, limiter: 19,
  p_freq: 20, freq: 20,
  p_semi: 21, semi: 21, semitones: 21,
  p_n: 22, fft_n: 22,
  p_sr: 23,
  p_win: 24, hann: 24,
  p_harm: 25, harm: 25,
  p_stretch: 26, stretch: 26,
  r_win: 30, win_shape: 30,
  r_dens: 31, density: 31,
  r_size: 32, grain_size: 32,
  r_spread: 33, spread: 33,
  r_cap: 34, voice_cap: 34,
  r_blen: 35, buf_len: 35,
  r_tukey: 36, tukey: 36,
};

const TEL = {
  MODE: 0, FRAME: 1, RUN: 2, TIME: 3,
  H_AZ: 4, H_EL: 5, H_DIST: 6, H_SR: 7, H_YAW: 8, H_NAN: 9, H_HEAD: 10, H_REF: 11,
  H_ITD_MS: 12, H_ITD_SAMP: 13, H_ILD_DB: 14, H_ATT_DB: 15, H_GL: 16, H_GR: 17,
  H_EIN: 18, H_EOUT: 19, H_EERR: 20, H_ERR: 21,
  D_THR: 24, D_RATIO: 25, D_KNEE: 26, D_MAKEUP: 27, D_CEIL: 28, D_WIDTH: 29,
  D_BLO: 30, D_BHI: 31, D_NAN: 32, D_LIM: 33, D_MAXGR: 34, D_PK_IN: 35,
  D_PK_OUT: 36, D_CLAMP: 37, D_CORR: 38, D_ERR: 39,
  P_FREQ: 44, P_SEMI: 45, P_N: 46, P_SR: 47, P_WIN: 48, P_HARM: 49, P_STRETCH: 50,
  P_RATIO: 51, P_FOUT: 52, P_PEAK_BIN: 53, P_FEST: 54, P_PEAK_DB: 55, P_ERR: 56,
  R_WIN: 60, R_DENS: 61, R_SIZE: 62, R_SPREAD: 63, R_CAP: 64, R_BLEN: 65, R_TUKEY: 66,
  R_ACTIVE: 67, R_DROPPED: 68, R_RMS: 69, R_MEAN_PAN: 70, R_SPAWNS: 71, R_ERR: 72,
  MCP_CMDS: 80, MCP_CODE: 81, MCP_OP: 82, CLICKS: 83,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic snapshot across Spatial HRTF, Master Dyn, Pitch & Time, and Granular.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (hrtf|dyn|pitch|granular or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "hrtf_eval", description: "Evaluate Woodworth ITD/ILD and FOA ACN/SN3D rotation energy.", inputSchema: { type: "object", properties: {} } },
  { name: "granular_step", description: "Advance deterministic grain cloud by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "step", description: "Advance studio frame clock by dt seconds.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const PRESETS = [
  { mode: 0, params: { h_az: 35, h_el: 10, h_dist: 2.0, h_yaw: 0, h_sr: 48000, h_nan: 0, h_head: 0.0875 } },
  { mode: 0, params: { h_az: -68, h_el: 28, h_dist: 0.8, h_yaw: 24, h_sr: 96000, h_nan: 0, h_head: 0.0925 } },
  { mode: 1, params: { d_thr: -24, d_ratio: 6.5, d_knee: 8, d_makeup: 6.0, d_ceil: -1.0, d_width: 1.35, d_blo: 110, d_bhi: 4800, d_lim: 1, d_nan: 0 } },
  { mode: 3, params: { r_win: 1, r_dens: 28, r_size: 95, r_spread: 0.90, r_cap: 18, r_blen: 64, r_tukey: 0.45 } },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  edges: "square",
  reduced: false,
  loadFonts: () => Promise.resolve(),
};

let wasm = null;
let memory = null;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let orbitOn = false;
let soundOn = false;
let lastTs = 0;
let lastHit = null;
let noticeTimer = 0;
let domSyncTick = 0;

const scopeCanvas = $("scope");
const scopeCtx = scopeCanvas && scopeCanvas.getContext ? scopeCanvas.getContext("2d") : null;
const meterCanvas = $("meters");
const meterCtx = meterCanvas && meterCanvas.getContext ? meterCanvas.getContext("2d") : null;

let scopeW = 960, scopeH = 560, meterW = 340, meterH = 138, dpr = 1;
const pointer = { x: -999, y: -999, inside: false, drag: null, pid: null };

// ---- Optional Web Audio Binaural Monitor (starts muted) ----
let audioCtx = null;
let audioNodes = null;

function ensureAudio() {
  if (audioCtx || typeof window === "undefined") return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  osc1.type = "triangle";
  osc2.type = "sine";
  osc1.frequency.value = 220;
  osc2.frequency.value = 330;

  const mix = audioCtx.createGain();
  mix.gain.value = 0.0;
  const g1 = audioCtx.createGain();
  const g2 = audioCtx.createGain();
  g1.gain.value = 0.55;
  g2.gain.value = 0.25;

  const delayL = audioCtx.createDelay(0.05);
  const delayR = audioCtx.createDelay(0.05);
  const gainL = audioCtx.createGain();
  const gainR = audioCtx.createGain();
  const merger = audioCtx.createChannelMerger(2);

  osc1.connect(g1).connect(mix);
  osc2.connect(g2).connect(mix);
  mix.connect(delayL).connect(gainL).connect(merger, 0, 0);
  mix.connect(delayR).connect(gainR).connect(merger, 0, 1);
  merger.connect(audioCtx.destination);
  osc1.start();
  osc2.start();
  audioNodes = { osc1, osc2, g2, mix, delayL, delayR, gainL, gainR };
}

function updateAudio(snap) {
  if (!audioCtx || !audioNodes) return;
  const now = audioCtx.currentTime;
  if (!soundOn || !snap.ready) {
    audioNodes.mix.gain.setTargetAtTime(0, now, 0.04);
    return;
  }
  const mode = snap.mode;
  let f1 = 220, f2 = 330, h2 = 0.25, gL = 0.7, gR = 0.7, dL = 0.001, dR = 0.001, lvl = 0.07;
  if (mode === 0) {
    const hr = snap.hrtf;
    f1 = 220 + (hr.el + 90) * 0.5;
    f2 = f1 * 1.5;
    gL = clamp(hr.gainL, 0.05, 1.0);
    gR = clamp(hr.gainR, 0.05, 1.0);
    const itdS = clamp(hr.itdMs * 0.001, -0.002, 0.002);
    dL = itdS > 0 ? itdS + 0.001 : 0.001;
    dR = itdS < 0 ? -itdS + 0.001 : 0.001;
    lvl = hr.ok ? 0.08 : 0.0;
  } else if (mode === 1) {
    const d = snap.dyn;
    f1 = 165;
    f2 = 330;
    const grLin = Math.pow(10, -Math.min(18, d.maxGrDb) / 40);
    gL = grLin; gR = grLin * clamp(0.6 + d.width * 0.35, 0.3, 1.0);
    lvl = d.ok ? 0.075 : 0.0;
  } else if (mode === 2) {
    const p = snap.pitch;
    f1 = clamp(p.outFreqHz || 440, 60, 2200);
    f2 = f1 * 2;
    h2 = clamp(p.harmMix, 0, 0.6);
    lvl = p.ok ? 0.065 : 0.0;
  } else {
    const r = snap.granular;
    f1 = 260 + Math.sin(snap.time * 3.1) * 40;
    f2 = f1 * 1.498;
    const pan = clamp(r.meanPan, -1, 1);
    gL = clamp(0.75 - pan * 0.45, 0.1, 1);
    gR = clamp(0.75 + pan * 0.45, 0.1, 1);
    lvl = r.ok ? clamp(r.rms * 0.14, 0.02, 0.09) : 0.0;
  }
  audioNodes.osc1.frequency.setTargetAtTime(f1, now, 0.03);
  audioNodes.osc2.frequency.setTargetAtTime(f2, now, 0.03);
  audioNodes.g2.gain.setTargetAtTime(h2, now, 0.03);
  audioNodes.delayL.delayTime.setTargetAtTime(dL, now, 0.02);
  audioNodes.delayR.delayTime.setTargetAtTime(dR, now, 0.02);
  audioNodes.gainL.gain.setTargetAtTime(gL, now, 0.03);
  audioNodes.gainR.gain.setTargetAtTime(gR, now, 0.03);
  audioNodes.mix.gain.setTargetAtTime(lvl, now, 0.05);
}

function toggleSound(force) {
  soundOn = force === undefined ? !soundOn : Boolean(force);
  if (soundOn) {
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }
  const btn = $("btn-sound");
  if (btn) {
    btn.setAttribute("aria-pressed", String(soundOn));
    const use = btn.querySelector("use");
    if (use) use.setAttribute("href", soundOn ? "#i-sound" : "#i-silent");
  }
  if (wasm) updateAudio(snapshot());
}

// ---- Helpers ----
function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function tel() { return new Float32Array(memory.buffer, wasm.get_tel_ptr(), 96); }
function setText(id, text) { const el = $(id); if (el && el.textContent !== text) el.textContent = text; }
function setRange(id, v) {
  const el = $(id);
  if (!el) return;
  const sv = String(v);
  if (el.value !== sv) el.value = sv;
  const min = Number(el.min || 0), max = Number(el.max || 100);
  const pct = max > min ? clamp(((Number(el.value) - min) / (max - min)) * 100, 0, 100) : 50;
  el.style.setProperty("--at", `${pct.toFixed(1)}%`);
}
function setPressed(id, on) { const el = $(id); if (el) el.setAttribute("aria-pressed", on ? "true" : "false"); }
function flashNotice(msg) {
  const el = $("notice");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

function writeUtf8(ptr, str, maxLen) {
  const out = new Uint8Array(memory.buffer, ptr, maxLen);
  const enc = new TextEncoder().encode(String(str || ""));
  const n = Math.min(maxLen, enc.length);
  for (let i = 0; i < n; i++) out[i] = enc[i];
  return n;
}

// ---- WASM State Readers ----
function readHrtf() {
  const t = tel();
  const err = Math.round(t[TEL.H_ERR]);
  return {
    az: +t[TEL.H_AZ].toFixed(1),
    el: +t[TEL.H_EL].toFixed(1),
    dist: +t[TEL.H_DIST].toFixed(2),
    sr: Math.round(t[TEL.H_SR]),
    yaw: +t[TEL.H_YAW].toFixed(1),
    injectNan: t[TEL.H_NAN] > 0.5,
    headRadius: +t[TEL.H_HEAD].toFixed(4),
    refDist: +t[TEL.H_REF].toFixed(2),
    itdMs: +t[TEL.H_ITD_MS].toFixed(3),
    itdSamples: +t[TEL.H_ITD_SAMP].toFixed(2),
    ildDb: +t[TEL.H_ILD_DB].toFixed(2),
    attDb: +t[TEL.H_ATT_DB].toFixed(2),
    gainL: +t[TEL.H_GL].toFixed(3),
    gainR: +t[TEL.H_GR].toFixed(3),
    foaEnergyIn: +t[TEL.H_EIN].toFixed(4),
    foaEnergyOut: +t[TEL.H_EOUT].toFixed(4),
    foaEnergyErr: Number(t[TEL.H_EERR].toPrecision(2)),
    foaIn: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_foa_ptr(), 4)),
    foaRot: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_foar_ptr(), 4)),
    irL: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_l_ptr(), 64)),
    irR: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_r_ptr(), 64)),
    panProfile: Array.from(new Float32Array(memory.buffer, wasm.get_hrtf_pan_ptr(), 32)),
    errCode: err,
    err: H_ERRS[err] || "Unknown",
    ok: err === 0,
  };
}

function readDyn() {
  const t = tel();
  const err = Math.round(t[TEL.D_ERR]);
  return {
    threshDb: +t[TEL.D_THR].toFixed(1),
    ratio: +t[TEL.D_RATIO].toFixed(1),
    kneeDb: +t[TEL.D_KNEE].toFixed(1),
    makeupDb: +t[TEL.D_MAKEUP].toFixed(1),
    ceilDb: +t[TEL.D_CEIL].toFixed(1),
    width: +t[TEL.D_WIDTH].toFixed(2),
    bandLo: Math.round(t[TEL.D_BLO]),
    bandHi: Math.round(t[TEL.D_BHI]),
    injectNan: t[TEL.D_NAN] > 0.5,
    limiterOn: t[TEL.D_LIM] > 0.5,
    maxGrDb: +t[TEL.D_MAXGR].toFixed(2),
    peakInDb: +t[TEL.D_PK_IN].toFixed(2),
    peakOutDb: +t[TEL.D_PK_OUT].toFixed(2),
    clampedSamples: Math.round(t[TEL.D_CLAMP]),
    msCorrelation: +t[TEL.D_CORR].toFixed(3),
    curve: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_crv_ptr(), 64)),
    inEnv: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_in_ptr(), 64)),
    outEnv: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_out_ptr(), 64)),
    gr: Array.from(new Float32Array(memory.buffer, wasm.get_dyn_gr_ptr(), 64)),
    errCode: err,
    err: D_ERRS[err] || "Unknown",
    ok: err === 0,
  };
}

function readPitch() {
  const t = tel();
  const err = Math.round(t[TEL.P_ERR]);
  const n = Math.round(t[TEL.P_N]);
  const bins = n === 16 || n === 32 || n === 64 ? n >> 1 : 0;
  return {
    freqHz: +t[TEL.P_FREQ].toFixed(1),
    semitones: +t[TEL.P_SEMI].toFixed(1),
    fftN: n,
    sr: Math.round(t[TEL.P_SR]),
    hannOn: t[TEL.P_WIN] > 0.5,
    harmMix: +t[TEL.P_HARM].toFixed(2),
    stretch: +t[TEL.P_STRETCH].toFixed(2),
    ratio: +t[TEL.P_RATIO].toFixed(4),
    outFreqHz: +t[TEL.P_FOUT].toFixed(1),
    peakBin: Math.round(t[TEL.P_PEAK_BIN]),
    estFreqHz: +t[TEL.P_FEST].toFixed(1),
    peakDb: +t[TEL.P_PEAK_DB].toFixed(2),
    sig: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_sig_ptr(), 64)),
    mag: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_mag_ptr(), bins || 32)),
    shifted: Array.from(new Float32Array(memory.buffer, wasm.get_pitch_shft_ptr(), bins || 32)),
    errCode: err,
    err: P_ERRS[err] || "Unknown",
    ok: err === 0,
  };
}

function readGranular() {
  const t = tel();
  const err = Math.round(t[TEL.R_ERR]);
  const winId = Math.round(t[TEL.R_WIN]) % 4;
  return {
    windowId: winId,
    windowName: WIN_NAMES[winId],
    density: +t[TEL.R_DENS].toFixed(1),
    sizeMs: +t[TEL.R_SIZE].toFixed(1),
    spread: +t[TEL.R_SPREAD].toFixed(2),
    voiceCap: Math.round(t[TEL.R_CAP]),
    bufLen: Math.round(t[TEL.R_BLEN]),
    tukeyAlpha: +t[TEL.R_TUKEY].toFixed(2),
    active: Math.round(t[TEL.R_ACTIVE]),
    dropped: Math.round(t[TEL.R_DROPPED]),
    rms: +t[TEL.R_RMS].toFixed(3),
    meanPan: +t[TEL.R_MEAN_PAN].toFixed(3),
    spawns: Math.round(t[TEL.R_SPAWNS]),
    win: Array.from(new Float32Array(memory.buffer, wasm.get_grain_win_ptr(), 64)),
    buf: Array.from(new Float32Array(memory.buffer, wasm.get_grain_buf_ptr(), 64)),
    pans: Array.from(new Float32Array(memory.buffer, wasm.get_grain_pan_ptr(), 24)),
    pos: Array.from(new Float32Array(memory.buffer, wasm.get_grain_pos_ptr(), 24)),
    amps: Array.from(new Float32Array(memory.buffer, wasm.get_grain_amp_ptr(), 24)),
    errCode: err,
    err: R_ERRS[err] || "Unknown",
    ok: err === 0,
  };
}

function snapshot() {
  if (!wasm) return { ready: false };
  const t = tel();
  const mode = wasm.get_mode();
  return {
    ready: true,
    mode,
    modeName: MODES[mode] || "hrtf",
    frame: Math.round(t[TEL.FRAME]),
    running: t[TEL.RUN] > 0.5,
    time: +t[TEL.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    orbit: orbitOn,
    sound: soundOn,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    mcpCommands: Math.round(t[TEL.MCP_CMDS]),
    mcpCode: Math.round(t[TEL.MCP_CODE]),
    hrtf: readHrtf(),
    dyn: readDyn(),
    pitch: readPitch(),
    granular: readGranular(),
  };
}

// ---- Actions & Control Bridge ----
function setEdges(shape) {
  edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.edges = edges;
    for (const k of ["square", "chamfered", "rounded"]) {
      setPressed(`btn-edge-${k}`, k === edges);
    }
  }
  render();
  return edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    setText("btn-motion", reducedMotion ? "Reduced" : "Live");
    setPressed("btn-motion", reducedMotion);
  }
  if (reducedMotion && wasm) wasm.set_run(0);
  syncDom();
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
  syncDom();
  render();
  return ok;
}

function setMode(m) {
  if (!wasm) return 0;
  const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
  const out = wasm.set_mode(idx < 0 ? 0 : idx);
  syncDom();
  render();
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const h = wasm.step_studio(Number(dt) || 0.02);
  syncDom();
  render();
  return h;
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const t = tel();
  if (action === "mode") wasm.set_mode(Number(payload) || 0);
  else if (action === "toggle_run") wasm.set_run(t[TEL.RUN] > 0.5 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
  else if (action === "reset") { wasm.init_studio(5401); orbitOn = false; setPressed("btn-orbit", false); }
  else if (action === "h_badsr") wasm.set_param(3, t[TEL.H_SR] < 8000 ? 48000 : 4000);
  else if (action === "h_nan") wasm.set_param(5, t[TEL.H_NAN] > 0.5 ? 0 : 1);
  else if (action === "h_eval") wasm.hrtf_eval();
  else if (action === "d_lim") wasm.set_param(19, t[TEL.D_LIM] > 0.5 ? 0 : 1);
  else if (action === "d_inv") {
    if (t[TEL.D_BLO] >= t[TEL.D_BHI]) { wasm.set_param(16, 120); wasm.set_param(17, 4000); }
    else { wasm.set_param(16, 5000); wasm.set_param(17, 1000); }
  }
  else if (action === "d_nan") wasm.set_param(18, t[TEL.D_NAN] > 0.5 ? 0 : 1);
  else if (action === "p_win") wasm.set_param(24, t[TEL.P_WIN] > 0.5 ? 0 : 1);
  else if (action === "p_oor") wasm.set_param(21, t[TEL.P_SEMI] > 24 ? 7 : 30);
  else if (action === "p_np2") wasm.set_param(22, Math.round(t[TEL.P_N]) === 48 ? 64 : 48);
  else if (action === "r_buf") wasm.set_param(35, Math.round(t[TEL.R_BLEN]) === 0 ? 64 : 0);
  else if (action === "r_captest") {
    if (Math.round(t[TEL.R_CAP]) <= 6 && t[TEL.R_DENS] >= 44) {
      wasm.set_param(31, 16); wasm.set_param(32, 65); wasm.set_param(34, 12);
    } else {
      wasm.set_param(31, 48); wasm.set_param(32, 200); wasm.set_param(34, 6);
    }
  }
  else if (action === "r_step") wasm.granular_step(0.03);
  syncDom();
  render();
  return snapshot();
}

function applyPreset(idx) {
  const p = PRESETS[idx];
  if (!p || !wasm) return;
  wasm.set_mode(p.mode);
  for (const [k, v] of Object.entries(p.params)) {
    const pid = resolveParamId(k);
    if (pid >= 0) wasm.set_param(pid, v);
  }
  syncDom();
  render();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let rawStr = "";
  let req = null;
  try {
    rawStr = typeof reqInput === "string" ? reqInput : JSON.stringify(reqInput);
    req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput;
  } catch {
    return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
  }
  const len = writeUtf8(wasm.get_mcp_buf_ptr(), rawStr, 1024);
  const parseCode = wasm.mcp_parse_buf(len);
  const id = req.id === undefined ? null : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "spatial_master_studio", version: "2.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {};
    const name = p.name || "";
    const a = p.arguments || {};
    if (name === "get_state") {
      wasm.mcp_exec(6, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_mode") {
      const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase());
      wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.id);
      const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value));
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
    } else if (name === "hrtf_eval") {
      const rc = wasm.mcp_exec(8, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify({ code: rc, hrtf: readHrtf() }) }] };
    } else if (name === "granular_step") {
      const rc = wasm.mcp_exec(9, 0, Number(a.dt || 0.03));
      result = { content: [{ type: "text", text: JSON.stringify({ code: rc, granular: readGranular() }) }] };
    } else if (name === "step") {
      wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "reset") {
      wasm.mcp_exec(5, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else {
      wasm.mcp_exec(99, 0, 0);
      const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
      const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
      return errObj;
    }
  } else {
    const errObj = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}`, parseCode } };
    const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(errObj, null, 2);
    return errObj;
  }
  syncDom();
  render();
  const resp = { jsonrpc: "2.0", id, result };
  const out = $("mcp-out");
  if (out) out.textContent = JSON.stringify(resp, null, 2);
  return resp;
}

// ---- DOM Sync ----
function syncDom() {
  if (!wasm || typeof document === "undefined") return;
  const t = tel();
  const mode = wasm.get_mode();
  const running = t[TEL.RUN] > 0.5;

  setText("b-hash", hex32(wasm.get_hash()));
  const runBtn = $("btn-run");
  if (runBtn) {
    const use = runBtn.querySelector("use");
    if (use) use.setAttribute("href", running ? "#i-pause" : "#i-play");
    runBtn.setAttribute("aria-label", running ? "Pause simulation" : "Play simulation");
  }

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) tab.setAttribute("aria-selected", i === mode ? "true" : "false");
    const grp = $(`grp-${i}`);
    if (grp) grp.hidden = i !== mode;
    const chip = $(`kpi-${i}`);
    if (chip) chip.dataset.active = String(i === mode);
  }

  const hErr = Math.round(t[TEL.H_ERR]);
  const dErr = Math.round(t[TEL.D_ERR]);
  const pErr = Math.round(t[TEL.P_ERR]);
  const rErr = Math.round(t[TEL.R_ERR]);

  const setChip = (i, txt, fault) => {
    setText(`k${i}-v`, txt);
    const chip = $(`kpi-${i}`);
    if (chip) chip.dataset.fault = String(Boolean(fault));
  };
  setChip(0, hErr ? `GUARD ${H_ERRS[hErr]}` : `${signed(t[TEL.H_ITD_MS], 2)}ms · ${signed(t[TEL.H_ILD_DB], 1)}dB`, hErr !== 0);
  setChip(1, dErr ? `GUARD ${D_ERRS[dErr]}` : `GR ${t[TEL.D_MAXGR].toFixed(1)}dB · ${t[TEL.D_PK_OUT].toFixed(1)}TP`, dErr !== 0);
  setChip(2, pErr ? `GUARD ${P_ERRS[pErr]}` : `${signed(t[TEL.P_SEMI], 0)}st · ${Math.round(t[TEL.P_FOUT])}Hz`, pErr !== 0);
  setChip(3, rErr ? `GUARD ${R_ERRS[rErr]}` : `${Math.round(t[TEL.R_ACTIVE])}/${Math.round(t[TEL.R_CAP])} · ${WIN_NAMES[Math.round(t[TEL.R_WIN]) % 4]}`, rErr !== 0);

  // Stage Hero Readout
  const stamp = $("hero-stamp");
  const orbitBtn = $("btn-orbit");
  if (orbitBtn) orbitBtn.hidden = mode !== 0;

  if (mode === 0) {
    setText("hero-eyebrow", "01 / WOODWORTH HRTF · FOA ACN/SN3D · DOLBY 7.1.4 DOME");
    setText("hero-metric", hErr ? H_ERRS[hErr].toUpperCase() : `${signed(t[TEL.H_ITD_MS], 2)} ms ITD`);
    if (stamp) {
      stamp.textContent = hErr ? `GUARD: ${H_ERRS[hErr]}` : (t[TEL.H_EERR] < 1e-3 ? "FOA CONSERVED" : "ENERGY DRIFT");
      stamp.dataset.tone = hErr ? "fault" : (orbitOn ? "live" : "ok");
    }
    setText("detail", `AZ ${signed(t[TEL.H_AZ], 0)}° · EL ${signed(t[TEL.H_EL], 0)}° · DIST ${t[TEL.H_DIST].toFixed(2)}m · SR ${Math.round(t[TEL.H_SR])} Hz`);
  } else if (mode === 1) {
    setText("hero-eyebrow", "02 / SOFT-KNEE MASTER BUS · 4× TRUE-PEAK · LR4 M/S");
    setText("hero-metric", dErr ? D_ERRS[dErr].toUpperCase() : `${t[TEL.D_MAXGR].toFixed(1)} dB GR`);
    if (stamp) {
      const clamped = Math.round(t[TEL.D_CLAMP]);
      stamp.textContent = dErr ? `GUARD: ${D_ERRS[dErr]}` : (t[TEL.D_LIM] > 0.5 ? `CEIL ${t[TEL.D_CEIL].toFixed(1)} dBTP` : "LIMITER BYPASS");
      stamp.dataset.tone = dErr ? "fault" : (clamped > 0 ? "warn" : "ok");
    }
    setText("detail", `THR ${t[TEL.D_THR].toFixed(0)}dB · ${t[TEL.D_RATIO].toFixed(1)}:1 · PK ${t[TEL.D_PK_OUT].toFixed(1)} dBTP · CORR ${signed(t[TEL.D_CORR], 2)}`);
  } else if (mode === 2) {
    setText("hero-eyebrow", "03 / HANN REAL DFT · PARABOLIC PEAK · PITCH & TIME");
    setText("hero-metric", pErr ? P_ERRS[pErr].toUpperCase() : `${signed(t[TEL.P_SEMI], 1)} st · ${Math.round(t[TEL.P_FOUT])} Hz`);
    if (stamp) {
      stamp.textContent = pErr ? `GUARD: ${P_ERRS[pErr]}` : `BIN ${Math.round(t[TEL.P_PEAK_BIN])} LOCKED`;
      stamp.dataset.tone = pErr ? "fault" : "ok";
    }
    setText("detail", `IN ${Math.round(t[TEL.P_FREQ])}Hz · EST ${t[TEL.P_FEST].toFixed(1)}Hz · RATIO ×${t[TEL.P_RATIO].toFixed(3)} · N=${Math.round(t[TEL.P_N])}`);
  } else {
    const winName = WIN_NAMES[Math.round(t[TEL.R_WIN]) % 4];
    setText("hero-eyebrow", `04 / 24-VOICE GRANULAR CLOUD · ${winName.toUpperCase()} SHIMMER`);
    setText("hero-metric", rErr ? R_ERRS[rErr].toUpperCase() : `${Math.round(t[TEL.R_ACTIVE])}/${Math.round(t[TEL.R_CAP])} GRAINS`);
    if (stamp) {
      const drop = Math.round(t[TEL.R_DROPPED]);
      stamp.textContent = rErr ? `GUARD: ${R_ERRS[rErr]}` : (drop > 0 ? `CAP DROP ${drop}` : "POOL NOMINAL");
      stamp.dataset.tone = rErr ? "fault" : (drop > 0 ? "warn" : "ok");
    }
    setText("detail", `DENS ${Math.round(t[TEL.R_DENS])}/s · SIZE ${Math.round(t[TEL.R_SIZE])}ms · SPREAD ${t[TEL.R_SPREAD].toFixed(2)} · RMS ${t[TEL.R_RMS].toFixed(3)}`);
  }

  // Mode 0 controls & readouts
  setRange("ctl-h-az", Math.round(t[TEL.H_AZ])); setText("v-h-az", `${signed(t[TEL.H_AZ], 0)}°`);
  setRange("ctl-h-el", Math.round(t[TEL.H_EL])); setText("v-h-el", `${signed(t[TEL.H_EL], 0)}°`);
  setRange("ctl-h-dist", t[TEL.H_DIST].toFixed(1)); setText("v-h-dist", `${t[TEL.H_DIST].toFixed(2)}m`);
  setRange("ctl-h-yaw", Math.round(t[TEL.H_YAW])); setText("v-h-yaw", `${signed(t[TEL.H_YAW], 0)}°`);
  setRange("ctl-h-sr", clamp(Math.round(t[TEL.H_SR]), 8000, 96000)); setText("v-h-sr", String(Math.round(t[TEL.H_SR])));
  setRange("ctl-h-head", t[TEL.H_HEAD].toFixed(4)); setText("v-h-head", t[TEL.H_HEAD].toFixed(4));
  setPressed("btn-h-badsr", t[TEL.H_SR] < 8000); setText("btn-h-badsr", t[TEL.H_SR] < 8000 ? "Fix 48k" : "Bad SR");
  setPressed("btn-h-nan", t[TEL.H_NAN] > 0.5); setText("btn-h-nan", t[TEL.H_NAN] > 0.5 ? "Clear NaN" : "NaN Guard");
  setText("r0-itd", `${signed(t[TEL.H_ITD_MS], 2)} ms`);
  setText("r0-ild", `${signed(t[TEL.H_ILD_DB], 1)} dB`);
  setText("r0-att", `${t[TEL.H_ATT_DB].toFixed(1)} dB`);
  setText("r0-eerr", t[TEL.H_EERR].toExponential(1));

  // Mode 1 controls & readouts
  setRange("ctl-d-thr", Math.round(t[TEL.D_THR])); setText("v-d-thr", `${t[TEL.D_THR].toFixed(1)}dB`);
  setRange("ctl-d-makeup", t[TEL.D_MAKEUP].toFixed(1)); setText("v-d-makeup", `${signed(t[TEL.D_MAKEUP], 1)}dB`);
  setRange("ctl-d-ceil", t[TEL.D_CEIL].toFixed(1)); setText("v-d-ceil", `${t[TEL.D_CEIL].toFixed(1)}TP`);
  setRange("ctl-d-ratio", t[TEL.D_RATIO].toFixed(1)); setText("v-d-ratio", `${t[TEL.D_RATIO].toFixed(1)}:1`);
  setRange("ctl-d-knee", Math.round(t[TEL.D_KNEE])); setText("v-d-knee", `${t[TEL.D_KNEE].toFixed(1)} dB`);
  setRange("ctl-d-width", t[TEL.D_WIDTH].toFixed(2)); setText("v-d-width", `${t[TEL.D_WIDTH].toFixed(2)}×`);
  setRange("ctl-d-blo", Math.round(t[TEL.D_BLO])); setText("v-d-blo", `${Math.round(t[TEL.D_BLO])} Hz`);
  setRange("ctl-d-bhi", Math.round(t[TEL.D_BHI])); setText("v-d-bhi", `${Math.round(t[TEL.D_BHI])} Hz`);
  const limOn = t[TEL.D_LIM] > 0.5;
  setPressed("btn-d-lim", limOn); setText("btn-d-lim", `Limiter: ${limOn ? "ON" : "OFF"}`);
  const invOn = t[TEL.D_BLO] >= t[TEL.D_BHI];
  setPressed("btn-d-inv", invOn); setText("btn-d-inv", invOn ? "Fix Band" : "Invert Band");
  setPressed("btn-d-nan", t[TEL.D_NAN] > 0.5); setText("btn-d-nan", t[TEL.D_NAN] > 0.5 ? "Clear NaN" : "NaN Guard");
  setText("r1-gr", `${t[TEL.D_MAXGR].toFixed(1)} dB`);
  setText("r1-pk", `${t[TEL.D_PK_OUT].toFixed(1)} dBTP`);
  setText("r1-clamp", String(Math.round(t[TEL.D_CLAMP])));
  setText("r1-corr", signed(t[TEL.D_CORR], 2));

  // Mode 2 controls & readouts
  setRange("ctl-p-semi", clamp(Math.round(t[TEL.P_SEMI]), -24, 24)); setText("v-p-semi", `${signed(t[TEL.P_SEMI], 1)}st`);
  setRange("ctl-p-stretch", t[TEL.P_STRETCH].toFixed(2)); setText("v-p-stretch", `${t[TEL.P_STRETCH].toFixed(2)}×`);
  setRange("ctl-p-harm", t[TEL.P_HARM].toFixed(2)); setText("v-p-harm", `${Math.round(t[TEL.P_HARM] * 100)}%`);
  setRange("ctl-p-freq", Math.round(t[TEL.P_FREQ])); setText("v-p-freq", `${Math.round(t[TEL.P_FREQ])} Hz`);
  const pNEl = $("ctl-p-n"); if (pNEl) pNEl.value = String(Math.round(t[TEL.P_N]));
  const hannOn = t[TEL.P_WIN] > 0.5;
  setPressed("btn-p-win", hannOn); setText("btn-p-win", `Hann: ${hannOn ? "ON" : "OFF"}`);
  setPressed("btn-p-oor", t[TEL.P_SEMI] > 24); setText("btn-p-oor", t[TEL.P_SEMI] > 24 ? "Fix +7st" : "Test +30st");
  setPressed("btn-p-np2", Math.round(t[TEL.P_N]) === 48); setText("btn-p-np2", Math.round(t[TEL.P_N]) === 48 ? "Fix N=64" : "Test N=48");
  setText("r2-est", `${t[TEL.P_FEST].toFixed(1)} Hz`);
  setText("r2-out", `${t[TEL.P_FOUT].toFixed(1)} Hz`);
  setText("r2-bin", `#${Math.round(t[TEL.P_PEAK_BIN])}`);
  setText("r2-ratio", `×${t[TEL.P_RATIO].toFixed(3)}`);

  // Mode 3 controls & readouts
  setRange("ctl-r-dens", Math.round(t[TEL.R_DENS])); setText("v-r-dens", `${Math.round(t[TEL.R_DENS])}/s`);
  setRange("ctl-r-size", Math.round(t[TEL.R_SIZE])); setText("v-r-size", `${Math.round(t[TEL.R_SIZE])}ms`);
  setRange("ctl-r-spread", t[TEL.R_SPREAD].toFixed(2)); setText("v-r-spread", t[TEL.R_SPREAD].toFixed(2));
  const rWEl = $("ctl-r-win"); if (rWEl) rWEl.value = String(Math.round(t[TEL.R_WIN]) % 4);
  setRange("ctl-r-cap", Math.round(t[TEL.R_CAP])); setText("v-r-cap", String(Math.round(t[TEL.R_CAP])));
  setRange("ctl-r-tukey", t[TEL.R_TUKEY].toFixed(2)); setText("v-r-tukey", t[TEL.R_TUKEY].toFixed(2));
  const bufLen = Math.round(t[TEL.R_BLEN]);
  setPressed("btn-r-buf", bufLen > 0); setText("btn-r-buf", bufLen === 0 ? "Buf: EMPTY" : `Buf: ${bufLen}`);
  const ovl = Math.round(t[TEL.R_CAP]) <= 6 && t[TEL.R_DENS] >= 44;
  setPressed("btn-r-captest", ovl);
  setText("r3-act", `${Math.round(t[TEL.R_ACTIVE])}/${Math.round(t[TEL.R_CAP])}`);
  setText("r3-drop", String(Math.round(t[TEL.R_DROPPED])));
  setText("r3-pan", signed(t[TEL.R_MEAN_PAN], 2));
  setText("r3-rms", t[TEL.R_RMS].toFixed(3));
}

// ---- Canvas Resize & 60 FPS Render ----
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  if (scopeCanvas && scopeCanvas.parentElement) {
    const r = scopeCanvas.parentElement.getBoundingClientRect();
    scopeW = Math.max(320, Math.floor(r.width));
    scopeH = Math.max(260, Math.floor(r.height));
    scopeCanvas.width = Math.floor(scopeW * dpr);
    scopeCanvas.height = Math.floor(scopeH * dpr);
  }
  if (meterCanvas && meterCanvas.parentElement) {
    const r = meterCanvas.parentElement.getBoundingClientRect();
    meterW = Math.max(200, Math.floor(r.width));
    meterH = Math.max(100, Math.floor(r.height));
    meterCanvas.width = Math.floor(meterW * dpr);
    meterCanvas.height = Math.floor(meterH * dpr);
  }
}

function buildMeterData(snap) {
  const t = snap.time;
  const mod = 1.8 * Math.sin(t * 3.8) + 1.1 * Math.cos(t * 6.3);
  if (snap.mode === 0) {
    const hr = snap.hrtf;
    const lDb = hr.ok ? clamp(20 * Math.log10(Math.max(0.01, hr.gainL)) - 4 + mod, -52, -0.5) : -54;
    const rDb = hr.ok ? clamp(20 * Math.log10(Math.max(0.01, hr.gainR)) - 4 + mod * 0.9, -52, -0.5) : -54;
    const mDb = (lDb + rDb) * 0.5 + 1.2;
    const sDb = clamp(mDb - 14 + Math.abs(hr.ildDb) * 0.9, -52, -2);
    const corr = hr.ok ? clamp(Math.cos((hr.az * Math.PI) / 180) * 0.72 + 0.25, -0.4, 0.99) : 0;
    return { lDb, rDb, mDb, sDb, auxDb: clamp(hr.attDb - 2, -52, -0.5), auxLabel: "ATT", corr, fault: !hr.ok, statusText: hr.ok ? `${hr.sr / 1000}k · FOA` : hr.err };
  }
  if (snap.mode === 1) {
    const d = snap.dyn;
    const base = d.ok ? clamp(d.peakOutDb - 5 + mod, -48, -0.4) : -54;
    const sideOff = (d.width - 1) * 8;
    return {
      lDb: base, rDb: base - 0.6,
      mDb: clamp(base + 1.2, -48, -0.4),
      sDb: clamp(base - 8 + sideOff, -52, -1),
      auxDb: -d.maxGrDb, auxLabel: "GR", auxInvert: true,
      corr: d.msCorrelation, fault: !d.ok,
      statusText: d.ok ? `CEIL ${d.ceilDb.toFixed(1)} TP` : d.err,
    };
  }
  if (snap.mode === 2) {
    const p = snap.pitch;
    const pk = p.ok ? clamp(-6 + p.peakDb * 0.2 + mod, -48, -1) : -54;
    return {
      lDb: pk, rDb: pk - 0.3, mDb: pk + 0.8, sDb: pk - 16,
      auxDb: clamp(pk + 2, -48, -0.5), auxLabel: "PK",
      corr: p.ok ? 0.96 : 0, fault: !p.ok,
      statusText: p.ok ? `N=${p.fftN} · ×${p.ratio.toFixed(2)}` : p.err,
    };
  }
  const r = snap.granular;
  const rmsDb = r.ok ? clamp(20 * Math.log10(Math.max(0.004, r.rms)) + 2 + mod * 0.8, -52, -1) : -54;
  const panBias = r.meanPan * 5.5;
  return {
    lDb: clamp(rmsDb - panBias, -52, -1),
    rDb: clamp(rmsDb + panBias, -52, -1),
    mDb: clamp(rmsDb + 0.5, -52, -1),
    sDb: clamp(rmsDb - 10 + r.spread * 8, -52, -1),
    auxDb: clamp(-24 + (r.active / Math.max(1, r.voiceCap)) * 22, -52, -0.5),
    auxLabel: "POL",
    corr: r.ok ? clamp(1 - r.spread * 0.72, -0.2, 0.98) : 0,
    fault: !r.ok,
    statusText: r.ok ? `${r.active}/${r.voiceCap} VOICES` : r.err,
  };
}

function render() {
  if (!wasm || !scopeCtx) return;
  const snap = snapshot();
  scopeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const drawState = { ...snap, pointer };
  if (snap.mode === 0) lastHit = drawHrtfDomeStage(scopeCtx, scopeW, scopeH, drawState);
  else if (snap.mode === 1) lastHit = drawMasterDynStage(scopeCtx, scopeW, scopeH, drawState);
  else if (snap.mode === 2) lastHit = drawPitchTimeStage(scopeCtx, scopeW, scopeH, drawState);
  else lastHit = drawGranularCloudStage(scopeCtx, scopeW, scopeH, drawState);

  if (meterCtx && meterW > 40 && meterH > 40) {
    meterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSpatialMeterBay(meterCtx, meterW, meterH, buildMeterData(snap));
  }
  if (soundOn) updateAudio(snap);
}

// ---- Direct Interactive Canvas Manipulation ----
function applyCanvasPointer(x, y, mode) {
  if (!wasm || !lastHit) return;
  if (mode === 0) {
    if (pointer.drag === "elev" && lastHit.elevRect) {
      const frac = clamp((y - lastHit.railTop) / Math.max(1, lastHit.railBot - lastHit.railTop), 0, 1);
      const el = Math.round(90 - frac * 180);
      wasm.set_param(1, el);
      syncDom();
      return;
    }
    if (pointer.drag === "dome" && lastHit.dome) {
      const { cx, cy, rad } = lastHit.dome;
      const dx = x - cx, dy = y - cy;
      let azDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI + 90);
      if (azDeg > 180) azDeg -= 360;
      if (azDeg < -180) azDeg += 360;
      const distNorm = clamp(Math.hypot(dx, dy) / Math.max(1, rad), 0.18, 0.98);
      const distM = +(0.2 + ((distNorm - 0.18) / 0.8) * 15.8).toFixed(1);
      wasm.set_param(0, clamp(azDeg, -180, 180));
      wasm.set_param(2, clamp(distM, 0.2, 16.0));
      syncDom();
    }
  } else if (mode === 1 && pointer.drag === "curve" && lastHit.curveRect) {
    const r = lastHit.curveRect;
    const thr = Math.round(clamp(-60 + ((x - r.x) / r.w) * 60, -48, 0));
    const ceil = Math.round(clamp(-60 + ((r.y + r.h - y) / r.h) * 60, -6, 0) * 2) / 2;
    wasm.set_param(10, thr);
    wasm.set_param(14, ceil);
    syncDom();
  } else if (mode === 2 && pointer.drag === "spec" && lastHit.specRect) {
    const r = lastHit.specRect;
    const freq = Math.round(clamp(64 + ((x - r.x) / r.w) * 1536, 64, 1600) / 16) * 16;
    const semi = Math.round(clamp(24 - ((y - r.y) / r.h) * 48, -24, 24));
    wasm.set_param(20, freq);
    wasm.set_param(21, semi);
    syncDom();
  } else if (mode === 3 && pointer.drag === "cloud" && lastHit.cloudRect) {
    const r = lastHit.cloudRect;
    const dens = Math.round(clamp(1 + ((x - r.x) / r.w) * 47, 1, 48));
    const spread = +(clamp(Math.abs(((y - r.y) / r.h) - 0.5) * 2.2, 0, 1)).toFixed(2);
    wasm.set_param(31, dens);
    wasm.set_param(33, spread);
    wasm.granular_step(0.03);
    syncDom();
  }
}

function bindEvents() {
  if (typeof document === "undefined") return;
  window.addEventListener("resize", () => { resize(); render(); });

  for (let i = 0; i < 4; i++) {
    $(`mode-${i}`)?.addEventListener("click", () => dispatch("mode", i));
    $(`kpi-${i}`)?.addEventListener("click", () => dispatch("mode", i));
  }
  for (const k of ["square", "chamfered", "rounded"]) {
    $(`btn-edge-${k}`)?.addEventListener("click", () => setEdges(k));
  }
  $("preset")?.addEventListener("change", (e) => applyPreset(Number(e.target.value)));
  $("btn-orbit")?.addEventListener("click", () => {
    orbitOn = !orbitOn;
    setPressed("btn-orbit", orbitOn);
    syncDom();
  });
  $("btn-motion")?.addEventListener("click", () => setReducedMotion(!reducedMotion));
  $("btn-run")?.addEventListener("click", () => dispatch("toggle_run"));
  $("btn-step")?.addEventListener("click", () => dispatch("step", 0.02));
  $("btn-reset")?.addEventListener("click", () => dispatch("reset"));
  $("reset-stage")?.addEventListener("click", () => dispatch("reset"));
  $("btn-sound")?.addEventListener("click", () => toggleSound());

  $("toggle")?.addEventListener("click", () => {
    const ins = $("inspector");
    if (!ins) return;
    const next = ins.hidden;
    ins.hidden = !next;
    setPressed("toggle", next);
    resize();
    render();
  });
  $("clean")?.addEventListener("click", () => {
    const on = document.body.classList.toggle("clean");
    setPressed("clean", on);
    resize();
    render();
  });

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("save")?.addEventListener("click", () => $("export")?.showModal());
  $("btn-mcp")?.addEventListener("click", () => $("mcp-dialog")?.showModal());

  $("exp-png")?.addEventListener("click", () => {
    const off = document.createElement("canvas");
    off.width = 1440;
    off.height = 900;
    const octx = off.getContext("2d");
    const snap = snapshot();
    if (snap.mode === 0) drawHrtfDomeStage(octx, 1440, 900, snap);
    else if (snap.mode === 1) drawMasterDynStage(octx, 1440, 900, snap);
    else if (snap.mode === 2) drawPitchTimeStage(octx, 1440, 900, snap);
    else drawGranularCloudStage(octx, 1440, 900, snap);
    off.toBlob((blob) => {
      if (blob) downloadBlob(blob, `spatial-master-${snap.modeName}.png`);
    }, "image/png");
    $("export")?.close();
    flashNotice("Exported 1440×900 scope plate PNG");
  });
  $("exp-json")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" });
    downloadBlob(blob, `spatial-master-${MODES[wasm.get_mode()]}.json`);
    $("export")?.close();
    flashNotice("Downloaded WASM telemetry JSON");
  });

  const bind = (id, key) => $(id)?.addEventListener("input", (e) => setParam(key, Number(e.target.value)));
  const bindSel = (id, key) => $(id)?.addEventListener("change", (e) => setParam(key, Number(e.target.value)));

  bind("ctl-h-az", "h_az");
  bind("ctl-h-el", "h_el");
  bind("ctl-h-dist", "h_dist");
  bind("ctl-h-sr", "h_sr");
  bind("ctl-h-yaw", "h_yaw");
  bind("ctl-h-head", "h_head");
  $("btn-h-badsr")?.addEventListener("click", () => dispatch("h_badsr"));
  $("btn-h-nan")?.addEventListener("click", () => dispatch("h_nan"));
  $("btn-h-eval")?.addEventListener("click", () => dispatch("h_eval"));

  bind("ctl-d-thr", "d_thr");
  bind("ctl-d-ratio", "d_ratio");
  bind("ctl-d-knee", "d_knee");
  bind("ctl-d-makeup", "d_makeup");
  bind("ctl-d-ceil", "d_ceil");
  bind("ctl-d-width", "d_width");
  bind("ctl-d-blo", "d_blo");
  bind("ctl-d-bhi", "d_bhi");
  $("btn-d-lim")?.addEventListener("click", () => dispatch("d_lim"));
  $("btn-d-inv")?.addEventListener("click", () => dispatch("d_inv"));
  $("btn-d-nan")?.addEventListener("click", () => dispatch("d_nan"));

  bind("ctl-p-freq", "p_freq");
  bind("ctl-p-semi", "p_semi");
  bindSel("ctl-p-n", "p_n");
  bind("ctl-p-harm", "p_harm");
  bind("ctl-p-stretch", "p_stretch");
  $("btn-p-win")?.addEventListener("click", () => dispatch("p_win"));
  $("btn-p-oor")?.addEventListener("click", () => dispatch("p_oor"));
  $("btn-p-np2")?.addEventListener("click", () => dispatch("p_np2"));

  bindSel("ctl-r-win", "r_win");
  bind("ctl-r-dens", "r_dens");
  bind("ctl-r-size", "r_size");
  bind("ctl-r-spread", "r_spread");
  bind("ctl-r-cap", "r_cap");
  bind("ctl-r-tukey", "r_tukey");
  $("btn-r-buf")?.addEventListener("click", () => dispatch("r_buf"));
  $("btn-r-captest")?.addEventListener("click", () => dispatch("r_captest"));
  $("btn-r-step")?.addEventListener("click", () => dispatch("r_step"));

  $("mcp-send")?.addEventListener("click", () => callMcp($("mcp-in").value));
  $("mcp-init")?.addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
  $("mcp-list")?.addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

  // Interactive canvas pointer events
  if (scopeCanvas) {
    const localCoords = (e) => {
      const r = scopeCanvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    scopeCanvas.addEventListener("pointerdown", (e) => {
      if (!wasm || !lastHit) return;
      const { x, y } = localCoords(e);
      pointer.x = x; pointer.y = y; pointer.inside = true;
      const mode = wasm.get_mode();
      if (mode === 0) {
        const er = lastHit.elevRect;
        if (er && x >= er.x - 4 && x <= er.x + er.w + 4 && y >= er.y - 6 && y <= er.y + er.h + 6) {
          pointer.drag = "elev";
        } else if (lastHit.dome && x >= lastHit.dome.rect.x && x <= lastHit.dome.rect.x + lastHit.dome.rect.w) {
          pointer.drag = "dome";
          orbitOn = false;
          setPressed("btn-orbit", false);
        }
      } else if (mode === 1 && lastHit.curveRect) {
        const cr = lastHit.curveRect;
        if (x >= cr.x && x <= cr.x + cr.w && y >= cr.y && y <= cr.y + cr.h) pointer.drag = "curve";
      } else if (mode === 2 && lastHit.specRect) {
        const sr = lastHit.specRect;
        if (x >= sr.x && x <= sr.x + sr.w && y >= sr.y && y <= sr.y + sr.h) pointer.drag = "spec";
      } else if (mode === 3 && lastHit.cloudRect) {
        const cl = lastHit.cloudRect;
        if (x >= cl.x && x <= cl.x + cl.w && y >= cl.y && y <= cl.y + cl.h) pointer.drag = "cloud";
      }
      if (pointer.drag) {
        pointer.pid = e.pointerId;
        scopeCanvas.classList.add("is-drag");
        try { scopeCanvas.setPointerCapture(e.pointerId); } catch {}
        applyCanvasPointer(x, y, mode);
        render();
      }
    });
    scopeCanvas.addEventListener("pointermove", (e) => {
      const { x, y } = localCoords(e);
      pointer.x = x; pointer.y = y; pointer.inside = true;
      if (pointer.drag && wasm) {
        applyCanvasPointer(x, y, wasm.get_mode());
        render();
      }
    });
    const endDrag = () => {
      if (pointer.pid !== null) {
        try { scopeCanvas.releasePointerCapture(pointer.pid); } catch {}
      }
      pointer.drag = null;
      pointer.pid = null;
      scopeCanvas.classList.remove("is-drag");
    };
    scopeCanvas.addEventListener("pointerup", endDrag);
    scopeCanvas.addEventListener("pointercancel", endDrag);
    scopeCanvas.addEventListener("pointerleave", () => { pointer.inside = false; });
    scopeCanvas.addEventListener("wheel", (e) => {
      if (!wasm || wasm.get_mode() !== 0) return;
      e.preventDefault();
      const cur = tel()[TEL.H_DIST];
      const next = clamp(+(cur + (e.deltaY > 0 ? 0.4 : -0.4)).toFixed(1), 0.2, 16.0);
      setParam("h_dist", next);
    }, { passive: false });
  }

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
    if (e.key >= "1" && e.key <= "4") dispatch("mode", Number(e.key) - 1);
    else if (e.key === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (e.key === "m" || e.key === "M") toggleSound();
    else if (e.key === "o" || e.key === "O") $("btn-orbit")?.click();
    else if (e.key === "r" || e.key === "R") dispatch("reset");
    else if (e.key === "i" || e.key === "I") $("toggle")?.click();
    else if (e.key === "f" || e.key === "F") $("clean")?.click();
    else if (e.key === "?") $("help")?.showModal();
    else if (e.key === "Escape" && document.body.classList.contains("clean")) $("clean")?.click();
  });
}

function attachWasm(bytes) {
  const mod = new WebAssembly.Module(bytes);
  const imports = WebAssembly.Module.imports(mod);
  const exportsList = WebAssembly.Module.exports(mod);
  importCount = imports.length;
  exportCount = exportsList.length;
  wasmBytes = bytes.byteLength || bytes.length || 0;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  wasm.init_studio(5401);
  return { importCount, exportCount, wasmBytes, exports: exportsList.map((e) => e.name) };
}

const api = {
  snapshot,
  setMode,
  step,
  dispatch,
  setParam,
  setEdges,
  setReducedMotion,
  listTools: () => TOOLS.slice(),
  callTool,
  callMcp,
  _attachWasm: attachWasm,
};
if (typeof globalThis !== "undefined") globalThis.__bloodmagic = api;
if (typeof window !== "undefined") window.__bloodmagic = api;

function frame(ts) {
  const dt = lastTs ? Math.min(0.04, Math.max(0.008, (ts - lastTs) / 1000)) : 1 / 60;
  lastTs = ts;
  if (wasm) {
    if (!reducedMotion) {
      wasm.step_studio(dt);
      if (orbitOn && wasm.get_mode() === 0 && tel()[TEL.RUN] > 0.5) {
        const curAz = tel()[TEL.H_AZ];
        let nextAz = curAz + dt * 36;
        if (nextAz > 180) nextAz -= 360;
        wasm.set_param(0, nextAz);
        wasm.set_param(1, Math.round(22 * Math.sin(tel()[TEL.TIME] * 0.85)));
      }
    }
    render();
    domSyncTick = (domSyncTick + 1) % 6;
    if (domSyncTick === 0) syncDom();
  }
  requestAnimationFrame(frame);
}

async function boot() {
  resize();
  bindEvents();
  await ui.loadFonts();
  const qs = new URLSearchParams(window.location.search);
  const qEdges = qs.get("edges");
  if (qEdges) setEdges(qEdges);
  if (qs.get("reduced") === "1") setReducedMotion(true);
  try {
    const resp = await fetch("spatial_master_studio.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const bytes = await resp.arrayBuffer();
    attachWasm(bytes);
    if (reducedMotion) wasm.set_run(0);
    const urlMode = qs.get("mode");
    if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
    setText("b-imports", String(importCount));
    setText("b-bytes", `${(wasmBytes / 1024).toFixed(1)} KB`);
    setText("b-exports", String(exportCount));
    setText("help-wasm", `spatial_master_studio.wasm · ${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB`);
    syncDom();
    const out = $("mcp-out");
    if (out) out.textContent = JSON.stringify({ ready: true, protocolVersion: "2024-11-05", tools: TOOLS.map((x) => x.name) }, null, 2);
    requestAnimationFrame(frame);
  } catch (err) {
    flashNotice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`);
  }
}

if (typeof window !== "undefined" && typeof fetch === "function") boot();
