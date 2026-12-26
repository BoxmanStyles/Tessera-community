// What is kept: one entry for each research, an index to list them without opening them, and the folders.
// The window and the copy that answers tools share it, so the index is read again before each change.
globalThis.Store = (() => {
  "use strict";
  const { get, set, remove, keys, usage } = tessera.storage;
  const S = { index: [], folders: [] };
  let line = Promise.resolve();
  const inLine = (f) => { const r = line.then(f); line = r.catch(() => {}); return r; };
  const row = (x) => ({ id: x.id, title: x.title, folder: x.folder, at: x.at, state: x.turns.at(-1)?.state ?? "done", kind: x.turns[0]?.kind ?? "quick", cost: x.turns.reduce((n, y) => n + (y.cost ?? 0), 0), sources: x.turns.reduce((n, y) => n + (y.sources?.length ?? 0), 0) });
  const saving = (e) => { throw e?.code === "quota" ? Object.assign(new Error(t("e.quota")), { code: "quota" }) : e; };

  S.load = () => inLine(async () => {
    const [index, folders, all] = await Promise.all([get("index", []), get("folders", []), keys()]);
    const there = new Set(all.filter((k) => k.startsWith("r:")).map((k) => k.slice(2)));
    S.folders = folders; S.index = index.filter((x) => there.has(x.id));
    // One that was saved when the index couldn't be.
    const lost = [...there].filter((id) => !S.index.some((x) => x.id === id));
    for (const id of lost) { const x = await get(`r:${id}`, null); if (x?.turns) S.index.push(row(x)); }
    if (lost.length) await set("index", S.index).catch(() => {});
    S.index.sort((a, b) => b.at - a.at);
  });
  S.get = (id) => get(`r:${id}`, null);
  const put = async (x) => {
    await set(`r:${x.id}`, x).catch(saving);
    S.index = [row(x), ...(await get("index", [])).filter((y) => y.id !== x.id)].sort((a, b) => b.at - a.at);
    await set("index", S.index).catch(saving);
    return x;
  };
  S.add = (x) => inLine(() => put(x));
  /** Changes one as it is now, which can be other than the one on the screen. `null` if it was deleted. */
  S.edit = (id, f) => inLine(async () => { const x = await S.get(id); if (!x) return null; f(x); return put(x); });
  S.remove = (id) => inLine(async () => { await remove(`r:${id}`); S.index = (await get("index", [])).filter((y) => y.id !== id); await set("index", S.index); });
  S.saveFolders = (list) => inLine(async () => { await set("folders", list).catch(saving); S.folders = list; });
  /** Renames a folder, or takes its research out of it with "". */
  S.moveAll = async (from, to) => { for (const x of S.index.filter((y) => y.folder === from)) await S.edit(x.id, (y) => { y.folder = to; }); };
  S.usage = usage;
  const plain = (s) => String(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  S.find = (words, folder = null) => { const w = plain(words).split(/\s+/).filter(Boolean); return S.index.filter((x) => (folder === null || x.folder === folder) && w.every((y) => plain(`${x.title} ${x.folder}`).includes(y))); };
  return S;
})();
