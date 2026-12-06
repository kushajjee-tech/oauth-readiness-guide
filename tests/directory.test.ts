import { describe, expect, it } from "vitest";
import { APP_CATEGORIES, categoryFromSlug, categorySlug } from "@/lib/categories";
import {
  DEFAULT_SORT,
  NO_FILTERS,
  browse,
  categoryCounts,
  filtersToSearch,
  groupByCategory,
  isFiltered,
  parseFilters,
  type BrowsableApp,
  type Filters,
} from "@/lib/directory";

const app = (name: string, extra: Partial<BrowsableApp> = {}): BrowsableApp => ({
  slug: name.toLowerCase().replace(/\W+/g, "-"),
  name,
  aliases: [],
  matchDomains: [`${name.toLowerCase().replace(/\W+/g, "")}.com`],
  category: "Other",
  trust: "generated",
  difficulty: "Medium",
  approval: "no",
  sortDate: "2026-01-01",
  ...extra,
});

const library: BrowsableApp[] = [
  app("Zendesk", { category: "Support", difficulty: "Hard", approval: "yes", sortDate: "2026-03-01" }),
  app("asana", { category: "Productivity", difficulty: "Easy", sortDate: "2026-05-01" }),
  app("Slack", { category: "Communication", trust: "curated", difficulty: "Medium", approval: "conditional", sortDate: "2026-02-01" }),
  app("Notion", { category: "Productivity", difficulty: "Easy", sortDate: "2026-04-01" }),
  app("Craigslist", { category: "Other", difficulty: null, approval: null, sortDate: null }),
];
const names = (apps: BrowsableApp[]) => apps.map((a) => a.name);
const filters = (patch: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...patch });

describe("categories", () => {
  it("round-trips every category through its URL form", () => {
    for (const c of APP_CATEGORIES) expect(categoryFromSlug(categorySlug(c))).toBe(c);
    expect(categorySlug("CRM & Sales")).toBe("crm-and-sales");
    expect(categoryFromSlug("nonsense")).toBeNull();
    expect(categoryFromSlug(undefined)).toBeNull();
  });
});

describe("browse", () => {
  it("is alphabetical by default, ignoring case", () => {
    expect(names(browse(library, NO_FILTERS))).toEqual(["asana", "Craigslist", "Notion", "Slack", "Zendesk"]);
    expect(DEFAULT_SORT).toBe("name");
  });

  it("sorts Z–A, newest first (undated last) and easiest first (unknown last)", () => {
    expect(names(browse(library, filters({ sort: "name-desc" }))).at(0)).toBe("Zendesk");
    expect(names(browse(library, filters({ sort: "newest" })))).toEqual(["asana", "Notion", "Zendesk", "Slack", "Craigslist"]);
    expect(names(browse(library, filters({ sort: "easiest" })))).toEqual(["asana", "Notion", "Slack", "Zendesk", "Craigslist"]);
  });

  it("sorts by category with Other last, then by name", () => {
    expect(names(browse(library, filters({ sort: "category" })))).toEqual(["Slack", "Zendesk", "asana", "Notion", "Craigslist"]);
  });

  it("combines search with every filter", () => {
    expect(names(browse(library, filters({ category: "Productivity" })))).toEqual(["asana", "Notion"]);
    expect(names(browse(library, filters({ trust: "curated" })))).toEqual(["Slack"]);
    expect(names(browse(library, filters({ difficulty: "Easy", q: "no" })))).toEqual(["Notion"]);
    expect(names(browse(library, filters({ approval: "yes" })))).toEqual(["Zendesk"]);
    expect(browse(library, filters({ category: "Finance" }))).toEqual([]);
  });

  it("does not change its input", () => {
    const before = names(library);
    browse(library, filters({ sort: "name-desc" }));
    expect(names(library)).toEqual(before);
  });

  it("handles hundreds of guides", () => {
    const many = Array.from({ length: 500 }, (_, i) => app(`App ${String(i).padStart(3, "0")}`, { category: APP_CATEGORIES[i % APP_CATEGORIES.length] }));
    const sorted = browse(many, NO_FILTERS);
    expect(sorted).toHaveLength(500);
    expect(sorted[0].name).toBe("App 000");
    expect(browse(many, filters({ category: "Finance" })).every((a) => a.category === "Finance")).toBe(true);
  });
});

describe("categoryCounts and grouping", () => {
  it("counts each category under the other filters, leaving empty ones out", () => {
    expect(categoryCounts(library, NO_FILTERS)).toEqual([
      { category: "Communication", count: 1 },
      { category: "Support", count: 1 },
      { category: "Productivity", count: 2 },
      { category: "Other", count: 1 },
    ]);
    // choosing a category does not hide the others, but another filter does narrow them
    expect(categoryCounts(library, filters({ category: "Support", difficulty: "Easy" }))).toEqual([{ category: "Productivity", count: 2 }]);
  });

  it("groups a category-sorted list into runs", () => {
    const groups = groupByCategory(browse(library, filters({ sort: "category" })));
    expect(groups.map((g) => [g.category, g.apps.length])).toEqual([
      ["Communication", 1],
      ["Support", 1],
      ["Productivity", 2],
      ["Other", 1],
    ]);
  });
});

describe("URL state", () => {
  const get = (params: Record<string, string>) => (key: string) => params[key] ?? null;

  it("reads filters, ignoring anything unrecognised", () => {
    expect(parseFilters(get({ q: "sl", category: "crm-and-sales", type: "curated", difficulty: "Easy", approval: "yes", sort: "newest" }))).toEqual({
      q: "sl",
      category: "CRM & Sales",
      trust: "curated",
      difficulty: "Easy",
      approval: "yes",
      sort: "newest",
    });
    expect(parseFilters(get({ category: "x", type: "y", difficulty: "Impossible", approval: "maybe", sort: "random" }))).toEqual(NO_FILTERS);
    expect(parseFilters(get({ q: "a".repeat(500) })).q).toHaveLength(200);
  });

  it("writes only what differs from the default, and reads back what it wrote", () => {
    expect(filtersToSearch(NO_FILTERS)).toBe("");
    const f = filters({ q: "slack", category: "Developer Tools", difficulty: "Hard", sort: "category" });
    const search = filtersToSearch(f);
    expect(search).toBe("q=slack&category=developer-tools&difficulty=Hard&sort=category");
    const params = new URLSearchParams(search);
    expect(parseFilters((k) => params.get(k))).toEqual(f);
  });

  it("says when the list is narrowed (a different sort alone does not)", () => {
    expect(isFiltered(NO_FILTERS)).toBe(false);
    expect(isFiltered(filters({ sort: "newest" }))).toBe(false);
    expect(isFiltered(filters({ q: " " }))).toBe(false);
    expect(isFiltered(filters({ approval: "no" }))).toBe(true);
  });
});
