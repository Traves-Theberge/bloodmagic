// SPDX-License-Identifier: MIT
// FILM / DI · PostIndustrial Prestige 60 FPS DI Mastering & NLE Suite (Zero-Import Blood WASM #63)

import {
  CINEMA_LUTS,
  computeDaVinciScopes,
  generateCinemaPlate,
  applyDiGrade,
  drawScopesRack,
  drawCinemaMonitor,
  drawModeDeck,
  drawColorWheel,
} from "../components/cinema/di_scopes.js";
import { downloadBlob } from "../components/vision/vision_io.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["timeline", "springs", "render", "captions"];
const MODE_TITLES = [
  "01 / TIMELINE & TIMECODE",
  "02 / SPRINGS & CHOREOGRAPHY",
  "03 / FRAME RASTER & DI GRADE",
  "04 / KARAOKE CAPTIONS & DELIVER",
];
const DECK_TITLES = [
  "MULTI-TRACK NLE TIMELINE · bm_film_timeline",
  "SPRING CURVES, STAGGER & TRAUMA · bm_motion_spring",
  "RENDERRECEIPT & DI SIGNAL CHAIN · bm_frame_render",
  "KARAOKE CUE TIMELINE & CPS AUDIT · bm_subtitle_caption",
];
const RATES = ["29.97 DF", "60fps NDF", "24fps NDF", "59.94 DF"];
const EASES = ["Linear", "EaseIn", "EaseOut", "EaseInOut", "Hold"];
const OORS = ["Clamp", "FreezeFrame", "Loop"];
const REGIMES = ["Underdamped", "CriticallyDamped", "Overdamped"];
const ORIGINS = ["FromStart", "FromEnd", "FromCenter", "FromEdges", "GoldenSpiral"];
const BLENDS = ["Normal", "Multiply", "Screen", "Overlay", "Add"];
const SHAPES = ["Composite (5 cmds)", "FillChamferRect", "FillRoundedRect", "StrokeRing", "CapsuleLine"];
const PHASES = ["Pending", "Entering", "Active", "Exiting", "Done"];
const CLIP_NAMES = ["v0_hero_ramp", "v0_broll_xfade", "v1_precomp_title", "a0_score_stem", "c0_lower_third", "v0_outro_plate"];
const TRACK_TAGS = ["V0", "V1", "A0", "C0"];

const CUE_TEXTS = [
  ["Frame", "accurate", "SMPTE", "timecode", "drives", "every", "cut."],
  ["Nested", "precomps", "stay", "guarded", "against", "any", "infinite", "cycles."],
  ["Analytical", "SDF", "primitives", "composite", "with", "deterministic", "FNV-1a", "frame", "hashes."],
  ["Broadcast", "42-CPL", "captions", "stack", "without", "box", "overlap."],
];

const OFF = {
  T_CLIPS: 1024, T_REMAP: 1152, T_LAYERS: 1408, T_TC: 1600,
  S_POS: 3072, S_VEL: 3328, S_PATH_X: 3584, S_PATH_Y: 3776,
  S_STG_DEL: 3968, S_STG_PRG: 4032, S_SHK_X: 4096, S_SHK_Y: 4224,
  C_CUES: 8192, C_WORDS: 8448, C_BOXES: 9216,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  T_PRESET: 16, T_RATE: 17, T_PLAYHEAD: 18, T_EASE: 19, T_SPD_START: 20, T_SPD_END: 21,
  T_OOR: 22, T_CYCLE_INJ: 23, T_CYCLE_ERR: 24, T_NEST_DEPTH: 25, T_ACTIVE_CNT: 26,
  T_SRC_FRAME: 27, T_EDL_EVENTS: 28, T_EDL_WARPS: 29, T_OTIO_CLIPS: 30, T_OTIO_GAPS: 31,
  T_RIPPLE_OFF: 32, T_EVALS: 33,
  S_PRESET: 40, S_STIFF: 41, S_DAMP: 42, S_MASS: 43, S_ORIGIN: 44, S_TRAUMA: 45, S_SCRUB_T: 46,
  S_REGIME: 47, S_ZETA: 48, S_W0: 49, S_SETTLE_S: 50, S_OVERSHOOT: 51, S_CUR_POS: 52, S_CUR_VEL: 53,
  S_PATH_LEN: 54, S_PATH_ANG: 55, S_SHK_DX: 56, S_SHK_DY: 57, S_SHK_ROT: 58, S_STG_TOTAL: 59, S_EVALS: 60,
  R_PRESET: 64, R_BLEND: 65, R_SHAPE: 66, R_CHAMFER: 67, R_RADIUS: 68, R_RING_W: 69, R_OPACITY: 70,
  R_PHASE: 71, R_GRADIENT: 72, R_CMDS: 73, R_TOUCHED: 74, R_FNV_LO: 75, R_FNV_HI: 76, R_DETERM_OK: 77, R_EVALS: 78,
  C_PRESET: 88, C_FMT: 89, C_TIME_MS: 90, C_MAX_CPL: 91, C_MAX_LINES: 92, C_MAX_CPS: 93, C_WRAP_EN: 94,
  C_CONFORM: 95, C_SHIFT_MS: 96, C_CUE_CNT: 97, C_WORD_CNT: 98, C_ACTIVE_BOXES: 99, C_ACTIVE_CUE: 100,
  C_ACTIVE_WORD: 101, C_CPS_WARNS: 102, C_OVERLAPS: 103, C_MAX_LINE_LEN: 104, C_EVALS: 105,
};

