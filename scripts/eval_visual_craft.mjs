#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Canonical fail-closed Visual Craft evaluator: WGSL reserved-word lint, headless WebGPU capture,
// vc_eval_diff scoring, and mandatory animated H.264 MP4 motion reel encoding (zero npm deps).

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = path.join(REPO_ROOT, "docs");
const VC_DIR = path.join(DOCS_ROOT, "web_visual_craft");
const MAX_DIFF_PIXELS = 368640;
const MAX_BODY_BYTES = 64 * 1024 * 1024;
const MOTION_THRESHOLD = 0.005;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".wgsl": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const WGSL_RESERVED_WORDS = new Set([
  "active", "alignas", "alignof", "as", "asm", "asm_fragment", "async",
  "attribute", "auto", "await", "become", "binding_array", "cast", "catch",
  "class", "co_await", "co_return", "co_yield", "coherent", "column_major",
  "common", "compile", "compile_fragment", "concept", "const_cast", "debugger",
  "decltype", "delete", "demote", "demote_to_helper", "do", "dynamic_cast",
  "enum", "explicit", "export", "extends", "extern", "external", "fallthrough",
  "filter", "final", "finally", "friend", "from", "fxgroup", "get", "goto",
  "groupshared", "highp", "impl", "implements", "import", "inline", "input",
  "instanceof", "interface", "layout", "lowp", "macro", "macro_rules", "match",
  "mediump", "meta", "mod", "module", "move", "mut", "mutable", "namespace",
  "new", "nil", "noexcept", "noinline", "nointerpolation", "noperspective",
  "null", "nullptr", "of", "operator", "output", "package", "packoffset",
  "partition", "patch", "pixelfragment", "precise", "precision", "premerge",
  "priv", "protected", "pub", "public", "readonly", "ref", "regardless",
  "register", "reinterpret_cast", "require", "resource", "restrict", "sample",
  "self", "set", "shared", "sizeof", "smooth", "snorm", "static",
  "static_assert", "static_cast", "std", "subroutine", "super", "target",
  "template", "this", "thread_local", "throw", "trait", "try", "type",
  "typedef", "typeid", "typename", "typeof", "uniform", "union", "unless",
  "unorm", "unsafe", "unsized", "use", "using", "varying", "virtual",
  "volatile", "wgsl", "where", "with", "writeonly", "yield",
]);

function stripWgslCommentsAndStrings(src) {
  let out = "";
  let i = 0;
  let blockDepth = 0;
  let inString = false;
  while (i < src.length) {
    const ch = src[i];
    const nx = src[i + 1];
    if (inString) {
      if (ch === "\\" && i + 1 < src.length) {
        out += src[i + 1] === "\n" ? " \n" : "  ";
        i += 2;
      } else if (ch === "\"") {
        inString = false;
        out += " ";
        i += 1;
      } else {
        out += ch === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }
    if (blockDepth > 0) {
      if (ch === "/" && nx === "*") {
        blockDepth += 1;
        out += "  ";
        i += 2;
      } else if (ch === "*" && nx === "/") {
        blockDepth -= 1;
        out += "  ";
        i += 2;
      } else {
        out += ch === "\n" ? "\n" : " ";
        i += 1;
      }
      continue;
    }
    if (ch === "/" && nx === "/") {
      while (i < src.length && src[i] !== "\n") {
        out += " ";
        i += 1;
      }
      continue;
    }
    if (ch === "/" && nx === "*") {
      blockDepth = 1;
      out += "  ";
      i += 2;
      continue;
    }
    if (ch === "\"") {
      inString = true;
      out += " ";
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function isInsideAddressSpace(clean, start, end) {
  const before = clean.slice(Math.max(0, start - 24), start);
  const after = clean.slice(end, Math.min(clean.length, end + 8));
  return /(?:^|[^\w])(?:var|ptr)\s*<\s*$/.test(before) && /^\s*[,>]/.test(after);
}

function isInsideInterpolate(clean, start) {
  const before = clean.slice(Math.max(0, start - 48), start);
  return /@interpolate\s*\([^)]*$/.test(before);
}

export function lintWgslReservedWords(src, label = "<wgsl>") {
  const clean = stripWgslCommentsAndStrings(src);
  const hits = [];
  const lineStarts = [0];
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === "\n") lineStarts.push(i + 1);
  }
  const lineOf = (idx) => {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lineStarts[mid] <= idx) lo = mid + 1;
      else hi = mid - 1;
    }
    return hi + 1;
  };
  const re = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const word = m[0];
    if (!WGSL_RESERVED_WORDS.has(word)) continue;
    const start = m.index;
    const end = start + word.length;
    if (word === "uniform" && isInsideAddressSpace(clean, start, end)) continue;
    if (word === "sample" && isInsideInterpolate(clean, start)) continue;
    const prevCh = start > 0 ? clean[start - 1] : "";
    if (prevCh === "@") continue;
    hits.push({ file: label, line: lineOf(start), word });
  }
  return hits;
}

