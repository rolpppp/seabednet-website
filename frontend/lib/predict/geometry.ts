// Geometry for the photo and its overlays (FR-006, DS 8, DS 9.14).
//
// R1: contract v2 says the API resizes the upload to 640 × 480 without keeping its aspect ratio. So a point (x, y)
// in the frame is (x × W / 640, y × H / 480) on a W × H photo: the overlay SVG (viewBox 640 × 480,
// preserveAspectRatio "none") placed exactly over the photo's displayed rectangle undoes the stretch. If 003 finds
// that evaluation letterboxes or crops instead, `frameToPhoto` and `photoRectInWell` are what change.
import { FRAME } from "./config";

/** [x1, y1, x2, y2] in the 640 × 480 frame. */
export type Bounds = [number, number, number, number];
export type Rect = { x: number; y: number; width: number; height: number };

/** The largest rectangle with the photo's aspect ratio that fits in the box, centred (object-fit: contain). */
export function containRect(boxW: number, boxH: number, photoW: number, photoH: number): Rect {
  if (!(photoW > 0 && photoH > 0)) return { x: 0, y: 0, width: boxW, height: boxH };
  const scale = Math.min(boxW / photoW, boxH / photoH);
  const width = photoW * scale;
  const height = photoH * scale;
  return { x: (boxW - width) / 2, y: (boxH - height) / 2, width, height };
}

/** Where the photo sits in the 4:3 well, in percent of the well, for CSS. */
export function photoRectInWell(photoW: number, photoH: number) {
  const well = FRAME.width / FRAME.height;
  const photo = photoW > 0 && photoH > 0 ? photoW / photoH : well;
  // Wider than the well: full width, letterboxed; otherwise full height, pillarboxed.
  const width = photo >= well ? 100 : (photo / well) * 100;
  const height = photo >= well ? (well / photo) * 100 : 100;
  return { left: (100 - width) / 2, top: (100 - height) / 2, width, height };
}

/** A frame point on the original photo. */
export function frameToPhoto([x, y]: [number, number], photoW: number, photoH: number): [number, number] {
  return [(x * photoW) / FRAME.width, (y * photoH) / FRAME.height];
}

const r1 = (v: number) => String(Math.round(v * 10) / 10);

/**
 * Points pulled at least `margin` frame px inside the frame, for drawing only. A mask that touches the photo's edge has
 * its outline on the edge itself, where the photo's box would clip half the stroke and the outline would look open.
 */
export function insetToFrame(points: [number, number][], margin = 1): [number, number][] {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, margin), max - margin);
  return points.map(([x, y]) => [clamp(x, FRAME.width), clamp(y, FRAME.height)]);
}

/** A closed SVG path through the points, one decimal. */
export function polygonPath(points: [number, number][]): string {
  if (points.length === 0) return "";
  return `${points.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("")}Z`;
}

/** Shoelace area, positive whatever the winding. */
export function polygonArea(points: [number, number][]): number {
  let twice = 0;
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]!;
    twice += x * ny - nx * y;
  });
  return Math.abs(twice) / 2;
}

export function polygonBounds(points: [number, number][]): Bounds {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A contract `[x, y, w, h]` box as bounds. */
export function boxBounds([x, y, w, h]: [number, number, number, number]): Bounds {
  return [x, y, x + w, y + h];
}

/** DS 8: a box is four corner brackets, each arm min(14, a quarter of its side), never a full rectangle. */
export function cornerPath([x1, y1, x2, y2]: Bounds): string {
  const h = Math.min(14, (x2 - x1) / 4);
  const v = Math.min(14, (y2 - y1) / 4);
  const p = (cmd: string, ...n: number[]) => cmd + n.map(r1).join(" ");
  return [
    p("M", x1, y1 + v), p("V", y1), p("H", x1 + h),
    p("M", x2 - h, y1), p("H", x2), p("V", y1 + v),
    p("M", x2, y2 - v), p("V", y2), p("H", x2 - h),
    p("M", x1 + h, y2), p("H", x1), p("V", y2 - v),
  ].join("");
}

/** Near the top edge (frame px) a label goes below the object; past this x it aligns to the object's right edge. */
export const LABEL_FLIP_Y = 28;
export const LABEL_RIGHT_X = 0.62 * FRAME.width;

/**
 * DS 8: a label sits above the object's top-left corner. Near the top edge it goes below the object; near the right
 * edge it aligns to the object's right edge. `left` and `top` are percent of the photo; the component shifts the
 * label up (unless `below`) and left (when `alignRight`) by its own size.
 */
export function labelPlacement([x1, y1, x2, y2]: Bounds) {
  const below = y1 < LABEL_FLIP_Y;
  const alignRight = x1 > LABEL_RIGHT_X;
  return {
    left: ((alignRight ? x2 : x1) / FRAME.width) * 100,
    top: ((below ? y2 : y1) / FRAME.height) * 100,
    below,
    alignRight,
  };
}
