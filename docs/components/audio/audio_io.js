// SPDX-License-Identifier: MIT
// PostIndustrial Audio I/O, Deterministic Preset Synthesis & Real-Time Mastering Engine

export const SAMPLE_RATE = 48000;

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const LUT_BITS = 12;
const LUT_SIZE = 1 << LUT_BITS;
const LUT_MASK = LUT_SIZE - 1;
const SIN_LUT = new Float32Array(LUT_SIZE);
for (let i = 0; i < LUT_SIZE; i++) {
  SIN_LUT[i] = Math.sin((i * Math.PI * 2) / LUT_SIZE);
}
const LUT_SCALE = LUT_SIZE / SAMPLE_RATE;

const FFT_N = 256;
const HANN = new Float32Array(FFT_N);
const BIT_REV = new Uint16Array(FFT_N);
const FFT_COS = new Float32Array(FFT_N >> 1);
const FFT_SIN = new Float32Array(FFT_N >> 1);
for (let i = 0; i < FFT_N; i++) {
  HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_N - 1)));
  let x = i;
  let r = 0;
  for (let b = 0; b < 8; b++) {
    r = (r << 1) | (x & 1);
    x >>= 1;
  }
  BIT_REV[i] = r;
}
for (let i = 0; i < (FFT_N >> 1); i++) {
  const a = (-2 * Math.PI * i) / FFT_N;
  FFT_COS[i] = Math.cos(a);
  FFT_SIN[i] = Math.sin(a);
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pad2 = (n) => (n < 10 ? "0" + n : String(n));

export function formatClock(seconds, precise = true) {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const ticks = Math.round(s * 100);
  const mins = Math.floor(ticks / 6000);
  const secs = Math.floor(ticks / 100) % 60;
  return precise ? `${pad2(mins)}:${pad2(secs)}.${pad2(ticks % 100)}` : `${pad2(mins)}:${pad2(secs)}`;
}

export function freqToNote(hz) {
  if (!Number.isFinite(hz) || hz <= 0) return "—";
  const hzStr = hz >= 1000 ? `${(hz / 1000).toFixed(2)}kHz` : `${Math.round(hz)}Hz`;
  if (hz < 16 || hz > 18000) return hzStr;
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const oct = Math.floor(midi / 12) - 1;
  return `${note}${oct} ${hzStr}`;
}

function computePeaks(left, right, buckets = 480) {
  const peaks = new Float32Array(buckets);
  const len = Math.min(left.length, right.length);
  if (len <= 0) return peaks;
  const step = len / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.min(len, Math.floor((b + 1) * step)));
    let p = 0;
    const stride = end - start > 64 ? 2 : 1;
    for (let i = start; i < end; i += stride) {
      const al = left[i] < 0 ? -left[i] : left[i];
      const ar = right[i] < 0 ? -right[i] : right[i];
      const m = al > ar ? al : ar;
      if (m > p) p = m;
    }
    peaks[b] = p > 1 ? 1 : p;
  }
  return peaks;
}

const PRESET_NAMES = [
  "Broadcast Voice",
  "Hot Pop +ISP",
  "Quiet Dialogue",
  "Dynamic Orchestral",
];

