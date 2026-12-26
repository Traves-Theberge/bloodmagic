// SPDX-License-Identifier: MIT
// Audio Master · Broadcast Mastering & Voice DSP Console (Zero-Import Blood WASM #67)

import {
  SAMPLE_RATE,
  formatClock,
  freqToNote,
  synthesizePresetTrack,
  decodeAudioFile,
  encodeWavPcm16,
  downloadBlob,
  AudioMasterEngine,
} from "../components/audio/audio_io.js";
import {
  PAL,
  drawLoudnessStage,
  drawBallisticsRack,
  drawDenoiseStage,
  drawSpaceStage,
  drawDeliveryStage,
} from "../components/audio/scopes.js";
import "../components/light/signal-window.js";
import { loadControls } from "../components/light/controls.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signed = (v, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
const minus = (v, digits = 1) => (v < 0 ? `−${Math.abs(v).toFixed(digits)}` : v.toFixed(digits));

const MODES = ["audio_lufs", "audio_denoise", "audio_reverb", "audio_codec_pcm"];
const LUFS_TARGETS = ["EBU R128 (-23)", "Streaming (-14)", "VoiceAssistant (-16)"];
const LUFS_SOURCES = ["Broadcast Voice", "Hot Pop +ISP", "Quiet Dialogue", "Dynamic Orchestral"];
const DENOISE_PRESETS = ["PODCAST", "SIBILANT", "VINYL", "CAFE"];
const REVERB_PRESETS = ["Room", "Plate", "Hall", "Cathedral", "StudioBooth"];
const WALL_NAMES = ["Left", "Right", "Front", "Back", "Floor", "Ceiling"];
const CONTAINERS = ["BWF (RIFF/WAVE+bext)", "RF64 (EBU ds64)", "AIFF (FORM/SSND)"];
const CODEC_SIGNALS = ["VOCAL", "1kHz CAL", "CHIRP"];

const OFF = {
  L_HIST: 1024, L_WAVE: 1280, L_SNAP: 16384,
  D_RAW: 2048, D_CLEAN: 3072, D_GAIN: 4096, D_PSD: 4224, D_GR: 4352, D_CLICKS: 4608, D_SNAP: 17408,
  R_EDC: 5120, R_IR: 5632, R_TAPS: 6144, R_FDN: 6400, R_SNAP: 18432,
  C_PCM: 11264, C_DEC: 11776, C_ULAW_DEC: 12288, C_ADPCM_DEC: 12800,
  C_CONT: 13312, C_BFLC: 14336, C_ADPCM: 15360, C_SNAP: 19456,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  L_TARGET: 16, L_SOURCE: 17, L_NORM_ON: 18, L_SOFT_TRIM: 19, L_TRIM_DB: 20,
  L_MOMENTARY: 21, L_SHORT_TERM: 22, L_INTEGRATED: 23, L_LRA: 24,
  L_SAMPLE_PEAK: 25, L_TRUE_PEAK: 26, L_PLR: 27, L_TARGET_LUFS: 28, L_CEILING_DBTP: 29,
  L_APPLIED_GAIN: 30, L_PEAK_LIMITED: 31, L_COMPLIANT: 32, L_CEILING_OK: 33,
  L_RAW_INTEG: 34, L_RAW_TP: 35, L_SNAP_LEN: 36, L_SNAP_HASH: 37, L_EVALS: 38,
  D_PRESET: 40, D_EN_DENOISE: 41, D_EN_DEESS: 42, D_EN_DECLICK: 43,
  D_OVERSUB: 44, D_DEESS_THR: 45, D_CLICK_SIGMA: 46,
  D_SNR_BEFORE: 47, D_SNR_AFTER: 48, D_SNR_GAIN: 49, D_NOISE_FLOOR: 50,
  D_DEESS_MAX_GR: 51, D_DEESS_MEAN_GR: 52, D_SIB_FRAMES: 53,
  D_CLICKS_INJ: 54, D_CLICKS_REP: 55, D_REP_SAMPLES: 56, D_MAX_CLICK_RED: 57,
  D_SNAP_LEN: 58, D_SNAP_HASH: 59, D_EVALS: 60,
  R_PRESET: 64, R_RT60_SET: 65, R_DAMP_SET: 66, R_WET: 67, R_PREDELAY: 68, R_ER_MIX: 69,
  R_ROOM_W: 70, R_ROOM_D: 71, R_ROOM_H: 72, R_ABSORB: 73,
  R_T20: 74, R_T30: 75, R_EDT: 76, R_MEAS_RT60: 77, R_CORR: 78, R_DAMP_POLE: 79,
  R_PING_PHASE: 80, R_SNAP_LEN: 81, R_SNAP_HASH: 82, R_EVALS: 83,
  C_CONTAINER: 88, C_SIGNAL: 89, C_TAMPER: 90, C_SAMPLE_CNT: 91, C_RAW_BYTES: 92,
  C_CONT_BYTES: 93, C_CONT_OK: 94, C_ULAW_BYTES: 95, C_ULAW_SNR: 96,
  C_ALAW_BYTES: 97, C_ALAW_SNR: 98, C_ADPCM_BYTES: 99, C_ADPCM_SNR: 100,
  C_BFLC_BYTES: 101, C_BFLC_ORDER: 102, C_BFLC_RICE_K: 103, C_BFLC_RATIO: 104,
  C_CRC_EXP: 105, C_CRC_ACT: 106, C_CRC_OK: 107, C_BIT_EXACT: 108,
  C_MAX_ERR: 109, C_ERR_KIND: 110, C_TAMPER_POS: 111, C_SNAP_LEN: 112, C_SNAP_HASH: 113, C_EVALS: 114,
};

