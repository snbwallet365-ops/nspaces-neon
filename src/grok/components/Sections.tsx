// @ts-nocheck
import AccessControl from "./AccessControl";
import TeamAccess from "./TeamAccess";
import { useEffect, useState } from "react";
import { Globe, Play, Plus, Clock, ExternalLink, Server, CheckCircle2, XCircle, Loader2, Copy, MessageCircle, KeyRound, Download, Upload, Bell, ShieldCheck, Gauge, Thermometer, User, Smartphone, RotateCcw, Eye, EyeOff, Terminal, Sparkles, RefreshCw, Zap, Check, ThumbsUp, ThumbsDown, PanelRightOpen, Search, Maximize2, MonitorSmartphone, X } from "lucide-react";
import { useStore, useRuntime, PROVIDERS, type Provider, type Routine } from "../lib/store";
import { listCoarenaModels, testKey, pingCoarenaServer, hasServerCoarenaKey, coarenaKeySource } from "../lib/providers";
import { checkServer, quickBrowse, runBot } from "../lib/agent";
import BotAvatar from "./BotAvatar";
import { LargeTitle, Group, Row, Toggle, Sheet, Field, inputCls, Pill, Segmented } from "./ui";
import { LiveScreen } from "./ComputerPanel";
import SetupStatus from "./SetupStatus";
import { cn } from "../utils/cn";

const ago = (t: number) => { const s = (Date.now() - t) / 1000; if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; return new Date(t).toLocaleDateString(); };
const CMD = "npx playwright install chromium && node server/index.mjs";

/** Prefill for the "New browser agent" shortcut — identical to the editor template. */
const BROWSER_AGENT_PRESET = {
  name: "Browser Pilot",
  title: "Browser automation · live preview",
  shape: "squircle",
  color: "#007aff",
  knowledge: "browser",
  system: "You are Browser Pilot, an autonomous browser operator. You drive the Computer & Browser panel: open pages, read them, click, fill forms and extract data step by step. Always say what you are about to do in one short sentence, then act. If a page fails to load, retry once, then fall back to a search. Summarise results as a clear list with URLs.",
  tools: ["browse", "search", "click", "type", "remember"],
};

function ServerCard() {
  const online = useRuntime((s) => s.serverOnline);
  const url = useStore((s) => s.settings.server.url);
  const [checking, setChecking] = useState(false);
  const toast = useRuntime((s) => s.showToast);
  const recheck = async () => { setChecking(true); await checkServer(); setChecking(false); };
  return (
    <div className="mx-4 mb-6 rounded-[20px] bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)] md:mx-7">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-11 w-11 items-center justify-center rounded-[12px] text-white", online ? "bg-[#34c759]" : "bg-[#8e8e93]")}><Server size={22} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold">Playwright browser server</div>
          <div className="text-[13px] text-label2">{online ? `Online · ${url} · real Chromium, click & type enabled` : "Cloud reader active · hosted page reading works now; click/type needs the local Playwright server"}</div>
        </div>
        <button onClick={recheck} className="press rounded-full bg-grouped px-3 py-1.5 text-[13px] font-semibold text-[#007aff]">{checking ? <Loader2 size={14} className="animate-spin" /> : "Check"}</button>
      </div>
      {!online && (
        <div className="mt-3 rounded-xl bg-[#1c1c1e] p-3 font-mono text-[12px] leading-relaxed text-[#e5e5ea]">
          <div className="mb-1 flex items-center justify-between text-label2"><span className="flex items-center gap-1.5"><Terminal size={12} /> Run locally</span><button onClick={() => { navigator.clipboard.writeText(CMD); toast("Command copied"); }} className="flex items-center gap-1 text-[#0a84ff]"><Copy size={11} /> Copy</button></div>
          <span className="break-all">$ {CMD}</span>
        </div>
      )}
    </div>
  );
}

// ---------------- Browser ----------------
/**
 * A real browser you pair with a code, exactly like Remote devices.
 * Generate a code, open its link on any host (PC, phone, tablet, server), and that
 * host's live screen appears here — click, type and it really acts on that host.
 */
function BrowserHost() {
  const [code, setCode] = useState("");
  const [join, setJoin] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState("");
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState(false);

  const link = (c: string) => `${location.origin}/remote/${c}`;

  const generate = async () => {
    setBusy("gen");
    try {
      const r = await fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create", name: "Browser host", allowControl: true }) }).then((x) => x.json());
      if (r.code) { setCode(r.code); setOpen(r.code); }
    } finally { setBusy(""); }
  };

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/api/remote?action=frame&code=${encodeURIComponent(open)}`, { cache: "no-store" }).then((x) => x.json());
        if (!alive) return;
        if (r?.frame) { setFrame(r.frame); setLive(true); } else setLive(false);
      } catch { /* keep last frame */ }
    };
    void tick();
    const t = setInterval(() => void tick(), 1100);
    return () => { alive = false; clearInterval(t); };
  }, [open]);

  const send = (event: Record<string, any>) => {
    if (!open) return;
    void fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "input", code: open, event }) }).catch(() => undefined);
  };

  return (
    <Group header="Pair a real browser" className="mx-4 md:mx-7" footer="Generate a code, open its link on the host, then the screen streams here live.">
      <div className="flex items-center gap-2 px-3 py-2">
        <button onClick={() => void generate()} disabled={busy === "gen"} className="press rounded-full bg-[#007aff] px-3.5 py-1.5 text-[14px] font-semibold text-white disabled:opacity-40">{busy === "gen" ? "Generating…" : "Generate code"}</button>
        {code && (
          <>
            <span className="rounded-[10px] bg-fill px-2.5 py-1 font-mono text-[15px] font-bold tracking-widest">{code}</span>
            <button onClick={() => { void navigator.clipboard?.writeText(link(code)); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="press rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]">{copied ? "Copied" : "Copy link"}</button>
          </>
        )}
      </div>
      <div className="flex items-center gap-2 px-3 pb-2">
        <input value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} placeholder="Enter a code, e.g. 9H3DZW" className={inputCls} />
        <button onClick={() => { const c = join.trim().split("/").pop()?.toUpperCase() || ""; if (c) { setFrame(null); setOpen(c); } }} disabled={!join.trim()} className="press rounded-full bg-[#34c759] px-3.5 py-1.5 text-[14px] font-semibold text-white disabled:opacity-40">Connect</button>
      </div>
      {open && (
        <>
          <div className="relative mx-3 mb-2 overflow-hidden rounded-[16px] border border-sep bg-white dark:bg-black">
            {frame ? (
              <img
                src={frame}
                alt="Paired browser"
                className="w-full"
                onClick={(e) => {
                  const r = (e.target as HTMLImageElement).getBoundingClientRect();
                  send({ t: "click", x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
                }}
              />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-1 text-[12.5px] text-label2">
                <span>Waiting for {open}…</span>
                <span className="text-label3">Open {link(open)} on the host and allow screen share</span>
              </div>
            )}
            <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[10.5px] font-semibold text-white">
              <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-[#34c759]" : "bg-[#ff9500]"}`} />{live ? "live" : "waiting"} · {open}
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 pb-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { send({ t: "key", key: typed }); setTyped(""); } }} placeholder="Type on the host, Enter to send" className={inputCls} />
            <button onClick={() => send({ t: "key", key: "Enter" })} className="press rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]">Return</button>
          </div>
        </>
      )}
    </Group>
  );
}

