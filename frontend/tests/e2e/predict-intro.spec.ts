// 011 T004: the intro on `/` (US1-US3, FR-004, FR-006, FR-009, SC-001, SC-002; DS 12.1).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { INTRO_GATE_ID, INTRO_SEEN_KEY } from "../../lib/predict/intro";

const overlay = (page: Page) => page.locator("[data-intro-overlay]");
const pageRoot = (page: Page) => page.locator("[data-intro-page]");
const picker = (page: Page) => page.locator("button[aria-expanded]").first();

/** FR-009: the intro skips itself in automated browsers, so these tests pose as a visitor with motion allowed. */
async function asVisitor(page: Page, reducedMotion: "reduce" | "no-preference" = "no-preference") {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false, configurable: true }),
  );
  await page.emulateMedia({ reducedMotion });
}

/** Everything the intro may leave behind (FR-006). */
const leftovers = (page: Page) =>
  page.evaluate((gateId) => {
    const root = document.documentElement;
    return {
      overlay: document.querySelectorAll("[data-intro-overlay]").length,
      gate: !!document.getElementById(gateId),
      intro: root.dataset.intro ?? null,
      styled: [...document.querySelectorAll<HTMLElement>("[style]")].filter((el) => el.style.cssText.includes("--intro"))
        .length,
    };
  }, INTRO_GATE_ID);

const CLEAN = { overlay: 0, gate: false, intro: null, styled: 0 };

test.describe("intro", () => {
  test("US1.1-2: covers the page, names the tool, then hands over and leaves nothing behind", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await expect(overlay(page)).toContainText(copy.introSlogan);
    await expect(overlay(page)).toHaveAttribute("aria-hidden", "true");
    await expect(pageRoot(page)).toHaveCSS("visibility", "hidden");

    await expect(overlay(page)).toHaveCount(0, { timeout: 8_000 });
    await expect(page.locator("h1")).toHaveText(copy.title);
    await expect(page.locator("h1")).toBeVisible();
    await expect(pageRoot(page)).toHaveCSS("visibility", "visible");
    expect(await leftovers(page)).toEqual(CLEAN);
    expect(await page.evaluate((k) => sessionStorage.getItem(k), INTRO_SEEN_KEY)).toBe("1");
  });

  test("US1.3: not again in the same tab", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await expect(overlay(page)).toHaveCount(0, { timeout: 8_000 });
    await page.reload();
    expect(await page.evaluate((id) => !!document.getElementById(id), INTRO_GATE_ID)).toBe(false);
    await expect(pageRoot(page)).toHaveCSS("visibility", "visible");
    await expect(overlay(page)).toHaveCount(0);
  });

  test("US2.1, SC-002: a click skips, and the page is usable within a second", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await page.waitForTimeout(400);
    const t0 = Date.now();
    await page.mouse.click(20, 20);
    await picker(page).click({ timeout: 1_000 });
    expect(Date.now() - t0).toBeLessThan(1_000);
    await expect(picker(page)).toHaveAttribute("aria-expanded", "true");
    await expect(overlay(page)).toHaveCount(0);
    expect(await leftovers(page)).toEqual(CLEAN);
  });

  test("US2.2: a key during the glide ends the intro at once", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await page.waitForFunction(() => document.documentElement.dataset.intro === "exit", null, { timeout: 5_000 });
    await page.keyboard.press("Shift");
    await expect(overlay(page)).toHaveCount(0, { timeout: 300 });
    expect(await leftovers(page)).toEqual(CLEAN);
  });

  test("US2.3: Tab skips and the same key press focuses the skip link", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await expect(overlay(page)).toHaveCount(0, { timeout: 3_000 });
  });

  test("US3.1: no intro with reduced motion", async ({ page }) => {
    await asVisitor(page, "reduce");
    await page.goto("/");
    expect(await page.evaluate((id) => !!document.getElementById(id), INTRO_GATE_ID)).toBe(false);
    await expect(pageRoot(page)).toHaveCSS("visibility", "visible");
    await expect(overlay(page)).toHaveCount(0);
  });

  test("FR-009: no intro in an automated browser", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    expect(await page.evaluate((id) => !!document.getElementById(id), INTRO_GATE_ID)).toBe(false);
    await expect(overlay(page)).toHaveCount(0);
  });

  test("SC-001, US3.3: no serious or critical axe violations during the intro", async ({ page }) => {
    await asVisitor(page);
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(blocking.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
    // The page's own heading stays in the accessibility tree; the overlay's copy of the title doesn't.
    await expect(page.getByRole("heading", { level: 1, name: copy.title, includeHidden: true })).toHaveCount(1);
  });
});

test.describe("intro without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("US3.2: no intro; the page shows at once", async ({ page }) => {
    await page.goto("/");
    await expect(overlay(page)).toBeHidden();
    await expect(pageRoot(page)).toHaveCSS("visibility", "visible");
    await expect(page.locator("h1")).toBeVisible();
  });
});
