import { describe, expect, it } from "vitest";
import { AUSTRALIA, SINGAPORE, RESEARCH_CANDIDATES, moduleFor } from "../grok/lib/visa/knowledge";
import { coverSheet, documentIndex, isForbidden, qualityControl, supportStatement, qcReportMarkdown, REQUIRED_LABEL } from "../grok/lib/visa/pdfDocs";
import { assessAustralia } from "../grok/lib/visa/eligibility";
import { startCase, supply, advance, orchestrate } from "../grok/lib/visa/orchestrator";

const facts = () => startCase({ caseId: "VH-10001", country: "Australia", passport: "Bangladesh" });

describe("document integrity", () => {
  it("refuses to generate evidence documents", () => {
    for (const request of ["bank statement", "payslip", "employment letter", "hotel booking", "police clearance", "invitation letter"]) {
      expect(isForbidden(request)).not.toBeNull();
    }
    expect(isForbidden("document checklist")).toBeNull();
    expect(isForbidden("support statement")).toBeNull();
  });

  it("marks required originals as client or issuer supplied", () => {
    const md = documentIndex(facts(), AUSTRALIA).markdown;
    expect(md).toContain(REQUIRED_LABEL);
  });

  it("shows a supplied document as received", () => {
    const f = supply(facts(), "passport");
    const md = documentIndex(f, AUSTRALIA).markdown;
    expect(md).toContain("RECEIVED - Passport");
  });

  it("refuses a support statement without verified facts", () => {
    const r = supportStatement(facts(), {}, AUSTRALIA);
    expect(r.ok).toBe(false);
    expect(r.refused).toMatch(/verified facts/i);
  });

  it("drafts a support statement from verified facts only", () => {
    const r = supportStatement(facts(), { applicantName: "Synthetic Applicant", passport: "Bangladesh", travelDates: "2027-02-01 to 2027-02-20" }, AUSTRALIA);
    expect(r.ok).toBe(true);
    expect(r.markdown).toContain("Synthetic Applicant");
    expect(r.markdown).toMatch(/none has been created by this office/i);
  });
});

describe("quality control", () => {
  it("blocks fabricated evidence language", () => {
    const report = qualityControl("We have prepared a bank statement for the applicant.", facts());
    expect(report.pass).toBe(false);
    expect(report.issues.some((i) => i.code === "fabricated-evidence")).toBe(true);
  });

  it("blocks approval guarantees", () => {
    const report = qualityControl("Approval is guaranteed with our service.", facts());
    expect(report.pass).toBe(false);
    expect(report.issues.some((i) => i.code === "approval-claim")).toBe(true);
  });

  it("blocks unresolved placeholders", () => {
    const report = qualityControl("Applicant name: [insert name]", facts());
    expect(report.pass).toBe(false);
    expect(report.issues.some((i) => i.code === "placeholder")).toBe(true);
  });

  it("passes a clean cover sheet", () => {
    const f = facts();
    const md = coverSheet(f, assessAustralia("Bangladesh"), AUSTRALIA).markdown;
    const report = qualityControl(md, f);
    expect(report.pass).toBe(true);
    expect(qcReportMarkdown(report, f)).toContain("PASS");
  });
});

describe("orchestrator", () => {
  it("starts in intake and asks for evidence", () => {
    const o = orchestrate(facts());
    expect(o.eligibility?.subclass).toBe("600");
    expect(o.next.state).toBe("evidence");
    expect(o.next.human).toBe(true);
    expect(o.missingEvidence.length).toBeGreaterThan(0);
  });

  it("moves to drafting once every required document is supplied", () => {
    let f = facts();
    for (const e of AUSTRALIA.evidence.filter((x) => x.required)) f = supply(f, e.id);
    const o = orchestrate(f);
    expect(o.missingEvidence).toEqual([]);
    expect(o.next.state).toBe("drafting");
    expect(o.next.human).toBe(false);
  });

  it("keeps an audit trail for every change", () => {
    let f = supply(facts(), "passport");
    f = advance(f, "evidence");
    expect(f.audit.length).toBeGreaterThanOrEqual(3);
    expect(f.audit.every((e) => e.at && e.action && e.actor)).toBe(true);
  });

  it("blocks a country with no live module", () => {
    const o = orchestrate(startCase({ caseId: "VH-2", country: "Kenya", passport: "Bangladesh" }));
    expect(o.next.blocked).toBe(true);
    expect(o.warnings.length).toBeGreaterThan(0);
  });

  it("warns when a module is only a scaffold", () => {
    const o = orchestrate(startCase({ caseId: "VH-3", country: "Singapore", passport: "Bangladesh" }));
    expect(o.warnings.join(" ")).toMatch(/scaffold/i);
  });
});

describe("country modules", () => {
  it("marks Australia live and Singapore scaffold", () => {
    expect(AUSTRALIA.status).toBe("live");
    expect(SINGAPORE.status).toBe("scaffold");
  });

  it("keeps the ten candidates as research only", () => {
    expect(RESEARCH_CANDIDATES).toHaveLength(10);
    expect(RESEARCH_CANDIDATES.every((c) => c.status === "research")).toBe(true);
    expect(moduleFor("Vietnam")).toBeUndefined();
  });
});
