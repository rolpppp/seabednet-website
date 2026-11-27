# 010 — Predict: implementation plan

**Status:** Approved 2026-11-24 (section 10 records how the open questions were settled) · **Spec:** [spec.md](spec.md) · **Design:** DS v5 §9–§12, §10.1 · **Depends on:** 001
(shell, tooling, checks), 002 (schema; real data later), 003 (API contract v2; real inference later), 006's
`lib/site-data` loader (section 6.3) · **Rules:** C-Art. I, II, III, IV.5–IV.7, VII, VIII

## 1. Summary

`/` becomes a statically generated page with one client island, `PredictApp`. At build time a server component reads
the model list and its scores from `site_data.json` and passes a small, typed `PredictModel[]` to the island. Nothing
else is read from the data file. In the browser, `PredictApp` holds the page's state in one reducer, sends the photo to
the inference API through a same-origin proxy (`/api/v1/*`), polls the job, and renders the image well, overlays,
result list and Compare view from the result. Filtering, numbering, the kinds sentence, unsure finds and Compare
matching are pure functions with unit tests.

Until 003 exists, a small Node mock of contract v2 (`frontend/scripts/mock-api.mjs`) stands in for it in development
and in Playwright. It lives outside `app/`, `components/` and `lib/`, so it can never reach a production bundle. A
production build that can't reach an API shows "The model isn't connected yet." (FR-017).

The same work moves the whole site to DS v5 (grilling Q13): new tokens, Host Grotesk, the navy dark theme, the new
nav, the `/try` redirect and the removal of the workspace layout and `/lab`.

No new runtime dependency. 006's `ajv` and `json-schema-to-typescript` arrive with the shared loader.

## 2. Technical context

| Item | Choice |
|---|---|
| Framework | Next.js 16.4.3 (App Router), React 19.3, TypeScript 6, Tailwind v4.3, as installed by 001. `frontend/AGENTS.md` warns that this Next differs from older versions: each task that touches routing, fonts, redirects or rewrites first reads the matching guide in `frontend/node_modules/next/dist/docs/`. |
| Rendering | `/` is static (`export const dynamic = "error"`). One client island (`"use client"`) for the instrument; the sidebar text is server HTML, so it reads without JS. |
| State | `useReducer` + pure helpers. No state library (C-Art. VII.2). |
| Network | Browser → `/api/v1/*` on the app origin → Next `rewrites()` → `API_BASE_URL`. Keeps 001's "everything comes from the app origin" test true and needs no CORS. Polling `GET /jobs/{id}` every 500 ms, as in the contract. |
| Fonts | `next/font/google`: `Host_Grotesk` (variable, `wght` 300–800; weights 400/500/600 used) and `JetBrains_Mono` (400). Self-hosted at build. Inter (local file) and Source Serif 4 are removed. |
| Overlays | `<img>` for the photo (object URL of the visitor's file); one SVG per model layer, viewBox `0 0 640 480`, `preserveAspectRatio="none"`, positioned over the photo's displayed rectangle (DS §9.14). Labels are HTML positioned in percent. |
| Mask IoU (Compare) | Polygons rasterised to a 160 × 120 grid (¼ scale) in pure TypeScript, IoU by counting shared cells. No canvas, so it runs in jsdom. Box IoU in the 640 × 480 frame. |
| Data | `site_data.json` through 006's server-only loader (`lib/site-data/load.ts`) and its fixture rules (`SITE_DATA_PATH` + `SITE_DATA_ALLOW_FIXTURE=1` only in `build:e2e`). |
| Mock API | `frontend/scripts/mock-api.mjs`, plain Node `http`, port 8001. Started by `pnpm mock:api` and by Playwright's `webServer`. |
| Tests | Vitest + Testing Library (unit, components), Playwright + axe (e2e), as set up by 001. |
| Budget | `/` within 160 KB of its own gzip JS (spec SC-005, 001 SC-003; was 150 KB until 2026-11-27). The island is the only client code besides React and Next. |

## 3. Constitution check

| Article | How this plan complies |
|---|---|
| I.1 numbers from `site_data.json` | Scores (picker, menu, sidebar line, Compare table) come only from the loader's `PredictModel[]`. Each `<Num>` (006's component) writes `data-metric`; a missing metric renders `.ph`. `check-tokens` keeps flagging metric-looking literals. |
| I.2 provenance | The Compare table carries a source line built from the metrics' `runs` and `split` (DS §9.6). The sidebar metric line and the picker scores say "test" through the line's wording ("on held-out test photos") and link to Results. |
| I.6 pending variants | A model is selectable only if `site_data` says `trained` **and** `GET /variants` lists it as loaded; otherwise it is disabled with "Pending ablation". |
| II design system | DS v5 is committed first (hand-over 3). All values become tokens in `globals.css`; `check-tokens` and the ESLint inline-colour ban stay on. The image well stays `--well`; no `backdrop-filter`; the cue colour is never drawn over a photo (lint rule in section 6.2). |
| III accessibility | Section 6.12; axe in every state (SC-003); manual keyboard + VoiceOver pass before done. No third-party requests (fonts self-hosted, API proxied). |
| IV.5 boxes and masks separate | `Find` is a mask (or a detection for Detection-only); boxes are a separate layer with their own count; no field or function links a detection to a mask. A unit test asserts `buildFinds()` never reads detections when the model draws masks. |
| IV.6 one checkpoint per variant | The client only sends a variant id; it never asks for a branch to be disabled. |
| IV.7 parity before live predictions | The mock is dev/test only. Production with no reachable API shows "not connected". Turning on a real `API_BASE_URL` in production is Rolf's step after 003's parity check passes. |
| IV.9 class names from data | Class names and colour order come from the result's `class_name` and `site_data.classes[].frequency_rank`; nothing hard-coded in `app/`, `components/` or `lib/`. (The mock's invented names live in `scripts/`.) |
| VII simplicity | No new runtime dependency; one island; no state manager. |
| VIII privacy | The file stays in browser memory (object URL) and is re-sent on re-runs; the API deletes it after responding (003 contract v2). No cookies or analytics. **Needs Rolf's amendment of VIII.1** (retention resolved to "deleted as soon as the result is sent"). |

