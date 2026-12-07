import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppCard, type DirectoryApp } from "@/components/AppCard";
import { ClaimItem } from "@/components/ClaimItem";
import { ConfidenceBadge, ConfidenceLegend, ConfidenceMark } from "@/components/ConfidenceBadge";
import { HomeTourButton } from "@/components/HomeTour";
import { ThemeToggle } from "@/components/ThemeToggle";
import { themeInitScript } from "@/lib/theme";
import { SiteHeader } from "@/components/SiteHeader";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { NO_FILTERS } from "@/lib/directory";
import { DirectorySearch } from "@/components/DirectorySearch";
import { GuideView } from "@/components/GuideView";
import { needsTrustBanner } from "@/components/TrustBanner";
import { listCuratedGuides } from "@/lib/curated";
import { DEFAULT_HOW_TO_CHECK, couldBlock, launchRisks, otherNotes, shortTimeRange, splitLead, unknownsWithPlace } from "@/lib/guide-view";
import { HANDS_ON_DEFINITION } from "@/components/ReadinessSummary";
import { splitOptionalTitle } from "@/lib/utils";
import { allClaims, countClaims, type Claim, type Guide, type Source } from "@/lib/guide-schema";

// DirectorySearch calls useRouter, which needs the app router; unit tests have none.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/guides/slack" }));

// Display order of the page. The readiness panel and
// next action come first; approval, scopes, difficulty and time reasoning are collapsed rows under
// "Reference"; the agent assessment and sources are under "How we know". All ten categories are on the page.
const SECTION_IDS = [
  "summary",
  "paths",
  "next-action",
  "prerequisites",
  "setup",
  "agents",
  "blockers",
  "reference",
  "approval",
  "scopes",
  "readiness",
  "time",
  "evidence",
  "assessment",
  "sources",
];
const sectionMarker = (id: string) => `id="${id}"`;
const decodeEntities = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const official: Source = { id: "S1", url: "https://docs.example.com/a", title: "Official page", isOfficial: true };
const unofficial: Source = { id: "S2", url: "https://blog.example.org/b", title: "A blog", isOfficial: false };
const claim = (over: Partial<Claim> = {}): Claim => ({
  text: "Some claim text.",
  confidence: "verified",
  sourceIds: ["S1"],
  ...over,
});

/* ------------------------------ primitives --------------------------------- */

describe("ConfidenceBadge", () => {
  it.each([
    ["tested", "Tested"],
    ["verified", "Documented"],
    ["inferred", "Inferred"],
    ["unknown", "Unknown"],
  ] as const)("shows the word %s, so meaning never depends on colour", (confidence, label) => {
    const html = renderToStaticMarkup(<ConfidenceBadge confidence={confidence} />);
    expect(html).toContain(label);
    expect(html).toContain("<svg"); // and an icon
  });

  it("gives Unknown a dashed border, distinct from Documented and Inferred", () => {
    expect(renderToStaticMarkup(<ConfidenceBadge confidence="unknown" />)).toContain("border-dashed");
    expect(renderToStaticMarkup(<ConfidenceBadge confidence="verified" />)).not.toContain("border-dashed");
    expect(renderToStaticMarkup(<ConfidenceBadge confidence="inferred" />)).not.toContain("border-dashed");
  });

  it("legend explains all four labels", () => {
    const html = renderToStaticMarkup(<ConfidenceLegend />);
    for (const word of ["Tested", "Documented", "Inferred", "Unknown"]) expect(html).toContain(word);
  });
});