const PARAM_IDS = {
  timeline_preset: 0, timeline_rate: 1, timeline_frame: 2, timeline_ease: 3,
  timeline_speed_start: 4, timeline_speed_end: 5, timeline_oor: 6, timeline_cycle_inject: 7,
  spring_preset: 10, spring_stiffness: 11, spring_damping: 12, spring_mass: 13,
  spring_origin: 14, spring_trauma: 15, spring_scrub_t: 16,
  render_preset: 20, render_blend: 21, render_shape: 22, render_chamfer: 23,
  render_radius: 24, render_ring_w: 25, render_opacity: 26, render_phase: 27, render_gradient: 28,
  caption_preset: 30, caption_format: 31, caption_time_ms: 32, caption_max_cpl: 33,
  caption_max_lines: 34, caption_max_cps: 35, caption_wrap_en: 36, caption_conform: 37,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Film Render Studio snapshot across all 4 cinema modules.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (timeline|springs|render|captions or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "timeline_action", description: "Run timeline action (1=+1f, 2=-1f, 3=jump_df, 4=toggle_cycle, 5=ripple, 6=toggle_df_60).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "spring_action", description: "Run spring action (1=underdamped, 2=critical, 3=overdamped, 4=trauma, 5=cycle_stagger, 6=replay).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "render_action", description: "Run frame render action (1=cycle_blend, 2=cycle_sdf, 3=verify_fnv1a, 4=nudge_phase, 5=toggle_grad).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "captions_action", description: "Run captions action (1=toggle_fmt, 2=toggle_wrap, 3=step_250ms, 4=overlap_peak, 5=conform, 6=shift).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset studio to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

// ---- Runtime State ----
let wasm = null;
let memory = null;
let basePtr = 0;
let fbPtr = 0;
let fbW = 160;
let fbH = 100;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let edges = "square";
let reducedMotion = false;

// DI Mastering State
let wipeEnabled = true;
let wipeX = 0.46;
let guidesEnabled = true;
let aspectId = "16:9";
let scopeLayout = "triple";
let activeDeck = "module";
let codecName = "PRORES 4444";

const diGrade = {
  lutIndex: 1, // Kodak 2383 Print default
  lift: { x: -0.08, y: 0.12, luma: 0.0 },
  gamma: { x: 0.05, y: -0.04, luma: 0.0 },
  gain: { x: 0.10, y: -0.08, luma: 0.0 },
  saturation: 1.05,
  contrast: 1.04,
  grain: 0.14,
  halation: 0.18,
  frame: 0,
};

// Reusable pixel buffers (zero GC churn at 60 FPS)
const PLATE_W = 160;
const PLATE_H = 90;
const plateRaw = new Uint8ClampedArray(PLATE_W * PLATE_H * 4);
const plateGraded = new Uint8ClampedArray(PLATE_W * PLATE_H * 4);
let wasmGraded = new Uint8ClampedArray(160 * 100 * 4);
let lastScopeData = null;

// Canvases & Interaction Hit Rects
const monitorCanvas = $("cinema-stage");
const scopesCanvas = $("scopes-canvas");
const deckCanvas = $("deck-canvas");
const wheelCanvases = {
  lift: $("wheel-lift"),
  gamma: $("wheel-gamma"),
  gain: $("wheel-gain"),
};

let monHit = { monitorRect: { x: 0, y: 0, w: 640, h: 360 }, wipePx: 300 };
let deckHit = {};
let draggingWipe = false;
let draggingDeck = false;
let noticeTimer = 0;

// 60 FPS Telemetry
let lastTs = 0;
let fpsEma = 60;
let frameTicks = 0;

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function hex64(hi, lo) { return "0x" + (hi >>> 0).toString(16).padStart(8, "0") + (lo >>> 0).toString(16).padStart(8, "0"); }
function pad2(n) { return String(n).padStart(2, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function f32(off, n) { return Array.from(new Float32Array(memory.buffer, basePtr + off, n)); }
function u32(off, n) { return Array.from(new Uint32Array(memory.buffer, basePtr + off, n)); }
function setText(id, text) { const el = $(id); if (el) el.textContent = text; }
function setVal(id, v) { const el = $(id); if (el && String(el.value) !== String(v)) el.value = v; }
function toggleClass(id, cls, on) { const el = $(id); if (el && el.classList) el.classList.toggle(cls, Boolean(on)); }

function setRangeFill(el) {
  if (!el) return;
  const min = Number(el.min);
  const max = Number(el.max);
  const val = Number(el.value);
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  el.style.setProperty("--at", `${pct}%`);
}

function notice(msg, ms = 3000) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = msg;
  el.hidden = !msg;
  if (msg && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---- WASM State Readers (100% compatible with original Film Render Studio #63) ----
function readTimeline() {
  const g = gU32();
  const tc = u32(OFF.T_TC, 8);
  const sep = tc[4] ? ";" : ":";
  const timecode = `${pad2(tc[0])}:${pad2(tc[1])}:${pad2(tc[2])}${sep}${pad2(tc[3])}`;
  const rawClips = u32(OFF.T_CLIPS, 24);
  const clips = [];
  for (let i = 0; i < 6; i++) {
    const flg = rawClips[i * 4 + 3];
    clips.push({
      id: i + 1, name: CLIP_NAMES[i], track: TRACK_TAGS[flg & 3],
      start: rawClips[i * 4], dur: rawClips[i * 4 + 1], srcIn: rawClips[i * 4 + 2],
      isPrecomp: ((flg >> 7) & 1) === 1,
    });
  }
  const actCnt = g[G.T_ACTIVE_CNT];
  const rawLay = u32(OFF.T_LAYERS, 32);
  const activeLayers = [];
  for (let i = 0; i < actCnt; i++) {
    const meta = rawLay[i * 4 + 3];
    activeLayers.push({
      clipId: rawLay[i * 4], srcFrame: rawLay[i * 4 + 1],
      opacity: +(rawLay[i * 4 + 2] / 1000).toFixed(2),
      track: TRACK_TAGS[meta & 3], nestDepth: (meta >> 4) & 15, isPrecomp: ((meta >> 12) & 1) === 1,
    });
  }
  return {
    preset: g[G.T_PRESET], rateId: g[G.T_RATE], rateName: RATES[g[G.T_RATE]] || RATES[0],
    dropFrame: tc[4] !== 0, playhead: g[G.T_PLAYHEAD], timecode,
    timeUs: tc[6] + tc[7] * 4294967296,
    easeId: g[G.T_EASE], easeName: EASES[g[G.T_EASE]] || "EaseInOut",
    speedStart: +(g[G.T_SPD_START] / 1000).toFixed(2),
    speedEnd: +(g[G.T_SPD_END] / 1000).toFixed(2),
    oorId: g[G.T_OOR], oorName: OORS[g[G.T_OOR]] || "Clamp",
    cycleInjected: g[G.T_CYCLE_INJ] !== 0,
    cycleGuarded: g[G.T_CYCLE_ERR] !== 0,
    nestDepth: g[G.T_NEST_DEPTH], heroSrcFrame: g[G.T_SRC_FRAME],
    edlEvents: g[G.T_EDL_EVENTS], edlWarps: g[G.T_EDL_WARPS],
    otioClips: g[G.T_OTIO_CLIPS], otioGaps: g[G.T_OTIO_GAPS],
    rippleOffset: g[G.T_RIPPLE_OFF],
    remapCurve: f32(OFF.T_REMAP, 64), clips, activeLayers, evals: g[G.T_EVALS],
  };
}

function readSprings() {
  const g = gU32(); const f = gF32();
  return {
    preset: g[G.S_PRESET], stiffness: +f[G.S_STIFF].toFixed(1), damping: +f[G.S_DAMP].toFixed(2),
    mass: +f[G.S_MASS].toFixed(2), originId: g[G.S_ORIGIN], originName: ORIGINS[g[G.S_ORIGIN]] || "GoldenSpiral",
    trauma: +f[G.S_TRAUMA].toFixed(2), scrubT: +f[G.S_SCRUB_T].toFixed(3),
    regimeId: g[G.S_REGIME], regimeName: REGIMES[g[G.S_REGIME]] || "Underdamped",
    zeta: +f[G.S_ZETA].toFixed(3), w0: +f[G.S_W0].toFixed(2),
    settleSec: +f[G.S_SETTLE_S].toFixed(2), peakOvershootPct: +(f[G.S_OVERSHOOT] * 100).toFixed(1),
    curPos: +f[G.S_CUR_POS].toFixed(3), curVel: +f[G.S_CUR_VEL].toFixed(3),
    pathLenPx: +f[G.S_PATH_LEN].toFixed(1), pathAngleDeg: +f[G.S_PATH_ANG].toFixed(1),
    shakeDx: +f[G.S_SHK_DX].toFixed(2), shakeDy: +f[G.S_SHK_DY].toFixed(2), shakeRotDeg: +f[G.S_SHK_ROT].toFixed(2),
    staggerTotalSec: +f[G.S_STG_TOTAL].toFixed(2),
    posCurve: f32(OFF.S_POS, 64), velCurve: f32(OFF.S_VEL, 64),
    pathX: f32(OFF.S_PATH_X, 48), pathY: f32(OFF.S_PATH_Y, 48),
    staggerDelays: f32(OFF.S_STG_DEL, 12), staggerProgs: f32(OFF.S_STG_PRG, 12),
    shakeX: f32(OFF.S_SHK_X, 32), shakeY: f32(OFF.S_SHK_Y, 32),
    evals: g[G.S_EVALS],
  };
}

function readRender() {
  const g = gU32(); const f = gF32();
  return {
    preset: g[G.R_PRESET], blendId: g[G.R_BLEND], blendName: BLENDS[g[G.R_BLEND]] || "Normal",
    shapeId: g[G.R_SHAPE], shapeName: SHAPES[g[G.R_SHAPE]] || SHAPES[0],
    chamferPx: g[G.R_CHAMFER], radiusPx: g[G.R_RADIUS], ringStrokePx: g[G.R_RING_W],
    opacity: +f[G.R_OPACITY].toFixed(2), phaseDeg: g[G.R_PHASE], gradient: g[G.R_GRADIENT] !== 0,
    width: fbW, height: fbH, commandsExecuted: g[G.R_CMDS], pixelsTouched: g[G.R_TOUCHED],
    fnv1aHash64: hex64(g[G.R_FNV_HI], g[G.R_FNV_LO]),
    deterministicVerified: g[G.R_DETERM_OK] !== 0,
    evals: g[G.R_EVALS],
  };
}

function readCaptions() {
  const g = gU32();
  const rawCues = u32(OFF.C_CUES, 32);
  const cues = [];
  for (let i = 0; i < g[G.C_CUE_CNT]; i++) {
    const flg = rawCues[i * 8 + 7];
    cues.push({
      index: i, startMs: rawCues[i * 8], endMs: rawCues[i * 8 + 1], chars: rawCues[i * 8 + 2],
      wordOffset: rawCues[i * 8 + 3], wordCount: rawCues[i * 8 + 4],
      align: ["start", "center", "end"][rawCues[i * 8 + 5]] || "center",
      linePct: rawCues[i * 8 + 6], topAnchored: (flg & 1) !== 0,
      cpsWarning: ((flg >> 1) & 1) !== 0, truncated: ((flg >> 2) & 1) !== 0,
      phase: PHASES[(flg >> 4) & 7] || "Pending",
      lines: (flg >> 8) & 15, maxLineLen: (flg >> 12) & 255,
      words: CUE_TEXTS[i] || [],
    });
  }
  const rawWords = u32(OFF.C_WORDS, 31 * 4);
  const words = [];
  for (let i = 0; i < 31; i++) {
    const cueIdx = rawWords[i * 4 + 2];
    const packed = rawWords[i * 4 + 3];
    const wOff = cues[cueIdx] ? cues[cueIdx].wordOffset : 0;
    const text = (CUE_TEXTS[cueIdx] && CUE_TEXTS[cueIdx][i - wOff]) || `w${i}`;
    words.push({
      index: i, text, cueIdx, startMs: rawWords[i * 4], endMs: rawWords[i * 4 + 1],
      progress: +((packed & 65535) / 1000).toFixed(2), active: ((packed >> 16) & 1) === 1,
    });
  }
  const rawBox = f32(OFF.C_BOXES, 6 * 8);
  const boxes = [];
  for (let i = 0; i < g[G.C_ACTIVE_BOXES]; i++) {
    const flg = Math.round(rawBox[i * 8 + 7]);
    boxes.push({
      cueIndex: Math.round(rawBox[i * 8]), x: +rawBox[i * 8 + 1].toFixed(1), y: +rawBox[i * 8 + 2].toFixed(1),
      w: +rawBox[i * 8 + 3].toFixed(1), h: +rawBox[i * 8 + 4].toFixed(1),
      cps: +rawBox[i * 8 + 5].toFixed(1), lines: Math.round(rawBox[i * 8 + 6]),
      topAnchored: (flg & 1) !== 0, cpsWarning: ((flg >> 1) & 1) !== 0, truncated: ((flg >> 2) & 1) !== 0,
    });
  }
  const activeWordObj = g[G.C_ACTIVE_WORD] < words.length ? words[g[G.C_ACTIVE_WORD]] : null;
  return {
    preset: g[G.C_PRESET], format: g[G.C_FMT] === 0 ? "WebVTT" : "SRT",
    timeMs: g[G.C_TIME_MS], maxCpl: g[G.C_MAX_CPL], maxLines: g[G.C_MAX_LINES],
    maxCps: g[G.C_MAX_CPS], wrapEnabled: g[G.C_WRAP_EN] !== 0,
    conform25: g[G.C_CONFORM] !== 0, shiftMs: g[G.C_SHIFT_MS],
    cueCount: g[G.C_CUE_CNT], wordCount: g[G.C_WORD_CNT],
    activeBoxCount: g[G.C_ACTIVE_BOXES], activeCue: g[G.C_ACTIVE_CUE],
    activeWordIndex: g[G.C_ACTIVE_WORD], activeWordText: activeWordObj ? activeWordObj.text : "--",
    cpsWarnings: g[G.C_CPS_WARNS], overlaps: g[G.C_OVERLAPS], maxLineLen: g[G.C_MAX_LINE_LEN],
    cues, words, boxes, evals: g[G.C_EVALS],
  };
}

function snapshot() {
  if (!wasm) return { ready: false };
  const g = gU32(); const f = gF32();
  const mode = wasm.get_mode();
  const lut = CINEMA_LUTS[diGrade.lutIndex] || CINEMA_LUTS[0];
  return {
    ready: true, studio: "film_render_studio", milestone: 63,
    mode, modeName: MODES[mode] || "timeline",
    frame: g[G.FRAME], running: g[G.RUN] !== 0, time: +f[G.TIME].toFixed(3),
    fps: +fpsEma.toFixed(1),
    hash: hex32(wasm.get_hash()), edges, reducedMotion,
    imports: importCount, exports: exportCount, wasmBytes,
    mcpCommands: g[G.MCP_CMDS], mcpCode: g[G.MCP_CODE],
    di: {
      lut: lut.id, aspect: aspectId, wipeEnabled, wipeX: +wipeX.toFixed(2),
      guidesEnabled, scopeLayout, codec: codecName,
      saturation: diGrade.saturation, contrast: diGrade.contrast, grain: diGrade.grain, halation: diGrade.halation,
    },
    timeline: readTimeline(), springs: readSprings(), render: readRender(), captions: readCaptions(),
  };
}

function setEdges(shape) {
  edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.edges = edges;
    for (const k of ["square", "chamfered", "rounded"]) {
      const btn = $(`btn-edge-${k}`);
      if (btn) btn.setAttribute("aria-pressed", String(k === edges));
    }
  }
  renderAll();
  return edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    setText("btn-motion", reducedMotion ? "Reduced" : "Live");
    const btn = $("btn-motion");
    if (btn) btn.setAttribute("aria-pressed", String(reducedMotion));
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
  syncDom(); renderAll();
  return ok;
}

function setMode(m) {
  if (!wasm) return 0;
  const idx = typeof m === "number" ? m : MODES.indexOf(String(m || "").toLowerCase());
  const out = wasm.set_mode(idx < 0 ? 0 : idx);
  syncDom(); renderAll();
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const h = wasm.step_studio(Number(dt) || 0.02);
  syncDom(); renderAll();
  return h;
}

function runAction(domain, act, arg) {
  if (!wasm) return null;
  if (domain === "timeline") wasm.timeline_action(act, arg || 0);
  else if (domain === "springs") wasm.spring_action(act, arg || 0);
  else if (domain === "render") wasm.render_action(act, arg || 0);
  else if (domain === "captions") wasm.captions_action(act, arg || 0);
  syncDom(); renderAll();
  return snapshot();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const g = gU32();
  if (action === "mode") wasm.set_mode(Number(payload) || 0);
  else if (action === "toggle_run") wasm.set_run(g[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") wasm.step_studio(Number(payload) || 0.02);
  else if (action === "reset") {
    wasm.init_studio(6300);
    resetDiGrade();
  }
  syncDom(); renderAll();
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
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "film_render_studio", version: "1.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {}; const name = p.name || ""; const a = p.arguments || {};
    if (name === "get_state") { wasm.mcp_exec(6, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "set_mode") { const idx = typeof a.mode === "number" ? a.mode : MODES.indexOf(String(a.mode || "").toLowerCase()); wasm.mcp_exec(7, idx < 0 ? 0 : idx, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "set_param") { const pid = resolveParamId(a.id); const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, Number(a.value)); result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] }; }
    else if (name === "timeline_action") { wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readTimeline()) }] }; }
    else if (name === "spring_action") { wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readSprings()) }] }; }
    else if (name === "render_action") { wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readRender()) }] }; }
    else if (name === "captions_action") { wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0)); result = { content: [{ type: "text", text: JSON.stringify(readCaptions()) }] }; }
    else if (name === "step") { wasm.mcp_exec(4, 0, Number(a.dt || 0.02)); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else if (name === "reset") { wasm.mcp_exec(5, 0, 0); result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] }; }
    else {
      wasm.mcp_exec(99, 0, 0);
      const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
      const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2);
      return e;
    }
  } else {
    const e = { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
    const o = $("mcp-out"); if (o) o.textContent = JSON.stringify(e, null, 2);
    return e;
  }
  syncDom(); renderAll();
  const resp = { jsonrpc: "2.0", id, result };
  const out = $("mcp-out"); if (out) out.textContent = JSON.stringify(resp, null, 2);
  return resp;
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
  basePtr = wasm.get_base_ptr();
  fbPtr = wasm.get_fb_ptr();
  fbW = wasm.get_fb_width();
  fbH = wasm.get_fb_height();
  wasmGraded = new Uint8ClampedArray(fbW * fbH * 4);
  wasm.init_studio(6300);
  return { importCount, exportCount, wasmBytes, fbW, fbH, exports: exportsList.map((e) => e.name) };
}

