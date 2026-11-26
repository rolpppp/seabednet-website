// @vitest-environment node
import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// The real config (frontend/eslint.config.mjs), linting in-memory code as if it lived at `file`.
const eslint = new ESLint({ cwd: path.resolve(import.meta.dirname, "../..") });

async function restricted(code: string, file: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: file });
  return (result?.messages ?? []).filter((m) => m.ruleId === "no-restricted-syntax").map((m) => m.message);
}

const BACKDROP = [
  'export const A = () => <div className="backdrop-blur-sm" />;',
  'export const A = () => <div className={`p-2 backdrop-blur`} />;',
  'export const A = () => <div style={{ backdropFilter: "blur(4px)" }} />;',
  'export const s = { "backdrop-filter": "blur(4px)" };',
];

const CUE = [
  'export const A = () => <path className="stroke-cue" />;',
  'export const A = () => <span className="text-cue" />;',
  'export const A = () => <span className={`bg-cue/50`} />;',
  'export const A = () => <path stroke="var(--ds-cue)" />;',
];

describe("ESLint guard rails (DS 15, plan 6.2)", () => {
  for (const file of ["app/x/page.tsx", "components/media/x.tsx"]) {
    it.each(BACKDROP)(`bans backdrop blur in ${file}: %s`, async (code) => {
      const messages = await restricted(code, file);
      expect(messages.some((m) => /backdrop/i.test(m))).toBe(true);
    });
  }

  it.each(CUE)("bans the cue colour in components/predict/overlay-*: %s", async (code) => {
    const messages = await restricted(code, "components/predict/overlay-layer.tsx");
    expect(messages.some((m) => /cue/i.test(m))).toBe(true);
  });

  it("allows the cue colour outside the overlays", async () => {
    expect(await restricted('export const A = () => <span className="text-cue" />;', "components/predict/step-list.tsx")).toEqual([]);
  });

  it("keeps the existing rules inside the overlay files", async () => {
    const messages = await restricted(
      // Split so this test file itself doesn't trip the outline rule.
      'export const A = () => <div style={{ color: "red" }} className="outline-' + 'none" />;',
      "components/predict/overlay-labels.tsx",
    );
    expect(messages.some((m) => /Inline-style colours/.test(m))).toBe(true);
    expect(messages.some((m) => /focus outline/.test(m))).toBe(true);
  });

  it("passes clean code", async () => {
    expect(await restricted('export const A = () => <div className="bg-chrome text-chrome-foreground" />;', "components/predict/overlay-labels.tsx")).toEqual([]);
  });
});
