#!/usr/bin/env bash
# Prepare only a separate Supabase CLI v2 workdir. DOES NOT start or reset DB.
set -euo pipefail
command -v supabase >/dev/null || { echo "[ISOLATION] Supabase CLI missing" >&2; exit 2; }
command -v docker >/dev/null || { echo "[ISOLATION] Docker missing" >&2; exit 2; }
VER="$(supabase --version 2>/dev/null | head -n 1)"
if [[ "$VER" != "2.122.0" ]]; then
 echo "[ISOLATION] CLI version differs from observed 2.122.0: $VER" >&2
 echo "[ISOLATION] Review flags before continuing; no files changed" >&2; exit 2
fi
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
if [[ -e "$DIR" ]]; then
 echo "[ISOLATION] Refusing to overwrite existing directory: $DIR" >&2; exit 2
fi
# Do not copy the original supabase directory: it contains the migrations
# and seed that must NOT be automatically applied before archived baseline.
mkdir -p "$DIR"
echo "[ISOLATION] Initializing a brand-new local workdir at $DIR"
if ! supabase init --workdir "$DIR" --yes; then
 echo "[ISOLATION] Init did not finish. Review $DIR manually; do not remove unrelated files." >&2
 exit 1
fi
CONFIG="$DIR/supabase/config.toml"
if [[ ! -f "$CONFIG" ]]; then
 echo "[ISOLATION] Missing generated config.toml" >&2; exit 1
fi
# Replace the project ID and ports in only the generated config.
# Keep ports distinct from the already-running auth-stack (54321-54324).
python3 - "$CONFIG" "$PROJECT" <<'PY'
from pathlib import Path
import re, sys
p=Path(sys.argv[1]); project=sys.argv[2]
text=p.read_text()
text,n=re.subn(r'(?m)^project_id\s*=.*$',f'project_id = "{project}"',text,count=1)
if n != 1: raise SystemExit("Could not find exactly one project_id")
ports={'api':55421,'db':55422,'db.pooler':55429,'studio':55423,'local_smtp':55424,'analytics':55427}
section=None
used=set()
lines=[]
for line in text.splitlines(keepends=True):
    found=re.match(r'^\[([^]]+)\]',line)
    if found: section=found.group(1)
    if section in ports and re.match(r'^port\s*=',line):
        line=re.sub(r'^port\s*=\s*\d+',f'port = {ports[section]}',line,count=1)
        used.add(section)
    lines.append(line)
if not {'api','db','studio','local_smtp','db.pooler','analytics'}.issubset(used):
    raise SystemExit(f"Expected API/DB/Studio sections: found {sorted(used)}")
p.write_text(''.join(lines))
print("[ISOLATION] Prepared dedicated project ID and ports:",ports)
PY
echo "[ISOLATION] Confirm unique project label and port bindings before any start:"
grep -E '^project_id =|^port = ' "$CONFIG"
echo "[ISOLATION] Existing Docker containers (read-only):"
docker ps --format '{{.Names}}'
echo "[ISOLATION] PREPARED ONLY. No Supabase containers started, stopped, or reset."
echo "[ISOLATION] Next gate: bash tests/db/repair-isolated-supabase-ports.sh for full port audit before any start."
