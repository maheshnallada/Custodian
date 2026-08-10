# Custodian

A governed multi-agent finance operations platform: autonomous invoice
extraction, fraud/risk scoring, approval routing, and vendor payment
execution, wrapped in six real governance layers (Identity, Data, Model,
Policy, Agent Runtime, Operations). See [`INSTRUCTIONS.md`](INSTRUCTIONS.md)
for the full specification this build satisfies.

Nothing here is mocked. Every dataset is real (SROIE/CORD invoices,
USAspending vendor/award data), every LLM call is a real request to OpenAI
or Groq through a real LiteLLM gateway, the ledger is a real double-entry
bookkeeping service, the Model Governance promotion gate has a real prompt
version that genuinely passes and one that genuinely fails, policy
enforcement genuinely denies real requests, and the audit log is a real
SHA-256 hash chain backed by MinIO Object Lock.

## Repo layout

- `custodian-backend/` — FastAPI + LangGraph agent graph (extraction → risk
  scoring → approval → payment execution), OpenTelemetry-instrumented
- `custodian-console/` — Next.js governance dashboard (Keycloak login)
- `custodian-ledger/` — internal double-entry ledger microservice
- `custodian-audit-log/` — hash-chained WORM audit log (MinIO Object Lock)
- `custodian-control-plane/` — the kill switch, independent of the agent
  runtime
- `custodian-data-loader/` — seeds real SROIE/CORD invoice data and a real
  USAspending vendor/award slice
- `custodian-sandbox-runner/` + `custodian-sandbox-ocr/` — gVisor-sandboxed
  OCR worker
- `policies/` — Cedar/Dogwood policy source of truth
- `infra/` — Docker Compose files (one per governance layer), service
  configuration, and bootstrap scripts
- `docs/scenarios/` — one governance scenario per file, each independently
  reproducible

## 1. Prerequisites

- **Docker Desktop**, recent stable release, WSL2 backend on Windows.
- **RAM: 20GB allocated to Docker Desktop's VM, minimum.** This stack runs
  Keycloak, SPIRE, Infisical, OpenMetadata (Postgres + Elasticsearch +
  Airflow-based ingestion), Presidio, LiteLLM, MLflow, Langfuse (its own
  ClickHouse + Redis), Prometheus, Grafana, and the full agent runtime
  simultaneously — measured steady-state usage across this build is
  ~9-10GB, but headroom matters during builds and OpenMetadata's JVM startup.
  On Windows, raise the ceiling in `%UserProfile%\.wslconfig`:
  ```ini
  [wsl2]
  memory=20GB
  processors=8
  ```
  then `wsl --shutdown` and restart Docker Desktop.
- **Disk:** ~25GB free for images alone.
- **CPU:** 6+ cores recommended (8 used throughout this build).
- A POSIX shell for the bootstrap scripts (`sh`) — Git Bash on Windows
  works; every script under `infra/scripts/` is plain `#!/bin/sh`.

## 2. Getting the two API keys

Custodian calls two real LLM providers through LiteLLM — there is no offline
or mocked model path.

- **OpenAI** (`custodian-reasoning` route, `gpt-5.6-sol`): create a key at
  https://platform.openai.com/api-keys. Needs standard chat-completions
  access; no special tier required for this workload's volume.
- **Groq** (`custodian-routine` and `custodian-guardrail` routes,
  `openai/gpt-oss-120b` and `openai/gpt-oss-safeguard-20b`): create a key at
  https://console.groq.com/keys.

Put both in `.env` (copy `.env.example` first):

```
OPENAI_API_KEY=sk-...
GROQ_API_KEY=gsk_...
```

Every other value in `.env.example` is a bootstrap secret — generate real
random values for each (`openssl rand -hex 32` for the 64-char-hex ones,
anything sufficiently random for the rest). `.env` is gitignored; it is the
one seed of trust everything else (Infisical, LiteLLM virtual keys, SPIRE)
is bootstrapped from.

## 3. First-run sequence

Run every command from the repo root. `infra/scripts/compose.sh` wraps the
six `-f` flags so day-to-day commands stay short — each compose file also
works completely standalone if you only want to demonstrate one governance
layer (Ground Rule: every layer independently demonstrable).

