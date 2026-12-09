// Checks the repository: every template folder against the format rules, and the files around them.
// Read-only. `npm test` runs this after the build check and before the output check.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isGeneratedPackage, planBuild, templateSlugs } from "./lib/build.mjs";
import { legacyHits } from "./lib/legacy.mjs";

const slugsOnDisk = (root) => templateSlugs(root);

export function validate(root) {
  const plan = planBuild(root);
  const errors = [...plan.errors];
  const warnings = [...plan.warnings];

  const catalogPath = join(root, "catalog.json");
  if (!existsSync(catalogPath)) errors.push("catalog.json is missing; run `npm run catalog`");
  else {
    try {
      const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
      if (catalog.format !== "komabot.catalog" || catalog.version !== 1 || !Array.isArray(catalog.teams)) {
        errors.push("catalog.json: expected format komabot.catalog, version 1 and a teams list");
      }
    } catch (error) { errors.push(`catalog.json: ${error.message}`); }
  }

  // The maintainer registry must exist in the real library, and every template is either official or community.
  if (slugsOnDisk(root).length && !plan.registry.present.official) errors.push("registry/official.json is missing");
  if (slugsOnDisk(root).length && !plan.registry.present.revoked) errors.push("registry/revoked.json is missing");
  if (slugsOnDisk(root).length && !plan.registry.present.releases) errors.push("registry/releases.json is missing; run `npm run catalog`");
  // Identifiers of the earlier format, anywhere in the tree: names, text, JSON and binary files, generated outputs.
  for (const hit of legacyHits(root)) errors.push(hit + ": contains an identifier of the earlier format");

  const teamsDir = join(root, "teams");
  if (existsSync(teamsDir)) {
    for (const entry of readdirSync(teamsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() && entry.name !== ".gitkeep") errors.push(`teams/${entry.name}: only template folders belong in teams/`);
    }
  }
  const slugs = new Set(templateSlugs(root));
  const packagesDir = join(root, "packages");
  if (existsSync(packagesDir)) {
    for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
      if (entry.name === ".gitkeep") continue;
      const path = `packages/${entry.name}`;
      if (!entry.isFile() || !entry.name.endsWith(".md")) errors.push(`${path}: only generated playbooks (<slug>.md) belong in packages/`);
      else if (!isGeneratedPackage(readFileSync(join(root, path), "utf8"))) errors.push(`${path}: hand-written playbooks aren't listed in the catalog; put the template in teams/${entry.name.slice(0, -3)}/ instead`);
      else if (!slugs.has(entry.name.slice(0, -3))) errors.push(`${path}: has no template folder; run \`npm run catalog\` to remove it`);
    }
  }
  return { errors, warnings, templates: plan.entries.length, folders: slugs.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootArg = process.argv.indexOf("--root");
  const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const { errors, warnings, templates, folders } = validate(root);
  for (const warning of warnings) console.warn(`warning: ${warning}`);
  if (errors.length) {
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log(`Validated ${templates} of ${folders} template folder${folders === 1 ? "" : "s"}${warnings.length ? ` (${warnings.length} warning${warnings.length === 1 ? "" : "s"})` : ""}.`);
}
