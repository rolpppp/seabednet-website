import { expect, test } from "@playwright/test";

// FR-001: / is the predict page, /try redirects to it, the Lab is gone, Explore stays but leaves the nav.
test.describe("predict routes", () => {
  test("/ returns 200 with one h1, SeaBed Lens", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("SeaBed Lens");
  });

  test("/try permanently redirects to / (308)", async ({ request }) => {
    const response = await request.get("/try", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe("/");
  });

  test("/try lands on the predict page", async ({ page }) => {
    await page.goto("/try");
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.locator("h1")).toHaveText("SeaBed Lens");
  });

  test("/lab returns 404", async ({ page }) => {
    const response = await page.goto("/lab");
    expect(response?.status()).toBe(404);
  });

  test("/explore returns 200 and is not in the nav", async ({ page }) => {
    const response = await page.goto("/explore");
    expect(response?.status()).toBe(200);
    await expect(page.locator('header a[href="/explore"]')).toHaveCount(0);
    await page.goto("/results");
    await expect(page.locator('header a[href="/explore"]')).toHaveCount(0);
  });
});
