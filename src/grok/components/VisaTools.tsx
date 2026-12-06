// @ts-nocheck
import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardList, Copy, FileCheck2, Plus, Trash2, Wallet, AlertTriangle, XCircle, Info } from "lucide-react";
import { documentChecklist, fundsCheck, passportCheck, schengenWindow, type Purpose } from "../lib/visa/toolkit";
import { useRuntime } from "../lib/store";
import { cn } from "../utils/cn";

type Tool = "passport" | "docs" | "funds" | "schengen";

const TABS: { id: Tool; label: string; icon: any }[] = [
  { id: "passport", label: "Passport", icon: FileCheck2 },
  { id: "docs", label: "Documents", icon: ClipboardList },
  { id: "funds", label: "Funds", icon: Wallet },
  { id: "schengen", label: "90/180", icon: CalendarDays },
];

const PURPOSES: { id: Purpose; label: string }[] = [
  { id: "tourist", label: "Tourist" },
  { id: "business", label: "Business" },
  { id: "student", label: "Student" },
  { id: "work", label: "Work" },
  { id: "family", label: "Family" },
  { id: "medical", label: "Medical" },
  { id: "transit", label: "Transit" },
];

const field = "w-full rounded-[12px] bg-fill px-3 py-2.5 text-[14px] text-label outline-none placeholder:text-label3 focus:ring-2 focus:ring-[#007aff]/25";

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[11.5px] font-semibold text-label2">{children}</span>;
}

function Result({ level, children }: { level: "pass" | "warn" | "fail" | "unknown"; children: React.ReactNode }) {
  const map = {
    pass: { c: "#1f9d47", bg: "rgba(52,199,89,.12)", I: CheckCircle2 },
    warn: { c: "#b96b00", bg: "rgba(255,149,0,.14)", I: AlertTriangle },
    fail: { c: "#d6291f", bg: "rgba(255,59,48,.12)", I: XCircle },
    unknown: { c: "#5f6270", bg: "rgba(120,120,128,.14)", I: Info },
  }[level];
  return (
    <div role="status" className="mt-3 flex items-start gap-2.5 rounded-[14px] px-3 py-3 text-[13px] leading-relaxed" style={{ background: map.bg, color: map.c }}>
      <map.I size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-label">{children}</div>
    </div>
  );
}

