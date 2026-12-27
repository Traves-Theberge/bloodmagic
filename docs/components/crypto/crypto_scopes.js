// SPDX-License-Identifier: MIT
// PostIndustrial Canvas 2D Cryptography & Wire Protocol Visualization Scopes (0px square plates, flat crisp optics)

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

const ASN_PROFS = ["Leaf Ed25519", "Root P-256 CA", "TLS RSA-256"];
const ASN_ERRS = ["OK", "INDEFINITE_BER_LENGTH", "NON_MINIMAL_LENGTH", "TRUNCATED_TLV", "NON_CANONICAL_INTEGER"];
const ASN_TAG_NAMES = {
  0x01: "BOOLEAN",
  0x02: "INTEGER",
  0x03: "BIT_STRING",
  0x04: "OCTET_STR",
  0x05: "NULL",
  0x06: "OID",
  0x0c: "UTF8_STR",
  0x13: "PRINT_STR",
  0x17: "UTC_TIME",
  0x18: "GEN_TIME",
  0x30: "SEQUENCE",
  0x31: "SET",
  0xa0: "[0] VER",
  0xa3: "[3] EXTS",
};

const CBOR_KINDS = ["COSE_Sign1", "COSE_Mac0"];
const CBOR_ALGS = ["EdDSA (-8)", "ES256 (-7)", "HMAC-256"];
const CBOR_ERRS = ["OK", "INDEFINITE_LENGTH", "DUPLICATE_MAP_KEY", "NON_MINIMAL_INT", "TRUNCATED"];
const CBOR_MT_NAMES = ["MT0 UINT", "MT1 NINT", "MT2 BSTR", "MT3 TSTR", "MT4 ARR", "MT5 MAP", "MT6 TAG", "MT7 SIMP"];
const CBOR_MT_COLS = [PAL.info, PAL.secondary, PAL.ok, PAL.warn, PAL.signal, PAL.fault, PAL.ink, PAL.muted];

const AEAD_PROFS = ["Telemetry", "All-Zero", "ASCII Banner"];
const AEAD_TAMPERS = ["Clean", "CT 1b", "AAD 1b", "Tag 1b", "Nonce 1b"];
const AEAD_TAMPER_LONG = ["CLEAN (NO TAMPER)", "CIPHERTEXT 1-BIT FLIP", "AAD 1-BIT FLIP", "TAG 1-BIT FLIP", "NONCE 1-BIT FLIP"];

const SSH_NS = ["git", "file", "email"];
const SSH_ERRS = ["OK", "BAD_SSHSIG_MAGIC", "UNSUPPORTED_VERSION", "TRUNCATED"];
const SSH_CERT_STATS = ["VALID", "NOT_YET_VALID", "EXPIRED"];

const clamp = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
};
const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const px = (v) => Math.round(fin(v, 0)) + 0.5;
const hex2 = (b) => ((b & 0xff) >>> 0).toString(16).toUpperCase().padStart(2, "0");
const hex8 = (v) => ((v >>> 0).toString(16).toUpperCase().padStart(8, "0"));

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

  const narrow = w < 560;
  const label = narrow && compactTitle ? compactTitle : title;
  ctx.font = `600 ${narrow ? 10.5 : 11}px ${FONT_COND}`;
  const titleW = Math.ceil(ctx.measureText(label).width);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, label, Math.max(40, w - 18)), 10, hh * 0.5 + 0.5);

  let rx = w - 6;
  ctx.font = `600 ${narrow ? 8.2 : 9}px ${FONT_MONO}`;
  const minLeft = Math.min(w - 16, Math.max(titleW + 16, narrow ? 96 : 210));
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (!b || !b.text) continue;
    const tw = Math.ceil(ctx.measureText(b.text).width);
    const bw = tw + (narrow ? 8 : 10);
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
  const rx = Math.round(fin(x));
  const ry = Math.round(fin(y));
  const rw = Math.max(12, Math.round(fin(w, 12)));
  const rh = Math.max(12, Math.round(fin(h, 12)));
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
    if (rightText && rw >= 140) {
      ctx.font = `500 8.4px ${FONT_MONO}`;
      rightW = Math.ceil(ctx.measureText(rightText).width);
      if (rightW < rw * 0.52) drawRight = true;
    }
    if (title) {
      ctx.font = `600 9.4px ${FONT_COND}`;
      const maxTitleW = rw - 14 - (drawRight ? rightW + 10 : 0);
      ctx.fillStyle = PAL.secondary;
      ctx.textAlign = "left";
      ctx.fillText(fitText(ctx, title, maxTitleW), rx + 7, ry + th * 0.5 + 1);
    }
    if (drawRight) {
      ctx.font = `600 8.4px ${FONT_MONO}`;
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

function drawBadge(ctx, x, y, text, color = PAL.ink, bg = PAL.bed, border = PAL.rule, h = 14) {
  ctx.font = `600 8.2px ${FONT_MONO}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const bw = tw + 8;
  const rx = Math.round(fin(x));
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
  return bw;
}

function drawFaultBanner(ctx, x, y, w, h, text) {
  const rx = Math.round(fin(x));
  const ry = Math.round(fin(y));
  const rw = Math.max(12, Math.round(fin(w, 12)));
  const rh = Math.max(14, Math.round(fin(h, 16)));
  ctx.fillStyle = hexAlpha(PAL.fault, 0.16);
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = PAL.fault;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
  ctx.fillStyle = PAL.fault;
  ctx.fillRect(rx, ry, 3, rh);
  ctx.font = `600 8.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, text, rw - 14), rx + 8, ry + rh * 0.5 + 0.5);
}

function drawOrthoArrow(ctx, x1, y1, x2, y2, color = PAL.edge) {
  const ax1 = fin(x1);
  const ay1 = fin(y1);
  const ax2 = fin(x2);
  const ay2 = fin(y2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ax1, px(ay1));
  ctx.lineTo(ax2 - 4, px(ay2));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax2, ay2);
  ctx.lineTo(ax2 - 5, ay2 - 3);
  ctx.lineTo(ax2 - 5, ay2 + 3);
  ctx.closePath();
  ctx.fill();
}

function toBytes(src, fallback) {
  if (src instanceof Uint8Array) return src;
  if (Array.isArray(src)) return Uint8Array.from(src);
  if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  return fallback;
}

// ============================================================================
// STAGE 1: X.509 / ASN.1 DER STRUCTURAL TLV TREE & INTERACTIVE WIRE RIBBON
// ============================================================================
const DEFAULT_ASN_WIRE = Uint8Array.from([
  0x30, 0x5c, 0x30, 0x3e, 0xa0, 0x03, 0x02, 0x01, 0x02, 0x02, 0x04, 0x4b, 0x4d, 0x72, 0x01,
  0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x30, 0x0c, 0x31, 0x0a, 0x30, 0x08, 0x06, 0x03,
  0x55, 0x04, 0x03, 0x0c, 0x01, 0x41, 0x30, 0x16, 0x17, 0x0d, 0x32, 0x36, 0x30, 0x31, 0x30,
  0x31, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x5a, 0x17, 0x05, 0x32, 0x37, 0x30, 0x31, 0x5a,
  0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x09, 0x00, 0xa1, 0xb2, 0xc3, 0xd4, 0xe5,
  0xf6, 0x07, 0x18, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x09, 0x00, 0x99, 0x88,
  0x77, 0x66, 0x55, 0x44,
]);

const DEFAULT_ASN_NODES = [
  { tag: 0x30, depth: 0, off: 0, vlen: 92 },
  { tag: 0x30, depth: 1, off: 2, vlen: 62 },
  { tag: 0xa0, depth: 2, off: 4, vlen: 3 },
  { tag: 0x02, depth: 3, off: 6, vlen: 1 },
  { tag: 0x02, depth: 2, off: 9, vlen: 4 },
  { tag: 0x30, depth: 2, off: 15, vlen: 5 },
  { tag: 0x06, depth: 3, off: 17, vlen: 3 },
  { tag: 0x30, depth: 2, off: 22, vlen: 12 },
  { tag: 0x31, depth: 3, off: 24, vlen: 10 },
  { tag: 0x30, depth: 4, off: 26, vlen: 8 },
  { tag: 0x06, depth: 5, off: 28, vlen: 3 },
  { tag: 0x0c, depth: 5, off: 33, vlen: 1 },
  { tag: 0x30, depth: 2, off: 36, vlen: 22 },
  { tag: 0x17, depth: 3, off: 38, vlen: 13 },
  { tag: 0x30, depth: 2, off: 60, vlen: 5 },
  { tag: 0x03, depth: 2, off: 67, vlen: 9 },
  { tag: 0x30, depth: 1, off: 78, vlen: 5 },
  { tag: 0x03, depth: 1, off: 85, vlen: 9 },
];

function inferAsnFieldNote(node, idx, allNodes, profile, redact) {
  if (node.note || node.label) return String(node.note || node.label);
  const tag = node.tag;
  const d = node.depth;
  if (idx === 0 && tag === 0x30) return "Certificate";
  if (idx === 1 && tag === 0x30) return "tbsCertificate";
  if (tag === 0xa0) return "version [EXPLICIT 0]";
  if (tag === 0xa3) return "extensions [EXPLICIT 3]";
  if (tag === 0x02 && d >= 3 && idx <= 4) return "v3 (0x02)";
  if (tag === 0x02 && d === 2) return redact ? "serial [REDACTED]" : "serialNumber";
  if (tag === 0x06) {
    if (node.vlen === 3 && idx <= 8) return profile === 0 ? "Ed25519 (1.3.101.112)" : "sigAlg OID";
    if (node.vlen === 3) return "id-at-commonName";
    return "OID";
  }
  if (tag === 0x17 || tag === 0x18) return idx % 2 === 0 ? "notBefore (UTC)" : "notAfter (UTC)";
  if (tag === 0x0c || tag === 0x13) return redact ? "CN=[REDACTED]" : "commonName";
  if (tag === 0x01) return "cA=TRUE";
  if (tag === 0x03 && d === 1) return "signatureValue";
  if (tag === 0x03) return "subjectPublicKey";
  if (tag === 0x04) return "extnValue";
  if (tag === 0x30 && d === 1) return "signatureAlgorithm";
  if (tag === 0x31) return "RelativeDistinguishedName";
  if (tag === 0x30 && d === 2) {
    const prev = idx > 0 ? allNodes[idx - 1] : null;
    if (prev && prev.tag === 0x02) return "signatureAlg";
    return "fieldGroup";
  }
  return "";
}

function parseAsnNodes(state, wire, wireLen) {
  const raw = state.nodes;
  const out = [];
  if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === "object") {
    for (let i = 0; i < raw.length; i++) {
      const n = raw[i];
      const off = clamp(n.off ?? 0, 0, Math.max(0, wireLen - 1));
      const l0 = off + 1 < wireLen ? wire[off + 1] : 0;
      const hl = (l0 & 0x80) !== 0 && l0 !== 0x80 ? 2 + (l0 & 0x7f) : 2;
      const vlen = Math.max(0, Number(n.vlen ?? n.valLen ?? Math.max(0, (n.len ?? hl) - hl)) | 0);
      const totalLen = Math.max(1, Number(n.totalLen ?? n.len ?? hl + vlen) | 0);
      out.push({
        idx: i,
        tag: (n.tag ?? wire[off] ?? 0x30) & 0xff,
        depth: clamp(n.depth ?? 0, 0, 6) | 0,
        off,
        hl,
        vlen,
        len: Math.min(Math.max(1, wireLen - off), totalLen),
        note: n.note || n.label || "",
      });
    }
    return out;
  }
  if (raw && raw.length >= 4) {
    const cnt = clamp(state.nodeCnt ?? state.nodeCount ?? Math.floor(raw.length / 4), 0, Math.min(64, Math.floor(raw.length / 4))) | 0;
    for (let i = 0; i < cnt; i++) {
      const tag = (raw[i * 4] ?? 0) & 0xff;
      const depth = clamp(raw[i * 4 + 1] ?? 0, 0, 6) | 0;
      const off = clamp(raw[i * 4 + 2] ?? 0, 0, Math.max(0, wireLen - 1)) | 0;
      const vlen = Math.max(0, Number(raw[i * 4 + 3] ?? 0) | 0);
      const l0 = off + 1 < wireLen ? wire[off + 1] : 0;
      const hl = (l0 & 0x80) !== 0 && l0 !== 0x80 ? 2 + (l0 & 0x7f) : 2;
      const len = Math.max(1, Math.min(wireLen - off, hl + vlen));
      out.push({ idx: i, tag, depth, off, hl, vlen, len, note: "" });
    }
    return out;
  }
  for (let i = 0; i < DEFAULT_ASN_NODES.length; i++) {
    const n = DEFAULT_ASN_NODES[i];
    const off = Math.min(n.off, Math.max(0, wireLen - 1));
    const hl = 2;
    const len = Math.max(1, Math.min(wireLen - off, hl + n.vlen));
    out.push({ idx: i, tag: n.tag, depth: n.depth, off, hl, vlen: n.vlen, len, note: "" });
  }
  return out;
}

