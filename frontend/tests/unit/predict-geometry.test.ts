// 010 T047: where the photo sits in the 4:3 well, how the 640 × 480 frame maps onto it, and the shapes drawn on it
// (FR-006, R1, DS 8, DS 9.14).
import { describe, expect, test } from "vitest";
import {
  boxBounds,
  containRect,
  cornerPath,
  frameToPhoto,
  insetToFrame,
  labelPlacement,
  photoRectInWell,
  polygonArea,
  polygonBounds,
  polygonPath,
} from "@/lib/predict/geometry";

describe("containRect", () => {
  test("a 4:3 photo fills a 4:3 box", () => {
    expect(containRect(800, 600, 4000, 3000)).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });

  test("a 16:9 photo is letterboxed top and bottom, centred", () => {
    const r = containRect(800, 600, 1920, 1080);
    expect(r.width).toBe(800);
    expect(r.height).toBeCloseTo(450, 10);
    expect(r.x).toBe(0);
    expect(r.y).toBeCloseTo(75, 10);
  });

  test("a portrait photo is pillarboxed left and right, centred", () => {
    const r = containRect(800, 600, 3000, 4000);
    expect(r.height).toBe(600);
    expect(r.width).toBeCloseTo(450, 10);
    expect(r.x).toBeCloseTo(175, 10);
    expect(r.y).toBe(0);
  });

  test("a photo with no size yet fills the box", () => {
    expect(containRect(800, 600, 0, 0)).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });
});

describe("photoRectInWell", () => {
  test("percentages of the 4:3 well, for CSS", () => {
    expect(photoRectInWell(640, 480)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
    const wide = photoRectInWell(1920, 1080);
    expect(wide.width).toBe(100);
    expect(wide.height).toBeCloseTo(75, 10);
    expect(wide.top).toBeCloseTo(12.5, 10);
    const tall = photoRectInWell(480, 640);
    expect(tall.height).toBe(100);
    expect(tall.width).toBeCloseTo(56.25, 10);
    expect(tall.left).toBeCloseTo(21.875, 10);
  });
});

describe("frameToPhoto (R1: the API stretches the photo to 640 × 480)", () => {
  test("scales each axis by its own factor", () => {
    expect(frameToPhoto([320, 240], 1920, 1080)).toEqual([960, 540]);
    expect(frameToPhoto([640, 480], 1920, 1080)).toEqual([1920, 1080]);
    expect(frameToPhoto([64, 48], 480, 640)).toEqual([48, 64]);
  });
});

describe("shapes", () => {
  test("polygon → closed SVG path with one decimal", () => {
    expect(polygonPath([[1, 2], [3.14159, 4], [5, 6.06]])).toBe("M1 2L3.1 4L5 6.1Z");
    expect(polygonPath([])).toBe("");
  });

  test("shoelace area, either winding", () => {
    expect(polygonArea([[0, 0], [10, 0], [10, 5], [0, 5]])).toBe(50);
    expect(polygonArea([[0, 0], [0, 5], [10, 5], [10, 0]])).toBe(50);
    expect(polygonArea([[0, 0], [4, 0]])).toBe(0);
  });

  test("bounds of a polygon and of an [x, y, w, h] box", () => {
    expect(polygonBounds([[5, 9], [1, 3], [7, 4]])).toEqual([1, 3, 7, 9]);
    expect(boxBounds([10, 20, 30, 40])).toEqual([10, 20, 40, 60]);
  });

  test("corner brackets: arms of min(14, a quarter of the side), no full rectangle", () => {
    // 100 × 100: arms 14. 40 × 20: arms 10 horizontally, 5 vertically.
    expect(cornerPath([0, 0, 100, 100])).toBe("M0 14V0H14M86 0H100V14M100 86V100H86M14 100H0V86");
    expect(cornerPath([10, 10, 50, 30])).toBe("M10 15V10H20M40 10H50V15M50 25V30H40M20 30H10V25");
  });
});

describe("insetToFrame", () => {
  test("pulls points on or past the frame's edge 1 px inside, and leaves inner points alone", () => {
    expect(
      insetToFrame([
        [0, 0],
        [640, 480],
        [-3, 200],
        [320, 240],
      ]),
    ).toEqual([
      [1, 1],
      [639, 479],
      [1, 200],
      [320, 240],
    ]);
  });
});

describe("labelPlacement (DS 8)", () => {
  test("above the top-left corner, in percent of the photo", () => {
    expect(labelPlacement([64, 240, 128, 300])).toEqual({ left: 10, top: 50, below: false, alignRight: false });
  });

  test("flipped below the object near the top edge", () => {
    const p = labelPlacement([64, 20, 128, 96]);
    expect(p.below).toBe(true);
    expect(p.top).toBeCloseTo(20, 10);
  });

  test("right-aligned to the object's right edge near the right edge", () => {
    const p = labelPlacement([480, 240, 576, 300]);
    expect(p.alignRight).toBe(true);
    expect(p.left).toBeCloseTo(90, 10);
  });
});
