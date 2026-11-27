import { expect, test, type Page } from "@playwright/test";

const isDev = () => test.info().project.name === "dev";

/** DS v5 section 5.1 (size / line height in px) and the reductions below 720 px (count 34, h1 30, h2 22). */
const TYPE_SCALE: Record<string, { size: number; lh: number; small?: { size: number; lh: number } }> = {
  count: { size: 44, lh: 44, small: { size: 34, lh: 34 } },
  h1: { size: 36, lh: 40, small: { size: 30, lh: 32 } },
  title: { size: 30, lh: 32 },
  h2: { size: 26, lh: 30, small: { size: 22, lh: 26 } },
  h3: { size: 22, lh: 26 },
  h4: { size: 17, lh: 24 },
  lead: { size: 16, lh: 24 },
  body: { size: 15, lh: 23 },
  "body-long": { size: 17, lh: 28 },
  small: { size: 14, lh: 20 },
  caption: { size: 13, lh: 20 },
  micro: { size: 12, lh: 17 },
  code: { size: 12, lh: 18 },
  "code-block": { size: 13, lh: 19 },
};

/** True when a computed box-shadow draws nothing: "none", or only fully transparent layers (Tailwind's shadow-none). */
const noShadow = (s: string) => s === "none" || s.split(/,(?![^(]*\))/).every((layer) => /rgba\(\d+, \d+, \d+, 0\)/.test(layer));

async function typeMetrics(page: Page, name: string) {
  return page.locator(`[data-type="${name}"]`).evaluate((el) => {
    const cs = getComputedStyle(el);
    return { size: parseFloat(cs.fontSize), lh: parseFloat(cs.lineHeight) };
  });
}

test.describe("prod build", () => {
  test.skip(() => isDev(), "prod project only");

  test("/design returns 404 and no nav link points to it", async ({ page }) => {
    const res = await page.goto("/design");
    expect(res?.status()).toBe(404);
    await page.goto("/");
    await expect(page.locator('a[href^="/design"]')).toHaveCount(0);
  });
});

