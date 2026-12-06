// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  CircleDot,
  Cloud,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Timer,
  Upload,
  X,
} from "lucide-react";
import { LargeTitle, Pill, Toggle } from "./ui";
import { useRuntime } from "../lib/store";
import { connectDrive, createDoc, driveConnected, getDriveToken, updateDoc, uploadToDrive } from "../lib/drive";

type Status = "idle" | "loading" | "ok" | "warn" | "off";

interface Provider {
  id: string;
  label: string;
  configured: boolean;
  reachable: boolean;
  detail: string;
  freeMinutes?: number;
  balanceUsd?: number | null;
  ceilingUsd?: number | null;
  blocked?: boolean;
  mcp?: string;
  reason?: string;
}

interface DevicesPayload {
  ok: boolean;
  active: string | null;
  providers: Provider[];
  quota: any;
  policy: any;
  hitl: { armed: boolean; pending: number; approved: number };
}

interface Checkpoint {
  id: string;
  kind: string;
  summary: string;
  target: string;
  status: string;
  createdAt: number;
}

const POLL_MS = 2500;

function Badge({ state, children }: { state: Status; children: React.ReactNode }) {
  const tone =
    state === "ok"
      ? "bg-[#34c759]/12 text-[#1f9d47]"
      : state === "warn"
        ? "bg-[#ff9500]/14 text-[#b96b00]"
        : state === "loading"
          ? "bg-[#007aff]/12 text-[#007aff]"
          : state === "off"
            ? "bg-fill text-label2"
            : "bg-fill text-label2";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${tone}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${state === "ok" ? "bg-[#34c759]" : state === "warn" ? "bg-[#ff9500]" : state === "loading" ? "bg-[#007aff] animate-pulse" : "bg-label3"}`} />
      {children}
    </span>
  );
}

function Card({ title, icon: Icon, color, state, badge, children }: any) {
  return (
    <section className="rounded-[18px] border border-line bg-card p-4 shadow-[0_1px_2px_rgba(16,24,40,.05)]">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]" style={{ background: `${color}18`, color }}>
          <Icon size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[14.5px] font-semibold text-label">{title}</h3>
            {badge}
          </div>
          <div className="mt-1.5 text-[12.5px] leading-relaxed text-label2">{children}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11.5px] text-label3">
        <span className={`h-1.5 w-1.5 rounded-full ${state === "ok" ? "bg-[#34c759]" : state === "warn" ? "bg-[#ff9500]" : "bg-label3"}`} />
        {state === "ok" ? "Connected" : state === "warn" ? "Needs attention" : "Not connected"}
      </div>
    </section>
  );
}

function Bar({ used, limit, color }: { used: number; limit: number; color: string }) {
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
  return (
    <div className="mt-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-fill">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-label3">
        <span>{used} min used</span>
        <span>{Math.max(0, Math.round((limit - used) * 10) / 10)} left</span>
      </div>
    </div>
  );
}

export default function ExecutionCenter() {
  const toast = useRuntime((s) => s.showToast);
  const [devices, setDevices] = useState<DevicesPayload | null>(null);
  const [devBusy, setDevBusy] = useState(false);
  const [driveMode, setDriveMode] = useState<string>("none");
  const [driveBusy, setDriveBusy] = useState(false);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [armed, setArmed] = useState(true);
  const [tested, setTested] = useState<Record<string, { ok: boolean; ms: number; detail: string }>>({});
  const [testBusy, setTestBusy] = useState(false);
  const [url, setUrl] = useState("https://coarena365.vercel.app/");
  const [run, setRun] = useState<any>(null);
  const [runBusy, setRunBusy] = useState(false);
  const [gate, setGate] = useState<Checkpoint | null>(null);
  const [docLink, setDocLink] = useState<string | null>(null);
  const [driveLink, setDriveLink] = useState<string | null>(null);

  const connected = driveConnected();

  const loadDevices = useCallback(async () => {
    setDevBusy(true);
    try {
      const r = await fetch("/api/devices", { cache: "no-store" });
      const d = await r.json();
      setDevices(d);
      setArmed(!!d?.hitl?.armed);
    } catch (e: any) {
      toast(String(e?.message || "Device router unreachable").slice(0, 100));
    } finally {
      setDevBusy(false);
    }
  }, [toast]);

  const loadDrive = useCallback(async () => {
    try {
      const r = await fetch("/api/drive/health", {
        headers: getDriveToken() ? { authorization: `Bearer ${getDriveToken()}` } : {},
        cache: "no-store",
      });
      const d = await r.json();
      setDriveMode(String(d?.mode || "none"));
    } catch {
      setDriveMode("none");
    }
  }, []);

  const loadCheckpoints = useCallback(async () => {
    try {
      const r = await fetch("/api/hitl", { cache: "no-store" });
      const d = await r.json();
      setCheckpoints(Array.isArray(d?.checkpoints) ? d.checkpoints : []);
      setArmed(!!d?.armed);
    } catch {
      /* guard endpoint optional */
    }
  }, []);

  useEffect(() => {
    void loadDevices();
    void loadDrive();
    void loadCheckpoints();
  }, [loadDevices, loadDrive, loadCheckpoints]);

  const revyl = devices?.providers?.find((p) => p.id === "revyl");
  const runcloud = devices?.providers?.find((p) => p.id === "runcloud");
  const appetize = devices?.providers?.find((p) => p.id === "appetize");
  const q = devices?.quota || {};

  async function testAll() {
    setTestBusy(true);
    setTested({});
    const mark = (id: string, ok: boolean, ms: number, detail: string) =>
      setTested((t) => ({ ...t, [id]: { ok, ms, detail } }));

    const time = async (id: string, fn: () => Promise<{ ok: boolean; detail: string }>) => {
      const t0 = performance.now();
      try {
        const r = await fn();
        mark(id, r.ok, Math.round(performance.now() - t0), r.detail);
      } catch (e: any) {
        mark(id, false, Math.round(performance.now() - t0), String(e?.message || "failed").slice(0, 120));
      }
    };

    await Promise.all([
      time("devices", async () => {
        const r = await fetch("/api/devices?t=" + Date.now(), { cache: "no-store" });
        const d = await r.json();
        setDevices(d);
        const live = d?.active;
        return { ok: !!live, detail: live ? `${live} is answering` : "No provider configured yet" };
      }),
      time("browser", async () => {
        const r = await fetch("/api/cloud-browser", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "start" }),
        });
        const d = await r.json();
        return { ok: !!d?.ok, detail: d?.ok ? `Chromium live (${d?.id})` : String(d?.error || "browser offline") };
      }),
      time("drive", async () => {
        const r = await fetch("/api/drive/health", {
          headers: getDriveToken() ? { authorization: `Bearer ${getDriveToken()}` } : {},
          cache: "no-store",
        });
        const d = await r.json();
        setDriveMode(String(d?.mode || "none"));
        return {
          ok: d?.mode === "oauth",
          detail: d?.mode === "oauth" ? "OAuth token live" : d?.mode === "api-key" ? "API key only (public files)" : "No Drive credentials",
        };
      }),
      time("docs", async () => {
        if (!getDriveToken()) return { ok: false, detail: "Needs Drive sign-in for Docs scope" };
        const r = await fetch("/api/drive/list?limit=1", { headers: { authorization: `Bearer ${getDriveToken()}` }, cache: "no-store" });
        const d = await r.json();
        return { ok: !d?.error, detail: d?.error ? String(d.error).slice(0, 90) : "Docs API reachable" };
      }),
      time("hitl", async () => {
        const r = await fetch("/api/hitl", { cache: "no-store" });
        const d = await r.json();
        setArmed(!!d?.armed);
        return { ok: !!d?.ok, detail: d?.armed ? "Armed, approvals required" : "Disarmed" };
      }),
    ]);

    setTestBusy(false);
    toast("Connection test finished");
  }

  async function toggleGuard(next: boolean) {
    setArmed(next);
    try {
      const r = await fetch("/api/hitl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: next ? "arm" : "disarm" }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || "Could not change the guard");
      toast(next ? "HITL guard armed" : "HITL guard disarmed");
    } catch (e: any) {
      setArmed(!next);
      toast(String(e?.message || "Guard unchanged").slice(0, 90));
    }
  }

  async function doConnectDrive() {
    setDriveBusy(true);
    try {
      await connectDrive();
      toast("Google Drive connected");
      await loadDrive();
    } catch (e: any) {
      toast(String(e?.message || "Drive sign-in failed").slice(0, 120));
    } finally {
      setDriveBusy(false);
    }
  }

  function reportMarkdown(payload: any): string {
    const lines: string[] = [];
    lines.push(`Nspaces execution report`);
    lines.push(`Target: ${payload?.url || url}`);
    lines.push(`Run at: ${new Date().toLocaleString()}`);
    lines.push("");
    lines.push(`Step A — browser verification`);
    lines.push(`  Provider: ${payload?.browser?.provider || "unknown"}`);
    lines.push(`  Result: ${payload?.browser?.ok ? "page rendered" : "failed"}`);
    if (payload?.browser?.title) lines.push(`  Title: ${payload.browser.title}`);
    if (payload?.browser?.text) lines.push(`  Extract: ${String(payload.browser.text).slice(0, 600)}`);
    lines.push("");
    lines.push(`Step B — findings`);
    for (const f of payload?.findings || []) lines.push(`  - ${f}`);
    lines.push("");
    lines.push(`Step C — Drive artifact`);
    lines.push(`  ${payload?.drive?.url || "not uploaded"}`);
    lines.push("");
    lines.push(`Step D — Google Doc`);
    lines.push(`  ${payload?.doc?.url || "not created"}`);
    lines.push("");
    lines.push(`Quota`);
    const quota = payload?.quota || q;
    lines.push(`  Revyl ${quota?.revyl?.used ?? 0}/${quota?.revyl?.limit ?? 1200} min, Run Cloud ${quota?.runcloud?.used ?? 0}/${quota?.runcloud?.limit ?? 600} min`);
    return lines.join("\n");
  }

  async function requestApproval(kind: string, summary: string, target: string) {
    const r = await fetch("/api/hitl", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "request", kind, summary, target }),
    });
    const d = await r.json();
    if (!d?.ok) throw new Error(d?.error || "Could not open a checkpoint");
    setCheckpoints((c) => [d.checkpoint, ...c]);
    return d.checkpoint as Checkpoint;
  }

  async function decide(id: string, approve: boolean) {
    const r = await fetch("/api/hitl", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: approve ? "approve" : "deny", id }),
    });
    const d = await r.json();
    if (!d?.ok) {
      toast(String(d?.error || "Decision failed").slice(0, 90));
      return;
    }
    setCheckpoints((c) => c.map((x) => (x.id === id ? { ...x, status: approve ? "approved" : "denied" } : x)));
    if (gate?.id === id) {
      if (approve) await continuePipeline();
      else {
        setGate(null);
        toast("Pipeline stopped by you");
      }
    }
  }

  async function finishWithArtifacts(base: any) {
    let driveUrl: string | null = null;
    let docUrl: string | null = null;

    if (getDriveToken()) {
      try {
        const md = reportMarkdown(base);
        const file = new File([md], `nspaces-report-${Date.now()}.md`, { type: "text/markdown" });
        const up = await uploadToDrive(file);
        driveUrl = up.webViewLink || null;
        setDriveLink(driveUrl);
        const doc = await createDoc(`Nspaces execution report — ${new Date().toLocaleDateString()}`, md);
        docUrl = doc.url;
        setDocLink(docUrl);
      } catch (e: any) {
        toast(String(e?.message || "Drive or Docs step failed").slice(0, 110));
      }
    } else {
      toast("Saved locally only: connect Drive to sync the report");
    }

    const final = { ...base, drive: { url: driveUrl }, doc: { url: docUrl } };
    setRun(final);
    setGate(null);
    return final;
  }

  async function continuePipeline() {
    if (!run) return;
    setRunBusy(true);
    try {
      const final = await finishWithArtifacts(run);
      setRun(final);
      toast("Pipeline finished");
    } finally {
      setRunBusy(false);
    }
  }

  async function startPipeline() {
    setRunBusy(true);
    setRun(null);
    setDocLink(null);
    setDriveLink(null);
    setGate(null);
    try {
      const stepA = await fetch("/api/cloud-browser", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "playwright", url }),
      }).then((r) => r.json());

      const findings: string[] = [];
      if (stepA?.ok) {
        findings.push(`Page title: ${stepA.title || "(none)"}`);
        findings.push(`Rendered text sample: ${String(stepA.text || "").slice(0, 220) || "(empty)"}`);
        findings.push("Browser step completed with a live screenshot attached.");
      } else {
        findings.push(`Browser step did not complete: ${String(stepA?.error || "unknown error").slice(0, 160)}`);
      }

      const base = {
        url,
        browser: { ok: !!stepA?.ok, provider: "run_cloud chromium", title: stepA?.title, text: stepA?.text, image: stepA?.image },
        findings,
        quota: q,
        at: Date.now(),
      };
      setRun(base);

      const needsGate = armed;
      if (needsGate) {
        const cp = await requestApproval(
          "submit",
          `Save the execution report for ${url} to Drive and Google Docs`,
          url
        );
        setGate(cp);
        setRun({ ...base, gated: true });
        toast("Waiting for your approval to publish the report");
        return;
      }
      const final = await finishWithArtifacts(base);
      setRun(final);
      toast("Pipeline finished");
    } catch (e: any) {
      toast(String(e?.message || "Pipeline failed").slice(0, 120));
    } finally {
      setRunBusy(false);
    }
  }

  const pending = useMemo(() => checkpoints.filter((c) => c.status === "pending"), [checkpoints]);
  const browserState: Status = tested["browser"]?.ok ? "ok" : testBusy ? "loading" : "idle";
  const deviceState: Status = devices?.active ? "ok" : devBusy ? "loading" : "warn";
  const driveState: Status = driveMode === "oauth" ? "ok" : driveMode === "api-key" ? "warn" : "idle";

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 pb-24 pt-2">
      <LargeTitle
        title="Execution"
        sub="Real browser control, free-first cloud devices, one-click Drive and Docs."
        right={
          <button
            onClick={testAll}
            disabled={testBusy}
            className="press inline-flex items-center gap-1.5 rounded-full bg-[#007aff] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(0,122,255,.8)] disabled:opacity-60"
          >
            {testBusy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Test all
          </button>
        }
      />

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Card
          title="Browser control"
          icon={Globe}
          color="#007aff"
          state={browserState}
          badge={<Badge state={browserState}>{tested["browser"] ? `${tested["browser"].ms}ms` : "Playwright"}</Badge>}
        >
          {tested["browser"]?.detail || "Live Chromium, click/type/goto and screenshot verification."}
        </Card>

        <Card
          title="Cloud devices"
          icon={Smartphone}
          color="#ff375f"
          state={deviceState}
          badge={<Badge state={deviceState}>{devices?.active ? String(devices.active) : "free tier"}</Badge>}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Revyl</span>
              <span className={revyl?.reachable ? "text-[#1f9d47]" : "text-label3"}>
                {revyl?.configured ? (revyl?.reachable ? "ready" : revyl?.reason || "unreachable") : "key needed"}
              </span>
            </div>
            <Bar used={q?.revyl?.used ?? 0} limit={q?.revyl?.limit ?? 1200} color="#ff375f" />
            <div className="flex items-center justify-between pt-1">
              <span>Run Cloud</span>
              <span className={runcloud?.blocked ? "text-[#b96b00]" : runcloud?.reachable ? "text-[#1f9d47]" : "text-label3"}>
                {runcloud?.configured
                  ? runcloud?.blocked
                    ? "balance empty, switched"
                    : typeof runcloud?.balanceUsd === "number"
                      ? `$${runcloud.balanceUsd.toFixed(2)} left`
                      : "fallback ready"
                  : "key needed"}
              </span>
            </div>
            <Bar
              used={typeof runcloud?.ceilingUsd === "number" && typeof runcloud?.balanceUsd === "number" ? Math.max(0, runcloud.ceilingUsd - runcloud.balanceUsd) : q?.runcloud?.used ?? 0}
              limit={runcloud?.ceilingUsd ?? q?.runcloud?.limit ?? 600}
              color="#8e8e93"
            />
            {runcloud?.detail && <div className="text-[11.5px] text-label3">{runcloud.detail}</div>}
            {appetize?.configured && (
              <div className="pt-1 text-[11.5px] text-label3">Appetize: {appetize.reachable ? "ready" : "unreachable"}</div>
            )}
            {q?.lastFallback && (
              <div className="pt-1 text-[11.5px] text-[#b96b00]">
                Fell back {q.lastFallback.from} → {q.lastFallback.to} ({q.lastFallback.reason})
              </div>
            )}
          </div>
        </Card>

        <Card
          title="Google Drive"
          icon={HardDrive}
          color="#34c759"
          state={driveState}
          badge={<Badge state={driveState}>{driveMode === "oauth" ? "one-click" : driveMode === "api-key" ? "public only" : "sign in"}</Badge>}
        >
          <div className="space-y-2">
            <p>{connected ? "Signed in. Reports upload in one tap." : "Sign in once, then every report uploads itself."}</p>
            <button
              onClick={doConnectDrive}
              disabled={driveBusy}
              className="press inline-flex items-center gap-1.5 rounded-full bg-[#34c759] px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-60"
            >
              {driveBusy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              {connected ? "Reconnect" : "Connect & sync"}
            </button>
            {driveLink && (
              <a href={driveLink} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11.5px] font-semibold text-[#007aff]">
                Last upload <ExternalLink size={11} />
              </a>
            )}
          </div>
        </Card>

        <Card
          title="Google Docs"
          icon={FileText}
          color="#5e5ce6"
          state={driveMode === "oauth" ? "ok" : "idle"}
          badge={<Badge state={driveMode === "oauth" ? "ok" : "idle"}>{docLink ? "linked" : "ready"}</Badge>}
        >
          <div className="space-y-2">
            <p>{driveMode === "oauth" ? "Structured reports build and update themselves." : "Needs the same Drive sign-in."}</p>
            {docLink && (
              <a href={docLink} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11.5px] font-semibold text-[#5e5ce6]">
                Open latest doc <ExternalLink size={11} />
              </a>
            )}
          </div>
        </Card>
      </div>

      <section className="mt-4 rounded-[18px] border border-line bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-label">
              <ShieldCheck size={16} className="text-[#007aff]" /> Human approval guard
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-label2">
              Pauses before any external submit, payment, OTP/CAPTCHA or client message. Nothing leaves the workspace without your tap.
            </p>
          </div>
          <Toggle on={armed} onChange={toggleGuard} />
        </div>
        <div className="mt-3 space-y-2">
          {pending.length === 0 && <div className="rounded-[12px] bg-fill/60 px-3 py-2.5 text-[12px] text-label2">No approvals waiting.</div>}
          {pending.map((cp) => (
            <div key={cp.id} className="flex items-center gap-2 rounded-[12px] bg-fill/60 px-3 py-2.5">
              <CircleDot size={14} className="shrink-0 text-[#ff9500]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-label">{cp.summary || cp.kind}</div>
                <div className="truncate text-[11px] text-label3">{cp.kind} · {cp.target || "workspace"}</div>
              </div>
              <button onClick={() => decide(cp.id, true)} className="press rounded-full bg-[#007aff] px-2.5 py-1 text-[11.5px] font-semibold text-white">Approve</button>
              <button onClick={() => decide(cp.id, false)} aria-label="Deny" className="press rounded-full bg-fill p-1.5 text-label2"><X size={12} /></button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-[18px] border border-line bg-card p-4">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-label">
          <Activity size={16} className="text-[#ff375f]" /> One-click pipeline
        </h3>
        <p className="mt-1 text-[12.5px] text-label2">Verify a page, collect findings, save the artifact, publish the doc.</p>
        <div className="mt-3 flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            className="min-w-0 flex-1 rounded-[12px] bg-fill px-3 py-2.5 text-[13.5px] text-label outline-none placeholder:text-label3 focus:ring-2 focus:ring-[#007aff]/25"
          />
          <button
            onClick={startPipeline}
            disabled={runBusy || !url.trim()}
            className="press inline-flex shrink-0 items-center gap-1.5 rounded-[12px] bg-[#16161a] px-3.5 py-2.5 text-[12.5px] font-semibold text-white disabled:opacity-50"
          >
            {runBusy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            Run
          </button>
        </div>

        {!run && !runBusy && (
          <div className="mt-3 rounded-[12px] border border-dashed border-line px-3 py-6 text-center text-[12.5px] text-label2">
            No run yet. Add a URL and press Run.
          </div>
        )}

        {run && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 text-[12.5px]">
              <CheckCircle2 size={14} className={run?.browser?.ok ? "text-[#34c759]" : "text-[#ff9500]"} />
              <span className="font-medium text-label">Step A</span>
              <span className="text-label2">{run?.browser?.ok ? run?.browser?.title || "page rendered" : "browser step failed"}</span>
            </div>
            {(run?.findings || []).slice(0, 3).map((f: string, i: number) => (
              <div key={i} className="rounded-[12px] bg-fill/60 px-3 py-2 text-[12px] text-label2">{f}</div>
            ))}
            <div className="flex items-center gap-2 text-[12.5px]">
              {run?.gated ? <Timer size={14} className="text-[#ff9500]" /> : <CheckCircle2 size={14} className={run?.drive?.url ? "text-[#34c759]" : "text-label3"} />}
              <span className="font-medium text-label">Step C</span>
              <span className="text-label2">{run?.gated ? "waiting for your approval" : run?.drive?.url ? "saved to Drive" : "not saved"}</span>
            </div>
            <div className="flex items-center gap-2 text-[12.5px]">
              <CheckCircle2 size={14} className={run?.doc?.url ? "text-[#34c759]" : "text-label3"} />
              <span className="font-medium text-label">Step D</span>
              <span className="text-label2">{run?.doc?.url ? "doc published" : run?.gated ? "queued" : "not published"}</span>
            </div>
            {run?.browser?.image && (
              <img src={run.browser.image} alt="Browser verification screenshot" className="mt-1 w-full rounded-[12px] border border-line" />
            )}
          </div>
        )}
      </section>

      <section className="mt-4 rounded-[18px] border border-line bg-card p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-label">
            <Cloud size={16} className="text-[#8e8e93]" /> Routing policy
          </h3>
          <Pill color="#ff375f" onClick={loadDevices}>Refresh</Pill>
        </div>
        <div className="mt-2 space-y-1 text-[12px] leading-relaxed text-label2">
          <div>1. Primary revyl, 1,200 free minutes, elapsed minutes tracked per session.</div>
          <div>2. Falls back to run_cloud on quota, rate limit, timeout or session failure.</div>
          <div>3. HITL pause before external submit, payment, OTP or client message.</div>
          {devices?.policy?.mcp?.revyl && <div className="pt-1 text-label3">MCP {devices.policy.mcp.revyl}</div>}
        </div>
      </section>
    </div>
  );
}
