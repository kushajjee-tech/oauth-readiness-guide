"use client";

import { useEffect, useState } from "react";
import { CopyLinkButton } from "./CopyLinkButton";

/**
 * Shown once, right after a guide is generated (the page was opened with ?new=1). The flag is
 * removed from the address straight away, so a reload or a shared link shows no banner.
 */
export function NewGuideBanner() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("new")) {
      url.searchParams.delete("new");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  if (!visible) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-accent-line bg-accent-soft/60 px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">
        <strong className="font-semibold">Your guide is ready.</strong> It is saved at this link, and anyone who asks for
        this app gets it straight away.
      </p>
      <CopyLinkButton />
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Dismiss"
        className="inline-flex size-9 items-center justify-center rounded-lg text-lg text-muted hover:bg-surface-muted hover:text-foreground"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
