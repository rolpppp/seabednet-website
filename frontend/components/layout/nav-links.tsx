"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { isActive } from "@/lib/nav";
import type { NavItem } from "@/lib/site";

// DS 9.13: links in --text-2; the current page in --text with a 2 px --accent underline.
const linkClass =
  "inline-flex items-center border-b-2 border-transparent py-2 text-small text-text-2 transition-control";
const currentClass = "border-primary text-foreground";

/** A list of nav links. The current page gets aria-current and a 2 px underline. */
export function NavLinks({ items, className }: { items: NavItem[]; className?: string }) {
  const pathname = usePathname();
  return (
    <ul className={cn("flex gap-6", className)}>
      {items.map((item) => {
        const current = isActive(pathname, item.href);
        return (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(linkClass, current && currentClass)}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Native <details> menu: works without JavaScript; this adds close-on-navigation and Esc. */
export function NavMenu({ children, className }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  return (
    <details
      ref={ref}
      className={className}
      onKeyDown={(event) => {
        const details = ref.current;
        if (event.key === "Escape" && details?.open) {
          details.open = false;
          details.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="inline-flex cursor-pointer items-center py-2 text-small font-medium text-primary marker:content-none">
        Menu
      </summary>
      {children}
    </details>
  );
}
