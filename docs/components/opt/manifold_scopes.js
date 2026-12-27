// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Convex, Conic, Integer & Network Optimization Drafting Scopes
// Zero-dependency ES2022 · 0px square geometry · Local fonts only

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

const FONT_COND = '"IBM Plex Sans Condensed", "Inter"';
const FONT_SANS = '"Inter", "IBM Plex Sans Condensed"';
const FONT_MONO = '"JetBrains Mono", "Inter"';

const NODE_NAMES = ["S", "N1", "N2", "N3", "N4", "N5", "N6", "T"];
const NODE_ROLES = ["SRC", "HUB", "HUB", "HUB", "HUB", "HUB", "HUB", "SNK"];
const NODE_POS_2D = [
  [0.09, 0.50],
  [0.36, 0.21],
  [0.36, 0.50],
  [0.36, 0.79],
  [0.64, 0.21],
  [0.64, 0.50],
  [0.64, 0.79],
  [0.91, 0.50],
];

// Calibrated Field Signals thermal LUT (obsidian -> slate -> steel-ice -> amber -> rust-orange)
const FIELD_STOPS = [
  [0.00, 5, 6, 7],
  [0.20, 15, 24, 34],
  [0.44, 34, 68, 90],
  [0.68, 114, 162, 182],
  [0.86, 206, 162, 86],
  [1.00, 232, 102, 54],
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
  const f = (t - s0[0]) / Math.max(1e-6, s1[0] - s0[0]);
  const r = Math.round(s0[1] + (s1[1] - s0[1]) * f);
  const g = Math.round(s0[2] + (s1[2] - s0[2]) * f);
  const b = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  FIELD_LUT[i] = `rgb(${r},${g},${b})`;
}

// Deterministic solver snapshots matching initial solver state (zero-dependency fallback)
const FALLBACK_IPM_WALL = [
  0.762, 0.35, 0.544, 0.34,
  -0.38, 0.839, 0.39, 1.15,
  0.766, 0.372, 0.564, 1.35,
  2.2, 1.45, 2.55, 6,
];
const FALLBACK_IPM_PATH = [
  -1.0572, -0.78, -0.978, 1.0941,
  0.3547, -0.0947, 0.1601, 0.7512,
  0.2259, 0.1573, 0.1984, 0.0207,
  0.2193, 0.1767, 0.2036, 0.0003,
  0.2193, 0.177, 0.2037, 2.4e-6,
  0.2193, 0.177, 0.2037, 4.1e-8,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
  0.2193, 0.177, 0.2037, 5.9e-10,
];
const FALLBACK_CONE_GEOM = [
  1.22, 0.36, 0.635, 1.376,
  0.77, 0.868, 0.401, 0.718,
  0.451, -0.508, 0.235, 0,
  0.851, 0.974, 0.474, 1.25,
];
const FALLBACK_CONE_TRAJ = [
  0.7783, 0.8595, 0.3645, 0.6118,
  0.821, 0.9346, 0.4466, 0.1517,
  0.8423, 0.9635, 0.4679, 0.0273,
  0.8487, 0.9715, 0.4729, 0.0048,
  0.8503, 0.9733, 0.4738, 0.001,
  0.8506, 0.9737, 0.4739, 0.0003,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
  0.8507, 0.9738, 0.4739, 0.0001,
];
const FALLBACK_MIP_VERTS = [
  -0.061, 0.456, 0.476, 8.109,
  0, -1, 1, 6.608,
  0.527, 0, 0.173, 7.966,
  2.332, 1.898, 2.138, 3.72,
];
const FALLBACK_MIP_PLANES = [
  0.67, 0.495, 0.553, 0.449,
  0.443, 0.837, 0.321, 0.507,
  0.284, 0.351, 0.892, 0.568,
  0.844, 0.25, 0.475, 0.574,
  0.389, 0.482, 0.785, 0.341,
  0.527, 0.729, 0.436, 0.353,
  0, 1, 0, 9,
  4, 2, 14, 15,
];
const FALLBACK_MIP_LATTICE = [
  -1, -1, -1, 1, -1, -1, 0, 1, -1, -1, 1, 1,
  -1, 0, -1, 1, -1, 0, 0, 1, -1, 0, 1, 0,
  -1, 1, -1, 1, -1, 1, 0, 1, -1, 1, 1, 0,
  0, -1, -1, 1, 0, -1, 0, 1, 0, -1, 1, 3,
  0, 0, -1, 1, 0, 0, 0, 1, 0, 0, 1, 0,
  0, 1, -1, 0, 0, 1, 0, 0, 0, 1, 1, 0,
  1, -1, -1, 1, 1, -1, 0, 0, 1, -1, 1, 0,
  1, 0, -1, 1, 1, 0, 0, 0, 1, 0, 1, 0,
  1, 1, -1, 0, 1, 1, 0, 0, 1, 1, 1, 0,
];
const FALLBACK_FLOW_NODES = [
  -1.68, 0, 0, 0,
  -0.58, 0.892, 0.15, 0.326,
  -0.58, -0.468, 0.88, 0.39,
  -0.58, -0.477, -0.88, 0.333,
  0.58, 0.535, 0.78, 0.718,
  0.58, 0.521, -0.78, 0.629,
  0.58, -0.89, -0.1, 0.689,
  1.68, 0, 0, 1,
];
const FALLBACK_FLOW_EDGES = [
  0, 1, 0.8, 1.94, 0, 2, 0.8, 2.32, 0, 3, 0.2, 1.98, 1, 4, 1, 1.59,
  1, 5, 0, 2.69, 2, 4, 0, 2.32, 2, 6, 1, 1.33, 3, 5, 0.25, 1.76,
  3, 6, 0, 2.96, 1, 2, 0, 0.94, 5, 4, 0, 0.77, 4, 7, 0.8, 1.68,
  5, 7, 0.2, 2.21, 6, 7, 0.8, 1.85,
];
const FALLBACK_FLOW_ASSIGN = [
  0, 0, 2.19, 7.84,
  1, 1, 2.01, 7.84,
  2, 2, 1.78, 7.84,
  3, 3, 1.86, 7.84,
];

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
  return FIELD_LUT[clamp(Math.round(clamp(t, 0, 1) * 255), 0, 255)];
}

function fmtSci(v) {
  const n = fin(v, 0);
  const a = Math.abs(n);
  if (a === 0) return "0.0e+0";
  if (a < 0.01 || a >= 1000) return n.toExponential(1);
  return n.toFixed(3);
}

function getCam(state) {
  const c = state && state.cam;
  return {
    x: fin(c && c.x, 0),
    y: fin(c && c.y, 0),
    zoom: clamp(fin(c && c.zoom, 1), 0.35, 6),
  };
}

function getPointer(state) {
  const p = state && (state.pointer || state.hover || state.ptr || state.mouse);
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  if (p.inside === false) return null;
  return { x: p.x, y: p.y };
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

function resolveWasm(state) {
  const w = state && state.wasm;
  if (!w || !w.memory || typeof w.get_buf_ptr !== "function") return null;
  const buf = w.memory.buffer;
  const f32 = state.memF32 && state.memF32.buffer === buf ? state.memF32 : new Float32Array(buf);
  const p = state.ptrs || {
    ipmPath: w.get_buf_ptr(0) >> 2,
    ipmWall: w.get_buf_ptr(1) >> 2,
    coneGeom: w.get_buf_ptr(2) >> 2,
    coneTraj: w.get_buf_ptr(3) >> 2,
    mipVerts: w.get_buf_ptr(4) >> 2,
    mipPlanes: w.get_buf_ptr(5) >> 2,
    mipLattice: w.get_buf_ptr(6) >> 2,
    flowNodes: w.get_buf_ptr(7) >> 2,
    flowEdges: w.get_buf_ptr(8) >> 2,
    flowAssign: w.get_buf_ptr(9) >> 2,
  };
  return { w, f32, p };
}

function sliceF32(f32, off, len, fb) {
  if (!f32 || !Number.isFinite(off) || off < 0 || off + len > f32.length) return fb;
  const out = new Array(len);
  for (let i = 0; i < len; i++) out[i] = fin(f32[off + i], fb[i] || 0);
  return out;
}

// ============================================================================
// CORE DRAFTING PRIMITIVES (STRICT 0PX SQUARE GEOMETRY)
// ============================================================================
function computeStageLayout(w, h) {
  const W = Math.max(240, fin(w, 1280));
  const H = Math.max(220, fin(h, 660));
  const hh = 24;
  const stacked = W < 600;
  const pad = stacked ? 6 : 8;
  const gap = stacked ? 6 : 8;
  const y0 = hh + pad;
  const availW = Math.max(120, W - pad * 2);
  const availH = Math.max(120, H - y0 - pad);

  if (stacked) {
    const mainH = Math.round(availH * 0.55);
    const sideH = Math.max(96, availH - mainH - gap);
    return {
      W,
      H,
      hh,
      stacked,
      mainRect: { x: pad, y: y0, w: availW, h: mainH },
      sideRect: { x: pad, y: y0 + mainH + gap, w: availW, h: sideH },
    };
  }
  const sideW = clamp(Math.round(availW * 0.31), 232, 376);
  const mainW = Math.max(220, availW - sideW - gap);
  return {
    W,
    H,
    hh,
    stacked,
    mainRect: { x: pad, y: y0, w: mainW, h: availH },
    sideRect: { x: pad + mainW + gap, y: y0, w: sideW, h: availH },
  };
}

function paintBed(ctx, w, h) {
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, fin(w, 1), fin(h, 1));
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
  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);

  let rx = w - 6;
  ctx.font = `500 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(narrow ? 104 : 204, Math.min(titleW + 18, w * 0.56)));
  const placed = [];
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
    if (rx - bw < minLeft) break;
    const bx = Math.round(rx - bw);
    placed.push({ b, bx, bw });
    rx = bx - 5;
  }

  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(36, rx - 14)), 10, hh * 0.5 + 0.5);

  ctx.font = `500 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  for (const { b, bx, bw } of placed) {
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(bx, 4, bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, 4.5, bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, bx + bw * 0.5, hh * 0.5 + 0.5);
  }
  return hh;
}

