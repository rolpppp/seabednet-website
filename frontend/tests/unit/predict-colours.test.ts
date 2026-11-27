// 010 T048: a class's overlay colour comes from its frequency rank in site_data.json (DS 8, C-Art. IV.9).
import { describe, expect, test } from "vitest";
import { classColour, classColourIndex, PALETTE_SIZE } from "@/lib/predict/colours";

const ranks = { "sea cucumber": 1, "brittle star": 2, "sea anemone": 3, crab: 4, rare: 21, rarer: 40 };

describe("class colours", () => {
  test("the most common class gets colour 1, and so on by rank", () => {
    expect(classColourIndex("sea cucumber", ranks)).toBe(1);
    expect(classColourIndex("crab", ranks)).toBe(4);
  });

  test("ranks past 20 wrap around the palette", () => {
    expect(PALETTE_SIZE).toBe(20);
    expect(classColourIndex("rare", ranks)).toBe(1);
    expect(classColourIndex("rarer", ranks)).toBe(20);
  });

  test("a class missing from site_data gets a stable colour from its name", () => {
    const a = classColourIndex("unknown thing", ranks);
    expect(a).toBeGreaterThanOrEqual(1);
    expect(a).toBeLessThanOrEqual(20);
    expect(classColourIndex("unknown thing", ranks)).toBe(a);
    expect(classColourIndex("unknown thing", {})).toBe(a);
  });

  test("the colour is the palette token, never a literal", () => {
    expect(classColour("brittle star", ranks)).toBe("var(--ds-class-2)");
  });
});
