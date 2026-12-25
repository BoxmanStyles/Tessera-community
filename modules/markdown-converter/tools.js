// What Muse, the agents, the automations and the "/" commands can ask for. It works out of sight:
// there is no screen, and a file only comes in when the user attached it to that message.
(() => {
  "use strict";
  const es = () => tessera.language === "es";
  const say = (a, b) => (es() ? a : b);
  const MOST = 380_000; // bytes of an answer
  const bytes = (x) => new TextEncoder().encode(x).length;
  const TROUBLE = {
    password: ["tiene contraseña. Ábrelo en el Convertidor a Markdown y escríbela ahí", "has a password. Open it in the Markdown converter and type it there"],
    damaged: ["está dañado o no es lo que dice su nombre", "is damaged, or isn't what its name says"],
    "too-many-pixels": ["tiene una imagen demasiado grande", "has an image that is too large"],
    unavailable: ["necesita un motor que no está instalado. Abre el Convertidor a Markdown para instalarlo", "needs an engine that isn't installed. Open the Markdown converter to install it"],
  };

  /** "2-5, 8" as numbers. Text that isn't a list of pages means all of them. */
  function range(text, total) {
    const t = String(text ?? "").trim();
    if (!/^(p(ages?|áginas?|\.)?\s*)?\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)*$/i.test(t)) return Array.from({ length: total }, (_, i) => i + 1);
    const out = new Set();
    for (const m of t.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)) for (let n = +m[1]; n <= Math.min(total, +(m[2] ?? m[1])); n++) if (n) out.add(n);
    return [...out].sort((a, b) => a - b);
  }

  /** When only a few pages are asked for, some more with text: they tell the headers of the document from its content. */
  async function around(d, look, list, call) {
    if (list.length > 3 || look.list.length === list.length) return [];
    const has = new Set(list), more = look.list.map((p, i) => ({ n: i + 1, kind: p[2] })).filter((p) => p.kind === "text" && !has.has(p.n)).sort((a, b) => Math.abs(a.n - list[0]) - Math.abs(b.n - list[0])).slice(0, 4 - list.length), out = [];
    for (const { n } of more) out.push(...(await Work.answerOf(await Work.engine("pages.read", d.id, { from: n, to: n }, { signal: call.signal }))).pages);
    return out;
  }
  /** The pages of one attached file, read with what each one needs. */
  async function read(d, call, { pages: which, all = false, fine = false }) {
    if (!Work.TYPES.includes(d.type)) throw new Error(say(`${d.name}: solo se leen PDF, PNG, JPEG, WebP, TIFF y BMP`, `${d.name}: only PDF, PNG, JPEG, WebP, TIFF and BMP can be read`));
    try {
      const look = JSON.parse((await Work.engine("pages.look", d.id, {}, { signal: call.signal })).text);
      const list = range(which, look.list.length), pages = [];
      if (!list.length) throw new Error(say(`${d.name} tiene ${look.list.length} páginas`, `${d.name} has ${look.list.length} pages`));
      const ocr = (n) => (all ? look.list[n - 1][2] !== "blank" : look.list[n - 1][2] === "scan");
      for (let i = 0; i < list.length;) {
        const scan = ocr(list[i]);
        let n = 1; while (n < (scan ? 4 : 30) && list[i + n] === list[i] + n && ocr(list[i + n]) === scan) n++;
        call.progress(`${d.name}: ${say("página", "page")} ${list[i]} ${say("de", "of")} ${look.list.length}`);
        const [w, h, kind] = look.list[list[i] - 1];
        if (kind === "blank") pages.push(...Array.from({ length: n }, (_, k) => ({ n: list[i] + k, w, h, from: "text", blocks: [] })));
        else pages.push(...(await Work.answerOf(await Work.engine(scan ? "pages.ocr" : "pages.read", d.id, { from: list[i], to: list[i] + n - 1, ...(scan && fine ? { fine: true } : {}) }, { signal: call.signal }))).pages);
        i += n;
      }
      return { look, pages, near: all ? [] : await around(d, look, list, call) };
    } catch (e) {
      const why = TROUBLE[Work.trouble(e)];
      throw why ? new Error(`${d.name} ${why[es() ? 0 : 1]}`) : e;
    }
  }

  const need = (call) => { if (!call.documents.length) throw new Error(say("Adjunta un PDF o una imagen a tu mensaje, o ábrelo en el Convertidor a Markdown", "Attach a PDF or an image to your message, or open it in the Markdown converter")); };
  const base = (name) => name.replace(/\.[^.]+$/, "") || "documento";

  /** Reads what was attached and answers with it, and with a file when it is long or the user will want it. */
  async function answer(call, input, { ext, all, fine, make }) {
    need(call);
    const out = [], facts = [], documents = [];
    for (const d of call.documents) {
      const { look, pages, near } = await read(d, call, { pages: input, all, fine });
      const text = make(pages, look, near), scans = pages.filter((p) => p.from === "ocr" && p.conf);
      facts.push({ name: d.name, pages: pages.length, of: look.list.length, tokens: Markdown.tokens(text), ocr: scans.length, confidence: scans.length ? Math.round((scans.reduce((a, p) => a + p.conf, 0) / scans.length) * 1000) / 1000 : undefined, unreadable: pages.filter((p) => p.unreadable).map((p) => p.n) });
      out.push(call.documents.length > 1 ? `# ${d.name}\n\n${text}` : text);
      documents.push(await tessera.documents.create(`${base(d.name)}.${ext}`, text));
    }
    let text = out.join("\n\n");
    if (bytes(text) > MOST) text = `${new TextDecoder().decode(new TextEncoder().encode(text).slice(0, MOST)).replace(/\uFFFD$/, "")}\n\n${say("[El texto sigue. Está completo en el archivo]", "[There is more. The file has all of it]")}`;
    return { text, data: { files: facts, tokensAreEstimates: true }, documents };
  }

  tessera.tools.handle("markdown", ({ input, faithful }, call) => answer(call, input, { ext: "md", make: (pages, look, near) => { const { md } = Markdown.convert(pages, { near, mode: faithful ? "faithful" : "clean", outline: look.outline, language: tessera.language }); return faithful ? md : Markdown.unmark(md); } }));
  tessera.tools.handle("ocr", ({ input, fine }, call) => answer(call, input, { ext: "md", all: true, fine, make: (pages) => Markdown.convert(pages, { mode: "faithful", language: tessera.language }).md }));
  tessera.tools.handle("extract", ({ input }, call) => answer(call, input, { ext: "txt", make: (pages, look, near) => Markdown.text(Markdown.convert(pages, { near, outline: look.outline, language: tessera.language }).md) }));
  tessera.tools.handle("optimize_context", async ({ input, question = "", max_tokens }, call) => {
    let text = input;
    if (call.documents.length) {
      question ||= input;
      const all = [];
      for (const d of call.documents) { const { look, pages } = await read(d, call, {}); all.push(Markdown.convert(pages, { outline: look.outline, language: tessera.language }).md); }
      text = all.join("\n\n");
    }
    if (!text.trim()) throw new Error(say("Escribe el texto o adjunta un archivo", "Write the text or attach a file"));
    const before = Markdown.tokens(call.documents.length ? Markdown.unmark(text) : text), short = Markdown.compact(text);
    const r = Markdown.fit(short, max_tokens ?? 4000, question), out = Markdown.unmark(r.md), after = Markdown.tokens(out);
    const left = r.left.length ? say(`\n\n[Quedaron fuera ${r.left.length} de ${r.of} fragmentos para no pasar de ${max_tokens ?? 4000} tokens]`, `\n\n[${r.left.length} of ${r.of} pieces were left out to stay under ${max_tokens ?? 4000} tokens]`) : "";
    return { text: out + left, data: { tokensBefore: before, tokensAfter: after, piecesLeftOut: r.left.length, tokensAreEstimates: true } };
  });

  // ---------- for other parts of Tessera, that need to know what a file is before deciding what to do with it ----------
  // What is wrong comes as data, because the error of a tool is only a text.
  const one = (call) => { need(call); return call.documents[0]; };
  const facts = (f) => async (a, call) => {
    try {
      if (!(await Work.ready("document-reader"))) return { text: say("Falta el lector de documentos", "The document reader is missing"), data: { need: "document-reader" } };
      return await f(a, call, one(call));
    } catch (e) {
      const why = Work.trouble(e);
      if (why === "unavailable") return { text: "", data: { need: "document-reader" } };
      if (/^pages:/.test(e?.message ?? "")) return { text: why, data: { trouble: why } };
      throw e;
    }
  };
  const lookAt = async (d, call) => JSON.parse((await Work.engine("pages.look", d.id, {}, { signal: call.signal })).text);
  tessera.tools.handle("look", facts(async (_, call, d) => {
    const l = await lookAt(d, call), kinds = l.list.map((p) => [p[2], p[3], p[4]]), n = (k) => kinds.filter((x) => x[0] === k).length;
    return {
      text: say(`${d.name}: ${l.list.length} páginas, ${n("text")} con texto y ${n("scan")} que son imágenes`, `${d.name}: ${l.list.length} pages, ${n("text")} with text and ${n("scan")} that are images`),
      data: { kind: l.kind, pages: l.list.length, sha256: l.sha256, title: l.title ?? "", list: kinds, ready: { reader: true, ocr: await Work.ready("document-ocr") } },
    };
  }));
  tessera.tools.handle("pages", facts(async ({ input, fine = false }, call, d) => {
    const began = performance.now(), l = await lookAt(d, call), total = l.list.length, list = range(input, total), ocr = await Work.ready("document-ocr");
    if (!list.length) return { text: "", data: { trouble: "no-such-page" } };
    const got = new Map(), kind = (n) => l.list[n - 1][2];
    let next = null;
    for (let i = 0; i < list.length;) {
      const k = kind(list[i]);
      let n = 1; while (n < (k === "scan" ? 4 : 30) && list[i + n] === list[i] + n && kind(list[i + n]) === k) n++;
      // A tool has five minutes: what is left is asked for again.
      if (performance.now() - began > 200_000) { next = list[i]; break; }
      call.progress(`${d.name}: ${say("página", "page")} ${list[i]} ${say("de", "of")} ${total}`);
      if (k === "text" || (k === "scan" && ocr)) for (const p of (await Work.answerOf(await Work.engine(k === "scan" ? "pages.ocr" : "pages.read", d.id, { from: list[i], to: list[i] + n - 1, ...(k === "scan" && fine ? { fine: true } : {}) }, { signal: call.signal }))).pages) got.set(p.n, p);
      else for (let j = 0; j < n; j++) got.set(list[i + j], { n: list[i + j], blank: k === "blank", blocks: [] });
      i += n;
    }
    // Together, so what repeats on every page is known, and then each one apart.
    const near = list.some((n) => kind(n) === "text") ? await around(d, l, list, call) : [], text = new Map(); let at = 0;
    for (const x of Markdown.convert([...got.values()].filter((p) => p.from), { near, mode: "clean", outline: l.outline, language: tessera.language }).md.split("\n")) {
      const m = /^<!-- p\. (\d+) -->$/.exec(x);
      if (m) at = +m[1]; else text.set(at, `${text.get(at) ?? ""}${x}\n`);
    }
    const pages = []; let size = 0;
    for (const p of got.values()) {
      const x = { n: p.n, read: p.blank ? "blank" : p.from ?? "needs-ocr", confidence: p.conf ?? null, unreadable: !!p.unreadable, tables: p.blocks.filter((b) => b.k === "table").length, images: p.blocks.filter((b) => b.k === "image").length, text: (text.get(p.n) ?? "").trim() };
      size += bytes(JSON.stringify(x)) + 1;
      if (size > MOST && pages.length) { next = p.n; break; }
      pages.push(x);
    }
    return { text: say(`${pages.length} páginas de ${d.name}`, `${pages.length} pages of ${d.name}`), data: { pages, next } };
  }));
  tessera.tools.handle("draw", facts(async ({ input }, call, d) => {
    const l = await lookAt(d, call), list = range(input, l.list.length).slice(0, 8), documents = [];
    for (const n of list) {
      const r = await Work.engine("pages.draw", d.id, { from: n, to: n, width: 1400 }, { signal: call.signal });
      documents.push(r.documents[0]);
    }
    return { text: say(`Páginas ${list.join(", ")} de ${d.name}`, `Pages ${list.join(", ")} of ${d.name}`), data: { pages: list }, documents };
  }));
  globalThis.pageRange = range;
})();
