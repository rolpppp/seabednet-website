import { expect, test, type Page } from "@playwright/test";
import { copy } from "../../lib/predict/copy";
import { choose, notAPhoto, photo, tooLargePhoto } from "./helpers/photos";

// 010 edge cases and FR-015, FR-016, FR-017: what the page does when something goes wrong.

// Next's route announcer is a role="alert" too; the page's problem message is the one in <main>.
const problem = (page: Page) => page.locator('main [role="alert"]');
const predictButton = (page: Page) => page.getByRole("button", { name: copy.predict, exact: true });
const picker = (page: Page) => page.getByTestId("model-picker");

async function predictWith(page: Page, name: string) {
  await page.goto("/");
  await choose(page, photo(name));
  await predictButton(page).click();
}

test.describe("predict: problems", () => {
  test("429: 'busy' message, Predict on again, the photo stays", async ({ page }) => {
    await predictWith(page, "busy.jpg");
    await expect(problem(page)).toHaveText(copy.busy);
    await expect(predictButton(page)).toBeEnabled();
    await expect(page.getByTestId("file-row")).toContainText("busy.jpg");
    await expect(page.getByTestId("results")).toContainText(copy.resultsEmptyTitle);
  });

  test("a failed job: the API's own message, no partial result", async ({ page }) => {
    await predictWith(page, "fail.jpg");
    // The mock's plain-language message for a failed job (FR-015).
    await expect(problem(page)).toHaveText("The model couldn’t finish this photo. Please try again.");
    await expect(page.getByRole("list", { name: copy.findsLabel })).toHaveCount(0);
    await expect(predictButton(page)).toBeEnabled();
  });

  test("unreachable: the page's own message, the photo stays", async ({ page }) => {
    await page.route("**/api/v1/predict", (route) => route.abort("connectionrefused"));
    await predictWith(page, "seafloor.png");
    await expect(problem(page)).toHaveText(copy.unreachable);
    await expect(page.getByTestId("file-row")).toContainText("seafloor.png");
    await expect(predictButton(page)).toBeEnabled();
  });

  test("a wrong type or an oversized photo is refused before anything is sent", async ({ page }) => {
    const sent: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname === "/api/v1/predict") sent.push(r.url());
    });
    await page.goto("/");
    await choose(page, notAPhoto());
    await expect(problem(page)).toHaveText(copy.notPhoto);
    await choose(page, tooLargePhoto());
    await expect(problem(page)).toHaveText(copy.tooLarge);
    expect(sent).toEqual([]);
  });

  test("a new photo after a result clears it; step 2 again, Predict on", async ({ page }) => {
    await predictWith(page, "seafloor.png");
    await expect(page.getByTestId("results")).toContainText(copy.headline(7));
    await choose(page, photo("another.png"));
    await expect(page.getByTestId("results")).toContainText(copy.resultsEmptyTitle);
    await expect(page.locator('aside ol > li[aria-current="step"]')).toContainText(copy.steps[1].title);
    await expect(predictButton(page)).toBeEnabled();
    await expect(page.locator('[data-layer="masks"]')).toHaveCount(0);
  });

  test("a model change during a run cancels it; only the latest choice is shown", async ({ page }) => {
    // Hold B0's job; let every other job through.
    await page.route("**/api/v1/predict", async (route) => {
      const body = route.request().postData() ?? "";
      if (/name="variant"\r\n\r\nb0\r\n/.test(body)) {
        return route.fulfill({ status: 202, json: { job_id: "j_held", status: "queued", estimate_ms: 9000 } });
      }
      return route.continue();
    });
    await page.route("**/api/v1/jobs/j_held", () => {});
    await page.goto("/");
    await choose(page, photo());
    await predictButton(page).click();
    await expect(page.getByRole("status")).toHaveText(copy.looking);
    await picker(page).click();
    await page.getByRole("radio", { name: /Detection-only/ }).click();
    await expect(page.getByTestId("results")).toContainText(copy.boxOnlyNote("Detection-only"));
    await expect(picker(page)).toContainText("Detection-only");
  });

  test("not connected: when /variants fails, the results column says so and Predict stays off", async ({ page }) => {
    await page.route("**/api/v1/variants", (route) => route.fulfill({ status: 502, body: "" }));
    await page.goto("/");
    await expect(page.getByTestId("results")).toContainText(copy.notConnected);
    await choose(page, photo());
    await expect(predictButton(page)).toBeDisabled();
    await expect(page.getByText(copy.notConnected).last()).toBeVisible();
  });

  test("FR-016: no cookies, before or after a prediction", async ({ page, context }) => {
    await predictWith(page, "seafloor.png");
    await expect(page.getByTestId("results")).toContainText(copy.headline(7));
    expect(await context.cookies()).toEqual([]);
  });
});
