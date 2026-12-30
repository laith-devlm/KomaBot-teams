// Turns a checked template folder into the generated files:
//   packages/<slug>.md                 one-file playbook (komabot: 1)
//   teams/<slug>/team.komateam.json    team file (komabot.team v1)
//   teams/<slug>/README.md             only when the folder has no hand-written one
// and the folder's entry in catalog.json (komabot.catalog v1).
import { stringify as stringifyYaml } from "yaml";
import { GENERATED_MARK, LIMITS, README_MARK, REQUIRED_SECTIONS } from "./rules.mjs";

const bytes = (value) => Buffer.byteLength(value, "utf8");
const list = (values) => values.map((value) => `- ${value}`).join("\n");
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LIBRARY_REPOSITORY = { name: "KomaBot-teams", url: "https://github.com/laith-devlm/KomaBot-teams" };
const withGitHubProfile = (author) => ({
  ...author,
  ...(author.github ? { githubUrl: `https://github.com/${author.github}` } : {}),
});

/** The skills a v1 playbook can carry: every bot's list within 20, and 20 skills in all. */
function inlineSkills(folder) {
  const { def } = folder;
  const named = new Set(def.agents.flatMap((agent) => agent.skills ?? []));
  const entries = folder.skills.filter((skill) => named.has(skill.name));
  const fits = entries.length > 0 && entries.length <= LIMITS.maxSkillsPerPackage
    && def.agents.every((agent) => (agent.skills?.length ?? 0) <= LIMITS.maxSkillsPerAgent);
  return { named, entries, fits };
}

/** The `package` object a komabot: 1 playbook carries in its frontmatter. */
function packageDefinition(folder, withSkills) {
  const { def } = folder;
  const { entries } = inlineSkills(folder);
  const agents = def.agents.map((agent) => {
    const { avatar: _avatar, ...look } = agent.appearance;
    const { skills, ...rest } = agent;
    return { ...rest, appearance: look, ...(withSkills && skills ? { skills } : {}) };
  });
  return {
    id: def.id, release: def.release, name: def.name, tagline: def.tagline, summary: def.summary, category: def.category,
    author: def.author, license: def.license,
    ...(def.tags ? { tags: def.tags } : {}), outcomes: def.outcomes, setupMinutes: def.setupMinutes,
    requirements: def.requirements, agents,
    ...(def.leader ? { chiefOfStaff: def.leader } : {}),
    ...(def.rooms ? { rooms: def.rooms } : {}),
    ...(def.routines ? { routines: def.routines.map((routine) => ({ ...routine, enabledAfterInstall: false })) } : {}),
    ...(def.playbooks ? { playbooks: def.playbooks } : {}),
    ...(withSkills ? { skills: { version: 1, entries } } : {}),
    ...(def.examples ? { examples: def.examples } : {}),
  };
}

function scheduleText(schedule) {
  if (schedule.type === "daily") return `${schedule.time} on ${schedule.weekdays.map((day) => WEEKDAYS[day]).join(", ")}`;
  if (schedule.type === "cron") return `cron \`${schedule.expression}\` (${schedule.timeZone})`;
  if (schedule.type === "interval") return `every ${schedule.everyMinutes} minutes`;
  return "once";
}

