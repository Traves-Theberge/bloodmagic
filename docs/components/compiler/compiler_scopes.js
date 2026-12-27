// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D SSA Compiler, Register Allocator & Bytecode VM Visualization Scopes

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

const UNSET = 0xffffffff;

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  VM_TRACE_HEAD: 14,
  CFG_PRESET: 16, OPT_MASK: 17, REG_K: 18, VM_PROG: 19,
  CFG_NBLOCKS: 32, CFG_NEDGES: 33, CFG_PHIS: 34, CFG_LOOPS: 35, CFG_IRRED: 36, CFG_MAX_LIVE: 37, CFG_DOM_DEPTH: 38,
  OPT_BEFORE: 40, OPT_AFTER: 41, OPT_RED_PCT: 42, OPT_BSTEPS: 43, OPT_ASTEPS: 44, OPT_STEP_PCT: 45, OPT_EQUIV: 46, OPT_HOIST: 47,
  RA_NINT: 48, RA_LS_SP: 49, RA_GC_SP: 50, RA_COAL: 51, RA_SER: 52, RA_SCH: 53, RA_SPD: 54, RA_MAXP: 55,
  VM_PC: 56, VM_GAS: 57, VM_DEPTH: 58, VM_MAXD: 59, VM_HALT: 60, VM_RES: 61, VM_TAIL: 62, VM_NINSTR: 63,
};

const CFG_NAMES = ["Diamond", "While", "Nested", "Irreducible"];
const CFG_BLKS = [
  ["B0 Entry", "B1 Then", "B2 Else", "B3 Merge", "B4 Exit"],
  ["B0 Entry", "B1 Header", "B2 Body", "B3 After", "B4 Exit"],
  ["B0 Entry", "B1 OutHdr", "B2 InHdr", "B3 InBody", "B4 OutLatch", "B5 Epilog", "B6 Exit"],
  ["B0 Entry", "B1 Left", "B2 Right", "B3 Join", "B4 Exit"],
];

const OPT_OPS = ["PARAM", "CONST", "ADD", "SUB", "MUL", "LOOP_SUM", "RET"];
const PASS_NAMES = ["SCCP", "GVN/CSE", "ADCE", "LICM"];
const PASS_DESC = ["Const fold & prop", "Value numbering", "Dead code prune", "Loop hoist"];

const REG_PAL = [PAL.signal, PAL.ok, PAL.info, PAL.warn, PAL.secondary, PAL.muted];

const DAG_NAMES = ["LD a", "LD b", "LD c", "MUL a,b", "ADD b,c", "LD d", "MUL c,d", "ADD 3,4", "SUB 7,6", "ST out"];

const VM_PROGS = ["Fib(12)", "10k TCO GCD", "SumSq(20)", "Closure"];
const VM_OPS = {
  0: "HALT", 1: "LOADK", 2: "MOV", 3: "ADD", 4: "SUB", 5: "MUL", 7: "ADDI", 8: "SUBI",
  9: "JZ", 11: "JLT", 12: "JMP", 13: "CALL", 14: "RET", 15: "TAILCALL", 16: "MKCLOS", 17: "CALLCLOS",
};

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const clamp = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
};
const px = (v) => Math.round(fin(v, 0)) + 0.5;
const ri = (v) => Math.round(fin(v, 0));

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
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? s.slice(0, lo) + "…" : "";
}

function maskVars(m) {
  const out = [];
  for (let i = 0; i < 4; i++) if (m & (1 << i)) out.push("v" + i);
  return out.length ? out.join(",") : "-";
}

