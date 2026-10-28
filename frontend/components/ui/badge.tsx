import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export type BadgeStatus = "ready" | "processing" | "failed" | "neutral" | "null";

/** The dot carries the status colour; the word carries the meaning (DS 9.4: never colour alone). */
const dot: Record<BadgeStatus, string> = {
  ready: "bg-success",
  processing: "bg-warning",
  failed: "bg-destructive",
  neutral: "bg-muted-foreground",
  // A hollow dot for a null result ("No detectable difference").
  null: "border border-muted-foreground",
};

type BadgeProps = Omit<ComponentProps<"span">, "children"> & { status: BadgeStatus; children: string };

/** DS 9.4: status only, 5 px radius, 12 px Inter 500, a 6 px dot, always a word. */
export function Badge({ status, className, children, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-tag bg-secondary px-2 py-[3px] text-caption font-medium text-foreground",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dot[status])} />
      {children}
    </span>
  );
}
