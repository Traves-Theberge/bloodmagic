// SPDX-License-Identifier: MIT
// PostIndustrial Cinema DI & NLE Scopes — 60 FPS DaVinci Mastering Suite Renderer

import { PAL, drawRgbParade, drawVectorscope } from "../vision/davinci_scopes.js";
import { computeDaVinciScopes } from "../vision/vision_io.js";

export { PAL, computeDaVinciScopes, drawRgbParade, drawVectorscope };

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';
const FONT_UI = 'Inter, system-ui, sans-serif';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;

export const CINEMA_LUTS = [
  { id: "rec709", name: "Rec.709 Neutral", short: "REC.709", contrast: 1.04, sat: 1.02, warm: 0.0, shadowTint: [0, 0, 0], hiTint: [0, 0, 0], mono: false },
  { id: "kodak2383", name: "Kodak 2383 Print", short: "2383 D65", contrast: 1.18, sat: 1.08, warm: 0.04, shadowTint: [-0.03, 0.01, 0.04], hiTint: [0.05, 0.02, -0.03], mono: false },
  { id: "fuji3513", name: "Fuji 3513DI", short: "3513 DI", contrast: 1.14, sat: 0.96, warm: -0.01, shadowTint: [-0.02, 0.03, 0.02], hiTint: [0.02, 0.01, -0.02], mono: false },
  { id: "bleach", name: "Bleach Bypass", short: "BLEACH", contrast: 1.32, sat: 0.52, warm: -0.02, shadowTint: [-0.02, -0.01, 0.02], hiTint: [0.03, 0.02, 0.0], mono: false },
  { id: "teal_orange", name: "Teal & Orange DI", short: "TEAL/ORG", contrast: 1.16, sat: 1.14, warm: 0.05, shadowTint: [-0.06, 0.02, 0.07], hiTint: [0.07, 0.01, -0.05], mono: false },
  { id: "noir", name: "Double-X Noir B&W", short: "5222 B&W", contrast: 1.28, sat: 0.0, warm: 0.0, shadowTint: [0, 0, 0], hiTint: [0.01, 0.01, 0.0], mono: true },
];

export const ASPECT_GUIDES = [
  { id: "16:9", name: "16:9 Broadcast", ratio: 16 / 9 },
  { id: "2.39:1", name: "2.39:1 Scope", ratio: 2.39 },
  { id: "1.85:1", name: "1.85:1 Flat", ratio: 1.85 },
  { id: "safe", name: "Safe + Center", ratio: 16 / 9 },
];

// Reusable per-context offscreen canvas cache (zero per-frame allocations)
const CANVAS_CACHE = new WeakMap();
function getCache(ctx) {
  let c = CANVAS_CACHE.get(ctx);
  if (!c) {
    c = {};
    CANVAS_CACHE.set(ctx, c);
  }
  return c;
}

function getScratch(cache, key, w, h) {
  if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
  let entry = cache[key];
  if (!entry) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c2d = canvas.getContext("2d");
    const img = c2d && typeof c2d.createImageData === "function" ? c2d.createImageData(w, h) : null;
    entry = { canvas, ctx: c2d, img, w, h };
    cache[key] = entry;
  } else if (entry.w !== w || entry.h !== h) {
    entry.canvas.width = w;
    entry.canvas.height = h;
    entry.w = w;
    entry.h = h;
    entry.img = entry.ctx && typeof entry.ctx.createImageData === "function" ? entry.ctx.createImageData(w, h) : null;
  }
  return entry;
}

