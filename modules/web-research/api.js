// The Agent API of Perplexity (https://docs.perplexity.ai/docs/agent-api). Tessera makes the requests and
// adds the key of the user, that never comes here.
globalThis.Api = (() => {
  "use strict";
  const HOST = "api.perplexity.ai", PATH = "/v1/agent";
  // By another name: Tessera 1.7 and earlier take `tessera.web.fetch(` for the browser's own when they check a module.
  const { fetch: request } = tessera.web;
  const fail = (key, x = {}, more = {}) => Object.assign(new Error(t(key, x)), { key, ...more });

  function why(status, text) {
    let e = null;
    try { const v = JSON.parse(text); e = v.error ?? v.detail ?? v; } catch { /* a page, not JSON */ }
    const said = Answer.short(typeof e === "string" ? e : e?.message ?? "", 200), about = `${e?.type ?? ""} ${e?.code ?? ""} ${said}`;
    if (status === 402 || /insufficient|quota|credit|billing/i.test(about)) return fail("e.credit");
    if (status === 401 || status === 403) return fail("e.key");
    if (status === 429) return fail("e.many", {}, { again: true });
    if (status === 404) return fail("e.gone", {}, { status });
    if (status >= 500) return fail("e.down", { x: status }, { again: true });
    return fail("e.other", { x: [status, said].filter(Boolean).join(": ") });
  }

  const tongue = () => (tessera.language === "es" ? "Spanish" : "English");
  const GUIDE = () => `Search the web before answering. After each claim, cite the results it comes from with their id in brackets, like [1]. If the sources disagree or don't say it, say so. Prefer primary and recent sources. Answer in the language of the question; if you can't tell, in ${tongue()}. Use Markdown and start with the answer.`;
  /** What a turn asks: the earlier ones go with it, without their citations, whose numbers are of another search. */
  function body({ q, before = [], recency, sites }, deep) {
    const past = before.filter((x) => x.text).slice(-3).flatMap((x) => [{ type: "message", role: "user", content: x.ask ?? x.q }, { type: "message", role: "assistant", content: Answer.uncited(x.text).slice(0, 8000) }]);
    const filters = { ...(recency ? { search_recency_filter: recency } : {}), ...(sites?.length ? { search_domain_filter: sites } : {}) };
    return {
      effort: deep ? "high" : "fast", instructions: GUIDE(), input: past.length ? [...past, { type: "message", role: "user", content: q }] : q,
      ...(Object.keys(filters).length ? { tools: [{ type: "web_search", filters }] } : {}),
      // Perplexity keeps an in-depth one because it is collected later. A quick one doesn't need it.
      ...(deep ? { background: true } : { stream: true, store: false }),
    };
  }
  async function json(what) {
    const r = await request({ host: HOST, ...what });
    if (r.status >= 400) throw why(r.status, r.text);
    try { return JSON.parse(r.text); } catch { throw fail("e.read"); }
  }

  /** `told(step)`, `heard(text so far)`. What was written before a cut is given with `cut`. */
  async function quick(ask, { signal, told = () => {}, heard = () => {} } = {}) {
    let text = "", whole = null, error = null;
    const output = [];
    told(t("step.send"));
    const read = Answer.events((e) => {
      if (e.type === "response.output_text.delta") { if (!text) told(t("step.write")); text += e.delta ?? ""; heard(text); }
      else if (e.type === "response.reasoning.search_queries") told(t("step.search", { x: Answer.short((e.queries ?? []).join(", "), 90) }));
      else if (e.type === "response.reasoning.search_results") { output.push({ type: "search_results", results: e.results }); told(t("step.read", { n: (e.results ?? []).length })); }
      else if (e.type === "response.output_item.done" && e.item && e.item.type !== "message") output.push(e.item);
      else if (e.type === "response.completed" || e.type === "response.incomplete") whole = e.response;
      else if (e.type === "response.failed" || e.type === "error") error = e.error ?? e.response?.error ?? {};
    });
    let r;
    const partial = () => ({ ...Answer.read({ output: [...output, { type: "message", content: [{ text }] }] }), cut: true });
    try { r = await request({ host: HOST, path: PATH, method: "POST", json: body(ask, false), signal, onText: (x) => read.push(x) }); }
    catch (e) { if (text) return { ...partial(), stopped: !!signal?.aborted }; throw e; }
    read.end();
    if (r.status >= 400) throw why(r.status, r.text);
    // Some answers come whole even when a stream was asked for.
    if (!whole && !text && !error) try { whole = JSON.parse(r.text); } catch { throw fail("e.read"); }
    if (error || whole?.status === "failed") { if (text) return partial(); throw why(error?.code === "rate_limit_exceeded" ? 429 : 400, JSON.stringify({ error: error ?? whole.error })); }
    const a = whole ? Answer.read(whole) : { ...partial() };
    // The final event can come without what was already sent.
    if (whole && !a.text && text) Object.assign(a, partial(), { cut: false, cost: a.cost, model: a.model });
    if (!a.text) throw fail("e.empty");
    return { ...a, cut: a.cut || a.status === "incomplete" };
  }

  const start = async (ask) => { const r = await json({ path: PATH, method: "POST", json: body(ask, true) }); if (!/^[\w-]{1,200}$/.test(r?.id ?? "")) throw fail("e.read"); return r.id; };
  /** How an in-depth one is: `{ done: false }`, or its answer. */
  async function look(id) {
    const r = await json({ path: `${PATH}/${id}`, method: "GET" });
    if (r.status === "queued" || r.status === "in_progress" || r.status === "cancelling") return { done: false, held: !!r.paused };
    const a = Answer.read(r);
    if (!a.text) return { done: true, bad: r.status === "cancelled" ? t("stopped") : r.status === "failed" ? why(400, JSON.stringify({ error: r.error })).message : t("e.empty") };
    return { done: true, answer: { ...a, cut: a.status !== "completed" } };
  }
  const cancel = (id) => json({ path: `${PATH}/${id}/cancel`, method: "POST", json: {} });
  const ready = () => tessera.web.hasKey(HOST), key = () => tessera.web.askKey(HOST);
  return { quick, start, look, cancel, ready, key, body, why };
})();
