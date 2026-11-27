# 002 — Site data export: tasks

**Feature:** 002-site-data · **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) (draft for the batch review
with 003) · **Written:** 2026-11-27

## Inputs

- `.specify/memory/constitution.md` (overrides everything), spec, plan, `contracts/site-data.schema.json`.
- 006's [plan](../006-results/plan.md) §13 (schema problems S1–S11 that plan §5 answers) and the existing loader in
  `frontend/lib/site-data/`.
- The thesis repo through `SEABEDNET_REPO`, **read-only** (C-Art. IV.1). Only phase C reads it.
- Plan §3 decisions E1–E9 as answered by Rolf. If an answer differs from the recommendation, update the plan first.

## Conventions

- Format: `- [ ] Tnnn [P] <imperative description> — files: <paths> — satisfies: <ids>`.
- `[P]`: touches no file another unfinished task in its phase touches, and has no ordering dependency inside the
  phase.
- Test first: a "Write failing test" task comes before the task that makes it pass. Run it and see it fail for the
  right reason.
- Tags: **(Rolf)** needs Rolf. **(network)** needs internet. **(thesis)** reads the real thesis repo.
- Test fixtures under `scripts/tests/` are synthetic and never ship. Real thesis numbers appear only in
  `test_real_repo.py` assertions that read their expected values from the thesis's own files (C-Art. I.1).
- No git write commands (CLAUDE.md §1). Each phase ends with `NEXT_DIST_DIR=.next-e2e pnpm check` green and its own
  block in `GIT_COMMIT.md`, written with the Edit/Write tools.
- If a task shows the spec or plan is wrong, stop and report. Don't change them to fit the code.

## Gates (Rolf)

- **G1** E1–E9 answered (plan §3). Before phase A.
- **G2** `SEABEDNET_REPO` absolute on the lab PC (plan F11). Before phase C.
- **G3** `what_changed` and `component` written for each variant in `backend/variants.yaml` (plan F10). Before T032.

## Phase 0 — Prerequisites

- [ ] T001 Confirm G1 and read Rolf's answers to E1–E9; record any change in plan §3 and the sections it names —
  files: `specs/002-site-data/plan.md` — satisfies: gates

## Phase A — Schema 1.1.0 and the frontend follow-up

- [ ] T010 Apply plan §5 to the schema (`schema_version` 1.1.0, `Source.ground_truth`, `per_seed_runs`, row `runs`,
  `control`, `delta_unit`, `config_changes_rule`, `best_published.unit` required and `.source`, `object_size`
  required, `tta` `additionalProperties: false`) — files: `specs/002-site-data/contracts/site-data.schema.json` —
  satisfies: E3, C-Art. I.2
- [ ] T011 [P] Spec edits: FR-002 `dataset` later (E8), the two open questions answered (E4, E8), published values
  through `published_results.yaml` (E2), the GT-file edge case (E3) — files: `specs/002-site-data/spec.md` —
  satisfies: C-Art. VI.4
- [ ] T012 Regenerate the types and update the fixture with fake values for the new required fields; run the frontend
  unit tests — files: `frontend/lib/site-data/types.generated.ts`,
  `frontend/tests/fixtures/site_data.fixture.json` — satisfies: US3 AS1
- [ ] T013 Mark 006 S1–S3, S5, S6, S8, S11 and Q2 as answered by 002's plan, with a link — files:
  `specs/006-results/plan.md` — satisfies: consistency
- [ ] T014 `pnpm check` green; hand-over block for phase A — files: `GIT_COMMIT.md`

## Phase B — Exporter, tests first (synthetic thesis repo)

- [ ] T020 Add and pin `jsonschema` and `pyyaml`; add `../scripts/tests` to `testpaths`; `uv sync` **(network)** —
  files: `backend/pyproject.toml`, `backend/uv.lock` — satisfies: C-Art. VII.1
- [ ] T021 [P] `make_repo(tmp_path)` fixture: three B0-shaped sidecars with chosen values, a TTA file, two SOTA
  sidecars, a RUNS Markdown file with the real 9-column header, a SOTA Markdown file holding the quotes, two small
  annotation files, a `variants.yaml` — files: `scripts/tests/conftest.py` — satisfies: FR-006
- [ ] T022 [P] Package skeleton: `ExportError(file, why)`, read-only file helpers with UTC mtimes,
  `GENERATOR_VERSION`, the sources loader that rejects unknown keys — files: `scripts/site_data/__init__.py`,
  `scripts/site_data/files.py`, `scripts/site_data/sources.py` — satisfies: FR-001, E1
- [ ] T023 Write failing tests for the Metric builder: n = 1 copies the stored float; n = 3 mean and sample sd rounded
  to 6 dp; `per_seed` and `per_seed_runs` in order; mixed `ann` or `notebook` across seeds fails; a missing seed
  fails, and with `--allow-partial` gives n = 2 and a warning — files: `scripts/tests/test_headline.py`,
  `scripts/tests/test_failures.py` — satisfies: US2, edge "seed missing"
- [ ] T024 Implement `metric.py` and `tables/headline.py` (headline + object_size) — files:
  `scripts/site_data/metric.py`, `scripts/site_data/tables/headline.py` — satisfies: FR-002, FR-003
- [ ] T025 [P] Write failing tests, then `tables/tta.py`: mean of the `tta` blocks, `tta: true`, the plain-vs-sidecar
  tie check fails on a mismatch — files: `scripts/tests/test_tta.py`, `scripts/site_data/tables/tta.py` — satisfies:
  FR-002, C-Art. I.4
