import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const file = resolve(__dirname, "../../../.github/workflows/ci.yml");
const text = existsSync(file) ? readFileSync(file, "utf8") : "";

describe(".github/workflows/ci.yml", () => {
  it("exists", () => {
    expect(existsSync(file)).toBe(true);
  });

  it("runs on push and pull_request", () => {
    expect(text).toMatch(/^on:\s*$/m);
    expect(text).toMatch(/^ {2}push:/m);
    expect(text).toMatch(/^ {2}pull_request:/m);
  });

  it("grants contents: read and nothing more", () => {
    const m = text.match(/^permissions:\s*\n((?: {2}\S.*\n)+)/m);
    expect(m, "a top-level permissions: block").not.toBeNull();
    const lines = (m?.[1] ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    expect(lines).toEqual(["contents: read"]);
    expect(text).not.toMatch(/contents:\s*write/);
  });

  it("checks out without persisting credentials", () => {
    expect(text).toMatch(/actions\/checkout@/);
    expect(text).toMatch(/persist-credentials:\s*false/);
  });

  it("never writes to the repository or GitHub", () => {
    expect(text).not.toMatch(/git\s+(push|tag|commit)/);
    expect(text).not.toMatch(/(^|[\s"'`;&|(])gh\s/m);
    expect(text).not.toMatch(/gh-release|action-gh-release|create-release/);
    expect(text).not.toMatch(/comment|pull-requests:\s*write|issues:\s*write/i);
  });

  it("runs the single check command", () => {
    expect(text).toMatch(/run:\s*pnpm check\s*$/m);
    expect(text).toMatch(/pnpm install --frozen-lockfile/);
  });

  it("cancels superseded runs and has a timeout", () => {
    expect(text).toMatch(/concurrency:/);
    expect(text).toMatch(/cancel-in-progress:\s*true/);
    expect(text).toMatch(/timeout-minutes:\s*20/);
  });
});
