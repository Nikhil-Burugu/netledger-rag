# Decision 001 — Verified publication in two slots

**Accepted for the single-user course deployment.** PostgreSQL owns the plan.
Committing an allocation must work when either external store is unavailable.
The worker therefore consumes committed outbox events and prepares a second
graph and matching vector namespace. It changes the active pointer after both
checks pass. The publication version increments even when a manual rebuild
keeps the same content digest.

Writing directly to the active graph would require readers to tolerate an
interval where the vector index refers to different records. Keeping every
version indefinitely would increase storage use with every commit. Alternating
slots bounds the number of working copies for one installation. The tradeoff
is extra storage, two initial fills and occasional repeated writes.

This design assumes one active worker and a small source snapshot. The pointer
transaction is local to PostgreSQL. Remote writes may succeed before a crash.
The next worker verifies the inactive copy again. Historical commits, cached
embeddings, retired allocations and old installation namespaces still need a
retention policy before handling sensitive data.