function drawPlate(ctx, x, y, w, h, title, rightText, rightColor = PAL.muted) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(12, Math.round(w));
  const rh = Math.max(12, Math.round(h));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = PAL.rule;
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
    if (title) {
      ctx.font = `600 9.5px ${FONT_COND}`;
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(title, rx + 7, ry + th * 0.5 + 1);
    }
    if (rightText && rw >= 150) {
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
  const bw = tw + 10;
  const bh = 16;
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

function blitRgba(ctx, cache, key, rgba, srcW, srcH, dstRect, smooth = true) {
  const entry = getScratch(cache, key, srcW, srcH);
  if (entry && entry.ctx && entry.img && typeof ctx.drawImage === "function") {
    const data = entry.img.data;
    const len = Math.min(data.length, rgba.length);
    data.set(rgba.subarray ? rgba.subarray(0, len) : rgba.slice(0, len));
    entry.ctx.putImageData(entry.img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = smooth;
    ctx.drawImage(entry.canvas, dstRect.x, dstRect.y, dstRect.w, dstRect.h);
    ctx.restore();
    return;
  }
  const stepX = Math.max(1, Math.ceil(srcW / 32));
  const stepY = Math.max(1, Math.ceil(srcH / 18));
  const cw = (dstRect.w / srcW) * stepX;
  const ch = (dstRect.h / srcH) * stepY;
  for (let y = 0; y < srcH; y += stepY) {
    for (let x = 0; x < srcW; x += stepX) {
      const o = (y * srcW + x) * 4;
      ctx.fillStyle = `rgb(${rgba[o]},${rgba[o + 1]},${rgba[o + 2]})`;
      ctx.fillRect(dstRect.x + (x / srcW) * dstRect.w, dstRect.y + (y / srcH) * dstRect.h, Math.ceil(cw), Math.ceil(ch));
    }
  }
}

// ============================================================================
// 1. REAL-TIME PROCEDURAL CINEMA REFERENCE PLATE (160x90, 60 FPS)
// ============================================================================
const CHIPS = [
  [0.74, 0.22, 0.20], // R
  [0.78, 0.56, 0.42], // Skin I-line
  [0.86, 0.72, 0.22], // Yl
  [0.24, 0.64, 0.34], // G
  [0.20, 0.66, 0.74], // Cy
  [0.24, 0.38, 0.78], // B
  [0.68, 0.26, 0.64], // Mg
  [0.92, 0.91, 0.88], // D65 White
];

export function generateCinemaPlate(outRgba, w, h, opts = {}) {
  const t = Number.isFinite(opts.time) ? opts.time : 0;
  const playhead = Number.isFinite(opts.playhead) ? opts.playhead : 0;
  const mode = opts.mode | 0;
  const preset = opts.preset | 0;
  const shakeX = Number.isFinite(opts.shakeX) ? opts.shakeX * 0.004 : 0;
  const shakeY = Number.isFinite(opts.shakeY) ? opts.shakeY * 0.004 : 0;
  const phase = playhead * 0.015 + t * 0.55;

  // Cinematic tungsten key light + cyan industrial rim light sweeping gently
  const sunX = 0.28 + Math.sin(phase * 0.6 + preset * 1.1) * 0.16 + shakeX;
  const sunY = 0.34 + Math.cos(phase * 0.42 + preset * 0.7) * 0.08 + shakeY;
  const rimX = 0.78 + Math.cos(phase * 0.5) * 0.09 + shakeX;
  const rimY = 0.42 + Math.sin(phase * 0.38) * 0.07 + shakeY;

  const invW = 1 / Math.max(1, w - 1);
  const invH = 1 / Math.max(1, h - 1);
  const horizon = 0.62 + shakeY * 0.5;

  for (let y = 0; y < h; y++) {
    const v = y * invH;
    const rowOff = y * w * 4;
    const isChipRow = v >= 0.84 && v <= 0.94;
    const isStepRow = v >= 0.77 && v <= 0.82;

    for (let x = 0; x < w; x++) {
      const u = x * invW;
      let r, g, b;

      if (isChipRow && u >= 0.08 && u <= 0.92) {
        // Calibrated bottom reference color checker strip for Vectorscope & Parade alignment
        const idx = clamp(Math.floor(((u - 0.08) / 0.84) * CHIPS.length), 0, CHIPS.length - 1);
        const c = CHIPS[idx];
        r = c[0];
        g = c[1];
        b = c[2];
      } else if (isStepRow && u >= 0.08 && u <= 0.92) {
        // 11-step broadcast grayscale wedge (0 to 100 IRE)
        const step = Math.floor(((u - 0.08) / 0.84) * 11) / 10;
        r = step;
        g = step;
        b = step;
      } else {
        // Anamorphic cinema scene: dusk sky, warm key bokeh, cyan rim, industrial silhouette
        const dxS = (u - sunX) * 1.77;
        const dyS = v - sunY;
        const dSun = Math.sqrt(dxS * dxS + dyS * dyS);
        const sunGlow = Math.exp(-dSun * 3.1);
        const sunCore = Math.exp(-dSun * 11.5);
        // Subtle horizontal anamorphic streak
        const streak = Math.exp(-Math.abs(dyS) * 28.0) * Math.exp(-Math.abs(dxS) * 1.45) * 0.28;

        const dxR = (u - rimX) * 1.77;
        const dyR = v - rimY;
        const dRim = Math.sqrt(dxR * dxR + dyR * dyR);
        const rimGlow = Math.exp(-dRim * 3.4);

        // Mode-specific cinema subject tint
        const skyT = clamp(v / horizon, 0, 1);
        r = 0.06 + 0.14 * skyT + sunGlow * 0.68 + sunCore * 0.42 + streak * 0.92 + rimGlow * 0.10;
        g = 0.09 + 0.13 * skyT + sunGlow * 0.40 + sunCore * 0.36 + streak * 0.56 + rimGlow * 0.32;
        b = 0.14 + 0.15 * (1 - skyT * 0.5) + sunGlow * 0.16 + sunCore * 0.24 + streak * 0.32 + rimGlow * 0.48;

        // Warm skin-tone hero subject sphere / cinema bust silhouette at center-left
        const sx = (u - (0.46 + shakeX)) * 1.77;
        const sy = v - (0.45 + shakeY);
        const sr = Math.sqrt(sx * sx + sy * sy);
        if (sr < 0.20) {
          const nz = Math.sqrt(Math.max(0.001, 0.04 - sr * sr)) / 0.20;
          const ndl = clamp((sx * (sunX - 0.46) * 3.2 + sy * (sunY - 0.45) * 3.2 + nz * 0.72), 0.08, 1.0);
          const rimSpec = Math.pow(clamp(1 - nz, 0, 1), 2.4) * clamp((sx * 2.5 + 0.6), 0, 1);
          // Calibrated warm skin-tone / portrait bronze reflectance
          r = 0.10 + 0.74 * ndl + rimSpec * 0.18 + sunCore * 0.12;
          g = 0.07 + 0.52 * ndl + rimSpec * 0.34 + sunCore * 0.08;
          b = 0.06 + 0.39 * ndl + rimSpec * 0.46 + sunCore * 0.05;
        }

        // Ground plane reflection with gentle motion sweep
        if (v > horizon) {
          const gv = (v - horizon) / Math.max(0.01, 1 - horizon);
          const wave = Math.sin(u * 26 + phase * 1.8 + gv * 12) * 0.03;
          const refl = Math.exp(-Math.abs(u - sunX) * (4.5 - gv * 2.0)) * (0.45 - gv * 0.28);
          const cyanRefl = Math.exp(-Math.abs(u - rimX) * 5.0) * (0.28 - gv * 0.16);
          r = r * 0.24 + 0.04 + refl * 0.85 + cyanRefl * 0.12 + wave;
          g = g * 0.25 + 0.05 + refl * 0.52 + cyanRefl * 0.42 + wave;
          b = b * 0.28 + 0.07 + refl * 0.24 + cyanRefl * 0.58 + wave;
        }

        // Mode 1 subtle geometric motion framing grid in scene background
        if (mode === 1) {
          const gx = Math.abs(((u * 12 + phase * 0.4) % 1) - 0.5);
          const gy = Math.abs(((v * 7) % 1) - 0.5);
          if (gx < 0.018 || gy < 0.02) {
            r += 0.04; g += 0.06; b += 0.08;
          }
        }
      }

      const o = rowOff + (x << 2);
      outRgba[o] = clamp(Math.round(r * 255), 0, 255);
      outRgba[o + 1] = clamp(Math.round(g * 255), 0, 255);
      outRgba[o + 2] = clamp(Math.round(b * 255), 0, 255);
      outRgba[o + 3] = 255;
    }
  }
  return outRgba;
}

// ============================================================================
// 2. 60 FPS DI GRADING PIPELINE (LIFT / GAMMA / GAIN + LUT + FILM GRAIN)
// ============================================================================
export function applyDiGrade(srcRgba, dstRgba, w, h, grade = {}) {
  const n = w * h;
  const lut = CINEMA_LUTS[clamp((grade.lutIndex ?? 1) | 0, 0, CINEMA_LUTS.length - 1)] || CINEMA_LUTS[0];
  const lift = grade.lift || { x: 0, y: 0, luma: 0 };
  const gamma = grade.gamma || { x: 0, y: 0, luma: 0 };
  const gain = grade.gain || { x: 0, y: 0, luma: 0 };
  const sat = clamp(Number.isFinite(grade.saturation) ? grade.saturation : 1.0, 0, 2.0) * lut.sat;
  const contrast = clamp(Number.isFinite(grade.contrast) ? grade.contrast : 1.0, 0.5, 1.8) * lut.contrast;
  const grainAmt = clamp(Number.isFinite(grade.grain) ? grade.grain : 0.14, 0, 1.0);
  const halation = clamp(Number.isFinite(grade.halation) ? grade.halation : 0.18, 0, 1.0);
  const seedBase = ((grade.frame | 0) * 1664525 + 1013904223) >>> 0;

  // Map 2D wheel vector (x, y) in [-1, 1] -> subtle RGB chromatic offset
  // +x = Cyan/Blue vs -x = Red/Orange, -y = Red/Amber vs +y = Teal/Green (DaVinci hue wheel orientation)
  const wheelToRgb = (wh, strength) => {
    const wx = clamp(wh.x || 0, -1, 1) * strength;
    const wy = clamp(wh.y || 0, -1, 1) * strength;
    const wl = clamp(wh.luma || 0, -0.5, 0.5);
    return [
      wl + wx * 0.9 - wy * 0.55,
      wl - wx * 0.45 - wy * 0.55,
      wl - wx * 0.45 + wy * 1.0,
    ];
  };

  const [lr, lg, lb] = wheelToRgb(lift, 0.22);
  const [mr, mg, mb] = wheelToRgb(gamma, 0.34);
  const [gr, gg, gb] = wheelToRgb(gain, 0.42);

  const gPowR = Math.pow(2, -mr);
  const gPowG = Math.pow(2, -mg);
  const gPowB = Math.pow(2, -mb);
  const gainR = Math.max(0.25, 1.0 + gr + lut.warm);
  const gainG = Math.max(0.25, 1.0 + gg);
  const gainB = Math.max(0.25, 1.0 + gb - lut.warm * 0.7);
  const inv255 = 1 / 255;

  let rng = seedBase ^ 0x9e3779b9;
  for (let i = 0; i < n; i++) {
    const o = i << 2;
    let r = srcRgba[o] * inv255;
    let g = srcRgba[o + 1] * inv255;
    let b = srcRgba[o + 2] * inv255;

    // 1. Lift (shadows) + LUT shadow tint
    r = r + (lr + lut.shadowTint[0]) * (1 - r);
    g = g + (lg + lut.shadowTint[1]) * (1 - g);
    b = b + (lb + lut.shadowTint[2]) * (1 - b);

    // 2. Gain (highlights) + LUT highlight tint
    r = clamp(r * gainR + lut.hiTint[0] * r * r, 0, 1.5);
    g = clamp(g * gainG + lut.hiTint[1] * g * g, 0, 1.5);
    b = clamp(b * gainB + lut.hiTint[2] * b * b, 0, 1.5);

    // 3. Gamma (midtones)
    r = r > 0 ? Math.pow(clamp(r, 0, 1), gPowR) : 0;
    g = g > 0 ? Math.pow(clamp(g, 0, 1), gPowG) : 0;
    b = b > 0 ? Math.pow(clamp(b, 0, 1), gPowB) : 0;

    // 4. Filmic pivot contrast around 0.42 mid-grey
    r = clamp((r - 0.42) * contrast + 0.42, 0, 1);
    g = clamp((g - 0.42) * contrast + 0.42, 0, 1);
    b = clamp((b - 0.42) * contrast + 0.42, 0, 1);

    // 5. Saturation / Monochrome print
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lut.mono) {
      r = y; g = y; b = y;
    } else {
      r = clamp(y + (r - y) * sat, 0, 1);
      g = clamp(y + (g - y) * sat, 0, 1);
      b = clamp(y + (b - y) * sat, 0, 1);
    }

    // 6. Subtle red-orange 35mm film halation bloom on bright highlights
    if (halation > 0.01 && y > 0.72) {
      const hBoost = (y - 0.72) * halation * 0.55;
      r = clamp(r + hBoost, 0, 1);
      g = clamp(g + hBoost * 0.32, 0, 1);
    }

    // 7. Deterministic fine 35mm organic grain (peaks in midtones, quiet in deep black)
    if (grainAmt > 0.005) {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const nVal = ((rng >>> 16) / 65535 - 0.5) * grainAmt * 0.14 * (0.35 + 1.15 * y * (1 - y * 0.6));
      r = clamp(r + nVal, 0, 1);
      g = clamp(g + nVal * 0.94, 0, 1);
      b = clamp(b + nVal * 1.06, 0, 1);
    }

    dstRgba[o] = (r * 255 + 0.5) | 0;
    dstRgba[o + 1] = (g * 255 + 0.5) | 0;
    dstRgba[o + 2] = (b * 255 + 0.5) | 0;
    dstRgba[o + 3] = srcRgba[o + 3];
  }
  return dstRgba;
}

// ============================================================================
// 3. AUTHENTIC BROADCAST LUMA WAVEFORM (0–100 IRE, PHOSPHOR TRACE)
// ============================================================================
export function drawLumaWaveform(ctx, rect, scopeData) {
  const rx = Math.round(rect.x);
  const ry = Math.round(rect.y);
  const rw = Math.max(80, Math.round(rect.w));
  const rh = Math.max(60, Math.round(rect.h));

  const sd = scopeData;
  const cols = (sd && sd.cols) || 96;
  const bins = (sd && sd.bins) || 64;
  const meanIre = sd ? (sd.meanLuma <= 1.001 ? sd.meanLuma * 100 : sd.meanLuma) : 42;
  const clipPct = sd && Number.isFinite(sd.clipPct) ? sd.clipPct : 0;

  const plate = drawPlate(
    ctx,
    rx,
    ry,
    rw,
    rh,
    rw < 220 ? "LUMA WAVEFORM" : "LUMA WAVEFORM (Y') · 0–100 IRE",
    `${meanIre.toFixed(0)} IRE · ${clipPct.toFixed(1)}% CLIP`,
    clipPct > 2.5 ? PAL.fault : PAL.info
  );

  const axisL = rw < 200 ? 22 : 26;
  const padR = 8;
  const padT = 8;
  const padB = 8;
  const gx = plate.x + axisL;
  const gy = plate.innerY + padT;
  const gw = Math.max(40, plate.w - axisL - padR);
  const gh = Math.max(28, plate.innerH - padT - padB);

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(gx, gy, gw, gh);

  if (sd && sd.lumaWave) {
    const wave = sd.lumaWave;
    let wMax = 1;
    for (let i = 0; i < wave.length; i++) if (wave[i] > wMax) wMax = wave[i];
    const normDenom = Math.max(2.5, wMax * 0.55);

    const colMean = new Float32Array(cols);
    const colHas = new Uint8Array(cols);
    const cache = getCache(ctx);
    const scratch = getScratch(cache, "luma_wave", cols, bins);

    if (scratch && scratch.ctx && scratch.img && typeof ctx.drawImage === "function") {
      const data = scratch.img.data;
      for (let bin = 0; bin < bins; bin++) {
        const yRow = bins - 1 - bin;
        const dstRow = yRow * cols * 4;
        const bPrev = bin > 0 ? bin - 1 : bin;
        const bNext = bin + 1 < bins ? bin + 1 : bin;
        for (let col = 0; col < cols; col++) {
          const c0 = wave[bin * cols + col];
          const blur = c0 * 0.62 + (wave[bNext * cols + col] + wave[bPrev * cols + col]) * 0.24;
          const o = dstRow + (col << 2);
          if (blur < 0.08) {
            data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 0;
          } else {
            const norm = clamp(blur / normDenom, 0, 1);
            const hot = norm > 0.58 ? (norm - 0.58) * 1.4 : 0;
            const clip = bin >= bins - 2;
            // Calibrated cool-ice phosphor with warm-orange clipping warning at 100 IRE
            data[o] = clamp(Math.round((clip ? 255 : 156) * (0.4 + 0.6 * Math.pow(norm, 0.45)) + 95 * hot), 0, 255);
            data[o + 1] = clamp(Math.round((clip ? 129 : 212) * (0.4 + 0.6 * Math.pow(norm, 0.45)) + 45 * hot), 0, 255);
            data[o + 2] = clamp(Math.round((clip ? 118 : 226) * (0.4 + 0.6 * Math.pow(norm, 0.45)) + 30 * hot), 0, 255);
            data[o + 3] = clamp(Math.round((0.30 + 0.70 * Math.pow(norm, 0.5)) * 255), 0, 255);
          }
        }
      }
      scratch.ctx.putImageData(scratch.img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(scratch.canvas, gx, gy, gw, gh);
      ctx.restore();
    }

    for (let col = 0; col < cols; col++) {
      let s = 0, c = 0;
      for (let bin = 0; bin < bins; bin++) {
        const cnt = wave[bin * cols + col];
        if (cnt > 0) { s += cnt * bin; c += cnt; }
      }
      if (c > 0) { colHas[col] = 1; colMean[col] = (s / c) / (bins - 1); }
    }

    // Luminous mean waveform filament
    const colStep = gw / cols;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx + 1, gy + 1, gw - 2, gh - 2);
    ctx.clip();
    ctx.beginPath();
    let started = false;
    for (let col = 0; col < cols; col++) {
      if (!colHas[col]) continue;
      const l = col > 0 && colHas[col - 1] ? colMean[col - 1] : colMean[col];
      const r = col + 1 < cols && colHas[col + 1] ? colMean[col + 1] : colMean[col];
      const sm = l * 0.25 + colMean[col] * 0.5 + r * 0.25;
      const x = gx + (col + 0.5) * colStep;
      const y = gy + gh * (1 - sm);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(156,203,219,0.28)";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(243,242,235,0.78)";
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.restore();
  }

  // IRE graticules (0, 25, 50, 70 skin ref, 100 legal ceiling)
  ctx.save();
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ire of [0, 25, 50, 70, 100]) {
    const py = gy + gh - (ire / 100) * gh;
    ctx.strokeStyle = ire === 100 ? "rgba(255,129,118,0.52)" : ire === 70 ? "rgba(246,203,115,0.34)" : "rgba(157,167,170,0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash(ire === 0 || ire === 100 ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(gx, px(py));
    ctx.lineTo(gx + gw, px(py));
    ctx.stroke();
    ctx.fillStyle = ire === 100 ? PAL.fault : ire === 70 ? PAL.warn : PAL.muted;
    ctx.fillText(String(ire), gx - 4, py);
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
  ctx.restore();
}

// ============================================================================
// 4. DAVINCI OPTICAL SCOPES RACK (PARADE + LUMA WAVEFORM + VECTORSCOPE)
// ============================================================================
export function drawScopesRack(ctx, w, h, scopeData, layout = "triple") {
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);
  const gap = 6;
  const pad = 4;
  const iw = Math.max(100, w - pad * 2);
  const ih = Math.max(100, h - pad * 2);

  if (layout === "parade") {
    drawRgbParade(ctx, { x: pad, y: pad, w: iw, h: ih }, scopeData);
    return;
  }
  if (layout === "waveform") {
    drawLumaWaveform(ctx, { x: pad, y: pad, w: iw, h: ih }, scopeData);
    return;
  }
  if (layout === "vector") {
    drawVectorscope(ctx, { x: pad, y: pad, w: iw, h: ih }, scopeData);
    return;
  }

  // Default "triple": Wide RGB Parade on top (52%), Luma Waveform bottom-left + Broadcast Vectorscope bottom-right (48%)
  const topH = Math.max(84, Math.floor((ih - gap) * 0.51));
  const botY = pad + topH + gap;
  const botH = Math.max(84, ih - topH - gap);

  drawRgbParade(ctx, { x: pad, y: pad, w: iw, h: topH }, scopeData);

  const vecW = iw >= 580
    ? Math.min(Math.floor(iw * 0.46), 280)
    : Math.min(182, Math.max(124, Math.floor(iw * 0.42)));
  const waveW = Math.max(96, iw - vecW - gap);
  drawLumaWaveform(ctx, { x: pad, y: botY, w: waveW, h: botH }, scopeData);
  drawVectorscope(ctx, { x: pad + waveW + gap, y: botY, w: iw - waveW - gap, h: botH }, scopeData);
}

// ============================================================================
// 5. WIDE 16:9 REFERENCE CINEMA MONITOR (SMPTE HUD, SAFE GUIDES, A/B WIPE)
// ============================================================================
export function drawCinemaMonitor(ctx, w, h, opts = {}) {
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark-room surround cross-hatch
  ctx.strokeStyle = "rgba(48,53,57,0.22)";
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 32) {
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke();
  }
  for (let y = 24; y < h; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
  }

  // Fit 16:9 reference cinema frame inside surround with breathing room
  const padX = 12;
  const padY = 8;
  const availW = Math.max(160, w - padX * 2);
  const availH = Math.max(90, h - padY * 2);
  let fw = availW;
  let fh = fw * (9 / 16);
  if (fh > availH) {
    fh = availH;
    fw = fh * (16 / 9);
  }
  const rect = {
    x: Math.round((w - fw) * 0.5),
    y: Math.round((h - fh) * 0.5),
    w: Math.round(fw),
    h: Math.round(fh),
  };

  // Frame bezel
  ctx.fillStyle = "#000000";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const cache = getCache(ctx);
  const rawRgba = opts.rawRgba;
  const gradedRgba = opts.gradedRgba;
  const srcW = opts.srcW || 160;
  const srcH = opts.srcH || 90;
  const smooth = opts.mode !== 2; // Crisp nearest-neighbor for WASM 160x100 SDF framebuffer in mode 2
  const wipeEnabled = Boolean(opts.wipeEnabled);
  const wipeX = clamp(Number.isFinite(opts.wipeX) ? opts.wipeX : 0.5, 0.05, 0.95);
  const wipePx = Math.round(rect.x + rect.w * wipeX);

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  if (wipeEnabled && rawRgba && gradedRgba) {
    // Left half: UNGRADED RAW / LOG (or Raw WASM RGBA8)
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, wipePx - rect.x, rect.h);
    ctx.clip();
    blitRgba(ctx, cache, "mon_raw", rawRgba, srcW, srcH, rect, smooth);
    ctx.restore();

    // Right half: DI GRADED + LUT + FILM GRAIN
    ctx.save();
    ctx.beginPath();
    ctx.rect(wipePx, rect.y, rect.x + rect.w - wipePx, rect.h);
    ctx.clip();
    blitRgba(ctx, cache, "mon_graded", gradedRgba, srcW, srcH, rect, smooth);
    ctx.restore();
  } else if (gradedRgba) {
    blitRgba(ctx, cache, "mon_graded", gradedRgba, srcW, srcH, rect, smooth);
  }

  // Mode-specific live cinema viewport overlays
  const mode = opts.mode | 0;
  if (mode === 0 && opts.timeline) {
    const tl = opts.timeline;
    if (tl.cycleGuarded) {
      ctx.fillStyle = "rgba(38,14,14,0.86)";
      ctx.fillRect(rect.x + 12, rect.y + rect.h * 0.42, rect.w - 24, 34);
      ctx.strokeStyle = PAL.fault;
      ctx.strokeRect(rect.x + 12.5, rect.y + rect.h * 0.42 + 0.5, rect.w - 25, 33);
      ctx.font = `600 11px ${FONT_MONO}`;
      ctx.fillStyle = PAL.fault;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CYCLIC_PRECOMP_GUARD TRIPPED · root -> pc_a -> pc_b -> pc_a", rect.x + rect.w * 0.5, rect.y + rect.h * 0.42 + 17);
    }
  } else if (mode === 1 && opts.springs) {
    const sp = opts.springs;
    // Live spring-choreographed Catmull-Rom 2D path + kinetic title slate in viewport
    ctx.save();
    const ox = rect.x + rect.w * 0.08 + sp.shakeDx * 0.55;
    const oy = rect.y + rect.h * 0.14 + sp.shakeDy * 0.55;
    const pw = rect.w * 0.84;
    const ph = rect.h * 0.62;
    ctx.strokeStyle = "rgba(156,203,219,0.75)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < sp.pathX.length; i++) {
      const px0 = ox + sp.pathX[i] * pw;
      const py0 = oy + sp.pathY[i] * ph;
      if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
    }
    ctx.stroke();

    const idx = clamp(Math.floor((sp.scrubT / 2.0) * (sp.pathX.length - 1)), 0, sp.pathX.length - 1);
    const hx = ox + sp.pathX[idx] * pw;
    const hy = oy + sp.pathY[idx] * ph;
    // Spring-driven kinetic slate card
    const cardW = Math.min(180, rect.w * 0.3);
    const cardH = 38;
    const cardX = clamp(hx - cardW * 0.5, rect.x + 14, rect.x + rect.w - cardW - 14);
    const cardY = clamp(hy - cardH * 0.5, rect.y + 30, rect.y + rect.h - cardH - 36);
    ctx.fillStyle = "rgba(14,16,18,0.88)";
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);
    ctx.fillStyle = PAL.signal;
    ctx.fillRect(cardX, cardY, 3, cardH);
    ctx.font = `600 10.5px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`SPRING ${sp.regimeName.toUpperCase()}`, cardX + 9, cardY + 6);
    ctx.font = `400 9px ${FONT_MONO}`;
    ctx.fillStyle = PAL.info;
    ctx.fillText(`ζ=${sp.zeta}  pos=${sp.curPos}  θ=${sp.pathAngleDeg}°`, cardX + 9, cardY + 21);
    ctx.restore();
  } else if (mode === 3 && opts.captions) {
    // Authentic 1920x1080 broadcast karaoke caption boxes composited directly over cinema frame!
    const cp = opts.captions;
    ctx.save();
    ctx.strokeStyle = "rgba(157,167,170,0.40)";
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(rect.x + rect.w * 0.1 + 0.5, rect.y + rect.h * 0.05 + 0.5, rect.w * 0.8 - 1, rect.h * 0.9 - 1);
    ctx.setLineDash([]);

    cp.boxes.forEach((bx) => {
      const rx = rect.x + (bx.x / 1920) * rect.w;
      const ry = rect.y + (bx.y / 1080) * rect.h;
      const rw = (bx.w / 1920) * rect.w;
      const rh = Math.max(30, (bx.h / 1080) * rect.h);
      ctx.fillStyle = bx.cpsWarning ? "rgba(42,16,16,0.92)" : "rgba(5,6,7,0.88)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = bx.cpsWarning ? PAL.fault : PAL.ok;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

      const cueWords = cp.words.filter((wd) => wd.cueIdx === bx.cueIndex);
      const fontSize = Math.max(9.5, Math.min(12, Math.round(rect.w / 58)));
      ctx.font = `600 ${fontSize}px ${FONT_UI}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const maxW = Math.max(40, rw - 16);
      const lines = [[]];
      let lineW = 0;
      for (const wd of cueWords) {
        const tw = ctx.measureText(wd.text + " ").width;
        if (lineW > 0 && lineW + tw > maxW && lines.length < 2) {
          lines.push([]);
          lineW = 0;
        }
        lines[lines.length - 1].push({ wd, tw });
        lineW += tw;
      }
      const lineStep = Math.min(fontSize + 4, (rh - 6) / lines.length);
      const startY = ry + rh * 0.5 - ((lines.length - 1) * lineStep) * 0.5;
      lines.forEach((row, li) => {
        const y = startY + li * lineStep;
        let curX = rx + 8;
        for (const { wd, tw } of row) {
          if (curX + tw > rx + rw - 4 && curX > rx + 8) break;
          if (wd.active) {
            ctx.fillStyle = "rgba(255,113,61,0.26)";
            ctx.fillRect(curX - 2, y - fontSize * 0.62, tw, fontSize * 1.24);
            ctx.fillStyle = PAL.signal;
          } else {
            ctx.fillStyle = wd.progress >= 1 ? PAL.ink : PAL.muted;
          }
          ctx.fillText(wd.text + " ", curX, y);
          curX += tw;
        }
      });

      drawTag(
        ctx,
        Math.min(rect.x + rect.w - 6, rx + rw + 4),
        ry + 4,
        `${bx.cps} CPS`,
        bx.cpsWarning ? PAL.fault : PAL.ok,
        PAL.bed,
        bx.cpsWarning ? PAL.fault : PAL.rule,
        rx + rw + 62 > rect.x + rect.w ? "right" : "left"
      );
    });
    ctx.restore();
  }

  // Aspect Ratio & Safe-Area Guides
  const guidesOn = Boolean(opts.guidesEnabled);
  const aspectId = opts.aspectId || "16:9";
  if (aspectId === "2.39:1" || aspectId === "1.85:1") {
    const targetRatio = aspectId === "2.39:1" ? 2.39 : 1.85;
    const innerH = rect.w / targetRatio;
    const barH = Math.max(0, Math.round((rect.h - innerH) * 0.5));
    if (barH > 1) {
      ctx.fillStyle = "rgba(3,5,7,0.82)";
      ctx.fillRect(rect.x, rect.y, rect.w, barH);
      ctx.fillRect(rect.x, rect.y + rect.h - barH, rect.w, barH);
      ctx.strokeStyle = "rgba(157,167,170,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rect.x, rect.y + barH + 0.5);
      ctx.lineTo(rect.x + rect.w, rect.y + barH + 0.5);
      ctx.moveTo(rect.x, rect.y + rect.h - barH - 0.5);
      ctx.lineTo(rect.x + rect.w, rect.y + rect.h - barH - 0.5);
      ctx.stroke();
    }
  }

  if (guidesOn) {
    ctx.save();
    // Action Safe 90%
    ctx.strokeStyle = "rgba(156,203,219,0.28)";
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(rect.x + rect.w * 0.05 + 0.5, rect.y + rect.h * 0.05 + 0.5, rect.w * 0.9 - 1, rect.h * 0.9 - 1);
    // Title Safe 80%
    ctx.strokeStyle = "rgba(246,203,115,0.28)";
    ctx.setLineDash([2, 3]);
    ctx.strokeRect(rect.x + rect.w * 0.1 + 0.5, rect.y + rect.h * 0.1 + 0.5, rect.w * 0.8 - 1, rect.h * 0.8 - 1);
    ctx.setLineDash([]);
    // Center optical cross
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;
    ctx.strokeStyle = "rgba(243,242,235,0.34)";
    ctx.beginPath();
    ctx.moveTo(cx - 10, px(cy)); ctx.lineTo(cx + 10, px(cy));
    ctx.moveTo(px(cx), cy - 10); ctx.lineTo(px(cx), cy + 10);
    ctx.stroke();
    ctx.restore();
  }

  // Split Before / After Wipe Divider
  if (wipeEnabled) {
    ctx.save();
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wipePx + 0.5, rect.y);
    ctx.lineTo(wipePx + 0.5, rect.y + rect.h);
    ctx.stroke();

    const gy = Math.round(rect.y + rect.h * 0.5 - 15);
    ctx.fillStyle = PAL.face;
    ctx.fillRect(wipePx - 5, gy, 11, 30);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1;
    ctx.strokeRect(wipePx - 4.5, gy + 0.5, 10, 29);
    ctx.strokeStyle = PAL.focus;
    for (let i = 0; i < 3; i++) {
      const ty = gy + 9 + i * 6 + 0.5;
      ctx.beginPath(); ctx.moveTo(wipePx - 2, ty); ctx.lineTo(wipePx + 3, ty); ctx.stroke();
    }
    const leftLbl = mode === 2 ? "RAW WASM RGBA8" : "UNGRADED LOG";
    const rightLbl = `DI · ${opts.lutShort || "2383 D65"}`;
    if (wipePx - rect.x > 110) drawTag(ctx, wipePx - 8, rect.y + 8, leftLbl, PAL.secondary, "rgba(5,6,7,0.88)", PAL.rule, "right");
    if (rect.x + rect.w - wipePx > 105) drawTag(ctx, wipePx + 8, rect.y + 8, rightLbl, PAL.signal, "rgba(5,6,7,0.88)", PAL.signal, "left");
    ctx.restore();
  }

  // Crisp SMPTE Timecode & DI Mastering Burn-in HUD (Bottom strip inside cinema frame)
  const hudH = 22;
  const hudY = rect.y + rect.h - hudH;
  ctx.fillStyle = "rgba(5,6,7,0.80)";
  ctx.fillRect(rect.x, hudY, rect.w, hudH);
  ctx.strokeStyle = "rgba(48,53,57,0.85)";
  ctx.beginPath();
  ctx.moveTo(rect.x, hudY + 0.5);
  ctx.lineTo(rect.x + rect.w, hudY + 0.5);
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  const tcStr = opts.timecode || "00:00:59;28";
  ctx.fillText(`TC ${tcStr}`, rect.x + 8, hudY + hudH * 0.5 + 0.5);

  ctx.font = `500 9.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.info;
  ctx.fillText(`${opts.rateName || "29.97 DF"} · F${opts.playhead ?? 0}`, rect.x + 122, hudY + hudH * 0.5 + 0.5);

  ctx.textAlign = "right";
  ctx.fillStyle = PAL.secondary;
  const rightHud = mode === 2 && opts.render
    ? `WASM ${opts.render.width}×${opts.render.height} · ${opts.render.blendName.toUpperCase()} · FNV ${opts.render.fnv1aHash64.slice(0, 10)}`
    : `${opts.lutShort || "2383 D65"} · ${aspectId} · ${opts.codecShort || "PRORES 4444"} · ${Math.round(opts.fps || 60)} FPS`;
  ctx.fillText(rightHud, rect.x + rect.w - 8, hudY + hudH * 0.5 + 0.5);

  ctx.restore();

  // Outer calibrated monitor frame border + corner registration marks
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  ctx.strokeStyle = PAL.signal;
  const cLen = 8;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + cLen); ctx.lineTo(rect.x, rect.y); ctx.lineTo(rect.x + cLen, rect.y);
  ctx.moveTo(rect.x + rect.w - cLen, rect.y); ctx.lineTo(rect.x + rect.w, rect.y); ctx.lineTo(rect.x + rect.w, rect.y + cLen);
  ctx.moveTo(rect.x, rect.y + rect.h - cLen); ctx.lineTo(rect.x, rect.y + rect.h); ctx.lineTo(rect.x + cLen, rect.y + rect.h);
  ctx.moveTo(rect.x + rect.w - cLen, rect.y + rect.h); ctx.lineTo(rect.x + rect.w, rect.y + rect.h); ctx.lineTo(rect.x + rect.w, rect.y + rect.h - cLen);
  ctx.stroke();

  return { monitorRect: rect, wipePx };
}

// ============================================================================
// 6. BOTTOM MULTI-TRACK NLE TIMELINE & MODE DIAGNOSTICS DECK
// ============================================================================
const TRACK_TAGS = ["V0", "V1", "A0", "C0"];
const TRACK_COLS = [PAL.signal, PAL.info, PAL.ok, PAL.warn];

export function drawModeDeck(ctx, w, h, opts = {}) {
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);
  const mode = opts.mode | 0;
  const pad = 4;
  const iw = Math.max(120, w - pad * 2);
  const ih = Math.max(90, h - pad * 2);

  if (mode === 0 && opts.timeline) {
    const t = opts.timeline;
    const gap = 6;
    const rampW = Math.min(240, Math.max(150, Math.floor(iw * 0.30)));
    const tlW = Math.max(160, iw - rampW - gap);

    // Left: Interactive Multi-Track NLE Timeline
    const pLeft = drawPlate(
      ctx,
      pad,
      pad,
      tlW,
      ih,
      `NLE MULTI-TRACK TIMELINE · ${t.rateName}`,
      `EDL ${t.edlEvents}ev/${t.edlWarps}M2 · OTIO ${t.otioClips}c/${t.otioGaps}g`,
      t.cycleGuarded ? PAL.fault : PAL.info
    );

    const trackLblW = 34;
    const rulerH = 18;
    const tx0 = pLeft.x + trackLblW + 6;
    const tw = Math.max(80, pLeft.w - trackLblW - 14);
    const ry = pLeft.innerY + 2;
    const maxF = Math.max(360, 360 + t.rippleOffset);

    // SMPTE Frame Ruler
    ctx.fillStyle = PAL.face;
    ctx.fillRect(tx0, ry, tw, rulerH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(tx0 + 0.5, ry + 0.5, tw - 1, rulerH - 1);
    ctx.font = `400 8.5px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const tickStep = 60;
    for (let f = 0; f <= maxF; f += tickStep) {
      const fx = tx0 + (f / maxF) * tw;
      ctx.strokeStyle = PAL.edge;
      ctx.beginPath(); ctx.moveTo(px(fx), ry + rulerH - 6); ctx.lineTo(px(fx), ry + rulerH); ctx.stroke();
      if (fx < tx0 + tw - 26) {
        ctx.fillStyle = PAL.muted;
        ctx.fillText(`${f}f`, fx + 3, ry + 7);
      }
    }

    // 4 Tracks (V0, V1 Precomp, A0 Score, C0 Captions)
    const lanesTop = ry + rulerH + 4;
    const lanesH = Math.max(48, pLeft.innerH - rulerH - 10);
    const laneH = lanesH / 4;

    for (let l = 0; l < 4; l++) {
      const ly = lanesTop + l * laneH;
      const bh = Math.max(12, laneH - 4);
      ctx.fillStyle = "#0a0c0e";
      ctx.fillRect(tx0, ly, tw, bh);
      ctx.strokeStyle = "#1d2227";
      ctx.strokeRect(tx0 + 0.5, ly + 0.5, tw - 1, bh - 1);

      // Track header pill
      ctx.fillStyle = PAL.face;
      ctx.fillRect(pLeft.x + 5, ly, trackLblW - 2, bh);
      ctx.fillStyle = TRACK_COLS[l];
      ctx.fillRect(pLeft.x + 5, ly, 3, bh);
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "center";
      ctx.fillText(TRACK_TAGS[l], pLeft.x + 5 + (trackLblW - 2) * 0.5 + 1, ly + bh * 0.5 + 0.5);
    }

    // Clips
    ctx.textAlign = "left";
    ctx.font = `500 8.5px ${FONT_MONO}`;
    t.clips.forEach((cl) => {
      const lane = TRACK_TAGS.indexOf(cl.track);
      if (lane < 0) return;
      const ly = lanesTop + lane * laneH + 2;
      const bh = Math.max(10, laneH - 8);
      const cx = tx0 + (cl.start / maxF) * tw;
      const cw = Math.max(10, (cl.dur / maxF) * tw);
      const danger = cl.isPrecomp && t.cycleGuarded;
      ctx.fillStyle = danger ? "rgba(255,129,118,0.28)" : lane === 0 ? "rgba(255,113,61,0.20)" : lane === 1 ? "rgba(156,203,219,0.18)" : lane === 2 ? "rgba(155,216,178,0.16)" : "rgba(246,203,115,0.16)";
      ctx.fillRect(cx, ly, cw, bh);
      ctx.strokeStyle = danger ? PAL.fault : TRACK_COLS[lane];
      ctx.strokeRect(cx + 0.5, ly + 0.5, cw - 1, bh - 1);
      if (cw > 44) {
        ctx.save();
        ctx.beginPath(); ctx.rect(cx + 2, ly, cw - 4, bh); ctx.clip();
        ctx.fillStyle = PAL.ink;
        ctx.fillText(`${cl.name} [${cl.start}..${cl.start + cl.dur}]`, cx + 5, ly + bh * 0.5 + 0.5);
        ctx.restore();
      }
    });

    // Playhead needle
    const phFrac = (t.playhead % maxF) / maxF;
    const phX = tx0 + phFrac * tw;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px(phX), ry);
    ctx.lineTo(px(phX), lanesTop + lanesH);
    ctx.stroke();
    ctx.fillStyle = PAL.signal;
    ctx.beginPath();
    ctx.moveTo(phX - 5, ry); ctx.lineTo(phX + 5, ry); ctx.lineTo(phX, ry + 7); ctx.closePath();
    ctx.fill();

    // Right: Speed-Ramp Integral Curve & Active FrameEvalPlan
    const pRight = drawPlate(
      ctx,
      pad + tlW + gap,
      pad,
      iw - tlW - gap,
      ih,
      `SPEED RAMP · ${t.easeName.toUpperCase()}`,
      `${t.speedStart}x→${t.speedEnd}x`,
      PAL.signal
    );
    const gx = pRight.x + 8;
    const gy = pRight.innerY + 8;
    const gw = pRight.w - 16;
    const gh = Math.max(40, Math.floor(pRight.innerH * 0.54));
    ctx.fillStyle = "#080a0c";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#1e2328";
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    const maxV = Math.max(120, t.remapCurve[63] || 120);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    t.remapCurve.forEach((v, i) => {
      const px0 = gx + (i / 63) * gw;
      const py0 = gy + gh - (v / maxV) * (gh - 6) - 3;
      if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
    });
    ctx.stroke();

    // Active Layer Stack summary below curve
    const ly0 = gy + gh + 10;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`ACTIVE LAYERS (${t.activeLayers.length}) · SRC F${t.heroSrcFrame}`, gx, ly0);
    t.activeLayers.slice(0, 3).forEach((lay, i) => {
      ctx.fillStyle = lay.isPrecomp ? PAL.info : PAL.ok;
      ctx.fillText(`${lay.track} #${lay.clipId} src=${lay.srcFrame} op=${lay.opacity} d=${lay.nestDepth}`, gx, ly0 + 13 + i * 12);
    });

    return { scrubRect: { x: tx0, y: ry, w: tw, h: rulerH + lanesH + 4 }, maxF };
  }

  if (mode === 1 && opts.springs) {
    const s = opts.springs;
    const gap = 6;
    const lw = Math.floor((iw - gap) * 0.52);
    const rw = iw - lw - gap;

    // Left: Closed-Form Spring Position & Velocity Curve (scrubbable!)
    const pL = drawPlate(
      ctx,
      pad,
      pad,
      lw,
      ih,
      `CLOSED-FORM SPRING · ${s.regimeName.toUpperCase()}`,
      `ζ=${s.zeta} · SETTLE ${s.settleSec}s`,
      PAL.signal
    );
    const gx = pL.x + 10;
    const gy = pL.innerY + 8;
    const gw = pL.w - 20;
    const gh = pL.innerH - 24;
    ctx.fillStyle = "#080a0c";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "#1f2428";
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

    // Target 1.0 line
    const yTgt = gy + gh - (1.0 / 1.55) * (gh - 8) - 4;
    ctx.strokeStyle = "rgba(156,203,219,0.4)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(gx, px(yTgt)); ctx.lineTo(gx + gw, px(yTgt)); ctx.stroke();
    ctx.setLineDash([]);

    // Position curve
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.posCurve.forEach((p, i) => {
      const px0 = gx + (i / 63) * gw;
      const py0 = gy + gh - (p / 1.55) * (gh - 8) - 4;
      if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
    });
    ctx.stroke();

    // Scrub cursor
    const cx = gx + clamp(s.scrubT / 2.0, 0, 1) * gw;
    const cy = gy + gh - (s.curPos / 1.55) * (gh - 8) - 4;
    ctx.strokeStyle = "rgba(246,203,115,0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px(cx), gy); ctx.lineTo(px(cx), gy + gh); ctx.stroke();
    ctx.fillStyle = PAL.warn;
    ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);

    ctx.font = `400 8.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`k=${s.stiffness} c=${s.damping} m=${s.mass} · pos=${s.curPos} vel=${s.curVel} · peak=${s.peakOvershootPct}%`, gx, pL.y + pL.h - 4);

    // Right: Stagger Choreography (top) + Trauma Shake (bottom)
    const topH = Math.floor((ih - gap) * 0.52);
    const pRT = drawPlate(ctx, pad + lw + gap, pad, rw, topH, `STAGGER · ${s.originName.toUpperCase()}`, `${s.staggerTotalSec}s`, PAL.ok);
    const bx0 = pRT.x + 8;
    const by0 = pRT.innerY + 6;
    const bw = (pRT.w - 16) / 12;
    const bh = Math.max(16, pRT.innerH - 12);
    for (let i = 0; i < 12; i++) {
      const barH = Math.max(3, s.staggerProgs[i] * bh);
      ctx.fillStyle = "#161a1e";
      ctx.fillRect(bx0 + i * bw + 1, by0, Math.max(3, bw - 3), bh);
      ctx.fillStyle = s.originName === "GoldenSpiral" ? PAL.signal : PAL.ok;
      ctx.fillRect(bx0 + i * bw + 1, by0 + bh - barH, Math.max(3, bw - 3), barH);
    }

    const pRB = drawPlate(ctx, pad + lw + gap, pad + topH + gap, rw, ih - topH - gap, "TRAUMA CAMERA SHAKE", `dx=${s.shakeDx} dy=${s.shakeDy}`, s.trauma > 0.7 ? PAL.warn : PAL.muted);
    const sx0 = pRB.x + 8, sy0 = pRB.innerY + 5, sw = pRB.w - 16, sh = Math.max(16, pRB.innerH - 10);
    ctx.strokeStyle = PAL.warn;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    s.shakeX.forEach((v, i) => {
      const x = sx0 + (i / 31) * sw;
      const y = sy0 + sh * 0.5 - (v / 18) * (sh * 0.44);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.strokeStyle = PAL.fault;
    ctx.beginPath();
    s.shakeY.forEach((v, i) => {
      const x = sx0 + (i / 31) * sw;
      const y = sy0 + sh * 0.5 - (v / 14) * (sh * 0.44);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    return { scrubRect: { x: gx, y: gy, w: gw, h: gh }, maxT: 2.0 };
  }

  if (mode === 2 && opts.render) {
    const r = opts.render;
    const gap = 6;
    const lw = Math.floor((iw - gap) * 0.56);
    const rw = iw - lw - gap;

    const pL = drawPlate(
      ctx,
      pad,
      pad,
      lw,
      ih,
      "DECLARATIVE FRAMESCENE & RENDERRECEIPT",
      r.deterministicVerified ? "BIT-EXACT PASS" : "MISMATCH",
      r.deterministicVerified ? PAL.ok : PAL.fault
    );

    const rows = [
      ["FRAMEBUFFER", `${r.width} × ${r.height} RGBA8 (WASM linear memory)`, PAL.ink],
      ["ACTIVE OP", `${r.shapeName} · BlendMode.${r.blendName}`, PAL.signal],
      ["GEOMETRY", `chamfer=${r.chamferPx}px · radius=${r.radiusPx}px · ring=${r.ringStrokePx}px`, PAL.secondary],
      ["COMPOSITING", `opacity=${r.opacity} · phase=${r.phaseDeg}° · paint=${r.gradient ? "LinearGradient" : "Solid"}`, PAL.secondary],
      ["EXECUTION", `commands=${r.commandsExecuted} · pixels_touched=${r.pixelsTouched} (${((r.pixelsTouched / Math.max(1, r.width * r.height)) * 100).toFixed(1)}%)`, PAL.info],
      ["FNV-1A (64)", r.fnv1aHash64, PAL.ok],
    ];
    ctx.textBaseline = "top";
    rows.forEach(([k, v, col], idx) => {
      const y = pL.innerY + 8 + idx * 20;
      if (y + 14 > pL.y + pL.h) return;
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(k, pL.x + 10, y);
      ctx.fillStyle = col;
      ctx.fillText(v, pL.x + 104, y);
    });

    // Right: DI Pipeline Chain Diagram
    const pR = drawPlate(ctx, pad + lw + gap, pad, rw, ih, "SIGNAL CHAIN · WASM -> DI -> SCOPES", opts.lutShort || "2383 D65", PAL.info);
    const stages = [
      { name: "01 WASM SDF RASTER", sub: `${r.width}×${r.height} · ${r.commandsExecuted} cmds`, col: PAL.info },
      { name: "02 3-WAY LIFT/GAMMA/GAIN", sub: `sat=${(opts.grade?.saturation ?? 1).toFixed(2)} con=${(opts.grade?.contrast ?? 1).toFixed(2)}`, col: PAL.signal },
      { name: "03 PRINT LUT & 35MM GRAIN", sub: `${opts.lutShort || "2383 D65"} · grain=${Math.round((opts.grade?.grain ?? 0) * 100)}%`, col: PAL.warn },
      { name: "04 BT.709 OPTICAL SCOPES", sub: "Parade · Luma · Vectorscope", col: PAL.ok },
    ];
    const sh = Math.max(22, (pR.innerH - 16) / stages.length);
    stages.forEach((st, i) => {
      const sy = pR.innerY + 6 + i * sh;
      ctx.fillStyle = "#0b0d0f";
      ctx.fillRect(pR.x + 8, sy, pR.w - 16, sh - 5);
      ctx.strokeStyle = PAL.rule;
      ctx.strokeRect(pR.x + 8.5, sy + 0.5, pR.w - 17, sh - 6);
      ctx.fillStyle = st.col;
      ctx.fillRect(pR.x + 8, sy, 3, sh - 5);
      ctx.font = `600 9px ${FONT_COND}`;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(st.name, pR.x + 16, sy + (sh - 5) * 0.38);
      ctx.font = `400 8.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(st.sub, pR.x + 16, sy + (sh - 5) * 0.74);
    });
    return {};
  }

  // Mode 3: Karaoke Captions Timeline & CPS Reading-Speed Audit
  if (opts.captions) {
    const cp = opts.captions;
    const p = drawPlate(
      ctx,
      pad,
      pad,
      iw,
      ih,
      `KARAOKE CUE TIMELINE & CPS AUDIT · ${cp.format}`,
      `t=${cp.timeMs}ms · OV=${cp.overlaps} · WARN=${cp.cpsWarnings}`,
      cp.cpsWarnings > 0 ? PAL.warn : PAL.ok
    );

    const tx0 = p.x + 86;
    const tw = Math.max(100, p.w - 146);
    const maxMs = 8000;
    const rulerY = p.innerY + 4;
    const rulerH = 16;

    // Time ruler 0..8s
    ctx.fillStyle = PAL.face;
    ctx.fillRect(tx0, rulerY, tw, rulerH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(tx0 + 0.5, rulerY + 0.5, tw - 1, rulerH - 1);
    ctx.font = `400 8.5px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (let ms = 0; ms <= maxMs; ms += 1000) {
      const fx = tx0 + (ms / maxMs) * tw;
      ctx.strokeStyle = PAL.edge;
      ctx.beginPath(); ctx.moveTo(px(fx), rulerY + rulerH - 5); ctx.lineTo(px(fx), rulerY + rulerH); ctx.stroke();
      if (fx < tx0 + tw - 22) {
        ctx.fillStyle = PAL.muted;
        ctx.fillText(`${ms / 1000}s`, fx + 3, rulerY + 7);
      }
    }

    const rowTop = rulerY + rulerH + 6;
    const rowH = Math.max(18, (p.innerH - rulerH - 14) / Math.max(1, cp.cues.length));
    cp.cues.forEach((cue, i) => {
      const y = rowTop + i * rowH;
      const bh = Math.max(14, rowH - 5);
      const col = cue.phase === "Active" ? PAL.signal : cue.phase === "Entering" || cue.phase === "Exiting" ? PAL.warn : PAL.muted;

      ctx.font = `500 8.5px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.fillText(`C${i + 1} ${cue.phase.toUpperCase()}`, p.x + 8, y + bh * 0.5 + 0.5);

      ctx.fillStyle = "#0a0c0e";
      ctx.fillRect(tx0, y, tw, bh);

      const cx = tx0 + clamp(cue.startMs / maxMs, 0, 1) * tw;
      const cw = Math.max(12, ((cue.endMs - cue.startMs) / maxMs) * tw);
      ctx.fillStyle = cue.phase === "Active" ? "rgba(255,113,61,0.22)" : "rgba(156,203,219,0.14)";
      ctx.fillRect(cx, y + 1, cw, bh - 2);
      ctx.strokeStyle = cue.cpsWarning ? PAL.fault : cue.phase === "Active" ? PAL.signal : PAL.info;
      ctx.strokeRect(cx + 0.5, y + 1.5, cw - 1, bh - 3);

      ctx.save();
      ctx.beginPath(); ctx.rect(cx + 3, y, cw - 6, bh); ctx.clip();
      ctx.fillStyle = PAL.ink;
      ctx.fillText(cue.words.join(" "), cx + 5, y + bh * 0.5 + 0.5);
      ctx.restore();

      ctx.textAlign = "right";
      ctx.fillStyle = cue.cpsWarning ? PAL.fault : PAL.ok;
      ctx.fillText(cue.cpsWarning ? "CPS!" : `${cue.maxLineLen}ch`, p.x + p.w - 8, y + bh * 0.5 + 0.5);
    });

    const phX = tx0 + clamp(cp.timeMs / maxMs, 0, 1) * tw;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px(phX), rulerY);
    ctx.lineTo(px(phX), rowTop + cp.cues.length * rowH);
    ctx.stroke();

    return { scrubRect: { x: tx0, y: rulerY, w: tw, h: p.innerH - 8 }, maxMs };
  }

  return {};
}

