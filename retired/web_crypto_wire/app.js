// SPDX-License-Identifier: MIT
// CRYPTO WIRE · ASN.1 DER, CBOR/COSE, ChaCha20-Poly1305 AEAD & OpenSSH SSHSIG (Zero-Import Blood WASM #72)

import {
  PAL,
  drawAsn1Stage,
  drawCborStage,
  drawAeadStage,
  drawSshStage,
} from "../components/crypto/crypto_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["asn1_x509", "cbor_cose", "aead_hkdf", "ssh_wire"];
const ASN_PROFS = ["Leaf Ed25519", "Root P-256 CA", "TLS RSA-256"];
const ASN_ERRS = ["OK", "INDEFINITE_BER_LENGTH", "NON_MINIMAL_LENGTH", "TRUNCATED_TLV", "NON_CANONICAL_INTEGER"];
const TAG_NAMES = {
  0x01: "BOOLEAN", 0x02: "INTEGER", 0x03: "BIT_STRING", 0x04: "OCTET_STR",
  0x05: "NULL", 0x06: "OID", 0x0c: "UTF8_STR", 0x17: "UTC_TIME",
  0x30: "SEQUENCE", 0x31: "SET", 0xa0: "[0] VER", 0xa3: "[3] EXTS",
};

const CBOR_KINDS = ["COSE_Sign1", "COSE_Mac0"];
const CBOR_ALGS = ["EdDSA (-8)", "ES256 (-7)", "HMAC-256"];
const CBOR_ERRS = ["OK", "INDEFINITE_LENGTH", "DUPLICATE_MAP_KEY", "NON_MINIMAL_INT", "TRUNCATED"];

const AEAD_PROFS = ["Telemetry", "All-Zero", "ASCII Banner"];
const AEAD_TAMPERS = ["Clean", "CT 1b", "AAD 1b", "Tag 1b", "Nonce 1b"];

const SSH_NS = ["git", "file", "email"];
const SSH_ERRS = ["OK", "BAD_SSHSIG_MAGIC", "UNSUPPORTED_VERSION", "TRUNCATED"];
const CERT_STATS = ["VALID", "NOT_YET_VALID", "EXPIRED"];

// Exact WASM linear memory byte offsets (relative to basePtr) from examples/web_crypto_wire/src/main.blood
const OFF = {
  SCR_CC_WORK: 1856,
  SCR_CC_KS: 1920,
  SCR_MAC_TAG: 2016,
  ASN_DER: 2560, ASN_WIRE: 3072, ASN_PEM: 3584, ASN_NODES: 4608,
  CBOR_FWD: 6144, CBOR_REV: 6400, COSE_WIRE: 6656, COSE_SIG: 7168,
  AEAD_AAD: 8336, AEAD_CT: 8528, AEAD_TAG: 8656, AEAD_TCT: 8672,
  AEAD_TAAD: 8800, AEAD_TTAG: 8864, AEAD_BINS: 10048, AEAD_PTB: 10112,
  SSH_KEYBLOB: 10240, SSH_FP: 10368, SSH_PUBLINE: 10432, SSH_SIGBLOB: 10688,
  SSH_ARMOR: 11200, SSH_SIGNDATA: 12224, SSH_CERT: 12480,
  ASN_SNAP: 16384, CBOR_SNAP: 17408, AEAD_SNAP: 18432, SSH_SNAP: 19456,
};

// Exact u32/f32 global register indices
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  ASN_PROFILE: 16, ASN_FAULT: 17, ASN_REDACT: 18, ASN_DER_LEN: 19, ASN_WIRE_LEN: 20, ASN_PEM_LEN: 21,
  ASN_NODE_CNT: 22, ASN_PARSE_OK: 23, ASN_ERR_CODE: 24, ASN_ERR_OFF: 25, ASN_OK_CNT: 26, ASN_REJ_CNT: 27,
  ASN_IS_CA: 28, ASN_KEY_BYTES: 29, ASN_SNAP_LEN: 30,
  CBOR_KIND: 40, CBOR_ALG: 41, CBOR_FAULT: 42, CBOR_REDACT: 43, CBOR_FWD_LEN: 44, CBOR_REV_LEN: 45,
  CBOR_CDE_EQ: 46, CBOR_WIRE_LEN: 47, CBOR_SIG_LEN: 48, CBOR_PARSE_OK: 49, CBOR_ERR_CODE: 50,
  CBOR_ERR_OFF: 51, CBOR_TAG: 52, CBOR_OK_CNT: 53, CBOR_REJ_CNT: 54, CBOR_SNAP_LEN: 55,
  AEAD_PROFILE: 64, AEAD_TAMPER: 65, AEAD_FLIP_BIT: 66, AEAD_EPOCH: 67, AEAD_PT_LEN: 68, AEAD_AAD_LEN: 69,
  AEAD_CT_LEN: 70, AEAD_OPEN_OK: 71, AEAD_CT_EQ: 72, AEAD_ENTROPY: 73, AEAD_PT_ENT: 74, AEAD_UNIQ: 75,
  AEAD_SEAL_CNT: 76, AEAD_FAIL_CNT: 77, AEAD_TAG_HASH: 78, AEAD_SNAP_LEN: 79,
  SSH_NS: 96, SSH_FAULT: 97, SSH_REDACT: 98, SSH_NOW_HR: 99, SSH_KEY_IDX: 100, SSH_KEYBLOB_LEN: 101,
  SSH_FP_LEN: 102, SSH_PUBLINE_LEN: 103, SSH_SIGBLOB_LEN: 104, SSH_ARMOR_LEN: 105, SSH_SIGNDATA_LEN: 106,
  SSH_CERT_LEN: 107, SSH_PARSE_OK: 108, SSH_ERR_CODE: 109, SSH_CERT_STAT: 110, SSH_OK_CNT: 111,
  SSH_REJ_CNT: 112, SSH_SNAP_LEN: 113,
};

