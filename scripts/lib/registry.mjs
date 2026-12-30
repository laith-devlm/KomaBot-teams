// The maintainer-owned registry: which templates are official or featured, who the maintainers are, which releases
// are revoked, and the append-only ledger of every release ever built. Templates can't set any of this themselves;
// CODEOWNERS protects the registry/ folder and the pull request guard checks it against the base branch.
//   registry/official.json  { format: "komabot.registry", version: 1, maintainers: [...], official: [...], featured: [...] }
//   registry/revoked.json   { format: "komabot.revoked", version: 1, revoked: [{ slug, release?, sha256?, reason, date }] }
//   registry/releases.json  { format: "komabot.releases", version: 1, releases: [{ slug, release, package, manifest }] }
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GITHUB_HANDLE, REGISTRY_FILES, SEMVER, SLUG } from "./rules.mjs";

const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const HEX64 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** -1, 0 or 1 for two x.y.z versions (numeric parts). */
export function compareSemver(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}
export const validSemver = (v) => typeof v === "string" && SEMVER.test(v) && v.split(".").every((part) => part === "0" || !part.startsWith("0")) && v !== "0.0.0";

function readJson(root, path, errors) {
  const full = join(root, path);
  if (!existsSync(full)) return null;
  try { return JSON.parse(readFileSync(full, "utf8")); } catch (error) { errors.push(path + ": " + error.message); return undefined; }
}

/** The ledger entries in a tree: [{ slug, release, package, manifest }], or null when the file is missing. */
export function readLedger(root, errors = []) {
  const at = REGISTRY_FILES.releases;
  const value = readJson(root, at, errors);
  if (value === null) return null;
  if (value === undefined) return [];
  if (!isRecord(value) || value.format !== "komabot.releases" || value.version !== 1 || !Array.isArray(value.releases)) { errors.push(at + ": expected format komabot.releases, version 1 and a releases list"); return []; }
  const out = [], seen = new Set();
  value.releases.forEach((r, i) => {
    const ok = isRecord(r) && typeof r.slug === "string" && SLUG.test(r.slug) && validSemver(r.release) && HEX64.test(r.package ?? "") && HEX64.test(r.manifest ?? "")
      && Object.keys(r).every((k) => ["slug", "release", "package", "manifest"].includes(k));
    if (!ok) { errors.push(at + ": releases[" + i + "] needs slug, release (1.0.0), package and manifest (64 hex)"); return; }
    const id = r.slug + "@" + r.release;
    if (seen.has(id)) { errors.push(at + ": " + id + " is listed twice"); return; }
    seen.add(id);
    out.push({ slug: r.slug, release: r.release, package: r.package, manifest: r.manifest });
  });
  return out;
}

/** The ledger file's content for a list of entries: sorted by slug, then version. */
export function ledgerJson(entries) {
  const releases = [...entries].sort((a, b) => (a.slug === b.slug ? compareSemver(a.release, b.release) : a.slug < b.slug ? -1 : 1));
  return JSON.stringify({ format: "komabot.releases", version: 1, releases }, null, 2) + "\n";
}

/** Problems when head's ledger isn't base's ledger plus new entries: removed or rewritten releases. */
export function ledgerProblems(base, head) {
  const problems = [];
  const index = new Map((head ?? []).map((r) => [r.slug + "@" + r.release, r]));
  for (const r of base ?? []) {
    const now = index.get(r.slug + "@" + r.release);
    if (!now) problems.push(REGISTRY_FILES.releases + ": " + r.slug + "@" + r.release + " was removed; the ledger is append-only");
    else if (now.package !== r.package || now.manifest !== r.manifest) problems.push(REGISTRY_FILES.releases + ": " + r.slug + "@" + r.release + " was rewritten with other hashes; a published version can't change");
  }
  return problems;
}

