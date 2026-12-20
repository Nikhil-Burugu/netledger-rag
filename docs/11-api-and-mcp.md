# Integrations

FastAPI exposes [interactive docs](http://127.0.0.1:8000/docs).
The Go gateway exposes the following subset under /api/intelligence.

| Method | Path | Input and effect |
|---|---|---|
| GET | /health | Active profile, counts, version and tracing flag |
| GET | /scenarios | Titles, questions and learning objectives |
| GET | /graph | Verified nodes, links and revision |
| GET | /sync | Block counts, publication metrics, backlog and last 12 events |
| POST | /inspect | JSON question, direct evidence and revision |
| POST | /investigate | JSON question, combined evidence and answer |
| POST | /sync/reconcile, /sync/retry, /sync/rebuild | JSON empty object, returns queued count |

~~~powershell
$base = 'http://127.0.0.1:8081/api/intelligence'
Invoke-RestMethod "$base/sync"
$body = @{question='Who owns 172.24.10.45?'} | ConvertTo-Json
$result = Invoke-RestMethod "$base/inspect" -Method Post -ContentType application/json -Body $body
$result.investigation.findings
~~~

Direct FastAPI routes also include GET /ownership/{address}, GET /changes/{block_id},
GET /discrepancies and POST /path with source and destination fields. The
gateway strips incoming cookies, query parameters and authorization headers.

For MCP use a stdio client with PowerShell as the process, the repository as
its working directory and arguments `-NoProfile -File .\workbench.ps1 mcp`.
Append `-Cloud` only for an approved cloud session. The five tools are
ip_ownership, documented_path, allocation_discrepancies, block_changes and
investigate. Only investigate uses the generation workflow. MCP exposes
no IPAM write or synchronization control.