const PARAM_IDS = {
  lufs_target: 0, lufs_source: 1, lufs_norm: 2, lufs_soft_trim: 3, lufs_trim_db: 4,
  denoise_preset: 10, denoise_enable: 11, deesser_enable: 12, declick_enable: 13,
  denoise_oversub: 14, deesser_threshold: 15, declick_sigma: 16,
  reverb_preset: 20, reverb_rt60: 21, reverb_damping: 22, reverb_wet: 23, reverb_predelay: 24, reverb_er_mix: 25,
  codec_container: 30, codec_signal: 31, codec_tamper: 32,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Broadcast Audio Mastering Studio snapshot across all 4 Wave CV libraries.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (audio_lufs|audio_denoise|audio_reverb|audio_codec_pcm or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "lufs_action", description: "Run LUFS action (1=normalize, 2=bypass, 3=set_target(0..2), 4=toggle_soft_trim, 5=set_source(0..3)).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "denoise_action", description: "Run Voice Restoration action (1=toggle_wiener, 2=toggle_deesser, 3=toggle_declick, 4=all_on, 5=bypass_all, 6=set_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "reverb_action", description: "Run 8x8 FDN Reverb action (1=load_preset(0..4), 2=fire_impulse_ping, 3=next_preset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "codec_action", description: "Run Broadcast Codec action (1=set_container(0..2), 2=toggle_crc16_tamper, 3=set_signal(0..2), 4=restore_clean).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const DIAL_MODES = [
  { title: "Input trim", min: -18, max: 18, step: 0.5, origin: 0, page: 4, unit: "dB", reading: (v) => signed(v, 1), format: (v) => `${signed(v, 1)} dB` },
  { title: "Wiener Gain", min: 0.5, max: 3.0, step: 0.05, origin: 1.5, page: 4, unit: "×", reading: (v) => v.toFixed(2), format: (v) => `${v.toFixed(2)}×` },
  { title: "Decay RT60", min: 0.2, max: 6.0, step: 0.05, origin: 0.85, page: 8, unit: "s", reading: (v) => v.toFixed(2), format: (v) => `${v.toFixed(2)} s` },
  { title: "Inspect zoom", min: 1.0, max: 16.0, step: 0.5, origin: 1.0, page: 2, unit: "×", reading: (v) => v.toFixed(1), format: (v) => `${v.toFixed(1)}×` },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  damped: (v) => (t) => t,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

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
let syncingDial = false;

const engine = new AudioMasterEngine();
const presetCache = new Map();
let localTrack = null;
let activeSourceKey = "1";

let wipeEnabled = true;
let wipeTarget = 0.5;
let wipeCurrent = 0.5;
const wipeDamper = ui.damped(0.5);
let pingPos = { x: 0.34, y: 0.32 };
const listenerPos = { x: 0.56, y: 0.68 };
let pingAge = 0.15;
let codecZoom = 1.0;
let selectedChunk = 0;
let lastHit = null;
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let clockFrame = 0;

const pointer = { x: -999, y: -999, inside: false, dragging: null, pid: null };

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function hex16(h) { return "0x" + ((h >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, "0"); }
function hexSpaced(off, n) {
  const arr = new Uint8Array(memory.buffer, basePtr + off, n);
  let out = "";
  for (let i = 0; i < arr.length; i++) out += (i ? " " : "") + arr[i].toString(16).toUpperCase().padStart(2, "0");
  return out;
}
function utf8Slice(off, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, basePtr + off, len));
}
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
function i32(off, n) { return Array.from(new Int32Array(memory.buffer, basePtr + off, n)); }
function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }

// ---- WASM State Readers ----
function readLufs() {
  const g = gU32(); const f = gF32();
  return {
    targetId: g[G.L_TARGET],
    targetLabel: LUFS_TARGETS[g[G.L_TARGET]] || LUFS_TARGETS[0],
    sourceId: g[G.L_SOURCE],
    sourceLabel: LUFS_SOURCES[g[G.L_SOURCE]] || LUFS_SOURCES[0],
    normalized: g[G.L_NORM_ON] !== 0,
    softPeakTrim: g[G.L_SOFT_TRIM] !== 0,
    trimDb: +f[G.L_TRIM_DB].toFixed(1),
    momentaryLufs: +f[G.L_MOMENTARY].toFixed(2),
    shortTermLufs: +f[G.L_SHORT_TERM].toFixed(2),
    integratedLufs: +f[G.L_INTEGRATED].toFixed(2),
    lraLu: +f[G.L_LRA].toFixed(2),
    samplePeakDbfs: +f[G.L_SAMPLE_PEAK].toFixed(2),
    truePeakDbtp: +f[G.L_TRUE_PEAK].toFixed(2),
    plrLu: +f[G.L_PLR].toFixed(2),
    targetLufs: +f[G.L_TARGET_LUFS].toFixed(1),
    ceilingDbtp: +f[G.L_CEILING_DBTP].toFixed(1),
    appliedGainDb: +f[G.L_APPLIED_GAIN].toFixed(2),
    peakLimited: g[G.L_PEAK_LIMITED] !== 0,
    ceilingOk: g[G.L_CEILING_OK] !== 0,
    compliant: g[G.L_COMPLIANT] !== 0,
    rawIntegratedLufs: +f[G.L_RAW_INTEG].toFixed(2),
    rawTruePeakDbtp: +f[G.L_RAW_TP].toFixed(2),
    history: f32(OFF.L_HIST, 64),
    wave: f32(OFF.L_WAVE, 128),
    snapshotJson: utf8Slice(OFF.L_SNAP, g[G.L_SNAP_LEN]),
    evals: g[G.L_EVALS],
  };
}

function readDenoise() {
  const g = gU32(); const f = gF32();
  const clickRaw = u32(OFF.D_CLICKS, 16);
  const repairedClicks = [];
  for (let i = 0; i < Math.min(8, g[G.D_CLICKS_REP]); i++) {
    repairedClicks.push({ index: clickRaw[i * 2], repaired: clickRaw[i * 2 + 1] !== 0 });
  }
  return {
    preset: g[G.D_PRESET],
    enableDenoise: g[G.D_EN_DENOISE] !== 0,
    enableDeesser: g[G.D_EN_DEESS] !== 0,
    enableDeclick: g[G.D_EN_DECLICK] !== 0,
    oversub: +f[G.D_OVERSUB].toFixed(2),
    deesserThresholdDb: +f[G.D_DEESS_THR].toFixed(1),
    declickSigma: +f[G.D_CLICK_SIGMA].toFixed(1),
    snrBeforeDb: +f[G.D_SNR_BEFORE].toFixed(2),
    snrAfterDb: +f[G.D_SNR_AFTER].toFixed(2),
    snrGainDb: +f[G.D_SNR_GAIN].toFixed(2),
    noiseFloorDb: +f[G.D_NOISE_FLOOR].toFixed(1),
    deesserMaxGrDb: +f[G.D_DEESS_MAX_GR].toFixed(2),
    deesserMeanGrDb: +f[G.D_DEESS_MEAN_GR].toFixed(2),
    sibilantFrames: g[G.D_SIB_FRAMES],
    clicksInjected: g[G.D_CLICKS_INJ],
    clicksRepaired: g[G.D_CLICKS_REP],
    repairedSamples: g[G.D_REP_SAMPLES],
    maxClickReduction: +f[G.D_MAX_CLICK_RED].toFixed(3),
    repairedClicks,
    raw: f32(OFF.D_RAW, 256),
    clean: f32(OFF.D_CLEAN, 256),
    wienerGain: f32(OFF.D_GAIN, 32),
    inputPsd: f32(OFF.D_PSD, 32),
    deesserGr: f32(OFF.D_GR, 64),
    snapshotJson: utf8Slice(OFF.D_SNAP, g[G.D_SNAP_LEN]),
    evals: g[G.D_EVALS],
  };
}

function readReverb() {
  const g = gU32(); const f = gF32();
  const tu = u32(OFF.R_TAPS, 6 * 8);
  const tf = f32(OFF.R_TAPS, 6 * 8);
  const taps = [];
  for (let i = 0; i < 6; i++) {
    const k = i * 8;
    taps.push({
      wallId: tu[k], wall: WALL_NAMES[i],
      distanceM: +tf[k + 1].toFixed(2), delayMs: +tf[k + 2].toFixed(2),
      gain: +tf[k + 3].toFixed(3), pan: +tf[k + 4].toFixed(2),
      gainL: +tf[k + 5].toFixed(3), gainR: +tf[k + 6].toFixed(3),
      delaySamples: tu[k + 7],
    });
  }
  const fu = u32(OFF.R_FDN, 8 * 4);
  const ff = f32(OFF.R_FDN, 8 * 4);
  const channels = [];
  for (let i = 0; i < 8; i++) {
    const k = i * 4;
    channels.push({
      channel: i, delaySamples: fu[k], feedbackGain: +ff[k + 1].toFixed(4),
      energy: +ff[k + 2].toFixed(3), dampPole: +ff[k + 3].toFixed(3),
    });
  }
  return {
    presetId: g[G.R_PRESET],
    preset: REVERB_PRESETS[g[G.R_PRESET]] || "Room",
    rt60SetS: +f[G.R_RT60_SET].toFixed(2),
    hfDamping: +f[G.R_DAMP_SET].toFixed(2),
    wet: +f[G.R_WET].toFixed(2),
    preDelayMs: +f[G.R_PREDELAY].toFixed(1),
    erMix: +f[G.R_ER_MIX].toFixed(2),
    roomDims: {
      widthM: +f[G.R_ROOM_W].toFixed(1),
      depthM: +f[G.R_ROOM_D].toFixed(1),
      heightM: +f[G.R_ROOM_H].toFixed(1),
      absorption: +f[G.R_ABSORB].toFixed(2),
    },
    t20S: +f[G.R_T20].toFixed(2),
    t30S: +f[G.R_T30].toFixed(2),
    edtS: +f[G.R_EDT].toFixed(2),
    measuredRt60S: +f[G.R_MEAS_RT60].toFixed(2),
    interChannelCorr: +f[G.R_CORR].toFixed(3),
    dampPole: +f[G.R_DAMP_POLE].toFixed(3),
    pingPhase: +f[G.R_PING_PHASE].toFixed(3),
    edcDb: f32(OFF.R_EDC, 128),
    irEnergy: f32(OFF.R_IR, 128),
    taps,
    channels,
    snapshotJson: utf8Slice(OFF.R_SNAP, g[G.R_SNAP_LEN]),
    evals: g[G.R_EVALS],
  };
}

function readCodec() {
  const g = gU32(); const f = gF32();
  const bflcLen = g[G.C_BFLC_BYTES];
  const contLen = g[G.C_CONT_BYTES];
  return {
    containerId: g[G.C_CONTAINER],
    container: CONTAINERS[g[G.C_CONTAINER]] || CONTAINERS[0],
    signalId: g[G.C_SIGNAL],
    tamperInjected: g[G.C_TAMPER] !== 0,
    sampleCount: g[G.C_SAMPLE_CNT],
    rawBytes: g[G.C_RAW_BYTES],
    containerBytes: contLen,
    containerOk: g[G.C_CONT_OK] !== 0,
    ulawBytes: g[G.C_ULAW_BYTES],
    ulawSnrDb: +f[G.C_ULAW_SNR].toFixed(2),
    alawBytes: g[G.C_ALAW_BYTES],
    alawSnrDb: +f[G.C_ALAW_SNR].toFixed(2),
    adpcmBytes: g[G.C_ADPCM_BYTES],
    adpcmSnrDb: +f[G.C_ADPCM_SNR].toFixed(2),
    bflcBytes: bflcLen,
    lpcOrder: g[G.C_BFLC_ORDER],
    riceK: g[G.C_BFLC_RICE_K],
    losslessRatio: +f[G.C_BFLC_RATIO].toFixed(3),
    losslessSavingsPct: +((1 - f[G.C_BFLC_RATIO]) * 100).toFixed(1),
    crc16Expected: hex16(g[G.C_CRC_EXP]),
    crc16Actual: hex16(g[G.C_CRC_ACT]),
    crc16Ok: g[G.C_CRC_OK] !== 0,
    bitExact: g[G.C_BIT_EXACT] !== 0,
    maxAbsErr: g[G.C_MAX_ERR],
    errorKind: g[G.C_ERR_KIND] === 1 ? "CrcMismatch" : "None",
    tamperPos: g[G.C_TAMPER_POS],
    containerHeadHex: hexSpaced(OFF.C_CONT, Math.min(36, contLen)),
    bflcHeadHex: hexSpaced(OFF.C_BFLC, Math.min(32, bflcLen)),
    bflcTailHex: bflcLen >= 6 ? hexSpaced(OFF.C_BFLC + bflcLen - 6, 6) : "",
    pcmSrc: i32(OFF.C_PCM, 128),
    pcmDec: i32(OFF.C_DEC, 128),
    pcmAdpcm: i32(OFF.C_ADPCM_DEC, 128),
    pcmUlaw: i32(OFF.C_ULAW_DEC, 128),
    snapshotJson: utf8Slice(OFF.C_SNAP, g[G.C_SNAP_LEN]),
    evals: g[G.C_EVALS],
  };
}

function snapshot() {
  if (!wasm) return { ready: false };
  const g = gU32(); const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true, studio: "audio_master_studio", milestone: 67,
    mode, modeName: MODES[mode] || "audio_lufs",
    frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()), edges, reducedMotion,
    imports: importCount, exports: exportCount, wasmBytes,
    mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
    sound: engine.soundEnabled, bypass: engine.bypass, mic: engine.micActive,
    wipe: wipeEnabled, wipeX: +wipeTarget.toFixed(3), zoom: codecZoom,
    audio_lufs: readLufs(), audio_denoise: readDenoise(),
    audio_reverb: readReverb(), audio_codec_pcm: readCodec(),
  };
}

