# Reading the dashboard

Open [Synchronization](http://127.0.0.1:8081/ipam/intelligence?view=sync).
Compare the IPAM and published block counts. Matching totals alone cannot
confirm an owner change. Check the event for the commit and the publication
version as well. Refresh runs every three seconds while the tab is open.

![The synchronized Week 2 demo with 34 allocations and no outstanding work](screenshots/netledger-sync.png)

**Reconcile now** checks current state and repairs detected differences.
A clean check leaves the version unchanged. **Retry** requeues failed and
deferred work after the cause is fixed. **Rebuild** requires confirmation
and prepares the inactive slot even when the content digest is unchanged.
Its version increases on success. Rebuild reuses cached embeddings. All
three operations can contact providers in cloud mode.

Use the [graph view](http://127.0.0.1:8081/ipam/intelligence?view=graph)
to inspect the relationships behind a single result.

![The CCTV allocation in the graph explorer](screenshots/netledger-graph.png)
