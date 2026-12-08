// @ts-nocheck
import { readFile, prettySize, type Attachment } from "../lib/files";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Paperclip, FileArchive, FileImage, FileSpreadsheet, FileAudio, FileVideo, File as FileIcon, Square, SlidersHorizontal, X, Trash2, ChevronDown, Smartphone, Monitor, Tablet, RefreshCw, Download, Loader2, PanelRight, History, FileText } from "lucide-react";
import { useStore, useRuntime, PROVIDERS, type Provider } from "../lib/store";
import { runBot, stopBot, quickBrowse } from "../lib/agent";
import { listCoarenaModels, hasServerCoarenaKey } from "../lib/providers";
import { isFreeModel, prettyModel } from "../lib/coarena";
import HistorySheet from "./HistorySheet";
import DocumentSheet from "./DocumentSheet";
import BotAvatar, { StatusDot } from "./BotAvatar";
import MessageItem from "./MessageItem";
import { Sheet, MenuButton } from "./ui";
import { cn } from "../utils/cn";

const SUGGESTIONS = [
  "Open immigration.gov.fj and tell me the work permit steps",
  "Draft a visa cover letter for a client going to Serbia",
  "Build a one-page app to track visa cases and push it to my repo",
];

export default function ChatView({ botId, onEdit, onOpenKeys }: { botId: string; onEdit: () => void; onOpenKeys: () => void }) {
  const bots = useStore((s) => s.bots);
  const bot = useStore((s) => s.bots.find((b) => b.id === botId));
  const thread = useStore((s) => s.threads[botId]) ?? [];
  const keys = useStore((s) => s.settings.keys);
  const lang = useStore((s) => s.settings.language);
  const updateBot = useStore((s) => s.updateBot);
  const clearThread = useStore((s) => s.clearThread);
  const liveId = useRuntime((s) => s.live[botId]);
  const rightOpen = useRuntime((s) => s.rightOpen);
  const setRT = useRuntime((s) => s.set);
  const showToast = useRuntime((s) => s.showToast);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reading, setReading] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [listening, setListening] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [device, setDevice] = useState<"phone" | "tablet" | "desktop">("desktop");
  const [modelOpen, setModelOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [customModel, setCustomModel] = useState("");
  const models = useRuntime((s) => s.models);
  const modelsLoading = useRuntime((s) => s.modelsLoading);
  const setRTModels = useRuntime((s) => s.set);
  const [pKey, setPKey] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<any>(null);
  const stick = useRef(true);

  useEffect(() => {
    (window as any).__activeBot = botId; updateBot(botId, { unread: 0 }); stick.current = true;
    return () => { if ((window as any).__activeBot === botId) (window as any).__activeBot = null; };
  }, [botId]);
  useEffect(() => { const el = scrollRef.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [thread, botId]);
  useEffect(() => { const ta = taRef.current; if (ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 200) + "px"; } }, [input]);

  if (!bot) return null;
  const busy = !!liveId;
  const [serverKey, setServerKey] = useState(false);
  useEffect(() => { let on = true; hasServerCoarenaKey().then((r) => on && setServerKey(r)); return () => { on = false; }; }, []);
  const hasKey = !!keys[bot.provider] || (bot.provider === "coarena" && serverKey);
  const liveMsg = busy ? thread.find((m) => m.id === liveId) : null;
  const liveStep = liveMsg?.steps?.slice().reverse().find((s) => s.status === "running" || s.status === "approval");
  const liveLabel = liveStep ? liveStep.label : liveMsg?.content ? (lang === "bn" ? "উত্তর লিখছে…" : "Writing response…") : (lang === "bn" ? "ভাবছে…" : "Thinking…");

  // A task that needs the web opens the real browser by itself, then reports back.
  const autoBrowse = async (text: string) => {
    const t = (text || "").trim();
    if (!t) return;
    const url = (t.match(/https?:\/\/[^\s)]+/) || [])[0] || "";
    const wantsWeb = /browse|website|web ?site|open (the )?(site|page|link)|check (the )?(site|portal|page)|search (the )?web|scrape|screenshot|login page|apply online|visa portal/i.test(t);
    if (!url && !wantsWeb) return;
    const browserBot = bots.find((b) => b.tools.includes("browse")) || bots.find((b) => b.id === "browser");
    setRT({ rightOpen: true, rightTab: "browser" });
    showToast(url ? "Opening the page in the live browser" : "Browser agent is on it");
    try {
      if (url) await quickBrowse(url, browserBot?.id);
      else if (browserBot) runBot(browserBot.id, t);
    } catch { /* the chat reply still continues */ }
  };

  const send = (text = input) => {
    const t = text.trim(); if ((!t && !files.length) || busy || reading.length) return;
    setInput(""); const f = files; setFiles([]); stick.current = true;
    navigator.vibrate?.(10);
    // one visible bloom on the gradient, then it settles into the working state
    setSending(true); window.setTimeout(() => setSending(false), 950);
    void autoBrowse(t);
    runBot(botId, t || `Please review the attached file${f.length > 1 ? "s" : ""}.`, { attachments: f });
  };
  // Text typed on the simple home screen is sent as soon as the chat opens.
  useEffect(() => {
    const p = useRuntime.getState().pendingPrompt;
    if (!p) return;
    useRuntime.getState().set({ pendingPrompt: null });
    send(p);
  }, []);

  const retry = () => { const u = [...thread].reverse().find((m) => m.role === "user"); if (u) runBot(botId, u.content); };

  const onFiles = async (list: FileList | File[] | null) => {
    const arr = Array.from(list ?? []);
    if (!arr.length) return;
    const room = 10 - files.length;
    if (room <= 0) { showToast("Up to 10 files per message"); return; }
    const take = arr.slice(0, room);
    if (arr.length > room) showToast(`Only ${room} more file${room === 1 ? "" : "s"} fit, the rest were skipped`);
    setReading((r) => [...r, ...take.map((f) => f.name)]);
    for (const f of take) {
      try {
        const att = await readFile(f);
        setFiles((p) => [...p, att]);
        if (att.kind === "pdf" && !att.text) showToast(att.note || "No readable text in this PDF");
      } catch (e: any) {
        showToast(String(e?.message || `Could not read ${f.name}`).slice(0, 120));
      } finally {
        setReading((r) => { const i = r.indexOf(f.name); return i < 0 ? r : [...r.slice(0, i), ...r.slice(i + 1)]; });
      }
    }
  };

  const onDrop = (e: React.DragEvent) => { e.preventDefault(); setDragOver(false); void onFiles(e.dataTransfer.files); };
  const onPaste = (e: React.ClipboardEvent) => {
    const fl = Array.from(e.clipboardData?.files ?? []);
    if (fl.length) { e.preventDefault(); void onFiles(fl); }
  };
  const fileIcon = (k: string) => k === "zip" ? FileArchive : k === "image" ? FileImage : k === "sheet" ? FileSpreadsheet : k === "audio" ? FileAudio : k === "video" ? FileVideo : k === "pdf" || k === "doc" || k === "text" ? FileText : FileIcon;

  const toggleMic = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { showToast("Voice input isn't supported in this browser"); return; }
    if (listening) { recRef.current?.stop(); return; }
    const r = new SR(); r.lang = lang === "bn" ? "bn-BD" : navigator.language || "en-US"; r.interimResults = true; r.continuous = false;
    const base = input;
    r.onresult = (e: any) => { const t = Array.from(e.results).map((x: any) => x[0].transcript).join(""); setInput((base ? base + " " : "") + t); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    recRef.current = r; r.start(); setListening(true);
  };

  const deviceW = { phone: 390, tablet: 820, desktop: "100%" }[device];

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col">
      {/* Header */}
      <header className="lg-bar pt-safe z-10 shrink-0">
        <div className="flex h-[60px] items-center gap-2 px-3 md:px-5">
          <MenuButton />
          <button onClick={onEdit} className="press flex min-w-0 items-center gap-2.5 rounded-xl px-1 py-1 text-left">
            <BotAvatar shape={bot.shape} color={bot.color} status={busy ? "working" : bot.status} size={34} ring={false} />
            <div className="min-w-0">
              <div className="truncate text-[16px] font-semibold leading-tight">{bot.name}</div>
              <div className="flex items-center gap-1.5 text-[12px] text-label2"><StatusDot status={busy ? "working" : bot.status} /><span className="truncate">{busy ? liveLabel : bot.title}</span></div>
            </div>
          </button>
          <div className="flex-1" />
          <button onClick={() => setModelOpen(true)} className="press lg-pill hidden h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium lg:flex">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: hasKey ? "#34c759" : "#ff9500" }} />Auto<ChevronDown size={12} />
          </button>
          <button onClick={() => setDocsOpen(true)} title="Documents" className="press hidden h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill sm:flex"><FileText size={17} /></button>
          <button onClick={() => setHistoryOpen(true)} title="Chat history" className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill"><History size={17} /></button>
          <button onClick={() => { if (confirm(`Clear chat with ${bot.name}?`)) clearThread(botId); }} title="Clear chat" className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill"><Trash2 size={17} /></button>
          <button onClick={onEdit} title="Agent settings" className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill"><SlidersHorizontal size={17} /></button>
          <button onClick={() => setRT({ rightOpen: !rightOpen, rightTab: "browser" })} title="Computer"
            className={cn("press relative flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-all", rightOpen ? "bg-[#007aff] text-white shadow-[0_6px_18px_rgba(0,122,255,.35)]" : "lg-pill text-label")}>
            <Monitor size={16} /><span className="hidden sm:inline">Computer</span>
            {busy && <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[#34c759]" />}
          </button>
        </div>
      </header>

      {/* Thread */}
      <div ref={scrollRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-4 md:px-8">
          {thread.length === 0 ? (
            <div className="fade-up flex min-h-[55vh] flex-col items-center justify-center text-center">
              <div className="relative"><div className="absolute inset-0 scale-150 rounded-full blur-2xl" style={{ background: bot.color, opacity: 0.25 }} /><BotAvatar shape={bot.shape} color={bot.color} status={bot.status} size={92} /></div>
              <div className="mt-5 text-[28px] font-bold tracking-tight">{bot.name}</div>
              <div className="mt-1 max-w-sm text-[15px] text-label2">{bot.title} · {PROVIDERS[bot.provider].label}{bot.agentId ? " Agent" : ""}</div>

            </div>
          ) : (
            <div className="space-y-6">
              {thread.map((m) => <MessageItem key={m.id} m={m} bot={bot} live={liveId === m.id} onPreview={setPreview} onOpenKeys={onOpenKeys} onRetry={retry} onToast={showToast} />)}

            </div>
          )}
        </div>
      </div>

      {/* Fixed composer */}
      <div className="pb-safe relative z-10 shrink-0 px-3 pt-1 md:px-8">
        <div className="mx-auto w-full max-w-[900px]">
          {(files.length > 0 || reading.length > 0) && (
            <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
              {files.map((f, i) => {
                const Ico = fileIcon(f.kind);
                return (
                  <div key={f.id} title={f.note} className="pop lg-pill relative flex shrink-0 items-center gap-2 rounded-[16px] py-1.5 pl-1.5 pr-8">
                    {f.kind === "image" && f.dataUrl
                      ? <img src={f.dataUrl} alt="" className="h-10 w-10 rounded-[11px] object-cover" />
                      : <span className="flex h-10 w-10 items-center justify-center rounded-[11px] bg-[#007aff]/12 text-[#007aff]"><Ico size={18} /></span>}
                    <span className="min-w-0 max-w-[150px]">
                      <span className="block truncate text-[12.5px] font-semibold text-label">{f.name}</span>
                      <span className="block truncate text-[11px] text-label2">{prettySize(f.size)}{f.pages ? ` · ${f.pages} pages` : f.entries ? ` · ${f.entries} files` : ""}</span>
                    </span>
                    <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-fill2"><X size={11} /></button>
                  </div>
                );
              })}
              {reading.map((n, i) => (
                <div key={`r${i}`} className="lg-pill flex shrink-0 items-center gap-2 rounded-[16px] px-3 py-2.5 text-[12.5px] text-label2">
                  <Loader2 size={14} className="animate-spin text-[#007aff]" /><span className="max-w-[140px] truncate">Reading {n}</span>
                </div>
              ))}
            </div>
          )}
          <div
            data-busy={busy ? "true" : "false"}
            data-sending={sending ? "true" : "false"}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onPaste={onPaste}
            className={cn("composer-field lg-card composer-premium rounded-[30px] px-2.5 pt-2.5 pb-2.5 transition-all", listening && "ring-2 ring-[#ff3b30]/60", dragOver && "ring-2 ring-[#007aff]")}
          >
            {busy && (
              <button onClick={() => setRT({ rightOpen: true, rightTab: "activity" })} className="press mb-1 flex w-full items-center gap-2 rounded-2xl px-2 py-1 text-left text-[12.5px]">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#007aff] text-white"><Loader2 size={11} className="animate-spin" /></span>
                <span className="shimmer-text min-w-0 flex-1 truncate font-semibold">{liveLabel}</span>
                <span className="shrink-0 text-label2">{liveMsg?.steps?.length ?? 0} steps</span>
                <PanelRight size={13} className="shrink-0 text-[#007aff]" />
              </button>
            )}
            <textarea
              ref={taRef} rows={1} value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !(e.nativeEvent as any).isComposing && window.innerWidth >= 768) { e.preventDefault(); send(); } }}
              placeholder={listening ? (lang === "bn" ? "শুনছি…" : "Listening…") : lang === "bn" ? `${bot.name} কে বার্তা লিখুন` : `Message ${bot.name}`}
              className="block max-h-[220px] w-full resize-none bg-transparent px-3.5 py-2 text-[16.5px] leading-7 outline-none placeholder:text-label3"
            />
            <div className="mt-1 flex items-center gap-1">
              <button onClick={() => fileRef.current?.click()} title="Attach" className="press flex h-9 w-9 items-center justify-center rounded-full text-label2 hover:bg-fill"><Paperclip size={18} /></button>
              <input ref={fileRef} type="file" multiple hidden accept="*/*" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
              <button onClick={() => setModelOpen(true)} className="press flex h-8 min-w-0 items-center gap-1.5 rounded-full bg-fill px-2.5 text-[12.5px] font-medium text-label">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: hasKey ? "#34c759" : "#ff9500" }} />
                <span className="truncate">Auto</span><ChevronDown size={12} className="shrink-0" />
              </button>
              <div className="flex-1" />
              <button onClick={toggleMic} title="Voice" className={cn("press flex h-9 w-9 items-center justify-center rounded-full", listening ? "bg-[#ff3b30] text-white" : "text-label2 hover:bg-fill")}><Mic size={18} /></button>
              {busy ? (
                <button onClick={() => stopBot(botId)} className="press flex h-9 w-9 items-center justify-center rounded-full bg-label text-[var(--surface)]"><Square size={12} fill="currentColor" /></button>
              ) : (
                <button onClick={() => send()} disabled={!input.trim() && !files.length} className="press flex h-11 w-11 items-center justify-center rounded-full bg-[#007aff] text-white shadow-[0_8px_22px_rgba(0,122,255,.45)] transition-all hover:scale-[1.04] active:scale-95 disabled:bg-fill2 disabled:text-label3 disabled:shadow-none"><ArrowUp size={20} strokeWidth={2.8} /></button>
              )}
            </div>
          </div>
          <div className="mt-1.5 pb-0.5 text-center text-[11px] text-label3">Nspaces · {bot.name} {lang === "bn" ? "বাংলায় উত্তর দেবে" : "may make mistakes — verify important info"}</div>
        </div>
      </div>

      <HistorySheet botId={botId} open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <DocumentSheet open={docsOpen} onClose={() => setDocsOpen(false)} agentName={bot.name} />

      {/* Model switcher */}
      <Sheet open={modelOpen} onClose={() => setModelOpen(false)} title="Model">
        <div className="p-4">
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => {
            const raw = p === "coarena" ? (models.length ? models : PROVIDERS[p].models) : PROVIDERS[p].models;
            const list = p === "coarena"
              ? [...raw].sort((a, b) => Number(isFreeModel(b)) - Number(isFreeModel(a)))
              : raw;
            return (
              <div key={p} className="mb-4">
                <div className="mb-1.5 flex items-center gap-2 px-2 text-[13px] uppercase text-label2">
                  {PROVIDERS[p].label}
                  {p === "coarena" && <span className="rounded-full bg-[#0a84ff]/12 px-1.5 py-px text-[10px] font-bold normal-case tracking-wide text-[#0a84ff]">DEFAULT</span>}
                  {!keys[p] && !(p === "coarena" && serverKey) && <span className="normal-case text-[#ff9500]">· no key</span>}
                  {p === "coarena" && !keys[p] && serverKey && <span className="normal-case text-[#34c759]">· workspace key</span>}
                  {p === "coarena" && (
                    <button onClick={async () => { setRTModels({ modelsLoading: true }); const m = await listCoarenaModels(keys.coarena); setRTModels({ models: m, modelsLoading: false }); showToast(m.length > 1 ? `${m.length} models loaded` : "Using the built-in model list"); }}
                      className="ml-auto flex items-center gap-1 normal-case text-[#007aff] disabled:opacity-40" disabled={modelsLoading}>
                      <RefreshCw size={12} className={modelsLoading ? "animate-spin" : ""} />{modelsLoading ? "Loading" : "Refresh"}
                    </button>
                  )}
                </div>
                <div className="overflow-hidden rounded-[14px] bg-surface">
                  {list.map((m) => (
                    <button key={m} onClick={() => { updateBot(botId, { provider: p, model: m }); setModelOpen(false); }} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[15px] shadow-[inset_0_-0.5px_0_var(--sep)] last:shadow-none active:bg-fill">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate">{m}</span>
                        {p === "coarena" && (
                          <span className={`shrink-0 rounded-full px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide ${isFreeModel(m) ? "bg-[#34c759]/15 text-[#248a3d]" : "bg-[#ff9500]/15 text-[#a35f00]"}`}>
                            {isFreeModel(m) ? "free" : "paid"}
                          </span>
                        )}
                      </span>
                      {bot.provider === p && bot.model === m && <span className="shrink-0 text-[#007aff]">✓</span>}
                    </button>
                  ))}
                </div>
                {p === "coarena" && (
                  <form onSubmit={(e) => { e.preventDefault(); if (customModel.trim()) { updateBot(botId, { provider: "coarena", model: customModel.trim() }); setCustomModel(""); setModelOpen(false); } }}
                    className="mt-2 flex items-center gap-2 rounded-[12px] bg-fill px-3">
                    <span className="shrink-0 text-[12px] text-label2">Custom</span>
                    <input value={customModel} onChange={(e) => setCustomModel(e.target.value)} placeholder="model id from /v1/models" className="h-10 w-full bg-transparent text-[14px] outline-none placeholder:text-label3" />
                    <button className="shrink-0 text-[13px] font-semibold text-[#007aff]">Use</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* App preview */}
      <Sheet open={!!preview} onClose={() => setPreview(null)} title="App preview" size="full"
        right={<button onClick={() => { const b = new Blob([preview ?? ""], { type: "text/html" }); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "app.html"; a.click(); }} className="press flex h-8 w-8 items-center justify-center rounded-full text-[#007aff]"><Download size={18} /></button>}>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-center gap-2 px-4 pb-3">
            <button onClick={() => setPKey((k) => k + 1)} className="press flex h-8 w-10 items-center justify-center rounded-lg text-label2"><RefreshCw size={15} /></button>
          </div>
          <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-fill p-2 md:p-3">
            <div className="preview-frame flex h-full w-full justify-center">
              <iframe key={pKey} title="preview" srcDoc={preview ?? ""} sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
                className="h-full w-full rounded-xl bg-white shadow-xl transition-all duration-300 md:max-w-[1180px]" />
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
