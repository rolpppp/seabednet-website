// B-01, B-02, B-03, B-08 (006 plan §11): loadSiteData() refuses bad input with a message that names the file or the
// JSON pointer. Each case writes a temp copy of the fixture and points SITE_DATA_PATH at it.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { loadSiteData } from "@/lib/site-data/load";

const fixturePath = path.resolve(import.meta.dirname, "../fixtures/site_data.fixture.json");
const fixtureText = readFileSync(fixturePath, "utf8");
const dir = mkdtempSync(path.join(tmpdir(), "site-data-"));
let count = 0;

/** Writes `text` to a fresh temp file and returns its path. */
function tempFile(text: string): string {
  const file = path.join(dir, `site_data_${++count}.json`);
  writeFileSync(file, text);
  return file;
}

function useData(file: string, allowFixture = true) {
  vi.stubEnv("SITE_DATA_PATH", file);
  vi.stubEnv("SITE_DATA_ALLOW_FIXTURE", allowFixture ? "1" : "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("loadSiteData", () => {
  test("loads the fixture when fixtures are allowed, and returns a frozen object", () => {
    useData(tempFile(fixtureText));
    const data = loadSiteData();
    expect(data.generator_version).toBe("FIXTURE-DO-NOT-SHIP");
    expect(Object.isFrozen(data)).toBe(true);
    expect(Object.isFrozen(data.headline.box.AP)).toBe(true);
  });

  test("B-01: a missing file names the path and the exporter", () => {
    const missing = path.join(dir, "does-not-exist.json");
    useData(missing);
    expect(() => loadSiteData()).toThrow(missing);
    expect(() => loadSiteData()).toThrow(/scripts\/export_site_data\.py/);
  });

  test("B-02: invalid JSON names the path", () => {
    const file = tempFile(fixtureText.slice(0, 200));
    useData(file);
    expect(() => loadSiteData()).toThrow(file);
    expect(() => loadSiteData()).toThrow(/not valid JSON/);
  });

  test("B-03: a schema violation names the JSON pointer", () => {
    const data = JSON.parse(fixtureText) as Record<string, unknown>;
    data.schema_version = "0.9.0";
    useData(tempFile(JSON.stringify(data)));
    expect(() => loadSiteData()).toThrow(/\/schema_version: /);
  });

  test("B-03: every schema error is listed, not only the first", () => {
    const data = JSON.parse(fixtureText) as { schema_version: string; headline: { box: Record<string, unknown> } };
    data.schema_version = "0.9.0";
    delete data.headline.box.AP_S;
    useData(tempFile(JSON.stringify(data)));
    expect(() => loadSiteData()).toThrow(/\/schema_version: [\s\S]*\/headline\/box: /);
  });

  test("B-08: fixture data is refused unless SITE_DATA_ALLOW_FIXTURE=1", () => {
    const file = tempFile(fixtureText);
    useData(file, false);
    expect(() => loadSiteData()).toThrow(/FIXTURE-DO-NOT-SHIP/);
    expect(() => loadSiteData()).toThrow(/SITE_DATA_ALLOW_FIXTURE/);
  });
});
