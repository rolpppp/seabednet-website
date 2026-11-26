import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * DS 9.1. Three levels: primary (the one primary action per view), well (inside the empty image well) and text
 * (everything else). Colours change over --d-micro, the press scales over --d-press; hover only where hover exists.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-control ease-out",
    "aria-disabled:pointer-events-none",
    "pointer-coarse:min-h-11",
  ],
  {
    variants: {
      variant: {
        primary: [
          "h-11 rounded-control bg-primary px-5 text-lead font-medium text-primary-foreground shadow-button",
          "hover:bg-primary-hover hover:shadow-button-hover active:scale-98",
          "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none",
          "aria-disabled:bg-muted aria-disabled:text-muted-foreground aria-disabled:shadow-none",
        ],
        well: [
          "h-11 rounded-control bg-well-button px-5 text-body font-medium text-side-bg",
          "hover:bg-well-button-hover active:scale-97 disabled:cursor-not-allowed",
        ],
        text: [
          "min-h-10 px-1 font-medium text-primary underline decoration-transparent decoration-1 underline-offset-4",
          "hover:text-primary-hover hover:decoration-current active:scale-97",
          "disabled:cursor-not-allowed disabled:text-muted-foreground aria-disabled:text-muted-foreground",
        ],
      },
      // The text level comes in body (default) and small (DS 9.1); primary and well keep their own size.
      size: {
        default: "",
        sm: "",
      },
      arrow: {
        true: "after:inline-block after:transition-transform after:duration-press after:ease-out after:content-['→'/''] hover:after:translate-x-0.5",
        false: "",
      },
    },
    compoundVariants: [
      { variant: "text", size: "default", className: "text-body font-medium" },
      { variant: "text", size: "sm", className: "text-small font-medium" },
    ],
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
