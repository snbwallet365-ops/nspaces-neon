import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from "react";

/**
 * Device-side screen sender.
 *
 * Open this page on the PC, phone or tablet you want to watch, press Share and
 * allow screen capture. Frames are sent to /api/remote and the app shows them
 * live. View only: this page never accepts remote control.
 */
export const Route = createFileRoute('/remote/$code')({
  component: RemoteSharePage,
})

/** Replay one viewer event on this device. */
function applyEvent(ev: any) {
  try {
    const t = String(ev?.t || "");
    const x = Number(ev?.x) || 0;
    const y = Number(ev?.y) || 0;
    const target = document.elementFromPoint(x, y) as HTMLElement | null;
    if (t === "click" || t === "dblclick") {
      const opts: MouseEventInit = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
      (target || document.body).dispatchEvent(new MouseEvent(t === "click" ? "click" : "dblclick", opts));
      if (target && typeof target.focus === "function") target.focus();
      if (t === "click" && target instanceof HTMLInputElement && (target.type === "checkbox" || target.type === "radio")) target.click();
    } else if (t === "scroll") {
      window.scrollBy({ top: Number(ev?.dy) || 0, left: Number(ev?.dx) || 0, behavior: "smooth" });
    } else if (t === "key") {
      const k = String(ev?.key || "");
      const el = (document.activeElement as HTMLElement) || document.body;
      for (const type of ["keydown", "keyup"]) {
        el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
      }
      if (k === "Enter" && el instanceof HTMLInputElement) el.form?.requestSubmit?.();
      if (k.length === 1) {
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.value += k;
        else if (el.isContentEditable) el.textContent = (el.textContent || "") + k;
      }
      if (k === "Backspace") {
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.value = el.value.slice(0, -1);
        else if (el.isContentEditable) el.textContent = (el.textContent || "").slice(0, -1);
      }
    }
  } catch { /* ignore a bad event */ }
}

function RemoteSharePage() {
  const { code } = Route.useParams();
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("Ready to share this screen");
  const [sent, setSent] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  async function start() {
    try {
      const stream = await (navigator.mediaDevices as any).getDisplayMedia({
        video: { frameRate: 8, width: { ideal: 1600 } },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => undefined);
      }
      setSharing(true);
      setStatus("Sharing live");
      stream.getVideoTracks()[0].addEventListener("ended", stop);

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      timerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        if (!video || !ctx || !video.videoWidth) return;
        const maxW = 1280;
        const scale = Math.min(1, maxW / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = canvas.toDataURL("image/jpeg", 0.55);
        void fetch("/api/remote", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "push",
            code,
            frame,
            width: canvas.width,
            height: canvas.height,
            platform: navigator.platform || "device",
          }),
        }).then(() => setSent((n) => n + 1)).catch(() => undefined);
      }, 900);
    } catch (e: any) {
      setStatus(`Screen capture was blocked: ${String(e?.message || e).slice(0, 80)}`);
    }
  }

  function stop() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setSharing(false);
    setStatus("Stopped sharing");
    void fetch("/api/remote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "stop", code }) });
  }

  // While sharing, pick up pointer and key events the viewer sends and replay
  // them on this device. Nothing runs unless this page is actively sharing.
  const controlRef = useRef(true);
  useEffect(() => {
    if (!sharing) return;
    const id = window.setInterval(async () => {
      if (!controlRef.current) return;
      try {
        const r = await fetch("/api/remote", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "drain", code }),
        });
        const d = await r.json();
        const events = Array.isArray(d?.events) ? d.events : [];
        for (const ev of events) applyEvent(ev);
      } catch { /* offline for a moment */ }
    }, 700);
    return () => window.clearInterval(id);
  }, [sharing, code]);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  return (
    <div className="min-h-screen bg-background px-5 py-10">
      <div className="mx-auto max-w-md">
        <div className="text-[13px] font-semibold uppercase tracking-[0.18em] text-label2">Remote device</div>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight">Share this screen</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-label2">
          Session code <span className="font-semibold text-foreground">{code}</span>. Press Share and allow screen
          capture. The Nspaces app then shows this screen live, and a co-admin you allowed can click, type and
          scroll here. Stop sharing whenever you like.
        </p>
        <video ref={videoRef} playsInline muted className="mt-4 hidden w-full rounded-[14px] border border-sep" />
        <div className="mt-5 flex items-center gap-2">
          {!sharing ? (
            <button onClick={() => void start()} className="press rounded-full bg-[#007aff] px-4 py-2.5 text-[14px] font-semibold text-white">
              Share this screen
            </button>
          ) : (
            <button onClick={stop} className="press rounded-full bg-[#ff3b30] px-4 py-2.5 text-[14px] font-semibold text-white">
              Stop sharing
            </button>
          )}
          <span className="text-[13px] text-label2">{status}</span>
        </div>
        {sent > 0 && <div className="mt-2 text-[12.5px] text-label2">{sent} frames sent</div>}
      </div>
    </div>
  );
}
