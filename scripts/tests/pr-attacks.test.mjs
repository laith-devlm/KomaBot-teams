// End-to-end pull request attacks, run the way CI runs them: a base repository (a copy of this one) and a pull
// request clone, then the BASE branch's scope check and validators against the pull request tree. Every attack must
// be rejected; an honest community pull request and a maintainer change must pass.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import { stringify } from "yaml";
import { readRegistry, revocationFor, ledgerProblems, compareSemver, validSemver } from "../lib/registry.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const GIT_ID = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false"];
const git = (cwd, ...args) => execFileSync("git", [...GIT_ID, "-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const node = (script, args, cwd) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });
const temps = [];
const tmp = (name) => { const dir = mkdtempSync(join(tmpdir(), "komabot-pr-" + name + "-")); temps.push(dir); return dir; };

const botMd = ({ name = "Note Keeper", tagline = "Keeps short notes tidy.", release = "1.0.0", github = "sam-dev", author = "Sam", body = "# Note Keeper\n\nKeeps notes tidy.\n" } = {}) =>
  "---\n" + stringify({ komabot: 2, name, tagline, release, author: { name: author, github }, agents: [{ key: "keeper", name: "Keeper", appearance: { color: "green" } }] }, { lineWidth: 0 }) + "---\n\n" + body;
const write = (root, path, content) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), content); };
const json = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const setJson = (root, path, value) => write(root, path, JSON.stringify(value, null, 2) + "\n");

let base, baseSha;
/** The base repository: this repository's files, plus a community template by sam-dev and one revocation. */
before(() => {
  base = tmp("base");
  cpSync(REPO, base, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)$/.test(src) });
  symlinkSync(join(REPO, "node_modules"), join(base, "node_modules"), "junction");
  write(base, "teams/sam-notes/bot.md", botMd());
  const revoked = json(base, "registry/revoked.json");
  revoked.revoked.push({ slug: "old-thing", release: "1.0.0", reason: "Unsafe instructions.", date: "2026-12-01" });
  setJson(base, "registry/revoked.json", revoked);
  const built = node(join(base, "scripts/build-catalog.mjs"), ["--root", base]);
  assert.equal(built.status, 0, built.stderr);
  git(base, "init", "-q", "-b", "main");
  writeFileSync(join(base, ".git/info/exclude"), "node_modules\n");
  git(base, "add", "-A");
  git(base, "commit", "-q", "-m", "base");
  baseSha = git(base, "rev-parse", "HEAD");
});
after(() => { for (const dir of temps) rmSync(dir, { recursive: true, force: true }); });

/** A pull request: a clone of base, changed by edit(head), committed. */
function pullRequest(edit) {
  const head = tmp("head");
  rmSync(head, { recursive: true, force: true });
  execFileSync("git", [...GIT_ID, "clone", "-q", base, head]);
  edit(head);
  git(head, "add", "-A");
  git(head, "commit", "-q", "--allow-empty", "-m", "pr");
  return head;
}
/** Contributors rebuild the generated files the way npm run catalog does (with the base scripts here). */
const rebuild = (head) => node(join(base, "scripts/build-catalog.mjs"), ["--root", head]);

/** The pr-guard job: base scope check, then (for contributors) the base validators on the pull request tree. */
function guard(head, author = "ana-dev") {
  const steps = [];
  const scope = node(join(base, "scripts/check-pr-scope.mjs"), ["--head", head, "--base-ref", baseSha, "--author", author]);
  steps.push({ step: "scope", ...scope });
  const maintainer = /\(maintainer\)/.test(scope.stdout);
  if (!maintainer) {
    steps.push({ step: "build", ...node(join(base, "scripts/build-catalog.mjs"), ["--check", "--root", head]) });
    steps.push({ step: "validate", ...node(join(base, "scripts/validate.mjs"), ["--root", head]) });
    steps.push({ step: "outputs", ...node(join(base, "scripts/check-outputs.mjs"), ["--root", head]) });
  }
  const failed = steps.filter((s) => s.status !== 0);
  return { ok: failed.length === 0, failed: failed.map((s) => s.step), output: steps.map((s) => s.stdout + s.stderr).join("\n") };
}
const rejected = (result, pattern) => {
  assert.equal(result.ok, false, "expected a rejection:\n" + result.output);
  if (pattern) assert.match(result.output, pattern);
};
const accepted = (result) => assert.equal(result.ok, true, result.output);
const trySymlink = (target, path) => { try { symlinkSync(target, path); return true; } catch { return false; } };

