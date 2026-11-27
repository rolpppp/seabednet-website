import { clsx } from "clsx";

/** Bar widths of the four rows, in percent: varied so the rows read as a list. */
const ROWS = [58, 44, 66, 38];

/** DS 9.19: four hairline-separated placeholder rows before a result. They breathe while a run is going. */
export function ResultSkeleton({ breathing }: { breathing: boolean }) {
  return (
    <ul aria-hidden="true" className={clsx("flex flex-col divide-y divide-border", breathing && "animate-breathe-slow")}>
      {ROWS.map((w) => (
        <li key={w} className="flex items-center gap-3 py-4">
          <span className="size-2 shrink-0 rounded-full bg-muted" />
          <span className="h-2.5 rounded-tag bg-muted" style={{ width: `${w}%` }} />
          <span className="ml-auto h-2.5 w-9 rounded-tag bg-muted" />
        </li>
      ))}
    </ul>
  );
}
