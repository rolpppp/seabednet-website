import { describe, expect, it } from "vitest";
import { isActive } from "@/lib/nav";
import { GITHUB_URL, NAV_END_ITEMS, NAV_ITEMS, WORDMARK_HREF } from "@/lib/site";

describe("isActive", () => {
  it("matches / only on exactly /", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/results", "/")).toBe(false);
    expect(isActive("/about", "/")).toBe(false);
  });

  it("matches other items by prefix on a path segment", () => {
    expect(isActive("/results", "/results")).toBe(true);
    expect(isActive("/results/x", "/results")).toBe(true);
    expect(isActive("/resultsx", "/results")).toBe(false);
    expect(isActive("/about", "/results")).toBe(false);
  });
});

describe("nav items (FR-001, DS 9.13)", () => {
  it("left side is Results, About", () => {
    expect(NAV_ITEMS).toEqual([
      { label: "Results", href: "/results" },
      { label: "About", href: "/about" },
    ]);
  });

  it("right side is GitHub, Thesis; GitHub is left out until its URL is public", () => {
    const expected = [
      ...(GITHUB_URL ? [{ label: "GitHub", href: GITHUB_URL }] : []),
      { label: "Thesis", href: "/about" },
    ];
    expect(NAV_END_ITEMS).toEqual(expected);
  });

  it("no item is a dead link, and Try it, Explore and the Lab are gone", () => {
    const all = [...NAV_ITEMS, ...NAV_END_ITEMS];
    for (const item of all) expect(item.href, item.label).toMatch(/^(\/|https:\/\/)/);
    const labels = all.map((i) => i.label);
    for (const gone of ["Try it", "Explore", "Lab", "Component Lab"]) expect(labels).not.toContain(gone);
    const hrefs = all.map((i) => i.href);
    for (const gone of ["/try", "/explore", "/lab"]) expect(hrefs).not.toContain(gone);
  });

  it("the wordmark links to /", () => {
    expect(WORDMARK_HREF).toBe("/");
  });
});