const PARAM_IDS = {
  asn_profile: 0, asn_fault: 1,
  cbor_alg: 11, cbor_fault: 12,
  aead_flip_bit: 22, flip_bit: 22, aead_epoch: 23, hkdf_epoch: 23,
  ssh_now_hr: 33, cert_hr: 33, ssh_key_idx: 34, key_slot: 34,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #72 Crypto Wire snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (asn1_x509|cbor_cose|aead_hkdf|ssh_wire or 0..3).", inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] } },
  { name: "asn_action", description: "ASN.1/X.509 action (1=profile 0..2, 2=fault 0..3, 3=toggle_redact, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "cbor_action", description: "CBOR/COSE action (1=kind 0..1, 2=alg 0..2, 3=fault 0..3, 4=toggle_redact, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "aead_action", description: "AEAD/HKDF action (1=tamper 0..4, 2=rotate_epoch, 3=profile 0..2, 4=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "ssh_action", description: "OpenSSH/SSHSIG action (1=ns 0..2, 2=fault 0..3, 3=toggle_redact, 4=rotate_key, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "set_param", description: "Set parameter pid (0..1 ASN, 11..12 CBOR, 22..23 AEAD, 33..34 SSH) or named id.", inputSchema: { type: "object", properties: { pid: { type: "number" }, id: { type: "string" }, val: { type: "number" }, value: { type: "number" } } } },
  { name: "step", description: "Advance studio clock.", inputSchema: { type: "object", properties: { dt: { type: "number" } } } },
  { name: "reset", description: "Reset deterministic WASM state.", inputSchema: { type: "object", properties: {} } },
];

const MODE_PRESETS = [
  [
    { value: "0", label: "Leaf Ed25519" },
    { value: "1", label: "Root P-256 CA" },
    { value: "2", label: "TLS RSA-256" },
  ],
  [
    { value: "0", label: "EdDSA (-8)" },
    { value: "1", label: "ES256 (-7)" },
    { value: "2", label: "HMAC-256" },
  ],
  [
    { value: "0", label: "Telemetry" },
    { value: "1", label: "All-Zero" },
    { value: "2", label: "ASCII Banner" },
  ],
  [
    { value: "0", label: "ns=git" },
    { value: "1", label: "ns=file" },
    { value: "2", label: "ns=email" },
  ],
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

let wasm = null;
let memory = null;
let basePtr = 0;
let telPtr = 0;
let asnSnapPtr = 0;
let cborSnapPtr = 0;
let aeadSnapPtr = 0;
let sshSnapPtr = 0;
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

// Interactive canvas selection & drag state
let selectedAsnNode = -1;
let selectedAsnByte = -1;
let selectedCborSec = -1;
let selectedCborByte = -1;
let selectedAeadCell = -1;
let selectedSshField = -1;
let draggingTimeline = false;
let lastHit = null;
let lastDumpText = "";
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;
let clockFrame = 0;

const pointer = { x: -999, y: -999, inside: false };
const decoder = new TextDecoder("utf-8");

function hex32(v) { return "0x" + (v >>> 0).toString(16).padStart(8, "0"); }
function hexByte(v) { return (v & 0xff).toString(16).toUpperCase().padStart(2, "0"); }
function hexChunk(arr, cols = 16) {
  const lines = [];
  for (let i = 0; i < arr.length; i += cols) {
    const slice = arr.subarray(i, Math.min(arr.length, i + cols));
    const off = i.toString(16).toUpperCase().padStart(4, "0");
    lines.push(`${off}: ${Array.from(slice, hexByte).join(" ")}`);
  }
  return lines.join("\n");
}
function hexLine(arr) { return Array.from(arr, hexByte).join(" "); }

function gU32() { return new Uint32Array(memory.buffer, basePtr, 128); }
function gF32() { return new Float32Array(memory.buffer, basePtr, 128); }
function gU32At(off, n) { return new Uint32Array(memory.buffer, basePtr + off, n); }
function gU8At(off, n) { return new Uint8Array(memory.buffer, basePtr + off, n); }

function utf8Ptr(absPtr, len) {
  if (!len || !absPtr) return "";
  return decoder.decode(new Uint8Array(memory.buffer, absPtr, len));
}
function utf8(off, len) { return utf8Ptr(basePtr + off, len); }
function safeJsonPtr(absPtr, len) {
  const raw = utf8Ptr(absPtr, len);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}
function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function findAsnNodeForByte(byteIdx, wire, wireLen, nodes, nodeCnt) {
  let owner = -1;
  for (let i = 0; i < nodeCnt; i++) {
    const off = nodes[i * 4 + 2];
    const vlen = nodes[i * 4 + 3];
    if (off >= wireLen) continue;
    const l0 = off + 1 < wireLen ? wire[off + 1] : 0;
    const hl = (l0 & 0x80) !== 0 && l0 !== 0x80 ? 2 + (l0 & 0x7f) : 2;
    const end = Math.min(wireLen, off + hl + vlen);
    if (byteIdx >= off && byteIdx < end) owner = i;
  }
  return owner;
}

// ---- Exact WASM State Builders (matching crypto_scopes.js signatures) ----
function buildAsnState(withPointer = true) {
  const u = gU32();
  const profile = u[G.ASN_PROFILE] % 3;
  const wireLen = clamp(u[G.ASN_WIRE_LEN], 1, 256);
  const nodeCnt = clamp(u[G.ASN_NODE_CNT], 0, 64);
  return {
    profile,
    profileName: ASN_PROFS[profile],
    fault: u[G.ASN_FAULT] % 4,
    redact: u[G.ASN_REDACT] !== 0,
    parseOk: u[G.ASN_PARSE_OK] !== 0,
    errCode: u[G.ASN_ERR_CODE],
    errOff: u[G.ASN_ERR_OFF],
    isCa: u[G.ASN_IS_CA] !== 0,
    wire: gU8At(OFF.ASN_WIRE, wireLen),
    wireLen,
    nodes: gU32At(OFF.ASN_NODES, nodeCnt * 4),
    nodeCnt,
    snap: safeJsonPtr(asnSnapPtr, u[G.ASN_SNAP_LEN]),
    selectedNode: selectedAsnNode,
    selectedByte: selectedAsnByte,
    pointer: withPointer ? pointer : null,
  };
}

function buildCborState(withPointer = true) {
  const u = gU32();
  const fwdLen = clamp(u[G.CBOR_FWD_LEN], 1, 64);
  const revLen = clamp(u[G.CBOR_REV_LEN], 1, 64);
  const wireLen = clamp(u[G.CBOR_WIRE_LEN], 1, 96);
  return {
    kind: u[G.CBOR_KIND] & 1,
    alg: u[G.CBOR_ALG] % 3,
    fault: u[G.CBOR_FAULT] % 4,
    redact: u[G.CBOR_REDACT] !== 0,
    parseOk: u[G.CBOR_PARSE_OK] !== 0,
    cdeEq: u[G.CBOR_CDE_EQ] !== 0,
    errCode: u[G.CBOR_ERR_CODE],
    errOff: u[G.CBOR_ERR_OFF],
    tag: u[G.CBOR_TAG],
    fwd: gU8At(OFF.CBOR_FWD, fwdLen),
    fwdLen,
    rev: gU8At(OFF.CBOR_REV, revLen),
    revLen,
    wire: gU8At(OFF.COSE_WIRE, wireLen),
    wireLen,
    snap: safeJsonPtr(cborSnapPtr, u[G.CBOR_SNAP_LEN]),
    selectedSec: selectedCborSec,
    selectedByte: selectedCborByte,
    pointer: withPointer ? pointer : null,
  };
}

function buildAeadState(withPointer = true) {
  const u = gU32();
  const f = gF32();
  return {
    profile: u[G.AEAD_PROFILE] % 3,
    tamper: u[G.AEAD_TAMPER] % 5,
    flipBit: u[G.AEAD_FLIP_BIT] % 96,
    epoch: u[G.AEAD_EPOCH],
    openOk: u[G.AEAD_OPEN_OK] !== 0,
    ctEq: u[G.AEAD_CT_EQ] !== 0,
    ptEnt: f[G.AEAD_PT_ENT],
    entropy: f[G.AEAD_ENTROPY],
    time: f[G.TIME],
    reducedMotion,
    ccWork: gU32At(OFF.SCR_CC_WORK, 16),
    ptBins: gU32At(OFF.AEAD_PTB, 16),
    ctBins: gU32At(OFF.AEAD_BINS, 16),
    ctOrig: gU8At(OFF.AEAD_CT, 32),
    ctTamp: gU8At(OFF.AEAD_TCT, 32),
    expTag: gU8At(OFF.SCR_MAC_TAG, 16),
    wireTag: gU8At(OFF.AEAD_TTAG, 16),
    selectedCell: selectedAeadCell,
    pointer: withPointer ? pointer : null,
  };
}

function buildSshState(withPointer = true) {
  const u = gU32();
  const f = gF32();
  const ns = u[G.SSH_NS] % 3;
  const snap = safeJsonPtr(sshSnapPtr, u[G.SSH_SNAP_LEN]);
  const sigBlobLen = clamp(u[G.SSH_SIGBLOB_LEN], 1, 256);
  return {
    ns,
    nsName: snap.ns || SSH_NS[ns],
    fault: u[G.SSH_FAULT] % 4,
    redact: u[G.SSH_REDACT] !== 0,
    parseOk: u[G.SSH_PARSE_OK] !== 0,
    errCode: u[G.SSH_ERR_CODE],
    keyIdx: u[G.SSH_KEY_IDX] % 3,
    fp: utf8(OFF.SSH_FP, u[G.SSH_FP_LEN]),
    nowHr: f[G.SSH_NOW_HR],
    validAfterHr: 0,
    validBeforeHr: 72,
    certStat: u[G.SSH_CERT_STAT] % 3,
    sigBlob: gU8At(OFF.SSH_SIGBLOB, sigBlobLen),
    sigBlobLen,
    snap,
    selectedField: selectedSshField,
    pointer: withPointer ? pointer : null,
  };
}

// ---- Deterministic Snapshot ----
function snapshot() {
  if (!wasm || !memory) {
    return {
      ready: false,
      status: "loading",
      studio: "web_crypto_wire",
      studio_id: 72,
      mode: currentMode,
      mode_name: MODES[currentMode] || "asn1_x509",
      running: false,
      frame: 0,
      hash: "0x00000000",
      edges,
      reducedMotion,
    };
  }
  const u = gU32();
  const f = gF32();
  const modeIdx = wasm.get_mode();
  return {
    ready: true,
    studio: "web_crypto_wire",
    studio_id: 72,
    mode: modeIdx,
    mode_name: MODES[modeIdx] || "asn1_x509",
    running: Boolean(u[G.RUN]),
    frame: u[G.FRAME],
    time: +f[G.TIME].toFixed(3),
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    base_ptr: basePtr,
    tel_ptr: telPtr,
    edges,
    reducedMotion,
    asn1_x509: safeJsonPtr(asnSnapPtr, u[G.ASN_SNAP_LEN]),
    cbor_cose: safeJsonPtr(cborSnapPtr, u[G.CBOR_SNAP_LEN]),
    aead_hkdf: safeJsonPtr(aeadSnapPtr, u[G.AEAD_SNAP_LEN]),
    ssh_wire: safeJsonPtr(sshSnapPtr, u[G.SSH_SNAP_LEN]),
  };
}

// ---- Live Armored Wire Dump Builder ----
function buildWireDump(mode) {
  const u = gU32();
  if (mode === 0) {
    const ok = u[G.ASN_PARSE_OK] !== 0;
    const pem = utf8(OFF.ASN_PEM, u[G.ASN_PEM_LEN]).trim();
    const hdr = ok
      ? `# X.509v3 PEM (${u[G.ASN_PEM_LEN]}B · DER ${u[G.ASN_WIRE_LEN]}B)\n`
      : `# FAULT: ${ASN_ERRS[u[G.ASN_ERR_CODE]]} @ +${u[G.ASN_ERR_OFF]}\n`;
    return {
      title: "PEM CERTIFICATE",
      size: `${u[G.ASN_PEM_LEN]} B`,
      ok,
      text: hdr + (pem || "(empty PEM buffer)"),
    };
  }
  if (mode === 1) {
    const ok = u[G.CBOR_PARSE_OK] !== 0 && u[G.CBOR_CDE_EQ] !== 0;
    const wLen = clamp(u[G.CBOR_WIRE_LEN], 0, 96);
    const sigLen = clamp(u[G.CBOR_SIG_LEN], 0, 96);
    const fwdLen = clamp(u[G.CBOR_FWD_LEN], 0, 64);
    const revLen = clamp(u[G.CBOR_REV_LEN], 0, 64);
    const wire = gU8At(OFF.COSE_WIRE, wLen);
    const sig = gU8At(OFF.COSE_SIG, sigLen);
    const fwd = gU8At(OFF.CBOR_FWD, fwdLen);
    const rev = gU8At(OFF.CBOR_REV, revLen);
    const text = [
      `# COSE WIRE (${wLen}B · TAG ${u[G.CBOR_TAG]})`,
      hexChunk(wire, 12),
      "",
      `# CDE FWD (${fwdLen}B) vs REV (${revLen}B) [${u[G.CBOR_CDE_EQ] ? "MATCH" : "DIFF"}]`,
      `FWD: ${hexLine(fwd)}`,
      `REV: ${hexLine(rev)}`,
      "",
      `# ${(u[G.CBOR_KIND] & 1) === 0 ? "Sig_structure" : "MAC_structure"} (${sigLen}B)`,
      hexChunk(sig, 12),
    ].join("\n");
    return {
      title: "COSE WIRE HEX & CDE",
      size: `${wLen} B`,
      ok,
      text,
    };
  }
  if (mode === 2) {
    const ok = u[G.AEAD_OPEN_OK] !== 0;
    const expTag = gU8At(OFF.SCR_MAC_TAG, 16);
    const wireTag = gU8At(OFF.AEAD_TTAG, 16);
    const ctTamp = gU8At(OFF.AEAD_TCT, 32);
    const text = [
      `# HKDF-SHA256 EPOCH #${u[G.AEAD_EPOCH]} (secrets_redacted=true)`,
      `IKM/PRK/KEY: [REDACTED AT WASM BOUNDARY]`,
      `TAG_HASH:    ${hex32(u[G.AEAD_TAG_HASH])}`,
      "",
      `# EXPECTED POLY1305 TAG (16B)`,
      hexLine(expTag),
      "",
      `# RECEIVED WIRE TAG (16B · ct_eq=${u[G.AEAD_CT_EQ] ? 1 : 0})`,
      hexLine(wireTag),
      "",
      `# WIRE CIPHERTEXT [0..31]`,
      hexChunk(ctTamp, 8),
    ].join("\n");
    return {
      title: "HKDF & POLY1305 TAGS",
      size: `${u[G.AEAD_CT_LEN]} B CT`,
      ok,
      text,
    };
  }
  const ok = u[G.SSH_PARSE_OK] !== 0;
  const fp = utf8(OFF.SSH_FP, u[G.SSH_FP_LEN]);
  const pub = utf8(OFF.SSH_PUBLINE, u[G.SSH_PUBLINE_LEN]);
  const armor = utf8(OFF.SSH_ARMOR, u[G.SSH_ARMOR_LEN]).trim();
  const text = [
    `# FINGERPRINT (KEY #${(u[G.SSH_KEY_IDX] % 3) + 1})`,
    fp,
    "",
    `# AUTHORIZED_KEYS`,
    pub,
    "",
    armor,
  ].join("\n");
  return {
    title: "SSHSIG ARMOR & FP",
    size: `${u[G.SSH_ARMOR_LEN]} B`,
    ok,
    text,
  };
}

// ---- Notice & Focus Helpers ----
function notice(text = "", ms = 3200) {
  const el = $("notice");
  if (!el) return;
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function wakeClean() {
  if (typeof document === "undefined" || !document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1400);
}

function setClean(on) {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("clean", on);
  const btn = $("clean");
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Show controls (F)" : "Focus / Clean view (F)";
  }
  wakeClean();
  render(0.016);
}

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
    }),
  );
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  const idx = Number(val) | 0;
  if (mode === 0) { selectedAsnNode = -1; selectedAsnByte = -1; wasm.asn_action(1, idx); }
  else if (mode === 1) { selectedCborSec = -1; selectedCborByte = -1; wasm.cbor_action(2, idx); }
  else if (mode === 2) wasm.aead_action(3, idx);
  else { selectedSshField = -1; wasm.ssh_action(1, idx); }
  syncUi();
  render(0.016);
}

