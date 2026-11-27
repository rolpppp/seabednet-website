// DS 8 (amended 2026-11-27): every find has its own colour, by its place in the list; separate boxes are neutral.
import { describe, expect, test } from "vitest";
import { BOX_COLOUR, findColour, generatedHue, PALETTE_SIZE } from "@/lib/predict/colours";
import { numberFinds, type Find } from "@/lib/predict/finds";

const find = (id: string, className: string, score: number): Find => ({
  id,
  kind: "mask",
  className,
  score,
  polygon: [],
  bbox: [0, 0, 1, 1],
  areaPct: 1,
  unsure: score < 0.5,
  label: "",
  colour: "",
});

describe("find colours", () => {
  test("finds 1–20 take the palette tokens in order, never literals", () => {
    expect(PALETTE_SIZE).toBe(20);
    expect(findColour(0)).toBe("var(--ds-class-1)");
    expect(findColour(19)).toBe("var(--ds-class-20)");
  });

  test("from find 21 on, colours are generated and never repeat", () => {
    const generated = Array.from({ length: 300 }, (_, i) => findColour(PALETTE_SIZE + i));
    expect(generated[0]).toMatch(/^oklch\(0\.82 0\.14 [\d.]+\)$/);
    expect(new Set(generated).size).toBe(generated.length);
  });

  test("generated hues stay out of the water's blue-green (165°–235°)", () => {
    for (let n = 0; n < 500; n++) {
      const h = generatedHue(n);
      expect(h >= 165 && h < 235, `hue ${h} for n=${n}`).toBe(false);
    }
  });

  test("two finds of the same class get different colours; colours follow the score order", () => {
    const numbered = numberFinds([find("a", "crab", 0.6), find("b", "crab", 0.9), find("c", "fish", 0.3)]);
    expect(numbered.map((f) => [f.id, f.label, f.colour])).toEqual([
      ["b", "Crab 1", "var(--ds-class-1)"],
      ["a", "Crab 2", "var(--ds-class-2)"],
      ["c", "Fish 1", "var(--ds-class-3)"],
    ]);
  });

  test("the separate box layer is one neutral token", () => {
    expect(BOX_COLOUR).toBe("var(--ds-box)");
  });
});
