"use client";

import { useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type FootnoteProps = {
  marker: string | number;
  /** One bold line saying where the claim comes from. */
  summary: string;
  /** Run IDs, shown in mono under the summary. */
  runs?: string[];
};

/**
 * DS 9.7. An inline superscript marker in --accent; provenance appears on hover, focus or tap. Closed = display:none, so it never
 * causes horizontal scroll. Under 560 px the popover docks to the bottom of the viewport with a 16 px inset.
 */
export function Footnote({ marker, summary, runs }: FootnoteProps) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = () => {
    clearTimeout(closeTimer.current);
    setOpen(true);
  };
  // A short delay lets the pointer cross the gap between the marker and the popover.
  const hideSoon = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  };

  return (
    <Popover open={open} onOpenChange={(next) => (next ? show() : setOpen(false))}>
      <sup className="text-[0.7em] leading-none">
        <PopoverTrigger asChild>
          <button
            ref={trigger}
            type="button"
            aria-label={`Note ${marker}`}
            onClick={(e) => {
              // Opening is idempotent so a touch tap (hover, then click) does not toggle it shut again.
              e.preventDefault();
              show();
            }}
            onFocus={show}
            onBlur={hideSoon}
            onMouseEnter={show}
            onMouseLeave={hideSoon}
            className="relative px-0.5 font-medium text-primary pointer-coarse:min-h-0 pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-coarse:after:content-['']"
          >
            {marker}
          </button>
        </PopoverTrigger>
      </sup>
      {/* Portal target. Under 560 px the Popper wrapper inside it is re-pinned to the viewport bottom. */}
      <span
        ref={setHost}
        className="contents max-[560px]:[&_[data-radix-popper-content-wrapper]]:bottom-4! max-[560px]:[&_[data-radix-popper-content-wrapper]]:left-4! max-[560px]:[&_[data-radix-popper-content-wrapper]]:right-4! max-[560px]:[&_[data-radix-popper-content-wrapper]]:top-auto! max-[560px]:[&_[data-radix-popper-content-wrapper]]:min-w-0! max-[560px]:[&_[data-radix-popper-content-wrapper]]:transform-none!"
      />
      <PopoverContent
        container={host}
        forceMount
        hidden={!open}
        data-footnote-content=""
        className="w-70 max-[560px]:w-auto"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={() => trigger.current?.focus()}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
      >
        <p className="font-semibold text-foreground">{summary}</p>
        {runs && runs.length > 0 ? (
          <p className="mt-2 flex flex-col gap-1">
            {runs.map((run) => (
              <span key={run} className="text-code text-muted-foreground">
                {run}
              </span>
            ))}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
