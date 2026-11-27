# 003 — Inference service: implementation plan

**Status:** Approved 2026-11-27 (batch review with 002; every recommendation in section 3 accepted) · **Spec:** [spec.md](spec.md) ·
**Contract:** [contracts/api.md](contracts/api.md) (v2) · **Quickstart:** [quickstart.md](quickstart.md) ·
**Depends on:** `backend/variants.yaml` (010), the thesis repo through `SEABEDNET_REPO` (read-only) ·
**Rules:** C-Art. IV, VII, VIII

## 1. Summary

A FastAPI app with one in-process job queue and one inference thread. It runs inside a Docker container built
from the thesis's own training image (`seabednet:v2`), so the API uses the same PyTorch, OpenCV, NumPy and Python as
the evaluation it has to reproduce. The thesis repo and the torch hub cache are mounted read-only. The container uses
the host's network and binds `127.0.0.1:8000`, which Rolf's laptop reaches through an SSH port forward.

The API layer (validation, queue, retention, the response shapes) imports no torch. It talks to an `Engine`
interface. Tests use a fake engine on any machine, so `pnpm check` stays torch-free and GPU-free on the MacBook. The
real engine rebuilds each checkpoint exactly as `eval_test_verified.py` does and calls the notebook namespace's own
`decode_detections` and `decode_masks`.

A parity check sends 20 fixed JODD test photos through the HTTP API and compares every box, label, score and mask
with a reference produced by the evaluation loop. Before the reference is used, it must reproduce B0's recorded test
AP on the full test split.