// ---- Track & Waveform Strip Helpers ----
function waveformFromTrack(track) {
  if (!track || !track.peaks || !track.peaks.length) return new Float32Array(2);
  const p = track.peaks;
  const out = new Float32Array(p.length * 2);
  for (let i = 0; i < p.length; i++) {
    const v = Math.max(0.02, p[i]);
    out[i * 2] = -v;
    out[i * 2 + 1] = v;
  }
  return out;
}

function getPresetTrack(index) {
  const idx = ((Math.round(index) % 4) + 4) % 4;
  let tr = presetCache.get(idx);
  if (!tr) {
    tr = synthesizePresetTrack(idx, 16);
    presetCache.set(idx, tr);
  }
  return tr;
}

function configureTimeline() {
  const dur = engine.duration;
  const durEl = $("duration");
  if (durEl) durEl.textContent = formatClock(dur);
  const trimEl = $("trim");
  const tl = $("timeline");
  if (controlsReady && trimEl && tl) {
    try {
      trimEl.configure({ max: dur, step: 0.01, page: 100, gap: 0.1, format: formatClock, labels: ["Loop start", "Loop end"] });
      tl.configure({ max: dur, step: 0.01, page: 100, value: engine.now(), format: formatClock });
      tl.samples = waveformFromTrack(engine.track);
      tl.markers = [0.25, 0.5, 0.75];
    } catch {}
  }
  const ruler = $("ruler");
  if (ruler) {
    ruler.replaceChildren(...Array.from({ length: 9 }, (_, i) => {
      const span = document.createElement("span");
      span.textContent = formatClock((i * dur) / 8, dur < 10);
      return span;
    }));
  }
  updateLoopReadout();
}

