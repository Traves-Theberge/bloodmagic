// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Formal Verification & Logic Visualization Scopes (0px square plates, flat crisp optics)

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

const SAT_NAMES = ["8-Queens", "4-Queens", "Petersen 3C", "PHP(4,3)"];
const DL_NAMES = ["Reach + !neg", "RBAC + Deny", "Neg Cycle"];
const SMT_NAMES = ["2D LP Polytope", "Farkas UNSAT", "QF_IDL Sched"];
const WVM_NAMES = ["fib(n)", "gcd(a,b)", "mem_sum", "Type Fault", "Fuel Trap"];
const DL_NODES = ["r", "a", "b", "c", "d", "iso"];
const PET_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
  [0, 5], [1, 6], [2, 7], [3, 8], [4, 9],
  [5, 7], [7, 9], [9, 6], [6, 8], [8, 5],
];

const OP_META = {
  0x02: { name: "block", cat: "ctrl", col: PAL.warn },
  0x03: { name: "loop", cat: "ctrl", col: PAL.warn },
  0x0b: { name: "end", cat: "ctrl", col: PAL.warn },
  0x0c: { name: "br", cat: "ctrl", col: PAL.warn },
  0x0d: { name: "br_if", cat: "ctrl", col: PAL.warn },
  0x20: { name: "local.get", cat: "var", col: PAL.info },
  0x21: { name: "local.set", cat: "var", col: PAL.info },
  0x28: { name: "i32.load", cat: "mem", col: PAL.secondary },
  0x41: { name: "i32.const", cat: "const", col: PAL.ok },
  0x42: { name: "i64.const", cat: "const", col: PAL.fault },
  0x45: { name: "i32.eqz", cat: "cmp", col: PAL.warn },
  0x4e: { name: "i32.ge_s", cat: "cmp", col: PAL.warn },
  0x6a: { name: "i32.add", cat: "alu", col: PAL.focus },
  0x6c: { name: "i32.mul", cat: "alu", col: PAL.focus },
  0x6f: { name: "i32.rem_s", cat: "alu", col: PAL.focus },
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;
const fmtRat = (n, d) => {
  const nn = Number(n) || 0;
  const dd = Number(d);
  if (!Number.isFinite(dd) || dd === 0 || dd === 1) return String(nn);
  return `${nn}/${dd}`;
};

function hexAlpha(hex, a) {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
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
  let out = s;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxW) {
    out = out.slice(0, -1);
  }
  return out.length > 1 ? out + "…" : "";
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

  const narrow = w < 540;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10.5 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, w - 18), 10, hh * 0.5 + 0.5);

  let rx = w - 8;
  ctx.font = `500 ${narrow ? 8.6 : 9.2}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(titleW + 18, narrow ? 92 : 196));
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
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

function drawPlate(ctx, x, y, w, h, title, rightText = "", rightColor = PAL.muted) {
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
    if (rightText && rw >= 148) {
      ctx.font = `500 8.5px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.5) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.3px ${FONT_COND}`;
      const maxTitleW = rw - 14 - (drawRight ? rightW + 10 : 0);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `500 8.5px ${FONT_MONO}`;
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

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left", h = 14) {
  ctx.font = `500 8.4px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = Math.round(bx);
  const ry = Math.round(y);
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

function drawGrid(ctx, r, cols, rows) {
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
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

function drawArrowLine(ctx, x1, y1, x2, y2, { color = PAL.muted, width = 1.2, dashed = false, head = 6, alpha = 1 } = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0.05, 1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * (head * 0.7), y2 - uy * (head * 0.7));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head + nx * (head * 0.48), y2 - uy * head + ny * (head * 0.48));
  ctx.lineTo(x2 - ux * head - nx * (head * 0.48), y2 - uy * head - ny * (head * 0.48));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPolylineArrow(ctx, pts, { color = PAL.muted, width = 1.2, dashed = false, head = 6, alpha = 1 } = {}) {
  if (!pts || pts.length < 2) return;
  const n = pts.length;
  const pPrev = pts[n - 2];
  const pEnd = pts[n - 1];
  const dx = pEnd[0] - pPrev[0];
  const dy = pEnd[1] - pPrev[1];
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0.05, 1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n - 1; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineTo(pEnd[0] - ux * (head * 0.7), pEnd[1] - uy * (head * 0.7));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(pEnd[0], pEnd[1]);
  ctx.lineTo(pEnd[0] - ux * head + nx * (head * 0.48), pEnd[1] - uy * head + ny * (head * 0.48));
  ctx.lineTo(pEnd[0] - ux * head - nx * (head * 0.48), pEnd[1] - uy * head - ny * (head * 0.48));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTooltip(ctx, bounds, mx, my, lines) {
  if (!lines || !lines.length) return;
  ctx.save();
  ctx.font = `500 8.8px ${FONT_MONO}`;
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
  ctx.fillStyle = hexAlpha(PAL.bed, 0.96);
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

function unpackStackTypes(packed) {
  const sp = ((packed >>> 16) & 0xff) | 0;
  const items = [];
  for (let i = 0; i < Math.min(sp, 6); i++) {
    const t = (packed >>> (i * 2)) & 3;
    items.push(t === 2 ? "i64" : "i32");
  }
  return { sp, items };
}

// ============================================================================
// MODE 0: CDCL SAT SOLVER — 1-UIP IMPLICATION GRAPH, WITNESS & RUP RIBBON
// ============================================================================
function readRupFromRaw(rupSteps, rOff, rLen, rLits) {
  const cnt = clamp(Number(rupSteps) || 0, 0, 10);
  const out = [];
  for (let i = 0; i < cnt; i++) {
    const off = rOff[i] || 0;
    const len = clamp(rLen[i] || 0, 0, 6);
    const arr = [];
    for (let k = 0; k < len; k++) arr.push(rLits[off + k] || 0);
    out.push({ idx: i, empty: (rLen[i] || 0) === 0, lits: arr });
  }
  return out;
}

function buildFallbackSatDag(sat, rupClauses, preset) {
  const nodes = [];
  const edges = [];
  const levelCounts = [2, 3, 3, 2, 1, 0, 0, 0];
  if (sat) {
    const spec = [
      { id: "sat:0", lit: 1, v: 1, lv: 0, col: 0, row: 0, isDec: true, isConflict: false, label: "x1", sub: "DEC@0" },
      { id: "sat:1", lit: -9, v: 9, lv: 1, col: 0, row: 1, isDec: true, isConflict: false, label: "¬x9", sub: "DEC@1" },
      { id: "sat:2", lit: 12, v: 12, lv: 1, col: 1, row: 0, isDec: false, isConflict: false, label: "x12", sub: "C4@L1" },
      { id: "sat:3", lit: -18, v: 18, lv: 1, col: 1, row: 1, isDec: false, isConflict: false, label: "¬x18", sub: "C9@L1" },
      { id: "sat:4", lit: 23, v: 23, lv: 2, col: 1, row: 2, isDec: false, isConflict: false, label: "x23", sub: "C14@L2" },
      { id: "sat:5", lit: -31, v: 31, lv: 2, col: 2, row: 0, isDec: false, isConflict: false, label: "¬x31", sub: "C22@L2" },
      { id: "sat:6", lit: 36, v: 36, lv: 2, col: 2, row: 1, isDec: false, isConflict: false, label: "x36", sub: "C27@L2" },
      { id: "sat:7", lit: -44, v: 44, lv: 3, col: 3, row: 0, isDec: false, isConflict: false, label: "¬x44", sub: "C31@L3" },
      { id: "sat:8", lit: 52, v: 52, lv: 3, col: 3, row: 1, isDec: false, isConflict: false, label: "x52", sub: "C38@L3" },
    ];
    for (const n of spec) nodes.push(n);
    const hasLearned = rupClauses.length > 0;
    const cols = hasLearned ? 5 : 4;
    if (hasLearned) {
      const cnt = Math.min(3, rupClauses.length);
      for (let i = 0; i < cnt; i++) {
        const c = rupClauses[i];
        nodes.push({
          id: `sat:uip${i}`,
          lit: c.lits[0] || 1,
          v: Math.abs(c.lits[0] || 1),
          lv: 0,
          col: 4,
          row: i,
          isDec: false,
          isConflict: true,
          label: `UIP-C${c.idx}`,
          sub: `${c.lits.length}L LRN`,
        });
      }
    }
    edges.push(
      { from: nodes[0], to: nodes[2], kind: "prop" },
      { from: nodes[0], to: nodes[3], kind: "prop" },
      { from: nodes[1], to: nodes[3], kind: "prop" },
      { from: nodes[1], to: nodes[4], kind: "prop" },
      { from: nodes[2], to: nodes[5], kind: "prop" },
      { from: nodes[3], to: nodes[6], kind: "prop" },
      { from: nodes[4], to: nodes[6], kind: "prop" },
      { from: nodes[5], to: nodes[7], kind: "prop" },
      { from: nodes[6], to: nodes[8], kind: "prop" },
    );
    if (hasLearned) {
      for (const u of nodes.filter((m) => m.isConflict)) {
        edges.push({ from: nodes[7], to: u, kind: "conflict" });
        edges.push({ from: nodes[8], to: u, kind: "conflict" });
      }
    }
    return { nodes, edges, cols, levelCounts };
  }

  // UNSAT fallback
  const lits = preset === 3 ? [1, -2, 4, -5, 7, -8, 10, -11] : [1, -3, 5, -7, 9, -11];
  const cols = 4;
  lits.forEach((lit, idx) => {
    const col = Math.min(2, Math.floor(idx / Math.ceil(lits.length / 3)));
    const row = idx % Math.ceil(lits.length / 3);
    nodes.push({
      id: `sat:${idx}`,
      lit,
      v: Math.abs(lit),
      lv: col,
      col,
      row,
      isDec: col === 0,
      isConflict: col === 2,
      label: `${lit > 0 ? "" : "¬"}x${Math.abs(lit)}`,
      sub: col === 0 ? "ASM@0" : `RUP#${idx}`,
    });
  });
  const bot = { id: "sat:bot", lit: 0, v: 0, lv: 3, col: 3, row: 0, isDec: false, isConflict: true, label: "κ · □", sub: "UNSAT CUT" };
  nodes.push(bot);
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const nextCol = nodes.filter((b) => b.col === a.col + 1);
    if (nextCol.length) {
      const target = nextCol[i % nextCol.length];
      edges.push({ from: a, to: target, kind: target === bot ? "conflict" : "prop" });
    }
  }
  return { nodes, edges, cols, levelCounts: [3, 3, 2, 1, 0, 0, 0, 0] };
}

function buildSatDagFromRaw(s, sat, rupClauses) {
  const nVars = clamp(Number(s.vars ?? s.nVars ?? 64) | 0, 1, 64);
  const levels = s.levels;
  const reasons = s.reasons;
  const trail = s.trail;
  const clOff = s.clOff;
  const clLen = s.clLen;
  const lits = s.lits;

  const nodes = [];
  const edges = [];
  const levelCounts = new Array(8).fill(0);
  const nodeByVar = new Map();

  if (sat && trail && levels && reasons) {
    const raw = [];
    for (let i = 0; i < nVars && i < trail.length; i++) {
      const lit = trail[i];
      if (!lit) break;
      const v = Math.abs(lit);
      if (v < 1 || v > nVars) continue;
      const lv = clamp(levels[v] || 0, 0, 7);
      levelCounts[lv]++;
      raw.push({ lit, v, lv, reason: reasons[v], idx: i });
    }
    const picked = [];
    const decisions = raw.filter((r) => r.reason < 0);
    const props = raw.filter((r) => r.reason >= 0);
    decisions.slice(0, 3).forEach((d) => picked.push({ ...d, layer: 0 }));
    const propBuckets = 3;
    const stride = Math.max(1, Math.floor(props.length / 9));
    for (let k = 0; k < props.length && picked.length < 11; k += stride) {
      const p = props[k];
      const layer = Math.min(propBuckets, 1 + Math.floor((k / Math.max(1, props.length)) * propBuckets));
      picked.push({ ...p, layer });
    }
    if (!picked.length) return buildFallbackSatDag(true, rupClauses, s.preset);

    const rowsInCol = new Map();
    picked.forEach((p, idx) => {
      const col = p.layer;
      const row = rowsInCol.get(col) || 0;
      rowsInCol.set(col, row + 1);
      const n = {
        id: `sat:${idx}`,
        lit: p.lit,
        v: p.v,
        lv: p.lv,
        col,
        row,
        isDec: p.reason < 0,
        isConflict: false,
        reason: p.reason,
        label: `${p.lit > 0 ? "" : "¬"}x${p.v}`,
        sub: p.reason < 0 ? `DEC@${p.lv}` : `C${p.reason}@L${p.lv}`,
      };
      nodes.push(n);
      nodeByVar.set(p.v, n);
    });

    const hasLearned = rupClauses.length > 0;
    const cols = hasLearned ? 5 : 4;
    if (hasLearned) {
      const learnedCount = Math.min(3, rupClauses.length);
      for (let i = 0; i < learnedCount; i++) {
        const c = rupClauses[i];
        const firstLit = c.lits[0] || 1;
        nodes.push({
          id: `sat:uip${i}`,
          lit: firstLit,
          v: Math.abs(firstLit),
          lv: 0,
          col: 4,
          row: i,
          isDec: false,
          isConflict: true,
          reason: -3,
          label: `UIP-C${c.idx}`,
          sub: `${c.lits.length}L LRN`,
        });
      }
    }

    for (const n of nodes) {
      if (n.isConflict) {
        const prevCol = nodes.filter((m) => !m.isConflict && m.col === 3);
        const fallbackPrev = prevCol.length ? prevCol : nodes.filter((m) => !m.isConflict && m.col === 2);
        if (fallbackPrev.length) {
          const s1 = fallbackPrev[n.row % fallbackPrev.length];
          const s2 = fallbackPrev[(n.row + 1) % fallbackPrev.length];
          edges.push({ from: s1, to: n, kind: "conflict" });
          if (s2 !== s1) edges.push({ from: s2, to: n, kind: "conflict" });
        }
        continue;
      }
      if (n.col === 0) continue;
      let added = 0;
      if (clOff && clLen && lits && n.reason >= 0 && n.reason < clOff.length) {
        const off = clOff[n.reason];
        const len = Math.min(8, clLen[n.reason] || 0);
        for (let k = 0; k < len; k++) {
          const av = Math.abs(lits[off + k] || 0);
          if (av !== n.v && nodeByVar.has(av)) {
            const src = nodeByVar.get(av);
            if (src.col < n.col) {
              edges.push({ from: src, to: n, kind: "prop" });
              added++;
              if (added >= 2) break;
            }
          }
        }
      }
      if (added === 0) {
        const prev = nodes.filter((m) => !m.isConflict && m.col === n.col - 1);
        if (prev.length) {
          edges.push({ from: prev[n.row % prev.length], to: n, kind: "prop" });
        }
      }
    }
    return { nodes, edges, cols, levelCounts };
  }

  // UNSAT from RUP clauses
  const cols = clamp(rupClauses.length || 4, 4, 5);
  const usedLits = [];
  for (let i = 0; i < Math.min(rupClauses.length, 6); i++) {
    for (const l of rupClauses[i].lits) {
      if (usedLits.length < 9 && !usedLits.includes(l)) usedLits.push(l);
    }
  }
  if (usedLits.length < 6) return buildFallbackSatDag(false, rupClauses, s.preset);
  const perCol = Math.ceil(usedLits.length / (cols - 1));
  usedLits.forEach((lit, idx) => {
    const col = Math.min(cols - 2, Math.floor(idx / perCol));
    const row = idx % perCol;
    levelCounts[col]++;
    nodes.push({
      id: `sat:${idx}`,
      lit,
      v: Math.abs(lit),
      lv: col,
      col,
      row,
      isDec: col === 0,
      isConflict: col === cols - 2,
      label: `${lit > 0 ? "" : "¬"}x${Math.abs(lit)}`,
      sub: col === 0 ? "ASM@0" : `RUP#${idx}`,
    });
  });
  const botNode = {
    id: "sat:bot",
    lit: 0,
    v: 0,
    lv: cols - 1,
    col: cols - 1,
    row: 0,
    isDec: false,
    isConflict: true,
    label: "κ · □",
    sub: "UNSAT CUT",
  };
  nodes.push(botNode);
  levelCounts[cols - 1] = 1;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const nextColNodes = nodes.filter((b) => b.col === a.col + 1);
    if (nextColNodes.length) {
      const target = nextColNodes[i % nextColNodes.length];
      edges.push({ from: a, to: target, kind: target === botNode ? "conflict" : "prop" });
    }
  }
  for (const n of nodes.filter((m) => m.col === cols - 2)) {
    if (!edges.some((e) => e.from === n && e.to === botNode)) {
      edges.push({ from: n, to: botNode, kind: "conflict" });
    }
  }
  return { nodes, edges, cols, levelCounts };
}

