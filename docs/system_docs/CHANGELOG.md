# Changelog (documentation runs)

Newest first. Each entry records what changed in the system, why, which docs were updated, and the last commit documented, so the next `/document` run knows where to start.

---

## 2026-12-08: the marketing website

**Commits documented:** `4cd3567..f2608af` on branch `feat/marketing-site`:
- `aefaf8e` and `ecfaf34`: these docs were committed, then `docs/` was added to `.gitignore`
- 5 commits that build the site
- 6 commits that fix code-review findings

**What changed, plainly:**
- **New public website** (`apps/web`) in **Arabic** at `/` (right-to-left, the default) and **English** at `/en/`. One page, with these sections:
  - an animated hero of a payment network
  - how it works
  - an integrations diagram with Bankak, Fawry and Cashi marked "coming soon"
  - four solution cards
  - developer code samples
  - trust, pricing and contact
- **Brand:** cropped logo files, a favicon, colour tokens, and self-hosted Inter and IBM Plex Sans Arabic fonts. The developer docs at `/docs/` use the brand colours.
- **A routing workaround:** the docs language is `en-US`, because plain `en` made Astro return 404 for `/en/`.
- **Review fixes:**
  - the webhook sample no longer throws, or accepts a missing timestamp
  - code tabs show without JavaScript
  - "reduce motion" also stops transitions and reacts to live changes
  - partner labels in the hero say "coming soon"
  - the CBoS trust title no longer sounds like a compliance claim
  - Arabic checkmarks are no longer mirrored
  - a plain social card is used, since there's no share image yet
- **Tooling:** Biome now skips SVGs, understands Tailwind, and allows "unused" variables in `.astro` files, which it can't see being used.

**Why:** merchants need a public face that explains "payments confirmed at the source", in Arabic first, without promising anything ahead of the Central Bank of Sudan.

**Docs updated:**
- `11-marketing-site.md` (new)
- `README.md`: the one-minute version, the reading order, and a corrected note about git tracking
- `01-overview.md`: scope table and glossary (i18n, RTL/LTR, Astro/Starlight, reduced motion)
- `02-architecture.md`: the apps diagram and text, the technology table
- `06-jobs-events-webhooks.md`: the website's copy of the signature check
- `09-running-and-testing.md`: `dev:web` and how the site is checked
- `10-decisions-and-gaps.md`: website decisions and a pre-launch checklist

**Last documented commit:** `f2608af`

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
