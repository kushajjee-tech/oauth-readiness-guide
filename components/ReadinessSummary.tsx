import { countClaims, type Guide } from "@/lib/guide-schema";
import {
  OWNER_LABEL,
  couldBlock,
  dashRange,
  officialSourceCount,
  shortTimeRange,
  splitLead,
  timeRangeNote,
  unknownsWithPlace,
  whoDoesWhat,
} from "@/lib/guide-view";
import { APPROVAL_SHORT, Badge, approvalTone, difficultyTone } from "./Badge";
import { SourceChips } from "./ClaimItem";
import { ConfidenceMark } from "./ConfidenceBadge";
import { AlertIcon } from "./icons";

/** What "hands-on time" measures, on every guide. */
export const HANDS_ON_DEFINITION =
  "From zero to a first successful API call with a user-authorized token in a test account, including running a sample OAuth backend.";

const MICRO_LABEL = "text-[11px] font-medium uppercase tracking-wide text-subtle";
const LINK = "font-medium text-accent underline-offset-2 hover:underline";

function Fact({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-surface p-3 sm:p-4" title={help}>
      <dt className={MICRO_LABEL}>
        {help ? <span className="cursor-help underline decoration-dotted underline-offset-2">{label}</span> : label}
        {help && <span className="sr-only">: {help}</span>}
      </dt>
      <dd className="flex min-w-0 flex-col items-start gap-1">{children}</dd>
    </div>
  );
}

/** A time value. Unknown says "Not documented". The bracketed scope of a range sits under it; a threshold sits above. */
function TimeFact({
  label,
  help,
  estimate,
  showThreshold = false,
}: {
  label: string;
  help?: string;
  estimate: Guide["timeEstimate"]["activeSetup"];
  showThreshold?: boolean;
}) {
  const { claim, range } = estimate;
  const threshold = showThreshold ? estimate.threshold : undefined;
  if (claim.confidence === "unknown") {
    return (
      <Fact label={label} help={help}>
        {/* "Not documented" already says Unknown; no second badge. */}
        <p className="text-sm font-medium leading-snug text-muted sm:text-[15px]">Not documented</p>
      </Fact>
    );
  }
  const note = timeRangeNote(range);
  return (
    <Fact label={label} help={help}>
      {threshold && <p className="text-xs leading-snug text-muted">First: {threshold}</p>}
      <p className="text-sm font-medium leading-snug sm:text-[15px]">{note ? shortTimeRange(range) : dashRange(range)}</p>
      {note && <p className="text-xs leading-snug text-muted">{note}</p>}
      <ConfidenceMark confidence={claim.confidence} />
    </Fact>
  );
}

