// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Quantitative Finance, Ledger, L2 Orderbook & FIX 4.4 Scopes (0px square plates)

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

const ACCT_DEFAULTS = [
  { id: 0, code: 1000, name: "1000 Cash USD", short: "1000 Cash USD", type: "ASSET", ccy: 0, balance: 1000000 },
  { id: 1, code: 1010, name: "1010 Cash EUR", short: "1010 Cash EUR", type: "ASSET", ccy: 1, balance: 500000 },
  { id: 2, code: 1200, name: "1200 Clearing", short: "1200 Clearing", type: "ASSET", ccy: 0, balance: 250000 },
  { id: 3, code: 2000, name: "2000 Payable", short: "2000 Payable", type: "LIAB", ccy: 0, balance: -350000 },
  { id: 4, code: 3000, name: "3000 Equity", short: "3000 Equity", type: "EQTY", ccy: 0, balance: -1250000 },
  { id: 5, code: 4000, name: "4000 Fee Rev", short: "4000 Fee Rev", type: "REV", ccy: 0, balance: -150000 },
];

const QUANT_REGIMES = ["BALANCED", "MOMENTUM", "FAT-TAIL"];
const FIX_MSG_NAMES = ["35=A Logon", "35=D NewOrder", "35=8 ExecRpt", "35=W MktData"];

const FIX_HEADER_TAGS = new Set([8, 9, 34, 35, 52]);
const FIX_SENSITIVE_TAGS = new Set([1, 49, 56, 448, 553, 554, 925]);
const FIX_TAG_SPEC = {
  1: ["Account", "Client account mnemonic (PII-redacted in audit logs)"],
  6: ["AvgPx", "Calculated average fill price across all executions"],
  7: ["BeginSeqNo", "First message sequence number requested for gap-fill resend"],
  8: ["BeginString", "FIX protocol version header (must be first field)"],
  9: ["BodyLength", "Byte count from tag 35 through SOH immediately before tag 10"],
  10: ["CheckSum", "3-digit modulo-256 sum of all preceding wire bytes"],
  11: ["ClOrdID", "Client-assigned unique order correlation identifier"],
  14: ["CumQty", "Total cumulative quantity executed for this order"],
  16: ["EndSeqNo", "Final sequence number requested (0 = infinity / open-ended)"],
  17: ["ExecID", "Unique execution report identifier assigned by venue"],
  34: ["MsgSeqNum", "Monotonic integer session sequence number"],
  35: ["MsgType", "Message class (A=Logon, D=NewOrder, 8=ExecRpt, 2=Resend, W=Snap)"],
  37: ["OrderID", "Exchange-assigned unique order book identifier"],
  38: ["OrderQty", "Total shares or contracts ordered"],
  39: ["OrdStatus", "Current order lifecycle state (0=New, 1=PartFill, 2=Fill, 4=Cxl)"],
  40: ["OrdType", "Execution type (1=Market, 2=Limit, 3=Stop)"],
  44: ["Price", "Limit price per unit in instrument quote currency"],
  49: ["SenderCompID", "Originating firm session identifier (PII-redacted)"],
  52: ["SendingTime", "UTC transmission timestamp (YYYYMMDD-HH:MM:SS.sss)"],
  54: ["Side", "Order side (1=Buy, 2=Sell, 5=SellShort)"],
  55: ["Symbol", "Ticker symbol or instrument root identifier"],
  56: ["TargetCompID", "Receiving counterparty session identifier (PII-redacted)"],
  59: ["TimeInForce", "Order duration (0=Day, 1=GTC, 3=IOC, 4=FOK)"],
  98: ["EncryptMethod", "Transport encryption method (0=None / TLS external)"],
  108: ["HeartBtInt", "Session heartbeat interval in seconds"],
  150: ["ExecType", "Event triggering this ExecutionReport (0=New, F=Trade)"],
  151: ["LeavesQty", "Remaining open quantity still resting on the book"],
  262: ["MDReqID", "Market data snapshot request correlation ID"],
  268: ["NoMDEntries", "Repeating group count of L2 book entries"],
  269: ["MDEntryType", "Entry side (0=Bid, 1=Offer/Ask, 2=Trade)"],
  270: ["MDEntryPx", "Price level of the market data entry"],
  271: ["MDEntrySize", "Aggregate size resting at the price level"],
  448: ["PartyID", "Executing/clearing party identifier (PII-redacted)"],
  553: ["Username", "Session authentication username (PII-redacted)"],
  554: ["Password", "Session credential secret (PII-redacted)"],
  925: ["NewPassword", "Credential rotation secret (PII-redacted)"],
};

const DEFAULT_LATENCY = [
  1.12, 1.08, 1.15, 1.04, 1.19, 1.11, 1.07, 1.24, 1.09, 1.05, 1.13, 1.18,
  1.06, 1.10, 1.22, 1.08, 1.14, 1.03, 1.16, 1.11, 1.09, 1.27, 1.12, 1.07,
  1.15, 1.06, 1.11, 1.18, 1.09, 1.05, 1.13, 1.10,
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const px = (v) => Math.round(v) + 0.5;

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

function fmtMoney(cents, ccy = 0, compact = false) {
  const n = Number(cents) || 0;
  const sym = ccy === 1 || ccy === "EUR" ? "€" : "$";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n) / 100;
  if (compact && abs >= 10000) return `${sign}${sym}${(abs / 1000).toFixed(1)}k`;
  const parts = abs.toFixed(2).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${sym}${parts.join(".")}`;
}

function fmtTickPx(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 500) return (n / 100).toFixed(2);
  return n.toFixed(2);
}

function fmtPct(v, decimals = 2) {
  const n = Number(v) || 0;
  const pct = Math.abs(n) <= 2 ? n * 100 : n;
  return `${pct.toFixed(decimals)}%`;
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
  ctx.font = `500 ${narrow ? 8.8 : 9.3}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(titleW + 18, narrow ? 92 : 190));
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
      ctx.font = `500 8.6px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.5) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.4px ${FONT_COND}`;
      const maxTitleW = rw - 14 - (drawRight ? rightW + 10 : 0);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `500 8.6px ${FONT_MONO}`;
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

