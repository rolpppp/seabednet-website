import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * DS 9.5. No card, no bordered wrapper. Header cells micro 500 in --text-3; a 1 px --text rule under the header. The wrapper is the scroll container, so it must be focusable and named
 * (axe: scrollable-region-focusable).
 */
export function Table({ label, className, children, ...props }: Omit<ComponentProps<"table">, "aria-label"> & { label: string }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      data-slot="table-region"
      className="w-full overflow-x-auto"
    >
      <table data-slot="table" className={cn("w-full border-collapse text-small", className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  // The rule under the header row is --foreground (DS 9.5); body rows stay hairline.
  return <thead data-slot="table-header" className={cn("[&>tr:last-child]:border-foreground", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={className} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("border-b border-border", className)} {...props} />;
}

type HeadProps = ComponentProps<"th"> & { numeric?: boolean; group?: boolean };

/** `group` is a column-group header (for example the TTA group): centred over its columns, with its own rule. */
export function TableHead({ numeric, group, className, ...props }: HeadProps) {
  return (
    <th
      data-slot="table-head"
      data-numeric={numeric ? "true" : undefined}
      data-group={group ? "true" : undefined}
      scope={group ? "colgroup" : "col"}
      className={cn(
        "whitespace-nowrap px-2 py-2 text-left align-bottom text-micro font-medium text-muted-foreground",
        numeric && "text-right num",
        group && "border-b border-foreground text-center text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

type CellProps = ComponentProps<"td"> & { numeric?: boolean; muted?: boolean; strong?: boolean };

/** `muted` is for test-time-augmentation values (--text-2); `strong` (600) is for the winning or important value. */
export function TableCell({ numeric, muted, strong, className, ...props }: CellProps) {
  return (
    <td
      data-slot="table-cell"
      data-numeric={numeric ? "true" : undefined}
      data-muted={muted ? "true" : undefined}
      data-strong={strong ? "true" : undefined}
      className={cn(
        "px-2 py-2 align-top text-foreground",
        numeric && "text-right num",
        muted && "text-text-2",
        strong && "font-semibold",
        className,
      )}
      {...props}
    />
  );
}
