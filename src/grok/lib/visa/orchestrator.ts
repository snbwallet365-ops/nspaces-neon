/**
 * Visa orchestrator.
 *
 * One place that decides what happens next for a case, records why, and keeps an
 * audit trail. It never submits an application, never pays, and never claims an
 * outcome: the human specialist keeps those steps.
 */
import { assessAustralia, type EligibilityResult } from "./eligibility";
import { moduleFor, evidencePlan, type CountryModule } from "./knowledge";
import { isStale, type OfficialSource } from "./sources";

export type WorkflowState =
  | "intake"
  | "eligibility"
  | "evidence"
  | "drafting"
  | "qc"
  | "ready_for_review"
  | "submitted"
  | "decided";

export const WORKFLOW_ORDER: WorkflowState[] = [
  "intake", "eligibility", "evidence", "drafting", "qc", "ready_for_review", "submitted", "decided",
];

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  detail?: string | undefined;
}

export interface CaseFacts {
  caseId: string;
  country: string;
  passport: string;
  purpose?: string;
  /** Documents the applicant has actually supplied, by evidence id. */
  supplied: string[];
  state: WorkflowState;
  audit: AuditEvent[];
}

export interface NextStep {
  state: WorkflowState;
  title: string;
  detail: string;
  /** True when a person must act; automation stops here. */
  human: boolean;
  blocked: boolean;
}

export interface Orchestration {
  caseId: string;
  module: CountryModule | null;
  eligibility: EligibilityResult | null;
  next: NextStep;
  missingEvidence: string[];
  staleSources: OfficialSource[];
  warnings: string[];
  audit: AuditEvent[];
}

const nowIso = () => new Date().toISOString();

export function startCase(input: { caseId: string; country: string; passport: string; purpose?: string }): CaseFacts {
  return {
    caseId: input.caseId,
    country: input.country,
    passport: input.passport,
    purpose: input.purpose ?? "Tourism",
    supplied: [],
    state: "intake",
    audit: [{ at: nowIso(), actor: "system", action: "case.created", detail: `${input.country} / ${input.passport}` }],
  };
}

export function record(facts: CaseFacts, action: string, actor = "specialist", detail?: string): CaseFacts {
  return { ...facts, audit: [...facts.audit, { at: nowIso(), actor, action, detail }] };
}

export function supply(facts: CaseFacts, evidenceId: string): CaseFacts {
  const supplied = facts.supplied.includes(evidenceId) ? facts.supplied : [...facts.supplied, evidenceId];
  return record({ ...facts, supplied }, "evidence.supplied", "client", evidenceId);
}

export function advance(facts: CaseFacts, to: WorkflowState): CaseFacts {
  const from = WORKFLOW_ORDER.indexOf(facts.state);
  const next = WORKFLOW_ORDER.indexOf(to);
  if (next < from) return record({ ...facts, state: to }, "workflow.reopened", "specialist", `${facts.state} -> ${to}`);
  return record({ ...facts, state: to }, "workflow.advanced", "specialist", `${facts.state} -> ${to}`);
}

export function orchestrate(facts: CaseFacts): Orchestration {
  const module = moduleFor(facts.country);
  const warnings: string[] = [];
  const staleSources: OfficialSource[] = [];
  let eligibility: EligibilityResult | null = null;

  if (!module) {
    return {
      caseId: facts.caseId,
      module: null,
      eligibility: null,
      next: {
        state: facts.state,
        title: "No verified module for this country",
        detail: "This country is research only. Verify official eligibility, channel, fees and evidence before advising the applicant.",
        human: true,
        blocked: true,
      },
      missingEvidence: [],
      staleSources: [],
      warnings: ["Country is not covered by a live module."],
      audit: facts.audit,
    };
  }

  if (module.status !== "live") {
    warnings.push(`${module.country} is a ${module.status} module. Requirements are not verified.`);
  }

  staleSources.push(...module.sources.filter((s) => isStale(s)));
  if (staleSources.length) {
    warnings.push(`${staleSources.length} official source(s) need re-checking before this case is advised on.`);
  }

  if (module.code === "AU") eligibility = assessAustralia(facts.passport);

  const plan = evidencePlan(module);
  const missingEvidence = plan.required.filter((e) => !facts.supplied.includes(e.id)).map((e) => e.id);

  let next: NextStep;
  if (!eligibility && module.code === "AU") {
    next = { state: "eligibility", title: "Confirm the passport", detail: "Record the passport nationality before routing.", human: true, blocked: true };
  } else if (missingEvidence.length) {
    next = {
      state: "evidence",
      title: `${missingEvidence.length} required document(s) outstanding`,
      detail: "Ask the applicant for the missing originals. Originals must come from the client or the issuing body.",
      human: true,
      blocked: true,
    };
  } else if (facts.state === "evidence" || facts.state === "intake" || facts.state === "eligibility") {
    next = { state: "drafting", title: "Draft the support documents", detail: "Generate the checklist, index and support statement from verified facts only.", human: false, blocked: false };
  } else if (facts.state === "drafting") {
    next = { state: "qc", title: "Run PDF quality control", detail: "Check the drafts for fabricated evidence, placeholders and missing facts.", human: false, blocked: false };
  } else if (facts.state === "qc") {
    next = { state: "ready_for_review", title: "Specialist review", detail: "A person reviews the file before anything is lodged. Submission and payment stay manual.", human: true, blocked: false };
  } else if (facts.state === "ready_for_review") {
    next = { state: "submitted", title: "Lodge manually", detail: "The specialist lodges in the official portal or app and records the reference.", human: true, blocked: false };
  } else if (facts.state === "submitted") {
    next = { state: "decided", title: "Await the decision", detail: "Record the outcome when the authority notifies it. Never predict a result.", human: true, blocked: false };
  } else {
    next = { state: "decided", title: "Case closed", detail: "Outcome recorded in the audit trail.", human: true, blocked: false };
  }

  return { caseId: facts.caseId, module, eligibility, next, missingEvidence, staleSources, warnings, audit: facts.audit };
}