const api = {
  snapshot, setMode, step, dispatch, setParam, runAction,
  setEdges, setReducedMotion, listTools: () => TOOLS.slice(), callTool, callMcp, _attachWasm: attachWasm,
};
if (typeof globalThis !== "undefined") globalThis.__bloodmagic = api;
if (typeof window !== "undefined") window.__bloodmagic = api;

// ---- DI Color Grade Helpers ----
function resetDiGrade() {
  diGrade.lutIndex = 1;
  diGrade.lift = { x: -0.08, y: 0.12, luma: 0 };
  diGrade.gamma = { x: 0.05, y: -0.04, luma: 0 };
  diGrade.gain = { x: 0.10, y: -0.08, luma: 0 };
  diGrade.saturation = 1.05;
  diGrade.contrast = 1.04;
  diGrade.grain = 0.14;
  diGrade.halation = 0.18;
  syncGradeDom();
}

function setDeck(deck) {
  activeDeck = ["module", "grade", "deliver"].includes(deck) ? deck : "module";
  for (const id of ["module", "grade", "deliver"]) {
    const panel = $(`deck-${id}`);
    if (panel) panel.hidden = id !== activeDeck;
    const btn = $(`dtab-${id}`);
    if (btn) {
      btn.setAttribute("aria-selected", String(id === activeDeck));
      btn.setAttribute("aria-pressed", String(id === activeDeck));
    }
  }
  if (activeDeck === "grade") drawAllWheels();
}

