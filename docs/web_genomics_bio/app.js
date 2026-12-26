// SPDX-License-Identifier: MIT
// GENOMICS BIO · Seq Align, Phylo Tree, RNA Fold & Protein Chem (Zero-Import Blood WASM #75)

import {
  PAL,
  drawSeqAlignStage,
  drawPhyloStage,
  drawRnaFoldStage,
  drawProteinStage,
} from "../components/bio/bio_scopes.js";

const $ = (id) => (typeof document !== "undefined" ? document.getElementById(id) : null);
const all = (sel) => (typeof document !== "undefined" ? [...document.querySelectorAll(sel)] : []);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const MODES = ["seq_align", "phylo_tree", "rna_fold", "protein_chem"];
const ALN_PRESETS = ["Hemoglobin", "Zinc Finger", "TATA DNA", "CRISPR Indel"];
const PHY_PRESETS = ["Primate Cyt-b", "Long-Branch", "Ultrametric"];
const PHY_MODELS = ["JC69", "K2P", "p-dist"];
const PHY_TAXA = ["Human", "Chimp", "Gorilla", "Orang", "Gibbon", "Macaque"];
const RNA_PRESETS = ["UUCG Hairpin", "GNRA Loop", "Tandem Stems", "Cloverleaf"];
const PRO_PRESETS = ["TM Channel", "Acidic Helix", "Basic Defensin", "Kinase ORF"];

const MODE_PRESETS = [
  ALN_PRESETS.map((label, i) => ({ value: String(i), label })),
  PHY_PRESETS.map((label, i) => ({ value: String(i), label })),
  RNA_PRESETS.map((label, i) => ({ value: String(i), label })),
  PRO_PRESETS.map((label, i) => ({ value: String(i), label })),
];

// Exact WASM linear memory offsets
const OFF = {
  ALN_DP: 1024, ALN_Q: 18000, ALN_T: 18064, ALN_AQ: 18128, ALN_AT: 18224, ALN_CIGAR: 18320,
  ALN_FMTXT: 18416, ALN_FMPAT: 18512, ALN_BWT: 18544, ALN_FM_HITS: 18880, ALN_PATH: 19136,
  PHY_SEQS: 20480, PHY_DMAT: 20736, PHY_PMAT: 20992, PHY_NODES: 21248,
  RNA_SEQ: 28672, RNA_DB: 28736, RNA_PAIRS: 28928, RNA_MTN: 29184, RNA_BPP: 65984, RNA_ENT: 71168,
  PRO_DNA: 73728, PRO_AA: 74112, PRO_SS: 74208, PRO_ORFS: 74368, PRO_TITR: 74624, PRO_KD: 74880, PRO_KD_RAW: 75392, PRO_TM: 75904,
  ALN_SNAP: 81920, PHY_SNAP: 82944, RNA_SNAP: 83968, PRO_SNAP: 84992,
};

// Global state register indices (basePtr + index * 4)
const G = {
  MODE: 0, FRAME: 1, SEED: 2, RUN: 3, HASH: 4, TIME: 5,
  ALN_PRESET: 16, ALN_LOCAL: 17, ALN_MATRIX: 18, ALN_GAP_OPEN: 19, ALN_GAP_EXT: 20, ALN_FM_PAT: 21,
  ALN_SCORE: 22, ALN_VERIFIED: 23, ALN_QLEN: 24, ALN_TLEN: 25, ALN_ALEN: 26, ALN_CIGAR_LEN: 27,
  ALN_MATCHES: 28, ALN_GAPS: 29, ALN_PATH_LEN: 30, ALN_FM_TLEN: 31, ALN_FM_PLEN: 32, ALN_FM_CNT: 33, ALN_RUNS: 34, ALN_SNAP_LEN: 35,
  PHY_PRESET: 40, PHY_MODEL: 41, PHY_ALGO: 42, PHY_PERTURB: 43, PHY_TAXA: 44, PHY_NODES: 45, PHY_ROOT: 46,
  PHY_TOT_LEN: 47, PHY_RMSE: 48, PHY_MAX_ERR: 49, PHY_RF_DIST: 50, PHY_RF_REF: 51, PHY_ULTRAMETRIC: 52, PHY_EVALS: 53, PHY_SNAP_LEN: 54,
  RNA_PRESET: 64, RNA_ALGO: 65, RNA_TEMP_C: 66, RNA_MIN_LOOP: 67, RNA_LEN: 68, RNA_MFE_CAL: 69,
  RNA_PAIRS: 70, RNA_NUSS_PAIRS: 71, RNA_STEMS: 72, RNA_GNRA: 73, RNA_ENS_DG: 74, RNA_MEAN_ENT: 75, RNA_MAX_MTN: 76, RNA_EVALS: 77, RNA_SNAP_LEN: 78,
  PRO_PRESET: 88, PRO_PH_X10: 89, PRO_TM_WIN: 90, PRO_TM_THR_X10: 91, PRO_MASS_MODE: 92, PRO_DNA_LEN: 93, PRO_AA_LEN: 94,
  PRO_ORF_CNT: 95, PRO_BEST_FRAME: 96, PRO_MW: 97, PRO_EXT_RED: 98, PRO_EXT_OX: 99, PRO_PI: 100, PRO_Q_PROBE: 101,
  PRO_GRAVY: 102, PRO_TM_CNT: 103, PRO_HELIX_PCT: 104, PRO_SHEET_PCT: 105, PRO_TURN_PCT: 106, PRO_KD_LEN: 107, PRO_EVALS: 108, PRO_SNAP_LEN: 109,
};

