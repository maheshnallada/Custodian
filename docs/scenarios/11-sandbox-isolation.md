# 11 — Sandbox isolation

**What this proves:** the container that reads scanned invoice images has no internet access, no admin rights, and can't write outside its scratch space.

## Steps

```sh
# no network
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint python3 custodian-sandbox-ocr:latest -c "
import socket
try:
    socket.create_connection(('1.1.1.1', 80), timeout=3)
    print('NETWORK REACHABLE (unexpected)')
except OSError as e:
    print('NETWORK BLOCKED (expected):', e)
"

# not root
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint id custodian-sandbox-ocr:latest

# read-only filesystem
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint sh custodian-sandbox-ocr:latest -c "touch /app/test"
```

## What you'll see

- Network: `NETWORK BLOCKED (expected): [Errno 101] Network is unreachable`
- User: `uid=10001(sandbox) gid=10001(sandbox)` — never root (uid 0)
- Filesystem: `touch: cannot touch '/app/test': Read-only file system`

**Known limitation:** this stack also uses gVisor (an extra sandboxing layer) for real OCR jobs, which needs one manual one-time setup step in Docker Desktop (`infra/scripts/setup-gvisor.sh` explains it). Until that step is done, a real OCR request fails loudly with `"unknown or invalid runtime name: runsc"` instead of silently running unprotected — that's intentional.
