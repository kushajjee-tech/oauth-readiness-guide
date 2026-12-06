"use client";

import Link from "next/link";
import { useEffect } from "react";

// Next 16 gives error boundaries `retry` (not `reset`).
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-start gap-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted">The page could not be shown. You can try again, or go back to the directory.</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
        >
          All guides
        </Link>
      </div>
    </div>
  );
}
