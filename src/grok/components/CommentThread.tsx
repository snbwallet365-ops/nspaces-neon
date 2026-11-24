// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { addComment, watchComments, type Comment } from "../lib/reports";

/**
 * Comment thread on a case or a ticket. Live via Supabase realtime when the
 * tables exist; otherwise the local list still works and nothing is lost.
 */
export default function CommentThread({ target, title = "Comments" }: { target: string; title?: string }) {
  const [rows, setRows] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => watchComments(target, setRows), [target]);

  const send = async () => {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setBody("");
    await addComment(target, text);
    setRows((r) => r);
    setBusy(false);
    window.setTimeout(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, 60);
  };

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
        <MessageSquare size={14} className="text-[#34c759]" /> {title}
        {rows.length > 0 && <span className="text-[11px] font-normal text-label3">{rows.length}</span>}
      </div>

      <div ref={listRef} className="max-h-[190px] space-y-1.5 overflow-y-auto">
        {rows.length === 0 && <p className="text-[11.5px] text-label3">No comments yet.</p>}
        {[...rows].reverse().map((c) => (
          <div key={c.id} className="rounded-[10px] bg-grouped px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11.5px] font-semibold">{c.author}</span>
              <span className="text-[10px] text-label3">{new Date(c.createdAt).toLocaleString()}</span>
            </div>
            <p className="mt-0.5 text-[12.5px] leading-snug break-words">{c.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void send(); }}
          placeholder="Write a comment"
          className="input h-9 min-w-0 flex-1 text-[12.5px]"
        />
        <button
          onClick={send}
          disabled={!body.trim() || busy}
          aria-label="Send comment"
          className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-label text-[var(--surface)] disabled:opacity-35"
        >
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}
