/**
 * What an app mainly does, for browsing the library. A fixed list keeps the filter short however
 * many guides there are; the model picks one, and "Other" is the fallback.
 */
export const APP_CATEGORIES = [
  "Communication",
  "CRM & Sales",
  "Marketing",
  "Support",
  "Productivity",
  "Storage & Files",
  "Developer Tools",
  "Finance",
  "HR",
  "Analytics",
  "Design & Media",
  "E-commerce",
  "Other",
] as const;
export type AppCategory = (typeof APP_CATEGORIES)[number];

/** A category's URL form: "CRM & Sales" becomes "crm-and-sales". */
export function categorySlug(category: AppCategory): string {
  return category
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The category a URL value names, or null for anything else. */
export function categoryFromSlug(value: string | null | undefined): AppCategory | null {
  return APP_CATEGORIES.find((c) => categorySlug(c) === value) ?? null;
}
