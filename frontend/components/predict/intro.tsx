"use client";

// 011: the intro on `/` (DS 12.1, plan 4.2-4.3). The overlay is server HTML, hidden until the gate script
// (intro-gate.tsx) shows it, so its first two acts are CSS animations that start at first paint. This component runs
// only the exit: it measures where the title lands, hands the numbers to CSS, and removes everything when the
// animations have finished (FR-006). Without the gate (seen in this tab, reduced motion, no JS, automation) it
// renders nothing.
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { copy } from "@/lib/predict/copy";
import {
  clipInset,
  glide,
  INTRO_CLAIM,
  INTRO_GATE_ID,
  INTRO_SEEN_KEY,
  parseDuration,
  sideBox,
} from "@/lib/predict/intro";

const CORNERS = ["tl", "tr", "bl", "br"] as const;
// FR-004: any of these skips. Listened to in the capture phase and never prevented, so a Tab still moves focus.
const SKIP_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

const index = (i: number) => ({ "--i": i }) as CSSProperties;

/** A slightly irregular closed outline, like a mask edge, drawn from the left (the result trace, DS 12). */
function TraceOutline() {
  return (
    <svg className="intro-trace" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path pathLength={1} d="M0 54C0 23 10 3 44 2L160 0C192-1 200 16 200 47C200 78 190 99 156 100L40 98C8 97 0 82 0 54Z" />
    </svg>
  );
}

export function Intro() {
  const ref = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const overlay = ref.current;
    const gate = document.getElementById(INTRO_GATE_ID);
    if (!overlay || !gate) {
      setDone(true);
      return;
    }
    (window as unknown as Record<string, unknown>)[INTRO_CLAIM] = true;
    overlay.hidden = false;

    const root = document.documentElement;
    const page = document.querySelector<HTMLElement>("[data-intro-page]");
    const items: HTMLElement[] = [];
    let phase: "in" | "exit" | "done" = "in";
    let timer = 0;

    const finish = () => {
      if (phase === "done") return;
      phase = "done";
      window.clearTimeout(timer);
      SKIP_EVENTS.forEach((t) => window.removeEventListener(t, skip, true));
      delete root.dataset.intro;
      items.forEach((el) => el.style.removeProperty("--intro-i"));
      gate.remove();
      try {
        sessionStorage.setItem(INTRO_SEEN_KEY, "1");
      } catch {
        // Storage blocked: the intro may play again on the next load; it is still skippable (spec edge cases).
      }
      setDone(true);
    };

    const exit = (fast: boolean) => {
      if (phase !== "in") return;
      phase = "exit";
      window.clearTimeout(timer);
      const title = overlay.querySelector<HTMLElement>(".intro-title");
      const h1 = page?.querySelector<HTMLElement>("[data-intro-side] h1");
      const head = h1?.closest<HTMLElement>("[data-intro-side]");
      if (!page || !title || !h1 || !head) return finish();
      const aside = [...page.querySelectorAll<HTMLElement>("[data-intro-side]")].find((el) => el !== head);

      // Acts 1-2 jump to their end state, so the title is measured untransformed.
      overlay.dataset.phase = "settled";
      const g = glide(title.getBoundingClientRect(), h1.getBoundingClientRect());
      const box = sideBox(head.getBoundingClientRect(), aside?.getBoundingClientRect() ?? null);
      overlay.style.setProperty("--intro-dx", `${g.dx}px`);
      overlay.style.setProperty("--intro-dy", `${g.dy}px`);
      overlay.style.setProperty("--intro-s", String(g.s));
      overlay.style.setProperty("--intro-clip", clipInset(box, window.innerWidth, window.innerHeight));
      for (const selector of ["[data-intro-work] > *", "[data-intro-side] > :not(h1)"]) {
        page.querySelectorAll<HTMLElement>(selector).forEach((el, i) => {
          el.style.setProperty("--intro-i", String(i));
          items.push(el);
        });
      }

      overlay.dataset.phase = "exit";
      root.dataset.intro = fast ? "exit-fast" : "exit";
      gate.remove();

      // The exit is all CSS; wait for every finite animation it started, then clean up.
      requestAnimationFrame(() => {
        if (phase !== "exit") return;
        const running = [overlay, page]
          .flatMap((el) => el.getAnimations({ subtree: true }))
          .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
        void Promise.allSettled(running.map((a) => a.finished)).then(finish);
      });
    };

    // Before the glide a skip starts it at double speed; during it, a skip ends the intro (DS 12.1).
    const skip = () => (phase === "in" ? exit(true) : finish());
    SKIP_EVENTS.forEach((t) => window.addEventListener(t, skip, { capture: true, passive: true }));

    // The hold is counted from navigation start, which is about when acts 1-2 began.
    const hold = parseDuration(getComputedStyle(root).getPropertyValue("--ds-d-intro-hold"));
    timer = window.setTimeout(() => exit(false), Math.max(0, hold - performance.now()));

    return () => {
      window.clearTimeout(timer);
      SKIP_EVENTS.forEach((t) => window.removeEventListener(t, skip, true));
    };
  }, []);

  if (done) return null;

  const words = copy.introSlogan.split(" ");
  return (
    <div ref={ref} data-intro-overlay="" hidden aria-hidden="true">
      <div className="intro-ground" />
      <div className="intro-stage">
        <p className="intro-title">
          {[...copy.title].map((c, i) => (
            <span key={i} className="intro-ch" style={index(i)}>
              {c === " " ? " " : c}
            </span>
          ))}
          {CORNERS.map((c) => (
            <span key={c} className="intro-corner" data-c={c} />
          ))}
        </p>
        <p className="intro-slogan">
          {words.map((w, i) => {
            const hl = w === copy.introHighlight;
            return (
              <Fragment key={i}>
                <span className="intro-w" style={index(i)} data-hl={hl ? "" : undefined}>
                  {hl ? <TraceOutline /> : null}
                  {w}
                </span>
                {i < words.length - 1 ? " " : null}
              </Fragment>
            );
          })}
        </p>
      </div>
    </div>
  );
}
