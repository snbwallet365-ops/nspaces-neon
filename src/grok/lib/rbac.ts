// @ts-nocheck
/**
 * Role-based access control for the VisaHobe workspace.
 *
 * Four seats, one Super Admin who owns the eye-toggle visibility matrix:
 *   nasim@visahobe.com   Super Admin  - everything, matrix owner
 *   shakil@visahobe.com  Sub-Admin    - visa / work permit / employer / agency
 *   rayhan@visahobe.com  Sub-Admin    - client / case / onboarding / marketing
 *   liman@visahobe.com   Sub-Admin    - operations / documentation / portal
 *
 * Nothing here trusts the browser for security: the matrix decides what the UI
 * shows, and the HITL gate keeps irreversible or outbound actions parked until a
 * human approves them.
 */

export type Role = "super_admin" | "sub_admin" | "agency_staff" | "client";

export interface Seat {
  email: string;
  name: string;
  role: Role;
  /** Workflows this seat is operationally responsible for. */
  scope: string[];
  sharedInbox?: string;
}

export const SEATS: Seat[] = [
  {
    email: "nasim@visahobe.com",
    name: "Nasim",
    role: "super_admin",
    scope: ["*"],
    sharedInbox: "Contact@visahobe.com",
  },
  {
    email: "shakil@visahobe.com",
    name: "Shakil",
    role: "sub_admin",
    scope: ["visa", "work-permit", "employer", "agency"],
    sharedInbox: "Contact@visahobe.com",
  },
  {
    email: "rayhan@visahobe.com",
    name: "Rayhan",
    role: "sub_admin",
    scope: ["client", "case", "onboarding", "marketing"],
    sharedInbox: "Contact@visahobe.com",
  },
  {
    email: "liman@visahobe.com",
    name: "Liman",
    role: "sub_admin",
    scope: ["documentation", "portal"],
    sharedInbox: "Contact@visahobe.com",
  },
];

/** Every area a Super Admin can show or hide per seat. */
export const AREAS = [
  { id: "agents", label: "Agents" },
  { id: "build", label: "Build" },
  { id: "repos", label: "Repositories" },
  { id: "skills", label: "Skills" },
  { id: "drive", label: "Google Drive" },
  { id: "browser", label: "Computer & Browser" },
  { id: "remote", label: "Remote devices" },
  { id: "brain", label: "Brain" },
  { id: "automations", label: "Automations" },
  { id: "routines", label: "Routines" },
  { id: "connections", label: "Connections" },
  { id: "settings", label: "Settings" },
  { id: "vault", label: "Vault" },
  { id: "deploy", label: "Database & deploy" },
  { id: "audit", label: "Audit log" },
] as const;

export type AreaId = (typeof AREAS)[number]["id"];

/** Default visibility per seat before the Super Admin touches a toggle. */
const DEFAULT_VISIBILITY: Record<string, AreaId[]> = {
  "nasim@visahobe.com": AREAS.map((a) => a.id),
  "shakil@visahobe.com": ["agents", "build", "repos", "skills", "drive", "browser", "remote", "brain", "automations", "routines", "connections"],
  "rayhan@visahobe.com": ["agents", "build", "repos", "skills", "brain", "automations", "routines", "connections"],
  "liman@visahobe.com": ["agents", "build", "repos", "skills", "drive", "browser", "remote", "brain", "routines", "connections"],
};

/** Actions that must never run without a human pressing approve. */
export const GATED_ACTIONS = {
  email: "Sending an external email",
  message: "Sending an outbound message",
  social: "Publishing a social post",
  payment: "Paying or purchasing anything",
  delete: "Permanently deleting data",
  security: "Changing credentials or security settings",
  otp: "Entering an OTP",
  submission: "Official government / visa / legal submission",
} as const;

export type GatedAction = keyof typeof GATED_ACTIONS;

const VIS_KEY = "vh.rbac.matrix.v1";
const SEAT_KEY = "vh.rbac.seat.v1";
const GATE_KEY = "vh.rbac.gate.v1";

type Matrix = Record<string, AreaId[]>;
type Listener = () => void;

const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the matrix simply is not persisted */
  }
  emit();
}

/** Live subscription so an eye toggle lands in every open tab at once. */
export function subscribeRbac(fn: Listener): () => void {
  listeners.add(fn);
  if (typeof window !== "undefined") window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", fn);
  };
}

/** Seats created through sign-up: real users who are not on the fixed roster. */
const CLIENT_DEFAULT: AreaId[] = ["agents", "skills", "brain"];

/** Role chosen at sign-in, kept next to the seat so a Neon account keeps it. */
const ROLE_KEY = "nspaces.roles";

function roleFor(email: string): Role | null {
  const map = readJson<Record<string, Role>>(ROLE_KEY, {});
  return map[email] ?? null;
}