function setIcon(btnId, symbol) {
  const use = $(btnId)?.querySelector("use");
  if (use) use.setAttribute("href", `#i-${symbol}`);
}

function setOut(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = tone;
}

function setEngCell(id, text, tone = "") {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `eng-v${tone ? ` ${tone}` : ""}`;
}

// ---- DOM & Telemetry Sync ----
function syncUi() {
  if (!wasm || typeof document === "undefined") return;
  const u = gU32();
  const f = gF32();
  const mode = wasm.get_mode();
  currentMode = mode;
  const running = u[G.RUN] !== 0 && !reducedMotion;

  for (let i = 0; i < 4; i++) {
    const tab = $(`mode-${i}`);
    if (tab) {
      const active = i === mode;
      tab.setAttribute("aria-current", String(active));
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("is-active", active);
    }
    const fBank = $(`fault-${i}`);
    if (fBank) fBank.hidden = i !== mode;
    const cPanel = $(`ctrl-${i}`);
    if (cPanel) cPanel.hidden = i !== mode;
  }

  populatePresetSelect(mode);
  const sel = $("preset");
  if (sel) {
    const val = mode === 0 ? u[G.ASN_PROFILE] % 3
      : mode === 1 ? u[G.CBOR_ALG] % 3
        : mode === 2 ? u[G.AEAD_PROFILE] % 3
          : u[G.SSH_NS] % 3;
    sel.value = String(val);
  }

  const playBtn = $("play");
  if (playBtn) {
    const label = running ? "Pause" : "Play";
    setIcon("play", running ? "pause" : "play");
    playBtn.setAttribute("aria-label", label);
    playBtn.title = `${label} (Space)`;
  }

  const clockEl = $("clock");
  if (clockEl) clockEl.textContent = formatClock(f[G.TIME]);

  const metaKb = Math.max(1, Math.round(wasmBytes / 1024));
  if ($("capture-rate")) $("capture-rate").textContent = `WASM #72 · ${importCount} IMP · ${metaKb} KB`;
  if ($("help-wasm")) $("help-wasm").textContent = `web_crypto_wire.wasm · ${importCount} IMP · ${metaKb} KB`;

  // Cross-engine 4-cell footer status
  const asnOk = u[G.ASN_PARSE_OK] !== 0;
  const cborOk = u[G.CBOR_PARSE_OK] !== 0 && u[G.CBOR_CDE_EQ] !== 0;
  const aeadOk = u[G.AEAD_OPEN_OK] !== 0;
  const sshOk = u[G.SSH_PARSE_OK] !== 0;
  const sshCs = u[G.SSH_CERT_STAT] % 3;

  setEngCell("f-asn", asnOk ? `DER ${u[G.ASN_WIRE_LEN]}B` : `ERR @+${u[G.ASN_ERR_OFF]}`, asnOk ? "ok" : "fault");
  setEngCell("f-cbor", cborOk ? `TAG ${u[G.CBOR_TAG]}` : `ERR @+${u[G.CBOR_ERR_OFF]}`, cborOk ? "ok" : "fault");
  setEngCell("f-aead", aeadOk ? `EP#${u[G.AEAD_EPOCH]} OK` : "TAMPER", aeadOk ? "ok" : "fault");
  setEngCell("f-ssh", sshOk ? CERT_STATS[sshCs] : "SIG ERR", sshOk ? (sshCs === 0 ? "ok" : sshCs === 1 ? "warn" : "fault") : "fault");

  // Redact toggle state
  const redactBtn = $("btn-redact");
  if (redactBtn) {
    if (mode === 2) {
      redactBtn.setAttribute("aria-pressed", "true");
      redactBtn.disabled = true;
      redactBtn.title = "Secret key material is always redacted at the WASM boundary";
    } else {
      const redOn = mode === 0 ? u[G.ASN_REDACT] !== 0 : mode === 1 ? u[G.CBOR_REDACT] !== 0 : u[G.SSH_REDACT] !== 0;
      redactBtn.disabled = false;
      redactBtn.setAttribute("aria-pressed", String(redOn));
      redactBtn.title = "Toggle sensitive field redaction";
    }
  }

  const metric = $("hero-metric");
  const stamp = $("hero-stamp");
  const eyebrow = $("hero-eyebrow");
  const srcLabel = $("source-label");
  const detail = $("detail");
  const ctrlTag = $("ctrl-mode-tag");

  if (mode === 0) {
    const prof = u[G.ASN_PROFILE] % 3;
    const flt = u[G.ASN_FAULT] % 4;
    if (metric) metric.textContent = `DER ${u[G.ASN_WIRE_LEN]}B`;
    if (stamp) {
      stamp.textContent = asnOk ? "VERIFIED" : "REJECTED";
      stamp.dataset.tone = asnOk ? "ok" : "fault";
    }
    if (eyebrow) eyebrow.textContent = `01 / ASN.1 DER · ${ASN_PROFS[prof]} · X.509v3 FRAMING`;
    if (ctrlTag) ctrlTag.textContent = "ASN.1 / X.509";
    if (srcLabel) srcLabel.textContent = "ASN.1 DER TLV Tree & Hex Wire · Click Any TLV Node or Byte Cell to Highlight Span";

    const nodes = gU32At(OFF.ASN_NODES, clamp(u[G.ASN_NODE_CNT], 0, 64) * 4);
    const nIdx = selectedAsnNode >= 0 && selectedAsnNode < u[G.ASN_NODE_CNT] ? selectedAsnNode : 0;
    const tag = nodes[nIdx * 4] || 0x30;
    const off = nodes[nIdx * 4 + 2] || 0;
    const vlen = nodes[nIdx * 4 + 3] || 0;
    if (detail) {
      detail.textContent = selectedAsnByte >= 0
        ? `BYTE +${selectedAsnByte} · NODE #${nIdx} ${TAG_NAMES[tag] || "0x" + hexByte(tag)} (${vlen}B)`
        : `${ASN_PROFS[prof].toUpperCase()} · ${u[G.ASN_NODE_CNT]} TLV · NODE #${nIdx} +${off}`;
    }

    for (const b of all("[data-asn-fault]")) b.setAttribute("aria-pressed", String(Number(b.dataset.asnFault) === flt));
    for (const b of all("[data-asn-prof]")) b.setAttribute("aria-pressed", String(Number(b.dataset.asnProf) === prof));

    setOut("t-verdict", asnOk ? "STRICT DER OK" : `${ASN_ERRS[u[G.ASN_ERR_CODE]]} @+${u[G.ASN_ERR_OFF]}`, asnOk ? "ok" : "fault");
    setOut("t-policy", `${u[G.ASN_IS_CA] ? "CA=TRUE" : "CA=FALSE"} · ${u[G.ASN_REDACT] ? "REDACT" : "CLEAR"}`, "info");
    setOut("t-counters", `${u[G.ASN_OK_CNT]} OK / ${u[G.ASN_REJ_CNT]} REJ · ${u[G.ASN_NODE_CNT]} TLV`);
  } else if (mode === 1) {
    const kind = u[G.CBOR_KIND] & 1;
    const alg = u[G.CBOR_ALG] % 3;
    const flt = u[G.CBOR_FAULT] % 4;
    if (metric) metric.textContent = CBOR_KINDS[kind].toUpperCase();
    if (stamp) {
      stamp.textContent = cborOk ? "VERIFIED" : "REJECTED";
      stamp.dataset.tone = cborOk ? "ok" : "fault";
    }
    if (eyebrow) eyebrow.textContent = `02 / RFC 8949 CDE & COSE · ${CBOR_ALGS[alg]} · TAG ${u[G.CBOR_TAG]}`;
    if (ctrlTag) ctrlTag.textContent = "CBOR / COSE";
    if (srcLabel) srcLabel.textContent = "COSE 4-Tuple Envelope, CDE Proof & MT0..MT7 Tape · Click Any Section or Wire Byte";
    if (detail) {
      const secNames = ["PROTECTED", "UNPROTECTED", "PAYLOAD", kind === 0 ? "SIGNATURE" : "MAC TAG"];
      detail.textContent = selectedCborByte >= 0
        ? `BYTE +${selectedCborByte} · ${selectedCborSec >= 0 ? secNames[selectedCborSec] : "HEADER"} · TAG ${u[G.CBOR_TAG]}`
        : `${CBOR_KINDS[kind]} · ${u[G.CBOR_WIRE_LEN]}B WIRE · SIG_STRUCT ${u[G.CBOR_SIG_LEN]}B`;
    }

    for (const b of all("[data-cbor-fault]")) b.setAttribute("aria-pressed", String(Number(b.dataset.cborFault) === flt));
    for (const b of all("[data-cbor-kind]")) b.setAttribute("aria-pressed", String(Number(b.dataset.cborKind) === kind));
    for (const b of all("[data-cbor-alg]")) b.setAttribute("aria-pressed", String(Number(b.dataset.cborAlg) === alg));

    setOut("t-verdict", cborOk ? "CDE MATCH OK" : `${CBOR_ERRS[u[G.CBOR_ERR_CODE]]} @+${u[G.CBOR_ERR_OFF]}`, cborOk ? "ok" : "fault");
    setOut("t-policy", `TAG ${u[G.CBOR_TAG]} · ${CBOR_ALGS[alg]}`, "info");
    setOut("t-counters", `${u[G.CBOR_OK_CNT]} OK / ${u[G.CBOR_REJ_CNT]} REJ · ${u[G.CBOR_WIRE_LEN]}B`);
  } else if (mode === 2) {
    const prof = u[G.AEAD_PROFILE] % 3;
    const tamp = u[G.AEAD_TAMPER] % 5;
    const fbit = u[G.AEAD_FLIP_BIT] % 96;
    const ep = clamp(u[G.AEAD_EPOCH], 1, 99);
    if (metric) metric.textContent = aeadOk ? "AEAD SEAL OK" : "AUTH REJECT";
    if (stamp) {
      stamp.textContent = aeadOk ? "VERIFIED" : "TAMPERED";
      stamp.dataset.tone = aeadOk ? "ok" : "fault";
    }
    if (eyebrow) eyebrow.textContent = `03 / CHACHA20-POLY1305 & HKDF · EP#${ep} · H(CT) ${f[G.AEAD_ENTROPY].toFixed(3)} b/B`;
    if (ctrlTag) ctrlTag.textContent = "AEAD / HKDF";
    if (srcLabel) srcLabel.textContent = "ChaCha20 ARX Matrix, Shannon Entropy & 96-Bit Wire · Click Any Bit to Flip & Test Poly1305";
    if (detail) {
      detail.textContent = selectedAeadCell >= 0
        ? `ARX CELL w${selectedAeadCell} = 0x${(gU32At(OFF.SCR_CC_WORK, 16)[selectedAeadCell] >>> 0).toString(16).toUpperCase().padStart(8, "0")} · BIT #${fbit}`
        : `BIT #${String(fbit).padStart(2, "0")} · ${AEAD_TAMPERS[tamp].toUpperCase()} · ${u[G.AEAD_UNIQ]}/128 UNIQ`;
    }

    for (const b of all("[data-aead-tamper]")) b.setAttribute("aria-pressed", String(Number(b.dataset.aeadTamper) === tamp));
    for (const b of all("[data-aead-prof]")) b.setAttribute("aria-pressed", String(Number(b.dataset.aeadProf) === prof));

    if ($("aead-bit-val")) $("aead-bit-val").textContent = String(fbit).padStart(2, "0");
    if ($("aead-ep-val")) $("aead-ep-val").textContent = `#${String(ep).padStart(2, "0")}`;
    if ($("aead-bit-down")) $("aead-bit-down").disabled = fbit <= 0;
    if ($("aead-bit-up")) $("aead-bit-up").disabled = fbit >= 95;
    if ($("aead-ep-down")) $("aead-ep-down").disabled = ep <= 1;
    if ($("aead-ep-up")) $("aead-ep-up").disabled = ep >= 99;

    setOut("t-verdict", aeadOk ? "POLY1305 OK (ct_eq)" : `REJECT (${AEAD_TAMPERS[tamp]})`, aeadOk ? "ok" : "fault");
    setOut("t-policy", `EP #${ep} · H=${f[G.AEAD_ENTROPY].toFixed(3)} b/B`, "info");
    setOut("t-counters", `${u[G.AEAD_SEAL_CNT]} SEAL / ${u[G.AEAD_FAIL_CNT]} FAIL`);
  } else {
    const ns = u[G.SSH_NS] % 3;
    const flt = u[G.SSH_FAULT] % 4;
    const hr = Math.round(f[G.SSH_NOW_HR]);
    const kidx = u[G.SSH_KEY_IDX] % 3;
    if (metric) metric.textContent = sshOk ? "SSHSIG OK" : "SSHSIG ERR";
    if (stamp) {
      if (!sshOk) { stamp.textContent = "REJECTED"; stamp.dataset.tone = "fault"; }
      else if (sshCs === 0) { stamp.textContent = "VERIFIED"; stamp.dataset.tone = "ok"; }
      else if (sshCs === 1) { stamp.textContent = "NOT YET VALID"; stamp.dataset.tone = "warn"; }
      else { stamp.textContent = "EXPIRED"; stamp.dataset.tone = "fault"; }
    }
    if (eyebrow) eyebrow.textContent = `04 / OPENSSH SSHSIG v1 & CERT-V01 · ns=${SSH_NS[ns]} · CHECK ${hr >= 0 ? "+" : ""}${hr}h`;
    if (ctrlTag) ctrlTag.textContent = "SSH / SSHSIG";
    if (srcLabel) srcLabel.textContent = "SSHSIG Wire Dissector & Cert-v01 Timeline · Click Field Frames or Drag NOW Reticle [-12h..+84h]";
    if (detail) {
      detail.textContent = `KEY #${kidx + 1} · ns=${SSH_NS[ns]} · CERT ${CERT_STATS[sshCs]} (${hr >= 0 ? "+" : ""}${hr}h)`;
    }

    for (const b of all("[data-ssh-fault]")) b.setAttribute("aria-pressed", String(Number(b.dataset.sshFault) === flt));
    for (const b of all("[data-ssh-ns]")) b.setAttribute("aria-pressed", String(Number(b.dataset.sshNs) === ns));

    if ($("ssh-hr-val")) $("ssh-hr-val").textContent = `${hr >= 0 ? "+" : ""}${hr}h`;
    if ($("ssh-key-val")) $("ssh-key-val").textContent = `#${kidx + 1}`;
    if ($("ssh-hr-down")) $("ssh-hr-down").disabled = hr <= -12;
    if ($("ssh-hr-up")) $("ssh-hr-up").disabled = hr >= 84;
    if ($("ssh-key-down")) $("ssh-key-down").disabled = kidx <= 0;
    if ($("ssh-key-up")) $("ssh-key-up").disabled = kidx >= 2;

    setOut("t-verdict", sshOk ? `SSHSIG OK · ${CERT_STATS[sshCs]}` : SSH_ERRS[u[G.SSH_ERR_CODE]], sshOk && sshCs === 0 ? "ok" : sshOk && sshCs === 1 ? "warn" : "fault");
    setOut("t-policy", `ns=${SSH_NS[ns]} · KEY #${kidx + 1} · ${u[G.SSH_REDACT] ? "REDACT" : "CLEAR"}`, "info");
    setOut("t-counters", `${u[G.SSH_OK_CNT]} OK / ${u[G.SSH_REJ_CNT]} REJ · ${u[G.SSH_SIGBLOB_LEN]}B`);
  }

  setOut("t-hash", hex32(wasm.get_hash()));

  // Update live armored wire dump only when content changes (preserves scroll/selection)
  const dump = buildWireDump(mode);
  if ($("dump-title")) $("dump-title").textContent = dump.title;
  if ($("tel-size")) $("tel-size").textContent = dump.size;
  const dumpEl = $("wire-dump");
  if (dumpEl && dump.text !== lastDumpText) {
    lastDumpText = dump.text;
    dumpEl.textContent = dump.text;
    dumpEl.className = dump.ok ? "is-ok" : "is-fault";
  }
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

function render(dt = 0.016) {
  if (!wasm || typeof document === "undefined") return;
  const scoped = sizeCanvas($("scope"));
  if (!scoped) return;

  const mode = wasm.get_mode();
  currentMode = mode;

  if (mode === 0) lastHit = drawAsn1Stage(scoped.ctx, scoped.w, scoped.h, buildAsnState(true));
  else if (mode === 1) lastHit = drawCborStage(scoped.ctx, scoped.w, scoped.h, buildCborState(true));
  else if (mode === 2) lastHit = drawAeadStage(scoped.ctx, scoped.w, scoped.h, buildAeadState(true));
  else lastHit = drawSshStage(scoped.ctx, scoped.w, scoped.h, buildSshState(true));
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
      const prevHash = wasm.get_hash();
      wasm.step_studio(dt);
      if (wasm.get_hash() !== prevHash || (++clockFrame % 4) === 0) syncUi();
    }
    render(dt);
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
  const ok = wasm.set_param(pid, Number(value)) !== 0;
  syncUi();
  render(0.016);
  return ok;
}

