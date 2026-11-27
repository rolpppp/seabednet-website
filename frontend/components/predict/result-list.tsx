import { clsx } from "clsx";
import type { CSSProperties } from "react";
import { classColour } from "@/lib/predict/colours";
import { copy } from "@/lib/predict/copy";
import { findName, rowNote, type Find } from "@/lib/predict/finds";
import type { ClassRanks } from "@/lib/predict/types";

type Props = {
  finds: Find[];
  ranks: ClassRanks;
  /** Highlighted on the photo: hovered or pinned. */
  active: string | null;
  pin: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
};

/**
 * DS 9.17: the finds as a plain list, no card. Each row is a button whose name reads the whole row; hover or focus
 * highlights its find on the photo, a click pins it (aria-pressed). Rows rise in with their finds; meters grow from 0.
 */
export function ResultList({ finds, ranks, active, pin, onHover, onPin }: Props) {
  return (
    <ul aria-label={copy.findsLabel} className="flex flex-col divide-y divide-border">
      {finds.map((f, i) => (
        <li key={f.id} className="animate-row-in" style={{ "--i": i } as CSSProperties}>
          <button
            type="button"
            aria-pressed={pin === f.id}
            aria-label={findName(f)}
            data-active={active === f.id || undefined}
            onPointerEnter={() => onHover(f.id)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(f.id)}
            onBlur={() => onHover(null)}
            onClick={() => onPin(f.id)}
            style={{ "--c": classColour(f.className, ranks) } as CSSProperties}
            className={clsx(
              "-mx-2.5 grid w-[calc(100%+1.25rem)] grid-cols-[0.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-item px-2.5 py-3 text-left transition-colors duration-micro ease-out",
              active === f.id ? "bg-accent" : "hover:bg-secondary",
            )}
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-(--c) ring-1 ring-halo/40" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-body font-medium">{f.label}</span>
              <span className="text-micro text-muted-foreground">{rowNote(f)}</span>
            </span>
            <span className={clsx("text-body font-medium num", f.unsure && "text-muted-foreground")}>
              {copy.percent(f.score)}
            </span>
            <span aria-hidden="true" className="col-start-2 col-end-4 h-[3px] overflow-hidden rounded-tag bg-muted">
              <span
                className={clsx("block h-full animate-grow", f.unsure ? "bg-meter-unsure" : "bg-meter")}
                style={{ width: `${f.score * 100}%`, "--i": i } as CSSProperties}
              />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
