// Works out every file the build owns: catalog.json, packages/<slug>.md, and inside each template folder
// team.komateam.json and (when missing) README.md. Nothing is written here; build-catalog.mjs writes or checks.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readFolder } from "./folder.mjs";
import { catalogEntry, manifestJson, packageMarkdown, readmeText } from "./outputs.mjs";
import { GENERATED_MARK, MAIN_FILES, README_MARK } from "./rules.mjs";

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
export const isGeneratedPackage = (content) => content !== null && content.includes(`\n${GENERATED_MARK}`);

export function templateSlugs(root) {
  const dir = join(root, "teams");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

/** `{ writes, removes, entries, errors, warnings }`. `writes` maps a repo path to the content it should have. */
export function planBuild(root) {
  const writes = new Map(), removes = new Set(), entries = [], errors = [], warnings = [];
  const slugs = templateSlugs(root);
  const wanted = new Set();
  for (const slug of slugs) {
    const result = readFolder(root, slug);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    const { folder } = result;
    if (!folder) continue;
    const packagePath = `packages/${slug}.md`;
    const existing = read(join(root, packagePath));
    if (existing !== null && !isGeneratedPackage(existing)) {
      errors.push(`teams/${slug}: packages/${slug}.md is hand-written; rename the folder or remove that file`);
      continue;
    }
    const pkg = packageMarkdown(folder);
    if (!pkg) { errors.push(`teams/${slug}: the one-file playbook would be over 1 MB even without skills`); continue; }
    if (!pkg.withSkills && folder.def.agents.some((agent) => agent.skills?.length)) {
      warnings.push(`teams/${slug}: its one-file playbook lists skills without their instructions (more than 20, or over 1 MB)`);
    }
    wanted.add(packagePath);
    writes.set(packagePath, pkg.markdown);
    writes.set(`teams/${slug}/team.komateam.json`, manifestJson(folder));
    const readme = read(join(root, `teams/${slug}/README.md`));
    if (readme === null || readme.startsWith(README_MARK)) writes.set(`teams/${slug}/README.md`, readmeText(folder));
    entries.push(catalogEntry(folder, true));
  }
  // Generated playbooks whose folder is gone.
  const packagesDir = join(root, "packages");
  if (existsSync(packagesDir)) {
    for (const name of readdirSync(packagesDir).filter((file) => file.endsWith(".md"))) {
      const path = `packages/${name}`;
      if (!wanted.has(path) && isGeneratedPackage(read(join(root, path))) && !MAIN_FILES.some((main) => existsSync(join(root, "teams", name.slice(0, -3), main)))) removes.add(path);
    }
  }
  writes.set("catalog.json", `${JSON.stringify({ format: "komabot.catalog", version: 1, teams: entries }, null, 2)}\n`);
  return { writes, removes, entries, errors, warnings };
}

/** Paths whose content on disk differs from the plan. */
export function staleFiles(root, plan) {
  const stale = [];
  for (const [path, content] of plan.writes) if (read(join(root, path)) !== content) stale.push(path);
  for (const path of plan.removes) stale.push(`${path} (should be removed)`);
  return stale;
}
