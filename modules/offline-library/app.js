// The frame of the module: the search box, the open articles and the screens.
(() => {
  "use strict";
  const { h, toast } = tessera.ui;
  const head = h("header", { class: "top" }), strip = h("div", { class: "tabs", role: "tablist", "aria-label": t("tabs") }), view = h("div", { class: "view", id: "view" });
  const side = h("nav", { class: "side", "aria-label": t("menu") }), body = h("div", { class: "body" }, side, view), shade = h("div", { class: "shade", onclick: () => drawer(false) });
  /** On a narrow screen, and while reading, the places are behind a button. */
  const drawer = (on) => { const was = body.classList.contains("menu-open"); body.classList.toggle("menu-open", on); shade.hidden = !on; document.querySelector("#menu")?.setAttribute("aria-expanded", String(on)); if (on) (side.querySelector("[aria-current]") ?? side.querySelector("button")).focus(); else if (was) document.querySelector("#menu")?.focus(); };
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
    if (body.classList.contains("menu-open")) drawer(false);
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
  const PLACES = [["home", "home"], ["library", "shelf"], ["explore", "compass"], ["favourites", "heart"], ["downloaded", "disk"], ["recent", "clock"], ["continue", "open"], ["groups", "folder"], ["documents", "file"], ["downloads", "down"], ["settings", "gear"]];
  const item = (name, icon, label, go, on) => h("button", { class: "plain place", "aria-current": on ? "page" : null, onclick: go }, icon ? W.icon(icon) : h("i", { class: "dot", "aria-hidden": "true" }), h("span", { class: "grow" }, label), name === "downloads" && W.downloads?.length ? h("b", { class: "count" }, W.downloads.length) : null);
  function places() {
    const mid = side.contains(document.activeElement) ? [...side.querySelectorAll("button")].indexOf(document.activeElement) : -1;
    side.replaceChildren(...PLACES.flatMap(([k, icon]) => [item(k, icon, t(k), () => W.go(k), W.view === k), ...(k === "groups" ? W.groups.map((g) => { const b = item("", "", g.name, () => W.go("group", g.id), W.view === "group" && document.querySelector(".head h1")?.textContent === g.name); b.classList.add("sub"); return b; }) : [])]));
    if (mid >= 0) side.querySelectorAll("button")[mid]?.focus({ preventScroll: true });
  }
  W.bar = () => {
    places();
    const some = W.usable().length > 0, key = [W.view === "home", W.view, some, tessera.language, W.view === "results" ? query : ""].join("|");
    if (key !== drawn) {
      drawn = key;
      const mid = document.activeElement?.id === "top-input";
      const menu = W.tool("menu", t("menu"), () => drawer(!body.classList.contains("menu-open")), { cls: "menu-button" }); menu.id = "menu"; menu.setAttribute("aria-expanded", "false");
      const back = W.view === "read" ? W.tool("shelf", t("library"), () => W.go("library"), { text: true, cls: "nav" }) : null, ask = some ? W.tool("ask", t("ask"), () => W.go("ask"), { text: true, cls: "nav" }) : null;
      if (ask && W.view === "ask") ask.setAttribute("aria-current", "page");
      for (const b of [back, ask]) if (b) { const x = b.textContent; b.title = x; b.setAttribute("aria-label", x); }
      if (!mid) head.replaceChildren(menu, ...[back].filter(Boolean), some && W.view !== "home" ? finder("top") : h("span", { class: "grow" }), ...[ask].filter(Boolean));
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
  W.links = (list, extra) => h("ul", { class: "links" }, ...list.map((x) => h("li", null, h("button", { class: "plain", disabled: !W.lib(x.library), onclick: () => W.read(x) }, h("span", { class: "grow" }, x.title), h("small", null, W.lib(x.library)?.title ?? t("x.article"))), extra?.(x))));
  const row = (title, to, list) => list.length ? h("section", null, h("div", { class: "row" }, h("h2", { class: "grow" }, title), h("button", { class: "plain", "aria-label": `${t("see.all")}: ${title}`, onclick: () => W.go(to) }, t("see.all"))), W.books(list, "shelf")) : null;
  W.views.home = async () => {
    if (!W.libs.length) return h("div", { class: "hello" }, h("h1", { tabindex: "-1" }, t("hello.title")), h("p", null, t("hello.text")),
      h("div", { class: "starts" }, ...[["compass", "hello.docs", () => W.go("explore", "docs")], ["file", "hello.mine", () => W.bring()], ["home", "hello.wiki", () => W.go("explore", "wikipedia")], ["disk", "hello.file", W.bringZim]].map(([icon, k, go]) => h("button", { onclick: go }, W.icon(icon), h("strong", null, t(k)), h("small", null, t(`${k}.about`))))));
    const going = W.usable().filter((l) => W.places[l.id] && (W.progress(l)?.ratio ?? 0) < 1).sort((a, b) => W.places[b.id].at - W.places[a.id].at), top = going[0];
    if (W.usable().length) W.after = () => document.querySelector("#home-input")?.focus({ preventScroll: true });
    const fresh = [...W.libs].filter((l) => !W.places[l.id]).sort((a, b) => (b.added || 0) - (a.added || 0));
    return h("div", { class: "page wide-page home" }, h("h1", { tabindex: "-1", class: "away" }, t("home")), finder("home"),
      top ? h("section", { class: "lead" }, h("button", { class: "plain stand", "aria-label": top.title, onclick: () => W.go("book", top.id) }, W.cover(top, "big")), h("div", { class: "grow" }, h("small", null, t("continue")), h("h2", null, W.places[top.id].title || top.title), h("p", { class: "muted" }, top.title), W.meter(top), h("div", { class: "row" }, h("button", { class: "primary with-icon", onclick: () => W.open(top) }, W.icon("open"), t("go.on")), h("button", { onclick: () => W.go("book", top.id) }, t("book.see"))))) : null,
      row(t("home.going"), "continue", going.slice(1, 9)), row(t("home.new"), "library", fresh.slice(0, 8)), row(t("favourites"), "favourites", W.favs.map(W.lib).filter(Boolean).slice(0, 8)),
      W.marks.length ? h("section", null, h("h2", null, t("home.marks")), W.links(W.marks.slice(0, 5))) : null);
  };

  // ---------- settings ----------
  W.views.settings = async () => {
    const pick = (k, label, list, value, put) => h("label", null, label, h("select", { id: `set-${k}`, onchange: (e) => { put(e.target.value); W.save(); } }, ...list.map(([v, x]) => h("option", { value: v, selected: v === value }, x))));
    return h("div", { class: "page narrow" }, h("h1", { tabindex: "-1" }, t("settings")),
      h("section", { class: "stack" }, h("h2", null, t("set.shelves")), h("div", { class: "columns" }, pick("view", t("view"), ["shelf", "grid", "list"].map((k) => [k, t(`view.${k}`)]), W.shelf, (v) => { W.shelf = v; }), pick("sort", t("sort"), ["recent", "title", "size", "date"].map((k) => [k, t(`sort.${k}`)]), W.sort, (v) => { W.sort = v; }))),
      h("section", { class: "stack" }, h("h2", null, t("look")), h("p", { class: "muted" }, t("set.look")), h("div", null, h("button", { class: "with-icon", onclick: W.lookBox }, W.icon("look"), t("set.look.open")))),
      h("section", { class: "stack" }, h("h2", null, t("set.ai")), h("p", { class: "muted" }, t("set.ai.about")), pick("context", t("ask.context"), ["small", "normal", "large"].map((k) => [k, t(`ask.${k}`)]), W.context, (v) => { W.context = v; })),
      h("section", { class: "stack" }, h("h2", null, t("space")), h("p", { class: "muted" }, t("set.space")), h("div", null, h("button", { onclick: () => W.go("downloads") }, t("downloads")))),
      h("section", { class: "stack" }, h("h2", null, t("set.rights")), h("p", { class: "muted" }, t("set.rights.about"))));
  };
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
    else if (e.key === "Escape" && body.classList.contains("menu-open")) drawer(false);
    else if (e.key === "Escape" && W.view === "read" && !document.querySelector("dialog[open]") && document.documentElement.hasAttribute("data-focus")) W.focusMode(false);
  });
  const names = () => [["search", () => { W.go("home"); }], ["ask", () => W.go("ask")], ["library", () => W.go("library")], ["explore", () => W.go("explore")]].map(([k, run]) => tessera.commands.register({ id: k, title: t(k), run }));
  tessera.events.on("language", () => { drawn = ""; side.setAttribute("aria-label", t("menu")); names(); W.paint(); });
  tessera.events.on("visibility", (v) => { if (v === false || v?.visible === false) W.saveNow(); });
  tessera.events.on("open", async ({ command, input } = {}) => {
    await ready;
    if (command !== "wiki-offline") return;
    if (input?.trim() && W.usable().length) W.search(input.trim()); else W.go("home");
  });

  W.dress();
  shade.hidden = true;
  tessera.ui.mount(head, strip, h("div", { class: "holder" }, body, shade));
  names();
  const ready = (async () => {
    await W.load(); W.dress();
    let e = null;
    try { await W.refresh(); W.downloads = await tessera.library.downloads().catch(() => []); } catch (x) { e = x; }
    if (e) { W.bar(); view.replaceChildren(h("div", { class: "page" }, W.fail(e))); return; }
    await W.go(W.tabs.length && W.lib(W.tabs[W.tab]?.library) ? "read" : "home");
  })();
})();
