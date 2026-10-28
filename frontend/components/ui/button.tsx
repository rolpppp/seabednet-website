import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** DS 9.1. No shadow, no ring glow. Press scales to .97 over --ds-d-press; hover only where hover exists. */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap text-small font-medium",
    "transition-transform duration-press ease-out active:scale-97",
    "disabled:pointer-events-none disabled:text-muted-foreground aria-disabled:pointer-events-none aria-disabled:text-muted-foreground",
    "pointer-coarse:min-h-11",
  ],
  {
    variants: {
      variant: {
        primary:
          "rounded-control bg-primary px-4 text-primary-foreground disabled:bg-secondary hover:brightness-90",
        secondary:
          "rounded-control border border-input bg-card px-4 text-foreground disabled:border-border hover:bg-secondary",
        text: "px-1 text-foreground underline decoration-input underline-offset-4",
      },
      size: {
        default: "h-10",
        sm: "h-8",
      },
      arrow: {
        true: "after:inline-block after:transition-transform after:duration-press after:ease-out after:content-['→'/''] hover:after:translate-x-0.5",
        false: "",
      },
    },
    defaultVariants: { variant: "primary", size: "default", arrow: false },
  },
);

type ButtonProps = ComponentProps<"button"> &
  Omit<VariantProps<typeof buttonVariants>, "arrow"> & { arrow?: boolean; asChild?: boolean };

export function Button({ className, variant, size, arrow = false, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, arrow }), className)}
      {...props}
    />
  );
}

export { buttonVariants };
