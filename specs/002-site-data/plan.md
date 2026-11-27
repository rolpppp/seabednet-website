# 002 — Site data export: implementation plan

**Status:** Approved 2026-11-27 (batch review with 003; every recommendation in section 3 accepted) · **Spec:** [spec.md](spec.md) ·
**Contract:** [contracts/site-data.schema.json](contracts/site-data.schema.json) · **Depends on:** the thesis repo
through `SEABEDNET_REPO` (read-only), `backend/variants.yaml` (010, 003) · **Used by:** 006, 007, 010 (through
`frontend/lib/site-data/`) · **Rules:** C-Art. I, IV.1, IV.9

## 1. Summary

`scripts/export_site_data.py` is a plain Python script with no GPU and no torch. It reads a reviewed list of sources,
`scripts/site_data_sources.yaml`, which names every file, run and table it may read. It loads those files from the
thesis repo, builds each table, validates the result against the JSON Schema, and writes `data/site_data.json`
atomically. Any missing file, changed table shape or failed check stops the export with the file's name, and the old
`site_data.json` is left untouched.

The frontend side of US3 already exists (006's loader built in 010): types are generated from the schema, the build
validates the file, and fixture data is refused outside `build:e2e`. This plan adds the exporter, a schema 1.1.0 that
closes the gaps 006 found, and the CI check.

## 2. What the thesis repo says (read 2026-11-27)

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| F1 | **Headline confirmed.** Per-seed test AP: box 0.64062, 0.65143, 0.64375 → mean 0.6453, sd 0.0056; mask 0.63986, 0.63670, 0.63733 → mean 0.6380, sd 0.0017. Each sidecar has `results.bbox/segm` with AP, AP50, AP75, AP_S, AP_M, AP_L. | `ab_vitl_acc{,_seed1,_seed2}_s3.pth.test_eval_verified.json` | Matches spec FR-006 and Handoff §2. AP75 is available, so the optional `AP75` is filled. |
| F2 | **The headline was scored on the 09-14 test GT** (`test_merged_2026-09-14.json`). B0's mIoU exists only on the 10-28 GT (`*.miou_test_ann1028.json`). The thesis has used the 10-31 GT as its default since 2026-10-31. The thesis's own rule: never put a mask AP from one GT file next to one from another (`MANUSCRIPT_CLAIMS.md` §"Update 2026-10-29"). | sidecar `ann` keys; `JODD_DATASET_ANN.md` §4.4c | Every metric records its GT file (E3). B0's `test_miou` is a decision (E5). |
| F3 | **TTA:** `tta_flip_test_results.json` holds `plain` and `tta` (AP … AP_L) for each of the three B0 seeds, and its `plain` equals the sidecars exactly (`plain_vs_stored_absdiff` 0.0). | file | `tta.box/mask.AP/AP50` = mean over the 3 seeds' `tta` blocks, n = 3, `tta: true`. |
| F4 | **Our benchmark numbers** live in sidecars, as fractions: RUOD UDINO protocol `sota_ruod_od_vitl_s0` 0.6522 (n = 1); RUOD EDB-Net protocol `sota_ruod_edb_vitl_s0` 0.6268 (n = 1); UIIS10K `sota_uiis10k_is_vitl_s0` and `_s1`, box 0.4991 / 0.5013, mask 0.4766 / 0.4774 (n = 2). RUOD seed-1 runs are due about 2026-11-27/28. | `sota_*.test_eval_verified.json` | Read from the sidecars, never from Markdown. A new seed is one line in the sources file. |
| F5 | **Published numbers are not all in tables.** UDINO 62.0 and EDB-Net 58.3 are rows of a table in `SOTA_COMPARISON_2026-09-22.md` §1. UWSAM-Teacher's mask 44.6 and 632.30 M are in §2's table. UWSAM-Teacher's box 45.8, UDINO's 69.5 M and EDB-Net's 80.67 M appear only in the blockquote and in prose. | `SOTA_COMPARISON_2026-09-22.md` | A table locator can't reach all of them. **E2.** |
| F6 | **Our parameter count** is "352.3 M parameters (304.4 M of them the ViT-L)", a checkpoint count. The site has used 352. | `PREREG_2026-10-26_SOTA_RUOD_EDBNET.md` line 61; `MANUSCRIPT_CLAIMS.md` §903 | `ours_params_m` and `headline.model.params_m` come from that line through a text locator (E2). Value 352.3. The UI rounds it. |
| F7 | **Config changes:** `RUNS_2026-09-28_TO_2026-10-09.md` has five sections (`## 1 · Colour …` … `## 5 · Training recipe …`), each a table with the same 9 columns: run, started, what changed, control, val bbox / segm, Δ vs control, test bbox / segm (AP50), verdict, finding. **Δ is val** (plateau mean of the last 12 epochs). Controls differ between rows (C2F_MDUAL, frozen F75, C2F_MDUAL_XYC, C2F_VITB, SIMPLEAUG). The 0.03 threshold is stated there as "the 0.03 MDE" (§4 intro). | file | Rows are located by run label and checked column by column. Each row records its `control` and its `runs`. The 0.03 rule is exported with its source (E3; answers 006 Q2). Scope is **E4**. |
| F8 | **Classes:** 20 categories in the JODD annotation files (`machine`, `shrimp`, … `sponge`), ids in `categories`. | `test_merged_2026-09-14.json` | Names and ids from the GT file of the headline (same file 003 reads, through `variants.yaml`'s `annotations` key). |
| F9 | The thesis repo's HEAD is readable: `git -C "$SEABEDNET_REPO" rev-parse HEAD` → `42a42e3b…`. The store is known to be corrupt, so it can fail elsewhere. | read-only git | `thesis_repo_commit` from `rev-parse HEAD`; `null` if the command fails (FR-005). |
| F10 | `variants.yaml` has no `what_changed` or `component` yet (`TODO(Rolf)`), and the schema requires both. | `backend/variants.yaml` | The export fails, naming each missing field, until Rolf fills them. No text is invented (C-Art. I.8). |
| F11 | `SEABEDNET_REPO` is `./2nd_sem/` on the lab PC, a relative path that resolves only from `~/seabednet`. | environment | The script resolves `--repo` against the current directory and fails with "SEABEDNET_REPO must point at the thesis repo; `<path>` has no `eval_test_verified.py`". Rolf sets it absolute (gate G2). |

## 3. Decisions for Rolf

| # | Question | Recommendation | Alternative |
|---|---|---|---|
| E1 | Where the export's choices live | **`scripts/site_data_sources.yaml`**: every table, its source files, run names, seeds, GT file, Markdown sections and row labels. Reviewed like code. Adding a seed or a row is one line. The script contains logic only, no file names. | File names inside the script. |
| E2 | Published values and text facts (F5, F6) | **`scripts/published_results.yaml`** in this repo: for each published row the model, value, unit, params, citation, and `quote`, the exact text from `SOTA_COMPARISON_2026-09-22.md` (or the PREREG file for 352.3 M) that states it. The exporter fails unless each `quote` occurs in that file verbatim and contains the value. So every published number is traced to a line of the thesis repo, and Markdown is never scraped. | Table locators only. That leaves UWSAM box, UDINO params and EDB-Net params unreachable, so those cells would be blank. |
| E3 | Schema 1.1.0 | **Yes, the changes in section 5.** They close 006 S1, S2, S3, S5, S6, S8 and S11, and add the GT file (F2). All are additions except three fields that become required. The fixture and the generated types are updated in the same phase. | Keep 1.0.0 and live with the gaps. |
| E4 | Which config-change rows are in the MVP (spec open question) | **Baseline C2F_MDUAL first, then every row whose control is C2F_MDUAL:** C2F_MDUAL_XYC, C2F_RGB3, C2F_GATED, C2F_LOCAL (§1), B7FRONT (§2), C2F_VITB, C2F_REG, C2F_SFP (§3), and D13_C2F_MDUAL (§4) as `dropped` with evidence F29, F33, F116, F121 and the row's F99. That is "one change from one baseline", which is what the schema describes. Rows against other controls (GATEDBIDIR, C2F_MDUAL vs F75, the other D13 rows, SIMPLEAUG, SIMPLEAUG50) are left out. | All rows, each with its own `control`. |
| E5 | B0's `test_miou` (shown on `/` next to box and mask AP) | **`null` for now.** Box and mask AP are on the 09-14 GT and the only B0 mIoU is on 10-28 (F2). The page shows its placeholder. It is filled once an mIoU on the same GT exists, or once Rolf moves the site to another GT. | Export the 10-28 mIoU, labelled with its GT file. That puts two GT files in one line. |
| E6 | B0's scores in `variants[]` | **The same three seeds as the headline (n = 3).** The sidebar and the picker then agree with Results. The API serves seed 0. The source line says n = 3. | Seed 0 only (n = 1), the checkpoint the API serves. |
| E7 | Class order (`frequency_rank`, which drives overlay colours) | **Instances per class in `train_merged_2026-09-14.json`**, most first, ties by category id. `instances` is that count. `reviewed_fraction` is `null` while the spec's `JODD_DATASET_ANN.md` question is open. | The test split's counts. |
| E8 | The `dataset` table (FR-002) | **Out of the MVP.** The spec question about `JODD_DATASET_ANN.md` is open, the schema has no such table, and no page uses it. FR-002 is edited to say "later". | Add a `dataset` object to the schema now. |
| E9 | Which GT the site reports | **No change: the spec's 09-14 headline stays.** Flagged only because the thesis default is now 10-31 (F2). If Rolf moves the site to 10-31, the change is the GT line and run names in `site_data_sources.yaml`, plus the spec's FR-006 values. | — |

## 4. Technical context

| Item | Choice |
|---|---|
| Language | Python 3.11+ (runs on the host; no torch, no GPU; SC-002 < 10 s). |
| Environment | The `backend/` uv project. `jsonschema` and `pyyaml` are added there (pinned exactly, releases at least two weeks old). Run as `uv run --directory backend python ../scripts/export_site_data.py`, wrapped as `pnpm export:site-data` and `pnpm check:site-data-export`. |
| Validation | `jsonschema` Draft 2020-12 with `FormatChecker` (date-time). The frontend validates the same file with ajv, so both readers agree. |
| Output | `data/site_data.json`, UTF-8, 2-space indent, keys in schema order, trailing newline. Written to a temp file in `data/`, then `os.replace` (US1 AS2: never partial). Committed by Rolf. |
| Tests | pytest in `scripts/tests/`, added to `backend/pyproject.toml` `testpaths`. Synthetic thesis repo under `tmp_path`. One integration test against the real repo runs only when `SEABEDNET_REPO` is set and absolute. |

## 5. Schema 1.1.0 (changes to `contracts/site-data.schema.json`)

| Change | Why |
|---|---|
| `schema_version` const `"1.1.0"` | |
| `Source.ground_truth`: string or null, the annotation file a test or val number was scored on (for example `data/jodd/annotations/test_merged_2026-09-14.json`); null for non-JODD and Markdown sources | F2; the thesis forbids mixing GT files |
| `Metric.per_seed_runs`: string[], same length and order as `per_seed` | 006 S5 |
| `config_changes[].runs`: string[] (the row's run label, then its control); `control`: string | 006 S1; F7 |
| `config_changes[].delta_unit`: const `"fraction"` | 006 S2 |
| Top-level `config_changes_rule`: `{ "mde": number, "applies_when_n": 1, "source": Source }`, required when `config_changes` is non-empty | 006 Q2/S2: the 0.03 threshold with provenance |
| `benchmarks[].best_published.unit` required; `best_published.source`: Source (the SOTA file and the quote's line) | 006 S3, S4 |
| `object_size` required | 006 S6 |
| `tta.box` and `tta.mask`: `additionalProperties: false` | 006 S11 |
| `headline.model.params_m` and `benchmarks[].ours_params_m` stay numbers; their source is recorded in `published_results.yaml` and in the `ours` metric's source | F6 |

Not changed: `dataset` stays absent (E8), and the per-class and progression tables stay out (spec out of scope; 006
Q6).

The frontend follows in the same phase: `pnpm --filter frontend gen:site-data-types` regenerates
`types.generated.ts`, and the fixture gains the new required fields with fixture values. Nothing in `app/`,
`components/` or `lib/` reads the new fields yet. 006 uses them when it is built.

## 6. Design

### 6.1 Files

```
scripts/
  export_site_data.py          CLI: --repo, --out, --check, --allow-partial; main() → exit code
  site_data/                   package (importable by tests)
    __init__.py                GENERATOR_VERSION = "002-1.0.0"
    sources.py                 load + validate site_data_sources.yaml and published_results.yaml
    files.py                   read JSON / Markdown from the repo by relative path; mtime as UTC ISO; ExportError(file, why)
    metric.py                  Metric builder: value, unit, split, n, runs, sd, per_seed, per_seed_runs, source
    markdown.py                locate a "## N · …" section, check the header row exactly, find a row by its bold run label
    tables/
      headline.py              headline + object_size
      tta.py
      benchmarks.py
      config_changes.py        + config_changes_rule
      variants.py              variants.yaml → variants[]
      classes.py
    meta.py                    generated_at, generator_version, thesis_repo_commit
    write.py                   schema validation, deterministic dump, atomic replace
  site_data_sources.yaml       E1
  published_results.yaml       E2
  tests/
    conftest.py                make_repo(tmp_path): synthetic sidecars, Markdown, annotation files
    test_headline.py  test_tta.py  test_benchmarks.py  test_config_changes.py
    test_variants.py  test_classes.py  test_failures.py  test_determinism.py  test_check_mode.py
    test_real_repo.py          skipped unless SEABEDNET_REPO is set (absolute)
data/site_data.json            output (committed)
```

### 6.2 `site_data_sources.yaml` (shape)

```yaml
ground_truth: data/jodd/annotations/test_merged_2026-09-14.json     # E9
headline:
  config: { value: VITL_ACC, quote_file: WEBSITE_HANDOFF_SEABED_LENS.md, quote: 'Deployed model = B0, "VITL_ACC"' }
  runs: [ab_vitl_acc_s3, ab_vitl_acc_seed1_s3, ab_vitl_acc_seed2_s3]
  sidecar: "{run}.pth.test_eval_verified.json"
tta:
  file: tta_flip_test_results.json
  checkpoints: [ab_vitl_acc_s3.pth, ab_vitl_acc_seed1_s3.pth, ab_vitl_acc_seed2_s3.pth]
benchmarks:
  - { benchmark: RUOD, task: box, protocol: UDINO, runs: [sota_ruod_od_vitl_s0], published: udino_ruod }
  - { benchmark: RUOD, task: box, protocol: EDB-Net, runs: [sota_ruod_edb_vitl_s0], published: edbnet_ruod }
  - { benchmark: UIIS10K, task: box, protocol: official, runs: [sota_uiis10k_is_vitl_s0, sota_uiis10k_is_vitl_s1], published: uwsam_teacher_box }
  - { benchmark: UIIS10K, task: mask, protocol: official, runs: [sota_uiis10k_is_vitl_s0, sota_uiis10k_is_vitl_s1], published: uwsam_teacher_mask }
config_changes:
  file: RUNS_2026-09-28_TO_2026-10-09.md
  rule: { mde: 0.03, quote: "below the 0.03 MDE" }
  baseline: { label: "Semi-final C2F_MDUAL (n=1, 50 ep)", table: reference }
  rows:                                         # E4
    - { section: 1, label: C2F_MDUAL_XYC, n: 1 }
    - …
    - { section: 4, label: D13_C2F_MDUAL, n: 1, reading: dropped, evidence: [F29, F33, F116, F121] }
variants:
  file: backend/variants.yaml                   # this repo, not the thesis repo
  sidecar: "{run}.pth.test_eval_verified.json"
  metric_runs: { b0: [ab_vitl_acc_s3, ab_vitl_acc_seed1_s3, ab_vitl_acc_seed2_s3] }   # E6
  miou: {}                                      # E5: none yet
classes:
  names_from: data/jodd/annotations/test_merged_2026-09-14.json      # same file as variants.yaml `annotations`
  rank_from: data/jodd/annotations/train_merged_2026-09-14.json      # E7
```

The loader rejects unknown keys, so a typo can't silently drop a table. The exporter also checks that
`classes.names_from` equals `variants.yaml`'s `annotations`, so 002 and 003 can't name classes from different files.

### 6.3 Table rules

- **Metric.** `value` is the source number as stored (full float) for n = 1. For n > 1 it is `statistics.fmean`
  of the per-seed values and `sd` is `statistics.stdev`, both rounded to 6 decimals, so repeated runs give identical
  bytes (US1 AS3). `per_seed` keeps the stored floats. `source.file` is the first run's file, `source.locator` the JSON
  key path (`results.bbox.AP`), `source.mtime` that file's mtime, `source.ground_truth` from the sidecar's own `ann`
  key. The exporter requires all seed files to share one `ann` and one `notebook`, else it fails naming both.
- **Units.** Sidecars are fractions. Published values in `published_results.yaml` carry their unit (`percent` for the
  SOTA tables). Nothing is converted (spec edge case).
- **Seeds.** Every listed run must exist. With `--allow-partial` a missing seed is dropped, n shrinks, and the script
  prints a warning for each dropped run. The output records the smaller n, so the UI shows it (spec edge case).
- **Headline and object size.** `headline.model` = `{id: b0, name: <b0 name in variants.yaml>, config, params_m}`.
  `object_size` = `{ "bins": "COCO: S < 32^2, M < 96^2, L >= 96^2 px" }`. The AP_S/M/L values are the headline's own.
  Nothing is duplicated.
- **TTA.** `tta.<task>.<AP|AP50>` = mean over the checkpoints' `tta.<bbox|segm>`, `tta: true`, `runs` = the
  checkpoint names, `source.ground_truth` = the GT of the matching sidecars (the TTA file records none; the check that
  `plain` equals each sidecar within 1e-9 ties them together, and the export fails otherwise).
- **Benchmarks.** `ours` from the sidecars (fraction). `ours_params_m` = 352.3 (F6). `best_published` from
  `published_results.yaml`. `notes` is the entry's `note` text (for example "n = 1, as for every published row").
  The UI states the caveats.
- **Config changes.** The baseline comes from the reference table and has `is_baseline: true`, `reading: "baseline"`
  and null deltas. Each other row is located by `## N ·` section and bold label. The header row must equal the 9
  expected columns exactly. `Δ vs control` is split on `/`, bold markers are stripped, and `-0.0000` becomes `0.0`.
  `split: "val"` (F7); `n` from the sources file; `runs: [label, control]`. Reading: `dropped` when the sources file
  says so; otherwise, for n = 1, `no_detectable_difference` if both |Δ| < mde, `improved` if one Δ ≥ mde and none ≤
  −mde, `worse` in the mirror case. A row with one Δ ≥ mde and the other ≤ −mde has no reading: the export fails and
  asks for a decision. For n > 1, `pending_export` (no rule is defined for it yet). Cross-check: when the rule gives
  `no_detectable_difference` but the Markdown verdict doesn't contain "no detectable", or the reverse, the export
  fails and shows both. The rule and the thesis must agree.
- **Variants.** Every entry of `variants.yaml` in file order. Fields copied as they are: id, name, group,
  description, draws_boxes, draws_masks, menu_order, checkpoint_id, what_changed, component. A missing required field
  fails and names the variant (F10). `status` is `trained` if `checkpoint_id` is set, else `pending`. A pending
  variant gets null metrics (C-Art. I.6). A trained variant gets `test_box_ap` and `test_mask_ap` from
  `metric_runs[id]` (default `[checkpoint_id]`). A metric is null when the checkpoint has no such head
  (`det_only` → mask null, `seg_only` → box null). `test_miou` comes from `miou[id]` if listed, else null (E5).
- **Classes.** From `names_from` `categories`, sorted by id. `instances` = annotation count per category in
  `rank_from`. `frequency_rank` = 1 + position by (−instances, id). `reviewed_fraction: null` (E7).
- **Meta.** `generated_at` = UTC now, second precision, `Z`. `generator_version` = `GENERATOR_VERSION`. It never
  starts with "FIXTURE", and a test asserts that. `thesis_repo_commit` from `git -C <repo> rev-parse HEAD` with a 5 s
  timeout, `null` on any failure (F9).

### 6.4 CLI

```
export_site_data.py [--repo PATH] [--out data/site_data.json] [--allow-partial]
export_site_data.py --check [--out data/site_data.json]     # validate only; no thesis repo needed (FR-007)
```

Exit codes: 0 written or valid; 1 an `ExportError` (one line per problem, each naming the file); 2 bad arguments.
`--check` also refuses fixture data (`generator_version` starting "FIXTURE"), like the frontend loader does.

### 6.5 CI

`pnpm check:backend` gains `uv run --directory backend python ../scripts/export_site_data.py --check`. It runs only
after phase D has committed a real `data/site_data.json`. Before that it would fail on every machine. The 006/010
reconciliation note says a production `pnpm build` plus `check-no-fixture` joins `pnpm check` once real data
exists. That is task T040, and it is Rolf's call because it makes every `pnpm check` a full production build (2–3
minutes more).

## 7. Constitution check

| Article | How this plan complies |
|---|---|
| I.1 numbers from the export | The exporter is the only writer of `data/site_data.json`. Published values pass through `published_results.yaml`, and each is checked against a verbatim line of the thesis repo. |
| I.2 provenance | Every Metric has runs, split, n, file, mtime and (new) GT file. Rows have runs and control. The export date is `generated_at`. |
| I.3 test vs val | `split` is taken from the source: sidecars say `test`, RUNS deltas are `val` (F7). Never guessed. |
| I.4 TTA apart | `tta` is its own object with `tta: true` on every metric. |
| I.5 no-difference and dropped | The reading rule plus the cross-check against the thesis's own verdicts; DAPFT as `dropped` with evidence. |
| I.6 pending | Pending variants have null metrics. |
| I.7 params next to benchmarks | `ours_params_m` and `best_published.params_m` are required. |
| I.8 no invented facts | `what_changed` and `component` are never filled by the script; the export fails until Rolf writes them. |
| IV.1 read-only | `files.py` opens with `"r"`/`"rb"` only; `git rev-parse` is read-only; a test scans the package for write modes and for any path outside `--out`. |
| IV.9 class names | From `categories`. |
| VII simplicity | One script, two YAML files, two small dependencies. |

## 8. Requirement and scenario mapping

| Item | Where | Tests |
|---|---|---|
| US1 AS1 writes a valid file | `write.py` | `test_determinism::test_valid_against_schema`, `test_real_repo` |
| US1 AS2 missing or malformed → non-zero, names file, no partial file | `files.py`, `write.py` | `test_failures::*` (missing seed, bad JSON, changed header row, missing row, missing quote); old file unchanged byte for byte |
| US1 AS3 deterministic | `metric.py`, `write.py` | `test_determinism::test_two_runs_equal_except_generated_at` |
| US2 AS1 provenance | `metric.py` | `test_headline::test_provenance_fields`, a walk over every Metric in the output |
| US2 AS2 B0 mean, sd, per seed | `tables/headline.py` | `test_headline::test_b0_mean_sd` (0.6453 / 0.6380 at 4 dp; FR-006) |
| US3 typed data, build fails on invalid | existing frontend loader; regenerated types | `gen-site-data-types --check`, `fixture-valid.test.ts`, `loader-failure.test.ts` (already in `pnpm check`) |
| Edge: seed missing, `--allow-partial` | `metric.py` | `test_failures::test_missing_seed_fails`, `test_allow_partial_records_n2` |
| Edge: units | `tables/benchmarks.py` | `test_benchmarks::test_units_kept` |
| Edge: n = 1, \|Δ\| < 0.03 | `tables/config_changes.py` | `test_config_changes::test_ndd_rule`, `test_mixed_row_fails`, `test_verdict_cross_check` |
| Edge: DAPFT dropped | `tables/config_changes.py` | `test_config_changes::test_dropped_with_evidence` |
| Edge: pending variant | `tables/variants.py` | `test_variants::test_pending_has_no_metrics` |
| FR-001 CLI | `export_site_data.py` | `test_check_mode::test_defaults_from_env` |
| FR-002 tables | `tables/*` | one test file per table |
| FR-004 explicit locators | `markdown.py` | `test_config_changes::test_header_change_fails` |
| FR-005 meta | `meta.py` | `test_determinism::test_commit_null_when_git_fails` |
| FR-006 tests | `scripts/tests/` | as listed |
| FR-007 `--check` | `export_site_data.py` | `test_check_mode::*`; in `pnpm check:backend` |
| SC-001 traceable numbers | `frontend/scripts/check-traceable-numbers.mjs` | runs on the `.next-e2e` build: every number shaped like a metric (`0.dddd`, `dd.dd`) in built HTML must equal some Metric value in the fixture at the precision shown (T041) |
| SC-002 < 10 s | — | `test_real_repo::test_under_10_s` |
| SC-003 Handoff §2 | `tables/headline.py` | `test_real_repo::test_headline_matches_handoff` (values read from the thesis's `WEBSITE_HANDOFF_SEABED_LENS.md` table, not typed into the test) |

## 9. Changes to other files (phase A, after approval)

- `contracts/site-data.schema.json` → 1.1.0 (section 5).
- `spec.md`: FR-002 `dataset` "later" (E8); the two open questions answered (E4, E8); FR-002 notes that published
  values come through `published_results.yaml` (E2); new edge case "GT file recorded on every metric" (E3).
- `frontend/lib/site-data/types.generated.ts` regenerated; `frontend/tests/fixtures/site_data.fixture.json` gains the
  new required fields (`schema_version` "1.1.0", `config_changes_rule`, row `runs`/`control`/`delta_unit`,
  `best_published.source`, `ground_truth` on sources). Fixture values stay obviously fake.
- `backend/pyproject.toml`: `jsonschema`, `pyyaml`; `testpaths = ["tests", "../scripts/tests"]`.
- `package.json`: `export:site-data`, `check:site-data-export`; `check:backend` gains the `--check` run (after
  phase D) and `ruff` over `../scripts`.

## 10. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | The thesis's Markdown keeps changing (`SOTA_COMPARISON_2026-09-22.md` was edited 2026-11-27). | Quotes and header checks fail loudly; fixing means editing a YAML line, reviewed by Rolf. |
| R2 | RUOD seed-1 results land after the export. | Re-run the export; the sources file gets one line per new run. The page then shows n = 2. |
| R3 | `jsonschema` and ajv disagree on a keyword. | Both validate the fixture and the real file in `pnpm check`. |
| R4 | The 0.03 rule and the thesis's verdict disagree on a row. | The export fails and shows both (section 6.3). The rule is never bent to fit. |

## 11. Phases

| Phase | Content | Thesis repo | Needed for the demo |
|---|---|---|---|
| 0 | Gates: E1–E9 answered; `what_changed`/`component` written; `SEABEDNET_REPO` absolute | — | yes |
| A | Schema 1.1.0, spec edits, regenerated types, fixture | no | yes |
| B | Exporter core and tables, tests first (synthetic repo) | no | yes |
| C | Sources and published YAML; real-repo run and integration test | yes (read) | yes |
| D | Commit the real `data/site_data.json`; `--check` in `pnpm check`; production build check | no | yes |
| E | SC-001 traceable-numbers check | no | no (before 006 ships) |
