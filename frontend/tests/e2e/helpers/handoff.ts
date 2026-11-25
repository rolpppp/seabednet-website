import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// frontend/tests/e2e/helpers -> repository root
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const HANDOFF = path.join(REPO_ROOT, "WEBSITE_HANDOFF_SEABED_LENS.md");

/** The body of the first ```bibtex fence in the Handoff (section 1), without the fence lines or a trailing newline. */
export function handoffBibtex(): string {
  const text = readFileSync(HANDOFF, "utf8");
  const match = text.match(/^```bibtex\r?\n([\s\S]*?)\r?\n```/m);
  if (!match?.[1]) throw new Error(`No \`\`\`bibtex fence found in ${HANDOFF}`);
  return match[1];
}

/** The one-line `title = {...}` field of the Handoff BibTeX block. */
export function handoffBibtexTitle(): string {
  const match = handoffBibtex().match(/^\s*title\s*=\s*\{(.*)\},?\s*$/m);
  if (!match?.[1]) throw new Error("No title field in the Handoff BibTeX block");
  return match[1];
}
