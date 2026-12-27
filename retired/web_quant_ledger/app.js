// SPDX-License-Identifier: MIT
// QUANT LEDGER · Double-Entry Hash Chain, FIFO L2 Book, BSM Risk & FIX 4.4 (Zero-Import Blood WASM #68)

import {
  PAL,
  drawLedgerStage,
  drawOrderbookStage,
  drawQuantRiskStage,
  drawFixWireStage,
} from "../components/finance/quant_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["ledger_double", "orderbook_lob", "quant_risk", "fix_wire"];

const ACCT_NAMES = [
  "1000 Cash USD",
  "1010 Cash EUR",
  "1200 Clearing USD",
  "2000 Payable USD",
  "3000 Equity USD",
  "4000 Fee Rev USD",
];
const ACCT_SHORT = ["1000 USD", "1010 EUR", "1200 CLR", "2000 PAY", "3000 EQT", "4000 REV"];
const ACCT_TYPES = ["ASSET", "ASSET", "ASSET", "LIAB", "EQTY", "REV"];
const ORDER_TYPES = ["LMT GTC", "MARKET", "IOC", "POSTONLY"];
const QUANT_REGIMES = ["BALANCED", "MOMENTUM", "FAT-TAIL"];
const FIX_NAMES = ["Logon (35=A)", "NewOrderSingle (35=D)", "ExecutionReport (35=8)", "MarketDataSnapshot (35=W)"];

const FIX_TAG_LABELS = {
  1: "Account", 6: "AvgPx", 7: "BeginSeq", 8: "BeginStr", 9: "BodyLen", 10: "CheckSum",
  11: "ClOrdID", 14: "CumQty", 16: "EndSeq", 17: "ExecID", 34: "SeqNum", 35: "MsgType",
  37: "OrderID", 38: "OrderQty", 39: "OrdStat", 40: "OrdType", 44: "Price", 49: "Sender",
  52: "SendTime", 54: "Side", 55: "Symbol", 56: "Target", 59: "TIF", 98: "Encrypt",
  108: "HrtBtInt", 150: "ExecType", 151: "LeavesQty", 262: "MDReqID", 268: "NoMDEnt",
  269: "MDType", 270: "MDPx", 271: "MDSize", 448: "PartyID", 553: "User", 554: "Pass",
};

const OFF = {
  L_ACCTS: 1024, L_ENTRIES: 1280, L_SNAP: 16384,
  B_ORDERS: 3072, B_TRADES: 5120, B_L2_BIDS: 5888, B_L2_ASKS: 6016, B_SNAP: 17408,
  Q_PAYOFF: 6144, Q_SMILE: 6656, Q_RETURNS: 6912, Q_SORTED: 7168, Q_EQUITY: 7424, Q_SNAP: 18432,
  F_RAW: 8192, F_PIPE: 8704, F_RESEND: 9216, F_SNAP: 19456,
};

const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5, MCP_CMDS: 6, MCP_CODE: 7,
  L_ENTRY_CNT: 16, L_DR_ACCT: 17, L_CR_ACCT: 18, L_AMOUNT: 19, L_FX_BPS: 20, L_TAMPER: 21,
  L_CHAIN_OK: 22, L_TAMPER_SEQ: 23, L_USD_DR: 24, L_USD_CR: 25, L_EUR_DR: 26, L_EUR_CR: 27,
  L_BALANCED: 28, L_REJECTS: 29, L_LAST_ERR: 30, L_FX_RESID: 31, L_SNAP_LEN: 32, L_SNAP_HASH: 33,
  B_SIDE: 40, B_TYPE: 41, B_PRICE: 42, B_QTY: 43, B_ACTIVE_CNT: 46, B_TRADE_CNT: 47,
  B_BID_LVLS: 48, B_ASK_LVLS: 49, B_BEST_BID: 50, B_BEST_ASK: 51, B_SPREAD: 52,
  B_VWAP: 53, B_IMBAL: 54, B_UNCROSSED: 55, B_SUB_QTY: 56, B_REST_QTY: 57, B_FILL_QTY: 58,
  B_CANC_QTY: 59, B_CONSERV_OK: 60, B_LAST_ERR: 61, B_SNAP_LEN: 62,
  Q_KIND: 64, Q_REGIME: 65, Q_SPOT: 66, Q_STRIKE: 67, Q_VOL: 68, Q_RATE: 69, Q_MATURITY: 70,
  Q_CALL: 71, Q_PUT: 72, Q_DELTA: 73, Q_GAMMA: 74, Q_VEGA: 75, Q_THETA: 76, Q_RHO: 77,
  Q_PARITY_ERR: 78, Q_VAR95: 79, Q_CVAR95: 80, Q_VAR99: 81, Q_CVAR99: 82, Q_SHARPE: 83,
  Q_SORTINO: 84, Q_MAXDD: 85, Q_SNAP_LEN: 86,
  F_MSG_KIND: 96, F_SEQ_IN: 97, F_SEQ_RCV: 98, F_SEQ_OUT: 99, F_GAP_ACTIVE: 100,
  F_GAP_BEGIN: 101, F_GAP_END: 102, F_BAD_CS: 103, F_CS_CALC: 104, F_CS_WIRE: 105,
  F_VALID: 106, F_BODY_LEN: 107, F_REDACT_CNT: 108, F_RAW_LEN: 109, F_PIPE_LEN: 110,
  F_RESEND_LEN: 111, F_ERR_KIND: 112, F_SNAP_LEN: 113,
};

