/**
 * Nationality-aware eligibility router.
 *
 * The passport decides the Australian visitor subclass. These three cases must
 * never be mixed up, and no result here is an approval or a guarantee:
 *   Netherlands -> subclass 651 eVisitor
 *   United States -> subclass 601 ETA, applied through the official ETA app
 *   Bangladesh -> subclass 600 Visitor (Tourist stream), applied from outside Australia
 *
 * The route is a starting point for a specialist, not a decision.
 */
import { sourceById } from "./sources";

export type Subclass = "651" | "601" | "600" | "unknown";

export interface EligibilityResult {
  country: string;
  passport: string;
  subclass: Subclass;
  visaName: string;
  /** Where the applicant must apply. Never an automated portal. */
  channel: string;
  /** How the application is submitted, in plain words for the applicant. */
  howToApply: string[];
  stay: string;
  /** True when the applicant must be physically outside Australia to apply. */
  mustBeOutsideAustralia: boolean;
  sourceIds: string[];
  /** Everything the specialist still has to confirm on the official page. */
  verify: string[];
  /** Plain warnings shown next to the route, never approval language. */
  warnings: string[];
  disclaimer: string;
}

const AU_DISCLAIMER =
  "Eligibility only. The Department of Home Affairs makes the decision, and requirements, fees and processing times change. Confirm every point on the official page before advising the applicant.";

const PASSPORTS: Record<string, { label: string; subclass: Subclass }> = {
  netherlands: { label: "Netherlands", subclass: "651" },
  nl: { label: "Netherlands", subclass: "651" },
  "united states": { label: "United States", subclass: "601" },
  usa: { label: "United States", subclass: "601" },
  us: { label: "United States", subclass: "601" },
  america: { label: "United States", subclass: "601" },
  bangladesh: { label: "Bangladesh", subclass: "600" },
  bd: { label: "Bangladesh", subclass: "600" },
};

const normalise = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");

export function resolvePassport(input: string): { label: string; subclass: Subclass } {
  const key = normalise(input);
  return PASSPORTS[key] ?? { label: input.trim() || "Unknown", subclass: "unknown" };
}

export function assessAustralia(passportInput: string): EligibilityResult {
  const passport = resolvePassport(passportInput);

  if (passport.subclass === "651") {
    return {
      country: "Australia",
      passport: passport.label,
      subclass: "651",
      visaName: "eVisitor (subclass 651)",
      channel: "Department of Home Affairs, online through ImmiAccount",
      howToApply: [
        "Create or sign in to an ImmiAccount.",
        "Complete the eVisitor (651) application for the traveller.",
        "Upload the passport bio page and any requested supporting documents.",
        "Pay the government charge shown in ImmiAccount and save the receipt.",
      ],
      stay: "Usually up to 3 months per visit on a 12-month visa; confirm the current grant conditions.",
      mustBeOutsideAustralia: false,
      sourceIds: ["au-evisitor-651", "au-home-affairs-visitor"],
      verify: [
        "Confirm the passport is still on the eVisitor eligible list.",
        "Confirm the current government charge in ImmiAccount.",
        "Confirm the intended purpose of stay is tourism or business visitor activity.",
      ],
    warnings: ["Approval is decided by the Department, never by this office.", "Confirm the passport is on the current eligible list before advising."],
      disclaimer: AU_DISCLAIMER,
    };
  }

  if (passport.subclass === "601") {
    return {
      country: "Australia",
      passport: passport.label,
      subclass: "601",
      visaName: "Electronic Travel Authority (subclass 601)",
      channel: "Official Australian ETA app only",
      howToApply: [
        "Install the official Australian ETA app published by the Department of Home Affairs.",
        "Scan the passport bio page with the app.",
        "Answer the app questions and pay the service charge in the app.",
        "Save the ETA reference and grant notification.",
      ],
      stay: "Usually up to 3 months per visit on a 12-month ETA; confirm the current grant conditions.",
      mustBeOutsideAustralia: false,
      sourceIds: ["au-eta-601", "au-eta-app"],
      verify: [
        "Confirm the passport is still ETA eligible.",
        "Confirm the official app is the current channel; third-party sites are not the ETA app.",
        "Confirm the traveller can complete the app steps personally.",
      ],
    warnings: ["Approval is decided by the Department, never by this office.", "Confirm the passport is on the current eligible list before advising."],
      disclaimer: AU_DISCLAIMER,
    };
  }

  if (passport.subclass === "600") {
    return {
      country: "Australia",
      passport: passport.label,
      subclass: "600",
      visaName: "Visitor visa (subclass 600), Tourist stream",
      channel: "Department of Home Affairs, online through ImmiAccount",
      howToApply: [
        "Apply from outside Australia; the applicant must be outside Australia when the visa is decided.",
        "Create or sign in to an ImmiAccount and start a Visitor (600) Tourist stream application.",
        "Provide the passport, evidence of funds, employment or business ties, and travel purpose.",
        "Complete health and character questions honestly; declare any previous refusals.",
        "Pay the government charge in ImmiAccount and keep the receipt.",
      ],
      stay: "Commonly up to 3 months per visit; the grant notice sets the actual conditions.",
      mustBeOutsideAustralia: true,
      sourceIds: ["au-home-affairs-visitor"],
      verify: [
        "Confirm subclass 600 Tourist stream is the correct stream for the stated purpose.",
        "Confirm the applicant is outside Australia for lodgement and decision.",
        "Confirm current evidence requirements and government charge.",
      ],
    warnings: ["Approval is decided by the Department, never by this office.", "Confirm the passport is on the current eligible list before advising."],
      disclaimer: AU_DISCLAIMER,
    };
  }

  return {
    country: "Australia",
    passport: passport.label,
    subclass: "unknown",
    visaName: "No automatic route resolved",
    channel: "Specialist review required",
    howToApply: [
      "Check the passport against the official visitor visa listings before advising anything.",
      "Do not promise an eVisitor or ETA outcome for a passport that is not on the eligible list.",
    ],
    stay: "Unknown until the passport is confirmed.",
    mustBeOutsideAustralia: false,
    sourceIds: ["au-home-affairs-visitor"],
    verify: ["Resolve the passport nationality first, then re-run this assessment."],
    warnings: ["Approval is decided by the Department, never by this office.", "Confirm the passport is on the current eligible list before advising."],
    disclaimer: AU_DISCLAIMER,
  };
}

/** Every source a result depends on, with its checked-at date. */
export function resultSources(result: EligibilityResult) {
  return result.sourceIds.map((id) => sourceById(id)).filter(Boolean);
}
