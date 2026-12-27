// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Systems & Storage Instrumentation Scopes (0px square plates, flat crisp optics)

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

const NODE_COLS = [
  PAL.signal,
  PAL.ok,
  PAL.info,
  PAL.warn,
  PAL.secondary,
  PAL.fault,
  PAL.muted,
  PAL.edge,
];

const ZONES = ["az-a", "az-b", "az-c"];
const WAL_TYPES = ["?", "PUT", "DEL", "CKPT"];
const WORKLOADS = ["HOT+SCAN", "SCAN STORM", "ZIPF HOT"];

const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const FONT_COND = '"IBM Plex Sans Condensed", "Inter", system-ui, sans-serif';

// Field-Signals obsidian -> steel-ice -> warm-amber -> signal-orange intensity LUT
const FIELD_STOPS = [
  [0.0, 3, 5, 7],
  [0.2, 14, 24, 34],
  [0.45, 58, 108, 128],
  [0.68, 156, 203, 219],
  [0.84, 246, 203, 115],
  [0.95, 255, 113, 61],
  [1.0, 243, 242, 235],
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;
const kName = (k) => "k" + String(Math.max(0, k | 0)).padStart(2, "0");
const hex32 = (v) => ((Number(v) || 0) >>> 0).toString(16).toUpperCase().padStart(8, "0");

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function fieldColor(t) {
  const u = clamp(t, 0, 1);
  let s0 = FIELD_STOPS[0];
  let s1 = FIELD_STOPS[FIELD_STOPS.length - 1];
  for (let i = 0; i < FIELD_STOPS.length - 1; i++) {
    if (u >= FIELD_STOPS[i][0] && u <= FIELD_STOPS[i + 1][0]) {
      s0 = FIELD_STOPS[i];
      s1 = FIELD_STOPS[i + 1];
      break;
    }
  }
  const f = s1[0] > s0[0] ? (u - s0[0]) / (s1[0] - s0[0]) : 0;
  const r = Math.round(s0[1] + (s1[1] - s0[1]) * f);
  const g = Math.round(s0[2] + (s1[2] - s0[2]) * f);
  const b = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  return `rgb(${r},${g},${b})`;
}

function mix32(xIn) {
  let x = (xIn ^ (xIn >>> 16)) >>> 0;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const ANIM_CACHE = new WeakMap();
function getAnim(ctx) {
  let a = ANIM_CACHE.get(ctx);
  if (!a) {
    a = { phase: 0 };
    ANIM_CACHE.set(ctx, a);
  }
  return a;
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
  if (!text || maxW <= 8) return "";
  if (ctx.measureText(text).width <= maxW) return text;
  let s = String(text);
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) {
    s = s.slice(0, -1);
  }
  return s.length > 1 ? s + "…" : "";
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
  const titleW = Math.ceil(ctx.measureText(title).width);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 10, hh * 0.5 + 0.5);

  let rx = w - 8;
  ctx.font = `500 9.5px ${FONT_MONO}`;
  const minLeft = Math.max(titleW + 18, w < 540 ? 118 : 220);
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
    let rightW = 0;
    let drawRight = false;
    if (rightText && rw >= 150) {
      ctx.font = `500 8.8px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.52) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.5px ${FONT_COND}`;
      const maxTitleW = rw - 14 - (drawRight ? rightW + 10 : 0);
      const t = fitText(ctx, title, maxTitleW);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(t, rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `500 8.8px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
    }
  }
  return { x: rx, y: ry, w: rw, h: rh, innerY: ry + th + 1, innerH: Math.max(8, rh - th - 2) };
}

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 8.8px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bh = 14;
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

function drawTooltip(ctx, bounds, mx, my, lines) {
  if (!lines || !lines.length) return;
  ctx.save();
  ctx.font = `500 9px ${FONT_MONO}`;
  let maxW = 0;
  for (const line of lines) {
    const lw = ctx.measureText(line).width;
    if (lw > maxW) maxW = lw;
  }
  const bw = Math.ceil(maxW) + 14;
  const lh = 13;
  const bh = lines.length * lh + 8;
  let bx = mx + 12;
  let by = my - bh - 10;
  if (bx + bw > bounds.x + bounds.w - 4) bx = mx - bw - 12;
  if (bx < bounds.x + 4) bx = bounds.x + 4;
  if (by < bounds.y + 4) by = my + 12;
  if (by + bh > bounds.y + bounds.h - 4) by = bounds.y + bounds.h - bh - 4;

  const rx = Math.round(bx);
  const ry = Math.round(by);
  ctx.fillStyle = "rgba(5,6,7,0.96)";
  ctx.fillRect(rx, ry, bw, bh);
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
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

// ============================================================================
// MODE 0: LEVELED LSM-TREE COMPACTION CASCADE & CRC-32C AUDIT
// ============================================================================
function normalizeLsmState(s) {
  const keyId = clamp(Number(s.keyId ?? s.selectedKey ?? s.lookupKey ?? 12) | 0, 0, 63);
  let mem = [];
  if (Array.isArray(s.mem) || Array.isArray(s.memtable)) {
    const src = s.mem || s.memtable;
    mem = src.slice(0, 12).map((e, i) => ({
      key: (e.key ?? e.k ?? i * 5) & 63,
      val: e.val ?? e.v ?? 100 + i * 37,
      seq: e.seq ?? 40 + i,
      tomb: Boolean(e.tomb || e.tombstone || e.del),
    }));
  } else if (s.memRaw && s.memRaw.length >= 4) {
    const cnt = clamp(Number(s.memCnt ?? 12) | 0, 0, 12);
    for (let i = 0; i < cnt; i++) {
      mem.push({
        key: s.memRaw[i * 4] & 63,
        val: s.memRaw[i * 4 + 1],
        seq: s.memRaw[i * 4 + 2],
        tomb: s.memRaw[i * 4 + 3] !== 0,
      });
    }
  } else {
    mem = [
      { key: 4, val: 218, seq: 41, tomb: false },
      { key: 12, val: 420, seq: 42, tomb: false },
      { key: 19, val: 0, seq: 43, tomb: true },
      { key: 27, val: 604, seq: 44, tomb: false },
      { key: 35, val: 512, seq: 45, tomb: false },
      { key: 48, val: 780, seq: 46, tomb: false },
      { key: 54, val: 0, seq: 47, tomb: true },
      { key: 61, val: 901, seq: 48, tomb: false },
    ];
  }

  let ssts = [];
  if (Array.isArray(s.sstables) || Array.isArray(s.ssts)) {
    const src = s.sstables || s.ssts;
    ssts = src.map((t, idx) => ({
      slot: t.slot ?? idx,
      id: t.id ?? t.tid ?? idx + 1,
      level: clamp(Number(t.level ?? Math.floor(idx / 4)) | 0, 0, 2),
      count: t.count ?? t.cnt ?? 6,
      tombs: t.tombs ?? 0,
      minK: clamp(Number(t.minK ?? 0) | 0, 0, 63),
      maxK: clamp(Number(t.maxK ?? 63) | 0, 0, 63),
      crc: t.crc ?? mix32((idx + 1) * 0x9e3779b1),
      ok: t.ok !== undefined ? Boolean(t.ok) : true,
      bloomWords: t.bloomWords || [mix32(idx * 17 + 1), mix32(idx * 31 + 2), mix32(idx * 47 + 3)],
      bloomHit: t.bloomHit,
    }));
  } else if (s.sstMeta && s.sstMeta.length >= 12) {
    for (let slot = 0; slot < 12; slot++) {
      const m = slot * 12;
      if (!s.sstMeta[m]) continue;
      ssts.push({
        slot,
        id: s.sstMeta[m + 1],
        level: clamp(s.sstMeta[m + 2], 0, 2),
        count: s.sstMeta[m + 3],
        tombs: s.sstMeta[m + 4],
        minK: s.sstMeta[m + 5] & 63,
        maxK: s.sstMeta[m + 6] & 63,
        crc: s.sstMeta[m + 7],
        ok: s.sstMeta[m + 8] === 1,
        bloomWords: [s.sstMeta[m + 9], s.sstMeta[m + 10], s.sstMeta[m + 11]],
      });
    }
  } else {
    ssts = [
      { slot: 0, id: 7, level: 0, count: 8, tombs: 2, minK: 2, maxK: 34, crc: 0xa4f19c20, ok: true, bloomWords: [0x24924925, 0x10842108, 0x84210842] },
      { slot: 1, id: 8, level: 0, count: 7, tombs: 1, minK: 18, maxK: 58, crc: 0x3b8e1107, ok: true, bloomWords: [0x42108421, 0x92492492, 0x08421084] },
      { slot: 4, id: 4, level: 1, count: 10, tombs: 1, minK: 0, maxK: 29, crc: 0x71c04de2, ok: true, bloomWords: [0x11111111, 0x24924924, 0x88888888] },
      { slot: 5, id: 5, level: 1, count: 11, tombs: 1, minK: 30, maxK: 62, crc: 0xc2938841, ok: true, bloomWords: [0x49249249, 0x08421084, 0x21084210] },
      { slot: 8, id: 1, level: 2, count: 12, tombs: 0, minK: 0, maxK: 21, crc: 0x94d2e01a, ok: true, bloomWords: [0x55555555, 0x22222222, 0x10842108] },
      { slot: 9, id: 2, level: 2, count: 12, tombs: 0, minK: 22, maxK: 43, crc: 0x6f08aa33, ok: true, bloomWords: [0x24924924, 0x44444444, 0x92492492] },
      { slot: 10, id: 3, level: 2, count: 10, tombs: 0, minK: 44, maxK: 63, crc: 0x18e4bb9d, ok: true, bloomWords: [0x88888888, 0x12492492, 0x42108421] },
    ];
  }

  const memMatch = mem.find((e) => e.key === keyId);
  let lastLookup = s.lastLookup ?? s.lookupStatus;
  let lastVal = s.lastVal;
  let lastLevel = s.lastLevel;
  if (lastLookup === undefined || lastLevel === undefined) {
    if (memMatch) {
      lastLookup = memMatch.tomb ? 2 : 1;
      lastVal = memMatch.val;
      lastLevel = 0;
    } else {
      const hitSst = ssts.find((t) => keyId >= t.minK && keyId <= t.maxK);
      if (hitSst) {
        lastLookup = 1;
        lastVal = (keyId * 31 + 17) % 999;
        lastLevel = hitSst.level + 1;
      } else {
        lastLookup = 0;
        lastVal = 0;
        lastLevel = 4;
      }
    }
  }

  const totalSstEntries = ssts.reduce((acc, t) => acc + t.count, 0);
  const liveKeys = Number.isFinite(s.liveKeys) ? s.liveKeys : Math.max(1, Math.round((mem.length + totalSstEntries) * 0.55));
  const compactions = Number.isFinite(s.compactions) ? s.compactions : 3;
  const gcTombs = Number.isFinite(s.gcTombs) ? s.gcTombs : 5;
  const bloomProbes = Number.isFinite(s.bloomProbes) ? s.bloomProbes : 42;
  const bloomSkips = Number.isFinite(s.bloomSkips) ? s.bloomSkips : 35;
  const bloomRatio = Number.isFinite(s.bloomRatio) ? s.bloomRatio : (bloomProbes > 0 ? bloomSkips / bloomProbes : 0.833);
  const crcOk = s.crcOk !== undefined ? Boolean(s.crcOk) : ssts.every((t) => t.ok);
  const seq = Number.isFinite(s.seq) ? s.seq : 48;
  const writeAmp = Number.isFinite(s.writeAmp)
    ? s.writeAmp
    : (mem.length + totalSstEntries + compactions * 6) / Math.max(1, liveKeys);

  return {
    keyId, mem, ssts, lastLookup, lastVal: lastVal ?? 0, lastLevel,
    liveKeys, compactions, gcTombs, bloomProbes, bloomSkips, bloomRatio,
    crcOk, seq, writeAmp,
  };
}

export function drawLsmStage(ctx, w, h, state = {}) {
  const s = state || {};
  const d = normalizeLsmState(s);
  const ptr = getPointer(s);
  const reduced = Boolean(s.reducedMotion);
  const anim = getAnim(ctx);
  const dt = Number.isFinite(s.dt) ? clamp(s.dt, 0, 0.1) : 0.016;
  if (!reduced) anim.phase = Number.isFinite(s.time) ? s.time : anim.phase + dt;
  const beamPhase = Number.isFinite(s.beamT) ? clamp(s.beamT, 0, 1) : (reduced ? 1 : (anim.phase * 0.55) % 1);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const compact = w < 540;
  const topY = drawHeaderBar(
    ctx,
    w,
    compact ? "01 LSM TREE" : "01 LSM TREE · LEVELED COMPACTION & BLOOM CASCADE",
    [
      { text: `KEY ${kName(d.keyId)}`, color: PAL.signal, border: PAL.signal },
      { text: `WA ${d.writeAmp.toFixed(2)}×`, color: PAL.info },
      { text: `SKIP ${(d.bloomRatio * 100).toFixed(0)}%`, color: PAL.ok },
      { text: d.crcOk ? "CRC-32C OK" : "CRC FAULT", color: d.crcOk ? PAL.ok : PAL.fault, border: d.crcOk ? PAL.ok : PAL.fault },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);

  let cascadeRect, auditRect, barsRect;
  if (compact) {
    const topH = Math.floor((bodyH - gap) * 0.63);
    const botY = bodyY + topH + gap;
    const botH = Math.max(80, bodyH - topH - gap);
    const blW = Math.floor((bodyW - gap) * 0.52);
    cascadeRect = { x: pad, y: bodyY, w: bodyW, h: topH };
    auditRect = { x: pad, y: botY, w: blW, h: botH };
    barsRect = { x: pad + blW + gap, y: botY, w: bodyW - blW - gap, h: botH };
  } else {
    const leftW = Math.floor((bodyW - gap) * 0.66);
    const rightX = pad + leftW + gap;
    const rightW = bodyW - leftW - gap;
    const topR = Math.floor((bodyH - gap) * 0.54);
    cascadeRect = { x: pad, y: bodyY, w: leftW, h: bodyH };
    auditRect = { x: rightX, y: bodyY, w: rightW, h: topR };
    barsRect = { x: rightX, y: bodyY + topR + gap, w: rightW, h: bodyH - topR - gap };
  }

  const memHits = [];
  const sstHits = [];

  // --- LEFT 66%: LEVELED LSM-TREE COMPACTION CASCADE ---
  const lsmPlate = drawPlate(
    ctx,
    cascadeRect.x,
    cascadeRect.y,
    cascadeRect.w,
    cascadeRect.h,
    compact ? "MEM -> L0 -> L1 -> L2" : "LEVELED LSM-TREE COMPACTION CASCADE (MEM -> L0 -> L1 -> L2)",
    `${d.mem.length}/12 MEM · ${d.ssts.length} SST`,
    PAL.info
  );

  const inPad = compact ? 5 : 8;
  const lblW = compact ? 42 : 82;
  const bayX = lsmPlate.x + inPad + lblW;
  const bayW = Math.max(60, lsmPlate.w - inPad * 2 - lblW);
  const availH = lsmPlate.innerH - inPad * 2;
  const tierGap = compact ? 6 : 12;
  const memH = Math.max(32, Math.floor((availH - tierGap * 3) * 0.21));
  const sstH = Math.max(28, Math.floor((availH - memH - tierGap * 3) / 3));

  const tierY = [
    lsmPlate.innerY + inPad,
    lsmPlate.innerY + inPad + memH + tierGap,
    lsmPlate.innerY + inPad + memH + tierGap + sstH + tierGap,
    lsmPlate.innerY + inPad + memH + tierGap + (sstH + tierGap) * 2,
  ];

  // Organize SSTables per level (up to 4 slots each)
  const byLevel = [[null, null, null, null], [null, null, null, null], [null, null, null, null]];
  for (const t of d.ssts) {
    const lv = clamp(t.level, 0, 2);
    let col = t.slot % 4;
    if (byLevel[lv][col]) {
      col = byLevel[lv].findIndex((x) => !x);
    }
    if (col >= 0 && col < 4) byLevel[lv][col] = t;
  }

  const slotGap = compact ? 4 : 6;
  const slotW = (bayW - slotGap * 3) / 4;

  // Precompute SSTable rects for hover detection & overlap cone
  const sstLayouts = [];
  for (let lv = 0; lv < 3; lv++) {
    for (let c = 0; c < 4; c++) {
      const t = byLevel[lv][c];
      if (!t) continue;
      const sx = Math.round(bayX + c * (slotW + slotGap));
      const sy = Math.round(tierY[lv + 1]);
      const sw = Math.round(slotW);
      const sh = Math.round(sstH);
      sstLayouts.push({ t, lv, c, x: sx, y: sy, w: sw, h: sh });
      sstHits.push({ id: t.id, level: lv, minK: t.minK, maxK: t.maxK, x: sx, y: sy, w: sw, h: sh });
    }
  }

  // Detect hovered SSTable (pointer or external state)
  let hovSst = null;
  if (ptr) {
    for (const item of sstLayouts) {
      if (inRect(ptr, item)) {
        hovSst = item;
        break;
      }
    }
  }
  if (!hovSst && s.hoveredSst !== undefined && s.hoveredSst !== null) {
    hovSst = sstLayouts.find((it) => it.t.id === s.hoveredSst || it.t.slot === s.hoveredSst) || null;
  }

  // Draw crisp hover key-range overlap cone down into the next level
  if (hovSst && hovSst.lv < 2) {
    const nextLv = hovSst.lv + 1;
    const targets = sstLayouts.filter(
      (it) => it.lv === nextLv && !(it.t.maxK < hovSst.t.minK || it.t.minK > hovSst.t.maxK)
    );
    const srcMinX = hovSst.x + (hovSst.t.minK / 63) * hovSst.w;
    const srcMaxX = hovSst.x + Math.max((hovSst.t.minK + 2) / 63, hovSst.t.maxK / 63) * hovSst.w;
    const srcY = hovSst.y + hovSst.h;

    if (targets.length > 0) {
      let dstL = Infinity;
      let dstR = -Infinity;
      for (const tg of targets) {
        if (tg.x < dstL) dstL = tg.x;
        if (tg.x + tg.w > dstR) dstR = tg.x + tg.w;
      }
      const dstY = tierY[nextLv + 1];
      ctx.save();
      ctx.fillStyle = "rgba(255,113,61,0.10)";
      ctx.beginPath();
      ctx.moveTo(srcMinX, srcY);
      ctx.lineTo(srcMaxX, srcY);
      ctx.lineTo(dstR, dstY);
      ctx.lineTo(dstL, dstY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(srcMinX, srcY);
      ctx.lineTo(dstL, dstY);
      ctx.moveTo(srcMaxX, srcY);
      ctx.lineTo(dstR, dstY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  } else {
    // Subtle structural level flow connectors when not hovering
    ctx.strokeStyle = "rgba(48,53,57,0.75)";
    ctx.lineWidth = 1;
    for (let lv = 0; lv < 2; lv++) {
      const yA = tierY[lv + 1] + sstH;
      const yB = tierY[lv + 2];
      const yM = Math.round((yA + yB) * 0.5) + 0.5;
      ctx.beginPath();
      ctx.moveTo(bayX + 8, yM);
      ctx.lineTo(bayX + bayW - 8, yM);
      ctx.stroke();
    }
  }

  // --- TIER 0: MEMTABLE ---
  const tx0 = lsmPlate.x + inPad;
  ctx.font = `600 ${compact ? 8.5 : 9.5}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.signal;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(compact ? "MEM" : "MEMTABLE", tx0, tierY[0] + 2);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`${d.mem.length}/12`, tx0, tierY[0] + 14);
  const capW = Math.max(20, lblW - 10);
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(tx0, tierY[0] + 26, capW, 4);
  ctx.fillStyle = d.mem.length >= 10 ? PAL.fault : PAL.signal;
  ctx.fillRect(tx0, tierY[0] + 26, Math.max(2, Math.round(capW * (d.mem.length / 12))), 4);

  const mCols = 6;
  const mRows = 2;
  const mGap = compact ? 3 : 4;
  const chipW = (bayW - (mCols - 1) * mGap) / mCols;
  const chipH = Math.max(12, Math.floor((memH - mGap) / mRows));
  let memWinCenter = null;

  for (let i = 0; i < 12; i++) {
    const col = i % mCols;
    const row = Math.floor(i / mCols);
    const cx = Math.round(bayX + col * (chipW + mGap));
    const cy = Math.round(tierY[0] + row * (chipH + mGap));
    const cw = Math.round(chipW);
    const ch = chipH;
    const entry = d.mem[i];

    if (!entry) {
      ctx.fillStyle = PAL.bed;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = "rgba(48,53,57,0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      continue;
    }

    const isSel = entry.key === d.keyId;
    const isHov = inRect(ptr, { x: cx, y: cy, w: cw, h: ch });
    if (isSel) memWinCenter = { x: cx + cw * 0.5, y: cy + ch * 0.5 };

    ctx.fillStyle = entry.tomb
      ? "rgba(255,129,118,0.16)"
      : isSel
      ? "rgba(255,113,61,0.18)"
      : PAL.face;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = isHov ? PAL.focus : isSel ? PAL.signal : entry.tomb ? PAL.fault : PAL.rule;
    ctx.lineWidth = isSel || isHov ? 1.5 : 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);

    if (isSel || entry.tomb) {
      ctx.fillStyle = entry.tomb ? PAL.fault : PAL.signal;
      ctx.fillRect(cx, cy, 2, ch);
    }

    ctx.font = `600 ${compact ? 7.8 : 9}px ${FONT_MONO}`;
    ctx.fillStyle = entry.tomb ? PAL.fault : isSel ? PAL.ink : PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const lbl = entry.tomb
      ? (cw < 48 ? `${kName(entry.key)}!` : `${kName(entry.key)}:DEL`)
      : (cw < 54 ? kName(entry.key) : `${kName(entry.key)}=${entry.val}`);
    ctx.fillText(fitText(ctx, lbl, cw - 6), cx + 4, cy + ch * 0.5 + 0.5);

    memHits.push({ key: entry.key, x: cx, y: cy, w: cw, h: ch });
  }

  // --- TIERS 1..3: L0 / L1 / L2 SSTABLES ---
  const lvlTitle = compact ? ["L0", "L1", "L2"] : ["L0 UNSORTED", "L1 MERGED", "L2 GC"];
  const lvlSub = compact ? ["unsrt", "merge", "gc"] : ["overlapping", "key-disjoint", "tomb GC'd"];
  const lvlCols = [PAL.warn, PAL.info, PAL.ok];

  // Determine lookup cascade path nodes & Bloom skip badges
  const cascadeWaypoints = [{ x: memWinCenter ? memWinCenter.x : bayX + bayW * 0.5, y: tierY[0] + memH * 0.5 }];
  const skipSet = new Set();
  let winSstLayout = null;

  if (d.lastLevel !== 0) {
    for (let lv = 0; lv < 3; lv++) {
      const levelItems = sstLayouts.filter((it) => it.lv === lv);
      let foundInLv = false;
      for (const it of levelItems) {
        const inRange = d.keyId >= it.t.minK && d.keyId <= it.t.maxK;
        if (d.lastLevel === lv + 1 && inRange && !winSstLayout) {
          winSstLayout = it;
          cascadeWaypoints.push({ x: it.x + it.w * 0.5, y: it.y + it.h * 0.5 });
          foundInLv = true;
          break;
        }
        // Bloom filter negative skip on SSTables checked above or alongside winning tier
        if (!winSstLayout) {
          skipSet.add(it);
          if (inRange) {
            cascadeWaypoints.push({ x: it.x + it.w * 0.5, y: it.y + it.h * 0.5 });
          }
        }
      }
      if (foundInLv) break;
    }
  }

  for (let lv = 0; lv < 3; lv++) {
    const ry = tierY[lv + 1];
    ctx.font = `600 ${compact ? 8.5 : 9.2}px ${FONT_MONO}`;
    ctx.fillStyle = lvlCols[lv];
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(lvlTitle[lv], tx0, ry + 3);
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(lvlSub[lv], tx0, ry + 15);
    if (lv === 2 && !compact && d.gcTombs > 0 && sstH >= 44) {
      drawTag(ctx, tx0, ry + 28, `GC:${d.gcTombs}`, PAL.ok, PAL.bed, PAL.ok, "left");
    }

    for (let c = 0; c < 4; c++) {
      const sx = Math.round(bayX + c * (slotW + slotGap));
      const sy = Math.round(ry);
      const sw = Math.round(slotW);
      const sh = Math.round(sstH);
      const item = sstLayouts.find((it) => it.lv === lv && it.c === c);

      if (!item) {
        ctx.fillStyle = PAL.bed;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.save();
        ctx.strokeStyle = "rgba(48,53,57,0.55)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
        ctx.restore();
        if (sw >= 56 && sh >= 32) {
          ctx.font = `500 8px ${FONT_MONO}`;
          ctx.fillStyle = "rgba(157,167,170,0.35)";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("EMPTY", sx + sw * 0.5, sy + sh * 0.5);
        }
        continue;
      }

      const t = item.t;
      const isHov = hovSst === item;
      const overlapsHov = hovSst && hovSst.lv === lv - 1 && !(t.maxK < hovSst.t.minK || t.minK > hovSst.t.maxK);
      const isWinner = winSstLayout === item;
      const isSkipped = skipSet.has(item);
      const cardCol = t.ok ? lvlCols[lv] : PAL.fault;
      const dimmed = hovSst && !isHov && !overlapsHov;

      ctx.save();
      if (dimmed) ctx.globalAlpha = 0.42;

      ctx.fillStyle = isWinner ? PAL.raised : PAL.face;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = isHov || overlapsHov ? PAL.focus : isWinner ? PAL.signal : !t.ok ? PAL.fault : PAL.rule;
      ctx.lineWidth = isHov || isWinner || !t.ok ? 1.5 : 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);

      // Crisp 2px top status edge
      ctx.fillStyle = isWinner ? PAL.signal : cardCol;
      ctx.fillRect(sx + 1, sy + 1, sw - 2, 2);

      // Header row: SST#id + count/skip
      ctx.font = `600 ${compact ? 8 : 9.2}px ${FONT_MONO}`;
      ctx.fillStyle = t.ok ? PAL.ink : PAL.fault;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`SST#${t.id}`, sx + 5, sy + 5);

      if (sw >= 66) {
        ctx.font = `500 8px ${FONT_MONO}`;
        ctx.textAlign = "right";
        if (isSkipped && d.lastLevel !== 0) {
          ctx.fillStyle = PAL.ok;
          ctx.fillText("SKIP", sx + sw - 5, sy + 6);
        } else {
          ctx.fillStyle = t.tombs > 0 ? PAL.warn : PAL.muted;
          ctx.fillText(`${t.count}e${t.tombs > 0 ? `/${t.tombs}t` : ""}`, sx + sw - 5, sy + 6);
        }
      }

      // Key-Range Span bar [0..63]
      const barY = sy + (compact ? 17 : 20);
      const barW = Math.max(8, sw - 10);
      const barH = compact ? 5 : 6;
      ctx.fillStyle = PAL.bed;
      ctx.fillRect(sx + 5, barY, barW, barH);
      const f0 = t.minK / 63;
      const f1 = Math.max(f0 + 0.06, t.maxK / 63);
      ctx.fillStyle = cardCol;
      ctx.fillRect(sx + 5 + Math.round(f0 * barW), barY, Math.max(3, Math.round((f1 - f0) * barW)), barH);

      if (d.keyId >= t.minK && d.keyId <= t.maxK) {
        const kx = sx + 5 + Math.round((d.keyId / 63) * barW);
        ctx.fillStyle = PAL.signal;
        ctx.fillRect(kx - 1, barY - 2, 2, barH + 4);
      }

      // Key range text + CRC tag
      if (sh >= 46) {
        ctx.font = `500 ${compact ? 7.5 : 8.2}px ${FONT_MONO}`;
        ctx.fillStyle = PAL.secondary;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const rngTxt = `[${kName(t.minK)}..${kName(t.maxK)}]`;
        ctx.fillText(fitText(ctx, rngTxt, sw - (sw >= 115 ? 46 : 10)), sx + 5, barY + barH + 3);
        if (sw >= 115) {
          ctx.textAlign = "right";
          ctx.fillStyle = t.ok ? PAL.ok : PAL.fault;
          ctx.fillText(t.ok ? hex32(t.crc).slice(0, 6) : "BADCRC", sx + sw - 5, barY + barH + 3);
        }
      }

      // Mini Bloom-bit strip at bottom of SSTable
      if (sh >= 38) {
        const rowsB = sh >= 64 ? 2 : 1;
        const bx0 = sx + 5;
        const bStripH = rowsB * 4 - 1;
        const by0 = sy + sh - bStripH - 4;
        const cellW = barW / 32;
        for (let r = 0; r < rowsB; r++) {
          const word = (t.bloomWords && t.bloomWords[r]) || 0;
          for (let b = 0; b < 32; b++) {
            const on = (word & (1 << b)) !== 0;
            ctx.fillStyle = on ? (isSkipped ? PAL.ok : cardCol) : PAL.bed;
            ctx.fillRect(bx0 + b * cellW, by0 + r * 4, Math.max(1, cellW - 0.8), 2.5);
          }
        }
      }

      ctx.restore();
    }
  }

  // --- ANIMATED SMOOTH ORANGE LOOKUP CASCADE RAY ---
  if (cascadeWaypoints.length >= 2) {
    ctx.save();
    // Build smooth orthogonal+stepped segments with total arc length
    const pts = [];
    for (let i = 0; i < cascadeWaypoints.length; i++) {
      const cur = cascadeWaypoints[i];
      if (i > 0) {
        const prev = cascadeWaypoints[i - 1];
        const midY = (prev.y + cur.y) * 0.5;
        pts.push({ x: prev.x, y: midY });
        pts.push({ x: cur.x, y: midY });
      }
      pts.push(cur);
    }

    // Subtle full guide rail
    ctx.strokeStyle = "rgba(255,113,61,0.30)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    // Active crisp orange ray + animated travelling head
    let totalLen = 0;
    const segLens = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segLens.push(l);
      totalLen += l;
    }

    const headDist = totalLen * clamp(beamPhase, 0.08, 1);
    let acc = 0;
    let hx = pts[pts.length - 1].x;
    let hy = pts[pts.length - 1].y;

    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const sl = segLens[i - 1];
      if (acc + sl >= headDist) {
        const u = sl > 0 ? (headDist - acc) / sl : 1;
        hx = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u;
        hy = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u;
        ctx.lineTo(hx, hy);
        break;
      }
      ctx.lineTo(pts[i].x, pts[i].y);
      acc += sl;
    }
    ctx.stroke();

    // Start square pip & travelling beam head
    ctx.fillStyle = PAL.signal;
    ctx.fillRect(Math.round(pts[0].x) - 3, Math.round(pts[0].y) - 3, 6, 6);
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(Math.round(hx) - 3, Math.round(hy) - 3, 6, 6);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(hx) - 4.5, Math.round(hy) - 4.5, 9, 9);

    // Winning target reticle on destination SSTable
    if (winSstLayout) {
      const tx = winSstLayout.x + winSstLayout.w * 0.5;
      const ty = winSstLayout.y + winSstLayout.h * 0.5;
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(Math.round(tx) - 6.5, Math.round(ty) - 6.5, 13, 13);
    }
    ctx.restore();
  }

  // --- RIGHT TOP 54%: POINT LOOKUP CASCADE & CRC-32C AUDIT PLATE ---
  const audPlate = drawPlate(
    ctx,
    auditRect.x,
    auditRect.y,
    auditRect.w,
    auditRect.h,
    compact ? "LOOKUP AUDIT" : "POINT LOOKUP & CRC-32C AUDIT",
    `KEY ${kName(d.keyId)}`,
    PAL.signal
  );

  const apx = audPlate.x + 7;
  const apw = audPlate.w - 14;
  const stNames = ["MISS", "FOUND", "TOMB"];
  const stCols = [PAL.muted, PAL.ok, PAL.fault];
  const stIdx = clamp(d.lastLookup | 0, 0, 2);
  const tierStr = d.lastLevel === 0 ? "MEMTABLE" : d.lastLevel <= 3 ? `L${d.lastLevel - 1} SST` : "NONE";

  const vBoxH = compact ? 26 : 34;
  const vBoxY = audPlate.innerY + 6;
  ctx.fillStyle = hexAlpha(stCols[stIdx], 0.12);
  ctx.fillRect(apx, vBoxY, apw, vBoxH);
  ctx.strokeStyle = stCols[stIdx];
  ctx.lineWidth = 1;
  ctx.strokeRect(apx + 0.5, vBoxY + 0.5, apw - 1, vBoxH - 1);
  ctx.fillStyle = stCols[stIdx];
  ctx.fillRect(apx, vBoxY, 3, vBoxH);

  ctx.font = `600 ${compact ? 9.5 : 10.5}px ${FONT_MONO}`;
  ctx.fillStyle = stCols[stIdx];
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`${kName(d.keyId)} · ${stNames[stIdx]}`, apx + 8, vBoxY + (compact ? 9 : 11));

  ctx.font = `500 ${compact ? 8 : 8.8}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(
    fitText(ctx, `TIER ${tierStr} · VAL=${stIdx === 1 ? d.lastVal : "—"}`, apw - 12),
    apx + 8,
    vBoxY + (compact ? 19 : 24)
  );

  const auditRows = [
    ["SEQ #", `#${d.seq}`, PAL.info],
    ["LIVE KEYS", `${d.liveKeys}`, PAL.ink],
    ["COMPACTIONS", `${d.compactions}`, PAL.warn],
    ["TOMBS GC'D", `${d.gcTombs}`, PAL.ok],
    ["BLOOM SKIP", `${(d.bloomRatio * 100).toFixed(1)}%`, PAL.ok],
    ["CRC-32C", d.crcOk ? "VERIFIED" : "FAULT!", d.crcOk ? PAL.ok : PAL.fault],
  ];
  const rowAreaY = vBoxY + vBoxH + 6;
  const rowAreaH = Math.max(20, audPlate.y + audPlate.h - rowAreaY - 5);
  const maxRows = Math.min(auditRows.length, Math.max(3, Math.floor(rowAreaH / (compact ? 14 : 17))));
  const rowStep = rowAreaH / maxRows;

  for (let i = 0; i < maxRows; i++) {
    const [rk, rv, rc] = auditRows[i];
    const ry = rowAreaY + i * rowStep + rowStep * 0.5;
    if (i > 0) {
      ctx.strokeStyle = "rgba(48,53,57,0.45)";
      ctx.beginPath();
      ctx.moveTo(apx, px(rowAreaY + i * rowStep));
      ctx.lineTo(apx + apw, px(rowAreaY + i * rowStep));
      ctx.stroke();
    }
    ctx.font = `500 ${compact ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(rk, apx, ry);
    ctx.fillStyle = rc;
    ctx.font = `600 ${compact ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(rv, apx + apw, ry);
  }

  // --- RIGHT BOTTOM 46%: LEVEL WRITE-AMP & BLOOM NEGATIVE-SKIP BAR CHART ---
  const barPlate = drawPlate(
    ctx,
    barsRect.x,
    barsRect.y,
    barsRect.w,
    barsRect.h,
    compact ? "WA & BLOOM SKIP" : "WRITE-AMP & BLOOM SKIP",
    `WA ${d.writeAmp.toFixed(2)}×`,
    PAL.signal
  );

  const bpx = barPlate.x + 7;
  const bpw = barPlate.w - 14;
  const skipY = barPlate.innerY + 7;

  // Bloom negative skip meter
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ok;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(compact ? "BLOOM SKIP" : "BLOOM NEG-SKIP", bpx, skipY);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.ink;
  ctx.fillText(`${(d.bloomRatio * 100).toFixed(1)}%`, bpx + bpw, skipY);

  const gaugeY = skipY + 13;
  const gaugeH = compact ? 8 : 10;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(bpx, gaugeY, bpw, gaugeH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(bpx + 0.5, gaugeY + 0.5, bpw - 1, gaugeH - 1);
  ctx.fillStyle = PAL.ok;
  ctx.fillRect(bpx + 1, gaugeY + 1, Math.max(2, Math.round((bpw - 2) * clamp(d.bloomRatio, 0, 1))), gaugeH - 2);

  // Per-level occupancy / write-amp bars
  const lvlCounts = [d.mem.length, 0, 0, 0];
  for (const t of d.ssts) lvlCounts[clamp(t.level, 0, 2) + 1] += t.count;
  const maxCnt = Math.max(12, ...lvlCounts);
  const bNames = ["MEM", "L0", "L1", "L2"];
  const bCols = [PAL.signal, PAL.warn, PAL.info, PAL.ok];
  const chartY = gaugeY + gaugeH + 10;
  const chartH = Math.max(40, barPlate.y + barPlate.h - chartY - 6);
  const bStep = chartH / 4;
  const lblColW = 28;
  const valColW = compact ? 24 : 34;
  const trackW = Math.max(20, bpw - lblColW - valColW - 6);

  for (let i = 0; i < 4; i++) {
    const y = chartY + i * bStep;
    const bh = Math.max(6, Math.min(11, Math.floor(bStep - 6)));
    const midY = y + bStep * 0.5;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = bCols[i];
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(bNames[i], bpx, midY);

    const tx = bpx + lblColW;
    const ty = Math.round(midY - bh * 0.5);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(tx, ty, trackW, bh);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(tx + 0.5, ty + 0.5, trackW - 1, bh - 1);
    const fw = Math.round((trackW - 2) * clamp(lvlCounts[i] / maxCnt, 0, 1));
    if (fw > 0) {
      ctx.fillStyle = bCols[i];
      ctx.fillRect(tx + 1, ty + 1, Math.max(2, fw), bh - 2);
    }

    ctx.fillStyle = PAL.secondary;
    ctx.font = `500 8.2px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`${lvlCounts[i]}r`, bpx + bpw, midY);
  }

  // Hover tooltip on SSTable
  if (hovSst && ptr) {
    const t = hovSst.t;
    drawTooltip(ctx, lsmPlate, ptr.x, ptr.y, [
      `SST#${t.id} · L${hovSst.lv} · ${t.ok ? "CRC OK" : "CRC FAULT"}`,
      `RANGE [${kName(t.minK)}..${kName(t.maxK)}]`,
      `ENTRIES ${t.count} · TOMBS ${t.tombs}`,
      `CRC32C 0x${hex32(t.crc)}`,
    ]);
  }

  ctx.restore();
  return { memHits, sstHits };
}

