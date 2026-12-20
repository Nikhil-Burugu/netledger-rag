# Reading the code

Follow one change from left to right in the [sequence diagram](../diagrams/publication.md).

| Start here | Follow the call |
|---|---|
| [Commit trigger](../../netledger/internal/database/migrations/011_intelligence.sql) | queue_intelligence creates one durable event |
| [Worker](../../src/netrag/sync.py) | worker → process → claim → read_source |
| [Projection](../../src/netrag/projection.py) | project converts current rows and historical changes to nodes and links |
| [Graph adapter](../../src/netrag/providers.py) | stage computes the diff, load validates the read-back |
| [Vector adapter](../../src/netrag/vector_sync.py) | stage_vectors → inventory → fill_cache → targeted writes and verification |
| [Runtime](../../src/netrag/runtime.py) | runtime checks for a new version and replaces the active snapshot |
| [API](../../src/netrag/api.py) | inspect_records runs direct tools, investigate invokes the workflow |
| [Engine](../../src/netrag/engine.py) | containing resolves addresses, path walks directed links, graph_search ranks neighbors |
| [Rust](../../rust/cidr-check/src/main.rs) | Docker executes the compiled membership test |
| [Workflow](../../src/netrag/workflow.py) | retrieve → combine → generate → cited |
| [Gateway](../../netledger/internal/httpapi/intelligence.go) | Only allowlisted methods and paths pass through |
| [React](../../netledger/web/src/features/intelligence/IntelligencePage.tsx) | Renders the answer, citations, investigation and scenario picker |
| [Companion views](../../netledger/web/src/features/intelligence/Knowledge.tsx) | Polls status and follows graph relationships |

When extending the system, add an expected case, implement the change, run
local and affected provider tests, then update the corresponding guide,
phase log and changelog. Keep grading labels out of the retrieval request.