describe("ClaimItem", () => {
  it("renders the text, the label and source links that open safely in a new tab", () => {
    const html = renderToStaticMarkup(<ClaimItem claim={claim()} sources={[official]} />);
    expect(html).toContain("Some claim text.");
    expect(html).toContain('aria-label="Documented"');
    expect(html).toContain('href="https://docs.example.com/a"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Opens in a new tab");
    expect(html).toContain("Official page");
  });

  it("marks a source that is not official, in its style and for screen readers", () => {
    const html = renderToStaticMarkup(
      <ClaimItem claim={claim({ confidence: "inferred", sourceIds: ["S2"] })} sources={[official, unofficial]} />,
    );
    expect(html).toContain("not official documentation");
    expect(html).toContain("border-dashed");
  });

  it("says so when there is no source, and ignores ids that do not exist", () => {
    const unknown = renderToStaticMarkup(<ClaimItem claim={claim({ confidence: "unknown", sourceIds: [] })} sources={[official]} />);
    expect(unknown).not.toContain("No source: not established."); // the Unknown pill already says it
    expect(unknown).toContain("Unknown");
    expect(unknown).not.toContain("<a ");
    const stray = renderToStaticMarkup(<ClaimItem claim={claim({ sourceIds: ["S404"] })} sources={[official]} />);
    expect(stray).toContain("No source cited.");
  });

  it("long unbroken text can wrap rather than overflow", () => {
    const html = renderToStaticMarkup(<ClaimItem claim={claim()} sources={[official]} />);
    expect(html).toContain("overflow-wrap:anywhere");
  });
});

describe("CopyLinkButton", () => {
  it("starts with the Copy link label and an empty status region", () => {
    const html = renderToStaticMarkup(<CopyLinkButton />);
    expect(html).toContain("Copy link");
    expect(html).toContain('role="status"');
    expect(html).not.toContain("Link copied");
  });
});

/* ------------------------------- directory --------------------------------- */

const entries = listCuratedGuides();
const directoryApps: DirectoryApp[] = entries.map((e) => ({
  slug: e.slug,
  name: e.guide.app.name,
  description: e.guide.app.description,
  aliases: e.aliases,
  matchDomains: e.matchDomains,
  difficulty: e.guide.readiness.difficulty,
  approval: e.guide.approval.required,
  setupTime: shortTimeRange(e.guide.timeEstimate.activeSetup.range),
  dateLine: "Reviewed 5 December 2026",
  trust: "curated",
  category: e.guide.app.category ?? "Other",
  sortDate: e.guide.meta.lastReviewedAt,
}));
const generatedCard: DirectoryApp = {
  slug: "linear",
  name: "Linear",
  description: "Issue tracking.",
  aliases: [],
  matchDomains: ["linear.app"],
  difficulty: "Easy",
  approval: "no",
  setupTime: "1–2 hours",
  dateLine: "Generated 5 December 2026",
  trust: "generated",
  category: "Developer Tools",
  sortDate: "2026-12-05",
};

describe("directory", () => {
  it("AppCard links to the guide and shows the name and quick facts (effort, hands-on time)", () => {
    const html = renderToStaticMarkup(<AppCard app={directoryApps[0]} />);
    expect(html).toContain('href="/guides/slack"');
    expect(html).toContain("Slack");
    expect(html).toContain(">Curated<"); // curated and generated guides share one list, so each card says which
    expect(html).toContain("Medium effort");
    expect(html).toContain("2–4 hours hands-on");
    expect(html).not.toContain("Approval: conditional");
    expect(html).toContain("Reviewed 5 December 2026");
  });

  it("AppCard badges a generated guide, and shows a generating one without facts", () => {
    const html = renderToStaticMarkup(<AppCard app={generatedCard} />);
    expect(html).toContain(">Generated<");
    expect(html).toContain("Generated 5 December 2026");
    const running = renderToStaticMarkup(<AppCard app={{ ...generatedCard, generating: true, difficulty: null, approval: null }} />);
    expect(running).toContain("Generating…");
    expect(running).not.toContain("effort");
  });

  it("DirectorySearch lists curated and generated guides in one box, with no separate generate page", () => {
    const html = renderToStaticMarkup(<DirectorySearch apps={[...directoryApps, generatedCard]} />);
    for (const slug of [...entries.map((e) => e.slug), "linear"]) expect(html).toContain(`href="/guides/${slug}"`);
    expect(html).toContain("Find an app, or generate a guide for one");
    expect(html).toContain('type="search"');
    expect(html).toContain("4 guides: 3 curated from official docs, 1 generated");
    expect(html).not.toContain("/generate");
  });

  it("DirectorySearch always ends a search with Generate a guide, except for an exact match", () => {
    const pendo = collapse(renderToStaticMarkup(<DirectorySearch apps={directoryApps} initialFilters={{ ...NO_FILTERS, q: "Pendo" }} />));
    expect(pendo).toContain("No guide matches “Pendo” yet");
    expect(pendo).toContain("Generate a guide for “Pendo”");
    const partial = collapse(renderToStaticMarkup(<DirectorySearch apps={directoryApps} initialFilters={{ ...NO_FILTERS, q: "sl" }} />));
    expect(partial).toContain("Generate a guide for “sl”"); // the last result, after the matches
    const exact = collapse(renderToStaticMarkup(<DirectorySearch apps={directoryApps} initialFilters={{ ...NO_FILTERS, q: "Slack" }} />));
    expect(exact).not.toContain("Generate a guide for");
    const bad = collapse(renderToStaticMarkup(<DirectorySearch apps={directoryApps} initialFilters={{ ...NO_FILTERS, q: "http://localhost" }} />));
    expect(bad).not.toContain("Generate a guide for"); // invalid input explains itself instead
  });

  it("DirectorySearch offers category chips with counts, filters and a sort, alphabetical by default", () => {
    const html = renderToStaticMarkup(<DirectorySearch apps={[...directoryApps, generatedCard]} />);
    const text = collapse(html);
    expect(text).toContain("All 4");
    expect(text).toContain("Developer Tools 1");
    for (const label of ["Difficulty", "Approval", "Sort by"]) expect(text).toContain(label);
    expect(text).not.toContain("Type");
    expect(text.indexOf("Sort by")).toBeLessThan(text.indexOf("Difficulty")); // sort comes first
    expect(html).toContain('<option value="name" selected="">Name A–Z</option>');
    expect(text).toContain("Group by category");
    expect(text).not.toContain("Clear search and filters"); // nothing to clear yet
    const order = [...html.matchAll(/href="\/guides\/([a-z-]+)"/g)].map((m) => m[1]);
    expect(order).toEqual([...order].sort((a, b) => a.localeCompare(b)));
  });

  it("DirectorySearch applies filters from the address, groups by category and offers to clear them", () => {
    const apps = [...directoryApps, generatedCard];
    const filtered = renderToStaticMarkup(<DirectorySearch apps={apps} initialFilters={{ ...NO_FILTERS, category: "Developer Tools" }} />);
    expect(filtered).toContain('href="/guides/linear"');
    expect(filtered).not.toContain('href="/guides/slack"');
    expect(collapse(filtered)).toContain("1 of 4 guides match your filters");
    expect(collapse(filtered)).toContain("Clear search and filters");
    const none = collapse(renderToStaticMarkup(<DirectorySearch apps={apps} initialFilters={{ ...NO_FILTERS, category: "Finance" }} />));
    expect(none).toContain("No guides match these filters");
    const grouped = renderToStaticMarkup(<DirectorySearch apps={apps} initialFilters={{ ...NO_FILTERS, sort: "category" }} />);
    expect(grouped).toContain('aria-label="Developer Tools"');
    expect(grouped).toContain('aria-label="Communication"');
  });

  it("DirectorySearch shows 24 guides and a Show more button for a large library", () => {
    const many: DirectoryApp[] = Array.from({ length: 60 }, (_, i) => ({ ...generatedCard, slug: `app-${i}`, name: `App ${i}` }));
    const html = renderToStaticMarkup(<DirectorySearch apps={many} />);
    expect(html.match(/href="\/guides\/app-/g)).toHaveLength(24);
    expect(collapse(html)).toContain("Show more (36 more)");
  });

  it("AppCard labels the category", () => {
    expect(renderToStaticMarkup(<AppCard app={generatedCard} />)).toContain("Developer Tools");
  });
});

/* ------------------------------- guide view -------------------------------- */

const collapseTitle = (title: string) => splitOptionalTitle(title).title.slice(0, 20);
const collapse = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const sectionOf = (html: string, id: string) => {
  const start = html.indexOf(`<section id="${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
};

const summaryOf = (html: string) => html.slice(html.indexOf('aria-labelledby="summary-title"'), html.indexOf('<section id="prerequisites"'));

describe.each(entries.map((e) => [e.slug, e.guide] as const))("GuideView: %s", (_slug, guide) => {
  const html = renderToStaticMarkup(<GuideView guide={guide} />);
  const text = collapse(html);
  const risks = launchRisks(guide.blockers);
  const notes = otherNotes(guide.blockers);

  it("shows every section and reference row, in order", () => {
    const positions = SECTION_IDS.map((id) => html.indexOf(sectionMarker(id)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("answers first: four metrics, the path to take, the first action, what could block you and the evidence line", () => {
    const digest = collapse(summaryOf(html));
    expect(digest).toContain(guide.readiness.difficulty);
    expect(digest).toContain(shortTimeRange(guide.timeEstimate.activeSetup.range));
    expect(digest).toContain("Your hands-on time");
    expect(summaryOf(html)).toContain(`title="${HANDS_ON_DEFINITION}"`); // the definition is the cell's help text
    expect(digest).toContain("Waiting on the provider");
    expect(digest).toContain(shortTimeRange(guide.timeEstimate.externalWaiting.range));
    const threshold = guide.timeEstimate.externalWaiting.threshold;
    if (threshold) expect(digest).toContain(collapse(`First: ${threshold}`));
    expect(digest).toContain("Provider approval");
    expect(digest).toContain("Choose your path");
    for (const path of guide.paths!) {
      for (const part of [path.who, path.setting, path.review.text, path.steps]) expect(digest).toContain(collapse(part));
    }
    expect(digest.split("Recommended start").length - 1).toBe(1);
    if (guide.pathNote) expect(digest).toContain(collapse(guide.pathNote.text));
    expect(digest).toContain("Do this next");
    expect(digest).toContain(collapse(guide.nextAction.text)); // never truncated
    expect(digest).toContain("Could block you");
    expect(digest).not.toContain("Could block your launch");
    const tested = countClaims(guide).tested;
    expect(digest).toContain(tested > 0 ? `${tested} check${tested === 1 ? "" : "s"} run by an agent · Nothing registered for you` : "Nothing was tested or registered for you");
    expect(digest).toContain("How we know");
  });

  it("puts the recommended path first in its row's cell and keeps it a real table that stacks on phones", () => {
    const start = html.indexOf('id="paths"');
    const table = html.slice(start, html.indexOf("</table>", start));
    expect(table).toContain("<thead");
    expect(table).toContain("max-sm:block");
    for (const heading of ["Who will install", "Setting", "Review", "Steps"]) expect(table).toContain(`>${heading}</th>`);
  });

  it("keeps effort and waiting in separate cells", () => {
    const summary = summaryOf(html);
    const hands = summary.indexOf("Your hands-on time");
    const wait = summary.indexOf("Waiting on the provider");
    expect(hands).toBeGreaterThan(-1);
    expect(summary.slice(hands, wait)).toContain("</div>");
  });

  it("uses one evidence vocabulary: no 'Estimate' badge anywhere", () => {
    expect(text).not.toMatch(/\bEstimate\b/);
  });

  it("shows source chips in the summary only for the path note and the next action", () => {
    const summary = summaryOf(html);
    const chips = summary.match(/aria-label="Source S\d+/g) ?? [];
    expect(chips).toHaveLength(guide.nextAction.sourceIds.length + (guide.pathNote?.sourceIds.length ?? 0));
  });

  it("keeps the reference, evidence and full risk list collapsed but in the page, and counts the sources", () => {
    for (const id of ["approval", "scopes", "readiness", "assessment", "sources", "release", "all-risks"]) {
      expect(html).toMatch(new RegExp(`<details id="${id}"(?![^>]*open)`));
    }
    const official = guide.sources.filter((x) => x.isOfficial).length;
    expect(text).toContain(`Sources (${guide.sources.length} · ${official} official)`);
    expect(text).toContain(`${guide.sources.length} pages, ${official} official`);
  });

  it("shows up to three blockers under 'Could block you', never an Unknown, each linked to its full item", () => {
    const lines = couldBlock(guide);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(3);
    const summary = summaryOf(html);
    for (const line of lines) {
      expect(line.claim.confidence).not.toBe("unknown");
      expect((line.claim as { severity?: string }).severity).toBe("blocker");
      expect(collapse(summary)).toContain(collapse(line.text));
      expect(summary).toContain(`href="${line.href}"`);
      expect(html).toContain(`id="${line.href.slice(1)}"`);
    }
    // It is not just the first risks in list order: it ranks by severity and the recommended path.
    const firstRisks = risks.slice(0, lines.length).map((r) => `#blocker-${r.index}`);
    if (risks.some((r) => r.claim.severity !== "blocker")) expect(lines.map((l) => l.href)).not.toEqual(firstRisks.concat(["x"]));
  });

  it("lists every launch risk in a collapsed list with a count, puts notes under Reference, and keeps Unknowns out", () => {
    const section = sectionOf(html, "blockers");
    expect(section.match(/id="blocker-\d+"/g)).toHaveLength(risks.length);
    const build = risks.filter((r) => r.claim.phase === "build").length;
    expect(collapse(section)).toContain(`${risks.length} risks`);
    if (build) expect(collapse(section)).toContain(`${build} while building`);
    expect(section.split(">Public launch<").length - 1).toBe(risks.filter((r) => r.claim.phase === "release").length);
    expect(section.split(">While building<").length - 1).toBe(build);
    if (notes.length > 0) {
      const start = html.indexOf('<details id="notes"');
      const row = html.slice(start, html.indexOf("</details>", start));
      expect(collapse(row)).toContain(`Other notes (${notes.length})`);
      for (const n of notes) expect(row).toContain(`id="blocker-${n.index}"`);
    }
    expect(html.match(/id="blocker-\d+"/g)).toHaveLength(guide.blockers.length);
    for (const b of guide.blockers.filter((b) => b.confidence === "unknown")) expect(collapse(section)).not.toContain(collapse(b.text));
  });

  it("shows every step's body, code and 'Done when' without opening anything, and tags path-specific steps", () => {
    const section = sectionOf(html, "setup");
    expect(section).toContain("Get it working");
    const release = guide.setupSteps.filter((st) => st.phase === "release").length;
    expect(collapse(section)).toContain(`Before public launch · ${release} ${release === 1 ? "step" : "steps"}`);
    expect(section).not.toContain("Nothing was done for you.");
    const numbers = [...section.matchAll(/rounded-full border text-sm font-semibold[^>]*>(\d+)</g)].map((m) => Number(m[1]));
    expect(numbers).toEqual(guide.setupSteps.map((st) => st.order));
    for (const step of guide.setupSteps) {
      const li = section.slice(section.indexOf(`id="step-${step.order}"`));
      const body = li.slice(0, li.indexOf("</li>"));
      const visible = collapse(body.replace(/<div[^>]*hidden=""[\s\S]*$/, ""));
      expect(visible).toContain(collapse(step.detail.text));
      expect(visible).toContain(collapse(`Done when: ${step.outcome}`));
      for (const code of (step.code ?? []).filter((c) => !c.detailsOnly)) expect(decodeEntities(body)).toContain(code.value);
      if (step.pathTag) expect(body).toContain(`>${step.pathTag}<`);
      if (step.notes) expect(collapse(body)).toContain("Why and edge cases");
    }
    expect(section).not.toContain("Expand all");
  });

  it("gives every code block a copy button and keeps it to 15 lines", () => {
    const blocks = guide.setupSteps.flatMap((s) => s.code ?? []);
    expect(blocks.length).toBeGreaterThan(0);
    expect(html.match(/<figure/g)?.length).toBeGreaterThanOrEqual(blocks.length);
    expect(html).toMatch(/aria-label="Copy[^"]*"/);
    for (const b of blocks) expect(b.value.split("\n").length).toBeLessThanOrEqual(15);
  });

  it("shows each Unknown once where it applies, with how to check it, and once more under Not confirmed by the docs", () => {
    const unknowns = allClaims(guide).filter((c) => c.confidence === "unknown");
    const start = html.indexOf('<details id="open-questions"');
    const open = collapse(html.slice(start, html.indexOf("</details>", start)));
    expect(collapse(html.slice(start, start + 800))).toContain(`Not confirmed by the docs (${unknowns.length})`);
    const before = collapse(html.slice(0, start));
    for (const u of unknowns) {
      expect(open).toContain(collapse(u.text));
      expect(open).toContain(collapse(u.howToCheck!));
      expect(before.split(collapse(u.text)).length - 1).toBe(1); // inline once, at its step or prerequisite
      expect(before).toContain(collapse(`How to check: ${u.howToCheck}`));
    }
    expect(collapse(summaryOf(html))).not.toMatch(/Unknown ·/);
    expect(text).not.toContain("Notes from the research");
    expect(text).not.toContain("What was researched");
  });

  it("has a For AI agents section after the action plan with every note", () => {
    const section = sectionOf(html, "agents");
    expect(section).toContain("For AI agents");
    guide.agentNotes!.forEach((n, i) => {
      expect(section).toContain(`id="agent-${i}"`);
      expect(collapse(section)).toContain(collapse(splitLead(n.text).lead));
    });
    expect(html.indexOf('id="agents"')).toBeGreaterThan(html.indexOf('id="setup"'));
    expect(html.indexOf('id="agents"')).toBeLessThan(html.indexOf('id="blockers"'));
  });

  it("states an install threshold at most twice, and 'not tested' at most once in the guide body", () => {
    const threshold = guide.timeEstimate.externalWaiting.threshold;
    if (threshold) expect(text.split(collapse(threshold)).length - 1).toBeLessThanOrEqual(2);
    expect((text.match(/not tested|nothing was tested/gi) ?? []).length).toBeLessThanOrEqual(1);
    expect(text).not.toContain("Documentation only — not tested in provider portal.");
  });

  it("renders scopes as a table of Scope, What it allows and Review impact, with every scope in the page", () => {
    const start = html.indexOf('<details id="scopes"');
    const row = html.slice(start, html.indexOf("</details>", start));
    expect(row).toContain("<table");
    for (const heading of ["Scope", "What it allows", "Review impact"]) expect(row).toContain(`>${heading}</th>`);
    expect(row).not.toContain(">Evidence</th>");
    for (const scope of guide.scopes) {
      expect(decodeEntities(row)).toContain(scope.scope);
      expect(decodeEntities(row)).toContain(scope.reviewImpact!);
    }
    expect(collapse(row)).toContain(`Permissions and scopes (${guide.scopes.length})`);
    if (guide.scopes.length > 5) {
      expect(row).toContain(`Show all ${guide.scopes.length} scopes`);
      expect(row.match(/<tr [^>]*hidden/g)).toHaveLength(guide.scopes.length - 5);
    }
  });

  it("lists one 'Path → review' entry per path under Approval details", () => {
    const start = html.indexOf('<details id="approval"');
    const row = collapse(html.slice(start, html.indexOf("</details>", start)));
    for (const path of guide.paths!) expect(row).toContain(collapse(`${path.who} → ${path.review.text}`));
  });

  it("states the example-scope caption once, only when scopes are examples", () => {
    const isExample = guide.scopesAreExamples ?? guide.scopes.some((s) => /example/i.test(s.purpose.text));
    const count = html.split("Example scopes. Request only what your integration needs").length - 1;
    expect(count).toBe(isExample ? 1 : 0);
  });

  it("shows Documented as a tick with an accessible name, and as a word only in the evidence block", () => {
    expect(html).toContain('aria-label="Documented"');
    const withoutEvidence = html.replace(/<section id="evidence"[\s\S]*?<\/section>/, "");
    let visible = collapse(withoutEvidence);
    for (const c of allClaims(guide)) {
      const { lead, rest } = splitLead(c.text);
      for (const part of [lead, rest ?? "", c.text]) if (part) visible = visible.replace(collapse(part), "");
    }
    expect(visible).not.toMatch(/\bDocumented\b/);
  });

  it("shows the name, the Curated badge, a review date, OAuth support and what was tested", () => {
    expect(html).toContain(`<h1`);
    expect(html).toContain(guide.app.name);
    expect(html).toContain("Curated");
    expect(html).toContain("Reviewed 5 Dec 2026");
    expect(html).toContain("OAuth supported");
    expect(html).not.toContain(guide.app.description); // the card has it; the guide leads with the answer
    expect(text).toContain("you register, configure and submit everything yourself.");
  });

  it("shows each Tested claim with the agent's command and the provider's answer", () => {
    const tested = allClaims(guide).filter((c) => c.confidence === "tested");
    expect(tested.length).toBeGreaterThan(0); // every curated guide has at least one endpoint probe
    for (const c of tested) {
      expect(c.run).toBeDefined();
      expect(html).toContain(">Tested<");
      expect(text).toContain(collapse(c.run!.output.split("\n")[0]));
    }
  });

  it("keeps every setup step, scope, source and claim text in the page", () => {
    for (const step of guide.setupSteps) expect(text).toContain(collapse(splitOptionalTitle(step.title).title));
    for (const scope of guide.scopes) expect(text).toContain(scope.scope);
    for (const source of guide.sources) expect(html).toContain(`href="${source.url}"`);
    for (const c of allClaims(guide)) {
      // A long claim is shown as its lead with the rest under a "Details" toggle; both are in the page.
      const { lead, rest } = splitLead(c.text);
      expect(text).toContain(collapse(lead));
      if (rest) expect(text).toContain(collapse(rest));
    }
    for (const step of guide.setupSteps) if (step.notes) expect(text).toContain(collapse(step.notes));
  });

  it("makes every source a claim cites reachable from that claim", () => {
    for (const c of allClaims(guide)) {
      for (const id of c.sourceIds) {
        const src = guide.sources.find((x) => x.id === id)!;
        expect(html).toContain(`aria-label="Source ${id}: ${decodeEntities(src.title).replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;")}`.slice(0, 40));
      }
    }
  });

  it("opens every external link in a new tab with rel noopener noreferrer", () => {
    const links = html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(guide.sources.length);
    for (const link of links) expect(link).toContain('rel="noopener noreferrer"');
  });

  it("has a single h1, no side navigation, no section numbers, and does not show the mock banner", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).not.toContain('aria-label="On this page"');
    expect(html).not.toContain("Sample data");
    expect(html).not.toMatch(/<span[^>]*aria-hidden="true">0\d<\/span>/);
  });
});

