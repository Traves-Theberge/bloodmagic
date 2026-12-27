// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Genomics & Molecular Biology Scopes (0px square plates, zero-dependency ES2022)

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

const ALN_PRESETS = ["Hemoglobin", "Zinc Finger", "TATA DNA", "CRISPR Indel"];
const PHY_PRESETS = ["Primate Cyt-b", "Long-Branch", "Ultrametric"];
const PHY_MODELS = ["JC69", "K2P", "p-dist"];
const PHY_TAXA = ["Human", "Chimp", "Gorilla", "Orang", "Gibbon", "Macaque"];
const RNA_PRESETS = ["UUCG Hairpin", "GNRA Loop", "Tandem Stems", "Cloverleaf"];
const PRO_PRESETS = ["TM Channel", "Acidic Helix", "Basic Defensin", "Kinase ORF"];

const OFF = {
  ALN_DP: 1024, ALN_Q: 18000, ALN_T: 18064, ALN_AQ: 18128, ALN_AT: 18224, ALN_CIGAR: 18320,
  ALN_FMTXT: 18416, ALN_FMPAT: 18512, ALN_BWT: 18544, ALN_FM_HITS: 18880, ALN_PATH: 19136,
  PHY_SEQS: 20480, PHY_DMAT: 20736, PHY_PMAT: 20992, PHY_NODES: 21248,
  RNA_SEQ: 28672, RNA_DB: 28736, RNA_PAIRS: 28928, RNA_MTN: 29184, RNA_BPP: 65984, RNA_ENT: 71168,
  PRO_DNA: 73728, PRO_AA: 74112, PRO_SS: 74208, PRO_ORFS: 74368, PRO_TITR: 74624, PRO_KD: 74880, PRO_KD_RAW: 75392, PRO_TM: 75904,
};

const G = {
  ALN_PRESET: 16, ALN_LOCAL: 17, ALN_MATRIX: 18, ALN_GAP_OPEN: 19, ALN_GAP_EXT: 20, ALN_FM_PAT: 21,
  ALN_SCORE: 22, ALN_VERIFIED: 23, ALN_QLEN: 24, ALN_TLEN: 25, ALN_ALEN: 26, ALN_CIGAR_LEN: 27,
  ALN_MATCHES: 28, ALN_GAPS: 29, ALN_PATH_LEN: 30, ALN_FM_TLEN: 31, ALN_FM_PLEN: 32, ALN_FM_CNT: 33,
  PHY_PRESET: 40, PHY_MODEL: 41, PHY_ALGO: 42, PHY_PERTURB: 43, PHY_TAXA: 44, PHY_NODES: 45, PHY_ROOT: 46,
  PHY_TOT_LEN: 47, PHY_RMSE: 48, PHY_MAX_ERR: 49, PHY_RF_DIST: 50, PHY_RF_REF: 51, PHY_ULTRAMETRIC: 52,
  RNA_PRESET: 64, RNA_ALGO: 65, RNA_TEMP_C: 66, RNA_MIN_LOOP: 67, RNA_LEN: 68, RNA_MFE_CAL: 69,
  RNA_PAIRS: 70, RNA_NUSS_PAIRS: 71, RNA_STEMS: 72, RNA_GNRA: 73, RNA_ENS_DG: 74, RNA_MEAN_ENT: 75, RNA_MAX_MTN: 76,
  PRO_PRESET: 88, PRO_PH_X10: 89, PRO_TM_WIN: 90, PRO_TM_THR_X10: 91, PRO_MASS_MODE: 92, PRO_DNA_LEN: 93, PRO_AA_LEN: 94,
  PRO_ORF_CNT: 95, PRO_BEST_FRAME: 96, PRO_MW: 97, PRO_EXT_RED: 98, PRO_EXT_OX: 99, PRO_PI: 100, PRO_Q_PROBE: 101,
  PRO_GRAVY: 102, PRO_TM_CNT: 103, PRO_HELIX_PCT: 104, PRO_SHEET_PCT: 105, PRO_TURN_PCT: 106, PRO_KD_LEN: 107,
};

const FIELD_STOPS = [
  [0.00, 5, 6, 7],
  [0.18, 14, 24, 34],
  [0.42, 34, 78, 104],
  [0.64, 156, 203, 219],
  [0.82, 246, 203, 115],
  [0.95, 255, 113, 61],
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
  const f = (t - s0[0]) / Math.max(1e-6, s1[0] - s0[0]);
  const r = Math.round(s0[1] + (s1[1] - s0[1]) * f);
  const g = Math.round(s0[2] + (s1[2] - s0[2]) * f);
  const b = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  FIELD_LUT[i] = `rgb(${r},${g},${b})`;
}

const DECODER = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;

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

function residueColor(ch, isProtein) {
  if (!isProtein) {
    if (ch === "A") return PAL.ok;
    if (ch === "T" || ch === "U") return PAL.warn;
    if (ch === "G") return PAL.signal;
    if (ch === "C") return PAL.info;
    return PAL.muted;
  }
  if ("AVILMFWP".includes(ch)) return PAL.warn;
  if ("STNQYC".includes(ch)) return PAL.info;
  if ("KRH".includes(ch)) return PAL.ok;
  if ("DE".includes(ch)) return PAL.fault;
  if (ch === "G") return PAL.secondary;
  return PAL.muted;
}

