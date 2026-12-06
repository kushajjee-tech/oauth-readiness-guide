/**
 * Pure presentation helpers for the guide page (docs/ux spec §4.2, §7). They only decide what
 * to show first and how to group it. They never change, shorten or drop a claim's text.
 */
import type { Claim, Guide, Phase, PhasedClaim, StepOwner } from "./guide-schema";
import { splitFirstSentence } from "./utils";

/** A lead longer than this is not used as a short preview; the whole text is shown instead. */
export const LEAD_MAX_CHARS = 200;
export const WATCH_OUT_COUNT = 3;
export const SCOPES_SHOWN = 5;

/**
 * A claim's text as a short lead sentence plus the rest. The lead is the first sentence when it
 * can be found safely and is no longer than LEAD_MAX_CHARS; otherwise the whole text is the
 * lead and there is no remainder. Nothing is cut: lead + remainder is always the full text.
 */
export function splitLead(text: string): { lead: string; rest: string | null } {
  const { first, rest } = splitFirstSentence(text);
  if (rest === null || first.length > LEAD_MAX_CHARS) return { lead: text.trim(), rest: null };
  return { lead: first, rest };
}

/** A gap in our research, not an obstacle for the developer: Unknown, with no source. */
export function isResearchGap(claim: Claim): boolean {
  return claim.confidence === "unknown" && claim.sourceIds.length === 0;
}

export type IndexedClaim = { claim: PhasedClaim; index: number };

/** Blockers in data order, split into real risks and research gaps. `index` is the position in the guide's list. */
export function splitBlockers(blockers: PhasedClaim[]): { risks: IndexedClaim[]; gaps: IndexedClaim[] } {
  const risks: IndexedClaim[] = [];
  const gaps: IndexedClaim[] = [];
  blockers.forEach((claim, index) => (isResearchGap(claim) ? gaps : risks).push({ claim, index }));
  return { risks, gaps };
}

/** True when at least one item has a phase. Without any, lists stay flat. */
export function hasPhases(items: { phase?: Phase }[]): boolean {
  return items.some((item) => item.phase !== undefined);
}

/** Items without a phase count as build. */
export const isRelease = (item: { phase?: Phase }) => item.phase === "release";

export function officialSourceCount(guide: Guide): number {
  return guide.sources.filter((s) => s.isOfficial).length;
}

/** Sentence for the trust line about where the guide came from. */
export function provenanceText(guide: Guide): string {
  const total = guide.sources.length;
  const official = officialSourceCount(guide);
  const noun = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (guide.kind === "curated") return `Curated · ${noun(official, "official source")}`;
  if (official === total) return `AI-generated from ${noun(total, "official documentation page")}`;
  return `AI-generated from ${noun(total, "documentation page")} (${official} official)`;
}

/** A time range short enough for a card: "About 1–2 hours (Testing status: …)" becomes "1–2 hours". */
export function shortTimeRange(range: string): string {
  return range.replace(/\s*\([^)]*\)\s*$/, "").replace(/^about\s+/i, "").trim();
}

/** The explanatory bracket at the end of a time range, if any: "About 1–2 hours (Testing status)" gives "Testing status". */
export function timeRangeNote(range: string): string | null {
  const match = range.match(/\(([^)]*)\)\s*$/);
  return match ? match[1].trim() : null;
}

/** Any claims (prerequisites, blockers) split into real items and research gaps, keeping their positions. */
export function splitGaps<T extends Claim>(claims: T[]): { items: { claim: T; index: number }[]; gaps: { claim: T; index: number }[] } {
  const items: { claim: T; index: number }[] = [];
  const gaps: { claim: T; index: number }[] = [];
  claims.forEach((claim, index) => (isResearchGap(claim) ? gaps : items).push({ claim, index }));
  return { items, gaps };
}

/* -------------------------------------------------------------------------- */
/* Paths, risks and Unknowns (docs/FINAL_LEAN_UX_REQUIREMENTS.md §15)          */
/* -------------------------------------------------------------------------- */

export const COULD_BLOCK_COUNT = 3;

/** Shown when a stored guide's Unknown has no `howToCheck` of its own. */
export const DEFAULT_HOW_TO_CHECK = "Look for it in the provider's current documentation or ask their developer support.";

/** Launch risks: every blocker except Unknowns (they sit with their step or in How we know) and `note`s (Reference). */
export function launchRisks(blockers: PhasedClaim[]): IndexedClaim[] {
  return blockers
    .map((claim, index) => ({ claim, index }))
    .filter(({ claim }) => claim.confidence !== "unknown" && claim.severity !== "note");
}

/** Blockers marked `note`: worth knowing, shown under Reference rather than as risks. */
export function otherNotes(blockers: PhasedClaim[]): IndexedClaim[] {
  return blockers
    .map((claim, index) => ({ claim, index }))
    .filter(({ claim }) => claim.confidence !== "unknown" && claim.severity === "note");
}

export type BlockerLine = { text: string; href: string; claim: Claim };

