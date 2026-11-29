import { expect, test } from "@playwright/test";
import { GITHUB_URL } from "@/lib/site";
import { routes } from "./routes";

// Reading pages carry the nav and footer; the predict page (/) has neither (DS 9.13, 10.1).
const READING_PAGES = ["/results", "/about", "/explore"];
const PAGES_WITH_H1 = [...READING_PAGES, "/this-does-not-exist"];
const LABELS = ["Results", "About"];

test.describe("shell", () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  for (const route of PAGES_WITH_H1) {
    test(`${route}: one h1, nav, footer`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("h1")).toHaveCount(1);

      const nav = page.getByRole("navigation", { name: "Primary" });
      await expect(nav).toBeVisible();
      const header = page.locator("header");
      const wordmark = header.getByRole("link", { name: /SeaBed Lens/ });
      await expect(wordmark).toBeVisible();
      await expect(wordmark).toHaveAttribute("href", "/");
      await expect(nav.getByRole("link")).toHaveText([...LABELS, ...(GITHUB_URL ? ["GitHub"] : []), "Thesis"]);
      await expect(nav.getByRole("link", { name: "Thesis", exact: true })).toHaveAttribute("href", "/about");
      for (const gone of ["/lab", "/try", "/explore"]) await expect(page.locator(`header a[href="${gone}"]`)).toHaveCount(0);

      const footer = page.locator("footer");
      await expect(footer).toContainText("J-EDI Organism Detection Dataset (JODD)");
      await expect(footer).toContainText("JODD-Seg");
      await expect(footer).toContainText("ConvNeXt-S (ImageNet)");
      await expect(footer).toContainText("CC BY-NC-SA 4.0, JAMSTEC, scientific and educational use");
      await expect(footer).toContainText("10.1016/j.dib.2026.112462");
      await expect(footer).toContainText("10.17596/0004035");
    });
  }

  test("/: the predict page has no top nav and no footer bar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(0);
    await expect(page.locator("header")).toHaveCount(0);
    await expect(page.locator("footer")).toHaveCount(0);
  });

  // /about is built (007); the other reading pages are still placeholders.
  for (const route of READING_PAGES.filter((r) => r !== "/about")) {
    test(`${route}: placeholder note`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByText(/coming in feature \d{3}/)).toHaveCount(1);
    });
  }

  test("current item has aria-current and a 2 px underline", async ({ page }) => {
    await page.goto("/results");
    const nav = page.getByRole("navigation", { name: "Primary" });
    const current = nav.locator('a[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText("Results");
    const width = await current.evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.borderBottomWidth}|${s.textDecorationThickness}|${s.textDecorationLine}`;
    });
    expect(width.startsWith("2px")).toBe(true);
    await page.goto("/explore");
    await expect(nav.locator('a[aria-current="page"]')).toHaveCount(0);
  });

  test("the 404 route returns 404", async ({ page }) => {
    const response = await page.goto("/this-does-not-exist");
    expect(response?.status()).toBe(404);
  });

  test("GitHub is left out while its link is not public (DS 9.13)", async ({ page }) => {
    test.skip(GITHUB_URL !== null, "GITHUB_URL is set");
    await page.goto("/results");
    await expect(page.locator("header").getByText(/GitHub/)).toHaveCount(0);
    await expect(page.locator("header .ph")).toHaveCount(0);
  });
});

test.describe("menu", () => {
  test("759 px: Menu visible, inline links hidden, menu shows the same links", async ({ page }) => {
    await page.setViewportSize({ width: 759, height: 800 });
    await page.goto("/results");
    const menu = page.locator("header summary");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveText("Menu");
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    await menu.click();
    for (const label of [...LABELS, "Thesis"]) {
      await expect(page.locator("header details").getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(page.locator("header details")).not.toHaveAttribute("open", "");
    await expect(menu).toBeFocused();
  });

  test("761 px: inline links show and Menu is hidden", async ({ page }) => {
    await page.setViewportSize({ width: 761, height: 800 });
    await page.goto("/results");
    await expect(page.locator("header summary")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  });

  test.describe("JavaScript off", () => {
    test.use({ javaScriptEnabled: false, viewport: { width: 500, height: 800 } });
    test("links exist and the menu opens", async ({ page }) => {
      await page.goto("/results");
      const details = page.locator("header details");
      for (const label of [...LABELS, "Thesis"]) {
        await expect(details.locator("a", { hasText: label })).toHaveCount(1);
      }
      await page.locator("header summary").click();
      await expect(details.getByRole("link", { name: "Results", exact: true })).toBeVisible();
      await expect(page.locator("footer")).toContainText("JODD");
    });
  });
});

test.describe("320 px", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const route of routes) {
    test(`${route}: no horizontal scroll`, async ({ page }) => {
      await page.goto(route);
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(fits).toBe(true);
    });
  }
});