const PARAM_IDS = {
  ledger_dr: 0, ledger_cr: 1, ledger_amount: 2, ledger_fx_bps: 3, ledger_tamper: 4,
  lob_side: 10, lob_type: 11, lob_price: 12, lob_qty: 13,
  quant_kind: 20, quant_regime: 21, quant_spot: 22, quant_strike: 23,
  quant_vol: 24, quant_rate: 25, quant_maturity: 26,
  fix_msg_kind: 30, fix_bad_cs: 31,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Quant Ledger snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (ledger_double|orderbook_lob|quant_risk|fix_wire or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "set_param", description: "Set studio parameter by name or numeric id.", inputSchema: { type: "object", properties: { id: { type: "string" }, value: { type: "number" } }, required: ["id", "value"] } },
  { name: "ledger_action", description: "Run ledger action (1=post_usd, 2=post_fx, 3=toggle_tamper, 4=unbal_reject, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "lob_action", description: "Run L2 orderbook action (1=submit, 2=mkt_buy, 3=mkt_sell, 4=postonly_cross, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "quant_action", description: "Run quant risk action (1=toggle_call_put, 2=set_regime(0..2), 3=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "fix_action", description: "Run FIX 4.4 action (1=build_msg(0..3), 2=sim_gap, 3=toggle_bad_cs, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "step", description: "Advance terminal clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset terminal to seed defaults.", inputSchema: { type: "object", properties: {} } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Balanced USD Post" },
    { value: "1", label: "FX USD→EUR Sweep" },
    { value: "2", label: "Unbalanced Guard" },
    { value: "3", label: "SHA-256 Tamper Fault" },
  ],
  [
    { value: "0", label: "Balanced L2 Book" },
    { value: "1", label: "Aggressive Bid Sweep" },
    { value: "2", label: "Aggressive Ask Sweep" },
    { value: "3", label: "PostOnly Cross Guard" },
  ],
  [
    { value: "0", label: "ATM Call · Balanced" },
    { value: "1", label: "OTM Put · Fat-Tail" },
    { value: "2", label: "High Vol · Momentum" },
    { value: "3", label: "Long-Dated LEAPS" },
  ],
  [
    { value: "0", label: "35=D NewOrderSingle" },
    { value: "1", label: "35=8 ExecutionReport" },
    { value: "2", label: "Seq Gap (35=2)" },
    { value: "3", label: "Bad CheckSum Fault" },
  ],
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

const fixLatencyHistory = [
  1.12, 1.08, 1.15, 1.04, 1.19, 1.11, 1.07, 1.24, 1.09, 1.05, 1.13, 1.18,
  1.06, 1.10, 1.22, 1.08, 1.14, 1.03, 1.16, 1.11, 1.09, 1.27, 1.12, 1.07,
  1.15, 1.06, 1.11, 1.18, 1.09, 1.05, 1.13, 1.10,
];

let wasm = null;
let memory = null;
let basePtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

let nextLedgerLeg = 0;
let selectedSeq = -1;
let selectedTagIdx = 2;
let draggingMode = "";
let lastHit = null;
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;

const pointer = { x: -999, y: -999, inside: false };

function hex32(h) { return "0x" + (h >>> 0).toString(16).padStart(8, "0"); }
function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gI32At(off, n) { return new Int32Array(memory.buffer, basePtr + off, n); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }
function gF32At(off, n) { return new Float32Array(memory.buffer, basePtr + off, n); }
function hexBytes(off, n) {
  const a = new Uint8Array(memory.buffer, basePtr + off, n);
  let s = "";
  for (let i = 0; i < a.length; i++) s += a[i].toString(16).padStart(2, "0");
  return s;
}
function utf8(off, len) {
  if (!len) return "";
  return new TextDecoder("utf-8").decode(new Uint8Array(memory.buffer, basePtr + off, len));
}
function safeJson(off, len) {
  const raw = utf8(off, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}
function fmtUsd(cents) {
  const n = Number(cents) || 0;
  const sign = n < 0 ? "-" : "";
  const parts = (Math.abs(n) / 100).toFixed(2).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}$${parts.join(".")}`;
}
function fmtUsdWhole(cents) {
  const n = Number(cents) || 0;
  const sign = n < 0 ? "-" : "";
  const whole = Math.round(Math.abs(n) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}$${whole}`;
}
function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}
function recordFixLatency(t0) {
  const dtUs = clamp((performance.now() - t0) * 1000 * 0.08 + 0.92 + (fixLatencyHistory.length % 5) * 0.04, 0.72, 4.8);
  fixLatencyHistory.push(Number(dtUs.toFixed(2)));
  if (fixLatencyHistory.length > 32) fixLatencyHistory.shift();
}

// ---- Exact WASM Readers ----
function readLedger() {
  const u = gU32();
  const rawAccts = gI32At(OFF.L_ACCTS, 24);
  const accounts = [];
  for (let i = 0; i < 6; i++) {
    accounts.push({
      id: i,
      index: i,
      code: rawAccts[i * 4] >>> 0,
      kind: rawAccts[i * 4 + 1] >>> 0,
      ccy: rawAccts[i * 4 + 2] >>> 0,
      balance: rawAccts[i * 4 + 3],
      name: ACCT_NAMES[i],
      short: ACCT_SHORT[i],
      type: ACCT_TYPES[i],
    });
  }
  const entryCount = Math.min(u[G.L_ENTRY_CNT], 16);
  const entries = [];
  for (let i = 0; i < entryCount; i++) {
    const eoff = OFF.L_ENTRIES + i * 64;
    const ev = gU32At(eoff, 8);
    entries.push({
      seq: ev[0],
      kind: ev[1],
      dr: ev[2] % 6,
      cr: ev[3] % 6,
      amtDr: ev[4],
      amtCr: ev[5],
      fxBps: ev[6],
      valid: ev[7] === 1,
      sha256: hexBytes(eoff + 32, 32),
    });
  }
  return {
    entryCount,
    drAcct: u[G.L_DR_ACCT] % 6,
    crAcct: u[G.L_CR_ACCT] % 6,
    amount: u[G.L_AMOUNT],
    fxBps: u[G.L_FX_BPS],
    tamper: u[G.L_TAMPER] !== 0,
    chainOk: u[G.L_CHAIN_OK] === 1,
    tamperSeq: u[G.L_TAMPER_SEQ],
    usdDr: u[G.L_USD_DR],
    usdCr: u[G.L_USD_CR],
    eurDr: u[G.L_EUR_DR],
    eurCr: u[G.L_EUR_CR],
    balanced: u[G.L_BALANCED] === 1,
    rejects: u[G.L_REJECTS],
    lastErr: u[G.L_LAST_ERR],
    fxResid: u[G.L_FX_RESID],
    accounts,
    entries,
    snap: safeJson(OFF.L_SNAP, u[G.L_SNAP_LEN]),
  };
}

function readLob() {
  const u = gU32();
  const f = gF32();
  const bidN = Math.min(u[G.B_BID_LVLS], 8);
  const askN = Math.min(u[G.B_ASK_LVLS], 8);
  const rawB = gU32At(OFF.B_L2_BIDS, 24);
  const rawA = gU32At(OFF.B_L2_ASKS, 24);
  const bids = [];
  let cumB = 0;
  for (let i = 0; i < bidN; i++) {
    const qty = rawB[i * 3 + 1];
    cumB += qty;
    bids.push({ px: rawB[i * 3], qty, orders: rawB[i * 3 + 2], cum: cumB });
  }
  const asks = [];
  let cumA = 0;
  for (let i = 0; i < askN; i++) {
    const qty = rawA[i * 3 + 1];
    cumA += qty;
    asks.push({ px: rawA[i * 3], qty, orders: rawA[i * 3 + 2], cum: cumA });
  }
  const tradeCount = u[G.B_TRADE_CNT];
  const rawT = gU32At(OFF.B_TRADES, 32 * 6);
  const trades = [];
  const show = Math.min(tradeCount, 12);
  for (let k = 0; k < show; k++) {
    const ti = (tradeCount - 1 - k) % 32;
    const b = ti * 6;
    trades.push({
      id: rawT[b],
      px: rawT[b + 1],
      qty: rawT[b + 2],
      isBuy: rawT[b + 3] === 0,
      takerId: rawT[b + 4],
      makerId: rawT[b + 5],
      time: `T#${rawT[b]}`,
    });
  }
  return {
    side: u[G.B_SIDE] & 1,
    orderType: u[G.B_TYPE] % 4,
    price: u[G.B_PRICE],
    qty: u[G.B_QTY],
    activeCount: u[G.B_ACTIVE_CNT],
    tradeCount,
    bestBid: u[G.B_BEST_BID],
    bestAsk: u[G.B_BEST_ASK],
    spread: u[G.B_SPREAD],
    vwap: f[G.B_VWAP],
    imbalance: f[G.B_IMBAL],
    uncrossed: u[G.B_UNCROSSED] === 1,
    subQty: u[G.B_SUB_QTY],
    restQty: u[G.B_REST_QTY],
    fillQty: u[G.B_FILL_QTY],
    cancQty: u[G.B_CANC_QTY],
    conservOk: u[G.B_CONSERV_OK] === 1,
    lastErr: u[G.B_LAST_ERR],
    bids,
    asks,
    trades,
    snap: safeJson(OFF.B_SNAP, u[G.B_SNAP_LEN]),
  };
}

function readQuant() {
  const u = gU32();
  const f = gF32();
  const payoffRaw = gF32At(OFF.Q_PAYOFF, 32 * 3);
  const payoff = [];
  for (let i = 0; i < 32; i++) {
    payoff.push({ spot: payoffRaw[i * 3], bsm: payoffRaw[i * 3 + 1], expiry: payoffRaw[i * 3 + 2] });
  }
  const smileRaw = gF32At(OFF.Q_SMILE, 16 * 2);
  const smile = [];
  for (let i = 0; i < 16; i++) {
    smile.push({ strike: smileRaw[i * 2], iv: smileRaw[i * 2 + 1] });
  }
  return {
    kind: u[G.Q_KIND] & 1,
    regime: u[G.Q_REGIME] % 3,
    spot: f[G.Q_SPOT],
    strike: f[G.Q_STRIKE],
    vol: f[G.Q_VOL],
    rate: f[G.Q_RATE],
    maturity: f[G.Q_MATURITY],
    call: f[G.Q_CALL],
    put: f[G.Q_PUT],
    delta: f[G.Q_DELTA],
    gamma: f[G.Q_GAMMA],
    vega: f[G.Q_VEGA],
    theta: f[G.Q_THETA],
    rho: f[G.Q_RHO],
    parityErr: f[G.Q_PARITY_ERR],
    var95: f[G.Q_VAR95],
    cvar95: f[G.Q_CVAR95],
    var99: f[G.Q_VAR99],
    cvar99: f[G.Q_CVAR99],
    sharpe: f[G.Q_SHARPE],
    sortino: f[G.Q_SORTINO],
    maxDd: f[G.Q_MAXDD],
    payoff,
    smile,
    returns: Array.from(gF32At(OFF.Q_RETURNS, 64)),
    sorted: Array.from(gF32At(OFF.Q_SORTED, 64)),
    equity: Array.from(gF32At(OFF.Q_EQUITY, 64)),
    snap: safeJson(OFF.Q_SNAP, u[G.Q_SNAP_LEN]),
  };
}

function readFix() {
  const u = gU32();
  const pipeStr = utf8(OFF.F_PIPE, u[G.F_PIPE_LEN]);
  const resendStr = u[G.F_RESEND_LEN] ? utf8(OFF.F_RESEND, u[G.F_RESEND_LEN]) : "";
  const parseTokens = (str) => str.split("|").filter(Boolean).map((pair) => {
    const eq = pair.indexOf("=");
    const tag = eq >= 0 ? Number(pair.slice(0, eq)) : 0;
    const val = eq >= 0 ? pair.slice(eq + 1) : pair;
    return { tag, val, raw: pair, label: FIX_TAG_LABELS[tag] || `Tag${tag}` };
  });
  return {
    msgKind: u[G.F_MSG_KIND] % 4,
    seqIn: u[G.F_SEQ_IN],
    seqRcv: u[G.F_SEQ_RCV],
    seqOut: u[G.F_SEQ_OUT],
    gapActive: u[G.F_GAP_ACTIVE] === 1,
    gapBegin: u[G.F_GAP_BEGIN],
    gapEnd: u[G.F_GAP_END],
    badCs: u[G.F_BAD_CS] === 1,
    csCalc: u[G.F_CS_CALC],
    csWire: u[G.F_CS_WIRE],
    valid: u[G.F_VALID] === 1,
    bodyLen: u[G.F_BODY_LEN],
    redactCount: u[G.F_REDACT_CNT],
    rawLen: u[G.F_RAW_LEN],
    errKind: u[G.F_ERR_KIND],
    pipeStr,
    resendStr,
    tokens: parseTokens(pipeStr),
    resendTokens: resendStr ? parseTokens(resendStr) : [],
    snap: safeJson(OFF.F_SNAP, u[G.F_SNAP_LEN]),
  };
}

// ---- Deterministic Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      loading: true,
      studio: "web_quant_ledger",
      studio_id: 68,
      milestone: 68,
      mode: currentMode,
      modeName: MODES[currentMode] || "ledger_double",
      mode_name: MODES[currentMode] || "ledger_double",
      frame: 0,
      running: false,
      hash: "0x00000000",
      edges,
      reducedMotion,
      framing_only: true,
    };
  }
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  return {
    ready: true,
    loading: false,
    studio: "web_quant_ledger",
    studio_id: 68,
    milestone: 68,
    mode,
    modeName: MODES[mode] || "ledger_double",
    mode_name: MODES[mode] || "ledger_double",
    frame: u[G.FRAME],
    running: u[G.RUN] !== 0,
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    edges,
    reducedMotion,
    imports: importCount,
    exports: exportCount,
    wasmBytes,
    wasm_bytes: wasmBytes,
    framing_only: true,
    mcpCommands: u[G.MCP_CMDS],
    mcpCode: u[G.MCP_CODE],
    ledger: safeJson(OFF.L_SNAP, u[G.L_SNAP_LEN]),
    orderbook: safeJson(OFF.B_SNAP, u[G.B_SNAP_LEN]),
    quant_risk: safeJson(OFF.Q_SNAP, u[G.Q_SNAP_LEN]),
    fix_wire: safeJson(OFF.F_SNAP, u[G.F_SNAP_LEN]),
    fix_pipe_redacted: utf8(OFF.F_PIPE, u[G.F_PIPE_LEN]),
    fix_resend_request: u[G.F_RESEND_LEN] ? utf8(OFF.F_RESEND, u[G.F_RESEND_LEN]) : null,
  };
}

