/**
 * The guide library (docs/ux-spec.md "Guide library"): every generated guide is kept under
 * one permanent URL per app, /guides/<slug>. Pure helpers only; the database side is in
 * lib/guide-store.ts. No server-only imports, so the browser can use the types.
 */
import type { Claim, Guide } from "@/lib/guide-schema";
import type { ParsedAppInput } from "@/lib/utils";

export type LibraryStatus = "generating" | "ready" | "failed";

/**
 * Stored with each generated row, inside the `guide` jsonb column under the key `library`
 * (the table has no slug column, and adding one would need a manual migration).
 * `name` and `website` are the request as the user sent it, so Regenerate repeats it exactly.
 */
export type LibraryMeta = {
  slug: string;
  status: LibraryStatus;
  name: string;
  website: string | null;
  startedAt: string;
  /** Set on failed rows: the API error code the user is shown. */
  error?: string;
  /** Set on ready rows: whether the guide passed the quality gate and appears in the library list. */
  listed?: boolean;
  /** Set on ready rows made from sample data (mock mode). A real version always wins over one. */
  mock?: boolean;
};

/** A run that has not finished after this long is treated as failed (the server stopped). */
export const GENERATION_STALE_MS = 3 * 60_000;

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

export function isLibrarySlug(value: string): boolean {
  return SLUG.test(value);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/**
 * One guide per app. The key is the official domain when the user gave one (pendo.io ->
 * "pendo"), otherwise the app name ("Google Drive" -> "google-drive"). "Notion" and
 * "notion.so" therefore share one guide.
 */
export function librarySlug(input: Pick<ParsedAppInput, "domain" | "name">): string {
  const fromDomain = input.domain ? slugify(input.domain.split(".")[0]) : "";
  return fromDomain || slugify(input.name) || "app";
}

/** True for a "generating" row that has run longer than a generation can take. */
export function isStale(meta: Pick<LibraryMeta, "status" | "startedAt">, now: number = Date.now()): boolean {
  return meta.status === "generating" && now - Date.parse(meta.startedAt) > GENERATION_STALE_MS;
}

/** The status to show: a stale "generating" row counts as failed. */
export function effectiveStatus(meta: Pick<LibraryMeta, "status" | "startedAt">, now: number = Date.now()): LibraryStatus {
  return isStale(meta, now) ? "failed" : meta.status;
}

/* -------------------------------------------------------------------------- */
/* Quality gate (docs/ux-spec.md "Listed only if it passes a quality gate")    */
/* -------------------------------------------------------------------------- */

const verified = (claims: Claim[]) => claims.some((c) => c.confidence === "verified");

/**
 * A generated guide is listed in the library only with an official source and a Verified
 * (documented) claim on how hard it is, whether the provider must approve, and what is
 * required or could block. Time is the exception: providers rarely state setup time, so the
 * generator labels estimates Inferred by design; "how long" passes with any estimate that is
 * not Unknown. A guide that fails stays reachable by its link, badged "Unlisted". Sample
 * (mock) guides are never listed. Type imports only, so a one-off script can run this file.
 */
export function qualityGate(guide: Guide): { listed: boolean; missing: string[] } {
  const missing: string[] = [];
  if (guide.meta.mock) missing.push("sample data");
  if (!guide.sources.some((s) => s.isOfficial)) missing.push("an official source");
  if (!verified([guide.readiness.rationale])) missing.push("how hard");
  const { activeSetup, externalWaiting } = guide.timeEstimate;
  if ([activeSetup.claim, externalWaiting.claim].every((c) => c.confidence === "unknown")) missing.push("how long");
  if (!verified([guide.approval.summary, ...guide.approval.triggers])) missing.push("approval");
  if (!verified([...guide.prerequisites, ...guide.blockers])) missing.push("requirements");
  return { listed: missing.length === 0, missing };
}

/** The trust badge for a guide (docs/ux-spec.md "Trust levels"). */
export type Trust = "curated" | "generated" | "unlisted";

export const TRUST_LABEL: Record<Trust, string> = {
  curated: "Curated",
  generated: "Generated",
  unlisted: "Unlisted · low confidence",
};
