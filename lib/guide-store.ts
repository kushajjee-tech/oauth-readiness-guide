/**
 * Saving and loading generated guides. A guide is one jsonb document in the `guides` table. Each row also
 * carries a `library` record (slug, status, the original request), so one app has one
 * permanent URL, /guides/<slug>, from the moment generation starts. Every run is its own
 * row: a regenerated guide is a new version and older versions stay at /generated/<id>.
 */
import "server-only";
import { guideSchema, type AppCategory, type Guide } from "@/lib/guide-schema";
import { effectiveStatus, isLibrarySlug, qualityGate, type LibraryMeta } from "@/lib/library";

type DbError = { message: string } | null;
type Result<T> = PromiseLike<{ data: T; error: DbError }>;

/** A row as listed for a slug: no guide body, only its library record. */
type VersionRow = { id: string; created_at: string; library: LibraryMeta | null };

/** A row as listed for the home page: the library record plus the few fields a card shows. */
export type ListingRow = VersionRow & {
  app: { name: string; description: string; website: string | null; category?: AppCategory; officialDomains: string[] } | null;
  difficulty: Guide["readiness"]["difficulty"] | null;
  approval: Guide["approval"]["required"] | null;
  setup: Guide["timeEstimate"]["activeSetup"] | null;
  generatedAt: string | null;
};

export const LISTING_COLUMNS =
  "id, created_at, library:guide->library, app:guide->app, difficulty:guide->readiness->>difficulty, approval:guide->approval->>required, setup:guide->timeEstimate->activeSetup, generatedAt:guide->meta->>generatedAt";

type Ordered<T> = {
  order(column: "created_at", options: { ascending: false }): { limit(count: number): Result<T[] | null> };
};

/** The slice of the Supabase client used here, so tests can pass a small fake. */
export type GuideDb = {
  from(table: "guides"): {
    insert(row: { app_input: string; guide: unknown }): {
      select(columns: "id"): { single(): Result<{ id: string } | null> };
    };
    update(values: { guide: unknown }): { eq(column: "id", value: string): PromiseLike<{ error: DbError }> };
    select(columns: "guide"): {
      eq(column: "id", value: string): { maybeSingle(): Result<{ guide: unknown } | null> };
    };
    select(columns: "id, created_at, library:guide->library"): {
      eq(column: "guide->library->>slug", value: string): Ordered<VersionRow>;
    };
    select(columns: typeof LISTING_COLUMNS): {
      not(column: "guide->library", operator: "is", value: null): Ordered<ListingRow>;
    };
  };
};

export const GUIDE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Versions kept in view when deciding what a slug shows. */
const VERSIONS_CHECKED = 10;

/** Parse a stored document as a generated guide, ignoring its library record. */
function parseStored(stored: unknown): Guide | null {
  if (typeof stored !== "object" || stored === null) return null;
  const doc = { ...(stored as Record<string, unknown>) };
  delete doc.library;
  const parsed = guideSchema.safeParse(doc);
  return parsed.success && parsed.data.kind === "generated" ? parsed.data : null;
}

