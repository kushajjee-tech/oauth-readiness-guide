/**
 * The guide library (docs/ux-spec.md "Guide library"): every generated guide is kept under
 * one permanent URL per app, /guides/<slug>. Pure helpers only; the database side is in
 * lib/guide-store.ts. No server-only imports, so the browser can use the types.
 */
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
