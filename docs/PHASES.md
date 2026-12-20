# Implementation log

## Phase 1 — Working baseline

The independent Week 2 repository starts with the integrated NetLedger copy, Go gateway,
React IPAM tab, Rust membership tool and Python retrieval workflow. The original checkout
is outside this repository. The baseline has 25 synthetic nodes, 25 relationships and
ten labeled questions. The original [hosted comparison](../reports/week2-semantic.json)
and [local comparison](../reports/week2-local.json) remain separate from the expanded
experiment. Neither baseline report represents live synchronized data.

Before changing ingestion, the Week 2 database contained 28 blocks and one commit.
The initial application loaded the manually seeded graph only at process startup.
A database change was invisible to this graph. The following milestones close that gap.

## Phase 2 — Transactional outbox

Migration 011 backfills the previous commits and attaches an AFTER INSERT trigger to
commits. PostgreSQL makes the event visible only when the containing transaction
commits, including all commit_changes. A deferred overlap error rolls it back.
One row covers a bulk edit. The worker takes a consistent reading of all blocks and
parents, so indirect reparenting is captured even if only the new parent has a log entry.
The worker claims explicit event IDs rather than assuming ID order equals commit order.
The outbox is for ingestion. The existing source tables remain authoritative.
