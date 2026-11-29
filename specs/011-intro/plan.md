# 011 — Intro: implementation plan

**Spec:** [spec.md](spec.md) · **Design:** DS §12.1 · **Written:** 2026-11-29 · **Approved:** Rolf, 2026-11-29 ("let's
implement that now", after the v2 prototype)

## 1. Summary

The intro is CSS animations on server-rendered markup, so it starts at first paint and needs no JavaScript to run its
first two acts. A tiny inline script decides, before the page paints, whether the intro plays. A small client
component measures the sidebar h1 when the hold ends (or on a skip), sets a few CSS variables for the glide and the
wipe, waits for the animations to finish and removes everything. No new dependency.

## 2. Technical context

Next.js 16 App Router, React 19, Tailwind v4, Playwright 1.64, Vitest. The predict page is statically generated; its
one client island is `PredictApp`. Tokens live in `globals.css`; `scripts/check-tokens.mjs` rejects duration, easing,
colour and decimal literals in `app/` and `components/`.

## 3. Constitution check

- **I** No numbers from the study appear. ✔
- **II** DS amended first (§1, §4, §12.1); every duration and easing is a `--ds-d-intro-*` token. ✔
- **III** Overlay `aria-hidden`; the real h1 stays in the tree; any input skips; reduced motion and no-JS get no intro;
  skip link shows above the overlay. axe runs during the intro. ✔
- **III.3** No tracking: `sessionStorage` only, nothing leaves the browser. ✔
- **VII** No new library; one ~2 KB client component. ✔

## 4. Design

### 4.1 Gate (before first paint)

`IntroGate` (server component in `app/(predict)/layout.tsx`) renders an inline `<script>` ahead of the page. It returns
early when `navigator.webdriver` is true, reduced motion is on, or `sessionStorage["seabed-lens-intro"]` is `"1"`.
Otherwise it appends `<style id="intro-gate">` to `<head>` that shows the overlay (`display:block!important` over the
`hidden` attribute) and hides `[data-intro-page]` with `visibility:hidden` (layout stays, so the h1 can be measured).
It also sets a failsafe timer (`--ds-d-intro-failsafe`, read from the stylesheet) that removes the gate if the client
component hasn't claimed it. A `<style>` in `<head>` doesn't disturb hydration (React 19 skips unexpected head nodes);
a class on `<html>` would.

### 4.2 Overlay (server HTML, CSS acts 1–2)

`Intro` (client component, rendered by the layout before the page) outputs `<div data-intro-overlay hidden
aria-hidden="true">` with the navy ground, the title split into letter spans (`--i` index) and four corner spans, and
the slogan split into word spans; "object" carries an SVG outline (`pathLength=1`, non-scaling stroke, the existing
`trace` keyframes). Each piece's animation and delay come from `globals.css`, so it all starts at first paint.

### 4.3 Exit (client)

On mount, `Intro` claims the gate (`window.__seabedIntro = true`); with no gate it does nothing. It schedules the exit
at `--ds-d-intro-hold` minus the time already elapsed and listens (capture, passive) for `pointerdown`, `keydown`,
`wheel`, `touchstart`.

`exit(fast)`: set the overlay's `data-phase="settled"` (acts 1–2 jump to their end state) → measure the overlay
title, the sidebar h1, the head and aside boxes → set `--intro-dx/-dy/-s` and `--intro-clip` on the overlay and
`--intro-i` on the work and sidebar items → set `data-phase="exit"` and `<html data-intro="exit|exit-fast">` (the latter
halves the exit durations) → remove the gate. CSS runs the glide, the wipe, the hand-off and the page entrances.
When every finite animation on those elements has finished, `finish()` removes the overlay, `data-intro`, the inline
variables and the gate, and writes `sessionStorage`. A second input during the exit calls `finish()` at once.

The wipe's target box is the head's box, joined with the aside's when they share a column (wide layout); on a phone
the aside sits below the work area and is left out.

### 4.4 Page hooks (`predict-app.tsx`)

Attributes only: `data-intro-page` on the grid root, `data-intro-side` on the head and the aside, `data-intro-work` on
the photo column and the results column. Their children are the staggered items; the head's h1 is the glide target.

## 5. Files

| File | Change |
|---|---|
| `docs/design-system.md` | §1, §4, new §12.1 (own commit, C-Art. II.4) |
| `specs/011-intro/{spec,plan,tasks}.md`, `specs/README.md` | new feature, roadmap row |
| `frontend/app/globals.css` | intro tokens, keyframes, overlay styles, reduced-motion guard |
| `frontend/lib/predict/intro.ts` | new: constants, gate script, pure geometry helpers |
| `frontend/lib/predict/copy.ts` | `introSlogan`, `introHighlight` |
| `frontend/components/predict/intro.tsx` | new: overlay + exit (client) |
| `frontend/components/predict/intro-gate.tsx` | new: inline gate script (server) |
| `frontend/app/(predict)/layout.tsx` | render gate and overlay before the page |
| `frontend/components/predict/predict-app.tsx` | data attributes (4.4) |
| `frontend/tests/unit/predict-intro.test.ts` | new: helpers, gate script |
| `frontend/tests/e2e/predict-intro.spec.ts` | new: US1–US3, SC-001, SC-002 |

## 6. Test plan

- Unit: `parseDuration`, `glide()` (translate + scale from two boxes), `sideBox()` (wide vs phone), `clipInset()`, the
  gate script in jsdom (plays / reduced motion / seen / webdriver; style appended; failsafe removes it).
- e2e (prod build), with `navigator.webdriver` overridden to false and motion allowed: plays and ends clean (US1.1–2,
  FR-006); reload shows no intro (US1.3); click skips fast (US2.1, SC-002); Tab skips and focuses the skip link (US2.3);
  reduced motion (US3.1); JavaScript off (US3.2); default automation sees no intro (FR-009); axe during the intro
  (SC-001, US3.3).
- The existing suite runs unchanged (SC-004); `budget.spec.ts` covers SC-003.

## 7. Risks

- `navigator.webdriver` as the test opt-out is a test seam in production code. It is one line, documented in FR-009,
  and real visitors never have it set.
- `clip-path` and `filter` animations are GPU work for ~1 s; Chrome and Firefox composite them well at this size.
