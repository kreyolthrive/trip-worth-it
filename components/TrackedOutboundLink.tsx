"use client";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** First-party redirect: the server logs a destination click before leaving our domain. */
export default function TrackedOutboundLink({
  businessSlug, className, children,
}: { businessSlug: string; className: string; children: ReactNode }) {
  const params = useSearchParams();
  const driver = params.get("driver");
  const query = driver && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(driver)
    ? "?driver=" + encodeURIComponent(driver) : "";
  return (
    <a href={`/go/${encodeURIComponent(businessSlug)}${query}`} className={className}>
      {children}
    </a>
  );
}