function maskBlks(m, n) {
  const out = [];
  for (let i = 0; i < n; i++) if (m & (1 << i)) out.push("B" + i);
  return out.length ? out.join(",") : "-";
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

  const narrow = w < 580;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10.2 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(40, w - 18)), 10, hh * 0.5 + 0.5);

  let rx = w - 6;
  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(titleW + 14, narrow ? 96 : 210));
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 7 : 10);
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
  const rx = ri(x);
  const ry = ri(y);
  const rw = Math.max(16, ri(w));
  const rh = Math.max(16, ri(h));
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
    if (rightText && rw >= 136) {
      ctx.font = `500 8.2px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.52) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.3px ${FONT_COND}`;
      const maxTitleW = rw - 14 - (drawRight ? rightW + 8 : 0);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `600 8.2px ${FONT_MONO}`;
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

function drawBadge(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, h = 13, align = "left") {
  ctx.font = `600 8px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 7;
  const bx = align === "right" ? x - bw : align === "center" ? x - bw * 0.5 : x;
  const rx = ri(bx);
  const ry = ri(y);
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

function drawGrid(ctx, x, y, w, h, cols, rows) {
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.45);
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

function drawPolylineArrow(ctx, pts, { color = PAL.edge, width = 1.2, dashed = false, head = 5.5, alpha = 1 } = {}) {
  if (!pts || pts.length < 2) return;
  let lastIdx = pts.length - 1;
  while (lastIdx > 0 && Math.hypot(pts[lastIdx][0] - pts[lastIdx - 1][0], pts[lastIdx][1] - pts[lastIdx - 1][1]) < 0.5) {
    lastIdx--;
  }
  if (lastIdx < 1) return;
  const x2 = fin(pts[lastIdx][0]);
  const y2 = fin(pts[lastIdx][1]);
  const x1 = fin(pts[lastIdx - 1][0]);
  const y1 = fin(pts[lastIdx - 1][1]);
  const dx = x2 - x1;
  const dy = y2 - y1;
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
  ctx.moveTo(px(pts[0][0]), px(pts[0][1]));
  for (let i = 1; i < lastIdx; i++) {
    ctx.lineTo(px(pts[i][0]), px(pts[i][1]));
  }
  ctx.lineTo(x2 - ux * (head * 0.65), y2 - uy * (head * 0.65));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head + nx * (head * 0.46), y2 - uy * head + ny * (head * 0.46));
  ctx.lineTo(x2 - ux * head - nx * (head * 0.46), y2 - uy * head - ny * (head * 0.46));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHatchFill(ctx, x, y, w, h, color, step = 6) {
  if (w <= 2 || h <= 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -h; d < w + h; d += step) {
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h, y);
  }
  ctx.stroke();
  ctx.restore();
}

function readGlobals(state) {
  if (state && state.memory && Number.isFinite(state.basePtr)) {
    const buf = state.memory.buffer;
    return {
      u: new Uint32Array(buf, state.basePtr, 64),
      i: new Int32Array(buf, state.basePtr, 64),
      f: new Float32Array(buf, state.basePtr, 64),
    };
  }
  return null;
}

// ---- Fallback deterministic datasets (matching Studio #83 WASM defaults) ----
function fallbackCfg() {
  const blks = new Uint32Array(16 * 16);
  const rows = [
    [0, 0, 6, 0, 0, 0, 4, 7, 7, 0, 0, 0, 500, 100, 0, 0],
    [1, 1, 8, 0, 8, 0, 3, 7, 2, 1, 1, 1, 240, 360, 0, 0],
    [2, 1, 8, 0, 8, 0, 6, 7, 4, 2, 1, 2, 760, 360, 0, 0],
    [3, 6, 16, 0, 0, 7, 7, 8, 8, 7, 1, 3, 500, 640, 0, 0],
    [4, 8, 0, 3, 0, 0, 8, 0, 0, 8, 2, 4, 500, 880, 0, 0],
  ];
  rows.forEach((r, idx) => { for (let k = 0; k < 16; k++) blks[idx * 16 + k] = r[k]; });
  const domBits = new Uint32Array(16);
  domBits[0] = 1; domBits[1] = 3; domBits[2] = 5; domBits[3] = 9; domBits[4] = 25;
  return { preset: 0, nBlocks: 5, nEdges: 5, phis: 3, loops: 0, irred: 0, maxLive: 3, domDepth: 2, blks, domBits };
}

function fallbackOpt() {
  const ir = new Uint32Array(24 * 8);
  const irI = new Int32Array(ir.buffer);
  const rows = [
    [0, 0, 0, 0, 0, 1, 0, 0], [1, 0, 0, 0, 6, 1, 0, 0], [1, 0, 0, 0, 7, 0, 8, 0],
    [4, 1, 2, 0, 0, 0, 2, 0], [1, 0, 0, 0, 8, 0, 8, 0], [2, 3, 4, 0, 0, 1, 2, 0],
    [1, 0, 0, 0, 3, 1, 0, 0], [2, 0, 6, 0, 0, 1, 0, 0], [2, 6, 0, 0, 0, 0, 4, 0],
    [2, 7, 8, 0, 0, 1, 0, 0], [4, 0, 2, 0, 0, 0, 8, 0], [2, 10, 5, 0, 0, 0, 8, 0],
    [3, 11, 4, 0, 0, 0, 8, 0], [4, 0, 1, 1, 0, 1, 16, 0], [2, 13, 5, 1, 0, 1, 16, 0],
    [2, 5, 13, 1, 0, 0, 4, 1], [2, 14, 15, 1, 0, 1, 16, 0], [5, 16, 9, 1, 0, 1, 0, 1],
    [6, 17, 0, 0, 0, 1, 0, 0],
  ];
  rows.forEach((r, idx) => { for (let k = 0; k < 8; k++) ir[idx * 8 + k] = r[k] >>> 0; });
  const passStats = new Uint32Array([0, 2, 0, 2, 0, 5, 0, 3]);
  const eq = new Int32Array([0, 1696, 1696, (94 << 16) | 26, 1, 1922, 1922, (94 << 16) | 26, 2, 2148, 2148, (94 << 16) | 26, 3, 2374, 2374, (94 << 16) | 26, 4, 2600, 2600, (94 << 16) | 26, 5, 2826, 2826, (94 << 16) | 26, 6, 3052, 3052, (94 << 16) | 26, 7, 3278, 3278, (94 << 16) | 26]);
  return { optMask: 15, before: 19, after: 11, redPct: 42.1, bsteps: 752, asteps: 208, stepPct: 72.3, equiv: 1, hoist: 3, ir, irI, passStats, eq, eqU: new Uint32Array(eq.buffer) };
}

function fallbackRa() {
  const ints = new Uint32Array(12 * 12);
  const rows = [
    [0, 0, 14, 100, UNSET, UNSET, 510, UNSET, 0, 8],
    [1, 1, 9, 200, 1, 1, 125, UNSET, 0, 6],
    [2, 2, 7, 250, 2, 3, 91, 5, 1, 5],
    [3, 3, 23, 80, UNSET, UNSET, 4087, UNSET, 0, 11],
    [4, 4, 11, 180, 3, 0, 239, 8, 1, 7],
    [5, 8, 18, 210, 2, 3, 3035, 2, 1, 9],
    [6, 5, 13, 190, 0, 2, 447, UNSET, 0, 8],
    [7, 10, 16, 220, 1, 1, 889, 11, 1, 7],
    [8, 12, 22, 175, 3, 0, 3817, 4, 1, 8],
    [9, 15, 26, 160, 0, 2, 3496, UNSET, 0, 6],
    [10, 19, 28, 170, 2, 3, 2824, UNSET, 0, 4],
    [11, 17, 30, 150, 1, 1, 1832, 7, 1, 5],
  ];
  rows.forEach((r, idx) => { for (let j = 0; j < 10; j++) ints[idx * 12 + j] = r[j] >>> 0; });
  const press = new Uint32Array(32);
  for (let t = 0; t < 32; t++) {
    let c = 0;
    for (let i = 0; i < 12; i++) if (t >= ints[i * 12 + 1] && t < ints[i * 12 + 2]) c++;
    press[t] = c;
  }
  return { k: 4, lsSpills: 2, gcSpills: 2, coalesced: 3, maxP: 6, ints, press };
}

function fallbackVmSched() {
  const dag = new Uint32Array(10 * 8);
  const rows = [
    [0, 0, 3, 0, 9, 0, 0, 0], [1, 0, 3, 0, 9, 0, 0, 1], [2, 0, 3, 0, 8, 0, 1, 0],
    [3, 1, 3, 3, 6, 0, 3, 0], [4, 2, 1, 6, 4, 0, 4, 1], [5, 0, 3, 0, 8, 0, 1, 1],
    [6, 1, 3, 36, 5, 0, 4, 0], [7, 2, 1, 24, 3, 0, 6, 0], [8, 3, 1, 192, 2, 0, 7, 0],
    [9, 4, 1, 256, 1, 0, 8, 0],
  ];
  rows.forEach((r, idx) => { for (let j = 0; j < 8; j++) dag[idx * 8 + j] = r[j] >>> 0; });
  const regs = new Int32Array(16);
  regs[0] = 7; regs[1] = 7; regs[2] = 0; regs[3] = 70007;
  const prog = new Uint32Array(32 * 4);
  const progI = new Int32Array(prog.buffer);
  prog[0] = 1; prog[1] = 1; progI[3] = 70007;
  prog[4] = 1; prog[5] = 2; progI[7] = 7;
  prog[8] = 15; progI[11] = 4;
  prog[12] = 0;
  return {
    dag, raSer: 22, raSch: 9, raSpd: 2.444,
    vmProg: 1, vmPc: 3, vmGas: 50008, vmDepth: 0, vmMaxD: 1, vmHalt: 1, vmRes: 7, vmTail: 10000, vmNinstr: 4,
    regs, prog, progI, upvals: new Int32Array(8),
  };
}

function unpackCfgState(state) {
  const fb = fallbackCfg();
  const gl = readGlobals(state);
  let blks = state && state.blks;
  let domBits = state && state.domBits;
  if (!blks && state && state.memory && Number.isFinite(state.cfgPtr)) {
    blks = new Uint32Array(state.memory.buffer, state.cfgPtr, 16 * 16);
    domBits = new Uint32Array(state.memory.buffer, state.cfgPtr + (768 - 512) * 4, 16);
  }
  const u = gl ? gl.u : null;
  const preset = clamp(state?.preset ?? state?.cfgPreset ?? (u ? u[G.CFG_PRESET] : fb.preset), 0, 3);
  const nBlocks = clamp(state?.nBlocks ?? state?.n ?? (u ? u[G.CFG_NBLOCKS] : fb.nBlocks), 1, 10);
  return {
    preset,
    nBlocks,
    nEdges: fin(state?.nEdges ?? (u ? u[G.CFG_NEDGES] : fb.nEdges), fb.nEdges),
    phis: fin(state?.phis ?? (u ? u[G.CFG_PHIS] : fb.phis), fb.phis),
    loops: fin(state?.loops ?? (u ? u[G.CFG_LOOPS] : fb.loops), fb.loops),
    irred: Boolean(state?.irred ?? (u ? u[G.CFG_IRRED] : fb.irred)),
    maxLive: fin(state?.maxLive ?? (u ? u[G.CFG_MAX_LIVE] : fb.maxLive), fb.maxLive),
    domDepth: fin(state?.domDepth ?? (u ? u[G.CFG_DOM_DEPTH] : fb.domDepth), fb.domDepth),
    blks: blks || fb.blks,
    domBits: domBits || fb.domBits,
  };
}

function unpackOptState(state) {
  const fb = fallbackOpt();
  const gl = readGlobals(state);
  let ir = state && state.ir;
  let irI = state && state.irI;
  let passStats = state && state.passStats;
  let eq = state && state.eq;
  let eqU = state && state.eqU;
  if (!ir && state && state.memory && Number.isFinite(state.optPtr)) {
    const buf = state.memory.buffer;
    ir = new Uint32Array(buf, state.optPtr, 24 * 8);
    irI = new Int32Array(buf, state.optPtr, 24 * 8);
    passStats = new Uint32Array(buf, state.optPtr + (1440 - 1024) * 4, 8);
    eq = new Int32Array(buf, state.optPtr + (1472 - 1024) * 4, 32);
    eqU = new Uint32Array(buf, state.optPtr + (1472 - 1024) * 4, 32);
  }
  if (ir && !irI && ir.buffer) irI = new Int32Array(ir.buffer, ir.byteOffset || 0, ir.length);
  if (eq && !eqU && eq.buffer) eqU = new Uint32Array(eq.buffer, eq.byteOffset || 0, eq.length);
  const u = gl ? gl.u : null;
  const f = gl ? gl.f : null;
  const before = fin(state?.before ?? (u ? u[G.OPT_BEFORE] : fb.before), 19);
  const after = fin(state?.after ?? (u ? u[G.OPT_AFTER] : fb.after), 11);
  const bsteps = fin(state?.bsteps ?? (u ? u[G.OPT_BSTEPS] : fb.bsteps), 752);
  const asteps = fin(state?.asteps ?? (u ? u[G.OPT_ASTEPS] : fb.asteps), 208);
  return {
    optMask: fin(state?.optMask ?? (u ? u[G.OPT_MASK] : fb.optMask), 15) & 15,
    before,
    after,
    redPct: fin(state?.redPct ?? (f ? f[G.OPT_RED_PCT] : ((before - after) / Math.max(1, before)) * 100), 0),
    bsteps,
    asteps,
    stepPct: fin(state?.stepPct ?? (f ? f[G.OPT_STEP_PCT] : ((bsteps - asteps) / Math.max(1, bsteps)) * 100), 0),
    equiv: Boolean(state?.equiv ?? (u ? u[G.OPT_EQUIV] : fb.equiv)),
    hoist: fin(state?.hoist ?? (u ? u[G.OPT_HOIST] : fb.hoist), 0),
    ir: ir || fb.ir,
    irI: irI || fb.irI,
    passStats: passStats || fb.passStats,
    eq: eq || fb.eq,
    eqU: eqU || fb.eqU,
  };
}

function unpackRaState(state) {
  const fb = fallbackRa();
  const gl = readGlobals(state);
  let ints = state && state.ints;
  let press = state && state.press;
  if (!ints && state && state.memory && Number.isFinite(state.raPtr)) {
    const buf = state.memory.buffer;
    ints = new Uint32Array(buf, state.raPtr, 12 * 12);
    press = new Uint32Array(buf, state.raPtr + (2320 - 2048) * 4, 32);
  }
  const u = gl ? gl.u : null;
  return {
    k: clamp(state?.k ?? state?.regK ?? (u ? u[G.REG_K] : fb.k), 2, 6),
    lsSpills: fin(state?.lsSpills ?? (u ? u[G.RA_LS_SP] : fb.lsSpills), fb.lsSpills),
    gcSpills: fin(state?.gcSpills ?? (u ? u[G.RA_GC_SP] : fb.gcSpills), fb.gcSpills),
    coalesced: fin(state?.coalesced ?? (u ? u[G.RA_COAL] : fb.coalesced), fb.coalesced),
    maxP: fin(state?.maxP ?? (u ? u[G.RA_MAXP] : fb.maxP), fb.maxP),
    ints: ints || fb.ints,
    press: press || fb.press,
  };
}

function unpackVmSchedState(state) {
  const fb = fallbackVmSched();
  const gl = readGlobals(state);
  let dag = state && state.dag;
  let regs = state && state.regs;
  let prog = state && state.prog;
  let progI = state && state.progI;
  let upvals = state && state.upvals;
  if (state && state.memory) {
    const buf = state.memory.buffer;
    if (!dag && Number.isFinite(state.raPtr)) {
      dag = new Uint32Array(buf, state.raPtr + (2240 - 2048) * 4, 10 * 8);
    }
    if (!regs && Number.isFinite(state.vmPtr)) {
      regs = new Int32Array(buf, state.vmPtr, 16);
      prog = new Uint32Array(buf, state.vmPtr + 16 * 4, 32 * 4);
      progI = new Int32Array(buf, state.vmPtr + 16 * 4, 32 * 4);
      upvals = new Int32Array(buf, state.vmPtr + (3280 - 3072) * 4, 8);
    }
  }
  if (prog && !progI && prog.buffer) progI = new Int32Array(prog.buffer, prog.byteOffset || 0, prog.length);
  const u = gl ? gl.u : null;
  const iv = gl ? gl.i : null;
  const f = gl ? gl.f : null;
  const raSer = fin(state?.raSer ?? state?.serialCycles ?? (u ? u[G.RA_SER] : fb.raSer), 22);
  const raSch = fin(state?.raSch ?? state?.schedCycles ?? (u ? u[G.RA_SCH] : fb.raSch), 9);
  return {
    dag: dag || fb.dag,
    raSer,
    raSch,
    raSpd: fin(state?.raSpd ?? state?.speedup ?? (f ? f[G.RA_SPD] : raSer / Math.max(1, raSch)), 2.44),
    vmProg: clamp(state?.vmProg ?? (u ? u[G.VM_PROG] : fb.vmProg), 0, 3),
    vmPc: clamp(state?.vmPc ?? state?.pc ?? (u ? u[G.VM_PC] : fb.vmPc), 0, 31),
    vmGas: fin(state?.vmGas ?? state?.gas ?? (u ? u[G.VM_GAS] : fb.vmGas), 0),
    vmDepth: fin(state?.vmDepth ?? state?.depth ?? (u ? u[G.VM_DEPTH] : fb.vmDepth), 0),
    vmMaxD: fin(state?.vmMaxD ?? state?.maxDepth ?? (u ? u[G.VM_MAXD] : fb.vmMaxD), 1),
    vmHalt: Boolean(state?.vmHalt ?? state?.halt ?? (u ? u[G.VM_HALT] : fb.vmHalt)),
    vmRes: fin(state?.vmRes ?? state?.res ?? (iv ? iv[G.VM_RES] : fb.vmRes), 0),
    vmTail: fin(state?.vmTail ?? state?.tailCalls ?? (u ? u[G.VM_TAIL] : fb.vmTail), 0),
    vmNinstr: clamp(state?.vmNinstr ?? state?.ninstr ?? (u ? u[G.VM_NINSTR] : fb.vmNinstr), 1, 32),
    regs: regs || fb.regs,
    prog: prog || fb.prog,
    progI: progI || fb.progI,
    upvals: upvals || fb.upvals,
  };
}

// =========================================================================
// STAGE 1: CONTROL-FLOW GRAPH, SSA PHI-INSERTION & DOMINATOR TREE
// =========================================================================
export function drawCfgSsaStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 960));
  const H = Math.max(240, fin(h, 480));
  const data = unpackCfgState(state);
  const { preset, nBlocks: n, blks, domBits, irred } = data;
  const names = CFG_BLKS[preset] || CFG_BLKS[0];
  const ptr = getPointer(state);
  const compact = W < 580;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `CFG & SSA φ-INSERTION · ${CFG_NAMES[preset].toUpperCase()}`,
    `CFG/SSA · ${CFG_NAMES[preset].toUpperCase()}`,
    [
      { text: `${n}B ${data.nEdges}E`, color: PAL.secondary },
      { text: `${data.phis} φ`, color: PAL.signal, border: hexAlpha(PAL.signal, 0.55) },
      {
        text: irred ? "IRREDUCIBLE" : "REDUCIBLE",
        color: irred ? PAL.fault : PAL.ok,
        border: hexAlpha(irred ? PAL.fault : PAL.ok, 0.55),
      },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const topY = hh + pad;
  const availH = Math.max(120, H - topY - pad);
  const availW = Math.max(200, W - pad * 2);

  let cfgRect, domRect;
  if (compact) {
    const hTop = Math.floor((availH - gap) * 0.56);
    cfgRect = { x: pad, y: topY, w: availW, h: hTop };
    domRect = { x: pad, y: topY + hTop + gap, w: availW, h: availH - hTop - gap };
  } else {
    const wLeft = Math.floor((availW - gap) * 0.62);
    cfgRect = { x: pad, y: topY, w: wLeft, h: availH };
    domRect = { x: pad + wLeft + gap, y: topY, w: availW - wLeft - gap, h: availH };
  }

  const cfgPlate = drawPlate(
    ctx, cfgRect.x, cfgRect.y, cfgRect.w, cfgRect.h,
    "CONTROL-FLOW GRAPH & SSA φ-INSERTION",
    `${data.loops} LOOP · MAX LIVE ${data.maxLive}`,
    PAL.info
  );
  const domPlate = drawPlate(
    ctx, domRect.x, domRect.y, domRect.w, domRect.h,
    compact ? "DOM TREE & FRONTIER MATRIX" : "LENGAUER-TARJAN DOM TREE & DF MATRIX",
    irred ? "IRREDUCIBLE" : `DEPTH ${data.domDepth}`,
    irred ? PAL.fault : PAL.ok
  );

  // Compute Basic Block positions inside cfgPlate
  const legendH = compact ? 15 : 18;
  const plotX = cfgPlate.innerX + (compact ? 18 : 26);
  const plotY = cfgPlate.innerY + 8;
  const plotW = Math.max(80, cfgPlate.innerW - (compact ? 26 : 36));
  const plotH = Math.max(60, cfgPlate.innerH - legendH - 14);

  const bw = clamp(Math.floor(plotW * (n > 5 ? 0.25 : 0.28)), compact ? 74 : 98, compact ? 102 : 148);
  const bh = clamp(Math.floor(plotH / (n > 5 ? 4.4 : 4.2)), compact ? 30 : 38, compact ? 40 : 54);

  const rawPos = [];
  for (let i = 0; i < n; i++) {
    const xm = clamp((blks[i * 16 + 12] || 500) / 1000, 0.08, 0.92);
    const ym = clamp((blks[i * 16 + 13] || 500) / 1000, 0.06, 0.94);
    rawPos.push({
      cx: plotX + bw * 0.5 + xm * Math.max(10, plotW - bw),
      cy: plotY + bh * 0.5 + ym * Math.max(10, plotH - bh),
    });
  }
  // Gentle iterative overlap resolution for dense topologies (Nested / mobile)
  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = rawPos[j].cx - rawPos[i].cx;
        const dy = rawPos[j].cy - rawPos[i].cy;
        const minX = bw + (compact ? 6 : 12);
        const minY = bh + (compact ? 6 : 10);
        if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
          if (Math.abs(dx) > Math.abs(dy)) {
            const push = (minX - Math.abs(dx)) * 0.52 * (dx >= 0 ? 1 : -1);
            rawPos[i].cx -= push;
            rawPos[j].cx += push;
          } else {
            const push = (minY - Math.abs(dy)) * 0.52 * (dy >= 0 ? 1 : -1);
            rawPos[i].cy -= push;
            rawPos[j].cy += push;
          }
        }
      }
      rawPos[i].cx = clamp(rawPos[i].cx, plotX + bw * 0.5, plotX + plotW - bw * 0.5);
      rawPos[i].cy = clamp(rawPos[i].cy, plotY + bh * 0.5, plotY + plotH - bh * 0.5);
    }
  }

  const blockHits = rawPos.map((p, i) => ({
    idx: i,
    name: names[i] || `B${i}`,
    x: ri(p.cx - bw * 0.5),
    y: ri(p.cy - bh * 0.5),
    w: bw,
    h: bh,
  }));

  // Resolve active block from hoverBlock / selectedBlock / pointer
  let ptrBlock = -1;
  if (ptr) {
    for (const b of blockHits) {
      if (inRect(ptr, b)) { ptrBlock = b.idx; break; }
    }
  }
  const hoverBlk = Number.isInteger(state?.hoverBlock) && state.hoverBlock >= 0 && state.hoverBlock < n
    ? state.hoverBlock
    : ptrBlock;
  const selBlk = Number.isInteger(state?.selectedBlock) && state.selectedBlock >= 0 && state.selectedBlock < n
    ? state.selectedBlock
    : -1;
  const activeBlk = hoverBlk >= 0 ? hoverBlk : selBlk;

  // Compute Dominator Tree + Dominance Frontier focus cone
  const domChainMask = activeBlk >= 0 ? domBits[activeBlk] : 0;
  const dfMask = activeBlk >= 0 ? blks[activeBlk * 16 + 4] : 0;
  const succMask = activeBlk >= 0 ? blks[activeBlk * 16 + 2] : 0;
  let domSubtreeMask = 0;
  if (activeBlk >= 0) {
    for (let i = 0; i < n; i++) {
      if (i !== activeBlk && (domBits[i] & (1 << activeBlk))) domSubtreeMask |= 1 << i;
    }
  }
  const isRelated = (i) => {
    if (activeBlk < 0) return true;
    const bit = 1 << i;
    return i === activeBlk || Boolean((domChainMask | domSubtreeMask | dfMask | succMask) & bit);
  };

  drawGrid(ctx, cfgPlate.innerX + 4, cfgPlate.innerY + 4, cfgPlate.innerW - 8, cfgPlate.innerH - legendH - 6, 8, 5);

  // Draw orthogonal CFG edges
  let backLane = 0;
  for (let i = 0; i < n; i++) {
    const sm = blks[i * 16 + 2];
    const bm = blks[i * 16 + 15];
    const r1 = blockHits[i];
    for (let j = 0; j < n; j++) {
      if (!(sm & (1 << j))) continue;
      const r2 = blockHits[j];
      const isBack = Boolean(bm & (1 << j));
      const isMutualCross = !isBack && Boolean(blks[j * 16 + 2] & (1 << i));
      const edgeActive = activeBlk < 0 || i === activeBlk || j === activeBlk || (isRelated(i) && isRelated(j));

      let col = isBack ? PAL.warn : isMutualCross ? PAL.fault : PAL.edge;
      let width = isBack ? 1.5 : 1.25;
      let alpha = activeBlk < 0 ? 0.88 : edgeActive ? 0.96 : 0.14;
      if (activeBlk >= 0) {
        if (i === activeBlk) { col = isBack ? PAL.warn : PAL.signal; width = 1.8; }
        else if (j === activeBlk) { col = PAL.info; width = 1.6; }
      }

      if (isBack) {
        const gutterX = Math.max(cfgPlate.innerX + 6, Math.min(r1.x, r2.x) - 12 - backLane * 10);
        backLane++;
        const y1 = r1.y + r1.h * 0.5;
        const y2 = r2.y + r2.h * 0.5;
        drawPolylineArrow(ctx, [
          [r1.x, y1],
          [gutterX, y1],
          [gutterX, y2],
          [r2.x, y2],
        ], { color: col, width, dashed: true, head: 5.5, alpha });
        if (!compact && alpha > 0.4) {
          drawBadge(ctx, gutterX + 2, (y1 + y2) * 0.5 - 6, "BACK", PAL.warn, PAL.bed, hexAlpha(PAL.warn, 0.6), 12);
        }
      } else if (isMutualCross) {
        const goRight = r2.x > r1.x;
        const yOff = goRight ? -6 : 6;
        const x1 = goRight ? r1.x + r1.w : r1.x;
        const x2 = goRight ? r2.x : r2.x + r2.w;
        const y1 = r1.y + r1.h * 0.5 + yOff;
        const y2 = r2.y + r2.h * 0.5 + yOff;
        const midX = (x1 + x2) * 0.5;
        drawPolylineArrow(ctx, [
          [x1, y1], [midX, y1], [midX, y2], [x2, y2],
        ], { color: col, width, dashed: true, head: 5, alpha });
      } else {
        const x1 = r1.x + r1.w * 0.5;
        const y1 = r1.y + r1.h;
        const x2 = r2.x + r2.w * 0.5;
        const y2 = r2.y;
        if (Math.abs(x1 - x2) < 4 && y2 > y1 + 4) {
          drawPolylineArrow(ctx, [[x1, y1], [x2, y2]], { color: col, width, head: 5.5, alpha });
        } else if (y2 > y1 + 8) {
          const midY = ri(y1 + (y2 - y1) * 0.5);
          drawPolylineArrow(ctx, [[x1, y1], [x1, midY], [x2, midY], [x2, y2]], { color: col, width, head: 5.5, alpha });
        } else {
          const sideX = x2 > x1 ? r1.x + r1.w : r1.x;
          const dstX = x2 > x1 ? r2.x : r2.x + r2.w;
          const midX = ri((sideX + dstX) * 0.5);
          drawPolylineArrow(ctx, [
            [sideX, r1.y + r1.h * 0.5],
            [midX, r1.y + r1.h * 0.5],
            [midX, r2.y + r2.h * 0.5],
            [dstX, r2.y + r2.h * 0.5],
          ], { color: col, width, head: 5.5, alpha });
        }
      }
    }
  }

  // Draw Basic Block boxes
  for (let i = 0; i < n; i++) {
    const b = blockHits[i];
    const o = i * 16;
    const phi = blks[o + 5];
    const lin = blks[o + 6];
    const lout = blks[o + 7];
    const hdr = blks[o + 14];
    const rel = isRelated(i);
    const isAct = i === activeBlk;
    const isDomAnc = activeBlk >= 0 && !isAct && Boolean(domChainMask & (1 << i));
    const isDfTgt = activeBlk >= 0 && !isAct && Boolean(dfMask & (1 << i));
    const isDomSub = activeBlk >= 0 && !isAct && Boolean(domSubtreeMask & (1 << i));

    ctx.save();
    ctx.globalAlpha = rel ? 1 : 0.22;

    ctx.fillStyle = isAct ? PAL.raised : PAL.face;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    const border = isAct ? PAL.signal
      : isDfTgt ? PAL.info
      : isDomAnc ? PAL.warn
      : isDomSub ? PAL.ok
      : hdr === 1 ? hexAlpha(PAL.warn, 0.72)
      : hdr === 2 ? hexAlpha(PAL.fault, 0.72)
      : phi ? hexAlpha(PAL.signal, 0.65)
      : PAL.rule;
    ctx.strokeStyle = border;
    ctx.lineWidth = isAct || isDfTgt || isDomAnc ? 1.5 : 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    // Top 2px accent strip for active / header / phi
    if (isAct || hdr > 0 || phi) {
      ctx.fillStyle = isAct ? PAL.signal : hdr === 2 ? PAL.fault : hdr === 1 ? PAL.warn : PAL.signal;
      ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, 2);
    }

    // Top row: Block name + φ badge
    const phiBadgeW = phi ? (compact ? 18 : 34) : 0;
    ctx.font = `600 ${compact ? 8.8 : 9.8}px ${FONT_COND}`;
    ctx.fillStyle = isAct ? PAL.ink : PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const nameY = b.y + (compact ? 11 : 13);
    ctx.fillText(fitText(ctx, b.name, b.w - 10 - phiBadgeW), b.x + 5, nameY);

    if (phi) {
      const phiTxt = compact ? "φ" : `φ(${maskVars(phi)})`;
      drawBadge(
        ctx,
        b.x + b.w - 3,
        b.y + 4,
        fitText(ctx, phiTxt, compact ? 16 : 48),
        PAL.signal,
        PAL.bed,
        PAL.signal,
        compact ? 11 : 12,
        "right"
      );
    }

    // Bottom metadata strip: Live-In / Live-Out
    if (b.h >= 34) {
      const divY = b.y + (compact ? 19 : 23);
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x + 1, px(divY));
      ctx.lineTo(b.x + b.w - 1, px(divY));
      ctx.stroke();

      ctx.font = `500 ${compact ? 7.4 : 8.2}px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const liveText = compact
        ? `${maskVars(lin)}→${maskVars(lout)}`
        : `IN:${maskVars(lin)} OUT:${maskVars(lout)}`;
      ctx.fillText(fitText(ctx, liveText, b.w - 8), b.x + 5, divY + (b.y + b.h - divY) * 0.5);
    }

    // Focus-cone role micro-tag above box
    if (isDomAnc || isDfTgt || isDomSub) {
      const rTxt = isDfTgt ? "DF" : isDomAnc ? "DOM" : "SUB";
      const rCol = isDfTgt ? PAL.info : isDomAnc ? PAL.warn : PAL.ok;
      drawBadge(ctx, b.x + b.w - 2, b.y - 10, rTxt, rCol, PAL.bed, rCol, 11, "right");
    }
    ctx.restore();
  }

  // CFG Plate Footer Legend
  const ly = cfgPlate.innerY + cfgPlate.innerH - (compact ? 7 : 9);
  ctx.font = `500 ${compact ? 7.6 : 8.2}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.edge;
  ctx.fillText("→ CFG", cfgPlate.innerX + 6, ly);
  ctx.fillStyle = PAL.warn;
  ctx.fillText("┄ BACK", cfgPlate.innerX + (compact ? 42 : 52), ly);
  ctx.fillStyle = PAL.signal;
  ctx.fillText("■ φ-MERGE", cfgPlate.innerX + (compact ? 86 : 106), ly);
  if (activeBlk >= 0 && !compact) {
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.info;
    ctx.fillText(
      fitText(ctx, `FOCUS B${activeBlk} · DOM={${maskBlks(domChainMask, n)}} DF={${maskBlks(dfMask, n)}}`, cfgPlate.innerW - 180),
      cfgPlate.innerX + cfgPlate.innerW - 6,
      ly
    );
  }

  // ---- RIGHT / BOTTOM PLATE: DOMINATOR TREE + DF MATRIX ----
  const dX = domPlate.innerX + 6;
  const dY = domPlate.innerY + 4;
  const dW = domPlate.innerW - 12;
  const dH = domPlate.innerH - 8;

  const sealH = 18;
  const treeH = compact
    ? Math.max(58, Math.floor((dH - sealH - 8) * 0.42))
    : Math.max(90, Math.floor((dH - sealH - 10) * 0.43));
  const matY = dY + treeH + 6;
  const matH = Math.max(48, dH - treeH - sealH - 10);

  // Build idom children adjacency & BFS depths
  const children = Array.from({ length: n }, () => []);
  for (let i = 1; i < n; i++) {
    const p = blks[i * 16 + 3];
    if (p < n && p !== i) children[p].push(i);
    else children[0].push(i);
  }
  const levels = [];
  const q = [{ id: 0, d: 0 }];
  const seen = new Set([0]);
  while (q.length) {
    const cur = q.shift();
    if (!levels[cur.d]) levels[cur.d] = [];
    levels[cur.d].push(cur.id);
    for (const ch of children[cur.id]) {
      if (!seen.has(ch)) { seen.add(ch); q.push({ id: ch, d: cur.d + 1 }); }
    }
  }
  for (let i = 0; i < n; i++) {
    if (!seen.has(i)) {
      const d = Math.max(1, levels.length - 1);
      if (!levels[d]) levels[d] = [];
      levels[d].push(i);
    }
  }

  // Draw Dominator Tree box
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(dX, dY, dW, treeH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(dX + 0.5, dY + 0.5, dW - 1, treeH - 1);

  const nLevels = Math.max(1, levels.length);
  const nodeW = clamp(Math.floor(dW / Math.max(4, n) - 8), 26, 46);
  const nodeH = clamp(Math.floor((treeH - 14) / Math.max(2, nLevels) - 8), 14, 20);
  const tPos = new Array(n);
  for (let lv = 0; lv < nLevels; lv++) {
    const row = levels[lv];
    const ry = dY + 6 + (lv + 0.5) * ((treeH - 12) / nLevels);
    for (let k = 0; k < row.length; k++) {
      const id = row[k];
      const rx = dX + 6 + (k + 0.5) * ((dW - 12) / row.length);
      tPos[id] = { cx: rx, cy: ry, x: ri(rx - nodeW * 0.5), y: ri(ry - nodeH * 0.5), w: nodeW, h: nodeH };
    }
  }

  // Orthogonal idom parent -> child links
  for (let i = 1; i < n; i++) {
    const p = blks[i * 16 + 3];
    if (p >= n || !tPos[p] || !tPos[i]) continue;
    const a = tPos[p];
    const b = tPos[i];
    const inChain = activeBlk >= 0 && Boolean(domChainMask & (1 << i)) && Boolean(domChainMask & (1 << p));
    const inSub = activeBlk >= 0 && (p === activeBlk || (Boolean(domSubtreeMask & (1 << i)) && Boolean(domBits[p] & (1 << activeBlk))));
    const col = inChain ? PAL.warn : inSub ? PAL.ok : PAL.edge;
    const alpha = activeBlk < 0 ? 0.85 : (inChain || inSub ? 1 : 0.16);
    const midY = ri((a.y + a.h + b.y) * 0.5);
    drawPolylineArrow(ctx, [
      [a.cx, a.y + a.h],
      [a.cx, midY],
      [b.cx, midY],
      [b.cx, b.y],
    ], { color: col, width: inChain || inSub ? 1.5 : 1.1, head: 4.2, alpha });
  }

  // Dominator Tree nodes
  for (let i = 0; i < n; i++) {
    const nd = tPos[i];
    if (!nd) continue;
    const isAct = i === activeBlk;
    const isAnc = activeBlk >= 0 && !isAct && Boolean(domChainMask & (1 << i));
    const isDf = activeBlk >= 0 && !isAct && Boolean(dfMask & (1 << i));
    const rel = isRelated(i);
    ctx.save();
    ctx.globalAlpha = rel ? 1 : 0.24;
    ctx.fillStyle = isAct ? PAL.signal : PAL.face;
    ctx.fillRect(nd.x, nd.y, nd.w, nd.h);
    ctx.strokeStyle = isAct ? PAL.signal : isDf ? PAL.info : isAnc ? PAL.warn : PAL.rule;
    ctx.strokeRect(nd.x + 0.5, nd.y + 0.5, nd.w - 1, nd.h - 1);
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.bed : PAL.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`B${i}`, nd.cx, nd.cy + 0.5);
    ctx.restore();
  }

  // Dominance Frontier Matrix Table
  const thY = matY;
  const colBlk = dX + 4;
  const colIdom = dX + Math.floor(dW * 0.16);
  const colDf = dX + Math.floor(dW * 0.34);
  const colIn = dX + Math.floor(dW * 0.58);
  const colOut = dX + Math.floor(dW * 0.80);

  ctx.fillStyle = PAL.face;
  ctx.fillRect(dX, thY, dW, 14);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(dX + 0.5, thY + 0.5, dW - 1, 13);
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BLK", colBlk, thY + 7.5);
  ctx.fillText("IDOM", colIdom, thY + 7.5);
  ctx.fillText("DF", colDf, thY + 7.5);
  ctx.fillText("LIVE_IN", colIn, thY + 7.5);
  ctx.fillText("OUT", colOut, thY + 7.5);

  const rowAreaH = Math.max(24, matH - 15);
  const rowH = Math.min(20, rowAreaH / Math.max(1, n));
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    const ry = thY + 15 + i * rowH;
    const isAct = i === activeBlk;
    const rel = isRelated(i);
    const idom = blks[o + 3];
    const df = blks[o + 4];
    const phi = blks[o + 5];
    const lin = blks[o + 6];
    const lout = blks[o + 7];

    ctx.save();
    ctx.globalAlpha = rel ? 1 : 0.28;
    ctx.fillStyle = isAct ? hexAlpha(PAL.signal, 0.2) : i % 2 === 0 ? PAL.bed : hexAlpha(PAL.face, 0.7);
    ctx.fillRect(dX, ry, dW, Math.max(10, rowH - 1));
    if (isAct) {
      ctx.strokeStyle = PAL.signal;
      ctx.strokeRect(dX + 0.5, ry + 0.5, dW - 1, Math.max(9, rowH - 2));
    }
    const cy = ry + rowH * 0.5;
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isAct ? PAL.signal : phi ? PAL.ink : PAL.secondary;
    ctx.fillText(phi ? `B${i}φ` : `B${i}`, colBlk, cy);
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.info;
    ctx.fillText(i === 0 ? "ROOT" : `B${idom}`, colIdom, cy);
    ctx.fillStyle = df ? PAL.warn : PAL.muted;
    ctx.fillText(fitText(ctx, maskBlks(df, n), colIn - colDf - 4), colDf, cy);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(fitText(ctx, maskVars(lin), colOut - colIn - 4), colIn, cy);
    ctx.fillStyle = PAL.muted;
    ctx.fillText(fitText(ctx, maskVars(lout), dX + dW - colOut - 3), colOut, cy);
    ctx.restore();
  }

  // Reducible / Irreducible Seal bar
  const sealY = dY + dH - sealH;
  const sealCol = irred ? PAL.fault : PAL.ok;
  ctx.fillStyle = hexAlpha(sealCol, 0.1);
  ctx.fillRect(dX, sealY, dW, sealH);
  ctx.strokeStyle = hexAlpha(sealCol, 0.65);
  ctx.strokeRect(dX + 0.5, sealY + 0.5, dW - 1, sealH - 1);
  ctx.fillStyle = sealCol;
  ctx.fillRect(dX, sealY, 3, sealH);
  ctx.font = `600 8.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(irred ? "IRREDUCIBLE CFG · MULTI-ENTRY LOOP" : "REDUCIBLE CFG · DOMINANCE VALID", dX + 8, sealY + sealH * 0.5 + 0.5);

  ctx.restore();
  return { blockHits };
}

