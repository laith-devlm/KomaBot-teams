// Pull request guard. CI runs this file from the BASE branch checkout, so a pull request can't weaken it.
//   node base/scripts/check-pr-scope.mjs --head <pr checkout> --base-ref <base sha> --author <github login>
// The base tree is this script's own repository; the head tree is the pull request.
//
// Rules for contributors who aren't maintainers (registry/official.json, read from the base tree):
//   - Only teams/<slug>/** may change, plus the generated catalog.json and packages/<slug>.md for those slugs.
//     Generated files must equal a fresh build; the next CI step checks that with the base branch's scripts.
//   - Official templates (registry/official.json) are changed only by maintainers.
//   - author.github of a new or changed template must be the pull request author, and an existing template keeps
//     its author.
// Rule for everyone: a template whose files change needs a new release.
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { splitFrontmatter } from "./lib/folder.mjs";
import { readRegistry } from "./lib/registry.mjs";
import { MAIN_FILES, SLUG } from "./lib/rules.mjs";

const TEMPLATE_PATH = /^teams\/([^/]+)\/(.+)$/;
const PACKAGE_PATH = /^packages\/([^/]+)\.md$/;

/** The template's frontmatter in a tree, or null when the folder has no readable main file. */
function templateMeta(root, slug) {
  for (const main of MAIN_FILES) {
    const path = join(root, "teams", slug, main);
    if (!existsSync(path)) continue;
    try { return splitFrontmatter(readFileSync(path, "utf8")).meta; } catch { return null; }
  }
  return null;
}

/**
 * Problems with a pull request. changed: repository paths changed between base and head. Returns
 * { problems, maintainer, slugs }.
 */
export function scopeProblems({ changed, author, baseRoot, headRoot }) {
  const problems = [];
  const registry = readRegistry(baseRoot);
  const login = String(author ?? "").toLowerCase();
  const maintainer = login !== "" && registry.maintainers.includes(login);
  const slugs = new Set();
  for (const path of changed) {
    const template = path.match(TEMPLATE_PATH);
    if (template) { slugs.add(template[1]); continue; }
    if (maintainer) continue;
    const pkg = path.match(PACKAGE_PATH);
    if (path === "catalog.json" || pkg) continue; // checked below and by the build check
    problems.push(path + ": only maintainers change files outside teams/<slug>/ (scripts, schema, registry, workflows, package files, docs, LICENSE, NOTICE, CODEOWNERS)");
  }
  if (!maintainer) {
    for (const path of changed) {
      const pkg = path.match(PACKAGE_PATH);
      if (pkg && !slugs.has(pkg[1])) problems.push(path + ": a generated playbook may change only together with its template folder");
    }
  }
  for (const slug of slugs) {
    if (!SLUG.test(slug)) { problems.push("teams/" + slug + ": the folder name must be a lowercase slug"); continue; }
    const before = templateMeta(baseRoot, slug), after = templateMeta(headRoot, slug);
    if (!maintainer) {
      if (registry.official.has(slug)) problems.push("teams/" + slug + ": is an official template; only maintainers change it");
      if (after) {
        const github = typeof after.author?.github === "string" ? after.author.github.toLowerCase() : "";
        if (!github) problems.push("teams/" + slug + ": author.github is required in community templates and must be your GitHub user name (" + author + ")");
        else if (github !== login) problems.push("teams/" + slug + ": author.github is " + after.author.github + ", but this pull request is from " + author);
      }
      if (before && after) {
        const was = typeof before.author?.github === "string" ? before.author.github.toLowerCase() : "";
        if (was && was !== login) problems.push("teams/" + slug + ": belongs to " + before.author.github + "; only its author or a maintainer changes it");
      }
      if (before && !after) problems.push("teams/" + slug + ": only maintainers remove a template");
    }
    if (before && after && String(before.release) === String(after.release)) {
      problems.push("teams/" + slug + ": its files changed but release is still " + after.release + "; raise the version");
    }
  }
  return { problems, maintainer, slugs: [...slugs] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const headRoot = resolve(arg("--head") ?? ".");
  const baseRef = arg("--base-ref");
  const author = arg("--author");
  const baseRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  if (!baseRef || !author) { console.error("usage: check-pr-scope.mjs --head <dir> --base-ref <sha> --author <login>"); process.exit(2); }
  if (!/^[0-9a-f]{7,40}$/i.test(baseRef) || !/^[A-Za-z0-9-]{1,39}(?:\[bot\])?$/.test(author)) { console.error("invalid --base-ref or --author"); process.exit(2); }
  const changed = execFileSync("git", ["-C", headRoot, "diff", "--name-only", "--no-renames", baseRef, "HEAD"], { encoding: "utf8" })
    .split("\n").map((line) => line.trim()).filter(Boolean);
  const { problems, maintainer, slugs } = scopeProblems({ changed, author, baseRoot, headRoot });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "maintainer=" + maintainer + "\n");
  console.log("Pull request by " + author + (maintainer ? " (maintainer)" : "") + ": " + changed.length + " changed file(s), template(s): " + (slugs.join(", ") || "none"));
  if (problems.length) {
    for (const problem of problems) console.error("- " + problem);
    process.exit(1);
  }
  console.log("Scope check passed.");
}
