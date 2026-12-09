// Works out every file the build owns: catalog.json, packages/<slug>.md, and inside each template folder
// team.komateam.json and (when missing) README.md. Nothing is written here; build-catalog.mjs writes or checks.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readFolder } from "./folder.mjs";
import { catalogEntry, manifestJson, packageMarkdown, readmeText } from "./outputs.mjs";
import { readRegistry, revocationFor } from "./registry.mjs";
import { GENERATED_MARK, MAIN_FILES, README_MARK, RESERVED_AUTHOR } from "./rules.mjs";

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
export const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
export const isGeneratedPackage = (content) => content !== null && content.includes("\n" + GENERATED_MARK);

export function templateSlugs(root) {
  const dir = join(root, "teams");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

/** { writes, removes, entries, errors, warnings, registry }. writes maps a repo path to the content it should have. */
export function planBuild(root) {
  const writes = new Map(), removes = new Set(), entries = [], errors = [], warnings = [];
  const registry = readRegistry(root);
  errors.push(...registry.errors);
  const slugs = templateSlugs(root);
  for (const slug of [...registry.official, ...registry.featured]) if (!slugs.includes(slug)) errors.push("registry/official.json: lists " + slug + ", which has no template folder");
  const wanted = new Set();
  for (const slug of slugs) {
    const result = readFolder(root, slug);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    const { folder } = result;
    if (!folder) continue;
    const packagePath = "packages/" + slug + ".md";
    const manifestPath = "teams/" + slug + "/team.komateam.json";
    const existing = read(join(root, packagePath));
    if (existing !== null && !isGeneratedPackage(existing)) {
      errors.push("teams/" + slug + ": packages/" + slug + ".md is hand-written; rename the folder or remove that file");
      continue;
    }
    const tier = registry.official.has(slug) ? "official" : "community";
    if (tier !== "official" && RESERVED_AUTHOR.test(folder.def.author.name)) {
      errors.push("teams/" + slug + ": author.name \"" + folder.def.author.name + "\" claims to be the project; only templates in registry/official.json may use it");
      continue;
    }
    const pkg = packageMarkdown(folder);
    if (pkg.error) { errors.push(pkg.error); continue; }
    const manifest = manifestJson(folder);
    const hashes = { package: sha256(pkg.markdown), manifest: sha256(manifest) };
    const revoked = revocationFor(registry, slug, folder.def.release, hashes.package);
    if (revoked) {
      // A revoked release leaves the catalog, and its generated files go away until a fixed release replaces it.
      warnings.push("teams/" + slug + ": release " + folder.def.release + " is revoked (" + revoked.reason + "); it is left out of the catalog");
      if (existsSync(join(root, manifestPath))) removes.add(manifestPath);
      continue;
    }
    wanted.add(packagePath);
    writes.set(packagePath, pkg.markdown);
    writes.set(manifestPath, manifest);
    const readme = read(join(root, "teams/" + slug + "/README.md"));
    if (readme === null || readme.startsWith(README_MARK)) writes.set("teams/" + slug + "/README.md", readmeText(folder));
    entries.push(catalogEntry(folder, { tier, featured: registry.featured.has(slug), sha256: hashes }));
  }
  // Generated playbooks whose folder is gone or whose release is revoked.
  const packagesDir = join(root, "packages");
  if (existsSync(packagesDir)) {
    for (const name of readdirSync(packagesDir).filter((file) => file.endsWith(".md"))) {
      const path = "packages/" + name;
      if (wanted.has(path) || !isGeneratedPackage(read(join(root, path)))) continue;
      const slug = name.slice(0, -3);
      const folderExists = MAIN_FILES.some((main) => existsSync(join(root, "teams", slug, main)));
      const revoked = registry.revoked.some((r) => r.slug === slug);
      if (!folderExists || revoked) removes.add(path);
    }
  }
  writes.set("catalog.json", JSON.stringify({ format: "komabot.catalog", version: 1, teams: entries }, null, 2) + "\n");
  return { writes, removes, entries, errors, warnings, registry };
}

/** Paths whose content on disk differs from the plan. */
export function staleFiles(root, plan) {
  const stale = [];
  for (const [path, content] of plan.writes) if (read(join(root, path)) !== content) stale.push(path);
  for (const path of plan.removes) stale.push(path + " (should be removed)");
  return stale;
}
