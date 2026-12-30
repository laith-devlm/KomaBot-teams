// Checks catalog.json and the files it lists against the KomaBot Teams output format.
// It is a second, independent copy of the format rules (see FORMAT.md and docs/KOMA_COMPATIBILITY.md). It does
// not import anything from KomaBot or from the other scripts, so it can catch a mistake in them.
//   Catalog:   komabot.catalog version 1, at most 100 teams, at most 256,000 bytes, safe paths per entry.
//   Playbook:  packages/<slug>.md as komabot: 1, at most 1,000,000 bytes, with the v1 field rules.
//   Team file: teams/<slug>/team.komateam.json as komabot.team version 1.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

const CATALOG_MAX_BYTES = 256_000;
const CATALOG_MAX_TEAMS = 100;
const FILE_MAX_BYTES = 1_000_000;
const DOCUMENT_MAX_CHARS = 4 * 1024 * 1024;
const COLORS = new Set(["green", "blue", "red", "orange", "purple", "cyan", "pink", "yellow", "teal", "coral", "silver", "chrome"]);
const SECTIONS = ["Activation", "Mission", "Outcomes", "Connections", "Team", "Chief of Staff", "Completion rule"];
const KEY = /^[a-z0-9][a-z0-9_-]*$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const CONNECTOR = /^(?!__proto__$)[a-z0-9_][a-z0-9_-]{0,80}$/;
const SKILL = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const HEX64 = /^[0-9a-f]{64}$/;
const TIERS = ["official", "community"];
const GITHUB_HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const bytes = (s) => Buffer.byteLength(s, "utf8");
/** A string that is non-empty and at most `max` characters once trimmed. */
const req = (v, max) => typeof v === "string" && v.trim().length >= 1 && v.trim().length <= max;
/** Absent, null, or a string of at most `max` characters once trimmed. */
const opt = (v, max) => v === undefined || v === null || (typeof v === "string" && v.trim().length <= max);
const keyOk = (v) => req(v, 64) && KEY.test(v.trim());
const displayName = (v) => req(v, 100) && !/[\r\n]/.test(v);
const githubHandle = (v) => typeof v === "string" && GITHUB_HANDLE.test(v);
const githubProfile = (author) => githubHandle(author.github) && author.githubUrl === `https://github.com/${author.github}`;

function repositoryLink(url) {
  if (typeof url !== "string" || url.length > 500 || !/^https:\/\/[^\s\\]+$/.test(url) || !URL.canParse(url)) return false;
  const { username, password } = new URL(url);
  return !username && !password;
}

/** Paths the catalog may point at: relative, no empty, "." or ".." parts, with a required prefix and suffix. */
function safePath(value, prefix, suffix) {
  if (!req(value, 300)) return false;
  const path = value.trim();
  return !(path.startsWith("/") || path.includes("\\") || path.split("/").some((part) => !part || part === "." || part === "..")
    || !path.startsWith(prefix) || !path.endsWith(suffix));
}

function skillFields(raw) {
  const match = raw.replace(/^\ufeff/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) {
      let value = kv[2].trim();
      if (value.length >= 2 && value[0] === '"' && value.at(-1) === '"') value = value.slice(1, -1).replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));
      else if (value.length >= 2 && value[0] === "'" && value.at(-1) === "'") value = value.slice(1, -1).replace(/''/g, "'");
      fields[kv[1].toLowerCase()] = value;
    }
  }
  return fields;
}

