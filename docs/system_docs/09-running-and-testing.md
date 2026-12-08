# 9. Running it and testing it

## One-time setup

```sh
bun install                                   # dependencies for all workspaces
cp server/.env.example server/.env            # then fill in the two keys:
openssl rand -base64 32                       # → API_KEY_PEPPER
openssl rand -base64 32                       # → SECRETS_ENCRYPTION_KEY
bun run db:up                                 # start PostgreSQL 18 in Podman
cd server && bun run db:migrate && cd ..      # create the tables
```

Notes:
- **Podman, not Docker.** The Postgres image is pulled from Amazon's mirror (`public.ecr.aws/docker/library/postgres:18`), because Docker Hub returns 403 from this network.
- The env file lives in **`server/`**, because Bun reads `.env` from the folder it runs in.

## Everyday commands (from the repo root)

| Command | What it does |
|---|---|
| `bun run dev:api` | Start the API on port 3000 (restarts on file changes) |
| `bun run dev:worker` | Start the background worker |
| `bun run dev:web` | Start the marketing website and docs on <http://localhost:4321> (`/`, `/en/`, `/docs/`) |
| `bun run dev:dashboard` / `dev:checkout` / `dev:ops` | Start a front-end shell |
| `bun run test` | Run all server tests (needs the database up) |
| `bun run lint` / `bun run format` | Check / fix code style (Biome) |
| `bun run typecheck` | Type-check every workspace |
| `bun run build` | Build every workspace |
| `bun run db:up` / `db:down` | Start / stop local Postgres |
| `cd server && bun run create-merchant --name … --bank-code … --account … [--fee-bps 150 --fee-fixed 100]` | Create a merchant and print one test key and one live key (shown once) |
| `cd server && bun run db:generate` / `db:migrate` / `db:studio` | Create a migration / apply migrations / browse the DB |

To try a payment by hand, see the worked example in [07-api.md](07-api.md).

## How it's tested

There are **168 automated tests**, all running against a **real PostgreSQL**. No database mocks: many of the important rules live in the database, so they have to be tested there.

What this shows: how each test file gets its own clean database quickly.

```mermaid
flowchart LR
  S["Test run starts<br/>(test/setup.ts)"] --> T[("Template DB<br/>unique name per run<br/>all migrations applied")]
  T -->|"CREATE DATABASE … TEMPLATE"| D1[("DB for test file 1")]
  T --> D2[("DB for test file 2")]
  T --> D3[("DB for test file …")]
  D1 & D2 & D3 -->|"dropped after the file"| X["gone"]
  T -->|"dropped at the end of the run"| X
```

Why not the usual "run each test in a transaction and roll it back"? Because the ledger's balance check only runs **at commit**. A rolled-back test would never exercise it.

What the tests cover, by area:

| Area | Examples of what's proven |
|---|---|
| Ledger | Unbalanced or single-line journals are rejected at commit; edits and deletes are refused; test/live can't mix; huge balances are exact |
| Payments | Full success, decline-then-retry, never-answered expiry, cancel, concurrent confirms (exactly one wins), duplicate rail reports ignored, database state-machine guards |
| API | Response shapes, validation errors naming the bad parameter, idempotent replay / 422 / 409 / takeover, scoping between merchants and modes, pagination |
| Jobs | No double claims across workers, retries and dead jobs, stale acks ignored, clean shutdown |
| Webhooks | Signature verifies, retry schedule, gives up after the last try, redirects not followed, SSRF blocking (including IPv6 tricks), endpoint limit under concurrency, bounded reply reading |
| Events | Written atomically with their job, land in the right partition, can't be truncated |

Several tests are proven to **fail on the old code** (e.g. the endpoint-limit race and the balance overflow), so they really guard against the bug.

### The website

The website has no automated tests. It is checked in three ways:
- **`bun run typecheck`** runs `astro check`. Among other things, it fails if an English text key is missing.
- **`bun run build`** must succeed for both languages and the docs.
- **By eye**, at desktop and phone widths, in both languages:
  - no sideways scrolling
  - the language switch and the mobile menu work
  - with "reduce motion" on, nothing moves and everything is visible
  - with JavaScript off, all sections and all code tabs show

Gate before calling any change done: `bun run lint`, `bun run typecheck`, `bun run test`.