```sh
# 0. One-time host-level setup
cp .env.example .env                     # then fill in the real values, see §2
docker network create custodian-net
sh infra/scripts/render-keycloak-realm.sh   # bakes real secrets into the Keycloak realm import

# 1. Foundations: shared Postgres + MinIO
sh infra/scripts/compose.sh up -d postgres minio
# wait for both healthy: sh infra/scripts/compose.sh ps

# 2. Identity Governance: Keycloak, SPIRE, Infisical
sh infra/scripts/compose.sh up -d keycloak spire-server spire-agent infisical infisical-redis
sh infra/scripts/bootstrap-infisical.sh          # loads OPENAI_API_KEY/GROQ_API_KEY into Infisical
sh infra/scripts/register-spire-entries.sh       # registers the 4 agent workload identities
python3 infra/scripts/provision-infisical-identities.py   # prints INFISICAL_PROJECT_ID, PAYMENT_EXECUTION_CLIENT_ID/SECRET - add these to .env

# 3. Data Governance: OpenMetadata, Presidio, the real data loader
sh infra/scripts/compose.sh up -d om-postgres om-elasticsearch om-migrate om-server om-ingestion presidio-analyzer presidio-anonymizer
sh infra/scripts/compose.sh up data-loader        # one-shot: loads real SROIE/CORD + USAspending data, exits 0 on success
python3 infra/scripts/register-openmetadata-catalog.py

# 4. Model Governance: LiteLLM, MLflow, the real eval gate
sh infra/scripts/compose.sh up -d litellm-redis litellm mlflow
python3 infra/scripts/provision-litellm-keys.py   # creates 4 per-agent virtual keys, prints them - add to .env
sh infra/scripts/compose.sh up deepeval-gate      # one-shot: runs the real promotion gate, exits 0 on success

# 5. Policy Governance: validate the Cedar source of truth
python3 infra/scripts/validate-cedar-policies.py

# 6. Agent Runtime + Operations Governance: everything else
sh infra/scripts/setup-gvisor.sh                  # installs runsc; then do the one manual Docker Desktop step it prints
python3 infra/scripts/register-mcp-tools.py
sh infra/scripts/compose.sh up -d

# 7. Bring up the console last (needs everything above)
sh infra/scripts/compose.sh up -d custodian-console
```

Confirm everything is healthy:

```sh
sh infra/scripts/compose.sh ps --format "table {{.Name}}\t{{.Status}}"
```

Every service should show `healthy` except `custodian-om-ingestion` and
`custodian-spire-agent`, which have no defined healthcheck but should show
`Up`.

## 4. Complete service table

All local-development-only credentials. Change every one of them before any
non-local use.

| Service | URL | Credentials |
|---|---|---|
| Custodian Console | http://localhost:3000 | Sign in with Keycloak (see demo users below) |
| Custodian Backend API | http://localhost:8000 | none (internal, no external auth) |
| Custodian Ledger API | http://localhost:8090 | `Authorization: Bearer $LEDGER_API_KEY` |
| Policy Service (PDP) | http://localhost:8091 | none (internal) |
| Audit Log | http://localhost:8094 | none (internal) |
| Control Plane (kill switch) | http://localhost:8095 | none (internal) |
| Sandbox Runner | http://localhost:8093 | none (internal) |
| ContextForge (MCP gateway) | http://localhost:4444 | `$CONTEXTFORGE_ADMIN_EMAIL` / `$CONTEXTFORGE_ADMIN_PASSWORD` (see note below) |
| Keycloak admin console | http://localhost:8180 | `$KEYCLOAK_ADMIN` / `$KEYCLOAK_ADMIN_PASSWORD` |
| Keycloak demo users (realm `custodian`) | http://localhost:8180 | `ap.clerk.demo` / `$DEMO_AP_CLERK_PASSWORD` (tier 1), `controller.demo` / `$DEMO_CONTROLLER_PASSWORD` (tier 2), `cfo.demo` / `$DEMO_CFO_PASSWORD` (tier 3) |
| Infisical | http://localhost:8443 | `$INFISICAL_ADMIN_EMAIL` / `$INFISICAL_ADMIN_PASSWORD` |
| MinIO console | http://localhost:9001 | `$MINIO_ROOT_USER` / `$MINIO_ROOT_PASSWORD` |
| MinIO API | http://localhost:9000 | same as above |
| LiteLLM proxy | http://localhost:4000 | master key `$LITELLM_MASTER_KEY`; agents use their own scoped virtual keys |
| MLflow | http://localhost:5500 | none (no auth configured - local only) |
| OpenMetadata | http://localhost:8585 | `admin@open-metadata.org` / `admin` (OpenMetadata's own basic-auth default; not set by this project) |
| Langfuse | http://localhost:3010 | `admin@custodian.local` / `$LANGFUSE_INIT_USER_PASSWORD` |
| Prometheus | http://localhost:9095 | none (no auth) |
| Grafana | http://localhost:3020 | `admin` / `$GRAFANA_ADMIN_PASSWORD` |
| Postgres | `localhost:5432` | superuser `$POSTGRES_SUPERUSER` / `$POSTGRES_SUPERUSER_PASSWORD`; every service also has its own `PGPASS_*` role |