export function BrowserView({ onOpenBot, onNewBot }: { onOpenBot: (id: string) => void; onNewBot?: (preset?: any) => void }) {
  const sessions = useStore((s) => s.sessions);
  const bots = useStore((s) => s.bots);
  const clear = useStore((s) => s.clearSessions);
  const browserBots = bots.filter((b) => b.tools.includes("browse"));
  const [task, setTask] = useState("");
  const [botId, setBotId] = useState(() => {
    const pref = useRuntime.getState().preferredBot;
    return browserBots.find((b) => b.id === pref)?.id ?? browserBots.find((b) => b.id === "browser")?.id ?? browserBots[0]?.id ?? "";
  });
  // A freshly created browser agent becomes the runner immediately.
  const prefId = useRuntime((s) => s.preferredBot);
  useEffect(() => {
    if (!prefId) return;
    const b = useStore.getState().bots.find((x) => x.id === prefId);
    if (b?.tools.includes("browse")) setBotId(b.id);
  }, [prefId]);
  const [url, setUrl] = useState("");
  const [pwUrl, setPwUrl] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwOut, setPwOut] = useState<any>(null);
  const [pwErr, setPwErr] = useState("");
  const [ask, setAsk] = useState("");
  const [liveFull, setLiveFull] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ title: string; url: string; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState("");

  const runSearch = async () => {
    const query = q.trim();
    if (!query || searching) return;
    setSearching(true); setSearchErr("");
    try {
      const r = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, numResults: 6 }) });
      const d = await r.json();
      if (!d.ok) { setSearchErr(d.error || "Search is unavailable right now."); setHits([]); }
      else { setHits(d.results || []); if (!d.results?.length) setSearchErr("No results for that search."); }
    } catch { setSearchErr("Search is unavailable right now."); }
    finally { setSearching(false); }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-10">
      <LargeTitle title="Computer & Browser" sub="Live browser. Tap the screen to take control." />
      <div className="mx-4 mb-3 flex flex-wrap items-center gap-2 md:mx-7">
        <button onClick={() => { onOpenBot(botId || "browser"); useRuntime.getState().set({ rightOpen: true, rightTab: "browser" }); }}
          className="press lg-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold text-[#007aff]">
          <PanelRightOpen size={15} /> Open beside chat
        </button>
        <button onClick={() => onNewBot?.(BROWSER_AGENT_PRESET)}
          className="press lg-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold text-[#007aff]">
          <Plus size={15} /> New browser agent
        </button>
        <span className="text-[12px] text-label2">Split view · drag the divider to resize</span>
      </div>
      <BrowserHost />

      <Sheet open={liveFull} onClose={() => setLiveFull(false)} title="Live browser" size="full">
        <div className="flex h-full min-h-0 flex-col">
          <div className="browser-frame m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] bg-[var(--surface)]">
            <LiveScreen interactive fill />
          </div>
        </div>
      </Sheet>

      <Group header="Ask the browser anything" className="mx-4 md:mx-7" footer="Any task, any time. The agent drives the browser.">
        <form onSubmit={(e) => { e.preventDefault(); const t = ask.trim(); if (!t) return; const b = browserBots[0]; if (b) { runBot(b.id, t); onOpenBot(b.id); } setAsk(""); }} className="flex items-center gap-2 px-3 py-2">
          <Sparkles size={18} className="text-[#007aff]" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. Open the Fiji immigration site and list the work permit steps" className={inputCls} />
          <button disabled={!ask.trim() || !browserBots.length} className="press rounded-full bg-[#007aff] px-3.5 py-1.5 text-[15px] font-semibold text-white disabled:opacity-40">Run</button>
        </form>
      </Group>
      <ServerCard />

      {browserBots.length === 0 && (
        <div className="mx-4 mb-5 rounded-[18px] bg-[#ff9500]/10 p-4 text-[14px] leading-snug text-label2 md:mx-7">
          <b className="text-[#ff9500]">No browser agent yet.</b> Create one — it gets the browse, click and type tools and shows up here with a live screen and step log.
        </div>
      )}
      <Group header="Run a browser task" className="mx-4 md:mx-7">
        <div className="p-3">
          <textarea value={task} onChange={(e) => setTask(e.target.value)} rows={3} placeholder="e.g. Find the 3 cheapest flights from London to Dubai next Friday and list prices" className="w-full resize-none bg-transparent text-[16px] outline-none placeholder:text-label3" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select value={botId} onChange={(e) => setBotId(e.target.value)} className="rounded-full bg-grouped px-3 py-1.5 text-[14px] font-medium text-[#007aff] outline-none">
              {browserBots.map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "working" ? " · working" : b.status === "error" ? " · error" : ""}</option>)}
            </select>
            <div className="flex-1" />
            <button disabled={!task.trim() || !botId} onClick={() => { runBot(botId, task.trim()); setTask(""); onOpenBot(botId); }} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-40"><Play size={14} fill="currentColor" /> Run</button>
          </div>
        </div>
      </Group>

      <Group header="Playwright · real browser profile" className="mx-4 md:mx-7" footer="Real Chromium, logins kept between runs.">
        <form onSubmit={async (e) => { e.preventDefault(); const u = pwUrl.trim(); if (!u) return; setPwBusy(true); setPwOut(null); setPwErr("");
          try {
            const st = await fetch("/api/cloud-browser", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start" }) }).then((r) => r.json());
            if (!st.ok) throw new Error(st.error || "Cloud browser did not start");
            const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "playwright", id: st.id, url: u.startsWith("http") ? u : `https://${u}` }) }).then((x) => x.json());
            if (!r.ok) throw new Error(r.error || "Playwright run failed");
            setPwOut(r);
          } catch (err) { setPwErr((err as Error).message); } finally { setPwBusy(false); } }}
          className="flex items-center gap-2 px-3 py-2">
          <Terminal size={18} className="text-label2" />
          <input value={pwUrl} onChange={(e) => setPwUrl(e.target.value)} placeholder="https://immigration.gov.fj" inputMode="url" autoCapitalize="off" className={inputCls} />
          <button disabled={pwBusy || !pwUrl.trim()} className="press rounded-full bg-[#007aff] px-3.5 py-1.5 text-[15px] font-semibold text-white disabled:opacity-40">{pwBusy ? "Running…" : "Run"}</button>
        </form>
        {pwErr && <div className="px-4 pb-3 text-[13px] text-[#ff9500]">{pwErr}</div>}
        {pwOut && (
          <div className="px-3 pb-3">
            <div className="mb-1.5 truncate text-[15px] font-semibold">{pwOut.title || "Page"}</div>
            {pwOut.text && <div className="mb-2 line-clamp-3 text-[13px] leading-snug text-label2">{pwOut.text}</div>}
            {pwOut.image && <img alt="Playwright screenshot" className="w-full rounded-[12px] border border-sep" src={`data:image/png;base64,${pwOut.image}`} />}
          </div>
        )}
      </Group>

      <Group header="Open a page" className="mx-4 md:mx-7">
        <form onSubmit={(e) => { e.preventDefault(); if (url.trim()) quickBrowse(url.trim()); }} className="flex items-center gap-2 px-3 py-2">
          <Globe size={18} className="text-label2" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com" inputMode="url" autoCapitalize="off" className={inputCls} />
          <button className="press rounded-full bg-grouped px-3 py-1.5 text-[14px] font-semibold text-[#007aff]">Open</button>
        </form>
      </Group>

      <Group header="Web search" className="mx-4 md:mx-7">
        <form onSubmit={(e) => { e.preventDefault(); void runSearch(); }} className="flex items-center gap-2 px-3 py-2">
          <Search size={18} className="text-label2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything — visa rules, fees, embassy pages" className={inputCls} autoCapitalize="off" />
          <button disabled={!q.trim() || searching} className="press rounded-full bg-[#007aff] px-3.5 py-1.5 text-[14px] font-semibold text-white disabled:opacity-40">{searching ? "Searching…" : "Search"}</button>
        </form>
        {searchErr && <div className="px-4 pb-3 text-[13px] text-[#ff9500]">{searchErr}</div>}
        {hits.length > 0 && (
          <div className="divide-y divide-separator border-t border-separator">
            {hits.map((h) => (
              <button key={h.url} onClick={() => window.open(h.url, "_blank")} className="block w-full px-4 py-3 text-left active:bg-fill2">
                <div className="text-[15px] font-semibold leading-snug text-[#007aff]">{h.title}</div>
                <div className="mt-0.5 truncate text-[12px] text-label3">{h.url.replace(/^https?:\/\//, "")}</div>
                {h.snippet && <div className="mt-1 line-clamp-2 text-[13px] leading-snug text-label2">{h.snippet}</div>}
              </button>
            ))}
          </div>
        )}
      </Group>

      <div className="mx-4 mb-2 flex items-center px-4 md:mx-7">
        <div className="flex-1 text-[13px] uppercase text-label2">History · {sessions.length}</div>
        {sessions.length > 0 && <button onClick={() => confirm("Clear browser history?") && clear()} className="text-[14px] text-[#007aff]">Clear</button>}
      </div>
      <div className="grid gap-3 px-4 sm:grid-cols-2 xl:grid-cols-3 md:px-7">
        {sessions.map((s, i) => {
          const b = bots.find((x) => x.id === s.botId);
          return (
            <button key={s.id} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} onClick={() => useRuntime.getState().set({ browser: { botId: s.botId, botName: b?.name ?? "Agent", url: s.url, title: s.title, screenshot: s.screenshot, label: s.title, loading: false }, browserMin: false, rightOpen: true, rightTab: "browser" })}
              className="fade-up press overflow-hidden rounded-[18px] bg-surface text-left shadow-[0_1px_2px_rgba(0,0,0,.04)] hover:shadow-md">
              <div className="aspect-[16/10] bg-fill2">{s.screenshot ? <img src={s.screenshot} loading="lazy" alt="" className="h-full w-full object-cover object-top" /> : <div className="flex h-full items-center justify-center text-label3"><Globe size={28} /></div>}</div>
              <div className="flex items-center gap-2 p-3">
                {b && <BotAvatar shape={b.shape} color={b.color} status="idle" size={24} ring={false} />}
                <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{s.title || s.url}</div><div className="truncate text-[12px] text-label2">{s.url.replace(/^https?:\/\//, "")} · {ago(s.time)}</div></div>
                <ExternalLink size={14} className="text-label3" onClick={(e) => { e.stopPropagation(); window.open(s.url, "_blank"); }} />
              </div>
            </button>
          );
        })}
        {sessions.length === 0 && <div className="col-span-full rounded-[18px] bg-surface py-12 text-center text-[15px] text-label2">No pages yet — ask an Agent to browse something.</div>}
      </div>
    </div>
  );
}

// ---------------- Routines ----------------
const INTERVALS = [[15, "Every 15 minutes"], [60, "Every hour"], [360, "Every 6 hours"], [1440, "Daily"], [10080, "Weekly"]] as const;
export function RoutinesView() {
  const routines = useStore((s) => s.routines);
  const bots = useStore((s) => s.bots);
  const { addRoutine, updateRoutine, removeRoutine } = useStore.getState();
  const [edit, setEdit] = useState<Partial<Routine> | null>(null);
  const save = () => {
    if (!edit?.name?.trim() || !edit.prompt?.trim() || !edit.botId) return;
    if (edit.id) updateRoutine(edit.id, edit); else addRoutine({ name: edit.name, prompt: edit.prompt, botId: edit.botId, everyMinutes: edit.everyMinutes ?? 1440, enabled: true });
    setEdit(null);
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-10">
      <LargeTitle title="Routines" sub="Agents wake up on a schedule and work without a prompt." right={<button onClick={() => setEdit({ botId: bots[0]?.id, everyMinutes: 1440, name: "", prompt: "" })} className="press mb-1.5 flex h-9 w-9 items-center justify-center rounded-full text-[#007aff] hover:bg-fill"><Plus size={24} /></button>} />
      <div className="px-4 md:px-7">
        <Group footer="Routines run while the app is open (desktop, PWA or the local server tab). You'll get a notification when they finish if enabled in Settings.">
          {routines.map((r) => {
            const b = bots.find((x) => x.id === r.botId);
            const next = r.lastRun ? r.lastRun + r.everyMinutes * 60000 : null;
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                {b && <BotAvatar shape={b.shape} color={b.color} status={b.status} size={36} ring={false} />}
                <button onClick={() => setEdit(r)} className="min-w-0 flex-1 text-left">
                  <div className="truncate text-[16px] font-medium">{r.name}</div>
                  <div className="flex items-center gap-1 truncate text-[13px] text-label2"><Clock size={12} /> {INTERVALS.find((x) => x[0] === r.everyMinutes)?.[1] ?? `Every ${r.everyMinutes}m`} · {b?.name}{r.enabled && next ? ` · next ${new Date(next).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : ""}</div>
                </button>
                <button onClick={() => { if (b) { runBot(b.id, r.prompt, { routine: r.name }); updateRoutine(r.id, { lastRun: Date.now() }); useRuntime.getState().showToast(`${r.name} started`); } }} className="press flex h-8 w-8 items-center justify-center rounded-full bg-[#007aff]/10 text-[#007aff]"><Play size={13} fill="currentColor" /></button>
                <Toggle on={r.enabled} onChange={(v) => updateRoutine(r.id, { enabled: v, lastRun: v ? Date.now() : r.lastRun })} />
              </div>
            );
          })}
          {routines.length === 0 && <div className="px-4 py-8 text-center text-[15px] text-label2">No routines yet</div>}
        </Group>
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit routine" : "New routine"} right={<button onClick={save} className="text-[17px] font-semibold text-[#007aff]">Save</button>}>
        <div className="px-4 pb-8">
          <Group>
            <Field label="Name"><input value={edit?.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Morning briefing" className={inputCls} /></Field>
            <Field label="Agent"><select value={edit?.botId} onChange={(e) => setEdit({ ...edit, botId: e.target.value })} className="w-full bg-transparent text-[16px] text-[#007aff] outline-none">{bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Repeat"><select value={edit?.everyMinutes} onChange={(e) => setEdit({ ...edit, everyMinutes: Number(e.target.value) })} className="w-full bg-transparent text-[16px] text-[#007aff] outline-none">{INTERVALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          </Group>
          <Group header="Instructions"><textarea value={edit?.prompt ?? ""} onChange={(e) => setEdit({ ...edit, prompt: e.target.value })} rows={5} placeholder="What should the Agent do each time?" className="block w-full resize-none bg-transparent px-4 py-3 text-[16px] outline-none" /></Group>
          {edit?.id && <Group><Row title="Delete routine" danger onClick={() => { removeRoutine(edit.id!); setEdit(null); }} /></Group>}
        </div>
      </Sheet>
    </div>
  );
}

// ---------------- Connections ----------------
function KeyRow({ p }: { p: Provider }) {
  const key = useStore((s) => s.settings.keys[p]);
  const setSettings = useStore((s) => s.setSettings);
  const useProxy = useStore((s) => s.settings.server.useProxy);
  const online = useRuntime((s) => s.serverOnline);
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [msg, setMsg] = useState("");
  const test = async () => {
    setState("testing"); setMsg("");
    try { await testKey(p, key, useProxy && online ? useStore.getState().settings.server.url : null); setState("ok"); setMsg("Connected"); }
    catch (e: any) { setState("fail"); const m = String(e?.message ?? e); setMsg(m === "Failed to fetch" ? "Blocked by browser (CORS) — enable local server proxy" : m.slice(0, 140)); }
  };
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] text-[13px] font-bold text-white" style={{ background: PROVIDERS[p].color }}>{PROVIDERS[p].label[0]}</span>
        <div className="flex-1 text-[16px] font-medium">{PROVIDERS[p].label}</div>
        {key ? <span className="text-[13px] font-medium text-[#34c759]">Saved</span> : <a href={PROVIDERS[p].keyUrl} target="_blank" rel="noreferrer" className="text-[13px] text-[#007aff]">Get key ↗</a>}
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-[10px] bg-grouped px-3">
        <KeyRound size={14} className="shrink-0 text-label2" />
        <input type={show ? "text" : "password"} value={key} autoComplete="off" spellCheck={false} placeholder={PROVIDERS[p].keyHint}
          onChange={(e) => { setState("idle"); const v = e.target.value.trim(); setSettings((s) => ({ ...s, keys: { ...s.keys, [p]: v } })); }}
          className="h-10 w-full bg-transparent font-mono text-[14px] outline-none placeholder:text-label3" />
        <button onClick={() => setShow(!show)} className="text-label2">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        <button disabled={!key || state === "testing"} onClick={test} className="press shrink-0 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-[#007aff] shadow-sm disabled:opacity-40">{state === "testing" ? <Loader2 size={13} className="animate-spin" /> : "Test"}</button>
      </div>
      {msg && <div className={cn("mt-1.5 flex items-center gap-1 text-[12.5px]", state === "ok" ? "text-[#34c759]" : "text-[#ff3b30]")}>{state === "ok" ? <CheckCircle2 size={13} /> : <XCircle size={13} />}{msg}</div>}
    </div>
  );
}

// ---------------- Coarena ----------------
function CoarenaCard() {
  const key = useStore((s) => s.settings.keys.coarena);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const bots = useStore((s) => s.bots);
  const updateBot = useStore((s) => s.updateBot);
  const models = useRuntime((s) => s.models);
  const loading = useRuntime((s) => s.modelsLoading);
  const set = useRuntime((s) => s.set);
  const toast = useRuntime((s) => s.showToast);
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [serverKey, setServerKey] = useState<"checking" | "ok" | "none">("checking");
  const [errMsg, setErrMsg] = useState("");
  const coarenaBots = bots.filter((b) => b.provider === "coarena").length;

  // Is there a workspace key on the server? Then the app works with zero setup.
  useEffect(() => { let on = true; hasServerCoarenaKey().then((r) => { if (on) setServerKey(r ? "ok" : "none"); }); return () => { on = false; }; }, []);
  const recheck = () => { setServerKey("checking"); hasServerCoarenaKey().then((r) => setServerKey(r ? "ok" : "none")); };

  const refresh = async () => {
    set({ modelsLoading: true });
    const m = await listCoarenaModels(key);
    set({ models: m, modelsLoading: false });
    toast(m.length > 1 ? `${m.length} engines loaded` : "Using the built-in model list");
  };
  const test = async () => {
    setState("testing"); setErrMsg("");
    try { await testKey("coarena", key, settings.server.useProxy ? settings.server.url : null); setState("ok"); toast("Nspaces AI connected · key is valid"); }
    catch (e: any) {
      setState("fail");
      const raw = String(e?.message ?? e);
      setErrMsg(/NO_KEY/.test(raw) ? "No key yet — paste a key (coa_…) above." : raw === "Failed to fetch" ? "Blocked by the browser — try again or use the local proxy." : raw.slice(0, 140));
    }
  };
  const makeDefault = () => {
    bots.filter((b) => b.provider !== "coarena").forEach((b) => updateBot(b.id, { provider: "coarena", model: models[0] ?? b.model }));
    toast("Every agent now uses Nspaces");
  };

  return (
    <div className="relative mb-7 overflow-hidden rounded-[26px] p-[1px]" style={{ background: "linear-gradient(135deg,rgba(10,132,255,.55),rgba(94,92,230,.45),rgba(191,90,242,.35))" }}>
      <div className="relative overflow-hidden rounded-[25px] bg-[var(--surface)] p-5">
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-[#0a84ff]/15 blur-3xl" />
        <div className="relative flex items-start gap-3">
          <span className="logo-shine flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-[22px] font-black text-white"
            style={{ background: "linear-gradient(135deg,#0a84ff 0%,#5e5ce6 55%,#bf5af2 100%)" }}>C</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[18px] font-bold tracking-tight">Nspaces AI · Free Model API</span>
              <span className="rounded-full bg-[#0a84ff]/12 px-2 py-px text-[10.5px] font-bold uppercase tracking-wide text-[#0a84ff]">Default provider</span>
            </div>
            <div className="mt-0.5 text-[13px] text-label2">
              {key ? "Your key · stored only on this device" : serverKey === "ok" ? "Using the workspace key held on the server — nothing is embedded in the app" : "Add a coa_… key, or set COARENA_API_KEY on the server"}
              {" · "}{coarenaBots} agent{coarenaBots === 1 ? "" : "s"} connected
            </div>
          </div>
          <span className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", key || serverKey === "ok" ? "bg-[#34c759]/12 text-[#34c759]" : "bg-[#ff9500]/12 text-[#ff9500]")}>
            {serverKey === "checking" && !key ? <Loader2 size={11} className="animate-spin" /> : <span className={cn("h-1.5 w-1.5 rounded-full", key || serverKey === "ok" ? "bg-[#34c759]" : "bg-[#ff9500]")} />}
            {key ? "Live · your key" : serverKey === "ok" ? "Live · workspace key" : serverKey === "checking" ? "Checking…" : "Add key"}
          </span>
        </div>

        <div className="relative mt-4 flex items-center gap-2 rounded-[12px] bg-grouped px-3">
          <KeyRound size={14} className="shrink-0 text-label2" />
          <input type={show ? "text" : "password"} value={key} autoComplete="off" spellCheck={false} placeholder="coa_…"
            onChange={(e) => { setState("idle"); setSettings((s) => ({ ...s, keys: { ...s.keys, coarena: e.target.value.trim() } })); }}
            className="h-10 w-full bg-transparent font-mono text-[13.5px] outline-none placeholder:text-label3" />
          <button onClick={() => setShow(!show)} className="text-label2">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <button disabled={(!key && serverKey !== "ok") || state === "testing"} onClick={test} className="press shrink-0 rounded-full bg-surface px-3 py-1 text-[12.5px] font-semibold text-[#007aff] shadow-sm disabled:opacity-40">
            {state === "testing" ? <Loader2 size={13} className="animate-spin" /> : state === "ok" ? <Check size={13} /> : "Test"}
          </button>
        </div>

        {errMsg && (
          <div className="relative mt-2 flex items-start gap-1.5 rounded-[12px] bg-[#ff3b30]/8 px-3 py-2 text-[12.5px] text-[#ff3b30]">
            <XCircle size={13} className="mt-0.5 shrink-0" /><span>{errMsg}</span>
          </div>
        )}
        {key && serverKey === "ok" && (
          <button onClick={() => { setSettings((s) => ({ ...s, keys: { ...s.keys, coarena: "" } })); setState("idle"); setErrMsg(""); toast("Switched to the workspace key"); }}
            className="press relative mt-2 text-[12px] font-semibold text-[#007aff]">Use the workspace key instead</button>
        )}
        {serverKey === "none" && !key && (
          <button onClick={recheck} className="press relative mt-2 flex items-center gap-1 text-[12px] font-semibold text-[#007aff]"><RefreshCw size={11} /> Re-check for a workspace key</button>
        )}

        <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11.5px] font-semibold uppercase tracking-wide text-label2">Models</span>
          {models.slice(0, 5).map((m) => (
            <button key={m} onClick={() => toast(`${m} · set per agent in chat`)} className="press rounded-full bg-fill px-2.5 py-1 text-[11.5px] font-medium text-label2 hover:text-label">{m}</button>
          ))}
          <button onClick={refresh} disabled={loading} className="press ml-auto flex items-center gap-1 rounded-full bg-[#007aff]/10 px-2.5 py-1 text-[11.5px] font-semibold text-[#007aff] disabled:opacity-40">
            <RefreshCw size={11} className={loading ? "animate-spin" : ""} />{loading ? "Loading" : "Refresh"}
          </button>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center gap-2 border-t border-sep pt-3">
          <button onClick={makeDefault} disabled={coarenaBots === bots.length}
            className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-[0_4px_14px_rgba(0,122,255,.3)] disabled:opacity-40 disabled:shadow-none">
            <Zap size={12} fill="currentColor" />{coarenaBots === bots.length ? "All agents on Nspaces" : "Use Nspaces for every agent"}
          </button>
          <span className="text-[11.5px] text-label2">Models are fetched live from /v1/models</span>
        </div>
      </div>
    </div>
  );
}


// ---------------- Browser / Google Cloud API key ----------------
function BrowserKeyCard() {
  const key = useStore((s) => s.settings.browserKey);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [msg, setMsg] = useState("");

  const test = async () => {
    setState("testing"); setMsg("");
    try {
      const r = await fetch(
        `https://pagespeedonline.googleapis.com/v1/progress.txt?url=${encodeURIComponent("https://example.com")}&key=${encodeURIComponent(key)}`,
      );
      if (!r.ok) {
        const t = await r.text().catch(() => "");
        let m = t;
        try { const j = JSON.parse(t); m = j?.error?.message || j?.error?.status || t; } catch { /* keep text */ }
        throw new Error(String(m).slice(0, 140) || `Google ${r.status}`);
      }
      setState("ok"); setMsg("Connected · key accepted by Google APIs");
      toast("Browser / Google Cloud key is valid");
    } catch (e: any) {
      setState("fail");
      const raw = String(e?.message ?? e);
      setMsg(raw === "Failed to fetch" ? "Blocked by the browser — check the key or your network" : raw.slice(0, 140));
    }
  };

  const status = key ? (state === "fail" ? "Error" : "Connected") : "Missing";
  const tone = status === "Connected" ? "#34c759" : status === "Error" ? "#ff3b30" : "#ff9500";

  return (
    <div className="mb-7 rounded-[20px] bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-[14px] text-white" style={{ background: "linear-gradient(135deg,#4285f4,#a259ff)" }}><Globe size={24} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold">Browser / Google Cloud API key</div>
          <div className="truncate text-[13px] text-label2">
            {key ? (state === "ok" ? "Verified · used by browser automations" : state === "fail" ? "Key rejected — check or rotate it" : "Saved · test it to confirm") : "Optional · for browser automations and Google APIs"}
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: `${tone}1f`, color: tone }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />{status}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-grouped px-3">
        <KeyRound size={14} className="shrink-0 text-label2" />
        <input type={show ? "text" : "password"} value={key} autoComplete="off" spellCheck={false} placeholder="AIza…"
          onChange={(e) => { setState("idle"); setMsg(""); setSettings((s) => ({ ...s, browserKey: e.target.value.trim() })); }}
          className="h-10 w-full bg-transparent font-mono text-[13.5px] outline-none placeholder:text-label3" />
        <button onClick={() => setShow(!show)} className="text-label2">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        <button disabled={!key || state === "testing"} onClick={test}
          className="press shrink-0 rounded-full bg-surface px-3 py-1 text-[12.5px] font-semibold text-[#007aff] shadow-sm disabled:opacity-40">
          {state === "testing" ? <Loader2 size={13} className="animate-spin" /> : state === "ok" ? <Check size={13} /> : "Test"}
        </button>
      </div>
      {msg && (
        <div className={cn("mt-1.5 flex items-center gap-1 text-[12.5px]", state === "ok" ? "text-[#34c759]" : "text-[#ff3b30]")}>
          {state === "ok" ? <CheckCircle2 size={13} /> : <XCircle size={13} />}{msg}
        </div>
      )}
      {!key && (
        <div className="mt-2 text-[12px] leading-snug text-label2">
          Create one in <b>Google Cloud Console → APIs &amp; Services → Credentials</b>. Restrict it to the APIs you use and rotate any key that was shared in chat.
        </div>
      )}
    </div>
  );
}

export function ConnectionsView() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);
  const [waOpen, setWaOpen] = useState(false);
  const [waTest, setWaTest] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [waMsg, setWaMsg] = useState("");
  const wa = settings.whatsapp;
  const setWa = (p: Partial<typeof wa>) => setSettings((s) => ({ ...s, whatsapp: { ...s.whatsapp, ...p } }));

  const testWa = async () => {
    setWaTest("testing"); setWaMsg("");
    try {
      const r = await fetch(`https://graph.facebook.com/v21.0/${wa.phoneNumberId}?fields=id,display_phone_number,verified_name`, { headers: { Authorization: `Bearer ${wa.token}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j?.error?.message || `WhatsApp ${r.status}`);
      setWaTest("ok"); setWaMsg(`Connected · ${j.display_phone_number || j.verified_name || wa.phoneNumberId}`);
      toast("WhatsApp Cloud API key is valid");
    } catch (e: any) {
      setWaTest("fail");
      const raw = String(e?.message ?? e);
      setWaMsg(raw === "Failed to fetch" ? "Blocked by the browser — check the token or try again" : raw.slice(0, 140));
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-10">
      <LargeTitle title="Connections" sub="Keys stay on this device." />
      <div className="px-4 md:px-7">
        <CoarenaCard />
        <SetupStatus onFix={() => document.getElementById("ai-keys")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
        <div className="mb-7 flex items-center gap-4 rounded-[20px] bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
          <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#25d366] text-white"><MessageCircle size={26} fill="white" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold">WhatsApp</div>
            <div className="truncate text-[13px] text-label2">{wa.connected ? `Connected · +${wa.phone}${wa.token ? (waTest === "ok" ? " · Cloud API verified" : " · Cloud API") : " · one-tap links"}` : "Get Agent results on WhatsApp in one tap"}</div>
          </div>
          {wa.connected ? <Pill color="#34c759" onClick={() => setWaOpen(true)}>Manage</Pill> : <button onClick={() => setWaOpen(true)} className="press rounded-full bg-[#25d366] px-4 py-2 text-[14px] font-semibold text-white">Connect</button>}
        </div>
        <BrowserKeyCard />

        {/* One click straight into the Google apps you already use. */}
        <Group header="Google" footer="One tap opens the real app in a new tab. Connect once, stay signed in.">
          {[
            { name: "Gmail", host: "mail.google.com", url: "https://mail.google.com/mail/u/0/#inbox", color: "#ea4335", note: "Inbox" },
            { name: "Google Drive", host: "drive.google.com", url: "https://drive.google.com/drive/my-drive", color: "#fbbc04", note: "My Drive" },
            { name: "Google Docs", host: "docs.google.com", url: "https://docs.google.com/document/u/0/", color: "#4285f4", note: "Documents" },
            { name: "Google Sheets", host: "sheets.google.com", url: "https://docs.google.com/spreadsheets/u/0/", color: "#34a853", note: "Sheets" },
            { name: "Google Calendar", host: "calendar.google.com", url: "https://calendar.google.com/calendar/u/0/r", color: "#007aff", note: "Schedule" },
          ].map((g) => (
            <div key={g.name} className="flex items-center gap-3 py-2.5 shadow-[inset_0_-0.5px_0_var(--sep)]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[15px] font-bold text-white" style={{ background: g.color }}>{g.name.slice(0, 1)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15.5px] font-semibold">{g.name}</div>
                <div className="truncate text-[12.5px] text-label2">{g.note} · {g.host}</div>
              </div>
              <button onClick={() => window.open(g.url, "_blank", "noopener")} className="press rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]">Open</button>
              <button onClick={() => { window.open(g.url, "_blank", "noopener"); toast(`${g.name} opened — sign in once and it stays connected`); }} className="press rounded-full bg-[#007aff] px-3 py-1.5 text-[12.5px] font-semibold text-white">Connect</button>
            </div>
          ))}
        </Group>

        <div id="ai-keys" />
        <Group header="Other providers" footer="Nspaces is connected. Add a key only if needed.">
          {(Object.keys(PROVIDERS) as Provider[]).filter((p) => p !== "coarena").map((p) => <KeyRow key={p} p={p} />)}
        </Group>
      </div>

      <ServerCard />
      <div className="px-4 md:px-7">
        <Group footer="Blocked by CORS? Route calls through the server.">
          <Field label="Server URL"><input value={settings.server.url} onChange={(e) => setSettings((s) => ({ ...s, server: { ...s.server, url: e.target.value } }))} className={inputCls} /></Field>
          <Row title="Route API calls through local server" right={<Toggle on={settings.server.useProxy} onChange={(v) => setSettings((s) => ({ ...s, server: { ...s.server, useProxy: v } }))} />} />
        </Group>
      </div>

      <Sheet open={waOpen} onClose={() => setWaOpen(false)} title="WhatsApp">
        <div className="px-4 pb-8">
          <div className="mb-5 flex flex-col items-center pt-2 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-[#25d366] text-white"><MessageCircle size={34} fill="white" /></span>
            <div className="mt-3 text-[20px] font-bold">Connect WhatsApp</div>
            <div className="mt-1 max-w-xs text-[14px] text-label2">Agents send summaries, PDFs links and alerts straight to your chat.</div>
          </div>
          <Group header="Your number" footer="Include country code, e.g. 447700900123">
            <Field label="Phone"><input value={wa.phone} onChange={(e) => setWa({ phone: e.target.value.replace(/[^\d]/g, "") })} inputMode="tel" placeholder="Country code + number" className={inputCls} /></Field>
          </Group>
          <button disabled={wa.phone.length < 8} onClick={() => { setWa({ connected: true }); window.open(`https://wa.me/${wa.phone}?text=${encodeURIComponent("✅ Nspaces Agent is connected to this WhatsApp.")}`, "_blank"); toast("WhatsApp connected"); }}
            className="press mb-7 w-full rounded-[14px] bg-[#25d366] py-3.5 text-[17px] font-semibold text-white disabled:opacity-40">One-tap connect & send test</button>
          <Group header="Optional · WhatsApp Cloud API" footer="Add a Meta token for automatic sending.facebook.com.">
            <Field label="Token"><input type="password" value={wa.token} onChange={(e) => { setWa({ token: e.target.value.trim() }); setWaTest("idle"); setWaMsg(""); }} placeholder="EAAG…" className={inputCls} /></Field>
            <Field label="Phone ID"><input value={wa.phoneNumberId} onChange={(e) => { setWa({ phoneNumberId: e.target.value.trim() }); setWaTest("idle"); setWaMsg(""); }} placeholder="1234567890" className={inputCls} /></Field>
            <Row icon={<CheckCircle2 size={17} />} iconBg={waTest === "ok" ? "#34c759" : "#8e8e93"}
              title={waTest === "ok" ? "Cloud API ready" : waTest === "fail" ? "Cloud API check failed" : "Verify the Cloud API key"}
              subtitle={waMsg || (wa.token && wa.phoneNumberId ? "Token and phone number ID look complete" : "Add both fields to enable automatic sending")}
              onClick={wa.token && wa.phoneNumberId ? testWa : undefined}
              right={wa.token && wa.phoneNumberId ? (
                <button onClick={testWa} disabled={waTest === "testing"} className="press shrink-0 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-[#007aff] shadow-sm disabled:opacity-40">
                  {waTest === "testing" ? <Loader2 size={13} className="animate-spin" /> : waTest === "ok" ? <Check size={13} /> : "Test"}
                </button>
              ) : undefined} />
          </Group>
          {wa.connected && <Group><Row title="Disconnect WhatsApp" danger onClick={() => { setWa({ connected: false, token: "", phoneNumberId: "" }); setWaOpen(false); }} /></Group>}
        </div>
      </Sheet>
    </div>
  );
}

// ---------------- Settings ----------------
export function SettingsView() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const toast = useRuntime((s) => s.showToast);
  const models = useRuntime((s) => s.models);
  const [installEvt, setInstallEvt] = useState<any>((window as any).__installPrompt ?? null);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  useEffect(() => {
    const h = (e: any) => { e.preventDefault(); (window as any).__installPrompt = e; setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h); return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const exportData = () => {
    const s = useStore.getState();
    const data = JSON.stringify({ bots: s.bots, threads: s.threads, docs: s.docs, routines: s.routines, settings: { ...s.settings, browserKey: "", keys: { coarena: "", xai: "", openai: "", deepseek: "", mistral: "", gemini: "" } } }, null, 2);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type: "application/json" })); a.download = `nspaces-backup-${Date.now()}.json`; a.click();
  };
  const importData = () => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "application/json";
    i.onchange = async () => { try { const d = JSON.parse(await i.files![0].text()); const keys = useStore.getState().settings.keys; useStore.getState().importAll({ ...d, settings: { ...useStore.getState().settings, ...d.settings, keys, browserKey: useStore.getState().settings.browserKey } }); toast("Backup restored"); } catch { toast("Invalid backup file"); } };
    i.click();
  };
  const set = (p: Partial<typeof settings>) => setSettings((s) => ({ ...s, ...p }));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-10">
      <LargeTitle title="Settings" sub="Your workspace, keys, agents and install — all on this device." />
      <div className="px-4 md:px-7">
        <div className="mb-7 flex items-center gap-3 rounded-[22px] bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
          <span className="flex h-14 w-14 items-center justify-center rounded-[18px] text-[22px] font-black text-white"
            style={{ background: "linear-gradient(135deg,#0a84ff 0%,#5e5ce6 55%,#bf5af2 100%)" }}>{(settings.userName || "Y").trim()[0]?.toUpperCase() ?? "Y"}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[18px] font-bold tracking-tight">{settings.userName || "You"}</div>
            <div className="truncate text-[13px] text-label2">Nspaces workspace · Free plan · this device</div>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-[#34c759]/12 px-2.5 py-1 text-[12px] font-semibold text-[#34c759]"><span className="h-1.5 w-1.5 rounded-full bg-[#34c759]" />Active</span>
        </div>

        <Group>
          <Field label="Your name"><input value={settings.userName} onChange={(e) => set({ userName: e.target.value })} className={inputCls} /></Field>
        </Group>

        <Group header="My stuff · people & access" footer="Add a teammate, make them co-admin, pick what they see."><div className="p-3"><TeamAccess /></div></Group>

        <Group header="Access control" footer="Super Admin: show or hide areas per seat."><AccessControl /></Group>

      <Group header="Nspaces AI · Free Model API" footer="One key powers every agent.">
          <Row icon={<KeyRound size={17} />} iconBg="#0a84ff" title={settings.keys.coarena ? "API key connected" : "Workspace key active"} subtitle={settings.keys.coarena ? `${settings.keys.coarena.slice(0, 6)}…${settings.keys.coarena.slice(-4)} · one key for all agents` : "COARENA_API_KEY on the server · nothing stored in the app"}
            right={<a href="#/connections" onClick={(e) => { e.preventDefault(); useRuntime.getState().set({ drawer: false }); window.dispatchEvent(new CustomEvent("coarena:navigate", { detail: "connections" })); }} className="rounded-full bg-[#007aff] px-3 py-1.5 text-[13px] font-semibold text-white">Manage</a>} />
          <Row icon={<Sparkles size={17} />} iconBg="#5e5ce6" title="Model catalogue" subtitle={`${models.length} model${models.length === 1 ? "" : "s"} available · ${models[0] ?? "—"}`}
            onClick={async () => { useRuntime.getState().set({ modelsLoading: true }); const m = await listCoarenaModels(settings.keys.coarena); useRuntime.getState().set({ models: m, modelsLoading: false }); toast(`${m.length} models loaded`); }} chevron />
          <Row icon={<Globe size={17} />} iconBg="#4285f4" title={settings.browserKey ? "Browser / Google Cloud key saved" : "Browser / Google Cloud key"} subtitle={settings.browserKey ? `${settings.browserKey.slice(0, 6)}… · optional, for browser automations` : "Optional · AIza…"}
            onClick={() => window.dispatchEvent(new CustomEvent("coarena:navigate", { detail: "connections" }))} chevron />
        </Group>

        <Group header="Appearance & language" footer="Agents reply in your chosen language.">
          <div className="px-4 py-3"><div className="mb-2 text-[15px]">Theme · ⌘J</div><Segmented value={settings.theme} onChange={(v) => set({ theme: v })} options={[{ value: "light", label: "☀️ Light" }, { value: "dark", label: "🌙 Dark" }]} /></div>
          <div className="px-4 py-3"><div className="mb-2 text-[15px]">Reply language</div><Segmented value={settings.language} onChange={(v) => set({ language: v })} options={[{ value: "bn", label: "বাংলা" }, { value: "en", label: "English" }, { value: "auto", label: "Auto" }]} /></div>
          <Row title="Smart answer length" subtitle="Short questions → short; long questions → long" right={<Toggle on={settings.adaptive} onChange={(v) => set({ adaptive: v })} />} />
        </Group>

        <Group header="App" footer={standalone ? "Running as an installed app." : isIOS ? "On iPhone/iPad: tap Share → Add to Home Screen to install as a full-screen app." : "Install for a native app experience on Windows, macOS, Android, iPad and iPhone."}>
          <Row icon={<Smartphone size={17} />} iconBg="#007aff" title={standalone ? "Installed" : "Install app"} subtitle="PWA · works offline" chevron={!standalone}
            onClick={standalone ? undefined : async () => { if (installEvt) { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); } else toast(isIOS ? "Tap Share → Add to Home Screen" : "Use your browser menu → Install app"); }} />
        </Group>

        <Group header="Behaviour">
          <Row icon={<ShieldCheck size={17} />} iconBg="#34c759" title="Ask before actions" subtitle="Clicks, typing & WhatsApp sends" right={<Toggle on={settings.approvals} onChange={(v) => set({ approvals: v })} />} />
          <Row icon={<ThumbsUp size={17} />} iconBg="#0a84ff" title="Send reply ratings" subtitle="Thumbs up/down go to Nspaces /v1/feedback" right={<Toggle on={settings.feedback} onChange={(v) => set({ feedback: v })} />} />
          <Row icon={<Bell size={17} />} iconBg="#ff3b30" title="Notifications" subtitle="When an Agent finishes in background" right={<Toggle on={settings.notifications} onChange={async (v) => {
            if (v && typeof Notification !== "undefined") { const p = await Notification.requestPermission(); if (p !== "granted") { toast("Notifications blocked by browser"); return; } }
            set({ notifications: v });
          }} />} />
          <Row icon={<Gauge size={17} />} iconBg="#ff9500" title="Max agent steps" subtitle="Tool calls per turn"
            right={<div className="flex items-center gap-0 overflow-hidden rounded-lg bg-grouped">
              <button onClick={() => set({ maxSteps: Math.max(1, settings.maxSteps - 1) })} className="px-3 py-1 text-[18px] text-[#007aff]">−</button>
              <span className="w-6 text-center text-[15px] font-semibold">{settings.maxSteps}</span>
              <button onClick={() => set({ maxSteps: Math.min(15, settings.maxSteps + 1) })} className="px-3 py-1 text-[18px] text-[#007aff]">+</button>
            </div>} />
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-[29px] w-[29px] items-center justify-center rounded-[7px] bg-[#5856d6] text-white"><Thermometer size={17} /></span>
            <div className="flex-1"><div className="text-[16px]">Creativity</div><input type="range" min={0} max={1.2} step={0.1} value={settings.temperature} onChange={(e) => set({ temperature: Number(e.target.value) })} className="mt-1 w-full accent-[#007aff]" /></div>
            <span className="w-8 text-right text-[15px] text-label2">{settings.temperature.toFixed(1)}</span>
          </div>
        </Group>

        <Group header="Data" footer="Backups never include API keys.">
          <Row icon={<Download size={17} />} iconBg="#007aff" title="Export backup" onClick={exportData} chevron />
          <Row icon={<Upload size={17} />} iconBg="#34c759" title="Import backup" onClick={importData} chevron />
          <Row icon={<RotateCcw size={17} />} iconBg="#ff3b30" title="Reset everything" danger onClick={() => { if (confirm("Delete all agents, chats, memories and keys?")) { useStore.getState().resetAll(); toast("Reset complete"); } }} />
        </Group>

        <div className="flex flex-col items-center gap-1 pb-6 text-[12px] text-label3">
          <Sparkles size={13} /> Nspaces · AI agent workspace · v1.0
        </div>
      </div>
    </div>
  );
}

type RemoteSession = { code: string; name: string; platform: string | null; width: number | null; height: number | null; live: boolean; updated_at: string; has_frame?: boolean; owner_email?: string | null; allow_control?: boolean; shared?: boolean };

export function RemoteView() {
  const [sessions, setSessions] = useState<RemoteSession[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState<RemoteSession | null>(null);
  const [frame, setFrame] = useState<{ image: string; at: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [ctlId, setCtlId] = useState("");
  const [ctlShot, setCtlShot] = useState("");
  const [ctlBusy, setCtlBusy] = useState("");
  const [ctlText, setCtlText] = useState("");
  const [ctlLog, setCtlLog] = useState<string[]>([]);
  const [remoteText, setRemoteText] = useState("");
  const [sentCount, setSentCount] = useState(0);

  /** Send one pointer or key event to the shared device. */
  async function sendInput(code: string, event: Record<string, any>) {
    setSentCount((n) => n + 1);
    await fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "input", code, event }) }).catch(() => undefined);
  }

  async function load() {
    try {
      const r = await fetch("/api/remote?action=list", { cache: "no-store" }).then((x) => x.json());
      setSessions(Array.isArray(r.sessions) ? r.sessions : []);
    } catch { /* offline */ }
  }
  useEffect(() => { void load(); const t = setInterval(() => void load(), 6000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/api/remote?action=frame&code=${encodeURIComponent(open.code)}`, { cache: "no-store" }).then((x) => x.json());
        if (alive && r?.frame) setFrame({ image: r.frame, at: r.updated_at });
      } catch { /* keep last frame */ }
    };
    void tick();
    const t = setInterval(() => void tick(), 1100);
    return () => { alive = false; clearInterval(t); };
  }, [open]);

  async function create() {
    setBusy("create");
    try {
      const r = await fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create", name: name.trim() || "Remote device" }) }).then((x) => x.json());
      if (r.code) { setName(""); await load(); }
    } finally { setBusy(""); }
  }

  const link = (code: string) => `${location.origin}/remote/${code}`;

  return (
    <div className="pb-24">
      <LargeTitle title="Remote devices" subtitle="Watch another PC, phone or tablet live, AnyDesk style" />
      <Group header="Add a device" className="mx-4 md:mx-7" footer="Open the link on the other device, then tap to control.">
        <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="flex items-center gap-2 px-3 py-2">
          <MonitorSmartphone size={18} className="text-[#ff375f]" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Device name, e.g. Office PC or iPhone" className={inputCls} />
          <button disabled={busy === "create"} className="press rounded-full bg-[#ff375f] px-3.5 py-1.5 text-[15px] font-semibold text-white disabled:opacity-40">
            {busy === "create" ? "Adding…" : "Add"}
          </button>
        </form>
      </Group>

      <Group header="Devices" className="mx-4 md:mx-7">
        {sessions.length === 0 && <div className="px-3 py-4 text-[13px] text-label2">No devices yet. Add one above, then open its link on that device.</div>}
        {sessions.map((s) => (
          <div key={s.code} className="flex items-center gap-2.5 border-b border-sep px-3 py-2.5 last:border-0">
            <span className={`h-2 w-2 shrink-0 rounded-full ${s.live ? "bg-[#34c759]" : "bg-[#c7c7cc]"}`} />
            <button onClick={() => { setFrame(null); setRemoteText(""); setOpen(s); }} className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[15px] font-medium">{s.name}</span>
                {s.shared && <span className="shrink-0 rounded-full bg-[#5e5ce6]/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#5e5ce6]">shared</span>}
                {s.allow_control === false && <span className="shrink-0 rounded-full bg-black/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-label2">view only</span>}
              </div>
              <div className="truncate text-[12px] text-label2">{s.code} · {s.platform || "device"} · {s.live ? "live" : "offline"}{s.shared && s.owner_email ? ` · ${s.owner_email}` : ""}</div>
            </button>
            {!s.shared && (
              <button
                onClick={() => void fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "control", code: s.code, allowControl: s.allow_control === false }) }).then(() => load())}
                className={`press rounded-full px-2 py-1 text-[11.5px] font-semibold ${s.allow_control === false ? "bg-fill text-label2" : "bg-[#34c759]/15 text-[#248a3d]"}`}
                title="Allow control"
              >
                {s.allow_control === false ? "Control off" : "Control on"}
              </button>
            )}
            <button onClick={() => { void navigator.clipboard?.writeText(link(s.code)); setCopied(s.code); setTimeout(() => setCopied(""), 1500); }} className="press grid h-8 w-8 place-items-center rounded-full bg-fill text-label2" title="Copy link">
              {copied === s.code ? <Check size={14} /> : <Copy size={14} />}
            </button>
            <button onClick={() => void fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remove", code: s.code }) }).then(() => load())} className="press grid h-8 w-8 place-items-center rounded-full bg-fill text-[#ff3b30]" title="Remove">
              <X size={14} />
            </button>
          </div>
        ))}
      </Group>

      <Group header="Cloud desktop · full control" className="mx-4 md:mx-7" footer="Real remote desktop. Tap to click, type to send keys.">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <button onClick={async () => { setCtlBusy("start"); try { const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start" }) }).then((x) => x.json()); if (r.id) { setCtlId(r.id); setCtlLog((l) => ["Desktop started", ...l].slice(0, 6)); } else setCtlLog((l) => [String(r.error || "start failed"), ...l].slice(0, 6)); } finally { setCtlBusy(""); } }} disabled={ctlBusy === "start"} className="press rounded-full bg-[#ff375f] px-3.5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-50">
            {ctlBusy === "start" ? "Starting…" : ctlId ? "Restart desktop" : "Start desktop"}
          </button>
          {ctlId && <span className="text-[12px] text-label2">{ctlId}</span>}
        </div>
        {ctlId && (
          <div className="px-3 pb-3">
            <div className="overflow-hidden rounded-[14px] border border-sep bg-black">
              <img src={ctlShot || undefined} alt="Cloud desktop" onClick={async (e) => {
                const box = (e.target as HTMLImageElement).getBoundingClientRect();
                const x = Math.round(((e.clientX - box.left) / box.width) * ((e.target as HTMLImageElement).naturalWidth || box.width));
                const y = Math.round(((e.clientY - box.top) / box.height) * ((e.target as HTMLImageElement).naturalHeight || box.height));
                setCtlBusy("click");
                try { const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "click", id: ctlId, x, y }) }).then((x2) => x2.json()); if (r.image) setCtlShot(r.image); setCtlLog((l) => [`click ${x},${y}`, ...l].slice(0, 6)); } finally { setCtlBusy(""); }
              }} className="w-full cursor-crosshair object-contain" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input value={ctlText} onChange={(e) => setCtlText(e.target.value)} placeholder="Type into the remote desktop" className={inputCls} />
              <button onClick={async () => { if (!ctlText.trim()) return; setCtlBusy("type"); try { const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "type", id: ctlId, text: ctlText }) }).then((x) => x.json()); if (r.image) setCtlShot(r.image); setCtlLog((l) => [`typed ${ctlText.slice(0, 18)}`, ...l].slice(0, 6)); setCtlText(""); } finally { setCtlBusy(""); } }} disabled={ctlBusy === "type"} className="press rounded-full bg-[#007aff] px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50">Type</button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["Return", "Tab", "BackSpace", "Escape", "ctrl+a", "ctrl+c", "super"].map((k) => (
                <button key={k} onClick={async () => { setCtlBusy("key"); try { const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "key", id: ctlId, keys: k }) }).then((x) => x.json()); if (r.image) setCtlShot(r.image); setCtlLog((l) => [k, ...l].slice(0, 6)); } finally { setCtlBusy(""); } }} className="press rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium">{k}</button>
              ))}
              <button onClick={async () => { setCtlBusy("shot"); try { const r = await fetch("/api/cloud-browser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "shot", id: ctlId }) }).then((x) => x.json()); if (r.image) setCtlShot(r.image); } finally { setCtlBusy(""); } }} className="press rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium">Refresh screen</button>
            </div>
            {ctlLog.length > 0 && <div className="mt-2 space-y-0.5 text-[11.5px] text-label2">{ctlLog.map((l, i) => <div key={i}>{l}</div>)}</div>}
          </div>
        )}
      </Group>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name || "Remote device"} size="full">
        <div className="flex h-full min-h-0 flex-col">
          <div className="browser-frame m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] bg-black">
            {frame ? (
              <img
                src={frame.image}
                alt="Remote screen"
                className={`h-full w-full object-contain ${open && open.allow_control !== false ? "cursor-crosshair" : ""}`}
                onClick={(e) => {
                  if (!open || open.allow_control === false) return;
                  const box = (e.target as HTMLImageElement).getBoundingClientRect();
                  const nw = (e.target as HTMLImageElement).naturalWidth || box.width;
                  const nh = (e.target as HTMLImageElement).naturalHeight || box.height;
                  // letterbox aware: map the visible picture, not the element box
                  const scale = Math.min(box.width / nw, box.height / nh);
                  const drawW = nw * scale, drawH = nh * scale;
                  const offX = box.left + (box.width - drawW) / 2, offY = box.top + (box.height - drawH) / 2;
                  const dx = Math.round(((e.clientX - offX) / drawW) * nw);
                  const dy = Math.round(((e.clientY - offY) / drawH) * nh);
                  if (dx < 0 || dy < 0 || dx > nw || dy > nh) return;
                  void sendInput(open.code, { t: "click", x: dx, y: dy });
                }}
                onWheel={(e) => {
                  if (!open || open.allow_control === false) return;
                  void sendInput(open.code, { t: "scroll", dy: e.deltaY > 0 ? 120 : -120 });
                }}
              />
            ) : (
              <div className="grid h-full place-items-center px-6 text-center text-[13px] text-white/70">
                Waiting for the device. Open {open ? link(open.code) : ""} there and allow screen capture.
              </div>
            )}
          </div>
          {open && open.allow_control !== false && (
            <div className="flex items-center gap-2 px-3 pb-2">
              <input
                value={remoteText}
                onChange={(e) => setRemoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    for (const ch of remoteText) void sendInput(open.code, { t: "key", key: ch });
                    void sendInput(open.code, { t: "key", key: "Enter" });
                    setRemoteText("");
                  } else if (e.key === "Backspace" && !remoteText) {
                    void sendInput(open.code, { t: "key", key: "Backspace" });
                  }
                }}
                placeholder="Type on the other device"
                className={inputCls}
              />
              <button
                onClick={() => { for (const ch of remoteText) void sendInput(open.code, { t: "key", key: ch }); setRemoteText(""); }}
                className="press rounded-full bg-[#007aff] px-3 py-1.5 text-[13px] font-semibold text-white"
              >
                Send
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 px-3 pb-3 text-[12.5px] text-label2">
            <MonitorSmartphone size={14} />
            <span className="min-w-0 flex-1 truncate">{open ? link(open.code) : ""}</span>
            {sentCount > 0 && <span>{sentCount} sent</span>}
            {frame && <span>{new Date(frame.at).toLocaleTimeString()}</span>}
          </div>
        </div>
      </Sheet>
    </div>
  );
}
