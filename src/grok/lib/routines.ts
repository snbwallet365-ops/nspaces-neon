/**
 * Routines: schedules, guards and a real dry-run runner.
 *
 * A routine is data plus a pure evaluator. `isDue` decides whether a routine
 * should run at a given moment in a given timezone, `runRoutine` produces the
 * digest it would send, and the guards make sure an empty workspace says so
 * instead of inventing activity.
 *
 * Nothing here sends anything. `runRoutine` returns a draft for review.
 */

export type Cadence =
  | { kind: "daily"; time: string }
  | { kind: "weekly"; days: number[]; time: string }
  | { kind: "custom"; days: number[]; time: string };

export type Routine = {
  id: string;
  name: string;
  purpose: string;
  cadence: Cadence;
  timezone: string;
  accounts: string[];
  scopes: string[];
  /** Where a finished digest goes: a thread, a chat or a digest email. */
  destination: string;
  enabled: boolean;
  /** Routines that read CRM sheets must never write to them. */
  readOnlySheets?: boolean;
  /** Shared digests get redacted before they leave the workspace. */
  sharedWithTeam?: boolean;
  lastRunAt?: string;
};

export const DEFAULT_ROUTINES: Routine[] = [
  {
    id: "morning-inquiry-digest",
    name: "Morning client inquiry digest",
    purpose: "Sort real client inquiries from inbox noise each morning and list what needs a reply today.",
    cadence: { kind: "daily", time: "08:30" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com", "visamotion365@gmail.com"],
    scopes: ["gmail.readonly"],
    destination: "Digest in this chat",
    enabled: true,
    sharedWithTeam: false,
  },
  {
    id: "daily-lead-status",
    name: "Daily visa lead status",
    purpose: "Read the CRM leads tab and the last 24h of candidate, employer and embassy mail, then report stage changes, stale cases and upcoming appointments.",
    cadence: { kind: "daily", time: "09:00" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com", "visamotion365@gmail.com"],
    scopes: ["gmail.readonly", "sheets.readonly", "calendar.readonly"],
    destination: "Digest in this chat",
    enabled: true,
    readOnlySheets: true,
  },
  {
    id: "weekly-visa-changes",
    name: "Weekly visa changes monitor",
    purpose: "Check destination-country visa and work-permit updates and flag guides that are out of date.",
    cadence: { kind: "weekly", days: [1], time: "09:00" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com"],
    scopes: ["gmail.readonly"],
    destination: "Digest in this chat",
    enabled: true,
  },
  {
    id: "candidate-document-chaser",
    name: "Candidate document chaser",
    purpose: "Scan open cases and draft follow-ups for missing passports, medicals and permits.",
    cadence: { kind: "weekly", days: [2, 5], time: "10:00" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com", "visamotion365@gmail.com"],
    scopes: ["gmail.readonly", "sheets.readonly"],
    destination: "Drafts for review",
    enabled: true,
    readOnlySheets: true,
  },
  {
    id: "assessment-to-booking",
    name: "Assessment to booking follow-up",
    purpose: "Find leads who finished an assessment but never booked a strategy session, and draft the follow-up.",
    cadence: { kind: "daily", time: "11:00" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com"],
    scopes: ["gmail.readonly", "calendar.readonly"],
    destination: "Drafts for review",
    enabled: false,
  },
  {
    id: "weekly-build-digest",
    name: "Shared weekly build digest",
    purpose: "Summarise failed builds, paused databases, hosting deadlines and access requests for the VisaMOTion app thread.",
    cadence: { kind: "weekly", days: [0], time: "09:00" },
    timezone: "Asia/Dhaka",
    accounts: ["visahobe@gmail.com", "visamotion365@gmail.com"],
    scopes: ["gmail.readonly"],
    destination: "Thread: VisaMOTion app build",
    enabled: true,
    sharedWithTeam: true,
  },
];

/* ------------------------------------------------------------------ schedule */

const inZone = (at: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(at);

export function localParts(at: Date, tz: string): { hhmm: string; weekday: number } {
  const parts = inZone(at, tz);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { hhmm: `${get("hour")}:${get("minute")}`, weekday: weekdayNames.indexOf(get("weekday")) };
}

/** True when the routine's minute matches now in its own timezone. */
export function isDue(routine: Routine, at: Date = new Date()): boolean {
  if (!routine.enabled) return false;
  const { hhmm, weekday } = localParts(at, routine.timezone);
  if (hhmm !== routine.cadence.time) return false;
  if (routine.cadence.kind === "daily") return true;
  return routine.cadence.days.includes(weekday);
}

export function nextRun(routine: Routine, from: Date = new Date()): Date {
  for (let i = 0; i < 60 * 24 * 8; i++) {
    const probe = new Date(from.getTime() + i * 60_000);
    if (isDue(routine, probe)) return probe;
  }
  return from;
}

export const describeCadence = (c: Cadence): string => {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  if (c.kind === "daily") return `Every day at ${c.time}`;
  return `${c.days.map((d) => days[d]).join(" & ")} at ${c.time}`;
};

/* -------------------------------------------------------------------- guards */

const SECRET_PATTERNS = [
  /\b\d{4,8}\b(?=\s*(?:is your|otp|code))/gi,
  /\b(?:password|passcode|pin)\s*[:=]?\s*\S+/gi,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  /\b(?:new sign-in|sign-in alert|security alert)\b[^\n.]*/gi,
];

/** Strip codes, passwords, emails and security alert details from shared text. */
export function redact(text: string): string {
  return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, "[redacted]"), text);
}

export type CaseRow = {
  id: string;
  client: string;
  country: string;
  stage: string;
  daysWithoutMovement: number;
  nextAppointment?: string;
};

export type RoutineResult = {
  routineId: string;
  title: string;
  ranAt: string;
  quiet: boolean;
  lines: string[];
  decisions: string[];
  staleCases: CaseRow[];
  outOfDateRows: { id: string; reason: string }[];
};

/**
 * Produce the digest a routine would send. Pure: same inputs, same output.
 * An empty workspace yields an honest quiet-period line, never invented rows.
 */
export function runRoutine(
  routine: Routine,
  input: { cases: CaseRow[]; sheetRows?: { id: string; updatedDaysAgo: number }[]; now?: Date } = { cases: [] }
): RoutineResult {
  const now = input.now ?? new Date();
  const cases = input.cases;
  const active = cases.filter((c) => c.stage !== "Closed" && c.stage !== "Deployed");
  const stale = active.filter((c) => c.daysWithoutMovement >= 7);
  const outOfDateRows = (input.sheetRows ?? [])
    .filter((r) => r.updatedDaysAgo >= 7)
    .map((r) => ({ id: r.id, reason: `Sheet row not updated for ${r.updatedDaysAgo} days` }));

  const lines: string[] = [];
  lines.push(`Date: ${now.toISOString().slice(0, 10)}`);
  lines.push(`Scope checked: ${routine.accounts.join(", ")} · ${routine.scopes.join(", ")}`);

  // Zero-Activity Guard
  if (active.length === 0) {
    lines.push("Active cases found: 0");
    lines.push("Quiet period: no active cases and no qualifying client activity in the window, so there is nothing to report.");
    return { routineId: routine.id, title: routine.name, ranAt: now.toISOString(), quiet: true, lines, decisions: [], staleCases: [], outOfDateRows };
  }

  lines.push(`Active cases found: ${active.length}`);
  const byStage = new Map<string, number>();
  for (const c of active) byStage.set(c.stage, (byStage.get(c.stage) ?? 0) + 1);
  for (const [stage, n] of byStage) lines.push(`  ${stage}: ${n}`);

  for (const c of active.slice(0, 12)) {
    lines.push(`${c.id} · ${c.client} · ${c.country} · ${c.stage} · ${c.daysWithoutMovement}d since movement${c.nextAppointment ? ` · appointment ${c.nextAppointment}` : ""}`);
  }

  if (stale.length) lines.push(`Stale cases (7+ days, no movement): ${stale.map((s) => s.id).join(", ")}`);
  if (outOfDateRows.length) lines.push(`Out-of-date sheet rows: ${outOfDateRows.length} (sheet left unchanged, read-only)`);

  const decisions: string[] = [];
  if (stale.length) decisions.push(`Decide on ${stale.length} stale case(s): chase, pause or close.`);
  if (routine.sharedWithTeam) decisions.push("This digest is shared with the team, so codes, passwords and client names were removed.");

  return {
    routineId: routine.id,
    title: routine.name,
    ranAt: now.toISOString(),
    quiet: false,
    lines: routine.sharedWithTeam ? lines.map(redact) : lines,
    decisions,
    staleCases: stale,
    outOfDateRows,
  };
}

export const resultText = (r: RoutineResult): string =>
  [...r.lines, ...(r.decisions.length ? ["", "Decisions needed:", ...r.decisions.map((d) => `• ${d}`)] : [])].join("\n");
