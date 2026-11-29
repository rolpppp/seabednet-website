/**
 * Single source for nav items and credit text (plan section 10). Text only, no metrics.
 * Credit wording is copied from WEBSITE_HANDOFF_SEABED_LENS.md section 1 ("Credit lines the site must carry")
 * and docs/design-system.md section 16 (dataset citation).
 */

export const SITE_NAME = "SeaBed Lens";

/** Rolf has not supplied the repository URL yet (tasks T080). While null, GitHub is left out of the nav (DS 9.13). */
export const GITHUB_URL: string | null = null;

/**
 * The predict page's model scores (sidebar metric line, picker and menu) are hidden for now (010 FR-012a). Set to
 * true to show them again; the score code and its unit tests stay in place.
 */
export const SHOW_MODEL_SCORES = false;

export type NavItem = { label: string; href: string };

/** The wordmark goes to the predict page, the site's front door (DS 9.13, 10.1). */
export const WORDMARK_HREF = "/";

/** Reading-page nav, left side (FR-001). Try it, Explore and the Lab are not in the nav. */
export const NAV_ITEMS: NavItem[] = [
  { label: "Results", href: "/results" },
  { label: "About", href: "/about" },
];

/** Reading-page nav, right side. "Thesis" is the About page. A link whose target isn't public yet is left out. */
export const NAV_END_ITEMS: NavItem[] = [
  ...(GITHUB_URL ? [{ label: "GitHub", href: GITHUB_URL }] : []),
  { label: "Thesis", href: "/about" },
];

export const credits = {
  jodd: "Images: J-EDI Organism Detection Dataset (JODD), JAMSTEC J-EDI.",
  joddPaper:
    'Paper: T. Nishio and Y. Kawae, "Deep-sea image dataset for organism detection," Data in Brief, vol. 65, p. 112462, 2026, doi:10.1016/j.dib.2026.112462.',
  joddSeg:
    "Instance masks: JODD-Seg, made for this thesis with SAM 3 pseudo-masks reviewed and corrected by three human reviewers.",
  backbones: "Pretrained backbones: ConvNeXt-S (ImageNet), DINOv2 (Meta).",
} as const;

/** Constitution Art. VIII.3 and DS section 16. */
export const joddLicenceLine = "CC BY-NC-SA 4.0, JAMSTEC, scientific and educational use";

/** DS section 16 item 1: the dataset citation pages that show JODD images must carry. */
export const joddDatasetCitation =
  "Takaki Nishio, Yuki Kawae (2025). J-EDI Organism Detection Dataset (JODD). JAMSTEC. https://doi.org/10.17596/0004035";