/**
 * "Could block you": up to three one-line blockers. Curated guides rank `severity: "blocker"`
 * risks that apply to the recommended path first, then other blocker risks, then AI-agent
 * blockers. Never Unknowns. Guides without severities (older generated ones) show their first
 * risks.
 */
export function couldBlock(guide: Guide): BlockerLine[] {
  const risks = launchRisks(guide.blockers);
  const line = ({ claim, index }: IndexedClaim): BlockerLine => ({
    text: claim.watchOut ?? splitLead(claim.text).lead,
    href: `#blocker-${index}`,
    claim,
  });
  if (!guide.blockers.some((b) => b.severity)) return risks.slice(0, COULD_BLOCK_COUNT).map(line);

  const recommended = guide.paths?.find((p) => p.recommended)?.id;
  const onRecommended = (c: PhasedClaim) => !c.paths || (recommended !== undefined && c.paths.includes(recommended));
  const blockers = risks.filter(({ claim }) => claim.severity === "blocker");
  const ranked = [...blockers.filter(({ claim }) => onRecommended(claim)), ...blockers.filter(({ claim }) => !onRecommended(claim))];
  const agent = (guide.agentNotes ?? [])
    .map((claim, index) => ({ claim, index }))
    .filter(({ claim }) => claim.severity === "blocker" && claim.confidence !== "unknown")
    .map(({ claim, index }) => ({ text: splitLead(claim.text).lead, href: `#agent-${index}`, claim }));
  return [...ranked.map(line), ...agent].slice(0, COULD_BLOCK_COUNT);
}

export type UnknownEntry = { claim: Claim; where: string };

/** Every Unknown in the guide, with where it applies, for How we know › Not confirmed by the docs. */
export function unknownsWithPlace(guide: Guide): UnknownEntry[] {
  const out: UnknownEntry[] = [];
  const add = (claim: Claim, where: string) => claim.confidence === "unknown" && out.push({ claim, where });
  guide.prerequisites.forEach((c) => add(c, "Before you start"));
  guide.setupSteps.forEach((s) => {
    add(s.detail, `Step ${s.order}`);
    (s.unknowns ?? []).forEach((c) => add(c, `Step ${s.order}`));
  });
  guide.blockers.forEach((c) => add(c, "Risks"));
  (guide.agentNotes ?? []).forEach((c) => add(c, "For AI agents"));
  add(guide.approval.summary, "Approval");
  guide.approval.triggers.forEach((c) => add(c, "Approval"));
  guide.scopes.forEach((s) => add(s.purpose, `Scope ${s.scope}`));
  add(guide.readiness.rationale, "Difficulty");
  add(guide.timeEstimate.activeSetup.claim, "Hands-on time");
  add(guide.timeEstimate.externalWaiting.claim, "Waiting on the provider");
  add(guide.nextAction, "Do this next");
  return out;
}

/** True for a step written in the current format: its body is meant to be read whole. */
export function isExecutableStep(step: Guide["setupSteps"][number]): boolean {
  return step.outcome !== undefined || step.notes !== undefined || step.code !== undefined;
}

/* -------------------------------------------------------------------------- */
/* Who does what (docs/ux-spec.md "Mark who does each step")                  */
/* -------------------------------------------------------------------------- */

export const OWNER_LABEL: Record<StepOwner, string> = { agent: "Agent", you: "You", provider: "Provider" };

export type WhoDoesWhat = { counts: Record<StepOwner, number>; handoff: string };

/**
 * Steps by owner, and the first point where an agent hands over. Null when the guide's steps
 * carry no owners (older generated guides), so nothing is claimed about them.
 */
export function whoDoesWhat(steps: Guide["setupSteps"]): WhoDoesWhat | null {
  if (steps.length === 0 || steps.some((s) => !s.owner)) return null;
  const counts: Record<StepOwner, number> = { agent: 0, you: 0, provider: 0 };
  for (const s of steps) counts[s.owner!] += 1;
  const why = (s: Guide["setupSteps"][number]) => (s.ownerReason ? `: ${s.ownerReason.replace(/\.$/, "")}` : "");
  const firstAgent = steps.findIndex((s) => s.owner === "agent");
  let handoff: string;
  if (firstAgent === -1) {
    handoff = "No step can be handed to an agent; each one needs a person.";
  } else if (firstAgent === 0) {
    const stop = steps.findIndex((s) => s.owner !== "agent");
    handoff =
      stop === -1
        ? "An agent can do every step."
        : `An agent can start; it stops at step ${steps[stop].order}${why(steps[stop])}.`;
  } else {
    const first = steps[0];
    const stop = steps.findIndex((s, i) => i > firstAgent && s.owner !== "agent");
    handoff =
      `You do step ${first.order} first${why(first)}. Then an agent can take over at step ${steps[firstAgent].order}` +
      (stop === -1 ? " and finish." : ` until step ${steps[stop].order}${why(steps[stop])}.`);
  }
  return { counts, handoff };
}