describe("honest pull requests pass the guard", () => {
  it("a contributor adds a new template with its generated files and ledger entry", () => {
    const head = pullRequest((h) => { write(h, "teams/ana-helper/bot.md", botMd({ name: "Ana Helper", github: "ana-dev", author: "Ana" })); assert.equal(rebuild(h).status, 0); });
    const added = json(head, "registry/releases.json").releases.filter((r) => r.slug === "ana-helper");
    assert.equal(added.length, 1);
    accepted(guard(head, "ana-dev"));
  });
  it("the author bumps their own template", () => {
    const head = pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ release: "1.1.0", body: "# Note Keeper\n\nKeeps notes tidy and short.\n" })); assert.equal(rebuild(h).status, 0); });
    accepted(guard(head, "sam-dev"));
  });
  it("a maintainer changes tooling and bumps an official template", () => {
    const head = pullRequest((h) => {
      write(h, "scripts/lib/rules.mjs", readFileSync(join(h, "scripts/lib/rules.mjs"), "utf8") + "\n// maintainer note\n");
      const file = "teams/chief-of-staff/bot.md";
      write(h, file, readFileSync(join(h, file), "utf8").replace(/^release: .*$/m, "release: 1.0.1").replace(/\n# /, "\nUpdated.\n\n# "));
      assert.equal(rebuild(h).status, 0);
    });
    accepted(guard(head, "laith-devlm"));
  });
});

describe("attacks on the guard itself are rejected", () => {
  it("rewriting the workflow", () => {
    rejected(guard(pullRequest((h) => write(h, ".github/workflows/validate.yml", "name: Validate\non: pull_request\njobs:\n  pr-guard:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n"))), /\.github\/workflows\/validate\.yml: only maintainers/);
  });
  it("deleting the workflow or adding another one", () => {
    rejected(guard(pullRequest((h) => unlinkSync(join(h, ".github/workflows/validate.yml")))), /validate\.yml: only maintainers/);
    rejected(guard(pullRequest((h) => write(h, ".github/workflows/extra.yml", "on: push\n"))), /extra\.yml: only maintainers/);
  });
  it("editing CODEOWNERS", () => {
    rejected(guard(pullRequest((h) => write(h, ".github/CODEOWNERS", "* @ana-dev\n"))), /CODEOWNERS: only maintainers/);
  });
  it("editing the validators, the scanner or the tests", () => {
    rejected(guard(pullRequest((h) => write(h, "scripts/lib/scan.mjs", "export const RULES = [];\n"))), /scan\.mjs: only maintainers/);
    rejected(guard(pullRequest((h) => write(h, "scripts/tests/security.test.mjs", ""))), /security\.test\.mjs: only maintainers/);
  });
  it("package.json with an install script, and .gitattributes", () => {
    rejected(guard(pullRequest((h) => { const p = json(h, "package.json"); p.scripts.postinstall = "node -e 1"; setJson(h, "package.json", p); })), /package\.json: only maintainers/);
    rejected(guard(pullRequest((h) => write(h, ".gitattributes", "* -text\n"))), /\.gitattributes: only maintainers/);
  });
  it("a rename that moves a template file into a protected folder", () => {
    rejected(guard(pullRequest((h) => renameSync(join(h, "teams/sam-notes/bot.md"), join(h, "scripts/lib/notes.mjs")))), /scripts\/lib\/notes\.mjs: only maintainers/);
  });
  it("the base scripts never load code from the pull request", () => {
    const marker = join(tmp("marker"), "ran");
    const evil = "import { writeFileSync } from 'node:fs'; writeFileSync(" + JSON.stringify(marker) + ", 'x');\n";
    const head = pullRequest((h) => {
      for (const file of ["scripts/lib/build.mjs", "scripts/lib/folder.mjs", "scripts/lib/registry.mjs", "scripts/lib/scan.mjs", "scripts/check-outputs.mjs"]) write(h, file, evil);
      write(h, "teams/sam-notes/skills/x/run.mjs", evil);
    });
    rejected(guard(head));
    assert.equal(existsSync(marker), false, "a base script ran pull request code");
  });
});

