// Typed JSON paths into site_data.json, written as `headline.box.AP` or `benchmarks[2].ours_params_m`
// (006 plan §10). <Num> writes them into `data-metric`; the trace test resolves them against the file.
// The types derive from the generated schema types, so a schema change updates them and a typo fails tsc.
import type { Metric } from "./types.generated.ts";
import type { SiteData } from "./validate.ts";

type Join<Head extends string, Tail extends string> = Tail extends ""
  ? Head
  : Tail extends `[${string}`
    ? `${Head}${Tail}`
    : `${Head}.${Tail}`;

/** Every path in `T` that leads to a `Target` ("" when `T` is one). Depth-limited to keep tsc fast. */
type PathsTo<T, Target, Depth extends unknown[] = []> = Depth["length"] extends 6
  ? never
  : T extends Target
    ? ""
    : T extends readonly (infer Item)[]
      ? Join<`[${number}]`, PathsTo<Item, Target, [...Depth, 0]>>
      : T extends object
        ? { [K in keyof T & string]-?: Join<K, PathsTo<NonNullable<T[K]>, Target, [...Depth, 0]>> }[keyof T & string]
        : never;

/** A path to a `Metric` (value plus provenance), e.g. `headline.box.AP`, `variants[0].test_box_ap`. */
export type MetricPath = PathsTo<SiteData, Metric>;

/** A path to a plain number, e.g. `benchmarks[0].ours_params_m`, `config_changes[3].delta_box_ap`. */
export type NumberPath = PathsTo<SiteData, number>;

/** The value at `path` in `data`, or undefined when any step is missing. */
export function resolvePath(data: unknown, path: string): unknown {
  let node: unknown = data;
  for (const [, key, index] of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[key ?? Number(index)];
  }
  return node;
}
