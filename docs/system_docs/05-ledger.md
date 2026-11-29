# 5. The ledger: Tahseel's accounting book

## Why a ledger at all?

Money facts must be **complete, balanced and unchangeable**. A regulator, an auditor or a merchant disputing a fee must be able to trust that what's recorded is what happened. So every money-related fact is written into a ledger using **double-entry bookkeeping**, the same method accountants have used for centuries.

## Double-entry in 30 seconds

Every entry (a **journal**) has two or more lines (**postings**). Each line adds to or subtracts from an **account**. The lines of one journal **always add up to zero**: money never appears from nowhere or vanishes.

In Tahseel's convention, a **debit is a positive number and a credit is a negative number**.

## The accounts Tahseel keeps

Tahseel never holds merchant money (payers pay merchants directly). So most of the ledger is **memo** accounts: it keeps track of money that moved *because of Tahseel*, without claiming to own it. Only fees are Tahseel's own.

| Account | Type | What it counts |
|---|---|---|
| `rail_inflow:<rail>` | memo | Money a rail moved from payers to merchants, as confirmed by that rail |
| `merchant_collected:<merchant>` | memo | Money a merchant received through Tahseel |
| `fees_receivable:<merchant>` | asset | Fees that merchant owes Tahseel (billed later) |
| `fee_revenue` | revenue | Tahseel's fee income |

There is a separate copy of each account for **test** and for **live** mode.

## A worked example

A payment of **10,000.00 SDG** (`1,000,000` piasters) succeeds. The merchant's pricing is 1.5% + 1.00 SDG, so the fee is `15,100` piasters. One journal is written:

| Account | Amount | Meaning |
|---|---|---|
| `merchant_collected:shop` | **+1,000,000** | Shop received 10,000 SDG |
| `rail_inflow:simulated` | **−1,000,000** | …which the rail moved |
| `fees_receivable:shop` | **+15,100** | Shop owes 151 SDG in fees |
| `fee_revenue` | **−15,100** | …which is Tahseel's income |
| **Total** | **0** | Balanced ✔ |

What this shows: one succeeded payment becomes one journal with two balanced pairs.

```mermaid
flowchart LR
  J["Journal: payment_succeeded<br/>source = payment intent pi_…"]
  J --> P1["+1,000,000<br/>merchant_collected:shop"]
  J --> P2["−1,000,000<br/>rail_inflow:simulated"]
  J --> P3["+15,100<br/>fees_receivable:shop"]
  J --> P4["−15,100<br/>fee_revenue"]
```

An account's **balance** is simply the sum of all its postings. It's always recomputed from the postings, never stored separately. So it can't drift out of sync, and there's no shared "balance row" for concurrent payments to fight over.

## Rules the database enforces (not just the code)

Even if the application code had a bug, the database refuses to break these rules. Each has an error code.

| Rule | How it's enforced | Error |
|---|---|---|
| Ledger rows can never be edited, deleted or truncated | Triggers on all three ledger tables | `TL001` |
| A journal has at least 2 postings | Checked when the transaction commits | `TL002` |
| A journal's postings sum to zero (per currency) | Checked when the transaction commits | `TL003` |
| Postings can only be added by the transaction that created the journal | Each journal records its creating transaction's ID | `TL004` |
| No zero amounts, and SDG only | Column checks | `23514` |
| A posting can't mix test and live, or currencies | Composite foreign keys | `23503` |

What this shows: the life of one journal, and where each rule is checked.

```mermaid
sequenceDiagram
  participant App as Payments code
  participant DB as PostgreSQL
  App->>DB: BEGIN
  App->>DB: insert journal (stamped with this transaction's ID)
  App->>DB: insert postings
  Note over DB: TL004 checks each posting<br/>comes from the same transaction
  App->>DB: COMMIT
  Note over DB: TL002/TL003 run now:<br/>≥2 postings, sum = 0
  DB-->>App: committed, or the whole transaction is rejected
  Note over DB: From now on: no UPDATE / DELETE / TRUNCATE (TL001)
```

**Mistakes are corrected by adding a new reversing journal, never by editing.** That keeps a full audit trail.

## Safe to repeat

Each journal is tied to its source, e.g. `(payment_intent, pi_…, payment_succeeded)`. If the same success is processed twice (background jobs can run more than once), the second attempt finds the existing journal and adds nothing.

## USD

This database is **SDG-only by design** (a column check). Sudan restricts SDG/USD exchange, so USD, if ever allowed, gets a completely separate ledger database. No code path can mix the two.