function classifyDerBytes(wire, wireLen, nodes) {
  const roles = new Array(wireLen).fill("val");
  const owner = new Int16Array(wireLen).fill(-1);
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.off >= wireLen) continue;
    const end = Math.min(wireLen, n.off + n.len);
    for (let k = n.off; k < end; k++) owner[k] = i;
    roles[n.off] = "tag";
    for (let k = n.off + 1; k < Math.min(wireLen, n.off + n.hl); k++) roles[k] = "len";
    if ((n.tag & 0x20) === 0) {
      for (let k = n.off + n.hl; k < end; k++) roles[k] = "val";
    }
  }
  return { roles, owner };
}

export function drawAsn1Stage(ctx, w, h, state = {}) {
  const s = state || {};
  const W = Math.max(240, Math.round(fin(w, 900)));
  const H = Math.max(240, Math.round(fin(h, 600)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(s);

  const profile = clamp(s.profile ?? 0, 0, 2) | 0;
  const fault = clamp(s.fault ?? 0, 0, 3) | 0;
  const redact = Boolean(s.redact);
  const parseOk = s.parseOk !== undefined ? (Number(s.parseOk) !== 0 && s.parseOk !== false) : fault === 0;
  const errCode = clamp(s.errCode ?? (parseOk ? 0 : fault === 1 ? 2 : fault === 2 ? 1 : 4), 0, 4) | 0;
  const rawWire = toBytes(s.wire || s.der, DEFAULT_ASN_WIRE);
  const wireLen = clamp(s.wireLen ?? s.derLen ?? rawWire.length, 1, Math.min(256, rawWire.length)) | 0;
  const errOff = clamp(s.errOff ?? (parseOk ? 0 : Math.min(wireLen - 1, 7)), 0, Math.max(0, wireLen - 1)) | 0;
  const nodes = parseAsnNodes(s, rawWire, wireLen);
  const { roles, owner } = classifyDerBytes(rawWire, wireLen, nodes);
  const snap = s.snap || {};

  // Determine fault node
  let faultNode = -1;
  if (!parseOk) {
    faultNode = errOff < owner.length ? owner[errOff] : -1;
    if (faultNode < 0 && nodes.length > 0) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        if (nodes[i].off <= errOff) {
          faultNode = i;
          break;
        }
      }
      if (faultNode < 0) faultNode = 0;
    }
  }

  // Resolve active TLV node and active byte from explicit state
  let activeByte = Number.isInteger(s.hoverByte) && s.hoverByte >= 0
    ? s.hoverByte
    : (Number.isInteger(s.selectedByte) && s.selectedByte >= 0 ? s.selectedByte : -1);
  let activeNode = Number.isInteger(s.hoverNode) && s.hoverNode >= 0
    ? s.hoverNode
    : (Number.isInteger(s.selectedNode) && s.selectedNode >= 0
      ? s.selectedNode
      : (Number.isInteger(s.activeNode) && s.activeNode >= 0 ? s.activeNode : -1));
  if (activeNode < 0 && activeByte >= 0 && activeByte < owner.length) {
    activeNode = owner[activeByte];
  }

  const tlvHits = [];
  const hexHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    "01 · ASN.1 DER / X.509v3 STRUCTURAL TLV & WIRE INSPECTOR",
    "01 ASN.1 DER",
    [
      { text: s.profileName || ASN_PROFS[profile], color: PAL.info, border: PAL.rule },
      { text: `${wireLen}B · ${nodes.length} TLV`, color: PAL.secondary, border: PAL.rule },
      {
        text: parseOk ? "STRICT DER OK" : `ERR @+${errOff}`,
        color: parseOk ? PAL.ok : PAL.fault,
        bg: hexAlpha(parseOk ? PAL.ok : PAL.fault, 0.12),
        border: parseOk ? PAL.ok : PAL.fault,
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * (narrow ? 0.52 : 0.55)) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(88, bodyH - topH - pad);

  const showSideInspector = W >= 760;
  const treeW = showSideInspector ? Math.round(bodyW * 0.72) - Math.round(pad * 0.5) : bodyW;
  const sideW = showSideInspector ? bodyW - treeW - pad : 0;
  const sideX = pad + treeW + pad;

  // Pre-compute geometry of bottom hex grid so pointer hit-testing works in a single pass
  const hexPlateBox = { x: pad, y: botY, w: bodyW, h: botH };
  const hexInnerX = hexPlateBox.x + 1;
  const hexInnerY = hexPlateBox.y + 20;
  const hexInnerW = Math.max(20, hexPlateBox.w - 2);
  const hexInnerH = Math.max(20, hexPlateBox.h - 21);

  const legendH = 18;
  const gutterW = narrow ? 0 : 34;
  const cols = narrow ? 8 : (W >= 1040 ? 20 : 16);
  const gridX = hexInnerX + 6 + gutterW;
  const gridY = hexInnerY + legendH + 4;
  const gridW = Math.max(60, hexInnerW - 12 - gutterW);
  const gridH = Math.max(24, hexInnerH - legendH - 10);
  const rowsNeeded = Math.max(1, Math.ceil(wireLen / cols));
  const maxRows = Math.max(2, Math.min(rowsNeeded, Math.floor(gridH / (narrow ? 16 : 18))));
  const cellStepX = gridW / cols;
  const cellW = Math.max(12, Math.floor(cellStepX) - 2);
  const cellStepY = gridH / maxRows;
  const cellH = clamp(Math.floor(cellStepY) - 2, 13, 22);
  const showBytes = Math.min(wireLen, cols * maxRows);

  // Pre-compute upper tree geometry for pointer hover resolution
  const treePlateBox = { x: pad, y: bodyY, w: treeW, h: topH };
  const treeInnerY = treePlateBox.y + 20;
  const treeInnerH = Math.max(20, treePlateBox.h - 21);
  const bannerH = parseOk ? 0 : 20;
  const listY = treeInnerY + 4 + (bannerH ? bannerH + 4 : 0);
  const listH = Math.max(24, treeInnerH - 8 - (bannerH ? bannerH + 4 : 0));
  const rowH = clamp(Math.floor(listH / Math.max(6, Math.min(nodes.length || 1, narrow ? 9 : 14))), narrow ? 16 : 17, 22);
  const maxVisibleNodes = Math.max(1, Math.min(nodes.length, Math.floor(listH / rowH)));

  if (ptr) {
    for (let i = 0; i < maxVisibleNodes; i++) {
      const ry = listY + i * rowH;
      if (inRect(ptr, { x: treePlateBox.x + 5, y: ry, w: treePlateBox.w - 10, h: rowH })) {
        activeNode = i;
        break;
      }
    }
    for (let i = 0; i < showBytes; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = Math.round(gridX + c * cellStepX);
      const cy = Math.round(gridY + r * cellStepY);
      if (inRect(ptr, { x: cx, y: cy, w: cellW, h: cellH })) {
        activeByte = i;
        if (i < owner.length && owner[i] >= 0) activeNode = owner[i];
        break;
      }
    }
  }

  if (activeNode < 0 && nodes.length > 0) {
    activeNode = !parseOk && faultNode >= 0 ? faultNode : 0;
  }

  let spanStart = -1;
  let spanEnd = -1;
  let spanHeaderEnd = -1;
  if (activeNode >= 0 && activeNode < nodes.length) {
    const an = nodes[activeNode];
    spanStart = an.off;
    spanHeaderEnd = Math.min(wireLen, an.off + an.hl);
    spanEnd = Math.min(wireLen, an.off + an.len);
  }

  // ---- TOP-LEFT / MAIN UPPER PANE: X.509 / ASN.1 DER Structural TLV Tree ----
  const treePlate = drawPlate(
    ctx,
    treePlateBox.x,
    treePlateBox.y,
    treePlateBox.w,
    treePlateBox.h,
    narrow ? "X.509 ASN.1 DER TLV TREE" : "X.509 / ASN.1 DER STRUCTURAL TLV TREE",
    parseOk ? `${nodes.length} NODES · CANONICAL` : `${ASN_ERRS[errCode]}`,
    parseOk ? PAL.info : PAL.fault,
    parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(treePlate.innerX, treePlate.innerY, treePlate.innerW, treePlate.innerH);
  ctx.clip();

  if (!parseOk) {
    drawFaultBanner(
      ctx,
      treePlate.innerX + 5,
      treePlate.innerY + 4,
      treePlate.innerW - 10,
      bannerH,
      `RFC 5280 / X.690 REJECT · ${ASN_ERRS[errCode]} @ BYTE +${errOff}`,
    );
  }

  const indentStep = narrow ? 10 : 14;
  for (let i = 0; i < maxVisibleNodes; i++) {
    const n = nodes[i];
    const ry = Math.round(listY + i * rowH);
    const rx = treePlate.innerX + 6;
    const rw = treePlate.innerW - 12;
    const isSel = i === activeNode;
    const isFault = !parseOk && i === faultNode;
    const isConstructed = (n.tag & 0x20) !== 0;

    tlvHits.push({ idx: i, off: n.off, len: n.len, tag: n.tag, x: rx, y: ry, w: rw, h: rowH - 1 });

    // Row plate fill
    if (isFault) {
      ctx.fillStyle = hexAlpha(PAL.fault, isSel ? 0.24 : 0.14);
      ctx.fillRect(rx, ry, rw, rowH - 1);
      ctx.strokeStyle = isSel ? PAL.signal : PAL.fault;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rowH - 2);
      ctx.fillStyle = PAL.fault;
      ctx.fillRect(rx, ry, 2, rowH - 1);
    } else if (isSel) {
      ctx.fillStyle = hexAlpha(PAL.signal, 0.14);
      ctx.fillRect(rx, ry, rw, rowH - 1);
      ctx.strokeStyle = PAL.signal;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rowH - 2);
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(rx, ry, 2, rowH - 1);
    } else if (i % 2 === 1) {
      ctx.fillStyle = PAL.face;
      ctx.fillRect(rx, ry, rw, rowH - 1);
    }

    const baseX = rx + 6 + n.depth * indentStep;
    // Orthogonal tree guide connectors
    if (n.depth > 0) {
      ctx.strokeStyle = isSel ? PAL.signal : (isFault ? PAL.fault : PAL.rule);
      ctx.lineWidth = 1;
      for (let d = 1; d < n.depth; d++) {
        const gx = px(rx + 6 + (d - 1) * indentStep + 4);
        ctx.beginPath();
        ctx.moveTo(gx, ry);
        ctx.lineTo(gx, ry + rowH);
        ctx.stroke();
      }
      const lx = px(baseX - indentStep + 4);
      const midY = px(ry + (rowH - 1) * 0.5);
      ctx.beginPath();
      ctx.moveTo(lx, ry);
      ctx.lineTo(lx, midY);
      ctx.lineTo(baseX - 2, midY);
      ctx.stroke();
    }

    // Tag badge
    const tagName = ASN_TAG_NAMES[n.tag] || `TAG_${hex2(n.tag)}`;
    const tagCol = isFault
      ? PAL.fault
      : isConstructed
        ? PAL.warn
        : n.tag === 0x06
          ? PAL.info
          : n.tag === 0x03
            ? PAL.ok
            : PAL.secondary;

    const hexBoxW = 20;
    const tagY = ry + 2;
    const tagH = Math.max(11, rowH - 5);
    ctx.fillStyle = hexAlpha(tagCol, isSel ? 0.25 : 0.12);
    ctx.fillRect(Math.round(baseX), tagY, hexBoxW, tagH);
    ctx.strokeStyle = hexAlpha(tagCol, isSel ? 0.9 : 0.5);
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(baseX) + 0.5, tagY + 0.5, hexBoxW - 1, tagH - 1);
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = tagCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hex2(n.tag), Math.round(baseX) + hexBoxW * 0.5, tagY + tagH * 0.5 + 0.5);

    // Right-aligned offset + length readout
    const metaStr = `+${n.off} · ${n.len}B`;
    ctx.font = `500 8.2px ${FONT_MONO}`;
    const metaW = Math.ceil(ctx.measureText(metaStr).width) + 8;
    ctx.fillStyle = isFault ? PAL.fault : (isSel ? PAL.signal : PAL.muted);
    ctx.textAlign = "right";
    ctx.fillText(metaStr, rx + rw - 6, ry + (rowH - 1) * 0.5 + 0.5);

    // Tag name + decoded field annotation
    const nameX = Math.round(baseX) + hexBoxW + 6;
    const availNameW = Math.max(20, rx + rw - metaW - nameX - 4);
    ctx.font = `600 ${narrow ? 8.4 : 9}px ${FONT_MONO}`;
    ctx.fillStyle = isSel ? PAL.ink : (isConstructed ? PAL.ink : PAL.secondary);
    ctx.textAlign = "left";
    const note = inferAsnFieldNote(n, i, nodes, profile, redact);
    const combined = note && !narrow ? `${tagName} · ${note}` : tagName;
    ctx.fillText(fitText(ctx, combined, availNameW), nameX, ry + (rowH - 1) * 0.5 + 0.5);
  }
  ctx.restore();

  // ---- TOP-RIGHT INSPECTOR CARD (Desktop >= 760px) ----
  if (showSideInspector && sideW >= 140) {
    const sidePlate = drawPlate(
      ctx,
      sideX,
      bodyY,
      sideW,
      topH,
      "TLV / X.509 INSPECTOR",
      parseOk ? "RFC 5280" : "FAIL-CLOSED",
      parseOk ? PAL.ok : PAL.fault,
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(sidePlate.innerX, sidePlate.innerY, sidePlate.innerW, sidePlate.innerH);
    ctx.clip();

    const ix = sidePlate.innerX + 8;
    const iw = sidePlate.innerW - 16;
    let iy = sidePlate.innerY + 8;

    // Status seal strip
    const sealH = 26;
    const sealCol = parseOk ? PAL.ok : PAL.fault;
    ctx.fillStyle = hexAlpha(sealCol, 0.12);
    ctx.fillRect(ix, iy, iw, sealH);
    ctx.strokeStyle = sealCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, sealH - 1);
    ctx.fillStyle = sealCol;
    ctx.fillRect(ix, iy, 3, sealH);
    ctx.font = `600 9.4px ${FONT_MONO}`;
    ctx.fillStyle = sealCol;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, parseOk ? "STRICT DER VALID" : `REJECT: ${ASN_ERRS[errCode]}`, iw - 12), ix + 8, iy + sealH * 0.5 + 0.5);
    iy += sealH + 10;

    const sel = activeNode >= 0 && activeNode < nodes.length ? nodes[activeNode] : null;
    const kvRows = [
      ["NODE", sel ? `#${sel.idx} ${ASN_TAG_NAMES[sel.tag] || "0x" + hex2(sel.tag)}` : "--", PAL.signal],
      ["TAG BYTE", sel ? `0x${hex2(sel.tag)} (${(sel.tag & 0x20) ? "CONSTRUCTED" : "PRIMITIVE"})` : "--", PAL.warn],
      ["SPAN", sel ? `[+${sel.off} .. +${sel.off + sel.len}) · ${sel.len}B` : "--", PAL.info],
      ["HDR / VAL", sel ? `${sel.hl}B HDR · ${sel.vlen}B VAL` : "--", PAL.secondary],
      ["PROFILE", s.profileName || ASN_PROFS[profile], PAL.ink],
      ["ALG OID", snap.oid || (profile === 0 ? "1.3.101.112" : profile === 1 ? "1.2.840.10045.4.3.2" : "1.2.840.113549.1.1.11"), PAL.info],
      ["SUBJECT", redact ? "[REDACTED]" : (snap.subject_cn || "CN=bench.local"), redact ? PAL.warn : PAL.ink],
      ["BASIC CA", s.isCa ? "CA=TRUE (ROOT)" : "CA=FALSE (LEAF)", s.isCa ? PAL.warn : PAL.ok],
    ];

    const kvStep = clamp(Math.floor((sidePlate.innerY + sidePlate.innerH - iy - 8) / kvRows.length), 15, 22);
    for (let r = 0; r < kvRows.length; r++) {
      const [k, v, col] = kvRows[r];
      if (iy + 12 > sidePlate.innerY + sidePlate.innerH - 4) break;
      ctx.font = `500 8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(k, ix, iy + 6);
      ctx.font = `600 8.4px ${FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.textAlign = "right";
      ctx.fillText(fitText(ctx, v, Math.max(40, iw - 62)), ix + iw, iy + 6);
      ctx.strokeStyle = hexAlpha(PAL.rule, 0.5);
      ctx.beginPath();
      ctx.moveTo(ix, px(iy + kvStep - 2));
      ctx.lineTo(ix + iw, px(iy + kvStep - 2));
      ctx.stroke();
      iy += kvStep;
    }
    ctx.restore();
  }

  // ---- BOTTOM PANE: Interactive DER Wire Hex Ribbon ----
  const hexRight = spanStart >= 0
    ? `SPAN [+${spanStart}..+${spanEnd}) · ${spanEnd - spanStart}B`
    : `${wireLen}B WIRE`;
  const hexPlate = drawPlate(
    ctx,
    hexPlateBox.x,
    hexPlateBox.y,
    hexPlateBox.w,
    hexPlateBox.h,
    narrow ? "DER WIRE HEX RIBBON" : "INTERACTIVE DER WIRE HEX RIBBON (CLICK BYTE OR TLV NODE)",
    parseOk ? hexRight : `FAULT @ +${errOff}`,
    parseOk ? PAL.signal : PAL.fault,
    parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(hexPlate.innerX, hexPlate.innerY, hexPlate.innerW, hexPlate.innerH);
  ctx.clip();

  // Legend row
  let lx = hexPlate.innerX + 6;
  const ly = hexPlate.innerY + 3;
  lx += drawBadge(ctx, lx, ly, "TAG", PAL.warn, hexAlpha(PAL.warn, 0.12), hexAlpha(PAL.warn, 0.55), 13) + 4;
  lx += drawBadge(ctx, lx, ly, "LEN", PAL.info, hexAlpha(PAL.info, 0.12), hexAlpha(PAL.info, 0.55), 13) + 4;
  lx += drawBadge(ctx, lx, ly, "VAL", PAL.secondary, PAL.face, PAL.rule, 13) + 4;
  if (lx + 68 < hexPlate.innerX + hexPlate.innerW) {
    lx += drawBadge(ctx, lx, ly, "ACTIVE", PAL.signal, hexAlpha(PAL.signal, 0.14), PAL.signal, 13) + 4;
  }
  if (!parseOk && lx + 64 < hexPlate.innerX + hexPlate.innerW) {
    drawBadge(ctx, lx, ly, `FAULT +${errOff}`, PAL.fault, hexAlpha(PAL.fault, 0.18), PAL.fault, 13);
  }

  // Row offset gutters (desktop)
  if (!narrow) {
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let r = 0; r < maxRows; r++) {
      const offStart = r * cols;
      if (offStart >= showBytes) break;
      const cy = Math.round(gridY + r * cellStepY);
      ctx.fillText(offStart.toString(16).toUpperCase().padStart(4, "0"), gridX - 6, cy + cellH * 0.5 + 0.5);
    }
  }

  // Byte cells
  const byteFont = cellW < 24 ? `600 7.6px ${FONT_MONO}` : `600 8.8px ${FONT_MONO}`;
  for (let i = 0; i < showBytes; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const cx = Math.round(gridX + c * cellStepX);
    const cy = Math.round(gridY + r * cellStepY);
    const role = roles[i];
    const isBad = !parseOk && i === errOff;
    const inSpan = spanStart >= 0 && i >= spanStart && i < spanEnd;
    const inHdrSpan = inSpan && i < spanHeaderEnd;
    const isExact = i === activeByte;

    hexHits.push({ idx: i, x: cx, y: cy, w: cellW, h: cellH });

    let bg = PAL.face;
    let brd = PAL.rule;
    let fg = PAL.secondary;

    if (isBad) {
      bg = hexAlpha(PAL.fault, 0.28);
      brd = PAL.fault;
      fg = PAL.ink;
    } else if (inHdrSpan) {
      bg = hexAlpha(PAL.signal, 0.24);
      brd = PAL.signal;
      fg = PAL.ink;
    } else if (inSpan) {
      bg = hexAlpha(PAL.info, 0.18);
      brd = PAL.info;
      fg = PAL.ink;
    } else if (role === "tag") {
      bg = hexAlpha(PAL.warn, 0.1);
      brd = hexAlpha(PAL.warn, 0.45);
      fg = PAL.warn;
    } else if (role === "len") {
      bg = hexAlpha(PAL.info, 0.09);
      brd = hexAlpha(PAL.info, 0.42);
      fg = PAL.info;
    }

    ctx.fillStyle = bg;
    ctx.fillRect(cx, cy, cellW, cellH);
    ctx.strokeStyle = isExact ? PAL.focus : brd;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);

    if (inSpan && !isBad) {
      ctx.fillStyle = inHdrSpan ? PAL.signal : PAL.info;
      ctx.fillRect(cx, cy, cellW, 2);
    }
    if (isBad) {
      // Crisp polygonal fault pointer triangle at top of fault cell
      ctx.fillStyle = PAL.fault;
      const mx = Math.round(cx + cellW * 0.5);
      ctx.beginPath();
      ctx.moveTo(mx, cy + 3);
      ctx.lineTo(mx - 4, cy - 3);
      ctx.lineTo(mx + 4, cy - 3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.font = byteFont;
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hex2(rawWire[i]), cx + cellW * 0.5, cy + cellH * 0.5 + 0.5);
  }
  ctx.restore();
  ctx.restore();

  return { tlvHits, hexHits };
}