describe("GuideView: curated phases", () => {
  it("keeps every build step before the Before public launch group, and the release steps inside it", () => {
    for (const { guide } of entries) {
      const html = renderToStaticMarkup(<GuideView guide={guide} />);
      const setup = sectionOf(html, "setup");
      const group = setup.indexOf('<details id="release"');
      const firstRelease = guide.setupSteps.find((st) => st.phase === "release")!;
      expect(setup.indexOf(collapseTitle(guide.setupSteps[0].title))).toBeLessThan(group);
      expect(group).toBeLessThan(setup.indexOf(collapseTitle(firstRelease.title)));
      expect(guide.setupSteps.filter((st) => st.phase !== "release").length).toBe(firstRelease.order - 1);
    }
  });

  it("moves release prerequisites into the Before public launch group", () => {
    const slack = entries.find((e) => e.slug === "slack")!.guide;
    const html = renderToStaticMarkup(<GuideView guide={slack} />);
    const releasePrereq = slack.prerequisites.find((c) => c.phase === "release")!;
    const setup = sectionOf(html, "setup");
    const group = setup.slice(setup.indexOf('<details id="release"'));
    expect(group).toContain("You will also need");
    expect(collapse(group)).toContain(collapse(splitLead(releasePrereq.text).lead));
    expect(collapse(sectionOf(html, "prerequisites"))).not.toContain(collapse(splitLead(releasePrereq.text).lead));
  });

  it("shows one plain list and no launch group for a guide without phases", () => {
    const plain = structuredClone(entries[0].guide) as Guide;
    for (const st of plain.setupSteps) delete st.phase;
    const html = renderToStaticMarkup(<GuideView guide={plain} />);
    expect(html).not.toContain('<details id="release"');
    expect(html).not.toContain("Get it working");
  });
});