function scheduleProblem(s) {
  if (!isRecord(s)) return "needs a schedule";
  const days = (v, min) => Array.isArray(v) && v.length >= min && v.length <= 7 && v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (s.type === "daily") return req(s.time, 5) && CLOCK.test(s.time.trim()) && days(s.weekdays, 1) ? null : "has an invalid daily schedule";
  if (s.type === "once") return Number.isInteger(s.at) ? null : "has an invalid once schedule";
  if (s.type === "cron") {
    if (Object.keys(s).some((k) => !["type", "expression", "timeZone"].includes(k))) return "cron accepts only type, expression and timeZone";
    const expression = typeof s.expression === "string" ? s.expression.trim().replace(/\s+/g, " ") : "";
    if (!expression || expression.length > 256 || expression.split(" ").length !== 5 || expression.includes("@")) return "cron needs five fields";
    const zone = typeof s.timeZone === "string" ? s.timeZone.trim() : "";
    if (zone.length > 128 || !(zone === "UTC" || /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+$/.test(zone))) return "cron needs a named IANA timeZone";
    try { new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(0); } catch { return `unknown timeZone ${zone}`; }
    return null;
  }
  if (s.type === "interval") {
    if (!Number.isInteger(s.everyMinutes) || s.everyMinutes < 5 || s.everyMinutes > 1440) return "interval everyMinutes must be 5-1440";
    if (!Number.isInteger(s.anchorAt) || s.anchorAt < 0) return "interval needs anchorAt";
    if (s.weekdays !== undefined && (!days(s.weekdays, 1) || new Set(s.weekdays).size !== s.weekdays.length)) return "interval weekdays are invalid";
    if (s.window !== undefined) {
      const w = s.window;
      if (!isRecord(w) || Object.keys(w).some((k) => !["start", "end"].includes(k)) || !CLOCK.test(w.start ?? "") || !CLOCK.test(w.end ?? "") || !(w.start < w.end)) return "interval window is invalid";
      const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
      if (m(w.end) - m(w.start) < s.everyMinutes) return "interval window is shorter than the cadence";
    }
    if (s.endsAt !== undefined && (!Number.isInteger(s.endsAt) || s.endsAt < s.anchorAt)) return "interval endsAt is before anchorAt";
    return null;
  }
  return "has an unknown schedule type";
}