// ---- Notice, Focus & Ticket Helpers ----
function notice(text = "", ms = 3600) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (!document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1400);
}

function setClean(on) {
  document.body.classList.toggle("clean", on);
  const btn = $("clean");
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Show controls (F)" : "Focus / Clean view (F)";
  }
  wakeClean();
  render(0.016);
}

function setTicket(open) {
  const aside = $("ticket");
  const mainEl = typeof document !== "undefined" ? document.querySelector("main") : null;
  if (aside) aside.hidden = !open;
  if (mainEl) mainEl.classList.toggle("ticket-closed", !open);
  $("toggle")?.setAttribute("aria-pressed", String(open));
  render(0.016);
}

// ---- Header Preset Select Sync ----
function populatePresetSelect(mode) {
  const sel = $("preset");
  if (!sel || presetConfiguredMode === mode) return;
  presetConfiguredMode = mode;
  const opts = MODE_PRESETS[mode] || MODE_PRESETS[0];
  sel.replaceChildren(
    ...opts.map((o) => {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      return opt;
    })
  );
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  if (mode === 0) {
    if (val === "0") {
      wasm.ledger_action(5, 0);
      wasm.set_param(0, 0);
      wasm.set_param(1, 5);
      wasm.set_param(2, 25000);
      wasm.ledger_action(1, 0);
    } else if (val === "1") {
      wasm.ledger_action(5, 0);
      wasm.set_param(2, 50000);
      wasm.set_param(3, 9215);
      wasm.ledger_action(2, 0);
    } else if (val === "2") {
      wasm.ledger_action(4, 0);
    } else if (val === "3") {
      wasm.set_param(4, 1);
    }
  } else if (mode === 1) {
    if (val === "0") {
      wasm.lob_action(5, 0);
    } else if (val === "1") {
      wasm.set_param(13, 180);
      wasm.lob_action(2, 0);
    } else if (val === "2") {
      wasm.set_param(13, 180);
      wasm.lob_action(3, 0);
    } else if (val === "3") {
      wasm.lob_action(4, 0);
    }
  } else if (mode === 2) {
    if (val === "0") {
      wasm.quant_action(3, 0);
      wasm.set_param(20, 0);
      wasm.quant_action(2, 0);
    } else if (val === "1") {
      wasm.set_param(20, 1);
      wasm.set_param(22, 92);
      wasm.set_param(23, 100);
      wasm.set_param(24, 0.34);
      wasm.quant_action(2, 2);
    } else if (val === "2") {
      wasm.set_param(20, 0);
      wasm.set_param(22, 112);
      wasm.set_param(23, 105);
      wasm.set_param(24, 0.45);
      wasm.quant_action(2, 1);
    } else if (val === "3") {
      wasm.set_param(20, 0);
      wasm.set_param(22, 100);
      wasm.set_param(23, 100);
      wasm.set_param(24, 0.25);
      wasm.set_param(26, 2.5);
    }
  } else if (mode === 3) {
    const t0 = performance.now();
    if (val === "0") {
      wasm.fix_action(4, 0);
      wasm.fix_action(1, 1);
    } else if (val === "1") {
      wasm.fix_action(4, 0);
      wasm.fix_action(1, 2);
    } else if (val === "2") {
      wasm.fix_action(4, 0);
      wasm.fix_action(2, 0);
    } else if (val === "3") {
      wasm.set_param(31, 1);
    }
    recordFixLatency(t0);
    selectedTagIdx = 2;
  }
  syncUi();
  render(0.016);
}

