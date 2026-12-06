import { describe, expect, it } from "vitest";
import { isOfficialUrl, resolveOfficialDomains } from "@/lib/generation/official-domains";

const resolve = (appName: string, sourceUrls: string[], extra: { userDomain?: string; curatedDomains?: string[] } = {}) =>
  resolveOfficialDomains({ appName, userDomain: extra.userDomain ?? null, curatedDomains: extra.curatedDomains, sourceUrls });

describe("resolveOfficialDomains: name only", () => {
  it("treats developers.hubspot.com as official for HubSpot", () => {
    const domains = resolve("HubSpot", ["https://developers.hubspot.com/docs/api/oauth"]);
    expect(domains).toEqual(["hubspot.com"]);
    expect(isOfficialUrl("https://developers.hubspot.com/docs", domains)).toBe(true);
    expect(isOfficialUrl("https://knowledge.hubspot.com/x", domains)).toBe(true);
  });

  it("uses the first word, or the whole name without spaces", () => {
    expect(resolve("Google Drive", ["https://developers.google.com/drive"])).toEqual(["google.com"]);
    expect(resolve("Stack Overflow", ["https://api.stackoverflow.com/docs"])).toEqual(["stackoverflow.com"]);
  });

  it.each([
    ["hubspot.github.io", "https://hubspot.github.io/guide"],
    ["acme.readme.io", "https://hubspot.readme.io/docs"],
    ["medium.com", "https://medium.com/hubspot-oauth"],
    ["a lookalike with a hyphen", "https://hub-spot.com/oauth"],
    ["a longer label", "https://hubspot-fans.com/oauth"],
    ["a different brand", "https://example.org/hubspot"],
    ["a subdomain trick", "https://hubspot.com.evil.example/x"],
  ])("does not treat %s as official", (_label, url) => {
    expect(resolve("HubSpot", [url])).toEqual([]);
  });

  it("does not match on very short first words", () => {
    expect(resolve("Go Daddy", ["https://developer.go.com/x"])).toEqual([]);
    expect(resolve("Go Daddy", ["https://developer.godaddy.com/x"])).toEqual(["godaddy.com"]);
  });

  it("ignores unparseable URLs and returns nothing when no source matches", () => {
    expect(resolve("HubSpot", ["not a url", "https://unrelated.com/p"])).toEqual([]);
  });
});

describe("resolveOfficialDomains: trusted inputs", () => {
  it("uses the website the user supplied, not the search results", () => {
    expect(resolve("notion", ["https://notion-fans.example.com/x"], { userDomain: "notion.so" })).toEqual(["notion.so"]);
  });

  it("uses a curated guide's own domains when regenerating a curated app", () => {
    expect(resolve("Slack", [], { curatedDomains: ["slack.com"] })).toEqual(["slack.com"]);
  });

  it("combines curated and user-supplied domains", () => {
    expect(resolve("Slack", [], { curatedDomains: ["slack.com"], userDomain: "slack.dev" })).toEqual(["slack.com", "slack.dev"]);
  });
});

describe("isOfficialUrl", () => {
  it("matches the domain and its subdomains only", () => {
    const d = ["hubspot.com"];
    expect(isOfficialUrl("https://hubspot.com/a", d)).toBe(true);
    expect(isOfficialUrl("https://developers.hubspot.com/a", d)).toBe(true);
    expect(isOfficialUrl("https://nothubspot.com/a", d)).toBe(false);
    expect(isOfficialUrl("https://hubspot.com.evil.example/a", d)).toBe(false);
    expect(isOfficialUrl("garbage", d)).toBe(false);
    expect(isOfficialUrl("https://hubspot.com/a", [])).toBe(false);
  });
});
