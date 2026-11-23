import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Sign in · Coarena" },
    { name: "description", content: "Secure email and password access to your Coarena agent workspace." },
    { property: "og:title", content: "Sign in · Coarena" },
    { property: "og:description", content: "Sign in securely to your Coarena agent workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SignIn,
});

function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) { setError(authError.message); return; }
      setPassword("");
      await navigate({ to: "/", replace: true });
    } catch { setError("Could not sign in. Please check your connection and try again."); }
    finally { setBusy(false); }
  };
  return (
    <main className="app-bg flex h-dvh items-center justify-center overflow-y-auto px-5 py-8 text-label">
      <section className="lg-card fade-up w-full max-w-sm rounded-[26px] p-7" aria-labelledby="sign-in-title">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-fill text-accent"><LockKeyhole size={24} /></div>
        <h1 id="sign-in-title" className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-label2">Coarena workspace</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <label className="block text-sm font-medium">Email
            <input type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-sep bg-surface px-3 text-base outline-none focus:border-accent" />
          </label>
          <label className="block text-sm font-medium" htmlFor="password">Password</label>
          <div className="relative !mt-2">
            <input id="password" type={visible ? "text" : "password"} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 w-full rounded-xl border border-sep bg-surface pl-3 pr-12 text-base outline-none focus:border-accent" />
            <Button type="button" variant="ghost" size="icon" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)} className="absolute right-1.5 top-1.5 text-label2 hover:bg-fill">{visible ? <EyeOff /> : <Eye />}</Button>
          </div>
          {error && <p role="alert" className="text-sm text-label">{error}</p>}
          <Button type="submit" disabled={busy} variant="ghost" className="press liquid h-12 w-full rounded-full bg-accent text-surface hover:bg-accent/90">{busy && <LoaderCircle className="animate-spin" />}{busy ? "Signing in…" : "Sign in"}</Button>
        </form>
      </section>
    </main>
  );
}