// `check:site-data` (006 T016) and B-09: a build pointed at a missing file stops before it writes anything.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";

const frontend = path.resolve(import.meta.dirname, "../..");
const fixture = "tests/fixtures/site_data.fixture.json";
const missing = "/nonexistent/site_data.json";

function run(command: string, args: string[], extraEnv: Record<string, string>) {
  // Vitest sets NODE_ENV to "test"; the build and the script run as they would from a shell.
  const dropped = new Set(["NODE_ENV", "SITE_DATA_ALLOW_FIXTURE"]);
  const inherited = Object.entries(process.env).filter(([name]) => !dropped.has(name));
  const env = { ...Object.fromEntries(inherited), ...extraEnv } as NodeJS.ProcessEnv;
  const result = spawnSync(command, args, { cwd: frontend, env, encoding: "utf8" });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const check = (env: Record<string, string>) => run(process.execPath, ["scripts/check-site-data.mjs"], env);

describe("scripts/check-site-data.mjs", () => {
  test("passes on the fixture when fixtures are allowed", () => {
    const { status, output } = check({ SITE_DATA_PATH: fixture, SITE_DATA_ALLOW_FIXTURE: "1" });
    expect(output).toMatch(/check-site-data: .*site_data\.fixture\.json is valid/);
    expect(status).toBe(0);
  });

  test("fails on the fixture without SITE_DATA_ALLOW_FIXTURE", () => {
    const { status, output } = check({ SITE_DATA_PATH: fixture });
    expect(status).not.toBe(0);
    expect(output).toMatch(/FIXTURE-DO-NOT-SHIP/);
  });

  test("fails on a missing file and names it", () => {
    const { status, output } = check({ SITE_DATA_PATH: missing });
    expect(status).not.toBe(0);
    expect(output).toContain(missing);
  });
});

describe("B-09: next build with a missing site_data.json", () => {
  const distDir = ".next-b09";
  afterAll(() => rmSync(path.join(frontend, distDir), { recursive: true, force: true }));

  test(
    "exits non-zero, names the file and creates no build folder",
    () => {
      const { status, output } = run(path.join(frontend, "node_modules/.bin/next"), ["build"], {
        SITE_DATA_PATH: missing,
        NEXT_DIST_DIR: distDir,
      });
      expect(status).not.toBe(0);
      expect(output).toContain(`site_data.json not found at ${missing}`);
      expect(existsSync(path.join(frontend, distDir))).toBe(false);
    },
    60_000,
  );
});
