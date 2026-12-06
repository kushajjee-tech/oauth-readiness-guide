/**
 * Which domains count as "official" for an app (docs/TECHNICAL_DESIGN.md §5.2).
 *
 * The model never decides this. The set is built only from:
 *  - a curated guide's own list of official domains,
 *  - the website the user typed (their explicit statement of who the provider is),
 *  - or, for a name-only request, retrieved URLs whose registrable domain starts with
 *    exactly the app's name ("HubSpot" -> hubspot.com).
 * Any domain a model reports is ignored: this function never sees model output.
 */
import { baseDomain, hostMatchesDomain, isSharedHostingDomain, normalizeName } from "@/lib/utils";

export type OfficialDomainInput = {
  /** App name as the user typed it (or the first label of the website they gave). */
  appName: string;
  /** Domain taken from a website the user supplied, if any. */
  userDomain: string | null;
  /** `officialDomains` of the curated guide, when regenerating a curated app. */
  curatedDomains?: string[];
  /** URLs actually retrieved by search. */
  sourceUrls: string[];
};

/** The comparable forms of an app name: its first word and the whole name, letters and digits only. */
function nameCandidates(appName: string): string[] {
  const first = normalizeName(appName.trim().split(/\s+/)[0] ?? "");
  const whole = normalizeName(appName);
  const out = new Set<string>();
  if (first.length >= 3) out.add(first); // "go" must not match go.com
  if (whole.length >= 2) out.add(whole);
  return [...out];
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

/** The canonical official domains for this request. Empty means "none could be established". */
export function resolveOfficialDomains(input: OfficialDomainInput): string[] {
  const domains = new Set<string>();
  for (const d of input.curatedDomains ?? []) domains.add(d.toLowerCase());
  if (input.userDomain) domains.add(input.userDomain.toLowerCase());
  if (domains.size > 0) return [...domains].sort();

  // Name only: the label before the TLD must equal the name exactly (not "hub-spot", not "hubspot-fans").
  const candidates = nameCandidates(input.appName);
  for (const url of input.sourceUrls) {
    const host = hostOf(url);
    if (!host) continue;
    const base = baseDomain(host);
    if (isSharedHostingDomain(base)) continue; // hubspot.github.io says nothing about HubSpot
    if (candidates.includes(base.split(".")[0])) domains.add(base);
  }
  return [...domains].sort();
}

/** True if the URL's host is one of the domains or a subdomain of one. */
export function isOfficialUrl(url: string, officialDomains: string[]): boolean {
  const host = hostOf(url);
  return host !== null && officialDomains.some((d) => hostMatchesDomain(host, d));
}
