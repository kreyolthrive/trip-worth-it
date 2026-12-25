import { describe, expect, it } from "vitest";
import { passengerDiscoveryPreview, shouldRedirectMiamiToDiscover } from "./rlgPassengerEntry";

describe("passenger landing navigation", () => {
  it("defaults the public Miami entry to discovery in Vercel Preview even without a QA database flag", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, undefined, "preview")).toBe(true);
  });
  it("also uses discovery in isolated local QA", () => {
    expect(shouldRedirectMiamiToDiscover(undefined, "preview", undefined)).toBe(true);
  });
  it("preserves the full directory in every environment", () => {
    expect(shouldRedirectMiamiToDiscover("all", undefined, "preview")).toBe(false);
    expect(shouldRedirectMiamiToDiscover("all", "preview", undefined)).toBe(false);
    expect(shouldRedirectMiamiToDiscover("all", undefined, "production")).toBe(false);
  });
  it("never routes production, development or unconfigured deployments to the pilot by default", () => {
    expect(passengerDiscoveryPreview("preview", "production")).toBe(false);
    expect(passengerDiscoveryPreview("preview", "development")).toBe(false);
    expect(passengerDiscoveryPreview(undefined, undefined)).toBe(false);
  });
});
