#!/bin/sh
# One-time gVisor (runsc) install into Docker Desktop's Linux VM, via a
# named volume - Docker Desktop's own root filesystem is read-only, so the
# binary has to land in a volume that a later container mount exposes at a
# fixed path, which is what the daemon.json runtime entry below points at.
#
# After this script completes, you MUST do the one step nothing here can
# automate (Docker Desktop's engine config lives behind its GUI, not a
# scriptable file on Windows/macOS):
#
#   1. Open Docker Desktop -> Settings -> Docker Engine
#   2. Merge this into the JSON there:
#        "runtimes": {
#          "runsc": {
#            "path": "/var/lib/docker/volumes/custodian_gvisor-bin/_data/runsc"
#          }
#        }
#   3. Click "Apply & Restart"
#   4. Verify: docker run --rm --runtime=runsc hello-world
#
# Until that's done, custodian-sandbox-runner's /ocr calls will fail with a
# real "unknown runtime: runsc" error - a real, honest failure, not a
# silent fallback to an unsandboxed runtime.
set -eu

echo "Downloading runsc into the custodian_gvisor-bin volume..."
docker run --rm \
  -v custodian_gvisor-bin:/out \
  alpine:3.22 \
  sh -c "apk add --no-cache curl >/dev/null && \
    curl -fsSL https://storage.googleapis.com/gvisor/releases/release/latest/x86_64/runsc -o /out/runsc && \
    chmod +x /out/runsc && \
    echo 'runsc installed:' && /out/runsc --version || true"

echo ""
echo "Done. Now do the manual Docker Desktop step described at the top of this script."
