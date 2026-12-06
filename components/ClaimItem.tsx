import type { AgentRun, Claim, Source } from "@/lib/guide-schema";
import { DEFAULT_HOW_TO_CHECK, splitLead } from "@/lib/guide-view";
import { hostLabel } from "@/lib/utils";
import { ConfidenceMark } from "./ConfidenceBadge";
import { ExternalIcon } from "./icons";

/** Links to the sources a claim cites. They look like references (monospace, with an arrow), not like instructions. */
export function SourceChips({ claim, sources }: { claim: Claim; sources: Source[] }) {
  const cited = claim.sourceIds
    .map((id) => sources.find((s) => s.id === id))
    .filter((s): s is Source => s !== undefined);

  // An Unknown claim already says it is not established; no second note.
  if (cited.length === 0) return claim.confidence === "unknown" ? null : <span className="text-xs text-subtle">No source cited.</span>;

  return (
    <>
      <span className="sr-only">{cited.length === 1 ? "Source" : "Sources"}:</span>
      {cited.map((source) => (
        <a
          key={source.id}
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${source.title} (${hostLabel(source.url)})`}
          aria-label={`Source ${source.id}: ${source.title}, ${hostLabel(source.url)}${
            source.isOfficial ? "" : ", not official documentation"
          }. Opens in a new tab.`}
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] leading-4 text-muted transition-colors hover:border-accent-line hover:bg-accent-soft hover:text-accent ${
            source.isOfficial ? "border-line-strong" : "border-dashed border-unknown-line"
          }`}
        >
          {source.id}
          <ExternalIcon width="10" height="10" />
        </a>
      ))}
    </>
  );
}

/** A claim's evidence on one line: its confidence mark, then the sources it cites. */
export function ClaimMeta({
  claim,
  sources,
  className = "",
  showMark = true,
}: {
  claim: Claim;
  sources: Source[];
  className?: string;
  showMark?: boolean;
}) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {showMark && <ConfidenceMark confidence={claim.confidence} />}
      <SourceChips claim={claim} sources={sources} />
    </span>
  );
}

/**
 * One claim: a lead sentence in regular text, the rest of the text below it in muted text, and
 * its evidence at the end. The full text is always in the page. Pass `whole` for a claim that
 * is one paragraph read in full (the next action, a rationale).
 */
export function ClaimItem({ claim, sources, whole = false }: { claim: Claim; sources: Source[]; whole?: boolean }) {
  const { lead, rest } = whole ? { lead: claim.text, rest: null } : splitLead(claim.text);
  return (
    <div className="min-w-0">
      <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">{lead}</p>
      {rest && <p className="mt-1 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{rest}</p>}
      <ClaimMeta claim={claim} sources={sources} className="mt-1.5" />
    </div>
  );
}

/**
 * An Unknown at the step or prerequisite it affects: a muted callout saying what is not
 * documented and how to settle it. Shown once here and once more in How we know.
 */
export function UnknownCallout({ claim, sources }: { claim: Claim; sources: Source[] }) {
  return (
    <div className="mt-2 rounded-md border border-dashed border-unknown-line bg-surface-muted px-3 py-2 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">
      <span className="font-medium text-foreground/80">Unknown</span> · {claim.text} ·{" "}
      <span className="font-medium text-foreground/80">How to check:</span> {claim.howToCheck ?? DEFAULT_HOW_TO_CHECK}
      {claim.sourceIds.length > 0 && (
        <span className="ml-1.5 inline-flex flex-wrap items-center gap-1.5 align-middle">
          <SourceChips claim={claim} sources={sources} />
        </span>
      )}
    </div>
  );
}

/**
 * The record behind a Tested claim: what the agent ran, what came back, and when. Shown under
 * the claim, so "Tested" is never a bare label (docs/ux-spec.md "Steps run by an agent show
 * what the agent did").
 */
export function AgentRunRecord({ run }: { run: AgentRun }) {
  return (
    <div className="mt-2 rounded-md border border-ok-line bg-surface-muted px-3 py-2 text-sm [overflow-wrap:anywhere]">
      <p className="text-xs text-muted">
        <span className="font-medium text-ok">Agent run</span> · {formatDateTime(run.at)}
      </p>
      <pre className="mt-1 overflow-x-auto font-mono text-[12.5px] leading-normal">
        <code>{run.command}</code>
      </pre>
      <pre className="mt-1 max-h-40 overflow-auto font-mono text-[12px] leading-normal text-muted">
        <code>{run.output}</code>
      </pre>
    </div>
  );
}

/** "6 Dec 2026, 10:42 UTC": runs are dated precisely, in one time zone for every reader. */
function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${date}, ${time} UTC`;
}
