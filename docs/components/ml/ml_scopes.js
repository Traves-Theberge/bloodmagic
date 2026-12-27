// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D On-Device Neural Inference & Edge ML Scopes (0px square plates, zero-dependency ES2022)

import "../agent-bridge.js";

export const PAL = {
  bed: "#050607",
  stage: "#050607",
  face: "#0e1012",
  raised: "#1b1e21",
  rule: "#303539",
  edge: "#687175",
  ink: "#f3f2eb",
  secondary: "#c5cbcb",
  muted: "#9da7aa",
  signal: "#ff713d",
  info: "#9ccbdb",
  ok: "#9bd8b2",
  warn: "#f6cb73",
  fault: "#ff8176",
  focus: "#f3f2eb",
};

const FONT_COND = '"IBM Plex Sans Condensed", "Inter", sans-serif';
const FONT_SANS = '"Inter", "IBM Plex Sans Condensed", sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

const SCHEMES = ["Q8_0", "Q4_0", "Q4_K"];
const SCHEME_FORMULAS = [
  "Q8_0: q=round(w/s), s=max|w|/127 (34B/32W)",
  "Q4_0: q=round(w/s), 4b sym [-8..7] (18B/32W)",
  "Q4_K: q=round((w-m)/s), 4b asym (19B/32W)",
];
const SCHEME_BLK_BYTES = [34, 18, 19];
const VOCAB = [
  "open", "play", "stop", "dim", "set", "lock", "mute", "call",
  "next", "temp", "scan", "ping", "sync", "cast", "wait", "none",
];
const VAD_NAMES = ["Silence", "SpeechStart", "Speech", "Hangover", "Committed"];
const VAD_COLS = [PAL.rule, PAL.warn, PAL.signal, PAL.info, PAL.ok];
const ROPE_COLS = [PAL.signal, PAL.warn, PAL.ok, PAL.info];
const ROPE_FREQS = ["1.00", "0.32", "0.10", "0.03"];

const G = {
  Q_SCHEME: 16, A_TEMP: 18, A_TOPP: 19, KV_WIN: 20, VAD_THRESH: 21,
  LORA_RANK: 22, CALIB_TEMP: 23, PREC_FLOOR: 24,
  Q_SQNR: 32, Q_RMSE: 33, Q_RATIO: 34, Q_MAXERR: 35, Q_RMS_OUT: 36, Q_SWI_OUT: 37, Q_BYTES: 38,
  A_SEQ_POS: 40, A_EVICTED: 41, A_ENTROPY: 42, A_PPL: 43, A_SAMPLED: 44, A_TOP_PROB: 45, A_NUC_K: 46, A_ROPE_PH: 47,
  V_STATE: 48, V_RMS_DB: 49, V_PITCH_HZ: 50, V_PROB: 51, V_COMMITS: 52, V_SPEECH_MS: 53, V_HEAD: 54, V_HANG: 55,
  L_ECE_RAW: 56, L_ECE_CAL: 57, L_NLL_RAW: 58, L_NLL_CAL: 59, L_REC90: 60, L_REC95: 61, L_PARAM_PCT: 62, L_DELTA_NRM: 63,
};

const FIELD_STOPS = [
  [0.00, 5, 6, 7],
  [0.18, 14, 24, 34],
  [0.40, 34, 78, 104],
  [0.62, 156, 203, 219],
  [0.80, 246, 203, 115],
  [0.93, 255, 113, 61],
  [1.00, 243, 242, 235],
];

const FIELD_LUT = new Array(256);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let s0 = FIELD_STOPS[0];
  let s1 = FIELD_STOPS[FIELD_STOPS.length - 1];
  for (let k = 0; k < FIELD_STOPS.length - 1; k++) {
    if (t >= FIELD_STOPS[k][0] && t <= FIELD_STOPS[k + 1][0]) {
      s0 = FIELD_STOPS[k];
      s1 = FIELD_STOPS[k + 1];
      break;
    }
  }
  const span = Math.max(1e-6, s1[0] - s0[0]);
  const f = (t - s0[0]) / span;
  const r = Math.round(s0[1] + (s1[1] - s0[1]) * f);
  const g = Math.round(s0[2] + (s1[2] - s0[2]) * f);
  const b = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  FIELD_LUT[i] = `rgb(${r},${g},${b})`;
}

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const clamp = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
};
const px = (v) => Math.round(fin(v, 0)) + 0.5;

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function fieldColor(t) {
  const idx = clamp(Math.round(clamp(t, 0, 1) * 255), 0, 255);
  return FIELD_LUT[idx];
}

function divergeColor(v) {
  const x = clamp(v, -1, 1);
  if (x >= 0) {
    const r = Math.round(5 + (255 - 5) * x);
    const g = Math.round(6 + (113 - 6) * x);
    const b = Math.round(7 + (61 - 7) * x);
    return `rgb(${r},${g},${b})`;
  }
  const k = -x;
  const r = Math.round(5 + (156 - 5) * k);
  const g = Math.round(6 + (203 - 6) * k);
  const b = Math.round(7 + (219 - 7) * k);
  return `rgb(${r},${g},${b})`;
}

function getPointer(state) {
  const p = state && (state.pointer || state.hover || state.ptr || state.mouse);
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  if (p.inside === false) return null;
  return p;
}

function inRect(p, r) {
  return Boolean(p && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
}

function fitText(ctx, text, maxW) {
  if (text == null || maxW <= 6) return "";
  const s = String(text);
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? s.slice(0, lo) + "…" : "";
}

function drawHeaderBar(ctx, w, title, compactTitle, badges = []) {
  const hh = 24;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(0, 0, w, hh);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, px(hh));
  ctx.lineTo(w, px(hh));
  ctx.stroke();

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(0, 0, 3, hh);

  const narrow = w < 560;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10.5 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(40, w - 18)), 10, hh * 0.5 + 0.5);

  let rx = w - 6;
  ctx.font = `600 ${narrow ? 8.2 : 9}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(titleW + 16, narrow ? 104 : 220));
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
    if (rx - bw < minLeft) break;
    const bx = Math.round(rx - bw);
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(bx, 4, bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, 4.5, bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, bx + bw * 0.5, hh * 0.5 + 0.5);
    rx = bx - 5;
  }
  return hh;
}

function drawPlate(ctx, x, y, w, h, title, rightText = "", rightColor = PAL.muted, borderCol = PAL.rule) {
  const rx = Math.round(fin(x));
  const ry = Math.round(fin(y));
  const rw = Math.max(12, Math.round(fin(w, 12)));
  const rh = Math.max(12, Math.round(fin(h, 12)));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = title || rightText ? 19 : 0;
  if (th) {
    ctx.fillStyle = PAL.face;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, th);
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + th + 0.5);
    ctx.lineTo(rx + rw - 1, ry + th + 0.5);
    ctx.stroke();

    ctx.textBaseline = "middle";
    let rightW = 0;
    let drawRight = false;
    if (rightText && rw >= 130) {
      ctx.font = `600 8.3px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.52) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.3px ${FONT_COND}`;
      const maxTitleW = Math.max(20, rw - 14 - (drawRight ? rightW + 10 : 0));
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `600 8.3px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
    }
  }
  return {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    innerX: rx + 1,
    innerY: ry + th + 1,
    innerW: Math.max(8, rw - 2),
    innerH: Math.max(8, rh - th - 2),
  };
}

