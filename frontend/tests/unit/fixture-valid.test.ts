// U-10 and the fixture markers (006 plan §5, "Honesty of the fixture").
// The assertResultsData half of U-10 arrives with 006 T012 (guards.ts); until then the fixture is held to the schema.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { validateSiteData } from "@/lib/site-data/validate";

const fixturePath = path.resolve(import.meta.dirname, "../fixtures/site_data.fixture.json");
const fixture: unknown = JSON.parse(readFileSync(fixturePath, "utf8"));

/** Every value under a key named `key`, anywhere in the tree, with its JSON path. */
function collect(node: unknown, key: string, at = ""): { path: string; value: unknown }[] {
  if (Array.isArray(node)) return node.flatMap((item, i) => collect(item, key, `${at}/${i}`));
  if (node === null || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([k, v]) => [
    ...(k === key ? [{ path: `${at}/${k}`, value: v }] : []),
    ...collect(v, key, `${at}/${k}`),
  ]);
}

describe("site_data.fixture.json", () => {
  test("U-10: validates against the 002 schema (Ajv 2020, strict)", () => {
    expect(validateSiteData(fixture)).toEqual([]);
  });

  test("says it is a fixture", () => {
    expect((fixture as { generator_version?: unknown }).generator_version).toBe("FIXTURE-DO-NOT-SHIP");
  });

  test("every run name starts FIXTURE_", () => {
    const runs = collect(fixture, "runs");
    expect(runs.length).toBeGreaterThan(0);
    for (const { path: at, value } of runs) {
      expect(Array.isArray(value), at).toBe(true);
      for (const run of value as unknown[]) expect(String(run), at).toMatch(/^FIXTURE_/);
    }
  });

  test("every source.file starts fixture/", () => {
    const sources = collect(fixture, "source");
    expect(sources.length).toBeGreaterThan(0);
    for (const { path: at, value } of sources) {
      expect((value as { file?: unknown }).file, at).toMatch(/^fixture\//);
    }
  });
});
