# Changelog (documentation runs)

Newest first. Each entry records what changed in the system, why, which docs were updated, and the last commit documented, so the next `/document` run knows where to start.

---

## 2026-11-21: first full documentation run

**Commits documented:** the whole history, up to **`4cd3567`** (merge of PR #5) on `main`.

**What exists, in the order it was built:**

| PR | Branch | What it added, plainly |
|---|---|---|
| — | (initial) | Monorepo skeleton: four front-end shells, the server, shared packages, tooling, first ADRs |
| #1 | `feat/ledger-foundation` | Podman database, config checks, key handling, test setup, and the **double-entry ledger** with database-enforced rules |
| #2 | `feat/merchants-api-keys` | **Merchants**, pricing and fee maths, **API keys** (test/live), the HTTP app and authentication, the `create-merchant` command |
| #3 | `feat/payment-intents` | The **job queue** and worker, the **event log**, the **rail interface + simulated rail**, **payment intents** and their lifecycle, the public API with idempotency keys and OpenAPI |
| #4 | `feat/webhooks` | **Webhook endpoints**, signed delivery with retries, SSRF-safe URL checks, the events API |
| #5 | `fix/review-findings` | 16 review fixes: race conditions in jobs and idempotency, an IPv6 SSRF bypass, partition TRUNCATE guards, a stricter ledger rule, bounded webhook reply reads, and others (see ADR 0007) |

**Why:** an MVP of a Stripe-like gateway for Sudan, where "paid" means "the rail confirmed it", ready to connect a real rail once access is granted.

**Docs created:** `README.md` and `01`–`10`, all new, with Mermaid diagrams:
- architecture flowcharts
- a UML class diagram
- payment, ledger, webhook and idempotency sequence diagrams
- payment intent, attempt and job state diagrams
- an ER diagram of all 14 tables

**Last documented commit:** `4cd3567`
