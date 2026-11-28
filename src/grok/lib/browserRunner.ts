/**
 * Realtime browser runner.
 *
 * A small, honest state machine for a step-by-step session: it tracks the step
 * log, the current action, a 30 minute session window, retries, and the human
 * takeover gate. It never claims a step succeeded on its own; a step is marked
 * done only when the executor reports it.
 *
 * The executor is injected, so the same controller drives a local mock, the
 * in-app preview or a connected browser worker without changing the UI.
 */

export type StepState = "pending" | "running" | "done" | "failed" | "skipped";

export type RunnerStep = {
  id: string;
  label: string;
  detail?: string;
  state: StepState;
  attempts: number;
  note?: string;
  at?: number;
};

export type RunnerStatus = "idle" | "running" | "paused" | "needs-human" | "done" | "cancelled";

export type RunnerSession = {
  id: string;
  target: string;
  status: RunnerStatus;
  steps: RunnerStep[];
  startedAt: number;
  sessionMinutes: number;
  /** Last frame description, e.g. "screenshot 1280x800". */
  frame?: string | undefined;
};

export const SESSION_MINUTES = 30;

export function newSession(target: string, labels: string[]): RunnerSession {
  return {
    id: `run-${Date.now().toString(36)}`,
    target,
    status: "idle",
    steps: labels.map((label, i) => ({ id: `s${i + 1}`, label, state: "pending", attempts: 0 })),
    startedAt: Date.now(),
    sessionMinutes: SESSION_MINUTES,
  };
}

export const expired = (s: RunnerSession) => Date.now() - s.startedAt > s.sessionMinutes * 60_000;

export const progress = (s: RunnerSession) => {
  const done = s.steps.filter((x) => x.state === "done").length;
  return { done, total: s.steps.length, pct: s.steps.length ? Math.round((done / s.steps.length) * 100) : 0 };
};

/** One executor contract for every backend. Return what actually happened. */
export type StepExecutor = (step: RunnerStep, session: RunnerSession) => Promise<{ ok: boolean; note?: string; needsHuman?: boolean; frame?: string }>;

export type RunnerEvent = { at: number; text: string };

/**
 * Advance the session by one step. Returns the next session plus a log line.
 * A step that needs a human stops the loop in `needs-human` instead of guessing.
 */
export async function advance(
  session: RunnerSession,
  executor: StepExecutor
): Promise<{ session: RunnerSession; event: RunnerEvent }> {
  if (expired(session)) {
    return { session: { ...session, status: "cancelled" }, event: { at: Date.now(), text: "Session window expired (30 min) — start a new run." } };
  }
  const idx = session.steps.findIndex((s) => s.state === "pending" || s.state === "failed");
  if (idx === -1) {
    return { session: { ...session, status: "done" }, event: { at: Date.now(), text: "All steps finished." } };
  }

  const current = session.steps[idx];
  if (!current) {
    return { session: { ...session, status: "done" }, event: { at: Date.now(), text: "All steps finished." } };
  }
  const step: RunnerStep = { ...current, state: "running", attempts: current.attempts + 1 };
  const running = { ...session, status: "running" as RunnerStatus, steps: session.steps.map((s, i) => (i === idx ? step : s)) };

  const result = await executor(step, running);
  const finished: RunnerStep = {
    ...step,
    state: result.ok ? "done" : "failed",
    ...(result.note ? { note: result.note } : {}),
    at: Date.now(),
  };
  const next: RunnerSession = {
    ...running,
    ...((result.frame ?? running.frame) ? { frame: result.frame ?? running.frame } : {}),
    status: result.needsHuman ? "needs-human" : result.ok ? "running" : "paused",
    steps: running.steps.map((s, i) => (i === idx ? finished : s)),
  };
  const event = {
    at: Date.now(),
    text: result.needsHuman
      ? `${step.label}: waiting for you to take control — ${result.note ?? "human step required"}`
      : `${step.label}: ${result.ok ? "done" : "failed"}${result.note ? ` — ${result.note}` : ""}`,
  };
  return { session: next, event };
}

/** Human took over: the step is recorded as done by the operator, not the bot. */
export function takeover(session: RunnerSession, note = "Completed by operator"): RunnerSession {
  return {
    ...session,
    status: "running",
    steps: session.steps.map((s) => (s.state === "running" ? { ...s, state: "done", note, at: Date.now() } : s)),
  };
}

export const cancel = (session: RunnerSession): RunnerSession => ({
  ...session,
  status: "cancelled",
  steps: session.steps.map((s) => (s.state === "running" ? { ...s, state: "skipped", note: "Cancelled" } : s)),
});

/**
 * A local executor for testing the runner without any external browser: it
 * walks the steps and pauses on the ones marked as a human gate.
 */
export const mockExecutor = (humanGates: string[] = []): StepExecutor => async (step) => {
  await new Promise((r) => setTimeout(r, 220));
  if (humanGates.includes(step.id)) {
    return { ok: false, needsHuman: true, note: "verification code or final approval", frame: "awaiting operator" };
  }
  return { ok: true, note: "step completed", frame: `preview after ${step.label}` };
};
