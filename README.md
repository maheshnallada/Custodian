# Custodian

**In one sentence:** a team of AI agents reads invoices, decides whether
they look safe to pay, and pays the safe ones automatically — while a
separate set of guardrails watches everything the agents do and can prove,
after the fact, exactly what happened and why.

More precisely: a governed multi-agent finance operations platform —
autonomous invoice extraction, fraud/risk scoring, approval routing, and
vendor payment execution, wrapped in six real governance layers (Identity,
Data, Model, Policy, Agent Runtime, Operations). See
[`INSTRUCTIONS.md`](INSTRUCTIONS.md) for the full specification this build
satisfies.

Nothing here is mocked. Every dataset is real (SROIE/CORD invoices,
USAspending vendor/award data), every LLM call is a real request to OpenAI
or Groq through a real LiteLLM gateway, the ledger is a real double-entry
bookkeeping service, the Model Governance promotion gate has a real prompt
version that genuinely passes and one that genuinely fails, policy
enforcement genuinely denies real requests, and the audit log is a real
SHA-256 hash chain backed by MinIO Object Lock.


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

```sh
cp .env.example .env
```
`.env.example` already has a real random value filled in for every
local-only secret — open `.env` and change just these two lines:

```
OPENAI_API_KEY=sk-...
GROQ_API_KEY=gsk_...
```

`.env` is gitignored — never commit it. Everything else in it either
already has a working value, or gets filled in automatically by a setup
script later in §3.

## 3. First-run sequence

Run every command from the repo root, in order. `infra/scripts/compose.sh`
is a shortcut that just runs `docker compose` with all six governance-layer
files already included, so you don't have to type `-f file1 -f file2 ...`
every time.

Each step below says what the command actually does. Wait for a step to
finish (and check `sh infra/scripts/compose.sh ps` shows `healthy`) before
moving to the next one — a lot of steps depend on the one before it having
really finished.

### Step 0 — one-time setup

Do §2 first (create `.env`, add your two API keys). Then:

```sh
docker network create custodian-net
```
Creates the shared network all the containers talk to each other on.

```sh
sh infra/scripts/render-keycloak-realm.sh
```
Keycloak (the login system) needs a config file with real passwords baked
in. This script copies the template and fills in the real values from
`.env`.

### Step 1 — Foundations (shared database + file storage)

```sh
sh infra/scripts/compose.sh up -d postgres minio
```
Starts the one shared database (Postgres) every service uses, and the
shared file storage (MinIO) used for the audit log and a few other things.
`-d` means "run in the background." Wait until both show `healthy`.

### Step 2 — Identity (logins, secrets, service identities)

