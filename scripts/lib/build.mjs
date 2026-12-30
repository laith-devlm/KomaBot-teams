// Works out every file the build owns: catalog.json, packages/<slug>.md, and inside each template folder
// team.komateam.json and (when missing) README.md. Nothing is written here; build-catalog.mjs writes or checks.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readFolder } from "./folder.mjs";
import { catalogEntry, manifestJson, packageMarkdown, readmeText } from "./outputs.mjs";
import { compareSemver, ledgerJson, readRegistry, revocationFor } from "./registry.mjs";
import { GENERATED_MARK, MAIN_FILES, README_MARK, REGISTRY_FILES, RESERVED_AUTHOR } from "./rules.mjs";

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
// Hashes cover exact bytes: strings as UTF-8, files as read. .gitattributes keeps text files LF in every checkout.
export const sha256 = (data) => createHash("sha256").update(typeof data === "string" ? Buffer.from(data, "utf8") : data).digest("hex");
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
  const ledger = registry.ledger.map((r) => ({ ...r }));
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
    // The release ledger: a slug@version is published once. The same version with other bytes, or a version below
    // the newest one ever published, fails; a new version is appended (the build writes registry/releases.json).
    const release = folder.def.release;
    const published = ledger.find((r) => r.slug === slug && r.release === release);
    if (published && (published.package !== hashes.package || published.manifest !== hashes.manifest)) {
      errors.push("teams/" + slug + ": release " + release + " was already published with other content (" + REGISTRY_FILES.releases + "); raise release");
      continue;
    }
    if (!published) {
      const newest = ledger.filter((r) => r.slug === slug).map((r) => r.release).sort(compareSemver).pop();
      if (newest && compareSemver(release, newest) < 0) {
        errors.push("teams/" + slug + ": release " + release + " is below " + newest + ", which was already published; versions only go up");
        continue;
      }
      ledger.push({ slug, release, package: hashes.package, manifest: hashes.manifest });
    }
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
    const pictures = {};
    for (const agent of folder.def.agents) {
      const avatar = agent.appearance.avatar;
      if (avatar) pictures[avatar] = sha256(readFileSync(join(root, "teams", slug, avatar)));
    }
    entries.push(catalogEntry(folder, {
      tier, featured: registry.featured.has(slug), sha256: hashes, pictures, creator: registry.creatorCredits.get(slug),
    }));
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
  // The ledger keeps every entry it had and gains the new releases. Written once there's a ledger or a release.
  if (registry.present.releases || ledger.length) writes.set(REGISTRY_FILES.releases, ledgerJson(ledger));
  return { writes, removes, entries, errors, warnings, registry };
}

/** Paths whose content on disk differs from the plan. */
export function staleFiles(root, plan) {
  const stale = [];
  for (const [path, content] of plan.writes) if (read(join(root, path)) !== content) stale.push(path);
  for (const path of plan.removes) stale.push(path + " (should be removed)");
  return stale;
}
