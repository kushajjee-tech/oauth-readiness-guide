import Link from "next/link";
import { APPROVAL_LABEL, Badge, approvalTone, difficultyTone } from "./Badge";
import { Monogram } from "./Monogram";
import type { Guide } from "@/lib/guide-schema";

/** What the directory shows (and searches) for one curated app. Plain data, safe to pass to a client component. */
export type DirectoryApp = {
  slug: string;
  name: string;
  description: string;
  aliases: string[];
  matchDomains: string[];
  difficulty: Guide["readiness"]["difficulty"];
  approval: Guide["approval"]["required"];
  /** Short setup-time estimate for the card, or null when the guide has none documented. */
  setupTime: string | null;
  reviewed: string;
};

/** One app in the directory. The whole card is the link, via the heading's stretched click area. */
export function AppCard({ app }: { app: DirectoryApp }) {
  return (
    <li className="group relative flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-sm transition-colors hover:border-accent-line hover:bg-accent-soft/40">
      <div className="flex items-center gap-3">
        <Monogram name={app.name} />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight">
            <Link href={`/guides/${app.slug}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent">
              {app.name}
            </Link>
          </h2>
        </div>
      </div>
      <p className="line-clamp-2 text-sm leading-relaxed text-muted">{app.description}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Badge tone={difficultyTone(app.difficulty)}>{app.difficulty} effort</Badge>
        {app.setupTime ? (
          <span className="text-sm font-medium">{app.setupTime} hands-on</span>
        ) : (
          <Badge tone={approvalTone(app.approval)}>{APPROVAL_LABEL[app.approval]}</Badge>
        )}
        <span className="text-xs text-subtle">Reviewed {app.reviewed}</span>
      </div>
    </li>
  );
}