For the demo, the scope is B0 single-model prediction, reached through 010's proxy. Samples, precompute, `POST
/compare` and TTA come after the demo (phase F, section 10, D6–D7).

## 2. What the thesis repo says (read 2026-11-27)

These settle the three items the plan had to settle (resize rule, checkpoint location, parity ids) and raise three
more.

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| F1 | **Resize is a plain stretch to 640 × 480.** No letterbox, no crop at test time. The image is read with `cv2.imread`, converted BGR→RGB, resized with `cv2.resize(img, (640, 480), INTER_LINEAR)`, then divided by 255. The ImageNet mean and std are applied inside the model. Boxes are mapped back with independent `sx = w0 / 640`, `sy = h0 / 480`. | Notebook `seabednet_v5_run.ipynb`, `CocoDetSegDataset._instances_at_canvas` and `_finalize` (crop only when `train`); `eval_test_verified.py` lines 198–218; `INPUT_W, INPUT_H = 640, 480` | Contract v2 §Geometry and `frontend/lib/predict/geometry.ts` are right as they are. The contract's "to be confirmed" note is removed (phase A). |
| F2 | JODD test photos are small: 1,926 are 480 × 360, 498 are 480 × 270, 16 are 480 × 320. Evaluation upscales them, and stretches the 16:9 ones. | `test_merged_2026-10-31.json` `images[]` | A visitor's 16:9 photo is treated the same way as a 16:9 test photo. A large phone photo is downscaled with the same `INTER_LINEAR`, which evaluation never exercised. That is faithful to the pipeline. The plan doesn't try to improve it. |
| F3 | **Evaluation runs in fp32, not bf16.** Neither `eval_test_verified.py` nor `eval_tta_flip.py` uses autocast. bf16 autocast appears only in the training loop. | `grep autocast`: notebook training loop only, plus two `enabled=False` blocks inside the losses | C-Art. IV.4 and FR-005 say bf16; FR-011 says parity runs "the same as the reference evaluation". These contradict each other. **D1.** |
| F4 | The thesis scripts can't be imported on the host. `qa_full_smoke.py` runs `os.chdir("/workspace/2nd_sem")` at import, and `eval_test_verified.py` hard-codes `REPO = "/workspace/2nd_sem"`. The host has no torch. The thesis environment is the Docker image `seabednet:v2`: Python 3.11.10, torch 2.5.1+cu124, OpenCV 5.0.0, NumPy 2.1.2, Pillow 10.2.0, no FastAPI. | `qa_full_smoke.py` line 23; `docker run --rm seabednet:v2 python -c …` | Run the service in a container derived from `seabednet:v2`, with the thesis repo mounted at `/workspace/2nd_sem`. **D2.** |
| F5 | B0's checkpoint is `ab_vitl_acc_s3.pth` (a symlink to `checkpoints/semifinal/ab_vitl_acc_s3.pth`, 1.41 GB). Saved cfg: `backbone_mode=marketnet_dual`, `marketnet_fuse=convex`, `head_mode=dual`, `mask_upscale=2`, `cnn_arch=convnext_t`. Its recorded test evaluation (`ab_vitl_acc_s3.pth.test_eval_verified.json`) used `seabednet_v5_run.ipynb` and the GT file `test_merged_2026-09-14.json`, with 0 tensors skipped. | file listing; sidecar `cfg_from_checkpoint`, `ann`, `notebook` | `checkpoint_id: ab_vitl_acc_s3` in `variants.yaml`, read in place. **D3.** The notebook is `seabednet_v5_run.ipynb`, the same one `eval_tta_flip.py` loads. |
| F6 | Evaluation decodes masks at each photo's native size (`decode_masks(..., out_hw=orig_size)`). The contract wants the 640 × 480 frame. The same function with `out_hw=None` returns masks at the input size, 480 × 640. | `decode_masks` docstring and step (7); eval line 200 | The service calls `decode_masks(out, (480, 640), cfg)` with no `out_hw`. Parity compares masks in the 640 × 480 frame against a reference that runs the evaluation loop and emits both sizes (section 6.10). |
| F7 | Class label `l` is the index of the category id in `sorted(category ids)`. Names come from the annotation file's `categories` (20 classes). | `CocoDetSegDataset.__init__` (`cat2label`) | The service builds `label → (category id, name)` the same way from one annotation file named in `variants.yaml`. 002 reads class names from the same file, so `class_name` in results matches `site_data.classes[].name`. |
| F8 | `nvidia-smi` inside a container doesn't list processes from other containers, so a GPU-busy check run inside the API container sees nothing. Training runs in the container `seabednet`. | Docker PID namespaces | The GPU guard runs on the host, in the wrapper scripts, before any container starts (section 6.9). |

Other trained checkpoints exist that look like the predict variants (`ab_m0b_rgbonly_s3`, `ab_fa_w73_a1_no_cnn_s3`,
`ab_fa_w73_a2_no_vit_s3`, `ab_fa_w73_t19_od_only_s3`, `ab_fa_w73_t20_is_only_s3`, each with seeds). They come from
other baselines and GT files. Whether any of them is the matched ablation of B0 is Rolf's call. This plan registers
only B0, and every other variant stays `pending` (C-Art. I.6).

## 3. Decisions for Rolf

Each has a recommendation. The plan is written for the recommended answer. If Rolf picks the alternative, only the
named sections change.

| # | Question | Recommendation | Alternative |
|---|---|---|---|
| D1 | Precision for live inference and parity | **fp32, as in `eval_test_verified.py`** (F3). Amend C-Art. IV.4 to "Inference uses the evaluation's precision (fp32 today)", and edit FR-005. Speed is fine: evaluation ran about 0.1 s per image in fp32 on this GPU, and SC-002 allows 1 s. | bf16 autocast as the constitution says. Then parity compares bf16 against an fp32 reference, and the 1e-3 score tolerance in FR-011 will probably fail. FR-011's tolerances would need loosening, which weakens IV.7. |
| D2 | Where the service runs | **A container `FROM seabednet:v2`** that adds only FastAPI, Uvicorn, python-multipart and PyYAML, with a build-time assertion that torch, NumPy and OpenCV are unchanged (F4). Written reason for C-Art. VII.2: identical libraries to the reference evaluation, and the thesis scripts import as written. Docker is deployment only. No new framework enters the code. | A host venv with torch pinned to 2.5.1+cu124, importing the thesis code with `os.chdir` patched during import. Fragile, and the library builds may differ from the reference. |
| D3 | Checkpoints: read in place or copy | **Read in place.** `checkpoint_id` is a run name. The file is `$SEABEDNET_REPO/<checkpoint_id>.pth`, symlinks allowed, and the repo is mounted read-only. Copying 1.4 GB per variant adds no safety. Resolves the spec's open question. | Copy into a `CHECKPOINTS_DIR`. Then the parity check runs against the copy. |
| D4 | The 20 parity images | **The 20 in section 6.10.** The rule: annotated images of `test_merged_2026-09-14.json` (B0's recorded GT), four per instance-count tier (1, 2, 3–4, 5–8, 9+; the thesis figures' tiers), ordered by SHA-256 of the file name, and each tier's first frame that isn't 480 × 360 included, so the stretch is exercised. Frozen in `scripts/parity_images.json` and never regenerated. Resolves the spec's open question. | Rolf names other ids. Only the JSON file changes. |
| D5 | Upload storage | **In memory only.** The bytes are decoded at once, and the bytes and pixels live in the job object until its finished response is sent. Nothing is written under `data/uploads/`. This is stricter than FR-009 ("live under `data/uploads/` only while their job runs"). FR-009 is edited to match. | Write to `data/uploads/` and delete. More code, and an extra place a photo can be left behind. |
| D6 | `tta=true` | **Rejected for now** with `400 tta_unavailable` ("Flip test-time augmentation isn't available yet."). TTA comes back with its own parity reference (phase F). 010 always sends `false`. | Implement TTA now by re-writing `eval_tta_flip.py`'s inline merge. Without a per-image TTA reference, nothing proves it matches (C-Art. IV.7). |
| D7 | Samples, precompute, `POST /compare` | **After the demo** (phase F). `GET /samples` returns `[]`, which the contract already says for `SAMPLES_ENABLED=false`. `POST /compare` returns `404` until then. | Build them before the demo. 010 uses none of them. |
| D8 | A finished job that is never fetched (tab closed) | **Deleted 120 s after it finishes** (`JOB_TTL_S`), together with its photo. A queued job whose client stops polling for 120 s is dropped too. The spec doesn't say. Without a TTL, a closed tab keeps a photo in memory until restart. | No TTL. |
| D9 | A mask with several separate parts | **`polygon` outlines the largest part.** `rle` is the full mask and `area` counts every pixel of it. One line is added to the contract. The frontend draws one ring per mask today. | Change the contract to a list of rings. That changes 010's types and overlay code. |
| D10 | `GET /health` while models load | **`200 { "status": "starting", … }`**, then `"ok"`. `POST /predict` returns `503 not_ready` until then, as the contract says. Adds one enum value to the contract. | Return `503` from `/health` too. |

## 4. Technical context

| Item | Choice |
|---|---|
| Runtime (production) | Container `seabed-lens-api` built from `backend/Dockerfile`, `FROM seabednet:v2` (Python 3.11.10, torch 2.5.1+cu124, OpenCV 5.0.0, NumPy 2.1.2, pycocotools as installed there). `--gpus all --network host`. Uvicorn binds `127.0.0.1:8000` (FR-013). |
| Runtime (tests, dev) | Host `uv` env in `backend/` (Python 3.12 from `.python-version`). No torch. `ENGINE=fake`. |
| Python level | Code must run on 3.11 (container) and 3.12+ (host): `requires-python = ">=3.11,<3.14"`, ruff `target-version = "py311"`. |
| API | FastAPI 0.162.0 and Uvicorn 0.54.0 (already pinned), plus `python-multipart` for uploads and PyYAML for `variants.yaml`. Each is pinned to an exact release at least two weeks old, recorded in T010. The same pins go into the Dockerfile. |
| Imaging on the API side | OpenCV (`cv2.imdecode`, `cv2.resize`, `cv2.findContours`) and pycocotools (RLE). Host dev pins: `opencv-python-headless`, `numpy`, `pycocotools`, chosen in T010 as the nearest wheels to the container's versions. The container's versions are the ones parity runs on. |
| Queue | `queue.Queue` and one daemon thread that owns the GPU. Job store: a dict behind a `threading.Lock`. No Redis (C-Art. VII.2). |
| Model cache | `OrderedDict` LRU, `MODEL_CACHE_SIZE=2` by default. B0 is pinned: loaded at start-up, warmed with one inference, never evicted (FR-015). |
| Precision | fp32 under `torch.no_grad()`, as in evaluation (D1). |
| Tests | pytest 9.2.0 + httpx (already pinned). GPU tests are marked `gpu` and skipped unless `RUN_GPU_TESTS=1`, and run only inside the container. |

**Implementation notes (phases B–C, 2026-11-27).** Where the code differs from the table above, or fills it in:

- T010 pins (host `uv`): `python-multipart` 0.0.33, `pyyaml` 6.0.3, `opencv-python-headless` 5.0.0.93 and `numpy`
  2.1.2 (the container's exact versions), `pycocotools` 2.0.11 (also the container's), `jsonschema` 4.26.0 (for
  002). FastAPI 0.162.0 runs on 3.11.
- Container: `requirements-container.txt` adds six wheels with hashes: fastapi, starlette, uvicorn, python-multipart,
  plus `annotated-doc` and `opentelemetry-api`, which FastAPI 0.162.0 imports at runtime. Everything else is taken
  from `seabednet:v2` unchanged (pydantic 2.13.4, anyio 4.14.2, PyYAML 6.0.2). The image built as
  `seabed-lens-api:def12cc7b029`, the version assertion passed, and the fake engine ran in it on the CPU.
- Uploads are parsed with python-multipart's streaming parser into memory. Starlette's own form parser spools parts
  over 1 MB to a temporary file, which FR-009 forbids.
- Queue: a `deque` under a `threading.Condition` instead of `queue.Queue`, so the sweeper can drop a queued job and
  the depth check and the append happen under one lock.
- GPU tests skip unless torch imports, CUDA is visible and `SEABEDNET_REPO` holds the thesis repo (no
  `RUN_GPU_TESTS` flag). The image has no pytest, so T036 needs it installed in a throwaway container.
- Ruff `line-length` is now 120 for `backend/` and `scripts/`.

## 5. Constitution check

| Article | How this plan complies |
|---|---|
| IV.1 thesis repo read-only | Mounted `:ro` into the container. The service and the scripts open checkpoints, the notebook and the annotation file for reading only. Every output path (`data/parity/`) is in this repo. After `qa_full_smoke` is imported the working directory is the read-only mount, so the code writes nothing through relative paths. A test asserts that the engine module contains no `open(…, "w")`. |
| IV.2 rebuild exactly | `engine/seabednet.py` follows `eval_test_verified.evaluate_checkpoint` lines 133–181 line for line: `load_ns("seabednet_v5_run.ipynb")`, `torch.load(map_location="cpu", weights_only=False)`, `setdefault("fusion_mode", "fcu_residual")`, `Config(**saved_cfg)`, `build_branches(pretrained=False, cnn_arch=…, vit_arch=getattr(cfg, "vit_arch", "vits14"))`, `SeaBedNetV2`, `transfer_weights`, `assert skipped == 0` with the count in the message. |
| IV.3 decode unmodified | Calls `ns["decode_detections"](model, out, (480, 640), cfg)` and `ns["decode_masks"](out, (480, 640), cfg)`. Nothing is re-implemented. Score floor 0.05 is the checkpoint's `cfg.score_thr`, not a constant of ours. |
| IV.4 precision and hub fallback | fp32 per D1; Rolf amended IV.4 to fp32 on 2026-11-27 (constitution 2.0.0). The hub fallback is imported from `eval_test_verified._hub_offline_fallback` (in the container, `/workspace/2nd_sem` exists, so the import works) and applied before the first `build_branches`. |
| IV.5 decoupled heads | `detections` and `masks` are built from the two decoder outputs separately. No field links them. Counts are per list. |
| IV.6 one checkpoint per variant | A variant is a checkpoint. The engine has no switch that disables a branch. |
| IV.7 parity first | Phase D must pass before phase E turns on the real API for the frontend. `quickstart.md` makes the parity run a step of every recording session. |
| IV.8 GPU etiquette | `scripts/gpu_guard.sh` runs on the host before `serve.sh`, `parity.sh` and `precompute.sh` (F8). It refuses while any other compute process is on the GPU or the training container shows an active row. Tasks that use the GPU are marked **(GPU, Rolf)**, and the agent asks first. |
| IV.9 class names | From `categories` of the annotation file named in `variants.yaml` (F7). Nothing is hard-coded. |
| VII simplicity | One process, one thread, a dict, an LRU. The written reason for Docker is D2. |
| VIII privacy | JPEG/PNG only, ≤ 10 MB, checked by magic bytes and decode. Pixels are kept in memory only (D5). The upload and result are deleted when the finished response is built, or by the TTL (D8). Logs carry no image data and no file names. EXIF is never kept: only decoded pixels are held, and no file is written. |

**Needs Rolf:** ~~C-Art. IV.4 amendment (D1)~~ done 2026-11-27. FR-005 and FR-009 edits (D1, D5) are spec changes in phase A, made after
approval.

## 6. Design

### 6.1 Files

```
backend/
  Dockerfile                  FROM seabednet:v2; pip install the pinned API deps; version assertion; CMD uvicorn
  pyproject.toml              + python-multipart, pyyaml, opencv-python-headless, numpy, pycocotools; py311 target
  variants.yaml               + top-level notebook and annotations keys; b0 checkpoint_id (section 8)
  app/
    main.py                   create_app(settings, engine) factory; lifespan; routers
    config.py                 Settings from env (section 6.8)
    errors.py                 ApiError(code, status, message); the error table (section 6.6)
    registry.py               load variants.yaml; Variant; trained/pending; checkpoint path
    uploads.py                read_upload(): size cap, magic bytes, decode, pixel cap, orientation
    preprocess.py             to_input(rgb) -> float32 CHW 480x640, exactly the dataset's eval path
    jobs.py                   Job, JobStore (lock, TTL sweep), Worker thread, estimates
    results.py                raw engine output -> PredictionResult (xywh, RLE, polygon, counts)
    schemas.py                pydantic models of contract v2
    logging.py                JSON-lines logger with an allow-list of fields
    engine/
      base.py                 Engine protocol, RawPrediction dataclass
      fake.py                 deterministic canned engine (tests; no torch)
      seabednet.py            torch engine: namespace, load per IV.2, cache, infer (imported only when ENGINE=seabednet)
  tests/
    conftest.py               app with FakeEngine; tiny JPEG/PNG built in memory
    test_health.py            (replaced) health and variants
    test_uploads.py           validation edge cases
    test_predict.py           job lifecycle, retention, 404 after finish, 429, 409, 503
    test_results.py           RLE round trip, polygon, counts, empty lists, det_only/seg_only shapes
    test_registry.py          variants.yaml parsing, pending/trained, missing checkpoint file
    test_preprocess.py        stretch, channel order, dtype against a hand-computed array
    test_contract.py          every response validates against schemas.py; examples from contracts/api.md
    test_engine_gpu.py        @gpu: strict load, skipped-tensor failure, B0 smoke (container only)