/** The readable part of a playbook, for people and for agents that read it without KomaBot. */
function standardBody(def, pkg) {
  const lead = def.leader ?? def.agents[0].key;
  const team = def.agents.map((agent) => [
    `### ${agent.name} — ${agent.title ?? "Specialist"}`, `Role key: \`${agent.key}\``,
    agent.playbooks?.length ? `Playbooks: ${agent.playbooks.map((key) => `\`${key}\``).join(", ")}` : "",
    agent.skills?.length ? `Skills: ${agent.skills.join(", ")}` : "", agent.description ?? "",
  ].filter(Boolean).join("\n\n")).join("\n\n");
  const connections = def.requirements.apps.length
    ? def.requirements.apps.map((app) => `- **${app.label}${app.optional ? " (optional)" : ""}:** ${app.reason}`).join("\n")
    : "- No connected apps are required.";
  const rooms = (def.rooms ?? []).map((room) => [`### ${room.name}`, `Members: ${room.members.map((key) => `\`${key}\``).join(", ")}`, room.bulletin ?? ""].filter(Boolean).join("\n\n")).join("\n\n");
  const routines = (def.routines ?? []).map((routine) => [`### ${routine.name}`, `Owner: \`${routine.agent}\`. Schedule: ${scheduleText(routine.schedule)}. Paused until you turn it on.`, routine.prompt].join("\n\n")).join("\n\n");
  const playbooks = (def.playbooks ?? []).map((p) => [`### ${p.name}`, `Use when: ${p.triggers.join(", ")}`, p.summary, p.instructions].join("\n\n")).join("\n\n");
  const examples = (def.examples ?? []).map((e) => [`### ${e.title}`, "Ask:", e.input, "Expected result:", e.output].join("\n\n")).join("\n\n");
  const skills = pkg.skills ? "" : def.agents.flatMap((agent) => agent.skills ?? []).length ? `Skills used: ${[...new Set(def.agents.flatMap((agent) => agent.skills ?? []))].join(", ")}` : "";
  return [
    `# ${def.name}`, def.tagline,
    "> Hand this file to a lead agent and ask it to set the team up. KomaBot can also import it directly.",
    "## Activation\n\nYou are the lead for this team. Read the whole file, confirm the goal and any missing inputs, then create or delegate to the roles below, keeping their names, ownership and boundaries. If you can't create separate agents, play each role in turn and keep their outputs apart.\n\nNever ask for pasted passwords or keys; use the normal connect flow. Don't send messages, publish, spend money, delete data or turn on a schedule without the user's approval. Every routine starts paused.",
    `## Mission\n\n${def.summary}`, `## Outcomes\n\n${list(def.outcomes)}`, `## Connections\n\n${connections}`, `## Team\n\n${team}`,
    `## Chief of Staff\n\nThe lead is \`${lead}\`. It owns delegation, merging the roles' work and the final answer.`,
    rooms ? `## Shared rooms\n\n${rooms}` : "", routines ? `## Suggested routines\n\n${routines}` : "",
    playbooks ? `## Playbooks\n\n${playbooks}` : "", skills ? `## Skills\n\n${skills}` : "", examples ? `## Example jobs\n\n${examples}` : "",
    "## Completion rule\n\nGive the user one clear result. Separate what you found from what you infer, link sources for outside material, and say what still needs their approval or a connected app.",
  ].filter(Boolean).join("\n\n") + "\n";
}

const hasEverySection = (body) => REQUIRED_SECTIONS.every((heading) => new RegExp(`^## ${heading}\\s*$`, "m").test(body));

/**
 * `{ markdown }` for the folder's one-file playbook, or `{ error }` when it can't be built complete.
 * A package always carries every skill its bots use, with the instructions. When that doesn't fit (more than 20
 * skills, more than 20 for one bot, or over 1 MB) the build fails instead of shipping a package that silently lacks them.
 */
export function packageMarkdown(folder) {
  const { named, entries, fits } = inlineSkills(folder);
  const usesSkills = named.size > 0;
  const missing = [...named].filter((name) => !entries.some((skill) => skill.name === name));
  if (missing.length) return { error: `teams/${folder.slug}: skills ${missing.join(", ")} are used but have no SKILL.md` };
  if (usesSkills && !fits) {
    return { error: `teams/${folder.slug}: can't build a complete package: it uses ${named.size} skills (${[...named].sort().join(", ")}); a package carries at most ${LIMITS.maxSkillsPerPackage}, and at most ${LIMITS.maxSkillsPerAgent} per bot. The build won't drop skills.` };
  }
  const pkg = packageDefinition(folder, usesSkills);
  const frontmatter = stringifyYaml({ komabot: 1, ...pkg }, { lineWidth: 0 }).trimEnd();
  const body = hasEverySection(folder.body) ? (folder.body.startsWith("\n") ? folder.body : `\n${folder.body}`) : `\n${standardBody(folder.def, pkg)}`;
  const markdown = `---\n${GENERATED_MARK}${folder.slug}/${folder.main} by scripts/build-catalog.mjs. Edit that folder, not this file.\n${frontmatter}\n---\n${body}`;
  if (bytes(markdown) > LIMITS.packageMarkdownBytes) {
    return { error: `teams/${folder.slug}: can't build a complete package: it would be ${bytes(markdown)} bytes with every skill (${[...named].sort().join(", ") || "no skills"}); the limit is ${LIMITS.packageMarkdownBytes}. The build won't drop skills.` };
  }
  return { markdown };
}

