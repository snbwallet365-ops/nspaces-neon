import { beforeEach, describe, expect, it } from "vitest";
import { addComment, fileReport, listComments, listReports, reportId, updateReport } from "../grok/lib/reports";

const store: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    },
  });
});

describe("problem reports", () => {
  it("issues a readable ticket number", () => {
    expect(reportId()).toMatch(/^RPT-[A-Z0-9]{8}$/);
  });

  it("files a report locally with an open status and keeps it", async () => {
    const r = await fileReport({ kind: "bug", title: "Sidebar jumps", detail: "It closes on its own.", area: "workspace" });
    expect(r.status).toBe("open");
    expect(listReports()[0]?.id).toBe(r.id);
  });

  it("moves a report through the workflow", async () => {
    const r = await fileReport({ kind: "complaint", title: "Late reply", detail: "No answer for a week." });
    await updateReport(r.id, "in_review");
    expect(listReports().find((x) => x.id === r.id)?.status).toBe("in_review");
  });

  it("keeps comments per target and in order", async () => {
    await addComment("case:abc", "First");
    await addComment("case:abc", "Second");
    await addComment("case:xyz", "Other case");
    const rows = listComments("case:abc");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.body).toBe("Second");
    expect(listComments("case:xyz")).toHaveLength(1);
  });

  it("ignores an empty comment body", async () => {
    await addComment("case:abc", "   ");
    expect(listComments("case:abc")).toHaveLength(0);
  });
});
