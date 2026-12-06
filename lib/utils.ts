/**
 * Small pure helpers shared by the server (curated matching) and the browser (directory
 * search). Nothing here imports guide data, so a client component can use it without
 * pulling the guide JSON into its bundle.
 */

/** True if `host` is `domain` or a subdomain of it ("api.slack.com" vs "slack.com"). */
export function hostMatchesDomain(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

/** Lowercase letters and digits only: "Google Drive" and "google-drive" both become "googledrive". */
export function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Hostname of something the user typed ("slack.com", "https://api.slack.com/x"), or null. */
export function extractHostname(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const host = new URL(withScheme).hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

/**
 * An app name for headings and cards. Names that are all lowercase (a typed website such as
 * "calendly.com", or a model's "calendly") become "Calendly"; a name with any capital letter is
 * kept exactly, since brands choose their own spelling.
 */
export function displayAppName(name: string): string {
  const value = name.trim();
  if (!value || value !== value.toLowerCase()) return value;
  const host = /^[a-z0-9.-]+\.[a-z]{2,}$/.test(value.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    ? extractHostname(value)
    : null;
  const base = host ? host.split(".")[0] : value;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** What the directory needs to know about an app to search it. */
export type SearchableApp = {
  slug: string;
  name: string;
  aliases: string[];
  matchDomains: string[];
};

/**
 * Directory search. An empty query returns every app. Otherwise an app matches when the
 * query is part of its name, slug or an alias (ignoring case and punctuation), or when
 * the query is a website on one of the app's match domains.
 */
export function searchApps<T extends SearchableApp>(apps: T[], query: string): T[] {
  if (!query.trim()) return apps;
  const name = normalizeName(query);
  const host = extractHostname(query);
  return apps.filter((app) => {
    const names = [app.name, app.slug, ...app.aliases].map(normalizeName);
    if (name && names.some((n) => n.includes(name))) return true;
    return host !== null && app.matchDomains.some((d) => hostMatchesDomain(host, d));
  });
}

/** "2026-12-05" or a full ISO timestamp, as "5 December 2026" (UTC, so server and browser agree). */
export function formatDate(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2026-12-05" or a full ISO timestamp, as "5 Dec 2026" (UTC), for compact meta lines. */
export function formatDateShort(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The site name of a URL without "www.", for compact source labels. */
export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The one box for search and generation (the home page), with the user's term pre-filled. */
export function generateHref(term?: string): string {
  const q = term?.trim();
  return q ? `/?q=${encodeURIComponent(q)}` : "/?generate=1";
}

/* -------------------------------------------------------------------------- */
/* Presentation helpers. Pure text handling; no guide data changes.           */
/* -------------------------------------------------------------------------- */

/** Levenshtein edit distance. Used only for the "Did you mean" suggestion on a tiny list. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * The app a mistyped search probably meant, or null. Compares letters and digits only,
 * case-insensitively, against each app's name, slug, aliases and domain names: a match is
 * a prefix, or an edit distance of at most 2 (at most 1 for very short queries, so a few
 * letters do not match everything).
 */
export function closeMatch<T extends SearchableApp>(apps: T[], query: string): T | null {
  const q = normalizeName(query);
  if (q.length < 2) return null;
  const allowed = q.length <= 4 ? 1 : 2;
  let best: { app: T; distance: number } | null = null;
  for (const app of apps) {
    const candidates = [app.name, app.slug, ...app.aliases, ...app.matchDomains.map((d) => d.split(".")[0])]
      .map(normalizeName)
      .filter(Boolean);
    for (const candidate of candidates) {
      const distance = candidate.startsWith(q) ? 0 : editDistance(q, candidate);
      if (distance <= allowed && (best === null || distance < best.distance)) best = { app, distance };
    }
  }
  return best?.app ?? null;
}

/** "Optional: submit to the Marketplace" -> { optional: true, title: "Submit to the Marketplace" }. */
export function splitOptionalTitle(title: string): { optional: boolean; title: string } {
  const match = /^optional\s*[:\-\u2013\u2014]\s*(\S.*)$/i.exec(title.trim());
  if (!match) return { optional: false, title };
  const rest = match[1];
  return { optional: true, title: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

const NOT_A_SENTENCE_END = new Set(["e.g", "i.e", "eg", "ie", "etc", "vs", "cf", "approx", "incl", "no", "fig", "st", "mr", "mrs", "ms", "dr", "inc", "ltd", "co"]);

/**
 * The first sentence of a paragraph, and the rest. A split is made only when it is safe:
 * a full stop (or ! or ?) followed by a space and a capital letter or digit, not after an
 * abbreviation such as "e.g.", a list number, or a web address, and with brackets and
 * quotes balanced. If no safe split exists the whole text is the first sentence.
 */
export function splitFirstSentence(text: string): { first: string; rest: string | null } {
  const t = text.trim();
  const ends = /[.!?]["')\]]*\s+(?=["'(\[]?[A-Z0-9])/g;
  for (let m = ends.exec(t); m !== null; m = ends.exec(t)) {
    const before = t.slice(0, m.index);
    const token = (before.split(/\s/).pop() ?? "").replace(/^["'(\[]+/, "").toLowerCase();
    const candidate = t.slice(0, m.index + m[0].trimEnd().length);
    const looksLikeAddress = token.includes("/") || /[a-z0-9]\.[a-z]/.test(token);
    const balanced =
      (candidate.match(/\(/g) ?? []).length === (candidate.match(/\)/g) ?? []).length &&
      (candidate.match(/`/g) ?? []).length % 2 === 0 &&
      (candidate.match(/"/g) ?? []).length % 2 === 0;
    if (NOT_A_SENTENCE_END.has(token) || /^\d+$/.test(token) || looksLikeAddress || !balanced || candidate.length < 15) continue;
    const rest = t.slice(candidate.length).trim();
    return { first: candidate, rest: rest || null };
  }
  return { first: t, rest: null };
}

/* -------------------------------------------------------------------------- */
/* Domains                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Second-level labels that sit under a two-letter country code ("co.uk", "com.au").
 * Without them the "last two labels" rule would treat every *.co.uk site as one domain.
 * This is a small stand-in for the Public Suffix List, which the design avoids.
 */
const SECOND_LEVEL_LABELS = new Set(["co", "com", "org", "net", "gov", "edu", "ac", "ne", "or", "go"]);

/**
 * Hosts where anyone can publish a site. A page on one of these says nothing about who
 * runs the app, so they are never treated as an official domain for a whole provider.
 */
const SHARED_HOSTING_DOMAINS = new Set([
  "github.io",
  "githubusercontent.com",
  "gitlab.io",
  "readme.io",
  "readthedocs.io",
  "gitbook.io",
  "notion.site",
  "medium.com",
  "substack.com",
  "wordpress.com",
  "blogspot.com",
  "wixsite.com",
  "webflow.io",
  "hashnode.dev",
  "dev.to",
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "workers.dev",
  "herokuapp.com",
  "onrender.com",
  "fly.dev",
  "glitch.me",
  "surge.sh",
  "web.app",
  "firebaseapp.com",
  "appspot.com",
  "azurewebsites.net",
  "cloudfront.net",
  "amazonaws.com",
]);

/**
 * The registrable part of a hostname: the last two labels ("developers.hubspot.com" ->
 * "hubspot.com"), or three under a country code ("docs.bbc.co.uk" -> "bbc.co.uk").
 */
export function baseDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  if (labels.length <= 2) return labels.join(".");
  const tld = labels[labels.length - 1];
  const second = labels[labels.length - 2];
  const take = tld.length === 2 && SECOND_LEVEL_LABELS.has(second) ? 3 : 2;
  return labels.slice(-take).join(".");
}

/** True if the base domain is a place anyone can publish on (github.io, readme.io, ...). */
export function isSharedHostingDomain(base: string): boolean {
  return SHARED_HOSTING_DOMAINS.has(base.toLowerCase());
}

/* -------------------------------------------------------------------------- */
/* App input                                                                  */
/* -------------------------------------------------------------------------- */

export const INPUT_MIN_LENGTH = 2;
export const INPUT_MAX_LENGTH = 100;

/** What the user asked for, after validation. */
export type ParsedAppInput = {
  /** The cleaned text the user typed (trimmed, single spaces). Stored with the guide. */
  raw: string;
  /** The app name used for research and matching. For a website: its first domain label. */
  name: string;
  kind: "name" | "website";
  /** For a website: the domain taken as official (the user's own statement). */
  domain: string | null;
  /** For a website: "https://<host>" without "www.". */
  website: string | null;
  /** The app name exactly as the user typed it, when they typed one. Shown as the guide's name. */
  typedName: string | null;
};

export type ParseAppInputResult =
  | { ok: true; value: ParsedAppInput }
  | { ok: false; message: string };

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HOST_LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const TLD = /^([a-z]{2,24}|xn--[a-z0-9-]{2,59})$/;
const NAME_CHARS = /^[\p{L}\p{N} .,&+'’()_-]+$/u;
const INVALID_WEBSITE =
  "That doesn't look like a valid website. Try an app name like “Notion” or a domain like notion.so.";

/**
 * Validate and normalise what the user typed: an app name ("Notion") or a website
 * ("notion.so", "https://www.notion.so/x"). Runs in the browser (instant feedback) and
 * on the server (the real check). Nothing here touches the network.
 */
export function parseAppInput(input: string): ParseAppInputResult {
  const fail = (message: string): ParseAppInputResult => ({ ok: false, message });

  if (/[\u0000-\u001f\u007f]/.test(input.trim())) return fail("Use plain text on a single line.");
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return fail("Enter an app name or website.");
  if (raw.length < INPUT_MIN_LENGTH) return fail(`Enter at least ${INPUT_MIN_LENGTH} characters.`);
  if (raw.length > INPUT_MAX_LENGTH) return fail(`Keep it under ${INPUT_MAX_LENGTH} characters.`);

  const hasScheme = SCHEME.test(raw);
  const looksLikeWebsite = hasScheme || (!raw.includes(" ") && raw.includes("."));

  if (!looksLikeWebsite) {
    if (!/[\p{L}\p{N}]/u.test(raw)) return fail("Use letters or numbers in the app name.");
    if (!NAME_CHARS.test(raw)) return fail("Use letters, numbers and basic punctuation only.");
    return { ok: true, value: { raw, name: raw, kind: "name", domain: null, website: null, typedName: raw } };
  }

  if (hasScheme && !/^https?:\/\//i.test(raw)) return fail("Only http and https websites are supported.");
  let url: URL;
  try {
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    return fail(INVALID_WEBSITE);
  }
  if (url.username || url.password) return fail("Remove the username or password from the web address.");

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (host.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host === "localhost") {
    return fail("Enter a public website, not an IP address or localhost.");
  }
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => HOST_LABEL.test(l)) || !TLD.test(labels[labels.length - 1])) {
    return fail(INVALID_WEBSITE);
  }
  const base = baseDomain(host);
  if (labels.length === 2 && SECOND_LEVEL_LABELS.has(labels[0]) && labels[1].length === 2) {
    return fail("That is a shared domain ending, not a website.");
  }

  // On a shared host (acme.github.io) only that one site is the user's, not the whole host.
  const domain = isSharedHostingDomain(base) ? host : base;
  return {
    ok: true,
    value: { raw, name: domain.split(".")[0], kind: "website", domain, website: `https://${host}`, typedName: null },
  };
}

export type ParseGenerateInputResult =
  | { ok: true; value: ParsedAppInput }
  | { ok: false; field: "name" | "website"; message: string };

/**
 * Validates what the generate form sends: an app name (required) and an optional official
 * website. Used by the form (instant feedback, with the field to blame) and by the server
 * (the real check). With both given, the typed name is kept as the app's name and the
 * website supplies the official domain. With only a name, or only a website in the first
 * field, it behaves as before.
 */
export function parseGenerateInput(name: string, website?: string | null): ParseGenerateInputResult {
  const typedName = name.trim();
  const typedWebsite = (website ?? "").trim();
  if (!typedName) return { ok: false, field: "name", message: "Enter the app name." };

  if (!typedWebsite) {
    const parsed = parseAppInput(typedName);
    return parsed.ok ? { ok: true, value: parsed.value } : { ok: false, field: "name", message: parsed.message };
  }

  const site = parseAppInput(typedWebsite);
  if (!site.ok) return { ok: false, field: "website", message: site.message };
  if (site.value.kind !== "website") {
    return { ok: false, field: "website", message: "Enter a domain like notion.so, or leave this blank." };
  }
  const app = parseAppInput(typedName);
  if (!app.ok) return { ok: false, field: "name", message: app.message };
  if (app.value.kind !== "name") {
    return { ok: false, field: "name", message: "Enter the app's name, for example Notion. The website goes in the field below." };
  }
  return {
    ok: true,
    value: { ...site.value, raw: app.value.raw, name: app.value.raw, typedName: app.value.raw },
  };
}
