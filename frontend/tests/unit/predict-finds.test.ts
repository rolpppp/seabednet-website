// 010 T046: finds, numbering, the kinds sentence, unsure finds, the boxes caption and row notes
// (FR-007, FR-008, FR-009, C-Art. IV.5, IV.9, R8).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { UNSURE_THRESHOLD } from "@/lib/predict/config";
import { copy, plural } from "@/lib/predict/copy";
import {
  boxesCaption,
  buildFinds,
  findName,
  kindsSentence,
  numberFinds,
  resultView,
  rowNote,
  splitUnsure,
  type Find,
} from "@/lib/predict/finds";
import type { Detection, Mask, PredictionResult } from "@/lib/predict/types";

const fixtures = path.resolve(import.meta.dirname, "../fixtures");
const siteData = JSON.parse(readFileSync(path.join(fixtures, "site_data.fixture.json"), "utf8")) as {
  classes: { name: string }[];
};
const canned = (name: string) =>
  JSON.parse(readFileSync(path.join(fixtures, "mock-results", `${name}.json`), "utf8")) as PredictionResult;

const both = { drawsBoxes: true, drawsMasks: true };
const boxOnly = { drawsBoxes: true, drawsMasks: false };
const maskOnly = { drawsBoxes: false, drawsMasks: true };

function mask(id: string, className: string, score: number, polygon: [number, number][] = [[0, 0], [64, 0], [64, 48], [0, 48]]): Mask {
  return { id, class_id: 1, class_name: className, score, rle: { size: [480, 640], counts: "" }, polygon, area: 0 };
}
function det(id: string, className: string, score: number, box: Detection["box"] = [10, 20, 30, 40]): Detection {
  return { id, class_id: 1, class_name: className, score, box };
}
function result(masks: Mask[], detections: Detection[]): PredictionResult {
  return {
    variant: "b0",
    tta: false,
    image: { width: 640, height: 480, original_width: 640, original_height: 480, source: "upload" },
    detections,
    masks,
    counts: {},
    timing_ms: { preprocess: 0, model: 0, postprocess: 0, total: 0 },
    ground_truth: null,
  };
}

describe("buildFinds (FR-009: a find is a mask)", () => {
  test("a model that draws masks lists its masks and never reads the detections (C-Art. IV.5)", () => {
    const r = result([mask("m1", "crab", 0.9)], []);
    Object.defineProperty(r, "detections", {
      get() {
        throw new Error("buildFinds read the detections");
      },
    });
    const finds = buildFinds(r, both);
    expect(finds.map((f) => [f.id, f.kind])).toEqual([["m1", "mask"]]);
    expect(buildFinds(r, maskOnly).map((f) => f.kind)).toEqual(["mask"]);
  });

  test("Detection-only lists its boxes, with no size", () => {
    const finds = buildFinds(result([], [det("d1", "crab", 0.7, [10, 20, 30, 40])]), boxOnly);
    expect(finds).toHaveLength(1);
    expect(finds[0]).toMatchObject({ id: "d1", kind: "box", className: "crab", score: 0.7, areaPct: null });
    expect(finds[0]!.bbox).toEqual([10, 20, 40, 60]);
  });

  test("a mask's size is its polygon's shoelace area as a share of the 640 × 480 frame", () => {
    // 64 × 48 rectangle = 1 % of 640 × 480; a right triangle with legs 64 and 48 = 0.5 %.
    const [rect, tri] = buildFinds(
      result([mask("a", "crab", 0.9), mask("b", "crab", 0.8, [[0, 0], [64, 0], [0, 48]])], []),
      both,
    );
    expect(rect!.areaPct).toBeCloseTo(1, 10);
    expect(tri!.areaPct).toBeCloseTo(0.5, 10);
    expect(rect!.bbox).toEqual([0, 0, 64, 48]);
  });
});

describe("splitUnsure (FR-008)", () => {
  test("the threshold is 50 % and inclusive", () => {
    expect(UNSURE_THRESHOLD).toBe(0.5);
    const finds = buildFinds(result([mask("a", "crab", 0.5), mask("b", "crab", 0.4999), mask("c", "crab", 0.9)], []), both);
    const { sure, unsure } = splitUnsure(finds);
    expect(sure.map((f) => f.id)).toEqual(["a", "c"]);
    expect(unsure.map((f) => f.id)).toEqual(["b"]);
  });
});

describe("numberFinds (FR-007)", () => {
  test("sorts by score, highest first, and numbers per class in that order", () => {
    const finds = buildFinds(
      result([mask("a", "sea cucumber", 0.6), mask("b", "crab", 0.95), mask("c", "sea cucumber", 0.9), mask("d", "crab", 0.3)], []),
      both,
    );
    expect(numberFinds(finds).map((f) => [f.id, f.label])).toEqual([
      ["b", "Crab 1"],
      ["c", "Sea cucumber 1"],
      ["a", "Sea cucumber 2"],
      ["d", "Crab 2"],
    ]);
  });
});

