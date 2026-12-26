// Where books come from: what Kiwix offers, what is being downloaded and the space it takes. Nothing is
// downloaded here: Tessera shows the size and the place in its own dialog and the user decides there.
(() => {
  "use strict";
  const { h, toast, confirm } = tessera.ui;
  const lib = tessera.library;
  // `docs`: the manuals of DevDocs. Each one is downloaded on its own.
  const SOURCES = ["docs", "wikipedia", "wikibooks", "wiktionary", "wikivoyage", "wikiversity"];
  // The manuals that go first, and the ones that together are the web documentation of MDN.
  const FIRST = ["python", "rust", "typescript", "git"], WEB = ["javascript", "css", "html", "dom", "http"];
  let seen = [], langs = null, offers = null, code = "", filter = "", busy = false, wrong = null, all = false, source = "docs", asked = false, speed = new Map();
  const act = (...x) => W.act(...x);
  W.downloads = seen;
  const flavour = (f) => (t.has(`f.${f}`) ? t(`f.${f}`) : f);

  /** What is left, from how much came in the last seconds. */
  function left(d) {
    const now = Date.now(), s = speed.get(d.id) ?? { at: now, done: d.done, rate: 0 };
    if (d.done < s.done || !s.done) Object.assign(s, { at: now, done: d.done, rate: 0 }); // finding a server isn't slow downloading
    if (now - s.at > 1500) { const r = ((d.done - s.done) / (now - s.at)) * 1000; Object.assign(s, { rate: s.rate ? s.rate * 0.7 + r * 0.3 : r, at: now, done: d.done }); }
    speed.set(d.id, s);
    if (s.rate < 1) return "";
    const m = (d.bytes - d.done) / s.rate / 60;
    return ` · ${W.size(s.rate)}/s · ${t("left", { t: m < 1 ? "1 min" : m < 90 ? `${Math.ceil(m)} min` : `${W.n(Math.round(m / 6) / 10)} h` })}`;
  }

  function bar(d) {
    const p = d.bytes ? Math.min(100, (d.done / d.bytes) * 100) : 0;
    return h("div", { class: "going", "data-id": d.id },
      h("progress", { max: 100, value: p, "aria-label": `${t(`d.${d.state}`)}: ${d.title}` }),
      h("small", null, h("span", { class: "said" }, `${t(`d.${d.state}`)} · ${W.size(d.done)} / ${W.size(d.bytes)}${d.state === "running" ? left(d) : ""}`)));
  }

  function download(d) {
    const owned = W.lib(d.id);
    return h("li", { class: "book" },
      h("div", { class: "grow" }, h("strong", null, d.title), h("small", null, [W.language(d.language), flavour(d.flavour), d.edition && t("edition", { date: W.date(d.edition) })].filter(Boolean).join(" · ")), bar(d),
        d.state === "failed" ? h("p", { class: "error", role: "alert" }, t(`e.${d.error || "network"}`)) : null),
      owned ? null : h("div", { class: "row" },
        d.state === "running" || d.state === "queued" ? h("button", { onclick: () => act(() => lib.pause(d.id)) }, t("pause")) : null,
        d.state === "paused" || (d.state === "failed" && !["gone", "broken"].includes(d.error)) ? h("button", { class: "primary", onclick: () => act(() => lib.resume(d.id)) }, t("resume")) : null,
        h("button", { class: "plain", onclick: async () => { if (d.done < 1e6 || (await confirm(t("cancel.sure"), { yes: t("cancel.yes"), no: t("close") }))) act(() => lib.cancel(d.id)); } }, t("cancel"))));
  }

  /** Download it, update it, or that it is already here. */
  const get = (o) => o.have && o.have.edition >= o.edition ? h("button", { class: "plain", onclick: () => W.go("book", o.have.id) }, t("have")) : seen.some((d) => d.title === o.title && d.flavour === o.flavour && d.language === o.language) ? h("button", { class: "plain", onclick: () => W.go("downloads") }, t("d.running"))
    : h("button", { "aria-label": `${o.have ? t("update") : t("download")}: ${o.title}${o.flavour ? `, ${flavour(o.flavour)}` : ""}, ${W.size(o.bytes)}`, onclick: () => act(() => (o.have ? lib.update(o.have.id) : lib.add(o.id, code))) }, o.have ? t("update") : t("download"));

  /** The same Wikipedia in its sizes is one row with its choices. */
  function catalog() {
    const groups = new Map();
    for (const o of offers.filter((o) => `${o.title} ${o.name} ${o.summary}`.toLowerCase().includes(filter.toLowerCase()))) groups.set(o.name.replace(/_(maxi|nopic|mini)$/, ""), [...(groups.get(o.name.replace(/_(maxi|nopic|mini)$/, "")) ?? []), o]);
    const list = [...groups.values()], every = (g) => /_all$/.test(g[0].name.replace(/_(maxi|nopic|mini)$/, "")), whole = list.filter(every), topics = list.filter((g) => !every(g)), most = all || filter ? 60 : 8;
    const card = (g) => h("li", { class: "offer" }, h("strong", null, g[0].title), g[0].summary ? h("p", null, g[0].summary) : null,
      ...g.sort((a, b) => b.bytes - a.bytes).map((o) => h("div", { class: "edition" },
        h("div", { class: "grow" }, h("span", null, flavour(o.flavour) || o.title), t.has(`f.${o.flavour}.about`) ? h("small", null, t(`f.${o.flavour}.about`)) : null,
          h("small", null, [t("articles", { n: W.n(o.articles) }), t("edition", { date: W.date(o.edition) }), o.index ? "" : t("titles.only")].filter(Boolean).join(" · "))),
        h("b", { class: "size" }, W.size(o.bytes)),
        get(o))));
    if (!list.length) return h("p", { class: "muted" }, t("shelf.nothing"));
    if (source === "docs") {
      const topic = (g) => g[0].name.split("_").slice(2).join("_").split("~")[0].toLowerCase(), named = (names) => names.map((n) => list.find((g) => topic(g) === n)).filter(Boolean);
      const first = named(FIRST), web = named(WEB), rest = list.filter((g) => ![...FIRST, ...WEB].includes(topic(g))).sort((a, b) => a[0].title.localeCompare(b[0].title));
      const row = (g) => { const o = g[0]; return h("li", { class: "manual" }, W.cover({ ...o, topic: topic(g), kind: "zim", source: "docs", attribution: "" }, "small"), h("div", { class: "grow" }, h("strong", null, o.title), h("small", null, [t("articles", { n: W.n(o.articles) }), t("edition", { date: W.date(o.edition) })].join(" · ")), h("small", null, W.size(o.bytes)), get(o))); };
      const part = (title, list, about) => list.length ? h("section", null, h("h3", null, title), about ? h("p", { class: "muted" }, about) : null, h("ul", { class: "manuals" }, ...list.map(row))) : null;
      return h("div", { class: "stack" }, part(t("docs.first"), first), part("MDN Web Docs", web, t("docs.mdn")), part(t("docs.more"), rest.slice(0, all || filter ? 300 : 12)),
        rest.length > 12 && !all && !filter ? h("div", null, h("button", { onclick: () => { all = true; W.paint(); } }, t("docs.all", { n: rest.length }))) : null, h("p", { class: "muted" }, t("docs.rights")));
    }
    return h("div", { class: "stack" },
      whole.length ? h("ul", { class: "plain-list" }, ...whole.map(card)) : null,
      topics.length ? h("h3", null, t("shelf.topics")) : null, topics.length ? h("ul", { class: "plain-list" }, ...topics.slice(0, most).map(card)) : null,
      topics.length > most ? h("button", { class: "plain", onclick: () => { if (all) return document.querySelector("#offer-filter")?.focus(); all = true; W.paint(); } }, t("shelf.many", { n: topics.length - most })) : null);
  }

  /** Kiwix says "spa" where Tessera says "es". */
  const two = (c) => { try { return new Intl.Locale(c).language; } catch { return c; } };

  /** Without `language`, the one of Tessera if Kiwix has it. */
  async function look(language, fresh = false) {
    const mine = source;
    busy = asked = true; wrong = null; all = false; code = language ?? "";
    W.paint();
    try {
      if (!langs || fresh) { const l = (await lib.offers({ source: mine, fresh })).languages; if (mine !== source) return; langs = l; }
      if (!language) code = language = (langs.find((x) => two(x.code) === tessera.language) ?? langs.find((x) => two(x.code) === "en") ?? langs[0])?.code ?? "";
      const r = await lib.offers({ source: mine, language: language || undefined, fresh });
      if (code !== language || mine !== source) return;
      offers = r.offers; W.catalog = r;
    } catch (e) { if (mine === source) wrong = e; } finally { if (mine === source) { busy = false; if (W.view === "explore") W.paint(); } }
  }

  const choose = (x) => { source = x; langs = offers = null; code = filter = ""; wrong = null; busy = false; if (asked) look(); else W.paint(); };

  W.views.explore = async (to) => {
    if (SOURCES.includes(to) && to !== source) { source = to; langs = offers = null; code = filter = ""; if (asked) queueMicrotask(() => look()); }
    W.downloads = seen = await lib.downloads();
    const names = (langs ?? []).slice().sort((a, b) => (two(b.code) === tessera.language) - (two(a.code) === tessera.language) || (["es", "en"].includes(two(b.code)) - ["es", "en"].includes(two(a.code))) || W.language(a.code).localeCompare(W.language(b.code)));
    return h("div", { class: "page wide-page" },
      h("header", { class: "head" }, h("div", { class: "grow" }, h("h1", { tabindex: "-1" }, t("explore")), h("p", { class: "muted" }, t("explore.about"))), h("button", { class: "with-icon", onclick: () => act(() => tessera.workspace.open("forum")) }, W.icon("share"), t("explore.forum"))),
      h("div", { class: "sources", role: "group", "aria-label": t("explore.sources") }, ...SOURCES.map((k) => h("button", { class: "source", "aria-pressed": String(k === source), onclick: () => k !== source && choose(k) }, h("strong", null, t(`src.${k}`)), h("small", null, t(`about.${k}`))))),
      h("section", { "aria-busy": String(busy) }, h("h2", null, t(`src.${source}`)),
        offers || busy || wrong ? h("div", { class: "row filters" },
          names.length > 1 ? h("label", null, t("shelf.language"), h("select", { id: "offer-language", value: code, onchange: (e) => e.target.value && look(e.target.value) }, code && names.some((l) => l.code === code) ? null : h("option", { value: "" }, t("shelf.pick")), ...names.map((l) => h("option", { value: l.code, selected: l.code === code }, `${W.language(l.code)} (${l.count})`)))) : null,
          h("label", { class: "find" }, t("shelf.filter"), h("input", { id: "offer-filter", type: "search", value: filter, oninput: (e) => { filter = e.target.value; document.querySelector("#offers")?.replaceChildren(catalog()); } })),
          h("button", { disabled: busy, onclick: () => look(code, true).then(() => W.refresh()).then(() => W.view === "explore" && W.paint()) }, t("shelf.fresh"))) : null,
        busy ? h("p", { role: "status", class: "working" }, t("loading")) : wrong ? h("div", null, W.fail(wrong), h("button", { onclick: () => look(code) }, t("retry")))
          : offers ? h("div", { id: "offers" }, catalog()) : h("div", { class: "stack" }, h("p", null, t("shelf.see.how")), h("div", null, h("button", { class: "primary", onclick: () => look() }, t("shelf.see")))),
        !busy && W.catalog?.checked ? h("small", null, t("shelf.checked", { date: W.date(W.catalog.checked) })) : null));
  };

  // ---------- downloads and space ----------
  W.views.downloads = async () => {
    [seen] = await Promise.all([lib.downloads(), W.refresh()]);
    W.downloads = seen;
    const newer = W.libs.filter((l) => l.state === "stale" && !seen.some((d) => d.id === l.id)), making = W.libs.filter((l) => l.indexing != null && l.indexing < 1);
    const total = W.libs.reduce((n, l) => n + l.bytes + (l.indexBytes || 0), 0), big = [...W.libs].sort((a, b) => b.bytes - a.bytes);
    return h("div", { class: "page" }, h("header", { class: "head" }, h("h1", { class: "grow", tabindex: "-1" }, t("downloads")), h("button", { onclick: W.bringZim }, t("shelf.import"))),
      seen.length ? h("ul", { class: "plain-list" }, ...seen.map(download)) : h("p", { class: "muted" }, t("downloads.none")),
      making.length ? h("section", null, h("h2", null, t("downloads.index")), h("ul", { class: "plain-list" }, ...making.map((l) => h("li", { class: "line" }, h("span", { class: "grow" }, l.title), h("progress", { max: 1, value: l.indexing, "aria-label": l.title }))))) : null,
      newer.length ? h("section", null, h("h2", null, t("downloads.newer")), h("ul", { class: "plain-list" }, ...newer.map((l) => h("li", { class: "line" }, h("div", { class: "grow" }, h("strong", null, l.title), h("small", null, t("edition", { date: W.date(l.edition) }))), h("button", { "aria-label": `${t("update")}: ${l.title}`, onclick: () => act(() => lib.update(l.id)) }, t("update")))))) : null,
      h("section", null, h("h2", null, t("space")), h("p", { class: "muted" }, [t("shelf.total", { x: W.size(total) }), W.catalog?.free ? t("shelf.free", { x: W.size(W.catalog.free) }) : ""].filter(Boolean).join(" · ")),
        big.length ? h("ul", { class: "plain-list space" }, ...big.map((l) => h("li", { class: "line" }, h("button", { class: "plain grow", onclick: () => W.go("book", l.id) }, l.title), h("i", { class: "meter", "aria-hidden": "true" }, h("i", { style: { width: `${Math.max(1, (l.bytes / (big[0].bytes || 1)) * 100)}%` } })), h("b", { class: "size" }, W.size(l.bytes + (l.indexBytes || 0))), h("button", { class: "plain", "aria-label": `${t("remove")}: ${l.title}`, onclick: async () => { if (await act(() => lib.remove(l.id))) W.paint(); } }, t("remove"))))) : null));
  };

  tessera.events.on("library", async (m) => {
    if ((m?.id && m.bytes !== undefined) || m?.total !== undefined) {
      const box = document.querySelector(`.going[data-id="${CSS.escape(m.id)}"]`), d = seen.find((x) => x.id === m.id);
      if (box && d) { d.done = m.done; box.replaceWith(bar(d)); return; }
      if (W.view !== "downloads") return;
    }
    if (m?.error) toast(t(t.has(`e.${m.error}`) ? `e.${m.error}` : "d.failed"), "error");
    const before = W.usable().length;
    await W.refresh().catch(() => {});
    W.downloads = seen = await lib.downloads().catch(() => seen);
    if (offers && !busy) await lib.offers({ source, language: code }).then((r) => { offers = r.offers; W.catalog = r; }).catch(() => {});
    W.bar();
    // What the user is writing isn't taken away.
    if (["explore", "downloads"].includes(W.view) || (W.view === "book" && !document.querySelector("dialog[open], .menu[open]")) || (["home", "library", "downloaded"].includes(W.view) && before !== W.usable().length)) W.paint();
  });
})();
