// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { Plus, X, FileText, Upload, ShieldCheck, Clock, ChevronRight, Users, BarChart3, Loader2 } from "lucide-react";
import {
  COUNTRIES, STATUS_LABEL, STATUS_TINT, VISA_TYPES, baseChecklist, createCase, isAdmin,
  listCases, listDocuments, signedDocUrl, updateCase, uploadDocument, weeklyStats, type CaseDoc, type VisaCase,
} from "../lib/cases";
import { useRuntime } from "../lib/store";
import { cn } from "../utils/cn";
import CommentThread from "./CommentThread";
import { assessAustralia } from "../lib/visa/eligibility";
import { moduleFor, evidencePlan } from "../lib/visa/knowledge";
import { coverSheet, documentIndex, qualityControl, qcReportMarkdown } from "../lib/visa/pdfDocs";
import { makePdf } from "../lib/pdf";

export default function CasesView() {
  const toast = useRuntime((s) => s.showToast);
  const [rows, setRows] = useState<VisaCase[]>([]);
  const [source, setSource] = useState<"cloud" | "device">("device");
  const [admin, setAdmin] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<VisaCase | null>(null);
  const [docs, setDocs] = useState<CaseDoc[]>([]);
  const [busy, setBusy] = useState("");
  const [stats, setStats] = useState<any>(null);
  const [statsSource, setStatsSource] = useState("device");
  const [form, setForm] = useState({ title: "", country: COUNTRIES[0], visa_type: VISA_TYPES[0], description: "", passport: "Bangladesh" });

  const refresh = async (all = showAll) => {
    setLoading(true);
    const res = await listCases({ all });
    setRows(res.rows);
    setSource(res.source);
    const s = await weeklyStats(res.rows);
    setStats(s.stats);
    setStatsSource(s.source);
    setLoading(false);
  };

  useEffect(() => {
    void (async () => {
      setAdmin(await isAdmin());
      await refresh(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checklist = useMemo(() => (open ? baseChecklist(open) : []), [open]);

  async function submitCase() {
    if (!form.title.trim()) return toast("Give the case a title");
    setBusy("create");
    try {
      const created = await createCase(form);
      setForm({ title: "", country: COUNTRIES[0], visa_type: VISA_TYPES[0], description: "", passport: "Bangladesh" });
      setCreating(false);
      await refresh();
      toast("Case created");
      setOpen(created);
    } catch (e) {
      toast((e as Error).message.slice(0, 90));
    } finally {
      setBusy("");
    }
  }

  async function openCase(c: VisaCase) {
    setOpen(c);
    setDocs(await listDocuments(c.id));
  }

  async function onUpload(file: File) {
    if (!open) return;
    setBusy("upload");
    try {
      await uploadDocument(open.id, file);
      setDocs(await listDocuments(open.id));
      toast("Document uploaded to private storage");
    } catch (e) {
      toast((e as Error).message.slice(0, 90));
    } finally {
      setBusy("");
    }
  }

  async function setStatus(c: VisaCase, status: VisaCase["status"]) {
    await updateCase(c.id, { status });
    await refresh();
    setOpen({ ...c, status });
    toast(`Status → ${STATUS_LABEL[status]}`);
  }

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 pb-24 pt-4">
      <div className="flex items-center gap-2">
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">Visa cases</h1>
        <span className="rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-label2">
          {source === "cloud" ? "cloud" : "this device"}
        </span>
        <div className="flex-1" />
        <button onClick={() => setCreating(true)} className="press flex h-9 items-center gap-1.5 rounded-full bg-[#0a84ff] px-3.5 text-[13.5px] font-semibold text-white">
          <Plus size={15} /> New case
        </button>
      </div>

      {admin && (
        <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-fill px-3 py-2">
          <ShieldCheck size={15} className="text-[#34c759]" />
          <span className="text-[12.5px] font-medium">Admin review</span>
          <button
            onClick={() => { const next = !showAll; setShowAll(next); void refresh(next); }}
            className={cn("ml-auto rounded-full px-3 py-1 text-[12px] font-semibold", showAll ? "bg-[#34c759] text-white" : "bg-surface text-label")}
          >
            {showAll ? "All applicants" : "Only mine"}
          </button>
        </div>
      )}

      {stats && (
        <div className="mt-3 rounded-[18px] border border-sep bg-surface p-4">
          <div className="flex items-center gap-2">
            <BarChart3 size={15} className="text-[#0a84ff]" />
            <span className="text-[13.5px] font-semibold">This week</span>
            <span className="ml-auto text-[11px] text-label2">{statsSource === "cloud" ? "live" : "device log"}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Tasks run", stats.started],
              ["Completed", stats.completed],
              ["Success", `${stats.successRate}%`],
              ["New cases", stats.casesThisWeek],
            ].map(([l, v]) => (
              <div key={String(l)} className="rounded-[12px] bg-grouped px-3 py-2">
                <div className="text-[11px] text-label2">{l}</div>
                <div className="text-[16px] font-bold">{v}</div>
              </div>
            ))}
          </div>
          {stats.byAgent?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stats.byAgent.map((a: any) => (
                <span key={a.agent} className="rounded-full bg-fill px-2 py-0.5 text-[11px] text-label2">{a.agent} · {a.count}</span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 space-y-2">
        {loading && <div className="flex items-center gap-2 py-6 text-[13px] text-label2"><Loader2 size={15} className="animate-spin" /> Loading cases…</div>}
        {!loading && rows.length === 0 && (
          <div className="rounded-[18px] border border-sep bg-surface p-6 text-center">
            <FileText size={22} className="mx-auto text-label3" />
            <div className="mt-2 text-[14px] font-semibold">No cases yet</div>
            <div className="mt-1 text-[12.5px] text-label2">Create the first case to start document checks and agent work.</div>
          </div>
        )}
        {rows.map((c) => (
          <button key={c.id} onClick={() => void openCase(c)} className="press flex w-full items-center gap-3 rounded-[16px] border border-sep bg-surface px-4 py-3 text-left">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px]" style={{ background: `${STATUS_TINT[c.status]}18`, color: STATUS_TINT[c.status] }}>
              <FileText size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-semibold">{c.title}</span>
              <span className="block truncate text-[12px] text-label2">{c.country} · {c.visa_type}{c.applicant ? ` · ${c.applicant}` : ""}</span>
            </span>
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={{ background: `${STATUS_TINT[c.status]}18`, color: STATUS_TINT[c.status] }}>
              {STATUS_LABEL[c.status]}
            </span>
            <ChevronRight size={15} className="shrink-0 text-label3" />
          </button>
        ))}
      </div>

      {/* create drawer */}
      {creating && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center" onClick={() => setCreating(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[520px] rounded-t-[22px] bg-surface p-5 sm:rounded-[22px]">
            <div className="mb-3 flex items-center">
              <h2 className="flex-1 text-[18px] font-bold">New visa case</h2>
              <button onClick={() => setCreating(false)} className="press grid h-8 w-8 place-items-center rounded-full bg-fill"><X size={16} /></button>
            </div>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Case title, e.g. Abbas · Singapore visitor" className="input mb-2 w-full" />
            <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="input mb-2 w-full">
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={form.passport} onChange={(e) => setForm({ ...form, passport: e.target.value })} className="input mb-2 w-full" aria-label="Passport nationality">
              {["Bangladesh", "Netherlands", "United States", "Other"].map((c) => <option key={c} value={c}>{c} passport</option>)}
            </select>
            <select value={form.visa_type} onChange={(e) => setForm({ ...form, visa_type: e.target.value })} className="input mb-2 w-full">
              {VISA_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Applicant notes (optional)" rows={3} className="input mb-3 w-full" />
            <button onClick={() => void submitCase()} disabled={busy === "create"} className="press flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#0a84ff] text-[15px] font-semibold text-white disabled:opacity-60">
              {busy === "create" ? <Loader2 size={17} className="animate-spin" /> : "Create case"}
            </button>
          </div>
        </div>
      )}

      {/* case detail */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center" onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[88dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[22px] bg-surface p-5 sm:rounded-[22px]">
            <div className="mb-1 flex items-center">
              <h2 className="flex-1 text-[18px] font-bold">{open.title}</h2>
              <button onClick={() => setOpen(null)} className="press grid h-8 w-8 place-items-center rounded-full bg-fill"><X size={16} /></button>
            </div>
            <p className="text-[12.5px] text-label2">{open.country} · {open.visa_type} · {new Date(open.created_at).toLocaleDateString()}</p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(Object.keys(STATUS_LABEL) as VisaCase["status"][]).map((s) => (
                <button key={s} onClick={() => void setStatus(open, s)} className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-semibold", open.status === s ? "text-white" : "bg-fill text-label2")} style={open.status === s ? { background: STATUS_TINT[s] } : undefined}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>

            {open.country === "Australia" && (() => {
              const r = assessAustralia(open.applicant || "Bangladesh");
              return (
                <div className="mt-4 rounded-[12px] bg-grouped p-3">
                  <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={14} className="text-[#0a84ff]" /> Assessed route</div>
                  <div className="text-[13px] font-semibold">{r.visaName}</div>
                  <div className="mt-0.5 text-[11.5px] text-label2">{r.channel}</div>
                  <div className="mt-1.5 text-[11px] leading-relaxed text-label3">{r.disclaimer}</div>
                </div>
              );
            })()}

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><FileText size={14} className="text-[#34c759]" /> Case file</div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => {
                  const mod = moduleFor(open.country);
                  if (!mod) return toast("No verified module for this country yet");
                  const facts = { caseId: open.id, country: open.country, passport: open.applicant || "Bangladesh", purpose: "Tourism", supplied: docs.map((d) => d.name.toLowerCase()), state: "intake" as const, audit: [] };
                  const draft = coverSheet(facts, open.country === "Australia" ? assessAustralia(facts.passport) : null, mod);
                  const qc = qualityControl(draft.markdown, facts);
                  if (!qc.pass) return toast("Quality control blocked this file: " + qc.issues.map((i) => i.code).join(", "));
                  const pdf = makePdf(draft.title, draft.markdown + "\n\n" + qcReportMarkdown(qc, facts));
                  window.open(pdf.url, "_blank");
                }} className="press rounded-full bg-[#34c759]/12 px-3 py-1.5 text-[12px] font-semibold text-[#248a3d]">Generate case file PDF</button>
                <button onClick={() => {
                  const mod = moduleFor(open.country);
                  if (!mod) return toast("No verified module for this country yet");
                  const facts = { caseId: open.id, country: open.country, passport: open.applicant || "Bangladesh", purpose: "Tourism", supplied: docs.map((d) => d.name.toLowerCase()), state: "intake" as const, audit: [] };
                  const idx = documentIndex(facts, mod);
                  const pdf = makePdf(idx.title, idx.markdown);
                  window.open(pdf.url, "_blank");
                }} className="press rounded-full bg-fill px-3 py-1.5 text-[12px] font-semibold text-label2">Document index PDF</button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-label2">Drafts only, built from documents on file. Originals must come from the client or the issuing body. Nothing is submitted automatically.</p>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Clock size={14} className="text-[#ff9500]" /> Checklist</div>
              <div className="space-y-1.5">
                {checklist.map((it) => (
                  <div key={it.label} className="flex items-center gap-2 rounded-[10px] bg-grouped px-2.5 py-1.5">
                    <span className={cn("h-2 w-2 rounded-full", it.level === "critical" ? "bg-[#ff3b30]" : it.level === "recommended" ? "bg-[#ff9500]" : "bg-[#8e8e93]")} />
                    <span className="text-[12.5px]">{it.label}</span>
                    <span className="ml-auto text-[10.5px] uppercase text-label3">{it.level}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-label2">Baseline list only. AI analysis fills gaps once a Coarena key is configured on the server.</p>
            </div>

            <CommentThread target={`case:${open.id}`} title="Case comments" />

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Upload size={14} className="text-[#0a84ff]" /> Documents</div>
              <label className="press flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-dashed border-sep text-[12.5px] font-semibold text-label2">
                {busy === "upload" ? <Loader2 size={14} className="animate-spin" /> : <><Upload size={14} /> Upload PDF or image (max 20MB)</>}
                <input type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onUpload(f); e.target.value = ""; }} />
              </label>
              <div className="mt-2 space-y-1.5">
                {docs.length === 0 && <p className="text-[11.5px] text-label3">No documents yet.</p>}
                {docs.map((d) => (
                  <button key={d.id} onClick={async () => { const u = await signedDocUrl(d.path); if (u) window.open(u, "_blank"); else toast("Could not open the file"); }} className="press flex w-full items-center gap-2 rounded-[10px] bg-grouped px-2.5 py-2 text-left">
                    <FileText size={13} className="text-[#0a84ff]" />
                    <span className="min-w-0 flex-1 truncate text-[12.5px]">{d.name}</span>
                    <span className="text-[10.5px] text-label3">{d.size ? `${Math.round(d.size / 1024)} KB` : ""}</span>
                  </button>
                ))}
              </div>
            </div>

            {admin && showAll && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold"><Users size={14} className="text-[#af52de]" /> Admin note</div>
                <textarea defaultValue={open.admin_notes ?? ""} onBlur={async (e) => { await updateCase(open.id, { admin_notes: e.target.value }); toast("Note saved"); }} rows={2} placeholder="Internal note, never shown to the applicant" className="input w-full" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
