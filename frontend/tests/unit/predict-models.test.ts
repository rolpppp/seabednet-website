// 010 T031: site_data.json → the predict page's models and class colour ranks (plan §6.3; FR-012, FR-013).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { buildPredictData } from "@/lib/predict/models.server";
import { resolvePath } from "@/lib/site-data/metric-paths";
import type { SiteData } from "@/lib/site-data/validate";

const fixtureText = readFileSync(path.resolve(import.meta.dirname, "../fixtures/site_data.fixture.json"), "utf8");
const fixture = (): SiteData => JSON.parse(fixtureText) as SiteData;

const MENU_IDS = ["b0", "rgb_only", "cnn_only", "vit_only", "det_only", "seg_only"];

describe("buildPredictData", () => {
  test("keeps the variants with a menu_order, sorted by it", () => {
    const data = fixture();
    // The fixture lists them out of menu order on purpose.
    expect(data.variants.filter((v) => v.menu_order != null).map((v) => v.id)).not.toEqual(MENU_IDS);
    const { models } = buildPredictData(data);
    expect(models.map((m) => m.id)).toEqual(MENU_IDS);
    expect(models.map((m) => m.menuOrder)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("leaves out model-progression and pending variants", () => {
    const data = fixture();
    const offMenu = data.variants.filter((v) => v.menu_order == null).map((v) => v.id);
    expect(offMenu.length).toBeGreaterThan(0);
    const ids = buildPredictData(data).models.map((m) => m.id);
    for (const id of offMenu) expect(ids).not.toContain(id);
  });

  test("copies the menu fields: name, group, description, draw flags, trained", () => {
    const data = fixture();
    const { models } = buildPredictData(data);
    for (const model of models) {
      const v = data.variants.find((x) => x.id === model.id)!;
      expect(model).toMatchObject({
        name: v.name,
        group: v.group ?? null,
        description: v.description,
        drawsBoxes: v.draws_boxes,
        drawsMasks: v.draws_masks,
        trained: v.status === "trained",
      });
    }
    const byId = Object.fromEntries(models.map((m) => [m.id, m]));
    expect(byId.b0!.group).toBeNull();
    expect(byId.det_only).toMatchObject({ drawsBoxes: true, drawsMasks: false });
    expect(byId.seg_only).toMatchObject({ drawsBoxes: false, drawsMasks: true });
  });

  test("maps each metric to a MetricRef (with its unit, for <Num>) whose path resolves to it", () => {
    const data = fixture();
    const { models } = buildPredictData(data);
    let refs = 0;
    for (const model of models) {
      for (const ref of [model.boxAp, model.maskAp, model.miou]) {
        if (!ref) continue;
        refs++;
        const metric = resolvePath(data, ref.path) as SiteData["headline"]["box"]["AP"];
        expect(ref.path).toMatch(/^variants\[\d+\]\.test_(box_ap|mask_ap|miou)$/);
        expect(ref).toEqual({
          path: ref.path,
          value: metric.value,
          unit: metric.unit,
          runs: metric.runs,
          split: metric.split,
          n: metric.n,
        });
      }
    }
    expect(refs).toBeGreaterThan(0);
    const byId = Object.fromEntries(models.map((m) => [m.id, m]));
    expect(byId.det_only).toMatchObject({ maskAp: null, miou: null });
    expect(byId.det_only!.boxAp).not.toBeNull();
    expect(byId.seg_only!.boxAp).toBeNull();
    expect(byId.vit_only!.miou).toBeNull();
  });

  test("builds the class → frequency rank map", () => {
    const data = fixture();
    const { classRanks } = buildPredictData(data);
    expect(classRanks).toEqual(Object.fromEntries(data.classes.map((c) => [c.name, c.frequency_rank])));
    expect(classRanks["sea cucumber"]).toBe(1);
  });

  test("returns plain, serialisable objects for the client island", () => {
    const result = buildPredictData(fixture());
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  test("fails the build, naming the JSON path, when b0 is missing", () => {
    const data = fixture();
    data.variants = data.variants.filter((v) => v.id !== "b0");
    expect(() => buildPredictData(data)).toThrow(/variants: .*"b0"/);
  });

  test("fails the build, naming the JSON path, when cnn_only is off the menu", () => {
    const data = fixture();
    const index = data.variants.findIndex((v) => v.id === "cnn_only");
    data.variants[index]!.menu_order = null;
    expect(() => buildPredictData(data)).toThrow(`variants[${index}].menu_order`);
  });

  test("fails the build when a menu variant lacks a field the menu needs", () => {
    const data = fixture();
    const index = data.variants.findIndex((v) => v.id === "vit_only");
    delete data.variants[index]!.draws_masks;
    expect(() => buildPredictData(data)).toThrow(`variants[${index}].draws_masks`);
  });

  test("fails the build when two variants share a menu_order", () => {
    const data = fixture();
    const index = data.variants.findIndex((v) => v.id === "seg_only");
    const detOnly = data.variants.findIndex((v) => v.id === "det_only");
    data.variants[index]!.menu_order = 5;
    // Names both variants, whichever comes later in the file first.
    expect(() => buildPredictData(data)).toThrow(/menu_order: 5 is also used by/);
    expect(() => buildPredictData(data)).toThrow(`variants[${index}]`);
    expect(() => buildPredictData(data)).toThrow(`variants[${detOnly}]`);
  });
});