function drawTag(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, align = "left") {
  ctx.font = `500 8.5px ${FONT_MONO}`;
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

function drawCrosshairBox(ctx, rect, mx, my, lines) {
  if (!lines || !lines.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  ctx.strokeStyle = "rgba(104,113,117,0.75)";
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

  ctx.font = `500 9px ${FONT_MONO}`;
  let maxW = 0;
  for (const line of lines) {
    const lw = ctx.measureText(line).width;
    if (lw > maxW) maxW = lw;
  }
  const bw = Math.min(rect.w - 8, Math.ceil(maxW) + 14);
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
  ctx.fillStyle = "rgba(5,6,7,0.95)";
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

function normCdf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

function bsmEval(S, K, vol, r, T, isPut) {
  const s = Math.max(0.01, S);
  const k = Math.max(0.01, K);
  const v = Math.max(0.01, vol);
  const t = Math.max(1e-4, T);
  const sqrtT = Math.sqrt(t);
  const d1 = (Math.log(s / k) + (r + 0.5 * v * v) * t) / (v * sqrtT);
  const d2 = d1 - v * sqrtT;
  const nd1 = normCdf(d1);
  const nd2 = normCdf(d2);
  const pdf = Math.exp(-0.5 * d1 * d1) / Math.sqrt(2 * Math.PI);
  const disc = Math.exp(-r * t);
  const call = s * nd1 - k * disc * nd2;
  const put = k * disc * normCdf(-d2) - s * normCdf(-d1);
  const delta = isPut ? nd1 - 1 : nd1;
  const gamma = pdf / (s * v * sqrtT);
  const vega = s * pdf * sqrtT * 0.01;
  const theta = (-(s * pdf * v) / (2 * sqrtT) - (isPut ? -1 : 1) * r * k * disc * (isPut ? normCdf(-d2) : nd2)) / 365;
  const rho = ((isPut ? -1 : 1) * k * t * disc * (isPut ? normCdf(-d2) : nd2)) * 0.01;
  const parityErr = Math.abs(call - put - (s - k * disc));
  return { call, put, price: isPut ? put : call, delta, gamma, vega, theta, rho, parityErr };
}

// ============================================================================
// MODE 0: DOUBLE-ENTRY LEDGER TOPOLOGY, TRIAL BALANCE & SHA-256 HASH CHAIN
// ============================================================================
function normalizeLedgerState(state = {}) {
  const s = state && state.ledger && typeof state.ledger === "object" ? { ...state.ledger, ...state } : (state || {});
  const srcAccts = Array.isArray(s.accounts) && s.accounts.length >= 6 ? s.accounts : ACCT_DEFAULTS;
  const accounts = [];
  for (let i = 0; i < 6; i++) {
    const a = srcAccts[i] || ACCT_DEFAULTS[i];
    const def = ACCT_DEFAULTS[i];
    accounts.push({
      id: a.id ?? a.index ?? i,
      code: Number(a.code ?? def.code),
      name: a.name || def.name,
      short: a.short || a.name || def.short,
      type: a.type || def.type,
      ccy: a.ccy === 1 || a.ccy === "EUR" ? 1 : 0,
      balance: Number(a.balance ?? def.balance),
    });
  }
  const drAcct = clamp(Number(s.drAcct ?? s.dr ?? 0) | 0, 0, 5);
  const crAcct = clamp(Number(s.crAcct ?? s.cr ?? 2) | 0, 0, 5);
  const amount = Math.max(0, Number(s.amount ?? 25000));
  const fxBps = Math.max(100, Number(s.fxBps ?? 10850));
  const tamper = Boolean(s.tamper);
  const chainOk = s.chainOk !== undefined ? Boolean(s.chainOk) : !tamper;
  const tamperSeq = Number(s.tamperSeq ?? (tamper ? 3 : 0));

  let entries = [];
  if (Array.isArray(s.entries) && s.entries.length > 0) {
    entries = s.entries.map((e, idx) => ({
      seq: Number(e.seq ?? idx + 1),
      kind: Number(e.kind ?? 0),
      dr: clamp(Number(e.dr ?? 0) | 0, 0, 5),
      cr: clamp(Number(e.cr ?? 2) | 0, 0, 5),
      amtDr: Number(e.amtDr ?? e.amount ?? 25000),
      amtCr: Number(e.amtCr ?? e.amtDr ?? e.amount ?? 25000),
      fxBps: Number(e.fxBps ?? fxBps),
      valid: e.valid !== undefined ? Boolean(e.valid) : (!tamper || Number(e.seq ?? idx + 1) < tamperSeq),
      sha256: String(e.sha256 || e.hash || "a4f19c208e73b1d209f4c6a8e5127b3c"),
      prevHash: e.prevHash ? String(e.prevHash) : "",
    }));
  } else {
    entries = [
      { seq: 1, kind: 0, dr: 0, cr: 4, amtDr: 1000000, amtCr: 1000000, fxBps: 10850, valid: true, sha256: "7f4a21c8e903d4b211a8f5c7e2049b61" },
      { seq: 2, kind: 0, dr: 2, cr: 3, amtDr: 250000, amtCr: 250000, fxBps: 10850, valid: true, sha256: "3c8e19b044f7a2d590e3c6b1a8257d44" },
      { seq: 3, kind: 1, dr: 1, cr: 0, amtDr: 150000, amtCr: 162750, fxBps: 10850, valid: !tamper, sha256: "9b12e6f3a084c5d721f9b4e0c6381a92" },
      { seq: 4, kind: 0, dr: 0, cr: 5, amtDr: 45000, amtCr: 45000, fxBps: 10850, valid: !tamper, sha256: "d208a4c177e5b9f036c2a8d4e1953f0b" },
      { seq: 5, kind: 0, dr: 0, cr: 2, amtDr: 25000, amtCr: 25000, fxBps: 10850, valid: !tamper, sha256: "5e91f0b3c612a8e470d1b5c9f2478e13" },
    ];
  }
  for (let i = 0; i < entries.length; i++) {
    if (!entries[i].prevHash) {
      entries[i].prevHash = i === 0 ? "0000000000000000" : entries[i - 1].sha256;
    }
  }

  const usdDr = Number(s.usdDr ?? 1320000);
  const usdCr = Number(s.usdCr ?? usdDr);
  const eurDr = Number(s.eurDr ?? 500000);
  const eurCr = Number(s.eurCr ?? eurDr);
  const balanced = s.balanced !== undefined ? Boolean(s.balanced) : (usdDr === usdCr && eurDr === eurCr);
  const rejects = Number(s.rejects ?? 0);
  const fxResid = Number(s.fxResid ?? 0);
  const selectedSeq = s.selectedSeq ?? s.selectedEntry ?? -1;

  return {
    accounts, drAcct, crAcct, amount, fxBps, tamper, chainOk, tamperSeq,
    entries, usdDr, usdCr, eurDr, eurCr, balanced, rejects, fxResid, selectedSeq,
  };
}

export function drawLedgerStage(ctx, w, h, state = {}) {
  const L = normalizeLedgerState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const acctHits = [];
  const entryHits = [];

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, "01 LEDGER · DOUBLE-ENTRY & SHA-256 SEAL", "01 LEDGER", [
    { text: `FX ${(L.fxBps / 10000).toFixed(4)}`, color: PAL.info },
    { text: `ENTRIES ${L.entries.length}`, color: PAL.secondary },
    {
      text: L.chainOk ? "SEAL OK" : `TAMPER #${L.tamperSeq || "?"}`,
      color: L.chainOk ? PAL.ok : PAL.fault,
      border: L.chainOk ? PAL.rule : PAL.fault,
    },
    {
      text: L.balanced ? "DR == CR" : "DRIFT",
      color: L.balanced ? PAL.ok : PAL.fault,
      border: L.balanced ? PAL.rule : PAL.fault,
    },
  ]);

  const pad = narrow ? 6 : 8;
  const gap = narrow ? 6 : 8;
  const bx = pad;
  const by = hh + pad;
  const bw = Math.max(40, w - pad * 2);
  const bh = Math.max(40, h - hh - pad * 2);

  const topH = Math.floor((bh - gap) * 0.56);
  const botY = by + topH + gap;
  const botH = bh - topH - gap;

  const leftW = Math.floor((bw - gap) * (narrow ? 0.58 : 0.56));
  const rightX = bx + leftW + gap;
  const rightW = bw - leftW - gap;

  // --- TOP-LEFT: DOUBLE-ENTRY ACCOUNT FLOW TOPOLOGY ---
  const topo = drawPlate(
    ctx, bx, by, leftW, topH,
    narrow ? "ACCOUNT FLOW" : "DOUBLE-ENTRY ACCOUNT FLOW TOPOLOGY",
    `${L.accounts[L.drAcct].code} DR→CR ${L.accounts[L.crAcct].code}`,
    PAL.signal
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(topo.innerX, topo.innerY, topo.innerW, topo.innerH);
  ctx.clip();

  const innerPad = narrow ? 5 : 8;
  const colHdrH = 14;
  const gutterW = narrow ? 22 : Math.max(44, Math.min(76, Math.floor(topo.innerW * 0.16)));
  const colW = Math.max(42, Math.floor((topo.innerW - innerPad * 2 - gutterW) * 0.5));
  const col0X = topo.innerX + innerPad;
  const col1X = topo.innerX + topo.innerW - innerPad - colW;
  const rowAreaY = topo.innerY + innerPad + colHdrH;
  const rowGap = narrow ? 5 : 7;
  const rowH = Math.max(22, Math.floor((topo.innerH - innerPad * 2 - colHdrH - rowGap * 2) / 3));

  ctx.font = `600 ${narrow ? 8 : 8.5}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.fillText(fitText(ctx, narrow ? "ASSETS (DR+)" : "ASSETS · DEBIT NORMAL", colW), col0X, topo.innerY + innerPad + 5);
  ctx.fillText(fitText(ctx, narrow ? "LIAB/EQ/REV" : "LIAB / EQUITY / REV · CREDIT", colW), col1X, topo.innerY + innerPad + 5);

  const cardRects = [];
  for (let i = 0; i < 6; i++) {
    const a = L.accounts[i];
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const cx = col === 0 ? col0X : col1X;
    const cy = rowAreaY + row * (rowH + rowGap);
    const r = { id: a.id, index: i, code: a.code, x: cx, y: cy, w: colW, h: rowH };
    cardRects.push(r);
    acctHits.push({ id: a.id, x: cx, y: cy, w: colW, h: rowH });

    const isDr = i === L.drAcct;
    const isCr = i === L.crAcct;
    const hovered = inRect(ptr, r);

    ctx.fillStyle = hovered ? PAL.raised : PAL.face;
    ctx.fillRect(cx, cy, colW, rowH);
    ctx.strokeStyle = isCr ? PAL.signal : isDr ? PAL.ok : hovered ? PAL.focus : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, colW - 1, rowH - 1);

    const railCol = isDr && isCr ? PAL.warn : isCr ? PAL.signal : isDr ? PAL.ok : PAL.edge;
    ctx.fillStyle = railCol;
    ctx.fillRect(cx, cy, 3, rowH);

    const roleText = isDr && isCr ? "DR/CR" : isDr ? "DR" : isCr ? "CR" : a.type;
    const roleCol = isDr && isCr ? PAL.warn : isCr ? PAL.signal : isDr ? PAL.ok : PAL.muted;
    const tagW = narrow ? 24 : 30;

    // Top row inside card: code + name + role badge
    const topLineY = rowH >= 38 ? cy + Math.floor(rowH * 0.34) : cy + Math.floor(rowH * 0.5);
    ctx.font = `600 ${narrow ? 8.3 : 9.4}px ${FONT_COND}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const nameStr = narrow ? `${a.code} ${a.name.replace(/^\d+\s*/, "").slice(0, 8)}` : a.name;
    ctx.fillText(fitText(ctx, nameStr, colW - tagW - 12), cx + 7, topLineY);

    ctx.font = `600 ${narrow ? 7.6 : 8.2}px ${FONT_MONO}`;
    ctx.fillStyle = roleCol;
    ctx.textAlign = "right";
    ctx.fillText(roleText, cx + colW - 5, topLineY);

    // Bottom row inside card: Int128 balance
    if (rowH >= 32) {
      const botLineY = cy + Math.floor(rowH * 0.72);
      ctx.font = `600 ${narrow ? 8.6 : 10.2}px ${FONT_MONO}`;
      ctx.fillStyle = a.balance >= 0 ? PAL.ok : PAL.info;
      ctx.textAlign = "left";
      const balStr = fmtMoney(a.balance, a.ccy, narrow || colW < 115);
      ctx.fillText(fitText(ctx, balStr, colW - 12), cx + 7, botLineY);

      if (!narrow && colW >= 145) {
        ctx.font = `500 8px ${FONT_MONO}`;
        ctx.fillStyle = PAL.muted;
        ctx.textAlign = "right";
        ctx.fillText(a.ccy === 1 ? "EUR" : "USD", cx + colW - 5, botLineY);
      }
    }
  }

  // Orthogonal DR -> CR Flow Connector inside center gutter
  const drR = cardRects[L.drAcct];
  const crR = cardRects[L.crAcct];
  if (drR && crR) {
    const drCol = L.drAcct < 3 ? 0 : 1;
    const crCol = L.crAcct < 3 ? 0 : 1;
    const midGutterX = Math.round(col0X + colW + gutterW * 0.5) + 0.5;
    const x0 = drCol === 0 ? drR.x + drR.w : drR.x;
    const y0 = px(drR.y + drR.h * 0.5);
    const x1 = crCol === 0 ? crR.x + crR.w : crR.x;
    const y1 = px(crR.y + crR.h * 0.5);
    const midY = px((y0 + y1) * 0.5);

    // First leg (DR green)
    ctx.strokeStyle = PAL.ok;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(midGutterX, y0);
    ctx.lineTo(midGutterX, midY);
    ctx.stroke();

    // Second leg (CR signal orange)
    ctx.strokeStyle = PAL.signal;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(midGutterX, midY);
    ctx.lineTo(midGutterX, y1);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Crisp square source anchor on DR
    ctx.fillStyle = PAL.ok;
    ctx.fillRect(Math.round(x0) - 2, Math.round(y0) - 2, 5, 5);

    // Sharp triangular arrowhead pointing into CR card
    const dir = crCol === 0 ? -1 : 1;
    ctx.fillStyle = PAL.signal;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - dir * 6, y1 - 3.5);
    ctx.lineTo(x1 - dir * 6, y1 + 3.5);
    ctx.closePath();
    ctx.fill();

    // Pending transfer pill (0px square) centered on gutter
    if (!narrow || gutterW >= 24) {
      const amtLabel = fmtMoney(L.amount, L.accounts[L.drAcct].ccy, true);
      const txLabel = narrow ? amtLabel : `DR→CR ${amtLabel}`;
      ctx.font = `600 ${narrow ? 7.6 : 8.5}px ${FONT_MONO}`;
      const tw = Math.ceil(ctx.measureText(txLabel).width);
      const boxW = Math.min(topo.innerW - 12, tw + 8);
      const boxH = 15;
      const boxX = Math.round(midGutterX - boxW * 0.5);
      const boxY = Math.round(midY - boxH * 0.5);
      ctx.fillStyle = PAL.bed;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
      ctx.fillStyle = PAL.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(ctx, txLabel, boxW - 4), boxX + boxW * 0.5, boxY + boxH * 0.5 + 0.5);
    }
  }
  ctx.restore();

  // --- TOP-RIGHT: TRIAL BALANCE & ZERO-DRIFT AUDIT PLATE ---
  const audit = drawPlate(
    ctx, rightX, by, rightW, topH,
    narrow ? "TRIAL BALANCE" : "TRIAL BALANCE & ZERO-DRIFT AUDIT",
    L.balanced ? "ZERO DRIFT" : "UNBALANCED",
    L.balanced ? PAL.ok : PAL.fault
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(audit.innerX, audit.innerY, audit.innerW, audit.innerH);
  ctx.clip();

  const aPad = narrow ? 5 : 8;
  const barAreaH = Math.max(46, Math.floor((audit.innerH - aPad * 2) * 0.52));
  const maxAbs = Math.max(10000, ...L.accounts.map((a) => Math.abs(a.balance)));
  const barRowH = Math.max(8, Math.floor(barAreaH / 6));
  const lblW = narrow ? 32 : 42;
  const valW = narrow ? 46 : 64;
  const trackX = audit.innerX + aPad + lblW;
  const trackW = Math.max(20, audit.innerW - aPad * 2 - lblW - valW - 6);
  const zeroX = trackX + Math.floor(trackW * 0.5);

  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px(zeroX), audit.innerY + aPad);
  ctx.lineTo(px(zeroX), audit.innerY + aPad + barRowH * 6);
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = L.accounts[i];
    const ry = audit.innerY + aPad + i * barRowH;
    const midY = ry + barRowH * 0.5;
    const bhBar = Math.max(4, barRowH - 4);
    const frac = clamp(Math.abs(a.balance) / maxAbs, 0, 1);
    const len = Math.max(2, Math.round(frac * (trackW * 0.48)));

    ctx.fillStyle = PAL.face;
    ctx.fillRect(trackX, Math.round(midY - bhBar * 0.5), trackW, bhBar);

    const barCol = i === L.crAcct ? PAL.signal : a.balance >= 0 ? PAL.ok : PAL.info;
    ctx.fillStyle = hexAlpha(barCol, 0.72);
    if (a.balance >= 0) {
      ctx.fillRect(zeroX, Math.round(midY - bhBar * 0.5), len, bhBar);
      ctx.fillStyle = barCol;
      ctx.fillRect(zeroX + len - 1, Math.round(midY - bhBar * 0.5), 2, bhBar);
    } else {
      ctx.fillRect(zeroX - len, Math.round(midY - bhBar * 0.5), len, bhBar);
      ctx.fillStyle = barCol;
      ctx.fillRect(zeroX - len, Math.round(midY - bhBar * 0.5), 2, bhBar);
    }

    ctx.font = `500 ${narrow ? 7.8 : 8.5}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = i === L.drAcct ? PAL.ok : i === L.crAcct ? PAL.signal : PAL.secondary;
    ctx.textAlign = "left";
    ctx.fillText(String(a.code), audit.innerX + aPad, midY);

    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "right";
    ctx.fillText(
      fitText(ctx, fmtMoney(a.balance, a.ccy, true), valW),
      audit.innerX + audit.innerW - aPad,
      midY
    );
  }

  // Audit KPI rows below bars
  const tblY = audit.innerY + aPad + barAreaH + 6;
  const tblH = Math.max(36, audit.innerY + audit.innerH - tblY - aPad);
  const auditRows = [
    {
      k: "USD DR==CR",
      v: narrow ? fmtMoney(L.usdDr, 0, true) : `${fmtMoney(L.usdDr, 0, true)} == ${fmtMoney(L.usdCr, 0, true)}`,
      ok: L.usdDr === L.usdCr,
      badge: L.usdDr === L.usdCr ? "OK" : "ERR",
    },
    {
      k: "EUR DR==CR",
      v: narrow ? fmtMoney(L.eurDr, 1, true) : `${fmtMoney(L.eurDr, 1, true)} == ${fmtMoney(L.eurCr, 1, true)}`,
      ok: L.eurDr === L.eurCr,
      badge: L.eurDr === L.eurCr ? "OK" : "ERR",
    },
    {
      k: "REJECTED",
      v: `${L.rejects} UNBAL · FX ${L.fxResid}c`,
      ok: true,
      warn: L.rejects > 0,
      badge: L.rejects > 0 ? "GUARD" : "0 ERR",
    },
    {
      k: "SHA-256 SEAL",
      v: L.chainOk ? "GENESIS→HEAD OK" : `BREAK AT #${L.tamperSeq}`,
      ok: L.chainOk,
      badge: L.chainOk ? "VALID" : "TAMPER",
    },
  ];
  const rStep = Math.max(12, Math.floor(tblH / auditRows.length));
  for (let i = 0; i < auditRows.length; i++) {
    const row = auditRows[i];
    const ry = tblY + i * rStep;
    const cy = ry + rStep * 0.5;
    ctx.fillStyle = i % 2 === 0 ? PAL.face : PAL.bed;
    ctx.fillRect(audit.innerX + aPad, ry, audit.innerW - aPad * 2, rStep - 1);

    const bCol = !row.ok ? PAL.fault : row.warn ? PAL.warn : PAL.ok;
    ctx.fillStyle = bCol;
    ctx.fillRect(audit.innerX + aPad, ry, 2, rStep - 1);

    ctx.font = `600 ${narrow ? 7.6 : 8.4}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.fillText(row.k, audit.innerX + aPad + 6, cy);

    const badgeW = narrow ? 34 : 44;
    if (audit.innerW > 180) {
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "right";
      ctx.fillText(
        fitText(ctx, row.v, audit.innerW - aPad * 2 - badgeW - 76),
        audit.innerX + audit.innerW - aPad - badgeW - 6,
        cy
      );
    }

    ctx.fillStyle = bCol;
    ctx.textAlign = "right";
    ctx.fillText(row.badge, audit.innerX + audit.innerW - aPad - 4, cy);
  }
  ctx.restore();

  // --- BOTTOM 44%: LIVE SHA-256 HASH-CHAIN AUDIT TRAIL ---
  const chainPlate = drawPlate(
    ctx, bx, botY, bw, botH,
    narrow ? "SHA-256 HASH CHAIN" : "LIVE SHA-256 HASH-CHAIN AUDIT TRAIL",
    L.chainOk ? `INTACT · ${L.entries.length} BLOCKS` : `BROKEN AT #${L.tamperSeq}`,
    L.chainOk ? PAL.ok : PAL.fault
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(chainPlate.innerX, chainPlate.innerY, chainPlate.innerW, chainPlate.innerH);
  ctx.clip();

  const cPad = narrow ? 6 : 10;
  const linkW = narrow ? 14 : 20;
  const minCardW = narrow ? 92 : 124;
  const availW = Math.max(60, chainPlate.innerW - cPad * 2);
  const maxVisible = Math.max(1, Math.floor((availW + linkW) / (minCardW + linkW)));
  const visible = L.entries.slice(-maxVisible);
  const count = visible.length;
  const cardW = Math.min(210, Math.max(minCardW, Math.floor((availW - linkW * Math.max(0, count - 1)) / Math.max(1, count))));
  const cardH = Math.max(48, Math.min(132, chainPlate.innerH - cPad * 2));
  const cardY = chainPlate.innerY + Math.floor((chainPlate.innerH - cardH) * 0.5);

  let hoveredEntry = null;
  let hoveredRect = null;

  for (let i = 0; i < count; i++) {
    const e = visible[i];
    const ex = chainPlate.innerX + cPad + i * (cardW + linkW);
    const r = { seq: e.seq, x: ex, y: cardY, w: cardW, h: cardH };
    entryHits.push(r);

    const isSelected = Number(L.selectedSeq) === e.seq;
    const isHover = inRect(ptr, r);
    if (isHover) {
      hoveredEntry = e;
      hoveredRect = r;
    }

    const ok = e.valid;
    const accent = ok ? PAL.ok : PAL.fault;

    // Prev-hash link arrow from previous block
    if (i > 0) {
      const lx0 = ex - linkW + 2;
      const lx1 = ex - 2;
      const ly = px(cardY + cardH * 0.5);
      ctx.strokeStyle = ok ? PAL.ok : PAL.fault;
      ctx.lineWidth = 1.4;
      if (!ok) ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(lx0, ly);
      ctx.lineTo(lx1, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      if (ok) {
        ctx.fillStyle = PAL.ok;
        ctx.beginPath();
        ctx.moveTo(lx0, ly);
        ctx.lineTo(lx0 + 5, ly - 3);
        ctx.lineTo(lx0 + 5, ly + 3);
        ctx.closePath();
        ctx.fill();
      } else {
        const mx = (lx0 + lx1) * 0.5;
        ctx.strokeStyle = PAL.fault;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mx - 3.5, ly - 3.5);
        ctx.lineTo(mx + 3.5, ly + 3.5);
        ctx.moveTo(mx + 3.5, ly - 3.5);
        ctx.lineTo(mx - 3.5, ly + 3.5);
        ctx.stroke();
      }
    }

    // Block card body
    ctx.fillStyle = isHover ? PAL.raised : PAL.face;
    ctx.fillRect(ex, cardY, cardW, cardH);
    ctx.strokeStyle = isSelected ? PAL.signal : isHover ? PAL.focus : ok ? PAL.rule : PAL.fault;
    ctx.lineWidth = 1;
    ctx.strokeRect(ex + 0.5, cardY + 0.5, cardW - 1, cardH - 1);

    // Top 2px validity bar
    ctx.fillStyle = isSelected ? PAL.signal : accent;
    ctx.fillRect(ex, cardY, cardW, 2);

    // Block header row
    const hY = cardY + 13;
    ctx.font = `600 ${narrow ? 8.5 : 9.4}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.fillText(`#${e.seq}`, ex + 6, hY);

    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.fillText(ok ? "OK" : "TAMPER", ex + cardW - 6, hY);

    // Legs row: DR -> CR
    const drCode = L.accounts[e.dr] ? L.accounts[e.dr].code : 1000;
    const crCode = L.accounts[e.cr] ? L.accounts[e.cr].code : 1200;
    const legY = cardY + Math.floor(cardH * 0.42);
    ctx.font = `500 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.ok;
    ctx.fillText(`DR ${drCode}`, ex + 6, legY);
    ctx.fillStyle = PAL.signal;
    ctx.textAlign = "right";
    ctx.fillText(`CR ${crCode}`, ex + cardW - 6, legY);

    // Amount row
    const amtY = cardY + Math.floor(cardH * 0.62);
    ctx.font = `600 ${narrow ? 8.6 : 9.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    const ccy = L.accounts[e.dr] ? L.accounts[e.dr].ccy : 0;
    ctx.fillText(fitText(ctx, fmtMoney(e.amtDr, ccy, true), cardW - 34), ex + 6, amtY);
    if (e.kind === 1) {
      ctx.font = `500 7.8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.info;
      ctx.textAlign = "right";
      ctx.fillText("FX", ex + cardW - 6, amtY);
    }

    // Hash + Prev-hash footer
    if (cardH >= 64) {
      const hashY = cardY + cardH - 10;
      ctx.font = `500 7.8px ${FONT_MONO}`;
      ctx.fillStyle = ok ? PAL.muted : PAL.fault;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, `H:${e.sha256.slice(0, 10)}`, cardW - 12), ex + 6, hashY);
    }
    if (cardH >= 84) {
      const prevY = cardY + cardH - 22;
      ctx.font = `500 7.5px ${FONT_MONO}`;
      ctx.fillStyle = PAL.edge;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, `P:${e.prevHash.slice(0, 10)}`, cardW - 12), ex + 6, prevY);
    }
  }

  if (hoveredEntry && hoveredRect) {
    drawCrosshairBox(ctx, chainPlate, ptr.x, ptr.y, [
      `ENTRY #${hoveredEntry.seq} · ${hoveredEntry.valid ? "SHA-256 VALID" : "TAMPER FAULT"}`,
      `DR ${L.accounts[hoveredEntry.dr].name} → CR ${L.accounts[hoveredEntry.cr].name}`,
      `AMT ${fmtMoney(hoveredEntry.amtDr, L.accounts[hoveredEntry.dr].ccy)} · PREV ${hoveredEntry.prevHash.slice(0, 12)}`,
      `SHA ${hoveredEntry.sha256.slice(0, 24)}…`,
    ]);
  }
  ctx.restore();

  return { acctHits, entryHits };
}

