/**
 * Curated guide library: loads, validates and matches the hand-written guides in
 * content/guides/*.json (docs/TECHNICAL_DESIGN.md §3.6, MVP_SCOPE P0-8 and P0-18).
 *
 * Guides are imported statically (not read from disk at runtime) so they are bundled
 * with the app on Vercel. To add a guide: add its JSON file and one entry to
 * `DEFINITIONS` below. Every guide is validated when this module loads, so a bad guide
 * fails the build or the first request loudly instead of rendering broken.
 */
import googleDrive from "@/content/guides/google-drive.json";
import hubspot from "@/content/guides/hubspot.json";
import slack from "@/content/guides/slack.json";
import { curatedGuideIssues, guideSchema, type Guide } from "@/lib/guide-schema";
import { extractHostname, hostMatchesDomain, normalizeName } from "@/lib/utils";

export { hostMatchesDomain };

export type CuratedDefinition = {
  /** URL slug: /guides/<slug>. Lowercase letters, digits and hyphens. */
  slug: string;
  /** Extra names people may type, e.g. "gdrive". The app name and slug always match. */
  aliases?: string[];
  /**
   * Hostnames (and their subdomains) that identify this app when a user types a website.
   * Defaults to the guide's `officialDomains`. Set it when those are broader than the app:
   * Google's docs live on google.com, but only drive.google.com is Google Drive.
   */
  matchDomains?: string[];
  /** Raw JSON content of the guide file. */
  data: unknown;
};

export type CuratedEntry = {
  slug: string;
  aliases: string[];
  /** Domains that identify the app by website; each is on one of the guide's official domains. */
  matchDomains: string[];
  guide: Guide;
};

export class CuratedGuideError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CuratedGuideError";
  }
}

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/* -------------------------------------------------------------------------- */
/* Domain and name helpers                                                     */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Validate one curated guide. Beyond `guideSchema` it checks the rules that only apply
 * to hand-written guides: it must be curated, not mock, and each source's `isOfficial`
 * flag must agree with the guide's `officialDomains` (so a mislabelled source cannot
 * make a claim look Verified).
 */
export function parseCuratedGuide(slug: string, data: unknown): Guide {
  if (!SLUG_PATTERN.test(slug)) {
    throw new CuratedGuideError(
      `Invalid curated slug "${slug}": use lowercase letters, digits and hyphens.`,
    );
  }
  if (data === undefined || data === null) {
    throw new CuratedGuideError(`Curated guide "${slug}" has no data.`);
  }

  const result = guideSchema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new CuratedGuideError(`Curated guide "${slug}" is invalid: ${details}`);
  }
  const curatedIssues = curatedGuideIssues(result.data);
  if (curatedIssues.length > 0) {
    throw new CuratedGuideError(`Curated guide "${slug}" is invalid: ${curatedIssues.join("; ")}`);
  }
  const guide = result.data;

  if (guide.kind !== "curated") {
    throw new CuratedGuideError(`Curated guide "${slug}" must have kind "curated".`);
  }
  if (guide.meta.mock) {
    throw new CuratedGuideError(`Curated guide "${slug}" must not be marked as mock.`);
  }
  if (guide.app.officialDomains.length === 0) {
    throw new CuratedGuideError(`Curated guide "${slug}" must list at least one official domain.`);
  }

  for (const source of guide.sources) {
    const host = new URL(source.url).hostname;
    const onOfficialDomain = guide.app.officialDomains.some((d) => hostMatchesDomain(host, d));
    if (source.isOfficial !== onOfficialDomain) {
      throw new CuratedGuideError(
        `Curated guide "${slug}": source ${source.id} (${host}) is marked isOfficial=${source.isOfficial} ` +
          `but ${onOfficialDomain ? "is" : "is not"} on the guide's official domains.`,
      );
    }
  }

  return guide;
}

/* -------------------------------------------------------------------------- */
/* Library                                                                     */
/* -------------------------------------------------------------------------- */

/** Validate every definition up front and return lookup functions. Reused by tests. */
export function createCuratedLibrary(definitions: CuratedDefinition[]) {
  const entries: CuratedEntry[] = [];
  const seen = new Set<string>();

  for (const definition of definitions) {
    if (seen.has(definition.slug)) {
      throw new CuratedGuideError(`Duplicate curated slug "${definition.slug}".`);
    }
    seen.add(definition.slug);
    const guide = parseCuratedGuide(definition.slug, definition.data);
    const matchDomains = (definition.matchDomains ?? guide.app.officialDomains).map((d) =>
      d.toLowerCase(),
    );
    for (const domain of matchDomains) {
      if (!guide.app.officialDomains.some((official) => hostMatchesDomain(domain, official))) {
        throw new CuratedGuideError(
          `Curated guide "${definition.slug}": matchDomain "${domain}" is not on the guide's official domains.`,
        );
      }
    }
    entries.push({ slug: definition.slug, aliases: definition.aliases ?? [], matchDomains, guide });
  }

  return {
    /** All curated guides, in definition order. */
    list(): CuratedEntry[] {
      return entries;
    },

    /** The guide for a slug, or null if there is none. */
    get(slug: string): CuratedEntry | null {
      return entries.find((e) => e.slug === slug) ?? null;
    },

    /**
     * Slug of the curated app the input refers to, or null. Matches (exactly, ignoring
     * case and punctuation) the app name, slug or an alias, or a website whose hostname
     * is one of the app's match domains (its official domains unless narrowed) or a subdomain of one.
     */
    match(input: string): string | null {
      const name = normalizeName(input);
      const host = extractHostname(input);
      for (const entry of entries) {
        const names = [entry.guide.app.name, entry.slug, ...entry.aliases].map(normalizeName);
        if (name && names.includes(name)) return entry.slug;
        if (host && entry.matchDomains.some((d) => hostMatchesDomain(host, d))) {
          return entry.slug;
        }
      }
      return null;
    },
  };
}

/* -------------------------------------------------------------------------- */
/* The app's curated guides                                                    */
/* -------------------------------------------------------------------------- */

const DEFINITIONS: CuratedDefinition[] = [
  { slug: "slack", data: slack },
  {
    slug: "google-drive",
    aliases: ["gdrive", "drive", "google drive api", "drive api"],
    // google.com is official for citing Google's docs, but only drive.google.com is this app.
    matchDomains: ["drive.google.com"],
    data: googleDrive,
  },
  { slug: "hubspot", aliases: ["hubspot crm"], data: hubspot },
];

const library = createCuratedLibrary(DEFINITIONS);

export const listCuratedGuides = library.list;
export const getCuratedGuide = library.get;
export const matchCuratedApp = library.match;
