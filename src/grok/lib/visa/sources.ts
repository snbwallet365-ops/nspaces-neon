/**
 * Official source registry.
 *
 * Every visa claim this application makes must point at a government page and
 * carry the moment it was checked. Nothing here is a scraped copy of the page:
 * it stores the URL, the expected title and when a human last confirmed it.
 * `verifySources()` re-checks the live pages at runtime and records the result.
 */

export interface OfficialSource {
  id: string;
  country: string;
  authority: string;
  title: string;
  url: string;
  /** ISO date the page was last confirmed by a human or a successful runtime check. */
  checkedAt: string;
  /** What this page is authoritative for. */
  covers: string;
  /** Text the live page must contain, because some pages ship no <title>. */
  marker?: string;
}

export const SOURCES: OfficialSource[] = [
  {
    id: "au-home-affairs-visitor",
    country: "Australia",
    authority: "Department of Home Affairs",
    title: "Visitor visas (subclass 600, 601, 651)",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/visitor-600",
    checkedAt: "2026-11-24",
    covers: "Visitor visa subclasses, eligible passports, stay periods and fees",
    marker: "subclass 600",
  },
  {
    id: "au-evisitor-651",
    country: "Australia",
    authority: "Department of Home Affairs",
    title: "eVisitor (subclass 651)",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/evisitor-651",
    checkedAt: "2026-11-24",
    covers: "European passport holders, free eVisitor applications",
    marker: "651",
  },
  {
    id: "au-eta-601",
    country: "Australia",
    authority: "Department of Home Affairs",
    title: "Electronic Travel Authority (subclass 601)",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/electronic-travel-authority-601",
    checkedAt: "2026-11-24",
    covers: "ETA-eligible passports and the official Australian ETA app",
    marker: "601",
  },
  {
    id: "au-eta-app",
    country: "Australia",
    authority: "Department of Home Affairs",
    title: "Australian ETA app",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/electronic-travel-authority-601",
    checkedAt: "2026-11-24",
    covers: "The only official channel for ETA applications",
    marker: "601",
  },
  {
    id: "sg-ica-visa",
    country: "Singapore",
    authority: "Immigration & Checkpoints Authority",
    title: "Visa requirements and authorised visa agents",
    url: "https://www.ica.gov.sg/enter-transit-depart/entering-singapore/visa_requirements",
    checkedAt: "2026-11-24",
    covers: "Visa-required nationalities, authorised agents, submission process",
    marker: "Visa",
  },
];

export const sourcesFor = (country: string) =>
  SOURCES.filter((s) => s.country.toLowerCase() === country.toLowerCase());

export const sourceById = (id: string) => SOURCES.find((s) => s.id === id);

/** True when a source has not been re-confirmed for longer than `days`. */
export function isStale(source: OfficialSource, days = 30, now = new Date()): boolean {
  const then = new Date(`${source.checkedAt}T00:00:00Z`).getTime();
  if (Number.isNaN(then)) return true;
  return now.getTime() - then > days * 24 * 60 * 60 * 1000;
}
