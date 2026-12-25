/** Passenger navigation only. This must never authorize placement, publication,
 * feedback, or financial operations; those retain their own server-side gates. */
export function passengerDiscoveryPreview(rlgEnvironment: string | undefined, vercelEnvironment: string | undefined): boolean {
  if (vercelEnvironment === "production") return false;
  return vercelEnvironment === "preview" || (vercelEnvironment === undefined && rlgEnvironment === "preview");
}

/** The explicit full-directory route is not redirected, preventing a loop. */
export function shouldRedirectMiamiToDiscover(view: string | string[] | undefined, rlgEnvironment: string | undefined, vercelEnvironment: string | undefined): boolean {
  return passengerDiscoveryPreview(rlgEnvironment, vercelEnvironment) && view !== "all";
}
