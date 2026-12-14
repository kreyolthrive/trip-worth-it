import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { POST as postLocalDiscoveryEvent } from "../app/api/local-discovery/events/route";
import { POST as postPilotEvent } from "../app/api/pilot-events/route";
import * as storage from "./localDiscovery";

vi.mock("./localDiscovery", async importOriginal => {
  const source = await importOriginal<typeof import("./localDiscovery")>();
  return { ...source, appendLocalDiscoveryEvent: vi.fn() };
});

const rawEvent = {
  event_type: "scan",
  driver_slug: "qa-driver",
  visitor_session_id: "unit-test-session-0001",
  city: "miami",
  page_path: "/miami?driver=qa-driver",
  created_at: new Date("2026-12-14T10:00:00.000Z").toISOString(),
};

describe("durable telemetry ingestion contract", () => {
  beforeEach(() => { vi.resetAllMocks(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("returns an error rather than claim success for file-only persistence", async () => {
    vi.mocked(storage.appendLocalDiscoveryEvent).mockResolvedValue({
      entry: rawEvent as never, mode: "json_file" as const,
    });
    const response = await postLocalDiscoveryEvent(new Request("https://pilot.example/api/local-discovery/events", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rawEvent),
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("ok", true);
  });

  it("acknowledges only confirmed durable storage", async () => {
    vi.mocked(storage.appendLocalDiscoveryEvent).mockResolvedValue({
      entry: rawEvent as never, mode: "supabase" as const,
    });
    const response = await postLocalDiscoveryEvent(new Request("https://pilot.example/api/local-discovery/events", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rawEvent),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ok: true, mode:"supabase"});
  });

  it("rejects an event that spoofs server-generated proof", async () => {
    const response = await postPilotEvent(new Request("https://pilot.example/api/pilot-events", {
      method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({
        eventType:"cta_click", businessSlug:"the-compere-touch",
        metadata:{source:"server_redirect", proof:{signature:"fake"}},
      }),
    }));
    expect(response.status).toBe(400);
  });
});
