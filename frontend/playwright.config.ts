import { defineConfig, devices } from "@playwright/test";

const PROD_URL = "http://localhost:3000";
const DEV_URL = "http://localhost:3100";
// 010 FR-017: the contract v2 mock. build:e2e points API_BASE_URL at it, so /api/v1/* on the app reaches it.
const MOCK_API_HEALTH = "http://localhost:8001/api/v1/health";

// The build folder comes from NEXT_DIST_DIR (default .next); next.config.ts reads the same variable,
// and the child processes below inherit it.
export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  forbidOnly: !!process.env.CI,
  projects: [
    {
      name: "prod",
      use: { ...devices["Desktop Chrome"], baseURL: PROD_URL },
    },
    {
      name: "dev",
      testMatch: "design.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: DEV_URL },
    },
  ],
  webServer: [
    {
      command: "node scripts/mock-api.mjs",
      url: MOCK_API_HEALTH,
      env: { MOCK_API_PORT: "8001", MOCK_DELAY_MS: "300" },
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "pnpm exec next start --port 3000",
      url: PROD_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "pnpm exec next dev --port 3100",
      url: DEV_URL,
      // 010: / reads site_data.json on every dev request; the dev server uses the fixture, as build:e2e does.
      env: { SITE_DATA_PATH: "tests/fixtures/site_data.fixture.json", SITE_DATA_ALLOW_FIXTURE: "1" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
