"use client";
import { useSearchParams } from "next/navigation";

/** Keep the QR source when a rider switches guide views. */
export default function DirectoryViewToggle({ fullDirectory }: { fullDirectory: boolean }) {
  const params = useSearchParams();
  const nextParams = new URLSearchParams(params.toString());
  if (fullDirectory) nextParams.delete("view");
  else nextParams.set("view", "all");
  const query = nextParams.toString();
  const href = "/miami" + (query ? "?" + query : "");
  return (
    <a href={href} className="inline-flex rounded-full bg-slate-950 px-4 py-2 text-xs font-black text-white hover:bg-slate-800">
      {fullDirectory ? "Back to curated picks" : "Explore the full directory"}
    </a>
  );
}