function syncGradeDom() {
  setVal("ctl-di-lut", String(diGrade.lutIndex));
  setVal("ctl-di-lift-y", String(diGrade.lift.luma));
  setVal("ctl-di-gamma-y", String(diGrade.gamma.luma));
  setVal("ctl-di-gain-y", String(diGrade.gain.luma));
  setVal("ctl-di-sat", String(diGrade.saturation)); setText("v-di-sat", diGrade.saturation.toFixed(2));
  setVal("ctl-di-con", String(diGrade.contrast)); setText("v-di-con", diGrade.contrast.toFixed(2));
  setVal("ctl-di-grain", String(diGrade.grain)); setText("v-di-grain", `${Math.round(diGrade.grain * 100)}%`);
  setVal("ctl-di-hal", String(diGrade.halation)); setText("v-di-hal", `${Math.round(diGrade.halation * 100)}%`);
  for (const id of ["ctl-di-lift-y", "ctl-di-gamma-y", "ctl-di-gain-y", "ctl-di-sat", "ctl-di-con", "ctl-di-grain", "ctl-di-hal"]) {
    setRangeFill($(id));
  }
  drawAllWheels();
}

function drawAllWheels() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const key of ["lift", "gamma", "gain"]) {
    const cv = wheelCanvases[key];
    if (!cv) continue;
    const size = Math.max(72, Math.floor(cv.clientWidth || 96));
    if (cv.width !== Math.floor(size * dpr) || cv.height !== Math.floor(size * dpr)) {
      cv.width = Math.floor(size * dpr);
      cv.height = Math.floor(size * dpr);
    }
    const c2d = cv.getContext("2d");
    if (!c2d) continue;
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawColorWheel(c2d, size, size, diGrade[key]);
  }
}

