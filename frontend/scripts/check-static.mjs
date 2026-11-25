// Asserts the production build prerendered the pages that must work without a backend (FR-012).
// Reads NEXT_DIST_DIR (default .next), the same variable next.config.ts reads.
import { existsSync } from "node:fs";
import path from "node:path";

const distDir = process.env.NEXT_DIST_DIR ?? ".next";
const required = ["results.html", "about.html", "explore.html"];
const missing = required.filter((f) => !existsSync(path.resolve(distDir, "server/app", f)));

if (missing.length) {
  console.error(`check-static: missing in ${distDir}/server/app: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`check-static: ${required.join(", ")} found in ${distDir}/server/app`);
