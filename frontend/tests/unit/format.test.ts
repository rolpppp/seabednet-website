// U-01, U-02, U-03 and date formatting (006 plan §9 "Formatting"). The values here are test inputs, not thesis numbers.
import { describe, expect, test } from "vitest";
import { formatMetric, roundHalfUp } from "@/lib/results/format";

const MINUS = "−";

describe("roundHalfUp", () => {
  test("rounds on the decimal string, not the binary value", () => {
    // 0.6455 is stored as 0.64549999…; toFixed(3) gives "0.645" or "0.646" depending on the engine.
    expect(roundHalfUp(0.6455, 3)).toBe("0.646");
    expect(roundHalfUp(1.005, 2)).toBe("1.01");
    expect(roundHalfUp(0.125, 2)).toBe("0.13");
  });

  test("pads with zeros and carries", () => {
    expect(roundHalfUp(0.5, 4)).toBe("0.5000");
    expect(roundHalfUp(0.99996, 4)).toBe("1.0000");
    expect(roundHalfUp(9.9995, 3)).toBe("10.000");
    expect(roundHalfUp(352, 0)).toBe("352");
  });

  test("handles exponent notation", () => {
    expect(roundHalfUp(1e-7, 4)).toBe("0.0000");
    expect(roundHalfUp(5e-5, 4)).toBe("0.0001");
    expect(roundHalfUp(1.5e21, 0)).toBe("1500000000000000000000");
  });

  test("rounds halves away from zero for negatives", () => {
    expect(roundHalfUp(-0.00005, 4)).toBe("-0.0001");
    expect(roundHalfUp(-0.6453, 3)).toBe("-0.645");
  });
});

describe("formatMetric", () => {
  test("U-01: fractions get 4 dp in tables and 3 dp in prose", () => {
    expect(formatMetric(0.6453, "fraction", "table4")).toBe("0.6453");
    expect(formatMetric(0.638, "fraction", "table4")).toBe("0.6380");
    expect(formatMetric(0.6453, "fraction", "prose3")).toBe("0.645");
    expect(formatMetric(0.638, "fraction", "prose3")).toBe("0.638");
  });

  test("U-01: percents get 2 dp", () => {
    expect(formatMetric(64.1, "percent", "percent2")).toBe("64.10");
    expect(formatMetric(66.456, "percent", "table4")).toBe("66.46");
    expect(formatMetric(66.454, "percent", "prose3")).toBe("66.45");
  });

  test("U-01: params are 'N M', integer when whole, else 1 dp", () => {
    expect(formatMetric(352, "fraction", "params")).toBe("352 M");
    expect(formatMetric(341.5, "fraction", "params")).toBe("341.5 M");
    expect(formatMetric(58.04, "fraction", "params")).toBe("58.0 M");
  });

  test("U-01: deltas are signed, 4 dp", () => {
    expect(formatMetric(0.0412, "fraction", "delta")).toBe("+0.0412");
    expect(formatMetric(-0.0027, "fraction", "delta")).toBe(`${MINUS}0.0027`);
    expect(formatMetric(0, "fraction", "delta")).toBe("0.0000");
    // Rounds to zero: no sign on a zero.
    expect(formatMetric(-0.00001, "fraction", "delta")).toBe("0.0000");
  });

  test("U-02: no ASCII hyphen before a digit in a delta; U+2212 instead", () => {
    for (const v of [-0.0001, -0.03, -0.5, -1.25, -0.00005]) {
      const text = formatMetric(v, "fraction", "delta");
      expect(text).not.toMatch(/-\d/);
      expect(text.startsWith(MINUS)).toBe(true);
    }
  });

  test("U-03: percent values are never rescaled", () => {
    expect(formatMetric(64.1, "percent", "percent2")).toBe("64.10");
    expect(formatMetric(64.1, "percent", "table4")).not.toMatch(/^0\./);
    expect(formatMetric(0.641, "percent", "percent2")).toBe("0.64");
    // A fraction asked for as percent2 is not multiplied by 100 either.
    expect(formatMetric(0.641, "fraction", "percent2")).toBe("0.64");
  });

  test("dates: the ISO date as written in generated_at or mtime, no time-zone shift", () => {
    expect(formatMetric("2026-10-29T13:00:00Z", "fraction", "date")).toBe("2026-10-29");
    expect(formatMetric("2026-10-29T01:00:00+08:00", "fraction", "date")).toBe("2026-10-29");
    expect(formatMetric("2026-10-29T23:30:00.123-05:00", "fraction", "date")).toBe("2026-10-29");
  });

  test("refuses a value of the wrong kind", () => {
    expect(() => formatMetric("not a date", "fraction", "date")).toThrow();
    expect(() => formatMetric(0.5, "fraction", "date")).toThrow();
    expect(() => formatMetric("0.5", "fraction", "table4")).toThrow();
    expect(() => formatMetric(Number.NaN, "fraction", "table4")).toThrow();
  });
});
