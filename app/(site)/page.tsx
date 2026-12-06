import type { DirectoryApp } from "@/components/AppCard";
import { DirectorySearch } from "@/components/DirectorySearch";
import { listCuratedGuides } from "@/lib/curated";
import { shortTimeRange } from "@/lib/guide-view";
import { formatDate } from "@/lib/utils";

export default function Home() {
  const apps: DirectoryApp[] = listCuratedGuides().map(({ slug, aliases, matchDomains, guide }) => ({
    slug,
    name: guide.app.name,
    description: guide.app.description,
    aliases,
    matchDomains,
    difficulty: guide.readiness.difficulty,
    approval: guide.approval.required,
    setupTime:
      guide.timeEstimate.activeSetup.claim.confidence === "unknown"
        ? null
        : shortTimeRange(guide.timeEstimate.activeSetup.range),
    reviewed: guide.meta.lastReviewedAt ? formatDate(guide.meta.lastReviewedAt) : "",
  }));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 sm:gap-10">
      <section className="max-w-2xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">Which app do you want to connect?</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted">
          See how hard its OAuth setup is, how long you might wait on the provider, and what to do first.
        </p>
      </section>

      <DirectorySearch apps={apps} />
    </div>
  );
}
