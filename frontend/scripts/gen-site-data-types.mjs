// Generates lib/site-data/types.generated.ts from the 002 schema (006 plan §4, "Typing").
//   node scripts/gen-site-data-types.mjs           write the file
//   node scripts/gen-site-data-types.mjs --check   fail if the file differs from what the schema generates (L-03)
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compile } from "json-schema-to-typescript";

const frontend = path.resolve(import.meta.dirname, "..");
const schemaPath = path.resolve(frontend, "../specs/002-site-data/contracts/site-data.schema.json");
const outPath = path.join(frontend, "lib/site-data/types.generated.ts");

const BANNER = `/* Generated from specs/002-site-data/contracts/site-data.schema.json by scripts/gen-site-data-types.mjs.
 * Do not edit. Run \`pnpm --filter frontend gen:site-data-types\` after changing the schema. */`;

const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
const generated = await compile(schema, "SiteData", {
  additionalProperties: false,
  unreachableDefinitions: true,
  bannerComment: BANNER,
  cwd: path.dirname(schemaPath),
});

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(outPath, "utf8");
  } catch {
    // Missing counts as drift.
  }
  if (current !== generated) {
    console.error(
      `gen-site-data-types: ${path.relative(frontend, outPath)} is out of date with the schema. ` +
        "Run `pnpm --filter frontend gen:site-data-types`.",
    );
    process.exit(1);
  }
  console.log("gen-site-data-types: types match the schema");
} else {
  writeFileSync(outPath, generated);
  console.log(`gen-site-data-types: wrote ${path.relative(frontend, outPath)}`);
}
