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
