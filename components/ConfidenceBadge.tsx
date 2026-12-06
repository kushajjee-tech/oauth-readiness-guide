import type { Confidence } from "@/lib/guide-schema";
import { Badge, type Tone } from "./Badge";
import { CheckIcon, QuestionIcon, TestedIcon, TildeIcon } from "./icons";

export const CONFIDENCE_META: Record<
  Confidence,
  { label: string; tone: Tone; meaning: string; Icon: typeof CheckIcon }
> = {
  tested: {
    label: "Tested",
    tone: "ok",
    meaning: "An agent did it and saw the result. What it ran and what came back are shown, with the date.",
    Icon: TestedIcon,
  },
  // Stored as "verified"; shown as Documented (docs/ux-spec.md "Evidence labels").
  verified: {
    label: "Documented",
    tone: "ok",
    meaning: "Stated in official documentation, which is cited.",
    Icon: CheckIcon,
  },
  inferred: {
    label: "Inferred",
    tone: "warn",
    meaning: "Reasoned from the documentation, but not stated outright.",
    Icon: TildeIcon,
  },
  unknown: {
    label: "Unknown",
    tone: "unknown",
    meaning: "Not documented in the pages we reviewed. Check before relying on it.",
    Icon: QuestionIcon,
  },
};

/** Tested / Documented / Inferred / Unknown. Each has its own word, icon and border style, not just a colour. */
export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  const { label, tone, meaning, Icon } = CONFIDENCE_META[confidence];
  return (
    <Badge tone={tone} title={`${label}: ${meaning}`}>
      <Icon />
      {label}
    </Badge>
  );
}

/**
 * The compact label shown beside a claim (the guide's "Evidence"). One per claim, and the
 * common case is quiet: Documented is a green tick (named "Documented" for screen readers, with
 * the sources beside it). Tested, Inferred and Unknown are visible words and look different
 * from each other (amber pill vs grey dashed pill with a question mark). One vocabulary everywhere:
 * an estimated time is Inferred like any other inference. The full badge above is kept for the legend.
 */
export function ConfidenceMark({ confidence }: { confidence: Confidence }) {
  const { label, meaning, Icon } = CONFIDENCE_META[confidence];
  if (confidence === "verified") {
    return (
      <span role="img" aria-label={label} title={`${label}: ${meaning}`} className="inline-flex items-center text-ok">
        <Icon />
      </span>
    );
  }
  return (
    <Badge tone={CONFIDENCE_META[confidence].tone} title={`${label}: ${meaning}`} className="px-1.5 py-0 text-[11px] leading-5">
      <Icon width="11" height="11" />
      {label}
    </Badge>
  );
}

/** One line per label explaining what it means. */
export function ConfidenceLegend() {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(Object.keys(CONFIDENCE_META) as Confidence[]).map((c) => (
        <div key={c} className="flex flex-col items-start gap-1.5">
          <dt>
            <ConfidenceBadge confidence={c} />
          </dt>
          <dd className="text-sm leading-snug text-muted">{CONFIDENCE_META[c].meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
