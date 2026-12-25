// What Muse, agents, automations and the user's commands can ask, without a window. All of it is read
// from this computer; only `ask` uses a model.
(() => {
  "use strict";
  const MOST = 14000;
  const list = async () => { const l = await W.refresh(); if (!l.length) throw new Error(t("nolib")); if (l.every((x) => x.on === false)) throw new Error(t("tool.off")); return l.filter((x) => x.on !== false); };
  const where = (p) => { const l = W.lib(p.reference.source); return `${p.reference.title}${p.reference.place ? ` › ${p.reference.place}` : ""} (${[l?.language, t("edition", { date: W.date(p.reference.version) }), l?.license].filter(Boolean).join(", ")})\n   path: ${p.reference.id.replace(/#\d+$/, "")}${p.reference.url ? `\n   ${p.reference.url}` : ""}`; };
  const data = (found) => found.map((p, i) => ({ n: i + 1, title: p.reference.title, section: p.reference.place, path: p.reference.id.replace(/#\d+$/, ""), library: p.reference.source, url: p.reference.url, edition: p.reference.version }));
  const write = (found) => found.map((p, i) => `[${i + 1}] ${where(p)}\n\n${p.text}`).join("\n\n---\n\n");
  const langs = (v) => (v ? [String(v).slice(0, 2).toLowerCase()] : undefined);

  tessera.tools.handle("editions", async () => {
    const l = await W.refresh();
    if (!l.length) return t("nolib");
    return { text: l.map((x) => `- ${x.title} (${x.language}): ${t("edition", { date: W.date(x.edition) })}, ${t("articles", { n: W.n(x.articles) })}, ${W.size(x.bytes)}${x.index ? "" : `. ${t("titles.only")}`}${W.works(x) ? "" : `. ${t(`state.${x.state}`)}`}${x.on === false ? `. ${t("shelf.off")}` : ""}\n  id: ${x.id}`).join("\n"), data: l };
  });

  tessera.tools.handle("search", async ({ input, language, limit }, call) => {
    const l = await list();
    call.progress(t("step.search"));
    const found = await brain.gather(String(input), { languages: langs(language), limit: Math.min(limit || 6, 12), room: 11000 });
    if (!found.length) return t("tool.none", { x: l.map((x) => `${x.title}, ${x.language}`).join("; ") });
    return { text: write(found), data: data(found) };
  });

  tessera.tools.handle("article", async ({ input, language, library, section, from = 0 }) => {
    const l = (await list()).filter((x) => W.works(x) && (!library || x.id === library) && (!language || x.language === String(language).slice(0, 2).toLowerCase()));
    const asked = String(input).trim();
    let page = null;
    if (/^[A-Z]\//.test(asked)) for (const x of l) { page = await tessera.library.page(x.id, asked, { markdown: true }).catch(() => null); if (page) break; }
    if (!page) {
      const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
      const near = l.length ? await tessera.library.articles(asked, { libraries: l.map((x) => x.id), titles: true, limit: 8 }) : [];
      const hit = near.find((n) => plain(n.title) === plain(asked)) ?? (near.length === 1 ? near[0] : null);
      if (!hit) throw new Error(t("tool.noart", { x: near.map((n) => `${n.title} (${n.path})`).join("; ") || "—" }));
      page = await tessera.library.page(hit.library, hit.path, { markdown: true });
    }
    let text = page.text;
    if (section) {
      const heads = [...text.matchAll(/^(#{2,6}) (.*)$/gm)], want = String(section).toLowerCase(), i = heads.findIndex((m) => m[2].toLowerCase().includes(want));
      if (i < 0) throw new Error(t("tool.nosec", { x: heads.map((m) => m[2]).join(", ") || "—" }));
      const end = heads.slice(i + 1).find((m) => m[1].length <= heads[i][1].length);
      text = text.slice(heads[i].index, end?.index);
    }
    const part = text.slice(from, from + MOST), more = from + MOST < text.length;
    return { text: W.markdown(page, part) + (more ? `\n${t("tool.next", { n: from + MOST })}\n` : ""), data: { title: page.title, path: page.path, library: page.library, url: page.url, edition: page.edition, license: page.license, attribution: page.attribution, length: text.length } };
  });

  tessera.tools.handle("ask", async ({ input, language }, call) => {
    const l = await list();
    await W.load();
    const r = await brain.answer(String(input), { languages: langs(language), size: W.context, signal: call.signal, told: (s) => call.progress(t(s)) });
    if (!r.list.length) return t("tool.none", { x: l.map((x) => `${x.title}, ${x.language}`).join("; ") });
    if (!r.text) return { text: `${t("tool.nomodel")}\n\n${write(r.list)}`, data: data(r.list) };
    const used = r.cited.length ? r.list.map((p, i) => [p, i + 1]).filter(([, n]) => r.cited.includes(n)) : r.list.map((p, i) => [p, i + 1]);
    return { text: `${r.text}\n\n${r.cited.length ? "" : `${t("ask.nocite")}\n\n`}**${t("sources")}**\n\n${used.map(([p, n]) => `[${n}] ${where(p).replace(/\n {3}path: [^\n]*/, "")}`).join("\n")}`, data: data(r.list) };
  });
})();