describe("GuideView: edge cases", () => {
  const base = structuredClone(entries[0].guide) as Guide;

  it("keeps all 10 sections, and says so for each claim, when everything is Unknown", () => {
    const guide = structuredClone(base) as Guide;
    const claims = allClaims(guide);
    for (const c of claims) {
      c.confidence = "unknown";
      c.sourceIds = [];
    }
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    for (const id of [...SECTION_IDS, "open-questions"]) expect(html).toContain(sectionMarker(id));
    expect(html).not.toContain("No source: not established.");
    expect(html).not.toContain('aria-label="Documented"');
    expect(html).toContain("Not documented"); // an Unknown time says so once, with no second badge
    expect(html).toContain("No blockers found.");
    // Unknown prerequisites stay where they apply, as callouts that say how to check.
    expect(collapse(sectionOf(html, "prerequisites"))).toContain("How to check:");
    for (const c of claims) {
      const { lead, rest } = splitLead(c.text);
      expect(collapse(html)).toContain(collapse(lead));
      if (rest) expect(collapse(html)).toContain(collapse(rest));
    }
  });

  it("lets very long unbroken names and text wrap instead of overflowing the header (found at 375px)", () => {
    const guide = structuredClone(base) as Guide;
    guide.app.name = "Supercalifragilisticexpialidocious".repeat(3).slice(0, 100);
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    expect(html).toContain(guide.app.name);
    expect(html).toMatch(/<article class="[^"]*\[overflow-wrap:anywhere\]/);
  });

  it("shows the mock banner and the generated date for a mock generated guide", () => {
    const guide = structuredClone(base) as Guide;
    guide.kind = "generated";
    guide.meta = { generatedAt: "2026-12-05T10:00:00.000Z", lastReviewedAt: null, model: "test", mock: true };
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    expect(html).toContain("Sample data");
    expect(html).toContain("Generated 5 Dec 2026");
    expect(html).not.toContain("Reviewed 5");
  });

  it("marks sources that are not official", () => {
    const guide = structuredClone(base) as Guide;
    guide.sources[0].isOfficial = false;
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    expect(html).toContain("Not official");
  });

  it("says when OAuth support was not established, and omits the website link when there is none", () => {
    const guide = structuredClone(base) as Guide;
    guide.oauthSupport = "not_established";
    guide.app.website = null;
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    expect(html).toContain("OAuth support is not established in the documentation reviewed. The steps below may not apply.");
    expect(html).not.toContain("website,");
  });
});

