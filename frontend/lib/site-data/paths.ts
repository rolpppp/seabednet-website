// The one place that says where the site data and its schema live (006 plan §4).
// Paths resolve from the frontend folder, the working directory of `next build`, `next dev`, Vitest and the scripts,
// the same way next.config.ts finds the repo root. Relative imports in lib/site-data carry the .ts extension so
// scripts/*.mjs can import this loader with Node's own type stripping.
import path from "node:path";

const REPO_ROOT = path.resolve(process.cwd(), "..");

/** The 002 contract. Read in place, never copied. */
export const SCHEMA_PATH = path.join(REPO_ROOT, "specs/002-site-data/contracts/site-data.schema.json");

/** Written by scripts/export_site_data.py (feature 002). */
export const DEFAULT_DATA_PATH = path.join(REPO_ROOT, "data/site_data.json");

/** `SITE_DATA_PATH` (tests and the e2e build only, relative to the frontend folder) or the default. */
export function resolveDataPath(): string {
  const override = process.env.SITE_DATA_PATH?.trim();
  return override ? path.resolve(override) : DEFAULT_DATA_PATH;
}