// ============================================================================
// MODE 1: PROBABILISTIC SKETCHES (BLOOM 32x8, HLL++, CMS, QUANTILES, MINHASH)
// ============================================================================
function normalizeSketchState(s) {
  // 256 visible Bloom bits (32x8)
  const bits = new Uint8Array(256);
  let setCount = 0;
  if (s.bloomBits && s.bloomBits.length >= 256) {
    for (let i = 0; i < 256; i++) {
      bits[i] = s.bloomBits[i] ? 1 : 0;
      setCount += bits[i];
    }
  } else if (s.bloomWords && s.bloomWords.length >= 8) {
    // Support either 8 words (256 bits) or 64 words (2048 bits folded OR-wise into 256 cells)
    const words = s.bloomWords;
    if (words.length >= 64) {
      for (let i = 0; i < 256; i++) {
        const bit = i * 8;
        const on = (words[bit >> 5] & (1 << (bit & 31))) !== 0 ? 1 : 0;
        bits[i] = on;
        setCount += on;
      }
    } else {
      for (let i = 0; i < 256; i++) {
        const on = (words[i >> 5] & (1 << (i & 31))) !== 0 ? 1 : 0;
        bits[i] = on;
        setCount += on;
      }
    }
  } else {
    for (let i = 0; i < 256; i++) {
      const on = (mix32(i * 2654435761 + 19) & 15) < 6 ? 1 : 0;
      bits[i] = on;
      setCount += on;
    }
  }

  const probed = new Set();
  if (Array.isArray(s.bloomProbed) || Array.isArray(s.probedBits)) {
    for (const idx of (s.bloomProbed || s.probedBits)) probed.add(((idx | 0) % 256 + 256) % 256);
  } else {
    const pk = Number(s.probeKey ?? 17) | 0;
    for (let k = 0; k < 4; k++) {
      probed.add(mix32(pk * 0x9e3779b1 + k * 0x85ebca6b) & 255);
    }
  }

  const bloomFill = Number.isFinite(s.bloomFill) ? s.bloomFill : setCount / 256;
  const bloomFpTh = Number.isFinite(s.bloomFpTh) ? s.bloomFpTh : Math.pow(clamp(bloomFill, 0, 1), 4);
  const bloomFpObs = Number.isFinite(s.bloomFpObs) ? s.bloomFpObs : bloomFpTh * 0.92;

  // HLL++ registers
  let hllRegs;
  if ((Array.isArray(s.hll) || s.hll instanceof Uint8Array) && s.hll.length >= 16) {
    hllRegs = s.hll;
  } else if ((Array.isArray(s.hllRegs) || s.hllRegs instanceof Uint8Array) && s.hllRegs.length >= 16) {
    hllRegs = s.hllRegs;
  } else {
    hllRegs = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const h = mix32(i * 7919 + 41);
      hllRegs[i] = clamp((h & 7) + ((h >>> 8) & 3) - 1, 0, 11);
    }
  }
  const trueDistinct = Number.isFinite(s.trueDistinct) ? s.trueDistinct : 312;
  const hllEst = Number.isFinite(s.hllEst) ? s.hllEst : 306.4;
  const hllErrPct = Number.isFinite(s.hllErrPct)
    ? s.hllErrPct
    : (trueDistinct > 0 ? (Math.abs(hllEst - trueDistinct) / trueDistinct) * 100 : 0);

  // CMS 4-row grid (4 x 32)
  const cmsCols = 32;
  const cms = new Float32Array(4 * cmsCols);
  if (s.cms && s.cms.length >= 4 * 16) {
    const srcCols = Math.floor(s.cms.length / 4);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < cmsCols; c++) {
        const sc = Math.floor((c / cmsCols) * srcCols);
        cms[r * cmsCols + c] = Number(s.cms[r * srcCols + sc]) || 0;
      }
    }
  } else if (Array.isArray(s.cmsGrid) && s.cmsGrid.length >= 4) {
    for (let r = 0; r < 4; r++) {
      const row = s.cmsGrid[r] || [];
      const srcCols = Math.max(1, row.length);
      for (let c = 0; c < cmsCols; c++) {
        cms[r * cmsCols + c] = Number(row[Math.floor((c / cmsCols) * srcCols)]) || 0;
      }
    }
  } else {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < cmsCols; c++) {
        const h = mix32(r * 131 + c * 997 + 13);
        const spike = (c === (r * 7 + 5) % cmsCols || c === (r * 11 + 19) % cmsCols) ? 38 : 0;
        cms[r * cmsCols + c] = ((h & 15) + spike) * (1 + ((h >>> 6) & 3) * 0.2);
      }
    }
  }
  const cmsConserv = s.cmsConserv !== undefined ? Boolean(s.cmsConserv) : true;
  const cmsAvgErr = Number.isFinite(s.cmsAvgErr) ? s.cmsAvgErr : (cmsConserv ? 0.65 : 2.85);

  let topK = [];
  if (Array.isArray(s.topK) && s.topK.length) {
    topK = s.topK.slice(0, 6).map((e, i) => ({
      id: e.id ?? i + 1,
      tru: e.tru ?? e.trueCount ?? 10,
      est: e.est ?? e.estCount ?? 11,
    }));
  } else if (s.topRaw && s.topRaw.length >= 16) {
    for (let i = 0; i < 6; i++) {
      topK.push({ id: s.topRaw[i * 4], tru: s.topRaw[i * 4 + 1], est: s.topRaw[i * 4 + 2] });
    }
  } else {
    topK = [
      { id: 1, tru: 84, est: 85 },
      { id: 2, tru: 52, est: 54 },
      { id: 3, tru: 37, est: 38 },
      { id: 4, tru: 26, est: 29 },
      { id: 5, tru: 19, est: 21 },
    ];
  }

  // Quantiles histogram (32 or 64 buckets) + P50/P95/P99
  let qHist;
  if ((Array.isArray(s.qHist) || s.qHist instanceof Uint32Array || s.qHist instanceof Float32Array) && s.qHist.length >= 16) {
    qHist = s.qHist;
  } else {
    qHist = new Float32Array(48);
    for (let i = 0; i < 48; i++) {
      const u = i / 47;
      const body = Math.exp(-Math.pow((u - 0.24) / 0.14, 2)) * 42;
      const tail = Math.exp(-Math.pow((u - 0.78) / 0.11, 2)) * 12;
      qHist[i] = Math.max(1, body + tail + ((mix32(i + 7) & 3)));
    }
  }
  const q50 = Number.isFinite(s.q50) ? s.q50 : 24.0;
  const q95 = Number.isFinite(s.q95) ? s.q95 : 68.0;
  const q99 = Number.isFinite(s.q99) ? s.q99 : 86.0;

  // MinHash k=32 matches
  const mhMatches = new Uint8Array(32);
  let matchCnt = 0;
  if (s.minHashA && s.minHashB && s.minHashA.length >= 32 && s.minHashB.length >= 32) {
    for (let i = 0; i < 32; i++) {
      mhMatches[i] = s.minHashA[i] === s.minHashB[i] ? 1 : 0;
      matchCnt += mhMatches[i];
    }
  } else if (s.minHashMatches && s.minHashMatches.length >= 32) {
    for (let i = 0; i < 32; i++) {
      mhMatches[i] = s.minHashMatches[i] ? 1 : 0;
      matchCnt += mhMatches[i];
    }
  } else {
    for (let i = 0; i < 32; i++) {
      mhMatches[i] = (mix32(i * 4099 + 3) & 7) < 4 ? 1 : 0;
      matchCnt += mhMatches[i];
    }
  }
  const mhEst = Number.isFinite(s.mhEst) ? s.mhEst : matchCnt / 32;
  const mhTrue = Number.isFinite(s.mhTrue) ? s.mhTrue : 0.5;
  const totalObs = Number.isFinite(s.totalObs) ? s.totalObs : 1024;

  return {
    bits, probed, bloomFill, bloomFpObs, bloomFpTh,
    hllRegs, trueDistinct, hllEst, hllErrPct,
    cms, cmsCols, cmsConserv, cmsAvgErr, topK,
    qHist, q50, q95, q99,
    mhMatches, mhEst, mhTrue, totalObs,
  };
}

