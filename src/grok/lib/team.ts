// @ts-nocheck
/**
 * Real-time people & access for the workspace.
 *
 * One tiny store polls /api/members every few seconds, so adding a teammate on
 * one device shows up on every other device without a refresh. The same store
 * answers "what may this person see", which the sidebar and sections use.
 */
import { useEffect, useState } from "react";

export type Member = {
  id: number;
  owner_email: string;
  member_email: string;
  name: string | null;
  role: string;
  areas: string[];
  device_access: boolean;
  display_control: boolean;
  status: string;
  updated_at: string;
};

export const ALL_AREAS = [
  "agents", "build", "repos", "skills", "drive", "browser", "remote", "brain",
  "automations", "routines", "connections", "settings",
];

const PREVIEW_KEY = "vh.team.preview.v1";

type State = {
  me: { email: string; name: string } | null;
  team: Member[];
  shared: Member[];
  loading: boolean;
  at: string;
};

let state: State = { me: null, team: [], shared: [], loading: true, at: "" };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function teamState() { return state; }

export function subscribeTeam(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function refreshTeam() {
  try {
    const r = await fetch("/api/members", { headers: { "content-type": "application/json" } });
    const d = await r.json();
    if (d?.ok) {
      state = { me: d.me ?? null, team: d.team ?? [], shared: d.shared ?? [], loading: false, at: d.at ?? new Date().toISOString() };
    } else state = { ...state, loading: false };
  } catch { state = { ...state, loading: false }; }
  emit();
}

let started = false;
export function startTeamSync() {
  if (started) return;
  started = true;
  void refreshTeam();
  if (typeof window !== "undefined") window.setInterval(() => void refreshTeam(), 4000);
}

async function post(body: Record<string, any>) {
  const r = await fetch("/api/members", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json();
  await refreshTeam();
  return d;
}

export const addMember = (email: string, name?: string, role = "co_admin") => post({ action: "add", email, name, role });
export const updateMember = (id: number, patch: Record<string, any>) => post({ action: "update", id, ...patch });
export const removeMember = (id: number) => post({ action: "remove", id });

/** Preview mode: an owner can look at the workspace exactly as a teammate sees it. */
export function previewEmail(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(PREVIEW_KEY);
}
export function setPreviewEmail(email: string | null) {
  if (typeof localStorage === "undefined") return;
  if (email) localStorage.setItem(PREVIEW_KEY, email);
  else localStorage.removeItem(PREVIEW_KEY);
  emit();
}

/** The membership that governs what the current viewer may see, if any. */
export function activeMembership(): { member: Member; owner: string } | null {
  const preview = previewEmail();
  if (preview) {
    const m = state.team.find((t) => t.member_email === preview);
    if (m) return { member: m, owner: m.owner_email };
  }
  const me = state.me?.email;
  if (!me) return null;
  const s = state.shared.find((t) => t.member_email === me && t.status === "active");
  return s ? { member: s, owner: s.owner_email } : null;
}

/** Areas the viewer may see, or null when the viewer owns the workspace. */
export function allowedAreas(): string[] | null {
  const a = activeMembership();
  if (!a) return null;
  const areas = Array.isArray(a.member.areas) ? a.member.areas : [];
  if (a.member.role === "co_admin" && !areas.length) return ALL_AREAS;
  return areas;
}

export function useTeam() {
  const [, bump] = useState(0);
  useEffect(() => subscribeTeam(() => bump((n) => n + 1)), []);
  useEffect(() => { startTeamSync(); }, []);
  return state;
}
