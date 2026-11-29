import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { SHOW_MODEL_SCORES } from "../../lib/site";
import { formatMetric } from "../../lib/results/format";
import { resolvePath } from "../../lib/site-data/metric-paths";

// 010 US6 (go deeper), FR-002, FR-012 (every number from site_data.json), FR-021 (title and Open Graph).
// The e2e build reads the fixture, so every printed number must resolve in it.
const fixture = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../fixtures/site_data.fixture.json"), "utf8"),
) as unknown;

test.describe("predict: sidebar", () => {
  test("FR-002: the sidebar's copy, exactly", async ({ page }) => {
    await page.goto("/");
    const aside = page.getByRole("complementary", { name: copy.sidebarLabel });
    for (const s of copy.steps) {
      await expect(aside).toContainText(s.title);
      await expect(aside).toContainText(s.text);
    }
    await expect(aside).toContainText(copy.architecture);
    await expect(aside).toContainText(copy.byline);
    await expect(page.getByText(copy.tagline)).toBeVisible();
  });

  test("US6: the metric line, the byline and the links to Results and About", async ({ page }) => {
    await page.goto("/");
    const aside = page.getByRole("complementary", { name: copy.sidebarLabel });
    const line = aside.getByTestId("metric-line");
    if (SHOW_MODEL_SCORES) {
      await expect(line).toHaveText(/^\S+ box AP · \S+ mask AP · \S+ mIoU on held-out test photos$/);
      await expect(line.locator("[data-metric]")).toHaveCount(3);
    } else {
      // FR-012a: scores hidden for now; no metric line and no score in the picker.
      await expect(line).toHaveCount(0);
      await expect(page.getByTestId("model-picker").locator("[data-metric]")).toHaveCount(0);
    }
    await expect(aside.getByRole("link", { name: copy.links.results })).toHaveAttribute("href", "/results");
    await expect(aside.getByRole("link", { name: copy.links.about })).toHaveAttribute("href", "/about");
    // GITHUB_URL is not public yet, so its link is left out (DS 9.13).
    await expect(aside.getByRole("link", { name: copy.links.github })).toHaveCount(0);
  });

  test("FR-012: every number on the page resolves to site_data.json and prints its value", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("model-picker").click();
    await expect(page.getByRole("radiogroup")).toBeVisible();
    const metrics = await page.locator("[data-metric]").evaluateAll((els) =>
      els.map((el) => ({ path: el.getAttribute("data-metric")!, fmt: el.getAttribute("data-fmt")!, text: el.textContent })),
    );
    // FR-012a: with scores hidden for now, the page prints no metric at all.
    if (!SHOW_MODEL_SCORES) {
      expect(metrics).toEqual([]);
      return;
    }
    expect(metrics.length).toBeGreaterThanOrEqual(3 + 1 + 6);
    for (const m of metrics) {
      const metric = resolvePath(fixture, m.path) as { value: number; unit: "fraction" | "percent" } | undefined;
      expect(metric, m.path).toBeTruthy();
      expect(m.text, m.path).toBe(formatMetric(metric!.value, metric!.unit, m.fmt as "prose3"));
    }
    // Metric line and picker show B0's scores.
    const line = await page.getByTestId("metric-line").locator("[data-metric]").evaluateAll((els) => els.map((el) => el.getAttribute("data-metric")));
    expect(line.every((p) => /^variants\[\d+\]\.test_(box_ap|mask_ap|miou)$/.test(p ?? ""))).toBe(true);
  });

  test("FR-021: title 'SeaBed Lens', the tagline as description, Open Graph site name", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("SeaBed Lens");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", copy.tagline);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "SeaBed Lens");
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", copy.tagline);
  });

  test("JavaScript off: the sidebar and a note that the page needs JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText(copy.title);
    await expect(page.getByText(copy.architecture)).toBeVisible();
    // Playwright's text locators skip <noscript>; innerText shows what is rendered.
    expect(await page.locator("main").innerText()).toContain(copy.noScript);
    await context.close();
  });
});