/** The problems the format rules find in a one-file playbook `markdown` (empty when it is clean). */
export function playbookProblems(markdown) {
  const out = [];
  const bad = (m) => out.push(m);
  if (markdown.length > DOCUMENT_MAX_CHARS) return ["is larger than 4 MB"];
  if (bytes(markdown) > FILE_MAX_BYTES) return [`is ${bytes(markdown)} bytes; the format allows at most ${FILE_MAX_BYTES}`];
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return ["has no YAML frontmatter"];
  let meta;
  try { meta = parseYaml(match[1]); } catch { return ["has invalid YAML frontmatter"]; }
  if (!isRecord(meta)) return ["frontmatter is not a set of fields"];
  if (meta.komabot !== 1) return ["komabot must be 1"];
  for (const heading of SECTIONS) if (!markdown.includes(`## ${heading}`)) bad(`is missing its ${heading} section`);
  const p = meta;
  if (!req(p.id, 80) || !/^[a-z0-9][a-z0-9-]*$/.test(p.id.trim())) bad("id must be a lowercase slug");
  if (!req(p.release, 30) || !/^\d+\.\d+\.\d+$/.test(p.release.trim())) bad("release must be semantic versioning");
  if (!req(p.name, 100)) bad("name is required (100)");
  if (!req(p.tagline, 160)) bad("tagline is required (160)");
  if (!req(p.summary, 2000)) bad("summary is required (2000)");
  if (!req(p.category, 80)) bad("category is required (80)");
  if (!isRecord(p.author) || !req(p.author.name, 100) || !opt(p.author.url, 500) || !opt(p.author.github, 39)) bad("author.name is required (100)");
  for (const field of ["featured", "official", "verified", "tier", "publisher"]) if (p[field] !== undefined) bad(`a package can't carry ${field}; the catalog sets the tier from the maintainer registry`);
  if (!req(p.license, 80)) bad("license is required (80)");
  if (p.tags !== undefined && (!Array.isArray(p.tags) || p.tags.length > 30 || p.tags.some((t) => !req(t, 80)))) bad("tags are invalid");
  if (!Array.isArray(p.outcomes) || p.outcomes.length < 1 || p.outcomes.length > 12 || p.outcomes.some((o) => !req(o, 240))) bad("outcomes must be 1-12 lines of up to 240");
  if (!Number.isInteger(p.setupMinutes) || p.setupMinutes < 1 || p.setupMinutes > 240) bad("setupMinutes must be 1-240");
  const r = p.requirements;
  if (!isRecord(r) || !Array.isArray(r.apps) || r.apps.length > 30 || !Array.isArray(r.capabilities) || r.capabilities.length > 20 || r.capabilities.some((c) => !req(c, 80))) bad("requirements needs apps (up to 30) and capabilities (up to 20)");
  else for (const app of r.apps) {
    if (!isRecord(app) || !req(app.slug, 64) || !CONNECTOR.test(app.slug.trim()) || !req(app.label, 100) || !req(app.reason, 240) || (app.optional !== undefined && typeof app.optional !== "boolean")) bad("a requirements app needs slug, label (100) and reason (240)");
  }
  // Skills carried in the file.
  const skillEntries = [];
  if (p.skills !== undefined) {
    if (!isRecord(p.skills) || p.skills.version !== 1 || !Array.isArray(p.skills.entries) || p.skills.entries.length < 1 || p.skills.entries.length > 20) bad("skills needs version 1 and 1-20 entries");
    else for (const s of p.skills.entries) {
      if (!isRecord(s) || !req(s.name, 64) || !SKILL.test(s.name.trim()) || !req(s.description, 1024) || !opt(s.source, 2000) || !opt(s.license, 200) || !opt(s.compatibility, 200)
        || typeof s.instructions !== "string" || !s.instructions || bytes(s.instructions) > 256 * 1024 || !/^---\r?\n/.test(s.instructions)) { bad("a skill entry is invalid (name, description, instructions starting with ---)"); continue; }
      const fields = skillFields(s.instructions);
      if (!fields) bad(`skill ${s.name} has no SKILL.md frontmatter`);
      else {
        if (fields.name !== s.name.trim()) bad(`skill ${s.name} does not match its SKILL.md name`);
        if ((fields.description ?? "") !== s.description.trim()) bad(`skill ${s.name} does not match its description`);
        for (const field of ["license", "compatibility"]) if (s[field] !== undefined && s[field] !== null && (fields[field] || undefined) !== String(s[field]).trim()) bad(`skill ${s.name} does not match its ${field}`);
      }
      skillEntries.push(s.name.trim());
    }
  }
  // Bots.
  const agentKeys = new Set(), referencedSkills = new Set();
  if (!Array.isArray(p.agents) || p.agents.length < 1 || p.agents.length > 200) { bad("agents must list 1-200 bots"); return out; }
  for (const a of p.agents) {
    if (!isRecord(a) || !keyOk(a.key) || !req(a.name, 100) || !opt(a.title, 200) || !opt(a.description, 4000)) { bad("a bot needs key, name (100), title (200), description (4000)"); continue; }
    if (agentKeys.has(a.key.trim())) bad(`duplicate agent key: ${a.key}`);
    agentKeys.add(a.key.trim());
    if (a.soul !== undefined && (typeof a.soul !== "string" || bytes(a.soul) > 24_000)) bad(`bot ${a.key}: standing instructions must be at most 24000 bytes`);
    const look = a.appearance;
    if (!isRecord(look) || !COLORS.has(look.color) || !opt(look.mascotExpression, 80) || !opt(look.mascotBody, 40)) bad(`bot ${a.key}: appearance needs a supported color`);
    if (a.playbooks !== undefined && (!Array.isArray(a.playbooks) || a.playbooks.length > 40 || a.playbooks.some((k) => !keyOk(k)))) bad(`bot ${a.key}: playbooks are invalid`);
    if (a.skills !== undefined) {
      if (!Array.isArray(a.skills) || a.skills.length > 20 || a.skills.some((n) => !req(n, 64) || !SKILL.test(n.trim()))) bad(`bot ${a.key}: skills are invalid`);
      else {
        if (new Set(a.skills).size !== a.skills.length) bad(`duplicate skill in agent ${a.key}`);
        for (const name of a.skills) { referencedSkills.add(name); if (!skillEntries.includes(name)) bad(`Agent ${a.key} references unknown skill: ${name}`); }
      }
    }
  }
  if (p.chiefOfStaff !== undefined && (!keyOk(p.chiefOfStaff) || !agentKeys.has(p.chiefOfStaff))) bad(`Unknown Chief of Staff: ${p.chiefOfStaff}`);
  for (const name of skillEntries) if (!referencedSkills.has(name)) bad(`Skill ${name} is not referenced by an agent`);
  if (new Set(skillEntries).size !== skillEntries.length) bad("duplicate skill name");
  // Playbooks.
  const playbookKeys = new Set();
  if (p.playbooks !== undefined) {
    if (!Array.isArray(p.playbooks) || p.playbooks.length > 80) bad("playbooks must be a list of up to 80");
    else for (const b of p.playbooks) {
      if (!isRecord(b) || !keyOk(b.key) || !req(b.name, 100) || !req(b.summary, 300) || !req(b.instructions, 24_000) || !Array.isArray(b.triggers) || b.triggers.length < 1 || b.triggers.length > 30 || b.triggers.some((t) => !req(t, 100))) { bad("a playbook is invalid"); continue; }
      if (playbookKeys.has(b.key)) bad(`duplicate playbook key: ${b.key}`);
      playbookKeys.add(b.key);
    }
  }
  for (const a of p.agents) for (const k of a?.playbooks ?? []) if (!playbookKeys.has(k)) bad(`Agent ${a.key} references unknown playbook: ${k}`);
  // Rooms.
  if (p.rooms !== undefined) {
    if (!Array.isArray(p.rooms) || p.rooms.length > 30) bad("rooms must be a list of up to 30");
    else {
      const seen = new Set();
      for (const room of p.rooms) {
        if (!isRecord(room) || !keyOk(room.key) || !req(room.name, 100) || !Array.isArray(room.members) || room.members.length < 1 || room.members.length > 200 || room.members.some((m) => !keyOk(m)) || !opt(room.bulletin, 12_000)) { bad("a room is invalid"); continue; }
        if (seen.has(room.key)) bad(`duplicate room key: ${room.key}`);
        seen.add(room.key);
        if (new Set(room.members).size !== room.members.length) bad(`duplicate member in room ${room.key}`);
        for (const m of room.members) if (!agentKeys.has(m)) bad(`Room ${room.key} references unknown agent: ${m}`);
        const d = room.defaultResponder;
        if (!isRecord(d) || !["agent", "everyone", "mentions", "auto"].includes(d.kind) || (d.kind === "agent" && !keyOk(d.agent))) bad(`Room ${room.key} has an invalid default responder`);
        else if ((d.kind === "agent" || d.kind === "auto") && d.agent !== undefined && !room.members.includes(d.agent)) bad(`Room ${room.key} has an unknown default responder`);
      }
    }
  }
  // Routines.
  if (p.routines !== undefined) {
    if (!Array.isArray(p.routines) || p.routines.length > 50) bad("routines must be a list of up to 50");
    else {
      const seen = new Set();
      for (const x of p.routines) {
        if (!isRecord(x) || !keyOk(x.key) || !req(x.name, 80) || !keyOk(x.agent) || !req(x.prompt, 20_000) || !["koma", "cloud"].includes(x.runOn)
          || !Number.isInteger(x.durationMinutes) || x.durationMinutes < 5 || x.durationMinutes > 240
          || (x.timeoutMinutes !== undefined && (!Number.isInteger(x.timeoutMinutes) || x.timeoutMinutes < 5 || x.timeoutMinutes > 240))
          || (x.overlap !== undefined && !["skip", "queue"].includes(x.overlap)) || x.enabledAfterInstall !== false) { bad(`a routine is invalid (${x?.key ?? "no key"}); routines must say enabledAfterInstall: false`); continue; }
        const problem = scheduleProblem(x.schedule);
        if (problem) bad(`routine ${x.key}: ${problem}`);
        if (seen.has(x.key)) bad(`duplicate routine key: ${x.key}`);
        seen.add(x.key);
        if (!agentKeys.has(x.agent)) bad(`Routine ${x.key} references unknown agent: ${x.agent}`);
      }
    }
  }
  if (p.examples !== undefined && (!Array.isArray(p.examples) || p.examples.length > 12 || p.examples.some((e) => !isRecord(e) || !req(e.title, 120) || !req(e.input, 4000) || !req(e.output, 8000)))) bad("examples are invalid");
  return out;
}