function normalizeSatState(state) {
  const s = state || {};
  const preset = clamp(Number(s.preset ?? s.satPreset ?? 0) | 0, 0, 3);
  const sat = s.sat !== undefined
    ? Boolean(s.sat)
    : s.status !== undefined
      ? Number(s.status) === 1
      : s.satStatus !== undefined
        ? Number(s.satStatus) === 1
        : preset !== 3;
  const verified = s.verified !== undefined ? Boolean(s.verified) : s.satVerified !== undefined ? Boolean(s.satVerified) : true;
  const defaultVars = [64, 16, 30, 12][preset];
  const defaultClauses = [744, 84, 85, 22][preset];
  const vars = Number(s.vars ?? s.nVars ?? defaultVars) | 0;
  const origClauses = Number(s.origClauses ?? s.clauses ?? defaultClauses) | 0;
  const decisions = Number(s.decisions ?? (preset === 3 ? 12 : 11)) | 0;
  const props = Number(s.props ?? s.unitProps ?? s.propagations ?? (preset === 3 ? 38 : 64)) | 0;
  const learned = Number(s.learned ?? (preset === 3 ? 6 : 3)) | 0;
  const rupSteps = Number(s.rupSteps ?? (preset === 3 ? 7 : 3)) | 0;
  const lockOn = Boolean(s.lockOn ?? s.satLockOn ?? false);
  const lockCol = Number(s.lockCol ?? s.satLockCol ?? 0) | 0;

  let board;
  if (s.board && s.board.length) {
    board = Array.from(s.board);
  } else if (s.witness && s.witness.length) {
    board = Array.from(s.witness);
  } else if (preset === 0) {
    board = [0, 4, 7, 5, 2, 6, 1, 3];
  } else if (preset === 1) {
    board = [1, 3, 0, 2];
  } else if (preset === 2) {
    board = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0];
  } else {
    board = [0, 1, 2, 0];
  }

  let rupClauses;
  if (Array.isArray(s.rupClauses)) {
    rupClauses = s.rupClauses;
  } else if (s.rOff && s.rLen && s.rLits) {
    rupClauses = readRupFromRaw(rupSteps, s.rOff, s.rLen, s.rLits);
  } else if (!sat) {
    rupClauses = [
      { idx: 0, empty: false, lits: [-1, -4] },
      { idx: 1, empty: false, lits: [-2, -5] },
      { idx: 2, empty: false, lits: [-7, -10] },
      { idx: 3, empty: true, lits: [] },
    ];
  } else {
    rupClauses = [
      { idx: 0, empty: false, lits: [-12, -18, 23] },
      { idx: 1, empty: false, lits: [-31, 36] },
      { idx: 2, empty: false, lits: [-44, 52, -9] },
    ];
  }

  let dag;
  if (s.dag && Array.isArray(s.dag.nodes) && Array.isArray(s.dag.edges)) {
    dag = s.dag;
  } else if (s.trail || s.rOff) {
    dag = buildSatDagFromRaw({ ...s, preset, vars }, sat, rupClauses);
  } else {
    dag = buildFallbackSatDag(sat, rupClauses, preset);
  }

  return {
    preset, sat, verified, vars, origClauses, decisions, props, learned, rupSteps,
    lockOn, lockCol, board, rupClauses, dag,
  };
}