function setMode(m) {
  const idx = typeof m === "number"
    ? clamp(Math.round(m), 0, 3)
    : /^\d+$/.test(String(m || "").trim())
      ? clamp(Number(m), 0, 3)
      : Math.max(0, MODES.indexOf(String(m || "").toLowerCase()));
  currentMode = idx;
  draggingTimeline = false;
  if (!wasm) return idx;
  const out = wasm.set_mode(idx);
  currentMode = out;
  syncUi();
  render(0.016);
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
  render(0.016);
  return h;
}

function runAction(domain, act, arg = 0) {
  if (!wasm) return null;
  const a = Number(act);
  const v = Number(arg || 0);
  if (domain === "asn1_x509" || domain === "asn") {
    if (a === 1 || a === 4) { selectedAsnNode = -1; selectedAsnByte = -1; }
    wasm.asn_action(a, v);
  } else if (domain === "cbor_cose" || domain === "cbor") {
    if (a === 1 || a === 5) { selectedCborSec = -1; selectedCborByte = -1; }
    wasm.cbor_action(a, v);
  } else if (domain === "aead_hkdf" || domain === "aead") {
    wasm.aead_action(a, v);
  } else if (domain === "ssh_wire" || domain === "ssh") {
    if (a === 1 || a === 5) selectedSshField = -1;
    wasm.ssh_action(a, v);
  }
  syncUi();
  render(0.016);
  return snapshot();
}