function drawPlate(ctx, rect, title, rightText = "", accent = PAL.signal, rightColor = PAL.muted) {
  const rx = Math.round(fin(rect.x));
  const ry = Math.round(fin(rect.y));
  const rw = Math.max(16, Math.round(fin(rect.w, 16)));
  const rh = Math.max(16, Math.round(fin(rect.h, 16)));

  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = 20;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(rx + 1, ry + 1, rw - 2, th);
  ctx.fillStyle = accent;
  ctx.fillRect(rx, ry, rw, 2);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(rx + 1, ry + th + 0.5);
  ctx.lineTo(rx + rw - 1, ry + th + 0.5);
  ctx.stroke();

  ctx.textBaseline = "middle";
  let rightW = 0;
  let showRight = false;
  if (rightText && rw >= 142) {
    ctx.font = `500 8.2px ${FONT_MONO}`;
    rightW = Math.ceil(ctx.measureText(rightText).width);
    if (rightW < rw * 0.48) showRight = true;
  }
  ctx.font = `600 9.4px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.fillText(fitText(ctx, title, Math.max(24, rw - 16 - (showRight ? rightW + 10 : 0))), rx + 8, ry + th * 0.5 + 1);

  if (showRight) {
    ctx.font = `500 8.2px ${FONT_MONO}`;
    ctx.fillStyle = rightColor;
    ctx.textAlign = "right";
    ctx.fillText(rightText, rx + rw - 7, ry + th * 0.5 + 1);
  }

  return {
    x: rx + 1,
    y: ry + th + 1,
    w: Math.max(8, rw - 2),
    h: Math.max(8, rh - th - 2),
  };
}

function drawGraticule(ctx, r, cols, rows) {
  ctx.save();
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.42);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < cols; i++) {
    const gx = px(r.x + (i / cols) * r.w);
    ctx.moveTo(gx, r.y);
    ctx.lineTo(gx, r.y + r.h);
  }
  for (let j = 1; j < rows; j++) {
    const gy = px(r.y + (j / rows) * r.h);
    ctx.moveTo(r.x, gy);
    ctx.lineTo(r.x + r.w, gy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPolyEllipse(ctx, cx, cy, rx, ry, sides = 48) {
  if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx <= 0.5 || ry <= 0.5) return;
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const vx = fin(cx + Math.cos(a) * rx);
    const vy = fin(cy + Math.sin(a) * ry);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawPolyCircle(ctx, cx, cy, r, sides = 32, dashed = false) {
  if (!Number.isFinite(r) || r <= 0.5) return;
  ctx.save();
  if (dashed) ctx.setLineDash([3, 3]);
  drawPolyEllipse(ctx, cx, cy, r, r, sides);
  if (dashed) ctx.setLineDash([]);
  ctx.restore();
}

function clipPolyHalfPlane(poly, a, b, c) {
  if (!poly.length) return [];
  const out = [];
  const evalPt = (p) => a * p[0] + b * p[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const d1 = evalPt(p1);
    const d2 = evalPt(p2);
    const in1 = d1 <= 1e-6;
    const in2 = d2 <= 1e-6;
    if (in1 && in2) {
      out.push(p2);
    } else if (in1 && !in2) {
      const denom = d1 - d2;
      const t = Math.abs(denom) > 1e-9 ? d1 / denom : 0;
      out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
    } else if (!in1 && in2) {
      const denom = d1 - d2;
      const t = Math.abs(denom) > 1e-9 ? d1 / denom : 0;
      out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
      out.push(p2);
    }
  }
  return out;
}

function drawHatchPolygon(ctx, pts, stroke, step = 10) {
  if (!pts || pts.length < 3) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX) || maxX - minX < 1 || maxY - minY < 1) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  const span = maxY - minY;
  const maxLines = 180;
  const effStep = Math.max(step, (maxX - minX + span * 2) / maxLines);
  ctx.beginPath();
  for (let x = minX - span; x < maxX + span; x += effStep) {
    ctx.moveTo(fin(x), fin(minY));
    ctx.lineTo(fin(x + span), fin(maxY));
  }
  ctx.stroke();
  ctx.restore();
}

function drawArrow(ctx, x0, y0, x1, y1, color, width = 1.5, head = 7) {
  const ax = fin(x0), ay = fin(y0), bx = fin(x1), by = fin(y1);
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx - ux * head * 0.65, by - uy * head * 0.65);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - ux * head - uy * head * 0.44, by - uy * head + ux * head * 0.44);
  ctx.lineTo(bx - ux * head + uy * head * 0.44, by - uy * head - ux * head * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTrace(ctx, pts, { color = PAL.signal, width = 1.8, fillBottomY = null, fillAlpha = 0.14 } = {}) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  if (Number.isFinite(fillBottomY)) {
    ctx.fillStyle = hexAlpha(color, fillAlpha);
    ctx.beginPath();
    ctx.moveTo(fin(pts[0][0]), fin(fillBottomY));
    for (let i = 0; i < pts.length; i++) ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
    ctx.lineTo(fin(pts[pts.length - 1][0]), fin(fillBottomY));
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = hexAlpha(color, 0.28);
  ctx.lineWidth = width + 2.4;
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  ctx.stroke();
  ctx.restore();
}

function drawSquareNode(ctx, cx, cy, half, fill, stroke = null, strokeW = 1) {
  const s = Math.max(1, half);
  const rx = Math.round(fin(cx - s));
  const ry = Math.round(fin(cy - s));
  const sz = Math.max(2, Math.round(s * 2));
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, sz, sz);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.strokeRect(rx + 0.5, ry + 0.5, sz - 1, sz - 1);
  }
}

function drawDiamond(ctx, cx, cy, r, fill, stroke = PAL.bed) {
  const x = fin(cx), y = fin(cy), rad = Math.max(2, r);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - rad);
  ctx.lineTo(x + rad, y);
  ctx.lineTo(x, y + rad);
  ctx.lineTo(x - rad, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function createTagPlacer(bounds) {
  const placed = [];
  const margin = 4;
  const overlapArea = (a, b) => {
    const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return ox * oy;
  };
  return function placeTag(ctx, x, y, text, fg = PAL.ink, border = PAL.rule, align = "left", bg = PAL.face) {
    if (!text) return null;
    ctx.save();
    ctx.font = `500 8.2px ${FONT_MONO}`;
    const pad = 4;
    const maxTagW = Math.max(28, bounds.w - margin * 2);
    const label = fitText(ctx, text, maxTagW - pad * 2);
    if (!label) {
      ctx.restore();
      return null;
    }
    const tw = Math.ceil(ctx.measureText(label).width) + pad * 2;
    const th = 14;
    const baseX = align === "right" ? x - tw : align === "center" ? x - tw * 0.5 : x;
    const baseY = y - th * 0.5;
    const candidates = [
      [0, 0], [0, -17], [0, 17], [-tw - 10, 0], [10, 0],
      [0, -33], [0, 33], [-tw - 10, -17], [10, 17],
    ];
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const cx = clamp(baseX + candidates[i][0], bounds.x + margin, Math.max(bounds.x + margin, bounds.x + bounds.w - tw - margin));
      const cy = clamp(baseY + candidates[i][1], bounds.y + margin, Math.max(bounds.y + margin, bounds.y + bounds.h - th - margin));
      const box = { x: Math.round(cx), y: Math.round(cy), w: tw, h: th };
      let ov = 0;
      for (const p of placed) ov += overlapArea(box, p);
      if (ov === 0) {
        best = box;
        break;
      }
      const score = ov + i * 2;
      if (score < bestScore) {
        bestScore = score;
        best = box;
      }
    }
    placed.push(best);
    ctx.fillStyle = bg;
    ctx.fillRect(best.x, best.y, best.w, best.h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(best.x + 0.5, best.y + 0.5, best.w - 1, best.h - 1);
    ctx.fillStyle = fg;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, best.x + pad, best.y + best.h * 0.5 + 0.5);
    ctx.restore();
    return best;
  };
}

function drawTooltip(ctx, bounds, mx, my, lines) {
  if (!lines || !lines.length) return;
  ctx.save();
  ctx.font = `500 8.5px ${FONT_MONO}`;
  let maxW = 0;
  for (const line of lines) {
    const lw = ctx.measureText(line).width;
    if (lw > maxW) maxW = lw;
  }
  const bw = Math.min(bounds.w - 8, Math.ceil(maxW) + 14);
  const lh = 13;
  const bh = lines.length * lh + 8;
  let bx = mx + 12;
  let by = my - bh - 10;
  if (bx + bw > bounds.x + bounds.w - 4) bx = mx - bw - 12;
  if (bx < bounds.x + 4) bx = bounds.x + 4;
  if (by < bounds.y + 4) by = my + 12;
  if (by + bh > bounds.y + bounds.h - 4) by = Math.max(bounds.y + 4, bounds.y + bounds.h - bh - 4);

  const rx = Math.round(fin(bx));
  const ry = Math.round(fin(by));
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
    ctx.fillText(fitText(ctx, lines[i], bw - 12), rx + 7, ry + 4 + i * lh + lh * 0.5);
  }
  ctx.restore();
}

function drawKvRows(ctx, x, y, w, h, rows, twoCol = false) {
  if (!rows || !rows.length || w < 40 || h < 14) return;
  ctx.save();
  if (twoCol && w >= 240) {
    const colW = Math.floor(w / 2);
    const perCol = Math.ceil(rows.length / 2);
    const rowH = Math.max(14, Math.min(20, Math.floor(h / Math.max(1, perCol))));
    for (let i = 0; i < rows.length; i++) {
      const col = i < perCol ? 0 : 1;
      const ri = col === 0 ? i : i - perCol;
      const rx = x + col * colW;
      const ry = y + ri * rowH;
      if (ry + rowH > y + h + 2) continue;
      if (ri > 0) {
        ctx.strokeStyle = PAL.raised;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx + 4, px(ry));
        ctx.lineTo(rx + colW - 4, px(ry));
        ctx.stroke();
      }
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = PAL.muted;
      ctx.fillText(fitText(ctx, rows[i][0], colW * 0.56), rx + 6, ry + rowH * 0.5);
      ctx.textAlign = "right";
      ctx.fillStyle = rows[i][2] || PAL.ink;
      ctx.fillText(fitText(ctx, rows[i][1], colW * 0.44), rx + colW - 6, ry + rowH * 0.5);
    }
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(px(x + colW), y + 2);
    ctx.lineTo(px(x + colW), y + Math.min(h, perCol * rowH) - 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const rowH = Math.max(15, Math.min(23, Math.floor(h / Math.max(1, rows.length))));
  for (let i = 0; i < rows.length; i++) {
    const ry = y + i * rowH;
    if (ry + rowH > y + h + 2) break;
    if (i > 0) {
      ctx.strokeStyle = PAL.raised;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, px(ry));
      ctx.lineTo(x + w - 4, px(ry));
      ctx.stroke();
    }
    ctx.font = `500 8.3px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(fitText(ctx, rows[i][0], w * 0.55), x + 7, ry + rowH * 0.5);
    ctx.textAlign = "right";
    ctx.fillStyle = rows[i][2] || PAL.ink;
    ctx.fillText(fitText(ctx, rows[i][1], w * 0.45), x + w - 7, ry + rowH * 0.5);
  }
  ctx.restore();
}

function makeWorldTransform(body, worldRadius, cam) {
  const scale = (Math.min(body.w, body.h) * 0.43 / Math.max(0.1, worldRadius)) * cam.zoom;
  const cx = body.x + body.w * 0.5 + cam.x * cam.zoom;
  const cy = body.y + body.h * 0.5 + cam.y * cam.zoom;
  return {
    toScreen: (wx, wy) => [fin(cx + wx * scale), fin(cy - wy * scale)],
    scale,
    cx,
    cy,
  };
}

function drawAxesTicks(ctx, body, tf, step, xLabel, yLabel) {
  ctx.save();
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  const [ox, oy] = tf.toScreen(0, 0);
  const ax = px(ox);
  const ay = px(oy);
  ctx.beginPath();
  if (ay >= body.y && ay <= body.y + body.h) {
    ctx.moveTo(body.x, ay);
    ctx.lineTo(body.x + body.w, ay);
  }
  if (ax >= body.x && ax <= body.x + body.w) {
    ctx.moveTo(ax, body.y);
    ctx.lineTo(ax, body.y + body.h);
  }
  ctx.stroke();

  const compact = body.w < 420 || body.h < 250;
  const effStep = compact && step < 1 ? step * 2 : step;
  ctx.font = `400 8px ${FONT_MONO}`;
  for (let v = -4; v <= 4; v += effStep) {
    if (Math.abs(v) < 1e-6) continue;
    const [tx] = tf.toScreen(v, 0);
    if (tx > body.x + 22 && tx < body.x + body.w - 22 && ay > body.y + 14 && ay < body.y + body.h - 14) {
      ctx.strokeStyle = PAL.edge;
      ctx.beginPath();
      ctx.moveTo(px(tx), ay - 3);
      ctx.lineTo(px(tx), ay + 3);
      ctx.stroke();
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(v.toFixed(effStep < 1 ? 1 : 0), tx, ay + 4);
    }
    const [, ty] = tf.toScreen(0, v);
    if (ty > body.y + 14 && ty < body.y + body.h - 14 && ax > body.x + 24 && ax < body.x + body.w - 16) {
      ctx.strokeStyle = PAL.edge;
      ctx.beginPath();
      ctx.moveTo(ax - 3, px(ty));
      ctx.lineTo(ax + 3, px(ty));
      ctx.stroke();
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(v.toFixed(effStep < 1 ? 1 : 0), ax - 5, ty);
    }
  }
  ctx.fillStyle = PAL.secondary;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(xLabel, body.x + body.w - 6, clamp(ay - 5, body.y + 15, body.y + body.h - 5));
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(yLabel, clamp(ax + 6, body.x + 6, body.x + body.w - 30), body.y + 5);
  ctx.restore();
}

