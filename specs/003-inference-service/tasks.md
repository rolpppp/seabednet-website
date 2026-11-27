# 003 — Inference service: tasks

**Feature:** 003-inference-service · **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) (draft for the
batch review with 002) · **Written:** 2026-11-27

## Inputs

- `.specify/memory/constitution.md` (overrides everything), spec, plan, `contracts/api.md` (v2), `quickstart.md`.
- The thesis repo through `SEABEDNET_REPO`, **read-only** (C-Art. IV.1). Its git store is corrupt, so a bad write
  can't be undone. Read the thesis functions you call (`eval_test_verified.py`, `qa_full_smoke.load_ns`, the notebook's
  `decode_*`) before writing the code that calls them.
- Plan §3 decisions D1–D10 as answered by Rolf. If an answer differs from the recommendation, update the plan before
  starting the phase it affects.

## Conventions

- Format: `- [ ] Tnnn [P] <imperative description> — files: <paths> — satisfies: <ids>`.
- `[P]`: touches no file another unfinished task in its phase touches, and has no ordering dependency inside the
  phase.
- Test first: a "Write failing test" task comes before the task that makes it pass. Run it and see it fail for the
  right reason.
- Tags: **(Rolf)** needs Rolf. **(GPU, Rolf)** uses the GPU: run `scripts/gpu_guard.sh` and ask Rolf before starting
  (C-Art. IV.8). **(network)** needs internet. **(container)** runs inside the `seabed-lens-api` image.
- No git write commands (CLAUDE.md §1). Each phase ends with `pnpm check` green (`NEXT_DIST_DIR=.next-e2e pnpm check`)
  and its own block in `GIT_COMMIT.md`, written with the Edit/Write tools.
- If a task shows the spec or plan is wrong, stop and report. Don't change them to fit the code.

## Gates (Rolf)

- **G1** D1–D10 answered (plan §3). Before phase A.
- **G2** Constitution IV.4 amended for the precision decision (D1). Before phase C.
- **G3** `SEABEDNET_REPO` set to an absolute path; `.env.example` gains `ENGINE`, `DEVICE`, `MODEL_CACHE_SIZE`,
  `MAX_QUEUE`, `JOB_TTL_S`, `MAX_UPLOAD_BYTES`, `TORCH_HUB_DIR`, each with a one-line comment (plan §6.8). Agents
  are denied `.env*`. Before phase C.
