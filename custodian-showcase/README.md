# Custodian Showcase

A standalone React site that presents Custodian, the governed multi-agent finance
operations platform in this repository. It runs with **no backend**: every page
uses simulated data modelled on the real system, so it can be hosted as a static
site and linked from a resume or portfolio.

The real operator console that talks to the live Docker stack lives in
[`../custodian-console`](../custodian-console).

## Pages

| Route | Purpose |
|---|---|
| `/` | Landing page: problem, approach, agent pipeline, six governance layers, tech stack |
| `/architecture` | LangGraph state machine, conditional routing, typed agent contracts, system topology, LLM routes, services |
| `/governance` | Each governance layer with its controls and the scenarios that prove it |
| `/demo` | Interactive pipeline simulator using the five real sample invoices |
| `/console` | Operator dashboard: pipeline KPIs, approvals queue, ledger and LLM spend, Cedar policies, kill switch |
| `/scenarios` | Governance scenarios, filterable by layer, with links to available documentation |

### What the demo shows

- Guardrail blocks a prompt-injection invoice before any agent acts.
- Presidio-style PII redaction of card, routing, name, email and phone.
- Simulated human-in-the-loop review illustrating the Cedar rules (tier >= 2
  above $5,000, two approvers for a first-seen vendor). The demo does not call
  the policy service.
- Settlement hold with a kill switch that can cancel the payment mid-hold.
- An in-browser SHA-256 hash-chain illustration with a "tamper" button and
  verification. This demonstration is separate from the live audit service.

## Run locally

```sh
cd custodian-showcase
npm install
npm run dev        # http://localhost:5173
npm run build      # static output in dist/
npm run lint
```

## Deploy

The app uses hash-based routing, so `dist/` works on any static host
(GitHub Pages, Netlify, Vercel, S3) without rewrite rules.

## Stack

React 19, Vite, React Router, Tailwind CSS v4, Recharts, Lucide icons.
