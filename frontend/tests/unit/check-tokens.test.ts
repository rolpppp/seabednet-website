import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without type declarations
import { scan } from "../../scripts/check-tokens.mjs";

type Hit = { file: string; line: number; rule: string; match: string };
const hits = (text: string): Hit[] => scan(text, "x.tsx");

describe("check-tokens scan", () => {
  const bad: Array<[string, string]> = [
    ["hex colour", 'const c = "#abc";'],
    ["long hex colour", 'const c = "#1a2b3c";'],
    ["rgb(", "color: rgb(0 0 0)"],
    ["rgba(", "color: rgba(0,0,0,.5)"],
    ["hsl(", "color: hsl(10 20% 30%)"],
    ["oklch(", "color: oklch(0.5 0.1 200)"],
    ["[#", 'className="bg-[#fff]"'],
    ["rounded-[", 'className="rounded-[7px]"'],
    ["duration-[", 'className="duration-[300ms]"'],
    ["ease-[", 'className="ease-[ease-in]"'],
    ["cubic-bezier(", "transition: all 1s cubic-bezier(0,0,1,1)"],
    ["ms literal", "const t = 250ms;"],
    ["metric decimal", "const f1 = 0.30;"],
  ];
  for (const [name, text] of bad) {
    it(`flags ${name}`, () => {
      expect(hits(text).length, text).toBeGreaterThan(0);
    });
  }

  it("reports file and 1-based line", () => {
    const r = scan('ok\nconst c = "#abc";', "a/b.tsx");
    expect(r[0]).toMatchObject({ file: "a/b.tsx", line: 2 });
  });

  it("passes clean text", () => {
    const clean = [
      'className="bg-background text-foreground rounded-control duration-ui py-[3px] text-[0.7em]"',
      '<a href="#main-content">Skip</a>',
      "className=\"after:content-['→'/''] max-[560px]:hidden shadow-[0_0_0_1px_var(--ring)]\"",
      "const n = 0.5;",
    ].join("\n");
    expect(hits(clean)).toEqual([]);
  });
});
