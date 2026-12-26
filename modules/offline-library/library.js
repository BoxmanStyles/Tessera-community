// The shelves: every book the user has, seen as a shelf, as cards or as a list, and the places that
// gather some of them (favourites, downloaded, their documents, their collections).
(() => {
  "use strict";
  const { h, toast, confirm } = tessera.ui;
  const lib = tessera.library;
  const ways = [["shelf", "shelf"], ["grid", "grid"], ["list", "list"]], pick = { q: "", kind: "", language: "" };
  let group = "";

  /** Runs what the user asked for. Saying no in a dialog isn't an error. */
  W.act = async (f, box) => { try { return await f(); } catch (e) { if (e?.code !== "cancelled") { toast(W.why(e), "error"); if (box) W.fail(e, box); } return null; } };
  W.bring = async () => {
    const r = await W.act(() => lib.bring());
    if (!r?.length) return [];
    await W.refresh(); toast(t(r.length === 1 ? "import.one" : "import.many", { n: r.length }), "success");
    if (W.view !== "book") W.paint();
    return r.map((x) => x.id);
  };
  W.bringZim = async () => { if (await W.act(() => lib.add())) { toast(t("added"), "success"); W.go("downloaded"); } };
  W.open = (l) => { const p = W.places[l.id]; return W.read({ library: l.id, path: p?.path ?? "", title: p?.title ?? l.title, y: p?.y }); };

  /** In a few words: can it be read now? */
  W.ready = (l) => {
    const d = W.downloads?.find((x) => x.id === l.id && !["paused", "failed"].includes(x.state));
    if (!W.works(l)) return h("span", { class: "state bad" }, t(`state.short.${l.state === "missing" ? "missing" : "broken"}`));
    if (d) return h("span", { class: "state wait" }, t(`d.${d.state}`));
    return h("span", { class: "state ok" }, t(l.state === "stale" ? "offline.stale" : "offline.yes"));
  };
  W.meter = (l) => {
    const p = W.progress(l);
    if (!p) return h("span", { class: "read-so" }, t("p.new"));
    return h("span", { class: "read-so" }, p.ratio === null ? null : h("i", { class: "meter", "aria-hidden": "true" }, h("i", { style: { width: `${Math.max(2, p.ratio * 100)}%` } })), h("span", null, p.said));
  };
  const facts = (l) => [W.language(l.language), W.version(l) && t("version", { x: W.version(l) }), W.size(l.bytes), W.updated(l) && W.date(W.updated(l))].filter(Boolean).join(" · ");
  const fav = (l) => W.tool("heart", t(W.favs.includes(l.id) ? "unfav" : "fav"), (e) => { W.toggleFav(l.id); const on = W.favs.includes(l.id), b = e.currentTarget; b.setAttribute("aria-pressed", String(on)); b.title = t(on ? "unfav" : "fav"); b.setAttribute("aria-label", b.title); if (W.view === "favourites") W.paint(); }, { on: W.favs.includes(l.id), cls: "fav" });
  W.favButton = fav;

  const LOOKS = {
    shelf: (list) => h("ul", { class: "shelf" }, ...list.map((l) => h("li", null, h("button", { class: "plain book", "aria-label": [l.title, W.kind(l), W.progress(l)?.said].filter(Boolean).join(", "), title: l.title, onclick: () => W.go("book", l.id) }, W.cover(l), h("span", { class: "under" }, h("strong", null, l.title), W.meter(l)))))),
    grid: (list) => h("ul", { class: "cards" }, ...list.map((l) => h("li", null, h("button", { class: "plain book", "aria-label": l.title, onclick: () => W.go("book", l.id) }, W.cover(l, "small"),
      h("span", { class: "what" }, h("strong", null, l.title), h("small", null, W.author(l)), h("span", { class: "says" }, W.about(l)), h("small", null, facts(l)), W.meter(l), W.ready(l))), fav(l)))),
    list: (list) => h("ul", { class: "rows" }, ...list.map((l) => h("li", null, h("button", { class: "plain book", "aria-label": l.title, onclick: () => W.go("book", l.id) }, W.cover(l, "tiny"),
      h("span", { class: "what" }, h("strong", null, l.title), h("small", null, W.author(l) || W.kind(l))), h("small", { class: "facts" }, facts(l)), W.meter(l), W.ready(l)), fav(l)))),
  };
  W.books = (list, way = W.shelf) => LOOKS[way](list);
  const looks = () => h("div", { class: "looks", role: "group", "aria-label": t("view") }, ...ways.map(([k, icon]) => W.tool(icon, t(`view.${k}`), () => { W.shelf = k; W.save(); W.paint(); }, { on: W.shelf === k })));
  const order = () => h("select", { id: "order", "aria-label": t("sort"), onchange: (e) => { W.sort = e.target.value; W.save(); W.paint(); } }, ...["recent", "title", "size", "date"].map((k) => h("option", { value: k, selected: W.sort === k }, t(`sort.${k}`))));
  const importer = (primary) => h("button", { class: `with-icon${primary ? " primary" : ""}`, onclick: () => W.bring() }, W.icon("plus"), t("import"));
  const empty = (key, ...tools) => h("div", { class: "empty" }, h("p", null, t(key)), tools.length ? h("div", { class: "row" }, ...tools) : null);

  /** One place of the library, with its way of being seen. */
  const place = (title, list, { none, tools = [], under } = {}) => h("div", { class: "page wide-page" },
    h("header", { class: "head" }, h("div", { class: "grow" }, h("h1", { tabindex: "-1" }, title), under ? h("p", { class: "muted" }, under) : null), ...tools),
    list.length ? h("div", { class: "row bar" }, h("small", { class: "grow" }, t(list.length === 1 ? "one.book" : "books", { n: W.n(list.length) })), order(), looks()) : null,
    list.length ? W.books(W.sorted(list)) : none);

  const explore = () => h("button", { class: "with-icon", onclick: () => W.go("explore") }, W.icon("compass"), t("explore"));
  W.views.library = async () => {
    const kinds = [...new Set(W.libs.map(W.kind))].sort(), langs = [...new Set(W.libs.map((l) => l.language).filter(Boolean))].sort();
    if (!kinds.includes(pick.kind)) pick.kind = ""; if (!langs.includes(pick.language)) pick.language = "";
    const found = () => W.sorted(W.libs.filter((l) => (!pick.kind || W.kind(l) === pick.kind) && (!pick.language || l.language === pick.language) && `${l.title} ${W.author(l)} ${l.description ?? ""}`.toLowerCase().includes(pick.q.toLowerCase())));
    const box = h("div", { id: "found" }), draw = () => { const l = found(); box.replaceChildren(l.length ? W.books(l) : h("p", { class: "muted" }, t("lib.nothing"))); };
    const choose = (k, all, list, name) => list.length < 2 ? null : h("select", { "aria-label": t(all), onchange: (e) => { pick[k] = e.target.value; draw(); } }, h("option", { value: "" }, t(all)), ...list.map((x) => h("option", { value: x, selected: pick[k] === x }, name(x))));
    draw();
    return h("div", { class: "page wide-page" }, h("header", { class: "head" }, h("h1", { class: "grow", tabindex: "-1" }, t("library")), explore(), importer(true)),
      W.libs.length ? h("div", { class: "row bar" }, h("input", { type: "search", id: "lib-filter", class: "grow", value: pick.q, placeholder: t("lib.filter"), "aria-label": t("lib.filter"), oninput: (e) => { pick.q = e.target.value; draw(); } }), choose("kind", "lib.kinds", kinds, (x) => x), choose("language", "lib.langs", langs, W.language), order(), looks()) : null,
      W.libs.length ? box : empty("lib.none", explore(), importer(true)));
  };
  W.views.favourites = async () => {
    const list = W.favs.map(W.lib).filter(Boolean);
    const page = place(t("favourites"), list, { none: empty("fav.none") });
    page.append(h("section", null, h("h2", null, t("home.marks")), W.marks.length ? W.links(W.marks, (x) => W.tool("x", `${t("unmark")}: ${x.title}`, () => { W.toggleMark(x); W.paint(); })) : h("p", { class: "muted" }, t("marks.none"))));
    return page;
  };
  W.views.downloaded = async () => place(t("downloaded"), W.libs.filter((l) => !W.mine(l)), { none: empty("downloaded.none", explore()), tools: [h("button", { onclick: W.bringZim }, t("shelf.import"))] });
  W.views.documents = async () => place(t("documents"), W.libs.filter(W.mine), { none: empty("documents.none", importer(true)), tools: [importer(true)], under: t("documents.about") });
  W.views.continue = async () => {
    const list = W.libs.filter((l) => W.places[l.id] && (W.progress(l)?.ratio ?? 0) < 1).sort((a, b) => W.places[b.id].at - W.places[a.id].at);
    return h("div", { class: "page narrow" }, h("h1", { tabindex: "-1" }, t("continue")), list.length ? h("ul", { class: "going-on" }, ...list.map((l) => h("li", null, W.cover(l, "small"), h("div", { class: "grow" }, h("strong", null, l.title), h("p", { class: "muted" }, W.places[l.id].title), W.meter(l), h("small", null, W.date(W.places[l.id].at))),
      h("button", { class: "primary", disabled: !W.works(l), "aria-label": `${t("go.on")}: ${l.title}`, onclick: () => W.open(l) }, t("go.on"))))) : empty("continue.none"));
  };
  W.views.recent = async () => h("div", { class: "page narrow" },
    h("div", { class: "head" }, h("h1", { class: "grow", tabindex: "-1" }, t("recent")), W.past.length ? h("button", { class: "plain", onclick: async () => { if (await confirm(t("history.sure"), { yes: t("history.clear"), no: t("close") })) { W.past = []; W.save(); W.paint(); } } }, t("history.clear")) : null),
    W.past.length ? W.links(W.past, (x) => h("small", { class: "when" }, W.date(x.at))) : empty("history.none"));

  // ---------- the user's collections ----------
  /** A name in a small window: for a new collection or another name. */
  const ask = (title, value, yes) => new Promise((ok) => {
    let said = null;
    const input = h("input", { value, maxlength: "60", required: true, "aria-label": t("group.name"), placeholder: t("group.example") });
    const box = h("dialog", { "aria-label": title, onclose: () => { box.remove(); ok(said); } }, h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); said = input.value.trim() || null; if (said) box.close(); } },
      h("h2", null, title), input, h("div", { class: "row end" }, h("button", { type: "button", onclick: () => box.close() }, t("cancel")), h("button", { class: "primary" }, yes))));
    document.body.append(box); box.showModal(); input.select();
  });
  W.newGroup = async (ids = []) => {
    const name = await ask(t("group.new"), "", t("group.make"));
    if (!name) return null;
    const g = { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, name, ids };
    W.groups = [...W.groups, g]; W.save();
    return g;
  };
  W.groupMenu = (l) => {
    const drop = h("div", { class: "drop" });
    const draw = () => drop.replaceChildren(...W.groups.map((g) => h("label", { class: "pick" }, h("input", { type: "checkbox", checked: g.ids.includes(l.id), onchange: (e) => { g.ids = e.target.checked ? [...g.ids, l.id] : g.ids.filter((x) => x !== l.id); W.save(); } }), g.name)), h("button", { class: "plain with-icon", onclick: async () => { if (await W.newGroup([l.id])) { draw(); W.bar(); } } }, W.icon("plus"), t("group.new")));
    draw();
    const box = h("details", { class: "menu", onkeydown: (e) => { if (e.key === "Escape" && box.open) { e.stopPropagation(); box.open = false; box.firstChild.focus(); } } }, h("summary", { class: "tool" }, W.icon("folder"), h("span", null, t("group.add"))), drop);
    return box;
  };
  W.views.groups = async () => h("div", { class: "page wide-page" }, h("header", { class: "head" }, h("div", { class: "grow" }, h("h1", { tabindex: "-1" }, t("groups")), h("p", { class: "muted" }, t("groups.about"))), h("button", { class: "with-icon primary", onclick: async () => { const g = await W.newGroup(); if (g) W.go("group", g.id); } }, W.icon("plus"), t("group.new"))),
    W.groups.length ? h("ul", { class: "piles" }, ...W.groups.map((g) => { const l = W.inGroup(g); return h("li", null, h("button", { class: "plain", onclick: () => W.go("group", g.id) }, h("span", { class: "pile", "aria-hidden": "true" }, ...l.slice(0, 3).map((x) => W.cover(x, "small"))), h("strong", null, g.name), h("small", null, t(l.length === 1 ? "one.book" : "books", { n: l.length })))); })) : empty("groups.none"));
  W.views.group = async (id) => {
    group = id ?? group;
    const g = W.group(group);
    if (!g) return W.views.groups();
    const list = W.inGroup(g), own = list.filter((l) => l.kind !== "zim");
    return place(g.name, list, { none: empty("group.none", h("button", { onclick: () => W.go("library") }, t("library")), h("button", { class: "with-icon primary", onclick: async () => { g.ids.push(...await W.bring()); W.save(); W.paint(); } }, W.icon("plus"), t("import"))), under: list.length && own.length < list.length ? t("group.zim") : "", tools: [
      own.length ? h("button", { class: "with-icon", onclick: () => W.share(own.map((l) => l.id), { title: g.name }) }, W.icon("share"), t("share")) : null,
      h("button", { onclick: async () => { const n = await ask(t("group.rename"), g.name, t("save")); if (n) { g.name = n; W.save(); W.paint(); } } }, t("group.rename")),
      h("button", { class: "plain", onclick: async () => { if (await confirm(t("group.sure", { x: g.name }), { yes: t("group.delete"), no: t("close") })) { W.groups = W.groups.filter((x) => x !== g); W.save(); W.go("groups"); } } }, t("group.delete"))].filter(Boolean) });
  };
  W.share = async (ids, about) => { const r = await W.act(() => lib.share(ids, about)); if (r) toast(t(`shared.${r.way}`), "success"); };
})();
