import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, LoaderCircle, Mail, User, HelpCircle, Globe2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { signInSeat } from "@/grok/lib/rbac";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Sign in · Nspaces" },
    { name: "description", content: "Sign in to the Nspaces AI agent workspace." },
  ] }),
  component: AuthScreen,
});

type Role = "super_admin" | "agency_staff" | "client";
const ROLES: { id: Role; label: string; hint: string }[] = [
  { id: "super_admin", label: "Super Admin", hint: "Full workspace, vault and agent control" },
  { id: "agency_staff", label: "Agency Staff", hint: "Visa, employer and case workflows" },
  { id: "client", label: "Client", hint: "Your applications and documents" },
];

function AuthScreen() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [role, setRole] = useState<Role>("super_admin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const active = ROLES.find((r) => r.id === role)!;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(""); setNote("");
    if (mode === "up" && password !== confirm) { setError("Passwords do not match."); return; }
    if (password.length < 8) { setError("Use at least 8 characters."); return; }
    setBusy(true);
    try {
      if (mode === "in") {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) { setError(err.message); return; }
        signInSeat(data.user?.email ?? email.trim());
        setPassword("");
        await navigate({ to: "/", replace: true });
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim(), role } },
        });
        if (err) { setError(err.message); return; }
        if (data.session) { signInSeat(email.trim()); await navigate({ to: "/", replace: true }); }
        else setNote("Check your inbox to confirm the email, then sign in.");
      }
    } catch {
      setError("Could not reach the server. Try again.");
    } finally { setBusy(false); }
  };

  const google = async () => {
    setError("");
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/", data: { role } },
    });
    if (err) setError(err.message);
  };

  const forgot = async () => {
    if (!email.trim()) { setError("Enter your email first."); return; }
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/auth" });
    setError(err ? err.message : "");
    if (!err) setNote("Reset link sent to " + email.trim() + ".");
  };

  const field = "mt-2 h-12 w-full rounded-xl border border-sep bg-surface pl-10 pr-3 text-base outline-none transition focus:border-accent";

  return (
    <main className="app-bg relative flex min-h-dvh items-center justify-center overflow-y-auto px-5 py-8 text-label">
      <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[520px] -translate-x-1/2 rounded-full bg-accent/25 blur-3xl" />
      <section className="lg-card fade-up relative w-full max-w-sm rounded-[26px] p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-surface"><ShieldCheck size={17} /></span>
            <span className="text-[17px] font-semibold tracking-tight">Nspaces</span>
          </div>
          <div className="flex items-center gap-1 text-label2">
            <button aria-label="Help" className="press rounded-full p-2 hover:bg-fill"><HelpCircle size={17} /></button>
            <button aria-label="Language" className="press rounded-full p-2 hover:bg-fill"><Globe2 size={17} /></button>
          </div>
        </div>

        <h1 className="mt-5 text-[24px] font-semibold leading-tight">{mode === "in" ? "Sign In" : "Sign Up"}</h1>
        <p className="mt-1 text-[13.5px] text-label2">{mode === "in" ? "Welcome back to your AI agent workspace" : "Create your workspace account"}</p>

        <div className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-fill p-1">
          {ROLES.map((r) => (
            <button key={r.id} type="button" onClick={() => setRole(r.id)}
              className={`press rounded-full px-2 py-2 text-[12px] font-semibold transition ${role === r.id ? "bg-surface text-label shadow-sm" : "text-label2"}`}>
              {r.label}
            </button>
          ))}
        </div>
        <p className="mt-2 px-1 text-[11.5px] text-label3">{active.hint}</p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          {mode === "up" && (
            <label className="block text-[13px] font-medium">Full Name
              <div className="relative">
                <User size={15} className="pointer-events-none absolute left-3 top-[26px] text-label3" />
                <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Your name" className={field} />
              </div>
            </label>
          )}

          <label className="block text-[13px] font-medium">Email Address
            <div className="relative">
              <Mail size={15} className="pointer-events-none absolute left-3 top-[26px] text-label3" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" placeholder="you@visahobe.com" className={field} />
            </div>
          </label>

          <label className="block text-[13px] font-medium">Password
            <div className="relative">
              <LockKeyhole size={15} className="pointer-events-none absolute left-3 top-[26px] text-label3" />
              <input type={visible ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={mode === "in" ? "current-password" : "new-password"} placeholder="••••••••" className={`${field} pr-12`} />
              <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)} className="press absolute right-1.5 top-1.5 rounded-lg p-2 text-label2 hover:bg-fill">
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          {mode === "up" && (
            <label className="block text-[13px] font-medium">Confirm Password
              <div className="relative">
                <LockKeyhole size={15} className="pointer-events-none absolute left-3 top-[26px] text-label3" />
                <input type={visible ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" placeholder="••••••••" className={field} />
              </div>
            </label>
          )}

          {mode === "in" && (
            <div className="flex justify-end">
              <button type="button" onClick={forgot} className="text-[12px] font-semibold text-accent">Forgot Password?</button>
            </div>
          )}

          {error && <p role="alert" className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-[12.5px] text-[#d70015]">{error}</p>}
          {note && <p className="rounded-xl bg-[#34c759]/12 px-3 py-2 text-[12.5px] text-[#1f8a3b]">{note}</p>}

          <Button type="submit" disabled={busy} variant="ghost" className="press liquid h-12 w-full rounded-full bg-accent text-surface hover:bg-accent/90">
            {busy && <LoaderCircle className="animate-spin" />}{busy ? "Please wait…" : mode === "in" ? "Sign In" : "Create Account"}
          </Button>
        </form>

        <div className="my-4 flex items-center gap-3 text-[11.5px] text-label3">
          <span className="h-px flex-1 bg-sep" /> OR <span className="h-px flex-1 bg-sep" />
        </div>

        <button type="button" onClick={google} className="press flex h-12 w-full items-center justify-center gap-2 rounded-full border border-sep bg-surface text-[14px] font-semibold hover:bg-fill">
          <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2 0 24 0 14.6 0 6.4 5.4 2.5 13.2l7.8 6.1C12.2 13.2 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-17.5z"/><path fill="#FBBC05" d="M10.3 28.7A14.6 14.6 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.5 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.6-5.9l-7.6-5.9c-2 1.4-4.7 2.4-8 2.4-6.4 0-11.8-3.7-13.7-9.1l-7.8 6.1C6.4 42.6 14.6 48 24 48z"/></svg>
          Continue with Google
        </button>

        {mode === "up" && <p className="mt-4 text-center text-[11px] leading-relaxed text-label3">By signing up, you agree to our Terms and Privacy Policy.</p>}

        <p className="mt-4 text-center text-[13px] text-label2">
          {mode === "in" ? "Don't have an account? " : "Already have an account? "}
          <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); setNote(""); }} className="font-semibold text-accent">
            {mode === "in" ? "Sign Up" : "Sign In"}
          </button>
        </p>
      </section>
    </main>
  );
}
