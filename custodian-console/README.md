# Custodian Operator Console

The operator console is the Next.js interface for the live Custodian stack.
It provides access to invoice submission and pipeline runs, human approvals,
audit records, ledger balances and spend, policies, and the kill switch.
Authentication uses Keycloak through NextAuth.

## Run with the stack

Follow the [project setup](../README.md) to start the services, then open
<http://localhost:3000>. See [access details](../CREDENTIALS.md) for the
available service URLs and local accounts.

The console depends on the backend, Keycloak, and other services. Starting the
frontend alone does not provide a working invoice pipeline. Configuration for
the container is defined in
[`docker-compose.app.yml`](../infra/compose/docker-compose.app.yml).

## Development

```sh
cd custodian-console
npm ci
npm run dev
```

For local development, configure NextAuth, Keycloak, and service endpoints for
your environment. The server-side endpoint defaults are listed in
[`lib/config.ts`](lib/config.ts), and the Keycloak environment variables are
used in the [authentication route](app/api/auth/%5B...nextauth%5D/route.ts).
Keep credentials out of version control.

For a standalone, simulated presentation that does not require the live
services, see the [React showcase](../custodian-showcase/README.md).