export function synthesizePresetTrack(presetIndex, durationSec = 16) {
  const idx = ((Math.round(presetIndex || 0) % 4) + 4) % 4;
  const dur = clamp(Number.isFinite(durationSec) ? durationSec : 16, 1, 120);
  const n = Math.floor(dur * SAMPLE_RATE);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const block = 64;
  let rng = (0x9e3779b9 ^ ((idx + 1) * 0x85ebca6b)) >>> 0;

  if (idx === 0) {
    // 0: Broadcast Voice — warm speech formants, natural syllabic cadence, sibilants, room floor
    let ph0 = 0, ph1 = 0, ph2 = 0, ph3 = 0;
    let lpL = 0, lpR = 0, hpPrev = 0, sibLp = 0;
    let prevEnv = 0, prevSib = 0, prevF0 = 128;
    for (let b = 0; b < n; b += block) {
      const end = b + block < n ? b + block : n;
      const t = b / SAMPLE_RATE;
      const phrasePos = t % 4.0;
      const phraseGate = phrasePos < 3.15 ? 1 : 0.04;
      const sylRate = 3.8 + 0.5 * SIN_LUT[(Math.floor(t * 210) & LUT_MASK)];
      const sylWave = 0.5 + 0.5 * Math.sin(t * sylRate * Math.PI * 2 + 0.7 * Math.sin(t * 1.9));
      const envTarget = phraseGate * (0.12 + 0.88 * sylWave * sylWave);
      const sibTarget = phraseGate > 0.5 && sylWave > 0.78 && ((Math.floor(t * 4.2) % 3) === 1) ? 0.16 : 0;
      const f0Target = 118 + 26 * Math.sin(t * 1.45) + 11 * Math.sin(t * 3.7);
      const inv = 1 / (end - b);
      const dEnv = (envTarget - prevEnv) * inv;
      const dSib = (sibTarget - prevSib) * inv;
      const dF0 = (f0Target - prevF0) * inv;
      const f1Step = (540 + 180 * Math.sin(t * 2.6)) * LUT_SCALE;
      const f2Step = (1480 + 360 * Math.sin(t * 3.1 + 1.1)) * LUT_SCALE;
      const f3Step = (2650 + 240 * Math.cos(t * 2.2)) * LUT_SCALE;

      let env = prevEnv, sib = prevSib, f0 = prevF0;
      for (let i = b; i < end; i++) {
        env += dEnv; sib += dSib; f0 += dF0;
        const s0 = f0 * LUT_SCALE;
        ph0 += s0; ph1 += f1Step; ph2 += f2Step; ph3 += f3Step;
        const glottal =
          0.54 * SIN_LUT[ph0 & LUT_MASK] +
          0.26 * SIN_LUT[(ph0 * 2) & LUT_MASK] +
          0.12 * SIN_LUT[(ph0 * 3) & LUT_MASK];
        const voiced = (glottal * (0.48 + 0.34 * SIN_LUT[ph1 & LUT_MASK]) +
          0.18 * SIN_LUT[ph2 & LUT_MASK] * SIN_LUT[ph0 & LUT_MASK] +
          0.07 * SIN_LUT[ph3 & LUT_MASK]) * env;

        rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
        const white = ((rng >>> 8) * 1.1920928955078125e-7) - 1.0;
        const hp = white - hpPrev * 0.92;
        hpPrev = white;
        sibLp += 0.35 * (hp - sibLp);
        const sibilance = sibLp * sib;
        const roomNoise = white * 0.0022;

        const mono = (voiced * 0.44 + sibilance) + roomNoise;
        lpL += 0.22 * (mono - lpL);
        lpR += 0.19 * (mono - lpR);
        left[i] = mono * 0.92 + lpL * 0.12;
        right[i] = mono * 0.88 + lpR * 0.15;
      }
      prevEnv = envTarget; prevSib = sibTarget; prevF0 = f0Target;
    }
  } else if (idx === 1) {
    // 1: Hot Pop +ISP — 120 BPM chord progression, punchy kick/hat transients pushing slight ISP
    const chords = [
      [110.0, 220.0, 261.63, 329.63, 392.0], // Am7
      [87.31, 174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 261.63, 329.63, 392.0, 493.88], // Cmaj7
      [98.0, 196.0, 246.94, 293.66, 329.63], // G6
    ];
    let phB = 0, ph1 = 0, ph2 = 0, ph3 = 0, ph4 = 0, phK = 0;
    let hpPrev = 0;
    for (let b = 0; b < n; b += block) {
      const end = b + block < n ? b + block : n;
      const t = b / SAMPLE_RATE;
      const chord = chords[Math.floor(t / 2.0) & 3];
      const beat = t * 2.0; // 120 BPM
      const beatFrac = beat - Math.floor(beat);
      const kickEnv = beatFrac < 0.26 ? Math.exp(-beatFrac * 18) : 0;
      const kickFreq = 48 + 92 * Math.exp(-beatFrac * 34);
      const hatFrac = (beat * 2) - Math.floor(beat * 2);
      const hatEnv = hatFrac < 0.09 ? Math.exp(-hatFrac * 42) : 0;
      const snareBeat = (beat + 1) % 2;
      const snareEnv = snareBeat < 0.18 ? Math.exp(-snareBeat * 24) : 0;
      const sidechain = 1 - 0.55 * kickEnv;
      const leadGate = 0.55 + 0.45 * Math.sin(t * Math.PI * 2);
      // Musical 16-second phrase contour (intro -> build -> chorus drop -> breakdown -> climax)
      const phraseDyn =
        t < 2.2 ? (0.34 + 0.24 * (t / 2.2)) :
        t < 6.4 ? (0.86 + 0.14 * Math.sin((t - 2.2) * 1.5)) :
        t < 9.2 ? (0.28 + 0.18 * Math.sin((t - 6.4) * 2.4) ** 2) :
        t < 14.0 ? (0.94 + 0.10 * Math.sin((t - 9.2) * 1.9)) :
        (0.45 * Math.max(0.18, 1 - (t - 14.0) / 2.0));

      const sB = chord[0] * LUT_SCALE;
      const s1 = chord[1] * LUT_SCALE;
      const s2 = chord[2] * LUT_SCALE;
      const s3 = chord[3] * LUT_SCALE;
      const s4 = chord[4] * LUT_SCALE;
      const sK = kickFreq * LUT_SCALE;

      for (let i = b; i < end; i++) {
        phB += sB; ph1 += s1; ph2 += s2; ph3 += s3; ph4 += s4; phK += sK;
        const bass = (SIN_LUT[phB & LUT_MASK] + 0.35 * SIN_LUT[(phB * 2) & LUT_MASK]) * 0.28 * sidechain;
        const padL = (SIN_LUT[ph1 & LUT_MASK] + 0.8 * SIN_LUT[ph2 & LUT_MASK] + 0.65 * SIN_LUT[(ph3 + 96) & LUT_MASK] + 0.45 * SIN_LUT[ph4 & LUT_MASK] * leadGate) * 0.14 * sidechain;
        const padR = (SIN_LUT[(ph1 + 64) & LUT_MASK] + 0.8 * SIN_LUT[(ph2 + 128) & LUT_MASK] + 0.65 * SIN_LUT[ph3 & LUT_MASK] + 0.45 * SIN_LUT[(ph4 + 210) & LUT_MASK] * leadGate) * 0.14 * sidechain;
        const kick = SIN_LUT[phK & LUT_MASK] * kickEnv * 0.68;

        rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
        const white = ((rng >>> 8) * 1.1920928955078125e-7) - 1.0;
        const hp = white - hpPrev;
        hpPrev = white;
        const perc = hp * (hatEnv * 0.22 + snareEnv * 0.32);

        // Hot drive with expressive musical dynamics & chorus transients pushing true-peak ISPs
        let l = (bass + padL + kick + perc * 0.95) * 1.32 * phraseDyn;
        let r = (bass + padR + kick + perc * 1.05) * 1.32 * phraseDyn;
        l = l > 0.992 ? 0.992 : l < -0.992 ? -0.992 : l;
        r = r > 0.992 ? 0.992 : r < -0.992 ? -0.992 : r;
        left[i] = l;
        right[i] = r;
      }
    }
  } else if (idx === 2) {
    // 2: Quiet Dialogue — intimate low-level speech phrases with breath pauses, alternating stereo pan
    let ph0 = 0, ph1 = 0, ph2 = 0, hpPrev = 0, lp = 0;
    let prevEnv = 0;
    for (let b = 0; b < n; b += block) {
      const end = b + block < n ? b + block : n;
      const t = b / SAMPLE_RATE;
      const seg = t % 4.5;
      const speaker = Math.floor(t / 4.5) & 1;
      const active = seg > 0.45 && seg < 2.95;
      const breath = seg >= 0.2 && seg <= 0.45 ? Math.sin(((seg - 0.2) / 0.25) * Math.PI) * 0.025 : 0;
      const syl = 0.5 + 0.5 * Math.sin(t * 21.5 + Math.sin(t * 4.3));
      const envTarget = active ? 0.04 + 0.17 * syl * syl : 0.002;
      const f0 = speaker === 0 ? 108 + 16 * Math.sin(t * 1.8) : 168 + 24 * Math.sin(t * 2.1);
      const s0 = f0 * LUT_SCALE;
      const s1 = (speaker === 0 ? 480 : 660) * LUT_SCALE;
      const s2 = (speaker === 0 ? 1320 : 1780) * LUT_SCALE;
      const panL = speaker === 0 ? 0.82 : 0.62;
      const panR = speaker === 0 ? 0.62 : 0.82;
      const dEnv = (envTarget - prevEnv) / (end - b);
      let env = prevEnv;

      for (let i = b; i < end; i++) {
        env += dEnv;
        ph0 += s0; ph1 += s1; ph2 += s2;
        rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
        const white = ((rng >>> 8) * 1.1920928955078125e-7) - 1.0;
        const hp = white - hpPrev * 0.85;
        hpPrev = white;
        const voice = (0.65 * SIN_LUT[ph0 & LUT_MASK] + 0.25 * SIN_LUT[(ph0 * 2) & LUT_MASK]) *
          (0.6 + 0.4 * SIN_LUT[ph1 & LUT_MASK]) + 0.14 * SIN_LUT[ph2 & LUT_MASK] * SIN_LUT[ph0 & LUT_MASK];
        const raw = voice * env + hp * breath + white * 0.0014;
        lp += 0.28 * (raw - lp);
        left[i] = lp * panL;
        right[i] = lp * panR;
      }
      prevEnv = envTarget;
    }
  } else {
    // 3: Dynamic Orchestral — sweeping warm strings + timpani swells with wide LRA
    const prog = [
      [146.83, 220.0, 293.66, 349.23], // Dm
      [116.54, 174.61, 233.08, 293.66], // Bb
      [130.81, 196.0, 261.63, 329.63], // C
      [146.83, 220.0, 293.66, 440.0], // Dm open
    ];
    let p0 = 0, p1 = 0, p2 = 0, p3 = 0, pT = 0, pD = 0;
    for (let b = 0; b < n; b += block) {
      const end = b + block < n ? b + block : n;
      const t = b / SAMPLE_RATE;
      const chord = prog[Math.floor(t / 4.0) & 3];
      // Wide dynamic arc: pp (-34 dB) -> ff (-4 dB) -> mf
      const normT = (t % dur) / dur;
      const swell = 0.04 + 0.62 * Math.pow(Math.sin(normT * Math.PI), 2.2);
      const vib = 1 + 0.0035 * Math.sin(t * 32.0);
      const timpCycle = t % 4.0;
      const timpHit = timpCycle < 0.85 ? Math.exp(-timpCycle * 5.2) * (0.18 + 0.55 * swell) : 0;
      const timpRoll = normT > 0.32 && normT < 0.52 ? 0.16 * (0.5 + 0.5 * Math.sin(t * 48)) : 0;
      const s0 = chord[0] * vib * LUT_SCALE;
      const s1 = chord[1] * vib * LUT_SCALE;
      const s2 = chord[2] * vib * LUT_SCALE;
      const s3 = chord[3] * vib * LUT_SCALE;
      const sT = 73.42 * LUT_SCALE;
      const sD = (chord[1] * 1.004) * LUT_SCALE;

      for (let i = b; i < end; i++) {
        p0 += s0; p1 += s1; p2 += s2; p3 += s3; pT += sT; pD += sD;
        const cello = (SIN_LUT[p0 & LUT_MASK] + 0.42 * SIN_LUT[(p0 * 2) & LUT_MASK] + 0.18 * SIN_LUT[(p0 * 3) & LUT_MASK]);
        const violaL = SIN_LUT[p1 & LUT_MASK] + 0.32 * SIN_LUT[(p1 * 2) & LUT_MASK];
        const violaR = SIN_LUT[pD & LUT_MASK] + 0.32 * SIN_LUT[(pD * 2) & LUT_MASK];
        const vln1 = SIN_LUT[p2 & LUT_MASK] + 0.25 * SIN_LUT[(p2 * 2) & LUT_MASK];
        const vln2 = SIN_LUT[p3 & LUT_MASK] + 0.2 * SIN_LUT[(p3 * 2) & LUT_MASK];
        const timp = (SIN_LUT[pT & LUT_MASK] + 0.3 * SIN_LUT[(pT * 1.5) & LUT_MASK]) * (timpHit + timpRoll);

        left[i] = clamp((cello * 0.26 + violaL * 0.24 + vln1 * 0.28 + vln2 * 0.16) * swell + timp * 0.65, -0.96, 0.96);
        right[i] = clamp((cello * 0.28 + violaR * 0.24 + vln1 * 0.18 + vln2 * 0.26) * swell + timp * 0.55, -0.96, 0.96);
      }
    }
  }

  return {
    name: PRESET_NAMES[idx],
    left,
    right,
    duration: n / SAMPLE_RATE,
    peaks: computePeaks(left, right, 480),
  };
}

