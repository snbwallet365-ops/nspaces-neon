import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

/** Neon-backed session: the cookie is httpOnly, so the client only asks the API who it is. */
export type Account = { id: string; email: string; name: string | null; role: string };

const api = async (action: string, payload: Record<string, unknown> = {}) => {
  const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
  return r.json();
};

export const sessionUser = async (): Promise<Account | null> => {
  try { const d = await api("session"); return d?.user ?? null; } catch { return null; }
};

const AuthContext = createContext<{ user: Account | null; loading: boolean; signOut: () => Promise<void> }>({
  user: null, loading: true, signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void sessionUser().then((u) => { if (active) { setUser(u); setLoading(false); } });
    return () => { active = false; };
  }, []);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await api("signout");
    setUser(null);
    await router.navigate({ to: "/auth", replace: true });
  };

  return <AuthContext.Provider value={{ user, loading, signOut }}>{children}</AuthContext.Provider>;
}

export const useAccount = () => useContext(AuthContext);
