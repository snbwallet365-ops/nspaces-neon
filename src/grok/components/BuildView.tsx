// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Loader2, Rocket, Sparkles, Wand2, GitCommitHorizontal, RefreshCw } from "lucide-react";
import { LargeTitle, Group } from "./ui";

/** Build: one prompt in, a working app out, committed to GitHub in real time. */
const call = async (body: any) => {
  const r = await fetch("/api/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
};
const gh = async (body: any) => {
  const r = await fetch("/api/github", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
};

const IDEAS = [
  "A visa application tracker with stages, documents checklist and progress",
  "A recruitment CRM with candidates, jobs and pipeline columns",
  "A pricing page for a consultancy with three plans and a contact form",
];

export default function BuildView() {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [html, setHtml] = useState("");
  const [pushed, setPushed] = useState<any>(null);
  const [commitUrl, setCommitUrl] = useState("");
  const [step, setStep] = useState("");

  const [repos, setRepos] = useState<any[]>([]);
  const [repoKey, setRepoKey] = useState("");
  const [file, setFile] = useState("index.html");
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    void (async () => {
      const d = await gh({ action: "repos", account: "nasim" });
      if (d.ok) {
        setRepos(d.repos || []);
        const first = (d.repos || [])[0];
        if (first) setRepoKey(`${first.owner}/${first.name}|${first.branch}`);
      }
    })();
  }, []);

  const selected = useMemo(() => {
    const [full, branch] = (repoKey || "|").split("|");
    const [owner, name] = full.split("/");
    return { owner, name, branch: branch || "main" };
  }, [repoKey]);

  const build = async (previewOnly: boolean) => {
    if (prompt.trim().length < 8) { setErr("Describe the app in a few more words"); return; }
    setBusy(true); setErr(null); setHtml(""); setPushed(null); setCommitUrl("");
    setStep("Thinking about your app…");
    try {
      const body: any = { prompt, file, previewOnly };
      if (!previewOnly) Object.assign(body, { owner: selected.owner, repo: selected.name, branch: selected.branch });
      const d = await call(body);
      if (!d.ok) throw new Error(d.error || "Build failed");
      setHtml(d.html || "");
      setStep(previewOnly ? "Preview ready" : d.pushed ? "Built and committed" : "Built — pick a repo to push");
      if (d.pushed) {
        setPushed(d);
        setCommitUrl(d.url || "");
      }
    } catch (e) { setErr((e as Error).message); setStep(""); }
    finally { setBusy(false); }
  };

  const pushNow = async () => {
    if (!html) return;
    setBusy(true); setErr(null); setStep("Committing to GitHub…");
    try {
      const d = await gh({ action: "commit", account: "nasim", owner: selected.owner, repo: selected.name, path: file, content: html, message: `feat: ${file} built by Nspaces`, branch: selected.branch });
      if (!d.ok) throw new Error(d.error || "Commit failed");
      setCommitUrl(d.url || ""); setPushed({ owner: selected.owner, repo: selected.name, branch: selected.branch, commit: d.commit });
      setStep("Committed — GitHub is in sync");
    } catch (e) { setErr((e as Error).message); setStep(""); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-24">
      <LargeTitle title="Build" sub="Describe an app in one prompt. It builds, previews and commits to your repo." />
      <div className="px-4 md:px-7">
        <Group header="What should it build?">
          <div className="p-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="e.g. A visa case tracker with stages, document checklist and a progress bar"
              className="w-full resize-none bg-transparent text-[17px] leading-relaxed outline-none placeholder:text-label3"
            />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {IDEAS.map((i) => (
                <button key={i} onClick={() => setPrompt(i)} className="press rounded-full bg-fill px-2.5 py-1 text-[13px] text-label2">{i.split(" ").slice(0, 4).join(" ")}…</button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button onClick={() => build(true)} disabled={busy} className="press flex items-center gap-1.5 rounded-full bg-fill px-3.5 py-2 text-[15px] font-semibold text-[#007aff] disabled:opacity-40"><Wand2 size={15} /> Preview</button>
              <div className="flex-1" />
              <button onClick={() => build(false)} disabled={busy} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-[15px] font-semibold text-white disabled:opacity-40">
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Build & push
              </button>
            </div>
          </div>
        </Group>

        <Group header="Push to" footer="The app is committed straight to the repo branch, so GitHub stays in sync.">
          <div className="flex items-center gap-2 p-3">
            <select value={repoKey} onChange={(e) => setRepoKey(e.target.value)} className="h-10 min-w-0 flex-1 rounded-full bg-fill px-3 text-[15px] font-medium text-label outline-none">
              {repos.map((r) => <option key={r.full} value={`${r.owner}/${r.name}|${r.branch}`}>{r.name}</option>)}
              {!repos.length && <option value="|">Loading repositories…</option>}
            </select>
            <input value={file} onChange={(e) => setFile(e.target.value)} placeholder="index.html" className="h-10 w-32 rounded-full bg-fill px-3 font-mono text-[13px] outline-none" />
          </div>
        </Group>

        {step && <div className="mb-2 flex items-center gap-2 text-[13px] text-label2">{busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} className="text-[#34c759]" />} {step}</div>}
        {err && <div className="mb-3 rounded-[12px] bg-[#ff3b30]/10 p-3 text-[13px] text-[#ff3b30]">{err}</div>}

        {html && (
          <div className="mb-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-[13px] font-semibold uppercase text-label2">Live preview</span>
              <div className="flex-1" />
              <button onClick={() => frame.current?.contentWindow?.location.reload()} className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2"><RefreshCw size={14} /></button>
              <button onClick={() => { const w = window.open("", "_blank"); if (w) w.document.write(html); }} className="press flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2"><ExternalLink size={14} /></button>
            </div>
            <div className="overflow-hidden rounded-[18px] border border-sep bg-white">
              <iframe ref={frame} srcDoc={html} title="Built app preview" className="h-[52vh] w-full bg-white" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button onClick={pushNow} disabled={busy} className="press flex flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#007aff] py-3 text-[15px] font-semibold text-white disabled:opacity-40">
                <GitCommitHorizontal size={15} /> Commit to {selected.name || "repo"}
              </button>
              {commitUrl && <a href={commitUrl} target="_blank" rel="noreferrer" className="press flex items-center gap-1.5 rounded-[14px] bg-fill px-3.5 py-3 text-[15px] font-semibold text-[#007aff]"><Rocket size={15} /> Commit</a>}
            </div>
            {pushed && <div className="mt-2 text-[13px] text-label2">Synced to {pushed.owner}/{pushed.repo} · {pushed.branch}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