function resetStudio() {
  if (!wasm) return;
  const keepMode = wasm.get_mode();
  wasm.init_studio(7200);
  wasm.set_mode(keepMode);
  if (reducedMotion) wasm.set_run(0);
  selectedAsnNode = -1;
  selectedAsnByte = -1;
  selectedCborSec = -1;
  selectedCborByte = -1;
  selectedAeadCell = -1;
  selectedSshField = -1;
  draggingTimeline = false;
  syncUi();
  render(0.016);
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
  render(0.016);
  return snapshot();
}

function callTool(name, args) {
  return callMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args || {} } });
}

function callMcp(reqInput) {
  if (!wasm) return { jsonrpc: "2.0", id: null, error: { code: -32000, message: "WASM initializing" } };
  let req;
  try { req = typeof reqInput === "string" ? JSON.parse(reqInput) : reqInput; }
  catch { return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  const id = req.id === undefined ? 1 : req.id;
  const method = req.method || "";
  let result;
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    result = { protocolVersion: "2024-11-05", serverInfo: { name: "web_crypto_wire", version: "0.3.0" }, capabilities: { tools: {} } };
  } else if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    const p = req.params || {};
    const name = p.name || "";
    const a = p.arguments || {};
    if (name === "get_state") {
      wasm.mcp_exec(6, 0, 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "set_mode") {
      setMode(a.mode !== undefined ? a.mode : 0);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "asn_action") {
      wasm.asn_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "cbor_action") {
      wasm.cbor_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "aead_action") {
      wasm.aead_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "ssh_action") {
      wasm.ssh_action(Number(a.act || 1), Number(a.arg || 0));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "set_param") {
      const pid = resolveParamId(a.pid !== undefined ? a.pid : a.id);
      const val = Number(a.val !== undefined ? a.val : a.value);
      if (pid >= 0) wasm.set_param(pid, val);
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "step") {
      step(Number(a.dt || 0.02));
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else if (name === "reset") {
      resetStudio();
      result = { content: [{ type: "text", text: JSON.stringify(snapshot(), null, 2) }] };
    } else {
      wasm.mcp_exec(6, 0, 0);
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }
  } else {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
  }
  syncUi();
  render(0.016);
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
  wasm.init_studio(7200);
  basePtr = wasm.get_base_ptr();
  telPtr = wasm.get_tel_ptr();
  asnSnapPtr = wasm.get_asn_snap_ptr();
  cborSnapPtr = wasm.get_cbor_snap_ptr();
  aeadSnapPtr = wasm.get_aead_snap_ptr();
  sshSnapPtr = wasm.get_ssh_snap_ptr();
  mcpApi.exports = wasm;
  return snapshot();
}

// ---- Direct Interactive Canvas Gestures ----
function inRect(x, y, r, padY = 0) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y - padY && y <= r.y + r.h + padY);
}

