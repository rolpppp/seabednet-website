import { expect, test, type Page } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { SHOW_MODEL_SCORES } from "../../lib/site";
import { choose, countPredictRequests, photo } from "./helpers/photos";

// 010 US3 (try another model from the study), FR-013, C-Art. I.6.

const predictButton = (page: Page) => page.getByRole("button", { name: copy.predict, exact: true });
const picker = (page: Page) => page.getByTestId("model-picker");
const menu = (page: Page) => page.getByRole("radiogroup", { name: copy.menuLabel });
const rows = (page: Page) => page.getByRole("list", { name: copy.findsLabel }).getByRole("button");

test.describe("predict: models", () => {
  test("US3.1: the menu lists the six models in four groups, the current one checked; Escape closes it", async ({ page }) => {
    await page.goto("/");
    await picker(page).click();
    await expect(picker(page)).toHaveAttribute("aria-expanded", "true");
    const options = menu(page).getByRole("radio");
    await expect(options).toHaveCount(6);
    const names = await options.evaluateAll((els) => els.map((el) => el.querySelector("[data-name]")?.textContent));
    expect(names).toEqual(["Final model", "RGB-only", "CNN-only", "ViT-only", "Detection-only", "Segmentation-only"]);
    for (const heading of ["Without multicolor input", "One branch only", "One task only"]) {
      await expect(menu(page).getByText(heading, { exact: true })).toBeVisible();
    }
    await expect(menu(page).getByRole("radio", { checked: true })).toContainText("Final model");
    await expect(menu(page).getByRole("radio", { name: /CNN-only/ })).toContainText("Only the ConvNeXt-S branch, without the ViT.");
    // Each option carries its headline score from site_data.json, unless scores are hidden for now (FR-012a).
    await expect(options.locator("[data-metric]")).toHaveCount(SHOW_MODEL_SCORES ? 6 : 0);

    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(picker(page)).toBeFocused();
  });

  test("US3.1: keyboard: Enter opens, arrows move, Space chooses and returns focus", async ({ page }) => {
    await page.goto("/");
    await picker(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page).getByRole("radio", { checked: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("radio", { name: /RGB-only/ })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(menu(page).getByRole("radio", { name: /Segmentation-only/ })).toBeFocused();
    await page.keyboard.press(" ");
    await expect(menu(page)).toHaveCount(0);
    await expect(picker(page)).toContainText("Segmentation-only");
    await expect(picker(page)).toBeFocused();
  });

  test("US3.2: with a result on screen, another model runs straight away", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await predictButton(page).click();
    await expect(page.getByTestId("results")).toContainText(copy.headline(7));
    const requests = countPredictRequests(page);
    // The job the page polls is for the chosen model (the mock echoes the variant it was sent).
    const job = page.waitForResponse(
      async (r) => new URL(r.url()).pathname.startsWith("/api/v1/jobs/") && (await r.json()).variant === "cnn_only",
    );
    await picker(page).click();
    await menu(page).getByRole("radio", { name: /CNN-only/ }).click();
    await job;
    await expect(menu(page)).toHaveCount(0);
    await expect(page.getByTestId("results")).toContainText(/objects? found/);
    await expect(picker(page)).toContainText("CNN-only");
    expect(requests.count).toBe(1);
  });

  test("US3.3: Detection-only: no outlines, Outlines off, rows 'box only', and a note", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await picker(page).click();
    await menu(page).getByRole("radio", { name: /Detection-only/ }).click();
    await predictButton(page).click();
    const results = page.getByTestId("results");
    await expect(results).toContainText(copy.boxOnlyNote("Detection-only"));
    await expect(page.locator('[data-layer="masks"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: copy.layers.masks })).toBeDisabled();
    const count = await rows(page).count();
    expect(count).toBeGreaterThan(0);
    for (const row of await rows(page).all()) await expect(row).toContainText(copy.boxOnly);
    await expect(results).not.toContainText("found separately");
  });

  test("US3.3: Segmentation-only: no boxes, Boxes off, and a note", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await picker(page).click();
    await menu(page).getByRole("radio", { name: /Segmentation-only/ }).click();
    await predictButton(page).click();
    await expect(page.getByTestId("results")).toContainText(copy.maskOnlyNote("Segmentation-only"));
    await expect(page.locator('[data-layer="boxes"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: copy.layers.boxes })).toBeDisabled();
  });

  test("US3.4: a model the API lists as pending is shown, disabled, as 'Pending ablation'", async ({ page }) => {
    await page.route("**/api/v1/variants", async (route) => {
      const res = await route.fetch();
      const list = (await res.json()) as { id: string; status: string }[];
      await route.fulfill({ json: list.map((v) => (v.id === "vit_only" ? { ...v, status: "pending" } : v)) });
    });
    await page.goto("/");
    await picker(page).click();
    const vit = menu(page).getByRole("radio", { name: /ViT-only/ });
    await expect(vit).toHaveAttribute("aria-disabled", "true");
    await expect(vit).toContainText(copy.pending);
    await vit.click({ force: true });
    await expect(picker(page)).toContainText("Final model");
  });
});
