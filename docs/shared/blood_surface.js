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
    [canvas.dataset.blood, ...paths].map(read)
  );
  const { instance } = await WebAssembly.instantiate(binary, {});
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
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / Math.max(1, w * h)));
    const x = Math.max(1, Math.round(w * scale)), y = Math.max(1, Math.round(h * scale));
    const same = buffer && x === canvas.width && y === canvas.height;
    if (same && scale === density) return;
    if (id && !api.resize(id, x, y, scale)) throw new Error("Resize failed");
    density = scale;
    if (same) return;
    if (buffer) api.blood_free(buffer, length);
    canvas.width = x;
    canvas.height = y;
    length = x * y * 4;
    buffer = alloc(length);
    image = null;
  }
  const files = api.files?.() ?? 0n;
  for (const file of assets) {
    if (!send(file, (p, n) => api.append(files, p, n))) throw new Error("Asset upload failed");
  }
  resize();
  id = api.start(files, canvas.width, canvas.height, density);
  if (!id) throw new Error("Invalid application data");

  function download() {
    const n = api.size?.(id);
    if (!n) return;
    const p = alloc(n + 256);
    try {
      const size = api.take(id, p, 256, p + 256, n);
      if (!size) throw new Error("File transfer failed");
      const link = document.createElement("a");
      link.download = new TextDecoder().decode(bytes(p, size));
      link.href = URL.createObjectURL(new Blob([bytes(p + 256, n)]));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } finally { api.blood_free(p, n + 256); }
  }

  // Platform services are optional. The module decides when to request a file,
  // the byte limit, how to interpret it and what to announce.
  const picker = document.querySelector("input[data-blood-file]");
  const live = document.querySelector("[data-blood-live]");
  let limit;
  function actions() {
    if (picker && (limit = api.open_file?.(id))) picker.click();
    if (api.navigate && length >= 2048) {
      const n = api.navigate(id, buffer, 2048);
      if (n) {
        const url = new URL(new TextDecoder().decode(bytes(buffer, n)), location.href);
        if (url.protocol === "https:" || url.protocol === "http:") window.open(url.href, "_blank", "noopener");
      }
    }
  }
  picker?.addEventListener("change", async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.value = "";
    let data = new Uint8Array(), error = file.size > limit ? 1 : 0;
    if (!error) {
      try { data = new Uint8Array(await file.arrayBuffer()); }
      catch { error = 2; }
    }
    send(encoder.encode(file.name), (p, n) => send(data, (q, m) => api.upload(id, p, n, q, m, error)));
    focus();
  });
  const input = document.querySelector("[data-blood-input]");
  const focus = () => (input && api.text_input?.(id) ? input : canvas).focus({ preventScroll: true });
  function route() {
    if (api.route) send(encoder.encode(location.search + location.hash), (p, n) => api.route(id, p, n));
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
    if (e.key === "Tab") { if (api.tab?.(id, e.shiftKey)) e.preventDefault(); return; }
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
    if (api.frame(id, time / 1000, reduced.matches, buffer, length)) {
      // A growing WASM memory detaches the previous pixel view.
      if (image?.data.buffer !== api.memory.buffer) {
        image = new ImageData(new Uint8ClampedArray(api.memory.buffer, buffer, length), canvas.width, canvas.height);
      }
      context.putImageData(image, 0, 0);
      if (!status.hidden) {
        status.hidden = true;
        document.body.dataset.ready = "";
      }
      download();
      if (live && api.announce) {
        const n = api.announce(id, buffer, Math.min(length, 1024));
        if (n) live.textContent = new TextDecoder().decode(bytes(buffer, n));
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
  addEventListener("pagehide", e => {
    if (!e.persisted) { api.stop(id); api.blood_free(buffer, length); }
  });
}

run().catch(error => { status.textContent = `Unable to open Blood surface. ${error.message}`; });