function scrubSshTimelineFromX(x) {
  if (!wasm || !lastHit || !lastHit.timelineRect) return;
  const r = lastHit.timelineRect;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  const minHr = Number.isFinite(r.minHr) ? r.minHr : -12;
  const maxHr = Number.isFinite(r.maxHr) ? r.maxHr : 84;
  const hr = Math.round(minHr + frac * (maxHr - minHr));
  if (hr !== Math.round(gF32()[G.SSH_NOW_HR])) {
    wasm.set_param(33, hr);
    syncUi();
  }
}

function updateScopeCursor(x, y) {
  const sc = $("scope");
  if (!sc || !lastHit) return;
  let ptrHover = false;
  let ewHover = false;

  if (currentMode === 0) {
    if ((lastHit.tlvHits && lastHit.tlvHits.some((t) => inRect(x, y, t))) ||
        (lastHit.hexHits && lastHit.hexHits.some((b) => inRect(x, y, b)))) ptrHover = true;
  } else if (currentMode === 1) {
    if ((lastHit.secHits && lastHit.secHits.some((s) => inRect(x, y, s))) ||
        (lastHit.byteHits && lastHit.byteHits.some((b) => inRect(x, y, b)))) ptrHover = true;
  } else if (currentMode === 2) {
    if ((lastHit.bitHits && lastHit.bitHits.some((b) => inRect(x, y, b))) ||
        (lastHit.cellHits && lastHit.cellHits.some((c) => inRect(x, y, c)))) ptrHover = true;
  } else if (currentMode === 3) {
    if (inRect(x, y, lastHit.timelineRect, 10)) ewHover = true;
    else if (lastHit.fieldHits && lastHit.fieldHits.some((f) => inRect(x, y, f))) ptrHover = true;
  }

  sc.classList.toggle("is-grabbing", draggingTimeline);
  sc.classList.toggle("is-ew", !draggingTimeline && ewHover);
  sc.classList.toggle("is-pointer", !draggingTimeline && !ewHover && ptrHover);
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
    if (draggingTimeline && currentMode === 3) {
      scrubSshTimelineFromX(pointer.x);
    }
    updateScopeCursor(pointer.x, pointer.y);
    render(0.016);
  });

  const stopDrag = () => {
    if (draggingTimeline) {
      draggingTimeline = false;
      updateScopeCursor(pointer.x, pointer.y);
      render(0.016);
    }
  };
  sc.addEventListener("pointerup", stopDrag);
  sc.addEventListener("pointercancel", stopDrag);
  sc.addEventListener("pointerleave", () => {
    if (!draggingTimeline) {
      pointer.inside = false;
      pointer.x = -999;
      pointer.y = -999;
      updateScopeCursor(-999, -999);
      render(0.016);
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
      const hitTlv = Array.isArray(lastHit.tlvHits) && lastHit.tlvHits.find((t) => inRect(x, y, t));
      if (hitTlv) {
        selectedAsnNode = hitTlv.idx;
        selectedAsnByte = hitTlv.off;
        syncUi();
        render(0.016);
        return;
      }
      const hitHex = Array.isArray(lastHit.hexHits) && lastHit.hexHits.find((b) => inRect(x, y, b));
      if (hitHex) {
        selectedAsnByte = hitHex.idx;
        const u = gU32();
        const wireLen = clamp(u[G.ASN_WIRE_LEN], 1, 256);
        const nodeCnt = clamp(u[G.ASN_NODE_CNT], 0, 64);
        selectedAsnNode = findAsnNodeForByte(hitHex.idx, gU8At(OFF.ASN_WIRE, wireLen), wireLen, gU32At(OFF.ASN_NODES, nodeCnt * 4), nodeCnt);
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 1) {
      const hitSec = Array.isArray(lastHit.secHits) && lastHit.secHits.find((s) => inRect(x, y, s));
      if (hitSec) {
        selectedCborSec = hitSec.idx;
        selectedCborByte = -1;
        syncUi();
        render(0.016);
        return;
      }
      const hitByte = Array.isArray(lastHit.byteHits) && lastHit.byteHits.find((b) => inRect(x, y, b));
      if (hitByte) {
        selectedCborByte = hitByte.idx;
        selectedCborSec = hitByte.idx < 2 ? -1 : hitByte.idx < 6 ? 0 : hitByte.idx < 19 ? 1 : hitByte.idx < 35 ? 2 : 3;
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 2) {
      const hitBit = Array.isArray(lastHit.bitHits) && lastHit.bitHits.find((b) => inRect(x, y, b));
      if (hitBit) {
        const u = gU32();
        const curTamp = u[G.AEAD_TAMPER] % 5;
        const curBit = u[G.AEAD_FLIP_BIT] % 96;
        if (curTamp === 0) {
          wasm.set_param(22, hitBit.bit);
          wasm.aead_action(1, 1);
        } else if (curTamp === 1 && curBit === hitBit.bit) {
          wasm.aead_action(1, 0);
        } else {
          wasm.set_param(22, hitBit.bit);
        }
        syncUi();
        render(0.016);
        return;
      }
      const hitCell = Array.isArray(lastHit.cellHits) && lastHit.cellHits.find((c) => inRect(x, y, c));
      if (hitCell) {
        selectedAeadCell = selectedAeadCell === hitCell.idx ? -1 : hitCell.idx;
        syncUi();
        render(0.016);
      }
    } else if (currentMode === 3) {
      if (inRect(x, y, lastHit.timelineRect, 10)) {
        draggingTimeline = true;
        sc.setPointerCapture?.(e.pointerId);
        scrubSshTimelineFromX(x);
        updateScopeCursor(x, y);
        render(0.016);
        return;
      }
      const hitFld = Array.isArray(lastHit.fieldHits) && lastHit.fieldHits.find((f) => inRect(x, y, f));
      if (hitFld) {
        selectedSshField = hitFld.idx;
        syncUi();
        render(0.016);
      }
    }
  });
}

// ---- Export Plate PNG (1280x800) & Wire Telemetry JSON ----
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
  const w = 1280, h = 800, headH = 84;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const g = off.getContext("2d", { alpha: false });
  g.fillStyle = PAL.bed;
  g.fillRect(0, 0, w, h);

  g.fillStyle = PAL.ink;
  g.font = '600 16px "IBM Plex Sans Condensed", sans-serif';
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText("BLOODMAGIC · CRYPTO WIRE", 22, 14);

  g.fillStyle = PAL.muted;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.fillText($("hero-eyebrow")?.textContent || "", 22, 36);

  g.fillStyle = PAL.ink;
  g.font = '600 28px "IBM Plex Sans Condensed", sans-serif';
  g.fillText($("hero-metric")?.textContent || "", 22, 50);

  g.fillStyle = PAL.signal;
  g.font = '400 11px "JetBrains Mono", monospace';
  g.textAlign = "right";
  g.fillText($("hero-stamp")?.textContent || "", w - 22, 18);
  g.fillStyle = PAL.muted;
  g.fillText($("t-verdict")?.textContent || "", w - 22, 38);
  g.fillText(`HASH ${$("t-hash")?.textContent || ""}`, w - 22, 56);

  g.strokeStyle = PAL.rule;
  g.beginPath();
  g.moveTo(0, headH - 0.5);
  g.lineTo(w, headH - 0.5);
  g.stroke();

  g.save();
  g.translate(0, headH);
  const sh = h - headH;
  const mode = wasm.get_mode();
  if (mode === 0) drawAsn1Stage(g, w, sh, buildAsnState(false));
  else if (mode === 1) drawCborStage(g, w, sh, buildCborState(false));
  else if (mode === 2) drawAeadStage(g, w, sh, buildAeadState(false));
  else drawSshStage(g, w, sh, buildSshState(false));
  g.restore();

  const blob = await new Promise((resolve) => off.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  downloadBlob(blob, `crypto-wire-stage-0${mode + 1}.png`);
}

async function copyTextOrDownload(text, filename, copiedMsg, downloadedMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return copiedMsg;
  }
  downloadBlob(new Blob([text], { type: "text/plain" }), filename);
  return downloadedMsg;
}