test.describe("/design (dev)", () => {
  test.skip(() => !isDev(), "dev project only");
  test.use({ viewport: { width: 1280, height: 900 } });

  test("renders every component in its states", async ({ page }) => {
    const res = await page.goto("/design");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    for (const demo of [
      "btn-primary", "btn-well", "btn-text", "btn-sm", "btn-arrow", "btn-disabled",
      "input", "input-disabled",
      "badge-ready", "badge-processing", "badge-failed", "badge-neutral", "badge-null",
      "pending", "pending-disabled", "source-line", "collapsible", "slider", "switch", "switch-on",
      "image-well", "image-well-elevated", "swipe-compare", "side",
      "predict-steps", "predict-toggles", "predict-picker", "predict-button", "predict-button-running",
      "predict-problem", "predict-skeleton", "predict-list",
    ]) {
      await expect(page.locator(`[data-demo="${demo}"]`).first(), demo).toBeAttached();
    }
    await expect(page.getByRole("tablist")).not.toHaveCount(0);
    await expect(page.getByRole("region", { name: "Example table" })).toBeVisible();
    await expect(page.locator("[data-swatch]").first()).toBeVisible();
    await expect(page.locator("[data-class-swatch]")).toHaveCount(20);
    await expect(page.locator("[data-cb-swatch]")).toHaveCount(8);
    await expect(page.locator(".ws")).toHaveCount(0);
  });

  test("radii match DS 7", async ({ page }) => {
    await page.goto("/design");
    for (const [name, px] of [["tag", 7], ["item", 9], ["control", 12], ["menu", 14], ["well", 18]] as const) {
      const r = await page.locator(`[data-radius="${name}"]`).evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
      expect(r, name).toBe(`${px}px`);
    }
  });

  test("only the primary button, the predict well and floating things carry a shadow (DS 7)", async ({ page }) => {
    await page.goto("/design");
    expect(noShadow(await page.locator('[data-demo="btn-primary"]').evaluate((e) => getComputedStyle(e).boxShadow))).toBe(false);
    expect(
      noShadow(await page.locator('[data-demo="image-well-elevated"] [data-slot="image-well"]').evaluate((e) => getComputedStyle(e).boxShadow)),
    ).toBe(false);
    const selectors = [
      '[data-demo="btn-disabled"]', '[data-demo="btn-text"]', '[data-demo="btn-sm"]', '[data-demo="btn-arrow"]',
      '[data-demo="btn-well"]', '[data-demo="input"]', '[data-demo^="badge-"]', '[data-demo="image-well"] [data-slot="image-well"]',
      '[data-demo="collapsible"]', '[role="tablist"]', '[role="region"]',
    ];
    for (const sel of selectors) {
      const shadows = await page.locator(sel).evaluateAll((els) => els.map((e) => getComputedStyle(e).boxShadow));
      expect(shadows.length, sel).toBeGreaterThan(0);
      for (const s of shadows) expect(noShadow(s), `${sel}: ${s}`).toBe(true);
    }
  });

  test("tabs are underline only: tablist and triggers have radius 0", async ({ page }) => {
    await page.goto("/design");
    const radii = await page.locator('[role="tablist"], [role="tab"]').evaluateAll((els) =>
      els.map((e) => getComputedStyle(e).borderTopLeftRadius + "|" + getComputedStyle(e).borderBottomRightRadius),
    );
    expect(radii.length).toBeGreaterThan(2);
    for (const r of radii) expect(r).toBe("0px|0px");
  });

  test("focused input shows a border change and a 1px shadow with 0 blur", async ({ page }) => {
    await page.goto("/design");
    const input = page.locator('[data-demo="input"]');
    await input.focus();
    const shadow = await input.evaluate((e) => getComputedStyle(e).boxShadow);
    // computed form: "<colour> 0px 0px 0px 1px" (x y blur spread)
    expect(shadow).toMatch(/0px 0px 0px 1px$/);
    const ring = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--ring");
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect(shadow.endsWith(`${ring} 0px 0px 0px 1px`)).toBe(true);
    expect(await input.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(ring);
  });

  test("table wrapper has no border", async ({ page }) => {
    await page.goto("/design");
    const widths = await page
      .getByRole("region", { name: "Example table" })
      .evaluate((e) => {
        const cs = getComputedStyle(e);
        return [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth];
      });
    expect(widths).toEqual(["0px", "0px", "0px", "0px"]);
  });

  test("type utilities match DS 5.1", async ({ page }) => {
    await page.goto("/design");
    for (const [name, t] of Object.entries(TYPE_SCALE)) {
      expect(await typeMetrics(page, name), name).toEqual({ size: t.size, lh: t.lh });
    }
  });

  test("count, h1 and h2 reduce below 720 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/design");
    for (const [name, t] of Object.entries(TYPE_SCALE)) {
      const expected = t.small ?? { size: t.size, lh: t.lh };
      expect(await typeMetrics(page, name), name).toEqual(expected);
    }
  });

  test("320 px: no page scroll, the table scrolls inside its own region", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/design");
    const page_ = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(page_).toBe(true);
    const region = page.getByRole("region", { name: "Example table" });
    const { sw, cw } = await region.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
    expect(sw).toBeGreaterThan(cw);
    expect(await region.evaluate((e) => getComputedStyle(e).overflowX)).toBe("auto");
  });

  test("footnote popover is absent from layout when closed and docks to the bottom under 560 px", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 });
    await page.goto("/design");
    const marker = page.getByRole("button", { name: /note 1/i }).first();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const hiddenDisplays = await page
      .locator("[data-footnote-content]")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).display));
    for (const d of hiddenDisplays) expect(d).toBe("none");

    await marker.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // The fade-in lifts 2 px over 160 ms; wait for it to settle before measuring.
    await page.waitForTimeout(400);
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.y + box!.height - (800 - 16))).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.x - 16)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.x + box!.width - (400 - 16))).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(marker).toBeFocused();
  });

  test("footnote popover floats beside the marker on wide screens", async ({ page }) => {
    await page.goto("/design");
    const marker = page.getByRole("button", { name: /note 1/i }).first();
    await marker.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(Math.round(box!.width)).toBe(280);
    expect(await dialog.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe("none");
  });

  test("swipe compare responds to the keyboard", async ({ page }) => {
    await page.goto("/design");
    const slider = page.getByRole("slider", { name: /compare/i }).first();
    await slider.focus();
    const before = await slider.inputValue();
    await page.keyboard.press("ArrowRight");
    expect(Number(await slider.inputValue())).toBe(Number(before) + 1);
  });

  test("tabs: arrow keys switch the visible panel", async ({ page }) => {
    await page.goto("/design");
    const first = page.getByRole("tab").first();
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true");
  });
});
