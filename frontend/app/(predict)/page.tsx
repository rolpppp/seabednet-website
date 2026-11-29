// The predict page, the site's front door (010; DS 10.1). Static: the models and their scores are read from
// site_data.json at build time (FR-012, FR-013); everything else happens in the PredictApp island.
import type { Metadata } from "next";
import { PredictApp } from "@/components/predict/predict-app";
import { HeadlineScore } from "@/components/predict/score";
import { SidebarAbout, SidebarHead } from "@/components/predict/sidebar";
import { copy } from "@/lib/predict/copy";
import { DEFAULT_MODEL_IDS, loadPredictData } from "@/lib/predict/models.server";
import { SHOW_MODEL_SCORES, SITE_NAME } from "@/lib/site";

export const dynamic = "error";

// FR-021: the page's title is the site's name; the description is the tagline.
export const metadata: Metadata = {
  title: { absolute: SITE_NAME },
  description: copy.tagline,
  openGraph: { siteName: SITE_NAME, title: SITE_NAME, description: copy.tagline, type: "website" },
};

export default function Page() {
  const { models } = loadPredictData();
  // The loader fails the build when the final model is missing, so this always finds it.
  const finalModel = models.find((m) => m.id === DEFAULT_MODEL_IDS[0])!;
  // FR-012a: no scores while SHOW_MODEL_SCORES is off; the picker and menu then leave the score slot out.
  const scores = SHOW_MODEL_SCORES
    ? Object.fromEntries(models.map((m) => [m.id, <HeadlineScore key={m.id} model={m} />]))
    : {};
  return (
    <PredictApp
      models={models}
      scores={scores}
      head={<SidebarHead />}
      about={<SidebarAbout model={finalModel} />}
    />
  );
}
