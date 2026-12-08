# 6. Background work, events and webhooks

## The core idea: the "outbox"

**Problem:** suppose Tahseel saves "payment succeeded" and then, separately, sends a webhook. If the server crashes in between, the merchant is never told. If it sends first and the save then fails, the merchant is told about a payment that isn't recorded.

**Solution (the outbox pattern):** never do the follow-up work directly. Save a **job** describing it, *in the same database transaction* as the change. Either both are saved or neither is. The worker then picks up the job and does the work, retrying until it succeeds.

```mermaid
flowchart LR
  subgraph tx["One database transaction"]
    C["Business change<br/>(e.g. intent → succeeded)"]
    E["Event row<br/>payment_intent.succeeded"]
    J["Job row<br/>dispatch_event"]
  end
  tx -->|COMMIT| Q[("jobs table")]
  Q -->|worker claims| H["Job handler runs"]
  H -->|success| D["job: done"]
  H -->|error| R["job: retry later"]
```

## Jobs and queues

A **job** is a row in the `jobs` table: which queue, what kind of work, a small payload, when to run it, and how many tries so far.

| Queue | Job kinds | Concurrency | What for |
|---|---|---|---|
| `rail:simulated` | `request_to_pay`, `rail_status` | 5 | Talk to the rail; apply its answers. Each future real rail gets its own queue. |
| `events` | `dispatch_event` | 10 | Turn each event into webhook deliveries |
| `webhooks` | `deliver_webhook` | 20 | POST events to merchant URLs |

How the worker takes a job (the "claim"):
- It locks a batch of due jobs with `FOR UPDATE SKIP LOCKED`. Several workers can run side by side without ever grabbing the same job.
- A claimed job is **locked for 60 seconds**. If the worker dies, the job becomes claimable again afterwards.
- Each claim increments `attempts`, which also acts as the claim's "generation". A worker that comes back late, after its job was reclaimed, can't overwrite the new worker's result (review fix).

What this shows: the lifecycle of one job.

```mermaid
stateDiagram-v2
  [*] --> pending: enqueued (inside a transaction)
  pending --> running: claimed by a worker (lock 60 s)
  running --> done: handler succeeded
  running --> pending: handler failed, retry later
  running --> running: lock expired, another worker reclaims it
  running --> dead: failed on its last allowed attempt
  done --> [*]: pruned after 7 days
  dead --> [*]: kept for inspection
```

- **Retry timing:** by default 2^attempts seconds (2 s, 4 s, 8 s, …), capped at 1 hour, with a little randomness. Default limit: 10 attempts. A handler can ask for a specific delay (webhooks do).
- **Jobs may run more than once** (e.g. after a crash). Every handler is therefore written to be **idempotent**: running it twice has the same effect as once.
- **Shutdown is graceful.** On stop, the worker finishes what it's doing. Jobs it claimed during shutdown go back to the queue untouched (review fix).

### Timers in the worker

| Every | Task |
|---|---|
| 5 s | Expire `requires_confirmation` payment intents past their expiry time |
| 1 h | Create next months' event partitions; check every partition has its guard |
| 1 h | Delete `done` jobs older than 7 days and idempotency keys older than 24 h |

## Events

An **event** records that something happened, with a snapshot of the API object at that moment.

Event types today:
- `payment_intent.created`
- `payment_intent.processing`
- `payment_intent.succeeded`
- `payment_intent.payment_failed` (a decline)
- `payment_intent.canceled`
- `payment_intent.expired`

Example (this is exactly what a webhook delivers):

```json
{
  "id": "evt_01M7YRB2…",
  "object": "event",
  "type": "payment_intent.succeeded",
  "livemode": false,
  "created_at": "2026-11-21T10:15:02.120Z",
  "data": { "object": { "id": "pi_01M7YR…", "status": "succeeded", "amount": 150000, "fee": 2350, "…": "…" } }
}
```

Merchants can also read events with `GET /v1/events`, which helps if a webhook was missed. The `events` table is split by month ("partitions"), so old data stays manageable. A catch-all partition makes sure an event write never fails, even if a month's partition is missing.

## Webhooks

### Fan-out, then delivery

What this shows: how one event reaches each subscribed merchant URL, and what happens on failure.

```mermaid
sequenceDiagram
  participant W as Worker (events queue)
  participant DB as PostgreSQL
  participant D as Worker (webhooks queue)
  participant M as Merchant URL

  W->>DB: find endpoints subscribed to this event type
  W->>DB: one delivery row + one deliver job per endpoint<br/>(unique per event+endpoint: never doubled)
  D->>DB: claim deliver job
  D->>D: re-check URL safety (no internal addresses)
  D->>M: POST event JSON + Tahseel-Signature header (10 s timeout)
  alt 2xx response
    M-->>D: 200 OK
    D->>DB: delivery succeeded, attempt logged
  else error, timeout, redirect or non-2xx
    M-->>D: 500 / no answer
    D->>DB: attempt logged, retry on schedule
  end
```

### Retry schedule

If the merchant's server doesn't answer with a 2xx, Tahseel tries again after growing gaps:

| Retry | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9–12 |
|---|---|---|---|---|---|---|---|---|---|
| Wait | 1 min | 5 min | 15 min | 30 min | 1 h | 2 h | 4 h | 8 h | 12 h each |

That's **13 attempts over about 2.7 days**. After that the delivery is marked `failed`. The endpoint stays enabled; auto-disabling isn't built yet.

### Proving a webhook came from Tahseel (the signature)

Each endpoint has its own secret (`whsec_…`), shown **once** when it's created. Every delivery carries:

```
Tahseel-Signature: t=1795255000,v1=5f2b…(64 hex characters)
```

- `t` is the send time (Unix seconds).
- `v1` is `HMAC-SHA256(secret, "<t>.<raw request body>")`.

The merchant recomputes `v1` with their secret over the exact raw body. If it matches, and `t` is within 5 minutes of now (so old messages can't be replayed), the webhook is genuine. Tahseel's own reference check is `verifyWebhookSignature()` in `server/src/modules/webhooks/signature.ts`. The website's Developers section shows the same check in Node.js for merchants to copy. Keep it in step with the server ([11-marketing-site.md](11-marketing-site.md)).

### Other webhook rules
- At most **16 endpoints** per merchant per mode.
- An endpoint subscribes to specific event types, or `["*"]` for all.
- Redirects are **never** followed, and count as failures.
- Only the first **1 KB** of a merchant's reply is read and stored. A huge reply can't hurt the worker.
- Deleting an endpoint stops future deliveries to it.
