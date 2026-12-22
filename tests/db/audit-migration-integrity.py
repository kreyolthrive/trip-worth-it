#!/usr/bin/env python3
"""Read-only local migration inventory and security-review preflight.

Never connects to Supabase, Docker, or any database. Does not modify files.
This is an inventory gate, NOT a replacement for full migration replay or audit.
"""
from __future__ import annotations

import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / "supabase" / "migrations"
MIGRATION_NAME = re.compile(r"^(\d{14})_[a-z0-9_]+\.sql$")
SECURITY_FLAGS = {
    "security_definer": r"\bsecurity\s+definer\b",
    "rls_disabled": r"\bdisable\s+row\s+level\s+security\b",
    "public_grants": r"\bgrant\s+[^;]+\s+to\s+(?:public|anon|authenticated)\b",
    "view_declaration": r"\b(?:create\s+or\s+replace\s+|create\s+)view\b",
    "policy_declaration": r"\bcreate\s+policy\b",
    "schema_destructive": r"\b(?:drop\s+table|truncate\s+table)\b",
}

def main() -> int:
    if not MIGRATIONS.is_dir():
        print("FAIL: supabase/migrations directory missing")
        return 2
    files = sorted(MIGRATIONS.glob("*.sql"), key=lambda f: f.name)
    if not files:
        print("FAIL: no migration SQL files")
        return 2
    invalid = [f.name for f in files if not MIGRATION_NAME.fullmatch(f.name)]
    versions = [f.name[:14] for f in files if MIGRATION_NAME.fullmatch(f.name)]
    duplicates = sorted({v for v in versions if versions.count(v) > 1})
    try:
        tracked = set(subprocess.check_output(
            ["git", "-C", str(ROOT), "ls-files", "--", "supabase/migrations"],
            text=True,
        ).splitlines())
    except (OSError, subprocess.CalledProcessError):
        print("FAIL: git inventory unavailable")
        return 2
    untracked = sorted(
        f.relative_to(ROOT).as_posix() for f in files
        if f.relative_to(ROOT).as_posix() not in tracked
    )
    print("Rider Local Guide - migration integrity inventory (READ ONLY)")
    print("Migration files:", len(files))
    for f in files:
        data = f.read_bytes()
        source = data.decode("utf-8", errors="replace")
        flags = [
            flag for flag, regex in SECURITY_FLAGS.items()
            if re.search(regex, source, re.IGNORECASE | re.DOTALL)
        ]
        print(f"{f.name} | sha256={hashlib.sha256(data).hexdigest()} | review={','.join(flags) or '-'}")
    print("Flags identify review targets; they are NOT confirmed vulnerabilities.")
    print("Full replay, RLS, role and function privilege verification: NOT RUN")
    if invalid:
        print("FAIL: invalid migration filenames:", ", ".join(invalid))
    if duplicates:
        print("FAIL: duplicate timestamps:", ", ".join(duplicates))
    if untracked:
        print("FAIL: untracked migration files:", ", ".join(untracked))
    if invalid or duplicates or untracked:
        return 1
    print("PASS: ordered filename, timestamp uniqueness and tracked-file inventory")
    return 0

if __name__ == "__main__":
    sys.exit(main())
