// @ts-nocheck
/**
 * "My stuff" people & access.
 *
 * The owner adds a teammate by email (shakil@visahobe.com is one tap away),
 * makes them co-admin, chooses the areas they may open, and decides whether they
 * may open and control the owner's devices. Everything syncs through Neon, so a
 * change here is live on the teammate's screen within a few seconds.
 */
import { useEffect, useState } from "react";
import { Check, ChevronRight, Eye, Loader2, Monitor, Plus, Radio, ShieldCheck, Smartphone, Trash2, UserPlus } from "lucide-react";
import {
  ALL_AREAS, addMember, previewEmail, removeMember, setPreviewEmail, updateMember, useTeam, type Member,
} from "../lib/team";

const AREA_LABEL: Record<string, string> = {
  agents: "Agents", build: "Build", repos: "Repositories", skills: "Skills", drive: "Google Drive",
  browser: "Computer & Browser", remote: "Remote devices", brain: "Brain", automations: "Automations",
  routines: "Routines", connections: "Connections", settings: "Settings",
};

const ROLE_LABEL: Record<string, string> = { co_admin: "Co-admin", sub_admin: "Sub-admin", viewer: "Viewer" };

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? "bg-[#34c759]" : "bg-black/15"}`}
    >
      <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-[2px]"}`} />
    </button>
  );
}

