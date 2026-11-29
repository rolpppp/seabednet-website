import { expect, test, type Page } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { choose, countPredictRequests, photo, widePhoto } from "./helpers/photos";

// 010 US2 (see what the final model finds), FR-006, FR-008, FR-009, FR-014. Against the mock: B0's canned result has
// 7 sure masks ("3 sea cucumbers, 2 brittle stars, 1 sea anemone and 1 crab."), 2 unsure masks and 8 sure boxes.

const predictButton = (page: Page) => page.getByRole("button", { name: copy.predict, exact: true });
const rows = (page: Page) => page.getByRole("list", { name: copy.findsLabel }).getByRole("button");
const maskGroups = (page: Page) => page.locator('[data-layer="masks"] > g[data-find]');
const boxGroups = (page: Page) => page.locator('[data-layer="boxes"] > g');

async function predict(page: Page, file = photo()) {
  await page.goto("/");
  await choose(page, file);
  await predictButton(page).click();
  await expect(page.getByTestId("results")).toContainText(/objects? found/);
}

test.describe("predict: one model", () => {
  test("US2.1: while running, the button, the photo and the results column say so", async ({ page }) => {
    // Hold the job so the running state can be inspected.
    await page.route("**/api/v1/jobs/*", () => {});
    await page.goto("/");
    await choose(page, photo());
    await predictButton(page).click();
    const button = page.getByRole("button", { name: copy.predicting });
    await expect(button).toBeDisabled();
    await expect(button.locator("svg")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText(copy.looking);
    await expect(page.getByTestId("photo")).toHaveAttribute("data-running", "true");
    const results = page.getByTestId("results");
    await expect(results).toContainText(copy.resultsRunningTitle);
    await expect(results).toContainText(copy.resultsRunningText);
  });

  test("US2.2: past 10 s the status adds the elapsed time and the API's estimate", async ({ page }) => {
    await page.route("**/api/v1/predict", (route) =>
      route.fulfill({ status: 202, json: { job_id: "j_slow", status: "queued", estimate_ms: 9000 } }),
    );
    await page.route("**/api/v1/jobs/j_slow", (route) =>
      route.fulfill({
        json: {
          job_id: "j_slow",
          status: "running",
          step: "Running detection and segmentation",
          elapsed_ms: 12_300,
          estimate_ms: 9000,
          device: "cpu",
          variant: "b0",
          tta: false,
          result: null,
          error: null,
        },
      }),
    );
    await page.goto("/");
    await choose(page, photo());
    await predictButton(page).click();
    await expect(page.getByRole("status")).toHaveText(`${copy.looking} · 12 s · usually about 9 s`);
  });

  test("US2.3: the result: step 3, outlines and boxes, count, caption and list; no kinds sentence or footnote", async ({ page }) => {
    await predict(page);
    await expect(page.locator('aside ol > li[aria-current="step"]')).toContainText(copy.steps[2].title);
    const results = page.getByTestId("results");
    await expect(results.getByRole("heading", { level: 2 })).toHaveText(copy.headline(7));
    await expect(results).not.toContainText("3 sea cucumbers, 2 brittle stars");
    await expect(results).toContainText(copy.boxesCaption(8));
    await expect(results).not.toContainText("The percentage is how sure");
    await expect(rows(page)).toHaveCount(7);
    await expect(rows(page).first()).toHaveAccessibleName(/^Sea cucumber 1, 94 percent sure, covers [\d.]+ percent of the photo$/);
    await expect(maskGroups(page)).toHaveCount(7);
    await expect(boxGroups(page)).toHaveCount(8);
    // A label for every sure find, without hovering (DS 8, amended 2026-11-29).
    await expect(page.getByTestId("label").filter({ visible: true })).toHaveCount(7);
    await expect(page.getByTestId("photo")).toHaveAccessibleName(
      "Your photo with 7 objects marked. 3 sea cucumbers, 2 brittle stars, 1 sea anemone and 1 crab.",
    );
  });

  test("US2.4: hovering a row highlights its find; clicking pins it until clicked again", async ({ page }) => {
    await predict(page);
    const second = rows(page).nth(1);
    await second.hover();
    const id = await maskGroups(page).filter({ has: page.locator('[data-active="true"]') }).getAttribute("data-find");
    expect(id).toBeTruthy();
    await expect(page.locator('[data-layer="masks"] > g[data-dim="true"]')).toHaveCount(6);
    await expect(page.getByTestId("label").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByTestId("label").filter({ visible: true })).toContainText("Brittle star 1");

    // A clicked row keeps focus, and focus highlights too; clicking the title moves both pointer and focus away.
    await second.click();
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await page.locator("h1").click();
    await expect(page.locator('[data-layer="masks"] > g[data-dim="true"]')).toHaveCount(6);
    await second.click();
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await page.locator("h1").click();
    await expect(page.locator('[data-layer="masks"] > g[data-dim="true"]')).toHaveCount(0);
  });

  test("US2.4: hovering a find on the photo highlights its row; clicking it pins it", async ({ page }) => {
    await predict(page);
    const hit = page.locator('[data-hit="m1"]');
    await hit.hover({ force: true });
    await expect(rows(page).first()).toHaveAttribute("data-active", "true");
    await hit.click({ force: true });
    await expect(rows(page).first()).toHaveAttribute("aria-pressed", "true");
  });

  test("US2.5: unsure finds are hidden until asked for, without a new request", async ({ page }) => {
    await predict(page);
    const requests = countPredictRequests(page);
    const toggle = page.getByRole("button", { name: copy.showUnsure(2) });
    await toggle.click();
    await expect(rows(page)).toHaveCount(9);
    await expect(rows(page).filter({ hasText: copy.unsure })).toHaveCount(2);
    await expect(maskGroups(page)).toHaveCount(9);
    await expect(page.getByTestId("results").getByRole("heading", { level: 2 })).toHaveText(copy.headline(7));
    await page.getByRole("button", { name: copy.hideUnsure }).click();
    await expect(rows(page)).toHaveCount(7);
    expect(requests.count).toBe(0);
  });

  test("US2.6: Outlines and Boxes hide and show at once; the last one shown stays on", async ({ page }) => {
    await predict(page);
    const outlines = page.getByRole("button", { name: copy.layers.masks });
    const boxes = page.getByRole("button", { name: copy.layers.boxes });
    const masksLayer = page.locator('[data-layer="masks"]');
    const boxesLayer = page.locator('[data-layer="boxes"]');
    await expect(outlines).toHaveAttribute("aria-pressed", "true");
    await boxes.click();
    await expect(boxes).toHaveAttribute("aria-pressed", "false");
    await expect(boxesLayer).toBeHidden();
    // Outlines is now the last layer shown: it stays on.
    await expect(outlines).toHaveAttribute("aria-disabled", "true");
    await outlines.click({ force: true });
    await expect(outlines).toHaveAttribute("aria-pressed", "true");
    await expect(masksLayer).toBeVisible();
    await boxes.click();
    await outlines.click();
    await expect(outlines).toHaveAttribute("aria-pressed", "false");
    await expect(masksLayer).toBeHidden();
    await expect(boxesLayer).toBeVisible();
    await expect(boxGroups(page)).toHaveCount(8);
  });

  test("US2.7: nothing sure: 0 objects and the unsure finds on request", async ({ page }) => {
    await predict(page, photo("unsure.jpg"));
    const results = page.getByTestId("results");
    await expect(results.getByRole("heading", { level: 2 })).toHaveText(copy.headline(0));
    await expect(results).not.toContainText(copy.nothingSure);
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Show \d+ unsure finds?$/ })).toBeVisible();
  });

  test("DS 8: every outline has its own colour, matching its row's dot; separate boxes are one neutral colour", async ({ page }) => {
    await predict(page);
    const findColours = await maskGroups(page).evaluateAll((gs) => gs.map((g) => (g as HTMLElement).style.getPropertyValue("--c")));
    expect(findColours.length).toBeGreaterThan(1);
    expect(new Set(findColours).size).toBe(findColours.length);
    const rowColours = await rows(page).evaluateAll((rs) => rs.map((r) => (r as HTMLElement).style.getPropertyValue("--c")));
    expect(rowColours).toEqual(findColours.slice(0, rowColours.length));
    const boxColours = await boxGroups(page).evaluateAll((gs) => gs.map((g) => (g as HTMLElement).style.getPropertyValue("--c")));
    expect(boxColours.length).toBeGreaterThan(0);
    expect(new Set(boxColours)).toEqual(new Set(["var(--ds-box)"]));
  });

  test("FR-006: on a 16:9 photo the outlines stay inside the photo's rectangle", async ({ page }) => {
    await predict(page, widePhoto());
    const photoBox = (await page.getByTestId("photo").boundingBox())!;
    const wellBox = (await page.getByTestId("image-well").boundingBox())!;
    // Letterboxed: full width, 9/16 × width high, centred.
    expect(photoBox.width).toBeCloseTo(wellBox.width, 0);
    expect(photoBox.height).toBeCloseTo((wellBox.width * 9) / 16, 0);
    for (const g of await maskGroups(page).all()) {
      const b = (await g.boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(photoBox.y - 3);
      expect(b.y + b.height).toBeLessThanOrEqual(photoBox.y + photoBox.height + 3);
    }
  });
});
