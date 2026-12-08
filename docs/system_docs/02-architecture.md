# 2. Architecture: the pieces and how they connect

## The big picture

Tahseel is a **monorepo**: one Git repository holding every part of the product. Everything is TypeScript running on **Bun**, with one **PostgreSQL** database. The design goal is "operable by one person": as few moving parts as possible, with correctness enforced by the database.

What you'll find in the repository:

```mermaid
flowchart TB
  subgraph repo["tahseel/ (one Git repository)"]
    subgraph apps["apps/ (web front-ends)"]
      web["web<br/>marketing site ar/en + docs<br/>(Astro, port 4321, built)"]
      dash["dashboard<br/>merchant portal<br/>(React, port 5173)"]
      chk["checkout<br/>hosted payment page<br/>(React, port 5174)"]
      ops["ops<br/>internal console<br/>(React, port 5175)"]
    end
    subgraph server["server/ (the real system)"]
      api["api.ts<br/>HTTP API (port 3000)"]
      worker["worker.ts<br/>background worker"]
      mig["migrations/<br/>database changes 0000–0011"]
    end
    subgraph packages["packages/"]
      schemas["schemas<br/>(shared validation, placeholder)"]
      sdk["sdk<br/>(merchant SDK, placeholder)"]
    end
    docs["docs/adr/<br/>decision records"]
  end
  db[("PostgreSQL 18<br/>(Podman container)")]
  api --> db
  worker --> db
  mig --> db
```

Today **all the working logic is in `server/`**. The one finished front-end is `apps/web`, the public marketing website, which is static and never calls the API ([11-marketing-site.md](11-marketing-site.md)). The other three apps start and show a title, nothing more.

## Two processes, one database

The server code produces **two programs**. They never call each other directly: they cooperate **through the database**.

| Process | What it does | Started with |
|---|---|---|
| **API** (`server/src/api.ts`) | Answers HTTP requests from merchants: create, confirm or cancel payments, read events, manage webhook endpoints. Saves changes plus any follow-up work ("jobs"). | `bun run dev:api` |
| **Worker** (`server/src/worker.ts`) | Picks up jobs and does the slow or risky work: talking to the rail, applying the rail's answer, fanning out events, delivering webhooks. Also runs timers (expiring old payments, creating event partitions, cleanup). | `bun run dev:worker` |

```mermaid
flowchart LR
  M(["Merchant server"])
  subgraph API["API process"]
    H["HTTP routes<br/>auth + idempotency"]
  end
  subgraph DB["PostgreSQL"]
    T[("business tables<br/>payments, ledger, …")]
    J[("jobs table<br/>(the queue)")]
    E[("events table")]
  end
  subgraph W["Worker process"]
    Q1["queue: rail:simulated"]
    Q2["queue: events"]
    Q3["queue: webhooks"]
    TM["timers:<br/>expire, partitions, prune"]
  end
  R{{"Rail"}}

  M -->|HTTPS + API key| H
  H -->|"one transaction:<br/>change + job + event"| T
  H --> J
  H --> E
  J --> Q1 & Q2 & Q3
  Q1 <-->|request to pay / status| R
  Q1 --> T
  Q2 -->|"creates deliveries"| J
  Q3 -->|signed POST| M
  TM --> T
```

Why this split?
- **The API stays fast.** It never waits on a bank or a merchant's slow server.
- **Nothing is lost.** Work is saved in the database before anyone acts on it. If the worker crashes, the work is still there when it restarts.
- **One problem doesn't block the others.** Each kind of work has its own queue with its own concurrency limit, so a slow merchant webhook can't delay payments.

## Inside the server: modules

The server is a **modular monolith**: one program, split into modules with clear jobs. A module only uses another module through its public functions, never by reaching into its tables.

