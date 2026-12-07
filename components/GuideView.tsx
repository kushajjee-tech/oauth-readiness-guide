import Link from "next/link";
import type { Claim, Guide, PhasedClaim, StepOwner } from "@/lib/guide-schema";
import { countClaims } from "@/lib/guide-schema";
import {
  OWNER_LABEL,
  hasPhases,
  isExecutableStep,
  isRelease,
  launchRisks,
  officialSourceCount,
  otherNotes,
  DEFAULT_HOW_TO_CHECK,
  dashRange,
  splitLead,
  unknownsWithPlace,
} from "@/lib/guide-view";
import { TRUST_LABEL, type LibraryMeta, type Trust } from "@/lib/library";
import { displayAppName, formatDateShort, hostLabel, splitOptionalTitle } from "@/lib/utils";
import { AnchorOpener } from "./AnchorOpener";
import { APPROVAL_SHORT, Badge, approvalTone, difficultyTone } from "./Badge";
import { AgentRunRecord, ClaimItem, SourceChips, UnknownCallout } from "./ClaimItem";
import { CodeBlock } from "./CodeBlock";
import { StepDetails } from "./StepDetails";
import { ConfidenceLegend, ConfidenceMark } from "./ConfidenceBadge";
import { CopyLinkButton } from "./CopyLinkButton";
import { Disclosure } from "./Disclosure";
import { GuideTour, TourReplayButton } from "./GuideTour";
import { DownloadPdfButton } from "./DownloadPdfButton";
import { AlertIcon, ArrowLeftIcon, ExternalIcon } from "./icons";
import { MockBanner } from "./MockBanner";
import { Monogram } from "./Monogram";
import { RegenerateButton } from "./LibraryStatus";
import { NewGuideBanner } from "./NewGuideBanner";
import { HANDS_ON_DEFINITION, ReadinessSummary } from "./ReadinessSummary";
import { ScopeTable } from "./ScopeTable";
import { TrustBanner, needsTrustBanner } from "./TrustBanner";

type Indexed<T> = { claim: T; index: number };

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

/**
 * The body of one item: its lead sentence, its confidence mark (a tick for Verified, a word
 * otherwise), and a quiet "Details" toggle holding the rest of the text and its sources. The
 * full text is always in the page. An Unknown shows as a callout with how to check it.
 */
function ItemBody({
  claim,
  sources,
  tag,
}: {
  claim: Claim;
  sources: Guide["sources"];
  tag?: React.ReactNode;
}) {
  if (claim.confidence === "unknown") return <div className="min-w-0 flex-1"><UnknownCallout claim={claim} sources={sources} /></div>;
  // A curated blocker's one-sentence watch-out leads; its full text, unchanged, goes in Details.
  const watchOut = (claim as PhasedClaim).watchOut;
  const { lead, rest } = watchOut ? { lead: watchOut, rest: claim.text } : splitLead(claim.text);
  const hasSources = claim.sourceIds.length > 0;
  const code = (claim as PhasedClaim).code ?? [];
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">
        {lead}{" "}
        <span className="inline-flex translate-y-[-1px] flex-wrap items-center gap-1.5 align-middle">
          {tag}
          <ConfidenceMark confidence={claim.confidence} />
          {/* With nothing more to say, the sources sit inline instead of behind a toggle. */}
          {!rest && <SourceChips claim={claim} sources={sources} />}
        </span>
      </p>
      {code.map((block, i) => (
        <CodeBlock key={i} block={block} />
      ))}
      {rest && (
        <Disclosure summary="Details" quiet className="mt-1">
          <p className="text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{rest}</p>
          {hasSources && (
            <p className="mt-2 flex flex-wrap items-center gap-1.5">
              <SourceChips claim={claim} sources={sources} />
            </p>
          )}
        </Disclosure>
      )}
    </div>
  );
}

function ItemList<T extends Claim>({
  items,
  sources,
  idPrefix,
  icon,
  tag,
}: {
  items: Indexed<T>[];
  sources: Guide["sources"];
  idPrefix?: string;
  icon?: React.ReactNode;
  tag?: (claim: T) => React.ReactNode;
}) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map(({ claim, index }) => (
        <li
          key={index}
          id={idPrefix ? `${idPrefix}-${index}` : undefined}
          data-flash={idPrefix ? "" : undefined}
          className="flex scroll-mt-24 gap-2.5 py-3 first:pt-0 last:pb-0"
        >
          {claim.confidence !== "unknown" && icon}
          <ItemBody claim={claim} sources={sources} tag={tag?.(claim)} />
        </li>
      ))}
    </ul>
  );
}

