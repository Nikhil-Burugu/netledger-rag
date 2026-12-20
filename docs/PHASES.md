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

## Phase 3 — Graph projection and recovery

The projection reads sites, blocks, VLAN types and commit changes in one snapshot.
Block IDs normally follow PostgreSQL IDs. Four named demo CIDRs keep their citation
aliases for the existing path example. Source IDs remain on those nodes too.
The newest block lifetime ends at its creation event. Older lives live under
retired nodes. Static runbooks and topology attach only to present endpoints.
An installation UUID scopes two slots per profile. Neo4j receives a diff against
the inactive slot. Updates replace properties, including removal of obsolete fields.
Edges are compared separately. Only matching slot nodes and links are eligible
for deletion. A full read-back must match the expected graph digest.

## Phase 4 — Searchable content and vector updates

The worker fingerprints the embedding model plus each name and description.
It compares Pinecone digest metadata against the expected manifest and requests
only uncached text from Mistral. Each new slot needs an initial fill. Subsequent
writes reuse vectors for unchanged content, including when switching slots.
The manifest records attempted IDs before writes so a crash cannot lose track of
a partially written batch. Deletes target [explicit IDs in the staging namespace](https://docs.pinecone.io/reference/api/2026-04/data-plane/delete).
Read-back checks IDs and digests, with a bounded wait for index propagation.
The local profile uses Neo4j lexical embeddings and sends no records to providers.

## Phase 5 — Publish and refresh

The Python worker polls every two seconds while holding a PostgreSQL session
advisory lock. It batches visible commits under repeatable read, verifies the
inactive graph and corresponding vectors, then commits the pointer, graph
read-back and event statuses together. If cloud access fails the last successful
version stays readable. A process restart reclaims interrupted work. Backoff
is bounded, and five failed attempts expose a retryable failure. Reconciliation
runs every five minutes and on startup. A manual rebuild refreshes the inactive
copy and reuses content-addressed embeddings.

API and MCP requests check the publication version. A change replaces the
in-memory graph and Pinecone namespace together. The version check after vector
search rejects a cross-version result. Local live queries use lexical similarity
in memory. The baseline CLI and its separate Neo4j records are still available.
One active worker profile is intended at a time. After a profile switch the
new worker reconciles all committed state before reporting freshness.

## Phase 6 — Operational views

IPAM → Intelligence now has Investigate, Knowledge Graph and Synchronization.
The graph explorer follows directed relationships one step at a time and resolves
IPv4 or IPv6 addresses to matching prefixes. The dashboard refreshes every three
seconds. Pending events, failures and historical answers are explicitly marked.
Retry acts on deferred events, reconciliation checks consistency, and the rebuild
button asks for confirmation before queuing a fresh publication. Go forwards
only the allowlisted API paths. The controls never send model credentials to React.

## Phase 7 — Engineering scenarios

The opt-in Week 2 seed applies six ordinary IPAM commits in the dedicated demo
database. This adds camera, application, storage, recovery, database and
Azure West records. A migration marker prevents re-creating intentionally deleted
examples at every restart. Separate files supply topology, two previous incidents,
a retired network and guidance. The dashboard distinguishes these from IPAM data.

The scenario selector and evaluation both read [the catalog](../data/demos.json).
The API excludes grading labels from the selector. Seven shortcuts remain available.
The investigation engine resolves IPv6 and longest prefixes, follows owner links in
reverse, searches change reasons and distinguishes current and retired addresses.
The initial expansion published 34 blocks, 120 nodes, 140 links and 120 vectors.
Twenty-nine of those records required new embeddings. Audit history will grow.

## Phase 8 — Tests and evaluation

The first full catalog run found unrelated Headquarters voice data, a billing
incident in voice results and an already planned subnet in the missing list.
Separate regression cases cover all three. Candidate rankings may contain historical
items. The merge filters retired and commit search hits on current-state questions.
The direct change and retirement tools still supply the requested history.

Thirty tests cover the fixture, providers, API, MCP, projection and retrieval.
The [recovery exercise](../tests/worker_recovery.py) uses PostgreSQL temporary
tables and fake external services. It reproduces a five-attempt outage, confirms
the old pointer survives, retries the failed event and resumes an interrupted
vector batch using the cache. Source parsing failures also enter the retry queue.
The [mutation exercise](../tests/live_sync.py) ran on the hosted synthetic demo.
The duplicate transaction rolled back. Creating the child, changing owner and
parent in one commit, and deleting the test parent took 11.4, 9.4 and 10.4 seconds
respectively from commit to observed publication. Those are three measurements
on one machine. Three test commits and their historical records remain. The
current inventory returned to 34 blocks, with 127 graph nodes and 145 links.

The [expanded assessment](../src/netrag/assessment.py) resolves labels against each
installation, uses the same ranker as the workflow, checks one unknown IP separately
and rejects a mid-run publication change. The score measures evidence coverage.
It does not grade the generated prose. See [the course report](WEEK2-REPORT.md).

## Phase 9 — Handoff and course materials

The [overview](01-project-overview.md) leads into setup, the data model, graph
and vector walkthroughs, synchronization, troubleshooting and evaluation.
The [code guide](code-guide/README.md) identifies where each operation runs.
Use the [catalog](09-demo-scenarios.md) for the expected outcome of every prompt
and the [script](course-submission/demo-script.md) for a short recording.
The original baseline measurements are retained alongside the expanded reports.

## Phase 10 — Release checks

The final builds passed React type checking, Go and Rust build tests, 30 Python
cases, local HTTP and isolated database recovery. The first-run test applied
all migrations in a disposable PostgreSQL container. Two seed runs produced
the same 34 blocks, nine commits and nine events. Headless Chromium verified
the original workbench and the native dashboard, mobile width, dark theme,
graph navigation and the scenario selector. A live HTTPS answer included
the two teams and the documented path. A separate ownership answer cited
the owner and site and was verified in Langfuse.

Reconciliation preserved version 6 on the hosted demo. Rebuild published
version 7 with the same content and zero new embeddings. The cloud and local
reports refer to the same revision. Release checks include Markdown links,
tracked files and history for sensitive values, the independent original
checkout and private visibility before sending code. The intended release
target is [the private repository](https://github.com/Nikhil-Burugu/netledger-rag).
The project uses synthetic data and remains a single-user localhost demo.

## Phase 11 — Recorded CCTV investigations

The [recording and transcript](course-submission/cctv/README.md) cover three
engineer workflows. A direct IP lookup found Physical Security at Branch
North. Asking about surveillance without an IP produced no direct match.
The graph ranked the CCTV block third and Pinecone ranked it first.

For the live update, Commit 14 added Branch South CCTV (172.24.11.0/24)
to this Week 2 installation. Event 32 published version 8 on its first
attempt. The worker took 10.45 seconds. The verified inventory grew from
34 to 35 blocks, 127 to 131 graph nodes and vectors, and 145 to 152 links.
A question about the loading docks found the new description in block-38.
The subnet remains available for repeat lookups. New installations still
start with the original 34 blocks.

The [illustrated report](course-submission/cctv/walkthrough.md) traces the
same questions to their source records. The course comparison uses the
original ten labeled questions. The expanded evaluation predates this
recording and the Branch South change.