const TOOLS = [
  { name: "get_state", description: "Return deterministic Studio #75 Bioinformatics snapshot across all 4 engines.", inputSchema: { type: "object", properties: {} } },
  { name: "set_mode", description: "Switch active mode (0=seq_align, 1=phylo_tree, 2=rna_fold, 3=protein_chem).", inputSchema: { type: "object", properties: { mode: { type: "number" } }, required: ["mode"] } },
  { name: "align_action", description: "Seq align action (1=preset 0..3, 2=toggle SW/NW, 3=toggle BLOSUM62/DNA, 4=fm_pat 0..3, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "phylo_action", description: "Phylo action (1=preset 0..2, 2=toggle NJ/UPGMA, 3=model 0..2, 4=perturb 0..10, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "rna_action", description: "RNA action (1=preset 0..3, 2=toggle Zuker/Nussinov, 3=temp_c 10..85, 4=min_loop, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "protein_action", description: "Protein action (1=preset 0..3, 2=ph_x10 0..140, 3=toggle mass mode, 4=tm_win 5..21, 5=reset).", inputSchema: { type: "object", properties: { act: { type: "number" }, arg: { type: "number" } }, required: ["act"] } },
  { name: "set_param", description: "Set parameter pid (3=gap_open, 4=gap_ext, 5=fm_pat, 11=model, 13=perturb, 22=temp_c, 23=min_loop, 31=ph_x10, 32=tm_win, 33=tm_thr_x10).", inputSchema: { type: "object", properties: { pid: { type: "number" }, val: { type: "number" } }, required: ["pid", "val"] } },
];

const ui = typeof StudioUI !== "undefined" ? StudioUI : {
  initialMode: () => 0,
  loadFonts: () => Promise.resolve(),
  edges: "square",
  reduced: false,
};

const decoder = new TextDecoder("utf-8");

let wasm = null;
let memory = null;
let basePtr = 0;
let telPtr = 0;
let snapPtrs = [0, 0, 0, 0];
let wasmBytes = 0;
let importCount = 0;
let exportCount = 0;
let ready = false;
let currentMode = 0;
let edges = ui.edges || "square";
let reducedMotion = Boolean(ui.reduced);
let presetConfiguredMode = -1;

// Interactive canvas state
let pointer = { x: 0, y: 0, inside: false };
let selectedCell = null;
let hoverCell = null;
let selectedTaxon = -1;
let hoverTaxon = -1;
let selectedBase = -1;
let hoverBase = -1;
let selectedRes = -1;
let hoverRes = -1;
let dragKind = null; // "ph" | null
let lastHit = null;
let lastTapeKey = "";
let lastTapePlain = "";
let lastTs = 0;
let rafId = 0;
let noticeTimer = 0;
let wakeTimer = 0;

if (typeof window !== "undefined") {
  const qs = new URLSearchParams(window.location.search);
  const m = qs.get("mode");
  if (/^[0-3]$/.test(m || "")) currentMode = Number(m);
  if (qs.has("reduced")) reducedMotion = qs.get("reduced") === "1";
}

const gU32 = () => new Uint32Array(memory.buffer, basePtr, 128);
const gI32 = () => new Int32Array(memory.buffer, basePtr, 128);
const gF32 = () => new Float32Array(memory.buffer, basePtr, 128);
const telU32 = () => new Uint32Array(memory.buffer, telPtr, 120);
const gU32At = (off, n) => new Uint32Array(memory.buffer, basePtr + off, n);
const gI32At = (off, n) => new Int32Array(memory.buffer, basePtr + off, n);
const gF32At = (off, n) => new Float32Array(memory.buffer, basePtr + off, n);
const utf8 = (off, len) => (len > 0 ? decoder.decode(new Uint8Array(memory.buffer, basePtr + off, len)) : "");
const snapStr = (m, len) => (len > 0 && snapPtrs[m] ? decoder.decode(new Uint8Array(memory.buffer, snapPtrs[m], len)) : "{}");
const hex32 = (v) => "0x" + (v >>> 0).toString(16).padStart(8, "0");

function setText(id, text) {
  const el = $(id);
  if (el && el.textContent !== text) el.textContent = text;
}

function notice(msg, ms = 2600) {
  const el = $("notice");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(noticeTimer);
  if (ms > 0) noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function formatClock(sec) {
  const t = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mm = Math.floor(t / 60);
  const ss = Math.floor(t % 60);
  const cc = Math.floor((t - Math.floor(t)) * 100);
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${String(cc).padStart(2, "0")}`;
}

function setSliderFill(el, val, min, max) {
  if (!el) return;
  const pct = clamp(((val - min) / Math.max(1e-6, max - min)) * 100, 0, 100);
  el.value = String(val);
  el.style.setProperty("--at", `${pct.toFixed(1)}%`);
}

function setEdges(next) {
  edges = ["square", "chamfered", "rounded"].includes(next) ? next : "square";
  if (typeof document !== "undefined") document.documentElement.dataset.edges = edges;
}

function setReducedMotion(v) {
  reducedMotion = Boolean(v);
  if (typeof document !== "undefined") document.documentElement.dataset.reducedMotion = String(reducedMotion);
  if (reducedMotion && wasm) {
    wasm.set_run(0);
    syncUi();
  }
}

function setClean(on) {
  if (typeof document === "undefined") return;
  document.body.classList.toggle("clean", Boolean(on));
  const btn = $("clean");
  if (btn) btn.setAttribute("aria-pressed", String(Boolean(on)));
  render();
}

function wakeCleanExit() {
  if (typeof document === "undefined" || !document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => document.body.classList.remove("wake"), 1600);
}

function applyModeTabUi(mode) {
  for (let i = 0; i < 4; i++) {
    const active = i === mode;
    const btn = $("mode-" + i);
    if (btn) {
      btn.setAttribute("aria-current", active ? "true" : "false");
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
    }
    const panel = $("panel-" + i);
    if (panel) panel.hidden = !active;
  }
  for (const c of all(".eng-cell")) {
    c.classList.toggle("is-current", Number(c.dataset.jumpMode) === mode);
  }
}

applyModeTabUi(currentMode);

function syncPresetOptions(mode, curVal) {
  const sel = $("preset");
  if (!sel) return;
  if (presetConfiguredMode !== mode) {
    sel.textContent = "";
    for (const opt of MODE_PRESETS[mode] || []) {
      const o = document.createElement("option");
      o.value = opt.value;
      o.textContent = opt.label;
      sel.appendChild(o);
    }
    presetConfiguredMode = mode;
  }
  const sVal = String(curVal);
  if (sel.value !== sVal) sel.value = sVal;
}

function buildNewick(nn, root, nodesU, nodesF) {
  if (nn < 6 || root >= nn) return "(Human,Chimp,Gorilla,Orang,Gibbon,Macaque);";
  const children = Array.from({ length: nn }, () => []);
  for (let i = 0; i < nn; i++) {
    const par = nodesU[i * 8];
    if (par < nn && par !== i) children[par].push(i);
  }
  const seen = new Set();
  function emit(idx) {
    if (seen.has(idx)) return "";
    seen.add(idx);
    const bl = Number.isFinite(nodesF[idx * 8 + 4]) ? nodesF[idx * 8 + 4] : 0;
    const blTxt = idx === root ? "" : `:${bl.toFixed(3)}`;
    if (idx < 6 || children[idx].length === 0) {
      return `${PHY_TAXA[idx] || "T" + idx}${blTxt}`;
    }
    const kids = children[idx].map(emit).filter(Boolean);
    return `(${kids.join(",")})${blTxt}`;
  }
  return emit(root) + ";";
}

function residueClass(ch, isProt) {
  if (ch === "-") return "tk-gap";
  if (!isProt) {
    if (ch === "A") return "nt-a";
    if (ch === "T" || ch === "U") return "nt-u";
    if (ch === "G") return "nt-g";
    if (ch === "C") return "nt-c";
    return "tk-mut";
  }
  if ("AVILMFWP".includes(ch)) return "aa-hyd";
  if ("STNQYC".includes(ch)) return "aa-pol";
  if ("KRH".includes(ch)) return "aa-pos";
  if ("DE".includes(ch)) return "aa-neg";
  return "";
}

function makeSpan(cls, text) {
  const s = document.createElement("span");
  if (cls) s.className = cls;
  s.textContent = text;
  return s;
}

function renderFastaTape(mode, u, iv) {
  const track = $("tape-seq");
  const badge = $("tape-badge");
  if (!track || !badge) return;

  if (mode === 0) {
    const alen = clamp(u[G.ALN_ALEN], 0, 96) | 0;
    const aq = utf8(OFF.ALN_AQ, alen);
    const at = utf8(OFF.ALN_AT, alen);
    const cigar = utf8(OFF.ALN_CIGAR, clamp(u[G.ALN_CIGAR_LEN], 0, 64));
    const isProt = u[G.ALN_MATRIX] !== 0;
    const key = `0:${aq}:${at}:${cigar}:${isProt}:${u[G.ALN_PRESET]}`;
    if (key === lastTapeKey) return;
    lastTapeKey = key;

    badge.textContent = "FASTA";
    badge.dataset.tone = "info";
    lastTapePlain = `>QUERY_${ALN_PRESETS[u[G.ALN_PRESET]] || "SEQ"} CIGAR=${cigar}\n${aq}\n>TARGET_${ALN_PRESETS[u[G.ALN_PRESET]] || "SEQ"}\n${at}`;

    const frag = document.createDocumentFragment();
    frag.appendChild(makeSpan("tape-lbl", ">Q"));
    for (let i = 0; i < aq.length; i++) frag.appendChild(makeSpan("tape-ch " + residueClass(aq[i], isProt), aq[i]));
    frag.appendChild(makeSpan("tape-sep", "|"));
    frag.appendChild(makeSpan("tape-lbl", "CIGAR"));
    frag.appendChild(makeSpan("tape-ch tk-warn", cigar || "--"));
    frag.appendChild(makeSpan("tape-sep", "|"));
    frag.appendChild(makeSpan("tape-lbl", ">T"));
    for (let i = 0; i < at.length; i++) frag.appendChild(makeSpan("tape-ch " + residueClass(at[i], isProt), at[i]));
    track.replaceChildren(frag);
    return;
  }

  if (mode === 1) {
    const nn = clamp(u[G.PHY_NODES], 0, 16) | 0;
    const root = clamp(u[G.PHY_ROOT], 0, Math.max(0, nn - 1)) | 0;
    const nodesU = gU32At(OFF.PHY_NODES, 16 * 8);
    const nodesF = gF32At(OFF.PHY_NODES, 16 * 8);
    const newick = buildNewick(nn, root, nodesU, nodesF);
    const activeTaxon = hoverTaxon >= 0 ? hoverTaxon : selectedTaxon;
    const key = `1:${newick}:${activeTaxon}`;
    if (key === lastTapeKey) return;
    lastTapeKey = key;

    badge.textContent = "NEWICK";
    badge.dataset.tone = "ok";
    lastTapePlain = newick;

    const frag = document.createDocumentFragment();
    const parts = newick.split(/([(),:;])/g);
    const focusName = activeTaxon >= 0 ? PHY_TAXA[activeTaxon] : "";
    for (const tok of parts) {
      if (!tok) continue;
      if ("(),:;".includes(tok)) frag.appendChild(makeSpan("tape-ch tk-mut", tok));
      else if (PHY_TAXA.includes(tok)) frag.appendChild(makeSpan("tape-ch tk-ok" + (tok === focusName ? " is-hi" : ""), tok));
      else frag.appendChild(makeSpan("tape-ch tk-info", tok));
    }
    track.replaceChildren(frag);
    return;
  }

  if (mode === 2) {
    const n = clamp(u[G.RNA_LEN], 0, 36) | 0;
    const seq = utf8(OFF.RNA_SEQ, n);
    const db = utf8(OFF.RNA_DB, n);
    const pcnt = clamp(u[G.RNA_PAIRS], 0, 36) | 0;
    const pairs = gU32At(OFF.RNA_PAIRS, pcnt * 2);
    const partner = new Int32Array(n).fill(-1);
    for (let k = 0; k < pcnt; k++) {
      const a = pairs[k * 2];
      const b = pairs[k * 2 + 1];
      if (a < n && b < n) { partner[a] = b; partner[b] = a; }
    }
    const activeBase = hoverBase >= 0 ? hoverBase : selectedBase;
    const key = `2:${seq}:${db}:${activeBase}`;
    if (key === lastTapeKey) return;
    lastTapeKey = key;

    badge.textContent = "DOT-BRACKET";
    badge.dataset.tone = "warn";
    lastTapePlain = `>${RNA_PRESETS[u[G.RNA_PRESET]] || "RNA"} MFE=${(iv[G.RNA_MFE_CAL] / 1000).toFixed(2)}kcal/mol\n${seq}\n${db}`;

    const frag = document.createDocumentFragment();
    frag.appendChild(makeSpan("tape-lbl", "5'"));
    for (let i = 0; i < n; i++) {
      const hi = activeBase >= 0 && (i === activeBase || partner[activeBase] === i);
      frag.appendChild(makeSpan("tape-ch " + residueClass(seq[i], false) + (hi ? " is-hi" : ""), seq[i]));
    }
    frag.appendChild(makeSpan("tape-sep", "|"));
    frag.appendChild(makeSpan("tape-lbl", "DB"));
    for (let i = 0; i < n; i++) {
      const ch = db[i] || ".";
      const hi = activeBase >= 0 && (i === activeBase || partner[activeBase] === i);
      const cls = ch === "." ? "tk-mut" : "tk-warn";
      frag.appendChild(makeSpan("tape-ch " + cls + (hi ? " is-hi" : ""), ch));
    }
    track.replaceChildren(frag);
    return;
  }

  const aaLen = clamp(u[G.PRO_AA_LEN], 0, 96) | 0;
  const aa = utf8(OFF.PRO_AA, aaLen);
  const ss = utf8(OFF.PRO_SS, aaLen);
  const bf = iv[G.PRO_BEST_FRAME];
  const fTag = `F${bf > 0 ? "+" + bf : bf}`;
  const activeRes = hoverRes >= 0 ? hoverRes : selectedRes;
  const key = `3:${aa}:${ss}:${fTag}:${activeRes}`;
  if (key === lastTapeKey) return;
  lastTapeKey = key;

  badge.textContent = "ORF AA";
  badge.dataset.tone = "signal";
  lastTapePlain = `>${PRO_PRESETS[u[G.PRO_PRESET]] || "PROTEIN"} ${fTag} (${aaLen}aa)\n${aa}\n${ss}`;

  const frag = document.createDocumentFragment();
  frag.appendChild(makeSpan("tape-lbl", fTag));
  for (let i = 0; i < aaLen; i++) {
    const hi = activeRes === i;
    frag.appendChild(makeSpan("tape-ch " + residueClass(aa[i], true) + (hi ? " is-hi" : ""), aa[i]));
  }
  frag.appendChild(makeSpan("tape-sep", "|"));
  frag.appendChild(makeSpan("tape-lbl", "2D"));
  for (let i = 0; i < aaLen; i++) {
    const s = ss[i] || "C";
    const hi = activeRes === i;
    const cls = s === "H" ? "tk-sig" : s === "E" ? "tk-info" : s === "T" ? "tk-warn" : "tk-mut";
    frag.appendChild(makeSpan("tape-ch " + cls + (hi ? " is-hi" : ""), s));
  }
  track.replaceChildren(frag);
}

function updateDetailReadout(mode, u, iv, fv) {
  if (mode === 0) {
    const c = hoverCell || selectedCell;
    if (c) {
      const qStr = utf8(OFF.ALN_Q, clamp(u[G.ALN_QLEN], 0, 35));
      const tStr = utf8(OFF.ALN_T, clamp(u[G.ALN_TLEN], 0, 35));
      setText("detail", `DP[${c.row},${c.col}] = ${c.score} · ${qStr[c.row - 1] || "-"} vs ${tStr[c.col - 1] || "-"}`);
      return;
    }
    const alen = Math.max(1, u[G.ALN_ALEN]);
    const idPct = ((u[G.ALN_MATCHES] * 100) / alen).toFixed(1);
    setText("detail", `IDENT ${idPct}% · ${u[G.ALN_GAPS]} GAPS · FM ${u[G.ALN_FM_CNT]} HITS`);
    return;
  }

  if (mode === 1) {
    const t = hoverTaxon >= 0 ? hoverTaxon : selectedTaxon;
    if (t >= 0 && t < 6) {
      const nodesF = gF32At(OFF.PHY_NODES, 16 * 8);
      const bl = nodesF[t * 8 + 4] || 0;
      setText("detail", `CLADE ${PHY_TAXA[t].toUpperCase()} · BRANCH ${bl.toFixed(3)} · RF ${u[G.PHY_RF_DIST]}`);
      return;
    }
    setText("detail", `LEN ${fv[G.PHY_TOT_LEN].toFixed(3)} · RF ${u[G.PHY_RF_DIST]} · ${u[G.PHY_ULTRAMETRIC] ? "ULTRAMETRIC" : "ADDITIVE"}`);
    return;
  }

  if (mode === 2) {
    const b = hoverBase >= 0 ? hoverBase : selectedBase;
    const n = clamp(u[G.RNA_LEN], 0, 36) | 0;
    if (b >= 0 && b < n) {
      const seq = utf8(OFF.RNA_SEQ, n);
      const pcnt = clamp(u[G.RNA_PAIRS], 0, 36) | 0;
      const pairs = gU32At(OFF.RNA_PAIRS, pcnt * 2);
      const bpp = gF32At(OFF.RNA_BPP, 36 * 36);
      const ent = gF32At(OFF.RNA_ENT, n);
      let mate = -1;
      for (let k = 0; k < pcnt; k++) {
        if (pairs[k * 2] === b) { mate = pairs[k * 2 + 1]; break; }
        if (pairs[k * 2 + 1] === b) { mate = pairs[k * 2]; break; }
      }
      if (mate >= 0) {
        setText("detail", `STEM ${b + 1}:${seq[b]}↔${mate + 1}:${seq[mate]} · P=${bpp[b * 36 + mate].toFixed(2)}`);
      } else {
        setText("detail", `BASE ${b + 1}:${seq[b]} UNPAIRED · H=${ent[b].toFixed(2)}`);
      }
      return;
    }
    setText("detail", `${u[G.RNA_PAIRS]} BP · ${u[G.RNA_STEMS]} STEMS · H=${fv[G.RNA_MEAN_ENT].toFixed(3)}`);
    return;
  }

  const r = hoverRes >= 0 ? hoverRes : selectedRes;
  const aaLen = clamp(u[G.PRO_AA_LEN], 0, 96) | 0;
  if (r >= 0 && r < aaLen) {
    const aa = utf8(OFF.PRO_AA, aaLen);
    const ss = utf8(OFF.PRO_SS, aaLen);
    const kdRaw = gF32At(OFF.PRO_KD_RAW, aaLen);
    const kdVal = kdRaw[r] || 0;
    setText("detail", `AA[${r + 1}] ${aa[r]} · KD ${kdVal >= 0 ? "+" : ""}${kdVal.toFixed(1)} · SS ${ss[r]}`);
    return;
  }
  const ph = (u[G.PRO_PH_X10] * 0.1).toFixed(1);
  const q = fv[G.PRO_Q_PROBE];
  setText("detail", `pH ${ph} · Q=${q >= 0 ? "+" : ""}${q.toFixed(2)}e · MW ${fv[G.PRO_MW].toFixed(1)} Da · GRAVY ${fv[G.PRO_GRAVY].toFixed(2)}`);
}

function syncUi() {
  if (!wasm || !memory) return;
  const u = gU32();
  const iv = gI32();
  const fv = gF32();
  const t = telU32();
  const mode = clamp(wasm.get_mode(), 0, 3);
  currentMode = mode;
  applyModeTabUi(mode);

  const stamp = $("hero-stamp");
  if (mode === 0) {
    syncPresetOptions(0, u[G.ALN_PRESET]);
    const score = iv[G.ALN_SCORE];
    const presetName = (ALN_PRESETS[u[G.ALN_PRESET]] || "CUSTOM").toUpperCase();
    setText("hero-eyebrow", `01 / GOTOH AFFINE DP · ${presetName}`);
    setText("hero-metric", `SCORE ${score >= 0 ? "+" : ""}${score}`);
    if (stamp) {
      stamp.textContent = `${u[G.ALN_LOCAL] ? "SW" : "NW"} · ${u[G.ALN_MATRIX] ? "BLOSUM62" : "DNA"}`;
      stamp.dataset.tone = u[G.ALN_VERIFIED] ? "ok" : "fault";
    }
    for (const b of all("[data-aln-local]")) b.setAttribute("aria-pressed", String(Number(b.dataset.alnLocal) === (u[G.ALN_LOCAL] ? 1 : 0)));
    for (const b of all("[data-aln-matrix]")) b.setAttribute("aria-pressed", String(Number(b.dataset.alnMatrix) === (u[G.ALN_MATRIX] ? 1 : 0)));
    setText("aln-go-val", `-${u[G.ALN_GAP_OPEN]}`);
    setText("aln-ge-val", `-${u[G.ALN_GAP_EXT]}`);
    setText("aln-fm-val", String(u[G.ALN_FM_PAT]));
  } else if (mode === 1) {
    syncPresetOptions(1, u[G.PHY_PRESET]);
    const presetName = (PHY_PRESETS[u[G.PHY_PRESET]] || "CLADE").toUpperCase();
    const model = PHY_MODELS[u[G.PHY_MODEL]] || "K2P";
    setText("hero-eyebrow", `02 / PHYLOGENETIC TREE · ${presetName}`);
    setText("hero-metric", `RMSE ${fv[G.PHY_RMSE].toFixed(3)}`);
    if (stamp) {
      stamp.textContent = `${u[G.PHY_ALGO] === 0 ? "NJ" : "UPGMA"} · ${model}`;
      stamp.dataset.tone = u[G.PHY_ULTRAMETRIC] || u[G.PHY_RF_DIST] === 0 ? "ok" : "info";
    }
    for (const b of all("[data-phy-algo]")) b.setAttribute("aria-pressed", String(Number(b.dataset.phyAlgo) === u[G.PHY_ALGO]));
    for (const b of all("[data-phy-model]")) b.setAttribute("aria-pressed", String(Number(b.dataset.phyModel) === u[G.PHY_MODEL]));
    setSliderFill($("phy-perturb"), u[G.PHY_PERTURB], 0, 10);
    setText("phy-perturb-val", String(u[G.PHY_PERTURB]));
  } else if (mode === 2) {
    syncPresetOptions(2, u[G.RNA_PRESET]);
    const presetName = (RNA_PRESETS[u[G.RNA_PRESET]] || "MOTIF").toUpperCase();
    const mfe = iv[G.RNA_MFE_CAL] / 1000;
    setText("hero-eyebrow", `03 / TURNER RNA FOLD · ${presetName}`);
    setText("hero-metric", `${mfe.toFixed(2)} kcal/mol`);
    if (stamp) {
      stamp.textContent = `${u[G.RNA_ALGO] === 0 ? "ZUKER" : "NUSSINOV"} · ${u[G.RNA_TEMP_C]}°C`;
      stamp.dataset.tone = u[G.RNA_GNRA] ? "ok" : "warn";
    }
    for (const b of all("[data-rna-algo]")) b.setAttribute("aria-pressed", String(Number(b.dataset.rnaAlgo) === u[G.RNA_ALGO]));
    setSliderFill($("rna-temp"), u[G.RNA_TEMP_C], 10, 85);
    setText("rna-temp-val", `${u[G.RNA_TEMP_C]}°C`);
    setText("rna-loop-val", String(u[G.RNA_MIN_LOOP]));
  } else {
    syncPresetOptions(3, u[G.PRO_PRESET]);
    const presetName = (PRO_PRESETS[u[G.PRO_PRESET]] || "ORF").toUpperCase();
    const tmCnt = u[G.PRO_TM_CNT];
    const phVal = u[G.PRO_PH_X10] * 0.1;
    setText("hero-eyebrow", `04 / PROTEIN BIOPHYSICS · ${presetName}`);
    setText("hero-metric", `pI ${fv[G.PRO_PI].toFixed(2)}`);
    if (stamp) {
      stamp.textContent = `TM ×${tmCnt} · ${u[G.PRO_MASS_MODE] ? "AVG" : "MONO"}`;
      stamp.dataset.tone = tmCnt > 0 ? "signal" : "info";
    }
    setSliderFill($("pro-ph"), u[G.PRO_PH_X10], 0, 140);
    setText("pro-ph-val", phVal.toFixed(1));
    setText("pro-win-val", String(u[G.PRO_TM_WIN]));
    for (const b of all("[data-pro-mass]")) b.setAttribute("aria-pressed", String(Number(b.dataset.proMass) === (u[G.PRO_MASS_MODE] ? 1 : 0)));
  }

  // Live FASTA / Newick / Dot-Bracket / ORF AA tape & detail readout
  renderFastaTape(mode, u, iv);
  updateDetailReadout(mode, u, iv, fv);

  // Transport & 36px status bar
  const running = Boolean(t[G.RUN]);
  const playBtn = $("play");
  if (playBtn) {
    playBtn.setAttribute("aria-label", running ? "Pause" : "Play");
    const useEl = playBtn.querySelector("use");
    if (useEl) useEl.setAttribute("href", running ? "#i-pause" : "#i-play");
  }
  const simSec = Number.isFinite(fv[G.TIME]) && fv[G.TIME] > 0 ? fv[G.TIME] : t[G.FRAME] * 0.016;
  setText("clock", formatClock(simSec));

  const kb = Math.round(wasmBytes / 1024);
  const metaTxt = `WASM #75 · ${importCount} IMP · ${kb} KB`;
  setText("wasm-meta", metaTxt);
  setText("help-wasm", `web_genomics_bio.wasm · ${importCount} IMP · ${kb} KB`);
  setText("status-hash", `HASH ${hex32(wasm.get_hash())}`);

  // 4-Engine cross-status readout
  const stAln = $("st-align");
  if (stAln) {
    const sc = iv[G.ALN_SCORE];
    stAln.textContent = `${sc >= 0 ? "+" : ""}${sc} · ${u[G.ALN_VERIFIED] ? "OK" : "ERR"}`;
    stAln.className = `eng-v ${u[G.ALN_VERIFIED] ? "ok" : "fault"}`;
  }
  const stPhy = $("st-phylo");
  if (stPhy) {
    stPhy.textContent = `RMSE ${fv[G.PHY_RMSE].toFixed(3)}`;
    stPhy.className = `eng-v ${u[G.PHY_RF_DIST] === 0 ? "ok" : "info"}`;
  }
  const stRna = $("st-rna");
  if (stRna) {
    stRna.textContent = `${(iv[G.RNA_MFE_CAL] / 1000).toFixed(1)} kcal`;
    stRna.className = `eng-v ${iv[G.RNA_MFE_CAL] < 0 ? "warn" : "fault"}`;
  }
  const stPro = $("st-prot");
  if (stPro) {
    stPro.textContent = `pI ${fv[G.PRO_PI].toFixed(2)} · TM${u[G.PRO_TM_CNT]}`;
    stPro.className = `eng-v ${u[G.PRO_TM_CNT] > 0 ? "info" : "ok"}`;
  }
}

// ---- Canvas Rendering via ../components/bio/bio_scopes.js ----
function drawStageTo(ctx, w, h, mode, opts = {}) {
  const state = {
    memory,
    basePtr,
    pointer: opts.pointer !== undefined ? opts.pointer : pointer,
    selectedCell: opts.selectedCell !== undefined ? opts.selectedCell : selectedCell,
    selectedTaxon: opts.selectedTaxon !== undefined ? opts.selectedTaxon : (hoverTaxon >= 0 ? hoverTaxon : selectedTaxon),
    selectedBase: opts.selectedBase !== undefined ? opts.selectedBase : (hoverBase >= 0 ? hoverBase : selectedBase),
  };
  if (mode === 0) return drawSeqAlignStage(ctx, w, h, state);
  if (mode === 1) return drawPhyloStage(ctx, w, h, state);
  if (mode === 2) return drawRnaFoldStage(ctx, w, h, state);
  return drawProteinStage(ctx, w, h, state);
}

function render() {
  const canvas = $("scope");
  if (!canvas || !wasm || !memory) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, Math.floor(rect.width));
  const h = Math.max(200, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.floor(w * dpr);
  const bh = Math.floor(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  lastHit = drawStageTo(ctx, w, h, currentMode);
  ctx.restore();
}

// ---- Actions & Deterministic State ----
function clearSelection() {
  selectedCell = null;
  hoverCell = null;
  selectedTaxon = -1;
  hoverTaxon = -1;
  selectedBase = -1;
  hoverBase = -1;
  selectedRes = -1;
  hoverRes = -1;
  lastTapeKey = "";
}

function selectMode(nextMode) {
  const clamped = clamp(Number(nextMode) | 0, 0, 3);
  currentMode = clamped;
  if (!wasm) {
    applyModeTabUi(clamped);
    return clamped;
  }
  if (wasm.get_mode() !== clamped) {
    wasm.set_mode(clamped);
    clearSelection();
  }
  syncUi();
  render();
  return clamped;
}

function applyPresetSelect(mode, val) {
  if (!wasm) return;
  const idx = Number(val) | 0;
  clearSelection();
  if (mode === 0) wasm.align_action(1, idx);
  else if (mode === 1) wasm.phylo_action(1, idx);
  else if (mode === 2) wasm.rna_action(1, idx);
  else wasm.protein_action(1, idx);
  syncUi();
  render();
}

function stepOnce(dt = 0.04) {
  if (!wasm) return;
  wasm.set_run(0);
  wasm.step_studio(Number(dt) || 0.04);
  syncUi();
  render();
}

function resetStudio() {
  if (!wasm) return;
  const m = wasm.get_mode();
  wasm.init_studio(7500);
  wasm.set_mode(m);
  if (reducedMotion) wasm.set_run(0);
  clearSelection();
  syncUi();
  render();
  notice("Assay workbench reset to deterministic defaults.");
}

function buildState() {
  if (!wasm || !memory) {
    return {
      studio: "web_genomics_bio",
      studio_id: 75,
      status: "loading",
      mode: MODES[currentMode] || "seq_align",
      mode_index: currentMode,
      running: false,
      frame: 0,
      hash: "0x00000000",
    };
  }
  const u = gU32();
  const t = telU32();
  const modeIdx = clamp(wasm.get_mode(), 0, 3);
  return {
    studio: "web_genomics_bio",
    studio_id: 75,
    milestone: true,
    mode: MODES[modeIdx] || "seq_align",
    mode_index: modeIdx,
    running: Boolean(t[G.RUN]),
    frame: t[G.FRAME],
    hash: hex32(wasm.get_hash()),
    imports: importCount,
    exports: exportCount,
    wasm_bytes: wasmBytes,
    seq_align: JSON.parse(snapStr(0, u[G.ALN_SNAP_LEN])),
    phylo_tree: JSON.parse(snapStr(1, u[G.PHY_SNAP_LEN])),
    rna_fold: JSON.parse(snapStr(2, u[G.RNA_SNAP_LEN])),
    protein_chem: JSON.parse(snapStr(3, u[G.PRO_SNAP_LEN])),
  };
}

function mcpCall(req) {
  const id = req && req.id !== undefined ? req.id : 1;
  const method = req && req.method ? req.method : "";
  if (!wasm) return { jsonrpc: "2.0", id, error: { code: -32000, message: "WASM initializing" } };
  if (method === "initialize") {
    wasm.mcp_exec(1, 0, 0);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "web_genomics_bio", version: "0.3.0" },
        capabilities: { tools: {} },
      },
    };
  }
  if (method === "tools/list") {
    wasm.mcp_exec(2, 0, 0);
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const p = req.params || {};
    const a = p.arguments || {};
    if (p.name === "set_mode") selectMode(Number(a.mode || 0));
    else if (p.name === "align_action") { wasm.align_action(Number(a.act || 1), Number(a.arg || 0)); lastTapeKey = ""; syncUi(); render(); }
    else if (p.name === "phylo_action") { wasm.phylo_action(Number(a.act || 1), Number(a.arg || 0)); lastTapeKey = ""; syncUi(); render(); }
    else if (p.name === "rna_action") { wasm.rna_action(Number(a.act || 1), Number(a.arg || 0)); lastTapeKey = ""; syncUi(); render(); }
    else if (p.name === "protein_action") { wasm.protein_action(Number(a.act || 1), Number(a.arg || 0)); lastTapeKey = ""; syncUi(); render(); }
    else if (p.name === "set_param") { wasm.set_param(Number(a.pid || 0), Number(a.val || 0)); lastTapeKey = ""; syncUi(); render(); }
    else { wasm.mcp_exec(6, 0, 0); syncUi(); render(); }
    return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(buildState(), null, 2) }] } };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } };
}