function updateLoopReadout() {
  const whole = engine.loopStart <= 0.001 && Math.abs(engine.loopEnd - engine.duration) <= 0.02;
  const clearBtn = $("clear");
  if (clearBtn) clearBtn.disabled = whole;
  const reg = $("region");
  if (reg) {
    reg.textContent = whole ? "Full track" : `${formatClock(engine.loopStart, false)} – ${formatClock(engine.loopEnd, false)}`;
    reg.title = whole ? "Shift-drag waveform to set loop" : `${formatClock(engine.loopEnd - engine.loopStart)} selected`;
  }
}

function setLoopRange(start, end, side = null) {
  if (end - start < 0.1 - 1e-6) {
    notice("Leave at least 100 ms between loop boundaries.");
    return;
  }
  engine.setLoop(start, end);
  const trimEl = $("trim");
  if (!side && controlsReady && trimEl && trimEl.scale) {
    try { trimEl.setRange(engine.loopStart, engine.loopEnd); } catch {}
  }
  updateLoopReadout();
}

function loadSourceTrack(key) {
  activeSourceKey = String(key);
  const srcSel = $("source");
  if (key === "local" && localTrack) {
    engine.loadTrack(localTrack, true);
    if (srcSel) {
      srcSel.querySelector('[value="local"]').hidden = false;
      srcSel.value = "local";
    }
  } else {
    const idx = clamp(parseInt(key, 10) || 0, 0, 3);
    const tr = getPresetTrack(idx);
    engine.loadTrack(tr, true);
    if (wasm && gU32()[G.L_SOURCE] !== idx) wasm.lufs_action(5, idx);
    if (srcSel) srcSel.value = String(idx);
  }
  configureTimeline();
  syncEngineChain();
  syncUi();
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

function setInspector(open) {
  const aside = $("inspector");
  if (aside) aside.hidden = !open;
  $("toggle")?.setAttribute("aria-pressed", String(open));
  render(0.016);
}

// ---- Primary <bm-light-dial> Sync ----
function getDialValueForMode(mode) {
  if (!wasm) return DIAL_MODES[mode].origin;
  if (mode === 0) return readLufs().trimDb;
  if (mode === 1) return readDenoise().oversub;
  if (mode === 2) return readReverb().rt60SetS;
  return codecZoom;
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
  if (currentMode === 0 && wasm) {
    wasm.set_param(PARAM_IDS.lufs_trim_db, val);
    syncEngineChain();
  } else if (currentMode === 1 && wasm) {
    wasm.set_param(PARAM_IDS.denoise_oversub, val);
  } else if (currentMode === 2 && wasm) {
    wasm.set_param(PARAM_IDS.reverb_rt60, val);
  } else if (currentMode === 3) {
    codecZoom = +val.toFixed(2);
  }
  updateDialButtons();
  syncUi();
  render(0.016);
}

// ---- Sync Audio Engine Chain + DOM Inspector + Hero ----
function syncEngineChain() {
  if (!wasm) return;
  const l = readLufs();
  engine.setChain({
    trimDb: l.trimDb,
    normGainDb: l.normalized ? l.appliedGainDb - l.trimDb : 0,
    softLimit: l.softPeakTrim,
  });
}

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

function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const mode = wasm.get_mode();
  currentMode = mode;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) tab.setAttribute("aria-current", String(i === mode));
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  syncDialValue();

  // Transport & utility buttons
  const playBtn = $("play");
  if (playBtn) {
    const label = engine.playing ? "Pause" : "Play";
    setIcon("play", engine.playing ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }
  const soundBtn = $("sound");
  if (soundBtn) {
    soundBtn.setAttribute("aria-pressed", String(engine.soundEnabled));
    setIcon("sound", engine.soundEnabled ? "sound" : "silent");
    soundBtn.title = (engine.soundEnabled ? "Mute sound" : "Enable sound") + " (M)";
  }
  $("bypass")?.setAttribute("aria-pressed", String(engine.bypass));
  $("mic")?.setAttribute("aria-pressed", String(engine.micActive));

  const wipeBtn = $("wipe-btn");
  if (wipeBtn) {
    wipeBtn.hidden = mode > 1;
    wipeBtn.setAttribute("aria-pressed", String(wipeEnabled));
  }

  // Source label & WASM meta
  const srcLabel = $("source-label");
  if (srcLabel) {
    const name = engine.micActive ? "Live Microphone Input" : (engine.track?.name || LUFS_SOURCES[readLufs().sourceId] || "Hot Pop +ISP");
    srcLabel.textContent = `${name} · ${(SAMPLE_RATE / 1000).toFixed(0)} kHz${engine.bypass ? " · BYPASS" : ""}`;
  }
  const metaText = `${importCount} IMP · ${Math.round(wasmBytes / 1024)} KB`;
  if ($("wasm-meta")) $("wasm-meta").textContent = metaText;
  if ($("help-wasm")) $("help-wasm").textContent = `audio_master_studio.wasm · ${metaText}`;

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const detail = $("detail");

  if (mode === 0) {
    const l = readLufs();
    if (eyebrow) eyebrow.textContent = "01 / ITU-R BS.1770-4 · 4× TRUE PEAK";
    if (metric) metric.textContent = `${minus(l.integratedLufs, 1)} LUFS`;
    if (stamp) {
      if (engine.micActive) { stamp.textContent = "LIVE MIC"; stamp.dataset.tone = "live"; }
      else if (engine.bypass) { stamp.textContent = "A/B BYPASS"; stamp.dataset.tone = "warn"; }
      else if (l.compliant) { stamp.textContent = "COMPLIANT"; stamp.dataset.tone = "ok"; }
      else if (!l.ceilingOk) { stamp.textContent = "OVER CEILING"; stamp.dataset.tone = "fault"; }
      else { stamp.textContent = "OFF TARGET"; stamp.dataset.tone = "warn"; }
    }
    if (detail) detail.textContent = `TARGET ${minus(l.targetLufs, 1)} LUFS · CEIL ${minus(l.ceilingDbtp, 1)} dBTP`;

    for (const b of all("[data-target]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.target) === l.targetId));
    }
    $("lufs-norm")?.setAttribute("aria-pressed", String(l.normalized));
    $("lufs-soft")?.setAttribute("aria-pressed", String(l.softPeakTrim));

    setReadout("r0-lra", `${l.lraLu.toFixed(1)} LU`);
    setReadout("r0-tp", `${signed(l.truePeakDbtp, 2)} dBTP`, l.ceilingOk ? "ok" : "fault");
    setReadout("r0-gain", `${signed(l.appliedGainDb, 2)} dB`);
    setReadout("r0-plr", `${l.plrLu.toFixed(1)} LU`);
  } else if (mode === 1) {
    const d = readDenoise();
    if (eyebrow) eyebrow.textContent = "02 / STFT WIENER · DE-ESS · DE-CLICK";
    if (metric) metric.textContent = `${signed(d.snrGainDb, 1)} dB SNR`;
    const activeCount = (d.enableDenoise ? 1 : 0) + (d.enableDeesser ? 1 : 0) + (d.enableDeclick ? 1 : 0);
    if (stamp) {
      if (engine.micActive) { stamp.textContent = "LIVE MIC"; stamp.dataset.tone = "live"; }
      else if (activeCount === 0 || engine.bypass) { stamp.textContent = "BYPASSED"; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = `${activeCount}/3 ACTIVE`; stamp.dataset.tone = "ok"; }
    }
    if (detail) detail.textContent = `PRESET ${DENOISE_PRESETS[d.preset] || "PODCAST"} · α ${d.oversub.toFixed(2)}`;

    $("dn-wiener")?.setAttribute("aria-pressed", String(d.enableDenoise));
    $("dn-deess")?.setAttribute("aria-pressed", String(d.enableDeesser));
    $("dn-declick")?.setAttribute("aria-pressed", String(d.enableDeclick));
    const pSel = $("dn-preset");
    if (pSel) pSel.value = String(d.preset);

    const thr = $("dn-deess-thr");
    if (thr) {
      thr.value = String(d.deesserThresholdDb);
      setRangeFill(thr, `${minus(d.deesserThresholdDb, 0)} dB`);
    }
    const sig = $("dn-click-sig");
    if (sig) {
      sig.value = String(d.declickSigma);
      setRangeFill(sig, `${d.declickSigma.toFixed(1)} σ`);
    }

    setReadout("r1-snr", `${signed(d.snrGainDb, 2)} dB`, d.snrGainDb > 0 ? "ok" : "");
    setReadout("r1-floor", `${minus(d.noiseFloorDb, 1)} dB`);
    setReadout("r1-gr", `−${Math.abs(d.deesserMaxGrDb).toFixed(1)} dB`, d.deesserMaxGrDb > 6 ? "warn" : "");
    setReadout("r1-clicks", `${d.clicksRepaired} / ${d.clicksInjected}`);
  } else if (mode === 2) {
    const r = readReverb();
    if (eyebrow) eyebrow.textContent = "03 / 8×8 HADAMARD FDN · EARLY REFLECTIONS";
    if (metric) metric.textContent = `${r.measuredRt60S.toFixed(2)} s RT60`;
    if (stamp) {
      stamp.textContent = r.preset.toUpperCase();
      stamp.dataset.tone = "ok";
    }
    if (detail) detail.textContent = `${r.roomDims.widthM}×${r.roomDims.depthM}×${r.roomDims.heightM}m · CLICK ROOM TO PING`;

    for (const b of all("[data-room]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.room) === r.presetId));
    }

    const damp = $("rv-damp");
    if (damp) { damp.value = String(r.hfDamping); setRangeFill(damp, `${Math.round(r.hfDamping * 100)}%`); }
    const wet = $("rv-wet");
    if (wet) { wet.value = String(r.wet); setRangeFill(wet, `${Math.round(r.wet * 100)}%`); }
    const pre = $("rv-predelay");
    if (pre) { pre.value = String(r.preDelayMs); setRangeFill(pre, `${r.preDelayMs.toFixed(0)} ms`); }
    const er = $("rv-er");
    if (er) { er.value = String(r.erMix); setRangeFill(er, `${Math.round(r.erMix * 100)}%`); }

    setReadout("r2-t20", `${r.t20S.toFixed(2)} s`);
    setReadout("r2-t30", `${r.t30S.toFixed(2)} s`);
    setReadout("r2-edt", `${r.edtS.toFixed(2)} s`);
    setReadout("r2-corr", `${signed(r.interChannelCorr, 3)}`);
  } else {
    const c = readCodec();
    const ok = c.crc16Ok && c.bitExact && !c.tamperInjected;
    if (eyebrow) eyebrow.textContent = "04 / BROADCAST DELIVERY · BFLC / CRC-16";
    if (metric) metric.textContent = ok ? "BIT-EXACT" : "CRC FAULT";
    if (stamp) {
      stamp.textContent = ok ? "VERIFIED" : "CRC FAULT";
      stamp.dataset.tone = ok ? "ok" : "fault";
    }
    if (detail) detail.textContent = `${c.container} · ${(c.losslessRatio * 100).toFixed(1)}% RATIO · ZOOM ${codecZoom.toFixed(1)}×`;

    for (const b of all("[data-container]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.container) === c.containerId));
    }
    for (const b of all("[data-signal]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.signal) === c.signalId));
    }
    const tBtn = $("codec-tamper");
    if (tBtn) {
      tBtn.textContent = c.tamperInjected ? "Restore Clean" : "Inject Tamper";
      tBtn.classList.toggle("is-fault", c.tamperInjected);
    }

    setReadout("r3-crc", c.crc16Actual, c.crc16Ok ? "ok" : "fault");
    setReadout("r3-ratio", `${(c.losslessRatio * 100).toFixed(1)}%`);
    setReadout("r3-err", c.crc16Ok ? `${c.maxAbsErr} LSB` : `BYTE @0x${c.tamperPos.toString(16).toUpperCase()}`, c.crc16Ok ? "ok" : "fault");
    setReadout("r3-status", ok ? "BIT-EXACT" : c.errorKind, ok ? "ok" : "fault");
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
  if (reducedMotion) {
    engine.pause();
    if (wasm) wasm.set_run(0);
  }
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
  syncEngineChain();
  syncUi();
  render(0.016);
  return ok;
}

function setMode(m) {
  if (!wasm) return 0;
  const idx = typeof m === "number" ? clamp(Math.round(m), 0, 3) : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  const out = wasm.set_mode(idx);
  currentMode = out;
  configureDialForMode(out);
  syncUi();
  render(0.016);
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const h = wasm.step_studio(Number(dt) || 0.02);
  syncUi();
  render(0.016);
  return h;
}

function runAction(domain, act, arg) {
  if (!wasm) return null;
  if (domain === "audio_lufs") {
    wasm.lufs_action(act, arg || 0);
    if (act === 5) loadSourceTrack(String(clamp(Math.round(arg || 0), 0, 3)));
  } else if (domain === "audio_denoise") {
    wasm.denoise_action(act, arg || 0);
  } else if (domain === "audio_reverb") {
    wasm.reverb_action(act, arg || 0);
    if (act === 2) pingAge = 0;
  } else if (domain === "audio_codec_pcm") {
    wasm.codec_action(act, arg || 0);
    if (act === 1) selectedChunk = 0;
  }
  syncEngineChain();
  syncUi();
  render(0.016);
  return snapshot();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  if (action === "mode") return setMode(Number(payload) || 0), snapshot();
  if (action === "toggle_run") {
    const next = engine.togglePlay();
    wasm.set_run(next ? 1 : 0);
  } else if (action === "run") {
    if (payload) { engine.play(); wasm.set_run(1); }
    else { engine.pause(); wasm.set_run(0); }
  } else if (action === "step") {
    wasm.step_studio(Number(payload) || 0.02);
  } else if (action === "reset") {
    resetStudio();
  }
  syncUi();
  render(0.016);
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(6700);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  wipeEnabled = true;
  wipeTarget = 0.5;
  pingPos = { x: 0.34, y: 0.32 };
  pingAge = 0;
  codecZoom = 1.0;
  selectedChunk = 0;
  engine.setChain({ bypass: false });
  configureDialForMode(keepMode);
  syncEngineChain();
  syncUi();
  render(0.016);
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
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "audio_master_studio", version: "1.0.0" }, capabilities: { tools: {} } };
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
      syncEngineChain();
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
    } else if (name === "lufs_action") {
      wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0));
      syncEngineChain();
      result = { content: [{ type: "text", text: JSON.stringify(readLufs()) }] };
    } else if (name === "denoise_action") {
      wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(readDenoise()) }] };
    } else if (name === "reverb_action") {
      wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0));
      if (Number(a.act) === 2) pingAge = 0;
      result = { content: [{ type: "text", text: JSON.stringify(readReverb()) }] };
    } else if (name === "codec_action") {
      wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(readCodec()) }] };
    } else if (name === "step") {
      wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "reset") {
      wasm.mcp_exec(5, 0, 0);
      syncEngineChain();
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
  basePtr = wasm.get_base_ptr();
  wasm.init_studio(6700);
  return snapshot();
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

function effectiveWipe() {
  if (!wipeEnabled) return engine.bypass ? 0.9 : 0.1;
  return wipeCurrent;
}

function render(dt = 0.016) {
  if (!wasm || typeof document === "undefined") return;
  const scopeCanvas = $("scope");
  const scoped = sizeCanvas(scopeCanvas);
  if (!scoped) return;

  const tAudio = engine.now();
  const tWasm = gF32()[G.TIME];
  const live = engine.sampleLiveFrame(tAudio);
  const targetWipe = wipeEnabled ? wipeTarget : (engine.bypass ? 0.9 : 0.1);
  wipeCurrent = wipeDamper(targetWipe, dt, pointer.dragging === "wipe");

  const mode = wasm.get_mode();
  currentMode = mode;

  if (mode === 0) {
    const lufs = readLufs();
    lastHit = drawLoudnessStage(scoped.ctx, scoped.w, scoped.h, {
      lufs,
      live,
      wipeX: effectiveWipe(),
      time: tAudio,
      pointer,
    });
    const balCanvas = $("ballistics");
    if (balCanvas && !$("inspector")?.hidden) {
      const bal = sizeCanvas(balCanvas);
      if (bal) {
        drawBallisticsRack(bal.ctx, bal.w, bal.h, {
          momentary: engine.micActive ? live.lufsM : (lufs.momentaryLufs * 0.72 + live.lufsM * 0.28),
          shortTerm: lufs.shortTermLufs,
          integrated: lufs.integratedLufs,
          samplePeak: lufs.samplePeakDbfs,
          truePeak: engine.micActive ? live.truePeakDb : lufs.truePeakDbtp,
          targetLufs: lufs.targetLufs,
          ceilingDbtp: lufs.ceilingDbtp,
          lra: lufs.lraLu,
        });
      }
    }
  } else if (mode === 1) {
    const denoise = readDenoise();
    lastHit = drawDenoiseStage(scoped.ctx, scoped.w, scoped.h, {
      denoise,
      live,
      wipeX: effectiveWipe(),
      time: tAudio,
      pointer,
    });
  } else if (mode === 2) {
    const reverb = readReverb();
    lastHit = drawSpaceStage(scoped.ctx, scoped.w, scoped.h, {
      reverb,
      time: tWasm,
      pingPos,
      listenerPos,
      pingAge,
      pointer,
    });
  } else {
    const codec = readCodec();
    lastHit = drawDeliveryStage(scoped.ctx, scoped.w, scoped.h, {
      codec,
      time: tWasm,
      zoom: codecZoom,
      selectedChunk,
      pointer,
    });
  }
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm) {
    const running = engine.playing && !reducedMotion;
    if (running) {
      wasm.step_studio(dt);
      if (currentMode === 2) {
        const r = readReverb();
        const cycle = Math.max(1.4, Math.min(3.6, r.measuredRt60S * 1.4));
        pingAge = (pingAge + dt) % cycle;
      }
    }
    const nowSec = engine.now();
    const curEl = $("current");
    if (curEl) curEl.textContent = formatClock(nowSec);
    const tl = $("timeline");
    if (tl && controlsReady) tl.value = nowSec;
    if ((++clockFrame % 6) === 0 && running) syncUi();
    render(dt);
  }
}

