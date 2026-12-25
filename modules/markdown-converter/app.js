// The screen: the original on the left, its Markdown on the right, and below how it goes and what it takes.
(() => {
  "use strict";
  const { h, mount, confirm } = tessera.ui, { t, num, size, time } = words;
  const NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    plus: "M12 5v14M5 12h14", folder: "M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01", left: "m15 18-6-6 6-6", right: "m9 18 6-6-6-6", in: "M12 5v14M5 12h14", out: "M5 12h14",
    fit: "M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4", crop: "M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", x: "M18 6 6 18M6 6l12 12", sliders: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4M14 4v4M8 10v4M14 16v4", play: "M7 5v14l11-7z", pause: "M8 5v14M16 5v14", retry: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5", copy: "M9 9h11v11H9zM5 15H4V4h11v1", down: "M12 4v11M7 11l5 5 5-5M4 20h16", undo: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3", more: "m6 9 6 6 6-6",
  };
  const icon = (name) => { const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v); p.setAttribute("d", ICONS[name]); s.append(p); return s; };
  const tool = (name, label, onclick, o = {}) => h("button", { class: "tool", type: "button", title: label, "aria-label": label, onclick, ...o }, icon(name));
  const fail = (e) => {
    if (e?.code === "cancelled") return;
    const why = e.about ?? Work.trouble(e), key = `e.${why}`;
    void tessera.ui.toast(t.has(key) ? t(key, { x: e?.message ?? "" }) : t("e.other", { x: e?.message ?? "" }), "error");
  };
  const act = (f) => async (...a) => { try { await f(...a); } catch (e) { fail(e); } };
  const base = (name) => name.replace(/\.[^.]+$/, "") || "documento";

  // ---------- what is on the screen ----------
  const MODES = ["clean", "faithful", "context", "summary"];
  const set = { mode: "clean", view: "preview", headers: false, marks: false, chunk: 500, budget: 0, price: 0, page: 1600, outlines: false };
  let cur = null, page = 1, zoom = 0, side = "result", used = 0, missingReader = false, working = "", stopWork = null, skipOcr = new Set();
  const saveSet = () => void tessera.storage.set("settings", { ...set }).catch(() => {});

  // ---------- the result of a document ----------
  let made = new WeakMap(); // doc → { stamp, mode → text }
  const stamp = (d) => [d.pages.size, Object.keys(d.described).length, d.fine, set.headers, set.chunk, d.edited.clean?.length, tessera.language].join();
  function memo(d, key, f) {
    let m = made.get(d); const s = stamp(d);
    if (!m || m.stamp !== s) made.set(d, (m = { stamp: s }));
    return (m[key] ??= f());
  }
  const converted = (d, mode) => memo(d, "md:" + mode, () => Markdown.convert(Work.pagesOf(d), { mode, headers: mode === "faithful" || set.headers, outline: d.look?.outline ?? [], described: d.described, language: tessera.language }));
  const pieces = (d) => memo(d, "chunks", () => Markdown.chunks(d.edited.clean ?? converted(d, "clean").md, set.chunk));
  /** With the marks of the pages, to know where each thing comes from. */
  function marked(d, mode = set.mode) {
    if (d.edited[mode] !== undefined) return d.edited[mode];
    if (mode === "summary") return d.summary ? `> ${t("s.head", { m: d.summary.model })}\n\n${d.summary.md}\n` : "";
    if (!d.pages.size) return "";
    return mode === "context" ? memo(d, "context", () => Markdown.writeChunks(pieces(d))) : converted(d, mode).md;
  }
  /** What the user sees, copies and saves. */
  const result = (d, mode = set.mode) => (mode === "clean" && !set.marks && d.edited.clean === undefined ? memo(d, "clean:out", () => Markdown.unmark(marked(d, mode))) : marked(d, mode));

  // ---------- pieces of the screen that stay ----------
  const el = {
    list: h("div", { class: "docs", role: "listbox", "aria-label": t("queue") }), pageBox: h("div", { class: "sheet" }), stage: h("div", { class: "stage", tabindex: "0", role: "group", "aria-label": t("original") }),
    pageNo: h("input", { type: "text", inputmode: "numeric", class: "pageno", "aria-label": t("page") }), pageOf: h("span"), about: h("div", { class: "about", role: "status" }),
    editor: h("textarea", { class: "editor", spellcheck: "false", "aria-label": t("result") }), view: h("div", { class: "preview", tabindex: "0", role: "document", "aria-label": t("preview") }), note: h("div", { class: "notes" }), bar: h("div", { class: "fill" }), foot: h("footer"), top: h("header"), right: h("section", { class: "right", "aria-label": t("result") }), left: h("section", { class: "left", "aria-label": t("original") }), body: h("div", { class: "body" }), queue: h("aside", { "aria-label": t("queue") }),
  };
  let shown = ""; // what the right side shows now, to not draw it again

  // ---------- documents ----------
  async function reader() {
    if (await Work.ready("document-reader")) return true;
    const ok = await tessera.engines.prepare(["document-reader"]);
    missingReader = !ok;
    return ok;
  }
  async function take(list, then) {
    if (!list.length) return [];
    const { added, refused } = Work.add(list);
    if (refused.length) void tessera.ui.toast(t("e.refused", { x: refused.slice(0, 4).map((d) => d.name).join(", ") + (refused.length > 4 ? "…" : "") }), "error");
    for (const d of added) d.then = then;
    if (added.length) show(added[0]);
    draw();
    if (added.length) { if (await reader()) void Work.run(); draw(); }
    return added;
  }
  const pick = act(async (folder) => take(await tessera.documents.pick(folder ? { types: Work.TYPES, folder: true } : { types: Work.TYPES, many: true })));
  const paste = act(async (e) => {
    if (e.target.closest?.("input, textarea")) return;
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => /^(image\/|application\/pdf)/.test(f.type));
    if (!files.length) { if (e.clipboardData?.types.length) void tessera.ui.toast(t("e.paste"), "info"); return; }
    e.preventDefault();
    const out = [];
    for (const [i, f] of files.entries()) { const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/bmp": "bmp", "image/tiff": "tif", "application/pdf": "pdf" }[f.type]; if (ext) out.push(await tessera.documents.create(f.name && !/^image\.\w+$/.test(f.name) ? f.name : `${tessera.language === "es" ? "captura" : "screenshot"}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}${i ? `-${i}` : ""}.${ext}`, f)); }
    await take(out);
  });
  function show(d) { cur = d; page = 1; zoom = 0; shown = ""; choosing = false; area = null; el.stage.classList.remove("choosing"); el.pageBox.replaceChildren(); draw(); }

  const state = (d) => {
    const b = d.look?.list.length ?? 0, a = Math.min(b, Math.floor(d.pages.size + 0));
    if (d.state === "done") return (b === 1 ? t("done1") : t("done", { b })) + (d.cached ? `, ${t("cached")}` : "");
    if (d.state === "ocr" && skipOcr.has(d.key)) return t("partial", { a, b });
    return t(d.state, { a, b });
  };
  function drawQueue() {
    const n = Work.docs.length;
    el.body.classList.toggle("many", n > 1);
    el.queue.replaceChildren(h("div", { class: "queue-head" }, h("h2", null, t("queue")), n ? tool("x", t("clear"), act(async () => { if (n < 3 || (await confirm(`${t("clear")}?`, { yes: t("clear"), no: t("cancel") }))) { for (const d of [...Work.docs]) Work.remove(d); cur = null; draw(); } })) : null), el.list);
    const old = new Map([...el.list.children].map((x) => [x.dataset.key, x]));
    el.list.replaceChildren(...Work.docs.map((d) => {
      const x = old.get(String(d.key)) ?? h("div", { class: "doc", "data-key": String(d.key) }, h("button", { type: "button", class: "name", role: "option", onclick: () => { show(d); el.body.classList.remove("open-queue"); } }, h("span"), h("small")), h("span", { class: "do" }), h("i"));
      const [name, does, bar] = x.children;
      name.setAttribute("aria-selected", String(d === cur)); name.children[0].textContent = d.name; name.children[0].title = d.name; name.children[1].textContent = state(d); name.children[1].className = ["failed", "password"].includes(d.state) ? "error" : "";
      const key = d.state;
      if (does.dataset.is !== key) {
        does.dataset.is = key;
        const again = ["paused", "failed", "ocr"].includes(d.state);
        does.replaceChildren(...[["looking", "reading", "waiting"].includes(d.state) ? tool("pause", `${t("pause")}: ${d.name}`, () => Work.pause([d])) : again ? tool(d.state === "paused" ? "play" : "retry", `${t(d.state === "paused" ? "resume" : "retry")}: ${d.name}`, act(async () => { if (d.state === "ocr") return needOcr(d); if (await reader()) void Work.resume([d]); })) : null, tool("x", t("removeDoc", { x: d.name }), () => { Work.remove(d); if (cur === d) { cur = null; if (Work.docs[0]) return show(Work.docs[0]); } draw(); })].filter(Boolean));
      }
      bar.style.width = d.look && d.state !== "done" ? `${((d.live || d.pages.size) / d.look.list.length) * 100}%` : "0";
      return x;
    }));
  }

  // ---------- the original ----------
  let drawing = 0, area = null; // the area being chosen, 0 to 1
  const total = () => cur?.look?.list.length ?? 0;
  function go(n, from) {
    n = Math.max(1, Math.min(total() || 1, n));
    if (n === page) return;
    page = n; area = null;
    void drawPage(); drawAbout();
    if (from !== "scroll" && set.view === "preview" && set.mode !== "summary") jump(n);
  }
  const pageWidth = () => { const w = el.stage.clientWidth - 32; return Math.max(120, zoom ? w * zoom : w); };
  async function drawPage() {
    const d = cur, n = page, turn = ++drawing;
    el.pageNo.value = String(n); el.pageOf.textContent = t("of", { n: total() || 1 }); el.pageNo.disabled = total() < 2;
    el.pageBox.hidden = !d?.look;
    if (!d?.look) return void el.pageBox.replaceChildren();
    const [w, hh] = d.look.list[n - 1], wide = pageWidth();
    // A small picture isn't made larger than twice itself.
    const width = Math.round(d.look.kind === "image" && !zoom ? Math.min(wide, w * 2) : wide);
    el.pageBox.style.width = `${width}px`; el.pageBox.style.aspectRatio = `${w} / ${hh}`;
    if (el.pageBox.dataset.at !== `${d.key}:${n}`) { el.pageBox.dataset.at = `${d.key}:${n}`; el.pageBox.replaceChildren(h("div", { class: "blank" })); el.stage.scrollTop = 0; }
    drawBoxes();
    try {
      const url = await Work.picture(d, n, Math.round(width * Math.min(2, devicePixelRatio || 1)));
      if (turn !== drawing) return;
      const img = h("img", { alt: `${t("page")} ${n}. ${d.name}`, src: url, draggable: "false" });
      await img.decode().catch(() => {});
      if (turn !== drawing) return;
      (el.pageBox.querySelector("img, .blank") ?? el.pageBox.appendChild(h("div"))).replaceWith(img);
    } catch (e) { if (turn === drawing && e.code !== "cancelled" && !d.gone) el.pageBox.querySelector(".blank")?.replaceChildren(h("p", null, t("e.other", { x: "" }))); }
  }
  function drawBoxes() {
    for (const x of el.pageBox.querySelectorAll(".box, .area")) x.remove();
    const p = cur?.pages.get(page);
    if (p && !area) for (const b of p.blocks) {
      if (!b.box) continue;
      const [x0, y0, x1, y1] = b.box, doubt = b.conf !== undefined && (b.conf < 0.85 || b.low?.length);
      el.pageBox.append(h("div", { class: `box${doubt ? " doubt" : ""}${set.outlines ? " on" : ""}`, title: [b.conf !== undefined ? t("conf", { n: num(b.conf * 100) }) : "", b.low?.length ? t("doubt", { x: b.low.join(", ") }) : ""].filter(Boolean).join(". ") || undefined,
        style: { left: `${(x0 / p.w) * 100}%`, top: `${(y0 / p.h) * 100}%`, width: `${((x1 - x0) / p.w) * 100}%`, height: `${((y1 - y0) / p.h) * 100}%` }, onclick: () => find(b) }));
    }
    if (area) { const [x0, y0, x1, y1] = area; el.pageBox.append(h("div", { class: "area", style: { left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` } })); }
  }
  /** Shows on the right the text of a block of the left. */
  function find(b) {
    const text = (b.runs ? Markdown.plain(b.runs) : b.rows ? Markdown.plain(b.rows.flat().find((c) => c.length) ?? []) : (b.text ?? b.labels?.[0] ?? "")).trim();
    const words = text.match(/[\p{L}\p{N}]+/gu)?.slice(0, 7);
    if (!words) return;
    if (side !== "result") { side = "result"; el.body.dataset.side = side; }
    const re = new RegExp(words.join("[^\\p{L}\\p{N}]+"), "u");
    if (set.view === "edit") {
      const m = re.exec(el.editor.value);
      if (m) { el.editor.focus(); el.editor.setSelectionRange(m.index, m.index + m[0].length); el.editor.scrollTop = (el.editor.value.slice(0, m.index).split("\n").length / el.editor.value.split("\n").length) * el.editor.scrollHeight - el.editor.clientHeight / 3; }
      return;
    }
    const from = el.view.querySelector(`[data-page="${page}"]`);
    for (let x = from ?? el.view.firstElementChild; x; x = x.nextElementSibling) if (re.test(x.textContent)) { quiet = Date.now() + 600; x.scrollIntoView({ block: "center" }); x.classList.remove("flash"); void x.offsetWidth; x.classList.add("flash"); return; }
  }

  // ---------- an area of the page ----------
  let choosing = false;
  function choose(on) { choosing = on; area = on ? [0.2, 0.2, 0.8, 0.4] : null; el.stage.classList.toggle("choosing", on); draw(); if (on) el.stage.focus(); }
  const readArea = act(async () => {
    const d = cur, n = page, a = area;
    if (!d || !a || a[2] - a[0] < 0.01 || a[3] - a[1] < 0.01) return;
    if (!(await Work.ready("document-ocr")) && !(await tessera.engines.prepare(["document-ocr"]))) return;
    const stop = new AbortController();
    const body = h("div", { class: "stack" }, h("p", { class: "muted", role: "status" }, t("reading", { a: n, b: total() })));
    const box = dialog(t("region.title"), body, () => stop.abort());
    try {
      const pages = await Work.region(d, n, a, stop.signal), md = Markdown.unmark(Markdown.convert(pages, { mode: "faithful", language: tessera.language }).md).trim(), p = pages[0];
      if (!p?.blocks.length) return void body.replaceChildren(h("p", null, t("region.none")));
      const text = h("textarea", { rows: 9, class: "code", "aria-label": t("region.title"), value: md });
      body.replaceChildren(text, p.conf !== undefined ? h("small", null, t("conf", { n: num(p.conf * 100) })) : "", h("div", { class: "row end" }, h("button", { type: "button", onclick: () => copy(text.value) }, t("copy")), h("button", { type: "button", class: "primary", onclick: () => { insert(text.value); box.close(); choose(false); } }, t("region.add"))));
      text.focus();
    } catch (e) { box.close(); throw e; }
  });
  function insert(text) {
    if (set.mode === "summary") set.mode = "clean";
    set.view = "edit"; draw();
    const at = document.activeElement === el.editor || el.editor.selectionEnd ? el.editor.selectionEnd : el.editor.value.length;
    el.editor.focus(); el.editor.setRangeText(`\n${text}\n`, at, at, "end"); wrote();
  }
  function dragging(e) {
    if (!choosing || e.button) return;
    const r = el.pageBox.getBoundingClientRect(), at = (e) => [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))], a = at(e);
    e.preventDefault(); el.stage.setPointerCapture(e.pointerId);
    const move = (e) => { const b = at(e); area = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; drawBoxes(); };
    const up = () => { el.stage.removeEventListener("pointermove", move); if (area && area[2] - area[0] > 0.01 && area[3] - area[1] > 0.01) void readArea(); };
    el.stage.addEventListener("pointermove", move); el.stage.addEventListener("pointerup", up, { once: true });
  }
  function stageKey(e) {
    if (choosing && area) {
      const k = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
      if (k) { e.preventDefault(); const [x0, y0, x1, y1] = area, c = (v) => Math.max(0, Math.min(1, v)); area = e.shiftKey ? [x0, y0, Math.max(x0 + 0.02, c(x1 + k[0])), Math.max(y0 + 0.02, c(y1 + k[1]))] : x0 + k[0] < 0 || x1 + k[0] > 1 || y0 + k[1] < 0 || y1 + k[1] > 1 ? area : [x0 + k[0], y0 + k[1], x1 + k[0], y1 + k[1]]; return drawBoxes(); }
      if (e.key === "Enter") { e.preventDefault(); return void readArea(); }
      if (e.key === "Escape") { e.preventDefault(); return choose(false); }
    }
    if (e.target !== el.stage) return;
    if (e.key === "PageDown" || (e.key === "ArrowRight" && !e.altKey)) { e.preventDefault(); go(page + 1); } else if (e.key === "PageUp" || (e.key === "ArrowLeft" && !e.altKey)) { e.preventDefault(); go(page - 1); } else if (e.key === "Home") go(1); else if (e.key === "End") go(total());
    else if (e.key === "+") scale(1.25); else if (e.key === "-") scale(0.8);
  }
  function scale(k) { zoom = k ? Math.max(0.3, Math.min(5, (zoom || 1) * k)) : 0; void drawPage(); }

  // ---------- the Markdown ----------
  let quiet = 0;
  function jump(n) { const x = el.view.querySelector(`[data-page="${n}"]`); if (x) { quiet = Date.now() + 400; el.view.scrollTop = x.offsetTop - 12; } }
  let soon = 0;
  el.view.addEventListener("scroll", () => {
    if (Date.now() < quiet || set.mode === "summary") return;
    clearTimeout(soon);
    soon = setTimeout(() => { const top = el.view.scrollTop + 40; let n = 0; for (const x of el.view.querySelectorAll("[data-page]")) { if (x.offsetTop > top) break; n = +x.dataset.page; } if (n && n !== page) go(n, "scroll"); }, 160);
  });
  let typing = 0;
  function wrote() {
    if (!cur) return;
    cur.edited[set.mode] = shown = el.editor.value;
    clearTimeout(typing); typing = setTimeout(() => { drawNotes(); drawFoot(); }, 250);
  }
  el.editor.addEventListener("input", wrote);

  function drawResult() {
    const d = cur, edit = set.view === "edit";
    el.editor.hidden = !edit; el.view.hidden = edit;
    if (!d) return;
    const text = edit ? result(d) : d.edited[set.mode] ?? marked(d), now = `${d.key}|${set.mode}|${set.view}|${text || state(d) + d.pages.size}`;
    if (now === shown) return;
    if (edit) {
      if (el.editor.value !== text) { el.editor.value = text; el.editor.setSelectionRange(0, 0); el.editor.scrollTop = 0; }
      el.editor.readOnly = !text && d.state !== "done";
    } else {
      const at = shown.startsWith(`${d.key}|${set.mode}|`) ? el.view.scrollTop : 0;
      if (text.trim()) View.render(el.view, text, { pageName: (n) => `${t("page")} ${n}` });
      else el.view.replaceChildren(set.mode === "summary" ? summaryStart(d) : h("p", { class: "muted" }, ["ocr", "failed", "password"].includes(d.state) ? "" : ["done", "paused"].includes(d.state) ? t("noText") : `${state(d)}…`));
      quiet = Date.now() + 300; el.view.scrollTop = at;
    }
    shown = now;
  }
  const cost = (n) => (set.price ? num2(n * set.price / 1e6) : "");
  const num2 = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v < 0.01 ? 5 : v < 1 ? 3 : 2 }).format(v);
  function summaryStart(d) {
    if (working) return h("div", { class: "start" }, h("p", { role: "status" }, working), h("button", { type: "button", onclick: () => stopWork?.abort() }, t("cancel")));
    if (!d.pages.size) return h("p", { class: "muted" }, t("s.first"));
    const n = Markdown.tokens(d.edited.clean ?? converted(d, "clean").md);
    return h("div", { class: "start" }, h("p", null, t("s.about", { n: num(n), c: set.price ? ` (${cost(n)})` : "" })), h("button", { type: "button", class: "primary", onclick: () => summary(d) }, t("s.go")));
  }
  /** The same error means one thing or another depending on who gave it. */
  const from = async (about, f) => { try { return await f(); } catch (e) { if (e?.code === "unavailable") e.about = about; throw e; } };
  /** Something an AI does, that can be stopped and says how it goes. */
  const withAi = (f) => act(async (d) => {
    if (stopWork) return;
    stopWork = new AbortController(); working = "…"; shown = ""; draw();
    try { await from("ai", () => f(d, stopWork.signal)); } finally { stopWork = null; working = ""; shown = ""; draw(); }
  });
  const summary = withAi(async (d, signal) => {
    const md = d.edited.clean ?? converted(d, "clean").md;
    d.summary = await Work.summarize(md, (a, b) => { working = t("s.part", { a: a + 1, b }); shown = ""; draw(); }, signal);
    used += Markdown.tokens(md) + Markdown.tokens(d.summary.md);
    delete d.edited.summary;
  });
  const describeAll = withAi(async (d, signal) => { await Work.describe(d, (a, b) => { working = t("d.part", { a: a + 1, b }); used += 1700; draw(); }, signal); delete d.edited[set.mode]; });

  function drawNotes() {
    const d = cur, out = [];
    if (d) {
      const n = d.look ? Work.scans(d).filter((n) => !d.pages.has(n)).length : 0, all = total();
      if (d.state === "ocr" && !skipOcr.has(d.key)) out.push(note(all === 1 ? t("ocr.need1") : t("ocr.need", { n, total: all }), [h("button", { type: "button", class: "primary", onclick: act(() => needOcr(d)) }, t("ocr.go")), n < all ? h("button", { type: "button", class: "plain", onclick: () => { skipOcr.add(d.key); draw(); } }, t("ocr.skip")) : null]));
      else if (all && d.pages.size && Work.missing(d).length && d.state !== "reading") out.push(note(t("partial", { a: d.pages.size, b: all }), d.state === "paused" ? [h("button", { type: "button", onclick: () => void Work.resume([d]) }, t("resume"))] : []));
      if (d.state === "failed") out.push(note(t.has(`e.${d.error}`) ? t(`e.${d.error}`, { x: d.detail }) : t("e.other", { x: d.detail }), [h("button", { type: "button", onclick: act(async () => { if (await reader()) void Work.resume([d]); }) }, t("retry"))], "bad"));
      if (d.state === "password") out.push(passwordNote(d));
      if (working && set.mode !== "summary") out.push(note(working, [h("button", { type: "button", onclick: () => stopWork?.abort() }, t("cancel"))]));
      const over = set.budget && d.pages.size ? Markdown.tokens(result(d)) - set.budget : 0;
      if (over > 0) out.push(note(t("over", { n: num(over) }), [set.mode === "clean" ? h("button", { type: "button", onclick: () => { const r = Markdown.fit(marked(d), set.budget); d.edited.clean = set.marks ? r.md : Markdown.unmark(r.md); shown = ""; draw(); void tessera.ui.toast(t("fitDone", { a: r.kept, b: r.of }), "info"); } }, t("keepFit")) : null]));
      if (d.edited[set.mode] !== undefined) out.push(h("div", { class: "note soft" }, h("span", null, t("edited")), h("button", { type: "button", class: "plain", onclick: act(async () => { if (await confirm(t("undo.sure"), { yes: t("undoEdit"), no: t("cancel") })) { delete d.edited[set.mode]; shown = ""; draw(); } }) }, t("undoEdit"))));
    }
    // The field of a password keeps what is being written.
    if (el.note.contains(document.activeElement) && document.activeElement.type === "password") return;
    el.note.replaceChildren(...out);
  }
  const note = (text, does = [], kind = "") => h("div", { class: `note ${kind}`, role: "status" }, h("span", null, text), h("span", { class: "row" }, does));
  function passwordNote(d) {
    const field = h("input", { type: "password", autocomplete: "off", "aria-label": t("password.ask", { x: d.name }) });
    const send = () => { if (!field.value) return; d.tried = true; d.password = field.value; field.blur(); void Work.resume([d]); };
    field.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    return h("div", { class: "note" }, h("span", null, h("strong", null, d.tried ? t("password.wrong") : t("password.ask", { x: d.name })), " ", t("password.text")), h("span", { class: "row" }, field, h("button", { type: "button", class: "primary", onclick: send }, t("password.open"))));
  }
  async function needOcr(d) { if (await tessera.engines.prepare(["document-ocr"])) { skipOcr.clear(); await Work.resume(Work.docs.filter((x) => x.state === "ocr" || x === d)); } }

  function drawAbout() {
    const p = cur?.pages.get(page), low = p ? [...new Set(p.blocks.flatMap((b) => b.low ?? []))] : [];
    el.about.replaceChildren(...[p?.conf !== undefined ? h("span", { class: p.conf < 0.85 ? "error" : "" }, t("conf", { n: num(p.conf * 100) })) : null, p?.unreadable ? h("span", { class: "error" }, t("lost")) : null, low.length ? h("span", null, t("doubt", { x: low.slice(0, 12).join(", ") })) : null, choosing ? h("span", null, t("region.how")) : null].filter(Boolean));
    el.about.hidden = !el.about.children.length;
  }

  // ---------- below: how it goes and what it takes ----------
  const original = (d) => {
    if (!d.look) return null;
    const pics = d.look.list.reduce((n, [w, hh]) => n + Markdown.imageTokens(d.look.kind === "pdf" ? w * 2 : w, d.look.kind === "pdf" ? hh * 2 : hh, set.page), 0);
    const text = Work.pagesOf(d).filter((p) => p.from === "text").reduce((n, p) => n + p.blocks.reduce((m, b) => m + Markdown.tokens(b.runs ? Markdown.plain(b.runs) : b.rows ? b.rows.flat().map(Markdown.plain).join(" ") : (b.text ?? "")), 0), 0);
    return { pics, pdf: d.look.kind === "pdf" ? pics + text : 0 };
  };
  const compare = (md, other) => { const p = Math.round((1 - md / other) * 100); return p >= 5 ? t("c.less", { n: p }) : p <= -5 ? t("c.more") : t("c.same"); };
  function drawFoot() {
    const d = cur, all = Work.docs.reduce((n, x) => n + (x.look?.list.length ?? 1), 0), done = Work.docs.reduce((n, x) => n + (x.state === "done" ? x.look.list.length : x.live || x.pages.size), 0), some = Work.docs.some((x) => ["looking", "reading", "waiting"].includes(x.state));
    el.bar.style.width = some && all ? `${Math.max(2, (done / all) * 100)}%` : "0";
    if (!d) return void el.foot.replaceChildren();
    const text = d.pages.size ? result(d) : "", n = Markdown.tokens(text), o = set.mode !== "summary" && text && !Work.missing(d).length ? original(d) : null;
    const item = (name, value) => h("span", { class: "fact" }, h("small", null, name), h("span", null, value));
    el.foot.replaceChildren(...[
      h("span", { class: "fact state", role: "status" }, h("small", null, Work.docs.length > 1 ? `${Work.docs.filter((x) => x.state === "done").length}/${Work.docs.length} ${t("queue").toLowerCase()}` : t("pages")), h("span", null, `${num(Math.floor(done))} / ${num(all)}`)),
      item(t("time"), time(d.took)), text ? item(t("size"), size(new Blob([text]).size)) : null,
      text ? h("button", { type: "button", class: "fact as", onclick: costs, "aria-haspopup": "dialog" }, h("small", null, t("tokens")), h("span", null, t("about", { n: num(n) }), cost(n) ? `, ${cost(n)}` : "", o ? h("em", null, compare(n, o.pdf || o.pics)) : null)) : null,
      h("span", { class: "grow" }), some ? h("button", { type: "button", onclick: () => Work.pause() }, icon("pause"), t("pause")) : Work.docs.some((x) => x.state === "paused") ? h("button", { type: "button", onclick: () => void Work.resume(Work.docs.filter((x) => x.state === "paused")) }, icon("play"), t("resume")) : null,
    ].filter(Boolean));
  }

  // ---------- dialogs ----------
  function dialog(title, body, onclose) {
    const box = h("dialog", { "aria-label": title, onclose: () => { box.remove(); onclose?.(); draw(); } }, h("div", { class: "head" }, h("h2", null, title), tool("x", t("close"), () => box.close())), body);
    document.body.append(box); box.showModal();
    return box;
  }
  const number = (label, key, o = {}, help) => h("label", null, label, h("input", { type: "number", min: o.min ?? 0, max: o.max, step: o.step ?? "any", placeholder: o.placeholder, value: set[key] ? String(set[key]) : "", oninput: (e) => { const v = +e.target.value; set[key] = Number.isFinite(v) && v >= (o.min ?? 0) ? Math.min(v, o.max ?? Infinity) : (o.or ?? 0); if (!e.target.value) set[key] = o.or ?? 0; o.then?.(); saveSet(); } }), help ? h("small", null, help) : null);
  const check = (label, get, put, help) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: get(), onchange: (e) => put(e.target.checked) }), h("span", null, label, help ? h("small", null, help) : null));
  function costs() {
    const table = h("table"), end = h("p", { class: "verdict" });
    const fill = () => {
      const n = Markdown.tokens(result(cur)), o = original(cur), row = (name, v) => h("tr", null, h("td", null, name), h("td", { class: "n" }, t("about", { n: num(v) })), set.price ? h("td", { class: "n" }, cost(v)) : null);
      table.replaceChildren(...[row(t("c.md"), n), row(t("c.images"), o.pics), o.pdf ? row(t("c.pdf"), o.pdf) : null, row(t("c.diff"), Math.abs((o.pdf || o.pics) - n))].filter(Boolean));
      end.textContent = compare(n, o.pdf || o.pics);
    };
    fill();
    dialog(t("c.title"), h("div", { class: "stack" }, end, table, h("div", { class: "columns" }, number(t("c.price"), "price", { max: 10000, then: fill }, t("c.priceHelp")), number(t("c.page"), "page", { min: 100, max: 20000, or: 1600, step: 100, then: fill }, t("c.pageHelp"))), h("p", null, t(used ? "c.ocr" : "c.ocr0", { n: num(used), c: set.price ? ` (${cost(used)})` : "" })), h("small", null, t("c.note"))));
  }
  const options = act(async () => {
    const d = cur, kept = await Work.cache.list(), pics = d ? Work.pagesOf(d).reduce((n, p) => n + p.blocks.filter((b, i) => b.k === "image" && !d.described[`${p.n}:${i}`]).length, 0) : 0;
    const removed = d?.pages.size && !set.headers ? converted(d, "clean").removed : [];
    const again = () => { shown = ""; saveSet(); draw(); };
    const cache = h("div", { class: "row" }, h("small", { class: "grow" }, t(`o.cacheAbout${kept.length < 2 ? kept.length : ""}`, { n: kept.length, x: size(kept.reduce((n, x) => n + x.bytes, 0)) })), h("button", { type: "button", disabled: !kept.length, onclick: act(async () => { await Work.cache.clear(); cache.replaceChildren(h("small", { role: "status" }, t("o.cacheDone"))); }) }, t("o.cache")));
    const box = dialog(t("options"), h("div", { class: "stack" },
      check(t("o.headers"), () => !set.headers, (v) => { set.headers = !v; again(); }, removed.length ? t("o.removed", { x: removed.slice(0, 4).join("; ") }) : ""),
      check(t("o.marks"), () => set.marks, (v) => { set.marks = v; again(); }),
      h("div", { class: "columns" }, number(t("o.chunk"), "chunk", { min: 100, max: 8000, or: 500, step: 50, then: () => { shown = ""; } }), number(t("o.budget"), "budget", { max: 2_000_000, step: 100, placeholder: t("o.none") })),
      d ? check(t("o.fine"), () => d.fine, act(async (v) => { if (v && !(await Work.ready("document-ocr")) && !(box.close(), await tessera.engines.prepare(["document-ocr"]))) return draw(); shown = ""; Work.again(d, v); }), t("o.fineAbout")) : null,
      pics ? h("div", { class: "row" }, h("span", { class: "grow" }, h("button", { type: "button", onclick: () => { box.close(); void describeAll(d); } }, t(pics === 1 ? "o.describe1" : "o.describe", { n: pics }))), h("small", null, t("o.describeAbout"))) : null,
      h("hr"), cache));
  });

  // ---------- what comes out ----------
  const copy = act(async (text) => {
    // The sandbox has no clipboard permission in every system: the old way works with a click.
    const x = h("textarea", { value: text, style: { position: "fixed", opacity: "0" } }); (document.querySelector("dialog[open]") ?? document.body).append(x); x.select();
    const ok = document.execCommand("copy"); x.remove();
    if (!ok) await navigator.clipboard.writeText(text);
    void tessera.ui.toast(t("copied"), "success");
  });
  /** A .zip with the files as they are, without compressing. */
  function zip(files) {
    const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = (b) => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
    const enc = new TextEncoder(), out = [], index = []; let at = 0;
    const head = (sig, list) => { const v = new DataView(new ArrayBuffer(4 + list.reduce((n, x) => n + x[0], 0))); v.setUint32(0, sig, true); let i = 4; for (const [n, x] of list) { if (n === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += n; } return new Uint8Array(v.buffer); };
    for (const [name, text] of files) {
      const n = enc.encode(name), b = enc.encode(text), same = [[2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
      index.push(head(0x02014b50, [[2, 20], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
      const local = head(0x04034b50, [[2, 20], ...same]); out.push(local, n, b); at += local.length + n.length + b.length;
    }
    const long = index.reduce((n, x) => n + x.length, 0);
    return new Blob([...out, ...index, head(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, long], [4, at], [2, 0]])]);
  }
  /** Names that don't step on each other. */
  function unique(names) { const seen = new Set(); return names.map((n) => { const clean = n.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "documento"; let x = clean; for (let i = 2; seen.has(x.toLowerCase()); i++) x = `${clean} ${i}`; seen.add(x.toLowerCase()); return x; }); }
  const save = act(async (name, content) => {
    const d = await tessera.documents.create(name, content);
    try { if (await tessera.documents.save(d.id, name)) void tessera.ui.toast(t("x.done", { x: name }), "success"); } finally { void tessera.documents.release(d.id).catch(() => {}); }
  });
  const ending = { clean: "", faithful: "", get context() { return tessera.language === "es" ? " (fragmentos)" : " (pieces)"; }, get summary() { return tessera.language === "es" ? " (resumen)" : " (summary)"; } };
  function exports() {
    const d = cur, name = base(d.name) + ending[set.mode], md = result(d), out = [
      [t("x.md"), () => save(`${name}.md`, md)], [t("x.txt"), () => save(`${name}.txt`, Markdown.text(md))],
      [t("x.json"), () => save(`${name}.json`, JSON.stringify(set.mode === "context" ? { format: "tessera-chunks", version: 1, source: d.name, tokensAreEstimates: true, chunks: pieces(d).map((c) => ({ id: c.id, titles: c.path, pages: c.from ? [c.from, c.to] : null, tokens: c.tokens, text: c.text })) } : Markdown.data(Work.pagesOf(d), { name: d.name, sha256: d.look.sha256, title: d.look.title, author: d.look.author, outline: d.look.outline, described: d.described }), null, 2))],
    ];
    if (set.mode === "clean" || set.mode === "faithful") {
      const s = Markdown.sections(md);
      if (s.length > 1) out.push([`${t("x.sections")} (${s.length})`, () => { const names = unique(s.map((x, i) => `${String(i + 1).padStart(2, "0")} ${x.title}`)); return save(`${name}.zip`, zip(s.map((x, i) => [`${names[i]}.md`, x.md]))); }]);
      const most = set.budget || 4000;
      if (Markdown.tokens(md) > most) out.push([t("x.parts", { n: num(most) }), () => save(`${name}.zip`, zip(Markdown.parts(md, most).map((x, i) => [`${name} ${String(i + 1).padStart(2, "0")}.md`, x])))]);
    }
    const ready = Work.docs.filter((x) => x.pages.size);
    if (ready.length > 1 && set.mode !== "summary") {
      const names = unique(ready.map((x) => base(x.name)));
      out.push("-", [t("x.all"), () => save(`${tessera.language === "es" ? "documentos" : "documents"}.md`, ready.map((x) => `# ${x.name}\n\n${result(x).replace(/^(#{1,5}) /gm, "#$1 ")}`).join("\n\n"))], [t("x.zip"), () => save(`${tessera.language === "es" ? "documentos" : "documents"}.zip`, zip(ready.map((x, i) => [`${names[i]}.md`, result(x)])))]);
    }
    return out;
  }
  function menu(at, items) {
    const box = h("div", { class: "menu", role: "menu", popover: "auto", tabindex: "-1" }, items.map((x) => (x === "-" ? h("hr") : h("button", { type: "button", role: "menuitem", class: "plain", onclick: () => { box.hidePopover(); void x[1](); } }, x[0]))));
    document.body.append(box); box.showPopover();
    const r = at.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - b.width - 8))}px`; box.style.top = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - b.height - 8))}px`;
    const all = [...box.querySelectorAll("button")];
    box.addEventListener("keydown", (e) => { const i = all.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key]; if (to !== undefined) { e.preventDefault(); all.at(to % all.length).focus(); } });
    box.addEventListener("toggle", (e) => { if (e.newState === "closed") { box.remove(); at.focus(); } });
    all[0]?.focus();
  }
  const toFolio = act(async (d = cur) => {
    const have = new Set((await from("folio", () => tessera.folio.list())).map((n) => n.path.toLowerCase())), name = unique([base(d.name) + ending[set.mode]])[0];
    let path = `${name}.md`; for (let i = 2; have.has(path.toLowerCase()); i++) path = `${name} ${i}.md`;
    await tessera.folio.write(path, result(d));
    void tessera.ui.toast(t("folio.done", { x: path }), "success");
  });
  const toMuse = act(async (d = cur) => {
    const mode = set.mode === "context" ? "clean" : set.mode, text = result(d, mode);
    await tessera.context.offer({ title: d.name, text, kind: "document" });
    void tessera.ui.toast(t("muse.done", { x: d.name }), "success");
  });

  // ---------- the whole screen ----------
  let tongue = tessera.language;
  function listen() {
    el.pageNo.addEventListener("change", () => { go(parseInt(el.pageNo.value) || page); el.pageNo.value = String(page); });
    el.stage.append(el.pageBox); el.stage.addEventListener("pointerdown", dragging); el.stage.addEventListener("keydown", stageKey);
    el.stage.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); scale(e.deltaY < 0 ? 1.15 : 0.87); } }, { passive: false });
  }
  /** All that has words. It is done again when the language changes. */
  function frame() {
    for (const [x, key] of [[el.list, "queue"], [el.queue, "queue"], [el.stage, "original"], [el.left, "original"], [el.pageNo, "page"], [el.editor, "result"], [el.right, "result"], [el.view, "preview"]]) x.setAttribute("aria-label", t(key));
    el.crop = tool("crop", t("region"), () => choose(!choosing)); el.eye = tool("eye", t("marks"), () => { set.outlines = !set.outlines; saveSet(); draw(); });
    el.left.replaceChildren(h("div", { class: "bar" }, h("div", { class: "row pages" }, tool("left", t("prev"), () => go(page - 1)), el.pageNo, el.pageOf, tool("right", t("next"), () => go(page + 1))), h("span", { class: "grow" }), tool("out", t("zoomOut"), () => scale(0.8)), tool("fit", t("fit"), () => scale(0)), tool("in", t("zoomIn"), () => scale(1.25)), el.crop, el.eye), el.stage, el.about);
    el.tabs = h("div", { class: "seg", role: "group", "aria-label": t("result") }, ["preview", "edit"].map((v) => h("button", { type: "button", "data-view": v, onclick: () => { set.view = v; saveSet(); shown = ""; draw(); if (v === "edit") el.editor.focus(); } }, t(v))));
    el.mode = h("select", { "aria-label": t("mode"), onchange: (e) => { set.mode = e.target.value; saveSet(); shown = ""; draw(); } }, MODES.map((m) => h("option", { value: m }, t(`mode.${m}`))));
    el.out = h("div", { class: "row out" }, h("button", { type: "button", onclick: () => void copy(result(cur)) }, icon("copy"), h("span", null, t("copy"))), h("button", { type: "button", onclick: () => void toFolio() }, t("folio")), h("button", { type: "button", onclick: () => void toMuse() }, t("muse")), h("button", { type: "button", class: "primary", "aria-haspopup": "menu", onclick: (e) => menu(e.currentTarget, exports()) }, t("save"), icon("more")));
    el.right.replaceChildren(h("div", { class: "bar" }, el.mode, el.tabs, h("span", { class: "grow" }), tool("sliders", t("options"), () => void options(), { "aria-haspopup": "dialog" })), el.note, el.editor, el.view, el.out);
    el.sides = h("div", { class: "seg sides", role: "group" }, ["original", "result"].map((v) => h("button", { type: "button", "data-side": v, onclick: () => { side = v; draw(); if (v === "original") void drawPage(); } }, t(v))));
    el.queueButton = h("button", { type: "button", class: "queue-button", onclick: () => el.body.classList.toggle("open-queue") }, icon("list"), h("span"));
    el.top.replaceChildren(el.queueButton, h("strong", { class: "grow doc-name" }), el.sides, h("button", { type: "button", onclick: () => void pick(false) }, icon("plus"), h("span", null, t("open"))), h("button", { type: "button", class: "wide", onclick: () => void pick(true) }, icon("folder"), h("span", null, t("folder"))));
    el.body.replaceChildren(el.queue, el.left, el.right);
  }
  let layout = "";
  function empty() {
    return h("div", { class: "empty" }, h("h1", null, t("empty.title")), h("p", null, t("empty.text")), h("div", { class: "row" }, h("button", { type: "button", class: "primary", onclick: () => void pick(false) }, t("open")), h("button", { type: "button", onclick: () => void pick(true) }, t("folder"))));
  }
  function engineMissing() {
    return h("div", { class: "empty" }, h("h1", null, t("engine.title")), h("p", null, t("engine.text")), h("div", { class: "row" }, h("button", { type: "button", class: "primary", onclick: act(async () => { if (await reader()) { void Work.resume(Work.docs.filter((d) => d.state !== "done")); } draw(); }) }, t("engine.go"))));
  }
  function draw() {
    const now = !Work.docs.length ? "empty" : missingReader && !Work.docs.some((d) => d.look) ? "engine" : "work";
    if (now !== layout) { layout = now; mount(...(now === "work" ? [el.top, el.body, h("div", { class: "progress" }, el.bar), el.foot] : [now === "empty" ? empty() : engineMissing()])); if (now === "work") watch.observe(el.stage); }
    if (now !== "work") return;
    if (!cur || cur.gone) { cur = Work.docs[0]; page = 1; }
    el.body.dataset.side = side;
    for (const b of el.sides.children) b.setAttribute("aria-pressed", String(b.dataset.side === side));
    for (const b of el.tabs.children) b.setAttribute("aria-pressed", String(b.dataset.view === set.view));
    el.mode.value = set.mode; el.mode.title = t(`modeAbout.${set.mode}`);
    el.crop.setAttribute("aria-pressed", String(choosing)); el.eye.setAttribute("aria-pressed", String(set.outlines));
    el.top.querySelector(".doc-name").textContent = cur.name; el.queueButton.hidden = Work.docs.length < 2; el.queueButton.lastChild.textContent = String(Work.docs.length);
    const has = cur.pages.size > 0 && (set.mode !== "summary" || !!cur.summary);
    for (const b of el.out.children) b.disabled = !has;
    drawQueue(); drawResult(); drawNotes(); drawAbout(); drawFoot();
    if (el.pageBox.hidden === !!cur.look || (el.pageBox.dataset.at !== `${cur.key}:${page}` || (cur.look && !el.pageBox.children.length))) void drawPage(); else drawBoxes();
  }
  const watch = new ResizeObserver(() => { clearTimeout(watch.id); watch.id = setTimeout(() => { if (cur && !zoom) void drawPage(); }, 120); });

  let asked = 0, whole = false;
  Work.changed = (d, only) => {
    whole ||= !only;
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      if (layout !== "work" || whole) { whole = false; draw(); } else { drawQueue(); drawFoot(); }
      for (const x of Work.docs) if (x.then && x.state === "done") { const f = x.then; x.then = null; f(x); }
    });
  };

  // ---------- from other places of Tessera ----------
  const FROM = {
    convert: () => { set.mode = "clean"; }, extract: () => { set.mode = "faithful"; }, prepare: () => { set.mode = "context"; }, analyze: () => { set.mode = "summary"; },
    muse: () => { set.mode = "clean"; return (d) => void toMuse(d); }, folio: () => { set.mode = "clean"; return (d) => void toFolio(d); },
  };
  tessera.events.on("open", act(async ({ command, documents }) => { const then = FROM[command]?.(); if (documents?.length) await take(documents, then); draw(); }));
  tessera.events.on("drop", act((list) => take(list)));
  // It also comes with a change of theme. The documents stay: only the words are written again.
  tessera.events.on("language", (l) => { if (l === tongue) return; tongue = l; made = new WeakMap(); shown = ""; layout = ""; frame(); draw(); });
  addEventListener("paste", paste);
  addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || document.querySelector("dialog[open]")) return;
    if (e.key === "o") { e.preventDefault(); void pick(false); } else if (e.key === "s" && cur?.pages.size) { e.preventDefault(); void save(`${base(cur.name)}${ending[set.mode]}.md`, result(cur)); }
  });

  listen(); frame(); draw();
  void tessera.storage.get("settings").then((s) => { for (const k of Object.keys(set)) if (s && typeof s[k] === typeof set[k]) set[k] = s[k]; if (!MODES.includes(set.mode)) set.mode = "clean"; draw(); }).catch(() => {});
})();
