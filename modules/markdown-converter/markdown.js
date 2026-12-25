// From the blocks that Tessera's reader finds in a page (src-tauri/src/modules/runtimes/pages.py) to
// Markdown, and what is done with that Markdown afterwards. Only functions: no screen, no files, no
// Tessera, so tests/converter/markdown.test.mjs runs them as they are.
globalThis.Markdown = (() => {
  "use strict";
  const BOLD = 1, ITALIC = 2, CODE = 4, SUP = 8, SUB = 16;
  const MARK = /^<!-- p\. (\d+) -->$/;
  const mark = (n) => `<!-- p. ${n} -->`;

  /** An estimate, the same one Tessera uses: no provider's tokenizer runs here. */
  function tokens(text) {
    let ascii = 0, other = 0;
    for (const c of text) if (c.charCodeAt(0) < 128) ascii++; else other++;
    return Math.ceil((ascii + other * 2) / 3);
  }

  // ---------- text ----------
  const plain = (runs) => runs.map((r) => r[0]).join("");
  const escape = (s) => s.replace(/([\\`*[\]])/g, "\\$1").replace(/(^|[\s(])_|_(?=$|[\s).,;:])/g, (m) => m.replace("_", "\\_")).replace(/<(?=[a-z/!])/gi, "\\<");
  /** What would start another kind of block at the beginning of a line. */
  const start = (s) => s.replace(/^(#{1,6} |[>+-] |[-=]{3,}$)/, "\\$1").replace(/^(\d{1,9})([.)] )/, "$1\\$2");
  const safeUrl = (u) => (/^(https?:|mailto:)/i.test(u) ? u.replace(/[\s()<>\\]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")) : "");

  function inline(runs, { bold = true } = {}) {
    const joined = [];
    for (const [text, style = 0, url = ""] of runs) {
      const s = bold ? style : style & ~BOLD, last = joined.at(-1);
      if (last && last.style === s && last.url === url) last.text += text; else joined.push({ text, style: s, url });
    }
    return joined.map(({ text, style, url }) => {
      // Marks go next to the letters: `** a **` isn't bold.
      const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
      if (!core) return text;
      let out = style & CODE ? "`" + core.replace(/`/g, "'") + "`" : escape(core);
      if (style & SUP) out = `<sup>${out}</sup>`; else if (style & SUB) out = `<sub>${out}</sub>`;
      if (style & ITALIC) out = `*${out}*`;
      if (style & BOLD) out = `**${out}**`;
      const to = url && safeUrl(url);
      if (to) out = core === url ? `<${to}>` : `[${out}](${to})`;
      return before + out + after;
    }).join("");
  }

  // ---------- what a document has everywhere ----------
  const words = (b) => (b.runs ? plain(b.runs) : (b.text ?? "")).trim();
  function common(pages, from) {
    const seen = new Map();
    for (const p of pages) if (p.from === from) for (const b of p.blocks) if ((b.k === "p" || b.k === "li") && !b.side && b.size) { const s = Math.round(b.size * 2) / 2; seen.set(s, (seen.get(s) ?? 0) + words(b).length); }
    return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  }

  /** Texts that come back at the top or the bottom of the pages: headers, footers and page numbers. `page:block` of each one. */
  function repeated(pages) {
    const found = new Map(), out = new Set(), texts = new Set();
    if (pages.length < 2) return { out, texts: [] };
    for (const p of pages) p.blocks.forEach((b, i) => {
      if (!b.box || (b.k !== "p" && b.k !== "li")) return;
      const text = (b.k === "li" ? `${b.mark} ` : "") + words(b), top = b.box[3] < p.h * 0.11, bottom = b.box[1] > p.h * 0.89;
      if (!(top || bottom) || text.length > 160) return;
      const key = (top ? "t" : "b") + text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ");
      if (!found.has(key)) found.set(key, []);
      found.get(key).push({ at: `${p.n}:${i}`, n: p.n, text });
    });
    const enough = pages.length === 2 ? 2 : Math.max(2, Math.ceil(pages.length * 0.3));
    for (const list of found.values()) if (new Set(list.map((x) => x.n)).size >= enough) for (const x of list) { out.add(x.at); texts.add(x.text.replace(/\d+/g, "#")); }
    return { out, texts: [...texts] };
  }

  /** Which blocks are headings, and of which level: by their size next to the size of the text, their number, and the index of the PDF. */
  function headings(pages, outline = []) {
    const base = { text: common(pages, "text"), ocr: common(pages, "ocr") };
    const key = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    const index = new Map(outline.map(([level, title, page]) => [`${page}:${key(title)}`, level]));
    const found = [];
    for (const p of pages) p.blocks.forEach((b, i) => {
      if ((b.k !== "p" && b.k !== "li") || b.side) return;
      const text = (b.k === "li" ? `${b.mark} ` : "") + words(b), body = base[p.from] || b.size;
      if (!/\p{L}/u.test(text) || text.length > 200 || (b.lines ?? 1) > 3) return;
      const depth = /^(\d{1,2}(?:\.\d{1,2}){1,4})\.?\s/.exec(text)?.[1].split(".").length ?? (/^\d{1,2}[.)]\s/.test(text) ? 1 : 0);
      const known = index.get(`${p.n}:${key(text)}`), ratio = b.size / body;
      const bold = b.runs.length > 0 && b.runs.every((r) => (r[1] ?? 0) & BOLD || !r[0].trim());
      const ends = /[.;,:]$/.test(text);
      const big = ratio >= (p.from === "ocr" ? 1.25 : 1.12) && !(ends && ratio < 1.4);
      const numbered = depth > 1 && b.k === "p" && !ends && text.length < 90 && (b.lines ?? 1) === 1;
      if (known !== undefined || big || numbered || (b.k === "p" && bold && !ends && text.length < 90 && (b.lines ?? 1) === 1 && ratio > 0.97)) found.push({ at: `${p.n}:${i}`, ratio: big ? ratio : bold ? 1.05 : 1, depth, known, ocr: p.from === "ocr" });
    });
    // Sizes that are nearly the same are the same level. A scan measures them worse.
    const sizes = [];
    for (const h of [...found].sort((a, b) => b.ratio - a.ratio)) { const last = sizes.at(-1); if (!last || h.ratio < last * (h.ocr ? 0.88 : 0.94)) sizes.push(h.ratio); h.size = sizes.length; }
    const levels = new Map();
    const title = found.length && index.size && found[0].known === undefined ? 1 : 0;
    const lowest = Math.min(...found.filter((h) => h.known !== undefined).map((h) => h.known));
    let chapter = 0;
    for (const h of found) {
      let level = h.known !== undefined ? h.known - lowest + 1 + title : h.size;
      if (h.known === undefined && h.depth > 1 && chapter) level = chapter + h.depth - 1;
      if (h.depth === 1) chapter = level;
      levels.set(h.at, Math.min(6, Math.max(1, level)));
    }
    return levels;
  }

  // ---------- one document ----------
  const cell = (runs, header) => inline(runs, { bold: !header }).trim().replace(/\|/g, "\\|").replace(/\s*\n\s*/g, "<br>");
  function table(rows) {
    const width = Math.max(...rows.map((r) => r.length));
    const line = (r, header) => `| ${Array.from({ length: width }, (_, i) => cell(r[i] ?? [], header)).join(" | ")} |`;
    return [line(rows[0], true), `|${" --- |".repeat(width)}`, ...rows.slice(1).map((r) => line(r))].join("\n");
  }
  function fence(text) {
    const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
    const f = "`".repeat(longest + 1);
    return `${f}\n${text.replace(/\s+$/, "")}\n${f}`;
  }
  const NOTES = {
    es: { figure: "Imagen", chart: "Gráfico", in: "en la página", text: "Texto que contiene", ai: "Descripción hecha por IA", lost: "En esta página hay texto que no se pudo leer.", blank: "Página sin texto." },
    en: { figure: "Image", chart: "Chart", in: "on page", text: "Text it contains", ai: "Description made by AI", lost: "Some text on this page couldn't be read.", blank: "Page with no text." },
  };

  /**
   * Pages to Markdown, each one after its mark `<!-- p. 3 -->` (`unmark` takes them out).
   * `near`: other pages of the document that don't come out, only to know what repeats and how large the titles are.
   * mode: "faithful" keeps every text and every line where it was; "clean" joins paragraphs cut by a page.
   * headers: false takes out what comes back in every page. described: { "3:7": { text, model } }.
   */
  function convert(pages, { mode = "clean", headers = mode === "faithful", outline = [], described = {}, language = "es", near = [] } = {}) {
    const say = NOTES[language] ?? NOTES.es, clean = mode === "clean";
    const all = [...pages, ...near], back = repeated(all), skip = headers ? new Set() : back.out;
    // A header that is repeated is never a title, even when it stays.
    const levels = headings(all.map((p) => ({ ...p, blocks: p.blocks.map((b, i) => (back.out.has(`${p.n}:${i}`) ? { k: "skip" } : b)) })), outline);
    const out = []; // { md, open: runs of a paragraph that may go on, size }
    let list = [];
    for (const p of pages) {
      const marks = { md: mark(p.n), page: true };
      out.push(marks);
      const before = out.length;
      p.blocks.forEach((b, i) => {
        const at = `${p.n}:${i}`;
        if (skip.has(at)) return;
        const level = levels.get(at);
        if (b.k !== "li" || level) list = [];
        if (level) return void out.push({ md: `${"#".repeat(level)} ${b.k === "li" ? `${b.mark} ` : ""}${inline(b.runs, { bold: false }).trim().replace(/\s+/g, " ")}` });
        switch (b.k) {
          case "p": {
            const text = plain(b.runs), last = out.findLast((x) => !x.page);
            // A paragraph cut by a column or a page goes on in the next one.
            if (clean && last?.open && Math.abs(last.size - b.size) <= last.size * 0.1 && /[\p{L}\p{N},-]$/u.test(last.open.trimEnd()) && /^\p{Ll}/u.test(text.trimStart())) {
              const cut = /\p{L}-$/u.test(last.open.trimEnd());
              last.md = (cut ? last.md.trimEnd().slice(0, -1) : `${last.md.trimEnd()} `) + inline(b.runs).trimStart();
              last.open = text;
              return;
            }
            const md = start(inline(b.runs).trim());
            if (md) out.push({ md, open: b.side ? null : text, size: b.size });
            return;
          }
          case "li": {
            const ordered = /^\(?\d+[.)]?$/.exec(b.mark ?? ""), letter = !ordered && /^\(?[a-z]{1,5}[.)]$/i.test(b.mark ?? "");
            while (list.length && b.x < list.at(-1).x - 4) list.pop();
            if (!list.length || b.x > list.at(-1).x + 4) list.push({ x: b.x, pad: (list.at(-1)?.pad ?? "") + (list.length ? " ".repeat(list.at(-1).width) : ""), width: 2 });
            const here = list.at(-1), sign = ordered ? `${b.mark.replace(/\D/g, "")}.` : "-";
            here.width = sign.length + 1;
            out.push({ md: `${here.pad}${sign} ${letter ? `${b.mark} ` : ""}${start(inline(b.runs).trim())}`, item: true, open: plain(b.runs), size: b.size });
            return;
          }
          case "code": return void out.push({ md: fence(b.text) });
          case "table": return void (b.rows.length && out.push({ md: table(b.rows) }));
          case "image": {
            const d = described[at], labels = (b.labels ?? []).filter(Boolean);
            const lines = [`*[${b.drawn ? say.chart : say.figure} ${say.in} ${p.n}${labels.length ? `. ${say.text}: ${escape(labels.join("; "))}` : ""}]*`];
            if (d) lines.push("", ...`**${say.ai} (${d.model}):** ${d.text.trim()}`.split("\n").map((l) => `> ${l}`.trimEnd()));
            out.push({ md: lines.join("\n") });
          }
        }
      });
      if (p.unreadable) out.push({ md: `*[${say.lost}]*` });
      else if (!clean && out.length === before) out.push({ md: `*[${say.blank}]*` });
    }
    let md = "";
    out.forEach((x, i) => { md += (i ? (x.item && out[i - 1].item ? "\n" : "\n\n") : "") + x.md; });
    return { md: md + "\n", removed: headers ? [] : back.texts };
  }
  /** Without the marks of the pages, and a list that went on in another page is one again. */
  const unmark = (md) => md.replace(/^(\s*(?:[-*]|\d+\.) .*)\n\n<!-- p\. \d+ -->\n\n(?=\s*(?:[-*]|\d+\.) )/gm, "$1\n").replace(/^<!-- p\. \d+ -->\n+/gm, "").trimEnd() + "\n";

  // ---------- pieces of a Markdown ----------
  /** Its blocks: text between empty lines, with a code block in one piece. Each one knows its page and its titles. */
  function blocks(md) {
    const out = [], path = [];
    let page = 0, open = "", now = [];
    const close = () => {
      const text = now.join("\n").trimEnd(); now = [];
      if (!text.trim()) return;
      const at = MARK.exec(text.trim());
      if (at) { page = +at[1]; return; }
      const h = /^(#{1,6}) +(.+)$/.exec(text);
      if (h) { path.length = Math.min(path.length, h[1].length - 1); path[h[1].length - 1] = h[2].replace(/\\(.)/g, "$1"); }
      out.push({ text, page, level: h ? h[1].length : 0, path: path.filter(Boolean) });
    };
    for (const line of md.split("\n")) {
      const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (open) { now.push(line); if (f && f[0] === open[0] && f.length >= open.length && !line.trim().slice(f.length)) { open = ""; close(); } continue; }
      if (f) { close(); open = f; now.push(line); continue; }
      if (!line.trim()) { close(); continue; }
      if (/^#{1,6} /.test(line) || MARK.test(line)) { close(); now.push(line); close(); continue; }
      now.push(line);
    }
    close();
    return out;
  }

  /** A block that doesn't fit alone, in parts: rows of a table with their header, then lines, then sentences. */
  function cut(text, most) {
    if (tokens(text) <= most) return [text];
    const lines = text.split("\n"), isTable = /^\|/.test(lines[0]) && /^\|[\s:|-]+\|$/.test(lines[1] ?? "");
    const code = /^\s{0,3}(`{3,}|~{3,})/.exec(lines[0])?.[1];
    const head = isTable ? lines.slice(0, 2) : code ? [lines[0]] : [], tail = code ? [code] : [];
    let rest = isTable ? lines.slice(2) : code ? lines.slice(1, -1) : lines;
    const room = Math.max(20, most - tokens([...head, ...tail].join("\n")));
    rest = rest.flatMap((l) => {
      if (tokens(l) <= room) return [l];
      const parts = [];
      for (let s of l.split(/(?<=[.!?…])\s+/)) { while (tokens(s) > room) { let n = room * 2; const space = s.lastIndexOf(" ", n); if (space > n / 2) n = space; parts.push(s.slice(0, n)); s = s.slice(n).trimStart(); } if (s) parts.push(s); }
      return parts;
    });
    const out = []; let now = [];
    for (const l of rest) { if (now.length && tokens([...now, l].join("\n")) > room) { out.push(now); now = []; } now.push(l); }
    if (now.length) out.push(now);
    return out.map((n) => [...head, ...n, ...tail].join("\n"));
  }

  /** Pieces for an AI that searches: each one whole, with the titles it is under and its pages. */
  function chunks(md, most = 500) {
    const out = []; let now = null;
    const close = () => { if (now?.parts.some((x) => !x.level)) out.push(now); now = null; };
    for (const b of blocks(md)) {
      if (b.level) {
        // Titles one after another stay together; any other starts a new piece.
        if (now && now.parts.some((x) => !x.level)) close();
        now ??= { parts: [], path: b.path };
        now.path = b.path; now.parts.push(b);
        continue;
      }
      for (const text of cut(b.text, most)) {
        const add = { ...b, text };
        if (now && now.parts.some((x) => !x.level) && tokens([...now.parts, add].map((x) => x.text).join("\n\n")) > most) close();
        now ??= { parts: [], path: b.path };
        now.parts.push(add);
      }
    }
    if (now) { if (now.parts.some((x) => !x.level) || !out.length) out.push(now); else out.at(-1).parts.push(...now.parts); }
    return out.map((c, i) => {
      const pages = c.parts.map((x) => x.page).filter(Boolean), text = c.parts.map((x) => x.text).join("\n\n");
      return { id: i + 1, path: c.path, from: pages.length ? Math.min(...pages) : 0, to: pages.length ? Math.max(...pages) : 0, text, tokens: tokens(text) };
    });
  }
  const pagesOf = (c) => (!c.from ? "" : c.from === c.to ? `p. ${c.from}` : `p. ${c.from}-${c.to}`);
  const writeChunks = (list) => list.map((c) => `<!-- ${[`${c.id}/${list.length}`, pagesOf(c), c.path.join(" > ")].filter(Boolean).join(" | ").replace(/--/g, "- -")} -->\n${c.text}\n`).join("\n");

  /** One file for each part of the first level that has more than one title. */
  function sections(md) {
    const all = blocks(md), count = (l) => all.filter((b) => b.level === l).length;
    const level = [1, 2, 3, 4, 5, 6].find((l) => count(l) > 1);
    if (!level) return [{ title: all.find((b) => b.level)?.path.at(-1) ?? "", md }];
    const out = [];
    for (const b of all) {
      if ((b.level && b.level <= level) || !out.length) { if (!(out.length && out.at(-1).parts.every((x) => x.level && x.level < b.level))) out.push({ title: "", parts: [] }); out.at(-1).title = b.level ? b.path.at(-1) : ""; }
      out.at(-1).parts.push(b);
    }
    return out.map((s) => ({ title: s.title, md: s.parts.map((b) => b.text).join("\n\n") + "\n" }));
  }

  /** Parts that fit in `most` tokens, cut where a section or a paragraph ends. */
  function parts(md, most) {
    const out = [];
    for (const b of blocks(md)) for (const text of cut(b.text, most)) {
      const last = out.at(-1), n = tokens(text) + 1;
      if (last && last.n + n <= most && !(b.level && b.level <= 2 && last.n > most * 0.6)) { last.list.push(text); last.n += n; } else out.push({ list: [text], n });
    }
    return out.map((p) => p.list.join("\n\n") + "\n");
  }

  const STOP = new Set("para como esta este esto estos estas desde hasta sobre entre cuando donde with from this that these those what which when where about into porque pero sino también the and for los las del una uno que con por son sus más".split(" "));
  const terms = (s) => [...new Set(s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter((w) => !STOP.has(w));
  /**
   * What fits in `most` tokens. With a question, the pieces that share its words, in the order of the
   * document; without one, the beginning. It only leaves pieces out: it never rewrites them.
   */
  function fit(md, most, question = "") {
    if (tokens(md) <= most) return { md, kept: 1, of: 1, left: [] };
    const list = chunks(md, Math.max(60, Math.min(400, Math.floor(most / 3)))), ask = terms(question);
    const score = new Map(list.map((c) => { const has = terms(c.text), title = terms(c.path.join(" ")); return [c, ask.filter((w) => has.some((x) => x.startsWith(w) || w.startsWith(x))).length + ask.filter((w) => title.includes(w)).length]; }));
    const order = ask.length ? list.filter((c) => score.get(c) > 0).sort((a, b) => score.get(b) - score.get(a) || a.id - b.id) : [...list];
    const keep = new Set(); let n = 0;
    for (const c of order) { const cost = c.tokens + 12; if (n + cost > most) { if (ask.length) continue; break; } keep.add(c); n += cost; }
    const kept = list.filter((c) => keep.has(c));
    let out = "", last = 0;
    for (const c of kept) { const under = !/^#/.test(c.text) && last !== c.id - 1 && c.path.length ? `*${c.path.join(" > ")}*\n\n` : ""; out += `${last && last !== c.id - 1 ? "[…]\n\n" : ""}${under}${c.text}\n\n`; last = c.id; }
    return { md: out.trimEnd() + "\n", kept: kept.length, of: list.length, left: list.filter((c) => !keep.has(c)) };
  }

  /** Shorter without changing a word: spaces, empty lines, repeated rules and paragraphs that are twice the same. */
  function compact(text) {
    const seen = new Set();
    return blocks(text.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/\u00a0/g, " ")).filter((b) => {
      if (b.level || /^(\||`{3}|~{3})/.test(b.text) || b.text.length < 60) return !/^([-*_]\s*){3,}$/.test(b.text);
      const key = b.text.replace(/\s+/g, " ").toLowerCase();
      return seen.has(key) ? false : !!seen.add(key);
    }).map((b) => (/^(`{3}|~{3})/.test(b.text) ? b.text : b.text.replace(/(\S)[ \t]{2,}/g, "$1 "))).join("\n\n") + "\n";
  }

  /** The text alone, for a .txt. */
  function text(md) {
    let code = false;
    return unmark(md).split("\n").map((l) => {
      if (/^\s{0,3}(`{3,}|~{3,})/.test(l)) { code = !code; return null; }
      if (code) return l;
      if (/^\|[\s:|-]+\|$/.test(l)) return null;
      if (/^\|.*\|$/.test(l)) l = l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim()).join("\t");
      return l.replace(/^#{1,6} /, "").replace(/^> ?/, "").replace(/<br>/g, " ").replace(/<\/?su[bp]>/g, "").replace(/\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/<((?:https?|mailto):[^>]+)>/g, "$1")
        .replace(/(?<!\\)(\*\*|\*|`)/g, "").replace(/\\([\\`*[\]_<#>+|.)-])/g, "$1");
    }).filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n");
  }

  /** The structure as data. `conf` only comes from OCR: a text that was read isn't a guess. */
  function data(pages, { name, sha256, title, author, outline = [], described = {} }) {
    const levels = headings(pages, outline), back = repeated(pages).out;
    return {
      format: "tessera-document", version: 1, source: { name, sha256, title: title || undefined, author: author || undefined }, pages: pages.map((p) => ({
        number: p.n, width: p.w, height: p.h, read: p.from === "ocr" ? "ocr" : "text", confidence: p.conf, unreadable: p.unreadable ? true : undefined,
        blocks: p.blocks.map((b, i) => {
          const at = `${p.n}:${i}`, level = levels.get(at), common = { box: b.box, confidence: b.conf, repeated: back.has(at) || undefined };
          if (level && !back.has(at)) return { type: "heading", level, text: (b.k === "li" ? `${b.mark} ` : "") + plain(b.runs), ...common };
          if (b.k === "table") return { type: "table", rows: b.rows.map((r) => r.map((c) => plain(c))), ...common };
          if (b.k === "image") return { type: b.drawn ? "chart" : "image", labels: b.labels, aiDescription: described[at], ...common };
          if (b.k === "code") return { type: "code", text: b.text, ...common };
          const links = b.runs.filter((r) => r[2]).map((r) => ({ text: r[0], url: r[2] }));
          return { type: b.k === "li" ? "item" : "paragraph", ...(b.k === "li" ? { mark: b.mark } : {}), text: plain(b.runs), ...(links.length ? { links } : {}), ...common };
        }),
      })),
    };
  }

  /** Tokens of a page as an image, more or less: its pixels / 750 after making it fit, up to `most`. Each model has its own rule. */
  function imageTokens(w, h, most = 1600) {
    const k = Math.min(1, 1568 / Math.max(w, h));
    return Math.min(most, Math.ceil((w * k * h * k) / 750));
  }

  return Object.freeze({ tokens, convert, unmark, blocks, chunks, writeChunks, pagesOf, sections, parts, fit, compact, text, data, imageTokens, headings, repeated, safeUrl, plain });
})();
