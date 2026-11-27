// site_data.json → the predict page's models and class colour ranks (010 plan §6.3, FR-012, FR-013).
// Runs at build time. A problem the page can't work around fails the build with the JSON path.
import "server-only";
import { loadSiteData, type SiteData } from "@/lib/site-data/load";
import type { MetricPath } from "@/lib/site-data/metric-paths";
import type { MetricOrNull } from "@/lib/site-data/types.generated";
import type { MetricRef, PredictData, PredictModel } from "./types";

/** The models the page opens with: single mode uses the first, Compare pairs the two. */
export const DEFAULT_MODEL_IDS = ["b0", "cnn_only"] as const;

type Variant = SiteData["variants"][number];

function fail(path: string, problem: string): never {
  throw new Error(`site_data.json ${path}: ${problem}`);
}

function metricRef(metric: MetricOrNull | undefined, path: MetricPath): MetricRef | null {
  if (!metric) return null;
  return { path, value: metric.value, unit: metric.unit, runs: [...metric.runs], split: metric.split, n: metric.n };
}

function toModel(v: Variant, index: number, menuOrder: number): PredictModel {
  const at = `variants[${index}]`;
  const why = `required for a variant on the predict menu (menu_order ${menuOrder})`;
  if (typeof v.description !== "string") fail(`${at}.description`, why);
  if (typeof v.draws_boxes !== "boolean") fail(`${at}.draws_boxes`, why);
  if (typeof v.draws_masks !== "boolean") fail(`${at}.draws_masks`, why);
  return {
    id: v.id,
    name: v.name,
    group: v.group ?? null,
    menuOrder,
    description: v.description,
    drawsBoxes: v.draws_boxes,
    drawsMasks: v.draws_masks,
    trained: v.status === "trained",
    boxAp: metricRef(v.test_box_ap, `variants[${index}].test_box_ap`),
    maskAp: metricRef(v.test_mask_ap, `variants[${index}].test_mask_ap`),
    miou: metricRef(v.test_miou, `variants[${index}].test_miou`),
  };
}

/** The menu models (variants with a `menu_order`, sorted by it) and the class → rank map. Pure; throws on bad data. */
export function buildPredictData(data: SiteData): PredictData {
  const seen = new Map<number, number>();
  const models: PredictModel[] = [];
  data.variants.forEach((v, index) => {
    if (v.menu_order == null) return;
    const other = seen.get(v.menu_order);
    if (other !== undefined) {
      fail(`variants[${index}].menu_order`, `${v.menu_order} is also used by variants[${other}] ("${data.variants[other]?.id}")`);
    }
    seen.set(v.menu_order, index);
    models.push(toModel(v, index, v.menu_order));
  });
  models.sort((a, b) => a.menuOrder - b.menuOrder);

  for (const id of DEFAULT_MODEL_IDS) {
    if (models.some((m) => m.id === id)) continue;
    const index = data.variants.findIndex((v) => v.id === id);
    if (index === -1) fail("variants", `no variant "${id}"; the predict page opens with it`);
    fail(`variants[${index}].menu_order`, `"${id}" has no menu_order; the predict page opens with it`);
  }

  const classRanks = Object.fromEntries(data.classes.map((c) => [c.name, c.frequency_rank]));
  return { models, classRanks };
}

/** The predict page's data, read from site_data.json at build time. */
export function loadPredictData(): PredictData {
  return buildPredictData(loadSiteData());
}
