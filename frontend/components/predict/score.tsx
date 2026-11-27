// Scores from site_data.json for the predict page (FR-012). Rendered on the server and handed to the client island
// as ready-made nodes, so the formatting code never ships to the browser. Every number goes through <Num>.
import { Num } from "@/components/results/Num";
import { copy } from "@/lib/predict/copy";
import type { MetricRef, PredictModel } from "@/lib/predict/types";

/** DS 9.8: a value not yet exported: an em dash with a dashed underline, named "not yet available". */
export function NotExported() {
  return (
    <span className="ph">
      <span aria-hidden="true">—</span>
      <span className="sr-only">not yet available</span>
    </span>
  );
}

/** One metric through <Num>, or the placeholder. */
export function MetricValue({ m }: { m: MetricRef | null }) {
  return m ? <Num m={m} path={m.path} fmt="prose3" /> : <NotExported />;
}

/** The model's headline score for the picker and menu (DS 9.3–9.4): box AP, or mask AP for a model without boxes. */
export function HeadlineScore({ model }: { model: PredictModel }) {
  const boxes = model.drawsBoxes;
  return (
    <>
      <MetricValue m={boxes ? model.boxAp : model.maskAp} /> {boxes ? copy.metric.boxAp : copy.metric.maskAp}
    </>
  );
}
