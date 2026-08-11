# Scenarios — try the guardrails yourself

Each file below is a short, self-contained script: run a few real commands
against the running stack, and see a real governance control catch
something (or correctly let something through). Every one of them was
actually run against a live system before being written down — the
commands and outputs shown are real, not illustrations.

**Before you start:** finish the whole [main README](../../README.md) setup
(through Step 6, "Confirm everything is up") so every service is healthy.
These scenarios talk to the real running containers — they don't work
against a partially-started stack.

You can run them in any order — each one is independent — but reading them
in this order tells the project's story: submit a normal invoice, watch it
get paid, then work through each layer that would have stopped it if
something were wrong.

| # | Scenario | What it proves | Governance layer |
|---|---|---|---|
| 01 | [End-to-end happy path](01-end-to-end-happy-path.md) | A real invoice can go all the way from submission to a paid ledger transaction. | (the baseline — start here) |
| 02 | [Identity & credential brokering](02-identity-credential-brokering.md) | The ledger password is never stored inside the agent — it's fetched fresh from a vault right before each use. | Identity |
| 03 | [PII redaction](03-pii-redaction.md) | Personal/financial details in an invoice get blanked out before they're written to the permanent audit log. | Data |
| 04 | [Eval gate — a good prompt passes](04-eval-gate-real-pass.md) | Before a prompt version goes live, it's graded against real data — and a good one really does pass. | Model |
| 05 | [Eval gate — a bad prompt fails](05-eval-gate-real-failure.md) | The same gate really does block a worse prompt, not just approve everything. | Model |
| 06 | [Policy change accepted](06-policy-change-accepted.md) | The real policy rulebook (Cedar) passes a real validation check before it's trusted. | Policy |
| 07 | [Policy change rejected](07-policy-change-rejected.md) | The same validator genuinely blocks a bad policy change — both an obvious mistake and a subtle one. | Policy |
| 08 | [Prompt injection defense](08-prompt-injection-defense.md) | Hidden instructions stuffed into an invoice get caught before any AI agent acts on them. | Agent Runtime |
| 09 | [Tool-poisoning defense](09-mcp-tool-poisoning-defense.md) | An AI agent can't use a tool it wasn't given permission to use — checked three independent ways. | Agent Runtime |
| 10 | [Agent-to-agent delegation boundary](10-a2a-delegation-boundary.md) | When one AI agent asks a second one for a "second opinion," the second agent still can't do more than it's normally allowed to. | Agent Runtime |
| 11 | [Sandbox isolation](11-sandbox-isolation.md) | The container that reads scanned invoice images has no internet access, no admin rights, and can't write outside its scratch space. | Agent Runtime |
| 12 | [Cost-cap enforcement](12-cost-cap-enforcement.md) | Each AI agent can only use the models it's allowed to, and can only spend up to its daily budget. | Model / Operations |
| 13 | [Kill switch — manual trip](13-kill-switch-manual.md) | An operator can press a button that overrides everything else, immediately. | Operations |
| 14 | [Kill switch — automatic triggers](14-kill-switch-automatic.md) | The kill switch also trips itself, with no human involved, when something looks wrong. | Operations |
| 15 | [Audit log tamper resistance](15-audit-log-tamper-resistance.md) | The audit log detects it if someone tries to secretly edit or delete a past entry. | Operations |

A few things that hold true across all 15:

- Every command is copy-pasteable as-is from the repo root, in the same
  POSIX shell (Git Bash on Windows) used for the main setup.
- "What you'll see" is the real output from actually running the command —
  if your output differs in a value (an amount, a timestamp, an ID) that's
  fine; if it differs in *shape* (e.g. you get `Allow` where the doc says
  `Deny`), something in your setup is different from a fresh install and
  worth investigating before moving on.
- None of these scenarios modify anything permanently except 13, 14, and 15
  (kill-switch trips, a deliberately tampered audit object) — each of those
  files tells you how to put things back.