/** The problems the format rules find in a team file `json` (parsed). */
export function manifestProblems(json) {
  const out = [];
  if (!isRecord(json) || json.format !== "komabot.team") return ["is not a komabot.team file"];
  if (json.version !== 1 && json.version !== 2) return ["version must be 1 or 2"];
  const t = json.team;
  if (!isRecord(t) || !req(t.name, 100) || !opt(t.description, 2000)) return ["team needs a name (100) and an optional description (2000)"];
  if (!Array.isArray(t.members) || t.members.length < 1 || t.members.length > 200) return ["team needs 1-200 members"];
  const keys = new Set();
  for (const m of t.members) {
    if (!isRecord(m) || !keyOk(m.key) || !req(m.name, 100) || !opt(m.title, 200) || !opt(m.description, 4000) || (m.soul !== undefined && (typeof m.soul !== "string" || bytes(m.soul) > 24_000))
      || !isRecord(m.appearance) || !COLORS.has(m.appearance.color) || !opt(m.appearance.mascotExpression, 80) || !opt(m.appearance.mascotBody, 40)) { out.push("a member is invalid"); continue; }
    if (keys.has(m.key)) out.push(`duplicate member key ${m.key}`);
    keys.add(m.key);
  }
  if (json.version === 1) {
    const room = t.room;
    if (!isRecord(room) || !req(room.name, 100) || !opt(room.bulletin, 12_000)) out.push("a version 1 file needs a room with a name and bulletin");
    else {
      const d = room.defaultResponder;
      if (!isRecord(d) || !["member", "everyone", "mentions", "auto"].includes(d.kind)) out.push("room.defaultResponder is invalid");
      else if (d.kind === "member" && (!req(d.member, 64) || !keys.has(d.member))) out.push("room.defaultResponder names an unknown member");
    }
  }
  return out;
}

