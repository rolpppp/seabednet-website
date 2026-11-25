import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

const LIMIT = 150 * 1024;

for (const route of ["/", "/results", "/about"]) {
  test(`${route} ships at most 150 KB of gzipped JavaScript`, async ({ page }) => {
    const sizes = new Map<string, number>();
    page.on("response", async (res) => {
      const type = res.request().resourceType();
      const url = res.url();
      if (type !== "script" && !/\.js(\?|$)/.test(url)) return;
      try {
        const body = await res.body();
        // The server may or may not compress; measure the gzip size of the decoded body either way.
        sizes.set(url, gzipSync(body).length);
      } catch {
        // redirected or aborted responses have no body
      }
    });
    await page.goto(route, { waitUntil: "networkidle" });
    const total = [...sizes.values()].reduce((a, b) => a + b, 0);
    const top = [...sizes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    console.log(`js ${route}: ${(total / 1024).toFixed(1)} KB gzip in ${sizes.size} files`);
    for (const [u, n] of top) console.log(`  ${(n / 1024).toFixed(1)} KB ${new URL(u).pathname}`);
    expect(total).toBeLessThanOrEqual(LIMIT);
  });
}
