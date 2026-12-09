// Pull request guard. CI runs this file from the BASE branch checkout, so a pull request can't weaken it.
//   node base/scripts/check-pr-scope.mjs --head <pr checkout> --base-ref <base sha> --author <github login>
// The base tree is this script's own repository; the head tree is the pull request. It only reads and parses the
// pull request's files (never imports, requires or runs them), and never follows symlinks out of the tree.
//
// Rules for contributors who aren't maintainers (registry/official.json, read from the base tree):
//   - Only teams/<slug>/** may change, plus the generated catalog.json, packages/<slug>.md and new entries for those
//     slugs in registry/releases.json. Generated files must equal a fresh build; the next CI step checks that with
//     the base branch's scripts.
//   - Protected files (workflows, CODEOWNERS, scripts, schema, registry, package files, legal and policy docs) must be
//     byte-identical to the base tree. This is compared file by file, separately from git's list of changed paths.
//   - Official templates are changed only by maintainers, and only maintainers remove a template.
//   - author.github of a new or changed template must be the pull request author, and an existing template keeps
//     its author.
// Rules for everyone:
//   - A template whose files change needs a release strictly greater than the base's (SemVer); a new template needs a
//     valid release.
//   - registry/releases.json is append-only: no release may be removed or get other hashes.
// None of this binds a pull request that rewrites .github/workflows/ itself: on pull_request GitHub runs the pull
// request's copy of the workflow. Only a ruleset that requires this check and a CODEOWNERS review closes that.
import { appendFileSync, existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { splitFrontmatter } from "./lib/folder.mjs";
import { compareSemver, ledgerProblems, readLedger, readRegistry, validSemver } from "./lib/registry.mjs";
import { MAIN_FILES, REGISTRY_FILES, SLUG } from "./lib/rules.mjs";

const TEMPLATE_PATH = /^teams\/([^/]+)\/(.+)$/;
const PACKAGE_PATH = /^packages\/([^/]+)\.md$/;
/** Files and folders contributors can't change. Folders end with "/". */
export const PROTECTED = [".github/", "scripts/", "schema/", "registry/", "docs/", "package.json", "package-lock.json",
  ".gitattributes", ".gitignore", ".npmrc", ".nvmrc", "CODEOWNERS", "LICENSE", "NOTICE", "SECURITY.md", "CONTRIBUTING.md", "FORMAT.md", "README.md"];
const isProtected = (path) => PROTECTED.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));

const kind = (path) => { try { return lstatSync(path); } catch { return null; } };

/** The template's frontmatter in a tree; null when the folder has no main file; undefined when it can't be read. */
function templateMeta(root, slug) {
  for (const main of MAIN_FILES) {
    const stat = kind(join(root, "teams", slug, main));
    if (!stat) continue;
    if (!stat.isFile()) return undefined; // a symlink or folder in place of the main file
    try {
      const meta = splitFrontmatter(readFileSync(join(root, "teams", slug, main), "utf8")).meta;
      return meta && typeof meta === "object" ? meta : undefined;
    } catch { return undefined; }
  }
  return kind(join(root, "teams", slug)) ? undefined : null;
}

/** Every protected path, with a fingerprint of its bytes (or symlink target), in a tree. */
function protectedFiles(root) {
  const out = new Map();
  const visit = (rel) => {
    const stat = kind(join(root, rel));
    if (!stat) return;
    if (stat.isSymbolicLink()) out.set(rel, "link:" + readlinkSync(join(root, rel)));
    else if (stat.isDirectory()) for (const name of readdirSync(join(root, rel))) visit(rel + "/" + name);
    else if (stat.isFile()) out.set(rel, readFileSync(join(root, rel)).toString("base64"));
    else out.set(rel, "special");
  };
  for (const p of PROTECTED) visit(p.replace(/\/$/, ""));
  return out;
}

/** Protected paths that differ between two trees (added, removed or changed). releases.json is compared separately. */
export function protectedDifferences(baseRoot, headRoot) {
  const base = protectedFiles(baseRoot), head = protectedFiles(headRoot);
  const out = [];
  for (const [path, print] of head) if (base.get(path) !== print) out.push(path);
  for (const path of base.keys()) if (!head.has(path)) out.push(path);
  return out.filter((p) => p !== REGISTRY_FILES.releases).sort();
}

/**
 * Problems with a pull request. changed: repository paths changed between base and head (git diff --no-renames, so a
 * rename shows both paths). Returns { problems, maintainer, slugs }.
 */