scripts/
  gpu_guard.sh                host: refuse while the GPU is busy (section 6.9)
  serve.sh                    host: guard, build image if needed, run the API container (one command, FR-015)
  parity.sh                   host: guard, then run parity_reference.py (if needed) and parity_check.py in the image
  parity_images.json          the 20 frozen ids (D4)
  parity_reference.py         container: the evaluation loop on the full test split -> control + reference for the 20
  parity_check.py             container or host: POST the 20 photos to the API, compare, print a table, exit code
data/parity/                  reference_<run>.json (git-ignored: derived from JODD images, CC BY-NC-SA)
specs/003-inference-service/quickstart.md   recording checklist (FR-016)
```

### 6.2 Start-up

1. `Settings` is read. With `DEVICE=cuda` and `torch.cuda.is_available()` false, start-up raises, and the process
   exits non-zero with "CUDA isn't available; set DEVICE=cpu for development." (FR-010). This check lives in the
   engine, so the fake engine never imports torch.
2. The registry loads `variants.yaml` and checks that every trained variant's checkpoint file exists. A missing file
   fails start-up and names the file.
3. The lifespan starts the worker thread and returns at once, so `/health` answers `starting` (D10) while the engine
   initialises in the worker thread: `_hub_offline_fallback()`, `load_ns(…)`, load B0, one warm-up inference on a
   zero image. Then the app state becomes `ready`. If B0 fails to load, the state becomes `failed`, `/health` reports
   it, `/predict` returns `503 not_ready`, and the log has the reason (for example the skipped-tensor count).

### 6.3 Loading a variant (C-Art. IV.2)

`SeabednetEngine.load(variant)` is the code of section 5's IV.2 row, plus two checks:

- The checkpoint's own task flags must agree with `variants.yaml`: `seg_on = cfg.head_mode in ("dual",
  "solov2_only")` must equal `draws_masks`, and `det_on = bool(cfg.det_enabled)` must equal `draws_boxes`. A mismatch
  fails the load and names both values. This catches a checkpoint registered under the wrong variant.
- `getattr(cfg, "stage", "jodd") == "jodd"`. The service serves JODD models only.

Loading another variant when the cache is full evicts the least recently used one that isn't B0 (`del model`,
`torch.cuda.empty_cache()`). The job's `step` reads "Loading model" while this happens.

### 6.4 One prediction

```
bytes ──read_upload──► RGB uint8 (h0, w0)          # cv2.imdecode(IMREAD_COLOR) → BGR2RGB; EXIF orientation applied by OpenCV, as cv2.imread does in evaluation
      ──to_input────► float32 (1, 3, 480, 640)     # cv2.resize((640, 480), INTER_LINEAR) → /255 → CHW; same calls and order as CocoDetSegDataset
      ──engine──────► out = model(x) under no_grad, fp32
                      dets = decode_detections(model, out, (480, 640), cfg) if det_on
                      segs = decode_masks(out, (480, 640), cfg)            if seg_on
      ──results─────► detections[]: xyxy → [x, y, w, h] in the 640 × 480 frame, class via label → category id → name
                      masks[]: bool 480 × 640 → RLE (pycocotools, Fortran order, counts as str), polygon, area
                      counts{name: {boxes, masks}}, image{width: 640, height: 480, original_width: w0, original_height: h0, source: "upload"}
                      timing_ms{preprocess, model, postprocess, total}
