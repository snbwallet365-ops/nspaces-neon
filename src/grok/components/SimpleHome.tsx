// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Sparkles, Globe, FileText, Plane, ShieldCheck, ChevronRight } from "lucide-react";
import { useStore, useRuntime } from "../lib/store";
import { useAccount } from "@/lib/auth";

/**
 * The simple front. One question box, four plain-language shortcuts and a single
 * health dot. Everything technical (providers, MCP, skills, routines, repos)
 * stays in the background behind Settings > Advanced.
 */
export default function SimpleHome({ onGo, onOpenChat }: { onGo: (s: string) => void; onOpenChat: (botId: string) => void }) {
  const bots = useStore((s) => s.bots);
  const history = useStore((s) => s.history);
  const { user } = useAccount();
  const [text, setText] = useState("");
  const [health, setHealth] = useState<"checking" | "good" | "backup">("checking");
  const box = useRef<HTMLTextAreaElement>(null);

  const name = (user?.name || user?.email?.split("@")[0] || "there").split(" ")[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // One quiet check: the owner never needs to see provider panels to know it works.
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const r = await fetch("/api/devices", { cache: "no-store" });
        const d = await r.json();
        if (!alive) return;
        const active = String(d?.active || "");
        const last = d?.quota?.lastFallback;
        setHealth(!r.ok ? "backup" : last || active === "runcloud" ? "backup" : "good");
      } catch {
        if (alive) setHealth("backup");
      }
    };
    void check();
    const t = setInterval(check, 120000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const recent = useMemo(() => {
    const rows: { botId: string; title: string; at: number }[] = [];
    for (const [botId, chats] of Object.entries(history || {})) {
      for (const c of chats.slice(0, 2)) rows.push({ botId, title: c.title, at: c.updatedAt });
    }
    return rows.sort((a, b) => b.at - a.at).slice(0, 3);
  }, [history]);

  const go = (prompt: string, botId?: string) => {
    const target = botId || bots.find((b) => b.main)?.id || bots[0]?.id;
    if (!target) return;
    const q = prompt.trim();
    if (q) useRuntime.getState().set({ pendingPrompt: q });
    onOpenChat(target);
  };

  const submit = () => {
    if (!text.trim()) return;
    go(text);
    setText("");
  };

  const quick = [
    { label: "Check a visa", hint: "Country, fees, timing", icon: Plane, color: "#0a84ff", prompt: "Check the visa requirements for " },
    { label: "Read documents", hint: "Passport, bank, photos", icon: FileText, color: "#34c759", prompt: "Check these documents for a visa application: " },
    { label: "Open a website", hint: "Research in the browser", icon: Globe, color: "#5e5ce6", prompt: "Open this website and tell me what matters: " },
    { label: "Status of a case", hint: "Where each file stands", icon: ShieldCheck, color: "#ff9500", prompt: "Where does my case stand right now?" },
  ];

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-[720px] px-5 pb-10 pt-8 sm:pt-12">
        <div className="flex items-center gap-2.5">
          <span className="relative inline-flex h-[9px] w-[9px]">
            <span
              className="relative inline-flex h-[9px] w-[9px] rounded-full"
              style={{
                background: health === "good" ? "#34c759" : health === "backup" ? "#ff9500" : "#c7c7cc",
                boxShadow: health === "good" ? "0 0 8px #34c759" : "none",
              }}
            />
          </span>
          <span className="text-[13px] font-medium text-label2">
            {health === "good" ? "Everything is running" : health === "backup" ? "Running on backup, still working" : "Checking"}
          </span>
        </div>

        <h1 className="mt-5 text-[30px] font-bold leading-[1.15] tracking-[-0.02em] sm:text-[34px]">
          {hello}, {name}.
        </h1>
        <p className="mt-1.5 text-[15px] text-label2">What do you need done?</p>

        <div className="mt-5 rounded-[22px] border border-black/8 bg-white/70 p-2 shadow-[0_10px_40px_-18px_rgba(0,0,0,.28)] backdrop-blur-xl dark:border-white/12 dark:bg-white/8">
          <textarea
            ref={box}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
            }}
            rows={2}
            placeholder="Ask anything, or describe the task…"
            className="w-full resize-none bg-transparent px-3 py-2.5 text-[16px] leading-[1.45] outline-none placeholder:text-label3"
          />
          <div className="flex items-center justify-between px-1.5 pb-1">
            <span className="pl-1 text-[12px] text-label3">Enter to send</span>
            <button
              onClick={submit}
              disabled={!text.trim()}
              className="press flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-35"
              style={{ background: "linear-gradient(135deg,#0a84ff,#5e5ce6)" }}
              aria-label="Send"
            >
              <ArrowUp size={18} />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {quick.map((q) => (
            <button
              key={q.label}
              onClick={() => {
                if (q.prompt.endsWith(" ")) { setText(q.prompt); box.current?.focus(); return; }
                go(q.prompt);
              }}
              className="press group flex flex-col items-start gap-2 rounded-[18px] border border-black/7 bg-white/60 p-3 text-left backdrop-blur-xl transition hover:bg-white/85 dark:border-white/10 dark:bg-white/6 dark:hover:bg-white/12"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-[11px]" style={{ background: `${q.color}1f`, color: q.color }}>
                <q.icon size={17} />
              </span>
              <span className="text-[13.5px] font-semibold leading-tight">{q.label}</span>
              <span className="text-[11.5px] leading-tight text-label3">{q.hint}</span>
            </button>
          ))}
        </div>

        {recent.length > 0 && (
          <div className="mt-7">
            <div className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-wide text-label3">Continue</div>
            <div className="overflow-hidden rounded-[18px] border border-black/7 bg-white/55 backdrop-blur-xl dark:border-white/10 dark:bg-white/6">
              {recent.map((r, i) => {
                const bot = bots.find((b) => b.id === r.botId);
                return (
                  <button
                    key={`${r.botId}-${i}`}
                    onClick={() => onOpenChat(r.botId)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-black/4 dark:hover:bg-white/8"
                    style={{ borderTop: i ? "1px solid rgba(120,120,128,.14)" : "none" }}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0a84ff]/12 text-[#0a84ff]">
                      <Sparkles size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{r.title}</span>
                      <span className="block truncate text-[11.5px] text-label3">{bot?.name || "Agent"}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-label3" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          onClick={() => onGo("settings")}
          className="mt-7 w-full rounded-[16px] border border-black/7 bg-white/40 px-4 py-3 text-[12.5px] text-label2 backdrop-blur-xl transition hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
        >
          Advanced settings live in Settings. Nothing technical shows here unless you open it.
        </button>
      </div>
    </div>
  );
}