// ============================================================================
// 7. TACTILE DAVINCI 3-WAY COLOR WHEEL (LIFT / GAMMA / GAIN)
// ============================================================================
export function drawColorWheel(ctx, w, h, state = {}) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rad = Math.max(24, Math.min(w, h) * 0.44);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(0, 0, w, h);

  // Subtle chromatic hue perimeter ring (24 calibrated segments)
  const segs = 36;
  const ringW = Math.max(3, rad * 0.13);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1.15) / segs) * Math.PI * 2;
    const deg = (i / segs) * 360;
    ctx.strokeStyle = `hsla(${deg}, 72%, 58%, 0.72)`;
    ctx.lineWidth = ringW;
    ctx.beginPath();
    ctx.arc(cx, cy, rad - ringW * 0.5, a0, a1);
    ctx.stroke();
  }

  // Dark inner well + neutral reticle
  ctx.fillStyle = "#080a0c";
  ctx.beginPath();
  ctx.arc(cx, cy, rad - ringW - 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(104,113,117,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, (rad - ringW) * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - (rad - ringW - 4), px(cy)); ctx.lineTo(cx + (rad - ringW - 4), px(cy));
  ctx.moveTo(px(cx), cy - (rad - ringW - 4)); ctx.lineTo(px(cx), cy + (rad - ringW - 4));
  ctx.stroke();

  // Draggable chromatic puck
  const vx = clamp(state.x || 0, -1, 1);
  const vy = clamp(state.y || 0, -1, 1);
  const maxR = rad - ringW - 5;
  const px0 = cx + vx * maxR;
  const py0 = cy + vy * maxR;

  if (Math.hypot(vx, vy) > 0.02) {
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px0, py0);
    ctx.stroke();
  }

  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.arc(px0, py0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Outer machined border
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}