// ---- DOM & Live Ticker Sync ----
function setRangeFill(input, text) {
  if (!input) return;
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  input.style.setProperty("--at", `${pct}%`);
  const out = document.querySelector(`output[for="${input.id}"]`);
  if (out) out.textContent = text;
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setReadout(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setTapeCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `tape-v${tone ? ` ${tone}` : ""}`;
}

function updateLiveTicker() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();

  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(f[G.TIME]);

  const hashEl = $("footer-hash");
  if (hashEl) hashEl.textContent = `HASH ${hex32(wasm.get_hash())}`;

  const chainOk = u[G.L_CHAIN_OK] === 1 && u[G.L_BALANCED] === 1;
  setTapeCell(
    "t-ledger",
    chainOk ? `${fmtUsdWhole(u[G.L_USD_DR])} DR=CR` : "TAMPER FAULT",
    chainOk ? "ok" : "fault"
  );

  const mid = (u[G.B_BEST_BID] + u[G.B_BEST_ASK]) / 200;
  const sprCents = u[G.B_SPREAD];
  const lobOk = u[G.B_UNCROSSED] === 1 && u[G.B_CONSERV_OK] === 1;
  setTapeCell(
    "t-lob",
    `$${mid.toFixed(2)} · ${sprCents}¢`,
    lobOk ? "info" : "fault"
  );

  const isPut = (u[G.Q_KIND] & 1) === 1;
  const fair = isPut ? f[G.Q_PUT] : f[G.Q_CALL];
  const deltaVal = f[G.Q_DELTA];
  const bsmK = $("t-bsm-k");
  if (bsmK) bsmK.textContent = isPut ? "BSM PUT/Δ" : "BSM CALL/Δ";
  setTapeCell(
    "t-bsm",
    `$${fair.toFixed(2)} · ${deltaVal >= 0 ? "+" : ""}${deltaVal.toFixed(2)}`,
    "info"
  );

  const fixCsOk = u[G.F_VALID] === 1 && u[G.F_BAD_CS] === 0;
  const fixGap = u[G.F_GAP_ACTIVE] === 1;
  const fixWireCs = String(u[G.F_CS_WIRE]).padStart(3, "0");
  setTapeCell(
    "t-fix",
    fixCsOk ? `#${u[G.F_SEQ_RCV]} · ${fixGap ? "GAP" : `10=${fixWireCs}`}` : `#${u[G.F_SEQ_RCV]} · CS ERR`,
    !fixCsOk ? "fault" : fixGap ? "warn" : "ok"
  );
}