function decodeUtf8(buf, byteOffset, len) {
  if (!buf || len <= 0 || byteOffset < 0 || byteOffset + len > buf.byteLength) return "";
  const bytes = new Uint8Array(buf, byteOffset, len);
  if (DECODER) return DECODER.decode(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function getMemView(state) {
  if (!state || !state.memory || !Number.isFinite(state.basePtr)) return null;
  const buf = state.memory.buffer || state.memory;
  const bp = state.basePtr | 0;
  if (!buf || bp < 0 || bp + 512 > buf.byteLength) return null;
  return {
    buf,
    bp,
    u: new Uint32Array(buf, bp, 128),
    iv: new Int32Array(buf, bp, 128),
    fv: new Float32Array(buf, bp, 128),
    u32At: (off, n) => {
      const safe = Math.max(0, Math.min(n | 0, Math.floor((buf.byteLength - bp - off) / 4)));
      return safe > 0 ? new Uint32Array(buf, bp + off, safe) : new Uint32Array(0);
    },
    i32At: (off, n) => {
      const safe = Math.max(0, Math.min(n | 0, Math.floor((buf.byteLength - bp - off) / 4)));
      return safe > 0 ? new Int32Array(buf, bp + off, safe) : new Int32Array(0);
    },
    f32At: (off, n) => {
      const safe = Math.max(0, Math.min(n | 0, Math.floor((buf.byteLength - bp - off) / 4)));
      return safe > 0 ? new Float32Array(buf, bp + off, safe) : new Float32Array(0);
    },
    utf8: (off, len) => decodeUtf8(buf, bp + off, Math.max(0, len | 0)),
  };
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

  const narrow = w < 580;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);

  let rx = w - 6;
  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  const drawnBadges = [];
  const minLeft = Math.min(w - 16, Math.max(Math.min(titleW + 16, narrow ? 150 : 280), narrow ? 96 : 200));
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
    if (rx - bw < minLeft) break;
    const bx = Math.round(rx - bw);
    drawnBadges.push({ ...b, bx, bw });
    rx = bx - 5;
  }

  ctx.font = `600 ${narrow ? 10 : 11}px ${FONT_COND}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(36, rx - 14)), 10, hh * 0.5 + 0.5);

  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  for (const b of drawnBadges) {
    ctx.fillStyle = b.bg || PAL.bed;
    ctx.fillRect(b.bx, 4, b.bw, hh - 8);
    ctx.strokeStyle = b.border || PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(b.bx + 0.5, 4.5, b.bw - 1, hh - 9);
    ctx.fillStyle = b.color || PAL.secondary;
    ctx.textAlign = "center";
    ctx.fillText(b.text, b.bx + b.bw * 0.5, hh * 0.5 + 0.5);
  }
  return hh;
}

function drawPlate(ctx, x, y, w, h, title, rightText = "", rightColor = PAL.muted, borderCol = PAL.rule) {
  const rx = Math.round(fin(x));
  const ry = Math.round(fin(y));
  const rw = Math.max(14, Math.round(fin(w, 14)));
  const rh = Math.max(14, Math.round(fin(h, 14)));
  ctx.fillStyle = PAL.stage;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  const th = title || rightText ? 18 : 0;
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
    if (rightText && rw >= 118) {
      ctx.font = `600 8.2px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.56) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.2px ${FONT_COND}`;
      const maxTitleW = Math.max(18, rw - 14 - (drawRight ? rightW + 8 : 0));
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `600 8.2px ${FONT_MONO}`;
      ctx.fillStyle = rightColor;
      ctx.textAlign = "right";
      ctx.fillText(rightText, rx + rw - 6, ry + th * 0.5 + 1);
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
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.5);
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

function drawPolyline(ctx, pts, color, width = 1.5, dashed = false) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(fin(pts[0][0]), fin(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(fin(pts[i][0]), fin(pts[i][1]));
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
  ctx.restore();
}

function drawSquareMarker(ctx, cx, cy, size, fill, stroke = null) {
  const half = size * 0.5;
  const rx = Math.round(fin(cx) - half);
  const ry = Math.round(fin(cy) - half);
  const s = Math.max(2, Math.round(size));
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, s, s);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, s - 1, s - 1);
  }
}

// ============================================================================
// STAGE 0: SEQUENCE ALIGNMENT (DP HEATMAP + ALIGNMENT TAPE + FM-INDEX BWT)
// ============================================================================
function buildAlignFallback() {
  const qStr = "VHLTPEEKSAVTALWGKVNVDEVG";
  const tStr = "VHLTPVEKSAVTALWGKVNVEEVG";
  const qlen = qStr.length;
  const tlen = tStr.length;
  const dp = new Int32Array(36 * 36);
  const path = [];
  for (let i = 1; i <= qlen; i++) {
    for (let j = 1; j <= tlen; j++) {
      const m = qStr[i - 1] === tStr[j - 1] ? 5 : -2;
      const diag = dp[(i - 1) * 36 + (j - 1)] + m;
      const up = dp[(i - 1) * 36 + j] - 4;
      const left = dp[i * 36 + (j - 1)] - 4;
      dp[i * 36 + j] = Math.max(0, diag, up, left);
    }
  }
  for (let k = qlen; k >= 1; k--) path.push((k << 16) | k);
  return {
    presetIdx: 0,
    local: 1,
    isProt: 1,
    gapOpen: 11,
    gapExt: 1,
    score: dp[qlen * 36 + tlen],
    verified: 1,
    qlen,
    tlen,
    alen: qlen,
    matches: qlen - 2,
    gaps: 0,
    qStr,
    tStr,
    aq: qStr,
    at: tStr,
    cigar: `${qlen}M`,
    fmTxt: "ACGTTACGTTAGACGTTACGT",
    fmPat: "ACGTT",
    bwt: "TTG$TTAAAAACCCCGTTTGGG",
    fmHits: [0, 5, 12],
    dp,
    path: Uint32Array.from(path),
  };
}

function unpackAlignState(state) {
  const s = state || {};
  const mem = getMemView(s);
  if (mem) {
    const { u, iv } = mem;
    const qlen = clamp(u[G.ALN_QLEN], 0, 35) | 0;
    const tlen = clamp(u[G.ALN_TLEN], 0, 35) | 0;
    const alen = clamp(u[G.ALN_ALEN], 0, 96) | 0;
    const fmTlen = clamp(u[G.ALN_FM_TLEN], 0, 96) | 0;
    const fmPlen = clamp(u[G.ALN_FM_PLEN], 0, 32) | 0;
    const fmCnt = clamp(u[G.ALN_FM_CNT], 0, 32) | 0;
    const pathLen = clamp(u[G.ALN_PATH_LEN], 0, 128) | 0;
    if (qlen > 0 && tlen > 0) {
      return {
        presetIdx: clamp(u[G.ALN_PRESET], 0, ALN_PRESETS.length - 1) | 0,
        local: u[G.ALN_LOCAL] ? 1 : 0,
        isProt: u[G.ALN_MATRIX] ? 1 : 0,
        gapOpen: u[G.ALN_GAP_OPEN] | 0,
        gapExt: u[G.ALN_GAP_EXT] | 0,
        score: iv[G.ALN_SCORE] | 0,
        verified: u[G.ALN_VERIFIED] ? 1 : 0,
        qlen,
        tlen,
        alen,
        matches: u[G.ALN_MATCHES] | 0,
        gaps: u[G.ALN_GAPS] | 0,
        qStr: mem.utf8(OFF.ALN_Q, qlen),
        tStr: mem.utf8(OFF.ALN_T, tlen),
        aq: mem.utf8(OFF.ALN_AQ, alen),
        at: mem.utf8(OFF.ALN_AT, alen),
        cigar: mem.utf8(OFF.ALN_CIGAR, clamp(u[G.ALN_CIGAR_LEN], 0, 64)),
        fmTxt: mem.utf8(OFF.ALN_FMTXT, fmTlen),
        fmPat: mem.utf8(OFF.ALN_FMPAT, fmPlen),
        bwt: mem.utf8(OFF.ALN_BWT, fmTlen + 1),
        fmHits: Array.from(mem.u32At(OFF.ALN_FM_HITS, fmCnt)),
        dp: mem.i32At(OFF.ALN_DP, 36 * 36),
        path: mem.u32At(OFF.ALN_PATH, pathLen),
      };
    }
  }
  if (s.qStr && s.tStr && s.dp) {
    return {
      presetIdx: clamp(s.presetIdx ?? 0, 0, ALN_PRESETS.length - 1) | 0,
      local: s.local ?? 1,
      isProt: s.isProt ?? 1,
      gapOpen: s.gapOpen ?? 11,
      gapExt: s.gapExt ?? 1,
      score: fin(s.score, 0),
      verified: s.verified ?? 1,
      qlen: s.qStr.length,
      tlen: s.tStr.length,
      alen: (s.aq || s.qStr).length,
      matches: fin(s.matches, 0),
      gaps: fin(s.gaps, 0),
      qStr: String(s.qStr),
      tStr: String(s.tStr),
      aq: String(s.aq || s.qStr),
      at: String(s.at || s.tStr),
      cigar: String(s.cigar || ""),
      fmTxt: String(s.fmTxt || "ACGTTACGTTAGACGTTACGT"),
      fmPat: String(s.fmPat || "ACGTT"),
      bwt: String(s.bwt || "TTG$TTAAAAACCCCGTTTGGG"),
      fmHits: Array.isArray(s.fmHits) ? s.fmHits : [],
      dp: s.dp,
      path: s.path || [],
    };
  }
  return buildAlignFallback();
}

export function drawSeqAlignStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 1200));
  const H = Math.max(200, fin(h, 520));
  const compact = W < 580;
  const ptr = getPointer(state);
  const d = unpackAlignState(state);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const idPct = d.alen > 0 ? ((d.matches * 100) / d.alen).toFixed(1) : "0.0";
  const hh = drawHeaderBar(
    ctx,
    W,
    `SEQ ALIGN · ${ALN_PRESETS[d.presetIdx] || "CUSTOM"}`,
    `ALIGN · ${ALN_PRESETS[d.presetIdx] || "ALN"}`,
    [
      { text: d.local ? "SW LOCAL" : "NW GLOBAL", color: PAL.info, border: hexAlpha(PAL.info, 0.45) },
      { text: d.isProt ? "BLOSUM62" : "DNA +2/-1", color: PAL.secondary },
      { text: `SCORE ${d.score}`, color: PAL.warn, border: hexAlpha(PAL.warn, 0.45) },
      {
        text: d.verified ? "SCORE VERIFIED" : "SCORE ERR",
        color: d.verified ? PAL.ok : PAL.fault,
        border: hexAlpha(d.verified ? PAL.ok : PAL.fault, 0.55),
      },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const bodyY = hh + pad;
  const bodyH = Math.max(120, H - bodyY - pad);

  let dpBox;
  let tapeBox;
  let fmBox;
  if (compact) {
    const dpH = Math.floor(bodyH * 0.48);
    const tapeH = Math.floor(bodyH * 0.27);
    const fmH = Math.max(60, bodyH - dpH - tapeH - gap * 2);
    dpBox = { x: pad, y: bodyY, w: W - pad * 2, h: dpH };
    tapeBox = { x: pad, y: bodyY + dpH + gap, w: W - pad * 2, h: tapeH };
    fmBox = { x: pad, y: bodyY + dpH + tapeH + gap * 2, w: W - pad * 2, h: fmH };
  } else {
    const leftW = Math.floor((W - pad * 2 - gap) * 0.54);
    const rightW = W - pad * 2 - gap - leftW;
    const topH = Math.floor((bodyH - gap) * 0.52);
    const botH = bodyH - gap - topH;
    dpBox = { x: pad, y: bodyY, w: leftW, h: bodyH };
    tapeBox = { x: pad + leftW + gap, y: bodyY, w: rightW, h: topH };
    fmBox = { x: pad + leftW + gap, y: bodyY + topH + gap, w: rightW, h: botH };
  }

  // ---- LEFT: DP MATRIX HEATMAP & OPTIMAL TRACEBACK STAIRCASE ----
  const dpPlate = drawPlate(
    ctx,
    dpBox.x,
    dpBox.y,
    dpBox.w,
    dpBox.h,
    d.local ? "SMITH-WATERMAN DP MATRIX" : "NEEDLEMAN-WUNSCH DP MATRIX",
    `GAP -${d.gapOpen}/-${d.gapExt} · PATH ${d.path.length}`,
    PAL.muted
  );

  const cellHits = [];
  const axisL = compact ? 16 : 22;
  const axisT = compact ? 15 : 19;
  const readoutH = compact ? 17 : 20;
  const gx = dpPlate.innerX + axisL + 4;
  const gy = dpPlate.innerY + axisT + 2;
  const gw = Math.max(40, dpPlate.innerW - axisL - 10);
  const gh = Math.max(40, dpPlate.innerH - axisT - readoutH - 6);
  const cw = gw / Math.max(1, d.tlen);
  const ch = gh / Math.max(1, d.qlen);

  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 1; i <= d.qlen; i++) {
    for (let j = 1; j <= d.tlen; j++) {
      const v = d.dp[i * 36 + j];
      if (v > -1e7) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }
  if (!Number.isFinite(minV)) { minV = 0; maxV = 1; }
  const span = Math.max(1, maxV - minV);

  const pathSet = new Set();
  const pathCoords = [];
  for (let k = 0; k < d.path.length; k++) {
    const packed = d.path[k];
    const pi = (packed >>> 16) & 0xffff;
    const pj = packed & 0xffff;
    if (pi >= 1 && pi <= d.qlen && pj >= 1 && pj <= d.tlen) {
      pathSet.add(pi * 64 + pj);
      pathCoords.push([pi, pj]);
    }
  }

  let hoveredCell = null;
  const selCell = state && state.selectedCell ? state.selectedCell : null;

  for (let i = 1; i <= d.qlen; i++) {
    for (let j = 1; j <= d.tlen; j++) {
      const v = d.dp[i * 36 + j];
      const rx = gx + (j - 1) * cw;
      const ry = gy + (i - 1) * ch;
      const t = v < -1e7 ? 0 : (v - minV) / span;
      ctx.fillStyle = fieldColor(t * 0.92);
      ctx.fillRect(rx, ry, Math.max(1, cw - (cw > 6 ? 0.6 : 0)), Math.max(1, ch - (ch > 6 ? 0.6 : 0)));

      const hit = { row: i, col: j, score: v, x: rx, y: ry, w: cw, h: ch };
      cellHits.push(hit);
      if (ptr && inRect(ptr, hit)) hoveredCell = hit;
      else if (!hoveredCell && selCell && selCell.row === i && selCell.col === j) hoveredCell = hit;
    }
  }

  // Highlight traceback staircase cells & arrows in #ff713d
  if (pathCoords.length > 0) {
    ctx.save();
    for (let k = 0; k < pathCoords.length; k++) {
      const [pi, pj] = pathCoords[k];
      const rx = gx + (pj - 1) * cw;
      const ry = gy + (pi - 1) * ch;
      ctx.fillStyle = hexAlpha(PAL.signal, k === 0 ? 0.42 : 0.24);
      ctx.fillRect(rx, ry, cw, ch);
      ctx.strokeStyle = k === 0 ? PAL.ink : PAL.signal;
      ctx.lineWidth = k === 0 ? 1.5 : 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
    }

    if (pathCoords.length > 1) {
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = compact ? 1.4 : 2;
      ctx.beginPath();
      for (let k = pathCoords.length - 1; k >= 0; k--) {
        const [pi, pj] = pathCoords[k];
        const cx = gx + (pj - 0.5) * cw;
        const cy = gy + (pi - 0.5) * ch;
        if (k === pathCoords.length - 1) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();

      // Directional chevron ticks along traceback staircase
      const stepArrow = Math.max(1, Math.floor(pathCoords.length / 7));
      ctx.fillStyle = PAL.ink;
      for (let k = pathCoords.length - 2; k >= 0; k -= stepArrow) {
        const [pi0, pj0] = pathCoords[k + 1];
        const [pi1, pj1] = pathCoords[k];
        const x0 = gx + (pj0 - 0.5) * cw;
        const y0 = gy + (pi0 - 0.5) * ch;
        const x1 = gx + (pj1 - 0.5) * cw;
        const y1 = gy + (pi1 - 0.5) * ch;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        if (len >= 4) {
          const ux = dx / len;
          const uy = dy / len;
          const nx = -uy;
          const ny = ux;
          const tipX = (x0 + x1) * 0.5 + ux * 2.5;
          const tipY = (y0 + y1) * 0.5 + uy * 2.5;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - ux * 4.5 + nx * 2.4, tipY - uy * 4.5 + ny * 2.4);
          ctx.lineTo(tipX - ux * 4.5 - nx * 2.4, tipY - uy * 4.5 - ny * 2.4);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    const [pkI, pkJ] = pathCoords[0];
    drawSquareMarker(ctx, gx + (pkJ - 0.5) * cw, gy + (pkI - 0.5) * ch, Math.min(7, Math.max(4, Math.min(cw, ch) * 0.5)), PAL.ink, PAL.signal);
    ctx.restore();
  }

  // Matrix border
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(gx) + 0.5, Math.round(gy) + 0.5, Math.round(gw) - 1, Math.round(gh) - 1);

  // Residue axes
  ctx.save();
  const axisFont = cw < 11 || ch < 10 ? 7.5 : 8.6;
  ctx.font = `600 ${axisFont}px ${FONT_MONO}`;
  const colStride = cw < 9 ? 2 : 1;
  const rowStride = ch < 8.5 ? 2 : 1;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (let j = 0; j < d.tlen; j += colStride) {
    const chT = d.tStr[j] || "?";
    const isHovCol = hoveredCell && hoveredCell.col === j + 1;
    ctx.fillStyle = isHovCol ? PAL.signal : residueColor(chT, d.isProt);
    ctx.fillText(chT, gx + (j + 0.5) * cw, gy - 3);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < d.qlen; i += rowStride) {
    const chQ = d.qStr[i] || "?";
    const isHovRow = hoveredCell && hoveredCell.row === i + 1;
    ctx.fillStyle = isHovRow ? PAL.signal : residueColor(chQ, d.isProt);
    ctx.fillText(chQ, gx - 4, gy + (i + 0.5) * ch);
  }
  ctx.restore();

  // Hovered / selected cell outline & live readout strip
  const activeCell = hoveredCell || (pathCoords.length > 0 ? {
    row: pathCoords[0][0],
    col: pathCoords[0][1],
    score: d.dp[pathCoords[0][0] * 36 + pathCoords[0][1]],
    x: gx + (pathCoords[0][1] - 1) * cw,
    y: gy + (pathCoords[0][0] - 1) * ch,
    w: cw,
    h: ch,
  } : null);

  if (hoveredCell) {
    ctx.strokeStyle = PAL.focus;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hoveredCell.x + 0.5, hoveredCell.y + 0.5, Math.max(2, hoveredCell.w - 1), Math.max(2, hoveredCell.h - 1));
  }

  const roY = dpPlate.innerY + dpPlate.innerH - readoutH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(dpPlate.innerX, roY, dpPlate.innerW, readoutH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(dpPlate.innerX, px(roY));
  ctx.lineTo(dpPlate.innerX + dpPlate.innerW, px(roY));
  ctx.stroke();

  ctx.font = `600 ${compact ? 8 : 8.6}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  if (activeCell) {
    const qi = d.qStr[activeCell.row - 1] || "-";
    const tj = d.tStr[activeCell.col - 1] || "-";
    const onPath = pathSet.has(activeCell.row * 64 + activeCell.col);
    const cellLabel = `${hoveredCell ? "SEL" : "PEAK"} H[${activeCell.row},${activeCell.col}]=${activeCell.score} · q:${qi} vs t:${tj}${onPath ? " · TRACEBACK" : ""}`;
    ctx.textAlign = "left";
    ctx.fillStyle = onPath ? PAL.signal : PAL.ink;
    ctx.fillText(fitText(ctx, cellLabel, dpPlate.innerW - 78), dpPlate.innerX + 6, roY + readoutH * 0.5 + 0.5);
  }
  // Mini thermal scale legend on right of readout bar
  const legW = compact ? 42 : 56;
  const legX = dpPlate.innerX + dpPlate.innerW - legW - 6;
  const legY = roY + Math.floor((readoutH - 6) * 0.5);
  for (let s = 0; s < 12; s++) {
    ctx.fillStyle = fieldColor(s / 11);
    ctx.fillRect(legX + (s / 12) * legW, legY, legW / 12 + 0.5, 6);
  }
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(legX + 0.5, legY + 0.5, legW - 1, 5);

  // ---- RIGHT-TOP: PAIRWISE ALIGNMENT TAPE & MATCH/MISMATCH/GAP MARKUP ----
  const tapePlate = drawPlate(
    ctx,
    tapeBox.x,
    tapeBox.y,
    tapeBox.w,
    tapeBox.h,
    "PAIRWISE ALIGNMENT TAPE",
    `IDENT ${idPct}% · ${d.verified ? "VERIFIED" : "ERR"}`,
    d.verified ? PAL.ok : PAL.fault
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(tapePlate.innerX, tapePlate.innerY, tapePlate.innerW, tapePlate.innerH);
  ctx.clip();

  const tagY = tapePlate.innerY + 5;
  let tx = tapePlate.innerX + 6;
  const t1 = drawTag(ctx, tx, tagY, `CIGAR ${d.cigar || "--"}`, PAL.warn, PAL.face, hexAlpha(PAL.warn, 0.5));
  tx += t1.w + 5;
  const t2 = drawTag(ctx, tx, tagY, `ID ${idPct}%`, PAL.ok, PAL.face, hexAlpha(PAL.ok, 0.5));
  tx += t2.w + 5;
  if (tx + 82 < tapePlate.innerX + tapePlate.innerW) {
    drawTag(
      ctx,
      tx,
      tagY,
      d.verified ? "SCORE VERIFIED" : "VERIFY FAIL",
      d.verified ? PAL.ok : PAL.fault,
      PAL.face,
      hexAlpha(d.verified ? PAL.ok : PAL.fault, 0.55)
    );
  }

  const alen = Math.max(1, d.alen);
  const tapeTop = tagY + 20;
  const barReserve = compact ? 18 : 26;
  const tapeAvailH = Math.max(40, tapePlate.innerH - (tapeTop - tapePlate.innerY) - barReserve - 4);
  const lblW = compact ? 16 : 22;
  const stripX = tapePlate.innerX + lblW + 6;
  const stripW = Math.max(60, tapePlate.innerW - lblW - 12);

  // Use 2 rows if needed to keep columns readable without overlap
  const minCellW = compact ? 10 : 12;
  const twoRows = alen * minCellW > stripW && tapeAvailH >= 86;
  const colsPerRow = twoRows ? Math.ceil(alen / 2) : alen;
  const colW = Math.min(24, stripW / Math.max(1, colsPerRow));
  const tileW = Math.max(5, colW - 1.5);
  const bandH = twoRows ? Math.floor(tapeAvailH * 0.5) : tapeAvailH;
  const tileH = clamp(Math.floor((bandH - 14) * 0.36), 11, 18);

  for (let band = 0; band < (twoRows ? 2 : 1); band++) {
    const startK = band * colsPerRow;
    const endK = Math.min(alen, startK + colsPerRow);
    const by = tapeTop + band * bandH;
    const qY = by + 2;
    const mY = qY + tileH + 5;
    const tY = mY + 7;

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("Q", tapePlate.innerX + 6, qY + tileH * 0.5);
    ctx.fillText("T", tapePlate.innerX + 6, tY + tileH * 0.5);

    for (let k = startK; k < endK; k++) {
      const cx = stripX + (k - startK) * colW;
      const qa = d.aq[k] || "-";
      const ta = d.at[k] || "-";
      const eq = qa === ta && qa !== "-";
      const gp = qa === "-" || ta === "-";
      const qCol = qa === "-" ? PAL.fault : residueColor(qa, d.isProt);
      const tCol = ta === "-" ? PAL.fault : residueColor(ta, d.isProt);

      ctx.fillStyle = hexAlpha(qCol, qa === "-" ? 0.14 : 0.2);
      ctx.fillRect(cx, qY, tileW, tileH);
      ctx.strokeStyle = hexAlpha(qCol, 0.55);
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, qY + 0.5, Math.max(1, tileW - 1), Math.max(1, tileH - 1));

      ctx.fillStyle = hexAlpha(tCol, ta === "-" ? 0.14 : 0.2);
      ctx.fillRect(cx, tY, tileW, tileH);
      ctx.strokeStyle = hexAlpha(tCol, 0.55);
      ctx.strokeRect(cx + 0.5, tY + 0.5, Math.max(1, tileW - 1), Math.max(1, tileH - 1));

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (tileW >= 7) {
        ctx.font = `700 ${tileW < 11 ? 7.8 : 9.2}px ${FONT_MONO}`;
        ctx.fillStyle = PAL.ink;
        ctx.fillText(qa, cx + tileW * 0.5, qY + tileH * 0.5 + 0.5);
        ctx.fillText(ta, cx + tileW * 0.5, tY + tileH * 0.5 + 0.5);
      }

      // Match / Mismatch / Gap markup (| : .)
      ctx.font = `700 8.5px ${FONT_MONO}`;
      ctx.fillStyle = eq ? PAL.ok : gp ? PAL.fault : PAL.warn;
      ctx.fillText(eq ? "|" : gp ? "." : ":", cx + tileW * 0.5, mY);
    }
  }

  // Conservation stacked composition bar
  const cBarY = tapePlate.innerY + tapePlate.innerH - (compact ? 14 : 18);
  const cBarW = tapePlate.innerW - 12;
  const subs = Math.max(0, d.alen - d.matches - d.gaps);
  const tot = Math.max(1, d.alen);
  const mW = (d.matches / tot) * cBarW;
  const sW = (subs / tot) * cBarW;
  const gW = (d.gaps / tot) * cBarW;
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(tapePlate.innerX + 6, cBarY, cBarW, 7);
  if (mW > 0) { ctx.fillStyle = PAL.ok; ctx.fillRect(tapePlate.innerX + 6, cBarY, mW, 7); }
  if (sW > 0) { ctx.fillStyle = PAL.warn; ctx.fillRect(tapePlate.innerX + 6 + mW, cBarY, sW, 7); }
  if (gW > 0) { ctx.fillStyle = PAL.fault; ctx.fillRect(tapePlate.innerX + 6 + mW + sW, cBarY, gW, 7); }
  if (!compact) {
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`MATCH ${d.matches}  ·  SUB ${subs}  ·  GAP ${d.gaps}`, tapePlate.innerX + 6, cBarY - 2);
  }
  ctx.restore();

  // ---- RIGHT-BOTTOM: FM-INDEX BWT LAST-COLUMN & EXACT PATTERN HIT LOCATOR ----
  const fmPlate = drawPlate(
    ctx,
    fmBox.x,
    fmBox.y,
    fmBox.w,
    fmBox.h,
    "FM-INDEX BWT & EXACT HIT LOCATOR",
    `PAT "${d.fmPat}" · ${d.fmHits.length} HITS`,
    d.fmHits.length > 0 ? PAL.signal : PAL.muted
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(fmPlate.innerX, fmPlate.innerY, fmPlate.innerW, fmPlate.innerH);
  ctx.clip();

  const fmTxt = d.fmTxt || "ACGTTACGTTAGACGTTACGT";
  const fmPat = d.fmPat || "ACGTT";
  const bwt = d.bwt || `${fmTxt}$`;
  const hitMask = new Uint8Array(fmTxt.length);
  for (const off of d.fmHits) {
    for (let k = 0; k < fmPat.length && off + k < fmTxt.length; k++) hitMask[off + k] = 1;
  }

  const fx0 = fmPlate.innerX + (compact ? 30 : 38);
  const fAvailW = Math.max(60, fmPlate.innerW - (compact ? 36 : 46));
  const rowGap = compact ? 6 : 10;
  const rowH = clamp(Math.floor((fmPlate.innerH - (compact ? 28 : 42)) * 0.42), 14, 22);
  const refY = fmPlate.innerY + (compact ? 8 : 14);
  const bwtY = refY + rowH + rowGap + (compact ? 6 : 12);

  // Reference text + #ff713d pattern hits
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("REF", fmPlate.innerX + 6, refY + rowH * 0.5);

  const refCell = Math.min(20, fAvailW / Math.max(1, fmTxt.length));
  for (let k = 0; k < fmTxt.length; k++) {
    const cx = fx0 + k * refCell;
    const isHit = hitMask[k] === 1;
    ctx.fillStyle = isHit ? hexAlpha(PAL.signal, 0.34) : PAL.face;
    ctx.fillRect(cx, refY, Math.max(2, refCell - 1), rowH);
    ctx.strokeStyle = isHit ? PAL.signal : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, refY + 0.5, Math.max(1, refCell - 2), rowH - 1);
    if (refCell >= 8) {
      ctx.font = `${isHit ? "700" : "500"} ${refCell < 11 ? 7.8 : 9}px ${FONT_MONO}`;
      ctx.fillStyle = isHit ? PAL.ink : residueColor(fmTxt[k], false);
      ctx.textAlign = "center";
      ctx.fillText(fmTxt[k], cx + (refCell - 1) * 0.5, refY + rowH * 0.5 + 0.5);
    }
  }

  // Hit start tick indices
  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.signal;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const off of d.fmHits) {
    if (off >= 0 && off < fmTxt.length) {
      ctx.fillText(`@${off}`, fx0 + off * refCell, refY + rowH + 2);
    }
  }

  // BWT last-column L tape
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.info;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("BWT", fmPlate.innerX + 6, bwtY + rowH * 0.5);

  const bwtCell = Math.min(20, fAvailW / Math.max(1, bwt.length));
  for (let k = 0; k < bwt.length; k++) {
    const chB = bwt[k];
    const cx = fx0 + k * bwtCell;
    const isSent = chB === "$";
    const cCol = isSent ? PAL.warn : residueColor(chB, false);
    ctx.fillStyle = isSent ? hexAlpha(PAL.warn, 0.3) : hexAlpha(cCol, 0.14);
    ctx.fillRect(cx, bwtY, Math.max(2, bwtCell - 1), rowH);
    ctx.strokeStyle = isSent ? PAL.warn : hexAlpha(cCol, 0.45);
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, bwtY + 0.5, Math.max(1, bwtCell - 2), rowH - 1);
    if (bwtCell >= 8) {
      ctx.font = `${isSent ? "700" : "600"} ${bwtCell < 11 ? 7.8 : 9}px ${FONT_MONO}`;
      ctx.fillStyle = isSent ? PAL.ink : cCol;
      ctx.textAlign = "center";
      ctx.fillText(chB, cx + (bwtCell - 1) * 0.5, bwtY + rowH * 0.5 + 0.5);
    }
  }

  // Bottom FM summary line
  const sumY = fmPlate.innerY + fmPlate.innerH - 8;
  if (sumY > bwtY + rowH + 6) {
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PAL.muted;
    const hitList = d.fmHits.length > 0 ? `[${d.fmHits.join(", ")}]` : "NONE";
    ctx.fillText(fitText(ctx, `EXACT OFFSETS: ${hitList} · |L|=${bwt.length}`, fmPlate.innerW - 12), fmPlate.innerX + 6, sumY);
  }
  ctx.restore();

  ctx.restore();
  return { cellHits };
}

