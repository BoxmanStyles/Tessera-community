import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build, changes, check, problems } from "./build.mjs";

const example = () => JSON.parse(readFileSync(new URL("./example.json", import.meta.url), "utf8"));
const repo = { id: 1, full_name: "example/night-notes", owner: { login: "example", avatar_url: "", type: "User" }, name: "night-notes", stargazers_count: 3, forks_count: 0, open_issues_count: 0, created_at: "", pushed_at: "", archived: false, private: false, default_branch: "main", has_issues: true, has_discussions: false };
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
