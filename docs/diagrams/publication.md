# One ownership change

```mermaid
sequenceDiagram
    actor E as Engineer
    participant G as NetLedger
    participant P as PostgreSQL
    participant W as Worker
    participant N as Neo4j
    participant V as Mistral and Pinecone
    participant A as Intelligence
    E->>G: Commit a synthetic owner change
    G->>P: Write block, history and outbox atomically
    P-->>G: Commit ID
    W->>P: Claim visible events and read source state
    W->>N: Update inactive graph and read back
    N-->>W: Verified graph
    W->>V: Embed cache misses and update inactive namespace
    alt Remote verification succeeds
        V-->>W: Expected IDs and digests
        W->>P: Publish graph, slot and version with event outcomes
        E->>A: Repeat ownership lookup
        A->>P: Check version and load new snapshot
        A-->>E: New owner and source references
    else Verification fails
        W->>P: Record deferred event
        A-->>E: Previous verified data and pending status
    end
```

A second commit during indexing remains queued. Only the IDs captured with the
first snapshot are marked complete in that publication.
