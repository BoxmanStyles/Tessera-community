// The library: what is on this computer, what is being downloaded and what Kiwix offers. Nothing is
// downloaded here: Tessera shows the size and the place in its own dialog and the user decides there.
(() => {
  "use strict";
  const { h, toast, confirm } = tessera.ui;
  const lib = tessera.library;
  let seen = null, langs = null, offers = null, code = "", filter = "", busy = false, wrong = null, all = false, speed = new Map();

  const act = async (f, box) => { try { return await f(); } catch (e) { if (e?.code !== "cancelled") { toast(W.why(e), "error"); if (box) W.fail(e, box); } return null; } };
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

  function book(l) {
    const newer = l.state === "stale", going = seen.find((d) => d.id === l.id);
    const facts = [W.language(l.language), l.flavour && flavour(l.flavour), l.articles ? t("articles", { n: W.n(l.articles) }) : "", W.size(l.bytes), l.edition && t("edition", { date: W.date(l.edition) })].filter(Boolean).join(" · ");
    return h("li", { class: "book" },
      h("div", { class: "grow" }, h("strong", null, l.title), h("small", null, facts),
        h("small", null, [l.imported ? t("yours") : "", l.index ? "" : t("titles.only"), l.verified ? t("checked.on", { date: W.date(l.verified) }) : t("unchecked")].filter(Boolean).join(" · ")),
        W.works(l) ? null : h("p", { class: "error" }, t(`state.${l.state}`)),
        l.on === false && W.works(l) ? h("small", null, t("shelf.off")) : null,
        going ? bar(going) : null),
      h("div", { class: "row" },
        W.works(l) ? h("button", { class: "primary", "aria-label": `${t("read")}: ${l.title}`, onclick: () => W.read({ library: l.id, path: "" }) }, t("read")) : l.state === "missing" ? h("button", { class: "primary", onclick: async () => { if (await act(() => lib.locate(l.id))) toast(t("located"), "success"); } }, t("locate")) : null,
        newer ? h("button", { title: t("update.to"), onclick: () => act(() => lib.update(l.id)) }, t("update")) : null,
        W.works(l) && !going ? h("button", { class: "plain", onclick: () => act(() => lib.check(l.id)) }, t("check")) : null,
        h("button", { class: "plain", "aria-label": `${t("remove")}: ${l.title}`, onclick: () => act(() => lib.remove(l.id)) }, t("remove"))));
  }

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
        o.have && o.have.edition >= o.edition ? h("span", { class: "muted" }, t("have")) : seen.some((d) => d.title === o.title && d.flavour === o.flavour && d.language === o.language) ? h("span", { class: "muted" }, t("d.running"))
          : h("button", { "aria-label": `${o.have ? t("update") : t("download")}: ${o.title}, ${flavour(o.flavour)}, ${W.size(o.bytes)}`, onclick: () => act(() => (o.have ? lib.update(o.have.id) : lib.add(o.id, code))) }, o.have ? t("update") : t("download")))));
    if (!list.length) return h("p", { class: "muted" }, t("shelf.nothing"));
    return h("div", { class: "stack" },
      whole.length ? h("ul", { class: "plain-list" }, ...whole.map(card)) : null,
      topics.length ? h("h3", null, t("shelf.topics")) : null, topics.length ? h("ul", { class: "plain-list" }, ...topics.slice(0, most).map(card)) : null,
      topics.length > most ? h("button", { class: "plain", onclick: () => { if (all) return document.querySelector("#offer-filter")?.focus(); all = true; W.paint(); } }, t("shelf.many", { n: topics.length - most })) : null);
  }

  /** Kiwix says "spa" where Tessera says "es". */
  const two = (c) => { try { return new Intl.Locale(c).language; } catch { return c; } };

  /** Without `language`, the one of Tessera if Kiwix has it. */
  async function look(language, fresh = false) {
    busy = true; wrong = null; all = false; code = language ?? "";
    W.paint();
    try {
      if (!langs || fresh) langs = (await lib.offers({ fresh })).languages;
      if (!language) code = language = (langs.find((x) => two(x.code) === tessera.language) ?? langs.find((x) => two(x.code) === "en") ?? langs[0])?.code ?? "";
      const r = await lib.offers({ language: language || undefined, fresh });
      if (code !== language) return;
      offers = r.offers; W.catalog = r;
    } catch (e) { wrong = e; } finally { busy = false; if (W.view === "shelf") W.paint(); }
  }

  W.views.shelf = async () => {
    [seen] = await Promise.all([lib.downloads(), W.refresh()]);
    const loose = seen.filter((d) => !W.lib(d.id)), total = W.libs.reduce((n, l) => n + l.bytes, 0);
    const names = (langs ?? []).slice().sort((a, b) => (two(b.code) === tessera.language) - (two(a.code) === tessera.language) || (["es", "en"].includes(two(b.code)) - ["es", "en"].includes(two(a.code))) || W.language(a.code).localeCompare(W.language(b.code)));
    return h("div", { class: "page" },
      h("header", { class: "row" }, h("h1", { class: "grow", tabindex: "-1" }, t("shelf")), h("button", { onclick: async () => { if (await act(() => lib.add())) toast(t("added"), "success"); } }, t("shelf.import"))),
      h("section", null, h("h2", null, t("shelf.have")),
        W.libs.length || loose.length ? h("ul", { class: "plain-list" }, ...loose.map(download), ...W.libs.map(book)) : h("p", { class: "muted" }, t("shelf.none")),
        h("small", null, [total ? t("shelf.total", { x: W.size(total) }) : "", W.catalog?.free ? t("shelf.free", { x: W.size(W.catalog.free) }) : ""].filter(Boolean).join(" · "))),
      h("section", { "aria-busy": String(busy) }, h("h2", null, t("shelf.get")),
        offers || busy || wrong ? h("div", { class: "row filters" },
          h("label", null, t("shelf.language"), h("select", { id: "offer-language", value: code, onchange: (e) => e.target.value && look(e.target.value) }, code && names.some((l) => l.code === code) ? null : h("option", { value: "" }, t("shelf.pick")), ...names.map((l) => h("option", { value: l.code, selected: l.code === code }, `${W.language(l.code)} (${l.count})`)))),
          h("label", { class: "grow" }, t("shelf.filter"), h("input", { id: "offer-filter", type: "search", value: filter, oninput: (e) => { filter = e.target.value; document.querySelector("#offers")?.replaceChildren(catalog()); } })),
          h("button", { disabled: busy, onclick: () => look(code, true).then(() => W.refresh()).then(() => W.view === "shelf" && W.paint()) }, t("shelf.fresh"))) : null,
        busy ? h("p", { role: "status" }, t("loading")) : wrong ? h("div", null, W.fail(wrong), h("button", { onclick: () => look(code) }, t("retry")))
          : offers ? h("div", { id: "offers" }, catalog()) : h("div", { class: "stack" }, h("p", null, t("shelf.see.how")), h("div", null, h("button", { class: "primary", onclick: () => look() }, t("shelf.see")))),
        !busy && W.catalog?.checked ? h("small", null, t("shelf.checked", { date: W.date(W.catalog.checked) })) : null));
  };

  tessera.events.on("library", async (m) => {
    if (m?.id && m.bytes !== undefined || m?.total !== undefined) {
      const box = document.querySelector(`.going[data-id="${CSS.escape(m.id)}"]`), d = seen?.find((x) => x.id === m.id);
      if (box && d) { d.done = m.done; box.replaceWith(bar(d)); return; }
      if (W.view !== "shelf") return;
    }
    if (m?.error) toast(t(t.has(`e.${m.error}`) ? `e.${m.error}` : "d.failed"), "error");
    const before = W.usable().length;
    await W.refresh().catch(() => {});
    if (offers && W.view === "shelf" && !busy) lib.offers({ language: code }).then((r) => { offers = r.offers; W.catalog = r; W.paint(); }).catch(() => W.paint());
    else if (W.view === "shelf" || (W.view === "home" && before !== W.usable().length)) W.paint();
  });
})();
