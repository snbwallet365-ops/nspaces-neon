// @ts-nocheck
/**
 * In-built visa toolkit.
 *
 * Deterministic helpers an agent or a human can call without a network:
 *   - passportCheck: validity window against a travel date and a destination rule
 *   - documentChecklist: required documents by destination and visa purpose
 *   - fundsCheck: whether a bank balance covers a stay, with a plain reason
 *   - travelWindow: Schengen 90/180 day counter from a list of past stays
 *
 * Rules here are general planning guidance. They are not a legal opinion and
 * every output tells the reader to confirm against the official source.
 */

export type Purpose = "tourist" | "business" | "student" | "work" | "family" | "medical" | "transit";

export interface RuleSet {
  region: string;
  /** months the passport must remain valid after the intended departure date */
  passportMonthsAfterDeparture: number;
  /** minimum blank pages commonly required */
  blankPages: number;
  /** rough daily cost used for a funds estimate, in USD, planning figure only */
  dailyFundsUsd: number;
  official: string;
}

export const RULES: Record<string, RuleSet> = {
  schengen: { region: "Schengen area", passportMonthsAfterDeparture: 3, blankPages: 2, dailyFundsUsd: 100, official: "https://visa.vfsglobal.com / the consulate of your main destination" },
  uk: { region: "United Kingdom", passportMonthsAfterDeparture: 0, blankPages: 1, dailyFundsUsd: 130, official: "https://www.gov.uk/standard-visitor" },
  usa: { region: "United States", passportMonthsAfterDeparture: 6, blankPages: 1, dailyFundsUsd: 150, official: "https://travel.state.gov" },
  canada: { region: "Canada", passportMonthsAfterDeparture: 0, blankPages: 1, dailyFundsUsd: 100, official: "https://www.canada.ca/en/immigration-refugees-citizenship.html" },
  australia: { region: "Australia", passportMonthsAfterDeparture: 0, blankPages: 1, dailyFundsUsd: 120, official: "https://immi.homeaffairs.gov.au" },
  uae: { region: "United Arab Emirates", passportMonthsAfterDeparture: 6, blankPages: 2, dailyFundsUsd: 90, official: "https://icp.gov.ae" },
  saudi: { region: "Saudi Arabia", passportMonthsAfterDeparture: 6, blankPages: 2, dailyFundsUsd: 80, official: "https://visa.mofa.gov.sa" },
  malaysia: { region: "Malaysia", passportMonthsAfterDeparture: 6, blankPages: 2, dailyFundsUsd: 60, official: "https://www.imi.gov.my" },
  singapore: { region: "Singapore", passportMonthsAfterDeparture: 6, blankPages: 1, dailyFundsUsd: 110, official: "https://www.ica.gov.sg" },
  japan: { region: "Japan", passportMonthsAfterDeparture: 0, blankPages: 2, dailyFundsUsd: 100, official: "https://www.mofa.go.jp" },
  turkey: { region: "Turkey", passportMonthsAfterDeparture: 5, blankPages: 2, dailyFundsUsd: 70, official: "https://www.evisa.gov.tr" },
  qatar: { region: "Qatar", passportMonthsAfterDeparture: 6, blankPages: 2, dailyFundsUsd: 90, official: "https://hayya.qatar.qa" },
};

const ALIASES: Record<string, string> = {
  germany: "schengen", france: "schengen", italy: "schengen", spain: "schengen", netherlands: "schengen", sweden: "schengen", austria: "schengen", greece: "schengen", portugal: "schengen", poland: "schengen", norway: "schengen", switzerland: "schengen", finland: "schengen", denmark: "schengen", belgium: "schengen",
  "united kingdom": "uk", england: "uk", britain: "uk", "great britain": "uk",
  "united states": "usa", us: "usa", america: "usa",
  "united arab emirates": "uae", dubai: "uae", "abu dhabi": "uae",
  "saudi arabia": "saudi", ksa: "saudi",
};

export function ruleFor(destination: string): RuleSet | null {
  const k = destination.trim().toLowerCase();
  if (RULES[k]) return RULES[k];
  if (ALIASES[k]) return RULES[ALIASES[k]];
  const hit = Object.keys(ALIASES).find((a) => k.includes(a));
  if (hit) return RULES[ALIASES[hit]];
  const direct = Object.keys(RULES).find((r) => k.includes(r));
  return direct ? RULES[direct] : null;
}

