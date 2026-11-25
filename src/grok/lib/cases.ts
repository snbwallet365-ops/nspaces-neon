// @ts-nocheck
/**
 * Visa cases, documents and agent events.
 * Signed in → Supabase (RLS keeps applicants to their own rows, admins see all).
 * Signed out → the same shapes in localStorage, so the portal is usable offline
 * and the UI never shows a fake "saved to cloud" state.
 */
import { supabase } from "@/integrations/supabase/client";

export type CaseStatus = "new" | "under_review" | "documents_needed" | "ready_to_submit" | "approved" | "rejected";

export interface VisaCase {
  id: string;
  user_id?: string;
  title: string;
  country: string;
  visa_type: string;
  description?: string;
  status: CaseStatus;
  analysis?: any;
  admin_notes?: string;
  created_at: string;
  updated_at?: string;
  applicant?: string;
}

export interface CaseDoc {
  id: string;
  case_id: string;
  name: string;
  path: string;
  mime_type?: string;
  size?: number;
  verification_status: string;
  created_at: string;
}

const LS = "coarena.cases.v1";
const LS_EVENTS = "coarena.events.v1";

export const STATUS_LABEL: Record<CaseStatus, string> = {
  new: "New",
  under_review: "Under review",
  documents_needed: "Documents needed",
  ready_to_submit: "Ready to submit",
  approved: "Approved",
  rejected: "Rejected",
};

export const STATUS_TINT: Record<CaseStatus, string> = {
  new: "#0a84ff",
  under_review: "#ff9500",
  documents_needed: "#ff3b30",
  ready_to_submit: "#30b0c7",
  approved: "#34c759",
  rejected: "#8e8e93",
};

export const VISA_TYPES = ["Visitor", "Student", "Work permit", "Business", "Family visit", "Permanent residency"];
export const COUNTRIES = ["Singapore", "Malaysia", "Thailand", "UAE", "Türkiye", "Saudi Arabia", "Vietnam", "Indonesia", "Sri Lanka", "Qatar"];

function readLS<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
function writeLS<T>(key: string, rows: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    /* storage full */
  }
}


/** Permanent base on the Cloudflare deployment. Null when unavailable. */
async function baseCases(): Promise<{ ok: boolean; rows?: VisaCase[] }> {
  try {
    const r = await fetch("/api/cases");
    if (!r.ok) return { ok: false };
    const d = (await r.json()) as { ok?: boolean; base?: string; rows?: VisaCase[] };
    return d?.ok && d.base === "neon" ? { ok: true, rows: d.rows ?? [] } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function currentUser() {
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user ?? null;
  } catch {
    return null;
  }
}

export async function isAdmin(): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("is_admin");
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function listCases(opts: { all?: boolean } = {}): Promise<{ rows: VisaCase[]; source: "cloud" | "device" }> {
  // Neon holds every case, so a case opened on one device appears on another.
  const base = await baseCases();
  if (base.ok && base.rows) return { rows: base.rows, source: "cloud" };
  const user = await currentUser();
  if (!user) return { rows: readLS<VisaCase>(LS), source: "device" };
  try {
    let q = supabase.from("cases").select("*").order("created_at", { ascending: false });
    if (!opts.all) q = q.eq("user_id", user.id);
    const { data, error } = await q;
    if (error) throw error;
    return { rows: (data ?? []) as VisaCase[], source: "cloud" };
  } catch {
    return { rows: readLS<VisaCase>(LS), source: "device" };
  }
}

export async function createCase(input: { title: string; country: string; visa_type: string; description?: string }): Promise<VisaCase> {
  const user = await currentUser();
  const row: VisaCase = {
    id: crypto.randomUUID(),
    user_id: user?.id,
    title: input.title,
    country: input.country,
    visa_type: input.visa_type,
    description: input.description,
    status: "new",
    created_at: new Date().toISOString(),
  };
  try {
    const r = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...row, user_id: user?.id ?? null }),
    });
    if (r.ok) {
      const d = (await r.json()) as { ok?: boolean; base?: string };
      if (d?.ok && d.base === "neon") return row;
    }
  } catch { /* fall through to Supabase, then the device */ }

  if (!user) {
    writeLS(LS, [row, ...readLS<VisaCase>(LS)]);
    return row;
  }
  const { data, error } = await supabase.from("cases").insert(row).select().single();
  if (error) {
    writeLS(LS, [row, ...readLS<VisaCase>(LS)]);
    return row;
  }
  return data as VisaCase;
}