// ============================================================================
// STAGE 2: RFC 8949 CANONICAL CBOR (CDE) & COSE ENVELOPE ARCHITECTURE
// ============================================================================
const DEFAULT_CBOR_FWD = Uint8Array.from([
  0xa4, 0x01, 0x27, 0x03, 0x64, 0x63, 0x62, 0x6f, 0x72, 0x64, 0x7a, 0x65, 0x74, 0x61, 0x18, 0x2a,
  0x65, 0x61, 0x6c, 0x70, 0x68, 0x61, 0x07,
]);
const DEFAULT_COSE_WIRE = Uint8Array.from([
  0xd2, 0x84, 0x43, 0xa1, 0x01, 0x27, 0xa1, 0x04, 0x4a, 0x6b, 0x65, 0x79, 0x2d, 0x32, 0x30, 0x32,
  0x36, 0x2d, 0x31, 0x4f, 0x62, 0x6d, 0x2d, 0x63, 0x6f, 0x73, 0x65, 0x2d, 0x70, 0x61, 0x79, 0x6c,
  0x6f, 0x61, 0x64, 0x50, 0x31, 0xa8, 0x7c, 0x44, 0xe9, 0x02, 0xb5, 0x66, 0x19, 0xd4, 0x80, 0xf3,
  0x5a, 0x2c, 0x7e, 0x91,
]);