// ---- Canvas Interactions ----
function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let wipeHover = false;
  let ptrHover = false;
  if (currentMode <= 1 && Number.isFinite(lastHit.wipeXPx)) {
    const rect = lastHit.plotRect || lastHit.waveRect;
    if (rect && y >= rect.y && y <= rect.y + rect.h && Math.abs(x - lastHit.wipeXPx) <= 14) {
      wipeHover = true;
    }
  } else if (currentMode === 2 && lastHit.roomRect) {
    const r = lastHit.roomRect;
    ptrHover = x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  } else if (currentMode === 3 && Array.isArray(lastHit.chunks)) {
    ptrHover = lastHit.chunks.some((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  }
  sc.classList.toggle("is-wipe-hover", wipeHover);
  sc.classList.toggle("is-wipe-drag", pointer.dragging === "wipe");
  sc.classList.toggle("is-pointer", ptrHover);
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
    wakeClean();

    if (currentMode <= 1 && lastHit) {
      const targetRect = lastHit.plotRect || lastHit.waveRect;
      if (targetRect && Number.isFinite(lastHit.wipeXPx) && Math.abs(x - lastHit.wipeXPx) <= 18) {
        wipeEnabled = true;
        pointer.dragging = "wipe";
        pointer.pid = e.pointerId;
        sc.setPointerCapture(e.pointerId);
        wipeTarget = clamp((x - targetRect.x) / targetRect.w, 0.1, 0.9);
        syncUi();
        render(0.016);
        return;
      }
      if (currentMode === 1 && lastHit.specRect && Number.isFinite(lastHit.thrYPx) && Math.abs(y - lastHit.thrYPx) <= 12) {
        pointer.dragging = "thr";
        pointer.pid = e.pointerId;
        sc.setPointerCapture(e.pointerId);
        return;
      }
      if (targetRect && x >= targetRect.x && x <= targetRect.x + targetRect.w && y >= targetRect.y && y <= targetRect.y + targetRect.h) {
        wipeEnabled = true;
        pointer.dragging = "wipe";
        pointer.pid = e.pointerId;
        sc.setPointerCapture(e.pointerId);
        wipeTarget = clamp((x - targetRect.x) / targetRect.w, 0.1, 0.9);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 2 && lastHit?.roomRect) {
      const r = lastHit.roomRect;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        pingPos = {
          x: clamp((x - r.x) / r.w, 0.06, 0.94),
          y: clamp((y - r.y) / r.h, 0.06, 0.94),
        };
        pingAge = 0;
        if (wasm) wasm.reverb_action(2, 0);
        const rv = readReverb();
        engine.triggerPing(rv.rt60SetS, rv.hfDamping, pingPos.x, pingPos.y);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 3 && Array.isArray(lastHit?.chunks)) {
      const idx = lastHit.chunks.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
      if (idx >= 0) {
        selectedChunk = idx;
        const ch = lastHit.chunks[idx];
        const detail = $("detail");
        if (detail) detail.textContent = `CHUNK ${ch.name.trim()} · @0x${ch.offset.toString(16).toUpperCase()} · ${ch.size} B`;
        render(0.016);
      }
    }
  });

  sc.addEventListener("pointermove", (e) => {
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.inside = true;
    wakeClean();

    if (pointer.dragging === "wipe" && lastHit) {
      const r = lastHit.plotRect || lastHit.waveRect;
      if (r) {
        wipeTarget = clamp((x - r.x) / r.w, 0.1, 0.9);
        wipeCurrent = wipeTarget;
      }
    } else if (pointer.dragging === "thr" && lastHit?.specRect && wasm) {
      const sr = lastHit.specRect;
      const frac = clamp((y - sr.y) / sr.h, 0, 1);
      const db = clamp(Math.round(-frac * 90), -36, -6);
      wasm.set_param(PARAM_IDS.deesser_threshold, db);
      syncUi();
    }
    updateScopeCursor(x, y);
  });

  const endDrag = (e) => {
    if (pointer.pid !== null && e.pointerId === pointer.pid) {
      pointer.dragging = null;
      pointer.pid = null;
      updateScopeCursor(pointer.x, pointer.y);
    }
  };
  sc.addEventListener("pointerup", endDrag);
  sc.addEventListener("lostpointercapture", endDrag);
  sc.addEventListener("pointerleave", () => {
    if (!pointer.dragging) {
      pointer.inside = false;
      updateScopeCursor(-999, -999);
    }
  });
  sc.addEventListener("dblclick", () => {
    if (currentMode <= 1) {
      wipeEnabled = true;
      wipeTarget = 0.5;
      syncUi();
    }
  });
}

