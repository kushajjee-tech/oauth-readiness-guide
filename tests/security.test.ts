/**
 * Source-level security checks: nothing that holds secrets or mock fixtures can reach the
 * browser, and no secret is exposed through a NEXT_PUBLIC_ variable.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = new URL("..", import.meta.url).pathname;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git", "tests", "docs", ".claude"].includes(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts|json)$/.test(name) && name !== "package-lock.json" && name !== "tsconfig.tsbuildinfo") out.push(full);
  }
  return out;
}

const files = walk(root).map((f) => ({ path: relative(root, f), text: readFileSync(f, "utf8") }));
const clientFiles = files.filter((f) => /^\s*["']use client["']/m.test(f.text.split("\n").slice(0, 3).join("\n")));

describe("secrets stay on the server", () => {
  it("finds the client components it is meant to check", () => {
    expect(clientFiles.map((f) => f.path)).toEqual(
      expect.arrayContaining(["components/LibraryStatus.tsx", "components/DirectorySearch.tsx", "components/CopyLinkButton.tsx"]),
    );
  });

  it("no client component imports server-only code, secrets or fixtures", () => {
    const forbidden = [
      "@/lib/env",
      "@/lib/services",
      "@/lib/rate-limit",
      "@/lib/guide-store",
      "@/lib/generation",
      "@/lib/curated",
      "@/content",
      "server-only",
      "supabase",
      "openai",
      "process.env",
    ];
    for (const file of clientFiles) {
      for (const word of forbidden) expect(file.text, `${file.path} mentions ${word}`).not.toContain(word);
    }
  });

  it("every module that reads secrets or the database imports server-only", () => {
    const mustBeServerOnly = [
      "lib/env.ts",
      "lib/services/supabase.ts",
      "lib/rate-limit.ts",
      "lib/guide-store.ts",
      "lib/generation/pipeline.ts",
      "lib/generation/mock.ts",
      "app/api/generate/route.ts",
    ];
    for (const path of mustBeServerOnly) {
      expect(files.find((f) => f.path === path)?.text, path).toContain('import "server-only"');
    }
  });

  it("process.env is read only in the places expected", () => {
    const readers = files.filter((f) => f.text.includes("process.env")).map((f) => f.path).sort();
    expect(readers).toEqual(["lib/env.ts", "lib/generation/mock.ts", "lib/rate-limit.ts"]);
  });

  it("uses no NEXT_PUBLIC_ variables anywhere, including .env.example", () => {
    const isComment = (line: string) => /^\s*(\/\/|\/\*|\*)/.test(line);
    const usesPublicVar = (text: string) => text.split("\n").some((l) => !isComment(l) && l.includes("NEXT_PUBLIC_"));
    expect(files.filter((f) => usesPublicVar(f.text)).map((f) => f.path)).toEqual([]);
    const envLines = readFileSync(join(root, ".env.example"), "utf8").split("\n").filter((l) => !l.startsWith("#"));
    expect(envLines.join("\n")).not.toContain("NEXT_PUBLIC_");
  });

  it(".env.example lists names only, with MOCK_GENERATION off", () => {
    const lines = readFileSync(join(root, ".env.example"), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l));
    const values = Object.fromEntries(lines.map((l) => l.split("=") as [string, string]));
    expect(values.MOCK_GENERATION).toBe("false");
    for (const key of ["OPENAI_API_KEY", "TAVILY_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "IP_HASH_SALT"]) {
      expect(values[key], key).toBe("");
    }
  });

  it("calls Tavily and OpenAI only from their two server-only service modules", () => {
    const calls = files
      .filter((f) => /api\.tavily\.com|api\.openai\.com|from "openai|new OpenAI\(/.test(f.text))
      .map((f) => f.path)
      .sort();
    expect(calls).toEqual(["lib/services/openai.ts", "lib/services/tavily.ts"]);
    for (const path of calls) expect(files.find((f) => f.path === path)!.text).toContain('import "server-only"');
  });

  it("the live researcher and both services are server-only", () => {
    for (const path of ["lib/generation/live.ts", "lib/services/openai.ts", "lib/services/tavily.ts"]) {
      expect(files.find((f) => f.path === path)?.text, path).toContain('import "server-only"');
    }
  });

  it("the Tavily and OpenAI key variables are named only in lib/env.ts", () => {
    const named = files.filter((f) => /TAVILY_API_KEY|OPENAI_API_KEY/.test(f.text)).map((f) => f.path);
    expect(named).toEqual(["lib/env.ts"]);
  });

  it("OpenAI automatic retries are disabled", () => {
    expect(files.find((f) => f.path === "lib/services/openai.ts")!.text).toMatch(/maxRetries:\s*0/);
  });

  it("sets standard security headers on every route", async () => {
    const config = (await import("../next.config")).default;
    const rules = await config.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    const headers = Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value]));
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBeTruthy();
    expect(headers["Strict-Transport-Security"]).toMatch(/max-age=\d+/);
  });

  it("no component renders raw HTML or evaluates strings, and external links are noopener", () => {
    const source = files.filter((f) => /^(app|components)\//.test(f.path));
    for (const f of source) expect(f.text, f.path).not.toMatch(/dangerouslySetInnerHTML|innerHTML|\beval\(|new Function\(/);
    for (const f of source) {
      for (const tag of f.text.match(/<a\b[^>]*target="_blank"[^>]*>/g) ?? []) expect(tag, f.path).toContain("noopener");
    }
  });

  it(".env files are ignored by git", () => {
    const gitignore = readFileSync(join(root, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\.env\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
  });
});
