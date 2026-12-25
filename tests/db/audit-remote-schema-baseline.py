#!/usr/bin/env python3
"""READ ONLY: inspect historic RLG remote schema snapshot as a baseline candidate.

No database connection. No migration files or schema objects are modified.
A PASS means the expected candidate structure was located, not that replay succeeded.
"""
from __future__ import annotations

import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SNAPSHOT = ROOT / "supabase/schema-snapshots/20260819145556_remote_schema.sql"
TABLES = (
    "business_actions", "business_impressions", "business_intake_leads",
    "driver_earnings", "drivers", "local_discovery_events",
    "pilot_events", "rlg_businesses",
)

def main() -> int:
    if not SNAPSHOT.is_file():
        print("[BASELINE] FAIL: historical snapshot missing")
        return 3
    raw = SNAPSHOT.read_bytes()
    source = raw.decode("utf-8")
    print("[BASELINE] Historical remote snapshot candidate (NOT A MIGRATION)")
    print("[BASELINE] sha256:", hashlib.sha256(raw).hexdigest())
    missing = []
    for table in TABLES:
        pattern = r'CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+"public"\."'+table+r'"\s*\('
        found = bool(re.search(pattern, source, re.I))
        print("[BASELINE]", "FOUND" if found else "MISSING", "public."+table)
        if not found: missing.append(table)
    ext = re.findall(r'CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+"([^"]+)"\s+WITH\s+SCHEMA\s+"([^"]+)"', source, re.I)
    print("[BASELINE] Extension dependencies:", ", ".join(f"{name}@{schema}" for name,schema in ext))
    dangerous = re.findall(r'GRANT\s+ALL\s+ON\s+TABLE\s+"public"\."([^"]+)"\s+TO\s+"(anon|authenticated)"',source,re.I)
    print("[BASELINE] EXCESSIVE public table grants in candidate:",len(dangerous))
    defaults = re.findall(r'ALTER\s+DEFAULT\s+PRIVILEGES[^;]+\bGRANT\s+ALL\s+ON\s+(TABLES|SEQUENCES|FUNCTIONS)\s+TO\s+"(anon|authenticated)"',source,re.I)
    print("[BASELINE] EXCESSIVE browser-role default grants:",len(defaults))
    print("[BASELINE] No evidence of clean SQL replay or independently verified provenance.")
    if missing:
        print("[BASELINE] FAIL: missing foundational definitions:",",".join(missing))
        return 3
    if dangerous or defaults:
        print("[BASELINE] REVIEW BLOCKER: candidate reintroduces broad browser-role grants.")
    print("[BASELINE] PASS: structural candidate inventory only; replay gate remains BLOCKED")
    return 0

if __name__ == "__main__":
    sys.exit(main())
