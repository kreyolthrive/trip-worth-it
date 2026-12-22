import "server-only";

/**
 * Current approved pilot merchant slugs, sourced exclusively from the
 * service-only latest-review publication view. Never trust static partner tags.
 * Failure is closed for partnership claims; free public discovery stays free.
 */
export async function getCurrentlyApprovedPilotSlugs(): Promise<ReadonlySet<string>> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return new Set();
  try {
    const response = await fetch(
      url + "/rest/v1/rlg_public_verified_businesses?select=slug",
      {
        headers: { apikey: key, Authorization: "Bearer " + key },
        cache: "no-store",
        signal: AbortSignal.timeout(3500),
      },
    );
    if (!response.ok) return new Set();
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return new Set();
    return new Set(rows.flatMap((row: unknown) =>
      row && typeof row === "object" && "slug" in row && typeof row.slug === "string"
        ? [row.slug] : []));
  } catch {
    // Never display a partnership/approval claim on lookup failure.
    return new Set();
  }
}