// ============================================================================
// MODE 1: CUMULATIVE L2 ORDERBOOK DEPTH, TRADE TAPE & PRICE-LEVEL LADDER
// ============================================================================
function normalizeLobState(state = {}) {
  const s = state && (state.orderbook || state.lob) && typeof (state.orderbook || state.lob) === "object"
    ? { ...(state.orderbook || state.lob), ...state }
    : (state || {});

  const defaultBids = [
    { px: 9998, qty: 140, orders: 3 },
    { px: 9996, qty: 220, orders: 5 },
    { px: 9994, qty: 310, orders: 4 },
    { px: 9992, qty: 260, orders: 6 },
    { px: 9990, qty: 420, orders: 7 },
    { px: 9988, qty: 380, orders: 5 },
  ];
  const defaultAsks = [
    { px: 10002, qty: 120, orders: 2 },
    { px: 10004, qty: 210, orders: 4 },
    { px: 10006, qty: 290, orders: 5 },
    { px: 10008, qty: 340, orders: 6 },
    { px: 10010, qty: 390, orders: 4 },
    { px: 10012, qty: 450, orders: 8 },
  ];

  const rawBids = Array.isArray(s.bids) && s.bids.length ? s.bids : defaultBids;
  const rawAsks = Array.isArray(s.asks) && s.asks.length ? s.asks : defaultAsks;

  let cB = 0;
  const bids = rawBids
    .map((b) => ({ px: Number(b.px ?? b.price ?? 0), qty: Math.max(0, Number(b.qty ?? b.size ?? 0)), orders: Number(b.orders ?? 1) }))
    .sort((a, b) => b.px - a.px)
    .map((b) => { cB += b.qty; return { ...b, cum: cB }; });

  let cA = 0;
  const asks = rawAsks
    .map((a) => ({ px: Number(a.px ?? a.price ?? 0), qty: Math.max(0, Number(a.qty ?? a.size ?? 0)), orders: Number(a.orders ?? 1) }))
    .sort((a, b) => a.px - b.px)
    .map((a) => { cA += a.qty; return { ...a, cum: cA }; });

  const bestBid = Number(s.bestBid ?? (bids[0] ? bids[0].px : 9998));
  const bestAsk = Number(s.bestAsk ?? (asks[0] ? asks[0].px : 10002));
  const spread = Number(s.spread ?? Math.max(0, bestAsk - bestBid));
  const vwap = Number(s.vwap ?? ((bestBid + bestAsk) * 0.5));
  const totB = bids.length ? bids[bids.length - 1].cum : 1;
  const totA = asks.length ? asks[asks.length - 1].cum : 1;
  const imbalance = Number(s.imbalance ?? ((totB - totA) / Math.max(1, totB + totA)));
  const selectedPrice = s.selectedPrice ?? s.price ?? -1;

  const restQty = Number(s.restQty ?? (totB + totA));
  const fillQty = Number(s.fillQty ?? 640);
  const cancQty = Number(s.cancQty ?? 180);
  const subQty = Number(s.subQty ?? (restQty + fillQty + cancQty));
  const conservOk = s.conservOk !== undefined ? Boolean(s.conservOk) : (subQty === restQty + fillQty + cancQty);
  const uncrossed = s.uncrossed !== undefined ? Boolean(s.uncrossed) : (bestBid < bestAsk);

  const defaultTrades = [
    { id: 108, px: 10002, qty: 80, isBuy: true, time: "17:30:14" },
    { id: 107, px: 9998, qty: 120, isBuy: false, time: "17:30:11" },
    { id: 106, px: 10002, qty: 65, isBuy: true, time: "17:30:08" },
    { id: 105, px: 10000, qty: 150, isBuy: true, time: "17:30:04" },
    { id: 104, px: 9998, qty: 95, isBuy: false, time: "17:29:59" },
    { id: 103, px: 9996, qty: 130, isBuy: false, time: "17:29:53" },
  ];
  const trades = (Array.isArray(s.trades) && s.trades.length ? s.trades : defaultTrades).map((t, i) => ({
    id: t.id ?? (100 - i),
    px: Number(t.px ?? t.price ?? 10000),
    qty: Number(t.qty ?? t.size ?? 0),
    isBuy: t.isBuy !== undefined ? Boolean(t.isBuy) : (String(t.side || "BUY").toUpperCase() === "BUY" || String(t.side || "").toUpperCase() === "BID"),
    time: t.time || `T-${String(i * 3 + 1).padStart(2, "0")}s`,
  }));

  return {
    bids, asks, bestBid, bestAsk, spread, vwap, imbalance, selectedPrice,
    subQty, restQty, fillQty, cancQty, conservOk, uncrossed, trades,
    tradeCount: Number(s.tradeCount ?? trades.length),
  };
}

