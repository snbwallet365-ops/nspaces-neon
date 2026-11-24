// @ts-nocheck
import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, Check, X } from "lucide-react";
import {
  AREAS, SEATS, approvals, auditLog, canSee, currentSeat, decideApproval,
  generateTempPassword, isSuperAdmin, matrix, subscribeRbac, toggleVisibility, type AreaId,
} from "../lib/rbac";

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-3 px-4 py-3 text-[14px]">{children}</div>;
}

export default function AccessControl() {
  const [, bump] = useState(0);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const seat = currentSeat();
  const admin = isSuperAdmin(seat?.email);
  const m = matrix();

  useEffect(() => subscribeRbac(() => bump((n) => n + 1)), []);

  if (!admin) {
    return (
      <div className="mx-4 my-4 rounded-2xl bg-black/[0.04] p-4 text-[13.5px] text-label2">
        Only the Super Admin can change who sees what. Your seat: {seat?.email ?? "not signed in"}.
      </div>
    );
  }

  const pending = approvals().filter((a) => a.status === "pending");

  return (
    <div className="space-y-5 px-4 pb-6">
      <div>
        <div className="mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label2">
          <ShieldCheck size={15} /> Visibility matrix
        </div>
        <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/70">
          {SEATS.map((s) => (
            <div key={s.email} className="px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="text-[14px] font-semibold">{s.name}</div>
                <span className="rounded-full bg-[#0a84ff]/12 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#0a84ff]">
                  {s.role === "super_admin" ? "Super Admin" : "Sub-Admin"}
                </span>
                <span className="ml-auto text-[11.5px] text-label3">{s.email}</span>
              </div>
              {s.role === "super_admin" ? (
                <div className="mt-1 text-[12px] text-label2">Every area, always on. Matrix owner.</div>
              ) : (
                <>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {s.scope.map((x) => (
                      <span key={x} className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[11px] text-label2">{x}</span>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {AREAS.filter((a) => a.id !== "vault" && a.id !== "deploy" && a.id !== "audit").map((a) => {
                      const on = canSee(s.email, a.id as AreaId);
                      return (
                        <button
                          key={a.id}
                          onClick={() => toggleVisibility(s.email, a.id as AreaId)}
                          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition ${
                            on ? "bg-[#34c759]/15 text-[#1f8a3b]" : "bg-black/[0.05] text-label3"
                          }`}
                        >
                          {on ? <Eye size={12} /> : <EyeOff size={12} />}
                          {a.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => setTemp({ email: s.email, password: generateTempPassword() })}
                    className="mt-2 flex items-center gap-1 text-[12px] font-semibold text-[#0a84ff]"
                  >
                    <KeyRound size={12} /> Generate temp password
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {temp && (
        <div className="rounded-2xl bg-[#0a84ff]/8 p-4 text-[13px]">
          <div className="font-semibold">{temp.email}</div>
          <div className="mt-1 font-mono text-[15px] tracking-wide">{temp.password}</div>
          <div className="mt-1 text-[11.5px] text-label2">
            Shown once. Hand it over directly, then have them change it on first sign-in. Shared inbox: Contact@visahobe.com
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label2">
          Waiting for approval ({pending.length})
        </div>
        <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/70">
          {pending.length === 0 && <Row><span className="text-label2">Nothing parked. Emails, posts, payments, deletes and submissions land here first.</span></Row>}
          {pending.map((a) => (
            <Row key={a.id}>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{a.label}</div>
                <div className="truncate text-[12px] text-label2">{a.detail}</div>
                <div className="text-[11px] text-label3">{a.requestedBy}</div>
              </div>
              <button onClick={() => decideApproval(a.id, "approved")} className="rounded-full bg-[#34c759]/15 p-2 text-[#1f8a3b]"><Check size={15} /></button>
              <button onClick={() => decideApproval(a.id, "rejected")} className="rounded-full bg-[#ff3b30]/12 p-2 text-[#d70015]"><X size={15} /></button>
            </Row>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label2">Audit log</div>
        <div className="max-h-56 divide-y divide-black/5 overflow-y-auto rounded-2xl bg-white/70">
          {auditLog().slice(0, 40).map((e, i) => (
            <Row key={i}>
              <span className="w-[130px] shrink-0 text-[11.5px] text-label3">{new Date(e.at).toLocaleString()}</span>
              <span className="min-w-0 flex-1 truncate">{e.what}</span>
              <span className="shrink-0 text-[11px] text-label3">{e.by}</span>
            </Row>
          ))}
          {auditLog().length === 0 && <Row><span className="text-label2">No entries yet.</span></Row>}
        </div>
      </div>
    </div>
  );
}
