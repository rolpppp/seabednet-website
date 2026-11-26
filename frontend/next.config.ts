import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { loadEnvConfig } from "@next/env";
import { readSiteData } from "./lib/site-data/validate.ts";

// The single .env lives at the repo root, one level above frontend/.
loadEnvConfig(path.resolve(process.cwd(), ".."));

const isProduction = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  env: {
    API_BASE_URL: process.env.API_BASE_URL ?? "",
    SAMPLES_ENABLED: process.env.SAMPLES_ENABLED ?? "false",
  },
  pageExtensions: isProduction
    ? ["tsx", "ts", "jsx", "js"]
    : ["tsx", "ts", "jsx", "js", "dev.tsx"],
  // FR-001: the Try it workspace became the predict page at /. permanent: true answers 308.
  redirects: async () => [{ source: "/try", destination: "/", permanent: true }],
};

export default function config(phase: string): NextConfig {
  // 006 FR-008: a missing, invalid or (outside build:e2e) fixture site_data.json stops `next build` before it
  // compiles anything. The pages read the same file through lib/site-data/load.ts.
  if (phase === PHASE_PRODUCTION_BUILD) readSiteData();
  return nextConfig;
}