/** { maintainers, official, featured, creatorCredits, revoked, ledger, errors, present }. Missing files mean an empty registry. */
export function readRegistry(root) {
  const errors = [];
  const out = { maintainers: [], official: new Set(), featured: new Set(), creatorCredits: new Map(), revoked: [], ledger: [], errors, present: { official: false, revoked: false, releases: false } };
  const official = readJson(root, REGISTRY_FILES.official, errors);
  if (official !== null && official !== undefined) {
    out.present.official = true;
    const at = REGISTRY_FILES.official;
    const list = (key, test) => {
      const value = official[key];
      if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !test(v)) || new Set(value).size !== value.length) { errors.push(at + ": " + key + " must be a list of unique names"); return []; }
      return value;
    };
    if (!isRecord(official) || official.format !== "komabot.registry" || official.version !== 1) errors.push(at + ": expected format komabot.registry, version 1");
    else {
      for (const key of Object.keys(official)) if (!["format", "version", "maintainers", "official", "featured", "creatorCredits"].includes(key)) errors.push(at + ": unknown field " + key);
      out.maintainers = list("maintainers", (v) => GITHUB_HANDLE.test(v)).map((v) => v.toLowerCase());
      out.official = new Set(list("official", (v) => SLUG.test(v)));
      out.featured = new Set(list("featured", (v) => SLUG.test(v)));
      if (official.creatorCredits !== undefined) {
        if (!isRecord(official.creatorCredits)) errors.push(at + ": creatorCredits must map official slugs to creator records");
        else for (const [slug, credit] of Object.entries(official.creatorCredits)) {
          const field = at + ": creatorCredits." + slug;
          if (!out.official.has(slug)) errors.push(field + " must name an official template");
          else if (!isRecord(credit) || typeof credit.name !== "string" || !credit.name.trim() || credit.name.length > 100 || /[\r\n]/.test(credit.name)
            || typeof credit.github !== "string" || !GITHUB_HANDLE.test(credit.github) || Object.keys(credit).some((key) => !["name", "github"].includes(key))) {
            errors.push(field + " needs a one-line name (100) and a GitHub user name");
          } else out.creatorCredits.set(slug, { name: credit.name.trim(), github: credit.github });
        }
      }
    }
  }
  const revoked = readJson(root, REGISTRY_FILES.revoked, errors);
  if (revoked !== null && revoked !== undefined) {
    out.present.revoked = true;
    const at = REGISTRY_FILES.revoked;
    if (!isRecord(revoked) || revoked.format !== "komabot.revoked" || revoked.version !== 1 || !Array.isArray(revoked.revoked)) errors.push(at + ": expected format komabot.revoked, version 1 and a revoked list");
    else revoked.revoked.forEach((r, i) => {
      const ok = isRecord(r) && typeof r.slug === "string" && SLUG.test(r.slug)
        && (r.release === undefined || validSemver(r.release))
        && (r.sha256 === undefined || (typeof r.sha256 === "string" && HEX64.test(r.sha256)))
        && typeof r.reason === "string" && r.reason.trim().length > 0 && r.reason.length <= 500
        && typeof r.date === "string" && DATE.test(r.date)
        && Object.keys(r).every((k) => ["slug", "release", "sha256", "reason", "date"].includes(k));
      if (!ok) errors.push(at + ": revoked[" + i + "] needs slug, reason and date (YYYY-MM-DD), and optionally release (1.0.0) and sha256 (64 hex)");
      else out.revoked.push(r);
    });
  }
  const ledger = readLedger(root, errors);
  if (ledger !== null) { out.present.releases = true; out.ledger = ledger; }
  // A revocation that names a release and a hash must agree with the ledger, so it points at the bytes it means.
  for (const r of out.revoked) {
    if (!r.release || !r.sha256) continue;
    const entry = out.ledger.find((e) => e.slug === r.slug && e.release === r.release);
    if (entry && entry.package !== r.sha256) errors.push(REGISTRY_FILES.revoked + ": " + r.slug + "@" + r.release + " names a sha256 that isn't the published package's (" + entry.package.slice(0, 12) + "...)");
  }
  return out;
}

/**
 * The revocation covering a template release, or null.
 *   { slug }                   every release of the slug
 *   { slug, release }          that release, whatever its content (so it can't come back under the same version)
 *   { slug, sha256 }           any release whose package has that hash
 *   { slug, release, sha256 }  that release; the hash must match the ledger (checked in readRegistry)
 */
export function revocationFor(registry, slug, release, packageSha) {
  return registry.revoked.find((r) => r.slug === slug
    && (r.release !== undefined ? r.release === release : r.sha256 === undefined || r.sha256 === packageSha)) ?? null;
}
