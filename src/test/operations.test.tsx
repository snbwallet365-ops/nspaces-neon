import { describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import OperationsView from "@/grok/components/OperationsView";
import { COUNTRY_WORKFLOWS, checklistText, readiness } from "@/grok/lib/workflows";
import { DEFAULT_ROUTINES, isDue, nextRun, redact, runRoutine } from "@/grok/lib/routines";
import { filterFiles, type LibraryFile } from "@/grok/lib/library";
import { advance, mockExecutor, newSession, takeover, type RunnerSession } from "@/grok/lib/browserRunner";

describe("country workflows", () => {
  it("covers the ten supplied destinations with steps and documents", () => {
    expect(COUNTRY_WORKFLOWS.length).toBe(10);
    for (const w of COUNTRY_WORKFLOWS) {
      expect(w.steps.length).toBeGreaterThan(2);
      expect(w.documents.length).toBeGreaterThan(2);
      expect(w.commonMistakes.length).toBeGreaterThan(0);
    }
  });

  it("tracks readiness and always attaches the disclaimer", () => {
    const au = COUNTRY_WORKFLOWS.find((w) => w.id === "au-651")!;
    expect(readiness(au, ["Passport photo page"]).ready).toBe(1);
    expect(checklistText(au)).toContain("not an official government publication");
  });
});

describe("routines", () => {
  it("computes the next Dhaka run and respects the cadence", () => {
    const r = DEFAULT_ROUTINES.find((x) => x.id === "daily-lead-status")!;
    expect(nextRun(r, new Date("2026-11-28T00:00:00Z")).toISOString()).toContain("T03:00");
    expect(isDue(r, new Date("2026-11-28T03:00:00Z"))).toBe(true);
    expect(isDue(r, new Date("2026-11-28T03:01:00Z"))).toBe(false);
  });

  it("emits an honest quiet line when there is nothing to report", () => {
    const r = DEFAULT_ROUTINES[0]!;
    const out = runRoutine(r, { cases: [] });
    expect(out.quiet).toBe(true);
    expect(out.lines.join(" ")).toContain("Active cases found: 0");
  });

  it("flags stale cases and redacts shared digests", () => {
    const r = DEFAULT_ROUTINES.find((x) => x.id === "weekly-build-digest")!;
    const out = runRoutine(r, { cases: [{ id: "VH-1", client: "A", country: "AU", stage: "Application In Progress", daysWithoutMovement: 9 }] });
    expect(out.staleCases).toHaveLength(1);
    expect(redact("code 123456 is your otp")).not.toContain("123456");
  });
});

describe("library", () => {
  const files: LibraryFile[] = [
    { id: "1", name: "AEWV guide.pdf", type: "pdf", sizeBytes: 2048, source: "upload", collection: "Visa Forms & Guides", tags: ["aewv"], createdAt: new Date().toISOString() },
    { id: "2", name: "notes.md", type: "md", sizeBytes: 512, source: "generated", collection: null, tags: [], createdAt: new Date(Date.now() - 30 * 86400000).toISOString() },
  ];
  it("searches and filters by collection", () => {
    expect(filterFiles(files, { query: "aewv" })).toHaveLength(1);
    expect(filterFiles(files, { collection: "Uncategorized" })).toHaveLength(1);
  });
});

describe("browser runner", () => {
  it("stops at a human gate instead of pretending", async () => {
    let s: RunnerSession = newSession("AU 651", ["open portal", "verification code"]);
    const exec = mockExecutor(["s2"]);
    s = (await advance(s, exec)).session;
    expect(s.steps[0]!.state).toBe("done");
    s = (await advance(s, exec)).session;
    expect(s.status).toBe("needs-human");
    expect(takeover(s).status).toBe("running");
  });
});

describe("operations view", () => {
  it("renders the three tabs and a country list", () => {
    render(<OperationsView />);
    expect(screen.getByText("Country workflows")).toBeTruthy();
    expect(screen.getByText("Routines")).toBeTruthy();
    expect(screen.getByText("Browser runner")).toBeTruthy();
    expect(screen.getAllByText(/Australia/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Routines"));
    expect(screen.getByText(/Daily visa lead status/)).toBeTruthy();
  });
});
