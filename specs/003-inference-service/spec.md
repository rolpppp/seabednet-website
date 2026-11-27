# 003 — Inference service

**Status:** Planned 2026-11-27 ([plan](plan.md), [tasks](tasks.md), [quickstart](quickstart.md)) · **Host:** lab PC (RTX 4070 Ti, dedicated to the site once deployed) · **Phase:** 2 · **Depends on:** — · **Rules:** C-Art. IV, VII, VIII ·
**Contract:** [`contracts/api.md`](contracts/api.md)

## Summary

A FastAPI service and a PyTorch worker that run SeaBed-Net variants on an uploaded or sample image and return boxes,
masks, counts and downloadable files. It runs on the lab PC's GPU, must reproduce the thesis evaluation exactly
(parity check), and serves precomputed results for samples so they are instant. Deployment happens for the final
defence, when training has finished, so the GPU belongs to the site.

## User scenarios

### US1 — A visitor's upload is analysed by the full model (P1)

**Acceptance scenarios**
1. **Given** a JPEG or PNG ≤ 10 MB, **When** the client calls `POST /predict` with `variant=b0`, **Then** it receives a
   `job_id` immediately and `GET /jobs/{id}` reports `queued` → `running` (with `step` and `elapsed_ms`) → `done`.
2. **Given** a finished job, **When** the result is fetched, **Then** it contains detections (class, score, box) and
   masks (class, score, RLE, polygon, area) as **separate lists**, per-class counts for each, image size and timing.
   Download files (overlay PNG, COCO JSON, CSV) are later work (005); contract v2 returns no `files` links.
3. **Given** a file that is not JPEG/PNG, larger than 10 MB, or undecodable, **When** posted, **Then** the API returns
   a 4xx with a plain-language message and no job is created.

### US2 — Rolf can trust the API's predictions (P1)

**Acceptance scenarios**
1. **Given** 20 fixed JODD test images and the B0 checkpoint, **When** `scripts/parity_check.py` runs them through the
   API, **Then** every box, label, score and mask matches the reference output of `eval_test_verified.py` /
   `dump_predictions.py` for the same checkpoint within the tolerances in FR-011, and the script exits 0.
2. **Given** a checkpoint whose weights don't load completely, **When** the worker loads it, **Then** loading fails
   with the count of skipped tensors (never a silent partial load).

### US3 — Samples and the Lab are instant (P1)

**Acceptance scenarios**
1. **Given** precomputed outputs exist for a sample image and variant, **When** the client asks for that pair, **Then**
   the API returns the stored result without running the model.
2. **Given** `scripts/precompute.py` is run while the GPU is idle, **When** it finishes, **Then** every sample × trained
   variant × {TTA off, TTA on} has a stored result.

### US4 — Several visitors at once (P2)

**Acceptance scenarios**
1. **Given** jobs already queued, **When** another upload arrives, **Then** it waits its turn and its `estimate_ms`
   accounts for the jobs ahead of it.
2. **Given** more than the configured number of queued jobs, **When** another arrives, **Then** the API returns 429 with
   a retry hint.

## Edge cases

- Image of a different size or aspect ratio → resized to 640 × 480 for inference exactly as the evaluation pipeline does
  (a plain stretch with `cv2.resize(INTER_LINEAR)`, no letterbox or crop; confirmed in plan F1); results are reported in
  the 640 × 480 frame with the original size recorded.
- Zero detections or zero masks → valid result with empty lists and zero counts.
- Box and mask counts differ → valid; never reconciled (C-Art. IV.5).
- Flip TTA requested → two passes, merged exactly as `eval_tta_flip.py` does; flagged `tta: true` in the result. Until
  TTA has its own parity reference (after the demo), `tta=true` returns `400 tta_unavailable` (plan D6).
- Variant requested that is pending → 409 with `status: "pending"`.
- Request while models are still loading at start-up → `503 not_ready` with a plain message; nothing is queued.
- Worker crash mid-job → job becomes `failed` with a message; the next job reloads the model.
- Uploaded file retention → the upload and its result are deleted as soon as the response for the finished job
  (`done` or `failed`) is sent; later requests for that job return 404 (C-Art. VIII.1). To run another model, the
  browser sends the photo again.
- The visitor closes the tab before the result is fetched → the job and its photo are deleted 120 s after the job
  finishes, or after the last poll of a queued job (`JOB_TTL_S`, plan D8).

## Functional requirements

- **FR-001** Endpoints per `contracts/api.md` (v2): `GET /health`, `GET /variants`, `GET /samples`, `POST /predict`,
  `GET /jobs/{id}`, `POST /compare`. `GET /jobs/{id}/files/{name}` is later work (005).
- **FR-002** Variants come from `backend/variants.yaml` (id, name, group, menu_order, description, draws_boxes,
  draws_masks, what changed, component, checkpoint path relative to `SEABEDNET_REPO` or a checkpoints directory,
  status). The predict variants are `b0`, `rgb_only`, `cnn_only`, `vit_only`, `det_only` and `seg_only` (010). A variant
  that doesn't draw a layer returns an empty list for it. Adding a trained checkpoint is a one-entry change.
