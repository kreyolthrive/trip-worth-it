export type PlacementEvidenceRow = {
  id: string;
  placement_id: string;
  assignment_id: string;
  driver_id: string;
  event_type: string;
  is_qa: boolean;
  test_run_id: string | null;
  business_slug: string | null;
  occurred_at: string;
};

export type PlacementEvidenceSummary = {
  scanned: number;
  outbound: number;
  assignments: number;
  placements: number;
  lastEvent: string | null;
  excluded: number;
};

// QA records are not real passengers and must never become merchant conversion claims.
export function summarizeQaPlacementEvidence(rows: PlacementEvidenceRow[]): PlacementEvidenceSummary {
  const included = rows.filter((r) =>
    r.is_qa === true &&
    typeof r.test_run_id === "string" &&
    r.test_run_id.length > 0 &&
    (r.event_type === "raw_scan" || r.event_type === "business_action_click")
  );
  return {
    scanned: included.filter((r) => r.event_type === "raw_scan").length,
    outbound: included.filter((r) => r.event_type === "business_action_click").length,
    assignments: new Set(included.map((r) => r.assignment_id)).size,
    placements: new Set(included.map((r) => r.placement_id)).size,
    lastEvent: included.map((r) => r.occurred_at).sort().at(-1) ?? null,
    excluded: rows.length - included.length,
  };
}