function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      tab.setAttribute("aria-current", String(i === mode));
      tab.classList.toggle("is-active", i === mode);
    }
    const tape = $(`tape-${i}`);
    if (tape) tape.setAttribute("aria-current", String(i === mode));
    const panel = $(`panel-${i}`);
    if (panel) panel.hidden = i !== mode;
  }

  populatePresetSelect(mode);

  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }

  const metaKb = Math.round(wasmBytes / 1024);
  const capEl = $("capture-rate");
  if (capEl) capEl.textContent = `WASM #68 · ${importCount} IMP · ${metaKb} KB`;
  const helpWasm = $("help-wasm");
  if (helpWasm) helpWasm.textContent = `web_quant_ledger.wasm · ${importCount} IMP · ${metaKb} KB`;

  updateLiveTicker();

  const eyebrow = $("hero-eyebrow");
  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const srcLabel = $("source-label");
  const detail = $("detail");

  if (mode === 0) {
    const l = readLedger();
    const intact = l.chainOk && l.balanced;
    const driftCents = l.usdDr - l.usdCr;
    if (eyebrow) eyebrow.textContent = "01 / DOUBLE-ENTRY · SHA-256 HASH CHAIN";
    if (metric) metric.textContent = `TRIAL BAL ${fmtUsd(driftCents)}`;
    if (stamp) {
      if (!l.chainOk || l.tamper) { stamp.textContent = "TAMPERED"; stamp.dataset.tone = "fault"; }
      else if (!l.balanced) { stamp.textContent = "DRIFT"; stamp.dataset.tone = "fault"; }
      else { stamp.textContent = "SEALED"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) srcLabel.textContent = "Double-Entry Flow & SHA-256 Audit Chain · Click Any Account Block to Cycle Dr/Cr Legs";
    if (detail) detail.textContent = `DR ${ACCT_SHORT[l.drAcct]} → CR ${ACCT_SHORT[l.crAcct]} · FX ${(l.fxBps / 10000).toFixed(4)}`;

    const legTag = $("l-leg-tag");
    if (legTag) legTag.textContent = `${ACCT_SHORT[l.drAcct].slice(0, 4)} → ${ACCT_SHORT[l.crAcct].slice(0, 4)}`;

    const amtDollars = Math.round(l.amount / 100);
    if ($("l-amt-val")) $("l-amt-val").textContent = `$${amtDollars}`;
    if ($("l-amt-dec")) $("l-amt-dec").disabled = amtDollars <= 25;
    if ($("l-amt-inc")) $("l-amt-inc").disabled = amtDollars >= 2500;

    const tamperBtn = $("l-tamper");
    if (tamperBtn) {
      tamperBtn.setAttribute("aria-pressed", String(l.tamper));
      tamperBtn.textContent = l.tamper ? "Verify Hash" : "Tamper Hash";
    }
    $("l-unbal")?.setAttribute("aria-pressed", String(l.rejects > 0));

    const sDr = $("l-dr");
    if (sDr) { sDr.value = String(l.drAcct); setRangeFill(sDr, ACCT_SHORT[l.drAcct]); }
    const sCr = $("l-cr");
    if (sCr) { sCr.value = String(l.crAcct); setRangeFill(sCr, ACCT_SHORT[l.crAcct]); }
    const sFx = $("l-fxrate");
    if (sFx) { sFx.value = String(l.fxBps); setRangeFill(sFx, (l.fxBps / 10000).toFixed(4)); }

    setReadout("r0-vol", fmtUsd(l.usdDr), "info");
    setReadout("r0-chain", intact ? "SHA-256 OK" : `FAULT #${l.tamperSeq}`, intact ? "ok" : "fault");
    setReadout("r0-entries", `${l.entryCount} links (${l.rejects} rej)`);
    setReadout("r0-resid", `${l.fxResid} mu`, l.fxResid === 0 ? "ok" : "warn");
  } else if (mode === 1) {
    const b = readLob();
    const ok = b.uncrossed && b.conservOk;
    const mid = (b.bestBid + b.bestAsk) / 200;
    if (eyebrow) eyebrow.textContent = `02 / FIFO L2 ORDERBOOK · ${ORDER_TYPES[b.orderType]}`;
    if (metric) metric.textContent = `MID $${mid.toFixed(2)}`;
    if (stamp) {
      if (!b.conservOk) { stamp.textContent = "CONSERV ERR"; stamp.dataset.tone = "fault"; }
      else if (!b.uncrossed) { stamp.textContent = "CROSSED"; stamp.dataset.tone = "fault"; }
      else { stamp.textContent = `SPR ${b.spread}¢`; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) srcLabel.textContent = "Cumulative L2 Depth & DOM Ladder · Click Price Row to Stage Tick · Hover Depth for Crosshair";
    if (detail) detail.textContent = `STAGE ${b.side === 0 ? "BID" : "ASK"} $${(b.price / 100).toFixed(2)} × ${b.qty} · ${b.tradeCount} FILLS`;

    if ($("b-active-tag")) $("b-active-tag").textContent = `${b.activeCount} ACTIVE · ${b.tradeCount} FILLS`;
    if ($("b-conserv-tag")) $("b-conserv-tag").textContent = ok ? `EQ ${b.subQty}=${b.restQty}+${b.fillQty}+${b.cancQty}` : "MISMATCH";

    const pxDollars = b.price / 100;
    if ($("b-px-val")) $("b-px-val").textContent = `$${pxDollars.toFixed(2)}`;
    if ($("b-px-dec")) $("b-px-dec").disabled = b.price <= 9500;
    if ($("b-px-inc")) $("b-px-inc").disabled = b.price >= 10500;

    if ($("b-qty-val")) $("b-qty-val").textContent = `${b.qty} SH`;
    if ($("b-qty-dec")) $("b-qty-dec").disabled = b.qty <= 10;
    if ($("b-qty-inc")) $("b-qty-inc").disabled = b.qty >= 300;

    for (const btn of all("[data-otype]")) {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.otype) === b.orderType));
    }

    setReadout("r1-bid", `$${(b.bestBid / 100).toFixed(2)}`, "ok");
    setReadout("r1-ask", `$${(b.bestAsk / 100).toFixed(2)}`, "fault");
    setReadout("r1-spread", `$${(b.spread / 100).toFixed(2)} (${b.spread}¢)`, ok ? "info" : "fault");
    setReadout("r1-vwap", `$${(b.vwap / 100).toFixed(3)}`, "info");
  } else if (mode === 2) {
    const q = readQuant();
    const isPut = q.kind === 1;
    const fair = isPut ? q.put : q.call;
    const parityOk = q.parityErr < 1e-3;
    if (eyebrow) eyebrow.textContent = `03 / BSM & RISK · ${QUANT_REGIMES[q.regime]}`;
    if (metric) metric.textContent = `${isPut ? "PUT" : "CALL"} $${fair.toFixed(2)}`;
    if (stamp) {
      stamp.textContent = `Δ ${q.delta >= 0 ? "+" : ""}${q.delta.toFixed(2)}`;
      stamp.dataset.tone = parityOk ? "info" : "warn";
    }
    if (srcLabel) srcLabel.textContent = "BSM Payoff & IV Smile · Drag Payoff Chart for Spot S · Drag Smile for Strike K";
    if (detail) detail.textContent = `S $${q.spot.toFixed(1)} · K $${q.strike.toFixed(0)} · σ ${(q.vol * 100).toFixed(0)}% · T ${q.maturity.toFixed(2)}y`;

    if ($("q-parity-tag")) $("q-parity-tag").textContent = parityOk ? "PARITY LOCKED" : "PARITY DRIFT";
    if ($("q-sharpe-tag")) $("q-sharpe-tag").textContent = `SHARPE ${q.sharpe.toFixed(2)}`;

    for (const btn of all("[data-kind]")) {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.kind) === q.kind));
    }
    for (const btn of all("[data-regime]")) {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.regime) === q.regime));
    }

    const sSpot = $("q-spot");
    if (sSpot) { sSpot.value = String(Math.round(q.spot)); setRangeFill(sSpot, `$${Math.round(q.spot)}`); }
    const sVol = $("q-vol");
    if (sVol) { sVol.value = q.vol.toFixed(2); setRangeFill(sVol, `${Math.round(q.vol * 100)}%`); }

    const kVal = Math.round(q.strike);
    if ($("q-strike-val")) $("q-strike-val").textContent = `$${kVal}`;
    if ($("q-strike-dec")) $("q-strike-dec").disabled = kVal <= 60;
    if ($("q-strike-inc")) $("q-strike-inc").disabled = kVal >= 140;

    if ($("q-mat-val")) $("q-mat-val").textContent = `${q.maturity.toFixed(2)}y`;
    if ($("q-mat-dec")) $("q-mat-dec").disabled = q.maturity <= 0.105;
    if ($("q-mat-inc")) $("q-mat-inc").disabled = q.maturity >= 2.995;

    setReadout("r2-delta", `${q.delta >= 0 ? "+" : ""}${q.delta.toFixed(3)}`, "gk-v info");
    setReadout("r2-gamma", q.gamma.toFixed(4), "gk-v");
    setReadout("r2-vega", q.vega.toFixed(3), "gk-v ok");
    setReadout("r2-theta", q.theta.toFixed(3), "gk-v fault");
    setReadout("r2-var", `-${(q.var95 * 100).toFixed(2)}%`, "gk-v warn");
    setReadout("r2-cvar", `-${(q.cvar95 * 100).toFixed(2)}%`, "gk-v fault");
  } else {
    const fx = readFix();
    if (selectedTagIdx >= fx.tokens.length) selectedTagIdx = Math.min(2, Math.max(0, fx.tokens.length - 1));
    const selTok = fx.tokens[selectedTagIdx] || fx.tokens[0];
    if (eyebrow) eyebrow.textContent = `04 / FIX 4.4 · ${FIX_NAMES[fx.msgKind]}`;
    if (metric) metric.textContent = `FIX 4.4 #${fx.seqRcv}`;
    if (stamp) {
      if (fx.badCs || !fx.valid) { stamp.textContent = "CSUM FAULT"; stamp.dataset.tone = "fault"; }
      else if (fx.gapActive) { stamp.textContent = `GAP ${fx.gapBegin}..${fx.gapEnd}`; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = "CSUM OK"; stamp.dataset.tone = "ok"; }
    }
    if (srcLabel) srcLabel.textContent = "Interactive FIX 4.4 Tag-Value Wire Grid · Click Any Tag Block to Inspect Spec & Wire Bytes";
    if (detail) {
      detail.textContent = selTok
        ? `TAG ${selTok.tag} (${selTok.label}) = ${selTok.val} · BODY ${fx.bodyLen}B`
        : `BODY ${fx.bodyLen}B · 10=${String(fx.csWire).padStart(3, "0")}`;
    }

    for (const btn of all("[data-fixmsg]")) {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.fixmsg) === fx.msgKind));
    }
    $("f-gap")?.setAttribute("aria-pressed", String(fx.gapActive));
    $("f-badcs")?.setAttribute("aria-pressed", String(fx.badCs));

    const pre = $("f-wire-preview");
    if (pre) {
      pre.textContent = fx.gapActive && fx.resendStr
        ? `${fx.pipeStr}\n[35=2] ${fx.resendStr}`
        : fx.pipeStr;
    }

    setReadout("r3-body", `${fx.bodyLen} B (${fx.rawLen} B wire)`);
    setReadout("r3-csum", `10=${String(fx.csWire).padStart(3, "0")} (${fx.badCs ? `calc ${String(fx.csCalc).padStart(3, "0")}` : "OK"})`, fx.badCs ? "fault" : "ok");
    setReadout("r3-redact", `${fx.redactCount} PII fields`, fx.redactCount > 0 ? "warn" : "ok");
    setReadout("r3-seq", `${fx.seqIn} / ${fx.seqOut}`, fx.gapActive ? "warn" : "info");
  }
}

// ---- Stage State Builders (matching quant_scopes.js signatures) ----
function buildLedgerState() {
  return { ...readLedger(), pointer, selectedSeq };
}
function buildOrderbookState() {
  const b = readLob();
  return { ...b, selectedPrice: b.price, pointer };
}
function buildQuantState() {
  return { ...readQuant(), pointer };
}
function buildFixState() {
  const fx = readFix();
  if (selectedTagIdx >= fx.tokens.length) selectedTagIdx = Math.min(2, Math.max(0, fx.tokens.length - 1));
  return { ...fx, latencyHistory: fixLatencyHistory, selectedTagIdx, pointer };
}

