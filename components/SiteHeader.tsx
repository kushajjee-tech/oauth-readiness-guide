import Link from "next/link";

/** Site-wide header. "Generate a guide" opens the home box (search and generation) so no page is a dead end. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background/85 backdrop-blur">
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
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/" className="hidden rounded-md px-3 py-1.5 text-muted sm:block hover:bg-surface-muted hover:text-foreground">
            Guides
          </Link>
          <Link
            href="/?generate=1"
            className="whitespace-nowrap rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-medium hover:bg-surface-muted"
          >
            Generate a guide
          </Link>
        </nav>
      </div>
    </header>
  );
}