// =========================================================================
// STAGE 2: SSA OPTIMIZER PASSES (SCCP / GVN-CSE / ADCE / LICM + ORACLE)
// =========================================================================
export function drawOptPassesStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 960));
  const H = Math.max(240, fin(h, 480));
  const data = unpackOptState(state);
  const { ir, irI, optMask, passStats, eq } = data;
  const n = 19;
  const ptr = getPointer(state);
  const compact = W < 580;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const activePasses = PASS_NAMES.filter((_, i) => optMask & (1 << i)).length;
  const hh = drawHeaderBar(
    ctx,
    W,
    "SSA IR DATAFLOW & PASS-ELIMINATION PIPELINE",
    "SSA OPT PASSES",
    [
      { text: `${activePasses}/4 PASSES`, color: PAL.info },
      { text: `${data.before}→${data.after} (-${data.redPct.toFixed(0)}%)`, color: PAL.signal, border: hexAlpha(PAL.signal, 0.55) },
      {
        text: data.equiv ? "EQUIV OK" : "MISMATCH",
        color: data.equiv ? PAL.ok : PAL.fault,
        border: hexAlpha(data.equiv ? PAL.ok : PAL.fault, 0.55),
      },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const topY = hh + pad;
  const availH = Math.max(120, H - topY - pad);
  const availW = Math.max(200, W - pad * 2);

  let leftRect, rightRect;
  if (compact) {
    const hTop = Math.floor((availH - gap) * 0.62);
    leftRect = { x: pad, y: topY, w: availW, h: hTop };
    rightRect = { x: pad, y: topY + hTop + gap, w: availW, h: availH - hTop - gap };
  } else {
    const wLeft = Math.floor((availW - gap) * 0.68);
    leftRect = { x: pad, y: topY, w: wLeft, h: availH };
    rightRect = { x: pad + wLeft + gap, y: topY, w: availW - wLeft - gap, h: availH };
  }

  const irPlate = drawPlate(
    ctx, leftRect.x, leftRect.y, leftRect.w, leftRect.h,
    "SSA IR DEF-USE DATAFLOW & PASS ELIMINATION",
    `HOISTED ${data.hoist}`,
    PAL.ok
  );
  const statPlate = drawPlate(
    ctx, rightRect.x, rightRect.y, rightRect.w, rightRect.h,
    "PASS IMPACT & EQUIVALENCE",
    data.equiv ? "8/8 BIT-EXACT" : "FAIL",
    data.equiv ? PAL.ok : PAL.fault
  );

  // Classify 19 IR ops into 4 structured lanes:
  // 0: ENTRY / PARAMS, 1: LICM PREHEADER, 2: LOOP BODY, 3: EXIT / RET
  const laneGroups = [[], [], [], []];
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const op = ir[o];
    const origLoop = ir[o + 3];
    const alive = ir[o + 5] !== 0;
    const flags = ir[o + 6];
    const curLoop = ir[o + 7];
    if (op === 6) laneGroups[3].push(i);
    else if (origLoop && (flags & 16) && alive) laneGroups[1].push(i);
    else if (origLoop || curLoop) laneGroups[2].push(i);
    else laneGroups[0].push(i);
  }

  const laneMeta = [
    { name: "ENTRY / PARAMS", col: PAL.secondary, border: PAL.rule },
    { name: "LICM PREHEADER", col: PAL.ok, border: PAL.ok },
    { name: "LOOP BODY ×16", col: PAL.warn, border: hexAlpha(PAL.warn, 0.72) },
    { name: "EXIT / RET", col: PAL.info, border: hexAlpha(PAL.info, 0.65) },
  ];

  // Allocate horizontal routing gutter on left + structured vertical lanes on right
  const railW = compact ? 38 : Math.min(82, Math.floor(irPlate.innerW * 0.14));
  const laneX = irPlate.innerX + railW + 4;
  const laneW = Math.max(80, irPlate.innerW - railW - 10);
  const lanePadY = 4;
  const laneGap = 4;
  const laneHdrH = 13;

  // Compute row counts (preheader shows 1 compact placeholder row if empty)
  const effectiveRows = laneGroups.map((g, idx) => (idx === 1 && g.length === 0 ? 1 : Math.max(1, g.length)));
  // Pack ENTRY/PARAMS into 2 columns on desktop & mobile so all 19 ops fit with generous readable height!
  const entryCols = laneW >= 240 ? 2 : 1;
  const laneVisualRows = [
    Math.ceil(laneGroups[0].length / entryCols),
    Math.max(1, laneGroups[1].length),
    Math.max(1, laneGroups[2].length),
    Math.max(1, laneGroups[3].length),
  ];
  const totalVisRows = laneVisualRows.reduce((a, b) => a + b, 0);
  const overhead = lanePadY * 2 + laneGap * 3 + laneHdrH * 4 + 8;
  const rowH = Math.max(11, (irPlate.innerH - overhead) / Math.max(1, totalVisRows));

  // Build opHits and lane rectangles
  const opHits = [];
  const opBoxByIdx = new Array(n);
  const laneRects = [];
  let curY = irPlate.innerY + lanePadY;
  for (let l = 0; l < 4; l++) {
    const vRows = laneVisualRows[l];
    const lh = laneHdrH + vRows * rowH + 4;
    laneRects.push({ x: laneX, y: curY, w: laneW, h: lh });
    const items = laneGroups[l];
    const cols = l === 0 ? entryCols : 1;
    const cellW = cols === 2 ? Math.floor((laneW - 10) * 0.5) : laneW - 6;
    for (let k = 0; k < items.length; k++) {
      const idx = items[k];
      const col = cols === 2 ? k % 2 : 0;
      const row = cols === 2 ? Math.floor(k / 2) : k;
      const bx = ri(laneX + 3 + col * (cellW + 4));
      const by = ri(curY + laneHdrH + 2 + row * rowH);
      const bh = Math.max(10, Math.floor(rowH - 2));
      const opName = OPT_OPS[ir[idx * 8]] || "OP";
      const hit = { idx, op: opName, x: bx, y: by, w: cellW, h: bh, lane: l };
      opHits.push(hit);
      opBoxByIdx[idx] = hit;
    }
    curY += lh + laneGap;
  }

  // Determine focused op from hoverOp / selectedOp / pointer
  let ptrOp = -1;
  if (ptr) {
    for (const hBox of opHits) {
      if (inRect(ptr, hBox)) { ptrOp = hBox.idx; break; }
    }
  }
  const hovOp = Number.isInteger(state?.hoverOp) && state.hoverOp >= 0 && state.hoverOp < n ? state.hoverOp : ptrOp;
  const selOp = Number.isInteger(state?.selectedOp) && state.selectedOp >= 0 && state.selectedOp < n ? state.selectedOp : -1;
  const activeOp = hovOp >= 0 ? hovOp : selOp;

  // Walk exact upstream defs & downstream uses of activeOp
  const upSet = new Set();
  const downSet = new Set();
  if (activeOp >= 0) {
    const stk = [activeOp];
    while (stk.length) {
      const cur = stk.pop();
      const o = cur * 8;
      const op = ir[o];
      if (op >= 2) {
        const a = ir[o + 1];
        if (a < n && !upSet.has(a)) { upSet.add(a); stk.push(a); }
        if (op !== 6) {
          const c = ir[o + 2];
          if (c < n && !upSet.has(c)) { upSet.add(c); stk.push(c); }
        }
      }
    }
    const q = [activeOp];
    while (q.length) {
      const cur = q.shift();
      for (let i = 0; i < n; i++) {
        const o = i * 8;
        const op = ir[o];
        if (op >= 2 && (ir[o + 1] === cur || (op !== 6 && ir[o + 2] === cur))) {
          if (!downSet.has(i)) { downSet.add(i); q.push(i); }
        }
      }
    }
  }

  // Draw lane frames
  for (let l = 0; l < 4; l++) {
    const lr = laneRects[l];
    const lm = laneMeta[l];
    const isPre = l === 1;
    ctx.fillStyle = isPre && laneGroups[1].length > 0 ? hexAlpha(PAL.ok, 0.06) : PAL.bed;
    ctx.fillRect(lr.x, lr.y, lr.w, lr.h);
    ctx.strokeStyle = isPre ? PAL.ok : lm.border;
    ctx.lineWidth = isPre && laneGroups[1].length > 0 ? 1.3 : 1;
    ctx.strokeRect(lr.x + 0.5, lr.y + 0.5, lr.w - 1, lr.h - 1);

    ctx.fillStyle = PAL.face;
    ctx.fillRect(lr.x + 1, lr.y + 1, lr.w - 2, laneHdrH);
    ctx.fillStyle = lm.col;
    ctx.fillRect(lr.x + 1, lr.y + 1, 2, laneHdrH);
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = lm.col;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lm.name, lr.x + 6, lr.y + laneHdrH * 0.5 + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`${laneGroups[l].length}`, lr.x + lr.w - 5, lr.y + laneHdrH * 0.5 + 1);

    if (isPre && laneGroups[1].length === 0) {
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(
        fitText(ctx, optMask & 8 ? "0 ops eligible" : "LICM disabled — enable to hoist loop invariants", lr.w - 12),
        lr.x + 6,
        lr.y + laneHdrH + (lr.h - laneHdrH) * 0.5
      );
    }
  }

  // Draw orthogonal def-use edges in the left routing channel
  let edgeSlot = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const op = ir[o];
    if (op < 2 || !opBoxByIdx[i]) continue;
    const dst = opBoxByIdx[i];
    const alive = ir[o + 5] !== 0;
    const deps = op === 6 ? [ir[o + 1]] : [ir[o + 1], ir[o + 2]];
    for (let d = 0; d < deps.length; d++) {
      const srcIdx = deps[d];
      const src = opBoxByIdx[srcIdx];
      if (!src) continue;
      const isUp = activeOp >= 0 && (i === activeOp || upSet.has(i)) && upSet.has(srcIdx);
      const isDown = activeOp >= 0 && (srcIdx === activeOp || downSet.has(srcIdx)) && downSet.has(i);
      const alpha = activeOp < 0
        ? (alive ? 0.34 : 0.12)
        : (isUp || isDown ? 0.96 : 0.06);
      const col = isUp ? PAL.warn : isDown ? PAL.info : (alive ? PAL.edge : PAL.rule);
      const width = isUp || isDown ? 1.5 : 1;
      const gx = irPlate.innerX + 6 + ((edgeSlot++ * 5) % Math.max(8, railW - 10));
      const y1 = src.y + src.h * 0.5;
      const y2 = dst.y + dst.h * 0.5;
      drawPolylineArrow(ctx, [
        [laneX, y1],
        [gx, y1],
        [gx, y2],
        [laneX, y2],
      ], { color: col, width, head: isUp || isDown ? 4.5 : 3.5, alpha });
    }
  }

  // Draw IR instruction strips
  for (const box of opHits) {
    const i = box.idx;
    const o = i * 8;
    const op = ir[o];
    const a = ir[o + 1];
    const c = ir[o + 2];
    const imm = irI[o + 4];
    const alive = ir[o + 5] !== 0;
    const flags = ir[o + 6];
    const isAct = i === activeOp;
    const isUp = upSet.has(i);
    const isDown = downSet.has(i);
    const rel = activeOp < 0 || isAct || isUp || isDown;

    const passTag = (flags & 4) ? "GVN"
      : (flags & 8) ? "ADCE"
      : (flags & 2) ? "SCCP"
      : (flags & 16) ? "LICM"
      : "";
    const tagCol = !alive ? PAL.fault
      : (flags & 16) ? PAL.ok
      : (flags & 2) ? PAL.info
      : PAL.secondary;

    ctx.save();
    ctx.globalAlpha = rel ? (alive ? 1 : 0.52) : 0.16;

    ctx.fillStyle = isAct ? PAL.raised
      : isUp ? hexAlpha(PAL.warn, 0.12)
      : isDown ? hexAlpha(PAL.info, 0.12)
      : !alive ? hexAlpha(PAL.fault, 0.06)
      : PAL.face;
    ctx.fillRect(box.x, box.y, box.w, box.h);

    ctx.strokeStyle = isAct ? PAL.signal
      : isUp ? PAL.warn
      : isDown ? PAL.info
      : (flags & 16) && alive ? hexAlpha(PAL.ok, 0.7)
      : !alive ? hexAlpha(PAL.fault, 0.4)
      : PAL.rule;
    ctx.lineWidth = isAct ? 1.4 : 1;
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);

    // Square status pip on left edge
    ctx.fillStyle = isAct ? PAL.signal : isUp ? PAL.warn : isDown ? PAL.info : (alive ? tagCol : PAL.fault);
    ctx.fillRect(box.x + 2, box.y + Math.max(2, Math.floor((box.h - 5) * 0.5)), 3, Math.min(6, box.h - 4));

    const rhs = op === 0 ? "PARAM x"
      : op === 1 ? `CONST ${imm}`
      : op === 6 ? `RET v${a}`
      : `${OPT_OPS[op]} v${a},v${c}`;
    const text = `v${String(i).padStart(2, "0")} = ${rhs}`;
    const tagReserve = passTag ? (compact ? 30 : 38) : 4;
    ctx.font = `${isAct ? 600 : 500} ${compact ? 7.8 : 8.6}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.ink : alive ? PAL.secondary : PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const clipped = fitText(ctx, text, box.w - 10 - tagReserve);
    const ty = box.y + box.h * 0.5 + 0.5;
    ctx.fillText(clipped, box.x + 8, ty);

    // Crisp strikethrough on eliminated/folded dead instructions
    if (!alive && clipped.length > 0) {
      const tw = ctx.measureText(clipped).width;
      ctx.strokeStyle = PAL.fault;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x + 8, px(ty));
      ctx.lineTo(box.x + 8 + tw, px(ty));
      ctx.stroke();
    }

    if (passTag && box.w > 78) {
      drawBadge(ctx, box.x + box.w - 2, box.y + Math.max(1, (box.h - 11) * 0.5), passTag, tagCol, PAL.bed, hexAlpha(tagCol, 0.7), Math.min(11, box.h - 2), "right");
    }
    ctx.restore();
  }

  // ---- RIGHT / BOTTOM PLATE: PASS IMPACT & EQUIVALENCE ----
  const sx = statPlate.innerX + 7;
  const sy = statPlate.innerY + 6;
  const sw = statPlate.innerW - 14;
  const sh = statPlate.innerH - 12;

  // 1. Before vs After horizontal bars (Static IR Ops + Dynamic Loop Steps)
  const bars = [
    { label: "STATIC IR OPS", before: data.before, after: data.after, pct: data.redPct, col: PAL.signal },
    { label: "DYNAMIC LOOP STEPS", before: data.bsteps, after: data.asteps, pct: data.stepPct, col: PAL.ok },
  ];
  const barBlockH = compact ? 32 : 46;
  for (let m = 0; m < 2; m++) {
    const by = sy + m * (barBlockH + (compact ? 4 : 6));
    const item = bars[m];
    const ratio = clamp(item.after / Math.max(1, item.before), 0.04, 1);

    ctx.font = `600 ${compact ? 7.8 : 8.4}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(item.label, sx, by);

    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`${item.before}→${item.after} (-${item.pct.toFixed(0)}%)`, sx + sw, by);

    const bh1 = compact ? 6 : 8;
    const bh2 = compact ? 8 : 11;
    const y1 = by + (compact ? 11 : 13);
    const y2 = y1 + bh1 + 3;

    // Before baseline bar
    ctx.fillStyle = PAL.raised;
    ctx.fillRect(sx, y1, sw, bh1);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(sx + 0.5, y1 + 0.5, sw - 1, bh1 - 1);

    // After optimized bar
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(sx, y2, sw, bh2);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(sx + 0.5, y2 + 0.5, sw - 1, bh2 - 1);
    const fillW = Math.max(6, Math.round((sw - 2) * ratio));
    ctx.fillStyle = item.col;
    ctx.fillRect(sx + 1, y2 + 1, fillW, bh2 - 2);
  }

  // 2. Active Pass Status Rows
  const passStartY = sy + 2 * (barBlockH + (compact ? 4 : 6)) + 4;
  const sealH = compact ? 20 : 24;
  const passAreaH = Math.max(36, sy + sh - sealH - 8 - passStartY);
  const pRowH = Math.min(compact ? 16 : 24, passAreaH / 4);
  const hitIndices = [1, 3, 5, 7];

  for (let p = 0; p < 4; p++) {
    const py = passStartY + p * pRowH;
    if (py + pRowH > sy + sh - sealH - 4) break;
    const on = Boolean(optMask & (1 << p));
    const hits = passStats[hitIndices[p]] || 0;
    const col = on ? (p === 3 ? PAL.ok : p === 0 ? PAL.info : PAL.signal) : PAL.muted;

    ctx.fillStyle = on ? PAL.face : PAL.bed;
    ctx.fillRect(sx, py, sw, Math.max(11, pRowH - 2));
    ctx.strokeStyle = on ? hexAlpha(col, 0.55) : PAL.rule;
    ctx.strokeRect(sx + 0.5, py + 0.5, sw - 1, Math.max(10, pRowH - 3));
    ctx.fillStyle = on ? col : PAL.rule;
    ctx.fillRect(sx, py, 3, Math.max(11, pRowH - 2));

    const midY = py + (pRowH - 2) * 0.5 + 0.5;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.fillStyle = on ? PAL.ink : PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(PASS_NAMES[p], sx + 7, midY);

    if (!compact && sw > 210) {
      ctx.font = `500 8px ${FONT_SANS}`;
      ctx.fillStyle = PAL.muted;
      ctx.fillText(fitText(ctx, PASS_DESC[p], sw - 118), sx + 64, midY);
    }

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillStyle = on ? col : PAL.muted;
    ctx.fillText(on ? `ON · ${hits}` : "OFF", sx + sw - 6, midY);
  }

  // Optional compact 8-input equivalence check readout if vertical room permits
  const afterPassY = passStartY + 4 * pRowH + 6;
  const eqAvail = sy + sh - sealH - 6 - afterPassY;
  if (!compact && eqAvail >= 38) {
    ctx.font = `600 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("ORACLE INPUTS (x=0..7)", sx, afterPassY);
    const cellW = Math.floor((sw - 4) * 0.5);
    const cellH = Math.min(14, Math.floor((eqAvail - 12) / 4));
    for (let i = 0; i < 8; i++) {
      const col = i < 4 ? 0 : 1;
      const row = i % 4;
      const cx = sx + col * (cellW + 4);
      const cy = afterPassY + 12 + row * cellH;
      const xv = eq[i * 4];
      const ob = eq[i * 4 + 1];
      const oa = eq[i * 4 + 2];
      const ok = ob === oa;
      ctx.font = `500 7.8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.info;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`x=${xv}`, cx, cy + cellH * 0.5);
      ctx.fillStyle = ok ? PAL.secondary : PAL.fault;
      ctx.textAlign = "right";
      ctx.fillText(fitText(ctx, `${oa} ${ok ? "EQ" : "ERR"}`, cellW - 26), cx + cellW - 2, cy + cellH * 0.5);
    }
  }

  // 3. Semantic Equivalence Seal
  const sealY = sy + sh - sealH;
  const eqCol = data.equiv ? PAL.ok : PAL.fault;
  ctx.fillStyle = hexAlpha(eqCol, 0.11);
  ctx.fillRect(sx, sealY, sw, sealH);
  ctx.strokeStyle = hexAlpha(eqCol, 0.72);
  ctx.strokeRect(sx + 0.5, sealY + 0.5, sw - 1, sealH - 1);
  ctx.fillStyle = eqCol;
  ctx.fillRect(sx, sealY, 3, sealH);
  ctx.font = `600 ${compact ? 8 : 8.6}px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(data.equiv ? "SEMANTIC EQUIV VERIFIED" : "SEMANTIC EQUIV MISMATCH", sx + sw * 0.5, sealY + sealH * 0.5 + 0.5);

  ctx.restore();
  return { opHits };
}

// =========================================================================
// STAGE 3: REGISTER ALLOCATION TIMELINE & CHAITIN-BRIGGS INTERFERENCE GRAPH
// =========================================================================
export function drawRegAllocStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 960));
  const H = Math.max(240, fin(h, 480));
  const data = unpackRaState(state);
  const { k, ints, press } = data;
  const n = 12;
  const ptr = getPointer(state);
  const compact = W < 580;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const playT = clamp(state?.playhead ?? state?.playT ?? state?.t ?? 10, 0, 31);
  const playSlot = Math.round(playT);
  const liveAtT = press[playSlot] || 0;

  const hh = drawHeaderBar(
    ctx,
    W,
    `REGISTER ALLOCATOR · K=${k} PHYSICAL REGISTERS`,
    `REGALLOC · K=${k}`,
    [
      { text: `K=${k}`, color: PAL.info, border: hexAlpha(PAL.info, 0.55) },
      { text: `LS:${data.lsSpills} GC:${data.gcSpills} SP`, color: data.gcSpills > 0 ? PAL.fault : PAL.ok },
      { text: `COAL ${data.coalesced}/3`, color: PAL.ok },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const topY = hh + pad;
  const availH = Math.max(120, H - topY - pad);
  const availW = Math.max(200, W - pad * 2);

  let leftRect, rightRect;
  if (compact) {
    const hTop = Math.floor((availH - gap) * 0.56);
    leftRect = { x: pad, y: topY, w: availW, h: hTop };
    rightRect = { x: pad, y: topY + hTop + gap, w: availW, h: availH - hTop - gap };
  } else {
    const wLeft = Math.floor((availW - gap) * 0.60);
    leftRect = { x: pad, y: topY, w: wLeft, h: availH };
    rightRect = { x: pad + wLeft + gap, y: topY, w: availW - wLeft - gap, h: availH };
  }

  const tlPlate = drawPlate(
    ctx, leftRect.x, leftRect.y, leftRect.w, leftRect.h,
    "12-INTERVAL LIVE-RANGE TIMELINE & PRESSURE",
    `t=${playSlot} · LIVE ${liveAtT}/${k}`,
    liveAtT > k ? PAL.fault : PAL.ok
  );
  const igPlate = drawPlate(
    ctx, rightRect.x, rightRect.y, rightRect.w, rightRect.h,
    "CHAITIN-BRIGGS INTERFERENCE & COMPARATOR",
    `PEAK ${data.maxP}`,
    PAL.warn
  );

  // Geometry for Left Plate: Live bars (top ~68%) + Pressure Bar Graph (bottom ~32%)
  const lblW = compact ? 26 : 34;
  const rightCodeW = compact ? 22 : 34;
  const plotX = tlPlate.innerX + lblW + 4;
  const plotW = Math.max(80, tlPlate.innerW - lblW - rightCodeW - 10);
  const topPad = 14;
  const botPad = 14;
  const midGap = 10;
  const bodyH = Math.max(80, tlPlate.innerH - topPad - botPad - midGap);
  const barsH = Math.floor(bodyH * 0.68);
  const pressH = Math.max(32, bodyH - barsH);
  const barsY = tlPlate.innerY + topPad;
  const pressY = barsY + barsH + midGap;

  const timelineRect = {
    x: ri(plotX),
    y: ri(barsY),
    w: ri(plotW),
    h: ri(barsH + midGap + pressH),
    minT: 0,
    maxT: 31,
  };

  // Precompute Interference Graph polygonal ring node hits (12-gon)
  const igX = igPlate.innerX + 6;
  const igY = igPlate.innerY + 4;
  const igW = igPlate.innerW - 12;
  const igH = igPlate.innerH - 8;
  const cmpH = compact ? 48 : 88;
  const ringAreaH = Math.max(70, igH - cmpH - 6);
  const ringCx = igX + igW * 0.5;
  const ringCy = igY + ringAreaH * 0.5;
  const ringRx = Math.max(28, Math.min(igW * 0.38, ringAreaH * 0.40));
  const ringRy = Math.max(24, Math.min(ringAreaH * 0.39, ringRx));
  const nodeSzW = compact ? 20 : 24;
  const nodeSzH = compact ? 13 : 16;

  const nodeHits = [];
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI * 0.5 + (i / n) * Math.PI * 2;
    const cx = ringCx + Math.cos(ang) * ringRx;
    const cy = ringCy + Math.sin(ang) * ringRy;
    nodeHits.push({
      idx: i,
      x: ri(cx - nodeSzW * 0.5),
      y: ri(cy - nodeSzH * 0.5),
      w: nodeSzW,
      h: nodeSzH,
      cx,
      cy,
    });
  }

  // Detect hovered/selected virtual register from either timeline row or interference node
  const rowH = barsH / n;
  let ptrVar = -1;
  if (ptr) {
    for (const nd of nodeHits) {
      if (inRect(ptr, nd)) { ptrVar = nd.idx; break; }
    }
    if (ptrVar < 0 && ptr.x >= tlPlate.innerX && ptr.x <= tlPlate.innerX + tlPlate.innerW && ptr.y >= barsY && ptr.y < barsY + barsH) {
      const idx = Math.floor((ptr.y - barsY) / rowH);
      if (idx >= 0 && idx < n) ptrVar = idx;
    }
  }
  const hovVar = Number.isInteger(state?.hoverVar) ? state.hoverVar
    : Number.isInteger(state?.hoverInt) ? state.hoverInt
    : ptrVar;
  const selVar = Number.isInteger(state?.selectedVar) ? state.selectedVar
    : Number.isInteger(state?.selectedInt) ? state.selectedInt
    : -1;
  const activeVar = hovVar >= 0 && hovVar < n ? hovVar : (selVar >= 0 && selVar < n ? selVar : -1);
  const activeInterf = activeVar >= 0 ? ints[activeVar * 12 + 6] : 0;
  const activePartner = activeVar >= 0 ? ints[activeVar * 12 + 7] : UNSET;

  // Vertical time grid ticks (0, 8, 16, 24, 31)
  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const tick of [0, 4, 8, 12, 16, 20, 24, 28, 31]) {
    const tx = plotX + (tick / 31) * plotW;
    ctx.strokeStyle = hexAlpha(PAL.rule, tick % 8 === 0 || tick === 31 ? 0.65 : 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(tx), barsY);
    ctx.lineTo(px(tx), pressY + pressH);
    ctx.stroke();
    if (!compact || tick % 8 === 0 || tick === 31) {
      ctx.fillStyle = PAL.muted;
      ctx.fillText(`t${tick}`, tx, pressY + pressH + 7);
    }
  }

  // Draw 12 horizontal live-range bars
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    const st = clamp(ints[o + 1], 0, 31);
    const en = clamp(ints[o + 2], st + 1, 31);
    const ls = ints[o + 4];
    const gc = ints[o + 5];
    const coal = ints[o + 8] !== 0;
    const ry = barsY + i * rowH;
    const isAct = i === activeVar;
    const isRel = activeVar < 0 || isAct || Boolean(activeInterf & (1 << i)) || i === activePartner;
    const liveNow = playSlot >= st && playSlot < en;

    ctx.save();
    ctx.globalAlpha = isRel ? 1 : 0.2;

    if (isAct || liveNow) {
      ctx.fillStyle = isAct ? hexAlpha(PAL.signal, 0.14) : hexAlpha(PAL.info, 0.05);
      ctx.fillRect(plotX, ry, plotW, rowH);
    }

    // Virtual register label
    ctx.font = `${isAct || liveNow ? 600 : 500} ${compact ? 7.6 : 8.4}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.signal : coal ? PAL.ok : liveNow ? PAL.ink : PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`v${i}`, tlPlate.innerX + 5, ry + rowH * 0.5 + 0.5);

    const bx = ri(plotX + (st / 31) * plotW);
    const bw = Math.max(8, ri(((en - st) / 31) * plotW));
    const bh = Math.max(7, Math.floor(rowH - 3));
    const by = ri(ry + (rowH - bh) * 0.5);

    const gcSpill = gc >= k || gc === UNSET;
    const lsSpill = ls >= k || ls === UNSET;
    const barCol = gcSpill ? PAL.fault : REG_PAL[gc % REG_PAL.length];

    if (gcSpill) {
      ctx.fillStyle = hexAlpha(PAL.fault, 0.24);
      ctx.fillRect(bx, by, bw, bh);
      drawHatchFill(ctx, bx + 1, by + 1, bw - 2, bh - 2, hexAlpha(PAL.fault, 0.72), 5);
    } else {
      ctx.fillStyle = hexAlpha(barCol, liveNow || isAct ? 0.88 : 0.62);
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.strokeStyle = isAct ? PAL.ink : barCol;
    ctx.lineWidth = isAct ? 1.4 : 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    // Compact register label inside bar
    if (bw >= 22 && bh >= 9) {
      ctx.font = `700 ${compact ? 7.2 : 8}px ${FONT_MONO}`;
      ctx.fillStyle = gcSpill ? PAL.ink : PAL.bed;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(gcSpill ? "SPILL" : `R${gc}`, bx + 3, by + bh * 0.5 + 0.5);
    }

    // Right column: compact LS vs GC code
    ctx.font = `500 ${compact ? 7.2 : 8}px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillStyle = gcSpill ? PAL.fault : lsSpill !== gcSpill ? PAL.warn : PAL.muted;
    ctx.fillText(gcSpill ? "SP" : `R${gc}`, tlPlate.innerX + tlPlate.innerW - 4, ry + rowH * 0.5 + 0.5);
    ctx.restore();
  }

  // Live Register Pressure Bar Graph underneath
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(plotX, pressY, plotW, pressH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(plotX + 0.5, pressY + 0.5, plotW - 1, pressH - 1);

  const maxP = Math.max(k + 2, data.maxP + 1, 7);
  const slotW = plotW / 32;
  for (let t = 0; t < 32; t++) {
    const pVal = press[t] || 0;
    const bh = Math.max(0, Math.round((pVal / maxP) * (pressH - 4)));
    const bx = ri(plotX + t * slotW);
    const bw = Math.max(2, Math.floor(slotW - 1));
    const over = pVal > k;
    ctx.fillStyle = t === playSlot ? PAL.signal : over ? PAL.fault : PAL.info;
    ctx.fillRect(bx, pressY + pressH - 1 - bh, bw, bh);
  }

  // Dashed K budget line on pressure bar graph
  const kLineY = pressY + pressH - 1 - (k / maxP) * (pressH - 4);
  ctx.save();
  ctx.strokeStyle = PAL.warn;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(plotX, px(kLineY));
  ctx.lineTo(plotX + plotW, px(kLineY));
  ctx.stroke();
  ctx.restore();

  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.warn;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`K=${k}`, plotX - 4, kLineY);
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText("P(t)", tlPlate.innerX + 5, pressY + 7);

  // Machined Square #ff713d Draggable Playhead
  const phX = plotX + (playT / 31) * plotW;
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px(phX), barsY - 2);
  ctx.lineTo(px(phX), pressY + pressH + 1);
  ctx.stroke();

  // Machined square cap at top
  const capW = 9;
  const capH = 7;
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(ri(phX - capW * 0.5), barsY - capH - 2, capW, capH);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(ri(phX - 1), barsY - capH, 2, 3);

  // Live count badge anchored safely inside plot bounds
  const phTxt = `t=${playSlot} LIVE=${liveAtT}/${k}`;
  ctx.font = `600 7.8px ${FONT_MONO}`;
  const phBadgeW = Math.ceil(ctx.measureText(phTxt).width) + 8;
  const phBadgeX = clamp(phX - phBadgeW * 0.5, plotX + 1, plotX + plotW - phBadgeW - 1);
  drawBadge(
    ctx,
    phBadgeX,
    barsY + barsH - 1,
    phTxt,
    liveAtT > k ? PAL.fault : PAL.signal,
    PAL.bed,
    PAL.signal,
    11
  );

  // ---- RIGHT / BOTTOM PLATE: CHAITIN-BRIGGS INTERFERENCE GRAPH & COMPARATOR ----
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(igX, igY, igW, ringAreaH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(igX + 0.5, igY + 0.5, igW - 1, ringAreaH - 1);

  // Interference edges + coalesced dashed edges
  for (let i = 0; i < n; i++) {
    const im = ints[i * 12 + 6];
    for (let j = i + 1; j < n; j++) {
      if (!(im & (1 << j))) continue;
      const inc = activeVar === i || activeVar === j;
      const alpha = activeVar < 0 ? 0.34 : inc ? 0.96 : 0.06;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = inc ? PAL.info : PAL.edge;
      ctx.lineWidth = inc ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(nodeHits[i].cx, nodeHits[i].cy);
      ctx.lineTo(nodeHits[j].cx, nodeHits[j].cy);
      ctx.stroke();
      ctx.restore();
    }
    const mp = ints[i * 12 + 7];
    if (mp < n && i < mp && ints[i * 12 + 8]) {
      const inc = activeVar < 0 || activeVar === i || activeVar === mp;
      ctx.save();
      ctx.globalAlpha = inc ? 0.9 : 0.14;
      ctx.strokeStyle = PAL.ok;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(nodeHits[i].cx, nodeHits[i].cy);
      ctx.lineTo(nodeHits[mp].cx, nodeHits[mp].cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Square virtual register nodes on 12-gon ring
  for (let i = 0; i < n; i++) {
    const nd = nodeHits[i];
    const gc = ints[i * 12 + 5];
    const isSpill = gc >= k || gc === UNSET;
    const col = isSpill ? PAL.fault : REG_PAL[gc % REG_PAL.length];
    const isAct = i === activeVar;
    const isRel = activeVar < 0 || isAct || Boolean(activeInterf & (1 << i)) || i === activePartner;

    ctx.save();
    ctx.globalAlpha = isRel ? 1 : 0.22;
    ctx.fillStyle = isAct ? PAL.signal : PAL.face;
    ctx.fillRect(nd.x, nd.y, nd.w, nd.h);
    ctx.strokeStyle = isAct ? PAL.ink : col;
    ctx.lineWidth = isAct ? 1.6 : 1.2;
    ctx.strokeRect(nd.x + 0.5, nd.y + 0.5, nd.w - 1, nd.h - 1);
    ctx.font = `600 ${compact ? 7.5 : 8.2}px ${FONT_MONO}`;
    ctx.fillStyle = isAct ? PAL.bed : col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`v${i}`, nd.cx, nd.cy + 0.5);
    ctx.restore();
  }

  // Linear Scan vs Graph Coloring Comparator Table
  const cmpY = igY + ringAreaH + 6;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(igX, cmpY, igW, cmpH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(igX + 0.5, cmpY + 0.5, igW - 1, cmpH - 1);

  const c1 = igX + 6;
  const c2 = igX + Math.floor(igW * 0.54);
  const c3 = igX + Math.floor(igW * 0.78);
  const hdrH = 14;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(igX + 1, cmpY + 1, igW - 2, hdrH);
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("ALLOCATOR METRIC", c1, cmpY + 8);
  ctx.fillText("LS", c2, cmpY + 8);
  ctx.fillText("GC", c3, cmpY + 8);

  const rows = compact
    ? [
        { k: "SPILLS / COAL", a: `${data.lsSpills} sp`, b: `${data.gcSpills} / ${data.coalesced}c`, ca: data.lsSpills ? PAL.fault : PAL.ok, cb: data.gcSpills ? PAL.fault : PAL.ok },
      ]
    : [
        { k: "SPILLS", a: String(data.lsSpills), b: String(data.gcSpills), ca: data.lsSpills ? PAL.fault : PAL.ok, cb: data.gcSpills ? PAL.fault : PAL.ok },
        { k: "COALESCED MOVES", a: "0 / 3", b: `${data.coalesced} / 3`, ca: PAL.muted, cb: PAL.ok },
        { k: "BUDGET / PEAK", a: `K=${k}`, b: `P=${data.maxP}`, ca: PAL.info, cb: data.maxP > k ? PAL.warn : PAL.ok },
      ];
  const trH = Math.min(18, (cmpH - hdrH - 18) / Math.max(1, rows.length));
  for (let r = 0; r < rows.length; r++) {
    const ry = cmpY + hdrH + 2 + r * trH;
    const item = rows[r];
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(item.k, c1, ry + trH * 0.5);
    ctx.font = `600 8.2px ${FONT_MONO}`;
    ctx.fillStyle = item.ca;
    ctx.fillText(item.a, c2, ry + trH * 0.5);
    ctx.fillStyle = item.cb;
    ctx.fillText(item.b, c3, ry + trH * 0.5);
  }

  // Focused interval status footer inside comparator
  const fY = cmpY + cmpH - 9;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillStyle = activeVar >= 0 ? PAL.signal : PAL.muted;
  const fTxt = activeVar >= 0
    ? `v${activeVar} [${ints[activeVar * 12 + 1]}..${ints[activeVar * 12 + 2]}] deg=${ints[activeVar * 12 + 9]} LS:${ints[activeVar * 12 + 4] < k ? "R" + ints[activeVar * 12 + 4] : "SP"} GC:${ints[activeVar * 12 + 5] < k ? "R" + ints[activeVar * 12 + 5] : "SP"}`
    : "Hover bar or node to inspect interference cone";
  ctx.fillText(fitText(ctx, fTxt, igW - 12), c1, fY);

  ctx.restore();
  return { timelineRect, nodeHits: nodeHits.map(({ idx, x, y, w: nw, h: nh }) => ({ idx, x, y, w: nw, h: nh })) };
}

// =========================================================================
// STAGE 4: INSTRUCTION SCHEDULING DAG, PIPELINE GANTT & BYTECODE VM
// =========================================================================
export function drawVmSchedStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 960));
  const H = Math.max(240, fin(h, 480));
  const data = unpackVmSchedState(state);
  const { dag, regs, prog, progI } = data;
  const ptr = getPointer(state);
  const compact = W < 580;

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `DAG SCHEDULER & BYTECODE VM · ${VM_PROGS[data.vmProg].toUpperCase()}`,
    `DAG + VM · ${VM_PROGS[data.vmProg].toUpperCase()}`,
    [
      { text: `${data.raSer}→${data.raSch}c (${data.raSpd.toFixed(2)}×)`, color: PAL.ok },
      { text: `R0=${data.vmRes}`, color: PAL.signal, border: hexAlpha(PAL.signal, 0.55) },
      { text: data.vmHalt ? "HALT" : `PC:${data.vmPc}`, color: data.vmHalt ? PAL.ok : PAL.info },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const topY = hh + pad;
  const availH = Math.max(120, H - topY - pad);
  const availW = Math.max(200, W - pad * 2);

  let dagRect, ganttRect, vmRect;
  if (compact) {
    const h1 = Math.floor((availH - gap * 2) * 0.40);
    const h2 = Math.floor((availH - gap * 2) * 0.25);
    dagRect = { x: pad, y: topY, w: availW, h: h1 };
    ganttRect = { x: pad, y: topY + h1 + gap, w: availW, h: h2 };
    vmRect = { x: pad, y: topY + h1 + h2 + gap * 2, w: availW, h: availH - h1 - h2 - gap * 2 };
  } else {
    const wLeft = Math.floor((availW - gap) * 0.55);
    const wRight = availW - wLeft - gap;
    const hTop = Math.floor((availH - gap) * 0.43);
    dagRect = { x: pad, y: topY, w: wLeft, h: availH };
    ganttRect = { x: pad + wLeft + gap, y: topY, w: wRight, h: hTop };
    vmRect = { x: pad + wLeft + gap, y: topY + hTop + gap, w: wRight, h: availH - hTop - gap };
  }

  const dagPlate = drawPlate(
    ctx, dagRect.x, dagRect.y, dagRect.w, dagRect.h,
    "10-NODE LATENCY-AWARE SCHEDULING DAG",
    `CP ${data.raSch}c`,
    PAL.signal
  );
  const ganttPlate = drawPlate(
    ctx, ganttRect.x, ganttRect.y, ganttRect.w, ganttRect.h,
    "SERIAL vs 2-WIDE SCHEDULED GANTT",
    `${data.raSer}→${data.raSch}c (${data.raSpd.toFixed(2)}×)`,
    PAL.ok
  );
  const vmPlate = drawPlate(
    ctx, vmRect.x, vmRect.y, vmRect.w, vmRect.h,
    "BYTECODE VM REGISTERS (R0..R15) & TCO SCOPE",
    `GAS ${data.vmGas}`,
    PAL.info
  );

  // ---- LEFT PLATE: 10-NODE SCHEDULING DAG ----
  // Compute topological layers & critical path membership
  const depth = new Array(10).fill(0);
  for (let pass = 0; pass < 10; pass++) {
    for (let i = 0; i < 10; i++) {
      const dm = dag[i * 8 + 3];
      for (let p = 0; p < 10; p++) {
        if (dm & (1 << p)) depth[i] = Math.max(depth[i], depth[p] + 1);
      }
    }
  }
  const maxLayer = Math.max(1, ...depth);
  const layers = Array.from({ length: maxLayer + 1 }, () => []);
  for (let i = 0; i < 10; i++) layers[depth[i]].push(i);

  // Earliest start & critical path detection
  const est = new Array(10).fill(0);
  const eft = new Array(10).fill(0);
  for (let lv = 0; lv <= maxLayer; lv++) {
    for (const i of layers[lv]) {
      const dm = dag[i * 8 + 3];
      let s = 0;
      for (let p = 0; p < 10; p++) if (dm & (1 << p)) s = Math.max(s, eft[p]);
      est[i] = s;
      eft[i] = s + Math.max(1, dag[i * 8 + 2] || 1);
    }
  }
  const maxEft = Math.max(1, ...eft);
  const lst = new Array(10).fill(maxEft);
  for (let lv = maxLayer; lv >= 0; lv--) {
    for (const i of layers[lv]) {
      let lft = maxEft;
      let hasOut = false;
      for (let c = 0; c < 10; c++) {
        if (dag[c * 8 + 3] & (1 << i)) {
          lft = Math.min(lft, lst[c]);
          hasOut = true;
        }
      }
      if (!hasOut) lft = maxEft;
      lst[i] = lft - Math.max(1, dag[i * 8 + 2] || 1);
    }
  }
  const isCrit = Array.from({ length: 10 }, (_, i) => Math.abs(est[i] - lst[i]) < 0.01);

  const dPlotX = dagPlate.innerX + 8;
  const dPlotY = dagPlate.innerY + 8;
  const dPlotW = Math.max(100, dagPlate.innerW - 16);
  const dPlotH = Math.max(70, dagPlate.innerH - (compact ? 22 : 28));

  drawGrid(ctx, dPlotX, dPlotY, dPlotW, dPlotH, 6, maxLayer + 1);

  const maxPerLayer = Math.max(1, ...layers.map((l) => l.length));
  const nodeW = clamp(Math.floor(dPlotW / maxPerLayer - (compact ? 8 : 14)), compact ? 58 : 74, compact ? 76 : 112);
  const nodeH = clamp(Math.floor(dPlotH / (maxLayer + 1) - (compact ? 10 : 18)), compact ? 18 : 26, compact ? 24 : 38);

  const dagHits = new Array(10);
  for (let lv = 0; lv <= maxLayer; lv++) {
    const row = layers[lv];
    const cy = dPlotY + (lv + 0.5) * (dPlotH / (maxLayer + 1));
    for (let k = 0; k < row.length; k++) {
      const idx = row[k];
      const cx = dPlotX + (k + 0.5) * (dPlotW / row.length);
      dagHits[idx] = {
        idx,
        name: DAG_NAMES[idx] || `N${idx}`,
        x: ri(cx - nodeW * 0.5),
        y: ri(cy - nodeH * 0.5),
        w: nodeW,
        h: nodeH,
      };
    }
  }

  let ptrDag = -1;
  if (ptr) {
    for (const hBox of dagHits) {
      if (inRect(ptr, hBox)) { ptrDag = hBox.idx; break; }
    }
  }
  const hovDag = Number.isInteger(state?.hoverDag) && state.hoverDag >= 0 && state.hoverDag < 10 ? state.hoverDag : ptrDag;
  const selDag = Number.isInteger(state?.selectedDag) && state.selectedDag >= 0 && state.selectedDag < 10 ? state.selectedDag : -1;
  const activeDag = hovDag >= 0 ? hovDag : selDag;

  const dagUp = new Set();
  const dagDown = new Set();
  if (activeDag >= 0) {
    const stk = [activeDag];
    while (stk.length) {
      const cur = stk.pop();
      const dm = dag[cur * 8 + 3];
      for (let p = 0; p < 10; p++) if ((dm & (1 << p)) && !dagUp.has(p)) { dagUp.add(p); stk.push(p); }
    }
    const q = [activeDag];
    while (q.length) {
      const cur = q.shift();
      for (let c = 0; c < 10; c++) if ((dag[c * 8 + 3] & (1 << cur)) && !dagDown.has(c)) { dagDown.add(c); q.push(c); }
    }
  }

  // Orthogonal dependency edges with cycle-latency tags
  for (let i = 0; i < 10; i++) {
    const dm = dag[i * 8 + 3];
    const r2 = dagHits[i];
    for (let p = 0; p < 10; p++) {
      if (!(dm & (1 << p))) continue;
      const r1 = dagHits[p];
      const lat = Math.max(1, dag[p * 8 + 2] || 1);
      const critEdge = isCrit[p] && isCrit[i] && eft[p] === est[i];
      const upEdge = activeDag >= 0 && (i === activeDag || dagUp.has(i)) && dagUp.has(p);
      const downEdge = activeDag >= 0 && (p === activeDag || dagDown.has(p)) && dagDown.has(i);
      const col = upEdge ? PAL.warn : downEdge ? PAL.info : critEdge ? PAL.signal : PAL.edge;
      const alpha = activeDag < 0 ? (critEdge ? 0.96 : 0.65) : (upEdge || downEdge ? 1 : 0.12);
      const width = critEdge || upEdge || downEdge ? 1.6 : 1.1;

      const x1 = r1.x + r1.w * 0.5;
      const y1 = r1.y + r1.h;
      const x2 = r2.x + r2.w * 0.5;
      const y2 = r2.y;
      const midY = ri(y1 + (y2 - y1) * 0.52);

      drawPolylineArrow(ctx, [[x1, y1], [x1, midY], [x2, midY], [x2, y2]], { color: col, width, head: 5, alpha });

      if (!compact && alpha > 0.45) {
        const lx = ri((x1 + x2) * 0.5);
        ctx.font = `600 7.4px ${FONT_MONO}`;
        ctx.fillStyle = PAL.bed;
        ctx.fillRect(lx - 8, midY - 5, 16, 10);
        ctx.fillStyle = critEdge ? PAL.signal : PAL.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${lat}c`, lx, midY);
      }
    }
  }

  // Draw 10 DAG nodes
  for (let i = 0; i < 10; i++) {
    const nd = dagHits[i];
    const lat = Math.max(1, dag[i * 8 + 2] || 1);
    const cyc = dag[i * 8 + 6];
    const pipe = dag[i * 8 + 7] & 1;
    const isAct = i === activeDag;
    const isUp = dagUp.has(i);
    const isDown = dagDown.has(i);
    const rel = activeDag < 0 || isAct || isUp || isDown;

    ctx.save();
    ctx.globalAlpha = rel ? 1 : 0.2;
    ctx.fillStyle = isAct ? PAL.raised : PAL.face;
    ctx.fillRect(nd.x, nd.y, nd.w, nd.h);

    const border = isAct ? PAL.signal : isUp ? PAL.warn : isDown ? PAL.info : isCrit[i] ? PAL.signal : PAL.rule;
    ctx.strokeStyle = border;
    ctx.lineWidth = isAct || isCrit[i] ? 1.5 : 1;
    ctx.strokeRect(nd.x + 0.5, nd.y + 0.5, nd.w - 1, nd.h - 1);

    if (isCrit[i] || isAct) {
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(nd.x + 1, nd.y + 1, 2, nd.h - 2);
    }

    ctx.font = `600 ${compact ? 7.8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = isAct || isCrit[i] ? PAL.ink : PAL.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const topLineY = nd.h >= 28 ? nd.y + 10 : nd.y + nd.h * 0.5 + 0.5;
    ctx.fillText(fitText(ctx, nd.name, nd.w - 8), nd.x + 5, topLineY);

    if (nd.h >= 28) {
      ctx.font = `500 7.6px ${FONT_MONO}`;
      ctx.fillStyle = isCrit[i] ? PAL.signal : PAL.muted;
      ctx.fillText(cyc === UNSET ? `${lat}c` : `c${cyc} P${pipe} · ${lat}c`, nd.x + 5, nd.y + nd.h - 8);
    }
    ctx.restore();
  }

  // DAG Footer Legend
  const dLegY = dagPlate.innerY + dagPlate.innerH - 8;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.signal;
  ctx.fillText("■ CRITICAL PATH", dPlotX, dLegY);
  ctx.fillStyle = PAL.edge;
  ctx.fillText("→ DEP (LATENCY)", dPlotX + 94, dLegY);

  // ---- RIGHT TOP PLATE: SERIAL vs SCHEDULED PIPELINE GANTT ----
  const gx = ganttPlate.innerX + 6;
  const gy = ganttPlate.innerY + 5;
  const gw = ganttPlate.innerW - 12;
  const gh = ganttPlate.innerH - 10;
  const maxCycle = Math.max(data.raSer, data.raSch + 1, 10);
  const gLblW = compact ? 36 : 46;
  const barX = gx + gLblW;
  const barW = Math.max(60, gw - gLblW - 4);
  const axisH = 12;
  const tracksH = Math.max(36, gh - axisH - 4);
  const trGap = 4;
  const trH = Math.max(10, (tracksH - trGap * 2) / 3);

  const schedRect = { x: ri(barX), y: ri(gy), w: ri(barW), h: ri(tracksH), maxCycle };

  // Cycle tick lines
  ctx.font = `500 7.4px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tickStep = maxCycle > 18 ? 4 : 2;
  for (let c = 0; c <= maxCycle; c += tickStep) {
    const tx = barX + (c / maxCycle) * barW;
    ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
    ctx.beginPath();
    ctx.moveTo(px(tx), gy);
    ctx.lineTo(px(tx), gy + tracksH);
    ctx.stroke();
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`c${c}`, tx, gy + tracksH + 6);
  }

  // Row 0: Serial 1-Wide Baseline
  const r0Y = gy;
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("SERIAL", gx, r0Y + trH * 0.5);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(barX, r0Y, barW, trH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(barX + 0.5, r0Y + 0.5, barW - 1, trH - 1);
  const serW = Math.max(8, Math.round((data.raSer / maxCycle) * (barW - 2)));
  ctx.fillStyle = hexAlpha(PAL.edge, 0.45);
  ctx.fillRect(barX + 1, r0Y + 1, serW, trH - 2);
  ctx.fillStyle = PAL.secondary;
  ctx.font = `600 7.8px ${FONT_MONO}`;
  ctx.fillText(`${data.raSer}c SERIAL BASELINE`, barX + 5, r0Y + trH * 0.5 + 0.5);

  // Rows 1 & 2: Pipe 0 & Pipe 1 Scheduled Gantt
  for (let p = 0; p < 2; p++) {
    const py = gy + (p + 1) * (trH + trGap);
    ctx.font = `600 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.info;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`PIPE ${p}`, gx, py + trH * 0.5);
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(barX, py, barW, trH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(barX + 0.5, py + 0.5, barW - 1, trH - 1);
  }

  // Place scheduled ops into Pipe 0 / Pipe 1 with 2 sub-lanes when pipelined ops overlap
  const pipeTrackEnd = [[-1, -1], [-1, -1]];
  const order = Array.from({ length: 10 }, (_, idx) => idx).sort((a, b) => dag[a * 8 + 6] - dag[b * 8 + 6]);
  for (const i of order) {
    const o = i * 8;
    const lat = Math.max(1, dag[o + 2] || 1);
    const cyc = dag[o + 6];
    const pipe = dag[o + 7] & 1;
    if (cyc === UNSET) continue;
    const tracks = pipeTrackEnd[pipe];
    const sub = tracks[0] <= cyc ? 0 : (tracks[1] <= cyc ? 1 : (tracks[0] <= tracks[1] ? 0 : 1));
    tracks[sub] = cyc + lat;

    const pyBase = gy + (pipe + 1) * (trH + trGap);
    const subH = Math.max(4, (trH - 3) * 0.5);
    const oy = pyBase + 1 + sub * (subH + 1);
    const ox = barX + (cyc / maxCycle) * barW;
    const ow = Math.max(4, (lat / maxCycle) * barW - 1);
    const col = i === activeDag ? PAL.focus : isCrit[i] ? PAL.signal : PAL.info;

    ctx.fillStyle = hexAlpha(col, i === activeDag ? 0.95 : 0.72);
    ctx.fillRect(ri(ox), ri(oy), Math.max(3, ri(ow)), Math.max(4, ri(subH)));
    ctx.strokeStyle = col;
    ctx.strokeRect(ri(ox) + 0.5, ri(oy) + 0.5, Math.max(2, ri(ow) - 1), Math.max(3, ri(subH) - 1));
  }

  // Scheduled finish marker line
  const schX = barX + (data.raSch / maxCycle) * barW;
  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px(schX), gy + trH + trGap);
  ctx.lineTo(px(schX), gy + tracksH);
  ctx.stroke();
  if (barX + barW - schX > 46) {
    drawBadge(ctx, schX + 4, gy + trH + trGap + 2, `-${data.raSer - data.raSch}c · ${data.raSpd.toFixed(2)}×`, PAL.ok, PAL.bed, PAL.ok, 12);
  }

  // Optional DAG cycle playhead
  if (Number.isFinite(state?.dagCycle)) {
    const cx = barX + (clamp(state.dagCycle, 0, maxCycle) / maxCycle) * barW;
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px(cx), gy);
    ctx.lineTo(px(cx), gy + tracksH);
    ctx.stroke();
  }

  // ---- RIGHT BOTTOM PLATE: BYTECODE VM REGISTER BANK & CALL-STACK DEPTH SCOPE ----
  const vx = vmPlate.innerX + 6;
  const vy = vmPlate.innerY + 5;
  const vw = vmPlate.innerW - 12;
  const vh = vmPlate.innerH - 10;

  // Active PC opcode readout strip
  const pcBarH = 16;
  const curPc = clamp(data.vmPc, 0, Math.max(0, data.vmNinstr - 1));
  const po = curPc * 4;
  const curOp = prog[po] || 0;
  const curRd = prog[po + 1] || 0;
  const curRa = prog[po + 2] || 0;
  const curImm = progI[po + 3] || 0;
  const mn = VM_OPS[curOp] || `OP${curOp}`;
  const args = (curOp === 0 || curOp === 14) ? ""
    : curOp === 1 ? `r${curRd}, #${curImm}`
    : curOp === 2 ? `r${curRd}, r${curRa}`
    : (curOp === 12 || curOp === 13 || curOp === 15) ? `@${curImm}`
    : curOp === 9 ? `r${curRa}, @${curImm}`
    : curOp === 11 ? `r${curRd}, r${curRa}, @${curImm}`
    : (curOp === 7 || curOp === 8) ? `r${curRd}, r${curRa}, #${curImm}`
    : `r${curRd}, r${curRa}, r${curImm}`;
  const writesRd = [1, 2, 3, 4, 5, 7, 8, 16].includes(curOp);

  ctx.fillStyle = PAL.face;
  ctx.fillRect(vx, vy, vw, pcBarH);
  ctx.strokeStyle = data.vmHalt ? PAL.ok : PAL.signal;
  ctx.strokeRect(vx + 0.5, vy + 0.5, vw - 1, pcBarH - 1);
  ctx.fillStyle = data.vmHalt ? PAL.ok : PAL.signal;
  ctx.fillRect(vx, vy, 3, pcBarH);

  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, `PC ${String(curPc).padStart(2, "0")} · ${mn} ${args}`, vw - 76), vx + 7, vy + pcBarH * 0.5 + 0.5);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.ok;
  ctx.fillText(`RES ${data.vmRes}`, vx + vw - 6, vy + pcBarH * 0.5 + 0.5);

  // 4x4 Register Bank (r0..r15)
  const tcoH = compact ? 24 : 34;
  const regY = vy + pcBarH + 5;
  const regH = Math.max(44, vh - pcBarH - tcoH - 10);
  const cols = 4;
  const rows = 4;
  const cGap = 3;
  const cw = (vw - cGap * (cols - 1)) / cols;
  const ch = (regH - cGap * (rows - 1)) / rows;
  const prevRegs = state && state.prevRegs;

  for (let r = 0; r < 16; r++) {
    const col = r % cols;
    const row = Math.floor(r / cols);
    const rx = ri(vx + col * (cw + cGap));
    const ry = ri(regY + row * (ch + cGap));
    const rw = Math.max(20, ri(cw));
    const rh = Math.max(10, ri(ch));
    const val = regs[r] || 0;
    const written = (writesRd && r === curRd) || (prevRegs && prevRegs[r] !== undefined && prevRegs[r] !== val);
    const isR0 = r === 0;

    ctx.fillStyle = written ? hexAlpha(PAL.signal, 0.2)
      : isR0 ? hexAlpha(PAL.ok, 0.12)
      : val !== 0 ? PAL.face : PAL.bed;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = written ? PAL.signal : isR0 ? PAL.ok : val !== 0 ? PAL.edge : PAL.rule;
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    const midY = ry + rh * 0.5 + 0.5;
    ctx.font = `600 ${compact ? 7.2 : 8}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = written ? PAL.signal : isR0 ? PAL.ok : PAL.muted;
    ctx.fillText(`r${r}`, rx + 4, midY);

    ctx.textAlign = "right";
    ctx.fillStyle = written ? PAL.ink : val !== 0 ? PAL.ink : PAL.muted;
    ctx.fillText(fitText(ctx, String(val), rw - 20), rx + rw - 4, midY);
  }

  // Call-Stack Depth Scope & O(1) TCO Proof Bar
  const tcoY = regY + regH + 5;
  const tcoProven = data.vmTail > 0 && data.vmMaxD <= 2;
  const tcoCol = tcoProven ? PAL.ok : PAL.info;

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(vx, tcoY, vw, tcoH);
  ctx.strokeStyle = hexAlpha(tcoCol, 0.65);
  ctx.strokeRect(vx + 0.5, tcoY + 0.5, vw - 1, tcoH - 1);
  ctx.fillStyle = tcoCol;
  ctx.fillRect(vx, tcoY, 3, tcoH);

  ctx.font = `600 ${compact ? 7.6 : 8.2}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const topTcoY = compact ? tcoY + tcoH * 0.5 + 0.5 : tcoY + 10;
  ctx.fillText(
    fitText(ctx, `STACK DEPTH ${data.vmDepth}/${data.vmMaxD} · TCO ${data.vmTail}`, vw - 86),
    vx + 7,
    topTcoY
  );
  drawBadge(
    ctx,
    vx + vw - 4,
    compact ? tcoY + Math.max(2, (tcoH - 13) * 0.5) : tcoY + 4,
    tcoProven ? "O(1) TCO" : `MAX D${data.vmMaxD}`,
    tcoCol,
    PAL.bed,
    tcoCol,
    12,
    "right"
  );

  if (!compact && tcoH >= 28) {
    // 16-slot stack depth gauge proving constant O(1) frame usage
    const barY = tcoY + 21;
    const barH = 8;
    const cells = 16;
    const stepW = (vw - 14) / cells;
    for (let s = 0; s < cells; s++) {
      const sx = ri(vx + 7 + s * stepW);
      const sw = Math.max(2, Math.floor(stepW - 2));
      const used = s < Math.max(1, data.vmMaxD);
      ctx.fillStyle = used ? tcoCol : PAL.face;
      ctx.fillRect(sx, barY, sw, barH);
      ctx.strokeStyle = used ? tcoCol : PAL.rule;
      ctx.strokeRect(sx + 0.5, barY + 0.5, sw - 1, barH - 1);
    }
  }

  ctx.restore();
  return { dagHits, schedRect };
}
