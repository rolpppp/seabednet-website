import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export type BadgeStatus = "ready" | "processing" | "failed" | "neutral" | "null";

/**
 * The word carries the meaning (DS 9.10: never colour alone). v5 has no status colours (DS 6.3: no red, found/worse
 * only in the count and Compare), so the dot is quiet: --text-3, the notice text for a failure.
 */
const dot: Record<BadgeStatus, string> = {
  ready: "bg-muted-foreground",
  processing: "bg-muted-foreground",
  failed: "bg-notice-foreground",
  neutral: "bg-muted-foreground",
  // A hollow dot for a null result ("No detectable difference").
  null: "border border-muted-foreground",
};

type BadgeProps = Omit<ComponentProps<"span">, "children"> & { status: BadgeStatus; children: string };

/** DS 9.10: status only, --r-tag, micro 500, 3 x 8 px padding, a 6 px dot, always a word. */
export function Badge({ status, className, children, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-tag bg-secondary px-2 py-[3px] text-micro font-medium text-foreground",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dot[status])} />
      {children}
    </span>
  );
}
