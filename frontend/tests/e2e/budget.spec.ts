import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

// 001 SC-003: a reading page's first load ships at most 150 KB of gzipped JavaScript. The predict page `/` is the
// interactive app and has 160 KB (Rolf, 2026-11-27). Only a route's own scripts count: the router's prefetches of
// other routes (requests carrying `next-router-prefetch`) are blocked, so a nav link to `/` doesn't charge the
// predict island to the reading pages.
const KB = 1024;
const LIMITS: Record<string, number> = { "/": 160 * KB, "/results": 150 * KB, "/about": 150 * KB };

for (const [route, limit] of Object.entries(LIMITS)) {
  test(`${route} ships at most ${limit / KB} KB of its own gzipped JavaScript`, async ({ page }) => {
    await page.route("**/*", (r) =>
      r.request().headers()["next-router-prefetch"] ? r.abort() : r.continue(),
    );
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
    console.log(`js ${route}: ${(total / KB).toFixed(1)} KB gzip in ${sizes.size} files`);
    for (const [u, n] of top) console.log(`  ${(n / KB).toFixed(1)} KB ${new URL(u).pathname}`);
    expect(total).toBeLessThanOrEqual(limit);
  });
}