Two constitution amendments are needed before implementation, both Rolf's (Governance): **II.1** names DS "v4"
(→ v5), and **VIII.1** still says retention is undecided.

## 4. Changes to other features' contracts

These are documentation changes this plan needs; they are tasks in phase A.

### 4.1 002 schema (`specs/002-site-data/contracts/site-data.schema.json`)

Add to `variants[].properties` (all optional, so 002 isn't blocked):

| Field | Type | Why |
|---|---|---|
| `group` | string \| null | Menu heading ("Without multicolor input", …); null for the final model |
| `description` | string | One-line menu description (spec Key entities) |
| `draws_boxes`, `draws_masks` | boolean | Disables the Outlines/Boxes toggles; picks the find source (FR-009) |
| `test_miou` | MetricOrNull | Third row of Compare's score table and the sidebar line |
| `menu_order` | integer \| null | Position in the predict menu. Only the six variants offered on `/` have one; `variants[]` also holds 006's model-progression entries, which keep it null and never appear on `/` |

The sidebar metric line reads the `b0` variant's `test_box_ap`, `test_mask_ap` and `test_miou`, so the sidebar and the
picker always show the same values. (006's headline table stays the 3-seed headline.)

### 4.2 003 API contract v2 (`specs/003-inference-service/contracts/api.md`)

- `GET /variants`: the six ids (`b0`, `rgb_only`, `cnn_only`, `vit_only`, `det_only`, `seg_only`), each with
  `draws_boxes`, `draws_masks`, `status` (`trained` | `pending`) and `loaded` (bool). Names and descriptions stay in
  `site_data` (one source).
- `POST /predict`: unchanged inputs (`image`, `variant`; `tta` stays false in v1). Results for `det_only` have
  `masks: []`; for `seg_only`, `detections: []`.
- Geometry: state that the API resizes the upload to 640 × 480 **without keeping the aspect ratio** (C-Art. VIII.1's
  "resized to 640 × 480") and returns `original_width/height`. The client maps the frame back onto the photo.
  **003 must confirm this matches the evaluation pipeline**; if it letterboxes or crops instead, the client mapping in
  section 6.7 changes (one function).
- Retention: the upload and its result are deleted as soon as the response for the finished job is sent; `files.*`
  links are not returned in v1.
- Score floor: results include everything ≥ 0.05; the client's display threshold is 0.50 (spec FR-008). Replace
  "default 0.30" with "the client decides".
- Errors: add `503 not_ready` (models still loading) with a plain message.

### 4.3 `backend/variants.yaml` (new; read by 002's exporter and 003's service)

The single registry of the six variants: `id`, `name`, `group`, `menu_order`, `description`, `draws_boxes`, `draws_masks`,
`checkpoint_id` (null until Rolf uploads it). Names and descriptions are the spec's Key entities table. 002 copies
them into `site_data.json`; 003 reads ids, flags and checkpoints from it.

## 5. Files

### Add

```
frontend/app/(predict)/layout.tsx           no nav, no footer; html/body from the root layout
frontend/app/(predict)/page.tsx             server: loads PredictModel[], renders Sidebar + <PredictApp>
frontend/components/predict/
  predict-app.tsx                           "use client" island; reducer, effects, layout of the work area
  sidebar.tsx                               server: SidebarHead (title, tagline), SidebarAbout (architecture, metric line, byline, links)
  step-list.tsx                             client (reads step from app state via props)
  view-switch.tsx                           segmented control (DS §9.2)
  image-well-predict.tsx                    drop zone / photo / drag states / status pill (DS §9.14–9.15)
  overlay-layer.tsx                         SVG masks + box corners + hit paths for one model
  overlay-labels.tsx                        HTML labels for the top 3 / active find
  layer-toggles.tsx                         Outlines | Boxes on the image
  file-row.tsx                              name, size, Choose another photo
  model-picker.tsx                          picker button(s) (DS §9.3)
  model-menu.tsx                            radiogroup menu (DS §9.4)
  predict-button.tsx                        primary 54 px + hint line
  problem-message.tsx                       DS §9.18
  result-single.tsx                         count, kinds sentence, boxes caption, list, unsure toggle, note
  result-list.tsx                           rows with meters (DS §9.17)
  result-compare.tsx                        A vs B, counts, differences, score table
  result-skeleton.tsx                       DS §9.19
  compare-well.tsx                          SwipeCompare with two clipped overlay layers
frontend/lib/predict/
  types.ts                                  PredictModel, PredictionResult, Detection, Mask, Find, ViewState, Action
  state.ts                                  reducer + initial state + selectors (step, labels, hints)
  finds.ts                                  buildFinds, numberFinds, kindsSentence, boxesCaption, unsure split
  match.ts                                  rasterise, maskIoU, boxIoU, matchFinds (FR-010)
  geometry.ts                               frame→photo mapping, label placement, corner-bracket paths, polygon → path
  colours.ts                                class → palette index from frequency rank
  file.ts                                   validateFile (FR-004), formatSize
  api.ts                                    getVariants, runPrediction (POST + poll, AbortSignal), error mapping
  models.server.ts                          site_data → PredictModel[] (server only)
  copy.ts                                   every UI string in one place (spec copy, plurals)
frontend/scripts/mock-api.mjs               contract v2 mock (dev/test only)
frontend/tests/fixtures/mock-results/       canned PredictionResult JSON per variant used by the mock
frontend/tests/unit/predict-*.test.ts(x)    see section 8
frontend/tests/e2e/predict-*.spec.ts        see section 8
backend/variants.yaml                       section 4.3
```

### Change

```
frontend/app/globals.css                    DS v5 tokens, type scale, keyframes, .side theme, remove .ws
frontend/app/layout.tsx                     Host Grotesk + JetBrains Mono; metadata (FR-021)
frontend/next.config.ts                     redirects (/try → /, 308), rewrites (/api/v1/* → API_BASE_URL)
frontend/lib/site.ts                        NAV_ITEMS: Results, About; GITHUB_URL unchanged
frontend/lib/env.ts                         drop uploadRetentionHours (resolved); keep apiBaseUrl
frontend/components/layout/*                nav, footer, reading layout restyled to v5; workspace-layout deleted
frontend/components/ui/{button,badge,table,tabs,collapsible,popover,input}.tsx   v5 radii/colours/type
frontend/components/media/{image-well,swipe-compare}.tsx                          v5 values; swipe gains controlled mode
frontend/components/research/*              v5 type (no serif)
frontend/components/about/*, app/(reading)/about/page.tsx   v5 type (007 work; see risk R6)
frontend/app/(reading)/design/page.dev.tsx  reference page shows v5 components incl. the predict set
frontend/package.json                       scripts: mock:api; e2e webServer uses it
frontend/playwright.config.ts               mock API webServer; API_BASE_URL for the e2e build
frontend/tests/e2e/{routes,theme,fonts-network,shell,a11y,budget,motion-focus,design}.spec.ts   v5 + new routes
frontend/tests/unit/{tokens,nav,swipe-compare,check-tokens}.test.ts(x)                           v5
.env.example                                API_BASE_URL note; UPLOAD_RETENTION_HOURS removed
specs/002-site-data/contracts/site-data.schema.json    section 4.1
specs/003-inference-service/contracts/api.md            section 4.2
```

### Delete

```
frontend/app/(reading)/page.tsx             "/" moves to (predict)
frontend/app/(workspace)/                   try, lab, layout
frontend/components/layout/workspace-layout.tsx
frontend/app/fonts/InterVariable.woff2, Inter-LICENSE.txt
```

## 6. Design in detail

### 6.1 Routes and layouts

- `app/(predict)/layout.tsx` renders `children` only (no `Shell`). The root layout keeps the skip link; its target is
  the work area's `<main id="main">`.
- `/try` → `/` via `redirects()` (permanent). `/lab` has no route and returns the 404 page. `/explore` stays as the
  placeholder page, out of the nav.
- `/` is `force-static`; the page component is async, awaits `loadPredictModels()` and renders:
  `<div class="predict">` → `<aside class="side">` (Sidebar) + `<main>` (PredictApp).
- FR-022: `/` sets `color-scheme: light` on its wrapper and does not respond to the dark media query. The sidebar uses
  `.side` in both themes.

### 6.2 DS v5 foundation (`globals.css`)

- Raw palette `--ds-*` re-transcribed from DS v5 §6, §7, §12. The semantic layer (shadcn names) per DS §15: `:root`
  light; `.side` and `@media (prefers-color-scheme: dark) :root:not(.force-light)` share the navy values. The predict
  wrapper has `.force-light`.
- Class colours: `--ds-class-1` … `--ds-class-20` and `--ds-cb-1` … `--ds-cb-8` (colour-blind preset, unused in v1 but
  defined). Components use `var(--ds-class-${n})`.
- Radii utilities: `rounded-tag` 7, `rounded-item` 9, `rounded-control` 12, `rounded-menu` 14, `rounded-well` 18.
- Shadows: `shadow-well`, `shadow-pop`, `shadow-raise`, `shadow-button`, `shadow-button-hover`, `shadow-handle`.
- Type utilities rewritten (DS §5.1): `text-count`, `text-h1`, `text-title`, `text-h2`, `text-h3`, `text-h4`,
  `text-lead`, `text-body`, `text-body-long`, `text-small`, `text-caption`, `text-micro`, `text-code`; all sans except
  `text-code`. `text-display` and `--font-serif` are removed. The `cv11`/`ss01` feature settings go (Inter-only).
  `.num` → `font-variant-numeric: tabular-nums`.
- Motion tokens and keyframes (DS §12) live here only: `focus-in`, `trace`, `fade-in`, `tag-in`, `row-in`, `menu-in`,
  `split-in`, `grow`, `breathe`, `spin`, as `@utility animate-*`. Stagger: elements set `--i` (index) inline;
  `animation-delay: calc(var(--d-stagger) * var(--i) + var(--d-<phase>-offset))`. No millisecond literal leaves
  `globals.css` (keeps `check-tokens` green).
- Reduced motion: the existing global rule stays (≤ 120 ms, no transforms); add `filter: none` on entrances and
  `stroke-dashoffset: 0` for `.animate-trace`.
- Guard rail: a small ESLint `no-restricted-syntax` rule bans `backdrop-filter`/`backdrop-blur` in `app/` and
  `components/`, and `text-cue`/`bg-cue`/`border-cue` inside `components/predict/overlay-*` (cue colour never over a
  photo).

### 6.3 Data: `site_data.json` → `PredictModel[]`

`lib/predict/models.server.ts` (`import "server-only"`) calls 006's `loadSiteData()`, keeps the variants with a
`menu_order` (sorted by it), fails the build with the JSON path if `b0` or `cnn_only` (the two defaults) is missing
among them, and maps them to:

```ts
type PredictModel = {
  id: string; name: string; group: string | null; menuOrder: number; description: string;
  drawsBoxes: boolean; drawsMasks: boolean; trained: boolean;
  boxAp: MetricRef | null; maskAp: MetricRef | null; miou: MetricRef | null; // MetricRef = { path, value, runs, split, n } | null
};
```

Plus `classes` → `{ name → frequencyRank }` for colours. Only these small objects cross into the client island (006's
rule: client code never receives the whole file).

**Ordering with 006:** `lib/site-data/` (loader, paths, generated types, `<Num>`, fixture rules, `build:e2e`) is
specified in 006's plan §5 and isn't built yet. Whichever of 006 and 010 is implemented first builds it exactly as
006's plan says; tasks.md will reference 006's task ids rather than restate them. Consequence carried over from 006
(R1): a plain production build fails until 002 delivers real data; CI and e2e use `build:e2e` with the fixture.

The fixture gets the six variants with the new fields. Every value in it is marked as fixture data (006's
`FIXTURE-DO-NOT-SHIP` rule), so no fixture number can reach a production build.

### 6.4 API client and mock

`lib/predict/api.ts`:

- `getVariants(signal)` → `GET /api/v1/variants`. Failure → the "not connected" state; the page still renders, Predict
  stays disabled with the hint "The model isn’t connected yet."
- `runPrediction({ file, variant, signal, onProgress })` → `POST /api/v1/predict` (multipart). On `200 done` return
  the result. On `202`, poll `GET /api/v1/jobs/{id}` every 500 ms, calling `onProgress({ elapsedMs, estimateMs })`,
  until `done` or `failed`. Abort stops polling (cancellation on a new choice, FR edge cases). Errors map to
  `{ kind: "busy" | "invalid" | "too_large" | "unreachable" | "failed", message }`; the API's `message` is used when
  present (FR-015).
- Compare = two `runPrediction` calls with the same file and one shared `AbortController`; the comparison renders
  only when both resolve; if one fails, the other is aborted and the message names the model.

`scripts/mock-api.mjs` (dev/test only):

- Implements `/api/v1/health`, `/variants`, `/predict`, `/jobs/{id}` per contract v2.
- Returns canned results from `tests/fixtures/mock-results/<variant>.json`. These are synthetic blobs and stars like
  the visual reference: invented shapes and the reference's four example class names. Variants differ the way the
  reference shows (some finds missing, scores shifted), so Compare has differences to show.
- Delay controlled by `MOCK_DELAY_MS` (default 1600; e2e uses 300). Special file names trigger states for tests:
  `busy.jpg` → 429, `fail.jpg` → failed job, `slow.jpg` → 11 s job (status shows elapsed/estimate).
- Validates type and size like the real API, so the server-side check is exercised.

### 6.5 State (`lib/predict/state.ts`)

```ts
type Status = "empty" | "ready" | "running" | "done" | "error";
type ViewState = {
  connection: "checking" | "connected" | "offline";
  deployed: Set<string>;                    // from GET /variants (trained && loaded)
  mode: "single" | "compare";
  model: string; modelA: string; modelB: string;   // defaults b0, b0, cnn_only
  file: { name: string; size: number; url: string } | null;
  status: Status;
  results: { single?: PredictionResult; A?: PredictionResult; B?: PredictionResult };
  progress: { elapsedMs: number; estimateMs: number | null } | null;
  problem: { message: string } | null;
  layers: { masks: boolean; boxes: boolean };
  showUnsure: boolean;
  hover: FindId | null; pin: FindId | null;
  menu: "single" | "A" | "B" | null;
  split: number;                            // 0–100
  drag: boolean;
};
```

Actions: `variantsLoaded`, `connectionFailed`, `fileRejected`, `fileAccepted`, `dragChanged`, `runStarted`,
`runProgress`, `runSucceeded`, `runFailed`, `modeChanged`, `modelChosen`, `menuToggled`, `menuClosed`, `layerToggled`,
`unsureToggled`, `hovered`, `pinned`, `splitChanged`.

Rules the reducer enforces (unit-tested):
- `fileAccepted` revokes the old object URL (in the effect), clears results, hover, pin, problem → `ready`.
- `modelChosen` / `modeChanged` with `status === "done"` → `rerun` flag; an effect aborts any in-flight run and
  starts a new one. Only the latest run's results are accepted (run id check).
- `layerToggled` refuses to turn off the last visible layer and ignores layers the model can't draw.
- `unsureToggled`, `hovered`, `pinned`, `splitChanged` never trigger a request.
- `pinned` from a Compare difference row sets `split` to 100 (left-only find) or 0 (right-only find).
- Selectors: `step()` (1/2/3), `predictLabel()`, `hint()`, `wellDescription()`, `labelsFor()`.

### 6.6 Finds and copy (`lib/predict/finds.ts`, `copy.ts`)

- `buildFinds(result, model)`: masks if `model.drawsMasks`, else detections (FR-009). Each find:
  `{ id, kind: "mask" | "box", className, score, path | box, areaPct?, bbox }`. Area % = polygon area (shoelace) ÷
  (640 × 480). `bbox` = tight bounding box (used for label placement and Compare's box IoU fallback).
- `splitUnsure(finds, 0.5)` → `{ sure, unsure }`; the threshold is `UNSURE_THRESHOLD` in `lib/predict/config.ts`
  (the one configuration value, FR-008).
- `numberFinds(list)`: sort by score descending, number per class in that order ("Sea cucumber 1").
- `kindsSentence(list)`: classes in order of first appearance, "{n} {name}" lower-cased with a plural "s" for n > 1
  (exact rule from the visual reference), joined with commas and "and", capitalised, full stop; empty →
  "Nothing it was sure about."
  *Plural risk:* irregular class names (for example "fish", "shrimp", "octopus") would read wrong. `copy.ts` keeps a
  small plural map, seeded from `site_data.classes` once the 20 names are exported; unit tests cover every class name
  in the fixture.
- `boxesCaption(result, model)`: only when the model draws both; counts detections ≥ threshold; "1 box" / "{n} boxes".
- Row notes: "{area}% of photo" (1 dp) for masks, "box only" for detections, prefixed "unsure · ".
- All strings in `copy.ts`, with the spec's exact wording; the e2e tests import the same module for the fixed strings.

### 6.7 Overlays (`overlay-layer.tsx`, `geometry.ts`, `colours.ts`)

- **Photo rectangle:** the well measures itself (`ResizeObserver`) and computes the contained rectangle of the photo
  from `original_width/height` (or the `<img>`'s natural size before a result). The `<img>` and the overlay `<svg>`
  share that rectangle (absolute, px). The SVG's 640 × 480 viewBox with `preserveAspectRatio="none"` maps the frame
  back onto the photo (inverse of the API's stretch).
- **Strokes:** `vector-effect="non-scaling-stroke"` so widths stay in screen px (DS §8 values at 640-px scale, scaled by
  `wellWidth / 640` through a CSS variable).
- **Mask:** `<path>` for the halo (4.5 px, `--halo` 65 %), fill path (class colour, 24 % / 46 % active), outline path
  (2 / 3 px). **Box:** corner brackets from `geometry.cornerPath(bbox)` with halo. Both colour from `colours.ts`:
  `frequencyRank → --ds-class-n` (rank > 20 wraps).
- **Trace animation:** outline paths use `pathLength="1"`, `stroke-dasharray: 1`, animating `stroke-dashoffset` 1 → 0.
  If a browser mishandles `pathLength` with non-scaling strokes (risk R3), the trace falls back to the fade.
- **Hit testing (single view):** a transparent path per find (mask path or box rect) with pointer events; hover → 
  `hovered`, click → `pinned`. Box-layer paths have no hit area when finds are masks (FR-009). Compare has no hit paths
  on the image.
- **Dimming:** when a find is active, the others' groups go to 16 % opacity (CSS transition 220 ms).
- **Labels:** `overlay-labels.tsx` renders up to 3 (or the active one) HTML chips placed at the bbox's top-left in % of
  the rectangle, flipped below when `y1 < 28` and right-aligned when `x1 > 0.62 × 640` (values from the reference,
  constants in `geometry.ts`).

### 6.8 Compare (`compare-well.tsx`, `match.ts`, `result-compare.tsx`)

- `SwipeCompare` (001) gains a controlled mode (`value`, `onValueChange`) so a pinned difference can move the divider;
  its captions, handle and divider are restyled to DS §9.11. Left layer clipped `inset(0 calc(100% - pos) 0 0)`, right
  layer `inset(0 0 0 pos)`; both over the same photo.
- `matchFinds(a, b)`: candidates with the same class; IoU by `maskIoU` (both masks; rasterised 160 × 120 grids cached
  per find) or `boxIoU` (otherwise; a mask's bbox when one side is boxes). Greedy one-to-one matching by descending
  IoU ≥ 0.5. Unmatched → differences, ordered left-only first, then by score. Uses the sure finds only (same threshold
  as single view).
- Score table: rows Box AP, Mask AP, mIoU from `PredictModel` metrics; Change = B − A formatted by 006's format helpers
  (signed, with "−"); `.ph` when a value isn't exported; "—" when the model can't have it (`drawsBoxes`/`drawsMasks`
  false). Bold the larger value. Source line from the two models' `runs`.

### 6.9 Components and where state lives

`PredictApp` owns the reducer and the effects (variants on mount; runs; object-URL cleanup; Escape for the menu) and
lays out the whole page. The server page passes it the static sidebar parts as server-rendered props:
`<PredictApp models={…} head={<SidebarHead/>} about={<SidebarAbout/>} />`. `SidebarHead` is the title and tagline;
`SidebarAbout` is the architecture sentence, metric line, byline and links. The island renders, in DOM order:
`head` → `<main>` (work area) → a foot holding the client `StepList` followed by `about`. The text stays server HTML;
only the step list is client. Everything inside the island is a presentational component taking props and callbacks,
so each can be tested alone in Vitest and shown on `/design`.

### 6.10 Motion

Implemented only with the `animate-*` utilities and transition tokens from section 6.2. Per-find stagger via `--i`
on each overlay group and list row; the reference's offsets (trace +0, fill +420, box +520 / +120, tag +620, row +140)
become tokens `--d-fill-offset` etc. Entrances run once per result (keyed by run id); toggling layers or unsure finds
shows and hides instantly (DS §12 "deliberately still").

### 6.11 Responsive

CSS only, no JS breakpoints. DOM order is head → main → foot (section 6.9), which is the phone's visual order.
Desktop/tablet (≥ 720 px): a CSS grid with two columns (`minmax(290px, 1fr)` navy, `minmax(0, 3fr)` work area);
head and foot share the left column (head on row 1, foot on row 2 with `align-self: end`, both on one navy background),
main spans both rows on the right. Inside main, the photo and results columns are the reference's flex-wrap row
(`1.55 1 440px` / `1 1 300px`). Phone (< 720 px): one column; head and foot are separate navy blocks above and below
main. Targets get the global coarse-pointer 44 px rule.

### 6.12 Accessibility

- Landmarks: `aside` (sidebar, labelled "About this tool"), `main`. One h1 ("SeaBed-Net"). The results heading is h2.
- Drop zone: `<label>` wrapping a visually hidden `<input type=file accept=…>`; Enter/Space work natively. Drag state
  is visual only; the text change is not announced (the file row and status are).
- View switch and layer toggles: buttons with `aria-pressed`. Picker: `aria-expanded`, `aria-controls`. Menu:
  `role="radiogroup"` + `role="radio"`/`aria-checked`, arrow keys move between options, Escape closes and returns
  focus to the picker, choosing closes and returns focus.
- Well: `role="img"` with `wellDescription()`; overlays `aria-hidden`. Rows: buttons with full accessible names and
  `aria-pressed` (pinned).
- Live regions: run status `role="status"`; results column `aria-live="polite"`; problem `role="alert"`.
- Focus: 2 px `--accent` on light, `--cue` on navy and on the image (`.side` and `.on-image` scopes remap `--ring`).

## 7. Requirement mapping

| Req | Where | Test |
|---|---|---|
| FR-001 | `(predict)` route, `next.config.ts` redirects, `lib/site.ts` | e2e `predict-routes`: `/` 200, `/try` → `/`, `/lab` 404, nav items |
| FR-002 | `sidebar.tsx`, `copy.ts` | e2e `predict-first-visit` exact strings |
| FR-003 | `state.step()`, `step-list.tsx` | unit `predict-state`; component `step-list` |
| FR-004 | `file.ts`, `image-well-predict.tsx`, `file-row.tsx` | unit `predict-file`; e2e US1.2–1.5 |
| FR-005 | `api.ts`, effects in `predict-app.tsx` | unit `predict-api` (fake fetch); e2e US3.2 re-run |
| FR-006 | `geometry.ts`, `overlay-layer.tsx` | unit `predict-geometry` (contain rect, mapping); e2e with a 16:9 photo: outline bbox inside photo rect |
| FR-007 | `finds.ts` | unit `predict-finds` (numbering, sentence, plurals) |
| FR-008 | `config.ts`, `finds.ts`, reducer | unit; e2e US2.5 asserts no request on toggle |
| FR-009 | `finds.ts`, `result-single.tsx` | unit: masks-only source when `drawsMasks`; e2e US2.3 caption, US3.3 |
| FR-010 | `match.ts` | unit `predict-match` (same class, IoU edge 0.49/0.5, mask vs box fallback, one-to-one) |
| FR-011 | `result-compare.tsx` | component test; e2e US4.4 |
| FR-012 | `models.server.ts`, `<Num>` | e2e: every `data-metric` resolves in the fixture; `.ph` when null |
| FR-013 | `models.server.ts`, `getVariants` | unit: pending/not-loaded → disabled "Pending ablation" |
| FR-014 | `predict-button.tsx`, status pill | e2e `slow.jpg` shows elapsed/estimate after 10 s (clock mocked) |
| FR-015 | `problem-message.tsx`, `api.ts` | e2e `busy.jpg`, `fail.jpg`, invalid file |
| FR-016 | hint copy; contract v2 | e2e hint text; no cookies set (`context.cookies()` empty) |
| FR-017 | `getVariants` failure path; mock in `scripts/` only | e2e with API down; `check-no-fixture` extended to grep the build for `mock-api` strings |
| FR-018 | section 6.12 | axe states (SC-003); keyboard e2e (menu, swipe, rows) |
| FR-019 | `globals.css` motion | `motion-focus.spec` extended: reduced motion → no transform/blur, ≤ 120 ms |
| FR-020 | section 6.11 | e2e at 375 and 320 px: order head → well → … → foot; no horizontal scroll |
| FR-021 | `layout.tsx` metadata | e2e title and OG tags |
| FR-022 | `.force-light` | `theme.spec`: `/` same background in light and dark |

## 8. Test plan

**Unit (Vitest):** `predict-state` (every reducer rule in 6.5), `predict-finds`, `predict-match`, `predict-geometry`,
`predict-file`, `predict-api` (POST → 202 → polls → done; abort; 429; network error; API message passthrough),
`predict-colours`, plus component tests for `ModelMenu` (radio semantics, disabled reasons, Escape), `ResultList`
(accessible names, pinned), `LayerToggles` (last layer can't turn off), `StepList` (states and `aria-current`).

**E2E (Playwright, fixture build + mock API at 300 ms):**
- `predict-first-visit` (US1), `predict-single` (US2), `predict-models` (US3), `predict-compare` (US4),
  `predict-phone` (US5 at 375 and 320), `predict-sidebar` (US6), `predict-errors` (edge cases), `predict-routes`.
- `a11y.spec` drives `/` through the nine SC-003 states and runs axe in each.
- `budget.spec` covers `/` (160 KB gzip, own scripts only; router prefetches blocked).
- Updated 001 specs: `routes.ts` (drop `/lab`; `/try` checked as a redirect), `theme.spec` (workspace tests removed;
  `/` fixed light; reading pages navy in dark), `fonts-network` (Host Grotesk + JetBrains Mono; requests from the app
  origin including `/api/v1/*`), `shell.spec`/`nav.test` (new items), `tokens.test` (v5 values), `design.spec`.
- **Manual before done:** keyboard-only pass and VoiceOver pass on `/` (C-Art. III.2); a check on a real phone.

**Not testable here:** SC-007 (usability with 5 people) needs the real model; it is run after 003 is live and noted in
tasks as Rolf's step.

## 9. Task shape (for tasks.md)

| Phase | Content | Can run in parallel with |
|---|---|---|
| A | Contracts and registry: 002 schema fields, 003 contract v2, `backend/variants.yaml` | — (docs, first) |
| B | DS v5 foundation: tokens, fonts, utilities, keyframes, `.side`/dark theme, nav, layouts, restyle existing components and About, delete workspace/`/lab`, `/try` redirect, update 001 tests | C, D |
| C | Data: 006 loader tasks (if not done), fixture with six variants, `models.server.ts` | B, D |
| D | Mock API + `api.ts` + rewrites, unit tests | B, C |
| E | Single-model page: state, finds, geometry, colours, components, sidebar, motion, e2e US1–US3, US6 | after B–D |
| F | Compare: match, compare well, results, e2e US4 | after E |
| G | Phone layout, a11y states, budget, reduced motion, manual passes | after F |

Each phase ends green on `pnpm check` and with its own hand-over block.

## 10. Risks and open questions

| # | Risk | Mitigation |
|---|---|---|
| R1 | Resize rule: the client assumes the API stretches to 640 × 480 (C-Art. VIII.1). If evaluation letterboxes or crops, outlines would be offset. | One mapping function in `geometry.ts`; 003's plan confirms the rule against `eval_test_verified.py`; the parity check (IV.7) plus an e2e with a 16:9 photo catches a mismatch. |
| R2 | Host Grotesk's tabular figures: the reference relies on `tabular-nums`. If the font lacks `tnum`, numbers jitter. | First task in phase B checks the downloaded font's feature table; fallback is JetBrains Mono for the count only, a DS note, and Rolf's OK. |
| R3 | `pathLength` with `vector-effect: non-scaling-stroke` behaves differently across engines; the trace could jump. | Playwright checks the final state only; a manual check in Safari; fallback to the fade (DS-compliant). |
| R4 | 150 KB JS budget with React 19 + Next 16 + the island. | No dependencies in the island; measure after phase E; the matcher and rasteriser are lazy-loaded only in Compare (`import()`). |
| R5 | Plain `pnpm build` fails until 002 ships real data (006's decision). | CI and e2e use `build:e2e`; the README states it; same as 006. |
| R6 | The About work (007) in the working tree is uncommitted and has no hand-over yet, and phase B restyles it. | Rolf commits or hands over the About work before phase B starts, so the v5 restyle is a separate, reviewable diff. |
| R7 | GPU memory for six checkpoints on the lab PC (RTX 4070 Ti, 12 GB). | 003's concern (load on demand / LRU); the UI already handles `503 not_ready` and `loaded: false`. |
| R8 | Irregular plurals in the kinds sentence. | Plural map in `copy.ts` covering the 20 exported class names; unit-tested against `site_data.classes`. |

**Open questions, as settled (2026-11-24, Rolf: "let's continue")**

1. Contract changes in section 4: taken as approved; written in phase A, so Rolf sees them as their own diff.
2. Constitution II.1 (v4 → v5) and VIII.1 (retention): Rolf amends; gate G1 in tasks.md.
3. Shared loader: built inside 010 exactly as 006's plan and tasks say, if 006 hasn't built it first.
4. About work: Rolf commits or hands it over before phase B; gate G2 in tasks.md.
