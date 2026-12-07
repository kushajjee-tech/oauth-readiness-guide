import Link from "next/link";
import { HeaderNav } from "./HeaderNav";

/** Site-wide header. "Generate a guide" opens the home box (search and generation) so no page is a dead end. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 print:hidden border-b border-line bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap font-semibold tracking-tight">
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-md bg-accent text-sm font-bold text-background"
          >
            O
          </span>
          <span>
            OAuth Readiness<span className="hidden text-muted sm:inline"> Guide</span>
          </span>
        </Link>
        <HeaderNav />
      </div>
    </header>
  );
}
