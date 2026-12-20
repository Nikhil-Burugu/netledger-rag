# Delivery plan

| Milestone | Acceptance | Status |
|---|---|---|
| Scope | Six engineer workflows and an independent local repository | Implemented |
| Data | More than 20 records, labeled relationships and ten shared questions | 25 records and 25 links |
| Workbench | Native NetLedger IPAM tab, Go gateway, FastAPI, Rust CIDR checks and LangGraph | Tested in desktop and mobile layouts |
| Interoperability | Five read-only tools discoverable by MCP clients | Tested over stdio |
| Retrieval | Compare graph, hosted vector and combined results | Measured on ten questions |
| Generation | Cited OpenRouter answers for synthetic ownership and HTTPS examples | Verified through the hosted workflow |
| Tracing | Langfuse callback and explicit opt-in | Authenticated and verified a new synthetic generation by trace ID |
| Transactional synchronization | Capture committed IPAM changes and publish after remote checks | Hosted create, change, reparent and deletion passed |
| Dashboard | Inspect the latest graph, retry deferred events and rebuild | Desktop and mobile checks passed |
| Expanded demo | 21 new prompts on 34 active allocations | 20 positive cases and one unknown address evaluated |
| Recovery | Preserve the last verified version across failures | Isolated PostgreSQL and provider simulation passed |
| Documentation | Reproducible setup, sequence diagrams, handoff and tests | [Implementation log](PHASES.md) |
| Course submission | Review the report, prepare the Google Doc, record a demo and share approved assets | Pending |
| Corporate release | Authorization, approved data connectors, freshness targets, monitoring and load tests | Future work |

The course prototype has no login. Keep the service on localhost and use synthetic data.
