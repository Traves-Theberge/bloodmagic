// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Audio Instrumentation Scopes (0px square drafting plates, zero shadowBlur)

import { freqToNote } from "./audio_io.js";
import "../agent-bridge.js";

export const PAL = {
  bed: "#050607",
  stage: "#030507",
  face: "#0e1012",
  raised: "#1b1e21",
  rule: "#303539",
  edge: "#687175",
  ink: "#f3f2eb",
  secondary: "#c5cbcb",
  muted: "#9da7aa",
  signal: "#ff713d",
  focus: "#ffaa72",
  info: "#9ccbdb",
  ok: "#9bd8b2",
  warn: "#f6cb73",
  fault: "#ff8176",
};

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';
const FONT_UI = '"Inter", system-ui, sans-serif';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;

const BALLISTIC_STORE = new WeakMap();
function getBallistics(ctx) {
  let b = BALLISTIC_STORE.get(ctx);
  if (!b) {
    b = {
      vals: new Float32Array([-48, -48, -48, -48, -48]),
      holds: new Float32Array([-48, -48, -48, -48, -48]),
      holdAges: new Float32Array(5),
    };
    BALLISTIC_STORE.set(ctx, b);
  }
  return b;
}

function drawHeaderBar(ctx, w, title, badges = []) {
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

  ctx.font = `600 11px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 10, hh * 0.5 + 0.5);

  let rx = w - 8;
  ctx.font = `500 10px ${FONT_MONO}`;
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + 10;
    if (rx - bw < 220) break;
    const bx = rx - bw;
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(bx, 4, bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.strokeRect(px(bx), 4.5, bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, bx + bw * 0.5, hh * 0.5 + 0.5);
    rx = bx - 5;
  }
  return hh;
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 9.5px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bh = 15;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  ctx.fillStyle = bg;
  ctx.fillRect(Math.round(bx), Math.round(y), bw, bh);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(bx), px(y), bw - 1, bh - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, Math.round(bx) + bw * 0.5, Math.round(y) + bh * 0.5 + 0.5);
  return { x: bx, y, w: bw, h: bh };
}

function drawWipeDivider(ctx, rect, wipeXPx, leftLabel, rightLabel) {
  const x = Math.round(wipeXPx);
  ctx.save();
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, rect.y);
  ctx.lineTo(x + 0.5, rect.y + rect.h);
  ctx.stroke();

  const gy = Math.round(rect.y + rect.h * 0.5 - 14);
  ctx.fillStyle = PAL.face;
  ctx.fillRect(x - 5, gy, 11, 28);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 4.5, gy + 0.5, 10, 27);
  ctx.strokeStyle = PAL.focus;
  for (let i = 0; i < 3; i++) {
    const ty = gy + 9 + i * 5 + 0.5;
    ctx.beginPath();
    ctx.moveTo(x - 2, ty);
    ctx.lineTo(x + 3, ty);
    ctx.stroke();
  }

  if (x - rect.x > 64) {
    drawTag(ctx, x - 6, rect.y + 5, leftLabel, PAL.muted, PAL.bed, PAL.rule, "right");
  }
  if (rect.x + rect.w - x > 68) {
    drawTag(ctx, x + 7, rect.y + 5, rightLabel, PAL.signal, PAL.bed, PAL.signal, "left");
  }
  ctx.restore();
}

function drawCrosshairBox(ctx, rect, ptrX, ptrY, lines) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  ctx.strokeStyle = "rgba(104,113,117,0.65)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(ptrX), rect.y);
  ctx.lineTo(px(ptrX), rect.y + rect.h);
  ctx.moveTo(rect.x, px(ptrY));
  ctx.lineTo(rect.x + rect.w, px(ptrY));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(ptrX) - 2, Math.round(ptrY) - 2, 5, 5);

  ctx.font = `500 10px ${FONT_MONO}`;
  let maxW = 0;
  for (const line of lines) {
    const lw = ctx.measureText(line).width;
    if (lw > maxW) maxW = lw;
  }
  const bw = Math.ceil(maxW) + 16;
  const bh = lines.length * 14 + 10;
  const flipX = ptrX + bw + 14 > rect.x + rect.w;
  const bx = clamp(flipX ? ptrX - bw - 10 : ptrX + 10, rect.x + 4, rect.x + rect.w - bw - 4);
  const by = clamp(ptrY - bh - 8 < rect.y + 4 ? ptrY + 10 : ptrY - bh - 8, rect.y + 4, rect.y + rect.h - bh - 4);

  ctx.fillStyle = "rgba(5,6,7,0.94)";
  ctx.fillRect(Math.round(bx), Math.round(by), bw, bh);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(bx), px(by), bw - 1, bh - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(bx), Math.round(by), 2, bh);

  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = i === 0 ? PAL.ink : PAL.secondary;
    ctx.fillText(lines[i], Math.round(bx) + 8, Math.round(by) + 5 + i * 14);
  }
  ctx.restore();
}

function drawVectorscopeInset(ctx, rect, live, waveFallback) {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(x), px(y), w - 1, h - 1);

  const cx = x + w * 0.5;
  const cy = y + (h - 20) * 0.5 + 2;
  const rad = Math.min(w, h - 22) * 0.41;

  // Polar graticule (Umbra precision)
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 0.8;
  for (let r = 1; r <= 3; r++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (rad * r) / 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy);
  ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad);
  const d = rad * 0.7071;
  ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
  ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d);
  ctx.stroke();

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("M", cx, cy - rad - 5);
  ctx.fillText("L", cx - d - 6, cy - d - 2);
  ctx.fillText("R", cx + d + 6, cy - d - 2);

  const corr = live && Number.isFinite(live.corr) ? live.corr : 0.74;
  const ls = live && live.leftSlice ? live.leftSlice : null;
  const rs = live && live.rightSlice ? live.rightSlice : null;
  const count = ls && rs ? Math.min(ls.length, rs.length) : (waveFallback ? waveFallback.length : 0);

  if (count > 2) {
    let peak = 0.05;
    for (let i = 0; i < count; i++) {
      const l = ls ? ls[i] : waveFallback[i];
      const r = rs ? rs[i] : waveFallback[(i + 5) % count] * 0.92;
      const m = Math.hypot(l, r);
      if (m > peak) peak = m;
    }
    const sc = (rad * 0.86) / peak;
    const neg = corr < 0;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const l = ls ? ls[i] : waveFallback[i];
      const r = rs ? rs[i] : waveFallback[(i + 5) % count] * 0.92;
      const px0 = cx + (l - r) * 0.7071 * sc;
      const py0 = cy - (l + r) * 0.7071 * sc;
      if (i === 0) ctx.moveTo(px0, py0);
      else ctx.lineTo(px0, py0);
    }
    ctx.strokeStyle = neg ? "rgba(255,113,61,0.22)" : "rgba(156,203,219,0.22)";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = neg ? PAL.signal : PAL.info;
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }

  // Bottom correlation strip
  const by = y + h - 18;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(x + 1, by, w - 2, 17);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(x, px(by));
  ctx.lineTo(x + w, px(by));
  ctx.stroke();

  const barX = x + 6;
  const barW = w - 58;
  const barY = by + 7;
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(barX, barY, barW, 4);
  const midX = barX + barW * 0.5;
  const curX = barX + clamp((corr + 1) * 0.5, 0, 1) * barW;
  ctx.fillStyle = corr < 0 ? PAL.fault : corr < 0.25 ? PAL.warn : PAL.ok;
  ctx.fillRect(Math.min(midX, curX), barY, Math.max(2, Math.abs(curX - midX)), 4);
  ctx.fillStyle = PAL.edge;
  ctx.fillRect(Math.round(midX), barY - 1, 1, 6);

  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = corr < 0 ? PAL.fault : PAL.secondary;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText((corr >= 0 ? "+" : "") + corr.toFixed(2), x + w - 5, by + 9);
  ctx.restore();
}

// ============================================================================
// MODE 0: LOUDNESS & 4x TRUE-PEAK PARADE + STEREO VECTORSCOPE
// ============================================================================
export function drawLoudnessStage(ctx, w, h, state = {}) {
  const d = state.lufs || state;
  const live = state.live || null;
  const wipeX = clamp(Number.isFinite(state.wipeX) ? state.wipeX : 0.5, 0.1, 0.9);
  const targetLufs = Number.isFinite(d.targetLufs) ? d.targetLufs : -14.0;
  const ceilingDbtp = Number.isFinite(d.ceilingDbtp) ? d.ceilingDbtp : -1.0;
  const appliedGain = Number.isFinite(d.appliedGainDb) ? d.appliedGainDb : (Number.isFinite(state.appliedGainDb) ? state.appliedGainDb : 0);
  const integ = Number.isFinite(d.integratedLufs) ? d.integratedLufs : targetLufs;
  const rawInteg = Number.isFinite(d.rawIntegratedLufs) ? d.rawIntegratedLufs : integ - appliedGain;
  const tp = Number.isFinite(d.truePeakDbtp) ? d.truePeakDbtp : (live ? live.truePeakDb : -1.2);
  const compliant = d.compliant !== undefined ? d.compliant : (Math.abs(integ - targetLufs) <= 1.2 && tp <= ceilingDbtp + 0.05);

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, w < 540 ? "01 LOUDNESS" : "01 LOUDNESS PARADE · BS.1770-4 / 4× TRUE-PEAK", [
    { text: `TGT ${targetLufs.toFixed(1)} LUFS`, color: PAL.signal, border: PAL.rule },
    { text: `CEIL ${ceilingDbtp.toFixed(1)} dBTP`, color: PAL.secondary, border: PAL.rule },
    { text: `GAIN ${appliedGain >= 0 ? "+" : ""}${appliedGain.toFixed(1)} dB`, color: PAL.info, border: PAL.rule },
    { text: compliant ? "COMPLIANT" : "OVER CEIL", color: compliant ? PAL.ok : PAL.fault, border: compliant ? PAL.ok : PAL.fault },
  ]);

  const padL = 48;
  const padR = 12;
  const padT = hh + 8;
  const padB = 22;
  const plotRect = {
    x: padL,
    y: padT,
    w: Math.max(120, w - padL - padR),
    h: Math.max(100, h - padT - padB),
  };

  const upperH = Math.round(plotRect.h * 0.62);
  const lowerY = plotRect.y + upperH + 1;
  const lowerH = plotRect.h - upperH - 1;
  const wipeXPx = plotRect.x + plotRect.w * wipeX;

  const dbMin = -42;
  const dbMax = 0;
  const dbToY = (db) => plotRect.y + ((dbMax - clamp(db, dbMin, dbMax)) / (dbMax - dbMin)) * upperH;
  const targetYPx = dbToY(targetLufs);
  const ceilYPx = dbToY(ceilingDbtp);

  // Plot frame & background
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(plotRect.x, plotRect.y, plotRect.w, plotRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(plotRect.x), px(plotRect.y), plotRect.w - 1, plotRect.h - 1);

  // Horizontal LUFS graticule
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let db = 0; db >= dbMin; db -= 6) {
    const gy = dbToY(db);
    ctx.strokeStyle = db === 0 ? PAL.edge : "rgba(48,53,57,0.65)";
    ctx.beginPath();
    ctx.moveTo(plotRect.x, px(gy));
    ctx.lineTo(plotRect.x + plotRect.w, px(gy));
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(db), plotRect.x - 6, gy);
  }

  // Vertical scrolling time ticks
  const tNow = Number.isFinite(state.time) ? state.time : 0;
  const spanSec = 16;
  const shift = (tNow % 2) / spanSec;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let s = 0; s <= 8; s++) {
    const frac = clamp(s / 8 - shift * 0.25, 0, 1);
    const gx = plotRect.x + frac * plotRect.w;
    ctx.strokeStyle = "rgba(48,53,57,0.4)";
    ctx.beginPath();
    ctx.moveTo(px(gx), plotRect.y);
    ctx.lineTo(px(gx), plotRect.y + plotRect.h);
    ctx.stroke();
    if (s < 8) {
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`-${Math.round((1 - frac) * spanSec)}s`, gx, plotRect.y + plotRect.h + 5);
    }
  }

  // Compliance band around target (±1 LU)
  const bandTop = dbToY(targetLufs + 1);
  const bandBot = dbToY(targetLufs - 1);
  ctx.fillStyle = "rgba(155,216,178,0.06)";
  ctx.fillRect(wipeXPx, bandTop, plotRect.x + plotRect.w - wipeXPx, bandBot - bandTop);

  // Prepare history series (WASM 64-pt or synthesized rolling series)
  const rawHist = (Array.isArray(d.history) || d.history instanceof Float32Array) && d.history.length >= 8
    ? d.history
    : (Array.isArray(state.history) && state.history.length >= 8 ? state.history : null);
  const nPts = rawHist ? rawHist.length : 64;
  const mstrM = new Float32Array(nPts);
  const mstrS = new Float32Array(nPts);
  const rawM = new Float32Array(nPts);
  const rawS = new Float32Array(nPts);
  const liveMod = live && Number.isFinite(live.lufsM) ? clamp((live.lufsM - integ) * 0.14, -4, 4) : 0;

  for (let i = 0; i < nPts; i++) {
    const base = rawHist ? rawHist[i] : (integ + 3.8 * Math.sin(i * 0.24 + tNow * 1.4) + 1.8 * Math.cos(i * 0.51));
    const phaseShift = Math.sin((i / nPts) * Math.PI * 3 + tNow * 1.1) * 0.9 + liveMod * (i / nPts);
    const mv = clamp(base + phaseShift, dbMin, dbMax);
    mstrM[i] = mv;
    rawM[i] = clamp(mv - appliedGain, dbMin, dbMax);
  }
  // 5-tap short-term moving average
  for (let i = 0; i < nPts; i++) {
    let sm = 0, sr = 0, cnt = 0;
    for (let k = Math.max(0, i - 4); k <= i; k++) {
      sm += mstrM[k]; sr += rawM[k]; cnt++;
    }
    mstrS[i] = sm / cnt;
    rawS[i] = sr / cnt;
  }

  const drawSeries = (arr, color, width, dash = null, fillAlpha = 0) => {
    ctx.beginPath();
    for (let i = 0; i < nPts; i++) {
      const x0 = plotRect.x + (i / (nPts - 1)) * plotRect.w;
      const y0 = dbToY(arr[i]);
      if (i === 0) ctx.moveTo(x0, y0);
      else ctx.lineTo(x0, y0);
    }
    if (fillAlpha > 0) {
      ctx.save();
      ctx.lineTo(plotRect.x + plotRect.w, plotRect.y + upperH);
      ctx.lineTo(plotRect.x, plotRect.y + upperH);
      ctx.closePath();
      ctx.fillStyle = color.replace(")", `,${fillAlpha})`).replace("rgb(", "rgba(");
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  };

  // Left half (RAW INPUT)
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotRect.x, plotRect.y, wipeXPx - plotRect.x, upperH);
  ctx.clip();
  drawSeries(rawM, "rgba(157,167,170,0.45)", 1.15);
  drawSeries(rawS, PAL.secondary, 1.5);
  const rawIntY = dbToY(rawInteg);
  ctx.strokeStyle = "rgba(197,203,203,0.45)";
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(plotRect.x, px(rawIntY));
  ctx.lineTo(wipeXPx, px(rawIntY));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Right half (MASTERED OUTPUT)
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeXPx, plotRect.y, plotRect.x + plotRect.w - wipeXPx, upperH);
  ctx.clip();
  drawSeries(mstrM, "rgba(156,203,219,0.72)", 1.25);
  drawSeries(mstrS, PAL.ink, 1.75);
  const intY = dbToY(integ);
  ctx.strokeStyle = PAL.ok;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(wipeXPx, px(intY));
  ctx.lineTo(plotRect.x + plotRect.w, px(intY));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Calibrated Target & Ceiling lines spanning plot
  ctx.strokeStyle = PAL.fault;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(plotRect.x, px(ceilYPx));
  ctx.lineTo(plotRect.x + plotRect.w, px(ceilYPx));
  ctx.stroke();

  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(plotRect.x, px(targetYPx));
  ctx.lineTo(plotRect.x + plotRect.w, px(targetYPx));
  ctx.stroke();
  ctx.setLineDash([]);

  // Target drag grip on left axis
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(plotRect.x - 5, Math.round(targetYPx) - 4, 5, 8);
  drawTag(ctx, plotRect.x + plotRect.w - 4, targetYPx - 17, `TARGET ${targetLufs.toFixed(1)} LUFS`, PAL.signal, PAL.bed, PAL.signal, "right");

  // Divider between Loudness Parade and 4x True-Peak Crest Parade
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotRect.x, px(lowerY));
  ctx.lineTo(plotRect.x + plotRect.w, px(lowerY));
  ctx.stroke();

  // Lower 4x True-Peak waveform crest bars
  const waveSrc = (Array.isArray(d.wave) || d.wave instanceof Float32Array) && d.wave.length >= 16
    ? d.wave
    : (live && live.leftSlice ? live.leftSlice : null);
  const bars = 96;
  const barStep = plotRect.w / bars;
  const ceilLin = Math.pow(10, ceilingDbtp / 20);
  const gainLin = Math.pow(10, appliedGain / 20);
  const midLowerY = lowerY + lowerH * 0.54;
  const maxAmpH = lowerH * 0.42;

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("4×TP", plotRect.x - 6, lowerY + 11);
  ctx.fillText("0dB", plotRect.x - 6, midLowerY - maxAmpH);

  // Ceiling reference line in lower lane
  const lowCeilY = midLowerY - maxAmpH * clamp(ceilLin, 0.2, 1);
  ctx.strokeStyle = "rgba(255,129,118,0.45)";
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(plotRect.x, px(lowCeilY));
  ctx.lineTo(plotRect.x + plotRect.w, px(lowCeilY));
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < bars; i++) {
    const bx = plotRect.x + i * barStep;
    const isMastered = bx + barStep * 0.5 >= wipeXPx;
    let rawAmp;
    if (waveSrc) {
      const idx = Math.floor((i / bars) * waveSrc.length);
      rawAmp = Math.abs(waveSrc[idx]);
    } else {
      rawAmp = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.31 + tNow * 2.1) * Math.cos(i * 0.13));
    }
    const driven = rawAmp * (isMastered ? gainLin : 1.0);
    const isp = !isMastered && rawAmp > ceilLin * 0.94;
    const limited = isMastered && driven > ceilLin;
    const dispAmp = isMastered ? Math.min(driven, ceilLin) : Math.min(rawAmp, 1.05);
    const bh = clamp(dispAmp * maxAmpH, 1, maxAmpH);
    const bw = Math.max(1.5, barStep - 1.5);

    ctx.fillStyle = isp ? PAL.fault : isMastered ? (limited ? PAL.ok : "rgba(156,203,219,0.75)") : "rgba(157,167,170,0.55)";
    ctx.fillRect(Math.round(bx) + 0.5, midLowerY - bh, bw, bh * 2);

    if (isp) {
      ctx.fillStyle = PAL.fault;
      ctx.fillRect(Math.round(bx) + 0.5, midLowerY - maxAmpH - 2, bw, 2);
    } else if (limited) {
      const grH = clamp((driven - ceilLin) * maxAmpH * 1.4, 2, 14);
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(Math.round(bx) + 0.5, lowerY + 1, bw, grH);
    }
  }

  // Draggable A/B Split Wipe handle
  drawWipeDivider(ctx, plotRect, wipeXPx, "RAW INPUT", "MASTERED");

  // Bottom-right Stereo Vectorscope inset (Lissajous Goniometer)
  const vsSize = clamp(Math.round(Math.min(w * 0.20, h * 0.33)), 104, 158);
  const vsRect = {
    x: plotRect.x + plotRect.w - vsSize - 8,
    y: plotRect.y + plotRect.h - vsSize - 8,
    w: vsSize,
    h: vsSize,
  };
  if (w >= 420 && h >= 260) {
    drawVectorscopeInset(ctx, vsRect, live, waveSrc);
  }

  // Hover inspection crosshair
  const ptr = state.pointer;
  if (
    ptr && ptr.inside &&
    ptr.x >= plotRect.x && ptr.x <= plotRect.x + plotRect.w &&
    ptr.y >= plotRect.y && ptr.y <= plotRect.y + plotRect.h
  ) {
    const inVs = ptr.x >= vsRect.x && ptr.x <= vsRect.x + vsRect.w && ptr.y >= vsRect.y && ptr.y <= vsRect.y + vsRect.h;
    if (!inVs) {
      const frac = clamp((ptr.x - plotRect.x) / plotRect.w, 0, 1);
      const idx = Math.min(nPts - 1, Math.round(frac * (nPts - 1)));
      const side = ptr.x < wipeXPx ? "RAW" : "MASTERED";
      const mVal = side === "RAW" ? rawM[idx] : mstrM[idx];
      const sVal = side === "RAW" ? rawS[idx] : mstrS[idx];
      const tRel = -((1 - frac) * spanSec);
      drawCrosshairBox(ctx, plotRect, ptr.x, ptr.y, [
        `${side} · T ${tRel.toFixed(1)}s`,
        `M ${mVal.toFixed(1)} LUFS · S ${sVal.toFixed(1)} LUFS`,
        `TP ${tp.toFixed(2)} dBTP · TGT ${targetLufs.toFixed(1)}`,
      ]);
    }
  }

  ctx.restore();
  return { wipeXPx, plotRect, targetYPx };
}

// ============================================================================
// RIGHT INSPECTOR: BROADCAST 5-COLUMN BALLISTICS RACK (M, S, I, SP, TP)
// ============================================================================
export function drawBallisticsRack(ctx, w, h, meters = {}) {
  const b = getBallistics(ctx);
  const rawVals = [
    Number.isFinite(meters.momentary) ? meters.momentary : (Number.isFinite(meters.momentaryLufs) ? meters.momentaryLufs : -22),
    Number.isFinite(meters.shortTerm) ? meters.shortTerm : (Number.isFinite(meters.shortTermLufs) ? meters.shortTermLufs : -20),
    Number.isFinite(meters.integrated) ? meters.integrated : (Number.isFinite(meters.integratedLufs) ? meters.integratedLufs : -16),
    Number.isFinite(meters.samplePeak) ? meters.samplePeak : (Number.isFinite(meters.samplePeakDbfs) ? meters.samplePeakDbfs : -3.2),
    Number.isFinite(meters.truePeak) ? meters.truePeak : (Number.isFinite(meters.truePeakDbtp) ? meters.truePeakDbtp : -1.1),
  ];
  const targetLufs = Number.isFinite(meters.targetLufs) ? meters.targetLufs : -14.0;
  const ceilingDbtp = Number.isFinite(meters.ceilingDbtp) ? meters.ceilingDbtp : -1.0;
  const lra = Number.isFinite(meters.lra) ? meters.lra : (Number.isFinite(meters.lraLu) ? meters.lraLu : 6.0);
  const extHolds = Array.isArray(meters.peakHolds) || meters.peakHolds instanceof Float32Array ? meters.peakHolds : null;

  for (let i = 0; i < 5; i++) {
    const tgt = clamp(rawVals[i], -60, 3);
    const cur = b.vals[i];
    b.vals[i] = cur + (tgt - cur) * (tgt > cur ? 0.34 : 0.14);
    if (extHolds && Number.isFinite(extHolds[i])) {
      b.holds[i] = clamp(extHolds[i], -60, 3);
    } else if (b.vals[i] >= b.holds[i]) {
      b.holds[i] = b.vals[i];
      b.holdAges[i] = 0;
    } else {
      b.holdAges[i] += 1;
      if (b.holdAges[i] > 36) b.holds[i] = Math.max(b.vals[i], b.holds[i] - 0.35);
    }
  }

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  const headH = 20;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(1, 1, w - 2, headH);
  ctx.beginPath();
  ctx.moveTo(0, px(headH));
  ctx.lineTo(w, px(headH));
  ctx.stroke();

  ctx.font = `600 10px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BS.1770 BALLISTICS", 7, headH * 0.5 + 0.5);
  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.info;
  ctx.textAlign = "right";
  ctx.fillText(`LRA ${lra.toFixed(1)}`, w - 7, headH * 0.5 + 0.5);

  const scaleW = 26;
  const footH = 32;
  const topY = headH + 8;
  const meterH = Math.max(48, h - topY - footH - 4);
  const botY = topY + meterH;

  const dbMin = -54;
  const dbMax = 3;
  const dbToY = (db) => topY + ((dbMax - clamp(db, dbMin, dbMax)) / (dbMax - dbMin)) * meterH;

  // Scale ticks
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const tick of [0, -12, -24, -36, -48]) {
    const ty = dbToY(tick);
    ctx.strokeStyle = tick === 0 ? PAL.edge : "rgba(48,53,57,0.7)";
    ctx.beginPath();
    ctx.moveTo(scaleW - 2, px(ty));
    ctx.lineTo(w - 6, px(ty));
    ctx.stroke();
    ctx.fillStyle = tick === 0 ? PAL.ink : PAL.muted;
    ctx.fillText(String(tick), scaleW - 4, ty);
  }

  const labels = ["M", "S", "I", "SP", "TP"];
  const availW = w - scaleW - 8;
  const gap = Math.max(4, Math.min(8, Math.floor(availW * 0.04)));
  const colW = Math.max(12, Math.floor((availW - gap * 4) / 5));
  const segStep = 4;
  const segH = 2.5;
  const segCount = Math.floor(meterH / segStep);

  for (let i = 0; i < 5; i++) {
    const cx = scaleW + 2 + i * (colW + gap);
    const isPeakCol = i >= 3;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(cx, topY, colW, meterH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(px(cx), px(topY), colW - 1, meterH - 1);

    const val = b.vals[i];
    const hold = b.holds[i];

    // Segmented LED bricks
    for (let s = 0; s < segCount; s++) {
      const sy = botY - (s + 1) * segStep + 1;
      const segDb = dbMin + ((s + 0.5) / segCount) * (dbMax - dbMin);
      if (segDb > val) continue;
      let col;
      if (isPeakCol) {
        col = segDb > ceilingDbtp ? PAL.fault : segDb > -4 ? PAL.warn : segDb > -14 ? PAL.ok : PAL.info;
      } else {
        col = segDb > -3 ? PAL.signal : segDb > targetLufs + 2 ? PAL.warn : segDb > targetLufs - 8 ? PAL.ok : PAL.info;
      }
      ctx.fillStyle = col;
      ctx.fillRect(cx + 2, sy, colW - 4, segH);
    }

    // Peak-hold tick
    const hy = dbToY(hold);
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(cx + 1, Math.round(hy) - 1, colW - 2, 2);

    // LRA bracket beside Integrated column (index 2)
    if (i === 2 && lra > 0.2) {
      const lraHi = dbToY(val + lra * 0.5);
      const lraLo = dbToY(val - lra * 0.5);
      const bx = cx + colW + 1.5;
      ctx.strokeStyle = PAL.info;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bx - 2, lraHi); ctx.lineTo(bx, lraHi);
      ctx.lineTo(bx, lraLo); ctx.lineTo(bx - 2, lraLo);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Footer label & numeric readout (compact, zero overlap)
    const centerX = cx + colW * 0.5;
    ctx.font = `600 9.5px ${FONT_COND}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(labels[i], centerX, botY + 4);

    const over = isPeakCol && rawVals[i] > ceilingDbtp + 0.05;
    ctx.font = `500 ${colW < 26 ? 8 : 9}px ${FONT_MONO}`;
    ctx.fillStyle = over ? PAL.fault : PAL.ink;
    const disp = rawVals[i] <= -59 ? "-∞" : (colW < 28 ? Math.round(rawVals[i]).toString() : rawVals[i].toFixed(1));
    ctx.fillText(disp, centerX, botY + 17);
  }

  // Target notch across M/S/I & Ceiling notch across SP/TP
  const tgtY = dbToY(targetLufs);
  const msiEnd = scaleW + 2 + 3 * colW + 2 * gap;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(scaleW, px(tgtY));
  ctx.lineTo(msiEnd, px(tgtY));
  ctx.stroke();

  const ceilY = dbToY(ceilingDbtp);
  const spStart = scaleW + 2 + 3 * (colW + gap);
  ctx.strokeStyle = PAL.fault;
  ctx.beginPath();
  ctx.moveTo(spStart, px(ceilY));
  ctx.lineTo(w - 5, px(ceilY));
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// MODE 1: DENOISE DUAL SPECTRAL PARADE + WAVEFORM / CLICK / DE-ESS RIBBON
// ============================================================================
export function drawDenoiseStage(ctx, w, h, state = {}) {
  const d = state.denoise || state;
  const live = state.live || null;
  const wipeX = clamp(Number.isFinite(state.wipeX) ? state.wipeX : 0.5, 0.1, 0.9);
  const snrGain = Number.isFinite(d.snrGainDb) ? d.snrGainDb : 9.4;
  const noiseFloor = Number.isFinite(d.noiseFloorDb) ? d.noiseFloorDb : -52.0;
  const deessThr = Number.isFinite(d.deesserThresholdDb) ? d.deesserThresholdDb : -22.0;
  const oversub = Number.isFinite(d.oversub) ? d.oversub : 1.5;
  const clicksRep = Number.isFinite(d.clicksRepaired) ? d.clicksRepaired : 0;
  const clicksInj = Number.isFinite(d.clicksInjected) ? d.clicksInjected : clicksRep;
  const tNow = Number.isFinite(state.time) ? state.time : 0;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, "02 VOICE RESTORATION · WIENER PSD / DE-ESS / DE-CLICK", [
    { text: `SNR +${snrGain.toFixed(1)} dB`, color: PAL.ok, border: PAL.rule },
    { text: `FLOOR ${noiseFloor.toFixed(0)} dB`, color: PAL.info, border: PAL.rule },
    { text: `OVERSUB ${oversub.toFixed(2)}×`, color: PAL.secondary, border: PAL.rule },
    { text: `CLICKS ${clicksRep}/${clicksInj}`, color: clicksRep > 0 ? PAL.signal : PAL.muted, border: PAL.rule },
  ]);

  const padL = 46;
  const padR = 12;
  const bodyY = hh + 8;
  const bodyH = Math.max(140, h - bodyY - 10);
  const specH = Math.round(bodyH * 0.57);
  const gapY = 20;
  const waveY = bodyY + specH + gapY;
  const waveH = Math.max(60, bodyH - specH - gapY);

  const specRect = { x: padL, y: bodyY, w: Math.max(120, w - padL - padR), h: specH };
  const waveRect = { x: padL, y: waveY, w: specRect.w, h: waveH };
  const wipeXPx = waveRect.x + waveRect.w * wipeX;

  const fMin = 60;
  const fMax = 20000;
  const logMin = Math.log10(fMin);
  const logMax = Math.log10(fMax);
  const hzToX = (hz) => specRect.x + ((Math.log10(clamp(hz, fMin, fMax)) - logMin) / (logMax - logMin)) * specRect.w;
  const xToHz = (x) => Math.pow(10, logMin + clamp((x - specRect.x) / specRect.w, 0, 1) * (logMax - logMin));

  const dbMin = -90;
  const dbMax = 0;
  const dbToY = (db) => specRect.y + ((dbMax - clamp(db, dbMin, dbMax)) / (dbMax - dbMin)) * specRect.h;
  const thrYPx = dbToY(deessThr);

  // Spectral plate
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(specRect.x, specRect.y, specRect.w, specRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(specRect.x), px(specRect.y), specRect.w - 1, specRect.h - 1);

  // Sibilance region tint (4.5 kHz - 9.5 kHz)
  const sibX0 = hzToX(4500);
  const sibX1 = hzToX(9500);
  ctx.fillStyle = "rgba(255,113,61,0.06)";
  ctx.fillRect(sibX0, specRect.y + 1, sibX1 - sibX0, specRect.h - 2);
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(255,170,114,0.75)";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("SIB 4.5–9.5k", (sibX0 + sibX1) * 0.5, specRect.y + 4);

  // Log frequency & dB grid
  const freqTicks = [60, 100, 200, 500, 1000, 2000, 4000, 8000, 16000];
  ctx.textBaseline = "top";
  for (const hz of freqTicks) {
    const gx = hzToX(hz);
    ctx.strokeStyle = "rgba(48,53,57,0.55)";
    ctx.beginPath();
    ctx.moveTo(px(gx), specRect.y);
    ctx.lineTo(px(gx), specRect.y + specRect.h);
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), gx, specRect.y + specRect.h + 4);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let db = 0; db >= dbMin; db -= 18) {
    const gy = dbToY(db);
    ctx.strokeStyle = "rgba(48,53,57,0.55)";
    ctx.beginPath();
    ctx.moveTo(specRect.x, px(gy));
    ctx.lineTo(specRect.x + specRect.w, px(gy));
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(db), specRect.x - 6, gy);
  }

  // Build dense 96-point log-spaced PSD curves from WASM inputPsd/wienerGain (or live FFT fallback)
  const srcPsd = (Array.isArray(d.inputPsd) || d.inputPsd instanceof Float32Array) && d.inputPsd.length >= 8 ? d.inputPsd : null;
  const srcGain = (Array.isArray(d.wienerGain) || d.wienerGain instanceof Float32Array) && d.wienerGain.length >= 8 ? d.wienerGain : null;
  const liveSpec = live && live.spectrumDb ? live.spectrumDb : null;
  const N = 96;
  const rawDbArr = new Float32Array(N);
  const clnDbArr = new Float32Array(N);
  const flrDbArr = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const frac = i / (N - 1);
    const hz = Math.pow(10, logMin + frac * (logMax - logMin));
    let rDb;
    if (srcPsd) {
      const fIdx = frac * (srcPsd.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(srcPsd.length - 1, i0 + 1);
      const t = fIdx - i0;
      const pVal = srcPsd[i0] * (1 - t) + srcPsd[i1] * t;
      rDb = pVal <= 0 ? (pVal < -5 ? pVal : -78) : clamp(10 * Math.log10(pVal + 1e-9) - 18, dbMin, -4);
      if (liveSpec) {
        const bin = clamp(Math.round((hz / 24000) * (liveSpec.length - 1)), 1, liveSpec.length - 1);
        rDb = clamp(rDb * 0.78 + liveSpec[bin] * 0.22, dbMin, -3);
      }
    } else if (liveSpec) {
      const bin = clamp(Math.round((hz / 24000) * (liveSpec.length - 1)), 1, liveSpec.length - 1);
      rDb = liveSpec[bin];
    } else {
      rDb = -24 - 18 * frac + 8 * Math.exp(-Math.pow((hz - 650) / 380, 2)) + 6 * Math.exp(-Math.pow((hz - 6800) / 1800, 2)) + 1.5 * Math.sin(tNow * 2 + i * 0.3);
    }

    let gainLin = 1;
    if (srcGain && d.enableDenoise !== false) {
      const gIdx = frac * (srcGain.length - 1);
      const i0 = Math.floor(gIdx);
      const i1 = Math.min(srcGain.length - 1, i0 + 1);
      const t = gIdx - i0;
      gainLin = clamp(srcGain[i0] * (1 - t) + srcGain[i1] * t, 0.04, 1);
    } else if (d.enableDenoise !== false) {
      gainLin = clamp(1 - 0.55 * frac * clamp(oversub * 0.6, 0.2, 1.3), 0.12, 1);
    }
    let attenDb = 20 * Math.log10(gainLin);
    if (d.enableDeesser !== false && hz >= 4500 && hz <= 9500 && rDb > deessThr) {
      const sibBell = Math.sin(((hz - 4500) / 5000) * Math.PI);
      attenDb -= (rDb - deessThr) * 0.55 * sibBell;
    }
    rawDbArr[i] = clamp(rDb, dbMin, dbMax);
    clnDbArr[i] = clamp(rDb + attenDb, dbMin, rawDbArr[i]);
    flrDbArr[i] = clamp(noiseFloor - 4 * Math.sin(frac * Math.PI) - 2 * frac, dbMin, -24);
  }

  // Shaded #ff713d spectral attenuation pocket between raw & cleaned
  ctx.save();
  ctx.beginPath();
  ctx.rect(specRect.x + 1, specRect.y + 1, specRect.w - 2, specRect.h - 2);
  ctx.clip();

  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x0 = specRect.x + (i / (N - 1)) * specRect.w;
    const y0 = dbToY(rawDbArr[i]);
    if (i === 0) ctx.moveTo(x0, y0); else ctx.lineTo(x0, y0);
  }
  for (let i = N - 1; i >= 0; i--) {
    const x0 = specRect.x + (i / (N - 1)) * specRect.w;
    ctx.lineTo(x0, dbToY(clnDbArr[i]));
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(255,113,61,0.22)";
  ctx.fill();

  // Noise floor curve (#9ccbdb)
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x0 = specRect.x + (i / (N - 1)) * specRect.w;
    const y0 = dbToY(flrDbArr[i]);
    if (i === 0) ctx.moveTo(x0, y0); else ctx.lineTo(x0, y0);
  }
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Raw noisy PSD curve (#9da7aa dashed)
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x0 = specRect.x + (i / (N - 1)) * specRect.w;
    const y0 = dbToY(rawDbArr[i]);
    if (i === 0) ctx.moveTo(x0, y0); else ctx.lineTo(x0, y0);
  }
  ctx.strokeStyle = PAL.muted;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cleaned denoised PSD curve (#f3f2eb crisp 1.6px)
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x0 = specRect.x + (i / (N - 1)) * specRect.w;
    const y0 = dbToY(clnDbArr[i]);
    if (i === 0) ctx.moveTo(x0, y0); else ctx.lineTo(x0, y0);
  }
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // Draggable De-Ess / Oversub threshold line
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.15;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.moveTo(specRect.x, px(thrYPx));
  ctx.lineTo(specRect.x + specRect.w, px(thrYPx));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(specRect.x + specRect.w - 6, Math.round(thrYPx) - 4, 6, 8);
  drawTag(ctx, specRect.x + specRect.w - 9, clamp(thrYPx - 17, specRect.y + 3, specRect.y + specRect.h - 19), `THR ${deessThr.toFixed(1)} dB`, PAL.signal, PAL.bed, PAL.signal, "right");

  // Spectral legend (top-left, non-overlapping)
  drawTag(ctx, specRect.x + 6, specRect.y + 5, "RAW ---  CLN —  Δ WIENER", PAL.secondary, PAL.bed, PAL.rule, "left");
  ctx.restore();

  // ---- BOTTOM 40%: WAVEFORM + CLICK MARKERS + SIBILANCE GR RIBBON ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(waveRect.x, waveRect.y, waveRect.w, waveRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(waveRect.x), px(waveRect.y), waveRect.w - 1, waveRect.h - 1);

  const grH = Math.max(18, Math.round(waveRect.h * 0.26));
  const wfY = waveRect.y + grH;
  const wfH = waveRect.h - grH;

  // Sibilance GR ribbon
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(waveRect.x, px(wfY));
  ctx.lineTo(waveRect.x + waveRect.w, px(wfY));
  ctx.stroke();

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("GR dB", waveRect.x - 6, waveRect.y + grH * 0.5);
  ctx.fillText("A / B", waveRect.x - 6, wfY + wfH * 0.5);

  const grArr = (Array.isArray(d.deesserGr) || d.deesserGr instanceof Float32Array) && d.deesserGr.length > 0 ? d.deesserGr : null;
  const grN = grArr ? grArr.length : 64;
  const grStep = waveRect.w / grN;
  for (let i = 0; i < grN; i++) {
    const grVal = grArr ? Math.abs(grArr[i]) : (Math.max(0, Math.sin(i * 0.45 + tNow * 1.5)) * 7);
    const barH = clamp((grVal / 18) * (grH - 3), 0, grH - 3);
    if (barH > 0.5) {
      ctx.fillStyle = grVal > 8 ? PAL.signal : PAL.warn;
      ctx.fillRect(waveRect.x + i * grStep + 0.5, waveRect.y + 1, Math.max(1.5, grStep - 1.5), barH);
    }
  }

  // Raw vs Clean waveform with A/B wipe
  const rawW = (Array.isArray(d.raw) || d.raw instanceof Float32Array) && d.raw.length >= 16 ? d.raw : (live ? live.leftSlice : null);
  const clnW = (Array.isArray(d.clean) || d.clean instanceof Float32Array) && d.clean.length >= 16 ? d.clean : rawW;
  const wLen = rawW ? rawW.length : 128;
  const midWfY = wfY + wfH * 0.5;
  const ampScale = wfH * 0.42;

  ctx.strokeStyle = "rgba(48,53,57,0.5)";
  ctx.beginPath();
  ctx.moveTo(waveRect.x, px(midWfY));
  ctx.lineTo(waveRect.x + waveRect.w, px(midWfY));
  ctx.stroke();

  const drawWaveHalf = (arr, x0, x1, color, lw) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, wfY + 1, x1 - x0, wfH - 2);
    ctx.clip();
    ctx.beginPath();
    for (let i = 0; i < wLen; i++) {
      const sx = waveRect.x + (i / (wLen - 1)) * waveRect.w;
      const v = arr ? clamp(arr[i], -1, 1) : Math.sin(i * 0.25 + tNow * 2) * 0.5;
      const sy = midWfY - v * ampScale;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.restore();
  };

  drawWaveHalf(rawW, waveRect.x, wipeXPx, PAL.muted, 1.25);
  drawWaveHalf(clnW, wipeXPx, waveRect.x + waveRect.w, PAL.ink, 1.4);

  // Crisp #ff713d click-repair markers
  const clicks = Array.isArray(d.repairedClicks) ? d.repairedClicks : [];
  for (let i = 0; i < clicks.length; i++) {
    const c = clicks[i];
    const frac = clamp((c.index || 0) / Math.max(1, wLen - 1), 0.01, 0.99);
    const cx = waveRect.x + frac * waveRect.w;
    ctx.strokeStyle = "rgba(255,113,61,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(cx), wfY + 2);
    ctx.lineTo(px(cx), waveRect.y + waveRect.h - 2);
    ctx.stroke();
    ctx.fillStyle = c.repaired !== false ? PAL.signal : PAL.fault;
    ctx.fillRect(Math.round(cx) - 2, wfY + 2, 5, 5);
  }

  drawWipeDivider(ctx, waveRect, wipeXPx, "RAW", "CLEAN");

  // Hover crosshair in spectral parade
  const ptr = state.pointer;
  if (
    ptr && ptr.inside &&
    ptr.x >= specRect.x && ptr.x <= specRect.x + specRect.w &&
    ptr.y >= specRect.y && ptr.y <= specRect.y + specRect.h
  ) {
    const hz = xToHz(ptr.x);
    const idx = Math.min(N - 1, Math.round(((ptr.x - specRect.x) / specRect.w) * (N - 1)));
    const rDb = rawDbArr[idx];
    const cDb = clnDbArr[idx];
    drawCrosshairBox(ctx, specRect, ptr.x, ptr.y, [
      freqToNote(hz),
      `RAW ${rDb.toFixed(1)} dB · CLN ${cDb.toFixed(1)} dB`,
      `Δ ${(cDb - rDb).toFixed(1)} dB · FLR ${flrDbArr[idx].toFixed(1)}`,
    ]);
  }

  ctx.restore();
  return { wipeXPx, specRect, waveRect, thrYPx };
}

// ============================================================================
// MODE 2: ACOUSTIC SPACE — 2D ARCHITECTURAL ROOM PLAN + SCHROEDER EDC + FDN
// ============================================================================
export function drawSpaceStage(ctx, w, h, state = {}) {
  const d = state.reverb || state;
  const dims = d.roomDims || { widthM: 8.4, depthM: 6.2, heightM: 3.4, absorption: 0.24 };
  const roomW = Math.max(2, Number.isFinite(dims.widthM) ? dims.widthM : 8.4);
  const roomD = Math.max(2, Number.isFinite(dims.depthM) ? dims.depthM : 6.2);
  const roomH = Math.max(2, Number.isFinite(dims.heightM) ? dims.heightM : 3.4);
  const absorb = clamp(Number.isFinite(dims.absorption) ? dims.absorption : 0.24, 0.02, 0.95);

  const rt60 = Number.isFinite(d.measuredRt60S) ? d.measuredRt60S : (Number.isFinite(d.rt60SetS) ? d.rt60SetS : 1.45);
  const edt = Number.isFinite(d.edtS) ? d.edtS : rt60 * 0.92;
  const t20 = Number.isFinite(d.t20S) ? d.t20S : rt60 * 0.98;
  const t30 = Number.isFinite(d.t30S) ? d.t30S : rt60;
  const corr = Number.isFinite(d.interChannelCorr) ? d.interChannelCorr : 0.14;
  const tNow = Number.isFinite(state.time) ? state.time : 0;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, `03 ACOUSTIC SPACE · ${(d.preset || "ROOM").toUpperCase()} / 8×8 HADAMARD FDN`, [
    { text: `RT60 ${rt60.toFixed(2)}s`, color: PAL.signal, border: PAL.rule },
    { text: `EDT ${edt.toFixed(2)}s`, color: PAL.info, border: PAL.rule },
    { text: `T30 ${t30.toFixed(2)}s`, color: PAL.ok, border: PAL.rule },
    { text: `ICC ${corr >= 0 ? "+" : ""}${corr.toFixed(2)}`, color: PAL.secondary, border: PAL.rule },
  ]);

  const pad = 12;
  const topY = hh + 8;
  const availH = Math.max(160, h - topY - pad);
  const roomHBox = Math.round(availH * 0.56);
  const edcY = topY + roomHBox + 10;
  const edcH = Math.max(70, availH - roomHBox - 10);

  const roomRect = { x: pad, y: topY, w: Math.max(160, w - pad * 2), h: roomHBox };
  const edcRect = { x: pad, y: edcY, w: roomRect.w, h: edcH };

  // ---- TOP 58%: ARCHITECTURAL 2D ROOM PLAN ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(roomRect.x, roomRect.y, roomRect.w, roomRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(roomRect.x), px(roomRect.y), roomRect.w - 1, roomRect.h - 1);

  const infoW = roomRect.w > 540 ? 148 : 0;
  const planAreaW = roomRect.w - infoW - 64;
  const planAreaH = roomRect.h - 42;
  const scale = Math.min(planAreaW / roomW, planAreaH / roomD);
  const rw = Math.max(60, roomW * scale);
  const rd = Math.max(50, roomD * scale);
  const rx = Math.round(roomRect.x + 36 + (planAreaW - rw) * 0.5);
  const ry = Math.round(roomRect.y + 24 + (planAreaH - rd) * 0.5);

  // Subtle architectural meter grid inside room
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rd);
  ctx.clip();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rd);
  ctx.strokeStyle = "rgba(48,53,57,0.45)";
  ctx.lineWidth = 1;
  for (let m = 1; m < roomW; m++) {
    const gx = rx + m * scale;
    ctx.beginPath(); ctx.moveTo(px(gx), ry); ctx.lineTo(px(gx), ry + rd); ctx.stroke();
  }
  for (let m = 1; m < roomD; m++) {
    const gy = ry + m * scale;
    ctx.beginPath(); ctx.moveTo(rx, px(gy)); ctx.lineTo(rx + rw, px(gy)); ctx.stroke();
  }

  // Ping source & listener positions (normalized 0.08..0.92 inside room)
  const pingNorm = state.pingPos || { x: 0.34, y: 0.32 };
  const lstNorm = state.listenerPos || { x: 0.56, y: 0.68 };
  const sx = rx + clamp(pingNorm.x, 0.06, 0.94) * rw;
  const sy = ry + clamp(pingNorm.y, 0.06, 0.94) * rd;
  const lx = rx + clamp(lstNorm.x, 0.08, 0.92) * rw;
  const ly = ry + clamp(lstNorm.y, 0.08, 0.92) * rd;

  // 2nd-order corner bounce rays (ultra-calm architectural lines)
  const mirrors2 = [
    { mx: 2 * rx - sx, my: 2 * ry - sy },
    { mx: 2 * (rx + rw) - sx, my: 2 * ry - sy },
    { mx: 2 * rx - sx, my: 2 * (ry + rd) - sy },
    { mx: 2 * (rx + rw) - sx, my: 2 * (ry + rd) - sy },
  ];
  ctx.strokeStyle = "rgba(156,203,219,0.16)";
  ctx.lineWidth = 1;
  for (const m2 of mirrors2) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    const hitX = clamp(m2.mx < rx ? rx : rx + rw, rx, rx + rw);
    const hitY = clamp(m2.my < ry ? ry : ry + rd, ry, ry + rd);
    ctx.lineTo(hitX, hitY);
    ctx.lineTo(lx, ly);
    ctx.stroke();
  }

  // 1st-order exact mirror-image bounce rays off all 4 walls
  const walls = [
    { name: "L", bx: rx, by: sy + ((ly - sy) * (sx - rx)) / Math.max(1, (sx - rx) + (lx - rx)) },
    { name: "R", bx: rx + rw, by: sy + ((ly - sy) * (rx + rw - sx)) / Math.max(1, (rx + rw - sx) + (rx + rw - lx)) },
    { name: "F", bx: sx + ((lx - sx) * (sy - ry)) / Math.max(1, (sy - ry) + (ly - ry)), by: ry },
    { name: "B", bx: sx + ((lx - sx) * (ry + rd - sy)) / Math.max(1, (ry + rd - sy) + (ry + rd - ly)), by: ry + rd },
  ];
  ctx.strokeStyle = "rgba(156,203,219,0.44)";
  ctx.lineWidth = 1;
  for (const wl of walls) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(wl.bx, wl.by);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.fillStyle = PAL.info;
    ctx.fillRect(Math.round(wl.bx) - 2, Math.round(wl.by) - 2, 4, 4);
  }

  // Direct path
  ctx.strokeStyle = "rgba(243,242,235,0.45)";
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(lx, ly);
  ctx.stroke();
  ctx.setLineDash([]);

  // Animated circular acoustic wavefronts (direct + 1st-order wall reflections)
  const cycle = Math.max(1.2, Math.min(3.5, rt60 * 1.4));
  const pingAge = Number.isFinite(state.pingAge)
    ? state.pingAge
    : (Number.isFinite(d.pingPhase) ? d.pingPhase * cycle : (tNow % cycle));
  const speedPx = Math.hypot(rw, rd) * 0.72;

  for (let ring = 0; ring < 3; ring++) {
    const age = pingAge - ring * 0.16;
    if (age <= 0 || age > cycle) continue;
    const rad = age * speedPx;
    const alpha = clamp(Math.exp(-age * 2.1 / Math.max(0.5, rt60)) * (1 - ring * 0.28), 0, 0.85);
    if (alpha < 0.02) continue;
    ctx.strokeStyle = ring === 0 ? `rgba(255,113,61,${alpha.toFixed(3)})` : `rgba(156,203,219,${(alpha * 0.75).toFixed(3)})`;
    ctx.lineWidth = ring === 0 ? 1.6 : 1.0;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary wall-image arcs for primary wavefront
    if (ring === 0) {
      ctx.strokeStyle = `rgba(156,203,219,${(alpha * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1;
      const imgs = [
        [2 * rx - sx, sy],
        [2 * (rx + rw) - sx, sy],
        [sx, 2 * ry - sy],
        [sx, 2 * (ry + rd) - sy],
      ];
      for (const [ix, iy] of imgs) {
        ctx.beginPath();
        ctx.arc(ix, iy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Listener glyph
  ctx.fillStyle = PAL.face;
  ctx.fillRect(Math.round(lx) - 6, Math.round(ly) - 6, 12, 12);
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(Math.round(lx) - 5.5, Math.round(ly) - 5.5, 11, 11);
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(Math.round(lx) - 1, Math.round(ly) - 8, 3, 2);
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("LST", lx + 9, ly);

  // Source ping reticle
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sx - 7, sy); ctx.lineTo(sx + 7, sy);
  ctx.moveTo(sx, sy - 7); ctx.lineTo(sx, sy + 7);
  ctx.stroke();
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 5, 5);
  ctx.fillStyle = PAL.focus;
  ctx.fillText("PING", sx + 9, sy - 1);
  ctx.restore();

  // Room architectural walls (thickness reflects absorption)
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 2;
  ctx.strokeRect(rx, ry, rw, rd);

  // Architectural dimension annotations
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${roomW.toFixed(1)} m  (α ${absorb.toFixed(2)})`, rx + rw * 0.5, ry - 5);
  ctx.save();
  ctx.translate(rx - 10, ry + rd * 0.5);
  ctx.rotate(-Math.PI * 0.5);
  ctx.fillText(`${roomD.toFixed(1)} m`, 0, 0);
  ctx.restore();

  // Wall absorption & early-reflection table on right side of roomRect
  if (infoW > 0) {
    const ix = roomRect.x + roomRect.w - infoW;
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(ix), roomRect.y);
    ctx.lineTo(px(ix), roomRect.y + roomRect.h);
    ctx.stroke();

    ctx.font = `600 9.5px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("6-WALL EARLY TAPS", ix + 8, roomRect.y + 7);
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`VOL ${(roomW * roomD * roomH).toFixed(0)}m³ · H ${roomH.toFixed(1)}m`, ix + 8, roomRect.y + 20);

    const wallNames = ["LEFT", "RIGHT", "FRONT", "BACK", "FLOOR", "CEIL"];
    const taps = Array.isArray(d.taps) ? d.taps : [];
    const rowY0 = roomRect.y + 38;
    const rowStep = Math.min(20, (roomRect.h - 44) / 6);
    for (let i = 0; i < 6; i++) {
      const ty = rowY0 + i * rowStep;
      const tap = taps[i];
      const ms = tap && Number.isFinite(tap.delayMs) ? tap.delayMs : (6.5 + i * 3.8);
      const gn = tap && Number.isFinite(tap.gain) ? tap.gain : (0.78 - i * 0.08);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(wallNames[i], ix + 8, ty);
      ctx.fillStyle = PAL.info;
      ctx.textAlign = "right";
      ctx.fillText(`${ms.toFixed(1)}ms`, ix + infoW - 8, ty);
      // Mini absorption/gain bar
      ctx.fillStyle = PAL.rule;
      ctx.fillRect(ix + 50, ty + 3, 44, 4);
      ctx.fillStyle = PAL.info;
      ctx.fillRect(ix + 50, ty + 3, clamp(gn, 0, 1) * 44, 4);
    }
  }

  // ---- BOTTOM 42%: SCHROEDER EDC (LEFT 64%) + 8x8 FDN MATRIX (RIGHT 36%) ----
  const splitGap = 10;
  const edcW = Math.round((edcRect.w - splitGap) * 0.64);
  const fdnX = edcRect.x + edcW + splitGap;
  const fdnW = edcRect.w - edcW - splitGap;

  // Schroeder EDC Box
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(edcRect.x, edcRect.y, edcW, edcRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(edcRect.x), px(edcRect.y), edcW - 1, edcRect.h - 1);

  const ePadL = 34, ePadR = 10, ePadT = 18, ePadB = 16;
  const ep = { x: edcRect.x + ePadL, y: edcRect.y + ePadT, w: Math.max(60, edcW - ePadL - ePadR), h: Math.max(30, edcRect.h - ePadT - ePadB) };
  const edcDbToY = (db) => ep.y + ((0 - clamp(db, -60, 0)) / 60) * ep.h;

  ctx.font = `600 9.5px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("SCHROEDER EDC (0 TO -60 dB)", edcRect.x + 8, edcRect.y + 4);

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const db of [0, -20, -40, -60]) {
    const gy = edcDbToY(db);
    ctx.strokeStyle = "rgba(48,53,57,0.55)";
    ctx.beginPath();
    ctx.moveTo(ep.x, px(gy));
    ctx.lineTo(ep.x + ep.w, px(gy));
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(db), ep.x - 4, gy);
  }

  // IR comb bars
  const irArr = (Array.isArray(d.irEnergy) || d.irEnergy instanceof Float32Array) && d.irEnergy.length > 0 ? d.irEnergy : null;
  const edcArr = (Array.isArray(d.edcDb) || d.edcDb instanceof Float32Array) && d.edcDb.length >= 8 ? d.edcDb : null;
  const eLen = edcArr ? edcArr.length : 96;
  for (let i = 0; i < 64; i++) {
    const bx = ep.x + (i / 64) * ep.w;
    const irv = irArr ? clamp(irArr[Math.floor((i / 64) * irArr.length)], 0, 1) : Math.exp(-i / 18) * (0.4 + 0.6 * Math.abs(Math.sin(i * 1.9)));
    const bh = irv * ep.h * 0.85;
    ctx.fillStyle = "rgba(156,203,219,0.18)";
    ctx.fillRect(bx, ep.y + ep.h - bh, Math.max(1, ep.w / 64 - 1), bh);
  }

  // EDC curve (#f3f2eb)
  ctx.beginPath();
  for (let i = 0; i < eLen; i++) {
    const ex = ep.x + (i / (eLen - 1)) * ep.w;
    const val = edcArr ? edcArr[i] : (-60 * (i / (eLen - 1)) * (1.2 / Math.max(0.4, rt60)));
    const ey = edcDbToY(val);
    if (i === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
  }
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // EDT & T30 tangent slopes
  const maxTime = Math.max(1.0, rt60 * 1.25);
  const drawSlope = (tVal, startDb, endDb, color) => {
    const x0 = ep.x + clamp((Math.abs(startDb) / 60) * (tVal / maxTime), 0, 1) * ep.w;
    const x1 = ep.x + clamp((Math.abs(endDb) / 60) * (tVal / maxTime), 0, 1) * ep.w;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, edcDbToY(startDb));
    ctx.lineTo(x1, edcDbToY(endDb));
    ctx.stroke();
  };
  drawSlope(edt, 0, -10, PAL.signal);
  drawSlope(t20, -5, -25, PAL.info);
  drawSlope(t30, -5, -35, PAL.ok);

  drawTag(ctx, edcRect.x + edcW - 6, edcRect.y + 3, `EDT ${edt.toFixed(2)}  T20 ${t20.toFixed(2)}  T30 ${t30.toFixed(2)}`, PAL.secondary, PAL.bed, PAL.rule, "right");

  // ---- 8x8 HADAMARD FDN TANK DELAY MATRIX ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(fdnX, edcRect.y, fdnW, edcRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(fdnX), px(edcRect.y), fdnW - 1, edcRect.h - 1);

  ctx.font = `600 9.5px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("8×8 FDN TANK DELAYS", fdnX + 8, edcRect.y + 4);

  const chs = Array.isArray(d.channels) && d.channels.length >= 8 ? d.channels : null;
  const fPadL = 10, fPadR = 10, fPadT = 22, fPadB = 18;
  const fPlotW = Math.max(40, fdnW - fPadL - fPadR);
  const fPlotH = Math.max(24, edcRect.h - fPadT - fPadB);
  const barGap = 4;
  const barW = Math.max(6, (fPlotW - barGap * 7) / 8);
  const defaultDelays = [1117, 1327, 1559, 1789, 2027, 2281, 2549, 2833];

  for (let i = 0; i < 8; i++) {
    const ch = chs ? chs[i] : null;
    const dSamp = ch && ch.delaySamples ? ch.delaySamples : defaultDelays[i];
    const baseE = ch && Number.isFinite(ch.energy) ? ch.energy : (0.85 - i * 0.06);
    const pulse = 0.84 + 0.16 * Math.sin(tNow * 2.2 + i * 0.9);
    const normH = clamp(baseE * pulse, 0.08, 1);
    const bx = fdnX + fPadL + i * (barW + barGap);
    const bh = normH * fPlotH;

    ctx.fillStyle = PAL.stage;
    ctx.fillRect(bx, edcRect.y + fPadT, barW, fPlotH);
    ctx.fillStyle = i === 0 ? PAL.signal : PAL.info;
    ctx.fillRect(bx, edcRect.y + fPadT + (fPlotH - bh), barW, bh);

    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`${Math.round(dSamp / 48)}`, bx + barW * 0.5, edcRect.y + fPadT + fPlotH + 4);
  }

  // Hover readout inside room plan
  const ptr = state.pointer;
  if (
    ptr && ptr.inside &&
    ptr.x >= rx && ptr.x <= rx + rw &&
    ptr.y >= ry && ptr.y <= ry + rd
  ) {
    const xm = ((ptr.x - rx) / rw) * roomW;
    const ym = ((ptr.y - ry) / rd) * roomD;
    drawCrosshairBox(ctx, { x: rx, y: ry, w: rw, h: rd }, ptr.x, ptr.y, [
      `POS ${xm.toFixed(2)}m, ${ym.toFixed(2)}m`,
      "CLICK TO TRIGGER PING",
    ]);
  }

  ctx.restore();
  return { roomRect: { x: rx, y: ry, w: rw, h: rd, outer: roomRect }, edcRect };
}

// ============================================================================
// MODE 3: BROADCAST DELIVERY — 4-LANE CODEC PARADE + INTERACTIVE CONTAINER WIRE
// ============================================================================
function ulawQuantize(s16) {
  const sign = s16 < 0 ? 0x80 : 0;
  let mag = Math.min(32635, Math.abs(s16)) + 132;
  let exp = 7;
  for (let mask = 0x4000; (mag & mask) === 0 && exp > 0; exp--, mask >>= 1);
  const mant = (mag >> (exp + 3)) & 0x0f;
  const code = ~(sign | (exp << 4) | mant) & 0xff;
  // Decode back to PCM16
  const inv = ~code & 0xff;
  const dSign = inv & 0x80;
  const dExp = (inv >> 4) & 0x07;
  const dMant = inv & 0x0f;
  let out = (((dMant << 3) + 132) << dExp) - 132;
  return dSign ? -out : out;
}

const CONTAINER_SCHEMAS = [
  [
    { name: "RIFF", offset: 0, size: 12, desc: "RIFF/WAVE Broadcast Container Header (little-endian)" },
    { name: "bext", offset: 12, size: 602, desc: "EBU Tech 3285 Broadcast Audio Extension (origination/timeRef)" },
    { name: "fmt ", offset: 614, size: 24, desc: "PCM Format Descriptor (Format 1, 2ch, 48kHz, 16-bit)" },
    { name: "data", offset: 638, size: 256, desc: "Interleaved PCM16 Audio Frame Payload" },
    { name: "CRC16", offset: 894, size: 2, desc: "BFLC Frame Integrity Checksum (CRC-16/CCITT-FALSE)" },
  ],
  [
    { name: "RF64", offset: 0, size: 12, desc: "EBU Tech 3306 RF64 >4GiB Broadcast Header" },
    { name: "ds64", offset: 12, size: 36, desc: "64-bit Data Size Table (riffSize, dataSize, sampleCount)" },
    { name: "fmt ", offset: 48, size: 24, desc: "PCM Format Descriptor (Format 1, 2ch, 48kHz, 16-bit)" },
    { name: "data", offset: 72, size: 256, desc: "Interleaved PCM16 Audio Frame Payload" },
    { name: "CRC16", offset: 328, size: 2, desc: "BFLC Frame Integrity Checksum (CRC-16/CCITT-FALSE)" },
  ],
  [
    { name: "FORM", offset: 0, size: 12, desc: "EA IFF-85 AIFF Container Header (big-endian)" },
    { name: "COMM", offset: 12, size: 26, desc: "Common Chunk (channels, frames, 16-bit, 80-bit IEEE rate)" },
    { name: "SSND", offset: 38, size: 264, desc: "Sound Data Chunk (offset, blockSize, big-endian PCM16)" },
    { name: "CRC16", offset: 302, size: 2, desc: "BFLC Frame Integrity Checksum (CRC-16/CCITT-FALSE)" },
  ],
];

export function drawDeliveryStage(ctx, w, h, state = {}) {
  const d = state.codec || state;
  const containerId = clamp(Math.round(d.containerId || 0), 0, 2);
  const tamper = Boolean(d.tamperInjected);
  const bitExact = d.bitExact !== undefined ? Boolean(d.bitExact) : !tamper;
  const crcOk = d.crc16Ok !== undefined ? Boolean(d.crc16Ok) : !tamper;
  const ratio = Number.isFinite(d.losslessRatio) ? d.losslessRatio : 0.618;
  const adpcmSnr = Number.isFinite(d.adpcmSnrDb) ? d.adpcmSnrDb : 36.4;
  const ulawSnr = Number.isFinite(d.ulawSnrDb) ? d.ulawSnrDb : 38.1;
  const crcExp = d.crc16Expected || "0x9A4F";
  const crcAct = d.crc16Actual || (tamper ? "0x1E02" : crcExp);
  const tamperPos = Number.isFinite(d.tamperPos) ? d.tamperPos : 14;
  const zoom = clamp(Number.isFinite(state.zoom) ? state.zoom : 1, 1, 4);
  const tNow = Number.isFinite(state.time) ? state.time : 0;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, "04 BROADCAST DELIVERY · 4-LANE CODEC PARADE / WIRE MAP", [
    { text: `BFLC ${(ratio * 100).toFixed(1)}%`, color: PAL.info, border: PAL.rule },
    { text: `CRC ${crcAct}`, color: crcOk ? PAL.ok : PAL.fault, border: crcOk ? PAL.rule : PAL.fault },
    { text: bitExact && !tamper ? "BIT-EXACT 0 LSB" : "CRC TAMPER FAULT", color: bitExact && !tamper ? PAL.ok : PAL.fault, border: bitExact && !tamper ? PAL.ok : PAL.fault },
  ]);

  const pad = 12;
  const topY = hh + 8;
  const availH = Math.max(160, h - topY - pad);
  const paradeH = Math.round(availH * 0.55);
  const wireY = topY + paradeH + 10;
  const wireH = Math.max(84, availH - paradeH - 10);

  const paradeRect = { x: pad, y: topY, w: Math.max(180, w - pad * 2), h: paradeH };
  const wireRect = { x: pad, y: wireY, w: paradeRect.w, h: wireH };

  // ---- TOP 56%: 4-LANE CODEC COMPARISON PARADE ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(paradeRect.x, paradeRect.y, paradeRect.w, paradeRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(px(paradeRect.x), px(paradeRect.y), paradeRect.w - 1, paradeRect.h - 1);

  const rawSrc = (Array.isArray(d.pcmSrc) || d.pcmSrc instanceof Int32Array || d.pcmSrc instanceof Int16Array) && d.pcmSrc.length >= 16 ? d.pcmSrc : null;
  const rawDec = (Array.isArray(d.pcmDec) || d.pcmDec instanceof Int32Array) && d.pcmDec.length >= 16 ? d.pcmDec : null;
  const rawAdp = (Array.isArray(d.pcmAdpcm) || d.pcmAdpcm instanceof Int32Array) && d.pcmAdpcm.length >= 16 ? d.pcmAdpcm : null;
  const rawUlw = (Array.isArray(d.pcmUlaw) || d.pcmUlaw instanceof Int32Array) && d.pcmUlaw.length >= 16 ? d.pcmUlaw : null;
  const totalN = rawSrc ? rawSrc.length : 128;

  const pcmSrc = new Int32Array(totalN);
  const pcmBflc = new Int32Array(totalN);
  const pcmAdpcm = new Int32Array(totalN);
  const pcmUlaw = new Int32Array(totalN);
  for (let i = 0; i < totalN; i++) {
    const s = rawSrc
      ? rawSrc[i]
      : Math.round((Math.sin(i * 0.21) * 0.65 + Math.sin(i * 0.58) * 0.25) * 26000);
    pcmSrc[i] = s;
    pcmBflc[i] = rawDec ? rawDec[i] : (tamper && i === (tamperPos % totalN) ? s ^ 0x2400 : s);
    pcmAdpcm[i] = rawAdp ? rawAdp[i] : (Math.round(s / 256) * 256 + Math.round(Math.sin(i * 1.7) * 140));
    pcmUlaw[i] = rawUlw ? rawUlw[i] : ulawQuantize(s);
  }

  const labelW = Math.min(126, Math.round(paradeRect.w * 0.22));
  const waveX = paradeRect.x + labelW;
  const waveW = paradeRect.w - labelW - 6;
  const laneH = paradeRect.h / 4;

  const visCount = Math.max(24, Math.round(totalN / zoom));
  const startIdx = Math.floor((totalN - visCount) * 0.5);

  const lanes = [
    { name: "PCM16 ORIG", meta: "1536 kbps", color: PAL.ink, mode: "src", arr: pcmSrc },
    { name: "BFLC LOSSLESS", meta: tamper ? "CRC FAIL" : `0 LSB · ${(ratio * 100).toFixed(0)}%`, color: tamper ? PAL.fault : PAL.ok, mode: "err", arr: pcmBflc, gain: 2.2 },
    { name: "IMA-ADPCM 4b", meta: `SNR ${adpcmSnr.toFixed(1)}dB`, color: PAL.warn, mode: "err", arr: pcmAdpcm, gain: 9.0 },
    { name: "G.711 µ-LAW", meta: `SNR ${ulawSnr.toFixed(1)}dB`, color: PAL.signal, mode: "err", arr: pcmUlaw, gain: 10.0 },
  ];

  for (let l = 0; l < 4; l++) {
    const lane = lanes[l];
    const ly = paradeRect.y + l * laneH;
    const midY = ly + laneH * 0.5;
    if (l > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(paradeRect.x, px(ly));
      ctx.lineTo(paradeRect.x + paradeRect.w, px(ly));
      ctx.stroke();
    }
    // Label column
    ctx.fillStyle = PAL.face;
    ctx.fillRect(paradeRect.x + 1, ly + 1, labelW - 2, laneH - 2);
    ctx.fillStyle = lane.color;
    ctx.fillRect(paradeRect.x + 1, ly + 1, 2, laneH - 2);

    ctx.font = `600 9.5px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lane.name, paradeRect.x + 8, midY - 6);
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = l === 1 && tamper ? PAL.fault : PAL.muted;
    ctx.fillText(lane.meta, paradeRect.x + 8, midY + 7);

    // Center zero line
    ctx.strokeStyle = "rgba(48,53,57,0.5)";
    ctx.beginPath();
    ctx.moveTo(waveX, px(midY));
    ctx.lineTo(waveX + waveW, px(midY));
    ctx.stroke();

    // Ghost decoded waveform behind residual lanes
    if (lane.mode === "err") {
      ctx.beginPath();
      for (let i = 0; i < visCount; i++) {
        const sx = waveX + (i / (visCount - 1)) * waveW;
        const sy = midY - clamp(lane.arr[startIdx + i] / 32768, -1, 1) * (laneH * 0.36);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = "rgba(156,203,219,0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Primary trace (PCM waveform or magnified quantization residual)
    ctx.beginPath();
    for (let i = 0; i < visCount; i++) {
      const idx = startIdx + i;
      const sx = waveX + (i / (visCount - 1)) * waveW;
      const val = lane.mode === "src"
        ? lane.arr[idx] / 32768
        : clamp(((lane.arr[idx] - pcmSrc[idx]) / 32768) * lane.gain, -0.95, 0.95);
      const sy = midY - val * (laneH * 0.40);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = lane.color;
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }

  // Separator between label rail and waveform traces
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(px(waveX), paradeRect.y);
  ctx.lineTo(px(waveX), paradeRect.y + paradeRect.h);
  ctx.stroke();

  // Hover sample inspector crosshair across all 4 lanes
  const ptr = state.pointer;
  if (
    ptr && ptr.inside &&
    ptr.x >= waveX && ptr.x <= waveX + waveW &&
    ptr.y >= paradeRect.y && ptr.y <= paradeRect.y + paradeRect.h
  ) {
    const frac = clamp((ptr.x - waveX) / waveW, 0, 1);
    const k = clamp(startIdx + Math.round(frac * (visCount - 1)), 0, totalN - 1);
    const snapX = waveX + ((k - startIdx) / Math.max(1, visCount - 1)) * waveW;
    const dBflc = pcmBflc[k] - pcmSrc[k];
    const dAdp = pcmAdpcm[k] - pcmSrc[k];
    const dUlw = pcmUlaw[k] - pcmSrc[k];
    drawCrosshairBox(ctx, { x: waveX, y: paradeRect.y, w: waveW, h: paradeRect.h }, snapX, ptr.y, [
      `SMP #${String(k).padStart(3, "0")} · PCM ${pcmSrc[k] >= 0 ? "+" : ""}${pcmSrc[k]}`,
      `BFLC Δ=${dBflc} · ADPCM Δ${dAdp >= 0 ? "+" : ""}${dAdp}`,
      `µ-LAW Δ${dUlw >= 0 ? "+" : ""}${dUlw}`,
    ]);
  }

  // ---- BOTTOM 44%: INTERACTIVE CONTAINER WIRE & CHUNK MAP + HEX DUMP ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(wireRect.x, wireRect.y, wireRect.w, wireRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(wireRect.x), px(wireRect.y), wireRect.w - 1, wireRect.h - 1);

  const schema = CONTAINER_SCHEMAS[containerId] || CONTAINER_SCHEMAS[0];
  const blockY = wireRect.y + 8;
  const blockH = Math.min(34, Math.max(26, Math.round(wireRect.h * 0.28)));
  const blockGap = 6;
  const innerX = wireRect.x + 8;
  const innerW = wireRect.w - 16;

  // Weight visual widths smoothly so small headers stay clickable & legible
  const weights = schema.map((c) => Math.max(1.1, Math.log2(c.size + 4)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const chunks = [];
  let curX = innerX;
  const selKey = state.selectedChunk !== undefined && state.selectedChunk !== null ? state.selectedChunk : 0;
  let activeChunk = schema[0];

  for (let i = 0; i < schema.length; i++) {
    const c = schema[i];
    const cw = Math.round(((innerW - blockGap * (schema.length - 1)) * weights[i]) / totalWeight);
    const rect = { name: c.name, x: curX, y: blockY, w: cw, h: blockH, desc: c.desc, offset: c.offset, size: c.size };
    chunks.push(rect);

    const isSelected = selKey === i || selKey === c.name;
    const isHovered = ptr && ptr.inside && ptr.x >= curX && ptr.x <= curX + cw && ptr.y >= blockY && ptr.y <= blockY + blockH;
    const isTamperChunk = tamper && (c.name === "CRC16" || c.name === "data" || c.name === "SSND");
    if (isSelected) activeChunk = rect;

    ctx.fillStyle = isSelected ? PAL.raised : isHovered ? "#14181b" : PAL.face;
    ctx.fillRect(curX, blockY, cw, blockH);
    ctx.strokeStyle = isTamperChunk ? PAL.fault : isSelected ? PAL.signal : isHovered ? PAL.edge : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(px(curX), px(blockY), cw - 1, blockH - 1);
    if (isSelected || isTamperChunk) {
      ctx.fillStyle = isTamperChunk ? PAL.fault : PAL.signal;
      ctx.fillRect(curX, blockY, cw, 2);
    }

    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillStyle = isTamperChunk ? PAL.fault : isSelected ? PAL.ink : PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(c.name.trim(), curX + 6, blockY + 5);
    if (cw > 66) {
      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`@${c.offset} · ${c.size}B`, curX + 6, blockY + 19);
    }
    curX += cw + blockGap;
  }

  // Monospace Hex Dump + Active Chunk Field Inspector
  const hexY = blockY + blockH + 8;
  const hexH = wireRect.y + wireRect.h - hexY - 6;
  const rawHexStr = (d.containerHeadHex || "52 49 46 46 24 04 00 00 57 41 56 45 62 65 78 74 5A 02 00 00 42 4C 4F 4F 44 4D 41 47 49 43 20 53 54 55 44 49")
    + " " + (d.bflcHeadHex || "42 46 4C 43 01 04 00 80 12 44 7F A2 09 11 9A 4F");
  const byteTokens = rawHexStr.trim().split(/\s+/).slice(0, 48);
  const bytesPerRow = wireRect.w > 640 ? 16 : 12;
  const pulse = 0.55 + 0.35 * Math.sin(tNow * 4.0);
  const tamperByteIdx = tamper ? (tamperPos % byteTokens.length) : -1;

  const specBoxW = wireRect.w > 560 ? 220 : 0;
  const hexBoxW = innerW - (specBoxW ? specBoxW + 8 : 0);

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(innerX, hexY, hexBoxW, hexH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(px(innerX), px(hexY), hexBoxW - 1, hexH - 1);

  const rows = Math.min(Math.ceil(byteTokens.length / bytesPerRow), Math.max(1, Math.floor((hexH - 8) / 15)));
  const hlStart = activeChunk.offset % byteTokens.length;
  const hlEnd = Math.min(byteTokens.length, hlStart + Math.min(12, activeChunk.size));

  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  for (let r = 0; r < rows; r++) {
    const ry = hexY + 11 + r * 15;
    const baseOff = r * bytesPerRow;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(baseOff.toString(16).toUpperCase().padStart(4, "0") + ":", innerX + 6, ry);

    let bx = innerX + 46;
    let ascii = "";
    for (let c = 0; c < bytesPerRow; c++) {
      const idx = baseOff + c;
      if (idx >= byteTokens.length) break;
      const tok = byteTokens[idx];
      const val = parseInt(tok, 16) || 0;
      ascii += val >= 32 && val <= 126 ? String.fromCharCode(val) : ".";

      const isT = idx === tamperByteIdx;
      const isHl = idx >= hlStart && idx < hlEnd;
      if (isT) {
        ctx.fillStyle = `rgba(255,129,118,${(0.28 + 0.32 * pulse).toFixed(2)})`;
        ctx.fillRect(bx - 2, ry - 6, 18, 12);
        ctx.strokeStyle = PAL.fault;
        ctx.strokeRect(bx - 1.5, ry - 5.5, 17, 11);
      } else if (isHl) {
        ctx.fillStyle = "rgba(156,203,219,0.16)";
        ctx.fillRect(bx - 2, ry - 6, 18, 12);
      }
      ctx.fillStyle = isT ? PAL.fault : isHl ? PAL.info : PAL.secondary;
      ctx.fillText(tok, bx, ry);
      bx += 20;
    }
    if (bx + 8 + ascii.length * 6 < innerX + hexBoxW) {
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`|${ascii}|`, bx + 6, ry);
    }
  }

  // Right chunk description inspector card
  if (specBoxW > 0) {
    const sx = innerX + hexBoxW + 8;
    ctx.fillStyle = PAL.face;
    ctx.fillRect(sx, hexY, specBoxW, hexH);
    ctx.strokeStyle = tamper ? PAL.fault : PAL.rule;
    ctx.strokeRect(px(sx), px(hexY), specBoxW - 1, hexH - 1);

    ctx.font = `600 10px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`CHUNK [${activeChunk.name.trim()}] · @0x${activeChunk.offset.toString(16).toUpperCase().padStart(3, "0")}`, sx + 8, hexY + 6);

    ctx.font = `500 9px ${FONT_UI}`;
    ctx.fillStyle = PAL.secondary;
    // Simple 2-line word wrap inside specBoxW
    const words = activeChunk.desc.split(" ");
    let line = "", ly = hexY + 22;
    for (const w0 of words) {
      const test = line ? `${line} ${w0}` : w0;
      if (ctx.measureText(test).width > specBoxW - 16 && line) {
        ctx.fillText(line, sx + 8, ly);
        line = w0;
        ly += 12;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, sx + 8, ly);

    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillStyle = tamper ? PAL.fault : PAL.ok;
    const footerMsg = tamper
      ? `TAMPER @+0x${tamperPos.toString(16).toUpperCase()} · ${crcExp}≠${crcAct}`
      : `CRC-16 VERIFIED · ${crcExp}`;
    ctx.fillText(footerMsg, sx + 8, hexY + hexH - 14);
  }

  ctx.restore();
  return { paradeRect, chunks };
}
