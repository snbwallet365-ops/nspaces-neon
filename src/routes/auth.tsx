import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { sessionUser } from "@/lib/auth";
import { signInSeat } from "@/grok/lib/rbac";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const user = await sessionUser();
    if (user) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "N Space · Access" },
      { name: "description", content: "Password-protected N Space execution workspace." },
      { name: "theme-color", content: "#05060a" },
    ],
  }),
  component: AuthScreen,
});

const CSS = `
@keyframes nsFloat { 0%,100% { transform: translate3d(0,0,0) scale(1) } 50% { transform: translate3d(2%,-3%,0) scale(1.08) } }
@keyframes nsFloat2 { 0%,100% { transform: translate3d(0,0,0) scale(1.05) } 50% { transform: translate3d(-3%,2%,0) scale(0.95) } }
@keyframes nsShine { 0% { transform: translateX(-120%) } 100% { transform: translateX(220%) } }
@keyframes nsRise { from { opacity: 0; transform: translateY(18px) } to { opacity: 1; transform: translateY(0) } }
@keyframes nsShake { 10%,90% { transform: translateX(-2px) } 30%,70% { transform: translateX(3px) } 50% { transform: translateX(-4px) } }
@keyframes nsPulse { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
.ns-wrap { position: fixed; inset: 0; overflow: hidden; background: #05060a; display: flex; align-items: center; justify-content: center; padding: 22px; }
.ns-blob { position: absolute; border-radius: 50%; filter: blur(80px); will-change: transform; }
.ns-b1 { width: 62vmax; height: 62vmax; left: -18vmax; top: -22vmax; background: radial-gradient(circle at 30% 30%, rgba(94,92,255,.85), rgba(94,92,255,0) 62%); animation: nsFloat 18s ease-in-out infinite; }
.ns-b2 { width: 54vmax; height: 54vmax; right: -16vmax; bottom: -20vmax; background: radial-gradient(circle at 60% 60%, rgba(0,209,255,.7), rgba(0,209,255,0) 64%); animation: nsFloat2 22s ease-in-out infinite; }
.ns-b3 { width: 40vmax; height: 40vmax; right: 8vmax; top: -12vmax; background: radial-gradient(circle at 50% 50%, rgba(255,92,180,.55), rgba(255,92,180,0) 66%); animation: nsFloat 26s ease-in-out infinite; }
.ns-grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px); background-size: 62px 62px; mask-image: radial-gradient(circle at 50% 45%, #000 25%, transparent 78%); -webkit-mask-image: radial-gradient(circle at 50% 45%, #000 25%, transparent 78%); }
.ns-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, rgba(5,6,10,0) 30%, rgba(5,6,10,.72) 72%, #05060a 100%); }
.ns-card { position: relative; width: 100%; max-width: 424px; border-radius: 30px; padding: 30px 26px 24px; background: linear-gradient(165deg, rgba(24,26,38,.9), rgba(10,11,18,.86)); border: 1px solid rgba(255,255,255,.11); box-shadow: 0 40px 120px -30px rgba(0,0,0,.95), inset 0 1px 0 rgba(255,255,255,.09); backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%); animation: nsRise .7s cubic-bezier(.2,.8,.2,1) both; }
.ns-shine { position: absolute; inset: 0; border-radius: 30px; overflow: hidden; pointer-events: none; }
.ns-shine::after { content: ""; position: absolute; top: 0; bottom: 0; width: 42%; background: linear-gradient(105deg, transparent, rgba(255,255,255,.10), transparent); animation: nsShine 7s ease-in-out infinite; }
.ns-input { width: 100%; height: 54px; border-radius: 16px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.055); color: #fff; font-size: 16px; letter-spacing: .16em; padding: 0 52px 0 48px; outline: none; transition: border-color .2s, box-shadow .2s, background .2s; }
.ns-input::placeholder { letter-spacing: .04em; color: rgba(255,255,255,.34); }
.ns-input:focus { border-color: rgba(126,124,255,.85); background: rgba(255,255,255,.09); box-shadow: 0 0 0 4px rgba(110,108,255,.18); }
.ns-btn { width: 100%; height: 54px; border-radius: 16px; border: 0; color: #fff; font-size: 15.5px; font-weight: 650; letter-spacing: .01em; cursor: pointer; background: linear-gradient(100deg, #6a5bff, #3f8bff 46%, #00c6ff); box-shadow: 0 16px 40px -14px rgba(74,110,255,.9), inset 0 1px 0 rgba(255,255,255,.32); transition: transform .16s, box-shadow .16s, filter .16s; }
.ns-btn:hover { filter: brightness(1.06); box-shadow: 0 20px 48px -14px rgba(74,110,255,1), inset 0 1px 0 rgba(255,255,255,.4); }
.ns-btn:active { transform: scale(.985); }
.ns-btn:disabled { filter: saturate(.6) brightness(.85); cursor: default; }
.ns-err { animation: nsShake .5s ease; }
.ns-dot { width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 12px #34d399; animation: nsPulse 2.4s ease-in-out infinite; }
@media (max-width: 420px) { .ns-card { padding: 26px 20px 20px; border-radius: 26px; } }
@media (prefers-reduced-motion: reduce) { .ns-b1,.ns-b2,.ns-b3,.ns-shine::after,.ns-dot { animation: none !important; } }
`;

