import type { Metadata } from "next";
import { displayAppName } from "@/lib/utils";
import { notFound } from "next/navigation";
import { cache } from "react";
import { GuideView } from "@/components/GuideView";
import { GUIDE_ID_PATTERN, loadGeneratedGuide } from "@/lib/guide-store";
import { getDb } from "@/lib/services/supabase";

// Read on every request: a generated guide exists only in the database.
export const dynamic = "force-dynamic";

// One database read per request, shared by the page and its metadata.
const load = cache(async (id: string) => {
  if (!GUIDE_ID_PATTERN.test(id)) return null; // junk URLs never reach the database
  return loadGeneratedGuide(getDb(), id);
});

export async function generateMetadata({ params }: PageProps<"/generated/[id]">): Promise<Metadata> {
  const { id } = await params;
  const guide = await load(id);
  if (!guide) return {};
  return {
    title: `${displayAppName(guide.app.name)} OAuth readiness (generated)`,
    description: guide.app.description,
    // Shared by link only; not something for search engines to index.
    robots: { index: false, follow: false },
  };
}

export default async function GeneratedGuidePage({ params, searchParams }: PageProps<"/generated/[id]">) {
  const { id } = await params;
  const { new: fresh } = await searchParams;
  const guide = await load(id);
  if (!guide) notFound();
  // ?new=1 is added by the generate form, so the banner shows only right after generation.
  return <GuideView guide={guide} isNew={(Array.isArray(fresh) ? fresh[0] : fresh) === "1"} />;
}