// ============================================================================
// STAGE 1: PHYLOGENETICS (NJ/UPGMA PHYLOGRAM + SPLIT D/P DISTANCE MATRIX)
// ============================================================================
function buildPhyloFallback() {
  const nodesU = new Uint32Array(16 * 8);
  const nodesF = new Float32Array(16 * 8);
  const parent = [6, 6, 7, 8, 9, 10, 7, 8, 9, 10, 11];
  const xs = [0.22, 0.21, 0.24, 0.26, 0.29, 0.34, 0.18, 0.14, 0.10, 0.05, 0.0];
  const ys = [0.06, 0.24, 0.42, 0.60, 0.78, 0.94, 0.15, 0.29, 0.45, 0.62, 0.78];
  const bls = [0.04, 0.03, 0.10, 0.16, 0.24, 0.34, 0.04, 0.04, 0.05, 0.05, 0.0];
  for (let i = 0; i < 11; i++) {
    nodesU[i * 8] = parent[i];
    nodesF[i * 8 + 4] = bls[i];
    nodesF[i * 8 + 5] = xs[i];
    nodesF[i * 8 + 6] = ys[i];
  }
  const dmat = new Float32Array(36);
  const pmat = new Float32Array(36);
  const baseD = [
    [0.00, 0.07, 0.14, 0.22, 0.29, 0.41],
    [0.07, 0.00, 0.13, 0.21, 0.28, 0.40],
    [0.14, 0.13, 0.00, 0.20, 0.27, 0.39],
    [0.22, 0.21, 0.20, 0.00, 0.25, 0.36],
    [0.29, 0.28, 0.27, 0.25, 0.00, 0.33],
    [0.41, 0.40, 0.39, 0.36, 0.33, 0.00],
  ];
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      dmat[i * 6 + j] = baseD[i][j];
      pmat[i * 6 + j] = i === j ? 0 : Math.max(0.01, baseD[i][j] + ((i + j) % 2 ? 0.008 : -0.006));
    }
  }
  return {
    presetIdx: 0,
    modelIdx: 1,
    algo: 0,
    perturb: 0,
    taxaCount: 6,
    nodeCount: 11,
    root: 10,
    totLen: 0.983,
    rmse: 0.0072,
    maxErr: 0.014,
    rfDist: 0,
    rfRef: 0,
    ultrametric: 0,
    nodesU,
    nodesF,
    dmat,
    pmat,
    seqs: "ATGCTAGCTAGCATGCATGCTAGCTAGCATGAATGCTAGCCAGCATGAATGCTAGCCAGCTTGAATGCAAGCCAGCTTGAATGCAAGTTAGCTTGT",
  };
}