// ---- DOM Sync ----
function syncDom() {
  if (!wasm || typeof document === "undefined") return;
  const g = gU32(); const f = gF32();
  const mode = wasm.get_mode();
  const running = g[G.RUN] !== 0 && !reducedMotion;

  const tl = readTimeline();
  const sp = readSprings();
  const rd = readRender();
  const cp = readCaptions();

  setText("mon-title", MODE_TITLES[mode]);
  setText("deck-title", DECK_TITLES[mode]);
  setText("ctl-title", MODE_TITLES[mode].replace(/^\d+\s*\/\s*/, ""));
  setText("mon-tc", tl.timecode);
  setText("clock-tc", tl.timecode);
  setText("b-hash", hex32(wasm.get_hash()));
  setText("b-wasm-stat", `${importCount} IMP · ${(wasmBytes / 1024).toFixed(1)} KB · ${exportCount} EXP`);
  setText("wasm-meta", `${importCount} IMP · ${fbW}×${fbH} FB · ${Math.round(fpsEma)} FPS`);

  // Play / Pause icon
  const runBtn = $("btn-run");
  if (runBtn) {
    runBtn.setAttribute("aria-label", running ? "Pause" : "Play");
    const use = runBtn.querySelector("use");
    if (use) use.setAttribute("href", running ? "#i-pause" : "#i-play");
  }

  // Mode tabs & control panels
  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) tab.setAttribute("aria-selected", String(i === mode));
    toggleClass(`grp-${i}`, "hidden", i !== mode);
  }

  // Monitor status stamp
  const stamp = $("mon-stamp");
  if (stamp) {
    if (mode === 0) {
      stamp.textContent = tl.cycleGuarded ? "CYCLIC GUARD TRIPPED" : `${tl.rateName} · DEPTH ${tl.nestDepth}`;
      stamp.dataset.tone = tl.cycleGuarded ? "fault" : "ok";
    } else if (mode === 1) {
      stamp.textContent = `${sp.regimeName.toUpperCase()} · ζ=${sp.zeta}`;
      stamp.dataset.tone = sp.trauma > 0.7 ? "warn" : "signal";
    } else if (mode === 2) {
      stamp.textContent = rd.deterministicVerified ? `WASM ${rd.width}×${rd.height} · FNV PASS` : "FNV MISMATCH";
      stamp.dataset.tone = rd.deterministicVerified ? "ok" : "fault";
    } else {
      stamp.textContent = `${cp.format} · ${cp.overlaps === 0 ? "0 OVERLAP" : `${cp.overlaps} OV`}`;
      stamp.dataset.tone = cp.cpsWarnings > 0 ? "warn" : "ok";
    }
  }

  // Deck badge hint
  const db = $("deck-badge");
  if (db) {
    if (mode === 0) { db.textContent = "DRAG TIMELINE PLAYHEAD"; db.dataset.tone = "signal"; }
    else if (mode === 1) { db.textContent = "DRAG SPRING CURVE t"; db.dataset.tone = "info"; }
    else if (mode === 2) { db.textContent = `FNV ${rd.fnv1aHash64.slice(0, 10)}`; db.dataset.tone = "ok"; }
    else { db.textContent = "DRAG CUE PLAYHEAD"; db.dataset.tone = "warn"; }
  }

  // Footer 4-module KPI strip
  setText("k0-v", `${tl.timecode} · ${tl.rateName}`);
  setText("k1-v", `${sp.regimeName} · ζ=${sp.zeta}`);
  setText("k2-v", `${rd.blendName} · ${rd.fnv1aHash64.slice(0, 10)}`);
  setText("k3-v", `${cp.format} · "${cp.activeWordText}"`);

  // Mode 0 inputs
  setVal("ctl-t-preset", String(g[G.T_PRESET]));
  setVal("ctl-t-rate", String(g[G.T_RATE]));
  setVal("ctl-t-frame", String(g[G.T_PLAYHEAD])); setText("v-t-frame", `${g[G.T_PLAYHEAD]} (${tl.timecode})`);
  setVal("ctl-t-ease", String(g[G.T_EASE]));
  setVal("ctl-t-oor", String(g[G.T_OOR]));
  setVal("ctl-t-s0", String(g[G.T_SPD_START])); setText("v-t-s0", `${tl.speedStart.toFixed(2)}x`);
  setVal("ctl-t-s1", String(g[G.T_SPD_END])); setText("v-t-s1", `${tl.speedEnd.toFixed(2)}x`);
  setText("btn-t-cycle", `Cycle: ${tl.cycleGuarded ? "TRIPPED" : "CLEAN"}`);
  toggleClass("btn-t-cycle", "fault", tl.cycleGuarded);

  // Mode 1 inputs
  setVal("ctl-s-preset", String(g[G.S_PRESET]));
  setVal("ctl-s-origin", String(g[G.S_ORIGIN]));
  setVal("ctl-s-k", String(Math.round(f[G.S_STIFF]))); setText("v-s-k", String(Math.round(f[G.S_STIFF])));
  setVal("ctl-s-c", String(f[G.S_DAMP].toFixed(1))); setText("v-s-c", f[G.S_DAMP].toFixed(1));
  setVal("ctl-s-m", String(f[G.S_MASS].toFixed(1))); setText("v-s-m", f[G.S_MASS].toFixed(1));
  setVal("ctl-s-tr", String(f[G.S_TRAUMA].toFixed(2))); setText("v-s-tr", f[G.S_TRAUMA].toFixed(2));
  setVal("ctl-s-t", String(f[G.S_SCRUB_T].toFixed(2))); setText("v-s-t", `${f[G.S_SCRUB_T].toFixed(2)} s`);

  // Mode 2 inputs
  setVal("ctl-r-preset", String(g[G.R_PRESET]));
  setVal("ctl-r-blend", String(g[G.R_BLEND]));
  setVal("ctl-r-shape", String(g[G.R_SHAPE]));
  setVal("ctl-r-ch", String(g[G.R_CHAMFER])); setText("v-r-ch", `${g[G.R_CHAMFER]} px`);
  setVal("ctl-r-rad", String(g[G.R_RADIUS])); setText("v-r-rad", `${g[G.R_RADIUS]} px`);
  setVal("ctl-r-rw", String(g[G.R_RING_W])); setText("v-r-rw", `${g[G.R_RING_W]} px`);
  setVal("ctl-r-op", String(f[G.R_OPACITY].toFixed(2))); setText("v-r-op", f[G.R_OPACITY].toFixed(2));
  setVal("ctl-r-ph", String(g[G.R_PHASE])); setText("v-r-ph", `${g[G.R_PHASE]}°`);
  setText("btn-r-grad", `Gradient: ${rd.gradient ? "ON" : "OFF"}`); toggleClass("btn-r-grad", "warn", rd.gradient);

  // Mode 3 inputs
  setVal("ctl-c-preset", String(g[G.C_PRESET]));
  setVal("ctl-c-fmt", String(g[G.C_FMT]));
  setVal("ctl-c-ms", String(g[G.C_TIME_MS])); setText("v-c-ms", `${g[G.C_TIME_MS]} ms`);
  setVal("ctl-c-cpl", String(g[G.C_MAX_CPL])); setText("v-c-cpl", String(g[G.C_MAX_CPL]));
  setVal("ctl-c-lines", String(g[G.C_MAX_LINES])); setText("v-c-lines", String(g[G.C_MAX_LINES]));
  setVal("ctl-c-cps", String(g[G.C_MAX_CPS])); setText("v-c-cps", String(g[G.C_MAX_CPS]));
  setText("btn-c-wrap", `42-CPL: ${cp.wrapEnabled ? "ON" : "OFF"}`); toggleClass("btn-c-wrap", "ok", cp.wrapEnabled);

  // Sync range bar fills
  for (const inp of all('input[type="range"]')) setRangeFill(inp);
}