type Step = Guide["setupSteps"][number];

/**
 * One step. Current-format steps show their whole body (action, UI path or value), any code to
 * copy, "Done when", and Unknowns that affect them; "Why and edge cases" holds the rest and the
 * sources. Older generated steps keep the lead-plus-Details layout.
 */
function StepBody({ step, sources }: { step: Step; sources: Guide["sources"] }) {
  const executable = isExecutableStep(step);
  const { lead, rest } = executable ? { lead: step.detail.text, rest: null } : splitLead(step.detail.text);
  const why = executable ? step.notes : rest;
  const visibleCode = (step.code ?? []).filter((c) => !c.detailsOnly);
  const detailsCode = (step.code ?? []).filter((c) => c.detailsOnly);
  const hasSources = step.detail.sourceIds.length > 0;
  const hasDetails = Boolean(why) || detailsCode.length > 0;
  return (
    <div className="min-w-0 flex-1">
      {step.detail.confidence === "unknown" ? (
        <UnknownCallout claim={step.detail} sources={sources} />
      ) : (
        <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">
          {lead}{" "}
          <span className="inline-flex translate-y-[-1px] flex-wrap items-center gap-1.5 align-middle">
            <ConfidenceMark confidence={step.detail.confidence} />
            {!hasDetails && <SourceChips claim={step.detail} sources={sources} />}
          </span>
        </p>
      )}
      {step.detail.run && <AgentRunRecord run={step.detail.run} />}
      {visibleCode.map((block, i) => (
        <CodeBlock key={i} block={block} />
      ))}
      {(step.unknowns ?? []).map((claim, i) => (
        <UnknownCallout key={i} claim={claim} sources={sources} />
      ))}
      {(step.outcome || hasDetails) && (
        <StepDetails outcome={step.outcome}>
          {hasDetails && (
            <>
              {why && <p className="text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{why}</p>}
              {detailsCode.map((block, i) => (
                <CodeBlock key={i} block={block} />
              ))}
              {hasSources && (
                <p className="mt-2 flex flex-wrap items-center gap-1.5">
                  <SourceChips claim={step.detail} sources={sources} />
                </p>
              )}
            </>
          )}
        </StepDetails>
      )}
    </div>
  );
}

function StepList({ steps, sources }: { steps: Step[]; sources: Guide["sources"] }) {
  return (
    <ol className="flex flex-col gap-4">
      {steps.map((step) => {
        const { optional, title } = splitOptionalTitle(step.title);
        return (
          <li key={step.order} id={`step-${step.order}`} data-tour="step" className={`flex scroll-mt-24 gap-3 ${optional ? "text-muted" : ""}`}>
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                optional
                  ? "border-line-strong bg-surface-muted text-muted"
                  : "border-accent-line bg-accent-soft text-accent"
              }`}
            >
              {step.order}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="flex flex-wrap items-center gap-2 pt-0.5 font-medium leading-snug">
                <span>{title}</span>
                {optional && <Badge tone="neutral">Optional</Badge>}
                {step.pathTag && <Badge tone="neutral">{step.pathTag}</Badge>}
              </h3>
              {step.owner && <OwnerLine owner={step.owner} reason={step.ownerReason} />}
              <div className="mt-0.5">
                <StepBody step={step} sources={sources} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Who does a step: an Agent / You / Provider chip, and why an agent cannot when it cannot. */
function OwnerLine({ owner, reason }: { owner: StepOwner; reason?: string }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <span className="sr-only">Who does it: </span>
      <Badge tone={owner === "agent" ? "accent" : owner === "provider" ? "warn" : "neutral"} className="px-1.5 py-0 text-[11px] leading-5">
        {OWNER_LABEL[owner]}
      </Badge>
      {reason && <span>{reason}</span>}
    </p>
  );
}

/** When a blocker applies, from its curated phase tag. Untagged blockers show nothing. */
function PhaseTag({ claim }: { claim: PhasedClaim }) {
  if (claim.phase === "release") return <Badge tone="neutral">Public launch</Badge>;
  if (claim.phase === "build") return <Badge tone="neutral">While building</Badge>;
  return null;
}

/** "7 risks · 2 while building · 5 at public launch" */
function riskSummary(risks: Indexed<PhasedClaim>[]): string {
  const n = risks.length;
  const build = risks.filter(({ claim }) => claim.phase === "build").length;
  const release = risks.filter(({ claim }) => claim.phase === "release").length;
  const parts = [`${n} ${n === 1 ? "risk" : "risks"}`];
  if (build) parts.push(`${build} while building`);
  if (release) parts.push(`${release} at public launch`);
  return parts.join(" · ");
}

function ReferenceRow({ id, summary, children }: { id: string; summary: string; children: React.ReactNode }) {
  return (
    <Disclosure id={id} summary={summary} className="px-3 py-2.5 sm:px-4 sm:py-3">
      {children}
    </Disclosure>
  );
}

/**
 * One guide, curated or generated, as a readiness answer followed by the work and the evidence.
 * Every claim in the data is in the page: short leads are shown, the rest of each claim and its
 * sources sit in a collapsed "Details".
 */
export function GuideView({
  guide,
  isNew = false,
  regenerate,
  trust = guide.kind === "curated" ? "curated" : "generated",
}: {
  guide: Guide;
  isNew?: boolean;
  /** The trust badge. Library guides that failed the quality gate pass "unlisted". */
  trust?: Trust;
  /** Library guides only: the original request, and whether a newer version is being written. */
  regenerate?: { meta: Pick<LibraryMeta, "name" | "website">; running: boolean };
}) {
  const { app, meta, sources } = guide;
  const appName = displayAppName(app.name);
  const dateLine = meta.lastReviewedAt
    ? `Reviewed ${formatDateShort(meta.lastReviewedAt)}`
    : meta.generatedAt
      ? `Generated ${formatDateShort(meta.generatedAt)}`
      : null;

  const risks = launchRisks(guide.blockers);
  const notes = otherNotes(guide.blockers);
  const prereqs = guide.prerequisites.map((claim, index) => ({ claim, index }));
  const releaseSteps = hasPhases(guide.setupSteps) ? guide.setupSteps.filter(isRelease) : [];
  const buildSteps = guide.setupSteps.filter((s) => !releaseSteps.includes(s));
  const phased = releaseSteps.length > 0;
  const releasePrereqs = phased ? prereqs.filter(({ claim }) => isRelease(claim)) : [];
  const buildPrereqs = prereqs.filter((p) => !releasePrereqs.includes(p));
  const unknowns = unknownsWithPlace(guide);
  const unknownBlockerIndex = new Map(
    guide.blockers.map((claim, index) => [claim, index] as const).filter(([c]) => c.confidence === "unknown"),
  );
  const agentNotes = guide.agentNotes ?? [];
  const counts = countClaims(guide);
  const official = officialSourceCount(guide);

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-8 [overflow-wrap:anywhere]">
      <AnchorOpener />
      <GuideTour generated={trust !== "curated"} />
      <header className="flex flex-col gap-3">
        <Link href="/" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-foreground print:hidden">
          <ArrowLeftIcon /> All guides
        </Link>

        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Monogram name={appName} />
            <h1 className="min-w-0 text-[28px] font-semibold leading-tight tracking-tight">{appName}</h1>
          </div>
          <div data-tour="share" className="flex shrink-0 items-center gap-2">
            <DownloadPdfButton />
            <CopyLinkButton />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span data-tour="trust">
            <Badge tone={trust === "curated" ? "accent" : trust === "unlisted" ? "warn" : "neutral"}>{TRUST_LABEL[trust]}</Badge>
          </span>
          {dateLine && (
            <>
              <span aria-hidden="true">·</span>
              <span>{dateLine}</span>
            </>
          )}
          {regenerate && (
            <>
              <span aria-hidden="true" className="print:hidden">·</span>
              <RegenerateButton meta={regenerate.meta} running={regenerate.running} />
            </>
          )}
          {app.website && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={app.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline-offset-2 hover:text-foreground hover:underline"
                aria-label={`${appName} website, ${hostLabel(app.website)}. Opens in a new tab.`}
              >
                {hostLabel(app.website)} <ExternalIcon />
              </a>
            </>
          )}
          {guide.oauthSupport === "supported" && (
            <>
              <span aria-hidden="true">·</span>
              {/* Plain text, no tick: on a generated guide this can rest on third-party pages. */}
              <span>OAuth supported</span>
            </>
          )}
          <span aria-hidden="true" className="print:hidden">·</span>
          <TourReplayButton />
        </div>

        {guide.oauthSupport !== "supported" && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn"
          >
            <AlertIcon className="mt-0.5 shrink-0" />
            <p>
              {appName} OAuth support is not established in the documentation reviewed. The steps below may not apply.
            </p>
          </div>
        )}
        {meta.mock && <MockBanner />}
        {isNew && <NewGuideBanner />}
        {needsTrustBanner(guide) && <TrustBanner guide={guide} />}
      </header>

      <ReadinessSummary guide={guide} />

      <Section id="prerequisites" title="Before you start">
        {buildPrereqs.length > 0 ? (
          <ItemList sources={sources} items={buildPrereqs} />
        ) : (
          <p className="text-[15px] text-muted">The documentation reviewed confirms no specific prerequisites.</p>
        )}
      </Section>

      <Section id="setup" title="Action plan">
        {phased && <h3 className="text-[15px] font-semibold">Get it working</h3>}
        <StepList sources={sources} steps={buildSteps} />
        {phased && (
          <div className="rounded-lg border border-line">
            <Disclosure
              id="release"
              summary={`Before public launch · ${releaseSteps.length} ${releaseSteps.length === 1 ? "step" : "steps"}`}
              className="p-3 sm:p-4"
            >
              <p className="-mt-1 mb-4 text-sm text-muted">
                Only if people outside your own or test accounts will install it.
              </p>
              {releasePrereqs.length > 0 && (
                <div className="mb-5">
                  <h4 className="mb-2 text-sm font-medium">You will also need</h4>
                  <ItemList sources={sources} items={releasePrereqs} />
                </div>
              )}
              <StepList sources={sources} steps={releaseSteps} />
            </Disclosure>
          </div>
        )}
      </Section>

      {agentNotes.length > 0 && (
        <Section id="agents" title="For AI agents">
          <ItemList
            sources={sources}
            items={agentNotes.map((claim, index) => ({ claim, index }))}
            idPrefix="agent"
          />
        </Section>
      )}

      <Section id="blockers" title="Launch risks">
        {risks.length === 0 ? (
          <p className="text-[15px] text-muted">No blockers found in the documentation reviewed.</p>
        ) : (
          // The ones most likely to stop you are already under "Could block you"; the full list is one click away.
          <div className="rounded-lg border border-line">
            <Disclosure id="all-risks" summary={riskSummary(risks)} className="p-3 sm:p-4">
              <ItemList
                sources={sources}
                items={risks}
                idPrefix="blocker"
                icon={<AlertIcon className="mt-1 shrink-0 text-warn" />}
                tag={(c) => <PhaseTag claim={c} />}
              />
            </Disclosure>
          </div>
        )}
      </Section>

      <Section id="reference" title="Reference">
        <div className="flex flex-col divide-y divide-line rounded-lg border border-line">
          <ReferenceRow id="approval" summary="Approval details">
            <div className="flex flex-col gap-4">
              <Badge tone={approvalTone(guide.approval.required)} className="w-fit px-2.5 text-sm">
                {APPROVAL_SHORT[guide.approval.required]}
              </Badge>
              {guide.paths && guide.paths.length > 0 && (
                <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed">
                  {guide.paths.map((path) => (
                    <li key={path.id} className="[overflow-wrap:anywhere]">
                      <span className="font-medium">{path.who}</span> → {path.review.text}{" "}
                      <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
                        <ConfidenceMark confidence={path.review.confidence} />
                        <SourceChips claim={path.review} sources={sources} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <ClaimItem claim={guide.approval.summary} sources={guide.sources} whole />
              {guide.approval.triggers.length > 0 && (
                <div>
                  <h3 className="mb-3 text-sm font-semibold">What triggers review</h3>
                  <ItemList
                    sources={sources}
                    items={guide.approval.triggers.map((claim, index) => ({
                      claim,
                      index,
                    }))}
                  />
                </div>
              )}
            </div>
          </ReferenceRow>

          <ReferenceRow id="scopes" summary={`Permissions and scopes (${guide.scopes.length})`}>
            <ScopeTable
              scopes={guide.scopes}
              sources={guide.sources}
              caption={
                (guide.scopesAreExamples ?? guide.scopes.some((item) => /example/i.test(item.purpose.text)))
                  ? "Example scopes. Request only what your integration needs and confirm in the provider's scope reference."
                  : undefined
              }
            />
          </ReferenceRow>

          <ReferenceRow id="readiness" summary="Why this difficulty and time">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  Difficulty
                  <Badge tone={difficultyTone(guide.readiness.difficulty)}>{guide.readiness.difficulty}</Badge>
                </h3>
                <ClaimItem claim={guide.readiness.rationale} sources={guide.sources} whole />
              </div>
              <div id="time" className="grid scroll-mt-24 gap-5 md:grid-cols-2">
                {(
                  [
                    ["Your hands-on time", guide.timeEstimate.activeSetup],
                    ["Waiting on the provider", guide.timeEstimate.externalWaiting],
                  ] as const
                ).map(([label, estimate]) => (
                  <div key={label} className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{label}</h3>
                    <p className="text-[15px] font-medium leading-snug">{dashRange(estimate.range)}</p>
                    <ClaimItem claim={estimate.claim} sources={guide.sources} whole />
                  </div>
                ))}
              </div>
              <p className="text-sm text-muted">Hands-on time: {HANDS_ON_DEFINITION.charAt(0).toLowerCase() + HANDS_ON_DEFINITION.slice(1)}</p>
            </div>
          </ReferenceRow>

          {notes.length > 0 && (
            <ReferenceRow id="notes" summary={`Other notes (${notes.length})`}>
              <ItemList sources={sources} items={notes} idPrefix="blocker" />
            </ReferenceRow>
          )}
        </div>
      </Section>

      <Section id="evidence" title="How we know">
        <div className="flex flex-col divide-y divide-line rounded-lg border border-line">
          {unknowns.length > 0 && (
            <ReferenceRow id="open-questions" summary={`Not confirmed by the docs (${unknowns.length})`}>
              <ul className="flex flex-col divide-y divide-line">
                {unknowns.map(({ claim, where }, i) => {
                  const blockerIndex = unknownBlockerIndex.get(claim as PhasedClaim);
                  return (
                    <li
                      key={i}
                      id={blockerIndex !== undefined ? `blocker-${blockerIndex}` : undefined}
                      data-flash=""
                      className="scroll-mt-24 py-3 text-[15px] leading-relaxed first:pt-0 last:pb-0 [overflow-wrap:anywhere]"
                    >
                      <span className="text-xs text-subtle">{where}</span>
                      <p>{claim.text}</p>
                      <p className="mt-1 text-sm text-muted">
                        <span className="font-medium">How to check:</span> {claim.howToCheck ?? DEFAULT_HOW_TO_CHECK}
                      </p>
                      {claim.sourceIds.length > 0 && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5">
                          <SourceChips claim={claim} sources={sources} />
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </ReferenceRow>
          )}

          <ReferenceRow
            id="assessment"
            summary={`Claims: ${counts.tested} Tested · ${counts.verified} Documented · ${counts.inferred} Inferred · ${counts.unknown} Unknown`}
          >
            <div className="flex flex-col gap-5">
              <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-sm sm:grid-cols-2">
                <div className="bg-surface p-3">
                  <dt className="text-xs text-subtle">Researched</dt>
                  <dd className="mt-0.5 font-medium">
                    {guide.sources.length} {guide.sources.length === 1 ? "page" : "pages"}, {official} official
                  </dd>
                </div>
                <div className="bg-surface p-3">
                  <dt className="text-xs text-subtle">Tested</dt>
                  <dd className="mt-0.5 font-medium">
                    {counts.tested > 0
                      ? `${counts.tested} ${counts.tested === 1 ? "claim" : "claims"}, each with the agent's command and the provider's answer. Nothing was registered for you: you register, configure and submit everything yourself.`
                      : "Nothing. You register, configure and submit everything yourself."}
                  </dd>
                </div>
              </dl>
              <ConfidenceLegend />
            </div>
          </ReferenceRow>

          <ReferenceRow id="sources" summary={`Sources (${guide.sources.length} · ${official} official)`}>
            <ol className="flex flex-col divide-y divide-line">
              {guide.sources.map((source) => (
                <li key={source.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
                  <span className="font-mono text-xs text-subtle sm:w-8">{source.id}</span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1.5 font-medium text-accent underline-offset-2 hover:underline"
                      aria-label={`${source.title}, ${hostLabel(source.url)}. Opens in a new tab.`}
                    >
                      <span className="[overflow-wrap:anywhere]">{source.title}</span>
                      <ExternalIcon className="mt-1 shrink-0" />
                    </a>
                    <p className="font-mono text-xs text-subtle [overflow-wrap:anywhere]">{source.url}</p>
                  </div>
                  <Badge tone={source.isOfficial ? "ok" : "unknown"}>
                    {source.isOfficial ? "Official" : "Not official"}
                  </Badge>
                </li>
              ))}
            </ol>
            {dateLine && <p className="mt-3 text-sm text-muted">{dateLine}.</p>}
          </ReferenceRow>
        </div>
      </Section>
    </article>
  );
}
