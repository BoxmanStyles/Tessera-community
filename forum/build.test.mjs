import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build, changes, check, problems } from "./build.mjs";

const example = () => JSON.parse(readFileSync(new URL("./example.json", import.meta.url), "utf8"));
const repo = { id: 1, full_name: "example/night-notes", owner: { id: 5, login: "example", avatar_url: "", type: "User" }, name: "night-notes", stargazers_count: 3, forks_count: 0, open_issues_count: 0, created_at: "", pushed_at: "", archived: false, private: false, default_branch: "main", has_issues: true, has_discussions: false };
const net = (over = {}) => ({ github: async () => repo, hash: async () => ({ sha256: example().releases[0].sha256, bytes: 2048 }), ...over });
function folder(entry) {
  const root = mkdtempSync(join(tmpdir(), "forum-"));
  mkdirSync(join(root, "forum/entries"), { recursive: true });
  for (const f of ["revoked", "featured"]) writeFileSync(join(root, `forum/${f}.json`), "[]");
  if (entry) writeFileSync(join(root, "forum/entries/night-notes.json"), JSON.stringify(entry));
  return root;
}

test("the example is valid and common mistakes are found", () => {
  assert.deepEqual(problems(example(), "night-notes.json"), []);
  const bad = [
    (e) => (e.manifest.id = "../x"), (e) => (e.manifest.permissions = ["shell"]), (e) => (e.manifest.name = "a\u202eb"), (e) => (e.manifest.icon = "https://evil.example/a.png"), (e) => (e.repoId = 0),
    (e) => (e.releases[0].url = "https://github.com/other/repo/releases/download/v1/a.json"), (e) => (e.releases[0].url = "https://github.com/example/night-notes/releases/download/../x"), (e) => (e.releases[0].sha256 = "abc"), (e) => (e.releases[0].permissions = []), (e) => (e.manifest.version = "2.0.0"),
  ];
  for (const change of bad) { const e = example(); change(e); assert.notEqual(problems(e).length, 0, change.toString()); }
  assert.equal(problems(example(), "other.json").length, 1);
});

test("the first modules keep their permissions, with the ones for music", () => {
  const e = example(); e.manifest.permissions = e.releases[0].permissions = ["media", "spotify"];
  assert.deepEqual(problems(e), []);
});

test("modules made with the SDK have their own permissions and need a Tessera that knows them", () => {
  const sdk = (over = {}) => { const e = example(); Object.assign(e.manifest, { sdk: "1.0", minTessera: "1.5.0", permissions: ["storage", "board.write"], ...over }); e.releases[0].permissions = e.manifest.permissions; return e; };
  assert.deepEqual(problems(sdk()), []);
  assert.deepEqual(problems(sdk({ minTessera: "2.0.0" })), []);
  for (const bad of [{ sdk: "" }, { sdk: "one" }, { sdk: 1 }, { minTessera: "1.4.9" }, { minTessera: "1.5.0-beta.1" }, { kind: "theme" }, { permissions: ["comfy"] }, { permissions: ["files"] }]) assert.notEqual(problems(sdk(bad)).length, 0, JSON.stringify(bad));
  // Its releases from before the SDK stay valid.
  const e = sdk();
  e.releases.push({ ...example().releases[0], version: "0.9.0", permissions: ["comfy"] });
  assert.deepEqual(problems(e), []);
});

const widget = (over = {}, manifest = {}) => {
  const e = example();
  Object.assign(e.manifest, { kind: "widget", sdk: "1.1", minTessera: "1.5.0", permissions: ["storage"], widget: { size: [4, 3], min: [2, 2], max: [8, 6], refresh: 60, settings: [{ key: "city", type: "text", label: { en: "City", es: "Ciudad" }, default: "" }], ...over }, ...manifest });
  e.releases[0].permissions = e.manifest.permissions;
  return e;
};

test("a widget says its room and settings within limits", () => {
  assert.deepEqual(problems(widget()), []);
  const setting = (s) => ({ settings: [{ key: "a", type: "number", label: "A", default: 1, ...s }] });
  assert.deepEqual(problems(widget(setting({ min: 0, max: 5 }))), []);
  for (const bad of [{ size: [9, 3] }, { min: [0, 1] }, { max: [25, 6] }, { refresh: 5 }, { script: "x" }, setting({ key: "a b" }), setting({ default: 9, max: 5 }), setting({ type: "script" }), setting({ type: "choice", default: "a", options: [] }), setting({ label: { en: "A" } })]) assert.notEqual(problems(widget(bad)).length, 0, JSON.stringify(bad));
  for (const bad of [{ sdk: "1.0" }, { widget: undefined }, { kind: "module" }]) assert.notEqual(problems(widget({}, bad)).length, 0, JSON.stringify(bad));
});

test("the words for its page have limits", () => {
  const entry = (card) => { const e = example(); e.manifest.card = card; return e; };
  assert.deepEqual(problems(entry({ description: { en: "Reads", es: "Lee" }, requirements: ["8 GB"], setup: [{ en: "Open", es: "Abre" }] })), []);
  for (const bad of ["x", { description: "x".repeat(601) }, { requirements: [" "] }, { setup: Array(11).fill("a") }, { setup: ["a\u202eb"] }, { setup: [{ en: "Open" }] }]) assert.notEqual(problems(entry(bad)).length, 0, JSON.stringify(bad));
});

