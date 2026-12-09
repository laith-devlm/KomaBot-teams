// The pull request guard: contributors stay inside teams/<slug>/, can't touch official templates or the checks,
// sign their templates with their own GitHub name, and raise the version when a template changes.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { scopeProblems } from "../check-pr-scope.mjs";
import { addHelper, setRegistry, tempRepo, writeTemplate } from "./helpers.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function trees() {
  const base = tempRepo();
  setRegistry(base, { maintainers: ["laith-devlm"], official: ["official-one"] });
  addHelper(base, "official-one");
  writeTemplate(base, "their-bot", "bot.md", { komabot: 2, name: "Theirs", tagline: "t", release: "1.0.0", author: { name: "Sam", github: "sam-dev" }, agents: [{ key: "a", name: "A" }] }, "", {});
  const head = mkdtempSync(join(tmpdir(), "komabot-teams-head-"));
  cpSync(base, head, { recursive: true });
  return { base, head };
}
const check = (changed, author, edit) => {
  const { base, head } = trees();
  edit?.(head);
  return scopeProblems({ changed, author, baseRoot: base, headRoot: head });
};
const newBot = (github, release = "1.0.0") => (head) => writeTemplate(head, "new-bot", "bot.md", { komabot: 2, name: "New", tagline: "t", release, author: { name: "Ana", github }, agents: [{ key: "a", name: "A" }] }, "", {});

describe("pull request scope", () => {
  it("lets a contributor add a template signed with their own GitHub name", () => {
    const result = check(["teams/new-bot/bot.md", "teams/new-bot/README.md", "teams/new-bot/team.komateam.json", "packages/new-bot.md", "catalog.json"], "ana-dev", newBot("ana-dev"));
    assert.deepEqual(result.problems, []);
    assert.equal(result.maintainer, false);
  });
  it("blocks a contributor from changing the checks, registry, workflows, CODEOWNERS or package files", () => {
    for (const path of ["scripts/validate.mjs", "scripts/lib/scan.mjs", "scripts/tests/fixtures/templates/clean-helper/bot.md", "schema/team.komateam.schema.json", "registry/official.json", "registry/revoked.json",
      ".github/workflows/validate.yml", ".github/CODEOWNERS", "package.json", "package-lock.json", "LICENSE", "NOTICE", "FORMAT.md", "docs/ADAPTING.md", "README.md"]) {
      const result = check([path], "ana-dev");
      assert.ok(result.problems.some((p) => p.startsWith(path + ": only maintainers")), path);
    }
  });
  it("blocks a generated playbook changed without its template", () => {
    assert.ok(check(["packages/official-one.md"], "ana-dev").problems.some((p) => /only together with its template/.test(p)));
  });
  it("blocks a contributor from changing an official template", () => {
    const result = check(["teams/official-one/bot.md"], "ana-dev");
    assert.ok(result.problems.some((p) => /official template; only maintainers/.test(p)));
  });
  it("requires author.github to be the pull request author", () => {
    assert.ok(check(["teams/new-bot/bot.md"], "ana-dev", newBot("someone-else")).problems.some((p) => /but this pull request is from ana-dev/.test(p)));
    assert.ok(check(["teams/new-bot/bot.md"], "ana-dev", newBot(undefined)).problems.some((p) => /author.github is required/.test(p)));
  });
  it("keeps a community template with its author and asks for a new release on every change", () => {
    const edit = (release, github = "sam-dev") => (head) => writeTemplate(head, "their-bot", "bot.md", { komabot: 2, name: "Theirs v2", tagline: "t", release, author: { name: "Sam", github }, agents: [{ key: "a", name: "A" }] }, "", {});
    assert.ok(check(["teams/their-bot/bot.md"], "ana-dev", edit("1.1.0", "ana-dev")).problems.some((p) => /belongs to sam-dev/.test(p)));
    assert.ok(check(["teams/their-bot/bot.md"], "sam-dev", edit("1.0.0")).problems.some((p) => /raise the version/.test(p)));
    assert.deepEqual(check(["teams/their-bot/bot.md"], "sam-dev", edit("1.1.0")).problems, []);
  });
  it("lets a maintainer change tooling, but still asks for a new release", () => {
    assert.deepEqual(check(["scripts/validate.mjs", "registry/official.json", ".github/workflows/validate.yml"], "laith-devlm").problems, []);
    const edit = (head) => writeTemplate(head, "official-one", "bot.md", { komabot: 2, name: "Changed", tagline: "t", release: "1.0.0", author: { name: "Test Helper", github: "test-helper" }, agents: [{ key: "a", name: "A" }] }, "", {});
    const result = check(["teams/official-one/bot.md"], "Laith-DevLM", edit);
    assert.equal(result.maintainer, true);
    assert.ok(result.problems.some((p) => /raise the version/.test(p)));
  });
});

describe("the CI workflow", () => {
  const workflow = readFileSync(join(REPO, ".github/workflows/validate.yml"), "utf8");
  it("is read-only, never uses pull_request_target and pins every action to a commit", () => {
    assert.match(workflow, /^permissions:\n  contents: read$/m);
    const code = workflow.split("\n").filter((line) => !line.trim().startsWith("#")).join("\n");
    assert.doesNotMatch(code, /pull_request_target/);
    assert.doesNotMatch(code, /secrets\./);
    const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
    assert.ok(uses.length >= 3);
    for (const action of uses) assert.match(action, /@[0-9a-f]{40}$/, action);
  });
  it("runs the base branch's checks against pull requests", () => {
    assert.match(workflow, /node base\/scripts\/check-pr-scope\.mjs --head pr/);
    assert.match(workflow, /node base\/scripts\/build-catalog\.mjs --check --root pr/);
    assert.match(workflow, /node base\/scripts\/validate\.mjs --root pr/);
    assert.match(workflow, /node base\/scripts\/check-outputs\.mjs --root pr/);
    assert.match(workflow, /PR_AUTHOR: \$\{\{ github\.event\.pull_request\.user\.login \}\}/);
  });
  it("treats the pull request checkout as data: no credentials, no install, no scripts from it", () => {
    const code = workflow.split("\n").filter((line) => !line.trim().startsWith("#")).join("\n");
    const checkouts = code.split("actions/checkout@").length - 1;
    assert.equal((code.match(/persist-credentials: false/g) ?? []).length, checkouts);
    for (const line of code.split("\n").filter((l) => /\bnpm (ci|install|i)\b/.test(l))) assert.match(line, /npm ci --ignore-scripts$/, line);
    const guard = code.slice(code.indexOf("pr-guard:"));
    assert.match(guard, /working-directory: base\n\s+run: npm ci --ignore-scripts/);
    assert.doesNotMatch(guard, /node pr\/|--prefix pr|cd pr\b|npm (test|run)/);
    assert.match(guard, /cache-dependency-path: base\/package-lock\.json/);
  });
  it("has CODEOWNERS covering the sensitive paths", () => {
    const owners = readFileSync(join(REPO, ".github/CODEOWNERS"), "utf8");
    for (const path of ["*", "/scripts/", "/schema/", "/registry/", "/.github/", "/package.json", "/package-lock.json", "/LICENSE", "/NOTICE", "/catalog.json", "/packages/", "/.gitattributes"]) {
      assert.match(owners, new RegExp("^" + path.replace(/[.*/]/g, (c) => "\\" + c) + " @laith-devlm$", "m"), path);
    }
  });
});
