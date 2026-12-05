// @ts-nocheck
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleDot, Loader2, Play, RotateCcw, Search, ShieldCheck, Square } from "lucide-react";

/**
 * Live cloud browser: a real desktop Chromium in a run.cloud sandbox, streamed
 * into the panel at its native size (no zoom, no crop). The API key never
 * reaches the client — the server mints a short-lived capability URL.
 */
import { VISA_COUNTRIES } from "../visaCountries";

export default function CloudBrowser({ botName }: { botName?: string }) {
  const [countryQ, setCountryQ] = useState("Maldives");
  const [pickOpen, setPickOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [country, setCountry] = useState("Maldives");
  const [steps, setSteps] = useState<{ step: string; ok: boolean; detail?: string }[]>([]);
  const [pageText, setPageText] = useState<string>("");
  const started = useRef(false);

  const start = useCallback(async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/cloud-browser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "Could not start the cloud browser");
      setUrl(d.url); setId(d.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  }, [start]);

  const stop = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await fetch("/api/cloud-browser", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", id }) });
      setUrl(null);
    } finally { setBusy(false); }
  };

  /** One-tap visa automation: the agent opens the real portal, drives it and reports back. */
  const automate = async (kind: "check" | "apply") => {
    setBusy(true); setErr(null); setSteps([]); setPageText("");
    try {
      const r = await fetch("/api/visa-automate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: kind, country }),
      });
      const d = await r.json();
      if (!d.ok && !d.steps) throw new Error(d.error || "Automation failed");
      setSteps(d.steps || []);
      setPageText(d.pageText || "");
      if (d.liveUrl) { setUrl(d.liveUrl); setId(d.sandboxId || id); }
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[18px] border border-sep bg-surface">
      <div className="flex h-9 shrink-0 items-center gap-2 bg-grouped/80 px-3 text-[11.5px] text-label2 shadow-[inset_0_-0.5px_0_var(--sep)]">
        <ShieldCheck size={13} className="text-[#28c840]" />
        <span className="min-w-0 flex-1 truncate">Live cloud Chromium{botName ? ` · ${botName}` : ""}</span>
        {busy && <Loader2 size={13} className="animate-spin text-[#007aff]" />}
        <button onClick={start} title="Restart" className="press rounded-full p-1 hover:bg-fill"><RotateCcw size={13} /></button>
        <button onClick={stop} disabled={!id} title="Stop" className="press rounded-full p-1 hover:bg-fill disabled:opacity-30"><Square size={13} /></button>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-2 py-1.5 shadow-[inset_0_-0.5px_0_var(--sep)]">
        <div className="relative shrink-0">
          <input
            value={countryQ}
            onChange={(e) => { setCountryQ(e.target.value); setPickOpen(true) }}
            onFocus={() => setPickOpen(true)}
            placeholder={country}
            className="h-8 w-[132px] rounded-full bg-fill px-2.5 text-[12.5px] font-medium text-label outline-none"
          />
          {pickOpen && (
            <div className="absolute left-0 top-9 z-30 max-h-[220px] w-[190px] overflow-y-auto rounded-[12px] bg-surface p-1 shadow-xl ring-1 ring-black/5">
              {VISA_COUNTRIES.filter((c) => c.name.toLowerCase().includes(countryQ.toLowerCase())).slice(0, 60).map((c) => (
                <button key={c.name} onClick={() => { setCountry(c.name); setCountryQ(c.name); setPickOpen(false) }} className="press flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left text-[12.5px] hover:bg-fill">
                  <span className="truncate">{c.name}</span>
                  {!c.check && <span className="ml-1 shrink-0 text-[10px] text-label3">search</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button onClick={() => automate("check")} disabled={busy} className="press flex h-8 shrink-0 items-center gap-1 rounded-full bg-fill px-2.5 text-[12.5px] font-semibold text-label disabled:opacity-40">
          <Search size={13} /> Check status
        </button>
        <button onClick={() => automate("apply")} disabled={busy} className="press flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#007aff] px-2.5 text-[12.5px] font-semibold text-white disabled:opacity-40">
          <Play size={13} /> Open application
        </button>
      </div>

      <div className="relative min-h-0 flex-1 bg-[#0b1026]">
        {url ? (
          <iframe
            src={url}
            title="Cloud browser"
            allow="clipboard-read; clipboard-write; fullscreen"
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white/80">
            {err ? (
              <>
                <div className="text-[13px] font-semibold text-white">Cloud browser unavailable</div>
                <div className="max-w-[320px] text-[11.5px] leading-snug text-white/60">{err}</div>
                <button onClick={start} className="press rounded-full bg-white px-4 py-1.5 text-[12.5px] font-semibold text-[#0b1026]">Try again</button>
              </>
            ) : (
              <>
                <Loader2 className="animate-spin" size={22} />
                <div className="text-[12.5px]">Starting a real browser…</div>
              </>
            )}
          </div>
        )}
      </div>

      {(steps.length > 0 || pageText) && (
        <div className="max-h-[38%] shrink-0 overflow-y-auto bg-grouped/70 px-3 py-2 shadow-[inset_0_0.5px_0_var(--sep)]">
          {steps.map((s, i) => (
            <div key={i} className="flex items-start gap-1.5 py-0.5 text-[11.5px] leading-snug">
              {s.ok ? <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-[#28c840]" /> : <CircleDot size={12} className="mt-0.5 shrink-0 text-[#ff9500]" />}
              <span className="min-w-0 flex-1 truncate text-label">{s.step}</span>
              {s.detail && <span className="shrink-0 text-label3">{s.detail}</span>}
            </div>
          ))}
          {pageText && <div className="mt-1.5 rounded-[10px] bg-surface p-2 text-[11px] leading-snug text-label2">{pageText.slice(0, 260)}</div>}
        </div>
      )}
    </div>
  );
}
