# 3. A payment, from start to finish

This is the heart of the system. The example: a shop wants **1,500.00 SDG** (`150000` piasters) from a customer whose phone is `+249912345678`.

## Step by step

1. **Create.** The merchant's server calls `POST /v1/payment_intents` with the amount. Tahseel saves a payment intent in state `requires_confirmation`, with an expiry (15 minutes unless the merchant sets one between 1 minute and 7 days).
2. **Confirm.** The merchant calls `POST /v1/payment_intents/{id}/confirm` with the payer's phone number. Tahseel creates a **payment attempt**, moves the intent to `processing`, and queues a "send request to pay" job. It answers the merchant immediately; it doesn't wait for the bank.
3. **Request to pay.** The worker picks up the job and sends the request to the rail. The rail prompts the payer in their banking app.
4. **The rail answers.** It says succeeded, declined or expired. That answer arrives as another job (a real rail would call back; the simulated rail queues it itself).
5. **Apply the answer.** On success, in **one database transaction**, Tahseel:
   - marks the intent `succeeded`,
   - computes and stores the fee,
   - writes the ledger entry,
   - records the `payment_intent.succeeded` event.
6. **Notify.** The event fans out to the merchant's webhook endpoints, and the worker delivers a **signed** HTTP POST to each.

## The same flow as a sequence diagram

What this shows: who talks to whom, and in what order. Dotted arrows are replies.

```mermaid
sequenceDiagram
  autonumber
  participant M as Merchant server
  participant A as Tahseel API
  participant DB as PostgreSQL
  participant W as Tahseel worker
  participant R as Rail (simulated)
  participant P as Payer's bank app

  M->>A: POST /v1/payment_intents {amount: 150000}
  A->>DB: insert intent (requires_confirmation) + event "created"
  A-->>M: 200 {id: pi_…, status: requires_confirmation}

  M->>A: POST /v1/payment_intents/pi_…/confirm {payer.alias}
  A->>DB: one transaction: new attempt, intent → processing,<br/>job "request_to_pay", event "processing"
  A-->>M: 200 {status: processing}

  W->>DB: claim job "request_to_pay"
  W->>R: requestToPay(amount, merchant account, payer alias, expiry)
  R-->>W: railReference (sim_…)
  R->>P: "Shop X requests 1,500 SDG"
  P-->>R: payer approves
  R->>DB: job "rail_status" (outcome: succeeded)

  W->>DB: claim job "rail_status"
  W->>DB: one transaction: intent → succeeded, fee,<br/>ledger journal, event "succeeded"
  W->>DB: dispatch event → webhook deliveries
  W->>M: POST signed webhook "payment_intent.succeeded"
  M-->>W: 2xx (received)
```

Steps 3–4 take about **2 seconds** with the simulated rail. With a real rail they take as long as the payer needs to approve.

## Payment intent states

What this shows: every state a payment intent can be in, and what moves it. The database itself refuses any move not drawn here.

```mermaid
stateDiagram-v2
  [*] --> requires_confirmation: create
  requires_confirmation --> processing: confirm (merchant)
  requires_confirmation --> canceled: cancel (merchant)
  requires_confirmation --> expired: expiry time passed (Tahseel's clock)
  processing --> succeeded: rail says paid
  processing --> requires_confirmation: rail says declined<br/>(merchant may retry)
  processing --> expired: rail says request expired
  succeeded --> [*]
  canceled --> [*]
  expired --> [*]
```

Things worth knowing:
- **A decline isn't the end.** The intent goes back to `requires_confirmation` with `last_payment_error` set (e.g. `payer_declined`). The merchant can confirm again, perhaps with another phone number, until it expires.
- **A `processing` payment is never expired by Tahseel's clock.** Only the rail can say "the request expired". Otherwise Tahseel could mark a payment expired just as the payer approved it, and money would have moved with no record of it.
- **Cancel only works before confirming.** Once a request to pay is out, it can't be called back.
- `succeeded`, `canceled` and `expired` are final.

## Payment attempt states

What this shows: each confirm creates one attempt, which is one request to pay. This lets a late answer about an *old* attempt be safely ignored.

```mermaid
stateDiagram-v2
  [*] --> pending: confirm creates it
  pending --> sent: rail accepted the request
  pending --> succeeded
  pending --> declined: e.g. unknown alias
  pending --> expired
  sent --> succeeded: payer approved
  sent --> declined: payer declined
  sent --> expired: payer never answered
  succeeded --> [*]
  declined --> [*]
  expired --> [*]
```

If the rail reports the same outcome twice, the second report changes nothing ("duplicate"). If a report doesn't fit the intent's current state, Tahseel stops and flags it rather than guess, because real money might be involved.

## What exactly happens on success (one transaction)

All of these are saved together, or none of them is:

| Change | Example |
|---|---|
| Intent status → `succeeded`, `succeeded_at` set | |
| Fee computed from the merchant's pricing and stored | 1.5% + 1.00 SDG on 10,000 SDG → `15100` piasters |
| Attempt status → `succeeded`, rail reference stored | `sim_64a8…` |
| A row in the transition history | `processing → succeeded, reason: rail_confirmed` |
| Ledger journal (see [05-ledger.md](05-ledger.md)) | money-collected and fee lines |
| Event `payment_intent.succeeded` + a dispatch job | delivered to webhooks shortly after |

## Testing payments without a bank

In **test mode**, the payer's phone number tells the simulated rail what to do:

| Payer alias | What happens |
|---|---|
| `+249900000001` | Succeeds (about 2 s later) |
| `+249900000002` | Payer declines → back to `requires_confirmation` |
| `+249900000003` | Payer never answers → `expired` at the expiry time |
| `+249900000004` | Rail refuses: unknown alias → treated as a decline |
| any other `+249…` number | Succeeds |

If a simulated answer would arrive *after* the expiry time, it becomes an expiry instead, the way a real rail would behave.

In **live mode**, confirm returns `503 rail_unavailable` for now.
