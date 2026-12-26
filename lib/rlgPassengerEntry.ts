/** Passenger navigation only. This must never authorize placement, publication,
 * feedback, or financial operations; those retain their own server-side gates. */
export function passengerDiscoveryPreview(rlgEnvironment: string | undefined, vercelEnvironment: string | undefined): boolean {
  if (vercelEnvironment === "production") return false;
  return vercelEnvironment === "preview" || (vercelEnvironment === undefined && rlgEnvironment === "preview");
}

/**
 * Public browsing navigation is independent of pilot authorization.
 * Retain the legacy driver-slug directory journey outside Preview until it
 * can be retired separately. A slug is never an authoritative assignment.
 * The explicit full-directory route is not redirected, preventing a loop.
 */
export function shouldRedirectMiamiToDiscover(
  view: string | string[] | undefined,
  rlgEnvironment: string | undefined,
  vercelEnvironment: string | undefined,
  legacyDriver?: string | string[],
): boolean {
  if (view === "all") return false;
  if (passengerDiscoveryPreview(rlgEnvironment, vercelEnvironment)) return true;
  const hasLegacyDriver = typeof legacyDriver === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(legacyDriver);
  return !hasLegacyDriver;
}