function callTool(name, args = {}) {
  return mcpCall({ id: 1, method: "tools/call", params: { name, arguments: args } });
}

// ---- Export Plate PNG (1280x800) & Assay JSON ----
async function exportPlatePng() {
  if (!wasm || !memory) throw new Error("WASM engine not ready");
  const off = document.createElement("canvas");
  off.width = 1280;
  off.height = 800;
  const octx = off.getContext("2d");
  octx.fillStyle = PAL.bed;
  octx.fillRect(0, 0, 1280, 800);
  drawStageTo(octx, 1280, 800, currentMode, { pointer: { x: -1, y: -1, inside: false } });
  const blob = await new Promise((res) => off.toBlob(res, "image/png"));
  if (!blob) throw new Error("Canvas PNG encoding failed");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `genomics-bio-${MODES[currentMode] || "plate"}-${hex32(wasm.get_hash())}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextWithFallback(text, filename, mime = "text/plain") {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to file download when clipboard is blocked
    }
  }
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return false;
}

// ---- Direct Canvas Interactivity (DP cells, Taxa, RNA Bases, Draggable pH Probe & Residues) ----
function inRect(x, y, r, pad = 0) {
  return Boolean(r && x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad);
}

function scrubPhFromX(x) {
  if (!wasm || !lastHit || !lastHit.phRect) return;
  const r = lastHit.phRect;
  const minPh = Number.isFinite(r.minPh) ? r.minPh : 0;
  const maxPh = Number.isFinite(r.maxPh) ? r.maxPh : 14;
  const frac = clamp((x - r.x) / Math.max(1, r.w), 0, 1);
  const phX10 = clamp(Math.round((minPh + frac * (maxPh - minPh)) * 10), 0, 140);
  if (phX10 !== gU32()[G.PRO_PH_X10]) {
    wasm.set_param(31, phX10);
    syncUi();
    render();
  }
}

function updateHoverFromCoords(x, y) {
  const canvas = $("scope");
  if (!canvas || !lastHit || !wasm) return;
  canvas.classList.remove("is-ew", "is-pointer", "is-grab", "is-grabbing");

  if (currentMode === 0) {
    let found = null;
    for (const c of lastHit.cellHits || []) {
      if (inRect(x, y, c)) { found = c; break; }
    }
    hoverCell = found;
    if (found) canvas.classList.add("is-pointer");
  } else if (currentMode === 1) {
    let found = -1;
    for (const t of lastHit.taxonHits || []) {
      if (inRect(x, y, t)) { found = t.idx; break; }
    }
    hoverTaxon = found;
    if (found >= 0) canvas.classList.add("is-pointer");
  } else if (currentMode === 2) {
    let found = -1;
    for (const b of lastHit.baseHits || []) {
      if (inRect(x, y, b)) { found = b.idx; break; }
    }
    hoverBase = found;
    if (found >= 0) canvas.classList.add("is-pointer");
  } else {
    if (inRect(x, y, lastHit.phRect, 4)) {
      canvas.classList.add("is-ew");
      hoverRes = -1;
    } else {
      let found = -1;
      for (const r of lastHit.resHits || []) {
        if (inRect(x, y, r)) { found = r.idx; break; }
      }
      hoverRes = found;
      if (found >= 0) canvas.classList.add("is-pointer");
    }
  }

  const u = gU32();
  const iv = gI32();
  const fv = gF32();
  renderFastaTape(currentMode, u, iv);
  updateDetailReadout(currentMode, u, iv, fv);
}

function bindScopeGestures() {
  const canvas = $("scope");
  if (!canvas) return;

  const localPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (!wasm || !lastHit) return;
    const { x, y } = localPos(e);
    pointer = { x, y, inside: true };
    wakeCleanExit();

    if (currentMode === 3 && inRect(x, y, lastHit.phRect, 6)) {
      dragKind = "ph";
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("is-ew");
      scrubPhFromX(x);
      return;
    }

    if (currentMode === 0) {
      let hit = null;
      for (const c of lastHit.cellHits || []) {
        if (inRect(x, y, c)) { hit = c; break; }
      }
      if (hit) {
        selectedCell = selectedCell && selectedCell.row === hit.row && selectedCell.col === hit.col ? null : { row: hit.row, col: hit.col, score: hit.score };
      } else {
        selectedCell = null;
      }
      syncUi();
      render();
    } else if (currentMode === 1) {
      let hit = -1;
      for (const t of lastHit.taxonHits || []) {
        if (inRect(x, y, t)) { hit = t.idx; break; }
      }
      selectedTaxon = hit >= 0 && selectedTaxon === hit ? -1 : hit;
      lastTapeKey = "";
      syncUi();
      render();
    } else if (currentMode === 2) {
      let hit = -1;
      for (const b of lastHit.baseHits || []) {
        if (inRect(x, y, b)) { hit = b.idx; break; }
      }
      selectedBase = hit >= 0 && selectedBase === hit ? -1 : hit;
      lastTapeKey = "";
      syncUi();
      render();
    } else if (currentMode === 3) {
      let hit = -1;
      for (const r of lastHit.resHits || []) {
        if (inRect(x, y, r)) { hit = r.idx; break; }
      }
      selectedRes = hit >= 0 && selectedRes === hit ? -1 : hit;
      lastTapeKey = "";
      syncUi();
      render();
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!wasm) return;
    const { x, y } = localPos(e);
    pointer = { x, y, inside: true };
    wakeCleanExit();

    if (dragKind === "ph") {
      scrubPhFromX(x);
      return;
    }
    updateHoverFromCoords(x, y);
    render();
  });

  const endDrag = () => {
    if (dragKind) {
      dragKind = null;
      canvas.classList.remove("is-grabbing");
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    if (dragKind) return;
    pointer = { x: -1, y: -1, inside: false };
    hoverCell = null;
    hoverTaxon = -1;
    hoverBase = -1;
    hoverRes = -1;
    canvas.classList.remove("is-ew", "is-pointer", "is-grab", "is-grabbing");
    if (wasm && memory) {
      const u = gU32();
      renderFastaTape(currentMode, u, gI32());
      updateDetailReadout(currentMode, u, gI32(), gF32());
      render();
    }
  });
}

// ---- Bind Header, Specimen Assay Controls, FASTA Tape, Footer & Shortcuts ----
function bindControls() {
  for (let i = 0; i < 4; i++) {
    const btn = $("mode-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => selectMode(i));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); const n = (i + 1) % 4; selectMode(n); $("mode-" + n)?.focus(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); const n = (i + 3) % 4; selectMode(n); $("mode-" + n)?.focus(); }
    });
  }

  for (const c of all(".eng-cell[data-jump-mode]")) {
    c.addEventListener("click", () => selectMode(Number(c.dataset.jumpMode)));
  }

  $("about")?.addEventListener("click", () => $("help")?.showModal());
  $("preset")?.addEventListener("change", (e) => applyPresetSelect(currentMode, e.target.value));
  $("reset")?.addEventListener("click", resetStudio);
  $("clean")?.addEventListener("click", () => setClean(!document.body.classList.contains("clean")));
  $("exit-clean")?.addEventListener("click", () => setClean(false));

  $("play")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_run(gU32()[G.RUN] ? 0 : 1);
    syncUi();
    render();
  });
  $("step-btn")?.addEventListener("click", () => stepOnce(0.04));

  // Copy live FASTA / Newick / Dot-Bracket / ORF AA tape string
  $("copy-seq")?.addEventListener("click", async () => {
    if (!lastTapePlain) return;
    const ext = currentMode === 1 ? "nwk" : currentMode === 2 ? "dbn" : "fasta";
    const copied = await copyTextWithFallback(lastTapePlain, `genomics-bio-${MODES[currentMode]}.${ext}`);
    notice(copied ? `Copied ${$("tape-badge")?.textContent || "sequence"} string to clipboard.` : `Saved ${ext.toUpperCase()} sequence file.`);
  });

  // Export dialog
  $("save")?.addEventListener("click", () => {
    setText("export-note", "Exports reflect the active specimen, assay parameters, live FASTA/structure tape, and deterministic WASM state hash.");
    $("export")?.showModal();
  });
  $("exp-png")?.addEventListener("click", async () => {
    try {
      await exportPlatePng();
      $("export")?.close();
      notice("Saved 1280×800 Genomics Bio plate PNG.");
    } catch (err) {
      setText("export-note", err && err.message ? err.message : String(err));
    }
  });
  $("exp-json")?.addEventListener("click", async () => {
    try {
      const json = JSON.stringify(buildState(), null, 2);
      const copied = await copyTextWithFallback(json, `genomics-bio-assay-${hex32(wasm.get_hash())}.json`, "application/json");
      $("export")?.close();
      notice(copied ? "Copied Assay Telemetry JSON to clipboard." : "Downloaded Assay Telemetry JSON.");
    } catch (err) {
      setText("export-note", err && err.message ? err.message : String(err));
    }
  });

  // Panel 0: Seq Align
  for (const b of all("[data-aln-local]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      const want = Number(b.dataset.alnLocal) === 1;
      if (Boolean(gU32()[G.ALN_LOCAL]) !== want) wasm.align_action(2, 0);
      lastTapeKey = "";
      syncUi();
      render();
    });
  }
  for (const b of all("[data-aln-matrix]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      const want = Number(b.dataset.alnMatrix) === 1;
      if (Boolean(gU32()[G.ALN_MATRIX]) !== want) wasm.align_action(3, 0);
      lastTapeKey = "";
      syncUi();
      render();
    });
  }
  // Gap Open displayed as -12..-1 (WASM ALN_GAP_OPEN stores positive magnitude 1..12)
  $("aln-go-down")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(3, clamp(gU32()[G.ALN_GAP_OPEN] + 1, 1, 12));
    lastTapeKey = "";
    syncUi();
    render();
  });
  $("aln-go-up")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(3, clamp(gU32()[G.ALN_GAP_OPEN] - 1, 1, 12));
    lastTapeKey = "";
    syncUi();
    render();
  });
  // Gap Ext displayed as -6..-1 (WASM ALN_GAP_EXT stores positive magnitude 1..6)
  $("aln-ge-down")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(4, clamp(gU32()[G.ALN_GAP_EXT] + 1, 1, 6));
    lastTapeKey = "";
    syncUi();
    render();
  });
  $("aln-ge-up")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(4, clamp(gU32()[G.ALN_GAP_EXT] - 1, 1, 6));
    lastTapeKey = "";
    syncUi();
    render();
  });
  // FM Seed 0..3
  $("aln-fm-down")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(5, clamp(gU32()[G.ALN_FM_PAT] - 1, 0, 3));
    syncUi();
    render();
  });
  $("aln-fm-up")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(5, clamp(gU32()[G.ALN_FM_PAT] + 1, 0, 3));
    syncUi();
    render();
  });

  // Panel 1: Phylo Tree
  for (const b of all("[data-phy-algo]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      const want = Number(b.dataset.phyAlgo);
      if (gU32()[G.PHY_ALGO] !== want) wasm.phylo_action(2, 0);
      lastTapeKey = "";
      syncUi();
      render();
    });
  }
  for (const b of all("[data-phy-model]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      wasm.phylo_action(3, Number(b.dataset.phyModel));
      lastTapeKey = "";
      syncUi();
      render();
    });
  }
  $("phy-perturb")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_param(13, clamp(Number(e.target.value) | 0, 0, 10));
    lastTapeKey = "";
    syncUi();
    render();
  });

  // Panel 2: RNA Fold
  for (const b of all("[data-rna-algo]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      const want = Number(b.dataset.rnaAlgo);
      if (gU32()[G.RNA_ALGO] !== want) wasm.rna_action(2, 0);
      lastTapeKey = "";
      syncUi();
      render();
    });
  }
  $("rna-temp")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_param(22, clamp(Number(e.target.value) | 0, 10, 85));
    lastTapeKey = "";
    syncUi();
    render();
  });
  $("rna-loop-down")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(23, clamp(gU32()[G.RNA_MIN_LOOP] - 1, 1, 5));
    lastTapeKey = "";
    syncUi();
    render();
  });
  $("rna-loop-up")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(23, clamp(gU32()[G.RNA_MIN_LOOP] + 1, 1, 5));
    lastTapeKey = "";
    syncUi();
    render();
  });

  // Panel 3: Protein Chem
  $("pro-ph")?.addEventListener("input", (e) => {
    if (!wasm) return;
    wasm.set_param(31, clamp(Number(e.target.value) | 0, 0, 140));
    syncUi();
    render();
  });
  $("pro-win-down")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(32, clamp(gU32()[G.PRO_TM_WIN] - 2, 5, 21));
    syncUi();
    render();
  });
  $("pro-win-up")?.addEventListener("click", () => {
    if (!wasm) return;
    wasm.set_param(32, clamp(gU32()[G.PRO_TM_WIN] + 2, 5, 21));
    syncUi();
    render();
  });
  for (const b of all("[data-pro-mass]")) {
    b.addEventListener("click", () => {
      if (!wasm) return;
      const want = Number(b.dataset.proMass) === 1;
      if (Boolean(gU32()[G.PRO_MASS_MODE]) !== want) wasm.protein_action(3, 0);
      syncUi();
      render();
    });
  }

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code === "Space" && e.target.matches("button"))) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= "4") { e.preventDefault(); selectMode(Number(k) - 1); }
    else if (k === " ") { e.preventDefault(); wasm.set_run(gU32()[G.RUN] ? 0 : 1); syncUi(); render(); }
    else if (k === ".") { e.preventDefault(); stepOnce(0.04); }
    else if (k === "r") { e.preventDefault(); resetStudio(); }
    else if (k === "f") { e.preventDefault(); setClean(!document.body.classList.contains("clean")); }
    else if (k === "escape") { setClean(false); }
    else if (k === "?") { e.preventDefault(); $("about")?.click(); }
  });

  window.addEventListener("studio-motion", () => setReducedMotion(ui.reduced));
  if (typeof ResizeObserver !== "undefined" && $("stage")) {
    new ResizeObserver(() => render()).observe($("stage"));
  }
  bindScopeGestures();
}

// ---- WASM Attachment & Animation Loop ----
function attachWasm(buf) {
  const bytes = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  wasmBytes = bytes.byteLength;
  const mod = new WebAssembly.Module(bytes);
  importCount = WebAssembly.Module.imports(mod).length;
  const inst = new WebAssembly.Instance(mod, {});
  wasm = inst.exports;
  memory = wasm.memory;
  exportCount = Object.keys(wasm).length;

  wasm.init_studio(7500);
  basePtr = wasm.get_base_ptr();
  telPtr = wasm.get_tel_ptr();
  snapPtrs = [0, 1, 2, 3].map((m) => {
    if (typeof wasm.get_snap_ptr === "function") return wasm.get_snap_ptr(m);
    const fns = [wasm.get_aln_snap_ptr, wasm.get_phy_snap_ptr, wasm.get_rna_snap_ptr, wasm.get_pro_snap_ptr];
    return typeof fns[m] === "function" ? fns[m]() : 0;
  });
  return wasm;
}

function tick(ts) {
  const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.004, 0.05) : 0.016;
  lastTs = ts;
  if (wasm && memory && gU32()[G.RUN]) {
    wasm.step_studio(dt);
    syncUi();
    render();
  }
  rafId = requestAnimationFrame(tick);
}

// ---- Synchronous Global Bridges (Safe Before Async WASM Fetch) ----
const wrapExport = (fn) => (...args) => {
  if (!wasm) return 0;
  const v = fn(...args);
  lastTapeKey = "";
  syncUi();
  render();
  return v;
};

const mcpApi = {
  listTools: () => TOOLS.slice(),
  call: mcpCall,
  callMcp: mcpCall,
  callTool,
  getState: buildState,
  snapshot: buildState,
  setMode: selectMode,
  set_mode: selectMode,
  setEdges,
  setReducedMotion,
  attachWasm,
  init_studio: wrapExport((seed) => wasm.init_studio(Number(seed || 7500))),
  step_studio: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.016)),
  step: wrapExport((dt) => wasm.step_studio(Number(dt) || 0.016)),
  step_once: (dt) => stepOnce(dt),
  set_run: wrapExport((r) => wasm.set_run(Number(r))),
  set_param: wrapExport((pid, val) => wasm.set_param(Number(pid), Number(val))),
  setParam: wrapExport((pid, val) => wasm.set_param(Number(pid), Number(val))),
  align_action: wrapExport((act, arg) => wasm.align_action(Number(act), Number(arg || 0))),
  phylo_action: wrapExport((act, arg) => wasm.phylo_action(Number(act), Number(arg || 0))),
  rna_action: wrapExport((act, arg) => wasm.rna_action(Number(act), Number(arg || 0))),
  protein_action: wrapExport((act, arg) => wasm.protein_action(Number(act), Number(arg || 0))),
  mcp_exec: wrapExport((op, arg, val) => wasm.mcp_exec(Number(op), Number(arg || 0), Number(val || 0))),
  get_mode: () => (wasm ? wasm.get_mode() : currentMode),
  get_hash: () => (wasm ? wasm.get_hash() : 0),
  get_base_ptr: () => basePtr,
  get_tel_ptr: () => telPtr,
  get_snap_ptr: (m) => snapPtrs[clamp(Number(m) | 0, 0, 3)] || 0,
  get_aln_snap_ptr: () => snapPtrs[0] || 0,
  get_phy_snap_ptr: () => snapPtrs[1] || 0,
  get_rna_snap_ptr: () => snapPtrs[2] || 0,
  get_pro_snap_ptr: () => snapPtrs[3] || 0,
  get exports() { return wasm; },
  navigate(n) {
    if (!Number.isInteger(n) || n < 0 || n > 3) return { ok: false };
    selectMode(n);
    return { ok: true };
  },
  click(id) {
    const el = $(id);
    if (!el || el.disabled || el.hidden) return { ok: false };
    el.click();
    return { ok: true };
  },
  assertState(name, expected) {
    const actual = buildState()[name];
    return { ok: actual === expected, expected, actual };
  },
  mcpTools: () => ({ app: "web_genomics_bio", tools: TOOLS.map((t) => t.name) }),
};

if (typeof window !== "undefined") {
  window.__bloodmagic = mcpApi;
  window.__BLOODMAGIC_MCP__ = mcpApi;
}

export { mcpApi, attachWasm, buildState as snapshot };

// ---- Boot ----
async function boot() {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("edges")) setEdges(qs.get("edges"));
  const wantsReduced = qs.has("reduced") ? qs.get("reduced") === "1" : Boolean(ui.reduced);
  reducedMotion = wantsReduced;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }

  const [wasmBuf] = await Promise.all([
    fetch("./web_genomics_bio.wasm").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching web_genomics_bio.wasm`);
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
  render();
  rafId = requestAnimationFrame(tick);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  boot().catch((err) => {
    notice(`Boot failure: ${err && err.message ? err.message : String(err)}`, 0);
  });
}
