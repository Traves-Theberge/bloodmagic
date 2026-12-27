// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D RF/SIGINT Scopes (0px square plates, zero shadowBlur, calm 60 FPS)

import { buildFieldSignalsLut } from "./iq_io.js";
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
const SCHEMES = ["BPSK", "QPSK", "16-QAM", "CPFSK"];
const CORRIDORS = ["PACIFIC", "ATLANTIC", "THAMES", "TOKYO"];
const DEFAULT_FRAME_14 = new Uint8Array([
  0x8d, 0x48, 0x40, 0xd6, 0x20, 0x2c, 0xc3, 0x71, 0xc3, 0x2c, 0xe0, 0x57, 0x60, 0x98,
]);

const FIELD_LUT = buildFieldSignalsLut();
const SPEC_CACHE = new WeakMap();

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;
const hex24 = (v) => ((Number(v) || 0) & 0xffffff).toString(16).toUpperCase().padStart(6, "0");

function getSpecState(ctx) {
  let s = SPEC_CACHE.get(ctx);
  if (!s) {
    let wfCanvas = null;
    let wfCtx = null;
    let wfImg = null;
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      wfCanvas = document.createElement("canvas");
      wfCanvas.width = 64;
      wfCanvas.height = 32;
      wfCtx = wfCanvas.getContext("2d");
      wfImg = wfCtx && typeof wfCtx.createImageData === "function" ? wfCtx.createImageData(64, 32) : null;
    }
    s = {
      smoothPsd: new Float32Array(64).fill(-88),
      peakHold: new Float32Array(64).fill(-100),
      seeded: false,
      wfCanvas,
      wfCtx,
      wfImg,
    };
    SPEC_CACHE.set(ctx, s);
  }
  return s;
}

function getPointer(state) {
  const p = state && (state.hover || state.ptr || state.pointer || state.mouse);
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  if (p.inside === false) return null;
  return p;
}

function inRect(p, r) {
  return Boolean(p && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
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
  ctx.font = `500 9.5px ${FONT_MONO}`;
  const minLeft = Math.min(w * 0.48, 260);
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + 10;
    if (rx - bw < minLeft) break;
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

function drawPlate(ctx, x, y, w, h, title, rightText, rightColor = PAL.muted) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(10, Math.round(w));
  const rh = Math.max(10, Math.round(h));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = 19;
  if (title || rightText) {
    ctx.fillStyle = PAL.face;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, th);
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + th + 0.5);
    ctx.lineTo(rx + rw - 1, ry + th + 0.5);
    ctx.stroke();

    ctx.textBaseline = "middle";
    if (title) {
      ctx.font = `600 9.5px ${FONT_COND}`;
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(title, rx + 7, ry + th * 0.5 + 1);
    }
    if (rightText && rw >= 160) {
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
    }
  }
  return { x: rx, y: ry, w: rw, h: rh, innerY: ry + th + 1, innerH: Math.max(8, rh - th - 2) };
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 9px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bh = 15;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = Math.round(bx);
  const ry = Math.round(y);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, bw, bh);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, bh - 1);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rx + bw * 0.5, ry + bh * 0.5 + 0.5);
  return { x: rx, y: ry, w: bw, h: bh };
}

function drawGrid(ctx, r, cols, rows) {
  ctx.strokeStyle = "rgba(48,53,57,0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < cols; i++) {
    const x = px(r.x + (i / cols) * r.w);
    ctx.moveTo(x, r.y);
    ctx.lineTo(x, r.y + r.h);
  }
  for (let j = 1; j < rows; j++) {
    const y = px(r.y + (j / rows) * r.h);
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.w, y);
  }
  ctx.stroke();
}

function drawCrosshairBox(ctx, rect, mx, my, lines) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  ctx.strokeStyle = "rgba(104,113,117,0.72)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(mx), rect.y);
  ctx.lineTo(px(mx), rect.y + rect.h);
  ctx.moveTo(rect.x, px(my));
  ctx.lineTo(rect.x + rect.w, px(my));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(mx) - 2, Math.round(my) - 2, 5, 5);

  ctx.font = `500 9.5px ${FONT_MONO}`;
  let maxW = 0;
  for (const line of lines) {
    const tw = ctx.measureText(line).width;
    if (tw > maxW) maxW = tw;
  }
  const bw = Math.ceil(maxW) + 14;
  const lh = 13;
  const bh = lines.length * lh + 8;
  let bx = mx + 10;
  let by = my - bh - 8;
  if (bx + bw > rect.x + rect.w - 4) bx = mx - bw - 10;
  if (bx < rect.x + 4) bx = rect.x + 4;
  if (by < rect.y + 4) by = my + 10;
  if (by + bh > rect.y + rect.h - 4) by = rect.y + rect.h - bh - 4;

  const rx = Math.round(bx);
  const ry = Math.round(by);
  ctx.fillStyle = "rgba(5,6,7,0.94)";
  ctx.fillRect(rx, ry, bw, bh);
  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, bh - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(rx, ry, 2, bh);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = i === 0 ? PAL.ink : PAL.secondary;
    ctx.fillText(lines[i], rx + 7, ry + 4 + i * lh + lh * 0.5);
  }
  ctx.restore();
}

