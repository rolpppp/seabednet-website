import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type WellRadius = "well" | "compact" | "thumb" | "dot";

const radius: Record<WellRadius, string> = {
  well: "rounded-well",
  compact: "rounded-card",
  thumb: "rounded-control",
  dot: "rounded-full",
};

type ImageWellProps = {
  /** Text alternative: the scene and the counts. Applied as role="img" aria-label (DS 13). */
  description: string;
  /** The image/canvas layer. */
  children?: ReactNode;
  /** The SVG layer for boxes and masks. */
  overlay?: ReactNode;
  /** While a run is in progress the overlay dims (DS 9.14). */
  running?: boolean;
  radius?: WellRadius;
  className?: string;
};

/** DS 9.14: the neutral --well surface, 4:3. It is the only surface that touches an image; nothing teal goes inside. */
export function ImageWell({ description, children, overlay, running = false, radius: r = "well", className }: ImageWellProps) {
  return (
    <div
      role="img"
      aria-label={description}
      data-slot="image-well"
      className={cn("relative isolate aspect-4/3 w-full overflow-hidden bg-well", radius[r], className)}
    >
      {children ? <div className="absolute inset-0">{children}</div> : null}
      {overlay ? (
        <div className={cn("absolute inset-0 transition-opacity duration-ui ease-out", running && "opacity-30")}>{overlay}</div>
      ) : null}
    </div>
  );
}
