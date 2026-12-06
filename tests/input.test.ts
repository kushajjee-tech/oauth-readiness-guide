import { describe, expect, it } from "vitest";
import { baseDomain, isSharedHostingDomain, parseAppInput, type ParsedAppInput } from "@/lib/utils";

function ok(input: string): ParsedAppInput {
  const result = parseAppInput(input);
  if (!result.ok) throw new Error(`expected "${input}" to be accepted: ${result.message}`);
  return result.value;
}
function rejected(input: string): string {
  const result = parseAppInput(input);
  if (result.ok) throw new Error(`expected "${input}" to be rejected`);
  return result.message;
}

describe("parseAppInput: app names", () => {
  it("accepts a name and cleans whitespace", () => {
    expect(ok("  Google    Drive ")).toEqual({
      raw: "Google Drive",
      name: "Google Drive",
      kind: "name",
      domain: null,
      website: null,
      typedName: "Google Drive",
    });
  });

  it("accepts accented letters and common punctuation", () => {
    expect(ok("Café Pay & Co.").kind).toBe("name");
    expect(ok("Zoho (CRM)").kind).toBe("name");
  });

  it("accepts the shortest and longest allowed input", () => {
    expect(ok("Qq").name).toBe("Qq");
    expect(ok("a".repeat(100)).raw).toHaveLength(100);
  });
});

describe("parseAppInput: websites", () => {
  it.each([
    "notion.so",
    "www.notion.so",
    "https://www.notion.so/product?x=1#top",
    "http://notion.so",
    "NOTION.SO",
  ])("normalises %s to the base domain notion.so", (input) => {
    expect(ok(input)).toMatchObject({
      kind: "website",
      name: "notion",
      domain: "notion.so",
      website: "https://notion.so",
    });
  });

  it("reduces a subdomain to its base domain", () => {
    expect(ok("developers.hubspot.com")).toMatchObject({ domain: "hubspot.com", name: "hubspot" });
  });

  it("keeps three labels under a country-code second level", () => {
    expect(ok("docs.bbc.co.uk")).toMatchObject({ domain: "bbc.co.uk", name: "bbc" });
  });

  it("treats only the one site as official on a shared host", () => {
    expect(ok("acme.github.io")).toMatchObject({ domain: "acme.github.io", name: "acme" });
    expect(ok("https://docs.acme.readme.io/x")).toMatchObject({ domain: "docs.acme.readme.io" });
  });
});

describe("parseAppInput: rejected input", () => {
  it.each([
    ["", "Enter an app name or website."],
    ["   ", "Enter an app name or website."],
    ["a", "at least 2 characters"],
    ["x".repeat(101), "under 100 characters"],
    ["line one\nline two", "single line"],
    ["tab\there", "single line"],
    ["!!!", "letters or numbers"],
    ["<script>alert(1)</script>", "basic punctuation"],
    ["drop;table", "basic punctuation"],
    ["ftp://files.example.com", "http and https"],
    ["javascript://example.com", "http and https"],
    ["http://", "valid website"],
    ["https://", "valid website"],
    ["a..b.com", "valid website"],
    ["-bad-.com", "valid website"],
    ["notion.s", "valid website"],
    ["foo.123", "valid website"],
    ["http://192.168.0.1", "IP address"],
    ["10.0.0.1", "IP address"],
    ["http://localhost:3000", "IP address or localhost"],
    ["https://user:secret@notion.so", "username or password"],
    ["co.uk", "shared domain ending"],
  ])("rejects %j with a specific message", (input, fragment) => {
    expect(rejected(input)).toContain(fragment);
  });
});

describe("baseDomain / isSharedHostingDomain", () => {
  it("takes the last two labels, or three under a country-code second level", () => {
    expect(baseDomain("developers.hubspot.com")).toBe("hubspot.com");
    expect(baseDomain("hubspot.com")).toBe("hubspot.com");
    expect(baseDomain("a.b.c.example.org")).toBe("example.org");
    expect(baseDomain("www.example.co.uk")).toBe("example.co.uk");
    expect(baseDomain("example.com.au")).toBe("example.com.au");
  });

  it("recognises hosts where anyone can publish", () => {
    for (const d of ["github.io", "readme.io", "medium.com", "vercel.app", "GitHub.io"]) {
      expect(isSharedHostingDomain(d)).toBe(true);
    }
    expect(isSharedHostingDomain("hubspot.com")).toBe(false);
  });
});
