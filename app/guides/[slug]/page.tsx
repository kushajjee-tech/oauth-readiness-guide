import type { Metadata } from "next";
import { displayAppName } from "@/lib/utils";
import { notFound } from "next/navigation";
import { cache } from "react";
import { GuideView } from "@/components/GuideView";
import { FailedView, GeneratingView } from "@/components/LibraryStatus";
import { getCuratedGuide } from "@/lib/curated";
import { loadLibraryGuide } from "@/lib/guide-store";
import { isLibrarySlug } from "@/lib/library";
import { getDb } from "@/lib/services/supabase";

// Curated guides come from the repository; every other slug is a generated guide in the
// library, which can change at any moment (a run finishing, a new version), so this is
// read on every request.
export const dynamic = "force-dynamic";

// One database read per request, shared by the page and its metadata.
const loadLibrary = cache(async (slug: string) => (isLibrarySlug(slug) ? loadLibraryGuide(getDb(), slug) : null));

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const entry = getCuratedGuide(slug);
  if (entry) {
    return { title: `${displayAppName(entry.guide.app.name)} OAuth readiness`, description: entry.guide.app.description };
  }
  const library = await loadLibrary(slug);
  if (!library) return {};
  if (library.status !== "ready") return { title: `${displayAppName(library.meta.name)} OAuth readiness`, robots: { index: false } };
  return {
    title: `${displayAppName(library.guide.app.name)} OAuth readiness (generated)`,
    description: library.guide.app.description,
    // Unlisted guides are reachable by link only; keep them out of search engines too.
    ...(library.meta.listed ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function GuidePage({ params, searchParams }: PageProps<"/guides/[slug]">) {
  const { slug } = await params;
  const entry = getCuratedGuide(slug);
  if (entry) return <GuideView guide={entry.guide} />;

  const library = await loadLibrary(slug);
  if (!library) notFound();
  if (library.status === "generating") return <GeneratingView meta={library.meta} />;
  if (library.status === "failed") return <FailedView meta={library.meta} />;

  // ?new=1 is added when a run is started from this site, so the banner shows once it finishes.
  const { new: fresh } = await searchParams;
  return (
    <GuideView
      guide={library.guide}
      isNew={(Array.isArray(fresh) ? fresh[0] : fresh) === "1" && !library.regenerating}
      regenerate={{ meta: library.meta, running: library.regenerating }}
      trust={library.meta.listed ? "generated" : "unlisted"}
    />
  );
}
