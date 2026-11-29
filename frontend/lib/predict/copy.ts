// Every string on the predict page (010), with the spec's exact wording (FR-002 and the acceptance scenarios). US
// spelling, matching the thesis title. The e2e tests import this module for the fixed strings. No number from the
// study is written here (C-Art. I.1); class names come from the result (C-Art. IV.9).
import type { ApiErrorKind } from "./types";

/** Last words that don't take an "s" (R8). General English, not class names. */
const IRREGULAR: Record<string, string> = {
  fish: "fish",
  starfish: "starfish",
  jellyfish: "jellyfish",
  shrimp: "shrimp",
  squid: "squid",
  octopus: "octopuses",
};

/** The plural of a class name, by its last word: irregular words, then -s/-x/-z/-ch/-sh → -es, consonant + y → -ies. */
export function plural(name: string): string {
  const cut = name.lastIndexOf(" ") + 1;
  const head = name.slice(0, cut);
  const last = name.slice(cut);
  const irregular = IRREGULAR[last.toLowerCase()];
  if (irregular) return head + irregular;
  if (/(s|x|z|ch|sh)$/i.test(last)) return `${name}es`;
  if (/[^aeiou]y$/i.test(last)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
}

/** "Sea cucumber" from "sea cucumber". */
export const sentenceCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "a, b and c" */
export function joinAnd(parts: string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export const copy = {
  // Sidebar (FR-002)
  title: "SeaBed Lens",
  tagline: "Finds every object in a deep-sea photo and traces the outline of each one.",
  // The intro (011 FR-002, DS 12.1): the short slogan, and the word the outline traces around.
  introSlogan: "Finds every object in a deep-sea photo",
  introHighlight: "object",
  sidebarLabel: "About this tool",
  howItWorks: "How it works",
  steps: [
    { title: "Add a photo", text: "JPG or PNG, up to 10 MB." },
    { title: "Press Predict", text: "The final model is chosen for you. You can pick another one from the study." },
    {
      title: "See what it found",
      text: "Each object is outlined, boxed and named. Use Compare to put two models side by side.",
    },
  ],
  stepDone: "done",
  architecture:
    "A multicolor hybrid CNN–ViT: ConvNeXt-S beside DINOv2 ViT-L, with TOOD for boxes and SOLOv2 for masks. Trained on JODD-Seg.",
  metric: { boxAp: "box AP", maskAp: "mask AP", miou: "mIoU", testPhotos: "on held-out test photos" },
  byline: "R. G. L. Garces · UP Tacloban, 2026",
  links: { results: "Results", about: "About", github: "GitHub" },
  noScript: "This page needs JavaScript to run the model.",

  // Image well (US1, DS 9.14)
  dropTitle: "Drop a seafloor photo here",
  dropHint: "JPG or PNG, up to 10 MB",
  choosePhoto: "Choose a photo",
  dropToAdd: "Let go to add it",
  dropToReplace: "Let go to use this photo instead",
  chooseAnother: "Choose another photo",
  fileLabel: "Photo",
  wellPhoto: (name: string) => `Your photo, ${name}.`,
  wellResult: (n: number, sentence: string) => `Your photo with ${count(n, "object", "objects")} marked. ${sentence}`,
  layers: { label: "Show on the photo", masks: "Outlines", boxes: "Boxes" },

  // Problems (US1.3–1.4, FR-015, edge cases)
  notPhoto: "That file isn’t a JPG or PNG photo. Please choose another one.",
  tooLarge: "That photo is larger than 10 MB. Please choose a smaller one.",
  busy: "The model is busy with other photos. Please try again in a few seconds.",
  unreachable: "The model can’t be reached right now. Please try again in a minute.",
  notConnected: "The model isn’t connected yet.",

  // Model picker and menu (US3, DS 9.3–9.4)
  modelSlot: "Model",
  menuLabel: "Model",
  pending: "Pending ablation",

  // Predict (FR-014, FR-016)
  predict: "Predict",
  predicting: "Predicting…",
  hintNoPhoto: "Add a photo to turn on Predict.",
  hintPrivacy: "Photos aren’t stored.",

  // Run status (FR-014, DS 9.15)
  looking: "Looking for objects…",
  slowSuffix: (elapsedMs: number, estimateMs: number | null) =>
    ` · ${Math.floor(elapsedMs / 1000)} s` + (estimateMs == null ? "" : ` · usually about ${Math.round(estimateMs / 1000)} s`),

  // Results column (US1.1, US2)
  resultsEmptyTitle: "Nothing found yet",
  resultsEmptyText: "Add a photo, then press Predict. Every object the model finds will be outlined and listed here.",
  resultsRunningTitle: "Looking for objects…",
  resultsRunningText: "This takes a few seconds.",
  headline: (n: number) => `${count(n, "object", "objects")} found`,
  headlineUnit: (n: number) => `${n === 1 ? "object" : "objects"} found`,
  nothingSure: "Nothing it was sure about.",
  // C-Art. IV.5: boxes are their own predictions, so the page says their count is separate.
  boxesCaption: (n: number) => `${count(n, "box", "boxes")}, found separately`,
  showUnsure: (n: number) => `Show ${count(n, "unsure find", "unsure finds")}`,
  hideUnsure: "Hide unsure finds",
  boxOnlyNote: (model: string) => `${model} draws boxes only, so there are no outlines.`,
  maskOnlyNote: (model: string) => `${model} traces outlines only, so there are no boxes.`,
  findsLabel: "Objects found",

  // Rows (DS 9.17)
  boxOnly: "box only",
  unsure: "unsure",
  areaNote: (pct: number) => `${pct.toFixed(1)}% of photo`,
  percent: (score: number) => `${Math.round(score * 100)}%`,
} as const;

/** The problem message for a failed run: the API's own text when it sent one (FR-015), otherwise the page's. */
export function runProblem(kind: ApiErrorKind, apiMessage: string | null): string {
  if (apiMessage) return apiMessage;
  if (kind === "busy") return copy.busy;
  if (kind === "invalid") return copy.notPhoto;
  if (kind === "too_large") return copy.tooLarge;
  return copy.unreachable;
}
