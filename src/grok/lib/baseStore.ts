/**
 * Permanent base for the Cloudflare deployment.
 *
 * Reports and comments live in a Cloudflare KV namespace bound as `COARENA_BASE`.
 * KV is durable and account scoped, so a ticket raised on a phone is still there
 * after a redeploy, on any device.
 *
 * The binding is read from `globalThis.__env__`, which Nitro's Cloudflare preset
 * fills on every request. When the app runs anywhere else (Vite preview, tests),
 * there is no binding and callers fall back to the device store.
 */

export interface BaseRecord {
  id: string;
  kind: "report" | "comment";
  target?: string | undefined;
  created_at: string;
  author?: string | undefined;
  [k: string]: unknown;
}

interface KV {
  get(key: string, type?: "json" | "text"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  list(opts?: { prefix?: string; limit?: number }): Promise<{ keys: { name: string }[] }>;
}

function kv(): KV | null {
  const env = (globalThis as unknown as { __env__?: Record<string, unknown> }).__env__;
  const binding = env?.["COARENA_BASE"];
  return binding && typeof (binding as KV).get === "function" ? (binding as KV) : null;
}

export const baseReady = (): boolean => kv() !== null;

/** Prefix keeps the two kinds apart in one namespace. */
const keyFor = (r: BaseRecord) => `${r.kind}:${r.id}`;

export async function putRecord(record: BaseRecord): Promise<boolean> {
  const store = kv();
  if (!store) return false;
  await store.put(keyFor(record), JSON.stringify(record));
  return true;
}

export async function getRecord(kind: BaseRecord["kind"], id: string): Promise<BaseRecord | null> {
  const store = kv();
  if (!store) return null;
  const raw = await store.get(`${kind}:${id}`, "text");
  return typeof raw === "string" ? (JSON.parse(raw) as BaseRecord) : null;
}

/** Newest first, capped so one huge list cannot stall a request. */
export async function listRecords(kind: BaseRecord["kind"], limit = 200): Promise<BaseRecord[]> {
  const store = kv();
  if (!store) return [];
  const { keys } = await store.list({ prefix: `${kind}:`, limit });
  const rows = await Promise.all(keys.map((k) => store.get(k.name, "text")));
  return rows
    .map((raw) => (typeof raw === "string" ? (JSON.parse(raw) as BaseRecord) : null))
    .filter((r): r is BaseRecord => !!r)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function listComments(target: string, limit = 200): Promise<BaseRecord[]> {
  const all = await listRecords("comment", limit);
  return all.filter((c) => c.target === target).sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
}

/** Short, human-readable, and hard to guess: RPT-7F3K9Q. */
export function newId(prefix: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-${out}`;
}
