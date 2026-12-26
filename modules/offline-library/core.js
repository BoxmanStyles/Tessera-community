// What every part shares: the state that is kept, how things are written, and small pieces of interface.
globalThis.W = (() => {
  "use strict";
  const { h } = tessera.ui;
  const LOOK = { size: 17, width: 68, line: 1.65, font: "sans", paper: "auto", pictures: true };
  const W = { libs: [], tabs: [], tab: -1, marks: [], past: [], look: { ...LOOK }, view: "home", context: "normal", catalog: null, views: {}, favs: [], groups: [], places: {}, shelf: "shelf", sort: "recent" };

  const NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4.500 4.500", home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", shelf: "M5 4v16M9.500 4v16M14 5l4.500 15", ask: "M4 5h16v11H11l-4 4v-4H4zM9 9h6M9 12h4", mark: "M6 4h12v16l-6-4.500L6 20z", x: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14",
    look: "M3 19 9 5l6 14M5 14.500h8M16 19l3-8 3 8M17 16.500h4", focus: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", spark: "M12 3c1 5 3.500 7.500 8.500 9-5 1.500-7.500 4-8.500 9-1-5-3.500-7.500-8.500-9 5-1.500 7.500-4 8.500-9z", back: "M15 5l-7 7 7 7", clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4v4.500l3 2", down: "M12 4v12m-5-5 5 5 5-5M5 20h14",
    heart: "M12 20C5 15 3.500 11.500 3.500 8.800A4.300 4.300 0 0 1 12 7.500a4.300 4.300 0 0 1 8.500 1.300C20.500 11.500 19 15 12 20z", compass: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zm3.500 5-2 5-5 2 2-5z", disk: "M4 5h16v14H4zM4 14h16M16.500 16.500h.01", open: "M12 7c-2-2-5-2.500-8-2.500V18c3 0 6 .5 8 2.500 2-2 5-2.500 8-2.500V4.500C17 4.500 14 5 12 7zm0 0v13.500", folder: "M4 6h6l2 2.500h8V19H4z", file: "M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 15.500h6", gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400", grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", menu: "M4 7h16M4 12h16M4 17h16", share: "M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7", more: "M6 12h.01M12 12h.01M18 12h.01", next: "M9 5l7 7-7 7", edit: "M5 19l1-4L16 5l3 3L9 18z",
  };
  W.icon = (name) => {
    const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v);
    p.setAttribute("d", ICONS[name]); s.append(p); return s;
  };
  /** A button with an icon. Without `text` its name is read, and seen when pointing at it. */
  W.tool = (icon, label, onclick, { text = false, on, cls = "" } = {}) => h("button", { class: `tool ${cls}`, type: "button", onclick, title: text ? null : label, "aria-label": text ? null : label, "aria-pressed": on == null ? null : String(on) }, W.icon(icon), text ? h("span", null, label) : null);
  W.fail = (e, box) => { const p = h("p", { class: "error", role: "alert" }, W.why(e)); if (box) box.append(p); return p; };
  W.why = (e) => (e?.code === "permission" && !tessera.can("library") ? t("x.library") : e?.code === "busy" ? t("x.busy") : e?.message || String(e));

  const lang = () => (tessera.language === "es" ? "es" : "en");
  W.n = (x) => Number(x || 0).toLocaleString(lang());
  W.size = (b) => { const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return `${b.toLocaleString(lang(), { maximumFractionDigits: i > 2 ? 1 : 0 })} ${u[i]}`; };
  W.date = (d) => { const x = typeof d === "number" ? new Date(d) : new Date(`${String(d).slice(0, 10).padEnd(10, "-01")}T12:00:00`); return isNaN(+x) ? String(d) : x.toLocaleDateString(lang(), { year: "numeric", month: "long", day: "numeric" }); };
  W.language = (c) => { try { const n = new Intl.DisplayNames([lang()], { type: "language" }).of(c); return n[0].toUpperCase() + n.slice(1); } catch { return c; } };
  // ---------- what a book is ----------
  /** Encyclopedia, manual, PDF… in a word or two. */
  W.kind = (l) => t(`k.${l.kind === "zim" ? l.source || "zim" : l.kind === "package" ? "package" : t.has(`k.${l.type}`) ? l.type : "document"}`);
  W.author = (l) => l.author || String(l.attribution ?? "").split(" · ")[0].replace(/^©\s*[\d–-]*,?\s*/, "") || "";
  W.about = (l) => l.description || (l.kind === "zim" && t.has(`about.${l.source}`) ? t(`about.${l.source}`) : "");
  W.version = (l) => l.version || l.release || "";
  W.updated = (l) => l.updated || l.edition || "";
  /** The ones of Kiwix and the ones of Forum were downloaded; the others are the user's. */
  W.mine = (l) => l.kind !== "zim" && !String(l.from).startsWith("forum");
  /** How much was read: of a document, how far; of a manual, how many of its pages; of an encyclopedia, only how many articles. */
  W.progress = (l) => {
    const p = W.places[l.id];
    if (!p) return null;
    if (l.kind !== "zim") return { ratio: p.ratio || 0, said: t("p.read", { n: Math.round((p.ratio || 0) * 100) }) };
    const n = p.seen?.length || 0;
    if (l.source === "docs" && l.articles) return { ratio: Math.min(1, n / l.articles), said: t("p.pages", { n: W.n(n), m: W.n(l.articles) }) };
    return n ? { ratio: null, said: t(n === 1 ? "p.article" : "p.articles", { n: W.n(n) }) } : null;
  };
  /** The version of a book, or the day of an edition. */
  W.edition = (l, v) => (/^\d{4}-\d\d/.test(v ?? "") ? t(l?.kind === "zim" ? "edition" : "of.date", { date: W.date(v) }) : v ? t("version", { x: v }) : "");
  W.group = (id) => W.groups.find((g) => g.id === id);
  W.inGroup = (g) => g.ids.map(W.lib).filter(Boolean);
  W.toggleFav = (id) => { W.favs = W.favs.includes(id) ? W.favs.filter((x) => x !== id) : [id, ...W.favs]; W.save(); };
  W.sorted = (list) => {
    const by = { recent: (a, b) => (W.places[b.id]?.at || b.added || 0) - (W.places[a.id]?.at || a.added || 0), title: (a, b) => a.title.localeCompare(b.title, lang()), size: (a, b) => b.bytes - a.bytes, date: (a, b) => W.updated(b).localeCompare(W.updated(a)) }[W.sort];
    return [...list].sort((a, b) => by(a, b) || a.title.localeCompare(b.title, lang()));
  };
  const kept = new Map();
  /** The chapters of a book, once. An encyclopedia has none. */
  W.contents = (id) => { if (!kept.has(id)) kept.set(id, tessera.library.contents(id).catch((e) => { kept.delete(id); throw e; })); return kept.get(id); };

  W.lib = (id) => W.libs.find((l) => l.id === id);
  W.works = (l) => l.state === "ready" || l.state === "stale";
  W.usable = () => W.libs.filter(W.works);

  // ---------- what is kept ----------
  const KEEP = ["tabs", "tab", "marks", "past", "look", "context", "favs", "groups", "places", "shelf", "sort"];
  W.load = async () => {
    const s = await tessera.storage.get("reader", {}).catch(() => ({}));
    for (const k of KEEP) if (s?.[k] !== undefined) W[k] = k === "look" ? { ...LOOK, ...s.look } : s[k];
    if (!W.tabs[W.tab]) W.tab = W.tabs.length - 1;
    // Version 1 kept the articles read, and not where each book was left.
    if (!s?.places) for (const x of W.past) W.places[x.library] ??= { path: x.path, title: x.title, at: x.at, seen: [], ratio: 0 };
  };
  let wait = 0;
  W.save = () => { clearTimeout(wait); wait = setTimeout(W.saveNow, 400); };
  W.saveNow = () => { clearTimeout(wait); return tessera.storage.set("reader", Object.fromEntries(KEEP.map((k) => [k, W[k]]))).catch(() => {}); };
  // An answer never takes the place of one that was asked for later.
  let asked = 0, last = 0;
  W.refresh = async () => { const mine = ++asked; kept.clear(); const l = await tessera.library.list(); if (mine > last) { last = mine; W.libs = l; } return W.libs; };
  const same = (a, b) => a.library === b.library && a.path === b.path;
  W.marked = (p) => W.marks.some((m) => same(m, p));
  W.toggleMark = (p) => { W.marks = W.marked(p) ? W.marks.filter((m) => !same(m, p)) : [{ library: p.library, path: p.path, title: p.title }, ...W.marks].slice(0, 500); W.save(); };
  W.visited = (p) => { W.past = [{ library: p.library, path: p.path, title: p.title, at: Date.now() }, ...W.past.filter((x) => !same(x, p))].slice(0, 200); W.save(); };

  /** Where a book is left. `n` of `m`: its chapter, when it has them. */
  W.placed = (p, ratio, n, m) => {
    const x = (W.places[p.library] ??= { seen: [] });
    Object.assign(x, { path: p.path, title: p.title, at: Date.now() });
    if (n >= 0 && m) x.ratio = Math.min(1, (n + Math.min(1, ratio)) / m);
    if (!x.seen.includes(p.path)) x.seen = [p.path, ...x.seen].slice(0, 2000);
    W.save();
  };

  /** Text of a model as elements: headings, lists, bold, tables. Never as HTML. `cite`: what a [2] becomes. */
  W.prose = (text, cite) => {
    const line = (s) => {
      const out = [];
      let last = 0;
      for (const m of s.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g)) {
        out.push(s.slice(last, m.index));
        if (m[1]) out.push(h("strong", null, ...line(m[1])));
        else if (m[2]) out.push(h("code", null, m[2]));
        else { const c = cite ? m[3].split(",").map((x) => cite(+x)).filter(Boolean) : [m[0]]; out.push(...c); }
        last = m.index + m[0].length;
      }
      out.push(s.slice(last));
      return out;
    };
    const box = h("div", { class: "prose" });
    let list = null, table = null, para = [];
    const flush = () => { if (para.length) box.append(h("p", null, ...line(para.join(" ")))); para = []; };
    for (const raw of String(text).split("\n")) {
      const l = raw.trim();
      let m;
      if ((m = /^\|(.+)\|$/.exec(l))) {
        flush(); list = null;
        if (/^[\s|:-]+$/.test(m[1])) continue;
        const first = !table;
        if (first) box.append(h("div", { class: "wide" }, (table = h("table"))));
        table.append(h("tr", null, ...m[1].split("|").map((c) => h(first ? "th" : "td", null, ...line(c.trim())))));
        continue;
      }
      table = null;
      if ((m = /^#{1,6}\s+(.*)/.exec(l))) { flush(); list = null; box.append(h("h3", null, ...line(m[1]))); }
      else if ((m = /^(?:[-*•]|(\d+)[.)])\s+(.*)/.exec(l))) { flush(); const tag = m[1] ? "OL" : "UL"; if (list?.tagName !== tag) box.append((list = h(tag))); list.append(h("li", null, ...line(m[2]))); }
      else if (!l) { flush(); list = null; }
      else { list = null; para.push(l); }
    }
    flush();
    return box;
  };

  /** Who wrote it and which edition, to go with every copy of an article. */
  W.credit = (p) => [p.attribution, p.license, p.page && t("page", { n: p.page }), W.edition(W.lib(p.library), p.edition)].filter(Boolean).join(" · ");
  // The notes don't come in the text, so their heading would be left with nothing under it.
  W.rights = (p) => (p.license ? t(p.attribution ? "licence" : "licence.only", { who: p.attribution, licence: p.license }) : p.attribution ? t("licence.who", { who: p.attribution }) : t("licence.none"));
  /** The licence of Wikipedia asks to say where its authors are. */
  W.where = (p) => t(/^wiki|^wiktionary/.test(W.lib(p.library)?.source ?? "") ? "licence.where" : "licence.original");
  W.markdown = (p, body) => `# ${p.title}\n\n${body.trim().replace(/(\n+#{2,6} [^\n]*)+$/, "")}\n\n---\n\n${W.rights(p)}${p.url ? ` ${W.where(p)} ${p.url}` : ""}\n\n${t("offline", { edition: W.edition(W.lib(p.library), p.edition) })}\n`;
  W.file = (title) => title.replace(/[\\/:*?"<>|#^[\]\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "").slice(0, 90) || "Documento";
  return W;
})();