- **FR-003** Model loading follows C-Art. IV.2 exactly and asserts zero skipped tensors; config is never hand-written.
- **FR-004** Decoding uses the namespace's `decode_detections` / `decode_masks` unchanged (C-Art. IV.3).
- **FR-005** Inference on the GPU at the evaluation's precision: fp32, as `eval_test_verified.py` runs (plan F3, D1;
  needs C-Art. IV.4 amended from "bf16 autocast"). The DINOv2 hub offline fallback is included (C-Art. IV.4). A CPU
  path exists for development on machines without CUDA only; it is never used in deployment.
- **FR-006** An in-process job queue with a single worker; an LRU cache holds at most 2–3 loaded variants (configurable).
- **FR-007** Masks are returned as COCO RLE and as simplified polygons (for the SVG overlay); boxes as `[x, y, w, h]` in
  the 640 × 480 frame. Class ids and names come from the annotation file's `categories`.
- **FR-008** Later (005), not in contract v2: files per job, `overlay.png` (drawn like the thesis figures), `coco.json`
  (detections and segmentations as COCO results), `counts.csv` (class, boxes, masks). They will need their own
  retention rule under C-Art. VIII.1.
- **FR-009** Uploads are validated by content (magic bytes and decode), not only by extension. They are never written
  to disk: the bytes are decoded at once, and only the pixels (never EXIF or other metadata) are held in memory until the
  job's finished response is sent (plan D5).
- **FR-010** Device is set by configuration (`DEVICE=cuda|cpu`, default `cuda`). With `cuda`, the service refuses to
  start if CUDA is unavailable, rather than silently falling back to CPU.
- **FR-011** `scripts/parity_check.py`: 20 fixed test image IDs; compares per image the sorted detections (label exact,
  score |Δ| ≤ 1e-3, box IoU ≥ 0.99) and masks (label exact, score |Δ| ≤ 1e-3, mask IoU ≥ 0.98) against the reference
  dump; prints a table and exits non-zero on any mismatch. It runs on the deployment device and precision (CUDA, bf16),
  the same as the reference evaluation.
- **FR-012** `scripts/precompute.py` writes results for samples × trained variants × TTA to `data/precomputed/`
  (git-ignored) and is resumable. During development, while training may still be running, it refuses to start when
  the GPU is busy (C-Art. IV.8).
- **FR-013** The API listens on `127.0.0.1` only and is reached through the frontend's same-origin proxy
  (`/api/v1/*`, 010), so it allows no CORS origins. No authentication and no per-IP rate limiting: the site is never
  on a public address, and the queue cap (US4) is the only load limit.
- **FR-014** Structured logs record job ids, timings and errors, never image contents.
- **FR-015** Hosting: the API and the worker run on the lab PC (Ubuntu Server, RTX 4070 Ti), bound to `127.0.0.1`,
  started with one command for a recording session (the demo video); they are not boot services and have no public
  address. The built frontend runs on Rolf's laptop (MacBook) with `API_BASE_URL=http://127.0.0.1:8000`, and an SSH
  port forward carries the laptop's port 8000 to the lab PC's API. Running the frontend on the lab PC as well stays
  possible. Checkpoints are read from the lab PC's local disk. B0 stays loaded and is warmed with one inference at
  start-up, so the first request gets full GPU speed.
- **FR-016** `quickstart.md` (written with the plan) includes a recording checklist: confirm no training is running
  (`nvidia-smi`), start the API, run the parity check, open the SSH port forward from the laptop, start the laptop's
  frontend build, and load the site in the laptop's browser.

## Key entities

`Variant`, `Job` (id, status, step, elapsed_ms, estimate_ms, variant, tta, error), `PredictionResult`
(detections[], masks[], counts, image, timing, files), `Detection`, `Mask`, `Sample` — shapes in the contract.

## Success criteria

- **SC-001** Parity check passes on 20/20 images for B0 (and for each variant before it is exposed in the Lab).
- **SC-002** B0 single image ≤ 1 s end to end at p95 on the RTX 4070 Ti (evaluation ran at about 0.1 s per image);
  with flip TTA ≤ 2 s.
- **SC-003** Precomputed sample results return in ≤ 100 ms p95.
- **SC-004** An upload and its result are absent from disk and from the job store as soon as the response for the
  finished job has been sent (a test checks `data/uploads/` and `GET /jobs/{id}` → 404 right after).

## Out of scope

Video input, accounts, persistent galleries of user uploads, horizontal scaling, Redis.

## Open questions

- ~~How visitors reach the lab PC~~ — resolved 2026-11-27: they don't. The live site is only needed to record the demo
  video, so it stays private: services on `127.0.0.1`, reached from Rolf's laptop by an SSH port forward. No domain,
  no tunnel, no HTTPS setup, no CORS origins, no per-IP rate limits (FR-013, FR-015).
- ~~Should the site stay up after the defence~~ — resolved 2026-11-27: no; it runs only during recording sessions.
- ~~Upload retention period~~ — resolved 2026-11-25: deleted as soon as the response is sent (C-Art. VIII.1 v1.2.0,
  010 FR-016).
- ~~Where checkpoints live~~ — resolved 2026-11-27: read in place, `$SEABEDNET_REPO/<checkpoint_id>.pth`, mounted
  read-only (plan D3).
- ~~The 20 parity image IDs~~ — resolved 2026-11-27: the list in plan §6.10, frozen in `scripts/parity_images.json`
  (plan D4).
- Deferred to after the demo (plan D7): US3 (samples, precompute), `POST /compare`, flip TTA.