// ============================================================================
// STAGE 0: CENTRAL PATH (MEHROTRA PRIMAL-DUAL IPM)
// ============================================================================
function extractCentralPathState(state) {
  const s = state || {};
  const wm = resolveWasm(s);
  const wallBuf = Array.isArray(s.wallBuf) && s.wallBuf.length >= 16
    ? s.wallBuf
    : wm ? sliceF32(wm.f32, wm.p.ipmWall, 16, FALLBACK_IPM_WALL) : FALLBACK_IPM_WALL;
  const pathBuf = Array.isArray(s.pathBuf) && s.pathBuf.length >= 64
    ? s.pathBuf
    : wm ? sliceF32(wm.f32, wm.p.ipmPath, 64, FALLBACK_IPM_PATH) : FALLBACK_IPM_PATH;

  const w0 = s.wall0 || { nx: wallBuf[0], ny: wallBuf[1], nz: wallBuf[2], h: wallBuf[3] };
  const w1 = s.wall1 || { nx: wallBuf[4], ny: wallBuf[5], nz: wallBuf[6], h: wallBuf[7] };
  const wallOffset = fin(s.activeWallOffset ?? s.sculptU, 0);
  const h0 = fin(w0.h, 0.34) + (wm ? 0 : wallOffset * 0.25);
  const h1 = fin(w1.h, 1.15);

  const cxW = fin(s.unc && s.unc.x, wallBuf[8]);
  const cyW = fin(s.unc && s.unc.y, wallBuf[9]);
  const qx = Math.max(0.2, fin(s.q && s.q.x, wallBuf[12]));
  const qy = Math.max(0.2, fin(s.q && s.q.y, wallBuf[13]));

  let path = [];
  if (Array.isArray(s.path) && s.path.length >= 2) {
    path = s.path.map((pt, i) => ({
      index: i,
      x: fin(pt.x ?? pt[0], 0),
      y: fin(pt.y ?? pt[1], 0),
      z: fin(pt.z ?? pt[2], 0),
      mu: Math.max(1e-10, fin(pt.mu ?? pt[3], Math.pow(10, -i * 1.4))),
    }));
  } else {
    for (let i = 0; i < 16; i++) {
      const o = i * 4;
      path.push({
        index: i,
        x: fin(pathBuf[o], 0),
        y: fin(pathBuf[o + 1], 0),
        z: fin(pathBuf[o + 2], 0),
        mu: Math.max(1e-10, fin(pathBuf[o + 3], 1e-10)),
      });
    }
  }

  const gap = Math.max(1e-12, fin(s.gap, wm && wm.w.get_ipm_gap ? wm.w.get_ipm_gap() : 5.89e-10));
  const pres = fin(s.pres, wm && wm.w.get_ipm_pres ? wm.w.get_ipm_pres() : 2.22e-16);
  const dres = fin(s.dres, wm && wm.w.get_ipm_dres ? wm.w.get_ipm_dres() : 3.61e-8);
  const obj = fin(s.obj, wm && wm.w.get_ipm_obj ? wm.w.get_ipm_obj() : -0.6685);
  const iters = clamp(Math.round(fin(s.iters, wm && wm.w.get_ipm_iters ? wm.w.get_ipm_iters() : 6)), 2, path.length - 1);
  const allocs = Math.max(0, Math.round(fin(s.allocs, wm && wm.w.get_u32 ? wm.w.get_u32(10) : 0)));

  return {
    w0: { nx: fin(w0.nx, 0.762), ny: fin(w0.ny, 0.35), nz: fin(w0.nz, 0.544), h: h0 },
    w1: { nx: fin(w1.nx, -0.38), ny: fin(w1.ny, 0.839), nz: fin(w1.nz, 0.39), h: h1 },
    cxW, cyW, qx, qy, path, gap, pres, dres, obj, iters, allocs,
    wallOffset,
    selectedIter: Number.isInteger(s.selectedIter) ? s.selectedIter : -1,
    time: fin(s.time, 0),
    reducedMotion: Boolean(s.reducedMotion),
  };
}

export function drawCentralPathStage(ctx, w, h, state = {}) {
  const layout = computeStageLayout(w, h);
  const { W, H, mainRect, sideRect, stacked } = layout;
  const cam = getCam(state);
  const ptr = getPointer(state);
  const d = extractCentralPathState(state);

  paintBed(ctx, W, H);
  drawHeaderBar(ctx, W, "MEHROTRA PRIMAL-DUAL CENTRAL PATH · (x0, x1) SLICE", "IPM CENTRAL PATH", [
    { text: `IT ${d.iters}`, color: PAL.ink },
    { text: `GAP ${fmtSci(d.gap)}`, color: PAL.signal, border: PAL.signal },
    { text: `OBJ ${d.obj.toFixed(3)}`, color: PAL.info },
    { text: `${d.allocs} ALLOC`, color: PAL.ok },
  ]);

  // Main left drafting plate
  const body = drawPlate(
    ctx,
    mainRect,
    stacked ? "CENTRAL PATH (x0, x1)" : "PRIMAL-DUAL CENTRAL PATH · AFFINE BARRIER SLICE",
    `h0=${d.w0.h.toFixed(3)} · x*=(${d.path[d.path.length - 1].x.toFixed(2)},${d.path[d.path.length - 1].y.toFixed(2)})`,
    PAL.signal,
    PAL.muted,
  );

  const opt = d.path[d.path.length - 1];
  const rhs0 = d.w0.h - d.w0.nz * opt.z;
  const rhs1 = d.w1.h - d.w1.nz * opt.z;
  const tf = makeWorldTransform(body, 1.48, cam);
  const placeTag = createTagPlacer(body);
  const iterHits = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawGraticule(ctx, body, stacked ? 6 : 10, stacked ? 5 : 8);
  drawAxesTicks(ctx, body, tf, 0.5, "x0", "x1");

  // Clipped feasible polytope interior highlight
  const worldBox = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
  let feasPoly = clipPolyHalfPlane(worldBox, d.w0.nx, d.w0.ny, rhs0);
  feasPoly = clipPolyHalfPlane(feasPoly, d.w1.nx, d.w1.ny, rhs1);
  if (feasPoly.length >= 3) {
    const sp = feasPoly.map(([x, y]) => tf.toScreen(x, y));
    ctx.fillStyle = hexAlpha(PAL.info, 0.045);
    ctx.beginPath();
    ctx.moveTo(sp[0][0], sp[0][1]);
    for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  // Affine barrier / quadratic objective level-set contours (48-gon polygonal ellipses)
  const [ucSx, ucSy] = tf.toScreen(d.cxW, d.cyW);
  const levels = [0.06, 0.16, 0.32, 0.54, 0.84, 1.22, 1.70, 2.30];
  for (let i = 0; i < levels.length; i++) {
    const rx = Math.sqrt((2 * levels[i]) / d.qx) * tf.scale;
    const ry = Math.sqrt((2 * levels[i]) / d.qy) * tf.scale;
    ctx.strokeStyle = i % 2 === 0 ? hexAlpha(PAL.edge, 0.42) : hexAlpha(PAL.rule, 0.55);
    ctx.lineWidth = i % 2 === 0 ? 1.05 : 0.9;
    drawPolyEllipse(ctx, ucSx, ucSy, rx, ry, 48);
  }

  // Half-plane constraints with hatched infeasible exteriors
  const drawHalfPlane = (nx, ny, rhs, lineCol, hatchCol, label, isActiveWall) => {
    const infPoly = clipPolyHalfPlane(worldBox, -nx, -ny, -rhs).map(([x, y]) => tf.toScreen(x, y));
    if (infPoly.length >= 3) {
      ctx.fillStyle = hexAlpha(PAL.raised, 0.46);
      ctx.beginPath();
      ctx.moveTo(infPoly[0][0], infPoly[0][1]);
      for (let i = 1; i < infPoly.length; i++) ctx.lineTo(infPoly[i][0], infPoly[i][1]);
      ctx.closePath();
      ctx.fill();
      drawHatchPolygon(ctx, infPoly, hatchCol, 11);
    }
    const norm = Math.hypot(nx, ny) || 1;
    const ux = nx / norm;
    const uy = ny / norm;
    const pxW = (rhs / norm) * ux;
    const pyW = (rhs / norm) * uy;
    const tx = -uy;
    const ty = ux;
    const [xA, yA] = tf.toScreen(pxW - tx * 4.5, pyW - ty * 4.5);
    const [xB, yB] = tf.toScreen(pxW + tx * 4.5, pyW + ty * 4.5);
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = isActiveWall ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.stroke();

    const [nx0, ny0] = tf.toScreen(pxW, pyW);
    const [nx1, ny1] = tf.toScreen(pxW + ux * 0.24, pyW + uy * 0.24);
    drawArrow(ctx, nx0, ny0, nx1, ny1, lineCol, 1.3, 6);

    // Draggable active wall offset handle & indicator
    if (isActiveWall) {
      const [hx, hy] = tf.toScreen(pxW - tx * 0.42, pyW - ty * 0.42);
      const [hxN, hyN] = tf.toScreen(pxW - tx * 0.42 + ux * 0.16, pyW - ty * 0.42 + uy * 0.16);
      const [hxP, hyP] = tf.toScreen(pxW - tx * 0.42 - ux * 0.16, pyW - ty * 0.42 - uy * 0.16);
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hxP, hyP);
      ctx.lineTo(hxN, hyN);
      ctx.stroke();
      drawSquareNode(ctx, hx, hy, 4.5, PAL.face, PAL.signal, 1.4);
      drawSquareNode(ctx, hx, hy, 1.5, PAL.signal);
      if (!stacked) {
        placeTag(ctx, hx + 8, hy + 10, `WALL h0=${d.w0.h.toFixed(2)}`, PAL.signal, PAL.signal);
      }
    }
    placeTag(ctx, nx1 + 6, ny1, label, lineCol, PAL.rule);
  };

  drawHalfPlane(d.w1.nx, d.w1.ny, rhs1, PAL.info, hexAlpha(PAL.rule, 0.55), "a1·x<=b1", false);
  drawHalfPlane(d.w0.nx, d.w0.ny, rhs0, PAL.ink, hexAlpha(PAL.edge, 0.35), "a0·x<=b0", true);

  // Unconstrained minimum square marker
  drawSquareNode(ctx, ucSx, ucSy, 4, PAL.face, PAL.muted, 1.2);
  if (!stacked) {
    placeTag(ctx, ucSx + 8, ucSy - 10, `x_unc (${d.cxW.toFixed(2)},${d.cyW.toFixed(2)})`, PAL.muted, PAL.rule);
  }

  // Central path trajectory & clickable iterate markers
  const pathPts = d.path.map((pt) => tf.toScreen(pt.x, pt.y));
  drawTrace(ctx, pathPts, { color: PAL.signal, width: 2.1 });

  // Subtle animated travel pulse along central path
  if (!d.reducedMotion && pathPts.length >= 2) {
    const segCount = Math.min(d.iters, pathPts.length - 1);
    const phase = (d.time * 0.45) % 1;
    const fIdx = phase * segCount;
    const i0 = Math.min(segCount - 1, Math.floor(fIdx));
    const frac = fIdx - i0;
    const pxA = pathPts[i0][0] + (pathPts[i0 + 1][0] - pathPts[i0][0]) * frac;
    const pyA = pathPts[i0][1] + (pathPts[i0 + 1][1] - pathPts[i0][1]) * frac;
    drawSquareNode(ctx, pxA, pyA, 3, PAL.focus, PAL.signal, 1);
  }

  let hoveredIter = -1;
  for (let i = 0; i <= d.iters && i < d.path.length; i++) {
    const pt = d.path[i];
    const [sx, sy] = pathPts[i];
    const r = i === d.iters ? 11 : 9;
    const hit = {
      index: i,
      x: sx,
      y: sy,
      r,
      rect: { x: sx - r, y: sy - r, w: r * 2, h: r * 2 },
      wx: pt.x,
      wy: pt.y,
      wz: pt.z,
      mu: i === d.iters ? d.gap : pt.mu,
      label: i === d.iters ? `KKT x* (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})` : `k=${i} μ=${fmtSci(pt.mu)}`,
    };
    iterHits.push(hit);
    if (ptr && inRect(ptr, hit.rect)) hoveredIter = i;
  }

  const activeIter = hoveredIter >= 0 ? hoveredIter : d.selectedIter;
  for (let i = 0; i < iterHits.length - 1; i++) {
    const hit = iterHits[i];
    const isAct = i === activeIter;
    const tooClose = i > 0 && !isAct && Math.hypot(hit.x - iterHits[i - 1].x, hit.y - iterHits[i - 1].y) < 5;
    if (tooClose) continue;
    drawSquareNode(ctx, hit.x, hit.y, isAct ? 4.5 : 3, i === 0 ? PAL.info : PAL.signal, isAct ? PAL.focus : null, 1.2);
    if (i === 0) placeTag(ctx, hit.x + 8, hit.y + 10, "x0 START", PAL.info, PAL.rule);
  }

  // KKT optimum machined square crosshair
  const [ox, oy] = tf.toScreen(opt.x, opt.y);
  const rx = px(ox);
  const ry = px(oy);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rx - 13, ry); ctx.lineTo(rx - 5, ry);
  ctx.moveTo(rx + 5, ry); ctx.lineTo(rx + 13, ry);
  ctx.moveTo(rx, ry - 13); ctx.lineTo(rx, ry - 5);
  ctx.moveTo(rx, ry + 5); ctx.lineTo(rx, ry + 13);
  ctx.stroke();
  ctx.strokeRect(rx - 5, ry - 5, 10, 10);
  drawSquareNode(ctx, ox, oy, 2, PAL.focus);
  placeTag(ctx, ox + 11, oy - 11, `KKT x* (${opt.x.toFixed(2)},${opt.y.toFixed(2)})`, PAL.signal, PAL.signal);

  if (hoveredIter >= 0) {
    const hIt = iterHits[hoveredIter];
    drawTooltip(ctx, body, hIt.x, hIt.y, [
      hoveredIter === d.iters ? `ITER k=${hoveredIter} · KKT OPTIMUM` : `CENTRAL PATH ITER k=${hoveredIter}`,
      `x = (${hIt.wx.toFixed(3)}, ${hIt.wy.toFixed(3)})`,
      `μ = ${fmtSci(hIt.mu)}`,
    ]);
  }
  ctx.restore();

  // Right drafting plate: Log-Scale Duality Gap Scope + KKT readout
  const sBody = drawPlate(ctx, sideRect, "DUALITY GAP SCOPE", "LOG10(μ)", PAL.info, PAL.info);
  const wideSide = sBody.w > sBody.h * 1.35;
  const scopeBox = wideSide
    ? { x: sBody.x + 34, y: sBody.y + 10, w: Math.max(56, Math.floor(sBody.w * 0.55) - 42), h: Math.max(48, sBody.h - 26) }
    : { x: sBody.x + 36, y: sBody.y + 10, w: Math.max(56, sBody.w - 46), h: Math.max(76, Math.floor(sBody.h * 0.48) - 22) };

  drawGraticule(ctx, scopeBox, 6, 4);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(scopeBox.x) + 0.5, Math.round(scopeBox.y) + 0.5, Math.round(scopeBox.w), Math.round(scopeBox.h));

  const logMin = -10;
  const logMax = 1;
  const yOfLog = (lv) => scopeBox.y + scopeBox.h * (1 - clamp((lv - logMin) / (logMax - logMin), 0, 1));
  const tolY = px(yOfLog(-8));

  ctx.save();
  ctx.strokeStyle = PAL.ok;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(scopeBox.x, tolY);
  ctx.lineTo(scopeBox.x + scopeBox.w, tolY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ok;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("TOL 1e-8", scopeBox.x + scopeBox.w - 3, tolY - 2);

  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "middle";
  for (const exp of [0, -4, -8, -10]) {
    ctx.fillText(`1e${exp}`, scopeBox.x - 4, yOfLog(exp));
  }

  // Staircase + convergence polyline
  const logPts = [];
  const stairPts = [];
  for (let k = 0; k <= d.iters; k++) {
    const val = k === d.iters ? d.gap : d.path[k].mu;
    const xk = scopeBox.x + (k / Math.max(1, d.iters)) * scopeBox.w;
    const yk = yOfLog(Math.log10(Math.max(1e-10, val)));
    if (k > 0) stairPts.push([xk, logPts[k - 1][1]]);
    stairPts.push([xk, yk]);
    logPts.push([xk, yk]);
  }
  drawTrace(ctx, stairPts, { color: PAL.signal, width: 1.7, fillBottomY: scopeBox.y + scopeBox.h, fillAlpha: 0.13 });
  for (let k = 0; k < logPts.length; k++) {
    const [lx, ly] = logPts[k];
    const isAct = k === activeIter;
    drawSquareNode(ctx, lx, ly, isAct ? 3.5 : 2.2, isAct ? PAL.signal : PAL.ink, isAct ? PAL.focus : null, 1);
  }
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("k=0", scopeBox.x, scopeBox.y + scopeBox.h + 3);
  ctx.textAlign = "right";
  ctx.fillText(`k=${d.iters}`, scopeBox.x + scopeBox.w, scopeBox.y + scopeBox.h + 3);
  ctx.restore();

  const kvRows = [
    ["DUALITY GAP", fmtSci(d.gap), PAL.signal],
    ["PRIMAL RES", fmtSci(d.pres), PAL.ok],
    ["DUAL RES", fmtSci(d.dres), PAL.ok],
    ["OBJECTIVE", d.obj.toFixed(4), PAL.ink],
    ["WALL h0", d.w0.h.toFixed(3), PAL.info],
    ["ITERATIONS", String(d.iters), PAL.ink],
    ["HEAP ALLOCS", String(d.allocs), PAL.ok],
  ];
  if (wideSide) {
    const kvX = scopeBox.x + scopeBox.w + 8;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(px(kvX - 3), sBody.y + 4);
    ctx.lineTo(px(kvX - 3), sBody.y + sBody.h - 4);
    ctx.stroke();
    drawKvRows(ctx, kvX, sBody.y + 4, sBody.x + sBody.w - kvX - 2, sBody.h - 8, kvRows);
  } else {
    const kvY = scopeBox.y + scopeBox.h + 20;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(sBody.x, px(kvY - 3));
    ctx.lineTo(sBody.x + sBody.w, px(kvY - 3));
    ctx.stroke();
    drawKvRows(ctx, sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 4, kvRows);
  }

  return { mainRect, sideRect, iterHits };
}