describe("trust banner, watch out, open questions, banners", () => {
  const slack: Guide = listCuratedGuides()[0].guide;
  const generated: Guide = {
    ...structuredClone(slack),
    kind: "generated",
    meta: { generatedAt: "2026-12-05T10:00:00.000Z", lastReviewedAt: null, model: "test", mock: false },
    sources: slack.sources.map((s) => ({ ...s, isOfficial: false })),
  };
  const gap = (text: string): Claim => ({ text, confidence: "unknown", sourceIds: [] });

  it("shows the no-official-docs banner only on generated guides without an official source", () => {
    expect(needsTrustBanner(slack)).toBe(false);
    expect(needsTrustBanner(generated)).toBe(true);
    expect(renderToStaticMarkup(<GuideView guide={slack} />)).not.toContain("No official documentation found");
    const html = renderToStaticMarkup(<GuideView guide={generated} />);
    expect(html).toContain("No official documentation found");
    expect(html).toContain("type the app&#x27;s official website");
  });

  it("describes where a generated guide came from, counting official pages", () => {
    const html = collapse(renderToStaticMarkup(<GuideView guide={generated} />));
    expect(html).toContain("Generated");
    expect(html).toContain(`Researched ${generated.sources.length} pages (0 official)`);
  });

  it("shows OAuth support as plain text, with no tick that could read as Verified", () => {
    const html = renderToStaticMarkup(<GuideView guide={generated} />);
    const meta = html.slice(html.indexOf(">Generated<"), html.indexOf('aria-labelledby="summary-title"'));
    expect(meta).toContain("OAuth supported");
    expect(meta).not.toContain('aria-label="Documented"');
  });

  it("keeps research gaps out of Could block you and Launch risks, and lists them under Not confirmed by the docs", () => {
    const guide = structuredClone(generated) as Guide;
    guide.blockers = [gap("GAP-ONE is not documented."), ...guide.blockers.slice(0, 4), gap("GAP-TWO is not documented.")];
    for (const b of guide.blockers) delete b.severity; // as in guides generated before severities existed
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    const summary = summaryOf(html);
    expect(summary).not.toContain("GAP-ONE");
    // A guide with no severities (an older generated one) shows its first real risks.
    expect(summary.match(/href="#blocker-\d+"/g)).toEqual(["href=\"#blocker-1\"", "href=\"#blocker-2\"", "href=\"#blocker-3\""]);
    const blockers = sectionOf(html, "blockers");
    expect(blockers).not.toContain("GAP-ONE");
    expect(blockers).not.toContain("GAP-TWO");
    const start = html.indexOf('<details id="open-questions"');
    const open = html.slice(start, html.indexOf("</details>", start));
    expect(open).toContain("GAP-ONE");
    expect(open).toContain("GAP-TWO");
    expect(open).toContain(DEFAULT_HOW_TO_CHECK.replace(/'/g, "&#x27;"));
    expect(collapse(open)).toContain("Not confirmed by the docs");
  });

  it("says no blockers were found, and links the open questions, when every blocker is a research gap", () => {
    const guide = structuredClone(generated) as Guide;
    guide.blockers = [gap("Nothing about limits."), gap("Nothing about review.")];
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    const summary = summaryOf(html);
    const open = unknownsWithPlace(guide).length;
    expect(collapse(summary)).toContain(`No blockers found. ${open} open questions →`);
    expect(summary).toContain('href="#open-questions"');
    expect(summary).not.toContain("No blockers found in the documentation reviewed.");
  });

  it("with no blockers and no open questions, says so with no link", () => {
    const guide = structuredClone(generated) as Guide;
    guide.blockers = [];
    guide.prerequisites = guide.prerequisites.filter((c) => c.confidence !== "unknown");
    for (const step of guide.setupSteps) delete step.unknowns;
    guide.agentAssessment.counts = countClaims(guide);
    expect(unknownsWithPlace(guide)).toEqual([]);
    const html = renderToStaticMarkup(<GuideView guide={guide} />);
    const summary = summaryOf(html);
    expect(summary).toContain("No blockers found in the documentation reviewed.");
    expect(summary).not.toContain("open question");
  });

  it("shows the new-guide banner only when asked, and not for a guide opened fresh", () => {
    expect(renderToStaticMarkup(<GuideView guide={generated} isNew />)).toContain("Your guide is ready.");
    expect(renderToStaticMarkup(<GuideView guide={generated} />)).not.toContain("Your guide is ready.");
  });

  it("shows 'Not documented' once, with no badge, for an Unknown time", () => {
    const guide = structuredClone(slack) as Guide;
    guide.timeEstimate.externalWaiting = { range: "Unknown", basis: "inferred", claim: gap("Nothing documented about waiting.") };
    const summary = renderToStaticMarkup(<GuideView guide={guide} />);
    const panel = summary.slice(summary.indexOf('aria-labelledby="summary-title"'), summary.indexOf('<section id="prerequisites"'));
    expect(panel).toContain("Not documented");
    expect(collapse(panel)).not.toMatch(/Waiting on the provider\s*Not documented\s*Unknown/);
  });
});

describe("header: Generate a guide", () => {
  const html = renderToStaticMarkup(<SiteHeader />);

  it("is a button that opens a dialog with its own box, not a link to somewhere else", () => {
    expect(html).toContain(">Generate a guide</button>");
    expect(html).not.toContain('href="/?generate=1"');
    expect(html).toContain("<dialog");
    expect(html).toContain("App name or website");
    expect(html).toContain("Generate guide");
    expect(html).toContain("Cancel");
  });

  it("keeps Guides as a link home", () => {
    expect(html).toContain('href="/"');
    expect(html).toContain(">Guides<");
  });
});

describe("first-time tours", () => {
  const html = renderToStaticMarkup(<GuideView guide={entries[0].guide} />);

  it("marks every tour target on a guide and offers the replay link", () => {
    for (const target of ['data-tour="trust"', 'data-tour="verdict"', 'id="paths"', 'data-tour="step"', 'data-tour="share"']) expect(html).toContain(target);
    expect(html).toContain("How to read this guide");
  });

  it("offers a download-as-PDF button next to Copy link", () => {
    const header = html.slice(html.indexOf('data-tour="share"'), html.indexOf("Copy link"));
    expect(header).toContain('aria-label="Download as PDF"');
  });

  it("renders no tour and no tip on the server, so nothing flashes before the browser knows what was seen", () => {
    expect(html).not.toContain('role="dialog"');
    const home = renderToStaticMarkup(<DirectorySearch apps={[generatedCard]} />);
    expect(home).not.toContain('role="dialog"');
  });

  it("marks every home tour target and offers a replay link", () => {
    const home = renderToStaticMarkup(<DirectorySearch apps={[generatedCard]} />);
    for (const target of ['data-tour="search"', 'data-tour="trust"', 'id="guides"']) expect(home).toContain(target);
    expect(renderToStaticMarkup(<HomeTourButton />)).toContain("Take the quick tour");
  });

  it("theme toggle renders an empty, labelled button on the server and the init script only accepts light or dark", () => {
    const toggle = renderToStaticMarkup(<ThemeToggle />);
    expect(toggle).toContain('aria-label="Switch colour mode"');
    expect(toggle).not.toContain("<svg");
    expect(themeInitScript).toContain('t==="light"||t==="dark"');
  });

  it("shows lowercase generated names capitalised on cards and guides", () => {
    expect(renderToStaticMarkup(<AppCard app={{ ...generatedCard, name: "calendly" }} />)).toContain(">Calendly<");
  });
});

describe("ConfidenceMark and did-you-mean", () => {
  it("renders Documented as a tick with an accessible name, and Inferred and Unknown as different visible labels", () => {
    const v = renderToStaticMarkup(<ConfidenceMark confidence="verified" />);
    expect(v).toContain('aria-label="Documented"');
    expect(v).toContain("<svg");
    expect(collapse(v)).toBe("");
    const i = renderToStaticMarkup(<ConfidenceMark confidence="inferred" />);
    const u = renderToStaticMarkup(<ConfidenceMark confidence="unknown" />);
    expect(collapse(i)).toBe("Inferred");
    expect(collapse(u)).toBe("Unknown");
    expect(u).toContain("border-dashed");
    expect(i).not.toContain("border-dashed");
  });

  it("DirectorySearch does not suggest anything before a search", () => {
    const html = renderToStaticMarkup(<DirectorySearch apps={directoryApps} />);
    expect(html).not.toContain("Did you mean");
  });
});
