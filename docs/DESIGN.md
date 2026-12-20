# NetLedger Intelligence architecture decisions

## Product boundary

A network engineer can trace a documented branch-to-Azure path, investigate a
symptom, plan verification checks, find a subnet owner, compare allocations with
observations and examine recorded changes. All records are synthetic. This is a
standalone Week 2 service with no dependency on the Week 1 checkout.

| Decision | Implementation | Reason |
|---|---|---|
| Language | Python 3.12 and a Rust CLI | Python coordinates models and graph data. Rust performs IPv4 and IPv6 membership checks in Docker. |
| NetLedger UI | Separate React and Go copy under netledger/ | IPAM → Intelligence is a native React route. The Go gateway forwards fixed operations to FastAPI. The original checkout remains independent. |
| IPAM database | Separate PostgreSQL 17 volume on a private network | PostgreSQL commits and outbox events are atomic. A worker publishes verified copies. |
| API and workflow | FastAPI, LangGraph and LangChain | HTTP and MCP share the same investigation logic and citation validation. |
| Graph | Neo4j Community locally or Aura in cloud mode | Stored links express ownership, changes, observed resources and documented adjacency. |
| Embeddings | Mistral mistral-embed | Each concise record gets one 1,024-dimensional vector. No overlapping chunks are needed for these short records. |
| Vector search | Pinecone dense cosine index | A staging namespace per installation, slot and model holds IDs, digest metadata and vectors. |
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
the allowlisted [Intelligence operations](11-api-and-mcp.md) to FastAPI.
Only the cloud API, worker and explicitly invoked integration jobs mount the
provider file. The original NetLedger service is never contacted.

## Ingestion and retrieval

1. PostgreSQL supplies current IPAM state and commit history. Static [reference records](../data/hybrid_demo.json) and [topology](../data/topology.json) supply documented routes, observations, incidents and procedures. The original 25-node fixture remains separately reproducible.
2. The worker updates the inactive NLWeek2 graph and vector namespace. An atomic pointer in PostgreSQL publishes the verified graph read-back and vector namespace together. Each request checks the version. [Synchronization details](05-synchronization.md) cover failure and retry.
3. Each vector input consists of a node name and its description. Hosted ingestion sends this text to Mistral, then sends IDs and vectors to Pinecone. Gold labels are withheld. The live offline profile compares hashed counts in memory.
4. A question can invoke deterministic IP membership, ownership, discrepancy, change, path and runbook tools. Unknown IPs and incomplete requested paths produce an explicit absence of evidence. Network devices are never probed.
5. Graph search matches named entities, resolves IPs or falls back to token overlap. It expands up to two links in either direction for general retrieval. Directed paths use only documented forwarding links between the recorded source gateway and destination VNet.
6. Combined search takes tool evidence first, then orders remaining candidates by the sum of reciprocal ranks, 1 / (10 + rank), across graph and vector lists. Historical search hits are restricted for current-state queries. Evaluation always cuts at five. Answers retain additional directly cited records, including all hops of longer paths.
7. The model sees a list of allowed source IDs. Empty or unrecognized citations and generation failures trigger a visible fallback. A handled vector outage returns recorded evidence and an explicit warning. A valid ID does not establish that the sentence it accompanies is true.

## What a corporate rollout still needs

- Authenticate callers and authorize records before graph traversal or vector retrieval. Partition all storage, caches and tracing by customer and enforce access in the service.
- Define a refresh contract, an approval process for source fields and a lifecycle for deleted data. Add per-record provenance and a data retention process. Avoid exporting production data to unapproved providers.
- Replace in-memory graph loading and per-IP process invocations with bounded indexed queries and batched membership checks. Benchmark under concurrent load.
- Use an approved model endpoint, managed secrets, quotas, network controls and redacted telemetry. Rotate keys and give runtime identities read-only permissions distinct from ingestion.
- Collect versioned route, NAT and policy evidence before attempting live-path reasoning. The current path is an intended adjacency chain. An observation missing from the plan is a review item. It does not establish an unauthorized deployment.
