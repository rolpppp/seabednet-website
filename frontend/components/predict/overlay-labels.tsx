import { clsx } from "clsx";
import type { CSSProperties } from "react";
import { classColour } from "@/lib/predict/colours";
import { LABEL_LIMIT } from "@/lib/predict/config";
import { copy } from "@/lib/predict/copy";
import type { Find } from "@/lib/predict/finds";
import { labelPlacement } from "@/lib/predict/geometry";
import type { ClassRanks } from "@/lib/predict/types";

type Props = {
  /** Highest score first. */
  finds: Find[];
  ranks: ClassRanks;
  active: string | null;
  shown: boolean;
};

/**
 * DS 8: labels on the photo. The top 3 finds while nothing is active; only the active find while one is hovered or
 * pinned. The top 3 stay mounted (hidden while another find is active) so their entrance plays once per result.
 */
export function OverlayLabels({ finds, ranks, active, shown }: Props) {
  const top = finds.filter((f) => !f.unsure).slice(0, LABEL_LIMIT);
  const extra = active && !top.some((f) => f.id === active) ? finds.find((f) => f.id === active) : undefined;
  return (
    <div aria-hidden="true" className={clsx("pointer-events-none absolute inset-0", !shown && "invisible")}>
      {top.map((f, i) => (
        <Label key={f.id} find={f} ranks={ranks} index={i} enter hidden={active !== null && active !== f.id} />
      ))}
      {extra ? <Label key={extra.id} find={extra} ranks={ranks} index={0} /> : null}
    </div>
  );
}

function Label({ find, ranks, index, enter = false, hidden = false }: { find: Find; ranks: ClassRanks; index: number; enter?: boolean; hidden?: boolean }) {
  const p = labelPlacement(find.bbox);
  const position: CSSProperties = {
    [p.alignRight ? "right" : "left"]: `${p.alignRight ? 100 - p.left : p.left}%`,
    [p.below ? "top" : "bottom"]: `${p.below ? p.top : 100 - p.top}%`,
  };
  return (
    <span
      data-testid="label"
      className={clsx(
        "absolute flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-tag bg-chrome px-2 py-[3px] text-micro font-medium text-chrome-foreground",
        p.below ? "mt-1" : "mb-1",
        enter && "animate-tag-in",
        hidden && "invisible",
      )}
      style={{ ...position, "--c": classColour(find.className, ranks), "--i": index } as CSSProperties}
    >
      <span className="size-1.75 shrink-0 rounded-full bg-(--c)" />
      {find.label}
      <span className="num text-chrome-muted">{copy.percent(find.score)}</span>
    </span>
  );
}
