"use client";

import { useEffect, useRef, useState } from "react";
import type { CodeBlock as CodeBlockData } from "@/lib/guide-schema";
import { legacyCopy } from "./CopyLinkButton";
import { CheckIcon, CopyIcon } from "./icons";

/** A command or value to paste: monospace, scrolls sideways rather than wrapping, with a copy button. */
export function CodeBlock({ block }: { block: CodeBlockData }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(block.value);
      ok = true;
    } catch {
      ok = legacyCopy(block.value);
    }
    setCopied(ok);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2000);
  }

  return (
    <figure className="mt-1.5 min-w-0 overflow-hidden rounded-md border border-line bg-surface-muted">
      {block.label && (
        <figcaption className="px-3 pt-1 text-[11px] text-subtle">{block.label}</figcaption>
      )}
      <div className="flex items-start">
        <pre className="min-w-0 flex-1 overflow-x-auto px-3 py-1.5 font-mono text-[12.5px] leading-normal">
          <code>{block.value}</code>
        </pre>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copied" : `Copy${block.label ? ` ${block.label}` : " code"}`}
          title="Copy"
          className="m-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded text-muted hover:bg-surface hover:text-foreground"
        >
          {copied ? <CheckIcon className="text-ok" /> : <CopyIcon />}
        </button>
      </div>
      <span role="status" className="sr-only">
        {copied === true ? "Copied to clipboard" : copied === false ? "Could not copy" : ""}
      </span>
    </figure>
  );
}
