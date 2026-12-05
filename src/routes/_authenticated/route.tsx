import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { sessionUser } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const user = await sessionUser();
    if (!user) throw redirect({ to: "/auth", replace: true });
    return { user };
  },
  component: Outlet,
});
