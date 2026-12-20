# NetLedger Intelligence architecture decisions

## Product boundary

A network engineer can trace a documented branch-to-Azure path, investigate a
symptom, plan verification checks, find a subnet owner, compare allocations with
observations and examine recorded changes. All records are synthetic. This is a
standalone Week 2 service with no dependency on the Week 1 checkout.

| Decision | Implementation | Reason |
|---|---|---|
| Language | Python 3.12 and a Rust CLI | Python coordinates models and graph data. Rust performs IPv4 and IPv6 membership checks in Docker. |
| NetLedger UI | Separate React and Go copy under netledger/ | IPAM → Intelligence is a native React route. The Go gateway forwards only the question to FastAPI. The original checkout remains independent. |
| IPAM database | Separate PostgreSQL 17 volume on a private network | Demo edits stay in the Week 2 database. Snapshot ingestion remains separate. |
| API and workflow | FastAPI, LangGraph and LangChain | HTTP and MCP share the same investigation logic and citation validation. |
| Graph | Neo4j Community locally or Aura in cloud mode | Stored links express ownership, changes, observed resources and documented adjacency. |
| Embeddings | Mistral mistral-embed | Each concise record gets one 1,024-dimensional vector. No overlapping chunks are needed for these short records. |
| Vector search | Pinecone dense cosine index | An ID-only namespace per embedding model and graph revision allows vectors to be joined back to the exact records. |
| Generation | OpenRouter using a configurable chat model | The model receives the question, selected records, findings and links. It must cite visible node IDs. |
| Tracing | Langfuse, opt-in | A LangChain callback can record the workflow. This can export questions and evidence, so it is disabled by default. |
| Local development | Docker Compose on loopback | A 256-bucket lexical baseline and a deterministic answer keep the demo usable with no provider calls. |
| Interoperability | MCP over stdio | Clients can discover five read-only tools. Credentials stay with the service. |

## Application boundary

The independent source export comes from NetLedger commit
1e4b6ea91cb076f090d9d737599440e96cba5e454fada4ca0af250f1ce940d83.
The copy excludes the original .env file, Git metadata, dependencies and built files.
Its demo seed aligns Branch North and the Azure billing subnet with the graph.
Go serves /ipam/intelligence on port 8081. The same-origin gateway forwards
GET health, POST inspect and POST investigate under /api/intelligence to
FastAPI over the Compose network. The RAG service alone receives the
integration credentials. The original NetLedger service is never contacted.

## Ingestion and retrieval

1. A manually versioned JSON fixture holds 25 nodes, 25 directed relationships and ten evaluation questions. Only the nodes and relationships determine the graph revision.
2. The seed command merges NLWeek2 nodes and NL_WEEK2_LINK edges for that revision. It skips existing records and leaves earlier revisions intact. The loader checks the returned graph against the fixture. The API reads it once at startup, so changes require a reseed and restart. There is no continuous refresh or freshness guarantee.
3. Each vector input consists of a node name and its description. Hosted ingestion sends this text to Mistral, then sends IDs and vectors to Pinecone. Gold labels are withheld. The offline store compares hashed counts using exact cosine similarity in Neo4j.
4. A question can invoke deterministic IP membership, ownership, discrepancy, change, path and runbook tools. Unknown IPs and incomplete requested paths produce an explicit absence of evidence. Network devices are never probed.
5. Graph search matches named entities, resolves IPs or falls back to token overlap. It expands up to two links in either direction for general retrieval. Directed paths use only documented forwarding links between the recorded source gateway and destination VNet.
6. Combined search takes tool evidence first, then orders remaining candidates by the sum of reciprocal ranks, 1 / (10 + rank), across graph and vector lists. Evaluation always cuts at five. Answers retain additional directly cited records, including all hops of longer paths.
7. The model sees a list of allowed source IDs. Empty or unrecognized citations and generation failures trigger a visible fallback. A provider retrieval failure surfaces as an error. A valid ID does not establish that the sentence it accompanies is true.

## What a corporate rollout still needs

- Authenticate callers and authorize records before graph traversal or vector retrieval. Partition all storage, caches and tracing by customer and enforce access in the service.
- Synchronize only approved source records with source IDs, timestamps, tombstones and an explicit refresh contract. Add per-record provenance and a data retention process. Avoid exporting production data to unapproved providers.
- Replace in-memory graph loading and per-IP process invocations with bounded indexed queries and batched membership checks. Benchmark under concurrent load.
- Use an approved model endpoint, managed secrets, quotas, network controls and redacted telemetry. Rotate keys and give runtime identities read-only permissions distinct from ingestion.
- Collect versioned route, NAT and policy evidence before attempting live-path reasoning. The current path is an intended adjacency chain. An observation missing from the plan is a review item. It does not establish an unauthorized deployment.