export function drawSketchStage(ctx, w, h, state = {}) {
  const s = state || {};
  const d = normalizeSketchState(s);
  const ptr = getPointer(s);
  const compact = w < 540;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const topY = drawHeaderBar(
    ctx,
    w,
    compact ? "02 SKETCHES" : "02 SKETCHES · BLOOM · HLL++ · COUNT-MIN · QUANTILES · MINHASH",
    [
      { text: `OBS ${d.totalObs}`, color: PAL.secondary },
      { text: `HLL ${d.hllErrPct.toFixed(1)}%`, color: d.hllErrPct < 8 ? PAL.ok : PAL.warn },
      { text: d.cmsConserv ? "CMS CONSERV" : "CMS STD", color: d.cmsConserv ? PAL.ok : PAL.warn, border: d.cmsConserv ? PAL.ok : PAL.warn },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);

  const topH = Math.floor((bodyH - gap) * 0.52);
  const botY = bodyY + topH + gap;
  const botH = Math.max(80, bodyH - topH - gap);

  const tlW = Math.floor((bodyW - gap) * 0.56);
  const trX = pad + tlW + gap;
  const trW = bodyW - tlW - gap;

  const blW = Math.floor((bodyW - gap) * 0.54);
  const brX = pad + blW + gap;
  const brW = bodyW - blW - gap;

  // --- TOP-LEFT 56%: INTERACTIVE 32x8 BLOOM FILTER BIT-MATRIX ---
  const bloomPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    tlW,
    topH,
    compact ? "BLOOM 32×8" : "BLOOM FILTER 32×8 BIT-MATRIX (k=4)",
    `FILL ${(d.bloomFill * 100).toFixed(1)}%`,
    PAL.info
  );

  const bPad = 7;
  const fpStripH = compact ? 30 : 34;
  const bloomRect = {
    x: bloomPlate.x + bPad,
    y: bloomPlate.innerY + bPad,
    w: Math.max(32, bloomPlate.w - bPad * 2),
    h: Math.max(24, bloomPlate.innerH - bPad * 2 - fpStripH - 6),
  };

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(bloomRect.x, bloomRect.y, bloomRect.w, bloomRect.h);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(bloomRect.x + 0.5, bloomRect.y + 0.5, bloomRect.w - 1, bloomRect.h - 1);

  const bCols = 32;
  const bRows = 8;
  const cellW = (bloomRect.w - 2) / bCols;
  const cellH = (bloomRect.h - 2) / bRows;
  let hovBit = -1;

  for (let i = 0; i < 256; i++) {
    const c = i % bCols;
    const r = Math.floor(i / bCols);
    const cx = bloomRect.x + 1 + c * cellW;
    const cy = bloomRect.y + 1 + r * cellH;
    const cw = Math.max(1.5, cellW - 1);
    const ch = Math.max(1.5, cellH - 1);
    const isProbed = d.probed.has(i);
    const isOn = d.bits[i] === 1;

    ctx.fillStyle = isProbed ? PAL.signal : isOn ? PAL.info : PAL.face;
    ctx.fillRect(cx + 0.5, cy + 0.5, cw, ch);
    if (isProbed) {
      ctx.strokeStyle = PAL.focus;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(cx) + 0.5, Math.round(cy) + 0.5, Math.max(2, Math.round(cw)), Math.max(2, Math.round(ch)));
    }
  }

  if (inRect(ptr, bloomRect)) {
    const hc = clamp(Math.floor((ptr.x - bloomRect.x - 1) / cellW), 0, bCols - 1);
    const hr = clamp(Math.floor((ptr.y - bloomRect.y - 1) / cellH), 0, bRows - 1);
    hovBit = hr * bCols + hc;
    const hx = bloomRect.x + 1 + hc * cellW;
    const hy = bloomRect.y + 1 + hr * cellH;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(hx) + 0.5, Math.round(hy) + 0.5, Math.max(2, Math.round(cellW - 1)), Math.max(2, Math.round(cellH - 1)));
  }

  // Empirical vs Theoretical FP rate strip
  const fpY = bloomRect.y + bloomRect.h + 6;
  const fpW = bloomRect.w;
  ctx.font = `500 ${compact ? 7.8 : 8.5}px ${FONT_MONO}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.signal;
  ctx.fillText(`OBS FP ${(d.bloomFpObs * 100).toFixed(2)}%`, bloomRect.x, fpY);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.info;
  ctx.fillText(`TH ${(d.bloomFpTh * 100).toFixed(2)}%`, bloomRect.x + fpW, fpY);

  const fpBarY = fpY + 12;
  const fpScale = Math.max(0.15, d.bloomFpObs, d.bloomFpTh) * 1.25;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(bloomRect.x, fpBarY, fpW, 6);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(bloomRect.x, fpBarY, Math.max(2, Math.round(fpW * clamp(d.bloomFpObs / fpScale, 0, 1))), 6);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(bloomRect.x, fpBarY + 8, fpW, 5);
  ctx.fillStyle = PAL.info;
  ctx.fillRect(bloomRect.x, fpBarY + 8, Math.max(2, Math.round(fpW * clamp(d.bloomFpTh / fpScale, 0, 1))), 5);

  // --- TOP-RIGHT 44%: HYPERLOGLOG++ REGISTER SPECTRUM ---
  const hllPlate = drawPlate(
    ctx,
    trX,
    bodyY,
    trW,
    topH,
    compact ? "HLL++ REG" : "HYPERLOGLOG++ REGISTER SPECTRUM",
    `ERR ${d.hllErrPct.toFixed(1)}%`,
    d.hllErrPct < 8 ? PAL.ok : PAL.warn
  );

  // TRUE vs EST DISTINCT & % ERR strip
  const hsY = hllPlate.innerY + 5;
  const hsX = hllPlate.x + 7;
  const hsW = hllPlate.w - 14;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(hsX, hsY, hsW, 18);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(hsX + 0.5, hsY + 0.5, hsW - 1, 17);
  ctx.font = `600 ${compact ? 7.8 : 8.8}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.info;
  ctx.fillText(compact ? `T:${d.trueDistinct} E:${d.hllEst.toFixed(0)}` : `TRUE ${d.trueDistinct} · EST ${d.hllEst.toFixed(1)}`, hsX + 5, hsY + 9.5);
  ctx.textAlign = "right";
  ctx.fillStyle = d.hllErrPct < 8 ? PAL.ok : PAL.warn;
  ctx.fillText(`${d.hllErrPct.toFixed(1)}%`, hsX + hsW - 5, hsY + 9.5);

  const hllRect = {
    x: hllPlate.x + (compact ? 22 : 28),
    y: hsY + 23,
    w: Math.max(30, hllPlate.w - (compact ? 29 : 36)),
    h: Math.max(24, hllPlate.y + hllPlate.h - (hsY + 23) - 16),
  };
  drawGrid(ctx, hllRect, 4, 4);

  const nBars = compact ? 32 : Math.min(64, d.hllRegs.length);
  const stride = d.hllRegs.length / nBars;
  let maxRho = 8;
  let sumRho = 0;
  const binned = new Float32Array(nBars);
  for (let i = 0; i < nBars; i++) {
    const start = Math.floor(i * stride);
    const end = Math.max(start + 1, Math.floor((i + 1) * stride));
    let mv = 0;
    for (let k = start; k < end; k++) if (d.hllRegs[k] > mv) mv = d.hllRegs[k];
    binned[i] = mv;
    sumRho += mv;
    if (mv > maxRho) maxRho = mv;
  }
  const meanRho = sumRho / nBars;

  // Y-axis ticks
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(String(maxRho), hllRect.x - 4, hllRect.y + 3);
  ctx.fillText(String(Math.round(maxRho * 0.5)), hllRect.x - 4, hllRect.y + hllRect.h * 0.5);
  ctx.fillText("0", hllRect.x - 4, hllRect.y + hllRect.h - 2);

  const hBarW = hllRect.w / nBars;
  for (let i = 0; i < nBars; i++) {
    const v = binned[i];
    const bh = Math.round((v / maxRho) * (hllRect.h - 4));
    const bx = hllRect.x + i * hBarW;
    ctx.fillStyle = v >= maxRho * 0.72 ? PAL.signal : v >= maxRho * 0.42 ? PAL.ok : PAL.info;
    ctx.fillRect(bx + 0.5, hllRect.y + hllRect.h - bh, Math.max(1.5, hBarW - 1), bh);
  }

  // Mean rho dashed hairline
  const meanY = hllRect.y + hllRect.h - (meanRho / maxRho) * (hllRect.h - 4);
  ctx.save();
  ctx.strokeStyle = PAL.warn;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(hllRect.x, px(meanY));
  ctx.lineTo(hllRect.x + hllRect.w, px(meanY));
  ctx.stroke();
  ctx.restore();

  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("REG 0", hllRect.x, hllRect.y + hllRect.h + 3);
  ctx.textAlign = "right";
  ctx.fillText(`μ=${meanRho.toFixed(1)} · #${d.hllRegs.length}`, hllRect.x + hllRect.w, hllRect.y + hllRect.h + 3);

  // --- BOTTOM-LEFT 54%: COUNT-MIN SKETCH 4-ROW HEATMAP + TOP-K HEAVY HITTERS ---
  const cmsPlate = drawPlate(
    ctx,
    pad,
    botY,
    blW,
    botH,
    compact ? "CMS + TOP-K" : "COUNT-MIN SKETCH 4-ROW HEATMAP + TOP-K",
    `ERR +${d.cmsAvgErr.toFixed(2)}`,
    d.cmsConserv ? PAL.ok : PAL.warn
  );

  const cLblW = 18;
  const heatH = Math.max(36, Math.floor((cmsPlate.innerH - 18) * 0.42));
  const cmsRect = {
    x: cmsPlate.x + 7 + cLblW,
    y: cmsPlate.innerY + 6,
    w: Math.max(32, cmsPlate.w - 14 - cLblW),
    h: heatH,
  };

  let cmsMax = 1;
  for (let i = 0; i < d.cms.length; i++) if (d.cms[i] > cmsMax) cmsMax = d.cms[i];

  const cW = cmsRect.w / d.cmsCols;
  const cH = cmsRect.h / 4;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`h${r}`, cmsRect.x - 4, cmsRect.y + (r + 0.5) * cH);
    for (let c = 0; c < d.cmsCols; c++) {
      const val = d.cms[r * d.cmsCols + c];
      ctx.fillStyle = fieldColor(val / cmsMax);
      ctx.fillRect(cmsRect.x + c * cW + 0.5, cmsRect.y + r * cH + 0.5, Math.max(1.5, cW - 1), Math.max(2, cH - 1));
    }
  }
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(cmsRect.x + 0.5, cmsRect.y + 0.5, cmsRect.w - 1, cmsRect.h - 1);

  let hovCms = null;
  if (inRect(ptr, cmsRect)) {
    const hc = clamp(Math.floor((ptr.x - cmsRect.x) / cW), 0, d.cmsCols - 1);
    const hr = clamp(Math.floor((ptr.y - cmsRect.y) / cH), 0, 3);
    hovCms = { r: hr, c: hc, val: d.cms[hr * d.cmsCols + hc] };
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(Math.round(cmsRect.x + hc * cW) + 0.5, Math.round(cmsRect.y + hr * cH) + 0.5, Math.max(2, Math.round(cW - 1)), Math.max(2, Math.round(cH - 1)));
  }

  // Top-K Heavy Hitters bars below heatmap
  const tkY = cmsRect.y + cmsRect.h + 8;
  const tkH = Math.max(24, cmsPlate.y + cmsPlate.h - tkY - 6);
  const tkRows = Math.min(d.topK.length, Math.max(3, Math.floor(tkH / 16)));
  const tkStep = tkH / tkRows;
  let tkMax = 1;
  for (let i = 0; i < tkRows; i++) tkMax = Math.max(tkMax, d.topK[i].est, d.topK[i].tru);

  const idW = compact ? 28 : 38;
  const numW = compact ? 38 : 54;
  const barTrackX = cmsPlate.x + 7 + idW;
  const barTrackW = Math.max(20, cmsPlate.w - 14 - idW - numW - 4);

  for (let i = 0; i < tkRows; i++) {
    const item = d.topK[i];
    const ry = tkY + i * tkStep;
    const mid = ry + tkStep * 0.5;
    const bh = Math.max(6, Math.min(10, Math.floor(tkStep - 5)));

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = i === 0 ? PAL.signal : PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`#${String(item.id).padStart(2, "0")}`, cmsPlate.x + 7, mid);

    const by0 = Math.round(mid - bh * 0.5);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(barTrackX, by0, barTrackW, bh);
    // Estimate bar (amber overshoot)
    const estW = Math.round(barTrackW * clamp(item.est / tkMax, 0, 1));
    ctx.fillStyle = item.est > item.tru ? PAL.warn : PAL.ok;
    ctx.fillRect(barTrackX, by0, Math.max(2, estW), bh);
    // True count bar (ok green core)
    const truW = Math.round(barTrackW * clamp(item.tru / tkMax, 0, 1));
    ctx.fillStyle = PAL.ok;
    ctx.fillRect(barTrackX, by0 + 1, Math.max(2, truW), Math.max(2, bh - 2));

    ctx.font = `500 7.8px ${FONT_MONO}`;
    ctx.fillStyle = item.est > item.tru ? PAL.warn : PAL.ok;
    ctx.textAlign = "right";
    ctx.fillText(`${item.tru}/${item.est}`, cmsPlate.x + cmsPlate.w - 7, mid);
  }

  // --- BOTTOM-RIGHT 46%: STREAMING QUANTILES (P50/P95/P99) + MINHASH JACCARD ---
  const qPlate = drawPlate(
    ctx,
    brX,
    botY,
    brW,
    botH,
    compact ? "QUANTILES + MINHASH" : "QUANTILES (P50/P95/P99) & MINHASH",
    `J=${d.mhEst.toFixed(2)}`,
    PAL.ok
  );

  const qPad = 7;
  const mhH = compact ? 42 : 48;
  const qRect = {
    x: qPlate.x + qPad,
    y: qPlate.innerY + 14,
    w: Math.max(30, qPlate.w - qPad * 2),
    h: Math.max(28, qPlate.innerH - mhH - 22),
  };
  drawGrid(ctx, qRect, 4, 3);

  let qMax = 1;
  for (let i = 0; i < d.qHist.length; i++) if (d.qHist[i] > qMax) qMax = d.qHist[i];
  const qBw = qRect.w / d.qHist.length;
  for (let i = 0; i < d.qHist.length; i++) {
    const bh = Math.round((d.qHist[i] / qMax) * (qRect.h - 4));
    const ms = (i / Math.max(1, d.qHist.length - 1)) * 100;
    ctx.fillStyle = ms >= d.q95 ? PAL.fault : PAL.info;
    ctx.fillRect(qRect.x + i * qBw + 0.5, qRect.y + qRect.h - bh, Math.max(1.2, qBw - 0.8), bh);
  }

  // P50 / P95 / P99 dashed vertical lines with non-overlapping top labels
  const markers = [
    { val: d.q50, col: PAL.ok, lbl: `P50:${Math.round(d.q50)}` },
    { val: d.q95, col: PAL.warn, lbl: `P95:${Math.round(d.q95)}` },
    { val: d.q99, col: PAL.signal, lbl: `P99:${Math.round(d.q99)}` },
  ];
  let lastLblRight = qRect.x - 10;
  ctx.font = `600 ${compact ? 7.4 : 8.2}px ${FONT_MONO}`;
  for (const mk of markers) {
    const mx = qRect.x + clamp(mk.val / 100, 0, 1) * qRect.w;
    ctx.save();
    ctx.strokeStyle = mk.col;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(px(mx), qRect.y);
    ctx.lineTo(px(mx), qRect.y + qRect.h);
    ctx.stroke();
    ctx.restore();

    const tw = Math.ceil(ctx.measureText(mk.lbl).width);
    const lx = clamp(mx - tw * 0.5, Math.max(qRect.x, lastLblRight + 4), qRect.x + qRect.w - tw);
    if (lx >= lastLblRight + 2) {
      ctx.fillStyle = mk.col;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(mk.lbl, lx, qRect.y - 2);
      lastLblRight = lx + tw;
    }
  }

  // MinHash Jaccard Similarity Plate
  const mhY = qRect.y + qRect.h + 10;
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(qPlate.x + 1, px(mhY - 4));
  ctx.lineTo(qPlate.x + qPlate.w - 1, px(mhY - 4));
  ctx.stroke();

  ctx.font = `600 ${compact ? 7.8 : 8.5}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(compact ? "MINHASH k=32" : "MINHASH JACCARD (k=32)", qRect.x, mhY);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.ok;
  ctx.fillText(`EST ${d.mhEst.toFixed(2)} / TR ${d.mhTrue.toFixed(2)}`, qRect.x + qRect.w, mhY);

  const stripY = mhY + 13;
  const stripH = Math.max(10, Math.min(18, qPlate.y + qPlate.h - stripY - 6));
  const swCell = qRect.w / 32;
  for (let i = 0; i < 32; i++) {
    const eq = d.mhMatches[i] === 1;
    ctx.fillStyle = eq ? PAL.ok : PAL.face;
    ctx.fillRect(qRect.x + i * swCell + 0.5, stripY, Math.max(1.5, swCell - 1), stripH);
    ctx.strokeStyle = eq ? PAL.ok : PAL.rule;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(Math.round(qRect.x + i * swCell) + 0.5, stripY + 0.5, Math.max(1, Math.round(swCell - 1)), stripH - 1);
  }

  // Hover tooltips (drawn last above plates)
  if (hovBit >= 0 && ptr) {
    drawTooltip(ctx, bloomPlate, ptr.x, ptr.y, [
      `BLOOM BIT #${hovBit} [${Math.floor(hovBit / 32)},${hovBit % 32}]`,
      `STATE ${d.bits[hovBit] ? "SET (1)" : "CLEAR (0)"}${d.probed.has(hovBit) ? " · PROBED" : ""}`,
      `FILL ${(d.bloomFill * 100).toFixed(1)}% · FP ${(d.bloomFpObs * 100).toFixed(2)}%`,
    ]);
  } else if (hovCms && ptr) {
    drawTooltip(ctx, cmsPlate, ptr.x, ptr.y, [
      `CMS ROW h${hovCms.r} · BUCKET #${hovCms.c}`,
      `COUNT ${hovCms.val.toFixed(1)}`,
      `MODE ${d.cmsConserv ? "CONSERVATIVE" : "STANDARD"}`,
    ]);
  }

  ctx.restore();
  return { bloomRect, cmsRect };
}

