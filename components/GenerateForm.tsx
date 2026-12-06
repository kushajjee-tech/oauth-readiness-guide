"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { ErrorCode } from "@/lib/api-errors";
import { requestGuide } from "@/lib/generate-client";
import { INPUT_MAX_LENGTH, parseAppInput, parseGenerateInput } from "@/lib/utils";
import { ErrorState } from "./ErrorState";
import { ArrowRightIcon } from "./icons";
import { GenerationProgress } from "./ProgressSteps";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "curated"; slug: string }
  | { status: "error"; code: ErrorCode; message: string; retryable: boolean };

export function GenerateForm({ initialQuery = "", focusWebsite = false }: { initialQuery?: string; focusWebsite?: boolean }) {
  const router = useRouter();
  const nameId = useId();
  const websiteId = useId();
  const websiteHintId = useId();
  const errorId = useId();
  // A website in the prefill (?q=notion.so) goes in the website field, with the name taken from it.
  const prefill = parseAppInput(initialQuery);
  const prefilledWebsite = prefill.ok && prefill.value.kind === "website";
  const [name, setName] = useState(prefilledWebsite && prefill.ok ? prefill.value.name : initialQuery);
  const [website, setWebsite] = useState(prefilledWebsite ? initialQuery : "");
  const websiteRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<{ field: "name" | "website"; message: string } | null>(null);
  const [state, setState] = useState<State>({ status: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const lastRequest = useRef<{ name: string; website: string | null; force: boolean } | null>(null);

  useEffect(() => {
    if (focusWebsite) websiteRef.current?.focus();
  }, [focusWebsite]);

  // Elapsed seconds while waiting. The server answers once, at the end, so this is the only
  // honest progress there is: no stage is shown as done.
  const loading = state.status === "loading";
  useEffect(() => {
    if (!loading) return;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  // Move focus to the field an error belongs to.
  useEffect(() => {
    if (fieldError?.field === "name") nameRef.current?.focus();
    if (fieldError?.field === "website") websiteRef.current?.focus();
  }, [fieldError]);

  async function run(request: { name: string; website: string | null }, force: boolean) {
    lastRequest.current = { ...request, force };
    setElapsed(0);
    setState({ status: "loading" });
    const outcome = await requestGuide(request, force);
    if (outcome.type === "generated") {
      // The guide's permanent page: it shows progress until the guide is ready.
      router.push(`/guides/${outcome.slug}${outcome.status === "generating" ? "?new=1" : ""}`); // stay in the loading state until the page changes
    } else if (outcome.type === "curated") {
      setState({ status: "curated", slug: outcome.slug });
    } else {
      setState({ status: "error", code: outcome.code, message: outcome.message, retryable: outcome.retryable });
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    // Same checks as the server, for instant feedback without a request.
    const resolved = parseGenerateInput(name, website);
    if (!resolved.ok) {
      setFieldError({ field: resolved.field, message: resolved.message });
      return;
    }
    setFieldError(null);
    void run({ name: name.trim(), website: website.trim() || null }, false);
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium">
            App name <span className="font-normal text-subtle">(required)</span>
          </label>
          <input
            id={nameId}
            ref={nameRef}
            name="app"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setFieldError(null);
              if (state.status !== "loading") setState({ status: "idle" });
            }}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. Notion"
            readOnly={loading}
            maxLength={INPUT_MAX_LENGTH * 2}
            aria-describedby={fieldError?.field === "name" ? errorId : undefined}
            aria-invalid={fieldError?.field === "name" ? true : undefined}
            className="h-11 min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-base placeholder:text-subtle"
          />
          {fieldError?.field === "name" && (
            <p id={errorId} role="alert" className="text-sm text-danger">
              {fieldError.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={websiteId} className="text-sm font-medium">
            Official website <span className="font-normal text-subtle">(recommended)</span>
          </label>
          <input
            id={websiteId}
            ref={websiteRef}
            name="website"
            type="text"
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value);
              setFieldError(null);
              if (state.status !== "loading") setState({ status: "idle" });
            }}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. notion.so"
            readOnly={loading}
            maxLength={INPUT_MAX_LENGTH * 2}
            aria-describedby={fieldError?.field === "website" ? `${websiteHintId} ${errorId}` : websiteHintId}
            aria-invalid={fieldError?.field === "website" ? true : undefined}
            className="h-11 min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-base placeholder:text-subtle"
          />
          <p id={websiteHintId} className="text-sm text-muted">
            Lets us check sources against the provider&apos;s own domain, which is needed for Verified claims.
          </p>
          {fieldError?.field === "website" && (
            <p id={errorId} role="alert" className="text-sm text-danger">
              {fieldError.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-background hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Generating…" : "Generate guide"} {!loading && <ArrowRightIcon />}
          </button>
        </div>
      </form>

      {state.status === "loading" && <GenerationProgress name={name.trim()} elapsedSeconds={elapsed} />}

      {state.status === "curated" && (
        <div role="status" className="flex flex-col gap-4 rounded-lg border border-accent-line bg-accent-soft/60 p-4 sm:p-5">
          <div>
            <h2 className="font-semibold">We already have a curated guide for this app</h2>
            <p className="mt-1 text-sm text-muted">
              Curated guides are written by hand against the provider&apos;s official documentation and cost nothing to
              open. Generating a fresh guide uses research that is less thoroughly reviewed.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/guides/${state.slug}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
            >
              View curated guide <ArrowRightIcon />
            </Link>
            <button
              type="button"
              onClick={() => lastRequest.current && void run(lastRequest.current, true)}
              className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
            >
              Generate a fresh guide
            </button>
          </div>
        </div>
      )}

      {state.status === "error" && (
        <ErrorState
          code={state.code}
          message={state.message}
          retryable={state.retryable}
          onRetry={() => lastRequest.current && void run(lastRequest.current, lastRequest.current.force)}
        />
      )}
    </div>
  );
}