export async function updateCase(id: string, patch: Partial<VisaCase>) {
  // A status change goes to the permanent base, so every device agrees.
  if (patch.status) {
    try {
      const r = await fetch("/api/cases", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: patch.status }),
      });
      if (r.ok) {
        const d = (await r.json()) as { ok?: boolean; base?: string };
        if (d?.ok && d.base === "neon") return;
      }
    } catch { /* fall through */ }
  }
  const user = await currentUser();
  if (!user) {
    writeLS(LS, readLS<VisaCase>(LS).map((c) => (c.id === id ? { ...c, ...patch } : c)));
    return;
  }
  const { error } = await supabase.from("cases").update(patch).eq("id", id);
  if (error) writeLS(LS, readLS<VisaCase>(LS).map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

export async function uploadDocument(caseId: string, file: File): Promise<CaseDoc | null> {
  if (file.size > 20 * 1024 * 1024) throw new Error("File is larger than 20MB");
  const okType = ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type);
  if (!okType) throw new Error("Only PDF, JPG, PNG or WEBP files are accepted");

  const user = await currentUser();
  if (!user) throw new Error("Sign in to upload documents to secure storage");

  const path = `${user.id}/${caseId}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
  const up = await supabase.storage.from("case-docs").upload(path, file, { contentType: file.type });
  if (up.error) throw new Error(up.error.message);

  const { data, error } = await supabase
    .from("case_documents")
    .insert({ case_id: caseId, user_id: user.id, name: file.name, path, mime_type: file.type, size: file.size })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as CaseDoc;
}

export async function listDocuments(caseId: string): Promise<CaseDoc[]> {
  try {
    const { data, error } = await supabase.from("case_documents").select("*").eq("case_id", caseId);
    if (error) throw error;
    return (data ?? []) as CaseDoc[];
  } catch {
    return [];
  }
}

export async function signedDocUrl(path: string): Promise<string | null> {
  try {
    const { data } = await supabase.storage.from("case-docs").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

/** Agent telemetry: every start / complete / fail is one row. */
export async function logAgentEvent(e: { agent: string; event: "start" | "complete" | "fail"; case_id?: string; detail?: string; duration_ms?: number }) {
  const user = await currentUser();
  const row = { ...e, user_id: user?.id ?? null, created_at: new Date().toISOString() };
  if (user) {
    try {
      await supabase.from("agent_events").insert(row);
      return;
    } catch {
      /* fall through to device log */
    }
  }
  writeLS(LS_EVENTS, [row, ...readLS(LS_EVENTS)].slice(0, 500));
}

export interface WeeklyStats {
  started: number;
  completed: number;
  failed: number;
  successRate: number;
  avgMs: number;
  casesThisWeek: number;
  byAgent: { agent: string; count: number }[];
}

export async function weeklyStats(cases: VisaCase[]): Promise<{ stats: WeeklyStats; source: "cloud" | "device" }> {
  const user = await currentUser();
  const since = Date.now() - 7 * 864e5;
  let rows: any[] = [];
  let source: "cloud" | "device" = "device";
  if (user) {
    try {
      const { data, error } = await supabase.from("agent_events").select("*").gte("created_at", new Date(since).toISOString());
      if (error) throw error;
      rows = data ?? [];
      source = "cloud";
    } catch {
      rows = readLS<any>(LS_EVENTS);
    }
  } else {
    rows = readLS<any>(LS_EVENTS).filter((r) => new Date(r.created_at).getTime() >= since);
  }

  const started = rows.filter((r) => r.event === "start").length;
  const completed = rows.filter((r) => r.event === "complete").length;
  const failed = rows.filter((r) => r.event === "fail").length;
  const durations = rows.filter((r) => typeof r.duration_ms === "number" && r.duration_ms > 0).map((r) => r.duration_ms);
  const byAgentMap = new Map<string, number>();
  rows.forEach((r) => byAgentMap.set(r.agent, (byAgentMap.get(r.agent) ?? 0) + 1));

  return {
    source,
    stats: {
      started,
      completed,
      failed,
      successRate: started ? Math.round((completed / started) * 100) : 0,
      avgMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
      casesThisWeek: cases.filter((c) => new Date(c.created_at).getTime() >= since).length,
      byAgent: [...byAgentMap.entries()].map(([agent, count]) => ({ agent, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    },
  };
}

/** Deterministic checklist when the AI gateway is unavailable. Never invents facts. */
export function baseChecklist(c: VisaCase) {
  const items = [
    { level: "critical", label: "Passport bio page (valid 6+ months)", done: false },
    { level: "critical", label: "Recent photograph, white background", done: false },
    { level: "critical", label: `Completed ${c.visa_type.toLowerCase()} application form`, done: false },
    { level: "recommended", label: "Bank statement, last 6 months", done: false },
    { level: "recommended", label: "Employment or student certificate", done: false },
    { level: "optional", label: "Cover letter explaining the trip", done: false },
  ];
  return items;
}