function resampleLinear(src, srcRate, dstRate) {
  if (srcRate === dstRate) return src.slice();
  const outLen = Math.max(1, Math.round((src.length * dstRate) / srcRate));
  const out = new Float32Array(outLen);
  const ratio = srcRate / dstRate;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = i0 + 1 < src.length ? i0 + 1 : src.length - 1;
    const f = pos - i0;
    out[i] = src[i0] + (src[i1] - src[i0]) * f;
  }
  return out;
}

export async function decodeAudioFile(file) {
  if (!file || !file.size || file.size > 64 * 1024 * 1024) {
    throw new Error("Choose an audio file up to 64 MiB.");
  }
  const OAC = typeof OfflineAudioContext !== "undefined" ? OfflineAudioContext : globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error("Web Audio OfflineAudioContext is unavailable.");
  let buffer;
  try {
    const ab = await file.arrayBuffer();
    buffer = await new OAC(2, 1, SAMPLE_RATE).decodeAudioData(ab);
  } catch {
    throw new Error("Could not decode audio file. Try PCM WAV, MP3, FLAC, OGG, or M4A.");
  }
  if (!buffer || buffer.duration < 0.25 || buffer.duration > 300) {
    throw new Error("Audio duration must be between 0.25 s and 300 s.");
  }
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const left = resampleLinear(ch0, buffer.sampleRate, SAMPLE_RATE);
  const right = buffer.numberOfChannels > 1 ? resampleLinear(ch1, buffer.sampleRate, SAMPLE_RATE) : left.slice();
  return {
    name: file.name || "Imported Audio",
    left,
    right,
    duration: left.length / SAMPLE_RATE,
    peaks: computePeaks(left, right, 480),
  };
}

