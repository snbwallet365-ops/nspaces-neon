/**
 * Passport OCR, with admin confirmation.
 *
 * OCR output is a proposal, never a fact. A passport number or date read by a
 * machine goes into the case only after a staff member confirms it, and the
 * confirmation is written to the audit trail with who confirmed it.
 */
export interface OcrField { value: string; confidence: "high" | "medium" | "low" }
export interface OcrResult {
  ok: boolean;
  provider: string;
  fields: {
    surname?: OcrField;
    givenNames?: OcrField;
    passportNumber?: OcrField;
    nationality?: OcrField;
    dateOfBirth?: OcrField;
    expiryDate?: OcrField;
    mrz?: OcrField;
  };
  error?: string;
}

export interface OcrConfirmation {
  passportNumber: string;
  nationality: string;
  expiryDate: string;
  confirmedBy: string;
  confirmedAt: string;
  /** Fields the OCR proposed but the human changed. */
  corrections: string[];
}

/** Calls the server route, which holds the provider key. Never key in the browser. */
export async function readPassport(file: File): Promise<OcrResult> {
  const form = new FormData();
  form.append("file", file);
  try {
    const r = await fetch("/api/visa/ocr", { method: "POST", body: form });
    const j = (await r.json().catch(() => ({}))) as OcrResult;
    if (!r.ok) return { ok: false, provider: "none", fields: {}, error: j?.error || `OCR route returned ${r.status}` };
    return j;
  } catch (e) {
    return { ok: false, provider: "none", fields: {}, error: e instanceof Error ? e.message : "OCR request failed" };
  }
}

export function confirmOcr(proposal: OcrResult, entered: { passportNumber: string; nationality: string; expiryDate: string }, confirmedBy: string): OcrConfirmation {
  const corrections: string[] = [];
  const compare = (label: string, proposed?: OcrField, actual?: string) => {
    if (proposed && actual && proposed.value.trim().toLowerCase() !== actual.trim().toLowerCase()) corrections.push(label);
  };
  compare("passportNumber", proposal.fields.passportNumber, entered.passportNumber);
  compare("nationality", proposal.fields.nationality, entered.nationality);
  compare("expiryDate", proposal.fields.expiryDate, entered.expiryDate);
  return { ...entered, confirmedBy, confirmedAt: new Date().toISOString(), corrections };
}

/** Passport validity rule used across modules: six months beyond travel. */
export function monthsValid(expiry: string, travelDate: string): number | null {
  const e = new Date(expiry);
  const t = new Date(travelDate);
  if (Number.isNaN(e.getTime()) || Number.isNaN(t.getTime())) return null;
  return (e.getTime() - t.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
}