export function drawSatStage(ctx, w, h, state = {}) {
  const s = normalizeSatState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const pad = narrow ? 6 : 8;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    "01 · CDCL SAT SOLVER — 1-UIP IMPLICATION & RUP",
    "01 CDCL SAT",
    [
      { text: SAT_NAMES[s.preset], color: PAL.info, border: PAL.rule },
      { text: `${s.vars}V · ${s.origClauses}C`, color: PAL.secondary, border: PAL.rule },
      {
        text: s.sat ? (s.verified ? "SAT · VERIFIED" : "SAT") : `UNSAT □ · RUP ${s.rupSteps}`,
        color: s.sat ? PAL.ok : PAL.fault,
        bg: hexAlpha(s.sat ? PAL.ok : PAL.fault, 0.1),
        border: hexAlpha(s.sat ? PAL.ok : PAL.fault, 0.55),
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyH = Math.max(120, h - bodyY - pad);
  const bodyW = Math.max(120, w - pad * 2);
  const topH = Math.round(bodyH * 0.78) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(52, bodyH - topH - pad);

  let dagBox;
  let witBox;
  if (narrow) {
    const dH = Math.round(topH * 0.52) - 3;
    dagBox = { x: pad, y: bodyY, w: bodyW, h: dH };
    witBox = { x: pad, y: bodyY + dH + 6, w: bodyW, h: topH - dH - 6 };
  } else {
    const dW = Math.round(bodyW * 0.64) - Math.round(pad * 0.5);
    dagBox = { x: pad, y: bodyY, w: dW, h: topH };
    witBox = { x: pad + dW + pad, y: bodyY, w: bodyW - dW - pad, h: topH };
  }

  // ---- 1. Left 64%: 1-UIP Implication Graph & Conflict Cut ----
  const dagPlate = drawPlate(
    ctx,
    dagBox.x,
    dagBox.y,
    dagBox.w,
    dagBox.h,
    narrow ? "1-UIP IMPLICATION DAG" : "1-UIP IMPLICATION GRAPH & CONFLICT CUT",
    s.sat ? `${s.dag.nodes.length} LITS · ${s.learned} LRN` : "CONFLICT → □",
    s.sat ? PAL.info : PAL.fault,
  );
  const dagRect = { x: dagPlate.x, y: dagPlate.y, w: dagPlate.w, h: dagPlate.h };

  const stripH = narrow ? 26 : 32;
  const graphH = Math.max(56, dagPlate.innerH - stripH - 4);
  const gRect = {
    x: dagPlate.innerX + 6,
    y: dagPlate.innerY + 4,
    w: Math.max(60, dagPlate.innerW - 12),
    h: graphH - 4,
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(dagPlate.innerX, dagPlate.innerY, dagPlate.innerW, dagPlate.innerH);
  ctx.clip();

  drawGrid(ctx, gRect, Math.max(4, s.dag.cols), 4);

  const cols = Math.max(2, s.dag.cols || 4);
  const colCounts = new Array(cols).fill(0);
  for (const n of s.dag.nodes) {
    const c = clamp(n.col | 0, 0, cols - 1);
    colCounts[c] = Math.max(colCounts[c], (n.row | 0) + 1);
  }

  const colHeaderH = 14;
  const plotY = gRect.y + colHeaderH;
  const plotH = Math.max(32, gRect.h - colHeaderH - 4);
  const colW = gRect.w / cols;
  const nodeW = clamp(Math.floor(colW * 0.72), narrow ? 44 : 52, 86);
  const nodeH = clamp(Math.floor(plotH / Math.max(3, Math.max(...colCounts)) - 8), 22, 34);

  // Column labels
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = 0; c < cols; c++) {
    const cx = gRect.x + (c + 0.5) * colW;
    const isCutCol = c === cols - 1;
    ctx.fillStyle = isCutCol ? PAL.fault : PAL.muted;
    ctx.fillText(isCutCol ? "1-UIP" : `L${c}`, cx, gRect.y + 6);
  }

  // Position nodes
  const posNodes = s.dag.nodes.map((n) => {
    const c = clamp(n.col | 0, 0, cols - 1);
    const rowsHere = Math.max(1, colCounts[c]);
    const nx = gRect.x + (c + 0.5) * colW;
    const ny = plotY + (((n.row | 0) + 0.5) / rowsHere) * plotH;
    return { ...n, x: nx, y: ny, bx: Math.round(nx - nodeW * 0.5), by: Math.round(ny - nodeH * 0.5), bw: nodeW, bh: nodeH };
  });
  const byId = new Map(posNodes.map((n) => [n.id, n]));

  // Vertical dashed 1-UIP Conflict Cut line
  const cutX = px(gRect.x + (cols - 1) * colW);
  ctx.save();
  ctx.strokeStyle = PAL.fault;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(cutX, plotY);
  ctx.lineTo(cutX, plotY + plotH);
  ctx.stroke();
  ctx.setLineDash([]);
  if (!narrow && gRect.w > 240) {
    drawTag(ctx, cutX, plotY + 2, s.sat ? "1-UIP CONFLICT CUT" : "CONFLICT CUT → □", PAL.fault, PAL.bed, hexAlpha(PAL.fault, 0.7), "center", 13);
  }
  ctx.restore();

  // Detect hover node
  let hoveredNode = null;
  if (ptr && inRect(ptr, dagRect)) {
    for (const n of posNodes) {
      if (ptr.x >= n.bx && ptr.x <= n.bx + n.bw && ptr.y >= n.by && ptr.y <= n.by + n.bh) {
        hoveredNode = n;
        break;
      }
    }
  }

  // Implication edges (crisp straight / orthogonal polylines)
  for (const e of s.dag.edges) {
    const a = byId.get(e.from?.id ?? e.from);
    const b = byId.get(e.to?.id ?? e.to);
    if (!a || !b) continue;
    const isConfl = e.kind === "conflict";
    const focused = !hoveredNode || hoveredNode.id === a.id || hoveredNode.id === b.id;
    const x1 = a.bx + a.bw;
    const y1 = a.y;
    const x2 = b.bx;
    const y2 = b.y;
    const midX = (x1 + x2) * 0.5;
    drawPolylineArrow(
      ctx,
      [[x1, y1], [midX, y1], [midX, y2], [x2, y2]],
      {
        color: isConfl ? PAL.signal : PAL.info,
        width: isConfl ? 1.5 : 1.15,
        dashed: isConfl,
        head: 5,
        alpha: focused ? 0.92 : 0.18,
      },
    );
  }

  // Crisp square literal nodes
  for (const n of posNodes) {
    const isHov = hoveredNode && hoveredNode.id === n.id;
    const related = !hoveredNode || isHov || s.dag.edges.some((e) => {
      const fid = e.from?.id ?? e.from;
      const tid = e.to?.id ?? e.to;
      return (fid === hoveredNode.id && tid === n.id) || (tid === hoveredNode.id && fid === n.id);
    });
    const accent = n.isConflict ? PAL.fault : (n.isDec ? PAL.warn : PAL.info);

    ctx.save();
    ctx.globalAlpha = related ? 1 : 0.3;
    ctx.fillStyle = n.isConflict ? hexAlpha(PAL.fault, 0.12) : PAL.face;
    ctx.fillRect(n.bx, n.by, n.bw, n.bh);
    ctx.strokeStyle = isHov ? PAL.signal : accent;
    ctx.lineWidth = isHov ? 1.5 : 1;
    ctx.strokeRect(n.bx + 0.5, n.by + 0.5, n.bw - 1, n.bh - 1);
    ctx.fillStyle = isHov ? PAL.signal : accent;
    ctx.fillRect(n.bx, n.by, n.bw, 2);

    ctx.fillStyle = PAL.ink;
    ctx.font = `700 ${nodeH < 26 ? 9 : 10}px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, n.label, n.bw - 6), n.x, n.by + (nodeH < 26 ? n.bh * 0.52 : n.bh * 0.38));

    if (nodeH >= 26) {
      ctx.fillStyle = accent;
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, n.sub, n.bw - 6), n.x, n.by + n.bh * 0.74);
    }
    ctx.restore();
  }

  // Bottom Decision-Level Distribution Bar Strip
  const stripY = dagPlate.innerY + dagPlate.innerH - stripH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(dagPlate.innerX, stripY, dagPlate.innerW, stripH);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dagPlate.innerX, px(stripY));
  ctx.lineTo(dagPlate.innerX + dagPlate.innerW, px(stripY));
  ctx.stroke();

  const lblW = narrow ? 46 : 92;
  ctx.fillStyle = PAL.muted;
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(narrow ? "LEVELS" : "DECISION LEVELS", dagPlate.innerX + 6, stripY + stripH * 0.5);

  const lvCounts = s.dag.levelCounts || [0, 0, 0, 0, 0, 0, 0, 0];
  const maxLv = Math.max(1, ...lvCounts);
  const barsX = dagPlate.innerX + lblW;
  const barsW = Math.max(60, dagPlate.innerW - lblW - 6);
  const segW = barsW / 8;
  const maxBarH = Math.max(8, stripH - 14);
  for (let lv = 0; lv < 8; lv++) {
    const cnt = lvCounts[lv] || 0;
    const sx = Math.round(barsX + lv * segW) + 1;
    const sw = Math.max(4, Math.floor(segW) - 3);
    const bh = cnt > 0 ? Math.max(3, Math.round((cnt / maxLv) * maxBarH)) : 1;
    const by = stripY + 2;
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(sx, by, sw, maxBarH);
    ctx.fillStyle = cnt > 0 ? (lv === 0 ? PAL.ok : (s.sat ? PAL.info : PAL.fault)) : PAL.rule;
    ctx.fillRect(sx, by + maxBarH - bh, sw, bh);
    ctx.fillStyle = cnt > 0 ? PAL.secondary : PAL.muted;
    ctx.font = `500 7.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(narrow ? `${lv}` : `L${lv}:${cnt}`, sx + sw * 0.5, stripY + stripH - 5);
  }
  ctx.restore();

  // ---- 2. Right 36%: Interactive Model Witness + 4-Row Solver Counts ----
  const witPlate = drawPlate(
    ctx,
    witBox.x,
    witBox.y,
    witBox.w,
    witBox.h,
    s.sat ? "MODEL WITNESS" : "CONTRADICTION WITNESS",
    s.preset <= 1 ? (s.lockOn ? `Q0 LOCK c${s.lockCol}` : "CLICK COL") : SAT_NAMES[s.preset],
    s.lockOn ? PAL.warn : PAL.muted,
  );

  const boardCols = [];
  const countsH = narrow ? 48 : 66;
  const visX = witPlate.innerX + 8;
  const visY = witPlate.innerY + 6;
  const visW = Math.max(40, witPlate.innerW - 16);
  const visH = Math.max(40, witPlate.innerH - countsH - 12);

  ctx.save();
  ctx.beginPath();
  ctx.rect(witPlate.innerX, witPlate.innerY, witPlate.innerW, witPlate.innerH);
  ctx.clip();

  let hoveredBoardCol = -1;
  if (s.preset === 0 || s.preset === 1) {
    const n = s.preset === 0 ? 8 : 4;
    const side = Math.max(36, Math.floor(Math.min(visW, visH)));
    const cell = side / n;
    const bx = Math.round(visX + (visW - side) * 0.5);
    const by = Math.round(visY + (visH - side) * 0.5);

    for (let c = 0; c < n; c++) {
      const colRect = { col: c, x: bx + c * cell, y: by, w: cell, h: side };
      boardCols.push(colRect);
      if (ptr && inRect(ptr, colRect)) hoveredBoardCol = c;
    }

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cx = Math.round(bx + c * cell);
        const cy = Math.round(by + r * cell);
        const cw = Math.ceil(cell);
        const ch = Math.ceil(cell);
        ctx.fillStyle = (r + c) % 2 === 0 ? PAL.raised : PAL.face;
        ctx.fillRect(cx, cy, cw, ch);
      }
    }

    if (hoveredBoardCol >= 0) {
      ctx.fillStyle = hexAlpha(PAL.signal, 0.14);
      ctx.fillRect(Math.round(bx + hoveredBoardCol * cell), by, Math.ceil(cell), side);
    }

    if (s.lockOn) {
      const lc = ((s.lockCol % n) + n) % n;
      const lx = Math.round(bx + lc * cell);
      ctx.fillStyle = hexAlpha(PAL.warn, 0.14);
      ctx.fillRect(lx, by, Math.ceil(cell), side);
      ctx.strokeStyle = PAL.warn;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(lx + 0.5, by + 0.5, Math.ceil(cell) - 1, side - 1);
      ctx.fillStyle = PAL.warn;
      ctx.fillRect(lx, by, Math.ceil(cell), 2);
    }

    if (s.sat) {
      const qPad = Math.max(2, Math.floor(cell * 0.16));
      for (let r = 0; r < n; r++) {
        const c = clamp(Number(s.board[r] ?? 0) | 0, 0, n - 1);
        const qx = Math.round(bx + c * cell) + qPad;
        const qy = Math.round(by + r * cell) + qPad;
        const qs = Math.max(6, Math.floor(cell) - qPad * 2);
        const isLockedQ = r === 0 && s.lockOn;
        ctx.fillStyle = isLockedQ ? PAL.signal : PAL.info;
        ctx.fillRect(qx, qy, qs, qs);
        ctx.strokeStyle = PAL.bed;
        ctx.lineWidth = 1;
        ctx.strokeRect(qx + 0.5, qy + 0.5, qs - 1, qs - 1);
        if (qs >= 10) {
          ctx.fillStyle = PAL.bed;
          ctx.font = `700 ${clamp(Math.round(qs * 0.62), 8, 12)}px ${FONT_MONO}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("Q", qx + qs * 0.5, qy + qs * 0.53);
        }
      }
    } else {
      const ovH = Math.min(44, side * 0.45);
      const ovY = Math.round(by + (side - ovH) * 0.5);
      ctx.fillStyle = hexAlpha(PAL.bed, 0.92);
      ctx.fillRect(bx + 4, ovY, side - 8, ovH);
      ctx.strokeStyle = PAL.fault;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx + 4.5, ovY + 0.5, side - 9, ovH - 1);
      ctx.fillStyle = PAL.fault;
      ctx.font = `700 9.5px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`UNSAT @ Q(0,${((s.lockCol % n) + n) % n})`, bx + side * 0.5, ovY + ovH * 0.36);
      ctx.fillStyle = PAL.ok;
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillText("RUP □ CERTIFIED", bx + side * 0.5, ovY + ovH * 0.72);
    }

    ctx.strokeStyle = PAL.edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, side - 1, side - 1);
  } else if (s.preset === 2) {
    // 10-node Petersen graph with 3-coloring (#ff713d, #9ccbdb, #9bd8b2)
    const cx = visX + visW * 0.5;
    const cy = visY + visH * 0.5;
    const rOut = Math.max(24, Math.min(visW, visH) * 0.42);
    const rIn = rOut * 0.48;
    const pts = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI * 2) / 5;
      pts.push([cx + rOut * Math.cos(a), cy + rOut * Math.sin(a)]);
    }
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI * 2) / 5;
      pts.push([cx + rIn * Math.cos(a), cy + rIn * Math.sin(a)]);
    }
    ctx.strokeStyle = PAL.edge;
    ctx.lineWidth = 1.1;
    for (const [a, b] of PET_EDGES) {
      ctx.beginPath();
      ctx.moveTo(pts[a][0], pts[a][1]);
      ctx.lineTo(pts[b][0], pts[b][1]);
      ctx.stroke();
    }
    const palette3 = [PAL.signal, PAL.info, PAL.ok];
    const tile = clamp(Math.floor(rOut * 0.28), 14, 20);
    for (let i = 0; i < 10; i++) {
      const col = palette3[((Number(s.board[i] ?? i) % 3) + 3) % 3];
      const tx = Math.round(pts[i][0] - tile * 0.5);
      const ty = Math.round(pts[i][1] - tile * 0.5);
      ctx.fillStyle = col;
      ctx.fillRect(tx, ty, tile, tile);
      ctx.strokeStyle = PAL.bed;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, tile - 1, tile - 1);
      ctx.fillStyle = PAL.bed;
      ctx.font = `700 8px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`v${i}`, tx + tile * 0.5, ty + tile * 0.54);
    }
  } else {
    // PHP(4,3) Pigeonhole UNSAT matrix + RUP certificate badge
    const colsH = 3;
    const rowsP = 4;
    const matH = Math.max(44, visH - 22);
    const lblW2 = 28;
    const cellW = Math.floor((visW - lblW2 - 6) / colsH);
    const cellH = Math.floor((matH - 16) / rowsP);
    const mx0 = visX + lblW2;
    const my0 = visY + 14;

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let hIdx = 0; hIdx < colsH; hIdx++) {
      ctx.fillStyle = PAL.info;
      ctx.fillText(`H${hIdx}`, mx0 + (hIdx + 0.5) * cellW, visY + 6);
    }
    for (let pIdx = 0; pIdx < rowsP; pIdx++) {
      const ry = my0 + pIdx * cellH;
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "right";
      ctx.fillText(`P${pIdx}`, mx0 - 5, ry + cellH * 0.5);
      for (let hIdx = 0; hIdx < colsH; hIdx++) {
        const cx = mx0 + hIdx * cellW;
        const clash = (pIdx === 0 || pIdx === 3) && hIdx === 0;
        const assigned = pIdx === hIdx || (pIdx === 3 && hIdx === 0);
        ctx.fillStyle = clash ? hexAlpha(PAL.fault, 0.24) : (assigned ? hexAlpha(PAL.info, 0.14) : PAL.face);
        ctx.fillRect(cx + 1, ry + 1, cellW - 2, cellH - 2);
        ctx.strokeStyle = clash ? PAL.fault : (assigned ? PAL.info : PAL.rule);
        ctx.strokeRect(cx + 1.5, ry + 1.5, cellW - 3, cellH - 3);
        ctx.fillStyle = clash ? PAL.fault : (assigned ? PAL.info : PAL.muted);
        ctx.textAlign = "center";
        ctx.fillText(clash ? "×2" : (assigned ? "1" : "0"), cx + cellW * 0.5, ry + cellH * 0.52);
      }
    }
    drawTag(
      ctx,
      visX + visW * 0.5,
      visY + visH - 15,
      `PHP(4,3) UNSAT · RUP □ (${s.rupSteps})`,
      PAL.fault,
      hexAlpha(PAL.fault, 0.12),
      hexAlpha(PAL.fault, 0.6),
      "center",
      15,
    );
  }

  // 4-row solver telemetry below witness
  const statTop = witPlate.innerY + witPlate.innerH - countsH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(witPlate.innerX, statTop, witPlate.innerW, countsH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(witPlate.innerX, px(statTop));
  ctx.lineTo(witPlate.innerX + witPlate.innerW, px(statTop));
  ctx.stroke();

  const stats = [
    ["DECISIONS", String(s.decisions), PAL.ink],
    ["UNIT PROPS", String(s.props), PAL.info],
    ["1-UIP LEARNED", String(s.learned), PAL.warn],
    ["RUP STEPS", String(s.rupSteps), s.sat ? PAL.ok : PAL.fault],
  ];
  const rowH = countsH / 4;
  ctx.font = `500 ${narrow ? 8.2 : 8.8}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  stats.forEach(([k, v, col], idx) => {
    const sy = statTop + idx * rowH;
    if (idx > 0) {
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
      ctx.beginPath();
      ctx.moveTo(witPlate.innerX + 6, px(sy));
      ctx.lineTo(witPlate.innerX + witPlate.innerW - 6, px(sy));
      ctx.stroke();
    }
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(k, witPlate.innerX + 8, sy + rowH * 0.52);
    ctx.fillStyle = col;
    ctx.textAlign = "right";
    ctx.fillText(v, witPlate.innerX + witPlate.innerW - 8, sy + rowH * 0.52);
  });
  ctx.restore();

  // ---- 3. Bottom 22%: 1-UIP Learned Clauses & RUP Proof Ribbon ----
  const ribPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    s.sat ? "1-UIP LEARNED CLAUSES & RUP PROOF RIBBON" : "CERTIFIED 1-UIP / RUP REFUTATION RIBBON (→ □)",
    s.sat ? `${s.rupClauses.length} LEARNED` : `EMPTY CLAUSE □`,
    s.sat ? PAL.warn : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(ribPlate.innerX, ribPlate.innerY, ribPlate.innerW, ribPlate.innerH);
  ctx.clip();

  const clauses = s.rupClauses.slice(0, 6);
  const cPad = 6;
  const cardH = Math.max(22, ribPlate.innerH - cPad * 2);
  const cardY = ribPlate.innerY + cPad;

  if (clauses.length > 0) {
    const maxCards = narrow ? Math.min(3, clauses.length) : Math.min(4, clauses.length);
    const gap = 6;
    const cardW = Math.max(72, Math.floor((ribPlate.innerW - cPad * 2 - gap * (maxCards - 1)) / maxCards));
    for (let i = 0; i < maxCards; i++) {
      const c = clauses[i];
      const cx = ribPlate.innerX + cPad + i * (cardW + gap);
      const isEmpty = Boolean(c.empty);
      const borderCol = isEmpty ? PAL.fault : (i === 0 ? PAL.signal : PAL.info);
      ctx.fillStyle = isEmpty ? hexAlpha(PAL.fault, 0.14) : PAL.face;
      ctx.fillRect(cx, cardY, cardW, cardH);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cardY + 0.5, cardW - 1, cardH - 1);
      ctx.fillStyle = borderCol;
      ctx.fillRect(cx, cardY, 2, cardH);

      const header = isEmpty ? `C${c.idx} · □ EMPTY` : `C${c.idx} · 1-UIP`;
      const body = isEmpty
        ? "UNSAT REFUTATION"
        : `(${(c.lits || []).map((l) => (l > 0 ? `x${l}` : `¬x${-l}`)).join(" ∨ ")})`;

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = borderCol;
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, header, cardW - 12), cx + 7, cardY + Math.min(11, cardH * 0.34));
      ctx.fillStyle = PAL.ink;
      ctx.font = `500 ${narrow ? 8.5 : 9.2}px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, body, cardW - 12), cx + 7, cardY + cardH * 0.7);
    }
  } else {
    const modelTxt = s.preset <= 1
      ? `WITNESS Q = [${s.board.slice(0, s.preset === 0 ? 8 : 4).join(", ")}] · 0 CONFLICTS`
      : `PETERSEN 3C = [${s.board.slice(0, 10).map((c) => ["O", "I", "G"][c % 3]).join(" ")}]`;
    ctx.fillStyle = PAL.ok;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, modelTxt, ribPlate.innerW - 16), ribPlate.innerX + 8, cardY + cardH * 0.5);
  }
  ctx.restore();

  if (hoveredNode && ptr) {
    drawTooltip(ctx, { x: 0, y: hh, w, h: h - hh }, ptr.x, ptr.y, [
      `${hoveredNode.label}  (${hoveredNode.sub})`,
      hoveredNode.isConflict ? "1-UIP learned conflict clause" : (hoveredNode.isDec ? "Decision branch literal" : "Unit-propagated literal"),
    ]);
  } else if (hoveredBoardCol >= 0 && ptr) {
    drawTooltip(ctx, { x: 0, y: hh, w, h: h - hh }, ptr.x, ptr.y, [
      `COLUMN ${hoveredBoardCol}`,
      "Click to lock Queen 0 column",
    ]);
  }

  ctx.restore();
  return { dagRect, boardCols };
}

// ============================================================================
// MODE 1: STRATIFIED DATALOG — FIXPOINT, PROVENANCE GRAPH & DELTA MATRIX
// ============================================================================
function normalizeDatalogState(state) {
  const s = state || {};
  const preset = clamp(Number(s.preset ?? s.dlPreset ?? 0) | 0, 0, 2);
  const ok = s.ok !== undefined
    ? Boolean(s.ok)
    : s.status !== undefined
      ? Number(s.status) === 1
      : s.dlStatus !== undefined
        ? Number(s.dlStatus) === 1
        : preset !== 2;
  const toggle = Boolean(s.toggle ?? s.dlToggle ?? s.bridgeOn ?? (preset === 0));

  let focus = 3;
  const rawFocus = s.focus ?? s.dlFocus ?? s.focusNode;
  if (typeof rawFocus === "string") {
    const idx = DL_NODES.indexOf(rawFocus);
    focus = idx >= 0 ? idx : 0;
  } else if (rawFocus !== undefined) {
    focus = clamp(Number(rawFocus) | 0, 0, 5);
  }

  const strataCnt = Number(s.strataCnt ?? s.strata ?? (preset === 2 ? 0 : 3)) | 0;
  const iters = Number(s.iters ?? (preset === 2 ? 0 : 4)) | 0;
  const edbCnt = Number(s.edbCnt ?? s.edb ?? (preset === 1 ? 9 : 8)) | 0;
  const idbCnt = Number(s.idbCnt ?? s.idb ?? (preset === 2 ? 0 : 11)) | 0;
  const negCnt = Number(s.negCnt ?? s.neg ?? (preset === 0 ? 1 : preset === 1 ? 2 : 2)) | 0;
  const relCnt = Number(s.relCnt ?? (preset === 0 ? 6 : preset === 1 ? 7 : 3)) | 0;

  let adj;
  if (s.adj && s.adj.length >= 36) {
    adj = s.adj;
  } else {
    adj = new Uint32Array(64);
    adj[0 * 8 + 1] = 1;
    adj[0 * 8 + 2] = 1;
    adj[1 * 8 + 2] = 1;
    if (toggle) adj[2 * 8 + 3] = 1;
    adj[3 * 8 + 4] = 1;
    adj[4 * 8 + 3] = 1;
  }

  let reachIter;
  if (s.reachIter && s.reachIter.length >= 36) {
    reachIter = s.reachIter;
  } else if (s.reach && s.reach.length >= 36) {
    reachIter = s.reach;
  } else {
    reachIter = new Uint32Array(64);
    reachIter[0 * 8 + 1] = 1;
    reachIter[0 * 8 + 2] = 1;
    reachIter[1 * 8 + 2] = 2;
    if (toggle) {
      reachIter[2 * 8 + 3] = 2;
      reachIter[3 * 8 + 4] = 3;
    }
  }

  let nodeStates;
  if (s.nodeStates && s.nodeStates.length >= 6) {
    nodeStates = Array.from(s.nodeStates).slice(0, 6);
  } else if (s.nst && s.nst.length >= 6) {
    nodeStates = Array.from(s.nst).slice(0, 6);
  } else {
    nodeStates = toggle ? [2, 1, 1, 1, 1, 0] : [2, 1, 1, 0, 0, 0];
  }

  let rbac;
  if (s.rbac && s.rbac.length >= 12) {
    rbac = Array.from(s.rbac);
  } else {
    // 3 users x 4 stride (READ, WRITE, DB)
    rbac = [
      2, 2, toggle ? 3 : 2, 0,
      2, 2, 0, 0,
      2, 0, 0, 0,
    ];
  }

  let relMeta;
  if (s.relMeta && s.relMeta.length >= 12) {
    relMeta = s.relMeta;
  } else if (preset === 0) {
    relMeta = [
      0, 6, 0, 0,
      0, 1, 0, 0,
      0, toggle ? 6 : 5, 0, 0,
      1, 0, toggle ? 5 : 3, 0,
      2, 0, toggle ? 1 : 3, 0,
      2, 0, toggle ? 5 : 3, 0,
    ];
  } else if (preset === 1) {
    relMeta = [
      0, 3, 0, 0,
      0, 2, 0, 0,
      1, 0, 6, 0,
      1, 0, 6, 0,
      0, toggle ? 1 : 0, 0, 0,
      2, 0, toggle ? 5 : 6, 0,
      2, 0, toggle ? 1 : 0, 0,
    ];
  } else {
    relMeta = [
      0, 2, 0, 0,
      99, 0, 0, 0,
      99, 0, 0, 0,
    ];
  }

  const provSteps = [];
  if (Array.isArray(s.provSteps)) {
    for (const stp of s.provSteps) provSteps.push(String(stp));
  } else if (s.prov && s.prov.length >= 4) {
    const plen = clamp(Number(s.provLen ?? Math.floor(s.prov.length / 4)) | 0, 0, 6);
    for (let i = 0; i < plen; i++) {
      const rid = s.prov[i * 4 + 1];
      const a = s.prov[i * 4 + 2] % 6;
      const b = s.prov[i * 4 + 3] % 6;
      if (rid === 1) provSteps.push("root(r) ⊢ reach(r)");
      else if (rid === 2) provSteps.push(`edge(${DL_NODES[a]},${DL_NODES[b]}) ⊢ reach(${DL_NODES[b]})`);
      else if (rid === 3) provSteps.push(`!reach(${DL_NODES[a]}) ⊢ unreachable(${DL_NODES[a]})`);
      else if (rid === 4) provSteps.push(`!unreachable(${DL_NODES[a]}) ⊢ covered(${DL_NODES[a]})`);
      else if (rid === 10) provSteps.push("user_role(alice,admin) ⊢ has_role");
      else if (rid === 11) provSteps.push("has_role ∧ perm(db) ⊢ grant_cand");
      else if (rid === 12) provSteps.push("!deny(alice,db) ⊢ allow");
      else if (rid === 13) provSteps.push("deny(alice,db) ⊢ blocked");
      else if (rid === 20) provSteps.push("FAIL-CLOSED: p ← !q ← !p");
      else provSteps.push("FAIL-CLOSED: paradox ← !paradox");
    }
  } else if (preset === 0) {
    provSteps.push("root(r) ⊢ reach(r)");
    provSteps.push("edge(r,b) ⊢ reach(b)");
    if (toggle) {
      provSteps.push("edge(b,c) ⊢ reach(c)");
      provSteps.push(`!reach(iso) ⊢ unreachable(iso)`);
    } else {
      provSteps.push(`!reach(${DL_NODES[focus]}) ⊢ unreachable(${DL_NODES[focus]})`);
    }
  } else if (preset === 1) {
    provSteps.push("user_role(alice,admin) ⊢ has_role");
    provSteps.push("has_role ∧ perm(db) ⊢ grant_cand");
    provSteps.push(toggle ? "deny(alice,db) ⊢ blocked(alice,db)" : "!deny(alice,db) ⊢ allow(alice,db)");
  } else {
    provSteps.push(toggle ? "FAIL-CLOSED: paradox(X) ← !paradox(X)" : "FAIL-CLOSED: p(X) ← !q(X), q(X) ← !p(X)");
    provSteps.push("NEGATIVE CYCLE IN STRATIFICATION GRAPH");
  }

  return {
    preset, ok, toggle, focus, strataCnt, iters, edbCnt, idbCnt, negCnt, relCnt,
    adj, reachIter, nodeStates, rbac, relMeta, provSteps,
  };
}

export function drawDatalogStage(ctx, w, h, state = {}) {
  const s = normalizeDatalogState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const pad = narrow ? 6 : 8;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(
    ctx,
    w,
    "02 · STRATIFIED DATALOG — SEMI-NAIVE FIXPOINT & PROVENANCE",
    "02 DATALOG",
    [
      { text: DL_NAMES[s.preset], color: PAL.info, border: PAL.rule },
      { text: `S:${s.strataCnt} · IT:${s.iters}`, color: PAL.secondary, border: PAL.rule },
      {
        text: s.ok ? `FIXPOINT · ${s.idbCnt} IDB` : "NEG CYCLE · REFUSED",
        color: s.ok ? PAL.ok : PAL.fault,
        bg: hexAlpha(s.ok ? PAL.ok : PAL.fault, 0.1),
        border: hexAlpha(s.ok ? PAL.ok : PAL.fault, 0.55),
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyH = Math.max(120, h - bodyY - pad);
  const bodyW = Math.max(120, w - pad * 2);

  let graphBox;
  let matBox;
  let provBox;
  if (narrow) {
    const gH = Math.round(bodyH * 0.46) - 4;
    const mH = Math.round(bodyH * 0.28) - 3;
    const pH = Math.max(58, bodyH - gH - mH - 12);
    graphBox = { x: pad, y: bodyY, w: bodyW, h: gH };
    matBox = { x: pad, y: bodyY + gH + 6, w: bodyW, h: mH };
    provBox = { x: pad, y: bodyY + gH + mH + 12, w: bodyW, h: pH };
  } else {
    const lW = Math.round(bodyW * 0.58) - Math.round(pad * 0.5);
    const rW = bodyW - lW - pad;
    const mH = Math.round(bodyH * 0.52) - Math.round(pad * 0.5);
    graphBox = { x: pad, y: bodyY, w: lW, h: bodyH };
    matBox = { x: pad + lW + pad, y: bodyY, w: rW, h: mH };
    provBox = { x: pad + lW + pad, y: bodyY + mH + pad, w: rW, h: bodyH - mH - pad };
  }

  // ---- 1. Left 58%: Interactive Stratified Fixpoint & Provenance Graph ----
  const graphPlate = drawPlate(
    ctx,
    graphBox.x,
    graphBox.y,
    graphBox.w,
    graphBox.h,
    narrow ? "STRATIFIED FIXPOINT GRAPH" : "INTERACTIVE STRATIFIED FIXPOINT & PROVENANCE GRAPH",
    `FOCUS: ${DL_NODES[s.focus]}`,
    PAL.signal,
  );
  const graphRect = { x: graphPlate.x, y: graphPlate.y, w: graphPlate.w, h: graphPlate.h };
  const nodeHits = [];

  const gx = graphPlate.innerX + 8;
  const gy = graphPlate.innerY + 8;
  const gw = Math.max(80, graphPlate.innerW - 16);
  const gh = Math.max(60, graphPlate.innerH - 16);

  ctx.save();
  ctx.beginPath();
  ctx.rect(graphPlate.innerX, graphPlate.innerY, graphPlate.innerW, graphPlate.innerH);
  ctx.clip();

  drawGrid(ctx, { x: gx, y: gy, w: gw, h: gh }, 6, 4);

  // 6 clickable square node positions (r, a, b, c, d, iso)
  const normPos = [
    { fx: 0.13, fy: 0.50, stratum: 0 }, // r
    { fx: 0.36, fy: 0.25, stratum: 0 }, // a
    { fx: 0.36, fy: 0.75, stratum: 0 }, // b
    { fx: 0.64, fy: 0.28, stratum: 1 }, // c
    { fx: 0.87, fy: 0.28, stratum: 1 }, // d
    { fx: 0.78, fy: 0.76, stratum: 2 }, // iso
  ];
  const nodeW = narrow ? 36 : 46;
  const nodeH = narrow ? 28 : 34;

  // Stratum background bands
  const bands = [
    { x: gx, w: gw * 0.48, lbl: "S0 · EDB", col: PAL.muted },
    { x: gx + gw * 0.49, w: gw * 0.51, lbl: "S1 IDB / S2 !NEG", col: PAL.info },
  ];
  for (const b of bands) {
    ctx.fillStyle = hexAlpha(b.col, 0.04);
    ctx.fillRect(Math.round(b.x), gy, Math.round(b.w), gh);
    ctx.strokeStyle = hexAlpha(b.col, 0.22);
    ctx.strokeRect(Math.round(b.x) + 0.5, gy + 0.5, Math.round(b.w) - 1, gh - 1);
    ctx.fillStyle = hexAlpha(b.col, 0.85);
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(b.lbl, Math.round(b.x) + 6, gy + 4);
  }

  const pts = normPos.map((p, i) => {
    const cx = gx + p.fx * gw;
    const cy = gy + 14 + p.fy * (gh - 20);
    const rx = Math.round(cx - nodeW * 0.5);
    const ry = Math.round(cy - nodeH * 0.5);
    nodeHits.push({ id: i, name: DL_NODES[i], x: rx, y: ry, w: nodeW, h: nodeH });
    return { i, name: DL_NODES[i], cx, cy, x: rx, y: ry, w: nodeW, h: nodeH };
  });

  // Provenance chain edge set for focused node
  const provEdgeSet = new Set();
  if (s.preset === 0) {
    // Trace shortest parent path from r(0) to focus if reachable
    const prev = new Int32Array(6).fill(-1);
    const q = [0];
    const seen = new Uint8Array(6);
    seen[0] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      for (let nxt = 0; nxt < 6; nxt++) {
        if (s.adj[cur * 8 + nxt] && !seen[nxt]) {
          seen[nxt] = 1;
          prev[nxt] = cur;
          q.push(nxt);
        }
      }
    }
    if (seen[s.focus]) {
      let c = s.focus;
      while (prev[c] >= 0) {
        provEdgeSet.add(`${prev[c]}>${c}`);
        c = prev[c];
      }
    }
  }

  if (s.preset === 0) {
    // Draw directed EDB + derived IDB reachability edges
    for (let a = 0; a < 6; a++) {
      for (let b = 0; b < 6; b++) {
        if (!s.adj[a * 8 + b]) continue;
        const p1 = pts[a];
        const p2 = pts[b];
        const deltaIt = s.reachIter[a * 8 + b] || 0;
        const inChain = provEdgeSet.has(`${a}>${b}`);
        const hasRev = Boolean(s.adj[b * 8 + a]);
        const dx = p2.cx - p1.cx;
        const dy = p2.cy - p1.cy;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;
        const nx = -uy;
        const ny = ux;
        const off = hasRev ? 9 : 0;
        const padEnd = Math.max(nodeW, nodeH) * 0.56;
        const x1 = p1.cx + ux * padEnd + nx * off;
        const y1 = p1.cy + uy * padEnd + ny * off;
        const x2 = p2.cx - ux * padEnd + nx * off;
        const y2 = p2.cy - uy * padEnd + ny * off;
        const col = inChain ? PAL.signal : (deltaIt > 0 ? PAL.info : PAL.muted);
        drawArrowLine(ctx, x1, y1, x2, y2, { color: col, width: inChain ? 2 : 1.3, head: 6 });

        if (deltaIt > 0 && !narrow) {
          const mx = (x1 + x2) * 0.5 + nx * (hasRev ? 8 : -9);
          const my = (y1 + y2) * 0.5 + ny * (hasRev ? 8 : -9);
          drawTag(ctx, mx, my - 7, `Δ${deltaIt}`, inChain ? PAL.signal : PAL.info, PAL.bed, hexAlpha(col, 0.7), "center", 13);
        }
      }
    }

    // Dormant negated/missing bridge b->c or !reach(iso) indicator
    if (!s.adj[2 * 8 + 3]) {
      drawArrowLine(ctx, pts[2].cx + nodeW * 0.4, pts[2].cy - nodeH * 0.4, pts[3].cx - nodeW * 0.4, pts[3].cy + nodeH * 0.4, {
        color: PAL.fault, width: 1.2, dashed: true, head: 5, alpha: 0.75,
      });
      drawTag(ctx, (pts[2].cx + pts[3].cx) * 0.5, (pts[2].cy + pts[3].cy) * 0.5 - 7, "!bridge", PAL.fault, PAL.bed, hexAlpha(PAL.fault, 0.6), "center", 13);
    }
    // Negated !reach edge from root to unreachable iso
    if (s.nodeStates[5] === 0) {
      drawArrowLine(ctx, pts[2].cx + nodeW * 0.5, pts[2].cy, pts[5].cx - nodeW * 0.5, pts[5].cy, {
        color: PAL.fault, width: 1.1, dashed: true, head: 5, alpha: 0.65,
      });
      if (!narrow) {
        drawTag(ctx, (pts[2].cx + pts[5].cx) * 0.5, (pts[2].cy + pts[5].cy) * 0.5 - 7, "!reach", PAL.fault, PAL.bed, hexAlpha(PAL.fault, 0.5), "center", 13);
      }
    }
  } else if (s.preset === 1) {
    // RBAC provenance graph over the 6 clickable square nodes
    const rbacEdges = [
      [0, 1, PAL.muted, false],
      [0, 2, PAL.muted, false],
      [1, 3, PAL.info, false],
      [2, 3, PAL.info, false],
      [3, 4, s.toggle ? PAL.fault : PAL.ok, s.toggle],
      [5, 4, PAL.fault, true],
    ];
    for (const [a, b, col, dashed] of rbacEdges) {
      const p1 = pts[a];
      const p2 = pts[b];
      const dx = p2.cx - p1.cx;
      const dy = p2.cy - p1.cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      const pEnd = Math.max(nodeW, nodeH) * 0.56;
      drawArrowLine(ctx, p1.cx + (dx / d) * pEnd, p1.cy + (dy / d) * pEnd, p2.cx - (dx / d) * pEnd, p2.cy - (dy / d) * pEnd, {
        color: col, width: 1.4, dashed, head: 6,
      });
    }
    if (!narrow) {
      drawTag(ctx, (pts[5].cx + pts[4].cx) * 0.5 + 16, (pts[5].cy + pts[4].cy) * 0.5 - 7, "!deny", PAL.fault, PAL.bed, hexAlpha(PAL.fault, 0.6), "center", 13);
    }
  } else {
    // Negative-cycle fail-closed graph
    const a = pts[1];
    const b = pts[3];
    if (s.toggle) {
      drawPolylineArrow(ctx, [
        [a.cx + nodeW * 0.5, a.cy - 6],
        [a.cx + nodeW * 0.5 + 24, a.cy - 6],
        [a.cx + nodeW * 0.5 + 24, a.cy - nodeH - 12],
        [a.cx, a.cy - nodeH - 12],
        [a.cx, a.cy - nodeH * 0.5],
      ], { color: PAL.fault, width: 1.8, dashed: true, head: 6 });
      drawTag(ctx, a.cx + 28, a.cy - nodeH - 19, "!paradox", PAL.fault, PAL.bed, PAL.fault, "center", 13);
    } else {
      drawArrowLine(ctx, a.cx + nodeW * 0.5, a.cy - 6, b.cx - nodeW * 0.5, b.cy - 6, { color: PAL.fault, width: 1.7, dashed: true, head: 6 });
      drawArrowLine(ctx, b.cx - nodeW * 0.5, b.cy + 6, a.cx + nodeW * 0.5, a.cy + 6, { color: PAL.fault, width: 1.7, dashed: true, head: 6 });
      drawTag(ctx, (a.cx + b.cx) * 0.5, a.cy - 22, "!q(X)", PAL.fault, PAL.bed, PAL.fault, "center", 13);
      drawTag(ctx, (a.cx + b.cx) * 0.5, a.cy + 12, "!p(X)", PAL.fault, PAL.bed, PAL.fault, "center", 13);
    }
    drawTag(ctx, gx + gw * 0.5, gy + gh - 18, "UNSTRATIFIABLE NEG CYCLE · REFUSED", PAL.fault, hexAlpha(PAL.fault, 0.14), PAL.fault, "center", 15);
  }

  // Draw the 6 clickable square nodes
  const rbacNodeLabels = ["alice", "admin", "editor", "grant", "db", "!deny"];
  const cycNodeLabels = ["node", "p(X)", "edb", "q(X)", "err", "iso"];
  let hoveredDlNode = null;

  for (const p of pts) {
    const isFoc = s.focus === p.i;
    const isHov = ptr && inRect(ptr, p);
    if (isHov) hoveredDlNode = p;

    const st = s.nodeStates[p.i] ?? 0;
    const baseCol = s.preset === 2
      ? ((p.i === 1 || p.i === 3) ? PAL.fault : PAL.muted)
      : s.preset === 1
        ? (p.i === 5 ? PAL.fault : p.i === 4 ? (s.toggle ? PAL.fault : PAL.ok) : PAL.info)
        : (st === 2 ? PAL.ok : st === 1 ? PAL.info : PAL.fault);
    const borderCol = isFoc ? PAL.signal : (isHov ? PAL.focus : baseCol);
    const label = s.preset === 0 ? p.name : s.preset === 1 ? rbacNodeLabels[p.i] : cycNodeLabels[p.i];
    const sub = s.preset === 0
      ? (st === 2 ? "ROOT" : st === 1 ? "REACH" : "!REACH")
      : s.preset === 1
        ? (p.i === 5 ? "S2" : p.i >= 3 ? "S1" : "S0")
        : ((p.i === 1 || p.i === 3) ? "NEG" : "EDB");

    ctx.fillStyle = isFoc ? hexAlpha(PAL.signal, 0.16) : PAL.face;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = isFoc ? 1.8 : 1;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    ctx.fillStyle = borderCol;
    ctx.fillRect(p.x, p.y, p.w, 2);

    ctx.fillStyle = PAL.ink;
    ctx.font = `700 ${narrow ? 9 : 10}px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, label, p.w - 6), p.cx, p.y + p.h * 0.38);

    ctx.fillStyle = isFoc ? PAL.signal : baseCol;
    ctx.font = `600 7.4px ${FONT_MONO}`;
    ctx.fillText(sub, p.cx, p.y + p.h * 0.76);
  }
  ctx.restore();

  // ---- 2. Right Top 52%: Stratification & Semi-Naive Delta Matrix / RBAC Access Matrix ----
  const matPlate = drawPlate(
    ctx,
    matBox.x,
    matBox.y,
    matBox.w,
    matBox.h,
    s.preset === 1 ? "RBAC ACCESS MATRIX (S1/S2)" : "STRATIFICATION & SEMI-NAIVE Δ MATRIX",
    s.preset === 1 ? (s.toggle ? "DENY ON" : "DENY OFF") : `S0 → S1 → S2`,
    s.preset === 1 ? (s.toggle ? PAL.fault : PAL.ok) : PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(matPlate.innerX, matPlate.innerY, matPlate.innerW, matPlate.innerH);
  ctx.clip();

  if (s.preset === 1) {
    const users = ["alice", "bob", "carol"];
    const perms = ["READ", "WRITE", "DB"];
    const mx = matPlate.innerX + 8;
    const my = matPlate.innerY + 6;
    const mw = matPlate.innerW - 16;
    const mh = matPlate.innerH - 12;
    const lblW = Math.min(64, mw * 0.28);
    const cw = (mw - lblW) / 3;
    const hdrH = 16;
    const ch = Math.max(18, (mh - hdrH - 4) / 3);

    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    perms.forEach((pm, j) => {
      ctx.fillStyle = PAL.info;
      ctx.fillText(pm, mx + lblW + (j + 0.5) * cw, my + hdrH * 0.5);
    });
    users.forEach((us, i) => {
      const ry = my + hdrH + i * ch;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "left";
      ctx.fillText(us, mx, ry + ch * 0.5);
      for (let j = 0; j < 3; j++) {
        const v = s.rbac[i * 4 + j] || 0;
        const cx = Math.round(mx + lblW + j * cw) + 2;
        const cy = Math.round(ry) + 2;
        const bw = Math.max(12, Math.floor(cw) - 4);
        const bh = Math.max(12, Math.floor(ch) - 4);
        const col = v === 2 ? PAL.ok : v === 3 ? PAL.fault : PAL.muted;
        ctx.fillStyle = v === 2 ? hexAlpha(PAL.ok, 0.14) : v === 3 ? hexAlpha(PAL.fault, 0.18) : PAL.face;
        ctx.fillRect(cx, cy, bw, bh);
        ctx.strokeStyle = v ? col : PAL.rule;
        ctx.strokeRect(cx + 0.5, cy + 0.5, bw - 1, bh - 1);
        ctx.fillStyle = col;
        ctx.textAlign = "center";
        ctx.fillText(v === 2 ? "ALLOW" : v === 3 ? "DENY" : "—", cx + bw * 0.5, cy + bh * 0.52);
      }
    });
  } else {
    const relNames = s.preset === 0
      ? ["node", "root", "edge", "reachable", "!unreachable", "covered"]
      : (s.toggle ? ["node", "paradox"] : ["node", "p", "q"]);
    const rc = Math.min(relNames.length, Math.max(1, s.relCnt));
    const padI = 6;
    const headerH = 16;
    const rx = matPlate.innerX + padI;
    const ry = matPlate.innerY + 4;
    const rw = matPlate.innerW - padI * 2;

    // Stratum pipeline ribbon
    const pipeW = Math.floor((rw - 8) / 3);
    const stages = [
      { t: "S0 EDB", c: PAL.muted },
      { t: "S1 IDB", c: PAL.info },
      { t: "S2 !NEG", c: s.ok ? PAL.warn : PAL.fault },
    ];
    stages.forEach((st, idx) => {
      const sx = rx + idx * (pipeW + 4);
      ctx.fillStyle = hexAlpha(st.c, 0.1);
      ctx.fillRect(sx, ry, pipeW, headerH);
      ctx.strokeStyle = hexAlpha(st.c, 0.5);
      ctx.strokeRect(sx + 0.5, ry + 0.5, pipeW - 1, headerH - 1);
      ctx.fillStyle = st.c;
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(st.t, sx + pipeW * 0.5, ry + headerH * 0.52);
    });

    const listY = ry + headerH + 6;
    const listH = Math.max(24, matPlate.innerH - headerH - 14);
    const rowH = clamp(Math.floor(listH / Math.max(1, rc)), 14, 24);
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    for (let i = 0; i < rc; i++) {
      const st = s.relMeta[i * 4] ?? 0;
      const edbC = s.relMeta[i * 4 + 1] ?? 0;
      const idbC = s.relMeta[i * 4 + 2] ?? 0;
      const y0 = listY + i * rowH;
      if (y0 + rowH > matPlate.innerY + matPlate.innerH) break;
      if (i % 2 === 0) {
        ctx.fillStyle = hexAlpha(PAL.face, 0.7);
        ctx.fillRect(rx, y0, rw, rowH - 1);
      }
      const col = st === 99 ? PAL.fault : st === 0 ? PAL.muted : st === 1 ? PAL.info : PAL.ok;
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.fillText(st === 99 ? "[ERR]" : `[S${st}]`, rx + 4, y0 + rowH * 0.5);
      ctx.fillStyle = PAL.ink;
      ctx.fillText(fitText(ctx, relNames[i], rw - 110), rx + 40, y0 + rowH * 0.5);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "right";
      ctx.fillText(`E:${edbC} I:${idbC}`, rx + rw - 4, y0 + rowH * 0.5);
    }
  }
  ctx.restore();

  // ---- 3. Right Bottom 48%: Provenance Derivation Log & Fixpoint Convergence Stats ----
  const provPlate = drawPlate(
    ctx,
    provBox.x,
    provBox.y,
    provBox.w,
    provBox.h,
    "PROVENANCE DERIVATION LOG & STATS",
    s.ok ? "SEALED ✓" : "HALTED",
    s.ok ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(provPlate.innerX, provPlate.innerY, provPlate.innerW, provPlate.innerH);
  ctx.clip();

  const statsH = 34;
  const logH = Math.max(20, provPlate.innerH - statsH - 4);
  const steps = s.provSteps.slice(0, 5);
  const stepH = clamp(Math.floor((logH - 6) / Math.max(1, steps.length)), 13, 20);

  ctx.font = `500 8.5px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  steps.forEach((line, idx) => {
    const sy = provPlate.innerY + 4 + idx * stepH;
    if (sy + stepH > provPlate.innerY + logH) return;
    const isFocusLine = line.includes(`(${DL_NODES[s.focus]})`) || line.includes(`,${DL_NODES[s.focus]})`);
    if (isFocusLine) {
      ctx.fillStyle = hexAlpha(PAL.signal, 0.12);
      ctx.fillRect(provPlate.innerX + 4, sy, provPlate.innerW - 8, stepH - 1);
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(provPlate.innerX + 4, sy, 2, stepH - 1);
    }
    ctx.fillStyle = s.ok ? (isFocusLine ? PAL.signal : PAL.muted) : PAL.fault;
    ctx.textAlign = "left";
    ctx.fillText(`#${idx + 1}`, provPlate.innerX + 9, sy + stepH * 0.5);
    ctx.fillStyle = s.ok ? PAL.ink : PAL.fault;
    ctx.fillText(fitText(ctx, line, provPlate.innerW - 34), provPlate.innerX + 28, sy + stepH * 0.5);
  });

  // 4-cell Fixpoint Convergence Stats strip (ITERS / EDB / IDB / NEG)
  const statY = provPlate.innerY + provPlate.innerH - statsH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(provPlate.innerX, statY, provPlate.innerW, statsH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(provPlate.innerX, px(statY));
  ctx.lineTo(provPlate.innerX + provPlate.innerW, px(statY));
  ctx.stroke();

  const metrics = [
    ["ITERS", String(s.iters), PAL.ink],
    ["EDB", String(s.edbCnt), PAL.muted],
    ["IDB", String(s.idbCnt), s.ok ? PAL.info : PAL.fault],
    ["NEG", String(s.negCnt), s.negCnt > 0 ? PAL.fault : PAL.ok],
  ];
  const cellW = provPlate.innerW / 4;
  metrics.forEach(([k, v, col], idx) => {
    const cx = provPlate.innerX + idx * cellW;
    if (idx > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(px(cx), statY + 3);
      ctx.lineTo(px(cx), statY + statsH - 3);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = PAL.muted;
    ctx.font = `600 7.6px ${FONT_MONO}`;
    ctx.fillText(k, cx + cellW * 0.5, statY + 10);
    ctx.fillStyle = col;
    ctx.font = `700 10.5px ${FONT_MONO}`;
    ctx.fillText(v, cx + cellW * 0.5, statY + 24);
  });
  ctx.restore();

  if (hoveredDlNode && ptr) {
    drawTooltip(ctx, { x: 0, y: hh, w, h: h - hh }, ptr.x, ptr.y, [
      `NODE ${hoveredDlNode.name}`,
      "Click to inspect provenance chain",
    ]);
  }

  ctx.restore();
  return { graphRect, nodeHits };
}

// ============================================================================
// MODE 2: EXACT RATIONAL SMT SIMPLEX — 2D POLYTOPE, TABLEAU & FARKAS PROOF
// ============================================================================
function normalizeSmtState(state) {
  const s = state || {};
  const preset = clamp(Number(s.preset ?? s.smtPreset ?? 0) | 0, 0, 2);
  const rhs = Number(s.rhs ?? s.b1 ?? s.smtRhs ?? (preset === 1 ? 10 : preset === 2 ? 14 : 10));
  const rhs2 = Number(s.rhs2 ?? s.b2 ?? s.smtRhs2 ?? 14);
  const strict = Boolean(s.strict ?? s.smtStrict ?? false);
  const status = Number(s.status ?? s.smtStatus ?? (preset === 1 ? 2 : 1)) | 0;
  const verified = s.verified !== undefined ? Boolean(s.verified) : s.smtVerified !== undefined ? Boolean(s.smtVerified) : true;
  const pivots = Number(s.pivots ?? s.smtPivots ?? 2) | 0;

  const xNum = Number(s.xNum ?? (preset === 0 ? 4 : 0));
  const xDen = Number(s.xDen ?? 1);
  const yNum = Number(s.yNum ?? (preset === 0 ? 6 : 0));
  const yDen = Number(s.yDen ?? 1);
  const objNum = Number(s.objNum ?? (preset === 0 ? 24 : preset === 1 ? -2 : 12));
  const objDen = Number(s.objDen ?? (preset === 1 ? 1 : 1));
  const fk0Num = Number(s.fk0Num ?? 1);
  const fk0Den = Number(s.fk0Den ?? 3);
  const fk1Num = Number(s.fk1Num ?? 1);
  const fk1Den = Number(s.fk1Den ?? 3);

  let path = [];
  if (Array.isArray(s.path) && s.path.length && typeof s.path[0] === "object") {
    path = s.path.map((p) => ({
      xn: p.xn ?? p.xNum ?? p.x ?? 0,
      xd: p.xd ?? p.xDen ?? 1,
      yn: p.yn ?? p.yNum ?? p.y ?? 0,
      yd: p.yd ?? p.yDen ?? 1,
    }));
  } else if (s.path && s.path.length >= 4) {
    const plen = clamp(Number(s.pathLen ?? Math.floor(s.path.length / 4)) | 0, 0, 16);
    for (let i = 0; i < plen; i++) {
      path.push({
        xn: s.path[i * 4],
        xd: Math.max(1, s.path[i * 4 + 1] || 1),
        yn: s.path[i * 4 + 2],
        yd: Math.max(1, s.path[i * 4 + 3] || 1),
      });
    }
  } else if (preset === 0 && status === 1) {
    path = [
      { xn: 0, xd: 1, yn: 0, yd: 1 },
      { xn: 7, xd: 1, yn: 0, yd: 1 },
      { xn: xNum, xd: Math.max(1, xDen), yn: yNum, yd: Math.max(1, yDen) },
    ];
  }

  let diff;
  if (s.diff && s.diff.length >= 4) {
    diff = Array.from(s.diff).slice(0, 4);
  } else {
    diff = [0, 5, 7, 11];
  }

  let tabN = s.tabN;
  let tabD = s.tabD;
  let basis = s.basis;
  if (!tabN || !tabD || tabN.length < 32) {
    tabN = new Int32Array(32);
    tabD = new Int32Array(32).fill(1);
    // Row 0: y, Row 1: x, Row 2: s3, Row 3: z*
    const rows = [
      [0, 1, 2, -1, 0, yNum, 0, 0],
      [1, 0, -1, 1, 0, xNum, 0, 0],
      [0, 0, -5, 2, 1, 2, 0, 0],
      [0, 0, 1, 1, 0, objNum, 0, 0],
    ];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) tabN[r * 8 + c] = rows[r][c];
    }
    basis = [1, 0, 4];
  }

  return {
    preset, rhs, rhs2, strict, status, verified, pivots,
    xNum, xDen, yNum, yDen, objNum, objDen, fk0Num, fk0Den, fk1Num, fk1Den,
    path, diff, tabN, tabD, basis: basis || [1, 0, 4],
    draggingRhs: Boolean(s.draggingRhs),
  };
}

