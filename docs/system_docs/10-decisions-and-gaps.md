# 10. Key decisions, and what's left

## The decisions in one page

Each line links a big choice to its ADR (in `docs/adr/`) and the reason, in a sentence.

| ADR | Decision | Why, in plain words |
|---|---|---|
| 0001 | Record decisions as ADRs | The regulator and future teammates need to see *why*, not just *what* |
| 0002 | One TypeScript monolith, two processes, Postgres for everything (no Kafka, no microservices) | One developer can run it; the database does queueing and accounting reliably |
| 0003 | Append-only double-entry ledger with rules enforced by the database; balances always computed | A bug can't corrupt the books; no contention on shared balance rows |
| 0004 | PCI DSS v4.0.1 baseline with no card data; ISO 20022 model; ISO 8583 deferred | Meets what the regulator cares about without card-industry overhead |
| 0005 | `payment_intent` API, test/live modes, idempotency keys required, processing intents expire only on the rail's word | Stripe-like familiarity; safe retries; never mark a paid payment as expired |
| 0006 | Signed webhooks via the outbox, ~3 days of retries, SSRF-safe URLs | Merchants can trust and verify notifications; nothing is lost |
| 0007 | Review hardening: transaction-ID ledger check, idempotency claim ownership, encrypted stored secrets, claim-generation job acks | Closes race conditions found in review, at the database level |

## How the decisions fit together

What this shows: the chain of ideas that makes "paid means paid" trustworthy.

```mermaid
flowchart LR
  A["Only the rail confirms payment"] --> B["Outbox: change + job + event<br/>commit together"]
  B --> C["Ledger journal in the<br/>same transaction"]
  C --> D["Database enforces balance,<br/>states, append-only"]
  B --> E["Signed webhook,<br/>retried until delivered"]
  D --> F["Auditable record"]
  E --> G["Merchant acts on<br/>verified notice"]
```

## Product decisions made along the way

- **Fund flow:** payer → merchant directly. Tahseel never holds funds and accrues fees, billed later.
- **Fee model:** percentage + fixed, with optional minimum and maximum, rounded half-up to whole piasters, never more than the payment.
- **Expiry:** 15 minutes by default; the merchant can choose between 1 minute and 7 days.
- **Payer identification:** a Sudanese mobile number (`+249` + 9 digits). Other alias types can come later.
- **Webhook replay** after a client timeout returns the signing secret again (it's stored encrypted).
- **Docs:** these plain-language docs are regenerated with `/document`. `docs/` is in `.gitignore`, but the files were committed once, so git still tracks them.
- **Website languages:** Arabic is the default at `/`, English at `/en/`, developer docs English-only at `/docs/`. Routing is by hand, because Astro's language setting would also make the docs Arabic-first. The docs language is `en-US` so Astro doesn't block `/en/` ([11](11-marketing-site.md)).
- **Website scope:** information only. Contact details but no form, so no backend and no personal data collected. Light mode only.
- **Website motion:** plain CSS, IntersectionObserver and Canvas, with no animation library. It always respects "reduce motion" and works without JavaScript.
- **Website fonts:** Inter and IBM Plex Sans Arabic, bundled with the site. The logo's typefaces stay inside the logo.
- **Partners on the website:** Bankak, Fawry and Cashi are shown with their logos and "coming soon" until each integration is live and CBoS-approved.

## What's left

### Before any real money moves
- [ ] Connect a real rail (NIPS / EBS / a wallet), with CBoS written approval
- [ ] Status polling for payments stuck in `processing` if a rail never reports
- [ ] Reconciliation against rail statements (the `reconciled_at` column is already there)
- [ ] Egress proxy for webhooks (DNS rebinding)
- [ ] Separate database roles; hash-chained audit log
- [ ] HSM or KMS for keys; decide on in-country hosting
- [ ] Load test to ~5× the circular's 75 transactions per second

### Product features
- [ ] Merchant dashboard (onboarding, keys, payments, webhook logs)
- [ ] Hosted checkout page and payment links
- [ ] Ops console with two-person approval for sensitive actions
- [ ] Refunds; fee invoicing; webhook secret rotation, manual redelivery, auto-disable
- [ ] Fraud and risk rules (`modules/risk`)
- [ ] Generated merchant SDK (`packages/sdk`)

### Website, before launch
- [ ] Replace the placeholders: email, phone, WhatsApp, site address `tahseel.example`, API address `api.tahseel.example` in the code samples
- [ ] Write the Privacy and Terms pages (the footer links point to `#`)
- [ ] Have a native speaker review the Arabic copy
- [ ] Get written permission for the Bankak, Fawry and Cashi logos. `fawry.png` is ~200 KB and worth shrinking.
- [ ] The trust card "Audit logs" says sensitive operations need two-person approval. That is the design, but the ops console that enforces it isn't built yet. Make sure it exists, or soften the wording, before launch.
- [ ] A share image, if a large social-media preview is wanted (the card is plain `summary` today)
- [ ] Remove the root `logo/` folder (uncropped originals; the cropped copies are in `apps/web/src/assets/brand/`)
- [ ] Real developer docs in `/docs/` (today one "Getting started" page)

### Open questions for the business
- Is in-country hosting required by CBoS?
- Which bank or wallet is the first real rail, and does it offer an API, statement files, or neither?
- Licensing path: technical provider under a licensed partner, own FIMP licence, or a new PSP category?