// ============================================================================
// STAGE 1: LORENTZ CONE (MOREAU DECOMPOSITION + ADMM SPIRAL)
// ============================================================================
function extractLorentzConeState(state) {
  const s = state || {};
  const wm = resolveWasm(s);
  const gBuf = Array.isArray(s.coneGeom) && s.coneGeom.length >= 16
    ? s.coneGeom
    : wm ? sliceF32(wm.f32, wm.p.coneGeom, 16, FALLBACK_CONE_GEOM) : FALLBACK_CONE_GEOM;
  const tBuf = Array.isArray(s.coneTraj) && s.coneTraj.length >= 64
    ? s.coneTraj
    : wm ? sliceF32(wm.f32, wm.p.coneTraj, 64, FALLBACK_CONE_TRAJ) : FALLBACK_CONE_TRAJ;

  const qx = fin(s.query && s.query.x, gBuf[0]);
  const qt = fin(s.query && s.query.t, gBuf[1]);
  const qz = fin(s.query && s.query.z, gBuf[2]);

  // If custom query passed without explicit primal/polar, compute exact analytical SOCP Moreau projection
  let pxW, ptW, pzW, rxW, rtW, rzW;
  if (s.query && !s.primal && !wm) {
    const r = Math.hypot(qx, qz);
    if (r <= qt) {
      pxW = qx; ptW = qt; pzW = qz;
    } else if (r <= -qt) {
      pxW = 0; ptW = 0; pzW = 0;
    } else {
      const alpha = (r + qt) / (2 * Math.max(1e-9, r));
      pxW = alpha * qx; pzW = alpha * qz; ptW = (r + qt) * 0.5;
    }
    rxW = qx - pxW; rtW = qt - ptW; rzW = qz - pzW;
  } else {
    pxW = fin(s.primal && s.primal.x, gBuf[4]);
    ptW = fin(s.primal && s.primal.t, gBuf[5]);
    pzW = fin(s.primal && s.primal.z, gBuf[6]);
    rxW = fin(s.polar && s.polar.x, gBuf[8]);
    rtW = fin(s.polar && s.polar.t, gBuf[9]);
    rzW = fin(s.polar && s.polar.z, gBuf[10]);
  }
  const axW = fin(s.admm && s.admm.x, gBuf[12]);
  const atW = fin(s.admm && s.admm.t, gBuf[13]);
  const azW = fin(s.admm && s.admm.z, gBuf[14]);

  const traj = Array.isArray(s.traj) && s.traj.length >= 2
    ? s.traj.map((pt) => ({
        x: fin(pt.x ?? pt[0], 0),
        t: fin(pt.t ?? pt[1], 0),
        z: fin(pt.z ?? pt[2], 0),
        res: Math.max(1e-6, fin(pt.res ?? pt[3], 1e-4)),
      }))
    : Array.from({ length: 16 }, (_, i) => ({
        x: fin(tBuf[i * 4], 0),
        t: fin(tBuf[i * 4 + 1], 0),
        z: fin(tBuf[i * 4 + 2], 0),
        res: Math.max(1e-6, fin(tBuf[i * 4 + 3], 1e-6)),
      }));

  const orthCalc = Math.abs(pxW * rxW + pzW * rzW + ptW * rtW);
  const distCalc = Math.hypot(qx - pxW, qt - ptW, qz - pzW);
  const orth = fin(s.orth, wm && wm.w.get_cone_orth ? wm.w.get_cone_orth() : orthCalc);
  const decompErr = fin(s.decompErr, wm && wm.w.get_cone_decomp_err ? wm.w.get_cone_decomp_err() : 0);
  const dist = fin(s.dist, wm && wm.w.get_cone_dist ? wm.w.get_cone_dist() : distCalc);
  const iters = Math.max(1, Math.round(fin(s.iters, wm && wm.w.get_cone_iters ? wm.w.get_cone_iters() : 32)));
  const obj = fin(s.obj, wm && wm.w.get_cone_obj ? wm.w.get_cone_obj() : 0.3116);

  return { qx, qt, qz, pxW, ptW, pzW, rxW, rtW, rzW, axW, atW, azW, traj, orth, decompErr, dist, iters, obj };
}

