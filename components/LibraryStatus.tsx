"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ERROR_INFO, type ErrorCode } from "@/lib/api-errors";
import { requestGuide } from "@/lib/generate-client";
import type { LibraryMeta } from "@/lib/library";
import { displayAppName } from "@/lib/utils";
import { ErrorState } from "./ErrorState";
import { GenerationProgress } from "./ProgressSteps";

/** How often a page waiting on a run asks the server again. */
const POLL_MS = 3000;

/** While active, reload the server-rendered page every few seconds (until it stops rendering this component). */
function usePolling(active = true) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [active, router]);
}

function useElapsed(startedAt: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0); // the server render shows 0 s; the clock starts on the client
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return now === null ? 0 : Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
}

/** /guides/<slug> while its first version is being written. Safe to close; the URL keeps working. */
export function GeneratingView({ meta }: { meta: LibraryMeta }) {
  usePolling();
  const elapsed = useElapsed(meta.startedAt);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6 sm:py-10">
      <h1 className="text-3xl font-semibold tracking-tight">{displayAppName(meta.name)}</h1>
      <GenerationProgress name={meta.name} elapsedSeconds={elapsed} />
      <p className="text-sm text-muted">
        You can close this tab. The guide will be at <span className="font-mono text-foreground">/guides/{meta.slug}</span>,
        and this link works for anyone you share it with.
      </p>
    </div>
  );
}

/** Starts the same request again: a retry after a failure, or a Regenerate. */
function useRerun(meta: Pick<LibraryMeta, "name" | "website">, force: boolean) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: ErrorCode; message: string; retryable: boolean } | null>(null);
  async function rerun() {
    setBusy(true);
    setError(null);
    const outcome = await requestGuide({ name: meta.name, website: meta.website }, force);
    if (outcome.type === "error") {
      setError(outcome);
      setBusy(false);
    } else {
      router.push(outcome.type === "curated" ? `/guides/${outcome.slug}` : `/guides/${outcome.slug}?new=1`);
      router.refresh();
      setBusy(false); // from here the page's own state (generating or regenerating) shows progress
    }
  }
  return { busy, error, rerun };
}

/** /guides/<slug> when its only run failed. Retry is a new attempt. */
export function FailedView({ meta }: { meta: LibraryMeta }) {
  const { busy, error, rerun } = useRerun(meta, false);
  const code: ErrorCode = error?.code ?? (Object.hasOwn(ERROR_INFO, meta.error ?? "") ? (meta.error as ErrorCode) : "timeout");
  const info = ERROR_INFO[code];
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6 sm:py-10">
      <h1 className="text-3xl font-semibold tracking-tight">{displayAppName(meta.name)}</h1>
      {busy ? (
        <p role="status" className="text-sm text-muted">Starting again…</p>
      ) : (
        <ErrorState code={code} message={error?.message ?? info.message} retryable={info.retryable} onRetry={rerun} />
      )}
    </div>
  );
}

/** Next to a generated guide's date: write a fresh version. Counts toward the hourly limit. */
export function RegenerateButton({ meta, running }: { meta: Pick<LibraryMeta, "name" | "website">; running: boolean }) {
  usePolling(running);
  const { busy, error, rerun } = useRerun(meta, true);
  if (running || busy) {
    return (
      <span role="status" className="text-sm text-muted">
        Regenerating… the new version replaces this one when it is ready.
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        onClick={rerun}
        title="Research the documentation again and write a new version. Counts toward your hourly limit."
        className="text-sm font-medium text-accent underline-offset-2 hover:underline"
      >
        Regenerate
      </button>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error.message}
        </span>
      )}
    </span>
  );
}