```sh
sh infra/scripts/compose.sh up -d keycloak spire-server infisical-redis infisical
```
Starts Keycloak (human logins), SPIRE (issues ID cards to services so they
can prove who they are to each other), and Infisical (a vault that stores
passwords so they're never hardcoded).

```sh
sh infra/scripts/register-spire-entries.sh
```
Tells SPIRE which 4 AI agents exist and how to recognize them.

```sh
sh infra/scripts/setup-spire.sh
sh infra/scripts/compose.sh up -d --force-recreate spire-agent
```
SPIRE needs a one-time "join token" (like an invite code) before its agent
can start. The first command generates one and saves it to `.env`; the
second restarts the agent so it picks the token up.

```sh
sh infra/scripts/bootstrap-infisical.sh
python3 infra/scripts/provision-infisical-identities.py
```
Together they: create the vault's admin account, create one login for each
service, and store your real API keys and database passwords in the vault.
`bootstrap-infisical.sh` always exchanges its one-shot bootstrap token for a
real login session before finishing (the bootstrap token itself expires
within seconds server-side, by design), so the login session handed to the
second script is good for a long time — no rush between the two commands.
**The second command prints values you need to copy into `.env`** —
`INFISICAL_PROJECT_ID`, `PAYMENT_EXECUTION_CLIENT_ID`,
`PAYMENT_EXECUTION_CLIENT_SECRET`. Paste them in now.

### Step 3 — Data (real invoice + vendor datasets)

```sh
sh infra/scripts/compose.sh up -d om-postgres om-elasticsearch om-migrate om-server om-ingestion presidio-analyzer presidio-anonymizer
```
Starts OpenMetadata (a catalog that tags which data is sensitive) and
Presidio (detects personal info like emails/phone numbers/account numbers).

```sh
sh infra/scripts/compose.sh up data-loader
```
Downloads real invoice datasets (SROIE, CORD) and real U.S. government
vendor-payment data, and loads them into the database. Takes a couple of
minutes. It's normal to see one data-quality warning at the end — the real
datasets aren't perfectly clean, and that's caught on purpose.

```sh
python3 infra/scripts/register-openmetadata-catalog.py
```
Tags the newly-loaded tables in the catalog as containing sensitive data.

### Step 4 — Model (the AI gateway + prompt quality gate)

```sh
sh infra/scripts/compose.sh up -d litellm-redis litellm mlflow
```
Starts LiteLLM (the single gateway every AI call goes through — no agent
ever talks to OpenAI/Groq directly) and MLflow (tracks which prompt
versions are good enough to use). LiteLLM runs a real database migration
before it's ready to serve requests - a few seconds if it's run before on
this Postgres, up to a couple of minutes the very first time against a
genuinely fresh database. Wait for this to return before the next command
rather than guessing how long to wait:
```sh
curl http://localhost:4000/health/liveliness
```
Empty response means it's still migrating - just re-run the same command
again until you see a real reply.

```sh
python3 infra/scripts/provision-litellm-keys.py
```
Creates one API key per AI agent, each with its own spending limit and its
own list of allowed models. **Copy the 4 printed `LITELLM_KEY_AGENT_*`
lines into `.env`, and copy `LITELLM_KEY_AGENT_EXTRACTION`'s value again
into `LITELLM_EXTRACTION_KEY`** — same key, used by two different things:
the real Extraction agent inside `custodian-backend`, and the eval gate
below (which grades the same extraction prompt against 60 real test
invoices, so it authenticates as if it were that agent).

```sh
sh infra/scripts/compose.sh up deepeval-gate
```
Runs a real test: grades two versions of the invoice-reading prompt
against 60 real invoices with known correct answers. The good version
passes and gets marked usable; the bad version fails and gets blocked.
Takes a few minutes (real AI calls, rate-limited on purpose).

### Step 5 — Policy (check the rulebook is valid)

```sh
python3 infra/scripts/validate-cedar-policies.py
```
Checks the real approval rules in `policies/` are valid and produce the
right decisions. Should print `ACCEPTED` and exit with no error.

### Step 6 — Agent runtime + everything else

```sh
sh infra/scripts/compose.sh up -d
```
Starts everything else in one go: the AI agents themselves, the ledger,
the policy checker, the audit log, the kill switch, the sandbox, the web
console, and the dashboards. Compose figures out the right start order on
its own.

```sh
docker build -t custodian-sandbox-ocr:latest custodian-sandbox-ocr/
```
The one image `docker compose up` never builds on its own -
`custodian-sandbox-runner` spawns it dynamically by name (it's not a
compose service, since it needs to launch a fresh, isolated container per
OCR call, not stay running). Without this, any invoice-image upload or the
sandbox scenario below fails with `no such image`.

**A note on the OCR sandbox:** when the system reads a scanned invoice image
(an untrusted file from the outside world), that step runs inside
`custodian-sandbox-ocr`, which is already locked down at the Docker level
(no network, non-root, read-only filesystem, no Linux capabilities) *and*
applies a second, independent, kernel-enforced wall on top via
[Landlock](https://landlock.io) (through Microsoft's open-source
`agt-sandbox` library) — restricting the actual OCR code to only the two
file paths it needs, even ones Docker itself would otherwise allow. Same
idea as a bank keeping cash in a vault *inside* an already-locked building.
No setup needed here — Landlock is a plain Linux kernel feature the
container applies to itself automatically, not a separate Docker runtime
like some sandboxing tools (e.g. gVisor) require, so there's nothing to
configure. See `docs/scenarios/11-sandbox-isolation.md` to verify it for
real.

### Confirm everything is up

```sh
sh infra/scripts/compose.sh ps --format "table {{.Name}}\t{{.Status}}"
```
Every service should show `healthy`, except `custodian-om-ingestion` and
`custodian-spire-agent`, which don't have a healthcheck defined and should
just show `Up`.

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

**MCP gateway note — what this is and why it changed:** every AI agent in
this project can call "tools" (e.g. "write to the ledger", "run OCR on this
image"). Before any tool call is allowed to actually happen, it must pass
through one single checkpoint — so there's exactly one place that decides
"yes, this agent is really allowed to do this right now." That checkpoint is
called the MCP gateway.

The original plan was to use a project called IBM ContextForge for this. It
turned out to have two real problems: (1) its login endpoint was broken —
even a correctly-created admin account got rejected — a genuine bug in
ContextForge itself, not something this project misconfigured; and (2) even
setting the bug aside, this project's code never actually sent any tool call
through it, so it wasn't checkpointing anything even while it was running.

So it was replaced with a small, real, well-tested piece of Microsoft's
open-source `agent-governance-toolkit`, called `mcp_trust_proxy`. Unlike
ContextForge, this isn't a separate server with its own login page — it's a
Python library that runs inside `custodian-backend` itself
(`custodian-backend/app/mcp_trust.py`), so there's nothing extra to
misconfigure or that can fail to log in. It checks every real tool call
(`sandbox-ocr`, `create-ledger-entry`, `flag-for-review`) and also does
something the old plan didn't: it scans the tool call's own arguments for
prompt-injection attempts, not just the invoice text going in. See
`docs/scenarios/09-mcp-tool-poisoning-defense.md` to watch it block one for
real.

**OCR sandbox note — what this is and why it changed:** when the system
reads an uploaded invoice image, that's untrusted input from the outside
world, so the code that reads it (OCR) runs inside a locked-down,
throwaway container instead of the main backend process — if something in
the image is malicious, it's contained there.

The original plan was to use a tool called gVisor to lock that container
down further. gVisor needed a manual setup step in Docker Desktop's
settings — and Docker Desktop has a real, reproducible bug where it wipes
that exact settings section on every restart, deleting the gVisor setup
each time. That's a Docker Desktop bug, not something this project got
wrong, but it meant every student would hit it every time they restarted
Docker.

So this switched to a different real technology, Landlock, via the same
`agent-governance-toolkit`. Landlock is a feature already built into the
Linux kernel itself — nothing to install or configure, no Docker Desktop
setting to lose on restart. It still does the same job: even inside the
sandboxed container, the OCR code is only allowed to touch the two exact
files it needs, nothing else. See `docs/scenarios/11-sandbox-isolation.md`
to see it enforced for real.

## 5. First-run checklist

Run these after Step 6 of the first-run sequence to confirm the stack is
genuinely working, not just "containers up":

1. **Keycloak realm seeded** — `curl http://localhost:8180/realms/custodian/.well-known/openid-configuration` returns 200; the three demo users can log in at the console.
2. **OpenMetadata catalog populated** — http://localhost:8585, Explore tab shows the invoice and vendor tables with sensitivity tags.
3. **Cedar policies applied** — `python3 infra/scripts/validate-cedar-policies.py` exits 0; `curl -X POST http://localhost:8091/authorize ...` (see [`docs/scenarios/`](docs/scenarios/README.md)) returns real `Allow`/`Deny` decisions.
4. **LiteLLM reaches both providers** — `curl -H "Authorization: Bearer $LITELLM_MASTER_KEY" http://localhost:4000/health` shows both `custodian-reasoning` (OpenAI) and `custodian-routine`/`custodian-guardrail` (Groq) as healthy.
5. **Data loader completed** — check row counts directly: `docker exec custodian-postgres psql -U custodian_backend -d custodian_backend -c "select count(*) from invoices"` returns a real non-zero count.
6. **Eval gate ran for real** — MLflow's Prompt Registry (http://localhost:5500) shows at least one `PROMOTED` and one `BLOCKED` version tag under the registered prompt.
7. **Audit chain verifies** — `curl http://localhost:8094/verify` returns `{"valid": true, ...}`.
8. **Console reachable and authenticated** — http://localhost:3000, sign in as `controller.demo`, confirm the role badge shows `controller`.

## 6. Try the guardrails yourself

Once everything is up and the checklist above passes, go to
[`docs/scenarios/`](docs/scenarios/README.md) — 15 short, numbered, real
scenarios (run against your own live stack, not a demo) that each show one
governance control catching something. They're written to be followed in
order and to explain *why* each one matters, not just which command to run.

## 7. Troubleshooting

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
  Infisical correctly in Step 2.
- **`network not found` on `up`.** You skipped Step 0's
  `docker network create custodian-net`.
- **`/ocr` returns a Landlock/nono error.** `custodian-sandbox-ocr`
  refuses to run OCR unsandboxed if the host kernel doesn't support
  Landlock (needs Linux 5.13+) — an intentional hard failure, not a bug.
  Docker Desktop's own Linux VM supports this by default; this would only
  come up on an unusually old kernel.
- **Container OOM-kills under Node/JVM services** (Langfuse web/worker,
  MLflow, OpenMetadata). These images size their own runtime
  heap off total host memory, not the container's cgroup limit — if you've
  lowered any `deploy.resources.limits.memory` value below what's checked
  in, raise it back or add a matching heap-cap env var (see the comments
  next to `NODE_OPTIONS`/`--workers` in the relevant compose service).
- **Windows-only: WSL2 memory not actually raised.** `.wslconfig` changes
  need `wsl --shutdown` (not just closing Docker Desktop) before they take
  effect.
- **`custodian-spire-agent` restart-looping with "join token does not exist
  or has already been used".** Its one-time join token got used up (e.g.
  after a `docker compose down -v`). Same fix as Step 2: run
  `sh infra/scripts/setup-spire.sh` then `sh infra/scripts/compose.sh up -d
  --force-recreate spire-agent`.
- **A provisioning script fails with a 401 or "session not found".** The
  admin login session from `bootstrap-infisical.sh` is gone (e.g. the org
  was reset). Just re-run `bootstrap-infisical.sh` then the script that
  failed — no rush between the two, see Step 2.