test("what a module brings is reviewed with it", () => {
  const provides = { commands: [{ name: "wiki", about: "Search", tool: "search" }], tools: [{ name: "search", title: { en: "Search", es: "Buscar" }, description: "Searches.", input: { type: "object", properties: { input: { type: "string" } } }, effect: "read" }], hosts: [{ host: "api.site.com", about: "Data", auth: "none" }] };
  const entry = (over = {}, manifest = {}) => { const e = example(); Object.assign(e.manifest, { sdk: "1.3", minTessera: "1.6.8", permissions: ["web"], provides: { ...provides, ...over }, ...manifest }); Object.assign(e.releases[0], { permissions: e.manifest.permissions, provides: e.manifest.provides }); return e; };
  assert.deepEqual(problems(entry()), []);
  const host = (h) => ({ hosts: [{ host: h, about: "Data", auth: "none" }] });
  for (const bad of [host("127.0.0.1"), host("printer.local"), host("*.site.com"), host("site.com:8080"), host("Site.com"), { other: [] }, { tools: [] }, { tools: [{ ...provides.tools[0], effect: "admin" }] }, { commands: [{ name: "Wiki", about: "x" }] }, { jobs: ["x.y"] }, { hosts: [] }]) assert.notEqual(problems(entry(bad)).length, 0, JSON.stringify(bad));
  for (const bad of [{ sdk: "1.2" }, { minTessera: "1.6.7" }, { kind: "widget" }, { provides: undefined }]) assert.notEqual(problems(entry({}, bad)).length, 0, JSON.stringify(bad));
  const hidden = entry(); hidden.releases[0].provides = undefined;
  assert.notEqual(problems(hidden).length, 0);
  assert.equal(changes(entry(), entry(host("other.site.com"))).length, 1);
});

test("a desktop has no permissions and its widgets are approved before it", async () => {
  const e = example();
  Object.assign(e.manifest, { kind: "desktop", permissions: [], dependencies: [{ id: "moon-phase", version: "^1.0" }] });
  e.releases[0].permissions = [];
  assert.deepEqual(problems(e), []);
  const root = folder(e);
  assert.match((await check(root, folder(), net()))[0], /moon-phase/);
  const moon = widget({}, { id: "moon-phase" });
  writeFileSync(join(root, "forum/entries/moon-phase.json"), JSON.stringify(moon));
  assert.deepEqual(await check(root, folder(), net()), []);
  e.manifest.permissions = e.releases[0].permissions = ["export"];
  assert.notEqual(problems(e).length, 0);
});

test("scenes and looks of Muse only change how things look", async () => {
  for (const kind of ["scene", "muse-look", "library", "tool"]) {
    const e = example();
    Object.assign(e.manifest, { kind, permissions: [] });
    e.releases[0].permissions = [];
    assert.deepEqual(problems(e), []);
    e.manifest.permissions = e.releases[0].permissions = ["export"];
    assert.equal(problems(e).length, 1);
  }
  const e = example();
  Object.assign(e.manifest, { kind: "scene", permissions: [], dependencies: [{ id: "moon-phase", version: "^1.0" }] });
  e.releases[0].permissions = [];
  assert.match((await check(folder(e), folder(), net()))[0], /moon-phase/);
});

test("a published version and its repository can't change", () => {
  const e = example();
  e.releases[0].sha256 = "f".repeat(64);
  assert.equal(changes(example(), e).length, 1);
  assert.equal(changes(example(), { ...example(), repoId: 2 }).length, 1);
  assert.equal(changes(example(), example()).length, 0);
});

test("a request is checked against GitHub and against the file", async () => {
  const base = folder();
  assert.deepEqual(await check(folder(example()), base, net()), []);
  assert.equal((await check(folder(example()), base, net({ github: async () => ({ ...repo, id: 9 }) }))).length, 1);
  assert.equal((await check(folder(example()), base, net({ github: async () => null }))).length, 1);
  assert.equal((await check(folder(example()), base, net({ hash: async () => ({ sha256: "0".repeat(64), bytes: 2048 }) }))).length, 1);
  assert.equal((await check(folder(), folder(example()), net())).length, 1, "entries aren't deleted");
});

test("the index keeps review dates, drops bad entries and doesn't change without reason", async () => {
  const root = folder(example());
  writeFileSync(join(root, "forum/entries/broken.json"), "{}");
  assert.equal((await build(root, new Date("2026-01-02"), net())).length, 1);
  const read = () => readFileSync(join(root, "forum/catalog.json"), "utf8");
  const first = read();
  const index = JSON.parse(first);
  assert.equal(index.entries.length, 1);
  assert.equal(index.entries[0].releases[0].reviewedAt, "2026-01-02");
  assert.equal(index.entries[0].snapshot.stars, 3);
  await build(root, new Date("2026-02-02"), net());
  assert.equal(read(), first);
  await build(root, new Date("2026-02-03"), net({ github: async () => { throw new Error("down"); } }));
  assert.equal(JSON.parse(read()).entries[0].snapshot.stars, 3, "numbers survive an outage");
});

test("whoever published it is known by number: a new name, a deleted account and an outage", async () => {
  const root = folder({ ...example(), publisher: { id: 191819890, login: "BoxmanStyles", gone: false } });
  const by = async (github) => { await build(root, new Date("2026-01-02"), net({ github })); return JSON.parse(readFileSync(join(root, "forum/catalog.json"), "utf8")).entries[0].publisher; };
  assert.deepEqual(await by(async () => repo), { id: 5, login: "example", gone: false }, "an entry can't say who published it");
  assert.deepEqual(await by(async () => ({ ...repo, owner: { ...repo.owner, login: "renamed" } })), { id: 5, login: "renamed", gone: false });
  assert.equal((await by(async () => { throw new Error("down"); })).gone, false);
  // Another repository with the same name isn't its author's.
  assert.deepEqual(await by(async (p) => (p === "/user/5" ? { login: "again" } : { ...repo, id: 9, owner: { id: 6, login: "renamed" } })), { id: 5, login: "again", gone: false });
  assert.deepEqual(await by(async () => null), { id: 5, login: "again", gone: true });
});