// ---- Export Plate PNG (1280x800), Mastered WAV (48kHz PCM16), Compliance JSON ----
async function exportPlatePng() {
  const w = 1280, h = 800, headH = 88;
  const off = document.createElement("canvas");
  off.width = w; off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.stage;
  g.fillRect(0, 0, w, h);

  // Editorial plate header
  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · AUDIO MASTER", 22, 14);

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
  const tAudio = engine.now();
  const live = engine.sampleLiveFrame(tAudio);
  const mode = wasm.get_mode();
  if (mode === 0) drawLoudnessStage(g, w, sh, { lufs: readLufs(), live, wipeX: effectiveWipe(), time: tAudio });
  else if (mode === 1) drawDenoiseStage(g, w, sh, { denoise: readDenoise(), live, wipeX: effectiveWipe(), time: tAudio });
  else if (mode === 2) drawSpaceStage(g, w, sh, { reverb: readReverb(), time: gF32()[G.TIME], pingPos, listenerPos, pingAge });
  else drawDeliveryStage(g, w, sh, { codec: readCodec(), time: gF32()[G.TIME], zoom: codecZoom, selectedChunk });
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `audio-master-stage-0${mode + 1}.png`);
}

function exportMasteredWav() {
  const tr = engine.track || getPresetTrack(1);
  const startIdx = Math.max(0, Math.floor(engine.loopStart * SAMPLE_RATE));
  const endIdx = Math.min(tr.left.length, Math.max(startIdx + 128, Math.floor(engine.loopEnd * SAMPLE_RATE)));
  const fullRange = startIdx === 0 && endIdx >= tr.left.length - 128;
  let wavBytes;
  if (fullRange) {
    wavBytes = engine.renderMasteredWav();
  } else {
    const slice = {
      name: tr.name,
      left: tr.left.subarray(startIdx, endIdx),
      right: tr.right.subarray(startIdx, endIdx),
      duration: (endIdx - startIdx) / SAMPLE_RATE,
      peaks: tr.peaks,
    };
    const tmp = new AudioMasterEngine(slice);
    tmp.setChain({ trimDb: engine.trimDb, normGainDb: engine.normGainDb, softLimit: engine.softLimit, bypass: engine.bypass });
    wavBytes = tmp.renderMasteredWav();
  }
  const blob = new Blob([wavBytes], { type: "audio/wav" });
  downloadBlob(blob, `audio-master-${formatClock(engine.loopEnd - engine.loopStart, false).replace(":", "m")}s-48khz.wav`);
}

