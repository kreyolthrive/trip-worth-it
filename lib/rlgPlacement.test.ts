import { describe, expect, it } from "vitest";
import {
  createPlacementToken, hashPlacementToken, issuePlacementProof, verifyPlacementProof,
  isPlacementUsable, safeBusinessDestination, isQualifiedVisit, placementEventKey, placementScanWindowKey,
} from "./rlgPlacement";

describe("RLG placement security primitives", () => {
  it("creates an opaque token with at least 256 bits and stores only its hash", () => {
    const value = createPlacementToken();
    expect(value.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(value.tokenHash).toBe(hashPlacementToken(value.token));
    expect(value.tokenHash).not.toContain(value.token);
  });
  it("rejects malformed and unknown token formats", () => {
    expect(() => hashPlacementToken("driver-slug")).toThrow();
  });
  it("signs attribution and rejects tampering and expiration", () => {
    const secret = "a".repeat(64);
    const proof = issuePlacementProof({ placementId:"p", assignmentId:"a", driverId:"d", campaignCode:"pilot", expiresAt:5000 }, secret);
    expect(verifyPlacementProof(proof, secret, 1000)?.driverId).toBe("d");
    expect(verifyPlacementProof(proof + "x", secret, 1000)).toBeNull();
    expect(verifyPlacementProof(proof, secret, 6000)).toBeNull();
  });
  it("rejects suspended, revoked, missing, and expired assignment states", () => {
    const valid = { status:"active" as const, valid_from:new Date(0).toISOString(), valid_until:null };
    expect(isPlacementUsable({status:"active"}, valid, 1000)).toBe(true);
    expect(isPlacementUsable({status:"suspended"}, valid, 1000)).toBe(false);
    expect(isPlacementUsable({status:"revoked"}, valid, 1000)).toBe(false);
    expect(isPlacementUsable({status:"active"}, {...valid,status:"ended"}, 1000)).toBe(false);
    expect(isPlacementUsable({status:"active"}, {...valid,valid_until:new Date(500).toISOString()}, 1000)).toBe(false);
  });
  it("rejects unsafe and unapproved redirect destinations", () => {
    expect(safeBusinessDestination("javascript:alert(1)", ["example.com"])).toBeNull();
    expect(safeBusinessDestination("https://evil.example", ["example.com"])).toBeNull();
    expect(safeBusinessDestination("https://example.com/path", ["example.com"])?.hostname).toBe("example.com");
  });
  it("uses deterministic keys to deduplicate the same signed visit, without confusing separate destinations", () => {
    const proof = "signed-qa-proof";
    const scan = placementEventKey(proof, "raw_scan");
    const click = placementEventKey(proof, "business_action_click", "local-restaurant");
    expect(scan).toMatch(/^placement:raw_scan:[a-f0-9]{64}$/);
    expect(click).toMatch(/^placement:business_action_click:[a-f0-9]{64}$/);
    expect(placementEventKey(proof, "raw_scan")).toBe(scan);
    expect(placementEventKey(proof, "business_action_click", "local-restaurant")).toBe(click);
    expect(placementEventKey(proof, "business_action_click", "local-barber")).not.toBe(click);
    expect(placementEventKey("different-visit", "raw_scan")).not.toBe(scan);
    expect(() => placementEventKey(proof, "business_action_click")).toThrow();
  });
  it("bounds raw scan counting to one event per five-minute assignment window", () => {
    const { token } = createPlacementToken();
    const assignment = "6d50d704-8bb7-4b8b-9a89-d44f885549cb";
    const other = "a7f323a2-2571-4692-8825-a3f3c60b02a9";
    const first = placementScanWindowKey(token, assignment, 300001);
    expect(first).toMatch(/^placement:raw_scan:[a-f0-9]{64}$/);
    expect(placementScanWindowKey(token, assignment, 599999)).toBe(first);
    expect(placementScanWindowKey(token, assignment, 600001)).not.toBe(first);
    expect(placementScanWindowKey(token, other, 300001)).not.toBe(first);
    expect(placementScanWindowKey(createPlacementToken().token, assignment, 300001)).not.toBe(first);
    expect(() => placementScanWindowKey("driver-slug", assignment, 300001)).toThrow();
  });
  it("distinguishes a qualified visit from a raw scan", () => {
    expect(isQualifiedVisit({pageVisibleMs:6000, interacted:true})).toBe(true);
    expect(isQualifiedVisit({pageVisibleMs:1000, interacted:true})).toBe(false);
    expect(isQualifiedVisit({pageVisibleMs:6000, interacted:false})).toBe(false);
  });
});
