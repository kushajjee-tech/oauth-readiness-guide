"use client";

import { useId, useState } from "react";

/**
 * A step's "Done when" line with its "Why and edge cases" toggle at the end of the same line,
 * so the toggle costs no line of its own. The details stay in the page when closed.
 */
export function StepDetails({ outcome, children }: { outcome?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <p className="mt-1.5 text-sm leading-snug [overflow-wrap:anywhere]">
        {outcome && (
          <>
            <span className="font-medium">Done when:</span> {outcome}{" "}
          </>
        )}
        {children && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-subtle underline-offset-2 hover:text-foreground hover:underline"
          >
            <span aria-hidden="true" className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>
              ▸
            </span>
            Why and edge cases
          </button>
        )}
      </p>
      {children && (
        <div id={id} hidden={!open} data-step-details="" className="mt-2">
          {children}
        </div>
      )}
    </>
  );
}