async function copyComplianceJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic Audio Master",
    exportedAt: new Date().toISOString(),
    sampleRate: SAMPLE_RATE,
    source: engine.micActive ? "Live Microphone" : (engine.track?.name || "Preset"),
    loop: { start: +engine.loopStart.toFixed(3), end: +engine.loopEnd.toFixed(3) },
    snapshot: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Compliance JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "audio-master-compliance.json");
  return "Clipboard unavailable — downloaded compliance JSON.";
}

// ---- Local File & Live Mic Handlers ----
async function openLocalAudio(file) {
  if (!file) return;
  try {
    notice(`Decoding ${file.name}…`, 0);
    if (engine.micActive) await engine.toggleMic();
    localTrack = await decodeAudioFile(file);
    loadSourceTrack("local");
    notice(`Loaded ${localTrack.name} · ${formatClock(localTrack.duration)} · 48 kHz`);
  } catch (err) {
    notice(err && err.message ? err.message : "Could not decode audio file.");
  }
}

async function handleMicToggle() {
  const res = await engine.toggleMic();
  if (!res.ok) {
    notice(res.reason || "Microphone unavailable.");
    syncUi();
    return;
  }
  const srcSel = $("source");
  if (srcSel) {
    const micOpt = srcSel.querySelector('[value="mic"]');
    if (micOpt) micOpt.hidden = !res.active;
    srcSel.value = res.active ? "mic" : activeSourceKey;
  }
  notice(res.active ? "Live microphone active (input muted to prevent feedback)." : "Live microphone stopped.");
  syncUi();
}

