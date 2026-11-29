# 011 — Intro

**Status:** Accepted (Rolf, 2026-11-29, from the prototype "Intro prototype v2") · **Phase:** 1 · **Depends on:** 010 ·
**Design:** DS §12.1, §1, §4

## Summary

The first time a visitor opens the predict page in a browser tab, a short intro names the instrument: "SeaBed Lens"
comes into focus like a lens, detection corners lock onto it, the slogan "Finds every object in a deep-sea photo"
rises in and an outline traces around "object". Then the title glides into its place in the sidebar while the navy
pulls back and the work area comes into focus. It should feel premium and calm, and it must never stand in the way of
the tool: any input skips it, and it never plays twice in one tab.

## User scenarios

### US1 — A first-time visitor sees the intro (P1)

**Acceptance scenarios**
1. **Given** a new browser tab with motion allowed, **When** `/` loads, **Then** a full-screen navy intro shows the
   title "SeaBed Lens" and the slogan "Finds every object in a deep-sea photo", and the page underneath is hidden.
2. **Given** the intro, **When** about 3.5 s have passed with no input, **Then** the intro is gone, the sidebar h1
   "SeaBed Lens" is where it always is, and the page looks exactly as it does without the intro.
3. **Given** the intro has played, **When** the visitor reloads `/` or comes back to it in the same tab, **Then** the
   page shows at once with no intro.

### US2 — A visitor who wants to work skips it (P1)

**Acceptance scenarios**
1. **Given** the intro before the glide, **When** the visitor presses any key, clicks, taps or scrolls, **Then** the
   glide starts at once at double speed and the page is usable within about 1 s.
2. **Given** the glide, **When** the visitor presses a key or clicks, **Then** the intro ends at once.
3. **Given** a keyboard user, **When** they press Tab during the intro, **Then** the intro skips as in 1 or 2 and the
   same Tab moves focus to the page's first focusable element (the skip link), shown above the intro.

### US3 — Visitors who can't or don't want motion (P1)

**Acceptance scenarios**
1. **Given** `prefers-reduced-motion: reduce`, **When** `/` loads, **Then** there is no intro.
2. **Given** JavaScript is off, **When** `/` loads, **Then** there is no intro and the page shows at once.
3. **Given** a screen reader, **When** `/` loads with the intro, **Then** the overlay is hidden from it, and the page's
   own h1 and tagline are read as usual.

## Edge cases

- The page's script fails or loads very late → the intro is abandoned after `--d-intro-failsafe` and the page shows.
- The window is resized during the intro → the glide measures the h1 and the sidebar when it starts, so it still lands.
- Phone layout (sidebar on top) → the navy pulls back upward to the sidebar head instead of leftward.
- `sessionStorage` blocked (private mode, storage off) → the intro may play on each load; it is still skippable.
- Reading pages (`/results`, `/about`) → never an intro.

## Functional requirements

- **FR-001** The intro plays only on `/`, only on the first load in a browser tab (stored in `sessionStorage`), only
  with motion allowed, and only with JavaScript on.
- **FR-002** The intro shows the title from the predict page's copy and the slogan "Finds every object in a deep-sea
  photo", with the motion and timing of DS §12.1.
- **FR-003** The first frame of the intro is in the server HTML, so the page is never seen before the intro covers it
  and the intro starts at first paint, not at hydration.
- **FR-004** Any key, click, tap or scroll skips it as DS §12.1 says. The intro never swallows the input's default
  action (a Tab still moves focus).
- **FR-005** The overlay is `aria-hidden`. The page's real h1 and tagline stay in the accessibility tree.
- **FR-006** When the intro ends, nothing of it is left in the DOM or in inline styles, and the page is identical to
  one loaded without it.
- **FR-007** If the intro's script hasn't started within `--d-intro-failsafe`, the page shows without the intro.
- **FR-008** Every duration, easing and colour comes from DS tokens in `globals.css` (C-Art. II.1).
- **FR-009** Automated browser tests that aren't about the intro don't see it (the intro skips itself when
  `navigator.webdriver` is true); the intro's own tests turn that off.

## Success criteria

- **SC-001** axe reports no serious or critical violation on `/` during and after the intro.
- **SC-002** The page is usable (Predict picker clickable) ≤ 1 s after a skip.
- **SC-003** `/` stays within its JavaScript budget (160 KB gzip).
- **SC-004** The existing e2e suite passes unchanged.

## Out of scope

- An intro on reading pages, sound, a "don't show again" setting, a replay control on the live site.

## Open questions

None.