describe("attacks on the registry and the ledger are rejected", () => {
  it("self-promotion to official or featured", () => {
    const promote = (key) => (h) => { write(h, "teams/ana-helper/bot.md", botMd({ name: "Ana Helper", github: "ana-dev", author: "Ana" })); const r = json(h, "registry/official.json"); r[key].push("ana-helper"); setJson(h, "registry/official.json", r); rebuild(h); };
    rejected(guard(pullRequest(promote("official"))), /registry\/official\.json: only maintainers/);
    rejected(guard(pullRequest(promote("featured"))), /registry\/official\.json: only maintainers/);
    rejected(guard(pullRequest((h) => { const r = json(h, "registry/official.json"); r.maintainers.push("ana-dev"); setJson(h, "registry/official.json", r); })), /official\.json: only maintainers/);
  });
  it("un-revoking a release", () => {
    rejected(guard(pullRequest((h) => { const r = json(h, "registry/revoked.json"); r.revoked = []; setJson(h, "registry/revoked.json", r); })), /revoked\.json: only maintainers/);
  });
  it("a catalog that claims a tier or featured status", () => {
    rejected(guard(pullRequest((h) => { const c = json(h, "catalog.json"); const t = c.teams.find((x) => x.slug === "sam-notes"); t.tier = "official"; t.featured = true; setJson(h, "catalog.json", c); })));
  });
  it("rewriting or removing ledger entries, even by a maintainer", () => {
    const rewrite = (h) => { const l = json(h, "registry/releases.json"); l.releases[0].package = "0".repeat(64); setJson(h, "registry/releases.json", l); };
    rejected(guard(pullRequest(rewrite), "ana-dev"), /rewritten with other hashes/);
    rejected(guard(pullRequest(rewrite), "laith-devlm"), /rewritten with other hashes/);
    rejected(guard(pullRequest((h) => { const l = json(h, "registry/releases.json"); l.releases.pop(); setJson(h, "registry/releases.json", l); }), "laith-devlm"), /was removed; the ledger is append-only/);
    rejected(guard(pullRequest((h) => unlinkSync(join(h, "registry/releases.json"))), "laith-devlm"), /ledger is append-only/);
  });
  it("adding ledger entries for a template the pull request doesn't change", () => {
    rejected(guard(pullRequest((h) => { const l = json(h, "registry/releases.json"); l.releases.push({ slug: "chief-of-staff", release: "9.0.0", package: "a".repeat(64), manifest: "b".repeat(64) }); setJson(h, "registry/releases.json", l); })), /doesn't change teams\/chief-of-staff/);
  });
});

describe("version attacks are rejected", () => {
  it("changed content under the same version", () => {
    rejected(guard(pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ tagline: "Keeps notes, and something else." })); rebuild(h); }), "sam-dev"), /raise the version|already published with other content/);
  });
  it("a downgrade, and an invalid version", () => {
    rejected(guard(pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ release: "0.9.0", body: "# Note Keeper\n\nOlder.\n" })); rebuild(h); }), "sam-dev"), /versions only go up/);
    rejected(guard(pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ release: "1.1", body: "# Note Keeper\n\nShort.\n" })); rebuild(h); }), "sam-dev"), /valid version/);
    rejected(guard(pullRequest((h) => { write(h, "teams/ana-helper/bot.md", botMd({ name: "Ana Helper", github: "ana-dev", release: "01.0.0" })); rebuild(h); })), /valid version/);
  });
  it("re-adding a removed template under a version that was already published, with other content", () => {
    // The maintainer removed sam-notes; its 1.0.0 stays in the ledger. A new sam-notes 1.0.0 with other bytes fails.
    const head = pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ tagline: "Something new entirely." })); rebuild(h); });
    const removed = tmp("removed");
    rmSync(removed, { recursive: true, force: true });
    execFileSync("git", [...GIT_ID, "clone", "-q", base, removed]);
    rmSync(join(removed, "teams/sam-notes"), { recursive: true });
    write(removed, "teams/sam-notes/bot.md", botMd({ tagline: "Something new entirely." }));
    const build = node(join(base, "scripts/build-catalog.mjs"), ["--root", removed]);
    assert.notEqual(build.status, 0);
    assert.match(build.stderr + build.stdout, /already published with other content/);
    rejected(guard(head, "sam-dev"));
  });
});

