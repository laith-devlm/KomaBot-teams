// Reads and checks one template folder: teams/<slug>/ with team.md or bot.md, skills/, avatars/ and README.md.
// `readFolder` returns { errors, warnings, folder }. `folder` is null when there are errors; otherwise it holds the
// normalized definition (`def`) that scripts/lib/outputs.mjs turns into the generated files.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { collectStrings, scanText } from "./scan.mjs";
import {
  CLOCK_TIME, CONNECTOR_SLUG, DEFAULT_COLORS, GENERATED_IN_FOLDER, GITHUB_HANDLE, KEY, LIMITS, MAIN_FILES, MASCOT_BODY_SET,
  MASCOT_COLOR_SET, MASCOT_COLORS, PICTURE_PATH, RESERVED_FIELDS, RUN_ON, SEMVER, SKILL_NAME, SLUG,
} from "./rules.mjs";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const utf8 = (value) => Buffer.byteLength(value, "utf8");
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** A trimmed, non-empty string of at most `max` characters, or null. */
export function str(value, max) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/** True when the text has no line breaks or control characters. Names and titles are quoted inside prompts. */
export function oneLine(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) return false;
  }
  return true;
}

export function splitFrontmatter(markdown) {
  const match = markdown.match(FRONTMATTER);
  if (!match) throw new Error("missing YAML frontmatter (a block between two --- lines at the top)");
  let meta;
  try { meta = parseYaml(match[1], { maxAliasCount: 0 }); }
  catch (error) { throw new Error(`invalid YAML frontmatter: ${error.message.split("\n")[0]}`); }
  if (!isRecord(meta)) throw new Error("the frontmatter must be a set of fields");
  return { meta, body: markdown.slice(match[0].length) };
}

/** Single-line `key: value` fields of a SKILL.md frontmatter, read one line per field. */
export function skillFields(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.length >= 2 && value[0] === '"' && value.at(-1) === '"') {
      value = value.slice(1, -1).replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));
    } else if (value.length >= 2 && value[0] === "'" && value.at(-1) === "'") {
      value = value.slice(1, -1).replace(/''/g, "'");
    }
    fields[kv[1].toLowerCase()] = value;
  }
  return fields;
}

function listFiles(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) return [{ path, link: true }];
    return entry.isDirectory() ? listFiles(join(dir, entry.name), path) : [{ path }];
  });
}

function allowedPath(path) {
  if (MAIN_FILES.includes(path) || path === "README.md" || GENERATED_IN_FOLDER.includes(path)) return true;
  if (/^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/.test(path)) return path.split("/")[1].length <= 64;
  return PICTURE_PATH.test(path);
}

// Secret, injection, exfiltration, escalation and hidden-text checks live in ./scan.mjs.

const PICTURES = {
  webp: (b) => b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  png: (b) => b.length > 8 && b[0] === 0x89 && b.subarray(1, 4).toString("latin1") === "PNG",
  jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
};

