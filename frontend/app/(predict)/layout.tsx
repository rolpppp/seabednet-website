import type { ReactNode } from "react";

/**
 * The predict page has no top nav and no footer bar (DS 10.1). `.force-light` keeps its work area light in both
 * system themes (FR-022); the sidebar sets `.side` itself. html and body come from the root layout.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return <div className="force-light min-h-dvh">{children}</div>;
}
