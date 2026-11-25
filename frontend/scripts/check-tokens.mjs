// Flags colour, radius, duration, easing and metric literals outside globals.css (Constitution Art. I, II).
// Scans frontend/app and frontend/components only. Not globals.css, not tests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RULES = [
  ["hex colour", /#[0-9a-fA-F]{3,8}\b/g],
  ["rgb()", /\brgba?\(/g],
  ["hsl()", /\bhsla?\(/g],
  ["oklch()", /\boklch\(/g],
  ["arbitrary colour [#", /\[#/g],
  ["arbitrary radius rounded-[", /rounded-\[/g],
  ["arbitrary duration duration-[", /duration-\[/g],
  ["arbitrary easing ease-[", /ease-\[/g],
  ["cubic-bezier(", /cubic-bezier\(/g],
  ["millisecond literal", /\b\d+ms\b/g],
  ["metric-looking decimal", /\b0\.\d{2,}\b/g],
];

/** Returns [{ file, line, rule, match }] for every literal found in `text`. */
export function scan(text, filename) {
  const hits = [];
  text.split("\n").forEach((content, i) => {
    for (const [rule, re] of RULES) {
      for (const m of content.matchAll(re)) {
        hits.push({ file: filename, line: i + 1, rule, match: m[0] });
      }
    }
  });
  return hits;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (/\.(tsx?|jsx?|mjs|css)$/.test(name) && name !== "globals.css") yield full;
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const all = [];
  for (const sub of ["app", "components"]) {
    for (const file of walk(path.join(root, sub))) {
      all.push(...scan(readFileSync(file, "utf8"), path.relative(root, file)));
    }
  }
  for (const h of all) console.error(`${h.file}:${h.line}  ${h.rule}  ${h.match}`);
  if (all.length) {
    console.error(`check-tokens: ${all.length} hit(s)`);
    process.exit(1);
  }
  console.log("check-tokens: clean");
}