/** The problems the format rules find in catalog.json `raw` (the file's text). */
export function catalogProblems(raw) {
  const out = [];
  const size = bytes(raw);
  if (size > CATALOG_MAX_BYTES) out.push(`catalog.json is ${size} bytes; the format allows at most ${CATALOG_MAX_BYTES}`);
  let value;
  try { value = JSON.parse(raw); } catch { return [...out, "catalog.json is not valid JSON"]; }
  if (!isRecord(value) || value.format !== "komabot.catalog" || value.version !== 1) return [...out, "catalog.json must have format komabot.catalog and version 1"];
  if (!Array.isArray(value.teams) || value.teams.length > CATALOG_MAX_TEAMS) return [...out, `catalog.json needs a teams list of at most ${CATALOG_MAX_TEAMS}`];
  const slugs = new Set();
  value.teams.forEach((t, index) => {
    const at = `teams[${index}]`;
    const bad = (m) => out.push(`${at}${isRecord(t) && typeof t.slug === "string" ? ` (${t.slug})` : ""}: ${m}`);
    if (!isRecord(t)) return bad("is not an entry");
    if (!req(t.slug, 80) || !SLUG.test(t.slug.trim()) || slugs.has(t.slug.trim())) return bad("slug is invalid or repeated");
    const slug = t.slug.trim();
    slugs.add(slug);
    const prefix = `teams/${slug}/`;
    if (!req(t.version, 30) || !SEMVER.test(t.version)) bad("version must look like 1.0.0");
    if (!TIERS.includes(t.tier)) bad("tier must be official or community");
    if (t.featured !== undefined && t.featured !== true) bad("featured is either true or left out");
    if (!isRecord(t.author) || !displayName(t.author.name) || (t.author.github !== undefined && !githubHandle(t.author.github))) bad("author needs a name (100) and an optional GitHub user name");
    if (t.author?.githubUrl !== undefined && !githubProfile(t.author)) bad("author.githubUrl must match author.github");
    if (t.author?.url !== undefined && (!req(t.author.url, 500) || !/^https:\/\/\S+$/.test(t.author.url))) bad("author.url must be an HTTPS link (500)");
    if (t.creator !== undefined && (t.tier !== "official" || !isRecord(t.creator) || !displayName(t.creator.name) || !githubProfile(t.creator))) bad("creator must be an official credit with a name, GitHub user name and matching profile URL");
    if (t.sourceRepository !== undefined && (!isRecord(t.sourceRepository) || !displayName(t.sourceRepository.name) || !repositoryLink(t.sourceRepository.url))) bad("sourceRepository needs a name (100) and an HTTPS URL (500) without credentials");
    if (t.publisher !== undefined && !displayName(t.publisher)) bad("publisher must be a one-line name (100)");
    if (!isRecord(t.sha256) || !HEX64.test(t.sha256.package ?? "") || !HEX64.test(t.sha256.manifest ?? "")) bad("sha256 needs package and manifest hashes (64 lowercase hex)");
    if (t.package === undefined) bad("package is required");
    if (!req(t.name, 100)) bad("name is required (100)");
    if (!req(t.summary, 300)) bad("summary is required (300)");
    if (!req(t.category, 80)) bad("category is required (80)");
    if (typeof t.outcome === "string" && !req(t.outcome, 300)) bad("outcome is empty or over 300 characters");
    if (t.setupMinutes !== undefined && typeof t.setupMinutes === "number" && !(Number.isSafeInteger(t.setupMinutes) && t.setupMinutes > 0 && t.setupMinutes <= 240)) bad("setupMinutes must be 1-240");
    if (t.package !== undefined && !safePath(t.package, "packages/", ".md")) bad("package is not a safe catalog path");
    if (!safePath(t.manifest, prefix, ".komateam.json")) bad("manifest is not a safe catalog path");
    if (!safePath(t.readme, prefix, "README.md")) bad("readme is not a safe catalog path");
    if (!(typeof t.members === "number" && Number.isSafeInteger(t.members) && t.members > 0 && t.members <= 200)) bad("members must be 1-200");
    if (!Array.isArray(t.skills)) bad("skills must be a list");
    else t.skills.forEach((s, i) => { if (!safePath(s, `${prefix}skills/`, "SKILL.md")) bad(`skills[${i}] is not a safe catalog path`); });
    const apps = isRecord(t.requires) ? t.requires.apps ?? [] : [];
    if (!Array.isArray(apps) || apps.length > 30 || apps.some((a) => !req(a, 100))) bad("requires.apps must be up to 30 names of up to 100 characters");
  });
  if (value.teams.length >= CATALOG_MAX_TEAMS * 0.8) out.push(`warning: ${value.teams.length} teams; the format allows at most ${CATALOG_MAX_TEAMS}`);
  if (size >= CATALOG_MAX_BYTES * 0.8) out.push(`warning: catalog.json is ${size} bytes; the format allows at most ${CATALOG_MAX_BYTES}`);
  return out;
}