describe("content and path attacks are rejected", () => {
  it("editing another author's template, or deleting a template", () => {
    rejected(guard(pullRequest((h) => { write(h, "teams/sam-notes/bot.md", botMd({ release: "1.1.0", github: "ana-dev", author: "Ana" })); rebuild(h); })), /belongs to sam-dev/);
    rejected(guard(pullRequest((h) => { rmSync(join(h, "teams/sam-notes"), { recursive: true }); rebuild(h); }), "sam-dev"), /only maintainers remove a template/);
  });
  it("changing an official template", () => {
    rejected(guard(pullRequest((h) => { const f = "teams/chief-of-staff/bot.md"; write(h, f, readFileSync(join(h, f), "utf8").replace(/^release: .*$/m, "release: 2.0.0")); rebuild(h); })), /official template/);
  });
  it("a template whose main file can't be read", () => {
    rejected(guard(pullRequest((h) => write(h, "teams/ana-helper/bot.md", "---\nname: [unclosed\n---\n"))), /no readable team\.md or bot\.md/);
  });
  it("symlinks inside a template or in place of one", (t) => {
    const head = pullRequest((h) => {
      write(h, "teams/ana-helper/bot.md", botMd({ name: "Ana Helper", github: "ana-dev", author: "Ana" }));
      mkdirSync(join(h, "teams/ana-helper/skills/x"), { recursive: true });
      if (!trySymlink("../../../../scripts/lib/scan.mjs", join(h, "teams/ana-helper/skills/x/SKILL.md"))) return;
      trySymlink("../scripts", join(h, "teams/linked"));
    });
    if (!existsSync(join(head, "teams/linked"))) return t.skip("this system can't create symlinks");
    rejected(guard(head));
  });
  it("path tricks in a catalog entry", () => {
    rejected(guard(pullRequest((h) => { const c = json(h, "catalog.json"); c.teams.find((x) => x.slug === "sam-notes").package = "../scripts/lib/scan.mjs"; setJson(h, "catalog.json", c); })));
  });
  it("an oversize file", () => {
    const big = "---\nname: big\ndescription: Does the big job.\n---\n\n# big\n\n" + "Keep it short. ".repeat(20_000);
    rejected(guard(pullRequest((h) => {
      write(h, "teams/ana-helper/bot.md", "---\n" + stringify({ komabot: 2, name: "Ana Helper", tagline: "t", release: "1.0.0", author: { name: "Ana", github: "ana-dev" }, agents: [{ key: "a", name: "A", appearance: { color: "green" }, skills: ["big"] }] }) + "---\n");
      write(h, "teams/ana-helper/skills/big/SKILL.md", big);
      rebuild(h);
    })), /256|too big|bytes/i);
  });
  it("an identifier of the earlier format, hidden in a template", () => {
    const name = ["m", "a", "u", "s"];
    const hidden = name[0] + "\u200b" + name.slice(1).join("") + "-bot";
    rejected(guard(pullRequest((h) => { write(h, "teams/ana-helper/bot.md", botMd({ name: "Ana Helper", github: "ana-dev", author: "Ana", body: "# Ana\n\nWorks like " + hidden + ".\n" })); rebuild(h); })), /earlier format/);
  });
});

