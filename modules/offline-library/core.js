// What every part shares: the state that is kept, how things are written, and small pieces of interface.
globalThis.W = (() => {
  "use strict";
  const { h } = tessera.ui;
  const LOOK = { size: 17, width: 68, line: 1.65, font: "sans", paper: "auto", pictures: true };
  const W = { libs: [], tabs: [], tab: -1, marks: [], past: [], look: { ...LOOK }, view: "home", context: "normal", catalog: null, views: {} };

  const NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4.500 4.500", home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", shelf: "M5 4v16M9.500 4v16M14 5l4.500 15", ask: "M4 5h16v11H11l-4 4v-4H4zM9 9h6M9 12h4", mark: "M6 4h12v16l-6-4.500L6 20z", x: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14",
    look: "M3 19 9 5l6 14M5 14.500h8M16 19l3-8 3 8M17 16.500h4", focus: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", spark: "M12 3c1 5 3.500 7.500 8.500 9-5 1.500-7.500 4-8.500 9-1-5-3.500-7.500-8.500-9 5-1.500 7.500-4 8.500-9z", back: "M15 5l-7 7 7 7", clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4v4.500l3 2", down: "M12 4v12m-5-5 5 5 5-5M5 20h14",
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
  W.lib = (id) => W.libs.find((l) => l.id === id);
  W.works = (l) => l.state === "ready" || l.state === "stale";
  W.usable = () => W.libs.filter(W.works);

  // ---------- what is kept ----------
  const KEEP = ["tabs", "tab", "marks", "past", "look", "context"];
  W.load = async () => {
    const s = await tessera.storage.get("reader", {}).catch(() => ({}));
    for (const k of KEEP) if (s?.[k] !== undefined) W[k] = k === "look" ? { ...LOOK, ...s.look } : s[k];
    if (!W.tabs[W.tab]) W.tab = W.tabs.length - 1;
  };
  let wait = 0;
  W.save = () => { clearTimeout(wait); wait = setTimeout(W.saveNow, 400); };
  W.saveNow = () => { clearTimeout(wait); return tessera.storage.set("reader", Object.fromEntries(KEEP.map((k) => [k, W[k]]))).catch(() => {}); };
  W.refresh = async () => { W.libs = await tessera.library.list(); return W.libs; };
  const same = (a, b) => a.library === b.library && a.path === b.path;
  W.marked = (p) => W.marks.some((m) => same(m, p));
  W.toggleMark = (p) => { W.marks = W.marked(p) ? W.marks.filter((m) => !same(m, p)) : [{ library: p.library, path: p.path, title: p.title }, ...W.marks].slice(0, 500); W.save(); };
  W.visited = (p) => { W.past = [{ library: p.library, path: p.path, title: p.title, at: Date.now() }, ...W.past.filter((x) => !same(x, p))].slice(0, 200); W.save(); };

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
  W.credit = (p) => [p.attribution, p.license, p.edition && t("edition", { date: W.date(p.edition) })].filter(Boolean).join(" · ");
  // The notes don't come in the text, so their heading would be left with nothing under it.
  W.markdown = (p, body) => `# ${p.title}\n\n${body.trim().replace(/(\n+#{2,6} [^\n]*)+$/, "")}\n\n---\n\n${t(p.license ? "licence" : "licence.none", { who: p.attribution, licence: p.license })}${p.url ? ` ${t("licence.where")} ${p.url}` : ""}\n\n${t("offline", { edition: t("edition", { date: W.date(p.edition) }) })}\n`;
  W.file = (title) => title.replace(/[\\/:*?"<>|#^[\]\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "").slice(0, 90) || "Wikipedia";
  return W;
})();