function parseDate(s: string): Date | null {
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function addMonths(d: Date, m: number): Date {
  const x = new Date(d.getTime());
  x.setMonth(x.getMonth() + m);
  return x;
}

export interface PassportCheck {
  ok: boolean;
  level: "pass" | "warn" | "fail" | "unknown";
  message: string;
  needsRenewalBefore?: string;
  official?: string;
}

export function passportCheck(input: { destination: string; expiry: string; departure: string; blankPages?: number }): PassportCheck {
  const rule = ruleFor(input.destination);
  const exp = parseDate(input.expiry);
  const dep = parseDate(input.departure);
  if (!exp || !dep) return { ok: false, level: "unknown", message: "Enter the passport expiry and the departure date as YYYY-MM-DD." };
  if (!rule) return { ok: false, level: "unknown", message: `No built-in rule for "${input.destination}". Check the embassy site for passport validity.` };

  const need = addMonths(dep, rule.passportMonthsAfterDeparture);
  const issues: string[] = [];
  if (exp.getTime() < dep.getTime()) issues.push("The passport expires before you leave.");
  else if (exp.getTime() < need.getTime()) issues.push(`${rule.region} expects ${rule.passportMonthsAfterDeparture} months of validity after departure. Yours ends ${exp.toISOString().slice(0, 10)}, you need ${need.toISOString().slice(0, 10)} or later.`);
  if (typeof input.blankPages === "number" && input.blankPages < rule.blankPages) issues.push(`${rule.region} usually wants ${rule.blankPages} blank pages, you have ${input.blankPages}.`);

  if (issues.length) {
    const hard = exp.getTime() < need.getTime();
    return { ok: false, level: hard ? "fail" : "warn", message: issues.join(" "), needsRenewalBefore: hard ? dep.toISOString().slice(0, 10) : undefined, official: rule.official };
  }
  return { ok: true, level: "pass", message: `Passport meets the ${rule.region} validity rule for this trip.`, official: rule.official };
}

export interface DocItem { name: string; why: string; critical?: boolean }

const BASE: DocItem[] = [
  { name: "Passport (bio page + all stamped pages)", why: "Identity and travel history.", critical: true },
  { name: "Completed visa application form", why: "Signed and dated, answers must match every other document.", critical: true },
  { name: "Recent passport photos", why: "White background, size per the embassy.", critical: true },
  { name: "Proof of accommodation", why: "Hotel booking or host address for the whole stay." },
  { name: "Round-trip flight reservation", why: "Shows entry and exit dates." },
  { name: "Bank statements (last 6 months)", why: "Shows funds and a normal account pattern.", critical: true },
  { name: "Bank solvency or balance certificate", why: "Bank letter on the account holder's balance." },
  { name: "Travel medical insurance", why: "Required for Schengen, strongly advised elsewhere." },
];

const BY_PURPOSE: Record<Purpose, DocItem[]> = {
  tourist: [{ name: "Day-by-day travel itinerary", why: "Makes the purpose of travel concrete." }, { name: "Employment letter / NOC with leave dates", why: "Ties to home country.", critical: true }, { name: "Trade licence or business registration (if self-employed)", why: "Proves source of income." }, { name: "Income tax return and TIN certificate", why: "Declared, legitimate income." }],
  business: [{ name: "Invitation letter from the host company", why: "Names the meeting, dates and who pays.", critical: true }, { name: "Your company letter and trade licence", why: "Shows who you represent." }, { name: "Company bank statement", why: "Business funds." }],
  student: [{ name: "Offer or admission letter", why: "Core of the application.", critical: true }, { name: "Academic certificates and transcripts", why: "Prior study record." }, { name: "Language test result (IELTS / PTE / TOEFL)", why: "Where the course requires it." }, { name: "Tuition payment receipt", why: "Commitment to the course." }, { name: "Sponsor bank statement and affidavit of support", why: "Source of funds when sponsored." }],
  work: [{ name: "Signed employment contract or job offer", why: "Core of the application.", critical: true }, { name: "Work permit or labour approval from the employer", why: "Destination often requires it before the visa." }, { name: "Educational and experience certificates", why: "Matches the job requirements." }, { name: "Police clearance certificate", why: "Usually required for long stays." }, { name: "Medical fitness report", why: "Requested by many destinations for work visas." }],
  family: [{ name: "Invitation letter from the family member", why: "Names relationship, dates and address.", critical: true }, { name: "Proof of relationship (birth or marriage certificate)", why: "Attested copies." }, { name: "Host's passport or residence permit copy", why: "Shows their status." }, { name: "Host's income proof", why: "If the host is sponsoring." }],
  medical: [{ name: "Letter from the treating hospital abroad", why: "Names the treatment and dates.", critical: true }, { name: "Medical reports from the local doctor", why: "Shows the need." }, { name: "Proof of funds for treatment", why: "Cost estimate and payment ability." }],
  transit: [{ name: "Onward ticket and visa for the final destination", why: "Shows you are only passing through.", critical: true }],
};

export interface Checklist {
  destination: string;
  purpose: Purpose;
  items: DocItem[];
  notes: string[];
  official?: string;
}

export function documentChecklist(input: { destination: string; purpose: Purpose; selfEmployed?: boolean; minor?: boolean }): Checklist {
  const rule = ruleFor(input.destination);
  const items: DocItem[] = [...BASE, ...(BY_PURPOSE[input.purpose] ?? [])];
  const notes: string[] = [];
  if (input.selfEmployed) notes.push("Self-employed: lead with trade licence, tax return and 12 months of business statements instead of an employment letter.");
  if (input.minor) {
    items.push({ name: "Parental consent letter and parents' ID copies", why: "Required for travellers under 18.", critical: true });
    items.push({ name: "Birth certificate (attested)", why: "Proves parentage." });
  }
  if (rule?.region === "Schengen area") notes.push("Schengen: insurance must cover at least EUR 30,000 and every Schengen state.");
  if (rule?.region === "United States") notes.push("USA: the interview carries most of the weight. Bring proof of ties to Bangladesh.");
  if (rule?.region === "United Kingdom") notes.push("UK: explain the source of any large deposit in the last 3 months.");
  notes.push("Use clear scans, one PDF per document, and keep names identical to the passport spelling.");
  notes.push("Confirm the final list with the official source before submitting. Requirements change.");
  const seen = new Set<string>();
  const unique = items.filter((i) => (seen.has(i.name) ? false : (seen.add(i.name), true)));
  return { destination: rule?.region ?? input.destination, purpose: input.purpose, items: unique, notes, official: rule?.official };
}

export interface FundsCheck {
  ok: boolean;
  required: number;
  have: number;
  gap: number;
  message: string;
}

export function fundsCheck(input: { destination: string; days: number; balanceUsd: number; travellers?: number }): FundsCheck {
  const rule = ruleFor(input.destination);
  const perDay = rule?.dailyFundsUsd ?? 100;
  const people = Math.max(1, input.travellers ?? 1);
  const days = Math.max(1, Math.round(input.days));
  const required = Math.round(perDay * days * people);
  const have = Math.max(0, Math.round(input.balanceUsd));
  const gap = Math.max(0, required - have);
  const ok = gap === 0;
  return {
    ok,
    required,
    have,
    gap,
    message: ok
      ? `Balance covers the planning estimate of USD ${required} (${people} traveller${people > 1 ? "s" : ""}, ${days} days at USD ${perDay}/day). Officers also look at the history, not only the balance.`
      : `Short by about USD ${gap}. Planning estimate is USD ${required}, balance is USD ${have}. Do not deposit a lump sum right before applying, show a steady 6-month pattern or add a sponsor with an affidavit.`,
  };
}

export interface Stay { entry: string; exit: string }

export interface WindowResult {
  usedDays: number;
  remaining: number;
  ok: boolean;
  windowStart: string;
  windowEnd: string;
  message: string;
}

/** Schengen 90 days in any rolling 180-day window, counted back from a reference date. */
export function schengenWindow(stays: Stay[], reference: string): WindowResult {
  const ref = parseDate(reference) ?? new Date();
  const end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const start = new Date(end.getTime());
  start.setDate(start.getDate() - 179);
  let used = 0;
  for (const s of stays) {
    const a = parseDate(s.entry);
    const b = parseDate(s.exit);
    if (!a || !b || b < a) continue;
    const from = a < start ? start : a;
    const to = b > end ? end : b;
    if (to >= from) used += Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
  }
  const remaining = Math.max(0, 90 - used);
  return {
    usedDays: used,
    remaining,
    ok: used <= 90,
    windowStart: start.toISOString().slice(0, 10),
    windowEnd: end.toISOString().slice(0, 10),
    message: used > 90 ? `Over the limit by ${used - 90} days in the 180 days to ${end.toISOString().slice(0, 10)}.` : `${used} of 90 days used, ${remaining} left in the 180 days to ${end.toISOString().slice(0, 10)}.`,
  };
}

export const TOOLKIT_SKILLS = [
  { id: "passport-check", name: "Passport validity check", what: "Checks expiry and blank pages against the destination rule for a travel date." },
  { id: "doc-checklist", name: "Document checklist", what: "Builds the required document list by destination and purpose, with the critical items flagged." },
  { id: "funds-check", name: "Funds check", what: "Compares a bank balance to a planning estimate for the stay and says what is missing." },
  { id: "schengen-90-180", name: "Schengen 90/180 counter", what: "Counts days used in the rolling 180-day window from past stays." },
];
