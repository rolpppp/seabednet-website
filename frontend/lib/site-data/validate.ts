// Reads site_data.json and holds it to the 002 contract (006 plan §4 "Loading", §5 "Loader refusal").
//
// No `server-only` here: next.config.ts (build-phase check) and scripts/check-site-data.mjs run outside Next's bundler,
// where that import can't resolve. App code imports load.ts, which adds `server-only`, freezing and memoising.
// Relative imports carry the .ts extension so Node's type stripping can run this file from scripts/*.mjs.
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { SCHEMA_PATH, resolveDataPath } from "./paths.ts";
import type { SeaBedLensSiteData } from "./types.generated.ts";

/** The whole file, typed from the schema. */
export type SiteData = SeaBedLensSiteData;

let validator: ReturnType<Ajv2020["compile"]> | undefined;

function compileSchema() {
  if (!validator) {
    // strict: unknown keywords and ambiguous schemas are errors (006 R7: never loosened without Rolf).
    const ajv = new Ajv2020({ strict: true, allErrors: true });
    addFormats(ajv, ["date-time"]);
    validator = ajv.compile(JSON.parse(readFileSync(SCHEMA_PATH, "utf8")) as object);
  }
  return validator;
}

/** Schema errors as `<instancePath>: <message>`, an empty list when `data` matches the 002 schema. */
export function validateSiteData(data: unknown): string[] {
  const validate = compileSchema();
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => `${e.instancePath || "/"}: ${e.message ?? "invalid"}`);
}

/**
 * True when the file says it is test fixture data (its generator_version starts "FIXTURE"). The full marker is never
 * spelled out in app code, because check-no-fixture greps the build output for it.
 */
export function isFixture(data: SiteData): boolean {
  return data.generator_version.startsWith("FIXTURE");
}

/**
 * Reads, parses and validates the site data, refusing fixture data unless allowed. Throws with the file path or the
 * JSON pointer of every problem.
 *
 * 006 T012 adds `assertResultsData(data)` here (after the fixture check), so the build-phase check in next.config.ts
 * and `check:site-data` run the page checks too.
 */
export function readSiteData(
  file: string = resolveDataPath(),
  allowFixture: boolean = process.env.SITE_DATA_ALLOW_FIXTURE === "1",
): SiteData {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    throw new Error(`site_data.json not found at ${file}. Run scripts/export_site_data.py (feature 002).`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`site_data.json at ${file} is not valid JSON: ${(error as Error).message}`);
  }

  const errors = validateSiteData(parsed);
  if (errors.length) {
    throw new Error(`site_data.json at ${file} does not match the 002 schema:\n${errors.join("\n")}`);
  }
  const data = parsed as SiteData;

  if (isFixture(data) && !allowFixture) {
    throw new Error(
      `site_data.json at ${file} is fixture data (generator_version "${data.generator_version}"). ` +
        "Fixtures are for tests only; only build:e2e sets SITE_DATA_ALLOW_FIXTURE=1.",
    );
  }
  return data;
}
