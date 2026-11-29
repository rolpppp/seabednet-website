// 011 T003: the intro's helpers and its gate script (FR-001, FR-007, FR-009; plan 4.1, 4.3).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  clipInset,
  glide,
  INTRO_CLAIM,
  INTRO_GATE_ID,
  INTRO_SEEN_KEY,
  introGateScript,
  parseDuration,
  sideBox,
} from "@/lib/predict/intro";

describe("parseDuration", () => {
  test("reads ms and s", () => {
    expect(parseDuration("420ms")).toBe(420);
    expect(parseDuration(" 1.2s ")).toBe(1200);
    expect(parseDuration("6s")).toBe(6000);
  });
  test("falls back on anything else", () => {
    expect(parseDuration("", 7)).toBe(7);
    expect(parseDuration("fast", 7)).toBe(7);
    expect(parseDuration("12px", 7)).toBe(7);
  });
});

describe("glide", () => {
  test("moves the top-left corner and scales by height", () => {
    const from = { left: 400, top: 300, right: 1000, bottom: 428 };
    const to = { left: 36, top: 44, right: 186, bottom: 76 };
    expect(glide(from, to)).toEqual({ dx: -364, dy: -256, s: 0.25 });
  });
});

describe("sideBox", () => {
  const head = { left: 0, top: 0, right: 300, bottom: 160 };
  test("wide layout: head and aside share the column, so the box is both", () => {
    expect(sideBox(head, { left: 0, top: 160, right: 300, bottom: 900 })).toEqual({
      left: 0,
      top: 0,
      right: 300,
      bottom: 900,
    });
  });
  test("phone layout: the aside sits below the work area, so the box is the head alone", () => {
    expect(sideBox(head, { left: 0, top: 1400, right: 390, bottom: 1900 })).toEqual(head);
  });
  test("no aside: the head", () => {
    expect(sideBox(head, null)).toEqual(head);
  });
});

describe("clipInset", () => {
  test("leaves the box showing", () => {
    expect(clipInset({ left: 0, top: 0, right: 300, bottom: 900 }, 1440, 900)).toBe("inset(0px 1140px 0px 0px)");
  });
  test("clamps edges past the viewport", () => {
    expect(clipInset({ left: 0, top: -10, right: 390, bottom: 1200 }, 390, 844)).toBe("inset(0px 0px 0px 0px)");
  });
});

describe("gate script", () => {
  let reduced = false;
  const run = () => new Function(introGateScript())();
  const gate = () => document.getElementById(INTRO_GATE_ID);

  beforeEach(() => {
    vi.useFakeTimers();
    reduced = false;
    window.matchMedia = ((q: string) => ({ matches: reduced && q.includes("reduce") })) as typeof window.matchMedia;
    Object.defineProperty(navigator, "webdriver", { value: false, configurable: true });
    document.documentElement.style.setProperty("--ds-d-intro-failsafe", "6s");
    sessionStorage.clear();
    delete (window as unknown as Record<string, unknown>)[INTRO_CLAIM];
  });
  afterEach(() => {
    gate()?.remove();
    vi.useRealTimers();
  });

  test("plays: adds the gate that shows the overlay and hides the page", () => {
    run();
    expect(gate()?.textContent).toContain("[data-intro-overlay]");
    expect(gate()?.textContent).toContain("[data-intro-page]{visibility:hidden}");
  });

  test("not with reduced motion", () => {
    reduced = true;
    run();
    expect(gate()).toBeNull();
  });

  test("not twice in a tab", () => {
    sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    run();
    expect(gate()).toBeNull();
  });

  test("not in an automated browser (FR-009)", () => {
    Object.defineProperty(navigator, "webdriver", { value: true, configurable: true });
    run();
    expect(gate()).toBeNull();
  });

  test("failsafe: removes the gate when nothing claimed it in time (FR-007)", () => {
    run();
    vi.advanceTimersByTime(5999);
    expect(gate()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(gate()).toBeNull();
  });

  test("failsafe: leaves the gate to the component once claimed", () => {
    run();
    (window as unknown as Record<string, unknown>)[INTRO_CLAIM] = true;
    vi.advanceTimersByTime(6000);
    expect(gate()).not.toBeNull();
  });
});
