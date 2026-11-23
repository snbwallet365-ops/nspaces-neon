import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser } } }));

import { Route } from "@/routes/_authenticated/route";

async function checkAccess() {
  const guard = Route.options.beforeLoad;
  if (typeof guard !== "function") throw new Error("Missing access guard");
  return guard({} as NonNullable<Parameters<typeof guard>[0]>);
}

describe("Email password workspace access", () => {
  beforeEach(() => getUser.mockReset());

  it("blocks access without a validated account", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(checkAccess()).rejects.toMatchObject({ options: { to: "/auth" } });
  });

  it("allows a validated account without any admin role", async () => {
    const user = { id: "applicant-id", app_metadata: {}, user_metadata: {} };
    getUser.mockResolvedValue({ data: { user }, error: null });
    await expect(checkAccess()).resolves.toEqual({ user });
  });

  it("blocks an account when authentication validation fails", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "stale-id" } }, error: new Error("Session expired") });
    await expect(checkAccess()).rejects.toMatchObject({ options: { to: "/auth" } });
  });
});