// ---- Canvas Sizing & 60 FPS Render Pipeline ----
function sizeCanvas(cv) {
  if (!cv || !cv.parentElement) return null;
  const r = cv.parentElement.getBoundingClientRect();
  const w = Math.max(160, Math.floor(r.width));
  const h = Math.max(110, Math.floor(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
  }
  const c2d = cv.getContext("2d");
  if (!c2d) return null;
  c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx: c2d, w, h };
}

function renderAll() {
  if (!wasm || !memory) return;
  const g = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  const tl = readTimeline();
  const sp = readSprings();
  const rd = readRender();
  const cp = readCaptions();
  const lut = CINEMA_LUTS[diGrade.lutIndex] || CINEMA_LUTS[1];

  diGrade.frame = g[G.FRAME];
  setText("mon-tc", tl.timecode);
  setText("clock-tc", tl.timecode);
  if (mode === 2) setText("deck-badge", `FNV ${rd.fnv1aHash64.slice(0, 10)}`);

  // 1. Acquire source frame (Live WASM RGBA8 in Mode 2; procedural cinema plate synced to playhead/trauma in Modes 0/1/3)
  let rawSrc, gradedSrc, srcW, srcH;
  if (mode === 2) {
    rawSrc = new Uint8ClampedArray(memory.buffer, fbPtr, fbW * fbH * 4);
    applyDiGrade(rawSrc, wasmGraded, fbW, fbH, diGrade);
    gradedSrc = wasmGraded;
    srcW = fbW;
    srcH = fbH;
  } else {
    generateCinemaPlate(plateRaw, PLATE_W, PLATE_H, {
      time: f[G.TIME],
      playhead: tl.playhead,
      mode,
      preset: mode === 0 ? tl.preset : mode === 1 ? sp.preset : cp.preset,
      shakeX: mode === 1 ? sp.shakeDx : 0,
      shakeY: mode === 1 ? sp.shakeDy : 0,
    });
    applyDiGrade(plateRaw, plateGraded, PLATE_W, PLATE_H, diGrade);
    rawSrc = plateRaw;
    gradedSrc = plateGraded;
    srcW = PLATE_W;
    srcH = PLATE_H;
  }

  // 2. Compute live DaVinci scopes directly from the graded cinema frame!
  lastScopeData = computeDaVinciScopes(gradedSrc, srcW, srcH, 96, 64);

  // 3. Draw Wide 16:9 Reference Cinema Monitor
  const mon = sizeCanvas(monitorCanvas);
  if (mon) {
    monHit = drawCinemaMonitor(mon.ctx, mon.w, mon.h, {
      mode,
      rawRgba: rawSrc,
      gradedRgba: gradedSrc,
      srcW,
      srcH,
      wipeEnabled,
      wipeX,
      guidesEnabled,
      aspectId,
      lutShort: lut.short,
      codecShort: codecName,
      timecode: tl.timecode,
      rateName: tl.rateName,
      playhead: tl.playhead,
      fps: fpsEma,
      timeline: tl,
      springs: sp,
      render: rd,
      captions: cp,
    });
  }

  // 4. Draw Live DaVinci Optical Scopes Rack (RGB Parade + Luma Waveform + Broadcast Vectorscope)
  const scp = sizeCanvas(scopesCanvas);
  if (scp) {
    drawScopesRack(scp.ctx, scp.w, scp.h, lastScopeData, scopeLayout);
  }

  // 5. Draw Bottom Multi-Track NLE Timeline / Mode Telemetry Deck
  const dck = sizeCanvas(deckCanvas);
  if (dck) {
    deckHit = drawModeDeck(dck.ctx, dck.w, dck.h, {
      mode,
      timeline: tl,
      springs: sp,
      render: rd,
      captions: cp,
      lutShort: lut.short,
      grade: diGrade,
    });
  }

  if (activeDeck === "grade") drawAllWheels();
}

// ---- Pointer & Event Binding ----
function bindWheel(key) {
  const cv = wheelCanvases[key];
  if (!cv) return;
  let dragging = false;

  const updateFromEvent = (e) => {
    const r = cv.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width - 0.5) * 2.2;
    const ny = ((e.clientY - r.top) / r.height - 0.5) * 2.2;
    const mag = Math.hypot(nx, ny);
    const scale = mag > 1 ? 1 / mag : 1;
    diGrade[key].x = +(nx * scale).toFixed(3);
    diGrade[key].y = +(ny * scale).toFixed(3);
    renderAll();
  };

  cv.addEventListener("pointerdown", (e) => {
    dragging = true;
    cv.setPointerCapture(e.pointerId);
    updateFromEvent(e);
  });
  cv.addEventListener("pointermove", (e) => {
    if (dragging) updateFromEvent(e);
  });
  cv.addEventListener("pointerup", () => { dragging = false; });
  cv.addEventListener("pointercancel", () => { dragging = false; });
  cv.addEventListener("dblclick", () => {
    diGrade[key].x = 0; diGrade[key].y = 0; diGrade[key].luma = 0;
    syncGradeDom(); renderAll();
  });
}

