// A question and its answer, with the fragments it comes from beside it. If no model can answer,
// what was found is shown as it is: a search is never lost.
(() => {
  "use strict";
  const { h } = tessera.ui;
  let question = "", only = null, result = null, step = "", stop = null, wrong = null, library = "";

  async function run() {
    if (!question.trim()) return;
    stop?.abort(); stop = new AbortController();
    const mine = stop;
    result = null; wrong = null; step = "step.search";
    W.paint();
    try {
      const r = await brain.answer(question.trim(), { only, libraries: library ? [library] : undefined, size: W.context, signal: mine.signal, told: (s) => { step = s; const p = document.querySelector("#step"); if (p) p.textContent = t(s); } });
      if (mine.signal.aborted) return;
      result = r;
    } catch (e) { if (mine.signal.aborted) return; wrong = e; }
    step = "";
    if (W.view === "ask") { await W.paint(); document.querySelector("#answer")?.focus({ preventScroll: true }); }
  }
  const open = (p) => W.read({ library: p.reference.source, path: p.reference.id.replace(/#\d+$/, ""), title: p.reference.title });

  function shown(r) {
    if (!r.list.length) return h("p", null, t("ask.none"));
    const cite = (n) => (r.list[n - 1] ? h("button", { class: "cite", title: `${r.list[n - 1].reference.title} › ${r.list[n - 1].reference.place}`, "aria-label": `${t("sources")} ${n}: ${r.list[n - 1].reference.title}`, onclick: () => { const x = document.querySelector(`#source-${n}`); x.open = true; x.scrollIntoView({ block: "nearest" }); x.firstChild.focus(); } }, n) : null);
    const order = r.cited.length ? [...r.cited, ...r.list.map((_, i) => i + 1).filter((n) => !r.cited.includes(n))] : r.list.map((_, i) => i + 1);
    return h("div", { class: "stack" },
      r.text ? h("div", { class: "answer" }, W.prose(r.text, cite), r.cited.length ? null : h("p", { class: "error" }, t("ask.nocite")), h("small", null, t("ask.by", { model: r.model })))
        : h("div", null, h("p", null, t("ask.only")), r.error ? h("p", { class: "muted" }, W.why(r.error)) : null, tessera.can("ai") && r.error?.code !== "unavailable" ? null : h("p", { class: "muted" }, t("ai.off"))),
      h("h2", null, t("sources")),
      h("div", { class: "sources" }, ...order.map((n) => {
        const p = r.list[n - 1], l = W.lib(p.reference.source);
        return h("details", { id: `source-${n}`, class: r.text && !r.cited.includes(n) ? "unused" : "", open: !r.text && n < 4 },
          h("summary", null, h("b", null, n), h("span", { class: "grow" }, p.reference.title, p.reference.place ? h("small", null, ` › ${p.reference.place}`) : null)),
          h("div", { class: "fragment", lang: l?.language }, W.prose(p.reference.place ? p.text.replace(/^#{2,6} [^\n]*\n+/, "") : p.text)),
          h("div", { class: "row" }, h("button", { onclick: () => open(p) }, t("read")), h("small", null, [l?.title, W.edition(l, p.reference.version), l?.license].filter(Boolean).join(" · "))));
      })));
  }

  W.views.ask = async (d) => {
    if (d) { only = d.only ?? null; if (d.library !== undefined) library = d.library; if (d.question !== undefined) question = d.question; if (d.only || d.question !== undefined) { stop?.abort(); result = null; wrong = null; step = ""; } }
    const usable = W.usable();
    if (!usable.length) return W.views.home();
    if (d?.run) queueMicrotask(run);
    const text = h("textarea", { id: "question", rows: "2", value: question, "aria-label": t("ask.label"), placeholder: t("ask.label"), oninput: (e) => { question = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); run(); } } });
    W.after = () => { if (!result && !step && !wrong) text.focus(); };
    return h("div", { class: "page narrow" },
      h("h1", { tabindex: "-1" }, t("ask.title")), h("p", { class: "muted" }, t("ask.text")),
      only ? h("p", { class: "row" }, h("span", { class: "chip" }, t("ask.on", { x: only.title })), W.tool("x", t("close"), () => { only = null; W.paint(); })) : null,
      h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); run(); } }, text,
        h("div", { class: "row filters" },
          usable.length > 1 && !only ? h("label", null, t("s.in"), h("select", { value: library, onchange: (e) => { library = e.target.value; } }, h("option", { value: "" }, t("s.all")), ...usable.map((l) => h("option", { value: l.id, selected: l.id === library }, l.title)))) : null,
          h("label", null, t("ask.context"), h("select", { value: W.context, onchange: (e) => { W.context = e.target.value; W.save(); } }, ...["small", "normal", "large"].map((k) => h("option", { value: k, selected: k === W.context }, t(`ask.${k}`))))),
          h("span", { class: "grow" }),
          step ? h("button", { type: "button", onclick: () => { stop.abort(); step = ""; W.paint(); } }, t("stop")) : h("button", { class: "primary" }, t("ask.go")))),
      h("section", { id: "answer", tabindex: "-1", "aria-live": "polite" }, step ? h("p", { id: "step", role: "status", class: "working" }, t(step)) : wrong ? W.fail(wrong) : result ? shown(result) : null));
  };
})();
