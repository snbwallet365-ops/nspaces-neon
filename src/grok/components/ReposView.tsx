// @ts-nocheck
import { useEffect, useMemo, useState } from "react";
import { LargeTitle } from "./ui";
import { ArrowLeft, Check, ChevronRight, ExternalLink, FileCode2, FilePlus2, FolderGit2, GitCommitHorizontal, Loader2, MonitorPlay, RefreshCw, Rocket, Search, Trash2, TriangleAlert } from "lucide-react";

/** GitHub from inside the app: pick any repo, watch it live, then add, edit or remove files. */
type Repo = { full: string; name: string; owner: string; private: boolean; branch: string; updated: string; url: string; homepage?: string; live?: string };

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
  const [tab, setTab] = useState<"live" | "files">("live");
  const [files, setFiles] = useState<{ path: string; size: number }[]>([]);
  const [fileQ, setFileQ] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");
  const [sha, setSha] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const [liveUrl, setLiveUrl] = useState("");
  const [liveStatus, setLiveStatus] = useState<{ status: number; title: string; embeddable: boolean } | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [probing, setProbing] = useState(false);
  const [liveMap, setLiveMap] = useState<Record<string, { status: number; title: string }>>({});
  const [liveOnly, setLiveOnly] = useState(true);
  const [checkingLive, setCheckingLive] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [fullApp, setFullApp] = useState(false);
  const [useProxy, setUseProxy] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const checkLive = async (list: Repo[]) => {
    setCheckingLive(true);
    try {
      const urls = list.map((r) => r.live || `https://${r.name}.vercel.app`);
      for (let i = 0; i < urls.length; i += 20) {
        const d = await call({ action: "live", account, urls: urls.slice(i, i + 20) });
        if (d.ok) setLiveMap((m) => ({ ...m, ...d.live }));
      }
    } catch { /* ignore */ } finally { setCheckingLive(false); }
  };

  const loadRepos = async (acct = account) => {
    setBusy(true); setErr(null);
    try {
      const d = await call({ action: "repos", account: acct });
      if (!d.ok) throw new Error(d.error || "Could not load repositories");
      const list: Repo[] = d.repos || [];
      setRepos(list);
      void checkLive(list);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => {
    loadRepos();
    const m = location.hash.match(/#repo\/([^/]+)\/([^/]+)/);
    if (m) {
      const [, owner, name] = m;
      void (async () => {
        const d = await call({ action: "tree", account: "nasim", owner, repo: name });
        const r: Repo = { full: `${owner}/${name}`, name, owner, private: false, branch: d.branch || "main", updated: new Date().toISOString(), url: `https://github.com/${owner}/${name}`, live: `https://${name}.vercel.app` };
        void openRepo(r, true);
      })();
    }
    /* eslint-disable-next-line */
  }, []);

  const previewSrc = useProxy ? `/api/preview?url=${encodeURIComponent(liveUrl)}` : liveUrl;

  const probe = async (url: string) => {
    setProbing(true);
    try {
      const d = await call({ action: "probe", account, url });
      setLiveStatus({ status: d.status || 0, title: d.title || "", embeddable: d.embeddable !== false });
      if (d.embeddable === false) setUseProxy(true);
    } catch { setLiveStatus(null); } finally { setProbing(false); }
  };

  const loadTree = async (r: Repo) => {
    const d = await call({ action: "tree", account, owner: r.owner, repo: r.name });
    if (!d.ok) throw new Error(d.error || "Could not read the repository");
    setFiles(d.files || []);
  };

  const pushRepoPage = (r: Repo) => {
    try { window.history.pushState({ repoPage: r.full }, "", `#repo/${r.owner}/${r.name}`); } catch { /* ignore */ }
  };

  const openRepo = async (r: Repo, fromUrl = false) => {
    if (!fromUrl) pushRepoPage(r);
    setBusy(true); setErr(null); setRepo(r); setFiles([]); setPath(null); setDone(null); setTab("live"); setLiveStatus(null);
    const url = r.live || r.homepage || `https://${r.name}.vercel.app`;
    setLiveUrl(url);
    try { await loadTree(r); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
    void probe(url);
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

  const newFile = () => {
    setPath(""); setContent(""); setSha(null); setDone(null);
    setMessage("feat: add new file");
  };

  const commit = async () => {
    if (!path.trim()) { setErr("Give the file a path first"); return; }
    setBusy(true); setErr(null); setDone(null);
    try {
      const d = await call({ action: "commit", account, owner: repo!.owner, repo: repo!.name, path, content, message, branch: repo!.branch });
      if (!d.ok) throw new Error(d.error || "Commit failed");
      setDone(d.url || d.commit);
      setSha(null);
      await loadTree(repo!);
      setFrameKey((k) => k + 1);
      void probe(liveUrl);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const publish = async () => {
    setPublishing(true); setPublishNote("Committing…");
    try {
      if (path !== null && path.trim()) {
        const c = await call({ action: "commit", account, owner: repo!.owner, repo: repo!.name, path, content, message: message || `chore: update ${path}`, branch: repo!.branch });
        if (!c.ok) throw new Error(c.error || "Commit failed");
        setDone(c.url || c.commit); setSha(null);
      }
      await loadTree(repo!);
      setPublishNote("Waiting for the live site…");
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const d = await call({ action: "probe", account, url: liveUrl });
        if (d.ok && d.status >= 200 && d.status < 400) {
          setLiveStatus({ status: d.status, title: d.title || "", embeddable: d.embeddable !== false });
          setFrameKey((k) => k + 1);
          setPublishNote(`Published · live now (${d.status})`);
          break;
        }
        setPublishNote(`Waiting for the live site… ${(i + 1) * 4}s`);
      }
    } catch (e) { setErr((e as Error).message); setPublishNote(""); }
    finally { setPublishing(false); }
  };

  const removeFile = async (p: string) => {
    if (!confirm(`Delete ${p} from ${repo!.full}?`)) return;
    setBusy(true); setErr(null); setDone(null);
    try {
      const d = await call({ action: "delete", account, owner: repo!.owner, repo: repo!.name, path: p, branch: repo!.branch, message: `chore: delete ${p}` });
      if (!d.ok) throw new Error(d.error || "Delete failed");
      setDone(d.url || d.commit);
      if (path === p) { setPath(null); setContent(""); }
      await loadTree(repo!);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const isLive = (r: Repo) => {
    const st = liveMap[r.live || `https://${r.name}.vercel.app`];
    return !!st && st.status >= 200 && st.status < 400;
  };
  const isDead = (r: Repo) => {
    const st = liveMap[r.live || `https://${r.name}.vercel.app`];
    return !!st && !(st.status >= 200 && st.status < 400);
  };
  // Unknown status counts as live: the list appears at once instead of waiting
  // for every probe to come back and showing an empty screen.
  const shown = useMemo(() => repos
    .filter((r) => !q.trim() || r.full.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((r) => !liveOnly || !isDead(r)), [repos, q, liveOnly, liveMap]);
  const shownFiles = useMemo(() => files.filter((f) => !fileQ.trim() || f.path.toLowerCase().includes(fileQ.trim().toLowerCase())).slice(0, 300), [files, fileQ]);
  const liveOn = !!liveStatus && liveStatus.status >= 200 && liveStatus.status < 400;

  // Keep the app itself live: quietly reload the preview so edits and deploys show up.
  useEffect(() => {
    if (tab !== "live" || path !== null || !repo || !liveOn || !autoRefresh) return;
    const id = setInterval(() => setFrameKey((k) => k + 1), 25000);
    return () => clearInterval(id);
    /* eslint-disable-next-line */
  }, [tab, path, repo, liveOn, autoRefresh, liveUrl]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!repo && (
        <LargeTitle
          title="Repositories"
          sub="Open any repo live, then edit, add or remove files."
          right={
            <div className="flex items-center gap-2 pb-1.5">
              <select value={account} onChange={(e) => { setAccount(e.target.value); loadRepos(e.target.value); }} className="h-9 rounded-full bg-fill px-2.5 text-[12.5px] font-medium text-label outline-none">
                <option value="nasim">Nasim8499</option>
                <option value="ops">snbwallet365-ops</option>
              </select>
              <button onClick={() => loadRepos()} className="press flex h-9 w-9 items-center justify-center rounded-full bg-fill text-label2"><RefreshCw size={15} className={busy ? "animate-spin" : ""} /></button>
            </div>
          }
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        {err && <div className="mt-3 rounded-[12px] bg-[#ff3b30]/10 p-3 text-[12.5px] text-[#ff3b30]">{err}</div>}
        {done && <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[#34c759]/12 p-3 text-[12.5px] text-[#248a3d]"><Check size={14} /> Committed — live site refreshing</div>}

        {!repo && (
          <>
            <div className="sticky top-0 z-10 bg-surface pb-2 pt-3">
              <div className="flex items-center gap-2 rounded-[14px] bg-fill px-3">
                <Search size={15} className="text-label2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search repositories" className="h-10 w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button onClick={() => setLiveOnly((v) => !v)} className={`press rounded-full px-3 py-1 text-[13px] font-semibold ${liveOnly ? "bg-[#34c759]/15 text-[#248a3d]" : "bg-fill text-label2"}`}>
                  Live only {liveOnly ? "on" : "off"}
                </button>
                <span className="text-[13px] text-label2">{checkingLive ? "checking live…" : `${shown.length} live of ${repos.length}`}</span>
              </div>
            </div>
            {!shown.length && (
              <div className="mt-2">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-3 py-3.5 shadow-[inset_0_-0.5px_0_var(--sep)]">
                    <span className="h-11 w-11 shrink-0 animate-pulse rounded-[13px] bg-fill" />
                    <span className="min-w-0 flex-1">
                      <span className="block h-3.5 w-2/5 animate-pulse rounded-full bg-fill" />
                      <span className="mt-2 block h-2.5 w-3/5 animate-pulse rounded-full bg-fill" />
                    </span>
                  </div>
                ))}
                <div className="pt-3 text-center text-[13px] text-label2">{busy ? "Loading repositories…" : "No repositories match this filter"}</div>
              </div>
            )}
            {shown.map((r) => (
              <button key={r.full} onClick={() => openRepo(r)} className="press bubble-in flex w-full items-center gap-3 py-3.5 text-left shadow-[inset_0_-0.5px_0_var(--sep)]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-[#007aff]/10 text-[#007aff]"><FolderGit2 size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold tracking-[-0.01em]">{r.name}</span>
                  <span className="block truncate text-[12.5px] text-label2">{r.owner} · {r.branch} · {new Date(r.updated).toLocaleDateString()}</span>
                </span>
                {isLive(r) ? <span className="shrink-0 rounded-full bg-[#34c759]/15 px-2.5 py-1 text-[12.5px] font-semibold text-[#248a3d]">Live</span>
                  : r.private ? <span className="shrink-0 rounded-full bg-fill px-2 py-0.5 text-[13px] font-semibold text-label2">Private</span> : null}
              </button>
            ))}
          </>
        )}

        {repo && null}
      </div>

      {repo && (
        <div className="repo-page fixed inset-0 z-40 flex flex-col bg-surface">
          {!fullApp && (
          <div className="lg-bar flex h-[52px] shrink-0 items-center gap-2 px-4">
            <button onClick={() => { setRepo(null); setPath(null); setLiveStatus(null); try { if (location.hash.startsWith("#repo/")) window.history.back(); } catch { /* ignore */ } }} className="press flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-fill"><ArrowLeft size={17} /></button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-semibold">{repo.full}</div>
              <div className="truncate text-[11.5px] text-label2">{repo.branch} · {files.length} files{liveOn ? " · live" : ""}</div>
            </div>
            <button onClick={publish} disabled={publishing} className="press flex items-center gap-1.5 rounded-full bg-[#007aff] px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-50">
              {publishing ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={13} />} Publish
            </button>
          </div>
          )}
          <div className={tab === "live" && path === null ? "min-h-0 flex-1 overflow-hidden" : "min-h-0 flex-1 overflow-y-auto px-4 pb-8"}>
            {err && <div className="mt-3 rounded-[12px] bg-[#ff3b30]/10 p-3 text-[12.5px] text-[#ff3b30]">{err}</div>}
            {done && <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[#34c759]/12 p-3 text-[12.5px] text-[#248a3d]"><Check size={14} /> Committed to {repo.branch}</div>}
            {publishNote && <div className="mt-2 text-[11.5px] text-label2">{publishNote}</div>}
          <>
            <div className="flex items-center gap-1.5 pt-3">
              <button onClick={() => { setTab("live"); setPath(null); }} className={`press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${tab === "live" ? "bg-[#007aff] text-white" : "bg-fill text-label2"}`}><MonitorPlay size={14} /> Live</button>
              <button onClick={() => setTab("files")} className={`press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${tab === "files" ? "bg-[#007aff] text-white" : "bg-fill text-label2"}`}><FileCode2 size={14} /> Files · {files.length}</button>
              <div className="flex-1" />
              <button onClick={newFile} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]"><FilePlus2 size={14} /> New</button>
            </div>

            {tab === "live" && !path && (
              <div className="flex h-full min-h-0 flex-col">
                <div className="relative min-h-0 flex-1 bg-white dark:bg-black">
                  <iframe
                    key={`${frameKey}-${useProxy ? "p" : "d"}-${previewSrc}`}
                    src={previewSrc}
                    title={`${repo.name} live`}
                    className="h-full w-full border-0 bg-white"
                    loading="eager"
                    referrerPolicy="no-referrer"
                    allow="clipboard-read; clipboard-write; fullscreen"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 p-2">
                    <div className="pointer-events-auto lg-pill flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${liveOn ? "bg-[#34c759]" : "bg-[#ff9500]"}`} />
                      <span className="truncate text-[11.5px] font-semibold">{probing ? "checking" : liveOn ? "live" : "offline"}</span>
                      <span className="hidden max-w-[180px] truncate text-[11px] text-label3 sm:block">{liveUrl.replace(/^https?:\/\//, "")}</span>
                      <button onClick={() => { setFrameKey((k) => k + 1); void probe(liveUrl); }} className="press flex h-6 w-6 items-center justify-center rounded-full hover:bg-fill"><RefreshCw size={13} /></button>
                      <button onClick={() => setUseProxy((v) => !v)} title="Full display mode" className={`press flex h-6 items-center rounded-full px-2 text-[10.5px] font-semibold ${useProxy ? "bg-[#007aff] text-white" : "bg-fill text-label2"}`}>full</button>
                      <button onClick={() => setAutoRefresh((v) => !v)} className={`press flex h-6 items-center rounded-full px-2 text-[10.5px] font-semibold ${autoRefresh ? "bg-[#34c759]/20 text-[#248a3d]" : "bg-fill text-label2"}`}>{autoRefresh ? "auto" : "paused"}</button>
                      <button onClick={() => window.open(liveUrl, "_blank")} className="press flex h-6 w-6 items-center justify-center rounded-full hover:bg-fill"><ExternalLink size={13} /></button>
                      <button onClick={() => setFullApp(true)} className="press flex h-6 w-6 items-center justify-center rounded-full hover:bg-fill"><MonitorPlay size={13} /></button>
                    </div>
                  </div>
                  {fullApp && (
                    <button onClick={() => setFullApp(false)} className="press lg-pill absolute bottom-4 right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full"><ArrowLeft size={17} /></button>
                  )}
                </div>
                {!fullApp && (
                  <div className="shrink-0 px-4 pb-4 pt-2">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setTab("files")} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]"><FileCode2 size={14} /> Files · {files.length}</button>
                      <button onClick={newFile} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]"><FilePlus2 size={14} /> New file</button>
                      <div className="flex-1" />
                      <button onClick={() => setFullApp(true)} className="press rounded-full bg-[#007aff] px-3 py-1.5 text-[12.5px] font-semibold text-white">Open full app</button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} placeholder="https://your-deploy.vercel.app" className="h-9 min-w-0 flex-1 rounded-[12px] bg-fill px-3 text-[12.5px] outline-none" />
                      <button onClick={() => { setFrameKey((k) => k + 1); void probe(liveUrl); }} className="press rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]">Load</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "files" && !path && (
              <>
                <div className="flex items-center gap-1.5 pt-3">
                  <button onClick={() => setTab("live")} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]"><MonitorPlay size={14} /> Live app</button>
                  <span className="flex items-center gap-1.5 rounded-full bg-[#007aff] px-3 py-1.5 text-[12.5px] font-semibold text-white"><FileCode2 size={14} /> Files · {files.length}</span>
                  <div className="flex-1" />
                  <button onClick={newFile} className="press flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[12.5px] font-semibold text-[#007aff]"><FilePlus2 size={14} /> New</button>
                </div>
                <div className="sticky top-0 z-10 bg-surface pb-2 pt-3">
                  <div className="flex items-center gap-2 rounded-[14px] bg-fill px-3">
                    <Search size={15} className="text-label2" />
                    <input value={fileQ} onChange={(e) => setFileQ(e.target.value)} placeholder="Search files" className="h-10 w-full bg-transparent text-[15px] outline-none placeholder:text-label3" />
                  </div>
                </div>
                {shownFiles.map((f) => (
                  <div key={f.path} className="flex items-center gap-2 py-2 shadow-[inset_0_-0.5px_0_var(--sep)]">
                    <button onClick={() => openFile(f.path)} className="press flex min-w-0 flex-1 items-center gap-2.5 text-left">
                      <FileCode2 size={15} className="shrink-0 text-label2" />
                      <span className="min-w-0 flex-1 truncate text-[13.5px]">{f.path}</span>
                      <span className="shrink-0 text-[11px] text-label3">{Math.max(1, Math.round(f.size / 1024))}kb</span>
                    </button>
                    <button onClick={() => removeFile(f.path)} className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#ff3b30] hover:bg-[#ff3b30]/10"><Trash2 size={14} /></button>
                  </div>
                ))}
              </>
            )}

            {path !== null && (
              <div className="pt-3">
                <div className="flex items-center gap-2 pb-2">
                  {sha ? (
                    <div className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-label2">{path}</div>
                  ) : (
                    <input value={path} onChange={(e) => setPath(e.target.value)} placeholder="path/to/new-file.ts" className="h-8 min-w-0 flex-1 rounded-[10px] bg-fill px-2.5 font-mono text-[12px] outline-none" />
                  )}
                  <button onClick={() => { setPath(null); setDone(null); }} className="press shrink-0 text-[12.5px] font-semibold text-[#007aff]">Files</button>
                  <button onClick={() => { setPath(null); setTab("live"); setFrameKey((k) => k + 1); }} className="press shrink-0 text-[12.5px] font-semibold text-[#007aff]">Live</button>
                  {sha && <button onClick={() => removeFile(path)} className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#ff3b30] hover:bg-[#ff3b30]/10"><Trash2 size={14} /></button>}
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
                <button onClick={commit} disabled={busy} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[#007aff] py-3 text-[14px] font-semibold text-white disabled:opacity-50">
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <GitCommitHorizontal size={16} />} {sha ? "Commit changes" : "Create file"}
                </button>
              </div>
            )}
          </>
          </div>
        </div>
      )}
    </div>
  );
}
