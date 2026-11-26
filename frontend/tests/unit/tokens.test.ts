import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(import.meta.dirname, "../../app/globals.css"), "utf8");

/** Returns the body of the first block whose header matches `header` exactly, using brace matching. */
function block(source: string, header: string): string {
  const start = source.indexOf(`${header} {`);
  if (start === -1) throw new Error(`block not found: ${header}`);
  let depth = 0;
  const open = source.indexOf("{", start);
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}") depth--;
    if (depth === 0) return source.slice(open + 1, i);
  }
  throw new Error(`unterminated block: ${header}`);
}

function declarations(body: string): Array<[string, string]> {
  return [...body.matchAll(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/gm)].map((m) => [m[1]!, m[2]!.trim()]);
}

const root = () => block(css, ":root");
const rootDecls = () => new Map(declarations(root()));
/** Lower-cases hex and removes spaces so "rgb(6 18 26 / .78)" and "rgb(6 18 26/.78)" compare equal. */
const norm = (v: string) => v.toLowerCase().replace(/\s+/g, "");

// DS v5 section 6.1 (light), 6.2 (navy, well and chrome), 15 (navy primary hover). Values exactly as written there.
const PALETTE: Record<string, string> = {
  bg: "#F6F8F9",
  surface: "#FFFFFF",
  subtle: "#F1F5F7",
  track: "#E8EDF0",
  border: "#E3E9EC",
  "control-border": "#DCE3E7",
  "control-border-hover": "#B9C7CE",
  text: "#13202A",
  "text-2": "#4A5861",
  "text-3": "#5E6B73",
  accent: "#086288",
  "accent-hover": "#064E6C",
  "accent-soft": "#EAF2F5",
  "on-accent": "#FFFFFF",
  meter: "#2F6F8C",
  "meter-unsure": "#A9B7BF",
  found: "#0E6B3E",
  worse: "#9A3B2E",
  "notice-bg": "#FFF3D4",
  "notice-text": "#5C4300",
  "side-bg": "#0A1E29",
  "side-surface": "#0F2531",
  "side-subtle": "#132C39",
  "side-border": "#1F3946",
  "side-heading": "#F3F7F9",
  "side-text": "#E6EEF2",
  "side-text-2": "#C3D1D8",
  "side-text-3": "#8FA5B1",
  "side-done": "#163241",
  "side-ring": "#33505F",
  cue: "#7ED0E0",
  "cue-hover": "#A6E0EB",
  well: "#17191B",
  "well-hover": "#1E2124",
  chrome: "rgb(6 18 26 / .78)",
  "chrome-text": "#EEF4F6",
  "chrome-text-2": "#9DB0BA",
  "chrome-active": "rgb(233 241 244 / .16)",
  halo: "#06121A",
  "on-well": "#F3F7F9",
  "well-button": "#E9F1F4",
  "well-button-hover": "#FFFFFF",
};

// DS v5 section 8.
const CLASS_COLOURS = [
  "#FF7A6B", "#FFD25C", "#5CE1A0", "#FF9F43", "#C89BFF", "#FF86C8", "#B6F05A", "#6FD3FF", "#F25F8B", "#E8E06A",
  "#9AA8FF", "#FFB3A0", "#4FE3E3", "#D7A6FF", "#FFC28A", "#A6F0C6", "#FF6FE0", "#F5F5A3", "#8FE36B", "#FFA8E0",
];
const CB_COLOURS = ["#F5A623", "#5DB8F0", "#2FC59A", "#F2E35C", "#4F9BE0", "#F07D3C", "#E58BC2", "#FFFFFF"];

// DS v5 section 7.
const RADII: Record<string, string> = { tag: "7px", item: "9px", control: "12px", menu: "14px", well: "18px" };
const SHADOWS: Record<string, string> = {
  "well-shadow": "0 1px 2px rgb(10 30 41/.08), 0 28px 56px -24px rgb(10 30 41/.45)",
  "pop-shadow": "0 1px 2px rgb(10 30 41/.05), 0 16px 40px -16px rgb(10 30 41/.28)",
  raise: "0 1px 2px rgb(10 30 41/.1), 0 2px 8px -2px rgb(10 30 41/.08)",
  "button-shadow": "0 1px 2px rgb(6 78 108/.18)",
  "button-shadow-hover": "0 1px 2px rgb(6 78 108/.2), 0 10px 24px -10px rgb(6 78 108/.55)",
  "handle-shadow": "0 2px 6px rgb(6 18 26/.35), 0 10px 24px -8px rgb(6 18 26/.5)",
};
const SHADOW_UTILITIES = ["well", "pop", "raise", "button", "button-hover", "handle"];

