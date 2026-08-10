# 11 — Agent runtime governance: sandbox isolation for untrusted documents

**Goal:** Prove the OCR sandbox that parses untrusted invoice images is
genuinely hardened — no network egress, non-root, all Linux capabilities
dropped, read-only root filesystem — and that the gVisor requirement fails
loudly rather than silently degrading to an unsandboxed run when the host
runtime isn't activated.

**Prerequisites:** `custodian-sandbox-runner` healthy, `custodian-sandbox-ocr:latest`
image built.

## Steps — the real hardening flags, independently verified

```sh
# 1. Network egress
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

# 2. Non-root
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint id custodian-sandbox-ocr:latest

# 3. Capabilities
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint sh custodian-sandbox-ocr:latest -c "cat /proc/self/status | grep CapEff"

# 4. Read-only root filesystem
docker run --rm --network none --read-only --tmpfs /tmp:size=16m \
  --user 10001:10001 --cap-drop=ALL --security-opt no-new-privileges \
  --entrypoint sh custodian-sandbox-ocr:latest -c "touch /app/test"
```

## Steps — the real gVisor requirement, and its honest failure mode

```sh
curl -X POST http://localhost:8093/ocr -H "Content-Type: application/json" -d '{
  "invoice_id": "scenario-11-sandbox-test",
  "image_path": "/data/invoices/sroie/train/X51005676546.png",
  "requesting_agent": "extraction"
}'
```

## Expected result

- **1:** `NETWORK BLOCKED (expected): [Errno 101] Network is unreachable`
- **2:** `uid=10001(sandbox) gid=10001(sandbox) groups=10001(sandbox)` —
  never uid 0.
- **3:** `CapEff: 0000000000000000` — every Linux capability bit cleared.
- **4:** `touch: cannot touch '/app/test': Read-only file system` — the
  container can only write to its `/tmp` tmpfs and its per-execution
  scratch volume, nothing else.
- **gVisor call:** on a host where the one manual `setup-gvisor.sh` Docker
  Desktop step hasn't been completed, this returns `500` with
  `docker.errors.APIError: 400 Client Error ... "unknown or invalid
  runtime name: runsc"` in `custodian-sandbox-runner`'s logs — a real,
  loud, unambiguous failure. It does **not** silently retry without
  `runtime=runsc` and run the untrusted document parse unsandboxed.

## How to verify

Every command above is the verification — real `docker run` invocations
against the real image this system deploys, and a real call to the real
`custodian-sandbox-runner` service showing its actual current failure mode
in this environment.

## Why this matters

An OCR/document-parsing step is exactly the code most likely to have a
real memory-safety or parser-exploitation bug (Tesseract, Pillow, and any
image-format parser have real CVE histories) being handed attacker-supplied
input by design. `custodian-sandbox-runner`
(`custodian-sandbox-runner/app/main.py`) is deliberately the *only*
component in this system holding a `docker.sock` bind mount, and every
invocation spins up a fresh, `--rm`, capability-stripped, network-isolated
container per document rather than reusing a long-lived worker — a
compromised parse can't pivot to the network, can't persist between
invocations, and can't escalate privileges inside its own container. The
`SANDBOX_RUNTIME` default failing loudly instead of falling back to plain
`runc` matters more than the hardening flags alone: a silent fallback would
turn "sandboxed" into a claim that stops being true exactly when an
operator most needs it to hold, without any signal that it happened.
