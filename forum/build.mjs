// Checks and builds the public index of Forum. No dependencies, and nothing it downloads is run.
//   node forum/build.mjs check <base folder>   checks a request against what is already approved
//   node forum/build.mjs build                 writes forum/catalog.json
// The rules mirror src-tauri/src/modules/forum/{manifest,catalog}.rs of Tessera, which checks again.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const KINDS = ["module", "skill", "theme", "agent", "mcp", "automation", "template", "component", "project", "snippet", "asset", "workspace"];
const INSTALLABLE = ["module", "skill", "theme"];
const PERMISSIONS = ["export", "theme", "ai", "sculta", "comfy", "pdf", "board"];
const MAX_PACKAGE = 32 * 1024 * 1024;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
const ID = /^(?!-)[a-z0-9-]{2,64}(?<!-)$/;
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strings = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
const image = (u) => {
  try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.port && (x.host === "github.com" || x.host.endsWith(".githubusercontent.com")); }
  catch { return false; }
};
/** Files may only come from a release of the project's own repository. */
const releaseUrl = (repo, url) => {
  const start = `https://github.com/${repo}/releases/download/`;
  return typeof url === "string" && url.toLowerCase().startsWith(start.toLowerCase()) && /^(?!\.{1,2}\/)[\w.+%-]+\/(?!\.{1,2}$)[\w.+%-]+$/.test(url.slice(start.length));
};

/** Every problem of an entry, as sentences. Empty = valid. */
export function problems(e, file = "") {
  const out = [];
  const need = (ok, text) => { if (!ok) out.push(text); };
  const m = e?.manifest;
  if (!m || !Array.isArray(e.releases)) return ["it isn't a Forum entry"];
  need(m.schema === 1, "schema must be 1");
  need(ID.test(m.id ?? ""), "id must have 2 to 64 lowercase letters, numbers or hyphens");
  need(!file || file === `${m.id}.json`, "the file must be named after the id");
  need(KINDS.includes(m.kind), "unknown kind");
  for (const [k, max] of [["name", 80], ["description", 600], ["author", 80]]) {
    const v = m[k];
    need(typeof v === "string" && v.trim() && [...v].length <= max && !HIDDEN.test(v), `${k} is missing, too long or has invisible characters`);
  }
  need(typeof m.license === "string" && /^[A-Za-z0-9.+ ()-]{1,64}$/.test(m.license), "license must be an SPDX identifier");
  need(REPO.test(m.repository ?? ""), "repository must be owner/name");
  need(VERSION.test(m.version ?? ""), "version must look like 1.0.0");
  need(VERSION.test(m.minTessera ?? "") && (!m.maxTessera || VERSION.test(m.maxTessera)), "minTessera and maxTessera must look like 1.0.0");
  need(strings(m.platforms) && m.platforms.length && m.platforms.every((p) => ["any", "windows", "macos", "linux"].includes(p)), "platforms isn't valid");
  need(strings(m.permissions) && m.permissions.every((p) => PERMISSIONS.includes(p)), "unknown permission");
  need(strings(m.tags) && m.tags.length <= 10 && m.tags.every((t) => /^[a-z0-9-]{1,30}$/.test(t)), "tags aren't valid");
  need(["active", "maintenance", "deprecated"].includes(m.maintenance), "maintenance isn't valid");
  need(Array.isArray(m.dependencies) && m.dependencies.length <= 20 && m.dependencies.every((d) => ID.test(d.id ?? "") && d.id !== m.id && typeof d.version === "string" && d.version), "dependencies aren't valid");
  need(strings(m.screenshots) && m.screenshots.length <= 8 && [m.icon, ...m.screenshots].filter(Boolean).every(image), "images must be on GitHub");
  need(Number.isInteger(e.repoId) && e.repoId > 0, "repoId is missing");
  need(e.releases.length >= 1 && e.releases.length <= 20, "there must be 1 to 20 releases");
  need(e.releases[0]?.version === m.version && same(e.releases[0]?.permissions, m.permissions), "the first release must match the manifest");
  need(new Set(e.releases.map((r) => r.version)).size === e.releases.length, "a version is repeated");
  for (const r of e.releases) {
    need(VERSION.test(r.version ?? "") && /^[0-9a-f]{40}$/i.test(r.commit ?? ""), `release ${r.version}: version or commit isn't valid`);
    need(strings(r.permissions) && r.permissions.every((p) => PERMISSIONS.includes(p)), `release ${r.version}: unknown permission`);
    if (INSTALLABLE.includes(m.kind)) {
      need(releaseUrl(m.repository, r.url), `release ${r.version}: the file must be in a release of ${m.repository}`);
      need(/^[0-9a-f]{64}$/i.test(r.sha256 ?? "") && Number.isInteger(r.bytes) && r.bytes > 0 && r.bytes <= MAX_PACKAGE, `release ${r.version}: SHA-256 or size isn't valid`);
    }
  }
  return out;
}

/** What a request may not do to an entry that is already approved. */
export function changes(before, after) {
  if (!before) return [];
  const out = [];
  if (before.repoId !== after.repoId) out.push("the repository isn't the one approved before");
  for (const a of before.releases) {
    const b = after.releases.find((r) => r.version === a.version);
    if (b && (a.sha256 !== b.sha256 || a.url !== b.url || a.commit !== b.commit || !same(a.permissions, b.permissions))) out.push(`version ${a.version} was already published and can't change`);
  }
  return out;
}

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const entries = (root) => {
  const dir = join(root, "forum/entries");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => [f, read(join(dir, f))]) : [];
};