// =========================================================================
// MODE 0: SPECTRUM ANALYZER + FIELD SIGNALS WATERFALL + BASEBAND I/Q PLATE
// =========================================================================
export function drawSpectrumStage(ctx, w, h, state = {}) {
  const s = state || {};
  const cache = getSpecState(ctx);
  const dt = Number.isFinite(s.dt) ? s.dt : 0.016;
  const reduced = Boolean(s.reducedMotion);
  const iqCorr = s.iqCorr !== undefined ? Boolean(s.iqCorr) : true;
  const ncoHz = clamp(Number(s.ncoHz) || 0, -12000, 12000);
  const floorDb = Number.isFinite(s.floorDb) ? s.floorDb : -84;
  const irrDb = Number.isFinite(s.irrDb) ? s.irrDb : (iqCorr ? 46.2 : 17.4);
  const snrDb = Number.isFinite(s.snrDb) ? s.snrDb : 34.0;
  const gainImb = Number.isFinite(s.gainImb) ? s.gainImb : (iqCorr ? 1.0 : 1.24);
  const phImb = Number.isFinite(s.phImb) ? s.phImb : (iqCorr ? 0.0 : 0.24);
  const ptr = getPointer(s);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const badges = [
    s.captureName ? { text: `FILE ${String(s.captureName).slice(0, 18)}`, color: PAL.info, border: PAL.info } : null,
    { text: `SNR ${snrDb.toFixed(1)} dB`, color: PAL.secondary },
    { text: `IRR ${irrDb.toFixed(1)} dB`, color: iqCorr ? PAL.ok : PAL.fault, border: iqCorr ? PAL.rule : PAL.fault },
    { text: iqCorr ? "IQ CORR ON" : "RAW IQ", color: iqCorr ? PAL.ok : PAL.warn, border: iqCorr ? PAL.ok : PAL.warn },
  ];
  const topY = drawHeaderBar(ctx, w, w < 540 ? "01 SPECTRUM" : "01 SPECTRUM · 48 kHz COMPLEX BASEBAND & FIELD WATERFALL", badges);

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.48);
  const botY = bodyY + topH + gap;
  const botH = Math.max(80, bodyH - topH - gap);
  const compact = bodyW < 540;

  // --- Top 48%: Calibrated FFT Spectrum Analyzer ---
  const specPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    "FFT SPECTRUM ANALYZER (-24 .. +24 kHz)",
    `VFO ${ncoHz >= 0 ? "+" : ""}${(ncoHz / 1000).toFixed(2)} kHz · RBW 750 Hz`,
    PAL.signal
  );

  const axisL = compact ? 32 : 40;
  const rampW = compact ? 0 : 10;
  const axisR = rampW ? rampW + 28 : 10;
  const axisT = 8;
  const axisB = 18;
  const specRect = {
    x: specPlate.x + axisL,
    y: specPlate.innerY + axisT,
    w: Math.max(40, specPlate.w - axisL - axisR),
    h: Math.max(32, specPlate.innerH - axisT - axisB),
  };

  drawGrid(ctx, specRect, 8, 5);

  const rawPsd = s.psdDb || s.psd;
  const extPeak = s.peakHold;
  const decay = reduced ? 0 : dt * 3.5;
  let maxBin = 32;
  let maxVal = -100;

  for (let i = 0; i < 64; i++) {
    const val = rawPsd && rawPsd.length > i ? clamp(rawPsd[i], -100, 0) : -86 + (i === 40 ? 52 : 0);
    if (!cache.seeded || reduced) {
      cache.smoothPsd[i] = val;
      cache.peakHold[i] = extPeak && extPeak.length > i ? clamp(extPeak[i], -100, 0) : val;
    } else {
      cache.smoothPsd[i] += (val - cache.smoothPsd[i]) * Math.min(1, dt * 18);
      cache.peakHold[i] = extPeak && extPeak.length > i
        ? clamp(extPeak[i], -100, 0)
        : Math.max(val, cache.peakHold[i] - decay);
    }
    if (cache.smoothPsd[i] > maxVal) {
      maxVal = cache.smoothPsd[i];
      maxBin = i;
    }
  }
  cache.seeded = true;

  const dbToY = (db) => specRect.y + clamp((-db) / 100, 0, 1) * specRect.h;
  const hzToX = (hz) => specRect.x + clamp((hz + 24000) / 48000, 0, 1) * specRect.w;
  const binToX = (b) => specRect.x + (b / 63) * specRect.w;

  // Y-axis dBFS ticks & X-axis kHz ticks
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let db = 0; db >= -100; db -= 20) {
    ctx.fillText(String(db), specRect.x - 5, dbToY(db));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const freqTicks = compact ? [-24, 0, 24] : [-24, -12, 0, 12, 24];
  for (const fk of freqTicks) {
    ctx.fillText(fk === 0 ? "0" : `${fk > 0 ? "+" : ""}${fk}k`, hzToX(fk * 1000), specRect.y + specRect.h + 4);
  }

  // Noise floor dashed hairline
  const nfY = dbToY(floorDb);
  ctx.save();
  ctx.strokeStyle = PAL.muted;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(specRect.x, px(nfY));
  ctx.lineTo(specRect.x + specRect.w, px(nfY));
  ctx.stroke();
  ctx.setLineDash([]);
  const flTxt = `FLOOR ${floorDb.toFixed(1)} dBFS`;
  ctx.font = `500 8.5px ${FONT_MONO}`;
  const flW = ctx.measureText(flTxt).width + 8;
  ctx.fillStyle = "rgba(5,6,7,0.88)";
  ctx.fillRect(specRect.x + specRect.w - flW - 2, nfY - 13, flW, 12);
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(flTxt, specRect.x + specRect.w - 6, nfY - 2);
  ctx.restore();

  // Subtle VFO passband shading
  const vfoXPx = hzToX(ncoHz);
  const pbHalf = (specRect.w / 48) * 1.5;
  ctx.save();
  ctx.beginPath();
  ctx.rect(specRect.x, specRect.y, specRect.w, specRect.h);
  ctx.clip();
  ctx.fillStyle = "rgba(255,113,61,0.07)";
  ctx.fillRect(vfoXPx - pbHalf, specRect.y, pbHalf * 2, specRect.h);

  // Subtle under-trace fill
  ctx.beginPath();
  ctx.moveTo(specRect.x, specRect.y + specRect.h);
  for (let i = 0; i < 64; i++) {
    ctx.lineTo(binToX(i), dbToY(cache.smoothPsd[i]));
  }
  ctx.lineTo(specRect.x + specRect.w, specRect.y + specRect.h);
  ctx.closePath();
  ctx.fillStyle = "rgba(156,203,219,0.08)";
  ctx.fill();

  // Peak-hold envelope in warn amber (#f6cb73)
  ctx.strokeStyle = PAL.warn;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const x = binToX(i);
    const y = dbToY(cache.peakHold[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Live smooth PSD trace in crisp ivory (#f3f2eb)
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const x = binToX(i);
    const y = dbToY(cache.smoothPsd[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Mirror Image marker (opposite DC from peak bin)
  const imgBin = clamp(63 - maxBin, 0, 63);
  if (Math.abs(imgBin - maxBin) >= 3) {
    const ix = binToX(imgBin);
    const iy = dbToY(cache.smoothPsd[imgBin]);
    const imgCol = iqCorr ? PAL.ok : PAL.fault;
    ctx.strokeStyle = imgCol;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(px(ix), specRect.y + 18);
    ctx.lineTo(px(ix), iy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = imgCol;
    ctx.fillRect(Math.round(ix) - 2, Math.round(iy) - 2, 5, 5);
    drawTag(
      ctx,
      clamp(ix, specRect.x + 36, specRect.x + specRect.w - 36),
      specRect.y + 3,
      iqCorr ? "IMG SUPP" : "MIRROR IMG",
      imgCol,
      PAL.bed,
      imgCol,
      "center"
    );
  }

  // Peak diamond marker
  const pkX = binToX(maxBin);
  const pkY = dbToY(cache.smoothPsd[maxBin]);
  ctx.fillStyle = PAL.warn;
  ctx.beginPath();
  ctx.moveTo(pkX, pkY - 5);
  ctx.lineTo(pkX + 4, pkY);
  ctx.lineTo(pkX, pkY + 5);
  ctx.lineTo(pkX - 4, pkY);
  ctx.closePath();
  ctx.fill();

  // Draggable Orange VFO Tune Line
  ctx.strokeStyle = s.draggingVfo ? PAL.focus : PAL.signal;
  ctx.lineWidth = s.draggingVfo ? 2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(px(vfoXPx), specRect.y);
  ctx.lineTo(px(vfoXPx), specRect.y + specRect.h);
  ctx.stroke();

  const handleW = 11;
  const handleH = 14;
  const hx = Math.round(vfoXPx - handleW * 0.5);
  const hy = specRect.y;
  ctx.fillStyle = s.draggingVfo ? PAL.focus : PAL.signal;
  ctx.fillRect(hx, hy, handleW, handleH);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(hx + 3, hy + 3, 1, handleH - 6);
  ctx.fillRect(hx + 7, hy + 3, 1, handleH - 6);

  const vfoLabel = `VFO ${ncoHz >= 0 ? "+" : ""}${(ncoHz / 1000).toFixed(1)}k`;
  const vfoAlign = vfoXPx > specRect.x + specRect.w - 86 ? "right" : "left";
  drawTag(ctx, vfoAlign === "right" ? vfoXPx - 9 : vfoXPx + 9, specRect.y + 1, vfoLabel, PAL.signal, PAL.bed, PAL.signal, vfoAlign);
  ctx.restore();

  // Frame border around plot
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(specRect.x + 0.5, specRect.y + 0.5, specRect.w - 1, specRect.h - 1);

  // --- Bottom 52%: Full-Width Field Signals Waterfall (1:1 X-Synced with FFT Spectrum!) ---
  const wfPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    "FIELD SIGNALS WATERFALL (32×64 · SYNCED -24 .. +24 kHz)",
    iqCorr ? "IMAGE SUPPRESSED" : "MIRROR ACTIVE",
    iqCorr ? PAL.ok : PAL.fault
  );

  const wfRect = {
    x: specRect.x,
    y: wfPlate.innerY + 6,
    w: specRect.w,
    h: Math.max(30, wfPlate.innerH - 22),
  };

  const wfRows = s.wfRows || s.wf;
  const wfHead = (Number(s.wfHead) || 0) & 31;

  if (cache.wfCtx && cache.wfImg) {
    const data = cache.wfImg.data;
    const isFlat = wfRows && typeof wfRows.length === "number" && typeof wfRows[0] === "number";
    const is2D = Array.isArray(wfRows) && wfRows.length > 0 && typeof wfRows[0] !== "number";
    for (let r = 0; r < 32; r++) {
      const srcRow = isFlat ? ((wfHead - r + 32) & 31) : r;
      const dstBase = r * 64 * 4;
      for (let b = 0; b < 64; b++) {
        let v = 0;
        if (isFlat && wfRows.length >= 2048) {
          v = wfRows[srcRow * 64 + b] & 255;
        } else if (is2D && wfRows[srcRow]) {
          v = clamp(Math.round(wfRows[srcRow][b] || 0), 0, 255);
        } else {
          const norm = clamp((cache.smoothPsd[b] + 100) / 100, 0, 1);
          v = Math.round(clamp(norm * (1 - r * 0.012), 0, 1) * 255);
        }
        const lo = v * 4;
        data[dstBase + b * 4] = FIELD_LUT[lo];
        data[dstBase + b * 4 + 1] = FIELD_LUT[lo + 1];
        data[dstBase + b * 4 + 2] = FIELD_LUT[lo + 2];
        data[dstBase + b * 4 + 3] = 255;
      }
    }
    cache.wfCtx.putImageData(cache.wfImg, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cache.wfCanvas, wfRect.x, wfRect.y, wfRect.w, wfRect.h);
    ctx.restore();
  } else {
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(wfRect.x, wfRect.y, wfRect.w, wfRect.h);
  }

  // Waterfall DC hairline, synced grid lines, & continuous orange VFO tune line
  ctx.strokeStyle = "rgba(243,242,235,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px(wfRect.x + wfRect.w * 0.5), wfRect.y);
  ctx.lineTo(px(wfRect.x + wfRect.w * 0.5), wfRect.y + wfRect.h);
  ctx.stroke();

  const wfVfoX = wfRect.x + clamp((ncoHz + 24000) / 48000, 0, 1) * wfRect.w;
  ctx.fillStyle = "rgba(255,113,61,0.08)";
  ctx.fillRect(wfVfoX - pbHalf, wfRect.y, pbHalf * 2, wfRect.h);
  ctx.strokeStyle = s.draggingVfo ? PAL.focus : PAL.signal;
  ctx.lineWidth = s.draggingVfo ? 1.8 : 1.25;
  ctx.beginPath();
  ctx.moveTo(px(wfVfoX), wfRect.y);
  ctx.lineTo(px(wfVfoX), wfRect.y + wfRect.h);
  ctx.stroke();

  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(wfRect.x + 0.5, wfRect.y + 0.5, wfRect.w - 1, wfRect.h - 1);

  // Synced bottom frequency ticks matching spectrum above
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const fk of freqTicks) {
    ctx.fillText(fk === 0 ? "0" : `${fk > 0 ? "+" : ""}${fk}k`, hzToX(fk * 1000), wfRect.y + wfRect.h + 3);
  }

  // Time-axis ticks (NOW, -1s, -2s, -3s)
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const tLabels = ["NOW", "-1s", "-2s", "-3s"];
  for (let i = 0; i < 4; i++) {
    const ty = wfRect.y + (i / 3) * (wfRect.h - 10) + 5;
    ctx.fillText(tLabels[i], wfRect.x - 5, ty);
  }

  // Right-edge dB Field Signals color ramp bar
  if (rampW > 0) {
    const barX = wfRect.x + wfRect.w + 6;
    const steps = Math.max(16, Math.min(64, Math.floor(wfRect.h)));
    const sh = wfRect.h / steps;
    for (let i = 0; i < steps; i++) {
      const idx = clamp(Math.round((1 - i / (steps - 1)) * 255), 0, 255) * 4;
      ctx.fillStyle = `rgb(${FIELD_LUT[idx]},${FIELD_LUT[idx + 1]},${FIELD_LUT[idx + 2]})`;
      ctx.fillRect(barX, wfRect.y + i * sh, rampW, Math.ceil(sh));
    }
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(barX + 0.5, wfRect.y + 0.5, rampW - 1, wfRect.h - 1);
    ctx.font = `500 7.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText("0", barX + rampW + 3, wfRect.y + 5);
    ctx.fillText("-50", barX + rampW + 3, wfRect.y + wfRect.h * 0.5);
    ctx.fillText("-100", barX + rampW + 3, wfRect.y + wfRect.h - 4);
  }

  // Hover crosshair on Spectrum Analyzer or synced Waterfall
  if (inRect(ptr, specRect) || inRect(ptr, wfRect)) {
    const inWf = inRect(ptr, wfRect);
    const activeRect = inWf ? wfRect : specRect;
    const u = clamp((ptr.x - specRect.x) / specRect.w, 0, 1);
    const bin = clamp(Math.round(u * 63), 0, 63);
    const fKhz = u * 48 - 24;
    const psdVal = cache.smoothPsd[bin];
    const pkVal = cache.peakHold[bin];
    const dFloor = psdVal - floorDb;
    drawCrosshairBox(ctx, activeRect, ptr.x, inWf ? ptr.y : dbToY(psdVal), [
      `FREQ ${fKhz >= 0 ? "+" : ""}${fKhz.toFixed(2)} kHz`,
      `PSD  ${psdVal.toFixed(1)} dBFS`,
      `PEAK ${pkVal.toFixed(1)} dBFS`,
      `ΔFLR ${dFloor >= 0 ? "+" : ""}${dFloor.toFixed(1)} dB`,
    ]);
  }

  return { specRect, wfRect, vfoXPx };
}

// =========================================================================
// INSPECTOR WIDGET: BASEBAND I(t)/Q(t) & IMBALANCE ELLIPSE
// =========================================================================
export function drawBasebandIqWidget(ctx, w, h, state = {}) {
  const s = state || {};
  const iqCorr = Boolean(s.iqCorr);
  const gainImb = Number.isFinite(s.gainImb) ? s.gainImb : 1.0;
  const phImb = Number.isFinite(s.phImb) ? s.phImb : 0.0;
  const iqRe = s.iqRe || s.i;
  const iqIm = s.iqIm || s.q;
  const nPts = iqRe && iqIm ? Math.min(64, iqRe.length, iqIm.length) : 64;

  ctx.save();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  const headH = 19;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(1, 1, w - 2, headH);
  ctx.beginPath();
  ctx.moveTo(0, px(headH));
  ctx.lineTo(w, px(headH));
  ctx.stroke();

  ctx.font = `600 9.5px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BASEBAND I(t) / Q(t)", 7, headH * 0.5 + 0.5);
  ctx.font = `500 9px ${FONT_MONO}`;
  ctx.fillStyle = iqCorr ? PAL.ok : PAL.warn;
  ctx.textAlign = "right";
  ctx.fillText(`${gainImb.toFixed(2)}× · ${phImb.toFixed(2)}r`, w - 7, headH * 0.5 + 0.5);

  const bodyY = headH + 4;
  const bodyH = Math.max(32, h - bodyY - 5);
  const ellW = Math.min(Math.floor(bodyH * 1.06), Math.floor(w * 0.38));
  const waveX = 7;
  const waveW = Math.max(40, w - ellW - 18);

  // Left: I(t) & Q(t) baseband waveform
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(waveX, px(bodyY + bodyH * 0.5));
  ctx.lineTo(waveX + waveW, px(bodyY + bodyH * 0.5));
  ctx.stroke();

  const sampleI = (k) => (iqRe && iqRe.length > k ? clamp(iqRe[k], -1.2, 1.2) : 0.7 * Math.cos(k * 0.35));
  const sampleQ = (k) => (iqIm && iqIm.length > k ? clamp(iqIm[k], -1.2, 1.2) : 0.7 * Math.sin(k * 0.35));

  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let k = 0; k < nPts; k++) {
    const x = waveX + (k / (nPts - 1)) * waveW;
    const y = bodyY + bodyH * 0.5 - sampleI(k) * bodyH * 0.38;
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let k = 0; k < nPts; k++) {
    const x = waveX + (k / (nPts - 1)) * waveW;
    const y = bodyY + bodyH * 0.5 - sampleQ(k) * bodyH * 0.38;
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = PAL.ink;
  ctx.fillText("I", waveX, bodyY);
  ctx.fillStyle = PAL.info;
  ctx.fillText("Q", waveX + 10, bodyY);

  // Vertical divider
  const divX = waveX + waveW + 5;
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px(divX), bodyY);
  ctx.lineTo(px(divX), bodyY + bodyH);
  ctx.stroke();

  // Right: I/Q Imbalance Ellipse
  const elCx = divX + 4 + ellW * 0.5;
  const elCy = bodyY + bodyH * 0.5;
  const elR = Math.max(12, Math.min(ellW, bodyH) * 0.42);

  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(elCx - elR - 3, px(elCy));
  ctx.lineTo(elCx + elR + 3, px(elCy));
  ctx.moveTo(px(elCx), elCy - elR - 3);
  ctx.lineTo(px(elCx), elCy + elR + 3);
  ctx.stroke();

  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.arc(elCx, elCy, elR * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = iqCorr ? PAL.ok : PAL.fault;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  const gScale = iqCorr ? 1.0 : clamp(gainImb, 0.7, 1.45);
  const pShift = iqCorr ? 0.0 : clamp(phImb, -0.6, 0.6);
  for (let k = 0; k <= 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const ex = elCx + Math.cos(a) * elR * 0.82;
    const ey = elCy - Math.sin(a + pShift) * gScale * elR * 0.72;
    if (k === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
  }
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// MODE 1: INTERACTIVE I/Q CONSTELLATION + COSTAS CONVERGENCE + EVM STRIP
// =========================================================================
function getConstellationRefs(schemeIdx) {
  if (schemeIdx === 0) return [[-1, 0], [1, 0]];
  if (schemeIdx === 1) return [[-0.7071, -0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [0.7071, 0.7071]];
  if (schemeIdx === 2) {
    const lv = [-0.9487, -0.3162, 0.3162, 0.9487];
    const out = [];
    for (const a of lv) for (const b of lv) out.push([a, b]);
    return out;
  }
  return [[-1, 0], [1, 0], [0, -1], [0, 1]];
}

function nearestRef(refs, xi, xq) {
  let best = refs[0];
  let bestD = Infinity;
  for (let i = 0; i < refs.length; i++) {
    const di = xi - refs[i][0];
    const dq = xq - refs[i][1];
    const d = di * di + dq * dq;
    if (d < bestD) { bestD = d; best = refs[i]; }
  }
  return [best[0], best[1], Math.sqrt(bestD)];
}

export function drawDemodStage(ctx, w, h, state = {}) {
  const s = state || {};
  const schemeIdx = typeof s.scheme === "string"
    ? Math.max(0, SCHEMES.indexOf(s.scheme.toUpperCase()))
    : clamp(Math.round(Number(s.scheme) || 0), 0, 3);
  const schemeName = SCHEMES[schemeIdx] || "QPSK";
  const locked = s.locked !== undefined ? Boolean(s.locked) : true;
  const costasOn = s.costasOn !== undefined ? Boolean(s.costasOn) : (s.costas !== undefined ? Boolean(s.costas) : true);
  const evmPct = Number.isFinite(s.evmPct) ? s.evmPct : 8.4;
  const ber = Number.isFinite(s.ber) ? s.ber : 0;
  const snrDb = Number.isFinite(s.snrDb) ? s.snrDb : 20.0;
  const cfo = Number.isFinite(s.cfo) ? s.cfo : 0;
  const estCfo = Number.isFinite(s.estCfo) ? s.estCfo : cfo;
  const resPh = Number.isFinite(s.resPh) ? s.resPh : 0;
  const highEvm = !locked || evmPct >= 24;
  const ptr = getPointer(s);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const lockLabel = locked ? "COSTAS LOCKED" : costasOn ? "UNLOCKED" : "LOOP BYPASS";
  const lockColor = locked ? PAL.ok : costasOn ? PAL.signal : PAL.warn;
  const topY = drawHeaderBar(ctx, w, w < 540 ? `02 DEMOD · ${schemeName}` : `02 DEMOD · ${schemeName} CONSTELLATION & COSTAS RECOVERY`, [
    { text: `SNR ${snrDb.toFixed(1)} dB`, color: PAL.secondary },
    { text: `EVM ${evmPct.toFixed(1)}%`, color: highEvm ? PAL.signal : PAL.info },
    { text: lockLabel, color: lockColor, border: lockColor },
  ]);

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);
  const compact = bodyW < 560;
  const leftW = compact ? bodyW : Math.floor((bodyW - gap) * 0.56);
  const leftH = compact ? Math.floor((bodyH - gap) * 0.56) : bodyH;
  const rightX = compact ? pad : pad + leftW + gap;
  const rightY = compact ? bodyY + leftH + gap : bodyY;
  const rightW = compact ? bodyW : bodyW - leftW - gap;
  const rightH = compact ? bodyH - leftH - gap : bodyH;

  // --- Left 56%: Interactive I/Q Constellation & Voronoi Decision Grid ---
  const constPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    leftW,
    leftH,
    `I/Q CONSTELLATION & VORONOI GRID (${schemeName})`,
    `CFO ${cfo >= 0 ? "+" : ""}${(cfo * 1000).toFixed(1)} mrad`,
    PAL.muted
  );
  const constRect = {
    x: constPlate.x + 8,
    y: constPlate.innerY + 6,
    w: constPlate.w - 16,
    h: constPlate.innerH - 12,
  };

  const cx = constRect.x + constRect.w * 0.5;
  const cy = constRect.y + constRect.h * 0.5;
  const scale = Math.max(24, Math.min(constRect.w, constRect.h) * 0.34);

  ctx.save();
  ctx.beginPath();
  ctx.rect(constRect.x, constRect.y, constRect.w, constRect.h);
  ctx.clip();

  // Unit & half-unit reference rings
  ctx.strokeStyle = "rgba(48,53,57,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, scale, 0, Math.PI * 2);
  ctx.arc(cx, cy, scale * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Voronoi decision boundaries in PAL.rule (#303539)
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(constRect.x, px(cy));
  ctx.lineTo(constRect.x + constRect.w, px(cy));
  ctx.moveTo(px(cx), constRect.y);
  ctx.lineTo(px(cx), constRect.y + constRect.h);
  if (schemeIdx === 2) {
    const d = 0.632455 * scale;
    ctx.moveTo(px(cx - d), constRect.y); ctx.lineTo(px(cx - d), constRect.y + constRect.h);
    ctx.moveTo(px(cx + d), constRect.y); ctx.lineTo(px(cx + d), constRect.y + constRect.h);
    ctx.moveTo(constRect.x, px(cy - d)); ctx.lineTo(constRect.x + constRect.w, px(cy - d));
    ctx.moveTo(constRect.x, px(cy + d)); ctx.lineTo(constRect.x + constRect.w, px(cy + d));
  } else if (schemeIdx === 3) {
    const diag = Math.max(constRect.w, constRect.h) * 0.6;
    ctx.moveTo(cx - diag, cy - diag); ctx.lineTo(cx + diag, cy + diag);
    ctx.moveTo(cx - diag, cy + diag); ctx.lineTo(cx + diag, cy - diag);
  }
  ctx.stroke();

  // Ideal reference crosshairs
  const refs = getConstellationRefs(schemeIdx);
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  for (let i = 0; i < refs.length; i++) {
    const rx = cx + refs[i][0] * scale;
    const ry = cy - refs[i][1] * scale;
    ctx.beginPath();
    ctx.moveTo(rx - 6, px(ry)); ctx.lineTo(rx + 6, px(ry));
    ctx.moveTo(px(rx), ry - 6); ctx.lineTo(px(rx), ry + 6);
    ctx.stroke();
  }

  const rxI = s.rxI;
  const rxQ = s.rxQ;
  const lkI = s.lkI;
  const lkQ = s.lkQ;
  const symN = lkI && lkQ ? Math.min(128, lkI.length, lkQ.length) : 64;

  // Raw uncompensated symbols (muted grey)
  if (rxI && rxQ) {
    const nRaw = Math.min(128, rxI.length, rxQ.length);
    ctx.fillStyle = "rgba(157,167,170,0.30)";
    for (let i = 0; i < nRaw; i++) {
      const sx = cx + clamp(rxI[i], -1.45, 1.45) * scale;
      const sy = cy - clamp(rxQ[i], -1.45, 1.45) * scale;
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 3);
    }
  }

  // EVM error vectors + Costas-locked symbols
  const symColor = highEvm ? PAL.signal : PAL.info;
  const computedErr = new Float32Array(symN);
  ctx.strokeStyle = highEvm ? "rgba(255,113,61,0.32)" : "rgba(156,203,219,0.20)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < symN; i++) {
    const xi = lkI ? clamp(lkI[i], -1.45, 1.45) : refs[i % refs.length][0];
    const xq = lkQ ? clamp(lkQ[i], -1.45, 1.45) : refs[i % refs.length][1];
    const [ri, rq, dist] = nearestRef(refs, xi, xq);
    computedErr[i] = dist;
    if (i >= Math.min(24, symN >> 2) && (i & 1) === 0) {
      ctx.moveTo(cx + ri * scale, cy - rq * scale);
      ctx.lineTo(cx + xi * scale, cy - xq * scale);
    }
  }
  ctx.stroke();

  for (let i = 0; i < symN; i++) {
    const xi = lkI ? clamp(lkI[i], -1.45, 1.45) : refs[i % refs.length][0];
    const xq = lkQ ? clamp(lkQ[i], -1.45, 1.45) : refs[i % refs.length][1];
    const sx = cx + xi * scale;
    const sy = cy - xq * scale;
    const settled = i >= Math.min(24, symN >> 2);
    ctx.fillStyle = settled ? symColor : "rgba(157,167,170,0.45)";
    ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 4, 4);
    if (settled) {
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
    }
  }

  // Axes labels & drag hint
  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("+I", constRect.x + constRect.w - 4, cy - 3);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("+Q", cx + 4, constRect.y + 3);

  drawTag(ctx, constRect.x + 2, constRect.y + constRect.h - 17, "DRAG TO INJECT CFO / PHASE", PAL.muted, PAL.bed, PAL.rule, "left");
  ctx.restore();

  if (inRect(ptr, constRect)) {
    const ci = (ptr.x - cx) / scale;
    const cq = -(ptr.y - cy) / scale;
    const mag = Math.hypot(ci, cq);
    const deg = (Math.atan2(cq, ci) * 180) / Math.PI;
    drawCrosshairBox(ctx, constRect, ptr.x, ptr.y, [
      `I ${ci >= 0 ? "+" : ""}${ci.toFixed(3)} · Q ${cq >= 0 ? "+" : ""}${cq.toFixed(3)}`,
      `MAG ${mag.toFixed(3)} · PH ${deg.toFixed(1)}°`,
    ]);
  }

  // --- Right 44% Top 52%: Costas Phase-Error Convergence Trace ---
  const phH = Math.floor((rightH - gap) * 0.52);
  const evmY = rightY + phH + gap;
  const evmH = Math.max(60, rightH - phH - gap);

  const phPlate = drawPlate(
    ctx,
    rightX,
    rightY,
    rightW,
    phH,
    "COSTAS PHASE-ERROR CONVERGENCE",
    `RES ${resPh >= 0 ? "+" : ""}${resPh.toFixed(3)} rad`,
    locked ? PAL.ok : PAL.signal
  );
  const phaseRect = {
    x: phPlate.x + 34,
    y: phPlate.innerY + 8,
    w: Math.max(40, phPlate.w - 44),
    h: Math.max(28, phPlate.innerH - 22),
  };

  drawGrid(ctx, phaseRect, 6, 4);
  const phTrace = s.phTrace || s.errTrace;
  const phN = phTrace ? Math.min(128, phTrace.length) : 64;
  const maxRad = 1.0;
  const radToY = (r) => phaseRect.y + phaseRect.h * 0.5 - clamp(r / maxRad, -1, 1) * phaseRect.h * 0.46;

  // ±0.15 rad lock threshold band in PAL.ok (#9bd8b2)
  const yHi = radToY(0.15);
  const yLo = radToY(-0.15);
  ctx.fillStyle = "rgba(155,216,178,0.11)";
  ctx.fillRect(phaseRect.x, yHi, phaseRect.w, Math.max(2, yLo - yHi));
  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(phaseRect.x, px(yHi)); ctx.lineTo(phaseRect.x + phaseRect.w, px(yHi));
  ctx.moveTo(phaseRect.x, px(yLo)); ctx.lineTo(phaseRect.x + phaseRect.w, px(yLo));
  ctx.stroke();
  ctx.setLineDash([]);

  // Zero centerline
  ctx.strokeStyle = PAL.edge;
  ctx.beginPath();
  ctx.moveTo(phaseRect.x, px(phaseRect.y + phaseRect.h * 0.5));
  ctx.lineTo(phaseRect.x + phaseRect.w, px(phaseRect.y + phaseRect.h * 0.5));
  ctx.stroke();

  // Phase error polyline
  ctx.strokeStyle = locked ? PAL.info : PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < phN; i++) {
    const v = phTrace ? phTrace[i] : 0.65 * Math.exp(-i * 0.08);
    const x = phaseRect.x + (i / Math.max(1, phN - 1)) * phaseRect.w;
    const y = radToY(v);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("+1.0", phaseRect.x - 4, radToY(1.0));
  ctx.fillText("0.0", phaseRect.x - 4, phaseRect.y + phaseRect.h * 0.5);
  ctx.fillText("-1.0", phaseRect.x - 4, radToY(-1.0));
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.ok;
  ctx.fillText("±0.15r LOCK", phaseRect.x + 4, yHi - 7);
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText(`SYM 0..${phN}`, phaseRect.x + phaseRect.w, phaseRect.y + phaseRect.h + 8);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(phaseRect.x + 0.5, phaseRect.y + 0.5, phaseRect.w - 1, phaseRect.h - 1);

  // --- Right 44% Bottom 48%: Symbol Error / EVM Strip + Lock & BER Bar ---
  const evmPlate = drawPlate(
    ctx,
    rightX,
    evmY,
    rightW,
    evmH,
    "SYMBOL ERROR / EVM MAGNITUDE",
    `EST CFO ${estCfo >= 0 ? "+" : ""}${(estCfo * 1000).toFixed(1)} mrad`,
    PAL.muted
  );

  const barH = 34;
  const stripRect = {
    x: evmPlate.x + 34,
    y: evmPlate.innerY + 6,
    w: Math.max(40, evmPlate.w - 44),
    h: Math.max(20, evmPlate.innerH - barH - 18),
  };
  drawGrid(ctx, stripRect, 6, 3);

  const errSrc = s.errTrace || computedErr;
  const errN = Math.min(128, errSrc.length);
  const stepX = stripRect.w / Math.max(1, errN);
  for (let i = 0; i < errN; i++) {
    const mag = clamp(Math.abs(errSrc[i]), 0, 1);
    const bh = mag * stripRect.h;
    const x = stripRect.x + i * stepX;
    ctx.fillStyle = mag > 0.35 ? PAL.fault : PAL.warn;
    ctx.fillRect(x, stripRect.y + stripRect.h - bh, Math.max(1.2, stepX - 0.5), bh);
  }
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(stripRect.x + 0.5, stripRect.y + 0.5, stripRect.w - 1, stripRect.h - 1);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("1.0", stripRect.x - 4, stripRect.y + 4);
  ctx.fillText("0.0", stripRect.x - 4, stripRect.y + stripRect.h - 3);

  // Bottom Telemetry Bar (4 crisp flat cells)
  const tbX = evmPlate.x + 6;
  const tbY = evmPlate.y + evmPlate.h - barH - 5;
  const tbW = evmPlate.w - 12;
  const berStr = ber === 0 ? "0.00%" : ber < 0.001 ? ber.toExponential(1) : `${(ber * 100).toFixed(2)}%`;
  const cells = [
    { k: "LOCK", v: locked ? "LOCKED" : "OPEN", c: locked ? PAL.ok : PAL.signal },
    { k: "EVM", v: `${evmPct.toFixed(1)}%`, c: highEvm ? PAL.signal : PAL.info },
    { k: "BER", v: berStr, c: ber > 0.01 ? PAL.fault : PAL.ok },
    { k: "SNR", v: `${snrDb.toFixed(1)}dB`, c: PAL.ink },
  ];
  const cw = tbW / cells.length;
  for (let i = 0; i < cells.length; i++) {
    const x0 = Math.round(tbX + i * cw);
    const w0 = Math.round(tbX + (i + 1) * cw) - x0;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(x0, tbY, w0, barH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(x0 + 0.5, tbY + 0.5, w0 - 1, barH - 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `600 8px ${FONT_COND}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(cells[i].k, x0 + 6, tbY + 4);
    ctx.font = `600 10.5px ${FONT_MONO}`;
    ctx.fillStyle = cells[i].c;
    ctx.fillText(cells[i].v, x0 + 6, tbY + 16);
  }

  return { constRect, phaseRect };
}

// =========================================================================
// MODE 2: FIELD SIGNALS PPI RADAR + 112-BIT MODE-S GRID + ADS-B / AIS CARD
// =========================================================================
function getBit(bytes, bitIdx) {
  const bi = bitIdx >> 3;
  const shift = 7 - (bitIdx & 7);
  if (!bytes || bi >= bytes.length) return 0;
  return (bytes[bi] >> shift) & 1;
}

export function drawTransponderStage(ctx, w, h, state = {}) {
  const s = state || {};
  const scenario = clamp(Math.round(Number(s.scenario) || 0), 0, 3);
  const corridor = String(s.corridor || CORRIDORS[scenario] || "PACIFIC").toUpperCase();
  const radarAngle = Number.isFinite(s.radarAngle) ? s.radarAngle : ((Number(s.time) || 0) * 1.1 + 0.72) % (Math.PI * 2);
  const crcOk = s.crcOk !== undefined ? Boolean(s.crcOk) : true;
  const repaired = Boolean(s.repaired);
  const cprOk = s.cprOk !== undefined ? Boolean(s.cprOk) : crcOk;
  const redact = Boolean(s.redact);
  const errMode = clamp(Math.round(Number(s.errMode) || 0), 0, 2);
  const errBit = clamp(Math.round(Number(s.errBit) || 47), 0, 111);
  const repBit = clamp(Math.round(Number(s.repBit !== undefined ? s.repBit : errBit)), 0, 111);
  const synRaw = Number(s.synRaw) || 0;
  const altFt = Number.isFinite(s.altFt) ? Math.round(s.altFt) : 34000;
  const lat = Number.isFinite(s.lat) ? s.lat : 37.6189;
  const lon = Number.isFinite(s.lon) ? s.lon : -122.375;
  const icaoHex = typeof s.icao === "string" ? s.icao.toUpperCase() : hex24(s.icao || 0x4840d6);
  const callsign = String(s.callsign || `FLX${100 + scenario * 117}`);
  const mmsi = String(s.mmsi || (366901240 + scenario * 1111));
  const imo = String(s.imo || (9482104 + scenario * 73));
  const aisLen = Number.isFinite(s.aisLen) ? Math.round(s.aisLen) : 228;
  const aisBeam = Number.isFinite(s.aisBeam) ? Math.round(s.aisBeam) : 32;
  const aisDraft = Number.isFinite(s.aisDraft) ? s.aisDraft : (Number.isFinite(s.aisDrft) ? s.aisDrft : 11.4);
  const vessel = String(s.vessel || `MV ${corridor} STAR`);
  const selectedTarget = s.selectedTarget !== undefined ? s.selectedTarget : "adsb";
  const ptr = getPointer(s);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const crcText = !crcOk ? "CRC-24 FAULT" : repaired ? `CRC-24 REPAIRED b${repBit}` : "CRC-24 PASS";
  const crcColor = !crcOk ? PAL.fault : repaired ? PAL.ok : PAL.ok;
  const topY = drawHeaderBar(ctx, w, w < 540 ? "03 TRANSPONDER" : "03 TRANSPONDER · PPI SURVEILLANCE, 112-BIT MODE-S & AIS", [
    { text: corridor, color: PAL.info },
    { text: redact ? "REDACTED" : "CLEAR", color: redact ? PAL.warn : PAL.muted },
    { text: crcText, color: crcColor, border: !crcOk ? PAL.fault : PAL.ok },
  ]);

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(160, h - bodyY - pad);
  const compact = bodyW < 580;

  const leftW = compact ? bodyW : Math.floor((bodyW - gap) * 0.56);
  const leftH = compact ? Math.floor((bodyH - gap) * 0.54) : bodyH;
  const rightX = compact ? pad : pad + leftW + gap;
  const rightY = compact ? bodyY + leftH + gap : bodyY;
  const rightW = compact ? bodyW : bodyW - leftW - gap;
  const rightH = compact ? bodyH - leftH - gap : bodyH;

  // --- Left 56%: Field-Signals-Grade PPI Surveillance Radar ---
  const radarPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    leftW,
    leftH,
    `PPI SURVEILLANCE RADAR · ${corridor} SECTOR`,
    cprOk ? "150 NM · CPR LOCK" : "150 NM · CPR FAULT",
    cprOk ? PAL.ok : PAL.fault
  );
  const radarRect = {
    x: radarPlate.x + 6,
    y: radarPlate.innerY + 4,
    w: radarPlate.w - 12,
    h: radarPlate.innerH - 8,
  };

  const rcx = radarRect.x + radarRect.w * 0.5;
  const rcy = radarRect.y + radarRect.h * 0.5;
  const rad = Math.max(36, Math.min(radarRect.w - 56, radarRect.h - 46) * 0.5);

  // Dark matte circular disc (#030507)
  ctx.save();
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.fillStyle = PAL.stage;
  ctx.fill();

  // Clip sweep & rings inside disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.clip();

  // 30-deg azimuth radials
  ctx.strokeStyle = "rgba(48,53,57,0.65)";
  ctx.lineWidth = 1;
  for (let deg = 0; deg < 360; deg += 30) {
    const a = ((deg - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + Math.cos(a) * rad, rcy + Math.sin(a) * rad);
    ctx.stroke();
  }

  // Range rings: 25 / 50 / 100 / 150 NM
  const ringsNm = [25, 50, 100, 150];
  for (const nm of ringsNm) {
    const rr = rad * (nm / 150);
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = nm === 150 ? PAL.edge : "rgba(104,113,117,0.42)";
    ctx.lineWidth = nm === 150 ? 1.2 : 1;
    ctx.stroke();
  }

  // Subtle cold steel-ice trailing wedge behind sweep beam
  const wedgeSteps = 14;
  const wedgeArc = 0.72;
  for (let i = 0; i < wedgeSteps; i++) {
    const a1 = radarAngle - (i / wedgeSteps) * wedgeArc;
    const a0 = radarAngle - ((i + 1) / wedgeSteps) * wedgeArc;
    const alpha = Math.pow(1 - i / wedgeSteps, 2.2) * 0.16;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.arc(rcx, rcy, rad, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `rgba(156,203,219,${alpha.toFixed(3)})`;
    ctx.fill();
  }

  // Calm focal orange sweep beam (#ff713d)
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.lineTo(rcx + Math.cos(radarAngle) * rad, rcy + Math.sin(radarAngle) * rad);
  ctx.stroke();

  // Range ring numeric boxes along 270 deg radial (Field Signals style)
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const nm of [25, 50, 100]) {
    const rx = rcx - rad * (nm / 150);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(Math.round(rx) - 11, Math.round(rcy) - 6, 22, 12);
    ctx.fillStyle = PAL.muted;
    ctx.fillText(String(nm), rx, rcy + 0.5);
  }
  ctx.restore();

  // Outer bezel + 10-deg azimuth ticks & cardinals (000 / 090 / 180 / 270)
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 10) {
    const a = ((deg - 90) * Math.PI) / 180;
    const major = deg % 30 === 0;
    const cardinal = deg % 90 === 0;
    const r0 = rad + 2;
    const r1 = rad + (cardinal ? 9 : major ? 7 : 4);
    ctx.strokeStyle = cardinal ? PAL.ink : major ? PAL.secondary : PAL.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rcx + Math.cos(a) * r0, rcy + Math.sin(a) * r0);
    ctx.lineTo(rcx + Math.cos(a) * r1, rcy + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.font = `600 9px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.ink;
  ctx.fillText("000", rcx, rcy - rad - 15);
  ctx.fillStyle = PAL.muted;
  ctx.fillText("180", rcx, rcy + rad + 15);
  ctx.textAlign = "left";
  ctx.fillText("090", rcx + rad + 12, rcy);
  ctx.textAlign = "right";
  ctx.fillText("270", rcx - rad - 12, rcy);

  // Center radar origin square
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(rcx - 3, rcy - 3, 6, 6);
  ctx.strokeStyle = PAL.ink;
  ctx.strokeRect(rcx - 2.5, rcy - 2.5, 5, 5);

  // Targets: ADS-B aircraft + AIS maritime vessel
  const acTheta = ((scenario * 1.38 + 0.55) % (Math.PI * 2)) - Math.PI * 0.5;
  const acR = rad * (0.46 + ((altFt % 12000) / 12000) * 0.22);
  const acX = rcx + Math.cos(acTheta) * acR;
  const acY = rcy + Math.sin(acTheta) * acR;
  const acHdg = acTheta + 0.85;

  const aisTheta = acTheta + 2.35;
  const aisR = rad * 0.64;
  const aisX = rcx + Math.cos(aisTheta) * aisR;
  const aisY = rcy + Math.sin(aisTheta) * aisR;
  const aisHdg = aisTheta - 1.1;

  const targetList = [
    {
      id: "adsb",
      x: acX,
      y: acY,
      r: 16,
      hdg: acHdg,
      color: cprOk ? PAL.ok : PAL.fault,
      line1: redact ? "ICAO [MASK]" : `ICAO ${icaoHex}`,
      line2: `FL${Math.round(altFt / 100)} · ${cprOk ? "CPR LOCK" : "NO LOCK"}`,
      isAir: true,
    },
    {
      id: "ais",
      x: aisX,
      y: aisY,
      r: 16,
      hdg: aisHdg,
      color: PAL.info,
      line1: redact ? "MMSI [MASK]" : `MMSI ${mmsi}`,
      line2: `${corridor} · ${aisLen}×${aisBeam}m`,
      isAir: false,
    },
  ];

  const targets = [];
  for (const t of targetList) {
    targets.push({ id: t.id, x: t.x, y: t.y, r: t.r });
    const isSel = selectedTarget === t.id;
    const isHov = ptr && Math.hypot(ptr.x - t.x, ptr.y - t.y) <= t.r + 4;

    // Course/heading vector
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + Math.cos(t.hdg) * 18, t.y + Math.sin(t.hdg) * 18);
    ctx.stroke();

    // CPR lock ring for aircraft or vessel diamond
    if (t.isAir) {
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = t.color;
      ctx.fillRect(Math.round(t.x) - 3, Math.round(t.y) - 3, 6, 6);
    } else {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(t.x + Math.cos(t.hdg) * 6, t.y + Math.sin(t.hdg) * 6);
      ctx.lineTo(t.x + Math.cos(t.hdg + 2.4) * 5, t.y + Math.sin(t.hdg + 2.4) * 5);
      ctx.lineTo(t.x + Math.cos(t.hdg - 2.4) * 5, t.y + Math.sin(t.hdg - 2.4) * 5);
      ctx.closePath();
      ctx.fill();
    }

    // Interactive selection square brackets in #ff713d
    if (isSel || isHov) {
      const b = 12;
      const arm = 4;
      ctx.strokeStyle = isSel ? PAL.signal : PAL.focus;
      ctx.lineWidth = isSel ? 1.5 : 1;
      const bx0 = Math.round(t.x - b) + 0.5;
      const by0 = Math.round(t.y - b) + 0.5;
      const bx1 = Math.round(t.x + b) - 0.5;
      const by1 = Math.round(t.y + b) - 0.5;
      ctx.beginPath();
      ctx.moveTo(bx0, by0 + arm); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + arm, by0);
      ctx.moveTo(bx1 - arm, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by0 + arm);
      ctx.moveTo(bx0, by1 - arm); ctx.lineTo(bx0, by1); ctx.lineTo(bx0 + arm, by1);
      ctx.moveTo(bx1 - arm, by1); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by1 - arm);
      ctx.stroke();
    }

    // Crisp non-overlapping target callout box
    ctx.font = `500 8.5px ${FONT_MONO}`;
    const lw = Math.ceil(Math.max(ctx.measureText(t.line1).width, ctx.measureText(t.line2).width)) + 10;
    const lh = 26;
    const placeLeft = t.x > rcx;
    const tx = clamp(Math.round(placeLeft ? t.x - lw - 14 : t.x + 14), radarRect.x + 4, radarRect.x + radarRect.w - lw - 4);
    const ty = clamp(Math.round(t.y - lh * 0.5), radarRect.y + 4, radarRect.y + radarRect.h - lh - 4);

    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(placeLeft ? tx + lw : tx, ty + lh * 0.5);
    ctx.stroke();

    ctx.fillStyle = "rgba(5,6,7,0.92)";
    ctx.fillRect(tx, ty, lw, lh);
    ctx.strokeStyle = isSel ? PAL.signal : t.color;
    ctx.strokeRect(tx + 0.5, ty + 0.5, lw - 1, lh - 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(t.line1, tx + 5, ty + 3);
    ctx.fillStyle = t.color;
    ctx.fillText(t.line2, tx + 5, ty + 14);
  }
  ctx.restore();

  // --- Right 44% Top 54%: Interactive 112-Bit Mode-S Frame & CRC-24 Grid ---
  const gridH = Math.floor((rightH - gap) * 0.54);
  const cardY = rightY + gridH + gap;
  const cardH = Math.max(70, rightH - gridH - gap);

  const gridPlate = drawPlate(
    ctx,
    rightX,
    rightY,
    rightW,
    gridH,
    "MODE-S 112-BIT FRAME (CLICK BIT TO FLIP)",
    `SYN 0x${hex24(synRaw)}`,
    !crcOk ? PAL.fault : repaired ? PAL.ok : PAL.muted
  );

  // Field legend strip
  const legY = gridPlate.innerY + 4;
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const legend = [
    ["DF/CA", PAL.warn],
    ["ICAO24", PAL.info],
    ["ME 56b", PAL.ink],
    ["PI CRC24", PAL.muted],
  ];
  let lx = gridPlate.x + 8;
  for (const [lbl, col] of legend) {
    ctx.fillStyle = col;
    ctx.fillRect(lx, legY + 2, 5, 5);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(lbl, lx + 8, legY);
    lx += ctx.measureText(lbl).width + 18;
    if (lx > gridPlate.x + gridPlate.w - 40) break;
  }

  const cleanB = s.cleanBytes || s.evenBytes || DEFAULT_FRAME_14;
  const corrB = s.corrBytes || cleanB;
  const fixB = s.fixBytes || cleanB;

  const gx0 = gridPlate.x + 8;
  const gy0 = legY + 14;
  const gw = gridPlate.w - 16;
  const gh = Math.max(40, gridPlate.y + gridPlate.h - gy0 - 8);
  const cols = 14;
  const rows = 8;
  const cellGap = 2;
  const cellW = (gw - (cols - 1) * cellGap) / cols;
  const cellH = (gh - (rows - 1) * cellGap) / rows;
  const bitCells = [];

  for (let bit = 0; bit < 112; bit++) {
    const col = bit % cols;
    const row = Math.floor(bit / cols);
    const x = gx0 + col * (cellW + cellGap);
    const y = gy0 + row * (cellH + cellGap);
    bitCells.push({ bit, x, y, w: cellW, h: cellH });

    const cVal = getBit(cleanB, bit);
    const rVal = getBit(corrB, bit);
    const fVal = getBit(fixB, bit);
    const wasCorrupted = rVal !== cVal || (errMode > 0 && bit === errBit);
    const isUnfixed = fVal !== cVal || (!crcOk && wasCorrupted);
    const isRepaired = (wasCorrupted && !isUnfixed && crcOk) || (repaired && bit === repBit);
    const isHov = (s.hoverBit === bit) || (ptr && ptr.x >= x && ptr.x <= x + cellW && ptr.y >= y && ptr.y <= y + cellH);

    const fieldCol = bit < 8 ? PAL.warn : bit < 32 ? PAL.info : bit < 88 ? PAL.ink : PAL.muted;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.max(4, Math.round(cellW));
    const rh = Math.max(4, Math.round(cellH));

    ctx.fillStyle = isUnfixed
      ? "rgba(255,129,118,0.28)"
      : isRepaired
        ? "rgba(155,216,178,0.22)"
        : fVal
          ? PAL.raised
          : PAL.bed;
    ctx.fillRect(rx, ry, rw, rh);

    ctx.strokeStyle = isHov
      ? PAL.signal
      : isUnfixed
        ? PAL.fault
        : isRepaired
          ? PAL.ok
          : PAL.rule;
    ctx.lineWidth = isHov || isUnfixed || isRepaired ? 1.2 : 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    if (rw >= 9 && rh >= 9) {
      ctx.font = `500 ${rh >= 14 ? 9 : 7.5}px ${FONT_MONO}`;
      ctx.fillStyle = isUnfixed ? PAL.fault : isRepaired ? PAL.ok : fVal ? fieldCol : PAL.edge;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const showMask = redact && bit >= 8 && bit < 32;
      ctx.fillText(showMask ? "*" : String(fVal), rx + rw * 0.5, ry + rh * 0.5 + 0.5);
    }
  }

  // --- Right 44% Bottom 46%: Decoded ADS-B CPR + AIS Vessel & NMEA Wire Card ---
  const cardPlate = drawPlate(
    ctx,
    rightX,
    cardY,
    rightW,
    cardH,
    "DECODED ADS-B CPR & AIS TYPE 5 WIRE",
    redact ? "PRIVACY MASKED" : callsign,
    redact ? PAL.warn : PAL.info
  );

  const wireH = cardPlate.innerH >= 112 ? 32 : 0;
  const rowsTop = cardPlate.innerY + 4;
  const rowsAvail = cardPlate.innerH - wireH - 8;

  const kvRows = [
    ["LAT / LON", redact ? "[REDACTED]" : `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`, redact ? PAL.warn : PAL.ok],
    ["ALT / ICAO", `${altFt} FT · ${redact ? "[MASK]" : icaoHex}`, PAL.ink],
    ["MMSI / IMO", redact ? "[REDACTED]" : `${mmsi} · IMO ${imo}`, PAL.info],
    ["LEN × BEAM", `${aisLen}m × ${aisBeam}m · DRFT ${aisDraft.toFixed(1)}m`, PAL.secondary],
    ["CRC-24", crcText, !crcOk ? PAL.fault : PAL.ok],
  ];
  const stepR = Math.max(14, Math.floor(rowsAvail / kvRows.length));
  for (let i = 0; i < kvRows.length; i++) {
    const ry = rowsTop + i * stepR;
    if (ry + 11 > cardPlate.y + cardPlate.h - wireH - 2) break;
    if (i > 0) {
      ctx.strokeStyle = "rgba(48,53,57,0.55)";
      ctx.beginPath();
      ctx.moveTo(cardPlate.x + 8, px(ry - 2));
      ctx.lineTo(cardPlate.x + cardPlate.w - 8, px(ry - 2));
      ctx.stroke();
    }
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(kvRows[i][0], cardPlate.x + 8, ry + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = kvRows[i][2];
    ctx.fillText(kvRows[i][1], cardPlate.x + cardPlate.w - 8, ry + 1);
  }

  if (wireH > 0) {
    const wy = cardPlate.y + cardPlate.h - wireH - 4;
    const wx = cardPlate.x + 6;
    const ww = cardPlate.w - 12;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(wx, wy, ww, wireH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wireH - 1);

    const a1 = redact
      ? "!AIVDM,2,1,3,B,[ARMOR REDACTED],0*OK"
      : String(s.ais1 || `!AIVDM,2,1,3,B,55?MbV02>H97ac<H4eEK6@T4@Dn2222222222216,0*2C`);
    const a2 = redact
      ? "!AIVDM,2,2,3,B,[ARMOR REDACTED],2*OK"
      : String(s.ais2 || `!AIVDM,2,2,3,B,88888888880,2*24`);
    const maxCh = Math.max(20, Math.floor((ww - 10) / 5.4));
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PAL.ok;
    ctx.fillText(a1.slice(0, maxCh), wx + 5, wy + 4);
    ctx.fillStyle = PAL.info;
    ctx.fillText(a2.slice(0, maxCh), wx + 5, wy + 17);
  }

  return { radarRect, bitCells, targets };
}

// =========================================================================
// MODE 3: EARTH CURVATURE & FRESNEL PROFILE + PATH LOSS + FADING & MARGIN
// =========================================================================
export function drawLinkStage(ctx, w, h, state = {}) {
  const s = state || {};
  const freqMhz = clamp(Number(s.freqMhz) || 5800, 50, 100000);
  const distKm = clamp(Number(s.distKm) || 12, 0.2, 200);
  const rain = Math.max(0, Number(s.rain) || 0);
  const kFact = Number.isFinite(s.kFact) ? s.kFact : 6.0;
  const earthK = Number.isFinite(s.earthK) ? s.earthK : 4 / 3;
  const fresR1 = Number.isFinite(s.fresR1) && s.fresR1 > 0
    ? s.fresR1
    : 17.32 * Math.sqrt(distKm / (4 * (freqMhz / 1000)));
  const fres60 = Number.isFinite(s.fres60) && s.fres60 > 0 ? s.fres60 : fresR1 * 0.6;
  const obsM = Number.isFinite(s.obsM) ? s.obsM : 14;
  const clrOk = s.clrOk !== undefined ? Boolean(s.clrOk) : obsM >= fres60;
  const fsplDb = Number.isFinite(s.fsplDb)
    ? s.fsplDb
    : 32.45 + 20 * Math.log10(distKm) + 20 * Math.log10(freqMhz);
  const twoRayDb = Number.isFinite(s.twoRayDb) ? s.twoRayDb : fsplDb + 4.2;
  const rainDb = Number.isFinite(s.rainDb) ? s.rainDb : 0;
  const rxDbm = Number.isFinite(s.rxDbm) ? s.rxDbm : -68.4;
  const marginDb = Number.isFinite(s.marginDb) ? s.marginDb : (Number.isFinite(s.margin) ? s.margin : 18.6);
  const capMbps = Number.isFinite(s.capMbps) ? s.capMbps : 142.0;
  const closed = s.closed !== undefined ? Boolean(s.closed) : marginDb >= 0;
  const ptr = getPointer(s);

  const freqLabel = freqMhz >= 1000 ? `${(freqMhz / 1000).toFixed(2)} GHz` : `${Math.round(freqMhz)} MHz`;

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const topY = drawHeaderBar(ctx, w, w < 540 ? "04 LINK" : "04 LINK · EARTH CURVATURE, 1ST FRESNEL ZONE & BUDGET", [
    { text: `${freqLabel} · ${distKm.toFixed(1)} km`, color: PAL.secondary },
    { text: clrOk ? "60% FRESNEL CLEAR" : "FRESNEL BREACH", color: clrOk ? PAL.ok : PAL.fault, border: clrOk ? PAL.rule : PAL.fault },
    { text: closed ? `CLOSED +${marginDb.toFixed(1)} dB` : `FAIL ${marginDb.toFixed(1)} dB`, color: closed ? PAL.ok : PAL.fault, border: closed ? PAL.ok : PAL.fault },
  ]);

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(150, h - bodyY - pad);
  const topH = Math.floor((bodyH - gap) * 0.58);
  const botY = bodyY + topH + gap;
  const botH = Math.max(72, bodyH - topH - gap);
  const compact = bodyW < 560;

  // --- Top 58%: Earth-Curvature & 1st Fresnel Zone Clearance Profile ---
  const fresPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    "EARTH CURVATURE & 1ST FRESNEL CLEARANCE PROFILE (DRAG PEAK)",
    `R1 ${fresR1.toFixed(1)}m · 60% ${fres60.toFixed(1)}m · k=${earthK.toFixed(2)}`,
    clrOk ? PAL.info : PAL.fault
  );

  const fresnelRect = {
    x: fresPlate.x + 36,
    y: fresPlate.innerY + 8,
    w: Math.max(60, fresPlate.w - 48),
    h: Math.max(44, fresPlate.innerH - 24),
  };

  drawGrid(ctx, fresnelRect, 8, 4);

  const txX = fresnelRect.x + 14;
  const rxX = fresnelRect.x + fresnelRect.w - 14;
  const spanW = rxX - txX;
  const losY = fresnelRect.y + fresnelRect.h * 0.34;
  const baseGroundY = fresnelRect.y + fresnelRect.h - 8;

  // Vertical meter scale calibrated so 1st Fresnel ellipsoid fills ~30% of height cleanly
  const r1Vis = Math.max(14, Math.min(fresnelRect.h * 0.27, fresnelRect.h * 0.32));
  const pxPerM = r1Vis / Math.max(1, fresR1);
  const bulgeM = (distKm * distKm) / (8 * 6.371 * earthK) * 1000;
  const bulgePx = clamp(bulgeM * pxPerM * 0.45, 6, fresnelRect.h * 0.22);

  const earthYAt = (u) => baseGroundY - 4 * u * (1 - u) * bulgePx;
  const fresCurve = s.fresCurve || s.fres;
  const r1At = (u) => {
    if (fresCurve && fresCurve.length >= 64) {
      const idx = clamp(Math.round(u * 63), 0, 63);
      return fresCurve[idx] * pxPerM;
    }
    return Math.sqrt(Math.max(0, 4 * u * (1 - u))) * r1Vis;
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(fresnelRect.x, fresnelRect.y, fresnelRect.w, fresnelRect.h);
  ctx.clip();

  // Curved Earth Horizon fill & ridge
  ctx.beginPath();
  ctx.moveTo(fresnelRect.x, fresnelRect.y + fresnelRect.h);
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    ctx.lineTo(txX + u * spanW, earthYAt(u));
  }
  ctx.lineTo(fresnelRect.x + fresnelRect.w, fresnelRect.y + fresnelRect.h);
  ctx.closePath();
  ctx.fillStyle = PAL.face;
  ctx.fill();
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    const x = txX + u * spanW;
    const y = earthYAt(u);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 1st Fresnel Ellipsoid (shaded #9ccbdb)
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const x = txX + u * spanW;
    const y = losY - r1At(u);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = 64; i >= 0; i--) {
    const u = i / 64;
    ctx.lineTo(txX + u * spanW, losY + r1At(u));
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(156,203,219,0.10)";
  ctx.fill();
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 60% Fresnel Clearance Inner Dashed Ellipsoid
  ctx.strokeStyle = clrOk ? PAL.ok : PAL.fault;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const x = txX + u * spanW;
    const y = losY - r1At(u) * 0.6;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = 64; i >= 0; i--) {
    const u = i / 64;
    ctx.lineTo(txX + u * spanW, losY + r1At(u) * 0.6);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Direct LOS centerline
  ctx.strokeStyle = "rgba(243,242,235,0.45)";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(txX, px(losY));
  ctx.lineTo(rxX, px(losY));
  ctx.stroke();
  ctx.setLineDash([]);

  // TX & RX Tower silhouettes
  for (const [txPos, lbl] of [[txX, "TX"], [rxX, "RX"]]) {
    const gY = earthYAt(txPos === txX ? 0 : 1);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px(txPos), losY);
    ctx.lineTo(px(txPos), gY);
    ctx.moveTo(txPos - 5, gY);
    ctx.lineTo(txPos + 5, gY);
    ctx.stroke();
    ctx.fillStyle = PAL.info;
    ctx.fillRect(Math.round(txPos) - 3, Math.round(losY) - 3, 6, 6);
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(lbl, txPos, losY - 6);
  }

  // Draggable Mountain / Terrain Obstruction Peak at Mid-Path
  const midX = txX + spanW * 0.5;
  const midEarthY = earthYAt(0.5);
  const f60BottomY = losY + r1Vis * 0.6;
  const usesPeakHeight = s.obsMode === "height" || (!clrOk && obsM > fres60 && s.obsMode !== "clearance");
  const rawPeakY = usesPeakHeight
    ? midEarthY - obsM * pxPerM
    : losY + obsM * pxPerM;
  const peakY = clamp(rawPeakY, fresnelRect.y + 10, midEarthY - 6);
  const breached = !clrOk || peakY < f60BottomY;
  const halfBase = clamp(spanW * 0.14, 24, 68);

  // Mountain polygon
  ctx.beginPath();
  ctx.moveTo(midX - halfBase, midEarthY + 4);
  ctx.lineTo(midX - halfBase * 0.35, peakY + (midEarthY - peakY) * 0.38);
  ctx.lineTo(midX, peakY);
  ctx.lineTo(midX + halfBase * 0.4, peakY + (midEarthY - peakY) * 0.44);
  ctx.lineTo(midX + halfBase, midEarthY + 4);
  ctx.closePath();
  ctx.fillStyle = breached ? "rgba(255,129,118,0.18)" : PAL.raised;
  ctx.fill();
  ctx.strokeStyle = breached ? PAL.fault : PAL.edge;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Highlight Fresnel 60% breach zone in #ff8176
  if (breached) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(midX - halfBase, fresnelRect.y, halfBase * 2, Math.max(0, f60BottomY - fresnelRect.y));
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(midX - halfBase, midEarthY + 4);
    ctx.lineTo(midX - halfBase * 0.35, peakY + (midEarthY - peakY) * 0.38);
    ctx.lineTo(midX, peakY);
    ctx.lineTo(midX + halfBase * 0.4, peakY + (midEarthY - peakY) * 0.44);
    ctx.lineTo(midX + halfBase, midEarthY + 4);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,129,118,0.34)";
    ctx.fill();
    ctx.strokeStyle = PAL.fault;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Crisp Orange Drag Handle on Obstruction Peak
  const obsHandle = { x: midX, y: peakY, r: 10 };
  const handleHot = Boolean(s.draggingObs) || (ptr && Math.hypot(ptr.x - midX, ptr.y - peakY) <= 14);
  ctx.fillStyle = handleHot ? PAL.focus : PAL.signal;
  ctx.fillRect(Math.round(midX) - 5, Math.round(peakY) - 5, 10, 10);
  ctx.strokeStyle = PAL.bed;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(midX) - 4.5, Math.round(peakY) - 4.5, 9, 9);

  drawTag(
    ctx,
    midX + 10,
    clamp(peakY - 8, fresnelRect.y + 4, fresnelRect.y + fresnelRect.h - 20),
    breached ? `BREACH ${obsM.toFixed(0)}m` : `OBS ${obsM.toFixed(0)}m`,
    breached ? PAL.fault : PAL.signal,
    PAL.bed,
    breached ? PAL.fault : PAL.signal,
    "left"
  );
  ctx.restore();

  // Axes & labels for Fresnel profile
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(fresnelRect.x + 0.5, fresnelRect.y + 0.5, fresnelRect.w - 1, fresnelRect.h - 1);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`+${fresR1.toFixed(0)}m`, fresnelRect.x - 4, losY - r1Vis);
  ctx.fillText("LOS", fresnelRect.x - 4, losY);
  ctx.fillText(`-${fresR1.toFixed(0)}m`, fresnelRect.x - 4, losY + r1Vis);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("0 km", txX, fresnelRect.y + fresnelRect.h + 4);
  ctx.fillText(`${(distKm * 0.5).toFixed(1)} km`, midX, fresnelRect.y + fresnelRect.h + 4);
  ctx.fillText(`${distKm.toFixed(1)} km`, rxX, fresnelRect.y + fresnelRect.h + 4);

  // --- Bottom 42% Left (58%): Two-Ray Ground Reflection vs FSPL Curve ---
  const leftW = compact ? bodyW : Math.floor((bodyW - gap) * 0.58);
  const rightW = compact ? 0 : bodyW - leftW - gap;

  const lossPlate = drawPlate(
    ctx,
    pad,
    botY,
    leftW,
    botH,
    "PATH LOSS · TWO-RAY vs FSPL",
    `FSPL ${fsplDb.toFixed(1)} · 2-RAY ${twoRayDb.toFixed(1)} dB`,
    PAL.info
  );
  const lossRect = {
    x: lossPlate.x + 36,
    y: lossPlate.innerY + 6,
    w: Math.max(40, lossPlate.w - 46),
    h: Math.max(24, lossPlate.innerH - 20),
  };
  drawGrid(ctx, lossRect, 6, 4);

  const fsplArr = s.fsplCurve || s.fspl;
  const twoArr = s.twoRayCurve || s.twoRay;
  const lossMin = 60;
  const lossMax = 180;
  const lossToY = (db) => lossRect.y + lossRect.h - clamp((db - lossMin) / (lossMax - lossMin), 0, 1) * lossRect.h;

  // FSPL dashed curve (#9da7aa)
  ctx.save();
  ctx.strokeStyle = PAL.muted;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const d = 0.2 + (i / 63) * Math.max(0.5, distKm * 1.25 - 0.2);
    const val = fsplArr && fsplArr.length > i ? fsplArr[i] : 32.45 + 20 * Math.log10(d) + 20 * Math.log10(freqMhz);
    const x = lossRect.x + (i / 63) * lossRect.w;
    const y = lossToY(val);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Two-Ray crisp curve (#9ccbdb)
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const d = 0.2 + (i / 63) * Math.max(0.5, distKm * 1.25 - 0.2);
    const fVal = 32.45 + 20 * Math.log10(d) + 20 * Math.log10(freqMhz);
    const val = twoArr && twoArr.length > i ? twoArr[i] : fVal + 3.5 * Math.sin(i * 0.45) + (d > distKm * 0.6 ? 6 * Math.log10(d / (distKm * 0.6)) : 0);
    const x = lossRect.x + (i / 63) * lossRect.w;
    const y = lossToY(val);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Current link distance orange vertical marker
  const markerU = fsplArr && fsplArr.length >= 64 ? 0.96 : 0.8;
  const distMarkerX = lossRect.x + markerU * lossRect.w;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px(distMarkerX), lossRect.y);
  ctx.lineTo(px(distMarkerX), lossRect.y + lossRect.h);
  ctx.stroke();
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(distMarkerX) - 2, Math.round(lossToY(twoRayDb)) - 2, 5, 5);
  ctx.restore();

  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(lossRect.x + 0.5, lossRect.y + 0.5, lossRect.w - 1, lossRect.h - 1);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("180", lossRect.x - 4, lossRect.y + 4);
  ctx.fillText("120", lossRect.x - 4, lossRect.y + lossRect.h * 0.5);
  ctx.fillText("60dB", lossRect.x - 4, lossRect.y + lossRect.h - 3);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = PAL.muted;
  ctx.fillText("-- FSPL", lossRect.x + 5, lossRect.y + 4);
  ctx.fillStyle = PAL.info;
  ctx.fillText("— TWO-RAY", lossRect.x + 52, lossRect.y + 4);
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.fillText(`${distKm.toFixed(1)} km`, lossRect.x + lossRect.w, lossRect.y + lossRect.h + 3);

  // --- Bottom 42% Right (42%): Multipath Fading Envelope & Link Margin Budget ---
  if (rightW > 80) {
    const budPlate = drawPlate(
      ctx,
      pad + leftW + gap,
      botY,
      rightW,
      botH,
      kFact < 0.1 ? "RAYLEIGH FADING & MARGIN" : `RICIAN K=${kFact.toFixed(1)} & MARGIN`,
      `RAIN ${rain.toFixed(0)} mm/h`,
      rain >= 40 ? PAL.warn : PAL.muted
    );

    const envRect = {
      x: budPlate.x + 8,
      y: budPlate.innerY + 5,
      w: budPlate.w - 16,
      h: Math.max(20, Math.floor((budPlate.innerH - 50) * 0.88)),
    };
    drawGrid(ctx, envRect, 6, 2);

    const envArr = s.envCurve || s.env;
    const envN = envArr && envArr.length > 0 ? Math.min(64, envArr.length) : 64;
    ctx.strokeStyle = kFact < 0.1 ? PAL.warn : PAL.info;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < envN; i++) {
      const v = envArr && envArr.length > i ? envArr[i] : 1 + 0.35 * Math.sin(i * 0.45);
      const x = envRect.x + (i / Math.max(1, envN - 1)) * envRect.w;
      const y = envRect.y + envRect.h - clamp(v / 2.4, 0, 1) * envRect.h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(envRect.x + 0.5, envRect.y + 0.5, envRect.w - 1, envRect.h - 1);

    // Link margin progress bar
    const mbY = envRect.y + envRect.h + 5;
    const mbH = 7;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(envRect.x, mbY, envRect.w, mbH);
    const mNorm = clamp((marginDb + 15) / 50, 0, 1);
    const zeroX = envRect.x + (15 / 50) * envRect.w;
    ctx.fillStyle = closed ? PAL.ok : PAL.fault;
    ctx.fillRect(envRect.x, mbY, Math.max(2, mNorm * envRect.w), mbH);
    ctx.strokeStyle = PAL.ink;
    ctx.beginPath();
    ctx.moveTo(px(zeroX), mbY - 1);
    ctx.lineTo(px(zeroX), mbY + mbH + 1);
    ctx.stroke();
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(envRect.x + 0.5, mbY + 0.5, envRect.w - 1, mbH - 1);

    // 4-cell Link Budget Telemetry strip
    const cY = mbY + mbH + 4;
    const cH = Math.max(26, budPlate.y + budPlate.h - cY - 4);
    const budget = [
      { k: "RX", v: `${rxDbm.toFixed(1)}dBm`, c: PAL.ink },
      { k: "RAIN", v: `${rainDb.toFixed(1)}dB`, c: rainDb > 4 ? PAL.warn : PAL.secondary },
      { k: "MARGIN", v: `${marginDb >= 0 ? "+" : ""}${marginDb.toFixed(1)}dB`, c: closed ? PAL.ok : PAL.fault },
      { k: "CAP", v: `${capMbps.toFixed(0)}Mbps`, c: PAL.info },
    ];
    const cw = envRect.w / budget.length;
    for (let i = 0; i < budget.length; i++) {
      const x0 = Math.round(envRect.x + i * cw);
      const w0 = Math.round(envRect.x + (i + 1) * cw) - x0;
      ctx.fillStyle = PAL.bed;
      ctx.fillRect(x0, cY, w0, cH);
      ctx.strokeStyle = PAL.rule;
      ctx.strokeRect(x0 + 0.5, cY + 0.5, w0 - 1, cH - 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `600 7.5px ${FONT_COND}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(budget[i].k, x0 + 4, cY + 3);
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = budget[i].c;
      ctx.fillText(budget[i].v, x0 + 4, cY + 13);
    }
  }

  return { fresnelRect, obsHandle, lossRect };
}
