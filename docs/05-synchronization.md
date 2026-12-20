# How a commit reaches Intelligence

1. Go validates a commit and saves IPAM changes. A PostgreSQL trigger inserts
   one outbox row within that transaction. A rollback discards both.
2. Every two seconds a worker with a session advisory lock looks for work.
   Under repeatable read it claims the visible IDs and reads one consistent
   set of current data and history. Commits arriving later wait for another run.
3. It rebuilds the desired graph in memory and hashes the ordered nodes and
   edges. Unchanged content triggers a check of the active stores. Matching
   data leaves the version alone. Every five minutes and on startup the
   worker reconciles even without a user edit.
4. For changed data it stages the [graph](06-neo4j.md) and [vectors](07-vectors.md)
   in the other slot. A and B alternate. The worker writes only the differences
   from that slot, so a write count can exceed the number of changed IPAM rows.
5. It publishes the slot, version, graph read-back, metrics and event results in
   one SQL transaction. Readers refresh on the next request. Existing answers
   show a warning if their content revision differs.

A worker restart reclaims interrupted work. The dashboard reports pending,
processing, partial, retrying, failed, synchronized or superseded events.
Partial means graph verification finished and the rest is pending. A newer
publication can cover earlier failures. Repeated failures back off automatically.
After five unsuccessful attempts correct the cause and use Retry.

The source scan and graph read-back are full snapshots. Remote writes and
embedding requests are incremental. This design keeps the small demo easy to
audit. A larger deployment would require partitioned change capture, retention
policies, bounded graph queries and load testing.
