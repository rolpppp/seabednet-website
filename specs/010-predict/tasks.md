# 010 — Predict: tasks

**Feature:** 010-predict · **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) (approved 2026-11-24) ·
**Written:** 2026-11-24

## Inputs

- `.specify/memory/constitution.md` (overrides everything), `docs/design-system.md` v5 (cited as "DS §n"), spec, plan.
- For the shared data loader: 006's [plan](../006-results/plan.md) §4–§5 and [tasks](../006-results/tasks.md).
- Settled in plan §10: the contract changes in plan §4 are approved; 010 builds 006's shared loader if 006 hasn't;
  only the six predict variants carry `menu_order` (plan §4.1).
- `frontend/AGENTS.md`: this Next.js differs from older versions. Before any task that touches routing, layouts,
  fonts, metadata, redirects, rewrites or `next.config.ts`, read the matching guide in
  `frontend/node_modules/next/dist/docs/`.

## Conventions

- Format: `- [ ] Tnnn [P] <imperative description> — files: <paths> — satisfies: <ids>`.
- `[P]`: touches no file another unfinished task in its phase touches, and has no ordering dependency inside the
  phase. Tasks without `[P]` run in the listed order.
- Paths are relative to the repo root.
- Test first: a "Write failing test" task comes before the task that makes it pass. Run it and see it fail for the
  right reason before implementing.
- Tags: **(network)** needs internet. **(Rolf)** needs Rolf. **(conditional)** runs only if the preceding check fails.
- No colour, radius, shadow, duration or metric literal outside `frontend/app/globals.css` (C-Art. I, II). Take values
  from DS v5; never invent them. UI strings live in `frontend/lib/predict/copy.ts` with the spec's exact wording.
- No git write commands (CLAUDE.md §1). Each phase ends with `pnpm check` green and its own hand-over block.
- If a task shows the spec or plan is wrong, stop and report. Don't change them to fit the code.

## Gates (Rolf)

- **G1** Constitution amended: Art. II.1 names DS v5; Art. VIII.1 says an upload is deleted as soon as the result is
  sent. Before phase A.
- **G2** The About work (007) in the working tree is committed. Before phase B (R6).
- **G3** `HANDOFF.local.md` entries 1–5 committed, so phase A starts from a clean tree.

## Phase 0 — Prerequisites

- [x] T001 Confirm G1–G3: read Art. II.1 and VIII.1 for the new wording; `git status --short` shows no changes. If a
  gate is open, stop and report — files: none — satisfies: gates
- [x] T002 Run `pnpm check` on the baseline and record the counts (unit, Playwright, backend) here under "Notes" —
  files: `specs/010-predict/tasks.md` — satisfies: plan §9
- [x] T003 Read the Next guides for route groups and layouts, `redirects`, `rewrites`, `next/font/google`, metadata and
  static rendering (`dynamic`). Record under "Notes" anything that differs from plan §2 and §6.1, including whether
  `rewrites()` is read at build or at start. If a difference changes the plan, stop and report — files:
  `specs/010-predict/tasks.md` — satisfies: `frontend/AGENTS.md`, plan §2

## Phase A — Contracts and registry (documents only)

- [x] T004 [P] Add to `variants.items.properties` in the 002 schema, none required, `additionalProperties: false`
  kept: `group` (string | null), `description` (string), `draws_boxes` and `draws_masks` (boolean), `test_miou`
  (`$ref` MetricOrNull), `menu_order` (integer ≥ 1 | null, with the plan §4.1 description) — files:
  `specs/002-site-data/contracts/site-data.schema.json` — satisfies: plan §4.1, FR-012, FR-013
- [x] T005 [P] In the 002 spec, extend the `variants` line with the new fields: copied from `backend/variants.yaml`;
  `test_miou` exported the same way as `test_box_ap` and `test_mask_ap`; `menu_order` only for the six predict
  variants — files: `specs/002-site-data/spec.md` — satisfies: plan §4.1
- [x] T006 [P] Write contract v2 per plan §4.2: version line and a short changelog; `GET /variants` with `draws_boxes`,
  `draws_masks`, `status`, `loaded`; empty `masks` for `det_only` and empty `detections` for `seg_only`; the resize
  statement marked "to be confirmed against the evaluation pipeline in 003's plan"; retention (deleted when the
  response is sent; no `files` links in v1, `/jobs/{id}/files/*` marked later); score floor 0.05 and "the client
  decides"; `503 not_ready`; `POST /compare` kept but marked unused by 010 — files:
  `specs/003-inference-service/contracts/api.md` — satisfies: FR-005, FR-013, FR-015, FR-016, plan §4.2
- [x] T007 [P] In the 003 spec, match contract v2: the retention edge case, SC-004 and the retention open question
  become "deleted as soon as the response is sent"; FR-002's registry fields gain `group`, `menu_order`,
  `description`, `draws_boxes`, `draws_masks`; the six ids; a `503 not_ready` edge case — files:
  `specs/003-inference-service/spec.md` — satisfies: FR-016, plan §4.2–4.3