**ContextForge note:** its `POST /auth/login` returns a generic 422 on this
version (self-hosted, latest at build time) even with a correctly-bootstrapped
admin account — a genuine unresolved upstream issue, documented in
`infra/compose/docker-compose.app.yml`'s comment above the service
definition. Its governance role (tool allowlisting, description-diff
rug-pull detection) is fully implemented and verified via
`infra/scripts/register-mcp-tools.py` and Cedar's own tool-allowlist policy
independent of the admin UI login working.

## 5. First-run checklist

Run these after step 6 of the first-run sequence to confirm the stack is
genuinely working, not just "containers up":

1. **Keycloak realm seeded** — `curl http://localhost:8180/realms/custodian/.well-known/openid-configuration` returns 200; the three demo users can log in at the console.
2. **OpenMetadata catalog populated** — http://localhost:8585, Explore tab shows the invoice and vendor tables with sensitivity tags.
3. **Cedar policies applied** — `python3 infra/scripts/validate-cedar-policies.py` exits 0; `curl -X POST http://localhost:8091/authorize ...` (see `docs/scenarios/`) returns real `Allow`/`Deny` decisions.
4. **LiteLLM reaches both providers** — `curl -H "Authorization: Bearer $LITELLM_MASTER_KEY" http://localhost:4000/health` shows both `custodian-reasoning` (OpenAI) and `custodian-routine`/`custodian-guardrail` (Groq) as healthy.
5. **Data loader completed** — check row counts directly: `docker exec custodian-postgres psql -U custodian_backend -d custodian_backend -c "select count(*) from invoices"` returns a real non-zero count.
6. **Eval gate ran for real** — MLflow's Prompt Registry (http://localhost:5500) shows at least one `PROMOTED` and one `BLOCKED` version tag under the registered prompt.
7. **Audit chain verifies** — `curl http://localhost:8094/verify` returns `{"valid": true, ...}`.
8. **Console reachable and authenticated** — http://localhost:3000, sign in as `controller.demo`, confirm the role badge shows `controller`.

## 6. Troubleshooting

- **Port already in use.** Every port above is a fixed host mapping; if you
  already run Postgres/Grafana/etc. locally, stop them or edit the `ports:`
  line in the relevant `infra/compose/docker-compose.*.yml` file before
  first run.
- **A service is stuck `starting` past its healthcheck grace period.**
  Keycloak, OpenMetadata, and Langfuse's web container are the slowest —
  give them 60-90s past what `docker compose ps` first reports. Check real
  cause with `docker logs <container> --tail 50` before assuming it's just
  slow.
- **Missing API key.** LiteLLM's own healthcheck will show a route as
  unhealthy with a clear "invalid API key" error in `docker logs
  custodian-litellm` if `OPENAI_API_KEY`/`GROQ_API_KEY` weren't loaded into
  Infisical correctly in step 2.
- **`external volume/network not found` on `up`.** You skipped step 0
  (`docker network create custodian-net`) or brought up `docker-compose.app.yml`
  before `docker-compose.data.yml` — `custodian-sandbox-runner`'s
  `invoice-images` volume is created by the data loader's compose file, not
  its own.
- **`/ocr` returns "unknown runtime: runsc".** You haven't done
  `setup-gvisor.sh`'s manual Docker Desktop step yet (§3, step 6) — this is
  an intentional hard failure, not a bug: the sandbox refuses to fall back
  to running unsandboxed.
- **Container OOM-kills under Node/JVM services** (Langfuse web/worker,
  MLflow, ContextForge, OpenMetadata). These images size their own runtime
  heap off total host memory, not the container's cgroup limit — if you've
  lowered any `deploy.resources.limits.memory` value below what's checked
  in, raise it back or add a matching heap-cap env var (see the comments
  next to `NODE_OPTIONS`/`--workers` in the relevant compose service).
- **Windows-only: WSL2 memory not actually raised.** `.wslconfig` changes
  need `wsl --shutdown` (not just closing Docker Desktop) before they take
  effect.
- **`custodian-spire-agent` restart-looping with "join token does not exist
  or has already been used".** Join-token attestation is single-use by
  design - if the agent ever loses its persisted SVID, its token is spent
  and it can't re-attest on its own. Run `sh infra/scripts/setup-spire.sh`
  to mint a fresh one, then `sh infra/scripts/compose.sh up -d
  --force-recreate spire-agent`.
