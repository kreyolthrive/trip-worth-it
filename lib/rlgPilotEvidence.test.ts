import { describe, expect, it } from "vitest";
import { summarizeQaPlacementEvidence, type PlacementEvidenceRow } from "./rlgPilotEvidence";

const row = (overrides: Partial<PlacementEvidenceRow> = {}): PlacementEvidenceRow => ({
  id: "e1",
  placement_id: "p1",
  assignment_id: "a1",
  driver_id: "d1",
  event_type: "raw_scan",
  is_qa: true,
  test_run_id: "qa-run",
  business_slug: null,
  occurred_at: "2026-12-22T10:00:00.000Z",
  ...overrides,
});

describe("isolated pilot placement evidence summary", () => {
  it("counts qualifying QA events and distinct assignment keys without mixing legacy metrics", () => {
    const result = summarizeQaPlacementEvidence([
      row(),
      row({ id: "e2", event_type: "business_action_click", business_slug: "demo" }),
      row({ id: "e3", placement_id: "p2", assignment_id: "a2", driver_id: "d2" }),
    ]);
    expect(result).toMatchObject({ scanned: 2, outbound: 1, assignments: 2, placements: 2, excluded: 0 });
  });

  it("excludes non-QA, untagged and unrelated event types", () => {
    const result = summarizeQaPlacementEvidence([
      row({ is_qa: false }),
      row({ test_run_id: null }),
      row({ event_type: "qualified_visit" }),
    ]);
    expect(result).toMatchObject({ scanned: 0, outbound: 0, excluded: 3 });
  });

  it("returns a clearly empty result without manufacturing performance", () => {
    expect(summarizeQaPlacementEvidence([])).toEqual({
      scanned: 0, outbound: 0, assignments: 0, placements: 0, lastEvent: null, excluded: 0,
    });
  });
});
