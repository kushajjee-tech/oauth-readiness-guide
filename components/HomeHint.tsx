"use client";

import Link from "next/link";
import { useState } from "react";
import { setLocalFlag, useLocalFlag } from "@/lib/local-flag";
import { CloseIcon } from "./icons";

const KEY = "homeHintDismissed";

/** A one-line tip under the search box for first-time visitors, hidden for good once dismissed. */
export function HomeHint() {
  const dismissed = useLocalFlag(KEY);
  const [hidden, setHidden] = useState(false);
  if (dismissed !== false || hidden) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg border border-accent-line bg-accent-soft px-3 py-2 text-sm text-foreground">
      <span className="min-w-0 flex-1">
        Each guide shows how hard setup is, how long it takes, what could block you, and what an agent can do. Try{" "}
        <Link href="/guides/slack" className="font-medium text-accent underline underline-offset-2">
          Slack
        </Link>
        .
      </span>
      <button
        type="button"
        onClick={() => {
          setHidden(true);
          setLocalFlag(KEY);
        }}
        aria-label="Dismiss this tip"
        className="-mr-1 shrink-0 rounded-md p-1 text-muted hover:bg-surface hover:text-foreground"
      >
        <CloseIcon />
      </button>
    </p>
  );
}
