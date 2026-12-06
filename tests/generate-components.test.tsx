import { parseGenerateInput } from "@/lib/utils";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ErrorState } from "@/components/ErrorState";
import { GenerateForm } from "@/components/GenerateForm";
import { GuideView } from "@/components/GuideView";
import { GenerationProgress } from "@/components/ProgressSteps";
import { createMockResearcher } from "@/lib/generation/mock";
import { runGeneration } from "@/lib/generation/pipeline";
import type { Guide } from "@/lib/guide-schema";
import { ERROR_INFO, type ErrorCode } from "@/lib/api-errors";
import { libraryStub } from "./helpers/builders";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

async function mockGuide(input = "Notion"): Promise<Guide> {
  let saved: Guide | undefined;
  await runGeneration(
    { input },
    {
      researcher: createMockResearcher({ delayMs: 0 }),
      recordAttempt: async () => "ok",
      library: { ...libraryStub().library, finish: async (_id, _meta, g) => void (saved = g) },
      now: () => new Date("2026-12-05T10:00:00.000Z"),
      log: () => {},
    },
  );
  return saved!;
}

describe("GenerationProgress", () => {
  it("shows one honest status with the time waited and never marks a stage as done", () => {
    const html = renderToStaticMarkup(<GenerationProgress name="Linear" elapsedSeconds={12} />);
    expect(html).toContain("Researching Linear");
    expect(html).toContain("12 s");
    expect(html).toContain("Usually under a minute.");
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain("(done)");
    expect(html).not.toContain("30 to 60 seconds");
  });
});

describe("ErrorState", () => {
  const render = (code: ErrorCode, onRetry?: () => void) =>
    renderToStaticMarkup(<ErrorState code={code} message={ERROR_INFO[code].message} retryable={ERROR_INFO[code].retryable} onRetry={onRetry} />);

  it.each(Object.keys(ERROR_INFO) as ErrorCode[])("%s: is an alert with its message and a way out", (code) => {
    const html = render(code, () => {});
    expect(html).toContain('role="alert"');
    expect(html).toContain("Browse curated guides");
    expect(html).toContain(ERROR_INFO[code].message.replace(/'/g, "&#x27;").replace(/"/g, "&quot;"));
  });

  it("offers Retry only for retryable errors, and says a retry counts as an attempt", () => {
    expect(render("research_failed", () => {})).toContain("Retry");
    expect(render("research_failed", () => {})).toContain("counts as a new attempt");
    expect(render("ip_rate_limited", () => {})).not.toContain("Retry");
    expect(render("insufficient_evidence", () => {})).not.toContain("Retry");
    expect(render("daily_cap_reached", () => {})).not.toContain("Retry");
  });
});

describe("GenerateForm prefill", () => {
  it("puts a website in the query into the website field and its name in the name field", () => {
    const html = renderToStaticMarkup(<GenerateForm initialQuery="notion.so" />);
    expect(html).toContain('value="notion"');
    expect(html).toContain('value="notion.so"');
  });
});

describe("parseGenerateInput (name and website fields)", () => {
  it("keeps the typed name and takes the domain from the website", () => {
    const r = parseGenerateInput("Linear", "linear.app");
    expect(r).toMatchObject({ ok: true, value: { name: "Linear", typedName: "Linear", domain: "linear.app", website: "https://linear.app" } });
    const gd = parseGenerateInput("Google Drive", "https://drive.google.com/x");
    expect(gd).toMatchObject({ ok: true, value: { name: "Google Drive", typedName: "Google Drive", domain: "google.com" } });
  });
  it("uses the name alone when no website is given", () => {
    expect(parseGenerateInput("Notion", "")).toMatchObject({ ok: true, value: { name: "Notion", kind: "name", domain: null } });
    expect(parseGenerateInput("  Notion  ", "   ")).toMatchObject({ ok: true, value: { raw: "Notion" } });
    expect(parseGenerateInput("notion.so", undefined)).toMatchObject({ ok: true, value: { kind: "website", typedName: null } });
  });
  it("blames the right field", () => {
    expect(parseGenerateInput("", "notion.so")).toEqual({ ok: false, field: "name", message: "Enter the app name." });
    expect(parseGenerateInput("", "")).toMatchObject({ ok: false, field: "name" });
    expect(parseGenerateInput("Notion", "localhost")).toMatchObject({ ok: false, field: "website" });
    expect(parseGenerateInput("Notion", "Notion")).toMatchObject({ ok: false, field: "website" });
    expect(parseGenerateInput("notion.so", "notion.so")).toMatchObject({ ok: false, field: "name" });
  });
});

describe("GenerateForm (first render)", () => {
  it("has two labelled fields, the name pre-filled from the query, and an enabled Generate button", () => {
    const html = renderToStaticMarkup(<GenerateForm initialQuery="notion" />);
    expect(html).toContain("App name");
    expect(html).toContain("(required)");
    expect(html).toContain("Official website");
    expect(html).toContain("(recommended)");
    expect(html).toContain("Lets us check sources against the provider&#x27;s own domain, which is needed for Verified claims.");
    expect(html).toContain('value="notion"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Generate guide/);
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/); // the attribute, not the Tailwind disabled: classes
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("guides per hour");
  });
});

describe("GuideView for a generated guide", () => {
  it("is badged AI-generated, dated, mock-labelled, and still shows all ten sections", async () => {
    const html = renderToStaticMarkup(<GuideView guide={await mockGuide()} />);
    expect(html).toContain("AI-generated");
    expect(html).toContain("Generated 5 Dec 2026");
    expect(html).toContain("Sample data, mock mode");
    for (const id of ["summary", "paths", "next-action", "prerequisites", "setup", "agents", "blockers", "reference", "approval", "scopes", "readiness", "time", "evidence", "assessment", "sources"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Nothing was tested or registered for you");
    expect(html).toContain("Done when:"); // the generator's step outcomes reach the page
    expect(html).toContain("Recommended start");
    expect(html).toContain("Not official"); // the non-official mock source is labelled
  });

  it("does not show the mock banner on a non-mock guide", async () => {
    const guide = await mockGuide();
    const html = renderToStaticMarkup(<GuideView guide={{ ...guide, meta: { ...guide.meta, mock: false } }} />);
    expect(html).not.toContain("Sample data, mock mode");
  });
});
