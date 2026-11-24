/**
 * PDF document agent.
 *
 * Rule: this module writes drafts, checklists, indexes, itineraries and support
 * statements from verified facts only. It refuses to produce anything that
 * imitates evidence: bank statements, payslips, tax records, employment letters,
 * NOCs, invitation letters, hotel or flight confirmations, insurance, civil
 * records, police clearances, certificates, signatures, stamps.
 *
 * Anything the applicant or a third party must supply is labelled REQUIRED.
 */
import type { EligibilityResult } from "./eligibility";
import { evidencePlan, type CountryModule } from "./knowledge";
import type { CaseFacts } from "./orchestrator";

export const REQUIRED_LABEL = "REQUIRED - CLIENT / ISSUER MUST PROVIDE";

/** Document types this application is not allowed to generate. */
export const FORBIDDEN_DOCUMENTS = [
  "bank statement", "payslip", "salary slip", "tax return", "tax record",
  "employment letter", "experience letter", "noc", "no objection certificate",
  "invitation letter", "hotel booking", "flight ticket", "flight reservation",
  "travel insurance", "birth certificate", "marriage certificate",
  "police clearance", "police certificate", "affidavit", "power of attorney",
  "government certificate", "visa grant", "approval letter", "stamp", "signature",
];

export const DRAFTABLE_DOCUMENTS = [
  "document checklist", "document index", "cover letter", "support statement",
  "travel itinerary", "application summary", "request letter", "quality control report",
];

export function isForbidden(request: string): string | null {
  const q = request.toLowerCase();
  const hit = FORBIDDEN_DOCUMENTS.find((f) => q.includes(f));
  return hit ?? null;
}

export interface VerifiedFacts {
  applicantName?: string;
  passport?: string;
  purpose?: string;
  travelDates?: string;
  funds?: string;
  employment?: string;
  accommodation?: string;
  notes?: string[];
}

export interface DraftResult {
  ok: boolean;
  title: string;
  markdown: string;
  refused?: string;
}

const bullet = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/** Builds the cover sheet: who is applying, for what, and which source was used. */
export function coverSheet(facts: CaseFacts, eligibility: EligibilityResult | null, module: CountryModule): DraftResult {
  const plan = evidencePlan(module);
  const lines: string[] = [];
  lines.push(`# Visa application file - ${module.country}`);
  lines.push("");
  lines.push(`Case: ${facts.caseId}`);
  lines.push(`Passport: ${facts.passport || "not recorded"}`);
  lines.push(`Purpose of stay: ${facts.purpose ?? "Tourism"}`);
  if (eligibility) {
    lines.push(`Assessed route: ${eligibility.visaName}`);
    lines.push(`Application channel: ${eligibility.channel}`);
    lines.push("");
    lines.push("## How this application is lodged");
    lines.push(bullet(eligibility.howToApply));
    lines.push("");
    lines.push("## Confirm before advising");
    lines.push(bullet(eligibility.verify));
  }
  lines.push("");
  lines.push("## Official sources");
  lines.push(bullet(module.sources.map((s) => `${s.authority}: ${s.title} - ${s.url} (checked ${s.checkedAt})`)));
  lines.push("");
  lines.push("## Documents the client or issuer must provide");
  lines.push(bullet(plan.required.map((e) => `${e.label} - ${REQUIRED_LABEL}`)));
  lines.push("");
  lines.push("## Drafts this office prepares");
  lines.push(bullet(plan.drafts.map((e) => e.label)));
  lines.push("");
  lines.push("_This file is a preparation aid. It is not an application, not an approval, and not legal advice._");

  return { ok: true, title: `${facts.caseId} file cover`, markdown: lines.join("\n") };
}

/** Index of what is present and what is outstanding. Nothing is invented. */
export function documentIndex(facts: CaseFacts, module: CountryModule): DraftResult {
  const plan = evidencePlan(module);
  const rows = plan.required.map((e) => {
    const have = facts.supplied.includes(e.id);
    return `${have ? "RECEIVED" : REQUIRED_LABEL} - ${e.label}`;
  });
  const md = [
    `# Document index - ${module.country}`,
    "",
    `Case: ${facts.caseId}`,
    "",
    "## Status",
    bullet(rows),
    "",
    `Outstanding: ${plan.required.filter((e) => !facts.supplied.includes(e.id)).length} of ${plan.required.length}`,
  ].join("\n");
  return { ok: true, title: `${facts.caseId} document index`, markdown: md };
}