/** Choose your path: who installs, the setting, the review that applies and the steps, one row per path. Stacks under 640px. */
function PathTable({ guide }: { guide: Guide }) {
  const paths = guide.paths ?? [];
  const cell = "py-2 pr-3 align-top max-sm:block max-sm:py-0.5 max-sm:pr-0";
  const mobileLabel = "text-xs text-subtle sm:hidden";
  return (
    <div id="paths" className="scroll-mt-24 border-t border-line p-3 sm:p-4">
      <h3 className={MICRO_LABEL}>Choose your path</h3>
      <table className="mt-1 w-full border-collapse text-left text-[13px] leading-snug max-sm:block">
        <thead className="max-sm:sr-only">
          <tr className="border-b border-line text-xs text-subtle">
            <th scope="col" className="w-[30%] py-1.5 pr-3 font-medium">Who will install</th>
            <th scope="col" className="w-[24%] py-1.5 pr-3 font-medium">Setting</th>
            <th scope="col" className="py-1.5 pr-3 font-medium">Review</th>
            <th scope="col" className="w-[16%] py-1.5 font-medium">Steps</th>
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {paths.map((path) => (
            <tr
              key={path.id}
              className={`border-b border-line last:border-b-0 max-sm:block max-sm:py-2 ${path.recommended ? "bg-accent-soft/40" : ""}`}
            >
              <th scope="row" className={`${cell} font-medium`}>
                <span className="[overflow-wrap:anywhere]">{path.who}</span>
                {path.recommended && (
                  <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-wide text-accent">
                    Recommended start
                  </span>
                )}
              </th>
              <td className={cell}>
                <span className={mobileLabel}>Setting: </span>
                {path.setting}
              </td>
              <td className={cell}>
                <span className={mobileLabel}>Review: </span>
                {path.review.text}{" "}
                {path.review.confidence !== "verified" && (
                  <span className="inline-flex align-middle">
                    <ConfidenceMark confidence={path.review.confidence} />
                  </span>
                )}
              </td>
              <td className={cell}>
                <span className={mobileLabel}>Steps: </span>
                {path.steps}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {guide.pathNote && (
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
          <span>{guide.pathNote.text}</span>
          <ConfidenceMark confidence={guide.pathNote.confidence} />
          <SourceChips claim={guide.pathNote} sources={guide.sources} />
        </p>
      )}
    </div>
  );
}

/**
 * The answer, in one panel at the top of every guide: four standard metrics, the install paths,
 * the next action, what could block you, and what the research did. Each value's evidence is
 * one click away further down.
 */
export function ReadinessSummary({ guide }: { guide: Guide }) {
  const { readiness, timeEstimate, approval, nextAction, sources } = guide;
  const blockers = couldBlock(guide);
  const openCount = unknownsWithPlace(guide).length;
  const official = officialSourceCount(guide);
  const tested = countClaims(guide).tested;
  const who = whoDoesWhat(guide.setupSteps);

  return (
    <section id="summary" aria-labelledby="summary-title" className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      <h2 id="summary-title" className="sr-only">
        Readiness summary
      </h2>

      <dl data-tour="verdict" className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
        <Fact label="Difficulty">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge tone={difficultyTone(readiness.difficulty)} className="px-2.5 text-sm">
              {readiness.difficulty}
            </Badge>
            <ConfidenceMark confidence={readiness.rationale.confidence} />
          </span>
          <a href="#readiness" className={`text-xs ${LINK}`}>
            Why
          </a>
        </Fact>
        <TimeFact label="Your hands-on time" help={HANDS_ON_DEFINITION} estimate={timeEstimate.activeSetup} />
        <TimeFact label="Waiting on the provider" estimate={timeEstimate.externalWaiting} showThreshold />
        <Fact label="Provider approval">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge tone={approvalTone(approval.required)} className="w-fit px-2.5 text-sm">
              {APPROVAL_SHORT[approval.required]}
            </Badge>
            {/* An "Unknown" value already says so; no second Unknown badge. */}
            {!(approval.required === "unknown" && approval.summary.confidence === "unknown") && (
              <ConfidenceMark confidence={approval.summary.confidence} />
            )}
          </span>
          <a href="#approval" className={`text-xs ${LINK}`}>
            Details
          </a>
        </Fact>
      </dl>

      {guide.paths && guide.paths.length > 0 ? (
        <PathTable guide={guide} />
      ) : (
        <p className="border-t border-line px-3 py-3 text-[15px] leading-relaxed [overflow-wrap:anywhere] sm:px-4">
          <span className="sr-only">Who needs review: </span>
          {/* Guides without install paths show a one-line verdict, or the approval summary's first sentence. */}
          {approval.verdict ? approval.verdict : <span className="line-clamp-2">{splitLead(approval.summary.text).lead}</span>}
        </p>
      )}

      {who && (
        <div id="who-does-what" className="border-t border-line p-3 sm:p-4">
          <h3 className={MICRO_LABEL}>Who does what</h3>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] leading-relaxed">
            {(["agent", "you", "provider"] as const).map((owner) => (
              <span key={owner}>
                <span className="font-medium">{OWNER_LABEL[owner]}</span> {who.counts[owner]}
              </span>
            ))}
            <a href="#setup" className={`text-xs ${LINK}`}>
              Steps
            </a>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{who.handoff}</p>
        </div>
      )}

      <div id="next-action" className="scroll-mt-24 border-t border-accent-line bg-accent-soft/60 p-4 sm:p-5">
        <h3 className={`${MICRO_LABEL} !text-accent`}>Do this next</h3>
        <p className="mt-1.5 text-base leading-relaxed [overflow-wrap:anywhere]">
          {nextAction.text}{" "}
          <span className="inline-flex translate-y-[-1px] flex-wrap items-center gap-1.5 align-middle">
            <ConfidenceMark confidence={nextAction.confidence} />
            <SourceChips claim={nextAction} sources={sources} />
          </span>
        </p>
      </div>

      <div className="border-t border-line p-3 sm:p-4">
        <h3 className={MICRO_LABEL}>Could block you</h3>
        {blockers.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-1.5">
            {blockers.map(({ text, href, claim }) => (
              <li key={href}>
                <a href={href} className="flex items-start gap-2 rounded text-[15px] leading-relaxed hover:bg-surface-muted">
                  <AlertIcon className="mt-1 shrink-0 text-warn" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text}</span>
                  {claim.confidence !== "verified" && <ConfidenceMark confidence={claim.confidence} />}
                </a>
              </li>
            ))}
          </ul>
        ) : openCount > 0 ? (
          <p className="mt-2 text-[15px] text-muted">
            No blockers found.{" "}
            <a href="#open-questions" className={LINK}>
              {openCount} open {openCount === 1 ? "question" : "questions"} →
            </a>
          </p>
        ) : (
          <p className="mt-2 text-[15px] text-muted">No blockers found in the documentation reviewed.</p>
        )}
      </div>

      <p className="border-t border-line px-3 py-3 text-[13px] leading-relaxed text-muted sm:px-4">
        Researched {sources.length} {sources.length === 1 ? "page" : "pages"} ({official} official) ·{" "}
        {tested > 0
          ? `${tested} ${tested === 1 ? "check" : "checks"} run by an agent · Nothing registered for you`
          : "Nothing was tested or registered for you"}{" "}
        ·{" "}
        <a href="#evidence" className={LINK}>
          How we know
        </a>
      </p>
    </section>
  );
}
