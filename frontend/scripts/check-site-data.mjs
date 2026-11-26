// Validates site_data.json with the same reader the build uses (006 T016, FR-008).
//   pnpm --filter frontend check:site-data
// Reads SITE_DATA_PATH (relative to frontend/) or data/site_data.json; fixture data needs SITE_DATA_ALLOW_FIXTURE=1.
// Exits non-zero with every problem listed.
import { readSiteData } from "../lib/site-data/validate.ts";
import { resolveDataPath } from "../lib/site-data/paths.ts";

const file = resolveDataPath();
try {
  readSiteData(file);
  console.log(`check-site-data: ${file} is valid`);
} catch (error) {
  console.error(`check-site-data: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
