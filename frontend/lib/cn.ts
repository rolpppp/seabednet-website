import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge only knows Tailwind's default scales, so it reads the DS type utilities (text-small, text-lead …)
 * as text colours and drops them when a colour follows. Teach it the names from globals.css (DS 5.1, 7).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["tag", "item", "control", "menu", "well"],
      shadow: ["well", "pop", "raise", "button", "button-hover", "handle"],
    },
    classGroups: {
      "font-size": [
        {
          text: [
            "count", "h1", "title", "h2", "h3", "h4", "lead", "body", "body-long", "small", "caption", "micro", "code",
            "code-block",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