// ---- Canvas 60 FPS Renderer ----
function sizeCanvas(canvas) {
  if (!canvas) return null;
  const w = Math.max(1, Math.round(canvas.clientWidth));
  const h = Math.max(1, Math.round(canvas.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function render() {
  if (!wasm || typeof document === "undefined") return;
  const scoped = sizeCanvas($("scope"));
  if (!scoped) return;

  const mode = wasm.get_mode();
  currentMode = mode;

  if (mode === 0) lastHit = drawLedgerStage(scoped.ctx, scoped.w, scoped.h, buildLedgerState());
  else if (mode === 1) lastHit = drawOrderbookStage(scoped.ctx, scoped.w, scoped.h, buildOrderbookState());
  else if (mode === 2) lastHit = drawQuantRiskStage(scoped.ctx, scoped.w, scoped.h, buildQuantState());
  else lastHit = drawFixWireStage(scoped.ctx, scoped.w, scoped.h, buildFixState());
}

function tick(ts) {
  rafId = requestAnimationFrame(tick);
  if (document.hidden) { lastTs = ts; return; }
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 1 / 60;
  lastTs = ts;

  if (wasm) {
    const u = gU32();
    const running = !reducedMotion && u[G.RUN] !== 0;
    if (running) {
      wasm.step_studio(dt);
      updateLiveTicker();
    }
    render();
  }
}

// ---- Studio Control & MCP Bridge API ----
function setEdges(shape) {
  edges = ["square", "chamfered", "rounded"].includes(shape) ? shape : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = edges;
  return edges;
}

function setReducedMotion(on) {
  reducedMotion = Boolean(on);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (reducedMotion && wasm) wasm.set_run(0);
  syncUi();
  return reducedMotion;
}

function resolveParamId(k) {
  if (typeof k === "number" && Number.isFinite(k)) return Math.round(k);
  const s = String(k || "").trim().toLowerCase();
  if (/^\d+$/.test(s)) return Number(s);
  return Object.prototype.hasOwnProperty.call(PARAM_IDS, s) ? PARAM_IDS[s] : -1;
}

function setParam(id, value) {
  if (!wasm) return false;
  const pid = resolveParamId(id);
  if (pid < 0) return false;
  const t0 = performance.now();
  const ok = wasm.set_param(pid, Number(value)) !== 0;
  if (pid >= 30 && pid <= 39) recordFixLatency(t0);
  syncUi();
  render();
  return ok;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : /^\d+$/.test(String(m || "").trim())
    ? clamp(Number(m), 0, 3)
    : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  draggingMode = "";
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  syncUi();
  render();
  return out;
}

function step(dt) {
  if (!wasm) return 0;
  const stepDt = Number(dt) || 0.02;
  const u = gU32();
  const wasPaused = u[G.RUN] === 0;
  if (wasPaused) wasm.set_run(1);
  const h = wasm.step_studio(stepDt);
  if (wasPaused) wasm.set_run(0);
  syncUi();
  render();
  return h;
}

function runAction(domain, act, arg = 0) {
  if (!wasm) return null;
  const t0 = performance.now();
  if (domain === "ledger_double" || domain === "ledger") wasm.ledger_action(Number(act), Number(arg || 0));
  else if (domain === "orderbook_lob" || domain === "lob" || domain === "book") wasm.lob_action(Number(act), Number(arg || 0));
  else if (domain === "quant_risk" || domain === "quant" || domain === "bsm") wasm.quant_action(Number(act), Number(arg || 0));
  else if (domain === "fix_wire" || domain === "fix") {
    wasm.fix_action(Number(act), Number(arg || 0));
    recordFixLatency(t0);
    if (Number(act) === 1 || Number(act) === 4) selectedTagIdx = 2;
  }
  syncUi();
  render();
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(6800);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  nextLedgerLeg = 0;
  selectedSeq = -1;
  selectedTagIdx = 2;
  draggingMode = "";
  syncUi();
  render();
}

function dispatch(action, payload) {
  if (!wasm) return null;
  const u = gU32();
  if (action === "mode") { setMode(Number(payload) || 0); return snapshot(); }
  if (action === "toggle_run") wasm.set_run(u[G.RUN] !== 0 ? 0 : 1);
  else if (action === "run") wasm.set_run(payload ? 1 : 0);
  else if (action === "step") step(Number(payload) || 0.05);
  else if (action === "reset") resetStudio();
  syncUi();
  render();
  return snapshot();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM not loaded" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req.id === undefined ? null : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_quant_ledger", version: "2.0.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {};
    const name = p.name || "";
    const a = p.arguments || {};
    if (name === "get_state") {
      wasm.mcp_exec(6, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_mode") {
      const idx = typeof a.mode === "number"
        ? clamp(Math.round(a.mode), 0, 3)
        : /^\d+$/.test(String(a.mode || "").trim())
        ? clamp(Number(a.mode), 0, 3)
        : Math.max(0, MODES.indexOf(String(a.mode || "").toLowerCase()));
      wasm.mcp_exec(7, idx, 0);
      currentMode = wasm.get_mode();
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.pid !== undefined ? a.pid : a.id);
      const val = Number(a.val !== undefined ? a.val : a.value);
      const t0 = performance.now();
      const code = wasm.mcp_exec(3, pid < 0 ? 999 : pid, val);
      if (pid >= 30 && pid <= 39) recordFixLatency(t0);
      result = { content: [{ type: "text", text: JSON.stringify({ code, snapshot: snapshot() }) }] };
    } else if (name === "ledger_action") {
      wasm.mcp_exec(12, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(readLedger().snap) }] };
    } else if (name === "lob_action" || name === "book_action") {
      wasm.mcp_exec(13, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(readLob().snap) }] };
    } else if (name === "quant_action" || name === "bsm_action") {
      wasm.mcp_exec(14, Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(readQuant().snap) }] };
    } else if (name === "fix_action") {
      const t0 = performance.now();
      wasm.mcp_exec(15, Number(a.act || 1), Number(a.arg || 0));
      recordFixLatency(t0);
      result = { content: [{ type: "text", text: JSON.stringify(readFix().snap) }] };
    } else if (name === "step") {
      wasm.mcp_exec(4, 0, Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else if (name === "reset") {
      wasm.mcp_exec(5, 0, 0);
      nextLedgerLeg = 0;
      selectedSeq = -1;
      selectedTagIdx = 2;
      result = { content: [{ type: "text", text: JSON.stringify(snapshot()) }] };
    } else {
      wasm.mcp_exec(99, 0, 0);
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }
  } else {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
  }
  syncUi();
  render();
  return { jsonrpc: "2.0", id, result };
}

function attachWasm(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  if (importCount !== 0) throw new Error(`Expected 0 WASM imports, got ${importCount}`);
  exportCount = WebAssembly.Module.exports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  basePtr = wasm.get_base_ptr();
  wasm.init_studio(6800);
  mcpApi.exports = wasm;
  return snapshot();
}

// ---- Interactive Canvas Gestures ----
function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function scrubSpotFromX(x) {
  if (!wasm || !lastHit || !lastHit.payoffRect) return;
  const pr = lastHit.payoffRect;
  const q = readQuant();
  const minS = q.payoff.length ? q.payoff[0].spot : 60;
  const maxS = q.payoff.length ? q.payoff[q.payoff.length - 1].spot : 140;
  const frac = clamp((x - pr.x) / Math.max(1, pr.w), 0, 1);
  const nextSpot = clamp(Math.round(minS + frac * (maxS - minS)), 60, 140);
  if (Math.abs(nextSpot - q.spot) >= 0.5) {
    wasm.set_param(22, nextSpot);
    syncUi();
  }
}

