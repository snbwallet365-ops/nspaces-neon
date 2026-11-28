import { useMemo, useState } from "react";
import { Globe, Play, Pause, Hand, X, ChevronRight, Search, FileText, ShieldAlert, Clock } from "lucide-react";
import { COUNTRY_WORKFLOWS, DISCLAIMER, checklistText, readiness, type CountryWorkflow } from "../lib/workflows";
import { DEFAULT_ROUTINES, describeCadence, isDue, nextRun, resultText, runRoutine, type Routine } from "../lib/routines";
import { advance, cancel, mockExecutor, newSession, progress, takeover, type RunnerSession } from "../lib/browserRunner";
import { cn } from "../utils/cn";

const card = "rounded-[18px] border border-black/5 bg-white/70 p-4 shadow-[0_10px_30px_-18px_rgba(0,0,0,.25)] backdrop-blur-xl dark:border-white/10 dark:bg-white/5";

type Tab = "countries" | "routines" | "runner";

export default function OperationsView() {
  const [tab, setTab] = useState<Tab>("countries");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(COUNTRY_WORKFLOWS[0]?.id ?? null);
  const [present, setPresent] = useState<Record<string, string[]>>({});
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [digest, setDigest] = useState<string>("");
  const [session, setSession] = useState<RunnerSession | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_WORKFLOWS;
    return COUNTRY_WORKFLOWS.filter((w) => `${w.country} ${w.visa} ${w.formName ?? ""} ${w.purpose}`.toLowerCase().includes(q));
  }, [query]);

  const wf: CountryWorkflow | undefined = list.find((w) => w.id === openId) ?? list[0];
  const have = (id: string) => present[id] ?? [];
  const toggleDoc = (id: string, name: string) =>
    setPresent((p) => {
      const cur = p[id] ?? [];
      return { ...p, [id]: cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name] };
    });

  const startRun = (w: CountryWorkflow) => {
    const gates = w.steps.filter((s) => s.humanGate).map((s) => s.id);
    setSession(newSession(`${w.country} — ${w.visa}`, w.steps.map((s) => s.title)));
    setLog([`Session opened for ${w.country} — ${w.visa}`]);
    void runLoop(gates);
  };

  const runLoop = async (gates: string[]) => {
    const exec = mockExecutor(gates);
    let current: RunnerSession | null = session;
    // the loop reads the freshest session from state on each tick
    for (let i = 0; i < 40; i++) {
      const next = await new Promise<RunnerSession | null>((resolve) => {
        setSession((s) => {
          current = s;
          resolve(s);
          return s;
        });
      });
      if (!next || next.status === "needs-human" || next.status === "cancelled" || next.status === "done") return;
      const { session: after, event } = await advance(next, exec);
      setSession(after);
      setLog((l) => [...l, event.text]);
      if (after.status === "needs-human" || after.status === "cancelled" || after.status === "done") return;
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
      <header className="flex flex-wrap items-center gap-2">
        <Globe className="h-5 w-5 text-[#007aff]" />
        <h1 className="text-[19px] font-bold tracking-tight">Operations</h1>
        <div className="ml-auto flex gap-1 rounded-full bg-black/5 p-1 text-[12px] dark:bg-white/10">
          {(["countries", "routines", "runner"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={cn("press rounded-full px-3 py-1 font-semibold capitalize", tab === t ? "bg-white shadow-sm dark:bg-white/20" : "text-black/55 dark:text-white/60")}>
              {t === "countries" ? "Country workflows" : t === "routines" ? "Routines" : "Browser runner"}
            </button>
          ))}
        </div>
      </header>

      {tab === "countries" && (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35 dark:text-white/40" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search country or visa" aria-label="Search country or visa"
                className="h-9 w-full rounded-full border border-black/10 bg-white/70 pl-9 pr-3 text-[13px] outline-none focus:border-[#007aff]/50 dark:border-white/10 dark:bg-white/5" />
            </div>
            {list.map((w) => {
              const r = readiness(w, have(w.id));
              return (
                <button key={w.id} onClick={() => setOpenId(w.id)} className={cn(card, "flex w-full items-center gap-2 text-left", wf?.id === w.id && "ring-2 ring-[#007aff]/40")}>
                  <span className="text-[18px]">{w.flag}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold">{w.country}</span>
                    <span className="block truncate text-[11.5px] text-black/55 dark:text-white/55">{w.visa}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-black/5 px-2 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">{r.ready}/{r.total}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-40" />
                </button>
              );
            })}
          </div>

          {wf && (
            <div className="space-y-3">
              <div className={card}>
                <div className="flex items-center gap-2">
                  <span className="text-[22px]">{wf.flag}</span>
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-bold">{wf.country} — {wf.visa}</h2>
                    <p className="text-[12px] text-black/55 dark:text-white/55">{wf.purpose}</p>
                  </div>
                  <button onClick={() => startRun(wf)} className="press ml-auto flex items-center gap-1 rounded-full bg-[#007aff] px-3 py-1.5 text-[12px] font-semibold text-white">
                    <Play className="h-3 w-3" /> Run
                  </button>
                </div>
                <p className="mt-2 text-[12px] text-black/60 dark:text-white/60">{wf.processingNote}</p>
                {wf.stale && (
                  <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#ff9500]/10 px-2.5 py-2 text-[11.5px] text-[#b26a00] dark:text-[#ffb340]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Guide {wf.stale.edition} may be out of date. {wf.stale.check}
                  </p>
                )}
              </div>

              <div className={card}>
                <h3 className="mb-2 text-[13px] font-bold">Steps</h3>
                <ol className="space-y-1.5">
                  {wf.steps.map((s, i) => (
                    <li key={s.id} className="flex gap-2">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/5 text-[10.5px] font-bold dark:bg-white/10">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="block text-[12.5px] font-semibold">
                          {s.title}
                          {s.humanGate && <span className="ml-1 rounded-full bg-[#ff9500]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#b26a00] dark:text-[#ffb340]">human</span>}
                        </span>
                        <span className="block text-[11.5px] text-black/55 dark:text-white/55">{s.detail}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className={card}>
                <h3 className="mb-2 text-[13px] font-bold">Documents · tick what the client has given</h3>
                <ul className="space-y-1">
                  {wf.documents.map((d) => {
                    const on = have(wf.id).includes(d.name);
                    return (
                      <li key={d.name}>
                        <button onClick={() => toggleDoc(wf.id, d.name)} className="flex w-full items-start gap-2 rounded-xl px-1 py-1 text-left hover:bg-black/5 dark:hover:bg-white/5">
                          <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border text-[10px]", on ? "border-[#34c759] bg-[#34c759] text-white" : "border-black/20 dark:border-white/25")}>{on ? "✓" : ""}</span>
                          <span className="min-w-0">
                            <span className={cn("block text-[12.5px] font-medium", on && "line-through opacity-60")}>{d.name}</span>
                            <span className="block text-[11px] text-black/50 dark:text-white/50">{d.reason}</span>
                            {(d.translation || d.attestation || d.notarisation) && (
                              <span className="mt-0.5 inline-flex gap-1">
                                {d.translation && <span className="rounded-full bg-[#af52de]/15 px-1.5 text-[9.5px] font-semibold text-[#8b3fc0] dark:text-[#c58bff]">translation</span>}
                                {d.attestation && <span className="rounded-full bg-[#ff9500]/15 px-1.5 text-[9.5px] font-semibold text-[#b26a00] dark:text-[#ffb340]">attestation</span>}
                                {d.notarisation && <span className="rounded-full bg-[#007aff]/15 px-1.5 text-[9.5px] font-semibold text-[#0a6fd6] dark:text-[#6fb6ff]">notarisation</span>}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    onClick={() => setDigest(checklistText(wf, have(wf.id)))}
                    className="press flex items-center gap-1 rounded-full bg-black/5 px-3 py-1.5 text-[12px] font-semibold dark:bg-white/10"
                  >
                    <FileText className="h-3 w-3" /> Build checklist
                  </button>
                  <span className="text-[11px] text-black/45 dark:text-white/45">Missing: {readiness(wf, have(wf.id)).missing.length}</span>
                </div>
              </div>

              {digest && (
                <div className={card}>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[11.5px] leading-relaxed">{digest}</pre>
                </div>
              )}

              <p className="px-1 text-[10.5px] leading-relaxed text-black/45 dark:text-white/45">{DISCLAIMER}</p>
            </div>
          )}
        </div>
      )}

      {tab === "routines" && (
        <div className="space-y-2">
          {DEFAULT_ROUTINES.map((r) => (
            <div key={r.id} className={card}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[13.5px] font-bold">{r.name}</h3>
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", r.enabled ? "bg-[#34c759]/15 text-[#1f8f42] dark:text-[#5ee08a]" : "bg-black/8 text-black/50 dark:bg-white/10 dark:text-white/50")}>
                  {r.enabled ? "on" : "paused"}
                </span>
                <span className="ml-auto flex items-center gap-1 text-[11px] text-black/50 dark:text-white/50">
                  <Clock className="h-3 w-3" /> {describeCadence(r.cadence)} · {r.timezone}
                </span>
              </div>
              <p className="mt-1 text-[12px] text-black/60 dark:text-white/60">{r.purpose}</p>
              <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
                Next: {nextRun(r).toISOString().slice(0, 16).replace("T", " ")} · due now: {isDue(r) ? "yes" : "no"} · {r.accounts.join(", ")}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => { setRoutine(r); setDigest(resultText(runRoutine(r, { cases: [] }))); }}
                  className="press rounded-full bg-black/5 px-3 py-1.5 text-[12px] font-semibold dark:bg-white/10"
                >
                  Test run
                </button>
                <button
                  onClick={() =>
                    setDigest(
                      resultText(
                        runRoutine(r, {
                          cases: [
                            { id: "VH-10001", client: "Demo Client", country: "Australia", stage: "Application In Progress", daysWithoutMovement: 3 },
                            { id: "VH-10002", client: "Demo Client 2", country: "New Zealand", stage: "Appointment Booked", daysWithoutMovement: 9, nextAppointment: "2026-12-02" },
                          ],
                          sheetRows: [{ id: "row-14", updatedDaysAgo: 11 }],
                        })
                      )
                    )
                  }
                  className="press rounded-full bg-black/5 px-3 py-1.5 text-[12px] font-semibold dark:bg-white/10"
                >
                  Sample data run
                </button>
                {routine?.id === r.id && <span className="self-center text-[11px] text-black/45 dark:text-white/45">showing output below</span>}
              </div>
            </div>
          ))}
          {digest && (
            <div className={card}>
              <h3 className="mb-1 text-[12px] font-bold">Routine output (draft, nothing sent)</h3>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-[11.5px] leading-relaxed">{digest}</pre>
            </div>
          )}
        </div>
      )}

      {tab === "runner" && (
        <div className="space-y-3">
          <div className={card}>
            <div className="flex items-center gap-2">
              <h3 className="text-[13.5px] font-bold">Realtime session</h3>
              {session && (
                <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10.5px] font-semibold dark:bg-white/10">
                  {session.status} · {progress(session).pct}%
                </span>
              )}
              <div className="ml-auto flex gap-1">
                {session?.status === "needs-human" && (
                  <button onClick={() => setSession(takeover(session))} className="press flex items-center gap-1 rounded-full bg-[#ff9500] px-3 py-1.5 text-[11.5px] font-semibold text-white">
                    <Hand className="h-3 w-3" /> Take control
                  </button>
                )}
                {session && session.status !== "cancelled" && (
                  <button onClick={() => setSession(cancel(session))} className="press flex items-center gap-1 rounded-full bg-black/5 px-3 py-1.5 text-[11.5px] font-semibold dark:bg-white/10">
                    <X className="h-3 w-3" /> Cancel
                  </button>
                )}
              </div>
            </div>
            <p className="mt-1 text-[11.5px] text-black/55 dark:text-white/55">
              Pick a country workflow and press Run. Steps that need a verification code or the final approval stop and wait for you.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COUNTRY_WORKFLOWS.slice(0, 6).map((w) => (
                <button key={w.id} onClick={() => startRun(w)} className="press rounded-full bg-black/5 px-2.5 py-1 text-[11.5px] font-semibold dark:bg-white/10">
                  {w.flag} {w.country}
                </button>
              ))}
            </div>
          </div>

          {session && (
            <div className={card}>
              <h3 className="mb-1 text-[12px] font-bold">{session.target}</h3>
              <ul className="space-y-1">
                {session.steps.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 text-[12px]">
                    <span className={cn("h-1.5 w-1.5 rounded-full", s.state === "done" ? "bg-[#34c759]" : s.state === "running" ? "animate-pulse bg-[#007aff]" : s.state === "failed" ? "bg-[#ff3b30]" : "bg-black/20 dark:bg-white/25")} />
                    <span className={cn(s.state === "done" && "opacity-60")}>{s.label}</span>
                    {s.note && <span className="ml-auto truncate text-[10.5px] text-black/40 dark:text-white/40">{s.note}</span>}
                  </li>
                ))}
              </ul>
              <div className="mt-2 max-h-32 overflow-auto rounded-xl bg-black/5 p-2 text-[10.5px] leading-relaxed dark:bg-white/5">
                {log.map((l, i) => <p key={i}>{l}</p>)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