```

- **Orientation.** `cv2.imdecode` with `IMREAD_COLOR` applies the EXIF orientation, as `cv2.imread` does for the
  reference. Browsers also display photos upright, so the overlay lines up. `original_width/height` are the upright
  size. A test covers a JPEG with orientation 6.
- **Polygon (D9).** `cv2.findContours(RETR_EXTERNAL, CHAIN_APPROX_SIMPLE)` on the 640 × 480 mask, then the largest
  contour by area, simplified with `cv2.approxPolyDP(epsilon=1.0 px)` and rounded to 0.1 px. A mask whose largest part
  has fewer than 3 points after simplification keeps the unsimplified contour.
- **Ids.** `d1…dn` and `m1…mn` in decoder order (score descending, as both decoders return).
- **det_only / seg_only.** The list for the layer the checkpoint doesn't have is `[]` (FR-002). No decoder is called
  for it.

### 6.5 Jobs, queue and retention

- `POST /predict` validates the form and the upload in the request handler (no job is created on a 4xx), checks
  readiness (503), variant (`404 unknown_variant` for an id not in the registry, `409 variant_pending`), TTA (D6),
  and queue depth (`429 busy` with `Retry-After` when `MAX_QUEUE` jobs are already waiting). Then it creates a job and
  returns `202 { job_id, status: "queued", estimate_ms }`. Job ids are `j_` + 16 random URL-safe characters
  (`secrets.token_urlsafe`), so they can't be guessed.
- **Worker.** Takes jobs in FIFO order. Sets `running` and `step` ("Loading model" when the variant isn't loaded,
  then "Running detection and segmentation"). Builds the result, or `failed` with `{code: "inference_failed",
  message: <the mock's failed message, section 6.6>}`. On an exception the worker drops that
  variant from the cache, so the next job reloads it (spec edge case), logs the traceback without image data, and
  carries on. A CUDA out-of-memory error is reported the same way.
- **Estimates.** `estimate_ms = (jobs ahead + 1) × median of the last 20 model times for that variant` (B0's warm-up
  seeds it), `+ load time` when the variant isn't loaded (the last measured load, or 30 s before any). `elapsed_ms`
  counts from job creation.
- **Retention (C-Art. VIII.1, SC-004, D5, D8).** `GET /jobs/{id}`: when the job is `done` or `failed`, the handler
  removes it from the store under the lock, then returns the body it built from it. So the response that carries the
  result is the last one, and the next request returns `404 not_found`. The photo's bytes and pixels go with the job
  object. The worker also releases the pixels as soon as preprocessing is done, keeping only the result. A sweeper
  (every 10 s, in the worker loop) deletes finished jobs older than `JOB_TTL_S` and queued jobs not polled for
  `JOB_TTL_S`. A queued job that is swept is skipped by the worker.

### 6.6 Errors

All errors use `{ "error": { "code", "message" } }`. The messages are plain English the UI can show as they are
(DS §14). Where 010's mock (`frontend/scripts/mock-api.mjs`) already has a message for the same case, the API uses the
same words, so the page reads the same against the mock and the real API. A failed job uses the mock's
"The model couldn’t finish this photo. Please try again." (`inference_failed`).

| Status | Code | When | Message |
|---|---|---|---|
| 400 | `invalid_image` | not JPEG/PNG by magic bytes, decode fails, or more than 40 megapixels | "That file isn’t a JPG or PNG photo. Please choose another one." |
| 400 | `invalid_request` | neither `image` nor `sample_id`, both given, or bad `tta` value | "No photo was sent. Please choose a JPG or PNG photo." |
| 400 | `tta_unavailable` | `tta=true` (D6) | "Flip test-time augmentation isn't available yet." |
| 404 | `unknown_variant` | variant id not in the registry | "There's no model with that name." |
| 404 | `not_found` | job unknown, finished and already sent, or swept | "This result is no longer available. Run the model again." |
| 409 | `variant_pending` | variant has no checkpoint | "That model isn’t available yet." |
| 413 | `too_large` | body > 10 MB (checked while reading, so a large upload is cut off early) | "That photo is larger than 10 MB. Please choose a smaller one." |
| 429 | `busy` | `MAX_QUEUE` reached; `Retry-After: 10` | "The model is busy with other photos. Please try again in a few seconds." |
| 503 | `not_ready` | engine still starting, or B0 failed to load | "The model is still starting. Try again in a minute." |

`404 unknown_variant`, `400 invalid_request` and `400 tta_unavailable` are new codes, added to the contract in phase
A. 010's client (`frontend/lib/predict/api.ts`, `kindForStatus`) maps by HTTP status: 400 → "invalid", 404 →
"failed", and it shows the API's `message` where it has one. So nothing changes on the frontend.

### 6.7 Endpoints (contract v2)

`GET /health`, `GET /variants`, `GET /samples` (`[]`, D7), `POST /predict`, `GET /jobs/{id}`, all under `/api/v1`
(the contract's base path). 010's rewrite in `frontend/next.config.ts` forwards `/api/v1/:path*` to
`${API_BASE_URL}/api/v1/:path*`, keeping the prefix. The old root `/health` of 001 moves to `/api/v1/health`. No CORS
middleware (FR-013).

`GET /variants` returns the registry's variants in file order, with `loaded` from the engine cache.

### 6.8 Configuration (environment)

| Variable | Default | Meaning |
|---|---|---|
| `SEABEDNET_REPO` | — (required for `ENGINE=seabednet`) | Inside the container always `/workspace/2nd_sem`. `serve.sh` mounts the host's `$SEABEDNET_REPO` there. **It must be absolute on the host; today it is `./2nd_sem/`, which works only from `~/seabednet`.** |
| `ENGINE` | `seabednet` | `fake` for tests and frontend smoke runs |
| `DEVICE` | `cuda` | `cuda` or `cpu` (FR-010) |
| `MODEL_CACHE_SIZE` | `2` | loaded variants, B0 included |
| `MAX_QUEUE` | `4` | waiting jobs before 429 |
| `JOB_TTL_S` | `120` | D8 |
| `MAX_UPLOAD_BYTES` | `10485760` | C-Art. VIII.1 |
| `SAMPLES_ENABLED` | `false` | C-Art. VIII.3 |
| `TORCH_HUB_DIR` | `$HOME/seabednet/.cache/torch` (host, `serve.sh` only) | mounted read-only as `/root/.cache/torch` |

`.env.example` gains these lines. Agents are denied `.env*`, so Rolf edits that file (gate G3).

### 6.9 Running it (FR-015)

- **`backend/Dockerfile`:** `FROM seabednet:v2`. `pip install --no-cache-dir --no-deps` for the pinned API
  packages and their own pure-Python dependencies (starlette, pydantic, pydantic-core, anyio, …, listed explicitly
  in a `requirements-container.txt` with hashes). `--no-deps` keeps pip from touching torch, NumPy or OpenCV. A
  `RUN python -c` asserts `torch.__version__ == "2.5.1+cu124"`, `numpy.__version__ == "2.1.2"` and the OpenCV
  version, so a silent upgrade fails the build. `WORKDIR /app`. CMD runs `uvicorn app.main:app --host 127.0.0.1
  --port 8000 --workers 1`.
- **`scripts/gpu_guard.sh` (host):** fails if `nvidia-smi --query-compute-apps=pid --format=csv,noheader` lists any
  process, or if `docker exec seabednet python3 /workspace/2nd_sem/eta.py` reports an active row. It prints what it
  found. There is no override flag. Rolf stops the queue if he wants the GPU.
- **`scripts/serve.sh` (host):** runs the guard, builds `seabed-lens-api:<hash of Dockerfile + requirements>` if it
  doesn't exist, then runs `docker run --rm --name seabed-lens-api --gpus all --network host -v
  "$SEABEDNET_REPO":/workspace/2nd_sem:ro -v "$TORCH_HUB_DIR":/root/.cache/torch:ro -v "$PWD/backend":/app:ro
  -e DEVICE=cuda seabed-lens-api:<tag>` in the foreground. Ctrl-C stops it. It is not a boot service.
  `--network host` lets Uvicorn bind `127.0.0.1` itself, so nothing listens on another interface.
- The read-only hub mount: `torch.hub.load` with `source="github"` either succeeds from the cache or raises
  `URLError`/`OSError`, and then the thesis fallback loads from the cached checkout. T038 confirms this on the lab PC.
  If it fails, the fix is a writable copy of the hub cache in this repo's `data/` (git-ignored), not a writable
  mount of the thesis cache.

### 6.10 Parity (FR-011, SC-001, C-Art. IV.7)

**The 20 images (D4)**, from `test_merged_2026-09-14.json`, tier · id · file:

| Tier | Images (id, file) |
|---|---|
| 1 | 2078 `KAIKO0549C1HDF1058_1488.jpg` (480 × 270) · 1048 `6K0756C2DV3210_480.jpg` · 179 `2K0634OTHSV105_959.jpg` · 1666 `HPD1165HDDB1012_1560.jpg` |
| 2 | 2120 `KAIKO0805C1HDF1051_2640.jpg` (480 × 270) · 1524 `HPD0696CCDDB3023_839.jpg` · 1582 `HPD0904CCDDB1013_360.jpg` · 1463 `HPD0566HDDB308_87.jpg` |
| 3–4 | 1877 `HPD1816C2HDF10100_240.jpg` (480 × 270) · 1703 `HPD1287HDDB103_10860.jpg` · 375 `2K0979CCDSV1035_120.jpg` · 694 `3K0394SHSV204_240.jpg` |
| 5–8 | 1190 `6K1225C2HDF1075_0.jpg` (480 × 270) · 1579 `HPD0887CCDDB306_159.jpg` · 1655 `HPD1122HDDB104_240.jpg` · 1739 `HPD1389C1HDB104_959.jpg` |
| 9+ | 1189 `6K1224C2HDF1026_574.jpg` (480 × 270) · 1502 `HPD0666HDDB3022_228.jpg` · 1145 `6K1035C2DV3022_360.jpg` · 236 `2K0751OTHSV1036_480.jpg` |

Unmarked images are 480 × 360. `scripts/parity_images.json` stores the rule, the GT file, and `{id, file_name, width,
height, tier}` for each image.

**`scripts/parity_reference.py <run>` (container, GPU).** Builds the model as in section 6.3. Runs the evaluation loop
of `eval_test_verified.evaluate_checkpoint` lines 183–231 over the full test split of `test_merged_2026-09-14.json`,
using `build_loader(…, batch_size=4, train=False, require_masks=seg_on, workers=2)`, the same call, so preprocessing
and batching are the evaluation's own. For each batch it also calls `decode_masks(out, (H, W), cfg)` without
`out_hw`, to get the 640 × 480 masks the API returns.

- **Control.** It scores the native-size predictions with COCOeval exactly as lines 316–324 do, and requires box AP
  and mask AP to equal `<run>.pth.test_eval_verified.json` within 1e-6. Otherwise it exits 1 and writes nothing.
  This shows the reference loop is the evaluation. It costs one test-split pass, about 4 minutes.
- **Output.** `data/parity/reference_<run>.json` holds, for the 20 images, from a second pass at **batch 1** (the
  service's batch size) through the same `build_loader` on the test file cut down to the 20 images: raw `xyxy` boxes,
  scores and labels in the 640 × 480 frame (before the `sx, sy` scaling), and 640 × 480 masks as RLE. It also records the control
  numbers, the notebook, the checkpoint's size and mtime, and the torch version. Nothing is written into the thesis
  repo. The output directory is a read-write mount of this repo's `data/parity/`.

**`scripts/parity_check.py --api http://127.0.0.1:8000 --variant b0`.** For each image it posts the original JPEG
bytes from `$SEABEDNET_REPO/data/jodd/images/` to `POST /predict` and polls until done. Then it compares with the
reference:

- detections: same count; greedy matching by highest IoU within each label (amended 2026-11-27, see below); label exact; `|Δscore| ≤ 1e-3`;
  box IoU ≥ 0.99 (API `[x, y, w, h]` converted to `xyxy`).
- masks: same count; the same matching; label exact; `|Δscore| ≤ 1e-3`; mask IoU ≥ 0.98 on the decoded RLEs.
- It prints one row per image (n boxes, n masks, worst score Δ, min box IoU, min mask IoU, PASS/FAIL) and a summary.
  It exits 0 only when 20/20 pass. It also records each image's `timing_ms.total` and prints p50/p95 for SC-002.

**Amended 2026-11-27 (Rolf, after the first T053 run, 15/20).** Two flaws in the method, not in the API:
(1) pairing by descending score swapped same-label predictions whose scores differ by less than 1e-3 between the
runs (images 1877, 1190, 1655, 236; IoU-paired they pass); (2) the per-image reference ran at batch 4, and batch 4 vs
batch 1 moves a box by up to ~1.7 px in fp32 (image 375, box IoU 0.982). At batch 1 the evaluation's own loader gives
the API's box to 0.01 px, and the API's input tensor equals the loader's exactly. So pairing is by IoU within each
label, and the per-image reference is made at batch 1; the control stays at batch 4. Tolerances are unchanged.
If parity fails only on tiny score differences, section 9 R2 applies, and the tolerances stay as they are until Rolf
decides.

`scripts/parity.sh` runs both inside the `seabed-lens-api` image, after the host guard. The reference step runs only
when `data/parity/reference_<run>.json` is missing or its checkpoint mtime changed.

### 6.11 Logging (FR-014)

One JSON line per event on stdout: `ts`, `level`, `event` (`job_created`, `job_started`, `job_done`, `job_failed`,
`job_swept`, `variant_loaded`, `variant_evicted`), `job_id`, `variant`, `queue_depth`, `timing_ms`, `error_code`. The
logger accepts only these keys, so a stray image name or byte string can't be logged. Uvicorn's access log is turned
off: it would log only paths and ids, but this keeps one log format.

## 7. Requirement and scenario mapping

| Item | Where | Tests |
|---|---|---|
| US1 AS1 202 then queued → running → done | `main.py`, `jobs.py` | `test_predict::test_lifecycle` (fake engine with a gate, so each state is observed) |
| US1 AS2 separate lists, counts, image, timing | `results.py` | `test_results::*`, `test_contract::test_result_shape` |
| US1 AS3 4xx, no job created | `uploads.py`, `errors.py` | `test_uploads::*` (text file renamed .jpg, GIF, 11 MB, truncated JPEG, 50 MP PNG) + job store stays empty |
| US2 AS1 parity | `parity_reference.py`, `parity_check.py` | T053 run on the GPU; unit tests of the matcher with synthetic predictions |
| US2 AS2 skipped tensors | `engine/seabednet.py` | `test_engine_gpu::test_skipped_tensor_fails` (drops one key from the state dict in memory) |
| US3 samples, precompute | phase F | — (D7) |
| US4 AS1 queue order, estimate | `jobs.py` | `test_predict::test_estimate_counts_jobs_ahead` |
| US4 AS2 429 + Retry-After | `main.py` | `test_predict::test_busy` |
| Edge: resize, original size | `preprocess.py` | `test_preprocess::*`, `test_results::test_original_size_upright` (EXIF 6) |
| Edge: zero finds | `results.py` | `test_results::test_empty` |
| Edge: pending variant 409 | `registry.py` | `test_predict::test_pending` |
| Edge: 503 while loading | lifespan | `test_predict::test_not_ready` |
| Edge: worker crash | `jobs.py` | `test_predict::test_engine_error_fails_job_and_next_job_runs` |
| Edge: retention | `jobs.py` | `test_predict::test_finished_job_is_gone_after_one_read` (SC-004), `test_ttl_sweep` |
| FR-001 endpoints | `main.py` | `test_contract::test_routes` (replaces 001's "only /health" test) |
| FR-002 registry | `registry.py` | `test_registry::*` |
| FR-003/004/005 load, decode, device | `engine/seabednet.py` | `test_engine_gpu::*`; `test_engine_import::test_no_torch_in_api_layer` (importing `app.main` with `ENGINE=fake` doesn't import torch) |
| FR-006 queue, LRU | `jobs.py`, `engine/seabednet.py` | `test_predict::test_fifo`; `test_engine_gpu::test_lru_keeps_b0` |
| FR-007 RLE, polygons, frame | `results.py` | `test_results::test_rle_round_trip`, `test_polygon_largest_part` |
| FR-009 validation, no disk | `uploads.py` | `test_uploads::test_magic_bytes`, `test_predict::test_nothing_written` (watches `data/` and the temp dir) |
| FR-010 refuse without CUDA | `engine/seabednet.py` | `test_engine_gpu::test_refuses_cuda_when_unavailable` (CUDA hidden with `CUDA_VISIBLE_DEVICES=""`) |
| FR-011 parity | section 6.10 | T053 |
| FR-013 127.0.0.1, no CORS | Dockerfile CMD, `main.py` | `test_contract::test_no_cors_headers`; T061 (`ss -ltn` shows only 127.0.0.1:8000) |
| FR-014 logs | `logging.py` | `test_logging::test_only_allowed_keys` |
| FR-015 one command | `serve.sh` | T060 |
| FR-016 quickstart | `quickstart.md` | T062 dry run by Rolf |
| SC-002 ≤ 1 s p95 | — | `parity_check.py` timing summary; T054 |
| SC-004 deletion | `jobs.py` | as above |

## 8. Changes to other files and contracts (phase A, after approval)

- `contracts/api.md`: §Geometry confirmed (remove "to be confirmed", cite F1); `polygon` is the largest part (D9);
  `/health` `status: "ok" | "starting" | "failed"` (D10); new codes `404 unknown_variant`, `400 invalid_request`,
  `400 tta_unavailable` (D6); "a finished job not fetched within 120 s is deleted" (D8). Stays v2. Every change
  either adds a value or clarifies one, and 010's client handles each.
- `spec.md`: FR-005 per D1; FR-009 per D5; the two open questions resolved (D3, D4); US3 and `POST /compare` marked
  "after the demo" (D7); edge case for a closed tab (D8).
- Constitution IV.4 (Rolf only, D1).
- `backend/variants.yaml`: top-level `notebook: seabednet_v5_run.ipynb` and `annotations:
  data/jodd/annotations/test_merged_2026-09-14.json` (the class source, shared with 002), and `checkpoint_id:
  ab_vitl_acc_s3` for `b0`, once Rolf approves. Its header comment is updated.
- `backend/tests/test_health.py`: 001's "only /health is exposed" test is replaced by `test_contract::test_routes`.
- `.gitignore`: `data/parity/`.
- `package.json`: `check:backend` also lints `scripts/*.py` (ruff, from `backend/`).

## 9. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | GPU memory: B0 is 352 M parameters (1.4 GB in fp32) plus activations at 640 × 480; a second variant doubles the weights. The 4070 Ti has 12 GB. | `MODEL_CACHE_SIZE=2`; measured in T037 with `torch.cuda.max_memory_allocated`. Training must be off (gpu_guard). |
| R2 | Batch 1 vs batch 4 or kernel nondeterminism moves scores by more than 1e-3. | Tested in T053. If it fails on scores only, report the worst Δ to Rolf. Don't change tolerances without him. |
| R3 | The read-only hub cache breaks `torch.hub.load`. | Section 6.9 fallback; T038. |
| R4 | `load_ns` execs notebook cells that print, import or check files on import. | It already runs that way for `eval_tta_flip.py` and `dump_preds_v5.py`. Output is captured, and the worker logs only that it finished. |
| R5 | FastAPI 0.162 may require a Python newer than 3.11. | T010 checks the release's `requires-python` first. If it doesn't support 3.11, pin the newest FastAPI that does, in both places, and say so in the hand-over. |
| R6 | A visitor's photo is much larger than the test photos (F2). | Faithful to the pipeline; noted, not changed. The 40 MP cap bounds memory. |

## 10. Phases

| Phase | Content | GPU | Needed for the demo |
|---|---|---|---|
| 0 | Gates: D1–D10 answered, IV.4 amended, `SEABEDNET_REPO` absolute, `.env.example` | no | yes |
| A | Contract, spec, `variants.yaml`, `.gitignore`, `package.json` edits | no | yes |
| B | API with the fake engine, tests first | no | yes |
| C | Container, guard, `serve.sh`, real engine | build no; smoke yes | yes |
| D | Parity images, reference, check, run | yes | yes |
| E | End to end with 010's proxy, timing, quickstart | yes | yes |
| F | `POST /compare`, samples, precompute, TTA with its own parity reference | yes | no (after the demo) |