function parseBoolArg(val, fallback) {
  if (val === undefined) return fallback;
  const s = String(val).toLowerCase();
  if (s === "true" || s === "1" || s === "yes") return true;
  if (s === "false" || s === "0" || s === "no") return false;
  throw new Error(`Invalid boolean value: ${val}`);
}

function parseArgs(argv) {
  const opts = { frames: 90, fps: 30, noMp4: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    const key = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
    const hasInline = eq >= 0;
    const nextVal = () => {
      if (hasInline) return arg.slice(eq + 1);
      if (i + 1 >= argv.length) throw new Error(`Missing value for --${key}`);
      return argv[++i];
    };
    if (key === "study") opts.study = Number(nextVal());
    else if (key === "ref") opts.ref = nextVal();
    else if (key === "out") opts.out = nextVal();
    else if (key === "iter") opts.iter = nextVal();
    else if (key === "frames") opts.frames = Number(nextVal());
    else if (key === "fps") opts.fps = Number(nextVal());
    else if (key === "no-mp4") {
      if (hasInline) opts.noMp4 = parseBoolArg(arg.slice(eq + 1), false);
      else if (i + 1 < argv.length && /^(true|false|0|1)$/i.test(argv[i + 1])) opts.noMp4 = parseBoolArg(argv[++i], false);
      else opts.noMp4 = true;
    } else if (key === "chrome") opts.chrome = nextVal();
    else if (key === "lint-wgsl") opts.lintWgsl = nextVal();
    else if (key === "help") opts.help = true;
    else throw new Error(`Unknown flag: --${key}`);
  }
  return opts;
}

function usage() {
  console.error(
    "Usage: node scripts/eval_visual_craft.mjs --study <id> --ref <ref.jpg> --out <dir> --iter <tag> " +
    "[--frames 90 --fps 30 --no-mp4=false] | --lint-wgsl <file.wgsl>"
  );
}

function resolveStudyWgsl(studyId) {
  const js = fs.readFileSync(path.join(VC_DIR, "gpu_studies.js"), "utf8");
  const tupleRe = new RegExp(`\\[\\s*${studyId}\\s*,\\s*"\\.\\/(study_[a-zA-Z0-9_]+\\.wgsl)"`);
  const tupleMatch = tupleRe.exec(js);
  if (tupleMatch) return path.join(VC_DIR, tupleMatch[1]);
  const regRe = new RegExp(`registry\\.set\\(\\s*${studyId}\\s*,`);
  const regMatch = regRe.exec(js);
  if (regMatch) {
    const before = js.slice(0, regMatch.index);
    const fetches = [...before.matchAll(/fetchWgsl\("\.\/(study_[a-zA-Z0-9_]+\.wgsl)"\)/g)];
    if (fetches.length) return path.join(VC_DIR, fetches[fetches.length - 1][1]);
  }
  const pad = String(studyId + 1).padStart(2, "0");
  const found = fs.readdirSync(VC_DIR).find((f) => f.startsWith(`study_${pad}_`) && f.endsWith(".wgsl"));
  if (found) return path.join(VC_DIR, found);
  throw new Error(`Could not resolve WGSL file for study_id=${studyId}`);
}

