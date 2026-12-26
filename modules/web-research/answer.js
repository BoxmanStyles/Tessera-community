// From what the Agent API of Perplexity gives to an answer with its sources. Nothing here touches the
// network or the screen: tests/web-research/answer.test.mjs reads it as it is.
globalThis.Answer = (() => {
  "use strict";
  const web = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; } };
  const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const short = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
  /** The same page with and without `#part`, `www` or a final slash is one source. */
  const same = (u) => { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`; };

  // [1], [1, 2] and, in the deeper levels, [web:1]. Not [1](address), which is a link.
  const MARK = /\s?\[((?:[a-z_]+:)?\d{1,4}(?:\s*[,;]\s*(?:[a-z_]+:)?\d{1,4})*)\](?!\()/gi;
  /** Runs `f` over the text, leaving the code as it is. */
  const outsideCode = (text, f) => text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]+`)/).map((x, i) => (i % 2 ? x : f(x))).join("");

  /**
   * Numbers the sources from 1 in the order they are cited, and the citations with them. A citation of
   * something Perplexity didn't list was made up: it is removed and counted in `lost`.
   */
  function cite(text, found) {
    const byId = new Map(), byPage = new Map();
    for (const r of found) {
      const url = web(r?.url);
      if (!url) continue;
      const key = same(url);
      if (!byPage.has(key)) byPage.set(key, { n: 0, url, title: short(r.title, 200) || site(url), date: String(r.date ?? r.last_updated ?? "").slice(0, 10), snippet: short(r.snippet, 420) });
      if (r.id != null && !byId.has(+r.id)) byId.set(+r.id, byPage.get(key));
    }
    let next = 0, lost = 0;
    const out = outsideCode(text, (part) => part.replace(MARK, (all, list) => {
      const refs = list.split(/[,;]/).map((x) => x.trim()), ns = [];
      // A bare [2024] is a year in brackets, not a citation.
      if (refs.every((x) => /^\d{4}$/.test(x) && !byId.has(+x))) return all;
      for (const x of refs) {
        const s = byId.get(+x.replace(/^.*:/, ""));
        if (!s) { lost++; continue; }
        s.n ||= ++next;
        if (!ns.includes(s.n)) ns.push(s.n);
      }
      return ns.length ? ` ${ns.map((n) => `[${n}]`).join("")}` : "";
    }));
    const all = [...byPage.values()], cited = all.filter((s) => s.n).sort((a, b) => a.n - b.n);
    const rest = all.filter((s) => !s.n).slice(0, 40).map((s) => ({ ...s, n: ++next, snippet: short(s.snippet, 160) }));
    return { text: out.trim(), sources: [...cited.map((s) => ({ ...s, cited: true })), ...rest], lost };
  }

  /** A whole response of `/v1/agent`, finished or not. */
  function read(r) {
    const said = [], found = [];
    for (const item of r?.output ?? []) {
      if (item?.type === "message") for (const c of item.content ?? []) {
        if (typeof c?.text === "string") said.push(c.text);
        for (const a of c?.annotations ?? []) found.push({ url: a?.url, title: a?.title });
      }
      else if (item?.type === "search_results") found.push(...(item.results ?? []));
      else if (item?.type === "fetch_url_results") found.push(...(item.contents ?? []));
    }
    // What came with a number goes first: an annotation only has the address.
    found.sort((a, b) => (b?.id != null) - (a?.id != null));
    const cost = r?.usage?.cost?.total_cost;
    return { ...cite(said.join("\n\n") || (typeof r?.output_text === "string" ? r.output_text : ""), found), model: String(r?.model ?? ""), cost: typeof cost === "number" ? cost : null, status: String(r?.status ?? ""), error: r?.error?.message ? String(r.error.message) : "" };
  }

  /** Reads server-sent events however they are cut. */
  function events(hear) {
    let left = "";
    const take = (block) => {
      const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!data || data === "[DONE]") return;
      let v; try { v = JSON.parse(data); } catch { return; }
      hear(v);
    };
    return {
      push(text) { const parts = (left + text).replace(/\r\n/g, "\n").split("\n\n"); left = parts.pop(); parts.forEach(take); },
      end() { take(left); left = ""; },
    };
  }

  const list = (sources, only) => sources.filter((s) => !only || s.cited).map((s) => `${s.n}. [${s.title.replace(/[[\]]/g, "\\$&")}](${s.url.replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))})${s.date ? `, ${s.date}` : ""}`).join("\n");
  /** One research as Markdown. `w`: the words it needs. */
  function markdown(item, w) {
    const parts = [`# ${item.title}`];
    for (const [i, turn] of item.turns.filter((x) => x.text).entries()) {
      if (i || turn.q !== item.title) parts.push(`## ${short(turn.q, 300)}`);
      parts.push(outsideCode(turn.text, (x) => x.replace(/^(#{1,4}) /gm, "##$1 ")));
      const cited = list(turn.sources, true), rest = list(turn.sources.filter((s) => !s.cited));
      if (cited) parts.push(`### ${w.sources}`, cited);
      if (rest) parts.push(`### ${w.read}`, rest);
      if (!cited && !rest) parts.push(`_${w.none}_`);
      parts.push(`_${w.note(turn)}_`);
    }
    return parts.join("\n\n") + "\n";
  }

  /** Which pages two answers share, and which only one has. */
  function overlap(a, b) {
    const pages = (l) => new Map(l.map((s) => [same(s.url), s])), x = pages(a), y = pages(b);
    return { both: [...x].filter(([k]) => y.has(k)).map(([, s]) => s), a: [...x].filter(([k]) => !y.has(k)).map(([, s]) => s), b: [...y].filter(([k]) => !x.has(k)).map(([, s]) => s) };
  }
  const uncited = (text) => outsideCode(text, (x) => x.replace(MARK, ""));
  return { read, cite, events, markdown, overlap, uncited, site, short, web };
})();
