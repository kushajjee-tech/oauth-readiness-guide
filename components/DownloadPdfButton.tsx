"use client";

import { useEffect } from "react";
import { DownloadIcon } from "./icons";

/**
 * Saves the guide as a PDF through the browser's own print dialog ("Save as PDF"), so no PDF
 * library or server rendering is needed. While printing, every collapsed section is opened so
 * the PDF holds the whole guide, then put back as it was. The same happens for File > Print.
 */
export function DownloadPdfButton() {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")];
      for (const el of opened) el.open = true;
    };
    const after = () => {
      for (const el of opened) el.open = false;
      opened = [];
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.print()}
      aria-label="Download as PDF"
      title="Download as PDF"
      className="inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
    >
      <DownloadIcon width="16" height="16" />
    </button>
  );
}
