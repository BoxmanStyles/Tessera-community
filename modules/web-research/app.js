// The window: what is saved at the left, and the question or the research at the right.
(() => {
  "use strict";
  const { h, toast, confirm } = tessera.ui, { tool, icon } = View;
  const side = h("aside", { class: "side", "aria-label": t("history") }), work = h("section", { class: "work" });
  const frame = h("div", { class: "frame" }, side, h("button", { class: "shade", tabindex: "-1", "aria-hidden": "true", onclick: () => drawer(false) }), work);
  /** What is being done now, by the id of its research: how to stop it, its step and what is written so far. */
  const live = new Map();
  const draft = { q: "", kind: "quick", items: ["", ""], recency: "", sites: "", filters: false };
  let at = null, item = null, versus = null, folder = null, words = "", hasKey = true, space = null, turn = 0;

  const bad = (e) => { if (e?.code !== "cancelled") toast(e?.message || String(e), "error"); };
  const doing = (f) => async (...a) => { try { await f(...a); } catch (e) { bad(e); } };
  const drawer = (on) => { frame.classList.toggle("open", on); if (on) side.querySelector("input")?.focus(); };
  const kinds = { quick: t("quick"), deep: t("deep"), compare: t("compare") };

  // ---------- the history ----------
  function history() {
    const list = Store.find(words, folder), total = Store.index.reduce((n, x) => n + x.cost, 0);
    const rows = list.map((x) => h("li", null, h("button", { class: "plain", "aria-current": x.id === at ? "page" : null, onclick: () => open(x.id) },
      h("span", null, x.title),
      h("small", { class: x.state }, x.state === "running" ? t("list.wait") : x.state === "failed" ? t("list.bad") : `${Research.date(x.at)}${x.kind === "quick" ? "" : ` · ${t(x.kind)}`}`))));
    return [h("ul", { class: "list" }, rows), list.length ? null : h("p", { class: "muted" }, t(Store.index.length ? "list.nothing" : "list.none")),
      h("footer", null, total ? h("small", null, t("cost.all", { x: Research.money(total) })) : null, space && space.bytes > space.limit * 0.6 ? h("small", { class: "error" }, t("used", { x: `${(space.bytes / 1048576).toFixed(1)} MB`, y: `${Math.round(space.limit / 1048576)} MB` })) : null)].filter(Boolean);
  }
  function paintSide() {
    const mine = document.activeElement?.id === "find", rest = h("div", { class: "rest" }, history());
    const real = folder !== null && folder !== "";
    side.replaceChildren(
      h("button", { class: "new", onclick: () => home() }, icon("plus"), t("new")),
      h("div", { class: "find" }, icon("search"), h("input", { id: "find", type: "search", value: words, placeholder: t("find"), "aria-label": t("find"), oninput: (e) => { words = e.target.value; side.querySelector(".rest").replaceChildren(...history()); } })),
      h("div", { class: "folders" }, h("select", { id: "folder", "aria-label": t("folders"), onchange: (e) => { const v = e.target.value; folder = v === "*" ? null : v.slice(1); paintSide(); document.getElementById("folder").focus(); } },
        h("option", { value: "*", selected: folder === null }, t("folder.all")), Store.folders.map((f) => h("option", { value: `=${f}`, selected: folder === f }, f)), Store.folders.length ? h("option", { value: "=", selected: folder === "" }, t("folder.none")) : null),
        real ? menu(t("more"), [[t("folder.rename"), doing(async () => { const name = await View.ask(t("folder.name"), folder); if (!name || name === folder) return; if (Store.folders.includes(name)) throw new Error(t("folder.taken")); const old = folder; await Store.saveFolders(Store.folders.map((f) => (f === old ? name : f))); await Store.moveAll(old, name); folder = name; await again(); })],
          [t("folder.remove"), doing(async () => { if (!(await confirm(t("folder.sure", { x: folder }), { yes: t("folder.remove"), no: t("cancel") }))) return; const old = folder; await Store.moveAll(old, ""); await Store.saveFolders(Store.folders.filter((f) => f !== old)); folder = null; await again(); })]]) : null,
        tool("plus", t("folder.new"), doing(async () => { const f = await newFolder(); if (f) { folder = f; paintSide(); } }))),
      rest);
    if (mine) { const f = document.getElementById("find"); f.focus(); f.setSelectionRange(words.length, words.length); }
  }
  async function newFolder() {
    const name = await View.ask(t("folder.name"));
    if (!name) return null;
    if (!Store.folders.includes(name)) await Store.saveFolders([...Store.folders, name].sort((a, b) => a.localeCompare(b)));
    return name;
  }
  /** After something changes in the store. */
  async function again() { if (item) item = live.get(item.id)?.item ?? (await Store.get(item.id)); paintSide(); paint(true); }

  function menu(label, entries, text) {
    const box = h("details", { class: "menu", ontoggle: () => { if (box.open) box.querySelector(".drop button")?.focus(); }, onfocusout: (e) => { if (box.open && e.relatedTarget && !box.contains(e.relatedTarget)) box.open = false; }, onkeydown: (e) => {
      const all = [...box.querySelectorAll(".drop button")], i = all.indexOf(document.activeElement);
      if (e.key === "Escape" && box.open) { e.stopPropagation(); box.open = false; box.querySelector("summary").focus(); }
      else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && box.open) { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus(); }
    } }, h("summary", { title: text ? null : label, "aria-label": label }, text ?? icon("more")), h("div", { class: "drop" }, entries.filter(Boolean).map(([name, run]) => h("button", { class: "plain", onclick: () => { box.open = false; run(); } }, name))));
    return box;
  }
  document.addEventListener("pointerdown", (e) => { for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.open = false; });

  // ---------- asking ----------
  function kindPicker(value, all, pick) {
    return h("div", { class: "kinds", role: "radiogroup", "aria-label": t("how") }, all.map((k) => h("label", { class: value === k ? "on" : "" }, h("input", { type: "radio", name: "kind", value: k, checked: value === k, onchange: () => pick(k) }), t(k))));
  }
  function composer() {
    const go = doing(async () => {
      if (draft.kind === "compare") {
        const list = Research.names(draft.items);
        if (list.length < 2) return toast(t("cmp.need"), "error");
        return begin(Research.create({ q: draft.q.trim() || list.join(" / "), ask: Research.versus(list, draft.q.trim()), kind: "compare", ...from(), folder: folder ?? "" }, t("cmp.title", { x: list.join(", ") })));
      }
      if (!draft.q.trim()) return document.getElementById("q").focus();
      return begin(Research.create({ q: draft.q, kind: draft.kind, ...from(), folder: folder ?? "" }));
    });
    const from = () => ({ recency: draft.recency, sites: draft.sites });
    const versusFields = draft.kind === "compare" ? h("div", { class: "things" }, draft.items.map((x, i) => h("input", { id: `thing-${i}`, value: x, maxLength: 120, placeholder: t("cmp.item", { n: i + 1 }), "aria-label": t("cmp.item", { n: i + 1 }), oninput: (e) => { draft.items[i] = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) go(); } })),
      draft.items.length < 5 ? h("button", { class: "plain", onclick: () => { draft.items.push(""); paint(true); document.getElementById(`thing-${draft.items.length - 1}`)?.focus(); } }, `+ ${t("cmp.add")}`) : null) : null;
    const cmp = draft.kind === "compare";
    return h("div", { class: "composer" }, versusFields,
      h("textarea", { id: "q", rows: cmp ? 1 : 3, value: draft.q, maxLength: 4000, placeholder: t(cmp ? "cmp.hint" : "ask.hint"), "aria-label": t(cmp ? "cmp.what" : "ask.label"), oninput: (e) => { draft.q = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } } }),
      h("div", { class: "row bar" }, kindPicker(draft.kind, ["quick", "deep", "compare"], (k) => { draft.kind = k; paint(true); document.querySelector(".kinds input:checked")?.focus(); }), h("span", { class: "grow" }),
        h("button", { class: "plain", "aria-expanded": String(draft.filters), onclick: (e) => { draft.filters = !draft.filters; e.currentTarget.setAttribute("aria-expanded", String(draft.filters)); work.querySelector(".filters").hidden = !draft.filters; } }, `${t("filters")}${draft.recency || draft.sites ? " ·" : ""}`),
        h("button", { class: "primary", onclick: go }, t("ask.go"))),
      h("div", { class: "filters", hidden: !draft.filters },
        h("label", null, t("f.when"), h("select", { id: "when", onchange: (e) => { draft.recency = e.target.value; } }, [["", "f.any"], ["day", "f.day"], ["week", "f.week"], ["month", "f.month"], ["year", "f.year"]].map(([v, k]) => h("option", { value: v, selected: draft.recency === v }, t(k))))),
        h("label", { class: "grow" }, t("f.sites"), h("input", { id: "sites", value: draft.sites, placeholder: t("f.sites.hint"), spellcheck: "false", oninput: (e) => { draft.sites = e.target.value; } }))));
  }
  async function begin(x) {
    await Store.add(x);
    Object.assign(draft, { q: "", items: ["", ""] });
    work_on(x); drawer(false);
    at = x.id; item = x; versus = null; paintSide(); paint();
  }
  /** Leaves a research being answered, whatever is on the screen meanwhile. */
  function work_on(x) {
    if (live.has(x.id)) return;
    const stop = new AbortController(), now = { item: x, stop, step: t("step.send"), text: "" };
    live.set(x.id, now);
    let wait = 0;
    const draw = () => { if (!wait) wait = setTimeout(() => { wait = 0; if (live.get(x.id) === now && at === x.id) progress(now); }, 120); };
    Research.run(x, { signal: stop.signal, told: (s) => { now.step = s; draw(); }, heard: (s) => { now.text = s; draw(); } })
      .then((r) => { if (r.unsaved) toast(t("e.unsaved"), "error"); }, (e) => { if (e?.code !== "cancelled" && at !== x.id) toast(`${x.title}: ${e.message}`, "error"); })
      .finally(async () => { clearTimeout(wait); live.delete(x.id); space = await Store.usage().catch(() => space); if (at === x.id) { item = x; paint(true); } paintSide(); });
  }
  const more = (kind) => doing(async () => {
    const box = document.getElementById("next"), q = box.value.trim();
    if (!q) return box.focus();
    const one = Research.turn({ q, kind }), x = await Store.edit(item.id, (y) => { y.turns.push(one); });
    if (!x) return home();
    item = x; work_on(x); paintSide(); paint(); work.querySelector(".scroll").scrollTo(0, 1e9);
  })();

  // ---------- a research ----------
  function progress(now) {
    const box = work.querySelector(".doing"); if (!box) return;
    box.querySelector(".step").textContent = now.step;
    if (now.text) box.querySelector(".so-far").replaceChildren(View.prose(now.text));
  }
  function oneTurn(one, i) {
    const now = live.get(item.id), last = i === item.turns.length - 1;
    const title = i || one.q !== item.title ? h("h2", { class: "q" }, one.q) : null;
    if (one.state === "running") {
      const stop = doing(async () => { if (one.kind === "deep") { await Research.halt(item); toast(t("stop.paid")); } now?.stop.abort(); if (!now) await again(); });
      return h("article", null, title, h("div", { class: "doing" }, h("div", { class: "row" }, h("p", { class: "step", role: "status" }, now?.step ?? t("list.wait")), h("button", { onclick: stop }, t("stop"))), h("div", { class: "so-far" }, now?.text ? View.prose(now.text) : null)));
    }
    if (one.state === "failed") return h("article", null, title, h("div", { class: "panel" }, h("p", { class: "error", role: "alert" }, one.error), last ? h("div", { class: "row" }, h("button", { class: "primary", onclick: doing(async () => { const x = await Store.edit(item.id, (y) => { Object.assign(y.turns.at(-1), { state: "running", at: Date.now() }); delete y.turns.at(-1).job; delete y.turns.at(-1).error; }); if (x) { item = x; work_on(x); paintSide(); paint(); } }) }, t("retry")), one.error === t("e.key") ? h("button", { onclick: changeKey }, t("key.change")) : null) : null));
    return h("article", null, title, h("div", { class: "answer" },
      h("div", null, View.prose(one.text, View.citer(one)), one.cut ? h("p", { class: "warn" }, t(one.stopped ? "stop.paid" : "cut")) : null,
        h("p", { class: "note" }, Research.note(one), " ", one.cost == null ? t("cost.none") : t("cost", { x: Research.money(one.cost) }), ".")),
      View.sources(one)));
  }
  function page() {
    const busy = item.turns.at(-1).state === "running", any = item.turns.some((x) => x.text);
    const pick = h("select", { id: "in", "aria-label": t("folder.in"), title: t("folder.in"), onchange: doing(async (e) => { let v = e.target.value; if (v === "+") { v = await newFolder(); if (v === null) return paint(true); } else v = v.slice(1); await Store.edit(item.id, (x) => { x.folder = v; }); item.folder = v; paintSide(); paint(true); }) },
      h("option", { value: "=", selected: !item.folder }, t("folder.none")), [...new Set([...Store.folders, item.folder].filter(Boolean))].map((f) => h("option", { value: `=${f}`, selected: item.folder === f }, f)), h("option", { value: "+" }, `${t("folder.new")}…`));
    return [top(pick, any ? menu(t("use"), uses(), t("use")) : null, menu(t("more"), [[t("rename"), doing(async () => { const v = await View.ask(t("rename.label"), item.title); if (!v) return; await Store.edit(item.id, (x) => { x.title = v; }); item.title = v; paintSide(); paint(true); })], any && !busy ? [t("vs.with"), pickOther] : null, [t("remove"), drop]])),
      h("div", { class: "scroll", id: "scroll" }, h("div", { class: "page" }, h("h1", { tabindex: "-1" }, item.title), item.turns.map(oneTurn))),
      busy ? null : h("div", { class: "next" }, h("textarea", { id: "next", rows: 1, maxLength: 4000, placeholder: t("ask.next"), "aria-label": t("ask.next"), onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); more("quick"); } } }), h("button", { onclick: () => more("deep"), title: t("deep.about") }, t("deep")), h("button", { class: "primary", title: t("quick.about"), onclick: () => more("quick") }, t("quick")))];
  }
  const drop = doing(async () => { const x = item; if (!(await confirm(t("remove.sure", { x: x.title }), { yes: t("remove"), no: t("cancel") }))) return; const now = live.get(x.id); if (now) { if (x.turns.at(-1).job) await Research.halt(x); now.stop.abort(); } await Store.remove(x.id); space = await Store.usage().catch(() => space); home(); });
  function uses() {
    const x = item, md = () => Research.markdown(x);
    return [
      [t("folio"), doing(async () => { const now = new Date(), stamp = `${now.toISOString().slice(0, 10)} ${String(now.getHours()).padStart(2, "0")}.${String(now.getMinutes()).padStart(2, "0")}.${String(now.getSeconds()).padStart(2, "0")}`, path = `Perplexity/${Research.file(x.title)} (${stamp}).md`; await tessera.folio.write(path, md()).catch((e) => { throw e?.code === "unavailable" ? new Error(t("e.folio")) : e; }); toast(t("folio.done", { x: path }), "success"); })],
      [t("board"), doing(async () => { const name = Answer.short(t("board.name", { x: x.title }), 80), { id } = await tessera.board.create(name).catch((e) => { throw e?.code === "unavailable" ? new Error(t("e.board")) : e; }); await tessera.board.write(id, Research.board(x)); toast(t("board.done", { x: name }), "success"); await tessera.workspace.open("board"); })],
      [t("md"), doing(async () => { if ((await tessera.files.save(`${Research.file(x.title)}.md`, md())).saved) toast(t("md.done"), "success"); })],
      [t("muse"), doing(async () => { await tessera.context.offer({ title: x.title, text: md(), kind: "research" }); toast(t("muse.done"), "success"); })],
      [t("copy"), () => View.copy(md())],
    ];
  }

  // ---------- two of them side by side ----------
  function pickOther() {
    const list = Store.index.filter((x) => x.id !== item.id && x.state === "done");
    if (!list.length) return toast(t("vs.few"));
    const box = h("dialog", { class: "pick", onclose: () => box.remove() }, h("p", null, t("vs.pick", { x: item.title })), h("ul", { class: "list" }, list.map((x) => h("li", null, h("button", { class: "plain", onclick: doing(async () => { const b = await Store.get(x.id); box.close(); versus = [item, b]; paint(); }) }, h("span", null, x.title), h("small", null, Research.date(x.at)))))), h("div", { class: "row end" }, h("button", { onclick: () => box.close() }, t("cancel"))));
    document.body.append(box); box.showModal();
  }
  function pair() {
    const [a, b] = versus, all = (x) => x.turns.flatMap((y) => y.sources), o = Answer.overlap(all(a), all(b)), last = (x) => x.turns.filter((y) => y.text);
    const list = (l) => h("ul", { class: "shared" }, l.map((s) => h("li", null, h("span", { class: "grow" }, s.title, " ", h("small", null, Answer.site(s.url))), tool("copy", `${t("src.address")}: ${s.url}`, () => View.copy(s.url)))));
    const half = (x, only) => h("section", null, h("h2", null, h("button", { class: "plain name", onclick: () => open(x.id) }, x.title)), h("small", null, Research.date(x.at)), last(x).map((y) => View.prose(Answer.uncited(y.text))), only.length ? h("details", null, h("summary", null, `${t("vs.only")} (${only.length})`), list(only)) : null);
    const ask = doing(async () => { const title = `${Answer.short(a.title, 55)} / ${Answer.short(b.title, 55)}`; await begin(Research.create({ q: t("vs.ask"), ask: Research.contrast(a, b), kind: "compare", folder: a.folder }, title)); });
    return [top(h("button", { onclick: () => { versus = null; paint(); } }, t("close"))),
      h("div", { class: "scroll", id: "scroll" }, h("div", { class: "page wide-page" },
        h("div", { class: "row vs" }, h("p", { class: "grow" }, h("strong", null, o.both.length ? t("vs.some", { n: `${o.both.length} ${t("sources").toLowerCase()}` }) : t("vs.none"))), h("div", null, h("button", { class: "primary", disabled: !hasKey, onclick: ask }, t("vs.ask")), h("small", null, t("vs.cost")))),
        o.both.length ? h("details", { open: true }, h("summary", null, t("vs.both")), list(o.both)) : null,
        h("div", { class: "pair" }, half(a, o.a), half(b, o.b))))];
  }

  // ---------- the screens ----------
  const top = (...right) => h("header", { class: "top" }, tool("menu", t("menu"), () => drawer(!frame.classList.contains("open")), { class: "plain tool burger" }), h("span", { class: "grow" }), ...right);
  const changeKey = doing(async () => { await Api.key(); hasKey = await Api.ready(); paint(true); });
  function hello() {
    const url = "https://console.perplexity.ai/project/keys";
    return h("div", { class: "hello" }, h("h1", { tabindex: "-1" }, t("key.title")), h("p", null, t("key.text")),
      h("dl", null, h("div", null, h("dt", null, t("key.api")), h("dd", null, t("key.api.about"))), h("div", null, h("dt", null, t("key.sub")), h("dd", null, t("key.sub.about")))),
      h("div", { class: "row" }, h("button", { class: "primary", onclick: changeKey }, t("key.go")), h("small", { class: "row" }, t("key.where"), " ", h("code", null, url.slice(8)), tool("copy", `${t("src.address")}: ${url}`, () => View.copy(url)))),
      Store.index.length ? h("p", { class: "note" }, t("key.old")) : null);
  }
  function front() {
    return [top(hasKey ? menu(t("more"), [[t("key.change"), changeKey]]) : null), h("div", { class: "scroll", id: "scroll" }, hasKey ? h("div", { class: "hello" }, h("h1", { tabindex: "-1" }, t("ask.title")), composer(), h("p", { class: "note about" }, t(`${draft.kind}.about`))) : hello())];
  }
  /** Draws the right side. `stay` keeps where it was and what had the focus. */
  function paint(stay) {
    const y = stay ? work.querySelector(".scroll")?.scrollTop : 0, id = stay ? document.activeElement?.id : "", written = stay ? document.getElementById("next")?.value : "";
    work.replaceChildren(...(versus ? pair() : item ? page() : front()).filter(Boolean));
    if (y) work.querySelector(".scroll").scrollTop = y;
    const next = document.getElementById("next"); if (written && next) next.value = written;
    if (id) document.getElementById(id)?.focus({ preventScroll: true });
    else if (!stay) (item || versus || !hasKey ? work.querySelector("h1") : document.getElementById("q"))?.focus({ preventScroll: true });
    tessera.ui.title(item ? Answer.short(item.title, 60) : "").catch(() => {});
  }
  function home() { at = null; item = null; versus = null; drawer(false); paintSide(); paint(); }
  const open = doing(async (id) => {
    const mine = ++turn, x = live.get(id)?.item ?? (await Store.get(id));
    if (mine !== turn) return;
    if (!x) { await Store.load(); return home(); }
    at = id; item = x; versus = null; drawer(false); paintSide(); paint();
  });
  /** Collects the in-depth ones that were left working, and says which others were cut by closing. */
  async function pending() {
    for (const row of Store.index.filter((x) => x.state === "running" && !live.has(x.id))) {
      const x = await Store.get(row.id), one = x?.turns.at(-1);
      if (one?.state !== "running") continue;
      if (one.job && hasKey) work_on(x);
      // It can be of a tool that is still answering, so it has the time a tool has.
      else if (!one.job && Date.now() - one.at > 6 * 60_000) await Store.edit(x.id, (y) => { Object.assign(y.turns.at(-1), { state: "failed", error: t("cut") }); });
    }
  }

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && frame.classList.contains("open")) { drawer(false); work.querySelector(".burger")?.focus(); } });
  const names = () => tessera.commands.register({ id: "new", title: t("new"), run: home });
  tessera.events.on("language", () => { names(); paintSide(); paint(true); });
  // What Muse or an agent researched while this was away.
  tessera.events.on("visibility", async (v) => { if (v === false) return; await ready; await Store.load().catch(() => {}); await pending().catch(() => {}); if (item && !live.has(item.id) && !versus) item = (await Store.get(item.id)) ?? item; paintSide(); });
  tessera.events.on("open", async ({ command, input } = {}) => { await ready; if (command !== "perplexity-open") return; draft.q = input ?? ""; if (draft.kind === "compare") draft.kind = "quick"; home(); });
  tessera.ui.mount(frame);
  names();
  const ready = (async () => {
    try { [hasKey] = await Promise.all([Api.ready(), Store.load()]); space = await Store.usage(); } catch (e) { bad(e); }
    if (tessera.preview) hasKey = true;
    paintSide(); paint();
    await pending().catch(bad); paintSide();
  })();
})();
