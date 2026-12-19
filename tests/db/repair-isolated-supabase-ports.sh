#!/usr/bin/env bash
# Audit and repair ONLY the dedicated, local PR #10 CLI config's port settings.
# Does not start/stop/reset Supabase, change any other project, or use cloud APIs.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
CONFIG="$DIR/supabase/config.toml"
command -v docker >/dev/null || { echo "[PORTS] Docker CLI missing" >&2; exit 2; }
command -v python3 >/dev/null || { echo "[PORTS] Python 3 missing" >&2; exit 2; }
if [[ ! -f "$CONFIG" || -L "$CONFIG" || -L "$DIR" || -L "$DIR/supabase" ]]; then
 echo "[PORTS] Dedicated regular config missing or symlink refused: $CONFIG" >&2; exit 2
fi
if docker ps -a --format '{{.Names}}' | grep -Fq "supabase_db_$PROJECT"; then
 echo "[PORTS] Refusing to modify ports: isolated QA database already exists" >&2; exit 2
fi

python3 - "$CONFIG" "$PROJECT" <<'PY'
from pathlib import Path
import os,re,socket,sys,tempfile
p=Path(sys.argv[1]); name=sys.argv[2]; text=p.read_text()
id_match=re.search(r'(?m)^project_id\s*=\s*"([^"]+)"\s*$',text)
if not id_match or id_match.group(1)!=name:
    raise SystemExit("[PORTS] Wrong project_id; no edits")
# Explicitly enumerate all active port keys in the observed v2 config.
expected={
 ('api','port'):55421,
 ('db','port'):55422,
 ('db.pooler','port'):55429,
 ('studio','port'):55423,
 # CLI v2.122.0 generated [local_smtp], not [inbucket].
 ('local_smtp','port'):55424,
 ('analytics','port'):55427,
}
optional={('db','shadow_port'):55420}
seen={}
section=None
for line in text.splitlines(keepends=True):
    m=re.match(r'^\[([^\]]+)\]\s*$',line.strip())
    if m: section=m.group(1); continue
    m=re.match(r'^\s*(port|shadow_port)\s*=\s*(\d+)\s*(?:#.*)?$',line)
    if m:
        key=(section,m.group(1))
        if key in seen: raise SystemExit("[PORTS] Duplicate active port key: "+str(key))
        seen[key]=int(m.group(2))
if ('inbucket','port') in seen:
    if ('local_smtp','port') in seen:
        raise SystemExit('[PORTS] Both Mailpit section names present; review manually')
    # Support older config templates while retaining exact fail-closed audit.
    expected[('inbucket','port')]=expected.pop(('local_smtp','port'))
unknown=set(seen)-set(expected)-set(optional)
missing=set(expected)-set(seen)
if ('db','shadow_port') in seen:
    expected[('db','shadow_port')]=optional[('db','shadow_port')]
if unknown or missing:
    raise SystemExit(f"[PORTS] Unexpected/missing config ports; no edits. extra={sorted(unknown)} missing={sorted(missing)}")
# Refuse any unexpected previous values, including manual divergent configs.
for key,val in seen.items():
    if val not in {expected[key],54320,54321,54322,54323,54324,54327,54329}:
        raise SystemExit(f"[PORTS] Unexpected current {key}={val}; review manually")
if len(set(expected.values()))!=len(expected):
    raise SystemExit("[PORTS] Reserved port mapping contains duplicates")
# Check all seven desired ports; OS may not know ports reserved by Docker before
# CLI starts, so this complements (not replaces) later Docker port diagnostics.
for port in expected.values():
    for addr in ("127.0.0.1",):
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
            try: s.bind((addr,port))
            except OSError as e: raise SystemExit(f"[PORTS] Requested {addr}:{port} unavailable: {e}; no edits")
section=None;out=[];changed=[]
for line in text.splitlines(keepends=True):
    m=re.match(r'^\[([^\]]+)\]\s*$',line.strip())
    if m: section=m.group(1)
    m=re.match(r'^(\s*)(port|shadow_port)(\s*=\s*)(\d+)(.*)$',line)
    if m and (section,m.group(2)) in expected:
        val=expected[(section,m.group(2))]
        if int(m.group(4))!=val: changed.append(f"{section}.{m.group(2)}: {m.group(4)} -> {val}")
        line=f"{m.group(1)}{m.group(2)}{m.group(3)}{val}{m.group(5)}"
    out.append(line)
new=''.join(out)
# Write only a dedicated config; do not touch template or checked-in migrations.
if new != text:
    fd,staged=tempfile.mkstemp(prefix=".rlg-qa-config-",dir=str(p.parent),text=True)
    try:
        os.fchmod(fd,0o600)
        with os.fdopen(fd,"w") as stream:stream.write(new)
        os.replace(staged,p)
    finally:
        if os.path.exists(staged):os.unlink(staged)
print("[PORTS] Dedicated config project:",name)
for key in sorted(expected):print("[PORTS] %s.%s=%d"%(key[0],key[1],expected[key]))
print("[PORTS] Changes:",", ".join(changed) if changed else "none")
print("[PORTS] All desired port bindings available on loopback at preflight")
PY
echo "[PORTS] Existing auth-stack containers (read-only):"
docker ps --format '{{.Names}}' | grep -F 'auth-stack' || true
echo "[PORTS] COMPLETE: configuration-only. No Supabase stack or migration started."