function bindEvents() {
  window.addEventListener("resize", () => renderAll());

  // Mode tabs
  for (let i = 0; i < 4; i++) {
    $(`mode-${i}`)?.addEventListener("click", () => dispatch("mode", i));
  }

  // Console Sub-deck Tabs
  for (const id of ["module", "grade", "deliver"]) {
    $(`dtab-${id}`)?.addEventListener("click", () => setDeck(id));
  }

  // Scope Layout Segmented Controls
  for (const btn of all("[data-scope-layout]")) {
    btn.addEventListener("click", () => {
      scopeLayout = btn.dataset.scopeLayout || "triple";
      for (const b of all("[data-scope-layout]")) {
        b.setAttribute("aria-pressed", String(b === btn));
      }
      renderAll();
    });
  }

  // Header DI Controls
  $("ctl-di-lut")?.addEventListener("change", (e) => {
    diGrade.lutIndex = clamp(Number(e.target.value) || 0, 0, CINEMA_LUTS.length - 1);
    renderAll();
  });
  $("ctl-di-aspect")?.addEventListener("change", (e) => {
    aspectId = e.target.value || "16:9";
    renderAll();
  });
  $("btn-wipe")?.addEventListener("click", () => {
    wipeEnabled = !wipeEnabled;
    $("btn-wipe")?.setAttribute("aria-pressed", String(wipeEnabled));
    renderAll();
  });
  $("btn-guides")?.addEventListener("click", () => {
    guidesEnabled = !guidesEnabled;
    $("btn-guides")?.setAttribute("aria-pressed", String(guidesEnabled));
    renderAll();
  });
  $("btn-focus")?.addEventListener("click", () => {
    const on = !document.body.classList.contains("clean");
    document.body.classList.toggle("clean", on);
    $("btn-focus")?.setAttribute("aria-pressed", String(on));
    renderAll();
  });
  $("btn-about")?.addEventListener("click", () => $("about-dlg")?.showModal());
  $("deliver-btn")?.addEventListener("click", () => $("deliver-dlg")?.showModal());

  // Edge Geometry & Motion
  for (const k of ["square", "chamfered", "rounded"]) {
    $(`btn-edge-${k}`)?.addEventListener("click", () => setEdges(k));
  }
  $("btn-motion")?.addEventListener("click", () => setReducedMotion(!reducedMotion));

  // Footer Transport
  $("btn-run")?.addEventListener("click", () => dispatch("toggle_run"));
  $("btn-prev-f")?.addEventListener("click", () => runAction("timeline", 2, 0));
  $("btn-step")?.addEventListener("click", () => {
    if (wasm && wasm.get_mode() === 0) runAction("timeline", 1, 1);
    else dispatch("step", 0.02);
  });
  $("btn-reset")?.addEventListener("click", () => dispatch("reset"));

  // Interactive A/B Wipe Drag on Cinema Monitor
  if (monitorCanvas) {
    const updateWipe = (e) => {
      const r = monitorCanvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const m = monHit.monitorRect || { x: 0, w: r.width };
      wipeX = clamp((x - m.x) / Math.max(1, m.w), 0.05, 0.95);
      if (!wipeEnabled) {
        wipeEnabled = true;
        $("btn-wipe")?.setAttribute("aria-pressed", "true");
      }
      renderAll();
    };
    monitorCanvas.addEventListener("pointerdown", (e) => {
      draggingWipe = true;
      monitorCanvas.setPointerCapture(e.pointerId);
      updateWipe(e);
    });
    monitorCanvas.addEventListener("pointermove", (e) => { if (draggingWipe) updateWipe(e); });
    monitorCanvas.addEventListener("pointerup", () => { draggingWipe = false; });
    monitorCanvas.addEventListener("pointercancel", () => { draggingWipe = false; });
  }

  // Interactive Scrubbing on Bottom NLE / Springs / Captions Deck
  if (deckCanvas) {
    const scrubDeck = (e) => {
      if (!wasm || !deckHit.scrubRect) return;
      const r = deckCanvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const sr = deckHit.scrubRect;
      const u = clamp((x - sr.x) / Math.max(1, sr.w), 0, 1);
      const mode = wasm.get_mode();
      if (mode === 0) setParam("timeline_frame", Math.round(u * (deckHit.maxF || 360)));
      else if (mode === 1) setParam("spring_scrub_t", +(u * (deckHit.maxT || 2.0)).toFixed(2));
      else if (mode === 3) setParam("caption_time_ms", Math.round(u * (deckHit.maxMs || 8000)));
    };
    deckCanvas.addEventListener("pointerdown", (e) => {
      draggingDeck = true;
      deckCanvas.setPointerCapture(e.pointerId);
      scrubDeck(e);
    });
    deckCanvas.addEventListener("pointermove", (e) => { if (draggingDeck) scrubDeck(e); });
    deckCanvas.addEventListener("pointerup", () => { draggingDeck = false; });
    deckCanvas.addEventListener("pointercancel", () => { draggingDeck = false; });
  }

  // Bind 3-Way DaVinci Color Wheels & DI Sliders
  bindWheel("lift");
  bindWheel("gamma");
  bindWheel("gain");
  $("rst-lift")?.addEventListener("click", () => { diGrade.lift = { x: 0, y: 0, luma: 0 }; syncGradeDom(); renderAll(); });
  $("rst-gamma")?.addEventListener("click", () => { diGrade.gamma = { x: 0, y: 0, luma: 0 }; syncGradeDom(); renderAll(); });
  $("rst-gain")?.addEventListener("click", () => { diGrade.gain = { x: 0, y: 0, luma: 0 }; syncGradeDom(); renderAll(); });

  $("ctl-di-lift-y")?.addEventListener("input", (e) => { diGrade.lift.luma = Number(e.target.value); setRangeFill(e.target); renderAll(); });
  $("ctl-di-gamma-y")?.addEventListener("input", (e) => { diGrade.gamma.luma = Number(e.target.value); setRangeFill(e.target); renderAll(); });
  $("ctl-di-gain-y")?.addEventListener("input", (e) => { diGrade.gain.luma = Number(e.target.value); setRangeFill(e.target); renderAll(); });
  $("ctl-di-sat")?.addEventListener("input", (e) => { diGrade.saturation = Number(e.target.value); syncGradeDom(); renderAll(); });
  $("ctl-di-con")?.addEventListener("input", (e) => { diGrade.contrast = Number(e.target.value); syncGradeDom(); renderAll(); });
  $("ctl-di-grain")?.addEventListener("input", (e) => { diGrade.grain = Number(e.target.value); syncGradeDom(); renderAll(); });
  $("ctl-di-hal")?.addEventListener("input", (e) => { diGrade.halation = Number(e.target.value); syncGradeDom(); renderAll(); });

  $("btn-di-reset")?.addEventListener("click", () => { resetDiGrade(); renderAll(); });
  $("btn-di-cine")?.addEventListener("click", () => {
    diGrade.lutIndex = 4;
    diGrade.lift = { x: -0.22, y: 0.28, luma: -0.04 };
    diGrade.gamma = { x: 0.08, y: -0.08, luma: 0.02 };
    diGrade.gain = { x: 0.24, y: -0.20, luma: 0.06 };
    diGrade.saturation = 1.18;
    diGrade.contrast = 1.14;
    diGrade.grain = 0.20;
    diGrade.halation = 0.30;
    syncGradeDom(); renderAll();
  });
  $("btn-di-noir")?.addEventListener("click", () => {
    diGrade.lutIndex = 5;
    diGrade.lift = { x: 0, y: 0, luma: -0.06 };
    diGrade.gamma = { x: 0, y: 0, luma: -0.04 };
    diGrade.gain = { x: 0, y: 0, luma: 0.14 };
    diGrade.contrast = 1.32;
    diGrade.grain = 0.34;
    syncGradeDom(); renderAll();
  });

  // Codec select
  $("ctl-codec")?.addEventListener("change", (e) => {
    codecName = e.target.value || "PRORES 4444";
    renderAll();
  });

  // All 4 WASM Module Controls
  const bind = (id, key) => $(id)?.addEventListener("input", (e) => setParam(key, Number(e.target.value)));
  const bindSel = (id, key) => $(id)?.addEventListener("change", (e) => setParam(key, Number(e.target.value)));

  // Mode 0
  bindSel("ctl-t-preset", "timeline_preset"); bindSel("ctl-t-rate", "timeline_rate");
  bind("ctl-t-frame", "timeline_frame"); bindSel("ctl-t-ease", "timeline_ease");
  bindSel("ctl-t-oor", "timeline_oor"); bind("ctl-t-s0", "timeline_speed_start"); bind("ctl-t-s1", "timeline_speed_end");
  $("btn-t-rate")?.addEventListener("click", () => runAction("timeline", 6, 0));
  $("btn-t-df")?.addEventListener("click", () => runAction("timeline", 3, 0));
  $("btn-t-prev")?.addEventListener("click", () => runAction("timeline", 2, 0));
  $("btn-t-next")?.addEventListener("click", () => runAction("timeline", 1, 1));
  $("btn-t-cycle")?.addEventListener("click", () => runAction("timeline", 4, 0));
  $("btn-t-ripple")?.addEventListener("click", () => runAction("timeline", 5, 0));

  // Mode 1
  bindSel("ctl-s-preset", "spring_preset"); bindSel("ctl-s-origin", "spring_origin");
  bind("ctl-s-k", "spring_stiffness"); bind("ctl-s-c", "spring_damping");
  bind("ctl-s-m", "spring_mass"); bind("ctl-s-tr", "spring_trauma"); bind("ctl-s-t", "spring_scrub_t");
  $("btn-s-under")?.addEventListener("click", () => runAction("springs", 1, 0));
  $("btn-s-crit")?.addEventListener("click", () => runAction("springs", 2, 0));
  $("btn-s-over")?.addEventListener("click", () => runAction("springs", 3, 0));
  $("btn-s-shake")?.addEventListener("click", () => runAction("springs", 4, 0));
  $("btn-s-orig")?.addEventListener("click", () => runAction("springs", 5, 0));
  $("btn-s-replay")?.addEventListener("click", () => runAction("springs", 6, 0));

  // Mode 2
  bindSel("ctl-r-preset", "render_preset"); bindSel("ctl-r-blend", "render_blend");
  bindSel("ctl-r-shape", "render_shape"); bind("ctl-r-ch", "render_chamfer");
  bind("ctl-r-rad", "render_radius"); bind("ctl-r-rw", "render_ring_w");
  bind("ctl-r-op", "render_opacity"); bind("ctl-r-ph", "render_phase");
  $("btn-r-blend")?.addEventListener("click", () => runAction("render", 1, 0));
  $("btn-r-shape")?.addEventListener("click", () => runAction("render", 2, 0));
  $("btn-r-det")?.addEventListener("click", () => runAction("render", 3, 0));
  $("btn-r-grad")?.addEventListener("click", () => runAction("render", 5, 0));

  // Mode 3
  bindSel("ctl-c-preset", "caption_preset"); bindSel("ctl-c-fmt", "caption_format");
  bind("ctl-c-ms", "caption_time_ms"); bind("ctl-c-cpl", "caption_max_cpl");
  bind("ctl-c-lines", "caption_max_lines"); bind("ctl-c-cps", "caption_max_cps");
  $("btn-c-wrap")?.addEventListener("click", () => runAction("captions", 2, 0));
  $("btn-c-fmt")?.addEventListener("click", () => runAction("captions", 1, 0));
  $("btn-c-stack")?.addEventListener("click", () => runAction("captions", 4, 0));
  $("btn-c-step")?.addEventListener("click", () => runAction("captions", 3, 0));
  $("btn-c-conf")?.addEventListener("click", () => runAction("captions", 5, 0));
  $("btn-c-shift")?.addEventListener("click", () => runAction("captions", 6, 0));

  // MCP JSON-RPC Bridge
  $("mcp-send")?.addEventListener("click", () => callMcp($("mcp-in").value));
  $("mcp-init")?.addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }));
  $("mcp-list")?.addEventListener("click", () => callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }));

  // Deliver Dialog Exports
  $("exp-still")?.addEventListener("click", () => {
    if (!monitorCanvas) return;
    monitorCanvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `film-di-master-${readTimeline().timecode.replace(/[:;]/g, "-")}.png`);
      $("deliver-dlg")?.close();
      notice("Exported graded reference still PNG");
    }, "image/png");
  });
  $("exp-edl")?.addEventListener("click", () => {
    const tl = readTimeline();
    const lines = [
      `TITLE: BLOODMAGIC_FILM_DI_MASTER`,
      `FCM: ${tl.dropFrame ? "DROP FRAME" : "NON-DROP FRAME"}`,
      "",
      ...tl.clips.map((c, idx) =>
        `${String(idx + 1).padStart(3, "0")}  ${c.name.slice(0, 8).toUpperCase().padEnd(8)} ${c.track.padEnd(4)} C        ${String(c.srcIn).padStart(6, "0")} ${String(c.srcIn + c.dur).padStart(6, "0")} ${String(c.start).padStart(6, "0")} ${String(c.start + c.dur).padStart(6, "0")}`
      ),
    ];
    downloadBlob(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }), "film-di-master.edl");
    $("deliver-dlg")?.close();
    notice("Downloaded CMX 3600 EDL cut list");
  });
  $("exp-json")?.addEventListener("click", async () => {
    const text = JSON.stringify(snapshot(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      notice("Copied RenderReceipt & DI JSON to clipboard");
    } catch {
      downloadBlob(new Blob([text], { type: "application/json" }), "film-di-receipt.json");
      notice("Downloaded RenderReceipt & DI JSON");
    }
    $("deliver-dlg")?.close();
  });

  // Keyboard Shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    if (e.key >= "1" && e.key <= "4") dispatch("mode", Number(e.key) - 1);
    else if (e.key === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (e.key === ",") runAction("timeline", 2, 0);
    else if (e.key === ".") {
      if (wasm && wasm.get_mode() === 0) runAction("timeline", 1, 1);
      else dispatch("step", 0.02);
    }
    else if (e.key === "w" || e.key === "W") $("btn-wipe")?.click();
    else if (e.key === "g" || e.key === "G") $("btn-guides")?.click();
    else if (e.key === "f" || e.key === "F") $("btn-focus")?.click();
    else if (e.key === "Escape" && document.body.classList.contains("clean")) $("btn-focus")?.click();
    else if (e.key === "r" || e.key === "R") dispatch("reset");
    else if (e.key === "?") $("about-dlg")?.showModal();
  });
}

