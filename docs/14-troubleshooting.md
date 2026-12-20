# Troubleshooting

| Symptom | First check | Recovery |
|---|---|---|
| No publication after setup | Check Docker Desktop and ports, then worker logs | Fix startup errors, rerun start and watch the startup event |
| Block exists but answer is old | Check whether the edit was committed and inspect its event | Wait for Synchronized and rerun the question |
| Counts match but an owner looks wrong | Inspect the newest commit and the directed OWNED_BY link | Reconcile and check the current revision |
| Graph update failed | Check local Neo4j or Aura access with graph-check | Correct access, restart after changing keys and retry |
| Partial or vectors failure | Check Mistral and Pinecone access with doctor and index dimensions | Restore provider access, then Retry |
| No new publication after reconcile | Check the event state and revision | An unchanged verified graph keeps its version |
| Generation falls back | Read the warning and review Source evidence | Check model access and cited node IDs |
| No Langfuse observation | Check tracing status and the project region | Run smoke -Cloud and allow for ingestion delay |
| Evaluation cannot resolve a label | Check whether a demo record was changed | Review IPAM history and restore only the intended example |

~~~powershell
docker compose --env-file .env.example -f compose.yaml -f compose.netledger.yaml logs --tail 20 worker
Invoke-RestMethod http://127.0.0.1:8081/api/intelligence/sync
~~~

Keep logs and screenshots free of secrets. Stopping the project preserves
data. Avoid deleting the PostgreSQL volume to fix an indexing problem.
A new database gets a new identity and cannot automatically reclaim previous
remote namespaces.
