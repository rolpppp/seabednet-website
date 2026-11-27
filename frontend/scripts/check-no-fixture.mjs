// Fails if fixture data or the development mock API could ship (006 plan §5 "CI leak check", L-02; 010 T043,
// FR-017; Constitution Art. I.1, IV.7).
//   1. Build output: greps NEXT_DIST_DIR (default .next), public/ and out/ (when present) for the fixture's
//      generator marker, its FIXTURE_ run-name prefix, the mock results' MOCK-API marker and the mock's name.
//      `<distDir>/cache` is skipped: it is a build cache, not served.
//      The e2e build (NEXT_DIST_DIR=.next-e2e) is made from the fixture on purpose and never ships, so its folder is
//      not scanned; public/ and out/ still are (010 phase E; pending Rolf's approval).
//   2. Source: fails if app/, components/ or lib/ mention tests/fixtures (site data and the mock's canned results)
//      or scripts/mock-api.
// Run from frontend/. Prints every hit and exits 1 if there is any.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Built from parts so this file never matches itself.
const MOCK_NAME = "mock" + "-api";
const MARKERS = [
  ["FIXTURE", "DO", "NOT", "SHIP"].join("-"),
  "FIXTURE" + "_",
  ["MOCK", "API", "DO", "NOT", "SHIP"].join("-"),
  MOCK_NAME,
];
const SOURCE_REFERENCES = ["tests/" + "fixtures", "scripts/" + MOCK_NAME];
const SOURCE_DIRS = ["app", "components", "lib"];
// The build `build:e2e` makes from the fixture; it is tested, never deployed.
const E2E_DIST_DIR = ".next-e2e";

/** The build-output folders to scan for `distDir`: the e2e build's own folder is left out. */
export function outputDirsFor(distDir) {
  const dirs = path.basename(path.resolve(distDir)) === E2E_DIST_DIR ? [] : [distDir];
  return [...dirs, "public", "out"];
}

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

/** Every file under `<root>/{app,components,lib}` that mentions tests/fixtures or scripts/mock-api: [{ file, match }]. */
export function scanSources(root) {
  const hits = [];
  for (const sub of SOURCE_DIRS) {
    const dir = path.join(root, sub);
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      const text = readFileSync(file, "utf8");
      for (const ref of SOURCE_REFERENCES) if (text.includes(ref)) hits.push({ file, match: ref });
    }
  }
  return hits;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const root = process.cwd();
  const distDir = process.env.NEXT_DIST_DIR ?? ".next";
  const scanned = outputDirsFor(distDir);
  const outputDirs = scanned.map((d) => path.resolve(root, d));
  const hits = [...scanOutput(outputDirs), ...scanSources(root)];
  for (const h of hits) console.error(`${path.relative(root, h.file)}  ${h.match}`);
  if (hits.length) {
    console.error(
      `check-no-fixture: ${hits.length} hit(s). Fixture data and the mock API must never reach a build that ships.`,
    );
    process.exit(1);
  }
  console.log(`check-no-fixture: clean (${scanned.join(", ")}; ${SOURCE_DIRS.join(", ")})`);
}
