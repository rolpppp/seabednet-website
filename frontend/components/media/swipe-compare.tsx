"use client";

import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { HandleChevronsIcon } from "@/components/icons";
import { ImageWell } from "./image-well";

type SwipeCompareProps = {
  before: ReactNode;
  after: ReactNode;
  beforeLabel?: string;
  afterLabel?: string;
  /** Accessible name of the range input. */
  label: string;
  defaultValue?: number;
};

// DS 9.11: model names in --chrome captions, small 500, 12 px from the top corners. No blur (DS 15).
const caption =
  "pointer-events-none absolute top-3 rounded-tag bg-chrome px-2 py-[3px] text-small font-medium text-chrome-foreground";

/**
 * DS 9.11. The whole image is a transparent range input (its thumb 44 px wide), so drag, touch and arrow keys all work.
 * The 2 px --on-well divider and the 36 px handle follow --pos. Everything here is neutral chrome on the image; the
 * only cue colour is the focus ring around the handle (DS 13).
 */
export function SwipeCompare({ before, after, beforeLabel = "Image", afterLabel = "Model output", label, defaultValue = 50 }: SwipeCompareProps) {
  const [value, setValue] = useState(defaultValue);

  // The browser already steps a range input with the arrow keys; handling them here as well (and cancelling the
  // default) keeps the behaviour identical in every environment, including jsdom.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    setValue((v) => Math.min(100, Math.max(0, v + (e.key === "ArrowRight" ? 1 : -1))));
  };

  return (
    <div data-swipe-compare className="relative" style={{ "--pos": `${value}%` } as CSSProperties}>
      <ImageWell description={label}>
        <div className="absolute inset-0">{before}</div>
        <div className="absolute inset-0 [clip-path:inset(0_0_0_var(--pos))]">{after}</div>
      </ImageWell>
      <span className={`${caption} left-3`}>{beforeLabel}</span>
      <span className={`${caption} right-3`}>{afterLabel}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-label={label}
        onChange={(e) => setValue(Number(e.currentTarget.value))}
        onKeyDown={onKeyDown}
        className="peer absolute inset-0 size-full cursor-ew-resize touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:w-11 [&::-webkit-slider-thumb]:w-11 [&::-webkit-slider-thumb]:appearance-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-(--pos) w-0.5 -translate-x-1/2 bg-on-well shadow-[0_0_0_1px_var(--ds-divider-edge)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-(--pos) top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-on-well text-side-bg shadow-handle peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cue"
      >
        <HandleChevronsIcon className="size-4" />
      </span>
    </div>
  );
}
