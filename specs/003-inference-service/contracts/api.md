# Inference API contract (v2)

**Version 2**, 2026-11-25, for 010 Predict.

Changes from v1:

- `GET /variants` lists the six predict variants with `draws_boxes`, `draws_masks`, `status` and `loaded`. Names,
  groups and descriptions live only in `site_data.json`.
- Results for `det_only` have `masks: []`; results for `seg_only` have `detections: []`.
- Geometry: the resize to 640 × 480 is stated (aspect ratio not kept), to be confirmed in 003's plan.
- Retention: the upload and its result are deleted as soon as the response for the finished job is sent
  (constitution Art. VIII.1 v1.2.0). No `files` links in v1; `/jobs/{id}/files/*` moves to later.
- Score floor 0.05; the client decides the display threshold (was "default 0.30").
- New error `503 not_ready`. `POST /compare` stays but 010 does not use it.

Base path `/api/v1`. JSON over HTTPS. Times in milliseconds. Coordinates in the 640 × 480 inference frame, origin top
left, `[x, y, w, h]`. Errors use `{ "error": { "code": string, "message": string } }` with a plain-language message
the UI can show as-is.

## Geometry

The API resizes every upload to 640 × 480 **without keeping the aspect ratio** (constitution Art. VIII.1) and returns
`original_width` and `original_height`. All coordinates are in the 640 × 480 frame; the client maps them back onto the
photo. **To be confirmed against the evaluation pipeline in 003's plan.** If evaluation letterboxes or crops instead,
this section and the client's mapping change together.

## `GET /health`

`200 { "status": "ok", "device": "cuda" | "cpu", "loaded_variants": ["b0"], "queue_depth": 0 }`

## `GET /variants`

The six predict variants, in no particular order (the menu order comes from `site_data.json`).

```json
[
  { "id": "b0",       "draws_boxes": true,  "draws_masks": true,  "status": "trained", "loaded": true },
  { "id": "rgb_only", "draws_boxes": true,  "draws_masks": true,  "status": "trained", "loaded": false },
  { "id": "cnn_only", "draws_boxes": true,  "draws_masks": true,  "status": "pending", "loaded": false },
  { "id": "vit_only", "draws_boxes": true,  "draws_masks": true,  "status": "pending", "loaded": false },
  { "id": "det_only", "draws_boxes": true,  "draws_masks": false, "status": "pending", "loaded": false },
  { "id": "seg_only", "draws_boxes": false, "draws_masks": true,  "status": "pending", "loaded": false }
]
```

- `status`: `trained` when a checkpoint is registered in `backend/variants.yaml`, otherwise `pending`.
- `loaded`: the checkpoint is in GPU memory now. A trained variant that isn't loaded can still be requested; the first
  request is slower.
- Names, groups, descriptions and metrics come from `site_data.json`, not from this endpoint (one source).

## `GET /samples`

Not used by 010 (samples come later, 005).

`200 [ { "id": "s01", "title": string, "has_ground_truth": true, "thumb_url": string, "image_url": string } ]`
Returns `[]` when `SAMPLES_ENABLED=false`.

## `POST /predict`

`multipart/form-data`: `image` (file) **or** `sample_id`; `variant` (default `b0`); `tta` (`true|false`, default
`false`; 010 always sends `false`).

- `202 { "job_id": "j_…", "status": "queued", "estimate_ms": 9000 }`
- `200 { "job_id": "j_…", "status": "done", "result": PredictionResult }` when served from precomputed results
- `400 invalid_image` · `413 too_large` (> 10 MB) · `409 variant_pending` · `429 busy` (with `Retry-After`) ·
  `503 not_ready` (models are still loading; a plain message, for example "The model is still starting. Try again in
  a minute.")

## `GET /jobs/{job_id}`

```json
{
  "job_id": "j_…",
  "status": "queued" | "running" | "done" | "failed",
  "step": "Loading model" | "Running detection and segmentation" | null,
  "elapsed_ms": 3200,
  "estimate_ms": 9000,
  "device": "cuda",
  "variant": "b0",
  "tta": false,
  "result": PredictionResult | null,
  "error": { "code": "...", "message": "..." } | null
}
```

Clients poll every 500 ms. Once a response with `status` `done` or `failed` has been sent, the job is finished: the
upload and the result are deleted, and later requests for that job return `404 not_found`.

## `PredictionResult`

```json
{
  "variant": "b0",
  "tta": false,
  "image": { "width": 640, "height": 480, "original_width": 1920, "original_height": 1080, "source": "upload" | "sample" },
  "detections": [
    { "id": "d1", "class_id": 3, "class_name": "starfish", "score": 0.94, "box": [110.2, 340.0, 96.5, 88.1] }
  ],
  "masks": [
    { "id": "m1", "class_id": 3, "class_name": "starfish", "score": 0.93,
      "rle": { "size": [480, 640], "counts": "…" },
      "polygon": [[x, y], …], "area": 2455 }
  ],
  "counts": { "starfish": { "boxes": 2, "masks": 2 }, "shrimp": { "boxes": 1, "masks": 0 } },
  "timing_ms": { "preprocess": 12, "model": 104, "postprocess": 30, "total": 146 },
  "ground_truth": null | { "annotations": [ { "class_id": 3, "box": [...], "polygon": [...] } ] }
}
```

Rules:

- `detections` and `masks` are independent lists from decoupled heads. There is no field linking a detection to a mask,
  and clients must not infer one.
- A variant that doesn't draw a layer returns an empty list for it: `det_only` has `masks: []`, `seg_only` has
  `detections: []`.
- Scores are returned down to the evaluation floor (0.05). The client decides what to show (010 uses 0.50) without a
  new request.
- `ground_truth` is present only for samples with annotations.
- No `files` links in v1. Downloads (overlay PNG, COCO JSON, counts CSV) are later work (005) and will need their own
  retention rule.

## `POST /compare`

Not used by 010, which sends two `POST /predict` requests with the same photo instead.

Body: `sample_id` or `image`, `variants: ["b0", "rgb_only", …]` (2–4, trained only), `tta`.
`202 { "jobs": { "b0": "j_…", "rgb_only": "j_…" } }` — one job per variant; poll each.

## Later: `GET /jobs/{job_id}/files/{name}`

Not in v1. Kept as a placeholder for 005: `overlay.png` (image/png), `coco.json` (application/json), `counts.csv`
(text/csv).
