"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ErrorCode } from "@/lib/api-errors";
import { requestGuide } from "@/lib/generate-client";
import {
  NO_FILTERS,
  SORT_OPTIONS,
  browse,
  categoryCounts,
  filtersToSearch,
  groupByCategory,
  isFiltered,
  type Filters,
  type SortKey,
} from "@/lib/directory";
import { closeMatch, normalizeName, parseAppInput, searchApps } from "@/lib/utils";
import { HomeTour } from "./HomeTour";
import { SEARCH_EVENT } from "./HeaderNav";
import { AppCard, type DirectoryApp } from "./AppCard";
import { ErrorState } from "./ErrorState";
import { ArrowRightIcon, SearchIcon } from "./icons";

type GenerateState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; code: ErrorCode; message: string; retryable: boolean };

/** Guides shown at first, and added by each "Show more", so a library of hundreds stays quick to scan. */
const PAGE_SIZE = 24;

const selectClass =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm shadow-sm focus-visible:border-accent";

/**
 * One box for search and generation. Typing filters the library (curated and
 * generated guides) in the browser, with no request. The last result is always "Generate a
 * guide for …", which starts a run and opens the guide's permanent page, where progress shows.
 */
export function DirectorySearch({
  apps,
  initialFilters = NO_FILTERS,
  autoFocus = false,
}: {
  apps: DirectoryApp[];
  initialFilters?: Filters;
  autoFocus?: boolean;
}) {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [shown, setShown] = useState(PAGE_SIZE);
  const query = filters.q;
  const [generate, setGenerate] = useState<GenerateState>({ status: "idle" });
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const results = browse(apps, filters);
  // What the search alone finds, so "no guide yet" is never claimed just because a filter hides the match.
  const matches = term ? searchApps(apps, term) : apps;
  const suggestion = matches.length === 0 ? closeMatch(apps, term) : null;
  const filtered = isFiltered(filters);
  const visible = results.slice(0, shown);
  const categories = categoryCounts(apps, filters);
  if (filters.category && !categories.some((c) => c.category === filters.category)) {
    categories.push({ category: filters.category, count: 0 });
  }
  // Generating is pointless when the query names a guide we already have exactly.
  const exact =
    normalizeName(term) !== "" &&
    apps.some((app) => [app.name, app.slug, ...app.aliases].some((n) => normalizeName(n) === normalizeName(term)));
  const parsed = term ? parseAppInput(term) : null;
  const curatedCount = apps.filter((a) => a.trust === "curated").length;

  useEffect(() => {
    if (autoFocus || initialFilters.q) inputRef.current?.focus();
    // Only on arrival: later typing must not steal focus back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Guides" in the header, clicked while already on this page, clears the search and shows everything.
  useEffect(() => {
    function onReset() {
      setFilters(NO_FILTERS);
      setShown(PAGE_SIZE);
      setGenerate({ status: "idle" });
    }
    window.addEventListener(SEARCH_EVENT, onReset);
    return () => window.removeEventListener(SEARCH_EVENT, onReset);
  }, []);

  /** Change filters, start the list from the top, and keep the address shareable. */
  function update(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    setFilters(next);
    setShown(PAGE_SIZE);
    const search = filtersToSearch(next);
    window.history.replaceState(null, "", search ? `/?${search}` : "/");
  }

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
      <HomeTour />
      <form
        role="search"
        data-tour="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (term && matches.length === 1) router.push(`/guides/${matches[0].slug}`);
          else if (term && matches.length === 0 && suggestion) router.push(`/guides/${suggestion.slug}`);
          else if (term && matches.length === 0) void startGeneration();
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
              update({ q: event.target.value });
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
          {filtered
            ? results.length > 0
              ? `${results.length} of ${apps.length} guides${term ? ` match “${term}”` : ""}${term && (filters.category || filters.trust || filters.difficulty || filters.approval) ? " and your filters" : filters.category || filters.trust || filters.difficulty || filters.approval ? " match your filters" : ""}`
              : term && matches.length === 0
                ? `No guide matches “${term}” yet`
                : "No guides match these filters"
            : `${apps.length} guides: ${curatedCount} curated from official docs, ${apps.length - curatedCount} generated. Typing the official website gives a generated guide better sources.`}
        </p>
      </form>

      <div id="guides" className="flex scroll-mt-20 flex-col gap-4">
        <div role="group" aria-label="Category" data-tour="categories" className="flex flex-wrap gap-2">
          <Chip active={!filters.category} onClick={() => update({ category: null })}>
            All <span className="text-subtle">{categories.reduce((n, c) => n + c.count, 0)}</span>
          </Chip>
          {categories.map(({ category, count }) => (
            <Chip
              key={category}
              active={filters.category === category}
              onClick={() => update({ category: filters.category === category ? null : category })}
            >
              {category} <span className="text-subtle">{count}</span>
            </Chip>
          ))}
        </div>

        <div data-tour="filters" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Type">
            <select
              className={selectClass}
              value={filters.trust ?? ""}
              onChange={(e) => update({ trust: (e.target.value || null) as Filters["trust"] })}
            >
              <option value="">Any</option>
              <option value="curated">Curated</option>
              <option value="generated">Generated</option>
            </select>
          </Field>
          <Field label="Difficulty">
            <select
              className={selectClass}
              value={filters.difficulty ?? ""}
              onChange={(e) => update({ difficulty: (e.target.value || null) as Filters["difficulty"] })}
            >
              <option value="">Any</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </Field>
          <Field label="Approval">
            <select
              className={selectClass}
              value={filters.approval ?? ""}
              onChange={(e) => update({ approval: (e.target.value || null) as Filters["approval"] })}
            >
              <option value="">Any</option>
              <option value="no">Not needed</option>
              <option value="conditional">Conditional</option>
              <option value="yes">Required</option>
              <option value="unknown">Unknown</option>
            </select>
          </Field>
          <Field label="Sort by">
            <select className={selectClass} value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortKey })}>
              {Object.entries(SORT_OPTIONS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {filtered && (
          <button
            type="button"
            onClick={() => update({ ...NO_FILTERS, sort: filters.sort })}
            className="w-fit text-sm font-medium text-accent underline underline-offset-4 hover:opacity-80"
          >
            Clear search and filters
          </button>
        )}

        {results.length > 0 &&
          (filters.sort === "category" ? (
            groupByCategory(visible).map((group) => (
              <section key={group.category} aria-label={group.category} className="flex flex-col gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{group.category}</h2>
                <CardGrid apps={group.apps} />
              </section>
            ))
          ) : (
            <CardGrid apps={visible} />
          ))}

        {results.length > visible.length && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE_SIZE)}
            className="inline-flex h-10 w-fit items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
          >
            Show more ({results.length - visible.length} more)
          </button>
        )}
      </div>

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
            <h2 className="text-lg font-semibold">{matches.length > 0 ? "Not the app you meant?" : `No guide for “${term}” yet`}</h2>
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

function CardGrid({ apps }: { apps: DirectoryApp[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {apps.map((app) => (
        <AppCard key={app.slug} app={app} />
      ))}
    </ul>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
        active ? "border-accent bg-accent text-background" : "border-line-strong bg-surface hover:bg-surface-muted"
      }`}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted">
      {label}
      {children}
    </label>
  );
}
