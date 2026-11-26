import { expect, test } from "@playwright/test";
import { routes } from "./routes";

test.describe("fonts and network", () => {
  for (const route of routes) {
    test(`${route}: everything comes from the app origin`, async ({ page, baseURL }) => {
      const origin = new URL(baseURL!).origin;
      const urls: string[] = [];
      page.on("request", (r) => urls.push(r.url()));
      await page.goto(route, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);

      const foreign = urls.filter((u) => !u.startsWith("data:") && !u.startsWith("blob:") && new URL(u).origin !== origin);
      expect(foreign).toEqual([]);
      for (const u of urls.filter((u) => u.endsWith(".woff2"))) {
        expect(new URL(u).pathname.startsWith("/_next/static/media/")).toBe(true);
      }
    });
  }

  test("computed families resolve to Host Grotesk and JetBrains Mono, both loaded; no Inter or Source Serif", async ({ page }) => {
    await page.goto("/results", { waitUntil: "networkidle" });
    // Force a use of the mono family so the browser loads it.
    const result = await page.evaluate(async () => {
      const probe = document.createElement("code");
      probe.className = "text-code";
      probe.textContent = "x";
      document.body.append(probe);
      await document.fonts.ready;
      const family = (el: Element) => getComputedStyle(el).fontFamily;
      const out = {
        body: family(document.body),
        h1: family(document.querySelector("h1")!),
        code: family(probe),
        declared: [...document.fonts].map((f) => f.family),
        loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family),
      };
      probe.remove();
      return out;
    });
    expect(result.body).toMatch(/host[ _]grotesk/i);
    expect(result.h1).toMatch(/host[ _]grotesk/i);
    expect(result.code).toMatch(/jetbrains[ _]mono/i);
    expect(result.loaded.some((f) => /host[ _]grotesk/i.test(f))).toBe(true);
    expect(result.loaded.some((f) => /jetbrains[ _]mono/i.test(f))).toBe(true);
    for (const family of [result.body, result.h1, ...result.declared]) {
      expect(family).not.toMatch(/inter\b|source[ _]serif/i);
    }
  });

  test("tabular figures: a .num run of 1s is as wide as a run of 8s (R2, DS 5)", async ({ page }) => {
    await page.goto("/results", { waitUntil: "networkidle" });
    const widths = await page.evaluate(async () => {
      const make = (text: string) => {
        const el = document.createElement("span");
        el.className = "num text-body";
        el.style.position = "absolute";
        el.style.whiteSpace = "nowrap";
        el.textContent = text;
        document.body.append(el);
        return el;
      };
      const ones = make("111111");
      const eights = make("888888");
      await document.fonts.ready;
      const out = {
        family: getComputedStyle(ones).fontFamily,
        ones: ones.getBoundingClientRect().width,
        eights: eights.getBoundingClientRect().width,
      };
      ones.remove();
      eights.remove();
      return out;
    });
    console.log(`tabular figures (${widths.family}): 111111 = ${widths.ones}px, 888888 = ${widths.eights}px`);
    expect(widths.family).toMatch(/host[ _]grotesk/i);
    expect(Math.abs(widths.ones - widths.eights)).toBeLessThan(0.5);
  });

  test("blocking the woff2 files keeps the layout stable", async ({ page }) => {
    const measure = () =>
      page.evaluate(() => ({
        scrollWidth: document.body.scrollWidth,
        h1: document.querySelector("h1")!.getBoundingClientRect().height,
      }));

    await page.goto("/results", { waitUntil: "networkidle" });
    const loaded = await measure();

    await page.route("**/*.woff2", (route) => route.abort());
    await page.goto("/results", { waitUntil: "load" });
    const blocked = await measure();

    expect(blocked.scrollWidth).toBe(loaded.scrollWidth);
    expect(Math.abs(blocked.h1 - loaded.h1)).toBeLessThanOrEqual(4);
  });
});
