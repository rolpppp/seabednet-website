import type { ReactNode } from "react";
import { ChevronIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

type CollapsibleProps = {
  summary: ReactNode;
  count?: number;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * DS 9.9. Native <details>: works without JavaScript and gives keyboard and screen-reader behaviour for free.
 * Height and opacity animate through ::details-content where supported; elsewhere it snaps.
 */
export function Collapsible({ summary, count, defaultOpen = false, className, children }: CollapsibleProps) {
  return (
    <details
      data-slot="collapsible"
      open={defaultOpen}
      className={cn(
        "group [interpolate-size:allow-keywords]",
        "details-content:h-0 details-content:overflow-clip details-content:opacity-0",
        "details-content:transition-[height,opacity,content-visibility] details-content:duration-ui details-content:ease-out details-content:transition-discrete",
        "open:details-content:h-auto open:details-content:opacity-100",
        className,
      )}
    >
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 text-small font-medium text-foreground [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <span className="flex items-center gap-2">
          {count === undefined ? null : <span className="num text-small text-muted-foreground">{count}</span>}
          <ChevronIcon className="size-4 transition-transform duration-chevron ease-out group-open:rotate-180" />
        </span>
      </summary>
      <div className="pb-3 pt-1 text-small">{children}</div>
    </details>
  );
}
