"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GUIDE_TOUR_EVENT, HOME_TOUR_EVENT } from "@/lib/tour";
import { GenerateDialog } from "./GenerateDialog";
import { ThemeToggle } from "./ThemeToggle";

/** Tells the home page's search box to clear itself when "Guides" is clicked on that page. */
export const SEARCH_EVENT = "directory-search:reset";

export function HeaderNav() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  // The tour for whichever page this is; other pages have none.
  const tourEvent = onHome ? HOME_TOUR_EVENT : pathname.startsWith("/guides/") ? GUIDE_TOUR_EVENT : null;
  return (
    <nav aria-label="Main" className="ml-auto flex items-center gap-1 text-sm">
      <Link
        href="/"
        onClick={(event) => {
          // Already on the home page: the link would go nowhere, so clear the search and show the full list.
          if (onHome && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
            event.preventDefault();
            window.history.replaceState(null, "", "/");
            window.dispatchEvent(new Event(SEARCH_EVENT));
            // Once the full list has rendered, bring it to the top of the screen.
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            setTimeout(() => {
              document.getElementById("guides")?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
            }, 50);
          }
        }}
        aria-current={onHome ? "page" : undefined}
        className={`hidden rounded-md px-3 py-1.5 sm:block hover:bg-surface-muted hover:text-foreground ${
          onHome ? "bg-surface-muted text-foreground" : "text-muted"
        }`}
      >
        Guides
      </Link>
      {tourEvent && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(tourEvent))}
          className="hidden rounded-md px-3 py-1.5 text-muted hover:bg-surface-muted hover:text-foreground sm:block"
        >
          Tour
        </button>
      )}
      <GenerateDialog />
      <ThemeToggle />
    </nav>
  );
}
