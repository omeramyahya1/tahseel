# 1. Overview: the problem, the solution, the scope

## The problem

Sudan has working bank transfer systems again: the Central Bank's switch (EBS), the Bankak app, and mobile wallets. What's missing is a simple way for a business to **know automatically that it got paid**.

Today a shop typically:
1. tells the customer its bank account number (BBAN),
2. waits for the customer to send a **screenshot** of the transfer receipt (or a transaction ID),
3. checks it by hand, and hopes the screenshot isn't fake.

That doesn't work for online shops, apps or anything automated.

## The solution

Tahseel sits between merchants and the banking rails and offers what Stripe offers elsewhere:
- **An API**: a merchant's software creates a payment and asks the payer to pay.
- **Confirmation from the source**: Tahseel only marks a payment as paid when the **rail** (the bank network) confirms it. Nothing the payer sends counts as proof.
- **Notifications**: signed webhooks tell the merchant's server the moment something happens.
- **Records**: every confirmed payment and every fee is written to a double-entry ledger that the database itself protects from edits.

The money flow is **direct**: payer's account → merchant's account. Tahseel never holds funds. It earns a **fee** per successful payment, which it records as money the merchant owes and bills separately.

## What exists today (the MVP core)

| Built | Not built yet |
|---|---|
| Ledger with database-enforced accounting rules | A real bank or rail connection (talks with NTC and EBS are ongoing) |
| Merchants, pricing, API keys (test and live) | Merchant dashboard, hosted checkout page, ops console (only empty app shells) |
| Marketing website in Arabic and English, plus a docs site shell ([11](11-marketing-site.md)) | Real contact details, legal pages, partner agreements (the site uses placeholders and says "coming soon") |
| Payment intents, the full payment lifecycle | Refunds, payouts, reconciliation against bank statements |
| A **simulated rail** for test mode | Fee billing (fees are recorded, not yet invoiced) |
| Events, signed webhooks with retries | Production hosting, HSM, separate database roles |
| Public API with OpenAPI spec, idempotency keys | USD support (deliberately a separate ledger later) |

**Live mode** exists in the API, but confirming a live payment returns `rail_unavailable` until a real rail is connected.

## Regulatory frame (short)

- **Regulator:** the Central Bank of Sudan (CBoS). Every bank or wallet integration needs its prior written approval.
- **Standard reference:** a 2014 CBoS circular for "switch operators". It asks for audit logs, unique transaction IDs, fraud checks, backup and test environments, dispute handling, and **75 transactions per second**.
- **Security baseline:** PCI DSS v4.0.1 controls are used as the baseline. No card numbers ever enter the system, so card-data rules don't apply.
- **Payment model:** follows ISO 20022, the standard NIPS (the Central Bank's upcoming instant payment system) uses.

## Glossary

| Term | Meaning, in plain words |
|---|---|
| **Merchant** | The business getting paid (a shop, an app). Tahseel's customer. |
| **Payer** | The person paying the merchant. |
| **Rail** | The bank network that actually moves money (e.g. NIPS, EBS, a wallet). Tahseel talks to rails through **connectors**. |
| **Simulated rail** | A fake rail used in test mode. The payer's phone number decides what it does (succeed, decline, no answer). |
| **Request to pay (RTP)** | A message from the merchant's side asking the payer's bank to prompt the payer to pay. In ISO 20022 it's called `pain.013`. |
| **Payment intent** (`pi_…`) | Tahseel's record of "this merchant wants this amount". It moves through states: `requires_confirmation` → `processing` → `succeeded`, or ends `canceled` or `expired`. |
| **Payment attempt** (`pa_…`) | One try at collecting a payment intent: one request to pay sent to one payer. A declined attempt can be followed by a new one. |
| **Confirm** | The merchant's call that says "ask this payer to pay". It starts an attempt. |
| **Piasters** | 1 SDG = 100 piasters. All amounts are whole numbers of piasters (e.g. `150000` = 1,500.00 SDG). That avoids rounding errors. |
| **Fee** | What Tahseel charges per successful payment: a percentage plus a fixed amount, with an optional minimum and maximum. |
| **Ledger** | The accounting book. Every money-related fact is written as balanced debit and credit lines, and the database refuses edits. |
| **Journal / posting** | One ledger entry (journal) made of two or more lines (postings) that add up to zero. |
| **Test mode / live mode** | Two separate worlds. Test keys (`sk_test_…`) only see test data and use the simulated rail. Live keys (`sk_live_…`) only see live data. |
| **API key** | The secret a merchant's server uses to call Tahseel. Tahseel only stores a fingerprint of it. |
| **Idempotency key** | A unique label the merchant puts on each request, so if the network drops and they retry, Tahseel doesn't do it twice. |
| **Event** (`evt_…`) | A record that something happened, e.g. `payment_intent.succeeded`. |
| **Webhook** | Tahseel calling the merchant's server to deliver an event. It's signed, so the merchant can prove it came from Tahseel. |
| **Webhook endpoint** (`we_…`) | A URL the merchant registered to receive webhooks. |
| **Job / queue** | A unit of background work (send a request to pay, deliver a webhook), stored in the database and processed by the **worker**. |
| **Outbox** | The rule that background work is saved in the *same* database transaction as the change that caused it, so neither can happen without the other. |
| **Transaction (database)** | A group of database changes that all succeed or all fail together. |
| **Migration** | A versioned script that changes the database structure (`server/migrations/0000…0011`). |
| **ADR** | Architecture Decision Record: a short document explaining a big decision and why (`docs/adr/0001…0007`). |
| **SSRF** | An attack where a server is tricked into calling internal addresses. Webhook URLs are checked to prevent it. |
| **i18n** | "Internationalisation": making a site work in several languages. The website has Arabic (`/`) and English (`/en/`). |
| **RTL / LTR** | Right-to-left (Arabic) and left-to-right (English) writing direction. The website flips its layout with the language. |
| **Astro / Starlight** | Astro builds the website's pages ahead of time. Starlight is its add-on for the developer docs at `/docs/`. |
| **Reduced motion** | A device setting (`prefers-reduced-motion`) asking websites not to animate. The website respects it. |
| **ULID** | The ID format used everywhere: unique, and roughly sortable by creation time. Public IDs carry a prefix (`pi_`, `pa_`, `evt_`, `we_`). |