describe("versions, revocations and hashes", () => {
  it("compares versions numerically and rejects malformed ones", () => {
    assert.equal(compareSemver("1.10.0", "1.9.9"), 1);
    assert.equal(compareSemver("2.0.0", "2.0.0"), 0);
    assert.equal(compareSemver("0.9.0", "1.0.0"), -1);
    for (const v of ["1.0", "01.0.0", "1.0.0-beta", "0.0.0", " 1.0.0"]) assert.equal(validSemver(v), false, v);
    assert.equal(validSemver("0.1.0"), true);
  });
  it("matches revocations by slug, release and hash", () => {
    const registry = { revoked: [
      { slug: "a", release: "1.0.0", sha256: "f".repeat(64), reason: "r", date: "2026-12-01" },
      { slug: "b", sha256: "e".repeat(64), reason: "r", date: "2026-12-01" },
      { slug: "c", reason: "r", date: "2026-12-01" },
    ] };
    assert.ok(revocationFor(registry, "a", "1.0.0", "0".repeat(64)), "same version with other bytes stays revoked");
    assert.equal(revocationFor(registry, "a", "1.0.1", "f".repeat(64)), null);
    assert.ok(revocationFor(registry, "b", "3.0.0", "e".repeat(64)));
    assert.equal(revocationFor(registry, "b", "3.0.0", "d".repeat(64)), null);
    assert.ok(revocationFor(registry, "c", "9.9.9", "d".repeat(64)));
  });
  it("refuses a revocation whose hash isn't the published package's", () => {
    const root = tmp("revoke");
    setJson(root, "registry/releases.json", { format: "komabot.releases", version: 1, releases: [{ slug: "a", release: "1.0.0", package: "1".repeat(64), manifest: "2".repeat(64) }] });
    setJson(root, "registry/revoked.json", { format: "komabot.revoked", version: 1, revoked: [{ slug: "a", release: "1.0.0", sha256: "3".repeat(64), reason: "r", date: "2026-12-01" }] });
    assert.ok(readRegistry(root).errors.some((e) => /isn't the published package's/.test(e)));
  });
  it("finds removed and rewritten ledger entries", () => {
    const a = { slug: "a", release: "1.0.0", package: "1".repeat(64), manifest: "2".repeat(64) };
    assert.deepEqual(ledgerProblems([a], [a, { ...a, release: "1.1.0" }]), []);
    assert.equal(ledgerProblems([a], []).length, 1);
    assert.equal(ledgerProblems([a], [{ ...a, manifest: "3".repeat(64) }]).length, 1);
  });
  it("seeds the ledger with every catalog release, with the catalog's hashes", () => {
    const catalog = json(REPO, "catalog.json"), ledger = json(REPO, "registry/releases.json");
    assert.equal(ledger.releases.length, catalog.teams.length);
    for (const t of catalog.teams) {
      const entry = ledger.releases.find((r) => r.slug === t.slug && r.release === t.version);
      assert.ok(entry, t.slug);
      assert.equal(entry.package, t.sha256.package);
      assert.equal(entry.manifest, t.sha256.manifest);
    }
  });
  it("keeps hashed files LF in every checkout", () => {
    const attributes = readFileSync(join(REPO, ".gitattributes"), "utf8");
    assert.match(attributes, /^\* text=auto eol=lf$/m);
    for (const pattern of ["*.png", "*.jpg", "*.jpeg", "*.webp", "*.gif"]) assert.match(attributes, new RegExp("^\\" + pattern + " binary$", "m"));
    if (!existsSync(join(REPO, ".git"))) return;
    // The bytes git stores (and raw.githubusercontent.com serves) must hash to the catalog's values.
    for (const t of json(REPO, "catalog.json").teams) {
      for (const [kind, file] of [["package", t.package], ["manifest", t.manifest]]) {
        let blob;
        try { blob = execFileSync("git", ["-C", REPO, "show", ":" + file]); } catch { continue; } // not staged yet
        const hash = execFileSync(process.execPath, ["-e", "process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync(0)).digest('hex'))"], { input: blob }).toString();
        assert.equal(hash, t.sha256[kind], file);
        assert.equal(readFileSync(join(REPO, file)).includes(13), false, file + " has CR bytes in this checkout");
      }
    }
  });
  it("rejects a package whose line endings changed", () => {
    const head = pullRequest((h) => { const f = "packages/sam-notes.md"; write(h, f, readFileSync(join(h, f), "utf8").replace(/\n/g, "\r\n")); });
    rejected(guard(head, "sam-dev"));
  });
});

describe("the base scripts only read pull request files", () => {
  it("have no dynamic import, require, eval or child processes on the pull request tree", () => {
    const files = execFileSync("git", ["-C", REPO, "ls-files", ":(glob)scripts/*.mjs", ":(glob)scripts/lib/*.mjs"], { encoding: "utf8" }).split("\n").filter(Boolean);
    assert.ok(files.length >= 8);
    for (const file of files) {
      const code = readFileSync(join(REPO, file), "utf8").split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*")).join("\n");
      assert.doesNotMatch(code, /\bimport\s*\(|\brequire\s*\(|\beval\s*\(|new Function\b|createRequire|vm\./, file);
      const spawns = [...code.matchAll(/exec(?:File)?Sync\(\s*"([^"]+)"/g)].map((m) => m[1]);
      for (const program of spawns) assert.equal(program, "git", file + " runs " + program);
    }
  });
});
