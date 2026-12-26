import { describe, expect, it } from "vitest";
import { passengerDiscoveryPreview, shouldRedirectMiamiToDiscover } from "./rlgPassengerEntry";

describe("passenger landing navigation", () => {
  it("defaults the public Miami entry to discovery in Vercel Preview even without a QA database flag", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "preview")).toBe(true);
  });
  it("also uses discovery in isolated local QA", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, "preview", undefined)).toBe(true);
  });
  it("defaults an ordinary public QR link to discovery without enabling pilot access", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "production")).toBe(true);
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, undefined)).toBe(true);
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "development")).toBe(true);
    expect(passengerDiscoveryPreview("preview", "production")).toBe(false);
  });
  it("preserves only valid legacy driver links outside Preview", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "production", "driver-001")).toBe(false);
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "preview", "driver-001")).toBe(true);
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "production", "bad/slug")).toBe(true);
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "production", ["driver-a", "driver-b"])).toBe(true);
  });
  it("preserves the full directory in every environment", () => {
    expect(shouldRedirectMiamiToDiscover("all", undefined, "preview")).toBe(false);
    expect(shouldRedirectMiamiToDiscover("all", "preview", undefined)).toBe(false);
    expect(shouldRedirectMiamiToDiscover("all", undefined, "production")).toBe(false);
  });
  it("never treats production, development or unconfigured deployments as pilot Preview", () => {
    expect(passengerDiscoveryPreview("preview", "production")).toBe(false);
    expect(passengerDiscoveryPreview("preview", "development")).toBe(false);
    expect(passengerDiscoveryPreview(undefined, undefined)).toBe(false);
  });
});
