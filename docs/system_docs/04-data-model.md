# 4. Data model: every table and why it exists

Everything lives in one PostgreSQL database: 14 tables in five groups. The database doesn't just store data. Many rules are **enforced by the database itself**, so a bug in the code can't break them (more in [05-ledger.md](05-ledger.md) and [08-security.md](08-security.md)).

## Entity-relationship diagram

What this shows: the tables and how they reference each other. `||--o{` means "one … to many …".

```mermaid
erDiagram
  merchants ||--o{ api_keys : "has"
  merchants ||--o{ payment_intents : "requests"
  merchants ||--o{ webhook_endpoints : "registers"
  merchants ||--o{ events : "owns"
  merchants ||--o{ idempotency_keys : "sends"
  merchants ||--o{ ledger_accounts : "has accounts"
  payment_intents ||--o{ payment_attempts : "tried by"
  payment_intents ||--o{ payment_intent_transitions : "history"
  payment_intents |o--o| payment_attempts : "latest attempt"
  ledger_journals ||--|{ ledger_postings : "made of 2+"
  ledger_accounts ||--o{ ledger_postings : "receives"
  webhook_endpoints ||--o{ webhook_deliveries : "receives"
  events ||--o{ webhook_deliveries : "delivered as"
  webhook_deliveries ||--o{ webhook_delivery_attempts : "tried"

  merchants {
    uuid id PK
    text name
    enum status "active or suspended"
    text creditor_bank_code
    text creditor_account "where payers pay"
    int fee_bps "1.5% = 150"
    bigint fee_fixed
    bigint fee_min
    bigint fee_max
  }
  api_keys {
    uuid id PK
    uuid merchant_id FK
    bool livemode
    bytea key_hash "HMAC, never the key"
    char last4
    timestamptz revoked_at
  }
  payment_intents {
    uuid id PK
    uuid merchant_id FK
    bool livemode
    bigint amount "piasters"
    char currency "SDG"
    enum status
    jsonb metadata
    uuid latest_attempt_id FK
    bigint fee
    timestamptz expires_at
  }
  payment_attempts {
    uuid id PK
    uuid payment_intent_id FK
    text rail
    text payer_alias
    enum status
    text rail_reference
  }
  payment_intent_transitions {
    uuid id PK
    uuid payment_intent_id FK
    enum from_status
    enum to_status
    text reason
  }
  ledger_accounts {
    uuid id PK
    text code "e.g. fee_revenue"
    enum type "asset, revenue, memo, ..."
    char currency "SDG only"
    bool livemode
  }
  ledger_journals {
    uuid id PK
    text kind
    text source_type
    text source_id
    xid8 created_xact_id
  }
  ledger_postings {
    uuid id PK
    uuid journal_id FK
    uuid account_id FK
    bigint amount "debit +, credit -"
  }
  events {
    uuid id PK
    timestamptz created_at PK
    text type
    jsonb data "API object snapshot"
  }
  jobs {
    uuid id PK
    text queue
    text kind
    jsonb payload
    enum status
    int attempts
    timestamptz run_at
  }
  idempotency_keys {
    uuid merchant_id PK
    bool livemode PK
    text key PK
    uuid claim_token
    bytea request_hash
    jsonb response_body
  }
  webhook_endpoints {
    uuid id PK
    text url
    text_array enabled_events
    bytea secret_encrypted
    timestamptz deleted_at
  }
  webhook_deliveries {
    uuid id PK
    uuid event_id
    uuid endpoint_id FK
    enum status
    int attempts
  }
  webhook_delivery_attempts {
    uuid id PK
    uuid delivery_id FK
    int response_status
    text error
  }
```

(Columns like `created_at` and `updated_at` exist on most tables. They're left out above for readability.)

## The tables, grouped

### Merchants and access
| Table | Purpose | Notes |
|---|---|---|
| `merchants` | Who gets paid, where (bank code + account number), and their pricing | The database rejects invalid pricing, e.g. a percentage over 100% or a minimum above the maximum |
| `api_keys` | Secret keys merchants use to call the API | Stores only a keyed fingerprint (HMAC) plus the last 4 characters. A key is either test or live, forever. |

### Payments
| Table | Purpose | Notes |
|---|---|---|
| `payment_intents` | One row per "please pay me X" | Status changes are checked by a trigger. Amount, currency, mode, merchant and expiry can never change. Rows can't be deleted. |
| `payment_attempts` | One row per request to pay sent to a payer | Also state-checked. A finished attempt can't change. |
| `payment_intent_transitions` | Append-only history of every status change | An audit trail: who moved what, when, and why |

### Ledger (accounting)
| Table | Purpose | Notes |
|---|---|---|
| `ledger_accounts` | The "buckets" money is counted in | SDG only. Separate accounts for test and live. |
| `ledger_journals` | One business event, e.g. "payment X succeeded" | One per (source, kind), so posting twice is harmless |
| `ledger_postings` | The individual debit/credit lines | Must add up to zero per journal. Append-only. |

### Events and background work
| Table | Purpose | Notes |
|---|---|---|
| `events` | Everything that happened, for webhooks and `GET /v1/events` | Split into **monthly partitions** (sub-tables) for size. Append-only, including each partition. |
| `jobs` | The work queue for the worker | See [06-jobs-events-webhooks.md](06-jobs-events-webhooks.md) |
| `idempotency_keys` | Remembers each POST's response for 24 h | So a retried request gets the same answer instead of running twice |

### Webhooks
| Table | Purpose | Notes |
|---|---|---|
| `webhook_endpoints` | Merchant URLs that receive events | The signing secret is stored encrypted. Deletion only hides the row (soft delete). |
| `webhook_deliveries` | One row per (event, endpoint): "deliver this event here" | Unique per pair, so nothing is delivered twice |
| `webhook_delivery_attempts` | Every HTTP try: status code, duration, error, first 1 KB of the reply | Append-only, for debugging and disputes |

## Conventions used across tables

- **IDs are ULIDs** stored as `uuid`. The API shows them with a prefix: `pi_01M7Y…`, `pa_…`, `evt_…`, `we_…`.
- **Money is `bigint` piasters.** Never decimals, never floating point.
- **`livemode`** is on every merchant-owned row, and every query filters by it plus `merchant_id`. Test and live data never mix.
- **History is never rewritten.** Ledger rows, events, transitions and delivery attempts are append-only, and the database raises an error on any `UPDATE`, `DELETE` or `TRUNCATE`.

## Migrations (how the database got its shape)

| # | What it added |
|---|---|
| 0000–0001 | Ledger tables and their accounting rules |
| 0002 | Merchants and API keys |
| 0003 | Job queue |
| 0004 | Events (partitioned) and the generic append-only guard |
| 0005–0006 | Payment intents, attempts, transitions and their state-machine triggers |
| 0007 | Idempotency keys |
| 0008 | Webhook endpoints, deliveries, attempts |
| 0009 | Claim tokens for idempotency keys (review fix) |
| 0010 | TRUNCATE guard on every event partition (review fix) |
| 0011 | Ledger journals record their creating transaction (review fix) |