// DS v5 section 12.
const MOTION: Record<string, string> = {
  "ease-out": "cubic-bezier(0.23,1,0.32,1)",
  "ease-expo": "cubic-bezier(0.16,1,0.3,1)",
  "ease-trace": "cubic-bezier(0.65,0,0.35,1)",
  "d-press": "120ms",
  "d-micro": "160ms",
  "d-ui": "220ms",
  "d-menu": "240ms",
  "d-reveal": "360ms",
  "d-enter": "520ms",
  "d-focus": "720ms",
  "d-trace": "760ms",
  "d-stagger": "90ms",
  "d-stagger-start": "80ms",
};
// Plan 6.2. `spin` is Tailwind's built-in animate-spin (DS 12 gives the spinner no duration of its own).
const KEYFRAMES = ["focus-in", "trace", "fade-in", "tag-in", "row-in", "menu-in", "split-in", "grow", "breathe"];

// Plan 6.2 / DS 15: shadcn names in the light :root, remapped by .side and the dark reading theme.
const SEMANTIC_LIGHT = [
  "background", "foreground", "card", "popover", "primary", "primary-hover", "primary-foreground", "ring",
  "secondary", "muted", "muted-foreground", "text-2", "accent", "accent-foreground", "border", "input", "input-hover",
  "radius", "meter", "meter-unsure", "found", "worse", "notice", "notice-foreground", "well", "well-hover", "chrome",
  "chrome-foreground", "chrome-muted", "halo", "on-well", "cue",
].map((n) => `--${n}`);
const SEMANTIC_NAVY = [
  "background", "foreground", "card", "popover", "primary", "primary-hover", "primary-foreground", "ring",
  "secondary", "muted", "muted-foreground", "text-2", "accent", "accent-foreground", "border", "input",
].map((n) => `--${n}`);

// DS v5 section 5.1.
const TYPE_UTILITIES = [
  "count", "h1", "title", "h2", "h3", "h4", "lead", "body", "body-long", "small", "caption", "micro", "code",
];

const navyDark = () => block(block(css, "@media (prefers-color-scheme: dark)"), ":root:not(.force-light)");

