"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header buttons tell the home page's search box what to do when they are clicked on that page. */
export const SEARCH_EVENT = "directory-search:command";
export type SearchCommand = "focus" | "reset";

function send(command: SearchCommand) {
  window.dispatchEvent(new CustomEvent<SearchCommand>(SEARCH_EVENT, { detail: command }));
}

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
            send("reset");
          }
        }}
        className="hidden rounded-md px-3 py-1.5 text-muted sm:block hover:bg-surface-muted hover:text-foreground"
      >
        Guides
      </Link>
      <Link
        href="/?generate=1"
        onClick={(event) => {
          if (onHome && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
            event.preventDefault();
            send("focus");
          }
        }}
        className="whitespace-nowrap rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-medium hover:bg-surface-muted"
      >
        Generate a guide
      </Link>
    </nav>
  );
}