/** A color from the slug and key, so a template that names none keeps the same color. */
export function defaultColor(slug, key) {
  let hash = 0;
  for (const char of `${slug}/${key}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return DEFAULT_COLORS[hash % DEFAULT_COLORS.length];
}

/** The problem with a routine schedule, or null. Weekdays are numbers: 0 is Sunday. */
export function scheduleProblem(schedule) {
  if (!isRecord(schedule)) return "needs a schedule";
  const weekdays = (value, min) => Array.isArray(value) && value.length >= min && value.length <= 7
    && value.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) && new Set(value).size === value.length;
  if (schedule.type === "daily") {
    if (typeof schedule.time !== "string" || !CLOCK_TIME.test(schedule.time)) return "daily schedule time must be HH:MM";
    if (!weekdays(schedule.weekdays, 1)) return "daily schedule weekdays must be unique numbers 0-6 (0 is Sunday)";
    return null;
  }
  if (schedule.type === "cron") {
    const expression = typeof schedule.expression === "string" ? schedule.expression.trim().replace(/\s+/g, " ") : "";
    if (expression.length > 256 || expression.split(" ").length !== 5 || expression.includes("@") || !/^[\w*/,\-#?]+(?: [\w*/,\-#?]+){4}$/.test(expression)) {
      return "cron needs five fields: minute hour day-of-month month weekday";
    }
    const zone = typeof schedule.timeZone === "string" ? schedule.timeZone.trim() : "";
    if (!(zone === "UTC" || /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+$/.test(zone))) return "cron needs an IANA timeZone such as Asia/Amman or UTC";
    try { new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(0); } catch { return `unknown timeZone ${zone}`; }
    return null;
  }
  if (schedule.type === "interval") {
    if (!Number.isInteger(schedule.everyMinutes) || schedule.everyMinutes < 5 || schedule.everyMinutes > 1440) return "interval everyMinutes must be 5-1440";
    if (!Number.isInteger(schedule.anchorAt) || schedule.anchorAt < 0) return "interval needs anchorAt (milliseconds since the epoch)";
    if (schedule.weekdays !== undefined && !weekdays(schedule.weekdays, 1)) return "interval weekdays must be unique numbers 0-6";
    if (schedule.window !== undefined) {
      const w = schedule.window;
      if (!isRecord(w) || !CLOCK_TIME.test(w.start ?? "") || !CLOCK_TIME.test(w.end ?? "") || w.start >= w.end) return "interval window must be start < end, both HH:MM";
      const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
      if (minutes(w.end) - minutes(w.start) < schedule.everyMinutes) return "interval window must be at least as long as everyMinutes";
    }
    if (schedule.endsAt !== undefined && (!Number.isInteger(schedule.endsAt) || schedule.endsAt < schedule.anchorAt)) return "interval endsAt must not be before anchorAt";
    return null;
  }
  if (schedule.type === "once") return Number.isInteger(schedule.at) ? null : "once schedule needs at (milliseconds since the epoch)";
  return "schedule type must be daily, cron, interval or once";
}

const slugify = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "app";

/** Reads `teams/<slug>/`. */
export function readFolder(root, slug) {
  const errors = [], warnings = [];
  const at = `teams/${slug}`, dir = join(root, "teams", slug);
  const fail = (message, file) => errors.push(`${file ? `${at}/${file}` : at}: ${message}`);
  const warn = (message, file) => warnings.push(`${file ? `${at}/${file}` : at}: ${message}`);

  if (!SLUG.test(slug)) fail("the folder name must be a lowercase slug (letters, digits and -, up to 63 characters)");
  const mains = MAIN_FILES.filter((name) => existsSync(join(dir, name)));
  if (mains.length === 0) return { errors: [`${at}: needs team.md or bot.md`], warnings, folder: null };
  if (mains.length > 1) fail("has both team.md and bot.md; keep one");
  const main = mains[0];

  const files = listFiles(dir);
  if (files.length > LIMITS.folderFiles) fail(`has more than ${LIMITS.folderFiles} files`);
  let bytes = 0;
  const texts = new Map();
  const scanned = new Set();
  for (const file of files) {
    if (file.link) { fail("is a link; use the file itself", file.path); continue; }
    if (!allowedPath(file.path)) {
      fail("can't be in a template folder (allowed: team.md or bot.md, README.md, skills/<name>/SKILL.md, avatars/<key>.webp|png|jpg)", file.path);
      continue;
    }
    const size = lstatSync(join(dir, file.path)).size;
    bytes += size;
    if (file.path.startsWith("avatars/")) {
      const picture = readFileSync(join(dir, file.path));
      const kind = file.path.slice(file.path.lastIndexOf(".") + 1);
      if (size > LIMITS.avatarBytes) fail("is bigger than 64 KB", file.path);
      else if (!PICTURES[kind](picture)) fail(`isn't a ${kind.toUpperCase()} picture`, file.path);
    } else if (file.path.endsWith(".md")) {
      const content = readFileSync(join(dir, file.path), "utf8");
      texts.set(file.path, content);
      const before = errors.length;
      scanText(content, file.path, (m) => fail(m, file.path), (m) => warn(m, file.path));
      if (errors.length === before) scanned.add(file.path);
    }
  }
  if (bytes > LIMITS.folderBytes) fail("is bigger than 4 MB");

  let meta, body;
  try { ({ meta, body } = splitFrontmatter(texts.get(main) ?? "")); }
  catch (error) { return { errors: [...errors, `${at}/${main}: ${error.message}`], warnings, folder: null }; }
  const bad = (message) => fail(message, main);
  // Quoted YAML can spell hidden characters or phrases as escapes; scan the decoded values too.
  if (scanned.has(main)) scanText(collectStrings(meta).join("\n\n"), `${main} (decoded frontmatter)`, (m) => errors.push(`${at}/${m}`), () => {});

  if (meta.komabot !== 2) bad("expected komabot: 2");
  for (const field of RESERVED_FIELDS) {
    if (meta[field] !== undefined) bad(`${field} can't be set in a template; tiers and featured status come from registry/official.json, which maintainers own`);
  }
  const name = str(meta.name, 100);
  if (!name || !oneLine(name)) bad("name is required: one line, up to 100 characters");
  const tagline = str(meta.tagline, 160);
  if (!tagline || !oneLine(tagline)) bad("tagline is required: one line, up to 160 characters");
  const optionalText = (field, max) => {
    if (meta[field] === undefined || meta[field] === null) return null;
    const value = str(meta[field], max);
    if (!value) bad(`${field} must be text of at most ${max} characters`);
    return value;
  };
  const summary = optionalText("summary", 2000);
  const category = optionalText("category", 80);
  const license = optionalText("license", 80);
  // release is the template version. It is required, and a changed template needs a new one.
  let release = null;
  if (meta.release === undefined) bad("release is required: the template version, like 1.0.0");
  else if (!SEMVER.test(String(meta.release))) bad("release must look like 1.0.0");
  else release = String(meta.release);
  let setupMinutes = 5;
  if (meta.setupMinutes !== undefined) {
    if (!Number.isInteger(meta.setupMinutes) || meta.setupMinutes < 1 || meta.setupMinutes > 240) bad("setupMinutes must be a whole number from 1 to 240");
    else setupMinutes = meta.setupMinutes;
  }
  let outcomes = tagline ? [tagline] : [];
  if (meta.outcomes !== undefined) {
    if (!Array.isArray(meta.outcomes) || meta.outcomes.length < 1 || meta.outcomes.length > LIMITS.maxOutcomes || meta.outcomes.some((o) => !str(o, 240))) {
      bad("outcomes must be 1-12 lines of up to 240 characters");
    } else outcomes = meta.outcomes.map((o) => o.trim());
  }
  // The package carries the declared author. Repository provenance goes in the catalog.
  let author = null;
  if (meta.author === undefined) bad("author is required: author.name, and author.github for your GitHub user name");
  else {
    const authorName = isRecord(meta.author) ? str(meta.author.name, 100) : null;
    if (!authorName || !oneLine(authorName)) bad("author.name must be one line of up to 100 characters");
    else {
      author = { name: authorName };
      for (const key of Object.keys(meta.author)) if (!["name", "url", "github"].includes(key)) bad(`author.${key} isn't a known field (name, url, github)`);
      if (meta.author.github !== undefined) {
        if (typeof meta.author.github !== "string" || !GITHUB_HANDLE.test(meta.author.github)) bad("author.github must be a GitHub user name");
        else author.github = meta.author.github;
      }
      if (meta.author.url !== undefined) {
        const url = str(meta.author.url, 500);
        if (!url || !/^https:\/\/\S+$/.test(url)) bad("author.url must be an https link");
        else author.url = url;
      }
    }
  }
  let sourceRepository;
  if (meta.sourceRepository !== undefined) {
    const source = meta.sourceRepository;
    const name = isRecord(source) ? str(source.name, 100) : null;
    const url = isRecord(source) ? str(source.url, 500) : null;
    const parsed = url && /^https:\/\/[^\s\\]+$/.test(url) && URL.canParse(url) ? new URL(url) : null;
    if (!name || !oneLine(name) || !parsed || parsed.username || parsed.password || Object.keys(source).some((key) => !["name", "url"].includes(key))) {
      bad("sourceRepository must have a one-line name (100) and an HTTPS URL (500) without credentials");
    } else sourceRepository = { name, url };
  }
  let tags;
  if (meta.tags !== undefined) {
    if (!Array.isArray(meta.tags) || meta.tags.length > LIMITS.maxTags || meta.tags.some((t) => !str(t, 80))) bad("tags must be up to 30 short strings");
    else tags = meta.tags.map((t) => t.trim());
  }

  // Requirements.
  const apps = [];
  const requirements = isRecord(meta.requirements) ? meta.requirements : {};
  if (meta.requirements !== undefined && !isRecord(meta.requirements)) bad("requirements must be a set of fields");
  if (requirements.apps !== undefined && (!Array.isArray(requirements.apps) || requirements.apps.length > LIMITS.maxApps)) bad("requirements.apps must be a list of up to 30 apps");
  for (const app of Array.isArray(requirements.apps) ? requirements.apps : []) {
    const label = isRecord(app) ? str(app.label, 100) : null;
    if (!label) { bad("each app in requirements.apps needs a label (up to 100 characters)"); continue; }
    const appSlug = app.slug === undefined ? slugify(label) : (typeof app.slug === "string" ? app.slug : "");
    if (!CONNECTOR_SLUG.test(appSlug)) { bad(`app ${label} has an invalid slug`); continue; }
    if (app.reason !== undefined && !str(app.reason, 240)) { bad(`app ${label} has a reason over 240 characters`); continue; }
    if (app.optional !== undefined && typeof app.optional !== "boolean") { bad(`app ${label}: optional must be true or false`); continue; }
    apps.push({ slug: appSlug, label, reason: str(app.reason, 240) ?? `Connect ${label}.`, ...(app.optional === true ? { optional: true } : {}) });
  }
  const capabilities = [];
  if (requirements.capabilities !== undefined) {
    if (!Array.isArray(requirements.capabilities) || requirements.capabilities.length > LIMITS.maxCapabilities || requirements.capabilities.some((c) => !str(c, 80))) bad("requirements.capabilities must be up to 20 short strings");
    else capabilities.push(...requirements.capabilities.map((c) => c.trim()));
  }

  // Skills present in the folder.
  const skills = [];
  for (const file of files) {
    const match = file.path.match(/^skills\/([^/]+)\/SKILL\.md$/);
    if (!match || file.link) continue;
    const skillName = match[1];
    const label = file.path;
    const content = texts.get(file.path);
    if (content === undefined) continue;
    if (utf8(content) > LIMITS.skillFileBytes) { fail("is bigger than 256 KB", label); continue; }
    if (!/^---\r?\n/.test(content)) { fail("must start with a --- frontmatter block", label); continue; }
    const fields = skillFields(content);
    if (!fields) { fail("has no closing --- after its frontmatter", label); continue; }
    if (fields.name !== skillName) { fail(`frontmatter name must be ${skillName}`, label); continue; }
    const description = fields.description ?? "";
    if (!description || description.length > LIMITS.skillDescription) { fail("description is required and must be at most 1024 characters", label); continue; }
    if (/^[>|][+-]?\d*$/.test(description)) { fail("description must be on one line (skill fields are read one line each)", label); continue; }
    skills.push({
      name: skillName, description,
      ...(fields.license ? { license: fields.license } : {}),
      ...(fields.compatibility ? { compatibility: fields.compatibility } : {}),
      instructions: content,
    });
  }
  skills.sort((a, b) => (a.name < b.name ? -1 : 1));
  const skillNames = new Set(skills.map((s) => s.name));

  // Bots.
  const rawAgents = Array.isArray(meta.agents) ? meta.agents : [];
  if (rawAgents.length < 1 || rawAgents.length > LIMITS.maxAgents) bad("agents must list 1-50 bots");
  if (main === "bot.md" && rawAgents.length !== 1) bad("bot.md holds exactly one bot; use team.md for a department");
  const keys = new Set();
  const used = new Set();
  const agents = [];
  for (const [index, raw] of rawAgents.entries()) {
    const who = `bot ${index + 1}`;
    if (!isRecord(raw)) { bad(`${who} must be a set of fields`); continue; }
    const key = typeof raw.key === "string" && raw.key.length <= 64 && KEY.test(raw.key) ? raw.key : null;
    if (!key) bad(`${who} needs a key: lowercase letters, digits, - and _ (up to 64 characters)`);
    else if (keys.has(key)) bad(`${who} repeats key ${key}`);
    else keys.add(key);
    const agentName = str(raw.name, 100);
    if (!agentName || !oneLine(agentName)) bad(`${who} needs a one-line name of up to 100 characters`);
    const title = raw.title === undefined ? undefined : str(raw.title, 200);
    if (raw.title !== undefined && (!title || !oneLine(title))) bad(`${who} has a title that isn't one line of up to 200 characters`);
    const description = raw.description === undefined ? undefined : str(raw.description, 4000);
    if (raw.description !== undefined && !description) bad(`${who} has a description over 4000 characters`);
    let soul;
    if (raw.soul !== undefined) {
      if (typeof raw.soul !== "string" || utf8(raw.soul) > LIMITS.soulBytes) bad(`${who} has standing instructions (soul) over 24000 bytes`);
      else if (raw.soul.trim()) soul = raw.soul.trim();
    }
    const look = isRecord(raw.appearance) ? raw.appearance : {};
    if (raw.appearance !== undefined && !isRecord(raw.appearance)) bad(`${who}: appearance must be a set of fields`);
    let color = key ? defaultColor(slug, key) : DEFAULT_COLORS[0];
    if (look.color !== undefined) {
      if (!MASCOT_COLOR_SET.has(look.color)) bad(`${who} has an unsupported color; use one of ${MASCOT_COLORS.join(", ")}`);
      else color = look.color;
    }
    const expression = look.mascotExpression === undefined ? undefined : str(look.mascotExpression, 80);
    if (look.mascotExpression !== undefined && !expression) bad(`${who}: mascotExpression must be text of up to 80 characters`);
    let body_ = look.mascotBody === undefined ? undefined : str(look.mascotBody, 40);
    if (look.mascotBody !== undefined && !body_) bad(`${who}: mascotBody must be text of up to 40 characters`);
    if (body_ && !MASCOT_BODY_SET.has(body_)) warn(`${who}: mascotBody ${body_} is not a known body; KomaBot will show Koma`, main);
    let avatar;
    if (look.avatar !== undefined) {
      if (typeof look.avatar !== "string" || !PICTURE_PATH.test(look.avatar)) bad(`${who}: appearance.avatar must look like avatars/<key>.webp`);
      else if (!existsSync(join(dir, look.avatar))) bad(`${who}: appearance.avatar ${look.avatar} is not in the folder`);
      else avatar = look.avatar;
    }
    let agentSkills;
    if (raw.skills !== undefined) {
      if (!Array.isArray(raw.skills) || raw.skills.length > LIMITS.maxSkillsPerAgent) bad(`${who} lists too many skills (up to 20 per bot)`);
      else {
        agentSkills = [];
        for (const skill of raw.skills) {
          if (typeof skill !== "string" || !SKILL_NAME.test(skill) || skill.length > 64) bad(`${who} lists an invalid skill name`);
          else if (!skillNames.has(skill)) bad(`${who} uses skill ${skill}, but skills/${skill}/SKILL.md is missing`);
          else if (agentSkills.includes(skill)) bad(`${who} lists skill ${skill} twice`);
          else { agentSkills.push(skill); used.add(skill); }
        }
      }
    }
    let agentPlaybooks;
    if (raw.playbooks !== undefined) {
      if (!Array.isArray(raw.playbooks) || raw.playbooks.length > 40 || raw.playbooks.some((p) => typeof p !== "string" || !KEY.test(p))) bad(`${who} has an invalid playbooks list`);
      else agentPlaybooks = raw.playbooks;
    }
    if (key && agentName) {
      agents.push({
        key, name: agentName, ...(title ? { title } : {}), ...(description ? { description } : {}), ...(soul ? { soul } : {}),
        appearance: { color, ...(expression ? { mascotExpression: expression } : {}), ...(body_ ? { mascotBody: body_ } : {}), ...(avatar ? { avatar } : {}) },
        ...(agentPlaybooks?.length ? { playbooks: agentPlaybooks } : {}), ...(agentSkills?.length ? { skills: agentSkills } : {}),
      });
    }
  }
  // A package must carry every skill the template ships, so unused or extra skills stop the build.
  for (const skill of skills) if (!used.has(skill.name)) fail(`isn't used by any bot; remove it or list it under a bot's skills`, `skills/${skill.name}/SKILL.md`);
  if (used.size > LIMITS.maxSkillsPerPackage) bad(`uses ${used.size} skills; a package carries at most ${LIMITS.maxSkillsPerPackage}, and the build won't drop any`);

  // Team leader.
  const team = isRecord(meta.team) ? meta.team : {};
  if (meta.team !== undefined && !isRecord(meta.team)) bad("team must be a set of fields");
  const leader = team.leader ?? meta.chiefOfStaff;
  if (leader !== undefined && (typeof leader !== "string" || !keys.has(leader))) bad("team.leader names an unknown bot");
  const teamName = team.name === undefined ? name : str(team.name, 100);
  if (team.name !== undefined && (!teamName || !oneLine(teamName))) bad("team.name must be one line of up to 100 characters");
  const brief = team.brief === undefined ? undefined : str(team.brief, 12_000);
  if (team.brief !== undefined && !brief) bad("team.brief must be text of up to 12000 characters");

  // Playbooks.
  const playbooks = [];
  if (meta.playbooks !== undefined && (!Array.isArray(meta.playbooks) || meta.playbooks.length > LIMITS.maxPlaybooks)) bad("playbooks must be a list of up to 80");
  const playbookKeys = new Set();
  for (const [index, p] of (Array.isArray(meta.playbooks) ? meta.playbooks : []).entries()) {
    const label = `playbook ${index + 1}`;
    const ok = isRecord(p) && typeof p.key === "string" && KEY.test(p.key) && p.key.length <= 64 && str(p.name, 100) && str(p.summary, 300)
      && str(p.instructions, 24_000) && Array.isArray(p.triggers) && p.triggers.length >= 1 && p.triggers.length <= 30 && p.triggers.every((t) => str(t, 100));
    if (!ok) { bad(`${label} needs key, name (100), summary (300), instructions (24000) and 1-30 triggers (100 each)`); continue; }
    if (playbookKeys.has(p.key)) { bad(`${label} repeats key ${p.key}`); continue; }
    playbookKeys.add(p.key);
    playbooks.push({ key: p.key, name: p.name.trim(), summary: p.summary.trim(), triggers: p.triggers.map((t) => t.trim()), instructions: p.instructions.trim() });
  }
  for (const agent of agents) for (const key of agent.playbooks ?? []) if (!playbookKeys.has(key)) bad(`bot ${agent.key} uses playbook ${key}, which isn't defined`);

  // Rooms.
  const rooms = [];
  if (meta.rooms !== undefined && (!Array.isArray(meta.rooms) || meta.rooms.length > LIMITS.maxRooms)) bad("rooms must be a list of up to 30");
  const roomKeys = new Set();
  for (const [index, r] of (Array.isArray(meta.rooms) ? meta.rooms : []).entries()) {
    const label = `room ${index + 1}`;
    if (!isRecord(r) || typeof r.key !== "string" || !KEY.test(r.key) || r.key.length > 64 || !str(r.name, 100)) { bad(`${label} needs a key and a name (up to 100 characters)`); continue; }
    if (roomKeys.has(r.key)) { bad(`${label} repeats key ${r.key}`); continue; }
    roomKeys.add(r.key);
    if (!Array.isArray(r.members) || r.members.length < 1 || new Set(r.members).size !== r.members.length || r.members.some((m) => !keys.has(m))) { bad(`${label} members must be unique keys of bots in this template`); continue; }
    if (r.bulletin !== undefined && !str(r.bulletin, 12_000)) { bad(`${label} bulletin must be text of up to 12000 characters`); continue; }
    const responder = r.defaultResponder;
    let defaultResponder;
    if (responder === undefined) defaultResponder = { kind: "agent", agent: leader && r.members.includes(leader) ? leader : r.members[0] };
    else if (isRecord(responder) && (responder.kind === "everyone" || responder.kind === "mentions")) defaultResponder = { kind: responder.kind };
    else if (isRecord(responder) && responder.kind === "agent" && r.members.includes(responder.agent)) defaultResponder = { kind: "agent", agent: responder.agent };
    else { bad(`${label} defaultResponder must be everyone, mentions, or agent with a member's key`); continue; }
    rooms.push({ key: r.key, name: r.name.trim(), members: r.members, ...(r.bulletin ? { bulletin: r.bulletin.trim() } : {}), defaultResponder });
  }

  // Routines: always paused after install.
  const routines = [];
  if (meta.routines !== undefined && (!Array.isArray(meta.routines) || meta.routines.length > LIMITS.maxRoutines)) bad("routines must be a list of up to 50");
  const routineKeys = new Set();
  for (const [index, r] of (Array.isArray(meta.routines) ? meta.routines : []).entries()) {
    const label = `routine ${index + 1}`;
    if (!isRecord(r)) { bad(`${label} must be a set of fields`); continue; }
    if (r.enabledAfterInstall !== undefined && r.enabledAfterInstall !== false) { bad(`${label} must arrive paused (enabledAfterInstall: false)`); continue; }
    if (typeof r.key !== "string" || !KEY.test(r.key) || r.key.length > 64 || !str(r.name, 80) || !str(r.prompt, 20_000)) { bad(`${label} needs a key, a name (80) and a prompt (20000)`); continue; }
    if (routineKeys.has(r.key)) { bad(`${label} repeats key ${r.key}`); continue; }
    routineKeys.add(r.key);
    if (typeof r.agent !== "string" || !keys.has(r.agent)) { bad(`${label} names an unknown bot`); continue; }
    const runOn = r.runOn ?? "koma";
    if (!RUN_ON.includes(runOn)) { bad(`${label} runOn must be ${RUN_ON.join(" or ")}`); continue; }
    const problem = scheduleProblem(r.schedule);
    if (problem) { bad(`${label}: ${problem}`); continue; }
    const duration = r.durationMinutes ?? 30;
    if (!Number.isInteger(duration) || duration < 5 || duration > 240) { bad(`${label} durationMinutes must be 5-240`); continue; }
    if (r.timeoutMinutes !== undefined && (!Number.isInteger(r.timeoutMinutes) || r.timeoutMinutes < 5 || r.timeoutMinutes > 240)) { bad(`${label} timeoutMinutes must be 5-240`); continue; }
    if (r.overlap !== undefined && r.overlap !== "skip" && r.overlap !== "queue") { bad(`${label} overlap must be skip or queue`); continue; }
    routines.push({
      key: r.key, name: r.name.trim(), agent: r.agent, prompt: r.prompt.trim(), runOn, schedule: r.schedule, durationMinutes: duration,
      ...(r.timeoutMinutes !== undefined ? { timeoutMinutes: r.timeoutMinutes } : {}), ...(r.overlap ? { overlap: r.overlap } : {}),
    });
  }

  // Examples.
  const examples = [];
  if (meta.examples !== undefined && (!Array.isArray(meta.examples) || meta.examples.length > LIMITS.maxExamples)) bad("examples must be a list of up to 12");
  for (const [index, e] of (Array.isArray(meta.examples) ? meta.examples : []).entries()) {
    if (!isRecord(e) || !str(e.title, 120) || !str(e.input, 4000) || !str(e.output, 8000)) { bad(`example ${index + 1} needs title (120), input (4000) and output (8000)`); continue; }
    examples.push({ title: e.title.trim(), input: e.input.trim(), output: e.output.trim() });
  }

  if (errors.length) return { errors, warnings, folder: null };
  const def = {
    id: slug, release, name, tagline, summary: summary ?? tagline, category: category ?? "Community", author,
    license: license ?? "Apache-2.0", ...(tags ? { tags } : {}),
    outcomes, setupMinutes, requirements: { apps, capabilities }, agents,
    ...(leader ? { leader } : {}), teamName, ...(brief ? { brief } : {}),
    ...(rooms.length ? { rooms } : {}), ...(routines.length ? { routines } : {}), ...(playbooks.length ? { playbooks } : {}),
    ...(examples.length ? { examples } : {}),
  };
  const filePaths = files.filter((f) => !f.link).map((f) => f.path).sort();
  return { errors, warnings, folder: { slug, kind: main === "bot.md" ? "bot" : "department", main, body, def, skills, files: filePaths, sourceRepository } };
}
