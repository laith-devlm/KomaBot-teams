// Permanent guard: identifiers of the earlier format must never come back, in any file or folder name, any tracked
// text, JSON or binary file, or any generated output. The detector (scripts/lib/legacy.mjs) builds the names from
// fragments, and so does this file, so neither contains them. validate.mjs runs the same detector on every tree,
// which puts it in the pull request guard too.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { hasLegacy, legacyHits, legacyInBytes, treeFiles } from "../lib/legacy.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const letters = (...parts) => parts.join("");
const A = ["m", "a", "u", "s"], B = ["b", "o", "t", "m", "r", "r"], C = ["m", "i", "l", "i", "n", "d"];
const a = A.join(""), b = B.join(""), c = C.join("");

function trackedFiles() {
  if (existsSync(join(REPO, ".git"))) {
    try { return execFileSync("git", ["-C", REPO, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean); } catch { /* fall back */ }
  }
  return treeFiles(REPO).filter((f) => !f.endsWith("/"));
}

describe("legacy identifier guard", () => {
  it("finds none in any tracked file, its folders, its text, JSON or binary content, or the generated outputs", () => {
    const files = trackedFiles();
    assert.ok(files.length > 50, "expected the repository's files");
    for (const generated of ["catalog.json", "registry/releases.json"]) assert.ok(files.includes(generated) || existsSync(join(REPO, generated)), generated);
    const folders = new Set();
    for (const file of files) { const parts = file.split("/"); for (let i = 1; i < parts.length; i += 1) folders.add(parts.slice(0, i).join("/") + "/"); }
    assert.deepEqual(legacyHits(REPO, [...folders, ...files]), []);
  });
  it("catches case, separators, spacing and compounds", () => {
    for (const text of [
      "format: open" + a.toUpperCase() + ".team", a + "-bot", a + "_bot", "open " + a, "Open" + a[0].toUpperCase() + a.slice(1),
      A.join(" "), A.join("-"), A.join("_"), A.join("."), letters(a, "team") + ".json",
      b.toUpperCase() + ": 1", B.slice(0, 3).join("") + "-" + B.slice(3).join(""), B.slice(0, 3).join("") + " " + B.slice(3).join(""), C.join(" "), c,
    ]) assert.ok(hasLegacy(text), JSON.stringify(text));
  });
  it("catches zero-width, invisible, accented, full-width, look-alike and escaped forms", () => {
    const zw = ["\u200b", "\u200c", "\u200d", "\u2060", "\ufeff", "\u00ad"];
    for (const mark of zw) assert.ok(hasLegacy(A.join(mark)), "U+" + mark.codePointAt(0).toString(16));
    assert.ok(hasLegacy(a[0] + "\u0430" + a.slice(2)), "Cyrillic a");
    assert.ok(hasLegacy(a.slice(0, 3) + "\u0455"), "Cyrillic s");
    assert.ok(hasLegacy("\u043c" + a.slice(1)), "Cyrillic m");
    assert.ok(hasLegacy(a.slice(0, 2) + "\u03c5" + a[3]), "Greek u");
    assert.ok(hasLegacy([...a].map((ch) => String.fromCodePoint(ch.codePointAt(0) + 0xfee0)).join("")), "full-width");
    assert.ok(hasLegacy(a.slice(0, 1) + "a\u0301" + a.slice(2)), "combining accent");
    assert.ok(hasLegacy("\\u00" + a.codePointAt(0).toString(16) + a.slice(1)), "JSON escape");
    assert.ok(hasLegacy("&#x" + a.codePointAt(0).toString(16) + ";" + a.slice(1)), "HTML entity");
  });
  it("reads binary files as Latin-1 and UTF-16 too", () => {
    assert.deepEqual(legacyInBytes(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0]), Buffer.from(a, "latin1"), Buffer.from([0, 1])])).includes("binary"), true);
    assert.deepEqual(legacyInBytes(Buffer.concat([Buffer.from([0, 0, 1]), Buffer.from(b, "utf16le")])).includes("binary"), true);
    assert.deepEqual(legacyInBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3])), []);
  });
  it("catches them in file and folder names", () => {
    assert.ok(hasLegacy("teams/" + a + "-desk/"));
    assert.ok(hasLegacy("teams/desk/" + letters("x.", a, "team.json")));
  });
  it("leaves ordinary words alone", () => {
    for (const text of ["drama users", "museum", "Maui", "ma us", "a mill index", "bottom rr", "mouse", "amuse", "bot memory"]) assert.equal(hasLegacy(text), false, text);
  });
});
