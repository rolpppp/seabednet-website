import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-restricted-syntax": [
        "error",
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
      ],
    },
  },
  globalIgnores([".next/**", ".next-e2e/**", "out/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