/** Checks the repository at `root`. Returns { problems, warnings, teams }. */
export function checkRepository(root) {
  const problems = [], warnings = [];
  const registryFile = (name) => { try { return JSON.parse(readFileSync(join(root, "registry", name), "utf8")); } catch { return null; } };
  const official = registryFile("official.json"), revoked = registryFile("revoked.json"), releases = registryFile("releases.json");
  const ledger = Array.isArray(releases?.releases) ? releases.releases.filter(isRecord) : null;
  const officialList = Array.isArray(official?.official) ? official.official : [];
  const featuredList = Array.isArray(official?.featured) ? official.featured : [];
  const revokedList = Array.isArray(revoked?.revoked) ? revoked.revoked.filter(isRecord) : [];
  const path = join(root, "catalog.json");
  if (!existsSync(path)) return { problems: ["catalog.json is missing"], warnings, teams: 0 };
  const raw = readFileSync(path, "utf8");
  for (const message of catalogProblems(raw)) (message.startsWith("warning: ") ? warnings : problems).push(message.replace(/^warning: /, ""));
  let catalog;
  try { catalog = JSON.parse(raw); } catch { return { problems, warnings, teams: 0 }; }
  const teams = Array.isArray(catalog.teams) ? catalog.teams : [];
  for (const t of teams) {
    if (!isRecord(t) || typeof t.slug !== "string") continue;
    const bad = (m) => problems.push(`${t.slug}: ${m}`);
    for (const file of [t.manifest, t.readme, ...(Array.isArray(t.skills) ? t.skills : [])].filter((f) => typeof f === "string")) if (!existsSync(join(root, file))) bad(`${file} is listed but missing`);
    // The file a template installs from: the package if listed, else the team file.
    // Integrity: the files on disk must be exactly what the catalog's hashes describe.
    if (isRecord(t.sha256)) {
      for (const [kind, file] of [["package", t.package], ["manifest", t.manifest]]) {
        if (typeof file === "string" && existsSync(join(root, file)) && sha256(readFileSync(join(root, file))) !== t.sha256[kind]) bad(`${file} doesn't match its sha256 in catalog.json`);
      }
    }
    // Revoked releases and tiers, read straight from the maintainer registry.
    // Same matching as the build: a revocation with a release covers that release whatever its bytes; one with only
    // a hash covers any release with that package hash; one with neither covers every release.
    if (revokedList.some((r) => r.slug === t.slug && (r.release !== undefined ? r.release === t.version : r.sha256 === undefined || r.sha256 === t.sha256?.package))) bad(`release ${t.version} is revoked but still listed`);
    // The release ledger: every listed release must be recorded there with exactly these hashes.
    if (ledger === null) bad("registry/releases.json is missing or unreadable");
    else {
      const entry = ledger.find((r) => r.slug === t.slug && r.release === t.version);
      if (!entry) bad(`release ${t.version} isn't recorded in registry/releases.json`);
      else if (!isRecord(t.sha256) || entry.package !== t.sha256.package || entry.manifest !== t.sha256.manifest) bad(`release ${t.version} has other hashes in registry/releases.json; a published version can't change`);
    }
    // Avatar pictures are covered by their own hashes.
    for (const a of Array.isArray(t.avatars) ? t.avatars.filter(isRecord) : []) {
      if (typeof a.picture !== "string") continue;
      if (!HEX64.test(a.pictureSha256 ?? "")) bad(`${a.picture} has no pictureSha256`);
      else if (existsSync(join(root, a.picture)) && sha256(readFileSync(join(root, a.picture))) !== a.pictureSha256) bad(`${a.picture} doesn't match its pictureSha256`);
    }
    if (t.tier === "official" && !officialList.includes(t.slug)) bad("is listed as official but registry/official.json doesn't name it");
    if (t.tier === "community" && officialList.includes(t.slug)) bad("registry/official.json names it, but the catalog says community");
    if (t.featured && !featuredList.includes(t.slug)) bad("is featured but registry/official.json doesn't list it as featured");
    const target = t.package ?? t.manifest;
    if (typeof target !== "string" || !existsSync(join(root, target))) { bad(`${target} is missing`); continue; }
    const content = readFileSync(join(root, target), "utf8");
    if (target.endsWith(".md")) {
      for (const message of playbookProblems(content)) bad(`${target} ${message}`);
      const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      try {
        const meta = match ? parseYaml(match[1]) : null;
        if (isRecord(meta) && Array.isArray(meta.agents) && t.members !== meta.agents.length) bad(`catalog says ${t.members} members but ${target} has ${meta.agents.length}`);
        if (isRecord(meta) && meta.id !== t.slug) bad(`${target} has id ${meta.id}, not ${t.slug}`);
        if (isRecord(meta) && meta.release !== t.version) bad(`${target} has release ${meta.release}, but the catalog says ${t.version}`);
        if (isRecord(meta?.author) && isRecord(t.author) && (
          meta.author.name !== t.author.name || String(meta.author.github ?? "").toLowerCase() !== String(t.author.github ?? "").toLowerCase()
          || (meta.author.url ?? "") !== (t.author.url ?? "")
        )) bad(`${target} author does not match the catalog`);
        // Completeness: every skill the catalog lists ships inside the package with its instructions.
        const carried = new Set(isRecord(meta) && isRecord(meta.skills) && Array.isArray(meta.skills.entries) ? meta.skills.entries.map((s) => s?.name) : []);
        for (const path of Array.isArray(t.skills) ? t.skills : []) {
          const name = typeof path === "string" ? path.split("/").at(-2) : null;
          if (name && !carried.has(name)) bad(`${target} is missing skill ${name}, which the catalog lists`);
        }
      } catch { /* reported above */ }
    } else {
      if (bytes(content) > FILE_MAX_BYTES) bad(`${target} is over ${FILE_MAX_BYTES} bytes`);
      try { for (const message of manifestProblems(JSON.parse(content))) bad(`${target} ${message}`); } catch { bad(`${target} is not valid JSON`); }
    }
    if (typeof t.manifest === "string" && existsSync(join(root, t.manifest)) && t.manifest !== target) {
      try { for (const message of manifestProblems(JSON.parse(readFileSync(join(root, t.manifest), "utf8")))) bad(`${t.manifest} ${message}`); } catch { bad(`${t.manifest} is not valid JSON`); }
    }
  }
  return { problems, warnings, teams: teams.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootArg = process.argv.indexOf("--root");
  const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const { problems, warnings, teams } = checkRepository(root);
  for (const warning of warnings) console.warn(`warning: ${warning}`);
  if (problems.length) {
    for (const problem of problems) console.error(`- ${problem}`);
    process.exit(1);
  }
  const size = existsSync(join(root, "catalog.json")) ? bytes(readFileSync(join(root, "catalog.json"), "utf8")) : 0;
  console.log(`Output check: ${teams} of ${CATALOG_MAX_TEAMS} teams, catalog.json ${size} of ${CATALOG_MAX_BYTES} bytes, all listed files read cleanly.`);
}