export function drawCborStage(ctx, w, h, state = {}) {
  const s = state || {};
  const W = Math.max(240, Math.round(fin(w, 900)));
  const H = Math.max(240, Math.round(fin(h, 600)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(s);

  const kind = (Number(s.kind ?? 0) & 1) | 0;
  const alg = clamp(s.alg ?? 0, 0, 2) | 0;
  const fault = clamp(s.fault ?? 0, 0, 3) | 0;
  const redact = Boolean(s.redact);
  const parseOk = s.parseOk !== undefined ? (Number(s.parseOk) !== 0 && s.parseOk !== false) : fault === 0;
  const cdeEq = s.cdeEq !== undefined ? (Number(s.cdeEq) !== 0 && s.cdeEq !== false) : parseOk;
  const errCode = clamp(s.errCode ?? (parseOk ? 0 : fault === 1 ? 2 : fault === 2 ? 1 : 3), 0, 4) | 0;
  const tagNum = Number(s.tag ?? (kind === 0 ? 18 : 17)) | 0;
  const snap = s.snap || {};

  const fwd = toBytes(s.fwd, DEFAULT_CBOR_FWD);
  const fwdLen = clamp(s.fwdLen ?? fwd.length, 1, Math.min(48, fwd.length)) | 0;
  const rev = toBytes(s.rev, fwd);
  const revLen = clamp(s.revLen ?? rev.length, 1, Math.min(48, rev.length)) | 0;
  const wire = toBytes(s.wire, DEFAULT_COSE_WIRE);
  const wireLen = clamp(s.wireLen ?? wire.length, 1, Math.min(96, wire.length)) | 0;
  const errOff = clamp(s.errOff ?? (parseOk ? 0 : Math.min(wireLen - 1, 6)), 0, Math.max(0, wireLen - 1)) | 0;

  // Compute exact 4-tuple spans inside wire
  const pEnd = Math.min(wireLen, 6);
  const uEnd = Math.min(wireLen, 19);
  const mEnd = Math.min(wireLen, 35);
  const algName = snap.alg || CBOR_ALGS[alg];
  const kidStr = redact ? "[REDACTED]" : (snap.kid || "kid-01");
  const sections = [
    {
      idx: 0,
      label: "PROTECTED",
      short: "PROT",
      val: `{1: ${algName}}`,
      sub: `bstr · +2..${pEnd}`,
      start: 2,
      end: pEnd,
      col: PAL.info,
      bad: !parseOk && errCode === 1,
    },
    {
      idx: 1,
      label: "UNPROTECTED",
      short: "UNPROT",
      val: `{4: ${kidStr}}`,
      sub: redact ? "REDACT ON" : `map · +${pEnd}..${uEnd}`,
      start: pEnd,
      end: uEnd,
      col: PAL.warn,
      bad: !parseOk && (errCode === 2 || errCode === 3),
    },
    {
      idx: 2,
      label: "PAYLOAD",
      short: "PAYLD",
      val: '"bm-cose-payload"',
      sub: `bstr · +${uEnd}..${mEnd}`,
      start: uEnd,
      end: mEnd,
      col: PAL.ok,
      bad: false,
    },
    {
      idx: 3,
      label: kind === 0 ? "SIGNATURE" : "MAC TAG",
      short: kind === 0 ? "SIG" : "MAC",
      val: kind === 0 ? "Sig_struct" : "MAC_struct",
      sub: `bstr · +${mEnd}..${wireLen}`,
      start: mEnd,
      end: wireLen,
      col: PAL.secondary,
      bad: !parseOk && errCode === 4,
    },
  ];

  const secHits = [];
  const byteHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    "02 · RFC 8949 CANONICAL CBOR (CDE) & COSE ENVELOPE",
    "02 CBOR / COSE",
    [
      { text: `${CBOR_KINDS[kind]} · TAG ${tagNum}`, color: PAL.info, border: PAL.rule },
      { text: algName, color: PAL.warn, border: PAL.rule },
      {
        text: parseOk && cdeEq ? "CDE PASS" : `ERR @+${errOff}`,
        color: parseOk && cdeEq ? PAL.ok : PAL.fault,
        bg: hexAlpha(parseOk && cdeEq ? PAL.ok : PAL.fault, 0.12),
        border: parseOk && cdeEq ? PAL.ok : PAL.fault,
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = clamp(Math.round(bodyH * (narrow ? 0.30 : 0.31)), narrow ? 88 : 104, 152);
  const botY = bodyY + topH + pad;
  const botH = Math.max(100, bodyH - topH - pad);

  // Pre-compute section cards + tape rects to resolve pointer hover cleanly
  const topPlateBox = { x: pad, y: bodyY, w: bodyW, h: topH };
  const tagBoxW = narrow ? 46 : 74;
  const arrowGap = narrow ? 8 : 14;
  const innerX = topPlateBox.x + 7;
  const innerW = topPlateBox.w - 14;
  const cardsX = innerX + tagBoxW + arrowGap;
  const cardsAvailW = Math.max(80, innerW - tagBoxW - arrowGap);
  const cardY = topPlateBox.y + 26;
  const cardH = Math.max(42, topPlateBox.h - 33);

  const weights = [0.22, 0.24, 0.28, 0.26];
  const cardRects = [];
  let cxAcc = cardsX;
  const totalGaps = arrowGap * 3;
  for (let i = 0; i < 4; i++) {
    const cw = i === 3
      ? Math.max(24, cardsX + cardsAvailW - cxAcc)
      : Math.max(24, Math.floor((cardsAvailW - totalGaps) * weights[i]));
    cardRects.push({ x: Math.round(cxAcc), y: Math.round(cardY), w: Math.round(cw), h: Math.round(cardH) });
    cxAcc += cw + arrowGap;
  }

  // Bottom split layout
  let leftBox;
  let rightBox;
  if (narrow) {
    const lH = Math.round(botH * 0.47) - 3;
    leftBox = { x: pad, y: botY, w: bodyW, h: lH };
    rightBox = { x: pad, y: botY + lH + 6, w: bodyW, h: botH - lH - 6 };
  } else {
    const lW = Math.round(bodyW * 0.47) - Math.round(pad * 0.5);
    leftBox = { x: pad, y: botY, w: lW, h: botH };
    rightBox = { x: pad + lW + pad, y: botY, w: bodyW - lW - pad, h: botH };
  }

  // Resolve active section & byte
  let activeSec = Number.isInteger(s.hoverSec) && s.hoverSec >= 0
    ? s.hoverSec
    : (Number.isInteger(s.selectedSec) && s.selectedSec >= 0 ? s.selectedSec : -1);
  let activeByte = Number.isInteger(s.hoverByte) && s.hoverByte >= 0
    ? s.hoverByte
    : (Number.isInteger(s.selectedByte) && s.selectedByte >= 0 ? s.selectedByte : -1);

  if (ptr) {
    for (let i = 0; i < 4; i++) {
      if (inRect(ptr, cardRects[i])) {
        activeSec = i;
        break;
      }
    }
  }

  // Right pane wire tape geometry (pre-computed so pointer hits can also select section)
  const tapeInnerX = rightBox.x + 7;
  const tapeInnerY = rightBox.y + 24;
  const tapeInnerW = Math.max(40, rightBox.w - 14);
  const tapeInnerH = Math.max(30, rightBox.h - 30);
  const mtLegendH = narrow ? 15 : 17;
  const tapeY = tapeInnerY + mtLegendH + 5;
  const tapeH = Math.max(24, tapeInnerH - mtLegendH - 7);
  const tapeCols = narrow ? 8 : (rightBox.w >= 460 ? 12 : 10);
  const tapeRowsNeed = Math.max(1, Math.ceil(wireLen / tapeCols));
  const tapeMaxRows = Math.max(2, Math.min(tapeRowsNeed, Math.floor(tapeH / (narrow ? 17 : 22))));
  const tapeStepX = tapeInnerW / tapeCols;
  const tapeCellW = Math.max(14, Math.floor(tapeStepX) - 2);
  const tapeStepY = tapeH / tapeMaxRows;
  const tapeCellH = clamp(Math.floor(tapeStepY) - 2, 14, 26);
  const tapeShow = Math.min(wireLen, tapeCols * tapeMaxRows);

  if (ptr) {
    for (let i = 0; i < tapeShow; i++) {
      const r = Math.floor(i / tapeCols);
      const c = i % tapeCols;
      const bx = Math.round(tapeInnerX + c * tapeStepX);
      const by = Math.round(tapeY + r * tapeStepY);
      if (inRect(ptr, { x: bx, y: by, w: tapeCellW, h: tapeCellH })) {
        activeByte = i;
        for (let k = 0; k < sections.length; k++) {
          if (i >= sections[k].start && i < sections[k].end) {
            activeSec = k;
            break;
          }
        }
        break;
      }
    }
  }

  // ---- TOP PANE: COSE_Sign1 / COSE_Mac0 4-Tuple Envelope Architecture ----
  const topPlate = drawPlate(
    ctx,
    topPlateBox.x,
    topPlateBox.y,
    topPlateBox.w,
    topPlateBox.h,
    narrow ? `${CBOR_KINDS[kind]} 4-TUPLE` : `${CBOR_KINDS[kind]} 4-TUPLE ENVELOPE ARCHITECTURE (RFC 9052)`,
    `TAG ${tagNum} · ${algName}${redact ? " · KID REDACT" : ""}`,
    parseOk ? PAL.warn : PAL.fault,
    parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(topPlate.innerX, topPlate.innerY, topPlate.innerW, topPlate.innerH);
  ctx.clip();

  // Tag prefix block
  const tagX = Math.round(innerX);
  const tagY = Math.round(cardY);
  ctx.fillStyle = PAL.raised;
  ctx.fillRect(tagX, tagY, tagBoxW, cardH);
  ctx.strokeStyle = !parseOk && errOff < 2 ? PAL.fault : PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagBoxW - 1, cardH - 1);
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(tagX, tagY, tagBoxW, 2);
  ctx.font = `600 ${narrow ? 8.2 : 9.4}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`TAG ${tagNum}`, tagX + tagBoxW * 0.5, tagY + cardH * 0.36);
  ctx.font = `500 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.fillText(`0x${hex2(wire[0])} 0x${hex2(wire[1] ?? 0x84)}`, tagX + tagBoxW * 0.5, tagY + cardH * 0.68);

  drawOrthoArrow(ctx, tagX + tagBoxW + 1, tagY + cardH * 0.5, cardRects[0].x - 1, tagY + cardH * 0.5, PAL.edge);

  for (let i = 0; i < 4; i++) {
    const sec = sections[i];
    const cr = cardRects[i];
    const isAct = i === activeSec;
    const isFault = sec.bad;
    const accent = isFault ? PAL.fault : (isAct ? PAL.signal : sec.col);

    secHits.push({ idx: i, label: sec.label, x: cr.x, y: cr.y, w: cr.w, h: cr.h });

    ctx.fillStyle = isFault ? hexAlpha(PAL.fault, 0.14) : (isAct ? hexAlpha(PAL.signal, 0.14) : PAL.face);
    ctx.fillRect(cr.x, cr.y, cr.w, cr.h);
    ctx.strokeStyle = isFault ? PAL.fault : (isAct ? PAL.signal : hexAlpha(sec.col, 0.55));
    ctx.lineWidth = 1;
    ctx.strokeRect(cr.x + 0.5, cr.y + 0.5, cr.w - 1, cr.h - 1);
    ctx.fillStyle = accent;
    ctx.fillRect(cr.x, cr.y, cr.w, 2);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${narrow ? 7.8 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = accent;
    const hdrText = narrow ? `${i}:${sec.short}` : `0${i + 1} ${sec.label}`;
    ctx.fillText(fitText(ctx, hdrText, cr.w - 10), cr.x + 5, cr.y + 13);

    ctx.font = `600 ${narrow ? 8.2 : 9.8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(fitText(ctx, sec.val, cr.w - 10), cr.x + 5, cr.y + cr.h * 0.54);

    if (cr.h >= 54) {
      ctx.font = `500 7.8px ${FONT_MONO}`;
      ctx.fillStyle = isFault ? PAL.fault : PAL.muted;
      ctx.fillText(fitText(ctx, isFault ? CBOR_ERRS[errCode] : sec.sub, cr.w - 10), cr.x + 5, cr.y + cr.h - 10);
    }

    if (i < 3) {
      drawOrthoArrow(ctx, cr.x + cr.w + 1, cr.y + cr.h * 0.5, cardRects[i + 1].x - 1, cr.y + cr.h * 0.5, isAct ? PAL.signal : PAL.rule);
    }
  }
  ctx.restore();

  // ---- BOTTOM LEFT: RFC 8949 Canonical CBOR (CDE) Forward vs Reverse Proof ----
  const leftPlate = drawPlate(
    ctx,
    leftBox.x,
    leftBox.y,
    leftBox.w,
    leftBox.h,
    narrow ? "CDE FWD vs REV PROOF" : "RFC 8949 CANONICAL CBOR (CDE) DETERMINISM PROOF",
    cdeEq && parseOk ? "FWD == REV" : "DIFF / REJECT",
    cdeEq && parseOk ? PAL.ok : PAL.fault,
    cdeEq && parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(leftPlate.innerX, leftPlate.innerY, leftPlate.innerW, leftPlate.innerH);
  ctx.clip();

  const lx0 = leftPlate.innerX + 7;
  const lw0 = leftPlate.innerW - 14;
  let ly = leftPlate.innerY + 7;

  // Verdict seal bar
  const sealH = narrow ? 20 : 24;
  const cdeOk = cdeEq && parseOk;
  let firstDiff = -1;
  const cmpN = Math.min(fwdLen, revLen);
  for (let i = 0; i < cmpN; i++) {
    if (fwd[i] !== rev[i]) {
      firstDiff = i;
      break;
    }
  }
  const sealCol = cdeOk ? PAL.ok : PAL.fault;
  ctx.fillStyle = hexAlpha(sealCol, 0.14);
  ctx.fillRect(lx0, ly, lw0, sealH);
  ctx.strokeStyle = sealCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(lx0 + 0.5, ly + 0.5, lw0 - 1, sealH - 1);
  ctx.fillStyle = sealCol;
  ctx.fillRect(lx0, ly, 3, sealH);
  ctx.font = `600 ${narrow ? 8.4 : 9.2}px ${FONT_MONO}`;
  ctx.fillStyle = sealCol;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const sealMsg = cdeOk
    ? `CDE BYTE-IDENTICAL · ${fwdLen}B == ${revLen}B`
    : (firstDiff >= 0 ? `CDE DIFF @ BYTE +${firstDiff}` : `REJECT: ${CBOR_ERRS[errCode]} @+${errOff}`);
  ctx.fillText(fitText(ctx, sealMsg, lw0 - 14), lx0 + 8, ly + sealH * 0.5 + 0.5);
  ly += sealH + 8;

  // Compare rows: FWD vs REV
  const showCmp = Math.min(cmpN, narrow ? 12 : (lw0 >= 380 ? 16 : 12));
  const cStep = lw0 / Math.max(1, showCmp);
  const cCellW = Math.max(12, Math.floor(cStep) - 2);
  const cCellH = narrow ? 15 : 19;

  const drawOrderRow = (label, arr, other, yPos, tagCol) => {
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = tagCol;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, label, lw0), lx0, yPos + 5);
    const ry = yPos + 13;
    for (let i = 0; i < showCmp; i++) {
      const bx = Math.round(lx0 + i * cStep);
      const same = arr[i] === other[i];
      ctx.fillStyle = same ? hexAlpha(PAL.ok, 0.11) : hexAlpha(PAL.fault, 0.28);
      ctx.fillRect(bx, ry, cCellW, cCellH);
      ctx.strokeStyle = same ? hexAlpha(PAL.ok, 0.5) : PAL.fault;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, ry + 0.5, cCellW - 1, cCellH - 1);
      ctx.font = `600 ${cCellW < 20 ? 7.4 : 8.4}px ${FONT_MONO}`;
      ctx.fillStyle = same ? PAL.ink : PAL.fault;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hex2(arr[i]), bx + cCellW * 0.5, ry + cCellH * 0.5 + 0.5);
    }
    return ry + cCellH;
  };

  ly = drawOrderRow("FWD MAP INSERT { 1, 3, \"zeta\", \"alpha\" }:", fwd, rev, ly, PAL.info) + 5;
  // Lock equality strip
  ctx.font = `600 7.6px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < showCmp; i++) {
    const same = fwd[i] === rev[i];
    ctx.fillStyle = same ? PAL.ok : PAL.fault;
    ctx.fillText(same ? "=" : "!", Math.round(lx0 + i * cStep) + cCellW * 0.5, ly + 4);
  }
  ly += 11;
  ly = drawOrderRow("REV MAP INSERT { \"alpha\", \"zeta\", 3, 1 }:", rev, fwd, ly, PAL.warn) + 10;

  // Canonical sort rule breakdown (when space allows)
  const rules = [
    ["0x01", "uint(1) -> -8 (EdDSA)", "LEN 1B"],
    ["0x03", "uint(3) -> \"cbor\"", "LEN 1B"],
    ["0x64..", "tstr(\"zeta\") -> 42", "LEN 5B"],
    ["0x65..", "tstr(\"alpha\") -> 7", "LEN 6B"],
  ];
  const remH = leftPlate.innerY + leftPlate.innerH - ly - 6;
  if (remH >= 38) {
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, "RFC 8949 §4.2.1 BYTEWISE LEXICOGRAPHIC KEY ORDER:", lw0), lx0, ly + 4);
    ly += 13;
    const rStep = clamp(Math.floor((leftPlate.innerY + leftPlate.innerH - ly - 4) / rules.length), 13, 18);
    for (let i = 0; i < rules.length; i++) {
      if (ly + 11 > leftPlate.innerY + leftPlate.innerH - 2) break;
      const [kHex, desc, lenTag] = rules[i];
      ctx.fillStyle = i % 2 === 0 ? PAL.face : PAL.stage;
      ctx.fillRect(lx0, ly, lw0, rStep - 1);
      ctx.font = `600 8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.warn;
      ctx.textAlign = "left";
      ctx.fillText(kHex, lx0 + 4, ly + rStep * 0.5);
      ctx.fillStyle = PAL.secondary;
      ctx.fillText(fitText(ctx, desc, lw0 - 94), lx0 + 44, ly + rStep * 0.5);
      ctx.fillStyle = PAL.info;
      ctx.textAlign = "right";
      ctx.fillText(lenTag, lx0 + lw0 - 4, ly + rStep * 0.5);
      ly += rStep;
    }
  }
  ctx.restore();

  // ---- BOTTOM RIGHT: Color-Coded CBOR Major-Type (MT0..MT7) Wire Tape ----
  const rightPlate = drawPlate(
    ctx,
    rightBox.x,
    rightBox.y,
    rightBox.w,
    rightBox.h,
    narrow ? "CBOR MT0..MT7 WIRE TAPE" : "COLOR-CODED CBOR MAJOR-TYPE (MT0..MT7) WIRE TAPE",
    parseOk ? `${wireLen}B WIRE` : `FAULT @ +${errOff}`,
    parseOk ? PAL.info : PAL.fault,
    parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(rightPlate.innerX, rightPlate.innerY, rightPlate.innerW, rightPlate.innerH);
  ctx.clip();

  // MT0..MT7 compact legend
  let mx = tapeInnerX;
  for (let m = 0; m < 8; m++) {
    const lbl = narrow ? `M${m}` : CBOR_MT_NAMES[m].split(" ")[0];
    ctx.font = `600 7.8px ${FONT_MONO}`;
    const needW = Math.ceil(ctx.measureText(lbl).width) + 8;
    if (mx + needW > tapeInnerX + tapeInnerW + 1) break;
    mx += drawBadge(ctx, mx, tapeInnerY, lbl, CBOR_MT_COLS[m], hexAlpha(CBOR_MT_COLS[m], 0.12), hexAlpha(CBOR_MT_COLS[m], 0.55), 13) + 3;
  }

  const activeRange = activeSec >= 0 && activeSec < sections.length ? sections[activeSec] : null;
  for (let i = 0; i < tapeShow; i++) {
    const r = Math.floor(i / tapeCols);
    const c = i % tapeCols;
    const bx = Math.round(tapeInnerX + c * tapeStepX);
    const by = Math.round(tapeY + r * tapeStepY);
    const byteVal = wire[i];
    const mt = (byteVal >> 5) & 7;
    const col = CBOR_MT_COLS[mt];
    const isErr = !parseOk && i === errOff;
    const inSec = Boolean(activeRange && i >= activeRange.start && i < activeRange.end);
    const isExact = i === activeByte;

    byteHits.push({ idx: i, x: bx, y: by, w: tapeCellW, h: tapeCellH });

    ctx.fillStyle = isErr
      ? hexAlpha(PAL.fault, 0.3)
      : hexAlpha(col, inSec ? 0.24 : 0.1);
    ctx.fillRect(bx, by, tapeCellW, tapeCellH);
    ctx.strokeStyle = isErr
      ? PAL.fault
      : (isExact ? PAL.focus : (inSec ? PAL.signal : hexAlpha(col, 0.5)));
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, tapeCellW - 1, tapeCellH - 1);

    if (inSec && !isErr) {
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(bx, by, tapeCellW, 2);
    }

    if (tapeCellH >= 20 && tapeCellW >= 24) {
      ctx.font = `500 6.8px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`+${i}`, bx + 2, by + 2);
    }
    ctx.font = `600 ${tapeCellW < 24 ? 7.6 : 8.8}px ${FONT_MONO}`;
    ctx.fillStyle = isErr ? PAL.ink : col;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const textY = tapeCellH >= 20 ? by + tapeCellH * 0.64 : by + tapeCellH * 0.52;
    ctx.fillText(hex2(byteVal), bx + tapeCellW * 0.5, textY);
  }

  ctx.restore();
  ctx.restore();

  return { secHits, byteHits };
}

// ============================================================================
// STAGE 3: CHACHA20-POLY1305 AEAD, ENTROPY & 1-BIT TAMPER AVALANCHE
// ============================================================================
const DEFAULT_CC_WORK = Uint32Array.from([
  0x61707865, 0x3320646e, 0x79622d32, 0x6b206574,
  0x9a41e8c2, 0x17f0b34d, 0x5c82d1a9, 0xe3647f10,
  0x4b92c07e, 0xd83a615f, 0x20e7a943, 0x7f51b2c8,
  0x00000001, 0x11223344, 0x55667788, 0x99aabbcc,
]);
const DEFAULT_PT_BINS = Uint32Array.from([4, 2, 18, 22, 14, 16, 20, 12, 2, 1, 0, 2, 1, 0, 0, 14]);
const DEFAULT_CT_BINS = Uint32Array.from([8, 9, 7, 8, 9, 7, 8, 8, 7, 9, 8, 7, 8, 9, 8, 8]);
const DEFAULT_AEAD_CT = Uint8Array.from([
  0x4f, 0x92, 0xa1, 0x3c, 0x88, 0x1e, 0xd7, 0x65, 0x0b, 0xf4, 0x72, 0xc9,
  0x31, 0x5a, 0xe0, 0x84,
]);
const DEFAULT_EXP_TAG = Uint8Array.from([
  0x8b, 0x2e, 0xf1, 0x47, 0x90, 0xc3, 0x55, 0x1a, 0xd8, 0x62, 0x0f, 0x7b, 0x44, 0xe9, 0x30, 0xaa,
]);

const CHACHA_QR_GROUPS = [
  [0, 4, 8, 12],
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
  [0, 5, 10, 15],
  [1, 6, 11, 12],
  [2, 7, 8, 13],
  [3, 4, 9, 14],
];
const CHACHA_CONST_LBL = ['"expa"', '"nd 3"', '"2-by"', '"te k"'];
const CHACHA_CONST_HEX = ["61707865", "3320646E", "79622D32", "6B206574"];

export function drawAeadStage(ctx, w, h, state = {}) {
  const s = state || {};
  const W = Math.max(240, Math.round(fin(w, 900)));
  const H = Math.max(240, Math.round(fin(h, 600)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(s);

  const profile = clamp(s.profile ?? 0, 0, 2) | 0;
  const tamper = clamp(s.tamper ?? 0, 0, 4) | 0;
  const flipBit = clamp(s.flipBit ?? 19, 0, 95) | 0;
  const epoch = clamp(s.epoch ?? 1, 1, 999) | 0;
  const openOk = s.openOk !== undefined ? (Number(s.openOk) !== 0 && s.openOk !== false) : tamper === 0;
  const ctEq = s.ctEq !== undefined ? (Number(s.ctEq) !== 0 && s.ctEq !== false) : openOk;
  const hPt = clamp(s.ptEnt ?? s.hPt ?? (profile === 1 ? 0.0 : 3.42), 0, 8);
  const hCt = clamp(s.entropy ?? s.hCt ?? 7.912, 0, 8);
  const simTime = fin(s.time, 0);
  const reducedMotion = Boolean(s.reducedMotion);

  const ccWork = s.ccWork && s.ccWork.length >= 16 ? s.ccWork : DEFAULT_CC_WORK;
  const ptBins = s.ptBins && s.ptBins.length >= 16 ? s.ptBins : DEFAULT_PT_BINS;
  const ctBins = s.ctBins && s.ctBins.length >= 16 ? s.ctBins : DEFAULT_CT_BINS;
  const ctOrig = toBytes(s.ctOrig || s.ct, DEFAULT_AEAD_CT);
  let ctTamp = toBytes(s.ctTamp || s.tct, null);
  if (!ctTamp) {
    ctTamp = new Uint8Array(ctOrig);
    if (tamper === 1 && ctTamp.length > 0) {
      const bi = Math.min(ctTamp.length - 1, (flipBit >> 3));
      ctTamp[bi] ^= 1 << (flipBit & 7);
    }
  }
  const expTag = toBytes(s.expTag || s.tag, DEFAULT_EXP_TAG);
  let wireTag = toBytes(s.wireTag || s.ttag, null);
  if (!wireTag) {
    wireTag = new Uint8Array(expTag);
    if (!openOk) {
      for (let i = 0; i < 16; i++) {
        wireTag[i] = (expTag[i] ^ ((0x5a + i * 29 + tamper * 17 + flipBit) & 0xff)) & 0xff;
      }
    }
  }

  const bitHits = [];
  const cellHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const hh = drawHeaderBar(
    ctx,
    W,
    "03 · CHACHA20-POLY1305 AEAD, ENTROPY & 1-BIT TAMPER",
    "03 AEAD / POLY1305",
    [
      { text: `${AEAD_PROFS[profile]} · EP#${epoch}`, color: PAL.info, border: PAL.rule },
      { text: `H(CT) ${hCt.toFixed(2)} b/B`, color: PAL.secondary, border: PAL.rule },
      {
        text: openOk ? "AUTH OK" : `REJECT · ${AEAD_TAMPERS[tamper]}`,
        color: openOk ? PAL.ok : PAL.fault,
        bg: hexAlpha(openOk ? PAL.ok : PAL.fault, 0.12),
        border: openOk ? PAL.ok : PAL.fault,
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * (narrow ? 0.44 : 0.49)) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(110, bodyH - topH - pad);

  let matBox;
  let entBox;
  if (narrow) {
    const mH = Math.round(topH * 0.56) - 3;
    matBox = { x: pad, y: bodyY, w: bodyW, h: mH };
    entBox = { x: pad, y: bodyY + mH + 6, w: bodyW, h: topH - mH - 6 };
  } else {
    const mW = Math.round(bodyW * 0.52) - Math.round(pad * 0.5);
    matBox = { x: pad, y: bodyY, w: mW, h: topH };
    entBox = { x: pad + mW + pad, y: bodyY, w: bodyW - mW - pad, h: topH };
  }

  // ---- TOP-LEFT: ChaCha20 4x4 State Matrix & Quarter-Round ARX Diffuser ----
  const qrIdx = reducedMotion ? 0 : (Math.floor(Math.max(0, simTime) * 0.85) % 8);
  const activeQr = CHACHA_QR_GROUPS[qrIdx];
  const isDiag = qrIdx >= 4;

  const matPlate = drawPlate(
    ctx,
    matBox.x,
    matBox.y,
    matBox.w,
    matBox.h,
    narrow ? "CHACHA20 4x4 ARX MATRIX" : "CHACHA20 4x4 STATE MATRIX & ARX QUARTER-ROUND",
    isDiag ? `DIAG QR(${activeQr.join(",")})` : `COL QR(${activeQr.join(",")})`,
    isDiag ? PAL.warn : PAL.info,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(matPlate.innerX, matPlate.innerY, matPlate.innerW, matPlate.innerH);
  ctx.clip();

  const mgPad = 5;
  const mgX = matPlate.innerX + mgPad;
  const mgY = matPlate.innerY + mgPad;
  const mgW = Math.max(40, matPlate.innerW - mgPad * 2);
  const arxFootH = !narrow && matPlate.innerH > 140 ? 15 : 0;
  const mgH = Math.max(36, matPlate.innerH - mgPad * 2 - arxFootH);
  const cGap = narrow ? 3 : 5;
  const cW = Math.max(18, Math.floor((mgW - cGap * 3) / 4));
  const cH = Math.max(14, Math.floor((mgH - cGap * 3) / 4));

  // Calm orthogonal/polygonal ARX diffuser guide connecting the 4 active QR words
  ctx.strokeStyle = hexAlpha(PAL.signal, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const idx = activeQr[k];
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    const cx = Math.round(mgX + c * (cW + cGap) + cW * 0.5) + 0.5;
    const cy = Math.round(mgY + r * (cH + cGap) + cH * 0.5) + 0.5;
    if (k === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  }
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const x = mgX + c * (cW + cGap);
    const y = mgY + r * (cH + cGap);
    const inQr = activeQr.includes(i);
    const isHov = inRect(ptr, { x, y, w: cW, h: cH }) || s.hoverCell === i || s.selectedCell === i;

    cellHits.push({ idx: i, x, y, w: cW, h: cH });

    let roleLbl;
    let valStr;
    let roleCol;
    if (r === 0) {
      roleLbl = narrow ? `C${c}` : `CONST ${CHACHA_CONST_LBL[c]}`;
      valStr = CHACHA_CONST_HEX[c];
      roleCol = PAL.warn;
    } else if (r === 1 || r === 2) {
      roleLbl = narrow ? `K${i - 4}` : `KEY·W${i - 4}`;
      valStr = hex8(ccWork[i]);
      roleCol = PAL.info;
    } else if (c === 0) {
      roleLbl = "CTR32";
      valStr = "00000001";
      roleCol = PAL.ok;
    } else {
      roleLbl = narrow ? `N${c - 1}` : `NONCE·${c - 1}`;
      valStr = hex8(ccWork[i]);
      roleCol = tamper === 4 ? PAL.fault : PAL.secondary;
    }

    ctx.fillStyle = isHov ? PAL.raised : (inQr ? hexAlpha(PAL.signal, 0.12) : PAL.face);
    ctx.fillRect(x, y, cW, cH);
    ctx.strokeStyle = isHov ? PAL.focus : (inQr ? PAL.signal : hexAlpha(roleCol, 0.45));
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cW - 1, cH - 1);

    if (inQr) {
      ctx.fillStyle = PAL.signal;
      ctx.fillRect(x, y, cW, 2);
    }

    if (cH >= 28) {
      ctx.font = `600 ${narrow ? 7 : 7.6}px ${FONT_MONO}`;
      ctx.fillStyle = roleCol;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(fitText(ctx, roleLbl, cW - 8), x + 4, y + 4);
      ctx.font = `600 ${cW < 76 ? 8 : 9.4}px ${FONT_MONO}`;
      ctx.fillStyle = inQr ? PAL.ink : PAL.secondary;
      ctx.textBaseline = "bottom";
      ctx.fillText(fitText(ctx, valStr, cW - 8), x + 4, y + cH - 3);
    } else {
      ctx.font = `600 ${cW < 72 ? 7.4 : 8.4}px ${FONT_MONO}`;
      ctx.fillStyle = inQr ? PAL.ink : roleCol;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(ctx, valStr, cW - 4), x + cW * 0.5, y + cH * 0.5 + 0.5);
    }
  }

  if (arxFootH > 0) {
    ctx.font = `500 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      fitText(ctx, "ARX 20R: a+=b; d^=a; d<<<16; c+=d; b^=c; b<<<12; a+=b; d^=a; d<<<8; c+=d; b^=c; b<<<7", mgW),
      mgX,
      matPlate.innerY + matPlate.innerH - 3,
    );
  }
  ctx.restore();

  // ---- TOP-RIGHT: Plaintext vs Ciphertext Shannon Byte-Entropy Distribution ----
  const entPlate = drawPlate(
    ctx,
    entBox.x,
    entBox.y,
    entBox.w,
    entBox.h,
    narrow ? "SHANNON BYTE ENTROPY" : "PLAINTEXT vs CIPHERTEXT SHANNON ENTROPY",
    `H(PT)=${hPt.toFixed(2)} · H(CT)=${hCt.toFixed(3)} b/B`,
    PAL.ok,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(entPlate.innerX, entPlate.innerY, entPlate.innerW, entPlate.innerH);
  ctx.clip();

  const ex0 = entPlate.innerX + 8;
  const ew0 = Math.max(40, entPlate.innerW - 16);
  const topStatH = 16;
  const eyStat = entPlate.innerY + 4;

  // Compact readout + legend bar
  let elx = ex0;
  elx += drawBadge(ctx, elx, eyStat, `PT ${hPt.toFixed(2)} b/B`, PAL.warn, hexAlpha(PAL.warn, 0.12), hexAlpha(PAL.warn, 0.55), 13) + 5;
  elx += drawBadge(ctx, elx, eyStat, `CT ${hCt.toFixed(3)} b/B`, openOk ? PAL.ok : PAL.fault, hexAlpha(openOk ? PAL.ok : PAL.fault, 0.12), openOk ? PAL.ok : PAL.fault, 13) + 5;
  if (!narrow && elx + 68 < ex0 + ew0) {
    drawBadge(ctx, elx, eyStat, "IDEAL ~7.9", PAL.muted, PAL.face, PAL.rule, 13);
  }

  const plotY = eyStat + topStatH + 4;
  const axisH = 13;
  const plotH = Math.max(24, entPlate.innerY + entPlate.innerH - plotY - axisH - 4);

  // Graticule
  ctx.strokeStyle = hexAlpha(PAL.rule, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let j = 0; j <= 4; j++) {
    const gy = px(plotY + (j / 4) * plotH);
    ctx.moveTo(ex0, gy);
    ctx.lineTo(ex0 + ew0, gy);
  }
  ctx.stroke();

  let maxBin = 12;
  for (let i = 0; i < 16; i++) {
    maxBin = Math.max(maxBin, Number(ctBins[i]) || 0, Math.min(26, Number(ptBins[i]) || 0));
  }

  // Ideal uniform reference dashed line
  const refY = px(plotY + plotH - (8 / maxBin) * (plotH - 6));
  ctx.strokeStyle = hexAlpha(PAL.info, 0.65);
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(ex0, refY);
  ctx.lineTo(ex0 + ew0, refY);
  ctx.stroke();
  ctx.setLineDash([]);

  const binStep = ew0 / 16;
  const ctTops = [];
  for (let i = 0; i < 16; i++) {
    const bx = ex0 + i * binStep + 1;
    const bw = Math.max(4, binStep - 3);
    const ptVal = Math.min(maxBin, Number(ptBins[i]) || 0);
    const ctVal = Math.min(maxBin, Number(ctBins[i]) || 0);
    const ptBarH = Math.round((ptVal / maxBin) * (plotH - 6));
    const ctBarH = Math.round((ctVal / maxBin) * (plotH - 6));
    const halfW = Math.max(2, Math.floor(bw * 0.46));

    // Plaintext bar
    ctx.fillStyle = hexAlpha(PAL.warn, 0.48);
    ctx.fillRect(Math.round(bx), Math.round(plotY + plotH - ptBarH), halfW, ptBarH);

    // Ciphertext bar
    const ctX = Math.round(bx + halfW + 1);
    const ctCol = openOk ? PAL.ok : PAL.fault;
    ctx.fillStyle = hexAlpha(ctCol, 0.56);
    ctx.fillRect(ctX, Math.round(plotY + plotH - ctBarH), halfW, ctBarH);
    ctTops.push([ctX + halfW * 0.5, plotY + plotH - ctBarH]);

    if (!narrow || i % 2 === 0) {
      ctx.font = `500 7.4px ${FONT_MONO}`;
      ctx.fillStyle = PAL.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(i.toString(16).toUpperCase() + "x", bx + bw * 0.5, plotY + plotH + 3);
    }
  }

  // Crisp polygonal envelope line across ciphertext tops
  ctx.strokeStyle = openOk ? PAL.ok : PAL.fault;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < ctTops.length; i++) {
    const [tx, ty] = ctTops[i];
    if (i === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
  }
  ctx.stroke();
  ctx.restore();

  // ---- BOTTOM FULL-WIDTH PANE: Interactive 1-Bit Tamper Avalanche & Poly1305 Tag Comparator ----
  const botPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    narrow ? "96-BIT WIRE & POLY1305 TAG" : "INTERACTIVE 1-BIT TAMPER AVALANCHE (96b WIRE) & 128-BIT POLY1305 TAG",
    `FLIP BIT #${String(flipBit).padStart(2, "0")} · ${AEAD_TAMPERS[tamper]}`,
    openOk ? PAL.signal : PAL.fault,
    openOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(botPlate.innerX, botPlate.innerY, botPlate.innerW, botPlate.innerH);
  ctx.clip();

  const bx0 = botPlate.innerX + 7;
  const bw0 = botPlate.innerW - 14;
  const by0 = botPlate.innerY + 5;
  const bh0 = botPlate.innerH - 10;

  const verdictH = narrow ? 20 : 22;
  const tagAreaH = narrow ? 58 : 48;
  const bitAreaH = Math.max(46, bh0 - verdictH - tagAreaH - 10);

  // Sub-band A: First 12 bytes (96 bits) interactive bit grid
  ctx.font = `600 8px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    fitText(ctx, "WIRE CIPHERTEXT BYTES 0..11 (96 BITS · CLICK ANY BIT TO SET FLIP TARGET):", bw0),
    bx0,
    by0,
  );

  const bGridY = by0 + 12;
  const bGridH = Math.max(30, bitAreaH - 14);
  const byteRows = narrow ? 2 : 1;
  const bytesPerRow = narrow ? 6 : 12;
  const byteGapX = narrow ? 4 : 5;
  const byteGapY = 4;
  const byteColW = Math.max(28, Math.floor((bw0 - byteGapX * (bytesPerRow - 1)) / bytesPerRow));
  const byteRowH = Math.max(24, Math.floor((bGridH - byteGapY * (byteRows - 1)) / byteRows));

  for (let byteIdx = 0; byteIdx < 12; byteIdx++) {
    const br = Math.floor(byteIdx / bytesPerRow);
    const bc = byteIdx % bytesPerRow;
    const ux = bx0 + bc * (byteColW + byteGapX);
    const uy = bGridY + br * (byteRowH + byteGapY);
    const origB = ctOrig[byteIdx] ?? 0;
    const tampB = ctTamp[byteIdx] ?? origB;
    const byteDiff = origB !== tampB;
    const hasFlip = (flipBit >> 3) === byteIdx;

    ctx.fillStyle = byteDiff ? hexAlpha(PAL.fault, 0.14) : (hasFlip ? hexAlpha(PAL.signal, 0.1) : PAL.face);
    ctx.fillRect(ux, uy, byteColW, byteRowH);
    ctx.strokeStyle = byteDiff ? PAL.fault : (hasFlip ? PAL.signal : PAL.rule);
    ctx.lineWidth = 1;
    ctx.strokeRect(ux + 0.5, uy + 0.5, byteColW - 1, byteRowH - 1);

    const hdrH = Math.min(14, Math.floor(byteRowH * 0.34));
    ctx.font = `600 ${narrow ? 7.6 : 8.4}px ${FONT_MONO}`;
    ctx.fillStyle = byteDiff ? PAL.fault : (hasFlip ? PAL.signal : PAL.ink);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hex2(tampB), ux + byteColW * 0.5, uy + hdrH * 0.5 + 1);

    // 8 clickable bit tiles in a crisp 4x2 sub-grid inside each byte box
    const subX = ux + 2;
    const subY = uy + hdrH + 2;
    const subW = Math.max(16, byteColW - 4);
    const subH = Math.max(10, byteRowH - hdrH - 4);
    const bwCell = Math.max(3, Math.floor((subW - 3) / 4));
    const bhCell = Math.max(4, Math.floor((subH - 1) / 2));

    for (let bi = 0; bi < 8; bi++) {
      const bit = byteIdx * 8 + bi;
      const bCol = bi % 4;
      const bRow = Math.floor(bi / 4);
      const tx = subX + bCol * (bwCell + 1);
      const ty = subY + bRow * (bhCell + 1);
      const bitVal = (tampB >> (7 - bi)) & 1;
      const origBit = (origB >> (7 - bi)) & 1;
      const isFlipped = bitVal !== origBit;
      const isTarget = bit === flipBit;
      const isHov = inRect(ptr, { x: tx, y: ty, w: bwCell, h: bhCell });

      bitHits.push({ bit, byteIdx, x: tx, y: ty, w: bwCell, h: bhCell });

      ctx.fillStyle = isFlipped
        ? PAL.fault
        : isTarget
          ? PAL.signal
          : bitVal
            ? hexAlpha(PAL.info, 0.32)
            : PAL.bed;
      ctx.fillRect(tx, ty, bwCell, bhCell);
      ctx.strokeStyle = isHov ? PAL.focus : (isTarget ? PAL.signal : (isFlipped ? PAL.fault : PAL.rule));
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, Math.max(1, bwCell - 1), Math.max(1, bhCell - 1));

      if (bwCell >= 10 && bhCell >= 9) {
        ctx.font = `600 7px ${FONT_MONO}`;
        ctx.fillStyle = isFlipped || isTarget ? PAL.bed : (bitVal ? PAL.ink : PAL.muted);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(bitVal), tx + bwCell * 0.5, ty + bhCell * 0.5 + 0.5);
      }
    }
  }

  // Sub-band B: Expected Tag vs Computed/Wire Tag 16-byte XOR-diff Comparator
  const tagY = by0 + bitAreaH + 4;
  let diffCnt = 0;
  for (let i = 0; i < 16; i++) {
    if ((expTag[i] ?? 0) !== (wireTag[i] ?? 0)) diffCnt++;
  }

  const drawTagStrip = (sx, sy, sw, label, bytes, cmpBytes) => {
    ctx.font = `600 7.8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(fitText(ctx, label, sw), sx, sy);
    const cy = sy + 11;
    const step = sw / 16;
    const cw = Math.max(10, Math.floor(step) - 1);
    const ch = narrow ? 14 : 18;
    for (let i = 0; i < 16; i++) {
      const cx = Math.round(sx + i * step);
      const diff = Boolean(cmpBytes && (bytes[i] ?? 0) !== (cmpBytes[i] ?? 0));
      ctx.fillStyle = diff ? hexAlpha(PAL.fault, 0.3) : (openOk ? hexAlpha(PAL.ok, 0.1) : PAL.face);
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = diff ? PAL.fault : (openOk ? hexAlpha(PAL.ok, 0.45) : PAL.rule);
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      ctx.font = `600 ${cw < 19 ? 7 : 8.2}px ${FONT_MONO}`;
      ctx.fillStyle = diff ? PAL.ink : (openOk ? PAL.ok : PAL.secondary);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hex2(bytes[i] ?? 0), cx + cw * 0.5, cy + ch * 0.5 + 0.5);
    }
  };

  if (narrow) {
    drawTagStrip(bx0, tagY, bw0, "EXPECTED TAG (128b):", expTag, null);
    drawTagStrip(bx0, tagY + 28, bw0, `COMPUTED TAG (Δ ${diffCnt}/16 B):`, wireTag, expTag);
  } else {
    const halfW = Math.floor((bw0 - 12) * 0.5);
    drawTagStrip(bx0, tagY + 4, halfW, "EXPECTED POLY1305 TAG (16 B):", expTag, null);
    drawTagStrip(bx0 + halfW + 12, tagY + 4, bw0 - halfW - 12, `COMPUTED / WIRE TAG (XOR Δ ${diffCnt}/16 B):`, wireTag, expTag);
  }

  // Verdict banner
  const vY = botPlate.innerY + botPlate.innerH - verdictH - 4;
  const vCol = openOk ? PAL.ok : PAL.fault;
  ctx.fillStyle = hexAlpha(vCol, 0.14);
  ctx.fillRect(bx0, vY, bw0, verdictH);
  ctx.strokeStyle = vCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx0 + 0.5, vY + 0.5, bw0 - 1, verdictH - 1);
  ctx.fillStyle = vCol;
  ctx.fillRect(bx0, vY, 3, verdictH);

  ctx.font = `600 ${narrow ? 8.2 : 9.2}px ${FONT_MONO}`;
  ctx.fillStyle = vCol;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const verdictMsg = openOk
    ? `CONSTANT-TIME OPEN OK · ct_eq=${ctEq ? 1 : 0} · POLY1305 TAG VERIFIED`
    : `AUTH REJECTED · ZERO PLAINTEXT RELEASED · ${AEAD_TAMPER_LONG[tamper]}`;
  ctx.fillText(fitText(ctx, verdictMsg, bw0 - 16), bx0 + 8, vY + verdictH * 0.5 + 0.5);

  ctx.restore();
  ctx.restore();

  return { bitHits, cellHits };
}

// ============================================================================
// STAGE 4: OPENSSH SSHSIG WIRE DISSECTOR & DRAGGABLE CERT VALIDITY TIMELINE
// ============================================================================
function buildDefaultSshSigBlob(nsStr = "git", fault = 0) {
  const out = [];
  const pushStr = (str) => {
    const len = str.length;
    out.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
    for (let i = 0; i < len; i++) out.push(str.charCodeAt(i) & 0xff);
  };
  const magic = fault === 1 ? "BADSIG" : "SSHSIG";
  for (let i = 0; i < 6; i++) out.push(magic.charCodeAt(i));
  const ver = fault === 2 ? 99 : 1;
  out.push((ver >>> 24) & 0xff, (ver >>> 16) & 0xff, (ver >>> 8) & 0xff, ver & 0xff);
  pushStr("ssh-ed25519:pubkey-blob");
  pushStr(nsStr);
  pushStr("");
  pushStr("sha256");
  pushStr("ed25519-sig-payload-0123456789abcdef");
  if (fault === 3) return Uint8Array.from(out.slice(0, Math.max(14, out.length - 18)));
  return Uint8Array.from(out);
}

function parseSshSigFields(blob, len, parseOk, errCode) {
  const fields = [];
  const pushField = (name, shortName, start, end, col, detail, bad) => {
    fields.push({ idx: fields.length, name, shortName, start, end: Math.min(len, end), col, detail, bad });
  };
  if (len >= 1) {
    const magicBytes = [];
    for (let i = 0; i < Math.min(6, len); i++) magicBytes.push(String.fromCharCode(blob[i] >= 32 && blob[i] < 127 ? blob[i] : 46));
    pushField('magic "SSHSIG"', "MAGIC", 0, Math.min(6, len), PAL.signal, `"${magicBytes.join("")}"`, !parseOk && errCode === 1);
  }
  if (len > 6) {
    const v = len >= 10
      ? (((blob[6] << 24) | (blob[7] << 16) | (blob[8] << 8) | blob[9]) >>> 0)
      : 0;
    pushField("version", "VER", 6, Math.min(10, len), PAL.warn, `u32=${v}`, !parseOk && errCode === 2);
  }
  const defs = [
    ["pubkey", "PUBKEY", PAL.info],
    ["namespace", "NS", PAL.ok],
    ["reserved", "RES", PAL.muted],
    ["hash_alg", "HASH", PAL.warn],
    ["sig_blob", "SIG", PAL.secondary],
  ];
  let p = 10;
  for (let k = 0; k < defs.length && p < len; k++) {
    const [name, shortName, col] = defs[k];
    if (p + 4 > len) {
      pushField(name, shortName, p, len, col, "TRUNC", !parseOk && errCode === 3);
      break;
    }
    const slen = (((blob[p] << 24) | (blob[p + 1] << 16) | (blob[p + 2] << 8) | blob[p + 3]) >>> 0);
    const expectedEnd = p + 4 + slen;
    const truncated = expectedEnd > len;
    const end = Math.min(len, expectedEnd);
    let preview = `4+${slen}B`;
    if (slen > 0 && slen <= 16 && p + 4 + slen <= len && (name === "namespace" || name === "hash_alg")) {
      let ascii = "";
      for (let i = p + 4; i < end; i++) {
        const ch = blob[i];
        ascii += ch >= 32 && ch < 127 ? String.fromCharCode(ch) : ".";
      }
      preview = `"${ascii}" (${slen}B)`;
    }
    pushField(name, shortName, p, end, col, truncated ? `TRUNC (${end - p}/${4 + slen}B)` : preview, truncated || (!parseOk && errCode === 3 && k === defs.length - 1));
    p = end;
  }
  return fields;
}

export function drawSshStage(ctx, w, h, state = {}) {
  const s = state || {};
  const W = Math.max(240, Math.round(fin(w, 900)));
  const H = Math.max(240, Math.round(fin(h, 600)));
  const narrow = W < 560;
  const pad = narrow ? 6 : 8;
  const ptr = getPointer(s);

  const nsIdx = clamp(s.ns ?? 0, 0, 2) | 0;
  const nsName = s.nsName || (s.snap && s.snap.ns) || SSH_NS[nsIdx];
  const fault = clamp(s.fault ?? 0, 0, 3) | 0;
  const redact = Boolean(s.redact);
  const parseOk = s.parseOk !== undefined ? (Number(s.parseOk) !== 0 && s.parseOk !== false) : fault === 0;
  const errCode = clamp(s.errCode ?? (parseOk ? 0 : fault), 0, 3) | 0;
  const keyIdx = clamp(s.keyIdx ?? 0, 0, 2) | 0;
  const fp = s.fp || "SHA256:k4J8m2Vq9Px1wR7sT0yN6bC3fH5dL8zA2eU4gI9oK1M";

  const minHr = -12;
  const maxHr = 84;
  const nowHr = clamp(s.nowHr ?? 24, minHr, maxHr);
  const validAfterHr = fin(s.validAfterHr, 0);
  let validBeforeHr = Number.isFinite(s.validBeforeHr) ? s.validBeforeHr : 48;
  if (!Number.isFinite(s.validBeforeHr) && s.certStat !== undefined && Number(s.certStat) === 0 && nowHr > 48) {
    validBeforeHr = 72;
  }
  const certStat = s.certStat !== undefined
    ? clamp(s.certStat, 0, 2) | 0
    : (nowHr < validAfterHr ? 1 : nowHr > validBeforeHr ? 2 : 0);

  const defaultBlob = buildDefaultSshSigBlob(nsName, fault);
  const sigBlob = toBytes(s.sigBlob, defaultBlob);
  const sigLen = clamp(s.sigBlobLen ?? sigBlob.length, 1, Math.min(256, sigBlob.length)) | 0;
  const fields = parseSshSigFields(sigBlob, sigLen, parseOk, errCode);

  const fieldHits = [];

  ctx.save();
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(0, 0, W, H);

  const certCol = certStat === 0 ? PAL.ok : (certStat === 1 ? PAL.warn : PAL.fault);
  const hh = drawHeaderBar(
    ctx,
    W,
    "04 · OPENSSH SSHSIG v1 WIRE DISSECTOR & CERT-V01 WINDOW",
    "04 SSHSIG / CERT",
    [
      { text: `ns=${nsName}`, color: PAL.info, border: PAL.rule },
      { text: `CERT ${SSH_CERT_STATS[certStat]}`, color: certCol, border: certCol },
      {
        text: parseOk ? "SSHSIG OK" : SSH_ERRS[errCode],
        color: parseOk ? PAL.ok : PAL.fault,
        bg: hexAlpha(parseOk ? PAL.ok : PAL.fault, 0.12),
        border: parseOk ? PAL.ok : PAL.fault,
      },
    ],
  );

  const bodyY = hh + pad;
  const bodyW = W - pad * 2;
  const bodyH = Math.max(160, H - bodyY - pad);
  const topH = Math.round(bodyH * (narrow ? 0.56 : 0.57)) - Math.round(pad * 0.5);
  const botY = bodyY + topH + pad;
  const botH = Math.max(96, bodyH - topH - pad);

  // ---- TOP PANE: OpenSSH SSHSIG & Keyblob Wire Dissector ----
  const topPlate = drawPlate(
    ctx,
    pad,
    bodyY,
    bodyW,
    topH,
    narrow ? "SSHSIG WIRE DISSECTOR" : "OPENSSH SSHSIG v1 & KEYBLOB WIRE DISSECTOR",
    parseOk ? `${sigLen}B LEN-PREFIXED OK` : `FAULT: ${SSH_ERRS[errCode]}`,
    parseOk ? PAL.info : PAL.fault,
    parseOk ? PAL.rule : PAL.fault,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(topPlate.innerX, topPlate.innerY, topPlate.innerW, topPlate.innerH);
  ctx.clip();

  const tx0 = topPlate.innerX + 7;
  const tw0 = topPlate.innerW - 14;
  let ty = topPlate.innerY + 6;

  // SHA256 Key Fingerprint Header Strip + 5x5 deterministic key glyph
  const fpBoxH = narrow ? 28 : 34;
  ctx.fillStyle = PAL.face;
  ctx.fillRect(tx0, ty, tw0, fpBoxH);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(tx0 + 0.5, ty + 0.5, tw0 - 1, fpBoxH - 1);

  const glyphS = fpBoxH - 8;
  const gx = tx0 + 5;
  const gy = ty + 4;
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(gx, gy, glyphS, glyphS);
  ctx.strokeStyle = PAL.edge;
  ctx.strokeRect(gx + 0.5, gy + 0.5, glyphS - 1, glyphS - 1);
  const gCell = Math.max(2, Math.floor((glyphS - 4) / 5));
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const code = fp.charCodeAt(7 + ((r * 3 + c) % Math.max(1, fp.length - 7))) || 65;
      if (((code + r * 5 + c * 9) & 1) === 1) {
        ctx.fillStyle = ((code >> 2) & 3) === 0 ? PAL.info : PAL.ok;
        ctx.fillRect(gx + 2 + c * gCell, gy + 2 + r * gCell, gCell - 1, gCell - 1);
        if (c < 2) ctx.fillRect(gx + 2 + (4 - c) * gCell, gy + 2 + r * gCell, gCell - 1, gCell - 1);
      }
    }
  }

  const fpTextX = gx + glyphS + 8;
  const fpAvailW = Math.max(40, tw0 - (fpTextX - tx0) - 8);
  ctx.font = `500 7.6px ${FONT_MONO}`;
  ctx.fillStyle = PAL.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    fitText(ctx, `KEY SLOT #${keyIdx + 1} · ssh-ed25519${redact ? " · [REDACTED]" : ""}`, fpAvailW),
    fpTextX,
    ty + 4,
  );
  ctx.font = `600 ${narrow ? 8.2 : 9.4}px ${FONT_MONO}`;
  ctx.fillStyle = PAL.ok;
  ctx.textBaseline = "bottom";
  ctx.fillText(fitText(ctx, fp, fpAvailW), fpTextX, ty + fpBoxH - 4);
  ty += fpBoxH + 6;

  if (!parseOk) {
    drawFaultBanner(ctx, tx0, ty, tw0, 18, `SSHSIG PROTOCOL FAULT · ${SSH_ERRS[errCode]}`);
    ty += 23;
  }

  // Structured Protocol Field Frames (clickable fieldHits)
  const fCount = Math.max(1, fields.length);
  const fRows = narrow ? 2 : 1;
  const perRow = narrow ? Math.ceil(fCount / 2) : fCount;
  const fGap = narrow ? 4 : 5;
  const fFrameH = narrow ? 30 : 40;

  let activeField = Number.isInteger(s.hoverField) && s.hoverField >= 0
    ? s.hoverField
    : (Number.isInteger(s.selectedField) && s.selectedField >= 0 ? s.selectedField : -1);

  const frameRects = [];
  for (let i = 0; i < fields.length; i++) {
    const r = Math.floor(i / perRow);
    const c = i % perRow;
    const colsInRow = r === fRows - 1 ? Math.max(1, fields.length - r * perRow) : perRow;
    const fw = Math.max(24, Math.floor((tw0 - fGap * (colsInRow - 1)) / colsInRow));
    const fx = tx0 + c * (fw + fGap);
    const fy = ty + r * (fFrameH + fGap);
    frameRects.push({ x: fx, y: fy, w: fw, h: fFrameH });
    if (ptr && inRect(ptr, { x: fx, y: fy, w: fw, h: fFrameH })) {
      activeField = i;
    }
  }
  if (activeField < 0 && fields.length > 0) {
    const badIdx = fields.findIndex((f) => f.bad);
    activeField = badIdx >= 0 ? badIdx : 0;
  }

  for (let i = 0; i < fields.length; i++) {
    const fld = fields[i];
    const fr = frameRects[i];
    const isAct = i === activeField;
    const isBad = fld.bad;
    const col = isBad ? PAL.fault : (isAct ? PAL.signal : fld.col);

    fieldHits.push({ idx: i, name: fld.name, x: fr.x, y: fr.y, w: fr.w, h: fr.h });

    ctx.fillStyle = isBad ? hexAlpha(PAL.fault, 0.18) : (isAct ? hexAlpha(PAL.signal, 0.14) : PAL.face);
    ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
    ctx.strokeStyle = isBad ? PAL.fault : (isAct ? PAL.signal : hexAlpha(fld.col, 0.55));
    ctx.lineWidth = 1;
    ctx.strokeRect(fr.x + 0.5, fr.y + 0.5, fr.w - 1, fr.h - 1);
    ctx.fillStyle = col;
    ctx.fillRect(fr.x, fr.y, fr.w, 2);

    ctx.font = `600 ${narrow ? 7.6 : 8.4}px ${FONT_MONO}`;
    ctx.fillStyle = col;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(fitText(ctx, narrow ? fld.shortName : fld.name, fr.w - 8), fr.x + 4, fr.y + 5);

    ctx.font = `500 ${narrow ? 7.4 : 8}px ${FONT_MONO}`;
    ctx.fillStyle = PAL.ink;
    ctx.textBaseline = "bottom";
    const sub = narrow ? `+${fld.start}..${fld.end}` : `${fld.detail} · +${fld.start}`;
    ctx.fillText(fitText(ctx, sub, fr.w - 8), fr.x + 4, fr.y + fr.h - 4);
  }

  ty += fRows * fFrameH + (fRows - 1) * fGap + 7;

  // Color-coded wire hex grid underneath
  const hexAvailH = topPlate.innerY + topPlate.innerH - ty - 5;
  if (hexAvailH >= 18) {
    const hCols = narrow ? 12 : (W >= 1040 ? 24 : 20);
    const hMaxRows = Math.max(1, Math.min(Math.ceil(sigLen / hCols), Math.floor(hexAvailH / 16)));
    const hStepX = tw0 / hCols;
    const hCellW = Math.max(12, Math.floor(hStepX) - 2);
    const hCellH = clamp(Math.floor(hexAvailH / hMaxRows) - 2, 13, 19);
    const hShow = Math.min(sigLen, hCols * hMaxRows);
    const actFld = activeField >= 0 && activeField < fields.length ? fields[activeField] : null;

    for (let i = 0; i < hShow; i++) {
      const r = Math.floor(i / hCols);
      const c = i % hCols;
      const hx = Math.round(tx0 + c * hStepX);
      const hy = Math.round(ty + r * (hCellH + 2));

      let segCol = PAL.muted;
      let isFaultB = false;
      for (let k = 0; k < fields.length; k++) {
        if (i >= fields[k].start && i < fields[k].end) {
          segCol = fields[k].col;
          isFaultB = fields[k].bad;
          break;
        }
      }
      const inAct = Boolean(actFld && i >= actFld.start && i < actFld.end);
      ctx.fillStyle = isFaultB
        ? hexAlpha(PAL.fault, 0.28)
        : hexAlpha(segCol, inAct ? 0.24 : 0.08);
      ctx.fillRect(hx, hy, hCellW, hCellH);
      ctx.strokeStyle = isFaultB ? PAL.fault : (inAct ? PAL.signal : hexAlpha(segCol, 0.4));
      ctx.lineWidth = 1;
      ctx.strokeRect(hx + 0.5, hy + 0.5, hCellW - 1, hCellH - 1);

      ctx.font = `600 ${hCellW < 22 ? 7.2 : 8.2}px ${FONT_MONO}`;
      ctx.fillStyle = isFaultB ? PAL.ink : segCol;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hex2(sigBlob[i]), hx + hCellW * 0.5, hy + hCellH * 0.5 + 0.5);
    }
  }
  ctx.restore();

  // ---- BOTTOM PANE: Interactive Draggable SSH Certificate Validity Window Timeline ----
  const botPlate = drawPlate(
    ctx,
    pad,
    botY,
    bodyW,
    botH,
    narrow ? "CERT-V01 VALIDITY TIMELINE" : "INTERACTIVE SSH CERTIFICATE VALIDITY WINDOW TIMELINE (DRAG NOW)",
    `NOW ${nowHr >= 0 ? "+" : ""}${Math.round(nowHr)}h · ${SSH_CERT_STATS[certStat]}`,
    certCol,
    certStat === 2 ? PAL.fault : PAL.rule,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(botPlate.innerX, botPlate.innerY, botPlate.innerW, botPlate.innerH);
  ctx.clip();

  const tlPadX = narrow ? 10 : 16;
  const tlX = Math.round(botPlate.innerX + tlPadX);
  const tlW = Math.max(80, Math.round(botPlate.innerW - tlPadX * 2));
  const topLabelH = 22;
  const rulerH = 20;
  const footH = botPlate.innerH >= 110 ? 22 : 14;
  const tlY = Math.round(botPlate.innerY + topLabelH + 6);
  const tlH = clamp(Math.round(botPlate.innerH - topLabelH - rulerH - footH - 12), 28, 62);

  const timelineRect = { x: tlX, y: tlY, w: tlW, h: tlH, minHr, maxHr };
  const mapHrX = (hr) => tlX + ((clamp(hr, minHr, maxHr) - minHr) / (maxHr - minHr)) * tlW;

  const xStart = Math.round(mapHrX(validAfterHr));
  const xEnd = Math.round(mapHrX(validBeforeHr));
  const xNow = Math.round(mapHrX(nowHr));

  // Pre-valid zone [-12h .. 0h]
  ctx.fillStyle = hexAlpha(PAL.warn, 0.16);
  ctx.fillRect(tlX, tlY, Math.max(0, xStart - tlX), tlH);

  // Valid band [0h .. +48h] (or +validBeforeHr)
  ctx.fillStyle = hexAlpha(PAL.ok, 0.18);
  ctx.fillRect(xStart, tlY, Math.max(0, xEnd - xStart), tlH);

  // Expired zone [+48h .. +84h]
  ctx.fillStyle = hexAlpha(PAL.fault, 0.18);
  ctx.fillRect(xEnd, tlY, Math.max(0, tlX + tlW - xEnd), tlH);

  // Top zone color bars
  ctx.fillStyle = PAL.warn;
  ctx.fillRect(tlX, tlY, Math.max(0, xStart - tlX), 2);
  ctx.fillStyle = PAL.ok;
  ctx.fillRect(xStart, tlY, Math.max(0, xEnd - xStart), 2);
  ctx.fillStyle = PAL.fault;
  ctx.fillRect(xEnd, tlY, Math.max(0, tlX + tlW - xEnd), 2);

  // Outer timeline border + vertical zone boundaries
  ctx.strokeStyle = PAL.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(tlX + 0.5, tlY + 0.5, tlW - 1, tlH - 1);

  ctx.strokeStyle = PAL.ok;
  ctx.beginPath();
  ctx.moveTo(xStart + 0.5, tlY);
  ctx.lineTo(xStart + 0.5, tlY + tlH);
  ctx.stroke();

  ctx.strokeStyle = PAL.fault;
  ctx.beginPath();
  ctx.moveTo(xEnd + 0.5, tlY);
  ctx.lineTo(xEnd + 0.5, tlY + tlH);
  ctx.stroke();

  // Zone text labels inside bands
  ctx.font = `600 ${narrow ? 7.6 : 8.8}px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const preW = xStart - tlX;
  const valW = xEnd - xStart;
  const expW = tlX + tlW - xEnd;
  if (preW >= 34) {
    ctx.fillStyle = PAL.warn;
    ctx.fillText(fitText(ctx, narrow ? "PRE" : "NOT YET", preW - 6), tlX + preW * 0.5, tlY + tlH * 0.5 + 1);
  }
  if (valW >= 60) {
    ctx.fillStyle = PAL.ok;
    const vText = narrow ? `VALID 0..+${validBeforeHr}h` : `VALID AFTER ${validAfterHr}h  ·  VALID BEFORE +${validBeforeHr}h`;
    ctx.fillText(fitText(ctx, vText, valW - 10), xStart + valW * 0.5, tlY + tlH * 0.5 + 1);
  }
  if (expW >= 42) {
    ctx.fillStyle = PAL.fault;
    ctx.fillText(fitText(ctx, "EXPIRED", expW - 6), xEnd + expW * 0.5, tlY + tlH * 0.5 + 1);
  }

  // Ruler ticks below timeline
  const tickStep = narrow ? 24 : 12;
  ctx.font = `500 7.8px ${FONT_MONO}`;
  ctx.textBaseline = "top";
  for (let hr = minHr; hr <= maxHr; hr += tickStep) {
    const tx = Math.round(mapHrX(hr));
    const isBound = hr === validAfterHr || hr === validBeforeHr;
    ctx.strokeStyle = isBound ? PAL.ink : PAL.rule;
    ctx.beginPath();
    ctx.moveTo(tx + 0.5, tlY + tlH);
    ctx.lineTo(tx + 0.5, tlY + tlH + (isBound ? 6 : 4));
    ctx.stroke();

    ctx.fillStyle = isBound ? PAL.ink : PAL.muted;
    ctx.textAlign = hr === minHr ? "left" : hr === maxHr ? "right" : "center";
    ctx.fillText(`${hr > 0 ? "+" : ""}${hr}h`, tx, tlY + tlH + 7);
  }

  // Machined square #ff713d draggable NOW reticle
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(xNow - 1, tlY - 4, 2, tlH + 8);

  const handleW = 12;
  const handleH = Math.min(20, Math.max(12, tlH - 10));
  const hx = Math.round(xNow - handleW * 0.5);
  const hy = Math.round(tlY + (tlH - handleH) * 0.5);
  ctx.fillStyle = PAL.bed;
  ctx.fillRect(hx, hy, handleW, handleH);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(hx + 0.5, hy + 0.5, handleW - 1, handleH - 1);
  // Crisp square machined grip notches
  ctx.fillStyle = PAL.signal;
  ctx.fillRect(hx + 3, hy + 3, 1, handleH - 6);
  ctx.fillRect(hx + 6, hy + 3, 1, handleH - 6);
  ctx.fillRect(hx + 9, hy + 3, 1, handleH - 6);

  // Floating clamped NOW readout tag above timeline
  const tagText = `NOW ${nowHr >= 0 ? "+" : ""}${Math.round(nowHr)}h · ${SSH_CERT_STATS[certStat]}`;
  ctx.font = `600 ${narrow ? 8 : 8.8}px ${FONT_MONO}`;
  const tagW = Math.ceil(ctx.measureText(tagText).width) + 12;
  const tagH = 16;
  const tagX = Math.round(clamp(xNow - tagW * 0.5, tlX, tlX + tlW - tagW));
  const tagY = Math.max(botPlate.innerY + 3, tlY - tagH - 6);

  ctx.fillStyle = PAL.bed;
  ctx.fillRect(tagX, tagY, tagW, tagH);
  ctx.strokeStyle = PAL.signal;
  ctx.lineWidth = 1;
  ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagW - 1, tagH - 1);
  ctx.fillStyle = certCol;
  ctx.fillRect(tagX, tagY, 3, tagH);
  ctx.fillStyle = PAL.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tagText, tagX + tagW * 0.5 + 1, tagY + tagH * 0.5 + 0.5);

  // Bottom cert-v01 summary line
  const footY = botPlate.innerY + botPlate.innerH - 7;
  if (footY > tlY + tlH + 17) {
    ctx.font = `500 8px ${FONT_MONO}`;
    ctx.fillStyle = PAL.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      fitText(ctx, `ssh-ed25519-cert-v01@openssh.com · VALID [${validAfterHr}h..+${validBeforeHr}h] · SCRUB [-12h..+84h]`, tlW),
      tlX,
      footY,
    );
  }

  ctx.restore();
  ctx.restore();

  return { timelineRect, fieldHits };
}
