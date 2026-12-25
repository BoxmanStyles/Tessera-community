// The frame of the module: the search box, the open articles and the screens.
(() => {
  "use strict";
  const { h, toast } = tessera.ui;
  const head = h("header", { class: "top" }), strip = h("div", { class: "tabs", role: "tablist", "aria-label": t("tabs") }), view = h("div", { class: "view", id: "view" });
  let turn = 0, query = "", within = "", found = null;
  W.scroller = () => view;
  W.after = null;

  /** Draws the screen again. If another one was asked for meanwhile, this one is dropped. */
  W.paint = async (data) => {
    const mine = ++turn, y = view.scrollTop, name = document.activeElement?.id;
    W.after = null;
    let node;
    try { node = await W.views[W.view](data); } catch (e) { node = h("div", { class: "page" }, W.fail(e), h("button", { onclick: () => W.paint() }, t("retry"))); }
    if (mine !== turn) return false;
    view.replaceChildren(node); view.scrollTop = y;
    document.documentElement.dataset.view = W.view;
    W.bar(); W.after?.();
    if (name) document.getElementById(name)?.focus({ preventScroll: true });
    return true;
  };
  W.go = async (name, data) => {
    W.view = name;
    if (name !== "read") { W.focusMode(false); tessera.ui.title("").catch(() => {}); }
    const slow = setTimeout(() => { if (W.view === name) view.replaceChildren(h("p", { class: "page muted", role: "status" }, t("loading"))); }, 250);
    const done = await W.paint(data);
    clearTimeout(slow);
    if (!done) return;
    if (name !== "read") view.scrollTop = 0;
    if (!view.contains(document.activeElement)) view.querySelector("h1")?.focus({ preventScroll: true });
  };

  /** A box that suggests titles while it is being written. */
  W.finder = ({ label, onpick, onsearch, id = "find", value = "" }) => {
    let list = [], at = -1, wait = 0, run = 0;
    const input = h("input", { type: "search", id: `${id}-input`, role: "combobox", "aria-expanded": "false", "aria-controls": `${id}-list`, "aria-autocomplete": "list", autocomplete: "off", spellcheck: "false", placeholder: label, "aria-label": label, value });
    const box = h("ul", { id: `${id}-list`, class: "suggest", role: "listbox", "aria-label": label, hidden: true });
    const close = () => { run++; clearTimeout(wait); box.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const light = () => { [...box.children].forEach((x, i) => { x.setAttribute("aria-selected", String(i === at)); if (i === at) x.scrollIntoView({ block: "nearest" }); }); if (at >= 0) input.setAttribute("aria-activedescendant", box.children[at].id); else input.removeAttribute("aria-activedescendant"); };
    const pick = (i) => { const x = list[i], q = input.value.trim(); close(); if (x) onpick(x); else if (q) onsearch?.(q); };
    const ask = async () => {
      const q = input.value.trim(), mine = ++run;
      if (q.length < 2) return close();
      const r = await tessera.library.articles(q, { titles: true, limit: 8 }).catch(() => []);
      if (mine !== run || document.activeElement !== input) return;
      list = r; at = -1;
      const many = W.usable().length > 1, rows = list.map((x) => [x.title, many ? h("small", null, W.lib(x.library)?.title) : null]);
      if (onsearch) rows.push([t("s.whole", { q })]);
      box.replaceChildren(...rows.map((c, i) => h("li", { id: `${id}-${i}`, role: "option", "aria-selected": "false", class: i === list.length ? "whole" : "", onpointerdown: (e) => { e.preventDefault(); pick(i); } }, h("span", { class: "grow" }, c[0]), c[1])));
      box.hidden = !rows.length; input.setAttribute("aria-expanded", String(!!rows.length));
    };
    input.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(ask, 160); });
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (e) => {
      const n = box.children.length;
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !box.hidden) { e.preventDefault(); at = e.key === "ArrowDown" ? (at + 1) % n : (at <= 0 ? n : at) - 1; light(); }
      else if (e.key === "Escape" && !box.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (at >= 0) pick(at); else if (onsearch) pick(list.length); else if (list.length) pick(0); }
    });
    return h("div", { class: "finder", role: "search" }, W.icon("search"), input, box);
  };
  W.search = (q) => { query = q; found = null; W.go("results"); };
  const finder = (id) => W.finder({ id, label: t("search"), value: id === "top" && W.view === "results" ? query : "", onpick: (x) => W.read(x), onsearch: W.search });

  // ---------- the bar and the open articles ----------
  let drawn = "";
  W.bar = () => {
    const some = W.usable().length > 0, key = [W.view, some, tessera.language, W.view === "results" ? query : ""].join("|");
    if (key !== drawn) {
      drawn = key;
      const nav = (icon, name, go = () => W.go(name)) => { const b = W.tool(icon, t(name), go, { text: true, cls: "nav" }); b.title = t(name); b.setAttribute("aria-label", t(name)); if (W.view === name) b.setAttribute("aria-current", "page"); return b; };
      const mid = document.activeElement?.id === "top-input";
      if (!mid) head.replaceChildren(nav("home", "home"), some && W.view !== "home" ? finder("top") : h("span", { class: "grow" }), h("nav", { class: "row", "aria-label": "Wikipedia Offline" }, some ? nav("ask", "ask") : null, nav("mark", "saved"), nav("shelf", "shelf")));
    }
    strip.replaceChildren(...W.tabs.map((x, i) => {
      const on = W.view === "read" && i === W.tab;
      return h("div", { class: `tab${on ? " on" : ""}`, role: "presentation" },
        h("button", { class: "plain", role: "tab", id: `tab-${i}`, "aria-selected": String(on), "aria-controls": "view", tabindex: i === Math.max(W.tab, 0) ? "0" : "-1", title: x.title, onclick: () => { W.tab = i; W.save(); W.go("read"); }, onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); W.closeTab(i); } },
          onkeydown: (e) => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: W.tabs.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); strip.querySelectorAll("[role=tab]")[(to + W.tabs.length) % W.tabs.length].focus(); } else if (e.key === "Delete") W.closeTab(i); } }, x.title),
        h("button", { class: "plain close", tabindex: "-1", "aria-label": t("tab.close", { x: x.title }), onclick: () => W.closeTab(i) }, "×"));
    }));
    strip.hidden = !W.tabs.length;
    strip.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  // ---------- the screens ----------
  const links = (list, extra) => h("ul", { class: "links" }, ...list.map((x) => h("li", null, h("button", { class: "plain", disabled: !W.lib(x.library), onclick: () => W.read(x) }, h("span", { class: "grow" }, x.title), h("small", null, W.lib(x.library)?.title ?? t("x.article"))), extra?.(x))));
  W.views.home = async () => {
    const usable = W.usable(), loose = W.libs.length;
    if (!usable.length) return h("div", { class: "hello" }, h("h1", { tabindex: "-1" }, t("hello.title")), h("p", null, t("hello.text")), h("div", { class: "row" }, h("button", { class: "primary", onclick: () => W.go("shelf") }, loose ? t("shelf") : t("hello.go")), loose ? null : h("button", { onclick: () => tessera.library.add().then((r) => { if (r) { toast(t("added"), "success"); W.go("shelf"); } }).catch((e) => toast(W.why(e), "error")) }, t("hello.file"))));
    W.after = () => document.querySelector("#home-input")?.focus();
    return h("div", { class: "page narrow home" }, h("h1", { tabindex: "-1" }, "Wikipedia Offline"), finder("home"),
      h("ul", { class: "editions" }, ...usable.map((l) => h("li", null, h("button", { onclick: () => W.read({ library: l.id, path: "", title: l.title }) }, h("strong", null, l.title), h("small", null, [W.language(l.language), l.articles && t("articles", { n: W.n(l.articles) })].filter(Boolean).join(" · ")), h("small", null, t("edition", { date: W.date(l.edition) })))))),
      W.past.length ? h("section", null, h("h2", null, t("home.recent")), links(W.past.slice(0, 6))) : null,
      W.marks.length ? h("section", null, h("h2", null, t("home.marks")), links(W.marks.slice(0, 6))) : null);
  };
  W.views.saved = async () => h("div", { class: "page narrow" }, h("h1", { tabindex: "-1" }, t("saved")),
    h("section", null, h("h2", null, t("home.marks")), W.marks.length ? links(W.marks, (x) => W.tool("x", `${t("unmark")}: ${x.title}`, () => { W.toggleMark(x); W.paint(); })) : h("p", { class: "muted" }, t("marks.none"))),
    h("section", null, h("div", { class: "row" }, h("h2", { class: "grow" }, t("history")), W.past.length ? h("button", { class: "plain", onclick: () => { W.past = []; W.save(); W.paint(); } }, t("history.clear")) : null), W.past.length ? links(W.past, (x) => h("small", { class: "when" }, W.date(x.at))) : h("p", { class: "muted" }, t("history.none"))));
  W.views.results = async () => {
    const usable = W.usable();
    if (!found) found = await tessera.library.articles(query, { libraries: within ? [within] : undefined, limit: 20 }).then((l) => { // The ones whose title says it go before the ones that only mention it.
      const plain = (x) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""), words = plain(query).split(/\s+/), named = (x) => words.every((w) => plain(x.title).includes(w));
      return [...l.filter(named), ...l.filter((x) => !named(x))];
    });
    return h("div", { class: "page narrow" }, h("h1", { tabindex: "-1" }, t("s.title", { q: query })),
      h("div", { class: "row" }, usable.length > 1 ? h("label", null, t("s.in"), h("select", { id: "within", onchange: (e) => { within = e.target.value; found = null; W.paint(); } }, h("option", { value: "" }, t("s.all")), ...usable.map((l) => h("option", { value: l.id, selected: l.id === within }, l.title)))) : null, h("span", { class: "grow" }), h("button", { class: "with-icon", onclick: () => W.go("ask", { question: query, run: true }) }, W.icon("ask"), t("ask"))),
      found.length ? h("ol", { class: "results" }, ...found.map((x) => h("li", { lang: W.lib(x.library)?.language }, h("button", { class: "plain", onclick: () => W.read(x) }, x.title), h("p", null, x.text), usable.length > 1 ? h("small", null, W.lib(x.library)?.title) : null))) : h("div", null, h("p", null, t("s.none", { q: query })), h("p", { class: "muted" }, t("s.none.how"))));
  };

  // ---------- what comes from outside the screen ----------
  document.addEventListener("keydown", (e) => {
    const writing = e.target.closest?.("input, textarea, select");
    if (e.key === "/" && !writing && !e.ctrlKey && !e.metaKey && !e.altKey) { const x = document.querySelector("#home-input, #top-input"); if (x) { e.preventDefault(); x.focus(); x.select(); } }
    else if (e.altKey && e.key === "ArrowLeft" && W.view === "read") { e.preventDefault(); W.back(); }
    else if (e.key === "Escape" && W.view === "read" && !document.querySelector("dialog[open]") && document.documentElement.hasAttribute("data-focus")) W.focusMode(false);
  });
  const names = () => [["search", () => { W.go("home"); }], ["ask", () => W.go("ask")], ["shelf", () => W.go("shelf")]].map(([k, run]) => tessera.commands.register({ id: k, title: t(k), run }));
  tessera.events.on("language", () => { drawn = ""; names(); W.paint(); });
  tessera.events.on("visibility", (v) => { if (v === false || v?.visible === false) W.saveNow(); });
  tessera.events.on("open", async ({ command, input } = {}) => {
    await ready;
    if (command !== "wiki-offline") return;
    if (input?.trim() && W.usable().length) W.search(input.trim()); else W.go("home");
  });

  W.dress();
  tessera.ui.mount(head, strip, view);
  names();
  const ready = (async () => {
    await W.load(); W.dress();
    let e = null;
    try { await W.refresh(); } catch (x) { e = x; }
    if (e) { W.bar(); view.replaceChildren(h("div", { class: "page" }, W.fail(e))); return; }
    await W.go(W.tabs.length && W.lib(W.tabs[W.tab]?.library) ? "read" : "home");
  })();
})();
