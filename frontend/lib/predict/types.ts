// Types for the predict page (010). Built on the server from site_data.json (plan §6.3); only these small objects
// cross into the client island, never the whole file.
import type { MetricPath } from "@/lib/site-data/metric-paths";
import type { Metric } from "@/lib/site-data/types.generated";

/** One exported metric with the provenance the page shows. `path` is its JSON path in site_data.json. */
export type MetricRef = {
  path: MetricPath;
  value: number;
  /** The metric's own unit, so <Num> formats it the way every other page does. */
  unit: Metric["unit"];
  runs: string[];
  split: Metric["split"];
  n: number;
};

/** A model on the predict menu: one of the variants with a `menu_order`. */
export type PredictModel = {
  id: string;
  name: string;
  /** Menu heading, e.g. "One branch only"; null for the final model. */
  group: string | null;
  menuOrder: number;
  description: string;
  drawsBoxes: boolean;
  drawsMasks: boolean;
  trained: boolean;
  boxAp: MetricRef | null;
  maskAp: MetricRef | null;
  miou: MetricRef | null;
};

/** Class name → frequency rank (1 = most instances), which picks the overlay colour (DS §8). */
export type ClassRanks = Record<string, number>;

export type PredictData = {
  /** Sorted by `menuOrder`. */
  models: PredictModel[];
  classRanks: ClassRanks;
};

// ---------------------------------------------------------------------------------------------------------------
// Inference API, contract v2 (specs/003-inference-service/contracts/api.md, version 2, 2026-11-25).
// Field names follow the wire format. Coordinates are in the 640 × 480 inference frame, origin top left.
// ---------------------------------------------------------------------------------------------------------------

/** `trained` when a checkpoint is registered in backend/variants.yaml, otherwise `pending`. */
export type VariantStatus = "trained" | "pending";

/** One entry of `GET /variants`. Names, groups and scores come from site_data.json, not from here. */
export type ApiVariant = {
  id: string;
  draws_boxes: boolean;
  draws_masks: boolean;
  status: VariantStatus;
  /** The checkpoint is in GPU memory now; a trained variant that isn't loaded can still be requested. */
  loaded: boolean;
};

/** `[x, y, w, h]` in the 640 × 480 frame. */
export type Box = [number, number, number, number];

/** A box from the detection head (TOOD). Never linked to a mask (C-Art. IV.5). */
export type Detection = {
  id: string;
  class_id: number;
  class_name: string;
  score: number;
  box: Box;
};

/** A mask from the segmentation head (SOLOv2). Never linked to a detection (C-Art. IV.5). */
export type Mask = {
  id: string;
  class_id: number;
  class_name: string;
  score: number;
  /** COCO run-length encoding, `size` is `[height, width]`. */
  rle: { size: [number, number]; counts: string };
  polygon: [number, number][];
  /** Pixels in the 640 × 480 frame. */
  area: number;
};

export type PredictionResult = {
  variant: string;
  tta: boolean;
  image: {
    width: number;
    height: number;
    original_width: number;
    original_height: number;
    source: "upload" | "sample";
  };
  /** Empty for a variant that doesn't draw boxes (`seg_only`). */
  detections: Detection[];
  /** Empty for a variant that doesn't draw masks (`det_only`). */
  masks: Mask[];
  counts: Record<string, { boxes: number; masks: number }>;
  timing_ms: { preprocess: number; model: number; postprocess: number; total: number };
  ground_truth: null | { annotations: { class_id: number; box: Box; polygon: [number, number][] }[] };
};

export type JobStatus = "queued" | "running" | "done" | "failed";

export type ApiErrorBody = { error: { code: string; message: string } };

/** `POST /predict` → 202. */
export type PredictAccepted = { job_id: string; status: "queued"; estimate_ms: number };

/** `POST /predict` → 200, when served from precomputed results. */
export type PredictDone = { job_id: string; status: "done"; result: PredictionResult };

/** `GET /jobs/{job_id}`. */
export type Job = {
  job_id: string;
  status: JobStatus;
  step: "Loading model" | "Running detection and segmentation" | null;
  elapsed_ms: number;
  estimate_ms: number;
  device: string;
  variant: string;
  tta: boolean;
  result: PredictionResult | null;
  error: ApiErrorBody["error"] | null;
};

/**
 * What went wrong with a request, for the problem message (FR-015). `message` is the API's plain-language text when
 * it sent one; otherwise null and the page uses its own copy for the kind.
 * - `busy` 429 · `invalid` 400 / 415 · `too_large` 413 · `not_ready` 503 · `unreachable` no answer (network error)
 * - `failed` anything else, including a job that ended `failed`.
 */
export type ApiErrorKind = "busy" | "invalid" | "too_large" | "not_ready" | "unreachable" | "failed";

/** Progress of a running job, for the status on the photo (FR-014). */
export type RunProgress = { elapsedMs: number; estimateMs: number | null };