function drawGrid(ctx, x, y, w, h, cols, rows) {
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < cols; i++) {
    const gx = px(x + (i / cols) * w);
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let j = 1; j < rows; j++) {
    const gy = px(y + (j / rows) * h);
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left", h = 14) {
  ctx.font = `600 8.2px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = Math.round(fin(bx));
  const ry = Math.round(fin(y));
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, bw, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, h - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rx + bw * 0.5, ry + h * 0.5 + 0.5);
  return { x: rx, y: ry, w: bw, h };
}

function drawPolyRing(ctx, cx, cy, r, sides = 32) {
  if (r <= 0.5) return;
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const vx = fin(cx + Math.cos(a) * r);
    const vy = fin(cy + Math.sin(a) * r);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawPolyline(ctx, pts, color, width = 1.5, dashed = false) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  }
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
  ctx.restore();
}

function unpackGlobals(state) {
  if (state && state.memory && Number.isFinite(state.basePtr)) {
    const buf = state.memory.buffer || state.memory;
    return {
      u: new Uint32Array(buf, state.basePtr, 64),
      f: new Float32Array(buf, state.basePtr, 64),
    };
  }
  return null;
}

// ============================================================================
// STAGE 0: BLOCK-32 QUANTIZATION, RMSNORM + SWIGLU & ERROR BUDGET
// ============================================================================
function buildQuantFallback(scheme) {
  const fp = new Float32Array(256);
  const dq = new Float32Array(256);
  const er = new Float32Array(256);
  const scales = new Float32Array(16);
  const rms = new Float32Array(64);
  const swi = new Float32Array(64);
  const levels = scheme === 0 ? 127 : 7;
  for (let b = 0; b < 8; b++) {
    let maxAbs = 1e-4;
    let minV = 1e9;
    let maxV = -1e9;
    for (let j = 0; j < 32; j++) {
      const idx = b * 32 + j;
      const w = Math.sin(idx * 0.27 + b * 0.8) * 1.35 + Math.cos(idx * 0.71) * 0.55;
      fp[idx] = w;
      if (Math.abs(w) > maxAbs) maxAbs = Math.abs(w);
      if (w < minV) minV = w;
      if (w > maxV) maxV = w;
    }
    if (scheme === 2) {
      const s = Math.max(1e-4, (maxV - minV) / 15);
      scales[b] = s;
      scales[8 + b] = minV;
      for (let j = 0; j < 32; j++) {
        const idx = b * 32 + j;
        const q = clamp(Math.round((fp[idx] - minV) / s), 0, 15);
        dq[idx] = minV + q * s;
        er[idx] = Math.abs(fp[idx] - dq[idx]);
      }
    } else {
      const s = maxAbs / levels;
      scales[b] = s;
      scales[8 + b] = 0;
      for (let j = 0; j < 32; j++) {
        const idx = b * 32 + j;
        const q = clamp(Math.round(fp[idx] / s), -levels - (scheme === 1 ? 1 : 0), levels);
        dq[idx] = q * s;
        er[idx] = Math.abs(fp[idx] - dq[idx]);
      }
    }
  }
  for (let i = 0; i < 64; i++) {
    const x = (i / 63) * 4.4 - 2.2;
    rms[i] = Math.tanh(x * 0.85) * 1.45;
    const silu = x / (1 + Math.exp(-x));
    swi[i] = silu * (0.65 + 0.35 * Math.cos(i * 0.22));
  }
  const cmp = new Float32Array([
    42.8, 0.0068, 3.76, 272,
    18.9, 0.0982, 7.11, 144,
    22.4, 0.0655, 6.74, 152,
  ]);
  return { fp, dq, er, rms, swi, scales, cmp };
}

function normalizeQuantState(state) {
  const s = state || {};
  const g = unpackGlobals(s);
  const scheme = clamp(s.scheme ?? s.qScheme ?? (g ? g.u[G.Q_SCHEME] : 2), 0, 2) | 0;
  const blockIdx = clamp(s.blockIdx ?? s.block ?? 0, 0, 7) | 0;
  const errZoom = clamp(s.errZoom ?? s.residualGain ?? 1.6, 0.5, 6.0);

  let fp = s.fp;
  let dq = s.dq;
  let er = s.er;
  let rms = s.rms;
  let swi = s.swi;
  let scales = s.scales;
  let cmp = s.cmp;

  if (!fp && s.memory && Number.isFinite(s.quantPtr)) {
    const buf = s.memory.buffer || s.memory;
    const p = s.quantPtr;
    fp = new Float32Array(buf, p, 256);
    dq = new Float32Array(buf, p + 1024, 256);
    er = new Float32Array(buf, p + 2048, 256);
    rms = new Float32Array(buf, p + 3072, 64);
    swi = new Float32Array(buf, p + 3328, 64);
    scales = new Float32Array(buf, p + 3584, 16);
    cmp = new Float32Array(buf, p + 3648, 12);
  }
  if (!fp || fp.length < 32) {
    const fb = buildQuantFallback(scheme);
    fp = fp || fb.fp;
    dq = dq || fb.dq;
    er = er || fb.er;
    rms = rms || fb.rms;
    swi = swi || fb.swi;
    scales = scales || fb.scales;
    cmp = cmp || fb.cmp;
  }

  const off = fp.length >= (blockIdx + 1) * 32 ? blockIdx * 32 : 0;
  let sigSq = 0;
  let errSq = 0;
  let maxErr = 0;
  for (let i = 0; i < 32; i++) {
    const wv = fin(fp[off + i]);
    const qv = fin(dq ? dq[off + i] : wv);
    const ev = er ? Math.abs(fin(er[off + i])) : Math.abs(wv - qv);
    sigSq += wv * wv;
    errSq += ev * ev;
    if (ev > maxErr) maxErr = ev;
  }
  const calcRmse = Math.sqrt(errSq / 32);
  const calcSqnr = errSq > 1e-12 ? 10 * Math.log10(Math.max(1e-12, sigSq) / errSq) : 60;
  const sqnr = fin(s.sqnr ?? (g ? g.f[G.Q_SQNR] : calcSqnr), calcSqnr);
  const rmse = fin(s.rmse ?? (g ? g.f[G.Q_RMSE] : calcRmse), calcRmse);
  const maxE = fin(s.maxErr ?? (g ? g.f[G.Q_MAXERR] : maxErr), maxErr);
  const totalBytes = fin(s.bytes ?? (g ? g.u[G.Q_BYTES] : SCHEME_BLK_BYTES[scheme] * 8), SCHEME_BLK_BYTES[scheme] * 8);
  const blkBytes = totalBytes > 128 ? Math.round(totalBytes / 8) : Math.round(totalBytes);
  const ratio = fin(s.ratio ?? (g ? g.f[G.Q_RATIO] : 128 / Math.max(1, blkBytes)), 128 / Math.max(1, blkBytes));
  const rmsOut = fin(s.rmsOut ?? (g ? g.f[G.Q_RMS_OUT] : 1.0), 1.0);
  const swiOut = fin(s.swiOut ?? (g ? g.f[G.Q_SWI_OUT] : 0.42), 0.42);
  const scaleVal = scales && scales.length > blockIdx ? fin(scales[blockIdx], 0.1) : 0.1;
  const zeroVal = scales && scales.length > 8 + blockIdx ? fin(scales[8 + blockIdx], 0) : 0;

  return {
    scheme, blockIdx, off, errZoom, fp, dq, er, rms, swi, scales, cmp,
    sqnr, rmse, maxErr: maxE, blkBytes, ratio, rmsOut, swiOut, scaleVal, zeroVal,
    selectedWeight: Number.isInteger(s.selectedWeight) ? s.selectedWeight : -1,
    hoverWeight: Number.isInteger(s.hoverWeight) ? s.hoverWeight : -1,
  };
}

export function drawQuantStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 960)));
  const H = Math.max(240, Math.round(fin(h, 640)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(state);
  const s = normalizeQuantState(state);
  const weightHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `01 · ${SCHEMES[s.scheme]} BLOCK-32 QUANTIZATION · RMSNORM & SWIGLU`,
    `01 ${SCHEMES[s.scheme]} QUANT`,
    [
      { text: SCHEMES[s.scheme], color: PAL.signal, bg: hexAlpha(PAL.signal, 0.12), border: PAL.signal },
      { text: `${s.blkBytes}B/128B · ${s.ratio.toFixed(2)}×`, color: PAL.info, border: PAL.rule },
      { text: `SQNR ${s.sqnr.toFixed(1)} dB`, color: s.scheme === 0 ? PAL.ok : PAL.warn, border: PAL.rule },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * (narrow ? 0.50 : 0.56)) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(96, bodyH - topH - pad);

  // ---- TOP PANE: FP32 vs Quantized Block-32 Weight & Residual Comparator ----
  const topPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    narrow ? `BLK-32 WEIGHT & RESIDUAL (${SCHEMES[s.scheme]})` : `FP32 vs ${SCHEMES[s.scheme]} BLOCK-32 WEIGHT & RESIDUAL COMPARATOR`,
    `BLK ${s.blockIdx} · ERR ×${s.errZoom.toFixed(1)}`,
    PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(topPlate.innerX, topPlate.innerY, topPlate.innerW, topPlate.innerH);
  ctx.clip();

  const legendH = 16;
  const inspH = narrow ? 20 : 22;
  const axisL = narrow ? 24 : 34;
  const plotX = topPlate.innerX + axisL + 4;
  const plotY = topPlate.innerY + legendH + 2;
  const plotW = Math.max(64, topPlate.innerW - axisL - 10);
  const plotH = Math.max(48, topPlate.innerH - legendH - inspH - 16);
  const stemH = Math.max(28, Math.round(plotH * 0.68));
  const resY = plotY + stemH + 4;
  const resH = Math.max(14, plotH - stemH - 4);
  const colW = plotW / 32;

  // Resolve peak error and active/hovered weight index
  let peakErrIdx = 0;
  let peakErrVal = -1;
  let maxAbsW = 1.6;
  for (let i = 0; i < 32; i++) {
    const wv = Math.abs(fin(s.fp[s.off + i]));
    const qv = Math.abs(fin(s.dq[s.off + i]));
    if (wv > maxAbsW) maxAbsW = wv;
    if (qv > maxAbsW) maxAbsW = qv;
    const ev = Math.abs(fin(s.er[s.off + i]));
    if (ev > peakErrVal) {
      peakErrVal = ev;
      peakErrIdx = i;
    }
  }
  const yScale = Math.ceil(maxAbsW * 5) / 5;

  let activeIdx = s.hoverWeight >= 0 ? clamp(s.hoverWeight, 0, 31) : (s.selectedWeight >= 0 ? clamp(s.selectedWeight, 0, 31) : -1);
  for (let i = 0; i < 32; i++) {
    const cx = Math.round(plotX + i * colW);
    const cw = Math.max(4, Math.floor(colW));
    const hit = { idx: i, x: cx, y: plotY, w: cw, h: plotH };
    weightHits.push(hit);
    if (ptr && inRect(ptr, hit)) activeIdx = i;
  }
  if (activeIdx < 0) activeIdx = peakErrIdx;

  // Legend row
  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const ly = topPlate.innerY + 9;
  let lx = plotX;
  for (const [col, txt] of [
    [PAL.info, "FP32 REF"],
    [PAL.ink, `${SCHEMES[s.scheme]} QUANT`],
    [PAL.fault, `|ERR| ×${s.errZoom.toFixed(1)}`],
    [PAL.signal, "ACTIVE"],
  ]) {
    const tw = Math.ceil(ctx.measureText(txt).width);
    if (lx + tw + 16 > topPlate.innerX + topPlate.innerW - 4) break;
    ctx.fillStyle = col;
    ctx.fillRect(lx, ly - 3, 6, 6);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(txt, lx + 9, ly + 0.5);
    lx += tw + (narrow ? 14 : 20);
  }

  // Stem graticule + zero axis
  drawGrid(ctx, plotX, plotY, plotW, stemH, 8, 4);
  const midY = plotY + stemH * 0.5;
  const ampY = stemH * 0.44;
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotX, px(midY));
  ctx.lineTo(plotX + plotW, px(midY));
  ctx.stroke();

  // Residual lane background & divider
  ctx.fillStyle = hexAlpha(PAL.face, 0.7);
  ctx.fillRect(plotX, resY, plotW, resH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(plotX), px(resY), Math.max(2, plotW - 1), Math.max(2, resH - 1));

  // Y-axis ticks
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`+${yScale.toFixed(1)}`, plotX - 4, plotY + 5);
  ctx.fillText("0.0", plotX - 4, midY);
  ctx.fillText(`-${yScale.toFixed(1)}`, plotX - 4, plotY + stemH - 5);
  ctx.fillStyle = PAL.fault;
  ctx.fillText("ERR", plotX - 4, resY + resH * 0.5);

  // Draw 32 dual-bar weights + aligned magnified residual bars
  const maxResRef = Math.max(0.06, peakErrVal * 1.2);
  for (let i = 0; i < 32; i++) {
    const hit = weightHits[i];
    const wv = fin(s.fp[s.off + i]);
    const qv = fin(s.dq[s.off + i]);
    const ev = Math.abs(fin(s.er[s.off + i]));
    const isAct = i === activeIdx;
    const isPeak = i === peakErrIdx;

    if (isAct) {
      ctx.fillStyle = hexAlpha(PAL.signal, 0.10);
      ctx.fillRect(hit.x, plotY, hit.w, plotH);
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1;
      ctx.strokeRect(hit.x + 0.5, plotY + 0.5, Math.max(2, hit.w - 1), plotH - 1);
    }

    const innerPad = hit.w >= 10 ? 2 : 1;
    const bw = Math.max(2, Math.floor((hit.w - innerPad * 2 - 1) * 0.5));
    const xFp = hit.x + innerPad;
    const xDq = xFp + bw + 1;

    const fpH = clamp((wv / yScale) * ampY, -ampY, ampY);
    const dqH = clamp((qv / yScale) * ampY, -ampY, ampY);

    // FP32 bar
    ctx.fillStyle = isAct ? PAL.info : hexAlpha(PAL.info, 0.72);
    if (fpH >= 0) ctx.fillRect(xFp, Math.round(midY - fpH), bw, Math.max(1, Math.round(fpH)));
    else ctx.fillRect(xFp, Math.round(midY), bw, Math.max(1, Math.round(-fpH)));

    // Quantized bar
    ctx.fillStyle = isAct ? PAL.ink : hexAlpha(PAL.ink, 0.85);
    if (dqH >= 0) ctx.fillRect(xDq, Math.round(midY - dqH), bw, Math.max(1, Math.round(dqH)));
    else ctx.fillRect(xDq, Math.round(midY), bw, Math.max(1, Math.round(-dqH)));

    // Magnified residual bar in bottom lane
    const eh = clamp(((ev * s.errZoom) / (maxResRef * 1.4)) * (resH - 4), ev > 1e-6 ? 1 : 0, resH - 3);
    ctx.fillStyle = isAct || isPeak ? PAL.signal : hexAlpha(PAL.fault, 0.78);
    ctx.fillRect(xFp, Math.round(resY + resH - 1 - eh), Math.max(2, hit.w - innerPad * 2), Math.max(1, Math.round(eh)));

    // X-axis index ticks
    if (i === 0 || i === 8 || i === 16 || i === 24 || i === 31) {
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillStyle = isAct ? PAL.signal : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(String(i), hit.x + hit.w * 0.5, resY + resH + 2);
    }
  }

  // Live Hovered/Selected Weight Inspector Strip
  const inspY = topPlate.innerY + topPlate.innerH - inspH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(topPlate.innerX, inspY, topPlate.innerW, inspH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(topPlate.innerX, px(inspY));
  ctx.lineTo(topPlate.innerX + topPlate.innerW, px(inspY));
  ctx.stroke();
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(topPlate.innerX, inspY, 3, inspH);

  const aw = fin(s.fp[s.off + activeIdx]);
  const aq = fin(s.dq[s.off + activeIdx]);
  const ae = Math.abs(fin(s.er[s.off + activeIdx]));
  const inspText = narrow
    ? `w[${activeIdx}]=${aw.toFixed(3)} · q=${aq.toFixed(3)} · e=${ae.toFixed(4)} · s=${s.scaleVal.toFixed(3)}`
    : `INSPECT w[${activeIdx}] (B${s.blockIdx})   FP32 ${aw >= 0 ? "+" : ""}${aw.toFixed(4)}   ${SCHEMES[s.scheme]} ${aq >= 0 ? "+" : ""}${aq.toFixed(4)}   ERR ${ae.toFixed(5)}   SCALE ${s.scaleVal.toFixed(4)}${s.scheme === 2 ? `   MIN ${s.zeroVal.toFixed(3)}` : ""}`;
  ctx.font = `600 ${narrow ? 8.1 : 8.8}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, inspText, topPlate.innerW - 14), topPlate.innerX + 8, inspY + inspH * 0.5 + 0.5);
  ctx.restore();

  // ---- BOTTOM SPLIT: Left RMSNorm+SwiGLU | Right Error Budget ----
  let leftBox;
  let rightBox;
  if (narrow) {
    const lh = Math.round(botH * 0.48) - 3;
    leftBox = { x: pad, y: botY, w: bodyW, h: lh };
    rightBox = { x: pad, y: botY + lh + 6, w: bodyW, h: botH - lh - 6 };
  } else {
    const lw = Math.round(bodyW * 0.56) - Math.round(pad * 0.5);
    leftBox = { x: pad, y: botY, w: lw, h: botH };
    rightBox = { x: pad + lw + pad, y: botY, w: bodyW - lw - pad, h: botH };
  }

  // Bottom-Left: RMSNorm + SwiGLU Nonlinearity Transfer & Activation Trace
  const actPlate = drawPlate(
    ctx,
    leftBox.x,
    leftBox.y,
    leftBox.w,
    leftBox.h,
    narrow ? "RMSNORM + SWIGLU TRACE" : "RMSNORM + SWIGLU NONLINEARITY & ACTIVATION TRACE",
    `RMS ${s.rmsOut.toFixed(2)} · |Y| ${s.swiOut.toFixed(2)}`,
    PAL.ok,
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(actPlate.innerX, actPlate.innerY, actPlate.innerW, actPlate.innerH);
  ctx.clip();

  const aPadL = narrow ? 22 : 30;
  const aLegendH = 14;
  const gx = actPlate.innerX + aPadL + 2;
  const gy = actPlate.innerY + aLegendH + 2;
  const gw = Math.max(40, actPlate.innerW - aPadL - 10);
  const gh = Math.max(24, actPlate.innerH - aLegendH - 10);

  drawGrid(ctx, gx, gy, gw, gh, narrow ? 6 : 8, 4);
  const aMidY = gy + gh * 0.52;
  const aAmpY = gh * 0.42;
  ctx.strokeStyle = PAL.edge;
  ctx.beginPath();
  ctx.moveTo(gx, px(aMidY));
  ctx.lineTo(gx + gw, px(aMidY));
  ctx.stroke();

  const nAct = Math.min(64, s.rms.length, s.swi.length);
  let maxAct = 0.8;
  for (let i = 0; i < nAct; i++) {
    maxAct = Math.max(maxAct, Math.abs(fin(s.rms[i])), Math.abs(fin(s.swi[i])));
  }
  const actScale = maxAct * 1.15;
  const qStep = s.scheme === 0 ? 0.018 : s.scheme === 1 ? 0.14 : 0.095;

  const rmsPts = [];
  const swiFpPts = [];
  const swiQPts = [];
  let peakSwiI = 0;
  let peakSwiV = -1;
  for (let i = 0; i < nAct; i++) {
    const x = gx + (i / Math.max(1, nAct - 1)) * gw;
    const rv = fin(s.rms[i]);
    const sv = fin(s.swi[i]);
    const sq = Math.round(sv / qStep) * qStep;
    rmsPts.push([x, aMidY - clamp(rv / actScale, -1, 1) * aAmpY]);
    swiFpPts.push([x, aMidY - clamp(sv / actScale, -1, 1) * aAmpY]);
    swiQPts.push([x, aMidY - clamp(sq / actScale, -1, 1) * aAmpY]);
    if (Math.abs(sv) > peakSwiV) {
      peakSwiV = Math.abs(sv);
      peakSwiI = i;
    }
  }

  drawPolyline(ctx, rmsPts, hexAlpha(PAL.ok, 0.78), 1.3, false);
  drawPolyline(ctx, swiFpPts, PAL.info, 1.6, false);
  drawPolyline(ctx, swiQPts, PAL.ink, 1.2, true);

  if (swiFpPts.length > peakSwiI) {
    const [pxPeak, pyPeak] = swiFpPts[peakSwiI];
    ctx.fillStyle = PAL.signal;
    ctx.fillRect(Math.round(pxPeak) - 2, Math.round(pyPeak) - 2, 5, 5);
  }

  // Inline legend
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let alx = gx;
  const aly = actPlate.innerY + 8;
  for (const [col, lbl] of [[PAL.ok, "RMSNorm"], [PAL.info, "SwiGLU FP32"], [PAL.ink, "SwiGLU Q"]]) {
    const tw = Math.ceil(ctx.measureText(lbl).width);
    if (alx + tw + 14 > actPlate.innerX + actPlate.innerW - 4) break;
    ctx.fillStyle = col;
    ctx.fillRect(alx, aly - 1, 8, 2);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(lbl, alx + 11, aly + 0.5);
    alx += tw + 18;
  }

  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText(`+${actScale.toFixed(1)}`, gx - 3, gy + 4);
  ctx.fillText("0", gx - 3, aMidY);
  ctx.fillText(`-${actScale.toFixed(1)}`, gx - 3, gy + gh - 4);
  ctx.restore();

  // Bottom-Right: Quantization Compression & Error Budget Breakdown
  const budPlate = drawPlate(
    ctx,
    rightBox.x,
    rightBox.y,
    rightBox.w,
    rightBox.h,
    narrow ? "COMPRESSION & ERROR BUDGET" : "QUANTIZATION COMPRESSION & ERROR BUDGET",
    `${s.ratio.toFixed(2)}×`,
    PAL.signal,
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(budPlate.innerX, budPlate.innerY, budPlate.innerW, budPlate.innerH);
  ctx.clip();

  const bx = budPlate.innerX + 8;
  const bw = budPlate.innerW - 16;
  const formulaH = 18;
  const availH = budPlate.innerH - formulaH - 8;

  const kvItems = [
    ["SQNR", `${s.sqnr.toFixed(2)} dB`, s.sqnr >= 30 ? PAL.ok : PAL.warn],
    ["RMSE", s.rmse.toFixed(5), PAL.info],
    ["MAX ERR", s.maxErr.toFixed(5), PAL.fault],
    ["BYTES / 128B", `${s.blkBytes} B / 128 B`, PAL.ink],
    ["RATIO", `${s.ratio.toFixed(2)}×`, PAL.signal],
  ];

  if (narrow) {
    // 2-column compact metric grid on mobile so all 5 metrics + formula fit crisply
    const colW2 = Math.floor((bw - 8) * 0.5);
    const rowH2 = clamp(Math.floor(availH / 3), 15, 22);
    for (let i = 0; i < kvItems.length; i++) {
      const [k, v, col] = kvItems[i];
      const cx = bx + (i % 2) * (colW2 + 8);
      const cy = budPlate.innerY + 4 + Math.floor(i / 2) * rowH2;
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(k, cx, cy + rowH2 * 0.5);
      ctx.font = `600 8.2px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, cx + colW2, cy + rowH2 * 0.5);
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.5);
      ctx.beginPath();
      ctx.moveTo(cx, px(cy + rowH2 - 1));
      ctx.lineTo(cx + colW2, px(cy + rowH2 - 1));
      ctx.stroke();
    }
  } else {
    const showCmp = availH >= 156 && s.cmp && s.cmp.length >= 12;
    const kvAreaH = showCmp ? Math.round(availH * 0.62) : availH;
    const step = clamp(Math.floor(kvAreaH / kvItems.length), 16, 26);
    let cy = budPlate.innerY + 4;
    for (let i = 0; i < kvItems.length; i++) {
      const [k, v, col] = kvItems[i];
      ctx.font = `500 8.3px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(k, bx, cy + step * 0.48);
      ctx.font = `600 9.2px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(v, bx + bw, cy + step * 0.48);
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
      ctx.beginPath();
      ctx.moveTo(bx, px(cy + step - 1));
      ctx.lineTo(bx + bw, px(cy + step - 1));
      ctx.stroke();
      cy += step;
    }

    if (showCmp) {
      cy += 4;
      const barRowH = clamp(Math.floor((budPlate.innerY + availH - cy) / 3), 13, 18);
      for (let scIdx = 0; scIdx < 3; scIdx++) {
        const sq = fin(s.cmp[scIdx * 4], 20);
        const isCur = scIdx === s.scheme;
        const lblW = 36;
        const valW = 46;
        const trackX = bx + lblW;
        const trackW = Math.max(24, bw - lblW - valW);
        const ty = cy + scIdx * barRowH;
        ctx.font = `600 8px ${FONT_MONO}`;
        ctx.fillStyle = isCur ? PAL.signal : PAL.muted;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(SCHEMES[scIdx], bx, ty + barRowH * 0.5);

        ctx.fillStyle = PAL.face;
        ctx.fillRect(trackX, ty + 3, trackW, barRowH - 6);
        ctx.fillStyle = isCur ? PAL.signal : (scIdx === 0 ? PAL.ok : PAL.info);
        ctx.fillRect(trackX, ty + 3, Math.max(2, Math.round(clamp(sq / 52, 0.04, 1) * trackW)), barRowH - 6);

        ctx.fillStyle = isCur ? PAL.ink : PAL.secondary;
        ctx.textAlign = "right";
        ctx.fillText(`${sq.toFixed(1)}dB`, bx + bw, ty + barRowH * 0.5);
      }
    }
  }

  // Scheme formula footer
  const fy = budPlate.innerY + budPlate.innerH - formulaH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(budPlate.innerX, fy, budPlate.innerW, formulaH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(budPlate.innerX, px(fy));
  ctx.lineTo(budPlate.innerX + budPlate.innerW, px(fy));
  ctx.stroke();
  ctx.font = `500 ${narrow ? 7.6 : 8.2}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, SCHEME_FORMULAS[s.scheme], budPlate.innerW - 12), budPlate.innerX + 6, fy + formulaH * 0.5 + 0.5);

  ctx.restore();
  ctx.restore();
  return { weightHits };
}

// ============================================================================
// STAGE 1: GQA CAUSAL ATTENTION, RoPE POLYGONAL HELIX & TOP-P TOKEN SAMPLER
// ============================================================================
function buildAttnFallback(seqPos, kvWin, temp, topP) {
  const mat = new Float32Array(1024);
  for (let qh = 0; qh < 4; qh++) {
    for (let qi = 0; qi < 16; qi++) {
      let sum = 0;
      const row = new Float32Array(16);
      for (let ki = 0; ki <= qi; ki++) {
        const dist = qi - ki;
        const score = Math.exp(-dist * (0.28 + qh * 0.06)) + (ki === 0 ? 0.35 : 0) + 0.12 * Math.cos((qi + ki + qh) * 0.9);
        row[ki] = Math.max(0.01, score);
        sum += row[ki];
      }
      for (let ki = 0; ki <= qi; ki++) {
        mat[(qh * 16 + qi) * 16 + ki] = row[ki] / sum;
      }
    }
  }
  const rope = new Float32Array(128);
  const omegas = [1.0, 0.32, 0.10, 0.03];
  for (let p = 0; p < 16; p++) {
    for (let d = 0; d < 4; d++) {
      const th = p * omegas[d];
      rope[p * 8 + d * 2] = Math.cos(th);
      rope[p * 8 + d * 2 + 1] = Math.sin(th);
    }
  }
  const logits = [2.4, 1.9, 1.5, 1.1, 0.9, 0.65, 0.4, 0.2, 0.05, -0.1, -0.3, -0.5, -0.8, -1.0, -1.3, -1.6];
  const invT = 1 / Math.max(0.1, temp);
  const raw = logits.map((l) => Math.exp(l * invT));
  const rawSum = raw.reduce((a, b) => a + b, 0);
  const probs = new Float32Array(16);
  for (let i = 0; i < 16; i++) probs[i] = raw[i] / rawSum;

  const kvAge = new Uint32Array(16);
  const minAct = seqPos > kvWin ? seqPos - kvWin : 0;
  for (let i = 0; i < 16; i++) {
    kvAge[i] = i < seqPos ? (i >= minAct ? i : i) : 0xffffffff;
  }
  return { mat, rope, probs, kvAge };
}

function normalizeAttnState(state) {
  const s = state || {};
  const g = unpackGlobals(s);
  const seqPos = clamp(s.seqPos ?? s.pos ?? (g ? g.u[G.A_SEQ_POS] : 13), 1, 64) | 0;
  const kvWin = clamp(s.kvWindow ?? s.kvWin ?? (g ? g.u[G.KV_WIN] : 12), 4, 16) | 0;
  const evicted = Math.max(0, Number(s.evicted ?? (g ? g.u[G.A_EVICTED] : Math.max(0, seqPos - kvWin))) | 0);
  const temp = clamp(s.temp ?? s.attnTemp ?? (g ? g.f[G.A_TEMP] : 0.7), 0.1, 2.0);
  const topP = clamp(s.topP ?? s.topp ?? s.attnTopP ?? (g ? g.f[G.A_TOPP] : 0.9), 0.1, 1.0);
  const activeHead = clamp(s.activeHead ?? s.head ?? 0, 0, 3) | 0;
  const vocab = Array.isArray(s.vocab) && s.vocab.length >= 16 ? s.vocab : VOCAB;

  let mat = s.mat;
  let rope = s.rope;
  let probs = s.probs;
  let kvAge = s.kvAge;
  if (!mat && s.memory && Number.isFinite(s.attnPtr)) {
    const buf = s.memory.buffer || s.memory;
    const p = s.attnPtr;
    mat = new Float32Array(buf, p, 1024);
    rope = new Float32Array(buf, p + 4096, 128);
    probs = new Float32Array(buf, p + 4672, 16);
    kvAge = new Uint32Array(buf, p + 5760, 16);
  }
  if (!mat || mat.length < 256 || !rope || rope.length < 64 || !probs || probs.length < 16) {
    const fb = buildAttnFallback(seqPos, kvWin, temp, topP);
    mat = mat || fb.mat;
    rope = rope || fb.rope;
    probs = probs || fb.probs;
    kvAge = kvAge || fb.kvAge;
  }

  let entropy = 0;
  let maxP = 0;
  let maxI = 0;
  let nucK = 0;
  for (let i = 0; i < 16; i++) {
    const p = Math.max(0, fin(probs[i]));
    if (p > 1e-7) {
      entropy -= p * Math.log2(p);
      nucK++;
    }
    if (p > maxP) {
      maxP = p;
      maxI = i;
    }
  }
  const sampled = clamp(s.sampled ?? s.sampledToken ?? (g ? g.u[G.A_SAMPLED] : maxI), 0, 15) | 0;
  const entOut = fin(s.entropy ?? (g ? g.f[G.A_ENTROPY] : entropy), entropy);
  const pplOut = fin(s.ppl ?? (g ? g.f[G.A_PPL] : Math.pow(2, entOut)), Math.pow(2, entOut));
  const nucOut = clamp(s.nucK ?? (g ? g.u[G.A_NUC_K] : nucK), 1, 16) | 0;

  return {
    seqPos, kvWin, evicted, temp, topP, activeHead, vocab,
    mat, rope, probs, kvAge, sampled,
    entropy: entOut, ppl: pplOut, nucK: nucOut,
    selectedToken: Number.isInteger(s.selectedToken) ? s.selectedToken : -1,
    hoverToken: Number.isInteger(s.hoverToken) ? s.hoverToken : -1,
  };
}

export function drawAttnStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 960)));
  const H = Math.max(240, Math.round(fin(h, 640)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(state);
  const s = normalizeAttnState(state);
  const tokenHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const sampledWord = String(s.vocab[s.sampled] || "open");
  const hh = drawHeaderBar(
    ctx,
    W,
    "02 · GQA CAUSAL ATTENTION · RoPE HELIX & TOP-P TOKEN SAMPLER",
    "02 GQA / RoPE KV",
    [
      { text: `KV ${s.kvWin}/16`, color: PAL.signal, bg: hexAlpha(PAL.signal, 0.12), border: PAL.signal },
      { text: `T=${s.temp.toFixed(2)} · P=${s.topP.toFixed(2)}`, color: PAL.info, border: PAL.rule },
      { text: `TOK "${sampledWord.toUpperCase()}"`, color: PAL.ink, border: PAL.edge },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * (narrow ? 0.56 : 0.60)) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(92, bodyH - topH - pad);

  const leftW = Math.round(bodyW * (narrow ? 0.54 : 0.58)) - Math.round(pad * 0.5);
  const rightX = pad + leftW + pad;
  const rightW = bodyW - leftW - pad;

  // ---- TOP-LEFT: GQA Causal Attention & Sliding-Window KV Cache Matrix ----
  const attnPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    leftW,
    topH,
    narrow ? "GQA KV MATRIX" : `GQA CAUSAL ATTENTION & SLIDING KV CACHE (Q${s.activeHead}→KV${s.activeHead >> 1})`,
    `WIN ${s.kvWin}/16 · EVICT ${s.evicted}`,
    PAL.signal,
  );

  let kvRect = { x: attnPlate.innerX + 8, y: attnPlate.innerY + 8, w: 120, h: 120, maxSlots: 16 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(attnPlate.innerX, attnPlate.innerY, attnPlate.innerW, attnPlate.innerH);
  ctx.clip();

  const kvBarH = narrow ? 18 : 24;
  const topTagSpace = 18;
  const axisPadL = narrow ? 16 : 24;
  const availMatW = attnPlate.innerW - axisPadL - 12;
  const availMatH = attnPlate.innerH - topTagSpace - kvBarH - 16;
  const matW = Math.max(64, Math.floor(Math.min(availMatW, narrow ? availMatW : availMatH * 1.35)));
  const matH = Math.max(64, Math.floor(Math.min(availMatH, matW)));
  const matX = Math.round(attnPlate.innerX + axisPadL + Math.max(0, (availMatW - matW) * 0.5));
  const matY = Math.round(attnPlate.innerY + topTagSpace + Math.max(0, (availMatH - matH) * 0.5));
  kvRect = { x: matX, y: matY, w: matW, h: matH, maxSlots: 16 };

  const csX = matW / 16;
  const csY = matH / 16;
  const qhOff = s.activeHead * 256;

  // Draw 16x16 causal attention matrix with cold evicted slot hatching
  for (let qi = 0; qi < 16; qi++) {
    for (let ki = 0; ki < 16; ki++) {
      const cx = matX + ki * csX;
      const cy = matY + qi * csY;
      const cw = Math.ceil(csX + 0.25);
      const ch = Math.ceil(csY + 0.25);
      const val = fin(s.mat[qhOff + qi * 16 + ki]);
      const isMasked = ki > qi;
      const isEvicted = !isMasked && ki >= s.kvWin;

      if (isMasked) {
        ctx.fillStyle = PAL.bed;
        ctx.fillRect(cx, cy, cw, ch);
      } else if (isEvicted) {
        ctx.fillStyle = PAL.face;
        ctx.fillRect(cx, cy, cw, ch);
        ctx.fillStyle = hexAlpha(PAL.info, clamp(val * 0.25, 0.04, 0.22));
        ctx.fillRect(cx, cy, cw, ch);
        // Diagonal cold-slot hatch
        ctx.strokeStyle = hexAlpha(PAL.rule, 0.75);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + 1, cy + ch - 1);
        ctx.lineTo(cx + cw - 1, cy + 1);
        ctx.stroke();
      } else {
        ctx.fillStyle = fieldColor(Math.pow(clamp(val, 0, 1), 0.56));
        ctx.fillRect(cx, cy, cw, ch);
      }
    }
  }

  // Subtle masked triangle hatch boundary
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.8);
  ctx.lineWidth = 1;
  ctx.strokeRect(matX + 0.5, matY + 0.5, matW - 1, matH - 1);

  // Axis labels
  ctx.font = `500 7.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("Q0", matX - 3, matY + csY * 0.5);
  ctx.fillText("Q15", matX - 3, matY + matH - csY * 0.5);

  // Draggable vertical orange KV WIN fence
  const fenceX = Math.round(matX + (s.kvWin / 16) * matW);
  if (s.kvWin < 16) {
    ctx.fillStyle = hexAlpha(PAL.bed, 0.45);
    ctx.fillRect(fenceX, matY + 1, Math.max(0, matX + matW - fenceX - 1), matH - 2);
  }
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(fenceX + 0.5, matY - 2);
  ctx.lineTo(fenceX + 0.5, matY + matH + 2);
  ctx.stroke();

  // Machined drag handle on fence + non-clipping KV WIN tag
  const gripY = Math.round(matY + matH * 0.5 - 10);
  ctx.fillStyle = PAL.face;
  ctx.fillRect(fenceX - 4, gripY, 9, 20);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(fenceX - 3.5, gripY + 0.5, 8, 19);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(fenceX - 1, gripY + 5, 3, 2);
  ctx.fillRect(fenceX - 1, gripY + 9, 3, 2);
  ctx.fillRect(fenceX - 1, gripY + 13, 3, 2);

  const tagStr = `KV WIN ${s.kvWin}`;
  ctx.font = `600 8px ${FONT_MONO}`;
  const tagW = Math.ceil(ctx.measureText(tagStr).width) + 8;
  const tagX = clamp(fenceX - tagW * 0.5, attnPlate.innerX + 4, attnPlate.innerX + attnPlate.innerW - tagW - 4);
  drawTag(ctx, tagX, attnPlate.innerY + 2, tagStr, PAL.signal, PAL.bed, PAL.signal, "left", 14);

  // Bottom 16-slot KV cache occupancy ribbon
  const slotY = attnPlate.innerY + attnPlate.innerH - kvBarH - 3;
  const slotGap = 2;
  const slotW = (matW - slotGap * 15) / 16;
  const minActive = s.seqPos > s.kvWin ? s.seqPos - s.kvWin : 0;
  const newestSlot = (s.seqPos - 1) % 16;
  for (let k = 0; k < 16; k++) {
    const sx = Math.round(matX + k * (slotW + slotGap));
    const sw = Math.max(3, Math.floor(slotW));
    const age = s.kvAge && k < s.kvAge.length ? s.kvAge[k] : 0xffffffff;
    const isActive = k < s.kvWin && age !== 0xffffffff && age >= minActive;
    const isHead = isActive && k === newestSlot;
    ctx.fillStyle = isHead
      ? hexAlpha(PAL.signal, 0.30)
      : isActive
        ? hexAlpha(PAL.info, 0.22)
        : PAL.face;
    ctx.fillRect(sx, slotY, sw, kvBarH);
    ctx.strokeStyle = isHead ? PAL.signal : isActive ? PAL.info : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, slotY + 0.5, Math.max(2, sw - 1), kvBarH - 1);
    if (isActive) {
      ctx.fillStyle = isHead ? PAL.signal : PAL.info;
      ctx.fillRect(sx + 1, slotY + 1, Math.max(1, sw - 2), 2);
    }
    if (!narrow && sw >= 14) {
      ctx.font = `600 7.4px ${FONT_MONO}`;
      ctx.fillStyle = isHead ? PAL.ink : isActive ? PAL.secondary : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(k), sx + sw * 0.5, slotY + kvBarH * 0.58);
    }
  }
  ctx.restore();

  // ---- TOP-RIGHT: RoPE Rotary Phase Helix (32-Segment Polygonal Polar Scope) ----
  const ropePlate = drawPlate(
    ctx,
    rightX,
    bodyY,
    rightW,
    topH,
    narrow ? "RoPE PHASE" : "RoPE ROTARY PHASE HELIX (32-GON)",
    `POS ${s.seqPos}`,
    PAL.warn,
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(ropePlate.innerX, ropePlate.innerY, ropePlate.innerW, ropePlate.innerH);
  ctx.clip();

  const ropeFooterH = narrow ? 28 : 32;
  const dialAvailW = ropePlate.innerW - 16;
  const dialAvailH = ropePlate.innerH - ropeFooterH - 12;
  const dialR = Math.max(24, Math.floor(Math.min(dialAvailW, dialAvailH) * 0.44));
  const dialCx = Math.round(ropePlate.innerX + ropePlate.innerW * 0.5);
  const dialCy = Math.round(ropePlate.innerY + 6 + dialAvailH * 0.5);

  // 4 concentric 32-segment polygonal rings (zero arc calls)
  for (let ring = 0; ring < 4; ring++) {
    const rr = dialR * (1 - ring * 0.20);
    ctx.strokeStyle = ring === 0 ? PAL.edge : hexAlpha(PAL.rule, 0.75);
    ctx.lineWidth = 1;
    drawPolyRing(ctx, dialCx, dialCy, rr, 32);
  }

  // Orthogonal crosshairs & 16 polygonal degree ticks
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.7);
  ctx.beginPath();
  ctx.moveTo(dialCx - dialR - 4, px(dialCy));
  ctx.lineTo(dialCx + dialR + 4, px(dialCy));
  ctx.moveTo(px(dialCx), dialCy - dialR - 4);
  ctx.lineTo(px(dialCx), dialCy + dialR + 4);
  ctx.stroke();

  for (let t = 0; t < 16; t++) {
    const a = (t / 16) * Math.PI * 2;
    const r0 = dialR + 1;
    const r1 = dialR + (t % 4 === 0 ? 6 : 3);
    ctx.strokeStyle = t % 4 === 0 ? PAL.edge : PAL.rule;
    ctx.beginPath();
    ctx.moveTo(fin(dialCx + Math.cos(a) * r0), fin(dialCy + Math.sin(a) * r0));
    ctx.lineTo(fin(dialCx + Math.cos(a) * r1), fin(dialCy + Math.sin(a) * r1));
    ctx.stroke();
  }

  const posRow = clamp((s.seqPos - 1) % 16, 0, 15);
  // Subtle helical trajectory traces across positions 0..posRow
  for (let d = 0; d < 4; d++) {
    const rad = dialR * (1 - d * 0.20);
    const trail = [];
    for (let p = 0; p <= posRow; p++) {
      const rc = fin(s.rope[p * 8 + d * 2]);
      const rs = fin(s.rope[p * 8 + d * 2 + 1]);
      trail.push([dialCx + rc * rad, dialCy - rs * rad]);
    }
    if (trail.length >= 2) {
      drawPolyline(ctx, trail, hexAlpha(ROPE_COLS[d], 0.35), 1, false);
    }
  }

  // Active θ_k rotary phase vectors + crisp square tips
  for (let d = 0; d < 4; d++) {
    const rc = fin(s.rope[posRow * 8 + d * 2]);
    const rs = fin(s.rope[posRow * 8 + d * 2 + 1]);
    const rad = dialR * (1 - d * 0.20);
    const vx = fin(dialCx + rc * rad);
    const vy = fin(dialCy - rs * rad);
    ctx.strokeStyle = ROPE_COLS[d];
    ctx.lineWidth = d === 0 ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(dialCx, dialCy);
    ctx.lineTo(vx, vy);
    ctx.stroke();
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(Math.round(vx) - 2, Math.round(vy) - 2, 5, 5);
    ctx.strokeStyle = ROPE_COLS[d];
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(vx) - 2.5, Math.round(vy) - 2.5, 6, 6);
  }
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(dialCx - 2, dialCy - 2, 5, 5);

  // Footer band: θ_k frequency legend
  const rfY = ropePlate.innerY + ropePlate.innerH - ropeFooterH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(ropePlate.innerX, rfY, ropePlate.innerW, ropeFooterH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(ropePlate.innerX, px(rfY));
  ctx.lineTo(ropePlate.innerX + ropePlate.innerW, px(rfY));
  ctx.stroke();

  const cols2 = narrow ? 2 : 4;
  const fCellW = ropePlate.innerW / cols2;
  const fRowH = ropeFooterH / (narrow ? 2 : 1);
  ctx.font = `600 ${narrow ? 7.6 : 8}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let d = 0; d < 4; d++) {
    const fc = d % cols2;
    const fr = Math.floor(d / cols2);
    const fx = ropePlate.innerX + fc * fCellW + 6;
    const fy = rfY + (fr + 0.5) * fRowH;
    ctx.fillStyle = ROPE_COLS[d];
    ctx.fillRect(Math.round(fx), Math.round(fy) - 3, 5, 5);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(`θ${d}:${ROPE_FREQS[d]}`, fx + 8, fy);
  }
  ctx.restore();

  // ---- BOTTOM FULL-WIDTH: Interactive Nucleus Top-P & Temperature Token Sampler ----
  const sampPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    narrow ? "TOP-P TOKEN SAMPLER" : "INTERACTIVE NUCLEUS TOP-P & TEMPERATURE TOKEN SAMPLER",
    `H=${s.entropy.toFixed(2)}b · PPL=${s.ppl.toFixed(2)} · k=${s.nucK}`,
    PAL.info,
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(sampPlate.innerX, sampPlate.innerY, sampPlate.innerW, sampPlate.innerH);
  ctx.clip();

  // Sort 16 tokens descending by probability so Top-P bracket is a crisp contiguous span
  const ranked = [];
  for (let i = 0; i < 16; i++) {
    ranked.push({ idx: i, word: String(s.vocab[i] || `t${i}`), p: Math.max(0, fin(s.probs[i])) });
  }
  ranked.sort((a, b) => (b.p - a.p) || (a.idx - b.idx));

  let cum = 0;
  let cutCount = 0;
  for (let r = 0; r < 16; r++) {
    if (ranked[r].p > 1e-6 && (cum < s.topP - 1e-6 || cutCount === 0)) {
      cutCount = r + 1;
    }
    cum += ranked[r].p;
    ranked[r].cum = Math.min(1, cum);
  }
  cutCount = clamp(Math.max(cutCount, 1), 1, 16);

  const sAxisL = narrow ? 24 : 34;
  const sTopPad = 20;
  const sBotPad = 18;
  const bx0 = sampPlate.innerX + sAxisL + 4;
  const by0 = sampPlate.innerY + sTopPad;
  const bw0 = Math.max(80, sampPlate.innerW - sAxisL - 12);
  const bh0 = Math.max(32, sampPlate.innerH - sTopPad - sBotPad);
  const barStep = bw0 / 16;

  drawGrid(ctx, bx0, by0, bw0, bh0, 8, 3);
  const maxP = Math.max(0.25, ranked[0].p * 1.15);

  let hoverTok = s.hoverToken >= 0 ? s.hoverToken : s.selectedToken;
  for (let r = 0; r < 16; r++) {
    const item = ranked[r];
    const x = Math.round(bx0 + r * barStep + 1);
    const bw = Math.max(4, Math.floor(barStep - 2));
    const hit = { idx: item.idx, word: item.word, x, y: by0, w: bw, h: bh0 + sBotPad - 2 };
    tokenHits.push(hit);
    if (ptr && inRect(ptr, hit)) hoverTok = item.idx;
  }

  // Draw bars + cumulative Top-P curve
  const cumPts = [];
  for (let r = 0; r < 16; r++) {
    const item = ranked[r];
    const hit = tokenHits[r];
    const isSamp = item.idx === s.sampled;
    const isHov = item.idx === hoverTok;
    const inNuc = r < cutCount && item.p > 1e-5;
    const hPx = clamp((item.p / maxP) * (bh0 - 6), item.p > 1e-5 ? 2 : 1, bh0 - 4);
    const barTop = Math.round(by0 + bh0 - hPx);

    ctx.fillStyle = isSamp
      ? PAL.signal
      : inNuc
        ? hexAlpha(PAL.info, 0.78)
        : PAL.raised;
    ctx.fillRect(hit.x, barTop, hit.w, Math.max(1, Math.round(hPx)));

    ctx.strokeStyle = isHov ? PAL.focus : isSamp ? PAL.signal : inNuc ? PAL.info : PAL.rule;
    ctx.lineWidth = isHov || isSamp ? 1.5 : 1;
    ctx.strokeRect(hit.x + 0.5, barTop + 0.5, Math.max(2, hit.w - 1), Math.max(1, Math.round(hPx) - 1));

    if (isSamp || isHov) {
      ctx.font = `600 7.6px ${FONT_MONO}`;
      ctx.fillStyle = isSamp ? PAL.signal : PAL.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${(item.p * 100).toFixed(0)}%`, hit.x + hit.w * 0.5, Math.max(by0 + 8, barTop - 2));
    }

    cumPts.push([hit.x + hit.w * 0.5, by0 + (1 - item.cum) * bh0]);

    // Token label
    if (!narrow || r % 2 === 0 || isSamp || isHov) {
      ctx.font = `600 ${narrow ? 7.4 : 8.2}px ${FONT_MONO}`;
      ctx.fillStyle = isSamp ? PAL.signal : isHov ? PAL.ink : inNuc ? PAL.secondary : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(item.word.slice(0, narrow ? 3 : 4), hit.x + hit.w * 0.5, by0 + bh0 + 4);
    }
  }

  // Cumulative Top-P polyline + horizontal P cutoff guide
  const topPY = by0 + (1 - s.topP) * bh0;
  ctx.strokeStyle = hexAlpha(PAL.warn, 0.55);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(bx0, px(topPY));
  ctx.lineTo(bx0 + bw0, px(topPY));
  ctx.stroke();
  ctx.setLineDash([]);
  drawPolyline(ctx, cumPts, hexAlpha(PAL.warn, 0.85), 1.2, false);

  // Crisp Top-P cumulative cutoff bracket spanning [0..cutCount)
  const brX0 = Math.round(bx0 + 1);
  const brX1 = Math.round(bx0 + cutCount * barStep - 1);
  const brY = by0 - 6;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(brX0 + 0.5, brY + 5);
  ctx.lineTo(brX0 + 0.5, brY);
  ctx.lineTo(brX1 - 0.5, brY);
  ctx.lineTo(brX1 - 0.5, brY + 5);
  ctx.stroke();

  // Vertical dashed nucleus boundary line
  if (cutCount < 16) {
    ctx.strokeStyle = hexAlpha(PAL.signal, 0.65);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(brX1 + 0.5, by0);
    ctx.lineTo(brX1 + 0.5, by0 + bh0);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const nucLbl = `TOP-P ${s.topP.toFixed(2)} · k=${cutCount}`;
  ctx.font = `600 7.8px ${FONT_MONO}`;
  const nlW = Math.ceil(ctx.measureText(nucLbl).width) + 8;
  const nlX = clamp((brX0 + brX1) * 0.5 - nlW * 0.5, bx0, bx0 + bw0 - nlW);
  drawTag(ctx, nlX, sampPlate.innerY + 2, nucLbl, PAL.signal, PAL.bed, PAL.signal, "left", 13);

  // Y-axis probability ticks
  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`${Math.round(maxP * 100)}%`, bx0 - 4, by0 + 4);
  ctx.fillText("0%", bx0 - 4, by0 + bh0);

  ctx.restore();
  ctx.restore();
  return { kvRect, tokenHits };
}

// ============================================================================
// STAGE 2: 80-BIN LOG-MEL SPECTROGRAM & LIVE VAD RMS ENVELOPE SCOPE
// ============================================================================
function buildMelFallback(vadThresh) {
  const spec = new Float32Array(2048);
  const wave = new Float32Array(128);
  const vadH = new Uint32Array(64);
  const rmsH = new Float32Array(64);
  const pitH = new Float32Array(64);
  for (let col = 0; col < 64; col++) {
    const speech = col >= 16 && col <= 46;
    const env = speech ? Math.sin(((col - 16) / 30) * Math.PI) : 0.08;
    const db = -52 + env * 36 + Math.sin(col * 0.7) * 2.5;
    rmsH[col] = db;
    pitH[col] = speech ? 135 + Math.sin(col * 0.25) * 32 : 0;
    if (col < 15) vadH[col] = 0;
    else if (col < 19) vadH[col] = 1;
    else if (col <= 44) vadH[col] = 2;
    else if (col <= 51) vadH[col] = 3;
    else if (col <= 55) vadH[col] = 4;
    else vadH[col] = 0;
    for (let m = 0; m < 32; m++) {
      const f1 = Math.exp(-Math.pow((m - 6) / 3.5, 2)) * 0.92;
      const f2 = Math.exp(-Math.pow((m - 15) / 4.2, 2)) * 0.68;
      const f3 = Math.exp(-Math.pow((m - 23) / 4.8, 2)) * 0.40;
      const floor = 0.08 + 0.04 * Math.sin(col * 0.4 + m * 0.5);
      spec[col * 32 + m] = clamp(floor + env * (f1 + f2 + f3), 0, 1);
    }
  }
  for (let i = 0; i < 128; i++) {
    wave[i] = Math.sin(i * 0.28) * 0.55 + Math.sin(i * 0.84) * 0.22;
  }
  const lastDb = rmsH[63];
  return { spec, wave, vadH, rmsH, pitH, lastDb, vadThresh };
}

function normalizeMelState(state) {
  const s = state || {};
  const g = unpackGlobals(s);
  const vadThresh = clamp(s.vadThresh ?? s.threshDb ?? (g ? g.f[G.VAD_THRESH] : -26), -48, -12);
  const melContrast = clamp(s.melContrast ?? 1.05, 0.5, 2.2);
  const head = clamp(s.head ?? s.vHead ?? (g ? g.u[G.V_HEAD] : 0), 0, 63) | 0;
  const vadState = clamp(s.vadState ?? s.state ?? (g ? g.u[G.V_STATE] : 2), 0, 4) | 0;
  const rmsDb = clamp(s.rmsDb ?? (g ? g.f[G.V_RMS_DB] : -21.4), -60, 0);
  const pitchHz = clamp(s.pitchHz ?? (g ? g.f[G.V_PITCH_HZ] : 154), 0, 500);
  const vadProb = clamp(s.vadProb ?? s.prob ?? (g ? g.f[G.V_PROB] : 0.86), 0, 1);
  const commits = Math.max(0, Number(s.commits ?? (g ? g.u[G.V_COMMITS] : 2)) | 0);

  let spec = s.spec;
  let vadH = s.vadH;
  let rmsH = s.rmsH;
  let pitH = s.pitH;
  if (!spec && s.memory && Number.isFinite(s.melPtr)) {
    const buf = s.memory.buffer || s.memory;
    const p = s.melPtr;
    spec = new Float32Array(buf, p, 2048);
    vadH = new Uint32Array(buf, p + 8704, 64);
    rmsH = new Float32Array(buf, p + 8960, 64);
    pitH = new Float32Array(buf, p + 9216, 64);
  }
  if (!spec || spec.length < 2048 || !vadH || !rmsH || !pitH) {
    const fb = buildMelFallback(vadThresh);
    spec = spec || fb.spec;
    vadH = vadH || fb.vadH;
    rmsH = rmsH || fb.rmsH;
    pitH = pitH || fb.pitH;
  }

  return { spec, vadH, rmsH, pitH, head, vadState, rmsDb, pitchHz, vadThresh, vadProb, commits, melContrast };
}

export function drawMelVadStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 960)));
  const H = Math.max(240, Math.round(fin(h, 640)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const s = normalizeMelState(state);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const vadLabel = VAD_NAMES[s.vadState] || "Silence";
  const vadCol = VAD_COLS[s.vadState] || PAL.muted;
  const hh = drawHeaderBar(
    ctx,
    W,
    "03 · 80-BIN LOG-MEL FILTERBANK SPECTROGRAM & VAD GATE",
    "03 MEL / VAD GATE",
    [
      { text: `F0 ${Math.round(s.pitchHz)} Hz`, color: PAL.ok, border: PAL.rule },
      { text: `RMS ${s.rmsDb.toFixed(1)} dB`, color: PAL.info, border: PAL.rule },
      {
        text: `VAD ${vadLabel.toUpperCase()}`,
        color: vadCol === PAL.rule ? PAL.secondary : vadCol,
        bg: hexAlpha(vadCol === PAL.rule ? PAL.edge : vadCol, 0.14),
        border: vadCol === PAL.rule ? PAL.edge : vadCol,
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * 0.62) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(96, bodyH - topH - pad);

  // ---- TOP MAIN PANE (62%): 80-Bin Log-Mel Filterbank Spectrogram ----
  const melPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    narrow ? "80-BIN LOG-MEL SPECTROGRAM" : "80-BIN LOG-MEL FILTERBANK SPECTROGRAM (FIELD SIGNALS LUT)",
    `COMMITS ${s.commits} · PROB ${(s.vadProb * 100).toFixed(0)}%`,
    PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(melPlate.innerX, melPlate.innerY, melPlate.innerW, melPlate.innerH);
  ctx.clip();

  const axisL = narrow ? 30 : 42;
  const scaleR = narrow ? 0 : 18;
  const wfX = melPlate.innerX + axisL + 4;
  const wfY = melPlate.innerY + 8;
  const wfW = Math.max(60, melPlate.innerW - axisL - scaleR - 14);
  const wfH = Math.max(48, melPlate.innerH - 22);

  const bins80 = 80;
  const cw = wfW / 64;
  const ch = wfH / bins80;
  for (let col = 0; col < 64; col++) {
    const idx = (s.head + col) % 64;
    const base = idx * 32;
    const rx = wfX + col * cw;
    const rw = Math.ceil(cw + 0.35);
    for (let b = 0; b < bins80; b++) {
      const mPos = (b / (bins80 - 1)) * 31;
      const m0 = Math.floor(mPos);
      const m1 = Math.min(31, m0 + 1);
      const frac = mPos - m0;
      const e = (fin(s.spec[base + m0]) * (1 - frac) + fin(s.spec[base + m1]) * frac) * s.melContrast;
      ctx.fillStyle = fieldColor(e);
      ctx.fillRect(rx, wfY + (bins80 - 1 - b) * ch, rw, Math.ceil(ch + 0.35));
    }
  }

  // Exact Mel-spaced Hz ticks: 0, 1k, 2k, 4k, 8k Hz
  const melMax = 2595 * Math.log10(1 + 8000 / 700);
  const hzTicks = [
    [0, "0 Hz"],
    [1000, "1k Hz"],
    [2000, "2k Hz"],
    [4000, "4k Hz"],
    [8000, "8k Hz"],
  ];
  ctx.font = `500 ${narrow ? 7.4 : 8}px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const [hz, lbl] of hzTicks) {
    const norm = hz === 0 ? 0 : (2595 * Math.log10(1 + hz / 700)) / melMax;
    const ty = wfY + (1 - norm) * wfH;
    ctx.strokeStyle = "rgba(243,242,235,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wfX, px(ty));
    ctx.lineTo(wfX + wfW, px(ty));
    ctx.stroke();

    ctx.fillStyle = PAL.muted;
    ctx.fillText(narrow ? lbl.replace(" Hz", "") : lbl, wfX - 4, clamp(ty, wfY + 5, wfY + wfH - 5));
  }

  // F0 pitch contour trace overlaid cleanly
  let seg = [];
  for (let col = 0; col < 64; col++) {
    const pit = fin(s.pitH[(s.head + col) % 64]);
    if (pit > 40) {
      const mNorm = clamp((2595 * Math.log10(1 + pit / 700)) / melMax, 0, 1);
      seg.push([wfX + (col + 0.5) * cw, wfY + (1 - mNorm) * wfH]);
    } else if (seg.length >= 2) {
      drawPolyline(ctx, seg, PAL.ok, 1.5, false);
      seg = [];
    } else {
      seg = [];
    }
  }
  if (seg.length >= 2) drawPolyline(ctx, seg, PAL.ok, 1.5, false);

  // Scrolling time-frame write-head marker at live right edge
  const headX = Math.round(wfX + wfW - Math.max(2, cw * 0.5));
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(headX + 0.5, wfY);
  ctx.lineTo(headX + 0.5, wfY + wfH);
  ctx.stroke();
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(headX - 2, wfY - 3, 5, 4);

  // Spectrogram frame border + time axis caption
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(wfX + 0.5, wfY + 0.5, wfW - 1, wfH - 1);

  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("-64f", wfX, wfY + wfH + 3);
  ctx.textAlign = "center";
  ctx.fillText("TIME FRAMES (LOG-MEL 80B)", wfX + wfW * 0.5, wfY + wfH + 3);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.signal;
  ctx.fillText("NOW", wfX + wfW, wfY + wfH + 3);

  // Desktop vertical Field Signals LUT scale bar
  if (scaleR > 0) {
    const sx = wfX + wfW + 6;
    const sw = 8;
    for (let y = 0; y < wfH; y += 2) {
      const t = 1 - y / Math.max(1, wfH - 1);
      ctx.fillStyle = fieldColor(t);
      ctx.fillRect(sx, wfY + y, sw, 2);
    }
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(sx + 0.5, wfY + 0.5, sw - 1, wfH - 1);
  }
  ctx.restore();

  // ---- BOTTOM PANE (38%): Live VAD RMS Envelope & Draggable dBFS Threshold Scope ----
  const vadPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    narrow ? "VAD RMS & THRESHOLD" : "VOICE ACTIVITY DETECTOR (VAD) RMS ENVELOPE & dBFS THRESHOLD",
    `F0 ${Math.round(s.pitchHz)} Hz`,
    PAL.ok,
  );

  const minDb = -60;
  const maxDb = 0;
  let vadRect = { x: vadPlate.innerX + 36, y: vadPlate.innerY + 24, w: 120, h: 60, minDb, maxDb };

  ctx.save();
  ctx.beginPath();
  ctx.rect(vadPlate.innerX, vadPlate.innerY, vadPlate.innerW, vadPlate.innerH);
  ctx.clip();

  const ribbonX = vadPlate.innerX + axisL + 4;
  const ribbonW = Math.max(60, vadPlate.innerW - axisL - 12);
  const ribbonY = vadPlate.innerY + 5;
  const ribbonH = 10;

  // 5-state VAD timeline ribbon
  const segW = ribbonW / 64;
  for (let col = 0; col < 64; col++) {
    const st = clamp(s.vadH[(s.head + col) % 64], 0, 4);
    ctx.fillStyle = VAD_COLS[st] || PAL.rule;
    ctx.fillRect(ribbonX + col * segW, ribbonY, Math.ceil(segW + 0.1), ribbonH);
  }
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(ribbonX + 0.5, ribbonY + 0.5, ribbonW - 1, ribbonH - 1);

  ctx.font = `500 7.4px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("FSM", ribbonX - 4, ribbonY + ribbonH * 0.5);

  // Compact 5-state legend strip right below ribbon
  const legY = ribbonY + ribbonH + 3;
  const legH = 12;
  ctx.font = `600 ${narrow ? 7.2 : 8}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let lx = ribbonX;
  for (let i = 0; i < 5; i++) {
    const lbl = narrow ? VAD_NAMES[i].slice(0, 5) : VAD_NAMES[i];
    const tw = Math.ceil(ctx.measureText(lbl).width);
    if (lx + tw + 12 > ribbonX + ribbonW) break;
    const isAct = s.vadState === i;
    ctx.fillStyle = VAD_COLS[i];
    ctx.fillRect(lx, legY + 3, 6, 6);
    ctx.fillStyle = isAct ? PAL.ink : PAL.muted;
    ctx.fillText(lbl, lx + 9, legY + 6.5);
    lx += tw + (narrow ? 12 : 18);
  }

  // RMS Envelope Scope rect (`vadRect`)
  const scopeY = legY + legH + 4;
  const scopeH = Math.max(36, vadPlate.innerY + vadPlate.innerH - scopeY - 6);
  vadRect = { x: Math.round(ribbonX), y: Math.round(scopeY), w: Math.round(ribbonW), h: Math.round(scopeH), minDb, maxDb };

  drawGrid(ctx, vadRect.x, vadRect.y, vadRect.w, vadRect.h, 8, 3);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(vadRect.x + 0.5, vadRect.y + 0.5, vadRect.w - 1, vadRect.h - 1);

  const dbToY = (db) => vadRect.y + (1 - clamp((db - minDb) / (maxDb - minDb), 0, 1)) * vadRect.h;
  const thrY = dbToY(s.vadThresh);

  // Shaded open-gate region above threshold
  const openH = Math.max(0, thrY - vadRect.y);
  ctx.fillStyle = s.vadState === 2
    ? hexAlpha(PAL.signal, 0.11)
    : hexAlpha(PAL.ok, 0.06);
  ctx.fillRect(vadRect.x + 1, vadRect.y + 1, vadRect.w - 2, Math.max(0, openH - 1));

  // Scrolling RMS dBFS trace + vertical stem fill
  const rmsPts = [];
  for (let col = 0; col < 64; col++) {
    const db = fin(s.rmsH[(s.head + col) % 64], -55);
    const rx = vadRect.x + (col / 63) * vadRect.w;
    const ry = dbToY(db);
    rmsPts.push([rx, ry]);
    const barH = Math.max(0, vadRect.y + vadRect.h - ry - 1);
    ctx.fillStyle = db >= s.vadThresh ? hexAlpha(PAL.signal, 0.22) : hexAlpha(PAL.info, 0.14);
    ctx.fillRect(rx, ry, Math.max(1.5, vadRect.w / 64), barH);
  }
  drawPolyline(ctx, rmsPts, PAL.info, 1.6, false);

  // Highlight active above-threshold trace segments in signal orange
  let hotSeg = [];
  for (let col = 0; col < 64; col++) {
    const db = fin(s.rmsH[(s.head + col) % 64], -55);
    if (db >= s.vadThresh) {
      hotSeg.push(rmsPts[col]);
    } else if (hotSeg.length >= 2) {
      drawPolyline(ctx, hotSeg, PAL.signal, 1.9, false);
      hotSeg = [];
    } else {
      hotSeg = [];
    }
  }
  if (hotSeg.length >= 2) drawPolyline(ctx, hotSeg, PAL.signal, 1.9, false);

  // Machined horizontal #ff713d draggable threshold line
  const thrPy = Math.round(thrY);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(vadRect.x, thrPy + 0.5);
  ctx.lineTo(vadRect.x + vadRect.w, thrPy + 0.5);
  ctx.stroke();

  // Machined end-cap handles
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(vadRect.x, thrPy - 3, 4, 7);
  ctx.fillRect(vadRect.x + vadRect.w - 4, thrPy - 3, 4, 7);

  // Left-side THRESH tag (strictly on left half, clamped vertically inside vadRect)
  const thrTagText = narrow ? `THR ${Math.round(s.vadThresh)} dB` : `THRESH ${Math.round(s.vadThresh)} dBFS`;
  const thrTagY = clamp(thrPy - 7, vadRect.y + 2, vadRect.y + vadRect.h - 16);
  const leftTagBox = drawTag(ctx, vadRect.x + 8, thrTagY, thrTagText, PAL.signal, PAL.bed, PAL.signal, "left", 14);

  // Right-side live RMS + pitch readout (strictly on right, guaranteed zero overlap with left THRESH tag)
  const rmsText = narrow
    ? `RMS ${s.rmsDb.toFixed(1)} · ${Math.round(s.pitchHz)}Hz`
    : `RMS ${s.rmsDb.toFixed(1)} dBFS · F0 ${Math.round(s.pitchHz)} Hz`;
  ctx.font = `600 8.2px ${FONT_MONO}`;
  const rW = Math.ceil(ctx.measureText(rmsText).width) + 8;
  if (vadRect.x + vadRect.w - rW - 8 > leftTagBox.x + leftTagBox.w + 6) {
    drawTag(ctx, vadRect.x + vadRect.w - 6, vadRect.y + 3, rmsText, PAL.ink, PAL.bed, PAL.edge, "right", 14);
  }

  // dBFS left axis ticks
  ctx.font = `500 7.4px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("0dB", vadRect.x - 4, vadRect.y + 5);
  ctx.fillText("-30", vadRect.x - 4, dbToY(-30));
  ctx.fillText("-60", vadRect.x - 4, vadRect.y + vadRect.h - 5);

  ctx.restore();
  ctx.restore();
  return { vadRect };
}

// ============================================================================
// STAGE 3: LoRA ΔW HEATMAP, RANK SPECTRUM & TEMPERATURE RELIABILITY BENCH
// ============================================================================
function buildLoraFallback(rank, calibTemp) {
  const delta = new Float32Array(256);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      let acc = 0;
      for (let k = 0; k < rank; k++) {
        const b = Math.sin((r + 1) * (k + 1) * 0.43) / Math.sqrt(k + 1);
        const a = Math.cos((c + 1) * (k + 1) * 0.37) / Math.sqrt(k + 1);
        acc += b * a;
      }
      delta[r * 16 + c] = clamp((acc * 1.4) / Math.sqrt(rank), -1, 1);
    }
  }
  const bins = new Float32Array(60);
  const tFactor = clamp(Math.abs(calibTemp - 1.85) / 1.5, 0, 1);
  for (let b = 0; b < 10; b++) {
    const conf = (b + 0.5) / 10;
    const rawAcc = clamp(conf * 0.78 + 0.04, 0.05, 0.96);
    const calAcc = clamp(conf + (rawAcc - conf) * tFactor * 0.65, 0.04, 0.98);
    const cnt = 12 + ((b * 7) % 18);
    bins[b * 6 + 0] = conf;
    bins[b * 6 + 1] = rawAcc;
    bins[b * 6 + 2] = cnt;
    bins[b * 6 + 3] = conf;
    bins[b * 6 + 4] = calAcc;
    bins[b * 6 + 5] = cnt;
  }
  return { delta, bins };
}

function normalizeLoraState(state) {
  const s = state || {};
  const g = unpackGlobals(s);
  const rank = clamp(s.rank ?? s.loraRank ?? (g ? g.u[G.LORA_RANK] : 8), 4, 16) | 0;
  const calibTemp = clamp(s.calibTemp ?? s.calT ?? s.temp ?? (g ? g.f[G.CALIB_TEMP] : 1.85), 0.5, 3.5);
  const precFloor = clamp(s.precFloor ?? (g ? g.f[G.PREC_FLOOR] : 0.95), 0.8, 0.99);

  let delta = s.delta;
  let bins = s.bins;
  if (!delta && s.memory && Number.isFinite(s.loraPtr)) {
    const buf = s.memory.buffer || s.memory;
    const p = s.loraPtr;
    delta = new Float32Array(buf, p, 256);
    bins = new Float32Array(buf, p + 1024, 60);
  }
  if (!delta || delta.length < 256 || !bins || bins.length < 60) {
    const fb = buildLoraFallback(rank, calibTemp);
    delta = delta || fb.delta;
    bins = bins || fb.bins;
  }

  let frobSq = 0;
  for (let i = 0; i < 256; i++) frobSq += fin(delta[i]) * fin(delta[i]);
  const calcNorm = Math.sqrt(frobSq);
  const calcParamPct = ((2 * 512 * rank) / (512 * 512)) * 100;

  let rawEce = 0;
  let calEce = 0;
  let rawN = 0;
  let calN = 0;
  for (let b = 0; b < 10; b++) {
    const rConf = fin(bins[b * 6], (b + 0.5) / 10);
    const rAcc = fin(bins[b * 6 + 1]);
    const rCnt = Math.max(0, fin(bins[b * 6 + 2]));
    const cConf = fin(bins[b * 6 + 3], (b + 0.5) / 10);
    const cAcc = fin(bins[b * 6 + 4]);
    const cCnt = Math.max(0, fin(bins[b * 6 + 5]));
    rawEce += Math.abs(rAcc - rConf) * rCnt;
    rawN += rCnt;
    calEce += Math.abs(cAcc - cConf) * cCnt;
    calN += cCnt;
  }
  const eceRaw = fin(s.eceRaw ?? (g ? g.f[G.L_ECE_RAW] : (rawN ? rawEce / rawN : 0.142)), 0.142);
  const eceCal = fin(s.eceCal ?? (g ? g.f[G.L_ECE_CAL] : (calN ? calEce / calN : 0.031)), 0.031);
  const nllRaw = fin(s.nllRaw ?? (g ? g.f[G.L_NLL_RAW] : 0.512), 0.512);
  const nllCal = fin(s.nllCal ?? (g ? g.f[G.L_NLL_CAL] : 0.348), 0.348);
  const rec90 = clamp(s.rec90 ?? (g ? g.f[G.L_REC90] : 0.914), 0, 1);
  const rec95 = clamp(s.rec95 ?? (g ? g.f[G.L_REC95] : 0.842), 0, 1);
  const paramPct = fin(s.paramPct ?? (g ? g.f[G.L_PARAM_PCT] : calcParamPct), calcParamPct);
  const deltaNorm = fin(s.deltaNorm ?? (g ? g.f[G.L_DELTA_NRM] : calcNorm), calcNorm);

  return {
    rank, calibTemp, precFloor, delta, bins,
    eceRaw, eceCal, nllRaw, nllCal, rec90, rec95, paramPct, deltaNorm,
    selectedBin: Number.isInteger(s.selectedBin) ? s.selectedBin : -1,
    hoverBin: Number.isInteger(s.hoverBin) ? s.hoverBin : -1,
  };
}

export function drawLoraCalibStage(ctx, w, h, state = {}) {
  const W = Math.max(240, Math.round(fin(w, 960)));
  const H = Math.max(240, Math.round(fin(h, 640)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(state);
  const s = normalizeLoraState(state);
  const binHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `04 · LoRA ADAPTER (r=${s.rank}) & TEMPERATURE CALIBRATION BENCH`,
    `04 LoRA r=${s.rank} / ECE`,
    [
      { text: `r=${s.rank} (${s.paramPct.toFixed(1)}%)`, color: PAL.info, border: PAL.rule },
      { text: `T=${s.calibTemp.toFixed(2)}`, color: PAL.signal, bg: hexAlpha(PAL.signal, 0.12), border: PAL.signal },
      { text: `ECE ${s.eceRaw.toFixed(3)}→${s.eceCal.toFixed(3)}`, color: s.eceCal <= s.eceRaw ? PAL.ok : PAL.warn, border: PAL.rule },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);

  let leftBox;
  let rightBox;
  if (narrow) {
    const lh = Math.round(bodyH * 0.45) - 3;
    leftBox = { x: pad, y: bodyY, w: bodyW, h: lh };
    rightBox = { x: pad, y: bodyY + lh + 6, w: bodyW, h: bodyH - lh - 6 };
  } else {
    const lw = Math.round(bodyW * 0.44) - Math.round(pad * 0.5);
    leftBox = { x: pad, y: bodyY, w: lw, h: bodyH };
    rightBox = { x: pad + lw + pad, y: bodyY, w: bodyW - lw - pad, h: bodyH };
  }

  // ---- LEFT PANE: LoRA ΔW = B · A Heatmap & Rank Energy Spectrum ----
  const loraPlate = drawPlate(
    ctx,
    leftBox.x,
    leftBox.y,
    leftBox.w,
    leftBox.h,
    narrow ? "LoRA ΔW = B·A & RANK" : "LoRA LOW-RANK ADAPTER ΔW = B · A & RANK SPECTRUM",
    `‖ΔW‖F ${s.deltaNorm.toFixed(2)}`,
    PAL.info,
  );
  ctx.save();
  ctx.beginPath();
  ctx.rect(loraPlate.innerX, loraPlate.innerY, loraPlate.innerW, loraPlate.innerH);
  ctx.clip();

  const footH = narrow ? 36 : 48;
  const topAreaH = Math.max(64, loraPlate.innerH - footH - 8);
  const rowEnergy = new Float32Array(16);
  let maxRowE = 1e-4;
  for (let r = 0; r < 16; r++) {
    let e = 0;
    for (let c = 0; c < 16; c++) {
      const v = fin(s.delta[r * 16 + c]);
      e += v * v;
    }
    rowEnergy[r] = Math.sqrt(e);
    if (rowEnergy[r] > maxRowE) maxRowE = rowEnergy[r];
  }
  const sortedE = Array.from(rowEnergy).sort((a, b) => b - a);

  const sideBySide = narrow || loraPlate.innerW >= 340;
  let matSide;
  let mx;
  let my;
  let spX;
  let spY;
  let spW;
  let spH;

  if (sideBySide) {
    matSide = Math.max(56, Math.floor(Math.min(topAreaH - 16, loraPlate.innerW * 0.48 - 10)));
    mx = loraPlate.innerX + 8;
    my = loraPlate.innerY + Math.round((topAreaH - matSide) * 0.5) + 4;
    spX = mx + matSide + 12;
    spY = my;
    spW = Math.max(48, loraPlate.innerX + loraPlate.innerW - spX - 8);
    spH = matSide;
  } else {
    matSide = Math.max(64, Math.floor(Math.min(loraPlate.innerW - 24, topAreaH * 0.56)));
    mx = Math.round(loraPlate.innerX + (loraPlate.innerW - matSide) * 0.5);
    my = loraPlate.innerY + 8;
    spX = loraPlate.innerX + 10;
    spY = my + matSide + 14;
    spW = loraPlate.innerW - 20;
    spH = Math.max(36, loraPlate.innerY + topAreaH - spY);
  }

  // 16x16 diverging steel-ice / bed / signal-orange heatmap
  const cs = matSide / 16;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const v = fin(s.delta[r * 16 + c]);
      ctx.fillStyle = divergeColor(v * 1.45);
      ctx.fillRect(mx + c * cs, my + r * cs, Math.ceil(cs + 0.2), Math.ceil(cs + 0.2));
    }
  }
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, matSide - 1, matSide - 1);

  // Diverging legend under/above matrix
  ctx.font = `500 7.4px ${FONT_MONO}`;
  ctx.textBaseline = "bottom";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.info;
  ctx.fillText("-ΔW", mx, my - 2);
  ctx.textAlign = "center";
  ctx.fillStyle = PAL.muted;
  ctx.fillText("16×16", mx + matSide * 0.5, my - 2);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.signal;
  ctx.fillText("+ΔW", mx + matSide, my - 2);

  // Rank Energy Spectrum bars
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("RANK SPECTRUM σₖ", spX, spY);

  const bTop = spY + 13;
  const bH = Math.max(20, spH - 16);
  drawGrid(ctx, spX, bTop, spW, bH, 4, 2);
  const bw = spW / 16;
  for (let k = 0; k < 16; k++) {
    const active = k < s.rank;
    const bh = clamp((sortedE[k] / maxRowE) * (bH - 4), 2, bH - 2);
    const bx = Math.round(spX + k * bw + 1);
    const barW = Math.max(2, Math.floor(bw - 2));
    ctx.fillStyle = active ? (k < 4 ? PAL.signal : k < 8 ? PAL.warn : PAL.info) : PAL.raised;
    ctx.fillRect(bx, Math.round(bTop + bH - bh), barW, Math.round(bh));
  }
  // Rank cutoff vertical dashed line
  const cutX = Math.round(spX + (s.rank / 16) * spW);
  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(cutX + 0.5, bTop);
  ctx.lineTo(cutX + 0.5, bTop + bH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(spX + 0.5, bTop + 0.5, spW - 1, bH - 1);

  // Rank Parameter Footprint Bar (r=4 / r=8 / r=16, % params, ||ΔW||_F)
  const fpY = loraPlate.innerY + loraPlate.innerH - footH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(loraPlate.innerX, fpY, loraPlate.innerW, footH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(loraPlate.innerX, px(fpY));
  ctx.lineTo(loraPlate.innerX + loraPlate.innerW, px(fpY));
  ctx.stroke();

  const fpX = loraPlate.innerX + 8;
  const fpW = loraPlate.innerW - 16;
  let rxCursor = fpX;
  for (const rOpt of [4, 8, 16]) {
    const isSel = s.rank === rOpt;
    const tag = drawTag(
      ctx,
      rxCursor,
      fpY + 4,
      `r=${rOpt}`,
      isSel ? PAL.signal : PAL.muted,
      isSel ? hexAlpha(PAL.signal, 0.14) : PAL.bed,
      isSel ? PAL.signal : PAL.rule,
      "left",
      13,
    );
    rxCursor += tag.w + 4;
  }
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(
    fitText(ctx, `${s.paramPct.toFixed(2)}% PARAMS · ‖ΔW‖ ${s.deltaNorm.toFixed(2)}`, Math.max(40, fpX + fpW - rxCursor - 4)),
    fpX + fpW,
    fpY + 10.5,
  );

  // Footprint fill bar
  const trackY = fpY + (narrow ? 22 : 26);
  const trackH = narrow ? 8 : 11;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(fpX, trackY, fpW, trackH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(fpX + 0.5, trackY + 0.5, fpW - 1, trackH - 1);
  const fillW = Math.max(4, Math.round(clamp(s.rank / 16, 0.1, 1) * (fpW - 2)));
  ctx.fillStyle = PAL.info;
  ctx.fillRect(fpX + 1, trackY + 1, fillW, trackH - 2);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(fpX + 1 + fillW - 3, trackY + 1, 3, trackH - 2);
  ctx.restore();

  // ---- RIGHT PANE: Temperature-Scaled Reliability Diagram & Precision-Floor Bench ----
  const calPlate = drawPlate(
    ctx,
    rightBox.x,
    rightBox.y,
    rightBox.w,
    rightBox.h,
    narrow ? "RELIABILITY & TEMP CAL" : "TEMPERATURE-SCALED RELIABILITY DIAGRAM & PRECISION-FLOOR BENCH",
    `T=${s.calibTemp.toFixed(2)}`,
    PAL.signal,
  );

  let tempRect = { x: calPlate.innerX + 10, y: calPlate.innerY + calPlate.innerH - 26, w: 120, h: 18, minT: 0.5, maxT: 3.5 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(calPlate.innerX, calPlate.innerY, calPlate.innerW, calPlate.innerH);
  ctx.clip();

  const metricsH = narrow ? 28 : 34;
  const railH = narrow ? 24 : 28;
  const legTopH = 15;
  const axisL = narrow ? 24 : 30;
  const chartX = calPlate.innerX + axisL + 4;
  const chartY = calPlate.innerY + legTopH + 4;
  const chartW = Math.max(60, calPlate.innerW - axisL - 12);
  const chartH = Math.max(44, calPlate.innerH - legTopH - metricsH - railH - 24);

  drawGrid(ctx, chartX, chartY, chartW, chartH, 10, 4);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(chartX + 0.5, chartY + 0.5, chartW - 1, chartH - 1);

  // Perfect calibration diagonal y = x
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(chartX, chartY + chartH);
  ctx.lineTo(chartX + chartW, chartY);
  ctx.stroke();
  ctx.setLineDash([]);

  const binStep = chartW / 10;
  let activeBin = s.hoverBin >= 0 ? clamp(s.hoverBin, 0, 9) : (s.selectedBin >= 0 ? clamp(s.selectedBin, 0, 9) : -1);
  for (let b = 0; b < 10; b++) {
    const bx = Math.round(chartX + b * binStep);
    const bw = Math.max(6, Math.floor(binStep));
    const hit = { idx: b, x: bx, y: chartY, w: bw, h: chartH };
    binHits.push(hit);
    if (ptr && inRect(ptr, hit)) activeBin = b;
  }

  for (let b = 0; b < 10; b++) {
    const hit = binHits[b];
    const rAcc = clamp(fin(s.bins[b * 6 + 1]), 0, 1);
    const rCnt = fin(s.bins[b * 6 + 2]);
    const cAcc = clamp(fin(s.bins[b * 6 + 4]), 0, 1);
    const cCnt = fin(s.bins[b * 6 + 5]);
    const ideal = (b + 0.5) / 10;
    const isAct = b === activeBin;

    if (isAct) {
      ctx.fillStyle = hexAlpha(PAL.signal, 0.08);
      ctx.fillRect(hit.x, chartY, hit.w, chartH);
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1;
      ctx.strokeRect(hit.x + 0.5, chartY + 0.5, hit.w - 1, chartH - 1);
    }

    const gap = Math.max(1, Math.floor(hit.w * 0.1));
    const barW = Math.max(3, Math.floor((hit.w - gap * 3) * 0.5));
    const xRaw = hit.x + gap;
    const xCal = xRaw + barW + gap;

    // Uncalibrated bar: crisp #9da7aa outline
    if (rCnt > 0) {
      const rh = Math.max(2, Math.round(rAcc * chartH));
      ctx.fillStyle = hexAlpha(PAL.raised, 0.7);
      ctx.fillRect(xRaw, chartY + chartH - rh, barW, rh);
      ctx.strokeStyle = PAL.muted;
      ctx.lineWidth = 1;
      ctx.strokeRect(xRaw + 0.5, chartY + chartH - rh + 0.5, Math.max(2, barW - 1), Math.max(1, rh - 1));
    }

    // Calibrated bar (#9bd8b2) + calibration gap block (#ff713d) relative to y=x
    if (cCnt > 0) {
      const ch = Math.max(2, Math.round(cAcc * chartH));
      const idealH = Math.round(ideal * chartH);
      ctx.fillStyle = isAct ? PAL.signal : hexAlpha(PAL.ok, 0.85);
      ctx.fillRect(xCal, chartY + chartH - ch, barW, ch);

      const gapPx = Math.abs(idealH - ch);
      if (gapPx >= 2) {
        const gTop = chartY + chartH - Math.max(idealH, ch);
        ctx.fillStyle = hexAlpha(PAL.signal, 0.26);
        ctx.fillRect(xCal, gTop, barW, gapPx);
        ctx.strokeStyle = PAL.signal;
        ctx.lineWidth = 1;
        ctx.strokeRect(xCal + 0.5, gTop + 0.5, Math.max(2, barW - 1), Math.max(1, gapPx - 1));
      }
    }

    // X-axis bin labels
    if (!narrow || b % 2 === 0 || b === 9) {
      ctx.font = `500 7.4px ${FONT_MONO}`;
      ctx.fillStyle = isAct ? PAL.signal : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(b === 9 ? "1.0" : `.${b + 1}`, hit.x + hit.w * 0.5, chartY + chartH + 2);
    }
  }

  // Y-axis ticks
  ctx.font = `500 7.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("1.0", chartX - 4, chartY + 4);
  ctx.fillText("0.5", chartX - 4, chartY + chartH * 0.5);
  ctx.fillText("0.0", chartX - 4, chartY + chartH - 3);

  // Top legend / active bin inspector
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  const cly = calPlate.innerY + 9;
  if (activeBin >= 0) {
    const rA = (fin(s.bins[activeBin * 6 + 1]) * 100).toFixed(0);
    const cA = (fin(s.bins[activeBin * 6 + 4]) * 100).toFixed(0);
    const cnt = Math.round(fin(s.bins[activeBin * 6 + 5]));
    ctx.fillStyle = PAL.signal;
    ctx.textAlign = "left";
    ctx.fillText(fitText(ctx, `BIN ${activeBin}: RAW ${rA}% → CAL ${cA}% (n=${cnt})`, chartW), chartX, cly);
  } else {
    let clx = chartX;
    for (const [col, lbl, outline] of [
      [PAL.muted, "RAW", true],
      [PAL.ok, "CAL", false],
      [PAL.signal, "GAP", false],
    ]) {
      const tw = Math.ceil(ctx.measureText(lbl).width);
      if (clx + tw + 14 > chartX + chartW) break;
      if (outline) {
        ctx.strokeStyle = col;
        ctx.strokeRect(clx + 0.5, cly - 3.5, 6, 6);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(clx, cly - 3, 6, 6);
      }
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(lbl, clx + 9, cly + 0.5);
      clx += tw + 16;
    }
  }

  // Metrics & Precision-Floor Bench strip (ECE, NLL, R@P90, R@P95)
  const metY = chartY + chartH + 14;
  const metX = calPlate.innerX + 6;
  const metW = calPlate.innerW - 12;
  const cards = [
    ["ECE", `${s.eceRaw.toFixed(3)}→${s.eceCal.toFixed(3)}`, s.eceCal <= s.eceRaw ? PAL.ok : PAL.warn],
    ["NLL", `${s.nllRaw.toFixed(2)}→${s.nllCal.toFixed(2)}`, PAL.info],
    ["R@P90", `${(s.rec90 * 100).toFixed(1)}%`, PAL.warn],
    ["R@P95", `${(s.rec95 * 100).toFixed(1)}%`, PAL.signal],
  ];
  const cardGap = 4;
  const cardW = (metW - cardGap * 3) / 4;
  for (let i = 0; i < 4; i++) {
    const [k, v, col] = cards[i];
    const cx = Math.round(metX + i * (cardW + cardGap));
    const cw = Math.max(24, Math.floor(cardW));
    ctx.fillStyle = PAL.face;
    ctx.fillRect(cx, metY, cw, metricsH);
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, metY + 0.5, cw - 1, metricsH - 1);
    ctx.font = `500 7.2px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(k, cx + 4, metY + 3);
    ctx.font = `600 ${narrow ? 7.6 : 8.6}px ${FONT_MONO}`;
    ctx.fillStyle = col;
    ctx.textBaseline = "bottom";
    ctx.fillText(fitText(ctx, v, cw - 8), cx + 4, metY + metricsH - 3);
  }

  // Interactive Temperature Scrub Rail (`tempRect`)
  const minT = 0.5;
  const maxT = 3.5;
  const rY = calPlate.innerY + calPlate.innerH - railH - 2;
  const lblLeftW = narrow ? 40 : 54;
  const valRightW = narrow ? 38 : 48;
  const railX = Math.round(metX + lblLeftW);
  const railW = Math.max(48, Math.round(metW - lblLeftW - valRightW));
  tempRect = { x: railX, y: Math.round(rY), w: railW, h: railH, minT, maxT };

  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(narrow ? "TEMP T" : "TEMP SCRUB", metX, rY + railH * 0.5);

  const trackMidY = Math.round(rY + railH * 0.45);
  ctx.fillStyle = PAL.face;
  ctx.fillRect(railX, trackMidY - 3, railW, 6);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(railX + 0.5, trackMidY - 2.5, railW - 1, 5);

  // Reference tick at T=1.00 (uncalibrated) and T=1.85
  const tToX = (t) => railX + clamp((t - minT) / (maxT - minT), 0, 1) * railW;
  for (const [tv, tCol] of [[1.0, PAL.muted], [1.85, PAL.ok]]) {
    const tx = Math.round(tToX(tv));
    ctx.strokeStyle = tCol;
    ctx.beginPath();
    ctx.moveTo(tx + 0.5, trackMidY - 6);
    ctx.lineTo(tx + 0.5, trackMidY + 6);
    ctx.stroke();
  }

  const thumbX = Math.round(tToX(s.calibTemp));
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(railX + 1, trackMidY - 2, Math.max(1, thumbX - railX - 1), 4);

  // Machined square thumb
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(thumbX - 4, trackMidY - 7, 9, 14);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(thumbX - 4.5, trackMidY - 7.5, 10, 15);

  // Endpoint labels
  ctx.font = `500 7px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "bottom";
  ctx.textAlign = "left";
  ctx.fillText("0.5", railX, rY + railH);
  ctx.textAlign = "right";
  ctx.fillText("3.5", railX + railW, rY + railH);

  // Live temperature readout on right
  ctx.font = `600 8.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.signal;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`T=${s.calibTemp.toFixed(2)}`, metX + metW, rY + railH * 0.5);

  ctx.restore();
  ctx.restore();
  return { binHits, tempRect };
}
