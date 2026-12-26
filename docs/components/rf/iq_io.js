// SPDX-License-Identifier: MIT
// PostIndustrial RF/SIGINT I/Q File I/O, Field Signals LUT & Headless-Safe Audio Cues

const MAX_IQ_BYTES = 32 * 1024 * 1024;
const FFT_N = 64;
const FFT_LOG2 = 6;

const HANN64 = new Float32Array(FFT_N);
const BIT_REV64 = new Uint8Array(FFT_N);
const TWID_COS = new Float32Array(FFT_N >> 1);
const TWID_SIN = new Float32Array(FFT_N >> 1);
let HANN_SUM = 0;

for (let i = 0; i < FFT_N; i++) {
  const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_N - 1)));
  HANN64[i] = w;
  HANN_SUM += w;
  let x = i;
  let r = 0;
  for (let b = 0; b < FFT_LOG2; b++) {
    r = (r << 1) | (x & 1);
    x >>= 1;
  }
  BIT_REV64[i] = r;
}
for (let i = 0; i < (FFT_N >> 1); i++) {
  const a = (-2 * Math.PI * i) / FFT_N;
  TWID_COS[i] = Math.cos(a);
  TWID_SIN[i] = Math.sin(a);
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function fft64InPlace(re, im) {
  for (let i = 0; i < FFT_N; i++) {
    const j = BIT_REV64[i];
    if (j > i) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= FFT_N; len <<= 1) {
    const half = len >> 1;
    const step = FFT_N / len;
    for (let start = 0; start < FFT_N; start += len) {
      for (let j = 0; j < half; j++) {
        const tw = j * step;
        const wr = TWID_COS[tw];
        const wi = TWID_SIN[tw];
        const a = start + j;
        const b = a + half;
        const br = re[b];
        const bi = im[b];
        const tr = wr * br - wi * bi;
        const ti = wr * bi + wi * br;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

function computePsd64(iBuf, qBuf) {
  const power = new Float64Array(FFT_N);
  const re = new Float32Array(FFT_N);
  const im = new Float32Array(FFT_N);
  const hop = 32;
  const total = Math.min(iBuf.length, qBuf.length);
  const frames = total >= FFT_N ? Math.max(1, Math.floor((total - FFT_N) / hop) + 1) : 1;

  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    for (let n = 0; n < FFT_N; n++) {
      const idx = off + n;
      const w = HANN64[n];
      re[n] = idx < total ? iBuf[idx] * w : 0;
      im[n] = idx < total ? qBuf[idx] * w : 0;
    }
    fft64InPlace(re, im);
    for (let k = 0; k < FFT_N; k++) {
      power[k] += re[k] * re[k] + im[k] * im[k];
    }
  }

  const norm = HANN_SUM * HANN_SUM * frames;
  const psdDb = new Float32Array(FFT_N);
  let peakBin = 0;
  let peakDb = -110;
  for (let k = 0; k < FFT_N; k++) {
    const src = (k + (FFT_N >> 1)) & (FFT_N - 1);
    const db = clamp(10 * Math.log10(power[src] / norm + 1e-12), -110, 0);
    psdDb[k] = db;
    if (db > peakDb) {
      peakDb = db;
      peakBin = k;
    }
  }
  const sorted = Float32Array.from(psdDb).sort();
  const floorDb = 0.5 * (sorted[31] + sorted[32]);
  return { psdDb, peakBin, peakDb, floorDb };
}

function readTag4(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function parseWavIq(buf) {
  if (buf.byteLength < 44) throw new Error("WAV file too small for header");
  const view = new DataView(buf);
  if (readTag4(view, 0) !== "RIFF" || readTag4(view, 8) !== "WAVE") {
    throw new Error("Invalid WAV RIFF/WAVE header");
  }
  let audioFmt = 1;
  let channels = 2;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;
  let off = 12;

  while (off + 8 <= buf.byteLength) {
    const id = readTag4(view, off);
    const size = view.getUint32(off + 4, true);
    const payload = off + 8;
    if (id === "fmt " && payload + 16 <= buf.byteLength) {
      audioFmt = view.getUint16(payload, true);
      channels = view.getUint16(payload + 2, true);
      bitsPerSample = view.getUint16(payload + 14, true);
    } else if (id === "data") {
      dataOffset = payload;
      dataSize = Math.min(size, buf.byteLength - payload);
      break;
    }
    off = payload + size + (size & 1);
  }
  if (dataOffset < 0 || dataSize <= 0) throw new Error("WAV data chunk missing");
  if (channels < 1) throw new Error("Invalid WAV channel count");

  const bytesPerSample = bitsPerSample >> 3;
  const frameBytes = bytesPerSample * channels;
  if (frameBytes <= 0 || (audioFmt !== 1 && audioFmt !== 3)) {
    throw new Error(`Unsupported WAV encoding (fmt=${audioFmt}, bits=${bitsPerSample})`);
  }
  const sampleCount = Math.floor(dataSize / frameBytes);
  const start = sampleCount > 256 ? Math.floor((sampleCount - 256) / 2) : 0;
  const iOut = new Float32Array(256);
  const qOut = new Float32Array(256);
  const count = Math.min(256, sampleCount - start);

  for (let n = 0; n < count; n++) {
    const base = dataOffset + (start + n) * frameBytes;
    if (audioFmt === 3 && bitsPerSample === 32) {
      const iv = view.getFloat32(base, true);
      const qv = channels >= 2 ? view.getFloat32(base + 4, true) : 0;
      iOut[n] = Number.isFinite(iv) ? clamp(iv, -10, 10) : 0;
      qOut[n] = Number.isFinite(qv) ? clamp(qv, -10, 10) : 0;
    } else if (bitsPerSample === 16) {
      iOut[n] = view.getInt16(base, true) / 32768;
      qOut[n] = channels >= 2 ? view.getInt16(base + 2, true) / 32768 : 0;
    } else if (bitsPerSample === 8) {
      iOut[n] = (view.getUint8(base) - 127.5) / 127.5;
      qOut[n] = channels >= 2 ? (view.getUint8(base + 1) - 127.5) / 127.5 : 0;
    } else {
      throw new Error(`Unsupported WAV bit depth: ${bitsPerSample}`);
    }
  }
  return { format: "wav", sampleCount, i: iOut, q: qOut };
}

export async function parseIqFile(file) {
  if (!file) throw new Error("No I/Q file supplied");
  let buf;
  let name = "capture.iq";

  if (file instanceof ArrayBuffer) {
    buf = file;
  } else if (ArrayBuffer.isView(file)) {
    buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  } else {
    name = typeof file.name === "string" && file.name ? file.name : name;
    if (typeof file.size === "number" && file.size > MAX_IQ_BYTES) {
      throw new Error(`I/Q file exceeds 32 MiB limit (${file.size} bytes)`);
    }
    if (typeof file.arrayBuffer !== "function") {
      throw new Error("Unsupported file object (missing arrayBuffer)");
    }
    buf = await file.arrayBuffer();
  }

  if (buf.byteLength > MAX_IQ_BYTES) {
    throw new Error(`I/Q buffer exceeds 32 MiB limit (${buf.byteLength} bytes)`);
  }
  if (buf.byteLength < 2) {
    throw new Error("I/Q file is empty");
  }

  const lower = name.toLowerCase();
  const view = new DataView(buf);
  const isWavHeader = buf.byteLength >= 12 && readTag4(view, 0) === "RIFF" && readTag4(view, 8) === "WAVE";

  let parsed;
  if (isWavHeader || lower.endsWith(".wav")) {
    parsed = parseWavIq(buf);
  } else if (lower.endsWith(".cu8") || lower.endsWith(".u8")) {
    const bytes = new Uint8Array(buf);
    const sampleCount = bytes.length >> 1;
    const start = sampleCount > 256 ? Math.floor((sampleCount - 256) / 2) : 0;
    const iOut = new Float32Array(256);
    const qOut = new Float32Array(256);
    const count = Math.min(256, sampleCount - start);
    for (let n = 0; n < count; n++) {
      const idx = (start + n) * 2;
      iOut[n] = (bytes[idx] - 127.5) / 127.5;
      qOut[n] = (bytes[idx + 1] - 127.5) / 127.5;
    }
    parsed = { format: "cu8", sampleCount, i: iOut, q: qOut };
  } else {
    const sampleCount = buf.byteLength >> 3;
    if (sampleCount < 1) throw new Error("I/Q cf32 capture too small (< 8 bytes)");
    const start = sampleCount > 256 ? Math.floor((sampleCount - 256) / 2) : 0;
    const iOut = new Float32Array(256);
    const qOut = new Float32Array(256);
    const count = Math.min(256, sampleCount - start);
    for (let n = 0; n < count; n++) {
      const off = (start + n) * 8;
      const iv = view.getFloat32(off, true);
      const qv = view.getFloat32(off + 4, true);
      iOut[n] = Number.isFinite(iv) ? clamp(iv, -10, 10) : 0;
      qOut[n] = Number.isFinite(qv) ? clamp(qv, -10, 10) : 0;
    }
    parsed = { format: "cf32", sampleCount, i: iOut, q: qOut };
  }

  const { psdDb, peakBin, peakDb, floorDb } = computePsd64(parsed.i, parsed.q);
  return {
    name,
    format: parsed.format,
    sampleCount: parsed.sampleCount,
    i: parsed.i,
    q: parsed.q,
    psdDb,
    peakBin,
    peakDb,
    floorDb,
  };
}

const FIELD_SIGNALS_STOPS = [
  [0.00, 5, 6, 7],       // #050607 obsidian
  [0.18, 12, 27, 41],    // #0c1b29 deep navy-slate
  [0.38, 31, 88, 120],   // #1f5878 steel-blue
  [0.58, 156, 203, 219], // #9ccbdb cold ice
  [0.76, 246, 203, 115], // #f6cb73 warm amber
  [0.90, 255, 113, 61],  // #ff713d signal orange
  [1.00, 243, 242, 235], // #f3f2eb hot ivory
];

export function buildFieldSignalsLut() {
  const lut = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = FIELD_SIGNALS_STOPS[0];
    let s1 = FIELD_SIGNALS_STOPS[FIELD_SIGNALS_STOPS.length - 1];
    for (let s = 0; s < FIELD_SIGNALS_STOPS.length - 1; s++) {
      if (t >= FIELD_SIGNALS_STOPS[s][0] && t <= FIELD_SIGNALS_STOPS[s + 1][0]) {
        s0 = FIELD_SIGNALS_STOPS[s];
        s1 = FIELD_SIGNALS_STOPS[s + 1];
        break;
      }
    }
    const span = s1[0] - s0[0];
    const u = span > 0 ? (t - s0[0]) / span : 0;
    const o = i * 4;
    lut[o] = Math.round(s0[1] + (s1[1] - s0[1]) * u);
    lut[o + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * u);
    lut[o + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * u);
    lut[o + 3] = 255;
  }
  return lut;
}

export function downloadBlob(blob, filename) {
  if (!blob || typeof document === "undefined" || typeof URL === "undefined") return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "capture.bin";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function createRfAudioCue() {
  let enabled = false;
  let audioCtx = null;

  function ensureContext() {
    if (!enabled) return null;
    const AC = typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AC) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
      } catch {
        return null;
      }
    }
    if (audioCtx.state === "suspended") {
      try { audioCtx.resume(); } catch {}
    }
    return audioCtx;
  }

  return {
    get enabled() {
      return enabled;
    },
    setEnabled(bool) {
      enabled = Boolean(bool);
      if (enabled) ensureContext();
      return enabled;
    },
    ping(freqHz = 880, durSec = 0.045) {
      const ac = ensureContext();
      if (!ac) return;
      try {
        const now = ac.currentTime;
        const dur = clamp(Number(durSec) || 0.045, 0.01, 0.4);
        const f = clamp(Number(freqHz) || 880, 120, 6000);
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.035, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + dur + 0.01);
      } catch {}
    },
    click() {
      const ac = ensureContext();
      if (!ac) return;
      try {
        const now = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1480, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.014);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.0015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.02);
      } catch {}
    },
  };
}
