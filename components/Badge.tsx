import type { ReactNode } from "react";

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "unknown";

const TONES: Record<Tone, string> = {
  neutral: "border-line-strong bg-surface-muted text-muted",
  accent: "border-accent-line bg-accent-soft text-accent",
  ok: "border-ok-line bg-ok-soft text-ok",
  warn: "border-warn-line bg-warn-soft text-warn",
  danger: "border-danger-line bg-danger-soft text-danger",
  unknown: "border-dashed border-unknown-line bg-unknown-soft text-unknown",
};

/** A small labelled pill. The label is always text, so meaning never depends on colour alone. */
export function Badge({
  tone = "neutral",
  children,
  title,
  className = "",
}: {
  tone?: Tone;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium leading-5 ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* Tone and wording for the guide's enumerated values, shared by the guide page and the directory cards. */

export function difficultyTone(difficulty: "Easy" | "Medium" | "Hard"): Tone {
  return difficulty === "Easy" ? "ok" : difficulty === "Medium" ? "warn" : "danger";
}

export const APPROVAL_LABEL = {
  yes: "Approval required",
  no: "No approval needed",
  conditional: "Approval: conditional",
  unknown: "Approval: unknown",
} as const;

/** Short form, for places where the "Approval" heading already gives the context. */
export const APPROVAL_SHORT = {
  yes: "Required",
  no: "Not needed",
  conditional: "Conditional",
  unknown: "Unknown",
} as const;

export function approvalTone(required: keyof typeof APPROVAL_LABEL): Tone {
  return required === "no" ? "ok" : required === "unknown" ? "unknown" : "warn";
}
