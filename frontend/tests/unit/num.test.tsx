// 006 T028: <Num> is the only number renderer. Every number it writes carries the JSON path it came from (SC-001).
import { readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Num } from "@/components/results/Num";
import { formatMetric } from "@/lib/results/format";
import { resolvePath, type MetricPath, type NumberPath } from "@/lib/site-data/metric-paths";
import type { SiteData } from "@/lib/site-data/validate";

const fixture = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../fixtures/site_data.fixture.json"), "utf8"),
) as SiteData;

function span(ui: React.ReactElement): HTMLElement {
  const { container } = render(ui);
  const el = container.firstElementChild;
  if (!(el instanceof HTMLElement)) throw new Error("Num rendered nothing");
  return el;
}

describe("Num", () => {
  test("renders a Metric with its path and format", () => {
    const el = span(<Num m={fixture.headline.box.AP} path="headline.box.AP" fmt="table4" />);
    expect(el.tagName).toBe("SPAN");
    expect(el.dataset.metric).toBe("headline.box.AP");
    expect(el.dataset.fmt).toBe("table4");
    expect(el.textContent).toBe(formatMetric(fixture.headline.box.AP.value, "fraction", "table4"));
  });

  test("uses the metric's own unit (a percent stays a percent)", () => {
    const ours = fixture.benchmarks[0]!.ours;
    expect(ours.unit).toBe("percent");
    const el = span(<Num m={ours} path="benchmarks[0].ours" fmt="table4" />);
    expect(el.textContent).toBe(formatMetric(ours.value, "percent", "table4"));
  });

  test("renders a named number field (params, deltas)", () => {
    const params = span(<Num value={fixture.benchmarks[1]!.ours_params_m} field="benchmarks[1].ours_params_m" fmt="params" />);
    expect(params.dataset.metric).toBe("benchmarks[1].ours_params_m");
    expect(params.textContent).toBe(formatMetric(fixture.benchmarks[1]!.ours_params_m, "fraction", "params"));

    const delta = fixture.config_changes[2]!.delta_mask_ap!;
    const el = span(<Num value={delta} field="config_changes[2].delta_mask_ap" fmt="delta" />);
    expect(el.textContent).toBe(formatMetric(delta, "fraction", "delta"));
    expect(el.textContent).not.toMatch(/-\d/);
  });

  test("derived rule: no data-metric, marked data-derived instead", () => {
    const el = span(<Num derived="rule" value={0.25} fmt="prose3" />);
    expect(el.dataset.metric).toBeUndefined();
    expect(el.dataset.derived).toBe("rule");
    expect(el.textContent).toBe("0.250");
  });

  test("every path written resolves in the data to the number shown", () => {
    const metricPath: MetricPath = "variants[0].test_box_ap";
    const fieldPath: NumberPath = "headline.model.params_m";
    expect(resolvePath(fixture, metricPath)).toBe(fixture.variants[0]!.test_box_ap);
    expect(resolvePath(fixture, fieldPath)).toBe(fixture.headline.model.params_m);
    expect(resolvePath(fixture, "headline.mask.AP_S.per_seed[2]")).toBe(fixture.headline.mask.AP_S.per_seed![2]);
    expect(resolvePath(fixture, "headline.nope.AP")).toBeUndefined();
  });

  test("paths are typed", () => {
    // Compile-time checks; tsc runs them in `pnpm check`.
    // @ts-expect-error not a path to a Metric
    const bad: MetricPath = "headline.box.APX";
    // @ts-expect-error a Metric is not a number field
    const notNumber: NumberPath = "headline.box.AP";
    const ok: MetricPath[] = ["tta.mask.AP50", "benchmarks[3].ours", "variants[2].test_miou"];
    expect([bad, notNumber, ...ok]).toHaveLength(5);
  });
});
