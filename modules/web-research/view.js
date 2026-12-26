// The pieces of the screen: icons, the text of an answer and its sources. Text is never read as HTML.
globalThis.View = (() => {
  "use strict";
  const { h, toast } = tessera.ui;
  const NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    plus: "M12 5v14M5 12h14", menu: "M4 7h16M4 12h10M4 17h16", x: "M6 6l12 12M18 6L6 18", folder: "M4 6h6l2 2h8v11H4z", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4.500 4.500", copy: "M9 9h11v11H9zM5 15H4V4h11v1", more: "M5 12h.01M12 12h.01M19 12h.01", key: "M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm3 1 8-8m-3 3 3 3",
  };
  const icon = (name) => {
    const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor", "stroke-width": name === "more" ? 2.6 : 1.7, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v);
    p.setAttribute("d", ICONS[name]); s.append(p); return s;
  };
  /** A button of only an icon: its name is read, and seen when pointing at it. */
  const tool = (name, label, onclick, props = {}) => h("button", { class: "plain tool", type: "button", title: label, "aria-label": label, onclick, ...props }, icon(name));

  async function copy(text, near) {
    try { await navigator.clipboard.writeText(text); } catch {
      const x = near ?? h("textarea", { value: text, class: "away" });
      if (!near) document.body.append(x);
      x.select(); const ok = document.execCommand("copy"); if (!near) x.remove();
      if (!ok) return toast(t("nocopy"), "error");
    }
    toast(t("copied"), "success");
  }
  /** A dialog with one thing to write. Gives the text, or `null`. */
  const ask = (label, value = "") => new Promise((done) => {
    const input = h("input", { value, maxLength: 120, onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); box.close("yes"); } } });
    const box = h("dialog", { onclose: () => { box.remove(); done(box.returnValue === "yes" && input.value.trim() ? input.value.trim() : null); } },
      h("label", null, label, input), h("div", { class: "row end gap" }, h("button", { onclick: () => box.close("no") }, t("cancel")), h("button", { class: "primary", onclick: () => box.close("yes") }, t("save"))));
    document.body.append(box); box.showModal(); input.select();
  });

  // ---------- the text of an answer ----------
  function inline(text, cite) {
    const out = []; let last = 0;
    for (const m of text.matchAll(/`([^`]+)`|\*\*(.+?)\*\*|(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])|\[([^\]]+)\]\((https?:[^)\s]+)\)|\s?((?:\[\d{1,3}\])+)|<br\s*\/?>/g)) {
      out.push(text.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[1]) out.push(h("code", null, m[1]));
      else if (m[2]) out.push(h("strong", null, inline(m[2], cite)));
      else if (m[3]) out.push(h("em", null, inline(m[3], cite)));
      // A module can't open sites: the address is shown, and copied with the text.
      else if (m[4]) out.push(h("span", { class: "link", title: m[5] }, m[4]));
      else if (m[6]) out.push(h("span", { class: "cites" }, [...m[6].matchAll(/\d+/g)].map((n) => cite?.(+n[0]) ?? `[${n[0]}]`)));
      else out.push(h("br"));
    }
    out.push(text.slice(last));
    return out;
  }
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  function prose(text, cite) {
    const box = h("div", { class: "prose" }), lines = text.split("\n"), put = (s) => inline(s, cite);
    let para = [], stack = [];
    const flush = () => { if (para.length) box.append(h("p", null, put(para.join(" ")))); para = []; };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], s = l.trim();
      let m;
      if (/^```/.test(s)) { flush(); stack = []; const code = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]); box.append(h("pre", { tabindex: "0" }, h("code", null, code.join("\n")))); }
      else if (/^\|/.test(s) && /^\|?[\s:|-]+$/.test(lines[i + 1]?.trim() || "x")) {
        flush(); stack = [];
        const rows = []; const head = cells(s); i++;
        while (/^\s*\|/.test(lines[i + 1] ?? "")) rows.push(cells(lines[++i]));
        box.append(h("div", { class: "wide", tabindex: "0" }, h("table", null, h("thead", null, h("tr", null, head.map((c) => h("th", null, put(c))))), h("tbody", null, rows.map((r) => h("tr", null, r.map((c, k) => h(k ? "td" : "th", null, put(c)))))))));
      }
      else if ((m = /^#{1,6}\s+(.*)/.exec(s))) { flush(); stack = []; box.append(h(s.startsWith("### ") || s.startsWith("####") ? "h4" : "h3", null, put(m[1]))); }
      else if (/^([-*_]\s*){3,}$/.test(s)) { flush(); stack = []; box.append(h("hr")); }
      else if ((m = /^(\s*)(?:[-*+•]|(\d+)[.)])\s+(.*)/.exec(l))) {
        flush();
        const deep = m[1].length;
        while (stack.length && deep < stack.at(-1).deep) stack.pop();
        if (!stack.length || deep > stack.at(-1).deep) { const el = m[2] ? h("ol", { start: +m[2] }) : h("ul"); (stack.at(-1)?.item ?? box).append(el); stack.push({ deep, el, item: null }); }
        stack.at(-1).el.append((stack.at(-1).item = h("li", null, put(m[3]))));
      }
      else if (!s) { flush(); if (!/^\s*(?:[-*+•]|\d+[.)])\s/.test(lines[i + 1] ?? "")) stack = []; }
      else if (stack.length && /^\s/.test(l)) stack.at(-1).item.append(" ", ...put(s));
      else { stack = []; para.push(s.replace(/^>\s?/, "")); }
    }
    flush();
    return box;
  }

  // ---------- the sources ----------
  const source = (s, key) => h("li", { id: key ? `src-${key}-${s.n}` : null, tabindex: "-1" },
    h("span", { class: "n" }, String(s.n)),
    h("div", { class: "grow" },
      h("small", null, [Answer.site(s.url), s.date ? Research.date(`${s.date}T12:00:00`, "short") || s.date : t("src.nodate")].join(" · ")),
      h("strong", null, s.title),
      s.snippet ? h("details", null, h("summary", null, t("src.excerpt")), h("p", null, s.snippet)) : null),
    tool("copy", `${t("src.address")}: ${s.url}`, () => copy(s.url)));
  function sources(one) {
    const cited = one.sources.filter((s) => s.cited), rest = one.sources.filter((s) => !s.cited);
    if (!one.sources.length) return h("aside", { class: "sources" }, h("h3", null, t("sources")), h("p", { class: "warn" }, t("src.none")));
    return h("aside", { class: "sources", "aria-label": t("sources") },
      h("h3", null, t("sources")),
      cited.length ? h("ol", null, cited.map((s) => source(s, one.id))) : h("p", { class: "warn" }, t("src.nocite")),
      one.lost ? h("p", { class: "warn" }, t("src.lost", { n: one.lost })) : null,
      rest.length ? h("details", { class: "rest", open: !cited.length }, h("summary", null, `${t("src.read")} (${rest.length})`), h("ol", null, rest.map((s) => source(s, one.id)))) : null);
  }
  /** What a [2] of the text is: it goes to its source and marks it. */
  const citer = (one) => (n) => {
    const s = one.sources.find((x) => x.n === n);
    return s && h("button", { class: "cite", type: "button", title: `${s.title}\n${Answer.site(s.url)}`, "aria-label": t("src.see", { n, x: s.title }), onclick: () => {
      const li = document.getElementById(`src-${one.id}-${n}`); if (!li) return;
      document.querySelectorAll(".sources .on").forEach((x) => x.classList.remove("on"));
      li.classList.add("on"); li.querySelector("details")?.setAttribute("open", ""); li.scrollIntoView({ block: "nearest" }); li.focus({ preventScroll: true });
    } }, String(n));
  };
  return { icon, tool, copy, ask, prose, sources, source, citer };
})();
