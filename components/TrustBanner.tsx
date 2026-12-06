import type { Guide } from "@/lib/guide-schema";
import { countClaims } from "@/lib/guide-schema";
import { AlertIcon } from "./icons";

/** True for a generated guide with no Verified claim or no official source. Never for curated guides. */
export function needsTrustBanner(guide: Guide): boolean {
  if (guide.kind === "curated") return false;
  return countClaims(guide).verified === 0 || !guide.sources.some((s) => s.isOfficial);
}

/** Shown above the summary when a generated guide has no official evidence. Links to the form; never generates by itself. */
export function TrustBanner({ guide }: { guide: Guide }) {
  const counts = countClaims(guide);
  const total = counts.verified + counts.inferred + counts.unknown;
  return (
    <div role="note" className="flex items-start gap-3 rounded-lg border border-warn-line bg-warn-soft px-4 py-3 text-sm leading-relaxed">
      <AlertIcon className="mt-0.5 shrink-0" />
      <div>
        <p className="font-medium">
          No official documentation found. All {total} claims are inferred from third-party pages. Check them against the
          provider&apos;s docs before you build.
        </p>
        <p className="mt-1">
          <a
            href={`/generate?q=${encodeURIComponent(guide.app.name)}&focus=website`}
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            Add the official website and regenerate
          </a>
        </p>
      </div>
    </div>
  );
}