```mermaid
flowchart TB
  http["http/<br/>routes, auth, idempotency, errors"]
  payments["modules/payments<br/>payment intents + attempts"]
  webhooks["modules/webhooks<br/>endpoints + delivery"]
  events["modules/events<br/>event log + EventBus"]
  ledger["modules/ledger<br/>double-entry book"]
  merchants["modules/merchants<br/>merchants, pricing, API keys"]
  connectors["connectors/<br/>rail interface + simulated rail"]
  jobs["jobs/<br/>queue + worker runtime"]
  crypto["crypto/<br/>KeyProvider (hash, encrypt)"]
  db["db/<br/>schema + transactions"]

  http --> payments & webhooks & events & merchants
  payments --> ledger & merchants & events & connectors & jobs
  webhooks --> events & jobs & crypto
  events --> jobs
  merchants --> crypto
  connectors --> jobs
  payments & webhooks & events & ledger & merchants & jobs --> db
```

| Folder (`server/src/…`) | Responsibility, in one line |
|---|---|
| `http/` | Turns HTTP requests into module calls. Checks the API key and the idempotency key, and formats errors. |
| `modules/payments/` | The payment lifecycle: create, confirm, cancel, expire, apply the rail's answer. |
| `modules/ledger/` | Writes balanced accounting entries; computes balances. |
| `modules/merchants/` | Merchant records, pricing and fee calculation, API key issuing and checking. |
| `modules/events/` | Records events and queues their delivery. Lists and reads events. |
| `modules/webhooks/` | Webhook endpoints, the URL safety policy, signing, delivery with retries. |
| `modules/risk/` | Empty placeholder for future fraud rules. |
| `connectors/` | The contract every rail must implement, plus the simulated rail. |
| `jobs/` | The database-backed job queue and the polling loop that runs jobs. |
| `crypto/` | All key operations behind one interface (ready for an HSM later). |
| `db/` | Table definitions and the transaction helper (`withTx`, which retries on conflicts). |
| `runtime.ts` | The "composition root": builds the database connection, keys and rail registry for both processes. |

## The main interfaces (UML)

What this shows: the few interfaces that let parts be swapped, e.g. a real bank in place of the simulated rail, or an HSM in place of environment keys.

```mermaid
classDiagram
  class RailConnector {
    <<interface>>
    +name: string
    +requestToPay(req) railReference
  }
  class SimulatedRail {
    test mode only
    outcome chosen by payer alias
  }
  class RailRegistry {
    <<interface>>
    +forMode(livemode) RailConnector
    +byName(name) RailConnector
  }
  class EventBus {
    <<interface>>
    +publish(tx, event) EventRow
  }
  class PgEventBus {
    writes events row
    plus dispatch_event job
  }
  class KeyProvider {
    <<interface>>
    +hmacApiKey(secret) bytes
    +encrypt(text) bytes
    +decrypt(bytes) text
  }
  class EnvKeyProvider {
    keys from environment
    future: HSM or KMS
  }
  class PaymentsDeps {
    +bus: EventBus
    +rails: RailRegistry
  }
  class WebhookDeps {
    +keys: KeyProvider
    +urlPolicy
  }
  RailConnector <|.. SimulatedRail
  EventBus <|.. PgEventBus
  KeyProvider <|.. EnvKeyProvider
  RailRegistry o-- RailConnector
  PaymentsDeps o-- EventBus
  PaymentsDeps o-- RailRegistry
  WebhookDeps o-- KeyProvider
```

## Technology, briefly

| Layer | Choice | Why |
|---|---|---|
| Language/runtime | TypeScript on Bun | One language everywhere for a solo developer |
| HTTP | Hono + `@hono/zod-openapi` | Small and fast; generates the OpenAPI spec from the code |
| Database | PostgreSQL 18 (via Podman locally) | Does the queue, the event log and the accounting rules: no extra infrastructure |
| Database access | Drizzle ORM + postgres.js | Typed queries; plain SQL where precision matters |
| Validation | Zod | Same rules for request checking and the API docs |
| Front-ends | React + Vite + Tailwind; Astro + Starlight + Tailwind for the website | Standard and fast; the website is built, the apps are placeholders |
| Lint/format | Biome | One tool, fast |