export function drawLorentzConeStage(ctx, w, h, state = {}) {
  const layout = computeStageLayout(w, h);
  const { W, H, mainRect, sideRect, stacked } = layout;
  const cam = getCam(state);
  const ptr = getPointer(state);
  const d = extractLorentzConeState(state);

  paintBed(ctx, W, H);
  drawHeaderBar(ctx, W, "LORENTZ CONE K = {||v|| <= t} · MOREAU DECOMPOSITION", "LORENTZ CONE · MOREAU", [
    { text: `ORTH ${fmtSci(d.orth)}`, color: PAL.ok, border: PAL.ok },
    { text: `DIST ${d.dist.toFixed(3)}`, color: PAL.signal, border: PAL.signal },
    { text: `ADMM ${d.iters} IT`, color: PAL.info },
  ]);

  // Main left drafting plate
  const body = drawPlate(
    ctx,
    mainRect,
    stacked ? "SECOND-ORDER CONE K & -K*" : "SECOND-ORDER LORENTZ CONE K & POLAR CONE -K*",
    `〈P_K, P_-K*〉=${fmtSci(d.orth)}`,
    PAL.signal,
    PAL.ok,
  );

  const qRad = Math.hypot(d.qx, d.qz);
  const evx = qRad > 1e-6 ? d.qx / qRad : 1;
  const evz = qRad > 1e-6 ? d.qz / qRad : 0;
  const rOf = (x, z) => x * evx + z * evz;
  const qR = rOf(d.qx, d.qz);
  const pR = rOf(d.pxW, d.pzW);
  const rR = rOf(d.rxW, d.rzW);

  const tf = makeWorldTransform(body, 1.72, cam);
  const placeTag = createTagPlacer(body);

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawGraticule(ctx, body, stacked ? 6 : 10, stacked ? 5 : 8);
  drawAxesTicks(ctx, body, tf, 0.5, "||v||", "t");

  // Primal cone K: t >= |r|
  const [oSx, oSy] = tf.toScreen(0, 0);
  const [kpL, kpLy] = tf.toScreen(-3.4, 3.4);
  const [kpR, kpRy] = tf.toScreen(3.4, 3.4);
  const [knL, knLy] = tf.toScreen(-3.4, -3.4);
  const [knR, knRy] = tf.toScreen(3.4, -3.4);

  ctx.fillStyle = hexAlpha(PAL.info, 0.085);
  ctx.beginPath();
  ctx.moveTo(oSx, oSy);
  ctx.lineTo(kpL, kpLy);
  ctx.lineTo(kpR, kpRy);
  ctx.closePath();
  ctx.fill();

  // Polar cone -K*: t <= -|r|
  const polPoly = [[oSx, oSy], [knL, knLy], [knR, knRy]];
  ctx.fillStyle = hexAlpha(PAL.warn, 0.055);
  ctx.beginPath();
  ctx.moveTo(oSx, oSy);
  ctx.lineTo(knL, knLy);
  ctx.lineTo(knR, knRy);
  ctx.closePath();
  ctx.fill();
  drawHatchPolygon(ctx, polPoly, hexAlpha(PAL.rule, 0.72), 11);

  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(kpL, kpLy); ctx.lineTo(oSx, oSy); ctx.lineTo(kpR, kpRy);
  ctx.stroke();

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(knL, knLy); ctx.lineTo(oSx, oSy); ctx.lineTo(knR, knRy);
  ctx.stroke();

  placeTag(ctx, oSx, tf.toScreen(0, stacked ? 1.15 : 1.32)[1], "K : ||v|| <= t", PAL.info, PAL.rule, "center");
  placeTag(ctx, oSx, tf.toScreen(0, stacked ? -1.12 : -1.26)[1], "-K* : ||v|| <= -t", PAL.warn, PAL.rule, "center");

  // Projected points in meridian slice
  const [qSx, qSy] = tf.toScreen(qR, d.qt);
  const [pSx, pSy] = tf.toScreen(pR, d.ptW);
  const [rSx, rSy] = tf.toScreen(rR, d.rtW);

  // Dashed Moreau parallelogram tethers
  ctx.save();
  ctx.strokeStyle = PAL.edge;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(qSx, qSy); ctx.lineTo(pSx, pSy);
  ctx.moveTo(qSx, qSy); ctx.lineTo(rSx, rSy);
  ctx.stroke();
  ctx.restore();

  // Crisp right-angle orthogonality square marker at origin (<P_K, P_{-K*}> = 0)
  const pLen = Math.hypot(pSx - oSx, pSy - oSy);
  const rLen = Math.hypot(rSx - oSx, rSy - oSy);
  if (pLen > 14 && rLen > 14) {
    const sq = Math.min(18, pLen * 0.24, rLen * 0.24);
    const upx = ((pSx - oSx) / pLen) * sq;
    const upy = ((pSy - oSy) / pLen) * sq;
    const urx = ((rSx - oSx) / rLen) * sq;
    const ury = ((rSy - oSy) / rLen) * sq;
    ctx.fillStyle = hexAlpha(PAL.ok, 0.16);
    ctx.beginPath();
    ctx.moveTo(oSx, oSy);
    ctx.lineTo(oSx + upx, oSy + upy);
    ctx.lineTo(oSx + upx + urx, oSy + upy + ury);
    ctx.lineTo(oSx + urx, oSy + ury);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(oSx + upx, oSy + upy);
    ctx.lineTo(oSx + upx + urx, oSy + upy + ury);
    ctx.lineTo(oSx + urx, oSy + ury);
    ctx.stroke();
    if (!stacked) {
      placeTag(ctx, oSx + (upx + urx) * 1.45, oSy + (upy + ury) * 1.45, "⊥ 90°", PAL.ok, PAL.ok, "center");
    }
  }

  // Moreau decomposition vectors
  drawArrow(ctx, oSx, oSy, pSx, pSy, PAL.info, 2.1, 8);
  drawArrow(ctx, oSx, oSy, rSx, rSy, PAL.warn, 1.9, 8);
  drawArrow(ctx, oSx, oSy, qSx, qSy, PAL.signal, 2.2, 8);

  // Markers
  drawSquareNode(ctx, pSx, pSy, 4, PAL.info, PAL.bed, 1);
  placeTag(ctx, pSx + 9, pSy - 10, `P_K (${pR.toFixed(2)},${d.ptW.toFixed(2)})`, PAL.info, PAL.info);

  drawSquareNode(ctx, rSx, rSy, 4, PAL.warn, PAL.bed, 1);
  placeTag(ctx, rSx + 9, rSy + 10, `P_-K* (${rR.toFixed(2)},${d.rtW.toFixed(2)})`, PAL.warn, PAL.warn);

  // Draggable query hit handle
  const hitR = 13;
  const queryHit = {
    x: qSx,
    y: qSy,
    r: hitR,
    rect: { x: qSx - hitR, y: qSy - hitR, w: hitR * 2, h: hitR * 2 },
    qR,
    qt: d.qt,
    qx: d.qx,
    qz: d.qz,
    pR,
    pt: d.ptW,
    rR,
    rt: d.rtW,
    label: `QUERY x (${qR.toFixed(2)}, ${d.qt.toFixed(2)})`,
  };
  const qHover = ptr && inRect(ptr, queryHit.rect);

  if (qHover) {
    drawSquareNode(ctx, qSx, qSy, 9, null, PAL.focus, 1.2);
  }
  drawSquareNode(ctx, qSx, qSy, 5, PAL.signal, PAL.focus, 1.2);
  placeTag(ctx, qSx + 11, qSy, `x (${qR.toFixed(2)},${d.qt.toFixed(2)})`, PAL.signal, PAL.signal);

  if (qHover) {
    drawTooltip(ctx, body, qSx, qSy, [
      `MOREAU QUERY x = P_K(x) + P_-K*(x)`,
      `x    = (${qR.toFixed(3)}, ${d.qt.toFixed(3)})`,
      `P_K  = (${pR.toFixed(3)}, ${d.ptW.toFixed(3)})`,
      `P_-K*= (${rR.toFixed(3)}, ${d.rtW.toFixed(3)})`,
    ]);
  }
  ctx.restore();

  // Right drafting plate: ADMM Azimuth Spiral + Residual Scope + Telemetry
  const sBody = drawPlate(ctx, sideRect, "ADMM SPIRAL & RESIDUAL", `${d.iters} ITERS`, PAL.ok, PAL.ok);
  const wideSide = sBody.w > sBody.h * 1.35;

  const spBox = wideSide
    ? { x: sBody.x + 6, y: sBody.y + 6, w: Math.min(126, Math.floor(sBody.w * 0.34)), h: Math.max(76, Math.floor(sBody.h * 0.62) - 8) }
    : { x: sBody.x + 8, y: sBody.y + 6, w: sBody.w - 16, h: Math.max(94, Math.floor(sBody.h * 0.44) - 10) };

  // Azimuth (v_x, v_z) ADMM spiral
  ctx.save();
  ctx.beginPath();
  ctx.rect(spBox.x, spBox.y, spBox.w, spBox.h);
  ctx.clip();
  drawGraticule(ctx, spBox, 6, 6);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(Math.round(spBox.x) + 0.5, Math.round(spBox.y) + 0.5, Math.round(spBox.w) - 1, Math.round(spBox.h) - 1);

  const scx = spBox.x + spBox.w * 0.5;
  const scy = spBox.y + spBox.h * 0.5;
  const sScale = Math.min(spBox.w, spBox.h) * 0.29;
  const toAz = (x, z) => [fin(scx + x * sScale), fin(scy - z * sScale)];

  // 32-gon polygonal cone cross-section ring (zero arc calls)
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  drawPolyCircle(ctx, scx, scy, Math.max(0.2, Math.abs(d.ptW)) * sScale, 32, false);
  drawPolyCircle(ctx, scx, scy, Math.max(0.2, Math.abs(d.qt)) * sScale, 32, true);

  const admmPts = d.traj.map((pt) => toAz(pt.x, pt.z));
  drawTrace(ctx, admmPts, { color: PAL.ok, width: 1.7 });
  for (let i = 0; i < admmPts.length; i += 2) {
    drawSquareNode(ctx, admmPts[i][0], admmPts[i][1], 1.8, PAL.ok);
  }
  const [aqx, aqy] = toAz(d.qx, d.qz);
  const [apx, apy] = toAz(d.pxW, d.pzW);
  const [aax, aay] = toAz(d.axW, d.azW);
  drawSquareNode(ctx, aqx, aqy, 3, PAL.signal);
  drawSquareNode(ctx, apx, apy, 3, PAL.info);
  drawSquareNode(ctx, aax, aay, 4, null, PAL.ok, 1.3);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("AZIMUTH (v_x,v_z)", spBox.x + 5, spBox.y + 4);
  ctx.restore();

  // Residual convergence mini-scope
  const rc = wideSide
    ? {
        x: spBox.x + spBox.w + 34,
        y: sBody.y + 6,
        w: Math.max(54, sBody.x + sBody.w - (spBox.x + spBox.w + 42)),
        h: spBox.h,
      }
    : {
        x: sBody.x + 34,
        y: spBox.y + spBox.h + 8,
        w: Math.max(54, sBody.w - 42),
        h: Math.max(56, Math.floor((sBody.h - spBox.h - 14) * 0.42)),
      };

  drawGraticule(ctx, rc, 5, 3);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(Math.round(rc.x) + 0.5, Math.round(rc.y) + 0.5, Math.round(rc.w), Math.round(rc.h));
  const resPts = d.traj.map((pt, i) => {
    const lv = clamp((Math.log10(Math.max(1e-6, pt.res)) + 6) / 6.5, 0, 1);
    return [rc.x + (i / Math.max(1, d.traj.length - 1)) * rc.w, rc.y + rc.h * (1 - lv)];
  });
  drawTrace(ctx, resPts, { color: PAL.ok, width: 1.6, fillBottomY: rc.y + rc.h, fillAlpha: 0.14 });
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("1e0", rc.x - 4, rc.y + 5);
  ctx.fillText("1e-6", rc.x - 4, rc.y + rc.h - 4);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("ADMM RESIDUAL", rc.x + 4, rc.y + 3);

  const kvRows = [
    ["MOREAU ORTH", fmtSci(d.orth), PAL.ok],
    ["DECOMP ERR", fmtSci(d.decompErr), PAL.ok],
    ["DIST ||x-P_K||", d.dist.toFixed(4), PAL.signal],
    ["ADMM ITERS", String(d.iters), PAL.info],
    ["CONIC OBJ", d.obj.toFixed(4), PAL.ink],
  ];
  const kvY = Math.max(spBox.y + spBox.h, rc.y + rc.h) + 8;
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(sBody.x, px(kvY - 3));
  ctx.lineTo(sBody.x + sBody.w, px(kvY - 3));
  ctx.stroke();
  drawKvRows(ctx, sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 2, kvRows, wideSide);

  return { mainRect, sideRect, queryHit };
}

