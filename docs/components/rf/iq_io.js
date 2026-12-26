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
  let rx = null;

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

  function ensureReceiver(ac) {
    if (rx || !ac) return rx;
    try {
      const master = ac.createGain();
      master.gain.value = 0.0001;
      master.connect(ac.destination);

      // 2-second looping band-limited RF static buffer
      const sr = ac.sampleRate || 48000;
      const len = sr * 2;
      const buf = ac.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        ch[i] = clamp((b0 + b1 + b2 + w * 0.14) * 0.55, -1, 1);
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const noiseBp = ac.createBiquadFilter();
      noiseBp.type = "bandpass";
      noiseBp.frequency.value = 1100;
      noiseBp.Q.value = 1.4;

      const noiseGain = ac.createGain();
      noiseGain.gain.value = 0.0;
      noise.connect(noiseBp);
      noiseBp.connect(noiseGain);
      noiseGain.connect(master);

      // Primary RF carrier / heterodyne beat oscillator
      const carrier = ac.createOscillator();
      carrier.type = "sine";
      carrier.frequency.value = 520;
      const carrierGain = ac.createGain();
      carrierGain.gain.value = 0.0;
      carrier.connect(carrierGain);
      carrierGain.connect(master);

      // Secondary harmonic / mirror-image / sub-carrier oscillator
      const sub = ac.createOscillator();
      sub.type = "triangle";
      sub.frequency.value = 260;
      const subLp = ac.createBiquadFilter();
      subLp.type = "lowpass";
      subLp.frequency.value = 950;
      const subGain = ac.createGain();
      subGain.gain.value = 0.0;
      sub.connect(subLp);
      subLp.connect(subGain);
      subGain.connect(master);

      // Subtle LFO for FSK/Costas warble when unlocked
      const lfo = ac.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 4.5;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 0.0;
      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);

      noise.start();
      carrier.start();
      sub.start();
      lfo.start();

      rx = { master, noiseBp, noiseGain, carrier, carrierGain, sub, subGain, lfo, lfoGain };
    } catch {
      rx = null;
    }
    return rx;
  }

  return {
    get enabled() {
      return enabled;
    },
    setEnabled(bool) {
      enabled = Boolean(bool);
      if (enabled) {
        const ac = ensureContext();
        ensureReceiver(ac);
      } else if (rx && audioCtx) {
        try {
          const now = audioCtx.currentTime;
          rx.master.gain.setTargetAtTime(0.0001, now, 0.04);
        } catch {}
      }
      return enabled;
    },
    updateReceiver(p = {}) {
      if (!enabled) return;
      const ac = ensureContext();
      const r = ensureReceiver(ac);
      if (!r || !ac) return;
      try {
        const now = ac.currentTime;
        const active = p.running !== false;
        r.master.gain.setTargetAtTime(active ? 0.55 : 0.0001, now, 0.05);
        if (!active) return;

        const mode = Number(p.mode) || 0;
        if (mode === 0) {
          // SDR Heterodyne Receiver: beat tone tracks |ncoHz - peakHz| + band-limited RF static + mirror buzz
          const nco = Number(p.ncoHz) || 0;
          const peak = Number(p.peakHz) || 6000;
          const detune = Math.abs(nco - peak);
          const prox = Math.exp(-detune / 3400);
          const beatHz = clamp(210 + detune * 0.14, 190, 1650);
          const snrNorm = clamp(((Number(p.snrDb) || 35) - 5) / 50, 0, 1);
          const iqCorr = Boolean(p.iqCorr);

          r.noiseBp.frequency.setTargetAtTime(750 + prox * 900, now, 0.05);
          r.noiseBp.Q.setTargetAtTime(1.1 + prox * 1.4, now, 0.05);
          r.noiseGain.gain.setTargetAtTime(0.055 * (1.25 - 0.65 * snrNorm), now, 0.06);

          r.carrier.frequency.setTargetAtTime(beatHz, now, 0.03);
          r.carrierGain.gain.setTargetAtTime(0.012 + prox * 0.055, now, 0.04);

          // Mirror-image buzz vanishes cleanly when I/Q Corr is enabled
          const imgDetune = Math.abs(nco + peak);
          const imgProx = Math.exp(-imgDetune / 4200);
          r.sub.frequency.setTargetAtTime(clamp(165 + imgDetune * 0.09, 140, 920), now, 0.04);
          r.subGain.gain.setTargetAtTime(iqCorr ? 0.0001 : (0.014 + imgProx * 0.028), now, 0.05);
          r.lfoGain.gain.setTargetAtTime(iqCorr ? 0.0 : 4.0, now, 0.05);
        } else if (mode === 1) {
          // Digital Demod: warm locked harmonic hum vs phase-warbling unlocked carrier
          const locked = Boolean(p.locked);
          const cfo = Math.abs(Number(p.cfo) || 0);
          const evm = clamp((Number(p.evmPct) || 8) / 40, 0, 1);
          r.noiseBp.frequency.setTargetAtTime(1350, now, 0.05);
          r.noiseBp.Q.setTargetAtTime(2.0, now, 0.05);
          r.noiseGain.gain.setTargetAtTime(0.024 + evm * 0.045, now, 0.05);

          r.carrier.frequency.setTargetAtTime(locked ? 440 : 440 + cfo * 1800, now, 0.04);
          r.carrierGain.gain.setTargetAtTime(locked ? 0.036 : 0.028, now, 0.04);
          r.sub.frequency.setTargetAtTime(locked ? 660 : 330 + cfo * 900, now, 0.04);
          r.subGain.gain.setTargetAtTime(locked ? 0.018 : 0.022, now, 0.04);
          r.lfo.frequency.setTargetAtTime(locked ? 1.5 : 6.0 + cfo * 60, now, 0.05);
          r.lfoGain.gain.setTargetAtTime(locked ? 0.8 : 26.0, now, 0.05);
        } else if (mode === 2) {
          // Transponder PPI: quiet dark-room receiver floor (sweep pings handle aircraft/vessel hits)
          r.noiseBp.frequency.setTargetAtTime(920, now, 0.06);
          r.noiseBp.Q.setTargetAtTime(1.6, now, 0.06);
          r.noiseGain.gain.setTargetAtTime(0.026, now, 0.06);
          r.carrier.frequency.setTargetAtTime(220, now, 0.06);
          r.carrierGain.gain.setTargetAtTime(0.008, now, 0.06);
          r.subGain.gain.setTargetAtTime(0.0001, now, 0.06);
          r.lfoGain.gain.setTargetAtTime(0.0, now, 0.06);
        } else {
          // Microwave RF Link: steady link beacon that dips into rain/diffraction static when obstructed
          const rain = clamp((Number(p.rain) || 0) / 100, 0, 1);
          const clrOk = p.clrOk !== false;
          const margin = clamp(((Number(p.marginDb) || 10) + 10) / 35, 0, 1);
          r.noiseBp.frequency.setTargetAtTime(900 + rain * 1600, now, 0.06);
          r.noiseBp.Q.setTargetAtTime(0.9 + (1 - rain) * 0.9, now, 0.06);
          r.noiseGain.gain.setTargetAtTime(0.022 + rain * 0.065 + (clrOk ? 0 : 0.032), now, 0.06);
          r.carrier.frequency.setTargetAtTime(clrOk ? 528 : 370, now, 0.05);
          r.carrierGain.gain.setTargetAtTime(clrOk ? (0.015 + margin * 0.035) : 0.010, now, 0.05);
          r.sub.frequency.setTargetAtTime(clrOk ? 264 : 185, now, 0.05);
          r.subGain.gain.setTargetAtTime(clrOk ? 0.012 : 0.006, now, 0.05);
          r.lfo.frequency.setTargetAtTime(3.2, now, 0.05);
          r.lfoGain.gain.setTargetAtTime(clrOk ? 0.5 : 8.0, now, 0.05);
        }
      } catch {}
    },
    ping(freqHz = 880, durSec = 0.055) {
      const ac = ensureContext();
      if (!ac) return;
      try {
        const now = ac.currentTime;
        const dur = clamp(Number(durSec) || 0.055, 0.01, 0.4);
        const f = clamp(Number(freqHz) || 880, 120, 6000);
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.05, now + 0.004);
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
        gain.gain.linearRampToValueAtTime(0.045, now + 0.0015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.02);
      } catch {}
    },
  };
}
