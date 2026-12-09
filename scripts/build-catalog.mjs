// Builds the generated files from the template folders.
//   node scripts/build-catalog.mjs           write catalog.json, packages/<slug>.md and the generated files in each folder
//   node scripts/build-catalog.mjs --check   write nothing; exit 1 when a generated file is missing or out of date
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planBuild, staleFiles } from "./lib/build.mjs";

export function build(root, { check = false } = {}) {
  const plan = planBuild(root);
  const stale = staleFiles(root, plan);
  if (!check && plan.errors.length === 0) {
    for (const [path, content] of plan.writes) {
      if (!stale.includes(path)) continue;
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    for (const path of plan.removes) rmSync(join(root, path));
  }
  return { ...plan, stale };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // --root <dir> checks another tree with these scripts (CI runs the base branch's scripts against a pull request).
  const rootArg = process.argv.indexOf("--root");
  const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const check = process.argv.includes("--check");
  const result = build(root, { check });
  for (const warning of result.warnings) console.warn(`warning: ${warning}`);
  if (result.errors.length) {
    for (const error of result.errors) console.error(`- ${error}`);
    console.error("Fix these first, then build again. `npm run validate` lists them with the checks.");
    process.exit(1);
  }
  const count = `${result.entries.length} template${result.entries.length === 1 ? "" : "s"}`;
  if (check) {
    if (result.stale.length) {
      console.error(`Generated files are out of date for ${count}:\n${result.stale.map((p) => `- ${p}`).join("\n")}\nRun \`npm run catalog\` and commit the result.`);
      process.exit(1);
    }
    console.log(`Build check: ${count}, generated files are current.`);
  } else {
    console.log(`Built ${count}; ${result.stale.length ? `updated ${result.stale.join(", ")}` : "nothing changed"}.`);
  }
}
