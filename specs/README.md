# SeaBed Lens — specs

One folder per feature. Each starts with an accepted `spec.md` (what and why). Agents then add `plan.md` (how),
`tasks.md` (ordered steps) and, where needed, `research.md`, `data-model.md`, `contracts/` and `quickstart.md`.
The layout follows GitHub Spec Kit's conventions, so its commands work here, but nothing depends on installing it.

## Build order

| # | Feature | Phase | Depends on | GPU? | Done when |
|---|---|---|---|---|---|
| 001 | [Foundation and design system](001-foundation/spec.md) | 1 | — | no | Scaffold runs; tokens, fonts, nav, footer, base components and CI (lint, types, tests, axe) are in place |
| 002 | [Site data export](002-site-data/spec.md) | 1 | — | no | `site_data.json` is generated from the thesis results and validates against its schema |
| 006 | [Results](006-results/spec.md) | 1 | 001, 002 | no | Results page renders every table and figure from `site_data.json` |
| 007 | [About](007-about/spec.md) | 1 | 001 | no | About page with exact title, byline, BibTeX, credits |
| 010 | [Predict (front door)](010-predict/spec.md) | 1→2 | 001, 002 (numbers), 003 (live) | 2 only | `/` takes a photo, runs any of the six trained models or two in Compare, and shows outlines, boxes and the list; built on a dev mock first |
| 011 | [Intro](011-intro/spec.md) | 1 | 010 | no | `/` opens with a once-per-tab, skippable intro (DS §12.1); no intro with reduced motion or without JS |
| 003 | [Inference service](003-inference-service/spec.md) | 2 | — | yes | Runs on the lab PC's GPU; `POST /predict` works for all six variants (contract v2); parity check passes on 20 test images |
| 004 | [Home](004-home/spec.md) | — | — | — | **Superseded by 010** |
| 005 | [Try it](005-try-it/spec.md) | later | 010 | yes | Partly superseded by 010; the rest (samples, threshold, ground truth, downloads) to be revised onto DS v5 |
| 008 | [Component Lab](008-component-lab/spec.md) | later | 010 | yes | Partly superseded by 010; side by side and the difference view to be revised onto DS v5 |
| 009 | [Explore](009-explore/spec.md) | 5 | 002, 003 | no | Gallery with filters and the JODD-Seg dataset table |

**v1 / MVP (thesis milestone):** 001, 002, 003, 006, 007, 010. 010 replaced 004 and the core of 005 and 008 on
2026-11-24, with the move to DS v5. 001, 002, 006, 007 and 010 (on its mock) can proceed in parallel.

## Workflow per feature

```
Rolf: accept spec.md ──► agent: clarify questions ──► agent: plan.md ──► Rolf: review
      ──► agent: tasks.md ──► Rolf: review ──► agent: implement + tests ──► agent: hand-over block
      ──► Rolf: review diff, run the block (git add + git commit), push

Every step that produces files ends with a hand-over block (CLAUDE.md §1):
    git add specs/005-try-it/plan.md
    git commit -m "feat: add try it implementation plan"
```

| Step | Spec Kit command (optional) | Output | Gate |
|---|---|---|---|
| Clarify | `/speckit.clarify` | Answers folded into `spec.md` | No `[NEEDS CLARIFICATION]` left that blocks planning |
| Plan | `/speckit.plan` | `plan.md` (+ research, data model, contracts, quickstart) | Rolf approves; constitution check passes |
| Tasks | `/speckit.tasks` | `tasks.md` | Each task names files and the FR / scenario it serves |
| Check | `/speckit.analyze` | Report | No conflicts between spec, plan, tasks, constitution |
| Implement | `/speckit.implement` | Code + tests, tasks ticked | All tests and the a11y check pass |
| Hand over | — | `git add` lines + `git commit -m "<feat|fix|refactor|del>: <message>"` | Rolf runs it and pushes |

Agents never create branches or commits (constitution Article V). Rolf creates a branch per feature if he wants one,
for example `001-foundation`.

## Spec conventions

- **Sections:** Summary · User scenarios (prioritised stories with Given/When/Then acceptance scenarios) · Edge cases ·
  Functional requirements (`FR-NNN`) · Key entities · Success criteria (`SC-NNN`, measurable) · Out of scope ·
  Open questions.
- `[NEEDS CLARIFICATION: …]` marks a decision only Rolf can make.
- "DS §n" refers to `docs/design-system.md`; "C-Art. n" to the constitution; "Handoff §n" to
  `WEBSITE_HANDOFF_SEABED_LENS.md`; "Plan §n" to `WEBSITE_PLAN_2026-10-27.md`.
- Specs describe behaviour, not implementation. Framework choices live in `plan.md`.

## Open questions that block more than one feature

1. **Showing JODD images** — the dataset is CC BY-NC-SA 4.0 (scientific or educational use; attribution; non-commercial;
   derivatives share alike). Rolf to confirm the site will meet those terms, then `SAMPLES_ENABLED=true`. Affects
   samples on the predict page (010, later) and 009.
2. ~~Hosting~~ — resolved 2026-10-29: **the lab PC** (RTX 4070 Ti). The site is deployed for the final defence, when
   training is over, so the GPU is dedicated to it. Access resolved 2026-11-27: private, by SSH port forward (see 5).
3. ~~Adviser's name~~ — resolved: John Paul T. Yusiong, PhD.
4. ~~Upload retention~~ — resolved 2026-11-24: **deleted as soon as the result is sent**; the browser re-sends the photo
   when the visitor changes model (010 FR-016). Needs the matching change in 003 and constitution Art. VIII.1.
5. ~~Public before the defence? Domain?~~ — resolved 2026-11-27: never public, no domain. The live site is only
   needed to record the demo video; it runs on the lab PC and Rolf reaches it by SSH port forward (003 FR-015).
