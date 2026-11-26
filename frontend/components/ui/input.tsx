import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** DS 6.1: --control-border at rest, --control-border-hover on hover; focus = border and a 1 px --ring shadow. No glow. */
export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-control border border-input bg-card px-3 text-body text-foreground",
        "hover:border-input-hover placeholder:text-muted-foreground disabled:border-border disabled:text-muted-foreground",
        "pointer-coarse:min-h-11",
        "focus-visible:border-ring focus-visible:shadow-[0_0_0_1px_var(--ring)]",
        className,
      )}
      {...props}
    />
  );
}
