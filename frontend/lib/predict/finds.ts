// What the result list, the count and the photo show (FR-007, FR-008, FR-009). Pure functions.
//
// A find is a mask (SOLOv2). Boxes (TOOD) are their own layer with their own scores and are never linked to a find
// (C-Art. IV.5): nothing here pairs a detection with a mask. Only Detection-only lists its boxes as finds.
import { findColour } from "./colours";
import { FRAME, UNSURE_THRESHOLD } from "./config";
import { copy, joinAnd, plural, sentenceCase } from "./copy";
import { boxBounds, polygonArea, polygonBounds, type Bounds } from "./geometry";
import type { Detection, PredictionResult } from "./types";

type Draws = { drawsBoxes: boolean; drawsMasks: boolean };

export type Find = {
  id: string;
  kind: "mask" | "box";
  className: string;
  score: number;
  /** Mask outline in the 640 × 480 frame; null for a box. */
  polygon: [number, number][] | null;
  /** [x1, y1, x2, y2] in the frame: the box, or the mask's tight bounds (labels, Compare's box IoU). */
  bbox: Bounds;
  /** Share of the photo the outline covers, in percent; null for a box. */
  areaPct: number | null;
  unsure: boolean;
  /** "Sea cucumber 2" once numbered; "" before. */
  label: string;
  /** Its own colour (DS 8), by its place in the score order; "" before numbering. */
  colour: string;
};

const FRAME_AREA = FRAME.width * FRAME.height;

/** The result's finds: its masks when the model draws masks (the detections are not read), otherwise its boxes. */
export function buildFinds(result: PredictionResult, model: Draws): Find[] {
  const base = (id: string, className: string, score: number) => ({
    id,
    className,
    score,
    unsure: score < UNSURE_THRESHOLD,
    label: "",
    colour: "",
  });
  if (model.drawsMasks) {
    return result.masks.map((m) => ({
      ...base(m.id, m.class_name, m.score),
      kind: "mask" as const,
      polygon: m.polygon,
      bbox: polygonBounds(m.polygon),
      areaPct: (polygonArea(m.polygon) / FRAME_AREA) * 100,
    }));
  }
  return result.detections.map((d) => ({
    ...base(d.id, d.class_name, d.score),
    kind: "box" as const,
    polygon: null,
    bbox: boxBounds(d.box),
    areaPct: null,
  }));
}

/** Sure (score ≥ 50 %, inclusive) and unsure finds. */
export function splitUnsure<T extends { score: number }>(finds: T[], threshold = UNSURE_THRESHOLD) {
  return { sure: finds.filter((f) => f.score >= threshold), unsure: finds.filter((f) => f.score < threshold) };
}

/**
 * Sorted by score, highest first, and numbered per class in that order ("Sea cucumber 1", "Sea cucumber 2"). Each
 * find also gets its own colour by its place in that order (DS 8), so sure finds keep theirs when unsure ones show.
 */
export function numberFinds(finds: Find[]): Find[] {
  const seen = new Map<string, number>();
  return [...finds]
    .sort((a, b) => b.score - a.score)
    .map((f, i) => {
      const n = (seen.get(f.className) ?? 0) + 1;
      seen.set(f.className, n);
      return { ...f, label: `${sentenceCase(f.className)} ${n}`, colour: findColour(i) };
    });
}

/** "3 sea cucumbers, 2 brittle stars, 1 sea anemone and 1 crab." in order of first appearance; or "Nothing …". */
export function kindsSentence(finds: Find[]): string {
  if (finds.length === 0) return copy.nothingSure;
  const counts = new Map<string, number>();
  for (const f of finds) {
    const name = f.className.toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return `${joinAnd([...counts].map(([name, n]) => `${n} ${n === 1 ? name : plural(name)}`))}.`;
}

/** The caption on separate boxes, only for a model that draws both (FR-009). */
export function boxesCaption(result: PredictionResult, model: Draws): string | null {
  if (!model.drawsBoxes || !model.drawsMasks) return null;
  return copy.boxesCaption(splitUnsure(result.detections).sure.length);
}

/** "12.4% of photo" or "box only", prefixed "unsure · " (DS 9.17). */
export function rowNote(f: Find): string {
  const note = f.areaPct == null ? copy.boxOnly : copy.areaNote(f.areaPct);
  return f.unsure ? `${copy.unsure} · ${note}` : note;
}

/** The row's accessible name: "Sea cucumber 1, 94 percent sure, covers 4.1 percent of the photo". */
export function findName(f: Find): string {
  const size = f.areaPct == null ? copy.boxOnly : `covers ${f.areaPct.toFixed(1)} percent of the photo`;
  return `${f.label}, ${Math.round(f.score * 100)} percent sure, ${size}${f.unsure ? `, ${copy.unsure}` : ""}`;
}

export type ResultView = {
  /** Numbered, highest score first: the sure finds, then the unsure ones when shown. */
  finds: Find[];
  /** Boxes to draw: sure ones, plus unsure ones when shown. Their own layer, never linked to `finds`. */
  boxes: Detection[];
  count: number;
  headline: string;
  sentence: string;
  caption: string | null;
  unsureCount: number;
};

/** Everything the results column and the photo show for one result. */
export function resultView(result: PredictionResult, model: Draws, showUnsure: boolean): ResultView {
  const all = numberFinds(buildFinds(result, model));
  const { sure, unsure } = splitUnsure(all);
  const sentence = kindsSentence(sure);
  const detections = model.drawsBoxes ? result.detections : [];
  return {
    finds: showUnsure ? all : sure,
    boxes: showUnsure ? detections : splitUnsure(detections).sure,
    count: sure.length,
    headline: copy.headline(sure.length),
    sentence,
    caption: boxesCaption(result, model),
    unsureCount: unsure.length,
  };
}
