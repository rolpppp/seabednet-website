import { expect, test } from "@playwright/test";

const token = (name: string) =>
  `(() => { const probe = document.createElement("div"); probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue("${name}"); document.body.append(probe); const c = getComputedStyle(probe).backgroundColor; probe.remove(); return c; })()`;

async function surface(page: import("@playwright/test").Page, route: string) {
  await page.goto(route);
  // The nearest non-transparent background from <main> outwards is the surface the content sits on.
  return page.evaluate(() => {
    let el: Element | null = document.querySelector("main");
    while (el) {
      const c = getComputedStyle(el).backgroundColor;
      if (c !== "rgba(0, 0, 0, 0)") return c;
      el = el.parentElement;
    }
    return "none";
  });
}

test.describe("theme", () => {
  for (const route of ["/results", "/about"]) {
    test(`dark OS: ${route} turns navy (DS 6.2)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      const bg = await surface(page, route);
      expect(bg).toBe(await page.evaluate(token("--ds-side-bg")));
    });

    test(`light OS: ${route} uses the light background`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      const bg = await surface(page, route);
      expect(bg).toBe(await page.evaluate(token("--ds-bg")));
    });
  }

  test("/ has the same light background in light and dark (FR-022)", async ({ page }) => {
    const seen: Record<string, { main: string; html: string }> = {};
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const main = await surface(page, "/");
      const html = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      seen[scheme] = { main, html };
    }
    expect(seen.dark).toEqual(seen.light);
    expect(seen.light!.main).toBe(await page.evaluate(token("--ds-bg")));
  });

  test("/ keeps its navy sidebar in both themes", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      const bg = await page.locator("aside").first().evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(bg, scheme).toBe(await page.evaluate(token("--ds-side-bg")));
    }
  });
});
