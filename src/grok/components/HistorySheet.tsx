// @ts-nocheck
import { useMemo, useState } from "react";
import { History, MessageSquarePlus, Search, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import BotAvatar from "./BotAvatar";
import { Sheet } from "./ui";

const EMPTY: any[] = [];

/** Per-agent chat history: past conversations plus today's thread, the way a native app shows it. */
export default function HistorySheet({ botId, open, onClose }: { botId: string; open: boolean; onClose: () => void }) {
  const bot = useStore((s) => s.bots.find((b) => b.id === botId));
  // Select the stable maps and fall back to a module constant: returning a fresh
  // [] from a selector re-renders forever and blanks the app after login.
  const historyMap = useStore((s) => s.history);
  const threadMap = useStore((s) => s.threads);
  const history = historyMap[botId] ?? EMPTY;
  const thread = threadMap[botId] ?? EMPTY;
  const newChat = useStore((s) => s.newChat);
  const openChat = useStore((s) => s.openChat);
  const deleteChat = useStore((s) => s.deleteChat);
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const list = history.filter((c) => !q.trim() || c.title.toLowerCase().includes(q.trim().toLowerCase()));
    const groups: { label: string; items: any[] }[] = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const buckets: Record<string, any[]> = { Today: [], Yesterday: [], Earlier: [] };
    for (const c of list) {
      const d = new Date(c.updatedAt);
      const key = d >= today ? "Today" : d.getTime() >= today.getTime() - 86400000 ? "Yesterday" : "Earlier";
      buckets[key].push(c);
    }
    for (const k of ["Today", "Yesterday", "Earlier"]) if (buckets[k].length) groups.push({ label: k, items: buckets[k] });
    return groups;
  }, [history, q]);

  if (!bot) return null;

  return (
    <Sheet open={open} onClose={onClose} title="History">
      <div className="px-4 pb-2">
        <div className="flex items-center gap-2 rounded-[14px] bg-fill px-3">
          <Search size={15} className="text-label2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="h-10 w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
        </div>
        <button
          onClick={() => { newChat(botId); onClose(); }}
          className="press mt-2.5 flex w-full items-center gap-2.5 rounded-[14px] bg-[#007aff] px-3 py-3 text-left text-white"
        >
          <MessageSquarePlus size={17} />
          <span className="text-[15px] font-semibold">New chat with {bot.name}</span>
        </button>
      </div>

      <div className="pb-4">
        {thread.length > 0 && (
          <div className="px-4">
            <div className="pb-1 pt-2 text-[12px] font-semibold uppercase tracking-wide text-label2">Current</div>
            <div className="flex items-center gap-3 rounded-[14px] bg-fill px-3 py-3">
              <BotAvatar shape={bot.shape} color={bot.color} status={bot.status} size={30} ring={false} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-medium">{(thread.find((m) => m.role === "user")?.content ?? "New chat").slice(0, 60)}</div>
                <div className="text-[11.5px] text-label2">{thread.length} messages · live</div>
              </div>
            </div>
          </div>
        )}

        {rows.length === 0 && thread.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-label2">
            <History size={26} />
            <div className="text-[13px]">No past chats with {bot.name} yet.</div>
          </div>
        )}

        {rows.map((g) => (
          <div key={g.label} className="px-4">
            <div className="pb-1 pt-3 text-[12px] font-semibold uppercase tracking-wide text-label2">{g.label}</div>
            {g.items.map((c) => (
              <div key={c.id} className="flex items-center gap-2 shadow-[inset_0_-0.5px_0_var(--sep)]">
                <button onClick={() => { openChat(botId, c.id); onClose(); }} className="press min-w-0 flex-1 py-3 text-left">
                  <div className="truncate text-[14.5px] font-medium">{c.title}</div>
                  <div className="text-[11.5px] text-label2">{c.messages.length} messages · {new Date(c.updatedAt).toLocaleDateString()}</div>
                </button>
                <button onClick={() => deleteChat(botId, c.id)} title="Delete" className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label3 hover:bg-fill"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
