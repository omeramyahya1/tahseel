# 7. The public API

Base URL locally: `http://localhost:3000/v1`. The full machine-readable spec (OpenAPI 3.1) is public at **`/v1/openapi.json`**.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| POST | `/payment_intents` | Create a payment intent (amount in piasters, currency `"SDG"`, optional description, reference, metadata, expiry) |
| GET | `/payment_intents/{id}` | Read one |
| GET | `/payment_intents` | List, newest first (`limit`, `starting_after`) |
| POST | `/payment_intents/{id}/confirm` | Send a request to pay to `{ "payer": { "alias": "+249…" } }` |
| POST | `/payment_intents/{id}/cancel` | Cancel (only before confirming) |
| GET | `/events/{id}` | Read one event |
| GET | `/events` | List events (filter with `type=…`) |
| POST | `/webhook_endpoints` | Register a URL (returns the signing secret once) |
| GET | `/webhook_endpoints/{id}` | Read one (no secret) |
| GET | `/webhook_endpoints` | List |
| DELETE | `/webhook_endpoints/{id}` | Delete |

Also: `GET /health` and `GET /health/db` (no auth) for monitoring.

## Conventions

- **Authentication:** `Authorization: Bearer sk_test_…` (or `sk_live_…`). The key decides the mode: a test key only sees test data.
- **Amounts:** whole numbers of piasters. `150000` = 1,500.00 SDG.
- **Time:** ISO 8601 in UTC, e.g. `"2026-11-21T10:15:00.000Z"`.
- **IDs:** prefixed: `pi_` payment intent, `pa_` attempt, `evt_` event, `we_` webhook endpoint.
- **Lists:** `{ "object": "list", "data": [...], "has_more": true }`. For the next page, pass `starting_after=<last id>`.
- **Errors** always have one shape:

```json
{ "error": { "type": "invalid_request_error", "code": "parameter_invalid",
             "message": "amount: Too small: expected number to be >0", "param": "amount" } }
```

| `type` | Typical cause |
|---|---|
| `authentication_error` (401) | Missing, invalid or revoked key |
| `permission_error` (403) | Merchant suspended |
| `invalid_request_error` (400/404) | Bad parameter, wrong state (e.g. confirming twice), not found |
| `idempotency_error` (409/422) | Idempotency-key conflict (see below) |
| `api_error` (5xx) | Tahseel's side, e.g. `rail_unavailable` in live mode |

## Idempotency keys: safe retries

Networks fail. If a merchant sends "create payment" and the connection drops, they can't tell whether it worked. Retrying blindly could create two payments. So **every POST must carry an `Idempotency-Key` header**, a unique string the merchant chooses (e.g. `order-1042-create`).

| Situation | Tahseel's answer |
|---|---|
| New key | Runs the request and remembers the response for 24 h |
| Same key, same request | Returns the **stored response** (header `Idempotent-Replayed: true`). Nothing runs twice. |
| Same key, *different* request | `422 idempotency_key_reused` |
| Same key while the first is still running | `409 idempotency_request_in_progress` |
| The first attempt hit a 5xx error | The key is released; the retry runs normally |

What this shows: a retry after a lost response is answered from storage, not executed again.

```mermaid
sequenceDiagram
  participant M as Merchant
  participant A as Tahseel API
  participant DB as PostgreSQL
  M->>A: POST /payment_intents (Idempotency-Key: K)
  A->>DB: claim key K (in progress, claim token T)
  A->>DB: one transaction: lock claim T, create intent, store response
  A--xM: response lost (network drop)
  M->>A: retry: same key K, same body
  A->>DB: key K is completed
  A-->>M: stored response + Idempotent-Replayed: true
```

Two details that make this robust (review fixes):
- The stored response is saved in the **same transaction** as the change itself, after the request confirms it still owns its claim. A crash can never leave "payment created, no stored answer". If a retry takes over a stuck claim, the original request can't commit afterwards.
- Secrets in a stored response, such as a new webhook endpoint's `whsec_…`, are kept **encrypted** and only decrypted when replayed.

## A complete example (test mode)

```sh
KEY=sk_test_…   # from: cd server && bun run create-merchant --name "Shop" --bank-code BOK --account 123

# 1. Register a webhook URL (save the "secret" from the response)
curl -s localhost:3000/v1/webhook_endpoints -H "Authorization: Bearer $KEY" \
  -H "Idempotency-Key: $(uuidgen)" -H "Content-Type: application/json" \
  -d '{"url":"http://localhost:4000/hooks","enabled_events":["*"]}'

# 2. Create a payment of 1,500.00 SDG
curl -s localhost:3000/v1/payment_intents -H "Authorization: Bearer $KEY" \
  -H "Idempotency-Key: $(uuidgen)" -H "Content-Type: application/json" \
  -d '{"amount":150000,"currency":"SDG","description":"Order 1042"}'

# 3. Ask the payer to pay (this test alias always succeeds)
curl -s localhost:3000/v1/payment_intents/pi_…/confirm -H "Authorization: Bearer $KEY" \
  -H "Idempotency-Key: $(uuidgen)" -H "Content-Type: application/json" \
  -d '{"payer":{"alias":"+249900000001"}}'

# 4. About 2 s later: status "succeeded", fee set, and webhooks delivered
curl -s localhost:3000/v1/payment_intents/pi_… -H "Authorization: Bearer $KEY"
```

Locally, `WEBHOOK_ALLOW_PRIVATE_URLS=true` in `server/.env` is what lets a webhook point at `localhost`. Production must never set it.