- **G4** 002 has written a real `data/site_data.json` (for phase E's production build). Before T063.

## Phase 0 — Prerequisites

- [ ] T001 Confirm G1 and read Rolf's answers to D1–D10; record any change in plan §3 and the sections it names —
  files: `specs/003-inference-service/plan.md` — satisfies: gates
- [ ] T002 Read `frontend/lib/predict/api.ts`, `frontend/lib/predict/types.ts` and
  `frontend/scripts/mock-api.mjs` so the real API matches what the client and the mock already do — files: none —
  satisfies: FR-001

## Phase A — Contract and spec

- [ ] T003 [P] Update the contract: §Geometry confirmed (F1), `polygon` = largest part (D9), `/health` status enum
  (D10), new error codes `invalid_request`, `unknown_variant`, `tta_unavailable` (D6), the 120 s TTL (D8) — files:
  `specs/003-inference-service/contracts/api.md` — satisfies: FR-001, FR-007
- [ ] T004 [P] Update the spec: FR-005 (D1), FR-009 (D5), resolve the two open questions (D3, D4), mark US3 and
  `POST /compare` "after the demo" (D7), add the closed-tab edge case (D8) — files:
  `specs/003-inference-service/spec.md` — satisfies: C-Art. VI.4
- [ ] T005 [P] Add `notebook:` and `annotations:` top-level keys and set `checkpoint_id: ab_vitl_acc_s3` for `b0`;
  update the header comment — files: `backend/variants.yaml` — satisfies: FR-002, D3
- [ ] T006 [P] Git-ignore `data/parity/` — files: `.gitignore` — satisfies: C-Art. VIII.3
- [ ] T007 Hand-over block for phase A — files: `GIT_COMMIT.md`

## Phase B — API with the fake engine (host, no torch)

- [ ] T010 Pin `python-multipart`, `pyyaml`, `opencv-python-headless`, `numpy`, `pycocotools` (exact releases at
  least two weeks old; record versions and why in the plan's §4 row); check FastAPI 0.162.0 supports Python 3.11
  (plan R5); set `requires-python = ">=3.11,<3.14"` and ruff `target-version = "py311"`; `uv sync` **(network)** —
  files: `backend/pyproject.toml`, `backend/uv.lock`, `specs/003-inference-service/plan.md` — satisfies: C-Art. VII.1
- [ ] T011 [P] Settings from the environment with the plan §6.8 defaults; `ENGINE=fake|seabednet` — files:
  `backend/app/config.py`, `backend/tests/test_config.py` — satisfies: FR-010, FR-013
- [ ] T012 [P] Error type and the table of plan §6.6 (status, code, message) — files: `backend/app/errors.py` —
  satisfies: US1 AS3
- [ ] T013 [P] Write failing tests for the registry: parses `variants.yaml`; trained iff `checkpoint_id` set; the
  checkpoint path resolves to `$SEABEDNET_REPO/<id>.pth`; a missing file fails with its name; the `annotations` file
  gives `label → (category id, name)` in sorted-id order (F7) — files: `backend/tests/test_registry.py`,
  `backend/tests/fixtures/` — satisfies: FR-002, FR-007, C-Art. IV.9
- [ ] T014 Implement the registry — files: `backend/app/registry.py` — satisfies: FR-002
- [ ] T015 [P] Write failing tests for uploads: JPEG and PNG accepted; GIF, a text file named `.jpg`, a truncated
  JPEG, 0 bytes → `invalid_image`; 10 MB + 1 byte → `too_large`; a 50 MP PNG → `invalid_image`; a JPEG with EXIF
  orientation 6 decodes upright with swapped size — files: `backend/tests/test_uploads.py`, `backend/tests/conftest.py`
  — satisfies: US1 AS3, FR-009
- [ ] T016 Implement `read_upload` (size cap while reading, magic bytes, `cv2.imdecode`, pixel cap, BGR→RGB) —
  files: `backend/app/uploads.py` — satisfies: FR-009
- [ ] T017 [P] Write failing tests for preprocessing against a hand-computed 2 × 2 → 640 × 480 example: channel order,
  `INTER_LINEAR`, `/255`, float32, shape `(1, 3, 480, 640)` — files: `backend/tests/test_preprocess.py` — satisfies:
  edge case "different size"
- [ ] T018 Implement `to_input` with the dataset's calls in the dataset's order (plan §6.4) — files:
  `backend/app/preprocess.py` — satisfies: F1
- [ ] T019 [P] Write failing tests for results: xyxy → xywh; RLE round trip with `size [480, 640]`; polygon is the
  largest part and `area` counts every part (D9); counts per class for boxes and masks separately; empty lists;
  `det_only` → `masks: []`, `seg_only` → `detections: []`; class names from the registry; ids `d1…`, `m1…` — files:
  `backend/tests/test_results.py` — satisfies: US1 AS2, FR-007, C-Art. IV.5
- [ ] T020 Implement `results.py` and the pydantic models of contract v2 — files: `backend/app/results.py`,
  `backend/app/schemas.py` — satisfies: US1 AS2
- [ ] T021 [P] Engine protocol, `RawPrediction`, and a deterministic `FakeEngine` (canned boxes and masks per variant,
  a test gate to hold a job in `running`, an injectable failure) — files: `backend/app/engine/base.py`,
  `backend/app/engine/fake.py` — satisfies: FR-006 (tests)
- [ ] T022 Write failing tests for jobs and routes: lifecycle queued → running → done; 202 body; FIFO; estimate counts
  the jobs ahead; 429 with `Retry-After`; 409 pending; 404 unknown variant; 400 `tta=true`; 503 while starting and
  after a failed start; an engine error fails the job and the next job runs; the finished job is gone after one read
  (404 next time, SC-004); TTL sweep; nothing written under `data/` or the temp dir — files:
  `backend/tests/test_predict.py` — satisfies: US1 AS1, US4, edge cases, SC-004
- [ ] T023 Implement `JobStore`, the worker thread, estimates, the sweeper and retention (plan §6.5) — files:
  `backend/app/jobs.py` — satisfies: FR-006, C-Art. VIII.1
- [ ] T024 Implement `create_app`, the lifespan and the routes under `/api/v1` (plan §6.2, §6.7); replace 001's
  "only /health" test with `test_contract::test_routes` — files: `backend/app/main.py`, `backend/tests/test_health.py`,
  `backend/tests/test_contract.py` — satisfies: FR-001, FR-013
- [ ] T025 [P] Write failing tests, then the JSON-lines logger with an allow-list of keys; turn off the access log —
  files: `backend/app/logging.py`, `backend/tests/test_logging.py` — satisfies: FR-014
- [ ] T026 [P] Test that importing `app.main` with `ENGINE=fake` imports no torch, and that `app/engine/seabednet.py`
  contains no write-mode `open(` — files: `backend/tests/test_engine_import.py` — satisfies: C-Art. IV.1, plan §1
- [ ] T027 Smoke test against the frontend: run the API with `ENGINE=fake` on port 8000, build the frontend with
  `API_BASE_URL=http://127.0.0.1:8000` and the fixture data, and check one prediction renders through the proxy; note
  the result in the hand-over (manual, not part of `pnpm check`) — files: none — satisfies: FR-001
- [ ] T028 `pnpm check` green; hand-over block for phase B — files: `GIT_COMMIT.md`

## Phase C — Container and the real engine (lab PC)

- [ ] T030 Write `requirements-container.txt` (the pinned API packages and their pure-Python dependencies, with
  hashes) and the Dockerfile `FROM seabednet:v2` with `--no-deps` installs and the version assertion (plan §6.9) —
  files: `backend/Dockerfile`, `backend/requirements-container.txt` — satisfies: D2, FR-015
- [ ] T031 [P] `gpu_guard.sh`: host `nvidia-smi` compute apps and the training container's `eta.py`; prints what it
  found; exits 1 when busy; no override — files: `scripts/gpu_guard.sh` — satisfies: C-Art. IV.8, FR-012
- [ ] T032 `serve.sh`: guard, image tag from a hash of the Dockerfile and requirements, build if missing, `docker run
  --rm --gpus all --network host` with the read-only mounts (plan §6.9) — files: `scripts/serve.sh` — satisfies: FR-015
- [ ] T033 Build the image (no GPU) and check the version assertion passes **(network)** — files: none — satisfies:
  D2
- [ ] T034 Write `SeabednetEngine`: import `qa_full_smoke.load_ns` and `eval_test_verified._hub_offline_fallback`
  from `/workspace/2nd_sem`; CUDA check (FR-010); `load()` per plan §6.3 with the zero-skipped assertion and the
  task-flag check; LRU with B0 pinned; `infer()` per plan §6.4 under `no_grad` at the D1 precision — files:
  `backend/app/engine/seabednet.py` — satisfies: FR-003, FR-004, FR-005, FR-006, C-Art. IV.2–IV.4
- [ ] T035 Write the GPU tests: strict load of B0 passes with `skipped == 0`; a state dict with one key removed fails
  and the message has the count; `DEVICE=cuda` with no visible GPU refuses to start; LRU never evicts B0; a zero
  image gives valid empty-or-not lists — files: `backend/tests/test_engine_gpu.py` — satisfies: US2 AS2, FR-006, FR-010
- [ ] T036 Run T035 in the container **(GPU, Rolf)** (container) — files: none — satisfies: US2 AS2
- [ ] T037 Run `serve.sh`; check `/api/v1/health` goes `starting` → `ok` with `loaded_variants: ["b0"]`; record the
  start time and GPU memory after warm-up in the hand-over **(GPU, Rolf)** — files: none — satisfies: FR-015, R1
- [ ] T038 Confirm the read-only hub cache works with the network unplugged or GitHub unreachable (plan R3); if not,
  apply the fallback in plan §6.9 and update the plan — files: `scripts/serve.sh` (if needed) — satisfies: C-Art. IV.4
- [ ] T039 `pnpm check` green; hand-over block for phase C — files: `GIT_COMMIT.md`

## Phase D — Parity

- [ ] T050 [P] Write `parity_images.json`: the rule, the GT file, and the 20 images of plan §6.10 with id, file name,
  size and tier. Add a unit test that recomputes the selection from the annotation file when `SEABEDNET_REPO` is set
  (skipped otherwise) and must equal the file — files: `scripts/parity_images.json`,
  `backend/tests/test_parity_images.py` — satisfies: FR-011, D4
- [ ] T051 [P] Write `parity_reference.py` (plan §6.10): the evaluation loop with `build_loader(batch_size=4,
  train=False)`, the control against the stored sidecar (1e-6), 640 × 480 masks via `decode_masks` without `out_hw`,
  output to `data/parity/` only — files: `scripts/parity_reference.py` — satisfies: FR-011, C-Art. IV.7
- [ ] T052 Write failing tests for the parity matcher with synthetic predictions (exact match passes; a score off by
  2e-3, a swapped label, a box IoU of 0.98, a missing mask each fail), then `parity_check.py` (POST, poll, match, table,
  timing p50/p95, exit code) and `parity.sh` — files: `backend/tests/test_parity_match.py`, `scripts/parity_check.py`,
  `scripts/parity.sh` — satisfies: FR-011
- [ ] T053 Run `scripts/parity.sh b0`: the control must reproduce B0's stored box and mask AP, then 20/20 must pass.
  Paste the table into the hand-over. On a failure, stop and report to Rolf; don't change tolerances (plan R2)
  **(GPU, Rolf)** — files: none — satisfies: US2 AS1, SC-001, C-Art. IV.7
- [ ] T054 From T053's timings, check SC-002 (≤ 1 s p95 for B0 single image); report the numbers — files: none —
  satisfies: SC-002
- [ ] T055 `pnpm check` green; hand-over block for phase D — files: `GIT_COMMIT.md`

## Phase E — End to end for the demo

- [ ] T060 Check `serve.sh` is the one command that starts everything, and Ctrl-C stops it cleanly with nothing left
  on disk (`data/` unchanged) **(GPU, Rolf)** — files: none — satisfies: FR-015, SC-004
- [ ] T061 Check the API listens only on `127.0.0.1:8000` (`ss -ltnp`) and sends no CORS headers — files: none —
  satisfies: FR-013
- [ ] T062 Rolf dry-runs `quickstart.md` from his laptop, including the SSH forward; fix any step that is wrong
  **(Rolf)** — files: `specs/003-inference-service/quickstart.md` — satisfies: FR-016
- [ ] T063 After G4: production build on the laptop against the forwarded API; one upload end to end with B0; the
  other five models show "Pending ablation" — files: none — satisfies: 010 FR-017, C-Art. I.6
- [ ] T064 Hand-over block for phase E — files: `GIT_COMMIT.md`

## Phase F — After the demo (not needed for the recording)

- [ ] T070 `POST /compare` (2–4 trained variants, one job each) with tests — files: `backend/app/main.py`,
  `backend/tests/test_compare.py` — satisfies: FR-001
- [ ] T071 Flip TTA: a per-image TTA reference built from `eval_tta_flip.py`'s merge, its own control against
  `tta_flip_test_results.json`, then `tta=true` in the API and a TTA parity run **(GPU, Rolf)** — files: to be planned
  — satisfies: spec edge case "Flip TTA", SC-002 (TTA)
- [ ] T072 Samples and `scripts/precompute.py` (resumable, `data/precomputed/`, refuses while the GPU is busy), served
  in ≤ 100 ms; needs `SAMPLES_ENABLED` and the JODD licence terms (C-Art. VIII.3) **(Rolf)** — files: to be planned —
  satisfies: US3, FR-012, SC-003