export function encodeWavPcm16(left, right, sampleRate = SAMPLE_RATE) {
  if (!left || !right) throw new TypeError("Left and right channel Float32Arrays are required.");
  const sr = Math.max(8000, Math.round(Number.isFinite(sampleRate) ? sampleRate : SAMPLE_RATE));
  const frames = Math.min(left.length, right.length);
  const dataBytes = frames * 4;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let off = 44;
  for (let i = 0; i < frames; i++) {
    let l = left[i];
    let r = right[i];
    if (!Number.isFinite(l)) l = 0;
    if (!Number.isFinite(r)) r = 0;
    if (l > 1) l = 1; else if (l < -1) l = -1;
    if (r > 1) r = 1; else if (r < -1) r = -1;
    view.setInt16(off, l < 0 ? Math.round(l * 32768) : Math.round(l * 32767), true);
    view.setInt16(off + 2, r < 0 ? Math.round(r * 32768) : Math.round(r * 32767), true);
    off += 4;
  }
  return new Uint8Array(buf);
}

export function downloadBlob(blob, filename) {
  if (!blob || typeof document === "undefined" || typeof URL === "undefined") return false;
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename || "audio_master.wav";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

function softLimitSample(x, ceiling = 0.8912509) {
  const ax = x < 0 ? -x : x;
  const knee = ceiling * 0.78;
  if (ax <= knee) return x;
  const excess = (ax - knee) / (ceiling - knee);
  const shaped = knee + (ceiling - knee) * Math.tanh(excess);
  return x < 0 ? -shaped : shaped;
}

function fft256MagDb(samples, re, im, outDb, smooth = 0.65) {
  for (let i = 0; i < FFT_N; i++) {
    const j = BIT_REV[i];
    re[j] = samples[i] * HANN[i];
    im[j] = 0;
  }
  for (let size = 2; size <= FFT_N; size <<= 1) {
    const half = size >> 1;
    const step = FFT_N / size;
    for (let i = 0; i < FFT_N; i += size) {
      let tw = 0;
      for (let j = 0; j < half; j++) {
        const k = i + j;
        const m = k + half;
        const wr = FFT_COS[tw];
        const wi = FFT_SIN[tw];
        const tr = wr * re[m] - wi * im[m];
        const ti = wr * im[m] + wi * re[m];
        re[m] = re[k] - tr;
        im[m] = im[k] - ti;
        re[k] += tr;
        im[k] += ti;
        tw += step;
      }
    }
  }
  const inv = 2 / FFT_N;
  for (let i = 0; i < (FFT_N >> 1); i++) {
    const mag = Math.hypot(re[i], im[i]) * inv;
    const db = mag > 1e-5 ? clamp(20 * Math.log10(mag), -96, 0) : -96;
    outDb[i] = outDb[i] === 0 ? db : outDb[i] * smooth + db * (1 - smooth);
  }
}

export class AudioMasterEngine {
  constructor(initialTrack = null) {
    this.track = null;
    this.playing = true;
    this.soundEnabled = false;
    this.micActive = false;
    this.bypass = false;
    this.trimDb = 0;
    this.normGainDb = 0;
    this.softLimit = true;
    this.position = 0;
    this.loopStart = 0;
    this.loopEnd = 16;
    this.duration = 16;

    this._ctx = null;
    this._gain = null;
    this._limiter = null;
    this._analyser = null;
    this._source = null;
    this._buffer = null;
    this._micStream = null;
    this._micSource = null;
    this._micSplitter = null;
    this._micAnalyserL = null;
    this._micAnalyserR = null;
    this._epoch = this._wallClock();

    this._leftSlice = new Float32Array(FFT_N);
    this._rightSlice = new Float32Array(FFT_N);
    this._monoSlice = new Float32Array(FFT_N);
    this._spectrumDb = new Float32Array(FFT_N >> 1);
    this._spectrumDb.fill(-96);
    this._fftRe = new Float32Array(FFT_N);
    this._fftIm = new Float32Array(FFT_N);
    this._smoothLufsM = -36;
    this._smoothTpDb = -36;

    if (initialTrack) this.loadTrack(initialTrack, true);
  }

  _wallClock() {
    return (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
  }

  _clock() {
    return this.soundEnabled && this._ctx ? this._ctx.currentTime : this._wallClock();
  }

  _effectiveDb() {
    return clamp(this.trimDb, -18, 18) + (this.bypass ? 0 : this.normGainDb);
  }

  _effectiveGain() {
    return Math.pow(10, this._effectiveDb() / 20);
  }

  loadTrack(track, resetLoop = true) {
    const prevPos = this.now();
    this._stopSource();
    this._buffer = null;
    this.track = track || null;
    this.duration = track && track.left ? (track.duration || track.left.length / SAMPLE_RATE) : 16;
    if (resetLoop || this.loopEnd <= this.loopStart) {
      this.loopStart = 0;
      this.loopEnd = this.duration;
      this.seek(0);
    } else {
      this.loopStart = clamp(this.loopStart, 0, Math.max(0, this.duration - 0.1));
      this.loopEnd = clamp(this.loopEnd, this.loopStart + 0.1, this.duration);
      this.seek(clamp(prevPos, this.loopStart, this.loopEnd));
    }
  }

  now() {
    if (!this.playing) return this.position;
    const span = Math.max(0.05, this.loopEnd - this.loopStart);
    const u = this.position + Math.max(0, this._clock() - this._epoch);
    if (u < this.loopEnd) return clamp(u, 0, this.duration);
    return this.loopStart + ((u - this.loopStart) % span);
  }

  play() {
    if (this.playing) return;
    this.playing = true;
    const t = this.position >= this.loopEnd || this.position < this.loopStart ? this.loopStart : this.position;
    this.seek(t);
  }

  pause() {
    if (!this.playing) return;
    this.position = this.now();
    this.playing = false;
    this._stopSource();
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.play();
    return this.playing;
  }

  seek(sec) {
    this._stopSource();
    let t = clamp(Number.isFinite(sec) ? sec : 0, 0, this.duration);
    if (this.playing && (t >= this.loopEnd || t < this.loopStart)) {
      t = this.loopStart;
    }
    this.position = t;
    this._epoch = this._clock();
    if (!this.playing || !this.soundEnabled || !this._ctx || !this.track) return;
    try {
      if (!this._buffer) {
        const len = Math.min(this.track.left.length, this.track.right.length);
        this._buffer = this._ctx.createBuffer(2, len, SAMPLE_RATE);
        this._buffer.copyToChannel(this.track.left.subarray(0, len), 0);
        this._buffer.copyToChannel(this.track.right.subarray(0, len), 1);
      }
      const src = this._ctx.createBufferSource();
      src.buffer = this._buffer;
      src.loop = true;
      src.loopStart = this.loopStart;
      src.loopEnd = this.loopEnd;
      src.connect(this._gain);
      this._epoch = this._ctx.currentTime;
      src.start(0, this.position);
      this._source = src;
    } catch {
      this._source = null;
    }
  }

  setLoop(start, end) {
    const a = clamp(Number.isFinite(start) ? start : 0, 0, Math.max(0, this.duration - 0.1));
    const b = clamp(Number.isFinite(end) ? end : this.duration, a + 0.1, this.duration);
    const cur = this.now();
    this.loopStart = a;
    this.loopEnd = b;
    if (this._source) {
      this._source.loopStart = a;
      this._source.loopEnd = b;
    }
    if (cur < a || cur >= b) this.seek(a);
  }

  clearLoop() {
    this.setLoop(0, this.duration);
  }

  _stopSource() {
    if (!this._source) return;
    try { this._source.stop(); } catch {}
    try { this._source.disconnect(); } catch {}
    this._source = null;
  }

  _ensureAudioContext() {
    if (this._ctx) return this._ctx;
    const AC = typeof AudioContext !== "undefined" ? AudioContext : globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC({ sampleRate: SAMPLE_RATE });
      const gain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.0;
      limiter.knee.value = 3.0;
      limiter.ratio.value = this.softLimit && !this.bypass ? 20 : 1;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      gain.gain.value = this._effectiveGain();
      gain.connect(limiter);
      limiter.connect(analyser);
      analyser.connect(ctx.destination);
      this._ctx = ctx;
      this._gain = gain;
      this._limiter = limiter;
      this._analyser = analyser;
      return ctx;
    } catch {
      return null;
    }
  }

  async setSound(enabled) {
    const want = Boolean(enabled);
    const t = this.now();
    if (want) {
      const ctx = this._ensureAudioContext();
      if (!ctx) {
        this.soundEnabled = false;
        return false;
      }
      try {
        if (ctx.state === "suspended") await ctx.resume();
      } catch {
        this.soundEnabled = false;
        return false;
      }
      this.soundEnabled = true;
      this._applyChainNodes();
      this.seek(t);
      return true;
    }
    this._stopSource();
    this.soundEnabled = false;
    this.position = t;
    this._epoch = this._wallClock();
    if (this._gain && this._ctx) {
      try {
        this._gain.gain.cancelScheduledValues(this._ctx.currentTime);
        this._gain.gain.setTargetAtTime(0, this._ctx.currentTime, 0.01);
      } catch {}
    }
    return false;
  }

  async toggleMic() {
    if (this.micActive) {
      if (this._micStream) {
        for (const tr of this._micStream.getTracks()) {
          try { tr.stop(); } catch {}
        }
      }
      try { this._micSource?.disconnect(); } catch {}
      try { this._micSplitter?.disconnect(); } catch {}
      this._micStream = null;
      this._micSource = null;
      this._micSplitter = null;
      this._micAnalyserL = null;
      this._micAnalyserR = null;
      this.micActive = false;
      return { ok: true, active: false };
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { ok: false, reason: "Microphone input is unavailable in this browser context." };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = this._ensureAudioContext();
      if (!ctx) {
        for (const tr of stream.getTracks()) tr.stop();
        return { ok: false, reason: "AudioContext unavailable." };
      }
      if (ctx.state === "suspended") await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const splitter = ctx.createChannelSplitter(2);
      const anL = ctx.createAnalyser();
      const anR = ctx.createAnalyser();
      anL.fftSize = 512;
      anR.fftSize = 512;
      anL.smoothingTimeConstant = 0.65;
      anR.smoothingTimeConstant = 0.65;
      // Intentionally NOT connected to ctx.destination to prevent acoustic feedback
      src.connect(splitter);
      splitter.connect(anL, 0);
      splitter.connect(anR, Math.min(1, src.channelCount - 1));
      this._micStream = stream;
      this._micSource = src;
      this._micSplitter = splitter;
      this._micAnalyserL = anL;
      this._micAnalyserR = anR;
      this.micActive = true;
      return { ok: true, active: true };
    } catch (err) {
      return { ok: false, reason: (err && err.message) || "Microphone permission denied." };
    }
  }

  _applyChainNodes() {
    if (!this._ctx || !this._gain || !this._limiter) return;
    const now = this._ctx.currentTime;
    try {
      const g = this.soundEnabled ? this._effectiveGain() : 0;
      this._gain.gain.setTargetAtTime(g, now, 0.015);
      this._limiter.ratio.setTargetAtTime(!this.bypass && this.softLimit ? 20 : 1, now, 0.015);
    } catch {}
  }

  setChain({ trimDb, normGainDb, softLimit, bypass } = {}) {
    if (trimDb !== undefined && Number.isFinite(trimDb)) this.trimDb = clamp(trimDb, -18, 18);
    if (normGainDb !== undefined && Number.isFinite(normGainDb)) this.normGainDb = clamp(normGainDb, -36, 36);
    if (softLimit !== undefined) this.softLimit = Boolean(softLimit);
    if (bypass !== undefined) this.bypass = Boolean(bypass);
    this._applyChainNodes();
  }

  triggerPing(rt60 = 1.4, damping = 0.4, xNorm = 0.5, yNorm = 0.5) {
    if (!this.soundEnabled || !this._ctx) return;
    try {
      const ctx = this._ctx;
      const decayS = clamp(Number.isFinite(rt60) ? rt60 : 1.4, 0.25, 4.5);
      const damp = clamp(Number.isFinite(damping) ? damping : 0.4, 0.05, 0.95);
      const dur = clamp(decayS * 0.85, 0.35, 2.4);
      const len = Math.floor(dur * SAMPLE_RATE);
      const buf = ctx.createBuffer(2, len, SAMPLE_RATE);
      const outL = buf.getChannelData(0);
      const outR = buf.getChannelData(1);
      const pan = clamp(((Number.isFinite(xNorm) ? xNorm : 0.5) - 0.5) * 1.3, -0.75, 0.75);
      const dist = Math.hypot((xNorm || 0.5) - 0.5, (yNorm || 0.5) - 0.68);
      const gainL = Math.cos((pan + 1) * Math.PI * 0.25);
      const gainR = Math.sin((pan + 1) * Math.PI * 0.25);
      const earlyDelay = Math.floor((0.008 + dist * 0.022) * SAMPLE_RATE);
      const tau = decayS / 6.907755;
      let rng = 0x51a7b3c1;
      let lpL = 0, lpR = 0;
      const lpCoeff = 0.08 + (1 - damp) * 0.55;

      for (let i = 0; i < len; i++) {
        const t = i / SAMPLE_RATE;
        // Direct crisp studio impulse chime
        const chime = i < 1600
          ? (Math.sin(t * 2 * Math.PI * 1320) * 0.55 + Math.sin(t * 2 * Math.PI * 2640) * 0.25) * Math.exp(-t * 95)
          : 0;
        const click = i < 48 ? Math.sin((i / 48) * Math.PI) * 0.6 : 0;
        const env = Math.exp(-t / tau);
        rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
        const nL = ((rng >>> 8) * 1.1920928955078125e-7) - 1;
        rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
        const nR = ((rng >>> 8) * 1.1920928955078125e-7) - 1;
        lpL += lpCoeff * (nL - lpL);
        lpR += lpCoeff * (nR - lpR);
        const tailGate = i > earlyDelay ? 0.24 * env : 0;
        outL[i] = (click + chime) * gainL + lpL * tailGate;
        outR[i] = (click + chime) * gainR + lpR * tailGate;
      }
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = 0.34;
      src.buffer = buf;
      src.connect(g);
      g.connect(ctx.destination);
      src.start();
    } catch {}
  }

  sampleLiveFrame(nowSec) {
    const ls = this._leftSlice;
    const rs = this._rightSlice;
    const mono = this._monoSlice;

    if (this.micActive && this._micAnalyserL && this._micAnalyserR) {
      this._micAnalyserL.getFloatTimeDomainData(ls);
      this._micAnalyserR.getFloatTimeDomainData(rs);
      for (let i = 0; i < FFT_N; i++) mono[i] = 0.5 * (ls[i] + rs[i]);
    } else if (this.track && this.track.left && this.track.left.length > 0) {
      const t = Number.isFinite(nowSec) ? nowSec : this.now();
      const left = this.track.left;
      const right = this.track.right;
      const len = Math.min(left.length, right.length);
      const endIdx = Math.floor(t * SAMPLE_RATE) % len;
      const gain = this._effectiveGain();
      const limit = !this.bypass && this.softLimit;
      for (let i = 0; i < FFT_N; i++) {
        const idx = (endIdx - FFT_N + i + len) % len;
        let l = left[idx] * gain;
        let r = right[idx] * gain;
        if (limit) {
          l = softLimitSample(l);
          r = softLimitSample(r);
        }
        ls[i] = l;
        rs[i] = r;
        mono[i] = 0.5 * (l + r);
      }
    } else {
      ls.fill(0);
      rs.fill(0);
      mono.fill(0);
    }

    fft256MagDb(mono, this._fftRe, this._fftIm, this._spectrumDb, 0.64);

    let peakL = 0, peakR = 0, sumL2 = 0, sumR2 = 0, sumLR = 0, tp = 0;
    for (let i = 0; i < FFT_N; i++) {
      const l = ls[i];
      const r = rs[i];
      const al = l < 0 ? -l : l;
      const ar = r < 0 ? -r : r;
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
      sumL2 += l * l;
      sumR2 += r * r;
      sumLR += l * r;
      // 4x Catmull-Rom inter-sample true-peak estimate
      if (i > 0 && i < FFT_N - 2) {
        const ml = Math.abs(-0.0625 * ls[i - 1] + 0.5625 * l + 0.5625 * ls[i + 1] - 0.0625 * ls[i + 2]);
        const mr = Math.abs(-0.0625 * rs[i - 1] + 0.5625 * r + 0.5625 * rs[i + 1] - 0.0625 * rs[i + 2]);
        if (ml > tp) tp = ml;
        if (mr > tp) tp = mr;
      }
    }
    const maxP = peakL > peakR ? peakL : peakR;
    if (maxP > tp) tp = maxP;

    const rmsL = Math.sqrt(sumL2 / FFT_N);
    const rmsR = Math.sqrt(sumR2 / FFT_N);
    const denom = Math.sqrt(sumL2 * sumR2);
    const corr = denom > 1e-10 ? clamp(sumLR / denom, -1, 1) : 1;
    const rawTpDb = tp > 1e-5 ? clamp(20 * Math.log10(tp), -96, 6) : -96;
    const rmsPow = 0.5 * (sumL2 + sumR2) / FFT_N;
    const instLufs = rmsPow > 1e-9 ? clamp(10 * Math.log10(rmsPow) - 0.691, -70, 0) : -70;

    // Smooth critically-damped ballistics for momentary LUFS and true-peak
    this._smoothLufsM += (instLufs - this._smoothLufsM) * (instLufs > this._smoothLufsM ? 0.28 : 0.10);
    this._smoothTpDb += (rawTpDb - this._smoothTpDb) * (rawTpDb > this._smoothTpDb ? 0.45 : 0.12);

    return {
      leftSlice: ls,
      rightSlice: rs,
      spectrumDb: this._spectrumDb,
      peakL,
      peakR,
      rmsL,
      rmsR,
      corr,
      truePeakDb: this._smoothTpDb,
      lufsM: this._smoothLufsM,
      isMic: this.micActive,
    };
  }

  renderMasteredWav() {
    const tr = this.track || synthesizePresetTrack(0, 8);
    const len = Math.min(tr.left.length, tr.right.length);
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    const gain = this._effectiveGain();
    const limit = !this.bypass && this.softLimit;
    for (let i = 0; i < len; i++) {
      let l = tr.left[i] * gain;
      let r = tr.right[i] * gain;
      if (limit) {
        l = softLimitSample(l);
        r = softLimitSample(r);
      }
      outL[i] = l;
      outR[i] = r;
    }
    return encodeWavPcm16(outL, outR, SAMPLE_RATE);
  }
}
