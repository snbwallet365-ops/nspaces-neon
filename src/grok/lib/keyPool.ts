// @ts-nocheck
/**
 * Coarena key pool with automatic failover.
 *
 * Every configured key is merged into one ordered pool:
 *   COARENA_API_KEY, COARENA_API_KEY_2, COARENA_API_KEY_3, …
 *   OPENAI_API_KEY, OPENAI_API_KEY_2, …   (same Coarena-compatible endpoint)
 *
 * When a key is rejected or out of quota the next one is used automatically, and
 * the failed key rests for a cooldown before it is tried again. Keys never leave
 * the server: callers only learn a slot index, never a value.
 */

const COOLDOWN_MS = 5 * 60 * 1000;

interface Slot {
  id: string;
  key: string;
  cooldownUntil: number;
  failures: number;
  lastStatus: number | null;
}

function collect(): Slot[] {
  const env = (typeof process !== "undefined" && process.env) || {};
  const names: string[] = [];
  for (const base of ["COARENA_API_KEY", "OPENAI_API_KEY"]) {
    if (env[base]) names.push(base);
    for (let i = 2; i <= 9; i++) {
      if (env[`${base}_${i}`]) names.push(`${base}_${i}`);
    }
  }
  const seen = new Set<string>();
  const slots: Slot[] = [];
  for (const name of names) {
    const key = String(env[name] || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    slots.push({ id: name, key, cooldownUntil: 0, failures: 0, lastStatus: null });
  }
  return slots;
}

let pool: Slot[] = collect();

export function poolSize(): number {
  return pool.length;
}

/** Public, safe description of the pool — never includes key material. */
export function poolStatus() {
  return pool.map((s, i) => ({
    slot: i + 1,
    source: s.id,
    prefix: `${s.key.slice(0, 4)}…`,
    available: s.cooldownUntil <= Date.now(),
    retryInSec: s.cooldownUntil > Date.now() ? Math.ceil((s.cooldownUntil - Date.now()) / 1000) : 0,
    failures: s.failures,
    lastStatus: s.lastStatus,
  }));
}

/** Ordered candidates: healthy keys first, resting keys last. */
export function candidates(): Slot[] {
  const now = Date.now();
  return [...pool.filter((s) => s.cooldownUntil <= now), ...pool.filter((s) => s.cooldownUntil > now)];
}

function rest(slot: Slot, status: number) {
  slot.failures += 1;
  slot.lastStatus = status;
  // a hard rejection rests longer than a rate limit
  const wait = status === 429 ? COOLDOWN_MS : COOLDOWN_MS * 2;
  slot.cooldownUntil = Date.now() + wait;
}

function reward(slot: Slot, status: number) {
  slot.failures = 0;
  slot.lastStatus = status;
  slot.cooldownUntil = 0;
}

export interface AttemptResult<T> {
  ok: boolean;
  value?: T;
  slot?: number;
  status?: number;
  error?: string;
  tried: number;
}

/**
 * Run `fn` with each key until one succeeds.
 * `fn` must return the raw fetch Response so quota/credential errors can be read.
 */
export async function withKey<T>(
  fn: (key: string) => Promise<Response>,
  parse: (res: Response) => Promise<T>
): Promise<AttemptResult<T>> {
  const list = candidates();
  let tried = 0;
  let lastStatus = 0;
  let lastError = "";

  for (const slot of list) {
    tried += 1;
    try {
      const res = await fn(slot.key);
      if (res.ok) {
        reward(slot, res.status);
        return { ok: true, value: await parse(res), slot: pool.indexOf(slot) + 1, status: res.status, tried };
      }
      lastStatus = res.status;
      if ([401, 402, 403, 429].includes(res.status)) {
        rest(slot, res.status);
        lastError = (await res.text().catch(() => "")).slice(0, 200) || `Key ${slot.id} rejected (${res.status})`;
        continue; // try the next key automatically
      }
      // other upstream errors are not the key's fault — surface them
      return { ok: false, status: res.status, error: (await res.text().catch(() => "")).slice(0, 200), tried };
    } catch (e: any) {
      lastError = e?.message ?? "network error";
      continue;
    }
  }

  return { ok: false, status: lastStatus, error: lastError || "Every Coarena key is resting — try again in a few minutes", tried };
}
