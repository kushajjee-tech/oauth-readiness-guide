import { describe, expect, it } from "vitest";
import { listCuratedGuides } from "@/lib/curated";
import {
  extractHostname,
  formatDate,
  generateHref,
  hostLabel,
  normalizeName,
  searchApps,
  displayAppName,
} from "@/lib/utils";

/** The real directory data, shaped as the directory page passes it to the search. */
const apps = listCuratedGuides().map((e) => ({
  slug: e.slug,
  name: e.guide.app.name,
  aliases: e.aliases,
  matchDomains: e.matchDomains,
}));
const slugs = (query: string) => searchApps(apps, query).map((a) => a.slug);

describe("searchApps (directory search)", () => {
  it.each(["", " ", "   "])("shows every app for the empty query %j", (query) => {
    expect(slugs(query)).toEqual(["slack", "google-drive", "hubspot"]);
  });

  it.each([
    ["slack", ["slack"]],
    ["SLACK", ["slack"]],
    ["  sla ", ["slack"]],
    ["drive", ["google-drive"]],
    ["Google Drive", ["google-drive"]],
    ["gdrive", ["google-drive"]],
    ["drive api", ["google-drive"]],
    ["hub", ["hubspot"]],
    ["HubSpot CRM", ["hubspot"]],
    ["hub-spot", ["hubspot"]],
  ])("finds %j by name, slug or alias", (query, expected) => {
    expect(slugs(query)).toEqual(expected);
  });

  it.each([
    ["slack.com", ["slack"]],
    ["https://api.slack.com/apps", ["slack"]],
    ["drive.google.com", ["google-drive"]],
    ["https://drive.google.com/drive/my-drive", ["google-drive"]],
    ["app.hubspot.com", ["hubspot"]],
  ])("finds %j by website", (query, expected) => {
    expect(slugs(query)).toEqual(expected);
  });

  it.each([
    "notion",
    "!!!",
    "google.com",
    "mail.google.com",
    "docs.google.com",
    "evilslack.com",
    "slack.com.evil.io",
    "salesforce",
  ])("finds nothing for %j", (query) => {
    expect(slugs(query)).toEqual([]);
  });

  it("keeps the order of the input and does not mutate it", () => {
    const copy = [...apps];
    expect(slugs("o")).toEqual(["google-drive", "hubspot"]);
    expect(apps).toEqual(copy);
  });
});

describe("helpers", () => {
  it("normalizeName keeps only lowercase letters and digits", () => {
    expect(normalizeName(" Google-Drive! ")).toBe("googledrive");
  });

  it("extractHostname reads a host from an address or bare domain", () => {
    expect(extractHostname("https://www.Slack.com/x")).toBe("slack.com");
    expect(extractHostname("slack")).toBeNull();
    expect(extractHostname("two words.com")).toBeNull();
  });

  it("formatDate shows dates and timestamps in UTC", () => {
    expect(formatDate("2026-12-05")).toBe("5 December 2026");
    expect(formatDate("2026-12-05T23:30:00.000Z")).toBe("5 December 2026");
    expect(formatDate("not a date")).toBe("not a date");
  });

  it("hostLabel shows the site without www", () => {
    expect(hostLabel("https://www.hubspot.com/x")).toBe("hubspot.com");
    expect(hostLabel("nonsense")).toBe("nonsense");
  });

  it("generateHref pre-fills and encodes the search term", () => {
    expect(generateHref()).toBe("/?generate=1");
    expect(generateHref("  ")).toBe("/?generate=1");
    expect(generateHref("Notion")).toBe("/?q=Notion");
    expect(generateHref("a b&c")).toBe("/?q=a%20b%26c");
  });
});

/* ---- presentation helpers ---- */
import { closeMatch, editDistance, splitFirstSentence, splitOptionalTitle } from "@/lib/utils";

