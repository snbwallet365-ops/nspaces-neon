// @ts-nocheck
import { useState } from "react";
import { Flag, Bug, Lightbulb, AlertTriangle, X, Check } from "lucide-react";
import { fileReport, type ReportKind } from "../lib/reports";
import { cn } from "../utils/cn";

const KINDS: { id: ReportKind; label: string; hint: string; I: typeof Bug; color: string }[] = [
  { id: "bug", label: "Bug", hint: "Something broke or looks wrong", I: Bug, color: "#ff3b30" },
  { id: "feature", label: "Feature", hint: "Something missing you need", I: Lightbulb, color: "#ff9500" },
  { id: "complaint", label: "Complaint", hint: "A case or service problem", I: AlertTriangle, color: "#af52de" },
];

/**
 * One form for bugs, feature requests and complaints. Filing it returns a ticket
 * number the user can quote to an admin; the report is queued locally first so a
 * closed network never loses it.
 */
export default function ReportDialog({ open, onClose, caseId }: { open: boolean; onClose: () => void; caseId?: string }) {
  const [kind, setKind] = useState<ReportKind>("bug");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  if (!open) return null;

  const submit = async () => {
    if (!title.trim() || !detail.trim()) return;
    setBusy(true);
    const r = await fileReport({ kind, title: title.trim(), detail: detail.trim(), caseId, area: "workspace" });
    setBusy(false);
    setTicket(r.id);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[520px] rounded-t-[24px] bg-surface p-5 sm:rounded-[24px]">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff9500]/15 text-[#ff9500]"><Flag size={16} /></span>
          <h2 className="flex-1 text-[17px] font-bold">Report a problem</h2>
          <button onClick={onClose} aria-label="Close" className="press grid h-8 w-8 place-items-center rounded-full bg-fill"><X size={15} /></button>
        </div>

        {ticket ? (
          <div className="py-6 text-center">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#34c759]/15 text-[#34c759]"><Check size={22} /></span>
            <p className="text-[15px] font-semibold">Report filed</p>
            <p className="mt-1 text-[13px] text-label2">Your ticket is <b>{ticket}</b>. An admin sees it in the admin panel and replies on the ticket thread.</p>
            <button onClick={onClose} className="press mt-5 rounded-full bg-label px-5 py-2 text-[14px] font-semibold text-[var(--surface)]">Done</button>
          </div>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {KINDS.map((k) => (
                <button key={k.id} onClick={() => setKind(k.id)} className={cn("press rounded-[16px] p-2.5 text-left", kind === k.id ? "bg-fill2 ring-1 ring-[var(--sep)]" : "bg-fill")}>
                  <span className="mb-1 flex h-7 w-7 items-center justify-center rounded-full" style={{ background: `${k.color}22`, color: k.color }}><k.I size={14} /></span>
                  <span className="block text-[13px] font-semibold">{k.label}</span>
                  <span className="block text-[10.5px] leading-tight text-label2">{k.hint}</span>
                </button>
              ))}
            </div>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short title" className="input mb-2 w-full" />
            <textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={4} placeholder="What happened, and what you expected" className="input mb-3 w-full resize-none" />
            {caseId && <p className="mb-2 text-[11.5px] text-label2">Attached to case {caseId}</p>}
            <button onClick={submit} disabled={busy || !title.trim() || !detail.trim()} className="press w-full rounded-full bg-label py-2.5 text-[14px] font-semibold text-[var(--surface)] disabled:opacity-40">
              {busy ? "Filing…" : "File report"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
