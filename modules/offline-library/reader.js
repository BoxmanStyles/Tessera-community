// The article: what Tessera already cleaned, with its contents, its images as they come into view and
// what can be done with it. Its links open here; the addresses of the internet are shown, never opened.
(() => {
  "use strict";
  const { h, toast } = tessera.ui;
  const kept = new Map(), images = new Map();
  let page = null, part = "", desk = null, stop = null;

  async function get(library, path) {
    const key = `${library}\n${path}`;
    if (!kept.has(key)) { kept.set(key, await tessera.library.page(library, path)); if (kept.size > 8) kept.delete(kept.keys().next().value); }
    return kept.get(key);
  }

  // ---------- images: only the ones that are seen, few at a time ----------
  let queue = [], going = 0;
  const pump = () => {
    while (going < 4 && queue.length) {
      const img = queue.shift();
      if (!img.isConnected) continue;
      going++;
      const [lib, path] = [img.dataset.library, img.dataset.image], key = `${lib}\n${path}`;
      Promise.resolve(images.get(key) ?? tessera.library.asset(lib, path)).then((src) => { images.set(key, src); if (images.size > 60) images.delete(images.keys().next().value); img.src = src; img.classList.add("in"); })
        .catch(() => img.replaceWith(h("span", { class: "noimage" }, img.alt || ""))).finally(() => { going--; pump(); });
    }
  };
  const watch = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { watch.unobserve(e.target); queue.push(e.target); } pump(); }, { rootMargin: "400px" });

  function body(p) {
    const doc = new DOMParser().parseFromString(p.html, "text/html"), figures = doc.querySelectorAll("figure, .thumb, li img").length;
    // The front page of many editions is only pictures that lead to articles.
    const art = h("div", { class: figures > 5 && doc.body.textContent.trim().length < figures * 80 ? "text mosaic" : "text", lang: p.language });
    art.append(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
    for (const img of art.querySelectorAll("img[data-image]")) {
      if (!W.look.pictures) { img.remove(); continue; }
      img.dataset.library = p.library;
      watch.observe(img);
    }
    for (const x of art.querySelectorAll("table")) if (!x.closest(".infobox, table table") && !x.parentElement.closest("table")) { const w = h("div", { class: "wide", tabindex: "0", role: "group" }); x.replaceWith(w); w.append(x); }
    return art;
  }

  function jump(id) {
    const to = id && document.getElementById(id);
    if (!to) return;
    to.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    to.classList.add("here"); setTimeout(() => to.classList.remove("here"), 1600);
    if (!to.matches("a, button, [tabindex]")) to.tabIndex = -1;
    to.focus({ preventScroll: true });
  }

  /** Opens an article: in this tab when it comes from a link, in one of its own when it doesn't. */
  W.read = async (to, { fresh = false, behind = false, from } = {}) => {
    const here = W.tabs[W.tab], same = W.tabs.findIndex((x) => x.library === to.library && x.path === to.path && to.path);
    const tab = { library: to.library, path: to.path, title: to.title || W.lib(to.library)?.title || "…", go: to.go, y: to.y };
    if (from && !fresh && here) { here.back = [...(here.back ?? []), { library: here.library, path: here.path, title: here.title, y: from }].slice(-30); Object.assign(here, tab, { y: 0 }); }
    else if (same >= 0) { if (behind) return; W.tab = same; if (to.go) W.tabs[same].go = to.go; }
    else { W.tabs.push(tab); if (W.tabs.length > 12) { W.tabs.shift(); W.tab--; } if (!behind) W.tab = W.tabs.length - 1; }
    W.save();
    if (behind) return W.bar();
    desk = null; stop?.abort();
    await W.go("read");
  };
  W.back = () => { const x = W.tabs[W.tab], b = x?.back?.pop(); if (!b) return; delete x.go; Object.assign(x, b); desk = null; W.save(); W.go("read"); };
  W.closeTab = (i) => { W.tabs.splice(i, 1); if (W.tab > i || W.tab >= W.tabs.length) W.tab--; W.save(); if (W.view === "read") { if (W.tabs.length) W.go("read"); else { W.tab = -1; W.go("home"); } } else W.bar(); };

  /** An address outside: it is shown to copy, because this module never opens the internet. */
  function outside(url) {
    const input = h("input", { value: url, readOnly: true, "aria-label": t("open.outside"), onfocus: (e) => e.target.select() });
    const box = h("dialog", { onclose: () => box.remove() }, h("p", null, t("outside")), input, h("p", null), h("div", { class: "row end" }, h("button", { onclick: () => box.close() }, t("close")), h("button", { class: "primary", onclick: async () => { await copy(url, input); box.close(); } }, t("copy"))));
    document.body.append(box); box.showModal();
  }
  async function copy(text, near) {
    try { await navigator.clipboard.writeText(text); } catch {
      const x = near ?? h("textarea", { value: text, class: "away" });
      if (!near) document.body.append(x);
      x.select(); const ok = document.execCommand("copy"); if (!near) x.remove();
      if (!ok) return toast(t("nocopy"), "error");
    }
    toast(t("copied"), "success");
  }

  function click(e) {
    const a = e.target.closest?.("a[data-page], a[data-go], a[data-out], a[href]");
    if (!a) return;
    e.preventDefault();
    const { page: to, go, out } = a.dataset;
    if (out) return outside(out);
    if (!to || to === page.path) return jump(go);
    const behind = e.ctrlKey || e.metaKey || e.button === 1;
    W.read({ library: page.library, path: to, title: a.textContent.trim().slice(0, 80), go }, { fresh: behind, behind, from: behind ? undefined : W.scroller().scrollTop || 1 });
  }

  // ---------- what can be done with it ----------
  /** The article, or what is selected in it, as text. */
  async function source() {
    const p = await tessera.library.page(page.library, page.path, { markdown: true });
    return { ...p, text: part || p.text, partial: !!part };
  }
  const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
  async function toFolio(title, text) { const path = `Biblioteca Offline/${W.file(title)} (${stamp()}).md`; await tessera.folio.write(path, text).catch((e) => { throw e?.code === "unavailable" ? new Error(t("x.folio")) : e; }); toast(t("folio.done", { x: path }), "success"); }

  function show(title, node, tools = []) {
    desk = h("section", { class: "desk panel", "aria-label": title, tabindex: "-1" }, h("div", { class: "row" }, h("h2", { class: "grow" }, title), W.tool("x", t("close"), () => { stop?.abort(); desk?.remove(); desk = null; })), node, tools.length ? h("div", { class: "row" }, ...tools) : null);
    document.querySelector(".desk")?.remove();
    document.querySelector("article.reading > header")?.after(desk);
    desk.scrollIntoView({ block: "nearest" }); desk.focus({ preventScroll: true });
    return desk;
  }

  async function withModel(title, run, draw) {
    if (!tessera.can("ai")) return show(title, h("p", { class: "error" }, t("ai.off")));
    stop?.abort(); stop = new AbortController();
    const mine = stop;
    show(title, h("p", { role: "status", class: "working" }, t("working")), [h("button", { onclick: () => { mine.abort(); desk?.remove(); desk = null; } }, t("stop"))]);
    try {
      const p = await source(), r = await run(p, mine.signal);
      if (mine.signal.aborted) return;
      const { node, tools } = draw(r, p);
      show(title, h("div", { class: "stack" }, node, h("small", null, [r.cut ? t("ai.part") : "", t("ai.by", { model: r.model })].filter(Boolean).join(" "))), tools);
    } catch (e) { if (!mine.signal.aborted) show(title, h("div", null, W.fail(e), e?.model && e.code === "unavailable" ? h("p", null, t("ai.off")) : null), [h("button", { onclick: () => withModel(title, run, draw) }, t("retry"))]); }
  }
  const keep = (name, p, r) => [h("button", { onclick: () => copy(r.text) }, t("copy")), h("button", { onclick: () => toFolio(`${p.title}, ${name.toLowerCase()}`, W.markdown(p, `${r.text}\n\n_${t("ai.by", { model: r.model })}_`)).catch((e) => toast(W.why(e), "error")) }, t("folio"))];

  const summary = () => withModel(t("summary"), brain.summary, (r, p) => ({ node: W.prose(r.text), tools: keep(t("summary"), p, r) }));
  const quiz = () => withModel(t("quiz"), brain.quiz, (r) => {
    let i = 0, good = 0;
    const box = h("div", { class: "stack" });
    const step = () => {
      const q = r.list[i], said = h("div", { role: "status" });
      if (!q) return box.replaceChildren(h("p", { class: "big", role: "status" }, t("quiz.end", { n: good, m: r.list.length })), h("div", null, h("button", { onclick: quiz }, t("quiz.again"))));
      const options = q.options.map((o, n) => h("button", { class: "option", onclick: () => {
        const ok = n === q.answer; good += ok;
        options.forEach((b, k) => { b.disabled = true; if (k === q.answer) b.classList.add("right"); else if (k === n) b.classList.add("wrong"); });
        const next = h("button", { class: "primary", onclick: () => { i++; step(); } }, t("quiz.next"));
        said.append(h("p", null, ok ? t("quiz.right") : t("quiz.wrong", { x: q.options[q.answer] })), q.quote ? h("blockquote", null, q.quote, h("small", null, ` ${t("quiz.where")}`)) : "", next);
        next.focus();
      } }, o));
      box.replaceChildren(h("small", null, `${i + 1} / ${r.list.length}`), h("p", { class: "big" }, q.question), h("div", { class: "stack options" }, ...options), said);
    };
    step();
    return { node: box };
  });
  const compare = () => {
    const title = t("compare");
    const pick = W.finder({ label: t("cmp.find"), libraries: null, onpick: async (x) => withModel(title, async (p, s) => brain.compare(p, await tessera.library.page(x.library, x.path, { markdown: true }), s), (r, p) => ({ node: W.prose(r.text, (n) => h("sup", null, n)), tools: keep(title, p, r) })) });
    show(title, h("div", { class: "stack" }, h("p", null, t("cmp.which", { x: page.title })), pick));
    desk.querySelector("input").focus();
  };
  const map = () => withModel(t("map"), brain.map, (r) => ({ node: h("p", null, t("map.done", { x: r.name })), tools: [h("button", { class: "primary", onclick: () => tessera.workspace.open("board").catch((e) => toast(W.why(e), "error")) }, t("map.open"))] }));
  const simple = (run) => async () => { try { await run(await source()); } catch (e) { if (e?.code !== "cancelled") toast(W.why(e), "error"); } };
  const folio = simple((p) => toFolio(p.title, W.markdown(p, p.text)));
  const md = simple(async (p) => { const r = await tessera.files.save(`${W.file(p.title)}.md`, W.markdown(p, p.text)); if (r.saved) toast(t("md.done"), "success"); });

  function menu() {
    const items = [["summary", summary], ["about", () => W.go("ask", { only: page })], ["quiz", quiz], ["compare", compare], ["map", map], ["folio", folio], ["md", md]];
    const label = h("span", null, t("use"));
    const box = h("details", { class: "menu", ontoggle: () => { label.textContent = t(part ? "use.part" : "use"); }, onkeydown: (e) => { if (e.key === "Escape" && box.open) { e.stopPropagation(); box.open = false; box.firstChild.focus(); } }, onfocusout: (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) box.open = false; } },
      h("summary", { class: "tool", onpointerdown: select, onkeydown: select }, W.icon("spark"), label),
      h("div", { class: "drop" }, ...items.map(([k, run]) => h("button", { class: "plain", onclick: () => { box.open = false; run(); } }, t(k)))));
    return box;
  }
  function select() { const s = getSelection(), text = document.querySelector(".text"); part = s && !s.isCollapsed && text?.contains(s.anchorNode) && text.contains(s.focusNode) ? s.toString().trim() : ""; if (part.length < 20) part = ""; }
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("dialog")) for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.open = false; });

  // ---------- how it is read ----------
  W.dress = () => {
    const l = W.look, r = document.documentElement;
    r.style.setProperty("--read-size", `${l.size}px`); r.style.setProperty("--read-width", `${l.width}ch`); r.style.setProperty("--read-line", l.line); r.style.setProperty("--read-font", l.font === "serif" ? 'Georgia, "Times New Roman", serif' : "var(--font)");
    r.dataset.paper = l.paper;
  };
  W.lookBox = () => {
    const put = (k, v) => { W.look[k] = v; W.dress(); W.save(); };
    const slide = (k, min, max, step) => h("label", null, t(k === "line" ? "spacing" : k), h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(W.look[k]), oninput: (e) => put(k, +e.target.value) }));
    const choose = (k, list) => h("fieldset", null, h("legend", null, t(k)), h("div", { class: "row" }, ...list.map((v) => h("label", { class: "pick" }, h("input", { type: "radio", name: k, checked: W.look[k] === v, onchange: () => put(k, v) }), t(`${k}.${v}`)))));
    const was = W.look.pictures;
    const box = h("dialog", { class: "look", "aria-label": t("look"), onclose: () => { box.remove(); if (W.look.pictures !== was && W.view === "read") W.paint(); }, onclick: (e) => { if (e.target === box) box.close(); } },
      h("div", { class: "row" }, h("h2", { class: "grow" }, t("look")), W.tool("x", t("close"), () => box.close())),
      h("div", { class: "stack" }, slide("size", 14, 26, 1), slide("width", 48, 100, 2), slide("line", 1.3, 2.1, 0.05), choose("font", ["sans", "serif"]), choose("paper", ["auto", "light", "dark"]),
        h("label", { class: "pick" }, h("input", { type: "checkbox", checked: W.look.pictures, onchange: (e) => put("pictures", e.target.checked) }), t("pictures"))));
    document.body.append(box); box.showModal();
  };
  W.focusMode = (on = !document.documentElement.hasAttribute("data-focus")) => { document.documentElement.toggleAttribute("data-focus", on); const b = document.querySelector("#focus"); if (b) { b.setAttribute("aria-pressed", String(on)); b.title = t(on ? "unfocus" : "focus"); b.setAttribute("aria-label", b.title); } };

  W.views.read = async () => {
    const tab = W.tabs[W.tab];
    if (!tab) return W.views.home();
    page = null;
    try { page = await get(tab.library, tab.path); } catch (e) {
      const back = tab.back?.length;
      return h("div", { class: "page" }, h("h1", { tabindex: "-1" }, tab.title), W.fail(e?.code === "not-found" && W.lib(tab.library) ? t("x.nolink") : W.lib(tab.library) ? `${t("x.article")} ${W.why(e)}` : t("x.article")), h("div", { class: "row" }, back ? h("button", { class: "primary", onclick: W.back }, t("back")) : null, h("button", { onclick: () => W.closeTab(W.tab) }, t("close"))));
    }
    const p = page;
    Object.assign(tab, { path: p.path, title: p.title });
    W.visited(p); W.bar();
    tessera.ui.title(p.title).catch(() => {});
    const toc = () => h("ul", null, h("li", null, h("button", { class: "plain", onclick: () => { W.scroller().scrollTo(0, 0); } }, t("top"))), ...p.sections.filter((s) => s.level < 4).map((s) => h("li", { class: `l${s.level}` }, h("button", { class: "plain", "data-to": s.id, onclick: (e) => { const d = e.target.closest("details"); if (d) d.open = false; jump(s.id); } }, s.title))));
    const mark = W.tool("mark", t("mark"), () => { W.toggleMark(p); paintMark(); }, { on: false });
    const paintMark = () => { const on = W.marked(p); mark.setAttribute("aria-pressed", String(on)); mark.title = t(on ? "unmark" : "mark"); mark.setAttribute("aria-label", mark.title); };
    paintMark();
    const focus = W.tool("focus", t("focus"), () => W.focusMode(), { on: document.documentElement.hasAttribute("data-focus") }); focus.id = "focus";
    const long = p.sections.length > 1;
    const lib = W.lib(p.library), step = await steps(p, lib);
    const art = h("article", { class: "reading", onclick: click, onauxclick: (e) => e.button === 1 && click(e) },
      h("header", null, h("h1", { tabindex: "-1", lang: p.language }, p.title), h("p", { class: "muted" }, [lib?.title, step.all ? t("chapter.of", { n: step.n + 1, m: W.n(step.all) }) : W.language(p.language), p.page ? t("page", { n: p.page }) : "", step.own ? "" : W.edition(W.lib(p.library), p.edition)].filter(Boolean).join(" · "))),
      long ? h("details", { class: "toc-narrow panel" }, h("summary", null, t("toc")), toc()) : null,
      body(p),
      p.related.length ? h("section", { class: "related" }, h("h2", null, t("related")), h("div", { class: "row" }, ...p.related.map((r) => h("a", { href: "#", class: "chip", "data-page": r.path }, r.title)))) : null,
      step.previous || step.next ? h("nav", { class: "steps", "aria-label": t("chapters.nav") }, ...[["previous", "back"], ["next", "next"]].map(([k, icon]) => step[k] ? h("button", { class: k, onclick: () => W.read({ library: p.library, path: step[k].path, title: step[k].title }, { from: W.scroller().scrollTop || 1 }) }, W.icon(icon), h("span", null, h("small", null, t(`chapter.${k}`)), step[k].title)) : h("span"))) : null,
      h("footer", null,
        h("p", null, W.rights(p), p.url ? [" ", W.where(p), " ", h("a", { href: "#", "data-out": p.url }, p.url)] : null),
        p.pictures ? h("p", null, t("licence.media")) : null, h("p", null, t("offline", { edition: W.edition(W.lib(p.library), p.edition) }))));
    W.after = () => {
      if (desk) art.querySelector("header").after(desk);
      if (tab.go) { jump(tab.go); delete tab.go; } else W.scroller().scrollTo(0, tab.y || 0);
      spy(art, p, step);
    };
    return h("div", { class: `reader${long ? " with-toc" : ""}` },
      long ? h("nav", { class: "toc", "aria-label": t("toc") }, h("h2", null, t("toc")), toc()) : null,
      h("div", { class: "column" }, h("div", { class: "tools", role: "toolbar", "aria-label": t("use") }, W.tool("back", t("back"), W.back, { cls: tab.back?.length ? "" : "gone" }), lib ? W.tool("list", t("book.contents"), () => W.go("book", p.library)) : null, h("span", { class: "grow" }), menu(), mark, W.tool("look", t("look"), W.lookBox), focus), art));
  };

  /** The chapter before and the one after, and how many there are. */
  async function steps(p, lib) {
    if (p.chapters) return { own: true, n: p.chapter, all: p.chapters, previous: p.previous, next: p.next };
    if (lib?.source !== "docs") return { n: -1, all: 0 };
    const all = ((await W.contents(p.library).catch(() => null))?.chapters ?? []).filter((c) => c.path), n = all.findIndex((c) => c.path === p.path);
    return n < 0 ? { n, all: 0 } : { n, all: all.length, previous: all[n - 1], next: all[n + 1] };
  }

  /** Marks in the contents the section on screen, and remembers how far it was read. */
  let wait = 0;
  function spy(art, p, step) {
    const box = W.scroller(), heads = [...art.querySelectorAll(".text :is(h2, h3)[id]")], tab = W.tabs[W.tab];
    const see = () => {
      wait = 0;
      if (!art.isConnected) return box.removeEventListener("scroll", hear);
      tab.y = Math.round(box.scrollTop);
      const text = art.querySelector(".text"), end = text.offsetTop + text.offsetHeight - box.clientHeight;
      W.placed(p, end <= 0 ? 1 : box.scrollTop / end, step.n, step.all);
      const place = W.places[p.library]; place.y = tab.y;
      const top = box.getBoundingClientRect().top + 90, now = heads.filter((x) => x.getBoundingClientRect().top <= top).at(-1)?.id;
      for (const b of document.querySelectorAll(".toc button")) { const on = b.dataset.to === now; b.toggleAttribute("aria-current", on); if (on) b.setAttribute("aria-current", "true"); }
    };
    const hear = () => { wait ||= setTimeout(see, 120); };
    box.addEventListener("scroll", hear, { passive: true }); see();
  }
  W.copy = copy;
})();
