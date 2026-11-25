import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { routes } from "./routes";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const byImpact: Record<string, number> = {};
  for (const v of violations) byImpact[v.impact ?? "unknown"] = (byImpact[v.impact ?? "unknown"] ?? 0) + 1;
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  return { violations, byImpact, blocking };
}

test.describe("accessibility", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const route of routes) {
      test(`${route} has no serious or critical axe violations (OS ${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(route);
        const { violations, byImpact, blocking } = await audit(page);
        console.log(`axe ${route} ${scheme}: ${violations.length} violation(s) ${JSON.stringify(byImpact)}`);
        for (const v of violations) console.log(`  [${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
        expect(blocking.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
      });
    }
  }

  for (const route of routes) {
    test(`${route} has no horizontal scroll at 320 px`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(route);
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    });
  }

  test("negative control: an image without alt is reported", async ({ page }) => {
    await page.setContent(
      '<!doctype html><html lang="en"><head><title>x</title></head><body><main><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main></body></html>',
    );
    const { violations, blocking } = await audit(page);
    expect(violations.map((v) => v.id)).toContain("image-alt");
    expect(blocking.length).toBeGreaterThan(0);
  });
});
