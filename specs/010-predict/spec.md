# 010 — Predict (the front door)

**Status:** Ready for planning · **Phase:** 1 (UI on a development mock) → 2 (live, once 003 passes parity) ·
**Depends on:** 001 (shell, restyled to DS v5), 002 (numbers; placeholders until exported), 003 (live inference, API
contract v2) · **Design:** DS §10.1, §8, §9.1–9.4, §9.11, §9.14–9.19, §11, §12 · **Visual reference:** "SeaBed-Net
Predict UI" (boards *First visit*, *Result*, *Compare two models*) ·
**Supersedes:** 004 Home (all of it); the upload → result core of 005 Try it; the two-model swipe of 008 Component Lab ·
**Rules:** C-Art. I, II, III, IV.5–IV.7, VIII

## Summary

The site opens on the instrument. A visitor adds a seafloor photo, presses Predict, and sees every object the model
found outlined, boxed and named on the photo, with a plain list beside it. A navy sidebar says what to do in three
steps and who made it. The visitor can pick any of the study's six trained models, or put two of them on one photo
under a swipe divider to see what each one finds that the other misses. It is upload-only in v1; samples, ground truth,
downloads and the threshold slider return in later specs.

## User scenarios

### US1 — A first-time visitor understands the page and adds a photo (P1)