export function scopeProblems({ changed, author, baseRoot, headRoot }) {
  const problems = new Set();
  const add = (m) => problems.add(m);
  const registry = readRegistry(baseRoot);
  const login = String(author ?? "").toLowerCase();
  const maintainer = login !== "" && registry.maintainers.includes(login);
  const slugs = new Set();
  const OUTSIDE = ": only maintainers change files outside teams/<slug>/ (workflows, CODEOWNERS, scripts, schema, registry, package files, docs, LICENSE, NOTICE)";
  for (const raw of changed) {
    const path = String(raw);
    const template = path.match(TEMPLATE_PATH);
    if (template && !isProtected(path)) { slugs.add(template[1]); continue; }
    if (maintainer) continue;
    if (path === "catalog.json" || path === REGISTRY_FILES.releases || PACKAGE_PATH.test(path)) continue; // checked below and by the build check
    add(path + OUTSIDE);
  }
  if (!maintainer) {
    // Independent of git's list: compare the protected files byte by byte with the base tree.
    for (const path of protectedDifferences(baseRoot, headRoot)) add(path + OUTSIDE);
    for (const raw of changed) {
      const pkg = String(raw).match(PACKAGE_PATH);
      if (pkg && !slugs.has(pkg[1])) add(raw + ": a generated playbook may change only together with its template folder");
    }
  }
  // The release ledger is append-only for everyone; contributors may only add releases of the templates they change.
  const ledgerErrors = [];
  const baseLedger = readLedger(baseRoot, ledgerErrors) ?? [];
  const headLedger = readLedger(headRoot, ledgerErrors);
  if (baseLedger.length && headLedger === null) add(REGISTRY_FILES.releases + ": was removed; the ledger is append-only");
  for (const m of ledgerErrors) add(m);
  for (const m of ledgerProblems(baseLedger, headLedger ?? [])) add(m);
  if (!maintainer && headLedger) {
    const known = new Set(baseLedger.map((r) => r.slug + "@" + r.release));
    for (const r of headLedger) if (!known.has(r.slug + "@" + r.release) && !slugs.has(r.slug)) add(REGISTRY_FILES.releases + ": adds " + r.slug + "@" + r.release + ", but this pull request doesn't change teams/" + r.slug + "/");
  }
  for (const slug of slugs) {
    if (!SLUG.test(slug)) { add("teams/" + slug + ": the folder name must be a lowercase slug"); continue; }
    const before = templateMeta(baseRoot, slug), after = templateMeta(headRoot, slug);
    if (after === undefined) { add("teams/" + slug + ": has no readable team.md or bot.md (a plain file, with YAML frontmatter)"); continue; }
    if (!maintainer) {
      if (registry.official.has(slug)) add("teams/" + slug + ": is an official template; only maintainers change it");
      if (after) {
        const github = typeof after.author?.github === "string" ? after.author.github.toLowerCase() : "";
        if (!github) add("teams/" + slug + ": author.github is required in community templates and must be your GitHub user name (" + author + ")");
        else if (github !== login) add("teams/" + slug + ": author.github is " + after.author.github + ", but this pull request is from " + author);
      }
      if (before && after) {
        const was = typeof before.author?.github === "string" ? before.author.github.toLowerCase() : "";
        if (!was) add("teams/" + slug + ": has no author.github in the base branch; only a maintainer changes it");
        else if (was !== login) add("teams/" + slug + ": belongs to " + before.author.github + "; only its author or a maintainer changes it");
      }
      if (before && !after) add("teams/" + slug + ": only maintainers remove a template");
    }
    if (after) {
      const next = String(after.release ?? "");
      if (!validSemver(next)) add("teams/" + slug + ": release " + (next || "(missing)") + " isn't a valid version like 1.0.0");
      else if (before && validSemver(String(before.release ?? ""))) {
        const order = compareSemver(next, String(before.release));
        if (order === 0) add("teams/" + slug + ": its files changed but release is still " + next + "; raise the version");
        else if (order < 0) add("teams/" + slug + ": release goes down from " + before.release + " to " + next + "; versions only go up");
      }
    }
  }
  return { problems: [...problems], maintainer, slugs: [...slugs] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const headRoot = resolve(arg("--head") ?? ".");
  const baseRef = arg("--base-ref");
  const author = arg("--author");
  const baseRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  if (!baseRef || !author) { console.error("usage: check-pr-scope.mjs --head <dir> --base-ref <sha> --author <login>"); process.exit(2); }
  if (!/^[0-9a-f]{7,40}$/i.test(baseRef) || !/^[A-Za-z0-9-]{1,39}(?:\[bot\])?$/.test(author)) { console.error("invalid --base-ref or --author"); process.exit(2); }
  if (!existsSync(join(headRoot, ".git"))) { console.error("--head must be a git checkout"); process.exit(2); }
  const changed = execFileSync("git", ["-C", headRoot, "diff", "--name-only", "--no-renames", "-z", baseRef, "HEAD"], { encoding: "utf8" })
    .split("\0").filter(Boolean);
  const { problems, maintainer, slugs } = scopeProblems({ changed, author, baseRoot, headRoot });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "maintainer=" + maintainer + "\n");
  console.log("Pull request by " + author + (maintainer ? " (maintainer)" : "") + ": " + changed.length + " changed file(s), template(s): " + (slugs.join(", ") || "none"));
  if (problems.length) {
    for (const problem of problems) console.error("- " + problem);
    process.exit(1);
  }
  console.log("Scope check passed.");
}
