// DS 8: inside the photo, hue means class and nothing else. The most common class (frequency rank 1 in
// site_data.json) gets colour 1. Class names come from the data, never from code (C-Art. IV.9).
import type { ClassRanks } from "./types";

/** The default overlay palette's length (`--ds-class-1` … `--ds-class-20` in globals.css). */
export const PALETTE_SIZE = 20;

/** 1-based palette index for a class: its rank, wrapping past 20; a class site_data doesn't list gets a stable one. */
export function classColourIndex(className: string, ranks: ClassRanks): number {
  let rank = ranks[className];
  if (rank === undefined) {
    rank = 0;
    for (const ch of className) rank = (rank * 31 + ch.charCodeAt(0)) % 9973;
  }
  return ((rank - 1 + PALETTE_SIZE * 500) % PALETTE_SIZE) + 1;
}

/** The class's colour as a CSS value. */
export function classColour(className: string, ranks: ClassRanks): string {
  return `var(--ds-class-${classColourIndex(className, ranks)})`;
}
