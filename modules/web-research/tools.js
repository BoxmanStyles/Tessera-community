// What Muse, the agents, the automations and the commands can ask, without a window.
(() => {
  "use strict";
  /** Less than the five minutes a tool has, to have time to answer. */
  const PATIENCE = 4 * 60_000;
  const MOST = 60_000;
  const answer = (item) => {
    const md = Research.markdown(item), one = item.turns.filter((x) => x.text).at(-1), text = md.length > MOST ? `${md.slice(0, MOST)}…` : md;
    return { text: text + (one?.cut ? `\n${t("cut")}\n` : "") + (item.unsaved ? `\n${t("e.unsaved")}\n` : ""), data: { id: item.id, title: item.title, cost: one?.cost ?? null, sources: (one?.sources ?? []).map(({ n, title, url, date, cited }) => ({ n, title, url, date, cited: !!cited })) } };
  };
  const still = (item) => ({ text: t("tool.still", { id: item.id }), data: { id: item.id, state: "running" } });
  const go = async (item, call) => {
    if (!(await Api.ready())) throw new Error(t("key.need"));
    await Store.add(item);
    const r = await Research.run(item, { signal: call.signal, told: call.progress, until: Date.now() + PATIENCE });
    return end(r);
  };
  const end = (r) => { const one = r.turns.at(-1); if (one.state === "running") return still(r); if (one.state === "failed") throw new Error(one.error); return answer(r); };

  tessera.tools.handle("search", ({ input, recency, sites }, call) => go(Research.create({ q: input, recency, sites }), call));
  tessera.tools.handle("research", async ({ input, id, recency, sites }, call) => {
    if (!id) return go(Research.create({ q: input, kind: "deep", recency, sites }), call);
    const item = await Store.get(id);
    if (!item) throw new Error(t("tool.unknown"));
    return end(item.turns.at(-1).state === "running" && item.turns.at(-1).job ? await Research.run(item, { signal: call.signal, told: call.progress, until: Date.now() + PATIENCE }) : item);
  });
  tessera.tools.handle("compare", ({ input, items }, call) => {
    const list = Research.names(items);
    if (list.length < 2) throw new Error(t("cmp.need"));
    return go(Research.create({ q: input, ask: Research.versus(list, input), kind: "compare" }, t("cmp.title", { x: list.join(", ") })), call);
  });
  tessera.tools.handle("saved", async ({ input = "" }) => {
    await Store.load();
    const one = Store.index.some((x) => x.id === input.trim()) && (await Store.get(input.trim()));
    if (one) return end(one);
    const list = Store.find(input).slice(0, 30);
    if (!list.length) return t("tool.none");
    return { text: list.map((x) => `- ${x.title} (${Research.date(x.at)}${x.folder ? `, ${x.folder}` : ""}${x.state === "running" ? `, ${t("list.wait").toLowerCase()}` : ""})\n  id: ${x.id}`).join("\n"), data: list };
  });
})();
