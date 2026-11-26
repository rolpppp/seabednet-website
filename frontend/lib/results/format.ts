// Every number and date the site prints goes through formatMetric (006 plan §9 "Formatting"). One place, named
// policies. Q1 (decimal policy) is open: changing a policy is a one-line change below.
import type { Metric } from "@/lib/site-data/types.generated";

/** Fractions in tables and the Sources panel. */
export const TABLE_DP = 4;
/** Fractions in sentences and plot labels. */
export const PROSE_DP = 3;
/** Values whose unit is percent, wherever they appear. Never rescaled. */
export const PERCENT_DP = 2;
/** Deltas between configurations; assumed fractions (schema conflict S2). */
export const DELTA_DP = 4;

export type Unit = Metric["unit"];
export type Fmt = "table4" | "prose3" | "percent2" | "params" | "delta" | "date";

/** U+2212, the typographic minus. An ASCII hyphen never precedes a digit in a delta (U-02). */
const MINUS = "−";

/** The shortest decimal string for a non-negative finite number, without exponent notation. */
function plainDecimal(abs: number): string {
  const text = String(abs);
  const m = /^(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!m) return text;
  const digits = (m[1] ?? "") + (m[2] ?? "");
  const point = (m[1] ?? "").length + Number(m[3]);
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return digits + "0".repeat(point - digits.length);
  return `${digits.slice(0, point)}.${digits.slice(point)}`;
}

/**
 * Rounds to `dp` decimals on the decimal string, half away from zero, so 0.6455 gives "0.646" whatever its binary
 * value. No raw toFixed. A result of zero carries no sign.
 */
export function roundHalfUp(value: number, dp: number): string {
  if (!Number.isFinite(value)) throw new Error(`roundHalfUp: ${value} is not a finite number`);
  const negative = value < 0;
  const [whole = "0", fraction = ""] = plainDecimal(Math.abs(value)).split(".");
  const padded = fraction.padEnd(dp + 1, "0");
  let scaled = BigInt(whole + padded.slice(0, dp));
  if (Number(padded[dp]) >= 5) scaled += BigInt(1);

  const digits = scaled.toString().padStart(dp + 1, "0");
  const text = dp === 0 ? digits : `${digits.slice(0, -dp)}.${digits.slice(-dp)}`;
  return negative && scaled !== BigInt(0) ? `-${text}` : text;
}

function decimals(unit: Unit, fractionDp: number): number {
  return unit === "percent" ? PERCENT_DP : fractionDp;
}

/** The ISO date (YYYY-MM-DD) exactly as written in a date-time string, so no time zone moves it. */
function isoDate(value: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T/.exec(value);
  if (!m || Number.isNaN(Date.parse(value))) throw new Error(`formatMetric: "${value}" is not an ISO date-time`);
  return m[1] as string;
}

/**
 * Formats a value for display. `unit` is the metric's own unit; percent values keep their scale (U-03).
 * - `table4` / `prose3`: fractions at 4 / 3 dp; percents at 2 dp.
 * - `percent2`: 2 dp, value as given.
 * - `params`: "352 M", or 1 dp when not whole.
 * - `delta`: signed, U+2212 for negatives, 4 dp.
 * - `date`: the ISO date of a `generated_at` or `mtime` string.
 */
export function formatMetric(value: number | string, unit: Unit, fmt: Fmt): string {
  if (fmt === "date") {
    if (typeof value !== "string") throw new Error(`formatMetric: a date needs a date-time string, got ${value}`);
    return isoDate(value);
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`formatMetric: "${fmt}" needs a finite number, got ${JSON.stringify(value)}`);
  }
  switch (fmt) {
    case "table4":
      return roundHalfUp(value, decimals(unit, TABLE_DP));
    case "prose3":
      return roundHalfUp(value, decimals(unit, PROSE_DP));
    case "percent2":
      return roundHalfUp(value, PERCENT_DP);
    case "params":
      return `${Number.isInteger(value) ? String(value) : roundHalfUp(value, 1)} M`;
    case "delta": {
      const text = roundHalfUp(value, DELTA_DP);
      if (/^0\.?0*$/.test(text)) return text;
      return text.startsWith("-") ? MINUS + text.slice(1) : `+${text}`;
    }
  }
}