// ---- Bind All DOM & Keyboard Controls ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("toggle")?.addEventListener("click", () => setInspector($("inspector").hidden));
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("reset")?.addEventListener("click", resetStudio);

  $("wipe-btn")?.addEventListener("click", () => {
    wipeEnabled = !wipeEnabled;
    if (wipeEnabled && (wipeTarget < 0.15 || wipeTarget > 0.85)) wipeTarget = 0.5;
    syncUi();
  });

  $("source")?.addEventListener("change", async (e) => {
    const val = e.target.value;
    if (val === "mic") {
      if (!engine.micActive) await handleMicToggle();
      return;
    }
    if (engine.micActive) await engine.toggleMic();
    loadSourceTrack(val);
  });

  $("open")?.addEventListener("click", () => $("file")?.click());
  $("file")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) openLocalAudio(f);
  });
  $("mic")?.addEventListener("click", handleMicToggle);

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect current stage settings and selected loop range.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 studio plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-wav")?.addEventListener("click", () => {
    try {
      exportMasteredWav();
      $("export")?.close();
      notice("Exported 48 kHz PCM16 mastered WAV.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyComplianceJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Primary dial + fine step buttons + Quiet mode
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
  for (const b of all("[data-target]")) {
    b.addEventListener("click", () => runAction("audio_lufs", 3, Number(b.dataset.target)));
  }
  $("lufs-norm")?.addEventListener("click", () => {
    const l = readLufs();
    runAction("audio_lufs", l.normalized ? 2 : 1, 0);
  });
  $("lufs-soft")?.addEventListener("click", () => runAction("audio_lufs", 4, 0));

  // Mode 1 controls
  $("dn-wiener")?.addEventListener("click", () => runAction("audio_denoise", 1, 0));
  $("dn-deess")?.addEventListener("click", () => runAction("audio_denoise", 2, 0));
  $("dn-declick")?.addEventListener("click", () => runAction("audio_denoise", 3, 0));
  $("dn-all")?.addEventListener("click", () => runAction("audio_denoise", 4, 0));
  $("dn-bypass")?.addEventListener("click", () => runAction("audio_denoise", 5, 0));
  $("dn-preset")?.addEventListener("change", (e) => runAction("audio_denoise", 6, Number(e.target.value)));
  $("dn-deess-thr")?.addEventListener("input", (e) => setParam(PARAM_IDS.deesser_threshold, Number(e.target.value)));
  $("dn-click-sig")?.addEventListener("input", (e) => setParam(PARAM_IDS.declick_sigma, Number(e.target.value)));

  // Mode 2 controls
  for (const b of all("[data-room]")) {
    b.addEventListener("click", () => {
      runAction("audio_reverb", 1, Number(b.dataset.room));
      configureDialForMode(2);
    });
  }
  $("reverb-ping")?.addEventListener("click", () => {
    pingAge = 0;
    runAction("audio_reverb", 2, 0);
    const rv = readReverb();
    engine.triggerPing(rv.rt60SetS, rv.hfDamping, pingPos.x, pingPos.y);
  });
  $("rv-damp")?.addEventListener("input", (e) => setParam(PARAM_IDS.reverb_damping, Number(e.target.value)));
  $("rv-wet")?.addEventListener("input", (e) => setParam(PARAM_IDS.reverb_wet, Number(e.target.value)));
  $("rv-predelay")?.addEventListener("input", (e) => setParam(PARAM_IDS.reverb_predelay, Number(e.target.value)));
  $("rv-er")?.addEventListener("input", (e) => setParam(PARAM_IDS.reverb_er_mix, Number(e.target.value)));

  // Mode 3 controls
  for (const b of all("[data-container]")) {
    b.addEventListener("click", () => runAction("audio_codec_pcm", 1, Number(b.dataset.container)));
  }
  for (const b of all("[data-signal]")) {
    b.addEventListener("click", () => runAction("audio_codec_pcm", 3, Number(b.dataset.signal)));
  }
  $("codec-tamper")?.addEventListener("click", () => {
    const c = readCodec();
    runAction("audio_codec_pcm", c.tamperInjected ? 4 : 2, 0);
  });

  // Footer transport + waveform trim
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("sound")?.addEventListener("click", async () => {
    const btn = $("sound");
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    try {
      const ok = await engine.setSound(!engine.soundEnabled);
      if (!ok && engine.soundEnabled) notice("Audio output is unavailable in this browser.");
    } catch {
      notice("Audio output is unavailable in this browser.");
    } finally {
      btn.disabled = false;
      syncUi();
    }
  });
  $("bypass")?.addEventListener("click", () => {
    engine.setChain({ bypass: !engine.bypass });
    syncUi();
    render(0.016);
  });

  $("timeline")?.addEventListener("input", () => {
    const tl = $("timeline");
    if (!tl) return;
    engine.seek(tl.value);
    const curEl = $("current");
    if (curEl) curEl.textContent = formatClock(engine.now());
    render(0.016);
  });
  $("trim")?.addEventListener("rangeinput", ({ detail }) => {
    setLoopRange(detail.start, detail.end, detail.side);
  });
  $("mark-in")?.addEventListener("click", () => setLoopRange(engine.now(), engine.loopEnd));
  $("mark-out")?.addEventListener("click", () => setLoopRange(engine.loopStart, engine.now()));
  $("clear")?.addEventListener("click", () => setLoopRange(0, engine.duration));

  // Drag-and-drop audio files anywhere on viewport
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
    if (file) openLocalAudio(file);
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === "m") { e.preventDefault(); $("sound")?.click(); }
    else if (k === "b") { e.preventDefault(); $("bypass")?.click(); }
    else if (k === "w" && currentMode <= 1) { e.preventDefault(); $("wipe-btn")?.click(); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "i") { e.preventDefault(); $("toggle")?.click(); }
    else if (k === "f") { e.preventDefault(); $("clean")?.click(); }
    else if (k === "escape") { setClean(false); }
    else if (k === "o") { e.preventDefault(); $("open")?.click(); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
    else if (k === "[") { e.preventDefault(); $("mark-in")?.click(); }
    else if (k === "]") { e.preventDefault(); $("mark-out")?.click(); }
    else if (k === "arrowleft") { e.preventDefault(); engine.seek(Math.max(0, engine.now() - 1)); }
    else if (k === "arrowright") { e.preventDefault(); engine.seek(Math.min(engine.duration, engine.now() + 1)); }
  });

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && engine.soundEnabled) engine.pause();
    syncUi();
  });
  new ResizeObserver(() => render(0.016)).observe($("stage"));
  bindScopeGestures();
}

// ---- Register Global MCP & Studio Bridges Before Async Boot ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  getState: snapshot,
  snapshot,
  callMcp,
  setMode,
  setParam,
  step,
  runAction,
  dispatch,
  setEdges,
  setReducedMotion,
  attachWasm,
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
  mcpTools: () => ({ app: "audio_master_studio", tools: TOOLS.map((t) => t.name) }),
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
    fetch("audio_master_studio.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load audio_master_studio.wasm (HTTP ${r.status})`);
      return r.arrayBuffer();
    }),
    loadControls().catch(() => null),
    ui.loadFonts(),
  ]);

  controlsReady = Boolean(ctrl);
  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.lufs_action(3, 1); // Default target: Streaming (-14 LUFS)
  wasm.lufs_action(1, 0); // Default Normalize ON so A/B Wipe immediately shows Raw vs Mastered!
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();
  loadSourceTrack(String(readLufs().sourceId));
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
  if (reducedMotion || qs.get("still") === "1") {
    engine.pause();
    wasm.set_run(0);
  }

  ready = true;
  syncEngineChain();
  syncUi();
  render(0.016);
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
