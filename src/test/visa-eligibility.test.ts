import { describe, expect, it } from "vitest";
import { assessAustralia, resolvePassport } from "../grok/lib/visa/eligibility";
import { isStale, SOURCES } from "../grok/lib/visa/sources";

describe("Australia nationality routing", () => {
  it("routes a Netherlands passport to subclass 651 eVisitor", () => {
    const r = assessAustralia("Netherlands");
    expect(r.subclass).toBe("651");
    expect(r.visaName).toContain("eVisitor");
    expect(r.mustBeOutsideAustralia).toBe(false);
    expect(r.sourceIds).toContain("au-evisitor-651");
  });

  it("routes a US passport to subclass 601 ETA through the official app", () => {
    const r = assessAustralia("United States");
    expect(r.subclass).toBe("601");
    expect(r.visaName).toContain("601");
    expect(r.channel.toLowerCase()).toContain("eta app");
    expect(r.howToApply.join(" ").toLowerCase()).toContain("official australian eta app");
  });

  it("routes a Bangladesh passport to subclass 600 Tourist stream, lodged outside Australia", () => {
    const r = assessAustralia("Bangladesh");
    expect(r.subclass).toBe("600");
    expect(r.visaName).toContain("600");
    expect(r.visaName.toLowerCase()).toContain("tourist");
    expect(r.mustBeOutsideAustralia).toBe(true);
  });

  it("never mixes the subclasses", () => {
    const nl = assessAustralia("Netherlands").subclass;
    const us = assessAustralia("United States").subclass;
    const bd = assessAustralia("Bangladesh").subclass;
    expect(new Set([nl, us, bd]).size).toBe(3);
  });

  it("does not resolve an unknown passport to a real subclass", () => {
    const r = assessAustralia("Kenya");
    expect(r.subclass).toBe("unknown");
    expect(r.visaName).toMatch(/no automatic route/i);
  });

  it("accepts country codes and mixed case", () => {
    expect(resolvePassport("nl").subclass).toBe("651");
    expect(resolvePassport("  BD ").subclass).toBe("600");
    expect(resolvePassport("usa").subclass).toBe("601");
  });

  it("states that it is not a guarantee", () => {
    expect(assessAustralia("Bangladesh").disclaimer).toMatch(/eligibility only/i);
    expect(assessAustralia("Bangladesh").disclaimer).toMatch(/decision/i);
  });

  it("gives every result at least one official source", () => {
    for (const p of ["Netherlands", "United States", "Bangladesh", "Kenya"]) {
      expect(assessAustralia(p).sourceIds.length).toBeGreaterThan(0);
    }
  });
});

describe("official sources", () => {
  it("are https government pages", () => {
    for (const s of SOURCES) {
      expect(s.url.startsWith("https://")).toBe(true);
      expect(s.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("go stale after the configured window", () => {
    const s = { ...SOURCES[0]!, checkedAt: "2026-01-01" };
    expect(isStale(s, 30, new Date("2026-11-24T00:00:00Z"))).toBe(true);
    expect(isStale({ ...s, checkedAt: "2026-11-20" }, 30, new Date("2026-11-24T00:00:00Z"))).toBe(false);
  });
});
