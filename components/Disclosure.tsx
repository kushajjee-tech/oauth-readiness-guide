import type { ReactNode } from "react";

/**
 * A native <details> disclosure: keyboard operable (Tab, Enter, Space), exposes its expanded
 * state to assistive technology, and keeps its content in the page when closed. Links that
 * point inside it open it (see AnchorOpener).
 */
export function Disclosure({
  summary,
  children,
  id,
  className = "",
  step = false,
  quiet = false,
}: {
  summary: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  /** Marks a setup step's Details, so "Expand all" can find it. */
  step?: boolean;
  /** Small grey summary, for the many per-item "Details" toggles. */
  quiet?: boolean;
}) {
  return (
    <details id={id} data-step={step ? "" : undefined} className={`group scroll-mt-24 ${className}`}>
      <summary
        className={`inline-flex cursor-pointer items-center gap-1.5 underline-offset-2 hover:underline ${
          quiet ? "text-xs text-subtle hover:text-foreground" : "text-sm font-medium text-accent"
        }`}
      >
        <span aria-hidden="true" className="inline-block text-xs transition-transform group-open:rotate-90">
          ▸
        </span>
        {summary}
      </summary>
      <div className={quiet ? "mt-2" : "mt-3"}>{children}</div>
    </details>
  );
}