- [ ] T026 [P] Write failing tests, then `tables/benchmarks.py` and the published-results loader: ours from
  sidecars as fractions; published values keep `percent`; a `quote` missing from its file fails; a quote that doesn't
  contain its value fails — files: `scripts/tests/test_benchmarks.py`, `scripts/site_data/tables/benchmarks.py`,
  `scripts/site_data/sources.py` — satisfies: FR-002, E2, C-Art. I.7, edge "units"
- [ ] T027 Write failing tests for config changes: baseline first with null deltas; a row located by section and bold
  label; header row changed → fails; row missing → fails; `-0.0000` → 0.0; the reading rule (NDD, improved, worse);
  a mixed row fails; the verdict cross-check fails both ways; `dropped` with evidence; `config_changes_rule` with its
  quote — files: `scripts/tests/test_config_changes.py` — satisfies: FR-004, C-Art. I.5, edges "n = 1", "DAPFT"
- [ ] T028 Implement `markdown.py` and `tables/config_changes.py` — files: `scripts/site_data/markdown.py`,
  `scripts/site_data/tables/config_changes.py` — satisfies: FR-002, FR-004
- [ ] T029 [P] Write failing tests, then `tables/variants.py`: file order; copied fields; missing `what_changed` fails
  naming the variant; pending → null metrics; trained → metrics from `metric_runs`; `det_only`/`seg_only` null for the
  absent head; `test_miou` null unless listed — files: `scripts/tests/test_variants.py`,
  `scripts/site_data/tables/variants.py` — satisfies: FR-002, C-Art. I.6, I.8
- [ ] T030 [P] Write failing tests, then `tables/classes.py`: names and ids from `categories`; rank by (−instances,
  id); `names_from` must equal `variants.yaml` `annotations` — files: `scripts/tests/test_classes.py`,
  `scripts/site_data/tables/classes.py` — satisfies: FR-002, C-Art. IV.9, E7
- [ ] T031 Write failing tests, then `meta.py`, `write.py` and the CLI: schema validation; deterministic dump; atomic
  replace, so a failure leaves the old file byte for byte; `thesis_repo_commit` null when git fails;
  `generator_version` never starts "FIXTURE"; `--check` validates without a repo and refuses fixture data; exit codes;
  no write-mode `open` anywhere in the package except `write.py` — files: `scripts/site_data/meta.py`,
  `scripts/site_data/write.py`, `scripts/export_site_data.py`, `scripts/tests/test_determinism.py`,
  `scripts/tests/test_check_mode.py`, `scripts/tests/test_failures.py` — satisfies: US1, FR-005, FR-007, C-Art. IV.1
- [ ] T032 Add `export:site-data` and `check:site-data-export` scripts and ruff over `../scripts`; `pnpm check` green;
  hand-over block for phase B — files: `package.json`, `GIT_COMMIT.md` — satisfies: FR-007

## Phase C — Real sources (lab PC, reads the thesis repo)

- [ ] T033 Write `site_data_sources.yaml` per plan §6.2 with the E4 rows, and `published_results.yaml` with each
  quote copied verbatim from the thesis file (read the file; never type a value from memory) **(thesis)** — files:
  `scripts/site_data_sources.yaml`, `scripts/published_results.yaml` — satisfies: E1, E2, C-Art. I.1
- [ ] T034 Write `test_real_repo.py` (skipped unless `SEABEDNET_REPO` is absolute): export succeeds; headline equals
  the table in the thesis's `WEBSITE_HANDOFF_SEABED_LENS.md` at its precision (SC-003); runs in < 10 s (SC-002) —
  files: `scripts/tests/test_real_repo.py` — satisfies: SC-002, SC-003
- [ ] T035 After G3: run the export against the thesis repo; run it twice and diff (only `generated_at` may differ);
  open `data/site_data.json` and spot-check five numbers against their source files; report any export error to Rolf
  rather than working around it **(thesis)** — files: `data/site_data.json` — satisfies: US1 AS1, US1 AS3, US2
- [ ] T036 `pnpm check` green; hand-over block for phase C (the sources files) — files: `GIT_COMMIT.md`

## Phase D — Real data in use

- [ ] T037 Production build with the real file: `pnpm --filter frontend build` succeeds and
  `check-no-fixture.mjs` passes; `/` shows B0's scores and five "Pending ablation" models — files: none —
  satisfies: US3 AS1, 010 FR-017
- [ ] T038 Add the `--check` run to `check:backend` — files: `package.json` — satisfies: FR-007
- [ ] T039 Hand-over block for phase D (`data/site_data.json` and `package.json`) — files: `GIT_COMMIT.md`
- [ ] T040 Ask Rolf whether a production build plus `check-no-fixture` joins `pnpm check` (plan §6.5); if yes, add it
  **(Rolf)** — files: `package.json` — satisfies: 006/010 reconciliation note

## Phase E — Traceability check (before 006 ships; not needed for the demo)

- [ ] T041 Write failing tests, then `check-traceable-numbers.mjs`: in the built HTML of `.next-e2e`, every
  metric-shaped number must equal a Metric value in the site data at the shown precision; numbers inside
  `data-metric` elements are checked against their path; run it in `check:frontend` — files:
  `frontend/scripts/check-traceable-numbers.mjs`, `frontend/tests/unit/check-traceable-numbers.test.ts`,
  `frontend/package.json` — satisfies: SC-001
- [ ] T042 `pnpm check` green; hand-over block for phase E — files: `GIT_COMMIT.md`
