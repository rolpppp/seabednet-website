import { expect, test } from "@playwright/test";
import { buttonVariants } from "../../components/ui/button";

test.describe("focus ring", () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test("every nav item shows a 2 px outline with a 2 px offset when tabbed to", async ({ page }) => {
    await page.goto("/results");
    const nav = page.getByRole("navigation", { name: "Primary" });
    const count = await nav.getByRole("link").count();
    expect(count).toBeGreaterThan(0);
    await page.locator("body").press("Tab");
    const seen = new Set<string>();
    for (let i = 0; i < 12 && seen.size < count + 1; i++) {
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const cs = getComputedStyle(el);
        return {
          text: (el.textContent ?? "").trim(),
          inNav: !!el.closest("header"),
          width: cs.outlineWidth,
          offset: cs.outlineOffset,
          style: cs.outlineStyle,
        };
      });
      if (info.inNav) {
        expect(info.width, info.text).toBe("2px");
        expect(info.offset, info.text).toBe("2px");
        expect(info.style, info.text).not.toBe("none");
        seen.add(info.text);
      }
      await page.keyboard.press("Tab");
    }
    expect(seen.size).toBeGreaterThanOrEqual(count);
  });
});

// The shell has no <button> yet, so the test injects one carrying the real Button classes (Tailwind compiles them
// because components/ui/button.tsx is in the source tree).
const PRESS_BUTTON = `<button id="probe" class="${buttonVariants({ arrow: true })}" style="position:fixed;top:100px;left:100px;width:120px;height:40px">Probe</button>`;

async function pressedTransform(page: import("@playwright/test").Page) {
  await page.goto("/results");
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), PRESS_BUTTON);
  const button = page.locator("#probe");
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(400);
  const result = await button.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { transform: cs.transform, scale: cs.scale };
  });
  await page.mouse.up();
  return result;
}

test.describe("reduced motion", () => {
  test("control: with motion allowed, a pressed button scales", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const t = await pressedTransform(page);
    expect(t.transform !== "none" || (t.scale !== "none" && t.scale !== "1")).toBe(true);
  });

  test("transitions are 120 ms or shorter everywhere on the page", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/results");
    await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), PRESS_BUTTON);
    const longest = await page.evaluate(() => {
      let max = 0;
      for (const el of document.querySelectorAll("*")) {
        for (const d of getComputedStyle(el).transitionDuration.split(",")) {
          const v = parseFloat(d);
          max = Math.max(max, d.trim().endsWith("ms") ? v : v * 1000);
        }
      }
      return max;
    });
    expect(longest).toBeLessThanOrEqual(120);
  });

  test("a pressed button has no transform", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const t = await pressedTransform(page);
    expect(t.transform === "none" || t.transform === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);
    expect(t.scale === "none" || parseFloat(t.scale) === 1 || t.scale === "100%").toBe(true);
  });
});
