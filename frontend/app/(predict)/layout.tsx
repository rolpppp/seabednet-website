import type { ReactNode } from "react";
import { Intro } from "@/components/predict/intro";
import { IntroGate } from "@/components/predict/intro-gate";

/**
 * The predict page has no top nav and no footer bar (DS 10.1). `.force-light` keeps its work area light in both
 * system themes (FR-022); the sidebar sets `.side` itself. html and body come from the root layout.
 * The intro (011, DS 12.1) comes first: the gate script must run before the page is parsed, and the overlay must be
 * in the server HTML so it covers the page from first paint.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="force-light min-h-dvh">
      <IntroGate />
      <Intro />
      {children}
    </div>
  );
}