async function github(path) {
  const token = process.env.GITHUB_TOKEN;
  const r = await fetch(`https://api.github.com${path}`, { headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "tessera-forum-index", ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(20_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${path}`);
  return r.json();
}

async function hash(url, limit) {
  const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`the file answered ${r.status}`);
  const h = createHash("sha256");
  let n = 0;
  for await (const part of r.body) { n += part.length; if (n > limit) throw new Error("the file is bigger than declared"); h.update(part); }
  return { sha256: h.digest("hex"), bytes: n };
}

/** Same names as `RepoMeta` in Tessera. */
export const snapshot = (r) => ({
  id: r.id, fullName: r.full_name, owner: r.owner.login, ownerAvatar: r.owner.avatar_url, ownerType: r.owner.type, name: r.name, description: r.description ?? "", stars: r.stargazers_count, forks: r.forks_count, openIssues: r.open_issues_count,
  language: r.language ?? "", license: r.license?.spdx_id === "NOASSERTION" ? "" : r.license?.spdx_id ?? "", topics: r.topics ?? [], createdAt: r.created_at, pushedAt: r.pushed_at, archived: r.archived, private: r.private, defaultBranch: r.default_branch, hasIssues: r.has_issues, hasDiscussions: r.has_discussions, homepage: r.homepage ?? "",
});

export async function check(root, base, net = { github, hash }) {
  const old = new Map(entries(base));
  const bad = [];
  for (const [file, e] of entries(root)) {
    if (same(old.get(file), e)) continue;
    const found = [...problems(e, file), ...changes(old.get(file), e)];
    if (!found.length) {
      const repo = await net.github(`/repos/${e.manifest.repository}`);
      if (!repo || repo.private) found.push("the repository doesn't exist or is private");
      else if (repo.id !== e.repoId) found.push("repoId isn't the id of that repository");
      const known = new Set(old.get(file)?.releases.map((r) => r.version) ?? []);
      for (const r of INSTALLABLE.includes(e.manifest.kind) ? e.releases.filter((r) => !known.has(r.version)) : []) {
        try {
          const got = await net.hash(r.url, r.bytes);
          if (got.sha256 !== r.sha256.toLowerCase() || got.bytes !== r.bytes) found.push(`release ${r.version}: the file doesn't match its SHA-256`);
        } catch (x) { found.push(`release ${r.version}: ${x.message}`); }
      }
    }
    bad.push(...found.map((t) => `${file}: ${t}`));
  }
  const ids = new Set(entries(root).map(([, e]) => e.manifest.id));
  for (const file of old.keys()) if (!existsSync(join(root, "forum/entries", file))) bad.push(`${file}: use forum/revoked.json instead of deleting an entry`);
  const revoked = read(join(root, "forum/revoked.json"));
  if (!Array.isArray(revoked) || revoked.some((r) => (!r.id && !r.sha256) || !r.reason)) bad.push("revoked.json: every item needs an id or a SHA-256, and a reason");
  const featured = read(join(root, "forum/featured.json"));
  if (!strings(featured) || featured.some((i) => !ids.has(i))) bad.push("featured.json: every id must exist");
  return bad;
}

export async function build(root, now = new Date(), net = { github }) {
  const path = join(root, "forum/catalog.json");
  const before = existsSync(path) ? read(path) : { entries: [] };
  const known = new Map(before.entries.map((e) => [e.manifest.id, e]));
  const out = [];
  const warnings = [];
  for (const [file, e] of entries(root)) {
    const found = problems(e, file);
    if (found.length) { warnings.push(`${file} left out: ${found.join("; ")}`); continue; }
    const old = known.get(e.manifest.id);
    const releases = e.releases.map((r) => ({ ...r, reviewedAt: r.reviewedAt || old?.releases.find((o) => o.version === r.version && o.sha256 === r.sha256)?.reviewedAt || now.toISOString().slice(0, 10) }));
    let snap = old?.snapshot ?? null;
    try {
      const repo = await net.github(`/repos/${e.manifest.repository}`);
      if (repo && !repo.private && repo.id === e.repoId) snap = snapshot(repo);
      else { snap = null; warnings.push(`${file}: the repository is gone, private or changed owner`); }
    } catch (x) { warnings.push(`${file}: kept the previous numbers (${x.message})`); }
    out.push({ ...e, releases, snapshot: snap });
  }
  const body = { schema: 1, entries: out, revoked: read(join(root, "forum/revoked.json")), featured: read(join(root, "forum/featured.json")) };
  const { snapshotAt, ...previous } = before;
  // No commit when nothing changed.
  if (!same(previous, body)) writeFileSync(path, JSON.stringify({ ...body, snapshotAt: now.toISOString() }) + "\n");
  return warnings;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , what, base] = process.argv;
  if (what === "check" && base) {
    const bad = await check(process.cwd(), base);
    for (const b of bad) console.log(`- ${b}`);
    console.log(bad.length ? "This request can't be approved yet." : "Every automatic check passed. A person still has to read the code.");
    process.exitCode = bad.length ? 1 : 0;
  } else if (what === "build") {
    for (const w of await build(process.cwd())) console.log(`::warning::${w.replaceAll("\n", " ")}`);
  } else { console.log("Use: node forum/build.mjs check <base folder> | build"); process.exitCode = 1; }
}