describe("globals.css: DS v5 raw tokens", () => {
  it.each(Object.entries(PALETTE))("--ds-%s is %s (DS 6.1, 6.2)", (name, value) => {
    expect(norm(rootDecls().get(`--ds-${name}`) ?? "missing")).toBe(norm(value));
  });

  it("defines the 20 class colours and the 8 colour-blind colours in order (DS 8)", () => {
    const decls = rootDecls();
    CLASS_COLOURS.forEach((hex, i) => expect(norm(decls.get(`--ds-class-${i + 1}`) ?? ""), `class-${i + 1}`).toBe(norm(hex)));
    CB_COLOURS.forEach((hex, i) => expect(norm(decls.get(`--ds-cb-${i + 1}`) ?? ""), `cb-${i + 1}`).toBe(norm(hex)));
    expect(decls.has("--ds-class-21")).toBe(false);
  });

  it.each(Object.entries(RADII))("--ds-r-%s is %s and gives rounded-%s (DS 7)", (name, value) => {
    expect(rootDecls().get(`--ds-r-${name}`)).toBe(value);
    expect(block(css, "@theme inline")).toMatch(new RegExp(`--radius-${name}:\\s*var\\(--ds-r-${name}\\);`));
  });

  it("has no v4 card radius", () => {
    expect(css).not.toMatch(/--radius-card|--ds-radius-card/);
  });

  it.each(Object.entries(SHADOWS))("--ds-%s matches DS 7", (name, value) => {
    expect(norm(rootDecls().get(`--ds-${name}`) ?? "missing")).toBe(norm(value));
  });

  it.each(SHADOW_UTILITIES)("defines the shadow-%s utility", (name) => {
    expect(block(css, "@theme inline")).toMatch(new RegExp(`--shadow-${name}:\\s*var\\(--`));
  });

  it.each(Object.entries(MOTION))("--ds-%s is %s (DS 12)", (name, value) => {
    expect(norm(rootDecls().get(`--ds-${name}`) ?? "missing")).toBe(norm(value));
  });

  it.each(KEYFRAMES)("defines @keyframes %s and an animate-* utility that uses it", (name) => {
    expect(css).toMatch(new RegExp(`@keyframes ${name} \\{`));
    expect(css).toMatch(new RegExp(`@utility animate-[a-z-]+ \\{[^}]*animation:\\s*${name}\\s`));
  });

  it("declares every --ds-* token exactly once, in :root", () => {
    const all = [...css.matchAll(/^\s*(--ds-[a-z0-9-]+)\s*:/gm)].map((m) => m[1]!);
    expect(new Set(all).size).toBe(all.length);
    const inRoot = declarations(root()).map(([n]) => n);
    for (const name of all) expect(inRoot, name).toContain(name);
  });

  it("keeps hex and rgb literals on --ds-* declarations only", () => {
    const stripped = css
      .split("\n")
      .filter((line) => !/^\s*--ds-[a-z0-9-]+\s*:/.test(line))
      .join("\n")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    expect(stripped).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(stripped).not.toMatch(/\brgba?\(/);
  });
});

describe("globals.css: semantic layer and themes", () => {
  it("defines the shadcn names of DS 15 in the light :root", () => {
    const names = declarations(root()).map(([n]) => n);
    for (const name of SEMANTIC_LIGHT) expect(names, name).toContain(name);
    expect(rootDecls().get("--primary")).toBe("var(--ds-accent)");
    expect(rootDecls().get("--background")).toBe("var(--ds-bg)");
    expect(rootDecls().get("--accent")).toBe("var(--ds-accent-soft)");
  });

  describe.each([
    [".side block", () => block(css, ".side")],
    ["dark reading theme (:root:not(.force-light) in the dark media query)", navyDark],
  ])("%s", (_label, get) => {
    it("maps the DS 15 names to the navy palette by var() only", () => {
      const decls = new Map(declarations(get()));
      for (const name of SEMANTIC_NAVY) expect(decls.get(name), name).toMatch(/^var\(--ds-(side|cue)[a-z0-9-]*\)$/);
      expect(decls.get("--background")).toBe("var(--ds-side-bg)");
      expect(decls.get("--primary")).toBe("var(--ds-cue)");
      expect(decls.get("--ring")).toBe("var(--ds-cue)");
    });
  });

  it(".side and the dark reading theme share one set of values", () => {
    const side = declarations(block(css, ".side"));
    const dark = new Map(declarations(navyDark()));
    for (const [name, value] of side) expect(dark.get(name), name).toBe(value);
    expect(side.length).toBe(dark.size);
  });

  it(".force-light keeps the light values in any system theme", () => {
    const body = block(css, ".force-light");
    expect(body).toMatch(/color-scheme:\s*light;/);
    const light = rootDecls();
    const decls = declarations(body);
    for (const name of SEMANTIC_NAVY) {
      expect(decls.find(([n]) => n === name)?.[1], name).toBe(light.get(name));
    }
  });

  it("sets color-scheme: light dark on :root and dark on .side", () => {
    expect(root()).toMatch(/color-scheme:\s*light dark/);
    expect(block(css, ".side")).toMatch(/color-scheme:\s*dark/);
  });

  it("has no v4 workspace theme, serif font or Inter feature settings", () => {
    expect(css).not.toMatch(/\.ws\b/);
    expect(css).not.toMatch(/--font-serif/);
    expect(css).not.toMatch(/text-display/);
    expect(css).not.toMatch(/cv11|ss01/);
    expect(css).not.toMatch(/--ds-(ocean|amber|ws-)/);
  });
});

describe("globals.css: type and helpers", () => {
  it.each(TYPE_UTILITIES)("defines the text-%s utility", (name) => {
    expect(css).toMatch(new RegExp(`@utility text-${name} \\{`));
  });

  it("only text-code and text-code-block use the mono family", () => {
    const utilities = [...css.matchAll(/@utility (text-[a-z0-9-]+) \{([^}]*)\}/g)];
    for (const [, name, body] of utilities) {
      if (name === "text-code" || name === "text-code-block") expect(body, name).toMatch(/var\(--font-mono\)/);
      else expect(body, name).not.toMatch(/--font-(mono|serif)/);
    }
  });

  it("defines .num with tabular figures", () => {
    expect(block(css, "@utility num")).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });

  it("reduced motion removes blur and draws traced outlines", () => {
    const reduce = block(css, "@media (prefers-reduced-motion: reduce)");
    expect(reduce).toMatch(/filter:\s*none\s*!important/);
    expect(reduce).toMatch(/stroke-dashoffset:\s*0\s*!important/);
    expect(reduce).toMatch(/animation-duration:\s*120ms\s*!important/);
  });
});
