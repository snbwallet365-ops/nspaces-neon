// @ts-nocheck
import { useState } from "react";
import { ExternalLink, Copy, Check, Terminal, Boxes } from "lucide-react";
import { CATEGORY_LABEL, MCP_STARTERS, SKILLS } from "../lib/skills";
import { useRuntime } from "../lib/store";
import { cn } from "../utils/cn";
import { LargeTitle } from "./ui";
import VisaTools from "./VisaTools";

const ORDER: Skill["category"][] = ["framework", "mcp", "skills", "examples", "production"];

export default function SkillsView() {
  const toast = useRuntime((s) => s.showToast);
  const [copied, setCopied] = useState("");

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      toast("Command copied");
      setTimeout(() => setCopied(""), 1600);
    } catch {
      toast("Could not copy — select the text manually");
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-24">
      <LargeTitle title="Skills" sub="Starter projects and MCP servers." />
      <div className="mx-auto w-full max-w-[900px] px-4">
      <div className="mt-2"><VisaTools /></div>

      {ORDER.map((cat) => {
        const items = SKILLS.filter((s) => s.category === cat);
        if (!items.length) return null;
        return (
          <div key={cat} className="mt-5">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
              <Boxes size={14} className="text-[#0a84ff]" /> {CATEGORY_LABEL[cat]}
            </div>
            <div className="space-y-2">
              {items.map((s) => (
                <div key={s.id} className="rounded-[16px] border border-sep bg-surface p-3.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-semibold">{s.name}</div>
                      <div className="mt-0.5 text-[12.5px] leading-snug text-label2">{s.what}</div>
                    </div>
                    <a href={s.repo} target="_blank" rel="noreferrer" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-fill text-label2">
                      <ExternalLink size={14} />
                    </a>
                  </div>
                  {s.run && (
                    <button onClick={() => copy(s.run!, s.id)} className="press mt-2.5 flex w-full items-center gap-2 rounded-[10px] bg-grouped px-2.5 py-2 text-left font-mono text-[11.5px] text-label2">
                      <Terminal size={12} className="shrink-0 text-[#0a84ff]" />
                      <span className="min-w-0 flex-1 truncate">{s.run}</span>
                      {copied === s.id ? <Check size={12} className="text-[#34c759]" /> : <Copy size={12} />}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="mt-6 rounded-[16px] border border-sep bg-surface p-3.5">
        <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
          <Terminal size={14} className="text-[#af52de]" /> MCP starters
        </div>
        <p className="mb-2 text-[12px] text-label2">Paste a command into Connections → MCP to give the agents that capability.</p>
        <div className="space-y-1.5">
          {MCP_STARTERS.map((m) => (
            <button key={m.name} onClick={() => copy(m.command, m.name)} className="press flex w-full items-center gap-2 rounded-[10px] bg-grouped px-2.5 py-2 text-left">
              <span className="w-[86px] shrink-0 text-[12px] font-semibold">{m.name}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-label2">{m.command}</span>
              {copied === m.name ? <Check size={12} className="text-[#34c759]" /> : <Copy size={12} className="text-label3" />}
            </button>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}
