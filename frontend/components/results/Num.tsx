// The only component that prints a number from site_data.json (006 plan §10, SC-001, Constitution Art. I.1).
// Its text comes from lib/results/format.ts; `data-metric` names the JSON path it came from, so the trace test can
// resolve every printed number back to the file.
import { formatMetric, type Fmt, type Unit } from "@/lib/results/format";
import type { MetricPath, NumberPath } from "@/lib/site-data/metric-paths";
import type { Metric } from "@/lib/site-data/types.generated";

type NumFmt = Exclude<Fmt, "date">;

export type NumProps = { fmt: NumFmt; className?: string } & (
  /** A Metric (only its value and unit are read): formatted in its own unit. */
  | { m: Pick<Metric, "value" | "unit">; path: MetricPath }
  /** A plain number field (params, deltas). Fraction unless `unit` says otherwise. */
  | { value: number; field: NumberPath; unit?: Unit }
  /** A number the page derives rather than reads (the noise rule); allowlisted in the trace test, no data-metric. */
  | { derived: "rule"; value: number; unit?: Unit }
);

export function Num(props: NumProps) {
  const { fmt, className } = props;
  if ("m" in props) {
    return (
      <span data-metric={props.path} data-fmt={fmt} className={className}>
        {formatMetric(props.m.value, props.m.unit, fmt)}
      </span>
    );
  }
  if ("field" in props) {
    return (
      <span data-metric={props.field} data-fmt={fmt} className={className}>
        {formatMetric(props.value, props.unit ?? "fraction", fmt)}
      </span>
    );
  }
  return (
    <span data-derived={props.derived} data-fmt={fmt} className={className}>
      {formatMetric(props.value, props.unit ?? "fraction", fmt)}
    </span>
  );
}