// ---- 60 FPS Main Loop ----
function frame(ts) {
  const dtMs = lastTs ? Math.max(1, ts - lastTs) : 16.667;
  lastTs = ts;
  const instFps = clamp(1000 / dtMs, 1, 144);
  fpsEma = fpsEma * 0.9 + instFps * 0.1;
  const dt = clamp(dtMs / 1000, 0.004, 0.05);

  if (wasm) {
    if (!reducedMotion) wasm.step_studio(dt);
    renderAll();
    frameTicks++;
    if ((frameTicks % 6) === 0) syncDom();
  }
  requestAnimationFrame(frame);
}

async function boot() {
  bindEvents();
  const qs = new URLSearchParams(window.location.search);
  const qEdges = qs.get("edges"); if (qEdges) setEdges(qEdges);
  if (qs.get("reduced") === "1") setReducedMotion(true);

  if (typeof StudioUI !== "undefined" && typeof StudioUI.loadFonts === "function") {
    StudioUI.loadFonts().then(() => renderAll());
  }

  try {
    const resp = await fetch("film_render_studio.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    attachWasm(await resp.arrayBuffer());
    const urlMode = qs.get("mode");
    if (urlMode !== null && /^[0-3]$/.test(urlMode)) wasm.set_mode(Number(urlMode));
    if (reducedMotion) wasm.set_run(0);

    syncGradeDom();
    syncDom();
    renderAll();

    const out = $("mcp-out");
    if (out) {
      out.textContent = JSON.stringify({
        ready: true, protocolVersion: "2024-11-05", studio: "film_render_studio",
        tools: TOOLS.map((x) => x.name),
      }, null, 2);
    }
    requestAnimationFrame(frame);
  } catch (err) {
    const el = $("err");
    if (el) {
      el.style.display = "block";
      el.textContent = `WASM boot failed: ${err && err.message ? err.message : String(err)}`;
    }
  }
}

if (typeof window !== "undefined" && typeof fetch === "function") boot();
