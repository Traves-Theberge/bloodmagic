// Generic Blood surface ABI. The module owns its state, input mapping and RGBA pixels.
const canvas = document.querySelector("canvas[data-blood]");
const status = document.querySelector("[role=status]");
const encoder = new TextEncoder();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

async function run() {
  const paths = canvas.dataset.files?.match(/\S+/g) ?? [];
  const [binary, ...assets] = await Promise.all(
    [...[canvas.dataset.blood, ...paths].map(read),
      ...(canvas.dataset.optionalFiles?.match(/\S+/g) ?? []).map(path => read(path).catch(() => new Uint8Array()))]
  );
  const { instance } = await WebAssembly.instantiate(binary, {
    env: { blood_present_rgba: present }
  });
  const api = instance.exports;
  api.__wasm_call_ctors?.();
  const context = canvas.getContext("2d", { alpha: false });
  const alloc = n => api.blood_alloc(n, 16) >>> 0;
  const bytes = (p, n) => new Uint8Array(api.memory.buffer, p, n);
  function send(data, callback) {
    const n = data.length, p = alloc(n);
    try { bytes(p, n).set(data); return callback(p, n); }
    finally { api.blood_free(p, n); }
  }

  let id, buffer, length, image, density;
  // A module can lend its own pixels during present(). Only the synchronous
  // upload may use them. Other modules write into the host's transfer buffer.
  function present(p, n) {
    if ((n >>> 0) !== canvas.width * canvas.height * 4) throw new Error("Frame size mismatch");
    if (image?.data.buffer !== api.memory.buffer || image.data.byteOffset !== (p >>> 0)) {
      image = new ImageData(new Uint8ClampedArray(api.memory.buffer, p >>> 0, n), canvas.width, canvas.height);
    }
    context.putImageData(image, 0, 0);
    if (api.present) image = null;
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / Math.max(1, w * h)));
    const x = Math.max(1, Math.round(w * scale)), y = Math.max(1, Math.round(h * scale));
    const same = buffer && x === canvas.width && y === canvas.height;
    if (same && scale === density) return;
    if (id && !api.resize(id, x, y, scale)) throw new Error("Resize failed");
    density = scale;
    if (same) return;
    canvas.width = x;
    canvas.height = y;
    const size = api.present ? 4096 : x * y * 4;
    if (length !== size) {
      if (buffer) api.blood_free(buffer, length);
      length = size;
      buffer = alloc(length);
    }
    image = null;
  }
  const files = api.files?.() ?? 0n;
  for (const file of assets) {
    if (!send(file, (p, n) => api.append(files, p, n))) throw new Error("Asset upload failed");
  }
  assets.length = 0;
  resize();
  id = send(encoder.encode(location.search + location.hash), (p, n) =>
    api.start(files, canvas.width, canvas.height, density, p, n));
  if (!id) throw new Error("Invalid application data");

  // A module may send a file over a one-shot, same-origin MessagePort.
  // File contents and the associated view never enter navigation history.
  function handoff(spec, file) {
    const url = new URL(spec.url, location.href);
    const fail = () => report(0, {});
    if (url.origin !== location.origin) return fail();
    const child = window.open(url.href, "_blank");
    if (!child) return fail();
    const cancel = () => { clearTimeout(timer); removeEventListener("message", deliver); removeEventListener("pagehide", cancel); };
    function deliver(e) {
      if (e.source !== child || e.origin !== url.origin || e.data !== spec.protocol || e.ports.length !== 1) return;
      try {
        if (child.location.pathname !== url.pathname) return fail();
        e.ports[0].postMessage({ ...spec.body, file });
      } catch { fail(); }
      finally { e.ports[0].close(); cancel(); }
    }
    const timer = setTimeout(() => { cancel(); fail(); }, 60000);
    addEventListener("message", deliver);
    addEventListener("pagehide", cancel);
  }
  function download() {
    const n = api.size?.(id);
    if (!n) return;
    const transfer = api.transfer?.(id, buffer, Math.min(length, 4096));
    const spec = transfer && JSON.parse(new TextDecoder().decode(bytes(buffer, transfer)));
    const p = alloc(n + 256);
    try {
      const size = api.take(id, p, 256, p + 256, n);
      if (!size) throw new Error("File transfer failed");
      const link = document.createElement("a");
      link.download = new TextDecoder().decode(bytes(p, size));
      if (spec) return handoff(spec, new File([bytes(p + 256, n)], link.download, { lastModified: 0 }));
      link.href = URL.createObjectURL(new Blob([bytes(p + 256, n)]));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } finally { api.blood_free(p, n + 256); }
  }

  // Optional audio device. Buffer scheduling stays here. The module
  // supplies two 48 kHz planes and changes its stream ID to flush them.
  const framesPerBlock = 2048;
  let device, stream, next, pcm;
  const queued = new Set();
  function flush() {
    for (const source of queued) { source.stop(); source.disconnect(); }
    queued.clear();
    next = 0;
  }
  function failed() {
    flush();
    api.audio_fail(id);
    stream = undefined;
  }
  function sound() {
    if (!api.audio) return;
    const requested = api.audio(id);
    if (requested === stream) return;
    flush();
    stream = requested;
    if (!stream) { device?.suspend().catch(() => {}); return; }
    try {
      device ??= new AudioContext({ sampleRate: 48000 });
      device.resume().catch(failed);
    } catch { failed(); }
  }
  function fill(clock) {
    if (!(stream > 0) || device?.state !== "running") return;
    const count = framesPerBlock;
    pcm ??= alloc(count * 8);
    const now = device.currentTime;
    if (clock < 0) clock = now;
    next = Math.max(next, now + .008);
    while (next < now + .096) {
      if (!api.mix(id, next - clock, pcm, count * 2)) return failed();
      const node = device.createBufferSource();
      node.buffer = device.createBuffer(2, count, 48000);
      for (let i = 0; i < 2; i++) {
        node.buffer.copyToChannel(new Float32Array(api.memory.buffer, pcm + i * count * 4, count), i);
      }
      node.connect(device.destination);
      node.onended = () => { queued.delete(node); node.disconnect(); };
      queued.add(node);
      node.start(next);
      next += node.buffer.duration;
    }
  }

  // Optional OS services. The module requests access, consumes raw events
  // and chooses the resolution and cadence for any video frames it needs.
  const devices = new Map();
  if (api.services) {
    api.services(id, !isSecureContext ? 0 : (window.showOpenFilePicker ? 1 : 0) |
      (navigator.geolocation ? 2 : 0) | (navigator.mediaDevices?.getUserMedia ? 4 : 0));
    addEventListener("beforeunload", e => {
      if (api.dirty(id)) { e.preventDefault(); e.returnValue = ""; }
    });
  }
  const report = (key, error) => send(encoder.encode(error.name || ""),
    (p, n) => api.error(id, key, error.code || 0, p, n));
  function release(key) {
    const item = devices.get(key);
    devices.delete(key);
    item?.stop?.();
  }
  async function acquire(key) {
    const item = {};
    devices.set(key, item);
    const live = () => devices.get(key) === item;
    const fail = error => { if (live()) { release(key); report(key, error); } };
    try {
      if (key === 1) {
        const [handle] = await window.showOpenFilePicker();
        let prev, retry = 0;
        while (live()) {
          try {
            const file = await handle.getFile();
            if (!live()) return;
            if (!prev || prev.lastModified !== file.lastModified || prev.size !== file.size) {
              const view = file.size > api.watch_limit(id) ? new Uint8Array()
                : new Uint8Array(await file.slice(api.offset(id)).arrayBuffer());
              if (!live()) return;
              send(view, (p, n) => api.update(id, file.size, p, n));
              prev = file;
            }
            retry = 0;
          } catch (e) { if (e.name !== "NotReadableError" || ++retry > 4) throw e; }
          await new Promise(resolve => setTimeout(resolve, 350));
        }
      } else if (key === 2) {
        const geo = navigator.geolocation;
        const watch = geo.watchPosition(({ coords: c, timestamp }) => {
          if (live()) api.position(id, timestamp, c.latitude, c.longitude, c.accuracy, c.altitude ?? NaN);
        }, fail, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
        item.stop = () => geo.clearWatch(watch);
        if (!live()) item.stop();
      } else {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        const video = document.createElement("video");
        item.stop = () => { media.getTracks().forEach(t => t.stop()); video.srcObject = null; };
        if (!live() || document.hidden) { item.stop(); return; }
        media.getVideoTracks().forEach(t => t.addEventListener("ended", () => fail({ name: "Ended" }), { once: true }));
        video.playsInline = video.muted = true;
        video.srcObject = media;
        await video.play();
        const frame = document.createElement("canvas");
        const ctx = frame.getContext("2d", { willReadFrequently: true });
        item.read = time => {
          if (!video.videoWidth || video.readyState < 2) return;
          const size = api.video_size(id, time);
          if (!size) return;
          const scale = Math.min(1, size / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (frame.width !== w || frame.height !== h) { frame.width = w; frame.height = h; }
          try {
            ctx.drawImage(video, 0, 0, w, h);
            send(ctx.getImageData(0, 0, w, h).data, (p, n) => api.video(id, Date.now(), w, h, p, n));
          } catch (e) { fail(e); }
        };
      }
    } catch (e) { fail(e); }
  }
  function syncDevices(start = false) {
    if (!api.active) return;
    const wanted = api.active(id);
    for (const key of devices.keys()) if (!(wanted & key)) release(key);
    if (start) for (const key of [1, 2, 4]) if ((wanted & key) && !devices.has(key)) acquire(key);
  }

  // Platform services are optional. The module decides when to request a file,
  // the byte limit, how to interpret it and what to announce.
  const picker = document.querySelector("input[data-blood-file]");
  const live = document.querySelector("[data-blood-live]");
  let limit = api.file_limit?.() ?? 0;
  // Optional bounded read. Blood chooses the URL, byte limit and request
  // lifetime. A replacement or a closed panel cancels the previous stream.
  let request;
  function syncRequest() {
    if (!api.get_id) return;
    const serial = api.get_id(id);
    if (serial === request?.serial) return;
    request?.abort();
    request = undefined;
    if (serial) {
      const controller = new AbortController();
      request = { serial, abort: () => controller.abort() };
      receive(serial, controller);
    }
  }
  async function receive(serial, controller) {
    const limit = api.get_limit(), timer = setTimeout(() => controller.abort(), 30000);
    let p = 0, used = 0, status = 0;
    try {
      const n = api.get_url(id, buffer, Math.min(length, 4096));
      const url = new URL(new TextDecoder().decode(bytes(buffer, n)));
      if (url.protocol !== "https:" || url.origin !== canvas.dataset.getOrigin) return;
      const reply = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer",
        redirect: "error", cache: "no-store", signal: controller.signal });
      if (reply.status !== 200) { status = reply.status; return; }
      if (+reply.headers.get("Content-Length") > limit) { status = 413; return; }
      const reader = reply.body.getReader();
      p = alloc(limit);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) { status = 200; break; }
        if (used + value.length > limit) { status = 413; break; }
        bytes(p + used, value.length).set(value);
        used += value.length;
      }
    } catch { status = controller.signal.aborted ? 408 : 0; }
    finally {
      clearTimeout(timer);
      controller.abort();
      try {
        if (request?.serial === serial) {
          request = undefined;
          api.reply(id, serial, status, p || buffer, status === 200 ? used : 0, Date.now());
        }
      } finally { if (p) api.blood_free(p, limit); }
    }
  }
  function actions() {
    syncRequest();
    sound();
    syncDevices(true);
    if (api.transfer) download();
    const requested = picker && api.open_file?.(id);
    if (requested) { limit = requested; selected = api.file_id?.(id); picker.click(); }
    if (api.navigate && length >= 2048) {
      const n = api.navigate(id, buffer, 2048);
      if (n) {
        const url = new URL(new TextDecoder().decode(bytes(buffer, n)), location.href);
        if (url.protocol === "https:" || url.protocol === "http:") window.open(url.href, "_blank", "noopener");
      }
    }
  }
  let ticket = 0, selected;
  async function upload(file, limit, generation = api.file_id?.(id)) {
    if (!file || generation !== api.file_id?.(id)) return;
    const current = ++ticket, name = encoder.encode(file.name);
    let data = new Uint8Array(), error = file.size > limit ? 1 : 0;
    if (!error) {
      try { data = new Uint8Array(await file.arrayBuffer()); }
      catch { error = 2; }
    }
    if (ticket !== current || generation !== api.file_id?.(id)) return;
    const accepted = send(name, (p, n) => send(data, (q, m) => api.upload(id, p, n, q, m, error)));
    syncRequest();
    const rate = !accepted && !error && data.length && api.decode_rate?.(id);
    if (rate) {
      // Only ask the platform for a codec when the module cannot read the file.
      try {
        const audio = await new OfflineAudioContext(2, 1, rate).decodeAudioData(data.buffer);
        const { numberOfChannels: c, length: frames } = audio;
        if (ticket !== current || !api.channels(id, c, frames)) return;
        const size = c * frames * 4, q = alloc(size);
        try {
          for (let i = 0; i < c; i++) {
            new Float32Array(api.memory.buffer, q + i * frames * 4, frames).set(audio.getChannelData(i));
          }
          send(name, (p, n) => api.decoded(id, p, n, q, frames * c, c));
        } finally { api.blood_free(q, size); }
      } catch { /* The module has already reported the failed upload. */ }
    }
    focus();
  }
  picker?.addEventListener("change", () => {
    const generation = selected;
    selected = undefined;
    upload(picker.files[0], limit, generation);
    picker.value = "";
  });
  if (picker && api.file_limit) {
    addEventListener("dragover", e => e.preventDefault());
    addEventListener("drop", e => { e.preventDefault(); upload(e.dataTransfer.files[0], api.file_limit()); });
  }
  const input = document.querySelector("[data-blood-input]");
  const focus = () => (input && api.text_input?.(id) ? input : canvas).focus({ preventScroll: true });
  function route() {
    if (api.route) send(encoder.encode(location.search + location.hash), (p, n) => api.route(id, p, n));
    syncRequest();
    focus();
  }
  route();
  addEventListener("hashchange", route);
  new ResizeObserver(resize).observe(canvas);
  ["pointermove", "pointerdown", "pointerup", "pointercancel", "pointerleave"].forEach((event, phase) => {
    canvas.addEventListener(event, e => {
      if (!e.isPrimary && !api.contact) return;
      if (event === "pointerdown") { e.preventDefault(); canvas.setPointerCapture(e.pointerId); }
      const rect = canvas.getBoundingClientRect();
      (api.contact ?? api.pointer)(id, phase, (e.clientX - rect.left) * canvas.width / rect.width,
        (e.clientY - rect.top) * canvas.height / rect.height, e.shiftKey, e.pointerId, e.pointerType === "touch");
      if (event === "pointerdown") sound();
      if (event === "pointerup") { focus(); actions(); }
    });
  });
  if (api.wheel) canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    api.wheel(id, (e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height,
      e.deltaX, e.deltaY, e.deltaMode, e.ctrlKey);
  }, { passive: false });
  function key(value, committed = false, shift = false) {
    send(encoder.encode(value), (p, n) => api.key(id, p, n, committed, shift));
    focus();
    actions();
  }
  for (const el of [canvas, input]) el?.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    if (e.key === "Tab") { if (api.tab?.(id, e.shiftKey)) { e.preventDefault(); focus(); } return; }
    if (el === input && (e.key.length === 1 || e.key === "Unidentified")) return;
    e.preventDefault();
    key(e.key, false, e.shiftKey);
  });
  input?.addEventListener("beforeinput", e => {
    if (e.inputType === "deleteContentBackward" && !e.isComposing) {
      e.preventDefault();
      key("Backspace");
    }
  });
  input?.addEventListener("input", e => {
    if (e.isComposing) return;
    key(input.value, true);
    input.value = "";
  });

  for (const button of document.querySelectorAll("button[data-key]")) {
    button.addEventListener("click", () => key(button.dataset.key));
  }
  const links = document.querySelectorAll("[data-mode]");
  let active;
  function paint(time) {
    const clock = stream && device?.state === "running" ? device.currentTime : -1;
    if (devices.size) { syncDevices(); devices.get(4)?.read?.(time / 1000); }
    const changed = api.present
      ? api.present(id, time / 1000, reduced.matches, clock, Date.now())
      : api.frame(id, time / 1000, reduced.matches, buffer, length, clock, Date.now());
    if (device) { sound(); fill(clock); }
    if (changed) {
      if (!api.present) present(buffer, length);
      if (!status.hidden) {
        status.hidden = true;
        document.body.dataset.ready = "";
      }
      download();
      if (live && api.announce) {
        const n = api.announce(id, buffer, Math.min(length, 1024));
        if (n) {
          const label = new TextDecoder().decode(bytes(buffer, n));
          if (live.textContent !== label) live.textContent = label;
        }
      }
      const mode = api.mode?.(id);
      if (mode !== active) {
        active = mode;
        for (const link of links) link.setAttribute("aria-current", String(+link.dataset.mode === mode));
      }
    }
    requestAnimationFrame(paint);
  }
  paint(performance.now());
  if (api.hidden) document.addEventListener("visibilitychange", () => {
    if (document.hidden) { api.hidden(id); syncRequest(); syncDevices(); sound(); }
  });
  addEventListener("pagehide", e => {
    ++ticket;
    api.hidden?.(id);
    syncRequest();
    api.disconnect?.(id);
    for (const key of devices.keys()) release(key);
    if (!e.persisted && device) {
      flush();
      device.close();
      if (pcm) api.blood_free(pcm, framesPerBlock * 8);
    }
    if (!e.persisted) { api.stop(id); api.blood_free(buffer, length); }
  });
}

run().catch(error => { status.textContent = `Unable to open Blood surface. ${error.message}`; });
