// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, FileCode2, FolderGit2, GitCommitHorizontal, Loader2, RefreshCw, Search } from "lucide-react";

/** GitHub from inside the app: pick any repo, open a file, edit and commit it. */
type Repo = { full: string; name: string; owner: string; private: boolean; branch: string; updated: string; url: string };

const call = async (body: any) => {
  const r = await fetch("/api/github", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
};

export default function ReposView() {
  const [account, setAccount] = useState("nasim");
  const [repos, setRepos] = useState<Repo[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [repo, setRepo] = useState<Repo | null>(null);
  const [files, setFiles] = useState<{ path: string; size: number }[]>([]);
  const [fileQ, setFileQ] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");
  const [sha, setSha] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const loadRepos = async (acct = account) => {
    setBusy(true); setErr(null);
    try {
      const d = await call({ action: "repos", account: acct });
      if (!d.ok) throw new Error(d.error || "Could not load repositories");
      setRepos(d.repos || []);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { loadRepos(); /* eslint-disable-next-line */ }, []);

  const openRepo = async (r: Repo) => {
    setBusy(true); setErr(null); setRepo(r); setFiles([]); setPath(null); setDone(null);
    try {
      const d = await call({ action: "tree", account, owner: r.owner, repo: r.name });
      if (!d.ok) throw new Error(d.error || "Could not read the repository");
      setFiles(d.files || []);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const openFile = async (p: string) => {
    setBusy(true); setErr(null); setDone(null);
    try {
      const d = await call({ action: "file", account, owner: repo!.owner, repo: repo!.name, path: p, branch: repo!.branch });
      if (!d.ok) throw new Error(d.error || "Could not read the file");
      setPath(p); setContent(d.content || ""); setSha(d.sha);
      setMessage(`chore: update ${p.split("/").pop()}`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const commit = async () => {
    setBusy(true); setErr(null); setDone(null);
    try {
      const d = await call({ action: "commit", account, owner: repo!.owner, repo: repo!.name, path, content, message, branch: repo!.branch });
      if (!d.ok) throw new Error(d.error || "Commit failed");
      setDone(d.url || d.commit);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const shown = useMemo(() => repos.filter((r) => !q.trim() || r.full.toLowerCase().includes(q.trim().toLowerCase())), [repos, q]);
  const shownFiles = useMemo(() => files.filter((f) => !fileQ.trim() || f.path.toLowerCase().includes(fileQ.trim().toLowerCase())).slice(0, 300), [files, fileQ]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-[52px] shrink-0 items-center gap-2 px-4 shadow-[inset_0_-0.5px_0_var(--sep)]">
        {repo ? (
          <button onClick={() => { setRepo(null); setPath(null); }} className="press flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-fill"><ArrowLeft size={17} /></button>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-semibold">{repo ? repo.full : "Repositories"}</div>
          <div className="truncate text-[11.5px] text-label2">{repo ? `${repo.branch} · ${files.length} files` : "Read and commit to any repo from here"}</div>
        </div>
        <select value={account} onChange={(e) => { setAccount(e.target.value); loadRepos(e.target.value); }} className="h-8 rounded-full bg-fill px-2 text-[12px] font-medium text-label outline-none">
          <option value="nasim">Nasim8499</option>
          <option value="ops">snbwallet365-ops</option>
        </select>
        <button onClick={() => (repo ? openRepo(repo) : loadRepos())} className="press flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-fill"><RefreshCw size={15} className={busy ? "animate-spin" : ""} /></button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        {err && <div className="mt-3 rounded-[12px] bg-[#ff3b30]/10 p-3 text-[12.5px] text-[#ff3b30]">{err}</div>}

        {!repo && (
          <>
            <div className="sticky top-0 z-10 bg-surface pb-2 pt-3">
              <div className="flex items-center gap-2 rounded-[14px] bg-fill px-3">
                <Search size={15} className="text-label2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search repositories" className="h-10 w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
              </div>
            </div>
            {busy && !shown.length && <div className="flex justify-center py-10"><Loader2 className="animate-spin text-label2" /></div>}
            {shown.map((r) => (
              <button key={r.full} onClick={() => openRepo(r)} className="press flex w-full items-center gap-3 py-3 text-left shadow-[inset_0_-0.5px_0_var(--sep)]">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-fill text-label2"><FolderGit2 size={17} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-medium">{r.name}</span>
                  <span className="block truncate text-[11.5px] text-label2">{r.owner} · {r.branch} · {new Date(r.updated).toLocaleDateString()}</span>
                </span>
                {r.private && <span className="shrink-0 rounded-full bg-fill px-2 py-0.5 text-[10.5px] font-semibold text-label2">Private</span>}
              </button>
            ))}
          </>
        )}

        {repo && !path && (
          <>
            <div className="sticky top-0 z-10 bg-surface pb-2 pt-3">
              <div className="flex items-center gap-2 rounded-[14px] bg-fill px-3">
                <Search size={15} className="text-label2" />
                <input value={fileQ} onChange={(e) => setFileQ(e.target.value)} placeholder="Search files" className="h-10 w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
              </div>
            </div>
            {shownFiles.map((f) => (
              <button key={f.path} onClick={() => openFile(f.path)} className="press flex w-full items-center gap-2.5 py-2.5 text-left shadow-[inset_0_-0.5px_0_var(--sep)]">
                <FileCode2 size={15} className="shrink-0 text-label2" />
                <span className="min-w-0 flex-1 truncate text-[13.5px]">{f.path}</span>
                <span className="shrink-0 text-[11px] text-label3">{Math.max(1, Math.round(f.size / 1024))}kb</span>
              </button>
            ))}
          </>
        )}

        {repo && path && (
          <div className="pt-3">
            <div className="flex items-center justify-between gap-2 pb-2">
              <div className="min-w-0 truncate text-[12.5px] font-medium text-label2">{path}</div>
              <button onClick={() => { setPath(null); setDone(null); }} className="press shrink-0 text-[12.5px] font-semibold text-[#007aff]">Files</button>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              spellCheck={false}
              className="h-[46vh] w-full resize-none rounded-[14px] border border-sep bg-surface p-3 font-mono text-[12.5px] leading-relaxed outline-none"
            />
            <div className="mt-2 flex items-center gap-2 rounded-[14px] bg-fill px-3">
              <GitCommitHorizontal size={15} className="text-label2" />
              <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Commit message" className="h-10 w-full bg-transparent text-[14px] outline-none placeholder:text-label3" />
            </div>
            <button onClick={commit} disabled={busy} className="press mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-[#007aff] text-[15px] font-semibold text-white disabled:opacity-40">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <GitCommitHorizontal size={16} />} Commit to {repo.branch}
            </button>
            {done && (
              <div className="mt-2 flex items-center gap-2 rounded-[12px] bg-[#34c759]/12 p-3 text-[12.5px] text-[#1c8a3c]">
                <Check size={15} /> Committed. {String(done).startsWith("http") ? <a href={done} target="_blank" rel="noreferrer" className="font-semibold underline">Open on GitHub</a> : done}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
