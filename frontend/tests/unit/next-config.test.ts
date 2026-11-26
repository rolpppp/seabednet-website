// @vitest-environment node
// 010 T039: the browser reaches the inference API through /api/v1/* on the app origin (FR-005, FR-017, C-Art. III).
// Next reads rewrites when it builds (tasks.md T003 note), so API_BASE_URL is fixed by the build.
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { afterEach, describe, expect, test } from "vitest";
import config from "../../next.config";

const saved = process.env.API_BASE_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = saved;
});

async function rewritesWith(base: string | undefined) {
  if (base === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = base;
  const rewrites = config(PHASE_DEVELOPMENT_SERVER).rewrites;
  expect(rewrites).toBeTypeOf("function");
  return rewrites!();
}

describe("next.config rewrites", () => {
  test("with API_BASE_URL set, /api/v1/:path* goes to the same path on it", async () => {
    expect(await rewritesWith("http://localhost:8001")).toEqual([
      { source: "/api/v1/:path*", destination: "http://localhost:8001/api/v1/:path*" },
    ]);
  });

  test("a trailing slash on API_BASE_URL is ignored", async () => {
    expect(await rewritesWith("http://127.0.0.1:8000/")).toEqual([
      { source: "/api/v1/:path*", destination: "http://127.0.0.1:8000/api/v1/:path*" },
    ]);
  });

  test("unset or blank, there is no rewrite", async () => {
    expect(await rewritesWith(undefined)).toEqual([]);
    expect(await rewritesWith("  ")).toEqual([]);
  });
});
