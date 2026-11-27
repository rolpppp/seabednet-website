// 006 T018 / L-02: check-no-fixture finds fixture markers in build output and fixture references in app source.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
// @ts-expect-error plain .mjs script without type declarations
import { outputDirsFor as outputDirsForJs, scanOutput as scanOutputJs, scanSources as scanSourcesJs } from "../../scripts/check-no-fixture.mjs";

type Hit = { file: string; match: string };
const scanOutput = scanOutputJs as (dirs: string[]) => Hit[];
const scanSources = scanSourcesJs as (root: string) => Hit[];
const outputDirsFor = outputDirsForJs as (distDir: string) => string[];

const script = path.resolve(import.meta.dirname, "../../scripts/check-no-fixture.mjs");
const roots: string[] = [];

/** A temp folder holding `files` (relative path → content). */
function tree(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "no-fixture-"));
  roots.push(root);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const marker = ["FIXTURE", "DO", "NOT", "SHIP"].join("-");
const runName = "FIXTURE_" + "B0_seed1";
// 010 T043: the development mock of the inference API and its canned results.
const mockMarker = ["MOCK", "API", "DO", "NOT", "SHIP"].join("-");
const mockName = "mock" + "-api";

describe("scanOutput", () => {
  test("finds the generator marker and fixture run names in any file", () => {
    const root = tree({
      ".next/server/app/results.html": `<span>${runName}</span>`,
      ".next/static/chunks/a.js": `var g="${marker}";`,
      ".next/server/app/about.html": "<p>clean</p>",
    });
    const hits = scanOutput([path.join(root, ".next")]);
    expect(hits.map((h) => path.relative(root, h.file)).sort()).toEqual([
      ".next/server/app/results.html",
      ".next/static/chunks/a.js",
    ]);
    expect(hits.map((h) => h.match).sort()).toEqual([marker, "FIXTURE_"].sort());
  });

  test("finds the mock API's marker and its name in any file (010 T043)", () => {
    const root = tree({
      ".next/server/app/index.html": `<script>{"_marker":"${mockMarker}"}</script>`,
      ".next/static/chunks/b.js": `import("../scripts/${mockName}.mjs")`,
      ".next/static/chunks/c.js": "var api='/api/v1/predict';",
    });
    const hits = scanOutput([path.join(root, ".next")]);
    expect(hits.map((h) => `${path.relative(root, h.file)} ${h.match}`).sort()).toEqual([
      `.next/server/app/index.html ${mockMarker}`,
      `.next/static/chunks/b.js ${mockName}`,
    ]);
  });

  test("passes on clean output and skips folders that don't exist", () => {
    const root = tree({ ".next/server/app/index.html": "<h1>SeaBed-Net</h1>", "public/logo.svg": "<svg/>" });
    expect(scanOutput([path.join(root, ".next"), path.join(root, "public"), path.join(root, "out")])).toEqual([]);
  });
});

describe("scanSources", () => {
  test("fails when app, components or lib mention tests/fixtures", () => {
    const root = tree({
      "app/page.tsx": 'import data from "../tests/fixtures/site_data.fixture.json";',
      "components/x.tsx": "export const X = 1;",
      "lib/y.ts": "// reads tests/fixtures for convenience",
      "tests/unit/z.test.ts": 'readFileSync("tests/fixtures/site_data.fixture.json")',
    });
    expect(scanSources(root).map((h) => h.file.replace(`${root}${path.sep}`, "")).sort()).toEqual([
      "app/page.tsx",
      "lib/y.ts",
    ]);
  });

  test("fails when app, components or lib reach the mock API or its canned results (010 T043)", () => {
    const root = tree({
      "app/(predict)/page.tsx": `import { createMockApi } from "../../scripts/${mockName}.mjs";`,
      "components/predict/x.tsx": 'import r from "../../tests/fixtures/mock-results/b0.json";',
      "lib/predict/api.ts": 'export const API_BASE = "/api/v1";',
      "tests/unit/m.test.ts": `import "../../scripts/${mockName}.mjs";`,
      "playwright.config.ts": `command: "node scripts/${mockName}.mjs"`,
    });
    const hits = scanSources(root).map((h) => `${h.file.replace(`${root}${path.sep}`, "")} ${h.match}`);
    expect(hits.sort()).toEqual([
      `app/(predict)/page.tsx scripts/${mockName}`,
      "components/predict/x.tsx tests/fixtures",
    ]);
  });

  test("passes on a clean tree", () => {
    const root = tree({ "app/page.tsx": "export default function Page() {}", "lib/a.ts": "export {};" });
    expect(scanSources(root)).toEqual([]);
  });
});

describe("outputDirsFor", () => {
  test("scans a real build's folder, public and out", () => {
    expect(outputDirsFor(".next")).toEqual([".next", "public", "out"]);
    expect(outputDirsFor("build-prod")).toEqual(["build-prod", "public", "out"]);
  });

  test("leaves out the e2e build, which is made from the fixture and never ships (010 phase E)", () => {
    expect(outputDirsFor(".next-e2e")).toEqual(["public", "out"]);
  });
});

describe("CLI", () => {
  const cli = (cwd: string, distDir?: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env };
    if (distDir) env.NEXT_DIST_DIR = distDir;
    else delete env.NEXT_DIST_DIR;
    const r = spawnSync(process.execPath, [script], { cwd, env, encoding: "utf8" });
    return { status: r.status, output: `${r.stdout}${r.stderr}` };
  };

  test("exits 1 and prints each hit", () => {
    const root = tree({ ".next/server/app/results.html": runName, "app/page.tsx": "" });
    const { status, output } = cli(root, ".next");
    expect(status).toBe(1);
    expect(output).toContain(path.join(".next", "server", "app", "results.html"));
  });

  test("exits 1 on the mock's marker in the build output", () => {
    const root = tree({ ".next/server/app/index.html": mockMarker, "app/page.tsx": "" });
    const { status, output } = cli(root, ".next");
    expect(status).toBe(1);
    expect(output).toContain(mockMarker);
  });

  test("the e2e build: fixture values in its folder pass; public/ and the source check still apply", () => {
    const e2e = tree({ ".next-e2e/server/app/index.html": runName, "app/page.tsx": "" });
    expect(cli(e2e, ".next-e2e").status).toBe(0);

    const leaked = tree({ ".next-e2e/server/app/index.html": runName, "public/data.json": marker, "app/page.tsx": "" });
    expect(cli(leaked, ".next-e2e").status).toBe(1);

    const imported = tree({ "app/page.tsx": 'import d from "../tests/fixtures/site_data.fixture.json";' });
    const { status, output } = cli(imported, ".next-e2e");
    expect(status).toBe(1);
    expect(output).toContain(path.join("app", "page.tsx"));
  });

  test("exits 0 on a clean tree, reading NEXT_DIST_DIR (default .next)", () => {
    const root = tree({ ".next/server/app/index.html": "clean", "app/page.tsx": "", "lib/a.ts": "" });
    const { status, output } = cli(root);
    expect(output).toMatch(/check-no-fixture: clean/);
    expect(status).toBe(0);
  });
});