**Acceptance scenarios**
1. **Given** `/`, **When** it loads, **Then** the sidebar shows "SeaBed Lens" (the page's only h1), the tagline, and
   "How it works" with step 1 current; the image well is an empty drop zone reading "Drop a seafloor photo here" with
   "Choose a photo"; the model picker shows "Final model"; Predict is disabled with the hint "Add a photo to turn on
   Predict."; the results column reads "Nothing found yet" and "Add a photo, then press Predict. Every object the model
   finds will be outlined and listed here."
2. **Given** the drop zone, **When** the visitor chooses a JPEG or PNG ≤ 10 MB (file picker, or dropped on the well),
   **Then** the photo comes into focus in the well, the file row shows its name and size with "Choose another photo",
   step 1 shows a check and step 2 is current, Predict is enabled, and the hint reads "Photos aren’t stored." (C-Art.
   VIII.1; shortened 2026-11-27)
3. **Given** a file that is not a JPEG or PNG, **When** chosen, **Then** a problem message reads "That file isn’t a JPG
   or PNG photo. Please choose another one." and nothing else changes.
4. **Given** a file over 10 MB, **When** chosen, **Then** a problem message reads "That photo is larger than 10 MB.
   Please choose a smaller one." and nothing else changes.
5. **Given** a photo already in the well, **When** another file is dragged over it, **Then** the well reads "Let go to
   use this photo instead", and on drop the new photo replaces it and any result is cleared.

### US2 — See what the final model finds (P1)

**Acceptance scenarios**
1. **Given** a chosen photo, **When** the visitor presses Predict, **Then** the button reads "Predicting…" with a
   spinner and is disabled, the photo dims, a status on the photo reads "Looking for objects…" (`role="status"`), and
   the results column reads "Looking for objects…" / "This takes a few seconds." over a breathing skeleton.
2. **Given** a run past 10 s, **When** still running, **Then** the status adds the elapsed seconds and the estimate
   from the API ("· 12 s · usually about 9 s").
3. **Given** the result arrives, **When** shown, **Then** step 3 is current; each find's outline traces in on the photo,
   then its fill, its box corners and (for every sure find, without hovering; amended 2026-11-29) its label; the results column shows the count headline ("7
   objects found", "1 object found"), the caption on separate boxes (FR-009) and the result list (DS §9.17). No kinds
   sentence and no footnote on the page (Rolf, 2026-11-27: show only what matters); the kinds sentence stays in the
   photo's text alternative.
4. **Given** a result, **When** the visitor hovers or focuses a row, **Then** that find is highlighted and labelled on
   the photo and every other find dims; hovering a find on the photo highlights its row; clicking either pins it until
   clicked again.
5. **Given** a result with finds under 50 % confidence, **When** shown, **Then** those finds are hidden from the photo,
   the list and the count, and a text button reads "Show {n} unsure finds" (singular "find"); pressing it shows them
   marked "unsure" with grey meters, and it then reads "Hide unsure finds". No new request is made.
6. **Given** a result, **When** the visitor toggles "Outlines" or "Boxes" on the photo, **Then** that layer hides or
   shows instantly; the last visible layer can't be turned off.
7. **Given** a result where nothing is at or above 50 %, **When** shown, **Then** the count reads "0 objects found", the
   sentence reads "Nothing it was sure about.", and "Show {n} unsure finds" appears if there are any.

### US3 — Try another model from the study (P2)

**Acceptance scenarios**
1. **Given** the picker, **When** opened (click, Enter or Space), **Then** a menu opens beneath it listing the six
   models in four groups — (no heading) Final model · "Without multicolor input": RGB-only · "One branch only": CNN-only,
   ViT-only · "One task only": Detection-only, Segmentation-only — each with a one-line description and its headline
   score; the current model is checked. Escape closes it and returns focus to the picker.
2. **Given** a result on screen, **When** the visitor chooses another model, **Then** the menu closes and the photo is
   run again with that model straight away, without pressing Predict.
3. **Given** Detection-only, **When** its result shows, **Then** there are no outlines, the Outlines toggle is disabled,
   each row's note reads "box only", and a note reads "Detection-only draws boxes only, so there are no outlines."
   Segmentation-only mirrors this ("traces outlines only, so there are no boxes.").
4. **Given** a model whose checkpoint isn't deployed, **When** the menu opens, **Then** it is listed, disabled, with
   "Pending ablation" (C-Art. I.6).

### US4 — Compare two models on one photo (P1)

**Acceptance scenarios**
1. **Given** the view switch, **When** the visitor selects "Compare two models", **Then** two pickers appear, "Left
   side" (Final model) and "Right side" (CNN-only); Predict reads "Predict with both"; the results column reads
   "Nothing to compare yet" and a sentence saying each side of the photo will show one model's finds. With a result on
   screen, switching modes re-runs straight away.
2. **Given** a photo, **When** "Predict with both" is pressed, **Then** the status reads "Running both models…", and
   when both results arrive the photo shows a swipe divider at 50 %, the left model's finds left of it and the right
   model's finds right of it, with each model's name captioned in its top corner. No labels or Outlines/Boxes toggles
   in this view.
3. **Given** the divider, **When** dragged, touched or moved with arrow keys, **Then** each side's finds follow the
   divider continuously.
4. **Given** both results, **When** shown, **Then** the results column shows "{A} vs {B}", each model's count ("found
   by {A}"), "Different on this photo" listing every find that only one model made ("Only {A}" / "Only {B}"), or "Both
   models found the same objects." when there are none; and "Scores in the study": Box AP, Mask AP and mIoU for both
   models and the change from left to right, from `site_data.json`.
5. **Given** a row in "Different on this photo", **When** hovered, **Then** that find is highlighted; **When** clicked,
   **Then** it is pinned and the divider moves fully to that model's side so the find is visible.
6. **Given** a picker in Compare, **When** opened, **Then** the model already on the other side is disabled with
   "Already on the other side."

### US5 — Use it on a phone (P1)

**Acceptance scenarios**
1. **Given** a viewport < 720 px, **When** the page loads, **Then** a compact navy header shows only the title and
   tagline; the view switch, the image well, file row, picker and Predict follow; results come under them; the steps,
   architecture sentence, metric line, byline and links sit in a navy block at the bottom. Every target is ≥ 44 px and
   nothing scrolls sideways at 320 px.

### US6 — Go deeper (P3)

**Acceptance scenarios**
1. **Given** the sidebar, **When** read to the end, **Then** it shows the architecture sentence, the headline metric
   line from `site_data.json`, the byline "R. G. L. Garces · UP Tacloban, 2026", and links to Results and About (and
   GitHub once its URL is public).

## Edge cases

- **New photo after a result** → the result is cleared, step 2 is current, Predict is enabled again.
- **Model or mode changed while a run is in flight** → the earlier request is cancelled (or its answer ignored) and
  only the latest choice is shown.
- **API busy (429)** → problem message "The model is busy with other photos. Please try again in a few seconds." and
  Predict is enabled again; the photo stays.
- **API unreachable or error** → problem message with the API's plain-language text (or "The model can’t be reached
  right now. Please try again in a minute."); the photo stays; no partial result is shown.
- **One of the two Compare runs fails** → no comparison is shown; the problem message names which model failed.
- **Photo not 4:3** → outlines still line up with the objects (FR-006).
- **Very many finds (≥ 50)** → the list stays a plain list (no virtualisation needed at that size); every sure find keeps its label (labels may overlap; hovering a find shows only its label).
- **Number not yet exported** → the `.ph` placeholder (DS §9.8) in the sidebar metric line, picker, menu and score
  table; the change column shows "—".
- **A model that can't do a task** (Detection-only: no mask AP or mIoU; Segmentation-only: no box AP) → "—", and the
  note under the score table adds "A dash means that model wasn’t trained for the task."
- **JavaScript fails or is off** → the sidebar and an explanation that the page needs JavaScript to run the model.

## Functional requirements

- **FR-001** `/` renders the predict page per DS §10.1. `/try` permanently redirects to `/`. The `/lab` placeholder
  route is removed. The reading pages' nav becomes wordmark (→ `/`) · Results · About · GitHub · Thesis (DS §9.13);
  Try it and Explore leave the nav.
- **FR-002** Sidebar copy, exactly:
  - Tagline: "Finds every object in a deep-sea photo and traces the outline of each one."
  - Steps: "Add a photo" / "JPG or PNG, up to 10 MB." · "Press Predict" / "The final model is chosen for you. You can
    pick another one from the study." · "See what it found" / "Each object is outlined, boxed and named. Use Compare to
    put two models side by side."
  - Architecture: "A multicolor hybrid CNN–ViT: ConvNeXt-S beside DINOv2 ViT-L, with TOOD for boxes and SOLOv2 for
    masks. Trained on JODD-Seg."
  - Metric line: "{box AP} box AP · {mask AP} mask AP · {mIoU} mIoU on held-out test photos", values from
    `site_data.json`.
  - UI copy uses US spelling, matching the thesis title ("multicolor", "color").
- **FR-003** The step list reflects state: step 1 current with no photo; step 2 current with a photo and no result;
  step 3 current with a result; earlier steps show a check (DS §9.16).
- **FR-004** Upload: a file picker in the drop zone and in "Choose another photo", plus drag-and-drop on the well.
  Client-side check before anything is sent: extension `.jpg`, `.jpeg` or `.png` **and** type `image/jpeg` or
  `image/png`, size ≤ 10 MB (C-Art. VIII.1). The server checks again.
- **FR-005** A run sends the photo and the chosen model to `POST /predict` (contract v2, 003). Compare sends one
  request per model with the same photo. The browser keeps the file in memory so a model or mode change re-runs without
  asking the visitor again; the server keeps nothing (FR-016).
- **FR-006** Overlays follow DS §8 in the 640 × 480 inference frame. The photo in the well is shown in exactly the
  geometry the model received (the resize rule comes from 003), so outlines and boxes line up with the objects for any
  aspect ratio. Each find has its own colour, by its number in the list, and the same colour marks its outline, its
  label and its list row; separate boxes are one neutral colour (DS §8, amended 2026-11-27).
- **FR-007** The result list, count and kinds sentence (text alternative only) are built from the finds at or above the unsure threshold, in
  descending score, numbered per class ("Sea cucumber 1", "Sea cucumber 2"). The kinds sentence lists classes in order
  of first appearance with counts and plurals. Class names come from the result (C-Art. IV.9).
- **FR-008** The unsure threshold is 50 %, held in one configuration value. Filtering, the Outlines/Boxes toggles,
  hover and pinning run on the client in < 100 ms with no request.
- **FR-009** Detection and segmentation stay separate predictions (C-Art. IV.5). **A find is a mask** (from SOLOv2):
  the list, the count, the kinds sentence, labels, hover and pinning all follow the masks, with each mask's own score
  and size. Boxes (from TOOD) are drawn as their own layer with their own scores and are never linked to a row. When
  the model draws both, a caption under the count reads "{n} boxes, found separately" ({n} = boxes at or above the
  unsure threshold; "1 box, found separately"). For
  Detection-only, a find is a box (rows note "box only", no size). The page never says a box and a mask belong to the
  same object.
- **FR-010** Compare matching: two finds match when they have the same class and IoU ≥ 0.5 — mask IoU when both models
  produce masks; otherwise box IoU, taking a mask's tight bounding box when only one side has masks. Finds without a match are listed under "Different on this photo". Each model's
  count uses the same threshold as single view.
- **FR-011** Compare's score table: rows Box AP, Mask AP, mIoU; columns left model, right model, Change (right − left,
  signed, `--found` when higher, `--worse` when lower, `--text-3` when equal or unavailable); the better value in each
  row is bold. Under it: "Held-out JODD-Seg test photos. The photo shows one example; the scores cover the whole test
  set." plus the dash note when needed, and a source line (DS §9.6).
- **FR-012** Every number (sidebar metric line, picker and menu scores, score table) comes from `site_data.json` with
  its provenance (C-Art. I). Nothing is typed into the page. Until 002 exports them, each shows the `.ph` placeholder.
- **FR-012a** For now, the sidebar metric line and the picker and menu scores are hidden: the page leaves them out
  entirely (no placeholder, no empty slot). One switch, `SHOW_MODEL_SCORES` in `frontend/lib/site.ts`, brings them
  back; while it is off, the parts of US3.1, US6 and FR-012 that call for these scores do not apply. Compare's score
  table (FR-011) is not affected.
- **FR-013** The model list (ids, names, groups, descriptions, which layers each draws, trained or pending) comes from
  data — `site_data.json` for scores and the API's `GET /variants` for what is deployed — not from page code. The
  expected six are listed under Key entities.
- **FR-014** While running: Predict disabled with "Predicting…" and a spinner; the run status per DS §9.15 with the
  elapsed time and estimate after 10 s (DS §4, response-time limits).
- **FR-015** Problem messages per DS §9.18, using the API's plain-language `message` where there is one.
- **FR-016** Privacy: the API deletes the upload as soon as the response is sent (resolves README open question 4;
  needs the matching change in 003 and C-Art. VIII.1). The page says so in the hint under Predict once a photo is
  chosen. No cookies, accounts or analytics.
- **FR-017** Development mock: until 003 passes its parity check (C-Art. IV.7), the page runs against a mock that
  implements contract v2 with clearly invented shapes. The mock is available only in development and tests; a
  production build without a reachable API shows "The model isn’t connected yet." in the results column and keeps
  Predict disabled. Mock output never ships as a prediction.
- **FR-018** Accessibility per DS §13: landmarks (`aside`, `main`); the steps are an `<ol>` with `aria-current="step"`;
  the view switch and toggles expose `aria-pressed`; the menu is a radio group; the swipe is a labelled range input;
  the well's text alternative describes the result (single: count and kinds sentence; compare: both models and their
  counts); the result column is `aria-live="polite"`.