describe("kindsSentence (FR-007)", () => {
  const listOf = (...names: string[]) =>
    numberFinds(buildFinds(result(names.map((n, i) => mask(`m${i}`, n, 0.9 - i * 0.01)), []), both));

  test("classes in order of first appearance, with counts, plurals, commas and 'and'", () => {
    const list = listOf("sea cucumber", "brittle star", "sea cucumber", "sea anemone", "brittle star", "sea cucumber", "crab");
    expect(kindsSentence(list)).toBe("3 sea cucumbers, 2 brittle stars, 1 sea anemone and 1 crab.");
  });

  test("one and two kinds", () => {
    expect(kindsSentence(listOf("crab"))).toBe("1 crab.");
    expect(kindsSentence(listOf("crab", "crab", "sea anemone"))).toBe("2 crabs and 1 sea anemone.");
  });

  test("nothing sure", () => {
    expect(kindsSentence([])).toBe("Nothing it was sure about.");
  });

  test("the class name is lower-cased in the sentence", () => {
    expect(kindsSentence(listOf("Sea Cucumber"))).toBe("1 sea cucumber.");
  });
});

describe("plural (R8)", () => {
  test("every class name in the fixture has a plural", () => {
    for (const { name } of siteData.classes) {
      const p = plural(name);
      expect(p, name).not.toBe("");
      expect(p.startsWith(name.slice(0, -1)), name).toBe(true);
    }
    expect(siteData.classes.map((c) => plural(c.name))).toEqual(["sea cucumbers", "brittle stars", "sea anemones", "crabs"]);
  });

  test("common English endings and irregular words", () => {
    expect(plural("sea urchin")).toBe("sea urchins");
    expect(plural("hermit crab")).toBe("hermit crabs");
    expect(plural("glass sponge")).toBe("glass sponges");
    expect(plural("ophiuroid")).toBe("ophiuroids");
    expect(plural("octopus")).toBe("octopuses");
    expect(plural("fish")).toBe("fish");
    expect(plural("rattail fish")).toBe("rattail fish");
    expect(plural("shrimp")).toBe("shrimp");
    expect(plural("starfish")).toBe("starfish");
    expect(plural("anemone")).toBe("anemones");
    expect(plural("sea lily")).toBe("sea lilies");
    expect(plural("tunicate")).toBe("tunicates");
  });
});

describe("boxesCaption (FR-009)", () => {
  const dets = [det("d1", "crab", 0.9), det("d2", "crab", 0.5), det("d3", "crab", 0.2)];

  test("counts the boxes at or above the threshold", () => {
    expect(boxesCaption(result([], dets), both)).toBe(
      "Boxes are found separately from outlines, so their count can differ: 2 boxes on this photo.",
    );
    expect(boxesCaption(result([], [det("d1", "crab", 0.9)]), both)).toBe(
      "Boxes are found separately from outlines, so their count can differ: 1 box on this photo.",
    );
  });

  test("only when the model draws both", () => {
    expect(boxesCaption(result([], dets), boxOnly)).toBeNull();
    expect(boxesCaption(result([], dets), maskOnly)).toBeNull();
  });
});

describe("row notes and accessible names (DS 9.17)", () => {
  const [m] = numberFinds(buildFinds(result([mask("a", "sea cucumber", 0.94, [[0, 0], [128, 0], [128, 96], [0, 96]])], []), both));
  const [b] = numberFinds(buildFinds(result([], [det("d", "crab", 0.31)]), boxOnly));

  test("a mask's note is its size; a box says 'box only'; unsure ones say so first", () => {
    expect(rowNote(m!)).toBe("4.0% of photo");
    expect(rowNote(b!)).toBe("unsure · box only");
  });

  test("the accessible name reads the whole row", () => {
    expect(findName(m!)).toBe("Sea cucumber 1, 94 percent sure, covers 4.0 percent of the photo");
    expect(findName(b!)).toBe("Crab 1, 31 percent sure, box only, unsure");
  });
});

describe("resultView", () => {
  test("B0's canned result: 7 sure finds, 2 unsure, 8 boxes", () => {
    const view = resultView(canned("b0"), both, false);
    expect(view.count).toBe(7);
    expect(view.headline).toBe("7 animals found");
    expect(view.sentence).toBe("3 sea cucumbers, 2 brittle stars, 1 sea anemone and 1 crab.");
    expect(view.unsureCount).toBe(2);
    expect(view.finds.map((f: Find) => f.id)).toHaveLength(7);
    expect(view.boxes.map((d) => d.id)).toHaveLength(8);
    expect(view.caption).toMatch(/: 8 boxes on this photo\.$/);
  });

  test("showing unsure finds adds them, marked, without changing the count", () => {
    const view = resultView(canned("b0"), both, true);
    expect(view.count).toBe(7);
    expect(view.finds).toHaveLength(9);
    expect(view.finds.filter((f) => f.unsure)).toHaveLength(2);
    expect(view.boxes).toHaveLength(10);
  });

  test("a result with nothing sure", () => {
    const view = resultView(canned("unsure"), both, false);
    expect(view.headline).toBe("0 animals found");
    expect(view.sentence).toBe("Nothing it was sure about.");
    expect(view.unsureCount).toBeGreaterThan(0);
  });

  test("Detection-only: finds are boxes; the boxes layer is the same list", () => {
    const view = resultView(canned("det_only"), boxOnly, false);
    expect(view.finds.every((f) => f.kind === "box")).toBe(true);
    expect(view.caption).toBeNull();
  });

  test("headline singular", () => {
    expect(copy.headline(1)).toBe("1 animal found");
  });
});
