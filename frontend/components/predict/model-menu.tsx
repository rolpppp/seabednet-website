import { clsx } from "clsx";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon } from "@/components/icons";
import { copy } from "@/lib/predict/copy";
import type { PredictModel } from "@/lib/predict/types";

type Props = {
  id?: string;
  label?: string;
  models: PredictModel[];
  value: string;
  /** Each model's headline score, rendered on the server. */
  scores: Record<string, ReactNode>;
  isSelectable: (id: string) => boolean;
  onChoose: (id: string) => void;
  onClose: () => void;
};

/**
 * DS 9.4, FR-018: the model menu, in the flow under the picker. A radio group: the chosen model is checked and has
 * focus on open; arrow keys, Home and End move between the models that can be chosen; Enter or Space chooses; Escape
 * closes (the island returns focus to the picker). Groups come from the data (FR-013); a model without a trained
 * checkpoint is listed, disabled, as "Pending ablation" (C-Art. I.6).
 */
export function ModelMenu({ id, label = copy.menuLabel, models, value, scores, isSelectable, onChoose, onClose }: Props) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    const options = [...(list.current?.querySelectorAll<HTMLElement>('[role="radio"]:not([aria-disabled="true"])') ?? [])];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const last = options.length - 1;
    const next = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: last }[e.key];
    if (next === undefined || options.length === 0) return;
    e.preventDefault();
    options[next > last ? 0 : next < 0 ? last : next]?.focus();
  }

  return (
    <div
      ref={list}
      id={id}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex animate-menu-in flex-col rounded-menu border border-border bg-card p-2 shadow-pop"
    >
      {models.map((m, i) => {
        // A quiet heading where a new group starts; the first group has none.
        const heading = m.group && m.group !== models[i - 1]?.group ? m.group : null;
        const checked = m.id === value;
        const enabled = isSelectable(m.id);
        return (
          <div key={m.id} className="contents">
            {heading ? <p className="px-2.5 pt-3 pb-1 text-micro font-medium text-muted-foreground">{heading}</p> : null}
            <button
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={!enabled || undefined}
              tabIndex={checked ? 0 : -1}
              onClick={() => enabled && onChoose(m.id)}
              className={clsx(
                "grid w-full grid-cols-[1.125rem_1fr_auto] items-start gap-x-2.5 rounded-item p-2.5 text-left transition-colors duration-micro ease-out",
                checked ? "bg-accent" : "hover:bg-secondary",
                !enabled && "cursor-not-allowed hover:bg-transparent",
              )}
            >
              <CheckIcon className={clsx("mt-0.5 size-4.5 text-primary", !checked && "invisible")} />
              <span className="flex min-w-0 flex-col">
                <span data-name className={clsx("text-small font-medium", !enabled && "text-muted-foreground")}>
                  {m.name}
                </span>
                <span className={clsx("text-caption", enabled ? "text-text-2" : "ph text-muted-foreground")}>
                  {enabled ? m.description : copy.pending}
                </span>
              </span>
              {scores[m.id] != null ? (
                <span className="pt-0.5 text-micro num text-muted-foreground">{scores[m.id]}</span>
              ) : null}
            </button>
          </div>
        );
      })}
    </div>
  );
}
