// @ts-nocheck
import { useEffect, useState } from "react";
import { HardDrive, Upload, Download, RefreshCw, Loader2, Link2, ShieldCheck, X } from "lucide-react";
import { connectDrive, downloadFromDrive, driveConnected, getDriveToken, listDriveFiles, setDriveToken, uploadToDrive, GOOGLE_CLIENT_ID, type DriveFile } from "../lib/drive";
import { useRuntime } from "../lib/store";

export default function DriveView() {
  const toast = useRuntime((s) => s.showToast);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [mode, setMode] = useState<"oauth" | "api-key" | "none">("none");
  const [busy, setBusy] = useState("");
  const [connected, setConnected] = useState(false);
  const [tokenInput, setTokenInput] = useState("");

  useEffect(() => {
    setConnected(driveConnected());
    void load();
  }, []);

  async function load() {
    setBusy("load");
    try {
      const res = await listDriveFiles();
      setFiles(res.files);
      setMode(res.mode);
    } catch (e: any) {
      setMode("none");
      toast(String(e?.message || "Could not read Drive").slice(0, 90));
    } finally {
      setBusy("");
    }
  }

  async function connect() {
    setBusy("connect");
    try {
      await connectDrive();
      setConnected(true);
      toast("Drive connected");
      await load();
    } catch (e: any) {
      toast(String(e?.message || "Drive sign-in failed").slice(0, 110));
    } finally {
      setBusy("");
    }
  }

  async function upload(file: File) {
    setBusy("upload");
    try {
      await uploadToDrive(file);
      toast("Uploaded to Drive");
      await load();
    } catch (e: any) {
      toast(String(e?.message || "Upload failed").slice(0, 110));
    } finally {
      setBusy("");
    }
  }

  async function saveToken() {
    setDriveToken(tokenInput.trim());
    setTokenInput("");
    setConnected(driveConnected());
    await load();
    toast(tokenInput.trim() ? "Access token saved" : "Token cleared");
  }

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 pb-24 pt-4">
      <div className="flex items-center gap-2">
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">Google Drive</h1>
        <span className="rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-label2">
          {mode === "oauth" ? "connected" : mode === "api-key" ? "public files only" : "not connected"}
        </span>
        <div className="flex-1" />
        <button onClick={() => void load()} className="press grid h-9 w-9 place-items-center rounded-full bg-fill" title="Refresh">
          {busy === "load" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
        </button>
      </div>

      <div className="mt-3 rounded-[16px] border border-sep bg-surface p-4">
        {connected ? (
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-[#34c759]" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold">Drive connected</div>
              <div className="text-[11.5px] text-label2">Token stays in this browser and is sent only to this app's proxy.</div>
            </div>
            <button onClick={() => { setDriveToken(""); setConnected(false); setFiles([]); setMode("none"); toast("Drive disconnected"); }} className="press rounded-full bg-fill px-3 py-1.5 text-[12px] font-semibold">
              <X size={12} className="mr-1 inline" /> Disconnect
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <HardDrive size={16} className="text-[#0a84ff]" />
              <div className="text-[13.5px] font-semibold">Connect your Drive</div>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-label2">
              Drive files belong to your Google account, so Google requires OAuth consent. A Google API key alone cannot read private files — it only reaches files already shared publicly.
            </p>
            <button onClick={() => void connect()} disabled={busy === "connect"} className="press mt-2.5 flex h-10 w-full items-center justify-center gap-2 rounded-[11px] bg-[#0a84ff] text-[13.5px] font-semibold text-white disabled:opacity-60">
              {busy === "connect" ? <Loader2 size={15} className="animate-spin" /> : <><Link2 size={15} /> Connect with Google</>}
            </button>
            {!GOOGLE_CLIENT_ID && (
              <p className="mt-2 rounded-[10px] bg-[#ff9500]/10 px-2.5 py-2 text-[11.5px] leading-relaxed text-[#8a5200]">
                Needs VITE_GOOGLE_CLIENT_ID in Lovable secrets (Google Cloud → OAuth client, Drive scope, this origin allowed). Until then you can paste a temporary access token below.
              </p>
            )}
            <div className="mt-2 flex gap-1.5">
              <input value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="Paste an OAuth access token (ya29…)" className="input min-w-0 flex-1 text-[12px]" />
              <button onClick={() => void saveToken()} className="press rounded-[10px] bg-fill px-3 text-[12px] font-semibold">Use</button>
            </div>
          </>
        )}
      </div>

      <label className="press mt-3 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-sep bg-surface text-[13px] font-semibold text-label2">
        {busy === "upload" ? <Loader2 size={15} className="animate-spin" /> : <><Upload size={15} /> Upload a file to Drive (max 25MB)</>}
        <input type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
      </label>

      <div className="mt-4 space-y-1.5">
        {busy === "load" && files.length === 0 && (
          <div className="flex items-center gap-2 py-5 text-[13px] text-label2"><Loader2 size={15} className="animate-spin" /> Reading Drive…</div>
        )}
        {files.map((f) => (
          <div key={f.id} className="flex items-center gap-2.5 rounded-[13px] border border-sep bg-surface px-3 py-2.5">
            <HardDrive size={15} className="shrink-0 text-[#0a84ff]" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium">{f.name}</div>
              <div className="truncate text-[11px] text-label2">
                {f.mimeType?.split(".").pop()} {f.size ? `· ${Math.round(Number(f.size) / 1024)} KB` : ""} {f.modifiedTime ? `· ${new Date(f.modifiedTime).toLocaleDateString()}` : ""}
              </div>
            </div>
            <button onClick={async () => { try { await downloadFromDrive(f.id, f.name); toast("Downloading"); } catch (e: any) { toast(String(e?.message).slice(0, 90)); } }} className="press grid h-8 w-8 place-items-center rounded-full bg-fill text-label2" title="Download">
              <Download size={14} />
            </button>
          </div>
        ))}
        {busy !== "load" && files.length === 0 && mode !== "none" && (
          <p className="py-4 text-center text-[12.5px] text-label2">No files visible. In public-key mode only link-shared files appear.</p>
        )}
      </div>
    </div>
  );
}
