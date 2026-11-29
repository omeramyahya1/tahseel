# 8. Security: what's protected, how, and what's still open

## The principles

1. **Trust only the rail.** A payment is paid when the bank network says so, never because of anything the payer or merchant claims.
2. **Let the database enforce the important rules**, so a code bug can't break them (ledger balance, append-only history, payment states).
3. **Store as few secrets as possible**, and only encrypted or hashed.
4. **Test and live never mix**, and one merchant can never see another's data.

## Layers of protection

What this shows: every request passes several checks before touching data, and the database is the last line of defence.

```mermaid
flowchart TB
  R["Incoming request"] --> A{"API key valid?<br/>HMAC lookup"}
  A -- no --> X1["401"]
  A -- "merchant suspended" --> X2["403"]
  A -- yes --> I{"Idempotency-Key<br/>present + consistent?"}
  I -- no --> X3["400 / 409 / 422"]
  I -- yes --> V{"Input valid?<br/>(Zod schemas)"}
  V -- no --> X4["400 with param"]
  V -- yes --> S["Module logic<br/>scoped to merchant + mode"]
  S --> DB{"Database rules<br/>triggers, checks, FKs"}
  DB -- violation --> X5["transaction rejected"]
  DB -- ok --> OK["committed"]
```

## Keys and secrets

| Secret | How it's handled |
|---|---|
| **API keys** (`sk_test_…`, `sk_live_…`) | 32 random bytes, shown once. Only `HMAC-SHA256(server pepper, key)` and the last 4 characters are stored, so a database leak doesn't reveal usable keys. Keys can be revoked. |
| **Webhook signing secrets** (`whsec_…`) | Must be recoverable (Tahseel signs with them), so they're stored **encrypted with AES-256-GCM**. Shown once at creation. |
| **Stored idempotent responses** | Any secret field in a stored response is encrypted too (review fix). |
| **Server keys** (`API_KEY_PEPPER`, `SECRETS_ENCRYPTION_KEY`) | Come from `server/.env` today. All use goes through one `KeyProvider` interface, so an HSM or cloud KMS can replace it without code changes elsewhere. |

## Data integrity

- **Append-only history:** ledger tables, events (each monthly partition included), payment transitions and webhook delivery attempts reject `UPDATE`, `DELETE` and `TRUNCATE`. Payment intents and attempts can change status (only along allowed paths) but can never be deleted.
- **State machines in the database:** a payment intent can't jump to a state that isn't allowed. Its amount, currency, mode, merchant and expiry can't change after creation.
- **Balanced books:** see [05-ledger.md](05-ledger.md). An unbalanced journal can't be committed.
- **Isolation:** every query is scoped to the merchant and the mode. Foreign keys stop ledger postings from mixing test and live.

## Webhook URLs and SSRF

**SSRF** means tricking a server into calling addresses only it can reach, such as the cloud's internal metadata service (`169.254.169.254`) or the database. A merchant chooses the webhook URL, so Tahseel checks it **when the endpoint is created and again before every delivery**:

- `http` or `https` only. **HTTPS is required in live mode.** No usernames or passwords in the URL.
- The host is resolved, and **every** resulting address must be public. Blocked:
  - loopback (`127.x`, `::1`, `localhost`)
  - private networks (`10.x`, `172.16–31.x`, `192.168.x`, `fc00::/7`)
  - link-local (`169.254.x`, `fe80::/10`)
  - carrier NAT
  - multicast and reserved ranges
  - IPv6 addresses that embed an IPv4 one, in any notation (review fix: `[::ffff:7f00:1]` used to slip through)
- Redirects are never followed.
- Only `WEBHOOK_ALLOW_PRIVATE_URLS=true` (local development only) lifts the address check.

## Standards stance

- **PCI DSS v4.0.1** controls are the security baseline. **No card data** ever enters Tahseel, so card-data scope doesn't apply. (The CBoS circular's "PCI DSS 2.1" doesn't exist; 2014 had 2.0/3.0, and v4.0.1 is current.)
- **ISO 20022** (what NIPS uses) shapes the payment model. **ISO 8583**, the card-switch format, is deferred to a card connector, if one is ever needed.

## Known gaps (must fix before production)

| Gap | Why it matters | Planned fix |
|---|---|---|
| DNS rebinding on webhook URLs | A hostname could resolve to a public IP during the check, then an internal one when `fetch` connects | Egress proxy that enforces the policy, or connecting to the vetted IP |
| Database owner powers | Whoever owns the DB can disable triggers, or drop or detach partitions | Separate roles: migration owner vs. an app role without those rights |
| No hash-chained audit log yet | Tamper-*evidence* on top of append-only | Planned audit table with a hash chain |
| Keys in environment variables | No hardware protection | HSM or KMS behind `KeyProvider` |
| No rate limiting / fraud rules | Abuse protection | `modules/risk` (placeholder) |