export default function VisaTools() {
  const toast = useRuntime((s) => s.showToast);
  const [tool, setTool] = useState<Tool>("passport");

  // passport
  const [pDest, setPDest] = useState("Dubai");
  const [pExp, setPExp] = useState("");
  const [pDep, setPDep] = useState("");
  const [pPages, setPPages] = useState("");
  const pRes = useMemo(() => (pExp && pDep ? passportCheck({ destination: pDest, expiry: pExp, departure: pDep, blankPages: pPages === "" ? undefined : Number(pPages) }) : null), [pDest, pExp, pDep, pPages]);

  // docs
  const [dDest, setDDest] = useState("Germany");
  const [dPurpose, setDPurpose] = useState<Purpose>("tourist");
  const [dSelf, setDSelf] = useState(false);
  const [dMinor, setDMinor] = useState(false);
  const list = useMemo(() => documentChecklist({ destination: dDest, purpose: dPurpose, selfEmployed: dSelf, minor: dMinor }), [dDest, dPurpose, dSelf, dMinor]);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  // funds
  const [fDest, setFDest] = useState("UK");
  const [fDays, setFDays] = useState("10");
  const [fBal, setFBal] = useState("");
  const [fPeople, setFPeople] = useState("1");
  const fRes = useMemo(() => (fBal !== "" && Number(fDays) > 0 ? fundsCheck({ destination: fDest, days: Number(fDays), balanceUsd: Number(fBal), travellers: Number(fPeople) || 1 }) : null), [fDest, fDays, fBal, fPeople]);

  // schengen
  const [stays, setStays] = useState<{ entry: string; exit: string }[]>([{ entry: "", exit: "" }]);
  const [ref, setRef] = useState(new Date().toISOString().slice(0, 10));
  const valid = stays.filter((s) => s.entry && s.exit);
  const sRes = useMemo(() => (valid.length ? schengenWindow(valid, ref) : null), [stays, ref]);

  const copyList = async () => {
    const text = `${list.destination} · ${dPurpose} visa checklist\n\n` + list.items.map((i) => `[${ticked[i.name] ? "x" : " "}] ${i.name}${i.critical ? " (critical)" : ""}`).join("\n") + "\n\n" + list.notes.join("\n");
    try { await navigator.clipboard.writeText(text); toast("Checklist copied"); } catch { toast("Could not copy"); }
  };

  const done = list.items.filter((i) => ticked[i.name]).length;

  return (
    <section className="rounded-[20px] border border-line bg-card p-4 shadow-[0_1px_2px_rgba(16,24,40,.05)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15.5px] font-semibold text-label">Visa tools</h2>
        <span className="text-[11.5px] text-label3">Works offline</span>
      </div>
      <div className="mt-3 flex gap-1 rounded-[14px] bg-fill p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tool === t.id} onClick={() => setTool(t.id)}
            className={cn("press flex flex-1 items-center justify-center gap-1.5 rounded-[11px] py-2 text-[12.5px] font-semibold transition-all", tool === t.id ? "bg-[var(--surface)] text-label shadow-sm" : "text-label2")}>
            <t.icon size={14} />{t.label}
          </button>
        ))}
      </div>

      {tool === "passport" && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><Label>Destination</Label><input className={field} value={pDest} onChange={(e) => setPDest(e.target.value)} placeholder="Dubai, Germany, UK…" /></label>
            <label><Label>Blank pages (optional)</Label><input className={field} type="number" min="0" inputMode="numeric" value={pPages} onChange={(e) => setPPages(e.target.value)} placeholder="e.g. 4" /></label>
            <label><Label>Passport expiry</Label><input className={field} type="date" value={pExp} onChange={(e) => setPExp(e.target.value)} /></label>
            <label><Label>Departure date</Label><input className={field} type="date" value={pDep} onChange={(e) => setPDep(e.target.value)} /></label>
          </div>
          {!pRes && <p className="text-[12.5px] text-label2">Enter both dates to check validity.</p>}
          {pRes && (
            <Result level={pRes.level}>
              <div className="font-semibold">{pRes.level === "pass" ? "Passport is fine" : pRes.level === "fail" ? "Renew before travel" : pRes.level === "warn" ? "Check this" : "Cannot decide"}</div>
              <div className="mt-0.5">{pRes.message}</div>
              {pRes.official && <div className="mt-1 text-[11.5px] text-label2">Confirm at {pRes.official}</div>}
            </Result>
          )}
        </div>
      )}

      {tool === "docs" && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><Label>Destination</Label><input className={field} value={dDest} onChange={(e) => { setDDest(e.target.value); setTicked({}); }} placeholder="Germany, USA, Malaysia…" /></label>
            <label><Label>Purpose</Label>
              <select className={field} value={dPurpose} onChange={(e) => { setDPurpose(e.target.value as Purpose); setTicked({}); }}>
                {PURPOSES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-4 text-[13px] text-label">
            <label className="flex items-center gap-2"><input type="checkbox" checked={dSelf} onChange={(e) => setDSelf(e.target.checked)} /> Self-employed</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={dMinor} onChange={(e) => setDMinor(e.target.checked)} /> Under 18</label>
          </div>
          <div className="flex items-center justify-between text-[12.5px] text-label2">
            <span>{done} of {list.items.length} ready · {list.destination}</span>
            <button onClick={copyList} className="press flex items-center gap-1 rounded-full bg-fill px-2.5 py-1 font-semibold text-label"><Copy size={12} />Copy</button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-fill"><div className="h-full rounded-full bg-[#34c759] transition-all" style={{ width: `${Math.round((done / list.items.length) * 100)}%` }} /></div>
          <ul className="space-y-1.5">
            {list.items.map((i) => (
              <li key={i.name}>
                <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-[12px] px-3 py-2.5 transition-colors", ticked[i.name] ? "bg-[#34c759]/10" : "bg-fill/60")}>
                  <input type="checkbox" className="mt-1" checked={!!ticked[i.name]} onChange={(e) => setTicked((t) => ({ ...t, [i.name]: e.target.checked }))} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium text-label">{i.name}{i.critical && <span className="ml-1.5 rounded-full bg-[#ff3b30]/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#d6291f]">critical</span>}</span>
                    <span className="block text-[12px] text-label2">{i.why}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <ul className="space-y-1 text-[12px] text-label2">{list.notes.map((n, k) => <li key={k}>• {n}</li>)}</ul>
          {list.official && <p className="text-[11.5px] text-label3">Official source: {list.official}</p>}
        </div>
      )}

      {tool === "funds" && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label><Label>Destination</Label><input className={field} value={fDest} onChange={(e) => setFDest(e.target.value)} placeholder="UK, Malaysia…" /></label>
            <label><Label>Days of stay</Label><input className={field} type="number" min="1" inputMode="numeric" value={fDays} onChange={(e) => setFDays(e.target.value)} /></label>
            <label><Label>Bank balance (USD)</Label><input className={field} type="number" min="0" inputMode="decimal" value={fBal} onChange={(e) => setFBal(e.target.value)} placeholder="e.g. 3500" /></label>
            <label><Label>Travellers</Label><input className={field} type="number" min="1" inputMode="numeric" value={fPeople} onChange={(e) => setFPeople(e.target.value)} /></label>
          </div>
          {!fRes && <p className="text-[12.5px] text-label2">Enter the balance to compare with the planning estimate.</p>}
          {fRes && (
            <Result level={fRes.ok ? "pass" : "warn"}>
              <div className="font-semibold">{fRes.ok ? "Balance looks sufficient" : `Short by about USD ${fRes.gap}`}</div>
              <div className="mt-0.5">{fRes.message}</div>
              <div className="mt-1 text-[11.5px] text-label2">Planning figure only. The embassy decides the real requirement.</div>
            </Result>
          )}
        </div>
      )}

      {tool === "schengen" && (
        <div className="mt-4 space-y-3">
          <label className="block"><Label>Count back from</Label><input className={field} type="date" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
          <div className="space-y-2">
            {stays.map((s, i) => (
              <div key={i} className="flex items-end gap-2">
                <label className="min-w-0 flex-1"><Label>Entry</Label><input className={field} type="date" value={s.entry} onChange={(e) => setStays(stays.map((x, j) => (j === i ? { ...x, entry: e.target.value } : x)))} /></label>
                <label className="min-w-0 flex-1"><Label>Exit</Label><input className={field} type="date" value={s.exit} onChange={(e) => setStays(stays.map((x, j) => (j === i ? { ...x, exit: e.target.value } : x)))} /></label>
                <button onClick={() => setStays(stays.length > 1 ? stays.filter((_, j) => j !== i) : [{ entry: "", exit: "" }])} aria-label="Remove stay" className="press mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-fill text-label2"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
          <button onClick={() => setStays([...stays, { entry: "", exit: "" }])} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-label"><Plus size={13} />Add a stay</button>
          {!sRes && <p className="text-[12.5px] text-label2">Add at least one stay with both dates.</p>}
          {sRes && (
            <Result level={sRes.ok ? (sRes.remaining < 15 ? "warn" : "pass") : "fail"}>
              <div className="font-semibold">{sRes.usedDays} of 90 days used</div>
              <div className="mt-0.5">{sRes.message}</div>
              <div className="mt-1 text-[11.5px] text-label2">Window {sRes.windowStart} to {sRes.windowEnd}.</div>
            </Result>
          )}
        </div>
      )}
    </section>
  );
}