- [x] T008 [P] Create the registry with the six variants from the spec's Key entities table (exact names, groups and
  descriptions; `menu_order` 1–6 in table order; draw flags; `checkpoint_id: null`). A header comment says it is the
  single registry, read by 002's exporter and 003's service. `what_changed` and `component` (required by 002's schema)
  are left as `# TODO(Rolf)` comments, not invented — files: `backend/variants.yaml` — satisfies: plan §4.3, FR-013,
  C-Art. IV.6
- [x] T009 Cross-check ids, names and draw flags across the spec, schema, contract and registry; record the result
  under "Notes" — files: `specs/010-predict/tasks.md` — satisfies: FR-013

## Phase B — DS v5 across the site (after G2; parallel with C and D)

- [x] T010 Write failing token tests: DS v5 §6–§7 palette (light; navy for `.side` and dark; well and chrome), radii
  7/9/12/14/18, the six shadows, motion tokens and the keyframe names of §12, `.force-light` keeps light values, no
  `--font-serif`, no `.ws` — files: `frontend/tests/unit/tokens.test.ts` — satisfies: FR-019, FR-022, SC-006, C-Art. II
- [x] T011 Write failing theme tests: drop the workspace cases; `/` has the same background in light and dark; reading
  pages turn navy in dark — files: `frontend/tests/e2e/theme.spec.ts` — satisfies: FR-022
- [x] T012 Rewrite `globals.css` per plan §6.2: raw palette, semantic layer, `.side` and dark, `.force-light`, class
  colours, radii, shadows, type utilities, `.num`, motion tokens and keyframes as `animate-*`, stagger variables,
  reduced-motion additions; remove `.ws`, `text-display`, `--font-serif` and the Inter feature settings — files:
  `frontend/app/globals.css` — satisfies: FR-019, FR-022, SC-006, DS §5–§8, §12, §15
- [x] T013 Write failing font tests: Host Grotesk and JetBrains Mono served from the app origin, no Inter or Source
  Serif; tabular figures (a `.num` "111111" and "888888" render at the same width) — files:
  `frontend/tests/e2e/fonts-network.spec.ts` — satisfies: R2, C-Art. III
- [x] T014 (network) Switch the root layout to `next/font/google` `Host_Grotesk` (variable, 300–800) and
  `JetBrains_Mono` (400) as CSS variables; remove Inter and Source Serif; delete the Inter files — files:
  `frontend/app/layout.tsx`, `frontend/app/fonts/InterVariable.woff2`, `frontend/app/fonts/Inter-LICENSE.txt` —
  satisfies: plan §2, DS §5
- [x] T015 (conditional, Rolf) If the tabular-figures test fails, stop and propose the fallback (JetBrains Mono for the
  count only, with a DS note) to Rolf — files: none until approved — satisfies: R2
- [x] T016 [P] Add ESLint guards: `backdrop-filter`/`backdrop-blur` banned in `app/` and `components/`; `*-cue`
  classes banned in `components/predict/overlay-*`. Test with ESLint's Node API on in-memory code — files:
  `frontend/eslint.config.mjs`, `frontend/tests/unit/eslint-guards.test.ts` — satisfies: C-Art. II, DS §15
- [x] T017 Write failing nav and route tests: `NAV_ITEMS` Results, About; end items GitHub, Thesis; wordmark → `/`;
  `routes.ts` drops `/try` and `/lab`; new `predict-routes.spec.ts`: `/` 200 with one h1 "SeaBed-Net", `/try` 308 →
  `/`, `/lab` 404, `/explore` 200 and not in the nav — files: `frontend/tests/unit/nav.test.ts`,
  `frontend/tests/e2e/shell.spec.ts`, `frontend/tests/e2e/routes.ts`, `frontend/tests/e2e/predict-routes.spec.ts` —
  satisfies: FR-001
- [x] T018 Update the nav items and restyle the shell to v5 (DS §9.13) — files: `frontend/lib/site.ts`,
  `frontend/components/layout/{site-nav,nav-links,site-footer,reading-layout,page-title,lens-mark,shell}.tsx` —
  satisfies: FR-001, C-Art. II
- [x] T019 Move `/`: create `(predict)/layout.tsx` (children only, `.force-light` wrapper) and a static placeholder
  `(predict)/page.tsx` (navy sidebar with the h1; phase E fills it); delete `(reading)/page.tsx`, `(workspace)/` and
  `workspace-layout.tsx`; add the `/try` → `/` permanent redirect — files: `frontend/app/(predict)/layout.tsx`,
  `frontend/app/(predict)/page.tsx`, `frontend/app/(reading)/page.tsx`, `frontend/app/(workspace)/layout.tsx`,
  `frontend/app/(workspace)/try/page.tsx`, `frontend/app/(workspace)/lab/page.tsx`,
  `frontend/components/layout/workspace-layout.tsx`, `frontend/next.config.ts` — satisfies: FR-001, FR-022, plan §6.1
- [x] T020 [P] Restyle the UI primitives to v5 radii, colours and type; update only the assertions that check v4 values
  — files: `frontend/components/ui/{button,badge,table,tabs,collapsible,popover,input,slider,switch}.tsx`,
  `frontend/tests/unit/badge-table.test.tsx` — satisfies: C-Art. II
- [x] T021 [P] Restyle the media components' visual values (well, radius, shadow, captions; the controlled swipe is
  T061) — files: `frontend/components/media/image-well.tsx`, `frontend/components/media/swipe-compare.tsx` —
  satisfies: DS §9.11, §9.14
- [x] T022 [P] Restyle the research components (sans only) — files: `frontend/components/research/*.tsx`,
  `frontend/tests/unit/research.test.tsx`, `frontend/tests/unit/footnote.test.tsx` — satisfies: C-Art. II
- [x] T023 Restyle About to v5 type and colours; `about.spec.ts` stays green — files:
  `frontend/components/about/*.tsx`, `frontend/app/(reading)/about/page.tsx` — satisfies: C-Art. II, R6
- [ ] T024 [P] Drop `uploadRetentionHours`; `.env.example` loses `UPLOAD_RETENTION_HOURS` and says `API_BASE_URL` is
  reached through the `/api/v1` proxy — files: `frontend/lib/env.ts`, `.env.example`,
  `frontend/tests/unit/env-example.test.ts` — satisfies: FR-016
