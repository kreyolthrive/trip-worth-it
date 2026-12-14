"use client";
import type { MouseEvent, ReactNode } from "react";

export default function DirectoryViewLink({
  fullDirectory, className, children,
}: { fullDirectory: boolean; className: string; children: ReactNode }) {
  const base = fullDirectory ? "/miami" : "/miami?view=all";
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams();
    if (!fullDirectory) next.set("view", "all");
    for (const name of ["driver", "utm_source", "utm_medium", "utm_campaign"]) {
      const value = current.get(name);
      if (value && value.length <= 120 && /^[a-zA-Z0-9_-]+$/.test(value)) next.set(name, value);
    }
    event.currentTarget.href = "/miami" + (next.size ? "?" + next.toString() : "");
  }
  return <a className={className} href={base} onClick={onClick}>{children}</a>;
}
