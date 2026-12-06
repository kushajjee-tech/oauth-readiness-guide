import Link from "next/link";
import { APPROVAL_LABEL, Badge, approvalTone, difficultyTone } from "./Badge";
import { Monogram } from "./Monogram";
import { displayAppName } from "@/lib/utils";
import type { Guide } from "@/lib/guide-schema";
import { TRUST_LABEL } from "@/lib/library";

/** What the library shows (and searches) for one app. Plain data, safe to pass to a client component. */
export type DirectoryApp = {
  slug: string;
  name: string;
  description: string;
  aliases: string[];
  matchDomains: string[];
  /** Null while the guide's first version is being written. */
  difficulty: Guide["readiness"]["difficulty"] | null;
  approval: Guide["approval"]["required"] | null;
  /** Short setup-time estimate for the card, or null when the guide has none. */
  setupTime: string | null;
  /** "Reviewed 5 December 2026" or "Generated 6 December 2026". */
  dateLine: string;
  trust: "curated" | "generated";
  generating?: boolean;
};

/** One app in the library. The whole card is the link, via the heading's stretched click area. */
export function AppCard({ app }: { app: DirectoryApp }) {
  return (
    <li className="group relative flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-sm transition-colors hover:border-accent-line hover:bg-accent-soft/40">
      <div className="flex items-center gap-3">
        <Monogram name={displayAppName(app.name)} />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight">
            <Link href={`/guides/${app.slug}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent">
              {displayAppName(app.name)}
            </Link>
          </h2>
          <p className="mt-1">
            <Badge tone={app.trust === "curated" ? "accent" : "neutral"}>{TRUST_LABEL[app.trust]}</Badge>
          </p>
        </div>
      </div>
      {app.description && <p className="line-clamp-2 text-sm leading-relaxed text-muted">{app.description}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {app.generating ? (
          <span className="inline-flex items-center gap-2 text-sm text-muted">
            <span aria-hidden="true" className="skeleton size-2 rounded-full bg-accent" />
            Generating…
          </span>
        ) : (
          <>
            {app.difficulty && <Badge tone={difficultyTone(app.difficulty)}>{app.difficulty} effort</Badge>}
            {app.setupTime ? (
              <span className="text-sm font-medium">{app.setupTime} hands-on</span>
            ) : (
              app.approval && <Badge tone={approvalTone(app.approval)}>{APPROVAL_LABEL[app.approval]}</Badge>
            )}
            <span className="text-xs text-subtle">{app.dateLine}</span>
          </>
        )}
      </div>
    </li>
  );
}
