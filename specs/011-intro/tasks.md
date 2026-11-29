# 011 — Intro: tasks

**Feature:** 011-intro · **Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md) · **Written:** 2026-11-29

Format: `- [ ] Tnnn [P] <description> — files: <paths> — satisfies: <ids>`. Paths are relative to the repo root.

## Phase 1 — Design and docs

- [x] T001 Amend DS §1, §4 and add §12.1 (intro, tokens) — files: `docs/design-system.md` — satisfies: C-Art. II.4
- [x] T002 [P] Write spec, plan and tasks; add 011 to the roadmap — files: `specs/011-intro/*`, `specs/README.md`

## Phase 2 — Tests first

- [x] T003 [P] Write failing unit tests for the helpers and the gate script — files:
  `frontend/tests/unit/predict-intro.test.ts` — satisfies: FR-001, FR-007, FR-009
- [x] T004 [P] Write failing e2e tests for US1–US3, SC-001, SC-002 — files: `frontend/tests/e2e/predict-intro.spec.ts`

## Phase 3 — Implement

- [x] T005 Add intro tokens, keyframes, overlay styles and the reduced-motion guard — files: `frontend/app/globals.css`
  — satisfies: FR-002, FR-008
- [x] T006 Add the slogan to the copy — files: `frontend/lib/predict/copy.ts` — satisfies: FR-002
- [x] T007 Add constants, gate script and geometry helpers — files: `frontend/lib/predict/intro.ts` — satisfies:
  FR-001, FR-007, FR-009 (T003 passes)
- [x] T008 Add the gate and the overlay components; render them in the predict layout — files:
  `frontend/components/predict/intro-gate.tsx`, `frontend/components/predict/intro.tsx`,
  `frontend/app/(predict)/layout.tsx` — satisfies: FR-002–FR-006
- [x] T009 Add the page hooks — files: `frontend/components/predict/predict-app.tsx` — satisfies: FR-006 (T004 passes)

## Phase 4 — Gate

- [x] T010 `pnpm check` green, including the unchanged e2e suite and the JS budget — satisfies: SC-003, SC-004
- [ ] T011 (Rolf) Manual pass: watch it on a wide screen and a phone, skip with mouse and keyboard, try VoiceOver or
  NVDA — satisfies: C-Art. III.2
