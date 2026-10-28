import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** DS 9.2. Focus = border and a 1 px box-shadow in --ring (reads as a 2 px border). No glow. */
export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-control border border-input bg-card px-3 text-small text-foreground",
        "placeholder:text-muted-foreground disabled:border-border disabled:text-muted-foreground",
        "pointer-coarse:min-h-11",
        "focus-visible:border-ring focus-visible:shadow-[0_0_0_1px_var(--ring)]",
        className,
      )}
      {...props}
    />
  );
}
