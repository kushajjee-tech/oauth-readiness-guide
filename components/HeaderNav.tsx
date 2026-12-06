"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GenerateDialog } from "./GenerateDialog";

/** Tells the home page's search box to clear itself when "Guides" is clicked on that page. */
export const SEARCH_EVENT = "directory-search:reset";

export function HeaderNav() {
  const onHome = usePathname() === "/";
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
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
        className="hidden rounded-md px-3 py-1.5 text-muted sm:block hover:bg-surface-muted hover:text-foreground"
      >
        Guides
      </Link>
      <GenerateDialog />
    </nav>
  );
}