async function copyWireTelemetryJson() {
  const payload = JSON.stringify({
    studio: "BloodMagic CRYPTO WIRE",
    exportedAt: new Date().toISOString(),
    telemetry: snapshot(),
  }, null, 2);
  return copyTextOrDownload(
    payload,
    "crypto-wire-telemetry.json",
    "Wire telemetry JSON copied to clipboard.",
    "Clipboard unavailable — downloaded wire telemetry JSON.",
  );
}

// ---- Bind All Controls & Keyboard Shortcuts ----
function bindControls() {
  for (const b of all("[data-mode]")) {
    b.addEventListener("click", () => setMode(Number(b.dataset.mode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("reset")?.addEventListener("click", resetStudio);
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));

  $("btn-redact")?.addEventListener("click", () => {
    if (!wasm) return;
    if (currentMode === 0) runAction("asn1_x509", 3, 0);
    else if (currentMode === 1) runAction("cbor_cose", 4, 0);
    else if (currentMode === 3) runAction("ssh_wire", 3, 0);
  });

  $("copy-wire")?.addEventListener("click", async () => {
    try {
      const msg = await copyTextOrDownload(
        lastDumpText || $("wire-dump")?.textContent || "",
        `crypto-wire-${MODES[currentMode]}.txt`,
        "Copied armored wire payload to clipboard.",
        "Clipboard unavailable — downloaded wire payload.",
      );
      notice(msg);
    } catch (e) {
      notice(`Copy failed: ${e.message}`);
    }
  });

  // Export dialog
  $("save")?.addEventListener("click", () => {
    const note = $("export-note");
    if (note) note.textContent = "Exports reflect the active protocol analyzer, wire framing state, and fault-injection verdict.";
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 protocol plate PNG.");
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const msg = await copyWireTelemetryJson();
      $("export")?.close();
      notice(msg);
    } catch (e) {
      if ($("export-note")) $("export-note").textContent = e.message;
    }
  });

  // Inline Ribbon Fault-Injection Switchboards
  for (const b of all("[data-asn-fault]")) {
    b.addEventListener("click", () => runAction("asn1_x509", 2, Number(b.dataset.asnFault)));
  }
  for (const b of all("[data-cbor-fault]")) {
    b.addEventListener("click", () => runAction("cbor_cose", 3, Number(b.dataset.cborFault)));
  }
  for (const b of all("[data-aead-tamper]")) {
    b.addEventListener("click", () => runAction("aead_hkdf", 1, Number(b.dataset.aeadTamper)));
  }
  for (const b of all("[data-ssh-fault]")) {
    b.addEventListener("click", () => runAction("ssh_wire", 2, Number(b.dataset.sshFault)));
  }

  // Dissector Mode 0: ASN.1 / X.509
  for (const b of all("[data-asn-prof]")) {
    b.addEventListener("click", () => runAction("asn1_x509", 1, Number(b.dataset.asnProf)));
  }
  $("asn-reset")?.addEventListener("click", () => runAction("asn1_x509", 4, 0));

  // Dissector Mode 1: CBOR / COSE
  for (const b of all("[data-cbor-kind]")) {
    b.addEventListener("click", () => runAction("cbor_cose", 1, Number(b.dataset.cborKind)));
  }
  for (const b of all("[data-cbor-alg]")) {
    b.addEventListener("click", () => runAction("cbor_cose", 2, Number(b.dataset.cborAlg)));
  }
  $("cbor-reset")?.addEventListener("click", () => runAction("cbor_cose", 5, 0));

  // Dissector Mode 2: AEAD / HKDF
  for (const b of all("[data-aead-prof]")) {
    b.addEventListener("click", () => runAction("aead_hkdf", 3, Number(b.dataset.aeadProf)));
  }
  $("aead-bit-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(22, clamp((gU32()[G.AEAD_FLIP_BIT] % 96) - 1, 0, 95));
  });
  $("aead-bit-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(22, clamp((gU32()[G.AEAD_FLIP_BIT] % 96) + 1, 0, 95));
  });
  $("aead-ep-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(gU32()[G.AEAD_EPOCH] - 1, 1, 99));
  });
  $("aead-ep-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(23, clamp(gU32()[G.AEAD_EPOCH] + 1, 1, 99));
  });
  $("aead-rotate")?.addEventListener("click", () => runAction("aead_hkdf", 2, 0));
  $("aead-reset")?.addEventListener("click", () => runAction("aead_hkdf", 4, 0));

  // Dissector Mode 3: SSH / SSHSIG
  for (const b of all("[data-ssh-ns]")) {
    b.addEventListener("click", () => runAction("ssh_wire", 1, Number(b.dataset.sshNs)));
  }
  $("ssh-hr-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(Math.round(gF32()[G.SSH_NOW_HR]) - 4, -12, 84));
  });
  $("ssh-hr-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(33, clamp(Math.round(gF32()[G.SSH_NOW_HR]) + 4, -12, 84));
  });
  $("ssh-key-down")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(34, clamp((gU32()[G.SSH_KEY_IDX] % 3) - 1, 0, 2));
  });
  $("ssh-key-up")?.addEventListener("click", () => {
    if (!wasm) return;
    setParam(34, clamp((gU32()[G.SSH_KEY_IDX] % 3) + 1, 0, 2));
  });
  $("ssh-rotate")?.addEventListener("click", () => runAction("ssh_wire", 4, 0));
  $("ssh-reset")?.addEventListener("click", () => runAction("ssh_wire", 5, 0));

  // Transport Bar
  $("play")?.addEventListener("click", () => dispatch("toggle_run"));
  $("step-btn")?.addEventListener("click", () => step(0.05));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a,pre") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); setMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); dispatch("toggle_run"); }
    else if (k === ".") { e.preventDefault(); step(0.05); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "f") { e.preventDefault(); $("clean")?.click(); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => {
    setReducedMotion(ui.reduced);
  });
  new ResizeObserver(() => render(0.016)).observe($("stage"));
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
  init_studio: (s) => { if (!wasm) return 0; const r = wasm.init_studio(Number(s || 7200)); syncUi(); render(0.016); return r; },
  step_studio: (dt) => { if (!wasm) return 0; const r = wasm.step_studio(Number(dt || 0.016)); syncUi(); render(0.016); return r; },
  asn_action: (a, arg) => { if (!wasm) return 0; const r = wasm.asn_action(Number(a), Number(arg || 0)); syncUi(); render(0.016); return r; },
  cbor_action: (a, arg) => { if (!wasm) return 0; const r = wasm.cbor_action(Number(a), Number(arg || 0)); syncUi(); render(0.016); return r; },
  aead_action: (a, arg) => { if (!wasm) return 0; const r = wasm.aead_action(Number(a), Number(arg || 0)); syncUi(); render(0.016); return r; },
  ssh_action: (a, arg) => { if (!wasm) return 0; const r = wasm.ssh_action(Number(a), Number(arg || 0)); syncUi(); render(0.016); return r; },
  set_mode: (m) => setMode(Number(m)),
  set_run: (r) => { if (!wasm) return 0; const v = wasm.set_run(Number(r)); syncUi(); render(0.016); return v; },
  set_param: (pid, val) => { if (!wasm) return 0; const v = wasm.set_param(Number(pid), Number(val)); syncUi(); render(0.016); return v; },
  mcp_exec: (op, arg, val) => { if (!wasm) return 0; const v = wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0)); syncUi(); render(0.016); return v; },
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
  get_tel_ptr: () => telPtr,
  get_asn_snap_ptr: () => asnSnapPtr,
  get_cbor_snap_ptr: () => cborSnapPtr,
  get_aead_snap_ptr: () => aeadSnapPtr,
  get_ssh_snap_ptr: () => sshSnapPtr,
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
  mcpTools: () => ({ app: "web_crypto_wire", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__BLOODMAGIC_MCP__ = mcpApi;
  window.__bloodmagic = mcpApi;
}

export { mcpApi, attachWasm, snapshot };

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  if (qs.get("reduced") === "1" || ui.reduced) reducedMotion = true;

  const [wasmBuf] = await Promise.all([
    fetch("./web_crypto_wire.wasm").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching web_crypto_wire.wasm`);
      return r.arrayBuffer();
    }),
    ui.loadFonts(),
  ]);

  attachWasm(wasmBuf);

  const initialMode = ui.initialMode(4);
  wasm.set_mode(initialMode);
  currentMode = initialMode;

  bindControls();

  if (qs.get("clean") === "1") setClean(true);
  if (reducedMotion || qs.get("still") === "1") wasm.set_run(0);

  ready = true;
  syncUi();
  render(0.016);
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`WASM boot failed: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