- **FR-019** Motion per DS §12, including the reduced-motion fallbacks.
- **FR-020** Responsive per DS §11 (phone: compact header, image first).
- **FR-021** The page's `<title>` is "SeaBed Lens" with the description from the tagline; Open Graph tags name the
  site "SeaBed Lens".
- **FR-022** `/` looks the same in light and dark system themes; only the reading pages follow the system theme.

## Key entities

- **Variant** — `id`, `name`, `group`, `description`, `draws_boxes`, `draws_masks`, `status` (`trained` | `pending`).
  Expected v1 set (names and descriptions as UI copy):

  | id | Name | Group | Description | Draws |
  |---|---|---|---|---|
  | `b0` | Final model | — | Multicolor input, hybrid CNN–ViT, boxes and outlines together. | boxes, masks |
  | `rgb_only` | RGB-only | Without multicolor input | Sees only the plain photo, without the two color-corrected versions. | boxes, masks |
  | `cnn_only` | CNN-only | One branch only | Only the ConvNeXt-S branch, without the ViT. | boxes, masks |
  | `vit_only` | ViT-only | One branch only | Only the DINOv2 ViT-L branch, without the CNN. | boxes, masks |
  | `det_only` | Detection-only | One task only | Trained only to draw boxes. No outlines. | boxes |
  | `seg_only` | Segmentation-only | One task only | Trained only to trace outlines. No boxes. | masks |

  Each is its own trained checkpoint (C-Art. IV.6); Rolf supplies the checkpoints.