function unpackPhyloState(state) {
  const s = state || {};
  const mem = getMemView(s);
  if (mem) {
    const { u, fv } = mem;
    const nodeCount = clamp(u[G.PHY_NODES], 0, 16) | 0;
    if (nodeCount >= 6) {
      return {
        presetIdx: clamp(u[G.PHY_PRESET], 0, PHY_PRESETS.length - 1) | 0,
        modelIdx: clamp(u[G.PHY_MODEL], 0, PHY_MODELS.length - 1) | 0,
        algo: u[G.PHY_ALGO] ? 1 : 0,
        perturb: u[G.PHY_PERTURB] | 0,
        taxaCount: clamp(u[G.PHY_TAXA], 1, 6) | 0,
        nodeCount,
        root: clamp(u[G.PHY_ROOT], 0, nodeCount - 1) | 0,
        totLen: fin(fv[G.PHY_TOT_LEN], 0),
        rmse: fin(fv[G.PHY_RMSE], 0),
        maxErr: fin(fv[G.PHY_MAX_ERR], 0),
        rfDist: u[G.PHY_RF_DIST] | 0,
        rfRef: u[G.PHY_RF_REF] | 0,
        ultrametric: u[G.PHY_ULTRAMETRIC] ? 1 : 0,
        nodesU: mem.u32At(OFF.PHY_NODES, 16 * 8),
        nodesF: mem.f32At(OFF.PHY_NODES, 16 * 8),
        dmat: mem.f32At(OFF.PHY_DMAT, 36),
        pmat: mem.f32At(OFF.PHY_PMAT, 36),
        seqs: mem.utf8(OFF.PHY_SEQS, 96),
      };
    }
  }
  if (s.dmat && s.nodesF && s.nodesU) {
    return {
      presetIdx: clamp(s.presetIdx ?? 0, 0, PHY_PRESETS.length - 1) | 0,
      modelIdx: clamp(s.modelIdx ?? 1, 0, PHY_MODELS.length - 1) | 0,
      algo: s.algo ? 1 : 0,
      perturb: fin(s.perturb, 0),
      taxaCount: clamp(s.taxaCount ?? 6, 1, 6) | 0,
      nodeCount: clamp(s.nodeCount ?? 11, 6, 16) | 0,
      root: fin(s.root, 10),
      totLen: fin(s.totLen, 0),
      rmse: fin(s.rmse, 0),
      maxErr: fin(s.maxErr, 0),
      rfDist: fin(s.rfDist, 0),
      rfRef: fin(s.rfRef, 0),
      ultrametric: s.ultrametric ? 1 : 0,
      nodesU: s.nodesU,
      nodesF: s.nodesF,
      dmat: s.dmat,
      pmat: s.pmat || s.dmat,
      seqs: String(s.seqs || ""),
    };
  }
  return buildPhyloFallback();
}

