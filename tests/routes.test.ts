import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const app = new URL("../app", import.meta.url).pathname;

function find(dir: string, name: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) find(full, name, out);
    else if (entry === name) out.push(full);
  }
  return out;
}

describe("HTTP status of /generated/[id] and /guides/[slug]", () => {
  // A loading.tsx wraps the page in a Suspense boundary, so the response starts streaming
  // with status 200 before the page can call notFound(). Unknown guides must return a real
  // 404 (verified against `next start`), so no loading boundary may cover /generated.
  it("is not covered by any loading.tsx boundary", () => {
    expect(existsSync(join(app, "loading.tsx"))).toBe(false);
    expect(find(join(app, "generated"), "loading.tsx")).toEqual([]);
  });

  it("does not cover /guides either: an unknown slug is a database lookup that must 404", () => {
    expect(existsSync(join(app, "guides", "[slug]", "page.tsx"))).toBe(true);
    expect(find(join(app, "guides"), "loading.tsx")).toEqual([]);
  });

  it("keeps the loading skeleton for the other pages, in the (site) route group", () => {
    expect(existsSync(join(app, "(site)", "loading.tsx"))).toBe(true);
  });
});
