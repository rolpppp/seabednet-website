// The only way app code reads site_data.json (006 plan §4 "Loading"). Server only: client components never import
// this and never receive the whole object, only the small view objects built from it.
import "server-only";
import { resolveDataPath } from "./paths.ts";
import { readSiteData, type SiteData } from "./validate.ts";

export type { SiteData } from "./validate.ts";

let cache: { key: string; data: SiteData } | undefined;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/**
 * The validated, frozen site data. Read once per build (memoised by file and fixture permission), so the pages and
 * routes that call it share one read.
 */
export function loadSiteData(): SiteData {
  const file = resolveDataPath();
  const allowFixture = process.env.SITE_DATA_ALLOW_FIXTURE === "1";
  const key = `${file}\n${allowFixture}`;
  if (cache?.key !== key) {
    cache = { key, data: deepFreeze(readSiteData(file, allowFixture)) };
  }
  return cache.data;
}