function AuthScreen() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (!password.trim()) {
      setError("Enter the access password.");
      setShake((n) => n + 1);
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "gate", password }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.ok) {
        setError(d?.error || "Wrong password. Try again.");
        setShake((n) => n + 1);
        setPassword("");
        inputRef.current?.focus();
        return;
      }
      signInSeat(d.user?.email ?? "owner", "super_admin");
      await navigate({ to: "/", replace: true });
    } catch {
      setError("Could not reach the server. Try again.");
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ns-wrap">
      <style>{CSS}</style>
      <div className="ns-blob ns-b1" />
      <div className="ns-blob ns-b2" />
      <div className="ns-blob ns-b3" />
      <div className="ns-grid" />
      <div className="ns-vignette" />

      <div className="ns-card">
        <div className="ns-shine" />
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 15,
              background: "linear-gradient(140deg,#7a6bff,#2f8bff 55%,#00d4ff)",
              display: "grid",
              placeItems: "center",
              boxShadow: "0 14px 34px -12px rgba(80,120,255,.95), inset 0 1px 0 rgba(255,255,255,.45)",
              fontSize: 21,
              fontWeight: 800,
              color: "#fff",
              letterSpacing: "-.02em",
            }}
          >
            N
          </div>
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ color: "#fff", fontSize: 16.5, fontWeight: 700, letterSpacing: ".01em" }}>N Space</div>
            <div style={{ color: "rgba(255,255,255,.46)", fontSize: 12.5 }}>Execution workspace</div>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 7 }}>
            <span className="ns-dot" />
            <span style={{ color: "rgba(255,255,255,.55)", fontSize: 11.5, letterSpacing: ".08em", textTransform: "uppercase" }}>Private</span>
          </div>
        </div>

        <h1 style={{ color: "#fff", fontSize: 30, lineHeight: 1.1, fontWeight: 750, letterSpacing: "-.028em", margin: 0 }}>
          Welcome back.
        </h1>
        <p style={{ color: "rgba(255,255,255,.52)", fontSize: 13.5, lineHeight: 1.5, margin: "10px 0 24px" }}>
          Enter the workspace password to open your computer sessions, documents and desks.
        </p>

        <form onSubmit={submit} key={shake} className={error ? "ns-err" : undefined}>
          <div style={{ position: "relative", marginBottom: 12 }}>
            <LockKeyhole
              size={18}
              style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,.45)" }}
            />
            <input
              ref={inputRef}
              className="ns-input"
              type={visible ? "text" : "password"}
              value={password}
              onChange={(ev) => setPassword(ev.target.value)}
              placeholder="Workspace password"
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Workspace password"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Hide password" : "Show password"}
              style={{
                position: "absolute",
                right: 8,
                top: "50%",
                transform: "translateY(-50%)",
                width: 38,
                height: 38,
                borderRadius: 11,
                border: 0,
                background: "transparent",
                color: "rgba(255,255,255,.5)",
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
              }}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div style={{ minHeight: 22, marginBottom: 10 }}>
            {error ? (
              <div style={{ color: "#ff8095", fontSize: 12.5, display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={13} /> {error}
              </div>
            ) : (
              <div style={{ color: "rgba(255,255,255,.34)", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <ShieldCheck size={13} /> One password opens the whole workspace.
              </div>
            )}
          </div>

          <button className="ns-btn" type="submit" disabled={busy}>
            {busy ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                <LoaderCircle size={17} className="animate-spin" /> Unlocking
              </span>
            ) : (
              "Unlock workspace"
            )}
          </button>
        </form>

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid rgba(255,255,255,.08)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ color: "rgba(255,255,255,.34)", fontSize: 11.5 }}>VisaMOTion · N Space</span>
          <span style={{ color: "rgba(255,255,255,.34)", fontSize: 11.5 }}>Encrypted session</span>
        </div>
      </div>
    </div>
  );
}
