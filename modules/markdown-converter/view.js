// Markdown on the screen. It makes elements, never HTML from text, so a document can't bring code.
globalThis.View = (() => {
  "use strict";
  const { h } = tessera.ui;

  function inline(text) {
    const out = []; let rest = text, plain = "";
    const flush = () => { if (plain) out.push(plain); plain = ""; };
    const rules = [
      [/^\\([\\`*[\]_<#>+|.)(-])/, (m) => m[1]],
      [/^(`+)([\s\S]*?[^`])\1(?!`)/, (m) => h("code", null, m[2])],
      [/^\*\*(?=\S)([\s\S]*?\S)\*\*/, (m) => h("strong", null, inline(m[1]))],
      [/^\*(?=[^\s*])([\s\S]*?[^\s*\\])\*(?!\*)/, (m) => h("em", null, inline(m[1]))],
      [/^<(sup|sub)>([^<]*)<\/\1>/, (m) => h(m[1], null, m[2])],
      [/^<br\s*\/?>/, () => h("br")],
      // A module can't open sites: the address is shown, and copied with the text.
      [/^\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)\)/, (m) => h("span", { class: "link", title: m[2] }, inline(m[1]))],
      [/^<((?:https?:|mailto:)[^>\s]+)>/, (m) => h("span", { class: "link" }, m[1])],
    ];
    outer: while (rest) {
      for (const [re, make] of rules) { const m = re.exec(rest); if (m) { const x = make(m); if (typeof x === "string") plain += x; else { flush(); out.push(x); } rest = rest.slice(m[0].length); continue outer; } }
      const n = Math.max(1, rest.slice(1).search(/[\\`*<[]/) + 1 || rest.length);
      plain += rest.slice(0, n); rest = rest.slice(n);
    }
    flush();
    return out;
  }

  function list(lines) {
    const roots = [], stack = [];
    for (const l of lines) {
      const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
      if (!m) { stack.at(-1)?.item.append(" ", ...inline(l.trim())); continue; }
      const deep = m[1].length;
      while (stack.length && deep < stack.at(-1).deep) stack.pop();
      if (!stack.length || deep > stack.at(-1).deep) {
        const el = /\d/.test(m[2]) ? h("ol", { start: parseInt(m[2]) }) : h("ul");
        (stack.at(-1)?.item ?? { append: (x) => roots.push(x) }).append(el);
        stack.push({ deep, el, item: null });
      }
      stack.at(-1).el.append((stack.at(-1).item = h("li", null, inline(m[3]))));
    }
    return roots;
  }

  const row = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
  function block(b) {
    const lines = b.text.split("\n");
    if (b.level) return h("h" + b.level, null, inline(lines[0].replace(/^#+ +/, "")));
    if (/^\s{0,3}(`{3,}|~{3,})/.test(lines[0])) return h("pre", { tabindex: "0" }, h("code", null, lines.slice(1, -1).join("\n")));
    if (/^\|/.test(lines[0]) && /^\|[\s:|-]+\|$/.test(lines[1] ?? "")) return h("div", { class: "scroll", tabindex: "0" }, h("table", null, h("thead", null, h("tr", null, row(lines[0]).map((c) => h("th", null, inline(c))))), h("tbody", null, lines.slice(2).map((l) => h("tr", null, row(l).map((c) => h("td", null, inline(c))))))));
    if (/^\s*([-*+]|\d+[.)])\s+/.test(lines[0])) return h("div", { class: "list" }, list(lines));
    if (/^> ?/.test(lines[0])) return h("blockquote", null, Markdown.blocks(lines.map((l) => l.replace(/^> ?/, "")).join("\n")).map(block));
    if (/^<!--/.test(b.text)) { const end = b.text.indexOf("-->"); return h("div", null, h("p", { class: "mark" }, b.text.slice(4, end).trim()), b.text.slice(end + 3).trim() ? Markdown.blocks(b.text.slice(end + 3)).map(block) : null); }
    if (/^([-*_]\s*){3,}$/.test(b.text)) return h("hr");
    return h("p", null, inline(b.text.replace(/\n/g, " ")));
  }

  /** The preview, with a line where each page begins. `most` blocks at a time: a long document doesn't stop the screen. */
  function render(into, md, { pageName, most = 400 }) {
    const all = Markdown.blocks(md); let i = 0, page = 0;
    into.replaceChildren();
    const more = () => {
      const some = document.createDocumentFragment();
      for (const end = Math.min(all.length, i + most); i < end; i++) {
        const b = all[i];
        if (b.page && b.page !== page) { page = b.page; some.append(h("div", { class: "page-line", "data-page": String(page) }, pageName(page))); }
        const el = block(b);
        if (b.page) el.dataset.page = String(b.page);
        some.append(el);
      }
      into.append(some);
      if (i < all.length) { const end = h("div", { class: "more" }); into.append(end); const seen = new IntersectionObserver((x) => { if (x[0].isIntersecting) { seen.disconnect(); end.remove(); more(); } }, { root: into, rootMargin: "800px" }); seen.observe(end); }
    };
    more();
  }
  return { render, inline };
})();
