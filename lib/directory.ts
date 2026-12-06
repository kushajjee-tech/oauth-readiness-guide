import { APP_CATEGORIES, categoryFromSlug, categorySlug, type AppCategory } from "./categories";
import { searchApps, type SearchableApp } from "./utils";

/**
 * Browsing the library: filters, sorting and grouping for the home page. Pure functions over plain
 * data, so the same rules run on the server (to read the URL) and in the browser (to react to it).
 */

export type Difficulty = "Easy" | "Medium" | "Hard";
export type Approval = "no" | "conditional" | "yes" | "unknown";
export type Trust = "curated" | "generated";

export const SORT_OPTIONS = {
  name: "Name A–Z",
  "name-desc": "Name Z–A",
  newest: "Recently added",
  easiest: "Easiest first",
  category: "Group by category",
} as const;
export type SortKey = keyof typeof SORT_OPTIONS;
export const DEFAULT_SORT: SortKey = "name";

/** What the browsing controls need to know about one app, on top of what search needs. */
export type BrowsableApp = SearchableApp & {
  category: AppCategory;
  trust: Trust;
  difficulty: Difficulty | null;
  approval: Approval | null;
  /** When the guide was generated or last reviewed, for "Recently added". */
  sortDate: string | null;
};

export type Filters = {
  q: string;
  category: AppCategory | null;
  trust: Trust | null;
  difficulty: Difficulty | null;
  approval: Approval | null;
  sort: SortKey;
};

export const NO_FILTERS: Filters = { q: "", category: null, trust: null, difficulty: null, approval: null, sort: DEFAULT_SORT };

const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];
const APPROVALS: Approval[] = ["no", "conditional", "yes", "unknown"];
const TRUSTS: Trust[] = ["curated", "generated"];

const pick = <T extends string>(allowed: readonly T[], value: string | null | undefined): T | null =>
  allowed.find((a) => a === value) ?? null;

/** Filters from URL parameters. Anything unrecognised is ignored, so a stale or hand-edited link still loads. */
export function parseFilters(get: (key: string) => string | null | undefined): Filters {
  return {
    q: (get("q") ?? "").slice(0, 200),
    category: categoryFromSlug(get("category")),
    trust: pick(TRUSTS, get("type")),
    difficulty: pick(DIFFICULTIES, get("difficulty")),
    approval: pick(APPROVALS, get("approval")),
    sort: pick(Object.keys(SORT_OPTIONS) as SortKey[], get("sort")) ?? DEFAULT_SORT,
  };
}

/** The URL's query string for these filters, leaving out everything at its default. */
export function filtersToSearch(filters: Filters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q);
  if (filters.category) params.set("category", categorySlug(filters.category));
  if (filters.trust) params.set("type", filters.trust);
  if (filters.difficulty) params.set("difficulty", filters.difficulty);
  if (filters.approval) params.set("approval", filters.approval);
  if (filters.sort !== DEFAULT_SORT) params.set("sort", filters.sort);
  return params.toString();
}

/** True when anything other than the sort order narrows the list. */
export function isFiltered(filters: Filters): boolean {
  return Boolean(filters.q.trim() || filters.category || filters.trust || filters.difficulty || filters.approval);
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

const DIFFICULTY_RANK: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };

/** Category order: the list's own order, with "Other" last whatever its position. */
const categoryRank = (c: AppCategory) => (c === "Other" ? APP_CATEGORIES.length : APP_CATEGORIES.indexOf(c));

function sortApps<T extends BrowsableApp>(apps: T[], sort: SortKey): T[] {
  const list = [...apps];
  switch (sort) {
    case "name-desc":
      return list.sort((a, b) => byName(b, a));
    case "newest":
      return list.sort((a, b) => (b.sortDate ?? "").localeCompare(a.sortDate ?? "") || byName(a, b));
    case "easiest":
      return list.sort(
        (a, b) =>
          (a.difficulty ? DIFFICULTY_RANK[a.difficulty] : 9) - (b.difficulty ? DIFFICULTY_RANK[b.difficulty] : 9) || byName(a, b),
      );
    case "category":
      return list.sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || byName(a, b));
    default:
      return list.sort(byName);
  }
}

type Without = keyof Omit<Filters, "q" | "sort">;

/** Search, then every filter except `skip`, without sorting. */
function narrow<T extends BrowsableApp>(apps: T[], filters: Filters, skip?: Without): T[] {
  const found = filters.q.trim() ? searchApps(apps, filters.q) : apps;
  return found.filter(
    (app) =>
      (skip === "category" || !filters.category || app.category === filters.category) &&
      (skip === "trust" || !filters.trust || app.trust === filters.trust) &&
      (skip === "difficulty" || !filters.difficulty || app.difficulty === filters.difficulty) &&
      (skip === "approval" || !filters.approval || app.approval === filters.approval),
  );
}

/**
 * The apps to show: searched, filtered, then sorted. A search keeps its relevance order (best
 * match first) only when the sort is the default name sort, which is alphabetical by design, so
 * the order is always the one the sort control says.
 */
export function browse<T extends BrowsableApp>(apps: T[], filters: Filters): T[] {
  return sortApps(narrow(apps, filters), filters.sort);
}

/** How many apps each category would show, given every other filter. Zero-count categories are left out. */
export function categoryCounts<T extends BrowsableApp>(apps: T[], filters: Filters): { category: AppCategory; count: number }[] {
  const pool = narrow(apps, filters, "category");
  return APP_CATEGORIES.map((category) => ({ category, count: pool.filter((a) => a.category === category).length }))
    .filter((c) => c.count > 0)
    .sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
}

/** Consecutive runs of one category, for the grouped view. Expects apps already sorted by category. */
export function groupByCategory<T extends BrowsableApp>(apps: T[]): { category: AppCategory; apps: T[] }[] {
  const groups: { category: AppCategory; apps: T[] }[] = [];
  for (const app of apps) {
    const last = groups.at(-1);
    if (last && last.category === app.category) last.apps.push(app);
    else groups.push({ category: app.category, apps: [app] });
  }
  return groups;
}
