import { cn } from "@/lib/cn";

/**
 * DS 9.8: a value or variant that does not exist yet, in sans like everything else. The text says what is missing ("Pending ablation",
 * "Pending export"); the dashed underline (.ph) says it is unfinished. Constitution Art. I.6.
 */
export function Pending({ children, disabled = false, className }: { children: string; disabled?: boolean; className?: string }) {
  return (
    <span className={cn("ph", disabled && "text-muted-foreground", className)} aria-disabled={disabled ? "true" : undefined}>
      {children}
    </span>
  );
}
