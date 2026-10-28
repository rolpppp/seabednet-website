"use client";

import type { ComponentProps } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";

/**
 * Seeded with shadcn 4.23.0, then restyled: 10 px radius, --pop-shadow, --popover fill, no border, no slide/zoom
 * keyframes (DS 9.7, DS 12: fade + 2 px over 160 ms). `container` and `forceMount` are passed to the portal so a caller
 * can keep the content mounted but display:none while closed.
 */
function Popover(props: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger(props: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
  className,
  align = "start",
  sideOffset = 6,
  container,
  forceMount,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content> & { container?: HTMLElement | null }) {
  return (
    <PopoverPrimitive.Portal container={container} forceMount={forceMount}>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        forceMount={forceMount}
        className={cn(
          "z-50 rounded-card bg-popover p-3 text-small text-popover-foreground shadow-pop",
          "transition-[opacity,translate] duration-micro ease-out starting:translate-y-0.5 starting:opacity-0",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverTrigger, PopoverContent };
