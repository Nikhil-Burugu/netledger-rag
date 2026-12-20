# Architecture

```mermaid
flowchart LR
  UI[IPAM and Intelligence tabs] --> GO[Go gateway]
  GO -->|Commit| DB[(Week 2 PostgreSQL)]
  DB -->|Outbox and consistent records| W[Python worker]
  DOC[Demo topology and runbooks] --> W
  W <-->|Stage and verify| N[(Neo4j)]
  W -->|New text only| M[Mistral]
  M -->|Embeddings| W
  W <-->|Stage and verify| P[(Pinecone)]
  W -->|Publish version and graph| DB
  GO -->|Question| API[FastAPI]
  MCP[MCP client] --> R[Shared runtime]
  API --> R
  DB -->|Verified graph and slot| R
  R --> LG[LangGraph]
  LG --> T[Python tools and Rust CIDR]
  LG -->|Cloud query embedding| M
  LG <-->|Ranked IDs| P
  LG --> LC[LangChain and OpenRouter]
  LG -. optional trace .-> LF[Langfuse]
```

The upper flow propagates a committed change. The lower flow answers a question.
The worker verifies a graph read from Neo4j and saves that read-back in PostgreSQL.
The API traverses the verified copy in memory. This keeps a stable view during a
refresh and avoids one remote query per hop. A process reloads when the publication
version changes. Local mode uses the same graph and a lexical scorer in memory.

[Architecture decisions](DESIGN.md) · [Sequence diagram](diagrams/publication.md) ·
[Why two slots](decisions/001-publication.md)
