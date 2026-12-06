"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { ErrorCode } from "@/lib/api-errors";
import { requestGuide } from "@/lib/generate-client";
import { closeMatch, normalizeName, parseAppInput, searchApps } from "@/lib/utils";
import { HomeHint } from "./HomeHint";
import { SEARCH_EVENT, type SearchCommand } from "./HeaderNav";
import { AppCard, type DirectoryApp } from "./AppCard";
import { ErrorState } from "./ErrorState";
import { ArrowRightIcon, SearchIcon } from "./icons";

type GenerateState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; code: ErrorCode; message: string; retryable: boolean };

/**
 * One box for search and generation. Typing filters the library (curated and
 * generated guides) in the browser, with no request. The last result is always "Generate a
 * guide for …", which starts a run and opens the guide's permanent page, where progress shows.
 */
export function DirectorySearch({
  apps,
  initialQuery = "",
  autoFocus = false,
}: {
  apps: DirectoryApp[];
  initialQuery?: string;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [generate, setGenerate] = useState<GenerateState>({ status: "idle" });
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const results = searchApps(apps, query);
  const term = query.trim();
  const suggestion = results.length === 0 ? closeMatch(apps, term) : null;
  // Generating is pointless when the query names a guide we already have exactly.
  const exact =
    normalizeName(term) !== "" &&
    apps.some((app) => [app.name, app.slug, ...app.aliases].some((n) => normalizeName(n) === normalizeName(term)));
  const parsed = term ? parseAppInput(term) : null;
  const curatedCount = apps.filter((a) => a.trust === "curated").length;

  useEffect(() => {
    if (autoFocus || initialQuery) inputRef.current?.focus();
  }, [autoFocus, initialQuery]);

  // Header buttons clicked while already on this page: "Generate a guide" focuses the box,
  // "Guides" clears it and shows everything.
  useEffect(() => {
    function onCommand(event: Event) {
      const command = (event as CustomEvent<SearchCommand>).detail;
      if (command === "reset") {
        setQuery("");
        setGenerate({ status: "idle" });
      }
      const input = inputRef.current;
      if (!input) return;
      input.scrollIntoView({ block: "center", behavior: "smooth" });
      input.focus({ preventScroll: true });
      if (command === "focus") input.select();
    }
    window.addEventListener(SEARCH_EVENT, onCommand);
    return () => window.removeEventListener(SEARCH_EVENT, onCommand);
  }, []);

  async function startGeneration() {
    if (!parsed?.ok || generate.status === "starting") return;
    setGenerate({ status: "starting" });
    const outcome = await requestGuide(term, false);
    if (outcome.type === "error") {
      setGenerate({ status: "error", code: outcome.code, message: outcome.message, retryable: outcome.retryable });
      return;
    }
    router.push(outcome.type === "curated" ? `/guides/${outcome.slug}` : `/guides/${outcome.slug}?new=1`);
  }

  const generateLabel = `Generate a guide for “${term}”`;

  return (
    <div className="flex flex-col gap-6">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (results.length === 1) router.push(`/guides/${results[0].slug}`);
          else if (term && results.length === 0 && suggestion) router.push(`/guides/${suggestion.slug}`);
          else if (term && results.length === 0) void startGeneration();
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={inputId} className="text-sm font-medium">
          Find an app, or generate a guide for one
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" width="16" height="16" />
          <input
            id={inputId}
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (generate.status === "error") setGenerate({ status: "idle" });
            }}
            placeholder="Name or website, e.g. Slack or pendo.io"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hintId}
            readOnly={generate.status === "starting"}
            className="h-12 w-full rounded-xl border border-line-strong bg-surface pl-10 pr-4 text-base shadow-sm placeholder:text-subtle focus-visible:border-accent"
          />
        </div>
        <p id={hintId} role="status" aria-live="polite" className="min-h-5 text-sm text-muted">
          {term
            ? results.length > 0
              ? `${results.length} of ${apps.length} guides match “${term}”`
              : `No guide matches “${term}” yet`
            : `${apps.length} guides: ${curatedCount} curated from official docs, ${apps.length - curatedCount} generated. Typing the official website gives a generated guide better sources.`}
        </p>
        {!term && <HomeHint />}
      </form>

      {results.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((app) => (
            <AppCard key={app.slug} app={app} />
          ))}
        </ul>
      )}

      {suggestion && (
        <Link
          href={`/guides/${suggestion.slug}`}
          className="inline-flex h-10 w-fit items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
        >
          Did you mean <strong>{suggestion.name}</strong>? <ArrowRightIcon />
        </Link>
      )}

      {/* The last result is always "Generate a guide for …" (hidden only for an exact match). */}
      {term && !exact && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong bg-surface p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">{results.length > 0 ? "Not the app you meant?" : `No guide for “${term}” yet`}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              We research its public documentation and write a guide, usually in under a minute. It is saved for everyone
              who asks for this app.
            </p>
          </div>
          {parsed && !parsed.ok ? (
            <p role="alert" className="text-sm text-danger">
              {parsed.message}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void startGeneration()}
              disabled={generate.status === "starting"}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generate.status === "starting" ? "Starting…" : generateLabel} {generate.status !== "starting" && <ArrowRightIcon />}
            </button>
          )}
          {generate.status === "error" && (
            <ErrorState
              code={generate.code}
              message={generate.message}
              retryable={generate.retryable}
              onRetry={() => void startGeneration()}
            />
          )}
        </div>
      )}
    </div>
  );
}
