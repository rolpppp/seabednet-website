"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

/** How long the label says "Copied" (spec US3-1, about 1.8 s) and how long the manual hint stays. Milliseconds. */
const COPIED_MS = 1800;
const MANUAL_MS = 8000;

type Mode = "idle" | "copied" | "manual";

const LABEL: Record<Mode, string> = {
  idle: "Copy BibTeX",
  copied: "Copied",
  manual: "Press Ctrl/⌘+C to copy",
};

const STATUS: Record<Mode, string> = {
  idle: "",
  copied: "BibTeX copied to the clipboard.",
  manual: "BibTeX selected. Press Control or Command plus C to copy.",
};

const noSubscribe = () => () => {};

/**
 * The BibTeX block. The text is server-rendered so it works without JavaScript; the copy button appears after
 * hydration. It copies the `bibtex` prop, not the DOM text. Without the Clipboard API (plain http, permission denied)
 * the text is selected and the label asks for Ctrl/Cmd+C. Focus never leaves the button.
 */
export function CitationBlock({ bibtex }: { bibtex: string }) {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [mode, setMode] = useState<Mode>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const codeRef = useRef<HTMLElement>(null);

  function arm(next: Mode, ms: number) {
    clearTimeout(timer.current);
    setMode(next);
    timer.current = setTimeout(() => setMode("idle"), ms);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  // A selection that was cleared makes the manual hint stale.
  useEffect(() => {
    if (mode !== "manual") return;
    const onChange = () => {
      if (window.getSelection()?.toString() === "") {
        clearTimeout(timer.current);
        setMode("idle");
      }
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [mode]);

  async function copy() {
    clearTimeout(timer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(bibtex);
      arm("copied", COPIED_MS);
    } catch {
      const selection = window.getSelection();
      if (codeRef.current && selection) selection.selectAllChildren(codeRef.current);
      arm("manual", MANUAL_MS);
    }
  }

  return (
    <section aria-labelledby="citation" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="citation" className="text-h4 text-foreground">
          Citation
        </h2>
        <Button type="button" variant="text" size="sm" hidden={!mounted} onClick={copy}>
          {LABEL[mode]}
        </Button>
      </div>
      <pre className="rounded-control bg-secondary p-4 text-code-block whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
        <code ref={codeRef}>{bibtex}</code>
      </pre>
      <span role="status" className="sr-only">
        {STATUS[mode]}
      </span>
    </section>
  );
}
