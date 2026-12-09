// Helpers for the tooling tests: build throwaway repositories in a temp folder.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function tempRepo() {
  const root = mkdtempSync(join(tmpdir(), "komabot-teams-"));
  write(root, "catalog.json", `${JSON.stringify({ format: "komabot.catalog", version: 1, teams: [] }, null, 2)}\n`);
  mkdirSync(join(root, "packages"), { recursive: true });
  setRegistry(root);
  return root;
}

/** Writes registry/official.json, registry/revoked.json and registry/releases.json. */
export function setRegistry(root, { maintainers = ["laith-devlm"], official = [], featured = [], revoked = [], releases = [] } = {}) {
  write(root, "registry/releases.json", `${JSON.stringify({ format: "komabot.releases", version: 1, releases }, null, 2)}\n`);
  write(root, "registry/official.json", `${JSON.stringify({ format: "komabot.registry", version: 1, maintainers, official, featured }, null, 2)}\n`);
  write(root, "registry/revoked.json", `${JSON.stringify({ format: "komabot.revoked", version: 1, revoked }, null, 2)}\n`);
}

export function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

/** A PNG-looking file: the signature plus padding. The tooling only checks the signature and the size. */
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

export const skill = (name, description = `Does the ${name} job.`, extra = "") =>
  `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n\nStep one.\nStep two.\n`;

/** A department with two bots, a room, a paused routine, a playbook, an example, two skills and a picture. */
export function addDesk(root, slug = "sample-desk", overrides = {}) {
  const meta = {
    komabot: 2, name: "Sample Desk", tagline: "Plans the work and checks it.", summary: "A small team used by the tooling tests.",
    category: "Engineering", release: "1.2.0", author: { name: "Test Author", url: "https://example.com/author" }, license: "Apache-2.0",
    tags: ["test"], outcomes: ["A plan.", "A review."], setupMinutes: 4,
    requirements: { apps: [{ label: "GitHub", reason: "Read issues." }, { label: "Linear", slug: "linear", reason: "Track work.", optional: true }], capabilities: ["browser"] },
    team: { name: "Sample Desk", leader: "lead" },
    agents: [
      { key: "lead", name: "Lead", title: "Chief of Staff", description: "Plans and hands out work.", soul: "Stay calm.\n---\nAsk before sending anything.\n",
        appearance: { color: "blue", mascotExpression: "focused", mascotBody: "cursor", avatar: "avatars/lead.png" }, skills: ["plan-work"], playbooks: ["kickoff"] },
      { key: "checker", name: "Checker", title: "Reviewer", description: "Checks the plan.", appearance: { color: "silver" }, skills: ["plan-work", "check-work"] },
    ],
    rooms: [{ key: "desk", name: "Desk", members: ["lead", "checker"], bulletin: "Keep it short." }],
    routines: [{ key: "monday-plan", name: "Monday plan", agent: "lead", prompt: "Draft this week's plan.", runOn: "koma",
      schedule: { type: "daily", time: "09:00", weekdays: [1] }, durationMinutes: 20 },
    { key: "friday-cron", name: "Friday review", agent: "checker", prompt: "Review the week.", runOn: "cloud",
      schedule: { type: "cron", expression: "0 16 * * 5", timeZone: "Asia/Amman" }, durationMinutes: 30, overlap: "skip" }],
    playbooks: [{ key: "kickoff", name: "Kickoff", summary: "How to start a job.", triggers: ["new job", "start"], instructions: "Ask for the goal first." }],
    examples: [{ title: "A small job", input: "Plan the release.", output: "A three-step plan." }],
    ...overrides,
  };
  return writeTemplate(root, slug, "team.md", meta, "# Sample Desk\n\nA department for tests.\n", {
    "skills/plan-work/SKILL.md": skill("plan-work"), "skills/check-work/SKILL.md": skill("check-work", "Checks a plan.", "license: Apache-2.0\n"),
    "avatars/lead.png": PNG,
  });
}

export function addHelper(root, slug = "sample-helper", overrides = {}) {
  const meta = {
    komabot: 2, name: "Sample Helper", tagline: "A single helper bot.", release: "1.0.0", author: { name: "Test Helper", github: "test-helper" },
    agents: [{ key: "helper", name: "Helper", appearance: { color: "green" } }], ...overrides,
  };
  return writeTemplate(root, slug, "bot.md", meta, "# Sample Helper\n", {});
}

import { stringify } from "yaml";
export function writeTemplate(root, slug, main, meta, body, files) {
  write(root, `teams/${slug}/${main}`, `---\n${stringify(meta, { lineWidth: 0 })}---\n\n${body}`);
  for (const [path, content] of Object.entries(files)) write(root, `teams/${slug}/${path}`, content);
  return slug;
}
