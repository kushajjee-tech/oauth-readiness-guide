"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { closeMatch, generateHref, normalizeName, searchApps } from "@/lib/utils";
import { AppCard, type DirectoryApp } from "./AppCard";
import { ArrowRightIcon, SearchIcon } from "./icons";

/**
 * The directory: a search box over the curated apps. Searching runs in the browser over the
 * list the server passed in, with no network request. A search that finds nothing offers to
 * generate a guide for that term.
 */
export function DirectorySearch({ apps }: { apps: DirectoryApp[] }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const inputId = useId();
  const results = searchApps(apps, query);
  const term = query.trim();
  const suggestion = results.length === 0 ? closeMatch(apps, term) : null;
  // "Not listed?" is noise when the query names a curated guide exactly.
  const exact =
    normalizeName(term) !== "" &&
    apps.some((app) => [app.name, app.slug, ...app.aliases].some((n) => normalizeName(n) === normalizeName(term)));

  return (
    <div className="flex flex-col gap-6">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (results.length === 1) router.push(`/guides/${results[0].slug}`);
          else if (term && results.length === 0 && suggestion) router.push(`/guides/${suggestion.slug}`);
          else if (term && results.length === 0) router.push(generateHref(term));
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={inputId} className="text-sm font-medium">
          Find an app
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" width="16" height="16" />
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or website, e.g. Slack or drive.google.com"
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full rounded-xl border border-line-strong bg-surface pl-10 pr-4 text-base shadow-sm placeholder:text-subtle focus-visible:border-accent"
          />
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted">
          {term
            ? results.length > 0
              ? `${results.length} of ${apps.length} apps match “${term}”`
              : `No curated guide matches “${term}”`
            : `${apps.length} curated guides, written from official docs`}
        </p>
      </form>

      {results.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((app) => (
            <AppCard key={app.slug} app={app} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed border-line-strong bg-surface p-6 sm:p-8">
          <div>
            <h2 className="text-lg font-semibold">No guide for “{term}” yet</h2>
            <p className="mt-1 max-w-xl text-muted">
              We can research its public documentation now and write one, usually in under a minute.
            </p>
          </div>
          {suggestion ? (
            <>
              <Link
                href={`/guides/${suggestion.slug}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
              >
                Did you mean <strong>{suggestion.name}</strong>? <ArrowRightIcon />
              </Link>
              <Link href={generateHref(term)} className="text-sm font-medium text-accent underline-offset-2 hover:underline">
                Generate a guide for “{term}” instead
              </Link>
            </>
          ) : (
            <Link
              href={generateHref(term)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
            >
              Generate a guide for “{term}” <ArrowRightIcon />
            </Link>
          )}
        </div>
      )}

      {results.length > 0 && !exact && (
        <p className="text-sm text-muted">
          Not listed?{" "}
          <Link href={generateHref(term)} className="font-medium text-accent underline-offset-2 hover:underline">
            Generate a guide{term ? ` for “${term}”` : ""}
          </Link>
          .
        </p>
      )}
    </div>
  );
}
