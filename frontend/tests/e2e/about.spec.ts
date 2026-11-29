import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { buildBibtex, fullTitle, thesis } from "@/content/thesis";
import { GITHUB_URL, credits, joddDatasetCitation, joddLicenceLine } from "@/lib/site";
import { handoffBibtex, handoffBibtexTitle } from "./helpers/handoff";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const FENCE = handoffBibtex();

/** axe through AxeBuilder directly (no shared helper in 001). Fails on serious or critical only. */
async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  for (const v of violations) console.log(`  [${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  expect(blocking.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
}

const article = (page: Page) => page.locator("main article");
const section = (page: Page, heading: string) =>
  page.locator("main article section").filter({ has: page.getByRole("heading", { level: 2, name: heading, exact: true }) });
const copyButton = (page: Page) => page.locator("main article section button");
const statusRegion = (page: Page) => page.locator("main article [role='status']");

test.describe("about: content module", () => {
  test("buildBibtex() equals the Handoff fence and fullTitle equals its title field (SC-001)", () => {
    expect(buildBibtex()).toBe(FENCE);
    expect(fullTitle).toBe(handoffBibtexTitle());
  });
});

test.describe("about", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/about");
  });

  test("header facts (US1-1)", async ({ page }) => {
    await expect(page.locator("h1")).toHaveCount(1);
    const h1 = page.locator("h1");
    await expect(h1).toHaveText("SeaBed-Net");
    // DS v5 section 5: one sans family (was Source Serif 4 in v4; see 010 tasks.md Notes).
    expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Host[ _]Grotesk/);
    const header = article(page).locator("header");
    await expect(header).toContainText(thesis.subtitle);
    await expect(header).toContainText("Rolf Genree L. Garces");
    await expect(header).toContainText("BS Computer Science · University of the Philippines Tacloban · 2026");
    await expect(header).toContainText("Adviser: John Paul T. Yusiong, PhD");
  });

  test("links row (US1-2)", async ({ page }) => {
    const header = article(page).locator("header");
    const rows = [
      ["Paper (PDF)", thesis.links.paper],
      ["Code", thesis.links.code],
      ["Dataset", thesis.links.dataset],
    ] as const;
    for (const [text, state] of rows) {
      const link = header.getByRole("link", { name: text, exact: true });
      if (state.status === "public") {
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAttribute("href", state.href);
      } else {
        await expect(link).toHaveCount(0);
        await expect(header.getByText(text, { exact: true })).toHaveCount(0);
      }
    }
    expect(thesis.links.code.status === "public" ? thesis.links.code.href : null).toBe(GITHUB_URL);
  });

  test("abstract states", async ({ page }) => {
    const abstract = section(page, "Abstract");
    if (thesis.abstract.status === "pending") {
      const ph = page.locator('[data-placeholder="abstract"]');
      await expect(ph).toHaveCount(1);
      await expect(ph).toBeVisible();
      await expect(ph).toHaveText(
        "Abstract pending. The final text, describing the deployed model, has not been added yet.",
      );
      await expect(abstract.locator("p")).toHaveCount(1);
    } else {
      await expect(page.locator("[data-placeholder]")).toHaveCount(0);
      await expect(abstract.locator("p")).toHaveCount(thesis.abstract.paragraphs.length);
    }
    const text = (await page.locator("main").textContent()) ?? "";
    for (const banned of ["HSV", "CIELAB", "DAPFT"]) expect(text).not.toContain(banned);
  });

  test("how it works (US2-1)", async ({ page }) => {
    const how = section(page, "How it works");
    await expect(how).toHaveCount(1);
    const first = how.locator("p").first();
    await expect(first).toContainText(/number of boxes and the number of masks for one image can differ/);
    // the paragraph comes before the figure in the DOM
    const order = await how.evaluate((el) => {
      const p = el.querySelector("p");
      const f = el.querySelector("figure");
      return !!p && !!f && !!(p.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
    const link = how.getByRole("link", { name: /Read the results/ });
    await expect(link).toHaveAttribute("href", "/results");
  });

  test("figure (FR-003)", async ({ page }) => {
    const figure = page.locator("main article figure");
    await expect(figure).toHaveCount(1);
    await expect(figure.locator("figcaption")).toHaveText(/^Figure 1\. The deployed model \(B0\)\./);

    const items = figure.locator("ol li");
    await expect(items).toHaveCount(6);
    const texts = await items.allTextContents();
    const expected: RegExp[][] = [
      [/RGB/],
      [/RedComp/, /Shades-of-Gray/],
      [/ConvNeXt-S/, /DINOv2 ViT-L\/14/],
      [/convex/i],
      [/FPN/],
      [/TOOD/, /SOLOv2/],
    ];
    expected.forEach((patterns, i) => {
      for (const p of patterns) expect(texts[i]).toMatch(p);
    });

    const svg = figure.locator("svg").first();
    await expect(svg).toHaveAttribute("aria-hidden", "true");
    const svgText = (await svg.textContent()) ?? "";
    expect(svgText).toContain("CNN branch");
    expect(svgText).toContain("ViT branch");
    const body = (await page.locator("body").textContent()) ?? "";
    expect(body).not.toContain("texture and edges");
    expect(body).not.toContain("scene context");

    const bad = await svg.evaluate((root) =>
      [...root.querySelectorAll("*")]
        .flatMap((el) => [el.getAttribute("fill"), el.getAttribute("stroke")])
        .filter((v): v is string => v !== null && !/^(none|currentColor|var\(--[a-z-]+\))$/.test(v)),
    );
    expect(bad).toEqual([]);
    const filled = await svg.evaluate((root) =>
      [...root.querySelectorAll("rect")].filter((r) => getComputedStyle(r).fill !== "none").length,
    );
    expect(filled).toBe(0);

    const scroller = figure.locator('[tabindex="0"][role="group"]');
    await expect(scroller).toHaveCount(1);
    expect(await scroller.getAttribute("aria-label")).toContain("Figure 1");
    const labelledby = await figure.getAttribute("aria-labelledby");
    expect(labelledby).toBeTruthy();
    await expect(page.locator(`#${labelledby}`)).toContainText("Figure 1.");
  });

  test("credits (FR-005)", async ({ page }) => {
    const ack = section(page, "Acknowledgements");
    await expect(ack).toContainText("Takaki Nishio, Yuki Kawae (2025). J-EDI Organism Detection Dataset (JODD). JAMSTEC.");
    await expect(ack).toContainText(joddDatasetCitation);
    await expect(ack).toContainText(credits.jodd);
    await expect(ack).toContainText(credits.joddPaper);
    await expect(ack).toContainText(credits.joddSeg);
    await expect(ack).toContainText(credits.backbones);
    await expect(ack).toContainText(joddLicenceLine);
    await expect(ack).toContainText(/Data in Brief/);
    await expect(ack).toContainText(/SAM 3/);
    await expect(ack).toContainText(/three human reviewers/);
    await expect(ack).toContainText(/same licence/);
    await expect(ack).toContainText("ConvNeXt-S");
    await expect(ack).toContainText("DINOv2");
    await expect(ack.locator('a[href="https://doi.org/10.17596/0004035"]')).toHaveCount(1);
    await expect(ack.locator('a[href="https://doi.org/10.1016/j.dib.2026.112462"]')).toHaveCount(1);
    const licence = ack.getByRole("link", { name: "CC BY-NC-SA 4.0", exact: true });
    await expect(licence).toHaveCount(1);
    expect(await licence.getAttribute("href")).toMatch(/^https:\/\/creativecommons\.org\/licenses\/by-nc-sa\/4\.0\/?$/);
  });

  test("json-ld (FR-006)", async ({ page }) => {
    const scripts = page.locator('script[type="application/ld+json"]');
    await expect(scripts).toHaveCount(1);
    const raw = (await scripts.textContent()) ?? "";
    expect(raw).not.toContain("<");
    const data = JSON.parse(raw);
    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("ScholarlyArticle");
    expect(data.headline).toBe(fullTitle);
    expect(data.author.name).toBe(`${thesis.author.given} ${thesis.author.family}`);
    if (thesis.abstract.status === "pending") expect(data).not.toHaveProperty("abstract");
    expect(data).not.toHaveProperty("url");
  });

  test("shape: column, no cards, mono block, no images, no metrics (FR-001, FR-004)", async ({ page }) => {
    const box = await article(page).boundingBox();
    expect(box?.width).toBeLessThanOrEqual(720);

    const styled = await page.evaluate(() =>
      [...document.querySelectorAll("main *")]
        .filter((el) => !el.closest("svg"))
        .filter((el) => {
          const cs = getComputedStyle(el);
          const hasBg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
          const rounded = parseFloat(cs.borderTopLeftRadius) > 0;
          return cs.boxShadow !== "none" || (hasBg && rounded);
        })
        .map((el) => el.tagName),
    );
    expect(styled).toEqual(["PRE"]);
    const shadows = await page.evaluate(
      () => [...document.querySelectorAll("main *")].filter((el) => getComputedStyle(el).boxShadow !== "none").length,
    );
    expect(shadows).toBe(0);

    const pre = article(page).locator("pre");
    const { font, bg, expected } = await pre.evaluate((el) => {
      const probe = document.createElement("div");
      // DS v5 section 10.3: BibTeX on --subtle, which is shadcn's --secondary in v5 (v4 mapped --muted to it).
      probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue("--secondary");
      document.body.appendChild(probe);
      const expectedBg = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const cs = getComputedStyle(el);
      return { font: cs.fontFamily, bg: cs.backgroundColor, expected: expectedBg };
    });
    expect(font).toMatch(/JetBrains|monospace/i);
    expect(bg).toBe(expected);

    await expect(page.locator("img")).toHaveCount(0);
    const text = (await page.locator("main").textContent()) ?? "";
    expect(text).not.toMatch(/\b0\.\d{3,4}\b|\b\d+(\.\d+)?\s*(AP|AP50|%)\b/);

    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h2")).toHaveText(["Abstract", "How it works", "Citation", "Acknowledgements"]);
  });

  test("nav: Thesis points here (spec summary)", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link", { name: "Thesis", exact: true })).toHaveAttribute("href", "/about");
    await expect(nav.getByRole("link", { name: "About", exact: true })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("about: copy button", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("copies the Handoff BibTeX, says Copied for 1.8 s, announces it (US3-1)", async ({ page }) => {
    await page.clock.install();
    await page.goto("/about");
    const button = copyButton(page);
    await expect(button).toHaveText("Copy BibTeX");
    await expect(article(page).locator("pre code")).toHaveText(FENCE);
    await page.clock.pauseAt(new Date(Date.now() + 60_000));

    await button.click();
    await expect(button).toHaveText("Copied");
    await expect(statusRegion(page)).toHaveText("BibTeX copied to the clipboard.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FENCE);

    await page.clock.runFor(1700);
    await expect(button).toHaveText("Copied");
    await page.clock.runFor(200);
    await expect(button).toHaveText("Copy BibTeX");
    await expect(statusRegion(page)).toHaveText("");
  });

  test("a second click restarts the timer", async ({ page }) => {
    await page.clock.install();
    await page.goto("/about");
    const button = copyButton(page);
    await expect(button).toHaveText("Copy BibTeX");
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    await button.click();
    await expect(button).toHaveText("Copied");
    await page.clock.runFor(1000);
    await button.click();
    await page.waitForTimeout(150); // let the clipboard promise settle on the real clock; the page clock is paused
    await expect(button).toHaveText("Copied");
    await page.clock.runFor(1000);
    await expect(button).toHaveText("Copied");
    await page.clock.runFor(900);
    await expect(button).toHaveText("Copy BibTeX");
  });
});

test.describe("about: copy button, manual fallback", () => {
  const variants: [string, string][] = [
    ["navigator.clipboard is missing", "Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });"],
    [
      "writeText rejects",
      "Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true });",
    ],
  ];
  for (const [name, script] of variants) {
    test(`${name}: selects the text and tells the reader to press Ctrl or Command C`, async ({ page }) => {
      await page.addInitScript(script);
      await page.clock.install();
      await page.goto("/about");
      const button = copyButton(page);
      await expect(button).toHaveText("Copy BibTeX");
      await page.clock.pauseAt(new Date(Date.now() + 60_000));

      await button.click();
      await expect(button).toContainText("Ctrl");
      await expect(button).toContainText("⌘");
      expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(FENCE);
      await expect(statusRegion(page)).toHaveText("BibTeX selected. Press Control or Command plus C to copy.");
      await expect(button).toBeFocused();

      // the hint lasts 8 s, restarted by a new click
      await page.clock.runFor(5000);
      await button.click();
      await page.clock.runFor(5000);
      await expect(button).toContainText("Ctrl");
      await page.clock.runFor(3100);
      await expect(button).toHaveText("Copy BibTeX");
      await expect(statusRegion(page)).toHaveText("");
    });
  }

  test("clearing the selection resets the hint", async ({ page }) => {
    await page.addInitScript("Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });");
    await page.goto("/about");
    const button = copyButton(page);
    await expect(button).toHaveText("Copy BibTeX");
    await button.click();
    await expect(button).toContainText("Ctrl");
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    await expect(button).toHaveText("Copy BibTeX");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Phase 8: accessibility, 320 px, keyboard, motion, no JavaScript, no third parties (T040 to T044)

test.describe("about: accessibility (SC-002)", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const width of [1280, 320]) {
      test(`no serious or critical axe violations at ${width} px, ${scheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/about");
        await expectNoSeriousViolations(page);
      });
    }
  }

  test("no serious or critical axe violations with the manual copy hint showing", async ({ page }) => {
    await page.addInitScript("Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });");
    await page.goto("/about");
    await copyButton(page).click();
    await expect(copyButton(page)).toContainText("Ctrl");
    await expectNoSeriousViolations(page);
  });

  test("figure strokes reach 3:1 against the page in light and dark (DS 6.4)", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/about");
      const ratio = await page.locator("main figure [role='group']").evaluate((el) => {
        // Resolve any CSS colour (oklch, lab, rgb) to sRGB bytes through a canvas.
        const toRgb = (css: string) => {
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.fillStyle = css;
          ctx.fillRect(0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const lum = ([r = 0, g = 0, b = 0]: number[]) => {
          const lin = (c: number) => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        };
        let bgEl: Element | null = el;
        let bg = "rgba(0, 0, 0, 0)";
        while (bgEl) {
          bg = getComputedStyle(bgEl).backgroundColor;
          if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") break;
          bgEl = bgEl.parentElement;
        }
        const a = lum(toRgb(getComputedStyle(el).color));
        const b = lum(toRgb(bg));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      console.log(`figure stroke contrast (${scheme}): ${ratio.toFixed(2)}:1`);
      expect(ratio).toBeGreaterThanOrEqual(3);
    }
  });
});

test.describe("about: 320 px", () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test("no page scroll; BibTeX wraps; the figure scrolls in its own box", async ({ page }) => {
    await page.goto("/about");
    const m = await page.evaluate(() => {
      const pre = document.querySelector("main article pre")!;
      const box = document.querySelector("main figure [role='group']")!;
      return {
        page: document.documentElement.scrollWidth,
        inner: window.innerWidth,
        preScroll: pre.scrollWidth,
        preClient: pre.clientWidth,
        figScroll: box.scrollWidth,
        figClient: box.clientWidth,
      };
    });
    expect(m.page).toBeLessThanOrEqual(m.inner);
    expect(m.preScroll).toBeLessThanOrEqual(m.preClient);
    expect(m.figScroll).toBeGreaterThan(m.figClient);
  });
});

test.describe("about: keyboard", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("Tab order runs skip link, nav, figure, results link, copy, acknowledgements, footer", async ({ page }) => {
    await page.goto("/about");
    await expect(copyButton(page)).toBeVisible();
    const order: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const id = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return "body";
        const where = el.closest("footer") ? "footer" : el.closest("nav") ? "nav" : el.closest("main") ? "main" : "other";
        const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "";
        return `${where}|${el.tagName}|${name}`;
      });
      if (id === "body" || order.includes(id)) break;
      order.push(id);
    }
    const at = (re: RegExp) => order.findIndex((s) => re.test(s));
    expect(order[0]).toMatch(/skip/i);
    const nav = at(/^nav\|/);
    const figure = at(/Figure 1, scrolls sideways/);
    const results = at(/^main\|A\|Read the results/);
    const copy = at(/^main\|BUTTON\|Copy BibTeX/);
    const ack = at(/^main\|A\|https:\/\/doi\.org/);
    const stops = [nav, figure, results, copy, ack];
    for (const i of stops) expect(i).toBeGreaterThan(-1);
    // The footer has no links until GITHUB_URL is set (001 T080); once it has, they come last.
    const footer = at(/^footer\|/);
    if (footer > -1) stops.push(footer);
    expect(stops).toEqual([...stops].sort((a, b) => a - b));
  });

  test("Enter and Space copy, focus stays, ring is 2 px with 2 px offset, button is at least 32 px", async ({ page }) => {
    await page.goto("/about");
    const button = copyButton(page);
    await expect(button).toBeVisible();
    // Reach the button with the keyboard so :focus-visible applies.
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      if (await button.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(button).toBeFocused();
    const ring = await button.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { width: cs.outlineWidth, offset: cs.outlineOffset, style: cs.outlineStyle };
    });
    expect(ring).toEqual({ width: "2px", offset: "2px", style: expect.not.stringMatching(/^none$/) });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(32);

    for (const key of ["Enter", "Space"]) {
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await page.keyboard.press(key);
      await expect(button).toHaveText("Copied");
      await expect(button).toBeFocused();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FENCE);
    }
  });
});

test.describe("about: touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the copy button is at least 44 px high on a coarse pointer", async ({ page }) => {
    await page.goto("/about");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const button = copyButton(page);
    await expect(button).toBeVisible();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe("about: reduced motion and third parties", () => {
  test("no running animations with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/about");
    await expect(copyButton(page)).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test("every request goes to the site's own origin", async ({ page, baseURL }) => {
    const origins = new Set<string>();
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.protocol === "http:" || url.protocol === "https:") origins.add(url.origin);
    });
    await page.goto("/about", { waitUntil: "networkidle" });
    expect([...origins]).toEqual([new URL(baseURL!).origin]);
  });
});

test.describe("about: without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("BibTeX is visible, no copy button, all four sections exist", async ({ page }) => {
    await page.goto("/about");
    await expect(article(page).locator("pre code")).toHaveText(FENCE);
    await expect(page.getByRole("button", { name: /Copy BibTeX/ })).toHaveCount(0);
    await expect(page.locator("h2")).toHaveText(["Abstract", "How it works", "Citation", "Acknowledgements"]);
  });
});
