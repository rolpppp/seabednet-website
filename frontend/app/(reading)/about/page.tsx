import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArchitectureFigure } from "@/components/about/ArchitectureFigure";
import { CitationBlock } from "@/components/about/CitationBlock";
import { Button } from "@/components/ui/button";
import { Pending } from "@/components/research/pending";
import { PageTitle } from "@/components/layout/page-title";
import { buildBibtex, ccLicenceUrl, credits, fullTitle, thesis, type LinkState } from "@/content/thesis";
import { aboutJsonLdScript } from "@/lib/about-jsonld";
import { joddDatasetCitation, joddLicenceLine } from "@/lib/site";

const authorName = `${thesis.author.given} ${thesis.author.family}`;

export const metadata: Metadata = {
  title: "About",
  description: `${fullTitle}. ${thesis.bibtexType} by ${authorName}, ${thesis.institution}, ${thesis.year}.`,
};

// Links in prose: --accent text (DS 6.1), always underlined so they stand apart from the text without colour (DS 13).
const textLink = "text-primary underline decoration-1 underline-offset-4 transition-control hover:text-primary-hover";
const sectionClass = "flex flex-col gap-4";
const h2Class = "text-h4 text-foreground";

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={textLink}>
      {children}
    </a>
  );
}

/** Credit lines from lib/site.ts with the DOI and the licence name turned into links. No new text except the licence sentence. */
function Acknowledgements() {
  const doiUrl = joddDatasetCitation.match(/https:\/\/\S+$/)?.[0];
  const citationText = doiUrl ? joddDatasetCitation.slice(0, joddDatasetCitation.length - doiUrl.length).trimEnd() : joddDatasetCitation;
  const paperDoi = credits.joddPaper.match(/doi:(\S+?)\.$/);
  const paperBefore = paperDoi ? credits.joddPaper.slice(0, paperDoi.index) : credits.joddPaper;
  const licenceName = "CC BY-NC-SA 4.0";
  const licenceRest = joddLicenceLine.startsWith(licenceName) ? joddLicenceLine.slice(licenceName.length) : "";

  return (
    <p className="text-body">
      {credits.jodd} {citationText} {doiUrl ? <Ext href={doiUrl}>{doiUrl}</Ext> : null} Dataset licence:{" "}
      <Ext href={ccLicenceUrl}>{licenceName}</Ext>
      {licenceRest}. {paperBefore}
      {paperDoi ? <Ext href={`https://doi.org/${paperDoi[1]}`}>{`doi:${paperDoi[1]}`}</Ext> : null}
      {paperDoi ? "." : null} {credits.joddSeg} JODD-Seg is released under the same licence. {credits.backbones}
    </p>
  );
}

function LinksRow() {
  const rows: [string, LinkState][] = [
    ["Paper (PDF)", thesis.links.paper],
    ["Code", thesis.links.code],
    ["Dataset", thesis.links.dataset],
  ];
  const shown = rows.flatMap(([label, state]) => (state.status === "public" ? [{ label, href: state.href }] : []));
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4">
      {shown.map(({ label, href }) => (
        <li key={label}>
          <Button asChild variant="text" size="sm" arrow>
            <a href={href}>{label}</a>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <article className="mx-auto flex w-full max-w-180 flex-col gap-12 pb-16">
      <header className="flex flex-col gap-2">
        <PageTitle>{thesis.title}</PageTitle>
        <p className="-mt-6 text-h3 text-text-2">{thesis.subtitle}</p>
        <div className="mt-2 flex flex-col text-body">
          <p className="text-foreground">{authorName}</p>
          <p className="text-text-2">
            {thesis.programme} · {thesis.institution} · {thesis.year}
          </p>
          <p className="text-text-2">Adviser: {thesis.adviser}</p>
        </div>
        <LinksRow />
      </header>

      <section aria-labelledby="abstract" className={sectionClass}>
        <h2 id="abstract" className={h2Class}>
          Abstract
        </h2>
        {thesis.abstract.status === "public" ? (
          thesis.abstract.paragraphs.map((text) => (
            <p key={text} className="text-body-long">
              {text}
            </p>
          ))
        ) : (
          <p data-placeholder="abstract" className="text-body">
            <Pending>Abstract pending. The final text, describing the deployed model, has not been added yet.</Pending>
          </p>
        )}
      </section>

      <section aria-labelledby="how-it-works" className={sectionClass}>
        <h2 id="how-it-works" className={h2Class}>
          How it works
        </h2>
        <p className="text-body-long">
          Each image is processed three ways for colour, then read by a ConvNeXt and a DINOv2 vision transformer side by
          side. Their features are blended at every scale, and two separate heads predict boxes and masks. The heads are
          decoupled: neither uses the other&apos;s output, so the number of boxes and the number of masks for one image
          can differ.
        </p>
        <ArchitectureFigure />
        <p>
          <Button asChild variant="text" size="sm" arrow>
            <Link href="/results">Read the results</Link>
          </Button>
        </p>
      </section>

      <CitationBlock bibtex={buildBibtex()} />

      <section aria-labelledby="acknowledgements" className={sectionClass}>
        <h2 id="acknowledgements" className={h2Class}>
          Acknowledgements
        </h2>
        <Acknowledgements />
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: aboutJsonLdScript() }} />
    </article>
  );
}