export default function TeamAccess() {
  const st = useTeam();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("co_admin");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const preview = previewEmail();

  const add = async (addr: string, who?: string) => {
    setErr(null);
    if (!addr.trim()) { setErr("Type an email first"); return; }
    setBusy("add");
    const d = await addMember(addr.trim(), who, role);
    setBusy("");
    if (!d?.ok) { setErr(String(d?.error || "Could not add that person").slice(0, 140)); return; }
    setEmail("");
  };

  const patch = async (m: Member, p: Record<string, any>) => {
    setBusy(`u${m.id}`);
    await updateMember(m.id, p);
    setBusy("");
  };

  return (
    <div className="space-y-4 pb-2">
      <div className="flex items-center gap-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label2">
        <ShieldCheck size={15} /> People with access
        <span className="ml-auto flex items-center gap-1.5 text-[11.5px] font-medium normal-case tracking-normal text-[#248a3d]">
          <Radio size={12} className="animate-pulse" /> live
        </span>
      </div>

      <div className="rounded-[14px] bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void add(email); }}
            placeholder="teammate@visahobe.com"
            className="h-11 min-w-0 flex-1 rounded-[12px] bg-fill px-3 text-[16px] outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="h-11 rounded-[12px] bg-fill px-2.5 text-[14px] font-medium outline-none">
            <option value="co_admin">Co-admin</option>
            <option value="sub_admin">Sub-admin</option>
            <option value="viewer">Viewer</option>
          </select>
          <button onClick={() => void add(email)} disabled={busy === "add"} className="press flex h-11 items-center gap-1.5 rounded-[12px] bg-[#007aff] px-4 text-[15px] font-semibold text-white disabled:opacity-60">
            {busy === "add" ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} Add
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] text-label2">Quick add:</span>
          {["shakil@visahobe.com", "rayhan@visahobe.com", "liman@visahobe.com"].map((e) => (
            <button key={e} onClick={() => void add(e, e.split("@")[0])} className="press rounded-full bg-[#007aff]/10 px-2.5 py-1 text-[12.5px] font-semibold text-[#007aff]">
              {e}
            </button>
          ))}
        </div>
        {err && <div className="mt-2 rounded-[10px] bg-[#ff3b30]/10 px-3 py-2 text-[13px] text-[#c4271d]">{err}</div>}
      </div>

      {st.loading && !st.team.length && (
        <div className="flex items-center justify-center gap-2 py-6 text-[13.5px] text-label2"><Loader2 size={15} className="animate-spin" /> Loading people…</div>
      )}

      {st.team.map((m) => {
        const open = openId === m.id;
        const areas = Array.isArray(m.areas) ? m.areas : [];
        return (
          <div key={m.id} className="overflow-hidden rounded-[14px] bg-surface">
            <button onClick={() => setOpenId(open ? null : m.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#5e5ce6]/12 text-[15px] font-bold text-[#5e5ce6]">
                {(m.name || m.member_email)[0]?.toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{m.name || m.member_email.split("@")[0]}</span>
                <span className="block truncate text-[12.5px] text-label2">{m.member_email}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#007aff]/12 px-2 py-0.5 text-[11.5px] font-semibold text-[#007aff]">{ROLE_LABEL[m.role] || m.role}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${m.status === "active" ? "bg-[#34c759]/15 text-[#248a3d]" : "bg-black/10 text-label2"}`}>{m.status}</span>
                  {m.device_access && <span className="rounded-full bg-[#5e5ce6]/12 px-2 py-0.5 text-[11.5px] font-semibold text-[#5e5ce6]">devices</span>}
                  {m.display_control && <span className="rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[11.5px] font-semibold text-[#a05a00]">display</span>}
                </span>
              </span>
              <ChevronRight size={17} className={`shrink-0 text-label2 transition-transform ${open ? "rotate-90" : ""}`} />
            </button>

            {open && (
              <div className="border-t border-black/5 px-3 pb-3">
                <div className="flex items-center gap-3 py-3">
                  <span className="flex-1 text-[14.5px]">Can open and control my devices</span>
                  <Toggle on={!!m.device_access} label="Device access" onChange={(v) => void patch(m, { deviceAccess: v })} />
                </div>
                <div className="flex items-center gap-3 pb-3 shadow-[inset_0_-0.5px_0_var(--sep)]">
                  <span className="flex-1 text-[14.5px]">Can control my display</span>
                  <Toggle on={!!m.display_control} label="Display control" onChange={(v) => void patch(m, { displayControl: v })} />
                </div>
                <div className="pt-3 text-[12.5px] font-semibold uppercase tracking-wide text-label2">Areas</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALL_AREAS.map((a) => {
                    const on = areas.includes(a) || (m.role === "co_admin" && !areas.length);
                    return (
                      <button
                        key={a}
                        onClick={() => {
                          const next = on ? areas.filter((x) => x !== a) : [...new Set([...areas, a])];
                          void patch(m, { areas: next.length ? next : ["agents"] });
                        }}
                        className={`press rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${on ? "bg-[#007aff] text-white" : "bg-fill text-label2"}`}
                      >
                        {AREA_LABEL[a] || a}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => setPreviewEmail(preview === m.member_email ? null : m.member_email)}
                    className={`press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] font-semibold ${preview === m.member_email ? "bg-[#5e5ce6] text-white" : "bg-fill text-label"}`}
                  >
                    {preview === m.member_email ? <Check size={14} /> : <Eye size={14} />}
                    {preview === m.member_email ? "Previewing dashboard" : "Preview dashboard"}
                  </button>
                  <button onClick={() => void patch(m, { status: m.status === "active" ? "paused" : "active" })} className="press rounded-full bg-fill px-3 py-1.5 text-[13.5px] font-semibold text-label">
                    {m.status === "active" ? "Pause access" : "Resume access"}
                  </button>
                  <button
                    onClick={() => { if (confirm(`Remove ${m.member_email}?`)) void removeMember(m.id); }}
                    className="press ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#ff3b30]/10 text-[#ff3b30]"
                    aria-label="Remove"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                {busy === `u${m.id}` && <div className="mt-2 text-[12px] text-label2">Saving…</div>}
              </div>
            )}
          </div>
        );
      })}

      {!!st.shared.length && (
        <div className="rounded-[14px] bg-surface p-3">
          <div className="text-[13px] font-semibold uppercase tracking-wide text-label2">Workspaces shared with you</div>
          {st.shared.map((m) => (
            <div key={m.id} className="mt-2 flex items-center gap-2 text-[14px]">
              <Monitor size={15} className="text-[#5e5ce6]" />
              <span className="min-w-0 flex-1 truncate">{m.owner_email}</span>
              <span className="rounded-full bg-fill px-2 py-0.5 text-[11.5px] font-semibold text-label2">{ROLE_LABEL[m.role] || m.role}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 px-1 text-[12.5px] leading-snug text-label2">
        <Smartphone size={14} className="mt-0.5 shrink-0" />
        Changes sync in real time. A co-admin signs in with their own email and lands straight in this workspace with the areas you granted.
      </div>
    </div>
  );
}
