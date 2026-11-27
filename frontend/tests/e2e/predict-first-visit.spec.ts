import { expect, test, type Page } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { choose, dropOnWell, notAPhoto, photo, tooLargePhoto } from "./helpers/photos";

// 010 US1 (a first-time visitor understands the page and adds a photo) and SC-001 on desktop.

// Next's route announcer is a role="alert" too; the page's problem message is the one in <main>.
const problem = (page: Page) => page.locator('main [role="alert"]');
const predictButton = (page: Page) => page.getByRole("button", { name: copy.predict, exact: true });
const currentStep = (page: Page) => page.locator('aside ol > li[aria-current="step"]');

test.describe("predict: first visit", () => {
  test("US1.1: the page explains itself and waits for a photo", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText(copy.title);
    await expect(page.getByText(copy.tagline)).toBeVisible();
    await expect(page.getByRole("heading", { name: copy.howItWorks })).toBeVisible();
    await expect(currentStep(page)).toHaveCount(1);
    await expect(currentStep(page)).toContainText(copy.steps[0].title);

    const well = page.getByTestId("image-well");
    await expect(well).toContainText(copy.dropTitle);
    await expect(well).toContainText(copy.choosePhoto);
    await expect(page.getByTestId("model-picker")).toContainText("Final model");
    await expect(predictButton(page)).toBeDisabled();
    await expect(page.getByText(copy.hintNoPhoto)).toBeVisible();

    const results = page.getByTestId("results");
    await expect(results).toContainText(copy.resultsEmptyTitle);
    await expect(results).toContainText(copy.resultsEmptyText);
  });

  test("US1.2: choosing a photo brings it into the well and turns on Predict", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await expect(page.getByTestId("image-well").locator("img")).toBeVisible();
    const row = page.getByTestId("file-row");
    await expect(row).toContainText("seafloor_0142.png");
    await expect(row).toContainText(/\d+ KB/);
    await expect(row).toContainText(copy.chooseAnother);
    await expect(currentStep(page)).toContainText(copy.steps[1].title);
    await expect(page.locator("aside ol > li").first()).toContainText(copy.stepDone);
    await expect(predictButton(page)).toBeEnabled();
    await expect(page.getByText(copy.hintPrivacy)).toBeVisible();
  });

  test("US1.3: a file that isn't a JPG or PNG is refused and nothing else changes", async ({ page }) => {
    await page.goto("/");
    await choose(page, notAPhoto());
    await expect(problem(page)).toHaveText(copy.notPhoto);
    await expect(page.getByTestId("image-well")).toContainText(copy.dropTitle);
    await expect(predictButton(page)).toBeDisabled();
    await expect(currentStep(page)).toContainText(copy.steps[0].title);
  });

  test("US1.4: a photo over 10 MB is refused and nothing else changes", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await choose(page, tooLargePhoto());
    await expect(problem(page)).toHaveText(copy.tooLarge);
    await expect(page.getByTestId("file-row")).toContainText("seafloor_0142.png");
    await expect(predictButton(page)).toBeEnabled();
  });

  test("US1.2 by drag and drop: the empty well says 'Let go to add it', then takes the photo", async ({ page }) => {
    await page.goto("/");
    await dropOnWell(page, photo("dropped.png"), { release: false });
    await expect(page.getByTestId("image-well")).toContainText(copy.dropToAdd);
    await dropOnWell(page, photo("dropped.png"));
    await expect(page.getByTestId("file-row")).toContainText("dropped.png");
  });

  test("US1.5: dragging over a photo offers to replace it; dropping replaces it and clears the result", async ({ page }) => {
    await page.goto("/");
    await choose(page, photo());
    await predictButton(page).click();
    await expect(page.getByTestId("results")).toContainText(copy.headline(7));

    await dropOnWell(page, photo("second.png"), { release: false });
    await expect(page.getByTestId("image-well")).toContainText(copy.dropToReplace);
    await dropOnWell(page, photo("second.png"));
    await expect(page.getByTestId("file-row")).toContainText("second.png");
    await expect(page.getByTestId("results")).toContainText(copy.resultsEmptyTitle);
    await expect(currentStep(page)).toContainText(copy.steps[1].title);
  });

  test("SC-001: a result in two actions on desktop (drop, Predict)", async ({ page }) => {
    await page.goto("/");
    await dropOnWell(page, photo()); // 1
    await predictButton(page).click(); // 2
    await expect(page.getByTestId("results")).toContainText(copy.headline(7));
  });
});