// ============================================================================
// STAGE 2: CUTTING POLYTOPE (INTEGER LATTICE + GOMORY CUTS + BRANCH & CUT)
// ============================================================================
function extractCuttingPolytopeState(state) {
  const s = state || {};
  const wm = resolveWasm(s);
  const vBuf = Array.isArray(s.mipVerts) && s.mipVerts.length >= 16
    ? s.mipVerts
    : wm ? sliceF32(wm.f32, wm.p.mipVerts, 16, FALLBACK_MIP_VERTS) : FALLBACK_MIP_VERTS;
  const pBuf = Array.isArray(s.mipPlanes) && s.mipPlanes.length >= 32
    ? s.mipPlanes
    : wm ? sliceF32(wm.f32, wm.p.mipPlanes, 32, FALLBACK_MIP_PLANES) : FALLBACK_MIP_PLANES;
  const lBuf = Array.isArray(s.mipLattice) && s.mipLattice.length >= 108
    ? s.mipLattice
    : wm ? sliceF32(wm.f32, wm.p.mipLattice, 108, FALLBACK_MIP_LATTICE) : FALLBACK_MIP_LATTICE;

  const lpOpt = s.lpOpt || { x: vBuf[0], y: vBuf[1], z: vBuf[2] };
  const ipOpt = s.ipOpt || { x: vBuf[4], y: vBuf[5], z: vBuf[6] };
  const objDir = s.objDir || { x: vBuf[12], y: vBuf[13] };
  const nCuts = clamp(Math.round(fin(s.nCuts, wm && wm.w.get_mip_cuts ? wm.w.get_mip_cuts() : pBuf[29])), 0, 3);
  const zSlice = clamp(Math.round(fin(s.zSlice, ipOpt.z)), -1, 1);

  const basePlanes = Array.isArray(s.planes) && s.planes.length
    ? s.planes.map((pl) => [fin(pl[0]), fin(pl[1]), fin(pl[2]), fin(pl[3])])
    : Array.from({ length: 4 }, (_, i) => [pBuf[i * 4], pBuf[i * 4 + 1], pBuf[i * 4 + 2], pBuf[i * 4 + 3]]);

  const cutPlanes = Array.isArray(s.cuts) && s.cuts.length
    ? s.cuts.map((pl) => [fin(pl[0]), fin(pl[1]), fin(pl[2]), fin(pl[3])])
    : Array.from({ length: 3 }, (_, i) => {
        const o = (4 + i) * 4;
        return [pBuf[o], pBuf[o + 1], pBuf[o + 2], pBuf[o + 3]];
      });

  const lattice = Array.isArray(s.lattice) && s.lattice.length
    ? s.lattice.map((pt) => ({ x: fin(pt.x), y: fin(pt.y), z: fin(pt.z), st: fin(pt.st) }))
    : Array.from({ length: 27 }, (_, i) => ({
        x: lBuf[i * 4], y: lBuf[i * 4 + 1], z: lBuf[i * 4 + 2], st: lBuf[i * 4 + 3],
      }));

  const lpObj = fin(s.lpObj, wm && wm.w.get_mip_lp_obj ? wm.w.get_mip_lp_obj() : 8.109);
  const ipObj = fin(s.ipObj, wm && wm.w.get_mip_incumbent ? wm.w.get_mip_incumbent() : 6.608);
  const gap = fin(s.gap, wm && wm.w.get_mip_gap ? wm.w.get_mip_gap() : 0.227);
  const nodes = Math.max(1, Math.round(fin(s.nodes, wm && wm.w.get_mip_nodes ? wm.w.get_mip_nodes() : 15)));
  const allocs = Math.max(0, Math.round(fin(s.allocs, wm && wm.w.get_u32 ? wm.w.get_u32(10) : 0)));

  return {
    lpOpt: { x: fin(lpOpt.x), y: fin(lpOpt.y), z: fin(lpOpt.z) },
    ipOpt: { x: fin(ipOpt.x), y: fin(ipOpt.y), z: fin(ipOpt.z) },
    objDir: { x: fin(objDir.x, 1), y: fin(objDir.y, 1) },
    basePlanes, cutPlanes, nCuts, zSlice, lattice, lpObj, ipObj, gap, nodes, allocs,
    selectedCut: Number.isInteger(s.selectedCut) ? s.selectedCut : 0,
  };
}

