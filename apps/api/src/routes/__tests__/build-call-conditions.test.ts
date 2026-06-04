import { describe, it, expect } from "vitest";
import { buildCallConditions } from "../calls-conditions.js";

// buildCallConditions returns an array of drizzle SQL fragments. We assert on
// how many fragments each filter combination produces (the SQL objects
// themselves are opaque), which pins the filter→condition mapping.
describe("buildCallConditions", () => {
  it("returns no conditions for an empty query", () => {
    expect(buildCallConditions({})).toHaveLength(0);
  });

  it("adds one condition per scalar filter", () => {
    expect(buildCallConditions({ status: "completed" })).toHaveLength(1);
    expect(buildCallConditions({ direction: "incoming" })).toHaveLength(1);
    expect(buildCallConditions({ search: "067" })).toHaveLength(1);
  });

  it("treats a multi-value status as a single IN condition", () => {
    expect(buildCallConditions({ status: "completed,failed" })).toHaveLength(1);
  });

  it("adds two conditions for a date range and two for a score range", () => {
    expect(buildCallConditions({ dateFrom: "2026-06-01", dateTo: "2026-06-02" })).toHaveLength(2);
    expect(buildCallConditions({ scoreFrom: 10, scoreTo: 90 })).toHaveLength(2);
  });

  it("collapses managerId variants into one condition", () => {
    expect(buildCallConditions({ managerId: "abc" })).toHaveLength(1); // single id
    expect(buildCallConditions({ managerId: "abc,def" })).toHaveLength(1); // IN
    expect(buildCallConditions({ managerId: "__null__" })).toHaveLength(1); // unassigned
    expect(buildCallConditions({ managerId: "abc,__null__" })).toHaveLength(1); // OR(id, null)
  });

  it("ignores an empty managerId / status string", () => {
    expect(buildCallConditions({ managerId: "" })).toHaveLength(0);
    expect(buildCallConditions({ status: "" })).toHaveLength(0);
  });

  it("combines independent filters additively", () => {
    const c = buildCallConditions({ status: "completed", direction: "outgoing", search: "067" });
    expect(c).toHaveLength(3);
  });
});