/** Support statement built strictly from facts the applicant confirmed. */
export function supportStatement(facts: CaseFacts, verified: VerifiedFacts, module: CountryModule): DraftResult {
  const missing = ["applicantName", "passport", "travelDates"].filter(
    (k) => !String((verified as Record<string, unknown>)[k] ?? "").trim(),
  );
  if (missing.length) {
    return {
      ok: false,
      title: "Support statement",
      markdown: "",
      refused: `Cannot draft without verified facts: ${missing.join(", ")}.`,
    };
  }
  const md = [
    `# Application support statement`,
    "",
    `Applicant: ${verified.applicantName}`,
    `Passport: ${verified.passport}`,
    `Destination: ${module.country}`,
    `Purpose of stay: ${verified.purpose ?? facts.purpose ?? "Tourism"}`,
    `Intended travel dates: ${verified.travelDates}`,
    verified.funds ? `Evidence of funds: ${verified.funds}` : "",
    verified.employment ? `Employment: ${verified.employment}` : "",
    verified.accommodation ? `Accommodation: ${verified.accommodation}` : "",
    "",
    "This statement is prepared from information confirmed by the applicant and documents on file.",
    "Every original document referenced in this file is supplied by the applicant or the issuing body; none has been created by this office.",
    "",
    "_Draft for specialist review._",
  ].filter(Boolean).join("\n");
  return { ok: true, title: `${facts.caseId} support statement`, markdown: md };
}

export interface QcIssue { severity: "block" | "warn"; code: string; message: string }
export interface QcReport { pass: boolean; issues: QcIssue[]; checkedAt: string }

/**
 * Quality control on a generated draft.
 * Blocks fabricated-evidence language, unresolved placeholders and approval claims.
 */
export function qualityControl(markdown: string, facts: CaseFacts): QcReport {
  const issues: QcIssue[] = [];
  const lower = markdown.toLowerCase();

  for (const forbidden of FORBIDDEN_DOCUMENTS) {
    const re = new RegExp(`(we|i)\\s+(have\\s+)?(prepared|created|generated|attached)[^.]{0,40}${forbidden}`);
    if (re.test(lower)) {
      issues.push({ severity: "block", code: "fabricated-evidence", message: `Draft claims to create a ${forbidden}.` });
    }
  }
  if (/\b(guarantee|guaranteed|100%|assured approval|will be approved)\b/i.test(markdown)) {
    issues.push({ severity: "block", code: "approval-claim", message: "Draft promises or implies an approval outcome." });
  }
  const placeholders = markdown.match(/TBD|TODO|XXX|\[insert[^\]]*\]|<[a-z ]+>/gi);
  if (placeholders) {
    issues.push({ severity: "block", code: "placeholder", message: `Unresolved placeholders: ${[...new Set(placeholders)].join(", ")}` });
  }
  if (!/checked \d{4}-\d{2}-\d{2}/.test(markdown) && /official sources/i.test(markdown)) {
    issues.push({ severity: "warn", code: "source-date", message: "Source list has no checked-at date." });
  }
  if (facts.supplied.length === 0 && /received/i.test(markdown)) {
    issues.push({ severity: "block", code: "false-received", message: "Draft marks documents received although none were supplied." });
  }

  return { pass: !issues.some((i) => i.severity === "block"), issues, checkedAt: new Date().toISOString() };
}

export function qcReportMarkdown(report: QcReport, facts: CaseFacts): string {
  const rows = report.issues.length
    ? report.issues.map((i) => `- [${i.severity.toUpperCase()}] ${i.code}: ${i.message}`).join("\n")
    : "- No issues found.";
  return [
    "# PDF quality control",
    "",
    `Case: ${facts.caseId}`,
    `Checked: ${report.checkedAt}`,
    `Result: ${report.pass ? "PASS" : "BLOCKED"}`,
    "",
    "## Findings",
    rows,
  ].join("\n");
}
