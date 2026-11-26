// Fails if fixture data could ship (006 plan §5 "CI leak check", L-02; Constitution Art. I.1).
//   1. Build output: greps NEXT_DIST_DIR (default .next), public/ and out/ (when present) for the fixture's
//      generator marker and its FIXTURE_ run-name prefix. `<distDir>/cache` is skipped: it is a build cache, not served.
//   2. Source: fails if app/, components/ or lib/ mention tests/fixtures.
// Run from frontend/. Prints every hit and exits 1 if there is any.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Built from parts so this file never matches itself.
const MARKERS = [["FIXTURE", "DO", "NOT", "SHIP"].join("-"), "FIXTURE" + "_"];
const SOURCE_REFERENCE = "tests/" + "fixtures";
const SOURCE_DIRS = ["app", "components", "lib"];

function* walk(dir, skip = new Set()) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (skip.has(full)) continue;
    if (statSync(full).isDirectory()) yield* walk(full, skip);
    else yield full;
  }
}

/** Every file under `dirs` (missing folders are skipped) that contains a fixture marker: [{ file, match }]. */
export function scanOutput(dirs) {
  const hits = [];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const file of walk(dir, new Set([path.join(dir, "cache")]))) {
      const text = readFileSync(file, "latin1");
      for (const marker of MARKERS) if (text.includes(marker)) hits.push({ file, match: marker });
    }
  }
  return hits;
}

/** Every file under `<root>/{app,components,lib}` that mentions tests/fixtures: [{ file, match }]. */
export function scanSources(root) {
  const hits = [];
  for (const sub of SOURCE_DIRS) {
    const dir = path.join(root, sub);
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      if (readFileSync(file, "utf8").includes(SOURCE_REFERENCE)) hits.push({ file, match: SOURCE_REFERENCE });
    }
  }
  return hits;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const root = process.cwd();
  const distDir = process.env.NEXT_DIST_DIR ?? ".next";
  const outputDirs = [distDir, "public", "out"].map((d) => path.resolve(root, d));
  const hits = [...scanOutput(outputDirs), ...scanSources(root)];
  for (const h of hits) console.error(`${path.relative(root, h.file)}  ${h.match}`);
  if (hits.length) {
    console.error(`check-no-fixture: ${hits.length} hit(s). Fixture data must never reach a build that ships.`);
    process.exit(1);
  }
  console.log(`check-no-fixture: clean (${[distDir, "public", "out"].join(", ")}; ${SOURCE_DIRS.join(", ")})`);
}
