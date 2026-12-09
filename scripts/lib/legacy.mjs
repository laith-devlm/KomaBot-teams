// Detects identifiers of the earlier format, so they never come back. The names are built from fragments at runtime,
// so this file (and anything that imports it) doesn't contain them. It looks through case, accents, full-width and
// look-alike letters, zero-width and other invisible characters, \uXXXX / &#x..; escapes, and separators between
// letters (a-b-c-d, a b c d, a_b_c_d). validate.mjs runs it over the whole tree, file and folder names included,
// so the pull request guard enforces it with the base branch's copy.
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const word = (...parts) => parts.join("");
// Each name: its letters, and where a separator may split it into two words (for example "bot" + "mrr").
const NAMES = [
  { letters: word("ma", "us"), splits: [] },
  { letters: word("bot", "mrr"), splits: [3] },
  { letters: word("mil", "ind"), splits: [] },
];

// Look-alike letters from other scripts, mapped to the Latin letter they imitate. Escapes keep this file ASCII.
const HOMOGLYPHS = {
  "\u0430": "a", "\u0410": "a", "\u03b1": "a", "\u0391": "a", "\u0251": "a",
  "\u0432": "b", "\u0412": "b", "\u0392": "b", "\u042c": "b", "\u0184": "b",
  "\u0501": "d", "\u217e": "d",
  "\u0435": "e", "\u0415": "e", "\u03b5": "e", "\u0395": "e",
  "\u0456": "i", "\u0406": "i", "\u03b9": "i", "\u0399": "i", "\u0131": "i", "\u04c0": "i", "\u04cf": "l",
  "\u043c": "m", "\u041c": "m", "\u039c": "m", "\u217f": "m",
  "\u043f": "n", "\u0578": "n", "\u03b7": "n",
  "\u043e": "o", "\u041e": "o", "\u03bf": "o", "\u039f": "o", "\u0585": "o", "\u0ce6": "o",
  "\u0433": "r", "\u0491": "r",
  "\u0455": "s", "\u0405": "s", "\u01bd": "s", "\u0282": "s",
  "\u0442": "t", "\u0422": "t", "\u03c4": "t", "\u03a4": "t",
  "\u057d": "u", "\u03c5": "u", "\u03bc": "u", "\u0446": "u", "\u1d1c": "u", "\u028b": "u",
  "\u217c": "l",
};
const HOMOGLYPH_RE = new RegExp("[" + Object.keys(HOMOGLYPHS).join("") + "]", "gu");

/** Text as a reader would see it: escapes decoded, invisible characters gone, look-alikes folded, lower case. */
export function foldText(text) {
  return String(text)
    .replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|&#x([0-9a-fA-F]{1,6});|&#(\d{1,7});/g, (all, a, b, c, d, e) => {
      const code = parseInt(a ?? b ?? c ?? d ?? "", a || b || c || d ? 16 : 10) || parseInt(e ?? "", 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}\u034f\u115f\u1160\u3164\uffa0]/gu, "")
    .replace(HOMOGLYPH_RE, (ch) => HOMOGLYPHS[ch])
    .toLowerCase();
}

const escapeRe = (s) => s.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
// Whole name, or a name split once at a word boundary by up to two separators (two words joined by a dash or a space), or every letter
// split by the same separator (a-b-c-d). Single gaps inside a word aren't matched, so ordinary words stay clear.
const UNIFORM = NAMES.map(({ letters }) => {
  const chars = [...letters].map(escapeRe);
  return new RegExp(chars[0] + "([-_. ])" + chars.slice(1).join("\\1"), "u");
});
const SIMPLE = new RegExp(NAMES.map(({ letters, splits }) => [escapeRe(letters), ...splits.map((at) => escapeRe(letters.slice(0, at)) + "[-_. ]{1,2}" + escapeRe(letters.slice(at)))].join("|")).join("|"), "u");

/** True when a line of text, a file name or a path contains a legacy identifier in any of the forms above. */
export function hasLegacy(text) {
  const folded = foldText(text);
  return SIMPLE.test(folded) || UNIFORM.some((re) => re.test(folded));
}

/** Line numbers (1-based) of the lines in a text that contain one. */
export function legacyLines(text) {
  const out = [];
  String(text).split("\n").forEach((line, i) => { if (hasLegacy(line)) out.push(i + 1); });
  return out;
}

/** Hits in a file's bytes: UTF-8 lines, and for binary files the Latin-1 and UTF-16 readings too. */
export function legacyInBytes(buffer) {
  const hits = new Set(legacyLines(buffer.toString("utf8")));
  if (buffer.includes(0)) {
    if (hasLegacy(buffer.toString("latin1").replace(/[^\x20-\x7e]+/g, " "))) hits.add("binary");
    for (const offset of [0, 1]) if (hasLegacy(buffer.subarray(offset).toString("utf16le").replace(/[^\x20-\x7e]+/g, " "))) hits.add("binary");
  }
  return [...hits];
}

/** Every file under root (without .git and node_modules), as forward-slash paths. Symlinks are listed, not followed. */
export function treeFiles(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const path = rel ? rel + "/" + entry.name : entry.name;
      if (entry.isDirectory()) { out.push(path + "/"); walk(join(dir, entry.name), path); } else out.push(path);
    }
  };
  walk(root, "");
  return out;
}

/** "path (name)" and "path:line" hits for the given files (default: the whole tree). Directories end with "/". */
export function legacyHits(root, files = treeFiles(root)) {
  const hits = [];
  for (const file of files) {
    if (hasLegacy(file)) hits.push(file + " (name)");
    if (file.endsWith("/")) continue;
    let stat;
    try { stat = lstatSync(join(root, file)); } catch { continue; }
    if (!stat.isFile()) continue;
    for (const line of legacyInBytes(readFileSync(join(root, file)))) hits.push(file + ":" + line);
  }
  return hits;
}