// ============================================================================
// MODE 2: INTERACTIVE CONSISTENT / MAGLEV / JUMP HASH RING
// ============================================================================
function normalizeRingState(s) {
  let nodes = [];
  if (Array.isArray(s.nodes) && s.nodes.length) {
    nodes = s.nodes.slice(0, 8).map((n, i) => ({
      id: n.id ?? i,
      active: n.active !== undefined ? Boolean(n.active) : true,
      healthy: n.healthy !== undefined ? Boolean(n.healthy) : true,
      zone: typeof n.zone === "string" ? n.zone : ZONES[(n.zone ?? i) % 3],
      ringLoad: Number(n.ringLoad ?? n.ring ?? 32),
      maglevLoad: Number(n.maglevLoad ?? n.maglev ?? 31),
      jumpLoad: Number(n.jumpLoad ?? n.jump ?? 32),
    }));
  } else if (s.nodesRaw && s.nodesRaw.length >= 64) {
    for (let i = 0; i < 8; i++) {
      const o = i * 8;
      nodes.push({
        id: i,
        active: s.nodesRaw[o] !== 0,
        healthy: s.nodesRaw[o + 1] !== 0,
        zone: ZONES[s.nodesRaw[o + 2] % 3],
        ringLoad: s.nodesRaw[o + 4],
        maglevLoad: s.nodesRaw[o + 5],
        jumpLoad: s.nodesRaw[o + 6],
      });
    }
  } else {
    const loads = [
      [42, 42, 43], [39, 42, 41], [0, 0, 0], [46, 42, 44],
      [41, 41, 42], [44, 42, 43], [44, 42, 43], [0, 0, 0],
    ];
    for (let i = 0; i < 8; i++) {
      nodes.push({
        id: i,
        active: i < 7,
        healthy: i < 7 && i !== 2,
        zone: ZONES[i % 3],
        ringLoad: loads[i][0],
        maglevLoad: loads[i][1],
        jumpLoad: loads[i][2],
      });
    }
  }
  while (nodes.length < 8) {
    const i = nodes.length;
    nodes.push({ id: i, active: false, healthy: false, zone: ZONES[i % 3], ringLoad: 0, maglevLoad: 0, jumpLoad: 0 });
  }

  let vnodes = [];
  if (Array.isArray(s.vnodes) && s.vnodes.length) {
    vnodes = s.vnodes.map((v) => ({ hash: (v.hash >>> 0), node: (v.node ?? 0) & 7 }));
  } else if (s.pointsRaw && s.totalPts > 0) {
    for (let i = 0; i < s.totalPts; i++) {
      vnodes.push({ hash: s.pointsRaw[i * 3] >>> 0, node: s.pointsRaw[i * 3 + 1] & 7 });
    }
  } else {
    const perNode = clamp(Number(s.vnodesPerNode ?? 10) | 0, 4, 24);
    for (const nd of nodes) {
      if (!nd.active || !nd.healthy) continue;
      for (let v = 0; v < perNode; v++) {
        vnodes.push({ hash: mix32((nd.id + 1) * 0x9e3779b1 + v * 0x85ebca6b), node: nd.id });
      }
    }
  }
  vnodes.sort((a, b) => a.hash - b.hash);

  const selNode = clamp(Number(s.selNode ?? s.selectedNode ?? s.targetNode ?? 0) | 0, 0, 7);
  const probeKey = clamp(Number(s.probeKey ?? 42) | 0, 0, 255);
  const probeHash = Number.isFinite(s.probeHash)
    ? (s.probeHash >>> 0)
    : mix32((Math.imul(probeKey, 2654435761) + 0x243f6a88) >>> 0);

  let replicas = Array.isArray(s.replicas || s.repls) ? (s.replicas || s.repls).filter((r) => r >= 0 && r < 8) : [];
  if (replicas.length === 0) {
    const usedZones = new Set();
    const healthy = nodes.filter((n) => n.active && n.healthy);
    for (const v of vnodes) {
      if (v.hash >= probeHash) {
        const nd = nodes[v.node];
        if (nd && nd.active && nd.healthy && !usedZones.has(nd.zone) && !replicas.includes(nd.id)) {
          replicas.push(nd.id);
          usedZones.add(nd.zone);
          if (replicas.length === 3) break;
        }
      }
    }
    for (const nd of healthy) {
      if (replicas.length >= 3) break;
      if (!usedZones.has(nd.zone) && !replicas.includes(nd.id)) {
        replicas.push(nd.id);
        usedZones.add(nd.zone);
      }
    }
  }

  const healthyCnt = nodes.filter((n) => n.active && n.healthy).length;
  const activeCnt = nodes.filter((n) => n.active).length;
  const zoneSet = new Set(replicas.map((id) => nodes[id]?.zone));
  const zoneOk = s.zoneOk !== undefined ? Boolean(s.zoneOk) : zoneSet.size >= 3;

  const ringChurn = Number.isFinite(s.ringChurn) ? s.ringChurn : 15.6;
  const maglevChurn = Number.isFinite(s.maglevChurn) ? s.maglevChurn : 14.3;
  const jumpChurn = Number.isFinite(s.jumpChurn) ? s.jumpChurn : 14.1;
  const ringCv = Number.isFinite(s.ringCv) ? s.ringCv : 7.4;
  const maglevCv = Number.isFinite(s.maglevCv) ? s.maglevCv : 1.1;
  const jumpCv = Number.isFinite(s.jumpCv) ? s.jumpCv : 3.2;
  const jumpMonoOk = s.jumpMonoOk !== undefined ? Boolean(s.jumpMonoOk) : true;

  // Churn chords
  let chords = [];
  if (Array.isArray(s.churnChords)) {
    chords = s.churnChords.slice(0, 24);
  } else if (s.baseRing && s.baseRing.length >= 256 && vnodes.length > 0) {
    const findOwner = (h) => {
      let lo = 0, hi = vnodes.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (vnodes[mid].hash < h) lo = mid + 1;
        else hi = mid;
      }
      return vnodes[lo >= vnodes.length ? 0 : lo].node;
    };
    for (let ki = 0; ki < 256 && chords.length < 18; ki += 3) {
      const kh = mix32((Math.imul(ki, 2654435761) + 0x243f6a88) >>> 0);
      const cur = findOwner(kh);
      const prev = s.baseRing[ki] & 7;
      if (cur !== prev) chords.push({ fromNode: prev, toNode: cur, hash: kh });
    }
  } else if (ringChurn > 0.5) {
    for (let i = 0; i < 8; i++) {
      chords.push({
        fromNode: 2,
        toNode: (i * 3 + 1) % 7,
        hash: mix32(i * 65537 + 91),
      });
    }
  }

  return {
    nodes, vnodes, selNode, probeKey, probeHash, replicas,
    healthyCnt, activeCnt, zoneOk,
    ringChurn, maglevChurn, jumpChurn, ringCv, maglevCv, jumpCv, jumpMonoOk,
    chords,
  };
}

