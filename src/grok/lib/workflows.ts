/**
 * Country-wise visa and work-permit workflow registry.
 *
 * Every destination is data, not code: steps, required documents with the plain
 * reason each one exists, translation/attestation rules, the mistakes that most
 * often sink a file, and the disclaimer that must travel with every checklist.
 * Adding a country means adding an entry here, nothing else.
 *
 * Nothing in this file asserts a legal rule on its own authority. Items carry a
 * `source` and, where a guide could be out of date, an explicit `stale` flag.
 */

export type DocRequirement = {
  name: string;
  reason: string;
  translation?: boolean;
  attestation?: boolean;
  notarisation?: boolean;
  /** Where the client has to obtain it, so chasing has a target. */
  issuer?: string;
};

export type WorkflowStep = {
  id: string;
  title: string;
  detail: string;
  /** Steps that touch a live government portal need a human at the end. */
  humanGate?: boolean;
  /** Which connected account or email the step uses, when it matters. */
  account?: string;
};

export type CountryWorkflow = {
  id: string;
  country: string;
  flag: string;
  visa: string;
  formName?: string;
  purpose: string;
  processingNote: string;
  steps: WorkflowStep[];
  documents: DocRequirement[];
  commonMistakes: string[];
  /** Set when the source guide may be out of date, with what to re-check. */
  stale?: { edition: string; check: string };
  source: string;
};

export const DISCLAIMER =
  "This checklist is a client educational document prepared by the agency. It is not an official government publication, and the decision on any application rests solely with the relevant immigration authority.";

