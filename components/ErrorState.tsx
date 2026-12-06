import Link from "next/link";
import type { ErrorCode } from "@/lib/api-errors";
import { AlertIcon } from "./icons";

const TITLES: Record<ErrorCode, string> = {
  invalid_input: "Check what you entered",
  insufficient_evidence: "Not enough documentation found",
  ip_rate_limited: "Hourly limit reached",
  daily_cap_reached: "Daily limit reached",
  research_failed: "Research failed",
  generation_failed: "Guide could not be written",
  timeout: "Took too long",
  not_configured: "Generation is not available",
  service_unavailable: "Service unavailable",
};

/** A failed generation: a plain reason, a Retry for errors that may pass, and a way out. */
export function ErrorState({
  code,
  message,
  retryable,
  onRetry,
}: {
  code: ErrorCode;
  message: string;
  retryable: boolean;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col gap-4 rounded-lg border border-danger-line bg-danger-soft p-4 text-danger sm:p-5">
      <div className="flex items-start gap-3">
        <AlertIcon className="mt-0.5 shrink-0" />
        <div>
          <h2 className="font-semibold">{TITLES[code]}</h2>
          <p className="mt-1 text-sm">{message}</p>
          {retryable && (
            <p className="mt-1 text-sm">A retry counts as a new attempt towards your hourly limit.</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {retryable && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
          >
            Retry
          </button>
        )}
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-muted"
        >
          Browse curated guides
        </Link>
      </div>
    </div>
  );
}