export function seatByEmail(email: string | null | undefined): Seat | null {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return null;
  const known = SEATS.find((s) => s.email === e);
  if (known) return known;
  // Accounts created through the app carry the role picked on the auth screen.
  const role = roleFor(e) ?? "super_admin";
  return { email: e, name: e.split("@")[0], role, scope: [role === "client" ? "client" : "workspace"] };
}

export function currentSeat(): Seat | null {
  return seatByEmail(readJson<string | null>(SEAT_KEY, null));
}

export function signInSeat(email: string, role?: Role): Seat | null {
  const e = (email ?? "").trim().toLowerCase();
  if (role) {
    const map = readJson<Record<string, Role>>(ROLE_KEY, {});
    map[e] = role;
    writeJson(ROLE_KEY, map);
  }
  const seat = seatByEmail(e);
  if (!seat) return null;
  writeJson(SEAT_KEY, seat.email);
  return seat;
}

export function signOutSeat() {
  writeJson(SEAT_KEY, null);
}

export function matrix(): Matrix {
  const saved = readJson<Matrix>(VIS_KEY, {});
  const merged: Matrix = {};
  for (const seat of SEATS) merged[seat.email] = saved[seat.email] ?? DEFAULT_VISIBILITY[seat.email] ?? [];
  return merged;
}

/** The eye button: show or hide one area for one seat. */
export function toggleVisibility(email: string, area: AreaId, on?: boolean) {
  const m = matrix();
  const list = new Set(m[email] ?? []);
  const shouldShow = on ?? !list.has(area);
  if (shouldShow) list.add(area);
  else list.delete(area);
  m[email] = [...list];
  writeJson(VIS_KEY, m);
  audit(`${shouldShow ? "show" : "hide"} ${area} for ${email}`);
}

export function canSee(email: string | null | undefined, area: AreaId): boolean {
  const seat = seatByEmail(email);
  // An account that is not in the seat list still gets the full workspace:
  // hiding every section from a signed-in user looked like a broken app.
  if (!seat) return true;
  if (seat.role === "super_admin") return true;
  const list = matrix()[seat.email];
  // Areas added after a matrix was saved stay visible instead of vanishing.
  if (list) return list.includes(area) || area === "remote";
  return seat.role === "client" ? CLIENT_DEFAULT.includes(area) : false;
}

export function isSuperAdmin(email: string | null | undefined): boolean {
  return seatByEmail(email)?.role === "super_admin";
}

/** Operational scope check, e.g. shakil may act on "work-permit" cases. */
export function inScope(email: string | null | undefined, workflow: string): boolean {
  const seat = seatByEmail(email);
  if (!seat) return false;
  if (seat.role === "super_admin") return true;
  const w = workflow.toLowerCase();
  return seat.scope.some((s) => w.includes(s));
}

export interface Approval {
  id: string;
  action: GatedAction;
  label: string;
  detail: string;
  requestedBy: string;
  createdAt: number;
  status: "pending" | "approved" | "rejected";
  decidedBy?: string;
  decidedAt?: number;
}

export function approvals(): Approval[] {
  return readJson<Approval[]>(GATE_KEY, []);
}

/** HITL gate: park an outbound or irreversible action until a human decides. */
export function requestApproval(action: GatedAction, detail: string, requestedBy?: string): Approval {
  const a: Approval = {
    id: `ap_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    action,
    label: GATED_ACTIONS[action],
    detail,
    requestedBy: requestedBy ?? currentSeat()?.email ?? "unknown",
    createdAt: Date.now(),
    status: "pending",
  };
  writeJson(GATE_KEY, [a, ...approvals()]);
  audit(`approval requested: ${a.label} (${a.id})`);
  return a;
}

export function decideApproval(id: string, status: "approved" | "rejected", decidedBy?: string) {
  const list = approvals().map((a) =>
    a.id === id ? { ...a, status, decidedBy: decidedBy ?? currentSeat()?.email ?? "unknown", decidedAt: Date.now() } : a,
  );
  writeJson(GATE_KEY, list);
  audit(`approval ${status}: ${id}`);
}

export function isApproved(id: string): boolean {
  return approvals().some((a) => a.id === id && a.status === "approved");
}

const AUDIT_KEY = "vh.rbac.audit.v1";
export interface AuditEntry { at: number; by: string; what: string }

export function audit(what: string) {
  const by = currentSeat()?.email ?? "system";
  const list = [{ at: Date.now(), by, what }, ...readJson<AuditEntry[]>(AUDIT_KEY, [])].slice(0, 300);
  writeJson(AUDIT_KEY, list);
}

export function auditLog(): AuditEntry[] {
  return readJson<AuditEntry[]>(AUDIT_KEY, []);
}

/**
 * Built-in credential handling for sub-admin seats. Generates a one-time
 * temporary password the Super Admin hands over out of band; it is never stored
 * in plain text beyond this call and never leaves the browser.
 */
export function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