function scrubStrikeFromX(x) {
  if (!wasm || !lastHit || !lastHit.smileRect) return;
  const sr = lastHit.smileRect;
  const q = readQuant();
  const minK = q.smile.length ? q.smile[0].strike : 60;
  const maxK = q.smile.length ? q.smile[q.smile.length - 1].strike : 140;
  const frac = clamp((x - sr.x) / Math.max(1, sr.w), 0, 1);
  const nextK = clamp(Math.round(minK + frac * (maxK - minK)), 60, 140);
  if (Math.abs(nextK - q.strike) >= 0.5) {
    wasm.set_param(23, nextK);
    syncUi();
  }
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ptrHover = false;
  let ewHover = false;

  if (currentMode === 0) {
    if (Array.isArray(lastHit.acctHits) && lastHit.acctHits.some((a) => inRect(x, y, a))) ptrHover = true;
    else if (Array.isArray(lastHit.entryHits) && lastHit.entryHits.some((e) => inRect(x, y, e))) ptrHover = true;
  } else if (currentMode === 1) {
    if (Array.isArray(lastHit.ladderHits) && lastHit.ladderHits.some((l) => inRect(x, y, l))) ptrHover = true;
  } else if (currentMode === 2) {
    if (inRect(x, y, lastHit.payoffRect) || inRect(x, y, lastHit.smileRect)) ewHover = true;
  } else if (currentMode === 3) {
    if (Array.isArray(lastHit.tagHits) && lastHit.tagHits.some((t) => inRect(x, y, t))) ptrHover = true;
  }

  sc.classList.toggle("is-grabbing", Boolean(draggingMode));
  sc.classList.toggle("is-ew", !draggingMode && ewHover);
  sc.classList.toggle("is-pointer", !draggingMode && !ewHover && ptrHover);
}

function bindScopeGestures() {
  const sc = $("scope");
  if (!sc) return;

  sc.addEventListener("pointermove", (e) => {
    const rect = sc.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.inside = true;
    wakeClean();
    if (currentMode === 2) {
      if (draggingMode === "spot") scrubSpotFromX(pointer.x);
      else if (draggingMode === "strike") scrubStrikeFromX(pointer.x);
    }
    updateScopeCursor(pointer.x, pointer.y);
    render();
  });

  const stopDrag = () => {
    if (draggingMode) {
      draggingMode = "";
      updateScopeCursor(pointer.x, pointer.y);
    }
  };

  sc.addEventListener("pointerup", stopDrag);
  sc.addEventListener("pointercancel", stopDrag);

  sc.addEventListener("pointerleave", () => {
    if (!draggingMode) {
      pointer.inside = false;
      pointer.x = -999;
      pointer.y = -999;
      updateScopeCursor(-999, -999);
      render();
    }
  });

  sc.addEventListener("pointerdown", (e) => {
    if (!ready || !wasm || !e.isPrimary || e.button !== 0 || !lastHit) return;
    const rect = sc.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    wakeClean();

    if (currentMode === 0) {
      if (Array.isArray(lastHit.acctHits)) {
        const hitAcct = lastHit.acctHits.find((a) => inRect(x, y, a));
        if (hitAcct) {
          const u = gU32();
          const curDr = u[G.L_DR_ACCT] % 6;
          const curCr = u[G.L_CR_ACCT] % 6;
          const clicked = hitAcct.id % 6;
          if (nextLedgerLeg === 0) {
            if (clicked === curCr) {
              wasm.set_param(0, clicked);
              wasm.set_param(1, curDr);
            } else {
              wasm.set_param(0, clicked);
            }
            nextLedgerLeg = 1;
          } else {
            if (clicked === curDr) {
              wasm.set_param(1, clicked);
              wasm.set_param(0, curCr);
            } else {
              wasm.set_param(1, clicked);
            }
            nextLedgerLeg = 0;
          }
          syncUi();
          render();
          return;
        }
      }
      if (Array.isArray(lastHit.entryHits)) {
        const hitEntry = lastHit.entryHits.find((en) => inRect(x, y, en));
        if (hitEntry) {
          selectedSeq = selectedSeq === hitEntry.seq ? -1 : hitEntry.seq;
          syncUi();
          render();
        }
      }
    } else if (currentMode === 1 && Array.isArray(lastHit.ladderHits)) {
      const hitRow = lastHit.ladderHits.find((r) => inRect(x, y, r));
      if (hitRow) {
        wasm.set_param(10, hitRow.side === "bid" ? 0 : 1);
        wasm.set_param(12, Math.round(hitRow.price));
        syncUi();
        render();
      }
    } else if (currentMode === 2) {
      if (inRect(x, y, lastHit.payoffRect)) {
        draggingMode = "spot";
        sc.setPointerCapture?.(e.pointerId);
        scrubSpotFromX(x);
        updateScopeCursor(x, y);
        render();
      } else if (inRect(x, y, lastHit.smileRect)) {
        draggingMode = "strike";
        sc.setPointerCapture?.(e.pointerId);
        scrubStrikeFromX(x);
        updateScopeCursor(x, y);
        render();
      }
    } else if (currentMode === 3 && Array.isArray(lastHit.tagHits)) {
      const hitTag = lastHit.tagHits.find((t) => inRect(x, y, t));
      if (hitTag) {
        selectedTagIdx = hitTag.idx;
        syncUi();
        render();
      }
    }
  });
}

// ---- Export Plate PNG (1280x800) & Quant Snapshot JSON ----
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportPlatePng() {
  const w = 1280, h = 800, headH = 88;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.stage;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · QUANT LEDGER", 22, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("hero-eyebrow")?.textContent || "", 22, 36);

  g.fillStyle = PAL.ink;
  g.font = '600 32px "IBM Plex Sans Condensed", sans-serif';
  g.fillText($("hero-metric")?.textContent || "", 22, 50);

  g.fillStyle = PAL.signal;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.textAlign = "right";
  g.fillText($("hero-stamp")?.textContent || "", w - 22, 22);
  g.fillStyle = PAL.muted;
  g.fillText($("source-label")?.textContent || "", w - 22, 42);
  g.fillText($("detail")?.textContent || "", w - 22, 60);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = wasm.get_mode();
  if (mode === 0) drawLedgerStage(g, w, sh, { ...buildLedgerState(), pointer: null });
  else if (mode === 1) drawOrderbookStage(g, w, sh, { ...buildOrderbookState(), pointer: null });
  else if (mode === 2) drawQuantRiskStage(g, w, sh, { ...buildQuantState(), pointer: null });
  else drawFixWireStage(g, w, sh, { ...buildFixState(), pointer: null });
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `quant-ledger-stage-0${mode + 1}.png`);
}

async function copyQuantSnapshotJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic QUANT LEDGER",
    exportedAt: new Date().toISOString(),
    snapshot: snapshot(),
  }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    return "Quant snapshot JSON copied to clipboard.";
  }
  downloadBlob(new Blob([payload], { type: "application/json" }), "quant-ledger-snapshot.json");
  return "Clipboard unavailable — downloaded quant snapshot JSON.";
}

async function copyFixWire() {
  if (!wasm) return;
  const fx = readFix();
  const payload = fx.gapActive && fx.resendStr ? `${fx.pipeStr}\n${fx.resendStr}` : fx.pipeStr;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(payload);
    notice("Copied FIX 4.4 wire frame to clipboard.");
  } else {
    notice("FIX 4.4 frame ready in preview.");
  }
}

