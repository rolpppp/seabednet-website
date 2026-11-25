import { fullTitle, thesis, type Thesis } from "@/content/thesis";

/**
 * ScholarlyArticle structured data for /about (spec FR-006). Built only from `thesis`. Left out until known:
 * url (the domain is not decided), abstract while pending, the adviser, any PDF link, and any date finer than the year.
 */
export function buildAboutJsonLd(t: Thesis = thesis) {
  return {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: fullTitle,
    name: fullTitle,
    author: { "@type": "Person", name: `${t.author.given} ${t.author.family}` },
    publisher: { "@type": "CollegeOrUniversity", name: t.institution },
    sourceOrganization: { "@type": "CollegeOrUniversity", name: t.institution },
    datePublished: String(t.year),
    inLanguage: "en",
    ...(t.abstract.status === "public" ? { abstract: t.abstract.paragraphs.join("\n\n") } : {}),
  };
}

/** JSON for a <script type="application/ld+json"> tag. `<` is escaped so the data can never close the tag. */
export function aboutJsonLdScript(t: Thesis = thesis): string {
  return JSON.stringify(buildAboutJsonLd(t)).replace(/</g, "\\u003c");
}
