// One book: its cover, what is known of it, its chapters and what can be done with it.
(() => {
  "use strict";
  const { h, toast } = tessera.ui;
  const lib = tessera.library;
  let id = "", filter = "", most = 0;

  /** What a document says about itself, to correct it. What Kiwix publishes isn't changed. */
  function edit(l) {
    const keys = [["title", 200], ["author", 200], ["language", 12], ["version", 40], ["license", 200], ["url", 500], ["topic", 40]];
    const put = Object.fromEntries(keys.map(([k, n]) => [k, h("input", { value: l[k] ?? "", maxlength: String(n), required: k === "title" })]));
    put.description = h("textarea", { rows: "3", maxlength: "1000", value: l.description ?? "" });
    const form = h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      if ((await W.act(async () => { await lib.edit(l.id, Object.fromEntries(Object.entries(put).map(([k, x]) => [k, x.value.trim()]))); return true; }, form))) { box.close(); await W.refresh(); W.paint(); }
    } }, h("h2", null, t("book.edit")), ...["title", "author", "description"].map((k) => h("label", null, t(`b.${k}`), put[k])),
      h("div", { class: "columns" }, ...["language", "version", "license", "topic"].map((k) => h("label", null, t(`b.${k}`), put[k]))), h("label", null, t("b.url"), put.url), h("small", null, t("book.license")),
      h("div", { class: "row end" }, h("button", { type: "button", onclick: () => box.close() }, t("cancel")), h("button", { class: "primary" }, t("save"))));
    const box = h("dialog", { class: "edit", "aria-label": t("book.edit"), onclose: () => box.remove() }, form);
    document.body.append(box); box.showModal();
  }

  const chapters = (l, list) => {
    const seen = new Set(W.places[l.id]?.seen), at = W.places[l.id]?.path, q = filter.toLowerCase();
    const found = q ? list.filter((c) => c.path && c.title.toLowerCase().includes(q)) : list;
    return [found.length ? h("ol", { class: "chapters" }, ...found.slice(0, most).map((c) => !c.path ? h("li", { class: "part" }, c.title)
      : h("li", { class: `l${Math.min(c.level, 4)}${seen.has(c.path) ? " seen" : ""}` }, h("button", { class: "plain", "aria-current": c.path === at ? "true" : null, onclick: () => W.read({ library: l.id, path: c.path, title: c.title }) }, h("span", { class: "grow" }, c.title), c.page ? h("small", null, t("page", { n: c.page })) : null)))) : h("p", { class: "muted" }, t("lib.nothing")),
      found.length > most ? h("button", { onclick: () => { most += 400; W.paint(); } }, t("book.more", { n: W.n(found.length - most) })) : null].filter(Boolean);
  };

  W.views.book = async (to) => {
    if (to && to !== id) { id = to; filter = ""; most = 200; }
    const l = W.lib(id);
    if (!l) return W.views.library();
    const own = l.kind !== "zim", busy = W.downloads?.some((d) => d.id === l.id);
    let list = [];
    if (W.works(l) && (own || l.source === "docs")) list = (await W.contents(l.id).catch(() => null))?.chapters ?? [];
    const p = W.places[l.id], some = own || l.source === "docs";
    const parts = h("div", { id: "chapters", class: "stack" }, ...chapters(l, list));
    const fact = (k, v) => (v ? [h("dt", null, t(`b.${k}`)), h("dd", null, v)] : []);
    const again = async (f) => { if (await W.act(async () => (await f()) !== false)) { await W.refresh(); W.paint(); } };
    return h("div", { class: "page wide-page one" },
      h("div", { class: "hero" }, h("div", { class: "stand" }, W.cover(l, "big")),
        h("div", { class: "grow" }, h("small", null, W.kind(l)), h("h1", { tabindex: "-1" }, l.title), W.author(l) ? h("p", { class: "by" }, W.author(l)) : null, W.about(l) ? h("p", null, W.about(l)) : null,
          h("p", { class: "row" }, W.ready(l), W.meter(l)),
          W.works(l) ? null : h("p", { class: "error" }, t(`state.${l.state}`)),
          l.indexing != null && l.indexing < 1 ? h("p", { class: "working", role: "status" }, t("book.indexing", { n: Math.round(l.indexing * 100) })) : null,
          h("div", { class: "row" },
            W.works(l) ? h("button", { class: "primary with-icon", onclick: () => W.open(l) }, W.icon("open"), t(p ? "go.on" : "read")) : l.state === "missing" && !own ? h("button", { class: "primary", onclick: async () => { if (await W.act(() => lib.locate(l.id))) { toast(t("located"), "success"); await W.refresh(); W.paint(); } } }, t("locate")) : null,
            W.works(l) ? h("button", { class: "with-icon", onclick: () => W.go("ask", { library: l.id, question: "" }) }, W.icon("ask"), t("ask")) : null, W.favButton(l), W.groupMenu(l)),
          h("dl", { class: "sheet" }, ...fact("language", W.language(l.language)), ...fact("version", W.version(l)), ...fact("updated", W.updated(l) && W.date(W.updated(l))), ...fact("size", `${W.size(l.bytes)}${l.indexBytes ? ` + ${W.size(l.indexBytes)} ${t("book.index")}` : ""}`), ...fact("has", own ? (l.pages ? t("pages", { n: W.n(l.pages) }) : t(l.articles === 1 ? "one.chapter" : "chapters", { n: W.n(l.articles) })) : l.articles && t("articles", { n: W.n(l.articles) })), ...fact("license", l.license), ...fact("verified", own ? "" : l.verified ? W.date(l.verified) : t("unchecked")), ...fact("url", l.url)),
          l.on === false && W.works(l) ? h("p", { class: "muted" }, t("shelf.off")) : null,
          h("div", { class: "row minor" },
            own ? h("button", { class: "with-icon", onclick: () => W.share([l.id], { title: l.title, author: l.author, language: l.language, description: l.description, version: l.version, license: l.license, url: l.url, topic: l.topic }) }, W.icon("share"), t("share")) : null,
            own ? h("button", { class: "with-icon", onclick: () => edit(l) }, W.icon("edit"), t("book.edit")) : null,
            own ? h("button", { onclick: () => { W.forgetPicture(l.id); again(() => lib.cover(l.id)); } }, t("cover")) : null,
            own && l.cover ? h("button", { onclick: () => { W.forgetPicture(l.id); again(() => lib.cover(l.id, true)); } }, t("cover.none")) : null,
            l.original ? h("button", { onclick: () => W.act(() => lib.open(l.id)) }, t("book.original")) : null,
            l.state === "stale" ? h("button", { title: t("update.to"), onclick: () => W.act(() => lib.update(l.id)) }, t("update")) : null,
            !own && W.works(l) && !busy ? h("button", { onclick: async () => { if ((await W.act(async () => { await lib.check(l.id); return true; }))) toast(t("checking"), "info"); } }, t("check")) : null,
            h("button", { class: "danger", onclick: async () => { if (await W.act(() => lib.remove(l.id))) { await W.refresh(); W.go("library"); } } }, t("remove"))))),
      some && list.length ? h("section", null, h("div", { class: "row" }, h("h2", { class: "grow" }, t("toc")), list.length > 15 ? h("input", { id: "chapter-filter", type: "search", class: "short", value: filter, placeholder: t("book.find"), "aria-label": t("book.find"), oninput: (e) => { filter = e.target.value; parts.replaceChildren(...chapters(l, list)); } }) : null), parts) : null);
  };
})();