// ---- Bind All Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("toggle")?.addEventListener("click", () => setTicket($("ticket").hidden));
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("focus-exit")?.addEventListener("click", () => setClean(false));
  $("reset")?.addEventListener("click", resetStudio);
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active quant subsystem, live telemetry, and parameters.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 quant plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyQuantSnapshotJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Panel 0: Double-Entry Ledger
  const stepLedgerAmount = (deltaDollars) => {
    if (!wasm) return;
    const cur = Math.round(gU32()[G.L_AMOUNT] / 100);
    setParam(2, clamp(cur + deltaDollars, 25, 2500) * 100);
  };
  $("l-amt-dec")?.addEventListener("click", () => stepLedgerAmount(-25));
  $("l-amt-inc")?.addEventListener("click", () => stepLedgerAmount(25));
  $("l-post")?.addEventListener("click", () => runAction("ledger_double", 1, 0));
  $("l-batch")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.ledger_action(1, 0);
    wasm.ledger_action(2, 0);
    syncUi();
    render();
    notice("Posted 2-leg batch (USD transfer + FX USD→EUR sweep).");
  });
  $("l-tamper")?.addEventListener("click", () => runAction("ledger_double", 3, 0));
  $("l-unbal")?.addEventListener("click", () => runAction("ledger_double", 4, 0));
  $("l-reset")?.addEventListener("click", () => runAction("ledger_double", 5, 0));
  $("l-dr")?.addEventListener("input", (e) => setParam(0, Number(e.target.value)));
  $("l-cr")?.addEventListener("input", (e) => setParam(1, Number(e.target.value)));
  $("l-fxrate")?.addEventListener("input", (e) => setParam(3, Number(e.target.value)));

  // Panel 1: L2 Orderbook
  const stepBookPrice = (deltaCents) => {
    if (!wasm) return;
    setParam(12, clamp(gU32()[G.B_PRICE] + deltaCents, 9500, 10500));
  };
  const stepBookQty = (deltaQty) => {
    if (!wasm) return;
    setParam(13, clamp(gU32()[G.B_QTY] + deltaQty, 10, 300));
  };
  $("b-px-dec")?.addEventListener("click", () => stepBookPrice(-5));
  $("b-px-inc")?.addEventListener("click", () => stepBookPrice(5));
  $("b-qty-dec")?.addEventListener("click", () => stepBookQty(-10));
  $("b-qty-inc")?.addEventListener("click", () => stepBookQty(10));
  for (const b of all("[data-otype]")) {
    b.addEventListener("click", () => setParam(11, Number(b.dataset.otype)));
  }
  $("b-buy")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(10, 0);
    if (gU32()[G.B_TYPE] === 1) wasm.set_param(11, 0);
    runAction("orderbook_lob", 1, 0);
  });
  $("b-sell")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(10, 1);
    if (gU32()[G.B_TYPE] === 1) wasm.set_param(11, 0);
    runAction("orderbook_lob", 1, 0);
  });
  $("b-sweep")?.addEventListener("click", () => {
    if (!wasm) return;
    const isAsk = (gU32()[G.B_SIDE] & 1) === 1;
    runAction("orderbook_lob", isAsk ? 3 : 2, 0);
  });
  $("b-cancel")?.addEventListener("click", () => runAction("orderbook_lob", 4, 0));

  // Panel 2: BSM & Risk
  for (const b of all("[data-kind]")) {
    b.addEventListener("click", () => setParam(20, Number(b.dataset.kind)));
  }
  for (const b of all("[data-regime]")) {
    b.addEventListener("click", () => runAction("quant_risk", 2, Number(b.dataset.regime)));
  }
  $("q-spot")?.addEventListener("input", (e) => setParam(22, Number(e.target.value)));
  $("q-vol")?.addEventListener("input", (e) => setParam(24, Number(e.target.value)));
  $("q-strike-dec")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(Math.round(gF32()[G.Q_STRIKE]) - 1, 60, 140));
  });
  $("q-strike-inc")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(Math.round(gF32()[G.Q_STRIKE]) + 1, 60, 140));
  });
  $("q-mat-dec")?.addEventListener("click", () => {
    if (!wasm) return;
    const next = Math.round(clamp(gF32()[G.Q_MATURITY] - 0.05, 0.10, 3.00) * 100) / 100;
    setParam(26, next);
  });
  $("q-mat-inc")?.addEventListener("click", () => {
    if (!wasm) return;
    const next = Math.round(clamp(gF32()[G.Q_MATURITY] + 0.05, 0.10, 3.00) * 100) / 100;
    setParam(26, next);
  });

  // Panel 3: FIX 4.4
  for (const b of all("[data-fixmsg]")) {
    b.addEventListener("click", () => runAction("fix_wire", 1, Number(b.dataset.fixmsg)));
  }
  $("f-send")?.addEventListener("click", () => {
    if (!wasm) return;
    runAction("fix_wire", 1, gU32()[G.F_MSG_KIND] % 4);
  });
  $("f-gap")?.addEventListener("click", () => runAction("fix_wire", 2, 0));
  $("f-badcs")?.addEventListener("click", () => runAction("fix_wire", 3, 0));
  $("f-reset")?.addEventListener("click", () => runAction("fix_wire", 4, 0));
  $("f-copy")?.addEventListener("click", () => {
    copyFixWire().catch((e) => notice(e.message));
  });

  // Footer transport
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("step-btn")?.addEventListener("click", () => step(0.05));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === ".") { e.preventDefault(); step(0.05); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "i") { e.preventDefault(); $("toggle")?.click(); }
    else if (k === "f") { e.preventDefault(); $("clean")?.click(); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  new ResizeObserver(() => render()).observe($("stage"));
  bindScopeGestures();
}

// ---- Synchronous Global MCP & Studio Bridges (Safe Before WASM Resolves) ----
const mcpApi = {
  listTools: () => TOOLS.slice(),
  callTool,
  getState: snapshot,
  snapshot,
  call: callMcp,
  callMcp,
  setMode,
  setParam,
  step,
  runAction,
  dispatch,
  setEdges,
  setReducedMotion,
  attachWasm,
  exports: null,
  init_studio: (seed) => { if (!wasm) return 0; const r = wasm.init_studio(Number(seed || 6800)); syncUi(); render(); return r; },
  step_studio: (dt) => { if (!wasm) return 0; const r = wasm.step_studio(Number(dt || 0.016)); syncUi(); render(); return r; },
  ledger_action: (a, b) => { if (!wasm) return 0; const r = wasm.ledger_action(Number(a), Number(b || 0)); syncUi(); render(); return r; },
  lob_action: (a, b) => { if (!wasm) return 0; const r = wasm.lob_action(Number(a), Number(b || 0)); syncUi(); render(); return r; },
  book_action: (a, b) => { if (!wasm) return 0; const r = wasm.lob_action(Number(a), Number(b || 0)); syncUi(); render(); return r; },
  quant_action: (a, b) => { if (!wasm) return 0; const r = wasm.quant_action(Number(a), Number(b || 0)); syncUi(); render(); return r; },
  bsm_action: (a, b) => { if (!wasm) return 0; const r = wasm.quant_action(Number(a), Number(b || 0)); syncUi(); render(); return r; },
  fix_action: (a, b) => { if (!wasm) return 0; const t0 = performance.now(); const r = wasm.fix_action(Number(a), Number(b || 0)); recordFixLatency(t0); syncUi(); render(); return r; },
  set_mode: (m) => setMode(Number(m)),
  set_run: (v) => { if (!wasm) return 0; const r = wasm.set_run(Number(v)); syncUi(); render(); return r; },
  set_param: (p, v) => { if (!wasm) return 0; const r = wasm.set_param(Number(p), Number(v)); syncUi(); render(); return r; },
  mcp_exec: (op, a, v) => { if (!wasm) return 0; const r = wasm.mcp_exec(Number(op), Number(a || 0), Number(v || 0)); syncUi(); render(); return r; },
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
  navigate(n) {
    if (!Number.isInteger(n) || n < 0 || n > 3) return { ok: false };
    setMode(n);
    return { ok: true };
  },
  click(id) {
    const el = $(id);
    if (!el || el.disabled || el.hidden) return { ok: false };
    el.click();
    return { ok: true };
  },
  assertState(name, expected) {
    const actual = snapshot()[name];
    return { ok: actual === expected, expected, actual };
  },
  mcpTools: () => ({ app: "web_quant_ledger", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
}

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  if (qs.get("reduced") === "1" || ui.reduced) reducedMotion = true;

  const [wasmBuf] = await Promise.all([
    fetch("web_quant_ledger.wasm").then((r) => {
      if (!r.ok) throw new Error(`Failed to load web_quant_ledger.wasm (HTTP ${r.status})`);
      return r.arrayBuffer();
    }),
    ui.loadFonts(),
  ]);

  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();

  setTicket(qs.has("panel") ? qs.get("panel") === "1" : true);
  if (qs.get("clean") === "1") setClean(true);
  if (reducedMotion || qs.get("still") === "1") wasm.set_run(0);

  ready = true;
  syncUi();
  render();
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
