// The maintainer-owned registry: which templates are official or featured, who the maintainers are, and which
// releases are revoked. Templates can't set any of this themselves; CODEOWNERS protects the registry/ folder.
//   registry/official.json  { format: "komabot.registry", version: 1, maintainers: [...], official: [...], featured: [...] }
//   registry/revoked.json   { format: "komabot.revoked", version: 1, revoked: [{ slug, release?, sha256?, reason, date }] }
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GITHUB_HANDLE, REGISTRY_FILES, SEMVER, SLUG } from "./rules.mjs";

const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const HEX64 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function readJson(root, path, errors) {
  const full = join(root, path);
  if (!existsSync(full)) return null;
  try { return JSON.parse(readFileSync(full, "utf8")); } catch (error) { errors.push(path + ": " + error.message); return undefined; }
}

/** { maintainers, official, featured, revoked, errors, present }. Missing files mean an empty registry. */
export function readRegistry(root) {
  const errors = [];
  const out = { maintainers: [], official: new Set(), featured: new Set(), revoked: [], errors, present: { official: false, revoked: false } };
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
      for (const key of Object.keys(official)) if (!["format", "version", "maintainers", "official", "featured"].includes(key)) errors.push(at + ": unknown field " + key);
      out.maintainers = list("maintainers", (v) => GITHUB_HANDLE.test(v)).map((v) => v.toLowerCase());
      out.official = new Set(list("official", (v) => SLUG.test(v)));
      out.featured = new Set(list("featured", (v) => SLUG.test(v)));
    }
  }
  const revoked = readJson(root, REGISTRY_FILES.revoked, errors);
  if (revoked !== null && revoked !== undefined) {
    out.present.revoked = true;
    const at = REGISTRY_FILES.revoked;
    if (!isRecord(revoked) || revoked.format !== "komabot.revoked" || revoked.version !== 1 || !Array.isArray(revoked.revoked)) errors.push(at + ": expected format komabot.revoked, version 1 and a revoked list");
    else revoked.revoked.forEach((r, i) => {
      const ok = isRecord(r) && typeof r.slug === "string" && SLUG.test(r.slug)
        && (r.release === undefined || (typeof r.release === "string" && SEMVER.test(r.release)))
        && (r.sha256 === undefined || (typeof r.sha256 === "string" && HEX64.test(r.sha256)))
        && typeof r.reason === "string" && r.reason.trim().length > 0 && r.reason.length <= 500
        && typeof r.date === "string" && DATE.test(r.date)
        && Object.keys(r).every((k) => ["slug", "release", "sha256", "reason", "date"].includes(k));
      if (!ok) errors.push(at + ": revoked[" + i + "] needs slug, reason and date (YYYY-MM-DD), and optionally release (1.0.0) and sha256 (64 hex)");
      else out.revoked.push(r);
    });
  }
  return out;
}

/** The revocation that covers this template release or package hash, or null. No release and no hash: every release. */
export function revocationFor(registry, slug, release, packageSha) {
  return registry.revoked.find((r) => r.slug === slug
    && (r.release === undefined || r.release === release)
    && (r.sha256 === undefined || r.sha256 === packageSha)) ?? null;
}