/** Create the row for a run that is starting, so its URL works straight away. Returns the row id. */
export async function startLibraryGuide(db: GuideDb, appInput: string, meta: LibraryMeta): Promise<string> {
  const { data, error } = await db
    .from("guides")
    .insert({ app_input: appInput, guide: { library: { ...meta, status: "generating" } } })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Saving the guide failed: ${error?.message ?? "no row returned"}`);
  return data.id;
}

/** Store the finished guide on its row, with the quality-gate result that decides whether it is listed. */
export async function finishLibraryGuide(db: GuideDb, id: string, meta: LibraryMeta, guide: Guide): Promise<void> {
  const library: LibraryMeta = { ...meta, status: "ready", listed: qualityGate(guide).listed, mock: guide.meta.mock };
  const { error } = await db.from("guides").update({ guide: { ...guide, library } }).eq("id", id);
  if (error) throw new Error(`Saving the guide failed: ${error.message}`);
}

/** Mark a run as failed, with the error code the page shows. */
export async function failLibraryGuide(db: GuideDb, id: string, meta: LibraryMeta, code: string): Promise<void> {
  const { error } = await db
    .from("guides")
    .update({ guide: { library: { ...meta, status: "failed", error: code } } })
    .eq("id", id);
  if (error) throw new Error(`Saving the failure failed: ${error.message}`);
}

async function versions(db: GuideDb, slug: string): Promise<VersionRow[]> {
  const { data, error } = await db
    .from("guides")
    .select("id, created_at, library:guide->library")
    .eq("guide->library->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(VERSIONS_CHECKED);
  if (error) throw new Error(`Loading the guide failed: ${error.message}`);
  return (data ?? []).filter((row): row is VersionRow & { library: LibraryMeta } => row.library !== null);
}

/** What a slug currently has: a run in progress wins, then the newest finished guide. */
export async function libraryState(db: GuideDb, slug: string, now = Date.now()): Promise<"generating" | "ready" | "none"> {
  const rows = await versions(db, slug);
  if (rows.some((r) => r.library && effectiveStatus(r.library, now) === "generating")) return "generating";
  if (rows.some((r) => r.library?.status === "ready")) return "ready";
  return "none";
}

export type LibraryEntry =
  | { status: "ready"; id: string; guide: Guide; meta: LibraryMeta; regenerating: boolean }
  | { status: "generating"; meta: LibraryMeta }
  | { status: "failed"; meta: LibraryMeta };

/**
 * What /guides/<slug> shows. A run in progress shows its progress, unless an earlier
 * version exists (then that version shows, marked as regenerating). A failed latest run
 * falls back to the newest ready version. Null when the slug has never been generated.
 */
export async function loadLibraryGuide(db: GuideDb, slug: string, now = Date.now()): Promise<LibraryEntry | null> {
  if (!isLibrarySlug(slug)) return null;
  const rows = await versions(db, slug);
  if (rows.length === 0) return null;
  const latest = rows[0].library!;
  const running = effectiveStatus(latest, now) === "generating";

  // Newest ready version first; a real one always wins over sample (mock) data.
  const ready = rows.filter((r) => r.library?.status === "ready");
  for (const row of [...ready.filter((r) => !r.library?.mock), ...ready.filter((r) => r.library?.mock)]) {
    const guide = await loadGeneratedGuide(db, row.id);
    if (guide) return { status: "ready", id: row.id, guide, meta: row.library!, regenerating: running };
  }
  if (running) return { status: "generating", meta: latest };
  return { status: "failed", meta: { ...latest, status: "failed", error: latest.error ?? "timeout" } };
}

/**
 * Load one generated guide by row id (a fixed version). Returns null for an unknown id, a
 * malformed id, a run that has not finished, or stored JSON that no longer passes the
 * schema (it is never rendered unvalidated). Throws only when the database cannot be reached.
 */
export async function loadGeneratedGuide(db: GuideDb, id: string): Promise<Guide | null> {
  if (!GUIDE_ID_PATTERN.test(id)) return null;
  const { data, error } = await db.from("guides").select("guide").eq("id", id).maybeSingle();
  if (error) throw new Error(`Loading the guide failed: ${error.message}`);
  if (!data) return null;
  const guide = parseStored(data.guide);
  if (!guide) {
    const library = (data.guide as { library?: LibraryMeta } | null)?.library;
    if (library?.status !== "ready" && library) return null; // still generating, or failed
    console.error(`[guides] Stored guide ${id} is not a valid generated guide.`);
  }
  return guide;
}

/** Library rows read for the home page. Enough for hundreds of guides; the page shows one per app. */
const LISTING_LIMIT = 500;

export type LibraryCard = {
  slug: string;
  status: "ready" | "generating";
  name: string;
  description: string;
  website: string | null;
  officialDomains: string[];
  /** Null for a guide saved before categories existed, and on a "generating" card. */
  category: AppCategory | null;
  /** Null on a "generating" card: nothing is known yet. */
  difficulty: Guide["readiness"]["difficulty"] | null;
  approval: Guide["approval"]["required"] | null;
  setup: Guide["timeEstimate"]["activeSetup"] | null;
  generatedAt: string | null;
};

/**
 * One card per app for the home page: the newest real ready version of each slug that passed
 * the quality gate, or a "generating" card for an app whose first run is in progress.
 * Unlisted and sample guides are left out (they stay reachable by link).
 */
export async function listLibrary(db: GuideDb, now = Date.now()): Promise<LibraryCard[]> {
  const { data, error } = await db
    .from("guides")
    .select(LISTING_COLUMNS)
    .not("guide->library", "is", null)
    .order("created_at", { ascending: false })
    .limit(LISTING_LIMIT);
  if (error) throw new Error(`Loading the library failed: ${error.message}`);
  const bySlug = new Map<string, ListingRow[]>();
  for (const row of data ?? []) {
    if (!row.library?.slug) continue;
    bySlug.set(row.library.slug, [...(bySlug.get(row.library.slug) ?? []), row]);
  }
  const cards: LibraryCard[] = [];
  for (const [slug, rows] of bySlug) {
    const ready = rows.find((r) => r.library?.status === "ready" && !r.library.mock && r.app);
    if (ready) {
      if (!ready.library?.listed || !ready.difficulty || !ready.approval) continue;
      cards.push({
        slug,
        status: "ready",
        name: ready.app!.name,
        description: ready.app!.description,
        website: ready.app!.website,
        officialDomains: ready.app!.officialDomains,
        category: ready.app!.category ?? null,
        difficulty: ready.difficulty,
        approval: ready.approval,
        setup: ready.setup,
        generatedAt: ready.generatedAt,
      });
      continue;
    }
    const running = rows.find((r) => r.library && effectiveStatus(r.library, now) === "generating");
    if (running?.library && !rows.some((r) => r.library?.status === "ready")) {
      cards.push({
        slug,
        status: "generating",
        name: running.library.name,
        description: "",
        website: running.library.website,
        officialDomains: [],
        category: null,
        difficulty: null,
        approval: null,
        setup: null,
        generatedAt: null,
      });
    }
  }
  return cards;
}
