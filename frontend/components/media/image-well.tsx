import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type WellRadius = "well" | "compact" | "thumb" | "dot";

/** DS 7: 18 px on the predict page, 12 in grids, 7 for thumbnails. */
const radius: Record<WellRadius, string> = {
  well: "rounded-well",
  compact: "rounded-control",
  thumb: "rounded-tag",
  dot: "rounded-full",
};

type ImageWellProps = {
  /** Text alternative: the scene and the counts. Applied as role="img" aria-label (DS 13). */
  description: string;
  /** The image/canvas layer. */
  children?: ReactNode;
  /** The SVG layer for boxes and masks. */
  overlay?: ReactNode;
  /** While a run is in progress the content dims to 50 % (DS 9.14). */
  running?: boolean;
  radius?: WellRadius;
  /** The deep well shadow. Only the predict page's well has it (DS 7, 9.14). */
  elevated?: boolean;
  className?: string;
};

/** DS 9.14: the neutral --well surface, 4:3. It is the only surface that touches an image; no UI colour goes inside. */
export function ImageWell({
  description,
  children,
  overlay,
  running = false,
  radius: r = "well",
  elevated = false,
  className,
}: ImageWellProps) {
  return (
    <div
      role="img"
      aria-label={description}
      data-slot="image-well"
      className={cn("relative isolate aspect-4/3 w-full overflow-hidden bg-well", radius[r], elevated && "shadow-well", className)}
    >
      {children ? (
        <div className={cn("absolute inset-0 transition-opacity duration-reveal ease-expo", running && "opacity-50")}>{children}</div>
      ) : null}
      {overlay ? (
        <div className={cn("absolute inset-0 transition-opacity duration-reveal ease-expo", running && "opacity-50")}>{overlay}</div>
      ) : null}
    </div>
  );
}