export function drawCuttingPolytopeStage(ctx, w, h, state = {}) {
  const layout = computeStageLayout(w, h);
  const { W, H, mainRect, sideRect, stacked } = layout;
  const cam = getCam(state);
  const ptr = getPointer(state);
  const d = extractCuttingPolytopeState(state);

  paintBed(ctx, W, H);
  drawHeaderBar(ctx, W, "CUTTING POLYTOPE · (x0, x1) LATTICE & GOMORY CUTS", "CUTTING POLYTOPE", [
    { text: `x2=${d.zSlice >= 0 ? "+" + d.zSlice : d.zSlice}`, color: PAL.info },
    { text: `CUTS ${d.nCuts}`, color: PAL.signal, border: PAL.signal },
    { text: `IP* ${d.ipObj.toFixed(2)}`, color: PAL.ok },
    { text: `GAP ${(d.gap * 100).toFixed(1)}%`, color: PAL.warn },
  ]);

  const body = drawPlate(
    ctx,
    mainRect,
    stacked ? "INTEGER LATTICE & CUTS" : "LP RELAXATION POLYTOPE vs GOMORY / CHVÁTAL CUTS",
    `SLICE x2=${d.zSlice >= 0 ? "+" + d.zSlice : d.zSlice} · CUTS=${d.nCuts}`,
    PAL.signal,
    PAL.warn,
  );

  const tf = makeWorldTransform(body, 1.52, cam);
  const placeTag = createTagPlacer(body);
  const cutHits = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawGraticule(ctx, body, stacked ? 6 : 10, stacked ? 5 : 8);
  drawAxesTicks(ctx, body, tf, 1, "x0", "x1");

  // Compute LP relaxation polygon on slice x2 = zSlice
  let lpPoly = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const pl of d.basePlanes) {
    lpPoly = clipPolyHalfPlane(lpPoly, pl[0], pl[1], pl[3] - pl[2] * d.zSlice);
  }
  let cutPoly = lpPoly.slice();
  for (let i = 0; i < Math.min(d.cutPlanes.length, d.nCuts); i++) {
    const pl = d.cutPlanes[i];
    cutPoly = clipPolyHalfPlane(cutPoly, pl[0], pl[1], pl[3] - pl[2] * d.zSlice);
  }

  // LP relaxation polygon + hatched shaved fractional region
  if (lpPoly.length >= 3) {
    const sLp = lpPoly.map(([x, y]) => tf.toScreen(x, y));
    ctx.fillStyle = hexAlpha(PAL.info, 0.08);
    ctx.beginPath();
    ctx.moveTo(sLp[0][0], sLp[0][1]);
    for (let i = 1; i < sLp.length; i++) ctx.lineTo(sLp[i][0], sLp[i][1]);
    ctx.closePath();
    ctx.fill();
    drawHatchPolygon(ctx, sLp, hexAlpha(PAL.signal, 0.25), 9);
    ctx.strokeStyle = PAL.info;
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }

  // Post-cut surviving polytope
  if (cutPoly.length >= 3) {
    const sCut = cutPoly.map(([x, y]) => tf.toScreen(x, y));
    ctx.fillStyle = PAL.face;
    ctx.beginPath();
    ctx.moveTo(sCut[0][0], sCut[0][1]);
    for (let i = 1; i < sCut.length; i++) ctx.lineTo(sCut[i][0], sCut[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ok;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Integer cube boundary [-1, 1]^2
  const [b0x, b0y] = tf.toScreen(-1, 1);
  const [b1x, b1y] = tf.toScreen(1, -1);
  ctx.save();
  ctx.strokeStyle = PAL.rule;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(Math.round(b0x) + 0.5, Math.round(b0y) + 0.5, Math.round(b1x - b0x), Math.round(b1y - b0y));
  ctx.restore();

  // Gomory cutting hyperplanes with clickable handles
  let hoveredCut = -1;
  const activeCuts = Math.min(d.cutPlanes.length, d.nCuts);
  for (let i = 0; i < activeCuts; i++) {
    const [gx, gy, gz, gd] = d.cutPlanes[i];
    const rhs = gd - gz * d.zSlice;
    const norm = Math.hypot(gx, gy);
    if (norm < 1e-4) continue;
    const ux = gx / norm;
    const uy = gy / norm;
    const pxW = (rhs / norm) * ux;
    const pyW = (rhs / norm) * uy;
    const tx = -uy;
    const ty = ux;
    const [xA, yA] = tf.toScreen(pxW - tx * 3.5, pyW - ty * 3.5);
    const [xB, yB] = tf.toScreen(pxW + tx * 3.5, pyW + ty * 3.5);
    const hxW = clamp(pxW + tx * (0.42 - i * 0.28), -1.15, 1.15);
    const hyW = clamp(pyW + ty * (0.42 - i * 0.28), -1.15, 1.15);
    const [hx, hy] = tf.toScreen(hxW, hyW);
    const r = 12;
    const hit = {
      index: i,
      x: hx,
      y: hy,
      xA, yA, xB, yB,
      r,
      rect: { x: hx - r, y: hy - r, w: r * 2, h: r * 2 },
      normal: [gx, gy, gz],
      rhs,
      label: `GOMORY CUT ${i + 1}`,
    };
    cutHits.push(hit);
    if (ptr && inRect(ptr, hit.rect)) hoveredCut = i;
  }

  const focusCut = hoveredCut >= 0 ? hoveredCut : clamp(d.selectedCut, 0, Math.max(0, cutHits.length - 1));
  for (let i = 0; i < cutHits.length; i++) {
    const hit = cutHits[i];
    const isAct = i === focusCut;
    ctx.strokeStyle = isAct ? PAL.signal : hexAlpha(PAL.signal, 0.58);
    ctx.lineWidth = isAct ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(hit.xA, hit.yA);
    ctx.lineTo(hit.xB, hit.yB);
    ctx.stroke();

    drawSquareNode(ctx, hit.x, hit.y, isAct ? 4.5 : 3.2, PAL.face, PAL.signal, 1.4);
    drawSquareNode(ctx, hit.x, hit.y, 1.6, isAct ? PAL.focus : PAL.signal);
    placeTag(ctx, hit.x + 8, hit.y - 10, `CUT ${i + 1}`, PAL.signal, isAct ? PAL.signal : PAL.rule);
  }

  // Objective direction vector max c·x
  const cNorm = Math.hypot(d.objDir.x, d.objDir.y) || 1;
  const [c0x, c0y] = tf.toScreen(-1.25, -1.25);
  const [c1x, c1y] = tf.toScreen(-1.25 + (d.objDir.x / cNorm) * 0.36, -1.25 + (d.objDir.y / cNorm) * 0.36);
  drawArrow(ctx, c0x, c0y, c1x, c1y, PAL.warn, 1.6, 7);
  placeTag(ctx, c1x + 6, c1y, "max c·x", PAL.warn, PAL.rule);

  // Integer lattice points on active slice
  for (const pt of d.lattice) {
    if (Math.round(pt.z) !== d.zSlice) continue;
    const [sx, sy] = tf.toScreen(pt.x, pt.y);
    if (pt.st > 2.5) {
      drawSquareNode(ctx, sx, sy, 5, PAL.ok, PAL.bed, 1);
      drawSquareNode(ctx, sx, sy, 8.5, null, PAL.signal, 1.5);
      placeTag(ctx, sx + 12, sy + 10, `IP* (${pt.x},${pt.y},${pt.z})`, PAL.ok, PAL.ok);
    } else if (pt.st > 0.5) {
      drawSquareNode(ctx, sx, sy, 4, PAL.info, PAL.bed, 1);
    } else {
      drawSquareNode(ctx, sx, sy, 3, PAL.stage, PAL.edge, 1);
    }
  }

  // Fractional LP optimum diamond & integrality gap tether
  const [lpSx, lpSy] = tf.toScreen(d.lpOpt.x, d.lpOpt.y);
  const [ipSx, ipSy] = tf.toScreen(d.ipOpt.x, d.ipOpt.y);
  ctx.save();
  ctx.strokeStyle = PAL.warn;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(lpSx, lpSy);
  ctx.lineTo(ipSx, ipSy);
  ctx.stroke();
  ctx.restore();

  drawDiamond(ctx, lpSx, lpSy, 6, PAL.warn, PAL.bed);
  placeTag(ctx, lpSx + 10, lpSy - 10, `LP* (${d.lpOpt.x.toFixed(2)},${d.lpOpt.y.toFixed(2)})`, PAL.warn, PAL.warn);

  if (hoveredCut >= 0) {
    const hc = cutHits[hoveredCut];
    drawTooltip(ctx, body, hc.x, hc.y, [
      `GOMORY / CHVÁTAL CUT #${hoveredCut + 1}`,
      `${hc.normal[0].toFixed(2)}x0 + ${hc.normal[1].toFixed(2)}x1 <= ${hc.rhs.toFixed(3)}`,
      `SLICE x2 = ${d.zSlice}`,
    ]);
  }
  ctx.restore();

  // Right drafting plate: 3-Layer Branch-and-Cut Lattice + LP-vs-IP Bound Gap Scope
  const sBody = drawPlate(ctx, sideRect, "3-LAYER BRANCH & CUT · BOUNDS", `NODES=${d.nodes}`, PAL.warn, PAL.warn);
  const wideSide = sBody.w > sBody.h * 1.35;

  const leftColW = wideSide ? Math.floor(sBody.w * 0.53) : sBody.w;
  const layerH = wideSide ? Math.max(66, Math.floor(sBody.h * 0.44)) : Math.max(82, Math.floor(sBody.h * 0.27));
  const sliceGap = 5;
  const colW = Math.floor((leftColW - 14 - sliceGap * 2) / 3);

  for (let li = 0; li < 3; li++) {
    const zVal = li - 1;
    const lx = sBody.x + 7 + li * (colW + sliceGap);
    const ly = sBody.y + 6;
    const lh = layerH - 8;
    const isCur = zVal === d.zSlice;

    ctx.fillStyle = PAL.bed;
    ctx.fillRect(lx, ly, colW, lh);
    ctx.strokeStyle = isCur ? PAL.signal : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(lx + 0.5, ly + 0.5, colW - 1, lh - 1);

    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = isCur ? PAL.signal : PAL.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`x2=${zVal >= 0 ? "+" + zVal : zVal}`, lx + colW * 0.5, ly + 3);

    const gridTop = ly + 15;
    const cell = Math.min((colW - 12) / 3, (lh - 19) / 3);
    const gx0 = lx + (colW - cell * 3) * 0.5;
    const gy0 = gridTop + (lh - 18 - cell * 3) * 0.5;
    for (const pt of d.lattice) {
      if (Math.round(pt.z) !== zVal) continue;
      const ix = Math.round(pt.x) + 1;
      const iy = 1 - Math.round(pt.y);
      const cx = gx0 + (ix + 0.5) * cell;
      const cy = gy0 + (iy + 0.5) * cell;
      const col = pt.st > 2.5 ? PAL.signal : pt.st > 0.5 ? PAL.info : PAL.raised;
      drawSquareNode(ctx, cx, cy, Math.max(2.2, Math.min(3.8, cell * 0.34)), col);
    }
  }

  // Branch-and-Cut tree + LP-vs-IP Bound Gap Convergence Scope
  const boundY = sBody.y + layerH + 4;
  const boundH = wideSide ? sBody.h - layerH - 8 : Math.max(100, Math.floor(sBody.h * 0.30));
  const bx = sBody.x + 8;
  const bw = leftColW - 16;

  // Compact LP vs IP bars
  const maxObj = Math.max(10, d.lpObj * 1.15, d.ipObj * 1.15);
  const drawBoundBar = (yOff, label, val, col) => {
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(fitText(ctx, label, bw - 42), bx, yOff);
    ctx.fillStyle = col;
    ctx.textAlign = "right";
    ctx.fillText(val.toFixed(2), bx + bw, yOff);
    ctx.fillStyle = PAL.raised;
    ctx.fillRect(bx, yOff + 11, bw, 7);
    ctx.fillStyle = col;
    ctx.fillRect(bx, yOff + 11, Math.max(2, Math.round(bw * clamp(val / maxObj, 0, 1))), 7);
  };
  drawBoundBar(boundY, "LP RELAXATION", d.lpObj, PAL.warn);
  drawBoundBar(boundY + 23, "IP INCUMBENT", d.ipObj, PAL.ok);

  // Compact Branch-and-Cut tree diagram if space allows
  const treeY = boundY + 48;
  const treeH = boundY + boundH - treeY - 4;
  if (treeH >= 36 && bw >= 120) {
    ctx.fillStyle = PAL.bed;
    ctx.fillRect(bx, treeY, bw, treeH);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(bx + 0.5, treeY + 0.5, bw - 1, treeH - 1);

    const rX = bx + bw * 0.5;
    const rY = treeY + 10;
    const l1Y = treeY + Math.round(treeH * 0.48);
    const l2Y = treeY + treeH - 10;
    const l1L = bx + bw * 0.28;
    const l1R = bx + bw * 0.72;
    const leaves = [
      { x: bx + bw * 0.16, y: l2Y, p: [l1L, l1Y], col: PAL.edge },
      { x: bx + bw * 0.40, y: l2Y, p: [l1L, l1Y], col: PAL.info },
      { x: bx + bw * 0.60, y: l2Y, p: [l1R, l1Y], col: PAL.ok },
      { x: bx + bw * 0.84, y: l2Y, p: [l1R, l1Y], col: PAL.signal },
    ];
    ctx.strokeStyle = PAL.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rX, rY); ctx.lineTo(l1L, l1Y);
    ctx.moveTo(rX, rY); ctx.lineTo(l1R, l1Y);
    for (const lf of leaves) {
      ctx.moveTo(lf.p[0], lf.p[1]);
      ctx.lineTo(lf.x, lf.y);
    }
    ctx.stroke();

    drawSquareNode(ctx, rX, rY, 3.5, PAL.warn);
    drawSquareNode(ctx, l1L, l1Y, 3, PAL.info);
    drawSquareNode(ctx, l1R, l1Y, 3, PAL.signal);
    for (const lf of leaves) drawSquareNode(ctx, lf.x, lf.y, 2.8, lf.col);

    ctx.font = `500 7.5px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("B&C TREE", bx + 4, treeY + 3);
  }

  const kvRows = [
    ["IP INCUMBENT", d.ipObj.toFixed(3), PAL.ok],
    ["LP BOUND", d.lpObj.toFixed(3), PAL.warn],
    ["INT GAP", `${(d.gap * 100).toFixed(1)}%`, PAL.signal],
    ["GOMORY CUTS", String(d.nCuts), PAL.signal],
    ["B&B NODES", String(d.nodes), PAL.info],
    ["HEAP ALLOCS", String(d.allocs), PAL.ok],
  ];
  if (wideSide) {
    const kvX = sBody.x + leftColW + 2;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(px(kvX - 2), sBody.y + 4);
    ctx.lineTo(px(kvX - 2), sBody.y + sBody.h - 4);
    ctx.stroke();
    drawKvRows(ctx, kvX, sBody.y + 4, sBody.x + sBody.w - kvX - 2, sBody.h - 8, kvRows);
  } else {
    const kvY = boundY + boundH + 4;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(sBody.x, px(kvY - 3));
    ctx.lineTo(sBody.x + sBody.w, px(kvY - 3));
    ctx.stroke();
    drawKvRows(ctx, sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 4, kvRows);
  }

  return { mainRect, sideRect, cutHits };
}

// ============================================================================
// STAGE 3: POTENTIAL FLOW (TRANSSHIPMENT NETWORK + 6x6 HUNGARIAN MATRIX)
// ============================================================================
function extractPotentialFlowState(state) {
  const s = state || {};
  const wm = resolveWasm(s);
  const nBuf = Array.isArray(s.flowNodes) && s.flowNodes.length >= 32
    ? s.flowNodes
    : wm ? sliceF32(wm.f32, wm.p.flowNodes, 32, FALLBACK_FLOW_NODES) : FALLBACK_FLOW_NODES;
  const eBuf = Array.isArray(s.flowEdges) && s.flowEdges.length >= 56
    ? s.flowEdges
    : wm ? sliceF32(wm.f32, wm.p.flowEdges, 56, FALLBACK_FLOW_EDGES) : FALLBACK_FLOW_EDGES;
  const aBuf = Array.isArray(s.flowAssign) && s.flowAssign.length >= 16
    ? s.flowAssign
    : wm ? sliceF32(wm.f32, wm.p.flowAssign, 16, FALLBACK_FLOW_ASSIGN) : FALLBACK_FLOW_ASSIGN;

  const nodes = Array.isArray(s.nodes) && s.nodes.length >= 2
    ? s.nodes.map((nd, i) => ({
        index: i,
        name: nd.name || NODE_NAMES[i] || `N${i}`,
        role: nd.role || NODE_ROLES[i] || "HUB",
        potential: clamp(fin(nd.potential ?? nd.pi, 0), 0, 1),
        pos: nd.pos || NODE_POS_2D[i] || [0.5, 0.5],
      }))
    : Array.from({ length: 8 }, (_, i) => ({
        index: i,
        name: NODE_NAMES[i],
        role: NODE_ROLES[i],
        potential: clamp(fin(nBuf[i * 4 + 3], 0), 0, 1),
        pos: NODE_POS_2D[i],
      }));

  const edges = Array.isArray(s.edges) && s.edges.length
    ? s.edges.map((ed, i) => ({
        idx: i,
        u: Math.round(fin(ed.u, 0)),
        v: Math.round(fin(ed.v, 0)),
        sat: clamp(fin(ed.sat, 0), 0, 1),
        cost: fin(ed.cost, 1),
      }))
    : Array.from({ length: 14 }, (_, e) => ({
        idx: e,
        u: Math.round(fin(eBuf[e * 4], 0)),
        v: Math.round(fin(eBuf[e * 4 + 1], 0)),
        sat: clamp(fin(eBuf[e * 4 + 2], 0), 0, 1),
        cost: fin(eBuf[e * 4 + 3], 1),
      }));

  const assignCol = new Array(6).fill(0);
  const assignCost = new Array(6).fill(1.5);
  if (Array.isArray(s.assign) && s.assign.length >= 6) {
    for (let r = 0; r < 6; r++) {
      assignCol[r] = clamp(Math.round(fin(s.assign[r].col ?? s.assign[r], r)), 0, 5);
      assignCost[r] = fin(s.assign[r].cost, 1.8);
    }
  } else {
    for (let r = 0; r < 4; r++) {
      assignCol[r] = clamp(Math.round(fin(aBuf[r * 4 + 1], r)), 0, 3);
      assignCost[r] = fin(aBuf[r * 4 + 2], 1.9);
    }
    assignCol[4] = 4;
    assignCost[4] = fin(eBuf[11 * 4 + 3], 1.68);
    assignCol[5] = 5;
    assignCost[5] = fin(eBuf[13 * 4 + 3], 1.85);
  }

  // Build 6x6 cost matrix
  const matrix = Array.isArray(s.matrix) && s.matrix.length === 6
    ? s.matrix
    : Array.from({ length: 6 }, (_, r) =>
        Array.from({ length: 6 }, (_, c) => {
          if (assignCol[r] === c) return assignCost[r];
          const edgeHint = fin(eBuf[((r * 6 + c) % 14) * 4 + 3], 1.8);
          return assignCost[r] + 0.45 + ((edgeHint * 0.73 + ((r * 3 + c * 5) % 7) * 0.24) % 1.9);
        }),
      );

  const flowCost = fin(s.flowCost, wm && wm.w.get_flow_cost ? wm.w.get_flow_cost() : 48.79);
  const flowTotal = fin(s.flowTotal, wm && wm.w.get_flow_total ? wm.w.get_flow_total() : 9.0);
  const assignTotal = fin(s.assignCost, wm && wm.w.get_flow_assign_cost ? wm.w.get_flow_assign_cost() : 7.84);
  const dualGap = fin(s.dualGap, wm && wm.w.get_flow_dual_gap ? wm.w.get_flow_dual_gap() : 8.88e-16);
  const iters = Math.max(1, Math.round(fin(s.iters, wm && wm.w.get_flow_iters ? wm.w.get_flow_iters() : 3)));
  const allocs = Math.max(0, Math.round(fin(s.allocs, wm && wm.w.get_u32 ? wm.w.get_u32(10) : 0)));

  return {
    nodes, edges, assignCol, assignCost, matrix, flowCost, flowTotal, assignTotal, dualGap, iters, allocs,
    selectedNode: Number.isInteger(s.selectedNode) ? s.selectedNode : -1,
    time: fin(s.time, 0),
    reducedMotion: Boolean(s.reducedMotion),
  };
}

export function drawPotentialFlowStage(ctx, w, h, state = {}) {
  const layout = computeStageLayout(w, h);
  const { W, H, mainRect, sideRect, stacked } = layout;
  const cam = getCam(state);
  const ptr = getPointer(state);
  const d = extractPotentialFlowState(state);

  paintBed(ctx, W, H);
  drawHeaderBar(ctx, W, "TRANSSHIPMENT NETWORK · DUAL POTENTIALS π_i", "POTENTIAL FLOW", [
    { text: `COST ${d.flowCost.toFixed(2)}`, color: PAL.signal, border: PAL.signal },
    { text: `FLOW ${d.flowTotal.toFixed(1)}`, color: PAL.info },
    { text: `HUNG ${d.assignTotal.toFixed(2)}`, color: PAL.ok },
    { text: `DGAP ${fmtSci(d.dualGap)}`, color: PAL.muted },
  ]);

  const body = drawPlate(
    ctx,
    mainRect,
    stacked ? "MIN-COST TRANSSHIPMENT" : "MINIMUM-COST TRANSSHIPMENT NETWORK · DUAL POTENTIALS π_i",
    `COST=${d.flowCost.toFixed(2)} · FLOW=${d.flowTotal.toFixed(1)}`,
    PAL.signal,
    PAL.info,
  );

  const nodeHits = [];
  const placeTag = createTagPlacer({ x: body.x, y: body.y, w: body.w, h: Math.max(40, body.h - 22) });

  ctx.save();
  ctx.beginPath();
  ctx.rect(body.x, body.y, body.w, body.h);
  ctx.clip();

  drawGraticule(ctx, body, stacked ? 6 : 8, stacked ? 4 : 6);

  const cx = body.x + body.w * 0.5;
  const cy = body.y + (body.h - 16) * 0.5;
  const gw = body.w * 0.90 * cam.zoom;
  const gh = (body.h - 24) * 0.84 * cam.zoom;
  const gx = cx - gw * 0.5 + cam.x * cam.zoom;
  const gy = cy - gh * 0.5 + cam.y * cam.zoom;

  const nodePts = d.nodes.map((nd) => [fin(gx + nd.pos[0] * gw), fin(gy + nd.pos[1] * gh)]);
  const nw = clamp(Math.round(body.w * 0.088), stacked ? 42 : 48, 64);
  const nh = stacked ? 28 : 34;

  // Draw directed edges sorted idle -> active -> saturated
  const sortedEdges = d.edges.slice().sort((a, b) => a.sat - b.sat);
  for (const ed of sortedEdges) {
    const a = nodePts[ed.u];
    const b = nodePts[ed.v];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const padA = Math.abs(ux) > Math.abs(uy) ? nw * 0.52 : nh * 0.56;
    const padB = Math.abs(ux) > Math.abs(uy) ? nw * 0.56 : nh * 0.60;
    const x0 = a[0] + ux * padA;
    const y0 = a[1] + uy * padA;
    const x1 = b[0] - ux * padB;
    const y1 = b[1] - uy * padB;

    const isSat = ed.sat >= 0.75;
    const isFlow = ed.sat > 0.04;
    const col = isSat ? PAL.signal : isFlow ? PAL.info : PAL.rule;
    const lw = isSat ? 2.3 : isFlow ? 1.7 : 1.0;

    drawArrow(ctx, x0, y0, x1, y1, col, lw, isFlow ? 7 : 5);

    if (isFlow) {
      const speed = d.reducedMotion ? 0 : 0.35 + 0.55 * ed.sat;
      const t1 = (d.time * speed + ed.idx * 0.17) % 1;
      const t2 = (t1 + 0.5) % 1;
      for (const tt of [t1, t2]) {
        const pxF = x0 + (x1 - x0) * tt;
        const pyF = y0 + (y1 - y0) * tt;
        drawSquareNode(ctx, pxF, pyF, 2.4, isSat ? PAL.focus : PAL.info);
      }
      if (!stacked || isSat) {
        const mx = x0 + (x1 - x0) * 0.48;
        const my = y0 + (y1 - y0) * 0.48;
        placeTag(ctx, mx, my - 9, `${Math.round(ed.sat * 100)}%·c${ed.cost.toFixed(1)}`, col, PAL.rule, "center");
      }
    }
  }

  // Clickable supply/demand transshipment nodes
  let hoveredNode = -1;
  for (let i = 0; i < d.nodes.length; i++) {
    const nd = d.nodes[i];
    const [nx, ny] = nodePts[i];
    const rx = Math.round(nx - nw * 0.5);
    const ry = Math.round(ny - nh * 0.5);
    const rect = { x: rx, y: ry, w: nw, h: nh };
    const hit = {
      index: i,
      name: nd.name,
      role: nd.role,
      x: nx,
      y: ny,
      w: nw,
      h: nh,
      rect,
      potential: nd.potential,
      label: `NODE ${nd.name} (${nd.role}) · π=${nd.potential.toFixed(3)}`,
    };
    nodeHits.push(hit);
    if (ptr && inRect(ptr, rect)) hoveredNode = i;
  }

  const activeNode = hoveredNode >= 0 ? hoveredNode : d.selectedNode;
  for (let i = 0; i < nodeHits.length; i++) {
    const hit = nodeHits[i];
    const isAct = i === activeNode;
    const isSink = i === d.nodes.length - 1;
    const isSrc = i === 0;
    const topCol = isSink ? PAL.signal : isSrc ? PAL.ok : hit.potential > 0.5 ? PAL.signal : PAL.info;

    ctx.fillStyle = isAct ? PAL.raised : PAL.face;
    ctx.fillRect(hit.rect.x, hit.rect.y, hit.rect.w, hit.rect.h);
    ctx.fillStyle = topCol;
    ctx.fillRect(hit.rect.x, hit.rect.y, hit.rect.w, 2);
    ctx.strokeStyle = isAct ? PAL.focus : isSrc || isSink ? PAL.edge : PAL.rule;
    ctx.lineWidth = isAct ? 1.4 : 1;
    ctx.strokeRect(hit.rect.x + 0.5, hit.rect.y + 0.5, hit.rect.w - 1, hit.rect.h - 1);

    ctx.font = `600 ${stacked ? 10 : 11.5}px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(hit.name, hit.x, hit.rect.y + (stacked ? 3 : 5));

    ctx.font = `500 ${stacked ? 7.6 : 8.2}px ${FONT_MONO}`;
    ctx.fillStyle = topCol;
    ctx.textBaseline = "bottom";
    ctx.fillText(`π=${hit.potential.toFixed(2)}`, hit.x, hit.rect.y + hit.rect.h - (stacked ? 2 : 4));
  }

  // Bottom legend strip
  const legY = body.y + body.h - 11;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const legend = stacked
    ? [[PAL.signal, "SAT>=75%"], [PAL.info, "FLOW"], [PAL.rule, "IDLE"]]
    : [[PAL.signal, "SATURATED (>=75%)"], [PAL.info, "ACTIVE FLOW"], [PAL.rule, "IDLE"]];
  let lx = body.x + 8;
  for (const [col, txt] of legend) {
    ctx.fillStyle = col;
    ctx.fillRect(lx, legY - 3, 9, 6);
    ctx.fillStyle = PAL.muted;
    ctx.fillText(txt, lx + 12, legY);
    lx += Math.ceil(ctx.measureText(txt).width) + 22;
  }

  if (hoveredNode >= 0) {
    const hn = nodeHits[hoveredNode];
    const outDeg = d.edges.filter((e) => e.u === hoveredNode && e.sat > 0.04).length;
    const inDeg = d.edges.filter((e) => e.v === hoveredNode && e.sat > 0.04).length;
    drawTooltip(ctx, body, hn.x, hn.y, [
      `NODE ${hn.name} [${hn.role}]`,
      `DUAL POTENTIAL π = ${hn.potential.toFixed(4)}`,
      `ACTIVE ARCS: IN ${inDeg} · OUT ${outDeg}`,
    ]);
  }
  ctx.restore();

  // Right drafting plate: 6x6 Hungarian Assignment Cost Matrix (Field Signals thermal tiles)
  const sBody = drawPlate(ctx, sideRect, "6×6 HUNGARIAN MATRIX", `OPT=${d.assignTotal.toFixed(2)}`, PAL.signal, PAL.ok);
  const wideSide = sBody.w > sBody.h * 1.35;

  const matAreaW = wideSide ? Math.floor(sBody.w * 0.56) : sBody.w;
  const matAreaH = wideSide ? sBody.h : Math.max(148, Math.floor(sBody.h * 0.60));
  const padL = 24;
  const padT = 18;
  const padR = 8;
  const padB = 8;
  const gridW = Math.max(84, matAreaW - padL - padR);
  const gridH = Math.max(84, matAreaH - padT - padB);
  const cw = gridW / 6;
  const ch = gridH / 6;
  const mx0 = sBody.x + padL;
  const my0 = sBody.y + padT;

  let minCost = Infinity;
  let maxCost = -Infinity;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const v = fin(d.matrix[r][c], 1);
      if (v < minCost) minCost = v;
      if (v > maxCost) maxCost = v;
    }
  }
  const spanCost = Math.max(0.1, maxCost - minCost);

  let hoveredCell = null;
  ctx.save();
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = 0; c < 6; c++) {
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`J${c + 1}`, mx0 + (c + 0.5) * cw, my0 - 8);
  }

  for (let r = 0; r < 6; r++) {
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.fillText(`A${r + 1}`, mx0 - 5, my0 + (r + 0.5) * ch);
    ctx.textAlign = "center";
    for (let c = 0; c < 6; c++) {
      const cx0 = mx0 + c * cw;
      const cy0 = my0 + r * ch;
      const cellRect = { x: Math.round(cx0), y: Math.round(cy0), w: Math.round(cw), h: Math.round(ch) };
      const val = fin(d.matrix[r][c], 1);
      const isMatch = d.assignCol[r] === c;
      const norm = clamp((val - minCost) / spanCost, 0, 1);
      // Lower cost = warmer signal emphasis; thermal tile toned so text stays high-contrast
      const thermal = fieldColor(isMatch ? 0.52 : clamp(0.12 + (1 - norm) * 0.42, 0.08, 0.56));

      ctx.fillStyle = thermal;
      ctx.fillRect(cellRect.x + 1, cellRect.y + 1, Math.max(2, cellRect.w - 2), Math.max(2, cellRect.h - 2));
      ctx.fillStyle = isMatch ? hexAlpha(PAL.bed, 0.44) : hexAlpha(PAL.bed, 0.64);
      ctx.fillRect(cellRect.x + 1, cellRect.y + 1, Math.max(2, cellRect.w - 2), Math.max(2, cellRect.h - 2));

      ctx.strokeStyle = isMatch ? PAL.signal : PAL.rule;
      ctx.lineWidth = isMatch ? 1.6 : 1;
      ctx.strokeRect(cellRect.x + 0.5, cellRect.y + 0.5, Math.max(1, cellRect.w - 1), Math.max(1, cellRect.h - 1));
      if (isMatch) {
        ctx.fillStyle = PAL.signal;
        ctx.fillRect(cellRect.x + 1, cellRect.y + 1, 4, 4);
      }

      if (ptr && inRect(ptr, cellRect)) {
        hoveredCell = { r, c, val, isMatch, x: cx0 + cw * 0.5, y: cy0 + ch * 0.5 };
        ctx.strokeStyle = PAL.focus;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cellRect.x + 1.5, cellRect.y + 1.5, Math.max(1, cellRect.w - 3), Math.max(1, cellRect.h - 3));
      }

      ctx.fillStyle = isMatch ? PAL.ink : PAL.secondary;
      ctx.font = `${isMatch ? 600 : 400} ${cw < 28 ? 7.4 : 8.2}px ${FONT_MONO}`;
      ctx.fillText(val.toFixed(1), cx0 + cw * 0.5, cy0 + ch * 0.5 + 0.5);
    }
  }
  ctx.restore();

  const kvRows = [
    ["FLOW COST", d.flowCost.toFixed(2), PAL.signal],
    ["ROUTED FLOW", d.flowTotal.toFixed(1), PAL.info],
    ["HUNGARIAN", d.assignTotal.toFixed(2), PAL.ok],
    ["DUAL GAP", fmtSci(d.dualGap), PAL.ok],
    ["SIMPLEX IT", String(d.iters), PAL.ink],
    ["HEAP ALLOCS", String(d.allocs), PAL.ok],
  ];
  if (wideSide) {
    const kvX = sBody.x + matAreaW + 2;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(px(kvX - 2), sBody.y + 4);
    ctx.lineTo(px(kvX - 2), sBody.y + sBody.h - 4);
    ctx.stroke();
    drawKvRows(ctx, kvX, sBody.y + 4, sBody.x + sBody.w - kvX - 2, sBody.h - 8, kvRows);
  } else {
    const kvY = sBody.y + matAreaH + 4;
    ctx.strokeStyle = PAL.rule;
    ctx.beginPath();
    ctx.moveTo(sBody.x, px(kvY - 3));
    ctx.lineTo(sBody.x + sBody.w, px(kvY - 3));
    ctx.stroke();
    drawKvRows(ctx, sBody.x, kvY, sBody.w, sBody.y + sBody.h - kvY - 4, kvRows);
  }

  if (hoveredCell) {
    drawTooltip(ctx, sBody, hoveredCell.x, hoveredCell.y, [
      `ASSIGN A${hoveredCell.r + 1} -> J${hoveredCell.c + 1}`,
      `COST = ${hoveredCell.val.toFixed(3)}`,
      hoveredCell.isMatch ? "STATUS: OPTIMAL MATCH" : "STATUS: NON-BASIC",
    ]);
  }

  return { mainRect, sideRect, nodeHits };
}