export function drawSmtStage(ctx, w, h, state = {}) {
  const s = normalizeSmtState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const pad = narrow ? 6 : 8;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const satOpt = s.status === 1;
  const statusText = satOpt
    ? `OPT z* = ${fmtRat(s.objNum, s.objDen)}`
    : (s.status === 2 ? "FARKAS UNSAT" : "NEG-CYCLE UNSAT");

  const hh = drawHeaderBar(
    ctx,
    w,
    "03 · EXACT RATIONAL SMT SIMPLEX — POLYTOPE & FARKAS",
    "03 SMT SIMPLEX",
    [
      { text: SMT_NAMES[s.preset], color: PAL.info, border: PAL.rule },
      { text: `b1=${s.rhs} b2=${s.rhs2}`, color: PAL.secondary, border: PAL.rule },
      {
        text: statusText,
        color: satOpt ? PAL.ok : PAL.fault,
        bg: hexAlpha(satOpt ? PAL.ok : PAL.fault, 0.1),
        border: hexAlpha(satOpt ? PAL.ok : PAL.fault, 0.55),
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyH = Math.max(120, h - bodyY - pad);
  const bodyW = Math.max(120, w - pad * 2);

  let polyBox;
  let tabBox;
  let certBox;
  if (narrow) {
    const pH = Math.round(bodyH * 0.48) - 4;
    const tH = Math.round(bodyH * 0.28) - 3;
    const cH = Math.max(58, bodyH - pH - tH - 12);
    polyBox = { x: pad, y: bodyY, w: bodyW, h: pH };
    tabBox = { x: pad, y: bodyY + pH + 6, w: bodyW, h: tH };
    certBox = { x: pad, y: bodyY + pH + tH + 12, w: bodyW, h: cH };
  } else {
    const lW = Math.round(bodyW * 0.60) - Math.round(pad * 0.5);
    const rW = bodyW - lW - pad;
    const tH = Math.round(bodyH * 0.54) - Math.round(pad * 0.5);
    polyBox = { x: pad, y: bodyY, w: lW, h: bodyH };
    tabBox = { x: pad + lW + pad, y: bodyY, w: rW, h: tH };
    certBox = { x: pad + lW + pad, y: bodyY + tH + pad, w: rW, h: bodyH - tH - pad };
  }

  // ---- 1. Left 60%: Interactive Rational 2D LP Polytope & Simplex Pivot Walk ----
  const polyPlate = drawPlate(
    ctx,
    polyBox.x,
    polyBox.y,
    polyBox.w,
    polyBox.h,
    s.preset < 2
      ? (narrow ? "2D LP POLYTOPE & PIVOTS" : "RATIONAL 2D LP POLYTOPE & SIMPLEX PIVOT WALK")
      : "QF_IDL DIFFERENCE-CONSTRAINT GRAPH & SCHEDULE",
    s.strict ? "STRICT < δ" : "NON-STRICT ≤",
    s.strict ? PAL.warn : PAL.muted,
  );
  const polyRect = { x: polyPlate.x, y: polyPlate.y, w: polyPlate.w, h: polyPlate.h };
  let rhsHandle = { x: polyPlate.x + polyPlate.w * 0.5, y: polyPlate.y + polyPlate.h * 0.5, r: 10 };

  const axL = narrow ? 26 : 32;
  const axB = narrow ? 20 : 24;
  const gx = polyPlate.innerX + axL;
  const gy = polyPlate.innerY + 10;
  const gw = Math.max(60, polyPlate.innerW - axL - 12);
  const gh = Math.max(50, polyPlate.innerH - axB - 14);

  ctx.save();
  ctx.beginPath();
  ctx.rect(polyPlate.innerX, polyPlate.innerY, polyPlate.innerW, polyPlate.innerH);
  ctx.clip();

  drawGrid(ctx, { x: gx, y: gy, w: gw, h: gh }, 7, 7);

  if (s.preset < 2) {
    const maxV = 14;
    const mx = (x) => gx + (x / maxV) * gw;
    const my = (y) => gy + gh - (y / maxV) * gh;

    // Crisp coordinate axes
    ctx.strokeStyle = PAL.edge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(gx), gy);
    ctx.lineTo(px(gx), pyOr(gy + gh));
    ctx.lineTo(gx + gw, pyOr(gy + gh));
    ctx.stroke();

    ctx.fillStyle = PAL.muted;
    ctx.font = `500 8px ${FONT_MONO}`;
    for (let t = 0; t <= maxV; t += narrow ? 4 : 2) {
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(String(t), mx(t), gy + gh + 4);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(String(t), gx - 5, my(t));
    }

    const drawConstraintLine = (a, b, rVal, col, label, dashed = false, labelT = 0.35) => {
      const pts = [];
      if (b !== 0) {
        const y0 = rVal / b;
        if (y0 >= 0 && y0 <= maxV) pts.push([0, y0]);
        const y1 = (rVal - a * maxV) / b;
        if (y1 >= 0 && y1 <= maxV) pts.push([maxV, y1]);
      }
      if (a !== 0) {
        const x0 = rVal / a;
        if (x0 >= 0 && x0 <= maxV) pts.push([x0, 0]);
        const x1 = (rVal - b * maxV) / a;
        if (x1 >= 0 && x1 <= maxV) pts.push([x1, maxV]);
      }
      if (pts.length < 2) return null;
      const p0 = pts[0];
      const p1 = pts[pts.length - 1];
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      if (dashed) ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(mx(p0[0]), my(p0[1]));
      ctx.lineTo(mx(p1[0]), my(p1[1]));
      ctx.stroke();
      ctx.setLineDash([]);
      if (label && !narrow) {
        const lx = mx(p0[0] + (p1[0] - p0[0]) * labelT);
        const ly = my(p0[1] + (p1[1] - p0[1]) * labelT);
        drawTag(ctx, clamp(lx, gx + 36, gx + gw - 36), clamp(ly - 8, gy + 2, gy + gh - 18), label, col, PAL.bed, hexAlpha(col, 0.55), "center", 14);
      }
      ctx.restore();
      return { p0, p1 };
    };

    if (s.preset === 0) {
      const eps = s.strict ? 0.25 : 0;
      const r1 = s.rhs - eps;
      const cands = [[0, 0], [Math.min(r1, s.rhs2 / 2), 0], [0, Math.min(r1, 6)]];
      const inter = (a1, b1, c1, a2, b2, c2) => {
        const d = a1 * b2 - a2 * b1;
        if (d) cands.push([(c1 * b2 - c2 * b1) / d, (a1 * c2 - a2 * c1) / d]);
      };
      inter(1, 1, r1, 2, 1, s.rhs2);
      inter(1, 1, r1, 1, 3, 18);
      inter(2, 1, s.rhs2, 1, 3, 18);
      const poly = cands.filter(([x, y]) =>
        x >= -1e-6 && y >= -1e-6 &&
        x + y <= r1 + 1e-6 &&
        2 * x + y <= s.rhs2 + 1e-6 &&
        x + 3 * y <= 18 + 1e-6,
      );
      if (poly.length >= 3) {
        const cx0 = poly.reduce((acc, p) => acc + p[0], 0) / poly.length;
        const cy0 = poly.reduce((acc, p) => acc + p[1], 0) / poly.length;
        poly.sort((a, b) => Math.atan2(a[1] - cy0, a[0] - cx0) - Math.atan2(b[1] - cy0, b[0] - cx0));
        ctx.fillStyle = hexAlpha(PAL.info, 0.11);
        ctx.beginPath();
        poly.forEach(([x, y], i) => (i ? ctx.lineTo(mx(x), my(y)) : ctx.moveTo(mx(x), my(y))));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexAlpha(PAL.info, 0.55);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      drawConstraintLine(1, 1, r1, PAL.signal, `x+y${s.strict ? "<" : "≤"}${s.rhs}`, s.strict, 0.25);
      drawConstraintLine(2, 1, s.rhs2, PAL.info, `2x+y≤${s.rhs2}`, false, 0.65);
      drawConstraintLine(1, 3, 18, PAL.secondary, "x+3y≤18", false, 0.72);

      // Draggable b1 handle on x + y = r1
      const hxVal = clamp(r1 * 0.5, 0.8, maxV - 0.8);
      const hyVal = clamp(r1 - hxVal, 0.8, maxV - 0.8);
      rhsHandle = { x: mx(hxVal), y: my(hyVal), r: 10 };
    } else {
      // Preset 1: Farkas UNSAT — hatch infeasible gap + Farkas dual normal vectors
      const cap = clamp(s.rhs / 2, 0, maxV);
      if (s.status === 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(mx(0), my(clamp(s.rhs / 2, 0, maxV)));
        ctx.lineTo(mx(clamp(s.rhs / 2, 0, maxV)), my(0));
        ctx.lineTo(mx(12), my(0));
        ctx.lineTo(mx(0), my(12));
        ctx.closePath();
        ctx.fillStyle = hexAlpha(PAL.fault, 0.08);
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = hexAlpha(PAL.fault, 0.24);
        ctx.lineWidth = 1;
        for (let d = -gh; d < gw + gh; d += 9) {
          ctx.beginPath();
          ctx.moveTo(gx + d, gy);
          ctx.lineTo(gx + d - gh, gy + gh);
          ctx.stroke();
        }
        ctx.restore();

        // Farkas separating certificate normal arrows
        drawArrowLine(ctx, mx(cap * 0.55), my(cap * 0.55), mx(cap * 0.55 + 1.8), my(cap * 0.55 + 1.8), {
          color: PAL.fault, width: 1.6, head: 6,
        });
        drawArrowLine(ctx, mx(6), my(6), mx(4.4), my(4.4), {
          color: PAL.fault, width: 1.6, head: 6,
        });
        drawTag(ctx, gx + gw * 0.5, gy + 6, "INFEASIBLE GAP · FARKAS λ CERTIFIED", PAL.fault, PAL.bed, PAL.fault, "center", 15);
      }

      drawConstraintLine(1, 2, s.rhs, PAL.signal, `x+2y≤${s.rhs}`, s.strict, 0.25);
      drawConstraintLine(2, 1, s.rhs, PAL.warn, `2x+y≤${s.rhs}`, false, 0.72);
      drawConstraintLine(1, 1, 12, PAL.fault, "x+y≥12", false, 0.45);

      const hxVal = clamp(s.rhs / 3, 1, maxV - 1);
      const hyVal = clamp((s.rhs - hxVal) / 2, 1, maxV - 1);
      rhsHandle = { x: mx(hxVal), y: my(hyVal), r: 10 };
    }

    // Simplex pivot walk (#ff713d) stepping vertex-to-vertex
    if (s.path.length > 0) {
      const ptsPx = s.path.map((p) => [mx(p.xn / p.xd), my(p.yn / p.yd), p]);
      for (let i = 0; i < ptsPx.length - 1; i++) {
        drawArrowLine(ctx, ptsPx[i][0], ptsPx[i][1], ptsPx[i + 1][0], ptsPx[i + 1][1], {
          color: PAL.signal, width: 2, head: 6,
        });
      }
      ptsPx.forEach(([vx, vy, p], idx) => {
        const isOpt = idx === ptsPx.length - 1;
        const sz = isOpt ? 8 : 6;
        ctx.fillStyle = isOpt ? PAL.ok : PAL.signal;
        ctx.fillRect(Math.round(vx - sz * 0.5), Math.round(vy - sz * 0.5), sz, sz);
        ctx.strokeStyle = PAL.bed;
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(vx - sz * 0.5) + 0.5, Math.round(vy - sz * 0.5) + 0.5, sz - 1, sz - 1);
        if (isOpt) {
          const lbl = `v*=(${fmtRat(p.xn, p.xd)},${fmtRat(p.yn, p.yd)})`;
          drawTag(ctx, clamp(vx + 8, gx + 4, gx + gw - 96), clamp(vy - 18, gy + 4, gy + gh - 18), lbl, PAL.ok, PAL.bed, PAL.ok, "left", 15);
        }
      });
    }

    // Machined square orange draggable b1 handle
    const handleHot = s.draggingRhs || (ptr && Math.hypot(ptr.x - rhsHandle.x, ptr.y - rhsHandle.y) <= rhsHandle.r + 4);
    const hx = Math.round(rhsHandle.x);
    const hy = Math.round(rhsHandle.y);
    ctx.fillStyle = handleHot ? PAL.focus : PAL.signal;
    ctx.fillRect(hx - 5, hy - 5, 10, 10);
    ctx.strokeStyle = PAL.bed;
    ctx.lineWidth = 1;
    ctx.strokeRect(hx - 4.5, hy - 4.5, 9, 9);
    const b1Right = hx < gx + 64;
    drawTag(ctx, b1Right ? hx + 8 : hx - 8, hy - 14, `b1=${s.rhs}`, PAL.signal, PAL.bed, PAL.signal, b1Right ? "left" : "right", 13);
  } else {
    // Preset 2: QF_IDL Difference-Constraint Graph & Task Schedule
    const dEff = s.strict ? s.rhs - 1 : s.rhs;
    const maxT = 18;
    const tx = (t) => gx + 50 + (clamp(t, 0, maxT) / maxT) * (gw - 58);

    const dLineX = tx(dEff);
    ctx.save();
    ctx.strokeStyle = satOpt ? PAL.signal : PAL.fault;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(px(dLineX), gy + 4);
    ctx.lineTo(px(dLineX), gy + gh - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    rhsHandle = { x: dLineX, y: gy + 14, r: 10 };
    ctx.fillStyle = s.draggingRhs ? PAL.focus : PAL.signal;
    ctx.fillRect(Math.round(dLineX) - 5, Math.round(gy + 9), 10, 10);
    ctx.strokeStyle = PAL.bed;
    ctx.strokeRect(Math.round(dLineX) - 4.5, Math.round(gy + 9.5), 9, 9);
    drawTag(ctx, clamp(dLineX, gx + 34, gx + gw - 34), gy + 22, `D=${dEff}`, satOpt ? PAL.signal : PAL.fault, PAL.bed, satOpt ? PAL.signal : PAL.fault, "center", 13);

    const tasks = [
      { name: "T0 Init", dur: 5, start: satOpt ? s.diff[0] : 0 },
      { name: "T1 Parse", dur: 2, start: satOpt ? s.diff[1] : 5 },
      { name: "T2 Verif", dur: 4, start: satOpt ? s.diff[2] : 7 },
      { name: "T3 Seal", dur: 1, start: satOpt ? s.diff[3] : 11 },
    ];
    const rowSpan = Math.max(20, (gh - 42) / 4);
    tasks.forEach((t, i) => {
      const y0 = gy + 38 + i * rowSpan;
      const bh = Math.min(20, rowSpan - 6);
      ctx.fillStyle = PAL.secondary;
      ctx.font = `600 8.5px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(t.name, gx + 2, y0 + bh * 0.5);

      const x0 = tx(t.start);
      const bw = Math.max(18, (t.dur / maxT) * (gw - 58));
      const col = satOpt ? (i === 3 ? PAL.ok : PAL.info) : PAL.fault;
      ctx.fillStyle = hexAlpha(col, 0.22);
      ctx.fillRect(Math.round(x0), Math.round(y0), Math.round(bw), bh);
      ctx.strokeStyle = col;
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(bw) - 1, bh - 1);
      ctx.fillStyle = PAL.ink;
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillText(`t=${t.start}`, Math.round(x0) + 4, y0 + bh * 0.52);

      if (i < tasks.length - 1) {
        const nx0 = tx(tasks[i + 1].start);
        drawArrowLine(ctx, x0 + bw, y0 + bh * 0.5, nx0, y0 + rowSpan + bh * 0.5, {
          color: satOpt ? PAL.muted : PAL.fault, width: 1.1, dashed: !satOpt, head: 5,
        });
      }
    });
  }
  ctx.restore();

  // ---- 2. Right Top 54%: Exact Rational Simplex Tableau ----
  const tabPlate = drawPlate(
    ctx,
    tabBox.x,
    tabBox.y,
    tabBox.w,
    tabBox.h,
    s.preset === 0 ? "EXACT RATIONAL SIMPLEX TABLEAU" : (s.preset === 1 ? "FARKAS DUAL SYSTEM" : "DIFFERENCE CONSTRAINTS"),
    `PIVOTS: ${s.pivots}`,
    PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(tabPlate.innerX, tabPlate.innerY, tabPlate.innerW, tabPlate.innerH);
  ctx.clip();

  const vNames = ["x", "y", "s1", "s2", "s3", "RHS"];
  const tPad = 6;
  const tx0 = tabPlate.innerX + tPad;
  const ty0 = tabPlate.innerY + 4;
  const tw = tabPlate.innerW - tPad * 2;
  const basW = 30;
  const colW = (tw - basW) / 6;
  const hdrH = 16;
  const rowH = clamp(Math.floor((tabPlate.innerH - hdrH - 10) / 4), 15, 26);
  const basisSet = new Set(Array.from(s.basis || []).slice(0, 3));

  ctx.fillStyle = PAL.face;
  ctx.fillRect(tx0, ty0, tw, hdrH);
  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.info;
  ctx.textAlign = "left";
  ctx.fillText("BAS", tx0 + 3, ty0 + hdrH * 0.5);
  for (let c = 0; c < 6; c++) {
    const isBasCol = basisSet.has(c);
    if (isBasCol) {
      ctx.fillStyle = hexAlpha(PAL.info, 0.12);
      ctx.fillRect(tx0 + basW + c * colW, ty0, colW, hdrH + rowH * 4);
    }
    ctx.fillStyle = c === 5 ? PAL.warn : (isBasCol ? PAL.info : PAL.secondary);
    ctx.textAlign = "right";
    ctx.fillText(vNames[c], tx0 + basW + (c + 1) * colW - 3, ty0 + hdrH * 0.5);
  }

  for (let r = 0; r < 4; r++) {
    const ry = ty0 + hdrH + r * rowH;
    const isObj = r === 3;
    ctx.fillStyle = isObj ? hexAlpha(satOpt ? PAL.ok : PAL.fault, 0.1) : (r % 2 === 0 ? hexAlpha(PAL.face, 0.55) : PAL.stage);
    ctx.fillRect(tx0, ry, tw, rowH - 1);
    ctx.strokeStyle = hexAlpha(PAL.rule, 0.6);
    ctx.beginPath();
    ctx.moveTo(tx0, px(ry));
    ctx.lineTo(tx0 + tw, px(ry));
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = isObj ? (satOpt ? PAL.ok : PAL.fault) : PAL.warn;
    ctx.font = `700 8.4px ${FONT_MONO}`;
    const bIdx = s.basis[r] ?? r;
    ctx.fillText(isObj ? "z*" : (vNames[bIdx] || `v${bIdx}`), tx0 + 3, ry + rowH * 0.52);

    ctx.font = `500 8.4px ${FONT_MONO}`;
    for (let c = 0; c < 6; c++) {
      const n = s.tabN[r * 8 + c] ?? 0;
      const d = s.tabD[r * 8 + c] ?? 1;
      ctx.textAlign = "right";
      ctx.fillStyle = c === 5 ? (isObj ? (satOpt ? PAL.ok : PAL.fault) : PAL.ink) : (n === 0 ? PAL.muted : PAL.secondary);
      ctx.fillText(fitText(ctx, fmtRat(n, d), colW - 4), tx0 + basW + (c + 1) * colW - 3, ry + rowH * 0.52);
    }
  }
  ctx.restore();

  // ---- 3. Right Bottom 46%: Rational Witness / Farkas Certificate Proof Plate ----
  const certPlate = drawPlate(
    ctx,
    certBox.x,
    certBox.y,
    certBox.w,
    certBox.h,
    "RATIONAL WITNESS & FARKAS PROOF",
    s.verified ? "VERIFIED ✓" : "UNVERIFIED",
    s.verified ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(certPlate.innerX, certPlate.innerY, certPlate.innerW, certPlate.innerH);
  ctx.clip();

  const fkStr = s.status === 2
    ? `λ0=${fmtRat(s.fk0Num, s.fk0Den)}, λ1=${fmtRat(s.fk1Num, s.fk1Den)}, λ2=1`
    : "N/A (SAT)";
  const certRows = [
    ["X*", fmtRat(s.xNum, s.xDen), PAL.info],
    ["Y*", fmtRat(s.yNum, s.yDen), PAL.info],
    ["OBJ", fmtRat(s.objNum, s.objDen), satOpt ? PAL.ok : PAL.fault],
    ["FARKAS λ0, λ1", fkStr, s.status === 2 ? PAL.fault : PAL.warn],
    ["VERIFIED", s.verified ? "EXACT PASS · 0 FP DRIFT" : "FAIL", s.verified ? PAL.ok : PAL.fault],
  ];
  const crH = Math.max(14, (certPlate.innerH - 8) / certRows.length);
  ctx.font = `500 ${narrow ? 8.2 : 8.8}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  certRows.forEach(([k, v, col], idx) => {
    const ry = certPlate.innerY + 4 + idx * crH;
    if (idx > 0) {
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
      ctx.beginPath();
      ctx.moveTo(certPlate.innerX + 6, px(ry));
      ctx.lineTo(certPlate.innerX + certPlate.innerW - 6, px(ry));
      ctx.stroke();
    }
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(k, certPlate.innerX + 8, ry + crH * 0.52);
    ctx.fillStyle = col;
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, v, certPlate.innerW - 96), certPlate.innerX + certPlate.innerW - 8, ry + crH * 0.52);
  });
  ctx.restore();

  ctx.restore();
  return { polyRect, rhsHandle };
}

function pyOr(v) {
  return Math.round(v) + 0.5;
}

// ============================================================================
// MODE 3: WASM 1.0 VM & VALIDATOR — DISASSEMBLY TRACE, STACK & LINEAR MEMORY
// ============================================================================
function normalizeWvmState(state) {
  const s = state || {};
  const preset = clamp(Number(s.preset ?? s.wvmPreset ?? 0) | 0, 0, 4);
  const arg0 = Number(s.arg0 ?? s.wvmArg0 ?? (preset === 0 ? 10 : preset === 1 ? 48 : 8)) | 0;
  const arg1 = Number(s.arg1 ?? s.wvmArg1 ?? 18) | 0;
  const fuelBudget = Math.max(1, Number(s.fuelBudget ?? s.wvmFuelBudget ?? (preset === 4 ? 24 : 256)) | 0);
  const fuelUsed = Number(s.fuelUsed ?? s.wvmFuelUsed ?? (preset === 4 ? fuelBudget : preset === 3 ? 0 : 84)) | 0;
  const fuelLeft = Math.max(0, Number(s.fuelLeft ?? s.wvmFuelLeft ?? (fuelBudget - fuelUsed)) | 0);
  const decodeOk = s.decodeOk !== undefined ? Boolean(s.decodeOk) : true;
  const valOk = s.valOk !== undefined ? Boolean(s.valOk) : preset !== 3;
  const execStatus = Number(s.execStatus ?? s.wvmExecStatus ?? (preset === 3 ? 2 : preset === 4 ? 3 : 1)) | 0;
  const result = Number(s.result ?? s.wvmResult ?? (preset === 0 ? 55 : preset === 1 ? 6 : preset === 2 ? 36 : 0)) | 0;
  const faultOff = Number(s.faultOff ?? s.wvmFaultOff ?? (preset === 3 ? 0x1e : 0)) | 0;
  const execSteps = Number(s.execSteps ?? s.wvmExecSteps ?? fuelUsed) | 0;

  let steps = [];
  if (Array.isArray(s.steps)) {
    steps = s.steps.map((st, idx) => ({
      idx,
      pc: st.pc ?? st.off ?? idx * 2,
      op: st.op ?? 0x41,
      bef: st.bef ?? 0,
      aft: st.aft ?? 0,
      err: Boolean(st.err || ((st.aft ?? 0) & 0x80000000) !== 0),
    }));
  } else if (s.trace && s.trace.length >= 4) {
    const tlen = clamp(Number(s.traceLen ?? Math.floor(s.trace.length / 4)) | 0, 0, 24);
    for (let i = 0; i < tlen; i++) {
      const off = s.trace[i * 4];
      const op = s.trace[i * 4 + 1];
      const bef = s.trace[i * 4 + 2];
      const aft = s.trace[i * 4 + 3];
      steps.push({ idx: i, pc: off, op, bef, aft, err: (aft & 0x80000000) !== 0 });
    }
  } else {
    const defaultOps = preset === 3
      ? [
          [0x18, 0x41, 0x00000000, 0x00010001],
          [0x1a, 0x42, 0x00010001, 0x00020009],
          [0x1e, 0x6a, 0x00020009, 0x80020009],
        ]
      : preset === 2
        ? [
            [0x18, 0x41, 0x00000000, 0x00010001],
            [0x1a, 0x21, 0x00010001, 0x00000000],
            [0x1c, 0x03, 0x00000000, 0x00000000],
            [0x1e, 0x20, 0x00000000, 0x00010001],
            [0x20, 0x28, 0x00010001, 0x00010001],
            [0x23, 0x20, 0x00010001, 0x00020005],
            [0x25, 0x6a, 0x00020005, 0x00010001],
            [0x26, 0x21, 0x00010001, 0x00000000],
            [0x28, 0x0d, 0x00010001, 0x00000000],
            [0x2a, 0x0b, 0x00000000, 0x00010001],
          ]
        : [
            [0x18, 0x41, 0x00000000, 0x00010001],
            [0x1a, 0x21, 0x00010001, 0x00000000],
            [0x1c, 0x03, 0x00000000, 0x00000000],
            [0x1e, 0x20, 0x00000000, 0x00010001],
            [0x20, 0x20, 0x00010001, 0x00020005],
            [0x22, 0x6a, 0x00020005, 0x00010001],
            [0x23, 0x21, 0x00010001, 0x00000000],
            [0x25, 0x4e, 0x00020005, 0x00010001],
            [0x26, 0x0d, 0x00010001, 0x00000000],
            [0x28, 0x0b, 0x00000000, 0x00010001],
          ];
    steps = defaultOps.map(([pc, op, bef, aft], idx) => ({
      idx,
      pc,
      op,
      bef,
      aft,
      err: (aft & 0x80000000) !== 0 || (preset === 4 && idx === defaultOps.length - 1),
    }));
  }

  let selectedStep = s.selectedStep !== undefined ? Number(s.selectedStep) | 0 : -1;
  if (selectedStep < 0 || selectedStep >= steps.length) {
    const errIdx = steps.findIndex((st) => st.err);
    selectedStep = errIdx >= 0 ? errIdx : Math.max(0, steps.length - 1);
  }

  let bin;
  if (s.bin && s.bin.length) {
    bin = Array.from(s.bin).slice(0, clamp(Number(s.byteLen ?? s.bin.length) | 0, 8, 96));
  } else {
    bin = [
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x06, 0x01, 0x60, 0x01, 0x7f, 0x01, 0x7f,
      0x03, 0x02, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03,
      0x72, 0x75, 0x6e, 0x00, 0x00, 0x0a, 0x10, 0x01,
      0x0e, 0x01, 0x02, 0x7f, 0x41, 0x01, 0x21, 0x01,
      0x03, 0x40, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
    ];
  }

  const mem = s.mem && s.mem.length >= 8 ? Array.from(s.mem).slice(0, 8) : [1, 2, 3, 4, 5, 6, 7, 8];
  const locals = s.locals && s.locals.length >= 5 ? Array.from(s.locals).slice(0, 5) : [arg0, result, 1, arg1, 0];

  return {
    preset, arg0, arg1, fuelBudget, fuelUsed, fuelLeft,
    decodeOk, valOk, execStatus, result, faultOff, execSteps,
    steps, selectedStep, bin, mem, locals,
  };
}

export function drawWasmVmStage(ctx, w, h, state = {}) {
  const s = normalizeWvmState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const pad = narrow ? 6 : 8;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const okExec = s.execStatus === 1;
  const isTypeFault = s.execStatus === 2;
  const beaconText = okExec
    ? "TYPE SOUND · ZERO TRAP"
    : (isTypeFault ? `TYPE FAULT @0x${s.faultOff.toString(16)}` : `FUEL TRAP (${s.fuelUsed})`);
  const beaconCol = okExec ? PAL.ok : PAL.fault;

  const hh = drawHeaderBar(
    ctx,
    w,
    "04 · WASM 1.0 VM & TYPE VALIDATOR — BYTECODE & FUEL",
    "04 WASM VM",
    [
      { text: WVM_NAMES[s.preset], color: PAL.info, border: PAL.rule },
      { text: `RES=${s.result}`, color: PAL.secondary, border: PAL.rule },
      {
        text: beaconText,
        color: beaconCol,
        bg: hexAlpha(beaconCol, 0.1),
        border: hexAlpha(beaconCol, 0.55),
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyH = Math.max(120, h - bodyY - pad);
  const bodyW = Math.max(120, w - pad * 2);

  let traceBox;
  let stackBox;
  let memBox;
  if (narrow) {
    const tH = Math.round(bodyH * 0.46) - 4;
    const sH = Math.round(bodyH * 0.27) - 3;
    const mH = Math.max(58, bodyH - tH - sH - 12);
    traceBox = { x: pad, y: bodyY, w: bodyW, h: tH };
    stackBox = { x: pad, y: bodyY + tH + 6, w: bodyW, h: sH };
    memBox = { x: pad, y: bodyY + tH + sH + 12, w: bodyW, h: mH };
  } else {
    const lW = Math.round(bodyW * 0.58) - Math.round(pad * 0.5);
    const rW = bodyW - lW - pad;
    const sH = Math.round(bodyH * 0.48) - Math.round(pad * 0.5);
    traceBox = { x: pad, y: bodyY, w: lW, h: bodyH };
    stackBox = { x: pad + lW + pad, y: bodyY, w: rW, h: sH };
    memBox = { x: pad + lW + pad, y: bodyY + sH + pad, w: rW, h: bodyH - sH - pad };
  }

  // ---- 1. Left 58%: Interactive Bytecode Disassembly & Execution Trace ----
  const tracePlate = drawPlate(
    ctx,
    traceBox.x,
    traceBox.y,
    traceBox.w,
    traceBox.h,
    narrow ? "BYTECODE DISASSEMBLY TRACE" : "INTERACTIVE BYTECODE DISASSEMBLY & EXECUTION TRACE",
    `${s.steps.length} OPS · STEP #${s.selectedStep}`,
    PAL.signal,
  );
  const traceRect = { x: tracePlate.x, y: tracePlate.y, w: tracePlate.w, h: tracePlate.h };
  const stepHits = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(tracePlate.innerX, tracePlate.innerY, tracePlate.innerW, tracePlate.innerH);
  ctx.clip();

  const tPad = 6;
  const rx = tracePlate.innerX + tPad;
  const ry = tracePlate.innerY + 4;
  const rw = tracePlate.innerW - tPad * 2;
  const hdrH = 16;

  // Column header
  ctx.fillStyle = PAL.face;
  ctx.fillRect(rx, ry, rw, hdrH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, hdrH - 1);

  const colPC = rx + 6;
  const colHex = rx + 46;
  const colOp = rx + 82;
  const colCat = rx + rw - (narrow ? 44 : 112);
  const colStack = rx + rw - 6;

  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("PC", colPC, ry + hdrH * 0.5);
  ctx.fillText("HEX", colHex, ry + hdrH * 0.5);
  ctx.fillText("OPCODE", colOp, ry + hdrH * 0.5);
  ctx.fillText("CAT", colCat, ry + hdrH * 0.5);
  if (!narrow) {
    ctx.textAlign = "right";
    ctx.fillText("STACK", colStack, ry + hdrH * 0.5);
  }

  const listY = ry + hdrH + 4;
  const listH = Math.max(24, tracePlate.innerH - hdrH - 10);
  const rowH = clamp(Math.floor(listH / Math.max(1, Math.min(12, s.steps.length))), 17, 26);
  const maxRows = Math.max(1, Math.floor(listH / rowH));

  let activeIdx = s.selectedStep;
  for (let i = 0; i < Math.min(s.steps.length, maxRows); i++) {
    const st = s.steps[i];
    const rowY = listY + i * rowH;
    const hit = { idx: st.idx, pc: st.pc, x: rx, y: rowY, w: rw, h: rowH - 2 };
    stepHits.push(hit);
    if (ptr && inRect(ptr, hit)) activeIdx = st.idx;
  }

  for (let i = 0; i < stepHits.length; i++) {
    const hit = stepHits[i];
    const st = s.steps[i];
    const meta = OP_META[st.op] || { name: `op_0x${st.op.toString(16)}`, cat: "alu", col: PAL.muted };
    const isSel = st.idx === activeIdx;
    const isFaultRow = st.err || (s.execStatus === 3 && i === stepHits.length - 1);
    const frameCol = isFaultRow ? PAL.fault : (isSel ? PAL.signal : PAL.rule);

    ctx.fillStyle = isFaultRow
      ? hexAlpha(PAL.fault, 0.14)
      : isSel
        ? hexAlpha(PAL.signal, 0.14)
        : (i % 2 === 0 ? PAL.face : PAL.stage);
    ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
    ctx.strokeStyle = frameCol;
    ctx.lineWidth = isSel || isFaultRow ? 1.4 : 1;
    ctx.strokeRect(hit.x + 0.5, hit.y + 0.5, hit.w - 1, hit.h - 1);

    if (isSel || isFaultRow) {
      ctx.fillStyle = isFaultRow ? PAL.fault : PAL.signal;
      ctx.fillRect(hit.x, hit.y, 3, hit.h);
    }

    const midY = hit.y + hit.h * 0.52;
    ctx.textBaseline = "middle";
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillStyle = isSel ? PAL.signal : PAL.muted;
    ctx.fillText(`0x${st.pc.toString(16).padStart(2, "0")}`, colPC, midY);

    ctx.fillStyle = PAL.secondary;
    ctx.fillText(st.op.toString(16).padStart(2, "0").toUpperCase(), colHex, midY);

    ctx.fillStyle = isFaultRow ? PAL.fault : PAL.ink;
    ctx.font = `700 8.8px ${FONT_MONO}`;
    ctx.fillText(fitText(ctx, meta.name, Math.max(32, colCat - colOp - 6)), colOp, midY);

    // Category badge
    const catCol = isFaultRow ? PAL.fault : meta.col;
    drawTag(ctx, colCat, Math.round(hit.y + (hit.h - 13) * 0.5), meta.cat.toUpperCase(), catCol, PAL.bed, hexAlpha(catCol, 0.65), "left", 13);

    if (!narrow) {
      const bef = unpackStackTypes(st.bef);
      const aft = unpackStackTypes(st.aft);
      const deltaTxt = isFaultRow ? "FAULT" : `${bef.sp}→${aft.sp}`;
      ctx.fillStyle = isFaultRow ? PAL.fault : PAL.info;
      ctx.font = `600 8.4px ${FONT_MONO}`;
      ctx.textAlign = "right";
      ctx.fillText(deltaTxt, colStack, midY);
    }
  }
  ctx.restore();

  // ---- 2. Right Top 48%: Fuel Gauge + Live Operand Stack & Locals Inspector ----
  const activeStepObj = s.steps[clamp(activeIdx, 0, Math.max(0, s.steps.length - 1))] || { pc: 0, op: 0x41, bef: 0, aft: 0, err: false };
  const stackPlate = drawPlate(
    ctx,
    stackBox.x,
    stackBox.y,
    stackBox.w,
    stackBox.h,
    "FUEL GAUGE, STACK & LOCALS",
    `RESULT: ${s.result}`,
    okExec ? PAL.ok : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(stackPlate.innerX, stackPlate.innerY, stackPlate.innerW, stackPlate.innerH);
  ctx.clip();

  const sp = 7;
  const sx = stackPlate.innerX + sp;
  const sw = stackPlate.innerW - sp * 2;
  let cy = stackPlate.innerY + 6;

  // Fuel gauge bar
  const ratio = clamp(s.fuelUsed / s.fuelBudget, 0, 1);
  const fuelCol = s.execStatus === 3 ? PAL.fault : (ratio > 0.78 ? PAL.warn : PAL.ok);
  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText(`FUEL ${s.fuelUsed}/${s.fuelBudget}`, sx, cy + 5);
  ctx.fillStyle = fuelCol;
  ctx.textAlign = "right";
  ctx.fillText(`${Math.round(ratio * 100)}%`, sx + sw, cy + 5);
  cy += 13;

  const barH = 12;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(sx, cy, sw, barH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(sx + 0.5, cy + 0.5, sw - 1, barH - 1);
  const fillW = Math.max(s.fuelUsed > 0 ? 3 : 0, Math.round((sw - 2) * ratio));
  ctx.fillStyle = fuelCol;
  ctx.fillRect(sx + 1, cy + 1, fillW, barH - 2);
  cy += barH + 8;

  // Operand stack (BEFORE -> AFTER)
  const befStack = unpackStackTypes(activeStepObj.bef);
  const aftStack = unpackStackTypes(activeStepObj.aft);
  const stackH = Math.max(28, stackPlate.innerH - (cy - stackPlate.innerY) - 34);
  const halfW = Math.floor((sw - 18) * 0.5);

  const drawStackBox = (bx, label, stk, col) => {
    ctx.fillStyle = PAL.face;
    ctx.fillRect(bx, cy, halfW, stackH);
    ctx.strokeStyle = activeStepObj.err && label === "AFTER" ? PAL.fault : PAL.rule;
    ctx.strokeRect(bx + 0.5, cy + 0.5, halfW - 1, stackH - 1);
    ctx.fillStyle = col;
    ctx.font = `600 7.8px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(`${label} (${stk.sp})`, bx + halfW * 0.5, cy + 8);
    if (!stk.items.length) {
      ctx.fillStyle = PAL.muted;
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.fillText("[EMPTY]", bx + halfW * 0.5, cy + stackH * 0.62);
    } else {
      const sh = clamp(Math.floor((stackH - 18) / Math.max(1, stk.items.length)) - 2, 10, 16);
      stk.items.slice(0, 3).forEach((tp, idx) => {
        const iy = cy + stackH - 3 - (idx + 1) * (sh + 2);
        const tCol = tp === "i64" ? PAL.fault : col;
        ctx.fillStyle = hexAlpha(tCol, 0.16);
        ctx.fillRect(bx + 4, iy, halfW - 8, sh);
        ctx.strokeStyle = tCol;
        ctx.strokeRect(bx + 4.5, iy + 0.5, halfW - 9, sh - 1);
        ctx.fillStyle = PAL.ink;
        ctx.font = `600 8px ${FONT_MONO}`;
        ctx.fillText(`[${idx}] ${tp}`, bx + halfW * 0.5, iy + sh * 0.52);
      });
    }
  };
  drawStackBox(sx, "BEFORE", befStack, PAL.info);
  drawArrowLine(ctx, sx + halfW + 2, cy + stackH * 0.5, sx + halfW + 16, cy + stackH * 0.5, {
    color: activeStepObj.err ? PAL.fault : PAL.signal, width: 1.4, head: 5,
  });
  drawStackBox(sx + halfW + 18, activeStepObj.err ? "FAULT" : "AFTER", aftStack, activeStepObj.err ? PAL.fault : PAL.ok);

  // Locals strip at bottom of stackPlate
  const locY = stackPlate.innerY + stackPlate.innerH - 26;
  const locW = Math.floor((sw - 12) / 4);
  for (let i = 0; i < 4; i++) {
    const lx = sx + i * (locW + 4);
    ctx.fillStyle = PAL.face;
    ctx.fillRect(lx, locY, locW, 20);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(lx + 0.5, locY + 0.5, locW - 1, 19);
    ctx.fillStyle = PAL.info;
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(fitText(ctx, `L${i}:${s.locals[i]}`, locW - 4), lx + locW * 0.5, locY + 10.5);
  }
  ctx.restore();

  // ---- 3. Right Bottom 52%: Linear Memory & Section Map ----
  const memPlate = drawPlate(
    ctx,
    memBox.x,
    memBox.y,
    memBox.w,
    memBox.h,
    "LINEAR MEMORY & SECTION MAP",
    `${s.bin.length}B WIRE`,
    PAL.secondary,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(memPlate.innerX, memPlate.innerY, memPlate.innerW, memPlate.innerH);
  ctx.clip();

  const mx = memPlate.innerX + 7;
  const my = memPlate.innerY + 5;
  const mw = memPlate.innerW - 14;
  const badgeH = 22;
  const gridH = Math.max(24, memPlate.innerH - badgeH - 10);

  const isLoadActive = activeStepObj.op === 0x28 || s.preset === 2;
  const addrW = 34;
  const perRow = narrow ? 8 : Math.max(8, Math.min(12, Math.floor((mw - addrW) / 20)));
  const cellW = Math.floor((mw - addrW) / perRow);
  const rowStep = 15;
  const maxHexRows = Math.max(1, Math.floor(gridH / rowStep));

  ctx.font = `500 8.2px ${FONT_MONO}`;
  ctx.textBaseline = "middle";

  for (let r = 0; r < maxHexRows; r++) {
    const rowOff = r * perRow;
    if (rowOff >= s.bin.length) break;
    const ry = my + r * rowStep;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(rowOff.toString(16).padStart(4, "0"), mx, ry + rowStep * 0.5);

    for (let c = 0; c < perRow; c++) {
      const bi = rowOff + c;
      if (bi >= s.bin.length) break;
      const bx = mx + addrW + c * cellW;
      const isFaultByte = !okExec && bi === s.faultOff;
      const isPcByte = bi === activeStepObj.pc;
      const isMemHi = isLoadActive && bi >= 32 && bi < 40;
      if (isFaultByte || isPcByte || isMemHi) {
        ctx.fillStyle = isFaultByte
          ? hexAlpha(PAL.fault, 0.28)
          : isPcByte
            ? hexAlpha(PAL.signal, 0.28)
            : hexAlpha(PAL.info, 0.18);
        ctx.fillRect(bx - 1, ry + 1, cellW - 1, rowStep - 2);
      }
      ctx.fillStyle = isFaultByte
        ? PAL.fault
        : isPcByte
          ? PAL.signal
          : (bi < 8 ? PAL.ok : bi < 24 ? PAL.info : PAL.secondary);
      ctx.textAlign = "center";
      ctx.fillText(s.bin[bi].toString(16).padStart(2, "0"), bx + cellW * 0.5 - 1, ry + rowStep * 0.52);
    }
  }

  // Decode / Validate / Exec certificate badges at bottom
  const bY = memPlate.innerY + memPlate.innerH - badgeH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(memPlate.innerX, bY, memPlate.innerW, badgeH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(memPlate.innerX, px(bY));
  ctx.lineTo(memPlate.innerX + memPlate.innerW, px(bY));
  ctx.stroke();

  const certs = [
    { t: s.decodeOk ? "DECODE OK" : "DECODE ERR", col: s.decodeOk ? PAL.ok : PAL.fault },
    { t: s.valOk ? "VALID OK" : "TYPE FAULT", col: s.valOk ? PAL.ok : PAL.fault },
    { t: okExec ? "EXEC OK" : (isTypeFault ? "HALTED" : "FUEL TRAP"), col: okExec ? PAL.ok : PAL.fault },
  ];
  const cw = Math.floor((mw - 8) / 3);
  certs.forEach((c, idx) => {
    const cx = mx + idx * (cw + 4);
    ctx.fillStyle = hexAlpha(c.col, 0.12);
    ctx.fillRect(cx, bY + 4, cw, 14);
    ctx.strokeStyle = hexAlpha(c.col, 0.6);
    ctx.strokeRect(cx + 0.5, bY + 4.5, cw - 1, 13);
    ctx.fillStyle = c.col;
    ctx.font = `600 7.6px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(fitText(ctx, c.t, cw - 4), cx + cw * 0.5, bY + 11.5);
  });
  ctx.restore();

  ctx.restore();
  return { traceRect, stepHits };
}
