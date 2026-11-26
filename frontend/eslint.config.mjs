import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// A later config object's `no-restricted-syntax` replaces the earlier one's options, so each scope lists every
// selector that applies to it.
const base = [
  {
    selector:
      "JSXAttribute[name.name='style'] Property[key.name=/^(color|background|backgroundColor|borderColor|outlineColor|fill|stroke|caretColor|accentColor|boxShadow|textShadow)$/]",
    message: "Inline-style colours are banned. Use a token utility (Constitution Art. II).",
  },
  {
    selector: "Literal[value=/outline[-:]\\s*none/]",
    message: "Never remove the focus outline (DS 13, FR-008).",
  },
  {
    selector: "TemplateElement[value.raw=/outline[-:]\\s*none/]",
    message: "Never remove the focus outline (DS 13, FR-008).",
  },
];

// DS 3, 15: no glass. Chrome on the image is a solid translucent fill.
const backdropMessage = "backdrop-filter and backdrop-blur are banned. Use the solid --chrome fill (DS 15).";
const backdrop = [
  { selector: "Literal[value=/backdrop-(filter|blur)/]", message: backdropMessage },
  { selector: "TemplateElement[value.raw=/backdrop-(filter|blur)/]", message: backdropMessage },
  { selector: "Property[key.name=/^(Webkit)?[bB]ackdropFilter$/]", message: backdropMessage },
];

// DS 6.3: the cue colour never appears over a photo.
const cueMessage = "The cue colour is banned on the image overlays (DS 6.3). Use the class colours or --chrome.";
const cue = [
  { selector: "Literal[value=/-cue\\b/]", message: cueMessage },
  { selector: "TemplateElement[value.raw=/-cue\\b/]", message: cueMessage },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: { "no-restricted-syntax": ["error", ...base] },
  },
  {
    files: ["app/**/*.{js,jsx,ts,tsx,mjs}", "components/**/*.{js,jsx,ts,tsx,mjs}"],
    rules: { "no-restricted-syntax": ["error", ...base, ...backdrop] },
  },
  {
    files: ["components/predict/overlay-*"],
    rules: { "no-restricted-syntax": ["error", ...base, ...backdrop, ...cue] },
  },
  globalIgnores([".next/**", ".next-e2e/**", "out/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
