import "server-only";
/** Request-time UTC rotation for dynamic server discovery; not a client render clock. */
export function dailyDiscoveryRotation(now=Date.now()) { return Math.floor(now/86_400_000); }
