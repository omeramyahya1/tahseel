# Tahseel: system documentation (start here)

These docs explain the whole system in plain language: what it does, how it's built, and how the parts work together. You shouldn't need to read the code. Every diagram is Mermaid, which renders on GitHub and in VS Code (Markdown preview).

> `docs/` is listed in `.gitignore`, but these files were committed once (commit `aefaf8e`), so git still tracks edits to them. They are regenerated with the `/document` command in Claude Code.

## The one-minute version

Tahseel is a **payment gateway for Sudan**, like Stripe but for Sudanese bank transfers.

1. A **merchant** (an online shop, an app) asks Tahseel's API: "I need 1,500 SDG from a customer."
2. Tahseel creates a **payment intent**: a record of that request.
3. The merchant gives Tahseel the **payer's phone number**. Tahseel asks the payer's bank, over a **payment rail**, to send a "request to pay" to the payer's banking app.
4. The payer approves. **The bank tells Tahseel** the money moved, straight from the payer's account to the merchant's account. Tahseel never holds the money.
5. Tahseel marks the payment **succeeded** and records it in a tamper-proof **ledger**, together with the fee the merchant owes.
6. Tahseel **notifies the merchant** with a signed **webhook** (a message to the merchant's server), so they can ship the order.

The key promise: **a payment is "paid" only when the bank says so.** That replaces today's habit of trusting a screenshot of a transfer receipt.

Today no real bank is connected yet. A **simulated rail** plays the bank's part in test mode.

There is also a public **marketing website** in Arabic and English (`apps/web`) that explains all this to merchants. See [11-marketing-site.md](11-marketing-site.md).

```mermaid
flowchart LR
  Payer(["Payer's phone"])
  Merchant(["Merchant's server"])
  subgraph Tahseel
    API["API"]
    Worker["Worker"]
    DB[("PostgreSQL")]
  end
  Rail{{"Payment rail<br/>(simulated today)"}}

  Merchant -- "1. create + confirm payment" --> API
  API -- "save" --> DB
  Worker -- "2. request to pay" --> Rail
  Rail -- "3. ask payer" --> Payer
  Payer -- "4. approves" --> Rail
  Rail -- "5. paid" --> Worker
  Worker -- "6. record + ledger" --> DB
  Worker -- "7. signed webhook" --> Merchant
```

## Reading order

| # | File | Read it to understand… |
|---|---|---|
| 1 | [01-overview.md](01-overview.md) | The problem, what's built, what isn't, and a **glossary** of every term |
| 2 | [02-architecture.md](02-architecture.md) | The pieces (apps, server, database) and how they connect |
| 3 | [03-payment-flow.md](03-payment-flow.md) | A payment from start to finish, step by step, with its state machines |
| 4 | [04-data-model.md](04-data-model.md) | Every database table and what it's for |
| 5 | [05-ledger.md](05-ledger.md) | The accounting book: double-entry, and why it can't be tampered with |
| 6 | [06-jobs-events-webhooks.md](06-jobs-events-webhooks.md) | Background work, events, and how merchants are notified |
| 7 | [07-api.md](07-api.md) | The public API: endpoints, keys, idempotency, errors, a worked example |
| 8 | [08-security.md](08-security.md) | How keys, secrets, data and webhooks are protected, and what's still open |
| 9 | [09-running-and-testing.md](09-running-and-testing.md) | How to run it locally, and how it's tested |
| 10 | [10-decisions-and-gaps.md](10-decisions-and-gaps.md) | The big decisions (ADRs) in one page, plus the to-do list before production |
| 11 | [11-marketing-site.md](11-marketing-site.md) | The public website: Arabic/English, right-to-left layout, animations, brand and content rules |
| — | [CHANGELOG.md](CHANGELOG.md) | What was built and changed, in order |