export function drawOrderbookStage(ctx, w, h, state = {}) {
  const B = normalizeLobState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const ladderHits = [];

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const midPx = (B.bestBid + B.bestAsk) * 0.5;
  const hh = drawHeaderBar(ctx, w, "02 ORDERBOOK · L2 DEPTH & ORDER CONSERVATION", "02 ORDERBOOK", [
    { text: `MID $${fmtTickPx(midPx)}`, color: PAL.signal, border: PAL.signal },
    { text: `SPR ${B.spread}t`, color: PAL.ink },
    { text: `VWAP $${fmtTickPx(B.vwap)}`, color: PAL.info },
    {
      text: B.conservOk ? "CONSERVED" : "QTY FAULT",
      color: B.conservOk ? PAL.ok : PAL.fault,
      border: B.conservOk ? PAL.rule : PAL.fault,
    },
  ]);

  const pad = narrow ? 6 : 8;
  const gap = narrow ? 6 : 8;
  const bx = pad;
  const by = hh + pad;
  const bw = Math.max(40, w - pad * 2);
  const bh = Math.max(40, h - hh - pad * 2);

  const leftW = Math.floor((bw - gap) * (narrow ? 0.56 : 0.6));
  const rightX = bx + leftW + gap;
  const rightW = bw - leftW - gap;

  const topH = Math.floor((bh - gap) * 0.58);
  const botY = by + topH + gap;
  const botH = bh - topH - gap;

  // --- LEFT-TOP 58%: CUMULATIVE L2 MARKET DEPTH CHART ---
  const depthPlate = drawPlate(
    ctx, bx, by, leftW, topH,
    narrow ? "L2 DEPTH" : "CUMULATIVE L2 MARKET DEPTH",
    `IMB ${B.imbalance >= 0 ? "+" : ""}${(B.imbalance * 100).toFixed(1)}%`,
    B.imbalance >= 0 ? PAL.ok : PAL.fault
  );

  const axisL = narrow ? 32 : 42;
  const axisR = 10;
  const axisT = 18;
  const axisB = 18;
  const depthRect = {
    x: depthPlate.innerX + axisL,
    y: depthPlate.innerY + axisT,
    w: Math.max(24, depthPlate.innerW - axisL - axisR),
    h: Math.max(24, depthPlate.innerH - axisT - axisB),
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(depthPlate.innerX, depthPlate.innerY, depthPlate.innerW, depthPlate.innerH);
  ctx.clip();

  drawGrid(ctx, depthRect, narrow ? 4 : 6, 4);

  const minPx = B.bids.length ? B.bids[B.bids.length - 1].px : B.bestBid - 10;
  const maxPx = B.asks.length ? B.asks[B.asks.length - 1].px : B.bestAsk + 10;
  const spanPx = Math.max(2, maxPx - minPx);
  const padPx = spanPx * 0.06;
  const loPx = minPx - padPx;
  const hiPx = maxPx + padPx;
  const maxCum = Math.max(
    10,
    B.bids.length ? B.bids[B.bids.length - 1].cum : 0,
    B.asks.length ? B.asks[B.asks.length - 1].cum : 0
  ) * 1.12;

  const pxToX = (p) => depthRect.x + ((p - loPx) / Math.max(1e-6, hiPx - loPx)) * depthRect.w;
  const qtyToY = (q) => depthRect.y + depthRect.h - (clamp(q, 0, maxCum) / maxCum) * depthRect.h;

  // Spread band shading
  const xBidBest = pxToX(B.bestBid);
  const xAskBest = pxToX(B.bestAsk);
  const xMid = pxToX(midPx);
  ctx.fillStyle = hexAlpha(PAL.signal, 0.1);
  ctx.fillRect(Math.min(xBidBest, xAskBest), depthRect.y, Math.max(1, Math.abs(xAskBest - xBidBest)), depthRect.h);

  // Bid stepped curve (bestBid going left to lowest bid)
  if (B.bids.length) {
    ctx.beginPath();
    ctx.moveTo(xBidBest, depthRect.y + depthRect.h);
    let prevX = xBidBest;
    for (let i = 0; i < B.bids.length; i++) {
      const x = pxToX(B.bids[i].px);
      const y = qtyToY(B.bids[i].cum);
      ctx.lineTo(prevX, y);
      ctx.lineTo(x, y);
      prevX = x;
    }
    ctx.lineTo(depthRect.x, qtyToY(B.bids[B.bids.length - 1].cum));
    ctx.lineTo(depthRect.x, depthRect.y + depthRect.h);
    ctx.closePath();
    ctx.fillStyle = hexAlpha(PAL.ok, 0.18);
    ctx.fill();

    ctx.beginPath();
    prevX = xBidBest;
    for (let i = 0; i < B.bids.length; i++) {
      const x = pxToX(B.bids[i].px);
      const y = qtyToY(B.bids[i].cum);
      if (i === 0) ctx.moveTo(xBidBest, depthRect.y + depthRect.h);
      ctx.lineTo(prevX, y);
      ctx.lineTo(x, y);
      prevX = x;
    }
    ctx.lineTo(depthRect.x, qtyToY(B.bids[B.bids.length - 1].cum));
    ctx.strokeStyle = PAL.ok;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = PAL.ok;
    for (const lv of B.bids) {
      ctx.fillRect(Math.round(pxToX(lv.px)) - 2, Math.round(qtyToY(lv.cum)) - 2, 4, 4);
    }
  }

  // Ask stepped curve (bestAsk going right to highest ask)
  if (B.asks.length) {
    ctx.beginPath();
    ctx.moveTo(xAskBest, depthRect.y + depthRect.h);
    let prevX = xAskBest;
    for (let i = 0; i < B.asks.length; i++) {
      const x = pxToX(B.asks[i].px);
      const y = qtyToY(B.asks[i].cum);
      ctx.lineTo(prevX, y);
      ctx.lineTo(x, y);
      prevX = x;
    }
    ctx.lineTo(depthRect.x + depthRect.w, qtyToY(B.asks[B.asks.length - 1].cum));
    ctx.lineTo(depthRect.x + depthRect.w, depthRect.y + depthRect.h);
    ctx.closePath();
    ctx.fillStyle = hexAlpha(PAL.fault, 0.18);
    ctx.fill();

    ctx.beginPath();
    prevX = xAskBest;
    for (let i = 0; i < B.asks.length; i++) {
      const x = pxToX(B.asks[i].px);
      const y = qtyToY(B.asks[i].cum);
      if (i === 0) ctx.moveTo(xAskBest, depthRect.y + depthRect.h);
      ctx.lineTo(prevX, y);
      ctx.lineTo(x, y);
      prevX = x;
    }
    ctx.lineTo(depthRect.x + depthRect.w, qtyToY(B.asks[B.asks.length - 1].cum));
    ctx.strokeStyle = PAL.fault;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = PAL.fault;
    for (const lv of B.asks) {
      ctx.fillRect(Math.round(pxToX(lv.px)) - 2, Math.round(qtyToY(lv.cum)) - 2, 4, 4);
    }
  }

  // Selected price tick hairline
  if (B.selectedPrice >= loPx && B.selectedPrice <= hiPx) {
    const sx = px(pxToX(B.selectedPrice));
    ctx.strokeStyle = PAL.focus;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(sx, depthRect.y);
    ctx.lineTo(sx, depthRect.y + depthRect.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Crisp orange Mid-Price vertical hairline & badge
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(px(xMid), depthRect.y);
  ctx.lineTo(px(xMid), depthRect.y + depthRect.h);
  ctx.stroke();

  const midTag = narrow ? `MID $${fmtTickPx(midPx)}` : `MID $${fmtTickPx(midPx)} · SPR ${B.spread}t`;
  const tagX = clamp(xMid, depthRect.x + 56, depthRect.x + depthRect.w - 56);
  drawTag(ctx, tagX, depthPlate.innerY + 2, midTag, PAL.ink, PAL.bed, PAL.signal, "center");

  // Axis frame & labels
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(depthRect.x + 0.5, depthRect.y + 0.5, depthRect.w - 1, depthRect.h - 1);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const qVal = Math.round((maxCum * (4 - i)) / 4);
    const y = depthRect.y + (i / 4) * depthRect.h;
    ctx.fillText(String(qVal), depthRect.x - 4, y);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const xTicks = narrow ? 3 : 5;
  for (let i = 0; i <= xTicks; i++) {
    const pVal = loPx + ((hiPx - loPx) * i) / xTicks;
    const x = depthRect.x + (i / xTicks) * depthRect.w;
    if (i === 0) ctx.textAlign = "left";
    else if (i === xTicks) ctx.textAlign = "right";
    else ctx.textAlign = "center";
    ctx.fillText(`$${fmtTickPx(Math.round(pVal))}`, x, depthRect.y + depthRect.h + 4);
  }

  // Hover crosshair reading exact Price & Cumulative Qty
  if (inRect(ptr, depthRect)) {
    const hoverPx = loPx + ((ptr.x - depthRect.x) / depthRect.w) * (hiPx - loPx);
    let sideLabel = "SPREAD";
    let cumQty = 0;
    if (hoverPx <= B.bestBid && B.bids.length) {
      sideLabel = "BID DEPTH";
      for (const lv of B.bids) {
        if (lv.px >= hoverPx) cumQty = lv.cum;
      }
      if (cumQty === 0) cumQty = B.bids[0].cum;
    } else if (hoverPx >= B.bestAsk && B.asks.length) {
      sideLabel = "ASK DEPTH";
      for (const lv of B.asks) {
        if (lv.px <= hoverPx) cumQty = lv.cum;
      }
      if (cumQty === 0) cumQty = B.asks[0].cum;
    }
    const snapY = cumQty > 0 ? qtyToY(cumQty) : ptr.y;
    drawCrosshairBox(ctx, depthRect, ptr.x, snapY, [
      `${sideLabel} · $${fmtTickPx(Math.round(hoverPx))}`,
      `CUM QTY ${cumQty} sh`,
      `BEST $${fmtTickPx(B.bestBid)} / $${fmtTickPx(B.bestAsk)}`,
    ]);
  }
  ctx.restore();

  // --- LEFT-BOTTOM 42%: TRADE EXECUTION TAPE & ORDER CONSERVATION AUDIT ---
  const tapePlate = drawPlate(
    ctx, bx, botY, leftW, botH,
    narrow ? "TAPE & AUDIT" : "TRADE EXECUTION TAPE & ORDER CONSERVATION",
    `${B.tradeCount} TRADES · ${B.uncrossed ? "UNCROSSED" : "CROSSED"}`,
    B.uncrossed ? PAL.ok : PAL.fault
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(tapePlate.innerX, tapePlate.innerY, tapePlate.innerW, tapePlate.innerH);
  ctx.clip();

  const tPad = narrow ? 5 : 8;
  // Conservation invariant bar at top of plate
  const barY = tapePlate.innerY + tPad;
  const eqH = 12;
  const barH = 10;
  const barW = Math.max(20, tapePlate.innerW - tPad * 2);

  ctx.font = `600 ${narrow ? 7.4 : 8.2}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.secondary;
  const eqStr = narrow
    ? `SUB ${B.subQty} == R${B.restQty}+F${B.fillQty}+C${B.cancQty}`
    : `SUBMITTED ${B.subQty} == RESTING ${B.restQty} + FILLED ${B.fillQty} + CANCELED ${B.cancQty}`;
  ctx.fillText(fitText(ctx, eqStr, barW - 44), tapePlate.innerX + tPad, barY + 5);

  ctx.textAlign = "right";
  ctx.fillStyle = B.conservOk ? PAL.ok : PAL.fault;
  ctx.fillText(B.conservOk ? "PROOF OK" : "MISMATCH", tapePlate.innerX + tPad + barW, barY + 5);

  const segY = barY + eqH + 2;
  const denom = Math.max(1, B.subQty);
  const wRest = Math.round((B.restQty / denom) * barW);
  const wFill = Math.round((B.fillQty / denom) * barW);
  const wCanc = Math.max(0, barW - wRest - wFill);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(tapePlate.innerX + tPad, segY, barW, barH);
  ctx.fillStyle = hexAlpha(PAL.info, 0.78);
  ctx.fillRect(tapePlate.innerX + tPad, segY, wRest, barH);
  ctx.fillStyle = hexAlpha(PAL.ok, 0.82);
  ctx.fillRect(tapePlate.innerX + tPad + wRest, segY, wFill, barH);
  ctx.fillStyle = hexAlpha(PAL.muted, 0.65);
  ctx.fillRect(tapePlate.innerX + tPad + wRest + wFill, segY, wCanc, barH);
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(tapePlate.innerX + tPad + 0.5, segY + 0.5, barW - 1, barH - 1);

  // Trade Tape table
  const tblTop = segY + barH + 8;
  const hdrH = 14;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(tapePlate.innerX + tPad, tblTop, barW, hdrH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(tapePlate.innerX + tPad, px(tblTop + hdrH));
  ctx.lineTo(tapePlate.innerX + tPad + barW, px(tblTop + hdrH));
  ctx.stroke();

  const cTime = tapePlate.innerX + tPad + 4;
  const cSide = tapePlate.innerX + tPad + Math.floor(barW * 0.3);
  const cPx = tapePlate.innerX + tPad + Math.floor(barW * 0.72);
  const cQty = tapePlate.innerX + tPad + barW - 4;

  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("TIME", cTime, tblTop + hdrH * 0.5);
  ctx.fillText("SIDE", cSide, tblTop + hdrH * 0.5);
  ctx.textAlign = "right";
  ctx.fillText("PRICE", cPx, tblTop + hdrH * 0.5);
  ctx.fillText("QTY", cQty, tblTop + hdrH * 0.5);

  const rowH = 16;
  const maxRows = Math.max(1, Math.floor((tapePlate.innerY + tapePlate.innerH - (tblTop + hdrH) - 4) / rowH));
  for (let i = 0; i < Math.min(B.trades.length, maxRows); i++) {
    const t = B.trades[i];
    const ry = tblTop + hdrH + i * rowH;
    const cy = ry + rowH * 0.5;
    if (i % 2 === 1) {
      ctx.fillStyle = PAL.face;
      ctx.fillRect(tapePlate.innerX + tPad, ry, barW, rowH);
    }
    ctx.font = `500 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.muted;
    ctx.fillText(fitText(ctx, t.time, cSide - cTime - 4), cTime, cy);

    ctx.fillStyle = t.isBuy ? PAL.ok : PAL.fault;
    ctx.fillText(t.isBuy ? "BUY" : "SELL", cSide, cy);

    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(`$${fmtTickPx(t.px)}`, cPx, cy);
    ctx.fillStyle = PAL.secondary;
    ctx.fillText(String(t.qty), cQty, cy);
  }
  ctx.restore();

  // --- RIGHT 40%: CLICKABLE L2 PRICE-LEVEL LADDER ---
  const ladder = drawPlate(
    ctx, rightX, by, rightW, bh,
    narrow ? "L2 LADDER" : "L2 PRICE-LEVEL LADDER",
    "CLICK ROW = TICK",
    PAL.muted
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(ladder.innerX, ladder.innerY, ladder.innerW, ladder.innerH);
  ctx.clip();

  const lPad = narrow ? 4 : 7;
  const lw = ladder.innerW - lPad * 2;
  const lx = ladder.innerX + lPad;
  const hdrY = ladder.innerY + 4;
  const lHdrH = 15;

  ctx.fillStyle = PAL.face;
  ctx.fillRect(lx, hdrY, lw, lHdrH);
  ctx.strokeStyle = PAL.rule;
  ctx.beginPath();
  ctx.moveTo(lx, px(hdrY + lHdrH));
  ctx.lineTo(lx + lw, px(hdrY + lHdrH));
  ctx.stroke();

  const showOrd = !narrow && lw >= 200;
  const showCum = lw >= 150;
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("PRICE", lx + 6, hdrY + lHdrH * 0.5);
  if (showOrd) {
    ctx.textAlign = "center";
    ctx.fillText("ORD", lx + lw * 0.42, hdrY + lHdrH * 0.5);
  }
  ctx.textAlign = "right";
  ctx.fillText("QTY", showCum ? lx + lw * 0.72 : lx + lw - 6, hdrY + lHdrH * 0.5);
  if (showCum) ctx.fillText("CUM", lx + lw - 6, hdrY + lHdrH * 0.5);

  const spreadH = 24;
  const availH = Math.max(40, ladder.innerH - lHdrH - spreadH - 14);
  const maxPerSide = Math.max(3, Math.min(8, Math.floor((availH * 0.5) / 18)));
  const askLevels = B.asks.slice(0, maxPerSide).reverse(); // Highest ask on top, best ask right above spread
  const bidLevels = B.bids.slice(0, maxPerSide);
  const halfH = Math.floor(availH * 0.5);
  const askRowH = Math.max(16, Math.floor(halfH / Math.max(1, askLevels.length)));
  const bidRowH = Math.max(16, Math.floor(halfH / Math.max(1, bidLevels.length)));
  const maxQty = Math.max(1, ...askLevels.map((a) => a.qty), ...bidLevels.map((b) => b.qty));

  // Asks (stacked above spread banner)
  const asksStartY = hdrY + lHdrH + 3 + Math.max(0, halfH - askLevels.length * askRowH);
  for (let i = 0; i < askLevels.length; i++) {
    const lv = askLevels[i];
    const ry = asksStartY + i * askRowH;
    const hit = { side: "ask", price: lv.px, x: lx, y: ry, w: lw, h: askRowH - 1 };
    ladderHits.push(hit);

    const hovered = inRect(ptr, hit);
    const selected = Number(B.selectedPrice) === lv.px;

    ctx.fillStyle = hovered ? PAL.raised : PAL.bed;
    ctx.fillRect(lx, ry, lw, askRowH - 1);

    const barLen = Math.max(3, Math.round((lv.qty / maxQty) * lw * 0.78));
    ctx.fillStyle = hexAlpha(PAL.fault, hovered ? 0.28 : 0.16);
    ctx.fillRect(lx + lw - barLen, ry, barLen, askRowH - 1);
    ctx.fillStyle = PAL.fault;
    ctx.fillRect(lx + lw - 2, ry, 2, askRowH - 1);

    if (selected) {
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(lx, ry, 2, askRowH - 1);
      ctx.strokeStyle = PAL.signal;
      ctx.strokeRect(lx + 0.5, ry + 0.5, lw - 1, askRowH - 2);
    }

    const cy = ry + (askRowH - 1) * 0.5;
    ctx.font = `600 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.fault;
    ctx.fillText(`$${fmtTickPx(lv.px)}`, lx + 6, cy);
    if (showOrd) {
      ctx.font = `500 8.2px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.fillText(String(lv.orders), lx + lw * 0.42, cy);
    }
    ctx.font = `500 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(String(lv.qty), showCum ? lx + lw * 0.72 : lx + lw - 6, cy);
    if (showCum) {
      ctx.fillStyle = PAL.secondary;
      ctx.fillText(String(lv.cum), lx + lw - 6, cy);
    }
  }

  // Spread Banner
  const spreadY = hdrY + lHdrH + 3 + halfH + 2;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(lx, spreadY, lw, spreadH);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(lx + 0.5, spreadY + 0.5, lw - 1, spreadH - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(lx, spreadY, 3, spreadH);

  ctx.font = `600 ${narrow ? 8.4 : 9.4}px ${FONT_MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = PAL.ink;
  ctx.fillText(`MID $${fmtTickPx(midPx)}`, lx + 8, spreadY + spreadH * 0.5);
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.signal;
  ctx.fillText(`SPR ${B.spread}t`, lx + lw - 7, spreadY + spreadH * 0.5);

  // Bids (stacked below spread banner)
  const bidsStartY = spreadY + spreadH + 3;
  for (let i = 0; i < bidLevels.length; i++) {
    const lv = bidLevels[i];
    const ry = bidsStartY + i * bidRowH;
    const hit = { side: "bid", price: lv.px, x: lx, y: ry, w: lw, h: bidRowH - 1 };
    ladderHits.push(hit);

    const hovered = inRect(ptr, hit);
    const selected = Number(B.selectedPrice) === lv.px;

    ctx.fillStyle = hovered ? PAL.raised : PAL.bed;
    ctx.fillRect(lx, ry, lw, bidRowH - 1);

    const barLen = Math.max(3, Math.round((lv.qty / maxQty) * lw * 0.78));
    ctx.fillStyle = hexAlpha(PAL.ok, hovered ? 0.28 : 0.16);
    ctx.fillRect(lx + lw - barLen, ry, barLen, bidRowH - 1);
    ctx.fillStyle = PAL.ok;
    ctx.fillRect(lx + lw - 2, ry, 2, bidRowH - 1);

    if (selected) {
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(lx, ry, 2, bidRowH - 1);
      ctx.strokeStyle = PAL.signal;
      ctx.strokeRect(lx + 0.5, ry + 0.5, lw - 1, bidRowH - 2);
    }

    const cy = ry + (bidRowH - 1) * 0.5;
    ctx.font = `600 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = PAL.ok;
    ctx.fillText(`$${fmtTickPx(lv.px)}`, lx + 6, cy);
    if (showOrd) {
      ctx.font = `500 8.2px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.fillText(String(lv.orders), lx + lw * 0.42, cy);
    }
    ctx.font = `500 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillStyle = PAL.ink;
    ctx.fillText(String(lv.qty), showCum ? lx + lw * 0.72 : lx + lw - 6, cy);
    if (showCum) {
      ctx.fillStyle = PAL.secondary;
      ctx.fillText(String(lv.cum), lx + lw - 6, cy);
    }
  }
  ctx.restore();

  return { depthRect, ladderHits };
}

// ============================================================================
// MODE 2: BLACK-SCHOLES-MERTON PAYOFF, IV SMILE, GREEKS, VAR & EQUITY SCOPE
// ============================================================================
function normalizeQuantState(state = {}) {
  const s = state && (state.quant_risk || state.quant) && typeof (state.quant_risk || state.quant) === "object"
    ? { ...(state.quant_risk || state.quant), ...state }
    : (state || {});

  const isPut = s.kind === 1 || String(s.kind || "").toUpperCase() === "PUT";
  const regimeIdx = typeof s.regime === "number" ? clamp(s.regime | 0, 0, 2) : 0;
  const regimeName = typeof s.regime === "string" ? s.regime : QUANT_REGIMES[regimeIdx];
  const spot = clamp(Number(s.spot ?? 100), 10, 1000);
  const strike = clamp(Number(s.strike ?? 100), 10, 1000);
  const vol = clamp(Number(s.vol ?? 0.25), 0.03, 2.0);
  const rate = Number(s.rate ?? 0.045);
  const maturity = clamp(Number(s.maturity ?? 0.5), 0.01, 5.0);

  const bsm = bsmEval(spot, strike, vol, rate, maturity, isPut);
  const call = Number(s.call ?? bsm.call);
  const put = Number(s.put ?? bsm.put);
  const delta = Number(s.delta ?? bsm.delta);
  const gamma = Number(s.gamma ?? bsm.gamma);
  const vega = Number(s.vega ?? bsm.vega);
  const theta = Number(s.theta ?? bsm.theta);
  const rho = Number(s.rho ?? bsm.rho);
  const parityErr = Number(s.parityErr ?? bsm.parityErr);

  let payoff = [];
  if (Array.isArray(s.payoff) && s.payoff.length >= 4) {
    payoff = s.payoff.map((p) => ({
      spot: Number(p.spot ?? p.s ?? 0),
      bsm: Number(p.bsm ?? p.price ?? 0),
      expiry: Number(p.expiry ?? p.intrinsic ?? 0),
    }));
  } else {
    const loS = strike * 0.65;
    const hiS = strike * 1.35;
    for (let i = 0; i < 32; i++) {
      const sp = loS + ((hiS - loS) * i) / 31;
      const ev = bsmEval(sp, strike, vol, rate, maturity, isPut);
      const intr = isPut ? Math.max(0, strike - sp) : Math.max(0, sp - strike);
      payoff.push({ spot: sp, bsm: ev.price, expiry: intr });
    }
  }

  let smile = [];
  if (Array.isArray(s.smile) && s.smile.length >= 4) {
    smile = s.smile.map((pt) => ({ strike: Number(pt.strike ?? pt.k ?? 100), iv: Number(pt.iv ?? vol) }));
  } else {
    for (let i = 0; i < 16; i++) {
      const k = strike * (0.75 + (0.5 * i) / 15);
      const m = Math.log(k / spot);
      const iv = clamp(vol + 0.14 * m * m - 0.07 * m, 0.05, 1.5);
      smile.push({ strike: k, iv });
    }
  }

  let returns = Array.isArray(s.returns) && s.returns.length >= 8 ? s.returns.map(Number) : null;
  if (!returns) {
    returns = [];
    for (let i = 0; i < 64; i++) {
      const u1 = ((Math.sin(i * 12.9898 + 1.3) * 43758.5453) % 1 + 1) % 1;
      const u2 = ((Math.sin(i * 78.233 + 2.7) * 43758.5453) % 1 + 1) % 1;
      const z = Math.sqrt(-2 * Math.log(Math.max(1e-4, u1))) * Math.cos(2 * Math.PI * u2);
      const fat = i % 19 === 0 ? -0.022 : 0;
      returns.push(0.0008 + z * 0.0135 + fat);
    }
  }
  const sorted = [...returns].sort((a, b) => a - b);
  const idx95 = Math.max(0, Math.floor(sorted.length * 0.05));
  const idx99 = Math.max(0, Math.floor(sorted.length * 0.01));
  const calcVar95 = Math.max(0.002, -sorted[idx95]);
  const calcVar99 = Math.max(calcVar95, -sorted[idx99]);
  const tail95 = sorted.slice(0, Math.max(1, idx95 + 1));
  const calcCvar95 = Math.max(calcVar95, -(tail95.reduce((a, b) => a + b, 0) / tail95.length));

  const var95 = Math.abs(Number(s.var95 ?? calcVar95));
  const cvar95 = Math.abs(Number(s.cvar95 ?? calcCvar95));
  const var99 = Math.abs(Number(s.var99 ?? calcVar99));
  const cvar99 = Math.abs(Number(s.cvar99 ?? Math.max(var99, cvar95 * 1.15)));

  let equity = Array.isArray(s.equity) && s.equity.length >= 8 ? s.equity.map(Number) : null;
  if (!equity) {
    equity = [100];
    for (let i = 0; i < returns.length; i++) {
      equity.push(equity[equity.length - 1] * (1 + returns[i]));
    }
  }
  const sharpe = Number(s.sharpe ?? 1.62);
  const sortino = Number(s.sortino ?? 2.18);
  const maxDd = Math.abs(Number(s.maxDd ?? 0.068));

  return {
    isPut, regimeName, spot, strike, vol, rate, maturity,
    call, put, price: isPut ? put : call,
    delta, gamma, vega, theta, rho, parityErr,
    payoff, smile, returns, var95, cvar95, var99, cvar99,
    equity, sharpe, sortino, maxDd,
  };
}

export function drawQuantRiskStage(ctx, w, h, state = {}) {
  const Q = normalizeQuantState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const hh = drawHeaderBar(ctx, w, "03 BSM & RISK · BLACK-SCHOLES-MERTON & TAIL VAR", "03 BSM & RISK", [
    { text: Q.isPut ? "PUT" : "CALL", color: PAL.signal, border: PAL.signal },
    { text: `S ${Q.spot.toFixed(1)} / K ${Q.strike.toFixed(1)}`, color: PAL.ink },
    { text: `σ ${(Q.vol * 100).toFixed(1)}%`, color: PAL.info },
    { text: Q.regimeName, color: PAL.secondary },
  ]);

  const pad = narrow ? 6 : 8;
  const gap = narrow ? 6 : 8;
  const bx = pad;
  const by = hh + pad;
  const bw = Math.max(40, w - pad * 2);
  const bh = Math.max(40, h - hh - pad * 2);

  const topH = Math.floor((bh - gap) * 0.54);
  const botY = by + topH + gap;
  const botH = bh - topH - gap;

  const topLeftW = Math.floor((bw - gap) * (narrow ? 0.56 : 0.6));
  const topRightX = bx + topLeftW + gap;
  const topRightW = bw - topLeftW - gap;

  const botLeftW = Math.floor((bw - gap) * 0.52);
  const botRightX = bx + botLeftW + gap;
  const botRightW = bw - botLeftW - gap;

  // --- TOP-LEFT 60%: BSM PAYOFF & INTRINSIC CURVE ---
  const payPlate = drawPlate(
    ctx, bx, by, topLeftW, topH,
    narrow ? "BSM PAYOFF" : "BLACK-SCHOLES-MERTON OPTION PAYOFF & INTRINSIC",
    `${Q.isPut ? "PUT" : "CALL"} $${Q.price.toFixed(2)} · Δ ${Q.delta.toFixed(3)}`,
    PAL.signal
  );

  const pAxisL = narrow ? 30 : 38;
  const pAxisR = 10;
  const pAxisT = 18;
  const pAxisB = 18;
  const payoffRect = {
    x: payPlate.innerX + pAxisL,
    y: payPlate.innerY + pAxisT,
    w: Math.max(24, payPlate.innerW - pAxisL - pAxisR),
    h: Math.max(24, payPlate.innerH - pAxisT - pAxisB),
  };

  let spotXPx = payoffRect.x + payoffRect.w * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(payPlate.innerX, payPlate.innerY, payPlate.innerW, payPlate.innerH);
  ctx.clip();

  drawGrid(ctx, payoffRect, narrow ? 4 : 6, 4);

  const minS = Math.min(...Q.payoff.map((p) => p.spot));
  const maxS = Math.max(...Q.payoff.map((p) => p.spot));
  const maxV = Math.max(2, ...Q.payoff.map((p) => Math.max(p.bsm, p.expiry))) * 1.12;
  const sToX = (sp) => payoffRect.x + ((sp - minS) / Math.max(1e-6, maxS - minS)) * payoffRect.w;
  const vToY = (val) => payoffRect.y + payoffRect.h - (clamp(val, 0, maxV) / maxV) * payoffRect.h;

  // Time-value fill between BSM curve and expiration intrinsic hockey-stick
  ctx.beginPath();
  for (let i = 0; i < Q.payoff.length; i++) {
    const x = sToX(Q.payoff[i].spot);
    const y = vToY(Q.payoff[i].bsm);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = Q.payoff.length - 1; i >= 0; i--) {
    ctx.lineTo(sToX(Q.payoff[i].spot), vToY(Q.payoff[i].expiry));
  }
  ctx.closePath();
  ctx.fillStyle = hexAlpha(PAL.signal, 0.11);
  ctx.fill();

  // Strike vertical hairline (#9ccbdb)
  const strikeX = clamp(sToX(Q.strike), payoffRect.x, payoffRect.x + payoffRect.w);
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(strikeX), payoffRect.y);
  ctx.lineTo(px(strikeX), payoffRect.y + payoffRect.h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.info;
  ctx.textAlign = strikeX > payoffRect.x + payoffRect.w - 42 ? "right" : "left";
  ctx.textBaseline = "top";
  ctx.fillText(`K=${Q.strike.toFixed(0)}`, strikeX + (strikeX > payoffRect.x + payoffRect.w - 42 ? -4 : 4), payoffRect.y + 3);

  // Expiration hockey-stick dashed #9da7aa
  ctx.strokeStyle = PAL.muted;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  for (let i = 0; i < Q.payoff.length; i++) {
    const x = sToX(Q.payoff[i].spot);
    const y = vToY(Q.payoff[i].expiry);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Live BSM value curve crisp #ff713d
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  for (let i = 0; i < Q.payoff.length; i++) {
    const x = sToX(Q.payoff[i].spot);
    const y = vToY(Q.payoff[i].bsm);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Draggable Spot Price S handle
  spotXPx = clamp(sToX(Q.spot), payoffRect.x, payoffRect.x + payoffRect.w);
  const spotYPx = vToY(Q.price);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(px(spotXPx), payoffRect.y);
  ctx.lineTo(px(spotXPx), payoffRect.y + payoffRect.h);
  ctx.stroke();

  // Top draggable grip tab
  const gripLabel = `S ${Q.spot.toFixed(1)}`;
  const gripX = clamp(spotXPx, payoffRect.x + 26, payoffRect.x + payoffRect.w - 26);
  drawTag(ctx, gripX, payPlate.innerY + 2, gripLabel, PAL.bed, PAL.signal, PAL.focus, "center");

  // Square handle on BSM curve
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(Math.round(spotXPx) - 5, Math.round(spotYPx) - 5, 10, 10);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(Math.round(spotXPx) - 4.5, Math.round(spotYPx) - 4.5, 9, 9);
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(Math.round(spotXPx) - 1, Math.round(spotYPx) - 1, 3, 3);

  // Frame & axis labels
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(payoffRect.x + 0.5, payoffRect.y + 0.5, payoffRect.w - 1, payoffRect.h - 1);

  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const val = (maxV * (4 - i)) / 4;
    ctx.fillText(`$${val.toFixed(0)}`, payoffRect.x - 4, payoffRect.y + (i / 4) * payoffRect.h);
  }
  ctx.textBaseline = "top";
  const sTicks = narrow ? 3 : 5;
  for (let i = 0; i <= sTicks; i++) {
    const sp = minS + ((maxS - minS) * i) / sTicks;
    const x = payoffRect.x + (i / sTicks) * payoffRect.w;
    ctx.textAlign = i === 0 ? "left" : i === sTicks ? "right" : "center";
    ctx.fillText(sp.toFixed(0), x, payoffRect.y + payoffRect.h + 4);
  }

  // Hover crosshair reading Spot / BSM Price / Delta
  if (inRect(ptr, payoffRect)) {
    const hS = minS + ((ptr.x - payoffRect.x) / payoffRect.w) * (maxS - minS);
    const ev = bsmEval(hS, Q.strike, Q.vol, Q.rate, Q.maturity, Q.isPut);
    const intr = Q.isPut ? Math.max(0, Q.strike - hS) : Math.max(0, hS - Q.strike);
    drawCrosshairBox(ctx, payoffRect, ptr.x, vToY(ev.price), [
      `SPOT $${hS.toFixed(2)} · ${Q.isPut ? "PUT" : "CALL"} $${ev.price.toFixed(2)}`,
      `INTR $${intr.toFixed(2)} · TV $${Math.max(0, ev.price - intr).toFixed(2)}`,
      `Δ ${ev.delta.toFixed(3)} · Γ ${ev.gamma.toFixed(4)}`,
    ]);
  }
  ctx.restore();

  // --- TOP-RIGHT 40%: IV SMILE σ(K) + GREEKS MATRIX ---
  const rightPlate = drawPlate(
    ctx, topRightX, by, topRightW, topH,
    narrow ? "IV SMILE & GREEKS" : "IMPLIED VOL SMILE σ(K) & GREEKS MATRIX",
    `PARITY ${Q.parityErr.toExponential(1)}`,
    Q.parityErr < 1e-3 ? PAL.ok : PAL.warn
  );

  const gPad = narrow ? 5 : 7;
  const smileAreaH = Math.max(36, Math.floor((rightPlate.innerH - gPad * 2) * 0.5));
  const smileRect = {
    x: rightPlate.innerX + (narrow ? 28 : 34),
    y: rightPlate.innerY + gPad + 4,
    w: Math.max(20, rightPlate.innerW - (narrow ? 34 : 42)),
    h: Math.max(20, smileAreaH - 18),
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(rightPlate.innerX, rightPlate.innerY, rightPlate.innerW, rightPlate.innerH);
  ctx.clip();

  drawGrid(ctx, smileRect, 4, 3);
  const minK = Math.min(...Q.smile.map((p) => p.strike));
  const maxK = Math.max(...Q.smile.map((p) => p.strike));
  const minIv = Math.max(0, Math.min(...Q.smile.map((p) => p.iv)) * 0.85);
  const maxIv = Math.max(minIv + 0.05, Math.max(...Q.smile.map((p) => p.iv)) * 1.12);
  const kToX = (k) => smileRect.x + ((k - minK) / Math.max(1e-6, maxK - minK)) * smileRect.w;
  const ivToY = (iv) => smileRect.y + smileRect.h - ((iv - minIv) / Math.max(1e-6, maxIv - minIv)) * smileRect.h;

  // Smile fill & curve
  ctx.beginPath();
  for (let i = 0; i < Q.smile.length; i++) {
    const x = kToX(Q.smile[i].strike);
    const y = ivToY(Q.smile[i].iv);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.lineTo(smileRect.x + smileRect.w, smileRect.y + smileRect.h);
  ctx.lineTo(smileRect.x, smileRect.y + smileRect.h);
  ctx.closePath();
  ctx.fillStyle = hexAlpha(PAL.info, 0.14);
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i < Q.smile.length; i++) {
    const x = kToX(Q.smile[i].strike);
    const y = ivToY(Q.smile[i].iv);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = PAL.info;
  for (const pt of Q.smile) {
    ctx.fillRect(Math.round(kToX(pt.strike)) - 1, Math.round(ivToY(pt.iv)) - 1, 3, 3);
  }

  // Active strike marker on smile
  const skX = clamp(kToX(Q.strike), smileRect.x, smileRect.x + smileRect.w);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(px(skX), smileRect.y);
  ctx.lineTo(px(skX), smileRect.y + smileRect.h);
  ctx.stroke();

  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(smileRect.x + 0.5, smileRect.y + 0.5, smileRect.w - 1, smileRect.h - 1);

  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`${(maxIv * 100).toFixed(0)}%`, smileRect.x - 3, smileRect.y + 3);
  ctx.fillText(`${(minIv * 100).toFixed(0)}%`, smileRect.x - 3, smileRect.y + smileRect.h - 2);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(`K ${minK.toFixed(0)}`, smileRect.x, smileRect.y + smileRect.h + 2);
  ctx.textAlign = "right";
  ctx.fillText(`K ${maxK.toFixed(0)}`, smileRect.x + smileRect.w, smileRect.y + smileRect.h + 2);

  if (inRect(ptr, smileRect)) {
    const hK = minK + ((ptr.x - smileRect.x) / smileRect.w) * (maxK - minK);
    let nearest = Q.smile[0];
    for (const pt of Q.smile) {
      if (Math.abs(pt.strike - hK) < Math.abs(nearest.strike - hK)) nearest = pt;
    }
    drawCrosshairBox(ctx, smileRect, kToX(nearest.strike), ivToY(nearest.iv), [
      `STRIKE K=${nearest.strike.toFixed(1)}`,
      `IV σ(K) ${(nearest.iv * 100).toFixed(2)}%`,
    ]);
  }

  // Greeks 3x2 matrix below smile
  const matY = smileRect.y + smileRect.h + 16;
  const matH = Math.max(32, rightPlate.innerY + rightPlate.innerH - matY - gPad);
  const cells = [
    { sym: "Δ", lbl: "DELTA", val: Q.delta.toFixed(3), col: PAL.signal },
    { sym: "Γ", lbl: "GAMMA", val: Q.gamma.toFixed(4), col: PAL.info },
    { sym: "ν", lbl: "VEGA", val: Q.vega.toFixed(3), col: PAL.ok },
    { sym: "Θ", lbl: "THETA", val: Q.theta.toFixed(3), col: PAL.fault },
    { sym: "ρ", lbl: "RHO", val: Q.rho.toFixed(3), col: PAL.warn },
    { sym: "P", lbl: "PARITY", val: Q.parityErr.toExponential(1), col: Q.parityErr < 1e-3 ? PAL.ok : PAL.fault },
  ];
  const colsG = narrow ? 2 : 3;
  const rowsG = Math.ceil(cells.length / colsG);
  const cellGap = 4;
  const cw = Math.floor((rightPlate.innerW - gPad * 2 - cellGap * (colsG - 1)) / colsG);
  const ch = Math.max(16, Math.floor((matH - cellGap * (rowsG - 1)) / rowsG));

  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const col = i % colsG;
    const row = Math.floor(i / colsG);
    const cx = rightPlate.innerX + gPad + col * (cw + cellGap);
    const cy = matY + row * (ch + cellGap);

    ctx.fillStyle = PAL.face;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = PAL.rule;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
    ctx.fillStyle = c.col;
    ctx.fillRect(cx, cy, 2, ch);

    ctx.font = `600 ${narrow ? 7.4 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(fitText(ctx, narrow ? c.sym : `${c.sym} ${c.lbl}`, cw - 8), cx + 6, cy + 3);

    ctx.font = `600 ${narrow ? 8.4 : 9.6}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textBaseline = "bottom";
    ctx.fillText(fitText(ctx, c.val, cw - 8), cx + 6, cy + ch - 3);
  }
  ctx.restore();

  // --- BOTTOM-LEFT 52%: RETURN DISTRIBUTION HISTOGRAM WITH VAR95/99 & CVAR TAIL ---
  const varPlate = drawPlate(
    ctx, bx, botY, botLeftW, botH,
    narrow ? "VAR / CVAR DIST" : "RETURN DISTRIBUTION · VaR 95%/99% & CVaR TAIL",
    `VaR95 -${fmtPct(Q.var95)} · CVaR -${fmtPct(Q.cvar95)}`,
    PAL.fault
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(varPlate.innerX, varPlate.innerY, varPlate.innerW, varPlate.innerH);
  ctx.clip();

  const hRect = {
    x: varPlate.innerX + (narrow ? 24 : 30),
    y: varPlate.innerY + 18,
    w: Math.max(24, varPlate.innerW - (narrow ? 32 : 40)),
    h: Math.max(24, varPlate.innerH - 36),
  };
  drawGrid(ctx, hRect, 4, 3);

  const rMin = Math.min(-Q.var99 * 1.25, ...Q.returns);
  const rMax = Math.max(Q.var95 * 1.2, ...Q.returns);
  const rSpan = Math.max(1e-4, rMax - rMin);
  const binCount = narrow ? 14 : 20;
  const bins = new Array(binCount).fill(0);
  for (const r of Q.returns) {
    const idx = clamp(Math.floor(((r - rMin) / rSpan) * binCount), 0, binCount - 1);
    bins[idx]++;
  }
  const maxBin = Math.max(1, ...bins);
  const rToX = (r) => hRect.x + ((r - rMin) / rSpan) * hRect.w;

  // Tail shaded backdrop (< -var95)
  const x95 = clamp(rToX(-Q.var95), hRect.x, hRect.x + hRect.w);
  const x99 = clamp(rToX(-Q.var99), hRect.x, hRect.x + hRect.w);
  const xCvar = clamp(rToX(-Q.cvar95), hRect.x, hRect.x + hRect.w);
  ctx.fillStyle = hexAlpha(PAL.fault, 0.12);
  ctx.fillRect(hRect.x, hRect.y, Math.max(0, x95 - hRect.x), hRect.h);

  // Histogram bars
  const binW = hRect.w / binCount;
  for (let i = 0; i < binCount; i++) {
    const binMid = rMin + ((i + 0.5) / binCount) * rSpan;
    const bhBar = Math.round((bins[i] / maxBin) * (hRect.h - 4));
    if (bhBar <= 0) continue;
    const x = Math.round(hRect.x + i * binW) + 1;
    const bwBar = Math.max(2, Math.floor(binW) - 2);
    const y = hRect.y + hRect.h - bhBar;
    const isTail99 = binMid <= -Q.var99;
    const isTail95 = binMid <= -Q.var95;
    const col = isTail99 ? PAL.fault : isTail95 ? PAL.warn : PAL.info;
    ctx.fillStyle = hexAlpha(col, isTail95 ? 0.72 : 0.45);
    ctx.fillRect(x, y, bwBar, bhBar);
    ctx.fillStyle = col;
    ctx.fillRect(x, y, bwBar, 2);
  }

  // Zero-return reference line
  if (rMin < 0 && rMax > 0) {
    const x0 = px(rToX(0));
    ctx.strokeStyle = PAL.edge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, hRect.y);
    ctx.lineTo(x0, hRect.y + hRect.h);
    ctx.stroke();
  }

  // VaR95, VaR99, CVaR hairlines
  const varLines = [
    { x: x95, col: PAL.warn, lbl: `95%` },
    { x: xCvar, col: PAL.signal, lbl: `CVaR` },
    { x: x99, col: PAL.fault, lbl: `99%` },
  ];
  for (const vl of varLines) {
    ctx.strokeStyle = vl.col;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(px(vl.x), hRect.y);
    ctx.lineTo(px(vl.x), hRect.y + hRect.h);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Non-overlapping top legend strip inside varPlate
  let lx = varPlate.innerX + (narrow ? 6 : 10);
  const ly = varPlate.innerY + 2;
  const t1 = drawTag(ctx, lx, ly, `VaR95 -${fmtPct(Q.var95, 1)}`, PAL.warn, PAL.bed, PAL.rule);
  lx = t1.x + t1.w + 4;
  if (lx + 68 < varPlate.innerX + varPlate.innerW) {
    const t2 = drawTag(ctx, lx, ly, `VaR99 -${fmtPct(Q.var99, 1)}`, PAL.fault, PAL.bed, PAL.rule);
    lx = t2.x + t2.w + 4;
  }
  if (!narrow && lx + 72 < varPlate.innerX + varPlate.innerW) {
    drawTag(ctx, lx, ly, `CVaR -${fmtPct(Q.cvar95, 1)}`, PAL.signal, PAL.bed, PAL.rule);
  }

  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(hRect.x + 0.5, hRect.y + 0.5, hRect.w - 1, hRect.h - 1);

  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(fmtPct(rMin, 1), hRect.x, hRect.y + hRect.h + 4);
  ctx.textAlign = "center";
  ctx.fillText("0.0%", clamp(rToX(0), hRect.x + 28, hRect.x + hRect.w - 28), hRect.y + hRect.h + 4);
  ctx.textAlign = "right";
  ctx.fillText(`+${fmtPct(rMax, 1)}`, hRect.x + hRect.w, hRect.y + hRect.h + 4);

  if (inRect(ptr, hRect)) {
    const bi = clamp(Math.floor(((ptr.x - hRect.x) / hRect.w) * binCount), 0, binCount - 1);
    const bLo = rMin + (bi / binCount) * rSpan;
    const bHi = rMin + ((bi + 1) / binCount) * rSpan;
    drawCrosshairBox(ctx, hRect, ptr.x, ptr.y, [
      `BIN ${fmtPct(bLo, 2)} .. ${fmtPct(bHi, 2)}`,
      `COUNT ${bins[bi]} / ${Q.returns.length} SAMPLES`,
    ]);
  }
  ctx.restore();

  // --- BOTTOM-RIGHT 48%: PORTFOLIO EQUITY CURVE & DRAWDOWN SCOPE ---
  const eqPlate = drawPlate(
    ctx, botRightX, botY, botRightW, botH,
    narrow ? "EQUITY & DD" : "PORTFOLIO EQUITY CURVE & DRAWDOWN SCOPE",
    `SHARPE ${Q.sharpe.toFixed(2)} · DD -${fmtPct(Q.maxDd, 1)}`,
    PAL.ok
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(eqPlate.innerX, eqPlate.innerY, eqPlate.innerW, eqPlate.innerH);
  ctx.clip();

  const ePadL = narrow ? 28 : 34;
  const ePadR = 8;
  const kpiH = 16;
  const plotTotH = Math.max(30, eqPlate.innerH - kpiH - 18);
  const eqH = Math.floor(plotTotH * 0.62);
  const ddH = Math.max(14, plotTotH - eqH - 6);

  const eqRect = { x: eqPlate.innerX + ePadL, y: eqPlate.innerY + kpiH + 4, w: Math.max(20, eqPlate.innerW - ePadL - ePadR), h: eqH };
  const ddRect = { x: eqRect.x, y: eqRect.y + eqH + 6, w: eqRect.w, h: ddH };

  // Inline KPI badges at top
  let kx = eqPlate.innerX + 6;
  const kt1 = drawTag(ctx, kx, eqPlate.innerY + 2, `SHARPE ${Q.sharpe.toFixed(2)}`, PAL.ok, PAL.bed, PAL.rule);
  kx = kt1.x + kt1.w + 4;
  if (kx + 66 < eqPlate.innerX + eqPlate.innerW) {
    const kt2 = drawTag(ctx, kx, eqPlate.innerY + 2, `SORT ${Q.sortino.toFixed(2)}`, PAL.info, PAL.bed, PAL.rule);
    kx = kt2.x + kt2.w + 4;
  }
  if (!narrow && kx + 66 < eqPlate.innerX + eqPlate.innerW) {
    drawTag(ctx, kx, eqPlate.innerY + 2, `MAXDD -${fmtPct(Q.maxDd, 1)}`, PAL.fault, PAL.bed, PAL.rule);
  }

  // Compute high-watermark and drawdown series
  const nEq = Q.equity.length;
  const hwm = [];
  const dd = [];
  let peak = Q.equity[0] || 100;
  let maxDdObs = 0.01;
  for (let i = 0; i < nEq; i++) {
    const v = Q.equity[i];
    if (v > peak) peak = v;
    hwm.push(peak);
    const d = peak > 0 ? (v - peak) / peak : 0;
    dd.push(d);
    if (-d > maxDdObs) maxDdObs = -d;
  }
  const minEq = Math.min(...Q.equity);
  const maxEq = Math.max(...Q.equity);
  const eqSpan = Math.max(1e-3, maxEq - minEq);
  const iToX = (i) => eqRect.x + (i / Math.max(1, nEq - 1)) * eqRect.w;
  const eqToY = (v) => eqRect.y + eqRect.h - ((v - minEq) / eqSpan) * (eqRect.h - 4) - 2;
  const ddToY = (d) => ddRect.y + (clamp(-d, 0, maxDdObs * 1.15) / (maxDdObs * 1.15)) * (ddRect.h - 2);

  drawGrid(ctx, eqRect, 4, 2);
  // Equity area + curve
  ctx.beginPath();
  for (let i = 0; i < nEq; i++) {
    const x = iToX(i);
    const y = eqToY(Q.equity[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.lineTo(eqRect.x + eqRect.w, eqRect.y + eqRect.h);
  ctx.lineTo(eqRect.x, eqRect.y + eqRect.h);
  ctx.closePath();
  ctx.fillStyle = hexAlpha(PAL.ok, 0.14);
  ctx.fill();

  // High-watermark dashed guide
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  for (let i = 0; i < nEq; i++) {
    const x = iToX(i);
    const y = eqToY(hwm[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = PAL.ok;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < nEq; i++) {
    const x = iToX(i);
    const y = eqToY(Q.equity[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(eqRect.x + 0.5, eqRect.y + 0.5, eqRect.w - 1, eqRect.h - 1);

  // Drawdown underwater plot
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(ddRect.x, ddRect.y, ddRect.w, ddRect.h);
  ctx.beginPath();
  ctx.moveTo(ddRect.x, ddRect.y);
  for (let i = 0; i < nEq; i++) {
    ctx.lineTo(iToX(i), ddToY(dd[i]));
  }
  ctx.lineTo(ddRect.x + ddRect.w, ddRect.y);
  ctx.closePath();
  ctx.fillStyle = hexAlpha(PAL.fault, 0.25);
  ctx.fill();

  ctx.strokeStyle = PAL.fault;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < nEq; i++) {
    const x = iToX(i);
    const y = ddToY(dd[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(ddRect.x + 0.5, ddRect.y + 0.5, ddRect.w - 1, ddRect.h - 1);

  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(maxEq.toFixed(0), eqRect.x - 3, eqRect.y + 4);
  ctx.fillText(minEq.toFixed(0), eqRect.x - 3, eqRect.y + eqRect.h - 4);
  ctx.fillStyle = PAL.fault;
  ctx.fillText(`-${(maxDdObs * 100).toFixed(1)}%`, ddRect.x - 3, ddRect.y + ddRect.h - 4);

  const combined = { x: eqRect.x, y: eqRect.y, w: eqRect.w, h: eqRect.h + ddRect.h + 6 };
  if (inRect(ptr, combined)) {
    const idx = clamp(Math.round(((ptr.x - eqRect.x) / eqRect.w) * (nEq - 1)), 0, nEq - 1);
    drawCrosshairBox(ctx, combined, iToX(idx), eqToY(Q.equity[idx]), [
      `STEP ${idx + 1}/${nEq} · EQ ${Q.equity[idx].toFixed(2)}`,
      `DRAWDOWN ${(dd[idx] * 100).toFixed(2)}%`,
    ]);
  }
  ctx.restore();

  return { payoffRect, spotXPx, smileRect };
}

// ============================================================================
// MODE 3: FIX 4.4 TAG-VALUE WIRE GRID, SEQUENCE FSM & PARSER LATENCY SCOPE
// ============================================================================
function parseFixPipe(str) {
  return String(str || "")
    .split(/[|\x01]/)
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf("=");
      const tag = eq >= 0 ? Number(pair.slice(0, eq)) : 0;
      const val = eq >= 0 ? pair.slice(eq + 1) : pair;
      const spec = FIX_TAG_SPEC[tag];
      return {
        tag,
        val,
        raw: pair,
        label: spec ? spec[0] : `Tag${tag}`,
        desc: spec ? spec[1] : `FIX 4.4 custom/application field ${tag}`,
      };
    });
}

function normalizeFixState(state = {}) {
  const s = state && (state.fix_wire || state.fix) && typeof (state.fix_wire || state.fix) === "object"
    ? { ...(state.fix_wire || state.fix), ...state }
    : (state || {});

  const defaultPipe = "8=FIX.4.4|9=138|35=D|34=104|49=[REDACTED]|56=[REDACTED]|52=20261226-17:30:00|11=CL-0104|1=[REDACTED]|55=AAPL|54=1|38=250|40=2|44=189.50|59=0|10=084|";
  const pipeStr = s.pipeStr || s.fix_pipe_redacted || s.raw || defaultPipe;
  let tokens = [];
  if (Array.isArray(s.tokens) && s.tokens.length) {
    tokens = s.tokens.map((t) => {
      const tag = Number(t.tag ?? 0);
      const val = String(t.val ?? t.value ?? "");
      const spec = FIX_TAG_SPEC[tag];
      return {
        tag,
        val,
        raw: t.raw || `${tag}=${val}`,
        label: t.label || (spec ? spec[0] : `Tag${tag}`),
        desc: t.desc || (spec ? spec[1] : `FIX 4.4 field ${tag}`),
      };
    });
  } else {
    tokens = parseFixPipe(pipeStr);
  }

  const msgKind = clamp(Number(s.msgKind ?? 1) | 0, 0, 3);
  const seqIn = Number(s.seqIn ?? 104);
  const seqRcv = Number(s.seqRcv ?? seqIn);
  const seqOut = Number(s.seqOut ?? 88);
  const gapActive = s.gapActive !== undefined ? Boolean(s.gapActive) : (seqRcv > seqIn);
  const gapBegin = Number(s.gapBegin ?? seqIn);
  const gapEnd = Number(s.gapEnd ?? (gapActive ? seqRcv - 1 : 0));
  const badCs = Boolean(s.badCs);
  const csCalc = Number(s.csCalc ?? 84);
  const csWire = Number(s.csWire ?? (badCs ? (csCalc + 17) % 256 : csCalc));
  const valid = s.valid !== undefined ? Boolean(s.valid) : (!badCs && csCalc === csWire);
  const bodyLen = Number(s.bodyLen ?? 138);
  const redactCount = Number(
    s.redactCount ?? tokens.filter((t) => FIX_SENSITIVE_TAGS.has(t.tag) || /REDACT|\*\*\*/i.test(t.val)).length
  );
  const resendStr = s.resendStr || s.fix_resend_request || (
    gapActive ? `8=FIX.4.4|9=62|35=2|34=${seqOut + 1}|49=[REDACTED]|56=[REDACTED]|7=${gapBegin}|16=${gapEnd}|10=142|` : ""
  );
  const latencyHistory = Array.isArray(s.latencyHistory || s.fixLatencyHistory || s.latencies) &&
    (s.latencyHistory || s.fixLatencyHistory || s.latencies).length >= 4
    ? (s.latencyHistory || s.fixLatencyHistory || s.latencies).map(Number)
    : DEFAULT_LATENCY;

  let selectedIdx = s.selectedTagIdx ?? s.selectedIdx ?? s.activeTagIdx;
  if (selectedIdx === undefined && s.selectedTag !== undefined) {
    const found = tokens.findIndex((t) => t.tag === Number(s.selectedTag));
    selectedIdx = found >= 0 ? found : 2;
  }
  if (selectedIdx === undefined) selectedIdx = Math.min(2, Math.max(0, tokens.length - 1));
  selectedIdx = clamp(Number(selectedIdx) | 0, -1, tokens.length - 1);

  return {
    msgKind, tokens, pipeStr, seqIn, seqRcv, seqOut, gapActive, gapBegin, gapEnd,
    badCs, csCalc, csWire, valid, bodyLen, redactCount, resendStr, latencyHistory, selectedIdx,
  };
}

function fixTagCategory(t, csValid) {
  if (t.tag === 10) return { kind: "TRAILER", color: csValid ? PAL.ok : PAL.fault };
  if (FIX_SENSITIVE_TAGS.has(t.tag) || /REDACT|\*\*\*/i.test(t.val)) {
    return { kind: "SENSITIVE", color: PAL.warn };
  }
  if (FIX_HEADER_TAGS.has(t.tag)) return { kind: "HEADER", color: PAL.info };
  return { kind: "BODY", color: PAL.secondary };
}

function toHexBytes(str, maxBytes = 14) {
  const out = [];
  for (let i = 0; i < Math.min(str.length, maxBytes); i++) {
    out.push(str.charCodeAt(i).toString(16).toUpperCase().padStart(2, "0"));
  }
  out.push("01");
  return out.join(" ") + (str.length > maxBytes ? " …" : "");
}

export function drawFixWireStage(ctx, w, h, state = {}) {
  const F = normalizeFixState(state);
  const ptr = getPointer(state);
  const narrow = w < 540;
  const tagHits = [];

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, w, h);

  const csOk = F.valid && !F.badCs;
  const hh = drawHeaderBar(ctx, w, "04 FIX 4.4 WIRE · TAG-VALUE PROTOCOL & GAP-FILL", "04 FIX 4.4", [
    { text: FIX_MSG_NAMES[F.msgKind] || "35=D", color: PAL.info },
    { text: `SEQ ${F.seqRcv}`, color: F.gapActive ? PAL.signal : PAL.secondary },
    { text: `REDACT ${F.redactCount}`, color: F.redactCount > 0 ? PAL.warn : PAL.muted },
    {
      text: csOk ? `CS ${String(F.csWire).padStart(3, "0")} OK` : `CS FAULT`,
      color: csOk ? PAL.ok : PAL.fault,
      border: csOk ? PAL.rule : PAL.fault,
    },
  ]);

  const pad = narrow ? 6 : 8;
  const gap = narrow ? 6 : 8;
  const bx = pad;
  const by = hh + pad;
  const bw = Math.max(40, w - pad * 2);
  const bh = Math.max(40, h - hh - pad * 2);

  const topH = Math.floor((bh - gap) * 0.56);
  const botY = by + topH + gap;
  const botH = bh - topH - gap;

  const leftW = Math.floor((bw - gap) * (narrow ? 0.52 : 0.54));
  const rightX = bx + leftW + gap;
  const rightW = bw - leftW - gap;

  // --- TOP 56%: INTERACTIVE FIX 4.4 TAG-VALUE WIRE GRID ---
  const wirePlate = drawPlate(
    ctx, bx, by, bw, topH,
    narrow ? "FIX 4.4 WIRE GRID" : "INTERACTIVE FIX 4.4 TAG-VALUE WIRE GRID",
    `${F.tokens.length} TAGS · SOH 0x01`,
    PAL.info
  );

  const wPad = narrow ? 5 : 8;
  const rawH = narrow ? 46 : 52;
  const rawRect = {
    x: wirePlate.innerX + wPad,
    y: wirePlate.innerY + wirePlate.innerH - rawH - wPad,
    w: Math.max(40, wirePlate.innerW - wPad * 2),
    h: rawH,
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(wirePlate.innerX, wirePlate.innerY, wirePlate.innerW, wirePlate.innerH);
  ctx.clip();

  // Flowing tag grid above rawRect
  const gridX = wirePlate.innerX + wPad;
  const gridY = wirePlate.innerY + wPad;
  const gridW = wirePlate.innerW - wPad * 2;
  const gridBottom = rawRect.y - 6;
  const tagH = narrow ? 28 : 32;
  const gapX = narrow ? 4 : 6;
  const gapY = narrow ? 4 : 6;

  let cx = gridX;
  let cy = gridY;
  let hoveredIdx = -1;

  for (let i = 0; i < F.tokens.length; i++) {
    const t = F.tokens[i];
    const cat = fixTagCategory(t, csOk);
    const valDisp = narrow && t.val.length > 10 ? t.val.slice(0, 9) + "…" : t.val;
    const topStr = `${t.tag} · ${t.label}`;
    const botStr = `${t.tag}=${valDisp}`;

    ctx.font = `600 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    const wBot = Math.ceil(ctx.measureText(botStr).width);
    ctx.font = `500 ${narrow ? 7.2 : 7.8}px ${FONT_MONO}`;
    const wTop = Math.ceil(ctx.measureText(topStr).width);
    const tw = Math.min(gridW, Math.max(narrow ? 56 : 72, Math.max(wBot, wTop) + 14));

    if (cx + tw > gridX + gridW && cx > gridX) {
      cx = gridX;
      cy += tagH + gapY;
    }
    if (cy + tagH > gridBottom) break;

    const hit = { tag: t.tag, val: t.val, idx: i, x: cx, y: cy, w: tw, h: tagH };
    tagHits.push(hit);

    const isHover = inRect(ptr, hit);
    if (isHover) hoveredIdx = i;
    const isSel = i === F.selectedIdx;

    ctx.fillStyle = isSel ? hexAlpha(PAL.signal, 0.16) : isHover ? PAL.raised : PAL.face;
    ctx.fillRect(cx, cy, tw, tagH);
    ctx.strokeStyle = isSel ? PAL.signal : isHover ? PAL.focus : t.tag === 10 && !csOk ? PAL.fault : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, tw - 1, tagH - 1);

    // Left 3px category rail
    ctx.fillStyle = isSel ? PAL.signal : cat.color;
    ctx.fillRect(cx, cy, 3, tagH);

    // Top micro label
    ctx.font = `500 ${narrow ? 7.2 : 7.8}px ${FONT_MONO}`;
    ctx.fillStyle = isSel ? PAL.focus : cat.color;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(fitText(ctx, topStr, tw - 10), cx + 6, cy + 3);

    // Bottom tag=val
    ctx.font = `600 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textBaseline = "bottom";
    ctx.fillText(fitText(ctx, botStr, tw - 10), cx + 6, cy + tagH - 3);

    cx += tw + gapX;
  }

  // Active Tag Spec & Raw Wire Bytes strip (rawRect)
  const inspectIdx = hoveredIdx >= 0 ? hoveredIdx : (F.selectedIdx >= 0 ? F.selectedIdx : 0);
  const activeTok = F.tokens[inspectIdx] || F.tokens[0];
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(rawRect.x, rawRect.y, rawRect.w, rawRect.h);
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(rawRect.x + 0.5, rawRect.y + 0.5, rawRect.w - 1, rawRect.h - 1);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(rawRect.x, rawRect.y, 3, rawRect.h);

  if (activeTok) {
    const cat = fixTagCategory(activeTok, csOk);
    const l1Y = rawRect.y + 12;
    const l2Y = rawRect.y + 28;
    const l3Y = rawRect.y + 41;

    ctx.font = `600 ${narrow ? 8.3 : 9.2}px ${FONT_MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const headTxt = `TAG ${activeTok.tag} (${activeTok.label}) = ${activeTok.val}`;
    ctx.fillStyle = PAL.signal;
    ctx.fillText(fitText(ctx, headTxt, rawRect.w - (narrow ? 68 : 96)), rawRect.x + 8, l1Y);

    ctx.font = `600 7.8px ${FONT_MONO}`;
    ctx.fillStyle = cat.color;
    ctx.textAlign = "right";
    ctx.fillText(cat.kind, rawRect.x + rawRect.w - 7, l1Y);

    ctx.font = `500 ${narrow ? 7.8 : 8.5}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = "left";
    ctx.fillText(fitText(ctx, activeTok.desc, rawRect.w - 16), rawRect.x + 8, l2Y);

    ctx.font = `500 ${narrow ? 7.5 : 8.2}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    const hexLine = `WIRE [${activeTok.raw}␁]  HEX: ${toHexBytes(activeTok.raw, narrow ? 8 : 16)}`;
    ctx.fillText(fitText(ctx, hexLine, rawRect.w - 16), rawRect.x + 8, l3Y);
  }
  ctx.restore();

  // --- BOTTOM-LEFT 54%: SEQUENCE STATE MACHINE & GAP-FILL RESEND (35=2) ---
  const fsmPlate = drawPlate(
    ctx, bx, botY, leftW, botH,
    narrow ? "SEQ FSM (35=2)" : "SEQUENCE STATE MACHINE & GAP-FILL RESEND (35=2)",
    F.gapActive ? `GAP ${F.gapBegin}..${F.gapEnd}` : "IN-SYNC",
    F.gapActive ? PAL.signal : PAL.ok
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(fsmPlate.innerX, fsmPlate.innerY, fsmPlate.innerW, fsmPlate.innerH);
  ctx.clip();

  const fPad = narrow ? 5 : 8;
  const nodeAreaH = Math.max(40, Math.floor((fsmPlate.innerH - fPad * 2) * 0.48));
  const nodeGap = narrow ? 12 : 20;
  const nodeW = Math.max(44, Math.floor((fsmPlate.innerW - fPad * 2 - nodeGap * 2) / 3));
  const nodeH = Math.min(48, Math.max(32, nodeAreaH - 6));
  const nodeY = fsmPlate.innerY + fPad + Math.floor((nodeAreaH - nodeH) * 0.5);

  const nodes = [
    { lbl: "SEQ IN", sub: "EXPECTED", val: String(F.seqIn), col: PAL.info },
    { lbl: "SEQ RCV", sub: F.gapActive ? "GAP!" : "MATCH", val: String(F.seqRcv), col: F.gapActive ? PAL.signal : PAL.ok },
    { lbl: "SEQ OUT", sub: "SESSION", val: String(F.seqOut), col: PAL.secondary },
  ];

  for (let i = 0; i < 3; i++) {
    const nd = nodes[i];
    const nx = fsmPlate.innerX + fPad + i * (nodeW + nodeGap);

    ctx.fillStyle = PAL.face;
    ctx.fillRect(nx, nodeY, nodeW, nodeH);
    ctx.strokeStyle = i === 1 && F.gapActive ? PAL.signal : PAL.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(nx + 0.5, nodeY + 0.5, nodeW - 1, nodeH - 1);
    ctx.fillStyle = nd.col;
    ctx.fillRect(nx, nodeY, nodeW, 2);

    ctx.font = `600 ${narrow ? 7.4 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(nd.lbl, nx + 5, nodeY + 5);

    if (!narrow && nodeW >= 82) {
      ctx.fillStyle = nd.col;
      ctx.textAlign = "right";
      ctx.fillText(nd.sub, nx + nodeW - 5, nodeY + 5);
    }

    ctx.font = `700 ${narrow ? 10.5 : 12.5}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`#${nd.val}`, nx + 5, nodeY + nodeH - 4);

    // Connector arrow to next node
    if (i < 2) {
      const ax0 = nx + nodeW + 1;
      const ax1 = nx + nodeW + nodeGap - 2;
      const ay = px(nodeY + nodeH * 0.5);
      const aCol = F.gapActive && i === 0 ? PAL.signal : PAL.edge;
      ctx.strokeStyle = aCol;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ax0, ay);
      ctx.lineTo(ax1, ay);
      ctx.stroke();
      ctx.fillStyle = aCol;
      ctx.beginPath();
      ctx.moveTo(ax1, ay);
      ctx.lineTo(ax1 - 5, ay - 3);
      ctx.lineTo(ax1 - 5, ay + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Bottom ResendRequest (35=2) wire block
  const resY = fsmPlate.innerY + fPad + nodeAreaH + 4;
  const resH = Math.max(30, fsmPlate.innerY + fsmPlate.innerH - resY - fPad);
  const resW = fsmPlate.innerW - fPad * 2;
  ctx.fillStyle = F.gapActive ? hexAlpha(PAL.signal, 0.1) : PAL.bed;
  ctx.fillRect(fsmPlate.innerX + fPad, resY, resW, resH);
  ctx.strokeStyle = F.gapActive ? PAL.signal : PAL.rule;
  ctx.strokeRect(fsmPlate.innerX + fPad + 0.5, resY + 0.5, resW - 1, resH - 1);
  ctx.fillStyle = F.gapActive ? PAL.signal : PAL.ok;
  ctx.fillRect(fsmPlate.innerX + fPad, resY, 3, resH);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  if (F.gapActive) {
    ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.signal;
    ctx.fillText(
      fitText(ctx, `RESEND REQUEST (35=2) · 7=${F.gapBegin} .. 16=${F.gapEnd}`, resW - 14),
      fsmPlate.innerX + fPad + 8,
      resY + 6
    );
    ctx.font = `500 ${narrow ? 7.6 : 8.3}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(
      fitText(ctx, F.resendStr, resW - 14),
      fsmPlate.innerX + fPad + 8,
      resY + 21
    );
  } else {
    ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ok;
    ctx.fillText(
      fitText(ctx, `SESSION IN-SYNC · NEXT EXPECTED #${F.seqIn + 1}`, resW - 14),
      fsmPlate.innerX + fPad + 8,
      resY + 6
    );
    ctx.font = `500 ${narrow ? 7.6 : 8.3}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.fillText(
      fitText(ctx, "35=2 ResendRequest idle · Trigger gap to emit recovery frame", resW - 14),
      fsmPlate.innerX + fPad + 8,
      resY + 21
    );
  }
  ctx.restore();

  // --- BOTTOM-RIGHT 46%: ZERO-ALLOC PARSER LATENCY SPARKLINE + CHECKSUM PLATE ---
  const sortedLat = [...F.latencyHistory].sort((a, b) => a - b);
  const p50 = sortedLat[Math.floor(sortedLat.length * 0.5)] || 1.1;
  const p99 = sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.99))] || 1.25;
  const latPlate = drawPlate(
    ctx, rightX, botY, rightW, botH,
    narrow ? "PARSER & CS" : "ZERO-ALLOC FIX PARSER LATENCY (µs)",
    `p50 ${p50.toFixed(2)}µs · p99 ${p99.toFixed(2)}µs`,
    PAL.info
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(latPlate.innerX, latPlate.innerY, latPlate.innerW, latPlate.innerH);
  ctx.clip();

  const pPad = narrow ? 5 : 8;
  const sparkH = Math.max(30, Math.floor((latPlate.innerH - pPad * 2) * 0.5));
  const sRect = {
    x: latPlate.innerX + pPad + 24,
    y: latPlate.innerY + pPad,
    w: Math.max(20, latPlate.innerW - pPad * 2 - 26),
    h: sparkH,
  };
  drawGrid(ctx, sRect, 4, 2);

  const minL = Math.max(0, Math.min(...F.latencyHistory) * 0.85);
  const maxL = Math.max(minL + 0.4, Math.max(...F.latencyHistory) * 1.15);
  const nL = F.latencyHistory.length;
  const lToX = (i) => sRect.x + (i / Math.max(1, nL - 1)) * sRect.w;
  const lToY = (v) => sRect.y + sRect.h - ((v - minL) / Math.max(1e-6, maxL - minL)) * (sRect.h - 4) - 2;

  // p50 dashed guide
  const yP50 = px(lToY(p50));
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(sRect.x, yP50);
  ctx.lineTo(sRect.x + sRect.w, yP50);
  ctx.stroke();
  ctx.setLineDash([]);

  // Sparkline area + stroke
  ctx.beginPath();
  for (let i = 0; i < nL; i++) {
    const x = lToX(i);
    const y = lToY(F.latencyHistory[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.lineTo(sRect.x + sRect.w, sRect.y + sRect.h);
  ctx.lineTo(sRect.x, sRect.y + sRect.h);
  ctx.closePath();
  ctx.fillStyle = hexAlpha(PAL.info, 0.16);
  ctx.fill();

  ctx.strokeStyle = PAL.info;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < nL; i++) {
    const x = lToX(i);
    const y = lToY(F.latencyHistory[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Live endpoint square dot
  const lastX = lToX(nL - 1);
  const lastY = lToY(F.latencyHistory[nL - 1]);
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(Math.round(lastX) - 2, Math.round(lastY) - 2, 5, 5);

  ctx.strokeStyle = PAL.rule;
  ctx.strokeRect(sRect.x + 0.5, sRect.y + 0.5, sRect.w - 1, sRect.h - 1);

  ctx.font = `500 7.4px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(maxL.toFixed(1), sRect.x - 3, sRect.y + 4);
  ctx.fillText(minL.toFixed(1), sRect.x - 3, sRect.y + sRect.h - 4);

  if (inRect(ptr, sRect)) {
    const idx = clamp(Math.round(((ptr.x - sRect.x) / sRect.w) * (nL - 1)), 0, nL - 1);
    drawCrosshairBox(ctx, sRect, lToX(idx), lToY(F.latencyHistory[idx]), [
      `SAMPLE -${nL - 1 - idx} · ${F.latencyHistory[idx].toFixed(2)} µs`,
      `ZERO-ALLOC · p50 ${p50.toFixed(2)} µs`,
    ]);
  }

  // 2x2 Verification KPI Plate below sparkline
  const kpiY = sRect.y + sRect.h + 6;
  const kpiH = Math.max(28, latPlate.innerY + latPlate.innerH - kpiY - pPad);
  const kpiGap = 4;
  const kw = Math.floor((latPlate.innerW - pPad * 2 - kpiGap) * 0.5);
  const kh = Math.max(14, Math.floor((kpiH - kpiGap) * 0.5));
  const kpis = [
    { k: "BODY LEN", v: `${F.bodyLen} B`, col: PAL.secondary },
    { k: "CALC CS", v: String(F.csCalc).padStart(3, "0"), col: PAL.info },
    { k: "WIRE CS", v: `${String(F.csWire).padStart(3, "0")} ${csOk ? "OK" : "ERR"}`, col: csOk ? PAL.ok : PAL.fault },
    { k: "REDACTED", v: `${F.redactCount} PII`, col: F.redactCount > 0 ? PAL.warn : PAL.muted },
  ];
  for (let i = 0; i < 4; i++) {
    const item = kpis[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const kx = latPlate.innerX + pPad + col * (kw + kpiGap);
    const ky = kpiY + row * (kh + kpiGap);
    ctx.fillStyle = PAL.face;
    ctx.fillRect(kx, ky, kw, kh);
    ctx.strokeStyle = i === 2 && !csOk ? PAL.fault : PAL.rule;
    ctx.strokeRect(kx + 0.5, ky + 0.5, kw - 1, kh - 1);
    ctx.fillStyle = item.col;
    ctx.fillRect(kx, ky, 2, kh);

    if (kh >= 24) {
      ctx.font = `600 7.2px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(item.k, kx + 5, ky + 2);
      ctx.font = `600 ${narrow ? 8.3 : 9.4}px ${FONT_MONO}`;
      ctx.fillStyle = i === 2 ? item.col : PAL.ink;
      ctx.textBaseline = "bottom";
      ctx.fillText(fitText(ctx, item.v, kw - 8), kx + 5, ky + kh - 2);
    } else {
      ctx.font = `600 7.8px ${FONT_MONO}`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.fillText(item.k.slice(0, 4), kx + 5, ky + kh * 0.5);
      ctx.fillStyle = i === 2 ? item.col : PAL.ink;
      ctx.textAlign = "right";
      ctx.fillText(fitText(ctx, item.v, kw - 34), kx + kw - 4, ky + kh * 0.5);
    }
  }
  ctx.restore();

  return { tagHits, rawRect };
}
