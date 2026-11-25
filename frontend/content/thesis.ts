import { GITHUB_URL, credits as siteCredits } from "@/lib/site";

/**
 * Every fixed fact about the thesis, in one place (spec 007 plan 6.1). Copied from WEBSITE_HANDOFF_SEABED_LENS.md
 * section 1 and specs/README.md (adviser). Add nothing that those do not state (constitution Art. I.8).
 * Credit lines are not repeated here: they come from lib/site.ts (plan, Reconciliation).
 */

/** A fact Rolf has not supplied yet. The page shows a visible placeholder or leaves the link out. */
export type PendingState = { status: "pending" };
/** Rolf decided not to publish it. The page leaves it out and the release gate accepts that. */
export type WithheldState = { status: "withheld" };
export type PublicState<T> = { status: "public" } & T;

export type LinkState = PendingState | WithheldState | PublicState<{ href: string }>;
export type AbstractState = PendingState | PublicState<{ paragraphs: readonly string[] }>;

export type Thesis = {
  title: string;
  subtitle: string;
  author: { given: string; family: string };
  programme: string;
  institution: string;
  place: string;
  year: number;
  adviser: string;
  bibtexEntry: string;
  bibtexKey: string;
  bibtexType: string;
  links: { paper: LinkState; code: LinkState; dataset: LinkState };
  abstract: AbstractState;
};

const codeLink: LinkState = GITHUB_URL ? { status: "public", href: GITHUB_URL } : { status: "pending" };

export const thesis: Thesis = {
  title: "SeaBed-Net",
  subtitle: "Multicolor Hybrid CNN-ViT for Dual-Task Underwater Object Detection and Instance Segmentation",
  author: { given: "Rolf Genree L.", family: "Garces" },
  programme: "BS Computer Science",
  institution: "University of the Philippines Tacloban",
  place: "Tacloban City, Philippines",
  year: 2026,
  adviser: "John Paul T. Yusiong, PhD",
  bibtexEntry: "thesis",
  bibtexKey: "garces2026seabednet",
  bibtexType: "Undergraduate thesis (BS Computer Science)",
  links: {
    paper: { status: "pending" },
    code: codeLink,
    dataset: { status: "pending" },
  },
  abstract: { status: "pending" },
};

/** "SeaBed-Net: Multicolor Hybrid ..." exactly as the BibTeX title field. */
export const fullTitle = `${thesis.title}: ${thesis.subtitle}`;

/** Reproduces the Handoff section 1 BibTeX block byte for byte (no trailing newline). */
export function buildBibtex(t: Thesis = thesis): string {
  return [
    `@${t.bibtexEntry}{${t.bibtexKey},`,
    `  author      = {${t.author.family}, ${t.author.given}},`,
    `  title       = {${t.title}: ${t.subtitle}},`,
    `  type        = {${t.bibtexType}},`,
    `  institution = {${t.institution}},`,
    `  address     = {${t.place}},`,
    `  year        = {${t.year}}`,
    `}`,
  ].join("\n");
}

/** Credit lines for the Acknowledgements. Imported, not copied (plan, Reconciliation). */
export const credits = siteCredits;

/** The licence JODD and JODD-Seg are released under (Handoff section 1, spec FR-005): the Creative Commons deed. */
export const ccLicenceUrl = "https://creativecommons.org/licenses/by-nc-sa/4.0/";