export const COUNTRY_WORKFLOWS: CountryWorkflow[] = [
  {
    id: "au-651",
    country: "Australia",
    flag: "🇦🇺",
    visa: "eVisitor (subclass 651)",
    formName: "ImmiAccount registration + eVisitor application",
    purpose: "Short visit for tourism or business visitor activity",
    processingNote: "Online only. Most decisions arrive within days, but allow weeks in peak season.",
    source: "Department of Home Affairs — eVisitor (651)",
    steps: [
      { id: "portal", title: "Open the ImmiAccount portal", detail: "Start at the official ImmiAccount sign-in page. Never use a search-result clone." },
      { id: "email", title: "Confirm the contact email", detail: "Use the agency or client email that will actually receive the verification code.", account: "visamotion365@gmail.com" },
      { id: "code", title: "Collect the verification code", detail: "Read the code from the inbox, or ask the client to paste it if the inbox is not connected.", humanGate: true },
      { id: "account-type", title: "Choose the account type", detail: "Individual for a single applicant, Organisation (World Vision Consultancy) for agency lodgements." },
      { id: "profile", title: "Fill the profile and contact details", detail: "Family name, given names, phone and mobile exactly as they appear on the passport." },
      { id: "login-fix", title: "Handle a credential error", detail: "On 'Invalid username or password': check Caps Lock, try the forgot-password route, and take control rather than retrying blindly.", humanGate: true },
      { id: "passport", title: "Capture the passport pages", detail: "Photo page plus any amendment pages, in colour, all four corners visible." },
      { id: "preview", title: "Review the full pre-submission preview", detail: "Every answer on one screen, checked against the passport before anything is sent." },
      { id: "submit", title: "Approve and submit", detail: "A human approves the final submission. The runner stops here and waits.", humanGate: true },
      { id: "skill", title: "Save the flow as a skill", detail: "Store the completed sequence so the next applicant starts from a known-good path." },
    ],
    documents: [
      { name: "Passport photo page", reason: "Proves identity and nationality, which decide eligibility for the 651.", issuer: "Client" },
      { name: "Passport amendment pages", reason: "Name or detail changes must match the current passport.", issuer: "Client" },
      { name: "Travel dates and purpose", reason: "The visa is granted against a stated visit, so the dates must be real.", issuer: "Client" },
      { name: "Funds evidence", reason: "Shows the visit is affordable without working in Australia.", issuer: "Bank" },
      { name: "Return or onward ticket", reason: "Supports the intention to leave before the visa ends.", issuer: "Airline" },
    ],
    commonMistakes: [
      "Name entered differently from the passport machine-readable zone",
      "Using an email the client cannot access, so the verification code is lost",
      "Answering 'yes' to health or character questions without the supporting record",
      "Submitting with travel dates that do not match the booking",
    ],
  },
  {
    id: "nz-aewv",
    country: "New Zealand",
    flag: "🇳🇿",
    visa: "Accredited Employer Work Visa (AEWV)",
    formName: "INZ 1015 work visa / AEWV acknowledgement",
    purpose: "Work for an accredited employer",
    processingNote: "Employer accreditation, job check and the work visa are three separate stages.",
    source: "Immigration New Zealand — AEWV",
    steps: [
      { id: "employer", title: "Confirm employer accreditation", detail: "The employer must hold current accreditation before a job check can be lodged." },
      { id: "job-check", title: "Job check approved", detail: "The role, pay and location are checked against the labour market test." },
      { id: "candidate", title: "Collect candidate documents", detail: "Passport, medicals, police certificates, qualifications and the signed employment agreement." },
      { id: "apply", title: "Lodge the work visa", detail: "Individual or multi-candidate batch, tracked against the AEWV acknowledgement reference." },
      { id: "track", title: "Track the stages", detail: "Application In Progress → Appointment Booked → Deployment, with QR letter and contract on file." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and nationality for the work visa.", issuer: "Client" },
      { name: "Signed employment agreement", reason: "Shows the role, pay and duration the visa is based on.", issuer: "Employer" },
      { name: "Employer accreditation reference", reason: "Without current accreditation the application cannot proceed.", issuer: "Employer" },
      { name: "Medical certificate", reason: "Required for stays beyond the threshold set by INZ.", issuer: "Panel physician" },
      { name: "Police certificate", reason: "Character requirement, and must cover every country lived in long enough to trigger it.", translation: true, issuer: "Police authority" },
      { name: "Qualification evidence", reason: "Shows the applicant can do the job offered.", translation: true, attestation: true, issuer: "Institution" },
    ],
    commonMistakes: [
      "Lodging the visa before the job check is approved",
      "Police certificate covering the wrong period or missing a country of residence",
      "Employment agreement pay rate below the AEWV threshold",
      "Medical done by a non-panel physician",
    ],
  },
  {
    id: "nz-visitor",
    country: "New Zealand",
    flag: "🇳🇿",
    visa: "Visitor Visa (INZ 1017)",
    formName: "INZ 1017 Visitor Visa",
    purpose: "Visit, family visit or short course",
    processingNote: "Online lodgement is standard; paper is only for exceptions.",
    source: "Immigration New Zealand — Visitor Visa",
    steps: [
      { id: "purpose", title: "State the visit purpose", detail: "Tourism, family or a short course, each with its own evidence." },
      { id: "funds", title: "Assemble funds and sponsorship", detail: "Bank statements or a completed sponsorship form with the sponsor's evidence." },
      { id: "lodge", title: "Lodge INZ 1017", detail: "Upload every page of the passport and the photograph to specification." },
      { id: "decide", title: "Track the decision", detail: "Record the outcome and the next step for the client." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and the validity window for the visit.", issuer: "Client" },
      { name: "Funds evidence", reason: "Shows the visit is affordable.", issuer: "Bank" },
      { name: "Sponsorship form (if sponsored)", reason: "Makes the sponsor's support and obligations explicit.", issuer: "Sponsor" },
      { name: "Travel itinerary", reason: "Shows the plan matches the dates requested.", issuer: "Client" },
    ],
    commonMistakes: [
      "Photograph outside the specification",
      "Funds evidence dated too long before lodgement",
      "Itinerary that contradicts the stated arrival date",
    ],
  },
  {
    id: "schengen-1415",
    country: "Schengen Area",
    flag: "🇪🇺",
    visa: "Schengen Visa (Form 1415)",
    formName: "Schengen_Visa_Form_1415.pdf",
    purpose: "Short stay in the Schengen area",
    processingNote: "Lodge with the consulate of the main destination, and allow for appointment waits.",
    source: "Schengen Visa Code / consulate of main destination",
    steps: [
      { id: "main-destination", title: "Identify the main destination", detail: "The country of the longest stay, or of first entry when stays are equal." },
      { id: "appointment", title: "Book the appointment", detail: "Appointment availability, not document readiness, is usually the bottleneck." },
      { id: "form", title: "Complete form 1415", detail: "Every field, signed, with the photograph glued as instructed." },
      { id: "insurance", title: "Travel medical insurance", detail: "Coverage across the whole Schengen area for the full period." },
      { id: "biometrics", title: "Biometrics", detail: "Fingerprints are collected at the visa centre and reused for a limited period." },
    ],
    documents: [
      { name: "Completed form 1415", reason: "The application itself, signed by the applicant.", issuer: "Applicant" },
      { name: "Travel medical insurance", reason: "Mandatory cover for the whole stay across Schengen.", issuer: "Insurer" },
      { name: "Accommodation proof", reason: "Shows where the applicant will stay each night.", issuer: "Hotel or host" },
      { name: "Flight reservation", reason: "Shows entry and exit dates.", issuer: "Airline" },
      { name: "Bank statements", reason: "Funds for the whole trip.", issuer: "Bank" },
      { name: "Employment or business proof", reason: "Ties to the home country and ability to fund the trip.", issuer: "Employer" },
    ],
    commonMistakes: [
      "Insurance that starts a day late or excludes one Schengen country",
      "Applying at the wrong consulate for the main destination",
      "Hotel booking that does not cover every night of the stay",
    ],
  },
  {
    id: "mm-work",
    country: "Myanmar",
    flag: "🇲🇲",
    visa: "Work / business visa",
    formName: "Myanmar_Visa_Application_Form.pdf",
    purpose: "Work or business engagement",
    processingNote: "Sponsor documents from the Myanmar company drive the timeline.",
    source: "Myanmar Department of Immigration",
    steps: [
      { id: "sponsor", title: "Collect the sponsor pack", detail: "Company registration, invitation and the labour clearance documents." },
      { id: "form", title: "Complete the application form", detail: "Paper or e-visa, matching the sponsor letter exactly." },
      { id: "submit", title: "Lodge and track", detail: "Record the reference and the expected decision date." },
    ],
    documents: [
      { name: "Sponsor invitation letter", reason: "Names the host, the role and the period of stay.", issuer: "Myanmar company" },
      { name: "Company registration", reason: "Shows the sponsor is a lawful entity.", translation: true, issuer: "Sponsor" },
      { name: "Passport", reason: "Identity and validity.", issuer: "Client" },
      { name: "Photographs", reason: "Biometric specification for the application.", issuer: "Client" },
    ],
    commonMistakes: [
      "Sponsor letter dates that do not match the application",
      "Untranslated company documents",
      "Passport with under six months validity",
    ],
  },
  {
    id: "sa-work",
    country: "Saudi Arabia",
    flag: "🇸🇦",
    visa: "Work visa",
    formName: "Saudi Arabia_Work_Visa.pdf",
    purpose: "Employment with a Saudi employer",
    processingNote: "Block visa and employer sponsorship come first; attestation is the long pole.",
    source: "Saudi Ministry of Foreign Affairs / employer",
    stale: { edition: "Edition 2025", check: "Confirm current attestation and medical centre rules with the employer's chamber of commerce." },
    steps: [
      { id: "block", title: "Block visa issued", detail: "The employer obtains the block visa before any individual file is lodged." },
      { id: "attest", title: "Attest the documents", detail: "Degrees and certificates need notarisation, then foreign ministry and embassy attestation." },
      { id: "medical", title: "Medical at an approved centre", detail: "Only centres recognised by the Saudi authorities are accepted." },
      { id: "lodge", title: "Lodge the visa", detail: "Through the employer's agent, with the passport and attested pack." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and validity for the visa sticker.", issuer: "Client" },
      { name: "Degree or diploma", reason: "Shows the qualification matches the sponsored role.", translation: true, attestation: true, issuer: "Institution" },
      { name: "Medical report", reason: "Fitness requirement at an approved centre.", issuer: "Approved centre" },
      { name: "Police clearance", reason: "Character requirement.", attestation: true, issuer: "Police" },
      { name: "Employment contract", reason: "Sets the role, salary and period the visa covers.", issuer: "Employer" },
    ],
    commonMistakes: [
      "Attestation chain done out of order",
      "Medical from a centre the embassy does not accept",
      "Degree attestation missing the foreign ministry stamp",
      "Using an older guide edition with outdated fee and centre rules",
    ],
  },
  {
    id: "rs-work",
    country: "Serbia",
    flag: "🇷🇸",
    visa: "Work visa / unified permit",
    formName: "Serbia_Work_Visa.pdf",
    purpose: "Employment in Serbia",
    processingNote: "The employer's permit approval usually leads the visa timeline.",
    source: "Serbian Ministry of Interior / employer",
    steps: [
      { id: "permit", title: "Work permit approval", detail: "The employer applies for the unified permit on the candidate's behalf." },
      { id: "lodge", title: "Visa application", detail: "Lodge with the embassy once the permit reference is issued." },
      { id: "register", title: "Register the stay", detail: "Address registration within the legal window after arrival." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and validity.", issuer: "Client" },
      { name: "Work permit reference", reason: "The visa is granted against an approved permit.", issuer: "Employer" },
      { name: "Employment contract", reason: "Terms of the engagement.", translation: true, issuer: "Employer" },
      { name: "Medical certificate", reason: "Health requirement for the permit.", issuer: "Clinic" },
      { name: "Accommodation proof", reason: "Address for the residence registration.", issuer: "Landlord" },
    ],
    commonMistakes: [
      "Lodging before the permit reference exists",
      "Contract not translated into an accepted language",
      "Missing address registration after arrival",
    ],
  },
  {
    id: "ae-work",
    country: "United Arab Emirates",
    flag: "🇦🇪",
    visa: "Employment visa",
    formName: "United Arab Emirates_Work_Visa.pdf",
    purpose: "Employment with a UAE employer",
    processingNote: "Entry permit, medical, Emirates ID and residency are four separate milestones.",
    source: "UAE MOHRE / GDRFA",
    steps: [
      { id: "offer", title: "Offer and MOHRE quota", detail: "The employer confirms the quota before the entry permit is requested." },
      { id: "entry", title: "Entry permit", detail: "Issued electronically, and the candidate must enter within its validity." },
      { id: "medical", title: "Medical and biometrics", detail: "Medical fitness test plus Emirates ID biometrics after arrival." },
      { id: "residency", title: "Residency stamp", detail: "Passport stamped and the Emirates ID issued." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and the minimum validity for the entry permit.", issuer: "Client" },
      { name: "Attested degree", reason: "Role eligibility and the work permit category.", attestation: true, translation: true, issuer: "Institution" },
      { name: "Photographs with white background", reason: "Emirates ID and visa specification.", issuer: "Client" },
      { name: "Medical fitness certificate", reason: "Mandatory before residency is issued.", issuer: "Approved centre" },
    ],
    commonMistakes: [
      "Entering after the entry permit expires",
      "Degree not attested for the correct emirate process",
      "Photographs with the wrong background colour",
    ],
  },
  {
    id: "sg-work",
    country: "Singapore",
    flag: "🇸🇬",
    visa: "Employment Pass / S Pass",
    formName: "Singapore_Work_Visa.pdf",
    purpose: "Employment with a Singapore employer",
    processingNote: "The employer files through MyMOM Portal; salary and points thresholds decide the pass type.",
    source: "Ministry of Manpower Singapore",
    steps: [
      { id: "pass-type", title: "Choose the pass type", detail: "Employment Pass or S Pass, based on salary and the points framework." },
      { id: "apply", title: "Employer files on MyMOM", detail: "The employer lodges; the candidate supplies documents." },
      { id: "ipa", title: "In-principle approval", detail: "The IPA letter allows entry and must be endorsed on arrival." },
      { id: "card", title: "Pass card issued", detail: "Card registration and fingerprinting after arrival." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and validity.", issuer: "Client" },
      { name: "Degree certificate", reason: "Points framework and role eligibility.", translation: true, issuer: "Institution" },
      { name: "Detailed CV", reason: "Shows the experience the salary is based on.", issuer: "Client" },
      { name: "Employer's company documents", reason: "Shows the employer can sponsor the pass.", issuer: "Employer" },
    ],
    commonMistakes: [
      "CV that does not match the declared salary band",
      "Applying for the wrong pass type",
      "Missing endorsement of the IPA on arrival",
    ],
  },
  {
    id: "me-work",
    country: "Montenegro",
    flag: "🇲🇪",
    visa: "Work permit and temporary residence",
    formName: "Montenegro_Work_Visa.pdf",
    purpose: "Employment in Montenegro",
    processingNote: "The labour permit is the gate; residence follows it.",
    source: "Montenegro Ministry of Interior",
    stale: { edition: "Edition 2025", check: "Confirm the current quota and permit validity with the employer's local office." },
    steps: [
      { id: "permit", title: "Labour permit", detail: "Employer applies within the quota for the season or the year." },
      { id: "residence", title: "Temporary residence", detail: "Applied for at the police directorate with the permit and address proof." },
      { id: "register", title: "Address registration", detail: "Registration within the legal window after arrival." },
    ],
    documents: [
      { name: "Passport", reason: "Identity and validity.", issuer: "Client" },
      { name: "Labour permit", reason: "The basis for residence.", issuer: "Employer" },
      { name: "Medical certificate", reason: "Health requirement.", issuer: "Clinic" },
      { name: "Accommodation proof", reason: "Address for registration.", issuer: "Landlord" },
    ],
    commonMistakes: [
      "Applying outside the quota window",
      "Residence applied for before the permit is issued",
      "Outdated guide edition with old quota figures",
    ],
  },
];

export const findWorkflow = (id: string) => COUNTRY_WORKFLOWS.find((w) => w.id === id) ?? null;

export const countries = () => Array.from(new Set(COUNTRY_WORKFLOWS.map((w) => w.country)));

/** Readiness score for a case: how many required documents are in hand. */
export function readiness(workflow: CountryWorkflow, present: string[]): { ready: number; total: number; missing: DocRequirement[] } {
  const have = new Set(present.map((p) => p.toLowerCase()));
  const missing = workflow.documents.filter((d) => !have.has(d.name.toLowerCase()));
  return { ready: workflow.documents.length - missing.length, total: workflow.documents.length, missing };
}

/** A checklist the client can actually read, with the disclaimer attached. */
export function checklistText(workflow: CountryWorkflow, present: string[] = []): string {
  const { missing } = readiness(workflow, present);
  const lines = [
    `${workflow.country} — ${workflow.visa}`,
    `Purpose: ${workflow.purpose}`,
    "",
    "Required documents:",
    ...workflow.documents.map((d, i) => {
      const tags = [d.translation && "translation", d.attestation && "attestation", d.notarisation && "notarisation"].filter(Boolean).join(", ");
      return `${i + 1}. ${d.name} — ${d.reason}${tags ? ` (${tags})` : ""}`;
    }),
    "",
    missing.length ? `Still outstanding: ${missing.map((m) => m.name).join(", ")}` : "All listed documents are in hand.",
    "",
    "Common mistakes to avoid:",
    ...workflow.commonMistakes.map((m) => `• ${m}`),
    "",
    DISCLAIMER,
  ];
  return lines.join("\n");
}