- [x] T025 Update the reference page to v5 (tokens, type scale, components) — files:
  `frontend/app/(reading)/design/page.dev.tsx`, `frontend/tests/e2e/design.spec.ts` — satisfies: C-Art. II
- [x] T026 Update the route lists in the shared specs (no `/try`, `/lab`; `/` is the placeholder) — files:
  `frontend/tests/e2e/{a11y,budget,motion-focus}.spec.ts` — satisfies: SC-003, SC-005
- [ ] T027 `pnpm check` green; hand-over for phase B — files: none — satisfies: plan §9

## Phase C — Site data (after A; parallel with B and D)

- [ ] T028 If 006 phase 1 isn't done, do 006 T003–T005, T007–T010, T013–T020 and T028–T029 here exactly as written,
  with one change: until 006 T012 exists, `load.ts` validates the schema and the fixture rule only, and 006 T012 adds
  the `assertResultsData` call (and U-10's guard half). Tick them in 006's tasks with "(done in 010)". If 006 did them,
  check they exist and skip — files: per 006 — satisfies: FR-012, C-Art. I.1, plan §6.3
- [x] T029 Regenerate the site-data types after T004; the drift check passes — files:
  `frontend/lib/site-data/types.generated.ts` — satisfies: plan §4.1
- [x] T030 Extend the fixture: the six predict variants (all `trained`, `menu_order` 1–6, draw flags per Key entities;
  `det_only` with null `test_mask_ap` and `test_miou`; `seg_only` with null `test_box_ap`; one other variant with a
  null `test_miou` to exercise `.ph`); `classes` include the mock's class names with frequency ranks; 006's fixture
  markers on everything — files: `frontend/tests/fixtures/site_data.fixture.json` — satisfies: FR-012, FR-013
- [x] T031 Write failing tests for the model loader: keeps variants with `menu_order`, sorted; excludes progression
  variants; maps `MetricRef` (path, value, runs, split, n); class → rank map; build error naming the JSON path when
  `b0` or `cnn_only` is missing — files: `frontend/tests/unit/predict-models.test.ts` — satisfies: FR-012, FR-013,
  plan §6.3
- [x] T032 Implement the model types and loader (`import "server-only"`) — files: `frontend/lib/predict/types.ts`,
  `frontend/lib/predict/models.server.ts` — satisfies: FR-012, FR-013
- [ ] T033 `pnpm check` green; hand-over for phase C — files: none — satisfies: plan §9

## Phase D — Mock API and client (after A; parallel with B and C)

- [x] T034 Add the contract v2 types (variant status, job, `PredictionResult`, `Detection`, `Mask`, error kinds),
  citing the contract version. After T032, which creates the file — files: `frontend/lib/predict/types.ts` —
  satisfies: FR-005
- [x] T035 [P] Create canned results per variant: invented blob and star shapes in the 640 × 480 frame using the
  visual reference's four class names; scores on both sides of 50 %; variants differ (missing finds, shifted scores)
  so Compare has differences; `det_only` has `masks: []`, `seg_only` has `detections: []`; a separate all-unsure
  result; each file carries `"_marker": "MOCK-API-DO-NOT-SHIP"`, which the mock strips — files:
  `frontend/tests/fixtures/mock-results/*.json` — satisfies: FR-017, US2.5, US2.7, US3.3, US4.4
- [x] T036 Write failing mock tests on an ephemeral port: health; six variants; `POST /predict` → 202 → polls → done;
  `MOCK_DELAY_MS`; `busy.jpg` → 429; `fail.jpg` → failed job; `slow.jpg` → 11 s; `unsure.jpg` → all-unsure result;
  wrong type → 415 and over 10 MB → 413 with plain messages — files: `frontend/tests/unit/mock-api.test.ts` —
  satisfies: FR-015, FR-017
- [x] T037 Implement the mock with `node:http` (port from `MOCK_API_PORT`, default 8001; multipart via the built-in
  `Request.formData()`); it stores nothing — files: `frontend/scripts/mock-api.mjs` — satisfies: FR-017, plan §6.4
- [x] T038 Add `mock:api`; Playwright starts the mock (`MOCK_DELAY_MS=300`) beside the app; `build:e2e` sets
  `API_BASE_URL` to the mock — files: `frontend/package.json`, `frontend/playwright.config.ts` — satisfies: FR-017
- [x] T039 Write failing config test: with `API_BASE_URL` set, `/api/v1/:path*` rewrites to it; unset, there is no
  rewrite — files: `frontend/tests/unit/next-config.test.ts` — satisfies: FR-005, FR-017, C-Art. III
- [x] T040 Add the rewrite, following T003's note on when it is read — files: `frontend/next.config.ts` — satisfies:
  FR-005, FR-017
- [x] T041 Write failing client tests with a fake `fetch` and fake timers: variants ok and failing; 200 done; 202 →
  polls every 500 ms → done with `onProgress`; abort stops polling; 429 → busy with the API's message; 413/415; network
  error → unreachable; failed job; 503 not_ready — files: `frontend/tests/unit/predict-api.test.ts` — satisfies:
  FR-005, FR-014, FR-015
- [x] T042 Implement the client — files: `frontend/lib/predict/api.ts` — satisfies: FR-005, FR-014, FR-015
- [x] T043 Extend the leak check: fail on `MOCK-API-DO-NOT-SHIP` or `mock-api` in build output and on references to
  `scripts/mock-api` or `tests/fixtures/mock-results` from `app/`, `components/` or `lib/`; extend its test — files:
  `frontend/scripts/check-no-fixture.mjs`, `frontend/tests/unit/check-no-fixture.test.ts` — satisfies: FR-017,
  C-Art. IV.7
- [x] T044 `pnpm check` green; hand-over for phase D — files: none — satisfies: plan §9

## Phase E — Single-model page (after B, C, D)

Logic, test first:

- [x] T045 [P] Write failing tests, then implement `validateFile` and `formatSize` — files:
  `frontend/tests/unit/predict-file.test.ts`, `frontend/lib/predict/file.ts` — satisfies: FR-004, US1.3–1.4
- [x] T046 [P] Write failing tests, then implement finds and copy: masks only when the model draws masks (detections
  never read); boxes for Detection-only; shoelace area; unsure split at 0.5 inclusive; per-class numbering; kinds
  sentence and "Nothing it was sure about."; a plural for every fixture class name; boxes caption ("1 box", only when
  both are drawn); row notes — files: `frontend/tests/unit/predict-finds.test.ts`, `frontend/lib/predict/config.ts`,
  `frontend/lib/predict/copy.ts`, `frontend/lib/predict/finds.ts` — satisfies: FR-007, FR-008, FR-009, C-Art. IV.5,
  IV.9, R8
- [x] T047 [P] Write failing tests, then implement geometry: contained rectangle for 4:3, 16:9 and portrait; frame →
  photo mapping; corner brackets; polygon → path; label placement and flips — files:
  `frontend/tests/unit/predict-geometry.test.ts`, `frontend/lib/predict/geometry.ts` — satisfies: FR-006, R1
- [x] T048 [P] Write failing tests, then implement class colours (rank → index, wrap past 20, unknown class) — files:
  `frontend/tests/unit/predict-colours.test.ts`, `frontend/lib/predict/colours.ts` — satisfies: DS §8, C-Art. IV.9
- [x] T049 Write failing tests, then implement the reducer and selectors for single mode (every rule in plan §6.5;
  Compare rules come in T062) — files: `frontend/tests/unit/predict-state.test.ts`, `frontend/lib/predict/state.ts` —
  satisfies: FR-003, FR-005, FR-008, edge cases

Page, test first:

- [x] T050 Write the failing e2e suites against the mock (test photos are generated at run time, including a 16:9 one
  and an 11 MB one): `predict-first-visit` (US1.1–1.5, SC-001 desktop), `predict-single` (US2.1–2.7; US2.5 counts
  requests; FR-006 outline box inside the photo rectangle on the 16:9 photo), `predict-models` (US3.1–3.4; 3.4 via
  `page.route` on `/variants`), `predict-sidebar` (US6; every `data-metric` resolves; `.ph` for nulls),
  `predict-errors` (429, failed job, wrong type, too large, unreachable, new photo after a result, model change during
  a run, "not connected" when `/variants` fails, no cookies) — files: `frontend/tests/e2e/predict-*.spec.ts` —
  satisfies: US1–US3, US6, FR-004–FR-017, edge cases
- [x] T051 Write failing component tests for `StepList`, `LayerToggles`, `ModelMenu` and `ResultList` — files:
  `frontend/tests/unit/predict-components.test.tsx` — satisfies: FR-003, FR-018, US2.4, US2.6, US3.1, US3.4
- [x] T052 [P] Build the step list and layer toggles — files: `frontend/components/predict/step-list.tsx`,
  `frontend/components/predict/layer-toggles.tsx` — satisfies: FR-003, US2.6
- [x] T053 [P] Build the picker and menu (radio group, arrow keys, Escape returns focus, "Pending ablation") — files:
  `frontend/components/predict/model-picker.tsx`, `frontend/components/predict/model-menu.tsx` — satisfies: US3.1,
  US3.4, FR-018
- [x] T054 [P] Build the sidebar (`SidebarHead`, `SidebarAbout`; metric line through `<Num>`; byline; links) — files:
  `frontend/components/predict/sidebar.tsx` — satisfies: FR-002, FR-012, US6
- [x] T055 [P] Build the well and file row (drop zone label and input, drag states, dim while running, status with
  elapsed and estimate after 10 s, `role="img"` description) — files:
  `frontend/components/predict/image-well-predict.tsx`, `frontend/components/predict/file-row.tsx` — satisfies:
  FR-004, FR-014, US1.2, US1.5, US2.1–2.2
- [x] T056 [P] Build the overlays (plan §6.7, staggered with `--i`) — files:
  `frontend/components/predict/overlay-layer.tsx`, `frontend/components/predict/overlay-labels.tsx` — satisfies:
  FR-006, FR-009, FR-019, US2.3–2.4
- [x] T057 [P] Build the Predict button, problem message and skeleton — files:
  `frontend/components/predict/predict-button.tsx`, `frontend/components/predict/problem-message.tsx`,
  `frontend/components/predict/result-skeleton.tsx` — satisfies: FR-014, FR-015
- [x] T058 Build the results (list; count, sentence, boxes caption, unsure toggle, note; Detection-only and
  Segmentation-only notes) — files: `frontend/components/predict/result-list.tsx`,
  `frontend/components/predict/result-single.tsx` — satisfies: US2.3, US2.5, US2.7, US3.3, FR-009
- [x] T059 Build the island and the page: reducer, effects (variants on mount, runs with abort and run id, object-URL
  cleanup, Escape), the head → main → foot grid, the no-JavaScript explanation; the page is static, loads the models
  and passes the sidebar parts; metadata per FR-021 — files: `frontend/components/predict/predict-app.tsx`,
  `frontend/app/(predict)/page.tsx` — satisfies: FR-001, FR-005, FR-017, FR-021, edge case "JavaScript off"
- [x] T060 Add the predict components to the reference page; measure `/` against the 150 KB budget and stop and
  report if it is over — files: `frontend/app/(reading)/design/page.dev.tsx`, `frontend/tests/e2e/design.spec.ts`,
  `frontend/tests/e2e/budget.spec.ts` — satisfies: SC-005, R4, C-Art. II
  (Over at 153.9 KB; Rolf 2026-11-27: `/` gets 160 KB, and only a route's own scripts count, router prefetches
  blocked. Measured: `/` 153.9, `/results` 144.6, `/about` 147.6 KB.)
- [x] T061 `pnpm check` green; hand-over for phase E — files: none — satisfies: plan §9

## Phase F — Compare

- [ ] T062 Write failing tests, then add the Compare reducer rules: mode change re-runs; both runs; one fails → the
  other is aborted and the message names the model; a pinned difference sets the divider to 100 or 0; each picker
  disables the other side's model — files: `frontend/tests/unit/predict-state.test.ts`,
  `frontend/lib/predict/state.ts` — satisfies: US4.1, US4.5, US4.6, edge cases
- [ ] T063 [P] Write failing tests, then implement matching: same class; IoU 0.49 no, 0.50 yes; mask IoU on the
  160 × 120 grid; a mask's bounding box against boxes; greedy one-to-one; unmatched order; sure finds only — files:
  `frontend/tests/unit/predict-match.test.ts`, `frontend/lib/predict/match.ts` — satisfies: FR-010
- [ ] T064 [P] Write failing tests, then give the swipe a controlled mode (`value`, `onValueChange`, keyboard,
  labelled range) — files: `frontend/tests/unit/swipe-compare.test.tsx`,
  `frontend/components/media/swipe-compare.tsx` — satisfies: US4.3, FR-018
- [ ] T065 Write the failing Compare e2e (US4.1–4.6 and one side failing) and a component test for the Compare results
  (counts, differences, "Both models found the same animals.", bold, Change colours, "—" against `.ph`, dash note,
  source line) — files: `frontend/tests/e2e/predict-compare.spec.ts`,
  `frontend/tests/unit/predict-compare.test.tsx` — satisfies: US4, FR-011
- [ ] T066 [P] Build the view switch — files: `frontend/components/predict/view-switch.tsx` — satisfies: US4.1, FR-018
- [ ] T067 [P] Build the Compare results — files: `frontend/components/predict/result-compare.tsx` — satisfies: FR-011,
  US4.4–4.5
- [ ] T068 Build the Compare well (`match.ts` loaded with `import()`) and wire Compare into the island — files:
  `frontend/components/predict/compare-well.tsx`, `frontend/components/predict/predict-app.tsx` — satisfies: US4.2–4.3,
  FR-005, R4
- [ ] T069 `pnpm check` green; hand-over for phase F — files: none — satisfies: plan §9

## Phase G — Phone, accessibility, motion, budget

- [ ] T070 Write the phone e2e at 375 and 320 px (order head → switch → well → file row → picker → Predict → results →
  foot; ≥ 44 px targets on touch; no sideways scroll; SC-001 phone in ≤ 3 actions), then fix the layout — files:
  `frontend/tests/e2e/predict-phone.spec.ts`, `frontend/app/globals.css`,
  `frontend/components/predict/predict-app.tsx` — satisfies: US5.1, FR-020, SC-001, SC-004
- [ ] T071 Drive `/` through the nine SC-003 states and run axe in each — files: `frontend/tests/e2e/a11y.spec.ts` —
  satisfies: SC-003, FR-018
- [ ] T072 Extend the motion and focus checks to `/`: reduced motion means no transform or blur and the trace shows
  its final state, at ≤ 120 ms; the focus ring uses the cue colour on navy and on the image — files:
  `frontend/tests/e2e/motion-focus.spec.ts` — satisfies: FR-019, FR-018
- [ ] T073 Check SC-002: a 100-find result injected with `page.route`; a toggle, the unsure filter and hover each
  repaint in < 100 ms — files: `frontend/tests/e2e/predict-perf.spec.ts` — satisfies: SC-002
- [ ] T074 Confirm `/` is in the budget check with Compare's chunk loaded lazily — files:
  `frontend/tests/e2e/budget.spec.ts` — satisfies: SC-005
- [ ] T075 (Rolf) Manual passes: keyboard only, VoiceOver, the outline trace in Safari (R3), a real phone — files:
  none — satisfies: C-Art. III.2
- [ ] T076 Update the 010 row in the roadmap; tick this file; `pnpm check` green from a clean install; final
  hand-over — files: `specs/README.md`, `specs/010-predict/tasks.md` — satisfies: plan §9
- [ ] T077 (Rolf, after 003's parity check passes) Point production `API_BASE_URL` at the real service; run the
  SC-007 usability check with 5 people — files: none — satisfies: SC-007, C-Art. IV.7

## Coverage

| Req | Tasks |
|---|---|
| FR-001 | T017–T019, T059 |
| FR-002 | T054 |
| FR-003 | T049, T051–T052 |
| FR-004 | T045, T050, T055 |
| FR-005 | T034, T039–T042, T049, T059, T068 |
| FR-006 | T047, T050, T056 |
| FR-007 | T046 |
| FR-008 | T046, T049, T050 |
| FR-009 | T046, T056, T058 |
| FR-010 | T063 |
| FR-011 | T065, T067 |
| FR-012 | T004, T028–T032, T054 |
| FR-013 | T004, T008, T030–T032, T053 |
| FR-014 | T041–T042, T055, T057 |
| FR-015 | T036, T041–T042, T057 |
| FR-016 | T006–T007, T024, T050 |
| FR-017 | T035–T040, T043, T050, T059 |
| FR-018 | T051, T053, T064, T066, T071–T072, T075 |
| FR-019 | T010, T012, T056, T072 |
| FR-020 | T059, T070 |
| FR-021 | T059 |
| FR-022 | T011–T012, T019 |
| SC-001 | T050, T070 |
| SC-002 | T073 |
| SC-003 | T071 |
| SC-004 | T070 |
| SC-005 | T060, T074 |
| SC-006 | T010, T012, every phase's `pnpm check` |
| SC-007 | T077 |

## Blocked on Rolf

- G1–G3 (above).
- `what_changed` and `component` for the six variants in `backend/variants.yaml` (T008).
- Checkpoint ids in `backend/variants.yaml`, as the checkpoints are uploaded.
- The tabular-figures fallback, only if T015 runs (R2).
- The resize rule, confirmed in 003's plan against the evaluation code (R1).
- The production `API_BASE_URL` and SC-007 (T077).

## Notes

(Filled in by T002, T003 and T009.)

**T001 (2026-11-25).** G1: constitution v1.2.0, Art. II.1 names DS v5, Art. VIII.1 deletes the upload as soon as the
result is sent. G2: About committed (`4bb26e6`). G3: `HANDOFF.local.md` retired; `git status --short` was clean.

**T002 baseline.** `pnpm check` green on the tree of `4bb26e6`: 67 unit (9 files); Playwright 109 passed, 18 skipped;
backend ruff clean, 2 pytest. `next` is 16.4.5 (upgraded from 16.4.3 for security advisories), not the 16.4.3 in plan §2.

**T003 Next guides** (`frontend/node_modules/next/dist/docs/`, Next 16.4.5):
- `export const dynamic` ('error' | 'force-static') is still supported because `cacheComponents` is not enabled in
  `next.config.ts`; with Cache Components it would be removed. Plan §2 says `dynamic = "error"` and §6.1 says
  `force-static`; both are valid. Use `"error"` (it fails the build on any request-time API, which is what we want).
- `rewrites()` is evaluated **at build**: production reads them from `routes-manifest.json`
  (`server/lib/router-utils/filesystem.js`); only `next dev` re-reads `next.config.ts`. So `API_BASE_URL` is fixed by
  the build: the e2e build must set it to the mock (`http://localhost:8001`), and the production build must be made
  with the final API address. Changing the address needs a rebuild. No plan change.
- `redirects()` with `permanent: true` returns 308. Fine for `/try` → `/`.
- Route groups: a group layout under the root layout is fine (one root layout, no full reload between groups).
- `next/font/google` has Host Grotesk (`wght` 300–800) and JetBrains Mono (`wght` 100–800). Fonts are downloaded at
  build, so builds need the network (tag those tasks **(network)**).
- Nothing here changes the plan.

**T009 cross-check.** Ids `b0, rgb_only, cnn_only, vit_only, det_only, seg_only`: names, groups, descriptions,
`menu_order` 1–6 and draw flags match across the spec's Key entities, `backend/variants.yaml` and contract v2
`GET /variants`; the schema has all six new fields. No mismatch.
- T006/T007 went slightly past the listed items so 003 doesn't contradict v2: the `step` list drops "Drawing overlay"
  (no server overlay in v1); 003 US1-2, FR-001, FR-008 and FR-009 now mark download files as later (005) and delete
  uploads when the response is sent. The `503` message in the contract is an example, not fixed copy.

**Phase B (2026-11-25).** Gate (`NEXT_DIST_DIR=.next-e2e pnpm check`) green: 175 unit (10 files); Playwright 102 passed,
19 skipped; ruff clean, 2 pytest. JS: `/` 144.6 KB, `/results` and `/about` 147.6 KB gzip, which leaves little room
under 150 KB for phase E's island (R4).
- T015 not needed: T013's tabular test passes with Host Grotesk, `.num` "111111" and "888888" both 58.5 px wide.
- T024 left open: the agent's permissions deny reading `.env.example`, so it can't be edited. Still to do:
  `UPLOAD_RETENTION_HOURS` and its comment removed from `.env.example`, a comment saying `API_BASE_URL` is reached
  through the `/api/v1` proxy, `uploadRetentionHours` dropped from `lib/env.ts`, `env-example.test.ts` expecting three
  names. T027 waits for it (the gate is green without it).
- `about.spec.ts`: two v4 assertions changed. The h1 font is Host Grotesk (was Source Serif 4), and the BibTeX block
  is checked against `--secondary`, which is `--subtle` in v5 (v4 mapped `--muted` to `--subtle`; v5 maps `--muted`
  to `--track`). Spec drift for Rolf: 007's spec US1-1 still says "h1 serif".
- DS 9.13 "a link whose target isn't public yet is left out": GitHub is dropped from the nav while `GITHUB_URL` is
  null (v4 showed "GitHub (link pending)"). `NavItem.href` is now always a string.
- `lib/cn.ts` (not in the task list) now uses `extendTailwindMerge` with the DS type, radius and shadow names.
  Plain `twMerge` read `text-small`, `text-lead` etc. as colours and dropped them whenever a `text-*` colour followed,
  so `cn()` was silently losing font sizes (a v4 bug too).
- Button: v5 has primary, well and text (DS 9.1); the v4 `secondary` variant became `well`. `size` only picks the text
  level's size (body or small).
- Choices DS v5 doesn't spell out, for Rolf's review: badge dots are `--text-3`, and `--notice-text` for Failed (v5 has
  no status colours); the wordmark glyph is drawn in the text colour (its v4 amber dot has no v5 token); below 720 px,
  h1 30 px and h2 22 px take the line heights of the scale's own 30 and 22 px steps (32 and 26), and count 34 px uses
  34; the switch's off track is `--text-3` so it reaches 3:1.
- `globals.css` also carries the DS 9.3/9.11/9.14 component values (picker ring, divider edge, drop-zone colours), the
  other durations DS 12 names (200, 260, 300, 320, 420, 560, 640 ms, 1.2 s, 1.8 s) and the result stagger offsets, so
  phase E needs no new literals. The spinner uses Tailwind's built-in `animate-spin` (DS 12 gives it no duration).
  `:root:has(.force-light)` keeps the document behind `/` light in dark mode too; `.on-image` maps the ring to `--cue`.
- `design.spec.ts`: the primary button and the predict well now have shadows (DS 7), and Tailwind's `shadow-none`
  computes to transparent layers, so the "no shadow" check accepts those. The input lost its colour transition so the
  focus check doesn't read it mid-transition.
- T026 needed no edits: `a11y`, `budget` and `motion-focus` read `routes.ts` (updated in T017) and name no `/try` or
  `/lab`.

**Phase C (2026-11-27).** Gate (`NEXT_DIST_DIR=.next-e2e pnpm check`) green: 223 unit (17 files); Playwright 102
passed, 19 skipped; ruff clean, 2 pytest. 006 T003–T005, T007–T010, T013–T016, T018–T020, T028–T029 done here and
ticked in 006 with "(done in 010)". `assertResultsData` (006 T012) is not called yet; `validate.ts` marks where it goes.
- T028 and T033 left open for the same reason as T024/T027: 006 T017's `.env.example` half (the three variables
  `SITE_DATA_PATH`, `SITE_DATA_ALLOW_FIXTURE`, `NEXT_DIST_DIR` with comments) can't be written, since the agent may not
  read or edit `.env*`. `build:e2e` and `test:e2e` exist; 006 T017 stays open. Adding the variables also needs
  `env-example.test.ts` to expect them (it lists exact names), so do it together with T024.
- `server-only` can't be resolved outside Next's bundler (it isn't an npm dependency; Next aliases it). So the
  read/parse/validate/refuse-fixture logic is `readSiteData()` in `validate.ts`, which `next.config.ts` (build phase)
  and `scripts/check-site-data.mjs` call; `load.ts` (`import "server-only"`) adds memoising and deep freezing and is the
  only entry for app code. Vitest aliases `server-only` to Next's empty module.
- `lib/site-data` imports carry the `.ts` extension so Node's type stripping runs them from `scripts/*.mjs`;
  `tsconfig.json` gained `allowImportingTsExtensions` (allowed with `noEmit`).
- Ajv 2020 `strict: true` compiles the 002 schema as is (union types with `null` are allowed by strict mode).
- New file not in 006's list: `lib/site-data/metric-paths.ts` (`MetricPath`, `NumberPath` derived from the generated
  types, and `resolvePath()` for the trace test). `<Num>` takes `{ m, path }`, `{ value, field }` or
  `{ derived: "rule", value }`; the last writes `data-derived` instead of `data-metric`. The rule's value is passed in,
  since `config.ts` (006 T006) doesn't exist yet.
- B-09 lives in `tests/unit/check-site-data.test.ts` (runs `next build` with `SITE_DATA_PATH=/nonexistent` into
  `.next-b09`, expects non-zero, the message, and no folder), with the `check:site-data` exit-code cases.
- `check-no-fixture` skips `<distDir>/cache` (build cache, not served). App code never spells out the fixture marker;
  the loader detects a fixture by `generator_version` starting "FIXTURE".
- Formatting choices for Rolf (006 Q1 still open): a delta that rounds to zero prints "0.0000" without a sign;
  half-up rounds halves away from zero; a date is the date as written in the string (no time-zone conversion);
  params print as "352 M" with a plain space.
- Fixture class names are lower case ("sea cucumber", "brittle star", "sea anemone", "crab"); T035's canned results
  must use the same spelling for the colour lookup. Variants are listed out of menu order so the sort is tested.
- Watch for 006/phase E: T020 puts `check-no-fixture` against `.next-e2e` in the gate. It is clean now because no page
  reads the data yet. Once `/` or `/results` renders fixture values (run names `FIXTURE_…`), `.next-e2e` will contain
  the markers, as 006 T062(a) expects, and the gate will fail. Rolf needs to decide then whether the gate keeps only
  the source half of the check for the e2e build.

**Phase D (2026-11-27).** Gate (`NEXT_DIST_DIR=.next-e2e pnpm check`) green: 269 unit (20 files); Playwright 102
passed, 19 skipped; ruff clean, 2 pytest. The e2e run now starts the mock beside the app, and a smoke run through
`next start` showed `/api/v1/*` reaching it (multipart included).
- T036 says "wrong type → 415"; contract v2 has no 415 and lists `400 invalid_image`, so the mock answers 400 (the
  contract wins). The client maps both 400 and 415 to `invalid`. If 415 is wanted, the contract changes first.
- Error kinds: `busy` 429, `invalid` 400/415, `too_large` 413, `not_ready` 503, `unreachable` (no answer), `failed`
  (anything else, a `failed` job, a job gone with 404, `409 variant_pending`). `ApiError.apiMessage` is the API's
  message or null; phase E's `copy.ts` supplies the page's own text for null. An abort rejects with the signal's
  reason (an `AbortError`), never an `ApiError`.
- `onProgress` is called once with `{ elapsedMs: 0, estimateMs }` from the 202, then after each poll that isn't final.
- The rewrite is `/api/v1/:path*` → `${API_BASE_URL}/api/v1/:path*` (trailing slashes dropped): `API_BASE_URL` is the
  API's origin, as in 003's spec (`http://127.0.0.1:8000`). Blank or unset gives no rewrite.
- Mock details not fixed by the plan: every variant is `trained` and `loaded`; an unknown variant id gets
  `409 variant_pending`; `original_width`/`original_height` come from the PNG or JPEG header (640 × 480 if it can't
  be read); `tta` is echoed; jobs read `queued` for the first 10 % of their time, then `running` with a `step`; a job
  is deleted once `done` or `failed` has been sent (later polls 404), and unpolled jobs after 5 minutes. 10 MB is
  10 × 1024 × 1024 bytes; T045's `validateFile` should use the same limit.
- Canned results were generated once by a scratch script (not committed): polygons, a COCO compressed RLE and an
  `area` from the same rasterisation, counts that match the lists. B0 has 7 sure masks ("3 sea cucumbers, 2 brittle
  stars, 1 sea anemone and 1 crab.") and 8 sure boxes, with unsure finds on both layers; the other variants miss
  finds, gain one (CNN-only's extra crab) or shift scores and positions. `unsure.json` is served for `unsure.jpg`
  under any variant, with the variant's missing layer emptied.
- Playwright reuses a running mock outside CI, like the app servers. A local `pnpm mock:api` (1600 ms) left running
  makes e2e jobs slower than the 300 ms the suite starts it with.
- For Rolf (not changed here): `next.config.ts` still maps `API_BASE_URL` into client code through `env` (001 R14).
  The client now only calls `/api/v1`, so that mapping could go with T024.

**Phase E (2026-11-27).** Not green: everything passes except the JS budget (R4), so T060 and T061 stay open.
`NEXT_DIST_DIR=.next-e2e pnpm check`: 354 unit (26 files); Playwright 134 passed, 3 failed (the three budget tests),
19 skipped; ruff clean, 2 pytest. All 40 predict e2e tests pass.
- **Budget (decision for Rolf).** `/` ships 157,636 B gzip against the 153,600 B cap (over by 3.9 KB). The shared base
  is about 144.6 KB (phase B), and the island adds about 9.3 KB; to fit, it would need to be about 5.4 KB, which means
  cutting features. Result parts (overlays, labels, toggles, results) and the model menu are loaded with `lazy()` and
  fetched when a photo is accepted or the picker is hovered or focused (plan R4). That saved only about 1.4 KB
  (159,117 → 157,636 B); undo it if the saving isn't worth the extra file. `/results` and `/about` now measure
  160,706 B, but their own JS is unchanged (147.6 KB): their nav link to `/` prefetches the island chunk, and
  `budget.spec.ts` counts every script loaded before network idle. Options: raise the cap for `/`, count only the
  route's own scripts, or cut features.
- **`check-no-fixture` (pending Rolf's approval).** `/` now renders fixture values, so `.next-e2e` contains `FIXTURE_`
  run names (006 T062(a) expects this). The script no longer scans the folder of the e2e build (`.next-e2e`); it
  still scans `public/` and `out/` and still runs the source check. A real build (`.next` or any other folder) is
  scanned in full. New `outputDirsFor()` and its tests are in `check-no-fixture.test.ts`.
- `playwright.config.ts`: the dev web server (port 3100) now gets `SITE_DATA_PATH` and `SITE_DATA_ALLOW_FIXTURE`, as
  `build:e2e` does. `/` reads site data on every dev request, and without them the dev server failed to start.
- Selectable models: site status `trained` and API status `trained`. `loaded` is ignored (contract v2 loads
  checkpoints on demand), unlike plan §6.5's "loaded".
- Scores print as "0.612 box AP" (`<Num fmt="prose3">`), not the mock's "63.9" (006 Q1 is still open). The headline
  score is box AP, or mask AP for a model that draws no boxes. `MetricRef` carries `unit`, and `<Num>`'s `m` takes
  `Pick<Metric, "value" | "unit">`.
- Hovering a row or a find dims the others instantly (DS 12: linking, toggles and unsure finds are instant), not over
  plan §6.7's 220 ms. Hidden layers stay mounted with `invisible`, so a toggle shows them without replaying the trace;
  unsure finds don't animate in.
- Area is the polygon's shoelace area over 640 × 480. Labels: the top 3 sure finds, plus the active one. They flip
  below the find near the top edge and anchor right past 62 % of the width.
- New token `--ds-raise-rest` (`shadow-raise-rest`, the picker at rest) and the overlay utilities (`overlay-frame`,
  `mask-*`, `box-*`, `find-dim`, `photo-running`) in `globals.css`. Files not in the plan: `components/icons.tsx`
  (check, upload and alert icons), `components/predict/result-parts.ts` (the lazy barrel),
  `tests/e2e/helpers/photos.ts`.
- With JavaScript off, the page shows the sidebar and "This page needs JavaScript to run the model." in `<noscript>`.
  Playwright's text locators skip `<noscript>`, so the test reads `innerText`.
- Next's route announcer is also `role="alert"`, so e2e tests look for the problem message inside `<main>`.
  Playwright can't read a streamed multipart body, so US3.2 checks the polled job's `variant`.
- Outline trace (R3) checked in Chromium: `pathLength=1` with non-scaling strokes draws and staggers as intended.
- Not fixed: at phone width, a label near the top right can sit under the Outlines/Boxes toggles.