export function drawPhyloStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 1200));
  const H = Math.max(200, fin(h, 520));
  const compact = W < 580;
  const ptr = getPointer(state);
  const d = unpackPhyloState(state);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const modelName = PHY_MODELS[d.modelIdx] || "K2P";
  const hh = drawHeaderBar(
    ctx,
    W,
    `PHYLOGENY · ${PHY_PRESETS[d.presetIdx] || "CLADE"}`,
    `PHYLO · ${modelName}`,
    [
      { text: d.algo === 0 ? "NEIGHBOR-JOINING" : "UPGMA", color: PAL.info, border: hexAlpha(PAL.info, 0.45) },
      { text: modelName, color: PAL.secondary },
      {
        text: d.ultrametric ? "ULTRAMETRIC" : "ADDITIVE",
        color: d.ultrametric ? PAL.ok : PAL.warn,
        border: hexAlpha(d.ultrametric ? PAL.ok : PAL.warn, 0.55),
      },
      { text: `RF ${d.rfDist}`, color: d.rfDist === 0 ? PAL.ok : PAL.signal },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const bodyY = hh + pad;
  const bodyH = Math.max(120, H - bodyY - pad);

  let treeBox;
  let matBox;
  if (compact) {
    const treeH = Math.floor((bodyH - gap) * 0.52);
    const matH = bodyH - gap - treeH;
    treeBox = { x: pad, y: bodyY, w: W - pad * 2, h: treeH };
    matBox = { x: pad, y: bodyY + treeH + gap, w: W - pad * 2, h: matH };
  } else {
    const leftW = Math.floor((W - pad * 2 - gap) * 0.56);
    const rightW = W - pad * 2 - gap - leftW;
    treeBox = { x: pad, y: bodyY, w: leftW, h: bodyH };
    matBox = { x: pad + leftW + gap, y: bodyY, w: rightW, h: bodyH };
  }

  // ---- LEFT: RECTANGULAR PHYLOGRAM ----
  const treePlate = drawPlate(
    ctx,
    treeBox.x,
    treeBox.y,
    treeBox.w,
    treeBox.h,
    d.algo === 0 ? "NEIGHBOR-JOINING RECTANGULAR PHYLOGRAM" : "UPGMA RECTANGULAR PHYLOGRAM",
    d.ultrametric ? "ULTRAMETRIC" : "ADDITIVE",
    d.ultrametric ? PAL.ok : PAL.warn
  );

  const showMsa = !compact && treePlate.innerW >= 470 && d.seqs.length >= 96;
  const labelReserve = showMsa ? 168 : (compact ? 62 : 76);
  const gx = treePlate.innerX + 16;
  const gy = treePlate.innerY + (compact ? 14 : 20);
  const gw = Math.max(70, treePlate.innerW - 26 - labelReserve);
  const gh = Math.max(60, treePlate.innerH - (compact ? 36 : 48));

  drawGrid(ctx, gx, gy, gw, gh, 6, 5);

  let maxX = 0.05;
  for (let i = 0; i < d.nodeCount; i++) {
    const nx = fin(d.nodesF[i * 8 + 5], 0);
    if (nx > maxX) maxX = nx;
  }
  const sx = (v) => gx + (fin(v, 0) / maxX) * gw;
  const sy = (v) => gy + clamp(fin(v, 0.5), 0, 1) * gh;

  // Build taxonHits first so hover/selection drives lineage highlighting in the same frame
  const taxonHits = [];
  let activeTaxon = Number.isInteger(state && state.selectedTaxon) ? state.selectedTaxon : -1;
  const rowHitH = Math.max(16, gh / Math.max(1, d.taxaCount));

  for (let i = 0; i < d.taxaCount; i++) {
    const cx = sx(d.nodesF[i * 8 + 5]);
    const cy = sy(d.nodesF[i * 8 + 6]);
    const hit = {
      idx: i,
      name: PHY_TAXA[i] || `T${i}`,
      x: Math.max(treePlate.innerX + 2, cx - 10),
      y: cy - rowHitH * 0.45,
      w: Math.max(40, treePlate.innerX + treePlate.innerW - Math.max(treePlate.innerX + 2, cx - 10) - 4),
      h: rowHitH * 0.9,
    };
    taxonHits.push(hit);
    if (ptr && inRect(ptr, hit)) activeTaxon = i;
  }

  const lineage = new Set();
  if (activeTaxon >= 0 && activeTaxon < d.nodeCount) {
    let cur = activeTaxon;
    let guard = 0;
    while (cur < d.nodeCount && !lineage.has(cur) && guard++ < 20) {
      lineage.add(cur);
      cur = d.nodesU[cur * 8];
    }
  }

  // Guide ticks from tips to taxon labels
  ctx.save();
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.7);
  ctx.setLineDash([2, 3]);
  ctx.lineWidth = 1;
  for (let i = 0; i < d.taxaCount; i++) {
    const cx = sx(d.nodesF[i * 8 + 5]);
    const cy = sy(d.nodesF[i * 8 + 6]);
    ctx.beginPath();
    ctx.moveTo(cx + 4, px(cy));
    ctx.lineTo(gx + gw + 8, px(cy));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Orthogonal branches (strict 90-degree corners, zero curves)
  for (let i = 0; i < d.nodeCount; i++) {
    const par = d.nodesU[i * 8];
    if (par >= d.nodeCount) continue;
    const x0 = sx(d.nodesF[par * 8 + 5]);
    const y0 = sy(d.nodesF[par * 8 + 6]);
    const x1 = sx(d.nodesF[i * 8 + 5]);
    const y1 = sy(d.nodesF[i * 8 + 6]);
    const bl = fin(d.nodesF[i * 8 + 4], 0);
    const inLin = activeTaxon >= 0 && lineage.has(i);
    const dimmed = activeTaxon >= 0 && !inLin;

    ctx.save();
    ctx.globalAlpha = dimmed ? 0.28 : 1;
    ctx.strokeStyle = inLin ? PAL.signal : (i < d.taxaCount ? PAL.ok : PAL.info);
    ctx.lineWidth = inLin ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(px(x0), px(y0));
    ctx.lineTo(px(x0), px(y1));
    ctx.lineTo(px(x1), px(y1));
    ctx.stroke();

    // Branch length annotation on spacious branches
    if (bl > 0.002 && Math.abs(x1 - x0) > (compact ? 26 : 30)) {
      ctx.font = `600 ${compact ? 7.4 : 8.2}px ${FONT_MONO}`;
      ctx.fillStyle = inLin ? PAL.signal : PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(bl.toFixed(3), (x0 + x1) * 0.5, y1 - 3);
    }
    ctx.restore();
  }

  // Nodes, taxon labels & optional MSA strip
  const s0 = d.seqs.slice(0, 16);
  for (let i = 0; i < d.nodeCount; i++) {
    const cx = sx(d.nodesF[i * 8 + 5]);
    const cy = sy(d.nodesF[i * 8 + 6]);
    const isLeaf = i < d.taxaCount;
    const isRoot = i === d.root;
    const inLin = activeTaxon >= 0 && lineage.has(i);

    const col = inLin ? PAL.signal : (isRoot ? PAL.warn : (isLeaf ? PAL.ok : PAL.info));
    drawSquareMarker(ctx, cx, cy, inLin ? 7 : (isLeaf ? 6 : 5), col, PAL.bed);

    if (isLeaf) {
      const lx = gx + gw + 10;
      const isActive = activeTaxon === i;
      if (isActive) {
        ctx.fillStyle = hexAlpha(PAL.signal, 0.15);
        ctx.fillRect(lx - 3, cy - 8, labelReserve - 4, 16);
        ctx.strokeStyle = hexAlpha(PAL.signal, 0.6);
        ctx.strokeRect(lx - 2.5, cy - 7.5, labelReserve - 5, 15);
      }
      ctx.font = `${isActive ? "700" : "600"} ${compact ? 8.8 : 9.6}px ${FONT_MONO}`;
      ctx.fillStyle = isActive ? PAL.signal : PAL.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(PHY_TAXA[i] || `T${i}`, lx, cy + 0.5);

      if (showMsa) {
        const seq = d.seqs.slice(i * 16, i * 16 + 16);
        const bx = lx + 56;
        for (let k = 0; k < 16; k++) {
          const ch = seq[k] || "N";
          const mut = ch !== s0[k];
          ctx.fillStyle = mut ? PAL.signal : hexAlpha(residueColor(ch, false), 0.3);
          ctx.fillRect(bx + k * 6.2, cy - 5, 5, 10);
        }
      }
    }
  }

  // Exact scale bar: 0.05 sub/site
  const scaleY = treePlate.innerY + treePlate.innerH - (compact ? 11 : 14);
  const scaleVal = 0.05;
  const barLen = clamp((scaleVal / maxX) * gw, 20, gw * 0.42);
  ctx.strokeStyle = PAL.warn;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(gx, px(scaleY));
  ctx.lineTo(gx + barLen, px(scaleY));
  ctx.moveTo(px(gx), scaleY - 3.5);
  ctx.lineTo(px(gx), scaleY + 3.5);
  ctx.moveTo(px(gx + barLen), scaleY - 3.5);
  ctx.lineTo(px(gx + barLen), scaleY + 3.5);
  ctx.stroke();
  ctx.font = `600 8.2px ${FONT_MONO}`;
  ctx.fillStyle = PAL.warn;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("0.05 sub/site", gx + barLen + 7, scaleY + 0.5);
  if (!compact) {
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(`PERTURB ${d.perturb} MUT · ${d.nodeCount} NODES`, treePlate.innerX + treePlate.innerW - 8, scaleY + 0.5);
  }

  // ---- RIGHT: SPLIT PAIRWISE DISTANCE MATRIX (UP: OBS D / LO: PAT P) + AUDIT STRIP ----
  const matPlate = drawPlate(
    ctx,
    matBox.x,
    matBox.y,
    matBox.w,
    matBox.h,
    "SPLIT DISTANCE MATRIX (UP: OBS D · LO: PAT P)",
    `${modelName} 6×6`,
    PAL.info
  );

  const auditH = compact ? 34 : 44;
  const matAreaH = Math.max(70, matPlate.innerH - auditH - 6);
  const rowLblW = compact ? 42 : 52;
  const colLblH = compact ? 14 : 18;
  const mx = matPlate.innerX + rowLblW + 4;
  const my = matPlate.innerY + colLblH + 4;
  const mw = Math.max(60, matPlate.innerW - rowLblW - 12);
  const mh = Math.max(54, matAreaH - colLblH - 6);
  const nTaxa = 6;
  const cw = mw / nTaxa;
  const ch = mh / nTaxa;

  let maxD = 0.05;
  for (let i = 0; i < 36; i++) {
    const dv = fin(d.dmat[i], 0);
    const pv = fin(d.pmat[i], 0);
    if (dv > maxD) maxD = dv;
    if (pv > maxD) maxD = pv;
  }

  ctx.save();
  for (let i = 0; i < nTaxa; i++) {
    const hiRow = activeTaxon === i;
    ctx.font = `600 ${compact ? 7.8 : 8.5}px ${FONT_MONO}`;
    ctx.fillStyle = hiRow ? PAL.signal : PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(PHY_TAXA[i].slice(0, compact ? 5 : 7), mx - 5, my + (i + 0.5) * ch);

    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(PHY_TAXA[i].slice(0, 3).toUpperCase(), mx + (i + 0.5) * cw, my - 3);

    for (let j = 0; j < nTaxa; j++) {
      const rx = mx + j * cw + 1;
      const ry = my + i * ch + 1;
      const rw = Math.max(4, cw - 2);
      const rh = Math.max(4, ch - 2);
      const isUpper = j > i;
      const val = i === j ? 0 : fin(isUpper ? d.dmat[i * 6 + j] : d.pmat[i * 6 + j], 0);
      const t = clamp(val / maxD, 0, 1);

      if (i === j) {
        ctx.fillStyle = PAL.face;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = PAL.rule;
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
        if (rw >= 24 && rh >= 12) {
          ctx.font = `600 7.4px ${FONT_MONO}`;
          ctx.fillStyle = PAL.muted;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(i === 0 ? "D\\P" : "—", rx + rw * 0.5, ry + rh * 0.5 + 0.5);
        }
      } else {
        ctx.fillStyle = fieldColor(0.12 + t * 0.8);
        ctx.fillRect(rx, ry, rw, rh);
        const hi = activeTaxon === i || activeTaxon === j;
        ctx.strokeStyle = hi ? PAL.signal : (isUpper ? hexAlpha(PAL.info, 0.35) : hexAlpha(PAL.ok, 0.35));
        ctx.lineWidth = hi ? 1.4 : 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

        if (rw >= 22 && rh >= 11) {
          ctx.font = `600 ${rw < 30 ? 7.4 : 8.4}px ${FONT_MONO}`;
          ctx.fillStyle = t > 0.52 ? PAL.bed : PAL.ink;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(val.toFixed(2), rx + rw * 0.5, ry + rh * 0.5 + 0.5);
        }
      }
    }
  }
  ctx.restore();

  // Bottom Live Audit Strip: TOT LEN, RMSE, MAX ERR, RF DIST
  const auY = matPlate.innerY + matPlate.innerH - auditH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(matPlate.innerX, auY, matPlate.innerW, auditH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(matPlate.innerX, px(auY));
  ctx.lineTo(matPlate.innerX + matPlate.innerW, px(auY));
  ctx.stroke();

  const auditItems = [
    ["TOT LEN", d.totLen.toFixed(3), PAL.warn],
    ["RMSE", d.rmse.toFixed(4), PAL.ok],
    ["MAX ERR", d.maxErr.toFixed(4), PAL.info],
    ["RF DIST", `${d.rfDist} (REF ${d.rfRef})`, d.rfDist === 0 ? PAL.ok : PAL.signal],
  ];
  const cellW = matPlate.innerW / auditItems.length;
  for (let k = 0; k < auditItems.length; k++) {
    const cx = matPlate.innerX + k * cellW;
    if (k > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(px(cx), auY + 3);
      ctx.lineTo(px(cx), auY + auditH - 3);
      ctx.stroke();
    }
    ctx.font = `600 ${compact ? 7.2 : 7.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(auditItems[k][0], cx + 6, auY + (compact ? 4 : 7));

    ctx.font = `700 ${compact ? 8.6 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = auditItems[k][2];
    ctx.textBaseline = "bottom";
    ctx.fillText(fitText(ctx, auditItems[k][1], cellW - 10), cx + 6, auY + auditH - (compact ? 4 : 7));
  }

  ctx.restore();
  return { taxonHits };
}

// ============================================================================
// STAGE 2: RNA FOLDING (ORTHOGONAL BRACKETS + MOUNTAIN/ENTROPY + BPP MATRIX)
// ============================================================================
function buildRnaFallback() {
  const seq = "GGGACCGAAAGGUCCC";
  const db = "((((((....))))))";
  const n = seq.length;
  const pairs = Uint32Array.from([0, 15, 1, 14, 2, 13, 3, 12, 4, 11, 5, 10]);
  const mtn = Int32Array.from([1, 2, 3, 4, 5, 6, 6, 6, 6, 6, 5, 4, 3, 2, 1, 0]);
  const bpp = new Float32Array(36 * 36);
  const ent = new Float32Array(n);
  for (let k = 0; k < 6; k++) {
    const a = pairs[k * 2];
    const b = pairs[k * 2 + 1];
    const p = 0.96 - k * 0.04;
    bpp[a * 36 + b] = p;
    bpp[b * 36 + a] = p;
  }
  bpp[4 * 36 + 10] = 0.14;
  bpp[5 * 36 + 11] = 0.11;
  for (let i = 0; i < n; i++) ent[i] = i >= 6 && i <= 9 ? 0.08 : 0.02 + (i % 3) * 0.015;
  return {
    presetIdx: 1,
    algo: 0,
    tempC: 37,
    minLoop: 3,
    n,
    mfeKcal: -10.9,
    ensDgKcal: -10.9,
    pairCount: 6,
    stems: 1,
    gnra: 1,
    meanEnt: 0.04,
    maxMtn: 6,
    seq,
    db,
    pairs,
    mtn,
    bpp,
    ent,
  };
}

function unpackRnaState(state) {
  const s = state || {};
  const mem = getMemView(s);
  if (mem) {
    const { u, iv, fv } = mem;
    const n = clamp(u[G.RNA_LEN], 0, 36) | 0;
    if (n > 0) {
      const pcnt = clamp(u[G.RNA_PAIRS], 0, 36) | 0;
      const ensRaw = fin(fv[G.RNA_ENS_DG], 0);
      return {
        presetIdx: clamp(u[G.RNA_PRESET], 0, RNA_PRESETS.length - 1) | 0,
        algo: u[G.RNA_ALGO] ? 1 : 0,
        tempC: fin(u[G.RNA_TEMP_C], 37),
        minLoop: fin(u[G.RNA_MIN_LOOP], 3),
        n,
        mfeKcal: fin(iv[G.RNA_MFE_CAL], 0) / 1000,
        ensDgKcal: Math.abs(ensRaw) > 200 ? ensRaw / 1000 : ensRaw,
        pairCount: pcnt,
        stems: u[G.RNA_STEMS] | 0,
        gnra: u[G.RNA_GNRA] | 0,
        meanEnt: fin(fv[G.RNA_MEAN_ENT], 0),
        maxMtn: Math.max(1, u[G.RNA_MAX_MTN] | 0),
        seq: mem.utf8(OFF.RNA_SEQ, n),
        db: mem.utf8(OFF.RNA_DB, n),
        pairs: mem.u32At(OFF.RNA_PAIRS, pcnt * 2),
        mtn: mem.i32At(OFF.RNA_MTN, n),
        bpp: mem.f32At(OFF.RNA_BPP, 36 * 36),
        ent: mem.f32At(OFF.RNA_ENT, n),
      };
    }
  }
  if (s.seq && s.db) {
    const n = String(s.seq).length;
    return {
      presetIdx: clamp(s.presetIdx ?? 0, 0, RNA_PRESETS.length - 1) | 0,
      algo: s.algo ? 1 : 0,
      tempC: fin(s.tempC, 37),
      minLoop: fin(s.minLoop, 3),
      n,
      mfeKcal: fin(s.mfeKcal, -6.5),
      ensDgKcal: fin(s.ensDgKcal, -6.7),
      pairCount: Math.floor((s.pairs ? s.pairs.length : 0) / 2),
      stems: fin(s.stems, 1),
      gnra: fin(s.gnra, 0),
      meanEnt: fin(s.meanEnt, 0.05),
      maxMtn: Math.max(1, fin(s.maxMtn, 4)),
      seq: String(s.seq),
      db: String(s.db),
      pairs: s.pairs || new Uint32Array(0),
      mtn: s.mtn || new Int32Array(n),
      bpp: s.bpp || new Float32Array(36 * 36),
      ent: s.ent || new Float32Array(n),
    };
  }
  return buildRnaFallback();
}

export function drawRnaFoldStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 1200));
  const H = Math.max(200, fin(h, 520));
  const compact = W < 580;
  const ptr = getPointer(state);
  const d = unpackRnaState(state);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `RNA FOLD · ${RNA_PRESETS[d.presetIdx] || "SEQUENCE"}`,
    `RNA · ${RNA_PRESETS[d.presetIdx] || "FOLD"}`,
    [
      { text: d.algo === 0 ? "ZUKER MFE" : "NUSSINOV", color: PAL.info, border: hexAlpha(PAL.info, 0.45) },
      { text: `${d.mfeKcal.toFixed(2)} kcal/mol`, color: PAL.warn, border: hexAlpha(PAL.warn, 0.45) },
      ...(d.gnra > 0
        ? [{ text: "GNRA MOTIF", color: PAL.ok, border: hexAlpha(PAL.ok, 0.6) }]
        : [{ text: `${d.pairCount} BP`, color: PAL.secondary }]),
      { text: `${d.tempC}°C`, color: PAL.muted },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const bodyY = hh + pad;
  const bodyH = Math.max(120, H - bodyY - pad);

  let brkBox;
  let mtnBox;
  let bppBox;
  let telBox;
  if (compact) {
    const brkH = Math.floor(bodyH * 0.40);
    const mtnH = Math.floor(bodyH * 0.24);
    const botH = Math.max(88, bodyH - brkH - mtnH - gap * 2);
    const bppW = Math.floor((W - pad * 2 - gap) * 0.54);
    const telW = W - pad * 2 - gap - bppW;
    brkBox = { x: pad, y: bodyY, w: W - pad * 2, h: brkH };
    mtnBox = { x: pad, y: bodyY + brkH + gap, w: W - pad * 2, h: mtnH };
    bppBox = { x: pad, y: bodyY + brkH + mtnH + gap * 2, w: bppW, h: botH };
    telBox = { x: pad + bppW + gap, y: bodyY + brkH + mtnH + gap * 2, w: telW, h: botH };
  } else {
    const leftW = Math.floor((W - pad * 2 - gap) * 0.58);
    const rightW = W - pad * 2 - gap - leftW;
    const brkH = Math.floor((bodyH - gap) * 0.62);
    const mtnH = bodyH - gap - brkH;
    const telH = Math.min(132, Math.max(96, Math.floor((bodyH - gap) * 0.29)));
    const bppH = bodyH - gap - telH;
    brkBox = { x: pad, y: bodyY, w: leftW, h: brkH };
    mtnBox = { x: pad, y: bodyY + brkH + gap, w: leftW, h: mtnH };
    bppBox = { x: pad + leftW + gap, y: bodyY, w: rightW, h: bppH };
    telBox = { x: pad + leftW + gap, y: bodyY + bppH + gap, w: rightW, h: telH };
  }

  // Partner lookup & pair list
  const partner = new Int32Array(d.n).fill(-1);
  const pairList = [];
  for (let k = 0; k < d.pairCount; k++) {
    const a = d.pairs[k * 2];
    const b = d.pairs[k * 2 + 1];
    if (a < d.n && b < d.n && a < b) {
      partner[a] = b;
      partner[b] = a;
      pairList.push({ a, b, span: b - a, prob: fin(d.bpp[a * 36 + b], 0) });
    }
  }
  pairList.sort((p, q) => p.span - q.span);

  // ---- LEFT-TOP: ORTHOGONAL STEPPED RNA BASE-PAIR BRACKET DIAGRAM ----
  const brkPlate = drawPlate(
    ctx,
    brkBox.x,
    brkBox.y,
    brkBox.w,
    brkBox.h,
    "ORTHOGONAL STEM-LOOP BRACKET DIAGRAM",
    d.gnra > 0 ? `GNRA TETRALOOP · ${d.pairCount} BP` : `${d.pairCount} BP · ${d.stems} STEMS`,
    d.gnra > 0 ? PAL.ok : PAL.info
  );

  const axisPadX = compact ? 10 : 18;
  const seqX = brkPlate.innerX + axisPadX;
  const seqW = Math.max(60, brkPlate.innerW - axisPadX * 2);
  const stepX = seqW / Math.max(1, d.n);
  const tileW = clamp(stepX - 2, 5, 22);
  const tileH = compact ? 14 : 18;
  const seqY = brkPlate.innerY + brkPlate.innerH - tileH - (compact ? 15 : 19);

  // Build baseHits first for live hover highlight
  const baseHits = [];
  let activeBase = Number.isInteger(state && state.selectedBase) ? state.selectedBase : -1;
  for (let i = 0; i < d.n; i++) {
    const cx = seqX + (i + 0.5) * stepX;
    const hit = {
      idx: i,
      base: d.seq[i] || "N",
      pair: partner[i],
      x: cx - stepX * 0.5,
      y: seqY - 6,
      w: stepX,
      h: tileH + 20,
    };
    baseHits.push(hit);
    if (ptr && inRect(ptr, hit)) activeBase = i;
  }

  const archTop = brkPlate.innerY + (compact ? 18 : 24);
  const archBot = seqY - 5;
  const archH = Math.max(24, archBot - archTop);

  drawGrid(ctx, seqX, archTop, seqW, archH, Math.min(8, Math.max(4, Math.floor(d.n / 3))), 3);

  // GNRA motif badge inside bracket plate
  if (d.gnra > 0) {
    drawTag(ctx, brkPlate.innerX + 6, brkPlate.innerY + 4, "GNRA MOTIF", PAL.ok, PAL.face, hexAlpha(PAL.ok, 0.6));
  }

  // Compute tier level for each pair so nested brackets never collide
  const tierOf = new Array(pairList.length).fill(1);
  let maxTier = 1;
  for (let idx = 0; idx < pairList.length; idx++) {
    let lvl = 1;
    const cur = pairList[idx];
    for (let prev = 0; prev < idx; prev++) {
      const p = pairList[prev];
      if (p.a >= cur.a && p.b <= cur.b) lvl = Math.max(lvl, tierOf[prev] + 1);
      else if (!(p.b < cur.a || p.a > cur.b)) lvl = Math.max(lvl, tierOf[prev] + 1);
    }
    tierOf[idx] = lvl;
    if (lvl > maxTier) maxTier = lvl;
  }

  // Draw crisp orthogonal stepped stem-loop brackets (vertical rise -> horizontal span -> vertical drop)
  for (let idx = 0; idx < pairList.length; idx++) {
    const { a, b, prob } = pairList[idx];
    const xa = seqX + (a + 0.5) * stepX;
    const xb = seqX + (b + 0.5) * stepX;
    const tierY = archBot - (tierOf[idx] / Math.max(1, maxTier)) * (archH - 4);
    const isFocus = activeBase === a || activeBase === b;
    const dimmed = activeBase >= 0 && !isFocus;

    const pstr = (d.seq[a] || "") + (d.seq[b] || "");
    const isWobble = pstr === "GU" || pstr === "UG";
    const col = isFocus ? PAL.signal : fieldColor(0.32 + clamp(prob, 0.1, 1) * 0.62);

    ctx.save();
    ctx.globalAlpha = dimmed ? 0.22 : 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = isFocus ? 2.2 : 1.4;
    if (isWobble && !isFocus) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(px(xa), archBot);
    ctx.lineTo(px(xa), px(tierY));
    ctx.lineTo(px(xb), px(tierY));
    ctx.lineTo(px(xb), archBot);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small square anchor caps on active pair
    if (isFocus) {
      drawSquareMarker(ctx, xa, tierY, 5, PAL.signal, PAL.ink);
      drawSquareMarker(ctx, xb, tierY, 5, PAL.signal, PAL.ink);
    }
    ctx.restore();
  }

  // Hovered pair telemetry tag in top-right of bracket well
  if (activeBase >= 0 && activeBase < d.n) {
    const p = partner[activeBase];
    const infoTxt = p >= 0
      ? `${activeBase + 1}:${d.seq[activeBase]} <-> ${p + 1}:${d.seq[p]} · P=${fin(d.bpp[activeBase * 36 + p], 0).toFixed(2)}`
      : `${activeBase + 1}:${d.seq[activeBase]} UNPAIRED · H=${fin(d.ent[activeBase], 0).toFixed(2)}`;
    drawTag(ctx, brkPlate.innerX + brkPlate.innerW - 6, brkPlate.innerY + 4, infoTxt, p >= 0 ? PAL.signal : PAL.info, PAL.bed, p >= 0 ? PAL.signal : PAL.info, "right");
  }

  // Nucleotide sequence axis tiles & dot-bracket symbols
  for (let i = 0; i < d.n; i++) {
    const cx = seqX + (i + 0.5) * stepX;
    const ch = d.seq[i] || "N";
    const dbCh = d.db[i] || ".";
    const isPaired = partner[i] >= 0;
    const isFocus = activeBase === i || (activeBase >= 0 && partner[activeBase] === i);
    const col = residueColor(ch, false);

    ctx.fillStyle = isFocus ? hexAlpha(PAL.signal, 0.36) : hexAlpha(col, isPaired ? 0.22 : 0.1);
    ctx.fillRect(cx - tileW * 0.5, seqY, tileW, tileH);
    ctx.strokeStyle = isFocus ? PAL.signal : hexAlpha(col, isPaired ? 0.78 : 0.36);
    ctx.lineWidth = isFocus ? 1.4 : 1;
    ctx.strokeRect(Math.round(cx - tileW * 0.5) + 0.5, Math.round(seqY) + 0.5, Math.max(1, Math.round(tileW) - 1), tileH - 1);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (tileW >= 7) {
      ctx.font = `700 ${tileW < 11 ? 7.8 : 9.2}px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.fillText(ch, cx, seqY + tileH * 0.5 + 0.5);
    }

    ctx.font = `700 ${compact ? 8 : 9.2}px ${FONT_MONO}`;
    ctx.fillStyle = isFocus ? PAL.signal : (dbCh === "." ? PAL.muted : PAL.warn);
    ctx.fillText(dbCh, cx, seqY + tileH + (compact ? 7 : 9));
  }

  // ---- LEFT-BOTTOM: MOUNTAIN PLOT HEIGHT & POSITIONAL SHANNON ENTROPY DUAL SCOPE ----
  const mtnPlate = drawPlate(
    ctx,
    mtnBox.x,
    mtnBox.y,
    mtnBox.w,
    mtnBox.h,
    "MOUNTAIN HEIGHT & SHANNON ENTROPY",
    `MAX ${d.maxMtn} · H=${d.meanEnt.toFixed(3)}`,
    PAL.ok
  );

  const mx = mtnPlate.innerX + (compact ? 24 : 30);
  const my = mtnPlate.innerY + 8;
  const mw = Math.max(40, mtnPlate.innerW - (compact ? 32 : 42));
  const mh = Math.max(24, mtnPlate.innerH - (compact ? 20 : 24));
  drawGrid(ctx, mx, my, mw, mh, 6, 3);

  let maxE = 0.25;
  for (let i = 0; i < d.n; i++) {
    const ev = fin(d.ent[i], 0);
    if (ev > maxE) maxE = ev;
  }

  const mtnPts = [];
  const entPts = [];
  for (let i = 0; i < d.n; i++) {
    const x = mx + (d.n > 1 ? (i / (d.n - 1)) * mw : mw * 0.5);
    const mv = clamp(fin(d.mtn[i], 0) / Math.max(1, d.maxMtn), 0, 1);
    const ev = clamp(fin(d.ent[i], 0) / maxE, 0, 1);
    mtnPts.push([x, my + mh - 2 - mv * (mh - 6)]);
    entPts.push([x, my + mh - 2 - ev * (mh - 6)]);
  }

  if (mtnPts.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mtnPts[0][0], my + mh);
    for (const [pxi, pyi] of mtnPts) ctx.lineTo(pxi, pyi);
    ctx.lineTo(mtnPts[mtnPts.length - 1][0], my + mh);
    ctx.closePath();
    ctx.fillStyle = hexAlpha(PAL.ok, 0.14);
    ctx.fill();
    ctx.restore();
    drawPolyline(ctx, mtnPts, PAL.ok, 1.8);
    drawPolyline(ctx, entPts, PAL.info, 1.4, true);
  }

  if (activeBase >= 0 && activeBase < d.n) {
    const ax = mx + (d.n > 1 ? (activeBase / (d.n - 1)) * mw : mw * 0.5);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(ax), my);
    ctx.lineTo(px(ax), my + mh);
    ctx.stroke();
    drawSquareMarker(ctx, ax, mtnPts[activeBase][1], 5, PAL.ok, PAL.ink);
    drawSquareMarker(ctx, ax, entPts[activeBase][1], 5, PAL.info, PAL.ink);
  }

  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(Math.round(mx) + 0.5, Math.round(my) + 0.5, Math.round(mw) - 1, Math.round(mh) - 1);

  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = PAL.ok;
  ctx.fillText(String(d.maxMtn), mx - 4, my);
  ctx.textBaseline = "bottom";
  ctx.fillStyle = PAL.muted;
  ctx.fillText("0", mx - 4, my + mh);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.ok;
  ctx.fillText("— MTN", mx + 4, my + mh + 7);
  ctx.fillStyle = PAL.info;
  ctx.fillText("-- ENTROPY", mx + 48, my + mh + 7);

  // ---- RIGHT-TOP: McCASKILL BPP DOT-PLOT MATRIX ----
  const bppPlate = drawPlate(
    ctx,
    bppBox.x,
    bppBox.y,
    bppBox.w,
    bppBox.h,
    "McCASKILL BPP DOT-PLOT",
    "UP: P(i,j) · LO: MFE",
    PAL.info
  );

  const side = Math.max(36, Math.min(bppPlate.innerW - 18, bppPlate.innerH - 18));
  const bx = Math.round(bppPlate.innerX + (bppPlate.innerW - side) * 0.5);
  const by = Math.round(bppPlate.innerY + (bppPlate.innerH - side) * 0.5);
  const sc = side / Math.max(1, d.n);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(bx, by, side, side);
  drawGrid(ctx, bx, by, side, side, 4, 4);

  // Diagonal separator
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + side, by + side);
  ctx.stroke();

  // Active base crosshair in BPP dot-plot
  if (activeBase >= 0 && activeBase < d.n) {
    ctx.fillStyle = hexAlpha(PAL.signal, 0.12);
    ctx.fillRect(bx + activeBase * sc, by, sc, side);
    ctx.fillRect(bx, by + activeBase * sc, side, sc);
  }

  // Upper triangle: Boltzmann partition P(i,j) thermal squares
  for (let i = 0; i < d.n; i++) {
    for (let j = i + 1; j < d.n; j++) {
      const pr = fin(d.bpp[i * 36 + j], 0);
      if (pr > 0.01) {
        const sz = Math.max(2, Math.sqrt(clamp(pr, 0, 1)) * sc * 0.92);
        ctx.fillStyle = fieldColor(0.28 + clamp(pr, 0, 1) * 0.68);
        ctx.fillRect(bx + (j + 0.5) * sc - sz * 0.5, by + (i + 0.5) * sc - sz * 0.5, sz, sz);
      }
    }
  }

  // Lower triangle: MFE optimal pairs in #ff713d
  for (const { a, b } of pairList) {
    const isFocus = activeBase === a || activeBase === b;
    const padCell = sc > 5 ? 1 : 0;
    ctx.fillStyle = isFocus ? PAL.ink : PAL.signal;
    ctx.fillRect(bx + a * sc + padCell, by + b * sc + padCell, Math.max(2, sc - padCell * 2), Math.max(2, sc - padCell * 2));
  }

  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(bx + 0.5, by + 0.5, side - 1, side - 1);

  // ---- RIGHT-BOTTOM: THERMODYNAMIC TELEMETRY CARD ----
  const telPlate = drawPlate(
    ctx,
    telBox.x,
    telBox.y,
    telBox.w,
    telBox.h,
    "THERMODYNAMIC TELEMETRY",
    d.algo === 0 ? "TURNER" : "MAX-BP",
    PAL.warn
  );

  const metrics = [
    ["MFE", `${d.mfeKcal.toFixed(2)} kcal/mol`, d.mfeKcal < 0 ? PAL.warn : PAL.fault],
    ["ENS ΔG", `${d.ensDgKcal.toFixed(2)} kcal/mol`, PAL.info],
    ["STEMS", String(d.stems), PAL.ok],
    ["PAIRS", `${d.pairCount} BP`, PAL.signal],
    ["TEMP", `${d.tempC}°C`, PAL.ink],
    ["MOTIF", d.gnra > 0 ? "GNRA" : "NONE", d.gnra > 0 ? PAL.ok : PAL.muted],
  ];

  const cols = compact ? 2 : 3;
  const rows = Math.ceil(metrics.length / cols);
  const mcW = telPlate.innerW / cols;
  const mcH = telPlate.innerH / rows;
  for (let i = 0; i < metrics.length; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const cx = telPlate.innerX + c * mcW;
    const cy = telPlate.innerY + r * mcH;
    if (c > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(px(cx), cy + 2);
      ctx.lineTo(px(cx), cy + mcH - 2);
      ctx.stroke();
    }
    if (r > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(cx + 2, px(cy));
      ctx.lineTo(cx + mcW - 2, px(cy));
      ctx.stroke();
    }
    ctx.font = `600 ${compact ? 7.2 : 7.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(metrics[i][0], cx + 5, cy + (compact ? 3 : 6));

    ctx.font = `700 ${compact ? 8.2 : 9.8}px ${FONT_MONO}`;
    ctx.fillStyle = metrics[i][2];
    ctx.textBaseline = "bottom";
    ctx.fillText(fitText(ctx, metrics[i][1], mcW - 8), cx + 5, cy + mcH - (compact ? 3 : 6));
  }

  ctx.restore();
  return { baseHits };
}

// ============================================================================
// STAGE 3: PROTEIN CHEMISTRY (HYDROPATHY + TITRATION + 6-FRAME ORFs & 2D SS)
// ============================================================================
function buildProteinFallback() {
  const aa = "MKKLLVLLLAAGVVLLIIFAGWTRRKKDEEQSTNQYCG";
  const ss = "CCCHHHHHHHHHHHHHHHHHHHEEEEEEEEETTTCCCC";
  const aaLen = aa.length;
  const kdRaw = new Float32Array(aaLen);
  const kdMap = {
    I: 4.5, V: 4.2, L: 3.8, F: 2.8, C: 2.5, M: 1.9, A: 1.8, G: -0.4, T: -0.7,
    S: -0.8, W: -0.9, Y: -1.3, P: -1.6, H: -3.2, E: -3.5, Q: -3.5, D: -3.5, N: -3.5, K: -3.9, R: -4.5,
  };
  for (let i = 0; i < aaLen; i++) kdRaw[i] = kdMap[aa[i]] ?? 0;
  const tmWin = 11;
  const kdLen = Math.max(1, aaLen - tmWin + 1);
  const kd = new Float32Array(kdLen);
  for (let i = 0; i < kdLen; i++) {
    let sum = 0;
    for (let k = 0; k < tmWin; k++) sum += kdRaw[i + k];
    kd[i] = sum / tmWin;
  }
  const titr = new Float32Array(57);
  for (let i = 0; i <= 56; i++) {
    const ph = i * 0.25;
    titr[i] = 6.0 / (1 + Math.pow(10, ph - 10.2)) - 4.0 / (1 + Math.pow(10, 4.1 - ph)) + 1.0 / (1 + Math.pow(10, ph - 8.0)) - 1.0 / (1 + Math.pow(10, 3.1 - ph));
  }
  return {
    presetIdx: 0,
    pPh: 7.4,
    tmWin,
    tmThr: 1.6,
    massMode: 0,
    dnaLen: 131,
    aaLen,
    orfCnt: 3,
    bestFrame: 3,
    mw: 4574.5,
    extRed: 13980,
    extOx: 13980,
    pi: 9.85,
    qProbe: 3.12,
    gravy: 0.67,
    tmCnt: 1,
    helixPct: 47,
    sheetPct: 24,
    turnPct: 8,
    kdLen,
    aa,
    ss,
    titr,
    kd,
    kdRaw,
    tmU: Uint32Array.from([3, 21, 0, 0]),
    tmF: Float32Array.from([0, 0, 2.48, 2.05]),
    orfs: Int32Array.from([3, 2, 119, 38, 1, 93, 123, 9, -2, 18, 72, 18]),
  };
}

function unpackProteinState(state) {
  const s = state || {};
  const mem = getMemView(s);
  if (mem) {
    const { u, iv, fv } = mem;
    const aaLen = clamp(u[G.PRO_AA_LEN], 0, 96) | 0;
    if (aaLen > 0) {
      const kdLen = clamp(u[G.PRO_KD_LEN], 0, 96) | 0;
      const tmCnt = clamp(u[G.PRO_TM_CNT], 0, 8) | 0;
      const orfCnt = clamp(u[G.PRO_ORF_CNT], 0, 16) | 0;
      return {
        presetIdx: clamp(u[G.PRO_PRESET], 0, PRO_PRESETS.length - 1) | 0,
        pPh: clamp(u[G.PRO_PH_X10] * 0.1, 0, 14),
        tmWin: Math.max(1, u[G.PRO_TM_WIN] | 0),
        tmThr: clamp(u[G.PRO_TM_THR_X10] * 0.1, 0.2, 4.0),
        massMode: u[G.PRO_MASS_MODE] ? 1 : 0,
        dnaLen: Math.max(3, u[G.PRO_DNA_LEN] | 0),
        aaLen,
        orfCnt,
        bestFrame: iv[G.PRO_BEST_FRAME] | 0,
        mw: fin(fv[G.PRO_MW], 0),
        extRed: u[G.PRO_EXT_RED] | 0,
        extOx: u[G.PRO_EXT_OX] | 0,
        pi: clamp(fin(fv[G.PRO_PI], 7), 0, 14),
        qProbe: fin(fv[G.PRO_Q_PROBE], 0),
        gravy: fin(fv[G.PRO_GRAVY], 0),
        tmCnt,
        helixPct: clamp(u[G.PRO_HELIX_PCT], 0, 100) | 0,
        sheetPct: clamp(u[G.PRO_SHEET_PCT], 0, 100) | 0,
        turnPct: clamp(u[G.PRO_TURN_PCT], 0, 100) | 0,
        kdLen,
        aa: mem.utf8(OFF.PRO_AA, aaLen),
        ss: mem.utf8(OFF.PRO_SS, aaLen),
        titr: mem.f32At(OFF.PRO_TITR, 57),
        kd: mem.f32At(OFF.PRO_KD, kdLen),
        kdRaw: mem.f32At(OFF.PRO_KD_RAW, aaLen),
        tmU: mem.u32At(OFF.PRO_TM, tmCnt * 4),
        tmF: mem.f32At(OFF.PRO_TM, tmCnt * 4),
        orfs: mem.i32At(OFF.PRO_ORFS, orfCnt * 4),
      };
    }
  }
  if (s.aa && s.titr) {
    const aa = String(s.aa);
    const aaLen = aa.length;
    return {
      presetIdx: clamp(s.presetIdx ?? 0, 0, PRO_PRESETS.length - 1) | 0,
      pPh: clamp(fin(s.pPh, 7.4), 0, 14),
      tmWin: Math.max(1, fin(s.tmWin, 19)),
      tmThr: clamp(fin(s.tmThr, 1.6), 0.2, 4.0),
      massMode: s.massMode ? 1 : 0,
      dnaLen: Math.max(3, fin(s.dnaLen, aaLen * 3)),
      aaLen,
      orfCnt: fin(s.orfCnt, 0),
      bestFrame: fin(s.bestFrame, 1),
      mw: fin(s.mw, 0),
      extRed: fin(s.extRed, 0),
      extOx: fin(s.extOx, 0),
      pi: clamp(fin(s.pi, 7), 0, 14),
      qProbe: fin(s.qProbe, 0),
      gravy: fin(s.gravy, 0),
      tmCnt: fin(s.tmCnt, 0),
      helixPct: clamp(fin(s.helixPct, 0), 0, 100),
      sheetPct: clamp(fin(s.sheetPct, 0), 0, 100),
      turnPct: clamp(fin(s.turnPct, 0), 0, 100),
      kdLen: s.kd ? s.kd.length : 0,
      aa,
      ss: String(s.ss || "C".repeat(aaLen)),
      titr: s.titr,
      kd: s.kd || new Float32Array(0),
      kdRaw: s.kdRaw || new Float32Array(aaLen),
      tmU: s.tmU || new Uint32Array(0),
      tmF: s.tmF || new Float32Array(0),
      orfs: s.orfs || new Int32Array(0),
    };
  }
  return buildProteinFallback();
}

export function drawProteinStage(ctx, w, h, state = {}) {
  const W = Math.max(240, fin(w, 1200));
  const H = Math.max(200, fin(h, 520));
  const compact = W < 580;
  const ptr = getPointer(state);
  const d = unpackProteinState(state);

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    `PROTEIN CHEM · ${PRO_PRESETS[d.presetIdx] || "POLYPEPTIDE"}`,
    `PROTEIN · ${PRO_PRESETS[d.presetIdx] || "PRO"}`,
    [
      { text: `pI ${d.pi.toFixed(2)}`, color: PAL.ok, border: hexAlpha(PAL.ok, 0.5) },
      { text: `MW ${d.mw.toFixed(1)} Da`, color: PAL.info },
      { text: `GRAVY ${d.gravy.toFixed(2)}`, color: PAL.secondary },
      {
        text: `${d.tmCnt} TM`,
        color: d.tmCnt > 0 ? PAL.signal : PAL.muted,
        border: d.tmCnt > 0 ? hexAlpha(PAL.signal, 0.55) : PAL.rule,
      },
    ]
  );

  const pad = compact ? 6 : 8;
  const gap = compact ? 6 : 8;
  const bodyY = hh + pad;
  const bodyH = Math.max(120, H - bodyY - pad);

  let kdBox;
  let phBox;
  let botBox;
  if (compact) {
    const kdH = Math.floor(bodyH * 0.33);
    const phH = Math.floor(bodyH * 0.33);
    const botH = Math.max(92, bodyH - kdH - phH - gap * 2);
    kdBox = { x: pad, y: bodyY, w: W - pad * 2, h: kdH };
    phBox = { x: pad, y: bodyY + kdH + gap, w: W - pad * 2, h: phH };
    botBox = { x: pad, y: bodyY + kdH + phH + gap * 2, w: W - pad * 2, h: botH };
  } else {
    const topH = Math.floor((bodyH - gap) * 0.62);
    const botH = bodyH - gap - topH;
    const leftW = Math.floor((W - pad * 2 - gap) * 0.56);
    const rightW = W - pad * 2 - gap - leftW;
    kdBox = { x: pad, y: bodyY, w: leftW, h: topH };
    phBox = { x: pad + leftW + gap, y: bodyY, w: rightW, h: topH };
    botBox = { x: pad, y: bodyY + topH + gap, w: W - pad * 2, h: botH };
  }

  // ---- TOP-LEFT: KYTE-DOOLITTLE HYDROPATHY PROFILE & TM HELIX DETECTOR ----
  const kdPlate = drawPlate(
    ctx,
    kdBox.x,
    kdBox.y,
    kdBox.w,
    kdBox.h,
    `KYTE-DOOLITTLE HYDROPATHY (WIN=${d.tmWin})`,
    `THR ${d.tmThr.toFixed(1)} · ${d.tmCnt} TM`,
    d.tmCnt > 0 ? PAL.signal : PAL.muted
  );

  const kx = kdPlate.innerX + (compact ? 26 : 34);
  const ky = kdPlate.innerY + 8;
  const kw = Math.max(50, kdPlate.innerW - (compact ? 34 : 44));
  const kh = Math.max(40, kdPlate.innerH - (compact ? 24 : 30));
  drawGrid(ctx, kx, ky, kw, kh, 6, 4);

  const kpy = (v) => ky + kh * 0.5 - (clamp(fin(v, 0), -4.5, 4.5) / 4.5) * (kh * 0.46);
  const zeroY = kpy(0);
  const thrY = kpy(d.tmThr);

  // Shaded TM helix spans
  for (let t = 0; t < d.tmCnt; t++) {
    const sIdx = d.tmU[t * 4] | 0;
    const eIdx = d.tmU[t * 4 + 1] | 0;
    const pk = fin(d.tmF[t * 4 + 2], 0);
    const x0 = kx + (sIdx / Math.max(1, d.aaLen)) * kw;
    const x1 = kx + (eIdx / Math.max(1, d.aaLen)) * kw;
    const spanW = Math.max(6, x1 - x0);
    ctx.fillStyle = hexAlpha(PAL.signal, 0.16);
    ctx.fillRect(x0, ky + 1, spanW, kh - 2);
    ctx.fillStyle = hexAlpha(PAL.warn, 0.12);
    ctx.fillRect(x0, ky + 1, spanW, Math.max(1, zeroY - ky));
    ctx.strokeStyle = hexAlpha(PAL.signal, 0.65);
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x0) + 0.5, ky + 1.5, Math.max(4, Math.round(spanW) - 1), kh - 3);
    drawTag(ctx, Math.min(kx + kw - 62, x0 + 3), ky + 3, `TM${t + 1} ${pk.toFixed(1)}`, PAL.warn, PAL.bed, PAL.signal, "left", 13);
  }

  // Zero axis and #ff713d TM threshold line
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(kx, px(zeroY));
  ctx.lineTo(kx + kw, px(zeroY));
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.moveTo(kx, px(thrY));
  ctx.lineTo(kx + kw, px(thrY));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Residue hits & raw hydropathy stems
  const resHits = [];
  let hoveredRes = null;
  let peakResIdx = 0;
  let peakResKd = -99;
  const colW = kw / Math.max(1, d.aaLen);
  const stemW = Math.max(1.5, colW * 0.42);
  for (let i = 0; i < d.aaLen; i++) {
    const rv = fin(d.kdRaw[i], 0);
    if (rv > peakResKd) { peakResKd = rv; peakResIdx = i; }
    const rx = kx + i * colW;
    const ry = kpy(rv);
    ctx.fillStyle = rv >= 0 ? hexAlpha(PAL.warn, 0.25) : hexAlpha(PAL.info, 0.24);
    ctx.fillRect(rx + (colW - stemW) * 0.5, Math.min(zeroY, ry), stemW, Math.max(1, Math.abs(ry - zeroY)));

    const hit = { idx: i, aa: d.aa[i] || "?", kd: rv, x: rx, y: ky, w: colW, h: kh };
    resHits.push(hit);
    if (ptr && inRect(ptr, hit)) hoveredRes = hit;
  }

  // Smoothed Kyte-Doolittle polyline
  if (d.kdLen >= 2) {
    const kdPts = [];
    for (let i = 0; i < d.kdLen; i++) {
      const resPos = i + d.tmWin * 0.5;
      kdPts.push([kx + (resPos / Math.max(1, d.aaLen)) * kw, kpy(d.kd[i])]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, ky, kw, Math.max(1, zeroY - ky));
    ctx.clip();
    drawPolyline(ctx, kdPts, PAL.warn, 2.0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, zeroY, kw, Math.max(1, ky + kh - zeroY));
    ctx.clip();
    drawPolyline(ctx, kdPts, PAL.info, 1.8);
    ctx.restore();

    // Accent segments above TM threshold in #ff713d
    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, ky, kw, Math.max(1, thrY - ky));
    ctx.clip();
    drawPolyline(ctx, kdPts, PAL.signal, 2.2);
    ctx.restore();
  }

  // Residue hover reticle & readout tag
  const activeRes = hoveredRes || (resHits[peakResIdx] || null);
  if (hoveredRes) {
    const hx = hoveredRes.x + hoveredRes.w * 0.5;
    const hy = kpy(hoveredRes.kd);
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(hx), ky);
    ctx.lineTo(px(hx), ky + kh);
    ctx.stroke();
    drawSquareMarker(ctx, hx, hy, 6, PAL.signal, PAL.ink);
  }
  if (activeRes) {
    const ssCh = d.ss[activeRes.idx] || "C";
    const rTxt = `${hoveredRes ? "AA" : "PK"}[${activeRes.idx + 1}] ${activeRes.aa} · KD ${activeRes.kd >= 0 ? "+" : ""}${activeRes.kd.toFixed(1)} · SS:${ssCh}`;
    drawTag(ctx, kx + kw - 2, ky + kh - 16, rTxt, hoveredRes ? PAL.signal : PAL.secondary, PAL.bed, hoveredRes ? PAL.signal : PAL.rule, "right", 14);
  }

  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(Math.round(kx) + 0.5, Math.round(ky) + 0.5, Math.round(kw) - 1, Math.round(kh) - 1);

  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.warn;
  ctx.fillText("+4.5", kx - 4, ky + 6);
  ctx.fillStyle = PAL.muted;
  ctx.fillText("0.0", kx - 4, zeroY);
  ctx.fillStyle = PAL.info;
  ctx.fillText("-4.5", kx - 4, ky + kh - 6);

  ctx.textAlign = "left";
  ctx.fillStyle = PAL.warn;
  ctx.fillText("HYDROPHOBIC (+)", kx + 2, ky + kh + 9);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.info;
  ctx.fillText("HYDROPHILIC (-)", kx + kw - 2, ky + kh + 9);

  // ---- TOP-RIGHT: INTERACTIVE HENDERSON-HASSELBALCH NET-CHARGE TITRATION CURVE ----
  const phPlate = drawPlate(
    ctx,
    phBox.x,
    phBox.y,
    phBox.w,
    phBox.h,
    "HENDERSON-HASSELBALCH TITRATION (pH 0..14)",
    `pI ${d.pi.toFixed(2)}`,
    PAL.ok
  );

  const tx = phPlate.innerX + (compact ? 26 : 34);
  const ty = phPlate.innerY + 8;
  const tw = Math.max(50, phPlate.innerW - (compact ? 34 : 44));
  const th = Math.max(40, phPlate.innerH - (compact ? 24 : 30));
  const phRect = { x: tx, y: ty, w: tw, h: th, minPh: 0, maxPh: 14 };
  drawGrid(ctx, tx, ty, tw, th, 7, 4);

  let qMax = 4;
  for (let i = 0; i < Math.min(57, d.titr.length); i++) {
    const av = Math.abs(fin(d.titr[i], 0)) + 1;
    if (av > qMax) qMax = av;
  }
  const phX = (ph) => tx + (clamp(ph, 0, 14) / 14) * tw;
  const qY = (q) => ty + th * 0.5 - (clamp(q, -qMax, qMax) / qMax) * (th * 0.44);
  const qZeroY = qY(0);

  // Zero charge line
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx, px(qZeroY));
  ctx.lineTo(tx + tw, px(qZeroY));
  ctx.stroke();

  // Isoelectric point pI vertical line
  const piX = phX(d.pi);
  ctx.save();
  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(px(piX), ty);
  ctx.lineTo(px(piX), ty + th);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Titration curve polyline
  const titrPts = [];
  const tCount = Math.min(57, d.titr.length);
  for (let i = 0; i < tCount; i++) {
    titrPts.push([phX(i * 0.25), qY(fin(d.titr[i], 0))]);
  }
  drawPolyline(ctx, titrPts, PAL.info, 2.0);

  // pI square reticle at (pI, Q=0)
  drawSquareMarker(ctx, piX, qZeroY, 8, PAL.bed, PAL.ok);
  drawSquareMarker(ctx, piX, qZeroY, 3, PAL.ok);

  // Machined square #ff713d draggable pH probe line
  const probeX = phX(d.pPh);
  const probeY = qY(d.qProbe);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px(probeX), ty);
  ctx.lineTo(px(probeX), ty + th);
  ctx.stroke();
  // Top & bottom machined rail grips
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(probeX) - 4, ty, 9, 4);
  ctx.fillRect(Math.round(probeX) - 4, ty + th - 4, 9, 4);
  drawSquareMarker(ctx, probeX, probeY, 7, PAL.signal, PAL.ink);

  // Non-overlapping pH/Q tag and pI tag placement
  const probeTxt = `pH ${d.pPh.toFixed(1)} · Q=${d.qProbe >= 0 ? "+" : ""}${d.qProbe.toFixed(2)}`;
  const probeRightSide = probeX < tx + tw * 0.54;
  const probeTagY = clamp(probeY - 19, ty + 6, ty + th - 20);
  const probeTag = drawTag(
    ctx,
    probeRightSide ? Math.min(tx + tw - 4, probeX + 7) : Math.max(tx + 4, probeX - 7),
    probeTagY,
    probeTxt,
    PAL.ink,
    PAL.bed,
    PAL.signal,
    probeRightSide ? "left" : "right",
    14
  );

  const piTxt = `pI ${d.pi.toFixed(2)}`;
  const piLeft = piX > tx + tw * 0.65;
  let piTagY = clamp(qZeroY + 8, ty + 6, ty + th - 20);
  // Avoid overlapping probeTag
  const piGuessX = piLeft ? piX - 66 : piX + 7;
  const overlapX = piGuessX < probeTag.x + probeTag.w + 4 && piGuessX + 60 > probeTag.x - 4;
  const overlapY = Math.abs(piTagY - probeTag.y) < 17;
  if (overlapX && overlapY) {
    piTagY = probeTag.y > ty + th * 0.5 ? ty + 6 : ty + th - 19;
  }
  drawTag(
    ctx,
    piLeft ? Math.max(tx + 4, piX - 7) : Math.min(tx + tw - 4, piX + 7),
    piTagY,
    piTxt,
    PAL.ok,
    PAL.bed,
    PAL.ok,
    piLeft ? "right" : "left",
    14
  );

  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(Math.round(tx) + 0.5, Math.round(ty) + 0.5, Math.round(tw) - 1, Math.round(th) - 1);

  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let p = 0; p <= 14; p += 2) ctx.fillText(String(p), phX(p), ty + th + 3);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`+${Math.round(qMax)}`, tx - 4, ty + 6);
  ctx.fillText("0", tx - 4, qZeroY);
  ctx.fillText(`-${Math.round(qMax)}`, tx - 4, ty + th - 6);

  // ---- BOTTOM FULL-WIDTH: 6-FRAME ORF MAP + SECONDARY STRUCTURE + BIOPHYSICAL SUMMARY ----
  const botPlate = drawPlate(
    ctx,
    botBox.x,
    botBox.y,
    botBox.w,
    botBox.h,
    "6-FRAME ORF TRANSLATION MAP & SECONDARY STRUCTURE",
    `BEST F${d.bestFrame > 0 ? "+" + d.bestFrame : d.bestFrame} · ${d.orfCnt} ORFs · ${d.aaLen} AA`,
    PAL.ok
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(botPlate.innerX, botPlate.innerY, botPlate.innerW, botPlate.innerH);
  ctx.clip();

  const bx0 = botPlate.innerX + 8;
  const bw = Math.max(80, botPlate.innerW - 16);
  const summaryH = compact ? 22 : 24;
  const contentH = Math.max(44, botPlate.innerH - summaryH - 4);

  // Sub-row A: 6-Frame ORF tracks (compact: 2 rails +/-; desktop: 6 rails +1..+3,-1..-3)
  const orfAreaH = Math.floor(contentH * (compact ? 0.44 : 0.48));
  const orfY0 = botPlate.innerY + 4;
  const frameLblW = compact ? 22 : 28;
  const orfX = bx0 + frameLblW;
  const orfW = Math.max(40, bw - frameLblW);
  const frames = compact ? [1, -1] : [1, 2, 3, -1, -2, -3];
  const laneH = Math.max(4, (orfAreaH - 4) / frames.length);

  for (let fi = 0; fi < frames.length; fi++) {
    const fr = frames[fi];
    const ly = orfY0 + fi * laneH;
    ctx.fillStyle = fi % 2 === 0 ? PAL.face : PAL.bed;
    ctx.fillRect(orfX, ly, orfW, Math.max(3, laneH - 1));
    ctx.font = `600 ${compact ? 7.2 : 7.5}px ${FONT_MONO}`;
    ctx.fillStyle = (!compact && fr === d.bestFrame) ? PAL.signal : PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(compact ? (fr > 0 ? "+F" : "-F") : (fr > 0 ? `+${fr}` : `${fr}`), bx0, ly + laneH * 0.5);
  }

  for (let i = 0; i < d.orfCnt; i++) {
    const fr = d.orfs[i * 4] | 0;
    const sNt = clamp(d.orfs[i * 4 + 1] | 0, 0, d.dnaLen);
    const eNt = clamp(d.orfs[i * 4 + 2] | 0, 0, d.dnaLen);
    const lenAa = d.orfs[i * 4 + 3] | 0;
    const laneIdx = compact ? (fr >= 0 ? 0 : 1) : frames.indexOf(fr);
    if (laneIdx < 0) continue;
    const ly = orfY0 + laneIdx * laneH;
    const x0 = orfX + (Math.min(sNt, eNt) / Math.max(1, d.dnaLen)) * orfW;
    const x1 = orfX + (Math.max(sNt, eNt) / Math.max(1, d.dnaLen)) * orfW;
    const ow = Math.max(5, x1 - x0);
    const isBest = fr === d.bestFrame && i === 0 || (fr === d.bestFrame && lenAa === d.aaLen);
    ctx.fillStyle = isBest ? hexAlpha(PAL.signal, 0.72) : hexAlpha(PAL.ok, 0.45);
    ctx.fillRect(x0, ly + 1, ow, Math.max(2, laneH - 3));
    ctx.strokeStyle = isBest ? PAL.signal : PAL.ok;
    ctx.strokeRect(Math.round(x0) + 0.5, Math.round(ly) + 1.5, Math.max(3, Math.round(ow) - 1), Math.max(2, Math.round(laneH) - 4));
    if (!compact && ow > 44 && laneH >= 9) {
      ctx.font = `700 7.4px ${FONT_MONO}`;
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${lenAa}aa`, x0 + 3, ly + laneH * 0.5);
    }
  }

  // Sub-row B: Secondary Structure Residue Ribbon + Composition Bar
  const ssTop = orfY0 + orfAreaH + 4;
  const ssH = Math.max(10, Math.min(18, contentH - orfAreaH - 18));
  const ssX = bx0 + frameLblW;
  const ssW = orfW;
  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("2D", bx0, ssTop + ssH * 0.5);

  const rStep = ssW / Math.max(1, d.aaLen);
  for (let i = 0; i < d.aaLen; i++) {
    const sCh = d.ss[i] || "C";
    const col = sCh === "H" ? PAL.signal : (sCh === "E" ? PAL.info : (sCh === "T" ? PAL.warn : PAL.rule));
    const rx = ssX + i * rStep;
    const isHov = hoveredRes && hoveredRes.idx === i;
    ctx.fillStyle = isHov ? PAL.ink : hexAlpha(col, sCh === "C" ? 0.45 : 0.85);
    ctx.fillRect(rx, ssTop, Math.max(1.5, rStep - (rStep > 5 ? 1 : 0)), ssH);
    if (!compact && rStep >= 11 && ssH >= 12) {
      ctx.font = `700 8px ${FONT_MONO}`;
      ctx.fillStyle = sCh === "C" ? PAL.secondary : PAL.bed;
      ctx.textAlign = "center";
      ctx.fillText(d.aa[i] || "", rx + (rStep - 1) * 0.5, ssTop + ssH * 0.5 + 0.5);
    }
  }

  // Composition bar (α-Helix / β-Sheet / Turn / Coil)
  const compY = ssTop + ssH + 4;
  const coilPct = Math.max(0, 100 - d.helixPct - d.sheetPct - d.turnPct);
  const hW = (d.helixPct / 100) * ssW;
  const eW = (d.sheetPct / 100) * ssW;
  const tW = (d.turnPct / 100) * ssW;
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(ssX, compY, ssW, 6);
  if (hW > 0) { ctx.fillStyle = PAL.signal; ctx.fillRect(ssX, compY, hW, 6); }
  if (eW > 0) { ctx.fillStyle = PAL.info; ctx.fillRect(ssX + hW, compY, eW, 6); }
  if (tW > 0) { ctx.fillStyle = PAL.warn; ctx.fillRect(ssX + hW + eW, compY, tW, 6); }
  if (coilPct > 0) { ctx.fillStyle = PAL.rule; ctx.fillRect(ssX + hW + eW + tW, compY, ssW - hW - eW - tW, 6); }

  // Bottom Biophysical Summary Strip
  const sumY = botPlate.innerY + botPlate.innerH - summaryH;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(botPlate.innerX, sumY, botPlate.innerW, summaryH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(botPlate.innerX, px(sumY));
  ctx.lineTo(botPlate.innerX + botPlate.innerW, px(sumY));
  ctx.stroke();

  const bioItems = compact
    ? [
        `MW ${d.mw.toFixed(0)}Da`,
        `ε ${d.extRed}/${d.extOx}`,
        `GRV ${d.gravy.toFixed(2)}`,
        `pI ${d.pi.toFixed(2)}`,
        `TM ${d.tmCnt}`,
      ]
    : [
        `MW ${d.mw.toFixed(1)} Da`,
        `ε_red/ox ${d.extRed}/${d.extOx}`,
        `GRAVY ${d.gravy.toFixed(2)}`,
        `pI ${d.pi.toFixed(2)}`,
        `TM HELICES ${d.tmCnt}`,
        `αH ${d.helixPct}% · βE ${d.sheetPct}% · T ${d.turnPct}%`,
      ];
  const itemW = botPlate.innerW / bioItems.length;
  ctx.font = `600 ${compact ? 7.6 : 8.5}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  for (let i = 0; i < bioItems.length; i++) {
    const ix = botPlate.innerX + i * itemW;
    if (i > 0) {
      ctx.strokeStyle = PAL.rule;
      ctx.beginPath();
      ctx.moveTo(px(ix), sumY + 3);
      ctx.lineTo(px(ix), sumY + summaryH - 3);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = i === 3 ? PAL.ok : (i === 4 && d.tmCnt > 0 ? PAL.signal : PAL.secondary);
    ctx.fillText(fitText(ctx, bioItems[i], itemW - 6), ix + itemW * 0.5, sumY + summaryH * 0.5 + 0.5);
  }
  ctx.restore();

  ctx.restore();
  return { phRect, resHits };
}
