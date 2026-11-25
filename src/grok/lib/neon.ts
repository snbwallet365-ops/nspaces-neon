/**
 * Neon Postgres access from the edge.
 *
 * Uses Neon's SQL-over-HTTP endpoint, so the same code runs in a Cloudflare
 * Worker and in Node without a socket pool. The connection string is a worker
 * secret (`NEON_DATABASE_URL`) and never reaches the browser.
 *
 * Neon is the primary permanent base; the KV namespace stays as a fallback so a
 * ticket is never lost if Neon is unreachable.
 */

interface SqlResponse {
  rows: Record<string, unknown>[];
  rowCount: number | null;
}

function connectionString(): string | null {
  const env = (globalThis as unknown as { __env__?: Record<string, unknown> }).__env__;
  const fromBinding = env?.["NEON_DATABASE_URL"];
  const fromProcess = typeof process !== "undefined" ? process.env["NEON_DATABASE_URL"] : undefined;
  const url = String(fromBinding ?? fromProcess ?? "").trim();
  return url || null;
}

export const neonReady = (): boolean => connectionString() !== null;

/** Run one parameterised statement. Values are passed, never interpolated. */
export async function sql<T = Record<string, unknown>>(
  query: string,
  params: unknown[] = []
): Promise<{ ok: boolean; rows: T[]; error?: string }> {
  const conn = connectionString();
  if (!conn) return { ok: false, rows: [], error: "NEON_DATABASE_URL is not configured" };

  const host = /@([^/]+)\//.exec(conn)?.[1];
  if (!host) return { ok: false, rows: [], error: "Malformed connection string" };

  try {
    const res = await fetch(`https://${host}/sql`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Neon-Connection-String": conn },
      body: JSON.stringify({ query, params }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return { ok: false, rows: [], error: `Neon ${res.status}: ${detail.slice(0, 200)}` };
    }
    const data = (await res.json()) as SqlResponse;
    return { ok: true, rows: (data.rows ?? []) as T[] };
  } catch (e) {
    return { ok: false, rows: [], error: e instanceof Error ? e.message : "Neon request failed" };
  }
}

/** Small readiness probe used by the status page. */
export async function neonPing(): Promise<{ ok: boolean; reports?: number; comments?: number; error?: string | undefined }> {
  const r = await sql<{ reports: number; comments: number }>(
    "select (select count(*) from problem_reports)::int as reports, (select count(*) from comments)::int as comments"
  );
  if (!r.ok) return { ok: false, error: r.error ?? 'Neon query failed' };
  const row = r.rows[0];
  return { ok: true, reports: row?.reports ?? 0, comments: row?.comments ?? 0 };
}
