// The predict page's navy sidebar text (DS 10.1, FR-002, US6). Server components: the island places them, so the
// text is plain HTML that reads without JavaScript. The step list between them is the island's (it follows state).
import { MetricValue } from "@/components/predict/score";
import { copy } from "@/lib/predict/copy";
import type { PredictModel } from "@/lib/predict/types";
import { GITHUB_URL, SHOW_MODEL_SCORES } from "@/lib/site";

/** Title (the page's only h1) and tagline. */
export function SidebarHead() {
  return (
    <>
      <h1 className="text-title text-side-heading">{copy.title}</h1>
      <p className="max-w-[30ch] text-lead text-text-2">{copy.tagline}</p>
    </>
  );
}

/** Architecture sentence, the final model's test scores, the byline and the link row. */
export function SidebarAbout({ model }: { model: PredictModel }) {
  const links = [
    { label: copy.links.results, href: "/results" },
    { label: copy.links.about, href: "/about" },
    ...(GITHUB_URL ? [{ label: copy.links.github, href: GITHUB_URL }] : []),
  ];
  return (
    <div className="flex flex-col gap-4 text-caption">
      <p className="text-muted-foreground">{copy.architecture}</p>
      {SHOW_MODEL_SCORES ? (
        <p data-testid="metric-line" className="num text-text-2">
          <MetricValue m={model.boxAp} /> {copy.metric.boxAp} · <MetricValue m={model.maskAp} /> {copy.metric.maskAp} ·{" "}
          <MetricValue m={model.miou} /> {copy.metric.miou} {copy.metric.testPhotos}
        </p>
      ) : null}
      <hr className="border-border" />
      <p className="text-muted-foreground">{copy.byline}</p>
      <p className="flex flex-wrap gap-x-4">
        {links.map((l) => (
          // Plain links: a full page load to a reading page, and no router code on this page (R4).
          <a
            key={l.href}
            href={l.href}
            className="-my-2.5 py-2.5 text-muted-foreground transition-colors duration-micro ease-out hover:text-foreground"
          >
            {l.label}
          </a>
        ))}
      </p>
    </div>
  );
}
