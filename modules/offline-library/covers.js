// Covers. The user's own picture when there is one; if not, one is drawn from what the book is, so a
// shelf looks like a shelf. The same book always gets the same cover.
(() => {
  "use strict";
  const { h } = tessera.ui;
  const NS = "http://www.w3.org/2000/svg";
  const TONES = ["ink", "clay", "forest", "night", "wine", "ochre", "sea", "plum"];
  const TOPIC = { wikipedia: "ink", wikibooks: "forest", wiktionary: "wine", wikivoyage: "sea", wikiversity: "plum", python: "night", rust: "clay", typescript: "night", git: "wine", javascript: "ochre", css: "plum", html: "clay", dom: "sea", http: "forest", svelte: "clay", react: "sea", node: "forest", django: "forest" };
  const number = (s) => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };

  /** Lines that say what kind of book it is, in a box of 120 by 160. */
  const ART = {
    globe: () => [0, 14, 28].map((r) => `M60 52a${r || 0.01} 42 0 1 0 .01 0zM60 52a${r || 0.01} 42 0 1 1-.01 0z`).join("") + "M60 52a42 42 0 1 0 .01 0zM18 94h84M24 73h72M24 115h72M60 52v84",
    code: (n) => Array.from({ length: 7 }, (_, i) => { const x = 22 + ((n >> i) % 3) * 12; return `M${x} ${68 + i * 11}h${22 + ((n >> (i * 2)) % 5) * 9}M${x + 72 - ((n >> i) % 4) * 6} ${68 + i * 11}h8`; }).join(""),
    letters: () => "M28 128 50 66l22 62M35 108h30M98 128V88m0 9c-4-7-22-9-22 11s18 20 22 11",
    waves: (n) => Array.from({ length: 6 }, (_, i) => `M14 ${72 + i * 12}q${15 + (n % 8)}-${12 + (i % 3) * 3} 46 0t46 0`).join(""),
    page: () => "M34 64h38l14 14v58H34zM72 64v14h14M44 92h32M44 102h32M44 112h32M44 122h20",
    steps: () => "M24 136V108h18V92h18V76h18V60h18v76zM42 136v-28M60 136V92M78 136V76",
    open: () => "M60 78c-8-8-22-9-36-8v56c14-1 28 0 36 8 8-8 22-9 36-8V70c-14-1-28 0-36 8zM60 78v56M34 84c6 0 12 1 16 4M34 96c6 0 12 1 16 4M86 84c-6 0-12 1-16 4M86 96c-6 0-12 1-16 4",
  };
  const KIND = { wikipedia: "globe", docs: "code", wiktionary: "letters", wikivoyage: "waves", wikiversity: "steps", wikibooks: "open", epub: "open" };

  const pictures = new Map();
  /** Its picture, once. `forget` when the user changes it. */
  W.picture = (id, path) => { const k = `${id}/${path}`; if (!pictures.has(k)) pictures.set(k, tessera.library.asset(id, path).catch(() => { pictures.delete(k); return ""; })); return pictures.get(k); };
  W.forgetPicture = (id) => { for (const k of pictures.keys()) if (k.startsWith(`${id}/`)) pictures.delete(k); };

  /** Only to look at: what it says is always written beside it too. */
  W.cover = (l, cls = "") => {
    const source = l.source || (l.kind === "zim" ? "wikibooks" : l.type || "page"), n = number(l.topic || l.id || l.title);
    const box = h("span", { class: `cover ${cls}`, "aria-hidden": "true" });
    box.dataset.tone = TOPIC[l.topic] ?? TOPIC[source] ?? TONES[n % TONES.length];
    if (l.cover) W.picture(l.id, l.cover).then((src) => { if (src) { box.classList.add("own"); box.replaceChildren(h("img", { src, alt: "" })); } });
    const svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 40 120 110"); p.setAttribute("d", ART[KIND[source] ?? "page"](n)); svg.append(p);
    const by = W.author(l);
    box.append(h("i", { class: "over" }, W.kind(l)), h("b", { class: l.title.length > 26 ? "long" : "" }, l.title), svg, h("i", { class: "by" }, by));
    return box;
  };
})();
