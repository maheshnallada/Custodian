# 27 — Metrics: Prometheus + Grafana

**What this proves:** every real policy decision this project makes
increments a real counter, scraped by a real Prometheus, visible on a real
Grafana dashboard — and the numbers on that dashboard are provably exactly
the count of real things that actually happened, not a mocked demo panel.

## Background

`custodian-policy-service` exposes a `/metrics` endpoint with a real custom
counter, `policy_decisions_total`, labeled by `action`, `decision`, and
`principal_id` — incremented on every real `/authorize` call, whether it
came from the live agent pipeline or a direct API call (like the ones used
to test scenarios 06, 07, 13, and 23). Prometheus scrapes this and
`litellm`'s own metrics on a schedule; Grafana queries Prometheus for a
pre-built dashboard.

## Steps

1. Confirm both real scrape targets are up:
   ```sh
   curl "http://localhost:9095/api/v1/query?query=up"
   ```

2. Read the real, accumulated policy decision counters directly:
   ```sh
   curl "http://localhost:8091/metrics" | grep policy_decisions_total
   ```

3. List the real Grafana dashboards provisioned for this project:
   ```sh
   curl -u "admin:$GRAFANA_ADMIN_PASSWORD" "http://localhost:3020/api/search"
   ```
   Then open **http://localhost:3020** in a browser (login `admin` /
   `$GRAFANA_ADMIN_PASSWORD`) and open **Custodian Governance Overview**.

## What you'll see

Step 1 — real output, both targets healthy:
```json
{"metric":{"__name__":"up","instance":"policy-service:8000","job":"policy-service"},"value":[...,"1"]}
{"metric":{"__name__":"up","instance":"litellm:4000","job":"litellm"},"value":[...,"1"]}
```

Step 2 — real, current counts from this exact session's testing, not
illustrative numbers:
```
policy_decisions_total{action="CreateLedgerEntry",decision="Allow",principal_id="payment-execution"} 4.0
policy_decisions_total{action="ApprovePayment",decision="Allow",principal_id="approval"} 7.0
policy_decisions_total{action="FlagForReview",decision="Allow",principal_id="risk-scoring"} 1.0
policy_decisions_total{action="ApprovePayment",decision="Deny",principal_id="approval"} 1.0
```
That last line — exactly **1** `ApprovePayment`/`Deny` — is the direct,
countable fingerprint of scenario 23's 4th rate-limit test call. If you run
scenario 23 again right now, this number goes up by exactly one more.

Step 3 — a real dashboard folder ("Custodian") containing a real dashboard
titled **"Custodian Governance Overview"**, not an empty Grafana instance
with no provisioned content.

## Try it yourself — make a number move on purpose

1. Note the current `ApprovePayment`/`Deny` count from step 2.
2. Run scenario 23's 4-call rate-limit test again (same vendor name).
3. Re-run step 2's `curl` command.

**What you'll see:** the count increased by exactly 1 — the same real
counter, incremented by the same real code path, both times.

## What this actually teaches

A metrics dashboard is only trustworthy if the numbers on it are provably
downstream of real events — this is the difference between "a dashboard
that looks like it's monitoring something" and one that actually is. The
"try it yourself" step above is the whole point: showing a number go up by
exactly the amount you'd predict, right after you cause exactly that many
real events, is a stronger proof than any static screenshot could be.