describe("closeMatch (did you mean)", () => {
  const apps = [
    { slug: "slack", name: "Slack", aliases: [], matchDomains: ["slack.com"] },
    { slug: "google-drive", name: "Google Drive", aliases: ["gdrive"], matchDomains: ["drive.google.com"] },
    { slug: "hubspot", name: "HubSpot", aliases: [], matchDomains: ["hubspot.com"] },
  ];
  it.each([
    ["slak", "slack"],
    ["Slck", "slack"],
    ["hubspt", "hubspot"],
    ["hubspoot", "hubspot"],
    ["gogle drive", "google-drive"],
    ["google driev", "google-drive"],
    ["gdriev", "google-drive"],
  ])("suggests the right guide for %j", (query, slug) => {
    expect(closeMatch(apps, query)?.slug).toBe(slug);
  });
  it.each([["notion"], ["pendo"], ["x"], [""], ["zqxwvkjh plomtrab"], ["abc"]])("suggests nothing for %j", (query) => {
    expect(closeMatch(apps, query)).toBeNull();
  });
  it("computes edit distance", () => {
    expect(editDistance("slak", "slack")).toBe(1);
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("same", "same")).toBe(0);
  });
});

describe("splitOptionalTitle", () => {
  it("detects and strips the Optional prefix", () => {
    expect(splitOptionalTitle("Optional: submit to the Slack Marketplace")).toEqual({ optional: true, title: "Submit to the Slack Marketplace" });
    expect(splitOptionalTitle("optional - add a webhook")).toEqual({ optional: true, title: "Add a webhook" });
  });
  it("leaves other titles alone", () => {
    expect(splitOptionalTitle("Create the app")).toEqual({ optional: false, title: "Create the app" });
    expect(splitOptionalTitle("Optionally configure X").optional).toBe(false);
  });
});

describe("splitFirstSentence", () => {
  it("splits at a clear sentence end", () => {
    const r = splitFirstSentence("Go to the settings page and click Create. Then choose a name for the app.");
    expect(r).toEqual({ first: "Go to the settings page and click Create.", rest: "Then choose a name for the app." });
  });
  it("does not split after e.g. or i.e.", () => {
    expect(splitFirstSentence("Use a scope such as e.g. Chat to send messages and read channels. Then continue.").first).toBe(
      "Use a scope such as e.g. Chat to send messages and read channels.",
    );
    expect(splitFirstSentence("Add a redirect URI, i.e. Your server endpoint, to the app settings. Next.").first).toContain("i.e. Your");
  });
  it("does not split inside domains or URLs", () => {
    const r = splitFirstSentence("Go to https://api.slack.com/apps and click Create New App, then pick features. Enter a name.");
    expect(r.first).toBe("Go to https://api.slack.com/apps and click Create New App, then pick features.");
    const whole = splitFirstSentence("Open api.slack.com. Then continue with the rest of the setup steps in the dashboard");
    expect(whole.first).toContain("Then continue");
  });
  it("does not split after list numbers or inside brackets and quotes", () => {
    expect(splitFirstSentence("Do step 1. Then step 2 follows with more words here. And more.").first).toBe("Do step 1. Then step 2 follows with more words here.");
    expect(splitFirstSentence("Click Create (see the docs. Section Two) and continue to the next screen. Done.").first).toBe(
      "Click Create (see the docs. Section Two) and continue to the next screen.",
    );
  });
  it("returns the whole text when no safe split exists", () => {
    expect(splitFirstSentence("One single sentence without any end")).toEqual({ first: "One single sentence without any end", rest: null });
    expect(splitFirstSentence("Short. Tiny.")).toEqual({ first: "Short. Tiny.", rest: null });
  });
  it("never loses text: first + rest equals the input", () => {
    for (const text of [
      "Go to the page. Then act now on the next step please.",
      "A long sentence about doing the thing correctly. Another one! And a third? Yes.",
      "No split here",
    ]) {
      const { first, rest } = splitFirstSentence(text);
      expect(rest ? `${first} ${rest}` : first).toBe(text);
    }
  });
});

describe("displayAppName", () => {
  it.each([
    ["calendly", "Calendly"],
    ["calendly.com", "Calendly"],
    ["https://www.airtable.com/", "Airtable"],
    ["HubSpot", "HubSpot"],
    ["monday.com", "Monday"],
    ["iPhone", "iPhone"],
    ["  slack ", "Slack"],
  ])("%s → %s", (input, expected) => expect(displayAppName(input)).toBe(expected));
});
