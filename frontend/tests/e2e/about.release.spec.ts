import { expect, test } from "@playwright/test";
import { thesis } from "@/content/thesis";

/**
 * Release gate for /about (spec 007 plan 6.7, constitution Art. I.8). Run by hand before the defence with
 * `pnpm --filter frontend test:release`. Skipped in `pnpm check`. It fails today by design: the abstract and the
 * Paper and Dataset links are still pending, and those are Rolf's to fill in `frontend/content/thesis.ts`.
 */
test.describe("about: release gate", () => {
  test.skip(process.env.RELEASE !== "1", "release gate: run with RELEASE=1 (pnpm test:release)");

  test("no placeholder is left on the page", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("[data-placeholder]")).toHaveCount(0);
  });

  test("the abstract is public and not empty", () => {
    expect(thesis.abstract.status).toBe("public");
    if (thesis.abstract.status === "public") {
      expect(thesis.abstract.paragraphs.some((p) => p.trim().length > 0)).toBe(true);
    }
  });

  for (const key of ["paper", "code", "dataset"] as const) {
    test(`the ${key} link is public over https or explicitly withheld`, () => {
      const link = thesis.links[key];
      expect(link.status, `${key} is still pending`).not.toBe("pending");
      if (link.status === "public") expect(link.href).toMatch(/^https:\/\//);
    });
  }
});
