"use client";
import type { MouseEvent, ReactNode } from "react";

/** First-party, catalog-resolved outbound link; carries optional reported QR source. */
export default function TrackedOutboundLink({
  businessSlug, className, children,
}: { businessSlug: string; className: string; children: ReactNode }) {
  const base = `/go/${encodeURIComponent(businessSlug)}`;
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    const driver = new URLSearchParams(window.location.search).get("driver");
    event.currentTarget.href = driver && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(driver)
      ? base + "?driver=" + encodeURIComponent(driver) : base;
  }
  return <a href={base} onClick={handleClick} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}