- **Detection** (TOOD) — class, score, box. **Mask** (SOLOv2) — class, score, polygon(s), area as a share of the photo.
- **Find** — one row in the result list: a Mask, or a Detection for Detection-only (FR-009).
- **ViewState** — mode (single | compare), chosen model(s), photo, status (empty | ready | running | done | error),
  layers shown, unsure shown, hovered / pinned find, divider position.

## Success criteria

- **SC-001** From landing, a visitor reaches a result on their own photo in ≤ 2 actions on desktop (drop, Predict) and
  ≤ 3 on a phone.
- **SC-002** Toggles, the unsure filter and hover re-render in < 100 ms with 100 finds on a mid-range laptop.
- **SC-003** axe: 0 serious/critical violations in every state: first visit, photo chosen, running, result, unsure
  shown, menu open, compare result, problem message, phone layout.
- **SC-004** No horizontal page scroll at 320 px; every target ≥ 44 px on touch.
- **SC-005** `/` stays within 160 KB of its own gzip JS on first load (001 SC-003; raised from 150 KB on 2026-11-27,
  when the framework and shared code alone measured 144.6 KB).
- **SC-006** The token and literal checks (001) pass: no colour, radius, duration or metric literals in the page code.
- **SC-007** Usability check with 5 people (panel-like and non-technical): ≥ 4 get a result on their own photo without
  help, ≥ 4 can say what Compare's "Different on this photo" list means, and ≥ 4 understand that the box and outline
  counts can differ.

## Out of scope (later specs)

Sample images and the JODD licence work; the threshold slider; hold-to-show ground truth; the thesis figure layout;
downloads and the API call; flip TTA; side-by-side and difference views; more than two models at once; paste from the
clipboard; dropping a file anywhere on the page (v1 drops on the well only).

## Resolved questions

1. **One "find" in the list** — resolved 2026-11-24: a find is a mask; boxes are their own layer with a caption giving
   their count (FR-009). Detection-only lists boxes.
2. **Dark theme on `/`** — resolved 2026-11-24: the work area stays light in both themes; the sidebar and the well are
   dark anyway (FR-022, DS §16.5).
