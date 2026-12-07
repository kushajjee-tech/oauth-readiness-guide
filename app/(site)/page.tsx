import type { DirectoryApp } from "@/components/AppCard";
import { DirectorySearch } from "@/components/DirectorySearch";
import { HomeTourButton } from "@/components/HomeTour";
import { listCuratedGuides } from "@/lib/curated";
import { parseFilters } from "@/lib/directory";
import { listLibrary, type LibraryCard } from "@/lib/guide-store";
import { shortTimeRange } from "@/lib/guide-view";
import { getDb } from "@/lib/services/supabase";
import { formatDate } from "@/lib/utils";

// The library changes whenever a guide is generated, so it is read on every request.
export const dynamic = "force-dynamic";

const setupTime = (setup: { range: string; claim: { confidence: string } } | null) =>
  setup && setup.claim.confidence !== "unknown" ? shortTimeRange(setup.range) : null;

/** Generated guides, or none if the database is not configured or cannot be reached (curated still show). */
async function generatedApps(): Promise<LibraryCard[]> {
  try {
    return await listLibrary(getDb());
  } catch (error) {
    console.error("[home] Library unavailable; showing curated guides only.", error instanceof Error ? error.message : "");
    return [];
  }
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const { generate } = params;

  const curated: DirectoryApp[] = listCuratedGuides().map(({ slug, aliases, matchDomains, guide }) => ({
    slug,
    name: guide.app.name,
    description: guide.app.description,
    aliases,
    matchDomains,
    difficulty: guide.readiness.difficulty,
    approval: guide.approval.required,
    setupTime: setupTime(guide.timeEstimate.activeSetup),
    dateLine: guide.meta.lastReviewedAt ? `Reviewed ${formatDate(guide.meta.lastReviewedAt)}` : "",
    trust: "curated",
    category: guide.app.category ?? "Other",
    sortDate: guide.meta.lastReviewedAt ?? null,
  }));
  // One guide per app: a generated copy of a curated app ("slack-generated") stays reachable by link only.
  const curatedSlugs = new Set(curated.flatMap((a) => [a.slug, `${a.slug}-generated`]));
  const generated: DirectoryApp[] = (await generatedApps())
    .filter((card) => !curatedSlugs.has(card.slug))
    .map((card): DirectoryApp => ({
      slug: card.slug,
      name: card.name,
      description: card.description,
      aliases: [],
      matchDomains: card.officialDomains,
      difficulty: card.difficulty,
      approval: card.approval,
      setupTime: setupTime(card.setup),
      dateLine: card.generatedAt ? `Generated ${formatDate(card.generatedAt)}` : "",
      trust: "generated",
      // A guide saved before categories existed, or still generating, sits under "Other".
      category: card.category ?? "Other",
      sortDate: card.generatedAt,
      generating: card.status === "generating",
    }));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 sm:gap-10">
      <section className="max-w-2xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">Which app do you want to connect?</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted">
          See how hard its OAuth setup is, how long you might wait on the provider, and what to do first.
        </p>
        <p className="mt-2 text-sm text-muted">
          New here? <HomeTourButton />
        </p>
      </section>

      <DirectorySearch
        apps={[...curated, ...generated]}
        initialFilters={parseFilters((key) => first(params[key]))}
        autoFocus={first(generate) === "1"}
      />
    </div>
  );
}