export function drawRingStage(ctx, w, h, state = {}) {
  const s = state || {};
  const d = normalizeRingState(s);
  const ptr = getPointer(s);
  const compact = w < 540;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const topY = drawHeaderBar(
    ctx,
    w,
    compact ? "03 HASH RING" : "03 HASH RING · CONSISTENT / MAGLEV / JUMP PARTITION TOPOLOGY",
    [
      { text: `${d.healthyCnt}/${d.activeCnt} UP`, color: PAL.info },
      { text: d.zoneOk ? "RF=3 ZONES OK" : "RF DEGRADED", color: d.zoneOk ? PAL.ok : PAL.fault, border: d.zoneOk ? PAL.ok : PAL.fault },
      { text: `CHURN ${d.ringChurn.toFixed(1)}%`, color: PAL.signal },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);

  let ringBox, loadBox, compBox;
  if (compact) {
    const topH = Math.floor((bodyH - gap) * 0.54);
    const botY = bodyY + topH + gap;
    const botH = Math.max(80, bodyH - topH - gap);
    const blW = Math.floor((bodyW - gap) * 0.53);
    ringBox = { x: pad, y: bodyY, w: bodyW, h: topH };
    loadBox = { x: pad, y: botY, w: blW, h: botH };
    compBox = { x: pad + blW + gap, y: botY, w: bodyW - blW - gap, h: botH };
  } else {
    const leftW = Math.floor((bodyW - gap) * 0.58);
    const rx = pad + leftW + gap;
    const rightW = bodyW - leftW - gap;
    const topR = Math.floor((bodyH - gap) * 0.52);
    ringBox = { x: pad, y: bodyY, w: leftW, h: bodyH };
    loadBox = { x: rx, y: bodyY, w: rightW, h: topR };
    compBox = { x: rx, y: bodyY + topR + gap, w: rightW, h: bodyH - topR - gap };
  }

  const nodeHits = [];
  const barHits = [];

  // --- LEFT 58%: INTERACTIVE CONSISTENT / MAGLEV / JUMP HASH RING ---
  const ringPlate = drawPlate(
    ctx,
    ringBox.x,
    ringBox.y,
    ringBox.w,
    ringBox.h,
    compact ? "HASH RING (0..2^32)" : "CONSISTENT / MAGLEV / JUMP HASH RING (0 .. 2^32)",
    `${d.vnodes.length} VNODES · KEY #${d.probeKey}`,
    PAL.signal
  );

  const ringRect = {
    x: ringPlate.x + 2,
    y: ringPlate.innerY + 2,
    w: ringPlate.w - 4,
    h: ringPlate.innerH - 4,
  };

  const cx = ringRect.x + ringRect.w * 0.5;
  const cy = ringRect.y + ringRect.h * 0.5;
  const minDim = Math.min(ringRect.w, ringRect.h);
  const badgeHalfW = compact ? 22 : 30;
  const badgeHalfH = compact ? 10 : 12;
  const rad = Math.max(36, minDim * 0.5 - (compact ? 36 : 52));
  const badgeRad = rad + (compact ? 22 : 30);

  const hashToAng = (hv) => (hv / 4294967296) * Math.PI * 2 - Math.PI * 0.5;
  const nodeBadgeAng = (id) => (id / 8) * Math.PI * 2 - Math.PI * 0.5 + Math.PI / 8;

  // Detect hovered node on ring or bars
  let hovNode = -1;
  if (ptr) {
    for (let i = 0; i < 8; i++) {
      const a = nodeBadgeAng(i);
      const bx = cx + Math.cos(a) * badgeRad;
      const by = cy + Math.sin(a) * badgeRad;
      if (Math.hypot(ptr.x - bx, ptr.y - by) <= Math.max(badgeHalfW, 18)) {
        hovNode = i;
        break;
      }
    }
  }

  // Concentric compass graticule
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(48,53,57,0.55)";
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // 36 degree ticks & cardinal hex labels
  for (let t = 0; t < 36; t++) {
    const a = (t / 36) * Math.PI * 2 - Math.PI * 0.5;
    const major = t % 9 === 0;
    ctx.strokeStyle = major ? PAL.edge : "rgba(48,53,57,0.7)";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (rad - (major ? 5 : 3)), cy + Math.sin(a) * (rad - (major ? 5 : 3)));
    ctx.lineTo(cx + Math.cos(a) * (rad + (major ? 6 : 3)), cy + Math.sin(a) * (rad + (major ? 6 : 3)));
    ctx.stroke();
  }

  if (!compact || minDim >= 210) {
    ctx.font = `500 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("0x0000", cx, cy - rad - 11);
    ctx.fillText("0x8000", cx, cy + rad + 11);
    ctx.textAlign = "left";
    ctx.fillText("0x4", cx + rad + 8, cy);
    ctx.textAlign = "right";
    ctx.fillText("0xC", cx - rad - 8, cy);
  }

  // Vnode segments & colored ticks around ring
  const focusNode = hovNode >= 0 ? hovNode : -1;
  if (d.vnodes.length > 0) {
    for (let i = 0; i < d.vnodes.length; i++) {
      const prev = d.vnodes[(i + d.vnodes.length - 1) % d.vnodes.length];
      const cur = d.vnodes[i];
      const a0 = hashToAng(prev.hash);
      let a1 = hashToAng(cur.hash);
      if (i === 0) a1 += Math.PI * 2;
      const nd = cur.node;
      const col = NODE_COLS[nd % NODE_COLS.length];
      const dim = focusNode >= 0 && focusNode !== nd;

      ctx.strokeStyle = hexAlpha(col, dim ? 0.18 : nd === d.selNode ? 0.95 : 0.72);
      ctx.lineWidth = nd === d.selNode ? 5.5 : 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, a0, a1);
      ctx.stroke();

      // Vnode square tick pip on ring perimeter
      const tx = cx + Math.cos(a1) * (rad + 4);
      const ty = cy + Math.sin(a1) * (rad + 4);
      ctx.fillStyle = hexAlpha(col, dim ? 0.25 : 1);
      ctx.fillRect(Math.round(tx) - 1.5, Math.round(ty) - 1.5, 3, 3);
    }
  }

  // Subtle churn chords across interior
  for (const ch of d.chords) {
    const a1 = nodeBadgeAng(ch.fromNode & 7);
    const a2 = hashToAng(ch.hash >>> 0);
    const x1 = cx + Math.cos(a1) * (rad - 6);
    const y1 = cy + Math.sin(a1) * (rad - 6);
    const x2 = cx + Math.cos(a2) * (rad - 6);
    const y2 = cy + Math.sin(a2) * (rad - 6);
    ctx.strokeStyle = hexAlpha(NODE_COLS[ch.toNode & 7], 0.26);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }

  // Live Replica Placement Arc (RF=3 zone-diverse arc in #ff713d)
  const probeAng = hashToAng(d.probeHash);
  const replAngles = d.replicas.map((id) => {
    const v = d.vnodes.find((pt) => pt.node === id && pt.hash >= d.probeHash) || d.vnodes.find((pt) => pt.node === id);
    let ang = v ? hashToAng(v.hash) : nodeBadgeAng(id);
    while (ang < probeAng) ang += Math.PI * 2;
    return { id, ang };
  });
  replAngles.sort((a, b) => a.ang - b.ang);

  if (replAngles.length > 0) {
    const endAng = replAngles[replAngles.length - 1].ang;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, rad - 8, probeAng, endAng);
    ctx.stroke();

    // Crisp spokes from probe key to RF=3 replica points
    const px0 = cx + Math.cos(probeAng) * (rad - 8);
    const py0 = cy + Math.sin(probeAng) * (rad - 8);
    for (let i = 0; i < replAngles.length; i++) {
      const ra = replAngles[i];
      const rx1 = cx + Math.cos(ra.ang) * (rad - 8);
      const ry1 = cy + Math.sin(ra.ang) * (rad - 8);
      ctx.save();
      ctx.strokeStyle = i === 0 ? PAL.signal : PAL.focus;
      ctx.lineWidth = i === 0 ? 1.5 : 1;
      if (i > 0) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.quadraticCurveTo(cx, cy, rx1, ry1);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = PAL.signal;
      ctx.fillRect(Math.round(rx1) - 3, Math.round(ry1) - 3, 6, 6);
    }
  }

  // Active probe key marker on ring
  const pkx = cx + Math.cos(probeAng) * (rad + 7);
  const pky = cy + Math.sin(probeAng) * (rad + 7);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(pkx) - 3.5, Math.round(pky) - 3.5, 7, 7);
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(pkx) - 3.5, Math.round(pky) - 3.5, 7, 7);

  // Center telemetry readout plate (0px square inside compass)
  const medW = Math.min(rad * 1.05, compact ? 74 : 108);
  const medH = compact ? 42 : 52;
  const medX = Math.round(cx - medW * 0.5);
  const medY = Math.round(cy - medH * 0.5);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(medX, medY, Math.round(medW), medH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(medX + 0.5, medY + 0.5, Math.round(medW) - 1, medH - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(medX, medY, Math.round(medW), 2);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${compact ? 8 : 9}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.fillText(`KEY #${d.probeKey}`, cx, medY + (compact ? 12 : 14));
  ctx.font = `600 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
  ctx.fillStyle = d.zoneOk ? PAL.ok : PAL.fault;
  ctx.fillText(d.zoneOk ? "RF=3 OK" : "RF=3 DEG", cx, medY + (compact ? 23 : 27));
  ctx.font = `500 ${compact ? 7.2 : 8.2}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.info;
  ctx.fillText(d.replicas.map((id) => `N${id}`).join("·") || "—", cx, medY + (compact ? 34 : 40));

  // Clickable Node Badges around perimeter (N0..N7)
  for (let i = 0; i < 8; i++) {
    const nd = d.nodes[i];
    const a = nodeBadgeAng(i);
    const bx = Math.round(cx + Math.cos(a) * badgeRad);
    const by = Math.round(cy + Math.sin(a) * badgeRad);
    const bw = badgeHalfW * 2;
    const bh = badgeHalfH * 2;
    const rx0 = clamp(Math.round(bx - badgeHalfW), ringRect.x + 2, ringRect.x + ringRect.w - bw - 2);
    const ry0 = clamp(Math.round(by - badgeHalfH), ringRect.y + 2, ringRect.y + ringRect.h - bh - 2);
    const isSel = i === d.selNode;
    const isHov = i === hovNode;
    const isRepl = d.replicas.includes(i);
    const col = !nd.active ? PAL.rule : !nd.healthy ? PAL.fault : NODE_COLS[i % NODE_COLS.length];

    ctx.fillStyle = isSel ? PAL.raised : PAL.face;
    ctx.fillRect(rx0, ry0, bw, bh);
    ctx.strokeStyle = isHov ? PAL.focus : isSel ? PAL.signal : !nd.healthy && nd.active ? PAL.fault : isRepl ? PAL.info : PAL.rule;
    ctx.lineWidth = isSel || isHov ? 1.5 : 1;
    ctx.strokeRect(rx0 + 0.5, ry0 + 0.5, bw - 1, bh - 1);

    // Status color strip on left edge
    ctx.fillStyle = col;
    ctx.fillRect(rx0 + 1, ry0 + 1, 3, bh - 2);

    ctx.font = `600 ${compact ? 7.5 : 8.5}px ${FONT_MONO}`;
    ctx.fillStyle = !nd.active ? PAL.muted : !nd.healthy ? PAL.fault : PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const zoneShort = compact ? nd.zone.slice(-1) : nd.zone;
    ctx.fillText(`N${i}`, rx0 + 6, ry0 + bh * 0.5 + 0.5);

    ctx.font = `500 ${compact ? 7 : 7.8}px ${FONT_MONO}`;
    ctx.fillStyle = !nd.healthy && nd.active ? PAL.fault : PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(!nd.active ? "OFF" : !nd.healthy ? "DRN" : zoneShort, rx0 + bw - 4, ry0 + bh * 0.5 + 0.5);

    nodeHits.push({ id: i, x: rx0 + bw * 0.5, y: ry0 + bh * 0.5, r: Math.max(badgeHalfW, badgeHalfH) });
  }

  // --- RIGHT TOP 52%: NODE LOAD DISTRIBUTION & ZONE BALANCE BARS ---
  const loadPlate = drawPlate(
    ctx,
    loadBox.x,
    loadBox.y,
    loadBox.w,
    loadBox.h,
    compact ? "NODE LOAD" : "NODE LOAD DISTRIBUTION & ZONE BALANCE",
    `${d.healthyCnt} HEALTHY`,
    PAL.ok
  );

  const lpx = loadPlate.x + 6;
  const lpw = loadPlate.w - 12;
  const lpy = loadPlate.innerY + 5;
  const lph = Math.max(40, loadPlate.innerH - 10);
  const rowH = lph / 8;

  let maxLoad = 10;
  for (const nd of d.nodes) maxLoad = Math.max(maxLoad, nd.ringLoad, nd.maglevLoad);
  const idealLoad = d.healthyCnt > 0 ? (d.nodes.reduce((a, b) => a + b.maglevLoad, 0) / d.healthyCnt) : maxLoad * 0.5;

  const lblW = compact ? 38 : 66;
  const numW = compact ? 22 : 52;
  const trackX = lpx + lblW;
  const trackW = Math.max(18, lpw - lblW - numW - 4);

  for (let i = 0; i < 8; i++) {
    const nd = d.nodes[i];
    const ry = Math.round(lpy + i * rowH);
    const rh = Math.max(8, Math.floor(rowH - 1));
    const mid = ry + rh * 0.5;
    const isSel = i === d.selNode;
    const isDrained = nd.active && !nd.healthy;
    const isHovBar = inRect(ptr, { x: lpx, y: ry, w: lpw, h: rh });

    if (isSel || isHovBar || isDrained) {
      ctx.fillStyle = isDrained
        ? "rgba(255,129,118,0.10)"
        : isSel
        ? "rgba(255,113,61,0.12)"
        : "rgba(255,255,255,0.03)";
      ctx.fillRect(lpx, ry, lpw, rh);
    }
    if (isSel || isDrained) {
      ctx.fillStyle = isDrained ? PAL.fault : PAL.signal;
      ctx.fillRect(lpx, ry, 2, rh);
    }

    ctx.font = `600 ${compact ? 7.6 : 8.6}px ${FONT_MONO}`;
    ctx.fillStyle = !nd.active ? PAL.muted : isDrained ? PAL.fault : isSel ? PAL.signal : NODE_COLS[i % NODE_COLS.length];
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const rowLbl = compact ? `N${i} ${nd.zone.slice(-1)}` : `N${i} ${nd.zone}`;
    ctx.fillText(rowLbl, lpx + 5, mid);

    const bh = Math.max(5, Math.min(9, rh - 4));
    const by0 = Math.round(mid - bh * 0.5);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(trackX, by0, trackW, bh);
    ctx.strokeStyle = isDrained ? PAL.fault : PAL.rule;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(trackX + 0.5, by0 + 0.5, trackW - 1, bh - 1);

    if (nd.active && nd.healthy) {
      const mw = Math.round((trackW - 2) * clamp(nd.maglevLoad / maxLoad, 0, 1));
      const rw = Math.round((trackW - 2) * clamp(nd.ringLoad / maxLoad, 0, 1));
      const barCol = isSel ? PAL.signal : NODE_COLS[i % NODE_COLS.length];
      ctx.fillStyle = barCol;
      ctx.fillRect(trackX + 1, by0 + 1, Math.max(2, mw), Math.max(2, Math.floor((bh - 2) * 0.65)));
      ctx.fillStyle = PAL.info;
      ctx.fillRect(trackX + 1, by0 + bh - 2.5, Math.max(2, rw), 1.8);
    }

    // Ideal mean hairline
    const ix = trackX + Math.round(trackW * clamp(idealLoad / maxLoad, 0, 1));
    ctx.strokeStyle = "rgba(243,242,235,0.28)";
    ctx.beginPath();
    ctx.moveTo(px(ix), by0 - 1);
    ctx.lineTo(px(ix), by0 + bh + 1);
    ctx.stroke();

    ctx.font = `500 ${compact ? 7.4 : 8.2}px ${FONT_MONO}`;
    ctx.fillStyle = isDrained ? PAL.fault : PAL.secondary;
    ctx.textAlign = "right";
    ctx.fillText(
      !nd.active ? "OFF" : isDrained ? "DRN" : compact ? `${nd.maglevLoad}` : `R${nd.ringLoad}/M${nd.maglevLoad}`,
      lpx + lpw - 2,
      mid
    );

    barHits.push({ id: i, x: lpx, y: ry, w: lpw, h: rh });
  }

  // --- RIGHT BOTTOM 48%: CONSISTENT RING vs MAGLEV vs JUMP HASH CHURN & CV% ---
  const compPlate = drawPlate(
    ctx,
    compBox.x,
    compBox.y,
    compBox.w,
    compBox.h,
    compact ? "CHURN & CV%" : "CONSISTENT vs MAGLEV vs JUMP · CHURN & CV%",
    d.jumpMonoOk ? "JUMP MONO OK" : "MONO FAIL",
    d.jumpMonoOk ? PAL.ok : PAL.fault
  );

  const cpx = compPlate.x + 7;
  const cpw = compPlate.w - 14;
  const cpy = compPlate.innerY + 6;
  const cph = Math.max(40, compPlate.innerH - 12);
  const algos = [
    { name: compact ? "RING" : "CONSISTENT RING", churn: d.ringChurn, cv: d.ringCv, col: PAL.ok },
    { name: compact ? "MAGLEV" : "MAGLEV (M=251)", churn: d.maglevChurn, cv: d.maglevCv, col: PAL.info },
    { name: compact ? "JUMP" : "JUMP HASH", churn: d.jumpChurn, cv: d.jumpCv, col: PAL.signal },
  ];
  const aStep = cph / 3;
  const maxChurn = Math.max(35, d.ringChurn, d.maglevChurn, d.jumpChurn);
  const maxCv = Math.max(15, d.ringCv, d.maglevCv, d.jumpCv);

  for (let i = 0; i < 3; i++) {
    const a = algos[i];
    const ay = cpy + i * aStep;
    ctx.font = `600 ${compact ? 7.8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = a.col;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(a.name, cpx, ay);

    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`${a.churn.toFixed(1)}% · CV ${a.cv.toFixed(1)}%`, cpx + cpw, ay);

    const b1Y = ay + 12;
    const bh = Math.max(4, Math.min(7, Math.floor((aStep - 18) * 0.5)));
    // Churn bar
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(cpx, b1Y, cpw, bh);
    ctx.fillStyle = a.col;
    ctx.fillRect(cpx, b1Y, Math.max(2, Math.round(cpw * clamp(a.churn / maxChurn, 0, 1))), bh);

    // CV% secondary thin bar
    const b2Y = b1Y + bh + 3;
    const bh2 = Math.max(3, bh - 2);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(cpx, b2Y, cpw, bh2);
    ctx.fillStyle = PAL.warn;
    ctx.fillRect(cpx, b2Y, Math.max(2, Math.round(cpw * clamp(a.cv / maxCv, 0, 1))), bh2);
  }

  ctx.restore();
  return { ringRect, nodeHits, barHits };
}

// ============================================================================
// MODE 3: 4KB SLOTTED PAGE, WAL FRAME RIBBON & S3-FIFO / CLOCK / LRU SCOPE
// ============================================================================
function normalizeWalState(s) {
  let wal = [];
  if (Array.isArray(s.wal) || Array.isArray(s.walRecords)) {
    const src = s.wal || s.walRecords;
    wal = src.slice(0, 12).map((r, i) => ({
      idx: r.idx ?? i,
      lsn: r.lsn ?? i + 1,
      type: r.type ?? 1,
      typeName: r.typeName || WAL_TYPES[r.type ?? 1] || "PUT",
      off: r.off ?? i * 42,
      len: r.len ?? 24,
      crc: r.crc ?? mix32((i + 1) * 0x517cc1b7),
      status: r.status ?? 0, // 0=OK, 1=TORN, 2=CRC_FAIL, 3=SKIPPED
    }));
  } else if (s.walMeta && s.walMeta.length >= 8) {
    const cnt = clamp(Number(s.recCnt ?? 10) | 0, 0, 12);
    for (let i = 0; i < cnt; i++) {
      const m = i * 8;
      const rt = s.walMeta[m + 1];
      wal.push({
        idx: i,
        lsn: s.walMeta[m],
        type: rt,
        typeName: WAL_TYPES[rt] || "PUT",
        off: s.walMeta[m + 2],
        len: s.walMeta[m + 3],
        crc: s.walMeta[m + 4],
        status: s.walMeta[m + 6],
      });
    }
  } else {
    const types = [1, 1, 2, 1, 3, 1, 1, 2, 1, 1];
    for (let i = 0; i < types.length; i++) {
      wal.push({
        idx: i,
        lsn: i + 1,
        type: types[i],
        typeName: WAL_TYPES[types[i]],
        off: i * 44,
        len: types[i] === 3 ? 18 : 28 + (i % 3) * 8,
        crc: mix32((i + 1) * 0x9e3779b1),
        status: i === 9 && s.faultMode === 1 ? 1 : i === 5 && s.faultMode === 2 ? 2 : 0,
      });
    }
  }

  // 4KB Slotted Page
  const headerBytes = 24;
  let slots = [];
  let lower = headerBytes;
  let upper = 4096;

  if (s.page && Array.isArray(s.page.slots)) {
    slots = s.page.slots.map((sl, i) => ({
      idx: sl.idx ?? i,
      off: clamp(Number(sl.off ?? 3800) | 0, 0, 4096),
      len: clamp(Number(sl.len ?? 0) | 0, 0, 4096),
      live: sl.live !== undefined ? Boolean(sl.live) : (sl.len > 0),
    }));
    lower = s.page.lower ?? (headerBytes + slots.length * 4);
    upper = s.page.upper ?? slots.reduce((m, sl) => (sl.len > 0 ? Math.min(m, sl.off) : m), 4096);
  } else if (s.pageBytes && s.pageBytes.length >= 4096) {
    const pb = s.pageBytes;
    const rdU16 = (o) => pb[o] | (pb[o + 1] << 8);
    const sc = clamp(rdU16(4), 0, 32);
    lower = rdU16(6);
    upper = rdU16(8);
    // Reconstruct both live slots and dead holes
    const liveRanges = [];
    for (let i = 0; i < sc; i++) {
      const off = rdU16(32 + i * 4);
      const len = rdU16(32 + i * 4 + 2);
      const live = len > 0 && off >= upper && off + len <= 4096;
      slots.push({ idx: i, off, len, live });
      if (live) liveRanges.push([off, off + len]);
    }
    liveRanges.sort((a, b) => a[0] - b[0]);
    // Expose dead slots visually if any slot had len===0 by assigning dead gaps
    let cursor = upper;
    const holes = [];
    for (const [a, b] of liveRanges) {
      if (a > cursor + 4) holes.push([cursor, a - cursor]);
      cursor = Math.max(cursor, b);
    }
    if (4096 > cursor + 4) holes.push([cursor, 4096 - cursor]);
    let hi = 0;
    for (const sl of slots) {
      if (!sl.live && hi < holes.length) {
        sl.off = holes[hi][0];
        sl.len = holes[hi][1];
        hi++;
      }
    }
  } else {
    const lens = [240, 192, 224, 176, 256, 208, 184, 216];
    let cur = 4096;
    for (let i = 0; i < lens.length; i++) {
      cur -= lens[i];
      slots.push({ idx: i, off: cur, len: lens[i], live: i !== 2 && i !== 5 });
    }
    lower = headerBytes + slots.length * 4;
    upper = cur;
  }

  const liveCnt = slots.filter((sl) => sl.live && sl.len > 0).length;
  const deadCnt = slots.filter((sl) => !sl.live).length;
  const usedBytes = slots.reduce((a, sl) => a + (sl.live ? sl.len : 0), 0);
  const fragBytes = Number.isFinite(s.pageFrag)
    ? s.pageFrag
    : Math.max(0, (4096 - upper) - usedBytes);
  const freeBytes = Number.isFinite(s.pageFree) ? s.pageFree : Math.max(0, upper - lower);

  // Cache hit-rate series (32 points, 0..100%)
  const mkSeries = (arr, base, drift, amp) => {
    if ((Array.isArray(arr) || arr instanceof Float32Array) && arr.length >= 4) return arr;
    const out = new Float32Array(32);
    for (let i = 0; i < 32; i++) {
      const u = i / 31;
      out[i] = clamp(base + drift * u + Math.sin(u * Math.PI * 3.2) * amp, 4, 98);
    }
    return out;
  };
  const histS3 = mkSeries(s.histS3, 74, 11, 3.2);
  const histClk = mkSeries(s.histClk, 61, 4, 4.1);
  const histLru = mkSeries(s.histLru, 54, -8, 4.5);

  const s3Hit = Number.isFinite(s.s3Hit) ? s.s3Hit : histS3[histS3.length - 1];
  const clkHit = Number.isFinite(s.clkHit) ? s.clkHit : histClk[histClk.length - 1];
  const lruHit = Number.isFinite(s.lruHit) ? s.lruHit : histLru[histLru.length - 1];
  const s3Evict = Number.isFinite(s.s3Evict) ? s.s3Evict : 38;
  const clkEvict = Number.isFinite(s.clkEvict) ? s.clkEvict : 89;
  const lruEvict = Number.isFinite(s.lruEvict) ? s.lruEvict : 114;

  const workloadName = typeof s.workload === "string"
    ? s.workload
    : WORKLOADS[clamp(Number(s.workload ?? 0) | 0, 0, 2)];

  const faultFrame = wal.find((r) => r.status === 1 || r.status === 2);
  const recStatus = s.recStatus ?? (faultFrame ? faultFrame.status : 0);
  const recValidLsn = Number.isFinite(s.recValidLsn)
    ? s.recValidLsn
    : wal.filter((r) => r.status === 0).length;

  return {
    wal, slots, headerBytes, lower, upper, freeBytes, fragBytes, usedBytes, liveCnt, deadCnt,
    selectedSlot: s.selectedSlot ?? -1,
    selectedWal: s.selectedWal ?? -1,
    histS3, histClk, histLru, s3Hit, clkHit, lruHit, s3Evict, clkEvict, lruEvict,
    workloadName, recStatus, recValidLsn,
  };
}

export function drawWalStage(ctx, w, h, state = {}) {
  const s = state || {};
  const d = normalizeWalState(s);
  const ptr = getPointer(s);
  const compact = w < 540;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const stLbl = d.recStatus === 0 ? "WAL CLEAN" : d.recStatus === 1 ? "TORN TAIL" : "CRC FAULT";
  const stCol = d.recStatus === 0 ? PAL.ok : d.recStatus === 1 ? PAL.warn : PAL.fault;

  const topY = drawHeaderBar(
    ctx,
    w,
    compact ? "04 WAL & PAGE" : "04 WAL & 4KB PAGE · SLOTTED MEMORY MAP & S3-FIFO CACHE SCOPE",
    [
      { text: `LSN ${d.recValidLsn}/${d.wal.length}`, color: PAL.info },
      { text: `FRAG ${d.fragBytes}B`, color: d.fragBytes > 0 ? PAL.fault : PAL.ok },
      { text: `S3 ${d.s3Hit.toFixed(1)}%`, color: PAL.signal },
      { text: stLbl, color: stCol, border: stCol },
    ]
  );

  const pad = 6;
  const gap = 6;
  const bodyY = topY + pad;
  const bodyW = Math.max(120, w - pad * 2);
  const bodyH = Math.max(140, h - bodyY - pad);

  const topH = Math.floor((bodyH - gap) * 0.50);
  const botY = bodyY + topH + gap;
  const botH = Math.max(80, bodyH - topH - gap);

  const walHits = [];
  const slotHits = [];

  // --- TOP 50%: WAL FRAME RIBBON + INTERACTIVE 4KB SLOTTED PAGE FLOORPLAN ---
  const memPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    compact ? "WAL RIBBON + 4KB PAGE" : "WAL FRAME RIBBON (LSN 1..N) & 4KB SLOTTED PAGE FLOORPLAN (0..4096 B)",
    `FREE ${d.freeBytes}B · LIVE ${d.liveCnt} · DEAD ${d.deadCnt}`,
    PAL.info
  );

  const mx = memPlate.x + 8;
  const mw = memPlate.w - 16;

  // 1. WAL Frame Ribbon directly above the 4KB page
  const walY = memPlate.innerY + 6;
  const walH = Math.max(28, Math.min(44, Math.floor(memPlate.innerH * 0.25)));
  const nWal = Math.max(1, d.wal.length);
  const wGap = compact ? 3 : 6;
  const wfW = (mw - (nWal - 1) * wGap) / nWal;
  let hovWal = null;

  for (let i = 0; i < d.wal.length; i++) {
    const rec = d.wal[i];
    const fx = Math.round(mx + i * (wfW + wGap));
    const fy = Math.round(walY);
    const fw = Math.max(14, Math.round(wfW));
    const fh = walH;
    const isFault = rec.status === 1 || rec.status === 2;
    const isSkipped = rec.status === 3;
    const isHov = inRect(ptr, { x: fx, y: fy, w: fw, h: fh });
    const isSel = d.selectedWal === i;
    if (isHov) hovWal = rec;

    const typeCol = isFault
      ? PAL.fault
      : isSkipped
      ? PAL.muted
      : rec.type === 3
      ? PAL.ok
      : rec.type === 2
      ? PAL.warn
      : PAL.info;

    // Chain connector tick
    if (i > 0) {
      ctx.strokeStyle = isFault ? PAL.fault : PAL.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx - wGap, px(fy + fh * 0.5));
      ctx.lineTo(fx, px(fy + fh * 0.5));
      ctx.stroke();
    }

    ctx.fillStyle = isFault ? "rgba(255,129,118,0.18)" : isSel ? PAL.raised : PAL.face;
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = isHov ? PAL.focus : isFault ? PAL.fault : isSel ? PAL.signal : PAL.rule;
    ctx.lineWidth = isFault || isHov || isSel ? 1.5 : 1;
    ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);

    ctx.fillStyle = typeCol;
    ctx.fillRect(fx + 1, fy + 1, fw - 2, 2);

    ctx.font = `600 ${compact ? 7.2 : 8.5}px ${FONT_MONO}`;
    ctx.fillStyle = isFault ? PAL.fault : PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const hdrTxt = fw >= 58 ? `L${rec.lsn} ${rec.typeName}` : `L${rec.lsn}`;
    ctx.fillText(fitText(ctx, hdrTxt, fw - 5), fx + 3, fy + 5);

    if (fh >= 26) {
      ctx.font = `500 ${compact ? 6.8 : 7.8}px ${FONT_MONO}`;
      ctx.fillStyle = isFault ? PAL.fault : typeCol;
      const subTxt = isFault
        ? (rec.status === 1 ? "TORN!" : "CRC!")
        : (fw >= 58 ? `${rec.len}B OK` : rec.typeName);
      ctx.fillText(fitText(ctx, subTxt, fw - 5), fx + 3, fy + (compact ? 15 : 18));
    }

    walHits.push({ idx: i, lsn: rec.lsn, x: fx, y: fy, w: fw, h: fh });
  }

  // 2. Interactive 4KB Slotted Page Floorplan (0..4096 B)
  const pgLblY = walY + walH + 9;
  ctx.font = `600 ${compact ? 7.8 : 8.6}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("4KB SLOTTED PAGE · HEADER (24B) + SLOT DIR →", mx, pgLblY);
  if (!compact) {
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.info;
    ctx.fillText("← TUPLES (4096 B)", mx + mw, pgLblY);
  }

  const pgY = pgLblY + 13;
  const pgH = Math.max(36, Math.min(72, memPlate.y + memPlate.h - pgY - (compact ? 36 : 42)));
  const pageRect = { x: mx, y: pgY, w: mw, h: pgH };

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(pageRect.x, pageRect.y, pageRect.w, pageRect.h);

  const b2x = (b) => pageRect.x + (clamp(b, 0, 4096) / 4096) * pageRect.w;

  // Header (24B) visually prominent minimum width
  const hdrW = Math.max(compact ? 12 : 18, Math.round(b2x(d.headerBytes) - pageRect.x));
  const hdrEnd = pageRect.x + hdrW;
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(pageRect.x + 1, pageRect.y + 1, hdrW - 1, pageRect.h - 2);

  // Slot directory growing right
  const slotDirBytes = Math.max(d.slots.length * 4, d.lower - d.headerBytes);
  const slotDirW = Math.max(d.slots.length * (compact ? 4 : 6), Math.round((slotDirBytes / 4096) * pageRect.w));
  const lowX = Math.min(pageRect.x + pageRect.w * 0.35, hdrEnd + slotDirW);
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(hdrEnd, pageRect.y + 1, Math.max(4, lowX - hdrEnd), pageRect.h - 2);

  // Individual slot directory pointer ticks
  const sTickW = d.slots.length > 0 ? (lowX - hdrEnd) / d.slots.length : 0;

  // Free Space middle hatched region
  const upX = Math.max(lowX + 4, b2x(d.upper));
  ctx.save();
  ctx.beginPath();
  ctx.rect(lowX, pageRect.y + 1, Math.max(0, upX - lowX), pageRect.h - 2);
  ctx.clip();
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(lowX, pageRect.y + 1, Math.max(0, upX - lowX), pageRect.h - 2);
  ctx.strokeStyle = "rgba(48,53,57,0.75)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let hx = lowX - pageRect.h; hx < upX + pageRect.h; hx += 8) {
    ctx.moveTo(hx, pageRect.y + pageRect.h);
    ctx.lineTo(hx + pageRect.h, pageRect.y);
  }
  ctx.stroke();
  ctx.restore();

  // Background dead-space region [upper..4096]
  if (d.upper < 4096) {
    ctx.fillStyle = "rgba(255,129,118,0.22)";
    ctx.fillRect(upX, pageRect.y + 1, pageRect.x + pageRect.w - upX - 1, pageRect.h - 2);
  }

  // Render Tuple blocks (live in #9ccbdb, dead fragmented in #ff8176)
  let hovSlot = null;
  for (let i = 0; i < d.slots.length; i++) {
    const sl = d.slots[i];
    if (sl.len <= 0) continue;
    const x1 = Math.round(b2x(sl.off));
    const x2 = Math.round(b2x(sl.off + sl.len));
    const tw = Math.max(3, x2 - x1);
    const hitR = { idx: sl.idx, x: x1, y: pageRect.y + 2, w: tw, h: pageRect.h - 4 };
    const isHov = inRect(ptr, hitR);
    const isSel = d.selectedSlot === sl.idx;
    if (isHov) hovSlot = sl;

    ctx.fillStyle = sl.live
      ? (isSel || isHov ? PAL.signal : PAL.info)
      : (isSel || isHov ? PAL.focus : PAL.fault);
    ctx.fillRect(hitR.x, hitR.y, hitR.w - 1, hitR.h);
    ctx.strokeStyle = PAL.bed;
    ctx.lineWidth = 1;
    ctx.strokeRect(hitR.x + 0.5, hitR.y + 0.5, Math.max(1, hitR.w - 2), hitR.h - 1);

    if (tw >= 18) {
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.bed;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`s${sl.idx}`, hitR.x + hitR.w * 0.5, hitR.y + hitR.h * 0.5);
    }

    // Slot directory tick linked to this tuple
    if (sTickW >= 2) {
      const dx = hdrEnd + i * sTickW;
      ctx.fillStyle = isHov || isSel ? PAL.signal : sl.live ? PAL.warn : PAL.fault;
      ctx.fillRect(dx + 0.5, pageRect.y + 3, Math.max(1.5, sTickW - 1), pageRect.h - 6);
    }

    slotHits.push(hitR);
  }

  // Free space label centered if room
  if (upX - lowX > 76) {
    const fTxt = `FREE ${d.freeBytes} B`;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    const ftw = Math.ceil(ctx.measureText(fTxt).width) + 10;
    const fcx = Math.round((lowX + upX) * 0.5);
    const fcy = Math.round(pageRect.y + pageRect.h * 0.5);
    ctx.fillStyle = "rgba(5,6,7,0.88)";
    ctx.fillRect(fcx - Math.round(ftw * 0.5), fcy - 8, ftw, 16);
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fTxt, fcx, fcy + 0.5);
  }

  // Crisp page outer border
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(pageRect.x + 0.5, pageRect.y + 0.5, pageRect.w - 1, pageRect.h - 1);

  // Byte ruler ticks & legend below 4KB page
  const rulerY = pageRect.y + pageRect.h + 4;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";
  const byteTicks = compact ? [0, 2048, 4096] : [0, 1024, 2048, 3072, 4096];
  for (const bt of byteTicks) {
    const bx = b2x(bt);
    ctx.textAlign = bt === 0 ? "left" : bt === 4096 ? "right" : "center";
    ctx.fillText(`${bt}B`, bx, rulerY);
  }

  // Legend / Selected Slot Inspector line
  const legY = rulerY + 13;
  if (legY + 10 <= memPlate.y + memPlate.h) {
    const activeSlot = hovSlot || d.slots.find((sl) => sl.idx === d.selectedSlot);
    if (activeSlot) {
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.fillStyle = activeSlot.live ? PAL.info : PAL.fault;
      ctx.textAlign = "left";
      ctx.fillText(
        `INSPECT s${activeSlot.idx} · OFF=${activeSlot.off}B (0x${activeSlot.off.toString(16).toUpperCase().padStart(3, "0")}) · LEN=${activeSlot.len}B · ${activeSlot.live ? "LIVE" : "DEAD FRAG"}`,
        mx,
        legY
      );
    } else {
      const segs = [
        ["HDR 24B", PAL.signal],
        ["SLOT DIR", PAL.warn],
        ["FREE", PAL.rule],
        ["LIVE", PAL.info],
        ["DEAD", PAL.fault],
      ];
      let lx = mx;
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.textAlign = "left";
      for (const [txt, col] of segs) {
        const wItem = ctx.measureText(txt).width + 18;
        if (lx + wItem > mx + mw) break;
        ctx.fillStyle = col;
        ctx.fillRect(lx, legY + 1, 7, 7);
        ctx.fillStyle = PAL.secondary;
        ctx.fillText(txt, lx + 10, legY);
        lx += wItem;
      }
    }
  }

  // --- BOTTOM 50%: S3-FIFO vs LRU vs CLOCK CACHE HIT-RATE TIME-SERIES SCOPE ---
  const cachePlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    compact ? "CACHE HIT-RATE SCOPE" : "S3-FIFO vs CLOCK vs LRU · CACHE HIT-RATE TIME-SERIES SCOPE",
    `WORKLOAD: ${d.workloadName}`,
    PAL.signal
  );

  const axisL = compact ? 30 : 38;
  const axisR = 10;
  const axisT = 8;
  const axisB = compact ? 32 : 28;
  const plotRect = {
    x: cachePlate.x + axisL,
    y: cachePlate.innerY + axisT,
    w: Math.max(40, cachePlate.w - axisL - axisR),
    h: Math.max(32, cachePlate.innerH - axisT - axisB),
  };

  drawGrid(ctx, plotRect, compact ? 4 : 8, 4);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(plotRect.x + 0.5, plotRect.y + 0.5, plotRect.w - 1, plotRect.h - 1);

  // Y-axis ticks (0..100%)
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const pct of [100, 75, 50, 25, 0]) {
    if (compact && (pct === 75 || pct === 25)) continue;
    const yy = plotRect.y + ((100 - pct) / 100) * plotRect.h;
    ctx.fillText(`${pct}%`, plotRect.x - 4, yy);
  }

  const drawTrace = (series, col, lw, dashed = false, fillAlpha = 0) => {
    const n = series.length;
    if (n < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotRect.x, plotRect.y, plotRect.w, plotRect.h);
    ctx.clip();

    if (fillAlpha > 0) {
      ctx.beginPath();
      ctx.moveTo(plotRect.x, plotRect.y + plotRect.h);
      for (let i = 0; i < n; i++) {
        const tx = plotRect.x + (i / (n - 1)) * plotRect.w;
        const ty = plotRect.y + (1 - clamp(series[i], 0, 100) / 100) * plotRect.h;
        ctx.lineTo(tx, ty);
      }
      ctx.lineTo(plotRect.x + plotRect.w, plotRect.y + plotRect.h);
      ctx.closePath();
      ctx.fillStyle = hexAlpha(col, fillAlpha);
      ctx.fill();
    }

    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const tx = plotRect.x + (i / (n - 1)) * plotRect.w;
      const ty = plotRect.y + (1 - clamp(series[i], 0, 100) / 100) * plotRect.h;
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // End marker square
    const ly = plotRect.y + (1 - clamp(series[n - 1], 0, 100) / 100) * plotRect.h;
    ctx.fillStyle = col;
    ctx.fillRect(plotRect.x + plotRect.w - 4, Math.round(ly) - 2, 4, 4);
    ctx.restore();
  };

  // LRU (#9da7aa), Clock (#9ccbdb), S3-FIFO (#ff713d)
  drawTrace(d.histLru, PAL.muted, 1.3, true, 0);
  drawTrace(d.histClk, PAL.info, 1.6, false, 0);
  drawTrace(d.histS3, PAL.signal, 2.0, false, 0.09);

  // Bottom legend strip with eviction counters & workload badge
  const cLegY = plotRect.y + plotRect.h + 10;
  const pols = [
    { txt: compact ? `S3 ${d.s3Hit.toFixed(0)}% (${d.s3Evict})` : `S3-FIFO ${d.s3Hit.toFixed(1)}% · ${d.s3Evict} ev`, col: PAL.signal },
    { txt: compact ? `CLK ${d.clkHit.toFixed(0)}% (${d.clkEvict})` : `CLOCK ${d.clkHit.toFixed(1)}% · ${d.clkEvict} ev`, col: PAL.info },
    { txt: compact ? `LRU ${d.lruHit.toFixed(0)}% (${d.lruEvict})` : `LRU ${d.lruHit.toFixed(1)}% · ${d.lruEvict} ev`, col: PAL.muted },
  ];
  let cxL = plotRect.x;
  ctx.font = `600 ${compact ? 7.6 : 8.5}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const p of pols) {
    const itemW = ctx.measureText(p.txt).width + 18;
    if (cxL + itemW > cachePlate.x + cachePlate.w - 6) break;
    ctx.fillStyle = p.col;
    ctx.fillRect(cxL, cLegY - 3, 7, 7);
    ctx.fillStyle = PAL.ink;
    ctx.fillText(p.txt, cxL + 10, cLegY + 0.5);
    cxL += itemW + 6;
  }

  if (!compact) {
    const delta = d.s3Hit - d.lruHit;
    drawTag(
      ctx,
      plotRect.x + plotRect.w,
      cLegY - 7,
      `S3 vs LRU ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`,
      delta >= 0 ? PAL.ok : PAL.fault,
      PAL.bed,
      delta >= 0 ? PAL.ok : PAL.fault,
      "right"
    );
  }

  // Hover tooltips on WAL frame, 4KB slot, or cache time-series scope
  if (hovWal && ptr) {
    drawTooltip(ctx, memPlate, ptr.x, ptr.y, [
      `WAL LSN #${hovWal.lsn} · ${hovWal.typeName}`,
      `OFF ${hovWal.off}B · LEN ${hovWal.len}B`,
      `CRC 0x${hex32(hovWal.crc)}`,
      hovWal.status === 0 ? "STATUS: VERIFIED" : hovWal.status === 1 ? "STATUS: TORN WRITE" : "STATUS: CRC FAULT",
    ]);
  } else if (hovSlot && ptr) {
    drawTooltip(ctx, memPlate, ptr.x, ptr.y, [
      `SLOT s${hovSlot.idx} · ${hovSlot.live ? "LIVE TUPLE" : "DEAD FRAG"}`,
      `OFFSET ${hovSlot.off}B (0x${hovSlot.off.toString(16).toUpperCase().padStart(3, "0")})`,
      `LENGTH ${hovSlot.len}B`,
    ]);
  } else if (inRect(ptr, plotRect)) {
    const u = clamp((ptr.x - plotRect.x) / plotRect.w, 0, 1);
    const idxS3 = Math.round(u * (d.histS3.length - 1));
    const idxCk = Math.round(u * (d.histClk.length - 1));
    const idxLr = Math.round(u * (d.histLru.length - 1));
    ctx.strokeStyle = PAL.edge;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px(ptr.x), plotRect.y);
    ctx.lineTo(px(ptr.x), plotRect.y + plotRect.h);
    ctx.stroke();
    ctx.setLineDash([]);
    drawTooltip(ctx, cachePlate, ptr.x, ptr.y, [
      `STEP ${Math.round(u * 256)} / 256 · ${d.workloadName}`,
      `S3-FIFO ${Number(d.histS3[idxS3]).toFixed(1)}%`,
      `CLOCK   ${Number(d.histClk[idxCk]).toFixed(1)}%`,
      `LRU     ${Number(d.histLru[idxLr]).toFixed(1)}%`,
    ]);
  }

  ctx.restore();
  return { pageRect, walHits, slotHits };
}
