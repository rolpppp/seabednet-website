import { clsx } from "clsx";
import { CheckIcon } from "@/components/icons";
import { copy } from "@/lib/predict/copy";

/**
 * DS 9.16, FR-003: the three steps on navy. The current step has aria-current="step"; a done step shows a check and
 * says "done" to screen readers. State never by colour alone: the numeral and the check carry it.
 */
export function StepList({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="flex flex-col gap-5">
      {copy.steps.map((s, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "next";
        return (
          <li
            key={s.title}
            aria-current={state === "current" ? "step" : undefined}
            className="relative flex gap-3.5 not-last:before:absolute not-last:before:top-7 not-last:before:-bottom-4 not-last:before:left-3 not-last:before:w-px not-last:before:bg-border"
          >
            <span
              aria-hidden="true"
              className={clsx(
                "grid size-6 shrink-0 place-items-center rounded-full text-micro font-medium num transition-colors duration-micro ease-out",
                state === "current" && "bg-cue text-side-bg",
                state === "done" && "bg-side-done text-cue",
                state === "next" && "border border-side-ring text-muted-foreground",
              )}
            >
              {state === "done" ? <CheckIcon className="size-3.5" /> : n}
            </span>
            <div className="flex flex-col gap-0.5 pt-px">
              <p
                className={clsx(
                  "text-body font-medium",
                  state === "current" && "text-side-heading",
                  state === "next" && "text-text-2",
                )}
              >
                {s.title}
                {state === "done" ? <span className="sr-only"> ({copy.stepDone})</span> : null}
              </p>
              <p className="text-small text-muted-foreground">{s.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