/** The team file, `komabot.team` version 1. */
export function manifestJson(folder) {
  const { def } = folder;
  const room = def.rooms?.[0];
  const leader = def.leader;
  let defaultResponder = { kind: "mentions" };
  if (room?.defaultResponder.kind === "agent") defaultResponder = { kind: "member", member: room.defaultResponder.agent };
  else if (room) defaultResponder = { kind: room.defaultResponder.kind };
  else if (leader) defaultResponder = { kind: "member", member: leader };
  const manifest = {
    format: "komabot.team",
    version: 1,
    team: {
      name: def.teamName,
      description: def.summary,
      members: def.agents.map((agent) => ({
        key: agent.key, name: agent.name, title: agent.title ?? "Specialist", description: agent.description ?? "",
        ...(agent.soul ? { soul: agent.soul } : {}),
        appearance: {
          color: agent.appearance.color,
          ...(agent.appearance.mascotExpression ? { mascotExpression: agent.appearance.mascotExpression } : {}),
          ...(agent.appearance.mascotBody ? { mascotBody: agent.appearance.mascotBody } : {}),
        },
      })),
      room: { name: room?.name ?? `${def.teamName.slice(0, 94)} Room`, bulletin: room?.bulletin ?? def.brief ?? "", defaultResponder },
    },
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** A README for people browsing the folder on GitHub. Written only when the folder has none of its own. */
export function readmeText(folder) {
  const { def } = folder;
  const bots = def.agents.map((agent) => `- **${agent.name}**${agent.title ? ` — ${agent.title}` : ""}`).join("\n");
  const skills = folder.skills.map((skill) => `- **${skill.name}:** ${skill.description}`).join("\n");
  const apps = def.requirements.apps.length ? def.requirements.apps.map((app) => `- ${app.label}${app.optional ? " (optional)" : ""}: ${app.reason}`).join("\n") : "";
  return [
    README_MARK, `# ${def.name}`, def.tagline, `## ${folder.kind === "bot" ? "Bot" : "Bots"}\n\n${bots}`,
    skills ? `## Skills\n\n${skills}` : "", apps ? `## Connected apps\n\n${apps}` : "",
    "## Use it\n\nOpen **Templates** in KomaBot, pick this one and review the draft before you create it. Routines arrive paused, and you connect your own apps.",
  ].filter(Boolean).join("\n\n") + "\n";
}

/**
 * The folder's entry in catalog.json. `tier` and `featured` come from registry/official.json, never from the template.
 * `sha256` holds the hex SHA-256 of the generated package and team file, so a reader can check that what it
 * installs is byte for byte what was reviewed at the commit it fetched.
 */
export function catalogEntry(folder, { tier, featured, sha256, pictures = {}, creator }) {
  const { def, slug } = folder;
  return {
    slug, version: def.release, tier, ...(featured ? { featured: true } : {}),
    name: def.name, summary: def.tagline, category: def.category, outcome: def.outcomes[0].slice(0, 300), setupMinutes: def.setupMinutes,
    package: `packages/${slug}.md`,
    manifest: `teams/${slug}/team.komateam.json`, readme: `teams/${slug}/README.md`, members: def.agents.length,
    skills: folder.skills.map((skill) => `teams/${slug}/skills/${skill.name}/SKILL.md`),
    requires: { apps: def.requirements.apps.map((app) => app.label) },
    folder: `teams/${slug}`, kind: folder.kind, main: `teams/${slug}/${folder.main}`, license: def.license,
    author: withGitHubProfile(def.author),
    ...(creator ? { creator: withGitHubProfile(creator) } : {}),
    sourceRepository: folder.sourceRepository ?? LIBRARY_REPOSITORY,
    publisher: "KomaBot Teams",
    sha256,
    avatars: def.agents.map((agent) => ({
      key: agent.key, name: agent.name, color: agent.appearance.color,
      ...(agent.appearance.mascotBody ? { mascotBody: agent.appearance.mascotBody } : {}),
      ...(agent.appearance.mascotExpression ? { mascotExpression: agent.appearance.mascotExpression } : {}),
      ...(agent.appearance.avatar ? { picture: `teams/${slug}/${agent.appearance.avatar}`, ...(pictures[agent.appearance.avatar] ? { pictureSha256: pictures[agent.appearance.avatar] } : {}) } : {}),
    })),
  };
}
