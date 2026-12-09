// Permanent guard: identifiers of the earlier format must never come back. The patterns are built from fragments, so
// this file doesn't contain them itself.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LEGACY = new RegExp([["ma", "us"], ["bot", "mrr"], ["mil", "ind"]].map((parts) => parts.join("")).join("|"), "i");

function trackedFiles() {
  if (existsSync(join(REPO, ".git"))) {
    try { return execFileSync("git", ["-C", REPO, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean); } catch { /* fall back */ }
  }
  const out = [];
  const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.name === "node_modules" || e.name === ".git") continue; const p = join(dir, e.name); e.isDirectory() ? walk(p) : out.push(relative(REPO, p).split("\\").join("/")); } };
  walk(REPO);
  return out;
}

describe("legacy identifier guard", () => {
  it("finds no earlier-format identifiers in any tracked file name or content", () => {
    const files = trackedFiles();
    assert.ok(files.length > 50, "expected the repository's files");
    const hits = [];
    for (const file of files) {
      if (LEGACY.test(file)) hits.push(file + " (name)");
      if (!existsSync(join(REPO, file))) continue;
      readFileSync(join(REPO, file), "utf8").split("\n").forEach((line, i) => { if (LEGACY.test(line)) hits.push(file + ":" + (i + 1)); });
    }
    assert.deepEqual(hits, []);
  });
  it("would catch them", () => {
    assert.ok(LEGACY.test("format: open" + "MA" + "US.team"));
    assert.ok(LEGACY.test("BOT" + "mrr: 1"));
  });
});
