/**
 * Problem reports and comments.
 *
 * A report is the applicant's or staff member's own words about a bug, a
 * feature request or a complaint. Comments are the conversation on a case or a
 * ticket. Both are stored locally first, then mirrored to Supabase when a
 * session and the tables exist, so nothing is lost when the database is not
 * wired yet.
 */
import { supabase } from "@/integrations/supabase/client";

const REPORT_KEY = "coarena.reports.v1";
const COMMENT_KEY = "coarena.comments.v1";

export type ReportKind = "bug" | "feature" | "complaint";
export type Report = {
  id: string;
  kind: ReportKind;
  title: string;
  detail: string;
  caseId?: string;
  area?: string;
  status: "open" | "in_review" | "resolved";
  createdAt: number;
  author?: string;
};

export type Comment = {
  id: string;
  target: string;
  body: string;
  author: string;
  createdAt: number;
};

const read = <T,>(key: string): T[] => {
  try { return JSON.parse(localStorage.getItem(key) || "[]") as T[]; } catch { return []; }
};
const write = <T,>(key: string, rows: T[]) => {
  try { localStorage.setItem(key, JSON.stringify(rows.slice(0, 300))); } catch { /* quota */ }
};

export const reportId = () =>
  "RPT-" + Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 5).toUpperCase();

/** Permanent base on the Cloudflare deployment. Returns null when unavailable. */
async function basePost(payload: Record<string, unknown>): Promise<{ id: string } | null> {
  try {
    const r = await fetch("/api/base", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as { ok?: boolean; record?: { id?: string } };
    return d?.ok && d.record?.id ? { id: d.record.id } : null;
  } catch {
    return null;
  }
}

export async function fileReport(input: Omit<Report, "id" | "status" | "createdAt">): Promise<Report> {
  const report: Report = { ...input, id: reportId(), status: "open", createdAt: Date.now() };
  write(REPORT_KEY, [report, ...read<Report>(REPORT_KEY)]);
  // Permanent base: the ticket survives a redeploy and opens on any device.
  const saved = await basePost({ kind: "report", type: input.kind, body: `${input.title}: ${input.detail}`, author: input.area || "Applicant", page: input.caseId ?? "" });
  if (saved) report.id = saved.id;
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.from("problem_reports").insert({
        ticket: report.id,
        kind: report.kind,
        title: report.title,
        detail: report.detail,
        case_id: report.caseId ?? null,
        area: report.area ?? null,
        status: report.status,
        created_by: data.user.id,
      });
    }
  } catch { /* stays local, the ticket number is still valid */ }
  return report;
}

export const listReports = (): Report[] => read<Report>(REPORT_KEY);

export async function updateReport(id: string, status: Report["status"]): Promise<void> {
  write(REPORT_KEY, read<Report>(REPORT_KEY).map((r) => (r.id === id ? { ...r, status } : r)));
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.from("problem_reports").update({ status }).eq("ticket", id);
  } catch { /* local only */ }
}

export const listComments = (target: string): Comment[] =>
  read<Comment>(COMMENT_KEY).filter((c) => c.target === target);

export async function addComment(target: string, body: string, author = "You"): Promise<Comment | null> {
  // An empty comment is not a comment. Refuse it rather than storing whitespace.
  if (!body.trim()) return null;
  const comment: Comment = {
    id: crypto.randomUUID?.() ?? String(Date.now()),
    target, body: body.trim(), author, createdAt: Date.now(),
  };
  write(COMMENT_KEY, [comment, ...read<Comment>(COMMENT_KEY)]);
  const saved = await basePost({ kind: "comment", target, body: comment.body, author });
  if (saved) comment.id = saved.id;
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.from("comments").insert({
        target, body: comment.body, author, created_by: data.user.id,
      });
    }
  } catch { /* local only */ }
  return comment;
}

/** Live updates for one target. Returns an unsubscribe function. */
export function watchComments(target: string, onChange: (rows: Comment[]) => void): () => void {
  onChange(listComments(target));
  let channel: { unsubscribe: () => void } | null = null;
  try {
    channel = supabase
      .channel(`comments:${target}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `target=eq.${target}` }, () => {
        onChange(listComments(target));
      })
      .subscribe();
  } catch { /* no realtime, the local list still renders */ }
  return () => { try { channel?.unsubscribe(); } catch { /* already gone */ } };
}
