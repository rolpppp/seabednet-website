// DS 8 (amended 2026-11-27): every find has its own colour, by its number in the list (score order, highest first).
// Finds 1–20 take the default palette (`--ds-class-1` … `--ds-class-20` in globals.css); from find 21 on, colours are
// generated, so no two finds share one. Separate boxes, never linked to a find (C-Art. IV.5), share one neutral colour.

/** The default overlay palette's length. */
export const PALETTE_SIZE = 20;

/** The colour of the separate box layer (a model that draws boxes and outlines). */
export const BOX_COLOUR = "var(--ds-box)";

const GOLDEN_ANGLE = 137.508;
/** Hues kept clear of the water's blue-green (DS 8): generated colours use the 290° outside [165°, 235°). */
const WATER_FROM = 165;
const WATER_TO = 235;
const OPEN_ARC = 360 - (WATER_TO - WATER_FROM);

/** Hue in degrees for the n-th generated colour (n ≥ 0), outside the water band. */
export function generatedHue(n: number): number {
  const along = (n * GOLDEN_ANGLE) % OPEN_ARC;
  return (WATER_TO + along) % 360;
}

/** The colour of find `index` (0-based, in list order) as a CSS value. */
export function findColour(index: number): string {
  if (index < PALETTE_SIZE) return `var(--ds-class-${index + 1})`;
  return `oklch(0.82 0.14 ${generatedHue(index - PALETTE_SIZE).toFixed(1)})`;
}