function findChrome(override) {
  const candidates = [
    override,
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/opt/homebrew/bin/chromium",
    "google-chrome",
    "chromium",
  ].filter(Boolean);
  for (const c of candidates) {
    if (c.includes("/") || c.includes("\\")) {
      if (fs.existsSync(c)) return c;
    } else {
      const r = spawnSync("which", [c], { encoding: "utf8" });
      if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split("\n")[0];
    }
  }
  throw new Error("Chrome/Chromium executable not found; pass --chrome <path>");
}

function ensureFfmpeg() {
  const r = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("ffmpeg is required for mandatory MP4 motion reel encoding");
}

function clampEvalSize(w, h) {
  let dw = Math.min(640, Math.max(16, Math.round(w)));
  let dh = Math.min(800, Math.max(16, Math.round(h)));
  if (dw * dh > MAX_DIFF_PIXELS) {
    const s = Math.sqrt(MAX_DIFF_PIXELS / (dw * dh));
    dw = Math.max(16, Math.floor(dw * s));
    dh = Math.max(16, Math.floor(dh * s));
  }
  return [dw, dh];
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Request body exceeds limit"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function meanAbsDiffRgb(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 4) return 0;
  let sum = 0;
  let pixels = 0;
  for (let i = 0; i + 3 < n; i += 4) {
    sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    pixels += 1;
  }
  return pixels > 0 ? sum / (pixels * 3 * 255) : 0;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", (e) => reject(e.error || new Error("CDP WebSocket error")), { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else entry.resolve(msg.result);
      } else if (msg.method) {
        const fns = this.listeners.get(msg.method);
        if (fns) for (const fn of fns) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || "JS eval error");
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function waitForDebugPort(chromeProc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Timed out waiting for Chrome DevTools endpoint")), timeoutMs);
    const onData = (chunk) => {
      buf += chunk.toString("utf8");
      const m = /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/\S+)/.exec(buf);
      if (m) {
        clearTimeout(timer);
        chromeProc.stderr.off("data", onData);
        resolve(m[1]);
      }
    };
    chromeProc.stderr.on("data", onData);
    chromeProc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}: ${buf.trim().slice(-400)}`));
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return;
  }
  if (opts.lintWgsl) {
    const target = path.resolve(opts.lintWgsl);
    const hits = lintWgslReservedWords(fs.readFileSync(target, "utf8"), target);
    if (hits.length) {
      for (const h of hits) console.error(`WGSL reserved word "${h.word}" at ${h.file}:${h.line}`);
      process.exitCode = 1;
      return;
    }
    console.log(`WGSL lint passed: ${target}`);
    return;
  }
  if (!Number.isInteger(opts.study) || opts.study < 0 || !opts.ref || !opts.out || !opts.iter) {
    usage();
    process.exitCode = 2;
    return;
  }
  if (!Number.isInteger(opts.frames) || opts.frames < 2 || !Number.isFinite(opts.fps) || opts.fps <= 0) {
    throw new Error("--frames must be integer >= 2 and --fps must be > 0");
  }
  if (!/^[A-Za-z0-9._-]+$/.test(opts.iter)) {
    throw new Error("--iter may only contain [A-Za-z0-9._-]");
  }
  const refPath = path.resolve(opts.ref);
  if (!fs.statSync(refPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Reference image not found: ${refPath}`);
  }
  const outDir = path.resolve(opts.out);
  fs.mkdirSync(outDir, { recursive: true });

  const wgslPath = resolveStudyWgsl(opts.study);
  const slug = path.basename(wgslPath, ".wgsl");
  const wgslHits = lintWgslReservedWords(fs.readFileSync(wgslPath, "utf8"), path.relative(REPO_ROOT, wgslPath));
  if (wgslHits.length) {
    for (const h of wgslHits) console.error(`WGSL reserved word "${h.word}" at ${h.file}:${h.line}`);
    throw new Error(`WGSL reserved-word lint failed with ${wgslHits.length} violation(s)`);
  }

  if (!opts.noMp4) ensureFfmpeg();
  const chromeBin = findChrome(opts.chrome);

  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "bm-vc-chrome-"));
  let server = null;
  let chromeProc = null;
  let cdp = null;
  let ffProc = null;
  let ffDone = null;
  let ffErrBuf = "";
  let frameCount = 0;
  let frame0 = null;
  let frameMid = null;
  let frameEnd = null;
  const midIdx = Math.floor((opts.frames - 1) / 2);
  const endIdx = opts.frames - 1;
  const mp4Path = opts.noMp4 ? null : path.join(outDir, `${slug}_${opts.iter}.mp4`);
  const errs = [];
  const allowedUploads = new Set([
    `hdr_${opts.iter}_${slug}.png`,
    `compare_${opts.iter}_${slug}.png`,
    "sanity_mid.png",
  ]);
  const refExt = path.extname(refPath).toLowerCase();
  const refMime = MIME_TYPES[refExt] || "application/octet-stream";

  try {
    server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
        if (req.method === "GET" && reqUrl.pathname === "/__ref") {
          const data = fs.readFileSync(refPath);
          res.writeHead(200, { "Content-Type": refMime, "Cache-Control": "no-store" });
          res.end(data);
          return;
        }
        if (req.method === "POST" && reqUrl.pathname === "/__upload") {
          const name = reqUrl.searchParams.get("name") || "";
          if (!allowedUploads.has(name)) {
            res.writeHead(400);
            res.end("Invalid upload name");
            return;
          }
          const body = await readBody(req);
          fs.writeFileSync(path.join(outDir, name), body);
          res.writeHead(200);
          res.end("ok");
          return;
        }
        if (req.method === "POST" && reqUrl.pathname === "/__raw_frame") {
          const body = await readBody(req);
          const idx = Number(reqUrl.searchParams.get("idx"));
          if (idx === 0) frame0 = Buffer.from(body);
          if (idx === midIdx) frameMid = Buffer.from(body);
          if (idx === endIdx) frameEnd = Buffer.from(body);
          if (ffProc && ffProc.stdin && !ffProc.stdin.destroyed) {
            if (!ffProc.stdin.write(body)) await once(ffProc.stdin, "drain");
          }
          frameCount += 1;
          res.writeHead(200);
          res.end("ok");
          return;
        }
        if (req.method !== "GET" && req.method !== "HEAD") {
          res.writeHead(405);
          res.end();
          return;
        }
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath.endsWith("/")) relPath += "index.html";
        const resolved = path.resolve(DOCS_ROOT, `.${relPath}`);
        if (resolved !== DOCS_ROOT && !resolved.startsWith(DOCS_ROOT + path.sep)) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        if (!fs.statSync(resolved, { throwIfNoEntry: false })?.isFile()) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store" });
        if (req.method === "HEAD") res.end();
        else fs.createReadStream(resolved).pipe(res);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const pageUrl = `http://127.0.0.1:${port}/web_visual_craft/?study=${opts.study}&capture=1&bare=1`;

    const chromeArgs = [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-timer-throttling",
      "--enable-unsafe-webgpu",
      "--enable-features=Vulkan,WebGPU",
      "--ignore-gpu-blocklist",
      "--disable-gpu-sandbox",
      "--remote-debugging-port=0",
      `--user-data-dir=${tmpProfile}`,
      "about:blank",
    ];
    if (process.platform === "darwin") chromeArgs.push("--use-angle=metal");

    chromeProc = spawn(chromeBin, chromeArgs, { stdio: ["ignore", "ignore", "pipe"] });
    const browserWsUrl = await waitForDebugPort(chromeProc);
    const verResp = await fetch(`http://127.0.0.1:${new URL(browserWsUrl).port}/json/list`);
    const targets = await verResp.json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) throw new Error("No inspectable Chrome page target found");

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.open();
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Page.enable");

    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") {
        const text = (p.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
        if (text) errs.push(`console.error: ${text}`);
      }
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      const desc = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "uncaught exception";
      errs.push(`exception: ${desc}`);
    });
    cdp.on("Log.entryAdded", (p) => {
      const e = p.entry;
      if (e?.level === "error" && !/favicon\.ico/.test(e.url || "")) {
        errs.push(`log.error: ${e.text || e.source}`);
      }
    });

    await cdp.send("Page.navigate", { url: pageUrl });
    const deadline = Date.now() + 30000;
    let ready = false;
    while (Date.now() < deadline) {
      ready = await cdp.evalJson("Boolean(window.__vcReady)");
      if (ready) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) throw new Error("Timed out waiting for window.__vcReady");

    const meta = await cdp.evalJson("window.__gpuMeta()");
    if (!meta?.active) {
      throw new Error(`Study ${opts.study} is not active on WebGPU HDR (adapter unavailable or shader failed to load)`);
    }
    const [evalW, evalH] = clampEvalSize(meta.evalSize[0], meta.evalSize[1]);
    const [hiW, hiH] = meta.gpuHi;
    const [mp4W, mp4H] = meta.gpu;

    const evalRes = await cdp.evalJson(`(async () => {
      const uploadPng = async (canvas, name) => {
        const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("toBlob failed")), "image/png"));
        const resp = await fetch("/__upload?name=" + encodeURIComponent(name), { method: "POST", body: blob });
        if (!resp.ok) throw new Error("Upload failed: " + name + " HTTP " + resp.status);
      };
      const rgbaToCanvas = (data, w, h) => {
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
        return c;
      };

      const refResp = await fetch("/__ref");
      if (!refResp.ok) throw new Error("Failed loading /__ref");
      const refBlob = await refResp.blob();
      const refBmp = await createImageBitmap(refBlob);
      const refC = document.createElement("canvas");
      refC.width = ${evalW}; refC.height = ${evalH};
      refC.getContext("2d").drawImage(refBmp, 0, 0, ${evalW}, ${evalH});
      const refData = refC.getContext("2d").getImageData(0, 0, ${evalW}, ${evalH}).data;

      const ev = await window.__readbackGpu(${evalW}, ${evalH}, 0);
      if (!ev) throw new Error("__readbackGpu returned null at evalSize");
      const diff = window.__evalDiffRaw(refData, ev.data, ${evalW}, ${evalH});
      if (!diff.ok) throw new Error("vc_eval_diff failed");

      const renC = rgbaToCanvas(ev.data, ${evalW}, ${evalH});
      const hmC = rgbaToCanvas(diff.hm, ${evalW}, ${evalH});
      const cmp = document.createElement("canvas");
      cmp.width = ${evalW} * 3; cmp.height = ${evalH};
      const cc = cmp.getContext("2d");
      cc.drawImage(refC, 0, 0);
      cc.drawImage(renC, ${evalW}, 0);
      cc.drawImage(hmC, ${evalW} * 2, 0);
      await uploadPng(cmp, ${JSON.stringify(`compare_${opts.iter}_${slug}.png`)});

      const hi = await window.__readbackGpu(${hiW}, ${hiH}, 0);
      if (!hi) throw new Error("__readbackGpu returned null at gpuHi");
      await uploadPng(rgbaToCanvas(hi.data, hi.w, hi.h), ${JSON.stringify(`hdr_${opts.iter}_${slug}.png`)});

      const mid = await window.__readbackGpu(${evalW}, ${evalH}, 1.5);
      if (!mid) throw new Error("__readbackGpu returned null at t=1.5s");
      await uploadPng(rgbaToCanvas(mid.data, mid.w, mid.h), "sanity_mid.png");

      return { m: diff.m, hiMs: hi.ms };
    })()`);

    let mp4Bytes = 0;
    if (!opts.noMp4) {
      ffProc = spawn("ffmpeg", [
        "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", `${mp4W}x${mp4H}`, "-r", String(opts.fps),
        "-i", "pipe:0",
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        mp4Path,
      ], { stdio: ["pipe", "ignore", "pipe"] });
      ffProc.stderr.on("data", (d) => { ffErrBuf += d.toString("utf8"); });
      ffDone = new Promise((resolve, reject) => {
        ffProc.once("error", reject);
        ffProc.once("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`ffmpeg exited ${code}: ${ffErrBuf.trim()}`));
        });
      });

      await cdp.evalJson(`(async () => {
        const frames = ${opts.frames};
        const fps = ${opts.fps};
        for (let i = 0; i < frames; i++) {
          const t = i / fps;
          const res = await window.__readbackGpu(${mp4W}, ${mp4H}, t);
          if (!res) throw new Error("__readbackGpu failed at frame " + i);
          const bytes = res.data instanceof Uint8ClampedArray
            ? new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength)
            : new Uint8Array(res.data);
          const resp = await fetch("/__raw_frame?idx=" + i, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: bytes,
          });
          if (!resp.ok) throw new Error("Frame upload failed at " + i + ": HTTP " + resp.status);
        }
        return frames;
      })()`);

      ffProc.stdin.end();
      await ffDone;
      mp4Bytes = fs.statSync(mp4Path).size;
      if (mp4Bytes <= 0) throw new Error(`Encoded MP4 is empty: ${mp4Path}`);
    }

    const motionDelta0Mid = frame0 && frameMid ? meanAbsDiffRgb(frame0, frameMid) : 0;
    const motionDeltaMidEnd = frameMid && frameEnd ? meanAbsDiffRgb(frameMid, frameEnd) : 0;
    const motionDelta0End = frame0 && frameEnd ? meanAbsDiffRgb(frame0, frameEnd) : 0;
    const motionDelta = !opts.noMp4 ? (motionDelta0Mid + motionDeltaMidEnd + motionDelta0End) / 3 : 0;

    const m = evalRes.m;
    const metrics = {
      study: opts.study,
      slug,
      iter: opts.iter,
      evalSize: [evalW, evalH],
      hiSize: [hiW, hiH],
      mp4Size: opts.noMp4 ? null : [mp4W, mp4H],
      comp: Number(m[5].toFixed(4)),
      mae: Number(m[4].toFixed(4)),
      luma: Number(m[0].toFixed(4)),
      struct: Number(m[1].toFixed(4)),
      chroma: Number(m[2].toFixed(4)),
      edge: Number(m[3].toFixed(4)),
      msSsim: Number(m[8].toFixed(4)),
      hiMatch: Number(m[9].toFixed(4)),
      contrast: Number(m[10].toFixed(4)),
      perc: Number(m[11].toFixed(4)),
      hiMs: Number(evalRes.hiMs.toFixed(2)),
      motionDelta: Number(motionDelta.toFixed(6)),
      motionDelta0Mid: Number(motionDelta0Mid.toFixed(6)),
      motionDeltaMidEnd: Number(motionDeltaMidEnd.toFixed(6)),
      motionDelta0End: Number(motionDelta0End.toFixed(6)),
      mp4Bytes,
      mp4Path,
      frames: opts.noMp4 ? 0 : frameCount,
      fps: opts.noMp4 ? 0 : opts.fps,
      errs,
    };
    const metricsPath = path.join(outDir, `metrics_${opts.iter}.json`);
    fs.writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + "\n");
    console.log(JSON.stringify(metrics));

    if (errs.length > 0) {
      throw new Error(`Console/WebGPU validation errors detected (${errs.length}): ${errs[0]}`);
    }
    if (!opts.noMp4 && motionDelta <= MOTION_THRESHOLD) {
      throw new Error(`Static animation rejected: motionDelta=${motionDelta.toFixed(6)} <= ${MOTION_THRESHOLD}`);
    }
  } finally {
    if (ffProc && ffProc.exitCode === null) {
      try { ffProc.stdin.destroy(); ffProc.kill("SIGTERM"); } catch { /* ignore */ }
    }
    if (cdp) cdp.close();
    if (chromeProc && chromeProc.exitCode === null) {
      chromeProc.kill("SIGTERM");
      await Promise.race([
        once(chromeProc, "exit").catch(() => {}),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
      if (chromeProc.exitCode === null) {
        try { chromeProc.kill("SIGKILL"); } catch { /* ignore */ }
      }
    }
    if (server) {
      await new Promise((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err?.stack || String(err));
    process.exitCode = 1;
  });
}
